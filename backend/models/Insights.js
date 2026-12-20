import mongoose from 'mongoose';

// One row per day of anonymous totals: no visitor ids, no addresses, no IPs.
const trafficSchema = new mongoose.Schema({
  day: { type: String, required: true, unique: true }, // YYYY-MM-DD, India time
  pageViews: { type: Number, default: 0 },
  visits: { type: Number, default: 0 },
  pages: { type: mongoose.Schema.Types.Mixed, default: {} },
  sources: { type: mongoose.Schema.Types.Mixed, default: {} },
  events: { type: mongoose.Schema.Types.Mixed, default: {} }
}, { minimize: false });

const feedbackSchema = new mongoose.Schema({
  rating: { type: Number, required: true, min: 1, max: 5 },
  comment: { type: String, default: '', maxlength: 1000 },
  page: { type: String, default: '' },
  userId: { type: String, default: null }
}, { timestamps: true });

// The same error is counted, not stored again. Rows disappear 30 days after it last happened.
const errorSchema = new mongoose.Schema({
  key: { type: String, required: true, unique: true },
  kind: { type: String, enum: ['browser', 'server'] },
  message: String,
  page: String,
  count: { type: Number, default: 0 },
  lastAt: { type: Date, expires: 30 * 24 * 60 * 60 }
});

const settingsSchema = new mongoose.Schema({
  id: { type: String, required: true, unique: true },
  gaId: { type: String, default: '' }
});

export const DailyTraffic = mongoose.models.DailyTraffic || mongoose.model('DailyTraffic', trafficSchema);
export const Feedback = mongoose.models.Feedback || mongoose.model('Feedback', feedbackSchema);
export const ErrorEvent = mongoose.models.ErrorEvent || mongoose.model('ErrorEvent', errorSchema);
export const InsightSettings = mongoose.models.InsightSettings || mongoose.model('InsightSettings', settingsSchema);
