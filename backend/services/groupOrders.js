import crypto from 'crypto';
import { createGroupOrder, findGroupOrder, findGroupOrders, findOrders, updateGroupOrder } from './dataAccess.js';
import { getAvailableDeliverySlots } from './deliverySlotService.js';
import { assignPartnerForOrder, assignFleetRiderForOrder } from '../dispatch.js';
import { GROUP_DELIVERY_FEE, DELIVERY_CONFIG } from '../config/deliverySlots.js';
import { isServicePincode, cityForPincode, NOT_SERVICEABLE_MESSAGE } from './serviceArea.js';

/**
 * Apartment group orders. A neighbour starts a group for their building and a delivery slot and
 * shares the code. Everyone who joins places their own normal order (and pays for it themselves),
 * but all of them get the same slot, the same shop and the same rider, and pay the lower group
 * delivery fee. Because every member order is a complete order on its own, nothing breaks if the
 * group stays small, a member cancels, or a shop/rider has to be reassigned.
 */
export const GROUP_MAX_MEMBERS = 15;
export const MAX_OPEN_GROUPS_PER_ORGANISER = 3;
const CODE_ALPHABET = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789'; // no 0/O, 1/I/L
const INACTIVE_ORDER_STATUSES = ['CANCELLED', 'FAILED', 'EXPIRED', 'PENDING_PAYMENT', 'REFUNDED', 'RETURNED_TO_HUB'];

const fail = (msg, statusCode = 400) => Object.assign(new Error(msg), { statusCode });
const digits = (v) => String(v || '').replace(/\D/g, '');

export function normalizeGroupCode(code) {
  return String(code || '').toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 12);
}

function newCode() {
  let s = '';
  const bytes = crypto.randomBytes(6);
  for (const b of bytes) s += CODE_ALPHABET[b % CODE_ALPHABET.length];
  return s;
}

export function isGroupOpen(group, now = new Date()) {
  return group?.status === 'open' && new Date(group.closesAt).getTime() > now.getTime();
}

/** Orders that count as members: placed and not cancelled/failed (unpaid online orders don't count). */
async function activeMemberOrders(groupId) {
  const orders = await findOrders({ groupOrderId: groupId });
  return orders.filter(o => !INACTIVE_ORDER_STATUSES.includes(String(o.orderStatus || '').toUpperCase()));
}

export async function createGroup({ user, building, pincode, slotId }, now = new Date()) {
  if (!user || user.role !== 'customer') throw fail('Sign in with a customer account to start a group order.', 403);
  const cleanBuilding = typeof building === 'string' ? building.trim().replace(/\s+/g, ' ') : '';
  if (cleanBuilding.length < 3 || cleanBuilding.length > 80) throw fail('Enter your building or society name (3 to 80 characters).');
  const pin = digits(pincode);
  if (pin.length !== 6) throw fail('Enter the 6-digit pincode of the building.');
  if (!isServicePincode(pin)) throw fail(NOT_SERVICEABLE_MESSAGE);

  const mine = await findGroupOrders({ organiserId: user.id, status: 'open' });
  if (mine.filter(g => isGroupOpen(g, now)).length >= MAX_OPEN_GROUPS_PER_ORGANISER) {
    throw fail(`You already have ${MAX_OPEN_GROUPS_PER_ORGANISER} open group orders. Close one before starting another.`, 409);
  }

  const { slots } = await getAvailableDeliverySlots({ now });
  const slot = slots.find(s => s.id === String(slotId || '').trim());
  if (!slot) throw fail('That delivery slot is not available any more. Pick another slot.');
  if (slot.isFull) throw fail(`The ${slot.label} slot is full. Pick another slot.`);

  // Joining closes at the slot's ordering cut-off (orders after that would be refused anyway).
  const cutoffMinutes = DELIVERY_CONFIG.CUTOFF_MINUTES_BEFORE_SLOT;
  const slotStart = new Date(`${slot.date}T${slot.startTime}:00+05:30`);
  const closesAt = new Date(slotStart.getTime() - cutoffMinutes * 60 * 1000);

  // One shop and one rider for the whole building (members fall back to normal dispatch if either
  // becomes unavailable).
  const city = cityForPincode(pin);
  const [partner, rider] = await Promise.all([assignPartnerForOrder(null, { city }), assignFleetRiderForOrder(null, { city })]);

  let code = newCode();
  for (let i = 0; i < 4 && await findGroupOrder({ code }); i++) code = newCode();

  return createGroupOrder({
    id: `grp_${crypto.randomBytes(8).toString('hex')}`,
    code,
    organiserId: user.id,
    organiserFirstName: String(user.name || '').trim().split(/\s+/)[0] || 'A neighbour',
    building: cleanBuilding,
    pincode: pin,
    city: user.city || 'Bengaluru',
    slotId: slot.id,
    slotLabel: slot.label,
    closesAt,
    partnerId: partner.partnerId || null,
    partnerName: partner.partnerName || null,
    riderId: rider.riderId || null,
    maxMembers: GROUP_MAX_MEMBERS,
    status: 'open'
  });
}

