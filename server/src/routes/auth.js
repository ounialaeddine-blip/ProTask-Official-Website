// Authentication routes.
import express from 'express';
import { query, one } from '../db.js';
import {
  hashPassword, verifyPassword, createSession, revokeSession, revokeAllSessions,
  createEmailToken, consumeEmailToken, requireAuth, setSessionCookie, clearSessionCookie
} from '../auth.js';
import { sendMail, verificationLink, resetLink } from '../mail.js';

export const router = express.Router();

// The CdC asks for at least twelve characters.
const MIN_PASSWORD = 12;

function emailOk(email) {
  return typeof email === 'string' && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim());
}

function publicUser(u) {
  if (!u) return null;
  return {
    id: u.id,
    email: u.email,
    name: u.name,
    display_name: u.display_name,
    role_title: u.role_title,
    field: u.field,
    organization: u.organization,
    location: u.location,
    bio: u.bio,
    avatar_color: u.avatar_color,
    avatar_url: u.avatar_url,
    status: u.status,
    verified: Boolean(u.verified_at),
    onboarding_done: u.onboarding_done,
    created_at: u.created_at
  };
}

/* ------------------------------------------------------------------
   POST /api/auth/register
   ------------------------------------------------------------------ */
router.post('/register', async (req, res, next) => {
  try {
    const email = String(req.body.email || '').trim().toLowerCase();
    const password = String(req.body.password || '');
    const name = String(req.body.name || '').trim();

    if (!emailOk(email)) return res.status(400).json({ error: 'invalid_email', message: 'Enter a valid e-mail address.' });
    if (password.length < MIN_PASSWORD) {
      return res.status(400).json({ error: 'weak_password', message: `Use at least ${MIN_PASSWORD} characters.` });
    }
    if (!name) return res.status(400).json({ error: 'missing_name', message: 'Enter your name.' });
    if (req.body.acceptedTerms === false) {
      return res.status(400).json({ error: 'terms_not_accepted', message: 'You must accept the terms of use.' });
    }

    const existing = await one('SELECT id FROM users WHERE lower(email) = $1', [email]);
    if (existing) {
      return res.status(409).json({ error: 'email_taken', message: 'An account already uses this e-mail address.' });
    }

    const hash = await hashPassword(password);
    const row = await one(
      `INSERT INTO users (email, password_hash, name, display_name, avatar_color)
       VALUES ($1, $2, $3, $4, $5) RETURNING *`,
      [email, hash, name, name.split(' ')[0], '#6647f0']
    );

    const token = await createEmailToken(row.id, 'verify');
    await sendMail({
      to: email,
      subject: 'Confirm your e-mail address',
      text: `Welcome to ProTask.\n\nConfirm your address: ${verificationLink(token)}\n\nThe link expires in 24 hours.`
    });

    // The new account is signed in at once, so the profile can be filled
    // in without asking for the password again.
    const session = await createSession(row.id, req);
    setSessionCookie(res, session);

    res.status(201).json({ user: publicUser(row), verificationSent: true, token: session });
  } catch (err) { next(err); }
});

/* ------------------------------------------------------------------
   POST /api/auth/login
   ------------------------------------------------------------------ */
router.post('/login', async (req, res, next) => {
  try {
    const email = String(req.body.email || '').trim().toLowerCase();
    const password = String(req.body.password || '');

    const user = await one('SELECT * FROM users WHERE lower(email) = $1 AND deleted_at IS NULL', [email]);
    const ok = user && (await verifyPassword(password, user.password_hash));

    if (!ok) {
      // The same answer whether the address exists or not.
      return res.status(401).json({ error: 'invalid_credentials', message: 'E-mail or password is incorrect.' });
    }

    const token = await createSession(user.id, req);
    setSessionCookie(res, token);
    res.json({ user: publicUser(user), token });
  } catch (err) { next(err); }
});

/* ------------------------------------------------------------------
   POST /api/auth/logout  and  POST /api/auth/logout-everywhere
   ------------------------------------------------------------------ */
router.post('/logout', async (req, res, next) => {
  try {
    await revokeSession(req.sessionToken);
    clearSessionCookie(res);
    res.json({ ok: true });
  } catch (err) { next(err); }
});

router.post('/logout-everywhere', requireAuth, async (req, res, next) => {
  try {
    await revokeAllSessions(req.user.id, req.sessionToken);
    res.json({ ok: true });
  } catch (err) { next(err); }
});

/* ------------------------------------------------------------------
   GET /api/auth/me
   ------------------------------------------------------------------ */
router.get('/me', async (req, res) => {
  if (!req.user) return res.status(401).json({ error: 'not_authenticated' });
  res.json({ user: publicUser(req.user) });
});

/* ------------------------------------------------------------------
   PATCH /api/auth/me   (the Profile screen)
   ------------------------------------------------------------------ */
