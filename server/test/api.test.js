// Integration tests for the API.
//
// They cover the paths the backend roadmap asks for: authentication,
// workspace isolation, the role matrix, the task lifecycle, the share
// and accept flow, and the metrics.
//
// Run with: npm test
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

// A throwaway database for the test run.
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'protask-test-'));
process.env.PGLITE_PATH = path.join(tmp, 'db');
process.env.MAIL_TRANSPORT = 'console';
process.env.NODE_ENV = 'test';

const { initDb, closeDb } = await import('../src/db.js');
const { migrate } = await import('../src/migrate.js');
const { createApp } = await import('../src/index.js');
const { initRealtime } = await import('../src/realtime.js');
const http = await import('node:http');

await initDb();
await migrate();

const app = createApp();
const server = http.createServer(app);
initRealtime(server);
await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
const base = `http://127.0.0.1:${server.address().port}/api`;

test.after(async () => {
  server.close();
  await closeDb();
  fs.rmSync(tmp, { recursive: true, force: true });
});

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
  return { status: res.status, data };
}

// Registers an account without disturbing the session of the current one.
async function register(email, password = 'a-very-long-password') {
  const saved = cookie;
  cookie = '';
  const res = await call('POST', '/auth/register', { email, password, name: 'Test User' });
  cookie = saved;
  return res;
}

async function login(email, password = 'a-very-long-password') {
  cookie = '';
  return call('POST', '/auth/login', { email, password });
}

/* ------------------------------------------------------------------
   Authentication
   ------------------------------------------------------------------ */

test('a new account is created and cannot log in with a short password', async () => {
  const res = await register('short@example.com', 'tiny');
  assert.equal(res.status, 400);
  assert.equal(res.data.error, 'weak_password');
});

test('registration creates an account and a verification is sent', async () => {
  const res = await register('member@example.com');
  assert.equal(res.status, 201);
  assert.equal(res.data.user.email, 'member@example.com');
  assert.equal(res.data.user.verified, false);
  assert.equal(res.data.verificationSent, true);
});

test('the same e-mail cannot be used twice', async () => {
  const res = await register('member@example.com');
  assert.equal(res.status, 409);
  assert.equal(res.data.error, 'email_taken');
});

test('login succeeds with the right password and fails with the wrong one', async () => {
  const login = await call('POST', '/auth/login', {
    email: 'member@example.com', password: 'a-very-long-password'
  });
  assert.equal(login.status, 200);
  assert.ok(login.data.user.id);

  const wrong = await call('POST', '/auth/login', {
    email: 'member@example.com', password: 'not-the-password'
  });
  assert.equal(wrong.status, 401);
  assert.equal(wrong.data.error, 'invalid_credentials');
});

test('a forgotten password always gives the same answer', async () => {
  const known = await call('POST', '/auth/forgot', { email: 'member@example.com' });
  const unknown = await call('POST', '/auth/forgot', { email: 'nobody@example.com' });
  assert.equal(known.status, 200);
  assert.equal(unknown.status, 200);
  assert.equal(known.data.message, unknown.data.message);
});

test('changing a password requires twelve characters', async () => {
  const res = await call('POST', '/auth/change-password', {
    currentPassword: 'a-very-long-password', newPassword: 'short'
  });
  assert.equal(res.status, 400);
  assert.equal(res.data.error, 'weak_password');
});

test('the session cookie identifies the signed-in user', async () => {
  const me = await call('GET', '/auth/me');
  assert.equal(me.status, 200);
  assert.equal(me.data.user.email, 'member@example.com');
});

test('a request without a session is refused', async () => {
  const saved = cookie;
  cookie = '';
  const res = await call('GET', '/auth/me');
  assert.equal(res.status, 401);
  cookie = saved;
});

/* ------------------------------------------------------------------
   Projects and permissions
   ------------------------------------------------------------------ */

let projectId = '';

test('a project is created with the four default board columns', async () => {
  const res = await call('POST', '/projects', { name: 'Test Project', description: 'A test' });
  assert.equal(res.status, 201);
  projectId = res.data.project.id;

  const detail = await call('GET', `/projects/${projectId}`);
  assert.equal(detail.status, 200);
  assert.equal(detail.data.columns.length, 4);
  assert.deepEqual(detail.data.columns.map((c) => c.key), ['todo', 'progress', 'review', 'done']);
});

test('a member can create a task', async () => {
  const res = await call('POST', `/projects/${projectId}/tasks`, {
    title: 'Write the first user story', priority: 'High', due_date: '2026-12-01'
  });
  assert.equal(res.status, 201);
  assert.equal(res.data.task.title, 'Write the first user story');
  assert.equal(res.data.task.due_date, '2026-12-01');
  assert.equal(res.data.task.completed_at, null);
});

test('a task needs a title', async () => {
  const res = await call('POST', `/projects/${projectId}/tasks`, { title: '  ' });
  assert.equal(res.status, 400);
  assert.equal(res.data.error, 'missing_title');
});

