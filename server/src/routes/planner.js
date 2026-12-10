// The planner: scheduled items and shared-task requests.
//
// A shared task is a request. The recipient accepts or declines it, and
// may propose a different date. Acceptance adds it to their plan.
import express from 'express';
import { query, one, many } from '../db.js';
import { requireAuth } from '../auth.js';
import { requireProjectRole } from '../permissions.js';
import { toProject, toUser } from '../realtime.js';
import rules from '../../../shared/rules.js';

export const router = express.Router();

/* ------------------------------------------------------------------
   GET /api/projects/:projectId/planner-items
   ------------------------------------------------------------------ */
router.get('/projects/:projectId/planner-items', requireAuth, async (req, res, next) => {
  try {
    await requireProjectRole(req.user.id, req.params.projectId, 'read');
    const values = [req.params.projectId];
    let where = 'project_id = $1';
    if (req.query.user_id) { values.push(req.query.user_id); where += ` AND user_id = $${values.length}`; }
    if (req.query.from) { values.push(req.query.from); where += ` AND on_date >= $${values.length}`; }
    if (req.query.to) { values.push(req.query.to); where += ` AND on_date <= $${values.length}`; }

    const items = await many(
      `SELECT id, project_id, user_id, kind, title, task_id, on_date::text AS on_date, starts_at, duration,
              repeat_rule, video_link, created_at
         FROM planner_items WHERE ${where} ORDER BY on_date, starts_at`,
      values
    );
    res.json({ items });
  } catch (err) { next(err); }
});

/* ------------------------------------------------------------------
   POST /api/projects/:projectId/planner-items
   ------------------------------------------------------------------ */
router.post('/projects/:projectId/planner-items', requireAuth, async (req, res, next) => {
  try {
    await requireProjectRole(req.user.id, req.params.projectId, 'write');
    const kind = ['event', 'task', 'focus'].includes(req.body.kind) ? req.body.kind : 'event';
    const title = String(req.body.title || '').trim();
    const onDate = req.body.on_date;
    if (!title || !onDate) return res.status(400).json({ error: 'missing_fields' });

    // A real calendar date is required, never an offset.
    if (!rules.parseISO(onDate)) {
      return res.status(400).json({ error: 'invalid_date', message: 'Send a real date as YYYY-MM-DD.' });
    }
    const item = await one(
      `INSERT INTO planner_items (project_id, user_id, kind, title, task_id, on_date, starts_at, duration, repeat_rule, video_link)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10) RETURNING *`,
      [req.params.projectId, req.user.id, kind, title, req.body.task_id || null, onDate,
       req.body.starts_at || '09:00', Number(req.body.duration) || 60,
       req.body.repeat_rule || null, req.body.video_link || null]
    );
    toProject(req.params.projectId, 'planner:created', item);
    res.status(201).json({ item });
  } catch (err) { next(err); }
});

/* ------------------------------------------------------------------
   PATCH and DELETE /api/planner-items/:id
   ------------------------------------------------------------------ */
router.patch('/planner-items/:id', requireAuth, async (req, res, next) => {
  try {
    const item = await one('SELECT * FROM planner_items WHERE id = $1', [req.params.id]);
    if (!item) return res.status(404).json({ error: 'not_found' });
    await requireProjectRole(req.user.id, item.project_id, 'write');

    const fields = []; const values = [];
    for (const [key, column] of Object.entries({
      title: 'title', on_date: 'on_date', starts_at: 'starts_at',
      duration: 'duration', repeat_rule: 'repeat_rule', video_link: 'video_link'
    })) {
      if (req.body[key] !== undefined) { values.push(req.body[key]); fields.push(`${column} = $${values.length}`); }
    }
    if (!fields.length) return res.json({ item });
    values.push(req.params.id);
    const updated = await one(
      `UPDATE planner_items SET ${fields.join(', ')} WHERE id = $${values.length} RETURNING *`,
      values
    );
    toProject(item.project_id, 'planner:updated', updated);
    res.json({ item: updated });
  } catch (err) { next(err); }
});

router.delete('/planner-items/:id', requireAuth, async (req, res, next) => {
  try {
    const item = await one('SELECT * FROM planner_items WHERE id = $1', [req.params.id]);
    if (!item) return res.status(404).json({ error: 'not_found' });
    await requireProjectRole(req.user.id, item.project_id, 'write');
    await query('DELETE FROM planner_items WHERE id = $1', [req.params.id]);
    toProject(item.project_id, 'planner:deleted', { id: req.params.id });
    res.json({ ok: true });
  } catch (err) { next(err); }
});

/* ------------------------------------------------------------------
   POST /api/projects/:projectId/requests  — share a task
   ------------------------------------------------------------------ */
