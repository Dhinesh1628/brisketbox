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
let emailSender = async (to, code) => {
  if (!transporter) {
    transporter = nodemailer.createTransport({
      host: SMTP.host, port: SMTP.port, secure: SMTP.port === 465,
      auth: { user: SMTP.user, pass: SMTP.pass }
    });
  }
  await transporter.sendMail({
    from: SMTP.from || `BrisketBox <${SMTP.user}>`,
    to,
    subject: `${code} is your BrisketBox password reset code`,
    text: `Your BrisketBox password reset code is ${code}.\n\nIt expires in 10 minutes. If you didn't ask to reset your password, ignore this email; your password stays the same.`,
    html: `<p>Your BrisketBox password reset code is</p><p style="font-size:24px;font-weight:bold;letter-spacing:4px">${code}</p><p>It expires in 10 minutes. If you didn't ask to reset your password, ignore this email; your password stays the same.</p>`
  });
};
let emailEnabledOverride = null;

export const isEmailResetEnabled = () => (emailEnabledOverride !== null ? emailEnabledOverride : Boolean(SMTP.user && SMTP.pass));
export const isSmsResetEnabled = () => isOtpEnabled();
export const isResetAvailable = () => isEmailResetEnabled() || isSmsResetEnabled();

export function __setResetTestHooks({ email, emailEnabled } = {}) {
  if (email) emailSender = email;
  emailEnabledOverride = emailEnabled === undefined ? null : emailEnabled;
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
