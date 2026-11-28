/*
 * Host shell of the demo "Interference among independently deployed web modules".
 *
 * What it does:
 *   - loads modules A and B (module-a.js, module-b.js from the scenario folder);
 *   - controls the loading order:    ?order=ab | ba,  ?race=1 (parallel, with random delays);
 *   - controls the protection level: ?fix=0 | 1 | 2 (the meaning of each level is set by the scenario page);
 *   - provides mount/unmount buttons for each module;
 *   - shows the event log and the state of the shared resource (window.__inspector, defined by the page).
 *
 * Module contract (deliberately minimal, no frameworks):
 *   window.__registerModule('a', { mount(root, ctx) {...}, unmount(root, ctx) {...} })
 *   ctx = { id, fix, log(message, kind), shell }, kind: 'info' | 'ok' | 'error'
 *   shell — optional shell services (window.__shell), if the scenario page defines them
 *
 * The shell itself does not write to the resources the modules compete for (all its names have the host- prefix).
 */
(function () {
  'use strict';

  const params = new URLSearchParams(location.search);
  const order = params.get('order') === 'ba' ? ['b', 'a'] : ['a', 'b'];
  const race = params.get('race') === '1';
  const fix = Number(params.get('fix') || 0);
  const fixLevels = window.__fixLevels || ['no protection', 'protected'];

  const registry = {};
  const mounted = { a: false, b: false };
  const contexts = {};
  const syncers = {};

  // ---------- log ----------
  const logEl = document.getElementById('host-log');
  const t0 = performance.now();
  function log(source, message, kind) {
    const li = document.createElement('li');
    li.className = 'host-log-' + (kind || 'info');
    const ms = String(Math.round(performance.now() - t0)).padStart(5, ' ');
    li.textContent = `[${ms} ms] ${source}: ${message}`;
    logEl.appendChild(li);
    logEl.scrollTop = logEl.scrollHeight;
    refreshInspector();
  }

  // ---------- shared resource inspector ----------
  const inspectorEl = document.getElementById('host-inspector');
  function refreshInspector() {
    if (!inspectorEl || typeof window.__inspector !== 'function') {
      return;
    }
    let data;
    try {
      data = window.__inspector({ fix });
    } catch (e) {
      data = { 'inspector error': String(e) };
    }
    inspectorEl.textContent = Object.entries(data)
      .map(([k, v]) => `${k}: ${typeof v === 'string' ? v : JSON.stringify(v)}`)
      .join('\n');
  }
  setInterval(refreshInspector, 300);

  // ---------- control panel ----------
  function chip(label, overrides, active) {
    const p = new URLSearchParams(location.search);
    for (const [k, v] of Object.entries(overrides)) {
      if (v === null) {
        p.delete(k);
      } else {
        p.set(k, v);
      }
    }
    const a = document.createElement('a');
    a.href = '?' + p.toString();          // no hash: every run starts from a clean state
    a.textContent = label;
    a.className = 'host-chip' + (active ? ' host-chip-active' : '');
    return a;
  }
  function group(title, chips) {
    const g = document.createElement('div');
    g.className = 'host-group';
    const s = document.createElement('span');
    s.textContent = title;
    g.appendChild(s);
    chips.forEach((c) => g.appendChild(c));
    return g;
  }
  const toolbar = document.getElementById('host-toolbar');
  if (toolbar) {
    toolbar.appendChild(group('Loading order:', [
      chip('A, then B', { order: 'ab', race: null }, !race && order[0] === 'a'),
      chip('B, then A', { order: 'ba', race: null }, !race && order[0] === 'b'),
      chip('Random (network)', { race: '1', order: null }, race),
    ]));
    toolbar.appendChild(group('Protection:', fixLevels.map((label, i) =>
      chip(label, { fix: i === 0 ? null : String(i) }, fix === i))));
    toolbar.appendChild(group('', [chip('Restart', {}, false)]));
  }

  // ---------- mounting ----------
  function ctxFor(id) {
    if (!contexts[id]) {
      contexts[id] = {
        id,
        fix,
        log: (message, kind) => log('Module ' + id.toUpperCase(), message, kind),
        shell: window.__shell || null,
      };
    }
    return contexts[id];
  }
  function rootFor(id) {
    return document.getElementById('root-' + id);
  }

  function mount(id) {
    if (!registry[id] || mounted[id]) {
      return;
    }
    registry[id].mount(rootFor(id), ctxFor(id));
    mounted[id] = true;
    log('Host', `mounted module ${id.toUpperCase()}`, 'host');
    if (syncers[id]) {
      syncers[id]();
    }
  }
  function unmount(id) {
    if (!registry[id] || !mounted[id]) {
      return;
    }
    registry[id].unmount(rootFor(id), ctxFor(id));
    mounted[id] = false;
    log('Host', `unmounted module ${id.toUpperCase()}`, 'host');
    if (syncers[id]) {
      syncers[id]();
    }
  }

  ['a', 'b'].forEach((id) => {
    const place = document.querySelector(`.host-slot[data-module="${id}"] .host-slot-controls`);
    if (!place) {
      return;
    }
    const btn = document.createElement('button');
    btn.className = 'host-btn';
    btn.type = 'button';
    syncers[id] = () => {
      btn.textContent = mounted[id] ? 'Unmount' : 'Mount';
      btn.disabled = !registry[id];
    };
    btn.addEventListener('click', () => (mounted[id] ? unmount(id) : mount(id)));
    syncers[id]();
    place.appendChild(btn);
  });

  // ---------- loading ----------
  window.__registerModule = function (id, impl) {
    registry[id] = impl;
  };
  window.__host = { fix, log: (m, k) => log('Host', m, k || 'host') };

  function loadScript(src) {
    return new Promise((resolve, reject) => {
      const s = document.createElement('script');
      s.src = src;
      s.onload = resolve;
      s.onerror = () => reject(new Error('failed to load ' + src));
      document.head.appendChild(s);
    });
  }
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

  async function loadModule(id, delay) {
    if (delay) {
      await sleep(delay);
    }
    log('Host', `loading module-${id}.js` + (delay ? ` (simulated network delay ${delay} ms)` : ''), 'host');
    await loadScript(`module-${id}.js`);
    mount(id);
  }

  async function start() {
    log('Host', (race
      ? 'parallel loading with random delays'
      : 'sequential loading: ' + order.map((x) => x.toUpperCase()).join(', then ')) +
      `; protection: ${fixLevels[fix] || fix}`, 'host');
    try {
      if (race) {
        await Promise.all(['a', 'b'].map((id) => loadModule(id, Math.round(Math.random() * 400))));
      } else {
        for (const id of order) {
          await loadModule(id, 0);
        }
      }
      log('Host', 'composition assembled', 'host');
    } catch (e) {
      log('Host', e.message, 'error');
    }
  }

  start();
})();
