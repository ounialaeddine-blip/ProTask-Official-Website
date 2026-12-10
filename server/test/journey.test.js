/* =====================================================================
   The journey of a new account

   This test walks the whole way a person takes, in a small fake
   browser that talks to the real API:

     register.html  → onboarding.html → dashboard.html
     login.html     → dashboard.html, or onboarding.html
     invite.html    → the project, then the person joins it

   The pages are real: the scripts are read from the repository and run
   exactly as a browser would run them.
   ===================================================================== */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { JSDOM } from 'jsdom';

import { startTestServer } from './helpers.js';

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.join(here, '..', '..');

/* ------------------------------------------------------------------
   A browser with a cookie jar and a place to record the navigation.
   ------------------------------------------------------------------ */
function makeBrowser(base) {
  const jar = new Map();

  function cookieHeader() {
    return Array.from(jar.entries()).map(([k, v]) => `${k}=${v}`).join('; ');
  }

  async function fetch(url, opts = {}) {
    const full = String(url).startsWith('http') ? String(url) : new URL(String(url), base).toString();
    const headers = { ...(opts.headers || {}) };
    const cookies = cookieHeader();
    if (cookies) headers.Cookie = cookies;
    const res = await globalThis.fetch(full, { ...opts, headers });
    for (const line of (res.headers.getSetCookie ? res.headers.getSetCookie() : [])) {
      const [pair] = line.split(';');
      const at = pair.indexOf('=');
      jar.set(pair.slice(0, at).trim(), pair.slice(at + 1).trim());
    }
    return res;
  }

  return { jar, fetch, cookieHeader };
}

/* Open a page and run its scripts in a scope we can watch. */
async function openPage(page, server, browser) {
  // The page may carry a query string or a hash, like "invite.html?token=…".
  const file = page.split('?')[0].split('#')[0];
  const query = page.includes('?') ? `?${page.split('?')[1].split('#')[0]}` : '';
  const hash = page.includes('#') ? `#${page.split('#')[1]}` : '';
  const html = fs.readFileSync(path.join(root, file), 'utf8');

  const dom = new JSDOM(html.replace(/<script src="[^"]+"><\/script>\s*/g, ''), {
    url: `${server.url}/${file}${query}${hash}`,
    runScripts: 'dangerously',
    pretendToBeVisual: true
  });
  const { window } = dom;
  const nav = [];

  // The page cannot really navigate here, so the destination is kept.
  const location = {
    pathname: `/${file}`,
    search: query,
    hash,
    origin: server.url,
    _href: `${server.url}/${file}${query}${hash}`,
    get href() { return this._href; },
    set href(v) { nav.push(String(v)); },
    replace(v) { nav.push(String(v)); },
    assign(v) { nav.push(String(v)); },
    reload() {}
  };

  const fakeWindow = {
    document: window.document,
    location,
    localStorage: window.localStorage,
    Storage: window.Storage,
    history: window.history,
    addEventListener: () => {},
    removeEventListener: () => {},
    PROTASK_API_BASE: `${server.url}/api`
  };
  fakeWindow.window = fakeWindow;

  // The scripts are classic scripts, so in a browser they all share one
  // global scope. They are read together and run together here, for the
  // same reason: one file may use what another one defines.
  const sources = [...html.matchAll(/<script src="([^"]+)"><\/script>/g)]
    .map((m) => m[1].split('?')[0])       // the scripts may carry a version
    .filter((src) => fs.existsSync(path.join(root, src)))
    .map((src) => fs.readFileSync(path.join(root, src), 'utf8'));

  if (sources.length) {
    const fn = new Function(
      'window', 'self', 'document', 'location', 'localStorage', 'Storage',
      'fetch', 'setTimeout', 'clearTimeout', 'FormData', 'history', 'navigator',
      `${sources.join('\n;\n')}\n;return null;`
    );
    fn(
      fakeWindow, fakeWindow, window.document, location, window.localStorage, window.Storage,
      browser.fetch, window.setTimeout.bind(window), window.clearTimeout.bind(window),
      window.FormData, window.history, window.navigator
    );
  }

  await new Promise((r) => setTimeout(r, 600));
  return { document: window.document, nav, window };
}

const PASSWORD = 'a-very-long-password';

/* ------------------------------------------------------------------
   The journey
   ------------------------------------------------------------------ */
