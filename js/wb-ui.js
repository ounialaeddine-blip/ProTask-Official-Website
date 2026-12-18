/* ProTask whiteboards: gallery, side panel, new / delete dialogs, page entry points. */
(function () {
  'use strict';
  var WB = window.PTWB = window.PTWB || {};
  var cur = null, editor = null, gq = '', gf = 'all', gp = 'all';
  var $ = function (s, r) { return (r || document).querySelector(s); }, $$ = function (s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); };
  function id() { return new URLSearchParams(location.search).get('b'); }

  WB.confirmDelete = function (b, done) {
    var PT = window.PT, m = PT.modalShell('m-wbdel', 'Delete “' + PT.esc(b.title) + '”?', 'The whiteboard and everything on it will be removed from this browser. Tasks and files it shows are not deleted.', '<div class="foot"><button type="button" class="btn btn--line" data-act="close">Keep whiteboard</button><button type="button" class="btn btn--dark wb-danger" data-ok>Delete whiteboard</button></div>');
    m.addEventListener('click', function (e) {
      if (e.target.closest('[data-act="close"]')) PT.closeOverlay();
      if (e.target.closest('[data-ok]')) { WB.remove(b.id); PT.closeOverlay(); PT.toast('Whiteboard deleted.'); if (done) done(); }
    });
    PT.openOverlay(m, '[data-act="close"]');
  };

  function newModal(pre) {
    var PT = window.PT, D = PT.DATA, tpl = pre || 'blank';
    var m = PT.modalShell('m-wbnew', 'New whiteboard', 'Name it, pick the project and start from a template or a blank canvas.',
      '<form novalidate><div class="fld"><label for="wn-t">Name</label><input id="wn-t" maxlength="80" placeholder="e.g. Sprint 4 planning"><span class="msg-e" role="alert"></span></div><div class="two"><div class="fld"><label for="wn-p">Project</label><select id="wn-p">' + D.projects.map(function (p) { return '<option value="' + p.id + '"' + (p.id === (PT.ctx.p !== 'all' && PT.P(PT.ctx.p) ? PT.ctx.p : 'p1') ? ' selected' : '') + '>' + PT.esc(p.name) + '</option>'; }).join('') + '</select></div><div class="fld"><label for="wn-k">Template</label><select id="wn-k">' + WB.TEMPLATE_ORDER.map(function (k) { return '<option value="' + k + '"' + (k === tpl ? ' selected' : '') + '>' + PT.esc(WB.TEMPLATES[k].name) + '</option>'; }).join('') + '</select></div></div><div class="foot"><button type="button" class="btn btn--line" data-act="close">Cancel</button><button type="submit" class="btn btn--dark">Create whiteboard</button></div></form>');
    var t = $('#wn-t', m); t.value = tpl === 'blank' ? '' : WB.TEMPLATES[tpl].name;
    t.addEventListener('blur', function () { t.closest('.fld').classList.toggle('err', !t.value.trim()); if (!t.value.trim()) $('.msg-e', m).textContent = 'Give the whiteboard a name so your team can find it.'; });
    t.addEventListener('input', function () { if (t.value.trim()) t.closest('.fld').classList.remove('err'); });
    m.addEventListener('click', function (e) { if (e.target.closest('[data-act="close"]')) PT.closeOverlay(); });
    $('form', m).addEventListener('submit', function (e) {
      e.preventDefault(); if (!t.value.trim()) { t.closest('.fld').classList.add('err'); $('.msg-e', m).textContent = 'Give the whiteboard a name so your team can find it.'; t.focus(); return; }
      var b = WB.create({ title: t.value, p: $('#wn-p', m).value, tpl: $('#wn-k', m).value }); location.href = 'whiteboard.html?b=' + b.id;
    });
    PT.openOverlay(m, '#wn-t');
  }

  function cardMenu(anchor, b) {
    var PT = window.PT, pop = PT.openPop(anchor, '<button type="button" role="menuitem" data-m="open">Open</button><button type="button" role="menuitem" data-m="star">' + (b.star ? 'Remove star' : 'Star') + '</button><button type="button" role="menuitem" data-m="dup">Duplicate</button><hr><button type="button" role="menuitem" class="is-danger" data-m="del">Delete…</button>', { align: 'right' });
    pop.addEventListener('click', function (e) {
      var x = e.target.closest('[data-m]'); if (!x) return; PT.closePop(); var k = x.dataset.m;
      if (k === 'open') location.href = 'whiteboard.html?b=' + b.id;
      else if (k === 'star') { b.star = !b.star; WB.save(); renderGallery(); PT.renderSidebar(); }
      else if (k === 'dup') { WB.duplicate(b.id); renderGallery(); PT.renderSidebar(); PT.toast('Whiteboard duplicated.'); }
      else WB.confirmDelete(b, function () { renderGallery(); PT.renderSidebar(); });
    });
  }

  function renderGallery() {
    var PT = window.PT, esc = PT.esc, icon = PT.icon, S = WB.load(), page = PT.page();
    var q = gq.trim().toLowerCase(), list = S.boards.filter(function (b) { return (gf !== 'star' || b.star) && (gp === 'all' || b.p === gp) && (!q || b.title.toLowerCase().indexOf(q) > -1); }).sort(function (a, b) { return b.updated - a.updated; });
    var tpls = WB.TEMPLATE_ORDER.map(function (k) {
      var t = WB.TEMPLATES[k], p = PT.ctx.p !== 'all' && PT.P(PT.ctx.p) ? PT.ctx.p : 'p1';
      return '<button type="button" class="wbg-tpl" data-tpl="' + k + '"><span class="wbg-tp">' + (k === 'blank' ? '<span class="wbg-plus">' + icon('plus', 22) + '</span>' : WB.thumb(t.build(p).map(WB.clean).filter(Boolean), 220, 124)) + '</span><b>' + esc(t.name) + '</b><small>' + esc(t.desc) + '</small></button>';
    }).join('');
    var cards = list.map(function (b) {
      var p = PT.P(b.p) || { name: '—', color: '#98a2b3' }, n = b.items.length;
      return '<article class="wbg-card"><a class="wbg-open" href="whiteboard.html?b=' + b.id + '" aria-label="Open ' + esc(b.title) + '"><span class="wbg-th">' + WB.thumb(b.items, 320, 180) + '</span><span class="wbg-meta"><b>' + esc(b.title) + '</b><small><i class="pn-dot" style="background:' + p.color + '"></i>' + esc(p.name) + ' · ' + n + (n === 1 ? ' item' : ' items') + ' · edited ' + esc(WB.ago(b.updated)) + '</small></span></a>' +
        '<button class="wbg-ib wbg-star' + (b.star ? ' is-on' : '') + '" type="button" data-star="' + b.id + '" aria-pressed="' + b.star + '" aria-label="' + (b.star ? 'Remove star from ' : 'Star ') + esc(b.title) + '">' + WB.SVG(WB.TI.star, 18) + '</button><button class="wbg-ib wbg-more" type="button" data-more="' + b.id + '" aria-haspopup="menu" aria-label="Actions for ' + esc(b.title) + '" data-pop>' + WB.SVG(WB.TI.more, 18) + '</button></article>';
    }).join('');
    var empty = S.boards.length ? '<div class="wbg-empty"><h3>No whiteboard matches</h3><p>Try another word, or clear the filters.</p><button class="btn btn--line" type="button" data-clear>Clear filters</button></div>' : '<div class="wbg-empty"><h3>No whiteboards yet</h3><p>Start with a template, or open a blank canvas.</p><button class="btn btn--dark" type="button" data-new>New whiteboard</button></div>';
    page.innerHTML = '<div class="wbg"><header class="wbg-head"><div><h1>Whiteboards</h1><p>Map ideas, plan sprints and turn sticky notes into real tasks, on one shared canvas.</p></div><button class="btn btn--dark" type="button" data-new>' + icon('plus', 16) + 'New whiteboard</button></header>' +
      '<section aria-labelledby="wbg-t2"><div class="wbg-bar"><h2 id="wbg-t2" class="wbg-h2">Your whiteboards <small>' + list.length + '</small></h2><div class="wbg-f"><div class="wbg-seg" role="group" aria-label="Filter"><button type="button" data-f="all" aria-pressed="' + (gf === 'all') + '">All</button><button type="button" data-f="star" aria-pressed="' + (gf === 'star') + '">Starred</button></div><label class="sr-only" for="wbg-p">Project</label><select id="wbg-p"><option value="all">All projects</option>' + PT.DATA.projects.map(function (p) { return '<option value="' + p.id + '"' + (gp === p.id ? ' selected' : '') + '>' + esc(p.name) + '</option>'; }).join('') + '</select><label class="sr-only" for="wbg-q">Search whiteboards</label><input id="wbg-q" type="search" placeholder="Search whiteboards" value="' + esc(gq) + '" autocomplete="off"></div></div>' + (list.length ? '<div class="wbg-grid">' + cards + '</div>' : empty) + '</section></div>';
    document.title = 'Whiteboards · ProTask';
    var qi = $('#wbg-q', page);
    qi.addEventListener('input', function () { gq = qi.value; var pos = qi.selectionStart; renderGallery(); var n = $('#wbg-q'); n.focus(); n.setSelectionRange(pos, pos); });
    $('#wbg-p', page).addEventListener('change', function (e) { gp = e.target.value; renderGallery(); $('#wbg-p').focus(); });
    page.onclick = function (e) {
      var t = e.target.closest('[data-tpl]'); if (t) { var k = t.dataset.tpl; if (k === 'blank') { newModal('blank'); } else { var p = PT.ctx.p !== 'all' && PT.P(PT.ctx.p) ? PT.ctx.p : 'p1', b = WB.create({ title: WB.TEMPLATES[k].name, p: p, tpl: k }); location.href = 'whiteboard.html?b=' + b.id; } return; }
      if (e.target.closest('[data-new]')) { newModal('blank'); return; }
      if (e.target.closest('[data-clear]')) { gq = ''; gf = 'all'; gp = 'all'; renderGallery(); return; }
      var f = e.target.closest('[data-f]'); if (f) { gf = f.dataset.f; renderGallery(); var again = $('[data-f="' + gf + '"]'); if (again) again.focus(); return; }
      var s = e.target.closest('[data-star]'); if (s) { var b2 = WB.get(s.dataset.star); b2.star = !b2.star; WB.save(); renderGallery(); PT.renderSidebar(); var a = $('[data-star="' + b2.id + '"]'); if (a) a.focus(); return; }
      var mo = e.target.closest('[data-more]'); if (mo) { cardMenu(mo, WB.get(mo.dataset.more)); }
    };
  }

  WB.panel = function (mode) {
    var PT = window.PT, esc = PT.esc, icon = PT.icon, S = WB.load(), cid = id(), sorted = S.boards.slice().sort(function (a, b) { return b.updated - a.updated; });
    var row = function (b) { var p = PT.P(b.p) || { color: '#98a2b3' }; return '<a class="pn-i' + (b.id === cid ? ' is-active' : '') + '" href="whiteboard.html?b=' + b.id + '"><i class="pn-dot" style="background:' + p.color + '"></i><span class="pn-l">' + esc(b.title) + '</span>' + (b.star ? '<span class="wbp-s" aria-label="Starred">' + WB.SVG(WB.TI.star, 14) + '</span>' : '') + '</a>'; };
    var st = sorted.filter(function (b) { return b.star; }), rest = sorted.filter(function (b) { return !b.star; });
    return '<div class="pn-head"><h2>Whiteboards</h2><button class="btn btn--dark" type="button" data-act="wbnew">' + icon('plus', 16) + 'New</button></div><div class="pn-scroll"><a class="pn-i' + (mode === 'taskmap' ? ' is-active' : '') + '" href="taskmap.html"><span class="pn-ic">' + WB.SVG('<circle cx="12" cy="12" r="2.4"/><circle cx="4.5" cy="6" r="1.8"/><circle cx="4.5" cy="18" r="1.8"/><circle cx="19.5" cy="6" r="1.8"/><circle cx="19.5" cy="18" r="1.8"/><path d="M9.8 11L6 7M9.8 13L6 17M14.2 11L18 7M14.2 13L18 17"/>', 18) + '</span><span class="pn-l">Task map</span><small>New</small></a><a class="pn-i' + (!cid && mode !== 'taskmap' ? ' is-active' : '') + '" href="whiteboard.html">' + icon('whiteboard', 18) + '<span class="pn-l">All whiteboards</span><small>' + S.boards.length + '</small></a>' +
      (st.length ? '<div class="pn-h"><span>Starred</span></div>' + st.map(row).join('') : '') + '<div class="pn-h"><span>Recent</span></div>' + (rest.length ? rest.map(row).join('') : '<p class="wbp-none">No other whiteboards yet.</p>') + '</div><div class="pn-foot"><a class="prio" href="board.html?p=all&mine=1">' + icon('tasks', 16) + 'Notes you turn into tasks appear on your Board</a></div>';
  };

  WB.render = function () {
    var PT = window.PT, page = PT.page(), S = WB.load(), bid = id();
    document.addEventListener('click', function (e) { var n = e.target.closest('[data-act="wbnew"]'); if (n) newModal('blank'); });
    if (bid) {
      var b = WB.get(bid);
      if (!b) { page.innerHTML = '<div class="wbg"><div class="wbg-empty"><h3>This whiteboard was not found</h3><p>It may have been deleted, or it was created in another browser.</p><a class="btn btn--dark" href="whiteboard.html">Back to whiteboards</a></div></div>'; document.title = 'Whiteboard not found · ProTask'; return; }
      cur = b; page.className = 'page page--wb'; editor = WB.openEditor(page, b); return;
    }
    page.className = 'page page--wbg'; renderGallery();
  };
})();
