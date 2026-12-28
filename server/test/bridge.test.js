/* =====================================================================
   Tests for the browser bridge (js/api.js)
   =====================================================================
   The bridge is the piece that connects the 27 existing pages to the
   database. It is plain browser JavaScript, so the tests run it in a
   small fake browser: a window, a localStorage and a fetch that talks
   to the real server.
   ===================================================================== */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { startTestServer } from './helpers.js';

/* ------------------------------------------------------------------
   A very small browser: enough for the bridge to run.
   ------------------------------------------------------------------ */
function makeBrowser() {
  const store = new Map();
  const localStorage = {
    getItem: (k) => (store.has(k) ? store.get(k) : null),
    setItem: (k, v) => { store.set(k, String(v)); },
    removeItem: (k) => { store.delete(k); },
    key: (i) => Array.from(store.keys())[i] ?? null,
    get length() { return store.size; },
    _store: store
  };

  // The bridge patches Storage.prototype.setItem, so the fake needs a
  // real prototype with a working method.
  const Storage = { prototype: {} };
  Storage.prototype.setItem = function (k, v) { localStorage.setItem(k, v); };
  Storage.prototype.getItem = function (k) { return localStorage.getItem(k); };
  Storage.prototype.removeItem = function (k) { localStorage.removeItem(k); };

  const window = {
    localStorage,
    Storage,
    addEventListener: () => {},
    fetch: (...args) => globalThis.fetch(...args),
    location: { href: '', origin: 'http://localhost' },
    PROTASK_API_BASE: ''
  };

  return { window, localStorage, store };
}

const here = path.dirname(fileURLToPath(import.meta.url));

/* Load js/api.js into the fake browser. The shared rules come first,
   because the bridge uses them to turn dates into offsets and back. */
function loadBridge(browser) {
  const rules = fs.readFileSync(path.join(here, '..', '..', 'shared', 'rules.js'), 'utf8');
  const src = fs.readFileSync(path.join(here, '..', '..', 'js', 'api.js'), 'utf8');
  const fn = new Function(
    'window', 'self', 'document', 'localStorage', 'fetch', 'Storage', 'setTimeout', 'clearTimeout',
    `${rules}\n${src}\n;return window.ProTaskApi;`
  );
  // The bridge calls the global fetch, so it is looked up when the call
  // happens: that is how a test can point it at another server.
  return fn(
    browser.window, browser.window, {}, browser.localStorage,
    (...args) => browser.window.fetch(...args),
    browser.window.Storage, setTimeout, clearTimeout
  );
}

