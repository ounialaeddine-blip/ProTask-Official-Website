/* =========================================================
   ProTask app – shell + three dashboards (home, project, board)
   Needs js/app-data.js first. Vanilla JS, no build step.
   Sections: 1 helpers  2 store  3 shell  4 overlays  5 Home  6 Project  7 Board  8 start
   ========================================================= */
function ptMain() {
  'use strict';

  /* ---------- 1. Helpers ---------- */
  /* Our own icon set (icons/sprite.svg, injected by js/app-icons.js). Left = name used in this file, right = icon id in the sprite. */
  var ICONS = {
    home: 'dashboard', tasks: 'task', inbox: 'notifications', bell: 'notifications', chat: 'chat', calendar: 'due-date', clock: 'due-date',
    folder: 'drive', file: 'drive', users: 'members', plus: 'plus', search: 'search', help: 'info', send: 'arrow-right', arrow: 'arrow-right',
    template: 'project', reports: 'activity-log', list: 'activity-log', settings: 'settings', logout: 'logout', down: 'chevron-down',
    right: 'chevron-right', filter: 'filter', share: 'export', more: 'more', flag: 'priority', board: 'kanban', sparkle: 'sparkle',
    clip: 'link', comment: 'comments', check: 'check', panel: 'menu', menu: 'menu', close: 'close', userplus: 'invite', alert: 'warning',
    grid: 'dashboard', trash: 'delete', profile: 'profile', project: 'project', health: 'health-score', atrisk: 'at-risk', ai: 'ai-summary', label: 'label', drag: 'drag'
  };
  function icon(n, s) {
    s = s || 20;
    return '<svg class="ic" width="' + s + '" height="' + s + '" aria-hidden="true"><use href="#i-' + (ICONS[n] || n) + '"/></svg>';
  }
  function esc(s) { return String(s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function $(sel, root) { return (root || document).querySelector(sel); }
  function $$(sel, root) { return Array.prototype.slice.call((root || document).querySelectorAll(sel)); }
  function M(id) { return DATA.members.filter(function (m) { return m.id === id; })[0] || { id: id, name: id || 'Unassigned', color: '#98a2b3', role: '' }; }
  function P(id) { return DATA.projects.filter(function (p) { return p.id === id; })[0]; }
  function initialsFL(n) { var w = n.trim().split(/\s+/).filter(Boolean); return ((w[0] || 'A')[0] + (w.length > 1 ? w[w.length - 1][0] : '')).toUpperCase(); }
  function initials(n) { return n.replace(/\./g, '').split(' ').map(function (w) { return w[0]; }).join('').slice(0, 2).toUpperCase(); }
  var sv = { profile: { full: 'Ala eddine Ouni', display: 'Ala', role: 'Project lead', loc: '', bio: 'Engineering student building ProTask.', photo: '' }, pr: { lang: 'en', theme: 'light', accent: 'purple', wk: 'mon', from: '09:00', to: '17:00', days: [1, 1, 1, 1, 1, 0, 0], dense: false, ids: true }, pv: { ai: false }, pj: {}, nt: { a: { assign: true, due: true, comment: true, status: false, msg: true, invite: true }, lead: '1d', e: { digest: 'mon9', assign: true, updates: false } } };
  function avatar(id, size) {
    var m = M(id); size = size || 28;
    if (id === DATA.me) { m = { id: m.id, name: sv.profile.full || m.name, color: m.color }; if (sv.profile.photo) return '<span class="avatar" title="' + esc(m.name) + '" style="width:' + size + 'px;height:' + size + 'px;background:' + m.color + '"><img src="' + sv.profile.photo + '" alt=""></span>'; }
    return '<span class="avatar" title="' + esc(m.name) + '" style="width:' + size + 'px;height:' + size + 'px;background:' + m.color + ';font-size:' + Math.round(size * 0.38) + 'px">' + esc(id === DATA.me ? initialsFL(m.name) : initials(m.name)) + (m.noPhoto ? '' : '<img src="images/members/' + m.id + '.jpg" alt="" loading="lazy" onerror="var e=[\'png\',\'webp\',\'jpeg\'],i=+this.dataset.i||0;if(i<e.length){this.dataset.i=i+1;this.src=this.src.slice(0,this.src.lastIndexOf(\'.\'))+\'.\'+e[i]}else this.remove()">') + '</span>';
  }
  function stack(ids, max, size) {
    max = max || 4;
    var h = ids.slice(0, max).map(function (i) { return avatar(i, size || 28); }).join('');
    if (ids.length > max) h += '<span class="avatar more" style="width:' + (size || 28) + 'px;height:' + (size || 28) + 'px">+' + (ids.length - max) + '</span>';
    return '<span class="stack">' + h + '</span>';
  }
  var STATUS = {
    todo: { n: 'To do', c: '#9a9aa6' },
    progress: { n: 'In progress', c: '#6647f0' },
    review: { n: 'Review', c: '#e0a000' },
    done: { n: 'Done', c: '#078d3b' }
  };
  var ORDER = ['todo', 'progress', 'review', 'done'];
  function dueLabel(t) {
    if (t.status === 'done') return 'Done';
    var d = t.due;
    if (d === 0) return 'Today';
    if (d === 1) return 'Tomorrow';
    if (d > 1) return 'In ' + d + ' days';
    return Math.abs(d) + (d === -1 ? ' day late' : ' days late');
  }
  function isLate(t) { return t.status !== 'done' && t.due < 0; }
  function dateOf(off) { var d = new Date(); d.setHours(0, 0, 0, 0); d.setDate(d.getDate() + off); return d; }
  function ymd(d) { return d.getFullYear() + '-' + (d.getMonth() + 1) + '-' + d.getDate(); }
  var MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  function spark(points, color, w, h) {
    w = w || 84; h = h || 32;
    var max = Math.max.apply(null, points), min = Math.min.apply(null, points), rng = (max - min) || 1;
    var step = w / (points.length - 1);
    var pts = points.map(function (v, i) { return (i * step).toFixed(1) + ',' + (h - 3 - ((v - min) / rng) * (h - 8)).toFixed(1); }).join(' ');
    return '<svg class="spark" width="' + w + '" height="' + h + '" viewBox="0 0 ' + w + ' ' + h + '" aria-hidden="true"><polyline points="' + pts + '" fill="none" stroke="' + color + '" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/></svg>';
  }
  function bar(pct, color) { return '<div class="bar" role="progressbar" aria-valuenow="' + pct + '" aria-valuemin="0" aria-valuemax="100"><i style="width:' + pct + '%;' + (color ? 'background:' + color : '') + '"></i></div>'; }

  /* ---------- 2. Store ---------- */
  var KEY = 'protask.tasks.v2', KEY_READ = 'protask.inbox.read', KEY_COL = 'protask.sidebar';
  var tasks;
  try { tasks = JSON.parse(localStorage.getItem(KEY)); } catch (e) { tasks = null; }
  if (!Array.isArray(tasks)) tasks = JSON.parse(JSON.stringify(DATA.tasks));
  function save() { try { localStorage.setItem(KEY, JSON.stringify(tasks)); } catch (e) {} }
  var readIds = [];
  try { readIds = JSON.parse(localStorage.getItem(KEY_READ)) || []; } catch (e) {}
  function isUnread(i) { return i.unread && readIds.indexOf(i.id) < 0; }
  function inboxOn() { var a = sv.nt.a; return DATA.inbox.filter(function (i) { return i.type === 'assigned' ? a.assign : (i.type === 'comment' || i.type === 'mention') ? a.comment : true; }); }
  function unreadCount() { if (ctx.page === 'chat' || ctx.page === 'channel' || /^(schedule|join)-call$/.test(ctx.page)) return notifUnread(); return inboxOn().filter(isUnread).length; }
  function tasksOf(p) { return p === 'all' ? tasks : tasks.filter(function (t) { return t.p === p; }); }
  function open(ts) { return ts.filter(function (t) { return t.status !== 'done'; }); }
  function stats(ts) {
    var o = open(ts);
    return {
      total: ts.length,
      done: ts.length - o.length,
      progress: ts.filter(function (t) { return t.status === 'progress' || t.status === 'review'; }).length,
      due: o.filter(function (t) { return t.due >= 0 && t.due <= 7; }).length,
      late: o.filter(function (t) { return t.due < 0; }).length,
      pct: ts.length ? Math.round((ts.length - o.length) / ts.length * 100) : 0
    };
  }
  /* Health score, CdC formula: 100 - 50R - 30A - 20C */
  function health(ts) {
    var o = open(ts);
    if (!o.length) return { score: 100, R: 0, A: 0, C: 0, atRisk: [], over: [] };
    var late = o.filter(function (t) { return t.due < 0; });
    var risk = o.filter(function (t) { return t.due <= 2 && t.upd >= 3; });
    var per = {};
    o.forEach(function (t) { per[t.who] = (per[t.who] || 0) + 1; });
    var ids = Object.keys(per), avg = o.length / ids.length;
    var over = ids.filter(function (i) { return per[i] > 8 || per[i] > 1.5 * avg; });
    var R = late.length / o.length, A = risk.length / o.length, C = over.length / ids.length;
    return { score: Math.max(0, Math.round(100 - 50 * R - 30 * A - 20 * C)), R: R, A: A, C: C, late: late, atRisk: risk, over: over };
  }
  function reading(s) { return s >= 70 ? { t: 'On track', c: '#078d3b', b: 'b-green' } : s >= 45 ? { t: 'To watch', c: '#d98a00', b: 'b-amber' } : { t: 'At risk', c: '#c62a2f', b: 'b-red' }; }
  function firstName() {
    var n = '';
    try { var pr = JSON.parse(localStorage.getItem('protask.profile')); n = pr && (pr.displayName || pr.display || pr.name) || ''; } catch (e) {}
    if (!n) { try { n = sessionStorage.getItem('protask.name') || ''; } catch (e) {} }
    return (n || M(DATA.me).name).split(' ')[0];
  }

  /* ---------- 3. Shell ---------- */
  var root, pageEl, shell, ctx = { page: 'home', p: 'p1' };
  var qs = new URLSearchParams(location.search);
  var LOGO = 'images/logo-mark.svg'; /* mark shown at the top of the rail; put your white version here if you prefer */

  function railHTML() {
    var unread = unreadCount();
    var it = function (ic, label, o) {
      o = o || {};
      var tag = o.href ? 'a href="' + o.href + '"' : 'button type="button"';
      return '<' + tag + ' class="rail-i ' + (o.cls ? o.cls + ' ' : '') + (o.on ? 'is-active' : '') + '" ' + (o.act ? 'data-act="' + o.act + '"' : '') + ' ' + (o.msg ? 'data-msg="' + o.msg + '"' : '') + ' title="' + label + '"><span class="rail-ic">' + icon(ic, 22) + (o.dot ? '<i class="rail-dot"></i>' : '') + '</span><span>' + label + '</span></' + (o.href ? 'a' : 'button') + '>';
    };
    return '<a class="rail-logo" href="index.html" aria-label="ProTask home"><img src="' + LOGO + '" alt=""></a>' +
      it('home', 'Home', { href: 'dashboard.html', on: ctx.page === 'home' }) +
      it('tasks', 'My tasks', { href: 'board.html?p=all&mine=1', on: !!ctx.mine }) +
      it('calendar', 'Planner', { href: 'planner.html', on: ctx.page === 'planner' }) +
      it('inbox', 'Inbox', { act: 'inbox', dot: unread > 0 }) +
      it('chat', 'Chat', { href: 'chat.html', on: ctx.page === 'chat' || ctx.page === 'channel' || /^(schedule|join)-call$/.test(ctx.page), dot: chatUnread() > 0 }) +
      it('folder', 'Files', { href: 'files.html', on: /^(files|connections|connect|upload)$/.test(ctx.page) }) +
      '<button type="button" class="rail-i rail-more ' + (/^(whiteboard|taskmap|reports)/.test(ctx.page) ? 'is-active' : '') + '" data-act="more" data-pop aria-haspopup="menu" title="More"><span class="rail-ic">' + icon('apps', 22) + '</span><span>More</span></button>' +
      '<div class="rail-sp"></div>' +
      it('userplus', 'Invite', { act: 'invite' }) +
      it('settings', 'Settings', { href: 'settings.html', on: ctx.page === 'settings' }) +
      '<button class="rail-me" type="button" data-act="profile" data-pop aria-haspopup="menu" aria-label="Your account">' + avatar(DATA.me, 38) + '<i class="st online"></i></button>';
  }
  /* Pages that cannot be drawn before the first project exists. */
  function needsProject() { return !DATA.projects.length && /^(project|chat|channel|files|upload|reports.*|schedule-call|join-call|waiting|live-call|call-summary|join-failed)$/.test(ctx.page); }
  function emptyButton(act, label) { return '<button class="btn btn--dark" type="button" data-act="' + act + '">' + icon('plus', 18) + label + '</button>'; }
  function renderNoProject() {
    pageEl.innerHTML = PTEmpty('project', 'Start with a project', 'Your tasks, chats, calls, files and reports live inside a project.', emptyButton('newproject', 'New project'));
  }
  function panelHTML() {
    if (needsProject()) return '<div class="pn-head"><h2>ProTask</h2></div><div class="pn-scroll"><div class="pn-m"><a class="pn-i" href="dashboard.html">' + icon('home', 18) + '<span class="pn-l">Home</span></a></div></div>';
    if (ctx.page === 'planner') return plannerPanelHTML();
    if (ctx.page === 'settings') return settingsPanelHTML();
    if (/^(files|connections|connect|upload)$/.test(ctx.page)) return filesPanelHTML();
    if (/^reports/.test(ctx.page)) return rpPanelHTML();
    if (ctx.page === 'whiteboard') return window.PTWB.panel();
    if (ctx.page === 'taskmap') return window.PTTM.panel();
    if (/^(schedule|join)-call$/.test(ctx.page)) return chatPanelHTML();
    if (ctx.page === 'channel') return (chanById(ctx.c) || {}).type === 'dm' ? dmPanelHTML() : chatPanelHTML();
    var unread = unreadCount(), onProject = ctx.page === 'project' || ctx.page === 'chat' || (ctx.page === 'board' && !ctx.mine);
    var priorities = open(tasks).filter(function (t) { return t.who === DATA.me && t.due <= 0; }).length;
    var row = function (ic, label, o) {
      o = o || {};
      var tag = o.href ? 'a href="' + o.href + '"' : 'button type="button"';
      return '<' + tag + ' class="pn-i ' + (o.on ? 'is-active' : '') + '" ' + (o.act ? 'data-act="' + o.act + '"' : '') + ' ' + (o.msg ? 'data-msg="' + o.msg + '"' : '') + '>' + (o.lead || icon(ic, 18)) + '<span class="pn-l">' + label + '</span>' + (o.badge ? '<span class="sb-badge">' + o.badge + '</span>' : '') + (o.count !== undefined ? '<small>' + o.count + '</small>' : '') + '</' + (o.href ? 'a' : 'button') + '>';
    };
    var title = ctx.page === 'home' ? 'Home' : (ctx.page === 'chat' ? 'Chat' : (ctx.mine ? 'My tasks' : 'Projects'));
    var h = '<div class="pn-head"><h2>' + esc(title) + '</h2><button class="btn btn--dark" type="button" data-act="newtask">' + icon('plus', 16) + 'Create</button></div>' +
      '<div class="pn-scroll">' +
      '<div class="pn-m">' + row('home', 'Home', { href: 'dashboard.html', on: ctx.page === 'home' }) + row('calendar', 'Planner', { href: 'planner.html' }) + row('folder', 'Files', { href: 'files.html' }) + row('reports', 'Reports', { act: 'toast', msg: 'Reports are planned after the dashboards.' }) + '</div>' +
      row('ai', 'Ask ProTask AI', { act: 'toast', msg: 'The AI box is on your Home dashboard (preview).' }) +
      row('inbox', 'Inbox', { act: 'inbox', badge: unread || '' }) +
      row('tasks', 'My tasks', { href: 'board.html?p=all&mine=1', on: !!ctx.mine }) +
      row('chat', 'Chat', { href: 'chat.html', on: ctx.page === 'chat', badge: chatUnread() || '' }) +
      '<div class="pn-h"><span>Projects</span><button type="button" data-act="newproject" aria-label="New project">' + icon('plus', 16) + '</button></div>';
    DATA.projects.forEach(function (p) {
      h += row('', esc(p.name), { href: 'project.html?p=' + p.id, on: onProject && ctx.p === p.id, lead: '<i class="pn-dot" style="background:' + p.color + '"></i>', count: open(tasksOf(p.id)).length });
    });
    h += row('plus', 'New project', { act: 'newproject' }) +
      '<div class="pn-h" id="pn-teams"><span>Teams</span><button type="button" data-act="' + (DATA.real ? 'newteam' : 'invite') + '" aria-label="' + (DATA.real ? 'New team' : 'Invite people') + '">' + icon(DATA.real ? 'plus' : 'userplus', 16) + '</button></div>';
    DATA.teams.forEach(function (t) { h += '<div class="pn-team">' + icon('users', 18) + '<span class="pn-l">' + esc(t.name) + '</span>' + stack(t.members, 3, 22) + '</div>'; });
    h += row('userplus', 'Invite people', { act: 'invite' }) +
      '<div class="pn-h"><span>Direct messages</span></div>';
    DATA.members.filter(function (m) { return m.id !== DATA.me; }).slice(0, 5).forEach(function (m) {
      h += '<a class="pn-i" href="channel.html?c=dm-' + m.id + '">' + avatar(m.id, 22) + '<span class="pn-l">' + esc(m.name) + (m.id === DATA.me ? ' <small style="margin:0">— You</small>' : '') + '</span><i class="st ' + m.status + '"></i></a>';
    });
    h += '</div><div class="pn-foot"><a class="prio" href="board.html?p=all&mine=1">' + icon('flag', 16) + priorities + ' Priorit' + (priorities === 1 ? 'y' : 'ies') + '</a></div>';
    return h;
  }
  function topbarHTML() {
    return '<button class="tb-menu icon-btn" type="button" data-act="menu" aria-label="Open menu">' + icon('menu') + '</button>' +
      '<button class="ws" type="button" data-act="ws" data-pop aria-haspopup="menu"><b>' + esc(DATA.workspace.initial) + '</b><span>' + esc(DATA.workspace.name) + '</span>' + icon('down', 16) + '</button>' +
      '<button class="icon-btn hide-m" type="button" data-act="toggle-panel" aria-label="Show or hide the side panel" title="Show or hide the side panel">' + icon('panel') + '</button>' +
      '<div class="search" role="search"><label class="sr" for="q">Search tasks, projects and people</label>' + icon('search', 18) +
      '<input id="q" type="search" placeholder="Search tasks, projects, people" autocomplete="off"><kbd>Ctrl K</kbd><div class="results" id="results" role="listbox"></div></div>' +
      '<div class="tb-right">' +
      '<button class="icon-btn hide-m" type="button" data-act="toast" data-msg="Help center is not built yet." aria-label="Help" title="Help">' + icon('help') + '</button>' +
      '<button class="icon-btn" type="button" data-act="inbox" aria-label="Notifications" title="Notifications">' + icon('bell') + '<span class="dot" id="bell-dot" ' + (unreadCount() ? '' : 'hidden') + '></span></button>' +
      '<button class="btn btn--dark" type="button" data-act="newtask">' + icon('plus', 18) + '<span class="t">New task</span></button></div>';
  }
  function buildShell() {
    root.innerHTML = '<div class="shell' + (collapsed() ? ' is-collapsed' : '') + '"><nav class="rail" id="rail" aria-label="Main navigation"></nav><div class="shell-r"><header class="topbar" id="topbar"></header>' +
      '<div class="body"><aside class="panel" id="panel" aria-label="Workspace navigation"></aside><div class="sb-scrim" data-act="menu"></div><main class="page" id="page"></main></div></div></div>' +
      '<div class="scrim" id="scrim"></div><div class="toast" id="toast" role="status" aria-live="polite"></div>';
    shell = $('.shell', root); pageEl = $('#page');
    $('#topbar').innerHTML = topbarHTML();
    renderSidebar();
    bindSearch();
  }
  function collapsed() { try { return localStorage.getItem(KEY_COL) === '1'; } catch (e) { return false; } }
  /* Phones hide the rail, so the side menu also gets an "Apps" entry. */
  function addAppsLink() {
    var m = $('#panel .pn-m'), s = $('#panel .pn-scroll');
    if (!m && s) { s.insertAdjacentHTML('afterbegin', '<div class="pn-m"></div>'); m = s.firstChild; }
    if (m) m.insertAdjacentHTML('beforeend', '<button class="pn-i pn-apps" type="button" data-act="apps">' + icon('apps', 18) + '<span class="pn-l">Apps</span></button>');
  }
  function renderSidebar() { $('#rail').innerHTML = railHTML(); $('#panel').innerHTML = panelHTML(); addAppsLink(); var d = $('#bell-dot'); if (d) d.hidden = !unreadCount(); }

  function bindSearch() {
    var q = $('#q'), box = $('#results');
    function run() {
      var v = q.value.trim().toLowerCase();
      if (!v) { box.classList.remove('is-open'); return; }
      var out = '';
      DATA.projects.filter(function (p) { return p.name.toLowerCase().indexOf(v) > -1; }).forEach(function (p) {
        out += '<a href="project.html?p=' + p.id + '"><i class="sb-dot" style="background:' + p.color + '"></i>' + esc(p.name) + '<small>Project</small></a>';
      });
      tasks.filter(function (t) { return t.title.toLowerCase().indexOf(v) > -1; }).slice(0, 6).forEach(function (t) {
        out += '<a href="board.html?p=' + t.p + '">' + icon('tasks', 16) + esc(t.title) + '<small>' + esc(P(t.p).name) + '</small></a>';
      });
      DATA.members.filter(function (m) { return m.name.toLowerCase().indexOf(v) > -1; }).forEach(function (m) {
        out += '<a href="board.html?p=all&who=' + m.id + '">' + avatar(m.id, 22) + esc(m.name) + '<small>' + esc(m.role) + '</small></a>';
      });
      box.innerHTML = out || '<p class="empty">No result for “' + esc(q.value) + '”. Try a task, project or person.</p>';
      box.classList.add('is-open');
    }
    q.addEventListener('input', run);
    q.addEventListener('keydown', function (e) { if (e.key === 'Escape') { q.value = ''; box.classList.remove('is-open'); q.blur(); } });
    document.addEventListener('click', function (e) { if (!e.target.closest('.search')) box.classList.remove('is-open'); });
    document.addEventListener('keydown', function (e) { if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') { e.preventDefault(); q.focus(); } });
  }

  /* ---------- 4. Overlays ---------- */
  var toastTimer;
  function toast(msg) {
    var t = $('#toast'); t.textContent = msg; t.classList.add('is-open');
    clearTimeout(toastTimer); toastTimer = setTimeout(function () { t.classList.remove('is-open'); }, 2600);
  }
  var lastFocus = null, openEl = null;
  function openOverlay(el, focusSel) {
    lastFocus = document.activeElement; openEl = el;
    el.classList.add('is-open'); $('#scrim').classList.add('is-open');
    var f = focusSel && $(focusSel, el); if (f) setTimeout(function () { f.focus(); }, 30);
  }
  function closeOverlay() {
    if (!openEl) return;
    openEl.classList.remove('is-open'); $('#scrim').classList.remove('is-open'); openEl = null;
    if (lastFocus && lastFocus.focus) lastFocus.focus();
  }
  document.addEventListener('keydown', function (e) {
    if (e.key === 'Escape') { closePop(); closeOverlay(); }
    if (e.key === 'Tab' && openEl) {
      var f = $$('button,input,select,a[href]', openEl).filter(function (x) { return !x.disabled && x.offsetParent !== null; });
      if (!f.length) return;
      var first = f[0], last = f[f.length - 1];
      if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
      else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
    }
  });
  var popEl = null;
  function closePop() { if (popEl) { popEl.remove(); popEl = null; } }
  function openPop(anchor, html, opts) {
    closePop();
    opts = opts || {};
    popEl = document.createElement('div'); popEl.className = 'pop'; popEl.setAttribute('role', 'menu'); popEl.innerHTML = html;
    document.body.appendChild(popEl);
    var r = anchor.getBoundingClientRect(), w = popEl.offsetWidth, h = popEl.offsetHeight;
    var left = opts.align === 'right' ? r.right - w : r.left;
    left = Math.max(8, Math.min(left, innerWidth - w - 8));
    var top = opts.up ? r.top - h - 6 : r.bottom + 6;
    if (top + h > innerHeight - 8) top = Math.max(8, r.top - h - 6);
    popEl.style.left = left + scrollX + 'px'; popEl.style.top = top + scrollY + 'px';
    var f = $('button,a', popEl); if (f) f.focus();
    return popEl;
  }
  document.addEventListener('click', function (e) { if (popEl && !popEl.contains(e.target) && !e.target.closest('[data-pop]')) closePop(); });

  function modalShell(id, title, lead, body) {
    var m = document.getElementById(id);
    if (m) m.remove();
    m = document.createElement('div'); m.id = id; m.className = 'modal'; m.setAttribute('role', 'dialog'); m.setAttribute('aria-modal', 'true'); m.setAttribute('aria-labelledby', id + '-t');
    m.innerHTML = '<h2 id="' + id + '-t">' + title + '</h2><p class="lead">' + lead + '</p>' + body;
    root.appendChild(m); return m;
  }
  function fieldErr(f, msg) { var w = f.closest('.fld'); w.classList.toggle('err', !!msg); if (msg) w.querySelector('.msg-e').textContent = msg; }

  function newProjectModal(lead) {
    var m = modalShell('m-project', 'New project', lead || 'A project holds your tasks, files and people.',
      '<form novalidate><div class="fld"><label for="np-name">Project name</label><input id="np-name" maxlength="80" placeholder="e.g. Website launch"><span class="msg-e" role="alert"></span></div>' +
      '<div class="fld"><label for="np-desc">Description (optional)</label><input id="np-desc" maxlength="200"></div>' +
      '<div class="foot"><button type="button" class="btn btn--line" data-act="close">Cancel</button><button type="submit" class="btn btn--dark">Create project</button></div></form>');
    var form = $('form', m), name = $('#np-name', m), send = $('[type=submit]', m);
    name.addEventListener('input', function () { if (name.value.trim()) fieldErr(name, ''); });
    form.addEventListener('submit', function (e) {
      e.preventDefault();
      if (!name.value.trim()) { fieldErr(name, 'Give the project a name.'); name.focus(); return; }
      send.disabled = true;
      window.ProTaskApi.createProject({ name: name.value.trim(), description: $('#np-desc', m).value.trim() })
        .then(function () { location.href = 'dashboard.html'; })
        .catch(function (err) { send.disabled = false; fieldErr(name, err.message || 'The project was not created. Try again.'); });
    });
    openOverlay(m, '#np-name');
  }

  // The people of one project; everyone you work with when no single project is chosen.
  function peopleOf(pid) {
    var p = pid && pid !== 'all' && P(pid);
    return p ? DATA.members.filter(function (m) { return p.members.indexOf(m.id) > -1; }) : DATA.members;
  }

  function newTaskModal(pre) {
    pre = pre || {};
    if (!DATA.projects.length) { newProjectModal('Create your first project. Your tasks live inside it.'); return; }
    var projOpts = DATA.projects.map(function (p) { return '<option value="' + p.id + '"' + ((pre.p || (ctx.p !== 'all' ? ctx.p : 'p1')) === p.id ? ' selected' : '') + '>' + esc(p.name) + '</option>'; }).join('');
    function whoOptions(pid) {
      return peopleOf(pid).map(function (m) { return '<option value="' + m.id + '"' + (m.id === DATA.me ? ' selected' : '') + '>' + esc(m.name) + '</option>'; }).join('');
    }
    var whoOpts = whoOptions(pre.p || (ctx.p !== 'all' ? ctx.p : 'p1'));
    var today = dateOf(7), iso = today.getFullYear() + '-' + String(today.getMonth() + 1).padStart(2, '0') + '-' + String(today.getDate()).padStart(2, '0');
    var m = modalShell('m-task', 'New task', 'Add a task to a project. Assignee and due date can be changed later.',
      '<form novalidate><div class="fld"><label for="nt-title">Task title</label><input id="nt-title" maxlength="120" placeholder="e.g. Prepare the demo script" value="' + esc(pre.title || '') + '"><span class="msg-e" role="alert"></span></div>' +
      '<div class="two"><div class="fld"><label for="nt-p">Project</label><select id="nt-p">' + projOpts + '</select></div><div class="fld"><label for="nt-who">Assignee</label><select id="nt-who">' + whoOpts + '</select></div></div>' +
      '<div class="two"><div class="fld"><label for="nt-due">Due date</label><input id="nt-due" type="date" value="' + iso + '"></div><div class="fld"><label for="nt-pr">Priority</label><select id="nt-pr"><option>High</option><option selected>Medium</option><option>Low</option></select></div></div>' +
      '<div class="foot"><button type="button" class="btn btn--line" data-act="close">Cancel</button><button type="submit" class="btn btn--dark">Create task</button></div></form>');
    var form = $('form', m), title = $('#nt-title', m);
    $('#nt-p', m).addEventListener('change', function (e) { $('#nt-who', m).innerHTML = whoOptions(e.target.value); });
    title.addEventListener('blur', function () { fieldErr(title, title.value.trim() ? '' : 'Give the task a title so your team knows what to do.'); });
    title.addEventListener('input', function () { if (title.value.trim()) fieldErr(title, ''); });
    form.addEventListener('submit', function (e) {
      e.preventDefault();
      if (!title.value.trim()) { fieldErr(title, 'Give the task a title so your team knows what to do.'); title.focus(); return; }
      var d = new Date($('#nt-due', m).value + 'T00:00:00'), t0 = dateOf(0);
      var off = isNaN(d) ? 7 : Math.round((d - t0) / 864e5);
      var nt = { id: 'n' + Date.now(), p: $('#nt-p', m).value, title: title.value.trim(), status: pre.status || 'todo', priority: $('#nt-pr', m).value, label: 'Design', who: $('#nt-who', m).value, due: off, upd: 0, comments: 0, files: 0 };
      tasks.push(nt); if (pre.after) pre.after(nt);
      save(); closeOverlay(); refresh(); toast('Task created.');
    });
    openOverlay(m, '#nt-title');
  }
  function inviteModal() {
    if (DATA.real) { if (DATA.projects.length) window.PTWM.invite(); else newProjectModal('Create a project first. People are invited to a project.'); return; }
    var m = modalShell('m-invite', 'Invite people', 'They get a single-use link by email and join as a member. You stay the admin.',
      '<form novalidate><div class="fld"><label for="iv-mail">Email address</label><input id="iv-mail" type="email" placeholder="name@company.com" autocomplete="off"><span class="msg-e" role="alert"></span></div>' +
      '<div class="two"><div class="fld"><label for="iv-role">Role</label><select id="iv-role"><option value="member">Member</option><option value="admin">Admin</option></select></div>' +
      '<div class="fld"><label for="iv-team">Team</label><select id="iv-team">' + DATA.teams.map(function (t) { return '<option>' + esc(t.name) + '</option>'; }).join('') + '</select></div></div>' +
      '<div class="foot"><button type="button" class="btn btn--line" data-act="close">Cancel</button><button type="submit" class="btn btn--dark">Send invitation</button></div></form>');
    var mail = $('#iv-mail', m), re = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
    mail.addEventListener('blur', function () { fieldErr(mail, re.test(mail.value.trim()) ? '' : 'Enter an email like name@company.com.'); });
    mail.addEventListener('input', function () { if (re.test(mail.value.trim())) fieldErr(mail, ''); });
    $('form', m).addEventListener('submit', function (e) {
      e.preventDefault();
      if (!re.test(mail.value.trim())) { fieldErr(mail, 'Enter an email like name@company.com.'); mail.focus(); return; }
      DATA.pendingInvites++; closeOverlay(); refresh(); toast('Invitation sent to ' + mail.value.trim() + ' (demo).');
    });
    openOverlay(m, '#iv-mail');
  }
  function inboxDrawer() {
    var d = document.getElementById('d-inbox');
    if (d) d.remove();
    d = document.createElement('aside'); d.id = 'd-inbox'; d.className = 'drawer'; d.setAttribute('role', 'dialog'); d.setAttribute('aria-modal', 'true'); d.setAttribute('aria-label', 'Inbox');
    function draw() {
      d.innerHTML = '<header><h2>Inbox</h2><button class="btn btn--line btn--sm" type="button" data-act="readall">Mark all read</button><button class="icon-btn" type="button" data-act="close" aria-label="Close inbox">' + icon('close') + '</button></header><div class="body">' + msgList(inboxOn(), true) + '</div>';
    }
    draw(); root.appendChild(d);
    d.addEventListener('click', function (e) {
      if (e.target.closest('[data-act=readall]')) { DATA.inbox.forEach(function (i) { if (readIds.indexOf(i.id) < 0) readIds.push(i.id); }); try { localStorage.setItem(KEY_READ, JSON.stringify(readIds)); } catch (x) {} draw(); renderSidebar(); refreshHomeInbox(); }
    });
    openOverlay(d, '.btn');
  }
  function msgList(items, all) {
    if (!items.length) return '<p class="empty">Nothing here. You are all caught up.</p>';
    return items.map(function (i) {
      return '<div class="msg ' + (isUnread(i) ? 'unread' : '') + '">' + avatar(i.who, 34) + '<div><p><b>' + esc(M(i.who).name) + '</b> ' + i.text + '</p><q>' + esc(i.note) + '</q><small>' + esc(i.when) + '</small></div></div>';
    }).join('');
  }
  function profilePop(a) {
    openPop(a, '<div class="cap">Signed in as</div><div style="padding:2px 10px 8px"><b>' + esc(M(DATA.me).name) + '</b></div><hr>' +
      '<a href="settings.html">' + icon('users', 18) + 'My profile</a>' +
      '<button type="button" data-act="toast" data-msg="Status: Online (demo).">' + icon('clock', 18) + 'Set status</button>' +
      '<a href="settings.html?s=security">' + icon('settings', 18) + 'Account settings</a><hr>' +
      '<a href="login.html">' + icon('logout', 18) + 'Log out</a>', { up: true });
  }
  /* Secondary places live under "More" so the rail stays short. */
  function morePop(a) {
    var tile = function (ic, title, o) {
      var inner = icon(ic, 22) + '<span>' + title + '</span>';
      return o.href ? '<a role="menuitem" href="' + o.href + '"' + (o.on ? ' aria-current="page"' : '') + '>' + inner + '</a>' : '<button role="menuitem" type="button" data-act="' + o.act + '">' + inner + '</button>';
    };
    var p = openPop(a, '<div class="cap">More</div><div class="mm-grid">' +
      tile('apps', 'App Center', { act: 'apps' }) +
      tile('users', 'Teams', { act: 'teams' }) +
      tile('whiteboard', 'Boards', { href: 'whiteboard.html', on: /^(whiteboard|taskmap)$/.test(ctx.page) }) +
      tile('reports', 'Reports', { href: 'reports.html', on: /^reports/.test(ctx.page) }) + '</div>');
    p.classList.add('pop--more'); p.setAttribute('aria-label', 'More');
    var r = a.getBoundingClientRect();
    p.style.left = r.right + 14 + scrollX + 'px';
    p.style.top = Math.max(8, Math.min(r.top - 40, innerHeight - p.offsetHeight - 8)) + scrollY + 'px';
    p.addEventListener('keydown', function (e) {
      var items = $$('[role=menuitem]', p), i = items.indexOf(document.activeElement);
      if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); items[(i + (e.key === 'ArrowDown' ? 1 : items.length - 1)) % items.length].focus(); }
      else if (e.key === 'Escape' || e.key === 'Tab') { e.preventDefault(); closePop(); a.focus(); }
    });
  }
  function wsPop(a) {
    openPop(a, '<div class="cap">Workspaces</div><button type="button" data-act="close-pop"><b style="display:grid;place-items:center;width:24px;height:24px;border-radius:7px;background:#6647f0;color:#fff;font-size:12px">' + esc(DATA.workspace.initial) + '</b>' + esc(DATA.workspace.name) + '<span style="margin-left:auto">' + icon('check', 16) + '</span></button><hr>' +
      '<button type="button" data-act="toast" data-msg="Multiple workspaces come with the backend.">' + icon('plus', 18) + 'Create workspace</button>');
  }

  /* global click delegation */
  document.addEventListener('click', function (e) {
    var a = e.target.closest('[data-act]'); if (!a) return;
    var act = a.getAttribute('data-act');
    if (act === 'toast') { closePop(); toast(a.getAttribute('data-msg')); }
    else if (act === 'newtask') newTaskModal();
    else if (act === 'newproject') newProjectModal();
    else if (act === 'newteam') { if (DATA.projects.length) window.PTWM.team(); else newProjectModal('Create a project first.'); }
    else if (act === 'invite') inviteModal();
    else if (act === 'inbox') { if (ctx.page === 'chat' || ctx.page === 'channel' || /^(schedule|join)-call$/.test(ctx.page)) notifDrawer(); else inboxDrawer(); }
    else if (act === 'newchannel') newChannelModal();
    else if (act === 'followups') followupsModal();
    else if (act === 'newevent') newEventModal({ kind: a.getAttribute('data-kind') || 'event' });
    else if (act === 'close') closeOverlay();
    else if (act === 'close-pop') closePop();
    else if (act === 'profile') { a.setAttribute('data-pop', ''); profilePop(a); }
    else if (act === 'more') { morePop(a); }
    else if (act === 'ws') { a.setAttribute('data-pop', ''); wsPop(a); }
    else if (act === 'menu') { shell.classList.toggle('is-open'); }
    else if (act === 'goto') location.href = a.getAttribute('data-href');
    else if (act === 'toggle-panel') { shell.classList.toggle('is-collapsed'); try { localStorage.setItem(KEY_COL, shell.classList.contains('is-collapsed') ? '1' : '0'); } catch (x) {} }
    else if (act === 'teams') { closePop(); shell.classList.remove('is-collapsed'); shell.classList.add('is-open'); var tt = $('#pn-teams'); if (tt) tt.scrollIntoView({ block: 'center' }); }
  });
  document.addEventListener('click', function (e) { if (e.target.id === 'scrim') closeOverlay(); });

  /* ---------- 5. Home ---------- */
  function greeting() { var h = new Date().getHours(); return (h < 12 ? 'Good morning' : h < 18 ? 'Good afternoon' : 'Good evening') + ', ' + firstName(); }
  function kpiCard(title, num, color, tr, note, suffix) {
    return '<article class="card kpi"><h3>' + title + '</h3><span class="num">' + num + '</span>' + spark(tr.points, color) +
      '<div class="delta"><b class="' + (suffix === 'bad' ? 'down' : 'up') + '">' + tr.delta + '</b> ' + note + '</div></article>';
  }
  function kpisHTML(ts) {
    var s = stats(ts);
    return '<section class="grid kpis" aria-label="Key figures">' +
      kpiCard('Due soon', s.due, '#6647f0', DATA.trends.due, 'next 7 days') +
      kpiCard('In progress', s.progress, '#0091ff', DATA.trends.progress, 'in progress + review') +
      kpiCard('Completed', s.done, '#078d3b', DATA.trends.completed, 'of ' + s.total + ' tasks') +
      kpiCard('Delayed', s.late, '#c62a2f', DATA.trends.delayed, 'need a decision', 'bad') + '</section>';
  }
  function agendaHTML() {
    var h = DATA.events.map(function (e) { return '<div class="ag"><time>' + e.time + '</time><div><b>' + esc(e.title) + '</b><small>' + esc(e.meta) + '</small></div></div>'; }).join('');
    open(tasks).filter(function (t) { return t.due === 0; }).forEach(function (t) {
      h += '<div class="ag task"><time>Due</time><div><b>' + esc(t.title) + '</b><small>' + esc(P(t.p).name) + ' · ' + esc(M(t.who).name) + '</small></div></div>';
    });
    return h;
  }
  function calHTML() {
    var now = new Date(), y = now.getFullYear(), m = now.getMonth(), first = new Date(y, m, 1);
    var lead = (first.getDay() + 6) % 7, dim = new Date(y, m + 1, 0).getDate();
    var map = {};
    open(tasks).forEach(function (t) { var k = ymd(dateOf(t.due)); map[k] = map[k] === 'late' ? 'late' : (t.due < 0 ? 'late' : 'ok'); });
    var h = '<table class="cal" aria-label="Calendar of due dates"><thead><tr>' + ['M', 'T', 'W', 'T', 'F', 'S', 'S'].map(function (d) { return '<th scope="col">' + d + '</th>'; }).join('') + '</tr></thead><tbody><tr>';
    var cell = 0, i;
    for (i = 0; i < lead; i++) { h += '<td class="out"></td>'; cell++; }
    for (i = 1; i <= dim; i++) {
      var k = y + '-' + (m + 1) + '-' + i, cls = (i === now.getDate() ? 'today' : '');
      h += '<td class="' + cls + '"><span>' + i + '</span>' + (map[k] ? '<i class="' + (map[k] === 'late' ? 'late' : '') + '"></i>' : '') + '</td>';
      cell++; if (cell % 7 === 0 && i < dim) h += '</tr><tr>';
    }
    while (cell % 7) { h += '<td class="out"></td>'; cell++; }
    return '<p style="margin:0 0 8px;font-weight:600">' + MON[m] + ' ' + y + '</p>' + h + '</tr></tbody></table><div class="legend"><span><i style="background:#6647f0"></i>Due</span><span><i style="background:#c62a2f"></i>Late</span></div>';
  }
  var inboxTab = 'all';
  function inboxCard() {
    var items = inboxOn().filter(function (i) { return inboxTab === 'all' || (inboxTab === 'mention' && i.type === 'mention') || (inboxTab === 'assigned' && i.type === 'assigned') || (inboxTab === 'comment' && i.type === 'comment'); });
    return '<div class="tabs-s" role="tablist">' + [['all', 'All'], ['mention', 'Mentions'], ['assigned', 'Assigned'], ['comment', 'Comments']].map(function (t) {
      return '<button class="chip ' + (inboxTab === t[0] ? 'is-active' : '') + '" type="button" role="tab" aria-selected="' + (inboxTab === t[0]) + '" data-tab="' + t[0] + '">' + t[1] + '</button>';
    }).join('') + '</div><div id="inbox-list">' + msgList(items.slice(0, 3)) + '</div>';
  }
  function refreshHomeInbox() { var b = $('#inbox-body'); if (b) { b.innerHTML = inboxCard(); bindInboxTabs(); } }
  function bindInboxTabs() { $$('[data-tab]').forEach(function (b) { b.addEventListener('click', function () { inboxTab = b.getAttribute('data-tab'); refreshHomeInbox(); }); }); }

  function gaugeHTML(h, label) {
    var r = reading(h.score);
    return '<div class="gauge"><div style="position:relative;width:200px;height:112px"><svg width="200" height="112" viewBox="0 0 200 112" aria-hidden="true"><path d="M16 100 A84 84 0 0 1 184 100" fill="none" stroke="#eceef4" stroke-width="14" stroke-linecap="round" pathLength="100"/><path d="M16 100 A84 84 0 0 1 184 100" fill="none" stroke="' + r.c + '" stroke-width="14" stroke-linecap="round" pathLength="100" stroke-dasharray="' + h.score + ' 100"/></svg>' +
      '<div style="position:absolute;left:0;right:0;bottom:2px;text-align:center"><span style="font:700 40px/1 var(--font-title);letter-spacing:-1.5px">' + h.score + '</span></div></div>' +
      '<span class="badge ' + r.b + '">' + r.t + '</span>' +
      '<div class="parts"><div><span>Overdue tasks<small>50% weight</small></span><b>' + Math.round(h.R * 100) + '%</b></div><div><span>At risk (due ≤ 48 h, no update 3 days)<small>30% weight</small></span><b>' + Math.round(h.A * 100) + '%</b></div><div><span>Overloaded members<small>20% weight</small></span><b>' + Math.round(h.C * 100) + '%</b></div></div>' +
      '<div class="rule"><b>How it is calculated</b>100 − 50 × overdue − 30 × at risk − 20 × overloaded. 70+ on track, 45–69 to watch, under 45 at risk.' + (label ? '' : '') + '</div></div>';
  }
  function aiBox(scope) {
    return '<section class="card ai" aria-labelledby="ai-h"><div class="card-h"><h2 id="ai-h">' + icon('sparkle', 20) + 'Ask ProTask AI</h2><span class="badge b-purple" style="margin-left:auto">Preview</span></div>' +
      '<p class="hint">Rule-based demo. The real assistant (IA-2) writes the weekly summary from your data and always waits for your review before sharing.</p>' +
      '<form id="ai-form" novalidate><label class="sr" for="ai-q">Ask a question</label><input id="ai-q" placeholder="e.g. What is late? Who is overloaded?"><button class="send" type="submit" aria-label="Send">' + icon('send', 18) + '</button></form>' +
      '<div class="tabs-s" style="margin:10px 0 0"><button class="chip" type="button" data-q="Weekly summary">Weekly summary</button><button class="chip" type="button" data-q="What is late?">What is late?</button><button class="chip" type="button" data-q="Who is overloaded?">Workload</button></div>' +
      '<div class="ai-out" id="ai-out" aria-live="polite"></div></section>';
  }
  function bindAI(scope) {
    var f = $('#ai-form'), out = $('#ai-out'), q = $('#ai-q');
    function answer(text) {
      var ts = tasksOf(scope), v = text.toLowerCase(), h = health(ts), s = stats(ts), html = '';
      if (/late|overdue|delay/.test(v)) {
        var l = open(ts).filter(function (t) { return t.due < 0; });
        html = l.length ? '<b>' + l.length + ' overdue task' + (l.length > 1 ? 's' : '') + '</b><ul>' + l.slice(0, 5).map(function (t) { return '<li>' + esc(t.title) + ' · ' + esc(M(t.who).name) + ' · ' + dueLabel(t) + '</li>'; }).join('') + '</ul>' : '<b>Nothing is overdue.</b> Nice work.';
      } else if (/who|load|overload|member|team/.test(v)) {
        var per = {}; open(ts).forEach(function (t) { per[t.who] = (per[t.who] || 0) + 1; });
        var rows = Object.keys(per).sort(function (a, b) { return per[b] - per[a]; });
        html = '<b>Open tasks per person</b><ul>' + rows.slice(0, 5).map(function (i) { return '<li>' + esc(M(i).name) + ': ' + per[i] + '</li>'; }).join('') + '</ul>' + (h.over.length ? 'Above 1.5× the average: ' + h.over.map(function (i) { return esc(M(i).name); }).join(', ') + '.' : 'No one is overloaded right now.');
      } else {
        var rd = reading(h.score);
        html = '<b>Weekly summary</b><ul><li>' + s.done + ' of ' + s.total + ' tasks done (' + s.pct + '%).</li><li>' + s.due + ' due in the next 7 days, ' + s.late + ' overdue.</li><li>Health score ' + h.score + ' · ' + rd.t.toLowerCase() + '.</li>' + (h.atRisk && h.atRisk.length ? '<li>At risk: ' + h.atRisk.slice(0, 3).map(function (t) { return esc(t.title); }).join(', ') + '.</li>' : '') + '</ul>';
      }
      out.innerHTML = html + '<small>Draft generated from your tasks. Review it before sharing with the team.</small>'; out.classList.add('is-open');
    }
    f.addEventListener('submit', function (e) { e.preventDefault(); answer(q.value || 'Weekly summary'); });
    $$('[data-q]').forEach(function (b) { b.addEventListener('click', function () { q.value = b.getAttribute('data-q'); answer(q.value); }); });
  }

  function getStarted() {
    if (!DATA.real) return '';
    return PTStart({
      project: DATA.projects.length > 0,
      task: tasks.length > 0,
      invite: DATA.members.length > 1 || DATA.pendingInvites > 0,
      message: DATA.channels.some(function (c) { return msgsOf(c).some(function (m) { return m.who === DATA.me; }); })
    });
  }
  function renderHome() {
    if (!DATA.projects.length) { pageEl.innerHTML = '<div class="hello"><div><h1>' + esc(greeting()) + '</h1><p>Welcome to ProTask.</p></div></div>' + getStarted(); pageEl.insertAdjacentHTML('beforeend', PTEmpty('project', 'Start with a project', 'Create your first project, then add tasks to it.', emptyButton('newproject', 'New project'))); return; }
    var s = stats(tasks), h = health(tasks);
    var rows = DATA.projects.map(function (p) {
      var ts = tasksOf(p.id), st = stats(ts), hh = health(ts), rd = reading(hh.score);
      var next = open(ts).sort(function (a, b) { return a.due - b.due; })[0];
      return '<tr class="link" tabindex="0" data-href="project.html?p=' + p.id + '"><td><span class="pn"><i class="sb-dot" style="background:' + p.color + '"></i>' + esc(p.name) + '</span></td><td><div class="pr"><span>' + st.pct + '%</span>' + bar(st.pct, p.color) + '</div></td><td><span class="badge ' + rd.b + '">' + rd.t + ' · ' + hh.score + '</span></td><td>' + (next ? esc(dueLabel(next)) : '—') + '</td><td>' + stack(p.members, 3, 24) + '</td></tr>';
    }).join('');
    var per = {}; open(tasks).forEach(function (t) { per[t.who] = (per[t.who] || 0) + 1; });
    var maxW = Math.max.apply(null, Object.keys(per).map(function (k) { return per[k]; }).concat([1]));
    var team = DATA.members.map(function (m) {
      var n = per[m.id] || 0;
      return '<div class="member">' + avatar(m.id, 36) + '<div class="mi"><b>' + esc(m.name) + ' <i class="st ' + m.status + '" title="' + m.status + '"></i></b><small>' + esc(m.role) + '</small></div><div class="wl"><small>' + n + ' open</small>' + bar(Math.round(n / maxW * 100), n > 1.5 * (open(tasks).length / Object.keys(per).length) ? '#c62a2f' : '#6647f0') + '</div></div>';
    }).join('');
    var files = DATA.files.slice().sort(function (a, b) { return a.ago - b.ago; }).slice(0, 4).map(function (f) {
      return '<div class="file"><span class="fi">' + icon('file', 18) + '</span><div class="fm"><b>' + esc(f.name) + '</b><small>' + esc(P(f.p).name) + ' · ' + esc(M(f.by).name) + ' · ' + esc(f.when) + '</small></div><span class="badge b-grey">' + esc(f.source) + '</span></div>';
    }).join('');
    pageEl.innerHTML =
      '<div class="hello"><div><h1>' + esc(greeting()) + '</h1><p>Here is where all your projects stand today.</p></div><div class="actions"><button class="btn btn--line" type="button" data-act="invite">' + icon('userplus', 18) + 'Invite people</button><button class="btn btn--soft" type="button" data-act="toast" data-msg="Reports are planned after the dashboards.">' + icon('reports', 18) + 'Weekly report</button></div></div>' +
      getStarted() +
      kpisHTML(tasks) +
      '<div class="grid row-home-a"><section class="card" aria-labelledby="h-ag"><div class="card-h"><h2 id="h-ag">Today’s agenda</h2><button class="more" type="button" data-act="goto" data-href="planner.html">Open planner ' + icon('right', 14) + '</button></div><div class="agenda">' + agendaHTML() + '</div></section>' +
      '<section class="card" aria-labelledby="h-in"><div class="card-h"><h2 id="h-in">Inbox</h2><button class="more" type="button" data-act="inbox">View all ' + icon('right', 14) + '</button></div><div id="inbox-body">' + inboxCard() + '</div></section>' +
      '<section class="card" aria-labelledby="h-cal"><div class="card-h"><h2 id="h-cal">Calendar</h2></div>' + calHTML() + '</section></div>' +
      '<div class="grid row-home-b"><section class="card" aria-labelledby="h-pr"><div class="card-h"><h2 id="h-pr">Projects</h2><span class="badge b-grey">' + DATA.projects.length + ' active</span></div><div style="overflow-x:auto"><table class="tbl"><thead><tr><th scope="col">Project</th><th scope="col">Progress</th><th scope="col">Health</th><th scope="col">Next due</th><th scope="col">Team</th></tr></thead><tbody>' + rows + '</tbody></table></div></section>' +
      '<section class="card" aria-labelledby="h-he"><div class="card-h"><h2 id="h-he">Workspace health</h2></div>' + gaugeHTML(h) + '</section></div>' +
      '<div class="grid row-home-c"><section class="card" aria-labelledby="h-te"><div class="card-h"><h2 id="h-te">Team workload</h2><button class="more" type="button" data-act="invite">Invite ' + icon('userplus', 14) + '</button></div>' + team + (DATA.pendingInvites ? '<p style="margin:10px 0 0"><span class="badge b-amber">' + DATA.pendingInvites + ' pending invitations</span></p>' : '') + '</section>' +
      '<section class="card" aria-labelledby="h-fi"><div class="card-h"><h2 id="h-fi">Recent files</h2><button class="more" type="button" data-act="goto" data-href="files.html">All files ' + icon('right', 14) + '</button></div>' + files + '</section>' +
      aiBox('all') + '</div>';
    bindInboxTabs(); bindAI('all'); bindRowLinks();
  }
  function bindRowLinks() {
    $$('tr[data-href]').forEach(function (r) {
      r.addEventListener('click', function () { location.href = r.getAttribute('data-href'); });
      r.addEventListener('keydown', function (e) { if (e.key === 'Enter') location.href = r.getAttribute('data-href'); });
    });
  }

  /* ---------- 6. Project overview ---------- */
  var pf = { who: '' };
  function projectTabs(p, active) {
    var tabs = [['Overview', 'grid', 'project.html?p=' + p.id], ['Board', 'board', 'board.html?p=' + p.id], ['List', 'list', 'board.html?p=' + p.id + '&view=list'], ['Calendar', 'calendar'], ['Chat', 'chat', 'chat.html?p=' + p.id], ['Files', 'folder', 'files.html?p=' + p.id], ['Reports', 'reports', 'reports.html?p=' + p.id]];
    return '<div class="tabs" role="tablist">' + tabs.map(function (t) {
      var on = t[0] === active;
      return t[2] ? '<a class="tab ' + (on ? 'is-active' : '') + '" href="' + t[2] + '" ' + (on ? 'aria-current="page"' : '') + '>' + icon(t[1], 18) + t[0] + '</a>'
        : '<button class="tab" type="button" aria-disabled="true" data-act="toast" data-msg="' + t[0] + ' is not built yet. It comes next.">' + icon(t[1], 18) + t[0] + '</button>';
    }).join('') + '</div>';
  }
  function projectHead(p, active) {
    return '<nav class="crumbs" aria-label="Breadcrumb"><a href="dashboard.html">Projects</a> / <span>' + esc(p.name) + '</span></nav>' +
      '<div class="ph"><div><div class="page-title"><h1>' + esc(p.name) + '</h1><span class="badge b-purple">Team space</span></div><p class="sub">' + esc(p.desc || '') + '</p></div>' +
      '<div class="right">' + stack(p.members, 5, 32) + '<button class="btn btn--line" type="button" data-act="toast" data-msg="Sharing links come with the backend.">' + icon('share', 18) + 'Share</button></div></div>' +
      projectTabs(p, active);
  }
  function filteredTasks(p) { return tasksOf(p).filter(function (t) { return !pf.who || t.who === pf.who; }); }
  function previewCard(t) {
    var done = t.status === 'done';
    return '<div class="pcard ' + (done ? 'is-done' : '') + '"><div class="t"><button class="chk" type="button" data-done="' + t.id + '" role="checkbox" aria-checked="' + done + '" aria-label="Mark ' + esc(t.title) + ' as ' + (done ? 'not done' : 'done') + '">' + (done ? icon('check', 12) : '') + '</button><span>' + esc(t.title) + '</span></div>' +
      '<div class="f"><span class="lbl l-' + t.label + '">' + esc(t.label) + '</span>' + avatar(t.who, 24) + '</div>' +
      '<div class="meta" style="display:flex;gap:6px;align-items:center;font-size:12.5px;color:' + (isLate(t) ? 'var(--red)' : 'var(--grey)') + '">' + icon('clock', 14) + dueLabel(t) + '</div></div>';
  }
  function renderProject() {
    var p = P(ctx.p) || DATA.projects[0]; ctx.p = p.id;
    var ts = filteredTasks(p.id), allTs = tasksOf(p.id);
    var memberOpts = '<option value="">All assignees</option>' + p.members.map(function (m) { return '<option value="' + m + '"' + (pf.who === m ? ' selected' : '') + '>' + esc(M(m).name) + '</option>'; }).join('');
    var cols = ['todo', 'progress', 'review'].map(function (k) {
      var list = ts.filter(function (t) { return t.status === k; });
      return '<div class="pcol"><h4><i class="sb-dot" style="background:' + STATUS[k].c + ';border-radius:50%"></i>' + STATUS[k].n + ' <em>' + list.length + '</em></h4>' + (list.slice(0, 4).map(previewCard).join('') || '<p class="empty" style="padding:8px 0">No tasks</p>') + '</div>';
    }).join('');
    var dl = open(ts).sort(function (a, b) { return a.due - b.due; }).slice(0, 5).map(function (t) {
      var d = dateOf(t.due);
      return '<div class="dl"><div class="d">' + MON[d.getMonth()].toUpperCase() + '<b class="' + (isLate(t) ? '' : 'ok') + '">' + d.getDate() + '</b></div><div><b style="font-weight:600">' + esc(t.title) + '</b><br><small style="color:' + (isLate(t) ? 'var(--red)' : 'var(--grey)') + '">' + dueLabel(t) + ' · ' + esc(M(t.who).name) + '</small></div>' + avatar(t.who, 26) + '</div>';
    }).join('') || '<p class="empty">No upcoming deadlines.</p>';
    var act = DATA.activity.filter(function (a) { return a.p === p.id; }).map(function (a) {
      var txt = a.a ? esc(a.verb) + ' <em>' + esc(a.a) + '</em> to <em>' + esc(a.b) + '</em>' : esc(a.verb) + ' <a href="board.html?p=' + p.id + '">' + esc(a.obj) + '</a>' + (a.to ? ' to <em>' + esc(a.to) + '</em>' : '');
      return '<div class="act">' + avatar(a.who, 28) + '<p><b>' + esc(M(a.who).name) + '</b> ' + txt + '</p><small>' + esc(a.when) + '</small></div>';
    }).join('') || '<p class="empty">No activity yet.</p>';
    pageEl.innerHTML = projectHead(p, 'Overview') +
      '<div class="filters"><label class="sr" for="pf-who">Assignee</label><select class="sel" id="pf-who">' + memberOpts + '</select><button class="btn btn--line" type="button" data-act="toast" data-msg="Advanced filters come with the backend.">' + icon('filter', 18) + 'Filters</button><button class="btn btn--dark" type="button" data-act="newtask" style="margin-left:auto">' + icon('plus', 18) + 'New task</button></div>' +
      kpisHTML(ts.length || pf.who ? ts : allTs) +
      '<div class="grid row-p-main"><section class="card" aria-labelledby="pb"><div class="card-h"><h2 id="pb">Board</h2><a class="more" href="board.html?p=' + p.id + '">Open full board ' + icon('right', 14) + '</a></div><div class="preview-cols">' + cols + '</div></section>' +
      '<div style="display:grid;gap:16px"><section class="card" aria-labelledby="pd"><div class="card-h"><h2 id="pd">Deadlines</h2><span class="badge b-grey">' + stats(ts).late + ' late</span></div>' + dl + '</section>' +
      '<section class="card" aria-labelledby="pa"><div class="card-h"><h2 id="pa">Activity</h2></div>' + act + '</section></div></div>' +
      '<div class="grid" style="grid-template-columns:1fr 1fr">' + '<section class="card" aria-labelledby="ph2"><div class="card-h"><h2 id="ph2">Project health</h2></div>' + gaugeHTML(health(allTs)) + '</section>' + aiBox(p.id) + '</div>';
    $('#pf-who').addEventListener('change', function (e) { pf.who = e.target.value; renderProject(); });
    $$('[data-done]').forEach(function (b) {
      b.addEventListener('click', function () {
        var t = tasks.filter(function (x) { return x.id === b.getAttribute('data-done'); })[0];
        t.status = t.status === 'done' ? 'progress' : 'done'; save(); refresh(); toast(t.status === 'done' ? 'Task completed.' : 'Task reopened.');
      });
    });
    bindAI(p.id);
  }

  /* ---------- 7. Board ---------- */
  var bf = { who: '', label: '', group: 'status', view: 'board' };
  function groups() {
    if (bf.group === 'priority') return ['High', 'Medium', 'Low'].map(function (k) { return { key: k, name: k + ' priority', color: { High: '#c62a2f', Medium: '#d98a00', Low: '#9a9aa6' }[k] }; });
    if (bf.group === 'who') return DATA.members.filter(function (m) { return tasksOf(ctx.p).some(function (t) { return t.who === m.id; }); }).map(function (m) { return { key: m.id, name: m.name, color: m.color }; });
    return ORDER.map(function (k) { return { key: k, name: STATUS[k].n, color: STATUS[k].c }; });
  }
  function gKey(t) { return bf.group === 'priority' ? t.priority : bf.group === 'who' ? t.who : t.status; }
  function setGroup(t, key) { if (bf.group === 'priority') t.priority = key; else if (bf.group === 'who') t.who = key; else t.status = key; }
  function cardHTML(t) {
    var showP = ctx.p === 'all';
    return '<article class="tcard ' + (t.status === 'done' ? 'is-done' : '') + '" draggable="true" tabindex="0" data-id="' + t.id + '" aria-label="' + esc(t.title) + ', ' + STATUS[t.status].n + '">' +
      '<button class="menu-btn" type="button" data-menu="' + t.id + '" data-pop aria-haspopup="menu" aria-label="Actions for ' + esc(t.title) + '">' + icon('more', 18) + '</button>' +
      '<h4>' + (sv.pr.ids && /^t\d+$/.test(t.id) ? '<span class="tid">PT-' + t.id.slice(1) + '</span>' : '') + esc(t.title) + '</h4><div><span class="lbl l-' + t.label + '">' + esc(t.label) + '</span>' + (showP ? ' <span class="badge b-grey" style="margin-left:4px">' + esc(P(t.p).name) + '</span>' : '') + '</div>' +
      '<div class="meta"><span class="' + (isLate(t) ? 'late' : '') + '">' + icon('clock', 14) + dueLabel(t) + '</span><span class="flag ' + t.priority + '">' + icon('flag', 14) + t.priority + '</span></div>' +
      '<div class="foot"><div class="meta"><span>' + icon('comment', 14) + t.comments + '</span><span>' + icon('clip', 14) + t.files + '</span></div>' + avatar(t.who, 26) + '</div></article>';
  }
  function boardTasks() {
    return tasksOf(ctx.p).filter(function (t) { return (!bf.who || t.who === bf.who) && (!bf.label || t.label === bf.label); });
  }
  function renderBoard() {
    var p = ctx.p === 'all' ? null : (P(ctx.p) || DATA.projects[0]);
    var ts = boardTasks(), g = groups();
    var members = peopleOf(p && p.id).map(function (m) { return '<option value="' + m.id + '"' + (bf.who === m.id ? ' selected' : '') + '>' + esc(M(m.id).name) + '</option>'; }).join('');
    var labels = ['Design', 'Frontend', 'Backend', 'Development', 'Documentation', 'Content'].map(function (l) { return '<option' + (bf.label === l ? ' selected' : '') + '>' + l + '</option>'; }).join('');
    var head = p ? projectHead(p, 'Board') : '<nav class="crumbs"><a href="dashboard.html">Home</a> / <span>' + (ctx.mine ? 'My tasks' : 'All tasks') + '</span></nav><div class="page-title"><h1>' + (ctx.mine ? 'My tasks' : 'All tasks') + '</h1></div><p class="sub">Tasks from every project in one board.</p>';
    var body, scope = p ? tasksOf(p.id) : ctx.mine ? tasks.filter(function (t) { return t.who === DATA.me; }) : tasks;
    if (!scope.length) {
      pageEl.innerHTML = head + PTEmpty('tasks', ctx.mine ? 'No tasks for you yet' : 'No tasks yet', 'Add a task, give it a date, and follow it from To do to Done.', emptyButton('newtask', 'New task'));
      return;
    }
    if (bf.view === 'list') {
      body = '<div class="listview">' + g.map(function (c) {
        var list = ts.filter(function (t) { return gKey(t) === c.key; });
        return '<section class="card"><h3><i class="sb-dot" style="background:' + c.color + ';border-radius:50%"></i>' + esc(c.name) + ' <span style="color:var(--grey-light);font-weight:500">' + list.length + '</span></h3>' +
          (list.length ? '<div style="overflow-x:auto"><table class="tbl"><thead><tr><th scope="col">Task</th><th scope="col">Label</th><th scope="col">Priority</th><th scope="col">Due</th><th scope="col">Assignee</th></tr></thead><tbody>' + list.map(function (t) {
            return '<tr><td style="font-weight:500">' + esc(t.title) + '</td><td><span class="lbl l-' + t.label + '">' + esc(t.label) + '</span></td><td><span class="flag ' + t.priority + '">' + icon('flag', 14) + t.priority + '</span></td><td style="color:' + (isLate(t) ? 'var(--red)' : 'inherit') + '">' + dueLabel(t) + '</td><td>' + avatar(t.who, 24) + '</td></tr>';
          }).join('') + '</tbody></table></div>' : '<p class="empty">No tasks</p>') + '</section>';
      }).join('') + '</div>';
    } else {
      body = '<div class="board" id="board">' + g.map(function (c) {
        var list = ts.filter(function (t) { return gKey(t) === c.key; });
        return '<section class="col" data-key="' + esc(c.key) + '" aria-label="' + esc(c.name) + '"><div class="col-h"><i class="dot" style="background:' + c.color + '"></i><h3>' + esc(c.name) + '</h3><span class="cnt">' + list.length + '</span><div class="acts"><button class="mini" type="button" data-add="' + esc(c.key) + '" aria-label="Add task to ' + esc(c.name) + '" title="Add task">' + icon('plus', 16) + '</button></div></div><div class="slot">' + list.map(cardHTML).join('') + '</div>' +
          '<button class="add-row" type="button" data-add="' + esc(c.key) + '">' + icon('plus', 16) + 'Add task</button></section>';
      }).join('') + '</div>';
    }
    pageEl.innerHTML = head +
      '<div class="toolbar"><div class="seg" role="group" aria-label="View"><button type="button" data-view="board" class="' + (bf.view === 'board' ? 'is-active' : '') + '" aria-pressed="' + (bf.view === 'board') + '">' + icon('board', 18) + 'Board</button><button type="button" data-view="list" class="' + (bf.view === 'list' ? 'is-active' : '') + '" aria-pressed="' + (bf.view === 'list') + '">' + icon('list', 18) + 'List</button></div>' +
      '<label class="sr" for="b-who">Assignee</label><select class="sel" id="b-who"><option value="">All assignees</option>' + members + '</select>' +
      '<label class="sr" for="b-label">Label</label><select class="sel" id="b-label"><option value="">All labels</option>' + labels + '</select>' +
      '<label class="sr" for="b-group">Group by</label><select class="sel" id="b-group"><option value="status"' + (bf.group === 'status' ? ' selected' : '') + '>Group: Status</option><option value="priority"' + (bf.group === 'priority' ? ' selected' : '') + '>Group: Priority</option><option value="who"' + (bf.group === 'who' ? ' selected' : '') + '>Group: Assignee</option></select>' +
      '<div class="sp"><button class="btn btn--line" type="button" data-act="toast" data-msg="Board customization comes with the backend.">Customize</button><button class="btn btn--line" type="button" data-act="toast" data-msg="Templates are planned for later.">' + icon('template', 18) + 'Templates</button></div></div>' + body;
    bindBoard();
  }
  function bindBoard() {
    $$('[data-view]').forEach(function (b) { b.addEventListener('click', function () { bf.view = b.getAttribute('data-view'); renderBoard(); }); });
    $('#b-who').addEventListener('change', function (e) { bf.who = e.target.value; renderBoard(); });
    $('#b-label').addEventListener('change', function (e) { bf.label = e.target.value; renderBoard(); });
    $('#b-group').addEventListener('change', function (e) { bf.group = e.target.value; renderBoard(); });
    if (bf.view !== 'board') return;
    var drag = null;
    $$('.tcard').forEach(function (c) {
      c.addEventListener('dragstart', function (e) { drag = c.getAttribute('data-id'); c.classList.add('is-drag'); e.dataTransfer.effectAllowed = 'move'; try { e.dataTransfer.setData('text/plain', drag); } catch (x) {} });
      c.addEventListener('dragend', function () { c.classList.remove('is-drag'); $$('.col').forEach(function (x) { x.classList.remove('is-over'); }); });
    });
    $$('.col').forEach(function (col) {
      col.addEventListener('dragover', function (e) { e.preventDefault(); col.classList.add('is-over'); });
      col.addEventListener('dragleave', function (e) { if (!col.contains(e.relatedTarget)) col.classList.remove('is-over'); });
      col.addEventListener('drop', function (e) {
        e.preventDefault(); col.classList.remove('is-over');
        var id = drag || (e.dataTransfer && e.dataTransfer.getData('text/plain')); var t = tasks.filter(function (x) { return x.id === id; })[0];
        if (t && gKey(t) !== col.getAttribute('data-key')) { setGroup(t, col.getAttribute('data-key')); save(); refresh(); toast('Moved to ' + $('h3', col).textContent + '.'); }
      });
    });
    $$('[data-menu]').forEach(function (b) {
      b.addEventListener('click', function (e) {
        e.stopPropagation();
        var t = tasks.filter(function (x) { return x.id === b.getAttribute('data-menu'); })[0];
        var html = '<div class="cap">Move to</div>' + ORDER.map(function (k) { return '<button type="button" data-move="' + k + '" ' + (t.status === k ? 'disabled style="opacity:.5"' : '') + '><i class="sb-dot" style="background:' + STATUS[k].c + ';border-radius:50%"></i>' + STATUS[k].n + '</button>'; }).join('') + '<hr><button type="button" data-del="1" style="color:var(--red)">' + icon('trash', 18) + 'Delete task</button>';
        var pop = openPop(b, html, { align: 'right' });
        pop.addEventListener('click', function (ev) {
          var mv = ev.target.closest('[data-move]'), dl = ev.target.closest('[data-del]');
          if (mv) { t.status = mv.getAttribute('data-move'); save(); closePop(); refresh(); toast('Moved to ' + STATUS[t.status].n + '.'); }
          if (dl) { var ok = confirm('Delete “' + t.title + '”? This cannot be undone.'); if (ok) { tasks = tasks.filter(function (x) { return x !== t; }); save(); closePop(); refresh(); toast('Task deleted.'); } else closePop(); }
        });
      });
    });
    $$('[data-add]').forEach(function (b) {
      b.addEventListener('click', function () {
        var col = b.closest('.col'), slot = $('.slot', col); if ($('.add-box', col)) { $('input', col).focus(); return; }
        var box = document.createElement('div'); box.className = 'add-box';
        box.innerHTML = '<label class="sr" for="add-in">Task title</label><input id="add-in" placeholder="Task title" maxlength="120"><small>Enter to add · Esc to cancel</small>';
        slot.prepend(box); var inp = $('input', box); inp.focus();
        inp.addEventListener('keydown', function (e) {
          if (e.key === 'Escape') box.remove();
          if (e.key === 'Enter') {
            var v = inp.value.trim(); if (!v) return;
            var t = { id: 'n' + Date.now(), p: ctx.p === 'all' ? 'p1' : ctx.p, title: v, status: 'todo', priority: 'Medium', label: 'Design', who: DATA.me, due: 7, upd: 0, comments: 0, files: 0 };
            setGroup(t, col.getAttribute('data-key')); tasks.push(t); save(); refresh(); toast('Task added.');
          }
        });
        inp.addEventListener('blur', function () { if (!inp.value.trim()) box.remove(); });
      });
    });
  }


  /* ---------- 7b. Chat ---------- */
  var KEY_CHAT = 'protask.chat.v1';
  var cs = { added: {}, react: {}, taskOf: {}, read: {}, threads: {}, chans: [], fu: { st: {}, task: {}, extra: [] }, nread: [], nout: [] };
  try { var _c = JSON.parse(localStorage.getItem(KEY_CHAT)); if (_c) cs = { added: _c.added || {}, react: _c.react || {}, taskOf: _c.taskOf || {}, read: _c.read || {}, threads: _c.threads || {}, chans: _c.chans || [], fu: _c.fu || { st: {}, task: {}, extra: [] }, nread: _c.nread || [], nout: _c.nout || [] }; } catch (e) {}
  cs.chans.forEach(function (c) { if (!DATA.channels.some(function (x) { return x.id === c.id; })) DATA.channels.push(c); });
  function saveChat() { try { localStorage.setItem(KEY_CHAT, JSON.stringify(cs)); } catch (e) {} }
  var NOW = Date.now();
  function chanById(id) {
    var c = DATA.channels.filter(function (x) { return x.id === id; })[0];
    if (c) return c;
    if (id && id.indexOf('dm-') === 0) {
      var m = M(id.slice(3));
      return { id: id, name: m.name, type: 'dm', other: m.id, members: [DATA.me, m.id], unread: (DATA.dmUnread || {})[m.id] || 0, desc: 'Direct message with ' + m.name };
    }
    return null;
  }
  function msgsOf(c) {
    var seed = (DATA.chatSeed[c.id] || []).map(function (m) { var o = {}; for (var k in m) o[k] = m[k]; o.ts = NOW - m.ago * 60000; return o; });
    return seed.concat(cs.added[c.id] || []).sort(function (a, b) { return a.ts - b.ts; });
  }
  function lastMsg(c) { var l = msgsOf(c); return l[l.length - 1]; }
  function chanUnread(c) { return cs.read[c.id] ? 0 : (c.unread || 0); }
  function chatUnread() { return DATA.channels.concat(DATA.members.filter(function (m) { return m.id !== DATA.me; }).map(function (m) { return chanById('dm-' + m.id); })).reduce(function (n, c) { return n + chanUnread(c); }, 0); }
  function agoLabel(ts) {
    var m = Math.max(0, Math.round((Date.now() - ts) / 60000));
    if (m < 1) return 'Just now';
    if (m < 60) return m + ' min ago';
    if (m < 1440) return Math.round(m / 60) + ' h ago';
    return Math.round(m / 1440) + ' d ago';
  }
  function clock(ts) { return new Date(ts).toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' }); }
  function dayLabel(ts) {
    var d = new Date(ts), t = new Date(); d.setHours(0, 0, 0, 0); t.setHours(0, 0, 0, 0);
    var diff = Math.round((t - d) / 864e5);
    return diff === 0 ? 'Today' : diff === 1 ? 'Yesterday' : MON[d.getMonth()] + ' ' + d.getDate();
  }
  function fmt(text) { return esc(text).replace(/@[A-Za-z]+/g, function (m) { return '<span class="mention">' + m + '</span>'; }).replace(/#[0-9a-fA-F]{6}\b/g, function (m) { return '<span class="hexc"><i style="background:' + m + '"></i>' + m + '</span>'; }); }
  function hash(c) { return '<span class="hash" aria-hidden="true">#</span>'; }


  function taskById(id) { return tasks.filter(function (x) { return x.id === id; })[0] || DATA.tasks.filter(function (x) { return x.id === id; })[0]; }
  function dmPanelHTML() {
    var rows = DATA.members.filter(function (m) { return m.id !== DATA.me; }).map(function (m) {
      var c = chanById('dm-' + m.id), l = lastMsg(c), u = chanUnread(c);
      return { m: m, c: c, l: l, u: u };
    }).sort(function (a, b) { return (b.l ? b.l.ts : 0) - (a.l ? a.l.ts : 0); });
    var h = '<div class="pn-head"><h2>Messages</h2><button class="icon-btn" type="button" id="dm-find" aria-label="Search conversations">' + icon('search', 18) + '</button></div><div class="pn-scroll">' +
      '<div class="pn-m"><a class="pn-i" href="dashboard.html">' + icon('home', 18) + '<span class="pn-l">Home</span></a><a class="pn-i" href="chat.html">' + icon('chat', 18) + '<span class="pn-l">Chat space</span></a></div>' +
      '<div class="pn-search">' + icon('search', 16) + '<label class="sr" for="dm-q">Search conversations</label><input id="dm-q" type="search" placeholder="Search conversations" autocomplete="off"></div>' +
      '<div class="pn-h"><span>Direct messages</span></div>';
    rows.forEach(function (r) {
      h += '<a class="dm-row ' + (ctx.c === r.c.id ? 'is-active' : '') + '" href="channel.html?c=' + r.c.id + '" data-q="' + esc(r.m.name.toLowerCase()) + '"><span class="dm-av">' + avatar(r.m.id, 40) + '<i class="st ' + r.m.status + '"></i></span><span class="dm-t"><b>' + esc(r.m.name) + '</b><small>' + (r.l ? (r.l.who === DATA.me ? 'You: ' : '') + esc(r.l.text) : 'Start a conversation') + '</small></span><span class="dm-w">' + (r.l ? agoLabel(r.l.ts) : '') + (r.u ? '<i class="unread-dot" aria-label="Unread"></i>' : '') + '</span></a>';
    });
    h += '<div class="pn-h"><span>Channels</span></div>';
    DATA.channels.forEach(function (c) {
      var l = lastMsg(c), u = chanUnread(c);
      h += '<a class="dm-row" href="channel.html?c=' + c.id + '" data-q="' + esc(c.name) + '"><span class="dm-av"><span class="hash-tile" style="width:40px;height:40px">#</span></span><span class="dm-t"><b>' + esc(c.name) + '</b><small>' + (l ? esc(M(l.who).name.split(' ')[0]) + ': ' + esc(l.text) : '') + '</small></span><span class="dm-w">' + (l ? agoLabel(l.ts) : '') + (u ? '<i class="unread-dot"></i>' : '') + '</span></a>';
    });
    return h + '</div>';
  }
  document.addEventListener('input', function (e) {
    if (e.target.id !== 'dm-q') return;
    var v = e.target.value.trim().toLowerCase();
    $$('.dm-row').forEach(function (r) { r.hidden = !!v && r.getAttribute('data-q').indexOf(v) < 0; });
  });
  document.addEventListener('click', function (e) { if (e.target.closest('#dm-find')) { var i = $('#dm-q'); if (i) i.focus(); } });

  function chatPanelHTML() {
    var row = function (ic, label, o) {
      o = o || {};
      var tag = o.href ? 'a href="' + o.href + '"' : 'button type="button"';
      return '<' + tag + ' class="pn-i ' + (o.on ? 'is-active' : '') + '" ' + (o.act ? 'data-act="' + o.act + '"' : '') + ' ' + (o.msg ? 'data-msg="' + o.msg + '"' : '') + '>' + (o.lead || icon(ic, 18)) + '<span class="pn-l">' + label + '</span>' + (o.badge ? '<span class="sb-badge">' + o.badge + '</span>' : '') + '</' + (o.href ? 'a' : 'button') + '>';
    };
    var next = 'This chat page comes next.';
    var h = '<div class="pn-head"><div style="min-width:0"><h2>' + esc((DATA.projects[0] || {}).name || 'Chat') + '</h2><div class="pn-sub">Chat space</div></div><button class="mini" type="button" data-act="newchannel" aria-label="New channel" title="New channel">' + icon('plus', 18) + '</button></div><div class="pn-scroll">' +
      '<div class="pn-m">' + row('home', 'Home', { href: 'dashboard.html' }) + row('tasks', 'My tasks', { href: 'board.html?p=all&mine=1' }) + '</div>' +
      row('comments', (DATA.real ? 'Replies' : 'Replies (12)'), { act: 'toast', msg: next }) + row('notifications', 'Activity', { href: 'chat.html' }) + row('due-date', 'Follow-ups' + (fuOpen() ? ' (' + fuOpen() + ')' : ''), { act: 'followups' }) + row('activity-log', 'Posts', { act: 'toast', msg: next }) +
      '<div class="pn-h"><span>Pinned</span></div>';
    DATA.channels.filter(function (c) { return c.pinned; }).forEach(function (c) { var u = chanUnread(c); h += row('', esc(c.name), { href: 'channel.html?c=' + c.id, on: ctx.c === c.id, lead: hash(), badge: u || '' }); });
    h += '<div class="pn-h"><span>Channels</span></div>';
    DATA.channels.filter(function (c) { return !c.pinned; }).forEach(function (c) { h += row('', esc(c.name), { href: 'channel.html?c=' + c.id, on: ctx.c === c.id, lead: hash() }); });
    h += row('plus', 'Add channel', { act: 'newchannel' }) + '<div class="pn-h"><span>Direct messages</span></div>';
    DATA.members.filter(function (m) { return m.id !== DATA.me; }).forEach(function (m) {
      h += '<a class="pn-i ' + (ctx.c === 'dm-' + m.id ? 'is-active' : '') + '" href="channel.html?c=dm-' + m.id + '">' + avatar(m.id, 22) + '<span class="pn-l">' + esc(m.name) + '</span><i class="st ' + m.status + '"></i></a>';
    });
    h += '<a class="pn-i ' + (ctx.c === 'dm-' + DATA.me ? 'is-active' : '') + '" href="channel.html?c=dm-' + DATA.me + '">' + avatar(DATA.me, 22) + '<span class="pn-l">' + esc(M(DATA.me).name) + ' <small style="margin:0">— You</small></span></a>';
    return h + '</div><div class="pn-foot"><a class="prio" href="chat.html">' + icon('chat', 16) + 'Chat space</a></div>';
  }

  /* Chat space (overview) */
  var actTab = 'all';
  function renderChat() {
    var pinned = DATA.channels.filter(function (c) { return c.pinned; }).map(function (c) {
      var l = lastMsg(c), u = chanUnread(c);
      if (!l) return '<a class="pinrow" href="channel.html?c=' + c.id + '"><span class="hash-tile">#</span><div><b>' + esc(c.name) + '</b><p>No messages yet. Say hello.</p></div></a>';
      return '<a class="pinrow" href="channel.html?c=' + c.id + '"><span class="hash-tile">#</span><div><b>' + esc(c.name) + '</b><span class="pw">' + agoLabel(l.ts) + '</span>' +
        '<span class="pu ' + (u ? '' : 'zero') + '">' + (u ? u + ' unread' : 'All read') + '</span><p>' + esc(M(l.who).name.split(' ')[0]) + ': ' + esc(l.text) + '</p></div></a>';
    }).join('');
    var team = DATA.projects[0].members.map(function (id) {
      var m = M(id);
      return '<div class="member">' + avatar(id, 38) + '<div class="mi"><b>' + esc(m.name) + ' <i class="st ' + m.status + '" title="' + m.status + '"></i></b><small>' + esc(m.role) + '</small></div>' +
        (id !== DATA.me ? '<a class="icon-btn" href="channel.html?c=dm-' + id + '" aria-label="Message ' + esc(m.name) + '" title="Message ' + esc(m.name) + '">' + icon('chat', 18) + '</a>' : '') + '</div>';
    }).join('');
    pageEl.innerHTML = '<div class="ph"><div class="page-title"><h1>' + esc(DATA.projects[0].name) + '</h1><span class="badge b-grey">Private project channel</span></div>' +
      '<div class="right"><button class="btn btn--dark" type="button" data-act="goto" data-href="channel.html?c=general#compose">' + icon('plus', 18) + 'New message</button></div></div>' +
      '<div class="grid chat-grid"><section class="card" aria-labelledby="c-pin"><div class="card-h"><h2 id="c-pin">Pinned conversations</h2></div><div class="pinlist">' + pinned + '</div></section>' +
      '<section class="card" aria-labelledby="c-act"><div class="card-h"><h2 id="c-act">Recent activity</h2></div><div class="tabs-s" role="tablist">' + [['all', 'All'], ['mention', 'Mentions'], ['task', 'Tasks']].map(function (t) {
        return '<button class="chip ' + (actTab === t[0] ? 'is-active' : '') + '" type="button" role="tab" aria-selected="' + (actTab === t[0]) + '" data-atab="' + t[0] + '">' + t[1] + '</button>'; }).join('') + '</div><div id="act-list"></div></section>' +
      '<div style="display:grid;gap:16px"><section class="card" aria-labelledby="c-team"><div class="card-h"><h2 id="c-team">Team</h2><span class="badge b-grey">' + DATA.projects[0].members.length + '</span></div>' + team +
      '<button class="btn btn--line" type="button" data-act="invite" style="width:100%;margin-top:10px">Invite teammates</button></section>' +
      '<section class="card cta"><h3>Turn messages into tasks</h3><p>Any message can become a task. Hover a message and choose “Make task”.</p><a href="channel.html?c=design-review">Try it ' + icon('arrow', 14) + '</a></section></div></div>';
    function drawAct() {
      var ic = { mention: 'comments', task: 'task', reply: 'comments', file: 'link', join: 'plus' };
      var list = DATA.chatActivity.filter(function (a) { return actTab === 'all' || (actTab === 'mention' && a.type === 'mention') || (actTab === 'task' && a.type === 'task'); });
      $('#act-list').innerHTML = list.length ? '<ol class="tl">' + list.map(function (a) {
        return '<li><span class="tl-i">' + icon(ic[a.type], 18) + '</span><a href="channel.html?c=' + a.c + '"><p>' + (a.type === 'mention' ? '<span class="badge b-purple" style="margin-right:6px">' + icon('comments', 12) + 'Mention</span>' : '') + '<b>' + esc(M(a.who).name.split(' ')[0]) + '</b> ' + (a.type === 'mention' ? fmt(a.text) : a.text) + '</p><small>' + agoLabel(NOW - a.ago * 60000) + ' · #' + esc(a.c) + '</small></a></li>';
      }).join('') + '</ol>' : '<p class="empty">Nothing here yet.</p>';
      $$('[data-atab]').forEach(function (b) { b.classList.toggle('is-active', b.getAttribute('data-atab') === actTab); b.setAttribute('aria-selected', b.getAttribute('data-atab') === actTab); });
    }
    drawAct();
    $$('[data-atab]').forEach(function (b) { b.addEventListener('click', function () { actTab = b.getAttribute('data-atab'); drawAct(); }); });
  }

  /* Channel */
  var EMOJI = ['👍', '🎉', '👀', '✅', '❤️', '🙌'];
  var chat = { q: '', draftTask: '', muted: false, details: null, thread: null, tab: 'thread' };
  function reactionsOf(m) {
    var base = {}; (m.react || []).forEach(function (r) { base[r.e] = r.n; });
    var mine = cs.react[m.id] || {};
    Object.keys(mine).forEach(function (e) { if (!(e in base)) base[e] = 0; });
    return Object.keys(base).map(function (e) { return { e: e, n: base[e] + (mine[e] ? 1 : 0), me: !!mine[e] }; }).filter(function (r) { return r.n > 0; });
  }
  function repliesOf(id) {
    var seed = ((DATA.threads || {})[id] || []).map(function (m) { var o = {}; for (var k in m) o[k] = m[k]; o.ts = NOW - m.ago * 60000; return o; });
    return seed.concat(cs.threads[id] || []).sort(function (a, b) { return a.ts - b.ts; });
  }
  function taskCardHTML(t) {
    return '<a class="tcard-e" href="board.html?p=' + t.p + '"><span class="chk-e ' + (t.status === 'done' ? 'on' : '') + '">' + icon('check', 14) + '</span><span class="te-t"><b>' + esc(t.title) + '</b><small>' + dueLabel(t) + '</small></span><span class="badge ' + ({ todo: 'b-grey', progress: 'b-purple', review: 'b-amber', done: 'b-green' }[t.status]) + '">' + STATUS[t.status].n + '</span>' + avatar(t.who, 24) + '</a>';
  }
  function bodyHTML(m, withReact) {
    var tid = m.task || cs.taskOf[m.id], t = tid && taskById(tid), h = (window.PTACT && window.PTACT.card(m.text)) || '<p class="cm-t">' + fmt(m.text) + '</p>';
    if (m.file) h += '<div class="fcard"><span class="fi">' + icon('drive', 20) + '</span><div><b>' + esc(m.file.name) + '</b><small>' + esc(m.file.size) + ' · ' + esc(m.file.source) + '</small></div><button class="btn btn--line btn--sm" type="button" data-act="toast" data-msg="Opening files is planned with the Files screen.">Open</button></div>';
    if (t) h += taskCardHTML(t);
    var rs = reactionsOf(m);
    if (rs.length) h += '<div class="rx">' + rs.map(function (r) { return '<button type="button" class="rx-b ' + (r.me ? 'me' : '') + '" data-rx="' + m.id + '" data-e="' + r.e + '" aria-pressed="' + r.me + '" aria-label="' + r.e + ' ' + r.n + '">' + r.e + ' ' + r.n + '</button>'; }).join('') +
      '<button type="button" class="rx-b add" data-rxadd="' + m.id + '" data-pop aria-label="Add reaction">' + icon('plus', 14) + '</button></div>';
    return { html: h, task: t };
  }
  function msgHTML(m, prev) {
    var same = prev && prev.who === m.who && m.ts - prev.ts < 5 * 60000, b = bodyHTML(m), rp = repliesOf(m.id);
    var h = '<article class="cm ' + (same ? 'same' : '') + '" data-id="' + m.id + '">' + (same ? '<span class="cm-av"></span>' : '<span class="cm-av">' + avatar(m.who, 40) + '</span>') + '<div class="cm-b">' +
      (same ? '' : '<div class="cm-h"><b>' + esc(M(m.who).name) + '</b><time>' + clock(m.ts) + '</time></div>') + b.html;
    if (rp.length) {
      var who = []; rp.forEach(function (r) { if (who.indexOf(r.who) < 0) who.push(r.who); });
      h += '<button class="th-chip" type="button" data-th="' + m.id + '">' + stack(who, 3, 22) + '<b>' + rp.length + ' repl' + (rp.length === 1 ? 'y' : 'ies') + '</b><span>Last reply ' + agoLabel(rp[rp.length - 1].ts) + '</span>' + icon('right', 14) + '</button>';
    }
    h += '</div><div class="cm-acts" role="toolbar" aria-label="Message actions"><button type="button" data-rxadd="' + m.id + '" data-pop aria-label="Add reaction" title="Add reaction">' + icon('plus', 16) + '</button><button type="button" data-th="' + m.id + '" aria-label="Reply in thread" title="Reply in thread">' + icon('comments', 16) + '</button>' +
      (b.task ? '' : '<button type="button" data-mk="' + m.id + '" aria-label="Make task" title="Make task">' + icon('task', 16) + '</button>') + '</div></article>';
    return h;
  }
  function drawMsgs(c, scroll) {
    var box = $('#cm-list'), list = msgsOf(c), q = chat.q.trim().toLowerCase();
    if (q) list = list.filter(function (m) { return m.text.toLowerCase().indexOf(q) > -1 || M(m.who).name.toLowerCase().indexOf(q) > -1; });
    var out = '', day = '', prev = null;
    list.forEach(function (m) {
      var d = dayLabel(m.ts);
      if (d !== day) { out += '<div class="day"><span>' + d + '</span></div>'; day = d; prev = null; }
      out += msgHTML(m, prev); prev = m;
    });
    box.innerHTML = out || (q ? '<p class="empty">No message matches “' + esc(chat.q) + '”.</p>' : '<div class="chat-empty"><img class="es-img" src="images/empty/chat.webp" alt="" onerror="this.remove()"><b>This is the start of ' + (c.type === 'dm' ? esc(c.name) : '#' + esc(c.name)) + '</b><p>Say hello, share a file or turn an idea into a task.</p></div>');
    if (scroll !== false) box.scrollTop = box.scrollHeight;
  }
  function statusLabel(s) { return { online: 'Online', away: 'Away', offline: 'Offline' }[s] || s; }
  function detailsHTML(c) {
    var dm = c.type === 'dm', files = msgsOf(c).filter(function (m) { return m.file; }).map(function (m) { return { name: m.file.name, meta: m.file.size + ' · ' + M(m.who).name.split(' ')[0] }; });
    if (dm) DATA.files.filter(function (f) { return f.by === c.other || f.by === DATA.me; }).slice(0, 3).forEach(function (f) { files.push({ name: f.name, meta: f.size + ' · ' + M(f.by).name.split(' ')[0] }); });
    var h = '<div class="dt-head"><h2>Details</h2><button class="icon-btn" type="button" id="dt-close" aria-label="Close details">' + icon('close', 18) + '</button></div>';
    if (dm) {
      var o = M(c.other), tog = DATA.projects.filter(function (p) { return p.members.indexOf(c.other) > -1 && p.members.indexOf(DATA.me) > -1; });
      var ot = open(tasks).filter(function (t) { return t.who === c.other; }).slice(0, 3);
      h += '<div class="dt-me">' + avatar(c.other, 56) + '<div><b>' + esc(o.name) + '</b><span>' + esc(o.role) + '</span><span class="dt-st"><i class="st ' + o.status + '"></i>' + statusLabel(o.status) + '</span></div></div>' +
        '<h3>Projects together <span class="cnt">' + tog.length + '</span></h3><div class="chips">' + tog.map(function (p) { return '<a class="chip-l" href="project.html?p=' + p.id + '"><i class="sb-dot" style="background:' + p.color + '"></i>' + esc(p.name) + '</a>'; }).join('') + '</div>' +
        (ot.length ? '<h3>Open tasks of ' + esc(o.name.split(' ')[0]) + '</h3><div class="dt-list">' + ot.map(function (t) { return '<a href="board.html?p=' + t.p + '">' + icon('task', 16) + '<span>' + esc(t.title) + '</span><small>' + dueLabel(t) + '</small></a>'; }).join('') + '</div>' : '');
    } else {
      h += '<p class="dt-desc">' + esc(c.desc) + '</p><h3>Members <span class="cnt">' + c.members.length + '</span></h3><div class="dt-list">' + c.members.map(function (id) { return '<a href="channel.html?c=dm-' + id + '">' + avatar(id, 28) + '<span>' + esc(M(id).name) + '</span><small>' + esc(M(id).role) + '</small></a>'; }).join('') + '</div>';
    }
    h += '<h3 id="dt-files">Shared files <span class="cnt">' + files.length + '</span></h3><div class="dt-list">' + (files.length ? files.map(function (f) { return '<button type="button" data-act="toast" data-msg="Opening files is planned with the Files screen."><span class="fi s">' + icon('drive', 16) + '</span><span><b>' + esc(f.name) + '</b><small>' + esc(f.meta) + '</small></span></button>'; }).join('') : '<p class="empty" style="text-align:left;padding:4px 0">No file shared yet.</p>') + '</div>' +
      '<button class="btn btn--line" type="button" id="dt-search" style="width:100%;margin-top:14px">' + icon('search', 18) + 'Search in conversation</button>';
    return h;
  }
  function threadHTML(c, m) {
    var rp = repliesOf(m.id), b = bodyHTML(m);
    var head = '<header class="th-head"><div><small>' + (c.type === 'dm' ? esc(c.name) : '#' + esc(c.name)) + '</small><h2>' + rp.length + ' repl' + (rp.length === 1 ? 'y' : 'ies') + '</h2></div><button class="icon-btn" type="button" id="th-close" aria-label="Close thread">' + icon('close', 20) + '</button></header>' +
      '<div class="th-tabs" role="tablist"><button type="button" role="tab" class="' + (chat.tab === 'thread' ? 'is-active' : '') + '" data-tt="thread" aria-selected="' + (chat.tab === 'thread') + '">Thread</button><button type="button" role="tab" class="' + (chat.tab === 'all' ? 'is-active' : '') + '" data-tt="all" aria-selected="' + (chat.tab === 'all') + '">All replies</button></div>';
    var body = '';
    if (chat.tab === 'all') {
      var ths = msgsOf(c).filter(function (x) { return repliesOf(x.id).length; });
      body = ths.length ? ths.map(function (x) { var r = repliesOf(x.id); return '<button class="th-row" type="button" data-th="' + x.id + '">' + avatar(x.who, 32) + '<span><b>' + esc(M(x.who).name) + '</b><small>' + esc(x.text) + '</small></span><em>' + r.length + '</em></button>'; }).join('') : '<p class="empty">No thread in this conversation yet.</p>';
    } else {
      body = '<div class="th-parent"><span class="cm-av">' + avatar(m.who, 36) + '</span><div class="cm-b"><div class="cm-h"><b>' + esc(M(m.who).name) + '</b><time>' + clock(m.ts) + '</time></div>' + b.html + '</div></div><div class="th-list">' +
        rp.map(function (r) { var rb = bodyHTML(r); return '<div class="th-r"><span class="cm-av">' + avatar(r.who, 36) + '</span><div class="cm-b"><div class="cm-h"><b>' + esc(M(r.who).name) + '</b><time>' + clock(r.ts) + '</time></div>' + rb.html + '</div></div>'; }).join('') + '</div>';
    }
    var foot = '<form class="th-form" id="th-form" novalidate><div class="th-in"><label class="sr" for="th-input">Reply to thread</label><input id="th-input" placeholder="Reply to thread…" autocomplete="off">' +
      '<button type="button" id="th-at" aria-label="Mention someone">@</button><button type="button" id="th-em" data-pop aria-label="Emoji">☺</button><button type="button" data-act="toast" data-msg="Voice messages are not planned yet." aria-label="Voice message">' + icon('chat', 18) + '</button></div><button class="btn btn--dark" type="submit" id="th-send" disabled>Send</button></form>';
    return head + '<div class="th-body">' + body + '</div>' + (chat.tab === 'thread' ? foot : '');
  }
  function channelTabs(pid) {
    var tabs = [['Overview', 'project.html?p=' + pid], ['Board', 'board.html?p=' + pid], ['List', 'board.html?p=' + pid + '&view=list'], ['Calendar'], ['Chat', 'chat.html', 1], ['Files', 'files.html?p=' + pid], ['Reports', 'reports.html?p=' + pid]];
    return '<div class="tabs ch-tabs">' + tabs.map(function (t) {
      return t[1] ? '<a class="tab ' + (t[2] ? 'is-active' : '') + '" href="' + t[1] + '" ' + (t[2] ? 'aria-current="page"' : '') + '>' + t[0] + '</a>' : '<button class="tab" type="button" aria-disabled="true" data-act="toast" data-msg="' + t[0] + ' is not built yet. It comes next.">' + t[0] + '</button>';
    }).join('') + '</div>';
  }
  function renderChannel() {
    var c = chanById(ctx.c) || DATA.channels[1] || DATA.channels[0];
    if (!c) { pageEl.innerHTML = '<p class="empty">No channel yet.</p>'; return; }
    ctx.c = c.id;
    if (!cs.read[c.id]) { cs.read[c.id] = 1; saveChat(); renderSidebar(); }
    var p = c.p ? P(c.p) : null, dm = c.type === 'dm';
    if (chat.details === null) chat.details = dm && innerWidth > 1300;
    var sub = dm ? (M(c.other).role + ' · ' + statusLabel(M(c.other).status)) : 'Shared channel · ' + c.members.length + (c.members.length === 1 ? ' member' : ' members');
    var nm = dm ? c.name : '#' + c.name;
    pageEl.className = 'page page--chat';
    pageEl.innerHTML = '<div class="ch-wrap"><div class="ch-main"><header class="ch-head"><div class="ch-id">' + (dm ? avatar(c.other, 48) : '<span class="hash-tile lg">#</span>') + '<div><h1>' + esc(c.name) + '</h1><p>' + esc(sub) + ' ' + (dm ? '' : stack(c.members, 4, 24)) + '</p></div></div>' +
      '<div class="ch-tools">' + (dm ? '' : '<a class="btn btn--soft ch-sched" href="join-call.html?c=' + encodeURIComponent(c.id) + '">' + icon('chat', 18) + 'Join call</a><a class="btn btn--line ch-sched" href="schedule-call.html?c=' + encodeURIComponent(c.id) + '">' + icon('due-date', 18) + 'Schedule call</a>') +
      '<div class="ch-search" id="ch-search" hidden><label class="sr" for="cq">Search in this conversation</label><input id="cq" type="search" placeholder="Search messages" value="' + esc(chat.q) + '"></div>' +
      '<button class="icon-btn bordered" type="button" id="b-files" aria-label="Shared files" title="Shared files">' + icon('drive', 18) + '</button>' +
      '<button class="icon-btn bordered" type="button" id="b-search" aria-label="Search in conversation" title="Search in conversation">' + icon('search', 18) + '</button>' +
      '<button class="icon-btn bordered" type="button" id="b-mute" aria-pressed="' + chat.muted + '" aria-label="Mute notifications" title="Mute notifications">' + icon('bell', 18) + '</button>' +
      '<button class="icon-btn bordered ' + (chat.details ? 'on' : '') + '" type="button" id="b-info" aria-pressed="' + chat.details + '" aria-label="Show details" title="Details">' + icon('info', 18) + '</button></div></header>' +
      (p ? channelTabs(p.id) : '') +
      '<div class="cm-list" id="cm-list" aria-live="polite" tabindex="0" aria-label="Messages"></div>' +
      '<form class="composer" id="composer" novalidate><div class="cp-tabs"><button type="button" class="is-active">Message</button><button type="button" data-act="toast" data-msg="Posts (long messages) are planned with the composer page.">Post</button></div>' +
      '<div class="cp-task" id="cp-task" hidden></div><div class="mention-list" id="mlist" hidden></div>' +
      '<label class="sr" for="cp-in">Write to ' + esc(nm) + '</label><textarea id="cp-in" rows="1" placeholder="Write to ' + esc(dm ? c.name.split(' ')[0] : nm) + '"></textarea>' +
      '<div class="cp-bar"><div class="cp-tools">' +
      '<button type="button" data-act="toast" data-msg="Quick actions come with the composer page." aria-label="More" title="More">' + icon('plus', 18) + '</button>' +
      '<button type="button" id="t-at" aria-label="Mention someone" title="Mention someone">@</button>' +
      '<button type="button" id="t-emoji" data-pop aria-label="Emoji" title="Emoji">☺</button>' +
      '<button type="button" id="t-task" data-pop aria-label="Attach a task" title="Attach a task">' + icon('task', 18) + '</button>' +
      '<button type="button" data-act="toast" data-msg="Files are shared as Drive / Dropbox links (see the CdC)." aria-label="Attach a file link" title="Attach a file link">' + icon('link', 18) + '</button>' +
      '<button type="button" class="ai" data-act="toast" data-msg="AI writing help is part of the IA features (preview)." aria-label="Improve with AI" title="Improve with AI">' + icon('sparkle', 18) + '</button></div>' +
      '<button class="btn btn--dark" type="submit" id="cp-send" disabled>Send</button></div></form></div>' +
      '<aside class="details" id="details" aria-label="Details" ' + (chat.details ? '' : 'hidden') + '></aside></div><aside class="thread" id="thread" aria-label="Thread" hidden></aside>';
    drawMsgs(c); drawDetails(c);
    var inp = $('#cp-in'), send = $('#cp-send');
    function sync() { send.disabled = !inp.value.trim(); inp.style.height = 'auto'; inp.style.height = Math.min(inp.scrollHeight, 140) + 'px'; mention(); }
    function mention() {
      var m = /(^|\s)@([A-Za-z]*)$/.exec(inp.value.slice(0, inp.selectionStart)), ml = $('#mlist');
      if (!m) { ml.hidden = true; return; }
      var res = c.members.filter(function (id) { return id !== DATA.me && M(id).name.toLowerCase().indexOf(m[2].toLowerCase()) === 0; });
      if (!res.length) { ml.hidden = true; return; }
      ml.innerHTML = res.map(function (id) { return '<button type="button" data-mn="' + M(id).name.split(' ')[0] + '">' + avatar(id, 22) + esc(M(id).name) + '<small>' + esc(M(id).role) + '</small></button>'; }).join(''); ml.hidden = false;
    }
    $('#mlist').addEventListener('mousedown', function (e) {
      var b = e.target.closest('[data-mn]'); if (!b) return; e.preventDefault();
      var pos = inp.selectionStart, before = inp.value.slice(0, pos).replace(/@[A-Za-z]*$/, '@' + b.getAttribute('data-mn') + ' ');
      inp.value = before + inp.value.slice(pos); inp.focus(); inp.setSelectionRange(before.length, before.length); sync();
    });
    inp.addEventListener('input', sync);
    inp.addEventListener('keydown', function (e) { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); if (inp.value.trim()) $('#composer').requestSubmit(); } });
    function drawDraftTask() {
      var t = chat.draftTask && taskById(chat.draftTask), el = $('#cp-task');
      el.hidden = !t; if (t) el.innerHTML = icon('task', 16) + '<b>' + esc(t.title) + '</b><button type="button" aria-label="Remove task">' + icon('close', 14) + '</button>';
      var rm = $('button', el); if (rm) rm.addEventListener('click', function () { chat.draftTask = ''; drawDraftTask(); });
    }
    drawDraftTask();
    $('#composer').addEventListener('submit', function (e) {
      e.preventDefault(); var v = inp.value.trim(); if (!v) return;
      var m = { id: 'u' + Date.now(), who: DATA.me, ts: Date.now(), text: v }; if (chat.draftTask) m.task = chat.draftTask;
      (cs.added[c.id] = cs.added[c.id] || []).push(m); saveChat(); chat.draftTask = ''; inp.value = ''; sync(); drawDraftTask(); drawMsgs(c); drawDetails(c); inp.focus(); renderSidebar();
    });
    $('#t-at').addEventListener('click', function () { inp.focus(); var pos = inp.selectionStart; inp.value = inp.value.slice(0, pos) + '@' + inp.value.slice(pos); inp.setSelectionRange(pos + 1, pos + 1); sync(); });
    $('#t-emoji').addEventListener('click', function (e) {
      var pop = openPop(e.currentTarget, '<div class="emoji">' + EMOJI.concat(['😀', '🙏', '🔥']).map(function (x) { return '<button type="button" data-em="' + x + '">' + x + '</button>'; }).join('') + '</div>', { up: true });
      pop.addEventListener('click', function (ev) { var b = ev.target.closest('[data-em]'); if (!b) return; closePop(); inp.focus(); var pos = inp.selectionStart; inp.value = inp.value.slice(0, pos) + b.getAttribute('data-em') + inp.value.slice(pos); sync(); });
    });
    $('#t-task').addEventListener('click', function (e) {
      var list = open(tasksOf(c.p || 'p1')).slice(0, 7);
      var pop = openPop(e.currentTarget, '<div class="cap">Attach a task</div>' + list.map(function (t) { return '<button type="button" data-tk="' + t.id + '">' + icon('task', 16) + esc(t.title) + '</button>'; }).join(''), { up: true });
      pop.addEventListener('click', function (ev) { var b = ev.target.closest('[data-tk]'); if (!b) return; chat.draftTask = b.getAttribute('data-tk'); closePop(); drawDraftTask(); inp.focus(); });
    });
    function openSearch() { var w = $('#ch-search'); w.hidden = false; $('#cq').focus(); }
    $('#b-search').addEventListener('click', function () {
      var w = $('#ch-search'); w.hidden = !w.hidden; if (!w.hidden) $('#cq').focus(); else { chat.q = ''; drawMsgs(c); }
    });
    $('#cq').addEventListener('input', function (e) { chat.q = e.target.value; drawMsgs(c, false); });
    if (chat.q) $('#ch-search').hidden = false;
    $('#b-mute').addEventListener('click', function (e) { chat.muted = !chat.muted; e.currentTarget.setAttribute('aria-pressed', chat.muted); e.currentTarget.classList.toggle('on', chat.muted); toast(chat.muted ? 'Notifications muted for this conversation.' : 'Notifications are back on.'); });
    function setDetails(on) { chat.details = on; $('#details').hidden = !on; $('#b-info').classList.toggle('on', on); $('#b-info').setAttribute('aria-pressed', on); if (on) closeThread(); }
    $('#b-info').addEventListener('click', function () { setDetails(!chat.details); });
    $('#b-files').addEventListener('click', function () { setDetails(true); var f = $('#dt-files'); if (f) f.scrollIntoView({ block: 'start', behavior: 'smooth' }); });
    function drawDetails(cc) { var d = $('#details'); d.innerHTML = detailsHTML(cc || c); var x = $('#dt-close', d), s = $('#dt-search', d); if (x) x.addEventListener('click', function () { setDetails(false); $('#b-info').focus(); }); if (s) s.addEventListener('click', openSearch); }
    window.drawDetails = drawDetails;

    /* thread */
    function closeThread() { chat.thread = null; var t = $('#thread'); t.hidden = true; $('.page--chat').classList.remove('has-thread'); }
    function openThread(id, focus) {
      var m = msgsOf(c).filter(function (x) { return x.id === id; })[0]; if (!m) return;
      chat.thread = id; if (chat.details && innerWidth < 1500) setDetails(false);
      var t = $('#thread'); t.hidden = false; $('.page--chat').classList.add('has-thread');
      t.innerHTML = threadHTML(c, m);
      $('#th-close').addEventListener('click', function () { closeThread(); });
      $$('[data-tt]', t).forEach(function (b) { b.addEventListener('click', function () { chat.tab = b.getAttribute('data-tt'); openThread(id); }); });
      $$('[data-th]', t).forEach(function (b) { b.addEventListener('click', function () { chat.tab = 'thread'; openThread(b.getAttribute('data-th')); }); });
      $$('[data-rx]', t).forEach(function (b) { b.addEventListener('click', function () { var i = b.getAttribute('data-rx'), em = b.getAttribute('data-e'); cs.react[i] = cs.react[i] || {}; cs.react[i][em] = !cs.react[i][em]; saveChat(); openThread(id); }); });
      var inp2 = $('#th-input', t), send2 = $('#th-send', t);
      if (inp2) {
        inp2.addEventListener('input', function () { send2.disabled = !inp2.value.trim(); });
        $('#th-at', t).addEventListener('click', function () { inp2.value += '@'; inp2.focus(); });
        $('#th-em', t).addEventListener('click', function (e) {
          var pop = openPop(e.currentTarget, '<div class="emoji">' + EMOJI.map(function (x) { return '<button type="button" data-em="' + x + '">' + x + '</button>'; }).join('') + '</div>', { up: true });
          pop.addEventListener('click', function (ev) { var b = ev.target.closest('[data-em]'); if (!b) return; closePop(); inp2.value += b.getAttribute('data-em'); inp2.focus(); send2.disabled = false; });
        });
        $('#th-form', t).addEventListener('submit', function (e) {
          e.preventDefault(); var v = inp2.value.trim(); if (!v) return;
          (cs.threads[id] = cs.threads[id] || []).push({ id: 'r' + Date.now(), who: DATA.me, ts: Date.now(), text: v }); saveChat(); openThread(id); drawMsgs(c, false); $('#th-input').focus();
        });
        if (focus !== false) inp2.focus();
        var body = $('.th-body', t); body.scrollTop = body.scrollHeight;
      }
    }
    $('#thread').addEventListener('keydown', function (e) { if (e.key === 'Escape') { closeThread(); } });
    var list = $('#cm-list');
    list.addEventListener('click', function (e) {
      var rx = e.target.closest('[data-rx]'), add = e.target.closest('[data-rxadd]'), mk = e.target.closest('[data-mk]'), th = e.target.closest('[data-th]');
      if (th) { chat.tab = 'thread'; openThread(th.getAttribute('data-th')); }
      else if (rx) { var id = rx.getAttribute('data-rx'), em = rx.getAttribute('data-e'); cs.react[id] = cs.react[id] || {}; cs.react[id][em] = !cs.react[id][em]; saveChat(); drawMsgs(c, false); }
      else if (add) {
        var mid = add.getAttribute('data-rxadd');
        var pop = openPop(add, '<div class="emoji">' + EMOJI.map(function (x) { return '<button type="button" data-em="' + x + '">' + x + '</button>'; }).join('') + '</div>');
        pop.addEventListener('click', function (ev) { var b = ev.target.closest('[data-em]'); if (!b) return; cs.react[mid] = cs.react[mid] || {}; cs.react[mid][b.getAttribute('data-em')] = true; saveChat(); closePop(); drawMsgs(c, false); });
      } else if (mk) {
        var msg = msgsOf(c).filter(function (x) { return x.id === mk.getAttribute('data-mk'); })[0];
        var title = msg.text.replace(/@[A-Za-z]+\s?/g, '').replace(/\s+/g, ' ').trim().slice(0, 70) || 'Follow up on a message';
        var t = { id: 'n' + Date.now(), p: c.p || 'p1', title: title, status: 'todo', priority: 'Medium', label: 'Design', who: DATA.me, due: 3, upd: 0, comments: 0, files: 0 };
        tasks.push(t); save(); cs.taskOf[msg.id] = t.id; saveChat(); drawMsgs(c, false); drawDetails(c); renderSidebar(); toast('Task created from this message.');
      }
    });
    if (location.hash === '#compose') inp.focus();
    if (qs.get('thread')) openThread(qs.get('thread'), false);
  }

  /* ---------- 7c. Chat overlays: new channel, follow-ups, notifications ---------- */
  function slug(v) { return v.toLowerCase().replace(/\s+/g, '-').replace(/[^a-z0-9-]/g, '').replace(/-{2,}/g, '-').slice(0, 40); }
  function newChannelModal() {
    if (DATA.real) { window.PTWM.channel(); return; }
    var proj = P('p1') || { name: 'this project', members: [] }, people = {};
    var m = modalShell('m-chan', 'Create a channel', 'Channels keep a project conversation in one place.',
      '<form novalidate><div class="fld"><label for="nc-name">Channel name</label><div class="nc-name"><span class="hash-tile">#</span><input id="nc-name" maxlength="40" placeholder="e.g. design-review" autocomplete="off"></div><span class="msg-e" role="alert"></span></div>' +
      '<div class="fld"><label for="nc-desc">Description</label><input id="nc-desc" maxlength="120" placeholder="What is this channel about?" autocomplete="off"></div>' +
      '<div class="fld"><label id="nc-vis-l">Visibility</label><div class="nc-vis" role="radiogroup" aria-labelledby="nc-vis-l">' +
      '<label class="is-on"><input type="radio" name="nc-vis" value="private" checked><span class="nc-ic">' + icon('security', 16) + '</span><span><b>Private to ' + esc(proj.name) + '</b><small>Only project members can find it</small></span></label>' +
      '<label><input type="radio" name="nc-vis" value="public"><span class="nc-ic">' + icon('language', 16) + '</span><span><b>Public</b><small>Everyone in the workspace can join</small></span></label></div></div>' +
      '<div class="fld nc-people"><label for="nc-find">People</label><div class="nc-find"><input id="nc-find" placeholder="Add people by name" autocomplete="off"><div class="nc-sug" id="nc-sug" hidden></div></div><div id="nc-list"></div>' +
      '<button type="button" class="nc-more" id="nc-all">' + icon('plus', 14) + ' Add everyone from ' + esc(proj.name) + '</button></div>' +
      '<details class="nc-adv"><summary>' + icon('down', 14) + ' Advanced</summary><label class="nc-chk"><input type="checkbox" id="nc-ro"> Read-only for members (only admins can post)</label><label class="nc-chk"><input type="checkbox" id="nc-pin"> Pin to the top of the sidebar</label></details>' +
      '<div class="foot nc-foot"><button type="button" class="btn btn--line" data-act="close">Cancel</button><span class="sp"></span><button type="button" class="nc-skip" id="nc-skip">Skip for now</button><button type="submit" class="btn btn--dark">Create channel</button></div></form>');
    m.classList.add('modal--lg');
    var name = $('#nc-name', m), find = $('#nc-find', m), sug = $('#nc-sug', m), list = $('#nc-list', m);
    function drawPeople() {
      var ids = Object.keys(people);
      list.innerHTML = ids.map(function (i) {
        return '<div class="nc-p">' + avatar(i, 30) + '<span class="nm">' + esc(M(i).name) + '</span><select data-r="' + i + '" aria-label="Role of ' + esc(M(i).name) + '"><option' + (people[i] === 'Member' ? ' selected' : '') + '>Member</option><option' + (people[i] === 'Admin' ? ' selected' : '') + '>Admin</option></select><button type="button" class="mini ghost" data-rm="' + i + '" aria-label="Remove ' + esc(M(i).name) + '">' + icon('close', 14) + '</button></div>';
      }).join('');
    }
    function drawSug() {
      var v = find.value.trim().toLowerCase();
      var c = DATA.members.filter(function (x) { return x.id !== DATA.me && !people[x.id] && (!v || x.name.toLowerCase().indexOf(v) > -1); });
      sug.hidden = !c.length || document.activeElement !== find;
      sug.innerHTML = c.slice(0, 5).map(function (x) { return '<button type="button" data-add="' + x.id + '">' + avatar(x.id, 24) + '<span>' + esc(x.name) + '</span><small>' + esc(x.role) + '</small></button>'; }).join('');
    }
    find.addEventListener('focus', drawSug); find.addEventListener('input', drawSug);
    sug.addEventListener('mousedown', function (e) { e.preventDefault(); });
    sug.addEventListener('click', function (e) { var b = e.target.closest('[data-add]'); if (!b) return; people[b.getAttribute('data-add')] = 'Member'; find.value = ''; drawPeople(); sug.hidden = true; find.focus(); });
    find.addEventListener('blur', function () { sug.hidden = true; });
    list.addEventListener('click', function (e) { var b = e.target.closest('[data-rm]'); if (b) { delete people[b.getAttribute('data-rm')]; drawPeople(); } });
    list.addEventListener('change', function (e) { var r = e.target.getAttribute('data-r'); if (r) people[r] = e.target.value; });
    $('#nc-all', m).addEventListener('click', function () { (proj.members || []).forEach(function (i) { if (i !== DATA.me && !people[i]) people[i] = 'Member'; }); drawPeople(); });
    $$('input[name=nc-vis]', m).forEach(function (r) { r.addEventListener('change', function () { $$('.nc-vis label', m).forEach(function (l) { l.classList.toggle('is-on', l.querySelector('input').checked); }); }); });
    name.addEventListener('input', function () { var p = name.selectionStart, v = slug(name.value); if (v !== name.value) name.value = v; fieldErr(name, ''); });
    function check() {
      var v = name.value.replace(/^-+|-+$/g, '');
      if (!v) { fieldErr(name, 'Give the channel a name, for example design-review.'); return null; }
      if (DATA.channels.some(function (c) { return c.name === v; })) { fieldErr(name, 'A channel named #' + v + ' already exists. Try another name.'); return null; }
      fieldErr(name, ''); return v;
    }
    name.addEventListener('blur', function () { if (name.value) check(); });
    function create(skip) {
      var v = check(); if (!v) { name.focus(); return; }
      var priv = $('input[name=nc-vis]:checked', m).value === 'private', mem = [DATA.me].concat(skip ? [] : Object.keys(people));
      if (!priv) mem = DATA.members.map(function (x) { return x.id; });
      var desc = $('#nc-desc', m).value.trim() || 'Conversation about ' + v.replace(/-/g, ' ') + '.';
      var ch = { id: v, name: v, p: 'p1', pinned: $('#nc-pin', m).checked, unread: 0, desc: desc, members: mem, vis: priv ? 'private' : 'public', readonly: $('#nc-ro', m).checked, custom: true };
      cs.chans.push(ch); DATA.channels.push(ch);
      (cs.added[v] = cs.added[v] || []).push({ id: 'w' + Date.now(), who: DATA.me, ts: Date.now(), text: 'Created this channel. ' + desc });
      cs.read[v] = 1; saveChat(); closeOverlay(); toast('#' + v + ' created.');
      setTimeout(function () { location.href = 'channel.html?c=' + encodeURIComponent(v); }, 350);
    }
    $('form', m).addEventListener('submit', function (e) { e.preventDefault(); create(false); });
    $('#nc-skip', m).addEventListener('click', function () { create(true); });
    drawPeople(); openOverlay(m, '#nc-name');
  }

  /* Follow-ups */
  var fuTab = 'open';
  function fuAll() {
    return DATA.followups.concat(cs.fu.extra).map(function (f) { var o = {}; for (var k in f) o[k] = f[k]; o.ts = f.ts || (NOW - f.ago * 60000); return o; }).sort(function (a, b) { return b.ts - a.ts; });
  }
  function fuState(f) { return cs.fu.st[f.id] || f.state || 'open'; }
  function fuOpen() { return fuAll().filter(function (f) { return fuState(f) === 'open'; }).length; }
  function fuTitle(t) { return t.replace(/@[A-Za-z]+\s?/g, '').replace(/\s+/g, ' ').replace(/\?$/, '').trim().slice(0, 70) || 'Follow up'; }
  function fuMake(f, extra) {
    var t = { id: 'n' + Date.now(), p: (chanById(f.c) || {}).p || 'p1', title: extra || fuTitle(f.text), status: 'todo', priority: 'Medium', label: 'Design', who: DATA.me, due: 3, upd: 0, comments: 0, files: 0 };
    tasks.push(t); save(); return t;
  }
  function followupsModal() {
    var m = modalShell('m-fu', 'Follow-ups', 'Turn assigned messages into tasks',
      '<button class="icon-btn fu-x" type="button" data-act="close" aria-label="Close">' + icon('close') + '</button><div class="fu-tabs" role="tablist" id="fu-tabs"></div><div id="fu-body"></div>');
    m.classList.add('modal--fu');
    function done(f, st, msg) { cs.fu.st[f.id] = st; saveChat(); draw(); renderSidebar(); if (msg) toast(msg); }
    function card(f) {
      var st = fuState(f), when = dayLabel(f.ts) === 'Today' ? clock(f.ts) : clock(f.ts), ch = chanById(f.c) || { name: f.c }, tid = cs.fu.task[f.id], tk = tid && taskById(tid);
      var where = f.c.indexOf('dm-') === 0 ? 'Direct message' : esc((P(ch.p) || {}).name || 'Website Redesign') + ' · <a href="channel.html?c=' + esc(f.c) + '">#' + esc(ch.name) + '</a>';
      if (f.kind === 'file') {
        return '<div class="fu-file"><span class="fu-fi">' + icon('file', 20) + '</span><b>' + esc(f.text) + '</b><small>shared by ' + esc(M(f.who).name.split(' ')[0]) + '</small>' +
          (st === 'open' ? '<button class="btn btn--line btn--sm" type="button" data-fu="attach" data-id="' + f.id + '">Attach to task</button>' : (tk ? '<span class="fu-chip b-green">Attached to ' + esc(tk.title) + '</span>' : '<span class="fu-chip b-grey">Done</span>')) + '</div>';
      }
      var acts = '';
      if (st === 'open') acts = '<button class="fu-ok" type="button" data-fu="done" data-id="' + f.id + '" aria-label="Mark as done" title="Mark as done">' + icon('check', 16) + '</button>' +
        '<button class="btn btn--line btn--sm" type="button" data-fu="convert" data-id="' + f.id + '">Convert to task</button>' +
        '<button class="btn btn--line btn--sm" type="button" data-fu="attach" data-id="' + f.id + '">Attach to task</button>' +
        '<button class="btn btn--purple btn--sm" type="button" data-fu="new" data-id="' + f.id + '">New task</button>';
      else if (st === 'triaged') acts = '<button class="btn btn--line btn--sm" type="button" data-fu="reopen" data-id="' + f.id + '">Move to open</button><button class="fu-ok" type="button" data-fu="done" data-id="' + f.id + '" aria-label="Mark as done" title="Mark as done">' + icon('check', 16) + '</button>';
      else acts = (tk ? '<span class="fu-chip b-green">Task: ' + esc(tk.title) + '</span>' : '<span class="fu-chip b-grey">Done</span>') + '<button class="btn btn--line btn--sm" type="button" data-fu="reopen" data-id="' + f.id + '">Reopen</button>';
      return '<article class="fu-card">' + avatar(f.who, 40) + '<div class="fu-c"><div class="fu-top"><b>' + esc(M(f.who).name) + '</b><time>' + when + '</time></div><p>' + fmt(f.text) + '</p>' +
        '<div class="fu-meta"><span class="fu-where">' + where + '</span><span class="fu-for">For ' + esc(M(DATA.me).name) + '</span></div><div class="fu-acts">' + acts + (st === 'open' ? '<button class="fu-later" type="button" data-fu="triage" data-id="' + f.id + '">Triage for later</button>' : '') + '</div></div></article>';
    }
    function draw() {
      var all = fuAll(), by = { open: [], triaged: [], done: [] };
      all.forEach(function (f) { by[fuState(f)].push(f); });
      $('#fu-tabs', m).innerHTML = [['open', 'Open'], ['triaged', 'Triaged'], ['done', 'Done']].map(function (t) {
        return '<button type="button" role="tab" aria-selected="' + (fuTab === t[0]) + '" class="' + (fuTab === t[0] ? 'is-on' : '') + '" data-tab="' + t[0] + '">' + t[1] + (t[0] === 'open' ? ' (' + by.open.length + ')' : '') + '</button>';
      }).join('');
      var items = by[fuTab], out = '', day = '';
      if (!items.length) out = '<p class="empty">' + (fuTab === 'open' ? 'Nothing to follow up. You are all caught up.' : fuTab === 'triaged' ? 'Nothing triaged for later.' : 'Nothing done yet.') + '</p>';
      items.forEach(function (f) { var d = dayLabel(f.ts); if (d !== day) { day = d; out += '<h3 class="fu-day">' + d + '</h3>'; } out += card(f); });
      out += '<div class="fu-ai"><span class="fu-aic">' + icon('sparkle', 20) + '</span><b>Let ProTask AI suggest follow-ups</b><button class="btn btn--dark" type="button" data-fu="suggest">Suggest follow-ups</button></div>';
      $('#fu-body', m).innerHTML = out;
    }
    m.addEventListener('click', function (e) {
      var tb = e.target.closest('[data-tab]'); if (tb) { fuTab = tb.getAttribute('data-tab'); draw(); return; }
      var b = e.target.closest('[data-fu]'); if (!b) return;
      var a = b.getAttribute('data-fu'), f = fuAll().filter(function (x) { return x.id === b.getAttribute('data-id'); })[0];
      if (a === 'done') done(f, 'done', 'Marked as done.');
      else if (a === 'triage') done(f, 'triaged', 'Moved to Triaged.');
      else if (a === 'reopen') done(f, 'open', 'Moved back to Open.');
      else if (a === 'convert') { var t = fuMake(f); cs.fu.task[f.id] = t.id; done(f, 'done', 'Task created: ' + t.title); }
      else if (a === 'new') { closeOverlay(); newTaskModal({ title: fuTitle(f.text), p: (chanById(f.c) || {}).p, after: function (t) { cs.fu.task[f.id] = t.id; cs.fu.st[f.id] = 'done'; saveChat(); renderSidebar(); } }); }
      else if (a === 'attach') {
        var mine = tasks.filter(function (t) { return t.status !== 'done'; }).slice(0, 6);
        var pop = openPop(b, '<div class="cap">Attach to which task?</div>' + mine.map(function (t) { return '<button type="button" data-tk="' + t.id + '">' + esc(t.title) + '</button>'; }).join(''));
        pop.addEventListener('click', function (ev) { var k = ev.target.closest('[data-tk]'); if (!k) return; cs.fu.task[f.id] = k.getAttribute('data-tk'); closePop(); done(f, 'done', 'Attached to “' + taskById(k.getAttribute('data-tk')).title + '”.'); });
      } else if (a === 'suggest') {
        var known = fuAll().map(function (x) { return x.mid; }), seen = fuAll().map(function (x) { return x.who + x.text; }), found = [];
        DATA.channels.map(function (c) { return c; }).concat(DATA.members.filter(function (x) { return x.id !== DATA.me; }).map(function (x) { return chanById('dm-' + x.id); })).forEach(function (c) {
          msgsOf(c).forEach(function (x) {
            if (x.who === DATA.me || known.indexOf(x.id) > -1 || Date.now() - x.ts > 3 * 864e5) return;
            if ((x.text.indexOf('?') > -1 || /@Ala/i.test(x.text)) && seen.indexOf(x.who + x.text) < 0) { known.push(x.id); seen.push(x.who + x.text); found.push({ id: 'fx' + x.id, mid: x.id, who: x.who, ts: x.ts, c: c.id, kind: 'mention', text: x.text }); }
          });
        });
        cs.fu.extra = cs.fu.extra.concat(found); saveChat(); fuTab = 'open'; draw(); renderSidebar();
        toast(found.length ? found.length + ' new follow-up' + (found.length > 1 ? 's' : '') + ' found from recent messages.' : 'No new follow-ups found. You are up to date.');
      }
    });
    draw(); openOverlay(m, '.fu-x');
  }

  /* Notifications */
  var nTab = 'all';
  function nTs(n) { return NOW - n.ago * 60000; }
  function nUnread(n) { return n.unread && cs.nread.indexOf(n.id) < 0; }
  function notifUnread() { return DATA.chatNotifs.filter(function (n) { return cs.nout.indexOf(n.id) < 0 && nUnread(n); }).length; }
  function nShort(ts) { var m = Math.max(1, Math.round((Date.now() - ts) / 60000)); return m < 60 ? m + 'm' : m < 1440 ? Math.round(m / 60) + 'h' : Math.round(m / 1440) + 'd'; }
  function notifDrawer() {
    var d = document.getElementById('d-notif'); if (d) d.remove();
    d = document.createElement('aside'); d.id = 'd-notif'; d.className = 'drawer drawer--n'; d.setAttribute('role', 'dialog'); d.setAttribute('aria-modal', 'true'); d.setAttribute('aria-label', 'Notifications');
    var summaryOn = false;
    function link(n) { return n.href ? n.href : n.c ? 'channel.html?c=' + n.c + (n.thread ? '&thread=' + n.thread : '') : ''; }
    function lead(n) {
      if (n.type === 'mention') return '<span class="nf-ic nf-at">@</span>';
      if (n.type === 'task') return '<span class="nf-ic">' + icon('check', 20) + '</span>';
      if (n.type === 'due') return '<span class="nf-ic nf-clock">' + icon('clock', 20) + '</span>';
      if (n.type === 'reply') return avatar(n.who, 34);
      if (n.type === 'file') return '<span class="nf-ic">' + icon('clip', 20) + '</span>';
      if (n.type === 'join') return '<span class="nf-ic">' + icon('userplus', 20) + '</span>';
      return '<span class="nf-ic nf-ai">' + icon('sparkle', 22) + '</span>';
    }
    function sumHTML() {
      var rows = DATA.channels.concat(DATA.members.filter(function (x) { return x.id !== DATA.me; }).map(function (x) { return chanById('dm-' + x.id); })).filter(function (c) { return chanUnread(c) > 0; });
      var tot = rows.reduce(function (a, c) { return a + chanUnread(c); }, 0);
      return '<div class="nf-sum"><b>' + tot + ' unread message' + (tot === 1 ? '' : 's') + '</b>' + (rows.length ? '<ul>' + rows.map(function (c) { return '<li><a href="channel.html?c=' + c.id + '">' + (c.type === 'dm' ? esc(c.name) : '#' + esc(c.name)) + '</a> · ' + chanUnread(c) + ' new</li>'; }).join('') + '</ul>' : '<p>You have read everything. Nice.</p>') + '</div>';
    }
    function draw() {
      var items = DATA.chatNotifs.filter(function (n) { return cs.nout.indexOf(n.id) < 0; }).filter(function (n) { return nTab === 'all' || (nTab === 'mention' && (n.type === 'mention' || n.type === 'reply')) || (nTab === 'task' && (n.type === 'task' || n.type === 'due')); });
      var body = items.length ? items.map(function (n) {
        var inner = '<div class="nf-t"><b>' + esc(n.title) + '</b>' + (n.sub ? '<span>' + esc(n.sub) + '</span>' : '') + '</div>', end = '';
        if (n.type === 'join') end = '<div class="nf-end"><button class="btn btn--dark btn--sm" type="button" data-n="approve" data-id="' + n.id + '">Review</button><button class="nf-link" type="button" data-n="decline" data-id="' + n.id + '">Decline</button></div>';
        else if (n.type === 'ai') end = '<div class="nf-end"><button class="nf-link nf-sm" type="button" data-n="summary">View summary</button><time>' + nShort(nTs(n)) + '</time>' + (nUnread(n) ? '<i class="nf-dot"></i>' : '') + '</div>';
        else end = '<div class="nf-end"><time>' + nShort(nTs(n)) + '</time>' + (nUnread(n) ? '<i class="nf-dot"></i>' : '') + '</div>';
        var h = link(n) && n.type !== 'join' ? '<a class="nf-main" href="' + link(n) + '" data-n="open" data-id="' + n.id + '">' + lead(n) + inner + '</a>' : '<div class="nf-main">' + lead(n) + inner + '</div>';
        return '<div class="nf ' + (nUnread(n) ? 'is-unread' : '') + '">' + h + end + (n.type === 'ai' && summaryOn ? sumHTML() : '') + '</div>';
      }).join('') : '<p class="empty">No notifications here. You are all caught up.</p>';
      d.innerHTML = '<header class="nf-h"><h2>Notifications</h2><button class="icon-btn" type="button" data-act="close" aria-label="Close notifications">' + icon('bell') + '</button></header>' +
        '<div class="nf-tabs"><div role="tablist">' + [['all', 'All'], ['mention', 'Mentions'], ['task', 'Tasks']].map(function (t) { return '<button type="button" role="tab" aria-selected="' + (nTab === t[0]) + '" class="' + (nTab === t[0] ? 'is-on' : '') + '" data-tab="' + t[0] + '">' + t[1] + '</button>'; }).join('') + '</div><button class="nf-link" type="button" data-n="readall">Mark all as read</button></div>' +
        '<div class="nf-list">' + body + '</div><footer class="nf-f"><button class="nf-link nf-set" type="button" data-act="toast" data-msg="Notification settings are planned after the chat pages.">Notification settings</button></footer>';
    }
    draw(); root.appendChild(d);
    d.addEventListener('click', function (e) {
      var t = e.target.closest('[data-tab]'); if (t) { nTab = t.getAttribute('data-tab'); draw(); return; }
      var b = e.target.closest('[data-n]'); if (!b) return;
      var a = b.getAttribute('data-n'), id = b.getAttribute('data-id');
      if (a === 'readall') { DATA.chatNotifs.forEach(function (n) { if (cs.nread.indexOf(n.id) < 0) cs.nread.push(n.id); }); saveChat(); draw(); renderSidebar(); }
      else if (a === 'approve') { cs.nout.push(id); saveChat(); draw(); renderSidebar(); toast('Sara Mansour joined Website Redesign (demo).'); }
      else if (a === 'decline') { cs.nout.push(id); saveChat(); draw(); renderSidebar(); toast('Request declined.'); }
      else if (a === 'summary') { summaryOn = !summaryOn; draw(); }
      else if (a === 'open') { if (cs.nread.indexOf(id) < 0) { cs.nread.push(id); saveChat(); } }
    });
    openOverlay(d, '.icon-btn');
  }

  /* ---------- 7d. Planner: agenda, timeline, new event ---------- */
  var KEY_PL = 'protask.planner.v1';
  var ps = { added: [], done: {}, shared: {}, sched: {}, removed: [], sugg: {}, applied: [], moved: {}, out: [] };
  try { var _p = JSON.parse(localStorage.getItem(KEY_PL)); if (_p) ps = { added: _p.added || [], done: _p.done || {}, shared: _p.shared || {}, sched: _p.sched || {}, removed: _p.removed || [], sugg: _p.sugg || {}, applied: _p.applied || [], moved: _p.moved || {}, out: _p.out || [] }; } catch (e) {}
  function savePl() { try { localStorage.setItem(KEY_PL, JSON.stringify(ps)); } catch (e) {} }
  var pl = { day: 0, view: 'agenda', calM: 0, hide: {}, who: 'ala', rq: 'pending', rqp: 'all', insW: 0, wkWho: 'all', wkP: 'all', sel: null };
  var WD = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'], MONL = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
  var KCOL = { task: '#f5a623', event: '#ec4899', focus: '#2DD4BF' };
  function tmin(h) { var a = h.split(':'); return +a[0] * 60 + +a[1]; }
  function hhmm(m) { return String(Math.floor(m / 60)).padStart(2, '0') + ':' + String(m % 60).padStart(2, '0'); }
  function hrs(m) { var h = Math.round(m / 30) / 2; return h + 'h'; }
  function longDay(off) { var d = dateOf(off); return WD[d.getDay()] + ', ' + d.getDate() + ' ' + MONL[d.getMonth()]; }
  function isoOf(off) { var d = dateOf(off); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); }
  function plAll() {
    return DATA.planner.concat(ps.added).filter(function (x) { return ps.removed.indexOf(x.id) < 0; }).map(function (it) {
      var mv = ps.moved[it.id]; if (!mv) return it;
      var o = {}; for (var k in it) o[k] = it[k]; o.day = mv.day; o.start = mv.start; return o;
    });
  }
  function shIds(t) { return (t.sharedWith || []).map(function (x) { return x.id; }); }
  function schedInfo() { var m = {}; plAll().forEach(function (it) { if (it.kind === 'task' && it.tid && !it.rep) (m[it.tid] = m[it.tid] || []).push(it); }); return m; }
  function plItems(off) {
    var wd = dateOf(off).getDay();
    return plAll().filter(function (it) {
      if (it.rep === 'daily') return off >= it.day;
      if (it.rep === 'weekday') return off >= it.day && wd > 0 && wd < 6;
      if (it.rep === 'weekly') return off >= it.day && (off - it.day) % 7 === 0;
      return it.day === off;
    }).map(function (it) {
      var o = {}; for (var k in it) o[k] = it[k]; o.s = tmin(it.start); o.e = o.s + it.dur;
      if (it.kind === 'task') { var t = taskById(it.tid); o.t = t; o.title = t ? t.title : 'Task'; }
      return o;
    }).sort(function (a, b) { return a.s - b.s; });
  }
  function plStats(from, n) {
    var st = { min: 0, focus: 0, meet: 0, n: 0 };
    for (var i = 0; i < n; i++) plItems(from + i).forEach(function (it) { st.min += it.dur; st.n++; if (it.kind === 'focus') st.focus += it.dur; if (it.kind === 'event') st.meet++; });
    return st;
  }
  function weekStart() { var wd = dateOf(0).getDay(); return -((wd + 6) % 7); }
  function plannerPanelHTML() {
    var me = M(DATA.me), st = plStats(weekStart(), 7);
    var shared = DATA.shared.filter(function (x) { return !ps.shared[x.id]; });
    var h = '<div class="pn-head"><h2>My week</h2><button class="mini" type="button" data-act="newevent" aria-label="New event" title="New event">' + icon('plus', 18) + '</button></div><div class="pn-scroll">' +
      '<div class="pn-m"><a class="pn-i" href="dashboard.html">' + icon('home', 18) + '<span class="pn-l">Home</span></a><a class="pn-i is-active" href="planner.html">' + icon('calendar', 18) + '<span class="pn-l">Planner</span></a><a class="pn-i" href="board.html?p=all&mine=1">' + icon('tasks', 18) + '<span class="pn-l">My tasks</span></a></div>' +
      '<div class="pl-me">' + avatar(me.id, 46) + '<div><b>' + esc(me.name) + '</b><small>' + esc(me.role) + '</small></div></div>' +
      '<div class="pl-stats"><div><b>' + hrs(st.min) + '</b><small>Scheduled</small></div><div><b>' + hrs(st.focus) + '</b><small>Focus</small></div><div><b>' + st.meet + '</b><small>Events</small></div></div>' +
      '<div class="pl-leg"><span><i style="background:' + KCOL.task + '"></i>Task</span><span><i style="background:' + KCOL.event + '"></i>Event</span><span><i style="background:' + KCOL.focus + '"></i>Focus time</span></div>' +
      '<div class="pn-h"><span>Projects</span></div>';
    DATA.projects.slice(0, 3).forEach(function (p) { h += '<a class="pn-i" href="project.html?p=' + p.id + '"><i class="pn-dot" style="background:' + p.color + '"></i><span class="pn-l">' + esc(p.name) + '</span><small>' + open(tasksOf(p.id)).length + '</small></a>'; });
    h += '<div class="pn-h"><span>Shared with me</span></div>';
    if (!shared.length) h += '<p class="pl-none">Nothing waiting for you.</p>';
    shared.forEach(function (x) {
      h += '<div class="pl-sh"><div class="pl-sh-t">' + avatar(x.who, 24) + '<span><b>' + esc(x.title) + '</b><small>' + esc(M(x.who).name) + ' · ' + esc(x.project) + '</small></span></div><div class="pl-sh-a"><button class="btn btn--dark btn--sm" type="button" data-sh="accept" data-id="' + x.id + '">Accept</button><button class="btn btn--line btn--sm" type="button" data-sh="decline" data-id="' + x.id + '">Decline</button></div></div>';
    });
    return h + '</div>';
  }
  document.addEventListener('click', function (e) {
    var b = e.target.closest('[data-sh]'); if (!b) return;
    var x = DATA.shared.filter(function (i) { return i.id === b.getAttribute('data-id'); })[0], acc = b.getAttribute('data-sh') === 'accept';
    var sg = (ps.sugg && ps.sugg[x.id]) || { day: x.day == null ? 4 : x.day, start: x.start };
    ps.shared[x.id] = acc ? 'accepted' : 'declined';
    if (acc) {
      var pj = DATA.projects.filter(function (p) { return p.name === x.project; })[0], nid = 'n' + Date.now();
      tasks.push({ id: nid, p: pj ? pj.id : 'p1', title: x.title, status: 'todo', priority: 'Medium', label: 'Design', who: DATA.me, due: sg.day, upd: 0, comments: 0, files: 0 }); save();
      if (sg.start) ps.added.push({ id: 'pe' + Date.now(), kind: 'task', tid: nid, day: sg.day, start: sg.start, dur: (x.dur || 1) * 60 });
    }
    savePl(); renderSidebar(); if (ctx.page === 'planner') renderPlanner(); toast(acc ? 'Added to your tasks: ' + x.title : 'Request declined.');
  });

  function freeGap(from) {
    for (var i = 0; i < 7; i++) {
      var off = from + i, busy = plItems(off), cur = 540, end = 1080;
      if (off === 0) { var n = new Date(); cur = Math.max(cur, Math.ceil((n.getHours() * 60 + n.getMinutes()) / 30) * 30); }
      for (var j = 0; j < busy.length; j++) {
        if (busy[j].s - cur >= 60) return { off: off, s: cur, dur: busy[j].s - cur };
        cur = Math.max(cur, busy[j].e);
      }
      if (end - cur >= 60) return { off: off, s: cur, dur: end - cur };
    }
    return null;
  }
  function dayWord(off) { return off === 0 ? 'today' : off === 1 ? 'tomorrow' : WD[dateOf(off).getDay()]; }
  function plCard(it) {
    var col = KCOL[it.kind], time = hhmm(it.s) + ' – ' + hhmm(it.e), done = ps.done[it.id];
    if (it.kind === 'focus') {
      var pct = pl.day < 0 ? 100 : pl.day > 0 ? 0 : Math.max(0, Math.min(100, Math.round(((new Date().getHours() * 60 + new Date().getMinutes()) - it.s) / it.dur * 100)));
      return '<article class="pl-card pl-focus" style="--k:' + col + '"><div class="pl-ct"><span class="pl-sp">' + icon('sparkle', 20) + '</span><b>' + esc(it.title) + '</b><span class="pl-pct">' + pct + '%</span></div><p><span class="pl-ok">' + icon('check', 14) + '</span>Protected block · no meetings</p><time>' + time + '</time></article>';
    }
    if (it.kind === 'task') {
      var t = it.t || {}, st = t.status || 'todo', stn = { todo: 'To do', progress: 'In progress', review: 'In review', done: 'Done' }[st], bc = { todo: 'b-grey', progress: 'b-purple', review: 'b-amber', done: 'b-green' }[st];
      var due = st === 'done' ? '' : t.due === 0 ? '<span class="badge b-orange">Due today</span>' : t.due < 0 ? '<span class="badge b-red">Overdue</span>' : t.due <= 3 ? '<span class="badge b-grey">Due in ' + t.due + 'd</span>' : '';
      var pct2 = { todo: 0, progress: 50, review: 80, done: 100 }[st], isDone = st === 'done';
      return '<article class="pl-card pl-task ' + (isDone ? 'is-done' : '') + '" style="--k:' + col + '"><div class="pl-ct"><button class="pl-chk ' + (isDone ? 'on' : '') + '" type="button" data-pl="toggle" data-id="' + it.id + '" aria-label="' + (isDone ? 'Reopen' : 'Complete') + ' ' + esc(it.title) + '">' + icon('check', 14) + '</button><a class="pl-tt" href="board.html?p=' + (t.p || 'p1') + '">' + esc(it.title) + '</a><span class="badge ' + bc + '">' + stn + '</span>' + due + '</div>' +
        '<div class="pl-bar"><i style="width:' + pct2 + '%"></i></div><p>' + esc((P(t.p) || {}).name || '') + ' · <time>' + time + '</time></p></article>';
    }
    return '<article class="pl-card pl-ev" style="--k:' + col + '"><div class="pl-ct"><b>' + esc(it.title) + '</b><span class="pl-tag">' + esc(it.tag || 'Event') + '</span></div>' +
      '<div class="pl-row">' + (it.who && it.who.length ? stack(it.who, 4, 26) : '') + '<span class="pl-meta"><time>' + time + '</time>' + (it.video ? ' · Video call' : '') + (it.rep ? ' · Repeats' : '') + '</span></div></article>';
  }
  function agendaHTML2(list) {
    if (!list.length) return '<div class="pl-empty"><img class="es-img" src="images/empty/planner.webp" alt="" onerror="this.remove()"><b>Nothing planned for this day</b><p>Add a task, an event or a focus block to protect your time.</p><button class="btn btn--dark" type="button" data-act="newevent" data-kind="task">' + icon('plus', 16) + 'Add task</button></div>';
    return '<div class="pl-ag">' + list.map(function (it) { return '<div class="pl-r"><time class="pl-t">' + hhmm(it.s) + '</time><span class="pl-dot" style="background:' + KCOL[it.kind] + '"></span>' + plCard(it) + '</div>'; }).join('') + '</div>';
  }
  function timelineHTML(list) {
    var H0 = 8, H1 = 19, PX = 60, h = '';
    for (var i = H0; i < H1; i++) h += '<div class="pl-hr" style="top:' + (i - H0) * PX + 'px"><span>' + String(i).padStart(2, '0') + ':00</span></div>';
    var cols = [], out = [];
    list.forEach(function (it) {
      var c = 0; while (cols[c] && cols[c] > it.s) c++; cols[c] = it.e; it.col = c;
    });
    list.forEach(function (it) {
      var n = 1; list.forEach(function (o) { if (o !== it && o.s < it.e && o.e > it.s) n = Math.max(n, o.col + 1, it.col + 1); });
      var top = (it.s - H0 * 60) / 60 * PX, ht = Math.max(26, it.dur / 60 * PX - 3);
      out.push('<div class="pl-blk pl-b-' + it.kind + (ht < 44 ? ' pl-short' : '') + '" style="top:' + top + 'px;height:' + ht + 'px;left:calc(' + (it.col / n * 100) + '% + 2px);width:calc(' + (100 / n) + '% - 4px);--k:' + KCOL[it.kind] + '"><b>' + esc(it.title) + '</b><small>' + hhmm(it.s) + ' – ' + hhmm(it.e) + '</small></div>');
    });
    var now = '';
    if (pl.day === 0) { var nm = new Date().getHours() * 60 + new Date().getMinutes(); if (nm >= H0 * 60 && nm <= H1 * 60) now = '<div class="pl-now" style="top:' + (nm - H0 * 60) / 60 * PX + 'px"></div>'; }
    return '<div class="pl-tl" style="height:' + (H1 - H0) * PX + 'px"><div class="pl-grid">' + h + '</div><div class="pl-lane">' + out.join('') + now + '</div></div>';
  }

  /* Agenda = team schedule (workload heatmap + project bars) */
  var GCOL = 46, GN = 14, PRI_H = { High: 3, Medium: 2, Low: 1 }, SDOT = { todo: '#98a2b3', progress: '#6647f0', review: '#d98a00', done: '#078d3b' };
  function taskActive(t, off) { return working(off) && (t.due < 0 ? off === 0 : (off >= Math.max(0, t.due - 3) && off <= t.due)); }
  function working(off) { return !!sv.pr.days[(dateOf(off).getDay() + 6) % 7]; }
  function monOf(off) { return off - ((dateOf(off).getDay() + 6) % 7); }
  function offOfDate(d) { var x = new Date(d); x.setHours(0, 0, 0, 0); return Math.round((x - dateOf(0)) / 864e5); }
  function loadMap(from) {
    var cache = {}, evs = {}, si = schedInfo();
    for (var i = 0; i < GN; i++) evs[from + i] = plItems(from + i);
    DATA.members.forEach(function (m) {
      var arr = [];
      for (var i = 0; i < GN; i++) {
        var off = from + i, h = 0;
        tasks.forEach(function (t) {
          if (t.status === 'done') return;
          var sc = si[t.id];
          if (sc) { sc.forEach(function (it) { if (it.day === off && (t.who === m.id || shIds(t).indexOf(m.id) > -1)) h += it.dur / 60; }); return; }
          if (t.who === m.id && taskActive(t, off)) h += PRI_H[t.priority] || 2;
        });
        evs[off].forEach(function (it) { if (it.kind === 'event' && it.who && it.who.indexOf(m.id) > -1) h += it.dur / 60; if (it.kind === 'focus' && m.id === DATA.me) h += it.dur / 60; });
        arr.push(Math.round(h * 2) / 2);
      }
      cache[m.id] = arr;
    });
    return { by: cache, evs: evs };
  }
  function miniCal() {
    var base = dateOf(pl.day); base = new Date(base.getFullYear(), base.getMonth() + pl.calM, 1);
    var first = (base.getDay() + 6) % 7, days = new Date(base.getFullYear(), base.getMonth() + 1, 0).getDate(), h = '', off0 = offOfDate(base), weekend = 0;
    var cells = ['M', 'T', 'W', 'T', 'F', 'S', 'S'].map(function (d) { return '<span class="mc-w">' + d + '</span>'; }).join('');
    for (var i = 0; i < first; i++) cells += '<span></span>';
    for (var d = 1; d <= days; d++) {
      var off = off0 + d - 1, we = !working(off); if (we) weekend++;
      var cls = 'mc-d' + (off === 0 ? ' is-today' : '') + (off === pl.day ? ' is-sel' : '') + (we ? ' is-off' : '');
      cells += '<button type="button" class="' + cls + '" data-cal="' + off + '" aria-label="' + longDay(off) + '">' + d + '</button>';
    }
    return '<div class="mc"><div class="mc-h"><b>' + MONL[base.getMonth()] + ' ' + base.getFullYear() + '</b><span><button type="button" data-calnav="-1" aria-label="Previous month">' + icon('right', 16).replace('class="ic"', 'class="ic flip"') + '</button><button type="button" data-calnav="1" aria-label="Next month">' + icon('right', 16) + '</button></span></div><div class="mc-g">' + cells + '</div></div>' +
      '<div class="mc-off"><i></i>Non working days <b>' + weekend + '</b></div>';
  }
  function agendaGantt() {
    var from = monOf(pl.day), lm = loadMap(from), todayIdx = 0 - from, rangeEnd = from + GN - 1;
    var weTpl = '';
    for (var i = 0; i < GN; i++) if (!working(from + i)) weTpl += '<i class="gt-we" style="left:' + i * GCOL + 'px"></i>';
    var track = function (inner, cls) { return '<div class="gt-t ' + (cls || '') + '">' + weTpl + inner + '</div>'; };
    var row = function (label, inner, cls) { return '<div class="gt-r ' + (cls || '') + '"><div class="gt-l">' + label + '</div>' + track(inner) + '</div>'; };
    var head = '', mon = '';
    for (i = 0; i < GN; i++) {
      var off = from + i, d = dateOf(off), isM = i === 0 || d.getDate() === 1;
      mon += isM ? '<span style="left:' + i * GCOL + 'px">' + MONL[d.getMonth()] + '</span>' : '';
      head += '<button type="button" class="gt-dy ' + (off === 0 ? 'is-today' : '') + (!working(off) ? ' is-off' : '') + '" data-open="' + off + '" aria-label="Open ' + longDay(off) + '"><small>' + WD[d.getDay()].slice(0, 2) + '</small><b>' + d.getDate() + '</b></button>';
    }
    var h = '<div class="gt-r gt-hd"><div class="gt-l">' + '</div><div class="gt-t gt-hdt"><div class="gt-mo">' + mon + '</div><div class="gt-days">' + head + '</div></div></div>';
    /* my weekly load */
    var wk = '';
    for (var w = 0; w < GN; w += 7) {
      var tot = 0; for (var j = 0; j < 7; j++) tot += lm.by[DATA.me][w + j];
      var pct = Math.round(tot / 40 * 100);
      wk += '<div class="gt-wk ' + (pct > 100 ? 'is-over' : 'is-ok') + '" style="left:' + w * GCOL + 'px;width:' + (7 * GCOL - 6) + 'px"><span>' + pct + '%</span><span>' + tot + 'h /40h</span></div>';
    }
    h += '<div class="gt-sec">My workload</div>' + row('<span class="gt-me">' + avatar(DATA.me, 22) + 'This week</span>', wk, 'gt-wkrow');
    /* daily pills */
    var pills = function (arr, who, wid) {
      return arr.map(function (v, i) {
        var off = from + i, left = 'left:' + (i * GCOL + 2) + 'px;width:' + (GCOL - 6) + 'px';
        if (!working(off)) return '<span class="gt-p is-off" style="' + left + '"></span>';
        if (v > 8) return '<button type="button" data-open="' + off + '" data-who="' + wid + '" class="gt-p is-over" style="' + left + '" title="' + esc(who) + ': ' + v + 'h">+' + (v - 8) + 'h</button>';
        if (v === 0) return '<span class="gt-p is-0" style="' + left + '"></span>';
        return '<button type="button" data-open="' + off + '" data-who="' + wid + '" class="gt-p is-ok ' + (v >= 6 ? 'is-hi' : '') + '" style="' + left + '" title="' + esc(who) + ': ' + v + 'h"></button>';
      }).join('');
    };
    h += row('<span class="gt-me">' + avatar(DATA.me, 22) + 'Daily load</span>', pills(lm.by[DATA.me], M(DATA.me).name, DATA.me), 'gt-prow');
    /* events */
    var ev = '';
    for (i = 0; i < GN; i++) {
      var list = lm.evs[from + i].filter(function (x) { return x.kind !== 'task'; });
      if (list.length) ev += '<button type="button" class="gt-ev" data-who="' + DATA.me + '" data-open="' + (from + i) + '" style="left:' + (i * GCOL + 2) + 'px;width:' + (GCOL - 6) + 'px" title="' + esc(list.map(function (x) { return hhmm(x.s) + ' ' + x.title; }).join('\n')) + '">' + list.length + '</button>';
    }
    h += row('<span class="gt-me">' + icon('calendar', 18) + 'Events & focus</span>', ev, 'gt-prow');
    /* team */
    h += '<div class="gt-sec">Team</div>';
    DATA.members.filter(function (m) { return m.id !== DATA.me; }).forEach(function (m) {
      var tt = lm.by[m.id].reduce(function (a, b) { return a + b; }, 0);
      h += row('<span class="gt-me">' + avatar(m.id, 22) + esc(m.name.split(' ')[0]) + '<small>' + tt + 'h</small></span>', pills(lm.by[m.id], m.name, m.id), 'gt-prow');
    });
    /* projects */
    h += '<div class="gt-sec">Projects</div>';
    DATA.projects.forEach(function (p) {
      if (pl.hide[p.id]) return;
      var ts = open(tasksOf(p.id)).filter(function (t) { return t.due <= rangeEnd && t.due >= from - 6; }).sort(function (a, b) { return a.due - b.due; });
      if (!ts.length) return;
      h += '<div class="gt-r gt-ph"><div class="gt-l"><i style="background:' + p.color + '"></i><b>' + esc(p.name) + '</b></div>' + track('') + '</div>';
      ts.forEach(function (t) {
        var e = Math.max(t.due, 0), s = Math.max(e - 3 - (t.priority === 'High' ? 1 : 0), -3), si = Math.max(s - from, 0), ei = Math.min(e - from, GN - 1);
        if (ei < 0) { ei = 0; si = 0; }
        var left = si * GCOL + 2, wd = Math.max(2, ei - si + 1) * GCOL - 4, hh = (PRI_H[t.priority] || 2) * (e - s + 1);
        h += '<div class="gt-r gt-tr"><div class="gt-l"><span class="gt-st" style="--c:' + SDOT[t.status] + '"></span><span class="gt-tn">' + esc(t.title) + '</span></div>' + track('<a class="gt-bar" href="board.html?p=' + p.id + '" style="left:' + left + 'px;width:' + wd + 'px;--pc:' + p.color + '" title="' + esc(t.title) + ' · due ' + dueLabel(t) + '">' + avatar(t.who, 22) + '<span>' + esc(t.title) + '</span><em>' + hh + 'h</em></a>') + '</div>';
      });
    });
    var line = todayIdx >= 0 && todayIdx < GN ? '<div class="gt-today" style="left:calc(var(--lab) + ' + (todayIdx + 0.5) * GCOL + 'px)"></div>' : '';
    return '<div class="gt-scroll"><div class="gt-in" style="--col:' + GCOL + 'px;width:calc(var(--lab) + ' + GN * GCOL + 'px)">' + h + line + '</div></div>';
  }

  /* Timeline = one day, same look as the team schedule */
  function personItems(off, who) {
    return plItems(off).filter(function (it) {
      if (it.kind === 'task') return it.t && (it.t.who === who || shIds(it.t).indexOf(who) > -1) && !pl.hide[it.t.p];
      if (it.kind === 'focus') return who === DATA.me;
      return it.who ? it.who.indexOf(who) > -1 : who === DATA.me;
    });
  }
  function slotFor(off, dur) {
    var busy = plItems(off), cur = 540, end = 1080;
    if (off === 0) { var n = new Date(); cur = Math.max(cur, Math.ceil((n.getHours() * 60 + n.getMinutes()) / 15) * 15); }
    for (var j = 0; j < busy.length; j++) { if (busy[j].s - cur >= dur) return cur; cur = Math.max(cur, busy[j].e); }
    return end - cur >= dur ? cur : Math.max(540, end - dur);
  }
  function dayTasks(off, who) {
    var si = schedInfo();
    return tasks.filter(function (t) {
      if (t.status === 'done' || pl.hide[t.p]) return false;
      var sc = si[t.id];
      if (sc) return sc.some(function (it) { return it.day === off; }) && (t.who === who || shIds(t).indexOf(who) > -1);
      return t.who === who && taskActive(t, off);
    });
  }
  function dayView() {
    var who = pl.who, items = personItems(pl.day, who), tk = dayTasks(pl.day, who), H0 = 8, H1 = 19, PX = 56;
    var sched = {}; items.forEach(function (it) { if (it.kind === 'task') sched[it.tid] = it; });
    var plannedMin = 0; items.forEach(function (it) { plannedMin += it.dur; });
    var unsched = tk.filter(function (t) { return !sched[t.id]; });
    var loadH = Math.round((plannedMin / 60 + unsched.reduce(function (a, t) { return a + (PRI_H[t.priority] || 2); }, 0)) * 2) / 2, pct = Math.round(loadH / 8 * 100);
    var top = '<div class="dy-top"><div class="dy-nav"><button type="button" data-step="-1" aria-label="Previous day">' + icon('right', 18).replace('class="ic"', 'class="ic flip"') + '</button><button type="button" data-step="1" aria-label="Next day">' + icon('right', 18) + '</button><button type="button" class="dy-today" data-step="today">Today</button></div>' +
      '<div class="dy-who">' + avatar(who, 28) + '<b>' + esc(M(who).name) + '</b></div>' +
      '<div class="gt-wk dy-load ' + (pct > 100 ? 'is-over' : 'is-ok') + '"><span>' + pct + '%</span><span>' + loadH + 'h /8h</span></div></div>';
    var rows = '';
    tk.forEach(function (t) {
      var p = P(t.p) || {}, hh = PRI_H[t.priority] || 2, it = sched[t.id];
      rows += '<div class="dy-task" style="--pc:' + (p.color || '#6647f0') + '"><span class="gt-st" style="--c:' + SDOT[t.status] + '"></span><div class="dy-tt"><a href="board.html?p=' + t.p + '">' + esc(t.title) + '</a><small>' + esc(p.name || '') + ' · ' + dueLabel(t) + '</small></div>' + avatar(t.who, 24) + '<em>' + hh + 'h</em>' +
        (shIds(t).length ? stack(shIds(t), 3, 22) : '') + '<button class="icon-btn dy-sh" type="button" data-pl="share" data-id="' + t.id + '" aria-label="Share this task" title="Share this task">' + icon('share', 16) + '</button>' + (it ? '<span class="dy-at">' + hhmm(it.s) + ' – ' + hhmm(it.e) + '</span>' : '<button class="btn btn--line btn--sm" type="button" data-pl="sched" data-id="' + t.id + '" data-h="' + hh + '">Schedule</button>') + '</div>';
    });
    var tasksBox = '<div class="gt-sec dy-sec">Tasks for this day <small>' + tk.length + '</small></div><div class="dy-tasks">' + (rows || '<p class="dy-none">No tasks due around this day. Enjoy the room, or add one with “Add task”.</p>') + '</div>';
    var grid = '', slots = '';
    for (var i = H0; i < H1; i++) {
      grid += '<div class="dy-hr" style="top:' + (i - H0) * PX + 'px"><span>' + String(i).padStart(2, '0') + ':00</span></div>';
      slots += '<button type="button" class="dy-slot" style="top:' + (i - H0) * PX + 'px;height:' + PX + 'px" data-slot="' + hhmm(i * 60) + '" aria-label="Add something at ' + hhmm(i * 60) + '"><span>' + icon('plus', 14) + '</span></button>';
    }
    var cols = [];
    items.forEach(function (it) { var c = 0; while (cols[c] && cols[c] > it.s) c++; cols[c] = it.e; it.col = c; });
    var blocks = items.map(function (it) {
      var n = 1; items.forEach(function (o) { if (o !== it && o.s < it.e && o.e > it.s) n = Math.max(n, o.col + 1, it.col + 1); });
      var t0 = (it.s - H0 * 60) / 60 * PX, ht = Math.max(30, it.dur / 60 * PX - 4), pc = it.kind === 'event' ? '#ec4899' : it.kind === 'focus' ? '#14b8a6' : ((P((it.t || {}).p) || {}).color || '#6647f0');
      var sub = it.kind === 'focus' ? 'Protected block · no meetings' : it.kind === 'event' ? (it.video ? 'Video call' : (it.tag || 'Event')) : ((P((it.t || {}).p) || {}).name || 'Task');
      var who2 = it.kind === 'event' && it.who ? stack(it.who, 4, 20) : it.kind === 'task' && it.t ? avatar(it.t.who, 20) : it.kind === 'focus' ? icon('sparkle', 16) : '';
      var inner = '<div class="dy-bt"><b>' + esc(it.title) + '</b><span>' + hhmm(it.s) + ' – ' + hhmm(it.e) + '</span></div>' + (ht >= 52 ? '<div class="dy-bs">' + who2 + '<small>' + esc(sub) + '</small><em>' + hrs(it.dur) + '</em></div>' : '');
      var tag = it.kind === 'task' ? 'a href="board.html?p=' + ((it.t || {}).p || 'p1') + '"' : 'div';
      return '<div class="dy-bw" style="top:' + t0 + 'px;height:' + ht + 'px;left:calc(' + (it.col / n * 100) + '% + 2px);width:calc(' + (100 / n) + '% - 4px)"><' + tag + ' class="gt-bar dy-b' + (ht < 52 ? ' is-short' : '') + '" style="--pc:' + pc + '">' + inner + '</' + (it.kind === 'task' ? 'a' : 'div') + '>' +
        '<button type="button" class="dy-x" data-pl="rm" data-id="' + it.id + '" aria-label="Remove ' + esc(it.title) + ' from the schedule" title="Remove">' + icon('close', 12) + '</button></div>';
    }).join('');
    var now = '';
    if (pl.day === 0) { var nm = new Date().getHours() * 60 + new Date().getMinutes(); if (nm >= H0 * 60 && nm <= H1 * 60) now = '<div class="dy-now" style="top:' + (nm - H0 * 60) / 60 * PX + 'px"></div>'; }
    var off = !working(pl.day) ? ' is-off' : '';
    return top + tasksBox + '<div class="gt-sec dy-sec">Schedule <small>click an hour to add something</small></div><div class="dy-tl' + off + '" style="height:' + (H1 - H0) * PX + 'px"><div class="dy-grid">' + grid + '</div><div class="dy-lane">' + slots + blocks + now + '</div></div>';
  }
  function personPicker() {
    return '<div class="pn-h pl-fh"><span>Person</span></div><div class="pl-who">' + DATA.members.map(function (m) {
      return '<button type="button" class="' + (pl.who === m.id ? 'is-on' : '') + '" data-who="' + m.id + '" title="' + esc(m.name) + '">' + avatar(m.id, 30) + '</button>';
    }).join('') + '</div>';
  }

  function filtersHTML() {
    return '<div class="pn-h pl-fh"><span>Projects</span></div>' + DATA.projects.map(function (p) {
      return '<label class="pl-fl"><input type="checkbox" data-hide="' + p.id + '" ' + (pl.hide[p.id] ? '' : 'checked') + '><i style="background:' + p.color + '"></i>' + esc(p.name) + '</label>';
    }).join('');
  }

  function renderPlanner() {
    pageEl.className = 'page page--plan';
    var seg = '<div class="seg" role="group" aria-label="View"><button type="button" data-view="agenda" class="' + (pl.view === 'agenda' ? 'is-active' : '') + '">' + icon('list', 16) + 'Agenda</button><button type="button" data-view="week" class="' + (pl.view === 'week' ? 'is-active' : '') + '">' + icon('grid', 16) + 'Week</button><button type="button" data-view="timeline" class="' + (pl.view === 'timeline' ? 'is-active' : '') + '">' + icon('clock', 16) + 'Timeline</button><button type="button" data-view="requests" class="' + (pl.view === 'requests' ? 'is-active' : '') + '">' + icon('inbox', 16) + 'Requests' + (DATA.shared.filter(function (x) { return !ps.shared[x.id]; }).length ? '<span class="pl-bdg">' + DATA.shared.filter(function (x) { return !ps.shared[x.id]; }).length + '</span>' : '') + '</button><button type="button" data-view="insights" class="' + (pl.view === 'insights' ? 'is-active' : '') + '">' + icon('reports', 16) + 'Insights</button></div>',
      tools = '<div class="pl-tools">' + seg + '<button class="btn btn--line" type="button" data-pl="share">Share tasks</button><button class="btn btn--dark" type="button" data-act="newevent" data-kind="event">' + icon('plus', 18) + 'Add event</button></div>';
    if (pl.view === 'week') {
      pageEl.innerHTML = '<div class="pl-head"><div><span class="pl-eye">Planner</span><h1>Week plan</h1><p>Plan the week, balance the workload, and share tasks with teammates.</p></div><div class="pl-tools"><button class="btn btn--line" type="button" data-pl="share">Share tasks</button><button class="btn btn--dark" type="button" data-act="newevent" data-kind="event">' + icon('plus', 18) + 'Add event</button></div></div><div class="pl-views">' + seg + '</div><section class="pl-gt wk-card" aria-label="Week plan">' + weekView() + '</section>';
      return;
    }
    if (pl.view === 'requests') {
      var projs = DATA.projects.filter(function (p) { return DATA.shared.some(function (x) { return x.project === p.name; }); });
      pageEl.innerHTML = '<div class="pl-head"><div><span class="pl-eye">Shared with me</span><h1>Task requests</h1><p>People shared tasks with you. Accept them to add them to your plan.</p></div><div class="pl-tools"><button class="btn btn--line" type="button" data-pl="share">Share tasks</button><select class="rq-sel" id="rqp" aria-label="Filter requests"><option value="all">All requests</option>' + projs.map(function (p) { return '<option value="' + esc(p.name) + '"' + (pl.rqp === p.name ? ' selected' : '') + '>' + esc(p.name) + '</option>'; }).join('') + '</select>' + '</div></div><div class="pl-views">' + seg + '</div>' + requestsView();
      return;
    }
    if (pl.view === 'insights') {
      pageEl.innerHTML = '<div class="pl-head"><div><span class="pl-eye">Productivity</span><h1>Team workload</h1><p>See who is overloaded, what slipped, and where to rebalance.</p></div><div class="pl-tools"><select class="rq-sel" id="insw" aria-label="Period"><option value="-7"' + (pl.insW === -7 ? ' selected' : '') + '>Last week</option><option value="0"' + (pl.insW === 0 ? ' selected' : '') + '>This week</option><option value="7"' + (pl.insW === 7 ? ' selected' : '') + '>Next week</option></select><button class="btn btn--line" type="button" data-pl="export">Export</button></div></div><div class="pl-views">' + seg + '</div>' + insightsView();
      return;
    }
    if (pl.view === 'agenda') {
      var from = monOf(pl.day);
      pageEl.innerHTML = '<div class="pl-head"><div><h1>Team schedule</h1><p>' + longDay(from).split(', ')[1] + ' – ' + longDay(from + GN - 1).split(', ')[1] + ' · who is busy, who has room</p></div>' + tools + '</div>' +
        '<div class="pl-split"><aside class="pl-side" aria-label="Calendar and filters">' + miniCal() + filtersHTML() + '</aside><section class="pl-gt" aria-label="Team schedule">' + agendaGantt() + '</section></div>' + tipHTML();
      var sc = $('.gt-scroll', pageEl); if (sc && from <= 0 && 0 < from + GN) sc.scrollLeft = 0;
      return;
    }
    var items = personItems(pl.day, pl.who), tk = dayTasks(pl.day, pl.who), mins = items.reduce(function (a, x) { return a + x.dur; }, 0);
    pageEl.innerHTML = '<div class="pl-head"><div><h1>' + esc(longDay(pl.day)) + '</h1><p>' + esc(M(pl.who).name) + ' · ' + tk.length + ' task' + (tk.length === 1 ? '' : 's') + ' · ' + items.filter(function (x) { return x.kind === 'event'; }).length + ' event(s) · ' + hrs(mins) + ' scheduled</p></div>' + tools + '</div>' +
      '<div class="pl-split"><aside class="pl-side" aria-label="Calendar and filters">' + miniCal() + personPicker() + filtersHTML() + '</aside><section class="pl-gt pl-day" aria-label="Plan for ' + esc(longDay(pl.day)) + '">' + dayView() + '</section></div>' + tipHTML();
  }

  /* ---- Requests (tasks shared with me) ---- */
  function rqOverlap(x) {
    var sg = (ps.sugg && ps.sugg[x.id]) || { day: x.day, start: x.start };
    if (sg.day == null || !sg.start) return null;
    var a = tmin(sg.start), b = a + (x.dur || 1) * 60, hit = null;
    plItems(sg.day).forEach(function (it) { if (!hit && it.kind === 'event' && it.s < b && it.e > a) hit = it; });
    return hit ? { it: hit, day: sg.day } : null;
  }
  function ago(m) { return m < 60 ? m + ' min ago' : Math.round(m / 60) + ' h ago'; }
  function requestsView() {
    var all = DATA.shared, cnt = { pending: 0, accepted: 0, declined: 0 };
    all.forEach(function (x) { cnt[ps.shared[x.id] || 'pending']++; });
    var tabs = ['pending', 'accepted', 'declined', 'sent'].map(function (k) {
      return '<button type="button" role="tab" aria-selected="' + (pl.rq === k) + '" class="rq-tab ' + (pl.rq === k ? 'is-on' : '') + '" data-rqtab="' + k + '">' + k.charAt(0).toUpperCase() + k.slice(1) + (k === 'sent' ? (ps.out.length ? ' (' + ps.out.length + ')' : '') : (k === 'pending' || cnt[k] ? ' (' + cnt[k] + ')' : '')) + '</button>';
    }).join('');
    if (pl.rq === 'sent') {
      var sc = ps.out.slice().reverse().map(function (o) {
        var t = taskById(o.tid) || { title: 'Task', p: 'p1' }, nm = o.to.map(function (i) { return M(i).name.split(' ')[0]; }), PL = { edit: 'Can edit', comment: 'Can comment', view: 'View only' };
        var stl = o.status === 'accepted' ? 'Accepted' : o.status === 'cancelled' ? 'Cancelled' : 'Waiting';
        return '<article class="rq-card"><header>' + stack(o.to, 3, 40) + '<div><b>You shared with ' + esc(nm[0]) + (nm.length > 1 ? ' +' + (nm.length - 1) : '') + '</b><small>' + PL[o.perm] + ' · ' + ago(Math.max(1, Math.round((Date.now() - o.at) / 60000))) + '</small></div><span class="rq-tag">' + stl + '</span></header>' +
          '<div class="rq-task"><span class="rq-box" aria-hidden="true"></span><div><b>' + esc(t.title) + '</b><small>' + esc((P(t.p) || {}).name || '') + ' · Suggested ' + esc(longDay(o.day).replace(',', '')) + '</small>' + (o.msg ? '<q>' + esc(o.msg) + '</q>' : '') + '</div><span class="rq-st">' + stl + '</span></div>' +
          (o.status === 'waiting' ? '<div class="rq-foot"><span class="rq-demo">Demo: no server yet, so you can simulate their answer.</span><div class="rq-act"><button class="btn btn--line" type="button" data-pl="outcancel" data-id="' + o.id + '">Cancel request</button><button class="btn btn--dark" type="button" data-pl="outaccept" data-id="' + o.id + '">They accept</button></div></div>' : '') + '</article>';
      }).join('');
      return '<div class="rq"><div class="rq-top"><div class="rq-tabs" role="tablist">' + tabs + '</div></div>' + (sc || '<div class="rq-empty">You have not shared any task yet. Use “Share tasks” to ask a teammate.</div>') + '</div>';
    }
    var list = all.filter(function (x) { return (ps.shared[x.id] || 'pending') === pl.rq && (pl.rqp === 'all' || x.project === pl.rqp); });
    var cards = list.map(function (x) {
      var m = M(x.who), sg = (ps.sugg && ps.sugg[x.id]) || { day: x.day, start: x.start }, ov = pl.rq === 'pending' ? rqOverlap(x) : null, st = ps.shared[x.id];
      var when = sg.day == null ? '' : ' · Suggested ' + longDay(sg.day).replace(',', '') + (sg.start ? ' at ' + sg.start : '');
      var foot = pl.rq === 'pending' ? '<div class="rq-act"><button class="btn btn--line" type="button" data-sh="decline" data-id="' + x.id + '">Decline</button><button class="btn btn--dark" type="button" data-sh="accept" data-id="' + x.id + '">Accept task</button></div>'
        : '<div class="rq-act"><span class="rq-state is-' + st + '">' + (st === 'accepted' ? icon('check', 14) + 'Added to your plan' : 'Declined') + '</span><button class="btn btn--line" type="button" data-pl="rqundo" data-id="' + x.id + '">Undo</button></div>';
      return '<article class="rq-card"><header>' + avatar(x.who, 44) + '<div><b>' + esc(m.name) + '</b><small>' + esc(m.role) + ' · ' + ago(x.ago || 5) + '</small></div><span class="rq-tag">Task shared</span></header>' +
        '<div class="rq-task"><span class="rq-box" aria-hidden="true"></span><div><b>' + esc(x.title) + '</b><small>' + esc(x.project) + esc(when) + '</small>' + (x.note ? '<q>' + esc(x.note) + '</q>' : '') + '</div><span class="rq-st">To do</span></div>' +
        '<div class="rq-foot">' + (ov ? '<p class="rq-warn">' + icon('warning', 16) + esc(longDay(ov.day).replace(',', '')) + ' overlaps with “' + esc(ov.it.title) + '” (' + hrs(ov.it.dur) + ')</p>' : '<span></span>') + foot + '</div></article>';
    }).join('');
    var empty = '<div class="rq-empty">' + (pl.rq === 'pending' ? 'You are all caught up. New shared tasks will show up here.' : 'Nothing here yet.') + '</div>';
    var clash = all.filter(function (x) { return !ps.shared[x.id] && rqOverlap(x); }).length;
    var ai = pl.rq === 'pending' && clash ? '<div class="rq-ai">' + icon('sparkle', 20) + '<b>ProTask AI can balance your week</b><button type="button" class="pl-link" data-pl="rebalance">Suggest a better time ' + icon('right', 14) + '</button></div>' : '';
    return '<div class="rq">' + '<div class="rq-top"><div class="rq-tabs" role="tablist">' + tabs + '</div></div>' + (cards || empty) + ai + '</div>';
  }

  /* ---- Insights (team workload) ---- */
  function weekHours(from) {
    var lm = loadMap(from), out = {};
    DATA.members.forEach(function (m) { out[m.id] = lm.by[m.id].slice(0, 7).reduce(function (a, b) { return a + b; }, 0); });
    return out;
  }
  function insightsView() {
    var from = monOf(0) + pl.insW, wh = weekHours(from), lab = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
    var openT = tasks.filter(function (t) { return t.status !== 'done'; }), over = openT.filter(function (t) { return t.due < 0; });
    var ontrack = openT.length ? Math.round((openT.length - over.length) / openT.length * 100) : 100;
    var ins = DATA.insights, k = (pl.insW / 7 % 3 + 3) % 3, sh = function (a) { return a.map(function (_, i) { return a[(i + k) % 7]; }); };
    var comp = sh(ins.completed), plan = sh(ins.planned), total = comp.reduce(function (a, b) { return a + b; }, 0), delta = Math.round((total - ins.prev) / ins.prev * 100);
    var focus = plStats(from, 7).focus / 60;
    var kpi = function (l, v, extra) { return '<div class="in-k"><small>' + l + '</small><div><b>' + v + '</b>' + (extra || '') + '</div></div>'; };
    var ring = '<svg class="in-ring" viewBox="0 0 44 44" aria-hidden="true"><circle cx="22" cy="22" r="18" fill="none" stroke="#ece9fb" stroke-width="5"/><circle cx="22" cy="22" r="18" fill="none" stroke="#6647f0" stroke-width="5" stroke-linecap="round" stroke-dasharray="' + (ontrack * 1.131) + ' 113.1" transform="rotate(-90 22 22)"/></svg>';
    var kpis = '<div class="in-kpis">' + kpi('Tasks completed', total, '<span class="in-d ' + (delta >= 0 ? 'up' : 'dn') + '">' + (delta >= 0 ? '+' : '') + delta + '%</span><span class="in-ic ok">' + icon('check', 16) + '</span>') +
      kpi('Focus hours', (Math.round(focus * 2) / 2) + '<i>h</i>', '<span class="in-ic">' + icon('clock', 22) + '</span>') +
      kpi('Overdue', over.length, '<span class="in-ic warn">' + icon('warning', 22) + '</span>') +
      kpi('On track', ontrack + '<i>%</i>', ring) + '</div>';
    /* chart */
    var W = 640, H = 230, L = 34, R = 10, T = 12, B = 30, mx = 10, X = function (i) { return L + i * (W - L - R) / 6; }, Y = function (v) { return T + (H - T - B) * (1 - v / mx); };
    var path = function (a) { var p = 'M' + X(0) + ',' + Y(a[0]); for (var i = 1; i < a.length; i++) { var cx = (X(i - 1) + X(i)) / 2; p += ' C' + cx + ',' + Y(a[i - 1]) + ' ' + cx + ',' + Y(a[i]) + ' ' + X(i) + ',' + Y(a[i]); } return p; };
    var grid = [0, 5, 10].map(function (v) { return '<line x1="' + L + '" x2="' + (W - R) + '" y1="' + Y(v) + '" y2="' + Y(v) + '" stroke="#eceef4"/><text x="' + (L - 8) + '" y="' + (Y(v) + 4) + '" text-anchor="end">' + v + '</text>'; }).join('');
    var xl = lab.map(function (l, i) { return '<text x="' + X(i) + '" y="' + (H - 8) + '" text-anchor="middle">' + l + '</text>'; }).join('');
    var hit = lab.map(function (l, i) { var dd = dateOf(from + i); return '<g class="in-hit" tabindex="0" aria-label="' + l + ' ' + dd.getDate() + ': ' + comp[i] + ' tasks completed"><rect x="' + (X(i) - 40) + '" y="' + T + '" width="80" height="' + (H - T - B) + '" fill="transparent"/><line class="in-cur" x1="' + X(i) + '" x2="' + X(i) + '" y1="' + T + '" y2="' + (H - B) + '"/><circle class="in-dot" cx="' + X(i) + '" cy="' + Y(comp[i]) + '" r="5"/><g class="in-tt" transform="translate(' + Math.min(Math.max(X(i) - 52, L), W - 120) + ',' + Math.max(Y(comp[i]) - 46, 0) + ')"><rect width="104" height="30" rx="8"/><text x="52" y="20" text-anchor="middle">' + l + ' ' + dd.getDate() + ': ' + comp[i] + ' tasks</text></g></g>'; }).join('');
    var chart = '<section class="in-card in-chart"><div class="in-h"><h2>Tasks completed per day</h2><span class="in-lg"><i class="c"></i>Completed<i class="p"></i>Planned</span></div><svg viewBox="0 0 ' + W + ' ' + H + '" role="img" aria-label="Tasks completed per day"><defs><linearGradient id="inG" x1="0" x2="0" y1="0" y2="1"><stop offset="0" stop-color="#6647f0" stop-opacity=".22"/><stop offset="1" stop-color="#6647f0" stop-opacity="0"/></linearGradient></defs><g class="in-grid">' + grid + xl + '</g><path d="' + path(plan) + '" fill="none" stroke="#d9d3fb" stroke-width="2.5" stroke-dasharray="4 5"/><path d="' + path(comp) + ' L' + X(6) + ',' + Y(0) + ' L' + X(0) + ',' + Y(0) + 'Z" fill="url(#inG)"/><path d="' + path(comp) + '" fill="none" stroke="#6647f0" stroke-width="3" stroke-linecap="round"/>' + hit + '</svg></section>';
    /* workload */
    var rows = DATA.members.slice().sort(function (a, b) { return wh[b.id] - wh[a.id]; }).slice(0, 6).map(function (m) {
      var h = Math.round(wh[m.id] * 2) / 2, pct = Math.min(100, h / 40 * 100), ov = h > 40;
      return '<div class="in-w ' + (ov ? 'is-over' : '') + '"><div>' + avatar(m.id, 36) + '</div><div class="in-wb"><div class="in-wt"><b>' + esc(m.name.split(' ')[0]) + '</b><span>' + h + 'h' + (ov ? ' <em>Overloaded</em>' : ' / 40h') + '</span></div><div class="in-bar"><i style="width:' + pct + '%"></i></div></div></div>';
    }).join('');
    var work = '<section class="in-card"><div class="in-h"><h2>Workload by member</h2></div><div class="in-ws">' + rows + '</div></section>';
    /* slipped */
    var slipped = over.concat(openT.filter(function (t) { return t.due >= 0 && t.upd >= 3; })).slice(0, 4);
    var slip = '<section class="in-card"><div class="in-h"><h2>What slipped</h2></div>' + (slipped.length ? slipped.map(function (t) { return '<a class="in-s" href="board.html?p=' + t.p + '"><span class="in-ar">' + icon('arrow-right', 16) + '</span><b>' + esc(t.title) + '</b><small>' + (t.due < 0 ? Math.abs(t.due) + ' day' + (Math.abs(t.due) > 1 ? 's' : '') + ' late' : 'No update for ' + t.upd + ' days') + '</small></a>'; }).join('') : '<p class="in-none">Nothing slipped. Nice work.</p>') + '</section>';
    /* AI suggestions */
    var sorted = DATA.members.slice().sort(function (a, b) { return wh[b.id] - wh[a.id]; }), busy = sorted[0], free = sorted[sorted.length - 1], sug = [];
    var mv = openT.filter(function (t) { return t.who === busy.id; })[0];
    if (mv && busy.id !== free.id) sug.push({ id: 'mv', text: 'Move ‘' + mv.title + '’ to ' + M(free.id).name.split(' ')[0] + ', who has capacity', tid: mv.id, to: free.id });
    var gap = freeGap(Math.max(0, from)); if (gap) sug.push({ id: 'fc', text: 'Schedule focus time ' + (gap.off === 0 ? 'today' : 'on ' + dayWord(gap.off)) + (gap.s < 720 ? ' morning' : ' afternoon'), off: gap.off, s: gap.s });
    var big = openT.slice().sort(function (a, b) { return (PRI_H[b.priority] || 2) - (PRI_H[a.priority] || 2); })[0];
    if (big) sug.push({ id: 'sp', text: 'Split ‘' + big.title + '’ into smaller tasks', tid: big.id });
    sug = sug.filter(function (u) { return !ps.applied || ps.applied.indexOf(u.id + (u.tid || u.off || '')) < 0; });
    var ai = '<section class="in-card in-ai"><div class="in-h"><h2>' + icon('sparkle', 20) + 'ProTask AI suggests</h2></div><ul>' + (sug.length ? sug.map(function (u) { return '<li><span>' + esc(u.text) + '</span><button type="button" class="pl-link" data-ap="' + u.id + '" data-tid="' + (u.tid || '') + '" data-to="' + (u.to || '') + '" data-off="' + (u.off == null ? '' : u.off) + '" data-s="' + (u.s || '') + '">Apply</button></li>'; }).join('') : '<li><span>All suggestions applied. Your week looks balanced.</span></li>') + '</ul></section>';
    return '<div class="in">' + kpis + '<div class="in-row">' + chart + work + '</div><div class="in-row in-row2">' + slip + ai + '</div></div>';
  }


  function applySuggestion(b) {
    var id = b.getAttribute('data-ap'), tid = b.getAttribute('data-tid'), t = tid && taskById(tid), key = id + (tid || b.getAttribute('data-off') || '');
    if (id === 'mv' && t) { t.who = b.getAttribute('data-to'); save(); toast('Moved to ' + M(t.who).name.split(' ')[0] + '.'); }
    else if (id === 'fc') { ps.added.push({ id: 'pf' + Date.now(), kind: 'focus', title: 'Focus time', day: +b.getAttribute('data-off'), start: hhmm(+b.getAttribute('data-s')), dur: 120 }); toast('Focus time added to your planner.'); }
    else if (id === 'sp' && t) { var n2 = { id: 'n' + Date.now(), p: t.p, title: t.title + ' (part 2)', status: 'todo', priority: 'Low', label: t.label, who: t.who, due: t.due + 2, upd: 0, comments: 0, files: 0 }; t.title += ' (part 1)'; tasks.push(n2); save(); toast('Split into two tasks.'); }
    ps.applied = ps.applied || []; ps.applied.push(key); savePl(); renderPlanner();
  }
  document.addEventListener('change', function (e) {
    if (ctx.page !== 'planner') return;
    if (e.target.id === 'rqp') { pl.rqp = e.target.value; renderPlanner(); }
    if (e.target.id === 'insw') { pl.insW = +e.target.value; renderPlanner(); }
    if (e.target.id === 'wkm') { pl.wkWho = e.target.value; renderPlanner(); }
    if (e.target.id === 'wkp') { pl.wkP = e.target.value; renderPlanner(); }
  });

  /* ---- Week planner: unscheduled column + 7 days, drag & drop ---- */
  var STL = { todo: 'To do', progress: 'In progress', review: 'In review' };
  function wkItems(off) {
    var list = pl.wkWho === 'all' ? plItems(off) : personItems(off, pl.wkWho);
    return list.filter(function (it) { if (pl.wkP === 'all') return true; return (it.kind === 'task' ? (it.t || {}).p : it.project) === pl.wkP; });
  }
  function wkUnsched(from) {
    var si = schedInfo();
    return open(tasks).filter(function (t) {
      if (si[t.id] || (pl.wkWho !== 'all' && t.who !== pl.wkWho) || (pl.wkP !== 'all' && t.p !== pl.wkP)) return false;
      for (var i = 0; i < 7; i++) if (taskActive(t, from + i)) return true;
      return false;
    }).sort(function (a, b) { return a.due - b.due; });
  }
  function weekView() {
    var from = monOf(pl.day), H0 = 8, H1 = 19, PX = 64, un = wkUnsched(from), cols = '', head = '', due = '', hours = '', i, d;
    for (i = H0; i < H1; i++) hours += '<span style="top:' + (i - H0) * PX + 'px">' + String(i).padStart(2, '0') + ':00</span>';
    for (d = 0; d < 7; d++) {
      var off = from + d, dt = dateOf(off), isT = off === 0, items = wkItems(off), cells = '', blocks = '', cl = [];
      head += '<button type="button" class="wk-dh' + (isT ? ' is-today' : '') + (!working(off) ? ' is-off' : '') + '" data-open="' + off + '"' + (pl.wkWho !== 'all' ? ' data-who="' + pl.wkWho + '"' : '') + '>' + WD[dt.getDay()].slice(0, 3) + ' ' + dt.getDate() + '</button>';
      var dueT = open(tasks).filter(function (t) { return t.due === off && (pl.wkWho === 'all' || t.who === pl.wkWho) && (pl.wkP === 'all' || t.p === pl.wkP); });
      due += '<div class="wk-dc' + (isT ? ' is-today' : '') + '">' + dueT.slice(0, 3).map(function (t) { return '<a class="wk-due" style="--pc:' + ((P(t.p) || {}).color || '#6647f0') + '" href="board.html?p=' + t.p + '" title="Due: ' + esc(t.title) + '">' + esc(t.title) + '</a>'; }).join('') + (dueT.length > 3 ? '<small>+' + (dueT.length - 3) + ' more</small>' : '') + '</div>';
      for (i = H0; i < H1; i++) cells += '<button type="button" class="wk-cell" data-cell="' + off + '|' + i + '" aria-label="Add at ' + WD[dt.getDay()] + ' ' + dt.getDate() + ', ' + String(i).padStart(2, '0') + ':00"></button>';
      items.forEach(function (it) { var c = 0; while (cl[c] && cl[c] > it.s) c++; cl[c] = it.e; it.col = c; });
      items.forEach(function (it) {
        var n = 1; items.forEach(function (o) { if (o !== it && o.s < it.e && o.e > it.s) n = Math.max(n, o.col + 1, it.col + 1); });
        var t0 = (it.s - H0 * 60) / 60 * PX, ht = Math.max(34, it.dur / 60 * PX - 4); if (it.s < H0 * 60 || it.s >= H1 * 60) return;
        var pc = it.kind === 'event' ? '#ec4899' : it.kind === 'focus' ? '#14b8a6' : ((P((it.t || {}).p) || {}).color || '#6647f0'), tk = it.t, ppl = it.kind === 'event' && it.who ? it.who : tk ? [tk.who].concat(shIds(tk)) : [];
        var chip = it.kind === 'task' && tk ? '<em class="wk-chip">' + (STL[tk.status] || 'Task') + '</em>' : it.kind === 'event' ? '<em class="wk-chip is-ev">' + esc(it.tag || 'Event') + '</em>' : '<em class="wk-chip is-fo">Focus</em>';
        var inner = '<time>' + hhmm(it.s) + (ht > 40 ? ' – ' + hhmm(it.e) : '') + '</time><b>' + esc(it.title) + '</b>' + (ht >= 70 ? '<span class="wk-ft">' + (ppl.length ? stack(ppl, 2, 20) : '') + chip + '</span>' : '');
        var tag = it.kind === 'task' ? 'a href="board.html?p=' + ((tk || {}).p || 'p1') + '"' : 'div';
        blocks += '<div class="wk-bw" style="top:' + t0 + 'px;height:' + ht + 'px;left:calc(' + (it.col / n * 100) + '% + 2px);width:calc(' + (100 / n) + '% - 4px)"' + (it.rep ? '' : ' draggable="true" data-drag="m:' + it.id + '"') + '><' + tag + ' class="gt-bar wk-b' + (ht < 44 ? ' is-short' : '') + '" style="--pc:' + pc + '" draggable="false">' + inner + '</' + (it.kind === 'task' ? 'a' : 'div') + '><button type="button" class="dy-x" data-pl="rm" data-id="' + it.id + '" aria-label="Remove ' + esc(it.title) + '" title="Remove">' + icon('close', 12) + '</button></div>';
      });
      var nm = new Date().getHours() * 60 + new Date().getMinutes();
      cols += '<div class="wk-col' + (isT ? ' is-today' : '') + (!working(off) ? ' is-off' : '') + '" style="height:' + (H1 - H0) * PX + 'px">' + cells + blocks + (isT && nm >= H0 * 60 && nm < H1 * 60 ? '<div class="dy-now" style="top:' + (nm - H0 * 60) / 60 * PX + 'px"></div>' : '') + '</div>';
    }
    var cards = un.map(function (t) {
      var p = P(t.p) || {};
      return '<button type="button" class="wk-un-t' + (pl.sel === t.id ? ' is-sel' : '') + '" draggable="true" data-drag="u:' + t.id + '" data-unt="' + t.id + '" style="--pc:' + (p.color || '#6647f0') + '"><span class="wk-gr">' + icon('drag', 14) + '</span><span class="wk-ut"><b>' + esc(t.title) + '</b><small>' + esc(p.name || '') + ' · ' + (PRI_H[t.priority] || 2) + 'h · ' + dueLabel(t) + '</small></span>' + avatar(t.who, 22) + '</button>';
    }).join('');
    var mems = '<option value="all">All members</option>' + DATA.members.map(function (m) { return '<option value="' + m.id + '"' + (pl.wkWho === m.id ? ' selected' : '') + '>' + esc(m.name) + '</option>'; }).join('');
    var prj = '<option value="all">All projects</option>' + DATA.projects.map(function (p) { return '<option value="' + p.id + '"' + (pl.wkP === p.id ? ' selected' : '') + '>' + esc(p.name) + '</option>'; }).join('');
    var bar = '<div class="wk-bar"><div class="dy-nav"><button type="button" data-wk="-7" aria-label="Previous week">' + icon('right', 18).replace('class="ic"', 'class="ic flip"') + '</button><button type="button" data-wk="7" aria-label="Next week">' + icon('right', 18) + '</button></div><b class="wk-rng">' + dateOf(from).getDate() + ' – ' + dateOf(from + 6).getDate() + ' ' + MONL[dateOf(from + 6).getMonth()] + ' ' + dateOf(from + 6).getFullYear() + '</b><button type="button" class="dy-today" data-wk="today">Today</button><span class="wk-sp"></span>' +
      '<select class="rq-sel wk-sel" id="wkm" aria-label="Members">' + mems.replace('value="all"' + (pl.wkWho === 'all' ? '' : ''), 'value="all"') + '</select><select class="rq-sel wk-sel" id="wkp" aria-label="Projects">' + prj.replace('value="' + pl.wkP + '"', 'value="' + pl.wkP + '" selected') + '</select></div>';
    return bar + '<div class="wk-hint">' + (pl.sel ? icon('info', 16) + 'Now tap a time slot to plan “' + esc((taskById(pl.sel) || {}).title || '') + '”. <button type="button" class="pl-link" data-unt="' + pl.sel + '">Cancel</button>' : 'Drag a task from “Unscheduled” onto a time slot, or tap a task then a slot. Drag blocks to move them.') + '</div>' +
      '<div class="wk-scroll"><div class="wk"><div class="wk-head"><div class="wk-corner">Unscheduled <small>' + un.length + '</small></div><div class="wk-gut"></div>' + head + '</div>' +
      '<div class="wk-head wk-duerow"><div class="wk-corner wk-dl">Due</div><div class="wk-gut"></div>' + due + '</div>' +
      '<div class="wk-body"><div class="wk-un">' + (cards || '<p class="wk-none">Everything is planned for this week.</p>') + '</div><div class="wk-hrs" style="height:' + (H1 - H0) * PX + 'px">' + hours + '</div>' + cols + '</div></div></div>';
  }
  function wkPlace(src, off, min) {
    var kind = src.charAt(0), id = src.slice(2), msg;
    if (kind === 'u') {
      var t = taskById(id); if (!t) return;
      ps.added.push({ id: 'pe' + Date.now(), kind: 'task', tid: t.id, day: off, start: hhmm(min), dur: Math.min(180, (PRI_H[t.priority] || 2) * 60) });
      msg = '“' + t.title + '” planned for ' + longDay(off).split(',')[0] + ' at ' + hhmm(min) + '.'; pl.sel = null;
    } else {
      var it = plAll().filter(function (x) { return x.id === id; })[0]; if (!it) return;
      var own = ps.added.filter(function (x) { return x.id === id; })[0];
      if (own) { own.day = off; own.start = hhmm(min); } else ps.moved[id] = { day: off, start: hhmm(min) };
      msg = 'Moved to ' + longDay(off).split(',')[0] + ' at ' + hhmm(min) + '.';
    }
    savePl();
    var clash = plItems(off).filter(function (x) { return x.s < min + 60 && x.e > min && x.id !== id && !(kind === 'u' && x.kind === 'task' && x.tid === id); })[0];
    renderSidebar(); renderPlanner(); toast(msg + (clash ? ' Overlaps with “' + clash.title + '”.' : ''));
  }

  /* ---- Share a task ---- */
  function shareModal(pre) {
    pre = pre || {};
    var mine = open(tasks).filter(function (t) { return t.who === DATA.me; });
    if (!mine.length) { toast('You have no open task to share.'); return; }
    var cur = (pre.tid && taskById(pre.tid)) || mine[0], people = {}, perm = 'edit';
    var opts = mine.map(function (t) { return '<option value="' + t.id + '">' + esc(t.title) + '</option>'; }).join('');
    var m = modalShell('m-sh', 'Share a task', 'The person you share with can accept or decline',
      '<button class="icon-btn fu-x" type="button" data-act="close" aria-label="Close">' + icon('close') + '</button>' +
      '<form novalidate><div class="fld"><label for="sh-t">Task</label><label class="sh-task" for="sh-t"><span class="sh-ti">' + icon('project', 20) + '</span><span class="sh-tt"><b id="sh-tb"></b><small id="sh-ts"></small></span><span class="rq-st" id="sh-tc"></span><select id="sh-t">' + opts + '</select></label></div>' +
      '<div class="fld"><label for="sh-find">Share with</label><div class="ev-in">' + icon('search', 18) + '<input id="sh-find" placeholder="Search teammates" autocomplete="off"></div><div class="sh-ppl" id="sh-ppl"></div><span class="msg-e" id="sh-pe" role="alert"></span></div>' +
      '<fieldset class="sh-perm"><legend>What can they do?</legend>' +
      [['edit', 'Can edit', 'They can change the task and its subtasks'], ['comment', 'Can comment', 'They can comment and upload files'], ['view', 'View only', 'They can see the task without changing it']].map(function (r) { return '<label class="sh-r"><input type="radio" name="sh-perm" value="' + r[0] + '"' + (r[0] === 'edit' ? ' checked' : '') + '><i></i><b>' + r[1] + '</b><span>' + r[2] + '</span></label>'; }).join('') + '</fieldset>' +
      '<div class="sh-date"><label for="sh-d">Suggest a date</label><div class="ev-in">' + icon('calendar', 18) + '<input id="sh-d" type="date"></div><label class="sh-sw"><span id="sh-swt">Suggest a date instead of assigning</span><span class="sw"><input type="checkbox" id="sh-sw" checked><i></i><span class="sr">Suggest a date instead of assigning</span></span></label></div>' +
      '<p class="ev-note" id="sh-note"></p>' +
      '<div class="fld"><label for="sh-m">Message</label><textarea id="sh-m" rows="2" maxlength="300" placeholder="Add a note (optional)"></textarea></div>' +
      '<div class="foot ev-foot"><button type="button" class="btn btn--line" data-act="close">Cancel</button><button type="submit" class="btn btn--dark">Send request</button></div></form>');
    m.classList.add('modal--lg', 'modal--ev');
    var sel = $('#sh-t', m), dEl = $('#sh-d', m), sw = $('#sh-sw', m), box = $('#sh-ppl', m), find = $('#sh-find', m), note = $('#sh-note', m), msgEl = $('#sh-m', m);
    function drawTask() {
      cur = taskById(sel.value) || cur; $('#sh-tb', m).textContent = cur.title;
      Object.keys(people).forEach(function (id) { if (!peopleOf(cur.p).some(function (x) { return x.id === id; })) delete people[id]; });
      $('#sh-ts', m).textContent = ((P(cur.p) || {}).name || '') + ' • Due ' + longDay(Math.max(0, cur.due)).replace(',', '');
      $('#sh-tc', m).textContent = STL[cur.status] || 'To do'; dEl.value = isoOf(Math.max(0, cur.due));
    }
    function drawPeople() {
      var v = find.value.trim().toLowerCase(), ids = Object.keys(people);
      box.innerHTML = peopleOf((taskById(sel.value) || cur).p).filter(function (x) { return x.id !== DATA.me && (!v || x.name.toLowerCase().indexOf(v) > -1 || people[x.id]); }).map(function (x) {
        return '<button type="button" class="sh-p' + (people[x.id] ? ' is-on' : '') + '" data-p="' + x.id + '" aria-pressed="' + !!people[x.id] + '">' + avatar(x.id, 24) + esc(x.name.split(' ')[0] + (x.name.split(' ')[1] ? ' ' + x.name.split(' ')[1].charAt(0) + '.' : '')) + '</button>';
      }).join('') + (ids.length ? '<button type="button" class="sh-p sh-clr" data-clear="1" aria-label="Clear selection">' + icon('close', 14) + '</button>' : '');
      msgEl.placeholder = 'Add a note' + (ids.length ? ' for ' + M(ids[0]).name.split(' ')[0] : '') + ' (optional)';
      if (ids.length) $('#sh-pe', m).textContent = '';
    }
    function drawMode() {
      var on = sw.checked; dEl.disabled = !on; $('#sh-swt', m).textContent = on ? 'Suggest a date instead of assigning' : 'Assign it to them now';
      note.textContent = on ? 'They get a request first. If they accept, the task is planned on that date in their agenda and yours.' : 'The first person you pick becomes the owner right away. Others can follow the task. It moves from your agenda to theirs.';
    }
    sel.addEventListener('change', function () { drawTask(); drawPeople(); }); find.addEventListener('input', drawPeople); sw.addEventListener('change', drawMode);
    box.addEventListener('click', function (e) { var b = e.target.closest('[data-p]'), c = e.target.closest('[data-clear]'); if (b) { var i = b.getAttribute('data-p'); if (people[i]) delete people[i]; else people[i] = 1; } else if (c) people = {}; drawPeople(); });
    $$('input[name=sh-perm]', m).forEach(function (r) { r.addEventListener('change', function () { perm = r.value; }); });
    $('form', m).addEventListener('submit', function (e) {
      e.preventDefault();
      var ids = Object.keys(people); if (!ids.length) { $('#sh-pe', m).textContent = 'Pick at least one teammate to share with.'; return; }
      var t = taskById(sel.value), names = ids.map(function (i) { return M(i).name.split(' ')[0]; }), label = names[0] + (ids.length > 1 ? ' +' + (ids.length - 1) : '');
      if (sw.checked) {
        var d = new Date(dEl.value + 'T00:00:00'), off = isNaN(d) ? Math.max(0, t.due) : Math.round((d - dateOf(0)) / 864e5);
        ps.out.push({ id: 'o' + Date.now(), tid: t.id, to: ids, perm: perm, day: off, msg: msgEl.value.trim(), at: Date.now(), status: 'waiting' });
        savePl(); closeOverlay(); toast('Request sent to ' + label + '.'); pl.rq = 'sent'; pl.view = 'requests';
      } else {
        t.who = ids[0]; t.sharedWith = ids.slice(1).map(function (i) { return { id: i, perm: perm }; }); t.upd = 0; save(); savePl(); closeOverlay();
        toast('Assigned to ' + label + '. It now shows in their agenda.');
      }
      renderSidebar(); renderPlanner();
    });
    drawTask(); drawPeople(); drawMode(); openOverlay(m, '#sh-find');
  }

  var dragSrc = null;
  document.addEventListener('dragstart', function (e) { var d = e.target.closest && e.target.closest('[data-drag]'); if (!d || ctx.page !== 'planner') return; dragSrc = d.getAttribute('data-drag'); try { e.dataTransfer.setData('text/plain', dragSrc); e.dataTransfer.effectAllowed = 'move'; } catch (x) {} d.classList.add('is-drag'); });
  document.addEventListener('dragend', function () { dragSrc = null; $$('.is-drag,.is-drop').forEach(function (n) { n.classList.remove('is-drag', 'is-drop'); }); });
  document.addEventListener('dragover', function (e) { var c = e.target.closest && e.target.closest('[data-cell]'); if (!c || !dragSrc) return; e.preventDefault(); $$('.is-drop').forEach(function (n) { if (n !== c) n.classList.remove('is-drop'); }); c.classList.add('is-drop'); });
  document.addEventListener('drop', function (e) {
    var c = e.target.closest && e.target.closest('[data-cell]'); if (!c || !dragSrc) return; e.preventDefault();
    var p = c.getAttribute('data-cell').split('|'), r = c.getBoundingClientRect(), q = Math.max(0, Math.min(3, Math.floor((e.clientY - r.top) / r.height * 4))), src = dragSrc; dragSrc = null;
    wkPlace(src, +p[0], +p[1] * 60 + q * 15);
  });
  function tipHTML() {
    var gap = freeGap(Math.max(pl.day, 0)); if (!gap) return '';
    return '<div class="pl-tip"><span>' + icon('sparkle', 18) + 'You have ' + hrs(Math.min(gap.dur, 180)) + ' free ' + (gap.off === 0 ? 'today' : 'on ' + dayWord(gap.off)) + (gap.s < 720 ? ' morning' : ' afternoon') + '</span><button type="button" class="pl-link" data-pl="move" data-off="' + gap.off + '" data-s="' + gap.s + '">Move a task here</button></div>';
  }
  document.addEventListener('click', function (e) {
    if (ctx.page !== 'planner') return;
    var dv = e.target.closest('[data-day]'), vw = e.target.closest('[data-view]'), a = e.target.closest('[data-pl]'), cl = e.target.closest('[data-cal]'), cn = e.target.closest('[data-calnav]'), op = e.target.closest('[data-open]');
    var st = e.target.closest('[data-step]'), wh = e.target.closest('[data-who]:not([data-open])'), sl = e.target.closest('[data-slot]'), rt = e.target.closest('[data-rqtab]'), ap = e.target.closest('[data-ap]');
    var wn = e.target.closest('[data-wk]'), ce = e.target.closest('[data-cell]'), un = e.target.closest('[data-unt]');
    if (wn) { var wv = wn.getAttribute('data-wk'); pl.day = wv === 'today' ? 0 : monOf(pl.day) + +wv; renderPlanner(); }
    else if (un) { var uid = un.getAttribute('data-unt'); pl.sel = pl.sel === uid ? null : uid; renderPlanner(); }
    else if (ce) { var cp = ce.getAttribute('data-cell').split('|'), co = +cp[0], cm = +cp[1] * 60; if (pl.sel) wkPlace('u:' + pl.sel, co, cm); else newEventModal({ kind: 'task', day: co, start: hhmm(cm) }); }
    else if (rt) { pl.rq = rt.getAttribute('data-rqtab'); renderPlanner(); }
    else if (ap) { applySuggestion(ap); }
    else if (st) { var v = st.getAttribute('data-step'); pl.day = v === 'today' ? 0 : pl.day + +v; pl.calM = 0; renderPlanner(); }
    else if (wh) { pl.who = wh.getAttribute('data-who'); renderPlanner(); }
    else if (sl) { newEventModal({ kind: 'task', day: pl.day, start: sl.getAttribute('data-slot') }); }
    else if (cl) { pl.day = +cl.getAttribute('data-cal'); pl.calM = 0; renderPlanner(); }
    else if (cn) { pl.calM += +cn.getAttribute('data-calnav'); renderPlanner(); }
    else if (op) { pl.day = +op.getAttribute('data-open'); if (op.getAttribute('data-who')) pl.who = op.getAttribute('data-who'); pl.view = 'timeline'; renderPlanner(); }
    else if (dv) { pl.day = +dv.getAttribute('data-day'); renderPlanner(); }
    else if (vw) { pl.view = vw.getAttribute('data-view'); pl.calM = 0; renderPlanner(); }
    else if (a) {
      var act = a.getAttribute('data-pl');
      if (act === 'toggle') {
        var it = plItems(pl.day).filter(function (x) { return x.id === a.getAttribute('data-id'); })[0], t = it && it.t;
        if (t) { t.status = t.status === 'done' ? 'progress' : 'done'; save(); renderPlanner(); toast(t.status === 'done' ? 'Task completed.' : 'Task reopened.'); }
      } else if (act === 'sched') {
        var tt = taskById(a.getAttribute('data-id')), dm = +a.getAttribute('data-h') * 60, s0 = slotFor(pl.day, dm);
        ps.added.push({ id: 'pe' + Date.now(), kind: 'task', tid: tt.id, day: pl.day, start: hhmm(s0), dur: dm }); savePl(); renderPlanner(); toast('Scheduled at ' + hhmm(s0) + '.');
      } else if (act === 'share') {
        shareModal({ tid: a.getAttribute('data-id') });
      } else if (act === 'outcancel') {
        ps.out.forEach(function (o) { if (o.id === a.getAttribute('data-id')) o.status = 'cancelled'; }); savePl(); renderPlanner(); toast('Request cancelled.');
      } else if (act === 'outaccept') {
        var oo = ps.out.filter(function (o) { return o.id === a.getAttribute('data-id'); })[0], ot = oo && taskById(oo.tid);
        if (oo && ot) {
          ot.sharedWith = (ot.sharedWith || []).filter(function (x) { return oo.to.indexOf(x.id) < 0; }).concat(oo.to.map(function (i) { return { id: i, perm: oo.perm }; }));
          if (!schedInfo()[ot.id]) { var dm = Math.min(180, (PRI_H[ot.priority] || 2) * 60); ps.added.push({ id: 'pe' + Date.now(), kind: 'task', tid: ot.id, day: oo.day, start: hhmm(slotFor(oo.day, dm)), dur: dm }); }
          oo.status = 'accepted'; save(); savePl(); renderSidebar(); renderPlanner(); toast(M(oo.to[0]).name.split(' ')[0] + ' accepted. “' + ot.title + '” is now in your shared agenda for ' + longDay(oo.day).split(',')[0] + '.');
        }
      } else if (act === 'rqundo') {
        delete ps.shared[a.getAttribute('data-id')]; pl.rq = 'pending'; savePl(); renderSidebar(); renderPlanner(); toast('Moved back to pending.');
      } else if (act === 'rebalance') {
        var nfix = 0; ps.sugg = ps.sugg || {};
        DATA.shared.forEach(function (x) {
          if (ps.shared[x.id] || !rqOverlap(x)) return;
          var g = freeGap(Math.max(0, x.day == null ? 0 : 0)); 
          for (var dd = 0; dd < 10 && !ps.sugg[x.id]; dd++) { var off = (x.day || 0) + dd; if (!working(off) || off < 0) continue; var s1 = slotFor(off, (x.dur || 1) * 60), sv = { day: off, start: hhmm(s1) }; ps.sugg[x.id] = sv; if (!rqOverlap(x)) { nfix++; } else { delete ps.sugg[x.id]; } }
        });
        savePl(); renderPlanner(); toast(nfix ? 'Moved ' + nfix + ' request' + (nfix > 1 ? 's' : '') + ' to a free slot.' : 'No better time found this week.');
      } else if (act === 'export') {
        var wk = weekHours(monOf(0) + pl.insW), csv = 'Member,Hours,Capacity\n' + DATA.members.map(function (m) { return m.name + ',' + (Math.round(wk[m.id] * 2) / 2) + ',40'; }).join('\n');
        var bl = new Blob([csv], { type: 'text/csv' }), au = document.createElement('a'); au.href = URL.createObjectURL(bl); au.download = 'protask-workload.csv'; document.body.appendChild(au); au.click(); au.remove(); toast('Workload exported (CSV).');
      } else if (act === 'rm') {
        ps.removed.push(a.getAttribute('data-id')); savePl(); renderPlanner(); toast('Removed from your schedule.');
      } else if (act === 'move') {
        var off = +a.getAttribute('data-off'), s0 = +a.getAttribute('data-s');
        var sch = ps.added.map(function (x) { return x.tid; });
        var cand = open(tasks).filter(function (t) { return t.who === DATA.me && sch.indexOf(t.id) < 0 && !DATA.planner.some(function (x) { return x.tid === t.id; }); }).slice(0, 6);
        var pop = openPop(a, '<div class="cap">Plan which task?</div>' + (cand.length ? cand.map(function (t) { return '<button type="button" data-mv="' + t.id + '">' + esc(t.title) + '</button>'; }).join('') : '<button type="button" disabled>No unplanned tasks</button>'));
        pop.addEventListener('click', function (ev) {
          var k = ev.target.closest('[data-mv]'); if (!k) return;
          ps.added.push({ id: 'pe' + Date.now(), kind: 'task', tid: k.getAttribute('data-mv'), day: off, start: hhmm(s0), dur: 60 });
          savePl(); closePop(); pl.day = off; renderSidebar(); renderPlanner(); toast('Task added to ' + dayWord(off) + ' at ' + hhmm(s0) + '.');
        });
      }
    }
  });

  document.addEventListener('change', function (e) { var h = e.target.getAttribute && e.target.getAttribute('data-hide'); if (h && ctx.page === 'planner') { pl.hide[h] = !e.target.checked; renderPlanner(); } });

  function newEventModal(pre) {
    pre = pre || {};
    var kind = pre.kind || 'event', people = {}, link = '';
    var projOpts = DATA.projects.map(function (p) { return '<option value="' + p.id + '">' + esc(p.name) + '</option>'; }).join('');
    var taskOpts = '<option value="">New task</option>' + open(tasks).filter(function (t) { return t.who === DATA.me; }).map(function (t) { return '<option value="' + t.id + '">' + esc(t.title) + '</option>'; }).join('');
    var m = modalShell('m-ev', 'New event', 'Add a meeting, a deadline, or focus time',
      '<button class="icon-btn fu-x" type="button" data-act="close" aria-label="Close">' + icon('close') + '</button>' +
      '<form novalidate><div class="ev-tabs" role="tablist" aria-label="Type"><button type="button" data-k="task">Task</button><button type="button" data-k="event">Event</button><button type="button" data-k="focus">Focus time</button></div>' +
      '<div class="fld" data-for="task"><label for="ev-ex">Schedule</label><div class="ev-in">' + icon('tasks', 18) + '<select id="ev-ex">' + taskOpts + '</select></div></div>' +
      '<div class="fld"><label for="ev-title">Title</label><div class="ev-in">' + icon('tasks', 18) + '<input id="ev-title" maxlength="100" placeholder="e.g. Sprint review" autocomplete="off"></div><span class="msg-e" role="alert"></span></div>' +
      '<div class="two ev-two"><div class="fld"><label for="ev-date">Date</label><div class="ev-in">' + icon('calendar', 18) + '<input id="ev-date" type="date"></div></div>' +
      '<div class="fld"><label for="ev-s">Time</label><div class="ev-in ev-time">' + icon('clock', 18) + '<input id="ev-s" type="time" aria-label="Start time"><span>–</span><input id="ev-e" type="time" aria-label="End time"></div><span class="msg-e" role="alert"></span></div></div>' +
      '<p class="ev-warn" id="ev-warn" hidden></p>' +
      '<div class="fld" data-for="event focus"><label for="ev-rep">Repeat</label><div class="ev-in">' + icon('activity-log', 18) + '<select id="ev-rep"><option value="">Does not repeat</option><option value="daily">Every day</option><option value="weekday">Every weekday</option><option value="weekly">Every week</option></select></div></div>' +
      '<div class="fld" data-for="task event"><label for="ev-p">Project</label><div class="ev-in">' + icon('folder', 18) + '<select id="ev-p">' + projOpts + '</select></div></div>' +
      '<div class="fld" data-for="event"><label for="ev-find">Invite people</label><div class="nc-find ev-in">' + icon('plus', 18) + '<input id="ev-find" placeholder="Add teammates" autocomplete="off"><div class="nc-sug" id="ev-sug" hidden></div></div><div class="ev-chips" id="ev-chips"></div><p class="ev-note">Guests receive an invitation and can accept or decline.</p></div>' +
      '<div class="fld" data-for="event"><label>Where</label><div class="ev-where"><span>Video call</span><label class="sw"><input type="checkbox" id="ev-vid" checked><i></i><span class="sr">Add a video call</span></label></div><button type="button" class="pl-link ev-link" id="ev-link">Create a call link</button></div>' +
      '<div class="fld" data-for="focus"><label>Notifications</label><div class="ev-where"><span>Mute notifications during focus time</span><label class="sw"><input type="checkbox" id="ev-mute" checked><i></i><span class="sr">Mute notifications</span></label></div></div>' +
      '<div class="fld"><label for="ev-rem">Reminder</label><div class="ev-in">' + icon('bell', 18) + '<select id="ev-rem"><option value="">No reminder</option><option value="0">At the start</option><option value="5">5 minutes before</option><option value="15" selected>15 minutes before</option><option value="60">1 hour before</option><option value="1440">1 day before</option></select></div></div>' +
      '<div class="foot ev-foot"><button type="button" class="btn btn--line" data-act="close">Cancel</button><button type="submit" class="btn btn--dark" id="ev-go">Create event</button></div></form>');
    m.classList.add('modal--lg', 'modal--ev');
    var title = $('#ev-title', m), dEl = $('#ev-date', m), sEl = $('#ev-s', m), eEl = $('#ev-e', m), find = $('#ev-find', m), sug = $('#ev-sug', m), chips = $('#ev-chips', m), warn = $('#ev-warn', m);
    var base = pre.day !== undefined ? pre.day : pl.day, st0 = pre.start || (gapStart(base));
    dEl.value = isoOf(base); sEl.value = st0; eEl.value = hhmm(Math.min(1439, tmin(st0) + 60));
    function gapStart(off) { var b = plItems(off), c = 600; b.forEach(function (x) { if (x.s < c + 60 && x.e > c) c = Math.ceil(x.e / 30) * 30; }); return hhmm(Math.min(c, 1020)); }
    function offOf() { var d = new Date(dEl.value + 'T00:00:00'); return isNaN(d) ? null : Math.round((d - dateOf(0)) / 864e5); }
    function setKind(k) {
      kind = k;
      $$('.ev-tabs button', m).forEach(function (b) { var on = b.getAttribute('data-k') === k; b.classList.toggle('is-on', on); b.setAttribute('aria-selected', on); });
      $$('[data-for]', m).forEach(function (f) { f.hidden = f.getAttribute('data-for').split(' ').indexOf(k) < 0; });
      $('#ev-go', m).textContent = { event: 'Create event', task: 'Add task', focus: 'Create focus block' }[k];
      title.placeholder = { event: 'e.g. Sprint review', task: 'e.g. Prepare the demo script', focus: 'Focus time' }[k];
      checkOverlap();
    }
    function checkOverlap() {
      var off = offOf(), s = tmin(sEl.value || '00:00'), e = tmin(eEl.value || '00:00');
      var hit = off === null ? [] : plItems(off).filter(function (x) { return x.s < e && x.e > s; });
      warn.hidden = !hit.length;
      if (hit.length) warn.innerHTML = icon('warning', 16) + 'Overlaps with ' + esc(hit[0].title) + ' (' + hhmm(hit[0].s) + '–' + hhmm(hit[0].e) + '). You can still save it.';
    }
    $$('.ev-tabs button', m).forEach(function (b) { b.addEventListener('click', function () { setKind(b.getAttribute('data-k')); }); });
    [dEl, sEl, eEl].forEach(function (x) { x.addEventListener('input', function () { checkOverlap(); fieldErr(eEl, ''); }); });
    $('#ev-ex', m).addEventListener('change', function (e) { var t = taskById(e.target.value); if (t) { title.value = t.title; $('#ev-p', m).value = t.p; fieldErr(title, ''); } });
    title.addEventListener('input', function () { if (title.value.trim()) fieldErr(title, ''); });
    title.addEventListener('blur', function () { if (kind !== 'focus' && !title.value.trim()) fieldErr(title, 'Give it a title so your team knows what it is.'); });
    function drawChips() {
      chips.innerHTML = Object.keys(people).map(function (i) { return '<span class="ev-chip">' + avatar(i, 24) + esc(M(i).name) + '<button type="button" data-rm="' + i + '" aria-label="Remove ' + esc(M(i).name) + '">' + icon('close', 12) + '</button></span>'; }).join('');
    }
    function drawSug() {
      var v = find.value.trim().toLowerCase();
      var c = DATA.members.filter(function (x) { return x.id !== DATA.me && !people[x.id] && (!v || x.name.toLowerCase().indexOf(v) > -1); });
      sug.hidden = !c.length || document.activeElement !== find;
      sug.innerHTML = c.slice(0, 5).map(function (x) { return '<button type="button" data-add="' + x.id + '">' + avatar(x.id, 24) + '<span>' + esc(x.name) + '</span><small>' + esc(x.role) + '</small></button>'; }).join('');
    }
    find.addEventListener('focus', drawSug); find.addEventListener('input', drawSug); find.addEventListener('blur', function () { sug.hidden = true; });
    sug.addEventListener('mousedown', function (e) { e.preventDefault(); });
    sug.addEventListener('click', function (e) { var b = e.target.closest('[data-add]'); if (!b) return; people[b.getAttribute('data-add')] = 1; find.value = ''; drawChips(); sug.hidden = true; find.focus(); });
    chips.addEventListener('click', function (e) { var b = e.target.closest('[data-rm]'); if (b) { delete people[b.getAttribute('data-rm')]; drawChips(); } });
    $('#ev-link', m).addEventListener('click', function (e) {
      link = 'protask.space/call/' + Math.random().toString(36).slice(2, 5) + '-' + Math.random().toString(36).slice(2, 6) + '-' + Math.random().toString(36).slice(2, 5);
      e.target.textContent = link; e.target.classList.add('is-set'); $('#ev-vid', m).checked = true;
      if (navigator.clipboard) navigator.clipboard.writeText('https://' + link).then(function () { toast('Call link copied.'); }, function () {});
    });
    $('form', m).addEventListener('submit', function (e) {
      e.preventDefault();
      var tk = taskById($('#ev-ex', m).value), ttl = title.value.trim() || (kind === 'focus' ? 'Focus time' : tk ? tk.title : '');
      if (!ttl) { fieldErr(title, 'Give it a title so your team knows what it is.'); title.focus(); return; }
      var off = offOf(), s = tmin(sEl.value || '00:00'), en = tmin(eEl.value || '00:00');
      if (off === null) { dEl.focus(); return; }
      if (en <= s) { fieldErr(eEl, 'The end time must be after the start time.'); eEl.focus(); return; }
      var it = { id: 'pe' + Date.now(), kind: kind, title: ttl, day: off, start: sEl.value, dur: en - s, rem: $('#ev-rem', m).value };
      if (kind === 'event') { it.tag = 'Event'; it.who = [DATA.me].concat(Object.keys(people)); it.video = $('#ev-vid', m).checked; it.link = link; it.project = $('#ev-p', m).value; }
      if (kind === 'task') { if (tk) it.tid = tk.id; else { var nt = { id: 'n' + Date.now(), p: $('#ev-p', m).value, title: ttl, status: 'todo', priority: 'Medium', label: 'Design', who: DATA.me, due: Math.max(0, off), upd: 0, comments: 0, files: 0 }; tasks.push(nt); save(); it.tid = nt.id; } }
      if (kind === 'focus') it.mute = $('#ev-mute', m).checked;
      var rp = $('#ev-rep', m).value; if (rp && kind !== 'task') it.rep = rp;
      ps.added.push(it); savePl(); closeOverlay();
      var msg = kind === 'event' ? (Object.keys(people).length ? 'Event created. ' + Object.keys(people).length + ' invitation' + (Object.keys(people).length > 1 ? 's' : '') + ' sent (demo).' : 'Event created.') : kind === 'task' ? 'Task scheduled.' : 'Focus block created.';
      if (ctx.page === 'planner') { pl.day = off; refresh(); toast(msg); } else { toast(msg); setTimeout(function () { location.href = 'planner.html?d=' + off; }, 450); }
    });
    setKind(kind); drawChips(); openOverlay(m, '#ev-title');
  }

  /* ---------- 7e. Files hub ---------- */
  var KEY_FS = 'protask.files.v1';
  var fs = { star: {}, trash: {}, gone: {}, added: [], view: 'grid', n: 0, cm: {}, link: {}, vers: {} };
  try { var _f = JSON.parse(localStorage.getItem(KEY_FS)); if (_f && typeof _f === 'object') fs = { star: _f.star || {}, trash: _f.trash || {}, gone: _f.gone || {}, added: Array.isArray(_f.added) ? _f.added : [], view: _f.view === 'list' ? 'list' : 'grid', n: +_f.n || 0, cm: _f.cm || {}, link: _f.link || {}, vers: _f.vers || {} }; } catch (e) {}
  function saveFs() { try { localStorage.setItem(KEY_FS, JSON.stringify(fs)); } catch (e) {} }
  var fl = { nav: 'all', type: 'all', src: 'any', sort: 'date', q: '', p: 'all', sel: null };
  var FNOW = Date.now();
  DATA.files.forEach(function (f) { f.ts = FNOW - (f.ago === 0 ? 6 * 36e5 : f.ago * 864e5); });
  var FTYPES = { all: 'All types', image: 'Images', docs: 'Documents', sheet: 'Spreadsheets', video: 'Videos', fig: 'Design files' };
  var FSRC = { any: 'Any source', protask: 'ProTask', drive: 'Google Drive', dropbox: 'Dropbox' };
  var FSORT = { date: 'Last modified', name: 'Name', size: 'Size' };
  var FNAV = { all: 'All files', drive: 'Google Drive', dropbox: 'Dropbox', shared: 'Shared with me', starred: 'Starred', recent: 'Recent', trash: 'Trash' };
  var MONS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  function fDate(ts) { var d = new Date(ts); return MONS[d.getMonth()] + ' ' + d.getDate(); }
  function fBytes(b) { return b >= 1e9 ? (Math.round(b / 1e8) / 10) + ' GB' : b >= 1e6 ? (Math.round(b / 1e5) / 10) + ' MB' : Math.max(1, Math.round(b / 1e3)) + ' KB'; }
  function fAll() { return DATA.files.concat(fs.added).filter(function (f) { return !fs.gone[f.id]; }); }
  function fById(id) { return fAll().filter(function (f) { return f.id === id; })[0]; }
  function fUsed() { return DATA.storage.usedGB * 1e9 + fs.added.reduce(function (a, f) { return a + (fs.gone[f.id] ? 0 : f.bytes); }, 0); }
  function fKind(name) {
    var e = (name.split('.').pop() || '').toLowerCase();
    if (/^(png|jpe?g|gif|webp|svg)$/.test(e)) return ['image', 'Image'];
    if (e === 'pdf') return ['pdf', 'PDF'];
    if (/^(xlsx?|csv)$/.test(e)) return ['sheet', 'Sheet'];
    if (/^(docx?|txt|md)$/.test(e)) return ['doc', 'Doc'];
    if (/^(mp4|mov|webm)$/.test(e)) return ['video', 'Video'];
    if (e === 'fig') return ['fig', 'Figma'];
    return ['doc', 'File'];
  }
  function fStar(on, s) { return '<svg class="ic" width="' + (s || 18) + '" height="' + (s || 18) + '" viewBox="0 0 24 24" fill="' + (on ? 'currentColor' : 'none') + '" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round" aria-hidden="true"><path d="M12 3.6l2.6 5.4 5.9.8-4.3 4.1 1 5.9L12 17l-5.2 2.8 1-5.9-4.3-4.1 5.9-.8z"/></svg>'; }
  function fTask(f) { var id = fs.link[f.id] !== undefined ? fs.link[f.id] : f.tid; return id ? taskById(id) : null; }
  function fNavOk(f, nav) {
    var tr = !!fs.trash[f.id];
    if (nav === 'trash') return tr; if (tr) return false;
    if (nav === 'all') return true;
    if (nav === 'drive' || nav === 'dropbox') return f.src === nav;
    if (nav === 'shared') return f.by !== DATA.me;
    if (nav === 'starred') return !!fs.star[f.id];
    if (nav === 'recent') return FNOW - f.ts <= 7 * 864e5;
    if (nav.indexOf('folder:') === 0) return f.folder === nav.slice(7);
    return true;
  }
  function fList() {
    var q = fl.q.trim().toLowerCase();
    var out = fAll().filter(function (f) {
      if (!fNavOk(f, fl.nav)) return false;
      if (fl.type !== 'all') { var ok = fl.type === 'docs' ? (f.kind === 'pdf' || f.kind === 'doc') : f.kind === fl.type; if (!ok) return false; }
      if (fl.src !== 'any' && f.src !== fl.src) return false;
      if (fl.p !== 'all' && f.p !== fl.p) return false;
      if (q) { var t = fTask(f), hay = (f.name + ' ' + (t ? t.title : '') + ' ' + ((P(f.p) || {}).name || '') + ' ' + M(f.by).name).toLowerCase(); if (hay.indexOf(q) < 0) return false; }
      return true;
    });
    out.sort(function (a, b) { return fl.sort === 'name' ? a.name.toLowerCase().localeCompare(b.name.toLowerCase()) : fl.sort === 'size' ? b.bytes - a.bytes : b.ts - a.ts; });
    return out;
  }
  function fThumb(f) {
    var n = f.name.toLowerCase(), s = '', bg = '#f1f2f6', k = f.kind;
    if (k === 'image' && n.indexOf('palette') > -1) {
      var cs = ['#e5e7eb', '#2478d6', '#9ecbf0', '#e9ecef', '#ef5b5b', '#a97df0', '#f7c244', '#22b573', '#6b7280', '#4b5563', '#2f3340', '#dfe2e7'];
      s = cs.map(function (c, i) { return '<rect x="' + (32 + (i % 4) * 36) + '" y="' + (10 + Math.floor(i / 4) * 44) + '" width="36" height="44" fill="' + c + '"/>'; }).join(''); bg = '#f3f4f7';
    } else if (k === 'image' && n.indexOf('login') > -1) {
      s = '<rect x="12" y="12" width="176" height="126" rx="8" fill="#fff"/><rect x="12" y="12" width="176" height="14" rx="7" fill="#f1f2f6"/><rect x="22" y="40" width="50" height="6" rx="3" fill="#1d2433"/><rect x="22" y="54" width="62" height="14" rx="4" fill="#eceef4"/><rect x="22" y="74" width="62" height="14" rx="4" fill="#eceef4"/><rect x="22" y="96" width="62" height="14" rx="5" fill="#1d2433"/><rect x="98" y="34" width="80" height="96" rx="8" fill="url(#fg1)"/><rect x="108" y="86" width="60" height="30" rx="6" fill="#fff" opacity=".85"/>';
      bg = '#eef0fa';
    } else if (k === 'image') {
      s = '<rect width="200" height="150" fill="url(#fg1)"/><circle cx="150" cy="40" r="16" fill="#fff" opacity=".7"/><path d="M0 130l50-52 40 36 34-26 76 42v20H0z" fill="#fff" opacity=".55"/>'; bg = '#e9e6fb';
    } else if (k === 'pdf') {
      s = '<rect x="56" y="12" width="88" height="126" rx="6" fill="#fff" stroke="#e1e4ec"/><rect x="64" y="22" width="26" height="14" rx="3" fill="#ef4444"/><text x="77" y="33" font-size="9" font-weight="700" fill="#fff" text-anchor="middle" font-family="Arial">PDF</text><g fill="#d5d9e3"><rect x="64" y="46" width="72" height="5" rx="2"/><rect x="64" y="58" width="60" height="5" rx="2"/><rect x="64" y="70" width="72" height="5" rx="2"/><rect x="64" y="82" width="50" height="5" rx="2"/><rect x="64" y="94" width="68" height="5" rx="2"/></g>'; bg = '#f0f1f5';
    } else if (k === 'sheet') {
      s = '<rect x="10" y="12" width="180" height="126" rx="8" fill="#fff"/><rect x="10" y="12" width="180" height="20" rx="8" fill="#1f9d57"/><g stroke="#cfe8da">' + [48, 64, 80, 96, 112].map(function (y) { return '<line x1="10" x2="190" y1="' + y + '" y2="' + y + '"/>'; }).join('') + [58, 100, 142].map(function (x) { return '<line y1="32" y2="138" x1="' + x + '" x2="' + x + '"/>'; }).join('') + '</g>'; bg = '#2fa763';
    } else if (k === 'video') {
      s = '<rect width="200" height="150" fill="url(#fg2)"/><circle cx="100" cy="75" r="26" fill="#0f1218" stroke="#fff" stroke-width="3"/><path d="M92 62l24 13-24 13z" fill="#fff"/>'; bg = '#272b36';
    } else if (k === 'fig') {
      s = '<rect x="46" y="22" width="108" height="106" rx="10" fill="#fff"/><g><rect x="60" y="36" width="38" height="38" rx="9" fill="#f24e1e"/><circle cx="132" cy="55" r="19" fill="#1abcfe"/><rect x="60" y="82" width="38" height="32" rx="9" fill="#a259ff"/><rect x="108" y="82" width="38" height="32" rx="9" fill="#0acf83"/></g>'; bg = '#efeaf9';
    } else {
      s = '<g transform="translate(70 30)"><path d="M0 8a8 8 0 0 1 8-8h38l24 24v68a8 8 0 0 1-8 8H8a8 8 0 0 1-8-8z" fill="#6b57e8"/><path d="M46 0l24 24H54a8 8 0 0 1-8-8z" fill="#fff" opacity=".35"/><g fill="#fff"><rect x="14" y="44" width="42" height="5" rx="2.5"/><rect x="14" y="56" width="42" height="5" rx="2.5"/><rect x="14" y="68" width="26" height="5" rx="2.5"/></g></g>'; bg = '#fff';
    }
    return '<svg viewBox="0 0 200 150" preserveAspectRatio="xMidYMid slice" aria-hidden="true" style="background:' + bg + '"><defs><linearGradient id="fg1" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#b9a8fb"/><stop offset="1" stop-color="#8fb4f3"/></linearGradient><linearGradient id="fg2" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#4a4f5c"/><stop offset="1" stop-color="#181b22"/></linearGradient></defs>' + s + '</svg>';
  }
  function fSrcPill(f) { return '<span class="fl-src s-' + f.src + '"><i></i>' + (f.src === 'drive' ? 'Drive' : f.src === 'dropbox' ? 'Dropbox' : 'ProTask') + '</span>'; }
  function fIn(f) {
    var t = fTask(f), label = t ? t.title : ((P(f.p) || {}).name || 'Workspace');
    return '<a class="fl-in" href="board.html?p=' + (t ? t.p : f.p) + '" title="' + (t ? 'Task' : 'Project') + ': ' + esc(label) + '">In: ' + esc(label) + '</a>';
  }
  function fCard(f) {
    var t = fTask(f), tr = !!fs.trash[f.id];
    return '<article class="fl-c' + (fl.sel === f.id ? ' is-sel' : '') + (tr ? ' is-trash' : '') + '" data-f="' + f.id + '" tabindex="0" aria-label="' + esc(f.name) + '">' +
      '<div class="fl-th">' + fThumb(f) + '<button type="button" class="fl-star' + (fs.star[f.id] ? ' is-on' : '') + '" data-fa="star" data-id="' + f.id + '" aria-label="' + (fs.star[f.id] ? 'Remove star from ' : 'Star ') + esc(f.name) + '" aria-pressed="' + !!fs.star[f.id] + '">' + fStar(!!fs.star[f.id], 16) + '</button>' +
      '<button type="button" class="fl-more" data-fa="more" data-id="' + f.id + '" aria-label="More actions for ' + esc(f.name) + '">' + icon('more', 16) + '</button></div>' +
      '<b class="fl-n">' + esc(f.name) + '</b>' +
      '<div class="fl-m"><span>' + icon('drive', 14) + f.size + '</span><span>' + icon('due-date', 14) + fDate(f.ts) + '</span>' + fSrcPill(f) + '</div>' +
      '<div class="fl-f">' + fIn(f) + '<span class="fl-who" title="Who can see it">' + stack(f.who || [f.by], 3, 22) + '</span></div></article>';
  }
  function fRow(f) {
    var tr = !!fs.trash[f.id];
    return '<div class="fl-r' + (fl.sel === f.id ? ' is-sel' : '') + (tr ? ' is-trash' : '') + '" data-f="' + f.id + '" tabindex="0" role="row">' +
      '<span class="fl-rn"><span class="fl-rt">' + fThumb(f) + '</span><b>' + esc(f.name) + '</b></span><span class="fl-rin">' + fIn(f) + '</span><span>' + fSrcPill(f) + '</span><span class="fl-rs">' + f.size + '</span><span class="fl-rd">' + fDate(f.ts) + '</span><span class="fl-who">' + stack(f.who || [f.by], 3, 22) + '</span>' +
      '<span class="fl-ra"><button type="button" class="fl-star' + (fs.star[f.id] ? ' is-on' : '') + '" data-fa="star" data-id="' + f.id + '" aria-label="Star ' + esc(f.name) + '" aria-pressed="' + !!fs.star[f.id] + '">' + fStar(!!fs.star[f.id], 16) + '</button><button type="button" class="fl-more" data-fa="more" data-id="' + f.id + '" aria-label="More actions for ' + esc(f.name) + '">' + icon('more', 16) + '</button></span></div>';
  }
  function filesPanelHTML() {
    var cnt = function (nav) { return fAll().filter(function (f) { return fNavOk(f, nav); }).length; };
    var ic = { all: 'folder', drive: 'drive', dropbox: 'archive', shared: 'members', starred: 'star', recent: 'due-date', trash: 'delete' };
    var row = function (key, label, icn, n, extra) {
      var on = ctx.page === 'files' && fl.nav === key && fl.p === 'all', cx = /^(connections|connect|upload)$/.test(ctx.page);
      return '<' + (cx ? 'a href="files.html?nav=' + encodeURIComponent(key) + '"' : 'button type="button" data-fnav="' + key + '"') + ' class="pn-i' + (on ? ' is-active' : '') + '">' + (icn === 'star' ? fStar(false, 18) : icn === 'dot' ? extra : icon(icn, 18)) + '<span class="pn-l">' + label + '</span>' + (n ? '<small class="pn-c">' + n + '</small>' : '') + '</' + (cx ? 'a' : 'button') + '>';
    };
    var h = '<div class="pn-head"><h2>Files</h2>' + (/^(connections|connect|upload)$/.test(ctx.page) ? '<a class="mini" href="files.html" aria-label="Back to files" title="Back to files">' + icon('plus', 18) + '</a>' : '<button class="mini" type="button" data-fl="upload" aria-label="Upload files" title="Upload files">' + icon('plus', 18) + '</button>') + '</div><div class="pn-scroll"><div class="pn-h"><span>Library</span></div>';
    Object.keys(FNAV).forEach(function (k) { h += row(k, FNAV[k], ic[k], k === 'starred' || k === 'trash' || k === 'all' ? cnt(k) : 0); });
    h += '<a class="pn-i' + (/^(connections|connect)$/.test(ctx.page) ? ' is-active' : '') + '" href="connections.html">' + icon('link', 18) + '<span class="pn-l">Connections</span></a>';
    h += '<div class="pn-h"><span>Folders</span></div>';
    DATA.fileFolders.forEach(function (fo) { h += row('folder:' + fo.id, esc(fo.name), 'folder', cnt('folder:' + fo.id)); });
    h += '<div class="pn-h"><span>Projects</span></div>';
    DATA.projects.forEach(function (p) {
      var on = (ctx.page === 'files' && fl.p === p.id) || (ctx.page === 'upload' && up.p === p.id), cx = /^(connections|connect|upload)$/.test(ctx.page);
      h += '<' + (cx ? 'a href="files.html?p=' + p.id + '"' : 'button type="button" data-fproj="' + p.id + '"') + ' class="pn-i' + (on ? ' is-active' : '') + '"><i class="pn-dot" style="background:' + p.color + '"></i><span class="pn-l">' + esc(p.name) + '</span><small class="pn-c">' + fAll().filter(function (f) { return f.p === p.id && !fs.trash[f.id]; }).length + '</small></' + (cx ? 'a' : 'button') + '>';
    });
    return h + '</div>';
  }
  function filesHeadHTML() {
    var used = fUsed(), tot = DATA.storage.totalGB * 1e9, pct = Math.min(100, Math.round(used / tot * 100)), st = pct >= 100 ? 'is-full' : pct >= 90 ? 'is-warn' : '';
    var chip = function (k, label) { return '<button type="button" class="fl-chip' + ((k === 'type' ? fl.type !== 'all' : k === 'src' ? fl.src !== 'any' : fl.sort !== 'date') ? ' is-on' : '') + '" data-fchip="' + k + '" aria-haspopup="menu">' + label + icon('down', 14) + '</button>'; };
    return '<div class="fl-top"><div><span class="pl-eye fl-eye">Files</span><h1>Project files</h1><p>Every source your team needs: uploads, Google Drive and Dropbox in one place.</p></div>' +
      '<div class="pl-tools"><button class="btn btn--line" type="button" data-fl="connect" data-src="drive">' + (cn.drive.on ? 'Manage Drive' : 'Connect Drive') + '</button><button class="btn btn--line" type="button" data-fl="connect" data-src="dropbox">' + (cn.dropbox.on ? 'Manage Dropbox' : 'Connect Dropbox') + '</button><button class="btn btn--dark" type="button" data-fl="upload">' + icon('plus', 18) + 'Upload</button></div></div>' +
      '<div class="fl-stor ' + st + '"><span>Storage</span><div class="fl-bar" role="progressbar" aria-valuenow="' + pct + '" aria-valuemin="0" aria-valuemax="100" aria-label="Storage used"><i style="width:' + pct + '%"></i></div><b>' + (Math.round(used / 1e8) / 10) + ' GB of ' + DATA.storage.totalGB + ' GB used</b><button type="button" class="pl-link" data-fl="storage">Manage storage</button></div>' +
      '<div class="fl-bar2"><label class="fl-find">' + icon('search', 18) + '<span class="sr">Search files</span><input id="fl-q" type="search" placeholder="Search files" autocomplete="off" value="' + esc(fl.q) + '"></label>' +
      '<div class="fl-chips">' + chip('type', FTYPES[fl.type]) + chip('src', FSRC[fl.src]) + chip('sort', FSORT[fl.sort]) + '</div>' +
      '<div class="seg fl-seg" role="group" aria-label="View"><button type="button" data-fview="list" class="' + (fs.view === 'list' ? 'is-active' : '') + '" aria-label="List view" title="List view">' + icon('list', 18) + '</button><button type="button" data-fview="grid" class="' + (fs.view === 'grid' ? 'is-active' : '') + '" aria-label="Grid view" title="Grid view">' + icon('grid', 18) + '</button></div></div>' +
      '<div id="fl-res"></div>';
  }
  function fRecentCard() {
    var rec = fAll().filter(function (f) { return !fs.trash[f.id]; }).sort(function (a, b) { return b.ts - a.ts; }).slice(0, 5);
    return '<section class="fl-recent" aria-labelledby="fl-rh"><h2 id="fl-rh">Recently added</h2>' + rec.map(function (f) {
      return '<button type="button" class="fl-rr" data-fpick="' + f.id + '"><span class="fl-rt">' + fThumb(f) + '</span><span>' + esc(f.name) + '</span>' + icon('right', 14) + '</button>';
    }).join('') + '</section>';
  }
  function fAiCard() {
    return '<section class="fl-ai" aria-labelledby="fl-ah"><span class="fl-aib">' + icon('sparkle', 20) + '</span><h2 id="fl-ah">Ask ProTask AI about your files</h2><p>Summarise the design brief and list open questions</p>' +
      '<form class="fl-aif" id="fl-aif"><label class="sr" for="fl-aiq">Your question</label><input id="fl-aiq" placeholder="Ask about a file" autocomplete="off"><button type="submit" aria-label="Ask">' + icon('arrow-right', 18) + '</button></form></section>';
  }
  function drawFiles() {
    var box = $('#fl-res'); if (!box) return;
    var list = fList(), name = fl.p !== 'all' ? (P(fl.p) || {}).name : (fl.nav.indexOf('folder:') === 0 ? ((DATA.fileFolders.filter(function (x) { return 'folder:' + x.id === fl.nav; })[0] || {}).name) : FNAV[fl.nav]);
    var cap = '<div class="fl-cap"><b>' + esc(name) + '</b><span>' + list.length + ' file' + (list.length === 1 ? '' : 's') + '</span>' + ((fl.type !== 'all' || fl.src !== 'any' || fl.q || fl.p !== 'all' || fl.nav !== 'all') ? '<button type="button" class="pl-link" data-fl="clear">Clear filters</button>' : '') + (fl.nav === 'trash' && list.length ? '<button type="button" class="pl-link fl-empty-t" data-fl="emptytrash">Empty trash</button>' : '') + '</div>';
    var body;
    if (!list.length && fl.nav === 'all' && fl.p === 'all' && fl.type === 'all' && fl.src === 'any' && !fl.q) body = PTEmpty('files', 'No files yet', 'Upload a document or an image to keep it with your project.', '<button class="btn btn--dark" type="button" data-fl="upload">' + icon('plus', 18) + 'Upload</button>');
    else if (!list.length) body = '<div class="fl-none">' + icon(fl.nav === 'trash' ? 'delete' : 'search', 28) + '<b>' + (fl.nav === 'trash' ? 'Trash is empty' : 'No file matches') + '</b><p>' + (fl.nav === 'trash' ? 'Files you remove stay here until you empty the trash.' : 'Try another word, or clear the filters.') + '</p>' + (fl.nav === 'trash' ? '' : '<button class="btn btn--line" type="button" data-fl="clear">Clear filters</button>') + '</div>';
    else if (fs.view === 'list') body = '<div class="fl-list" role="table"><div class="fl-r fl-rh" role="row"><span>Name</span><span>Task</span><span>Source</span><span>Size</span><span>Modified</span><span>Access</span><span></span></div>' + list.map(fRow).join('') + '</div>';
    else body = '<div class="fl-grid">' + list.map(fCard).join('') + (fl.nav === 'trash' ? '' : fRecentCard() + fAiCard()) + '</div>';
    box.innerHTML = cap + body;
  }
  function renderFiles() {
    pageEl.className = 'page page--files';
    pageEl.innerHTML = filesHeadHTML(); drawFiles();
    if (!$('#fl-up')) { var inp = document.createElement('input'); inp.type = 'file'; inp.multiple = true; inp.id = 'fl-up'; inp.hidden = true; document.body.appendChild(inp); inp.addEventListener('change', fUpload); }
  }
  function fUpload(e) {
    var fl2 = Array.prototype.slice.call(e.target.files || []), ok = 0, big = 0, full = 0;
    fl2.forEach(function (file) {
      if (file.size > 100e6) { big++; return; }
      if (fUsed() + file.size > DATA.storage.totalGB * 1e9) { full++; return; }
      var k = fKind(file.name); fs.n++;
      fs.added.unshift({ id: 'u' + Date.now() + '_' + fs.n, name: file.name, type: k[1], kind: k[0], by: DATA.me, p: fl.p !== 'all' ? fl.p : 'p1', size: fBytes(file.size), bytes: file.size, when: 'Just now', ago: 0, source: 'ProTask', src: 'protask', tid: null, folder: null, who: [DATA.me], ts: Date.now() });
      ok++;
    });
    e.target.value = ''; saveFs(); renderSidebar(); drawFiles(); $('.fl-stor') && ($('.fl-stor').outerHTML = filesHeadHTML().match(/<div class="fl-stor[\s\S]*?<\/button><\/div>/)[0]);
    toast(ok ? ok + ' file' + (ok > 1 ? 's' : '') + ' added (demo: the file name and size are saved, not its content).' : big ? 'That file is over 100 MB. Pick a smaller one.' : full ? 'Your storage is full. Free some space first.' : 'No file selected.');
    if (ok && (big || full)) setTimeout(function () { toast((big + full) + ' file' + (big + full > 1 ? 's were' : ' was') + ' skipped (over 100 MB or no space left).'); }, 2700);
  }
  function fMenu(btn, f) {
    var tr = !!fs.trash[f.id];
    var pop = openPop(btn, tr ? '<button type="button" data-m="restore">Restore</button><button type="button" data-m="forever" class="is-danger">Delete forever</button>' :
      '<button type="button" data-m="open">Open</button><button type="button" data-m="star">' + (fs.star[f.id] ? 'Remove star' : 'Star') + '</button><button type="button" data-m="link">Copy link</button><button type="button" data-m="trash" class="is-danger">Move to trash</button>', { align: 'right' });
    pop.addEventListener('click', function (ev) {
      var b = ev.target.closest('[data-m]'); if (!b) return; var m = b.getAttribute('data-m'); closePop();
      if (m === 'open') fOpen(f);
      else if (m === 'star') toggleStar(f.id);
      else if (m === 'link') { if (navigator.clipboard) navigator.clipboard.writeText('https://protask.space/files/' + f.id).then(function () {}, function () {}); toast('Link copied.'); }
      else if (m === 'trash') { if (fpCur === f.id) fpClose(); fs.trash[f.id] = 1; saveFs(); renderSidebar(); drawFiles(); toast('Moved to trash.'); }
      else if (m === 'restore') { delete fs.trash[f.id]; saveFs(); renderSidebar(); drawFiles(); toast('Restored.'); }
      else if (m === 'forever') { if (fpCur === f.id) fpClose(); fs.gone[f.id] = 1; saveFs(); renderSidebar(); renderFiles(); toast('Deleted for good.'); }
    });
  }
  function toggleStar(id) { if (fs.star[id]) delete fs.star[id]; else fs.star[id] = 1; saveFs(); renderSidebar(); drawFiles(); }
  function fOpen(f) { fpOpen(f); }
  function fChipPop(btn, key) {
    var src = key === 'type' ? FTYPES : key === 'src' ? FSRC : FSORT, cur = key === 'type' ? fl.type : key === 'src' ? fl.src : fl.sort;
    var pop = openPop(btn, Object.keys(src).map(function (k) { return '<button type="button" data-v="' + k + '"' + (k === cur ? ' class="is-on"' : '') + '>' + src[k] + (k === cur ? icon('check', 14) : '') + '</button>'; }).join(''));
    pop.addEventListener('click', function (ev) {
      var b = ev.target.closest('[data-v]'); if (!b) return; var v = b.getAttribute('data-v'); closePop();
      if (key === 'type') fl.type = v; else if (key === 'src') fl.src = v; else fl.sort = v;
      renderFiles();
    });
  }
  document.addEventListener('click', function (e) {
    if (ctx.page !== 'files') return;
    var t = e.target, nv = t.closest('[data-fnav]'), pj = t.closest('[data-fproj]'), fa = t.closest('[data-fa]'), fc = t.closest('[data-fchip]'), fv = t.closest('[data-fview]'), fb = t.closest('[data-fl]'), pk = t.closest('[data-fpick]'), card = t.closest('[data-f]');
    if (nv) { fl.nav = nv.getAttribute('data-fnav'); fl.p = 'all'; document.body.classList.remove('sb-open'); renderSidebar(); renderFiles(); }
    else if (pj) { var pid = pj.getAttribute('data-fproj'); fl.p = fl.p === pid ? 'all' : pid; fl.nav = 'all'; document.body.classList.remove('sb-open'); renderSidebar(); renderFiles(); }
    else if (fa) { e.stopPropagation(); var f = fById(fa.getAttribute('data-id')); if (!f) return; if (fa.getAttribute('data-fa') === 'star') toggleStar(f.id); else fMenu(fa, f); }
    else if (fc) fChipPop(fc, fc.getAttribute('data-fchip'));
    else if (fv) { fs.view = fv.getAttribute('data-fview'); saveFs(); renderFiles(); }
    else if (fb) {
      var a = fb.getAttribute('data-fl');
      if (a === 'upload') location.href = 'upload.html' + (fl.p !== 'all' ? '?p=' + fl.p : '');
      else if (a === 'connect') { var sc = fb.getAttribute('data-src'); location.href = cn[sc].on ? 'connections.html' : 'connect.html?s=' + sc; }
      else if (a === 'storage') toast('Storage plans come with the backend. You have ' + DATA.storage.totalGB + ' GB for now.');
      else if (a === 'clear') { fl.type = 'all'; fl.src = 'any'; fl.q = ''; fl.p = 'all'; fl.nav = 'all'; renderSidebar(); renderFiles(); }
      else if (a === 'emptytrash') { fAll().forEach(function (f) { if (fs.trash[f.id]) fs.gone[f.id] = 1; }); saveFs(); renderSidebar(); renderFiles(); toast('Trash emptied.'); }
    }
    else if (pk) { fl.sel = pk.getAttribute('data-fpick'); fl.nav = 'all'; fl.type = 'all'; fl.src = 'any'; fl.q = ''; fl.p = 'all'; renderSidebar(); renderFiles(); var s = $('.fl-c.is-sel'); if (s) s.scrollIntoView({ block: 'center', behavior: 'smooth' }); var pf = fById(fl.sel); if (pf) fpOpen(pf); }
    else if (card && !t.closest('a')) {
      var id = card.getAttribute('data-f'), ff = fById(id); if (!ff) return;
      fl.sel = id; $$('.fl-c.is-sel,.fl-r.is-sel').forEach(function (n) { n.classList.remove('is-sel'); }); card.classList.add('is-sel'); fpOpen(ff);
    }
  });
  document.addEventListener('keydown', function (e) {
    if (ctx.page !== 'files') return;
    var c = e.target.closest && e.target.closest('[data-f]');
    if (c && (e.key === 'Enter') && e.target === c) { var f = fById(c.getAttribute('data-f')); if (f) fOpen(f); }
  });
  document.addEventListener('input', function (e) { if (ctx.page === 'files' && e.target.id === 'fl-q') { fl.q = e.target.value; drawFiles(); } });
  document.addEventListener('submit', function (e) {
    if (ctx.page !== 'files' || e.target.id !== 'fl-aif') return; e.preventDefault();
    var v = $('#fl-aiq').value.trim(); if (!v) { toast('Type a question first.'); return; }
    fl.q = v; var q = $('#fl-q'); if (q) q.value = v; drawFiles(); toast('ProTask AI for files comes with the backend. For now, it searches your files for “' + v + '”.');
  });

  /* ---------- 7f. File preview drawer ---------- */
  var fpEl = null, fpCur = null, fpTab = 'details', fpLast = null;
  function fWhen(ts) {
    var d = new Date(ts), n = new Date(), hm = ('0' + d.getHours()).slice(-2) + ':' + ('0' + d.getMinutes()).slice(-2), dd = Math.round((new Date(n.getFullYear(), n.getMonth(), n.getDate()) - new Date(d.getFullYear(), d.getMonth(), d.getDate())) / 864e5);
    return dd === 0 ? 'Today ' + hm : dd === 1 ? 'Yesterday ' + hm : fDate(ts) + ' ' + hm;
  }
  function fVers(f) {
    var v = [{ v: 1, by: (f.who && f.who[0]) || f.by, ts: f.ts - 864e5, cur: false }, { v: 2, by: f.by, ts: f.ts, cur: false }].concat(fs.vers[f.id] || []);
    v.forEach(function (x, i) { x.cur = i === v.length - 1; }); return v.reverse();
  }
  function fpClose() {
    if (!fpEl) return; fpEl.remove(); fpEl = null; fpCur = null; fl.sel = null;
    $$('.fl-c.is-sel,.fl-r.is-sel').forEach(function (n) { n.classList.remove('is-sel'); });
    if (fpLast && fpLast.focus && document.body.contains(fpLast)) fpLast.focus();
  }
  function fpHTML(f) {
    var t = fTask(f), vs = fVers(f), cm = fs.cm[f.id] || [], sh = f.who || [f.by];
    var folder = (DATA.fileFolders.filter(function (x) { return x.id === f.folder; })[0] || {}).name || ((P(f.p) || {}).name || 'Workspace');
    var tags = [f.type].concat(f.tags || []); if (folder && tags.indexOf(folder) < 0) tags.push(folder);
    var tab = function (k, l, n) { return '<button type="button" role="tab" id="fp-t-' + k + '" aria-selected="' + (fpTab === k) + '" aria-controls="fp-p" class="' + (fpTab === k ? 'is-on' : '') + '" data-fp="tab" data-k="' + k + '">' + l + (n ? ' <em>' + n + '</em>' : '') + '</button>'; };
    var pane;
    if (fpTab === 'details') {
      pane = '<dl class="fp-dl"><div><dt>Source</dt><dd>' + fSrcPill(f) + '</dd></div><div><dt>Tagged</dt><dd>' + tags.map(function (x) { return '<span class="badge b-purple">' + esc(x) + '</span>'; }).join(' ') + '</dd></div>' +
        '<div><dt>Folder</dt><dd>' + esc(folder) + '</dd></div><div><dt>Linked task</dt><dd>' + (t ? '<a class="fp-task" href="board.html?p=' + t.p + '">' + esc(t.title) + '</a> <span class="badge ' + ({ todo: 'b-grey', progress: 'b-purple', review: 'b-amber', done: 'b-green' }[t.status]) + '">' + STATUS[t.status].n + '</span> <button type="button" class="pl-link" data-fp="unlink">Unlink</button>' : '<span class="fp-mute">Not linked to a task</span>') + '</dd></div>' +
        '<div class="fp-wide"><dt>Shared with</dt><dd>' + stack(sh, 5, 28) + '<span class="fp-mute">' + sh.map(function (id) { return esc(M(id).name.split(' ')[0]); }).join(', ') + '</span></dd></div></dl>';
    } else if (fpTab === 'versions') {
      pane = '<ul class="fp-list">' + vs.map(function (x) { return '<li>' + avatar(x.by, 28) + '<span><b>v' + x.v + '</b> · ' + fWhen(x.ts) + ' · ' + esc(M(x.by).name.split(' ')[0]) + (x.note ? '<small>' + esc(x.note) + '</small>' : '') + '</span>' + (x.cur ? '<span class="badge b-green">Current</span>' : '<button type="button" class="pl-link" data-fp="restore" data-v="' + x.v + '">Restore</button>') + '</li>'; }).join('') + '</ul>';
    } else {
      pane = cm.length ? '<ul class="fp-list fp-cm">' + cm.map(function (c) { return '<li>' + avatar(c.by, 28) + '<span><b>' + esc(M(c.by).name.split(' ')[0]) + '</b> · ' + fWhen(c.ts) + '<small>' + esc(c.txt) + '</small></span></li>'; }).join('') + '</ul>' : '<p class="fp-mute fp-empty">No comments yet. Start the conversation below.</p>';
    }
    return '<div class="fp-head"><span class="fp-ico">' + fThumb(f) + '</span><div class="fp-ti"><h2>' + esc(f.name) + '</h2><p>' + f.size + ' · Added by ' + esc(M(f.by).name.split(' ')[0]) + ' · ' + fDate(f.ts) + '</p></div>' +
      '<div class="fp-tools"><button type="button" data-fp="download" aria-label="Download" title="Download">' + icon('export', 18) + '</button><button type="button" data-fp="link" aria-label="Copy link" title="Copy link">' + icon('link', 18) + '</button><button type="button" data-fp="more" aria-label="More actions" title="More">' + icon('more', 18) + '</button><button type="button" data-fp="close" id="fp-x" aria-label="Close preview" title="Close">' + icon('close', 18) + '</button></div></div>' +
      '<div class="fp-body"><div class="fp-prev">' + fThumb(f) + '</div>' +
      '<div class="fp-tabs" role="tablist">' + tab('details', 'Details') + tab('versions', 'Versions', vs.length) + tab('comments', 'Comments', cm.length) + '</div>' +
      '<div class="fp-pane" id="fp-p" role="tabpanel">' + pane + '</div></div>' +
      '<form class="fp-new" id="fp-form"><label class="sr" for="fp-cm">Add a comment</label><textarea id="fp-cm" rows="2" placeholder="Add a comment"></textarea><div><button type="submit" class="btn btn--line btn--sm">Comment</button><button type="button" class="btn btn--dark btn--sm" data-fp="attach">Attach to a task</button></div></form>';
  }
  function fpRender() { var f = fById(fpCur); if (!f) { fpClose(); return; } var keep = fpEl.querySelector('#fp-cm'), v = keep ? keep.value : ''; fpEl.innerHTML = fpHTML(f); fpEl.querySelector('#fp-cm').value = v; }
  function fpOpen(f) {
    fpLast = document.activeElement; fpCur = f.id; fpTab = 'details';
    if (!fpEl) {
      fpEl = document.createElement('aside'); fpEl.className = 'fp'; fpEl.setAttribute('role', 'dialog'); fpEl.setAttribute('aria-label', 'File preview');
      document.body.appendChild(fpEl);
      fpEl.addEventListener('click', fpClick); fpEl.addEventListener('submit', fpSubmit);
    }
    fpRender(); var x = fpEl.querySelector('#fp-x'); if (x) x.focus();
  }
  function fpSubmit(e) {
    e.preventDefault(); var f = fById(fpCur), ta = fpEl.querySelector('#fp-cm'), v = ta.value.trim();
    if (!v) { toast('Write a comment first.'); ta.focus(); return; }
    (fs.cm[f.id] = fs.cm[f.id] || []).push({ by: DATA.me, ts: Date.now(), txt: v }); ta.value = ''; saveFs(); fpTab = 'comments'; fpRender();
  }
  function fpClick(e) {
    var b = e.target.closest('[data-fp]'); if (!b) return; e.stopPropagation(); var a = b.getAttribute('data-fp'), f = fById(fpCur); if (!f) return;
    if (a === 'close') fpClose();
    else if (a === 'tab') { fpTab = b.getAttribute('data-k'); fpRender(); var t = fpEl.querySelector('#fp-t-' + fpTab); if (t) t.focus(); }
    else if (a === 'download') toast('Download needs the backend. In this demo only the file details are stored.');
    else if (a === 'link') { if (navigator.clipboard) navigator.clipboard.writeText('https://protask.space/files/' + f.id).then(function () {}, function () {}); toast('Link copied.'); }
    else if (a === 'more') fMenu(b, f);
    else if (a === 'restore') { var n = fVers(f)[0].v + 1, from = b.getAttribute('data-v'); (fs.vers[f.id] = fs.vers[f.id] || []).push({ v: n, by: DATA.me, ts: Date.now(), note: 'Restored from v' + from }); saveFs(); fpRender(); toast('Version v' + from + ' restored as v' + n + '.'); }
    else if (a === 'unlink') { fs.link[f.id] = ''; saveFs(); fpRender(); drawFiles(); toast('Task unlinked.'); }
    else if (a === 'attach') {
      var list = tasks.filter(function (x) { return x.p === f.p; }).slice(0, 8);
      var pop = openPop(b, '<div class="cap">Link to a task</div>' + (list.map(function (x) { return '<button type="button" data-tk="' + x.id + '">' + esc(x.title) + '</button>'; }).join('') || '<p class="fp-mute" style="padding:8px 10px">No task in this project.</p>'), { up: true, align: 'right' });
      pop.addEventListener('click', function (ev) { var k = ev.target.closest('[data-tk]'); if (!k) return; fs.link[f.id] = k.getAttribute('data-tk'); saveFs(); closePop(); fpRender(); drawFiles(); toast('Attached to the task.'); });
    }
  }
  document.addEventListener('keydown', function (e) { if (e.key === 'Escape' && fpEl && !popEl) fpClose(); });

  /* ---------- 7g. Connections ---------- */
  var KEY_CN = 'protask.conn.v1';
  var cn = { drive: { on: true, folders: [{ id: 'd1', name: 'Website Redesign', n: 12, sync: true }, { id: 'd2', name: 'Design assets', n: 8, sync: true }] }, dropbox: { on: false, folders: [] }, tools: { excel: false, word: false, ppt: false, pdf: true }, cfg: {}, sync: { keep: true, team: true, notify: false } };
  try { var _c = JSON.parse(localStorage.getItem(KEY_CN)); if (_c && _c.drive && _c.dropbox && _c.tools && _c.sync && Array.isArray(_c.drive.folders) && Array.isArray(_c.dropbox.folders)) cn = _c; } catch (e) {} cn.cfg = cn.cfg || {};
  function saveCn() { try { localStorage.setItem(KEY_CN, JSON.stringify(cn)); } catch (e) {} }
  var CPOOL = { drive: [['Website Redesign', 12], ['Design assets', 8], ['Sprint documents', 15], ['Brand kit', 6], ['Meeting notes', 21]], dropbox: [['Videos', 5], ['Client deliverables', 9], ['Research', 14], ['Archive', 31]] };
  var CNAME = { drive: 'Google Drive', dropbox: 'Dropbox' };
  var CTOOLS = [['excel', 'Excel', 'excel', 'Open and edit .xlsx files'], ['word', 'Word', 'word', 'Open and edit .docx files'], ['ppt', 'PowerPoint', 'powerpoint', 'Open and edit .pptx files'], ['pdf', 'PDF reader', 'acrobat', 'Read PDFs inside ProTask']];
  function cnLogo(k, s) { return '<img class="cn-logo" src="icons/brands/' + k + '.svg" width="' + s + '" height="' + s + '" alt="">'; }
  function sw(on, key, label) { return '<button type="button" class="tgl' + (on ? ' is-on' : '') + '" role="switch" aria-checked="' + !!on + '" aria-label="' + esc(label) + '" data-cn="' + key + '"><i></i></button>'; }
  function cnCard(k) {
    var c = cn[k], nm = CNAME[k], total = c.folders.reduce(function (a, f) { return a + f.n; }, 0);
    var head = '<div class="cn-h">' + cnLogo(k, 30) + '<h2>' + nm + '</h2><span class="badge ' + (c.on ? 'b-green' : 'b-grey') + '">' + (c.on ? 'Connected' : 'Not connected') + '</span></div>';
    if (!c.on) return '<section class="cn-card" aria-label="' + nm + '">' + head + '<p class="cn-mail">Connect to import and sync your ' + nm + ' files.</p><a class="btn btn--dark cn-big" href="connect.html?s=' + k + '">Connect ' + nm + '</a><p class="cn-note">We only read the folders you choose.</p></section>';
    return '<section class="cn-card" aria-label="' + nm + '">' + head + '<p class="cn-mail">ala.eddine@gmail.com<small>' + total + ' files synced</small></p><h3>Shared folders</h3><ul class="cn-fo">' +
      c.folders.map(function (f) { return '<li><span class="cn-fn">' + icon('folder', 18) + '<span>' + esc(f.name) + '<small>Synced ' + f.n + ' files</small></span></span>' + sw(f.sync, 'fsync:' + k + ':' + f.id, 'Sync ' + f.name) + '</li>'; }).join('') + '</ul>' +
      '<button type="button" class="cn-add" data-cn="add" data-src="' + k + '">' + icon('plus', 16) + 'Choose another folder</button>' +
      '<div class="cn-ft"><button type="button" class="pl-link" data-cn="syncnow" data-src="' + k + '">Sync now</button><a class="pl-link" href="connect.html?s=' + k + '">Settings</a><button type="button" class="cn-off" data-cn="disconnect" data-src="' + k + '">Disconnect</button></div></section>';
  }
  function renderConn() {
    pageEl.className = 'page page--files page--conn';
    var steps = [['Connect', 'Sign in to your account.'], ['Choose folders', 'Pick what ProTask may read.'], ['Work in one place', 'Files show up in Files and tasks.']];
    var tools = CTOOLS.map(function (t) { var on = cn.tools[t[0]]; return '<div class="cn-tool"><span class="cn-tl"><img src="icons/brands/' + t[2] + '.svg" width="26" height="26" alt=""></span><div><b>' + t[1] + '</b><small>' + (on ? 'Connected' : t[3]) + '</small></div><a class="btn btn--line btn--sm" href="connect.html?s=' + t[0] + '" aria-label="' + (on ? 'Manage ' : 'Connect ') + t[1] + '">' + (on ? 'Manage' : 'Connect') + '</a></div>'; }).join('');
    var set = [['keep', 'Keep files in sync', 'Changes in your sources reach ProTask automatically.'], ['team', 'Allow team members to see synced files', 'People on a project can open its synced files.'], ['notify', 'Notify me when a file changes', 'Get an inbox alert for updates on files you follow.']];
    pageEl.innerHTML = '<div class="fl-top"><div><span class="pl-eye fl-eye">Connections</span><h1>Connected sources</h1><p>Bring your existing files into ProTask and keep them in sync.</p></div><div class="pl-tools"><a class="btn btn--line" href="files.html">' + icon('folder', 18) + 'Back to files</a></div></div>' +
      '<ol class="cn-steps" aria-label="How it works">' + steps.map(function (s, i) { return '<li><i>' + (i + 1) + '</i><span><b>' + s[0] + '</b><small>' + s[1] + '</small></span></li>'; }).join('') + '</ol>' +
      '<div class="cn-grid">' + cnCard('drive') + cnCard('dropbox') +
      '<aside class="cn-card cn-perm"><h2>Your permissions</h2><ul><li>' + icon('check-circle', 18) + 'Read-only: ProTask never edits or deletes your originals.</li><li>' + icon('check-circle', 18) + 'Only the folders you choose are visible.</li><li>' + icon('check-circle', 18) + 'You can disconnect at any time.</li></ul><button type="button" class="pl-link" data-cn="privacy">Read the privacy note</button></aside></div>' +
      '<h2 class="cn-sec">Open files in your tools</h2><div class="cn-tools">' + tools + '</div>' +
      '<section class="cn-card cn-set" aria-label="Sync settings"><h2>Sync settings</h2>' + set.map(function (s) { return '<div class="cn-row"><span><b>' + s[1] + '</b><small>' + s[2] + '</small></span>' + sw(cn.sync[s[0]], 'set:' + s[0], s[1]) + '</div>'; }).join('') + '</section>';
  }
  function cnPick(src, add) {
    var have = cn[src].folders.map(function (f) { return f.name; }), pool = CPOOL[src].filter(function (p) { return have.indexOf(p[0]) < 0; });
    if (!pool.length) { toast('All demo folders are already connected.'); return; }
    var m = modalShell('m-conn', (add ? 'Add a folder from ' : 'Connect ') + CNAME[src], 'Choose the folders ProTask may read. Nothing is copied or changed in your account.',
      '<form novalidate><div class="cn-pick">' + pool.map(function (p, i) { return '<label><input type="checkbox" value="' + i + '"' + (!add && i === 0 ? ' checked' : '') + '><span>' + icon('folder', 18) + esc(p[0]) + '</span><small>' + p[1] + ' files</small></label>'; }).join('') + '</div><span class="msg-e cn-err" role="alert"></span><div class="foot"><button type="button" class="btn btn--line" data-close="1">Cancel</button><button type="submit" class="btn btn--dark">' + (add ? 'Add folders' : 'Connect') + '</button></div></form>');
    m.addEventListener('click', function (e) { if (e.target.closest('[data-close]')) closeOverlay(); });
    m.querySelector('form').addEventListener('submit', function (e) {
      e.preventDefault(); var sel = $$('input:checked', m).map(function (i) { return pool[+i.value]; }), er = $('.cn-err', m);
      if (!sel.length) { er.textContent = 'Choose at least one folder to continue.'; er.style.display = 'block'; return; }
      sel.forEach(function (p) { cn[src].folders.push({ id: 'c' + Date.now() + p[0].length, name: p[0], n: p[1], sync: true }); });
      cn[src].on = true; saveCn(); closeOverlay(); renderConn(); toast(add ? sel.length + ' folder' + (sel.length > 1 ? 's' : '') + ' added.' : CNAME[src] + ' connected (demo account).');
    });
    openOverlay(m, 'input');
  }
  function cnOff(src) {
    var m = modalShell('m-cnoff', 'Disconnect ' + CNAME[src] + '?', 'ProTask stops syncing. Files already in ProTask stay where they are, and your originals are not touched.',
      '<div class="foot"><button type="button" class="btn btn--line" data-close="1">Keep connected</button><button type="button" class="btn btn--dark cn-danger" data-go="1">Disconnect</button></div>');
    m.addEventListener('click', function (e) {
      if (e.target.closest('[data-close]')) closeOverlay();
      else if (e.target.closest('[data-go]')) { cn[src] = { on: false, folders: [] }; saveCn(); closeOverlay(); renderConn(); toast(CNAME[src] + ' disconnected.'); }
    });
    openOverlay(m, '[data-close]');
  }
  document.addEventListener('click', function (e) {
    if (ctx.page !== 'connections') return;
    var b = e.target.closest('[data-cn]'); if (!b) return; var a = b.getAttribute('data-cn'), src = b.getAttribute('data-src');
    if (a === 'connect') cnPick(src, false);
    else if (a === 'add') cnPick(src, true);
    else if (a === 'disconnect') cnOff(src);
    else if (a === 'syncnow') toast(CNAME[src] + ' is up to date (demo).');
    else if (a === 'privacy') {
      var m = modalShell('m-priv', 'Privacy note', 'ProTask asks for read-only access to the folders you pick. It stores file names, sizes and dates so your team can find them. You can disconnect at any time and ask us to delete this index.', '<div class="foot"><button type="button" class="btn btn--dark" data-close="1">Got it</button></div>');
      m.addEventListener('click', function (ev) { if (ev.target.closest('[data-close]')) closeOverlay(); }); openOverlay(m, '[data-close]');
    } else {
      var p = a.split(':'), on;
      if (p[0] === 'fsync') { var f = cn[p[1]].folders.filter(function (x) { return x.id === p[2]; })[0]; if (f) f.sync = !f.sync; }
      else if (p[0] === 'tool') { cn.tools[p[1]] = !cn.tools[p[1]]; }
      else if (p[0] === 'set') { cn.sync[p[1]] = !cn.sync[p[1]]; }
      saveCn(); var y = window.scrollY, h = b.getAttribute('data-cn'); renderConn(); var nb = $('[data-cn="' + h + '"]'); if (nb) nb.focus();
    }
  });

  /* ---------- 7h. Connect wizard ---------- */
  var WZ = {
    drive: { n: 'Google Drive', img: 'drive', kind: 'src', host: 'Google', acct: 'Google account email', can: ['See file names, sizes and dates in the folders you choose', 'Open those files from ProTask'], never: ['Edit, move or delete your files', 'Look at folders you did not choose'] },
    dropbox: { n: 'Dropbox', img: 'dropbox', kind: 'src', host: 'Dropbox', acct: 'Dropbox account email', can: ['See file names, sizes and dates in the folders you choose', 'Open those files from ProTask'], never: ['Edit, move or delete your files', 'Look at folders you did not choose'] },
    excel: { n: 'Excel', img: 'excel', kind: 'app', host: 'Microsoft', acct: 'Microsoft account email', exts: ['.xlsx', '.xls', '.csv'], what: 'spreadsheets', can: ['Open spreadsheets from the Files page', 'Save your changes back to the same file'], never: ['Change a file before you press Save', 'Share a file with people outside the project'] },
    word: { n: 'Word', img: 'word', kind: 'app', host: 'Microsoft', acct: 'Microsoft account email', exts: ['.docx', '.doc'], what: 'documents', can: ['Open documents from the Files page', 'Save your changes back to the same file'], never: ['Change a file before you press Save', 'Share a file with people outside the project'] },
    ppt: { n: 'PowerPoint', img: 'powerpoint', kind: 'app', host: 'Microsoft', acct: 'Microsoft account email', exts: ['.pptx', '.ppt'], what: 'presentations', can: ['Open presentations from the Files page', 'Save your changes back to the same file'], never: ['Change a file before you press Save', 'Share a file with people outside the project'] },
    pdf: { n: 'PDF reader', img: 'acrobat', kind: 'pdf', host: 'ProTask', exts: ['.pdf'], what: 'PDF files', can: ['Read PDFs without leaving ProTask', 'Search the text and jump between pages'], never: ['Send your PDFs to another service', 'Change the original file'] }
  };
  var wz = null;
  function wzOn(k) { return k === 'drive' || k === 'dropbox' ? !!cn[k].on : !!cn.tools[k]; }
  function wzImg(k, s) { return '<img class="wz-logo" src="icons/brands/' + WZ[k].img + '.svg" width="' + s + '" height="' + s + '" alt="">'; }
  function wzOk(step) {
    var d = WZ[wz.k], er = '';
    if (step === 1 && d.kind !== 'pdf') { if (!wz.email.trim()) er = 'Enter the email of your ' + d.host + ' account.'; else if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(wz.email.trim())) er = 'Check the email format, for example name@company.com.'; }
    if (step === 2 && d.kind === 'src' && !Object.keys(wz.sel).some(function (x) { return wz.sel[x]; })) er = 'Choose at least one folder to continue.';
    if (step === 2 && d.kind === 'app' && !wz.types.length) er = 'Choose at least one file type.';
    return er;
  }
  function wzErr(msg) { var e = $('.wz-err'); if (e) { e.textContent = msg; e.style.display = msg ? 'block' : 'none'; } var i = $('#wz-email'); if (i && wz.step === 1) i.closest('.fld').classList.toggle('err', !!msg); }
  function wzBody() {
    var d = WZ[wz.k], h = '', li = function (a, c) { return a.map(function (x) { return '<li>' + icon(c, 18) + x + '</li>'; }).join(''); };
    if (wz.step === 1) {
      h = '<h2>Connect ' + d.n + '</h2><p class="wz-lead">' + (d.kind === 'src' ? 'ProTask asks ' + d.host + ' for read-only access. You choose the folders next.' : d.kind === 'app' ? 'Link your ' + d.host + ' account so ' + d.what + ' open in ' + d.n + '.' : 'The reader is built into ProTask. Nothing leaves your workspace.') + '</p>' +
        '<div class="wz-two"><div><h3>ProTask can</h3><ul class="wz-ul ok">' + li(d.can, 'check-circle') + '</ul></div><div><h3>ProTask never will</h3><ul class="wz-ul no">' + li(d.never, 'close') + '</ul></div></div>';
      if (d.kind !== 'pdf') h += '<div class="fld"><label for="wz-email">' + d.acct + '</label><input id="wz-email" type="email" autocomplete="off" value="' + esc(wz.email) + '" placeholder="name@company.com"><span class="msg-e wz-err" role="alert"></span><small class="wz-hint">Demo sign-in: no password is asked here.</small></div>';
    } else if (wz.step === 2) {
      if (d.kind === 'src') {
        h = '<h2>Choose folders</h2><p class="wz-lead">ProTask reads only what you tick. You can change this later.</p><div class="cn-pick">' + CPOOL[wz.k].map(function (p) { return '<label><input type="checkbox" data-wz="folder" value="' + esc(p[0]) + '"' + (wz.sel[p[0]] ? ' checked' : '') + '><span>' + icon('folder', 18) + esc(p[0]) + '</span><small>' + p[1] + ' files</small></label>'; }).join('') + '</div><span class="msg-e wz-err" role="alert"></span>';
      } else if (d.kind === 'app') {
        var md = [['preview', 'In ProTask preview', 'Read-only, opens instantly.'], ['browser', 'In ' + d.n + ' for the web', 'Edit in the browser with your ' + d.host + ' account.'], ['desktop', 'In the desktop app', 'Opens the file on your computer.']];
        h = '<h2>How should files open?</h2><p class="wz-lead">Pick a default. You can still choose another way from a file.</p><div class="cn-pick">' + md.map(function (m) { return '<label><input type="radio" name="mode" data-wz="mode" value="' + m[0] + '"' + (wz.mode === m[0] ? ' checked' : '') + '><span><b>' + m[1] + '</b></span><small>' + m[2] + '</small></label>'; }).join('') + '</div>' +
          '<h3>File types</h3><div class="wz-chips">' + d.exts.map(function (x) { return '<label class="wz-chip"><input type="checkbox" data-wz="type" value="' + x + '"' + (wz.types.indexOf(x) > -1 ? ' checked' : '') + '><span>' + x + '</span></label>'; }).join('') + '</div><span class="msg-e wz-err" role="alert"></span>';
      } else {
        var vw = [['width', 'Fit to width'], ['page', 'Fit whole page'], ['two', 'Two pages side by side']];
        h = '<h2>Reader options</h2><p class="wz-lead">Choose how PDFs look when they open.</p><div class="cn-pick">' + vw.map(function (m) { return '<label><input type="radio" name="view" data-wz="view" value="' + m[0] + '"' + (wz.view === m[0] ? ' checked' : '') + '><span><b>' + m[1] + '</b></span></label>'; }).join('') + '</div>' +
          '<div class="cn-row"><span><b>Remember the last page</b><small>Reopen a PDF where you stopped.</small></span><input type="checkbox" class="wz-ck" data-wz="remember"' + (wz.remember ? ' checked' : '') + ' aria-label="Remember the last page"></div>' +
          '<div class="cn-row"><span><b>Open PDFs from Files in the reader</b><small>Clicking a PDF opens it here.</small></span><input type="checkbox" class="wz-ck" data-wz="open"' + (wz.open ? ' checked' : '') + ' aria-label="Open PDFs from Files in the reader"></div>';
      }
    } else if (wz.step === 3) {
      if (d.kind === 'src') {
        var st = [['keep', 'Keep files in sync', 'Changes reach ProTask automatically.'], ['team', 'Allow team members to see synced files', 'People on a project can open its files.'], ['notify', 'Notify me when a file changes', 'Get an inbox alert for files you follow.']];
        h = '<h2>Sync settings</h2><p class="wz-lead">These apply to all connected sources.</p>' + st.map(function (s) { return '<div class="cn-row"><span><b>' + s[1] + '</b><small>' + s[2] + '</small></span>' + sw(wz.sync[s[0]], 'wz:' + s[0], s[1]).replace('data-cn=', 'data-wz=') + '</div>'; }).join('');
      } else {
        h = '<h2>Who can use ' + d.n + '?</h2><p class="wz-lead">Control who on your team gets this connection.</p><div class="cn-pick">' + [['team', 'Everyone on the team'], ['me', 'Only me']].map(function (m) { return '<label><input type="radio" name="who" data-wz="who" value="' + m[0] + '"' + (wz.who === m[0] ? ' checked' : '') + '><span><b>' + m[1] + '</b></span></label>'; }).join('') + '</div>' +
          (d.kind === 'app' ? '<div class="cn-row"><span><b>Notify me when someone edits a file I follow</b><small>Alerts arrive in your inbox.</small></span><input type="checkbox" class="wz-ck" data-wz="notify"' + (wz.notify ? ' checked' : '') + ' aria-label="Notify me about edits"></div>' : '');
      }
    } else {
      var sm = d.kind === 'src' ? Object.keys(wz.sel).filter(function (x) { return wz.sel[x]; }).length + ' folder' + (Object.keys(wz.sel).filter(function (x) { return wz.sel[x]; }).length === 1 ? '' : 's') + ' connected' : d.kind === 'app' ? wz.types.join(', ') + ' open ' + ({ preview: 'in ProTask preview', browser: 'in ' + d.n + ' for the web', desktop: 'in the desktop app' }[wz.mode]) : 'PDFs open in the built-in reader';
      h = '<div class="wz-done"><span class="wz-ok">' + icon('check', 28) + '</span><h2>' + d.n + ' is ' + (wz.on ? 'updated' : 'connected') + '</h2><p class="wz-lead">' + esc(sm) + '.</p><div class="wz-act"><a class="btn btn--dark" href="connections.html">Go to Connections</a><a class="btn btn--line" href="files.html">Open Files</a></div></div>';
    }
    return h;
  }
  function wzHTML() {
    var d = WZ[wz.k], steps = ['Authorize', 'Choose', 'Settings', 'Done'];
    var last = wz.step === 3, h = '<div class="fl-top"><div><span class="pl-eye fl-eye">' + (wz.on ? 'Manage' : 'Connect') + '</span><h1>' + d.n + '</h1></div><a class="btn btn--line" href="connections.html">Back to connections</a></div>' +
      '<div class="wz"><ol class="wz-steps" aria-label="Steps">' + steps.map(function (s, i) { var n = i + 1; return '<li' + (n === wz.step ? ' aria-current="step"' : '') + ' class="' + (n < wz.step ? 'is-done' : n === wz.step ? 'is-on' : '') + '"><i>' + (n < wz.step ? icon('check', 14) : n) + '</i><span>' + s + '</span></li>'; }).join('') + '</ol>' +
      '<div class="wz-card"><div class="wz-top">' + wzImg(wz.k, 56) + '</div><div id="wz-b">' + wzBody() + '</div>';
    if (wz.step < 4) h += '<div class="wz-ft">' + (wz.on ? '<button type="button" class="cn-off" data-wz="off">Disconnect</button>' : '<span></span>') + '<span class="wz-btns">' + (wz.step > (wz.on ? 2 : 1) ? '<button type="button" class="btn btn--line" data-wz="back">Back</button>' : '') + '<button type="button" class="btn btn--dark" data-wz="next">' + (wz.step === 1 ? 'Continue to ' + d.n : last ? (wz.on ? 'Save changes' : 'Connect ' + d.n) : 'Continue') + '</button></span></div>';
    return h + '</div></div>';
  }
  function renderConnect() {
    var k = qs.get('s'); if (!WZ[k]) { location.replace('connections.html'); return; }
    if (!wz) {
      var on = wzOn(k), cf = (cn.cfg || {})[k] || {}, d = WZ[k];
      wz = { k: k, on: on, step: on ? 2 : (d.kind === 'pdf' ? 1 : 1), email: 'ala.eddine@gmail.com', sel: {}, mode: cf.mode || 'preview', types: cf.types || (d.exts || []).slice(), view: cf.view || 'width', remember: cf.remember !== false, open: cf.open !== false, who: cf.who || 'team', notify: !!cf.notify, sync: { keep: cn.sync.keep, team: cn.sync.team, notify: cn.sync.notify } };
      if (d.kind === 'src') { CPOOL[k].forEach(function (p) { wz.sel[p[0]] = cn[k].folders.some(function (f) { return f.name === p[0]; }); }); if (!on) wz.sel[CPOOL[k][0][0]] = true; }
    }
    pageEl.className = 'page page--files page--wz'; pageEl.innerHTML = wzHTML();
  }
  function wzGo(step) { wz.step = step; pageEl.innerHTML = wzHTML(); var h = $('#wz-b h2'); if (h) { h.setAttribute('tabindex', '-1'); h.focus(); } window.scrollTo(0, 0); }
  function wzApply() {
    var d = WZ[wz.k], k = wz.k; cn.cfg = cn.cfg || {};
    if (d.kind === 'src') {
      var old = cn[k].folders, nf = [];
      CPOOL[k].forEach(function (p) { if (wz.sel[p[0]]) { var o = old.filter(function (f) { return f.name === p[0]; })[0]; nf.push(o || { id: 'c' + p[0].length + p[1], name: p[0], n: p[1], sync: true }); } });
      cn[k] = { on: true, folders: nf }; cn.sync = { keep: !!wz.sync.keep, team: !!wz.sync.team, notify: !!wz.sync.notify };
    } else {
      cn.tools[k] = true; cn.cfg[k] = d.kind === 'pdf' ? { view: wz.view, remember: wz.remember, open: wz.open, who: wz.who } : { mode: wz.mode, types: wz.types, who: wz.who, notify: wz.notify };
    }
    saveCn();
  }
  function wzOff() {
    var d = WZ[wz.k];
    var m = modalShell('m-wzoff', 'Disconnect ' + d.n + '?', d.kind === 'src' ? 'ProTask stops syncing. Files already in ProTask stay where they are, and your originals are not touched.' : 'Files will no longer open in ' + d.n + ' from ProTask. Your files are not changed.',
      '<div class="foot"><button type="button" class="btn btn--line" data-close="1">Keep connected</button><button type="button" class="btn btn--dark cn-danger" data-go="1">Disconnect</button></div>');
    m.addEventListener('click', function (e) {
      if (e.target.closest('[data-close]')) closeOverlay();
      else if (e.target.closest('[data-go]')) { if (d.kind === 'src') cn[wz.k] = { on: false, folders: [] }; else { cn.tools[wz.k] = false; if (cn.cfg) delete cn.cfg[wz.k]; } saveCn(); location.href = 'connections.html'; }
    });
    openOverlay(m, '[data-close]');
  }
  document.addEventListener('click', function (e) {
    if (ctx.page !== 'connect' || !wz) return;
    var b = e.target.closest('[data-wz]'); if (!b) return; var a = b.getAttribute('data-wz');
    if (a === 'next') {
      var er = wzOk(wz.step); if (er) { wzErr(er); var f = $('#wz-email'); if (f && wz.step === 1) f.focus(); return; }
      if (wz.step === 3) { wzApply(); wzGo(4); } else wzGo(wz.step + 1);
    } else if (a === 'back') wzGo(wz.step - 1);
    else if (a === 'off') wzOff();
    else if (a.indexOf('wz:') === 0 || /^(keep|team|notify)$/.test(a)) { /* handled below */ }
  });
  document.addEventListener('click', function (e) {
    if (ctx.page !== 'connect' || !wz) return;
    var b = e.target.closest('.tgl[data-wz]'); if (!b) return; var k = b.getAttribute('data-wz').replace('wz:', ''); wz.sync[k] = !wz.sync[k];
    b.classList.toggle('is-on', wz.sync[k]); b.setAttribute('aria-checked', String(!!wz.sync[k]));
  });
  document.addEventListener('change', function (e) {
    if (ctx.page !== 'connect' || !wz) return; var t = e.target, a = t.getAttribute && t.getAttribute('data-wz'); if (!a || t.classList.contains('tgl')) return;
    if (a === 'folder') wz.sel[t.value] = t.checked;
    else if (a === 'type') { var i = wz.types.indexOf(t.value); if (t.checked && i < 0) wz.types.push(t.value); if (!t.checked && i > -1) wz.types.splice(i, 1); }
    else if (a === 'mode' || a === 'view' || a === 'who') wz[a] = t.value;
    else if (a === 'remember' || a === 'open' || a === 'notify') wz[a] = t.checked;
    wzErr('');
  });
  document.addEventListener('input', function (e) { if (ctx.page === 'connect' && wz && e.target.id === 'wz-email') { wz.email = e.target.value; if (!wzOk(1)) wzErr(''); } });
  document.addEventListener('focusout', function (e) { if (ctx.page === 'connect' && wz && e.target.id === 'wz-email') wzErr(wzOk(1)); });

  /* ---------- 7i. Upload page ---------- */
  var UPEXT = ['pdf', 'png', 'jpg', 'jpeg', 'gif', 'webp', 'svg', 'docx', 'doc', 'xlsx', 'xls', 'csv', 'pptx', 'ppt', 'mp4', 'mov', 'fig', 'txt'];
  var UPMAX = 200e6, UPN = 20;
  var UPDRIVE = [['Sprint-3-notes.docx', 420e3], ['Wireframes.fig', 3.1e6], ['Budget-v2.xlsx', 860e3], ['Kickoff-deck.pptx', 5.4e6], ['Logo-pack.png', 1.8e6]];
  var up = { p: 'p1', items: [], sel: null, n: 0, timer: null, tagEdit: false };
  function upSplit(n) { var i = n.lastIndexOf('.'); return i > 0 ? [n.slice(0, i), n.slice(i)] : [n, '']; }
  function upProj() { return P(up.p) || DATA.projects[0]; }
  function upItem(id) { return up.items.filter(function (x) { return x.id === id; })[0]; }
  function upGood() { return up.items.filter(function (x) { return !x.err; }); }
  function upAdd(files) {
    var used = fUsed() + upGood().reduce(function (a, x) { return a + x.size; }, 0), skipped = 0;
    files.forEach(function (f) {
      if (up.items.length >= UPN) { skipped++; return; }
      var sp = upSplit(f.name), ext = sp[1].slice(1).toLowerCase(), k = fKind(f.name), err = '';
      if (UPEXT.indexOf(ext) < 0) err = 'This type is not supported. Use PDF, PNG, DOCX, XLSX, PPTX, MP4 or similar.';
      else if (f.size > UPMAX) err = 'This file is over 200 MB. Choose a smaller one.';
      else if (used + f.size > DATA.storage.totalGB * 1e9) err = 'Not enough storage left for this file.';
      else used += f.size;
      up.items.push({ id: 'q' + (++up.n), name: sp[0], ext: sp[1], size: f.size, pct: err ? 0 : (f.drive ? 100 : 0), err: err, src: f.drive ? 'drive' : 'protask', folder: qs.get('folder') && DATA.fileFolders.some(function (x) { return x.id === qs.get('folder'); }) ? qs.get('folder') : '', tags: [], task: '', vis: 'project', kind: k[0], type: k[1] });
    });
    if (skipped) toast('Only ' + UPN + ' files at a time. ' + skipped + ' not added.');
    if (!up.sel || !upItem(up.sel) || upItem(up.sel).err) { var g = upGood()[0] || up.items[0]; up.sel = g ? g.id : null; }
    upTick(); drawUp();
  }
  function upTick() {
    if (up.timer) return;
    up.timer = setInterval(function () {
      var busy = false;
      up.items.forEach(function (it) { if (!it.err && it.pct < 100) { it.pct = Math.min(100, it.pct + Math.max(2, Math.round((6 + Math.random() * 12) * (5e6 / (it.size + 5e6))))); busy = true; } });
      upLive(); if (!busy) { clearInterval(up.timer); up.timer = null; }
    }, 250);
  }
  function upStatus(it) { return fBytes(it.size) + ' · ' + (it.pct >= 100 ? 'Ready' : 'Uploading ' + it.pct + '%'); }
  function upLive() {
    up.items.forEach(function (it) {
      var r = $('[data-row="' + it.id + '"]'); if (!r || it.err) return;
      var b = r.querySelector('.up-bar i'), s = r.querySelector('.up-st'), w = r.querySelector('.up-bar');
      if (b) b.style.width = it.pct + '%'; if (s) s.textContent = upStatus(it); if (w) w.setAttribute('aria-valuenow', it.pct);
    });
    upFoot();
  }
  function upFoot() {
    var g = upGood(), busy = g.filter(function (x) { return x.pct < 100; }).length, b = $('#up-go'), h = $('#up-hint');
    if (b) { b.textContent = 'Upload ' + g.length + ' file' + (g.length === 1 ? '' : 's'); b.disabled = !g.length || busy > 0; }
    if (h) h.textContent = !up.items.length ? 'Add at least one file to continue.' : !g.length ? 'Remove the files with errors, or add new ones.' : busy ? 'Waiting for ' + busy + ' file' + (busy > 1 ? 's' : '') + ' to finish…' : '';
  }
  function upQueue() {
    return '<ul class="up-q" aria-label="Files to upload">' + up.items.map(function (it) {
      return '<li class="up-row' + (up.sel === it.id ? ' is-sel' : '') + (it.err ? ' is-err' : '') + '" data-row="' + it.id + '"><button type="button" class="up-main" data-up="sel" data-id="' + it.id + '" aria-label="Edit details of ' + esc(it.name + it.ext) + '"' + (up.sel === it.id ? ' aria-current="true"' : '') + '><span class="up-th">' + fThumb({ name: it.name + it.ext, kind: it.kind }) + '</span><span class="up-nm"><b>' + esc(it.name + it.ext) + '</b>' +
        (it.err ? '<small class="up-e">' + icon('warning', 14) + esc(it.err) + '</small>' : '<small class="up-st">' + upStatus(it) + '</small><span class="up-bar" role="progressbar" aria-valuemin="0" aria-valuemax="100" aria-valuenow="' + it.pct + '" aria-label="Upload progress"><i style="width:' + it.pct + '%"></i></span>') + '</span></button>' +
        '<button type="button" class="up-x" data-up="rm" data-id="' + it.id + '" aria-label="Remove ' + esc(it.name + it.ext) + '" title="Remove">' + icon('close', 18) + '</button></li>';
    }).join('') + '</ul>';
  }
  function upDetails() {
    var it = up.sel && upItem(up.sel); if (!it || it.err) return '';
    var tl = tasks.filter(function (t) { return t.p === up.p; }), t = it.task ? taskById(it.task) : null;
    var bad = it.name.trim() ? '' : ' err';
    return '<section class="up-det" aria-label="File details"><div class="up-dh"><h2>File details</h2>' + (up.items.length > 1 ? '<button type="button" class="pl-link" data-up="all">Apply folder and visibility to all files</button>' : '') + '</div>' +
      '<div class="up-f' + bad + ' fld"><label for="up-name">Name</label><div class="up-nf"><input id="up-name" value="' + esc(it.name) + '" maxlength="80" autocomplete="off">' + (it.ext ? '<span>' + esc(it.ext) + '</span>' : '') + '</div><span class="msg-e" role="alert">' + (bad ? 'Give the file a name.' : '') + '</span></div>' +
      '<div class="up-f"><label for="up-folder">Folder</label><select id="up-folder"><option value="">No folder</option>' + DATA.fileFolders.map(function (f) { return '<option value="' + f.id + '"' + (it.folder === f.id ? ' selected' : '') + '>' + esc(f.name) + '</option>'; }).join('') + '</select></div>' +
      '<div class="up-f"><span class="up-l" id="up-tl">Tags</span><div class="up-tags" aria-labelledby="up-tl">' + it.tags.map(function (g, i) { return '<span class="up-tag">' + esc(g) + '<button type="button" data-up="deltag" data-i="' + i + '" aria-label="Remove tag ' + esc(g) + '">' + icon('close', 12) + '</button></span>'; }).join('') +
        (up.tagEdit ? '<input id="up-tin" class="up-tin" maxlength="24" placeholder="New tag" aria-label="New tag">' : (it.tags.length < 5 ? '<button type="button" class="up-add" data-up="addtag" aria-label="Add a tag">' + icon('plus', 16) + '</button>' : '')) + '</div></div>' +
      '<div class="up-f"><label for="up-task">Linked task</label><div class="up-tk"><select id="up-task"><option value="">No task</option>' + tl.map(function (x) { return '<option value="' + x.id + '"' + (it.task === x.id ? ' selected' : '') + '>' + esc(x.title) + '</option>'; }).join('') + '</select>' + (t ? '<span class="badge ' + ({ todo: 'b-grey', progress: 'b-purple', review: 'b-amber', done: 'b-green' }[t.status]) + '">' + STATUS[t.status].n + '</span>' : '') + '</div></div>' +
      '<div class="up-f"><span class="up-l" id="up-vl">Visibility</span><div class="up-vis" role="radiogroup" aria-labelledby="up-vl"><label><input type="radio" name="vis" value="project"' + (it.vis === 'project' ? ' checked' : '') + '>Project members</label><label><input type="radio" name="vis" value="me"' + (it.vis === 'me' ? ' checked' : '') + '>Only me</label></div></div></section>';
  }
  function drawUp() {
    var box = $('#up-res'); if (!box) return;
    box.innerHTML = (up.items.length ? upQueue() : '') + upDetails();
    upFoot();
    if (up.tagEdit) { var ti = $('#up-tin'); if (ti) ti.focus(); }
  }
  function renderUpload() {
    pageEl.className = 'page page--files page--up';
    var p = qs.get('p'); if (p && P(p)) up.p = p;
    pageEl.innerHTML = '<div class="fl-top"><div><span class="pl-eye fl-eye">Upload</span><h1>Add files to <button type="button" class="up-proj" data-up="proj" aria-haspopup="menu" aria-label="Change project">' + esc(upProj().name) + icon('down', 20) + '</button></h1><p>Upload directly, or pull a file from a connected source.</p></div></div>' +
      '<div class="up-drop" id="up-drop"><span class="up-ic"><svg width="30" height="30" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 16V4M7 9l5-5 5 5M4 16v3a1 1 0 0 0 1 1h14a1 1 0 0 0 1-1v-3"/></svg></span><h2>Drop your files here</h2><p>or click to browse: PDF, PNG, DOCX, XLSX, MP4 up to 200 MB</p><div class="up-btns"><button type="button" class="btn btn--line" data-up="browse">' + icon('folder', 18) + 'Browse files</button><button type="button" class="btn btn--line" data-up="drive"><img src="icons/brands/drive.svg" width="18" height="18" alt="">Choose from Drive</button></div><input type="file" id="up-in" multiple hidden accept=".' + UPEXT.join(',.') + '"></div>' +
      '<div id="up-res"></div><div class="up-foot"><button type="button" class="btn btn--line" data-up="cancel">Cancel</button><span class="up-hint" id="up-hint" aria-live="polite"></span><button type="button" class="btn btn--dark" id="up-go" data-up="go" disabled>Upload 0 files</button></div>';
    drawUp();
  }
  function upDrive() {
    var on = cn.drive.on, m = modalShell('m-updr', 'Choose from Google Drive', on ? 'Pick files from your connected folders. Nothing is moved or changed in Drive.' : 'Connect Google Drive first, then you can pick files here.',
      on ? '<form novalidate><div class="cn-pick">' + UPDRIVE.map(function (f, i) { return '<label><input type="checkbox" value="' + i + '"><span>' + icon('drive', 18) + esc(f[0]) + '</span><small>' + fBytes(f[1]) + '</small></label>'; }).join('') + '</div><span class="msg-e cn-err" role="alert"></span><div class="foot"><button type="button" class="btn btn--line" data-close="1">Cancel</button><button type="submit" class="btn btn--dark">Add files</button></div></form>' :
        '<div class="foot"><button type="button" class="btn btn--line" data-close="1">Not now</button><a class="btn btn--dark" href="connect.html?s=drive">Connect Google Drive</a></div>');
    m.addEventListener('click', function (e) { if (e.target.closest('[data-close]')) closeOverlay(); });
    var fm = m.querySelector('form');
    if (fm) fm.addEventListener('submit', function (e) {
      e.preventDefault(); var sel = $$('input:checked', m), er = $('.cn-err', m);
      if (!sel.length) { er.textContent = 'Choose at least one file to continue.'; er.style.display = 'block'; return; }
      closeOverlay(); upAdd(sel.map(function (i) { var f = UPDRIVE[+i.value]; return { name: f[0], size: f[1], drive: 1 }; }));
    });
    openOverlay(m, 'input,a');
  }
  function upCommit() {
    var bad = upGood().filter(function (x) { return !x.name.trim(); })[0];
    if (bad) { up.sel = bad.id; drawUp(); var n = $('#up-name'); if (n) n.focus(); return; }
    var good = upGood(), proj = upProj(), ids = [];
    good.slice().reverse().forEach(function (it) {
      fs.n++; var id = 'u' + Date.now() + '_' + fs.n; ids.push(id);
      fs.added.unshift({ id: id, name: it.name.trim() + it.ext, type: it.type, kind: it.kind, by: DATA.me, p: up.p, size: fBytes(it.size), bytes: it.size, when: 'Just now', ago: 0, source: it.src === 'drive' ? 'Google Drive' : 'ProTask', src: it.src, tid: it.task || null, folder: it.folder || null, who: it.vis === 'me' ? [DATA.me] : proj.members.slice(), tags: it.tags.slice(), ts: Date.now() });
    });
    up.done = true; saveFs(); try { sessionStorage.setItem('protask.files.toast', good.length + ' file' + (good.length === 1 ? '' : 's') + ' added to ' + proj.name + '.'); } catch (e) {}
    location.href = good.length === 1 ? 'files.html?f=' + ids[0] : 'files.html?p=' + up.p;
  }
  function upCancel() {
    if (!up.items.length) { location.href = 'files.html'; return; }
    var m = modalShell('m-upc', 'Discard ' + up.items.length + ' file' + (up.items.length === 1 ? '' : 's') + '?', 'The files in this list will not be added to ProTask.', '<div class="foot"><button type="button" class="btn btn--line" data-close="1">Keep editing</button><button type="button" class="btn btn--dark cn-danger" data-go="1">Discard files</button></div>');
    m.addEventListener('click', function (e) { if (e.target.closest('[data-close]')) closeOverlay(); else if (e.target.closest('[data-go]')) location.href = 'files.html'; });
    openOverlay(m, '[data-close]');
  }
  function upTagAdd(v) {
    var it = upItem(up.sel); v = (v || '').trim(); up.tagEdit = false;
    if (it && v && it.tags.length < 5 && !it.tags.some(function (x) { return x.toLowerCase() === v.toLowerCase(); })) it.tags.push(v);
    drawUp(); var a = $('.up-add'); if (a) a.focus();
  }
  document.addEventListener('click', function (e) {
    if (ctx.page !== 'upload') return;
    var b = e.target.closest('[data-up]');
    if (!b) { if (e.target.closest('#up-drop') && !e.target.closest('button,a,input')) $('#up-in').click(); return; }
    var a = b.getAttribute('data-up'), id = b.getAttribute('data-id');
    if (a === 'browse') $('#up-in').click();
    else if (a === 'drive') upDrive();
    else if (a === 'sel') { up.sel = id; up.tagEdit = false; drawUp(); }
    else if (a === 'rm') { up.items = up.items.filter(function (x) { return x.id !== id; }); if (up.sel === id) { var g = upGood()[0] || up.items[0]; up.sel = g ? g.id : null; } up.tagEdit = false; drawUp(); }
    else if (a === 'addtag') { up.tagEdit = true; drawUp(); }
    else if (a === 'deltag') { var it = upItem(up.sel); if (it) it.tags.splice(+b.getAttribute('data-i'), 1); drawUp(); }
    else if (a === 'all') { var s = upItem(up.sel); up.items.forEach(function (x) { x.folder = s.folder; x.vis = s.vis; }); toast('Folder and visibility applied to all files.'); }
    else if (a === 'go') upCommit();
    else if (a === 'cancel') upCancel();
    else if (a === 'proj') {
      e.stopPropagation();
      var pop = openPop(b, DATA.projects.map(function (p) { return '<button type="button" data-pj="' + p.id + '"' + (p.id === up.p ? ' class="is-on"' : '') + '><i class="pn-dot" style="background:' + p.color + '"></i>' + esc(p.name) + '</button>'; }).join(''));
      pop.addEventListener('click', function (ev) { var k = ev.target.closest('[data-pj]'); if (!k) return; up.p = k.getAttribute('data-pj'); up.items.forEach(function (x) { x.task = ''; }); closePop(); renderUpload(); });
    }
  });
  document.addEventListener('change', function (e) {
    if (ctx.page !== 'upload') return; var t = e.target;
    if (t.id === 'up-in') { upAdd(Array.prototype.slice.call(t.files).map(function (f) { return { name: f.name, size: f.size }; })); t.value = ''; return; }
    var it = upItem(up.sel); if (!it) return;
    if (t.id === 'up-folder') it.folder = t.value;
    else if (t.id === 'up-task') { it.task = t.value; drawUp(); var s = $('#up-task'); if (s) s.focus(); }
    else if (t.name === 'vis') it.vis = t.value;
  });
  document.addEventListener('input', function (e) {
    if (ctx.page !== 'upload' || e.target.id !== 'up-name') return; var it = upItem(up.sel); if (!it) return;
    it.name = e.target.value.replace(/[\\\/:*?"<>|]/g, ''); if (it.name !== e.target.value) e.target.value = it.name;
    var f = e.target.closest('.up-f'); if (f && it.name.trim()) { f.classList.remove('err'); f.querySelector('.msg-e').textContent = ''; }
    var r = $('[data-row="' + it.id + '"] .up-nm b'); if (r) r.textContent = it.name + it.ext;
  });
  document.addEventListener('focusout', function (e) {
    if (ctx.page !== 'upload') return;
    if (e.target.id === 'up-name' && !e.target.value.trim()) { var f = e.target.closest('.up-f'); f.classList.add('err'); f.querySelector('.msg-e').textContent = 'Give the file a name.'; }
    if (e.target.id === 'up-tin' && up.tagEdit) upTagAdd(e.target.value);
  });
  document.addEventListener('keydown', function (e) {
    if (ctx.page !== 'upload' || e.target.id !== 'up-tin') return;
    if (e.key === 'Enter') { e.preventDefault(); upTagAdd(e.target.value); } else if (e.key === 'Escape') { e.stopPropagation(); up.tagEdit = false; drawUp(); var a = $('.up-add'); if (a) a.focus(); }
  });
  ['dragenter', 'dragover'].forEach(function (n) { document.addEventListener(n, function (e) { if (ctx.page !== 'upload') return; e.preventDefault(); var z = e.target.closest && e.target.closest('#up-drop'); $('#up-drop') && $('#up-drop').classList.toggle('is-over', !!z); }); });
  document.addEventListener('dragleave', function (e) { if (ctx.page === 'upload' && e.target.id === 'up-drop') e.target.classList.remove('is-over'); });
  document.addEventListener('drop', function (e) {
    if (ctx.page !== 'upload') return; e.preventDefault(); var z = $('#up-drop'); if (z) z.classList.remove('is-over');
    if (e.target.closest && e.target.closest('#up-drop') && e.dataTransfer && e.dataTransfer.files.length) upAdd(Array.prototype.slice.call(e.dataTransfer.files).map(function (f) { return { name: f.name, size: f.size }; }));
  });
  window.addEventListener('beforeunload', function (e) { if (ctx.page === 'upload' && up.items.length && !up.done) { e.preventDefault(); e.returnValue = ''; } });

  /* ---------- 7j. Reports (hub + member performance) ---------- */
  var rp = { p: 'p1', d: 30, q: '', m: '', metric: 'done', tab: 'overview', active: false };
  var RPER = { 7: 'Last 7 days', 14: 'Last 14 days', 30: 'Last 30 days', 90: 'Last 90 days' };
  var RW = { High: 20, Medium: 12, Low: 6 }, RCAP = 40;
  var RMET = { done: 'Tasks completed', open: 'Open tasks', ontime: 'On-time rate', hours: 'Estimated hours' };
  var RNAV = [['Overview', 'reports', 'reports.html', 'reports'], ['Member performance', 'members', 'reports-member.html', 'reports-member'], ['Sprint report', 'due-date', 'reports-sprint.html', 'reports-sprint'], ['Milestones', 'flag', 'reports-milestones.html', 'reports-milestones'], ['Activity log', 'activity-log', 'reports-activity.html', 'reports-activity'], ['Export', 'export', 'reports-export.html', 'reports-export']];
  var RLIB = [['Weekly digest', ''], ['Member performance', 'reports-member.html'], ['Sprint report', 'reports-sprint.html'], ['Milestones', 'reports-milestones.html']];
  function rpProj() { return P(rp.p) || DATA.projects[0]; }
  function rpScope() { return tasks.filter(function (t) { return t.p === rp.p && (t.status !== 'done' || t.due >= -rp.d); }); }
  function rpOver(t) { return t.status !== 'done' && t.due < 0; }
  function rpRisk(t) { return t.status === 'todo' && t.due >= 0 && t.due <= 2; }
  function rpMetrics() {
    var sc = rpScope(), n = sc.length, dn = sc.filter(function (t) { return t.status === 'done'; }).length, over = sc.filter(rpOver).length, risk = sc.filter(rpRisk).length, rev = sc.filter(function (t) { return t.status === 'review'; }).length;
    var health = Math.max(0, 100 - 12 * over - 6 * risk);
    return { n: n, done: dn, comp: n ? Math.round(dn / n * 100) : 0, ontime: n ? Math.round((n - over) / n * 100) : 100, over: over, risk: risk, rev: rev, health: health, state: health >= 80 ? 'On track' : health >= 60 ? 'At risk' : 'Off track', week: sc.filter(function (t) { return t.status === 'done' && t.due >= -6; }).length };
  }
  function rpMember(id) {
    var all = rpScope().filter(function (t) { return t.who === id; }), op = all.filter(function (t) { return t.status !== 'done'; }), dn = all.length - op.length, over = all.filter(rpOver).length;
    var hrs = op.reduce(function (a, t) { return a + RW[t.priority]; }, 0), hp = { High: 0, Medium: 0, Low: 0 }; op.forEach(function (t) { hp[t.priority] += RW[t.priority]; });
    var st = {}; ORDER.forEach(function (s) { st[s] = all.filter(function (t) { return t.status === s; }).length; });
    return { id: id, all: all, n: all.length, open: op.length, done: dn, over: over, ontime: all.length ? Math.round((all.length - over) / all.length * 100) : 100, hours: hrs, hp: hp, st: st, com: all.reduce(function (a, t) { return a + t.comments; }, 0), fil: all.reduce(function (a, t) { return a + t.files; }, 0), stale: all.length ? Math.round(op.reduce(function (a, t) { return a + t.upd; }, 0) / Math.max(1, op.length) * 10) / 10 : 0 };
  }
  function rpMembers() { return rpProj().members.map(rpMember); }
  function rpVal(m) { return rp.metric === 'done' ? m.done : rp.metric === 'open' ? m.open : rp.metric === 'ontime' ? m.ontime : m.hours; }
  function rpFmt(m) { var v = rpVal(m); return rp.metric === 'ontime' ? v + '%' : rp.metric === 'hours' ? v + 'h' : v + ' task' + (v === 1 ? '' : 's'); }
  function rpGauge(v, st) {
    var c = 2 * Math.PI * 54, col = st === 'On track' ? '#6647f0' : st === 'At risk' ? '#d9860b' : '#d83b3b';
    return '<svg class="rp-gauge" viewBox="0 0 140 140" role="img" aria-label="Project health ' + v + ' percent, ' + st + '"><circle cx="70" cy="70" r="54" fill="none" stroke="#e8eaf1" stroke-width="12"/><circle cx="70" cy="70" r="54" fill="none" stroke="' + col + '" stroke-width="12" stroke-linecap="round" stroke-dasharray="' + (c * v / 100) + ' ' + c + '" transform="rotate(-90 70 70)"/><text x="70" y="80" text-anchor="middle" class="rp-gv">' + v + '<tspan class="rp-gp">%</tspan></text></svg>';
  }
  function rpSeries() {
    var N = rp.d, sc = tasks.filter(function (t) { return t.p === rp.p && t.due >= -N && t.due <= 0; }), lab = [], a = [], b = [];
    for (var i = 0; i < 7; i++) { var day = -N + Math.round(i * N / 6); lab.push(fDate(Date.now() + day * 864e5)); b.push(sc.filter(function (t) { return t.due <= day; }).length); a.push(sc.filter(function (t) { return t.due <= day && t.status === 'done'; }).length); }
    return { lab: lab, a: a, b: b };
  }
  function rpLine(s) {
    var W = 460, H = 230, L = 30, R = 26, T = 14, B = 30, mx = Math.max(1, Math.max.apply(null, s.a.concat(s.b))), step = Math.max(1, Math.ceil(mx / 4)), top = step * 4, n = s.a.length;
    var X = function (i) { return L + i * (W - L - R) / (n - 1); }, Y = function (v) { return T + (H - T - B) * (1 - v / top); };
    var pl = function (arr) { return arr.map(function (v, i) { return X(i).toFixed(1) + ',' + Y(v).toFixed(1); }).join(' '); };
    var g = ''; for (var k = 0; k <= 4; k++) g += '<line x1="' + L + '" x2="' + (W - R) + '" y1="' + Y(k * step) + '" y2="' + Y(k * step) + '" stroke="#eceef4"/><text x="' + (L - 8) + '" y="' + (Y(k * step) + 4) + '" text-anchor="end" class="rp-ax">' + k * step + '</text>';
    var xl = s.lab.map(function (l, i) { return '<text x="' + X(i) + '" y="' + (H - 8) + '" text-anchor="' + (i === n - 1 ? 'end' : i === 0 ? 'start' : 'middle') + '" class="rp-ax">' + l + '</text>'; }).join('');
    var area = 'M' + X(0) + ',' + Y(0) + ' L' + pl(s.a).split(' ').join(' L') + ' L' + X(n - 1) + ',' + Y(0) + 'Z';
    var dots = s.a.map(function (v, i) { return '<circle cx="' + X(i) + '" cy="' + Y(v) + '" r="4.5" fill="#6647f0" stroke="#fff" stroke-width="2"><title>' + s.lab[i] + ': ' + v + ' completed of ' + s.b[i] + ' planned</title></circle>'; }).join('');
    return '<svg class="rp-line" viewBox="0 0 ' + W + ' ' + H + '" role="img" aria-label="Cumulative tasks completed versus planned: ' + s.a[n - 1] + ' of ' + s.b[n - 1] + '">' + g + xl + '<path d="' + area + '" fill="#6647f0" opacity=".1"/><polyline points="' + pl(s.b) + '" fill="none" stroke="#b9bdc9" stroke-width="2.5" stroke-linejoin="round"/><polyline points="' + pl(s.a) + '" fill="none" stroke="#6647f0" stroke-width="3" stroke-linejoin="round"/>' + dots + '</svg>';
  }
  function rpPanelHTML() {
    var h = '<div class="pn-head"><h2>Reports</h2></div><div class="pn-scroll"><div class="pn-h"><span>Reports</span></div>';
    RNAV.forEach(function (r) {
      var on = r[3] && ctx.page === r[3];
      h += r[2] ? '<a class="pn-i' + (on ? ' is-active' : '') + '" href="' + r[2] + '?p=' + rp.p + '&d=' + rp.d + '">' + icon(r[1], 18) + '<span class="pn-l">' + r[0] + '</span></a>' : '<button type="button" class="pn-i" data-act="toast" data-msg="' + r[0] + ' is the next page to build.">' + icon(r[1], 18) + '<span class="pn-l">' + r[0] + '</span></button>';
    });
    h += '<div class="pn-h"><span>Projects</span></div>';
    DATA.projects.forEach(function (p) { h += '<a class="pn-i' + (p.id === rp.p ? ' is-active' : '') + '" href="' + (ctx.page === 'reports-member' ? 'reports-member.html' : 'reports.html') + '?p=' + p.id + '&d=' + rp.d + '"><i class="pn-dot" style="background:' + p.color + '"></i><span class="pn-l">' + esc(p.name) + '</span></a>'; });
    return h + '</div>';
  }
  function rpPeriodChip() { return '<button type="button" class="fl-chip" data-rp="period" aria-haspopup="menu">' + RPER[rp.d] + icon('down', 14) + '</button>'; }
  function rpPick(btn, map, cur, cb) {
    var pop = openPop(btn, Object.keys(map).map(function (k) { return '<button type="button" data-v="' + k + '"' + (k === String(cur) ? ' class="is-on"' : '') + '>' + map[k] + (k === String(cur) ? icon('check', 14) : '') + '</button>'; }).join(''));
    pop.addEventListener('click', function (e) { var b = e.target.closest('[data-v]'); if (!b) return; closePop(); cb(b.getAttribute('data-v')); });
  }
  function rpActs() { return DATA.activity.filter(function (a) { return a.p === rp.p; }); }
  function rpActTxt(a) { var n = '<b>' + esc(M(a.who).name.split(' ')[0]) + '</b>'; return a.a ? n + ' changed status from ' + esc(a.a) + ' to ' + esc(a.b) : a.to ? n + ' moved <b>' + esc(a.obj) + '</b> to ' + esc(a.to) : n + ' ' + esc(a.verb) + ' <b>' + esc(a.obj) + '</b>'; }
  function rpLibHTML() {
    var q = rp.q.trim().toLowerCase(), l = RLIB.filter(function (r) { return !q || r[0].toLowerCase().indexOf(q) > -1; });
    return l.length ? l.map(function (r) { return '<li><span class="rp-doc">' + icon('activity-log', 18) + '</span><span><b>' + r[0] + '</b><small>Generated 2 days ago</small></span>' + (r[1] ? '<a class="pl-link" href="' + r[1] + '?p=' + rp.p + '&d=' + rp.d + '" aria-label="Open ' + r[0] + '">Open</a>' : '<button type="button" class="pl-link" data-act="toast" data-msg="' + r[0] + ' is the next page to build." aria-label="Open ' + r[0] + '">Open</button>') + '</li>'; }).join('') : '<li class="rp-none">No report matches “' + esc(rp.q) + '”.</li>';
  }
  function renderReports() {
    pageEl.className = 'page page--files page--rp';
    var p = rpProj();
    if (!tasksOf(p.id).length) { pageEl.innerHTML = '<div class="fl-top"><div><span class="pl-eye fl-eye">Reports</span><h1>Project insights</h1></div></div>' + PTEmpty('tasks', 'Nothing to report yet', 'Reports appear once ' + esc(p.name) + ' has tasks.', emptyButton('newtask', 'New task')); return; }
    var m = rpMetrics(), mem = rpMembers().sort(function (a, b) { return b.hours - a.hours; }), s = rpSeries();
    var under = mem.filter(function (x) { return x.hours / RCAP < 0.8; }).length;
    var kpi = [['Completion rate', m.comp + '%'], ['On-time delivery', m.ontime + '%'], ['Overdue', m.over]];
    var work = mem.slice(0, 5).map(function (x) { var pc = Math.min(100, Math.round(x.hours / RCAP * 100)), ov = x.hours / RCAP > 0.85; return '<li><span class="rp-av">' + avatar(x.id, 38) + '</span><div><b>' + esc(M(x.id).name) + '</b><span class="rp-wb' + (ov ? ' is-over' : '') + '" role="progressbar" aria-valuemin="0" aria-valuemax="100" aria-valuenow="' + pc + '" aria-label="' + esc(M(x.id).name) + ' workload"><i style="width:' + pc + '%"></i></span>' + (ov ? '<span class="rp-ov"><i></i>Overloaded</span>' : '') + '</div><small>' + x.hours + 'h / ' + RCAP + 'h</small></li>'; }).join('');
    var acts = rpActs().map(function (a, i) { return '<li>' + avatar(a.who, 40) + '<span>' + rpActTxt(a) + '<small>' + esc(a.when) + '</small></span><i class="rp-d d' + (i % 3) + '"></i></li>'; }).join('') || '<li class="rp-none">No activity on this project yet.</li>';
    pageEl.innerHTML = '<div class="fl-top"><div><span class="pl-eye fl-eye">Reports</span><h1>Project insights</h1><p>Progress, workload and delivery for ' + esc(p.name) + '</p></div>' +
      '<div class="pl-tools rp-tools"><label class="fl-find">' + icon('search', 18) + '<span class="sr">Search reports</span><input id="rp-q" type="search" placeholder="Search reports" autocomplete="off" value="' + esc(rp.q) + '"></label>' + rpPeriodChip() + '<button class="btn btn--line" type="button" data-act="toast" data-msg="Export is the next page to build.">Export</button><button class="btn btn--dark" type="button" data-act="toast" data-msg="New report is the next page to build.">' + icon('plus', 18) + 'New report</button></div></div>' +
      '<div class="rp-grid"><section class="rp-c rp-health" aria-labelledby="rp-h1"><h2 id="rp-h1">Project health</h2><div class="rp-hb">' + rpGauge(m.health, m.state) + '<div><span class="badge ' + (m.state === 'On track' ? 'b-green' : m.state === 'At risk' ? 'b-amber' : 'b-red') + '">' + m.state + '</span><ul><li><b>' + m.week + '</b> done this week</li><li><b>' + m.risk + '</b> at risk</li><li><b>' + m.rev + '</b> in review</li></ul></div></div><p class="rp-note">Starts at 100. Minus 12 per overdue task and 6 per task due within 2 days that has not started.</p></section>' +
      '<section class="rp-c rp-chart" aria-labelledby="rp-h2"><h2 id="rp-h2">Tasks completed</h2>' + rpLine(s) + '<div class="rp-leg"><span><i style="background:#6647f0"></i>Completed</span><span><i style="background:#b9bdc9"></i>Planned</span><small>Running total of tasks due in the period</small></div></section>' +
      '<div class="rp-kpi">' + kpi.map(function (k) { return '<div class="rp-c rp-k"><span>' + k[0] + '</span><b>' + k[1] + '</b></div>'; }).join('') + '</div>' +
      '<section class="rp-c rp-work" aria-labelledby="rp-h3"><h2 id="rp-h3">Workload by member</h2><ul class="rp-wl">' + work + '</ul><a class="pl-link" href="reports-member.html?p=' + rp.p + '&d=' + rp.d + '">See every member</a></section>' +
      '<section class="rp-c rp-lib" aria-labelledby="rp-h4"><h2 id="rp-h4">Reports library</h2><ul class="rp-ll" id="rp-lib">' + rpLibHTML() + '</ul></section>' +
      '<section class="rp-c rp-act" aria-labelledby="rp-h5"><h2 id="rp-h5">Activity log</h2><ul class="rp-al">' + acts + '</ul></section>' +
      '<section class="rp-c rp-ai" aria-labelledby="rp-h6"><h2 id="rp-h6">' + icon('sparkle', 20) + 'ProTask AI summary</h2><ul><li>' + m.state + ': ' + m.comp + '% completion, on-time delivery ' + m.ontime + '%.</li><li>Workload: ' + under + ' of ' + mem.length + ' members under 80% capacity.</li><li>Next: ' + m.risk + ' at risk, ' + m.rev + ' in review.</li></ul><form class="fl-aif rp-aif" id="rp-aif"><label class="sr" for="rp-aiq">Ask about this project</label><input id="rp-aiq" placeholder="Ask about this project…" autocomplete="off"><button type="submit" aria-label="Ask">' + icon('arrow-right', 18) + '</button></form></section></div>' +
      '<p class="rp-foot">Figures come from your task data. Completion dates are approximated by due dates in this demo.</p>';
  }
  /* member page */
  function rpTimeline(mem) {
    var W = 520, LB = 64, R = 12, RH = 30, T = 8, N = rp.d, E = 14, H = T + mem.length * RH + 26, sp = N + E;
    var X = function (d) { return LB + (d + N) * (W - LB - R) / sp; };
    var rows = mem.map(function (m, i) {
      var y = T + i * RH, bars = m.all.map(function (t) { var a = Math.max(-N, t.due - 3), b = Math.min(E, t.due); if (b < -N) return ''; var w = Math.max(7, X(b) - X(a)); return '<rect x="' + X(a).toFixed(1) + '" y="' + (y + 6) + '" width="' + w.toFixed(1) + '" height="16" rx="8" fill="' + STATUS[t.status].c + '" opacity="' + (t.status === 'done' ? '.45' : '1') + '"><title>' + esc(t.title) + ' · ' + STATUS[t.status].n + ' · ' + dueLabel(t) + '</title></rect>'; }).join('');
      return '<text x="0" y="' + (y + 19) + '" class="rp-ax rp-tn">' + esc(M(m.id).name.split(' ')[0]) + '</text><line x1="' + LB + '" x2="' + (W - R) + '" y1="' + (y + RH) + '" y2="' + (y + RH) + '" stroke="#f0f1f6"/>' + bars;
    }).join('');
    var ticks = [-N, Math.round(-N / 2), 0, E].map(function (d) { return '<text x="' + X(d) + '" y="' + (H - 6) + '" text-anchor="' + (d === -N ? 'start' : d === E ? 'end' : 'middle') + '" class="rp-ax">' + (d === 0 ? 'Today' : fDate(Date.now() + d * 864e5)) + '</text>'; }).join('');
    return '<svg class="rp-tl" viewBox="0 0 ' + W + ' ' + H + '" role="img" aria-label="Task timeline by member">' + rows + '<line x1="' + X(0) + '" x2="' + X(0) + '" y1="0" y2="' + (H - 22) + '" stroke="#6647f0" stroke-dasharray="4 3"/>' + ticks + '</svg>';
  }
  function rpMemHTML() {
    var all = rpMembers(); if (rp.active) all = all.filter(function (x) { return x.n > 0; });
    all.sort(function (a, b) { return rpVal(b) - rpVal(a) || b.n - a.n; });
    if (!all.some(function (x) { return x.id === rp.m; })) rp.m = all[0] ? all[0].id : '';
    var sel = all.filter(function (x) { return x.id === rp.m; })[0], mx = Math.max(1, Math.max.apply(null, all.map(function (x) { return x.n; })));
    var list = all.map(function (x) { return '<li><button type="button" class="rm-row' + (x.id === rp.m ? ' is-on' : '') + '" data-rp="pick" data-id="' + x.id + '" aria-pressed="' + (x.id === rp.m) + '">' + avatar(x.id, 40) + '<span><b>' + esc(M(x.id).name) + '</b><small>' + esc(M(x.id).role) + '</small></span><em><b>' + rpFmt(x).split(' ')[0] + '</b> ' + (rpFmt(x).split(' ')[1] || '') + '</em></button></li>'; }).join('');
    var tabs = [['overview', 'Overview'], ['workload', 'Workload'], ['contrib', 'Contribution']].map(function (t) { return '<button type="button" role="tab" aria-selected="' + (rp.tab === t[0]) + '" class="' + (rp.tab === t[0] ? 'is-on' : '') + '" data-rp="tab" data-k="' + t[0] + '">' + t[1] + '</button>'; }).join('');
    var mid;
    if (rp.tab === 'overview') {
      mid = '<section class="rp-c" aria-labelledby="rm-h1"><div class="rm-ch"><h2 id="rm-h1">Tasks by member</h2><div class="rp-leg">' + ORDER.map(function (s) { return '<span><i style="background:' + STATUS[s].c + '"></i>' + STATUS[s].n + '</span>'; }).join('') + '</div></div><ul class="rm-bars">' + all.map(function (x) { return '<li><span class="rm-bn">' + esc(M(x.id).name.split(' ')[0]) + '</span><span class="rm-stack" style="width:' + Math.round(x.n / mx * 100) + '%" role="img" aria-label="' + esc(M(x.id).name) + ': ' + ORDER.map(function (s) { return x.st[s] + ' ' + STATUS[s].n; }).join(', ') + '">' + ORDER.map(function (s) { return x.st[s] ? '<i style="flex:' + x.st[s] + ';background:' + STATUS[s].c + '" title="' + STATUS[s].n + ': ' + x.st[s] + '"></i>' : ''; }).join('') + '</span><b>' + x.n + '</b></li>'; }).join('') + '</ul></section>' +
        '<section class="rp-c" aria-labelledby="rm-h2"><div class="rm-ch"><h2 id="rm-h2">Workload by time</h2><small class="rp-mute">Each bar ends on its due date</small></div>' + rpTimeline(all) + '</section>';
    } else if (rp.tab === 'workload') {
      mid = '<section class="rp-c" aria-labelledby="rm-h1"><div class="rm-ch"><h2 id="rm-h1">Capacity by member</h2><div class="rp-leg"><span><i style="background:#6647f0"></i>High</span><span><i style="background:#9b87f5"></i>Medium</span><span><i style="background:#cfc5fb"></i>Low</span></div></div><ul class="rm-cap">' + all.slice().sort(function (a, b) { return b.hours - a.hours; }).map(function (x) {
        var sc = Math.max(RCAP, x.hours), pc = function (v) { return (v / sc * 100).toFixed(1) + '%'; }, ov = x.hours / RCAP > 0.85;
        return '<li><span class="rm-bn">' + esc(M(x.id).name.split(' ')[0]) + '</span><span class="rm-capb" role="img" aria-label="' + x.hours + ' of ' + RCAP + ' hours"><i style="width:' + pc(x.hp.High) + ';background:#6647f0"></i><i style="width:' + pc(x.hp.Medium) + ';background:#9b87f5"></i><i style="width:' + pc(x.hp.Low) + ';background:#cfc5fb"></i><u style="left:' + pc(RCAP) + '"></u></span><b' + (ov ? ' class="is-over"' : '') + '>' + x.hours + 'h</b></li>';
      }).join('') + '</ul><p class="rp-note">Estimated from open tasks: High ' + RW.High + 'h, Medium ' + RW.Medium + 'h, Low ' + RW.Low + 'h each. The line marks a ' + RCAP + 'h sprint capacity.</p></section>';
    } else {
      var td = Math.max(1, all.reduce(function (a, x) { return a + x.done; }, 0));
      mid = '<section class="rp-c" aria-labelledby="rm-h1"><h2 id="rm-h1">Contribution</h2><div class="rm-tw"><table class="rm-t"><thead><tr><th scope="col">Member</th><th scope="col">Completed</th><th scope="col">Share</th><th scope="col">On time</th><th scope="col">Comments</th><th scope="col">Files</th></tr></thead><tbody>' + all.slice().sort(function (a, b) { return b.done - a.done; }).map(function (x) { return '<tr><th scope="row">' + avatar(x.id, 28) + esc(M(x.id).name) + '</th><td>' + x.done + '</td><td>' + Math.round(x.done / td * 100) + '%</td><td>' + x.ontime + '%</td><td>' + x.com + '</td><td>' + x.fil + '</td></tr>'; }).join('') + '</tbody></table></div></section>';
    }
    var side = '';
    if (sel) {
      var top = all.slice().sort(function (a, b) { return b.done - a.done; })[0], heavy = all.slice().sort(function (a, b) { return b.hours - a.hours; })[0], light = all.slice().sort(function (a, b) { return a.hours - b.hours; })[0], late = all.slice().sort(function (a, b) { return b.over - a.over; })[0];
      var hl = []; if (top && top.done) hl.push(['#6647f0', esc(M(top.id).name.split(' ')[0]) + ' completed the most tasks (' + top.done + ').']);
      if (late && late.over) hl.push(['#d83b3b', esc(M(late.id).name.split(' ')[0]) + ' has ' + late.over + ' overdue task' + (late.over > 1 ? 's' : '') + '.']);
      if (heavy && heavy.hours / RCAP > 0.85) hl.push(['#d9860b', esc(M(heavy.id).name.split(' ')[0]) + ' is above 85% of capacity.']);
      if (!hl.length) hl.push(['#078d3b', 'Nothing needs attention right now.']);
      var totDone = all.reduce(function (a, x) { return a + x.done; }, 0), ai = 'The team completed ' + totDone + ' task' + (totDone === 1 ? '' : 's') + ' in the ' + RPER[rp.d].toLowerCase() + '.' + (heavy && light && heavy.id !== light.id && heavy.hours - light.hours >= 12 ? ' Consider moving one task from ' + M(heavy.id).name.split(' ')[0] + ' (' + heavy.hours + 'h) to ' + M(light.id).name.split(' ')[0] + ' (' + light.hours + 'h).' : ' Workload looks balanced.');
      side = '<section class="rp-c rm-sel" aria-labelledby="rm-h3"><h2 id="rm-h3">Selected member</h2><div class="rm-who">' + avatar(sel.id, 96) + '<b>' + esc(M(sel.id).name) + '</b><span>' + esc(M(sel.id).role) + '</span></div><dl class="rm-st"><div><dt>Completed</dt><dd>' + sel.done + '</dd></div><div><dt>Open</dt><dd>' + sel.open + '</dd></div><div><dt>On-time rate</dt><dd>' + sel.ontime + '%</dd></div><div><dt>Est. workload</dt><dd>' + sel.hours + 'h</dd></div><div><dt>Overdue</dt><dd>' + sel.over + '</dd></div><div><dt>Days since update</dt><dd>' + sel.stale + '</dd></div></dl><a class="pl-link" href="board.html?p=' + rp.p + '">View their tasks</a></section>' +
        '<section class="rp-c" aria-labelledby="rm-h4"><h2 id="rm-h4">Highlights</h2><ul class="rm-hl">' + hl.map(function (h) { return '<li><i style="background:' + h[0] + '"></i>' + h[1] + '</li>'; }).join('') + '</ul></section>' +
        '<section class="rp-c rp-ai" aria-labelledby="rm-h5"><h2 id="rm-h5">' + icon('sparkle', 20) + 'AI note</h2><p>' + ai + '</p><small class="rp-mute">Based on your project data.</small></section>';
    } else side = '<section class="rp-c"><p class="rp-none">No member matches the current filters.</p></section>';
    return '<div class="rp-tabs" role="tablist" aria-label="Member views">' + tabs + '</div><div class="rm-grid"><section class="rp-c rm-team" aria-labelledby="rm-h0"><h2 id="rm-h0">Team</h2>' + (list ? '<ul class="rm-list">' + list + '</ul>' : '<p class="rp-none">No members have tasks in this period.</p>') + '</section><div class="rm-mid">' + mid + '</div><div class="rm-side">' + side + '</div></div>';
  }
  function renderRMember() {
    pageEl.className = 'page page--files page--rp page--rm';
    pageEl.innerHTML = '<div class="fl-top"><div><span class="pl-eye fl-eye">Reports</span><h1>Member performance</h1><p>How each teammate contributed over the ' + RPER[rp.d].toLowerCase() + '.</p></div>' +
      '<div class="pl-tools rp-tools"><button type="button" class="fl-chip" data-rp="metric" aria-haspopup="menu">' + RMET[rp.metric] + icon('down', 14) + '</button>' + rpPeriodChip() + '<label class="rm-tg"><input type="checkbox" id="rm-act"' + (rp.active ? ' checked' : '') + '><span class="rm-sw" aria-hidden="true"><i></i></span>Hide members with no tasks</label></div></div><div id="rm-res">' + rpMemHTML() + '</div><p class="rp-foot">Figures come from your task data. Completion dates are approximated by due dates in this demo.</p>';
  }
  function rpRedraw() { if (ctx.page === 'reports-member') { var b = $('#rm-res'); if (b) b.innerHTML = rpMemHTML(); } }
  document.addEventListener('click', function (e) {
    if (!/^reports/.test(ctx.page)) return; var b = e.target.closest('[data-rp]'); if (!b) return; var a = b.getAttribute('data-rp');
    if (a === 'period') { e.stopPropagation(); rpPick(b, RPER, rp.d, function (v) { rp.d = +v; ctx.page === 'reports' ? renderReports() : renderRMember(); renderSidebar(); }); }
    else if (a === 'metric') { e.stopPropagation(); rpPick(b, RMET, rp.metric, function (v) { rp.metric = v; renderRMember(); }); }
    else if (a === 'tab') { rp.tab = b.getAttribute('data-k'); rpRedraw(); var t = $('.rp-tabs .is-on'); if (t) t.focus(); }
    else if (a === 'pick') { rp.m = b.getAttribute('data-id'); rpRedraw(); var r = $('.rm-row.is-on'); if (r) r.focus(); }
  });
  document.addEventListener('change', function (e) { if (ctx.page === 'reports-member' && e.target.id === 'rm-act') { rp.active = e.target.checked; rpRedraw(); } });
  document.addEventListener('input', function (e) { if (ctx.page === 'reports' && e.target.id === 'rp-q') { rp.q = e.target.value; var l = $('#rp-lib'); if (l) l.innerHTML = rpLibHTML(); } });
  document.addEventListener('submit', function (e) {
    if (ctx.page !== 'reports' || e.target.id !== 'rp-aif') return; e.preventDefault();
    var v = $('#rp-aiq').value.trim(); toast(v ? 'ProTask AI answers come with the backend. For now the summary above is built from your task data.' : 'Type a question first.');
  });

  /* ---------- 7k. Sprint report ---------- */
  var SPR = { n: 3, start: -10, end: 3 };
  function fRange(a, b) {
    var x = new Date(Date.now() + a * 864e5), y = new Date(Date.now() + b * 864e5), ML = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
    return x.getMonth() === y.getMonth() ? x.getDate() + ' – ' + y.getDate() + ' ' + ML[y.getMonth()] + ' ' + y.getFullYear() : x.getDate() + ' ' + MONS[x.getMonth()] + ' – ' + y.getDate() + ' ' + MONS[y.getMonth()] + ' ' + y.getFullYear();
  }
  function spData() {
    var p = rp.p, sc = tasks.filter(function (t) { return t.p === p && t.due >= SPR.start && t.due <= SPR.end; }), by = function (s) { return sc.filter(function (t) { return t.status === s; }); };
    var span = SPR.end - SPR.start, ideal = function (d) { return sc.length * (1 - (d - SPR.start) / span); }, remain = function (d) { return sc.length - sc.filter(function (t) { return t.status === 'done' && t.due <= d; }).length; };
    var diff = remain(0) - ideal(0), state = !sc.length ? 'No plan' : diff <= 1 ? 'On track' : diff <= 3 ? 'At risk' : 'Behind';
    var carry = tasks.filter(function (t) { return t.p === p && t.status !== 'done' && (t.due < SPR.start || (t.due >= SPR.start && t.due <= SPR.end && (t.due < 0 || (t.status === 'todo' && t.due >= SPR.end - 1)))); });
    var hist = ((DATA.sprintHist || {})[p] || []).slice(), done = by('done').length;
    var vel = hist.map(function (h) { return { n: h.n, v: h.completed, c: h.committed }; }).concat([{ n: SPR.n, v: done, c: sc.length, cur: true }]);
    var avg = hist.length ? Math.round(hist.reduce(function (a, h) { return a + h.completed; }, 0) / hist.length) : 0;
    return { sc: sc, done: done, prog: by('progress').length, rev: by('review').length, ideal: ideal, remain: remain, state: state, carry: carry, vel: vel, avg: avg, span: span, left: Math.max(0, SPR.end), scope: ((DATA.sprintScope || {})[p]) || { added: [], removed: [], moved: [] } };
  }
  function spBurn(d) {
    var W = 460, H = 230, L = 30, R = 20, T = 14, B = 30, n = d.span + 1, top = Math.max(4, Math.ceil(d.sc.length / 4) * 4), X = function (i) { return L + i * (W - L - R) / (n - 1); }, Y = function (v) { return T + (H - T - B) * (1 - v / top); };
    var g = ''; for (var k = 0; k <= 4; k++) { var v = Math.round(top * k / 4); g += '<line x1="' + L + '" x2="' + (W - R) + '" y1="' + Y(top * k / 4) + '" y2="' + Y(top * k / 4) + '" stroke="#eceef4"/><text x="' + (L - 8) + '" y="' + (Y(top * k / 4) + 4) + '" text-anchor="end" class="rp-ax">' + v + '</text>'; }
    var idx = [0, 3, 6, 9, n - 1], xl = idx.map(function (i, j) { var off = SPR.start + i; return '<text x="' + X(i) + '" y="' + (H - 8) + '" text-anchor="' + (j === 0 ? 'start' : j === idx.length - 1 ? 'end' : 'middle') + '" class="rp-ax">' + fDate(Date.now() + off * 864e5) + '</text>'; }).join('');
    var act = [], i; for (i = 0; i < n; i++) { var off = SPR.start + i; if (off > 0) break; act.push([X(i), Y(d.remain(off)), off, d.remain(off)]); }
    var line = act.map(function (a) { return a[0].toFixed(1) + ',' + a[1].toFixed(1); }).join(' '), area = act.length ? 'M' + act[0][0] + ',' + Y(0) + ' L' + line.split(' ').join(' L') + ' L' + act[act.length - 1][0] + ',' + Y(0) + 'Z' : '';
    var tx = X(-SPR.start);
    return '<svg class="rp-line" viewBox="0 0 ' + W + ' ' + H + '" role="img" aria-label="Burndown: ' + d.remain(0) + ' tasks remaining today, ideal is ' + Math.round(d.ideal(0)) + '">' + g + xl + '<path d="' + area + '" fill="#6647f0" opacity=".12"/><line x1="' + X(0) + '" y1="' + Y(d.sc.length) + '" x2="' + X(n - 1) + '" y2="' + Y(0) + '" stroke="#b9bdc9" stroke-width="2.5" stroke-dasharray="6 5"/><line x1="' + tx + '" x2="' + tx + '" y1="' + T + '" y2="' + (H - B) + '" stroke="#6647f0" stroke-dasharray="3 3" opacity=".5"/><polyline points="' + line + '" fill="none" stroke="#6647f0" stroke-width="3" stroke-linejoin="round"/>' + act.map(function (a) { return '<circle cx="' + a[0] + '" cy="' + a[1] + '" r="3.5" fill="#6647f0" stroke="#fff" stroke-width="1.5"><title>' + fDate(Date.now() + a[2] * 864e5) + ': ' + a[3] + ' remaining</title></circle>'; }).join('') + '</svg>';
  }
  function spVel(d) {
    var v = d.vel, W = 300, H = 230, L = 10, R = 10, T = 30, B = 32, n = v.length, mx = Math.max(1, Math.max.apply(null, v.map(function (x) { return Math.max(x.v, x.c); }))), gap = (W - L - R) / n, bw = Math.min(46, gap * .62), Y = function (a) { return H - B - (H - T - B) * a / mx; };
    var bars = v.map(function (x, i) { var cx = L + gap * i + gap / 2, y = Y(x.v); return '<rect x="' + (cx - bw / 2) + '" y="' + y + '" width="' + bw + '" height="' + Math.max(2, H - B - y) + '" rx="9" fill="' + (x.cur ? '#cfc5fb' : '#9b87f5') + '"><title>Sprint ' + x.n + ': ' + x.v + ' completed of ' + x.c + ' committed' + (x.cur ? ' (so far)' : '') + '</title></rect><text x="' + cx + '" y="' + (y - 8) + '" text-anchor="middle" class="rp-ax rp-tn">' + x.v + '</text><text x="' + cx + '" y="' + (H - 10) + '" text-anchor="middle" class="rp-ax">S' + x.n + (x.cur ? ' now' : '') + '</text>'; }).join('');
    var av = d.avg ? '<line x1="' + L + '" x2="' + (W - R) + '" y1="' + Y(d.avg) + '" y2="' + Y(d.avg) + '" stroke="#9aa0b1" stroke-dasharray="5 4"/>' : '';
    return '<svg class="rp-line" viewBox="0 0 ' + W + ' ' + H + '" role="img" aria-label="Velocity: tasks completed per sprint, average ' + d.avg + '">' + av + bars + '</svg>';
  }
  function renderSprint() {
    pageEl.className = 'page page--files page--rp page--sp';
    var p = rpProj(), d = spData(), n = d.sc.length, pc = n ? Math.round(d.done / n * 100) : 0;
    var chip = d.state === 'On track' ? 'b-green' : d.state === 'At risk' ? 'b-amber' : d.state === 'Behind' ? 'b-red' : 'b-grey';
    var cards = [['Committed', n, 'planned for this sprint'], ['Completed', d.done, pc + '% of committed'], ['In progress', d.prog + d.rev, d.prog + ' working, ' + d.rev + ' in review'], ['May carry over', d.carry.length, 'overdue or not started']];
    var sc = d.scope, tot = function (a) { return a.reduce(function (s, x) { return s + x.n; }, 0); };
    var scRows = [];
    sc.added.forEach(function (x) { scRows.push(['+' + x.n, 'task' + (x.n > 1 ? 's' : '') + ' added', fDate(Date.now() + x.d * 864e5)]); });
    sc.removed.forEach(function (x) { scRows.push(['−' + x.n, 'task' + (x.n > 1 ? 's' : '') + ' removed', fDate(Date.now() + x.d * 864e5)]); });
    sc.moved.forEach(function (x) { scRows.push([String(x.n), 'task' + (x.n > 1 ? 's' : '') + ' moved to', 'Sprint ' + x.to]); });
    var ai = !n ? 'No tasks are planned in this sprint for ' + esc(p.name) + '.' : '<li>' + d.state + ': ' + d.done + ' of ' + n + ' tasks are done (' + pc + '%). The plan expected about ' + Math.max(0, n - Math.round(d.ideal(0))) + ' by today.</li><li>' + (d.prog + d.rev) + ' tasks are moving (' + d.rev + ' in review).' + (d.avg ? ' Average velocity is ' + d.avg + ' tasks per sprint.' : '') + '</li><li>' + (d.carry.length ? d.carry.length + ' task' + (d.carry.length > 1 ? 's' : '') + ' may carry over. Start them first.' : 'Nothing is at risk of carrying over.') + '</li>';
    pageEl.innerHTML = '<div class="fl-top"><div><span class="pl-eye fl-eye">Sprint report</span><h1>Sprint ' + SPR.n + ' <small class="sp-pj">' + esc(p.name) + '</small></h1><p class="sp-sub">' + fRange(SPR.start, SPR.end) + ' · ' + n + ' task' + (n === 1 ? '' : 's') + ' planned <span class="badge ' + chip + '">' + d.state + '</span></p></div>' +
      '<div class="pl-tools rp-tools"><span class="fl-chip sp-days">' + (d.left === 0 ? 'Last day' : d.left + ' day' + (d.left > 1 ? 's' : '') + ' left') + '</span><button class="btn btn--line" type="button" data-act="toast" data-msg="Export is the next page to build.">Export</button><button class="btn btn--dark" type="button" data-act="toast" data-msg="New report is the next page to build.">' + icon('plus', 18) + 'New report</button></div></div>' +
      '<div class="sp-cards">' + cards.map(function (c, i) { return '<div class="rp-c rp-k sp-k' + (i === 3 && c[1] ? ' is-warn' : '') + '"><span>' + c[0] + '</span><b>' + c[1] + '</b><small>' + c[2] + '</small></div>'; }).join('') + '</div>' +
      '<div class="sp-grid"><section class="rp-c" aria-labelledby="sp-h1"><h2 id="sp-h1">Burndown</h2>' + (n ? spBurn(d) : '<p class="rp-none">No tasks to burn down.</p>') + '<div class="rp-leg"><span><i style="background:#b9bdc9"></i>Ideal</span><span><i style="background:#6647f0"></i>Actual</span><small>Tasks left to finish</small></div></section>' +
      '<section class="rp-c" aria-labelledby="sp-h2"><h2 id="sp-h2">Velocity</h2>' + spVel(d) + '<div class="rp-leg"><span><i style="background:#9b87f5"></i>Closed sprint</span><span><i style="background:#cfc5fb"></i>This sprint</span>' + (d.avg ? '<span><i style="background:#9aa0b1"></i>Average ' + d.avg + '</span>' : '') + '</div></section>' +
      '<section class="rp-c" aria-labelledby="sp-h3"><h2 id="sp-h3">Scope change</h2>' + (scRows.length ? '<ul class="sp-sc">' + scRows.map(function (r) { return '<li><b>' + r[0] + '</b><span>' + r[1] + '</span><small>' + r[2] + '</small></li>'; }).join('') + '</ul>' : '<p class="rp-none">No scope changes in this sprint.</p>') + '<p class="rp-note">Demo history: ProTask will record scope changes once tasks keep their creation dates.</p></section>' +
      '<section class="rp-c rp-ai sp-ai" aria-labelledby="sp-h4"><h2 id="sp-h4">' + icon('sparkle', 20) + 'AI Summary</h2>' + (n ? '<ul>' + ai + '</ul>' : '<p>' + ai + '</p>') + '<form class="fl-aif rp-aif" id="sp-aif"><label class="sr" for="sp-aiq">Ask about this sprint</label><input id="sp-aiq" placeholder="Ask about this sprint…" autocomplete="off"><button type="submit" aria-label="Ask">' + icon('arrow-right', 18) + '</button></form></section>' +
      '<section class="rp-c" aria-labelledby="sp-h5"><h2 id="sp-h5">' + (d.left ? 'May carry over' : 'Carried over') + '</h2>' + (d.carry.length ? '<ul class="sp-cl">' + d.carry.slice(0, 5).map(function (t) { return '<li><span>' + esc(t.title) + '<small>' + esc(M(t.who).name.split(' ')[0]) + ' · ' + dueLabel(t) + '</small></span><span class="badge ' + ({ todo: 'b-grey', progress: 'b-purple', review: 'b-amber' }[t.status]) + '">' + STATUS[t.status].n + '</span></li>'; }).join('') + '</ul><a class="pl-link" href="board.html?p=' + rp.p + '">Open the board</a>' : '<p class="rp-none">Nothing is at risk of carrying over.</p>') + '</section></div>' +
      '<p class="rp-foot">Sprint 3 runs ' + fRange(SPR.start, SPR.end) + '. Completion dates are approximated by due dates, and closed sprints come from demo history.</p>';
  }
  document.addEventListener('submit', function (e) {
    if (ctx.page !== 'reports-sprint' || e.target.id !== 'sp-aif') return; e.preventDefault();
    toast($('#sp-aiq').value.trim() ? 'ProTask AI answers come with the backend. For now the summary is built from your task data.' : 'Type a question first.');
  });

  /* ---------- 7l. Milestones ---------- */
  var mst = { tab: 'timeline', show: 'all', range: 'all', sel: '' };
  var MSHOW = { all: 'All milestones', progress: 'In progress', risk: 'At risk or late', done: 'Done', planned: 'Planned' };
  var MRANGE = { all: 'All time', next: 'Next 30 days', past: 'Past 30 days' };
  function msCalc(m) {
    var ts = m.tasks.map(taskById).filter(Boolean), dn = ts.filter(function (t) { return t.status === 'done'; }).length, pct = ts.length ? Math.round(dn / ts.length * 100) : 0;
    var exp = Math.max(0, Math.min(100, Math.round((0 - m.start) / (m.due - m.start) * 100))), st, cls;
    if (ts.length && pct === 100) { st = 'Done'; cls = 'b-green'; }
    else if (m.due < 0) { st = (-m.due) + ' day' + (m.due === -1 ? '' : 's') + ' late'; cls = 'b-red'; }
    else if (m.start <= 0 && pct < exp - 20) { st = 'At risk'; cls = 'b-amber'; }
    else if (pct > 0) { st = 'In progress'; cls = 'b-purple'; }
    else { st = 'Planned'; cls = 'b-grey'; }
    var key = st === 'Done' ? 'done' : /late|risk/.test(st) ? 'risk' : st === 'In progress' ? 'progress' : 'planned';
    return { m: m, ts: ts, done: dn, pct: pct, exp: exp, st: st, cls: cls, key: key, late: m.due < 0 && st !== 'Done', risk: st === 'At risk' };
  }
  function msDue(m) { var d = m.due; return fDate(Date.now() + d * 864e5) + ' · ' + (d === 0 ? 'today' : d > 0 ? 'in ' + d + ' day' + (d > 1 ? 's' : '') : (-d) + ' day' + (d < -1 ? 's' : '') + ' ago'); }
  function msList() {
    var l = (DATA.milestones || []).filter(function (m) { return m.p === rp.p; }).map(msCalc);
    l = l.filter(function (x) {
      if (mst.range === 'next' && !(x.m.due >= 0 && x.m.due <= 30)) return false;
      if (mst.range === 'past' && !(x.m.due < 0 && x.m.due >= -30)) return false;
      return mst.show === 'all' || x.key === mst.show;
    });
    return l.sort(function (a, b) { return a.m.due - b.m.due; });
  }
  function msGantt(l) {
    var W = 520, LB = 112, R = 24, RH = 34, T = 8, H = T + l.length * RH + 28, lo = Math.min.apply(null, l.map(function (x) { return x.m.start; }).concat([0])), hi = Math.max.apply(null, l.map(function (x) { return x.m.due; }).concat([0])) + 2, X = function (d) { return LB + (d - lo) * (W - LB - R) / (hi - lo); };
    var rows = l.map(function (x, i) {
      var y = T + i * RH, a = X(x.m.start), b = X(x.m.due), w = Math.max(10, b - a), nm = x.m.name.length > 19 ? x.m.name.slice(0, 18) + '…' : x.m.name, col = x.key === 'risk' ? (x.late ? '#d83b3b' : '#e0962a') : '#6647f0';
      return '<text x="0" y="' + (y + 21) + '" class="rp-ax rp-tn">' + esc(nm) + '</text><line x1="' + LB + '" x2="' + (W - R) + '" y1="' + (y + RH) + '" y2="' + (y + RH) + '" stroke="#f0f1f6"/><rect x="' + a.toFixed(1) + '" y="' + (y + 9) + '" width="' + w.toFixed(1) + '" height="16" rx="8" fill="#e6e9f1"><title>' + esc(x.m.name) + ': ' + x.pct + '% · ' + msDue(x.m) + '</title></rect><rect x="' + a.toFixed(1) + '" y="' + (y + 9) + '" width="' + (w * x.pct / 100).toFixed(1) + '" height="16" rx="8" fill="' + col + '"/>';
    }).join('');
    var ticks = [lo, hi].map(function (d, i) { return '<text x="' + X(d) + '" y="' + (H - 6) + '" text-anchor="' + (i === 0 ? 'start' : 'end') + '" class="rp-ax">' + fDate(Date.now() + d * 864e5) + '</text>'; }).join('');
    return '<svg class="rp-tl ms-gantt" viewBox="0 0 ' + W + ' ' + H + '" role="img" aria-label="Milestones on a time axis">' + rows + '<line x1="' + X(0) + '" x2="' + X(0) + '" y1="0" y2="' + (H - 22) + '" stroke="#6647f0" stroke-width="2"/><text x="' + X(0) + '" y="' + (H - 6) + '" text-anchor="middle" class="rp-ax" style="fill:#6647f0;font-weight:600">Today</text>' + ticks + '</svg>';
  }
  function msCenter(l) {
    if (!l.length) return '<section class="rp-c"><p class="rp-none">No milestone matches these filters.</p></section>';
    if (mst.tab === 'gantt') return '<section class="rp-c" aria-labelledby="ms-h1"><h2 id="ms-h1">Gantt</h2>' + msGantt(l) + '<div class="rp-leg"><span><i style="background:#6647f0"></i>On schedule</span><span><i style="background:#e0962a"></i>At risk</span><span><i style="background:#d83b3b"></i>Late</span><small>Bars run from start to due date</small></div></section>';
    if (mst.tab === 'list') return '<section class="rp-c" aria-labelledby="ms-h1"><h2 id="ms-h1">All milestones</h2><div class="rm-tw"><table class="rm-t ms-t"><thead><tr><th scope="col">Milestone</th><th scope="col">Owner</th><th scope="col">Due</th><th scope="col">Tasks</th><th scope="col">Progress</th><th scope="col">Status</th></tr></thead><tbody>' + l.map(function (x) { return '<tr><th scope="row"><button type="button" class="ms-lk" data-ms="pick" data-id="' + x.m.id + '">' + esc(x.m.name) + '</button></th><td>' + esc(M(x.m.owner).name.split(' ')[0]) + '</td><td>' + fDate(Date.now() + x.m.due * 864e5) + '</td><td>' + x.done + '/' + x.ts.length + '</td><td>' + x.pct + '%</td><td><span class="badge ' + x.cls + '">' + x.st + '</span></td></tr>'; }).join('') + '</tbody></table></div></section>';
    return '<section class="rp-c" aria-labelledby="ms-h1"><div class="rm-ch"><h2 id="ms-h1">Timeline</h2><div class="rp-leg"><span><i style="background:#6647f0"></i>Done so far</span><span><svg width="12" height="12" viewBox="0 0 12 12" aria-hidden="true"><path d="M6 0l6 6-6 6-6-6z" fill="#4b4f5e"/></svg>Where it should be today</span></div></div><ul class="ms-rows">' + l.map(function (x) {
      return '<li><button type="button" class="ms-row' + (mst.sel === x.m.id ? ' is-sel' : '') + (x.key === 'risk' ? (x.late ? ' is-late' : ' is-risk') : '') + '" data-ms="pick" data-id="' + x.m.id + '" aria-pressed="' + (mst.sel === x.m.id) + '"><span class="ms-n"><b>' + esc(x.m.name) + '</b><small>' + fDate(Date.now() + x.m.due * 864e5) + '</small></span><span class="ms-bar" aria-hidden="true"><i style="width:' + x.pct + '%"></i>' + (x.m.start <= 0 && x.pct < 100 ? '<u style="left:' + x.exp + '%"></u>' : '') + '</span><b class="ms-p">' + x.pct + '%</b><span class="badge ' + x.cls + '">' + x.st + '</span></button></li>'; }).join('') + '</ul></section>';
  }
  function msDetails(l) {
    var x = l.filter(function (y) { return y.m.id === mst.sel; })[0]; if (!x) return '<section class="rp-c"><h2>Milestone details</h2><p class="rp-none">Pick a milestone to see its tasks.</p></section>';
    return '<section class="rp-c ms-det" aria-labelledby="ms-hd"><h2 id="ms-hd">Milestone details</h2><div class="ms-dh"><div><h3>' + esc(x.m.name) + '</h3><span class="badge ' + x.cls + '">' + x.st + '</span></div>' + avatar(x.m.owner, 52) + '</div>' +
      '<dl class="ms-dl"><div><dt>Due date</dt><dd>' + msDue(x.m) + '</dd></div><div><dt>Owner</dt><dd>' + esc(M(x.m.owner).name) + '</dd></div><div><dt>Progress</dt><dd>' + x.pct + '% · ' + x.done + ' of ' + x.ts.length + ' tasks</dd></div></dl>' +
      (x.ts.length ? '<ul class="ms-ck">' + x.ts.map(function (t) { return '<li><span class="ms-box' + (t.status === 'done' ? ' is-on' : '') + '" aria-hidden="true">' + (t.status === 'done' ? icon('check', 12) : '') + '</span><span>' + esc(t.title) + '<small>' + esc(M(t.who).name.split(' ')[0]) + ' · ' + dueLabel(t) + '</small></span><span class="badge ' + ({ todo: 'b-grey', progress: 'b-purple', review: 'b-amber', done: 'b-green' }[t.status]) + '">' + STATUS[t.status].n + '</span></li>'; }).join('') + '</ul><a class="pl-link" href="board.html?p=' + rp.p + '">Open the board</a>' : '<p class="rp-none">No tasks are linked to this milestone yet.</p>') + '</section>';
  }
  function msSide(all) {
    var up = all.filter(function (x) { return x.key !== 'done' && x.m.due >= 0; }).sort(function (a, b) { return a.m.due - b.m.due; }).slice(0, 3);
    var crit = all.filter(function (x) { return x.late; })[0] || all.filter(function (x) { return x.risk; })[0], ai;
    if (crit) { var o = crit.ts.filter(function (t) { return t.status !== 'done'; }).length; ai = crit.late ? crit.m.name + ' is ' + crit.st + ' with ' + crit.pct + '% of its tasks done.' : crit.m.name + ' is at risk: ' + crit.pct + '% done against ' + crit.exp + '% expected by now.'; ai += ' ' + o + ' task' + (o === 1 ? ' is' : 's are') + ' still open, led by ' + M(crit.m.owner).name.split(' ')[0] + '.'; } else ai = all.length ? 'All milestones are on schedule.' : 'Add milestones to see how the project is tracking.';
    return '<section class="rp-c" aria-labelledby="ms-hu"><h2 id="ms-hu">Upcoming</h2>' + (up.length ? '<ul class="ms-up">' + up.map(function (x) { return '<li><b>' + esc(x.m.name) + '</b><small>' + msDue(x.m) + '</small><span class="ms-bar" aria-hidden="true"><i style="width:' + x.pct + '%"></i></span><span class="badge ' + x.cls + '">' + x.st + '</span></li>'; }).join('') + '</ul>' : '<p class="rp-none">Nothing upcoming.</p>') + '</section><section class="rp-c rp-ai" aria-labelledby="ms-ha"><h2 id="ms-ha">' + icon('sparkle', 20) + 'AI note</h2><p>' + esc(ai) + '</p><small class="rp-mute">Based on your project data.</small></section>';
  }
  function msBody() {
    var l = msList(), all = (DATA.milestones || []).filter(function (m) { return m.p === rp.p; }).map(msCalc);
    if (!l.some(function (x) { return x.m.id === mst.sel; })) mst.sel = l[0] ? l[0].m.id : '';
    var tabs = [['timeline', 'Timeline'], ['list', 'List'], ['gantt', 'Gantt']].map(function (t) { return '<button type="button" role="tab" aria-selected="' + (mst.tab === t[0]) + '" class="' + (mst.tab === t[0] ? 'is-on' : '') + '" data-ms="tab" data-k="' + t[0] + '">' + t[1] + '</button>'; }).join('');
    return '<div class="rp-tabs ms-tabs"><div class="ms-tl" role="tablist" aria-label="Milestone views">' + tabs + '</div><button type="button" class="fl-chip" data-ms="show" aria-haspopup="menu">Show: ' + MSHOW[mst.show] + icon('down', 14) + '</button></div><div class="ms-grid"><div class="ms-left">' + msDetails(l) + '</div><div class="ms-mid">' + msCenter(l) + '</div><div class="ms-right">' + msSide(all) + '</div></div>';
  }
  function renderMilestones() {
    pageEl.className = 'page page--files page--rp page--ms';
    pageEl.innerHTML = '<div class="fl-top"><div><span class="pl-eye fl-eye">Reports</span><h1>Milestones</h1><p>Where ' + esc(rpProj().name) + ' stands against each planned phase.</p></div><div class="pl-tools rp-tools"><button type="button" class="fl-chip" data-ms="range" aria-haspopup="menu">' + MRANGE[mst.range] + icon('down', 14) + '</button><button class="btn btn--line" type="button" data-act="toast" data-msg="Export is the next page to build.">Export</button><button class="btn btn--dark" type="button" data-act="toast" data-msg="New report is the next page to build.">' + icon('plus', 18) + 'New report</button></div></div><div id="ms-res">' + msBody() + '</div><p class="rp-foot">Progress is the share of linked tasks that are done. Status compares it with the time that has passed.</p>';
  }
  function msRedraw() { var b = $('#ms-res'); if (b) b.innerHTML = msBody(); }
  document.addEventListener('click', function (e) {
    if (ctx.page !== 'reports-milestones') return; var b = e.target.closest('[data-ms]'); if (!b) return; var a = b.getAttribute('data-ms');
    if (a === 'pick') { mst.sel = b.getAttribute('data-id'); msRedraw(); var r = $('.ms-row.is-sel'); if (r) r.focus(); }
    else if (a === 'tab') { mst.tab = b.getAttribute('data-k'); msRedraw(); var t = $('.ms-tl .is-on'); if (t) t.focus(); }
    else if (a === 'show') { e.stopPropagation(); rpPick(b, MSHOW, mst.show, function (v) { mst.show = v; msRedraw(); }); }
    else if (a === 'range') { e.stopPropagation(); rpPick(b, MRANGE, mst.range, function (v) { mst.range = v; renderMilestones(); }); }
  });

  /* ---------- 7m. Activity log ---------- */
  var ac = { t: 'all', m: 'all', days: 30, q: '', n: 10, open: '' };
  var ACT = { all: 'All events', task: 'Tasks', status: 'Status changes', file: 'Files', comment: 'Comments', member: 'Members' };
  var ACD = { 7: 'Last 7 days', 30: 'Last 30 days' };
  function acTs(e) { return Date.now() - e.ago * 864e5; }
  function acTime(e) { return ('0' + e.h).slice(-2) + ':' + ('0' + e.min).slice(-2); }
  function acText(e) {
    var n = '<b>' + esc(M(e.who).name.split(' ')[0]) + '</b>';
    return n + ' ' + esc(e.verb) + (e.obj ? ' <span class="ac-o">' + esc(e.obj) + '</span>' : '') + (e.tag ? ' <span class="badge ' + (e.tag === 'Done' ? 'b-green' : e.tag === 'Review' ? 'b-amber' : e.tag === 'To do' ? 'b-grey' : 'b-purple') + '">' + esc(e.tag) + '</span>' : '');
  }
  function acPlain(e) { return M(e.who).name + ' ' + e.verb + (e.obj ? ' ' + e.obj : '') + (e.tag ? ' (' + e.tag + ')' : ''); }
  function acBase() { return (DATA.actLog || []).filter(function (e) { return e.p === rp.p && e.ago <= ac.days && (ac.m === 'all' || e.who === ac.m); }); }
  function acList() { var q = ac.q.trim().toLowerCase(); return acBase().filter(function (e) { return (ac.t === 'all' || e.t === ac.t) && (!q || acPlain(e).toLowerCase().indexOf(q) > -1); }).sort(function (a, b) { return a.ago - b.ago || b.h * 60 + b.min - a.h * 60 - a.min; }); }
  function acDay(ago) { return ago === 0 ? 'Today' : ago === 1 ? 'Yesterday' : ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'][new Date(Date.now() - ago * 864e5).getDay()] + ' ' + fDate(Date.now() - ago * 864e5); }
  function acFeed(l) {
    if (!l.length) return '<p class="rp-none">No activity matches these filters.</p>';
    var out = '', last = -1, shown = l.slice(0, ac.n);
    shown.forEach(function (e) {
      if (e.ago !== last) { out += (last > -1 ? '</ul>' : '') + '<h3 class="ac-day">' + acDay(e.ago) + '</h3><ul class="ac-ul">'; last = e.ago; }
      var on = ac.open === e.id;
      out += '<li><button type="button" class="ac-row' + (on ? ' is-on' : '') + '" data-ac="row" data-id="' + e.id + '" aria-expanded="' + on + '">' + avatar(e.who, 38) + '<span class="ac-b"><span class="ac-t">' + acText(e) + '</span><small>' + acTime(e) + ' · ' + ACT[e.t].replace(' changes', ' change').replace(/s$/, '') + '</small></span><span class="ac-ch" aria-hidden="true">' + icon('right', 16) + '</span></button>' +
        (on ? '<div class="ac-more"><span>' + esc(rpProj().name) + ' · ' + fDate(acTs(e)) + ', ' + acTime(e) + '</span><a class="pl-link" href="board.html?p=' + rp.p + '">Open the board</a></div>' : '') + '</li>';
    });
    out += '</ul>';
    if (l.length > ac.n) out += '<button type="button" class="btn btn--line ac-moreb" data-ac="more">Show ' + Math.min(10, l.length - ac.n) + ' more</button>';
    return out;
  }
  function acTypes() {
    var b = acBase(), mx = 1, c = {}; Object.keys(ACT).slice(1).forEach(function (k) { c[k] = b.filter(function (e) { return e.t === k; }).length; mx = Math.max(mx, c[k]); });
    return '<section class="rp-c" aria-labelledby="ac-ht"><h2 id="ac-ht">Activity by type</h2><ul class="ac-ty">' + Object.keys(c).map(function (k) { return '<li><span>' + ACT[k] + '</span><span class="ac-tb" aria-hidden="true"><i style="width:' + Math.round(c[k] / mx * 100) + '%"></i></span><b>' + c[k] + '</b></li>'; }).join('') + '</ul></section>';
  }
  function acExportCard() {
    return '<section class="rp-c" aria-labelledby="ac-he"><h2 id="ac-he">Export activity</h2><ul class="ac-ex">' + [['csv', 'CSV'], ['pdf', 'PDF report'], ['json', 'JSON']].map(function (x) { return '<li><button type="button" data-ac="export" data-k="' + x[0] + '"><span>' + x[1] + '</span>' + icon('export', 16) + '</button></li>'; }).join('') + '</ul><small class="rp-mute">Exports the events that match your filters.</small></section>';
  }
  function acAnswer(q) {
    var b = (DATA.actLog || []).filter(function (e) { return e.p === rp.p && e.ago <= 7; }), who = null, ql = (q || '').toLowerCase();
    DATA.members.forEach(function (m) { if (ql.indexOf(m.name.split(' ')[0].toLowerCase()) > -1) who = m.id; });
    if (who) b = b.filter(function (e) { return e.who === who; });
    if (!b.length) return who ? M(who).name.split(' ')[0] + ' has no recorded activity in the last 7 days.' : 'No activity was recorded in the last 7 days.';
    var cnt = {}; b.forEach(function (e) { cnt[e.who] = (cnt[e.who] || 0) + 1; });
    var top = Object.keys(cnt).sort(function (x, y) { return cnt[y] - cnt[x]; })[0], files = b.filter(function (e) { return e.t === 'file'; }).length, done = b.filter(function (e) { return e.tag === 'Done'; }).length;
    return (who ? M(who).name.split(' ')[0] + ' had ' : 'There were ') + b.length + ' events in the last 7 days: ' + done + ' task' + (done === 1 ? '' : 's') + ' completed, ' + files + ' file' + (files === 1 ? '' : 's') + ' shared.' + (who ? '' : ' Most active: ' + M(top).name.split(' ')[0] + ' (' + cnt[top] + ').');
  }
  function acAI() {
    return '<section class="rp-c rp-ai ac-ai" aria-labelledby="ac-ha"><h2 id="ac-ha">' + icon('sparkle', 20) + 'Ask ProTask AI</h2><form id="ac-form" class="ac-f"><label class="sr-only" for="ac-q">Question about the activity</label><input id="ac-q" type="text" placeholder="What changed in the last 7 days?" autocomplete="off"><button class="btn btn--dark" type="submit">Ask</button></form><p id="ac-ans" class="ac-ans" aria-live="polite"></p></section>';
  }
  function acBody() {
    var l = acList(), mem = P(rp.p).members, chips = Object.keys(ACT).map(function (k) { return '<button type="button" class="fl-chip ac-c' + (ac.t === k ? ' is-on' : '') + '" data-ac="type" data-k="' + k + '" aria-pressed="' + (ac.t === k) + '">' + ACT[k] + '</button>'; }).join('');
    return '<div class="ac-chips">' + chips + '<button type="button" class="fl-chip" data-ac="mem" aria-haspopup="menu">' + (ac.m === 'all' ? 'All members' : esc(M(ac.m).name.split(' ')[0])) + icon('down', 14) + '</button><button type="button" class="fl-chip" data-ac="days" aria-haspopup="menu">' + ACD[ac.days] + icon('down', 14) + '</button></div>' +
      '<div class="ac-grid"><section class="rp-c ac-feed" aria-labelledby="ac-hf"><h2 id="ac-hf" class="sr-only">Events</h2>' + acFeed(l) + '</section><div class="ac-side">' + acTypes() + acExportCard() + acAI() + '</div></div>';
  }
  function acDownload(k) {
    var l = acList(), name = 'activity-' + rp.p + '.' + k, txt, mime;
    if (!l.length) { toast('Nothing to export with these filters.'); return; }
    if (k === 'json') { txt = JSON.stringify(l.map(function (e) { return { when: new Date(acTs(e)).toISOString().slice(0, 10) + ' ' + acTime(e), member: M(e.who).name, type: e.t, event: acPlain(e) }; }), null, 2); mime = 'application/json'; }
    else { txt = 'Date,Time,Member,Type,Event\n' + l.map(function (e) { return [new Date(acTs(e)).toISOString().slice(0, 10), acTime(e), M(e.who).name, e.t, acPlain(e)].map(function (v) { return '"' + String(v).replace(/"/g, '""') + '"'; }).join(','); }).join('\n'); mime = 'text/csv'; }
    var a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([txt], { type: mime })); a.download = name; document.body.appendChild(a); a.click(); a.remove(); toast(name + ' downloaded (' + l.length + ' events).');
  }
  function renderActivity() {
    pageEl.className = 'page page--files page--rp page--ac';
    pageEl.innerHTML = '<div class="fl-top"><div><span class="pl-eye fl-eye">Audit trail</span><h1>Activity log</h1><p>Every change in ' + esc(rpProj().name) + ': tasks, comments, files and members.</p></div><div class="pl-tools rp-tools"><label class="ac-s">' + icon('search', 16) + '<span class="sr-only">Search activity</span><input id="ac-search" type="search" placeholder="Search activity" value="' + esc(ac.q) + '"></label><button class="btn btn--dark" type="button" data-act="toast" data-msg="New report is the next page to build.">' + icon('plus', 18) + 'New report</button></div></div><div id="ac-res">' + acBody() + '</div>';
  }
  function acRedraw() { var b = $('#ac-res'); if (b) b.innerHTML = acBody(); }
  document.addEventListener('input', function (e) { if (ctx.page === 'reports-activity' && e.target.id === 'ac-search') { ac.q = e.target.value; ac.n = 10; var f = $('.ac-feed'); if (f) f.innerHTML = '<h2 class="sr-only">Events</h2>' + acFeed(acList()); } });
  document.addEventListener('submit', function (e) { if (ctx.page !== 'reports-activity' || e.target.id !== 'ac-form') return; e.preventDefault(); $('#ac-ans').textContent = acAnswer($('#ac-q').value); });
  document.addEventListener('click', function (e) {
    if (ctx.page !== 'reports-activity') return; var b = e.target.closest('[data-ac]'); if (!b) return; var a = b.getAttribute('data-ac');
    if (a === 'row') { var id = b.getAttribute('data-id'); ac.open = ac.open === id ? '' : id; var f = $('.ac-feed'); f.innerHTML = '<h2 class="sr-only">Events</h2>' + acFeed(acList()); var r = $('.ac-row[data-id="' + id + '"]'); if (r) r.focus(); }
    else if (a === 'more') { ac.n += 10; $('.ac-feed').innerHTML = '<h2 class="sr-only">Events</h2>' + acFeed(acList()); }
    else if (a === 'type') { ac.t = b.getAttribute('data-k'); ac.n = 10; acRedraw(); var c = $('.ac-c.is-on'); if (c) c.focus(); }
    else if (a === 'mem') { e.stopPropagation(); var m = { all: 'All members' }; P(rp.p).members.forEach(function (id) { m[id] = M(id).name; }); rpPick(b, m, ac.m, function (v) { ac.m = v; ac.n = 10; acRedraw(); }); }
    else if (a === 'days') { e.stopPropagation(); rpPick(b, ACD, ac.days, function (v) { ac.days = +v; ac.n = 10; acRedraw(); }); }
    else if (a === 'export') { var k = b.getAttribute('data-k'); if (k === 'pdf') { toast('Choose "Save as PDF" in the print window.'); setTimeout(function () { window.print(); }, 500); } else acDownload(k); }
  });

  /* ---------- 7n. Export and share ---------- */
  var EXR = [['ins', 'Project insights'], ['mem', 'Member performance'], ['spr', 'Sprint 3 report'], ['act', 'Activity log']];
  var EXF = { pdf: 'PDF', xlsx: 'XLSX', csv: 'CSV' };
  var EXQ = { mon: 'Every Monday at 09:00', fri: 'Every Friday at 17:00', day: 'Every day at 08:00', month: 'First of the month at 09:00' };
  var EXKEY = 'protask.reports.v1';
  var ex = { fmt: { ins: 'pdf', mem: 'pdf', spr: 'pdf', act: 'csv' }, sel: 'ins', s: { rep: 'ins', freq: 'mon', fmt: 'pdf', rec: [], draft: '', msg: '', err: '' }, st: { list: [], comments: true } };
  try { var exSaved = JSON.parse(localStorage.getItem(EXKEY) || '{}'); if (Array.isArray(exSaved.list)) ex.st.list = exSaved.list.filter(function (x) { return x && x.rep && x.rec; }); if (typeof exSaved.comments === 'boolean') ex.st.comments = exSaved.comments; } catch (e) { }
  function exSave() { try { localStorage.setItem(EXKEY, JSON.stringify(ex.st)); } catch (e) { } }
  function exName(k) { return EXR.filter(function (r) { return r[0] === k; })[0][1]; }
  function exData(k) {
    var head, rows;
    if (k === 'ins') { var m = rpMetrics(); head = ['Metric', 'Value']; rows = [['Tasks in scope', m.n], ['Done', m.done], ['Completion', m.comp + '%'], ['On time', m.ontime + '%'], ['Overdue', m.over], ['At risk', m.risk], ['In review', m.rev], ['Health score', m.health + ' (' + m.state + ')']]; }
    else if (k === 'mem') { head = ['Member', 'Tasks', 'Done', 'Open', 'Overdue', 'On time', 'Open workload (h)']; rows = rpMembers().map(function (x) { return [M(x.id).name, x.n, x.done, x.open, x.over, x.ontime + '%', x.hours]; }); }
    else if (k === 'spr') { head = ['Task', 'Owner', 'Status', 'Priority', 'Due']; rows = tasks.filter(function (t) { return t.p === rp.p && t.due >= SPR.start && t.due <= SPR.end; }).map(function (t) { return [t.title, M(t.who).name, STATUS[t.status].n, t.priority, dueLabel(t)]; }); }
    else { head = ['Date', 'Time', 'Member', 'Type', 'Event']; rows = (DATA.actLog || []).filter(function (e) { return e.p === rp.p && e.ago <= rp.d; }).sort(function (a, b) { return a.ago - b.ago; }).map(function (e) { return [new Date(acTs(e)).toISOString().slice(0, 10), acTime(e), M(e.who).name, e.t, acPlain(e)]; }); }
    return { head: head, rows: rows };
  }
  function exTable(d, max) { return '<table><thead><tr>' + d.head.map(function (h) { return '<th scope="col">' + esc(h) + '</th>'; }).join('') + '</tr></thead><tbody>' + (d.rows.length ? d.rows.slice(0, max || 999).map(function (r) { return '<tr>' + r.map(function (c) { return '<td>' + esc(String(c)) + '</td>'; }).join('') + '</tr>'; }).join('') : '<tr><td colspan="' + d.head.length + '">No data for this period.</td></tr>') + '</tbody></table>'; }
  function exFile(blob, name) { var a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name; document.body.appendChild(a); a.click(); a.remove(); }
  function exDownload(k, f) {
    var d = exData(k), base = 'protask-' + k + '-' + rp.p, title = exName(k) + ' · ' + rpProj().name + ' · ' + RPER[rp.d];
    if (f === 'csv') { exFile(new Blob(['﻿' + [d.head].concat(d.rows).map(function (r) { return r.map(function (v) { return '"' + String(v).replace(/"/g, '""') + '"'; }).join(','); }).join('\n')], { type: 'text/csv' }), base + '.csv'); }
    else if (f === 'xlsx') { exFile(new Blob(['<html><head><meta charset="utf-8"></head><body><h3>' + esc(title) + '</h3>' + exTable(d) + '</body></html>'], { type: 'application/vnd.ms-excel' }), base + '.xls'); }
    else {
      var fr = document.createElement('iframe'); fr.setAttribute('aria-hidden', 'true'); fr.style.cssText = 'position:fixed;width:0;height:0;border:0;right:0;bottom:0'; document.body.appendChild(fr);
      fr.contentDocument.write('<!doctype html><title>' + esc(title) + '</title><style>body{font:14px Arial,sans-serif;margin:32px;color:#14172b}h1{font-size:22px}p{color:#666}table{border-collapse:collapse;width:100%}th,td{border:1px solid #ddd;padding:8px;text-align:left}th{background:#f1f2f8}</style><h1>' + esc(exName(k)) + '</h1><p>' + esc(rpProj().name) + ' · ' + RPER[rp.d] + '</p>' + exTable(d)); fr.contentDocument.close();
      toast('Choose "Save as PDF" in the print window.'); setTimeout(function () { fr.contentWindow.focus(); fr.contentWindow.print(); setTimeout(function () { fr.remove(); }, 1500); }, 400); return;
    }
    toast(exName(k) + ' downloaded as ' + EXF[f] + (f === 'xlsx' ? ' (opens in Excel)' : '') + '.');
  }
  function exRows() {
    return '<ul class="ex-list">' + EXR.map(function (r) {
      var k = r[0], on = ex.sel === k;
      return '<li class="ex-r' + (on ? ' is-sel' : '') + '"><button type="button" class="ex-n" data-ex="sel" data-k="' + k + '" aria-pressed="' + on + '"><span class="ex-ic">' + icon('activity-log', 18) + '</span><span><b>' + r[1] + '</b><small>PDF · XLSX · CSV</small></span></button><button type="button" class="fl-chip" data-ex="fmt" data-k="' + k + '" aria-haspopup="menu" aria-label="Format for ' + r[1] + '">' + EXF[ex.fmt[k]] + icon('down', 12) + '</button><button type="button" class="btn btn--dark" data-ex="dl" data-k="' + k + '" aria-label="Download ' + r[1] + '">Download</button></li>';
    }).join('') + '</ul>';
  }
  function exPreview() {
    var d = exData(ex.sel);
    return '<h2>Preview</h2><div class="ex-paper" aria-label="Preview of ' + esc(exName(ex.sel)) + '"><b>' + esc(exName(ex.sel)) + '</b><small>' + esc(rpProj().name) + ' · ' + RPER[rp.d] + '</small>' + exTable(d, 4) + '</div><button type="button" class="btn btn--line ex-open" data-ex="open">Open preview</button>';
  }
  function exSched() {
    var s = ex.s;
    var opt = function (map, cur) { return Object.keys(map).map(function (k) { return '<option value="' + k + '"' + (k === String(cur) ? ' selected' : '') + '>' + map[k] + '</option>'; }).join(''); };
    var reps = {}; EXR.forEach(function (r) { reps[r[0]] = r[1]; });
    return '<h2>Schedule a digest</h2><form id="ex-form" novalidate class="ex-f"><label class="ex-fl"><span>Report</span><select id="ex-rep">' + opt(reps, s.rep) + '</select></label>' +
      '<label class="ex-fl"><span>Frequency</span><select id="ex-freq">' + opt(EXQ, s.freq) + '</select></label>' +
      '<div class="ex-fl"><span id="ex-rl">Recipients</span><div class="ex-rec" role="group" aria-labelledby="ex-rl">' + s.rec.map(function (m, i) { return '<span class="ex-chip">' + esc(m) + '<button type="button" data-ex="rm" data-i="' + i + '" aria-label="Remove ' + esc(m) + '">' + icon('close', 12) + '</button></span>'; }).join('') + '<input id="ex-mail" type="email" placeholder="name@email.com" value="' + esc(s.draft) + '" autocomplete="off"><button type="button" class="ex-add" data-ex="add" aria-label="Add recipient">' + icon('plus', 16) + '</button></div></div>' +
      '<div class="ex-fl"><span id="ex-fm">Format</span><div class="ex-seg" role="group" aria-labelledby="ex-fm">' + ['pdf', 'xlsx'].map(function (f) { return '<button type="button" class="' + (s.fmt === f ? 'is-on' : '') + '" data-ex="sfmt" data-k="' + f + '" aria-pressed="' + (s.fmt === f) + '">' + EXF[f] + '</button>'; }).join('') + '</div></div>' +
      '<label class="ex-fl"><span>Message (optional)</span><textarea id="ex-msg" rows="3" placeholder="A short note to open the digest">' + esc(s.msg) + '</textarea></label><p class="ex-err" id="ex-err" role="alert">' + esc(s.err) + '</p>' +
      '<div class="ex-ft"><button type="button" class="btn btn--line" data-ex="cancel">Cancel</button><button type="submit" class="btn btn--dark">Schedule</button></div></form>' +
      (ex.st.list.length ? '<h3 class="ex-h3">Scheduled digests</h3><ul class="ex-sl">' + ex.st.list.map(function (x, i) { return '<li><span><b>' + esc(reps[x.rep] || x.rep) + '</b><small>' + EXQ[x.freq] + ' · ' + x.rec.length + ' recipient' + (x.rec.length === 1 ? '' : 's') + ' · ' + EXF[x.fmt] + '</small></span><button type="button" class="btn btn--line" data-ex="del" data-i="' + i + '" aria-label="Delete this digest">Delete</button></li>'; }).join('') + '</ul>' : '');
  }
  function exLink() { return 'protask.space/r/' + slug(rpProj().name); }
  function exShare() {
    return '<h2>Share a link</h2><div class="ex-link"><input id="ex-url" type="text" readonly value="' + exLink() + '" aria-label="Report link"><button type="button" class="btn btn--dark" data-ex="copy">Copy</button></div><p class="rp-mute">Anyone in the project can view this link.</p><div class="ex-cm"><button type="button" class="tgl' + (ex.st.comments ? ' is-on' : '') + '" role="switch" aria-checked="' + ex.st.comments + '" aria-labelledby="ex-cml" data-ex="cm"><i></i></button><span id="ex-cml">Allow comments</span></div>';
  }
  function exGen() {
    var m = rpMetrics(), nm = rpProj().name; return 'Hi team, here is the ' + nm + ' digest for ' + RPER[rp.d].toLowerCase() + '. ' + m.done + ' of ' + m.n + ' tasks are done (' + m.comp + '%), ' + m.over + ' overdue and ' + m.risk + ' at risk. Health score: ' + m.health + ' (' + m.state + ').';
  }
  function renderExport() {
    pageEl.className = 'page page--files page--rp page--ex';
    pageEl.innerHTML = '<div class="fl-top"><div><span class="pl-eye fl-eye">Share &amp; export</span><h1>Send reports to your team</h1><p>Export once, or schedule a digest that arrives automatically.</p></div><div class="pl-tools rp-tools"><button type="button" class="fl-chip" data-ex="per" aria-haspopup="menu">' + RPER[rp.d] + icon('down', 14) + '</button><button class="btn btn--line" type="button" data-ex="share">Share</button><button class="btn btn--dark" type="button" data-act="toast" data-msg="New report is the next page to build.">' + icon('plus', 18) + 'New report</button></div></div>' +
      '<div class="ex-grid"><section class="rp-c" aria-labelledby="ex-h1"><h2 id="ex-h1">Export a report</h2><div id="ex-rows">' + exRows() + '</div></section><section class="rp-c ex-pv" id="ex-pv">' + exPreview() + '</section><section class="rp-c" id="ex-sc">' + exSched() + '</section><section class="rp-c" id="ex-sh">' + exShare() + '</section></div>' +
      '<div class="ex-ai"><span>' + icon('sparkle', 20) + 'ProTask AI can write the digest for you</span><button type="button" class="pl-link" data-ex="ai">Generate with AI</button></div>';
  }
  function exPart() { var a = $('#ex-rows'), b = $('#ex-pv'); if (a) a.innerHTML = exRows(); if (b) b.innerHTML = exPreview(); }
  function exMail() { var v = (ex.s.draft || '').trim(); if (!v) return true; if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(v)) { ex.s.err = '"' + v + '" is not a valid email address. Check it and try again.'; return false; } if (ex.s.rec.indexOf(v) < 0) ex.s.rec.push(v); ex.s.draft = ''; ex.s.err = ''; return true; }
  function exSc(focus) { $('#ex-sc').innerHTML = exSched(); if (focus) { var f = $(focus); if (f) f.focus(); } }
  document.addEventListener('input', function (e) { if (ctx.page !== 'reports-export') return; if (e.target.id === 'ex-mail') ex.s.draft = e.target.value; else if (e.target.id === 'ex-msg') ex.s.msg = e.target.value; });
  document.addEventListener('change', function (e) { if (ctx.page !== 'reports-export') return; if (e.target.id === 'ex-rep') ex.s.rep = e.target.value; else if (e.target.id === 'ex-freq') ex.s.freq = e.target.value; });
  document.addEventListener('keydown', function (e) { if (ctx.page === 'reports-export' && e.target.id === 'ex-mail' && (e.key === 'Enter' || e.key === ',')) { e.preventDefault(); ex.s.draft = e.target.value; exMail(); exSc('#ex-mail'); } });
  document.addEventListener('submit', function (e) {
    if (ctx.page !== 'reports-export' || e.target.id !== 'ex-form') return; e.preventDefault(); ex.s.msg = $('#ex-msg').value;
    if (!exMail()) { exSc('#ex-mail'); return; }
    if (!ex.s.rec.length) { ex.s.err = 'Add at least one recipient email to schedule this digest.'; exSc('#ex-mail'); return; }
    ex.st.list.push({ rep: ex.s.rep, freq: ex.s.freq, fmt: ex.s.fmt, rec: ex.s.rec.slice(), msg: ex.s.msg }); exSave();
    ex.s = { rep: ex.s.rep, freq: ex.s.freq, fmt: ex.s.fmt, rec: [], draft: '', msg: '', err: '' }; exSc(); toast('Digest scheduled. It is saved in this browser; sending e-mails needs the server part.');
  });
  document.addEventListener('click', function (e) {
    if (ctx.page !== 'reports-export') return; var b = e.target.closest('[data-ex]'); if (!b) return; var a = b.getAttribute('data-ex'), k = b.getAttribute('data-k'), i = +b.getAttribute('data-i');
    if (a === 'sel') { ex.sel = k; exPart(); var s = $('.ex-n[data-k="' + k + '"]'); if (s) s.focus(); }
    else if (a === 'dl') exDownload(k, ex.fmt[k]);
    else if (a === 'fmt') { e.stopPropagation(); rpPick(b, EXF, ex.fmt[k], function (v) { ex.fmt[k] = v; exPart(); }); }
    else if (a === 'per') { e.stopPropagation(); rpPick(b, RPER, rp.d, function (v) { rp.d = +v; renderExport(); }); }
    else if (a === 'share') { var u = $('#ex-url'); u.scrollIntoView({ block: 'center' }); u.focus(); u.select(); }
    else if (a === 'open') {
      var m = modalShell('ex-prev', esc(exName(ex.sel)), esc(rpProj().name) + ' · ' + RPER[rp.d], '<div class="ex-full">' + exTable(exData(ex.sel)) + '</div><div class="foot"><button type="button" class="btn btn--line" data-close="1">Close</button><button type="button" class="btn btn--dark" data-dl="1">Download ' + EXF[ex.fmt[ex.sel]] + '</button></div>');
      m.addEventListener('click', function (ev) { if (ev.target.closest('[data-close]')) closeOverlay(); else if (ev.target.closest('[data-dl]')) exDownload(ex.sel, ex.fmt[ex.sel]); }); openOverlay(m, '[data-close]');
    }
    else if (a === 'add') { ex.s.draft = $('#ex-mail').value; exMail(); exSc('#ex-mail'); }
    else if (a === 'rm') { ex.s.rec.splice(i, 1); exSc('#ex-mail'); }
    else if (a === 'sfmt') { ex.s.fmt = k; exSc(); }
    else if (a === 'cancel') { ex.s = { rep: 'ins', freq: 'mon', fmt: 'pdf', rec: [], draft: '', msg: '', err: '' }; exSc(); }
    else if (a === 'del') { ex.st.list.splice(i, 1); exSave(); exSc(); toast('Digest deleted.'); }
    else if (a === 'cm') { ex.st.comments = !ex.st.comments; exSave(); $('#ex-sh').innerHTML = exShare(); var t = $('.ex-cm .tgl'); if (t) t.focus(); }
    else if (a === 'copy') { var url = 'https://' + exLink(), done = function () { toast('Link copied.'); }; if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(url).then(done, function () { $('#ex-url').select(); toast('Press Ctrl+C to copy the selected link.'); }); else { $('#ex-url').select(); toast('Press Ctrl+C to copy the selected link.'); } }
    else if (a === 'ai') { ex.s.msg = exGen(); exSc('#ex-msg'); $('#ex-sc').scrollIntoView({ block: 'nearest' }); toast('Draft added to the digest message. Edit it before scheduling.'); }
  });

  /* ---------- 7o. Settings (profile) ---------- */
  var SKEY = 'protask.settings.v1';
  var STT = { profile: 'Profile', security: 'Account & security', notifications: 'Notifications', preferences: 'Preferences', privacy: 'Privacy & data', project: 'Project settings', members: 'Members' };
  var STK = ['full', 'display', 'role', 'loc', 'bio', 'photo'];
  var pf = null, pfTimer = null;
  try { var _sv = JSON.parse(localStorage.getItem(SKEY)); if (_sv && _sv.profile && typeof _sv.profile === 'object') STK.forEach(function (k) { if (typeof _sv.profile[k] === 'string') sv.profile[k] = _sv.profile[k]; }); } catch (e) { }
  var NTL = { '0': 'On the day', '1d': '1 day before', '2d': '2 days before', '3d': '3 days before' }, NTD = { off: 'Off', mon9: 'Monday 09:00', fri17: 'Friday 17:00', sun18: 'Sunday 18:00' };
  try { var _nt = JSON.parse(localStorage.getItem(SKEY)); if (_nt && _nt.nt) { Object.keys(sv.nt.a).forEach(function (k) { if (typeof _nt.nt.a[k] === 'boolean') sv.nt.a[k] = _nt.nt.a[k]; }); Object.keys(sv.nt.e).forEach(function (k) { var v = _nt.nt.e[k]; if (k === 'digest' ? NTD[v] : typeof v === 'boolean') sv.nt.e[k] = v; }); if (NTL[_nt.nt.lead]) sv.nt.lead = _nt.nt.lead; } } catch (e) { }
  function svSave() { try { localStorage.setItem(SKEY, JSON.stringify(sv)); return true; } catch (e) { return false; } }
  function settingsPanelHTML() {
    var item = function (k, ic, label) { return '<a class="pn-i' + (ctx.s === k ? ' is-active' : '') + '" href="settings.html?s=' + k + '"' + (ctx.s === k ? ' aria-current="page"' : '') + '>' + icon(ic, 18) + '<span class="pn-l">' + label + '</span></a>'; };
    return '<div class="pn-head"><h2>Settings</h2></div><div class="pn-scroll">' + item('profile', 'profile', 'Profile') + item('security', 'security', 'Account & security') + item('notifications', 'bell', 'Notifications') + item('preferences', 'filter', 'Preferences') + item('privacy', 'privacy', 'Privacy & data') +
      '<div class="pn-h"><span>Project</span></div>' + (rpProj() ? item('project', 'project', esc(rpProj().name)) : '') + item('members', 'members', 'Members') + '</div>';
  }
  function pfInit() { pf = {}; STK.forEach(function (k) { pf[k] = sv.profile[k]; }); }
  function pfDirty() { return !!pf && STK.some(function (k) { return pf[k] !== sv.profile[k]; }); }
  function pfErr(k) {
    var v = (pf[k] || '').trim();
    if (k === 'full') return v.length < 2 ? 'Enter your full name (at least 2 characters).' : '';
    if (k === 'display') return !v ? 'Enter the name your teammates will see.' : '';
    return '';
  }
  function pfAvatarHTML() { return pf.photo ? '<img src="' + pf.photo + '" alt="Your photo">' : '<span aria-hidden="true">' + esc(initialsFL(pf.full)) + '</span>'; }
  function pfRow(k, label, ctl, hint) { return '<div class="st-row"><label for="st-' + k + '">' + label + '</label><div class="st-val">' + ctl + (hint ? '<small id="st-h-' + k + '">' + hint + '</small>' : '') + '<span class="msg-e" id="st-e-' + k + '" role="alert"></span></div></div>'; }
  function pfInput(k, ph, max, extra) { return '<input id="st-' + k + '" data-pf="' + k + '" type="text" maxlength="' + max + '" value="' + esc(pf[k]) + '" placeholder="' + ph + '" autocomplete="off"' + (extra || '') + '>'; }
  function renderSettings() {
    pageEl.className = 'page page--files page--st';
    var s = ctx.s;
    if (s === 'security') { renderSecurity(); return; }
    if (s === 'notifications') { renderNotifs(); return; }
    if (s === 'preferences') { renderPrefs(); return; }
    if (s === 'privacy') { renderPrivacy(); return; }
    if (s === 'project') { renderProject(); return; }
    if (s === 'members') { renderMembers(); return; }
    if (s !== 'profile') {
      pageEl.innerHTML = '<div class="st-top"><span class="st-pill">' + esc(STT[s]) + '</span><h1>' + esc(STT[s]) + '</h1><p>This settings screen is the next one to build.</p></div><div class="st-card st-soon"><p>Send the reference image for this screen and it will follow the same layout as Profile.</p><a class="btn btn--line" href="settings.html">Back to Profile</a></div>';
      return;
    }
    if (!pf) pfInit();
    var acc = DATA.account || { email: '', verified: false }, dirty = pfDirty();
    pageEl.innerHTML = '<div class="st-top"><span class="st-pill">Profile</span><h1>Your profile</h1><p>This information is visible to your teammates.</p></div>' +
      '<form class="st-card" id="st-form" novalidate><div class="st-head"><div class="st-av-w"><div class="st-av" id="st-av">' + pfAvatarHTML() + '</div><button type="button" class="st-cam" data-st="pick" aria-label="Upload photo"><svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="M4 8h3l2-3h6l2 3h3v11H4z"/><circle cx="12" cy="13" r="3.5"/></svg></button></div>' +
      '<div class="st-ph"><div class="st-btns"><button type="button" class="btn btn--line" data-st="pick"><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="M12 16V4M7 9l5-5 5 5M4 20h16"/></svg>Upload photo</button><button type="button" class="btn btn--line" data-st="init">Use initials</button></div><small id="st-pe-h">PNG or JPG, max 2 MB</small><span class="msg-e" id="st-pe" role="alert"></span><input type="file" id="st-file" accept=".png,.jpg,.jpeg,image/png,image/jpeg" hidden></div></div>' +
      pfRow('full', 'Full name', pfInput('full', 'Your full name', 60, ' autocomplete="name" required')) +
      pfRow('display', 'Display name', pfInput('display', 'How teammates see you', 24, ' required'), '') +
      '<div class="st-row"><span class="st-lb" id="st-em-l">Email</span><div class="st-val st-em"><span aria-labelledby="st-em-l">' + esc(acc.email) + '</span>' + (acc.verified ? '<span class="badge b-green st-ok">' + icon('check', 12) + 'Verified</span>' : '<span class="badge b-amber">Not verified</span>') + '<button type="button" class="pl-link st-rs" data-st="resend">Resend verification</button></div></div>' +
      pfRow('role', 'Role', pfInput('role', 'e.g. Designer', 40, ' list="st-roles"') + '<datalist id="st-roles"><option value="Project lead"><option value="Project admin"><option value="Developer"><option value="Designer"><option value="Researcher"><option value="Marketing"><option value="Student"></datalist>') +
      pfRow('loc', 'Location', pfInput('loc', 'City or country (optional)', 60)) +
      pfRow('bio', 'Bio', '<textarea id="st-bio" data-pf="bio" rows="2" maxlength="160" aria-describedby="st-h-bio">' + esc(pf.bio) + '</textarea>', 'Visible to project members only. <span id="st-cnt">' + pf.bio.length + '/160</span>') +
      '<div class="st-foot"><span class="st-dirty" id="st-dirty"' + (dirty ? '' : ' hidden') + '>Unsaved changes</span><button type="button" class="btn btn--quiet" data-st="discard" id="st-disc">Discard</button><button type="submit" class="btn btn--dark" id="st-save"' + (dirty ? '' : ' disabled') + '>Save changes</button></div></form>';
  }
  function pfUI() {
    var d = pfDirty(), a = $('#st-av'), b = $('#st-save'), t = $('#st-dirty'); if (a) a.innerHTML = pfAvatarHTML(); if (b) b.disabled = !d; if (t) t.hidden = !d;
    var c = $('#st-cnt'); if (c) c.textContent = pf.bio.length + '/160';
  }
  function pfShowErr(k) { var e = $('#st-e-' + k), i = $('#st-' + k), m = pfErr(k); if (e) e.textContent = m; if (i) i.setAttribute('aria-invalid', m ? 'true' : 'false'); return m; }
  function pfPhoto(file) {
    var e = $('#st-pe'); e.textContent = '';
    if (!/^image\/(png|jpeg)$/.test(file.type)) { e.textContent = 'Choose a PNG or JPG file.'; return; }
    if (file.size > 2 * 1024 * 1024) { e.textContent = 'This file is ' + (file.size / 1048576).toFixed(1) + ' MB. Choose one under 2 MB.'; return; }
    var r = new FileReader();
    r.onload = function () {
      var img = new Image();
      img.onload = function () {
        var s = Math.min(img.width, img.height), c = document.createElement('canvas'); c.width = c.height = 256; var x = c.getContext('2d'); x.fillStyle = '#fff'; x.fillRect(0, 0, 256, 256);
        x.drawImage(img, (img.width - s) / 2, (img.height - s) / 2, s, s, 0, 0, 256, 256); pf.photo = c.toDataURL('image/jpeg', 0.85); pfUI();
      };
      img.onerror = function () { e.textContent = 'This image could not be read. Try another file.'; };
      img.src = r.result;
    };
    r.onerror = function () { e.textContent = 'This file could not be read. Try again.'; };
    r.readAsDataURL(file);
  }
  function pfSave() {
    var first = null; ['full', 'display'].forEach(function (k) { if (pfShowErr(k) && !first) first = k; });
    if (first) { $('#st-' + first).focus(); return; }
    var old = {}; STK.forEach(function (k) { old[k] = sv.profile[k]; sv.profile[k] = (pf[k] || '').trim(); }); sv.profile.photo = pf.photo;
    if (!svSave()) { STK.forEach(function (k) { sv.profile[k] = old[k]; }); $('#st-pe').textContent = 'The photo could not be saved because browser storage is full. Try a smaller image.'; toast('Profile not saved.'); return; }
    try { var pr = JSON.parse(localStorage.getItem('protask.profile')) || {}; pr.displayName = sv.profile.display; pr.name = sv.profile.full; localStorage.setItem('protask.profile', JSON.stringify(pr)); } catch (e) { }
    var me = $('.rail-me'); if (me) me.innerHTML = avatar(DATA.me, 38) + '<i class="st online"></i>';
    pfInit(); renderSettings(); toast('Profile saved.');
  }
  window.addEventListener('beforeunload', function (e) { if (ctx.page === 'settings' && ctx.s === 'profile' && pfDirty()) { e.preventDefault(); e.returnValue = ''; } });
  document.addEventListener('input', function (e) { if (ctx.page !== 'settings' || !pf) return; var k = e.target.getAttribute && e.target.getAttribute('data-pf'); if (!k) return; pf[k] = e.target.value; if (e.target.getAttribute('aria-invalid') === 'true') pfShowErr(k); pfUI(); });
  document.addEventListener('focusout', function (e) { if (ctx.page !== 'settings' || !pf) return; var k = e.target.getAttribute && e.target.getAttribute('data-pf'); if (k && (k === 'full' || k === 'display')) pfShowErr(k); });
  document.addEventListener('change', function (e) { if (ctx.page === 'settings' && e.target.id === 'st-file' && e.target.files[0]) { pfPhoto(e.target.files[0]); e.target.value = ''; } });
  document.addEventListener('submit', function (e) { if (ctx.page === 'settings' && e.target.id === 'st-form') { e.preventDefault(); if (pfDirty()) pfSave(); } });
  document.addEventListener('click', function (e) {
    if (ctx.page !== 'settings') return; var b = e.target.closest('[data-st]'); if (!b) return; var a = b.getAttribute('data-st');
    if (a === 'pick') $('#st-file').click();
    else if (a === 'init') { pf.photo = ''; $('#st-pe').textContent = ''; pfUI(); }
    else if (a === 'discard') { pfInit(); renderSettings(); toast('Changes discarded.'); }
    else if (a === 'resend') {
      var n = 30; toast('Verification e-mail sent to ' + (DATA.account || {}).email + ' (simulated).'); b.disabled = true; b.textContent = 'Resend in ' + n + 's';
      clearInterval(pfTimer); pfTimer = setInterval(function () { n--; if (n <= 0 || !document.body.contains(b)) { clearInterval(pfTimer); b.disabled = false; b.textContent = 'Resend verification'; } else b.textContent = 'Resend in ' + n + 's'; }, 1000);
    }
  });

  /* ---------- 7p. Settings: account and security ---------- */
  var COMMON = ['password', 'motdepasse', 'azerty', 'qwerty', '123456', '111111', '000000', 'letmein', 'welcome', 'admin', 'protask', 'iloveyou', 'abcdef', 'bienvenue'];
  var DEVSVG = {
    desktop: '<rect x="3" y="4" width="18" height="12" rx="2"/><path d="M8 20h8M12 16v4"/>',
    laptop: '<rect x="5" y="5" width="14" height="10" rx="1.5"/><path d="M2.5 19h19"/>',
    phone: '<rect x="7" y="2.5" width="10" height="19" rx="2"/><path d="M11 18.5h2"/>'
  };
  if (!sv.sec) sv.sec = { pw: '', sessions: null };
  try { var _sc = JSON.parse(localStorage.getItem(SKEY)); if (_sc && _sc.sec) { if (typeof _sc.sec.pw === 'string') sv.sec.pw = _sc.sec.pw; if (Array.isArray(_sc.sec.sessions)) sv.sec.sessions = _sc.sec.sessions.filter(function (x) { return x && typeof x.id === 'string' && typeof x.name === 'string' && DEVSVG[x.kind] && typeof x.ts === 'number'; }); } } catch (e) { }
  function secThis() {
    var u = navigator.userAgent, br = /Edg\//.test(u) ? 'Edge' : /Firefox\//.test(u) ? 'Firefox' : /Chrome\//.test(u) ? 'Chrome' : /Safari\//.test(u) ? 'Safari' : 'Browser';
    var os = /iPhone/.test(u) ? 'iPhone' : /iPad/.test(u) ? 'iPad' : /Android/.test(u) ? 'Android' : /Windows/.test(u) ? 'Windows' : /Mac OS/.test(u) ? 'Mac' : /Linux/.test(u) ? 'Linux' : 'this device';
    return { id: 'cur', name: br + ' on ' + os, kind: /iPhone|Android|iPad/.test(u) ? 'phone' : /Mac/.test(os) ? 'laptop' : 'desktop', loc: 'Tunis', ts: Date.now(), cur: true };
  }
  function secSessions() {
    if (!sv.sec.sessions) { var n = Date.now(); sv.sec.sessions = [{ id: 's2', name: 'Chrome on Mac', kind: 'laptop', loc: 'Tunis', ts: n - 26 * 36e5 }, { id: 's3', name: 'Safari on iPhone', kind: 'phone', loc: 'Tunis', ts: n - 2 * 36e5 }]; svSave(); }
    return [secThis()].concat(sv.sec.sessions);
  }
  function secAgo(ts) { var h = Math.floor((Date.now() - ts) / 36e5); return h < 1 ? 'Just now' : h < 24 ? h + ' hour' + (h > 1 ? 's' : '') + ' ago' : Math.floor(h / 24) + ' day' + (h >= 48 ? 's' : '') + ' ago'; }
  function secSha(s) {
    if (!(window.crypto && crypto.subtle && window.TextEncoder)) return Promise.resolve(null);
    return crypto.subtle.digest('SHA-256', new TextEncoder().encode(s)).then(function (b) { return Array.prototype.map.call(new Uint8Array(b), function (x) { return ('0' + x.toString(16)).slice(-2); }).join(''); });
  }
  function secCommon(v) {
    var l = v.toLowerCase();
    return /^(.)\1+$/.test(v) || '01234567890123456789'.indexOf(l) > -1 || COMMON.some(function (w) { return l.indexOf(w) > -1; });
  }
  function secRules(v) { return [['At least 12 characters', v.length >= 12], ['Not a commonly used password', v.length > 0 && !secCommon(v)]]; }
  function secRulesHTML(v) { return secRules(v).map(function (r) { return '<li class="' + (r[1] ? 'is-ok' : '') + '"><i aria-hidden="true">' + (r[1] ? icon('check', 12) : '') + '</i>' + r[0] + '<span class="sr-only">' + (r[1] ? ' (met)' : ' (not met)') + '</span></li>'; }).join(''); }
  function secPw(id, label, auto) {
    return '<div class="sc-row"><label for="' + id + '">' + label + '</label><div class="sc-f"><div class="sc-in"><input id="' + id + '" type="password" autocomplete="' + auto + '" data-sc-f="' + id + '"><button type="button" class="sc-eye" data-sc="eye" data-for="' + id + '" aria-pressed="false" aria-label="Show ' + label.toLowerCase() + '">Show</button></div><span class="msg-e" id="' + id + '-e" role="alert"></span></div></div>';
  }
  function secSessionsHTML() {
    var l = secSessions();
    return '<ul class="sc-ss">' + l.map(function (x) {
      return '<li><span class="sc-dv"><svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + DEVSVG[x.kind] + '</svg></span><span class="sc-dn"><b>' + esc(x.name) + '</b><small>' + esc(x.loc) + ' &middot; ' + (x.cur ? 'Active now' : secAgo(x.ts)) + '</small></span>' +
        (x.cur ? '<span class="badge b-green">This device</span>' : '<button type="button" class="sc-rv" data-sc="revoke" data-id="' + x.id + '" aria-label="Revoke ' + esc(x.name) + '">Revoke</button>') + '</li>';
    }).join('') + '</ul><div class="sc-sf"><span>Signed in on ' + l.length + ' device' + (l.length > 1 ? 's' : '') + '</span><button type="button" class="pl-link" data-sc="signall">Sign out everywhere</button></div>';
  }
  function renderSecurity() {
    pageEl.innerHTML = '<div class="st-top"><span class="st-pill">Security</span><h1>Account &amp; security</h1><p>Manage your password, your sessions and your account.</p></div>' +
      '<section class="st-card sc-card" aria-labelledby="sc-h1"><h2 id="sc-h1">Change password</h2><form id="sc-form" novalidate>' + secPw('sc-cur', 'Current password', 'current-password') + secPw('sc-new', 'New password', 'new-password') + secPw('sc-conf', 'Confirm new password', 'new-password') +
      '<ul class="sc-rl" id="sc-rl" aria-label="Password rules">' + secRulesHTML('') + '</ul><button type="submit" class="btn btn--dark sc-up" id="sc-up">Update password</button></form></section>' +
      '<section class="st-card sc-card" aria-labelledby="sc-h2"><h2 id="sc-h2">Active sessions</h2><div id="sc-sess">' + secSessionsHTML() + '</div></section>' +
      '<section class="st-card sc-card sc-danger" aria-labelledby="sc-h3"><div><h2 id="sc-h3">Delete account</h2><p>This erases your profile and personal data permanently.</p><p>You will be asked to type your password to confirm.</p></div><button type="button" class="btn sc-dbtn" data-sc="delete">Delete my account</button></section>';
  }
  function scErr(id, m) { var e = $('#' + id + '-e'), i = $('#' + id); if (e) e.textContent = m || ''; if (i) i.setAttribute('aria-invalid', m ? 'true' : 'false'); return m; }
  function scCheckNew() {
    var v = $('#sc-new').value; if (!v) return scErr('sc-new', 'Enter a new password.');
    if (v.length < 12) return scErr('sc-new', 'Use at least 12 characters.');
    if (secCommon(v)) return scErr('sc-new', 'That password is too common. Choose one that is harder to guess.');
    return scErr('sc-new', '');
  }
  function scCheckConf() { return scErr('sc-conf', $('#sc-conf').value !== $('#sc-new').value || !$('#sc-conf').value ? 'The two passwords do not match.' : ''); }
  function scUpdate() {
    var cur = $('#sc-cur').value, nw = $('#sc-new').value, bad = null;
    if (!cur) bad = bad || (scErr('sc-cur', 'Enter your current password.'), 'sc-cur'); else scErr('sc-cur', '');
    if (scCheckNew()) bad = bad || 'sc-new'; if (scCheckConf()) bad = bad || 'sc-conf';
    if (bad) { $('#' + bad).focus(); return; }
    var btn = $('#sc-up'); btn.disabled = true; btn.textContent = 'Updating…';
    Promise.all([secSha(cur), secSha(nw)]).then(function (h) {
      btn.disabled = false; btn.textContent = 'Update password';
      if (sv.sec.pw && h[0] && h[0] !== sv.sec.pw) { scErr('sc-cur', 'That is not your current password. Check it and try again.'); $('#sc-cur').focus(); return; }
      if (cur === nw) { scErr('sc-new', 'Choose a password different from your current one.'); $('#sc-new').focus(); return; }
      if (h[1]) sv.sec.pw = h[1]; sv.sec.sessions = [];
      if (!svSave()) { toast('The password could not be saved. Try again.'); return; }
      renderSecurity(); toast('Password updated. Your other devices were signed out.');
    });
  }
  function scConfirm(id, title, lead, body, okLabel, onOk, focus) {
    var m = modalShell(id, title, lead, body + '<div class="foot"><button type="button" class="btn btn--line" data-close="1">Cancel</button><button type="button" class="btn cn-danger" data-ok="1">' + okLabel + '</button></div>');
    m.addEventListener('click', function (e) { if (e.target.closest('[data-close]')) closeOverlay(); else if (e.target.closest('[data-ok]')) onOk(m); });
    openOverlay(m, focus || '[data-close]'); return m;
  }
  function scDelete() {
    var m = scConfirm('m-del', 'Delete your account?', 'Your name, e-mail and photo are erased. Tasks and comments you wrote stay in shared projects, shown as &ldquo;Deleted user&rdquo;. This cannot be undone.',
      '<div class="fld"><label for="sc-dpw">Password</label><input id="sc-dpw" type="password" autocomplete="current-password"><span class="msg-e" id="sc-dpw-e" role="alert"></span></div>', 'Delete my account', function (mm) {
        var v = $('#sc-dpw', mm).value, e = $('#sc-dpw-e', mm); if (!v) { e.textContent = 'Type your password to confirm.'; $('#sc-dpw', mm).focus(); return; }
        secSha(v).then(function (h) {
          if (sv.sec.pw && h && h !== sv.sec.pw) { e.textContent = 'That password is not correct. Check it and try again.'; $('#sc-dpw', mm).focus(); return; }
          try { Object.keys(localStorage).filter(function (k) { return k.indexOf('protask.') === 0; }).forEach(function (k) { localStorage.removeItem(k); }); Object.keys(sessionStorage).filter(function (k) { return k.indexOf('protask.') === 0; }).forEach(function (k) { sessionStorage.removeItem(k); }); } catch (x) { }
          closeOverlay(); toast('Your account was deleted (simulated). Redirecting…'); setTimeout(function () { location.href = 'index.html'; }, 1400);
        });
      }, '#sc-dpw');
    $('#sc-dpw', m).addEventListener('input', function () { $('#sc-dpw-e', m).textContent = ''; });
  }
  document.addEventListener('input', function (e) {
    if (ctx.page !== 'settings' || ctx.s !== 'security') return; var id = e.target.getAttribute && e.target.getAttribute('data-sc-f'); if (!id) return;
    if (id === 'sc-new') { $('#sc-rl').innerHTML = secRulesHTML(e.target.value); if (e.target.getAttribute('aria-invalid') === 'true') scCheckNew(); if ($('#sc-conf').getAttribute('aria-invalid') === 'true') scCheckConf(); }
    else if (e.target.getAttribute('aria-invalid') === 'true') { if (id === 'sc-conf') scCheckConf(); else scErr(id, ''); }
  });
  document.addEventListener('focusout', function (e) { if (ctx.page === 'settings' && ctx.s === 'security') { if (e.target.id === 'sc-new' && e.target.value) scCheckNew(); else if (e.target.id === 'sc-conf' && e.target.value) scCheckConf(); } });
  document.addEventListener('submit', function (e) { if (ctx.page === 'settings' && e.target.id === 'sc-form') { e.preventDefault(); scUpdate(); } });
  document.addEventListener('click', function (e) {
    if (ctx.page !== 'settings' || ctx.s !== 'security') return; var b = e.target.closest('[data-sc]'); if (!b) return; var a = b.getAttribute('data-sc');
    if (a === 'eye') { var i = $('#' + b.getAttribute('data-for')), on = i.type === 'password'; i.type = on ? 'text' : 'password'; b.textContent = on ? 'Hide' : 'Show'; b.setAttribute('aria-pressed', on); b.setAttribute('aria-label', (on ? 'Hide ' : 'Show ') + $('label[for="' + i.id + '"]').textContent.toLowerCase()); }
    else if (a === 'revoke') { var id = b.getAttribute('data-id'); sv.sec.sessions = sv.sec.sessions.filter(function (x) { return x.id !== id; }); svSave(); $('#sc-sess').innerHTML = secSessionsHTML(); toast('Session revoked.'); var r = $('.sc-rv') || $('[data-sc=signall]'); if (r) r.focus(); }
    else if (a === 'signall') { var n = secSessions().length; scConfirm('m-so', 'Sign out everywhere?', 'You will be signed out on all ' + n + ' device' + (n > 1 ? 's' : '') + ', including this one.', '', 'Sign out everywhere', function () { sv.sec.sessions = null; svSave(); closeOverlay(); location.href = 'login.html'; }); }
    else if (a === 'delete') scDelete();
  });

  /* ---------- 7q. Settings: notifications ---------- */
  var NTA = [['assign', 'Task assigned to me', 'When a teammate assigns you a task'], ['due', 'Due soon', 'A task reaches its deadline soon'], ['comment', 'Comments and mentions', 'Someone comments on your task or mentions you'], ['status', 'Status changes', 'A task you follow moves to another column'], ['msg', 'New messages', 'Direct messages and channel replies'], ['invite', 'Invite requests', 'Someone asks to join your project']];
  var NTE = [['digest', 'Weekly digest', 'A summary of your week every Monday'], ['assign', 'Task assignments', 'Send an email when a task is assigned to you'], ['updates', 'Project updates', 'A digest of activity in your projects']];
  var ntTimer = null;
  function ntSwitch(g, k, label, on) { return '<button type="button" class="tgl' + (on ? ' is-on' : '') + '" role="switch" aria-checked="' + on + '" aria-label="' + esc(label) + '" data-nt="' + g + '" data-k="' + k + '"><i></i></button>'; }
  function ntSelect(g, k, label, txt) { return '<button type="button" class="fl-chip nt-sel" data-nt-pick="' + g + '" aria-haspopup="menu" aria-label="' + esc(label) + ': ' + esc(txt) + '"><span>' + esc(txt) + '</span>' + icon('down', 14) + '</button>'; }
  function ntRow(g, r, i) {
    var id = 'nt-' + g + '-' + r[0], ctl;
    if (g === 'a' && r[0] === 'due') ctl = ntSelect('lead', 'lead', 'Due soon reminder', NTL[sv.nt.lead]);
    else if (g === 'e' && r[0] === 'digest') ctl = ntSelect('digest', 'digest', 'Weekly digest', NTD[sv.nt.e.digest]);
    else ctl = ntSwitch(g, r[0], r[1], sv.nt[g][r[0]]);
    var desc = g === 'e' && r[0] === 'digest' && sv.nt.e.digest !== 'off' ? 'A summary of your week every ' + NTD[sv.nt.e.digest].split(' ')[0] : g === 'e' && r[0] === 'digest' ? 'You will not receive a weekly summary' : r[2];
    return '<li class="nt-row"><div><b id="' + id + '">' + r[1] + '</b><small>' + desc + '</small></div>' + ctl + '</li>';
  }
  function renderNotifs() {
    pageEl.innerHTML = '<div class="st-top"><span class="st-pill">Notifications</span><h1>Notifications</h1><p>Choose what ProTask tells you about, and where.</p></div>' +
      '<section class="st-card nt-card" aria-labelledby="nt-h1"><h2 id="nt-h1">In-app alerts</h2><ul class="nt-list">' + NTA.map(function (r, i) { return ntRow('a', r, i); }).join('') + '</ul></section>' +
      '<section class="st-card nt-card" aria-labelledby="nt-h2"><h2 id="nt-h2">Email</h2><ul class="nt-list">' + NTE.map(function (r, i) { return ntRow('e', r, i); }).join('') + '</ul></section>' +
      '<div class="ex-ai nt-note">' + '<span>' + icon('sparkle', 20) + 'You can change these settings per project.</span><a class="pl-link" href="settings.html?s=project">Manage per project</a></div><p class="sr-only" id="nt-live" role="status" aria-live="polite"></p>';
  }
  function ntSaved() {
    var ok = svSave(), l = $('#nt-live'); if (l) l.textContent = ok ? 'Preference saved.' : 'Could not save. Your browser storage is full or blocked.';
    if (!ok) toast('Could not save this preference. Check your browser storage and try again.');
    else { clearTimeout(ntTimer); ntTimer = setTimeout(function () { if (l) l.textContent = ''; }, 2000); }
    renderSidebar(); var bd = $('#bell-dot'); if (bd) bd.hidden = !unreadCount();
  }
  document.addEventListener('click', function (e) {
    if (ctx.page !== 'settings' || ctx.s !== 'notifications') return;
    var t = e.target.closest('[data-nt]'), p = e.target.closest('[data-nt-pick]');
    if (t) { var g = t.getAttribute('data-nt'), k = t.getAttribute('data-k'), on = !sv.nt[g][k]; sv.nt[g][k] = on; t.classList.toggle('is-on', on); t.setAttribute('aria-checked', on); ntSaved(); }
    else if (p) {
      var w = p.getAttribute('data-nt-pick'), map = w === 'lead' ? NTL : NTD, cur = w === 'lead' ? sv.nt.lead : sv.nt.e.digest;
      rpPick(p, map, cur, function (v) { if (w === 'lead') sv.nt.lead = v; else sv.nt.e.digest = v; renderNotifs(); ntSaved(); var b = $('[data-nt-pick="' + w + '"]'); if (b) b.focus(); });
    }
  });

  /* ---------- 7r. Settings: preferences ---------- */
  var ACC = { purple: ['Purple', '#6647f0', '#ece8fe'], blue: ['Blue', '#2563eb', '#e3ecfd'], green: ['Green', '#0b8a4a', '#dcf5e7'], rose: ['Rose', '#d6336c', '#fde4ee'] };
  var PRL = { en: 'English', fr: 'Français' }, PRT = { light: 'Light', dark: 'Dark', system: 'System' }, PRW = { mon: 'Monday', sun: 'Sunday' }, PRD = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];
  try { var _pr = JSON.parse(localStorage.getItem(SKEY)); if (_pr && _pr.pr) { var o = _pr.pr; if (PRL[o.lang]) sv.pr.lang = o.lang; if (PRT[o.theme]) sv.pr.theme = o.theme; if (ACC[o.accent]) sv.pr.accent = o.accent; if (PRW[o.wk]) sv.pr.wk = o.wk; if (/^\d\d:\d\d$/.test(o.from) && /^\d\d:\d\d$/.test(o.to) && o.from < o.to) { sv.pr.from = o.from; sv.pr.to = o.to; } if (Array.isArray(o.days) && o.days.length === 7) sv.pr.days = o.days.map(function (x) { return x ? 1 : 0; }); if (typeof o.dense === 'boolean') sv.pr.dense = o.dense; if (typeof o.ids === 'boolean') sv.pr.ids = o.ids; } } catch (e) { }
  function applyPrefs() { var a = ACC[sv.pr.accent], r = document.documentElement.style; r.setProperty('--purple', a[1]); r.setProperty('--purple-soft', a[2]); document.documentElement.classList.toggle('dens', !!sv.pr.dense); }
  applyPrefs();
  function prTz() { var tz = '', off = -new Date().getTimezoneOffset(), a = Math.abs(off); try { tz = Intl.DateTimeFormat().resolvedOptions().timeZone || ''; } catch (e) { } return 'UTC' + (off < 0 ? '-' : '+') + ('0' + Math.floor(a / 60)).slice(-2) + ':' + ('0' + a % 60).slice(-2) + (tz && tz.indexOf('Etc/') !== 0 ? ' · ' + tz.split('/').pop().replace(/_/g, ' ') : ''); }
  function prSeg(name, map, cur, label) { return '<div class="pr-seg" role="radiogroup" aria-label="' + label + '">' + Object.keys(map).map(function (k) { return '<label><input type="radio" class="sr-only" name="' + name + '" value="' + k + '"' + (k === cur ? ' checked' : '') + '><span>' + (k === cur ? icon('check', 14) : '') + map[k] + '</span></label>'; }).join('') + '</div>'; }
  // Previews only: dark mode is not built yet, so ProTask stays light.
  function prThemes() {
    var ui = function (c) { return '<span class="pr-ui pr-ui--' + c + '"><span class="pr-ui-rail"><i></i><i></i><i></i></span><span class="pr-ui-page"><i></i><i></i><i></i></span></span>'; };
    var card = function (label, art, on) { return '<li class="pr-th' + (on ? ' is-on' : '') + '"' + (on ? ' aria-current="true"' : '') + '><span class="pr-th-art" aria-hidden="true">' + art + '</span><span class="pr-th-name">' + (on ? icon('check', 14) : '') + label + '</span><small>' + (on ? 'Current theme' : 'Coming soon') + '</small></li>'; };
    return '<ul class="pr-themes" aria-label="Theme">' + card('Light', ui('light'), true) + card('Dark', ui('dark'), false) + card('Auto', ui('light') + ui('dark'), false) + '</ul>';
  }
  function prHint(id, on, txt) { return '<p class="pr-hint" id="' + id + '"' + (on ? '' : ' hidden') + '>' + txt + '</p>'; }
  function renderPrefs() {
    var p = sv.pr, d = p.days;
    pageEl.innerHTML = '<div class="st-top"><span class="st-pill">Preferences</span><h1>Preferences</h1><p>Set up ProTask the way you work.</p></div>' +
      '<section class="st-card sc-card pr-card" aria-labelledby="pr-h1"><h2 id="pr-h1">Language</h2><div class="pr-line">' + prSeg('lang', PRL, p.lang, 'Interface language') + '<div class="pr-tz"><span>Time zone</span><b>' + esc(prTz()) + '</b></div></div>' + prHint('pr-hl', p.lang !== 'en', 'French is saved. The interface stays in English until the translation is added.') + '</section>' +
      '<section class="st-card sc-card pr-card" aria-labelledby="pr-h2"><h2 id="pr-h2">Appearance</h2>' + prThemes() +
      '<h3 class="pr-h3" id="pr-ac">Accent colour</h3><div class="pr-sw" role="radiogroup" aria-labelledby="pr-ac">' + Object.keys(ACC).map(function (k) { return '<label><input type="radio" class="sr-only" name="accent" value="' + k + '"' + (k === p.accent ? ' checked' : '') + '><span style="background:' + ACC[k][1] + '" title="' + ACC[k][0] + '"><em class="sr-only">' + ACC[k][0] + '</em>' + (k === p.accent ? icon('check', 16) : '') + '</span></label>'; }).join('') + '</div></section>' +
      '<section class="st-card sc-card pr-card" aria-labelledby="pr-h3"><h2 id="pr-h3">Calendar</h2><div class="pr-line"><div><span class="pr-l" id="pr-wk">Week starts on</span>' + prSeg('wk', PRW, p.wk, 'Week starts on') + '</div><div class="pr-hrs"><span class="pr-l">Working hours</span><div><label class="sr-only" for="pr-from">From</label><input type="time" id="pr-from" step="1800" value="' + p.from + '"><span aria-hidden="true">to</span><label class="sr-only" for="pr-to">To</label><input type="time" id="pr-to" step="1800" value="' + p.to + '"></div></div></div><p class="msg-e" id="pr-e" role="alert"></p>' +
      '<h3 class="pr-h3" id="pr-wd">Working days</h3><div class="pr-days" role="group" aria-labelledby="pr-wd">' + PRD.map(function (n, i) { return '<label><input type="checkbox" class="sr-only" name="day" value="' + i + '"' + (d[i] ? ' checked' : '') + '><span title="' + n + '"><em class="sr-only">' + n + '</em><i aria-hidden="true">' + n[0] + '</i></span></label>'; }).join('') + '</div></section>' +
      '<section class="st-card sc-card pr-card" aria-labelledby="pr-h4"><h2 id="pr-h4">Display</h2><ul class="nt-list"><li class="nt-row"><div><b>Compact lists</b><small>Tighter spacing on task cards and lists</small></div><button type="button" class="tgl' + (p.dense ? ' is-on' : '') + '" role="switch" aria-checked="' + p.dense + '" aria-label="Compact lists" data-pr="dense"><i></i></button></li><li class="nt-row"><div><b>Show task IDs</b><small>Show a short ID such as PT-12 on task cards</small></div><button type="button" class="tgl' + (p.ids ? ' is-on' : '') + '" role="switch" aria-checked="' + p.ids + '" aria-label="Show task IDs" data-pr="ids"><i></i></button></li></ul></section><p class="sr-only" id="nt-live" role="status" aria-live="polite"></p>';
  }
  function prSaved() { applyPrefs(); ntSaved(); }
  document.addEventListener('change', function (e) {
    if (ctx.page !== 'settings' || ctx.s !== 'preferences') return; var t = e.target, p = sv.pr;
    if (t.name === 'lang' || t.name === 'accent' || t.name === 'wk') { p[t.name] = t.value; var f = t.name; renderPrefs(); prSaved(); var c = $('input[name="' + f + '"]:checked'); if (c) c.focus(); }
    else if (t.name === 'day') { p.days[+t.value] = t.checked ? 1 : 0; prSaved(); }
    else if (t.id === 'pr-from' || t.id === 'pr-to') {
      var a = $('#pr-from').value, b = $('#pr-to').value, er = $('#pr-e');
      if (!a || !b) { er.textContent = 'Enter a start and an end time.'; return; }
      if (a >= b) { er.textContent = 'The end time must be after the start time.'; t.setAttribute('aria-invalid', 'true'); return; }
      er.textContent = ''; $('#pr-from').removeAttribute('aria-invalid'); $('#pr-to').removeAttribute('aria-invalid'); p.from = a; p.to = b; prSaved();
    }
  });
  document.addEventListener('click', function (e) {
    if (ctx.page !== 'settings' || ctx.s !== 'preferences') return; var t = e.target.closest('[data-pr]'); if (!t) return;
    var k = t.getAttribute('data-pr'), on = !sv.pr[k]; sv.pr[k] = on; t.classList.toggle('is-on', on); t.setAttribute('aria-checked', on); prSaved();
  });

  /* ---------- 7s. Settings: privacy and data ---------- */
  try { var _pv = JSON.parse(localStorage.getItem(SKEY)); if (_pv && _pv.pv && typeof _pv.pv.ai === 'boolean') sv.pv.ai = _pv.pv.ai; } catch (e) { }
  var PVL = [['Privacy policy', 'privacy.html'], ['Terms of use', 'terms.html'], ['Cookie policy', 'cookies.html'], ['Legal notice', 'legal-notice.html']];
  function renderPrivacy() {
    pageEl.innerHTML = '<div class="st-top"><span class="st-pill">Privacy</span><h1>Privacy &amp; data</h1><p>Your data belongs to you. See, export or remove it at any time.</p></div>' +
      '<section class="st-card sc-card pr-card" aria-labelledby="pv-h1"><h2 id="pv-h1">Your data</h2><ul class="nt-list"><li class="nt-row"><div><b>Export my data</b><small>Download a copy of your profile, projects, tasks, messages and files</small></div><button type="button" class="btn btn--dark" data-pv="export">Request export</button></li></ul><p class="pv-note">In the full version, a download link is emailed to you within 24 hours. For now, a copy of the data stored in this browser is downloaded straight away.</p></section>' +
      '<section class="st-card sc-card pr-card" aria-labelledby="pv-h2"><h2 id="pv-h2">AI and your data</h2><ul class="nt-list"><li class="nt-row"><div><b>Use my content to improve ProTask AI</b><small>Allow anonymised project content to be used to improve our assistant</small></div><button type="button" class="tgl' + (sv.pv.ai ? ' is-on' : '') + '" role="switch" aria-checked="' + sv.pv.ai + '" aria-label="Use my content to improve ProTask AI" data-pv="ai"><i></i></button></li></ul><p class="pv-note">Your personal data is never used to train models.</p></section>' +
      '<section class="st-card sc-card pr-card" aria-labelledby="pv-h3"><h2 id="pv-h3">Legal</h2><ul class="nt-list pv-legal">' + PVL.map(function (l) { return '<li><a href="' + l[1] + '" target="_blank" rel="noopener">' + l[0] + '<span class="sr-only"> (opens in a new tab)</span>' + icon('chevron-right', 16) + '</a></li>'; }).join('') + '</ul></section>' +
      '<section class="st-card sc-card sc-danger" aria-labelledby="pv-h4"><div><h2 id="pv-h4">Delete account</h2><p>Your profile, projects, messages and files will be permanently removed. For your privacy, some data is anonymised instead of deleted, so aggregate statistics stay accurate and cannot be traced back to you.</p><p class="pv-sub">You will be asked to type your password to confirm.</p></div><button type="button" class="btn sc-dbtn" data-pv="delete">Delete my account</button></section><p class="sr-only" id="nt-live" role="status" aria-live="polite"></p>';
  }
  function pvExport() {
    var o = { exportedAt: new Date().toISOString(), account: { email: (DATA.account || {}).email, name: sv.profile.full, displayName: sv.profile.display, role: sv.profile.role, location: sv.profile.loc, bio: sv.profile.bio }, settings: { notifications: sv.nt, preferences: sv.pr, privacy: sv.pv }, tasks: tasks, other: {} };
    for (var i = 0; i < localStorage.length; i++) { var k = localStorage.key(i); if (k.indexOf('protask.') === 0 && k !== SKEY && k !== KEY) { try { o.other[k] = JSON.parse(localStorage.getItem(k)); } catch (e) { o.other[k] = localStorage.getItem(k); } } }
    exFile(new Blob([JSON.stringify(o, null, 2)], { type: 'application/json' }), 'protask-my-data-' + new Date().toISOString().slice(0, 10) + '.json');
    toast('Your data was downloaded as a JSON file.');
  }
  document.addEventListener('click', function (e) {
    if (ctx.page !== 'settings' || ctx.s !== 'privacy') return; var t = e.target.closest('[data-pv]'); if (!t) return; var a = t.getAttribute('data-pv');
    if (a === 'ai') { sv.pv.ai = !sv.pv.ai; t.classList.toggle('is-on', sv.pv.ai); t.setAttribute('aria-checked', sv.pv.ai); ntSaved(); }
    else if (a === 'export') pvExport();
    else if (a === 'delete') scDelete();
  });

  /* ---------- 7t. Settings: project (general, members) ---------- */
  var PJR = { admin: 'Admin', member: 'Member' }, pjF = null;
  try { var _pj = JSON.parse(localStorage.getItem(SKEY)); if (_pj && _pj.pj && typeof _pj.pj === 'object') Object.keys(_pj.pj).forEach(function (id) {
    var o = _pj.pj[id]; if (!o || typeof o !== 'object') return; var r = { roles: {}, removed: [], invites: [], link: null, archived: !!o.archived, deleted: !!o.deleted, name: typeof o.name === 'string' ? o.name : '', desc: typeof o.desc === 'string' ? o.desc : '' };
    if (o.roles && typeof o.roles === 'object') Object.keys(o.roles).forEach(function (m) { if (PJR[o.roles[m]]) r.roles[m] = o.roles[m]; });
    if (Array.isArray(o.removed)) r.removed = o.removed.filter(function (x) { return typeof x === 'string'; });
    if (Array.isArray(o.invites)) r.invites = o.invites.filter(function (x) { return x && typeof x.id === 'string' && typeof x.email === 'string' && PJR[x.role] && typeof x.ts === 'number'; });
    if (o.link && typeof o.link.tok === 'string' && typeof o.link.ts === 'number') r.link = { tok: o.link.tok, ts: o.link.ts };
    sv.pj[id] = r; }); } catch (e) { }
  function pjS(id) { return sv.pj[id] || (sv.pj[id] = { roles: {}, removed: [], invites: [], link: null, archived: false, deleted: false, name: '', desc: '' }); }
  function pjApply() {
    var gone = [];
    Object.keys(sv.pj).forEach(function (id) {
      var o = sv.pj[id], pr = P(id); if (!pr) return;
      if (o.deleted) { gone.push(id); return; }
      if (o.name) pr.name = o.name; if (o.desc) pr.desc = o.desc;
      pr.members = pr.members.filter(function (m) { return o.removed.indexOf(m) < 0; });
    });
    if (!gone.length || DATA.projects.length <= gone.length) return;
    DATA.projects = DATA.projects.filter(function (x) { return gone.indexOf(x.id) < 0; });
    tasks = tasks.filter(function (t) { return gone.indexOf(t.p) < 0; });
    Object.keys(DATA).forEach(function (k) { if (Array.isArray(DATA[k]) && k !== 'projects') DATA[k] = DATA[k].filter(function (x) { return !(x && typeof x === 'object' && x.p && gone.indexOf(x.p) > -1); }); });
    var f = (DATA.projects[0] || {}).id || 'p1'; if (!P(ctx.p) && ctx.p !== 'all') ctx.p = f; if (!P(rp.p)) rp.p = f; if (!P(fl.p) && fl.p !== 'all') fl.p = f;
  }
  function pjDays(ts) { return Math.max(0, Math.ceil((ts + 7 * 864e5 - Date.now()) / 864e5)); }
  function pjLinkOk(o) { return o.link && pjDays(o.link.ts) > 0; }
  function pjRole(pid, m) { return m === DATA.me ? 'owner' : (pjS(pid).roles[m] || 'member'); }
  function pjRoleName(r) { return r === 'owner' ? 'Owner' : PJR[r]; }
  function pjTok() { var a = new Uint8Array(12); if (window.crypto && crypto.getRandomValues) crypto.getRandomValues(a); else for (var i = 0; i < 12; i++) a[i] = Math.random() * 256; return Array.prototype.map.call(a, function (x) { return ('0' + x.toString(16)).slice(-2); }).join(''); }
  function pjHead(kicker, title, sub) { var o = pjS(rp.p); return '<div class="st-top"><span class="st-pill">' + kicker + '</span>' + (o.archived ? ' <span class="badge b-amber">Archived</span>' : '') + '<h1>' + title + '</h1><p>' + sub + '</p></div>'; }
  function renderProject() {
    var pr = P(rp.p); if (!pjF) pjF = { name: pr.name, desc: pr.desc || '' };
    pageEl.innerHTML = pjHead('Project settings', 'General', 'The name and description your team sees.') +
      '<form class="st-card" id="pj-form" novalidate>' +
      '<div class="st-row"><label for="pj-name">Project name</label><div class="st-val"><input id="pj-name" data-pjf="name" maxlength="60" value="' + esc(pjF.name) + '" autocomplete="off" required><span class="msg-e" id="pj-name-e" role="alert"></span></div></div>' +
      '<div class="st-row"><label for="pj-desc">Description</label><div class="st-val"><textarea id="pj-desc" data-pjf="desc" rows="3" maxlength="200" aria-describedby="pj-cnt">' + esc(pjF.desc) + '</textarea><small id="pj-cnt">' + pjF.desc.length + '/200</small></div></div>' +
      '<div class="st-foot"><span class="st-dirty" id="pj-dirty" hidden>Unsaved changes</span><button type="button" class="btn btn--quiet" data-pj="discard">Discard</button><button type="submit" class="btn btn--dark" id="pj-save" disabled>Save changes</button></div></form><p class="sr-only" id="nt-live" role="status" aria-live="polite"></p>';
  }
  function pjDirty() { var pr = P(rp.p); return pjF && (pjF.name !== pr.name || pjF.desc !== (pr.desc || '')); }
  function pjUI() { var d = pjDirty(); $('#pj-save').disabled = !d; $('#pj-dirty').hidden = !d; $('#pj-cnt').textContent = pjF.desc.length + '/200'; }
  function pjSaveGeneral() {
    var n = pjF.name.trim(), e = $('#pj-name-e'), i = $('#pj-name');
    if (n.length < 2) { e.textContent = 'Enter a project name (at least 2 characters).'; i.setAttribute('aria-invalid', 'true'); i.focus(); return; }
    if (DATA.projects.some(function (x) { return x.id !== rp.p && x.name.toLowerCase() === n.toLowerCase(); })) { e.textContent = 'Another project already uses this name.'; i.setAttribute('aria-invalid', 'true'); i.focus(); return; }
    var pr = P(rp.p), o = pjS(rp.p); pr.name = o.name = n; pr.desc = o.desc = pjF.desc.trim(); pjF = null;
    if (!svSave()) toast('Could not save. Your browser storage is full or blocked.'); else toast('Project saved.');
    renderSidebar(); renderProject();
  }
  function pjMembersHTML() {
    var pr = P(rp.p);
    return pr.members.map(function (id) {
      var m = M(id), r = pjRole(rp.p, id);
      return '<li class="pj-m">' + avatar(id, 40) + '<div class="pj-n"><b>' + esc(m.name) + '</b><small>' + pjRoleName(r) + '</small></div>' +
        (r === 'owner' ? '<span class="badge b-purple pj-ow">Owner</span>' : '<button type="button" class="fl-chip pj-rs" data-pj="role" data-id="' + id + '" aria-haspopup="menu" aria-label="Role of ' + esc(m.name) + ': ' + pjRoleName(r) + '"><span>' + pjRoleName(r) + '</span>' + icon('down', 14) + '</button><button type="button" class="pl-link pj-rm" data-pj="remove" data-id="' + id + '" aria-label="Remove ' + esc(m.name) + '">Remove</button>') + '</li>';
    }).join('');
  }
  function pjInvitesHTML() {
    var o = pjS(rp.p), l = o.invites.filter(function (x) { return pjDays(x.ts) > 0; });
    return l.length ? '<h3 class="pr-h3">Pending invites</h3><ul class="pj-inv">' + l.map(function (x) { return '<li><span><b>' + esc(x.email) + '</b><small>' + PJR[x.role] + ' · expires in ' + pjDays(x.ts) + ' day' + (pjDays(x.ts) > 1 ? 's' : '') + '</small></span><button type="button" class="pl-link" data-pj="revinv" data-id="' + x.id + '" aria-label="Revoke invite for ' + esc(x.email) + '">Revoke</button></li>'; }).join('') + '</ul>' : '';
  }
  function pjLinkHTML() {
    var o = pjS(rp.p), ok = pjLinkOk(o);
    return '<div class="pj-link"><span class="pj-lic" aria-hidden="true">' + icon('link', 20) + '</span><div><b>Copy invite link</b><small>' + (ok ? 'Anyone with the link can request access' : (o.link ? 'The last link expired. Create a new one.' : 'No active link. Create one to share it yourself.')) + '</small></div>' +
      (ok ? '<span class="badge b-purple">Expires in ' + pjDays(o.link.ts) + ' days</span><button type="button" class="btn btn--dark" data-pj="copy">Copy link</button><button type="button" class="pl-link" data-pj="revlink">Revoke link</button>' : '<button type="button" class="btn btn--dark" data-pj="mklink">Create link</button>') + '</div>';
  }
  function pjColsHTML() {
    var pid = rp.p; return Object.keys(STATUS).map(function (k) { var n = tasks.filter(function (t) { return t.p === pid && t.status === k; }).length; return '<li><i class="sb-dot" style="background:' + STATUS[k].c + '" aria-hidden="true"></i><b>' + STATUS[k].n + '</b><span class="badge b-grey">' + n + ' task' + (n === 1 ? '' : 's') + '</span></li>'; }).join('');
  }
  function renderMembers() {
    var pr = P(rp.p), o = pjS(rp.p), n = pr.members.length;
    pageEl.innerHTML = pjHead('Project settings', 'Members', n + ' ' + (n === 1 ? 'person has' : 'people have') + ' access to ' + esc(pr.name) + '.') +
      '<section class="st-card pr-card" aria-labelledby="pj-h1"><h2 id="pj-h1">Invite people</h2><form class="pj-iv" id="pj-inv" novalidate><div class="pj-ifl"><label class="sr-only" for="pj-mail">Email address</label><input id="pj-mail" type="email" inputmode="email" autocomplete="off" placeholder="name@school.tn"><span class="msg-e" id="pj-mail-e" role="alert"></span></div>' +
      '<button type="button" class="fl-chip pj-rs" id="pj-irole" data-pj="irole" data-v="member" aria-haspopup="menu" aria-label="Role for the invite: Member"><span>Member</span>' + icon('down', 14) + '</button><button type="submit" class="btn btn--dark">Send invite</button></form>' +
      '<div id="pj-link">' + pjLinkHTML() + '</div><div id="pj-pend">' + pjInvitesHTML() + '</div><p class="pv-note">Admins manage members and settings. Members work on tasks. Invites expire after 7 days and can be revoked at any time.</p></section>' +
      '<section class="st-card pr-card" aria-labelledby="pj-h2"><h2 id="pj-h2">Project members</h2><ul class="pj-ml" id="pj-ml">' + pjMembersHTML() + '</ul></section>' +
      '<div class="pj-two"><section class="st-card pr-card" aria-labelledby="pj-h3"><h2 id="pj-h3">Board columns</h2><ul class="pj-cols">' + pjColsHTML() + '</ul><p class="pv-note">These four columns are the same for every project in this version.</p></section>' +
      '<section class="st-card pr-card sc-danger pj-dz" aria-labelledby="pj-h4"><div><h2 id="pj-h4">Danger zone</h2><h3 class="pj-dh">Archive or delete this project</h3><p>' + (o.archived ? 'This project is archived. It stays visible with an Archived label and you can restore it at any time.' : 'Archiving marks the project as finished and keeps its data. Deleting removes the project, its tasks and its files permanently.') + '</p></div><div class="pj-dbs"><button type="button" class="btn sc-dbtn" data-pj="archive">' + (o.archived ? 'Restore project' : 'Archive project') + '</button><button type="button" class="pl-link pj-del" data-pj="delete">Delete project</button></div></section></div><p class="sr-only" id="nt-live" role="status" aria-live="polite"></p>';
  }
  function pjCommit(msg) { if (!svSave()) toast('Could not save. Your browser storage is full or blocked.'); else if (msg) toast(msg); }
  function pjCopy(txt) {
    var done = function () { toast('Invite link copied.'); }, fb = function () { var i = document.createElement('input'); i.value = txt; i.setAttribute('readonly', ''); i.style.cssText = 'position:fixed;opacity:0'; document.body.appendChild(i); i.select(); var ok = false; try { ok = document.execCommand('copy'); } catch (e) { } i.remove(); if (ok) done(); else toast('Could not copy automatically. Copy this link: ' + txt); };
    if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(txt).then(done, fb); else fb();
  }
  function pjSend() {
    var i = $('#pj-mail'), er = $('#pj-mail-e'), v = i.value.trim().toLowerCase(), o = pjS(rp.p), role = $('#pj-irole').getAttribute('data-v');
    var msg = !v ? 'Enter an email address.' : !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(v) ? 'Enter a valid email address, such as name@school.tn.' : v === ((DATA.account || {}).email || '').toLowerCase() ? 'This is your own address. Invite someone else.' : o.invites.some(function (x) { return x.email === v && pjDays(x.ts) > 0; }) ? 'This email already has a pending invite.' : '';
    er.textContent = msg; i.setAttribute('aria-invalid', msg ? 'true' : 'false'); if (msg) { i.focus(); return; }
    o.invites.push({ id: 'iv' + Date.now().toString(36), email: v, role: role, ts: Date.now() }); i.value = ''; pjCommit('Invite sent to ' + v + ' (simulated).'); $('#pj-pend').innerHTML = pjInvitesHTML();
  }
  document.addEventListener('submit', function (e) {
    if (ctx.page !== 'settings') return;
    if (e.target.id === 'pj-form') { e.preventDefault(); if (pjDirty()) pjSaveGeneral(); }
    else if (e.target.id === 'pj-inv') { e.preventDefault(); pjSend(); }
  });
  document.addEventListener('input', function (e) {
    if (ctx.page !== 'settings') return; var k = e.target.getAttribute && e.target.getAttribute('data-pjf');
    if (k && pjF) { pjF[k] = e.target.value; if (k === 'name') { $('#pj-name-e').textContent = ''; e.target.setAttribute('aria-invalid', 'false'); } pjUI(); }
    else if (e.target.id === 'pj-mail') { $('#pj-mail-e').textContent = ''; e.target.setAttribute('aria-invalid', 'false'); }
  });
  function pjDeleteModal() {
    var pr = P(rp.p);
    if (DATA.projects.length < 2) { toast('You need at least one project. Create another one before deleting this one.'); return; }
    var n = tasks.filter(function (t) { return t.p === rp.p; }).length;
    var m = scConfirm('m-pjdel', 'Delete ' + esc(pr.name) + '?', 'This permanently removes the project, its ' + n + ' task' + (n === 1 ? '' : 's') + ' and its files. This cannot be undone.', '<div class="fld"><label for="pj-dn">Type <b>' + esc(pr.name) + '</b> to confirm</label><input id="pj-dn" autocomplete="off"></div>', 'Delete project', function () {
      if ($('#pj-dn').value.trim() !== pr.name) return; pjS(rp.p).deleted = true; pjCommit(); closeOverlay(); location.href = 'dashboard.html';
    }, '#pj-dn');
    var ok = $('[data-ok]', m); ok.disabled = true; $('#pj-dn', m).addEventListener('input', function (e) { ok.disabled = e.target.value.trim() !== pr.name; });
  }
  document.addEventListener('click', function (e) {
    if (ctx.page !== 'settings' || (ctx.s !== 'members' && ctx.s !== 'project')) return; var b = e.target.closest('[data-pj]'); if (!b) return; var a = b.getAttribute('data-pj'), o = pjS(rp.p), pr = P(rp.p);
    if (a === 'discard') { pjF = null; renderProject(); toast('Changes discarded.'); }
    else if (a === 'irole') rpPick(b, PJR, b.getAttribute('data-v'), function (v) { b.setAttribute('data-v', v); b.setAttribute('aria-label', 'Role for the invite: ' + PJR[v]); b.querySelector('span').textContent = PJR[v]; b.focus(); });
    else if (a === 'role') { var id = b.getAttribute('data-id'); rpPick(b, PJR, pjRole(rp.p, id), function (v) { o.roles[id] = v; pjCommit(M(id).name + ' is now ' + (v === 'admin' ? 'an admin' : 'a member') + '.'); $('#pj-ml').innerHTML = pjMembersHTML(); var nb = $('[data-pj=role][data-id="' + id + '"]'); if (nb) nb.focus(); }); }
    else if (a === 'remove') {
      var rid = b.getAttribute('data-id'), nm = M(rid).name;
      scConfirm('m-pjrm', 'Remove ' + esc(nm) + '?', 'They lose access to ' + esc(pr.name) + '. Their tasks stay assigned to them until you reassign them.', '', 'Remove member', function () {
        o.removed.push(rid); pr.members = pr.members.filter(function (x) { return x !== rid; }); delete o.roles[rid]; pjCommit(nm + ' was removed.'); closeOverlay(); renderMembers(); var f = $('#pj-h2'); if (f) { f.setAttribute('tabindex', '-1'); f.focus(); }
      });
    }
    else if (a === 'revinv') { o.invites = o.invites.filter(function (x) { return x.id !== b.getAttribute('data-id'); }); pjCommit('Invite revoked.'); $('#pj-pend').innerHTML = pjInvitesHTML(); }
    else if (a === 'mklink') { o.link = { tok: pjTok(), ts: Date.now() }; pjCommit('Invite link created. It expires in 7 days.'); $('#pj-link').innerHTML = pjLinkHTML(); var c = $('[data-pj=copy]'); if (c) c.focus(); }
    else if (a === 'copy') pjCopy('https://www.protask.space/join/' + o.link.tok);
    else if (a === 'revlink') { o.link = null; pjCommit('Link revoked. Nobody can use it any more.'); $('#pj-link').innerHTML = pjLinkHTML(); var c2 = $('[data-pj=mklink]'); if (c2) c2.focus(); }
    else if (a === 'archive') {
      if (o.archived) { o.archived = false; pjCommit('Project restored.'); renderMembers(); }
      else scConfirm('m-pjar', 'Archive ' + esc(pr.name) + '?', 'It stays visible with an Archived label and you can restore it at any time.', '', 'Archive project', function () { o.archived = true; pjCommit('Project archived.'); closeOverlay(); renderMembers(); });
    }
    else if (a === 'delete') pjDeleteModal();
  });

  /* ---------- 8. Start ---------- */
  function refresh() {
    renderSidebar();
    pageEl.className = 'page';
    if (needsProject()) { renderNoProject(); return; }
    if (ctx.page === 'home') renderHome(); else if (ctx.page === 'project') renderProject(); else if (ctx.page === 'chat') renderChat(); else if (ctx.page === 'channel') renderChannel(); else if (ctx.page === 'schedule-call') { pageEl.className = 'page page--call'; window.PTCALL.render(); } else if (ctx.page === 'join-call') { pageEl.className = 'page page--call'; window.PTPRE.render(); } else if (ctx.page === 'planner') renderPlanner(); else if (ctx.page === 'files') renderFiles(); else if (ctx.page === 'connections') renderConn(); else if (ctx.page === 'connect') renderConnect(); else if (ctx.page === 'upload') renderUpload(); else if (ctx.page === 'reports') renderReports(); else if (ctx.page === 'reports-member') renderRMember(); else if (ctx.page === 'reports-sprint') renderSprint(); else if (ctx.page === 'reports-milestones') renderMilestones(); else if (ctx.page === 'reports-activity') renderActivity(); else if (ctx.page === 'reports-export') renderExport(); else if (ctx.page === 'settings') renderSettings(); else if (ctx.page === 'waiting') window.PTWR.render(); else if (ctx.page === 'join-failed') window.PTCall.failed(); else if (ctx.page === 'call-summary') window.PTSummary.render(); else if (ctx.page === 'live-call') window.PTLive.render();
    else if (ctx.page === 'whiteboard') { pageEl.className = 'page page--wb'; window.PTWB.render(); } else if (ctx.page === 'taskmap') { pageEl.className = 'page page--wb'; window.PTTM.render(); } else renderBoard();
  }
  function start() {
    root = document.getElementById('app');
    ctx.page = document.body.getAttribute('data-page') || 'home';
    ctx.p = qs.get('p') || 'p1';
    ctx.c = qs.get('c') || null;
    ctx.s = qs.get('s') || 'profile';
    ctx.mine = qs.get('mine') === '1';
    if (ctx.page === 'project') document.title = (P(ctx.p) || {}).name + ' · ProTask';
    else if (ctx.page === 'channel') document.title = '#' + (chanById(ctx.c) || {}).name + ' · ProTask';
    else if (ctx.page === 'chat') document.title = 'Chat · ProTask';
    else if (ctx.page === 'schedule-call') document.title = 'Schedule a call · ProTask';
    else if (ctx.page === 'join-call') document.title = 'Ready to join · ProTask';
    else if (ctx.page === 'planner') document.title = 'Planner · ProTask';
    else if (ctx.page === 'files') document.title = 'Files · ProTask';
    else if (ctx.page === 'connections') document.title = 'Connections · ProTask';
    else if (ctx.page === 'connect') document.title = 'Connect · ProTask';
    else if (ctx.page === 'upload') document.title = 'Upload files · ProTask';
    else if (ctx.page === 'reports') document.title = 'Reports · ProTask';
    else if (ctx.page === 'reports-member') document.title = 'Member performance · ProTask';
    else if (ctx.page === 'reports-sprint') document.title = 'Sprint report · ProTask';
    else if (ctx.page === 'reports-milestones') document.title = 'Milestones · ProTask';
    else if (ctx.page === 'reports-activity') document.title = 'Activity log · ProTask';
    else if (ctx.page === 'reports-export') document.title = 'Export reports · ProTask';
    else if (ctx.page === 'settings') document.title = (STT[ctx.s] || 'Profile') + ' · Settings · ProTask';
    else if (ctx.page === 'whiteboard') {
      if (!/ · ProTask$/.test(document.title)) document.title = 'Whiteboards · ProTask';
    }
    else if (ctx.page === 'taskmap') {
      if (!/ · ProTask$/.test(document.title)) document.title = 'Task map · ProTask';
    }
    else if (ctx.page === 'board') document.title = (ctx.mine ? 'My tasks' : 'Board') + ' · ProTask';
    buildShell();
    refresh();
  }

  /* Small bridge for the whiteboard scripts (they load before this file). */
  window.PT = {
    DATA: DATA, icon: icon, avatar: avatar, esc: esc, toast: toast,
    openPop: openPop, closePop: closePop, modalShell: modalShell,
    openOverlay: openOverlay, closeOverlay: closeOverlay,
    tasks: function () { return tasks; },
    saveTasks: save,
    P: P, M: M, STATUS: STATUS,
    dueLabel: dueLabel, fDate: fDate, dateOf: dateOf,
    ctx: ctx, qs: qs,
    files: function () { return DATA.files || []; },
    renderSidebar: function () { renderSidebar(); },
    page: function () { return pageEl; },
    root: function () { return root; },
    me: function () { return DATA.me; },
    connected: function (k) { return wzOn(k); },
    stack: stack, channelTabs: channelTabs,
    postMessage: function (cid, text) {
      (cs.added[cid] = cs.added[cid] || []).push({ id: 'u' + Date.now(), who: DATA.me, ts: Date.now(), text: text });
      saveChat();
    }
  };
  start();
}

/* ---------- Start ----------
   The dashboard is a protected page. The workspace is read from the API
   BEFORE the app runs, so every store in ptMain() starts with the server's
   data. A 401 sends the person to the sign-in page; anything else shows a
   message that says what is really wrong. */
(function () {
  function showError(title, text, err) {
    var root = document.getElementById('app');
    if (!root) return;
    root.innerHTML =
      '<main role="alert" style="max-width:560px;margin:12vh auto;padding:32px;font:16px/1.6 system-ui,sans-serif;color:#20202a">' +
      '<h1 style="margin:0 0 12px"></h1><p style="margin:0 0 20px"></p>' +
      '<pre style="white-space:pre-wrap;font-size:13px;color:#64748b;margin:0 0 20px"></pre>' +
      '<button type="button" id="session-retry" style="padding:10px 16px;cursor:pointer">Try again</button> ' +
      '<a href="login.html" style="margin-left:12px">Back to sign in</a></main>';
    root.querySelector('h1').textContent = title;
    root.querySelector('p').textContent = text;
    root.querySelector('pre').textContent = err ? String(err.message || err) : '';
    document.getElementById('session-retry').addEventListener('click', function () { location.reload(); });
  }

  function go() {
    var api = window.ProTaskApi;
    if (!api || !api.boot) { showError('The page is incomplete', 'js/api.js did not load.'); return; }
    api.boot(DATA).then(function (data) {
      if (!data) {
        var st = api.errorStatus;
        if (st === 401) { try { sessionStorage.removeItem('protask.shell.v1'); } catch (e) {} location.replace('login.html'); return; }
        if (st === undefined || st === null || st === 404 || st === 405 || st === 501) {
          showError('The ProTask server is not running',
            'Start it with "npm start" in the server folder, then open http://localhost:3000/login.html (not Live Server).', api.error);
        } else {
          showError('The server could not load your workspace', 'Server answered with status ' + st + '. Check the terminal where the server runs.', api.error);
        }
        return;
      }
      try { ptMain(); }
      catch (e) { console.error(e); showError('This page crashed while drawing', 'This is a bug in the page code, not your connection.', e); }
    });
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', go); else go();
}());
