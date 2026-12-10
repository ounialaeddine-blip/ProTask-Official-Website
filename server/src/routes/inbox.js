// The inbox (notifications) and the activity log.
import express from 'express';
import { query, one, many } from '../db.js';
import { requireAuth } from '../auth.js';

export const router = express.Router();

/* ------------------------------------------------------------------
   GET /api/notifications
   ------------------------------------------------------------------ */
router.get('/notifications', requireAuth, async (req, res, next) => {
  try {
    const unreadOnly = req.query.unread === 'true';
    const rows = await many(
      `SELECT id, type, text, source_id, read_at, created_at
         FROM notifications
        WHERE user_id = $1 ${unreadOnly ? 'AND read_at IS NULL' : ''}
        ORDER BY created_at DESC LIMIT 100`,
      [req.user.id]
    );
    const unread = await one(
      'SELECT count(*)::int AS n FROM notifications WHERE user_id = $1 AND read_at IS NULL',
      [req.user.id]
    );
    res.json({ notifications: rows, unread: unread.n });
  } catch (err) { next(err); }
});

router.patch('/notifications/:id/read', requireAuth, async (req, res, next) => {
  try {
    await query(
      'UPDATE notifications SET read_at = now() WHERE id = $1 AND user_id = $2',
      [req.params.id, req.user.id]
    );
    res.json({ ok: true });
  } catch (err) { next(err); }
});

router.post('/notifications/read-all', requireAuth, async (req, res, next) => {
  try {
    await query('UPDATE notifications SET read_at = now() WHERE user_id = $1 AND read_at IS NULL', [req.user.id]);
    res.json({ ok: true });
  } catch (err) { next(err); }
});

/* ------------------------------------------------------------------
   GET /api/projects/:id/activity
   ------------------------------------------------------------------ */
router.get('/projects/:id/activity', requireAuth, async (req, res, next) => {
  try {
    const rows = await many(
      `SELECT a.id, a.type, a.verb, a.object, a.meta, a.created_at,
              u.id AS user_id, u.name, u.avatar_color
         FROM activity_events a
         LEFT JOIN users u ON u.id = a.user_id
        WHERE a.project_id = $1
        ORDER BY a.created_at DESC
        LIMIT $2`,
      [req.params.id, Number(req.query.limit) || 100]
    );
    res.json({ activity: rows });
  } catch (err) { next(err); }
});

/* ------------------------------------------------------------------
   GET /api/projects/:id/members/:userId/activity
   ------------------------------------------------------------------ */
router.get('/projects/:id/members/:userId/activity', requireAuth, async (req, res, next) => {
  try {
    const rows = await many(
      `SELECT a.id, a.type, a.verb, a.object, a.meta, a.created_at, u.id AS user_id, u.name, u.avatar_color
         FROM activity_events a LEFT JOIN users u ON u.id = a.user_id
        WHERE a.project_id = $1 AND a.user_id = $2
        ORDER BY a.created_at DESC LIMIT 100`,
      [req.params.id, req.params.userId]
    );
    res.json({ activity: rows });
  } catch (err) { next(err); }
});

export { router as inboxRouter };
