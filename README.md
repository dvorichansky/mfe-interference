# Demo: interference among independently deployed web modules

Demonstration application for the article "The problem of interference among independently deployed web modules in web interfaces".
Six scenarios, one for each shared resource of the model: G (global scope), S (storage),
H (navigation history), D (document tree), C (style cascade), E (event system).

No frameworks or bundlers on purpose: plain HTML/JS, so that a conflict is visible in a few lines of code
and the demo does not depend on the versions of React, Webpack, etc. The modules simulate independently deployed
micro-frontends: separate files, separate "teams", no knowledge of each other.

## Running

Any local HTTP server will do (with `file://`, some browsers restrict localStorage).

```bash
cd mfe-interference
python3 -m http.server 8080
# or: npx serve .
```

Open http://localhost:8080

## Scenario page parameters

| Parameter | Values | What it does |
|---|---|---|
| `order` | `ab` (default), `ba` | order of sequential module loading |
| `race` | `1` | parallel loading with random delays of 0–400 ms (network simulation) |
| `fix` | `0`, `1`, `2` | protection level; the meaning of each level is shown on the scenario's panel |

Each page also has "Mount / Unmount" buttons for each module,
an event log (✗ — the module has detected that it was affected by interference; ✓ — everything is fine)
and a panel with the state of the shared resource.

## Structure

```
mfe-interference/
├── index.html                 list of scenarios
├── shared/host.js, host.css   host shell: loading, order, protection, log, inspector
├── scenarios/NN-name/
│   ├── index.html             scenario page (description, resource inspector, protection levels)
│   ├── module-a.js            module A
│   └── module-b.js            module B
└── experiments/
    ├── run.py                 automated runs (Playwright)
    └── results.json           raw results of the 228 runs reported in the article
```

Module contract: `window.__registerModule(id, { mount(root, ctx), unmount(root, ctx) })`.
The comment at the top of each module states its effect footprint (R, W) without and with protection.
Lines that read or write a shared resource are marked with the comment `// ←`.

## Scenarios and what they illustrate in the article

**01 · G · write/write.** Both modules write their configuration to `window.appConfig`.
The affected module changes with the loading order, i.e., the outcome of the composition depends on the order:
by the corollary of Definition 2, this cannot happen for non-interfering modules.
Protection (namespacing): the namespace `window.__mf.<module>`. Analog: Patel FM-1, FM-4.

**02 · S · write/write and read/write.** The cart reads `localStorage["session"]`, sees an "unfamiliar" format,
and deletes the session. Both conditions hold here: W(A) ∩ R(B) ≠ ∅ (the cart's decision depends on another module's write)
and W(A) ∩ W(B) ≠ ∅ (both modules modify the key). A single incident may contain several conflicting interactions,
and each of them is classified separately. In both orders some module is affected, but a different one.
Protection (namespacing): key prefixes.

**03 · H · the current location λ is an indivisible resource.** Three levels:
- `fix=0` — the cart's router with the rule "unknown → #/cart" intercepts the catalog's navigation (read/write);
- `fix=1` — route prefixes (an agreement): there is no interception, but both modules set the start route themselves,
  so the outcome depends on the loading order (write/write). Illustrates that an agreement is not a guarantee:
  route prefixes change the value of λ, not the location;
- `fix=2` — shell mediation: the modules do not write to `location` but call `ctx.shell.navigate()`,
  i.e., W_H(A) = W_H(B) = ∅. All changes of λ are visible in the log as actions of the shell.

**04 · D · write/write (id) and read/write (global lookup).** Both modules add a dialog with `id="modal"` to `body`
and look it up globally. The conflict manifests itself only when both dialogs are open:
the intersection of footprints depends on the state, not only on the code.
Protection (reachability restriction + namespacing): working through a reference to the module's own node, id prefix.

**05 · C · state-dependent footprint.** Identical selectors `.btn`, `.badge` and the token `--accent`.
The `.btn` buttons and the token are write/write (both modules set the same properties), the `.badge` badge is
read/write (the cart does not set `display`, while the catalog rule does).
Three observations for the article:
1. with equal specificity, the last inserted rule wins, i.e., the outcome again depends on the order;
2. the catalog rule `.badge { display: none }` starts affecting the cart only after the cart creates
   a `.badge` element (the "Apply promo code" button): the footprint W_C(A) expands because of B's write to the DOM;
3. Shadow DOM (`fix=1`) isolates selectors but not custom properties, because they are inherited across the
   shadow tree boundary, so isolation is resource-specific; only `fix=2` (Shadow DOM + token prefixes)
   separates the footprints completely.

**06 · D, E · temporal interference.** After the catalog is unmounted, its timer keeps running
and writes the price into the cart's element, while the "/" key handler keeps firing
(it does not affect B's locations, so it is a leak in E rather than interference).
Protection: lifecycle contract (`clearInterval`, `AbortController`) and lookup in the module's own subtree. Analog: Patel FM-5.

## Reproducing the experiment

```bash
pip install playwright
python experiments/run.py              # serves the demo root, 20 parallel runs per configuration
python experiments/run.py . 20 --chrome "/path/to/google-chrome" --out results.json
```

Each run uses a new browser context with empty storage. The script writes `experiments/results.json`
and prints the affected modules for each configuration. A module is considered affected if its
self-check logged an error (✗).

The committed `experiments/results.json` contains the runs reported in the article (Table 5;
Playwright 1.63, headless Google Chrome 153). Sequential runs (`ab`, `ba`) are deterministic; the distributions
of parallel runs (`race x20`) and the timestamps vary from run to run.
