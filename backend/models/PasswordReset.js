import mongoose from 'mongoose';

// One active password-reset code per account. Stored as a hash; MongoDB removes it after expiresAt.
const passwordResetSchema = new mongoose.Schema({
  userId: { type: String, required: true, unique: true, index: true },
  codeHash: { type: String, required: true },
  expiresAt: { type: Date, required: true },
  attempts: { type: Number, default: 0 },
  sentAt: { type: [Date], default: [] } // send timestamps in the last hour, for rate limiting
}, {
  timestamps: true,
  strict: true
});

passwordResetSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 3600 });

export const PasswordReset = mongoose.models.PasswordReset || mongoose.model('PasswordReset', passwordResetSchema);
