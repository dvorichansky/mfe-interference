/*
 * Scenario 04 · Resource DOM · write/write conflict outside the module's own subtree.
 * Module B — "Cart". Shows a dialog by adding it to document.body.
 *
 * Without protection: the dialog has id="modal", and the module finds it by a global lookup
 *   (getElementById / querySelector). The location "element #modal" is shared by both modules:
 *   W(B) ∩ W(A) ∋ #modal. While only one dialog is open, the intersection is "inactive".
 * With protection: a prefixed id (mf-b-modal) and work only through a reference to the module's own node,
 *   i.e., W(B) is limited to the nodes the module has created itself.
 */
(function () {
  const TEXT = 'Confirm the order of 3 items?';
  let myModal = null;

  function close(ctx) {
    const target = ctx.fix ? myModal : document.getElementById('modal');   // ← global lookup without protection
    if (!target) {
      return;
    }
    target.remove();
    if (target !== myModal) {
      ctx.log(`the "Close" button closed ANOTHER module's dialog (module ${target.dataset.owner.toUpperCase()}); its own remained open`, 'error');
    } else {
      ctx.log('closed its own dialog', 'ok');
      myModal = null;
    }
  }

  function open(ctx) {
    if (myModal && document.body.contains(myModal)) {
      return;
    }
    const el = document.createElement('div');
    el.id = ctx.fix ? 'mf-b-modal' : 'modal';
    el.dataset.owner = 'b';
    el.innerHTML = '<div class="modal-body"></div><button type="button" class="btn" data-close>Close</button>';
    document.body.appendChild(el);                                          // ← write outside the own subtree
    myModal = el;

    if (ctx.fix) {
      el.querySelector('.modal-body').textContent = TEXT;
    } else {
      document.querySelector('#modal .modal-body').textContent = TEXT;     // ← global lookup: the first #modal in the document
    }

    if (el.querySelector('.modal-body').textContent !== TEXT) {
      ctx.log('text went into ANOTHER module\'s dialog; its own dialog is empty', 'error');
    } else {
      ctx.log('opened the confirmation dialog', 'ok');
    }
    el.querySelector('[data-close]').addEventListener('click', () => close(ctx));
  }

  window.__registerModule('b', {
    mount(root, ctx) {
      root.innerHTML = '<button type="button" class="btn" data-open>Confirm order</button>';
      root.querySelector('[data-open]').addEventListener('click', () => open(ctx));
    },
    unmount(root) {
      if (myModal) {
        myModal.remove();
        myModal = null;
      }
      root.innerHTML = '';
    },
  });
})();
