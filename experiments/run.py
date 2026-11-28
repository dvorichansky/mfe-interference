"""Automated runs of the demo scenarios (Table 5 of the article).

Each run opens a scenario page in a fresh browser context, performs the user
actions the scenario needs, and collects the modules' self-check results from
the host log. A module that logged an error is considered affected (a "victim").

Usage:
    python experiments/run.py [ROOT] [RACE_RUNS] [--chrome PATH] [--out FILE]

    ROOT       demo root to serve (default: the parent folder of experiments/)
    RACE_RUNS  number of parallel ("race") runs per configuration (default: 20)
"""
from __future__ import annotations

import argparse
import json
import re
import subprocess
import sys
import time
import urllib.request
from collections import Counter
from contextlib import contextmanager
from pathlib import Path
from typing import Generator, Iterator

from playwright.sync_api import Browser, Page, sync_playwright

HERE = Path(__file__).resolve().parent
HOST, PORT = '127.0.0.1', 8765
BASE_URL = f'http://{HOST}:{PORT}'

# Scenario -> number of protection levels (?fix=0..n-1).
SCENARIOS = {
    '01-global': 2,
    '02-storage': 2,
    '03-history': 3,
    '04-dom': 2,
    '05-css': 3,
    '06-events': 2,
}
# In these scenarios the conflict arises after user actions, so there are no parallel runs.
NO_RACE = {'04-dom', '06-events'}
ORDERS = ('ab', 'ba')

# The host prefixes every module log entry with "Module X:".
VICTIM_RE = re.compile(r'Module ([A-Z])')


# ---------- user actions per scenario ----------

def act_history(page: Page, order: str) -> None:
    page.wait_for_timeout(500)
    page.click('#root-a a[href^="#/"]')
    page.wait_for_timeout(500)


def act_dom(page: Page, order: str) -> None:
    page.wait_for_timeout(300)
    first, second = ('b', 'a') if order == 'ba' else ('a', 'b')
    page.click(f'#root-{first} [data-open]')
    page.click(f'#root-{second} [data-open]')
    page.wait_for_timeout(100)
    page.click(f'[data-owner="{second}"] [data-close]')
    page.wait_for_timeout(200)


def act_css(page: Page, order: str) -> None:
    page.wait_for_timeout(1100)
    page.click('#root-b [data-promo]')
    page.wait_for_timeout(600)


def act_events(page: Page, order: str) -> None:
    page.wait_for_timeout(1300)
    page.click('.host-slot[data-module="a"] .host-btn')   # unmount module A
    page.wait_for_timeout(2300)
    page.keyboard.press('/')
    page.wait_for_timeout(300)


def act_wait(page: Page, order: str) -> None:
    page.wait_for_timeout(1200)


ACTIONS = {
    '03-history': act_history,
    '04-dom': act_dom,
    '05-css': act_css,
    '06-events': act_events,
}


# ---------- infrastructure ----------

@contextmanager
def static_server(root: Path) -> Generator[None, None, None]:
    """Serves the demo with python's built-in HTTP server for the duration of the block."""
    proc = subprocess.Popen(
        [sys.executable, '-m', 'http.server', str(PORT), '--bind', HOST],
        cwd=root, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL,
    )
    try:
        wait_until_up(BASE_URL)
        yield
    finally:
        proc.terminate()
        proc.wait()


def wait_until_up(url: str, timeout: float = 10.0) -> None:
    deadline = time.monotonic() + timeout
    while True:
        try:
            urllib.request.urlopen(url, timeout=1).close()
            return
        except OSError:
            if time.monotonic() > deadline:
                raise
            time.sleep(0.1)


def log_entries(page: Page, kind: str) -> list[str]:
    return page.eval_on_selector_all(f'#host-log li.host-log-{kind}', 'els => els.map(e => e.textContent)')


def victims_of(errors: list[str]) -> list[str]:
    return sorted({m.group(1) for m in map(VICTIM_RE.search, errors) if m})


# ---------- runs ----------

def run_once(browser: Browser, scenario: str, query: str, order: str) -> dict:
    """One run in a new browser context (empty storage)."""
    ctx = browser.new_context()
    try:
        page = ctx.new_page()
        page.goto(f'{BASE_URL}/scenarios/{scenario}/index.html?{query}')
        ACTIONS.get(scenario, act_wait)(page, order)
        errors = log_entries(page, 'error')
        oks = log_entries(page, 'ok')
    finally:
        ctx.close()
    return {'errors': errors, 'oks': oks, 'victims': victims_of(errors)}


def sequential_runs(browser: Browser, scenario: str, fix: int) -> Iterator[dict]:
    for order in ORDERS:
        result = run_once(browser, scenario, f'order={order}&fix={fix}', order)
        yield {'sc': scenario, 'fix': fix, 'mode': order, **result}


def race_runs(browser: Browser, scenario: str, fix: int, n: int) -> dict:
    dist: Counter[str] = Counter()
    for _ in range(n):
        result = run_once(browser, scenario, f'race=1&fix={fix}', 'race')
        dist['+'.join(result['victims']) or 'none'] += 1
    return {'sc': scenario, 'fix': fix, 'mode': f'race x{n}', 'dist': dict(dist)}


def run_all(browser: Browser, race_n: int) -> list[dict]:
    runs: list[dict] = []
    for scenario, levels in SCENARIOS.items():
        for fix in range(levels):
            runs.extend(sequential_runs(browser, scenario, fix))
            if scenario not in NO_RACE:
                runs.append(race_runs(browser, scenario, fix, race_n))
    return runs


def launch_chrome(p, chrome: str | None) -> Browser:
    """Headless Google Chrome: an explicit binary if given, otherwise the installed stable channel."""
    if chrome:
        return p.chromium.launch(executable_path=chrome, headless=True)
    return p.chromium.launch(channel='chrome', headless=True)


def parse_args() -> argparse.Namespace:
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument('root', nargs='?', type=Path, default=HERE.parent, help='demo root to serve')
    ap.add_argument('race_n', nargs='?', type=int, default=20, metavar='RACE_RUNS',
                    help='parallel runs per configuration')
    ap.add_argument('--chrome', help='path to the Google Chrome binary (default: installed Chrome)')
    ap.add_argument('--out', type=Path, default=HERE / 'results.json', help='output JSON file')
    return ap.parse_args()


def main() -> None:
    args = parse_args()
    with static_server(args.root), sync_playwright() as p:
        browser = launch_chrome(p, args.chrome)
        try:
            version = browser.version
            runs = run_all(browser, args.race_n)
        finally:
            browser.close()

    with open(args.out, 'w', encoding='utf-8') as f:
        json.dump({'browser': version, 'runs': runs}, f, ensure_ascii=False, indent=1)

    print('browser', version)
    for r in runs:
        print(r['sc'], 'fix', r['fix'], r['mode'], r.get('victims', r.get('dist')))


if __name__ == '__main__':
    main()
