// Authentication: password hashing, sessions and e-mail tokens.
//
// Passwords use scrypt from node:crypto, so there is no native module to
// compile and the hash format is stored in the same field:
//   scrypt$<N>$<r>$<p>$<salt>$<hash>
import crypto from 'node:crypto';
import { promisify } from 'node:util';
import { query, one } from './db.js';
import { config } from './config.js';

const scrypt = promisify(crypto.scrypt);

const SCRYPT = { N: 16384, r: 8, p: 1, keylen: 64 };

export async function hashPassword(password) {
  const salt = crypto.randomBytes(16);
  const key = await scrypt(password, salt, SCRYPT.keylen, {
    N: SCRYPT.N, r: SCRYPT.r, p: SCRYPT.p, maxmem: 64 * 1024 * 1024
  });
  return ['scrypt', SCRYPT.N, SCRYPT.r, SCRYPT.p, salt.toString('hex'), key.toString('hex')].join('$');
}

export async function verifyPassword(password, stored) {
  if (!stored) return false;
  const parts = String(stored).split('$');
  if (parts.length !== 6 || parts[0] !== 'scrypt') return false;
  const [, N, r, p, saltHex, hashHex] = parts;
  const salt = Buffer.from(saltHex, 'hex');
  const expected = Buffer.from(hashHex, 'hex');
  let key;
  try {
    key = await scrypt(password, salt, expected.length, {
      N: Number(N), r: Number(r), p: Number(p), maxmem: 64 * 1024 * 1024
    });
  } catch {
    return false;
  }
  return key.length === expected.length && crypto.timingSafeEqual(key, expected);
}

/* ------------------------------------------------------------------
   Sessions
   ------------------------------------------------------------------ */

function hashToken(token) {
  return crypto.createHash('sha256').update(token).digest('hex');
}

export async function createSession(userId, req) {
  const token = crypto.randomBytes(32).toString('base64url');
  await query(
    `INSERT INTO sessions (user_id, token_hash, user_agent, ip)
     VALUES ($1, $2, $3, $4)`,
    [userId, hashToken(token), (req && req.get('user-agent')) || null, (req && req.ip) || null]
  );
  return token;
}

export async function userForSession(token) {
  if (!token) return null;
  const row = await one(
    `SELECT u.*, s.id AS session_id
       FROM sessions s
       JOIN users u ON u.id = s.user_id
      WHERE s.token_hash = $1 AND s.revoked_at IS NULL AND u.deleted_at IS NULL`,
    [hashToken(token)]
  );
  if (!row) return null;
  await query('UPDATE sessions SET last_seen_at = now() WHERE id = $1', [row.session_id]);
  return row;
}

export async function revokeSession(token) {
  if (!token) return;
  await query('UPDATE sessions SET revoked_at = now() WHERE token_hash = $1', [hashToken(token)]);
}

// Used by the "sign out everywhere" button in Account and security.
export async function revokeAllSessions(userId, exceptToken) {
  if (exceptToken) {
    await query(
      `UPDATE sessions SET revoked_at = now()
        WHERE user_id = $1 AND token_hash <> $2 AND revoked_at IS NULL`,
      [userId, hashToken(exceptToken)]
    );
  } else {
    await query('UPDATE sessions SET revoked_at = now() WHERE user_id = $1 AND revoked_at IS NULL', [userId]);
  }
}

export async function listSessions(userId) {
  return (await query(
    `SELECT id, user_agent, ip, created_at, last_seen_at
       FROM sessions
      WHERE user_id = $1 AND revoked_at IS NULL
      ORDER BY last_seen_at DESC`,
    [userId]
  )).rows;
}

/* ------------------------------------------------------------------
   E-mail tokens: verification and password reset
   ------------------------------------------------------------------ */

export async function createEmailToken(userId, purpose) {
  const token = crypto.randomBytes(32).toString('base64url');
  const hours = purpose === 'verify' ? config.verifyTokenHours : config.resetTokenHours;
  await query(
    `INSERT INTO email_tokens (user_id, purpose, token_hash, expires_at)
     VALUES ($1, $2, $3, now() + ($4 || ' hours')::interval)`,
    [userId, purpose, hashToken(token), String(hours)]
  );
  return token;
}

export async function consumeEmailToken(token, purpose) {
  const row = await one(
    `SELECT * FROM email_tokens
      WHERE token_hash = $1 AND purpose = $2 AND used_at IS NULL AND expires_at > now()`,
    [hashToken(token), purpose]
  );
  if (!row) return null;
  await query('UPDATE email_tokens SET used_at = now() WHERE id = $1', [row.id]);
  return row;
}

/* ------------------------------------------------------------------
   Middleware
   ------------------------------------------------------------------ */

export function readToken(req) {
  const fromCookie = req.cookies && req.cookies[config.sessionCookie];
  if (fromCookie) return fromCookie;
  const header = req.get('authorization');
  if (header && header.startsWith('Bearer ')) return header.slice(7);
  return null;
}

// Attaches req.user when a valid session exists. Never rejects.
export async function attachUser(req, _res, next) {
  try {
    const token = readToken(req);
    req.sessionToken = token;
    req.user = token ? await userForSession(token) : null;
  } catch {
    req.user = null;
  }
  next();
}

// Rejects the request when there is no signed-in user.
export function requireAuth(req, res, next) {
  if (!req.user) {
    return res.status(401).json({ error: 'not_authenticated', message: 'Please sign in to continue.' });
  }
  next();
}

export function setSessionCookie(res, token) {
  res.cookie(config.sessionCookie, token, {
    httpOnly: true,
    sameSite: config.secureCookies ? 'none' : 'lax',
    secure: config.secureCookies,
    maxAge: config.sessionDays * 24 * 60 * 60 * 1000,
    path: '/'
  });
}

export function clearSessionCookie(res) {
  res.clearCookie(config.sessionCookie, { path: '/' });
}
