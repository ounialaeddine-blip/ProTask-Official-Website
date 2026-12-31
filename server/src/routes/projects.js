// Projects, members, invitations and board columns.
import crypto from 'node:crypto';
import express from 'express';
import { query, one, many } from '../db.js';
import { requireAuth } from '../auth.js';
import { requireProjectRole, roleFor, can } from '../permissions.js';
import { config } from '../config.js';
import { sendMail } from '../mail.js';
import { toProject } from '../realtime.js';

export const router = express.Router();

function shapeProject(p, role) {
  return {
    id: p.id,
    name: p.name,
    description: p.description,
    color: p.color,
    archived_at: p.archived_at,
    created_at: p.created_at,
    role: role || null
  };
}

/* ------------------------------------------------------------------
   GET /api/projects
   ------------------------------------------------------------------ */
router.get('/', requireAuth, async (req, res, next) => {
  try {
    const rows = await many(
      `SELECT p.*, pm.role
         FROM projects p
         JOIN project_members pm ON pm.project_id = p.id AND pm.user_id = $1
        WHERE p.deleted_at IS NULL
        ORDER BY p.created_at`,
      [req.user.id]
    );
    res.json({ projects: rows.map((p) => shapeProject(p, p.role)) });
  } catch (err) { next(err); }
});

/* ------------------------------------------------------------------
   POST /api/projects
   ------------------------------------------------------------------ */
router.post('/', requireAuth, async (req, res, next) => {
  try {
    const name = String(req.body.name || '').trim();
    if (!name) return res.status(400).json({ error: 'missing_name', message: 'Give the project a name.' });

    // The first project of a user creates their workspace.
    let workspaceId = await one(
      `SELECT wm.workspace_id FROM workspace_members wm
         JOIN workspaces w ON w.id = wm.workspace_id
        WHERE wm.user_id = $1 LIMIT 1`,
      [req.user.id]
    );
    const firstWorkspace = !workspaceId;
    if (!workspaceId) {
      const ws = await one('INSERT INTO workspaces (name) VALUES ($1) RETURNING id', [name]);
      await query('INSERT INTO workspace_members (workspace_id, user_id, role) VALUES ($1, $2, $3)', [ws.id, req.user.id, 'owner']);
      workspaceId = { workspace_id: ws.id };
    }

    const project = await one(
      `INSERT INTO projects (workspace_id, name, description, color, created_by)
       VALUES ($1, $2, $3, $4, $5) RETURNING *`,
      [workspaceId.workspace_id, name, req.body.description || null, req.body.color || '#6647f0', req.user.id]
    );
    await query(
      'INSERT INTO project_members (project_id, user_id, role) VALUES ($1, $2, $3)',
      [project.id, req.user.id, 'owner']
    );
    // The four default board columns, so the board is never empty.
    const columns = [
      ['todo', 'To do', '#8a8f9c', 0],
      ['progress', 'In progress', '#6647f0', 1],
      ['review', 'Review', '#a8650a', 2],
      ['done', 'Done', '#078d3b', 3]
    ];
    for (const [key, label, colour, position] of columns) {
      await query(
        'INSERT INTO board_columns (project_id, key, name, colour, position) VALUES ($1, $2, $3, $4, $5)',
        [project.id, key, label, colour, position]
      );
    }
    // The first project gets one channel, so the chat is usable at once.
    // Only the first: the pages identify a channel by its name.
    if (firstWorkspace) {
      await query(
        `INSERT INTO channels (project_id, name, description, pinned, created_by)
         VALUES ($1, 'general', 'Announcements and quick questions.', true, $2)`,
        [project.id, req.user.id]
      );
    }
    await query(
      `INSERT INTO activity_events (project_id, user_id, type, verb, object)
       VALUES ($1, $2, 'member', 'created the project', $3)`,
      [project.id, req.user.id, name]
    );

    res.status(201).json({ project: shapeProject(project, 'owner') });
  } catch (err) { next(err); }
});

/* ------------------------------------------------------------------
   GET /api/projects/:id
   ------------------------------------------------------------------ */
router.get('/:id', requireAuth, async (req, res, next) => {
  try {
    const role = await roleFor(req.user.id, req.params.id);
    if (!role) return res.status(403).json({ error: 'forbidden', message: 'You do not have access to this project.' });
    const project = await one('SELECT * FROM projects WHERE id = $1 AND deleted_at IS NULL', [req.params.id]);
    if (!project) return res.status(404).json({ error: 'not_found' });

    const members = await many(
      `SELECT u.id, u.name, u.email, u.avatar_color, u.status, pm.role, pm.created_at
         FROM project_members pm JOIN users u ON u.id = pm.user_id
        WHERE pm.project_id = $1 ORDER BY u.name`,
      [req.params.id]
    );
    const columns = await many(
      'SELECT id, key, name, colour, position FROM board_columns WHERE project_id = $1 ORDER BY position',
      [req.params.id]
    );
    res.json({ project: shapeProject(project, role), members, columns });
  } catch (err) { next(err); }
});

