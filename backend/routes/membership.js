import express from 'express';
import crypto from 'crypto';
import rateLimit from 'express-rate-limit';
import { authenticate, requireAdmin } from '../services/auth.js';
import { catchAsyncErrors } from '../services/asyncErrors.js';
import { getRazorpayClient } from '../services/razorpayClient.js';
import { Membership, MembershipPlan, MembershipSettings } from '../models/Membership.js';
import { getPlans, salesOpen, activeMembership, activateMembership, freeDeliveriesLeft, dbReady } from '../services/membershipService.js';

const router = catchAsyncErrors(express.Router());
const env = (name) => String(process.env[name] ?? '').trim().replace(/^["']|["']$/g, '');
const paymentsAvailable = () => Boolean(getRazorpayClient() && env('RAZORPAY_KEY_SECRET'));
const newId = (prefix) => `${prefix}_${crypto.randomBytes(10).toString('hex')}`;
const text = (value, max) => String(value ?? '').trim().slice(0, max);
const rupees = (value, max = 100000) => Math.min(max, Math.max(0, Math.round(Number(value) || 0)));

const planView = ({ _id, __v, createdAt, updatedAt, ...plan }) => plan;
const recordView = ({ id, planId, planName, billing, amount, status, startsAt, expiresAt, cancelledAt, createdAt, razorpayPaymentId }) =>
  ({ id, planId, planName, billing, amount, status, startsAt, expiresAt, cancelledAt, createdAt, paymentId: razorpayPaymentId || null });

const checkoutLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: process.env.NODE_ENV === 'test' ? 50000 : 10,
  standardHeaders: true,
  legacyHeaders: false,
  validate: { xForwardedForHeader: false, default: false },
  message: { error: 'Too many attempts. Please try again in a few minutes.' }
});

router.use((req, res, next) => {
  if (!dbReady()) return res.status(503).json({ error: 'Memberships are temporarily unavailable.' });
  res.set('Cache-Control', 'no-store');
  next();
});

router.get('/plans', async (req, res) => {
  const plans = (await getPlans()).filter((p) => p.enabled).map(planView);
  res.json({ plans, salesOpen: await salesOpen(), paymentsAvailable: paymentsAvailable() });
});

router.get('/me', authenticate, async (req, res) => {
  const [active, history] = await Promise.all([
    activeMembership(req.user.id),
    Membership.find({ userId: req.user.id, status: 'ACTIVE' }).sort({ createdAt: -1 }).limit(24).lean()
  ]);
  res.json({
    active: active && {
      ...recordView(active),
      freeDeliveryMin: active.freeDeliveryMin,
      freeDeliveries: active.freeDeliveries,
      freeDeliveriesLeft: await freeDeliveriesLeft(active),
      discountPercent: active.discountPercent,
      maxDiscount: active.maxDiscount
    },
    history: history.map(recordView)
  });
});

router.post('/checkout', checkoutLimiter, authenticate, async (req, res) => {
  if (!(await salesOpen())) return res.status(403).json({ error: 'Memberships are not on sale yet.' });
  if (!paymentsAvailable()) return res.status(503).json({ error: 'Online payment is not available right now.' });
  const billing = req.body?.billing === 'yearly' ? 'yearly' : 'monthly';
  const plan = (await getPlans()).find((p) => p.id === req.body?.planId && p.enabled);
  const amount = plan ? plan[billing === 'yearly' ? 'yearlyPrice' : 'monthlyPrice'] : 0;
  if (!plan || amount <= 0) return res.status(400).json({ error: 'Choose a paid plan.' });

  const current = await activeMembership(req.user.id);
  if (current && current.planId !== plan.id) {
    return res.status(409).json({ error: `You can switch plans when your ${current.planName} membership ends.` });
  }

  const order = await getRazorpayClient().orders.create({
    amount: amount * 100,
    currency: 'INR',
    receipt: newId('mem').slice(0, 40),
    notes: { type: 'membership', userId: req.user.id, planId: plan.id, billing }
  });
  await Membership.create({
    id: newId('mem'), userId: req.user.id, userName: req.user.name, userEmail: req.user.email,
    planId: plan.id, planName: plan.name, billing, amount, razorpayOrderId: order.id,
    freeDeliveryMin: plan.freeDeliveryMin, freeDeliveries: plan.freeDeliveries, discountPercent: plan.discountPercent, maxDiscount: plan.maxDiscount
  });
  res.status(201).json({ keyId: env('RAZORPAY_KEY_ID'), razorpayOrderId: order.id, amount: amount * 100, currency: 'INR', planName: plan.name });
});

