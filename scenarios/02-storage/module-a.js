/*
 * Scenario 02 · Resource S (storage) · read/write conflict.
 * Module A — "Account". After sign-in, it stores the session in localStorage.
 *
 * Footprint without protection:  W(A) = R(A) = { (localStorage, "session") }
 * Footprint with protection:     W(A) = R(A) = { (localStorage, "mf:a:session") }
 */
(function () {
  let timer = null;

  window.__registerModule('a', {
    mount(root, ctx) {
      const KEY = ctx.fix ? 'mf:a:session' : 'session';
      localStorage.setItem(KEY, JSON.stringify({ issuedBy: 'A', user: 'olena', role: 'customer' }));
      ctx.log(`user olena signed in; wrote localStorage["${KEY}"]`);

      root.innerHTML = `
        <p>State: <b data-state></b></p>
        <button class="btn" type="button" data-check>Check session</button>`;

      const check = () => {
        const raw = localStorage.getItem(KEY);
        const s = raw ? JSON.parse(raw) : null;
        const state = root.querySelector('[data-state]');
        if (s && s.issuedBy === 'A') {
          state.textContent = `signed in as ${s.user}`;
          ctx.log('session in place', 'ok');
        } else {
          state.textContent = 'session lost — sign-in required again';
          ctx.log(`session lost: localStorage["${KEY}"] = ${raw === null ? 'null' : raw}. Module A's code has not changed.`, 'error');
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
