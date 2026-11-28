/*
 * Scenario 06 · Resource E (events and timers) · temporal interference.
 * Module A — "Live prices". On mounting, it starts a timer and a global keyboard handler.
 *
 * Model: the module's footprint must be empty outside the interval [mount, unmount].
 * Without protection, unmount only clears the markup: the timer and the handler live on,
 *   and the timer looks up .price globally and, after unmounting, writes to the cart's element.
 * With protection (lifecycle contract): clearInterval + AbortController + lookup only in the module's own subtree.
 */
(function () {
  let current = null;

  window.__registerModule('a', {
    mount(root, ctx) {
      const life = { mounted: true, timer: null, controller: new AbortController() };
      current = life;

      root.innerHTML = `
        <p>Headphones X: <b class="price">2,499 UAH</b></p>
        <p style="font-size:13px;color:#5b6573">The price is updated every second. The "/" key opens the catalog search.</p>`;

      life.timer = setInterval(() => {
        const price = 2400 + Math.round(Math.random() * 200);
        const el = ctx.fix ? root.querySelector('.price') : document.querySelector('.price');   // ← global lookup
        if (!el) {
          return;
        }
        el.textContent = price + ' UAH';
        if (!life.mounted) {
          window.__demoStats.zombieTicks++;
          const owner = (el.closest('[data-module]') || { dataset: {} }).dataset.module || '?';
          ctx.log(`(after unmounting) the timer wrote the price ${price} UAH into an element of module ${owner.toUpperCase()}`, 'error');
        }
      }, 1000);

      const onKey = (e) => {
        if (e.key !== '/') {
          return;
        }
        e.preventDefault();
        if (!life.mounted) {
          window.__demoStats.zombieKeys++;
          ctx.log('(after unmounting) the "/" handler fired: opening a search that no longer exists', 'error');
        } else {
          ctx.log('opening the catalog search');
        }
      };
      window.addEventListener('keydown', onKey, ctx.fix ? { signal: life.controller.signal } : undefined);
      ctx.log('started the price timer and the global "/" key handler');
    },
    unmount(root, ctx) {
      current.mounted = false;
      if (ctx.fix) {
        clearInterval(current.timer);
        current.controller.abort();
        ctx.log('stopped the timer and removed the handler (lifecycle contract)', 'ok');
      }
      // Without protection, the module "forgets" to clean up its effects — a typical mistake.
      root.innerHTML = '';
    },
  });
})();
