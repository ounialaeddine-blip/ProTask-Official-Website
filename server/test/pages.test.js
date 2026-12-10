/* =====================================================================
   Smoke tests for the pages
   =====================================================================
   The 27 pages were built as prototypes: they render from a browser
   store. These tests open them in a headless DOM with the API running,
   and check that the real server data reaches the screen.

   They are the safety net for the whole idea of the project: keep the
   designs, move the truth to the database.
   ===================================================================== */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { JSDOM, VirtualConsole } from 'jsdom';

import { startTestServer } from './helpers.js';

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.join(here, '..', '..');

/* ------------------------------------------------------------------
   Open a page with the API running.
   ------------------------------------------------------------------ */
async function openPage(page, server, token) {
  // The page may carry a query string, like "invite.html?token=...".
  const file = page.split('?')[0];
  const html = fs.readFileSync(path.join(root, file), 'utf8');
  const errors = [];

  const virtualConsole = new VirtualConsole();
  virtualConsole.on('jsdomError', (e) => errors.push(e.message));
  virtualConsole.on('error', (...args) => errors.push(args.join(' ')));

  // The script tags are removed and put back by hand, so the tests can
  // set the API up before the page runs.
  const body = html.replace(/<script src="[^"]+"><\/script>\s*/g, '');

  const dom = new JSDOM(body, {
    url: `${server.url}/${page}`,
    runScripts: 'dangerously',
    pretendToBeVisual: true,
    virtualConsole
  });

  const { window } = dom;

  // The API answers with the session of the signed-in user. The page
  // asks for "/api/...", so the address is completed here.
  window.fetch = (url, opts = {}) => {
    const full = String(url).startsWith('http') ? String(url) : new URL(url, server.url).toString();
    return globalThis.fetch(full, {
      ...opts,
      headers: { ...(opts.headers || {}), Authorization: `Bearer ${token}` }
    });
  };

  // The rules and the bridge are plain scripts, so they are read and run
  // in the page, exactly as a browser would. They are added as script
  // elements so they share one global scope, like in the browser.
  // The scripts may carry a version, like "js/app.js?v=2".
  const scripts = [...html.matchAll(/<script src="([^"]+)"><\/script>/g)].map((m) => m[1].split('?')[0]);
  for (const src of scripts) {
    const file = path.join(root, src);
    if (!fs.existsSync(file)) continue;
    const code = fs.readFileSync(file, 'utf8');
    const element = window.document.createElement('script');
    element.textContent = code;
    try {
      window.document.body.appendChild(element);
    } catch (e) {
      errors.push(`${src}: ${e.message}`);
    }
  }

  // The app draws after the boot, so give it a moment.
  await new Promise((r) => setTimeout(r, 400));

  return { window, dom, errors, document: window.document };
}

