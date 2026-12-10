// The scheduled reports.
//
// The prototype kept the list of digests in the browser. Here every
// report schedule belongs to a project, so everybody who is a member
// sees the same list.
import express from 'express';
import { many, one } from '../db.js';
import { requireAuth } from '../auth.js';
import { requireProjectRole } from '../permissions.js';
import { log } from '../log.js';

export const router = express.Router();

const FREQUENCIES = ['daily', 'weekly', 'monthly'];
const FORMATS = ['pdf', 'csv', 'link'];

function shape(row) {
  return {
    id: row.id,
    project_id: row.project_id,
    report: row.report,
    frequency: row.frequency,
    format: row.format,
    recipients: row.recipients || [],
    send_at: row.send_at,
    send_day: row.send_day,
    next_run_at: row.next_run_at,
    created_at: row.created_at
  };
}

/* ------------------------------------------------------------------
   GET /api/projects/:projectId/report-schedules
   ------------------------------------------------------------------ */
router.get('/projects/:projectId/report-schedules', requireAuth, async (req, res, next) => {
  try {
    await requireProjectRole(req.user.id, req.params.projectId, 'read');
    const rows = await many(
      `SELECT * FROM report_schedules WHERE project_id = $1 ORDER BY created_at`,
      [req.params.projectId]
    );
    res.json({ schedules: rows.map(shape) });
  } catch (err) { next(err); }
});

/* ------------------------------------------------------------------
   POST /api/projects/:projectId/report-schedules
   ------------------------------------------------------------------ */
router.post('/projects/:projectId/report-schedules', requireAuth, async (req, res, next) => {
  try {
    await requireProjectRole(req.user.id, req.params.projectId, 'write');

    const report = String(req.body.report || '').trim();
    if (!report) return res.status(400).json({ error: 'missing_fields', message: 'The report needs a name.' });

    const frequency = FREQUENCIES.includes(req.body.frequency) ? req.body.frequency : 'weekly';
    const format = FORMATS.includes(req.body.format) ? req.body.format : 'pdf';
    const recipients = Array.isArray(req.body.recipients) ? req.body.recipients.slice(0, 50) : [];

    const row = await one(
      `INSERT INTO report_schedules (project_id, report, frequency, format, recipients, send_at, send_day, created_by)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8) RETURNING *`,
      [
        req.params.projectId, report, frequency, format, recipients,
        req.body.send_at || '09:00', Number(req.body.send_day) || 1, req.user.id
      ]
    );

    log.info('report.schedule.created', { userId: req.user.id, projectId: req.params.projectId, report });
    res.status(201).json({ schedule: shape(row) });
  } catch (err) { next(err); }
});

/* ------------------------------------------------------------------
   DELETE /api/report-schedules/:id
   ------------------------------------------------------------------ */
router.delete('/report-schedules/:id', requireAuth, async (req, res, next) => {
  try {
    const row = await one('SELECT * FROM report_schedules WHERE id = $1', [req.params.id]);
    if (!row) return res.status(404).json({ error: 'not_found' });
    await requireProjectRole(req.user.id, row.project_id, 'write');
    await one('DELETE FROM report_schedules WHERE id = $1 RETURNING id', [req.params.id]);
    log.info('report.schedule.deleted', { userId: req.user.id, id: row.id });
    res.json({ ok: true });
  } catch (err) { next(err); }
});
