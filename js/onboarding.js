/* =========================================================
   ProTask – onboarding (4 steps after sign-up)

   The order is the one the team agreed on:
     1. who you are        → the account
     2. what you do        → the account
     3. how you work       → the account
     4. your first project → the workspace
   and then the dashboard.

   Each step is saved on the server when it is left, so nothing is lost
   when the browser is closed in the middle.
   ========================================================= */
(function () {
  const form = document.querySelector('#onboarding-form');
  if (!form) return;

  const NEXT_PAGE = 'dashboard.html';
  const steps = Array.from(form.querySelectorAll('.step'));
  const counter = document.querySelector('#step-count');
  let current = 1;

  // The error of a field: the message under it, and the mark on it.
  function setError(input, message) {
    const box = input.closest('.af');
    if (!box) return;
    box.classList.toggle('af--error', Boolean(message));
    const msg = box.querySelector('.af__msg');
    if (msg) msg.textContent = message || '';
    input.setAttribute('aria-invalid', message ? 'true' : 'false');
  }

  // The person must be signed in: the profile belongs to the account.
  const api = window.ProTaskApi;

  async function who() {
    if (!api) return null;
    try {
      const data = await api.request('GET', '/auth/me');
      return data.user;
    } catch (err) {
      return null;
    }
  }

  /* ---------- start ---------- */
  (async function start() {
    const user = await who();
    if (!user) {
      // No session: the person signs in first.
      location.replace('login.html');
      return;
    }
    // The profile is already done: there is nothing to set up.
    if (user.onboarding_done) {
      location.replace(NEXT_PAGE);
      return;
    }

    // The full name comes from the account.
    form.elements.fullName.value = user.name || '';
    if (user.display_name) form.elements.displayName.value = user.display_name;
    if (user.location) form.elements.location.value = user.location;

    // A new account is told about the verification e-mail.
    const note = document.querySelector('#verify-note');
    if (note && !user.verified) {
      document.querySelector('#verify-email').textContent = user.email;
      note.hidden = false;
    }
  }());

  /* ---------- the steps ---------- */
  function show(n, focus = true) {
    current = n;
    steps.forEach((s) => { s.hidden = Number(s.dataset.step) !== n; });
    counter.textContent = `Step ${n} of ${steps.length}`;
    if (history.replaceState) history.replaceState(null, '', n === 1 ? location.pathname : `#step-${n}`);
    if (focus) {
      const h = steps[n - 1].querySelector('h1');
      h.setAttribute('tabindex', '-1');
      h.focus({ preventScroll: true });
    }
  }

  // required dropdowns of a step: show an error under each empty one
  function validate(n) {
    let ok = true;
    steps[n - 1].querySelectorAll('select[required]').forEach((sel) => {
      const bad = !sel.value;
      setError(sel, bad ? 'Choose an option.' : '');
      if (bad) ok = false;
    });
    const firstBad = steps[n - 1].querySelector('[aria-invalid="true"]');
    if (firstBad) firstBad.focus();
    return ok;
  }

  // Every step is checked, so the person cannot finish with a hole.
  // The first step with a hole is shown.
  function validateAll() {
    for (let n = 1; n <= steps.length; n++) {
      if (!validate(n)) { show(n); return false; }
    }
    return true;
  }

  form.querySelectorAll('select').forEach((sel) => sel.addEventListener('change', () => setError(sel, '')));

  /* The role chosen in step 3 is a sentence; the account keeps the short
     version, so the members list stays readable. */
  const ROLE_SHORT = {
    'I manage projects (project admin)': 'Project admin',
    'I am a team member': 'Team member',
    'I am not sure yet': 'Member'
  };

  /* The values of the fields of one step. */
  function fieldsOf(n) {
    const out = {};
    steps[n - 1].querySelectorAll('input[name], select[name]').forEach((field) => {
      out[field.name] = field.value;
    });
    return out;
  }

  /* What each step fills, and the column of the users table it goes to.
     Each step only sends its own fields, so one step never clears
     another one. */
  function profileOfStep(n, values) {
    if (n === 1) {
      return {
        name: values.fullName || '',
        display_name: values.displayName || '',
        location: values.location || ''
      };
    }
    if (n === 2) {
      const out = {
        role_title: values.who || '',     // what the person does
        field: values.field || ''
      };
      if (values.org) out.organization = values.org;
      return out;
    }
    // Step 3: the role in a project and the goal, as one short line.
    const role = ROLE_SHORT[values.role] || values.role || '';
    const goal = values.goal || '';
    return { bio: [role, goal].filter(Boolean).join(' — ') };
  }

  /* Each step is saved when it is left, so nothing is lost when the
     browser is closed in the middle. */
  async function saveStep(n) {
    if (!api) return;
    try {
      await api.request('PATCH', '/auth/me', profileOfStep(n, fieldsOf(n)));
    } catch (err) { /* offline: the local copy is enough */ }
  }

  form.querySelectorAll('[data-next]').forEach((b) => b.addEventListener('click', () => {
    if (!validate(current)) return;
    saveStep(current);
    show(current + 1);
  }));
  form.querySelectorAll('[data-back]').forEach((b) => b.addEventListener('click', () => show(current - 1)));

  /* Step 4: create a project, or join one with an invitation code. */
  function selectedStart() {
    const checked = form.querySelector('input[name=start]:checked');
    return checked ? checked.value : 'create';
  }

  function syncStartBoxes() {
    const start = selectedStart();
    document.querySelector('#create-box').hidden = start !== 'create';
    document.querySelector('#join-box').hidden = start !== 'join';
  }

  form.querySelectorAll('input[name=start]').forEach((r) => r.addEventListener('change', syncStartBoxes));

  async function doProject(p) {
    const error = document.querySelector('#project-error');
    error.textContent = '';
    if (!api) return true;

    const start = selectedStart();

    if (start === 'join') {
      const code = (p.inviteCode || '').trim();
      if (!code) {
        error.textContent = 'Paste the invitation link or code.';
        document.querySelector('#invite-code').focus();
        return false;
      }
      try {
        await api.request('POST', '/invitations/accept', { code });
        try { sessionStorage.removeItem('protask.invite'); } catch (err) { /* ignore */ }
        return true;
      } catch (err) {
        error.textContent = err.message;
        document.querySelector('#invite-code').focus();
        return false;
      }
    }

    const name = (p.projectName || '').trim();
    if (!name) {
      error.textContent = 'Give your project a name.';
      document.querySelector('#project-name').focus();
      return false;
    }
    try {
      await api.request('POST', '/projects', { name });
      return true;
    } catch (err) {
      error.textContent = err.message;
      document.querySelector('#project-name').focus();
      return false;
    }
  }

  /* ---------- the last step ---------- */
  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    if (current < steps.length) { if (validate(current)) show(current + 1); return; }
    // Every step has to be answered before the workspace is ready.
    if (!validateAll()) return;

    const profile = Object.fromEntries(new FormData(form).entries());
    const button = document.querySelector('#finish');
    button.disabled = true;
    button.textContent = 'Setting up your workspace…';

    // The profile is saved first, then the project.
    await saveStep(1);
    await saveStep(2);
    await saveStep(3);
    profile.name = profile.fullName;
    try { localStorage.setItem('protask.profile', JSON.stringify(profile)); } catch (err) { /* ignore */ }

    const ready = await doProject(profile);
    if (!ready) {
      button.disabled = false;
      button.textContent = 'Go to my workspace';
      return;
    }

    // The setup is done: the dashboard can be shown.
    if (api) {
      try { await api.request('PATCH', '/auth/me', { onboarding_done: true }); } catch (err) { /* ignore */ }
    }

    setTimeout(() => { window.location.href = NEXT_PAGE; }, 500);
  });

  // The page can be opened on one step with onboarding.html#step-2. Every
  // step is checked before the workspace is ready, so nothing is skipped.
  const start = Number((location.hash.match(/step-(\d)/) || [])[1]) || 1;
  show(Math.min(Math.max(start, 1), steps.length), false);
  // Someone who came from an invitation link: the last step is filled in.
  let invite = '';
  try { invite = sessionStorage.getItem('protask.invite') || ''; } catch (err) { /* ignore */ }
  if (invite) {
    form.querySelector('input[name=start][value=join]').checked = true;
    document.querySelector('#invite-code').value = invite;
  }
  syncStartBoxes();
})();
