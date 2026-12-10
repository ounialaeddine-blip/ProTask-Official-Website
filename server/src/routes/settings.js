// Settings and connections.
//
// The prototype kept the profile, the notification preferences and the
// connected accounts in the browser. Here they belong to the account,
// so they follow the person to every device.
import express from 'express';
import { one, many, query } from '../db.js';
import { requireAuth } from '../auth.js';
import { log } from '../log.js';

export const router = express.Router();

const THEMES = ['light', 'dark', 'system'];
const DENSITIES = ['comfortable', 'compact'];

/* The preferences of a user, created the first time they are needed. */
async function preferences(userId) {
  let row = await one('SELECT * FROM user_preferences WHERE user_id = $1', [userId]);
  if (!row) {
    row = await one(
      'INSERT INTO user_preferences (user_id) VALUES ($1) RETURNING *',
      [userId]
    );
  }
  return row;
}

function shapePreferences(row) {
  return {
    language: row.language,
    theme: row.theme,
    week_start: row.week_start,
    work_start: row.work_start,
    work_end: row.work_end,
    work_days: row.work_days,
    density: row.density,
    notifications: row.notifications || {},
    digest: row.digest || {},
    updated_at: row.updated_at
  };
}

/* ------------------------------------------------------------------
   GET /api/settings
   ------------------------------------------------------------------ */
router.get('/settings', requireAuth, async (req, res, next) => {
  try {
    const row = await preferences(req.user.id);
    const connections = await many(
      `SELECT id, provider, account, status, options, created_at
         FROM connections WHERE user_id = $1 ORDER BY provider`,
      [req.user.id]
    );
    res.json({ preferences: shapePreferences(row), connections });
  } catch (err) { next(err); }
});

/* ------------------------------------------------------------------
   PATCH /api/settings
   ------------------------------------------------------------------ */
router.patch('/settings', requireAuth, async (req, res, next) => {
  try {
    await preferences(req.user.id);

    const fields = [];
    const values = [];
    const set = (column, value) => { values.push(value); fields.push(`${column} = $${values.length}`); };

    if (req.body.language !== undefined) set('language', String(req.body.language).slice(0, 8));
    if (req.body.theme !== undefined && THEMES.includes(req.body.theme)) set('theme', req.body.theme);
    if (req.body.week_start !== undefined) set('week_start', Number(req.body.week_start) ? 1 : 0);
    if (req.body.work_start !== undefined) set('work_start', String(req.body.work_start));
    if (req.body.work_end !== undefined) set('work_end', String(req.body.work_end));
    if (req.body.work_days !== undefined && Array.isArray(req.body.work_days)) {
      set('work_days', req.body.work_days.map(Number).filter((d) => d >= 0 && d <= 6));
    }
    if (req.body.density !== undefined && DENSITIES.includes(req.body.density)) set('density', req.body.density);
    if (req.body.notifications !== undefined) set('notifications', JSON.stringify(req.body.notifications || {}));
    if (req.body.digest !== undefined) set('digest', JSON.stringify(req.body.digest || {}));

    if (!fields.length) {
      const row = await preferences(req.user.id);
      return res.json({ preferences: shapePreferences(row) });
    }

    values.push(req.user.id);
    const row = await one(
      `UPDATE user_preferences SET ${fields.join(', ')}, updated_at = now()
        WHERE user_id = $${values.length} RETURNING *`,
      values
    );
    log.info('settings.updated', { userId: req.user.id, fields: fields.map((f) => f.split(' ')[0]) });
    res.json({ preferences: shapePreferences(row) });
  } catch (err) { next(err); }
});

/* ------------------------------------------------------------------
   The connected accounts: Google Drive and Dropbox
   ------------------------------------------------------------------ */
router.get('/connections', requireAuth, async (req, res, next) => {
  try {
    const rows = await many(
      `SELECT id, provider, account, status, options, created_at
         FROM connections WHERE user_id = $1 ORDER BY provider`,
      [req.user.id]
    );
    res.json({ connections: rows });
  } catch (err) { next(err); }
});

/**
 * A connection is a link to another service. The tokens never leave the
 * server: only the provider, the account and the options are given back
 * to the browser.
 */
router.post('/connections', requireAuth, async (req, res, next) => {
  try {
    const provider = req.body.provider;
    if (!['drive', 'dropbox'].includes(provider)) {
      return res.status(400).json({ error: 'invalid_provider', message: 'Only Drive and Dropbox are supported.' });
    }

    const row = await one(
      `INSERT INTO connections (user_id, provider, account, status, access_token, refresh_token, expires_at, options)
       VALUES ($1,$2,$3,'connected',$4,$5,$6,$7)
       ON CONFLICT (user_id, provider) DO UPDATE
         SET account = EXCLUDED.account,
             status = 'connected',
             access_token = EXCLUDED.access_token,
             refresh_token = EXCLUDED.refresh_token,
             expires_at = EXCLUDED.expires_at,
             options = EXCLUDED.options
       RETURNING id, provider, account, status, options, created_at`,
      [
        req.user.id, provider,
        req.body.account || null,
        req.body.access_token || null,
        req.body.refresh_token || null,
        req.body.expires_at || null,
        JSON.stringify(req.body.options || {})
      ]
    );

    log.info('connection.saved', { userId: req.user.id, provider });
    res.status(201).json({ connection: row });
  } catch (err) { next(err); }
});

router.delete('/connections/:provider', requireAuth, async (req, res, next) => {
  try {
    if (!['drive', 'dropbox'].includes(req.params.provider)) {
      return res.status(400).json({ error: 'invalid_provider' });
    }
    await query(
      'DELETE FROM connections WHERE user_id = $1 AND provider = $2',
      [req.user.id, req.params.provider]
    );
    log.info('connection.removed', { userId: req.user.id, provider: req.params.provider });
    res.json({ ok: true });
  } catch (err) { next(err); }
});

/* ------------------------------------------------------------------
   The sessions of the person: they can be closed from the settings
   screen, and the other sessions are closed at the same time.
   ------------------------------------------------------------------ */
router.get('/sessions', requireAuth, async (req, res, next) => {
  try {
    const rows = await many(
      `SELECT id, user_agent, ip, created_at, last_seen_at, revoked_at
         FROM sessions WHERE user_id = $1 ORDER BY last_seen_at DESC`,
      [req.user.id]
    );
    res.json({
      sessions: rows.map((s) => ({
        id: s.id,
        user_agent: s.user_agent,
        ip: s.ip,
        created_at: s.created_at,
        last_seen_at: s.last_seen_at,
        revoked_at: s.revoked_at,
        current: s.id === req.user.session_id
      }))
    });
  } catch (err) { next(err); }
});

router.delete('/sessions/:id', requireAuth, async (req, res, next) => {
  try {
    const session = await one('SELECT * FROM sessions WHERE id = $1 AND user_id = $2', [req.params.id, req.user.id]);
    if (!session) return res.status(404).json({ error: 'not_found' });
    await query('UPDATE sessions SET revoked_at = now() WHERE id = $1', [session.id]);
    log.info('session.revoked', { userId: req.user.id, sessionId: session.id });
    res.json({ ok: true });
  } catch (err) { next(err); }
});
