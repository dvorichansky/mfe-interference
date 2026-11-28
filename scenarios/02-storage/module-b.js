/*
 * Scenario 02 · Resource S (storage) · read/write conflict.
 * Module B — "Guest cart". On startup, it checks whether "its" session exists,
 * and if it finds data in a different format, it treats the data as corrupted and deletes it.
 * On its own, this logic is perfectly reasonable; in a composition, it deletes another module's session.
 *
 * Footprint without protection:  R(B) = W(B) = { (localStorage, "session") }   ⇒ W(B) ∩ R(A) ≠ ∅
 * Footprint with protection:     R(B) = W(B) = { (localStorage, "mf:b:cart") } ⇒ A ⊥ B
 */
(function () {
  let timer = null;

  window.__registerModule('b', {
    mount(root, ctx) {
      const KEY = ctx.fix ? 'mf:b:cart' : 'session';

      const existing = localStorage.getItem(KEY);                       // ← read
      if (existing) {
        const s = JSON.parse(existing);
        if (s.issuedBy !== 'B') {
          localStorage.removeItem(KEY);                                  // ← write (deletion)
          ctx.log(`found data of unknown format in localStorage["${KEY}"] — deleted it as corrupted`);
        }
      }
      if (!localStorage.getItem(KEY)) {
        localStorage.setItem(KEY, JSON.stringify({ issuedBy: 'B', cartId: 'c-17', items: 3 }));   // ← write
        ctx.log(`created a guest cart in localStorage["${KEY}"]`);
      }

      root.innerHTML = `
        <p>Cart: <b data-state></b></p>
        <button class="btn" type="button" data-check>Check cart</button>`;

      const check = () => {
        const raw = localStorage.getItem(KEY);
        const s = raw ? JSON.parse(raw) : null;
        const state = root.querySelector('[data-state]');
        if (s && s.issuedBy === 'B') {
          state.textContent = `${s.items} items (${s.cartId})`;
          ctx.log('cart in place', 'ok');
        } else {
          state.textContent = 'cart is gone';
          ctx.log(`cart is gone: localStorage["${KEY}"] = ${raw === null ? 'null' : raw}`, 'error');
        }
      };
      root.querySelector('[data-check]').addEventListener('click', check);
      timer = setTimeout(check, 700);
    },
    unmount(root) {
      clearTimeout(timer);
      root.innerHTML = '';
    },
  });
})();
