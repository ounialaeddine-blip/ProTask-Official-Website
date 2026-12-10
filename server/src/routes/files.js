// Files: the hub of the prototype becomes a real store.
//
// A file belongs to a project, so only the members of that project can
// see it. The bytes stay outside the database: only the name, the size
// and the storage key are kept, so the database stays small.
import express from 'express';
import { many, one, query } from '../db.js';
import { requireAuth } from '../auth.js';
import { requireProjectRole } from '../permissions.js';
import { log } from '../log.js';

export const router = express.Router();

const KINDS = ['image', 'pdf', 'sheet', 'doc', 'video', 'fig'];
const SOURCES = ['protask', 'drive', 'dropbox'];

function shapeFile(f) {
  return {
    id: f.id,
    project_id: f.project_id,
    folder_id: f.folder_id,
    task_id: f.task_id,
    name: f.name,
    kind: f.kind,
    mime_type: f.mime_type,
    size_bytes: Number(f.size_bytes || 0),
    storage_key: f.storage_key,
    source: f.source,
    uploaded_by: f.uploaded_by,
    starred: Boolean(f.starred),
    trashed_at: f.trashed_at,
    created_at: f.created_at,
    updated_at: f.updated_at
  };
}

/* ------------------------------------------------------------------
   GET /api/projects/:projectId/files
   ------------------------------------------------------------------ */
router.get('/projects/:projectId/files', requireAuth, async (req, res, next) => {
  try {
    await requireProjectRole(req.user.id, req.params.projectId, 'read');

    const values = [req.params.projectId];
    let where = 'f.project_id = $1';

    // "all" shows everything, "trash" only what was removed.
    if (req.query.nav === 'trash') where += ' AND f.trashed_at IS NOT NULL';
    else if (req.query.nav !== 'all') where += ' AND f.trashed_at IS NULL';

    if (req.query.starred === '1') where += ' AND f.starred';
    if (req.query.task) { values.push(req.query.task); where += ` AND f.task_id = $${values.length}`; }
    if (req.query.folder) { values.push(req.query.folder); where += ` AND f.folder_id = $${values.length}`; }
    if (req.query.kind && req.query.kind !== 'all') { values.push(req.query.kind); where += ` AND f.kind = $${values.length}`; }
    if (req.query.source && req.query.source !== 'any') { values.push(req.query.source); where += ` AND f.source = $${values.length}`; }
    if (req.query.q) {
      values.push(`%${req.query.q}%`);
      where += ` AND f.name ILIKE $${values.length}`;
    }

    // The list is cut in pages, so a big project never sends everything
    // at once.
    const limit = Math.min(Number(req.query.limit) || 50, 200);
    const offset = Math.max(Number(req.query.offset) || 0, 0);
    values.push(limit, offset);

    const rows = await many(
      `SELECT f.* FROM files f WHERE ${where}
        ORDER BY f.created_at DESC
        LIMIT $${values.length - 1} OFFSET $${values.length}`,
      values
    );
    const total = await one(
      `SELECT count(*)::int AS n FROM files f WHERE ${where}`,
      values.slice(0, values.length - 2)
    );

    res.json({
      files: rows.map(shapeFile),
      page: { limit, offset, total: total.n, hasMore: offset + rows.length < total.n }
    });
  } catch (err) { next(err); }
});

/* ------------------------------------------------------------------
   GET /api/files/:id
   ------------------------------------------------------------------ */
router.get('/files/:id', requireAuth, async (req, res, next) => {
  try {
    const file = await one('SELECT * FROM files WHERE id = $1', [req.params.id]);
    if (!file) return res.status(404).json({ error: 'not_found', message: 'This file does not exist.' });
    await requireProjectRole(req.user.id, file.project_id, 'read');
    res.json({ file: shapeFile(file) });
  } catch (err) { next(err); }
});

/* ------------------------------------------------------------------
   POST /api/projects/:projectId/files
   The file itself is described by its name, its size and its type. The
   bytes are read by the storage service, which is configured apart.
   ------------------------------------------------------------------ */
