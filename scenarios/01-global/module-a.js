/*
 * Scenario 01 · Resource G (global scope) · write/write conflict.
 * Module A — "Catalog". Keeps its configuration in a global variable.
 *
 * Footprint without protection:  W(A) = R(A) = { window.appConfig }
 * Footprint with protection:     W(A) = R(A) = { window.__mf.a }
 */
(function () {
  const MY_CONFIG = { owner: 'A', currency: 'UAH', pageSize: 12 };

  function configStore(ctx) {
    if (ctx.fix) {
      // "Namespace" protection: each module writes only to its own location.
      window.__mf = window.__mf || {};
      return { where: 'window.__mf.a', get: () => window.__mf.a, set: (v) => { window.__mf.a = v; } };
    }
    return { where: 'window.appConfig', get: () => window.appConfig, set: (v) => { window.appConfig = v; } };
  }

  let timer = null;

  window.__registerModule('a', {
    mount(root, ctx) {
      const store = configStore(ctx);
      store.set(MY_CONFIG);                                   // ← write to the shared location
      ctx.log(`wrote ${store.where} = { owner: "A", currency: "UAH", pageSize: 12 }`);

      root.innerHTML = `
        <p>Prices in currency: <b data-cur></b></p>
        <p>Items per page: <b data-size></b></p>
        <button class="btn" type="button" data-read>Reread configuration</button>`;

      const read = () => {
        const cfg = store.get() || {};                        // ← read of the shared location
        root.querySelector('[data-cur]').textContent = String(cfg.currency);
        root.querySelector('[data-size]').textContent = String(cfg.pageSize);
        if (cfg.owner !== 'A') {
          ctx.log(`read ANOTHER module's configuration (owner = "${cfg.owner}"): prices in ${cfg.currency}, items per page = ${cfg.pageSize}`, 'error');
        } else {
          ctx.log('read its own configuration', 'ok');
        }
      };
      root.querySelector('[data-read]').addEventListener('click', read);
      // As in a real application, the configuration is read not immediately but later (on the first data request).
      timer = setTimeout(read, 700);
    },
    unmount(root) {
      clearTimeout(timer);
      root.innerHTML = '';
    },
  });
})();
