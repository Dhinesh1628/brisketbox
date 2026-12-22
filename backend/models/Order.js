import mongoose from 'mongoose';

const orderItemSchema = new mongoose.Schema({
  productId: { type: String, required: true },
  name: { type: String, required: true },
  price: { type: Number, required: true },
  quantity: { type: Number, required: true, min: 1 },
  cutStyle: { type: String, default: 'Master Butchered' },
  unit: { type: String, default: '500g' },
  netWeight: { type: String, default: '500g' },
  imageUrl: { type: String, default: '' },
  image: { type: String, default: '' }
}, { _id: false });

const tempLogSchema = new mongoose.Schema({
  time: { type: String, required: true },
  temp: { type: Number, required: true },
  event: { type: String, default: '' },
  source: { type: String, enum: ['STAFF_CHECK', 'SENSOR'], default: 'STAFF_CHECK' },
  recordedBy: { type: String, default: null },
  at: { type: String, default: null } // ISO timestamp (entries before Dec 2026 only have `time`)
}, { _id: false });

const orderSchema = new mongoose.Schema({
  id: { type: String, required: true, unique: true, index: true },
  orderNumber: { type: String, required: true, unique: true, index: true },
  userId: { type: String, required: true, index: true },
  guestToken: { type: String, default: null, index: true },
  // Set when the customer's app sends an Idempotency-Key, so a retry returns this order instead of creating another
  requestKey: { type: String, default: null, index: true },
  customerName: { type: String, required: true },
  customerEmail: { type: String, required: true },
  customerPhone: { type: String, default: '' },
  items: [orderItemSchema],
  
  // Pricing breakdown strictly verified on server
  subtotal: { type: Number, required: true, min: 0 },
  discountAmount: { type: Number, default: 0, min: 0 },
  couponCode: { type: String, default: null },
  shippingFee: { type: Number, default: 0, min: 0 },
  memberFreeDelivery: { type: Boolean, default: false }, // counts against the monthly allowance
  tipAmount: { type: Number, default: 0, min: 0 },
  walletDeduction: { type: Number, default: 0, min: 0 },
  total: { type: Number, required: true, min: 0 },
  totalAmount: { type: Number, required: true, min: 0 },
  amountInPaise: { type: Number, default: 0 },

  // Execution & stock state flags
  stockDeducted: { type: Boolean, default: false },
  walletDebited: { type: Boolean, default: false },
  walletRefunded: { type: Boolean, default: false },
  coolerReleased: { type: Boolean, default: false },
  coolerReturned: { type: Boolean, default: false },
  slotReleased: { type: Boolean, default: false, index: true },
  holdExpiresAt: { type: Date, default: null, index: true },

  // Delivery & Location details
  deliveryAddress: { type: String, default: 'Indiranagar, Bengaluru' },
  addressDetails: {
    fullName: { type: String },
    phone: { type: String },
    email: { type: String },
    flatNo: { type: String },
    building: { type: String },
    street: { type: String },
    city: { type: String, default: 'Bengaluru' },
    state: { type: String, default: 'Karnataka' },
    pincode: { type: String },
    instructions: { type: String }
  },
  deliverySlotId: { type: String, default: null, index: true },
  deliverySlot: { type: String, default: 'Today, Express Delivery' },
  city: { type: String, default: 'Bengaluru', index: true },
  deliveryNotes: { type: String, default: '' },

  // Order Pipeline State Machine
  orderStatus: {
    type: String,
    enum: [
      'PENDING_PAYMENT',
      'CONFIRMED',
      'PREPARING',
      'QUALITY_CHECK',
      'PACKED',
      'READY_FOR_PICKUP',
      'OUT_FOR_DELIVERY',
      'ARRIVED',
      'DELIVERED',
      'RETURNED_TO_HUB',
      'REFUND_PENDING',
      'REFUND_REQUIRED',
      'REFUNDED',
      'CANCELLED',
      'FAILED',
      'EXPIRED'
    ],
    default: 'PENDING_PAYMENT',
    index: true
  },
  lifecycleStatus: {
    type: String,
    enum: [
      'PENDING_PAYMENT',
      'CONFIRMED',
      'PREPARING',
      'QUALITY_CHECK',
      'PACKED',
      'READY_FOR_PICKUP',
      'OUT_FOR_DELIVERY',
      'ARRIVED',
      'DELIVERED',
      'RETURNED_TO_HUB',
      'REFUND_PENDING',
      'REFUND_REQUIRED',
      'REFUNDED',
      'CANCELLED',
      'FAILED',
      'EXPIRED'
    ],
    default: 'PENDING_PAYMENT',
    index: true
  },
  status: { type: String, default: 'Pending Payment' },
  prepStage: { type: String, default: '' },

  // Payment Tracking
  paymentMethod: { type: String, default: 'razorpay' },
  paymentStatus: {
    type: String,
    enum: [
      'PENDING',
      'PAID',
      'FAILED',
      'REFUND_PENDING',
      'REFUND_REQUIRED',
      'REFUNDED'
    ],
    default: 'PENDING',
    index: true
  },
  razorpayOrderId: { type: String, default: '', index: true },
  razorpayPaymentId: { type: String, default: '', index: true },
  razorpaySignature: { type: String, default: '' },

  // Handover PIN Security
  deliveryPin: { type: String, default: '' },
  pinAttempts: { type: Number, default: 0 },
  pinLockedUntil: { type: Date, default: null },
  podImage: { type: String, default: null },
  handoverNotes: { type: String, default: '' },
  deliveredAt: { type: String, default: null },
  cashCollected: { type: Number, default: 0 },

  // Customer Unreachable & Return to Hub
  unreachableWaitStartedAt: { type: Date, default: null },
  callLogs: { type: [mongoose.Schema.Types.Mixed], default: [] },
  returnReason: { type: String, default: '' },
  returnPhoto: { type: String, default: null },

  // Shop-to-Rider Pickup Verification Security
  pickupCode: { type: String, default: '' },
  pickupAttempts: { type: Number, default: 0 },
  pickupLockedUntil: { type: Date, default: null },

  // Cold Box & Reusable Logistics
  coolerId: { type: String, default: null, index: true },
  coolerModel: { type: String, default: null },
  refundId: { type: String, default: '' },
  refundAmount: { type: Number, default: 0 },
  refundProcessedAt: { type: Date, default: null },

  // Fleet & Partner Assignments
  riderId: { type: String, default: null, index: true },
  riderFullName: { type: String, default: null },
  riderName: { type: String, default: null },
  riderPhone: { type: String, default: null },
  riderVehicle: { type: String, default: null },
  riderLocation: { type: mongoose.Schema.Types.Mixed, default: null },
  deliveryExecutive: { type: String, default: null },
  partnerId: { type: String, default: null, index: true },
  partnerName: { type: String, default: null },
  partnerAssignedAt: { type: Date, default: null, index: true },
  partnerAcceptedAt: { type: Date, default: null },
  partnerDeclinedAt: { type: Date, default: null },
  partnerDeclineHistory: { type: [mongoose.Schema.Types.Mixed], default: [] },
  needsReassignment: { type: Boolean, default: false, index: true },
  riderRejectHistory: { type: [mongoose.Schema.Types.Mixed], default: [] },
  // Customer's post-delivery rating: { riderRating, shopRating, comment, at }
  customerRating: { type: mongoose.Schema.Types.Mixed, default: null },
  // Butcher's per-item prep/weighing checklist (was dropped by strict mode) and waste log
  itemPrepList: { type: [mongoose.Schema.Types.Mixed], default: undefined },
  dressingLossLog: { type: mongoose.Schema.Types.Mixed, default: null },
  // Delivery mode: 'scheduled' (2-hour slot) or 'express' (within N minutes for a fee)
  deliveryType: { type: String, enum: ['scheduled', 'express'], default: 'scheduled' },
  expressFee: { type: Number, default: 0 },
  promisedBy: { type: Date, default: null },
  rescheduleCount: { type: Number, default: 0 },
  // Underweight refund: { amount, codReduced, walletCredited, items[], at }
  weightAdjustment: { type: mongoose.Schema.Types.Mixed, default: null },
  // Previously written by the server but dropped by strict mode:
  riderAcceptedAt: { type: Date, default: null },
  rejectionReason: { type: String, default: null },
  declineReason: { type: String, default: null },
  handoverPinVerified: { type: Boolean, default: false },
  handoverTimestamp: { type: Date, default: null },
  weighedWeight: { type: Number, default: null },
  batchLotId: { type: String, default: null },
  sealTag: { type: String, default: null },
  butcherName: { type: String, default: null },

  // Honest weight: ordered vs packed grams for every weighed line, set when the box is packed
  weightReport: { type: mongoose.Schema.Types.Mixed, default: null },
  // Freshness passport: public page /passport/<token>, printed as a QR code on the seal label
  passportToken: { type: String, default: null, index: true, sparse: true },
  // Photo of the packed order taken by the shop
  packPhotoId: { type: String, default: null },
  packPhotoAt: { type: Date, default: null },
  // Apartment group order this order belongs to (shared slot, shop and rider)
  groupOrderId: { type: String, default: null, index: true },
  groupCode: { type: String, default: null },
  groupBuilding: { type: String, default: null },
  groupPartnerId: { type: String, default: null },
  groupRiderId: { type: String, default: null },
  // Delivery city (Bengaluru, Kolkata or Mumbai): orders go only to shops and riders in this city.
  serviceCity: { type: String, default: null },
  // Pre-booked days ahead (or for a festival day); the shop starts it on the delivery day
  isPreorder: { type: Boolean, default: false },
  specialDayName: { type: String, default: null },

  // Cold Chain Telemetry (real recorded values only - null when unrecorded)
  liveTemp: { type: Number, default: null },
  tempLog: { type: [tempLogSchema], default: [] },
  trackingCode: { type: String, default: '' },
  lifecycleTimestamps: {
    confirmedAt: { type: String, default: null },
    assignedAt: { type: String, default: null },
    preparingAt: { type: String, default: null },
    packedAt: { type: String, default: null },
    outForDeliveryAt: { type: String, default: null },
    arrivedAt: { type: String, default: null },
    deliveredAt: { type: String, default: null }
  }
}, {
  timestamps: true,
  strict: true
});

orderSchema.index({ userId: 1, createdAt: -1 });
orderSchema.index({ riderId: 1, orderStatus: 1 });
orderSchema.index({ partnerId: 1, orderStatus: 1 });
orderSchema.index({ createdAt: -1 });

export const Order = mongoose.models.Order || mongoose.model('Order', orderSchema);
