import express from 'express';
import crypto from 'crypto';
import mongoose from 'mongoose';
import rateLimit from 'express-rate-limit';
import { STARTER_CONTENT } from '../services/starterContent.js';
import { authenticate, requireAdmin, requireRole } from '../services/auth.js';
import { User } from '../models/User.js';
import { db } from '../db.js';
import { catchAsyncErrors } from '../services/asyncErrors.js';
import { SiteContent, SiteImage, JobApplication, SITE_TYPES } from '../models/SiteContent.js';

const router = catchAsyncErrors(express.Router());

const IMAGE_DATA_URI = /^data:(image\/(?:jpeg|png|webp));base64,([A-Za-z0-9+/=]+)$/;
const IMAGE_MAX_CHARS = 900_000;
// Only addresses that are safe to put in an href or src: https, or a path on this site.
const SAFE_URL = /^(https:\/\/[^\s<>"']+|\/(?!\/)[^\s<>"']*)$/;
// YouTube, or a video file
const VIDEO_URL = /^https:\/\/((www\.)?youtube\.com\/(watch\?v=|shorts\/)[\w-]{11}|youtu\.be\/[\w-]{11}|[^\s<>"']+\.(mp4|webm))([?&][^\s<>"']*)?$/;
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

const text = (value, max) => String(value ?? '').trim().slice(0, max);
const newId = (prefix) => `${prefix}_${crypto.randomBytes(12).toString('hex')}`;
const slugify = (value) => value.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 80);

const view = ({ id, type, key, title, summary, body, image, video, link, location, tag, rating, order, published, createdAt, updatedAt }) =>
  ({ id, type, key, title, summary, body, image, video, link, location, tag, rating, order, published, createdAt, updatedAt });

const applicationLimiter = rateLimit({
  windowMs: 60 * 60 * 1000,
  max: process.env.NODE_ENV === 'test' ? 50000 : 5,
  standardHeaders: true,
  legacyHeaders: false,
  validate: { xForwardedForHeader: false, default: false },
  message: { error: 'Too many applications from this connection. Please try again later.' }
});

router.use((req, res, next) => {
  if (mongoose.connection.readyState !== 1) return res.status(503).json({ error: 'The website content is temporarily unavailable.' });
  // admin edits must show up on the next visit
  res.set('Cache-Control', 'no-cache');
  next();
});

router.get('/images/:id', async (req, res) => {
  const id = String(req.params.id);
  const image = /^img_[a-f0-9]{24}$/.test(id) ? await SiteImage.findOne({ id }).lean() : null;
  const match = image?.data.match(IMAGE_DATA_URI);
  if (!match) return res.status(404).json({ error: 'Image not found' });
  res.set('Content-Type', match[1]);
  res.set('Cache-Control', 'public, max-age=31536000, immutable');
  res.send(Buffer.from(match[2], 'base64'));
});

// ---- admin ----
const admin = catchAsyncErrors(express.Router());
// editors manage the website and nothing else; admins can do everything
admin.use(authenticate, requireRole('editor'));

admin.get('/content', async (req, res) => {
  const items = await SiteContent.find().sort({ type: 1, order: 1, createdAt: -1 }).limit(1000).lean();
  res.json(items.map(view));
});

// Returns the clean record, or a message saying what is wrong with it.
async function clean(input, existingId) {
  const type = text(input.type, 20);
  if (!SITE_TYPES.includes(type)) return { error: 'Choose what kind of content this is.' };
  const item = {
    type,
    title: text(input.title, 160),
    summary: text(input.summary, 400),
    body: text(input.body, 20000),
    image: text(input.image, 500),
    video: text(input.video, 500),
    link: text(input.link, 500),
    location: text(input.location, 120),
    tag: text(input.tag, 80),
    rating: Math.min(5, Math.max(0, Math.round(Number(input.rating) || 0))),
    order: Math.min(9999, Math.max(0, Math.round(Number(input.order) || 0))),
    published: input.published === true,
    key: ''
  };
  if (!item.title) return { error: type === 'faq' ? 'Enter the question.' : 'Enter a title or name.' };
  if (item.video && !VIDEO_URL.test(item.video)) return { error: 'Use a YouTube link, or an https:// address ending in .mp4 or .webm.' };
  for (const field of ['image', 'link']) {
    if (item[field] && !SAFE_URL.test(item[field])) return { error: `The ${field} address must start with https:// or /.` };
  }
  if (type === 'post' || type === 'section') {
    item.key = slugify(text(input.key, 80) || item.title);
    if (!item.key) return { error: 'Use some letters or numbers in the title.' };
    if (await SiteContent.exists({ type, key: item.key, id: { $ne: existingId || '' } })) {
      return { error: 'Something with this address already exists. Change the title or address.' };
    }
  }
  return { item };
}

// Adds the starter text that is not there yet. Anything the business already wrote is left alone.
admin.post('/starter', async (req, res) => {
  let added = 0;
  for (const [index, entry] of STARTER_CONTENT.entries()) {
    const match = entry.key ? { type: entry.type, key: entry.key } : { type: entry.type, title: entry.title };
    if (await SiteContent.exists(match)) continue;
    await SiteContent.create({ id: newId('sc'), order: index, ...entry, published: true });
    added += 1;
  }
  res.json({ added });
});

admin.post('/content', async (req, res) => {
  const { item, error } = await clean(req.body || {});
  if (error) return res.status(400).json({ error });
  const created = await SiteContent.create({ id: newId('sc'), ...item });
  res.status(201).json(view(created));
});

admin.put('/content/:id', async (req, res) => {
  const id = String(req.params.id);
  const { item, error } = await clean(req.body || {}, id);
  if (error) return res.status(400).json({ error });
  const updated = await SiteContent.findOneAndUpdate({ id }, item, { returnDocument: 'after' }).lean();
  if (!updated) return res.status(404).json({ error: 'That item no longer exists.' });
  res.json(view(updated));
});

admin.delete('/content/:id', async (req, res) => {
  const removed = await SiteContent.findOneAndDelete({ id: String(req.params.id) });
  if (!removed) return res.status(404).json({ error: 'That item no longer exists.' });
  res.json({ success: true });
});

admin.post('/images', async (req, res) => {
  const data = typeof req.body?.image === 'string' ? req.body.image : '';
  if (!IMAGE_DATA_URI.test(data)) return res.status(400).json({ error: 'Choose a JPEG, PNG or WebP image.' });
  if (data.length > IMAGE_MAX_CHARS) return res.status(413).json({ error: 'The image is too large. Please choose a smaller one.' });
  const id = newId('img');
  await SiteImage.create({ id, data });
  res.status(201).json({ url: `/api/site/images/${id}` });
});

admin.get('/applications', async (req, res) => {
  const list = await JobApplication.find().sort({ createdAt: -1 }).limit(500).lean();
  res.json(list.map(({ _id, __v, ...rest }) => rest));
});

admin.patch('/applications/:id', async (req, res) => {
  const status = req.body?.status === 'REVIEWED' ? 'REVIEWED' : 'NEW';
  const updated = await JobApplication.findOneAndUpdate({ id: String(req.params.id) }, { status });
  if (!updated) return res.status(404).json({ error: 'Application not found' });
  res.json({ success: true, status });
});

admin.delete('/applications/:id', async (req, res) => {
  await JobApplication.deleteOne({ id: String(req.params.id) });
  res.json({ success: true });
});

// Who may edit the website. Only a full admin decides.
admin.get('/editors', requireAdmin, async (req, res) => {
  const editors = await User.find({ role: 'editor' }).select('id name email').lean();
  res.json(editors.map(({ id, name, email }) => ({ id, name, email })));
});

// Moves an existing account between customer and editor. Other roles are never touched.
admin.put('/editors', requireAdmin, async (req, res) => {
  const email = text(req.body?.email, 200).toLowerCase();
  const allow = req.body?.allow === true;
  const user = await User.findOneAndUpdate(
    { email, role: allow ? 'customer' : 'editor' },
    { role: allow ? 'editor' : 'customer' }
  ).lean();
  if (!user) {
    return res.status(404).json({ error: allow ? 'No customer account uses that email. Ask them to sign up first.' : 'That person is not an editor.' });
  }
  db.update('users', user.id, { role: allow ? 'editor' : 'customer' });
  res.json({ success: true });
});

router.use('/admin', admin);

// ---- public ----
router.post('/applications', applicationLimiter, async (req, res) => {
  const body = req.body || {};
  const application = {
    name: text(body.name, 100),
    email: text(body.email, 200),
    phone: text(body.phone, 20),
    resumeLink: text(body.resumeLink, 500),
    message: text(body.message, 2000)
  };
  if (!application.name || !EMAIL.test(application.email) || application.phone.replace(/\D/g, '').length < 10) {
    return res.status(400).json({ error: 'Enter your name, a valid email and a phone number.' });
  }
  if (application.resumeLink && !/^https:\/\/[^\s<>"']+$/.test(application.resumeLink)) {
    return res.status(400).json({ error: 'The résumé link must start with https://' });
  }
  const job = await SiteContent.findOne({ id: String(body.jobId || ''), type: 'job', published: true }).lean();
  if (!job) return res.status(400).json({ error: 'That opening is no longer available.' });
  await JobApplication.create({ id: newId('app'), jobId: job.id, jobTitle: job.title, ...application });
  res.status(201).json({ success: true });
});

// Published items only.  /api/site?types=faq,team
router.get('/', async (req, res) => {
  const types = String(req.query.types || '').split(',').filter((t) => SITE_TYPES.includes(t));
  if (!types.length) return res.status(400).json({ error: 'Say which content you want.' });
  const items = await SiteContent.find({ type: { $in: types }, published: true })
    .sort({ order: 1, createdAt: -1 }).limit(300).lean();
  res.json(items.map(view));
});

export default router;
