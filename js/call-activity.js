/* =========================================================
   ProTask – Calls: the call card in the chat.
   One card per call, updated in place: scheduled, live, ended.
   SIMULATED: kept in this browser only, colleagues are samples.
   Load before app.js.
   ========================================================= */
(function () {
  'use strict';
  var KEY = 'protask.calls.activity.v1', STALE = 60000, beat = null;

  function read(key, fallback) {
    try { var v = JSON.parse(localStorage.getItem(key)); return v && typeof v === 'object' ? v : fallback; } catch (e) { return fallback; }
  }
  function all() { return read(KEY, {}); }
  function scheduled(code) {
    var list = read('protask.calls.v1', []);
    return Array.isArray(list) ? list.filter(function (c) { return c.code === code; })[0] : null;
  }
  function record(code) {
    var r = all()[code] || {};
    r.events = r.events || []; r.inCall = r.inCall || [];
    /* A live page that was closed without "Leave" stops sending its signal. */
    if (r.startedAt && !r.endedAt && Date.now() - r.seen > STALE) r.endedAt = r.seen;
    return r;
  }
  function save(code, r) {
    var store = all(); store[code] = r;
    try { localStorage.setItem(KEY, JSON.stringify(store)); } catch (e) { return; }
    repaint();
  }
  function add(r, type, who) { r.events.push({ at: Date.now(), type: type, who: who }); }

  /* ---------- the live page ---------- */
  function enter() {
    var PT = window.PT, flow = window.PTFLOW.get(), me = PT.me(), code = flow.code, isNew = !code;
    if (isNew) code = Math.random().toString(36).slice(2, 10);
    window.PTFLOW.update({ code: code });
    var r = record(code);
    if (isNew) {
      r.title = flow.title; r.channel = flow.channel; r.by = me;
      PT.postMessage(flow.channel, 'Call started: ' + flow.title + ' · www.protask.space/c/' + code);
    }
    if (!r.startedAt || r.endedAt) {
      r.startedAt = Date.now(); r.endedAt = null; r.events = []; r.inCall = []; add(r, 'start', me); r.inCall.push(me); r.all = [me];
    } else if (r.inCall.indexOf(me) < 0) {
      add(r, 'join', me); r.inCall.push(me); if (r.all.indexOf(me) < 0) r.all.push(me);
    }
    r.seen = Date.now(); save(code, r);
    clearInterval(beat);
    beat = setInterval(function () { var x = record(code); if (!x.endedAt) { x.seen = Date.now(); save(code, x); } }, 5000);
    /* Demo colleagues joining, so the card visibly changes. */
    PT.DATA.members.map(function (m) { return m.id; }).filter(function (id) { return id !== me; }).slice(0, 2).forEach(function (id, i) {
      setTimeout(function () {
        var x = record(code);
        if (x.endedAt || x.inCall.indexOf(id) > -1) return;
        add(x, 'join', id); x.inCall.push(id); x.all.push(id); x.seen = Date.now(); save(code, x);
      }, 4000 + i * 5000);
    });
  }
  function leave() {
    var code = window.PTFLOW.get().code;
    if (!code) return;
    clearInterval(beat);
    var r = record(code);
    add(r, 'end', window.PT.me()); r.endedAt = Date.now(); r.inCall = []; save(code, r);
  }

  /* ---------- the card ---------- */
  function time(t) { return new Date(t).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' }); }
  function day(t) { return new Date(t).toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short' }); }
  function mins(ms) { return Math.max(1, Math.round(ms / 60000)) + ' min'; }
  function name(id) { var PT = window.PT; return PT.esc((PT.M(id) || {}).name || 'Someone'); }

  function card(code) {
    var PT = window.PT, s = scheduled(code), r = record(code);
    if (!s && !r.startedAt) return '';
    var title = PT.esc(s ? s.title : r.title), channel = s ? s.channel : r.channel, by = (s && s.host) || r.by || PT.me();
    var state = r.endedAt ? 'ended' : r.startedAt ? 'live' : 'scheduled';
    var join = 'join-call.html?c=' + encodeURIComponent(channel) + (s ? '&call=' + encodeURIComponent(s.id) : '&code=' + encodeURIComponent(code));
    var tag = state === 'live' ? 'Live now · ' + mins(Date.now() - r.startedAt) : state === 'ended' ? 'Ended' : 'Scheduled';
    var when = state === 'scheduled' ? day(s.start) + ', ' + time(s.start) + ' · ' + s.duration + ' min'
      : state === 'live' ? 'Started ' + time(r.startedAt) + ' · ' + r.inCall.length + ' in the call'
      : day(r.startedAt) + ', ' + time(r.startedAt) + ' to ' + time(r.endedAt) + ' · ' + mins(r.endedAt - r.startedAt);
    var h = '<section class="cc cc--' + state + '" data-call="' + PT.esc(code) + '" aria-label="Call: ' + title + '">' +
      '<span class="cc-tag">' + tag + '</span><h3>' + title + '</h3><p class="cc-meta">' + when + ' · by ' + name(by) + '</p>';

    if (state === 'scheduled') {
      var rsvp = r.rsvp || {}, mine = rsvp[PT.me()];
      var samples = (s.people || []).filter(function (id) { return id !== PT.me(); }).slice(0, 2);
      var going = samples.concat(mine === 'going' ? [PT.me()] : []);
      h += '<div class="cc-who">' + (going.length ? PT.stack(going, 4, 28) : '') + '<span>' + going.length + ' going' + (mine === 'maybe' ? ' · you: maybe' : mine === 'no' ? ' · you can’t go' : '') + ' <small>(sample replies)</small></span></div>' +
        '<div class="cc-actions">' + [['going', mine === 'going' ? '✓ Spot saved' : 'Save my spot'], ['maybe', 'Maybe'], ['no', 'Can’t go']].map(function (b) {
          return '<button type="button" class="cc-btn" data-rsvp="' + b[0] + '" aria-pressed="' + (mine === b[0]) + '">' + b[1] + '</button>';
        }).join('') + '<a class="cc-link" href="' + join + '">Join now</a></div>';
    } else {
      var rows = r.events.map(function (e) {
        var what = { start: 'started the call', join: 'joined', end: 'ended the call' }[e.type];
        return '<li><time>' + time(e.at) + '</time><span>' + name(e.who) + ' ' + what + '</span></li>';
      });
      var older = rows.slice(0, -3);
      h += '<div class="cc-who">' + PT.stack(state === 'live' ? r.inCall : r.all || [], 5, 28) + '<span>' + (state === 'live' ? 'In the call now' : (r.all || []).length + ' attended') + '</span></div>' +
        (older.length ? '<details><summary>See earlier activity (' + older.length + ')</summary><ul class="cc-log">' + older.join('') + '</ul></details>' : '') +
        '<ul class="cc-log">' + rows.slice(-3).join('') + '</ul>';
      if (state === 'live') h += '<div class="cc-actions"><a class="cc-btn cc-btn--join" href="' + join + '">Join call</a></div>';
    }
    return h + '</section>';
  }

  /* Updates the cards on screen without redrawing the chat. */
  function repaint() {
    Array.prototype.forEach.call(document.querySelectorAll('.cc[data-call]'), function (el) {
      var box = document.createElement('div');
      box.innerHTML = card(el.getAttribute('data-call'));
      var next = box.firstChild;
      if (!next || next.outerHTML === el.outerHTML) return;
      var focus = el.contains(document.activeElement) && document.activeElement.getAttribute('data-rsvp');
      var open = el.querySelector('details[open]');
      if (open && next.querySelector('details')) next.querySelector('details').open = true;
      el.replaceWith(next);
      if (focus) { var b = next.querySelector('[data-rsvp="' + focus + '"]'); if (b) b.focus(); }
    });
  }
  document.addEventListener('click', function (e) {
    var b = e.target.closest ? e.target.closest('.cc [data-rsvp]') : null;
    if (!b) return;
    var code = b.closest('.cc').getAttribute('data-call'), r = record(code), me = window.PT.me(), v = b.getAttribute('data-rsvp');
    r.rsvp = r.rsvp || {};
    r.rsvp[me] = r.rsvp[me] === v ? null : v;
    save(code, r);
  });
  window.addEventListener('storage', function (e) { if (e.key === KEY) repaint(); }); // another tab
  setInterval(repaint, 5000);

  window.PTACT = {
    enter: enter, leave: leave,
    card: function (text) {
      var m = /^Call (?:scheduled|started): .*protask\.space\/c\/([a-z0-9]+)/.exec(text || '');
      return m ? card(m[1]) : '';
    }
  };
}());
