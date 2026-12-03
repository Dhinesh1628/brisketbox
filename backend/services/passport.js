import crypto from 'crypto';
import { findRecentWeighedOrders } from './dataAccess.js';

/**
 * Freshness passport: a public page (reached from the QR code on the seal label) that proves where
 * and when an order was cut and packed, what it weighed and how cold it was kept.
 *
 * It is public, so it carries no personal data: no customer name, phone, address, PIN, pickup code,
 * payment details or rider identity. The token is random (72 bits), so passports cannot be listed or
 * guessed from order numbers or seal tags.
 */
export const SAFE_MAX_TEMP_C = 4;

export function newPassportToken() {
  return crypto.randomBytes(9).toString('base64url'); // 12 URL-safe characters
}

export function isPassportToken(value) {
  return typeof value === 'string' && /^[A-Za-z0-9_-]{12}$/.test(value);
}

const firstName = (name) => (typeof name === 'string' && name.trim() ? name.trim().split(/\s+/)[0] : null);

function stageOf(order) {
  const s = String(order.lifecycleStatus || order.orderStatus || '').toUpperCase();
  if (s === 'DELIVERED') return 'delivered';
  if (['OUT_FOR_DELIVERY', 'ARRIVED'].includes(s)) return 'on_the_way';
  if (s === 'CANCELLED') return 'cancelled';
  return 'packed';
}

/** Share of the shop's recent weighed orders that were packed at full weight. */
export async function shopWeightRecord(partnerId) {
  const recent = await findRecentWeighedOrders(partnerId, 100);
  if (recent.length === 0) return null;
  const full = recent.filter(o => o.weightReport?.allFull).length;
  return { orders: recent.length, fullWeightPercent: Math.round((full / recent.length) * 100) };
}

export function buildPassport(order, { shopRecord = null } = {}) {
  const ts = order.lifecycleTimestamps || {};
  const temps = (Array.isArray(order.tempLog) ? order.tempLog : [])
    .filter(t => t && Number.isFinite(Number(t.temp)))
    .map(t => ({
      at: t.at || null,
      time: t.time || null,
      temp: Number(t.temp),
      source: t.source === 'SENSOR' ? 'sensor' : 'staff check'
    }));
  const values = temps.map(t => t.temp);

  const report = order.weightReport && Array.isArray(order.weightReport.items) ? order.weightReport : null;
  const items = (order.items || []).map(it => {
    const line = report?.items.find(l => l.productId === it.productId);
    return {
      name: it.name,
      cutStyle: it.cutStyle || null,
      packSize: it.netWeight || it.unit || null,
      quantity: Number(it.quantity) || 1,
      orderedGrams: line?.orderedGrams ?? null,
      packedGrams: line?.packedGrams ?? null,
      weightStatus: line?.status ?? null,
      refund: line?.refund ?? 0
    };
  });

  return {
    orderRef: String(order.orderNumber || order.id || '').slice(-6).toUpperCase(),
    stage: stageOf(order),
    sealTag: order.sealTag || null,
    batchLotId: order.batchLotId || null,
    shop: {
      name: order.partnerName || 'BrisketBox partner shop',
      butcher: firstName(order.butcherName),
      city: order.city || null,
      record: shopRecord
    },
    timeline: {
      orderedAt: order.createdAt ? new Date(order.createdAt).toISOString() : null,
      cuttingStartedAt: ts.preparingAt || null,
      packedAt: ts.packedAt || null,
      pickedUpAt: ts.pickedUpAt || ts.outForDeliveryAt || null,
      deliveredAt: ts.deliveredAt || order.deliveredAt || null
    },
    items,
    weight: report ? { allFull: Boolean(report.allFull), totalRefund: Number(report.totalRefund) || 0 } : null,
    coldChain: {
      readings: temps,
      count: temps.length,
      min: values.length ? Math.min(...values) : null,
      max: values.length ? Math.max(...values) : null,
      safeMaxC: SAFE_MAX_TEMP_C,
      allSafe: values.length > 0 && values.every(v => v <= SAFE_MAX_TEMP_C)
    },
    packPhotoUrl: order.packPhotoId ? `/api/pack-photos/${order.packPhotoId}` : null
  };
}
