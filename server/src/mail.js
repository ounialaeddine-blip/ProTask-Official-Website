// Mail. In development the message is written to the console so the
// team can follow a verification or reset link without an SMTP server.
import { config } from './config.js';

export async function sendMail({ to, subject, text, html }) {
  if (config.mailTransport === 'console') {
    console.log('\n──────── ProTask mail ────────');
    console.log('To:      ' + to);
    console.log('Subject: ' + subject);
    console.log(text || '');
    console.log('──────────────────────────────\n');
    return { delivered: false, transport: 'console' };
  }

  // An SMTP transport is not configured yet. When one is added, it plugs
  // in here; the rest of the application only calls sendMail.
  throw new Error('No SMTP transport is configured. Set MAIL_TRANSPORT=console or add one.');
}

export function verificationLink(token) {
  return `${config.publicUrl || 'http://localhost:3000'}/verify-email.html?token=${token}`;
}

export function resetLink(token) {
  return `${config.publicUrl || 'http://localhost:3000'}/reset-password.html?token=${token}`;
}
