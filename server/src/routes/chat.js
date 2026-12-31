// Chat: channels, messages, reactions, follow-ups and "make a task".
import express from 'express';
import { query, one, many } from '../db.js';
import { requireAuth } from '../auth.js';
import { requireProjectRole, roleFor, requireAssignee } from '../permissions.js';
import { toProject, toUser } from '../realtime.js';
import { shapeTask } from './tasks.js';

export const router = express.Router();

async function canSeeChannel(userId, channel) {
  if (!channel.is_private) return true;
  const member = await one(
    'SELECT 1 FROM channel_members WHERE channel_id = $1 AND user_id = $2',
    [channel.id, userId]
  );
  if (member) return true;
  if (channel.project_id) return Boolean(await roleFor(userId, channel.project_id));
  return false;
}

function shapeMessage(m, reactions) {
  return {
    id: m.id,
    channel_id: m.channel_id,
    user_id: m.user_id,
    name: m.name,
    avatar_color: m.avatar_color,
    body: m.body,
    parent_id: m.parent_id,
    kind: m.kind,
    task_id: m.task_id,
    file_id: m.file_id,
    created_at: m.created_at,
    reactions: reactions || []
  };
}

async function reactionsFor(messageIds) {
  if (!messageIds.length) return new Map();
  const rows = await many(
    `SELECT message_id, emoji, count(*)::int AS n, array_agg(user_id::text) AS users
       FROM reactions WHERE message_id = ANY($1::uuid[]) GROUP BY message_id, emoji`,
    [messageIds]
  );
  const map = new Map();
  for (const r of rows) {
    if (!map.has(r.message_id)) map.set(r.message_id, []);
    map.get(r.message_id).push({ emoji: r.emoji, count: r.n, users: r.users });
  }
  return map;
}

/* ------------------------------------------------------------------
   GET /api/projects/:projectId/channels
   ------------------------------------------------------------------ */
router.get('/projects/:projectId/channels', requireAuth, async (req, res, next) => {
  try {
    await requireProjectRole(req.user.id, req.params.projectId, 'read');
    const channels = await many(
      `SELECT c.*,
              (SELECT count(*) FROM messages m WHERE m.channel_id = c.id) AS messages_count,
              (SELECT max(created_at) FROM messages m WHERE m.channel_id = c.id) AS last_message_at
         FROM channels c
        WHERE c.project_id = $1 AND c.archived_at IS NULL
        ORDER BY c.pinned DESC, c.created_at`,
      [req.params.projectId]
    );
    res.json({ channels });
  } catch (err) { next(err); }
});

/* ------------------------------------------------------------------
   POST /api/projects/:projectId/channels
   ------------------------------------------------------------------ */
