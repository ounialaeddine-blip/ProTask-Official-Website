// Tests for the way a new account starts using ProTask.
//
// The order the team agreed on:
//   register  → a session is created and the person lands on the onboarding
//   onboarding → the profile is saved, a project is created or joined,
//                 the account is marked as ready and the dashboard opens
//   login     → the dashboard for a ready account, the onboarding for the rest
//   invitation → a code is looked at, accepted, and only once
//
// Run with: npm test
import test from 'node:test';
import assert from 'node:assert/strict';

import { startTestServer } from './helpers.js';

// A throwaway server with the canonical seed, so the demo account and
// the demo projects are there.
const { url } = await startTestServer(test);
const base = `${url}/api`;

/* ------------------------------------------------------------------
   Helpers
   ------------------------------------------------------------------ */

let cookie = '';

async function call(method, url, body) {
  const res = await fetch(base + url, {
    method,
    headers: {
      'Content-Type': 'application/json',
      ...(cookie ? { Cookie: cookie } : {})
    },
    body: body ? JSON.stringify(body) : undefined
  });
  const setCookie = res.headers.get('set-cookie');
  if (setCookie) cookie = setCookie.split(';')[0];
  const text = await res.text();
  let data = null;
  try { data = text ? JSON.parse(text) : null; } catch { data = text; }
  return { status: res.status, data, headers: res.headers };
}

// Each test starts without a session.
function signOut() { cookie = ''; }

let counter = 0;
function newEmail() { return `onboarding-${Date.now()}-${counter++}@example.com`; }

const PASSWORD = 'a-very-long-password';

/* ------------------------------------------------------------------
   Registration
   ------------------------------------------------------------------ */

test('a new account is created, signed in, and not ready for the dashboard', async () => {
  signOut();
  const email = newEmail();

  const res = await call('POST', '/auth/register', {
    name: 'Nadia Belkacem',
    email,
    password: PASSWORD,
    acceptedTerms: true
  });

  assert.equal(res.status, 201);
  assert.equal(res.data.user.email, email);
  assert.equal(res.data.user.onboarding_done, false, 'a new account still has to do the onboarding');
  assert.equal(res.data.user.verified, false);
  assert.ok(res.data.token, 'the registration returns the token of the session');
  assert.equal(res.data.verificationSent, true);

  // The session works straight away: no second login is needed.
  const me = await call('GET', '/auth/me');
  assert.equal(me.status, 200);
  assert.equal(me.data.user.email, email);
});

test('the same address cannot be registered twice', async () => {
  signOut();
  const email = newEmail();
  await call('POST', '/auth/register', { name: 'First', email, password: PASSWORD, acceptedTerms: true });

  const again = await call('POST', '/auth/register', { name: 'Second', email, password: PASSWORD, acceptedTerms: true });
  assert.equal(again.status, 409);
  assert.equal(again.data.error, 'email_taken');
});

/* ------------------------------------------------------------------
   Onboarding
   ------------------------------------------------------------------ */

test('the onboarding saves the profile and finishes the account', async () => {
  signOut();
  const email = newEmail();
  await call('POST', '/auth/register', { name: 'Nadia Belkacem', email, password: PASSWORD, acceptedTerms: true });

  // Steps 1 to 3: the profile.
  const profile = await call('PATCH', '/auth/me', {
    display_name: 'Nadia',
    role_title: 'Project admin',
    field: 'Computer science',
    organization: 'ENISo',
    location: 'Tunis',
    bio: 'I build things.'
  });
  assert.equal(profile.status, 200);
  assert.equal(profile.data.user.display_name, 'Nadia');
  assert.equal(profile.data.user.role_title, 'Project admin');
  assert.equal(profile.data.user.field, 'Computer science');
  assert.equal(profile.data.user.location, 'Tunis');
  assert.equal(profile.data.user.onboarding_done, false, 'the account is not ready before the last step');

  // Step 4: a project of their own.
  const project = await call('POST', '/projects', { name: 'Website redesign' });
  assert.equal(project.status, 201);
  assert.equal(project.data.project.name, 'Website redesign');

  // The last step: the account is ready.
  const done = await call('PATCH', '/auth/me', { onboarding_done: true });
  assert.equal(done.status, 200);
  assert.equal(done.data.user.onboarding_done, true);

  // The dashboard now opens for that person.
  const boot = await call('GET', '/bootstrap');
  assert.equal(boot.status, 200);
  assert.equal(boot.data.user.onboarding_done, true);
  assert.ok(boot.data.projects.some((p) => p.name === 'Website redesign'));
});

test('the profile fields keep their values when they are sent again', async () => {
  signOut();
  const email = newEmail();
  await call('POST', '/auth/register', { name: 'Yassine', email, password: PASSWORD, acceptedTerms: true });

  await call('PATCH', '/auth/me', { display_name: 'Yassine', location: 'Sfax' });
  const again = await call('PATCH', '/auth/me', { field: 'Engineering' });

  assert.equal(again.data.user.display_name, 'Yassine', 'a field that is not sent keeps its value');
  assert.equal(again.data.user.location, 'Sfax');
  assert.equal(again.data.user.field, 'Engineering');
});

test('a profile can only be changed by the person it belongs to', async () => {
  signOut();
  const email = newEmail();
  await call('POST', '/auth/register', { name: 'Rim', email, password: PASSWORD, acceptedTerms: true });
  await call('PATCH', '/auth/me', { display_name: 'Rim' });

  signOut();
  const other = newEmail();
  await call('POST', '/auth/register', { name: 'Sami', email: other, password: PASSWORD, acceptedTerms: true });
  await call('PATCH', '/auth/me', { display_name: 'Sami' });

  // The other person cannot touch the first profile.
  const res = await call('GET', '/auth/me');
  assert.equal(res.data.user.display_name, 'Sami');
});

