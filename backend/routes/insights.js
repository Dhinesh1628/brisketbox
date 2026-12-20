import express from 'express';
import rateLimit from 'express-rate-limit';
import { authenticate, authenticateOptional, requireAdmin } from '../services/auth.js';
import { catchAsyncErrors } from '../services/asyncErrors.js';
import { Feedback, InsightSettings } from '../models/Insights.js';
import { insightsReady, recordHit, buildReport, pageName } from '../services/insights.js';

const router = catchAsyncErrors(express.Router());
const limiter = (max, message) => rateLimit({
  windowMs: 15 * 60 * 1000,
  max: process.env.NODE_ENV === 'test' ? 50000 : max,
  standardHeaders: true,
  legacyHeaders: false,
  validate: { xForwardedForHeader: false, default: false },
  message: { error: message }
});
const settings = () => InsightSettings.findOne({ id: 'main' }).lean();

// What the website needs to know before loading Google Analytics.
router.get('/config', async (req, res) => {
  res.set('Cache-Control', 'public, max-age=300');
  res.json({ gaId: (insightsReady() && (await settings())?.gaId) || '' });
});

router.post('/hit', limiter(300, 'Too many requests.'), async (req, res) => {
  const body = req.body && typeof req.body === 'object' ? req.body : {};
  const text = (value) => (typeof value === 'string' ? value.slice(0, 200) : '');
  // counting must never get in a visitor's way
  await recordHit({ path: text(body.path), newVisit: body.newVisit === true, referrer: text(body.referrer), campaign: text(body.campaign), event: text(body.event) }, req.get('user-agent'))
    .catch((err) => console.warn('[insights] hit not counted:', err.message));
  res.status(204).end();
});

router.use((req, res, next) => {
  if (!insightsReady()) return res.status(503).json({ error: 'This is temporarily unavailable. Please try again.' });
  res.set('Cache-Control', 'no-store');
  next();
});

router.post('/feedback', limiter(5, 'You have sent several messages. Please try again later.'), authenticateOptional, async (req, res) => {
  const rating = Number(req.body?.rating);
  if (!Number.isInteger(rating) || rating < 1 || rating > 5) return res.status(400).json({ error: 'Choose a rating from 1 to 5.' });
  const comment = typeof req.body?.comment === 'string' ? req.body.comment.trim().slice(0, 1000) : '';
  await Feedback.create({ rating, comment, page: pageName(req.body?.page), userId: req.user?.id || null });
  res.status(201).json({ success: true });
});

router.get('/admin/report', authenticate, requireAdmin, async (req, res) => {
  const days = [7, 30, 90].includes(Number(req.query.days)) ? Number(req.query.days) : 30;
  res.json({ ...(await buildReport(days)), gaId: (await settings())?.gaId || '' });
});

router.put('/admin/settings', authenticate, requireAdmin, async (req, res) => {
  const gaId = String(req.body?.gaId ?? '').trim().toUpperCase();
  if (gaId && !/^G-[A-Z0-9]{4,20}$/.test(gaId)) return res.status(400).json({ error: 'A Google Analytics 4 measurement ID looks like G-AB12CD34EF.' });
  await InsightSettings.updateOne({ id: 'main' }, { $set: { gaId } }, { upsert: true });
  res.json({ gaId });
});

export default router;
