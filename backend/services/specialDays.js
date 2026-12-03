import crypto from 'crypto';
import { findSpecialDays, createSpecialDay, deleteSpecialDay } from './dataAccess.js';
import { getISTComponents } from './deliverySlotService.js';
import { PREBOOK_DAYS } from '../config/deliverySlots.js';

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

/** Map of date (YYYY-MM-DD) -> special day, for the given dates. Never throws (slots must load). */
export async function specialDaysByDate(dates) {
  try {
    const all = await findSpecialDays();
    const wanted = new Set(dates);
    return new Map(all.filter(d => wanted.has(d.date)).map(d => [d.date, d]));
  } catch {
    return new Map();
  }
}

export async function listUpcomingSpecialDays(now = new Date()) {
  const today = getISTComponents(now).dateStr;
  return (await findSpecialDays()).filter(d => d.date >= today);
}

/**
 * @throws Error with a readable message (statusCode 400/409)
 */
export async function addSpecialDay({ date, name, maxOrdersPerSlot }, adminId, now = new Date()) {
  const fail = (msg, code = 400) => Object.assign(new Error(msg), { statusCode: code });
  if (typeof date !== 'string' || !DATE_RE.test(date) || isNaN(new Date(`${date}T00:00:00+05:30`).getTime())) {
    throw fail('Date must be in YYYY-MM-DD format.');
  }
  const today = getISTComponents(now).dateStr;
  if (date < today) throw fail('That date has already passed.');
  const last = getISTComponents(new Date(now.getTime() + (PREBOOK_DAYS - 1) * 86400000)).dateStr;
  if (date > last) throw fail(`Customers can book up to ${PREBOOK_DAYS} days ahead, so pick a date up to ${last}.`);
  const cleanName = typeof name === 'string' ? name.trim() : '';
  if (cleanName.length < 2 || cleanName.length > 40) throw fail('Give the day a name of 2 to 40 characters (for example "Bakrid").');
  let cap = null;
  if (maxOrdersPerSlot !== undefined && maxOrdersPerSlot !== null && maxOrdersPerSlot !== '') {
    cap = Number(maxOrdersPerSlot);
    if (!Number.isInteger(cap) || cap < 1 || cap > 500) throw fail('Orders per slot must be a whole number from 1 to 500.');
  }
  const existing = await findSpecialDays({ date });
  if (existing.length > 0) throw fail(`${date} is already set up as "${existing[0].name}".`, 409);
  return createSpecialDay({ id: `sd_${crypto.randomBytes(6).toString('hex')}`, date, name: cleanName, maxOrdersPerSlot: cap, createdBy: adminId });
}

export async function removeSpecialDay(id) {
  return deleteSpecialDay(id);
}