test('a new account registers, sets up the profile and reaches the dashboard', async (t) => {
  const server = await startTestServer(t);
  const browser = makeBrowser(server.url);
  const email = `journey-${Date.now()}@example.com`;

  // 1. The registration page.
  const register = await openPage('register.html', server, browser);
  const form = register.document.querySelector('#register-form');
  form.elements.name.value = 'Amira Trabelsi';
  form.elements.email.value = email;
  form.elements.password.value = PASSWORD;
  form.elements.terms.checked = true;
  form.dispatchEvent(new register.window.Event('submit', { bubbles: true, cancelable: true }));
  await new Promise((r) => setTimeout(r, 1200));

  assert.deepEqual(register.nav, ['onboarding.html'], 'the registration goes to the onboarding');

  // The account exists and is signed in, without a second login.
  const me = await browser.fetch(`${server.url}/api/auth/me`);
  assert.equal(me.status, 200);
  assert.equal((await me.json()).user.email, email);

  // 2. The onboarding, step by step.
  const onboarding = await openPage('onboarding.html', server, browser);
  const doc = onboarding.document;
  assert.equal(doc.querySelectorAll('.step').length, 4, 'the onboarding has four steps');
  assert.equal(doc.querySelector('#step-count').textContent, 'Step 1 of 4');

  // The name comes from the account.
  assert.equal(doc.querySelector('#full-name').value, 'Amira Trabelsi');

  // An empty dropdown keeps the person on the step.
  doc.querySelector('[data-step="1"] [data-next]').click();
  assert.equal(doc.querySelector('#step-count').textContent, 'Step 2 of 4');
  doc.querySelector('[data-step="2"] [data-next]').click();
  assert.equal(doc.querySelector('#step-count').textContent, 'Step 2 of 4', 'an empty dropdown stops the step');
  assert.equal(doc.querySelector('#who').getAttribute('aria-invalid'), 'true', 'the empty dropdown is marked');

  // The rest of the steps.
  doc.querySelector('#who').value = 'Student';
  doc.querySelector('#field').value = 'Computer science';
  doc.querySelector('#org').value = 'ENISo';
  doc.querySelector('[data-step="2"] [data-next]').click();
  assert.equal(doc.querySelector('#step-count').textContent, 'Step 3 of 4');

  doc.querySelector('#role').value = 'I manage projects (project admin)';
  doc.querySelector('#goal').value = 'A student club';
  doc.querySelector('[data-step="3"] [data-next]').click();
  assert.equal(doc.querySelector('#step-count').textContent, 'Step 4 of 4');

  // The project: create one, or join one.
  assert.equal(doc.querySelector('#join-box').hidden, true);
  doc.querySelector('input[name=start][value=join]').click();
  assert.equal(doc.querySelector('#join-box').hidden, false, 'the invitation field appears');
  doc.querySelector('input[name=start][value=create]').click();
  assert.equal(doc.querySelector('#join-box').hidden, true);

  // Going back to the first step does not clear the other steps.
  doc.querySelector('[data-step="4"] [data-back]').click();
  assert.equal(doc.querySelector('#step-count').textContent, 'Step 3 of 4');
  doc.querySelector('[data-step="3"] [data-back]').click();
  assert.equal(doc.querySelector('#step-count').textContent, 'Step 2 of 4');
  doc.querySelector('[data-step="2"] [data-back]').click();
  assert.equal(doc.querySelector('#step-count').textContent, 'Step 1 of 4');
  doc.querySelector('#display-name').value = 'Amira T.';
  doc.querySelector('[data-step="1"] [data-next]').click();
  assert.equal(doc.querySelector('#step-count').textContent, 'Step 2 of 4');

  // And on to the end again.
  doc.querySelector('[data-step="2"] [data-next]').click();
  assert.equal(doc.querySelector('#step-count').textContent, 'Step 3 of 4');
  doc.querySelector('[data-step="3"] [data-next]').click();
  assert.equal(doc.querySelector('#step-count').textContent, 'Step 4 of 4');

  doc.querySelector('#project-name').value = 'Mobile app';
  doc.querySelector('#onboarding-form').dispatchEvent(
    new onboarding.window.Event('submit', { bubbles: true, cancelable: true })
  );
  await new Promise((r) => setTimeout(r, 1500));

  // The profile and the project are in the database.
  const account = await (await browser.fetch(`${server.url}/api/auth/me`)).json();
  assert.equal(account.user.onboarding_done, true, 'the account is ready for the dashboard');
  assert.equal(account.user.role_title, 'Student', 'what the person does is kept');
  assert.equal(account.user.field, 'Computer science');
  assert.equal(account.user.organization, 'ENISo');
  assert.equal(account.user.location, '', 'the location was not filled in');
  assert.equal(account.user.bio, 'Project admin — A student club', 'the role and the goal are kept');

  const projects = await (await browser.fetch(`${server.url}/api/projects`)).json();
  assert.ok(projects.projects.some((p) => p.name === 'Mobile app'), 'the project was created');

  // 3. The dashboard opens for that person.
  const dashboard = await openPage('dashboard.html', server, browser);
  assert.ok(!dashboard.nav.some((n) => n.includes('onboarding.html')), 'the dashboard does not send the person back');
});

