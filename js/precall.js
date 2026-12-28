/* =========================================================
   ProTask – Calls: pre-call ("Ready to join?") page
   The camera and microphone preview is real and stays on this
   device: nothing is recorded or sent. joining.js shows the next screen.
   Loads before app.js; uses window.PT and window.PTCALL.
   ========================================================= */
(function () {
  'use strict';

  var K_CALLS = 'protask.calls.v1';
  var K_PREFS = 'protask.calls.prefs.v1';
  var PT, channel, project, call, prefs;
  var stream = null, audio = null, frame = 0, clockTimer = 0, request = 0;

  var SVG = {
    mic: '<rect x="9" y="3" width="6" height="11" rx="3"/><path d="M5.5 11.5a6.5 6.5 0 0 0 13 0M12 18v3"/><circle cx="12" cy="8.5" r="1.5" fill="var(--accent)" stroke="none"/>',
    cam: '<rect x="3" y="6.5" width="12.5" height="11" rx="2.5"/><path d="M15.5 10.5 21 7.5v9l-5.5-3"/><circle cx="9.2" cy="12" r="1.5" fill="var(--accent)" stroke="none"/>',
    off: '<path d="M4 4l16 16"/>'
  };
  function glyph(name, off) { return '<svg width="21" height="21" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + SVG[name] + (off ? SVG.off : '') + '</svg>'; }

  /* ---------- helpers ---------- */
  function $(sel) { return document.querySelector(sel); }
  function read(key, fallback) { try { var v = JSON.parse(localStorage.getItem(key)); return v === null ? fallback : v; } catch (e) { return fallback; } }
  function savePrefs() { try { localStorage.setItem(K_PREFS, JSON.stringify(prefs)); } catch (e) {} }
  function calls() { var v = read(K_CALLS, []); return Array.isArray(v) ? v.filter(function (c) { return c && typeof c.title === 'string' && !isNaN(Date.parse(c.start)); }) : []; }

  /* Next start of a call, taking "every day" / "every week" into account.
     A call stays joinable until its end time. */
  function nextStart(c) {
    var d = new Date(c.start), len = (+c.duration || 45) * 60000, step = c.repeat === 'daily' ? 1 : c.repeat === 'weekly' ? 7 : 0;
    while (step && d.getTime() + len < Date.now()) d.setDate(d.getDate() + step);
    return d.getTime() + len < Date.now() ? null : d;
  }
  /* The call in the address (?call=…), else the next one for this channel. */
  var accepted = null, autoDone = false;
  function findCall() {
    var list = calls().filter(function (c) { return c.channel === channel.id; });
    var id = PT.qs.get('call');
    if (PT.qs.get('code')) return null; // joining an instant call from its card
    var chosen = list.filter(function (c) { return c.id === id; })[0];
    if (chosen) return chosen;
    return list.filter(nextStart).sort(function (a, b) { return nextStart(a) - nextStart(b); })[0] || null;
  }
  function whenText() {
    if (!call) return 'No call is scheduled. You can start one now.';
    var d = nextStart(call);
    if (!d) return call.title + ' · this call has ended';
    var min = Math.ceil((d - Date.now()) / 60000);
    var t = min <= 0 ? 'in progress now' : min === 1 ? 'starts in 1 minute' : min < 60 ? 'starts in ' + min + ' minutes' :
      'starts ' + d.toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short' }) + ' at ' + d.toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' });
    return call.title + ' · ' + t;
  }

  /* ---------- markup ---------- */
  function toggle(key, label, hint, disabled) {
    var on = !disabled && prefs[key];
    return '<div class="pc-row"><span id="pc-l-' + key + '">' + label + (hint ? '<small>' + hint + '</small>' : '') + '</span>' +
      '<button type="button" class="tgl' + (on ? ' is-on' : '') + '" role="switch" aria-checked="' + on + '" aria-labelledby="pc-l-' + key + '" data-pref="' + key + '"' + (disabled ? ' disabled' : '') + '><i></i></button></div>';
  }
  function whoHTML() {
    var others = call ? call.people.filter(function (id) { return id !== PT.me(); }) : [];
    if (!others.length) return '<h3>Who can join</h3><div>' + PT.stack(channel.members, 4, 30) + '<span>Members of #' + PT.esc(channel.name) + '</span></div>';
    return '<h3>' + others.length + (others.length === 1 ? ' person' : ' people') + ' invited</h3><div>' + PT.stack(others, 4, 30) +
      '<span>' + PT.esc(others.map(function (id) { return PT.M(id).name.split(' ')[0]; }).join(', ')) + '</span></div>';
  }
  function html() {
    var waiting = call && call.waiting;
    var link = call && call.code ? '<div class="cl-link"><code>www.protask.space/c/' + PT.esc(call.code) + '</code><button class="icon-btn" type="button" id="pc-copy" aria-label="Copy the call link" title="Copy the call link">' + PT.icon('link', 18) + '</button></div><p class="cl-hint">Preview link: it does not open a call yet.</p>' : '';
    return window.PTCALL.header(channel, project) +
      '<div class="pc-body"><section aria-labelledby="pc-title"><div class="pc-head"><h2 id="pc-title">Ready to join?</h2><p id="pc-when">' + PT.esc(whenText()) + '</p></div>' +
      '<div class="pc-stage"><video id="pc-video" autoplay muted playsinline hidden aria-label="Your camera preview"></video>' +
      '<div class="pc-center" id="pc-center"><div class="pc-ring" id="pc-ring">' + PT.avatar(PT.me(), 120) + '</div><p id="pc-msg" role="status"></p>' +
      '<button class="btn pc-allow" type="button" id="pc-allow">Turn on camera and microphone</button></div>' +
      '<span class="pc-name" id="pc-name">' + PT.esc(PT.M(PT.me()).name) + ' (you)</span>' +
      '<div class="pc-controls"><button class="pc-ctl" type="button" id="pc-mic"></button><button class="pc-ctl" type="button" id="pc-cam"></button></div></div></section>' +

      '<aside class="card pc-side" aria-labelledby="pc-dev"><h3 id="pc-dev">Device settings</h3>' +
      '<div class="fld"><label for="pc-camsel">Camera</label><select id="pc-camsel" disabled><option>Turn on the camera to choose</option></select></div>' +
      '<div class="fld"><label for="pc-micsel">Microphone</label><select id="pc-micsel" disabled><option>Turn on the microphone to choose</option></select></div>' +
      '<div class="pc-meter" id="pc-meter" aria-hidden="true">' + new Array(11).join('<i></i>') + '</div><p class="pc-meter-t" id="pc-meter-t">Microphone not checked yet.</p>' +
      toggle('name', 'Show my name') + toggle('mirror', 'Mirror my video') + toggle('blur', 'Blur background', 'Not available yet', true) +
      '<div class="pc-who">' + whoHTML() +
      (waiting ? '<p class="cl-hint" style="margin-bottom:10px">This call has a waiting room.</p>' : '') +
      '<button class="btn btn--dark pc-join" type="button" id="pc-join">' + (waiting ? 'Ask to join' : call ? 'Join call' : 'Start call') + '</button>' +
      (call ? '<button class="pc-alt" type="button" id="pc-instant">Start an instant call instead</button>' : '') + link + '</div></aside></div>' +

      '<div class="pc-status"><span>' + PT.icon('privacy', 16) + 'Preview stays on this device</span><span id="st-cam"></span><span id="st-mic"></span><span id="st-net"></span>' +
      '<button class="cl-textlink" type="button" id="pc-help">Troubleshooting</button></div>';
  }

  /* ---------- state on screen ---------- */
  function status(id, label, kind, text) {
    var icon = kind === 'ok' ? 'check-circle' : kind === 'bad' ? 'warning' : 'info';
    var el = $('#st-' + id);
    if (el) el.innerHTML = '<span class="pc-' + kind + '">' + PT.icon(icon, 16) + '</span>' + label + ': <b>' + text + '</b>';
  }
  function track(kind) { return stream && stream.getTracks().filter(function (t) { return t.kind === kind && t.readyState === 'live'; })[0]; }
  function paint() {
    if (!$('#pc-video')) return;
    var v = track('video'), a = track('audio');
    [['mic', prefs.mic, 'microphone'], ['cam', prefs.cam, 'camera']].forEach(function (x) {
      var b = $('#pc-' + x[0]), label = 'Turn ' + x[2] + (x[1] ? ' off' : ' on');
      b.setAttribute('aria-pressed', String(x[1]));
      b.setAttribute('aria-label', x[1] ? x[2] + ' is on. ' + label : x[2] + ' is off. ' + label);
      b.title = label;
      b.innerHTML = glyph(x[0], !x[1]);
    });
    $('#pc-video').hidden = !v;
    $('#pc-video').style.transform = prefs.mirror ? 'scaleX(-1)' : 'none';
    $('#pc-center').hidden = !!v;
    $('#pc-name').hidden = !prefs.name;
    status('cam', 'Camera', v ? 'ok' : 'wait', v ? 'ready' : prefs.cam ? 'not checked' : 'off');
    status('mic', 'Microphone', a ? 'ok' : 'wait', a ? 'ready' : prefs.mic ? 'not checked' : 'off');
    if (!a) { level(0); $('#pc-meter-t').textContent = prefs.mic ? 'Microphone not checked yet.' : 'Your microphone is off.'; }
  }
  function level(n) {
    var bars = document.querySelectorAll('#pc-meter i');
    for (var i = 0; i < bars.length; i++) bars[i].classList.toggle('on', i < Math.round(n * 10));
    var ring = $('#pc-ring'); if (ring) ring.style.setProperty('--level', n.toFixed(2));
  }

  /* ---------- camera and microphone ---------- */
  function stopMeter() { cancelAnimationFrame(frame); if (audio) { audio.close(); audio = null; } }
  function stop() {
    request++; // ignores any permission answer that is still on its way
    stopMeter();
    if (stream) stream.getTracks().forEach(function (t) { t.stop(); });
    stream = null;
  }
  function meter() {
    stopMeter();
    var Ctx = window.AudioContext || window.webkitAudioContext;
    if (!track('audio') || !Ctx) return;
    audio = new Ctx();
    var node = audio.createAnalyser(); node.fftSize = 512;
    audio.createMediaStreamSource(stream).connect(node);
    var data = new Uint8Array(node.fftSize), heard = 0;
    (function tick() {
      node.getByteTimeDomainData(data);
      var sum = 0;
      for (var i = 0; i < data.length; i++) { var x = (data[i] - 128) / 128; sum += x * x; }
      var n = Math.min(1, Math.sqrt(sum / data.length) * 5);
      level(n);
      if (n > 0.08) heard = Date.now();
      var text = Date.now() - heard < 1500 ? 'We can hear you.' : 'Say something to test your microphone.';
      var el = $('#pc-meter-t'); if (el && el.textContent !== text) el.textContent = text;
      frame = requestAnimationFrame(tick);
    }());
  }
  function why(err) {
    var n = err && err.name;
    if (n === 'NotAllowedError' || n === 'SecurityError') return 'Access is blocked. Allow the camera and microphone from the icon next to the address bar, then try again.';
    if (n === 'NotFoundError') return 'No camera or microphone was found. Plug one in, or join without it.';
    if (n === 'NotReadableError') return 'Another application is using your camera or microphone. Close it, then try again.';
    return 'The camera or microphone could not start. Try again.';
  }
  function message(text) { var m = $('#pc-msg'); if (m) m.textContent = text; }

  function get(video, audioOn) {
    function pick(id) { return id ? { deviceId: { ideal: id } } : true; }
    return navigator.mediaDevices.getUserMedia({ video: video ? pick(prefs.camId) : false, audio: audioOn ? pick(prefs.micId) : false });
  }
  function start() {
    stop();
    if (!prefs.cam && !prefs.mic) { message('Camera and microphone are off. You can still join and listen.'); paint(); return; }
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) { message('This browser cannot open the camera here. Use http://localhost:3000 or a secure (https) address.'); return; }
    var mine = ++request;
    message('Waiting for your permission…');
    /* If asking for both fails, try each one alone, so a missing camera
       does not also lose the microphone. */
    get(prefs.cam, prefs.mic).catch(function (err) {
      if (!(prefs.cam && prefs.mic)) throw err;
      return get(false, true).catch(function () { return get(true, false); });
    }).then(function (s) {
      if (mine !== request) { s.getTracks().forEach(function (t) { t.stop(); }); return; }
      stream = s;
      if (!$('#pc-video')) { window.PTJOIN.paint(); return; }   // the Joining screen is showing
      $('#pc-video').srcObject = s;
      $('#pc-allow').hidden = true;
      message(!prefs.cam ? 'Your camera is off.' : track('video') ? '' : 'No camera available. You can join with audio only.');
      paint(); meter(); devices();
    }).catch(function (err) {
      if (mine !== request) return;
      if (!$('#pc-video')) { window.PTJOIN.paint(); return; }
      $('#pc-allow').hidden = false;
      $('#pc-allow').textContent = 'Try again';
      message(why(err));
      paint();
      status('cam', 'Camera', 'bad', 'unavailable');
      status('mic', 'Microphone', 'bad', 'unavailable');
    });
  }
  function devices() {
    navigator.mediaDevices.enumerateDevices().then(function (list) {
      [['videoinput', '#pc-camsel', 'video', 'Camera'], ['audioinput', '#pc-micsel', 'audio', 'Microphone']].forEach(function (x) {
        var sel = $(x[1]), t = track(x[2]); if (!sel) return;
        var found = list.filter(function (d) { return d.kind === x[0] && d.deviceId; });
        if (!t || !found.length) { sel.disabled = true; return; }
        var current = t.getSettings().deviceId;
        sel.innerHTML = found.map(function (d, i) { return '<option value="' + PT.esc(d.deviceId) + '"' + (d.deviceId === current ? ' selected' : '') + '>' + PT.esc(d.label || x[3] + ' ' + (i + 1)) + '</option>'; }).join('');
        sel.disabled = false;
      });
    });
  }
  function network() {
    if (!navigator.onLine) { status('net', 'Network', 'bad', 'offline'); return; }
    status('net', 'Network', 'wait', 'checking…');
    var from = performance.now();
    fetch('/api/health', { cache: 'no-store' }).then(function (r) {
      if (!r.ok) throw new Error();
      var ms = performance.now() - from;
      status('net', 'Server', 'ok', ms < 400 ? 'reachable' : 'reachable, slow');
    }).catch(function () { status('net', 'Server', 'bad', 'not reachable'); });
  }

  /* ---------- actions ---------- */
  function help() {
    var m = PT.modalShell('m-help', 'Troubleshooting', 'Try these in order.',
      '<ol><li>Click the icon next to the address bar and allow the camera and microphone.</li><li>Close other apps that use the camera (Zoom, Teams, Meet).</li><li>On Windows or macOS, check the privacy settings allow your browser to use them.</li><li>Unplug and plug the device back in, then reload the page.</li></ol>' +
      '<div class="foot"><button type="button" class="btn btn--dark" data-act="close">Close</button></div>');
    PT.openOverlay(m, 'button');
  }
  /* Switches to the Joining screen. The camera and microphone stay on. */
  function join() {
    stopMeter();
    var now = accepted || {
      id: call ? call.id : null, channel: channel.id,
      code: call ? call.code : PT.qs.get('code'),
      title: call ? call.title : 'Instant call in #' + channel.name,
      /* The host never waits. Calls saved before this change are your own. */
      waiting: !!(call && call.waiting && call.host && call.host !== PT.me())
    };
    now.mic = !!prefs.mic; now.cam = !!prefs.cam;
    window.PTFLOW.begin(now);
    window.PTJOIN.show({
      title: now.title,
      waiting: now.waiting,
      people: call ? call.people.filter(function (id) { return id !== PT.me(); }) : [],
      prefs: prefs,
      stream: function () { return stream; },
      cameraOn: function () { prefs.cam = true; savePrefs(); start(); },
      help: help,
      fail: function (why) { window.PTJOIN.stop(); stop(); window.PTCall.failed(why); },
      back: function () {
        var was = !!stream;
        draw();
        if (was) start();
        $('#pc-join').focus();
      }
    });
  }
  function bind() {
    $('#pc-allow').addEventListener('click', function () { prefs.cam = prefs.mic = true; savePrefs(); start(); });
    ['mic', 'cam'].forEach(function (k) {
      $('#pc-' + k).addEventListener('click', function () { prefs[k] = !prefs[k]; savePrefs(); start(); paint(); });
    });
    [['#pc-camsel', 'camId'], ['#pc-micsel', 'micId']].forEach(function (x) {
      $(x[0]).addEventListener('change', function (e) { prefs[x[1]] = e.target.value; savePrefs(); start(); });
    });
    Array.prototype.forEach.call(document.querySelectorAll('[data-pref]:not([disabled])'), function (b) {
      b.addEventListener('click', function () {
        var k = b.getAttribute('data-pref');
        prefs[k] = !prefs[k]; savePrefs();
        b.classList.toggle('is-on', prefs[k]); b.setAttribute('aria-checked', String(prefs[k]));
        paint();
      });
    });
    $('#pc-join').addEventListener('click', join);
    $('#pc-help').addEventListener('click', help);
    var copy = $('#pc-copy');
    if (copy) copy.addEventListener('click', function () {
      var text = 'www.protask.space/c/' + call.code;
      if (!navigator.clipboard) { PT.toast('Select the link and copy it.'); return; }
      navigator.clipboard.writeText(text).then(function () { PT.toast('Link copied.'); }, function () { PT.toast('Copy was blocked. Select the link and copy it.'); });
    });
    var instant = $('#pc-instant');
    if (instant) instant.addEventListener('click', function () { call = null; draw(); $('#pc-join').focus(); });
  }
  function draw() {
    stop();
    PT.page().innerHTML = html();
    bind(); paint(); network();
    message(prefs.cam || prefs.mic ? 'Check how you look and sound before you join.' : 'Camera and microphone are off.');
    /* Start by itself only when the browser already has permission,
       so nobody gets a permission pop-up they did not ask for. */
    if (navigator.permissions && navigator.permissions.query) {
      Promise.all(['camera', 'microphone'].map(function (n) { return navigator.permissions.query({ name: n }); }))
        .then(function (r) { if (r[0].state === 'granted' && r[1].state === 'granted' && !stream) start(); })
        .catch(function () {});
    }
  }

  window.PTPRE = {
    render: function () {
      PT = window.PT;
      channel = window.PTCALL.pickChannel();
      if (!channel) { PT.page().innerHTML = '<div class="cl-body"><p>No channel yet. <a href="chat.html">Create one in Chat</a> to start a call.</p></div>'; return; }
      PT.ctx.c = channel.id;
      PT.renderSidebar();
      project = channel.p || 'p1';
      var saved = read(K_PREFS, {}) || {};
      prefs = { cam: saved.cam !== false, mic: saved.mic !== false, name: saved.name !== false, mirror: saved.mirror !== false,
        camId: typeof saved.camId === 'string' ? saved.camId : '', micId: typeof saved.micId === 'string' ? saved.micId : '' };
      call = findCall();
      accepted = null;
      if (PT.qs.get('auto') && !autoDone) {
        autoDone = true;
        accepted = window.PTFLOW.get();
        prefs.mic = !!accepted.mic; prefs.cam = !!accepted.cam;
        history.replaceState(null, '', window.PTFLOW.url('precall')); // refresh or Back will not rejoin
      }
      draw();
      clearInterval(clockTimer);
      clockTimer = setInterval(function () { var el = $('#pc-when'); if (el) el.textContent = whenText(); }, 15000);
      window.addEventListener('pagehide', function () { window.PTJOIN.stop(); stop(); }); // turns the camera light off when leaving
      window.addEventListener('pageshow', function (e) { if (e.persisted) { PT.page().className = 'page page--call'; draw(); } });
      window.addEventListener('online', network);
      window.addEventListener('offline', network);
      if (accepted) { start(); join(); accepted = null; }
    }
  };
}());