router.post('/verify', authenticate, async (req, res) => {
  const orderId = text(req.body?.razorpay_order_id, 100);
  const paymentId = text(req.body?.razorpay_payment_id, 100);
  const signature = Buffer.from(text(req.body?.razorpay_signature, 200));
  const record = await Membership.findOne({ razorpayOrderId: orderId, userId: req.user.id }).lean();
  if (!record || !paymentsAvailable()) return res.status(404).json({ error: 'Payment not found.' });

  const expected = Buffer.from(crypto.createHmac('sha256', env('RAZORPAY_KEY_SECRET')).update(`${orderId}|${paymentId}`).digest('hex'));
  if (signature.length !== expected.length || !crypto.timingSafeEqual(signature, expected)) {
    return res.status(400).json({ error: 'We could not verify this payment.' });
  }
  const payment = await getRazorpayClient().payments.fetch(paymentId);
  if (payment.order_id !== orderId || payment.currency !== 'INR' || payment.amount !== record.amount * 100 || !['captured', 'authorized'].includes(payment.status)) {
    return res.status(400).json({ error: 'The payment does not match this membership.' });
  }
  res.json({ success: true, membership: recordView(await activateMembership(orderId, paymentId)) });
});

// Nothing renews by itself, so cancelling records the decision; the paid time is kept.
router.post('/cancel', authenticate, async (req, res) => {
  const result = await Membership.updateMany(
    { userId: req.user.id, status: 'ACTIVE', expiresAt: { $gt: new Date() }, cancelledAt: null },
    { cancelledAt: new Date() }
  );
  if (!result.modifiedCount) return res.status(400).json({ error: 'You have no membership to cancel.' });
  res.json({ success: true });
});

// ---- admin ----
const admin = catchAsyncErrors(express.Router());
admin.use(authenticate, requireAdmin);

admin.get('/plans', async (req, res) => {
  res.json({ plans: (await getPlans()).map(planView), salesOpen: await salesOpen(), paymentsAvailable: paymentsAvailable() });
});

function cleanPlan(body) {
  const plan = {
    name: text(body.name, 60),
    description: text(body.description, 200),
    monthlyPrice: rupees(body.monthlyPrice),
    yearlyPrice: rupees(body.yearlyPrice),
    benefits: (Array.isArray(body.benefits) ? body.benefits : []).map((b) => text(b, 120)).filter(Boolean).slice(0, 12),
    freeDeliveryMin: body.freeDeliveryMin === null || body.freeDeliveryMin === '' || body.freeDeliveryMin === undefined ? null : rupees(body.freeDeliveryMin),
    freeDeliveries: body.freeDeliveries === null || body.freeDeliveries === '' || body.freeDeliveries === undefined ? null : rupees(body.freeDeliveries, 100),
    discountPercent: rupees(body.discountPercent, 50),
    maxDiscount: rupees(body.maxDiscount, 10000),
    priorityDelivery: body.priorityDelivery === true,
    combos: body.combos === true,
    earlyAccess: body.earlyAccess === true,
    support: text(body.support, 30) || 'Standard',
    popular: body.popular === true,
    enabled: body.enabled === true,
    order: rupees(body.order, 999)
  };
  if (!plan.name) return { error: 'Give the plan a name.' };
  if (Boolean(plan.monthlyPrice) !== Boolean(plan.yearlyPrice)) return { error: 'Set both a monthly and a yearly price, or leave both at 0 for a free plan.' };
  return { plan };
}

admin.post('/plans', async (req, res) => {
  const { plan, error } = cleanPlan(req.body || {});
  if (error) return res.status(400).json({ error });
  await getPlans();
  res.status(201).json(planView((await MembershipPlan.create({ id: newId('plan'), ...plan })).toObject()));
});

admin.put('/plans/:id', async (req, res) => {
  const { plan, error } = cleanPlan(req.body || {});
  if (error) return res.status(400).json({ error });
  const updated = await MembershipPlan.findOneAndUpdate({ id: String(req.params.id) }, plan, { returnDocument: 'after' }).lean();
  if (!updated) return res.status(404).json({ error: 'Plan not found.' });
  res.json(planView(updated));
});

admin.put('/settings', async (req, res) => {
  const open = req.body?.salesOpen === true;
  if (open) {
    // Never sell a discount the checkout would not give.
    const missing = (await getPlans()).find((p) => p.enabled && p.monthlyPrice > 0 && !p.discountPercent && p.benefits.some((b) => /discount/i.test(b)));
    if (missing) return res.status(400).json({ error: `${missing.name} promises a discount. Set its discount percentage, or remove that benefit, before opening sales.` });
  }
  await MembershipSettings.updateOne({ id: 'settings' }, { salesOpen: open }, { upsert: true });
  res.json({ salesOpen: open });
});

admin.get('/members', async (req, res) => {
  const expired = req.query.state === 'expired';
  const list = await Membership.find({ status: 'ACTIVE', expiresAt: expired ? { $lte: new Date() } : { $gt: new Date() } })
    .sort({ expiresAt: expired ? -1 : 1 }).limit(500).lean();
  res.json(list.map((m) => ({ ...recordView(m), name: m.userName, email: m.userEmail })));
});

router.use('/admin', admin);

export default router;
