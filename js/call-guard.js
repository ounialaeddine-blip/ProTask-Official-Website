/* =========================================================
   ProTask – asks before you leave a call for another page.
   Load on the live call and waiting room pages, before app.js.
   ========================================================= */
(function () {
  'use strict';
  var live = document.body.getAttribute('data-page') === 'live-call', leaving = false, target = null, box = null;

  function inCall() { return !leaving && !(live && window.PTFLOW.get().endedAt); }

  function dialog() {
    if (box) return box;
    box = document.createElement('dialog');
    box.className = 'cg';
    box.setAttribute('aria-labelledby', 'cg-title');
    box.innerHTML = '<h2 id="cg-title"></h2><p></p><div class="cg-actions">' +
      '<button type="button" class="cg-stay" autofocus></button>' +
      '<a class="cg-tab" target="_blank" rel="noopener">Open in a new tab</a>' +
      '<button type="button" class="cg-go">Leave and continue</button></div>';
    box.querySelector('h2').textContent = live ? 'Leave the call?' : 'Stop waiting?';
    box.querySelector('p').textContent = live ? 'Opening another page takes you out of this call.' : 'Opening another page takes you out of the waiting room.';
    box.querySelector('.cg-stay').textContent = live ? 'Stay in the call' : 'Keep waiting';
    box.querySelector('.cg-stay').onclick = box.querySelector('.cg-tab').onclick = function () { box.close(); };
    box.querySelector('.cg-go').onclick = function () {
      leaving = true;
      if (live) { window.PTFLOW.end(); window.PTACT.leave(); }
      location.href = target;
    };
    document.body.appendChild(box);
    return box;
  }

  document.addEventListener('click', function (e) {
    var a = e.target.closest ? e.target.closest('a[href]') : null;
    if (!a || !inCall() || a.closest('.cg') || a.target === '_blank' || e.button || e.ctrlKey || e.metaKey || e.shiftKey) return;
    var url = new URL(a.href, location.href);
    if (url.origin !== location.origin || url.pathname === location.pathname) return;
    e.preventDefault(); e.stopPropagation();
    target = url.href;
    dialog().querySelector('.cg-tab').href = target;
    box.showModal();
  }, true);

  /* Reload, Back, closing the tab: the browser shows its own question.
     Not in the waiting room, which moves on by itself. */
  if (live) window.addEventListener('beforeunload', function (e) {
    if (inCall()) { e.preventDefault(); e.returnValue = ''; }
  });
}());