router.post('/projects/:projectId/files', requireAuth, async (req, res, next) => {
  try {
    await requireProjectRole(req.user.id, req.params.projectId, 'write');

    const name = String(req.body.name || '').trim();
    if (!name) return res.status(400).json({ error: 'missing_fields', message: 'The file needs a name.' });

    const kind = KINDS.includes(req.body.kind) ? req.body.kind : 'doc';
    const source = SOURCES.includes(req.body.source) ? req.body.source : 'protask';
    const size = Math.max(Number(req.body.size_bytes) || 0, 0);

    const file = await one(
      `INSERT INTO files (project_id, folder_id, task_id, name, kind, mime_type, size_bytes, storage_key, source, uploaded_by)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10) RETURNING *`,
      [
        req.params.projectId,
        req.body.folder_id || null,
        req.body.task_id || null,
        name, kind, req.body.mime_type || null, size,
        req.body.storage_key || null, source, req.user.id
      ]
    );

    log.info('file.uploaded', { fileId: file.id, projectId: req.params.projectId, userId: req.user.id });
    res.status(201).json({ file: shapeFile(file) });
  } catch (err) { next(err); }
});

/* ------------------------------------------------------------------
   PATCH /api/files/:id  (rename, move, star)
   ------------------------------------------------------------------ */
router.patch('/files/:id', requireAuth, async (req, res, next) => {
  try {
    const file = await one('SELECT * FROM files WHERE id = $1', [req.params.id]);
    if (!file) return res.status(404).json({ error: 'not_found' });
    await requireProjectRole(req.user.id, file.project_id, 'write');

    const fields = [];
    const values = [];
    const set = (column, value) => { values.push(value); fields.push(`${column} = $${values.length}`); };

    if (req.body.name !== undefined) set('name', String(req.body.name).trim() || file.name);
    if (req.body.kind !== undefined && KINDS.includes(req.body.kind)) set('kind', req.body.kind);
    if (req.body.folder_id !== undefined) set('folder_id', req.body.folder_id || null);
    if (req.body.task_id !== undefined) set('task_id', req.body.task_id || null);
    if (req.body.starred !== undefined) set('starred', Boolean(req.body.starred));
    if (req.body.trashed !== undefined) set('trashed_at', req.body.trashed ? new Date().toISOString() : null);

    if (!fields.length) return res.json({ file: shapeFile(file) });

    values.push(file.id);
    const updated = await one(
      `UPDATE files SET ${fields.join(', ')}, updated_at = now() WHERE id = $${values.length} RETURNING *`,
      values
    );
    res.json({ file: shapeFile(updated) });
  } catch (err) { next(err); }
});

/* ------------------------------------------------------------------
   DELETE /api/files/:id  (the file goes to the trash)
   ------------------------------------------------------------------ */
router.delete('/files/:id', requireAuth, async (req, res, next) => {
  try {
    const file = await one('SELECT * FROM files WHERE id = $1', [req.params.id]);
    if (!file) return res.status(404).json({ error: 'not_found' });
    await requireProjectRole(req.user.id, file.project_id, 'write');

    if (req.query.purge === '1') {
      await query('DELETE FROM files WHERE id = $1', [file.id]);
      log.info('file.purged', { fileId: file.id, userId: req.user.id });
      return res.json({ ok: true, purged: true });
    }

    await query('UPDATE files SET trashed_at = now() WHERE id = $1', [file.id]);
    log.info('file.trashed', { fileId: file.id, userId: req.user.id });
    res.json({ ok: true, trashed: true });
  } catch (err) { next(err); }
});

/* ------------------------------------------------------------------
   The folders of a project
   ------------------------------------------------------------------ */
router.get('/projects/:projectId/folders', requireAuth, async (req, res, next) => {
  try {
    await requireProjectRole(req.user.id, req.params.projectId, 'read');
    const folders = await many(
      'SELECT id, project_id, name, created_at FROM folders WHERE project_id = $1 ORDER BY name',
      [req.params.projectId]
    );
    res.json({ folders });
  } catch (err) { next(err); }
});

router.post('/projects/:projectId/folders', requireAuth, async (req, res, next) => {
  try {
    await requireProjectRole(req.user.id, req.params.projectId, 'write');
    const name = String(req.body.name || '').trim();
    if (!name) return res.status(400).json({ error: 'missing_fields', message: 'The folder needs a name.' });
    const folder = await one(
      `INSERT INTO folders (project_id, name) VALUES ($1,$2)
       ON CONFLICT (project_id, name) DO UPDATE SET name = EXCLUDED.name RETURNING *`,
      [req.params.projectId, name]
    );
    res.status(201).json({ folder });
  } catch (err) { next(err); }
});
