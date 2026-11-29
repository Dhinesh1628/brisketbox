import mongoose from 'mongoose';

// One active login code per phone. Stored as a hash; MongoDB removes it after expiresAt (TTL index).
const otpCodeSchema = new mongoose.Schema({
  phone: { type: String, required: true, unique: true, index: true },
  codeHash: { type: String, required: true },
  expiresAt: { type: Date, required: true },
  attempts: { type: Number, default: 0 },
  sentAt: { type: [Date], default: [] } // send timestamps in the last hour, for rate limiting
}, {
  timestamps: true,
  strict: true
});

otpCodeSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 3600 });

export const OtpCode = mongoose.models.OtpCode || mongoose.model('OtpCode', otpCodeSchema);
