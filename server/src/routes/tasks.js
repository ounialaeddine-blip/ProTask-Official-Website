// Tasks, comments and collaborators.
//
// Every write here also writes an activity event and, when it concerns
// somebody else, a notification. That is what keeps the activity log and
// the inbox from drifting away from the data.
import express from 'express';
import { query, one, many, tx } from '../db.js';
import { requireAuth } from '../auth.js';
import { requireProjectRole, requireAssignee } from '../permissions.js';
import { toProject, toUser } from '../realtime.js';
import rules from '../../../shared/rules.js';

export const router = express.Router();

const STATUSES = ['todo', 'progress', 'review', 'done'];
const PRIORITIES = ['High', 'Medium', 'Low'];

function shapeTask(t, extra = {}) {
  return {
    id: t.id,
    project_id: t.project_id,
    title: t.title,
    description: t.description,
    status: t.status,
    priority: t.priority,
    label: t.label,
    assignee_id: t.assignee_id,
    // A date column always leaves the API as YYYY-MM-DD.
    due_date: rules.dateOnly(t.due_date),
    created_at: t.created_at,
    updated_at: t.updated_at,
    completed_at: t.completed_at,
    sprint_id: t.sprint_id,
    milestone_id: t.milestone_id,
    comments_count: t.comments_count !== undefined ? Number(t.comments_count) : undefined,
    files_count: t.files_count !== undefined ? Number(t.files_count) : undefined,
    ...extra
  };
}

// The tasks of a project, with the counters the cards show.
//
// The list is cut in pages. A project with a thousand tasks never sends
// them all at once, and the client always knows how many there are.
async function listTasks(projectId, filters = {}) {
  const where = ['t.project_id = $1', 't.archived_at IS NULL'];
  const values = [projectId];
  if (filters.member) { values.push(filters.member); where.push(`t.assignee_id = $${values.length}`); }
  if (filters.status) { values.push(filters.status); where.push(`t.status = $${values.length}`); }
  if (filters.label) { values.push(filters.label); where.push(`t.label = $${values.length}`); }
  if (filters.sprint) { values.push(filters.sprint); where.push(`t.sprint_id = $${values.length}`); }
  if (filters.milestone) { values.push(filters.milestone); where.push(`t.milestone_id = $${values.length}`); }
  if (filters.q) { values.push(`%${filters.q}%`); where.push(`t.title ILIKE $${values.length}`); }

  const limit = Math.min(Number(filters.limit) || 100, 500);
  const offset = Math.max(Number(filters.offset) || 0, 0);

  const total = await one(
    `SELECT count(*)::int AS n FROM tasks t WHERE ${where.join(' AND ')}`,
    values
  );

  const rows = await many(
    `SELECT t.*,
            (SELECT count(*) FROM task_comments c WHERE c.task_id = t.id) AS comments_count,
            (SELECT count(*) FROM files f WHERE f.task_id = t.id AND f.trashed_at IS NULL) AS files_count
       FROM tasks t
      WHERE ${where.join(' AND ')}
      ORDER BY t.created_at
      LIMIT $${values.length + 1} OFFSET $${values.length + 2}`,
    [...values, limit, offset]
  );

  return {
    tasks: rows,
    page: { limit, offset, total: total.n, hasMore: offset + rows.length < total.n }
  };
}

/* ------------------------------------------------------------------
   GET /api/projects/:projectId/tasks
   ------------------------------------------------------------------ */
router.get('/projects/:projectId/tasks', requireAuth, async (req, res, next) => {
  try {
    await requireProjectRole(req.user.id, req.params.projectId, 'read');
    const { tasks, page } = await listTasks(req.params.projectId, req.query);
    res.json({ tasks: tasks.map((t) => shapeTask(t)), page });
  } catch (err) { next(err); }
});

/* ------------------------------------------------------------------
   GET /api/tasks/:id
   ------------------------------------------------------------------ */
router.get('/tasks/:id', requireAuth, async (req, res, next) => {
  try {
    const task = await one('SELECT * FROM tasks WHERE id = $1', [req.params.id]);
    if (!task) return res.status(404).json({ error: 'not_found' });
    await requireProjectRole(req.user.id, task.project_id, 'read');

    const comments = await many(
      `SELECT c.*, u.name, u.avatar_color FROM task_comments c
         JOIN users u ON u.id = c.user_id
        WHERE c.task_id = $1 ORDER BY c.created_at`,
      [task.id]
    );
    const collaborators = await many(
      `SELECT u.id, u.name, u.avatar_color FROM task_collaborators tc
         JOIN users u ON u.id = tc.user_id WHERE tc.task_id = $1`,
      [task.id]
    );
    const files = await many(
      'SELECT id, name, kind, size_bytes, source, created_at FROM files WHERE task_id = $1 AND trashed_at IS NULL',
      [task.id]
    );
    res.json({ task: shapeTask(task), comments, collaborators, files });
  } catch (err) { next(err); }
});