test('the onboarding does not let a person finish with a hole', async (t) => {
  const server = await startTestServer(t);
  const browser = makeBrowser(server.url);
  const email = `hole-${Date.now()}@example.com`;

  await browser.fetch(`${server.url}/api/auth/register`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ name: 'Hole', email, password: PASSWORD, acceptedTerms: true })
  });

  // The page opens on the last step.
  const page = await openPage('onboarding.html#step-4', server, browser);
  const doc = page.document;
  assert.equal(doc.querySelector('#step-count').textContent, 'Step 4 of 4');

  // The last step is sent without the other steps being answered.
  doc.querySelector('#project-name').value = 'Half done';
  doc.querySelector('#onboarding-form').dispatchEvent(
    new page.window.Event('submit', { bubbles: true, cancelable: true })
  );
  await new Promise((r) => setTimeout(r, 1200));

  assert.equal(doc.querySelector('#step-count').textContent, 'Step 2 of 4', 'the first step with a hole is shown');
  assert.equal(doc.querySelector('#who').getAttribute('aria-invalid'), 'true', 'the hole is marked');

  // Nothing was created.
  const projects = await (await browser.fetch(`${server.url}/api/projects`)).json();
  assert.ok(!projects.projects.some((p) => p.name === 'Half done'), 'the project was not created');

  const account = await (await browser.fetch(`${server.url}/api/auth/me`)).json();
  assert.equal(account.user.onboarding_done, false, 'the account is not ready');
});

test('the registration page says something useful when the server says no', async (t) => {
  const server = await startTestServer(t);
  const browser = makeBrowser(server.url);
  const email = `busy-${Date.now()}@example.com`;

  await browser.fetch(`${server.url}/api/auth/register`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ name: 'First', email, password: PASSWORD, acceptedTerms: true })
  });

  // The page, with a fetch that answers the way a gateway would: a page
  // of HTML instead of the JSON of the API.
  const page = await openPage('register.html', server, {
    fetch: async () => new Response('<html><body>Gateway</body></html>', {
      status: 502, headers: { 'Content-Type': 'text/html' }
    })
  });
  const form = page.document.querySelector('#register-form');
  form.elements.name.value = 'Second';
  form.elements.email.value = email;
  form.elements.password.value = PASSWORD;
  form.elements.terms.checked = true;
  form.dispatchEvent(new page.window.Event('submit', { bubbles: true, cancelable: true }));
  await new Promise((r) => setTimeout(r, 1000));

  const message = page.document.querySelector('#email').closest('.af').querySelector('.af__msg').textContent;
  assert.ok(message && message !== 'Something went wrong. Try again.',
    `the page says what happened, got: ${message}`);
  assert.ok(message.includes('502'), 'the message names the status, got: ' + message);
});

test('the registration page says something useful when the server is not there', async (t) => {
  const server = await startTestServer(t);
  const page = await openPage('register.html', server, {
    fetch: async () => { throw new TypeError('Failed to fetch'); }
  });
  const form = page.document.querySelector('#register-form');
  form.elements.name.value = 'Nobody';
  form.elements.email.value = `nobody-${Date.now()}@example.com`;
  form.elements.password.value = PASSWORD;
  form.elements.terms.checked = true;
  form.dispatchEvent(new page.window.Event('submit', { bubbles: true, cancelable: true }));
  await new Promise((r) => setTimeout(r, 1000));

  const message = page.document.querySelector('#email').closest('.af').querySelector('.af__msg').textContent;
  assert.ok(message.includes('did not answer'), 'the page says the server did not answer, got: ' + message);
});

