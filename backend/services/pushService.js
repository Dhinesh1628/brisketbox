import crypto from 'crypto';
import mongoose from 'mongoose';
import * as webpush from 'web-push';
import { PushSubscription } from '../models/PushSubscription.js';
import { User } from '../models/User.js';
import { db } from '../db.js';

/**
 * Web Push notifications (works with the browser tab closed).
 * Enabled only when VAPID_PUBLIC_KEY and VAPID_PRIVATE_KEY are set; otherwise every call is a no-op.
 * Generate keys once with:  npx web-push generate-vapid-keys
 */
// Values pasted into a dashboard often pick up spaces, line breaks or quotes; strip them.
const cleanEnv = (v) => String(v || '').trim().replace(/^["']+|["']+$/g, '').trim();
const PUBLIC_KEY = cleanEnv(process.env.VAPID_PUBLIC_KEY);
const PRIVATE_KEY = cleanEnv(process.env.VAPID_PRIVATE_KEY);
const SUBJECT = cleanEnv(process.env.VAPID_SUBJECT) || 'https://brisketbox.vercel.app';

/**
 * Config self-check without revealing secrets: does the private key actually produce the public
 * key we hand to browsers, and is the subject a valid mailto:/https: URL? A mismatch is the usual
 * cause of Apple's 403 "BadJwtToken".
 */
function checkVapidConfig() {
  let keyPairMatches = false;
  try {
    const ecdh = crypto.createECDH('prime256v1');
    ecdh.setPrivateKey(Buffer.from(PRIVATE_KEY, 'base64url'));
    keyPairMatches = ecdh.getPublicKey('base64url', 'uncompressed') === PUBLIC_KEY;
  } catch {
    keyPairMatches = false;
  }
  const subjectOk = /^mailto:[^\s@]+@[^\s@]+$/.test(SUBJECT) || /^https:\/\/[^\s]+$/.test(SUBJECT);
  return { keyPairMatches, subjectOk };
}

let enabled = false;
let configCheck = { keyPairMatches: false, subjectOk: false };
if (PUBLIC_KEY && PRIVATE_KEY) {
  configCheck = checkVapidConfig();
  if (!configCheck.keyPairMatches) console.warn('[Push] VAPID_PRIVATE_KEY does not match VAPID_PUBLIC_KEY; pushes will be rejected (BadJwtToken).');
  if (!configCheck.subjectOk) console.warn('[Push] VAPID_SUBJECT must be a mailto: address or an https:// URL.');
  try {
    webpush.setVapidDetails(SUBJECT, PUBLIC_KEY, PRIVATE_KEY);
    enabled = true;
  } catch (err) {
    console.warn('[Push] Invalid VAPID configuration, push disabled:', err.message);
  }
}
export const getPushConfigCheck = () => ({ ...configCheck });

let publicKey = PUBLIC_KEY;
export const isPushEnabled = () => enabled;
export const getPushPublicKey = () => (enabled ? publicKey : null);

// Test hook: lets tests capture sends without a real push service.
let sender = (sub, payload) => webpush.sendNotification(sub, payload, { TTL: 300 });
export function __setPushSenderForTests(fn, { forceEnabled = true, testPublicKey = 'test-public-key' } = {}) {
  sender = fn;
  enabled = forceEnabled;
  publicKey = forceEnabled ? (PUBLIC_KEY || testPublicKey) : PUBLIC_KEY;
}

const isMongo = () => Boolean(mongoose.connection && mongoose.connection.readyState === 1);
const memSubs = []; // in-memory fallback (local dev / tests without Mongo)

export async function saveSubscription(user, sub, userAgent = '') {
  if (!sub || typeof sub.endpoint !== 'string' || !sub.endpoint.startsWith('https://') ||
      !sub.keys || typeof sub.keys.p256dh !== 'string' || typeof sub.keys.auth !== 'string') {
    const err = new Error('Invalid push subscription');
    err.statusCode = 400;
    throw err;
  }
  const doc = { userId: user.id, role: user.role, endpoint: sub.endpoint, keys: { p256dh: sub.keys.p256dh, auth: sub.keys.auth }, userAgent: String(userAgent).slice(0, 200) };
  if (isMongo()) {
    // Re-subscribing from the same browser (or a browser that changed user) re-points the endpoint.
    await PushSubscription.findOneAndUpdate({ endpoint: sub.endpoint }, { $set: doc }, { upsert: true });
  } else {
    const i = memSubs.findIndex(s => s.endpoint === sub.endpoint);
    if (i >= 0) memSubs[i] = doc; else memSubs.push(doc);
  }
}

export async function removeSubscription(userId, endpoint) {
  if (isMongo()) await PushSubscription.deleteOne({ userId, endpoint });
  else {
    const i = memSubs.findIndex(s => s.userId === userId && s.endpoint === endpoint);
    if (i >= 0) memSubs.splice(i, 1);
  }
}

async function subsForUsers(userIds) {
  if (userIds.length === 0) return [];
  if (isMongo()) return PushSubscription.find({ userId: { $in: userIds } }).lean();
  return memSubs.filter(s => userIds.includes(s.userId));
}

async function dropEndpoint(endpoint) {
  if (isMongo()) await PushSubscription.deleteOne({ endpoint });
  else {
    const i = memSubs.findIndex(s => s.endpoint === endpoint);
    if (i >= 0) memSubs.splice(i, 1);
  }
}

// Keep the serverless function alive until sends finish (Vercel freezes it after the response).
async function keepAlive(promise) {
  try {
    const { waitUntil } = await import('@vercel/functions');
    waitUntil(promise);
  } catch {
    // Not on Vercel: the Node process stays up anyway.
  }
  return promise;
}

// Sends still in flight. Serverless platforms may freeze the function as soon as the response is
// written, so the response middleware (flushPendingPushes) waits for these first, capped in time.
const pending = new Set();

/** Await in-flight push sends, at most `maxMs`. Resolves immediately when nothing is pending. */
export async function flushPendingPushes(maxMs = 3000) {
  if (pending.size === 0) return;
  await Promise.race([
    Promise.allSettled([...pending]),
    new Promise(r => setTimeout(r, maxMs))
  ]);
}

const endpointHost = (endpoint) => { try { return new URL(endpoint).host; } catch { return 'unknown'; } };

/** Deliver one payload to the given subscriptions; returns a per-device result (never throws). */
async function deliver(subs, payload) {
  return Promise.all(subs.map(async (s) => {
    try {
      const res = await sender({ endpoint: s.endpoint, keys: s.keys }, payload);
      return { ok: true, host: endpointHost(s.endpoint), statusCode: res?.statusCode ?? 201 };
    } catch (err) {
      // 404/410: the browser revoked the subscription; forget it.
      if (err && (err.statusCode === 404 || err.statusCode === 410)) await dropEndpoint(s.endpoint).catch(() => {});
      console.warn('[Push] send failed:', endpointHost(s.endpoint), err?.statusCode || '', err?.body || err?.message || '');
      return { ok: false, host: endpointHost(s.endpoint), statusCode: err?.statusCode ?? null, message: String(err?.body || err?.message || 'send failed').slice(0, 300) };
    }
  }));
}

/** Send one notification to every device of the given users. Never throws. */
export function pushToUsers(userIds, { title, body, url = '/', tag }) {
  const ids = [...new Set((userIds || []).filter(Boolean))];
  if (!enabled || ids.length === 0) return Promise.resolve(0);
  const payload = JSON.stringify({ title, body, url, tag });
  const work = (async () => {
    const results = await deliver(await subsForUsers(ids), payload);
    return results.filter(r => r.ok).length;
  })().catch(err => { console.warn('[Push] error:', err.message); return 0; });
  pending.add(work);
  work.finally(() => pending.delete(work));
  return keepAlive(work);
}

/** Diagnostic: send a test notification to the caller's own devices and report what happened. */
const HOME_FOR_ROLE = { partner: '/partner', rider: '/rider', admin: '/admin', customer: '/tracking' };

export async function sendTestNotification(userId, role) {
  if (!enabled) return { enabled: false, subscriptions: 0, results: [] };
  const subs = await subsForUsers([userId]);
  // Tapping the test opens the user's own portal, the same place their real alerts open.
  const url = HOME_FOR_ROLE[role] || '/';
  const payload = JSON.stringify({ title: 'BrisketBox test', body: 'Notifications are working on this device.', url, tag: 'push-test' });
  const results = await deliver(subs, payload);
  return { enabled: true, subscriptions: subs.length, results, config: getPushConfigCheck() };
}

/** Users who operate a partner shop key (orders store partnerId = shopId || user id). */
async function partnerUserIds(partnerId) {
  if (!partnerId) return [];
  if (isMongo()) {
    const users = await User.find({ role: 'partner', $or: [{ shopId: partnerId }, { id: partnerId }] }, { id: 1 }).lean();
    return users.map(u => u.id);
  }
  return (db.get('users') || []).filter(u => u.role === 'partner' && (u.shopId === partnerId || u.id === partnerId)).map(u => u.id);
}

const orderRef = (order) => order.orderNumber || order.id;

/** New order for a shop: they have 3 minutes to accept. */
export async function notifyPartnerNewOrder(order) {
  if (!enabled || !order?.partnerId) return 0;
  return pushToUsers(await partnerUserIds(order.partnerId), {
    title: 'New order received',
    body: `Order #${orderRef(order)}: accept within 3 minutes or it moves to another shop.`,
    url: '/partner',
    tag: `partner-order-${order.id}`
  });
}

/** New delivery run offered to a rider. */
export function notifyRiderNewRun(order) {
  if (!order?.riderId) return Promise.resolve(0);
  return pushToUsers([order.riderId], {
    title: 'New delivery run',
    body: `Order #${orderRef(order)} is assigned to you. Open the app to accept.`,
    url: '/rider',
    tag: `rider-run-${order.id}`
  });
}

const CUSTOMER_MESSAGES = {
  PREPARING: ['Your order is being prepared', 'The butcher has started cutting and packing your order.'],
  READY_FOR_PICKUP: ['Packed and ready', 'Your order is sealed in its cold box and waiting for the rider.'],
  OUT_FOR_DELIVERY: ['Out for delivery', 'Your rider is on the way. Keep your delivery PIN ready.'],
  ARRIVED: ['Rider has arrived', 'Your rider is at your door. Share your delivery PIN to receive the order.'],
  DELIVERED: ['Delivered', 'Enjoy your order! Thank you for choosing BrisketBox.'],
  CANCELLED: ['Order cancelled', 'Your order was cancelled. Any payment will be refunded as per policy.'],
  RETURNED_TO_HUB: ['Delivery attempt failed', 'We could not reach you. Contact support to reschedule.']
};

/** Order stage change for the customer. Unknown stages are ignored (no noise). */
export function notifyCustomerStatus(order, stage) {
  const msg = CUSTOMER_MESSAGES[String(stage || '').toUpperCase()];
  if (!msg || !order?.userId) return Promise.resolve(0);
  return pushToUsers([order.userId], {
    title: msg[0],
    body: `Order #${orderRef(order)}: ${msg[1]}`,
    url: '/tracking',
    tag: `order-${order.id}`
  });
}

/** Called wherever an order is (re)dispatched: tells the assigned shop and rider. */
export function notifyOrderDispatched(order) {
  return Promise.all([notifyPartnerNewOrder(order), notifyRiderNewRun(order)]).catch(() => {});
}
