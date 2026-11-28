/*
 * Scenario 03 · Resource H (navigation history).
 * Module A — "Catalog". Its own routes have the #/catalog prefix.
 *
 * Protection levels (?fix=):
 *   0 — no protection: the module sets the start route itself and changes location.hash itself;
 *   1 — route prefixes (an agreement): the same, but the module reacts only to #/catalog/*;
 *       (the agreement does not remove the intersection: both modules still write to λ)
 *   2 — shell mediation: the module does not write to location; it asks the shell (ctx.shell).
 *
 * Footprint:  levels 0–1: R_H(A) ∋ λ, W_H(A) ∋ λ;   level 2: R_H(A) ∋ λ, W_H(A) = ∅ (only the shell writes)
 */
(function () {
  let cleanup = [];

  window.__registerModule('a', {
    mount(root, ctx) {
      const viaShell = ctx.fix >= 2 && ctx.shell;

      // The catalog team considers its module to be the start page.
      if (!viaShell) {
        if (!location.hash) {
          location.hash = '#/catalog';                     // ← write to λ
          ctx.log('no route set — set #/catalog as the start route');
        } else if (!location.hash.startsWith('#/catalog')) {
          ctx.log(`wanted to open the catalog as the start page, but λ has already been set by another module: ${location.hash}`, 'error');
        }
      }

      const render = () => {
        const h = location.hash;
        if (h === '#/catalog/item/42') {
          root.innerHTML = '<p><b>Headphones X</b>, 2,499 UAH</p><a href="#/catalog">Back to catalog</a>';
        } else if (h.startsWith('#/catalog')) {
          root.innerHTML = '<p>Catalog: 24 items</p><a href="#/catalog/item/42">Open item 42</a>';
        } else {
          root.innerHTML = `<p>Route ${h || '(empty)'} does not belong to the catalog — module inactive.</p><a href="#/catalog">Go to catalog</a>`;
        }
      };

      const onClick = (e) => {
        const a = e.target.closest('a[href^="#/"]');
        if (!a) {
          return;
        }
        const target = a.getAttribute('href');
        if (viaShell) {
          e.preventDefault();
          ctx.shell.navigate(target, 'A');                 // ← request to the shell instead of writing to λ
        }
        setTimeout(() => {
          if (location.hash !== target) {
            ctx.log(`navigation to ${target} intercepted: current route ${location.hash}`, 'error');
          } else {
            ctx.log(`navigated to ${target}`, 'ok');
          }
        }, 150);
      };
      root.addEventListener('click', onClick);
      cleanup.push(() => root.removeEventListener('click', onClick));

      if (viaShell) {
        cleanup.push(ctx.shell.subscribe(render));         // read of λ through the shell
      } else {
        window.addEventListener('hashchange', render);     // ← read of λ
        cleanup.push(() => window.removeEventListener('hashchange', render));
      }
      render();
    },
    unmount(root) {
      cleanup.forEach((f) => f());
      cleanup = [];
      root.innerHTML = '';
    },
  });
})();
