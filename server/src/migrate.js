// Migrations. Every file in db/migrations is applied once, in order, and
// recorded in schema_migrations. db/schema.sql is the first migration.
import fs from 'node:fs';
import path from 'node:path';
import { initDb, query, exec, dbDriver, closeDb } from './db.js';
import { ROOT } from './config.js';

const MIGRATIONS_DIR = path.join(ROOT, 'db', 'migrations');
const SCHEMA_FILE = path.join(ROOT, 'db', 'schema.sql');

async function appliedMigrations() {
  await exec(`CREATE TABLE IF NOT EXISTS schema_migrations (
    name text PRIMARY KEY,
    applied_at timestamptz NOT NULL DEFAULT now()
  )`);
  const { rows } = await query('SELECT name FROM schema_migrations ORDER BY name');
  return new Set(rows.map((r) => r.name));
}

async function run(options = {}) {
  // Only close the connection when this module runs as a command. When it
  // is imported, the caller keeps using the same connection.
  const close = options.close === true;
  const reset = process.argv.includes('--reset');
  await initDb();

  if (reset) {
    console.log('Dropping the public schema…');
    await exec('DROP SCHEMA public CASCADE; CREATE SCHEMA public;');
  }

  const done = await appliedMigrations();
  const files = [];

  // The base schema is migration 001.
  if (fs.existsSync(SCHEMA_FILE)) files.push({ name: '001_schema.sql', file: SCHEMA_FILE });
  if (fs.existsSync(MIGRATIONS_DIR)) {
    for (const f of fs.readdirSync(MIGRATIONS_DIR).sort()) {
      if (!f.endsWith('.sql')) continue;
      if (f === '001_schema.sql') continue;   // already handled by schema.sql
      files.push({ name: f, file: path.join(MIGRATIONS_DIR, f) });
    }
  }

  let count = 0;
  for (const m of files) {
    if (done.has(m.name)) {
      console.log(`· ${m.name} already applied`);
      continue;
    }
    const sql = fs.readFileSync(m.file, 'utf8');
    await exec(sql);
    await query('INSERT INTO schema_migrations (name) VALUES ($1)', [m.name]);
    console.log(`✓ ${m.name}`);
    count += 1;
  }

  console.log(`\n${count} migration(s) applied on ${dbDriver()}.`);
  if (close) await closeDb();
}

// Allow both "node src/migrate.js" and "import from a test".
if (process.argv[1] && process.argv[1].endsWith('migrate.js')) {
  run({ close: true }).catch((err) => {
    console.error(err);
    process.exit(1);
  });
}

export { run as migrate };
