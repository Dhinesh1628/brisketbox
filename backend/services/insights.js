/**
 * Website traffic counters, the error list and the daily report shown to admins.
 */
import crypto from 'crypto';
import mongoose from 'mongoose';
import { DailyTraffic, Feedback, ErrorEvent } from '../models/Insights.js';
import { Membership } from '../models/Membership.js';
import { Order } from '../models/Order.js';
import { User } from '../models/User.js';

const DAY_MS = 24 * 60 * 60 * 1000;
const IST_MS = 5.5 * 60 * 60 * 1000;

export const insightsReady = () => mongoose.connection.readyState === 1;
export const istDay = (date) => new Date(new Date(date).getTime() + IST_MS).toISOString().slice(0, 10);

// Only these names are ever stored, so a visitor cannot write their own keys into the database.
const PAGES = ['home', 'catalog', 'product', 'membership', 'blog', 'careers', 'partners', 'testimonials', 'faq', 'about', 'contact',
  'privacy', 'terms', 'refund-policy', 'delivery', 'group', 'tracking', 'dashboard', 'passport', 'app'];
export const EVENTS = ['add_to_cart', 'begin_checkout', 'purchase', 'sign_up', 'membership_purchase', 'contact'];

export function pageName(path) {
  const first = String(path || '/').split(/[?#]/)[0].split('/')[1] || 'home';
  if (first === 'category') return 'catalog';
  return PAGES.includes(first) ? first : 'other';
}

export function sourceName(referrer, campaign) {
  const text = `${campaign || ''} ${referrer || ''}`.toLowerCase();
  if (!text.trim() || /brisketbox\.(cv|vercel)/.test(text)) return 'direct';
  const known = [['app', /brisketbox-app/], ['google', /google/], ['instagram', /instagram/], ['facebook', /facebook|fb\./], ['whatsapp', /whatsapp|wa\.me/], ['youtube', /youtu/], ['bing', /bing/], ['x', /twitter|t\.co\b/], ['linkedin', /linkedin|lnkd/]];
  return known.find(([, pattern]) => pattern.test(text))?.[0] || 'other';
}

const BOTS = /bot|crawl|spider|slurp|preview|headless|lighthouse|facebookexternalhit|whatsapp\/|curl|wget|python|uptime|monitor/i;

export async function recordHit({ path, newVisit, referrer, campaign, event }, userAgent) {
  if (!insightsReady() || !userAgent || BOTS.test(userAgent)) return;
  const inc = {};
  if (event) {
    if (!EVENTS.includes(event)) return;
    inc[`events.${event}`] = 1;
  } else {
    inc.pageViews = 1;
    inc[`pages.${pageName(path)}`] = 1;
    if (newVisit) {
      inc.visits = 1;
      inc[`sources.${sourceName(referrer, campaign)}`] = 1;
    }
  }
  const update = () => DailyTraffic.updateOne({ day: istDay(Date.now()) }, { $inc: inc }, { upsert: true });
  // two first visitors of the day can both try to create the row; the second simply tries again
  await update().catch((err) => (err.code === 11000 ? update() : Promise.reject(err)));
}

export async function recordError(kind, message, page = '') {
  if (!insightsReady()) return;
  const clean = String(message || 'Unknown error').replace(/[\r\n]+/g, ' ').slice(0, 300);
  const where = String(page || '').split(/[?#]/)[0].slice(0, 120);
  const key = crypto.createHash('sha1').update(`${kind}|${clean}|${where}`).digest('hex');
  try {
    // a flood of made-up messages must not fill the database
    if (!(await ErrorEvent.exists({ key })) && (await ErrorEvent.estimatedDocumentCount()) >= 500) return;
    await ErrorEvent.updateOne({ key }, { $set: { kind, message: clean, page: where, lastAt: new Date() }, $inc: { count: 1 } }, { upsert: true });
  } catch (err) {
    console.warn('[insights] could not record error:', err.message);
  }
}

// an order counts once it is real: not an abandoned, failed or cancelled checkout
const NOT_ORDERS = ['PENDING_PAYMENT', 'FAILED', 'EXPIRED', 'CANCELLED'];

export async function buildReport(days) {
  const today = istDay(Date.now());
  const keys = Array.from({ length: days }, (_, i) => istDay(Date.now() - i * DAY_MS));
  const since = new Date(Date.parse(`${keys[keys.length - 1]}T00:00:00Z`) - IST_MS);
  const real = { orderStatus: { $nin: NOT_ORDERS } };

  const [traffic, users, orders, firstOrders, memberships, feedback, ratings, errors, latest] = await Promise.all([
    DailyTraffic.find({ day: { $in: keys } }).lean(),
    User.find({ role: 'customer', createdAt: { $gte: since } }, { createdAt: 1, authProvider: 1 }).lean(),
    Order.find({ ...real, createdAt: { $gte: since } }, { createdAt: 1, totalAmount: 1, total: 1 }).lean(),
    Order.aggregate([{ $match: real }, { $group: { _id: '$userId', first: { $min: '$createdAt' } } }, { $match: { first: { $gte: since } } }]),
    Membership.find({ status: 'ACTIVE', createdAt: { $gte: since } }, { createdAt: 1, amount: 1 }).lean(),
    Feedback.find({ createdAt: { $gte: since } }).sort({ createdAt: -1 }).limit(200).lean(),
    Order.find({ customerRating: { $ne: null }, createdAt: { $gte: since } }, { id: 1, customerRating: 1 }).sort({ createdAt: -1 }).limit(200).lean(),
    ErrorEvent.find().sort({ lastAt: -1 }).limit(30).lean(),
    User.countDocuments({ role: 'customer' })
  ]);

  const rows = new Map(keys.map((day) => [day, { day, visits: 0, pageViews: 0, signups: 0, googleSignups: 0, orders: 0, firstOrders: 0, revenue: 0, memberships: 0, feedback: 0 }]));
  const add = (date, field, amount = 1) => { const row = rows.get(istDay(date)); if (row) row[field] += amount; };
  const sum = { pages: {}, sources: {}, events: {} };
  for (const t of traffic) {
    const row = rows.get(t.day);
    row.visits = t.visits;
    row.pageViews = t.pageViews;
    for (const group of Object.keys(sum)) {
      for (const [name, n] of Object.entries(t[group] || {})) sum[group][name] = (sum[group][name] || 0) + n;
    }
  }
  users.forEach((u) => { add(u.createdAt, 'signups'); if (u.authProvider === 'google') add(u.createdAt, 'googleSignups'); });
  orders.forEach((o) => { add(o.createdAt, 'orders'); add(o.createdAt, 'revenue', Number(o.totalAmount ?? o.total) || 0); });
  firstOrders.forEach((o) => add(o.first, 'firstOrders'));
  memberships.forEach((m) => { add(m.createdAt, 'memberships'); add(m.createdAt, 'revenue', Number(m.amount) || 0); });
  feedback.forEach((f) => add(f.createdAt, 'feedback'));

  const daily = [...rows.values()];
  const totals = daily.reduce((acc, row) => {
    for (const [k, v] of Object.entries(row)) if (k !== 'day') acc[k] = (acc[k] || 0) + v;
    return acc;
  }, {});
  const stars = ratings.flatMap((o) => [o.customerRating.riderRating, o.customerRating.shopRating]).filter(Number.isFinite);
  const average = (list) => (list.length ? Math.round((list.reduce((a, b) => a + b, 0) / list.length) * 10) / 10 : null);

  return {
    today,
    customers: latest,
    totals,
    daily,
    ...sum,
    feedback: feedback.map((f) => ({ id: String(f._id), rating: f.rating, comment: f.comment, page: f.page, createdAt: f.createdAt })),
    feedbackAverage: average(feedback.map((f) => f.rating)),
    deliveryAverage: average(stars),
    deliveryComments: ratings.filter((o) => o.customerRating.comment).slice(0, 20).map((o) => ({ orderId: o.id, ...o.customerRating })),
    errors: errors.map(({ kind, message, page, count, lastAt }) => ({ kind, message, page, count, lastAt }))
  };
}
