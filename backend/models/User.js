import mongoose from 'mongoose';

const walletTransactionSchema = new mongoose.Schema({
  id: { type: String, required: true },
  idempotencyKey: { type: String, required: true },
  amount: { type: Number, required: true },
  type: { type: String, enum: ['credit', 'debit'], required: true },
  title: { type: String, default: '' },
  description: { type: String, default: '' },
  balanceBefore: { type: Number, required: true },
  balanceAfter: { type: Number, required: true },
  orderId: { type: String, default: null },
  timestamp: { type: String, default: () => new Date().toISOString() }
}, { _id: false });

export function normalizePhone(raw) {
  if (!raw || typeof raw !== 'string') return '';
  const digits = raw.replace(/\D/g, '');
  if (!digits) return '';
  if (digits.length === 10) return `+91${digits}`;
  if (digits.length === 12 && digits.startsWith('91')) return `+${digits}`;
  return `+${digits}`;
}

const userSchema = new mongoose.Schema({
  id: { type: String, required: true, unique: true, index: true },
  name: { type: String, required: true, trim: true },
  email: { type: String, required: true, unique: true, lowercase: true, trim: true, index: true },
  password: { type: String, required: false },
  role: { 
    type: String, 
    enum: ['customer', 'admin', 'rider', 'partner', 'editor'], 
    default: 'customer',
    index: true 
  },
  approvalStatus: {
    type: String,
    enum: ['pending_approval', 'approved', 'rejected', 'suspended'],
    default: 'approved',
    index: true
  },
  phone: { type: String, default: '', trim: true },
  city: { type: String, default: 'Bengaluru' },
  address: { type: String, default: '' },
  // Saved delivery addresses, shared by the website and the mobile app
  savedAddresses: {
    type: [new mongoose.Schema({
      id: { type: String, required: true },
      type: { type: String, enum: ['home', 'work', 'other'], default: 'home' },
      text: { type: String, required: true, maxlength: 300 },
      isDefault: { type: Boolean, default: false }
    }, { _id: false })],
    default: []
  },
  walletBalance: { type: Number, default: 0, min: 0 },
  walletTransactions: [walletTransactionSchema],
  activeCoolersCount: { type: Number, default: 0 },
  cashInHand: { type: Number, default: 0 },
  upiId: { type: String, default: '' },
  googleId: { type: String, sparse: true, index: true },
  avatar: { type: String, default: '' },
  authProvider: { type: String, enum: ['local', 'google'], default: 'local' },
  emailVerified: { type: Boolean, default: false },
  
  // Partner shop metadata
  shopId: { type: String, default: null },
  shopName: { type: String, default: null },
  shopAddress: { type: String, default: null },
  fssaiNumber: { type: String, default: '' },
  fssaiDocId: { type: String, default: '' },
  fssaiDocUrl: { type: String, default: '' },
  operatingHours: { type: String, default: '' },
  categories: [{ type: String }],
  bankName: { type: String, default: '' },
  bankAccountNumber: { type: String, default: '' },
  bankIfsc: { type: String, default: '' },
  
  // Rider fleet metadata
  vehicleType: { type: String, default: '' },
  vehicleNumber: { type: String, default: '' },
  licenseNumber: { type: String, default: '' },
  licenseDocId: { type: String, default: '' },
  licenseDocUrl: { type: String, default: '' },
  rcDocId: { type: String, default: '' },
  rcDocUrl: { type: String, default: '' },
  selfieDocId: { type: String, default: '' },
  selfieDocUrl: { type: String, default: '' },
  idDocType: { type: String, default: '' },
  assignedHub: { type: String, default: '' },
  isOnline: { type: Boolean, default: false },
  // Partner shop store toggle: false = paused, dispatcher sends it no new orders
  acceptingOrders: { type: Boolean, default: true },
  // Rider's last reported GPS fix (was previously dropped by strict mode)
  lastLocation: { type: mongoose.Schema.Types.Mixed, default: null },
  lastLocationAt: { type: Date, default: null },
  // Rider's requested change to phone / vehicle / licence / UPI, waiting for admin approval
  pendingProfileChange: { type: mongoose.Schema.Types.Mixed, default: null },
  lastProfileChange: { type: mongoose.Schema.Types.Mixed, default: null },
  // Average of real customer ratings; null until the first rating arrives (no invented default)
  rating: { type: Number, default: null },
  ratingCount: { type: Number, default: 0 },
  passwordChangedAt: { type: String, default: null },
  earningsToday: { type: Number, default: 0 },
  deliveriesToday: { type: Number, default: 0 },
  totalDeliveries: { type: Number, default: 0 },

  lastLogin: { type: Date, default: Date.now }
}, {
  timestamps: true,
  strict: true
});

userSchema.pre('validate', function() {
  if (this.phone) {
    this.phone = normalizePhone(this.phone);
  }
});

userSchema.index(
  { phone: 1 },
  { unique: true, partialFilterExpression: { phone: { $type: 'string', $gt: '' } } }
);
userSchema.index({ role: 1, approvalStatus: 1 });
userSchema.index({ createdAt: -1 });

export const User = mongoose.models.User || mongoose.model('User', userSchema);
