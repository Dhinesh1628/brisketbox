import mongoose from 'mongoose';

// One row per browser/device that allowed notifications for a signed-in user.
const pushSubscriptionSchema = new mongoose.Schema({
  userId: { type: String, required: true, index: true },
  role: { type: String, default: null },
  endpoint: { type: String, required: true, unique: true },
  keys: {
    p256dh: { type: String, required: true },
    auth: { type: String, required: true }
  },
  userAgent: { type: String, default: '' }
}, {
  timestamps: true,
  strict: true
});

export const PushSubscription = mongoose.models.PushSubscription || mongoose.model('PushSubscription', pushSubscriptionSchema);
