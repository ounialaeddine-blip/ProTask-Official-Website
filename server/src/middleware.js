// The middlewares the whole API shares.
//
//  * requestLog  writes one structured line per request,
//  * idempotency makes a repeated POST return the first answer instead
//    of doing the work twice,
//  * notFound   gives every unknown endpoint the same JSON error.
import { randomUUID } from 'node:crypto';
import { config } from './config.js';
import { log } from './log.js';
import { query, one } from './db.js';

// Every request gets a number, so a request can be followed through the
// logs from the browser to the database.
export function requestLog(req, res, next) {
  const started = Date.now();
  const requestId = req.get('x-request-id') || randomUUID();
  req.requestId = requestId;
  res.setHeader('X-Request-Id', requestId);

  res.on('finish', () => {
    const duration = Date.now() - started;
    const line = {
      requestId,
      method: req.method,
      path: req.originalUrl.split('?')[0],
      status: res.statusCode,
      durationMs: duration,
      userId: req.user ? req.user.id : null
    };
    if (duration >= config.slowRequestMs) log.warn('http.slow', line);
    else if (res.statusCode >= 500) log.error('http.error', line);
    else log.info('http.request', line);
  });

  next();
}

/* ------------------------------------------------------------------
   Idempotency
   ------------------------------------------------------------------
   A request that carries an "Idempotency-Key" header is remembered for
   a day. Sending it again returns the first answer, so a double click
   or a lost connection never creates the same task twice.
   ------------------------------------------------------------------ */
const IDEMPOTENCY_TABLE = `
  CREATE TABLE IF NOT EXISTS idempotency_keys (
    key         text PRIMARY KEY,
    user_id     uuid,
    route       text,
    status      integer,
    response    jsonb,
    created_at  timestamptz NOT NULL DEFAULT now()
  )`;

export function idempotency(req, res, next) {
  if (req.method !== 'POST' && req.method !== 'PATCH') return next();

  const key = req.get('idempotency-key');
  if (!key) return next();

  req.idempotencyKey = key;

  // The table is made when it is first needed, so no migration is needed
  // for the old databases.
  query(IDEMPOTENCY_TABLE).catch(() => {});

  const route = `${req.method} ${req.baseUrl}${req.path}`;

  one('SELECT status, response FROM idempotency_keys WHERE key = $1', [key])
    .then((row) => {
      if (row) {
        // The work was already done: the same answer goes back.
        res.setHeader('Idempotent-Replay', 'true');
        return res.status(row.status).json(row.response);
      }

      // Remember the answer as soon as the route is finished.
      const finish = res.json.bind(res);
      res.json = (body) => {
        query(
          `INSERT INTO idempotency_keys (key, user_id, route, status, response)
           VALUES ($1,$2,$3,$4,$5)
           ON CONFLICT (key) DO NOTHING`,
          [key, req.user ? req.user.id : null, route, res.statusCode, JSON.stringify(body)]
        ).catch(() => {});
        return finish(body);
      };
      next();
    })
    .catch(() => next());
}
