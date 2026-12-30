import mongoose from 'mongoose';
import { db } from '../db.js';
import { User } from '../models/User.js';
import { DELIVERY_CONFIG } from '../config/deliverySlots.js';
import { getISTComponents } from './deliverySlotService.js';
import { staffCity } from './serviceArea.js';

/**
 * Express delivery: delivered within EXPRESS_MINUTES for a flat EXPRESS_FEE, as an alternative to
 * scheduled 2-hour slots. Offered only when it can honestly be met: during opening hours with time
 * to deliver before closing, with at least one shop accepting orders and one rider online.
 */
const envNumber = (name, fallback, min) => {
  const raw = process.env[name];
  const n = Number(raw);
  return raw !== undefined && raw !== '' && Number.isFinite(n) && n >= min ? n : fallback;
};

export const EXPRESS_CONFIG = Object.freeze({
  fee: envNumber('EXPRESS_FEE', 49, 0),
  minutes: envNumber('EXPRESS_MINUTES', 90, 15)
});

const isMongo = () => Boolean(mongoose.connection && mongoose.connection.readyState === 1);

async function countUsers(filter, extra = () => true) {
  if (isMongo()) return (await User.find(filter).lean()).filter(extra).length;
  return (db.get('users') || []).filter(u => Object.entries(filter).every(([k, v]) => u[k] === v)).filter(extra).length;
}

/**
 * @param {Date} [now]
 * @param {{ city?: string|null }} [options] - only count shops and riders in this city
 * @returns {Promise<{available: boolean, fee: number, minutes: number, reason: string|null, promisedBy: string|null}>}
 */
export async function getExpressAvailability(now = new Date(), { city = null } = {}) {
  const inCity = (u) => !city || staffCity(u) === city;
  const { fee, minutes } = EXPRESS_CONFIG;
  const base = { available: false, fee, minutes, promisedBy: null };
  const ist = getISTComponents(now);
  const minutesNow = ist.hour * 60 + ist.minute;
  const opens = DELIVERY_CONFIG.OPENING_HOUR * 60;
  const lastStart = DELIVERY_CONFIG.CLOSING_HOUR * 60 - minutes;

  if (minutesNow < opens) return { ...base, reason: `Express delivery starts at ${String(DELIVERY_CONFIG.OPENING_HOUR).padStart(2, '0')}:00` };
  if (minutesNow > lastStart) return { ...base, reason: `Express delivery is closed for today and opens again at ${String(DELIVERY_CONFIG.OPENING_HOUR).padStart(2, '0')}:00 tomorrow. You can pick a scheduled slot.` };

  const shops = await countUsers({ role: 'partner', approvalStatus: 'approved' }, u => u.acceptingOrders !== false && inCity(u));
  if (shops === 0) return { ...base, reason: 'No butcher shop is taking express orders right now.' };
  const riders = await countUsers({ role: 'rider', approvalStatus: 'approved' }, u => (u.isOnline === true || u.online === true) && inCity(u));
  if (riders === 0) return { ...base, reason: 'No delivery rider is available for express right now.' };

  return { ...base, available: true, reason: null, promisedBy: new Date(now.getTime() + minutes * 60 * 1000).toISOString() };
}
