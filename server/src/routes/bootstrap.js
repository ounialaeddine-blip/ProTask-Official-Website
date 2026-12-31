// One call that returns everything the app needs to start.
//
// The prototype keeps one task list in the browser and every page reads
// it. The server does the same: this endpoint hydrates the whole
// workspace in a single request, so a page never has to guess.
import express from 'express';
import { many, one } from '../db.js';
import { requireAuth } from '../auth.js';
import { publicUser } from './auth.js';
import rules from '../../../shared/rules.js';

export const router = express.Router();

/* A date column always leaves the API as YYYY-MM-DD, and a time column
   as an ISO timestamp. The pages turn them back into offsets. */
function shapeTask(t) {
  return {
    id: t.id,
    project_id: t.project_id,
    title: t.title,
    description: t.description,
    status: t.status,
    priority: t.priority,
    label: t.label,
    assignee_id: t.assignee_id,
    due_date: rules.dateOnly(t.due_date),
    created_at: t.created_at,
    updated_at: t.updated_at,
    completed_at: t.completed_at,
    sprint_id: t.sprint_id,
    milestone_id: t.milestone_id,
    comments_count: Number(t.comments_count || 0),
    files_count: Number(t.files_count || 0)
  };
}

function shapePlannerItem(i) {
  return {
    id: i.id,
    project_id: i.project_id,
    task_id: i.task_id,
    kind: i.kind,
    title: i.title,
    on_date: rules.dateOnly(i.on_date),
    starts_at: i.starts_at,
    duration: Number(i.duration || 60),
    created_at: i.created_at
  };
}

function shapeFile(f) {
  return {
    id: f.id,
    project_id: f.project_id,
    task_id: f.task_id,
    channel_id: f.channel_id,
    name: f.name,
    kind: f.kind,
    size_bytes: f.size_bytes,
    storage_key: f.storage_key,
    uploaded_by: f.uploaded_by,
    created_at: f.created_at
  };
}

router.get('/bootstrap', requireAuth, async (req, res, next) => {
  try {
    const userId = req.user.id;

    const projects = await many(
      `SELECT p.*, pm.role FROM projects p
         JOIN project_members pm ON pm.project_id = p.id AND pm.user_id = $1
        WHERE p.deleted_at IS NULL ORDER BY p.created_at`,
      [userId]
    );
    const projectIds = projects.map((p) => p.id);

    if (!projectIds.length) {
      return res.json({
        user: publicUser(req.user),
        projects: [], members: [], teams: [], tasks: [], files: [],
        channels: [], messages: [], notifications: [], planner_items: [],
        requests: [], activity: []
      });
    }

    // Who belongs to which project: each page lists only those people.
    const memberships = await many(
      'SELECT project_id, user_id FROM project_members WHERE project_id = ANY($1::uuid[])',
      [projectIds]
    );
    for (const p of projects) {
      p.member_ids = memberships.filter((m) => m.project_id === p.id).map((m) => m.user_id);
    }

    const [members, teams, tasks, files, channels, notifications, plannerItems, requests, activity] = await Promise.all([
      many(
        `SELECT DISTINCT u.id, u.name, u.email, u.avatar_color, u.status, u.role_title
           FROM project_members pm JOIN users u ON u.id = pm.user_id
          WHERE pm.project_id = ANY($1::uuid[])`,
        [projectIds]
      ),
      many(
        `SELECT t.id, t.name, tm.user_id FROM teams t
           LEFT JOIN team_members tm ON tm.team_id = t.id
          WHERE t.workspace_id = $1`,
        [projects[0].workspace_id]
      ),
      many(
        `SELECT t.*,
                (SELECT count(*) FROM task_comments c WHERE c.task_id = t.id) AS comments_count,
                (SELECT count(*) FROM files f WHERE f.task_id = t.id AND f.trashed_at IS NULL) AS files_count
           FROM tasks t
          WHERE t.project_id = ANY($1::uuid[]) AND t.archived_at IS NULL
          ORDER BY t.created_at`,
        [projectIds]
      ),
      many(
        `SELECT f.* FROM files f
          WHERE f.project_id = ANY($1::uuid[]) AND f.trashed_at IS NULL`,
        [projectIds]
      ),
      many(
        `SELECT c.* FROM channels c
          WHERE c.project_id = ANY($1::uuid[]) AND c.archived_at IS NULL`,
        [projectIds]
      ),
      many(
        `SELECT id, type, text, source_id, read_at, created_at FROM notifications
          WHERE user_id = $1 ORDER BY created_at DESC LIMIT 100`,
        [userId]
      ),
      many(
        `SELECT * FROM planner_items
          WHERE user_id = $1 AND project_id = ANY($2::uuid[])
          ORDER BY on_date, starts_at`,
        [userId, projectIds]
      ),
      many(
        `SELECT r.id, r.sender_id, r.recipient_id, r.task_id, r.permission,
                r.proposed_on, r.note, r.status AS status, r.created_at,
                t.title, t.priority, t.label, t.status AS task_status, t.due_date,
                p.name AS project_name
           FROM requests r
           JOIN tasks t ON t.id = r.task_id
           JOIN projects p ON p.id = t.project_id
          WHERE r.sender_id = $1 OR r.recipient_id = $1
          ORDER BY r.created_at DESC`,
        [userId]
      ),
      many(
        `SELECT a.id, a.type, a.verb, a.object, a.meta, a.created_at,
                a.project_id, u.id AS user_id, u.name, u.avatar_color
           FROM activity_events a LEFT JOIN users u ON u.id = a.user_id
          WHERE a.project_id = ANY($1::uuid[])
          ORDER BY a.created_at DESC LIMIT 200`,
        [projectIds]
      )
    ]);

    // The messages of every channel the user can see.
    const messages = await many(
      `SELECT m.*, u.name, u.avatar_color FROM messages m
         JOIN users u ON u.id = m.user_id
         JOIN channels c ON c.id = m.channel_id
        WHERE c.project_id = ANY($1::uuid[])
        ORDER BY m.created_at LIMIT 500`,
      [projectIds]
    );

    const unread = await one(
      'SELECT count(*)::int AS n FROM notifications WHERE user_id = $1 AND read_at IS NULL',
      [userId]
    );

    const invites = await one(
      `SELECT count(*)::int AS n FROM invites i
         JOIN project_members pm ON pm.project_id = i.project_id AND pm.user_id = $1
        WHERE pm.role IN ('owner', 'admin') AND i.accepted_at IS NULL
          AND i.revoked_at IS NULL AND i.expires_at > now()`,
      [userId]
    );

    res.json({
      pending_invites: invites.n,
      user: publicUser(req.user),
      projects, members, teams,
      tasks: tasks.map(shapeTask),
      files: files.map(shapeFile),
      channels, messages,
      notifications, unread: unread.n,
      planner_items: plannerItems.map(shapePlannerItem),
      requests, activity
    });
  } catch (err) { next(err); }
});

export { router as bootstrapRouter };
