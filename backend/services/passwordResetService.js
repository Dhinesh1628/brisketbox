import crypto from 'crypto';
import mongoose from 'mongoose';
import nodemailer from 'nodemailer';
import { PasswordReset } from '../models/PasswordReset.js';
import { isOtpEnabled, sendSmsCode, normalizeIndianMobile } from './otpService.js';

/**
 * "Forgot password" codes. A 6-digit code is sent to the account's registered mobile (SMS via
 * MSG91, when configured) and/or email (SMTP, when configured), then exchanged for a new password.
 *
 * Email setup (Vercel env): SMTP_USER, SMTP_PASS (for Gmail: an App Password), optional
 * SMTP_HOST (default smtp.gmail.com), SMTP_PORT (default 465), MAIL_FROM.
 *
 * Codes are stored hashed, valid 10 minutes, max 5 wrong attempts; one send per 30 s and at most
 * 5 per hour per account.
 */
export const RESET_RULES = Object.freeze({ ttlMs: 10 * 60 * 1000, maxAttempts: 5, minResendMs: 30 * 1000, maxPerHour: 5 });

const clean = (v) => String(v || '').trim().replace(/^['"]|['"]$/g, '');
const SMTP = {
  host: clean(process.env.SMTP_HOST) || 'smtp.gmail.com',
  port: Number(clean(process.env.SMTP_PORT)) || 465,
  user: clean(process.env.SMTP_USER),
  pass: clean(process.env.SMTP_PASS).replace(/\s+/g, ''), // Gmail app passwords are often pasted with spaces
  from: clean(process.env.MAIL_FROM)
};
const HASH_SECRET = process.env.JWT_SECRET || 'brisketbox-reset';

let transporter = null;
let emailSender = async (to, code, kind = 'reset') => {
  if (!transporter) {
    transporter = nodemailer.createTransport({
      host: SMTP.host, port: SMTP.port, secure: SMTP.port === 465,
      auth: { user: SMTP.user, pass: SMTP.pass }
    });
  }
  if (kind === 'test') {
    await transporter.sendMail({
      from: SMTP.from || `BrisketBox <${SMTP.user}>`,
      to,
      subject: 'BrisketBox test email',
      text: 'This is a test from BrisketBox admin. Email sending works, so sign-up codes will arrive.',
      html: '<p>This is a test from BrisketBox admin.</p><p><b>Email sending works</b>, so sign-up codes will arrive.</p>'
    });
    return;
  }
  const what = kind === 'verify' ? 'email verification' : 'password reset';
  const ignore = kind === 'verify'
    ? "If you didn't try to create a BrisketBox account, ignore this email."
    : "If you didn't ask to reset your password, ignore this email; your password stays the same.";
  await transporter.sendMail({
    from: SMTP.from || `BrisketBox <${SMTP.user}>`,
    to,
    subject: `${code} is your BrisketBox ${what} code`,
    text: `Your BrisketBox ${what} code is ${code}.\n\nIt expires in 10 minutes. ${ignore}`,
    html: `<p>Your BrisketBox ${what} code is</p><p style="font-size:24px;font-weight:bold;letter-spacing:4px">${code}</p><p>It expires in 10 minutes. ${ignore}</p>`
  });
};
let emailEnabledOverride = null;
let verificationRequiredOverride = null;

export const isEmailResetEnabled = () => (emailEnabledOverride !== null ? emailEnabledOverride : Boolean(SMTP.user && SMTP.pass));
export const isSmsResetEnabled = () => isOtpEnabled();
export const isResetAvailable = () => isEmailResetEnabled() || isSmsResetEnabled();

/**
 * Must every email sign-up prove the address with an emailed code? Always on the live site
 * (production), even when email sending is missing: then sign-up is refused rather than letting
 * an unverified address in. Elsewhere it follows whether email sending is set up.
 */
export const isEmailVerificationRequired = () => {
  if (verificationRequiredOverride !== null) return verificationRequiredOverride;
  return isEmailResetEnabled() || process.env.NODE_ENV === 'production' || process.env.REQUIRE_EMAIL_VERIFICATION === 'true';
};

export function __setResetTestHooks({ email, emailEnabled, verificationRequired } = {}) {
  if (email) emailSender = email;
  emailEnabledOverride = emailEnabled === undefined ? null : emailEnabled;
  verificationRequiredOverride = verificationRequired === undefined ? null : verificationRequired;
  mem.clear();
}

const isMongo = () => Boolean(mongoose.connection && mongoose.connection.readyState === 1);
const mem = new Map();
const hash = (userId, code) => crypto.createHmac('sha256', HASH_SECRET).update(`reset:${userId}:${code}`).digest('hex');

async function load(userId) {
  if (isMongo()) return PasswordReset.findOne({ userId }).lean();
  return mem.get(userId) || null;
}
async function save(userId, rec) {
  if (isMongo()) await PasswordReset.updateOne({ userId }, { $set: rec }, { upsert: true });
  else mem.set(userId, { userId, ...rec });
}
async function remove(userId) {
  if (isMongo()) await PasswordReset.deleteOne({ userId });
  else mem.delete(userId);
}

const maskEmail = (e) => {
  const [name, domain] = String(e).split('@');
  if (!domain) return '';
  return `${name.slice(0, 2)}${'*'.repeat(Math.max(1, name.length - 2))}@${domain}`;
};

/**
 * Sends a reset code to the account's registered contacts.
 * @returns {Promise<{ ok: true, channels: string[] } | { ok: false, status: number, error: string }>}
 * `channels` lists masked destinations; empty when the account has no reachable contact.
 */
export async function requestPasswordReset(user, now = Date.now()) {
  const existing = await load(user.id);
  const recent = (existing?.sentAt || []).map(d => new Date(d).getTime()).filter(t => now - t < 3600 * 1000);
  if (recent.length && now - Math.max(...recent) < RESET_RULES.minResendMs) {
    return { ok: false, status: 429, error: 'Please wait 30 seconds before requesting another code.' };
  }
  if (recent.length >= RESET_RULES.maxPerHour) {
    return { ok: false, status: 429, error: 'Too many codes requested. Please try again in an hour.' };
  }

  const code = String(crypto.randomInt(0, 1_000_000)).padStart(6, '0');
  const channels = [];
  const phone = normalizeIndianMobile(user.phone);
  if (isSmsResetEnabled() && phone) {
    try {
      await sendSmsCode(phone.slice(1), code);
      channels.push(`SMS to +91 ******${phone.slice(-4)}`);
    } catch (err) {
      console.warn('[Reset] SMS send failed:', err.message);
    }
  }
  if (isEmailResetEnabled() && user.email) {
    try {
      await emailSender(user.email, code);
      channels.push(`email to ${maskEmail(user.email)}`);
    } catch (err) {
      console.warn('[Reset] Email send failed:', err.message);
    }
  }

  if (channels.length === 0) return { ok: true, channels };
  await save(user.id, {
    codeHash: hash(user.id, code),
    expiresAt: new Date(now + RESET_RULES.ttlMs),
    attempts: 0,
    sentAt: [...recent.map(t => new Date(t)), new Date(now)]
  });
  return { ok: true, channels };
}

/** @returns {Promise<{ ok: true } | { ok: false, status: number, error: string }>} */
export async function verifyPasswordResetCode(userId, rawCode, now = Date.now()) {
  const code = String(rawCode || '').replace(/\D/g, '');
  if (code.length !== 6) return { ok: false, status: 400, error: 'Enter the 6-digit code.' };
  const rec = await load(userId);
  if (!rec || new Date(rec.expiresAt).getTime() < now) {
    return { ok: false, status: 400, error: 'This code has expired. Request a new one.' };
  }
  if ((rec.attempts || 0) >= RESET_RULES.maxAttempts) {
    return { ok: false, status: 429, error: 'Too many wrong attempts. Request a new code.' };
  }
  const a = Buffer.from(hash(userId, code), 'hex');
  const b = Buffer.from(String(rec.codeHash), 'hex');
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) {
    await save(userId, { codeHash: rec.codeHash, expiresAt: rec.expiresAt, attempts: (rec.attempts || 0) + 1, sentAt: rec.sentAt || [] });
    return { ok: false, status: 400, error: 'That code is not correct.' };
  }
  await remove(userId);
  return { ok: true };
}

// ---------------------------------------------------------------------------
// Sign-up email verification: proves the person registering owns the mailbox.
// Same storage, expiry and rate limits as reset codes, keyed by the email address.
// ---------------------------------------------------------------------------
const verifyKey = (email) => `verify:${String(email).trim().toLowerCase()}`;

/** @returns {Promise<{ ok: true } | { ok: false, status: number, error: string }>} */
export async function sendEmailVerificationCode(email, now = Date.now()) {
  if (!isEmailResetEnabled()) return { ok: false, status: 503, error: 'Email verification is not switched on.' };
  const key = verifyKey(email);
  const existing = await load(key);
  const recent = (existing?.sentAt || []).map(d => new Date(d).getTime()).filter(t => now - t < 3600 * 1000);
  if (recent.length && now - Math.max(...recent) < RESET_RULES.minResendMs) {
    return { ok: false, status: 429, error: 'Please wait 30 seconds before requesting another code.' };
  }
  if (recent.length >= RESET_RULES.maxPerHour) {
    return { ok: false, status: 429, error: 'Too many codes requested for this email. Please try again in an hour.' };
  }
  const code = String(crypto.randomInt(0, 1_000_000)).padStart(6, '0');
  try {
    await emailSender(String(email).trim(), code, 'verify');
  } catch (err) {
    console.warn('[Verify] Email send failed:', err.message);
    return { ok: false, status: 502, error: 'Could not send the email right now. Please check the address and try again.' };
  }
  await save(key, { codeHash: hash(key, code), expiresAt: new Date(now + RESET_RULES.ttlMs), attempts: 0, sentAt: [...recent.map(t => new Date(t)), new Date(now)] });
  return { ok: true };
}

export const verifyEmailVerificationCode = (email, code, now = Date.now()) =>
  verifyPasswordResetCode(verifyKey(email), code, now);

// ---------------------------------------------------------------------------
// Admin "Send test email": sends one message and reports Gmail's exact answer, with a plain hint.
// Never returns the password itself, only its length (an app password is 16 letters).
// ---------------------------------------------------------------------------
function hintFor(err) {
  const text = `${err?.code || ''} ${err?.responseCode || ''} ${err?.message || ''}`;
  if (/application-specific password required|534/i.test(text)) return 'Gmail wants an app password. SMTP_PASS looks like your normal Gmail password: create an App password and use that.';
  if (/535|username and password not accepted|invalid login|EAUTH/i.test(text)) return 'Gmail rejected the login. Check SMTP_USER is exactly the Gmail address that made the app password, then create a new App password, paste it into SMTP_PASS and redeploy.';
  if (/ETIMEDOUT|ECONNECTION|ECONNREFUSED|ESOCKET|ENOTFOUND/i.test(text)) return 'Could not reach the mail server. Check SMTP_HOST and SMTP_PORT (leave both empty for Gmail).';
  if (/550|553|sender address|not owned/i.test(text)) return 'Gmail refused the From address. Make MAIL_FROM use the same Gmail as SMTP_USER, or remove MAIL_FROM.';
  return 'Send this message to support to look into.';
}

/** @returns {Promise<{ ok: boolean, error?: string, hint?: string, setup: object }>} */
export async function sendTestEmail(to) {
  const setup = {
    configured: isEmailResetEnabled(),
    user: SMTP.user || '(missing)',
    host: SMTP.host,
    port: SMTP.port,
    from: SMTP.from || `BrisketBox <${SMTP.user}>`,
    passwordLength: SMTP.pass.length
  };
  if (!isEmailResetEnabled()) {
    return { ok: false, error: 'Email sending is not set up.', hint: 'Add SMTP_USER and SMTP_PASS in Vercel, then redeploy.', setup };
  }
  try {
    await emailSender(to, '', 'test');
    return { ok: true, setup };
  } catch (err) {
    const error = [err?.responseCode, err?.code, err?.message].filter(Boolean).join(' · ').slice(0, 400);
    console.warn('[Email test] send failed:', error);
    return { ok: false, error, hint: hintFor(err), setup };
  }
}
