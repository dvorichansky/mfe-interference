/*
 * Scenario 06 · Resource E (events and timers) · temporal interference.
 * Module B — "Cart". Shows the amount due and checks that it does not change without the cart's involvement.
 * The cart itself cleans up its effects correctly.
 */
(function () {
  const TOTAL = '7,497 UAH';
  let timer = null;

  window.__registerModule('b', {
    mount(root, ctx) {
      root.innerHTML = `
        <p>Total due: <b class="price">${TOTAL}</b></p>
        <p style="font-size:13px;color:#5b6573">3 items</p>`;
      let reported = false;
      timer = setInterval(() => {
        const now = root.querySelector('.price').textContent;
        if (now !== TOTAL && !reported) {
          reported = true;
          ctx.log(`the amount due changed without the cart's involvement: "${now}"`, 'error');
        }
      }, 500);
    },
    unmount(root) {
      clearInterval(timer);
      root.innerHTML = '';
    },
  });
})();