/* ------------------------------------------------------------------
   Login and the state it reads
   ------------------------------------------------------------------ */

test('the login sends a person who is ready to the dashboard', async () => {
  signOut();
  const email = newEmail();
  await call('POST', '/auth/register', { name: 'Ready', email, password: PASSWORD, acceptedTerms: true });
  await call('PATCH', '/auth/me', { onboarding_done: true });

  signOut();
  const res = await call('POST', '/auth/login', { email, password: PASSWORD });
  assert.equal(res.status, 200);
  assert.equal(res.data.user.onboarding_done, true, 'the answer carries the state the page needs');
});

test('the login sends a person who is not ready to the onboarding', async () => {
  signOut();
  const email = newEmail();
  await call('POST', '/auth/register', { name: 'Not ready', email, password: PASSWORD, acceptedTerms: true });

  signOut();
  const res = await call('POST', '/auth/login', { email, password: PASSWORD });
  assert.equal(res.status, 200);
  assert.equal(res.data.user.onboarding_done, false, 'the answer carries the state the page needs');
});

test('the demo account is ready and can go straight to the dashboard', async () => {
  signOut();
  const res = await call('POST', '/auth/login', { email: 'ala.eddine@gmail.com', password: 'protask-demo-2026' });
  assert.equal(res.status, 200);
  assert.equal(res.data.user.onboarding_done, true);
  assert.equal(res.data.user.verified, true);
});

test('a wrong password is refused and the account is not signed in', async () => {
  signOut();
  const res = await call('POST', '/auth/login', { email: 'ala.eddine@gmail.com', password: 'wrong-password-here' });
  assert.equal(res.status, 401);
  const me = await call('GET', '/auth/me');
  assert.equal(me.status, 401);
});

/* ------------------------------------------------------------------
   Invitations
   ------------------------------------------------------------------ */

test('an invitation can be looked at, then accepted, and only once', async () => {
  signOut();
  const owner = await call('POST', '/auth/login', { email: 'ala.eddine@gmail.com', password: 'protask-demo-2026' });
  assert.equal(owner.status, 200);
  const projectId = owner.data.user.projects ? owner.data.user.projects[0].id : null;

  const projects = await call('GET', '/projects');
  const project = projects.data.projects[0];

  const invited = newEmail();
  const invite = await call('POST', `/projects/${project.id}/invites`, { email: invited, role: 'member' });
  assert.equal(invite.status, 201);
  const token = invite.data.token;
  assert.ok(token, 'the owner gets the code to send');

  // The person who receives it creates an account.
  signOut();
  await call('POST', '/auth/register', { name: 'Guest', email: invited, password: PASSWORD, acceptedTerms: true });

  // The invitation is waiting for them.
  const pending = await call('GET', '/invitations/pending');
  assert.equal(pending.status, 200);
  assert.ok(pending.data.invitations.some((i) => i.project_name === project.name));

  // It can be looked at before it is accepted.
  const preview = await call('GET', `/invitations/preview?token=${encodeURIComponent(token)}`);
  assert.equal(preview.status, 200);
  assert.equal(preview.data.project.name, project.name);
  assert.equal(preview.data.project.role, 'member');

  // The person joins with the full link, the way it arrives by e-mail.
  const accepted = await call('POST', '/invitations/accept', {
    code: `http://127.0.0.1/invite.html?token=${token}`
  });
  assert.equal(accepted.status, 200);
  assert.equal(accepted.data.project.name, project.name);
  assert.equal(accepted.data.project.role, 'member');

  // The project is now in the list of that person.
  const mine = await call('GET', '/projects');
  assert.ok(mine.data.projects.some((p) => p.name === project.name));

  // The same code does not work twice.
  const again = await call('POST', '/invitations/accept', { code: token });
  assert.equal(again.status, 409);
  assert.equal(again.data.error, 'used_invite');
});

test('an invitation sent to somebody else is refused', async () => {
  signOut();
  await call('POST', '/auth/login', { email: 'ala.eddine@gmail.com', password: 'protask-demo-2026' });
  const projects = await call('GET', '/projects');
  const project = projects.data.projects[0];

  const invite = await call('POST', `/projects/${project.id}/invites`, { email: 'someone-else@example.com', role: 'member' });

  signOut();
  const email = newEmail();
  await call('POST', '/auth/register', { name: 'Wrong one', email, password: PASSWORD, acceptedTerms: true });

  const res = await call('POST', '/invitations/accept', { code: invite.data.token });
  assert.equal(res.status, 403);
  assert.equal(res.data.error, 'invite_wrong_email');
});

test('an invitation that does not exist is refused', async () => {
  signOut();
  const email = newEmail();
  await call('POST', '/auth/register', { name: 'Nobody', email, password: PASSWORD, acceptedTerms: true });

  const res = await call('POST', '/invitations/accept', { code: 'not-a-real-code' });
  assert.equal(res.status, 404);
  assert.equal(res.data.error, 'invalid_invite');
});

test('an invitation needs a code', async () => {
  signOut();
  const email = newEmail();
  await call('POST', '/auth/register', { name: 'Nobody', email, password: PASSWORD, acceptedTerms: true });

  const res = await call('POST', '/invitations/accept', {});
  assert.equal(res.status, 400);
  assert.equal(res.data.error, 'missing_code');
});
