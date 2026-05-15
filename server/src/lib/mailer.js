/**
 * Email transport for verification + password-reset flows.
 *
 * Uses nodemailer with SMTP credentials from .env. If SMTP_HOST is blank, we
 * fall back to a console transport in development so the dev loop isn't
 * blocked by a missing email account — the verification/reset link is just
 * printed to the server console.
 *
 * Add new email types by writing a `send*Email(...)` function that calls
 * `send()` with a subject / text / html.
 */
const nodemailer = require('nodemailer');

let transporter = null;
let usingConsoleFallback = false;

function init() {
  const { SMTP_HOST, SMTP_PORT, SMTP_USER, SMTP_PASS, SMTP_SECURE } = process.env;

  if (!SMTP_HOST) {
    usingConsoleFallback = true;
    console.warn('[mailer] SMTP_HOST not set — emails will be logged to the console only.');
    return;
  }

  transporter = nodemailer.createTransport({
    host: SMTP_HOST,
    port: Number(SMTP_PORT) || 587,
    secure: String(SMTP_SECURE).toLowerCase() === 'true',
    auth: SMTP_USER ? { user: SMTP_USER, pass: SMTP_PASS } : undefined,
  });

  // Don't crash if creds are bad — just log and let send() surface the error.
  transporter.verify().then(
    () => console.log(`[mailer] SMTP ready (${SMTP_HOST})`),
    (err) => console.warn('[mailer] SMTP verify failed:', err.message)
  );
}

async function send({ to, subject, text, html }) {
  const from = process.env.MAIL_FROM || 'HELPO <no-reply@helpo.test>';

  if (usingConsoleFallback || !transporter) {
    console.log('\n========== EMAIL (console fallback) ==========');
    console.log(`From:    ${from}`);
    console.log(`To:      ${to}`);
    console.log(`Subject: ${subject}`);
    console.log('---');
    console.log(text);
    console.log('==============================================\n');
    return { messageId: 'console-fallback' };
  }

  return transporter.sendMail({ from, to, subject, text, html });
}

function clientUrl(pathAndQuery) {
  const origin = (process.env.CLIENT_ORIGIN || 'http://localhost:5173').replace(/\/$/, '');
  return `${origin}${pathAndQuery}`;
}

async function sendVerificationEmail(user, rawToken) {
  const link = clientUrl(`/verify-email?token=${rawToken}`);
  const subject = 'Verify your HELPO email';
  const text =
    `Hi ${user.name},\n\n` +
    `Welcome to HELPO! Please verify your email by opening this link:\n\n${link}\n\n` +
    `The link expires in 24 hours. If you didn't sign up, you can ignore this email.\n`;
  const html =
    `<p>Hi ${escapeHtml(user.name)},</p>` +
    `<p>Welcome to HELPO! Please verify your email by clicking the button below:</p>` +
    `<p><a href="${link}" style="background:#000;color:#fff;padding:10px 18px;border-radius:6px;text-decoration:none;display:inline-block">Verify email</a></p>` +
    `<p>Or paste this link: <br><a href="${link}">${link}</a></p>` +
    `<p style="color:#888;font-size:13px">The link expires in 24 hours. If you didn't sign up, you can ignore this email.</p>`;
  return send({ to: user.email, subject, text, html });
}

async function sendPasswordResetEmail(user, rawToken) {
  const link = clientUrl(`/reset-password?token=${rawToken}`);
  const subject = 'Reset your HELPO password';
  const text =
    `Hi ${user.name},\n\n` +
    `We received a request to reset your HELPO password. Use this link:\n\n${link}\n\n` +
    `The link expires in 1 hour. If you didn't request a reset, just ignore this email — your password stays the same.\n`;
  const html =
    `<p>Hi ${escapeHtml(user.name)},</p>` +
    `<p>We received a request to reset your HELPO password.</p>` +
    `<p><a href="${link}" style="background:#000;color:#fff;padding:10px 18px;border-radius:6px;text-decoration:none;display:inline-block">Reset password</a></p>` +
    `<p>Or paste this link: <br><a href="${link}">${link}</a></p>` +
    `<p style="color:#888;font-size:13px">The link expires in 1 hour. If you didn't request a reset, you can ignore this email — your password stays the same.</p>`;
  return send({ to: user.email, subject, text, html });
}

function escapeHtml(s) {
  return String(s).replace(/[&<>"']/g, (c) => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
  }[c]));
}

module.exports = { init, sendVerificationEmail, sendPasswordResetEmail };
