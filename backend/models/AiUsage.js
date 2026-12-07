import mongoose from 'mongoose';

// One row per day: how many AI answers were asked for that day, counted across every server instance
// (serverless instances do not share memory). MongoDB removes old rows after expiresAt (TTL index).
const aiUsageSchema = new mongoose.Schema({
  day: { type: String, required: true, unique: true },
  count: { type: Number, default: 0 },
  expiresAt: { type: Date, required: true }
}, { strict: true });

aiUsageSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });

export const AiUsage = mongoose.models.AiUsage || mongoose.model('AiUsage', aiUsageSchema);
