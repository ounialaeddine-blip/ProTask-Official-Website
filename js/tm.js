/* ProTask Task map: every task of a project on one shareable canvas, with groups, dependencies,
   people filters, a task inspector, critical path and an activity log.
   Tasks are the REAL tasks (same store as the Board). The map only stores layout, links, notes and sharing.
   Storage key: protask.taskmap.v1  ->  { maps: { <projectId>: { pos, notes, links, view, layout, share, activity, mini, crit } }, last } */
(function () {
  'use strict';
  var TM = window.PTTM = window.PTTM || {};
  var KEY = 'protask.taskmap.v1', store = null;
  var TW = 256, TH = 118, GW = 176, GH = 46, RW = 244, RH = 92, NW = 176, NH = 124;
  var GC = { Design: '#2db37b', Frontend: '#0091ff', Backend: '#8a5cf6', Development: '#4f8cff', Documentation: '#e0a000', Content: '#e0457b' };
  var NOTE_C = ['#ffe27a', '#cfe3ff', '#f6b9d1', '#c4efd6', '#dccffa'];
  var ORDER = ['todo', 'progress', 'review', 'done'], PR = { High: 0, Medium: 1, Low: 2 };
  var I = {
    select: '<path d="M5 3l14 8-6.2 1.6L9.8 19z"/>', hand: '<path d="M8 12V5.5a1.5 1.5 0 0 1 3 0V11m0-1.5a1.5 1.5 0 0 1 3 0V11m0-.5a1.5 1.5 0 0 1 3 0V15a6 6 0 0 1-6 6h-.5a5 5 0 0 1-4-2L4 15.5a1.6 1.6 0 0 1 2.4-2L8 15"/>',
    link: '<path d="M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1"/><path d="M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1"/>', plus: '<path d="M12 5v14M5 12h14"/>',
    note: '<path d="M5 4h14v10l-6 6H5z"/><path d="M13 20v-6h6"/>', route: '<circle cx="6" cy="18" r="2.2"/><circle cx="18" cy="6" r="2.2"/><path d="M8 18h6a3 3 0 0 0 0-6h-4a3 3 0 0 1 0-6h5.5"/>',
    undo: '<path d="M9 14L4 9l5-5"/><path d="M4 9h10a6 6 0 0 1 0 12h-3"/>', redo: '<path d="M15 14l5-5-5-5"/><path d="M20 9H10a6 6 0 0 0 0 12h3"/>',
    back: '<path d="M15 6l-6 6 6 6"/>', chev: '<path d="M6 9l6 6 6-6"/>', share: '<circle cx="9" cy="8" r="3.2"/><path d="M3 20a6 6 0 0 1 12 0"/><path d="M18 8v6M15 11h6"/>',
    more: '<circle cx="5" cy="12" r="1.2"/><circle cx="12" cy="12" r="1.2"/><circle cx="19" cy="12" r="1.2"/>', full: '<path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5"/>', close: '<path d="M6 6l12 12M18 6L6 18"/>',
    map: '<circle cx="12" cy="12" r="2.4"/><circle cx="4.5" cy="6" r="1.8"/><circle cx="4.5" cy="18" r="1.8"/><circle cx="19.5" cy="6" r="1.8"/><circle cx="19.5" cy="18" r="1.8"/><path d="M9.8 11L6 7M9.8 13L6 17M14.2 11L18 7M14.2 13L18 17"/>',
    lanes: '<path d="M4 6h16M4 12h16M4 18h16"/><circle cx="8" cy="6" r="1.5" fill="currentColor"/><circle cx="14" cy="12" r="1.5" fill="currentColor"/><circle cx="10" cy="18" r="1.5" fill="currentColor"/>',
    tidy: '<path d="M4 6h16M4 12h10M4 18h6"/>', lock: '<rect x="5" y="11" width="14" height="9" rx="2"/><path d="M8 11V8a4 4 0 0 1 8 0v3"/>', zin: '<path d="M12 5v14M5 12h14"/>', zout: '<path d="M5 12h14"/>',
    fit: '<circle cx="12" cy="12" r="3"/><path d="M12 3v3M12 18v3M3 12h3M18 12h3"/>', flag: '<path d="M6 4v16"/><path d="M6 5c3-1.5 5 1.5 8 0s3-1 4-.5v8c-1-.5-1.5-1-4 .5s-5-1.5-8 0"/>',
    cal: '<rect x="4" y="5" width="16" height="15" rx="3"/><path d="M4 10h16M8 3v4M16 3v4"/>', trash: '<path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13"/>', act: '<circle cx="6" cy="6" r="1.7"/><circle cx="6" cy="12" r="1.7"/><circle cx="6" cy="18" r="1.7"/><path d="M11 6h9M11 12h9M11 18h6"/>',
    key: '<rect x="3" y="6" width="18" height="12" rx="2"/><path d="M7 10h.01M11 10h.01M15 10h.01M7 14h10"/>'
  };
  var SV = function (d, s) { return '<svg width="' + (s || 18) + '" height="' + (s || 18) + '" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + d + '</svg>'; };
  TM.I = I; TM.SV = SV;
  var $ = function (s, r) { return (r || document).querySelector(s); }, $$ = function (s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); };
  var num = function (v, d) { v = +v; return isFinite(v) ? Math.max(-1e5, Math.min(1e5, v)) : d; };
  var str = function (v, n) { return typeof v === 'string' ? v.slice(0, n) : ''; };

  /* ---------- storage ---------- */
  function blank() { return { pos: {}, notes: [], links: [], view: { x: 0, y: 0, z: 1, set: false }, layout: 'map', share: {}, activity: [], mini: true, crit: false }; }
  function cleanMap(r) {
    var m = blank(); if (!r || typeof r !== 'object') return m;
    if (r.pos && typeof r.pos === 'object') Object.keys(r.pos).slice(0, 400).forEach(function (k) { var p = r.pos[k]; if (p && isFinite(+p.x) && isFinite(+p.y)) m.pos[str(k, 60)] = { x: num(p.x, 0), y: num(p.y, 0) }; });
    m.notes = (Array.isArray(r.notes) ? r.notes.slice(0, 60) : []).map(function (n) { return n && typeof n === 'object' ? { id: str(n.id, 24) || uid(), x: num(n.x, 0), y: num(n.y, 0), text: str(n.text, 400), c: NOTE_C.indexOf(n.c) > -1 ? n.c : NOTE_C[0] } : null; }).filter(Boolean);
    m.links = (Array.isArray(r.links) ? r.links.slice(0, 400) : []).map(function (l) { return l && l.from && l.to && l.from !== l.to ? { id: str(l.id, 24) || uid(), from: str(l.from, 40), to: str(l.to, 40) } : null; }).filter(Boolean);
    var v = r.view || {}; m.view = { x: num(v.x, 0), y: num(v.y, 0), z: Math.max(0.1, Math.min(2.5, num(v.z, 1))), set: !!v.set };
    m.layout = r.layout === 'lanes' ? 'lanes' : 'map'; m.mini = r.mini !== false; m.crit = !!r.crit;
    if (r.share && typeof r.share === 'object') Object.keys(r.share).slice(0, 40).forEach(function (k) { m.share[str(k, 24)] = r.share[k] === 'view' ? 'view' : 'edit'; });
    m.activity = (Array.isArray(r.activity) ? r.activity.slice(0, 100) : []).map(function (a) { return a && typeof a === 'object' ? { ts: num(a.ts, Date.now()), by: str(a.by, 24), text: str(a.text, 200) } : null; }).filter(Boolean);
    return m;
  }
  function load() {
    if (store) return store; store = { maps: {}, last: '' };
    try { var s = JSON.parse(localStorage.getItem(KEY)); if (s && s.maps) { Object.keys(s.maps).slice(0, 40).forEach(function (k) { store.maps[k] = cleanMap(s.maps[k]); }); store.last = str(s.last, 24); } } catch (e) { }
    return store;
  }
  function uid() { return 'm' + Math.random().toString(36).slice(2, 8) + Date.now().toString(36).slice(-3); }
  function persist() { try { localStorage.setItem(KEY, JSON.stringify(store)); return true; } catch (e) { return false; } }

  /* ---------- side panel (shared with whiteboards) ---------- */
  

  /* ---------- page ---------- */
  TM.renderProject = function () {
    var PT = window.PT, esc = PT.esc, icon = PT.icon, page = PT.page(), D = PT.DATA; load();
    var qp = new URLSearchParams(location.search).get('p'), pid = PT.P(qp) ? qp : (PT.P(store.last) ? store.last : D.projects[0].id);
    store.last = pid; var map = store.maps[pid] || (store.maps[pid] = blank());
    var proj = PT.P(pid), st = { who: 'all', st: 'all', sel: null, tab: 'map', tool: 'select', link: null, hist: { u: [], r: [] }, saveT: 0, saved: true, drag: null, pointers: {}, space: false, destroyed: false, raf: 0, editing: null, auto: {} };
    var STATUS = PT.STATUS, el = {};
    page.className = 'page page--wb'; document.title = 'Task map · ' + proj.name + ' · ProTask';

    /* ---- data helpers ---- */
    var projTasks = function () { return PT.tasks().filter(function (t) { return t.p === pid; }); };
    var taskById = function (id) { var a = PT.tasks(); for (var i = 0; i < a.length; i++) if (a[i].id === id) return a[i]; return null; };
    var late = function (t) { return t.status !== 'done' && t.due < 0; };
    var nm = function (id) { return (PT.M(id) || { name: 'Someone' }).name; };
    var color = function (l) { return GC[l] || '#8b93a7'; };
    function validLinks() { var ids = {}; projTasks().forEach(function (t) { ids[t.id] = 1; }); return map.links.filter(function (l) { return ids[l.from] && ids[l.to]; }); }
    function prereqs(id) { return validLinks().filter(function (l) { return l.to === id; }).map(function (l) { return taskById(l.from); }).filter(Boolean); }
    function dependents(id) { return validLinks().filter(function (l) { return l.from === id; }).map(function (l) { return taskById(l.to); }).filter(Boolean); }
    function isBlocked(t) { return t.status !== 'done' && prereqs(t.id).some(function (p) { return p.status !== 'done'; }); }
    function reach(from, dir) { var seen = {}, st2 = [from], ls = validLinks(); while (st2.length) { var c = st2.pop(); ls.forEach(function (l) { var a = dir > 0 ? l.from : l.to, b = dir > 0 ? l.to : l.from; if (a === c && !seen[b]) { seen[b] = 1; st2.push(b); } }); } return seen; }
    function log(text) { map.activity.unshift({ ts: Date.now(), by: PT.me(), text: text }); if (map.activity.length > 100) map.activity.length = 100; }
    function critical() {
      var open = {}; projTasks().forEach(function (t) { if (t.status !== 'done') open[t.id] = t; });
      var ls = validLinks().filter(function (l) { return open[l.from] && open[l.to]; }), memo = {};
      function best(id) { if (memo[id]) return memo[id]; var nx = ls.filter(function (l) { return l.from === id; }).map(function (l) { return best(l.to); }), b = []; nx.forEach(function (p) { if (p.length > b.length) b = p; }); return memo[id] = [id].concat(b); }
      var top = []; Object.keys(open).forEach(function (id) { if (!ls.some(function (l) { return l.to === id; })) { var p = best(id); if (p.length > top.length) top = p; } });
      return top.length > 1 ? top : [];
    }

    /* ---- layout ---- */
    function groups() {
      var by = {}, ts = projTasks();
      ts.forEach(function (t) { (by[t.label] = by[t.label] || []).push(t); });
      var names = Object.keys(by).sort(function (a, b) { var ia = Object.keys(GC).indexOf(a), ib = Object.keys(GC).indexOf(b); return (ia < 0 ? 99 : ia) - (ib < 0 ? 99 : ib) || a.localeCompare(b); });
      return names.map(function (n) { return { label: n, tasks: by[n].sort(function (a, b) { return ORDER.indexOf(a.status) - ORDER.indexOf(b.status) || a.due - b.due; }) }; });
    }
    function autoLayout() {
      var out = {}, gs = groups(), ts = projTasks();
      if (map.layout === 'lanes') {
        var members = (proj.members || []).filter(function (id) { return ts.some(function (t) { return t.who === id; }); });
        ts.forEach(function (t) { if (members.indexOf(t.who) < 0 && t.who) members.push(t.who); });
        members.forEach(function (id, i) {
          var y = i * (TH + 44); out['l:' + id] = { x: -250, y: y + TH / 2 - 28 };
          ts.filter(function (t) { return t.who === id; }).sort(function (a, b) { return ORDER.indexOf(a.status) - ORDER.indexOf(b.status) || a.due - b.due; }).forEach(function (t, k) { out['t:' + t.id] = { x: 20 + k * (TW + 28), y: y }; });
        });
        st.lanes = members; return out;
      }
      out.root = { x: -RW / 2, y: -RH / 2 }; var sides = [[], []];
      gs.forEach(function (g, i) { sides[i % 2].push(g); });
      sides.forEach(function (arr, si) {
        var dir = si === 0 ? 1 : -1, hs = arr.map(function (g) { return Math.max(GH + 10, g.tasks.length * (TH + 26) - 16); }), total = hs.reduce(function (a, b) { return a + b; }, 0) + Math.max(0, arr.length - 1) * 44, y = -total / 2;
        arr.forEach(function (g, k) {
          var h = hs[k], cy = y + h / 2, gx = dir > 0 ? 210 : -210 - GW, tx = dir > 0 ? gx + GW + 84 : gx - 84 - TW;
          out['g:' + g.label] = { x: gx, y: cy - GH / 2 };
          g.tasks.forEach(function (t, j) { out['t:' + t.id] = { x: tx, y: y + j * (TH + 26) + (h - (g.tasks.length * (TH + 26) - 16)) / 2 }; });
          y += h + 44;
        });
      });
      return out;
    }
    function nodes() {
      var auto = st.auto = autoLayout(), out = [], ts = projTasks(), gs = groups();
      var P = function (k) { return map.pos[k] || auto[k] || { x: 0, y: 0 }; };
      if (map.layout === 'map') { var p = P('root'); out.push({ key: 'root', t: 'root', x: p.x, y: p.y, w: RW, h: RH }); gs.forEach(function (g) { var q = P('g:' + g.label); out.push({ key: 'g:' + g.label, t: 'group', g: g, x: q.x, y: q.y, w: GW, h: GH }); }); }
      else (st.lanes || []).forEach(function (id) { var q = P('l:' + id); out.push({ key: 'l:' + id, t: 'lane', id: id, x: q.x, y: q.y, w: 190, h: 56 }); });
      ts.forEach(function (t) { var q = P('t:' + t.id); out.push({ key: 't:' + t.id, t: 'task', task: t, x: q.x, y: q.y, w: TW, h: TH }); });
      map.notes.forEach(function (n) { out.push({ key: 'n:' + n.id, t: 'note', note: n, x: n.x, y: n.y, w: NW, h: NH }); });
      st.nodes = out; st.nmap = {}; out.forEach(function (n) { st.nmap[n.key] = n; }); return out;
    }
    function anchor(a, b) {
      var ax = a.x + a.w / 2, bx = b.x + b.w / 2, r = bx >= ax;
      return [r ? a.x + a.w : a.x, a.y + a.h / 2, r ? b.x : b.x + b.w, b.y + b.h / 2, r ? 1 : -1];
    }
    function curve(a, b) { var q = anchor(a, b), dx = Math.max(46, Math.abs(q[2] - q[0]) / 2) * q[4]; return 'M' + q[0] + ' ' + q[1] + ' C' + (q[0] + dx) + ' ' + q[1] + ' ' + (q[2] - dx) + ' ' + q[3] + ' ' + q[2] + ' ' + q[3]; }

    /* ---- shell ---- */
    var memberIds = proj.members || [];
    page.innerHTML =
      '<div class="tm" id="tm"><header class="tm-head"><div class="tm-h1"><a class="tm-ib tm-back" href="taskmap.html" aria-label="Back to task maps" title="Back to task maps">' + SV(I.back, 18) + '</a><span class="tm-logo" aria-hidden="true">' + SV(I.map, 20) + '</span><div class="tm-tt"><h1>Task map</h1><button type="button" class="tm-proj" id="tm-proj" aria-haspopup="menu" data-pop><i style="background:' + proj.color + '"></i>' + esc(proj.name) + SV(I.chev, 14) + '</button></div><span class="tm-saved" id="tm-saved" role="status">Saved</span><span class="tm-live" id="tm-livep" title="Tasks update here the moment they change in ProTask (same browser).">Live</span>' +
      '<div class="tm-seg" role="tablist" aria-label="View"><button type="button" role="tab" data-tab="map" aria-selected="true">' + SV(I.map, 16) + '<span>Map</span></button><button type="button" role="tab" data-tab="activity" aria-selected="false">' + SV(I.act, 16) + '<span>Activity</span></button></div></div>' +
      '<div class="tm-h2"><span class="tm-pres" id="tm-pres"></span><button type="button" class="tm-share" id="tm-share">' + SV(I.share, 18) + '<span>Share</span></button><button type="button" class="tm-ib" id="tm-more" aria-label="More options" title="More" aria-haspopup="menu" data-pop>' + SV(I.more, 18) + '</button><button type="button" class="tm-ib" id="tm-fs" aria-label="Full screen" title="Full screen" aria-pressed="false">' + SV(I.full, 18) + '</button></div></header>' +
      '<div class="tm-bar"><div class="tm-chips" id="tm-chips" role="group" aria-label="Filter by person"></div><div class="tm-ctl"><label class="sr-only" for="tm-st">Status</label><select id="tm-st"><option value="all">All statuses</option>' + Object.keys(STATUS).map(function (k) { return '<option value="' + k + '">' + STATUS[k].n + '</option>'; }).join('') + '</select><span class="tm-seg tm-seg--ic" role="group" aria-label="Layout"><button type="button" data-layout="map" aria-label="Map layout" title="Map layout" aria-pressed="true">' + SV(I.map, 18) + '</button><button type="button" data-layout="lanes" aria-label="Lanes by person" title="Lanes by person" aria-pressed="false">' + SV(I.lanes, 18) + '</button></span><button type="button" class="tm-tidy" id="tm-tidy">' + SV(I.tidy, 16) + '<span>Tidy up</span></button><span class="tm-stats" id="tm-stats" role="status"></span></div></div>' +
      '<div class="tm-body"><div class="tm-vp" id="tm-vp" tabindex="0" role="application" aria-label="Task map canvas. Arrow keys pan. Tab moves between tasks. Press question mark for shortcuts."><div class="tm-world" id="tm-world"><svg class="tm-edges" id="tm-edges" width="1" height="1" aria-hidden="true"><defs><marker id="tm-ar" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="8" markerHeight="8" orient="auto-start-reverse"><path d="M0 1l9 4-9 4z" fill="#d9822b"/></marker><marker id="tm-ar2" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="8" markerHeight="8" orient="auto-start-reverse"><path d="M0 1l9 4-9 4z" fill="#6647f0"/></marker></defs><g id="tm-eg"></g></svg><div id="tm-nodes"></div></div>' +
      '<div class="tm-banner" id="tm-banner" hidden></div>' +
      '<div class="tm-tools" id="tm-tools" role="toolbar" aria-label="Map tools">' +
      [['select', 'Select', 'V'], ['hand', 'Pan', 'H'], ['link', 'Link tasks', 'L']].map(function (t) { return '<button type="button" class="tm-tb" data-tool="' + t[0] + '" aria-pressed="' + (t[0] === 'select') + '" aria-label="' + t[1] + ' (' + t[2] + ')"><span class="tm-tip">' + t[1] + ' <kbd>' + t[2] + '</kbd></span>' + SV(I[t[0]], 20) + '</button>'; }).join('') +
      '<span class="tm-sep" aria-hidden="true"></span><button type="button" class="tm-tb tm-tb--add" id="tm-add" aria-label="New task (N)"><span class="tm-tip">New task <kbd>N</kbd></span>' + SV(I.plus, 18) + '<span class="tm-tl">Task</span></button>' +
      '<button type="button" class="tm-tb" id="tm-note" aria-label="Sticky note (S)"><span class="tm-tip">Sticky note <kbd>S</kbd></span>' + SV(I.note, 20) + '</button>' +
      '<button type="button" class="tm-tb" id="tm-crit" aria-pressed="false" aria-label="Show critical path (C)"><span class="tm-tip">Critical path <kbd>C</kbd></span>' + SV(I.route, 20) + '</button><span class="tm-sep" aria-hidden="true"></span>' +
      '<button type="button" class="tm-tb" id="tm-undo" aria-label="Undo (Ctrl+Z)" disabled><span class="tm-tip">Undo <kbd>Ctrl Z</kbd></span>' + SV(I.undo, 20) + '</button><button type="button" class="tm-tb" id="tm-redo" aria-label="Redo (Ctrl+Shift+Z)" disabled><span class="tm-tip">Redo <kbd>Ctrl ⇧ Z</kbd></span>' + SV(I.redo, 20) + '</button></div>' +
      '<div class="tm-br"><canvas class="tm-mini" id="tm-mini" width="190" height="118" aria-hidden="true"></canvas><div class="tm-zoom"><button type="button" class="tm-ib" id="tm-zo" aria-label="Zoom out" title="Zoom out">' + SV(I.zout, 16) + '</button><button type="button" class="tm-zv" id="tm-zv" aria-label="Reset zoom" title="Reset to 100%">100%</button><button type="button" class="tm-ib" id="tm-zi" aria-label="Zoom in" title="Zoom in">' + SV(I.zin, 16) + '</button><button type="button" class="tm-ib" id="tm-fit" aria-label="Fit everything" title="Fit everything (0)">' + SV(I.fit, 16) + '</button></div></div></div>' +
      '<aside class="tm-insp" id="tm-insp" aria-label="Task details" hidden></aside>' +
      '<section class="tm-act" id="tm-act" aria-label="Activity" hidden></section></div><div class="sr-only" id="tm-live" aria-live="polite"></div></div>';
    ['tm', 'vp', 'world', 'nodes', 'eg', 'insp', 'act', 'chips', 'stats', 'saved', 'banner', 'mini', 'zv', 'live', 'st'].forEach(function (k) { el[k] = document.getElementById('tm-' + k); });
    el.tm = document.getElementById('tm');
    var say = function (m) { el.live.textContent = ''; setTimeout(function () { el.live.textContent = m; }, 30); };

    /* ---- save + history ---- */
    function setSaved(ok, msg) { st.saved = ok; el.saved.textContent = msg || (ok ? 'Saved' : 'Saving…'); el.saved.classList.toggle('is-err', msg && !ok); }
    function saveSoon() { setSaved(false); clearTimeout(st.saveT); st.saveT = setTimeout(flush, 350); }
    function flush() { clearTimeout(st.saveT); var ok = persist(); setSaved(ok, ok ? '' : 'Not saved: storage is full'); if (!ok) PT.toast('Not saved: your browser storage is full.'); }
    function snapData() { return JSON.stringify({ pos: map.pos, notes: map.notes, links: map.links }); }
    function snap() { st.hist.u.push(snapData()); if (st.hist.u.length > 60) st.hist.u.shift(); st.hist.r = []; syncHist(); }
    function syncHist() { $('#tm-undo').disabled = !st.hist.u.length; $('#tm-redo').disabled = !st.hist.r.length; }
    function restore(s) { var o = JSON.parse(s); map.pos = o.pos; map.notes = o.notes; map.links = o.links; drawAll(); saveSoon(); syncHist(); }
    function undo() { if (!st.hist.u.length) return; st.hist.r.push(snapData()); restore(st.hist.u.pop()); say('Undone'); }
    function redo() { if (!st.hist.r.length) return; st.hist.u.push(snapData()); restore(st.hist.r.pop()); say('Redone'); }

    /* ---- view ---- */
    var view = map.view;
    function vpRect() { return el.vp.getBoundingClientRect(); }
    function toWorld(cx, cy) { var r = vpRect(); return [(cx - r.left - view.x) / view.z, (cy - r.top - view.y) / view.z]; }
    function applyView() {
      el.world.style.transform = 'translate(' + view.x + 'px,' + view.y + 'px) scale(' + view.z + ')';
      var g = 24 * view.z; el.vp.style.backgroundSize = g + 'px ' + g + 'px'; el.vp.style.backgroundPosition = (view.x % g) + 'px ' + (view.y % g) + 'px';
      el.vp.classList.toggle('no-grid', view.z < 0.3); el.zv.textContent = Math.round(view.z * 100) + '%'; miniSoon();
    }
    function zoomAt(nz, cx, cy) { nz = Math.max(0.1, Math.min(2.5, nz)); view.x = cx - (cx - view.x) * nz / view.z; view.y = cy - (cy - view.y) * nz / view.z; view.z = nz; view.set = true; applyView(); saveSoon(); }
    function zoomC(f) { var r = vpRect(); zoomAt(view.z * f, r.width / 2, r.height / 2); }
    function bounds(list) { var x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9; list.forEach(function (n) { x0 = Math.min(x0, n.x); y0 = Math.min(y0, n.y); x1 = Math.max(x1, n.x + n.w); y1 = Math.max(y1, n.y + n.h); }); return list.length ? { x: x0, y: y0, w: x1 - x0, h: y1 - y0 } : null; }
    function fit(list) {
      var b = bounds(list || st.nodes), r = vpRect(); if (!b) { view.x = r.width / 2; view.y = r.height / 2; view.z = 1; applyView(); return; }
      var insp = !el.insp.hidden && r.width > 900 ? 360 : 0, w = r.width - insp - 60, z = Math.max(0.1, Math.min(1.1, Math.min(w / b.w, (r.height - 150) / b.h)));
      var fl = r.width < 700 ? 0.5 : 0.5;
      if (z < fl) { z = fl; var rt = st.nmap && st.nmap.root || { x: b.x, y: b.y + b.h / 2, w: 0, h: 0 }; view.z = z; view.x = (w + 60) / 2 - (rt.x + rt.w / 2) * z; view.y = (r.height - 120) / 2 - (rt.y + rt.h / 2) * z; }
      else { view.z = z; view.x = (w + 60 - b.w * z) / 2 - b.x * z; view.y = 30 + (r.height - 150 - b.h * z) / 2 - b.y * z; }
      view.set = true; applyView(); saveSoon();
    }
    function centerOn(n) { var r = vpRect(), insp = !el.insp.hidden && r.width > 900 ? 360 : 0; view.x = (r.width - insp) / 2 - (n.x + n.w / 2) * view.z; view.y = r.height / 2 - (n.y + n.h / 2) * view.z; view.set = true; applyView(); }
    function miniSoon() { if (!st.raf) st.raf = requestAnimationFrame(function () { st.raf = 0; drawMini(); }); }
    function drawMini() {
      var c = el.mini; if (!c || !c.offsetParent || !st.nodes) return; var g = c.getContext('2d'), W = c.width, H = c.height; g.clearRect(0, 0, W, H);
      var r = vpRect(), vb = { x: -view.x / view.z, y: -view.y / view.z, w: r.width / view.z, h: r.height / view.z }, b = bounds(st.nodes) || vb;
      var x0 = Math.min(b.x, vb.x), y0 = Math.min(b.y, vb.y), x1 = Math.max(b.x + b.w, vb.x + vb.w), y1 = Math.max(b.y + b.h, vb.y + vb.h), s = Math.min((W - 12) / (x1 - x0), (H - 12) / (y1 - y0)), ox = (W - (x1 - x0) * s) / 2 - x0 * s, oy = (H - (y1 - y0) * s) / 2 - y0 * s;
      c._m = { s: s, ox: ox, oy: oy };
      st.nodes.forEach(function (n) { g.fillStyle = n.t === 'root' ? '#0B2545' : n.t === 'group' ? color(n.g.label) : n.t === 'note' ? n.note.c : n.t === 'task' ? color(n.task.label) : '#cdd3e0'; g.globalAlpha = n.t === 'task' ? .85 : 1; g.fillRect(n.x * s + ox, n.y * s + oy, Math.max(3, n.w * s), Math.max(3, n.h * s)); });
      g.globalAlpha = 1; g.strokeStyle = '#6647f0'; g.lineWidth = 1.6; g.fillStyle = 'rgba(102,71,240,.08)'; g.fillRect(vb.x * s + ox, vb.y * s + oy, vb.w * s, vb.h * s); g.strokeRect(vb.x * s + ox, vb.y * s + oy, vb.w * s, vb.h * s);
    }
    el.mini.addEventListener('pointerdown', function (e) {
      var m = el.mini._m; if (!m) return; var mv = function (ev) { var rc = el.mini.getBoundingClientRect(), x = ((ev.clientX - rc.left) * el.mini.width / rc.width - m.ox) / m.s, y = ((ev.clientY - rc.top) * el.mini.height / rc.height - m.oy) / m.s, r = vpRect(); view.x = r.width / 2 - x * view.z; view.y = r.height / 2 - y * view.z; view.set = true; applyView(); };
      el.mini.setPointerCapture(e.pointerId); mv(e); el.mini.onpointermove = mv; el.mini.onpointerup = function () { el.mini.onpointermove = null; saveSoon(); };
    });

    /* ---- drawing ---- */
    function taskHTML(n) {
      var t = n.task, s = STATUS[t.status] || STATUS.todo, blocked = isBlocked(t), lc = color(t.label), who = t.who && PT.M(t.who) ? PT.avatar(t.who, 24) + '<span class="tm-wn">' + esc(PT.M(t.who).name.split(' ')[0]) + '</span>' : '<span class="tm-wn tm-wn--no">Unassigned</span>';
      var sic = { todo: '<circle cx="12" cy="12" r="8"/>', progress: '<circle cx="12" cy="12" r="8"/><path d="M12 4a8 8 0 0 1 0 16z" fill="currentColor" stroke="none"/>', review: '<path d="M2 12s4-7 10-7 10 7 10 7-4 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/>', done: '<circle cx="12" cy="12" r="9" fill="currentColor" stroke="none"/><path d="M8 12.5l2.8 2.8L16 9.5" stroke="#fff"/>' }[t.status] || '';
      var soon = !late(t) && t.status !== 'done' && t.due <= 2;
      var pr = t.priority === 'High' ? '<span class="tm-pr tm-high" title="High priority">' + SV(I.flag, 12) + 'High</span>' : '';
      return '<div class="tm-t1"><span class="tm-lab" style="--c:' + lc + '"><i></i>' + esc(t.label) + '</span><span class="tm-st tm-st--p" style="--c:' + s.c + '">' + SV(sic, 13) + esc(s.n) + '</span></div>' +
        '<b class="tm-tl2">' + esc(t.title) + '</b>' +
        '<div class="tm-t3"><span class="tm-who">' + who + '</span>' + (blocked ? '<span class="tm-lk" title="Waiting on another task">' + SV(I.lock, 12) + 'Blocked</span>' : pr) + '<span class="tm-due' + (late(t) ? ' is-late' : soon ? ' is-soon' : t.status === 'done' ? ' is-done' : '') + '">' + SV(I.cal, 13) + esc(PT.dueLabel(t)) + '</span></div>';
    }
    function nodeHTML(n) {
      var o = (st.nodes.filter(function () { return 0; }), '');
      if (n.t === 'root') { var ts = projTasks(), dn = ts.filter(function (t) { return t.status === 'done'; }).length, pc = ts.length ? Math.round(dn / ts.length * 100) : 0; return '<small>PROJECT</small><b>' + esc(proj.name) + '</b><span>' + ts.length + ' tasks · ' + pc + '% done · ' + memberIds.length + ' people</span><i class="tm-bar2"><u style="width:' + pc + '%"></u></i>'; }
      if (n.t === 'group') { var g = n.g, d = g.tasks.filter(function (t) { return t.status === 'done'; }).length; return '<i class="tm-gd"></i><b>' + esc(g.label) + '</b><em>' + d + '/' + g.tasks.length + '</em><i class="tm-bar2"><u style="width:' + Math.round(d / g.tasks.length * 100) + '%"></u></i>'; }
      if (n.t === 'lane') { var c = projTasks().filter(function (t) { return t.who === n.id; }); return PT.avatar(n.id, 32) + '<span><b>' + esc(nm(n.id)) + '</b><small>' + c.length + (c.length === 1 ? ' task' : ' tasks') + '</small></span>'; }
      if (n.t === 'note') return '<div class="tm-nt" data-note="' + n.note.id + '">' + esc(n.note.text) + '</div><button type="button" class="tm-nb tm-nb--c" data-a="color" aria-label="Change note colour" title="Change colour"></button><button type="button" class="tm-nb tm-nb--x" data-a="del" aria-label="Delete note" title="Delete note">' + SV(I.close, 12) + '</button>';
      return taskHTML(n);
    }
    function nodeLabel(n) { return n.t === 'task' ? 'Task: ' + n.task.title + ', ' + (STATUS[n.task.status] || {}).n + ', ' + n.task.priority + ' priority, ' + PT.dueLabel(n.task) + (isBlocked(n.task) ? ', blocked' : '') : n.t === 'note' ? 'Sticky note: ' + n.note.text : n.t === 'group' ? 'Group ' + n.g.label : n.t === 'root' ? 'Project ' + proj.name : 'Lane ' + nm(n.id); }
    function matches(t) { return (st.who === 'all' || t.who === st.who) && (st.st === 'all' || t.status === st.st); }
    function drawNodes() {
      var html = ''; nodes().forEach(function (n) {
        var cls = 'tm-n tm-' + n.t, sty = 'left:' + n.x + 'px;top:' + n.y + 'px;' + (n.t !== 'note' ? 'width:' + n.w + 'px;' : 'width:' + n.w + 'px;height:' + n.h + 'px;background:' + n.note.c + ';');
        if (n.t === 'group') sty += '--c:' + color(n.g.label) + ';'; if (n.t === 'task') sty += '--c:' + color(n.task.label) + ';';
        html += '<div class="' + cls + '" data-key="' + esc(n.key) + '" style="' + sty + '" role="button" tabindex="-1" aria-label="' + esc(nodeLabel(n)) + '">' + nodeHTML(n) + '</div>';
      });
      el.nodes.innerHTML = html; classes();
    }
    function relatedSet() { var s = null; if (st.sel && st.sel.indexOf('t:') === 0) { var id = st.sel.slice(2), up = reach(id, -1), dn = reach(id, 1); if (Object.keys(up).length + Object.keys(dn).length) { s = { }; s[id] = 1; Object.keys(up).forEach(function (k) { s[k] = 1; }); Object.keys(dn).forEach(function (k) { s[k] = 1; }); } } return s; }
    function classes() {
      var rel = relatedSet(), crit = map.crit ? critical() : [], cs = {}; crit.forEach(function (id) { cs[id] = 1; });
      $$('.tm-n', el.nodes).forEach(function (d) {
        var n = st.nmap[d.dataset.key]; if (!n) return; var off = false;
        if (n.t === 'task') off = !matches(n.task); else if (n.t === 'group') off = !n.g.tasks.some(matches); else if (n.t === 'lane') off = st.who !== 'all' && st.who !== n.id;
        if (rel && n.t === 'task' && !rel[n.task.id]) off = true;
        d.classList.toggle('is-off', off); d.classList.toggle('is-sel', st.sel === n.key); d.classList.toggle('is-crit', n.t === 'task' && !!cs[n.task.id]); d.classList.toggle('is-late', n.t === 'task' && late(n.task)); d.classList.toggle('is-done', n.t === 'task' && n.task.status === 'done'); d.classList.toggle('is-target', !!(st.link && n.t === 'task' && st.link.valid && st.link.valid(n.task)));
        d.tabIndex = n.t === 'task' ? 0 : -1;
      });
      drawEdges();
    }
    function drawEdges() {
      var rel = relatedSet(), crit = map.crit ? critical() : [], ce = {}; for (var i = 0; i < crit.length - 1; i++) ce[crit[i] + '>' + crit[i + 1]] = 1;
      var h = '', N = st.nmap, ts = projTasks();
      if (map.layout === 'map') {
        groupsCache().forEach(function (g) { var a = N.root, b = N['g:' + g.label]; if (a && b) h += '<path d="' + curve(a, b) + '" stroke="' + color(g.label) + '" class="tm-e' + (g.tasks.some(matches) ? '' : ' is-off') + '"/>'; g.tasks.forEach(function (t) { var c = N['t:' + t.id]; if (b && c) h += '<path d="' + curve(b, c) + '" stroke="' + color(g.label) + '" class="tm-e' + (matches(t) && !(rel && !rel[t.id]) ? '' : ' is-off') + '"/>'; }); });
      }
      validLinks().forEach(function (l) { var a = N['t:' + l.from], b = N['t:' + l.to]; if (!a || !b) return; var on = ce[l.from + '>' + l.to], off = rel && !(rel[l.from] && rel[l.to]); h += '<path d="' + curve(a, b) + '" class="tm-dep' + (on ? ' is-crit' : '') + (off ? ' is-off' : '') + '" marker-end="url(#' + (on ? 'tm-ar2' : 'tm-ar') + ')"/>'; });
      el.eg.innerHTML = h;
    }
    function groupsCache() { return groups(); }
    function drawAll() { drawNodes(); stats(); chips(); applyView(); if (st.sel) { if (!st.nmap[st.sel]) { st.sel = null; closeInsp(); } else if (!el.insp.hidden) inspector(); } $('#tm-crit').setAttribute('aria-pressed', map.crit); layoutBtns(); }
    function moveNodeEl(key) { var n = st.nmap[key], d = el.nodes.querySelector('[data-key="' + key.replace(/"/g, '') + '"]'); if (n && d) { d.style.left = n.x + 'px'; d.style.top = n.y + 'px'; } }
    function stats() {
      var ts = projTasks(), dn = ts.filter(function (t) { return t.status === 'done'; }).length, ld = ts.filter(late).length;
      el.stats.innerHTML = ts.length + ' tasks<i>·</i>' + dn + ' done' + (ld ? '<i>·</i><b class="tm-lt">' + ld + ' overdue</b>' : '');
    }
    function chips() {
      var ts = projTasks(), h = '<button type="button" class="tm-chip" data-who="all" aria-pressed="' + (st.who === 'all') + '"><span>Everyone</span><b>' + ts.length + '</b></button>';
      memberIds.forEach(function (id) { var c = ts.filter(function (t) { return t.who === id; }).length, mm = PT.M(id); if (!mm) return; h += '<button type="button" class="tm-chip" data-who="' + id + '" aria-pressed="' + (st.who === id) + '">' + PT.avatar(id, 22) + '<span>' + (id === PT.me() ? 'You' : esc(mm.name.split(' ')[0])) + '</span><b>' + c + '</b></button>'; });
      el.chips.innerHTML = h;
      var on = memberIds.filter(function (id) { var m = PT.M(id); return m && m.status === 'online'; }); if (on.indexOf(PT.me()) < 0) on.unshift(PT.me());
      $('#tm-pres').innerHTML = '<span class="stack">' + on.slice(0, 3).map(function (id) { return PT.avatar(id, 30); }).join('') + (on.length > 3 ? '<span class="avatar more" style="width:30px;height:30px">+' + (on.length - 3) + '</span>' : '') + '</span>'; $('#tm-pres').title = on.length + ' online';
    }
    function layoutBtns() { $$('[data-layout]').forEach(function (b) { b.setAttribute('aria-pressed', b.dataset.layout === map.layout); }); }

    /* ---- inspector ---- */
    function closeInsp() { el.insp.hidden = true; el.tm.classList.remove('has-insp'); }
    function inspector() {
      var t = st.sel && st.sel.indexOf('t:') === 0 ? taskById(st.sel.slice(2)) : null; if (!t) { closeInsp(); return; }
      var due = PT.dateOf(t.due), iso = due.getFullYear() + '-' + String(due.getMonth() + 1).padStart(2, '0') + '-' + String(due.getDate()).padStart(2, '0'), up = prereqs(t.id), dn = dependents(t.id), blocked = isBlocked(t);
      var seg = function (name, vals, cur, lab) { return '<div class="tm-sg" role="radiogroup" aria-label="' + name + '">' + vals.map(function (v) { return '<button type="button" role="radio" aria-checked="' + (cur === v) + '" data-set="' + name.toLowerCase() + ':' + v + '">' + esc(lab ? lab(v) : v) + '</button>'; }).join('') + '</div>'; };
      var dep = function (list, dir) { return list.map(function (x) { return '<div class="tm-dp"><span>' + SV(dir === 'up' ? I.lock : I.link, 16) + '<em>' + (dir === 'up' ? 'Waits on' : 'Blocks') + '</em> <button type="button" class="tm-go" data-go="' + x.id + '">' + esc(x.title) + '</button></span><button type="button" class="tm-ib tm-ib--s" data-unlink="' + (dir === 'up' ? x.id + '>' + t.id : t.id + '>' + x.id) + '" aria-label="Remove dependency with ' + esc(x.title) + '">' + SV(I.close, 14) + '</button></div>'; }).join(''); };
      el.insp.innerHTML = '<div class="tm-ih"><span class="tm-tag">TASK</span><span class="tm-ihs">' + (blocked ? '<span class="tm-lk">' + SV(I.lock, 13) + 'Blocked</span>' : '') + '</span><button type="button" class="tm-ib" data-close aria-label="Close task details">' + SV(I.close, 18) + '</button></div>' +
        '<div class="tm-ib2"><div class="tm-f"><label for="ti-t">Title</label><textarea id="ti-t" rows="2" maxlength="120">' + esc(t.title) + '</textarea><span class="tm-err" id="ti-te" role="alert"></span></div>' +
        '<div class="tm-f"><span class="tm-fl" id="ti-sl">Status</span>' + seg('Status', ORDER, t.status, function (v) { return STATUS[v].n; }) + '<span class="tm-err" id="ti-se" role="alert"></span></div>' +
        '<div class="tm-f"><label for="ti-a">Assignee</label><select id="ti-a">' + memberIds.map(function (id) { return '<option value="' + id + '"' + (t.who === id ? ' selected' : '') + '>' + esc(nm(id)) + '</option>'; }).join('') + '</select></div>' +
        '<div class="tm-f"><label for="ti-d">Due date</label><input id="ti-d" type="date" value="' + iso + '"></div>' +
        '<div class="tm-f"><span class="tm-fl">Priority</span>' + seg('Priority', ['Low', 'Medium', 'High'], t.priority) + '</div>' +
        '<div class="tm-f"><label for="ti-n">Notes</label><textarea id="ti-n" rows="3" maxlength="600" placeholder="Add context for the team">' + esc(t.notes || '') + '</textarea></div>' +
        '<div class="tm-f"><span class="tm-fl">Dependencies</span>' + (up.length || dn.length ? dep(up, 'up') + dep(dn, 'down') : '<p class="tm-none">No dependencies yet. Link tasks to show what must happen first.</p>') +
        '<button type="button" class="tm-lbtn" id="ti-l" aria-haspopup="menu" data-pop>' + SV(I.link, 16) + 'Link tasks</button></div>' +
        '<div class="tm-if"><a class="tm-a" href="board.html?p=' + pid + '">Open on the Board</a></div></div>';
      el.insp.hidden = false; el.tm.classList.add('has-insp');
    }
    function setTask(t, field, val) {
      var before = t[field]; if (before === val) return true;
      if (field === 'status' && val === 'done') { var w = prereqs(t.id).filter(function (p) { return p.status !== 'done'; }); if (w.length) { var e = $('#ti-se', el.insp); if (e) e.textContent = 'Finish “' + w[0].title.slice(0, 40) + '” first, or remove the dependency.'; return false; } }
      t[field] = val; if (field === 'status' || field === 'who' || field === 'due' || field === 'priority') t.upd = 0; PT.saveTasks();
      var what = field === 'status' ? 'moved “' + t.title + '” to ' + STATUS[val].n : field === 'who' ? 'assigned “' + t.title + '” to ' + nm(val) : field === 'due' ? 'changed the due date of “' + t.title + '”' : field === 'priority' ? 'set “' + t.title + '” to ' + val + ' priority' : field === 'title' ? 'renamed a task to “' + val + '”' : 'edited notes on “' + t.title + '”';
      log(what); saveSoon(); return true;
    }
    function insEvents() {
      el.insp.addEventListener('click', function (e) {
        var t = st.sel && taskById(st.sel.slice(2)); if (e.target.closest('[data-close]')) { select(null); return; } if (!t) return;
        var s = e.target.closest('[data-set]'); if (s) { var p = s.dataset.set.split(':'), f = p[0], v = p[1]; if (setTask(t, f, v)) { drawAll(); inspector(); } return; }
        var g = e.target.closest('[data-go]'); if (g) { select('t:' + g.dataset.go, true); return; }
        var u = e.target.closest('[data-unlink]'); if (u) { var ids = u.dataset.unlink.split('>'); snap(); map.links = map.links.filter(function (l) { return !(l.from === ids[0] && l.to === ids[1]); }); log('removed a dependency'); drawAll(); inspector(); saveSoon(); return; }
        var lb = e.target.closest('#ti-l'); if (lb) { var pop = PT.openPop(lb, '<button type="button" role="menuitem" data-m="waits">This task waits on…</button><button type="button" role="menuitem" data-m="blocks">This task blocks…</button>'); pop.addEventListener('click', function (ev) { var m = ev.target.closest('[data-m]'); if (!m) return; PT.closePop(); startLink(t, m.dataset.m); }); }
      });
      el.insp.addEventListener('change', function (e) {
        var t = st.sel && taskById(st.sel.slice(2)); if (!t) return;
        if (e.target.id === 'ti-t') { var v = e.target.value.replace(/\s+/g, ' ').trim(); if (!v) { $('#ti-te').textContent = 'A task needs a title.'; e.target.value = t.title; return; } $('#ti-te').textContent = ''; if (setTask(t, 'title', v)) drawAll(); }
        else if (e.target.id === 'ti-a') { if (setTask(t, 'who', e.target.value)) { drawAll(); } }
        else if (e.target.id === 'ti-d') { var d = new Date(e.target.value + 'T00:00:00'); if (isNaN(d)) return; if (setTask(t, 'due', Math.round((d - PT.dateOf(0)) / 864e5))) { drawAll(); inspector(); } }
        else if (e.target.id === 'ti-n') { if (setTask(t, 'notes', e.target.value.slice(0, 600))) saveSoon(); }
      });
      el.insp.addEventListener('keydown', function (e) { e.stopPropagation(); if (e.key === 'Escape') select(null); });
    }
    insEvents();

    /* ---- selection + linking ---- */
    function select(key, center) {
      if (st.link && key) { linkPick(key); return; }
      st.sel = key; classes();
      if (key && key.indexOf('t:') === 0) { inspector(); if (center) centerOn(st.nmap[key]); say(nodeLabel(st.nmap[key])); } else closeInsp();
      if (!key) say('Selection cleared');
    }
    function startLink(t, dir) { st.link = { base: t, dir: dir, valid: function (x) { return x.id !== t.id && linkOk(dir === 'waits' ? x.id : t.id, dir === 'waits' ? t.id : x.id) === ''; } }; banner(dir === 'waits' ? 'Click the task “' + t.title.slice(0, 30) + '” waits on' : 'Click the task “' + t.title.slice(0, 30) + '” blocks'); classes(); }
    function startToolLink() { st.link = { base: null, dir: 'tool', valid: function (x) { return true; } }; banner('Click the task that must be done first, then the task that waits on it'); classes(); }
    function banner(msg) { el.banner.innerHTML = '<span>' + esc(msg) + '</span><button type="button" class="tm-bx" id="tm-bx">Cancel</button>'; el.banner.hidden = false; el.vp.classList.add('is-link'); }
    function endLink() { st.link = null; el.banner.hidden = true; el.vp.classList.remove('is-link'); if (st.tool === 'link') setTool('select'); classes(); }
    function linkOk(from, to) {
      if (from === to) return 'A task cannot depend on itself.';
      if (validLinks().some(function (l) { return (l.from === from && l.to === to) || (l.from === to && l.to === from); })) return 'These two tasks are already linked.';
      if (reach(to, 1)[from]) return 'That would create a loop: the other task already depends on this one.';
      return '';
    }
    function linkPick(key) {
      if (key.indexOf('t:') !== 0) return; var t = taskById(key.slice(2)), L = st.link; if (!t) return;
      if (L.dir === 'tool' && !L.base) { L.base = t; banner('“' + t.title.slice(0, 30) + '” must be done first. Now click the task that waits on it'); st.sel = key; classes(); return; }
      var from, to; if (L.dir === 'tool') { from = L.base.id; to = t.id; } else if (L.dir === 'waits') { from = t.id; to = L.base.id; } else { from = L.base.id; to = t.id; }
      var msg = linkOk(from, to); if (msg) { PT.toast(msg); if (L.dir === 'tool') { L.base = null; banner('Click the task that must be done first, then the task that waits on it'); } return; }
      snap(); map.links.push({ id: uid(), from: from, to: to }); var a = taskById(from), b = taskById(to); log('linked “' + a.title + '” before “' + b.title + '”'); endLink(); PT.toast('“' + b.title.slice(0, 28) + '” now waits on “' + a.title.slice(0, 28) + '”.'); drawAll(); if (!el.insp.hidden) inspector(); saveSoon();
    }

    /* ---- tools + creation ---- */
    function setTool(t) { st.tool = t; $$('#tm-tools [data-tool]').forEach(function (b) { b.setAttribute('aria-pressed', b.dataset.tool === t); }); el.vp.classList.toggle('is-hand', t === 'hand'); if (t === 'link') startToolLink(); else if (st.link) { st.link = null; el.banner.hidden = true; el.vp.classList.remove('is-link'); classes(); } }
    function newTaskModal() {
      var gl = Object.keys(GC), cur = groups().map(function (g) { return g.label; }); cur.forEach(function (l) { if (gl.indexOf(l) < 0) gl.push(l); });
      var m = PT.modalShell('m-tmtask', 'New task', 'It is added to ' + esc(proj.name) + ' and appears on the Board too.', '<form novalidate><div class="fld"><label for="nt-t">Title</label><input id="nt-t" maxlength="120" autocomplete="off" placeholder="e.g. Prepare the demo script"><span class="msg-e" role="alert"></span></div><div class="two"><div class="fld"><label for="nt-g">Group</label><select id="nt-g">' + gl.map(function (l) { return '<option>' + esc(l) + '</option>'; }).join('') + '</select></div><div class="fld"><label for="nt-a">Assignee</label><select id="nt-a">' + memberIds.map(function (id) { return '<option value="' + id + '"' + (id === PT.me() ? ' selected' : '') + '>' + esc(nm(id)) + '</option>'; }).join('') + '</select></div></div><div class="fld"><label for="nt-p">Priority</label><select id="nt-p"><option>High</option><option selected>Medium</option><option>Low</option></select></div><div class="foot"><button type="button" class="btn btn--line" data-act="close">Cancel</button><button type="submit" class="btn btn--dark">Create task</button></div></form>');
      m.addEventListener('click', function (e) { if (e.target.closest('[data-act="close"]')) PT.closeOverlay(); });
      var ti = $('#nt-t', m); ti.addEventListener('input', function () { ti.closest('.fld').classList.remove('err'); });
      $('form', m).addEventListener('submit', function (e) {
        e.preventDefault(); var v = ti.value.replace(/\s+/g, ' ').trim(); if (!v) { ti.closest('.fld').classList.add('err'); $('.msg-e', m).textContent = 'Give the task a title so your team knows what to do.'; ti.focus(); return; }
        var t = { id: 'n' + Date.now(), p: pid, title: v, status: 'todo', priority: $('#nt-p', m).value, label: $('#nt-g', m).value, who: $('#nt-a', m).value, due: 7, upd: 0, comments: 0, files: 0 };
        PT.tasks().push(t); PT.saveTasks(); log('created “' + v + '”'); PT.closeOverlay(); drawAll(); saveSoon(); select('t:' + t.id, true); PT.renderSidebar(); PT.toast('Task created.');
      });
      PT.openOverlay(m, '#nt-t');
    }
    function addNote(at) {
      snap(); var c = at || toWorld(vpRect().left + vpRect().width / 2 - 80 + (map.notes.length % 5) * 24, vpRect().top + vpRect().height / 2 - 60 + (map.notes.length % 5) * 24), n = { id: uid(), x: c[0] - NW / 2, y: c[1] - NH / 2, text: '', c: NOTE_C[map.notes.length % NOTE_C.length] };
      map.notes.push(n); drawAll(); saveSoon(); select('n:' + n.id); editNote(n.id);
    }
    function editNote(id) {
      var d = el.nodes.querySelector('[data-note="' + id + '"]'), n = map.notes.filter(function (x) { return x.id === id; })[0]; if (!d || !n) return; st.editing = id;
      d.contentEditable = 'plaintext-only'; if (d.contentEditable !== 'plaintext-only') d.contentEditable = 'true'; d.classList.add('is-edit'); d.focus(); var r = document.createRange(); r.selectNodeContents(d); var s = getSelection(); s.removeAllRanges(); s.addRange(r);
      var done = function (c) { if (st.editing !== id) return; st.editing = null; d.onblur = null; var v = c ? d.textContent.slice(0, 400) : n.text; if (v !== n.text) { snap(); n.text = v; saveSoon(); } d.contentEditable = 'false'; d.classList.remove('is-edit'); d.textContent = n.text; if (!n.text.trim()) { map.notes = map.notes.filter(function (x) { return x !== n; }); st.sel = null; drawAll(); } el.vp.focus({ preventScroll: true }); };
      d.onkeydown = function (e) { e.stopPropagation(); if (e.key === 'Escape') { e.preventDefault(); done(true); } else if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) { e.preventDefault(); done(true); } };
      d.onblur = function () { done(true); }; d.onpaste = function (e) { e.preventDefault(); document.execCommand('insertText', false, (e.clipboardData || window.clipboardData).getData('text')); };
    }

    /* ---- pointer ---- */
    function keyFrom(e) { var n = e.target.closest && e.target.closest('.tm-n'); return n ? n.dataset.key : null; }
    el.vp.addEventListener('mousedown', function (e) { if (e.target.closest('.is-edit,.tm-banner')) return; e.preventDefault(); var a = document.activeElement; if (a && a !== document.body && a !== el.vp && a.blur && !st.editing) a.blur(); });
    el.vp.addEventListener('pointerdown', function (e) {
      if (e.button > 0 && e.pointerType === 'mouse' && e.button !== 1) return; if (e.target.closest('.tm-banner,.tm-tools,.tm-br')) return;
      if (st.editing && e.target.closest('.is-edit')) return; if (st.editing) { var ed = el.nodes.querySelector('.is-edit'); if (ed) ed.blur(); }
      st.pointers[e.pointerId] = { x: e.clientX, y: e.clientY }; el.vp.setPointerCapture(e.pointerId);
      var ids = Object.keys(st.pointers); if (ids.length === 2) { var a = st.pointers[ids[0]], b = st.pointers[ids[1]]; st.drag = { k: 'pinch', d: Math.hypot(a.x - b.x, a.y - b.y), z: view.z, mx: (a.x + b.x) / 2, my: (a.y + b.y) / 2, vx: view.x, vy: view.y }; return; } if (ids.length > 2) return;
      var key = keyFrom(e), act = e.target.closest('[data-a]'); var now = Date.now(), dbl = now - (st.lastTap || 0) < 320; st.lastTap = now;
      if (act && key) { var nn = st.nmap[key]; if (act.dataset.a === 'del') { snap(); map.notes = map.notes.filter(function (x) { return x.id !== nn.note.id; }); st.sel = null; drawAll(); saveSoon(); } else { snap(); nn.note.c = NOTE_C[(NOTE_C.indexOf(nn.note.c) + 1) % NOTE_C.length]; drawAll(); saveSoon(); } st.drag = null; return; }
      if (e.button === 1 || st.tool === 'hand' || st.space || !key) { st.drag = { k: 'pan', sx: e.clientX, sy: e.clientY, vx: view.x, vy: view.y, moved: false, empty: !key }; el.vp.classList.add('is-pan'); return; }
      if (st.link) { st.drag = { k: 'tap', key: key }; return; }
      if (dbl && key.indexOf('n:') === 0) { select(key); editNote(key.slice(2)); st.drag = null; return; }
      st.drag = { k: 'node', key: key, sx: e.clientX, sy: e.clientY, did: false, last: toWorld(e.clientX, e.clientY), orig: toWorld(e.clientX, e.clientY) };
    });
    el.vp.addEventListener('pointermove', function (e) {
      if (!st.pointers[e.pointerId]) return; st.pointers[e.pointerId] = { x: e.clientX, y: e.clientY }; var d = st.drag; if (!d) return;
      if (d.k === 'pinch') { var ids = Object.keys(st.pointers); if (ids.length < 2) return; var a = st.pointers[ids[0]], b = st.pointers[ids[1]], nz = Math.max(0.1, Math.min(2.5, d.z * Math.hypot(a.x - b.x, a.y - b.y) / d.d)), r = vpRect(), cx = (a.x + b.x) / 2 - r.left, cy = (a.y + b.y) / 2 - r.top, ox = d.mx - r.left, oy = d.my - r.top; view.x = cx - (ox - d.vx) * nz / d.z; view.y = cy - (oy - d.vy) * nz / d.z; view.z = nz; view.set = true; applyView(); return; }
      if (d.k === 'pan') { if (Math.hypot(e.clientX - d.sx, e.clientY - d.sy) > 3) d.moved = true; view.x = d.vx + e.clientX - d.sx; view.y = d.vy + e.clientY - d.sy; view.set = true; applyView(); return; }
      if (d.k === 'node') {
        if (!d.did) { if (Math.hypot(e.clientX - d.sx, e.clientY - d.sy) < 5) return; d.did = true; snap(); var n0 = st.nmap[d.key], keys = [d.key]; if (n0.t === 'group') st.nodes.forEach(function (n) { if (n.t === 'task' && n.task.label === n0.g.label) keys.push(n.key); }); else if (n0.t === 'root') st.nodes.forEach(function (n) { if (n.t !== 'note' && keys.indexOf(n.key) < 0) keys.push(n.key); }); d.keys = keys; el.vp.classList.add('is-drag'); }
        var w = toWorld(e.clientX, e.clientY), dx = w[0] - d.last[0], dy = w[1] - d.last[1]; d.last = w;
        d.keys.forEach(function (k) { var n = st.nmap[k]; if (!n) return; n.x += dx; n.y += dy; if (k.indexOf('n:') === 0) { n.note.x = n.x; n.note.y = n.y; } else map.pos[k] = { x: n.x, y: n.y }; moveNodeEl(k); }); drawEdges(); miniSoon();
      }
    });
    function endPtr(e) {
      if (!st.pointers[e.pointerId]) return; var d = st.drag; delete st.pointers[e.pointerId]; try { el.vp.releasePointerCapture(e.pointerId); } catch (x) { } if (d && d.k === 'pinch') { if (Object.keys(st.pointers).length < 2) { st.drag = null; saveSoon(); } return; }
      st.drag = null; el.vp.classList.remove('is-pan', 'is-drag'); if (!d) return;
      if (d.k === 'pan') { if (d.empty && !d.moved && st.tool !== 'hand') { if (st.link) { /* keep linking */ } else select(null); } else saveSoon(); }
      else if (d.k === 'tap') select(d.key);
      else if (d.k === 'node') { if (d.did) { saveSoon(); } else select(d.key); }
    }
    el.vp.addEventListener('pointerup', endPtr); el.vp.addEventListener('pointercancel', endPtr);
    el.vp.addEventListener('wheel', function (e) { e.preventDefault(); var f = e.deltaMode === 1 ? 16 : 1; if (e.ctrlKey || e.metaKey) { var r = vpRect(); zoomAt(view.z * Math.exp(-e.deltaY * f * 0.01), e.clientX - r.left, e.clientY - r.top); } else { view.x -= e.deltaX * f; view.y -= e.deltaY * f; view.set = true; applyView(); saveSoon(); } }, { passive: false });
    el.vp.addEventListener('contextmenu', function (e) { e.preventDefault(); });
    el.vp.addEventListener('keydown', function (e) { if (e.key === 'Enter' && e.target.classList && e.target.classList.contains('tm-n')) { e.preventDefault(); select(e.target.dataset.key); } });

    /* ---- keyboard ---- */
    var onKey = function (e) {
      if (st.destroyed) return; if (document.querySelector('.modal.is-open')) return; var tg = e.target; if (tg && (tg.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(tg.tagName))) return;
      var k = e.key, c = e.ctrlKey || e.metaKey, lk = k.toLowerCase();
      if (k === ' ' && !c) { st.space = true; if (tg === el.vp || tg === document.body) e.preventDefault(); return; }
      if (c && lk === 'z') { e.preventDefault(); e.shiftKey ? redo() : undo(); return; } if (c && lk === 'y') { e.preventDefault(); redo(); return; }
      if (k === 'Escape') { if (st.link) endLink(); else if (st.tool !== 'select') setTool('select'); else select(null); PT.closePop(); return; }
      if ((k === 'Delete' || k === 'Backspace') && st.sel && st.sel.indexOf('n:') === 0) { e.preventDefault(); snap(); map.notes = map.notes.filter(function (n) { return 'n:' + n.id !== st.sel; }); st.sel = null; drawAll(); saveSoon(); return; }
      if (k.indexOf('Arrow') === 0 && !st.sel) { e.preventDefault(); var s = e.shiftKey ? 200 : 60; view.x += k === 'ArrowLeft' ? s : k === 'ArrowRight' ? -s : 0; view.y += k === 'ArrowUp' ? s : k === 'ArrowDown' ? -s : 0; applyView(); saveSoon(); return; }
      if (k === 'Tab' && !c) { var ts = st.nodes.filter(function (n) { return n.t === 'task' && matches(n.task); }); if (!ts.length) return; var cur = ts.map(function (n) { return n.key; }).indexOf(st.sel), nx = ts[(cur + (e.shiftKey ? -1 : 1) + ts.length) % ts.length]; if (tg === el.vp || tg === document.body || (tg.classList && tg.classList.contains('tm-n'))) { e.preventDefault(); select(nx.key, true); var d = el.nodes.querySelector('[data-key="' + nx.key + '"]'); if (d) d.focus({ preventScroll: true }); } return; }
      if (k === '?' ) { helpModal(); return; } if (k === '0' && !c) { fit(); return; } if (k === '+' || k === '=') { zoomC(1.2); return; } if (k === '-') { zoomC(1 / 1.2); return; }
      if (c) return; if (lk === 'v') setTool('select'); else if (lk === 'h') setTool('hand'); else if (lk === 'l') setTool(st.tool === 'link' ? 'select' : 'link'); else if (lk === 'n') { e.preventDefault(); newTaskModal(); } else if (lk === 's') { e.preventDefault(); addNote(); } else if (lk === 'c') toggleCrit();
    };
    document.addEventListener('keydown', onKey); document.addEventListener('keyup', function (e) { if (e.key === ' ') st.space = false; });
    function helpModal() {
      var H = [['V / H', 'Select / pan'], ['L', 'Link tasks (first click = done first)'], ['N', 'New task'], ['S', 'Sticky note'], ['C', 'Show or hide the critical path'], ['Tab', 'Next task'], ['Enter', 'Open the selected task'], ['Arrows', 'Pan the map'], ['0', 'Fit everything'], ['+ / -', 'Zoom'], ['Ctrl + Z / Y', 'Undo / redo layout, links and notes'], ['Esc', 'Cancel, deselect']];
      var m = PT.modalShell('m-tmhelp', 'Keyboard shortcuts', 'The whole map works without a mouse.', '<dl class="wb-keys">' + H.map(function (h) { return '<div><dt>' + h[1] + '</dt><dd><kbd>' + esc(h[0]) + '</kbd></dd></div>'; }).join('') + '</dl><div class="foot"><button type="button" class="btn btn--dark" data-act="close">Close</button></div>');
      m.addEventListener('click', function (e) { if (e.target.closest('[data-act="close"]')) PT.closeOverlay(); }); PT.openOverlay(m, '[data-act="close"]');
    }
    function toggleCrit() { if (!map.crit && !critical().length) { PT.toast('Add dependencies between open tasks to see the critical path.'); return; } map.crit = !map.crit; classes(); $('#tm-crit').setAttribute('aria-pressed', map.crit); if (map.crit) { var cp = critical(); PT.toast('Critical path: ' + cp.length + ' tasks in a row. Delays here delay the project.'); } saveSoon(); }

    /* ---- activity tab ---- */
    function activity() {
      var h = map.activity.length ? '<ol class="tm-al">' + map.activity.map(function (a) { return '<li>' + PT.avatar(a.by, 32) + '<div><p><b>' + esc(nm(a.by)) + '</b> ' + esc(a.text) + '</p><small>' + esc(ago(a.ts)) + '</small></div></li>'; }).join('') + '</ol>' : '<div class="tm-empty"><h2>No activity yet</h2><p>Changes made on the map, like moving a task to a new status or linking two tasks, show up here.</p><button type="button" class="btn btn--dark" data-tab="map">Back to the map</button></div>';
      el.act.innerHTML = '<div class="tm-ai"><h2>Activity</h2><p>Recent changes made from this map.</p>' + h + '</div>';
    }
    function ago(ts) { var m = Math.round((Date.now() - ts) / 60000); if (m < 1) return 'just now'; if (m < 60) return m + ' min ago'; var h = Math.round(m / 60); if (h < 24) return h + ' h ago'; var d = Math.round(h / 24); return d === 1 ? 'yesterday' : d + ' days ago'; }
    function setTab(t) {
      st.tab = t; $$('[data-tab]', page).forEach(function (b) { if (b.getAttribute('role') === 'tab') b.setAttribute('aria-selected', b.dataset.tab === t); }); var onMap = t === 'map';
      el.act.hidden = onMap; $('.tm-body > .tm-vp', page).hidden = !onMap; if (onMap) { el.insp.hidden = !st.sel || st.sel.indexOf('t:') !== 0; el.tm.classList.toggle('has-insp', !el.insp.hidden); } else { el.insp.hidden = true; el.tm.classList.remove('has-insp'); activity(); }
      el.tm.classList.toggle('is-activity', !onMap);
    }

    /* ---- header wiring ---- */
    page.addEventListener('click', function (e) {
      var tb = e.target.closest('[data-tab]'); if (tb) { setTab(tb.dataset.tab); return; }
      var w = e.target.closest('[data-who]'); if (w) { st.who = w.dataset.who; chips(); classes(); return; }
      var ly = e.target.closest('[data-layout]'); if (ly && ly.dataset.layout !== map.layout) { snap(); map.layout = ly.dataset.layout; map.pos = {}; drawAll(); fit(); saveSoon(); return; }
      if (e.target.closest('#tm-bx')) { endLink(); return; }
      var t = e.target.closest('[data-tool]'); if (t) { setTool(st.tool === t.dataset.tool && t.dataset.tool !== 'select' ? 'select' : t.dataset.tool); return; }
    });
    el.st.addEventListener('change', function () { st.st = el.st.value; classes(); });
    $('#tm-tidy').addEventListener('click', function () { snap(); map.pos = {}; drawAll(); fit(); saveSoon(); PT.toast('Map tidied up.'); });
    $('#tm-add').addEventListener('click', newTaskModal); $('#tm-note').addEventListener('click', function () { addNote(); }); $('#tm-crit').addEventListener('click', toggleCrit);
    $('#tm-undo').addEventListener('click', undo); $('#tm-redo').addEventListener('click', redo);
    $('#tm-zi').addEventListener('click', function () { zoomC(1.25); }); $('#tm-zo').addEventListener('click', function () { zoomC(0.8); }); $('#tm-fit').addEventListener('click', function () { fit(); }); el.zv.addEventListener('click', function () { var r = vpRect(); zoomAt(1, r.width / 2, r.height / 2); });
    $('#tm-proj').addEventListener('click', function () { var b = this, pop = PT.openPop(b, PT.DATA.projects.map(function (p) { return '<button type="button" role="menuitemradio" aria-checked="' + (p.id === pid) + '" data-p="' + p.id + '"><i class="wb-dot" style="background:' + p.color + '"></i>' + esc(p.name) + '</button>'; }).join('')); pop.addEventListener('click', function (ev) { var x = ev.target.closest('[data-p]'); if (x) { flush(); location.href = 'taskmap.html?p=' + x.dataset.p; } }); });
    $('#tm-fs').addEventListener('click', function () { var on = el.tm.classList.toggle('tm--full'); this.setAttribute('aria-pressed', on); this.setAttribute('aria-label', on ? 'Exit full screen' : 'Full screen'); try { if (on && document.documentElement.requestFullscreen) document.documentElement.requestFullscreen().catch(function () { }); else if (!on && document.fullscreenElement) document.exitFullscreen(); } catch (x) { } setTimeout(applyView, 60); });
    document.addEventListener('fullscreenchange', function () { if (!document.fullscreenElement && el.tm.classList.contains('tm--full')) { el.tm.classList.remove('tm--full'); $('#tm-fs').setAttribute('aria-pressed', 'false'); applyView(); } });
    $('#tm-more').addEventListener('click', function () {
      var pop = PT.openPop(this, '<button type="button" role="menuitem" data-m="mini">Show minimap <span>' + (map.mini ? 'On' : 'Off') + '</span></button><button type="button" role="menuitem" data-m="help">Keyboard shortcuts <kbd>?</kbd></button><button type="button" role="menuitem" data-m="export">Export map as JSON</button><button type="button" role="menuitem" data-m="reset">Reset layout</button>', { align: 'right' });
      pop.addEventListener('click', function (ev) { var b = ev.target.closest('[data-m]'); if (!b) return; PT.closePop(); var k = b.dataset.m; if (k === 'mini') { map.mini = !map.mini; el.mini.style.display = map.mini ? '' : 'none'; saveSoon(); } else if (k === 'help') helpModal(); else if (k === 'reset') { snap(); map.pos = {}; drawAll(); fit(); saveSoon(); } else if (k === 'export') { var blob = new Blob([JSON.stringify({ project: proj.name, tasks: projTasks(), links: validLinks(), notes: map.notes, layout: map.layout }, null, 2)], { type: 'application/json' }), a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = 'task-map-' + proj.name.toLowerCase().replace(/[^a-z0-9]+/g, '-') + '.json'; document.body.appendChild(a); a.click(); a.remove(); setTimeout(function () { URL.revokeObjectURL(a.href); }, 500); PT.toast('Map exported.'); } });
    });
    $('#tm-share').addEventListener('click', function () {
      var url = location.origin + location.pathname.replace(/[^/]*$/, '') + 'taskmap.html?p=' + pid;
      var m = PT.modalShell('m-tmshare', 'Share the task map', 'Everyone in ' + esc(proj.name) + ' can open it. Choose what each person can do.', '<div class="wb-mem">' + memberIds.map(function (id) { var mm = PT.M(id); if (!mm) return ''; var own = id === PT.me(); return '<div>' + PT.avatar(id, 30) + '<span><b>' + esc(mm.name) + (own ? ' (you)' : '') + '</b><small>' + esc(mm.role) + '</small></span>' + (own ? '<em>Owner</em>' : '<select data-share="' + id + '" aria-label="Access for ' + esc(mm.name) + '"><option value="edit"' + (map.share[id] !== 'view' ? ' selected' : '') + '>Can edit</option><option value="view"' + (map.share[id] === 'view' ? ' selected' : '') + '>Can view</option></select>') + '</div>'; }).join('') + '</div><div class="fld"><label for="ts-l">Link</label><div class="wb-copy"><input id="ts-l" readonly value="' + esc(url) + '"><button type="button" class="btn btn--dark" data-c="1">Copy link</button></div></div><p class="wb-note">Today the map is saved in this browser only. Live sharing arrives with the backend.</p><div class="foot"><button type="button" class="btn btn--line" data-act="close">Done</button></div>');
      m.addEventListener('change', function (e) { var s = e.target.closest('[data-share]'); if (s) { map.share[s.dataset.share] = s.value; log('set ' + nm(s.dataset.share) + ' to “' + (s.value === 'view' ? 'can view' : 'can edit') + '”'); flush(); PT.toast(nm(s.dataset.share) + ': ' + (s.value === 'view' ? 'can view' : 'can edit') + '.'); } });
      m.addEventListener('click', function (e) { if (e.target.closest('[data-act="close"]')) PT.closeOverlay(); if (e.target.closest('[data-c]')) { var i = $('#ts-l', m); i.select(); (navigator.clipboard ? navigator.clipboard.writeText(i.value) : Promise.reject()).then(function () { PT.toast('Link copied.'); }, function () { try { document.execCommand('copy'); PT.toast('Link copied.'); } catch (x) { PT.toast('Select the link and press Ctrl+C.'); } }); } });
      PT.openOverlay(m, '[data-c]');
    });
    window.addEventListener('resize', function () { if (!st.destroyed) applyView(); });
    window.addEventListener('pagehide', function () { if (!st.saved) flush(); });
    window.addEventListener('storage', function (e) { if (e.key === 'protask.tasks.v2') { try { var t = JSON.parse(e.newValue); if (Array.isArray(t)) { var T = PT.tasks(); T.length = 0; t.forEach(function (x) { T.push(x); }); drawAll(); var lp = document.getElementById('tm-livep'); if (lp) { lp.classList.add('is-pulse'); lp.textContent = 'Updated just now'; setTimeout(function () { lp.classList.remove('is-pulse'); lp.textContent = 'Live'; }, 2500); } say('Tasks updated'); } } catch (x) { } } });

    /* ---- boot ---- */
    if (!map.mini) el.mini.style.display = 'none';
    $('#tm-st').value = 'all'; drawAll(); syncHist(); setSaved(true);
    requestAnimationFrame(function () { if (!view.set) fit(); else applyView(); });
  };
})();
