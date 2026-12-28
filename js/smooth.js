/* =========================================================
   ProTask – keeps the menu on screen while a page loads.
   Each page draws only after the server answers. Until then
   this shows the menu as it was on the previous page.
   Load right after <div id="app">.
   ========================================================= */
(function () {
  'use strict';
  var KEY = 'protask.shell.v1', app = document.getElementById('app');
  if (!app) return;
  try {
    var saved = sessionStorage.getItem(KEY);
    if (saved) {
      app.innerHTML = saved;
      var here = location.pathname.split('/').pop() + location.search;
      var links = app.querySelectorAll('.rail a.rail-i'), match = null;
      Array.prototype.forEach.call(links, function (a) { if (a.getAttribute('href') === here) match = a; });
      if (match) Array.prototype.forEach.call(links, function (a) { a.classList.toggle('is-active', a === match); });
      app.setAttribute('inert', ''); // nothing to click until the real page is drawn
      new MutationObserver(function (list, watch) { app.removeAttribute('inert'); watch.disconnect(); }).observe(app, { childList: true });
    }
  } catch (e) { /* storage blocked: the page simply loads as before */ }
  window.addEventListener('pagehide', function () {
    var shell = app.querySelector('.shell');
    if (!shell) return;
    var copy = shell.cloneNode(true), page = copy.querySelector('#page');
    if (page) page.innerHTML = '';
    try { sessionStorage.setItem(KEY, copy.outerHTML); } catch (e) {}
  });
}());
