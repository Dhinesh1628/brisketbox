import mongoose from 'mongoose';
import { Order } from '../models/Order.js';
import { Membership, MembershipPlan, MembershipSettings } from '../models/Membership.js';

// Proposed starting plans. Sales stay closed until an admin opens them.
// Only benefits that checkout applies by itself are promised. Free deliveries are capped per month
// because every one of them still costs a rider's pay.
export const DEFAULT_PLANS = [
  {
    id: 'starter', order: 1, name: 'Starter', description: 'Everything you need to get started.',
    monthlyPrice: 0, yearlyPrice: 0,
    benefits: ['Every product category', 'Scheduled and express delivery', 'Order tracking', 'Regular offers and coupons', 'Customer support']
  },
  {
    id: 'fresh_plus', order: 2, name: 'Fresh+', description: 'For a home that orders about once a week.',
    monthlyPrice: 99, yearlyPrice: 999, popular: true, freeDeliveryMin: 299, freeDeliveries: 4, discountPercent: 3, maxDiscount: 30,
    benefits: ['4 free deliveries a month on orders of ₹299 or more', '3% member discount on every order, up to ₹30', 'Coupons still apply', 'Everything in Starter']
  },
  {
    id: 'meat_lover', order: 3, name: 'Meat Lover', description: 'For kitchens that cook meat and fish most days.',
    monthlyPrice: 199, yearlyPrice: 1999, freeDeliveryMin: 199, freeDeliveries: 10, discountPercent: 5, maxDiscount: 75,
    benefits: ['10 free deliveries a month on orders of ₹199 or more', '5% member discount on every order, up to ₹75', 'Coupons still apply', 'Everything in Starter']
  }
];

export const dbReady = () => mongoose.connection?.readyState === 1;

export async function getPlans() {
  if (!(await MembershipPlan.exists({}))) {
    await Promise.all(DEFAULT_PLANS.map((plan) => MembershipPlan.updateOne({ id: plan.id }, { $setOnInsert: plan }, { upsert: true })));
  }
  return MembershipPlan.find().sort({ order: 1 }).lean();
}

export const salesOpen = async () => Boolean((await MembershipSettings.findOne({ id: 'settings' }).lean())?.salesOpen);

/** The paid membership that is running right now, or null. */
export async function activeMembership(userId, now = new Date()) {
  if (!userId || !dbReady()) return null;
  return Membership.findOne({ userId, status: 'ACTIVE', startsAt: { $lte: now }, expiresAt: { $gt: now } }).sort({ expiresAt: -1 }).lean();
}

const addPeriod = (from, billing) => {
  const end = new Date(from);
  const day = end.getUTCDate();
  end.setUTCMonth(end.getUTCMonth() + (billing === 'yearly' ? 12 : 1));
  if (end.getUTCDate() !== day) end.setUTCDate(0); // 31 Jan + 1 month is the end of February
  return end;
};

/** Turns a paid purchase on. Safe to call twice (browser and webhook both report a payment). */
export async function activateMembership(razorpayOrderId, razorpayPaymentId) {
  const record = await Membership.findOne({ razorpayOrderId }).lean();
  if (!record || record.status === 'ACTIVE') return record;
  // A renewal starts when the current period ends.
  const last = await Membership.findOne({ userId: record.userId, status: 'ACTIVE', expiresAt: { $gt: new Date() } }).sort({ expiresAt: -1 }).lean();
  const startsAt = last ? last.expiresAt : new Date();
  return Membership.findOneAndUpdate(
    { razorpayOrderId, status: 'PENDING' },
    { status: 'ACTIVE', razorpayPaymentId, startsAt, expiresAt: addPeriod(startsAt, record.billing) },
    { returnDocument: 'after' }
  ).lean();
}

/** How many free deliveries are left in the current 30 days; null when the plan has no limit. */
export async function freeDeliveriesLeft(membership, now = new Date()) {
  if (typeof membership?.freeDeliveries !== 'number') return null;
  const month = 30 * 86400000;
  const start = new Date(membership.startsAt).getTime();
  const periodStart = new Date(start + Math.floor((now.getTime() - start) / month) * month);
  const used = await Order.countDocuments({
    userId: membership.userId,
    memberFreeDelivery: true,
    createdAt: { $gte: periodStart },
    orderStatus: { $nin: ['CANCELLED', 'REJECTED'] },
    // an online payment that was never completed does not use one up
    $or: [{ paymentStatus: { $ne: 'PENDING' } }, { paymentMethod: /cash/i }]
  });
  return Math.max(0, membership.freeDeliveries - used);
}