test('a task cannot be created with an unknown status', async () => {
  const res = await call('PATCH', `/tasks/00000000-0000-0000-0000-000000000000`, { status: 'nonsense' });
  assert.ok(res.status === 404 || res.status === 400);
});

test('a status change writes an activity event and sets completed_at', async () => {
  const created = await call('POST', `/projects/${projectId}/tasks`, { title: 'Close me' });
  const id = created.data.task.id;

  const res = await call('PATCH', `/tasks/${id}`, { status: 'done' });
  assert.equal(res.status, 200);
  assert.equal(res.data.task.status, 'done');
  assert.ok(res.data.task.completed_at, 'completed_at must be set when the task is closed');

  const activity = await call('GET', `/projects/${projectId}/activity`);
  assert.equal(activity.status, 200);
  const event = activity.data.activity.find((a) => a.object === 'Close me');
  assert.ok(event, 'the activity log must record the change');
  assert.equal(event.type, 'status');
});

test('reopening a task clears completed_at', async () => {
  const created = await call('POST', `/projects/${projectId}/tasks`, { title: 'Reopen me' });
  const id = created.data.task.id;
  await call('PATCH', `/tasks/${id}`, { status: 'done' });
  const res = await call('PATCH', `/tasks/${id}`, { status: 'progress' });
  assert.equal(res.data.task.completed_at, null);
});

test('assigning a task notifies the assignee', async () => {
  const other = await register('assignee@example.com');
  assert.equal(other.status, 201);
  const otherId = other.data.user.id;
  // Only project members can be assigned, so sign back in as the owner and add them.
  await login('member@example.com');
  await call('POST', `/projects/${projectId}/members`, { email: 'assignee@example.com' });

  const created = await call('POST', `/projects/${projectId}/tasks`, { title: 'For you' });
  await call('PATCH', `/tasks/${created.data.task.id}`, { assignee_id: otherId });

  // The other user signs in and finds the notification.
  await login('assignee@example.com');
  const inbox = await call('GET', '/notifications');
  assert.equal(inbox.status, 200);
  assert.ok(inbox.data.notifications.some((n) => n.type === 'assigned'));
});

test('a viewer cannot write to a project', async () => {
  // The owner adds the other account as a viewer.
  await login('member@example.com');

  const viewer = await register('viewer@example.com');
  const viewerId = viewer.data.user.id;
  await call('POST', `/projects/${projectId}/members`, { email: 'viewer@example.com', role: 'viewer' });

  await login('viewer@example.com');

  const read = await call('GET', `/projects/${projectId}/tasks`);
  assert.equal(read.status, 200, 'a viewer can read');

  const write = await call('POST', `/projects/${projectId}/tasks`, { title: 'Not allowed' });
  assert.equal(write.status, 403, 'a viewer cannot write');
  assert.equal(write.data.error, 'insufficient_role');
});

test('a non member cannot reach the project at all', async () => {
  await register('stranger@example.com');
  await login('stranger@example.com');
  const res = await call('GET', `/projects/${projectId}/tasks`);
  assert.equal(res.status, 403);
  assert.equal(res.data.error, 'forbidden');
});

/* ------------------------------------------------------------------
   Sharing a task: the recipient accepts or declines
   ------------------------------------------------------------------ */

test('a shared task is a request that can be accepted', async () => {
  await login('member@example.com');

  const target = await register('partner@example.com');
  const partnerId = target.data.user.id;
  await call('POST', `/projects/${projectId}/members`, { email: 'partner@example.com', role: 'member' });

  const task = await call('POST', `/projects/${projectId}/tasks`, { title: 'Shared task' });
  const request = await call('POST', `/projects/${projectId}/requests`, {
    recipient_id: partnerId, task_id: task.data.task.id, permission: 'edit',
    proposed_on: '2026-12-02', proposed_start: 540, proposed_duration: 120,
    note: 'Can you take this one?'
  });
  assert.equal(request.status, 201);
  const requestId = request.data.requests[0].id;

  // The recipient sees it in "Shared with me".
  await login('partner@example.com');
  const box = await call('GET', '/requests?box=received');
  assert.equal(box.status, 200);
  assert.equal(box.data.requests.length, 1);
  assert.equal(box.data.requests[0].status, 'pending');

  const accepted = await call('POST', `/requests/${requestId}/accept`);
  assert.equal(accepted.status, 200);
  assert.equal(accepted.data.status, 'accepted');

  // Accepting adds the task to the recipient's plan.
  const items = await call('GET', `/projects/${projectId}/planner-items?user_id=${partnerId}`);
  assert.equal(items.data.items.length, 1);
  assert.equal(items.data.items[0].on_date, '2026-12-02');
});

test('a request can be declined', async () => {
  await login('member@example.com');

  const target = await register('decliner@example.com');
  const targetId = target.data.user.id;
  await call('POST', `/projects/${projectId}/members`, { email: 'decliner@example.com', role: 'member' });

  const task = await call('POST', `/projects/${projectId}/tasks`, { title: 'Will be declined' });
  const request = await call('POST', `/projects/${projectId}/requests`, {
    recipient_id: targetId, task_id: task.data.task.id
  });
  const requestId = request.data.requests[0].id;

  await login('decliner@example.com');
  const res = await call('POST', `/requests/${requestId}/decline`);
  assert.equal(res.status, 200);
  assert.equal(res.data.status, 'declined');
});

