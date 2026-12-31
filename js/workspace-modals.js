/* Teams, invitations and channels of a real account. They are saved on
   the server, unlike the sample ones of the demo account. */
(function () {
  function shell(id, title, lead, body) {
    var PT = window.PT, m = PT.modalShell(id, title, lead, '<form novalidate>' + body + '</form>');
    PT.openOverlay(m, 'input, select');
    return m;
  }
  function foot(label) {
    return '<p class="wm-err" role="alert"></p><div class="foot"><button type="button" class="btn btn--line" data-act="close">Cancel</button><button type="submit" class="btn btn--dark">' + label + '</button></div>';
  }
  function onSubmit(m, work) {
    m.querySelector('form').addEventListener('submit', function (e) {
      e.preventDefault();
      var send = m.querySelector('[type=submit]'), err = m.querySelector('.wm-err');
      err.textContent = '';
      var job = work(function (msg) { err.textContent = msg; });
      if (!job) return;
      send.disabled = true;
      job.catch(function (x) { send.disabled = false; err.textContent = x.message || 'That did not work. Try again.'; });
    });
  }
  function projectField() {
    return '<div class="fld"><label for="wm-project">Project</label><select id="wm-project">' +
      window.PT.DATA.projects.map(function (p) { return '<option value="' + p.id + '">' + window.PT.esc(p.name) + '</option>'; }).join('') + '</select></div>';
  }

  function invite() {
    var PT = window.PT, api = window.ProTaskApi;
    var m = shell('m-invite', 'Invite people', 'They join the project with a link that works once, for seven days.',
      '<div class="fld"><label for="wm-mail">Email address</label><input id="wm-mail" type="email" placeholder="name@company.com" autocomplete="off"></div>' +
      projectField() +
      '<div class="fld"><label for="wm-role">Role</label><select id="wm-role"><option value="member">Member</option><option value="admin">Admin</option></select></div>' +
      foot('Send invitation'));
    onSubmit(m, function (fail) {
      var mail = m.querySelector('#wm-mail').value.trim();
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(mail)) { fail('Enter an email like name@company.com.'); return null; }
      return api.request('POST', '/projects/' + api.projectServerId(m.querySelector('#wm-project').value) + '/invites',
        { email: mail, role: m.querySelector('#wm-role').value }).then(function (res) {
        var link = location.origin + '/invite.html?token=' + encodeURIComponent(res.token);
        m.querySelector('form').innerHTML = '<div class="fld"><label for="wm-link">Invitation link for ' + PT.esc(mail) + '</label><input id="wm-link" readonly value="' + PT.esc(link) + '"></div>' +
          '<div class="foot"><button type="button" class="btn btn--line" id="wm-copy">Copy link</button><button type="button" class="btn btn--dark" id="wm-done">Done</button></div>';
        m.querySelector('#wm-copy').addEventListener('click', function () {
          m.querySelector('#wm-link').select();
          if (navigator.clipboard) navigator.clipboard.writeText(link).then(function () { PT.toast('Link copied.'); });
        });
        m.querySelector('#wm-done').addEventListener('click', function () { location.reload(); });
      });
    });
  }

  function team() {
    var PT = window.PT, api = window.ProTaskApi;
    var people = PT.DATA.members.filter(function (x) { return x.id !== PT.DATA.me; });
    var m = shell('m-team', 'New team', 'A team groups people of your workspace. You are in it.',
      '<div class="fld"><label for="wm-team">Team name</label><input id="wm-team" maxlength="80" placeholder="e.g. Design"></div>' +
      '<fieldset class="wm-people"><legend>Members</legend>' + (people.length ? people.map(function (x) {
        return '<label><input type="checkbox" value="' + x.id + '"> ' + PT.esc(x.name) + '</label>';
      }).join('') : '<p>Nobody else yet. Invite people to a project first.</p>') + '</fieldset>' + foot('Create team'));
    onSubmit(m, function (fail) {
      var name = m.querySelector('#wm-team').value.trim();
      if (!name) { fail('Give the team a name.'); return null; }
      var ids = Array.prototype.map.call(m.querySelectorAll('input[type=checkbox]:checked'), function (c) { return api.memberServerId(c.value); });
      return api.request('POST', '/teams', { name: name, members: ids }).then(function () { location.reload(); });
    });
  }

  function channel() {
    var api = window.ProTaskApi;
    if (!window.PT.DATA.projects.length) return;
    var m = shell('m-chan', 'Create a channel', 'Everyone in the project can read and write in it.',
      '<div class="fld"><label for="wm-name">Channel name</label><input id="wm-name" maxlength="40" placeholder="e.g. design-review" autocomplete="off"></div>' +
      '<div class="fld"><label for="wm-desc">Description (optional)</label><input id="wm-desc" maxlength="120"></div>' + projectField() + foot('Create channel'));
    onSubmit(m, function (fail) {
      var name = m.querySelector('#wm-name').value.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '');
      if (!name) { fail('Give the channel a name, for example design-review.'); return null; }
      // The pages identify a channel by its name, so it must not repeat.
      if (window.PT.DATA.channels.some(function (c) { return c.name === name; })) { fail('A channel named #' + name + ' already exists.'); return null; }
      return api.request('POST', '/projects/' + api.projectServerId(m.querySelector('#wm-project').value) + '/channels',
        { name: name, description: m.querySelector('#wm-desc').value.trim() }).then(function () { location.href = 'channel.html?c=' + encodeURIComponent(name); });
    });
  }

  window.PTWM = { invite: invite, team: team, channel: channel };
}());
