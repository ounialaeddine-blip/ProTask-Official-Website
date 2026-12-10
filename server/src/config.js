// Configuration. Everything is read from the environment, nothing is
// hard coded, and no secret ever reaches the browser.
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const here = path.dirname(fileURLToPath(import.meta.url));
export const ROOT = path.resolve(here, '..');

function int(value, fallback) {
  const n = Number.parseInt(value, 10);
  return Number.isFinite(n) ? n : fallback;
}

export const config = {
  port: int(process.env.PORT, 3000),
  host: process.env.HOST || '0.0.0.0',

  // When DATABASE_URL is set we use a real PostgreSQL server.
  // Without it we fall back to PGlite, which is PostgreSQL compiled to
  // WebAssembly and runs inside Node. The SQL is identical, so the team
  // can develop with no database installation at all.
  databaseUrl: process.env.DATABASE_URL || '',
  pglitePath: process.env.PGLITE_PATH || path.join(ROOT, '.pgdata'),

  // Serve the static prototype from the same origin as the API, so the
  // browser can call /api/* without any CORS setup.
  staticRoot: process.env.STATIC_ROOT || path.resolve(ROOT, '..'),

  sessionCookie: process.env.SESSION_COOKIE || 'protask_session',
  sessionDays: int(process.env.SESSION_DAYS, 30),
  secureCookies: process.env.SECURE_COOKIES === 'true',

  // In development the e-mail is written to the console instead of sent.
  mailTransport: process.env.MAIL_TRANSPORT || 'console',   // console | smtp
  mailFrom: process.env.MAIL_FROM || 'hello@protask.space',

  // Length of the verification and reset links.
  verifyTokenHours: int(process.env.VERIFY_TOKEN_HOURS, 24),
  resetTokenHours: int(process.env.RESET_TOKEN_HOURS, 1),

  // Invite links last seven days, as the settings screen promises.
  inviteDays: int(process.env.INVITE_DAYS, 7),

  // The level of the structured logs: debug | info | warn | error
  logLevel: process.env.LOG_LEVEL || 'info',

  // How long a request may take before it is written to the log as a
  // slow request.
  slowRequestMs: int(process.env.SLOW_REQUEST_MS, 1500),

  // Set true in production. Keeps the stack traces out of the responses.
  production: process.env.NODE_ENV === 'production'
};
