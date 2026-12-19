import mongoose from 'mongoose';

// Plans and the on/off switch are edited from the admin panel.
const planSchema = new mongoose.Schema({
  id: { type: String, required: true, unique: true },
  name: String,
  description: String,
  monthlyPrice: { type: Number, default: 0 },
  yearlyPrice: { type: Number, default: 0 },
  benefits: { type: [String], default: [] },
  // Applied by the server at checkout. null = no member free delivery.
  freeDeliveryMin: { type: Number, default: null },
  freeDeliveries: { type: Number, default: null }, // per 30 days; null = no limit
  discountPercent: { type: Number, default: 0 },
  maxDiscount: { type: Number, default: 100 }, // rupees per order
  // Shown in the comparison table
  priorityDelivery: { type: Boolean, default: false },
  combos: { type: Boolean, default: false },
  earlyAccess: { type: Boolean, default: false },
  support: { type: String, default: 'Standard' },
  popular: { type: Boolean, default: false },
  enabled: { type: Boolean, default: true },
  order: { type: Number, default: 0 }
}, { timestamps: true });

const settingsSchema = new mongoose.Schema({
  id: { type: String, required: true, unique: true },
  salesOpen: { type: Boolean, default: false }
});

// One record per purchase, so this is also the transaction history.
const membershipSchema = new mongoose.Schema({
  id: { type: String, required: true, unique: true },
  userId: { type: String, required: true, index: true },
  userName: String,
  userEmail: String,
  planId: String,
  planName: String,
  billing: { type: String, enum: ['monthly', 'yearly'] },
  amount: Number,
  status: { type: String, enum: ['PENDING', 'ACTIVE'], default: 'PENDING' },
  razorpayOrderId: { type: String, required: true, unique: true },
  razorpayPaymentId: String,
  startsAt: Date,
  expiresAt: Date,
  cancelledAt: Date,
  // The benefits as they were when bought, so a later plan edit never takes them away.
  freeDeliveryMin: { type: Number, default: null },
  freeDeliveries: { type: Number, default: null }, // per 30 days; null = no limit
  discountPercent: { type: Number, default: 0 },
  maxDiscount: { type: Number, default: 0 }
}, { timestamps: true });

export const MembershipPlan = mongoose.models.MembershipPlan || mongoose.model('MembershipPlan', planSchema);
export const MembershipSettings = mongoose.models.MembershipSettings || mongoose.model('MembershipSettings', settingsSchema);
export const Membership = mongoose.models.Membership || mongoose.model('Membership', membershipSchema);
