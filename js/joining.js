/* =========================================================
   ProTask – Calls: "Joining call" screen
   Shown inside join-call.html so the camera and microphone
   chosen on the pre-call screen stay on. The checks are real;
   the call itself does not exist yet (no video service).
   ========================================================= */
(function () {
  'use strict';

  var PT, ctx, timers = [], net = 'wait', run = 0;

  function $(sel) { return document.querySelector(sel); }
  function clear() { timers.forEach(clearTimeout); timers = []; run++; }
  function later(fn, ms) { timers.push(setTimeout(fn, ms)); }
  function live(kind) {
    var s = ctx.stream();
    return !!(s && s.getTracks().some(function (t) { return t.kind === kind && t.readyState === 'live'; }));
  }

  function row(state, text) {
    var icon = state === 'ok' ? 'check' : state === 'bad' ? 'close' : state === 'off' ? 'warning' : 'more';
    return '<li class="' + state + '"><span class="jn-mark">' + PT.icon(icon, 14) + '</span>' + text + '</li>';
  }
  function deviceRow(wanted, kind, name) {
    if (live(kind)) return row('ok', name + ' ready');
    return row('off', wanted ? name + ' not available' : name + ' off');
  }

  /* Redraws the checklist, the ring and the side card. */
  function paint() {
    if (!$('#jn-checks')) return;
    var p = ctx.prefs;
    $('#jn-checks').innerHTML = deviceRow(p.mic, 'audio', 'Microphone') + deviceRow(p.cam, 'video', 'Camera') +
      row(net, net === 'ok' ? 'Server reachable' : net === 'bad' ? 'Server not reachable' : 'Checking the connection…');
    var card = $('#jn-cardbody'), cam = live('video');
    if (cam && !card.querySelector('video')) {
      card.innerHTML = '<p>This is how you will appear.</p><video autoplay muted playsinline aria-label="Your camera preview"></video>';
      card.querySelector('video').srcObject = ctx.stream();
      if (!p.mirror) card.querySelector('video').style.transform = 'none';
    } else if (!cam) {
      card.innerHTML = '<p>Your video is off until you turn it on.</p><button type="button" id="jn-cam">Turn on camera</button>';
      $('#jn-cam').addEventListener('click', ctx.cameraOn);
    }
  }
  function progress(n) { var a = $('#jn-arc'); if (a) a.style.strokeDashoffset = 100 - n; }
  function heading(title, sub) {
    $('#jn-h').textContent = title;
    $('#jn-sub').textContent = sub;
  }

  function connect() {
    var mine = ++run;
    net = 'wait'; heading('Joining call…', ctx.title); progress(30); paint();
    var ping = fetch('/api/health', { cache: 'no-store' }).then(function (r) { return r.ok; }, function () { return false; });
    /* A short pause so the screen can be read; then the real result. */
    later(function () { progress(65); }, 600);
    later(function () {
      ping.then(function (ok) {
        if (mine !== run || !$('#jn-h')) return;
        net = ok ? 'ok' : 'bad';
        paint();
        if (!ok) {
          ctx.fail(navigator.onLine ? 'server' : 'offline');
          return;
        }
        progress(100);
        window.PTFLOW.update({ mic: live('audio'), cam: live('video') });
        var next = window.PTFLOW.url(ctx.waiting ? 'waiting' : 'live');
        heading('You are ready', ctx.waiting ? 'Opening the waiting room…' : 'Opening the call…');
        later(function () { location.assign(next); }, 900);
      });
    }, 1600);
  }

  function leave() {
    clear();
    PT.page().className = 'page page--call';
    ctx.back();
  }

  window.PTJOIN = {
    paint: paint,
    stop: clear,
    /* opts: title, waiting, people, prefs, stream(), cameraOn(), help(), back() */
    show: function (opts) {
      PT = window.PT; ctx = opts; clear();
      var page = PT.page();
      page.className = 'page page--joining';
      page.innerHTML = '<div class="jn"><div class="jn-top"><p class="jn-title">' + PT.esc(ctx.title) + '</p><button class="btn jn-btn" type="button" id="jn-help">Need help?</button></div>' +
        '<div class="jn-center"><div class="jn-orb" aria-hidden="true"><svg viewBox="0 0 208 208"><circle class="jn-track" cx="104" cy="104" r="98"/><circle class="jn-arc" id="jn-arc" cx="104" cy="104" r="98" pathLength="100" style="stroke-dashoffset:90"/></svg>' +
        PT.stack([PT.me()].concat(ctx.people), 3, 64) + '</div>' +
        '<div role="status"><h2 id="jn-h" tabindex="-1"></h2><p class="jn-sub" id="jn-sub"></p></div><ul class="jn-checks" id="jn-checks" aria-label="Checks"></ul>' +
        '<button class="btn jn-btn" type="button" id="jn-cancel">Cancel</button></div>' +
        '<aside class="jn-card" aria-labelledby="jn-ch"><h3 id="jn-ch">' + PT.icon('info', 16) + 'While you wait</h3><div id="jn-cardbody"></div></aside></div>';
      $('#jn-help').addEventListener('click', ctx.help);
      $('#jn-cancel').addEventListener('click', leave);
      connect();
      $('#jn-h').focus();
    }
  };
}());
