// Metrics for the dashboard and the six report pages.
//
// Every number here is computed by the server with shared/rules.js, so
// the dashboard and the reports always show the same thing.
import express from 'express';
import { many, one } from '../db.js';
import { requireAuth } from '../auth.js';
import { requireProjectRole } from '../permissions.js';
import { projectReport, milestoneReport, projectTasks, weekStartOf, workloadFor } from '../metrics.js';
import rules from '../../../shared/rules.js';

export const router = express.Router();

/* ------------------------------------------------------------------
   GET /api/projects/:id/metrics?days=30
   ------------------------------------------------------------------ */
router.get('/projects/:id/metrics', requireAuth, async (req, res, next) => {
  try {
    await requireProjectRole(req.user.id, req.params.id, 'read');
    const report = await projectReport(req.params.id, { days: req.query.days });
    res.json(report);
  } catch (err) { next(err); }
});

/* ------------------------------------------------------------------
   GET /api/projects/:id/members/:userId/metrics
   ------------------------------------------------------------------ */
router.get('/projects/:id/members/:userId/metrics', requireAuth, async (req, res, next) => {
  try {
    await requireProjectRole(req.user.id, req.params.id, 'read');
    const today = rules.todayISO();
    const tasks = await projectTasks(req.params.id);
    const member = await one(
      `SELECT u.id, u.name, u.avatar_color FROM users u WHERE u.id = $1`,
      [req.params.userId]
    );
    if (!member) return res.status(404).json({ error: 'not_found' });

    const mine = tasks.filter((t) => t.assignee_id === member.id);
    const done = mine.filter((t) => t.status === 'done');
    const weekStart = weekStartOf(today, 1);
    const workload = workloadFor(tasks, [member], weekStart);

    res.json({
      member,
      period_days: Number(req.query.days) || 30,
      tasks_total: mine.length,
      tasks_done: done.length,
      tasks_open: mine.length - done.length,
      on_time_rate: (() => {
        const closed = done.filter((t) => t.due_date && t.completed_at);
        if (!closed.length) return 0;
        const onTime = closed.filter((t) => new Date(t.completed_at) <= new Date(t.due_date + 'T23:59:59Z'));
        return Math.round((onTime.length / closed.length) * 100);
      })(),
      average_cycle_days: (() => {
        const closed = done.filter((t) => t.created_at && t.completed_at);
        if (!closed.length) return 0;
        const total = closed.reduce((sum, t) => sum + rules.diffDays(t.created_at.slice(0, 10), t.completed_at.slice(0, 10)), 0);
        return Math.round((total / closed.length) * 10) / 10;
      })(),
      week_hours: workload[0] ? workload[0].hours : 0,
      week_start: weekStart
    });
  } catch (err) { next(err); }
});

/* ------------------------------------------------------------------
   GET /api/projects/:id/milestones
   ------------------------------------------------------------------ */
router.get('/projects/:id/milestones', requireAuth, async (req, res, next) => {
  try {
    await requireProjectRole(req.user.id, req.params.id, 'read');
    res.json({ milestones: await milestoneReport(req.params.id, rules.todayISO()) });
  } catch (err) { next(err); }
});

/* ------------------------------------------------------------------
   GET /api/projects/:id/sprints/:number
   ------------------------------------------------------------------ */
router.get('/projects/:id/sprints/:number', requireAuth, async (req, res, next) => {
  try {
    await requireProjectRole(req.user.id, req.params.id, 'read');
    const sprint = await one(
      'SELECT * FROM sprints WHERE project_id = $1 AND number = $2',
      [req.params.id, Number(req.params.number)]
    );
    if (!sprint) return res.status(404).json({ error: 'not_found' });

    const tasks = await many(
      `SELECT id, title, status, priority, assignee_id, due_date, completed_at, sprint_id
         FROM tasks WHERE sprint_id = $1 AND archived_at IS NULL ORDER BY created_at`,
      [sprint.id]
    );
    const scope = await many(
      'SELECT type, count, created_at FROM sprint_scope_changes WHERE sprint_id = $1 ORDER BY created_at',
      [sprint.id]
    );
    const remaining = tasks.filter((t) => t.status !== 'done').length;
    const totalDays = Math.max(1, rules.diffDays(sprint.starts_on, sprint.ends_on));

    res.json({
      sprint,
      tasks,
      scope_changes: scope,
      remaining,
      // The ideal burndown line, for the chart.
      ideal: Array.from({ length: totalDays + 1 }, (_, i) => Math.max(0, sprint.committed - Math.round(sprint.committed * i / totalDays)))
    });
  } catch (err) { next(err); }
});

export { router as metricsRouter };
