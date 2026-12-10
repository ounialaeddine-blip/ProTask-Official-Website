/* =====================================================================
   Tests for the parts the roadmap calls "production hardening":
   the file store, the settings, the connected accounts, the sessions,
   the pages of a list, the idempotency of a repeated request and the
   structured logs.
   ===================================================================== */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

process.env.MAIL_TRANSPORT = 'console';
process.env.NODE_ENV = 'test';

const { initDb, closeDb } = await import('../src/db.js');
const { migrate } = await import('../src/migrate.js');
const { createApp } = await import('../src/index.js');
const { initRealtime } = await import('../src/realtime.js');
const http = await import('node:http');

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'protask-prod-'));
process.env.PGLITE_PATH = path.join(tmp, 'db');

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

async function call(method, url, body, headers = {}) {
  const res = await fetch(base + url, {
    method,
    headers: {
      'Content-Type': 'application/json',
      ...(cookie ? { Cookie: cookie } : {}),
      ...headers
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

// Two people, a project, and a member who can only read.
const owner = { email: 'owner@example.com', password: 'a-very-long-password' };
const reader = { email: 'reader@example.com', password: 'a-very-long-password' };

let projectId = null;
let readerId = null;

test('set up: two people and a project', async () => {
  cookie = '';
  await call('POST', '/auth/register', { email: owner.email, password: owner.password, name: 'Owner One' });
  const login = await call('POST', '/auth/login', owner);
  assert.equal(login.status, 200);
  owner.id = login.data.user.id;

  const project = await call('POST', '/projects', { name: 'Files project', description: 'Where the files live' });
  assert.equal(project.status, 201);
  projectId = project.data.project.id;

  // A second person, invited as a viewer.
  cookie = '';
  await call('POST', '/auth/register', { email: reader.email, password: reader.password, name: 'Reader Two' });
  const readerLogin = await call('POST', '/auth/login', reader);
  readerId = readerLogin.data.user.id;

  cookie = '';
  await call('POST', '/auth/login', owner);
  const invite = await call('POST', `/projects/${projectId}/members`, {
    email: reader.email, role: 'viewer'
  });
  assert.ok(invite.status === 201 || invite.status === 200, `the viewer was invited: ${invite.status}`);
});

/* ------------------------------------------------------------------
   Files
   ------------------------------------------------------------------ */
test('a file is uploaded, listed, renamed and moved to the trash', async () => {
  const created = await call('POST', `/projects/${projectId}/files`, {
    name: 'brief.pdf', kind: 'pdf', size_bytes: 2048, mime_type: 'application/pdf'
  });
  assert.equal(created.status, 201);
  const fileId = created.data.file.id;
  assert.equal(created.data.file.name, 'brief.pdf');
  assert.equal(created.data.file.trashed_at, null);

  const listed = await call('GET', `/projects/${projectId}/files`);
  assert.equal(listed.status, 200);
  assert.equal(listed.data.files.length, 1);
  assert.ok(listed.data.page, 'the list says how many pages there are');
  assert.equal(listed.data.page.total, 1);

  const renamed = await call('PATCH', `/files/${fileId}`, { name: 'brief-final.pdf' });
  assert.equal(renamed.status, 200);
  assert.equal(renamed.data.file.name, 'brief-final.pdf');

  const trashed = await call('DELETE', `/files/${fileId}`);
  assert.equal(trashed.status, 200);
  assert.equal(trashed.data.trashed, true);

  // The trash holds it, the normal list does not.
  const after = await call('GET', `/projects/${projectId}/files`);
  assert.equal(after.data.files.length, 0);
  const trash = await call('GET', `/projects/${projectId}/files?nav=trash`);
  assert.equal(trash.data.files.length, 1);
});

test('a person outside the project cannot see the files', async () => {
  cookie = '';
  await call('POST', '/auth/register', { email: 'stranger@example.com', password: 'a-very-long-password', name: 'Outsider' });
  const stranger = await call('POST', '/auth/login', { email: 'stranger@example.com', password: 'a-very-long-password' });
  assert.equal(stranger.status, 200);

  const listed = await call('GET', `/projects/${projectId}/files`);
  assert.equal(listed.status, 403, 'the project is closed to somebody else');

  const created = await call('POST', `/projects/${projectId}/files`, { name: 'sneaky.pdf' });
  assert.equal(created.status, 403);
});

test('a viewer cannot upload a file', async () => {
  cookie = '';
  await call('POST', '/auth/login', reader);
  const created = await call('POST', `/projects/${projectId}/files`, { name: 'viewer.pdf' });
  assert.equal(created.status, 403, 'a viewer may look, not write');
});

/* ------------------------------------------------------------------
   Settings and connections
   ------------------------------------------------------------------ */
test('the settings are kept for the account', async () => {
  cookie = '';
  await call('POST', '/auth/login', owner);

  const before = await call('GET', '/settings');
  assert.equal(before.status, 200);
  assert.equal(before.data.preferences.theme, 'light');
  assert.equal(before.data.preferences.week_start, 1);

  const saved = await call('PATCH', '/settings', {
    theme: 'dark', week_start: 0, density: 'compact', notifications: { assign: false }
  });
  assert.equal(saved.status, 200);
  assert.equal(saved.data.preferences.theme, 'dark');
  assert.equal(saved.data.preferences.week_start, 0);
  assert.equal(saved.data.preferences.notifications.assign, false);

  // The settings follow the person to another session.
  await call('POST', '/auth/logout');
  await call('POST', '/auth/login', owner);
  const after = await call('GET', '/settings');
  assert.equal(after.data.preferences.theme, 'dark', 'the setting was kept');
  assert.equal(after.data.preferences.density, 'compact');
});

test('a connected account never gives its token back', async () => {
  cookie = '';
  await call('POST', '/auth/login', owner);

  const saved = await call('POST', '/connections', {
    provider: 'drive', account: 'team@protask.space', access_token: 'secret-token', refresh_token: 'other-secret'
  });
  assert.equal(saved.status, 201);
  assert.equal(saved.data.connection.provider, 'drive');
  assert.equal(saved.data.connection.access_token, undefined, 'the token stays on the server');

  const listed = await call('GET', '/connections');
  assert.equal(listed.data.connections.length, 1);
  assert.equal(listed.data.connections[0].access_token, undefined);

  const removed = await call('DELETE', '/connections/drive');
  assert.equal(removed.status, 200);
  const after = await call('GET', '/connections');
  assert.equal(after.data.connections.length, 0);
});

test('an unknown provider is refused', async () => {
  const res = await call('POST', '/connections', { provider: 'myspace' });
  assert.equal(res.status, 400);
  assert.equal(res.data.error, 'invalid_provider');
});

/* ------------------------------------------------------------------
   Sessions
   ------------------------------------------------------------------ */
test('the sessions of the account can be seen and closed', async () => {
  cookie = '';
  await call('POST', '/auth/login', owner);

  const sessions = await call('GET', '/sessions');
  assert.equal(sessions.status, 200);
  assert.ok(sessions.data.sessions.length >= 1);
  assert.ok(sessions.data.sessions.some((s) => s.current), 'the session in use is marked');

  // Close another session.
  const other = sessions.data.sessions.find((s) => !s.current);
  if (other) {
    const closed = await call('DELETE', `/sessions/${other.id}`);
    assert.equal(closed.status, 200);
  }
});

/* ------------------------------------------------------------------
   Pages
   ------------------------------------------------------------------ */
test('a long list is cut in pages and says how many there are', async () => {
  cookie = '';
  await call('POST', '/auth/login', owner);

  for (let i = 0; i < 7; i++) {
    await call('POST', `/projects/${projectId}/tasks`, { title: `Paged task ${i}`, status: 'todo', priority: 'Low', label: 'Design' });
  }

  const first = await call('GET', `/projects/${projectId}/tasks?limit=3`);
  assert.equal(first.status, 200);
  assert.equal(first.data.tasks.length, 3);
  assert.equal(first.data.page.total, 7);
  assert.equal(first.data.page.hasMore, true);

  const second = await call('GET', `/projects/${projectId}/tasks?limit=3&offset=3`);
  assert.equal(second.data.tasks.length, 3);
  assert.equal(second.data.page.offset, 3);
  assert.equal(second.data.page.hasMore, true);

  const last = await call('GET', `/projects/${projectId}/tasks?limit=3&offset=6`);
  assert.equal(last.data.tasks.length, 1);
  assert.equal(last.data.page.hasMore, false);

  // The pages do not repeat the same task.
  const ids = new Set([...first.data.tasks, ...second.data.tasks, ...last.data.tasks].map((t) => t.id));
  assert.equal(ids.size, 7);
});

/* ------------------------------------------------------------------
   Idempotency
   ------------------------------------------------------------------ */
test('the same request with the same key is only done once', async () => {
  cookie = '';
  await call('POST', '/auth/login', owner);

  const key = 'test-key-' + Date.now();
  const first = await call('POST', `/projects/${projectId}/tasks`, { title: 'Only once', status: 'todo', priority: 'Low', label: 'Design' }, { 'Idempotency-Key': key });
  assert.equal(first.status, 201);

  const second = await call('POST', `/projects/${projectId}/tasks`, { title: 'Only once', status: 'todo', priority: 'Low', label: 'Design' }, { 'Idempotency-Key': key });
  assert.equal(second.status, 201);
  assert.equal(second.data.task.id, first.data.task.id, 'the same task comes back');
  assert.equal(second.headers.get('idempotent-replay'), 'true');

  const listed = await call('GET', `/projects/${projectId}/tasks?q=Only once`);
  assert.equal(listed.data.tasks.length, 1, 'the task was created once');
});

/* ------------------------------------------------------------------
   The logs
   ------------------------------------------------------------------ */
test('every request writes one structured line', async () => {
  const lines = [];
  const original = process.stdout.write;
  process.stdout.write = (chunk, ...rest) => { lines.push(String(chunk)); return original.call(process.stdout, chunk, ...rest); };
  try {
    await call('GET', '/health');
    // The line is written when the answer is finished.
    await new Promise((r) => setTimeout(r, 150));
  } finally {
    process.stdout.write = original;
  }

  const written = lines.map((l) => { try { return JSON.parse(l); } catch { return null; } }).filter(Boolean);
  const request = written.find((l) => l.event === 'http.request' && l.path === '/api/health');
  assert.ok(request, 'the request was written to the log');
  assert.equal(request.method, 'GET');
  assert.equal(request.status, 200);
  assert.ok(request.requestId, 'the line carries the number of the request');
  assert.ok(request.time, 'the line carries the time');
});

test('every answer carries the number of the request', async () => {
  const res = await call('GET', '/health');
  assert.ok(res.headers.get('x-request-id'), 'the answer tells which request it was');
});

/* ------------------------------------------------------------------
   The errors
   ------------------------------------------------------------------ */
test('an unknown endpoint answers with the same shape as every error', async () => {
  const res = await call('GET', '/nothing-here');
  assert.equal(res.status, 404);
  assert.equal(res.data.error, 'not_found');
  assert.ok(res.data.message);
});

test('a request without a session is refused everywhere', async () => {
  const saved = cookie;
  cookie = '';
  const res = await call('GET', `/projects/${projectId}/files`);
  assert.equal(res.status, 401);
  assert.equal(res.data.error, 'not_authenticated');
  cookie = saved;
});