async function signIn(server) {
  const res = await globalThis.fetch(`${server.url}/api/auth/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email: 'ala.eddine@gmail.com', password: 'protask-demo-2026' })
  });
  assert.equal(res.status, 200, 'the demo account signs in');
  return (await res.json()).token;
}

/* ------------------------------------------------------------------
   Tests
   ------------------------------------------------------------------ */
test('the dashboard draws the tasks that are in the database', async (t) => {
  const server = await startTestServer(t);
  const token = await signIn(server);
  const page = await openPage('dashboard.html', server, token);

  const text = page.document.getElementById('app').textContent;
  const html = page.document.getElementById('app').innerHTML;
  assert.ok(text.length > 200, 'the dashboard drew something');

  // The server sent the tasks, and one of them is on the screen.
  const bootstrap = await globalThis.fetch(`${server.url}/api/bootstrap`, {
    headers: { Authorization: `Bearer ${token}` }
  }).then((r) => r.json());

  // The four projects of the database are the ones on the screen.
  assert.ok(bootstrap.projects.every((p) => text.includes(p.name)),
    'every project of the database is on the dashboard');
  // And the counters come from the database: 29 tasks, not the demo set.
  assert.ok(text.includes('29'), 'the dashboard counts the tasks of the database');

  assert.deepEqual(page.errors, [], 'no script failed on the page');
});

test('the board shows the tasks of the project with their real dates', async (t) => {
  const server = await startTestServer(t);
  const token = await signIn(server);
  const page = await openPage('board.html', server, token);

  const text = page.document.getElementById('app').textContent;
  assert.ok(text.includes('Design homepage'), 'the board shows a task from the database');
  assert.ok(text.includes('Website Redesign'), 'the board shows the project name');
  // The dates are real: the board says "Today" and "In 4 days", not
  // a number of days counted from the day the page was built.
  assert.ok(/Today|In \d+ days|Tomorrow/.test(text), 'the board shows real due dates');

  assert.deepEqual(page.errors, [], 'no script failed on the page');
});

test('the planner shows the events that are in the database', async (t) => {
  const server = await startTestServer(t);
  const token = await signIn(server);
  const page = await openPage('planner.html', server, token);

  const text = page.document.getElementById('app').textContent;
  const html = page.document.getElementById('app').innerHTML;
  // The agenda is a chart: the name of an event is in its tooltip.
  assert.ok(html.includes('Daily stand-up'), 'the event from the database is on the planner');
  assert.ok(html.includes('Sprint planning'), 'the other event is there too');

  assert.deepEqual(page.errors, [], 'no script failed on the page');
});

test('the chat shows the messages that are in the database', async (t) => {
  const server = await startTestServer(t);
  const token = await signIn(server);
  const page = await openPage('chat.html', server, token);

  const text = page.document.getElementById('app').textContent;
  assert.ok(text.includes('Deploying staging now'), 'a message from the database is in the chat');
  assert.ok(text.includes('#general'), 'the channels of the database are there');

  assert.deepEqual(page.errors, [], 'no script failed on the page');
});

test('every page loads the shared rules and the bridge', () => {
  const pages = fs.readdirSync(root).filter((f) => f.endsWith('.html'));
  const appPages = pages.filter((f) => {
    const html = fs.readFileSync(path.join(root, f), 'utf8');
    return html.includes('js/app.js');
  });

  assert.ok(appPages.length >= 14, `found ${appPages.length} application pages`);

  for (const page of appPages) {
    const html = fs.readFileSync(path.join(root, page), 'utf8');
    assert.ok(html.includes('shared/rules.js'), `${page} loads the shared rules`);
    assert.ok(html.includes('js/api.js'), `${page} loads the API bridge`);
    // The rules must come before the app that uses them.
    assert.ok(
      html.indexOf('shared/rules.js') < html.indexOf('js/app.js'),
      `${page} loads the rules before the app`
    );
  }
});

test('the prototype keeps working without a server', async (t) => {
  // No API at all: the pages must still draw from the browser copy.
  const html = fs.readFileSync(path.join(root, 'dashboard.html'), 'utf8');
  const errors = [];
  const virtualConsole = new VirtualConsole();
  virtualConsole.on('jsdomError', (e) => errors.push(e.message));

  const body = html.replace(/<script src="[^"]+"><\/script>\s*/g, '');
  const dom = new JSDOM(body, {
    url: 'http://localhost/dashboard.html',
    runScripts: 'dangerously',
    pretendToBeVisual: true,
    virtualConsole
  });

  const { window } = dom;
  // The API is not there.
  window.fetch = (url) => {
    if (String(url).startsWith('http')) return Promise.reject(new Error('offline'));
    return Promise.reject(new Error('offline'));
  };

  for (const m of html.matchAll(/<script src="([^"]+)"><\/script>/g)) {
    const file = path.join(root, m[1]);
    if (!fs.existsSync(file)) continue;
    const element = window.document.createElement('script');
    element.textContent = fs.readFileSync(file, 'utf8');
    try { window.document.body.appendChild(element); } catch (e) { errors.push(`${m[1]}: ${e.message}`); }
  }

  await new Promise((r) => setTimeout(r, 400));

  const text = window.document.getElementById('app').textContent;
  assert.ok(text.length > 200, 'the dashboard still drew something');
  assert.deepEqual(errors, [], 'no script failed without a server');
});

/* ------------------------------------------------------------------
   The pages a new account goes through
   ------------------------------------------------------------------ */

// A navigation that jsdom cannot do is not a failure of the page.
function realErrors(errors) {
  return errors.filter((e) => !/Not implemented: navigation/i.test(e));
}

test('the onboarding shows the four steps to a person who just signed up', async (t) => {
  const server = await startTestServer(t);

  // A brand new account: registered, signed in, profile not ready.
  const res = await globalThis.fetch(`${server.url}/api/auth/register`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      name: 'Nadia Belkacem',
      email: `page-onboarding-${Date.now()}@example.com`,
      password: 'a-very-long-password',
      acceptedTerms: true
    })
  });
  assert.equal(res.status, 201);
  const token = (await res.json()).token;

  const page = await openPage('onboarding.html', server, token);
  const doc = page.document;

  assert.deepEqual(realErrors(page.errors), [], 'no script failed on the onboarding');
  assert.equal(doc.querySelectorAll('.step').length, 4, 'the onboarding has four steps');
  assert.equal(doc.querySelector('#step-count').textContent, 'Step 1 of 4');
  assert.equal(doc.querySelector('[data-step="1"]').hidden, false, 'the first step is shown');
  assert.equal(doc.querySelector('[data-step="2"]').hidden, true, 'the other steps are hidden');

  // The name comes from the account, and the e-mail is not confirmed yet.
  assert.equal(doc.querySelector('#full-name').value, 'Nadia Belkacem');
  assert.equal(doc.querySelector('#verify-note').hidden, false, 'the page says the e-mail is on its way');

  // The fourth step offers a project to create or to join.
  assert.equal(doc.querySelector('[data-step="4"]').hidden, true);
  assert.ok(doc.querySelector('input[name=start][value=create]'), 'a project can be created');
  assert.ok(doc.querySelector('input[name=start][value=join]'), 'a project can be joined');
  assert.equal(doc.querySelector('#join-box').hidden, true, 'the join field is hidden at first');
});

test('the onboarding sends a person whose profile is ready to the dashboard', async (t) => {
  const server = await startTestServer(t);
  const token = await signIn(server);

  const page = await openPage('onboarding.html', server, token);
  assert.deepEqual(realErrors(page.errors), [], 'no script failed on the onboarding');
  // jsdom cannot navigate, but the page must have asked for the dashboard.
  assert.ok(
    page.errors.some((e) => /Not implemented: navigation/i.test(e)),
    'the page tried to go to the dashboard'
  );
});

test('the invitation page shows the project before the person joins', async (t) => {
  const server = await startTestServer(t);
  const token = await signIn(server);

  // The owner sends an invitation.
  const projects = await globalThis.fetch(`${server.url}/api/projects`, {
    headers: { Authorization: `Bearer ${token}` }
  }).then((r) => r.json());
  const project = projects.projects[0];

  const invite = await globalThis.fetch(`${server.url}/api/projects/${project.id}/invites`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
    body: JSON.stringify({ email: 'ala.eddine@gmail.com', role: 'member' })
  }).then((r) => r.json());

  const page = await openPage(`invite.html?token=${encodeURIComponent(invite.token)}`, server, token);
  const doc = page.document;

  assert.deepEqual(realErrors(page.errors), [], 'no script failed on the invitation page');
  assert.equal(doc.querySelector('#invite-state').hidden, false, 'the invitation is shown');
  assert.equal(doc.querySelector('#signin-state').hidden, true, 'the sign-in form is not shown');
  assert.equal(doc.querySelector('#invite-project').textContent, project.name);
  assert.equal(doc.querySelector('#invite-role').textContent, 'member');
});

test('the invitation page asks a person who is not signed in to log in', async (t) => {
  const server = await startTestServer(t);

  const page = await openPage('invite.html?token=whatever', server, 'no-token-here');
  const doc = page.document;

  assert.deepEqual(realErrors(page.errors), [], 'no script failed on the invitation page');
  assert.equal(doc.querySelector('#signin-state').hidden, false, 'the sign-in form is shown');
  assert.equal(doc.querySelector('#invite-state').hidden, true, 'the invitation is not shown');
});

test('the login and the registration pages load their scripts', async (t) => {
  const server = await startTestServer(t);
  const token = await signIn(server);

  for (const page of ['login.html', 'register.html', 'forgot-password.html', 'reset-password.html']) {
    const opened = await openPage(page, server, token);
    assert.deepEqual(realErrors(opened.errors), [], `no script failed on ${page}`);
  }
});

test('the registration page no longer offers the demo verification link', async () => {
  const html = fs.readFileSync(path.join(root, 'register.html'), 'utf8');
  assert.ok(!/I verified my email/i.test(html), 'the demo verification link is gone');
  assert.ok(html.includes('Continue to my profile'), 'the page sends the person to the onboarding');
});