/* ------------------------------------------------------------------
   PATCH /api/projects/:id
   ------------------------------------------------------------------ */
router.patch('/:id', requireAuth, async (req, res, next) => {
  try {
    await requireProjectRole(req.user.id, req.params.id, 'write');
    const fields = []; const values = [];
    for (const [key, column] of Object.entries({ name: 'name', description: 'description', color: 'color' })) {
      if (req.body[key] !== undefined) { values.push(req.body[key]); fields.push(`${column} = $${values.length}`); }
    }
    if (!fields.length) return res.json({ ok: true });
    values.push(req.params.id);
    const row = await one(
      `UPDATE projects SET ${fields.join(', ')}, updated_at = now() WHERE id = $${values.length} RETURNING *`,
      values
    );
    res.json({ project: shapeProject(row) });
  } catch (err) { next(err); }
});

/* ------------------------------------------------------------------
   Members
   ------------------------------------------------------------------ */
router.post('/:id/members', requireAuth, async (req, res, next) => {
  try {
    await requireProjectRole(req.user.id, req.params.id, 'manage_members');
    const email = String(req.body.email || '').trim().toLowerCase();
    const role = req.body.role || 'member';
    if (!email) return res.status(400).json({ error: 'missing_email' });

    const user = await one('SELECT * FROM users WHERE lower(email) = $1 AND deleted_at IS NULL', [email]);
    if (!user) return res.status(404).json({ error: 'user_not_found', message: 'No account uses this e-mail address yet.' });

    await query(
      `INSERT INTO project_members (project_id, user_id, role) VALUES ($1, $2, $3)
       ON CONFLICT (project_id, user_id) DO UPDATE SET role = EXCLUDED.role`,
      [req.params.id, user.id, role]
    );
    await query(
      `INSERT INTO notifications (user_id, type, text, source_id)
       VALUES ($1, 'join', $2, $3)`,
      [user.id, `You were added to a project`, req.params.id]
    );
    await query(
      `INSERT INTO activity_events (project_id, user_id, type, verb, object)
       VALUES ($1, $2, 'member', 'added a member', $3)`,
      [req.params.id, req.user.id, user.name]
    );
    res.status(201).json({ ok: true, member: { id: user.id, name: user.name, email: user.email, role } });
  } catch (err) { next(err); }
});

router.patch('/:id/members/:userId', requireAuth, async (req, res, next) => {
  try {
    await requireProjectRole(req.user.id, req.params.id, 'manage_members');
    const role = req.body.role;
    if (!['owner', 'admin', 'member', 'viewer'].includes(role)) {
      return res.status(400).json({ error: 'invalid_role' });
    }
    await query('UPDATE project_members SET role = $1 WHERE project_id = $2 AND user_id = $3', [role, req.params.id, req.params.userId]);
    res.json({ ok: true });
  } catch (err) { next(err); }
});

router.delete('/:id/members/:userId', requireAuth, async (req, res, next) => {
  try {
    await requireProjectRole(req.user.id, req.params.id, 'manage_members');
    await query('DELETE FROM project_members WHERE project_id = $1 AND user_id = $2', [req.params.id, req.params.userId]);
    res.json({ ok: true });
  } catch (err) { next(err); }
});

/* ------------------------------------------------------------------
   Invitations: a link that lasts seven days and can be revoked
   ------------------------------------------------------------------ */
router.post('/:id/invites', requireAuth, async (req, res, next) => {
  try {
    await requireProjectRole(req.user.id, req.params.id, 'manage_members');
    const token = crypto.randomBytes(24).toString('base64url');
    const tokenHash = crypto.createHash('sha256').update(token).digest('hex');
    const role = req.body.role || 'member';
    if (!['admin', 'member', 'viewer'].includes(role)) return res.status(400).json({ error: 'bad_role', message: 'Choose member, admin or viewer.' });
    const email = req.body.email ? String(req.body.email).trim().toLowerCase() : null;

    const invite = await one(
      `INSERT INTO invites (email, project_id, role, token_hash, expires_at, created_by)
       VALUES ($1, $2, $3, $4, now() + ($5 || ' days')::interval, $6) RETURNING *`,
      [email, req.params.id, role, tokenHash, String(config.inviteDays), req.user.id]
    );

    if (email) {
      await sendMail({
        to: email,
        subject: 'You are invited to a ProTask project',
        text: `Join the project: ${config.publicUrl || 'http://localhost:3000'}/invite.html?token=${token}\n\nThe link expires in ${config.inviteDays} days.`
      });
    }
    res.status(201).json({
      invite: { id: invite.id, email, role, expires_at: invite.expires_at },
      // The raw token is returned once, so the client can copy the link.
      token
    });
  } catch (err) { next(err); }
});

