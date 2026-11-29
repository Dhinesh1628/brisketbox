import crypto from 'crypto';
import mongoose from 'mongoose';
import { OtpCode } from '../models/OtpCode.js';
import { normalizePhone } from '../models/User.js';

/**
 * Phone OTP login via MSG91. Enabled only when MSG91_AUTH_KEY and MSG91_TEMPLATE_ID are set
 * (template must be an approved DLT OTP template in MSG91). Codes are 6 digits, stored hashed,
 * valid for 5 minutes, max 5 wrong attempts; at most 1 send per 30 s and 5 per hour per number.
 */
const AUTH_KEY = String(process.env.MSG91_AUTH_KEY || '').trim();
const TEMPLATE_ID = String(process.env.MSG91_TEMPLATE_ID || '').trim();
const HASH_SECRET = process.env.JWT_SECRET || 'brisketbox-otp';

export const OTP_RULES = Object.freeze({ ttlMs: 5 * 60 * 1000, maxAttempts: 5, minResendMs: 30 * 1000, maxPerHour: 5 });

let enabledOverride = null;
export const isOtpEnabled = () => (enabledOverride !== null ? enabledOverride : Boolean(AUTH_KEY && TEMPLATE_ID));

/** Sends the SMS. Uses MSG91's OTP API with our own generated code. */
let smsSender = async (mobileDigits, code) => {
  const url = `https://control.msg91.com/api/v5/otp?template_id=${encodeURIComponent(TEMPLATE_ID)}&mobile=${encodeURIComponent(mobileDigits)}&otp=${encodeURIComponent(code)}`;
  const res = await fetch(url, { method: 'POST', headers: { authkey: AUTH_KEY, 'Content-Type': 'application/json' }, body: '{}' });
  const data = await res.json().catch(() => ({}));
  if (!res.ok || data.type === 'error') {
    throw new Error(`MSG91 rejected the request${data.message ? `: ${data.message}` : ` (HTTP ${res.status})`}`);
  }
};

/** Sends a 6-digit code by SMS through the configured provider (also used for password reset). */
export const sendSmsCode = (mobileDigits, code) => smsSender(mobileDigits, code);

export function __setOtpTestHooks({ sender, enabled } = {}) {
  if (sender) smsSender = sender;
  enabledOverride = enabled === undefined ? null : enabled;
  mem.clear();
}

const isMongo = () => Boolean(mongoose.connection && mongoose.connection.readyState === 1);
const mem = new Map(); // phone -> record (local dev / tests)

const hash = (phone, code) => crypto.createHmac('sha256', HASH_SECRET).update(`${phone}:${code}`).digest('hex');

/** Indian mobile numbers only: 10 digits starting 6-9, with or without +91. Returns +91XXXXXXXXXX or ''. */
export function normalizeIndianMobile(raw) {
  const p = normalizePhone(String(raw || ''));
  return /^\+91[6-9]\d{9}$/.test(p) ? p : '';
}

async function load(phone) {
  if (isMongo()) return OtpCode.findOne({ phone }).lean();
  return mem.get(phone) || null;
}
async function save(phone, rec) {
  if (isMongo()) await OtpCode.updateOne({ phone }, { $set: rec }, { upsert: true });
  else mem.set(phone, { phone, ...rec });
}
async function remove(phone) {
  if (isMongo()) await OtpCode.deleteOne({ phone });
  else mem.delete(phone);
}

/** @returns {Promise<{ ok: true } | { ok: false, status: number, error: string }>} */
export async function sendOtp(rawPhone, now = Date.now()) {
  if (!isOtpEnabled()) return { ok: false, status: 503, error: 'OTP login is not available yet.' };
  const phone = normalizeIndianMobile(rawPhone);
  if (!phone) return { ok: false, status: 400, error: 'Enter a valid 10-digit Indian mobile number.' };

  const existing = await load(phone);
  const recent = (existing?.sentAt || []).map(d => new Date(d).getTime()).filter(t => now - t < 3600 * 1000);
  if (recent.length && now - Math.max(...recent) < OTP_RULES.minResendMs) {
    return { ok: false, status: 429, error: 'Please wait 30 seconds before requesting another code.' };
  }
  if (recent.length >= OTP_RULES.maxPerHour) {
    return { ok: false, status: 429, error: 'Too many codes requested for this number. Try again in an hour.' };
  }

  const code = String(crypto.randomInt(0, 1_000_000)).padStart(6, '0');
  try {
    await smsSender(phone.slice(1), code); // MSG91 expects 91XXXXXXXXXX
  } catch (err) {
    console.warn('[OTP] SMS send failed:', err.message);
    return { ok: false, status: 502, error: 'Could not send the SMS right now. Please try again or use your password.' };
  }
  await save(phone, { codeHash: hash(phone, code), expiresAt: new Date(now + OTP_RULES.ttlMs), attempts: 0, sentAt: [...recent.map(t => new Date(t)), new Date(now)] });
  return { ok: true };
}

/** One-shot check: a correct code is consumed; wrong codes count toward the attempt limit. */
export async function verifyOtp(rawPhone, rawCode, now = Date.now()) {
  if (!isOtpEnabled()) return { ok: false, status: 503, error: 'OTP login is not available yet.' };
  const phone = normalizeIndianMobile(rawPhone);
  const code = String(rawCode || '').trim();
  if (!phone || !/^\d{6}$/.test(code)) return { ok: false, status: 400, error: 'Enter the 6-digit code sent to your phone.' };

  const rec = await load(phone);
  if (!rec || new Date(rec.expiresAt).getTime() < now) return { ok: false, status: 400, error: 'This code has expired. Request a new one.' };
  if ((rec.attempts || 0) >= OTP_RULES.maxAttempts) {
    await remove(phone);
    return { ok: false, status: 429, error: 'Too many wrong attempts. Request a new code.' };
  }
  const expected = Buffer.from(rec.codeHash, 'hex');
  const given = Buffer.from(hash(phone, code), 'hex');
  if (expected.length !== given.length || !crypto.timingSafeEqual(expected, given)) {
    await save(phone, { ...rec, attempts: (rec.attempts || 0) + 1 });
    return { ok: false, status: 400, error: 'Incorrect code.' };
  }
  await remove(phone);
  return { ok: true, phone };
}
