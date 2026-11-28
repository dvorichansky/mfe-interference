/*
 * Scenario 03 · Resource H (navigation history).
 * Module B — "Cart". Routes with the #/cart prefix.
 *
 * Protection levels (?fix=):
 *   0 — no protection: start route #/cart and the rule "any unknown route → #/cart"
 *       (without the catalog, such a rule is correct: no 404 page is needed);
 *   1 — route prefixes (an agreement): the default rule applies only within #/cart/*,
 *       but the module still sets its own start route;
 *   2 — shell mediation: no writes to location, only requests to ctx.shell.
 *
 * Footprint:  level 0: R_H(B) ∋ λ (any route), W_H(B) ∋ λ  ⇒ R/W and W/W with A
 *             level 1: W_H(B) ∋ λ                            ⇒ W/W with A remains (start route)
 *             level 2: W_H(B) = ∅                            ⇒ A ⊥ B
 */
(function () {
  const ROUTES = ['#/cart', '#/cart/checkout'];
  let cleanup = [];

  window.__registerModule('b', {
    mount(root, ctx) {
      const viaShell = ctx.fix >= 2 && ctx.shell;
      const go = (path) => (viaShell ? ctx.shell.navigate(path, 'B') : location.replace(path));

      const render = () => {
        const h = location.hash;
        if (h === '#/cart/checkout') {
          root.innerHTML = '<p>Checkout</p><a href="#/cart">Back to cart</a>';
        } else if (h === '#/cart') {
          root.innerHTML = '<p>3 items in the cart</p><a href="#/cart/checkout">Check out</a>';
        } else {
          root.innerHTML = `<p>Route ${h || '(empty)'} does not belong to the cart — module inactive.</p><a href="#/cart">Go to cart</a>`;
        }
      };

      const route = () => {
        const h = location.hash;
        if (ROUTES.includes(h)) {
          return render();
        }
        if (ctx.fix >= 1 && !h.startsWith('#/cart')) {
          return render();                                              // do not touch other modules' routes
        }
        ctx.log(`route ${h || '(empty)'} is unknown — redirecting to #/cart`);
        go('#/cart');                                                   // ← write to λ (or a request to the shell)
      };

      // The cart team also considers its module to be the start page.
      if (!viaShell && ctx.fix === 1) {
        if (!location.hash) {
          location.replace('#/cart');                                   // ← write to λ
          ctx.log('no route set — set #/cart as the start route');
        } else if (!location.hash.startsWith('#/cart')) {
          ctx.log(`wanted to open the cart as the start page, but λ has already been set by another module: ${location.hash}`, 'error');
        }
      }

      const onClick = (e) => {
        const a = e.target.closest('a[href^="#/"]');
        if (!a || !viaShell) {
          return;
        }
        e.preventDefault();
        ctx.shell.navigate(a.getAttribute('href'), 'B');
      };
      root.addEventListener('click', onClick);
      cleanup.push(() => root.removeEventListener('click', onClick));

      if (viaShell) {
        cleanup.push(ctx.shell.subscribe(route));
      } else {
        window.addEventListener('hashchange', route);
        cleanup.push(() => window.removeEventListener('hashchange', route));
      }
      route();
    },
    unmount(root) {
      cleanup.forEach((f) => f());
      cleanup = [];
      root.innerHTML = '';
    },
  });
})();
