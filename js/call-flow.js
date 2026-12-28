/* =========================================================
   ProTask – Calls: one shared "current call".
   Every call screen reads it, and the page addresses are
   built here. Kept per browser tab (sessionStorage).
   Load before the other call scripts.
   ========================================================= */
(function () {
  'use strict';
  var KEY = 'protask.call.current', memory = null;

  function read() {
    try { return JSON.parse(sessionStorage.getItem(KEY)) || memory; } catch (e) { return memory; }
  }
  function write(call) {
    memory = call;
    try { sessionStorage.setItem(KEY, JSON.stringify(call)); } catch (e) { /* storage blocked: kept for this page only */ }
    return call;
  }
  function channel(id) {
    var list = window.PT.DATA.channels;
    function byId(x) { return list.filter(function (c) { return c.id === x; })[0]; }
    return byId(id) || byId('design-review') || list[0] || { id: '', name: 'general' };
  }

  /* The current call. A page opened directly gets an instant call. */
  function get() {
    var call = read();
    if (call && typeof call.title === 'string') { if (!call.key) { call.key = newKey(); write(call); } return call; }
    var c = channel(window.PT.qs.get('c'));
    return begin({ id: null, channel: c.id, title: 'Instant call in #' + c.name, mic: false, cam: false, waiting: false });
  }
  function newKey() { return 'k' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6); }
  /* A new attempt gets its own key and no times, so notes never mix between calls. */
  function begin(data) {
    data.key = newKey(); delete data.startedAt; delete data.endedAt;
    return write(data);
  }
  /* Called by the live page. A refresh keeps the start time; a finished call starts again. */
  function start() {
    var call = get();
    if (call.endedAt) call = begin(call);
    if (!call.startedAt) call = update({ startedAt: Date.now() });
    return call;
  }
  function end() { return update({ endedAt: Date.now() }); }
  function projectId() { return channel(get().channel).p || 'p1'; }
  function update(patch) {
    var call = get();
    Object.keys(patch).forEach(function (k) { call[k] = patch[k]; });
    return write(call);
  }
  function channelName() { return channel(get().channel).name; }

  /* step: 'precall' | 'waiting' | 'live' | 'summary' | 'channel' */
  function url(step) {
    var call = get(), c = encodeURIComponent(call.channel);
    if (step === 'channel') return 'channel.html?c=' + c;
    if (step === 'precall') return 'join-call.html?c=' + c + (call.id ? '&call=' + encodeURIComponent(call.id) : call.code ? '&code=' + encodeURIComponent(call.code) : '');
    if (step === 'summary') return 'call-summary.html';
    var page = step === 'waiting' ? 'waiting-room.html' : 'live-call.html';
    var q = [call.mic ? 'mic=1' : '', call.cam ? 'cam=1' : ''].filter(Boolean).join('&');
    return page + (q ? '?' + q : '');
  }
  function link() { return new URL(url('precall'), location.href).href; }

  window.PTFLOW = { get: get, begin: begin, update: update, channelName: channelName, start: start, end: end, projectId: projectId, url: url, link: link };
}());
