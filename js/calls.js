/* =========================================================
   ProTask – Calls: "Schedule a call" page (front-end only)
   - Loads before app.js and reaches the shell through window.PT.
   - Calls are saved in this browser only (protask.calls.v1).
     There is no video service and no calls table on the server yet.
   - The task and the channel message go through the normal stores,
     so the server does receive those two.
   ========================================================= */
(function () {
  'use strict';

  var K_CALLS = 'protask.calls.v1';
  var K_TPL = 'protask.calls.template.v1';
  var K_AGENDA = 'protask.calls.agenda.v1';
  var DURATIONS = [15, 30, 45, 60, 90];
  var REPEATS = { none: 'Doesn’t repeat', daily: 'Every day', weekly: 'Every week' };

  var PT, channel, project, state;

  /* ---------- helpers ---------- */
  function $(sel) { return document.querySelector(sel); }
  function read(key, fallback) { try { var v = JSON.parse(localStorage.getItem(key)); return v === null ? fallback : v; } catch (e) { return fallback; } }
  function write(key, value) { try { localStorage.setItem(key, JSON.stringify(value)); return true; } catch (e) { PT.toast('Not saved: this browser’s storage is full or blocked.'); return false; } }
  function pad(n) { return String(n).padStart(2, '0'); }
  function isoDate(d) { return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate()); }
  function nextWorkday() { var d = new Date(); do { d.setDate(d.getDate() + 1); } while (d.getDay() === 0 || d.getDay() === 6); return isoDate(d); }
  function newCode() {
    var abc = 'abcdefghjkmnpqrstuvwxyz23456789', out = '', n = new Uint32Array(8);
    crypto.getRandomValues(n);
    for (var i = 0; i < n.length; i++) out += abc[n[i] % abc.length];
    return out;
  }
  function linkOf(code) { return 'www.protask.space/c/' + code; }
  function startOf() { return new Date(state.date + 'T' + state.time); }
  function whenText(d) { return d.toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' }) + ' at ' + pad(d.getHours()) + ':' + pad(d.getMinutes()); }
  function firstName(id) { return PT.M(id).name.split(' ')[0]; }

  function defaults() {
    return {
      title: '', date: nextWorkday(), time: '10:30', duration: 45, repeat: 'none',
      video: true, postTo: channel.id, makeTask: true,
      people: channel.members.filter(function (id) { return id !== PT.me(); }).slice(0, 3),
      waiting: true, camera: false, anyone: false, code: newCode()
    };
  }

  /* ---------- agenda (plain rules: late first, then nearest due date) ---------- */
  function agendaTasks() {
    return PT.tasks()
      .filter(function (t) { return t.p === project && t.status !== 'done'; })
      .sort(function (a, b) { return a.due - b.due; })
      .slice(0, 4);
  }
  function defaultAgenda() {
    var v = read(K_AGENDA, []);
    return Array.isArray(v) ? v.filter(function (x) { return typeof x === 'string'; }).slice(0, 10) : [];
  }
  function agendaHTML() {
    var own = defaultAgenda(), tasks = agendaTasks(), h = '';
    if (own.length) h += '<ol>' + own.map(function (x) { return '<li>' + PT.esc(x) + '</li>'; }).join('') + '</ol>';
    if (tasks.length) {
      h += '<p class="cl-hint" style="margin-top:10px">Open tasks to review, most urgent first</p><ul>' + tasks.map(function (t) {
        return '<li>' + PT.esc(t.title) + ' <small>· ' + PT.esc(PT.STATUS[t.status].n) + ' · ' + PT.esc(PT.dueLabel(t)) + '</small></li>';
      }).join('') + '</ul>';
    }
    return h || '<p class="cl-hint">No open task in this project. Set a default agenda to start with your own points.</p>';
  }

  /* ---------- markup ---------- */
  function switchHTML(key, label, hint) {
    var on = state[key];
    return '<div class="cl-switch"><button type="button" class="tgl' + (on ? ' is-on' : '') + '" role="switch" aria-checked="' + on + '" aria-labelledby="cl-l-' + key + '" data-sw="' + key + '"><i></i></button>' +
      '<span id="cl-l-' + key + '">' + label + (hint ? '<small>' + hint + '</small>' : '') + '</span></div>';
  }
  function options(list, selected) {
    return list.map(function (o) { return '<option value="' + PT.esc(o[0]) + '"' + (String(o[0]) === String(selected) ? ' selected' : '') + '>' + PT.esc(o[1]) + '</option>'; }).join('');
  }
  /* Channel header shared by the call pages. */
  function header(channel, project) {
    var P = window.PT, icon = P.icon, id = encodeURIComponent(channel.id);
    return '<header class="ch-head"><div class="ch-id"><span class="hash-tile lg" aria-hidden="true">#</span><div><h1>' + P.esc(channel.name) + '</h1>' +
      '<p>Shared channel · ' + channel.members.length + ' members ' + P.stack(channel.members, 4, 24) + '</p></div></div>' +
      '<div class="ch-tools"><a class="btn btn--soft" href="join-call.html?c=' + id + '">' + icon('chat', 18) + 'Join call</a>' +
      '<a class="icon-btn bordered" href="files.html?p=' + project + '" aria-label="Project files" title="Project files">' + icon('drive', 18) + '</a>' +
      '<a class="icon-btn bordered" href="channel.html?c=' + id + '" aria-label="Back to the conversation" title="Back to the conversation">' + icon('chat', 18) + '</a></div></header>' +
      P.channelTabs(project);
  }
  function headHTML() { return header(channel, project); }
  function pickChannel() {
    var list = window.PT.DATA.channels, wanted = window.PT.qs.get('c');
    function byId(id) { return list.filter(function (c) { return c.id === id; })[0]; }
    return byId(wanted) || byId('design-review') || list[0];
  }
  function formHTML() {
    var chans = PT.DATA.channels.filter(function (c) { return c.p === project; }).map(function (c) { return [c.id, '#' + c.name]; });
    return '<div class="cl-body"><p class="cl-eyebrow">Calls</p><h2 class="cl-title">Schedule a call</h2><p class="cl-sub">' + PT.esc(PT.P(project).name) + ' · ProTask</p>' +
      '<form id="cl-form" novalidate><div class="cl-grid">' +

      '<section class="card" aria-label="Call details">' +
      '<div class="fld" id="f-title"><label for="cl-title">Call title</label><input id="cl-title" maxlength="120" placeholder="e.g. Website redesign review" value="' + PT.esc(state.title) + '"><span class="msg-e" role="alert"></span></div>' +
      '<div class="fld" id="f-when"><div class="cl-row"><div><label for="cl-date">Date</label><input id="cl-date" type="date" min="' + isoDate(new Date()) + '" value="' + state.date + '"></div>' +
      '<div><label for="cl-time">Start time</label><input id="cl-time" type="time" value="' + state.time + '"></div></div><span class="msg-e" role="alert"></span></div>' +
      '<div class="cl-row"><div class="fld"><label for="cl-dur">Duration</label><select id="cl-dur">' + options(DURATIONS.map(function (d) { return [d, d + ' min']; }), state.duration) + '</select></div>' +
      '<div class="fld"><label for="cl-rep">Repeat</label><select id="cl-rep">' + options(Object.keys(REPEATS).map(function (k) { return [k, REPEATS[k]]; }), state.repeat) + '</select></div></div>' +
      '<div class="cl-split">' + switchHTML('video', 'Video call') + '<div class="fld"><label for="cl-post">Post to</label><select id="cl-post">' + options(chans, state.postTo) + '</select></div></div>' +
      '<label class="cl-check"><input id="cl-task" type="checkbox"' + (state.makeTask ? ' checked' : '') + '><span>Create a ProTask task for this call<small>Assigned to you, due on the day of the call.</small></span></label>' +
      '</section>' +

      '<section class="card" aria-labelledby="cl-ph"><h3 id="cl-ph">Participants</h3><ul class="cl-people" id="cl-people"></ul>' +
      '<div class="fld" id="f-add"><label for="cl-add">Add people or a team</label><select id="cl-add"></select><span class="msg-e" role="alert"></span></div>' +
      '<div class="cl-options">' + switchHTML('waiting', 'Waiting room', 'You let people in one by one.') + switchHTML('camera', 'Allow camera on join') + switchHTML('anyone', 'Anyone with the link can join') +
      '<p class="cl-warn" id="cl-warn" hidden>' + PT.icon('warning', 16) + '<span>Anyone who gets this link enters directly. Turn on the waiting room to control who joins.</span></p>' +
      '<div class="cl-link"><code id="cl-url">' + linkOf(state.code) + '</code><button class="icon-btn" type="button" id="cl-copy" aria-label="Copy the call link" title="Copy the call link">' + PT.icon('link', 18) + '</button></div>' +
      '<p class="cl-hint">Preview link: it does not open a call yet.</p></div></section></div>' +

      '<section class="card cl-agenda" aria-labelledby="cl-ah"><div class="cl-agenda-h">' + PT.icon('activity-log', 18) + '<h3 id="cl-ah">Agenda from the project tasks</h3>' +
      '<button class="cl-textlink" type="button" id="cl-agenda-edit">Set a default agenda</button></div><div id="cl-agenda">' + agendaHTML() + '</div></section></form></div>' +

      '<div class="cl-actions"><a class="btn btn--line" href="channel.html?c=' + encodeURIComponent(channel.id) + '">Cancel</a><div class="cl-end">' +
      '<button class="btn btn--line" type="button" id="cl-tpl">Save as template</button>' +
      '<button class="btn btn--dark" type="submit" form="cl-form">Schedule call</button></div></div>';
  }

  /* ---------- participants ---------- */
  function drawPeople() {
    $('#cl-people').innerHTML = '<li class="cl-chip">' + PT.avatar(PT.me(), 26) + 'You <span class="cl-you">organiser</span></li>' +
      state.people.map(function (id) {
        return '<li class="cl-chip">' + PT.avatar(id, 26) + PT.esc(firstName(id)) + '<button type="button" data-remove="' + PT.esc(id) + '" aria-label="Remove ' + PT.esc(PT.M(id).name) + '">' + PT.icon('close', 14) + '</button></li>';
      }).join('');
    var free = PT.DATA.members.filter(function (m) { return m.id !== PT.me() && state.people.indexOf(m.id) < 0; });
    var teams = (PT.DATA.teams || []).map(function (t, i) { return { i: i, t: t }; })
      .filter(function (x) { return x.t.members.some(function (id) { return id !== PT.me() && state.people.indexOf(id) < 0; }); });
    $('#cl-add').innerHTML = '<option value="">' + (free.length ? 'Choose…' : 'Everyone is invited') + '</option>' +
      (free.length ? '<optgroup label="People">' + free.map(function (m) { return '<option value="p:' + PT.esc(m.id) + '">' + PT.esc(m.name) + '</option>'; }).join('') + '</optgroup>' : '') +
      (teams.length ? '<optgroup label="Teams">' + teams.map(function (x) { return '<option value="t:' + x.i + '">' + PT.esc(x.t.name) + '</option>'; }).join('') + '</optgroup>' : '');
  }
  function addPeople(value) {
    var ids = value.charAt(0) === 'p' ? [value.slice(2)] : PT.DATA.teams[+value.slice(2)].members;
    ids.forEach(function (id) { if (id !== PT.me() && state.people.indexOf(id) < 0) state.people.push(id); });
    error('add', '');
    drawPeople();
  }

  /* ---------- validation ---------- */
  function error(name, msg) {
    var w = $('#f-' + name);
    w.classList.toggle('err', !!msg);
    w.querySelector('.msg-e').textContent = msg;
    var field = w.querySelector('input,select');
    field.setAttribute('aria-invalid', String(!!msg));
  }
  function checkTitle() { var ok = !!state.title.trim(); error('title', ok ? '' : 'Give the call a title so people know why they are joining.'); return ok; }
  function checkWhen() {
    var d = startOf(), msg = '';
    if (isNaN(d.getTime())) msg = 'Choose both a date and a start time.';
    else if (d.getTime() <= Date.now()) msg = 'This time has passed. Pick a later date or time.';
    error('when', msg);
    return !msg;
  }
  function checkPeople() { var ok = state.people.length > 0; error('add', ok ? '' : 'Add at least one person to call.'); return ok; }

  /* ---------- actions ---------- */
  function copy(text) {
    if (!navigator.clipboard) { PT.toast('Copy is not available here. Select the link and copy it.'); return; }
    navigator.clipboard.writeText(text).then(function () { PT.toast('Link copied.'); }, function () { PT.toast('Copy was blocked. Select the link and copy it.'); });
  }

  function schedule() {
    var ok = [checkTitle(), checkWhen(), checkPeople()];
    if (ok.indexOf(false) > -1) { var bad = $('#cl-form .err input, #cl-form .err select'); if (bad) bad.focus(); return; }

    var start = startOf(), title = state.title.trim();
    var calls = read(K_CALLS, []);
    if (!Array.isArray(calls)) calls = [];
    var call = {
      id: 'c' + Date.now(), channel: state.postTo, p: project, title: title, start: start.toISOString(),
      duration: state.duration, repeat: state.repeat, video: state.video, people: state.people.slice(),
      host: PT.me(), waiting: state.waiting, camera: state.camera, anyone: state.anyone, code: state.code
    };
    calls.push(call);
    if (!write(K_CALLS, calls)) return;

    if (state.makeTask) {
      var today = new Date(); today.setHours(0, 0, 0, 0);
      var day = new Date(state.date + 'T00:00');
      PT.tasks().push({
        id: 'n' + Date.now(), p: project, title: ('Call: ' + title).slice(0, 120), status: 'todo',
        priority: 'Medium', label: 'Design', who: PT.me(), due: Math.round((day - today) / 864e5),
        upd: 0, comments: 0, files: 0
      });
      PT.saveTasks();
    }

    PT.postMessage(state.postTo, 'Call scheduled: ' + title + ' · ' + whenText(start) + ' · ' + state.duration + ' min' +
      (state.repeat === 'none' ? '' : ' · ' + REPEATS[state.repeat].toLowerCase()) + ' · ' + linkOf(state.code));

    PT.renderSidebar();
    drawDone(call);
  }

  function drawDone(call) {
    var names = call.people.map(firstName).join(', ');
    PT.page().innerHTML = headHTML() + '<div class="cl-body"><section class="card cl-done" aria-labelledby="cl-dh">' +
      '<span class="cl-tick">' + PT.icon('check', 26) + '</span><h2 id="cl-dh" tabindex="-1">Call scheduled</h2><p class="cl-sub">A message was posted in #' + PT.esc(call.channel) + '.</p>' +
      '<dl><dt>Title</dt><dd>' + PT.esc(call.title) + '</dd><dt>When</dt><dd>' + whenText(new Date(call.start)) + ' · ' + call.duration + ' min</dd>' +
      '<dt>Repeat</dt><dd>' + REPEATS[call.repeat] + '</dd><dt>People</dt><dd>You, ' + PT.esc(names) + '</dd><dt>Link</dt><dd>' + linkOf(call.code) + '</dd></dl>' +
      '<p class="cl-hint">No email or notification is sent to participants yet.</p><br>' +
      '<div class="cl-end"><button class="btn btn--line" type="button" id="cl-again">Schedule another</button>' +
      '<a class="btn btn--line" href="join-call.html?c=' + encodeURIComponent(call.channel) + '&call=' + call.id + '">Check my devices</a>' +
      '<a class="btn btn--dark" href="channel.html?c=' + encodeURIComponent(call.channel) + '">Go to #' + PT.esc(call.channel) + '</a></div></section></div>';
    $('#cl-again').addEventListener('click', function () { state = defaults(); draw(); $('#cl-title').focus(); });
    $('#cl-dh').focus();
  }

  function saveTemplate() {
    if (!checkTitle()) { $('#cl-title').focus(); return; }
    var t = {};
    ['title', 'time', 'duration', 'repeat', 'video', 'makeTask', 'people', 'waiting', 'camera', 'anyone'].forEach(function (k) { t[k] = state[k]; });
    if (write(K_TPL, t)) PT.toast('Template saved. It fills this form next time.');
  }
  /* Read the saved template and keep only values of the expected kind. */
  function applyTemplate() {
    var t = read(K_TPL, null);
    if (!t || typeof t !== 'object') return;
    if (typeof t.title === 'string') state.title = t.title.slice(0, 120);
    if (/^\d\d:\d\d$/.test(t.time)) state.time = t.time;
    if (DURATIONS.indexOf(t.duration) > -1) state.duration = t.duration;
    if (Object.prototype.hasOwnProperty.call(REPEATS, t.repeat)) state.repeat = t.repeat;
    ['video', 'makeTask', 'waiting', 'camera', 'anyone'].forEach(function (k) { if (typeof t[k] === 'boolean') state[k] = t[k]; });
    if (Array.isArray(t.people)) {
      var known = PT.DATA.members.map(function (m) { return m.id; });
      state.people = t.people.filter(function (id, i) { return id !== PT.me() && known.indexOf(id) > -1 && t.people.indexOf(id) === i; });
    }
  }

  function agendaModal() {
    var m = PT.modalShell('m-agenda', 'Default agenda', 'One point per line, 10 at most. It appears on every call you schedule.',
      '<form><div class="fld"><label for="ag-text">Agenda points</label><textarea id="ag-text" class="cl-area" maxlength="800">' + PT.esc(defaultAgenda().join('\n')) + '</textarea></div>' +
      '<div class="foot"><button type="button" class="btn btn--line" data-act="close">Cancel</button><button type="submit" class="btn btn--dark">Save agenda</button></div></form>');
    m.querySelector('form').addEventListener('submit', function (e) {
      e.preventDefault();
      var lines = m.querySelector('textarea').value.split('\n').map(function (x) { return x.trim(); }).filter(Boolean).slice(0, 10);
      if (!write(K_AGENDA, lines)) return;
      $('#cl-agenda').innerHTML = agendaHTML();
      PT.closeOverlay();
      PT.toast('Default agenda saved.');
    });
    PT.openOverlay(m, '#ag-text');
  }

  /* ---------- wiring ---------- */
  function warn() { $('#cl-warn').hidden = !(state.anyone && !state.waiting); }

  function bind() {
    $('#cl-form').addEventListener('submit', function (e) { e.preventDefault(); schedule(); });
    $('#cl-title').addEventListener('input', function (e) { state.title = e.target.value; if (state.title.trim()) error('title', ''); });
    $('#cl-title').addEventListener('blur', function (e) { if (!e.relatedTarget || e.relatedTarget.tagName !== 'A') checkTitle(); });
    $('#cl-date').addEventListener('change', function (e) { state.date = e.target.value; checkWhen(); });
    $('#cl-time').addEventListener('change', function (e) { state.time = e.target.value; checkWhen(); });
    $('#cl-dur').addEventListener('change', function (e) { state.duration = +e.target.value; });
    $('#cl-rep').addEventListener('change', function (e) { state.repeat = e.target.value; });
    $('#cl-post').addEventListener('change', function (e) { state.postTo = e.target.value; });
    $('#cl-task').addEventListener('change', function (e) { state.makeTask = e.target.checked; });
    $('#cl-add').addEventListener('change', function (e) { if (e.target.value) addPeople(e.target.value); });
    $('#cl-people').addEventListener('click', function (e) {
      var b = e.target.closest('[data-remove]'); if (!b) return;
      var id = b.getAttribute('data-remove');
      state.people = state.people.filter(function (x) { return x !== id; });
      drawPeople();
      $('#cl-add').focus();
    });
    Array.prototype.forEach.call(document.querySelectorAll('[data-sw]'), function (b) {
      b.addEventListener('click', function () {
        var k = b.getAttribute('data-sw');
        state[k] = !state[k];
        b.classList.toggle('is-on', state[k]);
        b.setAttribute('aria-checked', String(state[k]));
        warn();
      });
    });
    $('#cl-copy').addEventListener('click', function () { copy(linkOf(state.code)); });
    $('#cl-tpl').addEventListener('click', saveTemplate);
    $('#cl-agenda-edit').addEventListener('click', agendaModal);
  }

  function draw() {
    PT.page().innerHTML = headHTML() + formHTML();
    drawPeople();
    warn();
    bind();
  }

  window.PTCALL = {
    header: header,
    pickChannel: pickChannel,
    render: function () {
      PT = window.PT;
      channel = pickChannel();
      if (!channel) { PT.page().innerHTML = '<div class="cl-body"><p>No channel yet. <a href="chat.html">Create one in Chat</a>, then schedule the call.</p></div>'; return; }
      PT.ctx.c = channel.id;
      PT.renderSidebar();
      project = channel.p || 'p1';
      state = defaults();
      applyTemplate();
      draw();
    }
  };
}());
