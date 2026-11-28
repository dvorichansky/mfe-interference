/*
 * Scenario 05 · Resource C (style cascade) · write/write conflict, state-dependent footprint.
 * Module B — "Cart". Uses the same class names (.btn, .badge) and the same --accent token,
 * because both teams once took them from the same "general guidelines".
 *
 * Two kinds of conflict with module A:
 *   .btn   — both modules set background and padding of the same elements:
 *            W_C(A, σ) ∩ W_C(B, σ) ≠ ∅, write/write, the cascade decides (with equal specificity, the order);
 *   .badge — the cart does not set display, while the catalog rule sets display: none:
 *            W_C(A, σ′) ∩ R_C(B) ≠ ∅, read/write.
 * The badge appears only after "Apply promo code", i.e., the intersection arises at runtime
 * without any change to the code of either module (state-dependent footprint).
 */
(function () {
  const EXPECTED = { bg: 'rgb(46, 125, 50)', pad: '6px' };
  let styles = [];
  let timer = null;

  function inject(css, target) {
    const st = document.createElement('style');
    st.textContent = css;
    target.appendChild(st);
    styles.push(st);
  }

  window.__registerModule('b', {
    mount(root, ctx) {
      const token = ctx.fix >= 2 ? '--mf-b-accent' : '--accent';
      inject(`:root { ${token}: #2e7d32; }`, document.head);

      const rules = `
        .btn { background: var(${token}); color: #fff; border: 0; padding: 6px 12px;
               border-radius: 16px; font-size: 13px; cursor: pointer; margin-right: 6px; }
        .badge { background: #ffb300; color: #1d232b; padding: 2px 8px;
                 border-radius: 8px; font-size: 12px; }   /* display is not set: the cart relies on the default value */
        .hint { font-size: 13px; color: #5b6573; }`;

      let host;
      if (ctx.fix >= 1) {
        host = root.shadowRoot || root.attachShadow({ mode: 'open' });
        host.innerHTML = '';
        inject(rules, host);
      } else {
        host = root;
        inject(rules, document.head);
      }

      const content = document.createElement('div');
      content.innerHTML = `
        <p>3 items in the cart, total 7,497 UAH <span data-slot></span></p>
        <button class="btn" type="button">Check out</button>
        <button class="btn" type="button" data-promo>Apply promo code</button>
        <p class="hint">The promo code adds a discount badge next to the total.</p>`;
      host.appendChild(content);
      ctx.log(`inserted the token ${token} into the document and the .btn, .badge rules ${ctx.fix >= 1 ? 'into its own Shadow DOM' : 'into document.head'}`);

      content.querySelector('[data-promo]').addEventListener('click', () => {
        const slot = content.querySelector('[data-slot]');
        slot.innerHTML = '<span class="badge">−10%</span>';      // ← a new DOM element expands another module's footprint
        ctx.log('applied a promo code, added the −10% badge');
        setTimeout(() => {
          const d = getComputedStyle(slot.querySelector('.badge')).display;
          if (d === 'none') {
            ctx.log('discount badge is invisible: display: none did not come from the cart\'s code', 'error');
          } else {
            ctx.log(`discount badge is visible (display: ${d})`, 'ok');
          }
        }, 50);
      });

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
