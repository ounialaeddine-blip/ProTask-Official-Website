/* =========================================================
   ProTask – the invitation page (invite.html)

   The link that the owner sends points to this page with the code of
   the invitation. The page shows what is waiting, and the person joins
   the project with one click.
   ========================================================= */
(function () {
  const inviteState = document.querySelector('#invite-state');
  const signinState = document.querySelector('#signin-state');
  const brokenState = document.querySelector('#broken-state');
  if (!inviteState || !signinState || !brokenState) return;

  const api = window.ProTaskApi;
  const token = new URLSearchParams(location.search).get('token') || '';
  const errorBox = document.querySelector('#invite-error');

  function show(which) {
    inviteState.hidden = which !== 'invite';
    signinState.hidden = which !== 'signin';
    brokenState.hidden = which !== 'broken';
  }

  function broken(message) {
    if (message) document.querySelector('#broken-text').textContent = message;
    show('broken');
  }

  // Kept for this tab, so it survives creating an account or logging in.
  if (token) { try { sessionStorage.setItem('protask.invite', token); } catch (err) { /* ignore */ } }

  /* ---------- the invitation itself ---------- */
  async function lookAtInvitation() {
    if (!token) { broken('The link is missing its code. Ask the project owner for a new one.'); return; }

    // Are we signed in?
    let user = null;
    try {
      const me = await api.request('GET', '/auth/me');
      user = me.user;
    } catch (err) {
      user = null;
    }

    if (!user) { show('signin'); return; }

    // The invitation is shown first, and only accepted when the person
    // says yes.
    try {
      const res = await api.request('GET', '/invitations/preview?token=' + encodeURIComponent(token));
      document.querySelector('#invite-project').textContent = res.project.name;
      document.querySelector('#invite-role').textContent = res.project.role;
      errorBox.textContent = '';
      show('invite');
    } catch (err) {
      // A link that cannot be used must not come back later.
      try { sessionStorage.removeItem('protask.invite'); } catch (e) { /* ignore */ }
      broken(err.message);
    }
  }

  /* ---------- accepting ---------- */
  const accept = document.querySelector('#accept');
  accept.addEventListener('click', async () => {
    errorBox.textContent = '';
    accept.disabled = true;
    accept.textContent = 'Joining…';
    try {
      const res = await api.request('POST', '/invitations/accept', { code: token });
      try { sessionStorage.removeItem('protask.invite'); } catch (err) { /* ignore */ }
      accept.textContent = 'Joined';

      // The bridge is booted so the new project gets its short id, and
      // the person lands on the project itself.
      let page = 'dashboard.html';
      try {
        await api.boot();
        const short = api.projectClientId(res.project.id);
        if (short) page = 'project.html?p=' + short;
      } catch (err) { /* the dashboard is a fine place to land */ }

      setTimeout(() => { window.location.href = page; }, 500);
    } catch (err) {
      errorBox.textContent = err.message;
      accept.disabled = false;
      accept.textContent = 'Join the project';
    }
  });

  /* ---------- signing in ---------- */
  const signin = document.querySelector('#signin');
  const email = document.querySelector('#email');
  const password = document.querySelector('#password');
  const alertBox = document.querySelector('#login-alert');

  signin.addEventListener('click', async (e) => {
    e.preventDefault();
    alertBox.classList.remove('is-visible');
    signin.disabled = true;
    signin.textContent = 'Please wait…';
    try {
      await api.request('POST', '/auth/login', {
        email: email.value.trim(),
        password: password.value
      });
      // Signed in: the invitation is shown again.
      lookAtInvitation();
    } catch (err) {
      alertBox.classList.add('is-visible');
    }
    signin.disabled = false;
    signin.textContent = 'Log in and join';
    password.focus();
  });

  lookAtInvitation();
})();
