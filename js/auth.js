/* =========================================================
   ProTask – auth pages (login, register, forgot / reset password)
   One file, one block per page. A block only runs when its form exists on the page.

   The forms talk to the API:
     login     → POST /api/auth/login      → dashboard, or onboarding
     register  → POST /api/auth/register   → onboarding
     forgot    → POST /api/auth/forgot
     reset     → POST /api/auth/reset
   ========================================================= */

/* ---------- helpers ---------- */
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const COMMON_PASSWORDS = ['password1234', '123456789012', 'azertyuiop12', 'qwertyuiop12', 'protask12345'];

function setError(input, message) {
  const box = input.closest('.af');
  box.classList.toggle('af--error', Boolean(message));
  const msg = box.querySelector('.af__msg');
  if (msg) msg.textContent = message || '';
  input.setAttribute('aria-invalid', message ? 'true' : 'false');
}

// "blur-first": show the error when the user leaves the field, clear it as soon as they fix it
function watch(input, check) {
  input.addEventListener('blur', () => setError(input, check()));
  input.addEventListener('input', () => { if (input.closest('.af--error')) setError(input, check()); });
}

const checkEmail = (input) => () =>
  !input.value.trim() ? 'Enter your email address.'
  : !EMAIL_RE.test(input.value.trim()) ? 'Enter a valid email, like name@school.tn.' : '';

const checkPassword = (input) => () => {
  const v = input.value;
  if (!v) return 'Enter your password.';
  if (v.length < 12) return 'Use at least 12 characters.';
  if (COMMON_PASSWORDS.includes(v.toLowerCase())) return 'This password is too common. Choose another one.';
  return '';
};

function busy(button, isBusy, label) {
  button.disabled = isBusy;
  if (label) button.textContent = isBusy ? 'Please wait…' : label;
}

/* When the server says no, the page still has to say something useful.
   The answer is normally JSON with a message, but a proxy or a gateway
   can answer with a page of HTML, and then the status is all there is. */
function messageFor(status) {
  if (status === 409) return 'An account already uses this e-mail address.';
  if (status === 401) return 'E-mail or password is incorrect.';
  if (status === 403) return 'The server refused this request (403).';
  if (status === 429) return 'Too many attempts. Wait a minute and try again.';
  if (status === 404) return 'The server did not find that (404).';
  if (status >= 500) return `The server had a problem (${status}). Try again in a moment.`;
  if (status === 0) return 'The server did not answer. Check your connection and try again.';
  return `Something went wrong (${status}). Try again.`;
}

/* The API answers with JSON. Every error comes back the same way, so
   the page only has to read the message. */
async function api(method, path, body) {
  let res;
  try {
    res = await fetch(path, {
      method,
      credentials: 'same-origin',
      headers: body ? { 'Content-Type': 'application/json' } : {},
      body: body ? JSON.stringify(body) : undefined
    });
  } catch (e) {
    // The request never reached the server.
    const err = new Error('The server did not answer. Check your connection and try again.');
    err.status = 0;
    throw err;
  }

  // The body is read as text first: a gateway that answers with HTML
  // must not hide the status behind a parsing error.
  const text = await res.text();
  let data = {};
  try { data = text ? JSON.parse(text) : {}; } catch (e) { data = {}; }

  if (!res.ok) {
    const err = new Error(data.message || messageFor(res.status));
    err.code = data.error;
    err.status = res.status;
    // The console keeps the details, so a problem can be followed.
    console.warn('[protask]', method, path, '→', res.status, err.code || '(no code)');
    throw err;
  }
  return data;
}

// Sign-in is for existing accounts: after authentication, go straight to the dashboard.

// show / hide password buttons
document.querySelectorAll('.af__show').forEach((btn) => {
  btn.addEventListener('click', () => {
    const input = btn.parentElement.querySelector('input');
    const show = input.type === 'password';
    input.type = show ? 'text' : 'password';
    btn.textContent = show ? 'Hide' : 'Show';
    btn.setAttribute('aria-pressed', show);
  });
});