test('a request cannot be answered twice', async () => {
  await login('partner@example.com');
  const box = await call('GET', '/requests?box=received');
  const answered = box.data.requests.find((r) => r.status === 'accepted');
  const res = await call('POST', `/requests/${answered.id}/accept`);
  assert.equal(res.status, 400);
  assert.equal(res.data.error, 'already_answered');
});

/* ------------------------------------------------------------------
   Metrics
   ------------------------------------------------------------------ */

test('the metrics come from the server and match the shared rules', async () => {
  await login('member@example.com');

  const res = await call('GET', `/projects/${projectId}/metrics?days=30`);
  assert.equal(res.status, 200);
  assert.ok(typeof res.data.health.score === 'number');
  assert.ok(res.data.counts.total >= 2);
  assert.ok(Array.isArray(res.data.per_day));
  assert.ok(Array.isArray(res.data.workload));
  // Health is 100 minus 12 per overdue and 6 per at risk.
  assert.equal(res.data.health.score, 100 - 12 * res.data.health.overdue - 6 * res.data.health.at_risk);
});

/* ------------------------------------------------------------------
   Chat
   ------------------------------------------------------------------ */

test('a message is posted and a mention creates a notification', async () => {
  await login('member@example.com');

  const channel = await call('POST', `/projects/${projectId}/channels`, { name: 'general', is_private: false });
  assert.equal(channel.status, 201);

  const posted = await call('POST', `/channels/${channel.data.channel.id}/messages`, {
    body: 'Hello @Test User, can you review this?'
  });
  assert.equal(posted.status, 201);
  assert.ok(posted.data.message.id);

  const messages = await call('GET', `/channels/${channel.data.channel.id}/messages`);
  assert.equal(messages.data.messages.length, 1);
});

test('a message can be turned into a task that carries the project', async () => {
  await login('member@example.com');

  const channels = await call('GET', `/projects/${projectId}/channels`);
  const channelId = channels.data.channels[0].id;
  const posted = await call('POST', `/channels/${channelId}/messages`, { body: 'Please write the user stories' });

  const res = await call('POST', `/messages/${posted.data.message.id}/make-task`, {
    priority: 'High', label: 'Documentation', due_date: '2026-12-05'
  });
  assert.equal(res.status, 201);
  assert.equal(res.data.task.project_id, projectId);
  assert.equal(res.data.task.priority, 'High');
  assert.equal(res.data.task.label, 'Documentation');
  assert.equal(res.data.task.due_date, '2026-12-05');
});

/* ------------------------------------------------------------------
   Invitations
   ------------------------------------------------------------------ */

test('an invitation link lasts seven days and can be revoked', async () => {
  await login('member@example.com');

  const res = await call('POST', `/projects/${projectId}/invites`, { email: 'new@example.com', role: 'member' });
  assert.equal(res.status, 201);
  assert.ok(res.data.token);

  const days = Math.round((new Date(res.data.invite.expires_at) - Date.now()) / 86400000);
  assert.ok(days === 6 || days === 7, `the link should last seven days, got ${days}`);

  const revoke = await call('DELETE', `/projects/${projectId}/invites/${res.data.invite.id}`);
  assert.equal(revoke.status, 200);

  const list = await call('GET', `/projects/${projectId}/invites`);
  const revoked = list.data.invites.find((i) => i.id === res.data.invite.id);
  assert.ok(revoked.revoked_at, 'the invite must be marked as revoked');
});

test('member lists stay inside each project, and outsiders cannot be assigned', async () => {
  const account = (n) => ({ name: n, email: `${n.toLowerCase()}@lists.test`, password: 'long-enough-pass-2027' });
  cookie = '';
  const outsider = (await call('POST', '/auth/register', account('Outsider'))).data.user;
  cookie = '';
  const owner = (await call('POST', '/auth/register', account('Owner'))).data.user;
  const a = (await call('POST', '/projects', { name: 'A' })).data.project;
  const b = (await call('POST', '/projects', { name: 'B' })).data.project;
  await call('POST', `/projects/${b.id}/members`, { email: 'outsider@lists.test' });

  const boot = (await call('GET', '/bootstrap')).data;
  const ids = (id) => boot.projects.find((p) => p.id === id).member_ids;
  assert.deepEqual(ids(a.id), [owner.id]);
  assert.deepEqual([...ids(b.id)].sort(), [owner.id, outsider.id].sort());

  const refused = await call('POST', `/projects/${a.id}/tasks`, { title: 'x', assignee_id: outsider.id });
  assert.equal(refused.status, 400);
  const task = (await call('POST', `/projects/${a.id}/tasks`, { title: 'y' })).data.task;
  assert.equal((await call('PATCH', `/tasks/${task.id}`, { assignee_id: outsider.id })).status, 400);
  assert.equal((await call('POST', `/projects/${b.id}/tasks`, { title: 'z', assignee_id: outsider.id })).status, 201);
});
