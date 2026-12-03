/**
 * Billing by actual packed weight (Licious-style "final bill based on actual weight"), with a
 * customer-friendly rule: an underweight pack is refunded proportionally; an overweight pack is
 * never charged extra. Small scale differences (within TOLERANCE) are ignored.
 */
export const WEIGHT_TOLERANCE = 0.02; // 2%
const MAX_PLAUSIBLE_FACTOR = 3; // ignore obviously mistyped readings (e.g. 50000g for a 500g pack)

/** Grams for one pack from a label like "500g", "1kg", "1.5 kg", "800 g". Null when not weight-based (e.g. "12 Eggs"). */
export function packGrams(label) {
  const s = String(label || '').toLowerCase().replace(/\s+/g, '');
  const kg = s.match(/(\d+(?:\.\d+)?)kg/);
  if (kg) return Math.round(parseFloat(kg[1]) * 1000);
  const g = s.match(/(\d+(?:\.\d+)?)g(?!r)/);
  if (g) return Math.round(parseFloat(g[1]));
  return null;
}

/**
 * A scale reading in grams: a number, or a label such as "482g" / "1.2 kg" (the shop app sends
 * "500g"). Returns null for anything that is not a usable non-negative weight.
 */
export function parseGrams(value) {
  if (typeof value === 'number') return Number.isFinite(value) && value >= 0 ? Math.round(value) : null;
  if (typeof value !== 'string' || !value.trim()) return null;
  const labelled = packGrams(value);
  if (labelled !== null) return labelled;
  const n = Number(value.trim());
  return Number.isFinite(n) && n >= 0 ? Math.round(n) : null;
}

// Match by product id; fall back to position only for entries that carry no product id at all,
// so one item's reading can never be applied to a different item.
function prepEntryFor(item, idx, prep) {
  const byId = prep.find(p => p && p.productId && p.productId === item.productId);
  const byPosition = prep[idx] && !prep[idx].productId ? prep[idx] : undefined;
  return byId || byPosition;
}

/**
 * Pure calculation. Ordered grams come from the order (server data), never from the client;
 * only the weighed grams come from the butcher's scale entries.
 * @returns {{ amount: number, items: Array }} amount in whole rupees (0 when nothing to refund)
 */
export function computeWeightAdjustment(order, itemPrepList) {
  const items = Array.isArray(order?.items) ? order.items : [];
  const prep = Array.isArray(itemPrepList) ? itemPrepList : [];
  const lines = [];

  items.forEach((item, idx) => {
    const pack = packGrams(item.netWeight || item.unit);
    if (!pack) return; // not sold by weight
    const qty = Number(item.quantity) || 1;
    const orderedGrams = pack * qty;
    const entry = prepEntryFor(item, idx, prep);
    const packed = Number(entry?.weighedGrams);
    if (!Number.isFinite(packed) || packed < 0 || packed > orderedGrams * MAX_PLAUSIBLE_FACTOR) return;
    if (packed >= orderedGrams * (1 - WEIGHT_TOLERANCE)) return; // full weight, or within scale tolerance

    const lineTotal = (Number(item.price) || 0) * qty;
    const refund = Math.round(lineTotal * ((orderedGrams - packed) / orderedGrams));
    if (refund > 0) {
      lines.push({ productId: item.productId, name: item.name, orderedGrams, packedGrams: Math.round(packed), refund });
    }
  });

  // Never refund more than was charged for the goods (after any coupon discount).
  const goodsPaid = Math.max(0, (Number(order?.subtotal) || 0) - (Number(order?.discountAmount) || 0));
  const raw = lines.reduce((s, l) => s + l.refund, 0);
  const amount = goodsPaid > 0 ? Math.min(raw, goodsPaid) : raw;
  return { amount, items: lines };
}

/**
 * The customer-facing "honest weight" record: ordered vs packed grams for every line sold by
 * weight. `refunds` are the rupee amounts actually refunded (from computeWeightAdjustment), so the
 * receipt never shows a refund that was not made.
 *
 * Line status: 'full' (at or above the ordered weight, within scale tolerance), 'under' (refunded),
 * or 'unweighed' (no usable scale reading). `allFull` is true only when every weighed line was full
 * and at least one line was weighed.
 */
export function buildWeightReport(order, itemPrepList, adjustment = null) {
  const refundLines = Array.isArray(adjustment?.items) ? adjustment.items : [];
  const items = Array.isArray(order?.items) ? order.items : [];
  const prep = Array.isArray(itemPrepList) ? itemPrepList : [];
  const lines = [];

  items.forEach((item, idx) => {
    const pack = packGrams(item.netWeight || item.unit);
    if (!pack) return;
    const qty = Number(item.quantity) || 1;
    const orderedGrams = pack * qty;
    const raw = Number(prepEntryFor(item, idx, prep)?.weighedGrams);
    const plausible = Number.isFinite(raw) && raw >= 0 && raw <= orderedGrams * MAX_PLAUSIBLE_FACTOR;
    const refund = refundLines.find(l => l.productId === item.productId)?.refund || 0;
    lines.push({
      productId: item.productId,
      name: item.name,
      orderedGrams,
      packedGrams: plausible ? Math.round(raw) : null,
      status: !plausible ? 'unweighed' : (raw >= orderedGrams * (1 - WEIGHT_TOLERANCE) ? 'full' : 'under'),
      refund
    });
  });

  const weighed = lines.filter(l => l.status !== 'unweighed');
  return {
    items: lines,
    allFull: weighed.length > 0 && weighed.every(l => l.status === 'full'),
    // The amount really refunded (capped at what was paid for the goods), not the sum of lines.
    totalRefund: Number(adjustment?.amount) || 0
  };
}

/**
 * How to settle a refund: first reduce any cash still to be collected at the door (COD), and credit
 * the rest to the customer's BrisketBox wallet (prepaid / wallet-paid part).
 */
export function splitWeightRefund(order, amount) {
  const unpaid = String(order?.paymentStatus || '').toUpperCase() === 'PAID'
    ? 0
    : Math.max(0, Math.round(Number(order?.totalAmount ?? order?.total) || 0));
  const codReduced = Math.min(amount, unpaid);
  return { codReduced, walletCredited: amount - codReduced };
}