// language switch: only changes the highlighted button for now (texts are written in English)
document.querySelectorAll('.auth__lang button').forEach((btn) => {
  btn.addEventListener('click', () => {
    document.querySelectorAll('.auth__lang button').forEach((b) => b.setAttribute('aria-pressed', b === btn));
  });
});

// move between the two screens of a page (form -> "check your inbox")
function showState(name) {
  document.querySelectorAll('.state').forEach((s) => { s.hidden = s.dataset.state !== name; });
  const heading = document.querySelector(`.state[data-state="${name}"] h1`);
  if (heading) { heading.setAttribute('tabindex', '-1'); heading.focus(); }
}

/* ---------- 1. Login ---------- */
const loginForm = document.querySelector('#login-form');
if (loginForm) {
  const email = loginForm.elements.email;
  const password = loginForm.elements.password;
  const alertBox = document.querySelector('#login-alert');
  watch(email, checkEmail(email));
  loginForm.addEventListener('submit', async (e) => {
    e.preventDefault();
    alertBox.classList.remove('is-visible');
    const eMsg = checkEmail(email)();
    const pMsg = password.value ? '' : 'Enter your password.';
    setError(email, eMsg); setError(password, pMsg);
    if (eMsg || pMsg) return;

    const button = loginForm.querySelector('button[type=submit]');
    busy(button, true, 'Log in');
    try {
      const data = await api('POST', '/api/auth/login', {
        email: email.value.trim(),
        password: password.value
      });
      // The session cookie is set by the server, so the pages find the
      // person straight away.
      let invite = '';
      try { invite = sessionStorage.getItem('protask.invite') || ''; } catch (err) { /* ignore */ }
      const home = invite ? 'invite.html?token=' + encodeURIComponent(invite) : 'dashboard.html';
      window.location.href = (data && data.user && data.user.onboarding_done === false) ? 'onboarding.html' : home;
    } catch (err) {
      busy(button, false, 'Log in');
      alertBox.classList.add('is-visible');
      setError(email, '');
      setError(password, '');
      password.focus();
    }
  });
}

/* ---------- 2. Register ---------- */
const registerForm = document.querySelector('#register-form');
if (registerForm) {
  const { name, email, password, terms } = registerForm.elements;
  const rules = document.querySelector('#pw-rules');

  function updateRules() {
    const v = password.value;
    rules.querySelector('[data-rule=length]').classList.toggle('is-ok', v.length >= 12);
    rules.querySelector('[data-rule=common]').classList.toggle('is-ok', v.length >= 12 && !COMMON_PASSWORDS.includes(v.toLowerCase()));
  }
  password.addEventListener('input', updateRules);

  const checkName = () => (name.value.trim().length < 2 ? 'Enter your full name.' : '');
  const checkTerms = () => (terms.checked ? '' : 'Accept the terms and the privacy policy to continue.');
  watch(name, checkName); watch(email, checkEmail(email)); watch(password, checkPassword(password));
  terms.addEventListener('change', () => setError(terms, checkTerms()));

  registerForm.addEventListener('submit', async (e) => {
    e.preventDefault();
    const msgs = [[name, checkName()], [email, checkEmail(email)()], [password, checkPassword(password)()], [terms, checkTerms()]];
    msgs.forEach(([input, msg]) => setError(input, msg));
    const firstBad = msgs.find(([, msg]) => msg);
    if (firstBad) { firstBad[0].focus(); return; }

    const button = registerForm.querySelector('button[type=submit]');
    busy(button, true, 'Create account');
    try {
      await api('POST', '/api/auth/register', {
        name: name.value.trim(),
        email: email.value.trim(),
        password: password.value,
        acceptedTerms: true
      });
      // The account is created and signed in. The next thing is the
      // profile: the onboarding, then the dashboard.
      try { sessionStorage.setItem('protask.name', name.value.trim()); } catch (err) { /* ignore */ }
      window.location.href = 'onboarding.html';
    } catch (err) {
      busy(button, false, 'Create account');
      if (err.code === 'email_taken' || err.status === 409) {
        // The account exists: the screen offers to log in, and the
        // verification link can be sent again.
        document.querySelector('#verify-email').textContent = email.value.trim();
        document.querySelector('#verify-title').textContent = 'This address is already used';
        document.querySelector('#verify-extra').textContent =
          'An account already exists with this address. Log in to continue, or send the verification link again.';
        showState('verify');
        const loginLink = document.querySelector('#have-account');
        if (loginLink) loginLink.hidden = false;
        // The person is not signed in yet, so the onboarding would send
        // them back to the login page.
        const toOnboarding = document.querySelector('#to-onboarding');
        if (toOnboarding) toOnboarding.hidden = true;
      } else {
        setError(email, err.message);
      }
    }
  });

  // resend with a 60 s cooldown (the server must also limit the number of resends)
  const resend = document.querySelector('#resend');
  if (resend) resend.addEventListener('click', async () => {
    resend.disabled = true;
    try { await api('POST', '/api/auth/resend-verification'); } catch (err) { /* ignore */ }
    let left = 60;
    const timer = setInterval(() => {
      resend.textContent = `Resend in ${left}s`;
      if (--left < 0) { clearInterval(timer); resend.disabled = false; resend.textContent = 'Resend email'; }
    }, 1000);
  });
  const different = document.querySelector('#different-email');
  if (different) different.addEventListener('click', () => { showState('form'); email.focus(); });
}

