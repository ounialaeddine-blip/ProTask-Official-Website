// A throwaway server with a seeded database, for the tests that need
// the demo workspace.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import http from 'node:http';

import { initDb, closeDb } from '../src/db.js';
import { migrate } from '../src/migrate.js';
import { createApp } from '../src/index.js';
import { initRealtime } from '../src/realtime.js';
import { seed } from '../db/seed.js';

// The seed closes the database when it runs as a command, so it is
// called here through the same module the CLI uses.
async function seedDatabase() {
  const { one } = await import('../src/db.js');
  const existing = await one('SELECT count(*)::int AS n FROM users');
  if (existing.n > 0) return;
  await seed({ close: false });
}

// The seed calls closeDb() at the end, so the connection is opened again.
export async function startTestServer(t) {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'protask-bridge-'));
  const previous = process.env.PGLITE_PATH;
  const dataPath = path.join(tmp, 'db');
  // A test must never touch the database the development server uses.
  if (!dataPath.startsWith(os.tmpdir())) {
    throw new Error('The test database must live in a temporary folder.');
  }
  process.env.PGLITE_PATH = dataPath;
  process.env.MAIL_TRANSPORT = 'console';
  process.env.NODE_ENV = 'test';

  // A test that runs alone still gets its own database: the connection
  // from a previous test is closed first.
  await closeDb();
  await initDb();
  await migrate();
  await seedDatabase();

  const app = createApp();
  const server = http.createServer(app);
  initRealtime(server);
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const url = `http://127.0.0.1:${server.address().port}`;

  if (t && typeof t.after === 'function') {
    t.after(async () => {
      server.close();
      await closeDb();
      fs.rmSync(tmp, { recursive: true, force: true });
      if (previous === undefined) delete process.env.PGLITE_PATH;
      else process.env.PGLITE_PATH = previous;
    });
  }

  return { server, url, api: `${url}/api` };
}
