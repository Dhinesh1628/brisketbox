import { staffCity } from './services/serviceArea.js';
import mongoose from 'mongoose';
import { db } from './db.js';
import { User } from './models/User.js';
import { Order } from './models/Order.js';

let roundRobinPointer = 0;
let partnerRoundRobinPointer = 0;

const CLOSED_STATUSES = ['DELIVERED', 'CANCELLED', 'RETURNED_TO_HUB'];

const isMongoReady = () => Boolean(mongoose.connection && mongoose.connection.readyState === 1);

const EMPTY_RIDER = Object.freeze({
  riderId: null,
  riderFullName: null,
  riderName: null,
  riderPhone: null,
  riderVehicle: null,
  deliveryExecutive: null
});

const EMPTY_PARTNER = Object.freeze({
  partnerId: null,
  partnerName: null,
  partnerAssignedAt: null
});

async function loadUsers(filter, session) {
  if (isMongoReady()) {
    const q = User.find(filter);
    if (session) q.session(session);
    return q.lean();
  }
  return (db.get('users') || []).filter(u => Object.entries(filter).every(([k, v]) => u[k] === v));
}

async function loadOpenOrders(field, session) {
  if (isMongoReady()) {
    const q = Order.find({ [field]: { $ne: null }, orderStatus: { $nin: CLOSED_STATUSES } });
    if (session) q.session(session);
    return q.lean();
  }
  return (db.get('orders') || []).filter(o => o[field]);
}

function isOpenOrder(o) {
  return !CLOSED_STATUSES.includes(o.lifecycleStatus) &&
    !CLOSED_STATUSES.includes(o.orderStatus) &&
    o.status !== 'Delivered' && o.status !== 'Cancelled';
}

function countOpen(orders, field, ids) {
  const counts = Object.fromEntries(ids.map(id => [id, 0]));
  for (const o of orders) {
    if (counts[o[field]] !== undefined && isOpenOrder(o)) counts[o[field]]++;
  }
  return counts;
}

function pickLeastLoaded(candidates, counts, idOf, pointer) {
  const min = Math.min(...candidates.map(c => counts[idOf(c)] ?? 0));
  const tied = candidates.filter(c => (counts[idOf(c)] ?? 0) === min);
  return tied[pointer % tied.length];
}

export function isRiderOnline(rider) {
  return rider.isOnline === true || rider.online === true;
}

/**
 * Fleet dispatcher: picks the least-loaded rider, round-robin among ties.
 * Prefers riders who are ONLINE (like Licious/Swiggy, only active riders get offers);
 * falls back to any approved rider so orders are never silently stuck when nobody has
 * toggled online yet. Riders in excludeRiderIds (e.g. who rejected this offer) are skipped.
 * With a city, only that city's riders are considered (never a rider in another city).
 */
export async function assignFleetRiderForOrder(session = null, { excludeRiderIds = [], preferRiderId = null, city = null } = {}) {
  const approved = (await loadUsers({ role: 'rider', approvalStatus: 'approved' }, session))
    .filter(r => !excludeRiderIds.includes(r.id) && (!city || staffCity(r) === city));
  if (approved.length === 0) return { ...EMPTY_RIDER };

  // Apartment group orders all go to the group's rider while that rider is still approved.
  let selected = preferRiderId ? approved.find(r => r.id === preferRiderId) : null;
  if (!selected) {
    const online = approved.filter(isRiderOnline);
    const pool = online.length > 0 ? online : approved;

    const counts = countOpen(await loadOpenOrders('riderId', session), 'riderId', pool.map(r => r.id));
    selected = pickLeastLoaded(pool, counts, r => r.id, roundRobinPointer);
    roundRobinPointer = (roundRobinPointer + 1) % 10000;
  }

  const vehicleInfo = selected.vehicleType
    ? `${selected.vehicleType}${selected.vehicleNumber ? ` (${selected.vehicleNumber})` : ''}`
    : (selected.vehicleNumber || null);
  const name = selected.name || 'Delivery Partner';

  return {
    riderId: selected.id,
    riderFullName: name,
    riderName: name.split(' ')[0],
    riderPhone: selected.phone || '',
    riderVehicle: vehicleInfo,
    deliveryExecutive: `${name}${selected.vehicleType ? ` (${selected.vehicleType})` : ''}${selected.phone ? ` (${selected.phone})` : ''}`
  };
}

export const partnerKey = (p) => p.shopId || p.id;

/**
 * Shop dispatcher: auto-assigns a confirmed order to an approved partner shop that is
 * accepting orders (store not paused), least-loaded first, round-robin among ties.
 * Shops in excludePartnerIds (already timed out / declined this order) are skipped.
 * Returns empty fields when no shop is available, so the order lands in the admin dispatch queue.
 * With a city, only that city's shops are considered (never a shop in another city).
 */
export async function assignPartnerForOrder(session = null, { excludePartnerIds = [], preferPartnerId = null, city = null } = {}) {
  const partners = (await loadUsers({ role: 'partner', approvalStatus: 'approved' }, session))
    .filter(p => p.acceptingOrders !== false && !excludePartnerIds.includes(partnerKey(p)) && (!city || staffCity(p) === city));
  if (partners.length === 0) return { ...EMPTY_PARTNER };

  // Apartment group orders all go to the group's shop while it is approved and open.
  let selected = preferPartnerId ? partners.find(p => partnerKey(p) === preferPartnerId) : null;
  if (!selected) {
    const counts = countOpen(await loadOpenOrders('partnerId', session), 'partnerId', partners.map(partnerKey));
    selected = pickLeastLoaded(partners, counts, partnerKey, partnerRoundRobinPointer);
    partnerRoundRobinPointer = (partnerRoundRobinPointer + 1) % 10000;
  }

  return {
    partnerId: partnerKey(selected),
    partnerName: selected.shopName || selected.name || 'Partner Butcher Shop',
    partnerAssignedAt: new Date().toISOString()
  };
}