async function signedInBrowser(server) {
  const browser = makeBrowser();
  const api = loadBridge(browser);

  const res = await globalThis.fetch(`${server.url}/api/auth/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email: 'ala.eddine@gmail.com', password: 'protask-demo-2026' })
  });
  assert.equal(res.status, 200, 'the demo account signs in');
  const { token } = await res.json();

  // The bridge asks for "/api/...", so the address is completed here.
  browser.window.fetch = (url, opts) => {
    const full = String(url).startsWith('http') ? String(url) : new URL(url, server.url).toString();
    return globalThis.fetch(full, {
      ...opts,
      headers: { ...(opts && opts.headers), Authorization: `Bearer ${token}` }
    });
  };
  browser.window.PROTASK_API_BASE = `${server.url}/api`;

  return { browser, api, token };
}

/* ------------------------------------------------------------------
   Tests
   ------------------------------------------------------------------ */
test('bridge: the boot fills the localStorage the pages read', async (t) => {
  const server = await startTestServer(t);
  const { browser, api } = await signedInBrowser(server);

  const data = await api.boot();
  assert.ok(data, 'the bootstrap answered');
  assert.ok(api.online, 'the bridge knows it is online');
  assert.ok(data.user.email, 'the user came with the workspace');
  assert.equal(data.user.password_hash, undefined, 'the password never leaves the server');

  // The pages read these keys.
  const tasks = JSON.parse(browser.localStorage.getItem('protask.tasks.v2'));
  assert.ok(Array.isArray(tasks), 'the task list is in localStorage');
  assert.ok(tasks.length > 0, 'there are tasks');

  // Every task keeps the shape the pages expect.
  for (const task of tasks) {
    assert.equal(typeof task.title, 'string');
    assert.ok(['todo', 'progress', 'review', 'done'].includes(task.status), `status ${task.status}`);
    assert.equal(typeof task.due, 'number', 'the due date is an offset for the page');
    assert.equal(typeof task.p, 'string', 'the project is set');
  }

  // The projects came too, with the short ids the pages use in the URL.
  const projects = JSON.parse(browser.localStorage.getItem('protask.projects.v1'));
  assert.ok(projects.length > 0);
  assert.ok(projects.every((p) => /^p\d+$/.test(p.id)), 'the project ids are short');
});

test('bridge: a due date becomes a real calendar date on the server', async (t) => {
  const server = await startTestServer(t);
  const { browser, api } = await signedInBrowser(server);

  await api.boot();
  const projects = JSON.parse(browser.localStorage.getItem('protask.projects.v1'));

  // A task due in three days, as the page stores it.
  const created = await api.tasks.create(projects[0].id, {
    title: 'Bridge test task',
    status: 'todo',
    priority: 'High',
    label: 'Design',
    due: 3
  });
  assert.ok(created.task, 'the task was created');
  assert.match(created.task.due_date, /^\d{4}-\d{2}-\d{2}$/, 'a plain calendar date came back');

  // And the page can read it back.
  const listed = await api.tasks.list(projects[0].id);
  const found = listed.tasks.find((x) => x.id === created.task.id);
  assert.ok(found, 'the task is in the list');
  assert.equal(found.due_date, created.task.due_date, 'the same date on both sides');

  // The offset the page shows is the difference with today.
  const offset = Math.round(
    (new Date(found.due_date + 'T00:00:00Z') - new Date(new Date().toISOString().slice(0, 10) + 'T00:00:00Z')) / 86400000
  );
  assert.equal(offset, 3, 'three days from today');

  await api.tasks.remove(created.task.id);
});

test('bridge: a change made in the browser reaches the server', async (t) => {
  const server = await startTestServer(t);
  const { browser, api } = await signedInBrowser(server);

  await api.boot();
  const projects = JSON.parse(browser.localStorage.getItem('protask.projects.v1'));
  const tasks = JSON.parse(browser.localStorage.getItem('protask.tasks.v2'));

  // The page adds a task and saves the list, as app.js does.
  tasks.push({
    id: 'local-1', p: projects[0].id, title: 'Written in the browser',
    status: 'todo', priority: 'Medium', label: 'Design', who: null,
    due: 5, upd: 0, comments: 0, files: 0
  });
  browser.localStorage.setItem('protask.tasks.v2', JSON.stringify(tasks));

  await api.sync();
  await new Promise((r) => setTimeout(r, 200));

  const listed = await api.tasks.list(projects[0].id);
  const found = listed.tasks.find((x) => x.title === 'Written in the browser');
  assert.ok(found, 'the server has the task the browser wrote');
  assert.equal(
    found.due_date.slice(0, 10),
    new Date(Date.now() + 5 * 86400000).toISOString().slice(0, 10),
    'five days from today'
  );
});

test('bridge: the files of the database reach the Files page', async (t) => {
  const server = await startTestServer(t);
  const { browser, api } = await signedInBrowser(server);

  await api.boot();

  // The Files page reads the files from the dataset, not from the
  // browser, so the bridge fills it.
  const names = api.workspace.files.map((f) => f.name);
  assert.ok(names.length > 0, 'the database holds files');

  const stored = JSON.parse(browser.localStorage.getItem('protask.settings.v1') || 'null');
  assert.ok(stored === null || stored.profile, 'the settings store is still readable');
});

test('bridge: a profile saved in the browser reaches the account', async (t) => {
  const server = await startTestServer(t);
  const { browser, api, token } = await signedInBrowser(server);

  await api.boot();

  // The settings page saves the profile under its own key.
  browser.localStorage.setItem('protask.settings.v1', JSON.stringify({
    profile: { full: 'Ala Ouni', display: 'Ala', role: 'Project lead', loc: 'Tunis', bio: 'Engineering student.' },
    nt: { a: { assign: true }, e: { digest: 'mon9' } }
  }));

  await api.sync();
  await new Promise((r) => setTimeout(r, 400));

  const me = await globalThis.fetch(`${server.url}/api/auth/me`, {
    headers: { Authorization: `Bearer ${token}` }
  }).then((r) => r.json());

  assert.equal(me.user.name, 'Ala Ouni', 'the name is on the account');
  assert.equal(me.user.display_name, 'Ala');
  assert.equal(me.user.role_title, 'Project lead');
  assert.equal(me.user.location, 'Tunis');
});

test('bridge: without a server the pages keep working', async () => {
  const browser = makeBrowser();
  const api = loadBridge(browser);

  // No server: the boot fails quietly.
  browser.window.fetch = () => Promise.reject(new Error('offline'));
  const result = await api.boot();

  assert.equal(result, null, 'no data came');
  assert.equal(api.online, false, 'the bridge knows it is offline');
  assert.equal(api.booted, false);
});

/* ------------------------------------------------------------------
   Saving through localStorage, the way the pages really do it
   ------------------------------------------------------------------ */
const pageSave = (browser, key, value) =>
  browser.window.Storage.prototype.setItem.call(browser.localStorage, key, JSON.stringify(value));
const stored = (browser, key) => JSON.parse(browser.localStorage.getItem(key));
const settle = () => new Promise((r) => setTimeout(r, 900));

/* A reload: the same localStorage, a fresh copy of the bridge. */
function reload(old) {
  const browser = makeBrowser();
  old.browser.store.forEach((v, k) => browser.store.set(k, v));
  browser.window.fetch = old.browser.window.fetch;
  browser.window.PROTASK_API_BASE = old.browser.window.PROTASK_API_BASE;
  return { browser, api: loadBridge(browser) };
}

test('bridge: a task saved by a page is created, updated and deleted', async (t) => {
  const server = await startTestServer(t);
  let page = await signedInBrowser(server);
  await page.api.boot();

  const list = stored(page.browser, 'protask.tasks.v2');
  list.push({ id: 'n1', p: 'p1', title: 'Saved by a page', status: 'todo', priority: 'Medium',
    label: 'Design', who: null, due: 0, upd: 0, comments: 0, files: 0 });
  pageSave(page.browser, 'protask.tasks.v2', list);
  await settle();

  page = reload(page);
  await page.api.boot();
  let mine = stored(page.browser, 'protask.tasks.v2').filter((x) => x.title === 'Saved by a page');
  assert.equal(mine.length, 1, 'created once');
  assert.equal(mine[0].due, 0, 'a task due today keeps its date');

  const changed = stored(page.browser, 'protask.tasks.v2');
  changed.find((x) => x.id === mine[0].id).status = 'done';
  pageSave(page.browser, 'protask.tasks.v2', changed);
  await settle();

  page = reload(page);
  await page.api.boot();
  mine = stored(page.browser, 'protask.tasks.v2').filter((x) => x.title === 'Saved by a page');
  assert.equal(mine[0].status, 'done', 'the change was saved');

  const before = stored(page.browser, 'protask.tasks.v2');
  pageSave(page.browser, 'protask.tasks.v2', before.filter((x) => x.id !== mine[0].id));
  await settle();

  page = reload(page);
  await page.api.boot();
  const after = stored(page.browser, 'protask.tasks.v2');
  assert.equal(after.length, before.length - 1, 'only that task was deleted');
  assert.ok(!after.some((x) => x.title === 'Saved by a page'));
});

test('bridge: a chat message is kept once, also after reloads', async (t) => {
  const server = await startTestServer(t);
  let page = await signedInBrowser(server);
  await page.api.boot();

  const write = (id, text) => {
    const chat = stored(page.browser, 'protask.chat.v1');
    (chat.added['design-review'] ||= []).push({ id, who: 'ala', ts: Date.now(), text });
    chat.react[id] = { '👍': true };
    pageSave(page.browser, 'protask.chat.v1', chat);
  };
  const onServer = async (text) =>
    (await page.api.chat.messages('design-review')).messages.filter((m) => m.body === text).length;

  write('u1', 'First message');
  await settle();

  page = reload(page);
  await page.api.boot();
  const chat = stored(page.browser, 'protask.chat.v1');
  assert.deepEqual(chat.added['design-review'], [], 'no local copy is left');
  assert.ok(!('u1' in chat.react) && Object.keys(chat.react).length === 1, 'the reaction moved to the server id');

  write('u2', 'Second message');
  await settle();
  assert.equal(await onServer('First message'), 1, 'not sent a second time');
  assert.equal(await onServer('Second message'), 1);
});