router.get('/:id/invites', requireAuth, async (req, res, next) => {
  try {
    await requireProjectRole(req.user.id, req.params.id, 'manage_members');
    const invites = await many(
      `SELECT id, email, role, expires_at, accepted_at, revoked_at, created_at
         FROM invites WHERE project_id = $1 ORDER BY created_at DESC`,
      [req.params.id]
    );
    res.json({ invites });
  } catch (err) { next(err); }
});

router.delete('/:id/invites/:inviteId', requireAuth, async (req, res, next) => {
  try {
    await requireProjectRole(req.user.id, req.params.id, 'manage_members');
    await query('UPDATE invites SET revoked_at = now() WHERE id = $1 AND project_id = $2', [req.params.inviteId, req.params.id]);
    res.json({ ok: true });
  } catch (err) { next(err); }
});

/* ------------------------------------------------------------------
   Board columns
   ------------------------------------------------------------------ */
router.post('/:id/columns', requireAuth, async (req, res, next) => {
  try {
    await requireProjectRole(req.user.id, req.params.id, 'manage_columns');
    const name = String(req.body.name || '').trim();
    if (!name) return res.status(400).json({ error: 'missing_name' });
    const key = String(req.body.key || name).toLowerCase().replace(/[^a-z0-9]+/g, '-');
    const { rows } = await query('SELECT COALESCE(MAX(position), -1) + 1 AS pos FROM board_columns WHERE project_id = $1', [req.params.id]);
    const column = await one(
      'INSERT INTO board_columns (project_id, key, name, colour, position) VALUES ($1, $2, $3, $4, $5) RETURNING *',
      [req.params.id, key, name, req.body.colour || '#8a8f9c', rows[0].pos]
    );
    res.status(201).json({ column });
  } catch (err) { next(err); }
});

router.patch('/:id/columns/:columnId', requireAuth, async (req, res, next) => {
  try {
    await requireProjectRole(req.user.id, req.params.id, 'manage_columns');
    const fields = []; const values = [];
    for (const [key, column] of Object.entries({ name: 'name', colour: 'colour' })) {
      if (req.body[key] !== undefined) { values.push(req.body[key]); fields.push(`${column} = $${values.length}`); }
    }
    if (req.body.position !== undefined) { values.push(req.body.position); fields.push(`position = $${values.length}`); }
    if (!fields.length) return res.json({ ok: true });
    values.push(req.params.columnId, req.params.id);
    const column = await one(
      `UPDATE board_columns SET ${fields.join(', ')} WHERE id = $${values.length - 1} AND project_id = $${values.length} RETURNING *`,
      values
    );
    res.json({ column });
  } catch (err) { next(err); }
});

router.delete('/:id/columns/:columnId', requireAuth, async (req, res, next) => {
  try {
    await requireProjectRole(req.user.id, req.params.id, 'manage_columns');
    await query('DELETE FROM board_columns WHERE id = $1 AND project_id = $2', [req.params.columnId, req.params.id]);
    res.json({ ok: true });
  } catch (err) { next(err); }
});

/* ------------------------------------------------------------------
   Archive and delete
   ------------------------------------------------------------------ */
router.post('/:id/archive', requireAuth, async (req, res, next) => {
  try {
    await requireProjectRole(req.user.id, req.params.id, 'write');
    const row = await one('UPDATE projects SET archived_at = now() WHERE id = $1 RETURNING *', [req.params.id]);
    res.json({ project: shapeProject(row) });
  } catch (err) { next(err); }
});

router.delete('/:id', requireAuth, async (req, res, next) => {
  try {
    await requireProjectRole(req.user.id, req.params.id, 'delete_project');
    await query('UPDATE projects SET deleted_at = now(), archived_at = now() WHERE id = $1', [req.params.id]);
    toProject(req.params.id, 'project:deleted', { id: req.params.id });
    res.json({ ok: true });
  } catch (err) { next(err); }
});

export { shapeProject, can };
