/*
 * Scenario 01 · Resource G (global scope) · write/write conflict.
 * Module B — "Cart". Developed by another team, it has the same habit:
 * configuration in window.appConfig.
 *
 * Footprint without protection:  W(B) = R(B) = { window.appConfig }   ⇒ W(A) ∩ W(B) ≠ ∅
 * Footprint with protection:     W(B) = R(B) = { window.__mf.b }      ⇒ A ⊥ B
 */
(function () {
  const MY_CONFIG = { owner: 'B', currency: 'USD', freeShippingFrom: 100 };

  function configStore(ctx) {
    if (ctx.fix) {
      window.__mf = window.__mf || {};
      return { where: 'window.__mf.b', get: () => window.__mf.b, set: (v) => { window.__mf.b = v; } };
    }
    return { where: 'window.appConfig', get: () => window.appConfig, set: (v) => { window.appConfig = v; } };
  }

  let timer = null;

  window.__registerModule('b', {
    mount(root, ctx) {
      const store = configStore(ctx);
      store.set(MY_CONFIG);
      ctx.log(`wrote ${store.where} = { owner: "B", currency: "USD", freeShippingFrom: 100 }`);

      root.innerHTML = `
        <p>Cart currency: <b data-cur></b></p>
        <p>Free shipping from: <b data-free></b></p>
        <button class="btn" type="button" data-read>Reread configuration</button>`;

      const read = () => {
        const cfg = store.get() || {};
        root.querySelector('[data-cur]').textContent = String(cfg.currency);
        root.querySelector('[data-free]').textContent = String(cfg.freeShippingFrom);
        if (cfg.owner !== 'B') {
          ctx.log(`read ANOTHER module's configuration (owner = "${cfg.owner}"): currency ${cfg.currency}, free shipping threshold = ${cfg.freeShippingFrom}`, 'error');
        } else {
          ctx.log('read its own configuration', 'ok');
        }
      };
      root.querySelector('[data-read]').addEventListener('click', read);
      timer = setTimeout(read, 700);
    },
    unmount(root) {
      clearTimeout(timer);
      root.innerHTML = '';
    },
  });
})();
