/**
 * Customer cancellation & reschedule policy (Licious-style):
 * - Scheduled orders: free cancel or reschedule until 2 hours before the slot starts; at most 2 reschedules.
 * - Express orders: free cancel within 5 minutes of ordering; not reschedulable.
 * - Any order (express or scheduled) can be cancelled free within 5 minutes of being placed, so a
 *   mistaken order for a slot that starts soon is never stuck.
 * - Once the order is packed (or later), customers cannot cancel or reschedule.
 * Admin/system cancellations are not subject to this policy.
 */
export const POLICY = Object.freeze({
  scheduledCutoffMs: 2 * 60 * 60 * 1000,
  expressCancelWindowMs: 5 * 60 * 1000,
  graceAfterOrderMs: 5 * 60 * 1000,
  maxReschedules: 2
});

const LOCKED_STAGES = ['PACKED', 'READY_FOR_PICKUP', 'OUT_FOR_DELIVERY', 'PICKED_UP', 'ARRIVED', 'DELIVERED', 'COMPLETED', 'CANCELLED', 'RETURNED_TO_HUB'];

const stageOf = (order) => [order?.lifecycleStatus, order?.orderStatus].map(s => String(s || '').toUpperCase());

/** Slot start from slotStartTime or a slot id like "2026-12-01_18-20" (IST). Null when unknown. */
export function slotStartOf(order) {
  if (order?.slotStartTime) {
    const d = new Date(order.slotStartTime);
    if (!isNaN(d.getTime())) return d;
  }
  const m = String(order?.deliverySlotId || '').match(/^(\d{4}-\d{2}-\d{2})_(\d{2})/);
  if (m) {
    const d = new Date(`${m[1]}T${m[2]}:00:00+05:30`);
    if (!isNaN(d.getTime())) return d;
  }
  return null;
}

const fmtTime = (d) => d.toLocaleString('en-IN', { timeZone: 'Asia/Kolkata', hour: '2-digit', minute: '2-digit', day: 'numeric', month: 'short' });

/**
 * @returns {{ canCancel: boolean, cancelReason: string|null, canReschedule: boolean, rescheduleReason: string|null, cancelUntil: string|null }}
 */
export function customerOrderPolicy(order, now = new Date()) {
  const stages = stageOf(order);
  const locked = stages.some(s => LOCKED_STAGES.includes(s));
  const isExpress = order?.deliveryType === 'express';
  const result = { canCancel: false, cancelReason: null, canReschedule: false, rescheduleReason: null, cancelUntil: null };

  if (locked) {
    const msg = stages.includes('CANCELLED') ? 'This order is already cancelled.' : 'Your order has been packed, so it can no longer be cancelled or rescheduled. Please contact support.';
    return { ...result, cancelReason: msg, rescheduleReason: msg };
  }

  if (isExpress) {
    const created = new Date(order?.createdAt || 0).getTime();
    const until = created + POLICY.expressCancelWindowMs;
    result.rescheduleReason = 'Express orders cannot be rescheduled.';
    if (created && now.getTime() <= until) {
      return { ...result, canCancel: true, cancelUntil: new Date(until).toISOString() };
    }
    return { ...result, cancelReason: 'Express orders can be cancelled free within 5 minutes of ordering. Please contact support.' };
  }

  const start = slotStartOf(order);
  if (!start) {
    // Slot unknown (legacy order): keep the previous behaviour of allowing cancellation before packing.
    return { ...result, canCancel: true, rescheduleReason: 'This order has no scheduled slot to change.' };
  }
  const cutoff = start.getTime() - POLICY.scheduledCutoffMs;
  const created = new Date(order?.createdAt || 0).getTime();
  const graceUntil = created ? created + POLICY.graceAfterOrderMs : 0;
  if (now.getTime() > cutoff && now.getTime() <= graceUntil) {
    // Inside the 2-hour window but just placed: allow a free cancel (no reschedule).
    return { ...result, canCancel: true, cancelUntil: new Date(graceUntil).toISOString(), rescheduleReason: 'Changes close 2 hours before your slot.' };
  }
  if (now.getTime() > cutoff) {
    const msg = `Changes close 2 hours before your slot (cut-off was ${fmtTime(new Date(cutoff))}). Please contact support.`;
    return { ...result, cancelReason: msg, rescheduleReason: msg };
  }
  result.canCancel = true;
  result.cancelUntil = new Date(cutoff).toISOString();
  if (order?.groupOrderId) {
    // The whole building's orders travel together in the group's slot.
    result.rescheduleReason = `This order is delivered with your building group (${order.groupBuilding || 'group order'}), so its time cannot be changed. You can still cancel it.`;
  } else if ((Number(order?.rescheduleCount) || 0) >= POLICY.maxReschedules) {
    result.rescheduleReason = `An order can be rescheduled at most ${POLICY.maxReschedules} times.`;
  } else if (String(order?.paymentStatus || '').toUpperCase() === 'PENDING_PAYMENT' || stages.includes('PENDING_PAYMENT')) {
    result.rescheduleReason = 'Complete payment before rescheduling.';
  } else {
    result.canReschedule = true;
  }
  return result;
}