/* ------------------------------------------------------------------
   POST /api/projects/:projectId/tasks
   ------------------------------------------------------------------ */
router.post('/projects/:projectId/tasks', requireAuth, async (req, res, next) => {
  try {
    await requireProjectRole(req.user.id, req.params.projectId, 'write');
    const title = String(req.body.title || '').trim();
    if (!title) return res.status(400).json({ error: 'missing_title', message: 'Give the task a title.' });

    const status = STATUSES.includes(req.body.status) ? req.body.status : 'todo';
    const priority = PRIORITIES.includes(req.body.priority) ? req.body.priority : 'Medium';

    await requireAssignee(req.body.assignee_id, req.params.projectId);

    const task = await one(
      `INSERT INTO tasks (project_id, title, description, status, priority, label, assignee_id,
                          due_date, sprint_id, milestone_id, created_by, completed_at)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,
               CASE WHEN $4 = 'done' THEN now() ELSE NULL END)
       RETURNING *`,
      [
        req.params.projectId, title, req.body.description || null, status, priority,
        req.body.label || 'Design', req.body.assignee_id || null, req.body.due_date || null,
        req.body.sprint_id || null, req.body.milestone_id || null, req.user.id
      ]
    );

    await query(
      `INSERT INTO activity_events (project_id, user_id, type, verb, object)
       VALUES ($1, $2, 'task', 'created the task', $3)`,
      [req.params.projectId, req.user.id, title]
    );
    if (task.assignee_id && task.assignee_id !== req.user.id) {
      await query(
        `INSERT INTO notifications (user_id, type, text, source_id)
         VALUES ($1, 'assigned', $2, $3)`,
        [task.assignee_id, `A task was assigned to you: ${title}`, task.id]
      );
      toUser(task.assignee_id, 'notification', { type: 'assigned', taskId: task.id, text: title });
    }
    toProject(req.params.projectId, 'task:created', shapeTask(task));
    res.status(201).json({ task: shapeTask(task) });
  } catch (err) { next(err); }
});

/* ------------------------------------------------------------------
   PATCH /api/tasks/:id
   ------------------------------------------------------------------ */
router.patch('/tasks/:id', requireAuth, async (req, res, next) => {
  try {
    const before = await one('SELECT * FROM tasks WHERE id = $1', [req.params.id]);
    if (!before) return res.status(404).json({ error: 'not_found' });
    await requireProjectRole(req.user.id, before.project_id, 'write');

    if (req.body.assignee_id !== before.assignee_id) await requireAssignee(req.body.assignee_id, before.project_id);

    const fields = []; const values = [];
    const allowed = {
      title: 'title', description: 'description', label: 'label',
      assignee_id: 'assignee_id', due_date: 'due_date',
      sprint_id: 'sprint_id', milestone_id: 'milestone_id'
    };
    for (const [key, column] of Object.entries(allowed)) {
      if (req.body[key] !== undefined) { values.push(req.body[key]); fields.push(`${column} = $${values.length}`); }
    }
    if (req.body.status !== undefined) {
      if (!STATUSES.includes(req.body.status)) return res.status(400).json({ error: 'invalid_status' });
      values.push(req.body.status); fields.push(`status = $${values.length}`);
      // completed_at is set once, when the task is closed, and cleared when
      // it is reopened. The reports read it, so it has to be exact.
      fields.push(`completed_at = CASE WHEN $${values.length} = 'done' THEN COALESCE(completed_at, now()) ELSE NULL END`);
    }
    if (req.body.priority !== undefined) {
      if (!PRIORITIES.includes(req.body.priority)) return res.status(400).json({ error: 'invalid_priority' });
      values.push(req.body.priority); fields.push(`priority = $${values.length}`);
    }
    if (!fields.length) return res.json({ task: shapeTask(before) });

    values.push(req.params.id);
    const task = await one(
      `UPDATE tasks SET ${fields.join(', ')}, updated_at = now()
        WHERE id = $${values.length} RETURNING *`,
      values
    );

    if (req.body.status !== undefined && req.body.status !== before.status) {
      await query(
        `INSERT INTO activity_events (project_id, user_id, type, verb, object, meta)
         VALUES ($1, $2, 'status', $3, $4, $5)`,
        [before.project_id, req.user.id, 'changed the status of', before.title,
          JSON.stringify({ from: before.status, to: req.body.status })]
      );
    } else {
      await query(
        `INSERT INTO activity_events (project_id, user_id, type, verb, object)
         VALUES ($1, $2, 'task', 'updated the task', $3)`,
        [before.project_id, req.user.id, task.title]
      );
    }
    if (req.body.assignee_id && req.body.assignee_id !== before.assignee_id && req.body.assignee_id !== req.user.id) {
      await query(
        `INSERT INTO notifications (user_id, type, text, source_id)
         VALUES ($1, 'assigned', $2, $3)`,
        [req.body.assignee_id, `A task was assigned to you: ${task.title}`, task.id]
      );
    }
    toProject(before.project_id, 'task:updated', shapeTask(task));
    res.json({ task: shapeTask(task) });
  } catch (err) { next(err); }
});

