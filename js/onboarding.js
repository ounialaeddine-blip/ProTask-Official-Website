/* =========================================================
   ProTask – onboarding (3 steps shown once after sign-up)
   Needs js/auth.js first (it provides setError and the language buttons).
   The profile is saved in the browser, and sent to the server when the
   API is available.
   ========================================================= */
(function () {
  const form = document.querySelector('#onboarding-form');
  if (!form) return;

  // The dashboard is the first page of the app.
  const NEXT_PAGE = 'dashboard.html';
  const steps = Array.from(form.querySelectorAll('.step'));
  const counter = document.querySelector('#step-count');
  let current = 1;

  // full name comes from the account (saved by the register page)
  try {
    const saved = sessionStorage.getItem('protask.name');
    if (saved) form.elements.fullName.value = saved;
  } catch (e) { /* storage blocked: the field simply stays empty */ }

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

  form.querySelectorAll('select').forEach((sel) => sel.addEventListener('change', () => setError(sel, '')));
  form.querySelectorAll('[data-next]').forEach((b) => b.addEventListener('click', () => { if (validate(current)) show(current + 1); }));
  form.querySelectorAll('[data-back]').forEach((b) => b.addEventListener('click', () => show(current - 1)));

  // The form names, translated to the columns of the users table.
  function toApiProfile(p) {
    const out = {
      name: p.fullName || '',
      display_name: p.displayName || '',
      role_title: p.role || '',
      field: p.field || '',
      location: p.location || '',
      onboarding_done: true
    };
    if (p.organization) out.organization = p.organization;
    return out;
  }

  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    if (current < steps.length) { if (validate(current)) show(current + 1); return; }
    if (!validate(current)) return;

    const profile = Object.fromEntries(new FormData(form).entries());
    const button = document.querySelector('#finish');
    button.disabled = true;
    button.textContent = 'Setting up your workspace…';
    try { localStorage.setItem('protask.profile', JSON.stringify(profile)); } catch (err) { /* ignore */ }

    // Send the profile to the server when the API is there. The browser
    // copy stays, so the prototype keeps working without a server.
    try {
      const api = window.ProTaskApi;
      if (api && api.request) {
        await api.request('PATCH', '/auth/me', toApiProfile(profile));
      }
    } catch (err) { /* offline: the local copy is enough */ }

    setTimeout(() => { window.location.href = NEXT_PAGE; }, 700);
  });

  // open directly on a step with onboarding.html#step-2 (only steps already reachable)
  const start = Number((location.hash.match(/step-(\d)/) || [])[1]) || 1;
  show(Math.min(start, steps.length), false);
})();