/** What anyone with the code may see: no names beyond the organiser's first name, no addresses. */
export async function publicGroupView(group, now = new Date()) {
  const members = await activeMemberOrders(group.id);
  return {
    code: group.code,
    building: group.building,
    pincode: group.pincode,
    slotId: group.slotId,
    slotLabel: group.slotLabel,
    closesAt: new Date(group.closesAt).toISOString(),
    isOpen: isGroupOpen(group, now) && members.length < (group.maxMembers || GROUP_MAX_MEMBERS),
    status: group.status,
    memberCount: members.length,
    maxMembers: group.maxMembers || GROUP_MAX_MEMBERS,
    organiserFirstName: group.organiserFirstName,
    deliveryFee: GROUP_DELIVERY_FEE,
    freeDeliveryAbove: 499
  };
}

export async function getGroupByCode(code) {
  const clean = normalizeGroupCode(code);
  if (clean.length < 4) return null;
  return findGroupOrder({ code: clean });
}

/**
 * Checks a group code at checkout and returns the group the order will join.
 * @throws Error with a customer-readable message
 */
export async function resolveGroupForCheckout({ groupCode, user, addressDetails, isGuest, isExpress }, now = new Date()) {
  if (isGuest || !user) throw fail('Please sign in to order with your building group.', 401);
  if (isExpress) throw fail('Group orders use the group\'s delivery slot, so express delivery is not available. Remove express or leave the group.');
  const group = await getGroupByCode(groupCode);
  if (!group) throw fail('That group code was not found. Check the code or leave the group to order normally.', 404);
  if (!isGroupOpen(group, now)) throw fail(`The ${group.building} group has closed for new orders. Leave the group to order normally.`, 409);
  const members = await activeMemberOrders(group.id);
  if (members.length >= (group.maxMembers || GROUP_MAX_MEMBERS)) {
    throw fail(`The ${group.building} group is full. Leave the group to order normally.`, 409);
  }
  const pin = digits(addressDetails?.pincode);
  if (pin && pin !== group.pincode) {
    throw fail(`This group delivers to ${group.building} (pincode ${group.pincode}). Your address has pincode ${pin}.`);
  }
  if (!pin) throw fail('Add your delivery pincode so we can check it matches the group\'s building.');
  return group;
}

/** After a member order is placed: adopt its shop/rider if the group did not get one at creation. */
export async function noteGroupMemberOrder(group, order) {
  const updates = {};
  if (!group.partnerId && order.partnerId) {
    updates.partnerId = order.partnerId;
    updates.partnerName = order.partnerName || null;
  }
  if (!group.riderId && order.riderId) updates.riderId = order.riderId;
  if (Object.keys(updates).length > 0) await updateGroupOrder(group.id, updates);
}

/** Groups the customer organised or ordered in, newest first, with their own orders listed. */
export async function listMyGroups(user, now = new Date()) {
  const [organised, myOrders] = await Promise.all([
    findGroupOrders({ organiserId: user.id }),
    findOrders({ userId: user.id })
  ]);
  const joinedIds = [...new Set(myOrders.filter(o => o.groupOrderId).map(o => o.groupOrderId))];
  const groups = [...organised];
  for (const id of joinedIds) {
    if (!groups.some(g => g.id === id)) {
      const g = await findGroupOrder({ id });
      if (g) groups.push(g);
    }
  }
  groups.sort((a, b) => new Date(b.createdAt || 0) - new Date(a.createdAt || 0));
  return Promise.all(groups.slice(0, 20).map(async g => ({
    ...(await publicGroupView(g, now)),
    isOrganiser: g.organiserId === user.id,
    myOrderIds: myOrders.filter(o => o.groupOrderId === g.id).map(o => o.id)
  })));
}

export async function closeGroup(code, user) {
  const group = await getGroupByCode(code);
  if (!group) throw fail('Group not found.', 404);
  if (group.organiserId !== user.id && user.role !== 'admin') throw fail('Only the person who started the group can close it.', 403);
  return updateGroupOrder(group.id, { status: 'closed' });
}
