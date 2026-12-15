/* ProTask whiteboards: storage, data model, templates and thumbnails.
   Everything lives in the browser (localStorage key protask.boards.v1). The shape of a board is documented in the backend recap:
   { id, title, p (project id), star, created, updated, grid, view:{x,y,z}, items:[ ... ] } */
(function () {
  'use strict';
  var WB = window.PTWB = window.PTWB || {};
  var KEY = 'protask.boards.v1';

  /* ---------- palettes ---------- */
  WB.COLORS = {
    yellow: ['#ffe27a', 'Yellow'], blue: ['#cfe3ff', 'Blue'], lilac: ['#dccffa', 'Lilac'], pink: ['#f6b9d1', 'Pink'],
    mint: ['#c4efd6', 'Mint'], peach: ['#ffd3b0', 'Peach'], white: ['#ffffff', 'White']
  };
  WB.INK = { ink: ['#1c2333', 'Black'], purple: ['#6647f0', 'Purple'], blue: ['#0091ff', 'Blue'], green: ['#078d3b', 'Green'], red: ['#c62a2f', 'Red'], orange: ['#d9600f', 'Orange'] };
  WB.SIZES = { sticky: [200, 200], text: [320, 40], shape: [200, 120], frame: [480, 360], task: [320, 196], file: [280, 168], link: [300, 84], comment: [34, 34] };
  WB.TEXT_PX = { s: 16, m: 22, l: 32, xl: 48 };

  var TYPES = { sticky: 1, text: 1, shape: 1, arrow: 1, pen: 1, frame: 1, task: 1, file: 1, link: 1, image: 1, comment: 1 };
  var SHAPES = { rect: 1, round: 1, ellipse: 1, diamond: 1 };

  WB.uid = function () { return 'w' + Math.random().toString(36).slice(2, 8) + Date.now().toString(36).slice(-4); };
  function num(v, d) { v = +v; return isFinite(v) ? Math.max(-1e6, Math.min(1e6, v)) : d; }
  function str(v, n) { return typeof v === 'string' ? v.slice(0, n) : ''; }
  function pt(p) { return Array.isArray(p) && p.length > 1 ? [num(p[0], 0), num(p[1], 0)] : [0, 0]; }

  /* Keep only the fields we know, with sane limits. Anything else in storage is dropped. */
  WB.clean = function (r) {
    if (!r || typeof r !== 'object' || !TYPES[r.t]) return null;
    var it = { id: str(r.id, 24) || WB.uid(), t: r.t };
    if (r.t !== 'arrow' && r.t !== 'pen') { it.x = num(r.x, 0); it.y = num(r.y, 0); }
    if (r.t !== 'arrow' && r.t !== 'pen' && r.t !== 'comment') { var d = WB.SIZES[r.t] || [200, 120]; it.w = Math.max(24, num(r.w, d[0])); it.h = Math.max(24, num(r.h, d[1])); }
    switch (r.t) {
      case 'sticky': it.c = WB.COLORS[r.c] ? r.c : 'yellow'; it.text = str(r.text, 1500); break;
      case 'text': it.text = str(r.text, 3000); it.size = WB.TEXT_PX[r.size] ? r.size : 'm'; it.f = r.f === 'sans' ? 'sans' : 'hand'; it.tc = WB.INK[r.tc] ? r.tc : 'ink'; it.al = r.al === 'center' || r.al === 'right' ? r.al : 'left'; break;
      case 'shape': it.k = SHAPES[r.k] ? r.k : 'rect'; it.c = WB.COLORS[r.c] ? r.c : 'none'; it.text = str(r.text, 500); break;
      case 'arrow': it.a = pt(r.a); it.b = pt(r.b); it.from = str(r.from, 24) || null; it.to = str(r.to, 24) || null; it.hd = r.hd === 'both' || r.hd === 'none' ? r.hd : 'end'; it.dash = !!r.dash; it.sw = [2, 3, 5].indexOf(+r.sw) > -1 ? +r.sw : 3; it.tc = WB.INK[r.tc] ? r.tc : 'ink'; break;
      case 'pen': it.pts = (Array.isArray(r.pts) ? r.pts.slice(0, 4000) : []).map(pt); it.sw = [2, 3, 6].indexOf(+r.sw) > -1 ? +r.sw : 3; it.tc = WB.INK[r.tc] ? r.tc : 'ink'; if (it.pts.length < 2) return null; break;
      case 'frame': it.title = str(r.title, 80); break;
      case 'task': it.tid = str(r.tid, 40); if (!it.tid) return null; break;
      case 'file': it.fid = str(r.fid, 40); if (!it.fid) return null; break;
      case 'link': it.url = WB.safeUrl(r.url); if (!it.url) return null; it.title = str(r.title, 120); break;
      case 'image': if (typeof r.src !== 'string' || !/^data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+\/=]+$/.test(r.src)) return null; it.src = r.src; it.name = str(r.name, 120); break;
      case 'comment': it.thread = (Array.isArray(r.thread) ? r.thread.slice(0, 50) : []).map(function (m) { return m && typeof m === 'object' ? { by: str(m.by, 24), text: str(m.text, 1000), ts: num(m.ts, Date.now()) } : null; }).filter(Boolean); break;
    }
    return it;
  };
  WB.safeUrl = function (u) {
    if (typeof u !== 'string') return '';
    try { var x = new URL(u.trim()); return /^https?:$/.test(x.protocol) ? x.href.slice(0, 600) : ''; } catch (e) { return ''; }
  };
  function cleanBoard(r) {
    if (!r || typeof r !== 'object') return null;
    var v = r.view || {};
    return {
      id: str(r.id, 24) || WB.uid(), title: str(r.title, 80) || 'Untitled whiteboard', p: str(r.p, 24) || 'p1', star: !!r.star,
      created: num(r.created, Date.now()), updated: num(r.updated, Date.now()), grid: r.grid !== false,
      view: { x: num(v.x, 0), y: num(v.y, 0), z: Math.max(0.1, Math.min(4, num(v.z, 1))) },
      items: (Array.isArray(r.items) ? r.items.slice(0, 1500) : []).map(WB.clean).filter(Boolean)
    };
  }

  /* ---------- store ---------- */
  var state = null;
  WB.load = function () {
    if (state) return state;
    try { var s = JSON.parse(localStorage.getItem(KEY)); if (s && Array.isArray(s.boards)) state = { boards: s.boards.map(cleanBoard).filter(Boolean).slice(0, 100), seeded: !!s.seeded }; } catch (e) { }
    if (!state) state = { boards: [], seeded: false };
    if (!state.seeded) { seed(); }
    return state;
  };
  WB.save = function () { try { localStorage.setItem(KEY, JSON.stringify(state)); return true; } catch (e) { return false; } };
  WB.get = function (id) { return WB.load().boards.filter(function (b) { return b.id === id; })[0] || null; };
  WB.create = function (o) {
    var PT = window.PT, p = o.p && PT.P(o.p) ? o.p : (PT.DATA.projects[0] || {}).id;
    var b = { id: WB.uid(), title: (o.title || '').trim().slice(0, 80) || 'Untitled whiteboard', p: p, star: false, created: Date.now(), updated: Date.now(), grid: true, view: { x: 0, y: 0, z: 1 }, items: [] };
    var tpl = WB.TEMPLATES[o.tpl];
    if (tpl) { b.items = tpl.build(p).map(WB.clean).filter(Boolean); }
    WB.load().boards.unshift(b); WB.save(); return b;
  };
  WB.remove = function (id) { var s = WB.load(); s.boards = s.boards.filter(function (b) { return b.id !== id; }); WB.save(); };
  WB.duplicate = function (id) {
    var b = WB.get(id); if (!b) return null;
    var c = JSON.parse(JSON.stringify(b)), map = {};
    c.id = WB.uid(); c.title = (b.title + ' (copy)').slice(0, 80); c.star = false; c.created = c.updated = Date.now();
    c.items.forEach(function (it) { var n = WB.uid(); map[it.id] = n; it.id = n; });
    c.items.forEach(function (it) { if (it.from) it.from = map[it.from] || null; if (it.to) it.to = map[it.to] || null; });
    WB.load().boards.unshift(c); WB.save(); return c;
  };
  WB.ago = function (ts) {
    var m = Math.round((Date.now() - ts) / 60000);
    if (m < 1) return 'just now'; if (m < 60) return m + ' min ago';
    var h = Math.round(m / 60); if (h < 24) return h + ' h ago';
    var d = Math.round(h / 24); return d === 1 ? 'yesterday' : d + ' days ago';
  };

  /* ---------- geometry shared with thumbnails ---------- */
  WB.center = function (it) { return [it.x + it.w / 2, it.y + it.h / 2]; };
  /* Where a line from the centre of `it` towards (tx,ty) leaves the item. */
  WB.edge = function (it, tx, ty) {
    var c = WB.center(it), dx = tx - c[0], dy = ty - c[1], hw = it.w / 2 + 5, hh = it.h / 2 + 5;
    if (!dx && !dy) return c;
    var k = it.t === 'shape' && it.k === 'ellipse' ? Math.sqrt(dx * dx / (hw * hw) + dy * dy / (hh * hh)) :
      it.t === 'shape' && it.k === 'diamond' ? Math.abs(dx) / hw + Math.abs(dy) / hh : Math.max(Math.abs(dx) / hw, Math.abs(dy) / hh);
    return [c[0] + dx / k, c[1] + dy / k];
  };
  WB.ends = function (it, byId) {
    var fa = it.from && byId(it.from), tb = it.to && byId(it.to);
    var ca = fa ? WB.center(fa) : it.a, cb = tb ? WB.center(tb) : it.b;
    return [fa ? WB.edge(fa, cb[0], cb[1]) : it.a, tb ? WB.edge(tb, ca[0], ca[1]) : it.b];
  };
  WB.bbox = function (it, byId) {
    if (it.t === 'arrow') { var e = WB.ends(it, byId), p = 4; return { x: Math.min(e[0][0], e[1][0]) - p, y: Math.min(e[0][1], e[1][1]) - p, w: Math.abs(e[0][0] - e[1][0]) + 2 * p, h: Math.abs(e[0][1] - e[1][1]) + 2 * p }; }
    if (it.t === 'pen') {
      var x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9; it.pts.forEach(function (q) { x0 = Math.min(x0, q[0]); y0 = Math.min(y0, q[1]); x1 = Math.max(x1, q[0]); y1 = Math.max(y1, q[1]); });
      var pd = it.sw + 2; return { x: x0 - pd, y: y0 - pd, w: x1 - x0 + 2 * pd, h: y1 - y0 + 2 * pd };
    }
    if (it.t === 'comment') return { x: it.x, y: it.y, w: 34, h: 34 };
    return { x: it.x, y: it.y, w: it.w, h: it.h };
  };
  WB.bounds = function (items, byId) {
    if (!items.length) return null;
    var x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9;
    items.forEach(function (it) { var b = WB.bbox(it, byId); x0 = Math.min(x0, b.x); y0 = Math.min(y0, b.y); x1 = Math.max(x1, b.x + b.w); y1 = Math.max(y1, b.y + b.h); });
    return { x: x0, y: y0, w: x1 - x0, h: y1 - y0 };
  };

  /* ---------- thumbnails (gallery cards, templates) ---------- */
  WB.thumb = function (items, w, h) {
    w = w || 320; h = h || 180;
    var byId = function (id) { return items.filter(function (i) { return i.id === id; })[0]; };
    var b = WB.bounds(items, byId);
    if (!b) return '<svg viewBox="0 0 ' + w + ' ' + h + '" aria-hidden="true"><text x="50%" y="52%" text-anchor="middle" fill="#98a2b3" font-size="13" font-family="Inter,sans-serif">Empty canvas</text></svg>';
    var pad = 24, s = Math.min((w - pad * 2) / b.w, (h - pad * 2) / b.h); s = Math.min(s, 1);
    var ox = (w - b.w * s) / 2 - b.x * s, oy = (h - b.h * s) / 2 - b.y * s, out = '';
    var X = function (v) { return (v * s + ox).toFixed(1); }, Y = function (v) { return (v * s + oy).toFixed(1); };
    var order = items.slice().sort(function (a, c) { return (a.t === 'frame' ? 0 : 1) - (c.t === 'frame' ? 0 : 1); });
    order.forEach(function (it) {
      if (it.t === 'frame') out += '<rect x="' + X(it.x) + '" y="' + Y(it.y) + '" width="' + (it.w * s).toFixed(1) + '" height="' + (it.h * s).toFixed(1) + '" rx="4" fill="#fff" stroke="#d5dae6"/>';
      else if (it.t === 'sticky') out += '<rect x="' + X(it.x) + '" y="' + Y(it.y) + '" width="' + (it.w * s).toFixed(1) + '" height="' + (it.h * s).toFixed(1) + '" rx="2" fill="' + WB.COLORS[it.c][0] + '"/>';
      else if (it.t === 'shape') out += '<rect x="' + X(it.x) + '" y="' + Y(it.y) + '" width="' + (it.w * s).toFixed(1) + '" height="' + (it.h * s).toFixed(1) + '" rx="' + (it.k === 'rect' ? 2 : it.h * s / 2) + '" fill="' + (it.c === 'none' ? '#fff' : WB.COLORS[it.c][0]) + '" stroke="#1c2333" stroke-width="1"/>';
      else if (it.t === 'text') out += '<rect x="' + X(it.x) + '" y="' + Y(it.y) + '" width="' + Math.max(6, Math.min(it.w, (it.text || '').length * 12) * s).toFixed(1) + '" height="' + Math.max(2, 9 * s).toFixed(1) + '" rx="1.5" fill="#1c2333" opacity=".75"/>';
      else if (it.t === 'arrow') { var e = WB.ends(it, byId); out += '<line x1="' + X(e[0][0]) + '" y1="' + Y(e[0][1]) + '" x2="' + X(e[1][0]) + '" y2="' + Y(e[1][1]) + '" stroke="#1c2333" stroke-width="1.4"/>'; }
      else if (it.t === 'pen') out += '<polyline fill="none" stroke="' + WB.INK[it.tc][0] + '" stroke-width="1.4" points="' + it.pts.map(function (q) { return X(q[0]) + ',' + Y(q[1]); }).join(' ') + '"/>';
      else if (it.t === 'comment') out += '<circle cx="' + X(it.x + 17) + '" cy="' + Y(it.y + 17) + '" r="4" fill="#6647f0"/>';
      else out += '<rect x="' + X(it.x) + '" y="' + Y(it.y) + '" width="' + (it.w * s).toFixed(1) + '" height="' + (it.h * s).toFixed(1) + '" rx="3" fill="#fff" stroke="#c9cfdc"/><rect x="' + X(it.x) + '" y="' + Y(it.y) + '" width="' + (it.w * s).toFixed(1) + '" height="' + Math.max(2, 26 * s).toFixed(1) + '" rx="2" fill="' + (it.t === 'task' ? '#6647f0' : it.t === 'image' ? '#98a2b3' : '#0091ff') + '" opacity=".85"/>';
    });
    return '<svg viewBox="0 0 ' + w + ' ' + h + '" preserveAspectRatio="xMidYMid meet" aria-hidden="true">' + out + '</svg>';
  };

  /* ---------- templates ---------- */
  function S(x, y, c, text, w, h) { return { t: 'sticky', x: x, y: y, c: c, text: text, w: w || 200, h: h || 200 }; }
  function T(x, y, text, size, o) { o = o || {}; return { t: 'text', x: x, y: y, w: o.w || 320, h: 40, text: text, size: size || 'm', f: o.f || 'hand', tc: o.tc || 'ink', al: o.al || 'left' }; }
  function F(x, y, w, h, title) { return { t: 'frame', x: x, y: y, w: w, h: h, title: title }; }
  function openTasks(p, n) { var PT = window.PT; return PT.tasks().filter(function (t) { return t.p === p && t.status !== 'done'; }).sort(function (a, b) { return ({ High: 0, Medium: 1, Low: 2 }[a.priority] || 1) - ({ High: 0, Medium: 1, Low: 2 }[b.priority] || 1); }).slice(0, n); }
  function shape(id, k, x, y, w, h, text, c) { return { id: id, t: 'shape', k: k, x: x, y: y, w: w, h: h, text: text, c: c || 'none' }; }
  function link(from, to, o) { o = o || {}; return { t: 'arrow', a: [0, 0], b: [0, 0], from: from, to: to, hd: 'end', sw: 3, dash: !!o.dash }; }

  WB.TEMPLATES = {
    blank: { name: 'Blank whiteboard', desc: 'An empty infinite canvas.', build: function () { return []; } },
    matrix: {
      name: 'Impact / effort matrix', desc: 'Rank ideas and tasks by value and cost. Starts with your open tasks.',
      build: function (p) {
        var ts = openTasks(p, 5), PT = window.PT, fs = PT.files().filter(function (f) { return f.p === p; }).slice(0, 1), items = [
          { t: 'arrow', a: [0, -380], b: [0, 430], hd: 'none', sw: 5 }, { t: 'arrow', a: [-660, 25], b: [660, 25], hd: 'none', sw: 5 },
          T(-110, -450, 'High impact', 'l', { w: 220, al: 'center' }), T(-110, 440, 'Low impact', 'l', { w: 220, al: 'center' }),
          T(-740, -10, 'Low effort', 'l', { w: 220 }), T(520, -10, 'High effort', 'l', { w: 220, al: 'right' }),
          T(-640, -380, 'Quick wins', 'm', { w: 200, tc: 'green', f: 'sans' }), T(440, -380, 'Big bets', 'm', { w: 200, tc: 'purple', f: 'sans', al: 'right' }),
          T(-640, 380, 'Fill-ins', 'm', { w: 200, f: 'sans' }), T(440, 380, 'Money pits', 'm', { w: 200, tc: 'red', f: 'sans', al: 'right' }),
          S(120, -330, 'blue', 'Allow users to pin to top and bottom'), S(-380, 130, 'lilac', 'Improve starter template load time'), S(-650, 210, 'pink', 'Users could not find out how to move sections')
        ];
        if (ts[0]) items.push({ t: 'task', x: -640, y: -330, tid: ts[0].id });
        if (fs[0]) items.push({ t: 'file', x: 330, y: -300, fid: fs[0].id });
        items.push({ t: 'link', x: 330, y: -100, url: 'https://docs.google.com/document', title: 'Review: Moonshot goals' });
        var rest = ts.slice(1);
        if (rest.length) { items.unshift(F(-1230, -420, 400, 60 + rest.length * 214, 'Backlog')); rest.forEach(function (t, i) { items.push({ t: 'task', x: -1190, y: -360 + i * 214, tid: t.id }); }); }
        return items;
      }, view: { x: 640, y: 540, z: 0.62 }
    },
    retro: {
      name: 'Sprint retrospective', desc: 'Went well, to improve, actions. Ready for the whole team.',
      build: function () {
        return [T(-690, -150, 'Sprint retrospective', 'xl', { w: 700 }), F(-690, -60, 420, 560, 'Went well'), F(-210, -60, 420, 560, 'To improve'), F(270, -60, 420, 560, 'Actions'),
          S(-660, -10, 'mint', 'Daily stand-ups kept everyone aligned'), S(-440, -10, 'mint', 'Design review was fast', 200, 160), S(-180, -10, 'peach', 'Too many tasks in progress at once'), S(40, -10, 'peach', 'Unclear definition of done', 200, 160),
          S(300, -10, 'lilac', 'Limit work in progress to 3 per person'), S(520, -10, 'lilac', 'Write a short checklist for “done”', 200, 160)];
      }, view: { x: 760, y: 280, z: 0.8 }
    },
    brainstorm: {
      name: 'Brainstorm', desc: 'One topic in the middle, ideas around it, joined by connectors.',
      build: function () {
        var c = shape('wb-c', 'ellipse', -140, -80, 280, 160, 'What should the demo show?', 'yellow');
        var a = S(-560, -330, 'blue', 'Create a task in under 3 minutes', 190, 170), b = S(330, -330, 'pink', 'Project health score with its rule', 190, 170), d = S(-560, 190, 'mint', 'Invite a teammate by e-mail link', 190, 170), e = S(330, 190, 'lilac', 'Notes to tasks, reviewed by a human', 190, 170);
        [a, b, d, e].forEach(function (x, i) { x.id = 'wb-s' + i; });
        return [c, a, b, d, e, link('wb-c', 'wb-s0'), link('wb-c', 'wb-s1'), link('wb-c', 'wb-s2'), link('wb-c', 'wb-s3')];
      }, view: { x: 700, y: 420, z: 0.85 }
    },
    flow: {
      name: 'User flow', desc: 'Shapes and connectors that stay attached when you move them.',
      build: function () {
        var s = [shape('wb-a', 'round', -620, -60, 160, 80, 'Start', 'mint'), shape('wb-b', 'rect', -360, -60, 200, 80, 'Sign up'), shape('wb-c', 'diamond', -60, -100, 240, 160, 'E-mail verified?', 'yellow'),
          shape('wb-d', 'rect', 280, -60, 220, 80, 'Create first project'), shape('wb-e', 'round', 600, -60, 160, 80, 'Done', 'mint'), shape('wb-f', 'rect', -60, 190, 240, 80, 'Resend the link')];
        return s.concat([link('wb-a', 'wb-b'), link('wb-b', 'wb-c'), link('wb-c', 'wb-d'), link('wb-d', 'wb-e'), link('wb-c', 'wb-f', { dash: true }), T(190, -110, 'Yes', 's', { w: 60, f: 'sans' }), T(30, 120, 'No', 's', { w: 60, f: 'sans' })]);
      }, view: { x: 760, y: 360, z: 0.85 }
    }
  };
  WB.TEMPLATE_ORDER = ['blank', 'matrix', 'retro', 'brainstorm', 'flow'];

  function seed() {
    var PT = window.PT, s = state;
    s.seeded = true;
    var p1 = PT.P('p1') ? 'p1' : (PT.DATA.projects[0] || {}).id; if (!p1) { WB.save(); return; }
    function add(title, tpl, star, ago) { var b = { id: WB.uid(), title: title, p: p1, star: star, created: Date.now() - ago, updated: Date.now() - ago, grid: true, view: { x: 0, y: 0, z: 1 }, items: WB.TEMPLATES[tpl].build(p1).map(WB.clean).filter(Boolean) }; s.boards.push(b); }
    add('Priority mapping', 'matrix', true, 3 * 60000); add('Sprint 3 retrospective', 'retro', false, 26 * 3600000);
    WB.save();
  }
})();
