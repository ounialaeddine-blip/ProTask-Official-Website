/* ProTask landing: interactive integrations map (hover / tap / keyboard) */
(function () {
  'use strict';
  var stage = document.getElementById('int-stage'), map = document.getElementById('int-map'), tip = document.getElementById('int-tip');
  if (!stage || !map || !tip) return;
  var fine = window.matchMedia('(hover:hover) and (pointer:fine)').matches, calm = window.matchMedia('(prefers-reduced-motion:reduce)').matches;
  var hots = Array.prototype.slice.call(map.querySelectorAll('.hot')), cur = null;

  function show(h) {
    if (cur && cur !== h) cur.classList.remove('is-on');
    cur = h; h.classList.add('is-on');
    tip.querySelector('b').textContent = h.dataset.name;
    var e = tip.querySelector('em'); e.textContent = h.dataset.st; e.className = h.dataset.st === 'Available' ? '' : 'soon';
    tip.querySelector('span').textContent = h.dataset.desc;
    var x = parseFloat(h.style.left), y = parseFloat(h.style.top);
    tip.style.left = x + '%'; tip.style.top = y + '%'; tip.hidden = false;
    tip.className = 'tip' + (y < 30 ? ' is-below' : '') + (x < 16 ? ' is-left' : x > 84 ? ' is-right' : '');
  }
  function hide() { if (cur) cur.classList.remove('is-on'); cur = null; tip.hidden = true; }

  hots.forEach(function (h) {
    h.addEventListener('mouseenter', function () { if (fine) show(h); });
    h.addEventListener('mouseleave', function () { if (fine) hide(); });
    h.addEventListener('focus', function () { if (h.matches(':focus-visible')) show(h); });
    h.addEventListener('blur', hide);
    h.addEventListener('click', function (e) { e.stopPropagation(); (cur === h && !fine) ? hide() : show(h); });
  });
  document.addEventListener('click', function (e) { if (!e.target.closest('.hot')) hide(); });
  document.addEventListener('keydown', function (e) { if (e.key === 'Escape') hide(); });

  /* spotlight that follows the pointer, gentle 3D tilt, custom cursor ring (mouse only) */
  if (fine && !calm) {
    var ring = document.createElement('div'); ring.className = 'stage-cursor'; ring.setAttribute('aria-hidden', 'true'); document.body.appendChild(ring);
    stage.classList.add('has-cursor');
    stage.addEventListener('pointermove', function (e) {
      var r = stage.getBoundingClientRect(), px = (e.clientX - r.left) / r.width, py = (e.clientY - r.top) / r.height;
      stage.style.setProperty('--mx', (px * 100) + '%'); stage.style.setProperty('--my', (py * 100) + '%');
      map.style.setProperty('--ry', ((px - .5) * 7).toFixed(2) + 'deg'); map.style.setProperty('--rx', ((.5 - py) * 5).toFixed(2) + 'deg');
      ring.style.transform = 'translate(' + e.clientX + 'px,' + e.clientY + 'px)'; ring.classList.add('is-on'); ring.classList.toggle('is-hot', !!e.target.closest('.hot'));
    });
    stage.addEventListener('pointerleave', function () { ring.classList.remove('is-on'); map.style.setProperty('--rx', '0deg'); map.style.setProperty('--ry', '0deg'); });
  }
})();
