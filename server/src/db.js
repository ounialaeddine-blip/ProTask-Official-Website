// Database access.
//
// Two drivers, one SQL:
//   * DATABASE_URL set  -> node-postgres against a real PostgreSQL server
//   * DATABASE_URL unset -> PGlite, PostgreSQL compiled to WebAssembly,
//                           running inside Node with no installation
//
// Everything else in the application only uses the small surface
// exported here: query(), one() and tx().

import fs from 'node:fs';
import path from 'node:path';
import { config, ROOT } from './config.js';

let driver = null;   // 'pg' | 'pglite'
let pool = null;     // node-postgres pool
let pglite = null;   // PGlite instance

export async function initDb() {
  if (driver) return driver;

  // The folder is read now, not when this file is loaded: a test can
  // point it at a throwaway database before the first call.
  const databaseUrl = process.env.DATABASE_URL || config.databaseUrl;
  const pglitePath = process.env.PGLITE_PATH || config.pglitePath;

  if (databaseUrl) {
    const { Pool } = await import('pg');
    pool = new Pool({ connectionString: databaseUrl, max: 10 });
    await pool.query('SELECT 1');
    driver = 'pg';
  } else {
    const { PGlite } = await import('@electric-sql/pglite');
    // The data folder is kept out of git.
    fs.mkdirSync(path.dirname(pglitePath), { recursive: true });
    pglite = new PGlite(pglitePath);
    await pglite.waitReady;
    driver = 'pglite';
  }

  // Keep a copy of the database inside the server folder, not in git.
  const ignore = path.join(ROOT, '.gitignore');
  if (!fs.existsSync(ignore)) {
    fs.writeFileSync(ignore, '.pgdata/\nnode_modules/\n.env\n');
  }
  return driver;
}

export function dbDriver() { return driver; }

// Run a query. Returns { rows, rowCount } in both drivers.
export async function query(text, params = []) {
  if (driver === 'pg') {
    const res = await pool.query(text, params);
    return { rows: res.rows, rowCount: res.rowCount };
  }
  const res = await pglite.query(text, params);
  return { rows: res.rows || [], rowCount: res.affectedRows ?? (res.rows || []).length };
}

// First row or null.
export async function one(text, params = []) {
  const { rows } = await query(text, params);
  return rows[0] || null;
}

// All rows.
export async function many(text, params = []) {
  const { rows } = await query(text, params);
  return rows;
}

// Run a statement that may contain several commands (migrations).
export async function exec(sql) {
  if (driver === 'pg') {
    await pool.query(sql);
    return;
  }
  await pglite.exec(sql);
}

// Run work inside a transaction. Rolls back if the function throws.
export async function tx(fn) {
  if (driver === 'pg') {
    const client = await pool.connect();
    try {
      await client.query('BEGIN');
      const result = await fn({
        query: async (text, params = []) => {
          const res = await client.query(text, params);
          return { rows: res.rows, rowCount: res.rowCount };
        },
        one: async (text, params = []) => (await client.query(text, params)).rows[0] || null,
        many: async (text, params = []) => (await client.query(text, params)).rows
      });
      await client.query('COMMIT');
      return result;
    } catch (err) {
      await client.query('ROLLBACK');
      throw err;
    } finally {
      client.release();
    }
  }

  // PGlite is a single connection, so the transaction is managed there.
  await pglite.exec('BEGIN');
  try {
    const result = await fn({
      query: async (text, params = []) => {
        const res = await pglite.query(text, params);
        return { rows: res.rows || [], rowCount: res.affectedRows ?? (res.rows || []).length };
      },
      one: async (text, params = []) => (await pglite.query(text, params)).rows[0] || null,
      many: async (text, params = []) => (await pglite.query(text, params)).rows || []
    });
    await pglite.exec('COMMIT');
    return result;
  } catch (err) {
    await pglite.exec('ROLLBACK');
    throw err;
  }
}

export async function closeDb() {
  if (driver === 'pg' && pool) await pool.end();
  if (driver === 'pglite' && pglite) await pglite.close();
  driver = null; pool = null; pglite = null;
}
