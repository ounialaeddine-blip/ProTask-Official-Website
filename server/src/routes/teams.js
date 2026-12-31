// Teams of a workspace. Only its owner or an admin can create or delete them.
import express from 'express';
import { query, one, many } from '../db.js';
import { requireAuth } from '../auth.js';

export const router = express.Router();

async function managedWorkspace(userId) {
  return one(
    `SELECT workspace_id FROM workspace_members
      WHERE user_id = $1 AND role IN ('owner', 'admin') ORDER BY created_at LIMIT 1`,
    [userId]
  );
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

router.post('/teams', requireAuth, async (req, res, next) => {
  try {
    const name = String(req.body.name || '').trim().slice(0, 80);
    if (!name) return res.status(400).json({ error: 'missing_name', message: 'Give the team a name.' });
    const space = await managedWorkspace(req.user.id);
    if (!space) return res.status(403).json({ error: 'forbidden', message: 'Create a project first. Only the workspace owner can add teams.' });

    const wanted = [...new Set([req.user.id, ...(Array.isArray(req.body.members) ? req.body.members : [])])];
    if (!wanted.every((id) => UUID.test(String(id)))) return res.status(400).json({ error: 'bad_member', message: 'Unknown team member.' });
    // Only people who already share a project of this workspace.
    const allowed = await many(
      `SELECT DISTINCT pm.user_id FROM project_members pm JOIN projects p ON p.id = pm.project_id
        WHERE p.workspace_id = $1 AND p.deleted_at IS NULL AND pm.user_id = ANY($2::uuid[])`,
      [space.workspace_id, wanted]
    );
    const ids = new Set([req.user.id, ...allowed.map((r) => r.user_id)]);
    if (!wanted.every((id) => ids.has(id))) return res.status(400).json({ error: 'bad_member', message: 'Invite the person to a project first.' });

    const team = await one('INSERT INTO teams (workspace_id, name) VALUES ($1, $2) RETURNING id, name', [space.workspace_id, name]);
    for (const id of wanted) await query('INSERT INTO team_members (team_id, user_id) VALUES ($1, $2)', [team.id, id]);
    res.status(201).json({ team });
  } catch (err) { next(err); }
});

router.delete('/teams/:id', requireAuth, async (req, res, next) => {
  try {
    const space = await managedWorkspace(req.user.id);
    if (!space || !UUID.test(req.params.id)) return res.status(403).json({ error: 'forbidden' });
    const gone = await many('DELETE FROM teams WHERE id = $1 AND workspace_id = $2 RETURNING id', [req.params.id, space.workspace_id]);
    if (!gone.length) return res.status(404).json({ error: 'not_found' });
    res.json({ ok: true });
  } catch (err) { next(err); }
});
