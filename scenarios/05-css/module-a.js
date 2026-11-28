/*
 * Scenario 05 · Resource C (style cascade) · write/write conflict, state-dependent footprint.
 * Module A — "Catalog".
 *
 * A style rule writes to (element, property) pairs for ALL elements matched by its selector:
 *   W_C(A) = { (e, p) | e ∈ match(".btn, .badge", DOM), p ∈ properties of the rule }
 * Therefore, the footprint of A depends on what other modules have put into the DOM.
 *
 * Protection levels (?fix=):
 *   0 — the rules and the --accent token are global;
 *   1 — the rules are in the module's Shadow DOM, the --accent token is still global (typical "partial isolation");
 *   2 — the rules are in Shadow DOM, the token is prefixed: --mf-a-accent.
 */
(function () {
  const EXPECTED = { bg: 'rgb(198, 40, 40)', pad: '10px' };
  let styles = [];
  let timer = null;

  function inject(css, target) {
    const st = document.createElement('style');
    st.textContent = css;
    target.appendChild(st);
    styles.push(st);
  }

  window.__registerModule('a', {
    mount(root, ctx) {
      const token = ctx.fix >= 2 ? '--mf-a-accent' : '--accent';
      // Design system tokens are declared at the document level — this is the usual practice.
      inject(`:root { ${token}: #c62828; }`, document.head);

      const rules = `
        .card { padding: 4px 0; }
        .btn { background: var(${token}); color: #fff; border: 0; padding: 10px 18px;
               border-radius: 4px; font-size: 16px; cursor: pointer; }
        .badge { display: none; background: #1d232b; color: #fff; padding: 2px 8px;
                 border-radius: 3px; font-size: 12px; margin-left: 8px; }
        .card:hover .badge { display: inline-block; }   /* in the catalog, the badge is visible only on hover */
        .hint { font-size: 13px; color: #5b6573; }`;

      let host;
      if (ctx.fix >= 1) {
        host = root.shadowRoot || root.attachShadow({ mode: 'open' });
        host.innerHTML = '';
        inject(rules, host);
      } else {
        host = root;
        inject(rules, document.head);                   // ← write to the global cascade
      }

      const content = document.createElement('div');
      content.innerHTML = `
        <div class="card">
          <b>Headphones X</b><span class="badge">bestseller</span>
          <p>2,499 UAH</p>
          <button class="btn" type="button">Buy</button>
        </div>
        <p class="hint">The "bestseller" badge appears when you hover over the card.</p>`;
      host.appendChild(content);
      ctx.log(`inserted the token ${token} into the document and the .btn, .badge rules ${ctx.fix >= 1 ? 'into its own Shadow DOM' : 'into document.head'}`);

      timer = setTimeout(() => {
        const cs = getComputedStyle(host.querySelector('.btn'));
        if (cs.backgroundColor !== EXPECTED.bg || cs.paddingTop !== EXPECTED.pad) {
          ctx.log(`its buttons do not look as intended: background ${cs.backgroundColor} (expected ${EXPECTED.bg}), padding ${cs.paddingTop} (expected ${EXPECTED.pad})`, 'error');
        } else {
          ctx.log('its buttons look as intended', 'ok');
        }
      }, 900);
    },
    unmount(root) {
      clearTimeout(timer);
      styles.forEach((s) => s.remove());
      styles = [];
      (root.shadowRoot || root).innerHTML = '';
    },
  });
})();