router.patch('/me', requireAuth, async (req, res, next) => {
  try {
    const fields = [];
    const values = [];
    const allowed = {
      name: 'name', display_name: 'display_name', role_title: 'role_title',
      field: 'field', organization: 'organization', location: 'location',
      bio: 'bio', avatar_color: 'avatar_color', avatar_url: 'avatar_url'
    };
    for (const [key, column] of Object.entries(allowed)) {
      if (req.body[key] !== undefined) {
        values.push(req.body[key]);
        fields.push(`${column} = $${values.length}`);
      }
    }
    if (req.body.onboarding_done !== undefined) {
      values.push(Boolean(req.body.onboarding_done));
      fields.push(`onboarding_done = $${values.length}`);
    }
    if (!fields.length) return res.json({ user: publicUser(req.user) });

    values.push(req.user.id);
    const row = await one(
      `UPDATE users SET ${fields.join(', ')}, updated_at = now()
        WHERE id = $${values.length} RETURNING *`,
      values
    );
    res.json({ user: publicUser(row) });
  } catch (err) { next(err); }
});

/* ------------------------------------------------------------------
   POST /api/auth/change-password
   ------------------------------------------------------------------ */
router.post('/change-password', requireAuth, async (req, res, next) => {
  try {
    const current = String(req.body.currentPassword || '');
    const nextPassword = String(req.body.newPassword || '');
    if (nextPassword.length < MIN_PASSWORD) {
      return res.status(400).json({ error: 'weak_password', message: `Use at least ${MIN_PASSWORD} characters.` });
    }
    const ok = await verifyPassword(current, req.user.password_hash);
    if (!ok) return res.status(401).json({ error: 'invalid_password', message: 'Your current password is incorrect.' });

    const hash = await hashPassword(nextPassword);
    await query('UPDATE users SET password_hash = $1, updated_at = now() WHERE id = $2', [hash, req.user.id]);
    res.json({ ok: true });
  } catch (err) { next(err); }
});

/* ------------------------------------------------------------------
   POST /api/auth/forgot  and  POST /api/auth/reset
   ------------------------------------------------------------------ */
router.post('/forgot', async (req, res, next) => {
  try {
    const email = String(req.body.email || '').trim().toLowerCase();
    const user = await one('SELECT * FROM users WHERE lower(email) = $1 AND deleted_at IS NULL', [email]);
    // Always answer the same way, whether the address exists or not.
    if (user) {
      const token = await createEmailToken(user.id, 'reset');
      await sendMail({
        to: email,
        subject: 'Reset your ProTask password',
        text: `Choose a new password: ${resetLink(token)}\n\nThe link works once and expires in one hour.`
      });
    }
    res.json({ ok: true, message: 'If an account exists for that address, a reset link is on its way.' });
  } catch (err) { next(err); }
});

router.post('/reset', async (req, res, next) => {
  try {
    const token = String(req.body.token || '');
    const password = String(req.body.password || '');
    if (password.length < MIN_PASSWORD) {
      return res.status(400).json({ error: 'weak_password', message: `Use at least ${MIN_PASSWORD} characters.` });
    }
    const row = await consumeEmailToken(token, 'reset');
    if (!row) return res.status(400).json({ error: 'invalid_token', message: 'This link is invalid or has expired.' });

    const hash = await hashPassword(password);
    await query('UPDATE users SET password_hash = $1, updated_at = now() WHERE id = $2', [hash, row.user_id]);
    // The screen says: you are logged out on all your devices.
    await revokeAllSessions(row.user_id, null);
    res.json({ ok: true });
  } catch (err) { next(err); }
});

/* ------------------------------------------------------------------
   POST /api/auth/verify  and  POST /api/auth/resend-verification
   ------------------------------------------------------------------ */
router.post('/verify', async (req, res, next) => {
  try {
    const row = await consumeEmailToken(String(req.body.token || ''), 'verify');
    if (!row) return res.status(400).json({ error: 'invalid_token', message: 'This link is invalid or has expired.' });
    const user = await one('UPDATE users SET verified_at = now() WHERE id = $1 RETURNING *', [row.user_id]);
    res.json({ user: publicUser(user), verified: true });
  } catch (err) { next(err); }
});

router.post('/resend-verification', requireAuth, async (req, res, next) => {
  try {
    const token = await createEmailToken(req.user.id, 'verify');
    await sendMail({
      to: req.user.email,
      subject: 'Confirm your e-mail address',
      text: `Confirm your address: ${verificationLink(token)}`
    });
    res.json({ ok: true, verificationSent: true });
  } catch (err) { next(err); }
});

/* ------------------------------------------------------------------
   GET /api/auth/sessions   and  DELETE /api/auth/sessions/:id
   ------------------------------------------------------------------ */
router.get('/sessions', requireAuth, async (req, res, next) => {
  try {
    const { listSessions } = await import('../auth.js');
    const sessions = await listSessions(req.user.id);
    res.json({ sessions });
  } catch (err) { next(err); }
});

router.delete('/sessions/:id', requireAuth, async (req, res, next) => {
  try {
    await query(
      'UPDATE sessions SET revoked_at = now() WHERE id = $1 AND user_id = $2',
      [req.params.id, req.user.id]
    );
    res.json({ ok: true });
  } catch (err) { next(err); }
});

export { publicUser };
