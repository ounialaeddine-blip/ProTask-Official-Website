/* Orvo, the ProTask assistant. Answers are plain rules over your own tasks: no AI model is connected yet.
   It offers the two AI features of the CdC (weekly summary, notes to tasks with human review),
   plus overdue and workload questions. Uses the shell through window.PT. */
(function () {
  'use strict';
  var EXT = ['webp', 'gif', 'png', 'svg'];
  var ASKS = [
    { id: 'summary', icon: 'reports', name: 'Weekly summary', text: 'Progress, due dates and risks' },
    { id: 'notes', icon: 'tasks', name: 'Notes to tasks', text: 'Turn meeting notes into tasks' },
    { id: 'late', icon: 'flag', name: 'Overdue tasks', text: 'What needs attention first' },
    { id: 'load', icon: 'users', name: 'Team workload', text: 'Open tasks per person' }
  ];
  var mode = 'ask', PT;

  /* The pet: tries images/orvo/<state>.<ext>, then idle, then keeps the letter mark. */
  function pet(state) {
    var box = document.getElementById('ov-pet'); if (!box) return;
    box.setAttribute('data-state', state);
    var names = state === 'idle' ? ['idle'] : [state, 'idle'], tries = [];
    names.forEach(function (n) { EXT.forEach(function (e) { tries.push('images/orvo/' + n + '.' + e); }); });
    var img = new Image();
    img.alt = '';
    img.onload = function () { if (box.getAttribute('data-state') === state) { box.textContent = ''; box.appendChild(img); box.classList.add('has-art'); } };
    img.onerror = function () { if (tries.length) img.src = tries.shift(); };
    img.src = tries.shift();
  }

  function list(items) { return '<ul>' + items.map(function (i) { return '<li>' + i + '</li>'; }).join('') + '</ul>'; }
  function line(t) { return PT.esc(t.title) + ' <small>' + PT.esc(PT.M(t.who).name) + ' · ' + PT.dueLabel(t) + '</small>'; }

  function reply(kind) {
    var ts = PT.tasks(), open = ts.filter(function (t) { return t.status !== 'done'; });
    var late = open.filter(function (t) { return t.due < 0; }).sort(function (a, b) { return a.due - b.due; });
    if (!ts.length) return '<h2>No tasks yet</h2><p>Create a task, or paste your notes in “Notes to tasks”.</p>';
    if (kind === 'late') return late.length ? '<h2>' + late.length + ' overdue</h2>' + list(late.slice(0, 8).map(line)) : '<h2>Nothing is overdue</h2><p>' + open.length + ' tasks are still open.</p>';
    if (kind === 'load') {
      var per = {}; open.forEach(function (t) { per[t.who] = (per[t.who] || 0) + 1; });
      return '<h2>Open tasks per person</h2>' + list(Object.keys(per).sort(function (a, b) { return per[b] - per[a]; }).map(function (i) { return PT.esc(PT.M(i).name) + ' <small>' + per[i] + ' open</small>'; }));
    }
    var week = open.filter(function (t) { return t.due >= 0 && t.due <= 7; }).sort(function (a, b) { return a.due - b.due; });
    return '<h2>Weekly summary</h2><p>' + (ts.length - open.length) + ' of ' + ts.length + ' tasks done. ' + week.length + ' due in the next 7 days, ' + late.length + ' overdue.</p>' +
      (week.length ? '<h3>Coming up</h3>' + list(week.slice(0, 5).map(line)) : '') + (late.length ? '<h3>Late</h3>' + list(late.slice(0, 5).map(line)) : '');
  }

  /* One task per line; list marks are removed. Nothing is saved before you confirm. */
  function review(text) {
    var lines = text.split('\n').map(function (l) { return l.replace(/^\s*(?:[-*•]|\[ ?\]|\d+[.)])\s*/, '').trim().slice(0, 120); }).filter(Boolean).slice(0, 20);
    var projects = PT.DATA.projects;
    if (!projects.length) return '<h2>Start with a project</h2><p>Tasks live inside a project.</p><button class="btn btn--dark" type="button" data-act="newproject">New project</button>';
    if (!lines.length) return '<h2>No task found</h2><p>Write one task per line.</p>';
    return '<h2>Review before creating</h2><form id="ov-review"><ul class="ov-review">' + lines.map(function (l, i) {
      return '<li><input type="checkbox" id="ov-c' + i + '" checked><label class="sr" for="ov-c' + i + '">Create task ' + (i + 1) + '</label><input type="text" maxlength="120" aria-label="Title of task ' + (i + 1) + '" value="' + PT.esc(l) + '"></li>';
    }).join('') + '</ul><div class="ov-foot"><label for="ov-p">Project</label><select id="ov-p">' + projects.map(function (p) { return '<option value="' + p.id + '">' + PT.esc(p.name) + '</option>'; }).join('') +
      '</select><button class="btn btn--dark" type="submit">Create tasks</button></div><p class="ov-note">Assigned to you, due in 7 days, medium priority. You can change this on the board.</p></form>';
  }

  function show(html) {
    var out = document.getElementById('ov-out');
    out.innerHTML = html; out.hidden = false;
  }
  function run(html) {
    pet('thinking');
    setTimeout(function () { show(html()); pet('idle'); }, 350);
  }
  function setMode(next) {
    mode = next;
    var notes = mode === 'notes', q = document.getElementById('ov-q');
    [].forEach.call(document.querySelectorAll('.ov-tab'), function (b) { b.setAttribute('aria-pressed', String(b.getAttribute('data-mode') === mode)); });
    q.rows = notes ? 6 : 2;
    q.placeholder = notes ? 'Paste your notes, one task per line' : 'Ask about your week, overdue tasks or workload';
    document.getElementById('ov-send-t').textContent = notes ? 'Find tasks' : 'Ask Orvo';
  }

  function createTasks(form) {
    var tasks = PT.tasks(), pid = form.querySelector('#ov-p').value, n = 0;
    [].forEach.call(form.querySelectorAll('li'), function (li) {
      var title = li.querySelector('[type=text]').value.trim();
      if (!li.querySelector('[type=checkbox]').checked || !title) return;
      tasks.push({ id: 'n' + Date.now() + n++, p: pid, title: title, status: 'todo', priority: 'Medium', label: 'Design', who: PT.me(), due: 7, upd: 0, comments: 0, files: 0 });
    });
    if (!n) { PT.toast('Select at least one task.'); return; }
    PT.saveTasks(); PT.renderSidebar();
    show('<h2>' + n + (n > 1 ? ' tasks' : ' task') + ' created</h2><p><a class="btn btn--line" href="board.html?p=' + encodeURIComponent(pid) + '">Open the board</a></p>');
    document.getElementById('ov-q').value = '';
    pet('happy');
  }

  function render() {
    PT = window.PT;
    var el = PT.page();
    el.className = 'page page--orvo';
    el.innerHTML = '<div class="ov"><div class="ov-hero"><div class="ov-pet" id="ov-pet" aria-hidden="true">O</div><h1>Orvo</h1><p>Your ProTask assistant</p></div>' +
      '<div class="ov-tabs" role="group" aria-label="What Orvo should do"><button type="button" class="ov-tab" data-mode="ask">' + PT.icon('ai', 16) + 'Ask</button><button type="button" class="ov-tab" data-mode="notes">' + PT.icon('tasks', 16) + 'Notes to tasks</button></div>' +
      '<form class="ov-box" id="ov-form"><label class="sr" for="ov-q">Message for Orvo</label><textarea id="ov-q" maxlength="4000"></textarea>' +
      '<div class="ov-bar"><span>Answers use your ProTask tasks only</span><button class="btn btn--dark" type="submit">' + PT.icon('arrow-right', 16) + '<span id="ov-send-t"></span></button></div></form>' +
      '<section class="ov-out" id="ov-out" aria-live="polite" hidden></section>' +
      '<ul class="ov-asks">' + ASKS.map(function (a) { return '<li><button type="button" data-ask="' + a.id + '">' + PT.icon(a.icon, 18) + '<b>' + a.name + '</b><small>' + a.text + '</small></button></li>'; }).join('') + '</ul>' +
      '<p class="ov-note">Preview: Orvo follows fixed rules. No AI model is connected and nothing is sent to an outside service.</p></div>';
    setMode(mode); pet('idle');

    var q = document.getElementById('ov-q');
    el.querySelector('.ov').addEventListener('click', function (e) {
      var tab = e.target.closest('.ov-tab'), ask = e.target.closest('[data-ask]');
      if (tab) setMode(tab.getAttribute('data-mode'));
      if (!ask) return;
      var id = ask.getAttribute('data-ask');
      if (id === 'notes') { setMode('notes'); q.focus(); } else { setMode('ask'); run(function () { return reply(id); }); }
    });
    el.querySelector('.ov').addEventListener('submit', function (e) {
      e.preventDefault();
      if (e.target.id === 'ov-review') { createTasks(e.target); return; }
      var v = q.value.trim();
      if (!v) { q.focus(); return; }
      if (mode === 'notes') { run(function () { return review(v); }); return; }
      var l = v.toLowerCase();
      var kind = /overdue|late|retard/.test(l) ? 'late' : /who|load|team|qui|charge/.test(l) ? 'load' : /summary|week|résumé|semaine/.test(l) ? 'summary' : '';
      run(function () { return kind ? reply(kind) : '<h2>I cannot answer that yet</h2><p>Try the weekly summary, overdue tasks or team workload.</p>'; });
    });
    q.addEventListener('keydown', function (e) { if (mode === 'ask' && e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); document.getElementById('ov-form').requestSubmit(); } });
  }

  /* Side panel of the Orvo page. */
  function panel() {
    var PT = window.PT;
    var row = function (ic, label, attr, on) {
      var tag = /^href/.test(attr) ? 'a' : 'button type="button"';
      return '<' + tag + ' class="pn-i' + (on ? ' is-active' : '') + '" ' + attr + '>' + PT.icon(ic, 18) + '<span class="pn-l">' + label + '</span></' + tag.split(' ')[0] + '>';
    };
    return '<div class="pn-head"><h2>Orvo</h2></div><div class="pn-scroll">' +
      row('ai', 'Ask Orvo', 'href="orvo.html"', true) +
      '<div class="pn-h"><span>Your work</span></div>' +
      row('tasks', 'My tasks', 'href="board.html?p=all&mine=1"') + row('reports', 'Reports', 'href="reports.html"') +
      row('link', 'Connections', 'href="connections.html"') + '</div>';
  }

  window.PTORVO = { render: render, panel: panel };
})();