/* ---------- 3. Forgot password ---------- */
const forgotForm = document.querySelector('#forgot-form');
if (forgotForm) {
  const email = forgotForm.elements.email;
  watch(email, checkEmail(email));
  forgotForm.addEventListener('submit', async (e) => {
    e.preventDefault();
    const msg = checkEmail(email)();
    setError(email, msg);
    if (msg) { email.focus(); return; }
    const button = forgotForm.querySelector('button[type=submit]');
    busy(button, true, 'Send reset link');
    try {
      await api('POST', '/api/auth/forgot', { email: email.value.trim() });
    } catch (err) { /* the same answer whether the account exists or not */ }
    document.querySelector('#sent-email').textContent = email.value.trim();
    showState('sent');                   // same neutral message whether the account exists or not
    busy(button, false, 'Send reset link');
  });
  const again = document.querySelector('#resend-link');
  if (again) again.addEventListener('click', async (e) => {
    e.preventDefault();
    try { await api('POST', '/api/auth/forgot', { email: forgotForm.elements.email.value.trim() }); } catch (err) { /* ignore */ }
    again.textContent = 'link sent again';
  });
}

/* ---------- 4. Reset password ---------- */
const resetForm = document.querySelector('#reset-form');
if (resetForm) {
  const { password, confirm } = resetForm.elements;
  const rules = document.querySelector('#pw-rules');
  const matchRule = rules.querySelector('[data-rule=match]');

  function updateRules() {
    const v = password.value;
    rules.querySelector('[data-rule=length]').classList.toggle('is-ok', v.length >= 12);
    rules.querySelector('[data-rule=common]').classList.toggle('is-ok', v.length >= 12 && !COMMON_PASSWORDS.includes(v.toLowerCase()));
    matchRule.classList.toggle('is-ok', v.length > 0 && v === confirm.value);
  }
  password.addEventListener('input', updateRules);
  confirm.addEventListener('input', updateRules);

  const checkConfirm = () => (confirm.value !== password.value ? 'The two passwords do not match.' : '');
  watch(password, checkPassword(password)); watch(confirm, checkConfirm);

  resetForm.addEventListener('submit', async (e) => {
    e.preventDefault();
    const pMsg = checkPassword(password)();
    const cMsg = checkConfirm();
    setError(password, pMsg); setError(confirm, cMsg);
    if (pMsg || cMsg) return;
    const button = resetForm.querySelector('button[type=submit]');
    busy(button, true, 'Save new password');
    try {
      await api('POST', '/api/auth/reset', {
        token: new URLSearchParams(location.search).get('token') || '',
        password: password.value
      });
      showState('done');
    } catch (err) {
      setError(password, err.message);
    }
    busy(button, false, 'Save new password');
  });
}
