/* "Get started" checklist on Home, for real accounts. It reads what
   exists, so a step is ticked only when it really happened. */
(function () {
  var KEY = 'protask.getstarted.hidden';
  window.PTStart = function (done) {
    try { if (localStorage.getItem(KEY)) return ''; } catch (e) {}
    var steps = [
      ['project', 'Create a project', 'data-act="newproject"'],
      ['task', 'Add a task', 'data-act="newtask"'],
      ['invite', 'Invite a teammate', 'data-act="invite"'],
      ['message', 'Send a first message', 'data-act="goto" data-href="chat.html"']
    ];
    var count = steps.filter(function (s) { return done[s[0]]; }).length;
    if (count === steps.length) return '';
    return '<section class="card gs" aria-labelledby="gs-h"><div class="gs-top"><h2 id="gs-h">Get started</h2><span>' + count + ' of ' + steps.length + ' done</span><button type="button" class="gs-hide" data-gs-hide>Hide</button></div><ol>' +
      steps.map(function (s) {
        var ok = done[s[0]];
        return '<li class="' + (ok ? 'is-done' : '') + '"><span class="gs-mark" aria-hidden="true">' + (ok ? '✓' : '') + '</span><span class="gs-label">' + s[1] + '</span>' +
          (ok ? '<span class="gs-state">Done</span>' : '<button type="button" class="btn btn--line btn--sm" ' + s[2] + '>Start<span class="sr">: ' + s[1] + '</span></button>') + '</li>';
      }).join('') + '</ol></section>';
  };
  document.addEventListener('click', function (e) {
    var b = e.target.closest('[data-gs-hide]');
    if (!b) return;
    try { localStorage.setItem(KEY, '1'); } catch (x) {}
    b.closest('.gs').remove();
  });
}());
