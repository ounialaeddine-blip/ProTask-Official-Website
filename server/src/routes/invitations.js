// Invitations.
//
// A project owner sends an invitation. The person who receives it either
// opens the link or types the code in the onboarding, and they become a
// member of the project with the role the invitation carries.
import crypto from 'node:crypto';
import express from 'express';
import { one, query, many } from '../db.js';
import { requireAuth } from '../auth.js';
import { log } from '../log.js';

export const router = express.Router();

/* ------------------------------------------------------------------
   Finding an invitation from the code that was sent.
   The code may be the whole link, or only the part after the token.
   ------------------------------------------------------------------ */
function tokenOf(code) {
  const raw = String(code || '').trim();
  if (!raw) return null;
  const token = raw.includes('token=')
    ? raw.split('token=').pop().split('&')[0]
    : raw;
  return crypto.createHash('sha256').update(token).digest('hex');
}

// The invitation, with the project it belongs to.
async function findInvite(hash) {
  return one(
    `SELECT i.*, p.name AS project_name, p.color AS project_color
       FROM invites i JOIN projects p ON p.id = i.project_id
      WHERE i.token_hash = $1`,
    [hash]
  );
}

// The reason why the invitation cannot be used, or null when it is fine.
function problemWith(invite, user) {
  if (!invite) return { status: 404, error: 'invalid_invite', message: 'This invitation is not valid.' };
  if (invite.revoked_at) return { status: 410, error: 'revoked_invite', message: 'This invitation was withdrawn.' };
  if (invite.accepted_at) return { status: 409, error: 'used_invite', message: 'This invitation was already used.' };
  if (new Date(invite.expires_at) < new Date()) {
    return { status: 410, error: 'expired_invite', message: 'This invitation has expired. Ask for a new one.' };
  }
  if (invite.email && invite.email.toLowerCase() !== user.email.toLowerCase()) {
    return { status: 403, error: 'invite_wrong_email', message: `This invitation was sent to ${invite.email}.` };
  }
  return null;
}

/* ------------------------------------------------------------------
   GET /api/invitations/preview?token=...
   What the invitation is about, without accepting it. The person sees
   the project and their role before they say yes.
   ------------------------------------------------------------------ */
router.get('/invitations/preview', requireAuth, async (req, res, next) => {
  try {
    const hash = tokenOf(req.query.token);
    if (!hash) {
      return res.status(400).json({ error: 'missing_code', message: 'Paste the invitation link or code.' });
    }

    const invite = await findInvite(hash);
    const problem = problemWith(invite, req.user);
    if (problem) return res.status(problem.status).json({ error: problem.error, message: problem.message });

    res.json({
      project: {
        id: invite.project_id,
        name: invite.project_name,
        color: invite.project_color,
        role: invite.role
      },
      expires_at: invite.expires_at
    });
  } catch (err) { next(err); }
});

/* ------------------------------------------------------------------
   POST /api/invitations/accept
   The code of the invitation, as it was sent.
   ------------------------------------------------------------------ */
router.post('/invitations/accept', requireAuth, async (req, res, next) => {
  try {
    const hash = tokenOf(req.body.code);
    if (!hash) {
      return res.status(400).json({ error: 'missing_code', message: 'Paste the invitation link or code.' });
    }

    const invite = await findInvite(hash);
    const problem = problemWith(invite, req.user);
    if (problem) return res.status(problem.status).json({ error: problem.error, message: problem.message });

    // The person joins the project with the role of the invitation.
    await query(
      `INSERT INTO project_members (project_id, user_id, role) VALUES ($1,$2,$3)
       ON CONFLICT (project_id, user_id) DO UPDATE SET role = EXCLUDED.role`,
      [invite.project_id, req.user.id, invite.role]
    );
    await query('UPDATE invites SET accepted_at = now() WHERE id = $1', [invite.id]);
    await query(
      `INSERT INTO activity_events (project_id, user_id, type, verb, object)
       VALUES ($1,$2,'member','joined the project',$3)`,
      [invite.project_id, req.user.id, invite.project_name]
    );

    const project = await one('SELECT * FROM projects WHERE id = $1', [invite.project_id]);
    log.info('invitation.accepted', {
      userId: req.user.id, projectId: invite.project_id, role: invite.role
    });

    res.json({
      ok: true,
      project: {
        id: project.id,
        name: project.name,
        color: project.color,
        role: invite.role
      }
    });
  } catch (err) { next(err); }
});

/* ------------------------------------------------------------------
   GET /api/invitations/pending
   The invitations that were sent to the person and are still waiting.
   ------------------------------------------------------------------ */
router.get('/invitations/pending', requireAuth, async (req, res, next) => {
  try {
    const rows = await many(
      `SELECT i.id, i.role, i.expires_at, p.id AS project_id, p.name AS project_name, p.color AS project_color
         FROM invites i JOIN projects p ON p.id = i.project_id
        WHERE i.email = $1 AND i.accepted_at IS NULL AND i.revoked_at IS NULL
          AND i.expires_at > now()
        ORDER BY i.created_at DESC`,
      [req.user.email]
    );
    res.json({ invitations: rows });
  } catch (err) { next(err); }
});
