// Metrics. The server owns every number the dashboard and the reports
// show, so the two can never disagree.
//
// The formulas live in shared/rules.js, the same file the browser uses.
import { many } from './db.js';
import rules from '../../shared/rules.js';

const TASK_COLUMNS = `
  id, project_id, title, description, status, priority, label,
  assignee_id, due_date, created_at, updated_at, completed_at,
  sprint_id, milestone_id, archived_at`;

// Every task of a project, including the ones the user cannot edit,
// because health and workload are project-wide facts.
export async function projectTasks(projectId) {
  return many(`SELECT ${TASK_COLUMNS} FROM tasks WHERE project_id = $1 AND archived_at IS NULL`, [projectId]);
}

export async function memberTasks(projectId, userId) {
  return many(
    `SELECT ${TASK_COLUMNS} FROM tasks
      WHERE project_id = $1 AND archived_at IS NULL AND assignee_id = $2`,
    [projectId, userId]
  );
}

export function healthFor(tasks, today) {
  return rules.healthScore(tasks, today || rules.todayISO());
}

// Weekly workload for every member of a project.
export function workloadFor(tasks, members, weekStart, workDays) {
  const days = workDays || [1, 2, 3, 4, 5];
  return members.map((m) => ({
    user_id: m.id,
    name: m.name,
    hours: rules.weekWorkload(tasks, m.id, weekStart, days),
    capacity: 40
  }));
}

// The Monday of the week that contains the given date.
export function weekStartOf(iso, weekStartDay) {
  const start = (weekStartDay === undefined ? 1 : weekStartDay);
  const dow = rules.weekday(iso);
  const offset = (dow - start + 7) % 7;
  return rules.addDays(iso, -offset);
}

// The report the Files and Reports screens ask for.
export async function projectReport(projectId, options = {}) {
  const today = options.today || rules.todayISO();
  const days = Number(options.days) || 30;
  const weekStart = weekStartOf(today, options.weekStartDay);

  const tasks = await projectTasks(projectId);
  const members = await many(
    `SELECT u.id, u.name, u.avatar_color FROM project_members pm
       JOIN users u ON u.id = pm.user_id
      WHERE pm.project_id = $1`,
    [projectId]
  );

  const health = healthFor(tasks, today);
  const open = tasks.filter((t) => t.status !== 'done');
  const done = tasks.filter((t) => t.status === 'done');

  const since = rules.addDays(today, -days);
  const recentDone = done.filter((t) => {
    const when = t.completed_at || t.updated_at;
    return when && new Date(when) >= new Date(since + 'T00:00:00Z');
  });

  const perDay = [];
  for (let i = 0; i < 7; i += 1) {
    const day = rules.addDays(today, -(6 - i));
    const completed = done.filter((t) => {
      const when = t.completed_at || t.updated_at;
      return when && new Date(when).toISOString().slice(0, 10) === day;
    }).length;
    const planned = tasks.filter((t) => t.due_date === day).length;
    perDay.push({ date: day, completed, planned });
  }

  return {
    project_id: projectId,
    period_days: days,
    generated_at: new Date().toISOString(),
    health: {
      score: health.score,
      state: health.state,
      overdue: health.overdue,
      at_risk: health.atRisk,
      open: health.open
    },
    counts: {
      total: tasks.length,
      open: open.length,
      done: done.length,
      completed_in_period: recentDone.length,
      overdue: health.overdue,
      at_risk: health.atRisk
    },
    completion_rate: tasks.length ? Math.round((done.length / tasks.length) * 100) : 0,
    on_time_rate: (() => {
      const closed = done.filter((t) => t.due_date && t.completed_at);
      if (!closed.length) return 0;
      const onTime = closed.filter((t) => new Date(t.completed_at) <= new Date(t.due_date + 'T23:59:59Z'));
      return Math.round((onTime.length / closed.length) * 100);
    })(),
    per_day: perDay,
    workload: workloadFor(tasks, members, weekStart, options.workDays),
    week_start: weekStart
  };
}

// Milestones with their progress, computed with the shared rule.
export async function milestoneReport(projectId, today) {
  const t = today || rules.todayISO();
  const list = await many(
    `SELECT id, name, owner_id, starts_on, due_on FROM milestones
      WHERE project_id = $1 ORDER BY due_on NULLS LAST`,
    [projectId]
  );
  const tasks = await projectTasks(projectId);
  return list.map((m) => {
    const progress = rules.milestoneProgress(tasks, m, t);
    return {
      id: m.id,
      name: m.name,
      owner_id: m.owner_id,
      starts_on: rules.dateOnly(m.starts_on),
      due_on: rules.dateOnly(m.due_on),
      progress: progress.pct,
      done: progress.done,
      total: progress.total,
      state: progress.state,
      days_late: progress.daysLate
    };
  });
}

export { rules };
