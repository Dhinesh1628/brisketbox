/**
 * Delivery Slot Configuration
 * Timezone: Asia/Kolkata (IST: UTC+5:30)
 */

export const DELIVERY_CONFIG = {
  TIMEZONE: 'Asia/Kolkata',
  OPENING_HOUR: 6, // 06:00 IST
  CLOSING_HOUR: 22, // 22:00 IST
  CUTOFF_MINUTES_BEFORE_SLOT: Number(process.env.DELIVERY_SLOT_CUTOFF_MINUTES) || 45,
  MAX_ORDERS_PER_SLOT: Number(process.env.MAX_ORDERS_PER_SLOT) || Number(process.env.SLOT_ORDER_LIMIT) || 10,
  DAYS_AHEAD: 2, // Today and Tomorrow (regular ordering; later days are pre-orders, see PREBOOK_DAYS)
  SLOT_WINDOWS: [
    { startHour: 6, endHour: 8, label: '06:00 AM - 08:00 AM' },
    { startHour: 8, endHour: 10, label: '08:00 AM - 10:00 AM' },
    { startHour: 10, endHour: 12, label: '10:00 AM - 12:00 PM' },
    { startHour: 12, endHour: 14, label: '12:00 PM - 02:00 PM' },
    { startHour: 14, endHour: 16, label: '02:00 PM - 04:00 PM' },
    { startHour: 16, endHour: 18, label: '04:00 PM - 06:00 PM' },
    { startHour: 18, endHour: 20, label: '06:00 PM - 08:00 PM' },
    { startHour: 20, endHour: 22, label: '08:00 PM - 10:00 PM' }
  ]
};

// How many days customers can book (today counts as day 1). Days after tomorrow are pre-orders:
// the shop sees them under "Upcoming" and starts cutting on the delivery day.
export const PREBOOK_DAYS = Math.min(14, Math.max(2, Number(process.env.PREBOOK_DAYS) || 7));
// Cash-on-delivery pre-orders a customer may have open at once (limits no-shows on festival days).
export const MAX_OPEN_COD_PREORDERS = Number(process.env.MAX_OPEN_COD_PREORDERS) || 2;
// Delivery fee for an order in an apartment group (instead of the normal fee; free above ₹499 as usual).
export const GROUP_DELIVERY_FEE = Number.isFinite(Number(process.env.GROUP_DELIVERY_FEE)) && process.env.GROUP_DELIVERY_FEE !== undefined
  ? Math.max(0, Number(process.env.GROUP_DELIVERY_FEE))
  : 20;

export const MAX_TIP_INR = Number(process.env.MAX_TIP_INR) || 200;
export const SLOT_HOLD_MINUTES = Number(process.env.SLOT_HOLD_MINUTES) || 15;
export const MAX_USER_ACTIVE_HOLDS = Number(process.env.MAX_USER_ACTIVE_HOLDS) || 2;