/* ------------------------------------------------------------------
   DELETE /api/tasks/:id
   ------------------------------------------------------------------ */
router.delete('/tasks/:id', requireAuth, async (req, res, next) => {
  try {
    const task = await one('SELECT * FROM tasks WHERE id = $1', [req.params.id]);
    if (!task) return res.status(404).json({ error: 'not_found' });
    await requireProjectRole(req.user.id, task.project_id, 'write');

    // Planner items and requests that point at the task go with it.
    await tx(async (t) => {
      await t.query('DELETE FROM planner_items WHERE task_id = $1', [task.id]);
      await t.query('DELETE FROM requests WHERE task_id = $1', [task.id]);
      await t.query('UPDATE tasks SET archived_at = now() WHERE id = $1', [task.id]);
      await t.query(
        `INSERT INTO activity_events (project_id, user_id, type, verb, object)
         VALUES ($1, $2, 'task', 'deleted the task', $3)`,
        [task.project_id, req.user.id, task.title]
      );
    });
    toProject(task.project_id, 'task:deleted', { id: task.id });
    res.json({ ok: true });
  } catch (err) { next(err); }
});

/* ------------------------------------------------------------------
   Collaborators
   ------------------------------------------------------------------ */
router.post('/tasks/:id/collaborators', requireAuth, async (req, res, next) => {
  try {
    const task = await one('SELECT * FROM tasks WHERE id = $1', [req.params.id]);
    if (!task) return res.status(404).json({ error: 'not_found' });
    await requireProjectRole(req.user.id, task.project_id, 'write');
    const userId = req.body.user_id;
    if (!userId) return res.status(400).json({ error: 'missing_user' });
    await query(
      'INSERT INTO task_collaborators (task_id, user_id) VALUES ($1, $2) ON CONFLICT DO NOTHING',
      [task.id, userId]
    );
    res.status(201).json({ ok: true });
  } catch (err) { next(err); }
});

router.delete('/tasks/:id/collaborators/:userId', requireAuth, async (req, res, next) => {
  try {
    const task = await one('SELECT * FROM tasks WHERE id = $1', [req.params.id]);
    if (!task) return res.status(404).json({ error: 'not_found' });
    await requireProjectRole(req.user.id, task.project_id, 'write');
    await query('DELETE FROM task_collaborators WHERE task_id = $1 AND user_id = $2', [task.id, req.params.userId]);
    res.json({ ok: true });
  } catch (err) { next(err); }
});

/* ------------------------------------------------------------------
   Comments
   ------------------------------------------------------------------ */
router.post('/tasks/:id/comments', requireAuth, async (req, res, next) => {
  try {
    const task = await one('SELECT * FROM tasks WHERE id = $1', [req.params.id]);
    if (!task) return res.status(404).json({ error: 'not_found' });
    await requireProjectRole(req.user.id, task.project_id, 'comment');
    const body = String(req.body.body || '').trim();
    if (!body) return res.status(400).json({ error: 'missing_body' });

    const comment = await one(
      'INSERT INTO task_comments (task_id, user_id, body) VALUES ($1, $2, $3) RETURNING *',
      [task.id, req.user.id, body]
    );
    await query(
      `INSERT INTO activity_events (project_id, user_id, type, verb, object)
       VALUES ($1, $2, 'comment', 'commented on', $3)`,
      [task.project_id, req.user.id, task.title]
    );
    if (task.assignee_id && task.assignee_id !== req.user.id) {
      await query(
        `INSERT INTO notifications (user_id, type, text, source_id)
         VALUES ($1, 'comment', $2, $3)`,
        [task.assignee_id, `New comment on ${task.title}`, task.id]
      );
    }
    toProject(task.project_id, 'comment:created', { taskId: task.id, comment });
    res.status(201).json({ comment });
  } catch (err) { next(err); }
});

export { listTasks, shapeTask };