router.post('/projects/:projectId/channels', requireAuth, async (req, res, next) => {
  try {
    await requireProjectRole(req.user.id, req.params.projectId, 'write');
    const name = String(req.body.name || '').trim();
    if (!name) return res.status(400).json({ error: 'missing_name', message: 'Give the channel a name.' });

    const channel = await one(
      `INSERT INTO channels (project_id, name, description, is_private, created_by)
       VALUES ($1, $2, $3, $4, $5) RETURNING *`,
      [req.params.projectId, name.replace(/^#/, ''), req.body.description || null,
       req.body.is_private !== false, req.user.id]
    );
    await query('INSERT INTO channel_members (channel_id, user_id) VALUES ($1, $2)', [channel.id, req.user.id]);
    await query(
      `INSERT INTO activity_events (project_id, user_id, type, verb, object)
       VALUES ($1, $2, 'member', 'created the channel', $3)`,
      [req.params.projectId, req.user.id, channel.name]
    );
    toProject(req.params.projectId, 'channel:created', channel);
    res.status(201).json({ channel });
  } catch (err) { next(err); }
});

/* ------------------------------------------------------------------
   GET /api/channels/:id/messages
   ------------------------------------------------------------------ */
router.get('/channels/:id/messages', requireAuth, async (req, res, next) => {
  try {
    const channel = await one('SELECT * FROM channels WHERE id = $1', [req.params.id]);
    if (!channel) return res.status(404).json({ error: 'not_found' });
    if (!(await canSeeChannel(req.user.id, channel))) {
      return res.status(403).json({ error: 'forbidden', message: 'You are not a member of this channel.' });
    }
    const messages = await many(
      `SELECT m.*, u.name, u.avatar_color FROM messages m
         JOIN users u ON u.id = m.user_id
        WHERE m.channel_id = $1
        ORDER BY m.created_at
        LIMIT 200`,
      [req.params.id]
    );
    const reactions = await reactionsFor(messages.map((m) => m.id));
    res.json({
      channel,
      messages: messages.map((m) => shapeMessage(m, reactions.get(m.id)))
    });
  } catch (err) { next(err); }
});

/* ------------------------------------------------------------------
   POST /api/channels/:id/messages
   ------------------------------------------------------------------ */
router.post('/channels/:id/messages', requireAuth, async (req, res, next) => {
  try {
    const channel = await one('SELECT * FROM channels WHERE id = $1', [req.params.id]);
    if (!channel) return res.status(404).json({ error: 'not_found' });
    if (!(await canSeeChannel(req.user.id, channel))) {
      return res.status(403).json({ error: 'forbidden' });
    }
    const body = String(req.body.body || '').trim();
    if (!body) return res.status(400).json({ error: 'missing_body' });

    const kind = ['message', 'post', 'announcement'].includes(req.body.kind) ? req.body.kind : 'message';
    const message = await one(
      `INSERT INTO messages (channel_id, user_id, body, parent_id, kind, task_id)
       VALUES ($1, $2, $3, $4, $5, $6) RETURNING *`,
      [req.params.id, req.user.id, body, req.body.parent_id || null, kind, req.body.task_id || null]
    );

    // A mention creates a notification for the person named.
    const mentions = body.match(/@([\w.\-]+)/g) || [];
    for (const mention of mentions) {
      const handle = mention.slice(1);
      const user = await one('SELECT id FROM users WHERE lower(name) = lower($1)', [handle]);
      if (user && user.id !== req.user.id) {
        await query(
          `INSERT INTO notifications (user_id, type, text, source_id)
           VALUES ($1, 'mention', $2, $3)`,
          [user.id, `You were mentioned in #${channel.name}`, message.id]
        );
        toUser(user.id, 'notification', { type: 'mention', messageId: message.id, channelId: channel.id });
      }
    }

    toProject(channel.project_id, 'message:created', shapeMessage(message, []));
    res.status(201).json({ message: shapeMessage(message, []) });
  } catch (err) { next(err); }
});

/* ------------------------------------------------------------------
   POST /api/messages/:id/reactions
   ------------------------------------------------------------------ */
router.post('/messages/:id/reactions', requireAuth, async (req, res, next) => {
  try {
    const emoji = String(req.body.emoji || '').slice(0, 8);
    if (!emoji) return res.status(400).json({ error: 'missing_emoji' });
    const message = await one('SELECT * FROM messages WHERE id = $1', [req.params.id]);
    if (!message) return res.status(404).json({ error: 'not_found' });

    await query(
      'INSERT INTO reactions (message_id, user_id, emoji) VALUES ($1, $2, $3) ON CONFLICT DO NOTHING',
      [message.id, req.user.id, emoji]
    );
    const reactions = await many(
      'SELECT emoji, count(*)::int AS n FROM reactions WHERE message_id = $1 GROUP BY emoji',
      [message.id]
    );
    res.status(201).json({ reactions });
  } catch (err) { next(err); }
});

router.delete('/messages/:id/reactions/:emoji', requireAuth, async (req, res, next) => {
  try {
    await query(
      'DELETE FROM reactions WHERE message_id = $1 AND user_id = $2 AND emoji = $3',
      [req.params.id, req.user.id, req.params.emoji]
    );
    res.json({ ok: true });
  } catch (err) { next(err); }
});

/* ------------------------------------------------------------------
   Follow-ups: a message assigned to somebody
   ------------------------------------------------------------------ */
router.get('/followups', requireAuth, async (req, res, next) => {
  try {
    const rows = await many(
      `SELECT f.*, m.body, m.channel_id, c.name AS channel_name
         FROM followups f
         JOIN messages m ON m.id = f.message_id
         JOIN channels c ON c.id = m.channel_id
        WHERE f.user_id = $1
        ORDER BY f.created_at DESC`,
      [req.user.id]
    );
    res.json({ followups: rows });
  } catch (err) { next(err); }
});

router.post('/messages/:id/followups', requireAuth, async (req, res, next) => {
  try {
    const message = await one('SELECT * FROM messages WHERE id = $1', [req.params.id]);
    if (!message) return res.status(404).json({ error: 'not_found' });
    const followup = await one(
      'INSERT INTO followups (message_id, user_id) VALUES ($1, $2) RETURNING *',
      [message.id, req.user.id]
    );
    res.status(201).json({ followup });
  } catch (err) { next(err); }
});

/* ------------------------------------------------------------------
   POST /api/messages/:id/make-task
   Turns a message into a real task, carrying the project, the owner and
   the due date, as the audit asked.
   ------------------------------------------------------------------ */
router.post('/messages/:id/make-task', requireAuth, async (req, res, next) => {
  try {
    const message = await one(
      `SELECT m.*, c.project_id FROM messages m JOIN channels c ON c.id = m.channel_id WHERE m.id = $1`,
      [req.params.id]
    );
    if (!message) return res.status(404).json({ error: 'not_found' });
    if (!message.project_id) return res.status(400).json({ error: 'no_project' });
    await requireProjectRole(req.user.id, message.project_id, 'write');

    const title = String(req.body.title || message.body || '').slice(0, 200);
    await requireAssignee(req.body.assignee_id, message.project_id);
    const task = await one(
      `INSERT INTO tasks (project_id, title, status, priority, label, assignee_id, due_date, created_by)
       VALUES ($1, $2, 'todo', $3, $4, $5, $6, $7) RETURNING *`,
      [message.project_id, title, req.body.priority || 'Medium', req.body.label || 'Design',
       req.body.assignee_id || req.user.id, req.body.due_date || null, req.user.id]
    );
    await query('UPDATE messages SET task_id = $1 WHERE id = $2', [task.id, message.id]);
    await query(
      `INSERT INTO activity_events (project_id, user_id, type, verb, object)
       VALUES ($1, $2, 'task', 'created the task from a message', $3)`,
      [message.project_id, req.user.id, title]
    );
    toProject(message.project_id, 'task:created', shapeTask(task));
    res.status(201).json({ task: shapeTask(task) });
  } catch (err) { next(err); }
});

export { router as chatRouter };
