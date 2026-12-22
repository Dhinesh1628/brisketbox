import crypto from 'crypto';
import { findOrders, updateOrder } from './dataAccess.js';

// One checkout attempt must produce one order, however many times the request arrives
// (a double tap, a retry after a timeout, a flaky connection). The app sends an Idempotency-Key per attempt;
// older clients get a short-window fingerprint of the cart instead.
const REPLAY_WINDOW_MS = 10 * 60 * 1000;
const FINGERPRINT_WINDOW_MS = 15 * 1000;
const inFlight = new Map();

function requestKey(req, userId) {
  const given = String(req.get('Idempotency-Key') || '').trim();
  if (/^[A-Za-z0-9_-]{8,100}$/.test(given)) return { key: given, explicit: true };
  const b = req.body || {};
  const items = (Array.isArray(b.items) ? b.items : [])
    .map(i => `${i?.productId}|${i?.selectedWeight || i?.weight || ''}|${i?.cutStyle || ''}|${i?.quantity}`)
    .sort().join(',');
  const raw = [userId, items, b.deliveryAddress, b.deliverySlotId || b.deliverySlot, b.deliveryType, b.couponCode, b.useWallet, b.paymentMethod, b.tipAmount]
    .map(v => String(v ?? '')).join('~');
  return { key: `fp_${crypto.createHash('sha256').update(raw).digest('hex').slice(0, 40)}`, explicit: false };
}

/**
 * Express middleware for the routes that place an order. Signed-in customers only: guests have no stable identity to scope a key to.
 * @param resolveUser  async (req) => user | null
 * @param replay       (existingOrder) => JSON body returned when this attempt was already placed
 * @param persist      when true the key is saved onto the order after a successful response (for routes that build the order elsewhere)
 */
export function orderIdempotency({ resolveUser = async (req) => req.user, replay, persist = false } = {}) {
  return async (req, res, next) => {
    try {
      const user = await resolveUser(req);
      // Guests have no account to scope a cart fingerprint to, so they are protected only when their app sends a key
      const owner = user?.id || 'guest';
      const { key, explicit } = requestKey(req, owner);
      if (!user?.id && !explicit) return next();
      const scope = `${owner}:${key}`;

      // 1. The same attempt is still being processed: wait for it and give both callers the same answer
      const running = inFlight.get(scope);
      if (running) {
        const done = await running;
        return res.status(done.status).json(done.body);
      }

      // 2. The same attempt already finished (even on another server): return that order
      const windowMs = explicit ? REPLAY_WINDOW_MS : FINGERPRINT_WINDOW_MS;
      const candidates = user?.id ? await findOrders({ userId: user.id }) : await findOrders({ requestKey: key });
      const earlier = candidates
        .find(o => o.requestKey === key && Date.now() - new Date(o.createdAt).getTime() < windowMs);
      if (earlier) return res.status(200).json(replay ? replay(earlier) : { ...earlier, duplicate: true });

      let settle;
      inFlight.set(scope, new Promise(resolve => { settle = resolve; }));
      const send = res.json.bind(res);
      res.json = (body) => {
        settle?.({ status: res.statusCode, body });
        settle = null;
        if (persist && res.statusCode < 300) {
          const id = body?.orderId || body?.order?.id || body?.id;
          if (id) updateOrder(id, { requestKey: key }).catch(() => {});
        }
        return send(body);
      };
      res.on('close', () => {
        settle?.({ status: 503, body: { error: 'The order request was interrupted. Please check your orders before trying again.' } });
        inFlight.delete(scope);
      });
      req.orderRequestKey = key;
      next();
    } catch (err) {
      next(err);
    }
  };
}
