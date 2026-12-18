/* ProTask Task maps, part 2: custom flow maps, templates, approvals, decisions, workload and live sync.
   Storage: protask.flows.v1 -> { maps: [ { id,title,p,nodes[],edges[],view,share,activity,... } ] }
   Real tasks stay in protask.tasks.v2 (same store as the Board). A map step can be linked to a real task. */
(function () {
  'use strict';
  var TM = window.PTTM; if (!TM) return;
  var SV = TM.SV, I = TM.I, KEY = 'protask.flows.v1', TKEY = 'protask.tasks.v2', store = null;
  var W = 264, LH = 112, GY = 80, GX = 56;
  var K = { start: { n: 'Trigger', c: '#1fa36a' }, task: { n: 'Task', c: '#3b5bdb' }, decision: { n: 'Decision', c: '#8a5cf6' }, approval: { n: 'Request approval', c: '#b87a00' }, milestone: { n: 'Milestone', c: '#0B2545' }, note: { n: 'Note', c: '#e0a000' } };
  var ORDER = ['todo', 'progress', 'review', 'done'], PRIO = ['Low', 'Medium', 'High'], NOTE_C = ['#ffe27a', '#cfe3ff', '#f6b9d1', '#c4efd6', '#dccffa'];
  var F = {
    bolt: '<path d="M13 3L5 13h6l-1 8 8-10h-6z"/>', check: '<rect x="4" y="4" width="16" height="16" rx="4"/><path d="M8.5 12.5l2.5 2.5 4.5-5"/>', branch: '<path d="M12 3v6M12 9l-6 6v4M12 9l6 6v4"/>',
    shield: '<path d="M12 3l7 3v5c0 5-3 8-7 10-4-2-7-5-7-10V6z"/><path d="M9 12l2 2 4-4"/>', tpl: '<rect x="4" y="4" width="7" height="7" rx="2"/><rect x="13" y="4" width="7" height="7" rx="2"/><rect x="4" y="13" width="7" height="7" rx="2"/><rect x="13" y="13" width="7" height="7" rx="2"/>',
    copy: '<rect x="8" y="8" width="12" height="12" rx="2"/><path d="M16 8V6a2 2 0 0 0-2-2H6a2 2 0 0 0-2 2v8a2 2 0 0 0 2 2h2"/>', users: '<circle cx="9" cy="8" r="3.2"/><path d="M3 20a6 6 0 0 1 12 0"/><path d="M16 5.5a3 3 0 0 1 0 5M18 20a6 6 0 0 0-3-5"/>',
    tidy: '<rect x="9" y="3" width="6" height="5" rx="1.5"/><rect x="3" y="16" width="6" height="5" rx="1.5"/><rect x="15" y="16" width="6" height="5" rx="1.5"/><path d="M12 8v4M6 16v-4h12v4"/>', star: '<path d="M12 3l2.8 5.7 6.2.9-4.5 4.4 1 6.2L12 17.2 6.5 20.2l1-6.2L3 9.6l6.2-.9z"/>',
    load: '<path d="M5 20V10M12 20V4M19 20v-7"/>'
  };
  var $ = function (s, r) { return (r || document).querySelector(s); }, $$ = function (s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); };
  var num = function (v, d, lo, hi) { v = +v; if (!isFinite(v)) return d; return Math.max(lo == null ? -1e5 : lo, Math.min(hi == null ? 1e5 : hi, v)); };
  var str = function (v, n) { return typeof v === 'string' ? v.slice(0, n) : ''; };
  var uid = function () { return 'f' + Math.random().toString(36).slice(2, 8) + Date.now().toString(36).slice(-3); };
  var PT = function () { return window.PT; };

  /* ---------------- templates ---------------- */
  var T = [
    { id: 'sprint', name: 'Sprint plan', icon: 'load', desc: 'Kickoff, build, review and demo, with a design approval gate.',
      n: [['a', 'start', 'Sprint kickoff'], ['b', 'task', 'Groom the backlog'], ['c', 'approval', 'Approve sprint scope'], ['d', 'task', 'Build the sprint features'], ['e', 'task', 'QA and bug fixing'], ['f', 'milestone', 'Sprint demo']],
      e: [['a', 'b'], ['b', 'c'], ['c', 'd'], ['d', 'e'], ['e', 'f']] },
    { id: 'launch', name: 'Product launch', icon: 'bolt', desc: 'Parallel workstreams that meet at a go / no-go approval.',
      n: [['a', 'start', 'Launch approved'], ['b', 'task', 'Build the landing page'], ['c', 'task', 'Write the press kit'], ['d', 'task', 'Prepare support docs'], ['e', 'milestone', 'Ready to launch'], ['f', 'approval', 'Go / no-go decision'], ['g', 'task', 'Announce the launch']],
      e: [['a', 'b'], ['a', 'c'], ['a', 'd'], ['b', 'e'], ['c', 'e'], ['d', 'e'], ['e', 'f'], ['f', 'g']] },
    { id: 'client', name: 'Client onboarding', icon: 'users', desc: 'Route a new client by size, then approve and kick off.',
      n: [['a', 'start', 'Contract signed'], ['b', 'decision', 'Client size', ['Enterprise', 'Mid-market', 'Startup']], ['c', 'task', 'Assign a dedicated manager'], ['d', 'task', 'Send the onboarding guide'], ['e', 'task', 'Invite to the self-serve workspace'], ['f', 'approval', 'Review the onboarding plan'], ['g', 'task', 'Kickoff call']],
      e: [['a', 'b'], ['b', 'c', 'A · Enterprise'], ['b', 'd', 'B · Mid-market'], ['b', 'e', 'C · Startup'], ['c', 'f'], ['d', 'f'], ['e', 'f'], ['f', 'g']] },
    { id: 'bug', name: 'Bug triage', icon: 'branch', desc: 'Route a bug by severity and verify the fix before release.',
      n: [['a', 'start', 'Bug reported'], ['b', 'decision', 'Severity', ['Critical', 'Major', 'Minor']], ['c', 'task', 'Ship a hotfix'], ['d', 'task', 'Schedule the fix'], ['e', 'task', 'Add to the backlog'], ['f', 'approval', 'Review the fix'], ['g', 'milestone', 'Released']],
      e: [['a', 'b'], ['b', 'c', 'A · Critical'], ['b', 'd', 'B · Major'], ['b', 'e', 'C · Minor'], ['c', 'f'], ['d', 'f'], ['f', 'g']] },
    { id: 'hire', name: 'Hiring pipeline', icon: 'users', desc: 'From open role to first day, with an offer approval.',
      n: [['a', 'start', 'Role opened'], ['b', 'task', 'Screen the applications'], ['c', 'task', 'Run the interviews'], ['d', 'decision', 'Good fit?', ['Yes', 'No']], ['e', 'approval', 'Approve the offer'], ['f', 'task', 'Prepare the onboarding'], ['g', 'task', 'Send a polite decline']],
      e: [['a', 'b'], ['b', 'c'], ['c', 'd'], ['d', 'e', 'A · Yes'], ['d', 'g', 'B · No'], ['e', 'f']] },
    { id: 'approval', name: 'Approval workflow', icon: 'shield', desc: 'A request that needs two sign-offs before it is executed.',
      n: [['a', 'start', 'Request submitted'], ['b', 'task', 'Prepare the document'], ['c', 'approval', 'Manager approval'], ['d', 'approval', 'Finance approval'], ['e', 'task', 'Execute the request'], ['f', 'milestone', 'Done and archived']],
      e: [['a', 'b'], ['b', 'c'], ['c', 'd'], ['d', 'e'], ['e', 'f']] }
  ];

  /* ---------------- storage ---------------- */
  function cleanMap(m) {
    if (!m || typeof m !== 'object') return null;
    var o = { id: str(m.id, 24) || uid(), title: str(m.title, 80) || 'Untitled map', p: str(m.p, 24), tpl: str(m.tpl, 24), created: num(m.created, Date.now(), 0, 1e14), updated: num(m.updated, Date.now(), 0, 1e14), star: !!m.star, nodes: [], edges: [], view: { x: 0, y: 0, z: 1, set: false }, share: {}, activity: [], crit: false, mini: m.mini !== false };
    var ids = {};
    (Array.isArray(m.nodes) ? m.nodes.slice(0, 200) : []).forEach(function (n) {
      if (!n || !K[n.k] || !n.id) return; var id = str(n.id, 24); if (ids[id]) return; ids[id] = 1;
      var c = { id: id, k: n.k, x: num(n.x, 0), y: num(n.y, 0), title: str(n.title, 120), taskId: str(n.taskId, 40), who: str(n.who, 24), due: n.due == null ? null : Math.round(num(n.due, 7, -365, 365)), status: ORDER.indexOf(n.status) > -1 ? n.status : 'todo', priority: PRIO.indexOf(n.priority) > -1 ? n.priority : 'Medium', notes: str(n.notes, 600), state: ['pending', 'approved', 'changes'].indexOf(n.state) > -1 ? n.state : 'pending', text: str(n.text, 400), c: NOTE_C.indexOf(n.c) > -1 ? n.c : NOTE_C[0], opts: [] };
      if (Array.isArray(n.opts)) c.opts = n.opts.slice(0, 6).map(function (x) { return str(x, 24); }).filter(Boolean);
      o.nodes.push(c);
    });
    (Array.isArray(m.edges) ? m.edges.slice(0, 400) : []).forEach(function (e) { if (e && ids[e.from] && ids[e.to] && e.from !== e.to) o.edges.push({ id: str(e.id, 24) || uid(), from: e.from, to: e.to, label: str(e.label, 28) }); });
    var v = m.view || {}; o.view = { x: num(v.x, 0), y: num(v.y, 0), z: num(v.z, 1, 0.1, 2.5), set: !!v.set };
    if (m.share && typeof m.share === 'object') Object.keys(m.share).slice(0, 40).forEach(function (k) { o.share[str(k, 24)] = m.share[k] === 'view' ? 'view' : 'edit'; });
    o.activity = (Array.isArray(m.activity) ? m.activity.slice(0, 100) : []).map(function (a) { return a && typeof a === 'object' ? { ts: num(a.ts, Date.now(), 0, 1e14), by: str(a.by, 24), text: str(a.text, 200) } : null; }).filter(Boolean);
    o.crit = !!m.crit; return o;
  }
  function load(force) {
    if (store && !force) return store; store = { maps: [] };
    try { var s = JSON.parse(localStorage.getItem(KEY)); if (s && Array.isArray(s.maps)) store.maps = s.maps.slice(0, 60).map(cleanMap).filter(Boolean); } catch (e) { }
    return store;
  }
  function persist() { try { localStorage.setItem(KEY, JSON.stringify(store)); return true; } catch (e) { return false; } }
  function getMap(id) { var a = load().maps; for (var i = 0; i < a.length; i++) if (a[i].id === id) return a[i]; return null; }

  function layout(map) {
    var ns = map.nodes.filter(function (n) { return n.k !== 'note'; }), by = {}, depth = {}; ns.forEach(function (n) { by[n.id] = n; });
    var inc = {}; map.edges.forEach(function (e) { if (by[e.from] && by[e.to]) (inc[e.to] = inc[e.to] || []).push(e.from); });
    function d(id, g) { if (depth[id] != null) return depth[id]; if (g > 60) return 0; var p = inc[id] || []; return depth[id] = p.length ? Math.max.apply(null, p.map(function (x) { return d(x, g + 1); })) + 1 : 0; }
    ns.forEach(function (n) { d(n.id, 0); });
    var rows = {}; ns.forEach(function (n) { (rows[depth[n.id]] = rows[depth[n.id]] || []).push(n); });
    var maxRow = Math.max.apply(null, Object.keys(rows).map(function (k) { return rows[k].length; }).concat([1]));
    Object.keys(rows).forEach(function (k) {
      var r = rows[k]; if (+k > 0) r.sort(function (a, b) { var pa = (inc[a.id] || []).map(function (x) { return by[x].x; }), pb = (inc[b.id] || []).map(function (x) { return by[x].x; }); var av = pa.length ? pa.reduce(function (x, y) { return x + y; }, 0) / pa.length : 0, bv = pb.length ? pb.reduce(function (x, y) { return x + y; }, 0) / pb.length : 0; return av - bv; });
      r.forEach(function (n, i) { n.x = Math.round(((i - (r.length - 1) / 2) * (W + GX)) / 8) * 8; n.y = +k * (LH + GY); });
    });
    return maxRow;
  }
  function fromTemplate(t, title, p) {
    var map = cleanMap({ id: uid(), title: title || t.name, p: p, tpl: t.id, created: Date.now(), updated: Date.now() }), idOf = {}, me = PT().me();
    t.n.forEach(function (r, i) { var id = uid() + i; idOf[r[0]] = id; var n = { id: id, k: r[1], x: 0, y: 0, title: r[2], taskId: '', who: '', due: null, status: 'todo', priority: 'Medium', notes: '', state: 'pending', text: '', c: NOTE_C[0], opts: r[3] || [] }; if (r[1] === 'task') { n.who = me; n.due = 3 + i * 2; } if (r[1] === 'approval') n.who = me; if (r[1] === 'milestone') n.due = 3 + i * 2; map.nodes.push(n); });
    t.e.forEach(function (e) { map.edges.push({ id: uid(), from: idOf[e[0]], to: idOf[e[1]], label: e[2] || '' }); });
    layout(map); return map;
  }

  /* ---------------- panel ---------------- */
  TM.panel = function () {
    var P = PT(), esc = P.esc, icon = P.icon, S = load(), cid = new URLSearchParams(location.search).get('m'), pq = new URLSearchParams(location.search).get('p');
    var mrow = function (m) { var p = P.P(m.p) || { color: '#98a2b3' }; return '<a class="pn-i' + (m.id === cid ? ' is-active' : '') + '" href="taskmap.html?m=' + m.id + '"><i class="pn-dot" style="background:' + p.color + '"></i><span class="pn-l">' + esc(m.title) + '</span></a>'; };
    var rows = S.maps.slice().sort(function (a, b) { return b.updated - a.updated; });
    return '<div class="pn-head"><h2>Task maps</h2><button class="btn btn--dark" type="button" data-act="tmnew">' + icon('plus', 16) + 'New</button></div><div class="pn-scroll"><a class="pn-i' + (!cid && !pq ? ' is-active' : '') + '" href="taskmap.html">' + '<span class="pn-ic">' + SV(I.map, 18) + '</span><span class="pn-l">All task maps</span><small>' + (S.maps.length + P.DATA.projects.length) + '</small></a>' +
      '<div class="pn-h"><span>Live project maps</span></div>' + P.DATA.projects.map(function (p) { return '<a class="pn-i' + (pq === p.id ? ' is-active' : '') + '" href="taskmap.html?p=' + p.id + '"><i class="pn-dot" style="background:' + p.color + '"></i><span class="pn-l">' + esc(p.name) + '</span></a>'; }).join('') +
      '<div class="pn-h"><span>Your maps</span></div>' + (rows.length ? rows.map(mrow).join('') : '<p class="wbp-none">No custom maps yet. Start from a template.</p>') + '</div><div class="pn-foot"><a class="prio" href="whiteboard.html">' + icon('whiteboard', 16) + 'Back to whiteboards</a></div>';
  };
  document.addEventListener('click', function (e) { if (e.target.closest('[data-act="tmnew"]')) newModal(); });

  /* ---------------- dispatch ---------------- */
  var projectRender = TM.renderProject;
  TM.render = function () { var q = new URLSearchParams(location.search); if (q.get('m')) editor(q.get('m')); else if (q.get('p')) projectRender(); else gallery(); };

  /* ---------------- gallery ---------------- */
  function thumb(m) {
    if (!m.nodes.length) return '<svg viewBox="0 0 100 60" aria-hidden="true"></svg>';
    var x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9; m.nodes.forEach(function (n) { x0 = Math.min(x0, n.x); y0 = Math.min(y0, n.y); x1 = Math.max(x1, n.x + W); y1 = Math.max(y1, n.y + 80); });
    var w = x1 - x0, h = y1 - y0, s = Math.min(92 / w, 52 / h), ox = (100 - w * s) / 2 - x0 * s, oy = (60 - h * s) / 2 - y0 * s, by = {}; m.nodes.forEach(function (n) { by[n.id] = n; });
    var o = '<svg viewBox="0 0 100 60" aria-hidden="true">'; m.edges.forEach(function (e) { var a = by[e.from], b = by[e.to]; if (a && b) o += '<path d="M' + ((a.x + W / 2) * s + ox) + ' ' + ((a.y + 80) * s + oy) + ' L' + ((b.x + W / 2) * s + ox) + ' ' + (b.y * s + oy) + '" stroke="#c3c8d6" stroke-width=".8" fill="none"/>'; });
    m.nodes.forEach(function (n) { o += '<rect x="' + (n.x * s + ox) + '" y="' + (n.y * s + oy) + '" width="' + (W * s) + '" height="' + (80 * s) + '" rx="1.4" fill="' + (n.k === 'note' ? n.c : '#fff') + '" stroke="' + K[n.k].c + '" stroke-width=".8"/>'; }); return o + '</svg>';
  }
  function ago(ts) { var m = Math.round((Date.now() - ts) / 60000); if (m < 1) return 'just now'; if (m < 60) return m + ' min ago'; var h = Math.round(m / 60); if (h < 24) return h + ' h ago'; var d = Math.round(h / 24); return d === 1 ? 'yesterday' : d + ' days ago'; }
  function gallery() {
    var P = PT(), esc = P.esc, page = P.page(), S = load(); page.className = 'page page--wbg'; document.title = 'Task maps · ProTask';
    var tasks = P.tasks();
    var live = P.DATA.projects.map(function (p) {
      var ts = tasks.filter(function (t) { return t.p === p.id; }), dn = ts.filter(function (t) { return t.status === 'done'; }).length, pc = ts.length ? Math.round(dn / ts.length * 100) : 0;
      return '<a class="tmg-c tmg-live" href="taskmap.html?p=' + p.id + '"><span class="tmg-top"><i style="background:' + p.color + '"></i><b>' + esc(p.name) + '</b><span class="tm-live is-on">Live</span></span><span class="tmg-m">' + ts.length + ' tasks · ' + pc + '% done</span><span class="tmg-bar"><u style="width:' + pc + '%"></u></span><span class="stack">' + (p.members || []).slice(0, 5).map(function (id) { return P.avatar(id, 26); }).join('') + '</span></a>';
    }).join('');
    var mine = S.maps.slice().sort(function (a, b) { return b.updated - a.updated; }).map(function (m) {
      var p = P.P(m.p) || { name: 'No project', color: '#98a2b3' };
      return '<div class="tmg-c tmg-map"><a class="tmg-th" href="taskmap.html?m=' + m.id + '" aria-label="Open ' + esc(m.title) + '">' + thumb(m) + '</a><div class="tmg-in"><a class="tmg-t" href="taskmap.html?m=' + m.id + '">' + esc(m.title) + '</a><span class="tmg-m"><i style="background:' + p.color + '"></i>' + esc(p.name) + ' · ' + m.nodes.length + ' steps · ' + esc(ago(m.updated)) + '</span></div><button type="button" class="tm-ib" data-mm="' + m.id + '" aria-label="Options for ' + esc(m.title) + '" aria-haspopup="menu">' + SV(I.more, 18) + '</button></div>';
    }).join('');
    var tpls = T.map(function (t) { return '<button type="button" class="tmg-c tmg-tpl" data-tpl="' + t.id + '"><span class="tmg-ti">' + SV(F[t.icon] || F.tpl, 22) + '</span><b>' + esc(t.name) + '</b><span class="tmg-m">' + esc(t.desc) + '</span></button>'; }).join('');
    page.innerHTML = '<div class="wbg"><header class="wbg-head"><div><h1>Task maps</h1><p>Plan work as a flow: steps, decisions and approvals, linked to the real tasks of your team and updated live.</p></div><button class="btn btn--dark" type="button" data-new>' + P.icon('plus', 16) + 'New task map</button></header>' +
      '<section aria-labelledby="tg1"><h2 id="tg1" class="wbg-h2">Live project maps <small>Every task of a project, always up to date</small></h2><div class="tmg-g">' + live + '</div></section>' +
      '<section aria-labelledby="tg2"><h2 id="tg2" class="wbg-h2">Your maps <small>' + S.maps.length + '</small></h2>' + (S.maps.length ? '<div class="tmg-g">' + mine + '</div>' : '<div class="tmg-none"><b>No custom map yet</b><p>Start from a template below, or build your own from a blank canvas.</p><button class="btn btn--dark" type="button" data-new>New task map</button></div>') + '</section>' +
      '<section aria-labelledby="tg3"><h2 id="tg3" class="wbg-h2">Start from a template</h2><div class="tmg-g tmg-g--t">' + tpls + '<button type="button" class="tmg-c tmg-tpl tmg-blank" data-tpl="blank"><span class="tmg-ti">' + P.icon('plus', 22) + '</span><b>Blank map</b><span class="tmg-m">Start with one trigger and build your own flow.</span></button></div></section></div>';
    page.onclick = function (e) {
      if (e.target.closest('[data-new]')) { newModal(); return; }
      var t = e.target.closest('[data-tpl]'); if (t) { newModal(t.dataset.tpl); return; }
      var mm = e.target.closest('[data-mm]'); if (mm) { var m = getMap(mm.dataset.mm); var pop = P.openPop(mm, '<button type="button" role="menuitem" data-a="open">Open</button><button type="button" role="menuitem" data-a="dup">Duplicate</button><button type="button" role="menuitem" data-a="del">Delete</button>', { align: 'right' }); pop.addEventListener('click', function (ev) { var a = ev.target.closest('[data-a]'); if (!a) return; P.closePop(); if (a.dataset.a === 'open') location.href = 'taskmap.html?m=' + m.id; else if (a.dataset.a === 'dup') { var c = cleanMap(JSON.parse(JSON.stringify(m))); c.id = uid(); c.title = m.title + ' (copy)'; c.updated = Date.now(); store.maps.push(c); persist(); gallery(); P.renderSidebar(); P.toast('Map duplicated.'); } else confirmDelete(m); }); }
    };
  }
  function confirmDelete(m) {
    var P = PT(), md = P.modalShell('m-tmdel', 'Delete “' + P.esc(m.title) + '”?', 'The map and its layout are removed. The tasks themselves stay in your project.', '<div class="foot"><button type="button" class="btn btn--line" data-act="close">Keep it</button><button type="button" class="btn btn--dark" data-act="del">Delete the map</button></div>');
    md.addEventListener('click', function (e) { if (e.target.closest('[data-act="close"]')) P.closeOverlay(); if (e.target.closest('[data-act="del"]')) { store.maps = store.maps.filter(function (x) { return x.id !== m.id; }); persist(); P.closeOverlay(); if (new URLSearchParams(location.search).get('m')) location.href = 'taskmap.html'; else { gallery(); P.renderSidebar(); } P.toast('Map deleted.'); } }); P.openOverlay(md, '[data-act="close"]');
  }
  function newModal(pre) {
    var P = PT(), esc = P.esc, sel = pre || 'blank', q = new URLSearchParams(location.search), defP = P.P(q.get('p')) ? q.get('p') : P.DATA.projects[0].id;
    var opts = [{ id: 'blank', name: 'Blank map', icon: 'plus' }].concat(T);
    var md = P.modalShell('m-tmnew', 'New task map', 'Pick a starting point. You can change everything afterwards.', '<form novalidate><div class="fld"><label for="nm-t">Name</label><input id="nm-t" maxlength="80" autocomplete="off" placeholder="e.g. Launch of the ENISo forum"><span class="msg-e" role="alert"></span></div><div class="fld"><label for="nm-p">Project</label><select id="nm-p">' + P.DATA.projects.map(function (p) { return '<option value="' + p.id + '"' + (p.id === defP ? ' selected' : '') + '>' + esc(p.name) + '</option>'; }).join('') + '</select></div><div class="fld"><span class="tm-fl" id="nm-l">Template</span><div class="tmg-pick" role="radiogroup" aria-labelledby="nm-l">' + opts.map(function (t) { return '<button type="button" role="radio" aria-checked="' + (t.id === sel) + '" data-pick="' + t.id + '"><span>' + SV(F[t.icon] || F.tpl, 18) + '</span>' + esc(t.name) + '</button>'; }).join('') + '</div><p class="wb-note" id="nm-d" style="margin:8px 0 0"></p></div><label class="tmg-chk" id="nm-cw"><input type="checkbox" id="nm-c"> Create the tasks in the project now</label><div class="foot"><button type="button" class="btn btn--line" data-act="close">Cancel</button><button type="submit" class="btn btn--dark">Create map</button></div></form>');
    function desc() { var t = T.filter(function (x) { return x.id === sel; })[0]; $('#nm-d', md).textContent = t ? t.desc : 'One trigger step to start from.'; $('#nm-cw', md).style.display = t ? '' : 'none'; $$('[data-pick]', md).forEach(function (b) { b.setAttribute('aria-checked', b.dataset.pick === sel); }); } desc();
    md.addEventListener('click', function (e) { if (e.target.closest('[data-act="close"]')) P.closeOverlay(); var b = e.target.closest('[data-pick]'); if (b) { sel = b.dataset.pick; desc(); } });
    $('form', md).addEventListener('submit', function (e) {
      e.preventDefault(); var ti = $('#nm-t', md), v = ti.value.replace(/\s+/g, ' ').trim(), t = T.filter(function (x) { return x.id === sel; })[0];
      if (!v) { if (t) v = t.name; else { ti.closest('.fld').classList.add('err'); $('.msg-e', md).textContent = 'Give your map a name so your team can find it.'; ti.focus(); return; } }
      var m = t ? fromTemplate(t, v, $('#nm-p', md).value) : (function () { var b = cleanMap({ id: uid(), title: v, p: $('#nm-p', md).value }); b.nodes.push(cleanNode('start', 0, 0, 'Start here')); return b; })();
      load().maps.push(m); if (t && $('#nm-c', md).checked) { m.nodes.forEach(function (n) { if (n.k === 'task') realize(m, n, true); }); P.saveTasks(); }
      m.activity.unshift({ ts: Date.now(), by: P.me(), text: 'created this map' + (t ? ' from the “' + t.name + '” template' : '') }); persist(); location.href = 'taskmap.html?m=' + m.id;
    }); P.openOverlay(md, '#nm-t');
  }
  function cleanNode(k, x, y, title, extra) { var n = { id: uid(), k: k, x: x, y: y, title: title || '', taskId: '', who: k === 'task' || k === 'approval' ? PT().me() : '', due: k === 'task' || k === 'milestone' ? 7 : null, status: 'todo', priority: 'Medium', notes: '', state: 'pending', text: '', c: NOTE_C[0], opts: k === 'decision' ? ['Option A', 'Option B'] : [] }; if (extra) for (var i in extra) n[i] = extra[i]; return n; }
  function realize(map, n, batch) {
    var P = PT(), t = { id: 'n' + Date.now() + Math.random().toString(36).slice(2, 5), p: map.p, title: n.title || 'Untitled task', status: n.status || 'todo', priority: n.priority || 'Medium', label: 'Development', who: n.who || P.me(), due: n.due == null ? 7 : n.due, upd: 0, comments: 0, files: 0, notes: n.notes || '' };
    P.tasks().push(t); n.taskId = t.id; if (!batch) { P.saveTasks(); P.renderSidebar(); } return t;
  }

  /* ---------------- editor ---------------- */
  function editor(mid) {
    var P = PT(), esc = P.esc, page = P.page(), map = getMap(mid);
    if (!map) { page.className = 'page page--wbg'; page.innerHTML = '<div class="wbg"><div class="wbg-empty"><h3>This task map was not found</h3><p>It may have been deleted, or it was created in another browser.</p><a class="btn btn--dark" href="taskmap.html">Back to task maps</a></div></div>'; document.title = 'Task map not found · ProTask'; return; }
    var STATUS = P.STATUS, st = { sel: null, who: 'all', tab: 'map', tool: 'select', hist: { u: [], r: [] }, saveT: 0, saved: true, drag: null, pointers: {}, space: false, destroyed: false, raf: 0, h: {}, fresh: {}, sig: {}, editing: null, lastTap: 0 }, el = {};
    page.className = 'page page--wb'; document.title = map.title + ' · Task map · ProTask';
    var view = map.view, proj = function () { return P.P(map.p) || P.DATA.projects[0]; }, members = function () { return proj().members || []; };
    var nm = function (id) { return (P.M(id) || { name: 'Someone' }).name; };
    var node = function (id) { for (var i = 0; i < map.nodes.length; i++) if (map.nodes[i].id === id) return map.nodes[i]; return null; };
    var tById = function (id) { var a = P.tasks(); for (var i = 0; i < a.length; i++) if (a[i].id === id) return a[i]; return null; };
    var preds = function (id) { return map.edges.filter(function (e) { return e.to === id; }).map(function (e) { return node(e.from); }).filter(function (n) { return n && n.k !== 'note'; }); };
    var succs = function (id) { return map.edges.filter(function (e) { return e.from === id; }).map(function (e) { return node(e.to); }).filter(Boolean); };
    function info(n) {
      var t = n.taskId ? tById(n.taskId) : null;
      if (t) return { real: true, t: t, title: t.title, status: t.status, who: t.who, due: t.due, priority: t.priority, notes: t.notes || '' };
      return { real: false, missing: !!n.taskId, title: n.title, status: n.status, who: n.who, due: n.due == null ? 7 : n.due, priority: n.priority, notes: n.notes };
    }
    function isDone(n, g) {
      g = g || 0; if (g > 60) return false;
      if (n.k === 'task') return info(n).status === 'done'; if (n.k === 'approval') return n.state === 'approved'; if (n.k === 'note' || n.k === 'start') return true;
      var ps = preds(n.id); if (n.k === 'milestone' && !ps.length) return n.state === 'approved';
      return ps.every(function (p) { return isDone(p, g + 1); });
    }
    var blocked = function (n) { return (n.k === 'task' || n.k === 'approval') && !isDone(n) && preds(n.id).some(function (p) { return !isDone(p); }); };
    function conflict(n) { if (n.k !== 'task') return null; var d = info(n).due; if (info(n).status === 'done') return null; var ps = preds(n.id).filter(function (p) { return p.k === 'task' && info(p).status !== 'done'; }); for (var i = 0; i < ps.length; i++) if (d < info(ps[i]).due) return ps[i]; return null; }
    function reach(id, dir) { var seen = {}, stk = [id]; while (stk.length) { var c = stk.pop(); map.edges.forEach(function (e) { var a = dir > 0 ? e.from : e.to, b = dir > 0 ? e.to : e.from; if (a === c && !seen[b]) { seen[b] = 1; stk.push(b); } }); } return seen; }
    function critical() {
      var open = {}; map.nodes.forEach(function (n) { if (n.k !== 'note' && !isDone(n)) open[n.id] = 1; }); var es = map.edges.filter(function (e) { return open[e.from] && open[e.to]; }), memo = {};
      function best(id, g) { if (memo[id]) return memo[id]; if (g > 60) return [id]; var b = []; es.filter(function (e) { return e.from === id; }).forEach(function (e) { var p = best(e.to, g + 1); if (p.length > b.length) b = p; }); return memo[id] = [id].concat(b); }
      var top = []; Object.keys(open).forEach(function (id) { if (!es.some(function (e) { return e.to === id; })) { var p = best(id, 0); if (p.length > top.length) top = p; } }); return top.length > 1 ? top : [];
    }
    function log(text) { map.activity.unshift({ ts: Date.now(), by: P.me(), text: text }); if (map.activity.length > 100) map.activity.length = 100; }
    function sigOf(n) { var i = info(n); return [i.title, i.status, i.who, i.due, i.priority, n.state].join('|'); }

    /* shell */
    page.innerHTML =
      '<div class="tm" id="tm"><header class="tm-head"><div class="tm-h1"><a class="tm-ib tm-back" href="taskmap.html" aria-label="Back to task maps" title="Back to task maps">' + SV(I.back, 18) + '</a><span class="tm-logo" aria-hidden="true">' + SV(I.map, 20) + '</span><div class="tm-tt"><label class="sr-only" for="tf-title">Map name</label><input id="tf-title" class="tf-title" maxlength="80" value="' + esc(map.title) + '"><button type="button" class="tm-proj" id="tf-proj" aria-haspopup="menu"><i style="background:' + proj().color + '"></i>' + esc(proj().name) + SV(I.chev, 14) + '</button></div><span class="tm-saved" id="tf-saved" role="status">Saved</span><span class="tm-live" id="tf-live" title="Tasks and members update here the moment they change in ProTask (same browser). Cross-device live sync arrives with the backend.">Live</span>' +
      '<div class="tm-seg" role="tablist" aria-label="View"><button type="button" role="tab" data-tab="map" aria-selected="true">' + SV(I.map, 16) + '<span>Map</span></button><button type="button" role="tab" data-tab="load" aria-selected="false">' + SV(F.load, 16) + '<span>Workload</span></button><button type="button" role="tab" data-tab="activity" aria-selected="false">' + SV(I.act, 16) + '<span>Activity</span></button></div></div>' +
      '<div class="tm-h2"><span class="tm-pres" id="tf-pres"></span><button type="button" class="tm-share" id="tf-share">' + SV(I.share, 18) + '<span>Share</span></button><button type="button" class="tm-ib" id="tf-more" aria-label="More options" title="More" aria-haspopup="menu">' + SV(I.more, 18) + '</button><button type="button" class="tm-ib" id="tf-fs" aria-label="Full screen" title="Full screen" aria-pressed="false">' + SV(I.full, 18) + '</button></div></header>' +
      '<div class="tm-bar"><div class="tm-chips" id="tf-chips" role="group" aria-label="Filter by person"></div><div class="tm-ctl"><button type="button" class="tm-tidy" id="tf-auto">' + SV(F.tidy, 16) + '<span>Auto-arrange</span></button><button type="button" class="tm-tidy tf-real" id="tf-real" hidden>' + SV(I.plus, 16) + '<span></span></button><span class="tm-stats" id="tf-stats" role="status"></span></div></div>' +
      '<div class="tm-body"><div class="tm-vp tf-vp" id="tf-vp" tabindex="0" role="application" aria-label="Task map canvas. Arrow keys pan. Tab moves between steps. Press question mark for shortcuts."><div class="tm-world" id="tf-world"><svg class="tm-edges" id="tf-edges" width="1" height="1" aria-hidden="true"><defs><marker id="tf-ar" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="7" markerHeight="7" orient="auto"><path d="M0 1l9 4-9 4z" fill="#9aa1b5"/></marker><marker id="tf-ar2" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="7" markerHeight="7" orient="auto"><path d="M0 1l9 4-9 4z" fill="#6647f0"/></marker></defs><g id="tf-eg"></g><path id="tf-tmp" class="fe-tmp" d="" /></svg><div id="tf-lab"></div><div id="tf-nodes"></div></div>' +
      '<div class="tm-banner" id="tf-banner" hidden></div><div class="tf-empty" id="tf-empty" hidden><b>This map is empty</b><p>Add a first step, or start from a template.</p></div>' +
      '<div class="tm-tools" id="tf-tools" role="toolbar" aria-label="Map tools"><button type="button" class="tm-tb" data-tool="select" aria-pressed="true" aria-label="Select (V)"><span class="tm-tip">Select <kbd>V</kbd></span>' + SV(I.select, 20) + '</button><button type="button" class="tm-tb" data-tool="hand" aria-pressed="false" aria-label="Pan (H)"><span class="tm-tip">Pan <kbd>H</kbd></span>' + SV(I.hand, 20) + '</button><span class="tm-sep" aria-hidden="true"></span>' +
      '<button type="button" class="tm-tb tm-tb--add" id="tf-add" aria-haspopup="menu" aria-label="Add a step (N)"><span class="tm-tip">Add a step <kbd>N</kbd></span>' + SV(I.plus, 18) + '<span class="tm-tl">Step</span></button><button type="button" class="tm-tb" id="tf-note" aria-label="Sticky note (S)"><span class="tm-tip">Sticky note <kbd>S</kbd></span>' + SV(I.note, 20) + '</button><button type="button" class="tm-tb" id="tf-crit" aria-pressed="false" aria-label="Show critical path (C)"><span class="tm-tip">Critical path <kbd>C</kbd></span>' + SV(I.route, 20) + '</button><span class="tm-sep" aria-hidden="true"></span>' +
      '<button type="button" class="tm-tb" id="tf-undo" aria-label="Undo (Ctrl+Z)" disabled><span class="tm-tip">Undo <kbd>Ctrl Z</kbd></span>' + SV(I.undo, 20) + '</button><button type="button" class="tm-tb" id="tf-redo" aria-label="Redo (Ctrl+Shift+Z)" disabled><span class="tm-tip">Redo <kbd>Ctrl ⇧ Z</kbd></span>' + SV(I.redo, 20) + '</button></div>' +
      '<div class="tm-br"><canvas class="tm-mini" id="tf-mini" width="190" height="118" aria-hidden="true"></canvas><div class="tm-zoom"><button type="button" class="tm-ib" id="tf-zo" aria-label="Zoom out" title="Zoom out">' + SV(I.zout, 16) + '</button><button type="button" class="tm-zv" id="tf-zv" aria-label="Reset zoom" title="Reset to 100%">100%</button><button type="button" class="tm-ib" id="tf-zi" aria-label="Zoom in" title="Zoom in">' + SV(I.zin, 16) + '</button><button type="button" class="tm-ib" id="tf-fit" aria-label="Fit everything" title="Fit everything (0)">' + SV(I.fit, 16) + '</button></div></div></div>' +
      '<aside class="tm-insp" id="tf-insp" aria-label="Details" hidden></aside><section class="tm-act" id="tf-act" aria-label="Panel" hidden></section></div><div class="sr-only" id="tf-live2" aria-live="polite"></div></div>';
    ['tm', 'vp', 'world', 'nodes', 'eg', 'lab', 'insp', 'act', 'chips', 'stats', 'saved', 'banner', 'mini', 'zv', 'live2', 'tmp', 'empty', 'live'].forEach(function (k) { el[k] = document.getElementById(k === 'tm' ? 'tm' : 'tf-' + k); });
    var say = function (m) { el.live2.textContent = ''; setTimeout(function () { el.live2.textContent = m; }, 30); };

    /* save + history */
    function setSaved(ok, msg) { st.saved = ok; el.saved.textContent = msg || (ok ? 'Saved' : 'Saving…'); el.saved.classList.toggle('is-err', !!msg && !ok); }
    function saveSoon() { setSaved(false); clearTimeout(st.saveT); st.saveT = setTimeout(flush, 350); }
    function flush() { clearTimeout(st.saveT); map.updated = Date.now(); var ok = persist(); setSaved(ok, ok ? '' : 'Not saved: storage is full'); if (!ok) P.toast('Not saved: your browser storage is full.'); }
    function snapData() { return JSON.stringify({ nodes: map.nodes, edges: map.edges }); }
    function snap() { st.hist.u.push(snapData()); if (st.hist.u.length > 60) st.hist.u.shift(); st.hist.r = []; syncHist(); }
    function syncHist() { $('#tf-undo').disabled = !st.hist.u.length; $('#tf-redo').disabled = !st.hist.r.length; }
    function restore(s) { var o = JSON.parse(s); map.nodes = o.nodes; map.edges = o.edges; if (st.sel && !node(st.sel) && !edgeOf(st.sel)) st.sel = null; drawAll(); saveSoon(); syncHist(); }
    function undo() { if (!st.hist.u.length) return; st.hist.r.push(snapData()); restore(st.hist.u.pop()); say('Undone'); }
    function redo() { if (!st.hist.r.length) return; st.hist.u.push(snapData()); restore(st.hist.r.pop()); say('Redone'); }
    function edgeOf(id) { for (var i = 0; i < map.edges.length; i++) if (map.edges[i].id === id) return map.edges[i]; return null; }

    /* view */
    function vpRect() { return el.vp.getBoundingClientRect(); }
    function toWorld(cx, cy) { var r = vpRect(); return [(cx - r.left - view.x) / view.z, (cy - r.top - view.y) / view.z]; }
    function applyView() { el.world.style.transform = 'translate(' + view.x + 'px,' + view.y + 'px) scale(' + view.z + ')'; var g = 24 * view.z; el.vp.style.backgroundSize = g + 'px ' + g + 'px'; el.vp.style.backgroundPosition = (view.x % g) + 'px ' + (view.y % g) + 'px'; el.vp.classList.toggle('no-grid', view.z < 0.3); el.zv.textContent = Math.round(view.z * 100) + '%'; miniSoon(); }
    function zoomAt(nz, cx, cy) { nz = Math.max(0.1, Math.min(2.5, nz)); view.x = cx - (cx - view.x) * nz / view.z; view.y = cy - (cy - view.y) * nz / view.z; view.z = nz; view.set = true; applyView(); saveSoon(); }
    function zoomC(f) { var r = vpRect(); zoomAt(view.z * f, r.width / 2, r.height / 2); }
    function rects() { return map.nodes.map(function (n) { return { n: n, x: n.x, y: n.y, w: n.k === 'note' ? 176 : W, h: st.h[n.id] || 96 }; }); }
    function fit() {
      var rs = rects(), r = vpRect(); if (!rs.length) { view.x = r.width / 2; view.y = r.height / 3; view.z = 1; applyView(); return; }
      var x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9; rs.forEach(function (q) { x0 = Math.min(x0, q.x); y0 = Math.min(y0, q.y); x1 = Math.max(x1, q.x + q.w); y1 = Math.max(y1, q.y + q.h); });
      var insp = !el.insp.hidden && r.width > 900 ? 360 : 0, w = r.width - insp - 60, bw = x1 - x0, bh = y1 - y0, z = Math.max(0.45, Math.min(1, Math.min(w / bw, (r.height - 150) / bh)));
      view.z = z; view.x = (w + 60 - bw * z) / 2 - x0 * z; view.y = bh * z > r.height - 150 ? 40 - y0 * z : (r.height - 120 - bh * z) / 2 - y0 * z; view.set = true; applyView(); saveSoon();
    }
    function centerOn(n) { var r = vpRect(), insp = !el.insp.hidden && r.width > 900 ? 360 : 0; view.x = (r.width - insp) / 2 - (n.x + W / 2) * view.z; view.y = r.height / 2 - (n.y + 50) * view.z; view.set = true; applyView(); }
    function miniSoon() { if (!st.raf) st.raf = requestAnimationFrame(function () { st.raf = 0; drawMini(); }); }
    function drawMini() {
      var c = el.mini; if (!c || !c.offsetParent) return; var g = c.getContext('2d'), Wd = c.width, H = c.height; g.clearRect(0, 0, Wd, H); var rs = rects(), r = vpRect(), vb = { x: -view.x / view.z, y: -view.y / view.z, w: r.width / view.z, h: r.height / view.z };
      var x0 = vb.x, y0 = vb.y, x1 = vb.x + vb.w, y1 = vb.y + vb.h; rs.forEach(function (q) { x0 = Math.min(x0, q.x); y0 = Math.min(y0, q.y); x1 = Math.max(x1, q.x + q.w); y1 = Math.max(y1, q.y + q.h); });
      var s = Math.min((Wd - 12) / (x1 - x0), (H - 12) / (y1 - y0)), ox = (Wd - (x1 - x0) * s) / 2 - x0 * s, oy = (H - (y1 - y0) * s) / 2 - y0 * s; c._m = { s: s, ox: ox, oy: oy };
      rs.forEach(function (q) { g.fillStyle = q.n.k === 'note' ? q.n.c : K[q.n.k].c; g.fillRect(q.x * s + ox, q.y * s + oy, Math.max(3, q.w * s), Math.max(3, q.h * s)); });
      g.strokeStyle = '#6647f0'; g.lineWidth = 1.6; g.fillStyle = 'rgba(102,71,240,.08)'; g.fillRect(vb.x * s + ox, vb.y * s + oy, vb.w * s, vb.h * s); g.strokeRect(vb.x * s + ox, vb.y * s + oy, vb.w * s, vb.h * s);
    }
    el.mini.addEventListener('pointerdown', function (e) { var m = el.mini._m; if (!m) return; var mv = function (ev) { var rc = el.mini.getBoundingClientRect(), x = ((ev.clientX - rc.left) * el.mini.width / rc.width - m.ox) / m.s, y = ((ev.clientY - rc.top) * el.mini.height / rc.height - m.oy) / m.s, r = vpRect(); view.x = r.width / 2 - x * view.z; view.y = r.height / 2 - y * view.z; view.set = true; applyView(); }; el.mini.setPointerCapture(e.pointerId); mv(e); el.mini.onpointermove = mv; el.mini.onpointerup = function () { el.mini.onpointermove = null; saveSoon(); }; });

    /* drawing */
    var AV = function (id, s) { return id && P.M(id) ? P.avatar(id, s) : ''; };
    function bodyHTML(n) {
      var s = info(n), ks = K[n.k], blk = blocked(n), done = isDone(n), cf = conflict(n), h = '', tag = '<span class="fn-tag" style="--c:' + ks.c + '">' + ks.n + '</span>';
      if (n.k === 'note') return '<div class="fn-nt" data-note="' + n.id + '">' + esc(n.text) + '</div><button type="button" class="fn-nb fn-nb--c" data-a="color" aria-label="Change note colour" title="Change colour"></button><button type="button" class="fn-nb fn-nb--x" data-a="del" aria-label="Delete note" title="Delete note">' + SV(I.close, 12) + '</button>';
      var badges = '';
      if (blk) badges += '<span class="tm-lk" title="Waiting for the previous steps">' + SV(I.lock, 13) + 'Blocked</span>'; if (cf) badges += '<span class="tf-cf" title="Due before “' + esc(info(cf).title) + '”">' + SV(I.cal, 13) + 'Due too early</span>'; if (s.missing) badges += '<span class="tf-cf">Task removed</span>';
      var head = '<div class="fn-h">' + tag + (n.k === 'task' ? '<span class="tm-st" style="--c:' + (STATUS[s.status] || STATUS.todo).c + '"><i></i>' + esc((STATUS[s.status] || STATUS.todo).n) + '</span>' : '') + badges + (done && n.k !== 'start' && n.k !== 'decision' ? '<span class="fn-ok" title="Complete">' + SV(F.check, 16) + '</span>' : '') + (s.real ? '<span class="fn-lv" title="Linked to a real task, updates live">Live</span>' : '') + '</div>';
      var ic = n.k === 'start' ? F.bolt : n.k === 'decision' ? F.branch : n.k === 'milestone' ? I.flag : n.k === 'approval' ? F.shield : F.check, who = n.k === 'task' ? s.who : n.k === 'approval' ? n.who : '';
      var lead = who && P.M(who) ? AV(who, 36) : '<span class="fn-ic" style="--c:' + ks.c + '">' + SV(ic, 20) + '</span>';
      var title = n.k === 'task' ? s.title : n.title, sub = '';
      if (n.k === 'task') sub = '<small>' + (who ? esc(nm(who)) + ' · ' : 'Unassigned · ') + '<span class="tm-due' + (s.status !== 'done' && s.due < 0 ? ' is-late' : '') + '">' + esc(P.dueLabel({ status: s.status, due: s.due })) + '</span></small>';
      else if (n.k === 'approval') sub = '<small>' + (n.who ? esc(nm(n.who)) + ' · ' : '') + '<b class="fn-s fn-s--' + n.state + '">' + (n.state === 'approved' ? 'Approved' : n.state === 'changes' ? 'Changes requested' : 'Waiting for approval') + '</b></small>';
      else if (n.k === 'milestone') { var ps = preds(n.id), dn = ps.filter(function (p) { return isDone(p); }).length; sub = '<small>' + (ps.length ? dn + ' of ' + ps.length + ' steps done' : 'Manual') + (n.due != null ? ' · ' + esc(P.dueLabel({ status: done ? 'done' : 'todo', due: n.due })) : '') + '</small>' + (ps.length ? '<i class="tm-bar2 fn-pb"><u style="width:' + Math.round(dn / ps.length * 100) + '%"></u></i>' : ''); }
      else if (n.k === 'decision') sub = '<small>' + n.opts.length + ' possible paths</small>';
      var body = '<div class="fn-b">' + lead + '<span class="fn-tx"><b>' + esc(title || 'Untitled') + '</b>' + sub + '</span></div>';
      if (n.k === 'decision' && n.opts.length) body += '<div class="fn-opts">' + n.opts.map(function (o, i) { return '<span>' + String.fromCharCode(65 + i) + ' · ' + esc(o) + '</span>'; }).join('') + '</div>';
      return head + body + '<button type="button" class="fn-out" data-out aria-label="Add or connect the next step" title="Drag to connect, click to add a step">' + SV(I.plus, 14) + '</button>';
    }
    function nodeLabel(n) { var s = info(n); return K[n.k].n + ': ' + (n.k === 'task' ? s.title + ', ' + (STATUS[s.status] || {}).n + ', ' + P.dueLabel({ status: s.status, due: s.due }) : n.k === 'note' ? n.text : n.title) + (blocked(n) ? ', blocked' : ''); }
    function matches(n) { if (st.who === 'all') return true; if (n.k === 'task') return info(n).who === st.who; if (n.k === 'approval') return n.who === st.who; return true; }
    function relatedSet() { var s = null; if (st.sel && node(st.sel) && node(st.sel).k !== 'note') { var up = reach(st.sel, -1), dn = reach(st.sel, 1); if (Object.keys(up).length + Object.keys(dn).length) { s = {}; s[st.sel] = 1; Object.keys(up).forEach(function (k) { s[k] = 1; }); Object.keys(dn).forEach(function (k) { s[k] = 1; }); } } return s; }
    function drawNodes() {
      var h = ''; map.nodes.forEach(function (n) { var sty = 'left:' + n.x + 'px;top:' + n.y + 'px;width:' + (n.k === 'note' ? 176 : W) + 'px;' + (n.k === 'note' ? 'height:124px;background:' + n.c + ';' : '--c:' + K[n.k].c + ';'); h += '<div class="fn fn-' + n.k + '" data-id="' + n.id + '" style="' + sty + '" role="button" tabindex="-1" aria-label="' + esc(nodeLabel(n)) + '">' + bodyHTML(n) + '</div>'; });
      el.nodes.innerHTML = h; $$('.fn', el.nodes).forEach(function (d) { st.h[d.dataset.id] = d.offsetHeight; }); classes();
    }
    function classes() {
      var rel = relatedSet(), cs = {}, cr = map.crit ? critical() : []; cr.forEach(function (id) { cs[id] = 1; });
      $$('.fn', el.nodes).forEach(function (d) { var n = node(d.dataset.id); if (!n) return; var off = !matches(n) || (rel && n.k !== 'note' && !rel[n.id]); d.classList.toggle('is-off', !!off); d.classList.toggle('is-sel', st.sel === n.id); d.classList.toggle('is-crit', !!cs[n.id]); d.classList.toggle('is-blocked', blocked(n)); d.classList.toggle('is-done', isDone(n) && n.k !== 'note' && n.k !== 'start' && n.k !== 'decision'); d.classList.toggle('is-fresh', !!st.fresh[n.id]); d.classList.toggle('is-target', !!(st.link && n.k !== 'note' && n.id !== st.link.from && !linkErr(st.link.from, n.id))); d.tabIndex = n.k === 'note' ? -1 : 0; });
      drawEdges();
    }
    function ep(e) {
      var a = node(e.from), b = node(e.to); if (!a || !b) return null; var ah = st.h[a.id] || 96, x1 = a.x + W / 2, y1 = a.y + ah, x2 = b.x + W / 2, y2 = b.y, d;
      if (y2 < y1 + 24) { d = 'M' + x1 + ' ' + y1 + ' C' + x1 + ' ' + (y1 + 70) + ' ' + x2 + ' ' + (y2 - 70) + ' ' + x2 + ' ' + y2; }
      else if (Math.abs(x1 - x2) < 2) d = 'M' + x1 + ' ' + y1 + ' L' + x2 + ' ' + y2;
      else { var ym = y2 - 36, r = Math.min(16, Math.abs(x2 - x1) / 2), sx = x2 > x1 ? 1 : -1; d = 'M' + x1 + ' ' + y1 + ' L' + x1 + ' ' + (ym - r) + ' Q' + x1 + ' ' + ym + ' ' + (x1 + sx * r) + ' ' + ym + ' L' + (x2 - sx * r) + ' ' + ym + ' Q' + x2 + ' ' + ym + ' ' + x2 + ' ' + (ym + r) + ' L' + x2 + ' ' + y2; }
      return { d: d, x: x2, y: y2 };
    }
    function drawEdges() {
      var rel = relatedSet(), cr = map.crit ? critical() : [], ce = {}; for (var i = 0; i < cr.length - 1; i++) ce[cr[i] + '>' + cr[i + 1]] = 1; var h = '', lab = '';
      map.edges.forEach(function (e) { var p = ep(e); if (!p) return; var on = ce[e.from + '>' + e.to], off = rel && !(rel[e.from] && rel[e.to]), sel = st.sel === e.id; h += '<path d="' + p.d + '" class="fe' + (on ? ' is-crit' : '') + (off ? ' is-off' : '') + (sel ? ' is-sel' : '') + '" marker-end="url(#' + (on || sel ? 'tf-ar2' : 'tf-ar') + ')"/>'; lab += '<button type="button" class="fe-l' + (e.label ? '' : ' is-empty') + (sel ? ' is-sel' : '') + (off ? ' is-off' : '') + '" data-e="' + e.id + '" style="left:' + p.x + 'px;top:' + (p.y - 54) + 'px" aria-label="Link' + (e.label ? ': ' + esc(e.label) : '') + '. Edit">' + (e.label ? esc(e.label) : SV(I.zin, 11)) + '</button>'; });
      el.eg.innerHTML = h; el.lab.innerHTML = lab;
    }
    function stats() {
      var ts = map.nodes.filter(function (n) { return n.k === 'task'; }), dn = ts.filter(function (n) { return info(n).status === 'done'; }).length, bl = map.nodes.filter(blocked).length, late = ts.filter(function (n) { var s = info(n); return s.status !== 'done' && s.due < 0; }).length;
      el.stats.innerHTML = map.nodes.filter(function (n) { return n.k !== 'note'; }).length + ' steps<i>·</i>' + dn + '/' + ts.length + ' tasks done' + (bl ? '<i>·</i>' + bl + ' blocked' : '') + (late ? '<i>·</i><b class="tm-lt">' + late + ' overdue</b>' : '');
      var ph = ts.filter(function (n) { return !n.taskId; }).length, rb = $('#tf-real'); rb.hidden = !ph; if (ph) $('span', rb).textContent = 'Create ' + ph + (ph === 1 ? ' task' : ' tasks');
    }
    function chips() {
      var ids = members(), cnt = function (id) { return map.nodes.filter(function (n) { return (n.k === 'task' && info(n).who === id) || (n.k === 'approval' && n.who === id); }).length; };
      var h = '<button type="button" class="tm-chip" data-who="all" aria-pressed="' + (st.who === 'all') + '"><span>Everyone</span><b>' + map.nodes.filter(function (n) { return n.k === 'task' || n.k === 'approval'; }).length + '</b></button>';
      ids.forEach(function (id) { var m = P.M(id); if (!m) return; h += '<button type="button" class="tm-chip" data-who="' + id + '" aria-pressed="' + (st.who === id) + '">' + P.avatar(id, 22) + '<span>' + (id === P.me() ? 'You' : esc(m.name.split(' ')[0])) + '</span><b>' + cnt(id) + '</b></button>'; }); el.chips.innerHTML = h;
      var on = ids.filter(function (id) { var m = P.M(id); return m && m.status === 'online'; }); if (on.indexOf(P.me()) < 0) on.unshift(P.me()); $('#tf-pres').innerHTML = '<span class="stack">' + on.slice(0, 3).map(function (id) { return P.avatar(id, 30); }).join('') + (on.length > 3 ? '<span class="avatar more" style="width:30px;height:30px">+' + (on.length - 3) + '</span>' : '') + '</span>'; $('#tf-pres').title = on.length + ' online';
    }
    function drawAll() { drawNodes(); stats(); chips(); applyView(); el.empty.hidden = map.nodes.length > 0; $('#tf-crit').setAttribute('aria-pressed', map.crit); if (st.sel && !node(st.sel) && !edgeOf(st.sel)) { st.sel = null; closeInsp(); } else if (!el.insp.hidden && st.tab === 'map') inspector(); if (st.tab !== 'map') panel(); }

    /* inspector */
    function closeInsp() { el.insp.hidden = true; el.tm.classList.remove('has-insp'); }
    var seg = function (name, vals, cur, lab) { return '<div class="tm-sg" role="radiogroup" aria-label="' + name + '">' + vals.map(function (v) { return '<button type="button" role="radio" aria-checked="' + (cur === v) + '" data-set="' + name.toLowerCase() + ':' + v + '">' + esc(lab ? lab(v) : v) + '</button>'; }).join('') + '</div>'; };
    var dateIso = function (off) { var d = P.dateOf(off); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); };
    var mSel = function (id, cur, none) { return '<select id="' + id + '">' + (none ? '<option value="">' + none + '</option>' : '') + members().map(function (m) { return '<option value="' + m + '"' + (cur === m ? ' selected' : '') + '>' + esc(nm(m)) + '</option>'; }).join('') + '</select>'; };
    function inspector() {
      var sel = st.sel, e = sel && edgeOf(sel), n = sel && node(sel); if (!e && !n) { closeInsp(); return; } var h;
      if (e) {
        var a = node(e.from), b = node(e.to), opts = a && a.k === 'decision' ? a.opts : [];
        h = '<div class="tm-ih"><span class="tm-tag">LINK</span><span class="tm-ihs"></span><button type="button" class="tm-ib" data-close aria-label="Close details">' + SV(I.close, 18) + '</button></div><div class="tm-ib2"><p class="tm-none"><b>' + esc(a ? stepTitle(a) : '') + '</b> then <b>' + esc(b ? stepTitle(b) : '') + '</b></p><div class="tm-f"><label for="fi-el">Branch label</label><input id="fi-el" maxlength="28" value="' + esc(e.label) + '" placeholder="e.g. A · Enterprise"></div>' + (opts.length ? '<div class="tm-f"><span class="tm-fl">Use a decision path</span><div class="tf-opts">' + opts.map(function (o, i) { return '<button type="button" data-opt="' + esc(String.fromCharCode(65 + i) + ' · ' + o) + '">' + String.fromCharCode(65 + i) + ' · ' + esc(o) + '</button>'; }).join('') + '</div></div>' : '') + '<button type="button" class="tm-lbtn" data-rmedge>' + SV(I.trash, 16) + 'Remove this link</button></div>';
      } else {
        var s = info(n), ks = K[n.k], f = '';
        if (n.k === 'note') f = '<div class="tm-f"><label for="fi-nt">Note</label><textarea id="fi-nt" rows="4" maxlength="400">' + esc(n.text) + '</textarea></div>';
        else {
          f = '<div class="tm-f"><label for="fi-t">' + (n.k === 'task' ? 'Task title' : 'Title') + '</label><textarea id="fi-t" rows="2" maxlength="120">' + esc(s.title || n.title) + '</textarea><span class="tm-err" id="fi-te" role="alert"></span></div>';
          if (n.k === 'task') {
            f += '<div class="tm-f"><span class="tm-fl">Status</span>' + seg('Status', ORDER, s.status, function (v) { return STATUS[v].n; }) + '<span class="tm-err" id="fi-se" role="alert"></span></div><div class="tm-f"><label for="fi-a">Assignee</label>' + mSel('fi-a', s.who, 'Unassigned') + '</div><div class="tm-f"><label for="fi-d">Due date</label><input id="fi-d" type="date" value="' + dateIso(s.due) + '"></div><div class="tm-f"><span class="tm-fl">Priority</span>' + seg('Priority', PRIO, s.priority) + '</div><div class="tm-f"><label for="fi-n">Notes</label><textarea id="fi-n" rows="3" maxlength="600" placeholder="Add context for the team">' + esc(s.notes) + '</textarea></div>';
            if (s.real) f += '<div class="tm-f"><p class="tm-none">Linked to a real task. Changes here also change the Board, for everyone.</p><button type="button" class="tm-lbtn" data-unlinktask>Unlink from the task</button><a class="tm-a" href="board.html?p=' + esc(map.p) + '">Open on the Board</a></div>';
            else { var pool = P.tasks().filter(function (t) { return t.p === map.p && !map.nodes.some(function (x) { return x.taskId === t.id; }); }); f += '<div class="tm-f"><button type="button" class="tm-lbtn tf-pri" data-realize>' + SV(I.plus, 16) + 'Create it as a real task</button>' + (pool.length ? '<label for="fi-lk" class="tm-fl" style="margin-top:6px">Or link an existing task</label><select id="fi-lk"><option value="">Choose a task…</option>' + pool.map(function (t) { return '<option value="' + t.id + '">' + esc(t.title) + '</option>'; }).join('') + '</select>' : '') + '<p class="tm-none">This step is a plan for now. It becomes a task on the Board once you create it.</p></div>'; }
          } else if (n.k === 'approval') {
            f += '<div class="tm-f"><label for="fi-a">Approver</label>' + mSel('fi-a', n.who) + '</div><div class="tm-f"><span class="tm-fl">Decision</span>' + seg('State', ['pending', 'approved', 'changes'], n.state, function (v) { return v === 'pending' ? 'Waiting' : v === 'approved' ? 'Approved' : 'Changes'; }) + '<span class="tm-err" id="fi-se" role="alert"></span></div><p class="tm-none">The steps after an approval stay blocked until it is approved.</p>';
          } else if (n.k === 'milestone') {
            f += '<div class="tm-f"><label for="fi-d">Target date</label><input id="fi-d" type="date" value="' + dateIso(n.due == null ? 7 : n.due) + '"></div><p class="tm-none">' + (preds(n.id).length ? 'Reached automatically when all the steps before it are done.' : 'No steps before it: mark it reached yourself.') + '</p>' + (preds(n.id).length ? '' : seg('State', ['pending', 'approved'], n.state, function (v) { return v === 'pending' ? 'Not yet' : 'Reached'; }));
          } else if (n.k === 'decision') {
            f += '<div class="tm-f"><span class="tm-fl">Paths</span>' + n.opts.map(function (o, i) { return '<div class="tf-op"><span>' + String.fromCharCode(65 + i) + '</span><input data-opt-i="' + i + '" value="' + esc(o) + '" maxlength="24" aria-label="Path ' + (i + 1) + '"><button type="button" class="tm-ib tm-ib--s" data-rmopt="' + i + '" aria-label="Remove path ' + (i + 1) + '">' + SV(I.close, 14) + '</button></div>'; }).join('') + (n.opts.length < 6 ? '<button type="button" class="tm-lbtn" data-addopt>' + SV(I.plus, 16) + 'Add a path</button>' : '') + '</div>';
          }
        }
        h = '<div class="tm-ih"><span class="tm-tag" style="background:' + ks.c + '1a;color:' + ks.c + '">' + ks.n.toUpperCase() + '</span><span class="tm-ihs">' + (blocked(n) ? '<span class="tm-lk">' + SV(I.lock, 13) + 'Blocked</span>' : '') + '</span><button type="button" class="tm-ib" data-close aria-label="Close details">' + SV(I.close, 18) + '</button></div><div class="tm-ib2">' + f + '<div class="tm-f"><button type="button" class="tm-lbtn" data-addnext>' + SV(I.plus, 16) + 'Add a next step</button><button type="button" class="tm-lbtn tf-del" data-delnode>' + SV(I.trash, 16) + 'Remove from the map</button></div></div>';
      }
      el.insp.innerHTML = h; el.insp.hidden = false; el.tm.classList.add('has-insp');
    }
    function stepTitle(n) { return n.k === 'task' ? info(n).title : n.title || K[n.k].n; }
    function setStatus(n, v) {
      var s = info(n); if (v === 'done' && preds(n.id).some(function (p) { return !isDone(p); })) { var w = preds(n.id).filter(function (p) { return !isDone(p); })[0], m = $('#fi-se', el.insp); if (m) m.textContent = 'Finish “' + stepTitle(w).slice(0, 40) + '” first, or remove the link.'; return false; }
      if (s.real) { s.t.status = v; s.t.upd = 0; P.saveTasks(); } else n.status = v; log('moved “' + stepTitle(n) + '” to ' + STATUS[v].n); saveSoon(); return true;
    }
    function setField(n, f, v) { var s = info(n); if (s.real) { s.t[f] = v; s.t.upd = 0; P.saveTasks(); } else n[f] = v; log(f === 'who' ? 'assigned “' + stepTitle(n) + '” to ' + (v ? nm(v) : 'nobody') : f === 'due' ? 'changed the due date of “' + stepTitle(n) + '”' : f === 'priority' ? 'set “' + stepTitle(n) + '” to ' + v + ' priority' : 'edited “' + stepTitle(n) + '”'); saveSoon(); }
    el.insp.addEventListener('click', function (ev) {
      var t = ev.target, n = st.sel && node(st.sel), e = st.sel && edgeOf(st.sel);
      if (t.closest('[data-close]')) { select(null); return; }
      if (e) { var o = t.closest('[data-opt]'); if (o) { snap(); e.label = o.dataset.opt; drawAll(); saveSoon(); } if (t.closest('[data-rmedge]')) { snap(); map.edges = map.edges.filter(function (x) { return x !== e; }); log('removed a link'); st.sel = null; drawAll(); closeInsp(); saveSoon(); } return; }
      if (!n) return;
      var sb = t.closest('[data-set]'); if (sb) { var p = sb.dataset.set.split(':'), f = p[0], v = p[1]; if (f === 'status') { if (!setStatus(n, v)) return; } else if (f === 'priority') setField(n, 'priority', v); else if (f === 'state') { if (v === 'approved' && n.k === 'approval' && preds(n.id).some(function (q) { return !isDone(q); })) { $('#fi-se', el.insp).textContent = 'Finish the steps before this approval first.'; return; } snap(); n.state = v; log((v === 'approved' ? 'approved “' : v === 'changes' ? 'asked for changes on “' : 'reset “') + stepTitle(n) + '”'); saveSoon(); } drawAll(); return; }
      if (t.closest('[data-realize]')) { realize(map, n); log('created the task “' + n.title + '”'); P.toast('Task created in ' + proj().name + '.'); drawAll(); saveSoon(); return; }
      if (t.closest('[data-unlinktask]')) { var s2 = info(n); snap(); n.title = s2.title; n.status = s2.status; n.who = s2.who; n.due = s2.due; n.priority = s2.priority; n.notes = s2.notes; n.taskId = ''; drawAll(); saveSoon(); return; }
      if (t.closest('[data-delnode]')) { delNode(n.id); return; } if (t.closest('[data-addnext]')) { addMenu(t.closest('[data-addnext]'), n); return; }
      if (t.closest('[data-addopt]')) { snap(); n.opts.push('Option ' + String.fromCharCode(65 + n.opts.length)); drawAll(); saveSoon(); return; }
      var ro = t.closest('[data-rmopt]'); if (ro) { snap(); n.opts.splice(+ro.dataset.rmopt, 1); drawAll(); saveSoon(); }
    });
    el.insp.addEventListener('change', function (ev) {
      var t = ev.target, n = st.sel && node(st.sel), e = st.sel && edgeOf(st.sel); if (e && t.id === 'fi-el') { snap(); e.label = t.value.slice(0, 28); drawAll(); saveSoon(); return; } if (!n) return;
      if (t.id === 'fi-nt') { snap(); n.text = t.value; drawAll(); saveSoon(); return; }
      if (t.id === 'fi-t') { var v = t.value.replace(/\s+/g, ' ').trim(); if (!v) { $('#fi-te').textContent = 'A step needs a title.'; t.value = stepTitle(n); return; } $('#fi-te').textContent = ''; var s = info(n); if (s.real) { s.t.title = v; P.saveTasks(); } else { snap(); n.title = v; } log('renamed a step to “' + v + '”'); drawAll(); saveSoon(); }
      else if (t.id === 'fi-a') { if (n.k === 'task') setField(n, 'who', t.value); else { snap(); n.who = t.value; saveSoon(); } drawAll(); }
      else if (t.id === 'fi-d') { var d = new Date(t.value + 'T00:00:00'); if (isNaN(d)) return; var off = Math.round((d - P.dateOf(0)) / 864e5); if (n.k === 'task') setField(n, 'due', off); else { snap(); n.due = off; saveSoon(); } drawAll(); }
      else if (t.id === 'fi-n') setField(n, 'notes', t.value.slice(0, 600));
      else if (t.id === 'fi-lk' && t.value) { snap(); n.taskId = t.value; log('linked a step to the task “' + stepTitle(n) + '”'); drawAll(); saveSoon(); }
      else if (t.dataset && t.dataset.optI != null) { snap(); n.opts[+t.dataset.optI] = t.value.slice(0, 24) || 'Option'; drawAll(); saveSoon(); }
    });
    el.insp.addEventListener('keydown', function (ev) { ev.stopPropagation(); if (ev.key === 'Escape') select(null); });

    /* selection, creation, deletion */
    function select(id, center) { st.sel = id; classes(); if (id && (node(id) || edgeOf(id))) { inspector(); if (center && node(id)) centerOn(node(id)); var n = node(id); if (n) say(nodeLabel(n)); } else { closeInsp(); } }
    function free(x, y) { var q = true, g = 0; while (q && g++ < 12) { q = map.nodes.some(function (n) { return Math.abs(n.x - x) < 40 && Math.abs(n.y - y) < 60; }); if (q) x += W + GX; } return [x, y]; }
    function addNode(k, from, at) {
      snap(); var base = from || (st.sel && node(st.sel)), pos = at || (base ? free(base.x, base.y + (st.h[base.id] || 100) + GY) : (function () { var c = toWorld(vpRect().left + vpRect().width / 2, vpRect().top + vpRect().height / 3); return free(Math.round((c[0] - W / 2) / 8) * 8, Math.round(c[1] / 8) * 8); })());
      var n = cleanNode(k, Math.round(pos[0] / 8) * 8, Math.round(pos[1] / 8) * 8, k === 'task' ? 'New task' : k === 'decision' ? 'Which path?' : k === 'approval' ? 'Approval needed' : k === 'milestone' ? 'Milestone' : 'Start here', k === 'note' ? { c: NOTE_C[map.nodes.length % NOTE_C.length] } : null); map.nodes.push(n);
      if (base && base.k !== 'note' && k !== 'note' && k !== 'start') { var lab = ''; if (base.k === 'decision') { var used = map.edges.filter(function (e) { return e.from === base.id; }).length; if (base.opts[used]) lab = String.fromCharCode(65 + used) + ' · ' + base.opts[used]; } map.edges.push({ id: uid(), from: base.id, to: n.id, label: lab }); }
      log('added ' + (k === 'approval' ? 'an approval' : 'a ' + K[k].n.toLowerCase()) + ' step'); drawAll(); saveSoon(); select(n.id, true); return n;
    }
    function addMenu(anchor, from, at) {
      var pop = P.openPop(anchor, ['task', 'decision', 'approval', 'milestone'].map(function (k) { return '<button type="button" role="menuitem" data-k="' + k + '">' + SV(k === 'task' ? F.check : k === 'decision' ? F.branch : k === 'approval' ? F.shield : I.flag, 16) + K[k].n.replace('Request approval', 'Approval') + '</button>'; }).join(''));
      pop.addEventListener('click', function (ev) { var b = ev.target.closest('[data-k]'); if (!b) return; P.closePop(); var n = addNode(b.dataset.k, from, at); setTimeout(function () { var t = $('#fi-t', el.insp); if (t) { t.focus(); t.select(); } }, 30); });
    }
    function delNode(id) { snap(); var n = node(id); map.nodes = map.nodes.filter(function (x) { return x.id !== id; }); map.edges = map.edges.filter(function (e) { return e.from !== id && e.to !== id; }); if (n && n.k !== 'note') log('removed the step “' + stepTitle(n) + '”'); st.sel = null; closeInsp(); drawAll(); saveSoon(); P.toast('Step removed. Undo with Ctrl+Z.'); }
    function linkErr(from, to) {
      if (from === to) return 'A step cannot lead to itself.'; var a = node(from), b = node(to); if (!a || !b || a.k === 'note' || b.k === 'note') return 'Notes cannot be linked.'; if (b.k === 'start') return 'A trigger cannot come after another step.';
      if (map.edges.some(function (e) { return (e.from === from && e.to === to) || (e.from === to && e.to === from); })) return 'These steps are already linked.'; if (reach(to, 1)[from]) return 'That would create a loop.'; return '';
    }
    function connect(from, to) { var m = linkErr(from, to); if (m) { P.toast(m); return false; } snap(); var a = node(from), lab = ''; if (a.k === 'decision') { var u = map.edges.filter(function (e) { return e.from === from; }).length; if (a.opts[u]) lab = String.fromCharCode(65 + u) + ' · ' + a.opts[u]; } map.edges.push({ id: uid(), from: from, to: to, label: lab }); log('linked “' + stepTitle(a) + '” to “' + stepTitle(node(to)) + '”'); drawAll(); saveSoon(); return true; }

    /* pointer */
    var tmp = el.tmp;
    el.vp.addEventListener('mousedown', function (e) { if (e.target.closest('.is-edit,.tm-banner')) return; e.preventDefault(); var a = document.activeElement; if (a && a !== document.body && a !== el.vp && a.blur && !st.editing) a.blur(); });
    el.vp.addEventListener('pointerdown', function (e) {
      if (e.button > 0 && e.pointerType === 'mouse' && e.button !== 1) return; if (e.target.closest('.tm-banner,.tm-tools,.tm-br')) return; if (st.editing && e.target.closest('.is-edit')) return; if (st.editing) { var ed = el.nodes.querySelector('.is-edit'); if (ed) ed.blur(); }
      st.pointers[e.pointerId] = { x: e.clientX, y: e.clientY }; el.vp.setPointerCapture(e.pointerId); var ids = Object.keys(st.pointers);
      if (ids.length === 2) { var a = st.pointers[ids[0]], b = st.pointers[ids[1]]; st.drag = { k: 'pinch', d: Math.hypot(a.x - b.x, a.y - b.y), z: view.z, mx: (a.x + b.x) / 2, my: (a.y + b.y) / 2, vx: view.x, vy: view.y }; return; } if (ids.length > 2) return;
      var nd = e.target.closest('.fn'), id = nd && nd.dataset.id, act = e.target.closest('[data-a]'), el2 = e.target.closest('[data-e]'), out = e.target.closest('[data-out]'), now = Date.now(), dbl = now - st.lastTap < 320; st.lastTap = now;
      if (act && id) { var nn = node(id); snap(); if (act.dataset.a === 'del') { map.nodes = map.nodes.filter(function (x) { return x.id !== id; }); st.sel = null; } else nn.c = NOTE_C[(NOTE_C.indexOf(nn.c) + 1) % NOTE_C.length]; drawAll(); saveSoon(); st.drag = null; return; }
      if (el2) { st.drag = { k: 'edge', id: el2.dataset.e }; return; }
      if (out && id) { st.drag = { k: 'conn', from: id, sx: e.clientX, sy: e.clientY, moved: false, anchor: out }; st.link = { from: id }; classes(); return; }
      if (e.button === 1 || st.tool === 'hand' || st.space || !nd) { st.drag = { k: 'pan', sx: e.clientX, sy: e.clientY, vx: view.x, vy: view.y, moved: false, empty: !nd }; el.vp.classList.add('is-pan'); return; }
      if (dbl && node(id).k === 'note') { select(id); editNote(id); st.drag = null; return; }
      var w0 = toWorld(e.clientX, e.clientY), n0 = node(id); st.drag = { k: 'node', id: id, sx: e.clientX, sy: e.clientY, did: false, off: [w0[0] - n0.x, w0[1] - n0.y] };
    });
    el.vp.addEventListener('pointermove', function (e) {
      if (!st.pointers[e.pointerId]) return; st.pointers[e.pointerId] = { x: e.clientX, y: e.clientY }; var d = st.drag; if (!d) return;
      if (d.k === 'pinch') { var ids = Object.keys(st.pointers); if (ids.length < 2) return; var a = st.pointers[ids[0]], b = st.pointers[ids[1]], nz = Math.max(0.1, Math.min(2.5, d.z * Math.hypot(a.x - b.x, a.y - b.y) / d.d)), r = vpRect(), cx = (a.x + b.x) / 2 - r.left, cy = (a.y + b.y) / 2 - r.top, ox = d.mx - r.left, oy = d.my - r.top; view.x = cx - (ox - d.vx) * nz / d.z; view.y = cy - (oy - d.vy) * nz / d.z; view.z = nz; view.set = true; applyView(); return; }
      if (d.k === 'pan') { if (Math.hypot(e.clientX - d.sx, e.clientY - d.sy) > 3) d.moved = true; view.x = d.vx + e.clientX - d.sx; view.y = d.vy + e.clientY - d.sy; view.set = true; applyView(); return; }
      if (d.k === 'conn') { if (Math.hypot(e.clientX - d.sx, e.clientY - d.sy) > 6) d.moved = true; if (!d.moved) return; var a2 = node(d.from), w = toWorld(e.clientX, e.clientY), x1 = a2.x + W / 2, y1 = a2.y + (st.h[a2.id] || 96); tmp.setAttribute('d', 'M' + x1 + ' ' + y1 + ' C' + x1 + ' ' + (y1 + 60) + ' ' + w[0] + ' ' + (w[1] - 60) + ' ' + w[0] + ' ' + w[1]); tmp.style.display = 'block'; var hit = document.elementFromPoint(e.clientX, e.clientY), hn = hit && hit.closest && hit.closest('.fn'); $$('.fn.is-hover', el.nodes).forEach(function (x) { x.classList.remove('is-hover'); }); if (hn && hn.dataset.id !== d.from) hn.classList.add('is-hover'); return; }
      if (d.k === 'node') { if (!d.did) { if (Math.hypot(e.clientX - d.sx, e.clientY - d.sy) < 5) return; d.did = true; snap(); el.vp.classList.add('is-drag'); } var w2 = toWorld(e.clientX, e.clientY), n = node(d.id); n.x = Math.round((w2[0] - d.off[0]) / 8) * 8; n.y = Math.round((w2[1] - d.off[1]) / 8) * 8; var dd = el.nodes.querySelector('[data-id="' + n.id + '"]'); if (dd) { dd.style.left = n.x + 'px'; dd.style.top = n.y + 'px'; } drawEdges(); miniSoon(); }
    });
    function endPtr(e) {
      if (!st.pointers[e.pointerId]) return; var d = st.drag; delete st.pointers[e.pointerId]; try { el.vp.releasePointerCapture(e.pointerId); } catch (x) { } if (d && d.k === 'pinch') { if (Object.keys(st.pointers).length < 2) { st.drag = null; saveSoon(); } return; }
      st.drag = null; el.vp.classList.remove('is-pan', 'is-drag'); if (!d) return;
      if (d.k === 'pan') { if (d.empty && !d.moved && st.tool !== 'hand') select(null); else saveSoon(); }
      else if (d.k === 'edge') select(d.id);
      else if (d.k === 'node') { if (d.did) saveSoon(); else select(d.id); }
      else if (d.k === 'conn') {
        tmp.style.display = 'none'; st.link = null; $$('.fn.is-hover', el.nodes).forEach(function (x) { x.classList.remove('is-hover'); });
        if (!d.moved) { classes(); select(d.from); setTimeout(function () { addMenu(d.anchor, node(d.from)); }, 0); return; }
        var hit = document.elementFromPoint(e.clientX, e.clientY), hn = hit && hit.closest && hit.closest('.fn');
        if (hn && hn.dataset.id !== d.from) { connect(d.from, hn.dataset.id); } else if (!hn) { var w = toWorld(e.clientX, e.clientY); setTimeout(function () { addMenu(d.anchor, node(d.from), [Math.round((w[0] - W / 2) / 8) * 8, Math.round(w[1] / 8) * 8]); }, 0); }
        classes();
      }
    }
    el.vp.addEventListener('pointerup', endPtr); el.vp.addEventListener('pointercancel', endPtr);
    el.vp.addEventListener('wheel', function (e) { e.preventDefault(); var f = e.deltaMode === 1 ? 16 : 1; if (e.ctrlKey || e.metaKey) { var r = vpRect(); zoomAt(view.z * Math.exp(-e.deltaY * f * 0.01), e.clientX - r.left, e.clientY - r.top); } else { view.x -= e.deltaX * f; view.y -= e.deltaY * f; view.set = true; applyView(); saveSoon(); } }, { passive: false });
    el.vp.addEventListener('contextmenu', function (e) { e.preventDefault(); });
    el.vp.addEventListener('keydown', function (e) { if (e.key === 'Enter' && e.target.classList && e.target.classList.contains('fn')) { e.preventDefault(); select(e.target.dataset.id); } });
    function editNote(id) {
      var d = el.nodes.querySelector('[data-note="' + id + '"]'), n = node(id); if (!d || !n) return; st.editing = id; d.contentEditable = 'plaintext-only'; if (d.contentEditable !== 'plaintext-only') d.contentEditable = 'true'; d.classList.add('is-edit'); d.focus(); var r = document.createRange(); r.selectNodeContents(d); var s = getSelection(); s.removeAllRanges(); s.addRange(r);
      var done = function () { if (st.editing !== id) return; st.editing = null; d.onblur = null; var v = d.textContent.slice(0, 400); if (v !== n.text) { snap(); n.text = v; saveSoon(); } d.contentEditable = 'false'; d.classList.remove('is-edit'); d.textContent = n.text; if (!n.text.trim()) { map.nodes = map.nodes.filter(function (x) { return x !== n; }); st.sel = null; drawAll(); } el.vp.focus({ preventScroll: true }); };
      d.onkeydown = function (e) { e.stopPropagation(); if (e.key === 'Escape' || (e.key === 'Enter' && (e.ctrlKey || e.metaKey))) { e.preventDefault(); done(); } }; d.onblur = done;
    }

    /* keyboard */
    var onKey = function (e) {
      if (st.destroyed) return; if (document.querySelector('.modal.is-open')) return; var tg = e.target; if (tg && (tg.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(tg.tagName))) return; var k = e.key, c = e.ctrlKey || e.metaKey, lk = k.toLowerCase();
      if (k === ' ' && !c) { st.space = true; if (tg === el.vp || tg === document.body) e.preventDefault(); return; }
      if (c && lk === 'z') { e.preventDefault(); e.shiftKey ? redo() : undo(); return; } if (c && lk === 'y') { e.preventDefault(); redo(); return; }
      if (k === 'Escape') { if (st.tool !== 'select') setTool('select'); else select(null); P.closePop(); return; }
      if ((k === 'Delete' || k === 'Backspace') && st.sel) { e.preventDefault(); if (edgeOf(st.sel)) { snap(); map.edges = map.edges.filter(function (x) { return x.id !== st.sel; }); st.sel = null; drawAll(); closeInsp(); saveSoon(); } else delNode(st.sel); return; }
      if (k.indexOf('Arrow') === 0 && !st.sel) { e.preventDefault(); var s = e.shiftKey ? 200 : 60; view.x += k === 'ArrowLeft' ? s : k === 'ArrowRight' ? -s : 0; view.y += k === 'ArrowUp' ? s : k === 'ArrowDown' ? -s : 0; applyView(); saveSoon(); return; }
      if (k === 'Tab' && !c) { var ls = map.nodes.filter(function (n) { return n.k !== 'note' && matches(n); }).sort(function (a, b) { return a.y - b.y || a.x - b.x; }); if (!ls.length) return; var cur = ls.map(function (n) { return n.id; }).indexOf(st.sel), nx = ls[(cur + (e.shiftKey ? -1 : 1) + ls.length) % ls.length]; if (tg === el.vp || tg === document.body || (tg.classList && tg.classList.contains('fn'))) { e.preventDefault(); select(nx.id, true); var dd = el.nodes.querySelector('[data-id="' + nx.id + '"]'); if (dd) dd.focus({ preventScroll: true }); } return; }
      if (k === '?') { help(); return; } if (k === '0' && !c) { fit(); return; } if (k === '+' || k === '=') { zoomC(1.2); return; } if (k === '-') { zoomC(1 / 1.2); return; } if (c) return;
      if (lk === 'v') setTool('select'); else if (lk === 'h') setTool('hand'); else if (lk === 'n') { e.preventDefault(); addMenu($('#tf-add'), st.sel && node(st.sel) && node(st.sel).k !== 'note' ? node(st.sel) : null); } else if (lk === 's') { e.preventDefault(); addNode('note'); setTimeout(function () { editNote(st.sel); }, 20); } else if (lk === 'c') toggleCrit(); else if (lk === 'a') autoArrange();
    };
    document.addEventListener('keydown', onKey); document.addEventListener('keyup', function (e) { if (e.key === ' ') st.space = false; });
    function help() {
      var H = [['V / H', 'Select / pan'], ['N', 'Add a step after the selected one'], ['S', 'Sticky note'], ['A', 'Auto-arrange'], ['C', 'Critical path'], ['Tab', 'Next step'], ['Enter', 'Open the selected step'], ['Delete', 'Remove the selected step or link'], ['0', 'Fit everything'], ['+ / -', 'Zoom'], ['Ctrl + Z / Y', 'Undo / redo'], ['Esc', 'Cancel, deselect']];
      var m = P.modalShell('m-tfhelp', 'Keyboard shortcuts', 'The whole map works without a mouse.', '<dl class="wb-keys">' + H.map(function (h) { return '<div><dt>' + h[1] + '</dt><dd><kbd>' + esc(h[0]) + '</kbd></dd></div>'; }).join('') + '</dl><div class="foot"><button type="button" class="btn btn--dark" data-act="close">Close</button></div>'); m.addEventListener('click', function (e) { if (e.target.closest('[data-act="close"]')) P.closeOverlay(); }); P.openOverlay(m, '[data-act="close"]');
    }
    function setTool(t) { st.tool = t; $$('#tf-tools [data-tool]').forEach(function (b) { b.setAttribute('aria-pressed', b.dataset.tool === t); }); el.vp.classList.toggle('is-hand', t === 'hand'); }
    function toggleCrit() { if (!map.crit && !critical().length) { P.toast('Link two or more unfinished steps to see the critical path.'); return; } map.crit = !map.crit; classes(); $('#tf-crit').setAttribute('aria-pressed', map.crit); if (map.crit) P.toast('Critical path: ' + critical().length + ' steps in a row. A delay here delays the whole map.'); saveSoon(); }
    function autoArrange() { snap(); layout(map); drawAll(); fit(); saveSoon(); P.toast('Map arranged.'); }

    /* workload + activity */
    function panel() {
      if (st.tab === 'activity') {
        el.act.innerHTML = '<div class="tm-ai"><h2>Activity</h2><p>Recent changes made from this map.</p>' + (map.activity.length ? '<ol class="tm-al">' + map.activity.map(function (a) { return '<li>' + P.avatar(a.by, 32) + '<div><p><b>' + esc(nm(a.by)) + '</b> ' + esc(a.text) + '</p><small>' + esc(ago(a.ts)) + '</small></div></li>'; }).join('') + '</ol>' : '<div class="tm-empty"><h2>No activity yet</h2><p>Moving a step, linking tasks or approving a request shows up here.</p><button type="button" class="btn btn--dark" data-tab="map">Back to the map</button></div>') + '</div>'; return;
      }
      var rows = members().map(function (id) { var mine = map.nodes.filter(function (n) { return n.k === 'task' && info(n).who === id; }), dn = mine.filter(function (n) { return info(n).status === 'done'; }).length, late = mine.filter(function (n) { var s = info(n); return s.status !== 'done' && s.due < 0; }).length, ap = map.nodes.filter(function (n) { return n.k === 'approval' && n.who === id && n.state !== 'approved'; }).length, all = P.tasks().filter(function (t) { return t.who === id && t.status !== 'done'; }).length; return { id: id, n: mine.length, dn: dn, late: late, ap: ap, all: all }; });
      var un = map.nodes.filter(function (n) { return n.k === 'task' && !info(n).who; }).length, mx = Math.max.apply(null, rows.map(function (r) { return r.all; }).concat([1]));
      el.act.innerHTML = '<div class="tm-ai tm-ai--w"><h2>Workload</h2><p>Who is carrying what on this map, next to everything else on their plate across ProTask.</p><div class="tf-wl">' + rows.map(function (r) { return '<div class="tf-wr">' + P.avatar(r.id, 36) + '<div class="tf-wn"><b>' + esc(nm(r.id)) + '</b><small>' + r.n + (r.n === 1 ? ' step on this map' : ' steps on this map') + ' · ' + r.dn + ' done' + (r.late ? ' · <span class="tm-lt">' + r.late + ' overdue</span>' : '') + (r.ap ? ' · ' + r.ap + ' approval' + (r.ap > 1 ? 's' : '') + ' waiting' : '') + '</small><span class="tf-wb" role="img" aria-label="' + r.all + ' open tasks in total"><u style="width:' + Math.round(r.all / mx * 100) + '%;' + (r.all >= 7 ? 'background:#c62828' : '') + '"></u></span></div><span class="tf-wt"><b>' + r.all + '</b> open' + (r.all >= 7 ? '<em>Heavy load</em>' : '') + '</span></div>'; }).join('') + '</div>' + (un ? '<p class="wb-note">' + un + (un === 1 ? ' task has' : ' tasks have') + ' nobody assigned.</p>' : '') + '</div>';
    }
    function setTab(t) { st.tab = t; $$('[data-tab]', page).forEach(function (b) { if (b.getAttribute('role') === 'tab') b.setAttribute('aria-selected', b.dataset.tab === t); }); var m = t === 'map'; el.act.hidden = m; el.vp.hidden = !m; if (m) { var ok = st.sel && (node(st.sel) || edgeOf(st.sel)); el.insp.hidden = !ok; el.tm.classList.toggle('has-insp', !!ok); if (ok) inspector(); setTimeout(applyView, 0); } else { el.insp.hidden = true; el.tm.classList.remove('has-insp'); panel(); } }

    /* header wiring */
    page.addEventListener('click', function (e) {
      var tb = e.target.closest('[data-tab]'); if (tb) { setTab(tb.dataset.tab); return; } var w = e.target.closest('[data-who]'); if (w) { st.who = w.dataset.who; chips(); classes(); return; }
      var t = e.target.closest('[data-tool]'); if (t) setTool(t.dataset.tool);
    });
    var ti = $('#tf-title'); ti.addEventListener('change', function () { var v = ti.value.replace(/\s+/g, ' ').trim(); if (!v) { ti.value = map.title; P.toast('A map needs a name.'); return; } map.title = v; document.title = v + ' · Task map · ProTask'; log('renamed the map to “' + v + '”'); saveSoon(); P.renderSidebar(); });
    ti.addEventListener('keydown', function (e) { e.stopPropagation(); if (e.key === 'Enter') ti.blur(); });
    $('#tf-proj').addEventListener('click', function () { var b = this, pop = P.openPop(b, P.DATA.projects.map(function (p) { return '<button type="button" role="menuitemradio" aria-checked="' + (p.id === map.p) + '" data-p="' + p.id + '"><i class="wb-dot" style="background:' + p.color + '"></i>' + esc(p.name) + '</button>'; }).join('')); pop.addEventListener('click', function (ev) { var x = ev.target.closest('[data-p]'); if (x) { P.closePop(); map.p = x.dataset.p; log('moved the map to ' + proj().name); flush(); location.reload(); } }); });
    $('#tf-add').addEventListener('click', function () { var b = st.sel && node(st.sel); addMenu(this, b && b.k !== 'note' ? b : null); });
    $('#tf-note').addEventListener('click', function () { addNode('note'); setTimeout(function () { editNote(st.sel); }, 20); }); $('#tf-crit').addEventListener('click', toggleCrit); $('#tf-undo').addEventListener('click', undo); $('#tf-redo').addEventListener('click', redo); $('#tf-auto').addEventListener('click', autoArrange);
    $('#tf-real').addEventListener('click', function () { var ph = map.nodes.filter(function (n) { return n.k === 'task' && !n.taskId; }); if (!ph.length) return; snap(); ph.forEach(function (n) { realize(map, n, true); }); P.saveTasks(); P.renderSidebar(); log('created ' + ph.length + ' real tasks in ' + proj().name); drawAll(); saveSoon(); P.toast(ph.length + ' tasks created in ' + proj().name + '. They are on the Board now.'); });
    $('#tf-zi').addEventListener('click', function () { zoomC(1.25); }); $('#tf-zo').addEventListener('click', function () { zoomC(0.8); }); $('#tf-fit').addEventListener('click', fit); el.zv.addEventListener('click', function () { var r = vpRect(); zoomAt(1, r.width / 2, r.height / 2); });
    $('#tf-fs').addEventListener('click', function () { var on = el.tm.classList.toggle('tm--full'); this.setAttribute('aria-pressed', on); this.setAttribute('aria-label', on ? 'Exit full screen' : 'Full screen'); try { if (on && document.documentElement.requestFullscreen) document.documentElement.requestFullscreen().catch(function () { }); else if (!on && document.fullscreenElement) document.exitFullscreen(); } catch (x) { } setTimeout(applyView, 60); });
    document.addEventListener('fullscreenchange', function () { if (!document.fullscreenElement && el.tm.classList.contains('tm--full')) { el.tm.classList.remove('tm--full'); $('#tf-fs').setAttribute('aria-pressed', 'false'); applyView(); } });
    $('#tf-more').addEventListener('click', function () {
      var pop = P.openPop(this, '<button type="button" role="menuitem" data-m="star">' + (map.star ? 'Remove the star' : 'Star this map') + '</button><button type="button" role="menuitem" data-m="mini">Minimap <span>' + (map.mini ? 'On' : 'Off') + '</span></button><button type="button" role="menuitem" data-m="dup">Duplicate the map</button><button type="button" role="menuitem" data-m="export">Export as JSON</button><button type="button" role="menuitem" data-m="help">Keyboard shortcuts <kbd>?</kbd></button><button type="button" role="menuitem" data-m="del">Delete the map</button>', { align: 'right' });
      pop.addEventListener('click', function (ev) { var b = ev.target.closest('[data-m]'); if (!b) return; P.closePop(); var k = b.dataset.m; if (k === 'star') { map.star = !map.star; saveSoon(); P.toast(map.star ? 'Starred.' : 'Star removed.'); } else if (k === 'mini') { map.mini = !map.mini; el.mini.style.display = map.mini ? '' : 'none'; saveSoon(); } else if (k === 'help') help(); else if (k === 'del') confirmDelete(map); else if (k === 'dup') { flush(); var c = cleanMap(JSON.parse(JSON.stringify(map))); c.id = uid(); c.title = map.title + ' (copy)'; c.updated = Date.now(); load().maps.push(c); persist(); location.href = 'taskmap.html?m=' + c.id; } else if (k === 'export') { var blob = new Blob([JSON.stringify({ title: map.title, project: proj().name, steps: map.nodes.map(function (n) { return { kind: n.k, title: stepTitle(n), status: n.k === 'task' ? info(n).status : undefined, assignee: n.k === 'task' ? info(n).who : n.who }; }), links: map.edges }, null, 2)], { type: 'application/json' }), a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = 'task-map-' + map.title.toLowerCase().replace(/[^a-z0-9]+/g, '-') + '.json'; document.body.appendChild(a); a.click(); a.remove(); setTimeout(function () { URL.revokeObjectURL(a.href); }, 500); P.toast('Map exported.'); } });
    });
    $('#tf-share').addEventListener('click', function () {
      var url = location.origin + location.pathname.replace(/[^/]*$/, '') + 'taskmap.html?m=' + map.id;
      var m = P.modalShell('m-tfshare', 'Share “' + esc(map.title) + '”', 'Choose what each member of ' + esc(proj().name) + ' can do.', '<div class="wb-mem">' + members().map(function (id) { var mm = P.M(id); if (!mm) return ''; var own = id === P.me(); return '<div>' + P.avatar(id, 30) + '<span><b>' + esc(mm.name) + (own ? ' (you)' : '') + '</b><small>' + esc(mm.role) + '</small></span>' + (own ? '<em>Owner</em>' : '<select data-share="' + id + '" aria-label="Access for ' + esc(mm.name) + '"><option value="edit"' + (map.share[id] !== 'view' ? ' selected' : '') + '>Can edit</option><option value="view"' + (map.share[id] === 'view' ? ' selected' : '') + '>Can view</option></select>') + '</div>'; }).join('') + '</div><div class="fld"><label for="ts-l">Link</label><div class="wb-copy"><input id="ts-l" readonly value="' + esc(url) + '"><button type="button" class="btn btn--dark" data-c="1">Copy link</button></div></div><p class="wb-note">Today the map lives in this browser only. When the backend arrives, teammates will see your changes the moment you make them.</p><div class="foot"><button type="button" class="btn btn--line" data-act="close">Done</button></div>');
      m.addEventListener('change', function (e) { var s = e.target.closest('[data-share]'); if (s) { map.share[s.dataset.share] = s.value; log('set ' + nm(s.dataset.share) + ' to “' + (s.value === 'view' ? 'can view' : 'can edit') + '”'); flush(); P.toast(nm(s.dataset.share) + ': ' + (s.value === 'view' ? 'can view' : 'can edit') + '.'); } });
      m.addEventListener('click', function (e) { if (e.target.closest('[data-act="close"]')) P.closeOverlay(); if (e.target.closest('[data-c]')) { var i = $('#ts-l', m); i.select(); (navigator.clipboard ? navigator.clipboard.writeText(i.value) : Promise.reject()).then(function () { P.toast('Link copied.'); }, function () { try { document.execCommand('copy'); P.toast('Link copied.'); } catch (x) { P.toast('Select the link and press Ctrl+C.'); } }); } }); P.openOverlay(m, '[data-c]');
    });
    window.addEventListener('resize', function () { if (!st.destroyed) applyView(); }); window.addEventListener('pagehide', function () { if (!st.saved) flush(); });

    /* live sync: tasks changed anywhere in ProTask appear here at once */
    function pulse(msg) { var lp = el.live; lp.classList.add('is-pulse'); lp.textContent = msg; clearTimeout(st.pt); st.pt = setTimeout(function () { lp.classList.remove('is-pulse'); lp.textContent = 'Live'; }, 3000); }
    function refreshTasks() {
      var raw; try { raw = JSON.parse(localStorage.getItem(TKEY)); } catch (x) { return; } if (!Array.isArray(raw)) return;
      var before = {}; map.nodes.forEach(function (n) { if (n.k === 'task' || n.k === 'approval') before[n.id] = sigOf(n); });
      var T = P.tasks(); T.length = 0; raw.forEach(function (x) { T.push(x); });
      var changed = []; map.nodes.forEach(function (n) { if ((n.k === 'task' || n.k === 'approval') && before[n.id] !== sigOf(n)) changed.push(n); });
      drawAll(); if (changed.length) { changed.forEach(function (n) { st.fresh[n.id] = 1; }); classes(); setTimeout(function () { st.fresh = {}; classes(); }, 3200); pulse(changed.length === 1 ? 'Updated: ' + stepTitle(changed[0]).slice(0, 22) : changed.length + ' tasks updated'); say(changed.length + ' task' + (changed.length > 1 ? 's' : '') + ' updated'); }
      else if (T.length) { pulse('Synced'); }
    }
    window.addEventListener('storage', function (e) {
      if (e.key === TKEY) refreshTasks();
      else if (e.key === KEY && !st.drag && !st.editing) { var old = map.id; load(true); var nm2 = getMap(old); if (nm2) { map = nm2; view = map.view; drawAll(); pulse('Map updated'); } }
    });
    window.addEventListener('focus', function () { if (!st.destroyed) refreshTasks(); });

    /* boot */
    if (!map.mini) el.mini.style.display = 'none'; drawAll(); syncHist(); setSaved(true);
    requestAnimationFrame(function () { drawNodes(); if (!view.set) fit(); else applyView(); });
  }
})();