test('the login sends a person to the right page', async (t) => {
  const server = await startTestServer(t);
  const browser = makeBrowser(server.url);

  // An account that is not ready.
  const waiting = `waiting-${Date.now()}@example.com`;
  await browser.fetch(`${server.url}/api/auth/register`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ name: 'Not ready', email: waiting, password: PASSWORD, acceptedTerms: true })
  });

  const first = await openPage('login.html', server, browser);
  first.document.querySelector('#login-form').elements.email.value = waiting;
  first.document.querySelector('#login-form').elements.password.value = PASSWORD;
  first.document.querySelector('#login-form').dispatchEvent(
    new first.window.Event('submit', { bubbles: true, cancelable: true })
  );
  await new Promise((r) => setTimeout(r, 1200));
  assert.deepEqual(first.nav, ['onboarding.html'], 'an account that is not ready goes to the onboarding');

  // The same account, once the profile is finished.
  await browser.fetch(`${server.url}/api/auth/me`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ onboarding_done: true })
  });

  const second = await openPage('login.html', server, browser);
  second.document.querySelector('#login-form').elements.email.value = waiting;
  second.document.querySelector('#login-form').elements.password.value = PASSWORD;
  second.document.querySelector('#login-form').dispatchEvent(
    new second.window.Event('submit', { bubbles: true, cancelable: true })
  );
  await new Promise((r) => setTimeout(r, 1200));
  assert.deepEqual(second.nav, ['dashboard.html'], 'an account that is ready goes to the dashboard');
});

test('the invitation page shows the project and lets the person join it', async (t) => {
  const server = await startTestServer(t);
  const owner = makeBrowser(server.url);
  const guest = makeBrowser(server.url);

  // The owner signs in and sends an invitation.
  await owner.fetch(`${server.url}/api/auth/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email: 'ala.eddine@gmail.com', password: 'protask-demo-2026' })
  });
  const projects = await (await owner.fetch(`${server.url}/api/projects`)).json();
  const project = projects.projects[0];
  const invite = await (await owner.fetch(`${server.url}/api/projects/${project.id}/invites`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email: 'guest@example.com', role: 'member' })
  })).json();

  // The guest opens the link while not signed in.
  const ask = await openPage(`invite.html?token=${encodeURIComponent(invite.token)}`, server, guest);
  assert.equal(ask.document.querySelector('#signin-state').hidden, false, 'the page asks for a sign-in');
  assert.equal(ask.document.querySelector('#invite-state').hidden, true);

  // The guest creates an account, and the owner sends them a new
  // invitation for that address.
  const email = `guest-${Date.now()}@example.com`;
  await guest.fetch(`${server.url}/api/auth/register`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ name: 'Guest', email, password: PASSWORD, acceptedTerms: true })
  });

  const invite2 = await (await owner.fetch(`${server.url}/api/projects/${project.id}/invites`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email, role: 'member' })
  })).json();

  const page = await openPage(`invite.html?token=${encodeURIComponent(invite2.token)}`, server, guest);
  assert.equal(page.document.querySelector('#invite-state').hidden, false, 'the invitation is shown');
  assert.equal(page.document.querySelector('#invite-project').textContent, project.name);
  assert.equal(page.document.querySelector('#invite-role').textContent, 'member');

  // The person joins.
  page.document.querySelector('#accept').click();
  await new Promise((r) => setTimeout(r, 1500));
  assert.ok(page.nav.some((n) => n.includes('project.html')), 'the page goes to the project');

  const mine = await (await guest.fetch(`${server.url}/api/projects`)).json();
  assert.ok(mine.projects.some((p) => p.name === project.name), 'the project is in the list of the guest');
});

test('the registration page offers the login when the address is already used', async (t) => {
  const server = await startTestServer(t);
  const browser = makeBrowser(server.url);
  const email = `taken-${Date.now()}@example.com`;

  // The account is made with the API first.
  await browser.fetch(`${server.url}/api/auth/register`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ name: 'First', email, password: PASSWORD, acceptedTerms: true })
  });

  // The same address on the registration page.
  const page = await openPage('register.html', server, browser);
  const form = page.document.querySelector('#register-form');
  form.elements.name.value = 'Second';
  form.elements.email.value = email;
  form.elements.password.value = PASSWORD;
  form.elements.terms.checked = true;
  form.dispatchEvent(new page.window.Event('submit', { bubbles: true, cancelable: true }));
  await new Promise((r) => setTimeout(r, 1200));

  const doc = page.document;
  assert.equal(doc.querySelector('[data-state="verify"]').hidden, false, 'the verification screen is shown');
  assert.equal(doc.querySelector('#have-account').hidden, false, 'the page offers the login');
  assert.equal(doc.querySelector('#to-onboarding').hidden, true, 'the onboarding is not offered to a person who is not signed in');
  assert.equal(doc.querySelector('#verify-email').textContent, email);
});
