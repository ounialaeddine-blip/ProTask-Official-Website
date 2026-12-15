/* ProTask whiteboard editor: infinite canvas, tools, selection, undo/redo, embeds.
   Items are DOM nodes inside a transformed "world" layer. Data shape: see wb-store.js. */
(function () {
  'use strict';
  var WB = window.PTWB = window.PTWB || {};
  var SVG = function (d, s) { return '<svg width="' + (s || 20) + '" height="' + (s || 20) + '" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + d + '</svg>'; };
  var TI = {
    select: '<path d="M5 3l14 8-6.2 1.6L9.8 19z"/>', hand: '<path d="M8 12V5.5a1.5 1.5 0 0 1 3 0V11m0-1.5a1.5 1.5 0 0 1 3 0V11m0-.5a1.5 1.5 0 0 1 3 0V15a6 6 0 0 1-6 6h-.5a5 5 0 0 1-4-2L4 15.5a1.6 1.6 0 0 1 2.4-2L8 15"/>',
    sticky: '<path d="M5 4h14v10l-6 6H5z"/><path d="M13 20v-6h6"/>', text: '<path d="M5 6V4h14v2M12 4v16M9 20h6"/>', shape: '<rect x="4" y="4" width="9" height="9" rx="1.5"/><circle cx="15.5" cy="15.5" r="5"/>',
    arrow: '<path d="M5 19L19 5M9 5h10v10"/>', pen: '<path d="M4 20l1-4L16.5 4.5a2.1 2.1 0 0 1 3 3L8 19z"/><path d="M14 7l3 3"/>', frame: '<path d="M7 3v18M17 3v18M3 7h18M3 17h18"/>',
    add: '<path d="M12 5v14M5 12h14"/>', undo: '<path d="M9 14L4 9l5-5"/><path d="M4 9h10a6 6 0 0 1 0 12h-3"/>', redo: '<path d="M15 14l5-5-5-5"/><path d="M20 9H10a6 6 0 0 0 0 12h3"/>',
    star: '<path d="M12 3.5l2.6 5.4 5.9.8-4.3 4.1 1 5.8L12 16.8l-5.2 2.8 1-5.8L3.5 9.7l5.9-.8z"/>', full: '<path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5"/>', close: '<path d="M6 6l12 12M18 6L6 18"/>',
    comment: '<path d="M4 5h16v11H9l-5 4z"/>', more: '<circle cx="5" cy="12" r="1.2"/><circle cx="12" cy="12" r="1.2"/><circle cx="19" cy="12" r="1.2"/>', chev: '<path d="M6 9l6 6 6-6"/>',
    share: '<circle cx="9" cy="8" r="3.2"/><path d="M3 20a6 6 0 0 1 12 0"/><path d="M18 8v6M15 11h6"/>', task: '<rect x="4" y="4" width="16" height="16" rx="3"/><path d="M8.5 12.5l2.5 2.5 4.5-5"/>',
    file: '<path d="M6 3h8l5 5v13H6z"/><path d="M14 3v5h5"/>', link: '<path d="M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1"/><path d="M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1"/>',
    image: '<rect x="3" y="4" width="18" height="16" rx="2"/><circle cx="9" cy="10" r="1.7"/><path d="M4 18l5-5 4 4 3-3 4 4"/>', trash: '<path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13"/>',
    dup: '<rect x="8" y="8" width="12" height="12" rx="2"/><path d="M16 8V5a1 1 0 0 0-1-1H5a1 1 0 0 0-1 1v10a1 1 0 0 0 1 1h3"/>', front: '<rect x="3" y="3" width="11" height="11" rx="1.5"/><rect x="10" y="10" width="11" height="11" rx="1.5" fill="currentColor" fill-opacity=".25"/>',
    back: '<rect x="10" y="10" width="11" height="11" rx="1.5"/><rect x="3" y="3" width="11" height="11" rx="1.5" fill="currentColor" fill-opacity=".25"/>', zin: '<path d="M12 5v14M5 12h14"/>', zout: '<path d="M5 12h14"/>',
    fit: '<path d="M4 9V5a1 1 0 0 1 1-1h4M20 9V5a1 1 0 0 0-1-1h-4M4 15v4a1 1 0 0 0 1 1h4M20 15v4a1 1 0 0 1-1 1h-4"/>', dash: '<path d="M4 12h4M10 12h4M16 12h4"/>', tasks: '<path d="M9 6h11M9 12h11M9 18h11M4 6l1 1 2-2M4 12l1 1 2-2M4 18l1 1 2-2"/>'
  };
  WB.TI = TI; WB.SVG = SVG;
  var $ = function (s, r) { return (r || document).querySelector(s); }, $$ = function (s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); };
  var TOOLS = [['select', 'Select', 'V'], ['hand', 'Hand (pan)', 'H'], ['sticky', 'Sticky note', 'S'], ['text', 'Text', 'T'], ['shape', 'Shape', 'R'], ['arrow', 'Connector arrow', 'A'], ['pen', 'Pen', 'P'], ['frame', 'Frame', 'F']];
  var HELP = [['V', 'Select'], ['H', 'Hand: drag to pan (or hold Space)'], ['S', 'Sticky note'], ['T', 'Text'], ['R', 'Shape'], ['A', 'Connector arrow'], ['P', 'Pen'], ['F', 'Frame'], ['C', 'Comment pin'], ['Double-click', 'New sticky, or edit the item'], ['Enter', 'Edit the selected item'], ['Tab', 'Select the next item'], ['Arrows', 'Nudge (Shift = 5×)'], ['Ctrl + D', 'Duplicate'], ['Ctrl + C / V', 'Copy and paste (also images and links)'], ['Ctrl + Z / Shift + Z', 'Undo / redo'], ['Ctrl + A', 'Select all'], ['[ and ]', 'Send back / bring forward'], ['Delete', 'Delete'], ['Shift + 1', 'Fit everything'], ['Ctrl + wheel', 'Zoom at the pointer'], ['Esc', 'Deselect, cancel, close']];

  WB.openEditor = function (host, board) {
    var PT = window.PT, esc = PT.esc, icon = PT.icon;
    var items = board.items, view = board.view, sel = [], tool = 'select', hist = { u: [], r: [] }, clip = null, saveT = 0, saveState = 'saved', commentsOn = true, editing = null, nextPos = 0;
    var el = {}, els = {}, vw = 0, vh = 0, pointers = {}, mode = null, space = false, lastTap = { t: 0, x: 0, y: 0 }, raf = 0, destroyed = false;

    host.innerHTML =
      '<div class="wb" id="wb"><div class="wb-vp" id="wb-vp" tabindex="0" role="application" aria-label="Whiteboard canvas. Press question mark for keyboard shortcuts."><div class="wb-world" id="wb-world"></div><div class="wb-marq" id="wb-marq" hidden></div><div class="wb-sel" id="wb-sel" hidden></div></div>' +
      '<div class="wb-top wb-chip wb-chip--l"><a class="wb-ib wb-back" href="whiteboard.html" aria-label="Back to all whiteboards" title="All whiteboards">' + SVG('<path d="M15 6l-6 6 6 6"/>', 18) + '</a><span class="wb-logo" aria-hidden="true">' + PT.icon('whiteboard', 18) + '</span><input class="wb-title" id="wb-title" maxlength="80" aria-label="Whiteboard title" value="' + esc(board.title) + '"><button class="wb-ib" id="wb-star" type="button" title="Star" aria-label="Star this whiteboard" aria-pressed="' + board.star + '">' + SVG(TI.star, 18) + '</button><button class="wb-ib" id="wb-menu" type="button" title="Whiteboard menu" aria-label="Whiteboard menu" aria-haspopup="menu" data-pop>' + SVG(TI.chev, 18) + '</button></div>' +
      '<div class="wb-top wb-chip wb-chip--r"><span class="wb-presence" id="wb-pres"></span><button class="wb-share" id="wb-share" type="button">' + SVG(TI.share, 18) + '<span>Share</span></button><button class="wb-ib" id="wb-more" type="button" title="More" aria-label="More options" aria-haspopup="menu" data-pop>' + SVG(TI.more, 18) + '</button><button class="wb-ib" id="wb-cm" type="button" title="Show or hide comments" aria-label="Show comments" aria-pressed="true">' + SVG(TI.comment, 18) + '</button><button class="wb-ib" id="wb-fs" type="button" title="Full screen" aria-label="Full screen" aria-pressed="false">' + SVG(TI.full, 18) + '</button><a class="wb-ib" href="whiteboard.html" title="Close" aria-label="Close whiteboard">' + SVG(TI.close, 18) + '</a></div>' +
      '<div class="wb-state" id="wb-state" role="status" aria-live="polite"></div>' +
      '<div class="wb-tools" id="wb-tools" role="toolbar" aria-label="Whiteboard tools" aria-orientation="horizontal">' +
      TOOLS.map(function (t) { return '<button class="wb-tb" type="button" data-tool="' + t[0] + '" aria-pressed="false" aria-label="' + t[1] + ' (' + t[2] + ')"><span class="wb-tip">' + t[1] + ' <kbd>' + t[2] + '</kbd></span>' + SVG(TI[t[0]], 20) + '</button>'; }).join('') +
      '<span class="wb-sep" aria-hidden="true"></span><button class="wb-tb wb-tb--add" type="button" id="wb-add" aria-haspopup="menu" aria-label="Add a task, file, link, image or comment" data-pop><span class="wb-tip">Add task, file, link, image</span>' + SVG(TI.add, 20) + '<span class="wb-tl">Add</span></button><span class="wb-sep" aria-hidden="true"></span>' +
      '<button class="wb-tb" type="button" id="wb-undo" aria-label="Undo (Ctrl+Z)" disabled><span class="wb-tip">Undo <kbd>Ctrl Z</kbd></span>' + SVG(TI.undo, 20) + '</button><button class="wb-tb" type="button" id="wb-redo" aria-label="Redo (Ctrl+Shift+Z)" disabled><span class="wb-tip">Redo <kbd>Ctrl ⇧ Z</kbd></span>' + SVG(TI.redo, 20) + '</button></div>' +
      '<div class="wb-ctx" id="wb-ctx" role="toolbar" aria-label="Selected item" hidden></div>' +
      '<div class="wb-br"><canvas class="wb-mini" id="wb-mini" width="176" height="112" aria-hidden="true"></canvas><div class="wb-zoom"><button class="wb-ib" id="wb-zo" type="button" aria-label="Zoom out" title="Zoom out">' + SVG(TI.zout, 16) + '</button><button class="wb-zv" id="wb-zv" type="button" aria-label="Reset zoom to 100%" title="Reset to 100%">100%</button><button class="wb-ib" id="wb-zi" type="button" aria-label="Zoom in" title="Zoom in">' + SVG(TI.zin, 16) + '</button><button class="wb-ib" id="wb-fit" type="button" aria-label="Fit everything" title="Fit everything (Shift+1)">' + SVG(TI.fit, 16) + '</button></div></div>' +
      '<div class="wb-thread" id="wb-thread" hidden></div><div class="wb-live sr-only" id="wb-live" aria-live="polite"></div></div>';
    ['wb', 'vp', 'world', 'marq', 'sel', 'ctx', 'mini', 'state', 'thread', 'live', 'title', 'zv'].forEach(function (k) { el[k] = document.getElementById('wb-' + k) || document.getElementById(k); });
    el.wb = document.getElementById('wb');

    /* ---------- helpers ---------- */
    var byId = function (id) { for (var i = 0; i < items.length; i++) if (items[i].id === id) return items[i]; return null; };
    var clone = function (it) { return Object.assign({}, it); };
    var say = function (m) { el.live.textContent = ''; setTimeout(function () { el.live.textContent = m; }, 30); };
    var NAMES = { sticky: 'Sticky note', text: 'Text', shape: 'Shape', arrow: 'Arrow', pen: 'Drawing', frame: 'Frame', task: 'Task card', file: 'File', link: 'Link', image: 'Image', comment: 'Comment' };
    function vpRect() { return el.vp.getBoundingClientRect(); }
    function toWorld(cx, cy) { var r = vpRect(); return [(cx - r.left - view.x) / view.z, (cy - r.top - view.y) / view.z]; }
    function toScreen(wx, wy) { return [wx * view.z + view.x, wy * view.z + view.y]; }
    function centerWorld() { var r = vpRect(); return [(r.width / 2 - view.x) / view.z, (r.height / 2 - view.y) / view.z]; }
    function itemsIn(ids) { return ids.map(byId).filter(Boolean); }
    function isLine(it) { return it.t === 'arrow' || it.t === 'pen'; }

    /* ---------- save + history ---------- */
    function setState(s) { saveState = s; el.state.textContent = s === 'saved' ? 'Saved' : s === 'saving' ? 'Saving…' : 'Not saved: storage is full'; el.state.className = 'wb-state' + (s === 'error' ? ' is-err' : ''); }
    function saveSoon() { setState('saving'); clearTimeout(saveT); saveT = setTimeout(flush, 350); }
    function flush() { clearTimeout(saveT); board.updated = Date.now(); var ok = WB.save(); setState(ok ? 'saved' : 'error'); if (!ok && !flush.warned) { flush.warned = 1; PT.toast('Not saved: your browser storage is full. Remove images or export the board.'); } }
    function snap() { hist.u.push(items.map(clone)); if (hist.u.length > 80) hist.u.shift(); hist.r = []; syncHist(); }
    function syncHist() { $('#wb-undo').disabled = !hist.u.length; $('#wb-redo').disabled = !hist.r.length; }
    function restore(list) { items.length = 0; list.forEach(function (i) { items.push(clone(i)); }); sel = sel.filter(byId); closeThread(); drawAll(); drawSel(); saveSoon(); syncHist(); }
    function undo() { if (!hist.u.length) return; hist.r.push(items.map(clone)); restore(hist.u.pop()); say('Undone'); }
    function redo() { if (!hist.r.length) return; hist.u.push(items.map(clone)); restore(hist.r.pop()); say('Redone'); }

    /* ---------- drawing items ---------- */
    function stickySize(it) { var n = (it.text || '').length, k = it.w / 200, px = n < 40 ? 26 : n < 90 ? 22 : n < 160 ? 18 : 15; return Math.round(px * Math.max(0.6, Math.min(1.6, k))); }
    function arrowSVG(it) {
      var e = WB.ends(it, byId), a = e[0], b = e[1], col = WB.INK[it.tc][0], sw = it.sw, ang = Math.atan2(b[1] - a[1], b[0] - a[0]), hs = 9 + sw * 2.2, h = '';
      function head(p, an) { return '<polygon points="' + p[0] + ',' + p[1] + ' ' + (p[0] - hs * Math.cos(an - 0.45)) + ',' + (p[1] - hs * Math.sin(an - 0.45)) + ' ' + (p[0] - hs * Math.cos(an + 0.45)) + ',' + (p[1] - hs * Math.sin(an + 0.45)) + '" fill="' + col + '"/>'; }
      var a2 = a, b2 = b;
      if (it.hd !== 'none') { b2 = [b[0] - Math.cos(ang) * hs * 0.6, b[1] - Math.sin(ang) * hs * 0.6]; }
      if (it.hd === 'both') { a2 = [a[0] + Math.cos(ang) * hs * 0.6, a[1] + Math.sin(ang) * hs * 0.6]; }
      h = '<line x1="' + a2[0] + '" y1="' + a2[1] + '" x2="' + b2[0] + '" y2="' + b2[1] + '" stroke="' + col + '" stroke-width="' + sw + '" stroke-linecap="round"' + (it.dash ? ' stroke-dasharray="' + sw * 3 + ' ' + sw * 2.5 + '"' : '') + '/>';
      if (it.hd !== 'none') h += head(b, ang); if (it.hd === 'both') h += head(a, ang + Math.PI);
      return h + '<line class="wb-hit" x1="' + a[0] + '" y1="' + a[1] + '" x2="' + b[0] + '" y2="' + b[1] + '" stroke="transparent" stroke-width="' + Math.max(18, sw + 14) + '"/>';
    }
    function penSVG(it) { var d = 'M' + it.pts.map(function (p) { return p[0].toFixed(1) + ' ' + p[1].toFixed(1); }).join(' L'); return '<path d="' + d + '" fill="none" stroke="' + WB.INK[it.tc][0] + '" stroke-width="' + it.sw + '" stroke-linecap="round" stroke-linejoin="round"/><path class="wb-hit" d="' + d + '" fill="none" stroke="transparent" stroke-width="' + Math.max(18, it.sw + 14) + '" stroke-linecap="round" stroke-linejoin="round"/>'; }
    function taskHTML(it) {
      var t = PT.tasks().filter(function (x) { return x.id === it.tid; })[0];
      if (!t) return '<div class="wb-miss">' + SVG(TI.task, 18) + '<b>Task no longer exists</b><span>It was deleted from the project.</span></div>';
      var st = PT.STATUS[t.status] || PT.STATUS.todo, p = PT.P(t.p) || { name: '' }, m = PT.M(t.who) || { name: '—' };
      return '<div class="wb-th"><span class="wb-tk">' + SVG(TI.task, 15) + '</span><b>' + esc(t.title) + '</b></div><div class="wb-ts">Task in <span>' + esc(p.name) + '</span></div>' +
        '<div class="wb-tbl"><div><span>Status</span><button type="button" class="wb-chipst" data-act="status" data-pop style="--c:' + st.c + '"><i></i>' + esc(st.n) + '</button></div><div><span>Assignee</span><em>' + PT.avatar(t.who, 20) + esc(m.name) + '</em></div><div><span>Due date</span><em>' + esc(PT.dueLabel(t)) + '</em></div><div><span>Priority</span><em><i class="wb-flag wb-' + t.priority.toLowerCase() + '"></i>' + esc(t.priority) + '</em></div></div>';
    }
    function fileHTML(it) {
      var f = PT.files().filter(function (x) { return x.id === it.fid; })[0];
      if (!f) return '<div class="wb-miss">' + SVG(TI.file, 18) + '<b>File no longer exists</b><span>It was removed from Files.</span></div>';
      var p = PT.P(f.p) || { name: '' };
      return '<div class="wb-fprev wb-k-' + esc(f.kind) + '"><span>' + esc((f.type || 'File').toUpperCase()) + '</span></div><div class="wb-fb"><b>' + esc(f.name) + '</b><small>' + esc(f.type) + ' · ' + esc(f.size) + ' · ' + esc(p.name) + '</small><a class="wb-open" href="files.html?f=' + encodeURIComponent(f.id) + '" data-act="nav">Open in Files</a></div>';
    }
    function host_(u) { try { return new URL(u).hostname.replace(/^www\./, ''); } catch (e) { return u; } }
    function inner(it) {
      switch (it.t) {
        case 'sticky': return '<div class="wb-tx" style="font-size:' + stickySize(it) + 'px">' + esc(it.text) + '</div>';
        case 'text': return '<div class="wb-tx">' + esc(it.text) + '</div>';
        case 'shape': return (it.k === 'diamond' ? '<svg class="wb-dm" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true"><polygon points="50,2 98,50 50,98 2,50" vector-effect="non-scaling-stroke"/></svg>' : '') + '<div class="wb-tx">' + esc(it.text) + '</div>';
        case 'frame': return '<svg class="wb-fr" width="100%" height="100%" aria-hidden="true"><rect x="0" y="0" width="100%" height="100%" rx="10" class="wb-frb"/><rect x="0" y="0" width="100%" height="100%" rx="10" fill="none" stroke="transparent" stroke-width="18" pointer-events="stroke"/></svg><div class="wb-ft">' + esc(it.title || 'Frame') + '</div>';
        case 'task': return taskHTML(it);
        case 'file': return fileHTML(it);
        case 'link': return '<span class="wb-lk">' + SVG(TI.link, 18) + '</span><div class="wb-lb"><b>' + esc(it.title || host_(it.url)) + '</b><small>' + esc(host_(it.url)) + '</small></div><a class="wb-open wb-open--ic" href="' + esc(it.url) + '" target="_blank" rel="noopener noreferrer" data-act="nav" aria-label="Open link in a new tab">' + SVG('<path d="M14 4h6v6M20 4l-9 9M18 14v5H5V6h5"/>', 16) + '</a>';
        case 'image': return '<img src="' + it.src + '" alt="' + esc(it.name || 'Image') + '" draggable="false">';
        case 'comment': return '<span class="wb-pin">' + (it.thread.length ? PT.avatar(it.thread[0].by, 28) : SVG(TI.comment, 16)) + '</span>' + (it.thread.length > 1 ? '<b class="wb-pn">' + it.thread.length + '</b>' : '');
      }
      return '';
    }
    function label(it) { var s = it.text || it.title || (it.t === 'task' ? ((PT.tasks().filter(function (x) { return x.id === it.tid; })[0] || {}).title) : '') || ''; return NAMES[it.t] + (s ? ': ' + String(s).slice(0, 60) : ''); }
    function draw(it) {
      var d = els[it.id];
      if (!d) { d = els[it.id] = document.createElement(isLine(it) ? 'div' : 'div'); d.dataset.id = it.id; d.setAttribute('role', 'group'); d.tabIndex = -1; el.world.appendChild(d); }
      d.className = 'wb-it wb-' + it.t + (it.t === 'sticky' ? '' : '') + (sel.indexOf(it.id) > -1 ? ' is-sel' : '');
      d.setAttribute('aria-label', label(it));
      if (isLine(it)) {
        d.style.cssText = 'left:0;top:0;width:0;height:0';
        d.innerHTML = '<svg width="1" height="1" style="overflow:visible" aria-hidden="true">' + (it.t === 'arrow' ? arrowSVG(it) : penSVG(it)) + '</svg>'; return;
      }
      var s = 'left:' + it.x + 'px;top:' + it.y + 'px;';
      if (it.t !== 'comment') s += 'width:' + it.w + 'px;height:' + it.h + 'px;';
      if (it.t === 'sticky') s += 'background:' + WB.COLORS[it.c][0] + ';';
      if (it.t === 'shape') { var fc = it.c === 'none' ? '#fff' : WB.COLORS[it.c][0]; s += 'background:' + fc + ';--sf:' + fc + ';'; d.dataset.k = it.k; }
      if (it.t === 'text') { s += 'font-size:' + WB.TEXT_PX[it.size] + 'px;color:' + WB.INK[it.tc][0] + ';text-align:' + it.al + ';'; d.classList.toggle('is-sans', it.f === 'sans'); }
      d.style.cssText = s; d.innerHTML = inner(it);
      if (it.t === 'text') { var h = d.firstChild.scrollHeight; if (h && Math.abs(h - it.h) > 2) { it.h = Math.max(32, h); d.style.height = it.h + 'px'; } }
    }
    function drawAll() { $$('.wb-it', el.world).forEach(function (n) { n.remove(); }); els = {}; items.forEach(draw); applyView(); }
    function reorder() { items.forEach(function (it) { if (els[it.id]) el.world.appendChild(els[it.id]); }); }
    function redrawLines(ids) { items.forEach(function (it) { if (it.t === 'arrow' && ((it.from && ids.indexOf(it.from) > -1) || (it.to && ids.indexOf(it.to) > -1))) draw(it); }); }
    function redrawTasks() { items.forEach(function (it) { if (it.t === 'task') draw(it); }); drawSel(); }

    /* ---------- view ---------- */
    function applyView() {
      el.world.style.transform = 'translate(' + view.x + 'px,' + view.y + 'px) scale(' + view.z + ')';
      var g = 24 * view.z; el.vp.style.backgroundSize = g + 'px ' + g + 'px'; el.vp.style.backgroundPosition = (view.x % g) + 'px ' + (view.y % g) + 'px';
      el.vp.classList.toggle('no-grid', !board.grid || view.z < 0.3); el.zv.textContent = Math.round(view.z * 100) + '%';
      el.wb.style.setProperty('--z', view.z); drawSel(); miniSoon();
    }
    function zoomAt(nz, cx, cy) { nz = Math.max(0.1, Math.min(4, nz)); view.x = cx - (cx - view.x) * nz / view.z; view.y = cy - (cy - view.y) * nz / view.z; view.z = nz; applyView(); saveSoon(); }
    function zoomCenter(f) { var r = vpRect(); zoomAt(view.z * f, r.width / 2, r.height / 2); }
    function fit(list) {
      var l = list && list.length ? list : items, b = WB.bounds(l, byId), r = vpRect(); if (!b) { view.x = r.width / 2; view.y = r.height / 2; view.z = 1; applyView(); return; }
      var padT = 90, padB = 110, z = Math.max(0.1, Math.min(1.5, Math.min((r.width - 80) / b.w, (r.height - padT - padB) / b.h)));
      view.z = z; view.x = (r.width - b.w * z) / 2 - b.x * z; view.y = padT + (r.height - padT - padB - b.h * z) / 2 - b.y * z; applyView(); saveSoon();
    }
    function panBy(dx, dy) { view.x += dx; view.y += dy; applyView(); saveSoon(); }

    /* ---------- minimap ---------- */
    function miniSoon() { if (!raf) raf = requestAnimationFrame(function () { raf = 0; drawMini(); }); }
    function drawMini() {
      var c = el.mini; if (!c.offsetParent) return; var g = c.getContext('2d'), W = c.width, H = c.height; g.clearRect(0, 0, W, H);
      var r = vpRect(), vb = { x: -view.x / view.z, y: -view.y / view.z, w: r.width / view.z, h: r.height / view.z }, b = WB.bounds(items, byId) || vb;
      var x0 = Math.min(b.x, vb.x), y0 = Math.min(b.y, vb.y), x1 = Math.max(b.x + b.w, vb.x + vb.w), y1 = Math.max(b.y + b.h, vb.y + vb.h), s = Math.min((W - 12) / (x1 - x0), (H - 12) / (y1 - y0)), ox = (W - (x1 - x0) * s) / 2 - x0 * s, oy = (H - (y1 - y0) * s) / 2 - y0 * s;
      c._m = { s: s, ox: ox, oy: oy };
      items.forEach(function (it) { var q = WB.bbox(it, byId); g.fillStyle = it.t === 'sticky' ? WB.COLORS[it.c][0] : it.t === 'frame' ? 'rgba(102,71,240,.12)' : it.t === 'task' ? '#6647f0' : '#8a94a8'; g.fillRect(q.x * s + ox, q.y * s + oy, Math.max(2, q.w * s), Math.max(2, q.h * s)); });
      g.strokeStyle = '#6647f0'; g.lineWidth = 1.5; g.fillStyle = 'rgba(102,71,240,.08)'; g.fillRect(vb.x * s + ox, vb.y * s + oy, vb.w * s, vb.h * s); g.strokeRect(vb.x * s + ox, vb.y * s + oy, vb.w * s, vb.h * s);
    }
    el.mini.addEventListener('pointerdown', function (e) {
      var m = el.mini._m; if (!m) return; var mv = function (ev) { var rc = el.mini.getBoundingClientRect(), x = ((ev.clientX - rc.left) * el.mini.width / rc.width - m.ox) / m.s, y = ((ev.clientY - rc.top) * el.mini.height / rc.height - m.oy) / m.s, r = vpRect(); view.x = r.width / 2 - x * view.z; view.y = r.height / 2 - y * view.z; applyView(); };
      el.mini.setPointerCapture(e.pointerId); mv(e); el.mini.onpointermove = mv; el.mini.onpointerup = function () { el.mini.onpointermove = null; saveSoon(); };
    });

    /* ---------- selection overlay + context bar ---------- */
    var HANDLES = ['nw', 'n', 'ne', 'e', 'se', 's', 'sw', 'w'];
    function selBox() { var l = itemsIn(sel); return l.length ? WB.bounds(l, byId) : null; }
    function drawSel() {
      items.forEach(function (it) { var d = els[it.id]; if (d) d.classList.toggle('is-sel', sel.indexOf(it.id) > -1); });
      var b = selBox(); if (!b || mode && mode.k === 'marquee') { el.sel.hidden = true; el.ctx.hidden = true; return; }
      var s = toScreen(b.x, b.y), w = b.w * view.z, h = b.h * view.z; el.sel.hidden = false;
      el.sel.style.cssText = 'left:' + s[0] + 'px;top:' + s[1] + 'px;width:' + w + 'px;height:' + h + 'px';
      var one = sel.length === 1 ? byId(sel[0]) : null, hh = '';
      if (one && one.t === 'arrow') { var e = WB.ends(one, byId); [0, 1].forEach(function (i) { var p = toScreen(e[i][0], e[i][1]); hh += '<i class="wb-ep" data-end="' + i + '" style="left:' + (p[0] - s[0]) + 'px;top:' + (p[1] - s[1]) + 'px"></i>'; }); el.sel.className = 'wb-sel wb-sel--line'; }
      else { el.sel.className = 'wb-sel'; if (one && !isLine(one) && one.t !== 'comment' && one.t !== 'link' && !(editing)) HANDLES.forEach(function (n) { if (one.t === 'text' && n.length === 2 || (one.t === 'text' && (n === 'n' || n === 's'))) return; hh += '<i class="wb-h wb-h-' + n + '" data-h="' + n + '"></i>'; }); }
      el.sel.innerHTML = hh; placeCtx(s, w, h);
    }
    function colorBtns(map, cur, kind) { return Object.keys(map).map(function (k) { return '<button type="button" class="wb-sw" data-set="' + kind + ':' + k + '" style="background:' + map[k][0] + '" aria-label="' + map[k][1] + '" aria-pressed="' + (cur === k) + '"></button>'; }).join(''); }
    function placeCtx(s, w, h) {
      var l = itemsIn(sel), one = l.length === 1 ? l[0] : null, h_ = '';
      if (editing || mode && (mode.k === 'move' || mode.k === 'resize' || mode.k === 'end')) { el.ctx.hidden = true; return; }
      var stk = l.filter(function (i) { return i.t === 'sticky'; });
      if (l.length && l.every(function (i) { return i.t === 'sticky'; })) h_ += '<span class="wb-cg">' + colorBtns(WB.COLORS, one ? one.c : '', 'c') + '</span>';
      else if (one && one.t === 'shape') h_ += '<span class="wb-cg">' + colorBtns(Object.assign({ none: ['#ffffff', 'None'] }, WB.COLORS), one.c, 'c') + '</span><span class="wb-cg">' + ['rect', 'round', 'ellipse', 'diamond'].map(function (k) { return '<button type="button" class="wb-cb" data-set="k:' + k + '" aria-pressed="' + (one.k === k) + '" aria-label="' + k + ' shape">' + SVG(k === 'rect' ? '<rect x="4" y="6" width="16" height="12"/>' : k === 'round' ? '<rect x="4" y="6" width="16" height="12" rx="5"/>' : k === 'ellipse' ? '<ellipse cx="12" cy="12" rx="8" ry="6"/>' : '<path d="M12 4l8 8-8 8-8-8z"/>', 18) + '</button>'; }).join('') + '</span>';
      else if (one && (one.t === 'text' || one.t === 'arrow' || one.t === 'pen')) h_ += '<span class="wb-cg">' + colorBtns(WB.INK, one.tc, 'tc') + '</span>';
      if (one && one.t === 'text') h_ += '<span class="wb-cg">' + ['s', 'm', 'l', 'xl'].map(function (k) { return '<button type="button" class="wb-cb wb-cb--t" data-set="size:' + k + '" aria-pressed="' + (one.size === k) + '" aria-label="Text size ' + k.toUpperCase() + '">' + k.toUpperCase() + '</button>'; }).join('') + '<button type="button" class="wb-cb wb-cb--t" data-set="f:' + (one.f === 'hand' ? 'sans' : 'hand') + '" aria-label="Switch font">Aa</button></span>';
      if (one && one.t === 'arrow') h_ += '<span class="wb-cg"><button type="button" class="wb-cb" data-set="dash" aria-pressed="' + !!one.dash + '" aria-label="Dashed line">' + SVG(TI.dash, 18) + '</button><button type="button" class="wb-cb wb-cb--t" data-set="hd:' + (one.hd === 'end' ? 'both' : one.hd === 'both' ? 'none' : 'end') + '" aria-label="Change arrowheads">' + (one.hd === 'end' ? '→' : one.hd === 'both' ? '↔' : '—') + '</button></span>';
      if (stk.length) h_ += '<button type="button" class="wb-cb wb-cb--w" data-do="totasks">' + SVG(TI.tasks, 18) + '<span>Turn into task' + (stk.length > 1 ? 's' : '') + '</span></button>';
      h_ += '<span class="wb-cg"><button type="button" class="wb-cb" data-do="dup" aria-label="Duplicate (Ctrl+D)" title="Duplicate">' + SVG(TI.dup, 18) + '</button><button type="button" class="wb-cb" data-do="front" aria-label="Bring to front" title="Bring to front">' + SVG(TI.front, 18) + '</button><button type="button" class="wb-cb" data-do="back" aria-label="Send to back" title="Send to back">' + SVG(TI.back, 18) + '</button><button type="button" class="wb-cb wb-cb--danger" data-do="del" aria-label="Delete (Delete key)" title="Delete">' + SVG(TI.trash, 18) + '</button></span>';
      el.ctx.innerHTML = h_; el.ctx.hidden = false;
      var cw = el.ctx.offsetWidth, ch = el.ctx.offsetHeight, r = vpRect(), x = s[0] + w / 2 - cw / 2, y = s[1] - ch - 14;
      if (y < 64) y = s[1] + h + 14; x = Math.max(8, Math.min(x, r.width - cw - 8)); y = Math.max(64, Math.min(y, r.height - ch - 84));
      el.ctx.style.left = x + 'px'; el.ctx.style.top = y + 'px';
    }

    /* ---------- selection / mutation api ---------- */
    function select(ids, add) {
      ids = ids.filter(byId); if (add) { ids.forEach(function (i) { var k = sel.indexOf(i); if (k > -1) sel.splice(k, 1); else sel.push(i); }); } else sel = ids; closeThread(); drawSel();
      if (sel.length === 1) say(label(byId(sel[0])) + ' selected'); else if (sel.length > 1) say(sel.length + ' items selected');
    }
    function add(it, silent) { var c = WB.clean(it); if (!c) return null; if (c.t === 'frame') items.unshift(c); else items.push(c); draw(c); if (c.t === 'frame') reorder(); if (!silent) saveSoon(); return c; }
    function detachArrows(ids) { items.forEach(function (a) { if (a.t === 'arrow' && ids.indexOf(a.id) < 0 && ((a.from && ids.indexOf(a.from) > -1) || (a.to && ids.indexOf(a.to) > -1))) { var e = WB.ends(a, byId); if (a.from && ids.indexOf(a.from) > -1) { a.a = e[0]; a.from = null; } if (a.to && ids.indexOf(a.to) > -1) { a.b = e[1]; a.to = null; } draw(a); } }); }
    function remove(ids) {
      if (!ids.length) return; snap(); detachArrows(ids);
      ids.forEach(function (id) { var i = items.indexOf(byId(id)); if (i > -1) items.splice(i, 1); if (els[id]) { els[id].remove(); delete els[id]; } }); sel = sel.filter(byId); closeThread(); drawSel(); saveSoon(); say(ids.length + ' deleted');
    }
    function duplicate(ids) {
      var src = itemsIn(ids); if (!src.length) return; snap(); var map = {}, out = [];
      src.forEach(function (it) { var c = clone(it); map[it.id] = c.id = WB.uid(); if (isLine(c)) { if (c.a) { c.a = [c.a[0] + 24, c.a[1] + 24]; c.b = [c.b[0] + 24, c.b[1] + 24]; } if (c.pts) c.pts = c.pts.map(function (p) { return [p[0] + 24, p[1] + 24]; }); } else { c.x += 24; c.y += 24; } out.push(c); });
      out.forEach(function (c) { if (c.t === 'arrow') { var inF = c.from && map[c.from], inT = c.to && map[c.to]; if (inF && inT) { c.from = map[c.from]; c.to = map[c.to]; } else { var e = WB.ends(c, byId); c.a = [e[0][0] + 24, e[0][1] + 24]; c.b = [e[1][0] + 24, e[1][1] + 24]; c.from = c.to = null; } } });
      out.forEach(function (c) { if (c.t === 'frame') items.unshift(c); else items.push(c); }); items.forEach(function (it) { if (!els[it.id]) draw(it); }); reorder(); select(out.map(function (c) { return c.id; })); saveSoon();
    }
    function moveBy(list, dx, dy) {
      list.forEach(function (it) { if (it.t === 'pen') { it.pts = it.pts.map(function (p) { return [p[0] + dx, p[1] + dy]; }); } else if (it.t === 'arrow') { var e = WB.ends(it, byId); it.a = [e[0][0] + dx, e[0][1] + dy]; it.b = [e[1][0] + dx, e[1][1] + dy]; it.from = it.to = null; } else { it.x += dx; it.y += dy; } });
    }
    function contained(fr) { return items.filter(function (o) { if (o === fr || o.t === 'frame') return false; var b = WB.bbox(o, byId); return b.x >= fr.x && b.y >= fr.y && b.x + b.w <= fr.x + fr.w && b.y + b.h <= fr.y + fr.h; }); }
    function applySet(kind, val) {
      var l = itemsIn(sel); if (!l.length) return; snap();
      l.forEach(function (it) {
        if (kind === 'c' && (it.t === 'sticky' || it.t === 'shape')) it.c = val; else if (kind === 'k' && it.t === 'shape') it.k = val; else if (kind === 'tc') it.tc = val; else if (kind === 'size' && it.t === 'text') { it.size = val; } else if (kind === 'f' && it.t === 'text') it.f = val; else if (kind === 'dash' && it.t === 'arrow') it.dash = !it.dash; else if (kind === 'hd' && it.t === 'arrow') it.hd = val; draw(it);
      }); redrawLines(sel); drawSel(); saveSoon();
    }
    function z(dir) { var l = itemsIn(sel); if (!l.length) return; snap(); l.forEach(function (it) { var i = items.indexOf(it); items.splice(i, 1); }); if (dir > 0) l.forEach(function (it) { items.push(it); }); else l.slice().reverse().forEach(function (it) { items.unshift(it); }); reorder(); saveSoon(); say(dir > 0 ? 'Brought to front' : 'Sent to back'); }

    /* ---------- hit testing ---------- */
    function itemAt(wx, wy, skip) {
      for (var i = items.length - 1; i >= 0; i--) { var it = items[i]; if (isLine(it) || it.t === 'frame' || it.t === 'comment' || it.id === skip) continue; if (wx >= it.x - 6 && wx <= it.x + it.w + 6 && wy >= it.y - 6 && wy <= it.y + it.h + 6) return it; }
      return null;
    }
    function clearTargets() { $$('.wb-target', el.world).forEach(function (n) { n.classList.remove('wb-target'); }); }

    /* ---------- tools ---------- */
    function setTool(t) {
      if (editing) endEdit(true); tool = t; el.wb.dataset.tool = t;
      $$('#wb-tools [data-tool]').forEach(function (b) { b.setAttribute('aria-pressed', b.dataset.tool === t); });
      el.vp.style.cursor = ''; if (t !== 'select') { sel = []; drawSel(); }
    }
    function place(kind, cx, cy, extra) {
      var d = WB.SIZES[kind] || [200, 120], it = Object.assign({ t: kind, x: cx - d[0] / 2, y: cy - d[1] / 2, w: d[0], h: d[1] }, extra || {});
      if (kind === 'sticky') { it.c = it.c || ['yellow', 'blue', 'lilac', 'pink', 'mint', 'peach'][nextPos++ % 6]; it.text = ''; }
      if (kind === 'text') { it.text = ''; it.size = 'm'; it.f = 'hand'; it.tc = 'ink'; it.x = cx - 20; it.y = cy - 20; }
      if (kind === 'shape') { it.k = it.k || 'rect'; it.c = 'none'; it.text = ''; }
      if (kind === 'frame') { it.title = 'Frame'; }
      snap(); var c = add(it); if (!c) return null; select([c.id]); return c;
    }
    function spot() { var c = centerWorld(), o = (nextPos++ % 6) * 24; return [c[0] + o, c[1] + o]; }
    function addAtCentre(kind, extra) { var p = spot(), c = place(kind, p[0], p[1], extra); if (c && (kind === 'sticky' || kind === 'text' || kind === 'shape')) startEdit(c.id); setTool('select'); if (c) select([c.id]); say(NAMES[kind] + ' added'); return c; }

    /* ---------- text editing ---------- */
    function startEdit(id) {
      var it = byId(id), d = els[id]; if (!it || !d || !/^(sticky|text|shape|frame)$/.test(it.t)) return; if (editing) endEdit(true);
      var t = it.t === 'frame' ? d.querySelector('.wb-ft') : d.querySelector('.wb-tx'); if (!t) return;
      editing = { id: id, node: t, before: it.t === 'frame' ? it.title : it.text }; t.contentEditable = 'plaintext-only'; if (t.contentEditable !== 'plaintext-only') t.contentEditable = 'true';
      t.classList.add('is-edit'); t.setAttribute('role', 'textbox'); t.setAttribute('aria-label', 'Edit text'); t.focus(); var r = document.createRange(); r.selectNodeContents(t); var s = getSelection(); s.removeAllRanges(); s.addRange(r); drawSel();
      t.onkeydown = function (e) { if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); endEdit(true); } else if (e.key === 'Enter' && (e.ctrlKey || e.metaKey || it.t === 'frame')) { e.preventDefault(); endEdit(true); } e.stopPropagation(); };
      t.onblur = function () { if (editing && editing.node === t) endEdit(true); };
      t.oninput = function () { if (it.t === 'sticky') t.style.fontSize = stickySize(Object.assign({}, it, { text: t.textContent })) + 'px'; };
      t.onpaste = function (e) { e.preventDefault(); var x = (e.clipboardData || window.clipboardData).getData('text'); document.execCommand('insertText', false, x); };
    }
    function endEdit(commit) {
      if (!editing) return; var e = editing, it = byId(e.id); editing = null; e.node.onblur = null;
      if (it && commit) { var v = e.node.textContent.replace(/ /g, ' '); if (it.t === 'frame') { v = v.replace(/\s+/g, ' ').trim().slice(0, 80) || 'Frame'; if (v !== e.before) { snap(); it.title = v; } } else { v = v.slice(0, it.t === 'text' ? 3000 : 1500); if (v !== e.before) { snap(); it.text = v; } } if (it.t === 'text' && !it.text.trim()) { remove([it.id]); } else { draw(it); saveSoon(); } }
      else if (it) draw(it);
      el.vp.focus({ preventScroll: true }); drawSel();
    }

    /* ---------- pointer handling ---------- */
    function itemFromEvent(e) { var n = e.target.closest && e.target.closest('.wb-it'); return n ? byId(n.dataset.id) : null; }
    function dist(a, b) { return Math.hypot(a.x - b.x, a.y - b.y); }
    el.vp.addEventListener('pointerdown', function (e) {
      if (e.button > 0 && e.pointerType === 'mouse' && e.button !== 1) return;
      if (e.target.closest('.wb-ctx,.wb-thread')) return;
      if (editing && e.target.closest('.is-edit')) return;
      if (editing) endEdit(true); closeThread();
      pointers[e.pointerId] = { x: e.clientX, y: e.clientY }; el.vp.setPointerCapture(e.pointerId);
      var ids = Object.keys(pointers);
      if (ids.length === 2) { var a = pointers[ids[0]], b = pointers[ids[1]]; mode = { k: 'pinch', d: dist(a, b), z: view.z, mx: (a.x + b.x) / 2, my: (a.y + b.y) / 2, vx: view.x, vy: view.y }; clearTargets(); el.marq.hidden = true; drawSel(); return; }
      if (ids.length > 2) return;
      var w = toWorld(e.clientX, e.clientY), it = itemFromEvent(e), hd = e.target.closest('[data-h]'), ep = e.target.closest('[data-end]');
      var act = e.target.closest('[data-act]');
      var now = Date.now(), dbl = now - lastTap.t < 320 && Math.hypot(e.clientX - lastTap.x, e.clientY - lastTap.y) < 14; lastTap = { t: now, x: e.clientX, y: e.clientY };
      if (e.button === 1 || tool === 'hand' || space) { mode = { k: 'pan', sx: e.clientX, sy: e.clientY, vx: view.x, vy: view.y }; el.vp.classList.add('is-pan'); return; }
      if (ep && sel.length === 1) { snap(); mode = { k: 'end', i: +ep.dataset.end, it: byId(sel[0]), moved: true }; return; }
      if (hd && sel.length === 1) { snap(); var o = byId(sel[0]); mode = { k: 'resize', h: hd.dataset.h, it: o, o: clone(o), sx: w[0], sy: w[1], ar: o.w / o.h }; return; }
      if (tool === 'select') {
        if (dbl) { lastTap.t = 0; if (it && /^(sticky|text|shape)$/.test(it.t)) { select([it.id]); startEdit(it.id); return; } if (it && it.t === 'frame') { select([it.id]); startEdit(it.id); return; } if (!it) { var s = place('sticky', w[0], w[1]); if (s) startEdit(s.id); return; } }
        if (act && it && it.t !== 'frame') { mode = { k: 'click', it: it, ax: e.clientX, ay: e.clientY, tgt: act }; select([it.id]); return; }
        if (it) {
          if (e.shiftKey) { select([it.id], true); mode = null; return; }
          if (sel.indexOf(it.id) < 0) select([it.id]);
          mode = { k: 'move', sx: w[0], sy: w[1], ax: e.clientX, ay: e.clientY, did: false, snapped: false, list: null, clickIt: it }; return;
        }
        if (!e.shiftKey) { sel = []; drawSel(); }
        mode = { k: 'marquee', sx: w[0], sy: w[1], cx: e.clientX, cy: e.clientY, base: e.shiftKey ? sel.slice() : [] }; return;
      }
      if (tool === 'pen') { mode = { k: 'pen', pts: [[w[0], w[1]]], el: null }; var d = document.createElementNS('http://www.w3.org/2000/svg', 'svg'); d.setAttribute('class', 'wb-live-pen'); d.style.cssText = 'position:absolute;left:0;top:0;overflow:visible;pointer-events:none'; d.innerHTML = '<path fill="none" stroke="' + WB.INK.ink[0] + '" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/>'; el.world.appendChild(d); mode.el = d; return; }
      if (tool === 'arrow') { var st = itemAt(w[0], w[1]); mode = { k: 'arrow', a: w, from: st ? st.id : null, to: null, b: w }; var s2 = document.createElementNS('http://www.w3.org/2000/svg', 'svg'); s2.setAttribute('class', 'wb-live-pen'); s2.style.cssText = 'position:absolute;left:0;top:0;overflow:visible;pointer-events:none'; s2.innerHTML = '<line stroke="#1c2333" stroke-width="3" stroke-linecap="round" stroke-dasharray="1 7"/>'; el.world.appendChild(s2); mode.el = s2; if (st) els[st.id].classList.add('wb-target'); return; }
      if (tool === 'comment') { snap(); var p = add({ t: 'comment', x: w[0] - 17, y: w[1] - 17, thread: [] }); setTool('select'); select([p.id]); openThread(p, true); return; }
      mode = { k: 'draw', tool: tool, sx: w[0], sy: w[1], cx: e.clientX, cy: e.clientY, ghost: null };
    });
    el.vp.addEventListener('pointermove', function (e) {
      if (!pointers[e.pointerId]) return; pointers[e.pointerId] = { x: e.clientX, y: e.clientY }; if (!mode) return;
      var w = toWorld(e.clientX, e.clientY), m = mode;
      if (m.k === 'pinch') { var ids = Object.keys(pointers); if (ids.length < 2) return; var a = pointers[ids[0]], b = pointers[ids[1]], nz = Math.max(0.1, Math.min(4, m.z * dist(a, b) / m.d)), r = vpRect(), cx = (a.x + b.x) / 2 - r.left, cy = (a.y + b.y) / 2 - r.top, ox = m.mx - r.left, oy = m.my - r.top; view.x = cx - (ox - m.vx) * nz / m.z; view.y = cy - (oy - m.vy) * nz / m.z; view.z = nz; applyView(); return; }
      if (m.k === 'pan') { view.x = m.vx + e.clientX - m.sx; view.y = m.vy + e.clientY - m.sy; applyView(); return; }
      if (m.k === 'move') {
        if (!m.did && Math.hypot(e.clientX - m.ax, e.clientY - m.ay) < 4) return;
        if (!m.did) { m.did = true; snap(); var base = itemsIn(sel), extra = []; base.forEach(function (o) { if (o.t === 'frame') contained(o).forEach(function (c) { if (base.indexOf(c) < 0 && extra.indexOf(c) < 0) extra.push(c); }); }); m.list = base.concat(extra); m.last = [m.sx, m.sy]; el.ctx.hidden = true; }
        var dx = w[0] - m.last[0], dy = w[1] - m.last[1]; if (!e.altKey) { dx = Math.round((w[0] - m.sx) / 8) * 8 - Math.round((m.last[0] - m.sx) / 8) * 8; dy = Math.round((w[1] - m.sy) / 8) * 8 - Math.round((m.last[1] - m.sy) / 8) * 8; if (!dx && !dy) return; m.last = [m.last[0] + dx, m.last[1] + dy]; } else m.last = [w[0], w[1]];
        moveBy(m.list, dx, dy); var mv = m.list.map(function (o) { return o.id; }); m.list.forEach(draw); redrawLines(mv); drawSel(); return;
      }
      if (m.k === 'resize') { resizeTo(m, w, e.shiftKey); return; }
      if (m.k === 'end') { var t = itemAt(w[0], w[1], m.i === 0 ? m.it.to : m.it.from); clearTargets(); if (t) els[t.id].classList.add('wb-target'); m.target = t; if (m.i === 0) { m.it.a = w; m.it.from = null; } else { m.it.b = w; m.it.to = null; } if (t) { if (m.i === 0) m.it.from = t.id; else m.it.to = t.id; } draw(m.it); drawSel(); return; }
      if (m.k === 'pen') { var l = m.pts[m.pts.length - 1]; if (Math.hypot(w[0] - l[0], w[1] - l[1]) * view.z < 2.5) return; m.pts.push([w[0], w[1]]); m.el.firstChild.setAttribute('d', 'M' + m.pts.map(function (p) { return p[0].toFixed(1) + ' ' + p[1].toFixed(1); }).join(' L')); return; }
      if (m.k === 'arrow') { m.b = w; var t2 = itemAt(w[0], w[1], m.from); clearTargets(); if (m.from) els[m.from].classList.add('wb-target'); if (t2) els[t2.id].classList.add('wb-target'); m.to = t2 ? t2.id : null; var ln = m.el.firstChild; ln.setAttribute('x1', m.a[0]); ln.setAttribute('y1', m.a[1]); ln.setAttribute('x2', w[0]); ln.setAttribute('y2', w[1]); return; }
      if (m.k === 'marquee') {
        var x0 = Math.min(m.sx, w[0]), y0 = Math.min(m.sy, w[1]), x1 = Math.max(m.sx, w[0]), y1 = Math.max(m.sy, w[1]), r2 = vpRect(); el.marq.hidden = false;
        var s0 = toScreen(x0, y0); el.marq.style.cssText = 'left:' + s0[0] + 'px;top:' + s0[1] + 'px;width:' + (x1 - x0) * view.z + 'px;height:' + (y1 - y0) * view.z + 'px'; m.moved = true;
        sel = m.base.concat(items.filter(function (o) { var b = WB.bbox(o, byId); return b.x + b.w >= x0 && b.x <= x1 && b.y + b.h >= y0 && b.y <= y1 && (o.t !== 'frame' || (b.x >= x0 && b.y >= y0 && b.x + b.w <= x1 && b.y + b.h <= y1)); }).map(function (o) { return o.id; })); items.forEach(function (o) { if (els[o.id]) els[o.id].classList.toggle('is-sel', sel.indexOf(o.id) > -1); }); return;
      }
      if (m.k === 'draw') {
        if (Math.hypot(e.clientX - m.cx, e.clientY - m.cy) < 6 && !m.ghost) return;
        if (!m.ghost) { m.ghost = document.createElement('div'); m.ghost.className = 'wb-ghost'; el.world.appendChild(m.ghost); }
        var gx = Math.min(m.sx, w[0]), gy = Math.min(m.sy, w[1]); m.ghost.style.cssText = 'left:' + gx + 'px;top:' + gy + 'px;width:' + Math.abs(w[0] - m.sx) + 'px;height:' + Math.abs(w[1] - m.sy) + 'px';
      }
    });
    function resizeTo(m, w, shift) {
      var o = m.o, it = m.it, h = m.h, dx = w[0] - m.sx, dy = w[1] - m.sy, x = o.x, y = o.y, wd = o.w, ht = o.h, MIN = 40;
      if (h.indexOf('e') > -1) wd = Math.max(MIN, o.w + dx); if (h.indexOf('s') > -1) ht = Math.max(MIN, o.h + dy);
      if (h.indexOf('w') > -1) { wd = Math.max(MIN, o.w - dx); x = o.x + o.w - wd; } if (h.indexOf('n') > -1) { ht = Math.max(MIN, o.h - dy); y = o.y + o.h - ht; }
      if ((shift || it.t === 'image') && h.length === 2) { var k = Math.max(wd / o.w, ht / o.h); wd = Math.max(MIN, o.w * k); ht = Math.max(MIN, o.h * k); if (h.indexOf('w') > -1) x = o.x + o.w - wd; if (h.indexOf('n') > -1) y = o.y + o.h - ht; }
      it.x = x; it.y = y; it.w = wd; it.h = ht; draw(it); redrawLines([it.id]); drawSel();
    }
    function endPointer(e) {
      if (!pointers[e.pointerId]) return; var m = mode; delete pointers[e.pointerId]; try { el.vp.releasePointerCapture(e.pointerId); } catch (x) { }
      if (m && m.k === 'pinch') { if (Object.keys(pointers).length < 2) { mode = null; saveSoon(); } return; }
      mode = null; el.vp.classList.remove('is-pan'); if (!m) return; var w = toWorld(e.clientX, e.clientY);
      if (m.k === 'pan') saveSoon();
      else if (m.k === 'move') { if (m.did) { saveSoon(); drawSel(); } else if (m.clickIt && !e.shiftKey && sel.length > 1) { select([m.clickIt.id]); } else drawSel(); if (m.clickIt && m.clickIt.t === 'comment' && !m.did) openThread(m.clickIt); }
      else if (m.k === 'resize' || m.k === 'end') { clearTargets(); if (m.k === 'end') { var a = m.it; if (!a.from && !a.to && Math.hypot(a.b[0] - a.a[0], a.b[1] - a.a[1]) < 4) { items.splice(items.indexOf(a), 1); els[a.id].remove(); delete els[a.id]; sel = []; hist.u.pop(); syncHist(); } } drawSel(); saveSoon(); }
      else if (m.k === 'click') { if (Math.hypot(e.clientX - m.ax, e.clientY - m.ay) < 5) setTimeout(function () { taskAction(m.it, m.tgt); }, 0); }
      else if (m.k === 'pen') { m.el.remove(); if (m.pts.length > 1) { snap(); var c = add({ t: 'pen', pts: m.pts, sw: 3, tc: 'ink' }); if (c) { sel = []; drawSel(); } } }
      else if (m.k === 'arrow') { m.el.remove(); clearTargets(); var d = Math.hypot(m.b[0] - m.a[0], m.b[1] - m.a[1]); if (d > 12 || (m.from && m.to)) { if (m.from && m.from === m.to) return; snap(); var ar = add({ t: 'arrow', a: m.a, b: m.b, from: m.from, to: m.to, hd: 'end', sw: 3, tc: 'ink' }); setTool('select'); if (ar) select([ar.id]); } }
      else if (m.k === 'marquee') { el.marq.hidden = true; drawSel(); if (sel.length) say(sel.length + ' items selected'); }
      else if (m.k === 'draw') {
        if (m.ghost) m.ghost.remove(); var kind = m.tool, big = m.ghost && Math.hypot(e.clientX - m.cx, e.clientY - m.cy) > 6, c2;
        if (big) { var gx = Math.min(m.sx, w[0]), gy = Math.min(m.sy, w[1]), gw = Math.max(40, Math.abs(w[0] - m.sx)), gh = Math.max(kind === 'text' ? 32 : 40, Math.abs(w[1] - m.sy)); snap(); var d2 = { t: kind, x: gx, y: gy, w: gw, h: gh }; if (kind === 'sticky') { d2.c = 'yellow'; d2.text = ''; } if (kind === 'text') { d2.text = ''; d2.size = 'm'; d2.f = 'hand'; d2.tc = 'ink'; } if (kind === 'shape') { d2.k = 'rect'; d2.c = 'none'; d2.text = ''; } if (kind === 'frame') d2.title = 'Frame'; c2 = add(d2); }
        else c2 = place(kind, w[0], w[1]);
        setTool('select'); if (c2) { select([c2.id]); if (kind !== 'frame') startEdit(c2.id); else startEdit(c2.id); }
      }
    }
    el.vp.addEventListener('mousedown', function (e) { if (e.target.closest('.is-edit,.wb-ctx,.wb-thread')) return; e.preventDefault(); var a = document.activeElement; if (a && a !== document.body && a !== el.vp && a.blur && !editing) a.blur(); });
    el.vp.addEventListener('pointerup', endPointer); el.vp.addEventListener('pointercancel', endPointer);
    el.vp.addEventListener('lostpointercapture', function (e) { if (pointers[e.pointerId] && mode && mode.k !== 'pinch') { /* keep going until pointerup */ } });
    el.vp.addEventListener('wheel', function (e) {
      e.preventDefault(); var f = e.deltaMode === 1 ? 16 : 1;
      if (e.ctrlKey || e.metaKey) { var r = vpRect(); zoomAt(view.z * Math.exp(-e.deltaY * f * 0.01), e.clientX - r.left, e.clientY - r.top); } else panBy(-e.deltaX * f, -e.deltaY * f);
    }, { passive: false });
    el.vp.addEventListener('contextmenu', function (e) { e.preventDefault(); });
    el.vp.addEventListener('dragover', function (e) { e.preventDefault(); });
    el.vp.addEventListener('drop', function (e) { e.preventDefault(); var f = e.dataTransfer && e.dataTransfer.files && e.dataTransfer.files[0]; if (f && /^image\//.test(f.type)) addImage(f, toWorld(e.clientX, e.clientY)); });

    /* ---------- embeds: tasks, files, links, images ---------- */
    function taskAction(it, tgt) {
      var kind = tgt.dataset.act; if (kind === 'nav') { if (tgt.getAttribute('target') === '_blank') window.open(tgt.href, '_blank', 'noopener,noreferrer'); else location.href = tgt.href; return; }
      if (kind === 'status' && it.t === 'task') {
        var t = PT.tasks().filter(function (x) { return x.id === it.tid; })[0]; if (!t) return;
        var h = Object.keys(PT.STATUS).map(function (k) { return '<button type="button" role="menuitemradio" aria-checked="' + (t.status === k) + '" data-s="' + k + '"><i class="wb-dot" style="background:' + PT.STATUS[k].c + '"></i>' + PT.STATUS[k].n + '</button>'; }).join('');
        var pop = PT.openPop(tgt, '<div class="cap">Change task status</div>' + h); pop.addEventListener('click', function (ev) { var b = ev.target.closest('[data-s]'); if (!b) return; t.status = b.dataset.s; PT.saveTasks(); PT.closePop(); redrawTasks(); PT.toast('Status set to ' + PT.STATUS[t.status].n + '.'); });
      }
    }
    function addImage(file, at) {
      if (!/^image\/(png|jpeg|webp)$/.test(file.type)) { PT.toast('Use a PNG, JPEG or WebP image.'); return; }
      if (file.size > 6e6) { PT.toast('That image is over 6 MB. Choose a smaller one.'); return; }
      var rd = new FileReader(); rd.onload = function () {
        var im = new Image(); im.onload = function () {
          var k = Math.min(1, 1000 / Math.max(im.width, im.height)), c = document.createElement('canvas'); c.width = Math.round(im.width * k); c.height = Math.round(im.height * k); var g = c.getContext('2d'); g.drawImage(im, 0, 0, c.width, c.height);
          var png = file.type === 'image/png', src = c.toDataURL(png ? 'image/png' : 'image/jpeg', 0.84), ww = Math.min(420, c.width), hh = Math.round(ww * c.height / c.width), p = at || spot();
          snap(); var it = add({ t: 'image', x: p[0] - ww / 2, y: p[1] - hh / 2, w: ww, h: hh, src: src, name: file.name }); if (it) { select([it.id]); say('Image added'); }
        }; im.onerror = function () { PT.toast('That image could not be read.'); }; im.src = rd.result;
      }; rd.readAsDataURL(file);
    }
    function pickerModal(kind) {
      var isT = kind === 'task', list = isT ? PT.tasks().slice() : PT.files().slice(), cur = board.p;
      list.sort(function (a, b) { return (b.p === cur) - (a.p === cur); });
      var m = PT.modalShell('m-wbpick', isT ? 'Add a task' : 'Add a file', isT ? 'The card stays live: change its status here and it changes in the project.' : 'Embed a file from Files. It opens in the Files page.', '<div class="fld"><label for="wbp-q">Search</label><input id="wbp-q" autocomplete="off" placeholder="' + (isT ? 'Search tasks' : 'Search files') + '"></div><div class="wb-plist" id="wbp-l" role="listbox" aria-label="Results"></div><div class="foot"><button type="button" class="btn btn--line" data-act="close">Cancel</button></div>');
      var box = $('#wbp-l', m);
      function rows() {
        var q = $('#wbp-q', m).value.trim().toLowerCase(), r = list.filter(function (x) { return !q || (x.title || x.name).toLowerCase().indexOf(q) > -1; }).slice(0, 40);
        box.innerHTML = r.length ? r.map(function (x) { var p = PT.P(x.p) || { name: '' }; return '<button type="button" role="option" data-id="' + x.id + '">' + SVG(isT ? TI.task : TI.file, 18) + '<span><b>' + esc(x.title || x.name) + '</b><small>' + esc(p.name) + (isT ? ' · ' + esc(PT.STATUS[x.status].n) : ' · ' + esc(x.type)) + '</small></span></button>'; }).join('') : '<p class="wb-none">Nothing matches “' + esc($('#wbp-q', m).value) + '”. Try a shorter word.</p>';
      }
      rows(); $('#wbp-q', m).addEventListener('input', rows);
      box.addEventListener('click', function (e) { var b = e.target.closest('[data-id]'); if (!b) return; PT.closeOverlay(); var p = spot(); snap(); var d = WB.SIZES[kind], c = add(isT ? { t: 'task', x: p[0] - d[0] / 2, y: p[1] - d[1] / 2, tid: b.dataset.id } : { t: 'file', x: p[0] - d[0] / 2, y: p[1] - d[1] / 2, fid: b.dataset.id }); if (c) { select([c.id]); say(NAMES[kind] + ' added'); } });
      m.addEventListener('click', function (e) { if (e.target.closest('[data-act="close"]')) PT.closeOverlay(); });
      PT.openOverlay(m, '#wbp-q');
    }
    function linkModal(pre) {
      var m = PT.modalShell('m-wblink', 'Add a link', 'Paste a web address. The card opens it in a new tab.', '<form novalidate><div class="fld"><label for="wl-u">Web address</label><input id="wl-u" inputmode="url" autocomplete="off" placeholder="https://docs.google.com/…" value="' + esc(pre || '') + '"><span class="msg-e" role="alert"></span></div><div class="fld"><label for="wl-t">Title (optional)</label><input id="wl-t" maxlength="120" placeholder="e.g. Review: Moonshot goals"></div><div class="foot"><button type="button" class="btn btn--line" data-act="close">Cancel</button><button type="submit" class="btn btn--dark">Add link</button></div></form>');
      var u = $('#wl-u', m); u.addEventListener('input', function () { u.closest('.fld').classList.remove('err'); });
      $('form', m).addEventListener('submit', function (e) { e.preventDefault(); var url = WB.safeUrl(u.value.trim() && !/^[a-z]+:/i.test(u.value.trim()) ? 'https://' + u.value.trim() : u.value); if (!url) { u.closest('.fld').classList.add('err'); $('.msg-e', m).textContent = 'Enter a full web address, for example https://protask.space.'; u.focus(); return; } PT.closeOverlay(); var p = spot(), d = WB.SIZES.link; snap(); var c = add({ t: 'link', x: p[0] - d[0] / 2, y: p[1] - d[1] / 2, url: url, title: $('#wl-t', m).value.trim() }); if (c) { select([c.id]); say('Link added'); } });
      m.addEventListener('click', function (e) { if (e.target.closest('[data-act="close"]')) PT.closeOverlay(); });
      PT.openOverlay(m, '#wl-u');
    }

    /* ---------- comments ---------- */
    var thread = null;
    function openThread(it, focus) {
      thread = it.id; var s = toScreen(it.x + 34, it.y), box = el.thread, r = vpRect();
      function body() {
        box.innerHTML = '<div class="wb-th-h"><b>Comment thread</b><button class="wb-ib" type="button" data-t="x" aria-label="Close thread">' + SVG(TI.close, 16) + '</button></div><div class="wb-th-l">' + (it.thread.length ? it.thread.map(function (c) { return '<div class="wb-cmt">' + PT.avatar(c.by, 26) + '<div><b>' + esc((PT.M(c.by) || { name: 'Someone' }).name) + '</b> <small>' + esc(WB.ago(c.ts)) + '</small><p>' + esc(c.text) + '</p></div></div>'; }).join('') : '<p class="wb-none">No comments yet. Write the first one below.</p>') + '</div><form class="wb-th-f" novalidate><label class="sr-only" for="wb-ct">Write a comment</label><textarea id="wb-ct" rows="2" maxlength="1000" placeholder="Write a comment"></textarea><div><button type="button" class="btn btn--line" data-t="del">Delete thread</button><button type="submit" class="btn btn--dark">Post comment</button></div></form>';
      }
      body(); box.hidden = false; var x = Math.min(s[0] + 10, r.width - 320), y = Math.max(70, Math.min(s[1], r.height - 330)); box.style.left = Math.max(8, x) + 'px'; box.style.top = y + 'px';
      if (focus || true) setTimeout(function () { var t = $('#wb-ct', box); if (t) t.focus(); }, 30);
      box.onclick = function (e) { var b = e.target.closest('[data-t]'); if (!b) return; if (b.dataset.t === 'x') closeThread(); if (b.dataset.t === 'del') { closeThread(); remove([it.id]); } };
      var post = function (e) { e.preventDefault(); var v = $('#wb-ct', box).value.trim(); if (!v) { $('#wb-ct', box).focus(); return; } snap(); it.thread = it.thread.concat([{ by: PT.me(), text: v.slice(0, 1000), ts: Date.now() }]); draw(it); saveSoon(); body(); box.querySelector('form').onsubmit = post; $('#wb-ct', box).focus(); };
      box.querySelector('form').onsubmit = post;
    }
    function closeThread() { thread = null; if (el.thread) el.thread.hidden = true; }

    /* ---------- turn stickies into tasks (human review, like the CdC notes-to-tasks flow) ---------- */
    function toTasksModal() {
      var l = itemsIn(sel).filter(function (i) { return i.t === 'sticky'; }); if (!l.length) l = items.filter(function (i) { return i.t === 'sticky'; }); l = l.filter(function (i) { return (i.text || '').trim(); });
      if (!l.length) { PT.toast('Write something on a sticky note first, then turn it into a task.'); return; }
      var D = PT.DATA, projOpts = D.projects.map(function (p) { return '<option value="' + p.id + '"' + (p.id === board.p ? ' selected' : '') + '>' + esc(p.name) + '</option>'; }).join(''), who = D.members.map(function (m) { return '<option value="' + m.id + '"' + (m.id === D.me ? ' selected' : '') + '>' + esc(m.name) + '</option>'; }).join(''), t7 = PT.dateOf(7), iso = t7.getFullYear() + '-' + String(t7.getMonth() + 1).padStart(2, '0') + '-' + String(t7.getDate()).padStart(2, '0');
      var rows = l.map(function (i, k) { return '<div class="wb-tr"><label class="wb-ck"><input type="checkbox" checked aria-label="Create a task from note ' + (k + 1) + '"><span></span></label><div class="fld"><label class="sr-only" for="tt-' + k + '">Task title</label><input id="tt-' + k + '" maxlength="120" value="' + esc(i.text.trim().replace(/\s+/g, ' ').slice(0, 120)) + '"></div><select aria-label="Assignee">' + who + '</select><select aria-label="Priority"><option>High</option><option selected>Medium</option><option>Low</option></select></div>'; }).join('');
      var m = PT.modalShell('m-wbtasks', 'Turn notes into tasks', 'Check each task before it is created. Nothing is added until you confirm.', '<form novalidate><div class="two"><div class="fld"><label for="tt-p">Project</label><select id="tt-p">' + projOpts + '</select></div><div class="fld"><label for="tt-d">Due date</label><input id="tt-d" type="date" value="' + iso + '"></div></div><div class="fld"><label for="tt-l">Label</label><select id="tt-l">' + ['Design', 'Frontend', 'Backend', 'Development', 'Documentation', 'Content'].map(function (x) { return '<option>' + x + '</option>'; }).join('') + '</select></div><div class="wb-trs">' + rows + '</div><p class="msg-e wb-tt-e" role="alert"></p><div class="foot"><button type="button" class="btn btn--line" data-act="close">Cancel</button><button type="submit" class="btn btn--dark">Create tasks</button></div></form>');
      m.classList.add('wb-modal-wide');
      m.addEventListener('click', function (e) { if (e.target.closest('[data-act="close"]')) PT.closeOverlay(); });
      $('form', m).addEventListener('submit', function (e) {
        e.preventDefault(); var d = new Date($('#tt-d', m).value + 'T00:00:00'), off = isNaN(d) ? 7 : Math.round((d - PT.dateOf(0)) / 864e5), made = [], bad = false;
        $$('.wb-tr', m).forEach(function (r, k) { if (!r.querySelector('input[type=checkbox]').checked) return; var ti = r.querySelector('.fld input'); if (!ti.value.trim()) { bad = true; ti.closest('.fld').classList.add('err'); return; } made.push({ it: l[k], title: ti.value.trim(), who: r.querySelectorAll('select')[0].value, pr: r.querySelectorAll('select')[1].value }); });
        if (bad) { $('.wb-tt-e', m).textContent = 'Give each checked task a title, or uncheck it.'; return; } if (!made.length) { $('.wb-tt-e', m).textContent = 'Check at least one note to create a task.'; return; }
        var pid = $('#tt-p', m).value, lab = $('#tt-l', m).value, T = PT.tasks(), ids = [];
        made.forEach(function (x, k) { var t = { id: 'n' + Date.now() + k, p: pid, title: x.title, status: 'todo', priority: x.pr, label: lab, who: x.who, due: off, upd: 0, comments: 0, files: 0 }; T.push(t); x.t = t; });
        PT.saveTasks(); made.forEach(function (x) { var s = x.it, i = items.indexOf(s); items[i] = WB.clean({ t: 'task', id: s.id, x: s.x, y: s.y, tid: x.t.id }); ids.push(s.id); });
        hist.u = []; hist.r = []; syncHist(); drawAll(); sel = ids; drawSel(); saveSoon(); PT.closeOverlay(); PT.renderSidebar(); PT.toast(made.length + (made.length === 1 ? ' task created.' : ' tasks created.') + ' Find them on the Board.');
      });
      PT.openOverlay(m, '#tt-0');
    }

    /* ---------- keyboard + clipboard ---------- */
    function typing(t) { return t && (t.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName)); }
    function pasteClip() {
      snap(); var map = {}, out = clip.map(function (it) { var c = clone(it); map[it.id] = c.id = WB.uid(); return c; });
      out.forEach(function (c) {
        if (isLine(c)) { if (c.pts) c.pts = c.pts.map(function (p) { return [p[0] + 32, p[1] + 32]; }); }
        else if (c.t !== 'arrow') { c.x += 32; c.y += 32; }
        if (c.t === 'arrow') { if (c.from && map[c.from] && c.to && map[c.to]) { c.from = map[c.from]; c.to = map[c.to]; } else { var e0 = WB.ends(c, byId); c.a = [e0[0][0] + 32, e0[0][1] + 32]; c.b = [e0[1][0] + 32, e0[1][1] + 32]; c.from = c.to = null; } }
      });
      out.forEach(function (c) { if (c.t === 'frame') items.unshift(c); else items.push(c); }); out.forEach(draw); reorder(); clip = out.map(clone); select(out.map(function (c) { return c.id; })); saveSoon();
    }
    function onKey(e) {
      if (destroyed) return; if (document.querySelector('.modal.is-open')) return; if (typing(e.target)) return;
      var k = e.key, c = e.ctrlKey || e.metaKey;
      if (k === ' ' && !c) { space = true; el.vp.classList.add('can-pan'); if (e.target === el.vp || e.target === document.body) e.preventDefault(); return; }
      if (c && k.toLowerCase() === 'z') { e.preventDefault(); e.shiftKey ? redo() : undo(); return; } if (c && k.toLowerCase() === 'y') { e.preventDefault(); redo(); return; }
      if (c && k.toLowerCase() === 'a') { e.preventDefault(); select(items.map(function (i) { return i.id; })); return; }
      if (c && k.toLowerCase() === 'd') { e.preventDefault(); duplicate(sel); return; }
      if (c && k.toLowerCase() === 'c') { if (sel.length) { clip = itemsIn(sel).map(clone); } return; }
      if (c && k.toLowerCase() === 'v') { if (clip) { e.preventDefault(); pasteClip(); } return; }
      if (k === 'Escape') { if (tool !== 'select') setTool('select'); else { sel = []; drawSel(); closeThread(); PT.closePop(); } return; }
      if (k === 'Delete' || k === 'Backspace') { if (sel.length) { e.preventDefault(); remove(sel.slice()); } return; }
      if (k === 'Enter') { if (sel.length === 1) { var o = byId(sel[0]); if (/^(sticky|text|shape|frame)$/.test(o.t)) { e.preventDefault(); startEdit(o.id); } else if (o.t === 'comment') openThread(o); } else if (!sel.length && document.activeElement === el.vp) { /* nothing */ } return; }
      if (k === 'Tab') { if (!items.length || c) return; var cur = sel.length ? items.indexOf(byId(sel[sel.length - 1])) : -1, n = (cur + (e.shiftKey ? -1 : 1) + items.length) % items.length; if (document.activeElement === el.vp || sel.length) { e.preventDefault(); select([items[n].id]); } return; }
      if (k.indexOf('Arrow') === 0 && sel.length) { e.preventDefault(); var st = e.shiftKey ? 40 : 8, dx = k === 'ArrowLeft' ? -st : k === 'ArrowRight' ? st : 0, dy = k === 'ArrowUp' ? -st : k === 'ArrowDown' ? st : 0; if (!e._wbn) { snap(); } var l = itemsIn(sel); moveBy(l, dx, dy); l.forEach(draw); redrawLines(sel); drawSel(); saveSoon(); return; }
      if (k === '[') { z(-1); return; } if (k === ']') { z(1); return; }
      if (k === '?' || (k === '/' && e.shiftKey)) { helpModal(); return; }
      if (e.shiftKey && (k === '1' || k === '!')) { fit(); return; }
      if (k === '+' || k === '=') { zoomCenter(1.2); return; } if (k === '-') { zoomCenter(1 / 1.2); return; } if (k === '0' && !c) { var r = vpRect(); zoomAt(1, r.width / 2, r.height / 2); return; }
      if (c || e.altKey) return; var key = k.toLowerCase(), map = { v: 'select', h: 'hand', s: 'sticky', t: 'text', r: 'shape', a: 'arrow', p: 'pen', f: 'frame', c: 'comment' };
      if (map[key]) { setTool(map[key]); }
    }
    document.addEventListener('keydown', onKey);
    document.addEventListener('keyup', function (e) { if (e.key === ' ') { space = false; el.vp.classList.remove('can-pan'); } });
    document.addEventListener('paste', function (e) {
      if (destroyed || typing(e.target) || document.querySelector('.modal.is-open')) return; var cd = e.clipboardData; if (!cd) return;
      var f = Array.prototype.slice.call(cd.files || []).filter(function (x) { return /^image\//.test(x.type); })[0]; if (f) { e.preventDefault(); addImage(f); return; }
      var tx = cd.getData('text/plain').trim(); if (/^https?:\/\/\S+$/i.test(tx) && WB.safeUrl(tx)) { e.preventDefault(); var p = spot(), d = WB.SIZES.link; snap(); var c = add({ t: 'link', x: p[0] - d[0] / 2, y: p[1] - d[1] / 2, url: WB.safeUrl(tx) }); if (c) select([c.id]); } else if (tx && !clip) { e.preventDefault(); var q = spot(); snap(); var s = add({ t: 'sticky', x: q[0] - 100, y: q[1] - 100, c: 'yellow', text: tx.slice(0, 1500) }); if (s) select([s.id]); }
    });
    function helpModal() {
      var m = PT.modalShell('m-wbhelp', 'Keyboard shortcuts', 'Everything on the canvas works without a mouse.', '<dl class="wb-keys">' + HELP.map(function (h) { return '<div><dt>' + h[1] + '</dt><dd>' + h[0].split(' ').map(function (x) { return x === '/' || x === '+' || x === 'and' ? x : '<kbd>' + esc(x) + '</kbd>'; }).join(' ') + '</dd></div>'; }).join('') + '</dl><div class="foot"><button type="button" class="btn btn--dark" data-act="close">Close</button></div>');
      m.addEventListener('click', function (e) { if (e.target.closest('[data-act="close"]')) PT.closeOverlay(); }); PT.openOverlay(m, '[data-act="close"]');
    }

    /* ---------- header + toolbar wiring ---------- */
    function presence() {
      var pj = PT.P(board.p) || { members: [] }, ids = pj.members.filter(function (id) { var m = PT.M(id); return m && m.status === 'online'; }); if (ids.indexOf(PT.me()) < 0) ids.unshift(PT.me());
      $('#wb-pres').innerHTML = '<span class="stack">' + ids.slice(0, 3).map(function (id) { return PT.avatar(id, 30); }).join('') + (ids.length > 3 ? '<span class="avatar more" style="width:30px;height:30px">+' + (ids.length - 3) + '</span>' : '') + '</span>';
      $('#wb-pres').title = ids.length + ' online in ' + pj.name;
    }
    function boardMenu(anchor, right) {
      var h = '<button type="button" role="menuitem" data-m="rename">Rename</button><button type="button" role="menuitem" data-m="dup">Duplicate</button><button type="button" role="menuitem" data-m="move">Move to another project</button><button type="button" role="menuitem" data-m="export">Export as JSON</button><hr><button type="button" role="menuitem" class="is-danger" data-m="del">Delete whiteboard</button>';
      if (right) h = '<button type="button" role="menuitem" class="is-on" data-m="grid" aria-pressed="' + board.grid + '">Show dot grid <span>' + (board.grid ? 'On' : 'Off') + '</span></button><button type="button" role="menuitem" data-m="help">Keyboard shortcuts <kbd>?</kbd></button><button type="button" role="menuitem" data-m="totasks">Turn all notes into tasks</button><button type="button" role="menuitem" data-m="fit">Fit everything <kbd>⇧1</kbd></button>';
      var pop = PT.openPop(anchor, h, { align: right ? 'right' : '' });
      pop.addEventListener('click', function (e) { var b = e.target.closest('[data-m]'); if (!b) return; PT.closePop(); var k = b.dataset.m; if (k === 'rename') { el.title.focus(); el.title.select(); } else if (k === 'dup') { var c = WB.duplicate(board.id); flush(); location.href = 'whiteboard.html?b=' + c.id; } else if (k === 'export') exportJSON(); else if (k === 'del') WB.confirmDelete(board, function () { location.href = 'whiteboard.html'; }); else if (k === 'move') moveModal(); else if (k === 'grid') { board.grid = !board.grid; applyView(); saveSoon(); } else if (k === 'help') helpModal(); else if (k === 'totasks') { sel = []; toTasksModal(); } else if (k === 'fit') fit(); });
    }
    function exportJSON() { var blob = new Blob([JSON.stringify(board, null, 2)], { type: 'application/json' }), a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = (board.title.replace(/[^\w\-]+/g, '-').toLowerCase() || 'whiteboard') + '.json'; document.body.appendChild(a); a.click(); a.remove(); setTimeout(function () { URL.revokeObjectURL(a.href); }, 500); PT.toast('Whiteboard exported.'); }
    function moveModal() {
      var m = PT.modalShell('m-wbmove', 'Move whiteboard', 'Choose the project this whiteboard belongs to.', '<form novalidate><div class="fld"><label for="wm-p">Project</label><select id="wm-p">' + PT.DATA.projects.map(function (p) { return '<option value="' + p.id + '"' + (p.id === board.p ? ' selected' : '') + '>' + esc(p.name) + '</option>'; }).join('') + '</select></div><div class="foot"><button type="button" class="btn btn--line" data-act="close">Cancel</button><button type="submit" class="btn btn--dark">Move whiteboard</button></div></form>');
      m.addEventListener('click', function (e) { if (e.target.closest('[data-act="close"]')) PT.closeOverlay(); }); $('form', m).addEventListener('submit', function (e) { e.preventDefault(); board.p = $('#wm-p', m).value; flush(); PT.closeOverlay(); presence(); PT.toast('Moved to ' + PT.P(board.p).name + '.'); }); PT.openOverlay(m, '#wm-p');
    }
    function shareModal() {
      var pj = PT.P(board.p) || { members: [], name: '' }, url = location.origin + location.pathname.replace(/[^/]*$/, '') + 'whiteboard.html?b=' + board.id;
      var m = PT.modalShell('m-wbshare', 'Share “' + esc(board.title) + '”', 'Everyone in ' + esc(pj.name) + ' can open this whiteboard.', '<div class="wb-mem">' + pj.members.map(function (id) { var mm = PT.M(id); return '<div>' + PT.avatar(id, 30) + '<span><b>' + esc(mm.name) + (id === PT.me() ? ' (you)' : '') + '</b><small>' + esc(mm.role) + '</small></span><em>Can edit</em></div>'; }).join('') + '</div><div class="fld"><label for="ws-l">Link</label><div class="wb-copy"><input id="ws-l" readonly value="' + esc(url) + '"><button type="button" class="btn btn--dark" data-c="1">Copy link</button></div></div><p class="wb-note">Today whiteboards are saved in this browser only. Live sharing and cursors arrive with the backend.</p><div class="foot"><button type="button" class="btn btn--line" data-act="close">Close</button></div>');
      m.addEventListener('click', function (e) { if (e.target.closest('[data-act="close"]')) PT.closeOverlay(); if (e.target.closest('[data-c]')) { var i = $('#ws-l', m); i.select(); (navigator.clipboard ? navigator.clipboard.writeText(i.value) : Promise.reject()).then(function () { PT.toast('Link copied.'); }, function () { try { document.execCommand('copy'); PT.toast('Link copied.'); } catch (x) { PT.toast('Select the link and press Ctrl+C.'); } }); } }); PT.openOverlay(m, '[data-c]');
    }
    el.title.addEventListener('change', function () { var v = el.title.value.trim().slice(0, 80); if (!v) { el.title.value = board.title; PT.toast('A whiteboard needs a name.'); return; } board.title = v; document.title = v + ' · ProTask'; flush(); PT.renderSidebar(); });
    el.title.addEventListener('keydown', function (e) { e.stopPropagation(); if (e.key === 'Enter') el.title.blur(); if (e.key === 'Escape') { el.title.value = board.title; el.title.blur(); } });
    $('#wb-star').addEventListener('click', function () { board.star = !board.star; this.setAttribute('aria-pressed', board.star); flush(); PT.renderSidebar(); PT.toast(board.star ? 'Starred.' : 'Removed from starred.'); });
    $('#wb-menu').addEventListener('click', function () { boardMenu(this); }); $('#wb-more').addEventListener('click', function () { boardMenu(this, true); });
    $('#wb-share').addEventListener('click', shareModal);
    $('#wb-cm').addEventListener('click', function () { commentsOn = !commentsOn; this.setAttribute('aria-pressed', commentsOn); this.setAttribute('aria-label', commentsOn ? 'Hide comments' : 'Show comments'); el.wb.classList.toggle('no-comments', !commentsOn); if (!commentsOn) closeThread(); });
    function fsSync() { var on = !!document.fullscreenElement; el.wb.classList.toggle('wb--full', on || el.wb.classList.contains('wb--full') && !document.fullscreenEnabled); $('#wb-fs').setAttribute('aria-pressed', on || el.wb.classList.contains('wb--full')); }
    $('#wb-fs').addEventListener('click', function () { var on = el.wb.classList.toggle('wb--full'); this.setAttribute('aria-pressed', on); this.setAttribute('aria-label', on ? 'Exit full screen' : 'Full screen'); try { if (on && document.documentElement.requestFullscreen) document.documentElement.requestFullscreen().catch(function () { }); else if (!on && document.fullscreenElement) document.exitFullscreen(); } catch (x) { } setTimeout(function () { applyView(); }, 60); });
    document.addEventListener('fullscreenchange', function () { if (!document.fullscreenElement && el.wb.classList.contains('wb--full')) { el.wb.classList.remove('wb--full'); $('#wb-fs').setAttribute('aria-pressed', 'false'); applyView(); } });
    $('#wb-tools').addEventListener('click', function (e) {
      var b = e.target.closest('button'); if (!b) return;
      if (b.dataset.tool) { var t = b.dataset.tool; if (e.detail === 0 && /^(sticky|text|shape|frame)$/.test(t)) { addAtCentre(t, t === 'frame' ? { title: 'Frame' } : null); return; } setTool(tool === t && t !== 'select' ? 'select' : t); return; }
      if (b.id === 'wb-undo') undo(); if (b.id === 'wb-redo') redo();
      if (b.id === 'wb-add') { var pop = PT.openPop(b, '<button type="button" role="menuitem" data-a="task">' + SVG(TI.task, 18) + 'Task from a project</button><button type="button" role="menuitem" data-a="file">' + SVG(TI.file, 18) + 'File from Files</button><button type="button" role="menuitem" data-a="link">' + SVG(TI.link, 18) + 'Link</button><button type="button" role="menuitem" data-a="image">' + SVG(TI.image, 18) + 'Image from your device</button><hr><button type="button" role="menuitem" data-a="comment">' + SVG(TI.comment, 18) + 'Comment pin <kbd>C</kbd></button>', { up: true }); pop.addEventListener('click', function (ev) { var a = ev.target.closest('[data-a]'); if (!a) return; PT.closePop(); var k = a.dataset.a; if (k === 'task' || k === 'file') pickerModal(k); else if (k === 'link') linkModal(); else if (k === 'image') { var f = document.createElement('input'); f.type = 'file'; f.accept = 'image/png,image/jpeg,image/webp'; f.onchange = function () { if (f.files[0]) addImage(f.files[0]); }; f.click(); } else if (k === 'comment') { setTool('comment'); say('Click on the canvas to place a comment pin'); } }); }
    });
    $('#wb-tools').addEventListener('keydown', function (e) { if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') { var bs = $$('#wb-tools button:not([disabled])'), i = bs.indexOf(document.activeElement); if (i > -1) { e.preventDefault(); e.stopPropagation(); bs[(i + (e.key === 'ArrowRight' ? 1 : -1) + bs.length) % bs.length].focus(); } } });
    el.ctx.addEventListener('pointerdown', function (e) { e.stopPropagation(); });
    el.ctx.addEventListener('click', function (e) { var b = e.target.closest('button'); if (!b) return; if (b.dataset.set) { var p = b.dataset.set.split(':'); applySet(p[0], p[1]); } else if (b.dataset.do) { var d = b.dataset.do; if (d === 'dup') duplicate(sel); else if (d === 'del') remove(sel.slice()); else if (d === 'front') z(1); else if (d === 'back') z(-1); else if (d === 'totasks') toTasksModal(); } });
    $('#wb-zi').addEventListener('click', function () { zoomCenter(1.25); }); $('#wb-zo').addEventListener('click', function () { zoomCenter(0.8); }); $('#wb-fit').addEventListener('click', function () { fit(); }); el.zv.addEventListener('click', function () { var r = vpRect(); zoomAt(1, r.width / 2, r.height / 2); });
    window.addEventListener('resize', function () { if (!destroyed) applyView(); });
    window.addEventListener('beforeunload', function () { if (saveState === 'saving') flush(); });
    window.addEventListener('pagehide', function () { if (saveState === 'saving') flush(); });
    window.addEventListener('storage', function (e) { if (e.key === 'protask.tasks.v2') { try { var t = JSON.parse(e.newValue); if (Array.isArray(t)) { var T = PT.tasks(); T.length = 0; t.forEach(function (x) { T.push(x); }); redrawTasks(); } } catch (x) { } } });

    /* ---------- boot ---------- */
    document.title = board.title + ' · ProTask'; presence(); setTool('select'); drawAll(); syncHist(); setState('saved');
    var fresh = view.x === 0 && view.y === 0 && view.z === 1;
    requestAnimationFrame(function () { if (fresh && items.length) fit(); else if (fresh) { var r = vpRect(); view.x = r.width / 2; view.y = r.height / 2; applyView(); } else applyView(); });
    return { destroy: function () { destroyed = true; flush(); } };
  };
})();