router.post('/projects/:projectId/requests', requireAuth, async (req, res, next) => {
  try {
    await requireProjectRole(req.user.id, req.params.projectId, 'write');
    const task = await one('SELECT * FROM tasks WHERE id = $1', [req.body.task_id]);
    if (!task) return res.status(404).json({ error: 'not_found' });

    const recipients = Array.isArray(req.body.recipients) ? req.body.recipients : [req.body.recipient_id].filter(Boolean);
    if (!recipients.length) return res.status(400).json({ error: 'missing_recipient' });

    const permission = ['edit', 'comment', 'view'].includes(req.body.permission) ? req.body.permission : 'edit';
    const created = [];
    for (const recipient of recipients) {
      const request = await one(
        `INSERT INTO requests (sender_id, recipient_id, task_id, permission, proposed_on, proposed_start, proposed_duration, note)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8) RETURNING *`,
        [req.user.id, recipient, task.id, permission,
         req.body.proposed_on || null, req.body.proposed_start || null,
         req.body.proposed_duration || null, req.body.note || null]
      );
      created.push(request);
      await query(
        `INSERT INTO notifications (user_id, type, text, source_id)
         VALUES ($1, 'request', $2, $3)`,
        [recipient, `A task was shared with you: ${task.title}`, request.id]
      );
      toUser(recipient, 'notification', { type: 'request', requestId: request.id, taskId: task.id });
    }
    res.status(201).json({ requests: created });
  } catch (err) { next(err); }
});

/* ------------------------------------------------------------------
   GET /api/requests  — the Shared with me screen
   ------------------------------------------------------------------ */
router.get('/requests', requireAuth, async (req, res, next) => {
  try {
    const box = req.query.box || 'received';
    const rows = await many(
      `SELECT r.id, r.sender_id, r.recipient_id, r.task_id, r.permission,
              r.proposed_on, r.note, r.status AS status, r.created_at, r.responded_at,
              t.title, t.priority, t.label, t.status AS task_status, t.due_date,
              p.name AS project_name,
              s.name AS sender_name, s.avatar_color AS sender_color
         FROM requests r
         JOIN tasks t ON t.id = r.task_id
         JOIN projects p ON p.id = t.project_id
         JOIN users s ON s.id = r.sender_id
        WHERE ${box === 'sent' ? 'r.sender_id = $1' : 'r.recipient_id = $1'}
        ORDER BY r.created_at DESC`,
      [req.user.id]
    );
    res.json({ requests: rows });
  } catch (err) { next(err); }
});

/* ------------------------------------------------------------------
   POST /api/requests/:id/accept  and  /decline
   ------------------------------------------------------------------ */
router.post('/requests/:id/accept', requireAuth, async (req, res, next) => {
  try {
    const request = await one('SELECT * FROM requests WHERE id = $1', [req.params.id]);
    if (!request) return res.status(404).json({ error: 'not_found' });
    if (request.recipient_id !== req.user.id) return res.status(403).json({ error: 'forbidden' });
    if (request.status !== 'pending') return res.status(400).json({ error: 'already_answered' });

    const task = await one('SELECT * FROM tasks WHERE id = $1', [request.task_id]);

    // Accepting adds the task to the recipient's plan and makes them a
    // collaborator with the permission the sender chose.
    if (request.proposed_on) {
      await query(
        `INSERT INTO planner_items (project_id, user_id, kind, title, task_id, on_date, starts_at, duration)
         VALUES ($1,$2,'task',$3,$4,$5,$6,$7)`,
        [task.project_id, req.user.id, task.title, task.id, request.proposed_on,
         request.proposed_start ? minutesToTime(request.proposed_start) : '09:00',
         request.proposed_duration || 60]
      );
    }
    await query(
      'INSERT INTO task_collaborators (task_id, user_id) VALUES ($1, $2) ON CONFLICT DO NOTHING',
      [task.id, req.user.id]
    );
    await query(
      `UPDATE requests SET status = 'accepted', responded_at = now() WHERE id = $1`,
      [request.id]
    );
    await query(
      `INSERT INTO notifications (user_id, type, text, source_id)
       VALUES ($1, 'request', $2, $3)`,
      [request.sender_id, `${req.user.name} accepted the task ${task.title}`, request.id]
    );
    toUser(request.sender_id, 'request:answered', { requestId: request.id, status: 'accepted' });
    res.json({ ok: true, status: 'accepted' });
  } catch (err) { next(err); }
});

router.post('/requests/:id/decline', requireAuth, async (req, res, next) => {
  try {
    const request = await one('SELECT * FROM requests WHERE id = $1', [req.params.id]);
    if (!request) return res.status(404).json({ error: 'not_found' });
    if (request.recipient_id !== req.user.id) return res.status(403).json({ error: 'forbidden' });
    if (request.status !== 'pending') return res.status(400).json({ error: 'already_answered' });

    const task = await one('SELECT t.* FROM tasks t WHERE t.id = $1', [request.task_id]);
    await query(`UPDATE requests SET status = 'declined', responded_at = now() WHERE id = $1`, [request.id]);
    await query(
      `INSERT INTO notifications (user_id, type, text, source_id)
       VALUES ($1, 'request', $2, $3)`,
      [request.sender_id, `${req.user.name} declined the task ${task.title}`, request.id]
    );
    await query(
      `INSERT INTO activity_events (project_id, user_id, type, verb, object)
       VALUES ($1, $2, 'task', 'declined the shared task', $3)`,
      [task.project_id, req.user.id, task.title]
    );
    toUser(request.sender_id, 'request:answered', { requestId: request.id, status: 'declined' });
    res.json({ ok: true, status: 'declined' });
  } catch (err) { next(err); }
});

function minutesToTime(minutes) {
  const m = Number(minutes) || 0;
  return String(Math.floor(m / 60)).padStart(2, '0') + ':' + String(m % 60).padStart(2, '0');
}

export { router as plannerRouter };
