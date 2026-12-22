import {
  ORDER_LIFECYCLE,
  isValidTransition,
  canRoleExecuteTransition,
  normalizeLifecycle
} from './services/orderStateMachine.js';
import {
  riderLifecycleSchema,
  partnerOrderStatusSchema,
  coolerActionSchema,
  validate,
  savedAddressesSchema
} from './validators/schemas.js';
import {
  cancelOrder
} from './services/orderService.js';
import {
  validateProductionEnv,
  getJwtSecret,
  createToken,
  authenticate,
  authenticateOptional,
  requireAdmin,
  requireRole,
  requireApproved,
  setAuthCookie,
  clearAuthCookie,
  getAuthTokenFromReq,
  verifyToken
} from './services/auth.js';
import { buildSitemapXml } from './services/sitemap.js';
import insightsRouter from './routes/insights.js';
import { recordError } from './services/insights.js';
import { renderPreviewHtml, productPreview, pagePreview, loadIndexHtml, SITE_URL } from './services/linkPreview.js';
import express from 'express';
import mongoose from 'mongoose';
import cors from 'cors';
import helmet from 'helmet';
import siteRouter from './routes/site.js';
import membershipRouter from './routes/membership.js';
import rateLimit from 'express-rate-limit';
import jwt from 'jsonwebtoken';
import bcrypt from 'bcryptjs';
import { v4 as uuidv4 } from 'uuid';
import path from 'path';
import fs from 'fs';
import { fileURLToPath } from 'url';
import { db } from './db.js';
import { connectMongoDB, getMongoStatus } from './mongo.js';
import { assignFleetRiderForOrder, assignPartnerForOrder } from './dispatch.js';
import { getPushPublicKey, saveSubscription, removeSubscription, notifyCustomerStatus, notifyOrderDispatched, notifyPartnerNewOrder, notifyRiderNewRun, flushPendingPushes, sendTestNotification, pushToUsers } from './services/pushService.js';
import { computeWeightAdjustment, splitWeightRefund, buildWeightReport, parseGrams } from './services/weightBilling.js';
import { getExpressAvailability } from './services/expressDelivery.js';
import { customerOrderPolicy } from './services/orderPolicy.js';
import { isOtpEnabled, sendOtp, verifyOtp, normalizeIndianMobile } from './services/otpService.js';
import { isResetAvailable, isSmsResetEnabled, isEmailResetEnabled, isEmailVerificationRequired, requestPasswordReset, verifyPasswordResetCode, sendEmailVerificationCode, verifyEmailVerificationCode, sendSupportTicketEmail } from './services/passwordResetService.js';
import { speechEnabled, parseAudio, transcribe, MAX_AUDIO_CHARS } from './services/speechToText.js';
import { checkEmailDeliverable } from './services/emailCheck.js';
import whatsappWebhookRouter from './routes/whatsappWebhook.js';
import paymentsRouter from './routes/payments.js';
import analyticsRouter from './routes/analytics.js';
import couponsRouter from './routes/coupons.js';
import deliveryRouter from './routes/delivery.js';
import { handleGoogleAuth } from './routes/googleAuth.js';
import { catchAsyncErrors } from './services/asyncErrors.js';
import crypto from 'crypto';
import { calculateOrderPricing, calculateItemUnitPrice } from './services/pricingService.js';
import { recordCouponUsage, releaseCouponUsage, validateAndApplyCoupon } from './services/couponService.js';
import { deductStock, releaseStock } from './services/stockService.js';
import { orderIdempotency } from './services/orderIdempotency.js';
import { Order } from './models/Order.js';
import { User, normalizePhone } from './models/User.js';
import { Cooler } from './models/Cooler.js';
import { Product } from './models/Product.js';
import { tidyCatalogOnce } from './services/catalogTidy.js';
import { freshStartCounts, runFreshStart } from './services/freshStart.js';
import { backupCollections, backupPage } from './services/databaseBackup.js';
import { Refund } from './models/Refund.js';
import { CashDeposit } from './models/CashDeposit.js';
import { getRefundQueue, processOrderRefund, checkRefundStatus } from './services/refundService.js';
import { debitWallet, creditWallet } from './services/walletService.js';
import { reserveDeliverySlot, releaseDeliverySlot, getAvailableDeliverySlots, getISTComponents } from './services/deliverySlotService.js';
import { MAX_OPEN_COD_PREORDERS } from './config/deliverySlots.js';
import { createBackup } from './scripts/backup.js';
import { isValidDocumentDataUri } from './services/documentUpload.js';
import { scheduleDocumentVerification, verifyDocumentWithGemini, isDocumentVerificationEnabled } from './services/documentVerificationService.js';
import {
  findCooler,
  getTemperatureCheck,
  getFleetDetails,
  calculateHealthScore,
  generateFleetHealthOverview
} from './services/coolerHealthAnalytics.js';
import {
  findUser,
  findUserById,
  findUsers,
  createUser,
  updateUser,
  findProducts,
  findProductById,
  createProduct,
  updateProduct,
  deleteProduct,
  findOrders,
  findOrderById,
  findOrder,
  createOrder,
  updateOrder,
  findCoolers,
  findCoolerById,
  createCooler,
  updateCooler,
  findContacts,
  updateContact,
  createTicketPhoto,
  findTicketPhotoById,
  createContact,
  findPayoutRequests,
  createPayoutRequest,
  updatePayoutRequestIfStatus,
  findUserDocuments,
  createUserDocument,
  updateUserDocument,
  createPackPhoto,
  findPackPhotoById,
  deletePackPhoto
} from './services/dataAccess.js';
import { buildPassport, isPassportToken, newPassportToken, shopWeightRecord } from './services/passport.js';
import { STARTER_CATALOG, placeholderImageFor, isPlaceholderImage } from './data/starterCatalog.js';
import { checkServiceArea, orderServiceCity, serviceCityFromName, staffCity, SERVICE_CITIES, DEFAULT_SERVICE_CITY } from './services/serviceArea.js';
import { RECIPES, findRecipe, planRecipe, publicRecipe } from './services/recipes.js';
import { createGroup, getGroupByCode, publicGroupView, listMyGroups, closeGroup } from './services/groupOrders.js';
import { listUpcomingSpecialDays, addSpecialDay, removeSpecialDay } from './services/specialDays.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

validateProductionEnv();

const app = catchAsyncErrors(express());
const PORT = process.env.PORT || 5000;
const RIDER_PAY_PER_DELIVERY = 50; // keep in sync with frontend/src/config/support.ts
const PARTNER_PAYOUT_SHARE = 0.85; // shop's share of order value; keep in sync with ButcherStationPage

process.on('uncaughtException', (err) => {
  console.error('[Server Error: Uncaught Exception]:', err?.message || err);
});

process.on('unhandledRejection', (reason) => {
  console.error('[Server Error: Unhandled Rejection]:', reason?.message || reason);
});

// Initiate MongoDB connection asynchronously (never block startup; never syncWithMongo to memory)
connectMongoDB();

// ==========================================
// SECURITY HARDENING (OWASP & Production Guardrails)
// ==========================================

// Real-time Server-Sent Events (SSE) Bus
const sseClients = new Set();

function sanitizePayloadForBroadcast(payload) {
  if (!payload || typeof payload !== 'object') return payload;
  const { deliveryPin, pinAttempts, pinLockedUntil, pickupCode, pickupAttempts, pickupLockedUntil, ...clean } = payload;
  return clean;
}

export function broadcastEvent(eventType, rawPayload) {
  const payload = sanitizePayloadForBroadcast(rawPayload);
  const message = `event: ${eventType}\ndata: ${JSON.stringify(payload)}\n\n`;

  // Push notification to the customer on stage changes (works with the tab closed).
  if ((eventType === 'order.status_changed' || eventType === 'order.cancelled') && payload && payload.userId) {
    const stage = eventType === 'order.cancelled' ? 'CANCELLED' : (payload.lifecycleStatus || payload.status);
    notifyCustomerStatus({ id: payload.orderId, orderNumber: payload.orderNumber, userId: payload.userId }, stage);
  }

  for (const client of sseClients) {
    try {
      // 1. Admins receive all system events
      if (client.role === 'admin') {
        client.res.write(message);
        continue;
      }

      // 2. Rider location events: broadcast only to the order's customer and admin
      if (eventType === 'rider.location') {
        if (client.role === 'customer' && client.userId === payload.userId) {
          client.res.write(message);
        }
        continue;
      }

      // 3. Partners receive only events for their own shop's orders
      if (client.role === 'partner') {
        const isShopMatch = payload.partnerId && (payload.partnerId === client.shopId || payload.partnerId === client.userId);
        if (isShopMatch) {
          client.res.write(message);
        }
        continue;
      }

      // 4. Riders receive only for orders assigned to them (or offers to them)
      if (client.role === 'rider') {
        const isAssigned = payload.riderId && payload.riderId === client.userId;
        const isOffer = payload.offerRiderId && payload.offerRiderId === client.userId;
        if (isAssigned || isOffer) {
          client.res.write(message);
        }
        continue;
      }

      // 5. Customers receive only for their own orders
      if (client.role === 'customer') {
        if (payload.userId && payload.userId === client.userId) {
          client.res.write(message);
        }
        continue;
      }
    } catch {
      sseClients.delete(client);
    }
  }
}

// Enable reverse proxy trust for Vercel/Cloudflare headers
app.set('trust proxy', 1);

// 1. Hide server fingerprint
app.disable('x-powered-by');

// 2. Comprehensive Security Headers with Helmet
app.use(helmet({
  contentSecurityPolicy: false, // Allows inline assets, fonts & map tiles to load seamlessly
  crossOriginEmbedderPolicy: false,
  xContentTypeOptions: true,
  xDnsPrefetchControl: { allow: false },
  xFrameOptions: { action: 'sameorigin' },
  xXssProtection: true
}));

// 3. Environment-Based Whitelisted Cross-Origin Resource Sharing (CORS) Configuration
const defaultOrigins = [
  'https://brisketbox.vercel.app',
  'http://localhost:5173',
  'http://localhost:3000',
  'http://localhost:5000',
  'http://localhost:8081',
  'http://127.0.0.1:8081'
];
// The live website. It is served by Cloudflare, which forwards /api here with the browser's Origin header,
// so these are allowed whatever ALLOWED_ORIGINS says: without them nobody can sign in or order.
const siteOrigins = ['https://brisketbox.cv', 'https://www.brisketbox.cv'];
const envOrigins = (process.env.ALLOWED_ORIGINS || '').split(',').map(o => o.trim()).filter(Boolean);
const allowedOrigins = [...siteOrigins, ...(envOrigins.length > 0 ? envOrigins : defaultOrigins)];

app.use(cors({
  origin: (origin, callback) => {
    if (!origin) return callback(null, true);
    if (allowedOrigins.includes(origin) || /^http:\/\/(localhost|127\.0\.0\.1):(8081|19006)$/.test(origin)) {
      return callback(null, true);
    }
    const isVercelPreview = /^https:\/\/brisketbox(-[a-z0-9-]+)?\.vercel\.app$/.test(origin);
    if (isVercelPreview) {
      return callback(null, true);
    }
    return callback(new Error(`CORS blocked for origin: ${origin}`));
  },
  credentials: true,
  methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
  allowedHeaders: ['Content-Type', 'Authorization', 'X-Requested-With', 'Accept', 'Origin', 'x-guest-token', 'Idempotency-Key']
}));

// 4. Rate limiting on all API routes
const isTest = process.env.NODE_ENV === 'test';

const generalLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: isTest ? 50000 : 500,
  skip: () => isTest,
  standardHeaders: true,
  legacyHeaders: false,
  validate: { xForwardedForHeader: false, default: false },
  message: { error: 'Too many requests from this IP address. Please try again in 15 minutes.' }
});
app.use('/api', generalLimiter);

const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: isTest ? 50000 : 30,
  skip: () => isTest,
  standardHeaders: true,
  legacyHeaders: false,
  validate: { xForwardedForHeader: false, default: false },
  message: { error: 'Too many login attempts. For security, please wait 15 minutes before trying again.' }
});

// Delivery PIN guessing guard. Only failed attempts count, and each signed-in rider has their own
// allowance: riders sharing one shop Wi-Fi or mobile gateway must not lock each other out.
// (Each order also locks after 3 wrong PINs, see handleOrderHandover.)
const pinLimiter = rateLimit({
  windowMs: 5 * 60 * 1000,
  max: isTest ? 50000 : 5,
  skip: () => isTest,
  skipSuccessfulRequests: true,
  keyGenerator: (req) => (req.user?.id ? `user:${req.user.id}` : `ip:${req.ip}`),
  standardHeaders: true,
  legacyHeaders: false,
  validate: { xForwardedForHeader: false, default: false },
  message: { error: 'Too many PIN verification attempts. Please wait 5 minutes before trying again.' }
});

const contactLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: isTest ? 50000 : 20,
  skip: () => isTest,
  standardHeaders: true,
  legacyHeaders: false,
  validate: { xForwardedForHeader: false, default: false },
  message: { error: 'Too many contact messages submitted. Please try again later.' }
});

// Browser crashes are reported here so they show up in the server logs (Vercel > Logs, search "client-error").
const clientErrorLimiter = rateLimit({
  windowMs: 10 * 60 * 1000,
  max: isTest ? 50000 : 30,
  skip: () => isTest,
  standardHeaders: true,
  legacyHeaders: false,
  validate: { xForwardedForHeader: false, default: false }
});
app.post('/api/client-errors', clientErrorLimiter, express.json({ limit: '8kb' }), async (req, res) => {
  const body = req.body && typeof req.body === 'object' ? req.body : {};
  const clip = (value, max) => String(value ?? '').replace(/[\r\n]+/g, ' ').slice(0, max);
  console.error('[client-error]', JSON.stringify({
    message: clip(body.message, 300),
    source: clip(body.source, 200),
    page: clip(body.page, 200),
    stack: clip(body.stack, 800),
    userAgent: clip(req.get('user-agent'), 160)
  }));
  await recordError('browser', clip(body.message, 300), clip(body.page, 200));
  res.status(204).end();
});

// Browsers send a note here when the report-only content policy (vercel.json) WOULD have blocked
// something. Nothing is blocked; the log (search "csp-report") shows what to allow before enforcing it.
app.post('/api/csp-report',
  clientErrorLimiter,
  express.json({ limit: '8kb', type: ['application/csp-report', 'application/reports+json', 'application/json'] }),
  (req, res) => {
    const raw = Array.isArray(req.body) ? req.body[0]?.body : req.body?.['csp-report'];
    const report = raw && typeof raw === 'object' ? raw : {};
    // No query strings: addresses can carry tokens.
    const clip = (value) => String(value ?? '').split('?')[0].replace(/[\r\n]+/g, ' ').slice(0, 160);
    console.warn('[csp-report]', JSON.stringify({
      directive: clip(report['violated-directive'] || report.effectiveDirective),
      blocked: clip(report['blocked-uri'] || report.blockedURL),
      page: clip(report['document-uri'] || report.documentURL)
    }));
    res.status(204).end();
  });

// Registration forms carry KYC photos (base64), so they get a larger allowance than the default
// (still under Vercel's 4.5 MB request cap). The general parser below skips already-parsed bodies.
app.use(['/api/rider/register', '/api/partner/register'], express.json({ limit: '4mb' }));

// 5. Body parser with Raw body retention for cryptographic Webhook signature verification
app.use(express.json({
  limit: '2mb',
  verify: (req, res, buf) => {
    req.rawBody = buf.toString();
  }
}));
app.use(express.urlencoded({ extended: true, limit: '2mb' }));

// Push notifications are queued just before a handler responds. On Vercel the function can be
// frozen the moment the response is sent, cutting off delivery, so hold JSON responses until any
// pending pushes finish (capped at 3s; no delay at all when nothing is pending).
app.use((req, res, next) => {
  const originalJson = res.json.bind(res);
  res.json = (body) => {
    flushPendingPushes(3000).then(() => originalJson(body), () => originalJson(body));
    return res;
  };
  next();
});

// Server faults show up in Admin > Reports. Only the route pattern is kept, never ids or tokens.
app.use((req, res, next) => {
  const send = res.json.bind(res);
  res.json = (body) => {
    if (res.statusCode < 500 || req.path === '/api/health') return send(body);
    // saved before replying: a serverless function can be frozen once the reply has gone
    recordError('server', `${req.method} ${req.baseUrl}${req.route?.path || ''} returned ${res.statusCode}`).finally(() => send(body));
    return res;
  };
  next();
});

// Ensure MongoDB connection is established for serverless / cold-start requests
if (process.env.VERCEL || (process.env.NODE_ENV === 'production' && process.env.NODE_ENV !== 'test')) {
  app.use(async (req, res, next) => {
    if (mongoose.connection.readyState !== 1) {
      try {
        await connectMongoDB();
      } catch (e) {
        // Handled downstream by ensureOnline or error handler
      }
    }
    if (mongoose.connection.readyState === 1) await tidyCatalogOnce(Product);
    next();
  });
}

// Serve frontend static assets (for monolith build)
const clientDist = path.join(__dirname, '../frontend/dist');
if (fs.existsSync(clientDist)) {
  app.use(express.static(clientDist));
}

// 7. Mount specialized sub-routers
app.use('/api/payments', paymentsRouter);
app.use('/api/whatsapp', whatsappWebhookRouter);
app.post('/api/chatbot/chat', (req, res, next) => {
  req.url = '/chatbot/chat';
  whatsappWebhookRouter(req, res, next);
});
app.use('/api/analytics', authenticate, requireAdmin, analyticsRouter);
app.use('/api/site', siteRouter);
app.use('/api/membership', membershipRouter);
app.use('/api/insights', insightsRouter);
app.use('/api/coupons', couponsRouter);
app.use('/api/delivery', deliveryRouter);

// Cold-chain telemetry route for IoT gateway. It only echoes a reading back, but it must still know who
// is calling: the gateway key comes from the environment (no key set = route closed), and a reading
// must be a real number. A missing temperature is never replaced by a "normal" one.
function sameSecret(given, expected) {
  const a = Buffer.from(String(given ?? ''));
  const b = Buffer.from(String(expected));
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}

app.post('/api/iot/coldchain-ping', (req, res) => {
  const { coolerId, boxId, temp, temperature, secretKey } = req.body || {};
  const expectedKey = process.env.IOT_SECRET_KEY;
  if (!expectedKey) {
    return res.status(503).json({ error: 'Sensor gateway is not configured' });
  }
  if (!sameSecret(secretKey, expectedKey)) {
    return res.status(403).json({ error: 'Unauthorized sensor gateway' });
  }

  const id = coolerId || boxId;
  const rawTemp = temp ?? temperature;
  const recordedTemp = typeof rawTemp === 'number' || (typeof rawTemp === 'string' && rawTemp.trim() !== '') ? Number(rawTemp) : NaN;
  if (!id || !Number.isFinite(recordedTemp)) {
    return res.status(400).json({ error: 'coolerId (or boxId) and a real temperature reading are required' });
  }

  const now = new Date();
  const isCompliant = recordedTemp >= 0.0 && recordedTemp <= 4.0;
  res.json({
    success: true,
    coolerId: id,
    recordedTemp,
    isCompliant,
    recordedAt: now.toISOString(),
    status: isCompliant ? 'COLD_CHAIN_NORMAL' : 'TEMPERATURE_BREACH_ALERT'
  });
});

// Health & Database Status check
app.get('/api/health', (req, res) => {
  res.set('Cache-Control', 'no-store');
  // the uptime monitor must notice a lost database, not only a dead server
  const down = Boolean(process.env.MONGODB_URI) && mongoose.connection.readyState !== 1;
  res.status(down ? 503 : 200).json({ status: down ? 'degraded' : 'ok', name: 'BrisketBox API' });
});
// sitemap.xml, built from the live catalog so every product is listed.
app.get('/sitemap.xml', async (req, res) => {
  try {
    const products = await findProducts();
    res.set('Content-Type', 'application/xml; charset=utf-8');
    res.set('Cache-Control', 'public, s-maxage=3600, stale-while-revalidate=86400');
    res.send(buildSitemapXml({ siteUrl: SITE_URL, products }));
  } catch (err) {
    console.error('[Sitemap] failed:', err.message);
    res.status(503).type('text/plain').send('Sitemap is temporarily unavailable.');
  }
});

// Link previews for bots only (vercel.json sends only link-preview and search bots here). The page is
// the normal index.html with this page's own title, description and picture.
async function sendPreview(req, res, preview) {
  const origin = `${req.protocol}://${req.get('host')}`;
  const html = await loadIndexHtml(origin);
  res.set('Content-Type', 'text/html; charset=utf-8');
  res.set('Cache-Control', 'public, s-maxage=600, stale-while-revalidate=3600');
  res.send(preview ? renderPreviewHtml(html, preview) : html);
}

app.get('/product/:id', async (req, res) => {
  try {
    const product = await findProductById(req.params.id);
    await sendPreview(req, res, product ? productPreview(product) : null);
  } catch (err) {
    console.error('[Preview] product failed:', err.message);
    res.status(503).type('text/plain').send('Temporarily unavailable.');
  }
});

app.get(['/privacy', '/terms', '/refund-policy', '/delivery', '/about', '/contact', '/faq', '/blog', '/careers', '/partners', '/testimonials', '/membership'], async (req, res) => {
  try {
    await sendPreview(req, res, pagePreview(req.path));
  } catch (err) {
    console.error('[Preview] page failed:', err.message);
    res.status(503).type('text/plain').send('Temporarily unavailable.');
  }
});

// Staff only: it names the database host and shows how many users and orders exist.
app.get('/api/db/status', authenticate, requireAdmin, async (req, res) => {
  if (mongoose.connection.readyState !== 1) {
    try {
      await connectMongoDB();
    } catch (e) {}
  }
  const [products, orders, coolers, users] = await Promise.all([
    findProducts(),
    findOrders(),
    findCoolers(),
    findUsers()
  ]);
  res.json({
    database: 'MongoDB',
    engine: 'Mongoose ODM',
    ...getMongoStatus(),
    cachedStats: {
      products: products.length,
      orders: orders.length,
      coolers: coolers.length,
      users: users.length
    }
  });
});

app.get('/api/stats', authenticate, requireAdmin, async (req, res) => {
  const [products, orders, coolers, users] = await Promise.all([
    findProducts(),
    findOrders(),
    findCoolers(),
    findUsers()
  ]);
  res.json({
    products: products.length,
    orders: orders.length,
    coolers: coolers.length,
    users: users.length
  });
});

app.get('/api', (req, res) => {
  res.json({ status: 'ok', name: 'BrisketBox API' });
});

// ==========================================
// 1. AUTHENTICATION (Google OAuth 2.0 & Email/Password)
// ==========================================

// Google Sign-In & Sign-Up endpoint with official Google token verification
app.post('/api/auth/google', authLimiter, async (req, res, next) => {
  try {
    await handleGoogleAuth(req, res, createToken);
  } catch (err) {
    console.error('[Google Auth Route Crash]:', err);
    res.status(500).json({ error: 'Google authentication service initializing. Please try again.' });
  }
});

// ---------------------------------------------------------------------------
// Registration email checks: the address must be real (format, not disposable, domain receives
// mail) and proven with a 6-digit code sent to it. On the live site the code is always required:
// if email sending is not set up, sign-up is refused instead of letting an unverified address in.
// ---------------------------------------------------------------------------
const EMAIL_SIGNUP_PAUSED = 'Sign-up with email is paused for a few minutes while we switch on email verification. Please use "Continue with Google" or try again later.';

async function registrationEmailError(cleanEmail, emailCode) {
  const problem = await checkEmailDeliverable(cleanEmail);
  if (problem) return { status: 400, error: problem };
  if (isEmailVerificationRequired()) {
    if (!isEmailResetEnabled()) return { status: 503, error: EMAIL_SIGNUP_PAUSED };
    if (!emailCode) return { status: 400, error: 'Verify your email: tap "Send code" and enter the 6-digit code we email you.', needsEmailCode: true };
    const check = await verifyEmailVerificationCode(cleanEmail, emailCode);
    if (!check.ok) return { status: check.status, error: check.error, needsEmailCode: true };
  }
  return null;
}

/** True when a new account's email was proven by code (the code step is mandatory whenever email sending works). */
const signupEmailVerified = () => isEmailVerificationRequired() && isEmailResetEnabled();

app.get('/api/auth/email/config', (req, res) => {
  res.json({ verificationRequired: isEmailVerificationRequired(), emailSending: isEmailResetEnabled() });
});

app.post('/api/auth/email/send-code', authLimiter, async (req, res) => {
  const email = String(req.body?.email || '').trim().toLowerCase();
  const problem = await checkEmailDeliverable(email);
  if (problem) return res.status(400).json({ error: problem });
  if (await findUser({ email })) return res.status(409).json({ error: 'An account with this email already exists. Try signing in instead.' });
  if (!isEmailResetEnabled()) return res.status(503).json({ error: EMAIL_SIGNUP_PAUSED });
  const sent = await sendEmailVerificationCode(email);
  if (!sent.ok) return res.status(sent.status).json({ error: sent.error });
  res.json({ success: true, message: `We've emailed a 6-digit code to ${email}. It expires in 10 minutes.` });
});

app.post('/api/auth/register', authLimiter, async (req, res) => {
  try {
    const { name, email, password, phone, address, city, upiId } = req.body || {};
    if (!name || !email || !password || typeof email !== 'string' || typeof password !== 'string') {
      return res.status(400).json({ error: 'Valid name, email, and password are required' });
    }
    if (password.length < MIN_PASSWORD_LENGTH) {
      return res.status(400).json({ error: `Your password must be at least ${MIN_PASSWORD_LENGTH} characters.` });
    }

    const cleanEmail = email.trim().toLowerCase();
    const existing = await findUser({ email: cleanEmail });
    if (existing) {
      return res.status(409).json({ error: 'An account with this email already exists' });
    }
    const emailProblem = await registrationEmailError(cleanEmail, req.body?.emailCode);
    if (emailProblem) return res.status(emailProblem.status).json(emailProblem);

    const newUser = {
      id: `usr_${uuidv4().slice(0, 8)}`,
      name: String(name).trim(),
      email: cleanEmail,
      emailVerified: signupEmailVerified(),
      password: bcrypt.hashSync(String(password), 10),
      role: 'customer',
      phone: typeof phone === 'string' && phone.trim() ? normalizePhone(phone) : '',
      city: typeof city === 'string' ? city : 'Bengaluru',
      address: typeof address === 'string' ? address : '1st Cross, Indiranagar, Bengaluru, Karnataka 560038',
      upiId: typeof upiId === 'string' ? upiId : '',
      createdAt: new Date().toISOString()
    };

    await createUser(newUser);
    const token = createToken(newUser);
    const { password: _, ...userWithoutPw } = newUser;
    res.status(201).json({ user: userWithoutPw, token });
  } catch (err) {
    res.status(400).json({ error: err.message || 'Registration failed' });
  }
});

// Standard Login supporting Email or Mobile number
// --- Phone + OTP login (MSG91). Hidden in the UI until MSG91 keys are configured. ---
const OTP_ROLES = ['customer', 'rider', 'partner'];

app.get('/api/auth/otp/config', (req, res) => {
  res.json({ enabled: isOtpEnabled() });
});

app.post('/api/auth/otp/send', authLimiter, async (req, res) => {
  const role = OTP_ROLES.includes(req.body?.role) ? req.body.role : 'customer';
  const phone = normalizeIndianMobile(req.body?.phone);
  if (!phone) return res.status(400).json({ error: 'Enter a valid 10-digit Indian mobile number.' });
  if (!isOtpEnabled()) return res.status(503).json({ error: 'OTP login is not available yet.' });

  // Riders and shops must already be registered. Do not reveal whether a number exists:
  // reply identically, but only send the SMS (which costs money) to registered numbers.
  if (role !== 'customer') {
    const account = await findAccountByPhone(phone, role);
    if (!account) return res.json({ success: true, message: 'If this number is registered, a code has been sent.' });
  }
  const sent = await sendOtp(phone);
  if (!sent.ok) return res.status(sent.status).json({ error: sent.error });
  res.json({ success: true, message: role === 'customer' ? 'Code sent.' : 'If this number is registered, a code has been sent.' });
});

app.post('/api/auth/otp/verify', authLimiter, async (req, res) => {
  const role = OTP_ROLES.includes(req.body?.role) ? req.body.role : 'customer';
  const result = await verifyOtp(req.body?.phone, req.body?.code);
  if (!result.ok) return res.status(result.status).json({ error: result.error });

  let user = await findAccountByPhone(result.phone, role);
  if (!user && role === 'customer') {
    // First OTP login for a customer creates the account (phone is the identity).
    const digits = result.phone.slice(1);
    user = await createUser({
      id: `usr_${uuidv4().slice(0, 8)}`,
      name: 'BrisketBox Customer',
      email: `${digits}@phone.invalid`,
      phone: result.phone,
      role: 'customer',
      walletBalance: 0,
      createdAt: new Date().toISOString()
    });
  }
  if (!user) return res.status(404).json({ error: `No ${role === 'partner' ? 'shop' : role} account is registered with this number.` });

  if (role !== 'customer') {
    const label = role === 'partner' ? 'shop' : 'rider';
    if (user.approvalStatus === 'pending_approval') return res.status(403).json({ error: `Your ${label} application is still pending approval.`, approvalStatus: 'pending_approval' });
    if (user.approvalStatus === 'rejected') return res.status(403).json({ error: `Your ${label} application was not approved.`, approvalStatus: 'rejected' });
    if (user.approvalStatus === 'suspended') return res.status(403).json({ error: `Your ${label} account is suspended.`, approvalStatus: 'suspended' });
  }

  const token = createToken(user);
  const { password: _, ...safeUser } = user;
  res.json({ user: safeUser, token });
});

/** Account for a phone number in a given role; matches stored numbers in any format (+91, spaces). */
async function findAccountByPhone(phone, role) {
  const direct = await findUser({ phone, role });
  if (direct) return direct;
  const candidates = await findUsers({ role });
  return candidates.find(u => normalizeIndianMobile(u.phone) === phone) || null;
}

// ---------------------------------------------------------------------------
// Forgot password: a 6-digit code goes to the account's registered mobile (SMS) and/or email,
// then is exchanged for a new password. Responses never reveal whether an account exists.
// ---------------------------------------------------------------------------
const RESET_ROLES = ['customer', 'rider', 'partner', 'admin'];
const MIN_PASSWORD_LENGTH = 6;

async function findAccountForReset(identifier, role) {
  const raw = String(identifier || '').trim();
  if (!raw) return null;
  if (raw.includes('@')) return findUser({ email: raw.toLowerCase(), role });
  const phone = normalizeIndianMobile(raw);
  return phone ? findAccountByPhone(phone, role) : null;
}

app.get('/api/auth/password/config', (req, res) => {
  res.json({ available: isResetAvailable(), sms: isSmsResetEnabled(), email: isEmailResetEnabled() });
});

app.post('/api/auth/password/forgot', authLimiter, async (req, res) => {
  const role = RESET_ROLES.includes(req.body?.role) ? req.body.role : 'customer';
  const identifier = String(req.body?.identifier || '').trim();
  if (!identifier) return res.status(400).json({ error: 'Enter your registered email or 10-digit mobile number.' });
  if (!isResetAvailable()) {
    return res.status(503).json({ error: 'Password reset by code is not switched on yet. Please contact BrisketBox support to reset your password.' });
  }
  try {
    const user = await findAccountForReset(identifier, role);
    if (user) {
      const result = await requestPasswordReset(user);
      if (!result.ok) return res.status(result.status).json({ error: result.error });
    }
    res.json({
      success: true,
      message: 'If an account with these details exists, we have sent a 6-digit code to its registered mobile number and/or email. It expires in 10 minutes.'
    });
  } catch (err) {
    console.error('[Reset] request failed:', err.message);
    res.status(500).json({ error: 'Could not send a reset code right now. Please try again.' });
  }
});

app.post('/api/auth/password/reset', authLimiter, async (req, res) => {
  const role = RESET_ROLES.includes(req.body?.role) ? req.body.role : 'customer';
  const { identifier, code, newPassword } = req.body || {};
  if (typeof newPassword !== 'string' || newPassword.length < MIN_PASSWORD_LENGTH) {
    return res.status(400).json({ error: `Your new password must be at least ${MIN_PASSWORD_LENGTH} characters.` });
  }
  try {
    const user = await findAccountForReset(identifier, role);
    if (!user) return res.status(400).json({ error: 'That code is not correct.' });
    const check = await verifyPasswordResetCode(user.id, code);
    if (!check.ok) return res.status(check.status).json({ error: check.error });
    await updateUser(user.id, { password: bcrypt.hashSync(newPassword, 10), passwordChangedAt: new Date().toISOString() });
    res.json({ success: true, message: 'Password changed. Sign in with your new password.' });
  } catch (err) {
    console.error('[Reset] reset failed:', err.message);
    res.status(500).json({ error: 'Could not change the password right now. Please try again.' });
  }
});

app.post('/api/auth/login', authLimiter, async (req, res) => {
  try {
    const { email, password } = req.body || {};
    const input = (typeof email === 'string' ? email : '').toLowerCase().trim();
    if (!input || !password || typeof password !== 'string') {
      return res.status(400).json({ error: 'Please enter your email or mobile number, and password' });
    }

    const cleanPhone = input.replace(/[^0-9]/g, '');
    let user = await findUser({ email: input });
    if (!user && cleanPhone.length >= 10) {
      // Compare the last 10 digits exactly (so "+91 98765 43210" and "9876543210" match, but a short
      // stored number can never match someone else's). One number may hold several accounts
      // (e.g. customer and rider): sign in to the one whose password matches.
      const last10 = cleanPhone.slice(-10);
      const matches = (await findUsers()).filter(u => u.phone && String(u.phone).replace(/[^0-9]/g, '').slice(-10) === last10);
      user = matches.find(u => u.password && bcrypt.compareSync(password, u.password)) || matches[0] || null;
    }

    const isPwMatch = Boolean(user && user.password && bcrypt.compareSync(password, user.password));
    if (!user || !isPwMatch) {
      return res.status(401).json({ error: 'Invalid credentials. Please verify your email/phone and password.' });
    }

    if (user.approvalStatus === 'suspended' || user.approvalStatus === 'rejected') {
      return res.status(403).json({ error: `Account is ${user.approvalStatus}. Please contact support.` });
    }
    if ((user.role === 'partner' || user.role === 'rider') && user.approvalStatus !== 'approved') {
      return res.status(403).json({ error: `Account is not approved for login (status: ${user.approvalStatus || 'pending'})` });
    }

    const token = createToken(user);
    setAuthCookie(res, token);
    const { password: _, ...userWithoutPw } = user;
    res.json({ user: userWithoutPw, token });
  } catch (err) {
    res.status(400).json({ error: err.message || 'Login failed' });
  }
});

app.post('/api/auth/logout', async (req, res) => {
  const token = getAuthTokenFromReq(req);
  if (token) {
    try {
      const decoded = verifyToken(token);
      if (decoded?.id) {
        const user = await findUserById(decoded.id);
        if (user) {
          await updateUser(user.id, { tokenVersion: (user.tokenVersion || 0) + 1 });
        }
      }
    } catch (_) {
      // Ignore invalid/expired tokens during logout
    }
  }
  clearAuthCookie(res);
  res.json({ success: true, message: 'Logged out successfully' });
});

app.get('/api/auth/me', authenticate, async (req, res) => {
  const { password: _, licenseDocImage: _ld, rcDocImage: _rc, selfieImage: _si, fssaiDocImage: _fs, ...userWithoutPw } = req.user;
  const activeCoolers = await findCoolers({ currentUserId: req.user.id });
  res.json({
    ...userWithoutPw,
    activeCoolersCount: activeCoolers.length,
    activeCoolers
  });
});

app.patch('/api/auth/profile', authenticate, async (req, res) => {
  const { name, phone, address, city, upiId, savedAddresses } = req.body;
  // Riders and shops change these through an approved request (payouts and sign-in depend on them).
  if (['rider', 'partner'].includes(req.user.role) && (name || phone || city || upiId)) {
    return res.status(403).json({ error: 'Name, phone, city and payment details are changed through a request to BrisketBox Operations.' });
  }
  const updates = {};
  if (name) updates.name = name;
  if (phone) updates.phone = phone;
  if (address) updates.address = address;
  if (city) updates.city = city;
  if (upiId) updates.upiId = upiId;
  if (savedAddresses !== undefined) {
    const parsed = savedAddressesSchema.safeParse(savedAddresses);
    if (!parsed.success) return res.status(400).json({ error: 'Saved addresses are not valid (up to 10, each under 300 characters).' });
    updates.savedAddresses = parsed.data;
  }

  const updated = await updateUser(req.user.id, updates);
  if (!updated) {
    return res.status(404).json({ error: 'User not found' });
  }

  const { password: _, ...safeUser } = updated;
  res.json(safeUser);
});

// ==========================================
// 2. PRODUCTS
// ==========================================

app.get('/api/products', async (req, res) => {
  const { category, search } = req.query;
  let products = await findProducts();

  if (search) {
    const q = search.toLowerCase().trim();
    products = products.filter(p =>
      (p.name && p.name.toLowerCase().includes(q)) ||
      (p.category && p.category.toLowerCase().includes(q)) ||
      (p.cutStyle && p.cutStyle.toLowerCase().includes(q)) ||
      (p.description && p.description.toLowerCase().includes(q)) ||
      (p.origin && p.origin.toLowerCase().includes(q)) ||
      (p.chillingMethod && p.chillingMethod.toLowerCase().includes(q))
    );
  } else if (category && category !== 'All') {
    products = products.filter(p => (p.category || '').toLowerCase() === category.toLowerCase());
  }

  // Let Vercel's edge reuse the list for a few seconds. It never serves its cache to a request that
  // carries a login (Authorization header), so signed-in staff always see live prices and stock.
  if (!search && !req.headers.authorization && mongoose.connection.readyState === 1) {
    res.set('Vercel-CDN-Cache-Control', 'max-age=30, stale-while-revalidate=30');
  }

  res.json(products);
});

app.get('/api/products/:id', async (req, res) => {
  const product = await findProductById(req.params.id);
  if (!product) {
    return res.status(404).json({ error: 'Cut not found in inventory' });
  }
  res.json(product);
});

app.post('/api/products', authenticate, requireAdmin, async (req, res) => {
  const { name, category, description, price, mrp, unit, netWeight, grossWeight, pieces, serves, chillingMethod, catchDate, origin, cutStyle, stock, image } = req.body;
  if (!name || !price || !category) {
    return res.status(400).json({ error: 'Name, price, and category are required' });
  }

  const newProduct = {
    id: `prod_${Date.now()}`,
    name,
    category,
    description: description || 'Daily fresh dressed cut chilled for delivery.',
    price: parseInt(price, 10),
    mrp: parseInt(mrp || price, 10),
    unit: unit || '500g',
    netWeight: netWeight || '450g',
    grossWeight: grossWeight || '500g',
    pieces: pieces || '4-6 Pieces',
    serves: serves || 'Serves 2-3',
    eta: 'Today',
    chillingMethod: chillingMethod || 'Chilled Cold Chain',
    catchDate: catchDate || 'Morning Catch',
    origin: origin || 'Direct Sourcing',
    cutStyle: cutStyle || 'Butcher Fresh Cut',
    stock: parseInt(stock, 10) || 25,
    image: image || placeholderImageFor(category),
    imageUrl: image || placeholderImageFor(category),
    sealed: true,
    inStock: true
  };

  const created = await createProduct(newProduct);
  res.status(201).json(created);
});

// Admin: add the starter catalogue (chicken, mutton, fish, eggs). Existing ids are skipped,
// so it can be pressed again safely and never overwrites prices or stock admin has edited.
app.post('/api/admin/products/starter-catalog', authenticate, requireAdmin, async (req, res) => {
  const added = [];
  const photosUpdated = [];
  let skipped = 0;
  for (const product of STARTER_CATALOG) {
    const existing = await findProductById(product.id);
    if (!existing) {
      added.push(await createProduct({ ...product, sealed: true, inStock: product.stock > 0 }));
      continue;
    }
    skipped++;
    // Already added earlier: only swap a "photo coming soon" picture for the new photo. Prices,
    // stock and any photo admin uploaded are left alone.
    if (isPlaceholderImage(existing.image) && !isPlaceholderImage(product.image)) {
      photosUpdated.push(await updateProduct(product.id, { image: product.image, imageUrl: product.image }));
    }
  }
  res.status(201).json({ added: added.length, skipped, photosUpdated: photosUpdated.length, total: STARTER_CATALOG.length, products: added, updatedProducts: photosUpdated });
});

app.put('/api/products/:id', authenticate, requireAdmin, async (req, res) => {
  const updates = req.body;
  const updated = await updateProduct(req.params.id, updates);
  if (!updated) {
    return res.status(404).json({ error: 'Product not found' });
  }
  res.json(updated);
});

app.delete('/api/products/:id', authenticate, requireAdmin, async (req, res) => {
  const deleted = await deleteProduct(req.params.id);
  if (!deleted) {
    return res.status(404).json({ error: 'Product not found' });
  }
  res.json({ success: true, message: 'Cut removed from active catalog' });
});

// ==========================================
// 3. ORDERS
// ==========================================

// What the cart will be charged, checked against the live catalogue. Read-only: nothing is reserved.
const quoteLimiter = rateLimit({
  windowMs: 10 * 60 * 1000,
  max: isTest ? 50000 : 300,
  skip: () => isTest,
  standardHeaders: true,
  legacyHeaders: false,
  validate: { xForwardedForHeader: false, default: false }
});

app.post('/api/cart/quote', quoteLimiter, authenticateOptional, async (req, res) => {
  const { items, couponCode } = req.body || {};
  if (!Array.isArray(items) || items.length === 0 || items.length > 50) {
    return res.status(400).json({ error: 'Send between 1 and 50 cart lines.' });
  }
  let subtotal = 0;
  const lines = [];
  for (const item of items) {
    const productId = String(item?.productId || '');
    const selectedWeight = String(item?.selectedWeight || '');
    const quantity = Math.min(20, Math.max(1, Math.floor(Number(item?.quantity) || 1)));
    const product = productId ? await findProductById(productId) : null;
    if (!product || !(product.price > 0)) {
      lines.push({ productId, selectedWeight, unitPrice: null, stock: 0 });
      continue;
    }
    const unitPrice = calculateItemUnitPrice(product, selectedWeight);
    const stock = product.inStock === false ? 0 : Math.max(0, Number(product.stock) || 0);
    subtotal += unitPrice * quantity;
    lines.push({ productId, selectedWeight, unitPrice, stock });
  }
  let discount = 0;
  let couponError = null;
  if (couponCode) {
    const result = await validateAndApplyCoupon(String(couponCode).slice(0, 40), req.user, subtotal);
    if (result.valid) discount = result.discount;
    else couponError = result.error || 'This code cannot be applied.';
  }
  res.json({ subtotal, discount, couponError, lines });
});

const placeOrderOnce = orderIdempotency({
  replay: (earlier) => {
    const { pickupCode: _a, pickupAttempts: _b, pickupLockedUntil: _c, ...safe } = earlier;
    return { ...safe, duplicate: true };
  }
});
app.post('/api/orders', authenticate, placeOrderOnce, async (req, res) => {
  const {
    items,
    deliveryAddress,
    city,
    paymentMethod = 'cash',
    deliverySlot,
    deliveryNotes,
    couponCode,
    useWallet = false
  } = req.body;
  const isExpress = req.body?.deliveryType === 'express';

  const normalizedPaymentMethod = typeof paymentMethod === 'string' ? paymentMethod.trim().toLowerCase() : '';
  if (!['cash', 'cod'].includes(normalizedPaymentMethod)) {
    return res.status(400).json({
      error: 'Only Cash on Delivery (cash/cod) is supported on /api/orders. Please use /api/payments/create-order for online or wallet payments.'
    });
  }

  // Delivery area: refused before any pricing, stock or slot work.
  const area = checkServiceArea({ addressDetails: req.body?.addressDetails, deliveryAddress, city });
  if (!area.ok) {
    return res.status(400).json({ error: area.reason, notServiceable: true });
  }

  let express = null;
  if (isExpress) {
    express = await getExpressAvailability(new Date(), { city: area.city });
    if (!express.available) {
      return res.status(400).json({ error: express.reason || 'Express delivery is not available right now. Please pick a scheduled slot.' });
    }
  }

  let pricing;
  try {
    pricing = await calculateOrderPricing({
      items,
      couponCode,
      user: req.user,
      useWallet,
      tipAmount: req.body?.tipAmount,
      deliveryType: isExpress ? 'express' : 'scheduled',
      expressFee: express?.fee || 0
    });
  } catch (priceErr) {
    return res.status(400).json({ error: priceErr.message });
  }

  const {
    processedItems,
    subtotal,
    discountAmount,
    shippingFee,
    walletDeduction,
    netPayable
  } = pricing;

  const isCod = paymentMethod === 'cash' || paymentMethod === 'cod';
  const orderNumber = `BB-${Date.now().toString(36).toUpperCase()}-${crypto.randomBytes(3).toString('hex').toUpperCase()}`;
  const deliveryPin = crypto.randomInt(1000, 10000).toString();
  const pickupCode = crypto.randomInt(1000, 10000).toString();
  const requestedSlotId = (req.body.deliverySlotId || deliverySlot || '').trim();

  // Real Delivery Slot: Atomic reservation & validation based on India time (Asia/Kolkata)
  let reservedSlot = null;
  try {
    if (isExpress) {
      reservedSlot = null; // express orders do not occupy a scheduled slot
    } else if (requestedSlotId) {
      const slotRes = await reserveDeliverySlot({
        slotId: requestedSlotId,
        orderId: orderNumber,
        orderNumber,
        userId: req.user.id,
        isCod
      });
      reservedSlot = slotRes.slot;
    } else {
      const { nextAvailableSlot } = await getAvailableDeliverySlots();
      if (!nextAvailableSlot) {
        return res.status(400).json({ error: 'No delivery slots are currently available. Please select another slot.' });
      }
      const slotRes = await reserveDeliverySlot({
        slotId: nextAvailableSlot.id,
        orderId: orderNumber,
        orderNumber,
        userId: req.user.id,
        isCod
      });
      reservedSlot = slotRes.slot;
    }
  } catch (slotErr) {
    return res.status(400).json({ error: slotErr.message });
  }

  if (reservedSlot?.isPreorder && isCod) {
    const open = (await findOrders({ userId: req.user.id, isPreorder: true }))
      .filter(o => /cash|\bcod\b/i.test(String(o.paymentMethod || '')) &&
        !['DELIVERED', 'CANCELLED', 'FAILED', 'EXPIRED', 'RETURNED_TO_HUB', 'REFUNDED'].includes(String(o.orderStatus || '').toUpperCase()));
    if (open.length >= MAX_OPEN_COD_PREORDERS) {
      await releaseDeliverySlot({ slotId: reservedSlot.id, orderId: orderNumber, isConfirmed: true });
      return res.status(400).json({
        error: `You already have ${open.length} cash-on-delivery pre-orders open. Pay online for this one, or wait until one is delivered.`
      });
    }
  }

  const assignedDeliverySlot = isExpress
    ? `Express · within ${express.minutes} min`
    : (reservedSlot ? reservedSlot.label : (deliverySlot || 'Today, Express Delivery'));
  const assignedDeliverySlotId = reservedSlot ? reservedSlot.id : null;
  const assignedHoldExpiresAt = reservedSlot ? reservedSlot.holdExpiresAt : null;

  // Deduct inventory atomically
  try {
    await deductStock(processedItems);
  } catch (stockErr) {
    if (reservedSlot?.id) await releaseDeliverySlot({ slotId: reservedSlot.id, orderId: orderNumber, isConfirmed: isCod });
    return res.status(409).json({ error: stockErr.message });
  }

  // If wallet deduction used, execute atomic ledger debit
  if (walletDeduction > 0) {
    try {
      await debitWallet({
        userId: req.user.id,
        amount: walletDeduction,
        idempotencyKey: `wallet_order_${orderNumber}_debit`,
        orderId: orderNumber,
        title: `Payment for #${orderNumber}`,
        description: `Store credit used for Order #${orderNumber}`
      });
    } catch (walletErr) {
      if (reservedSlot?.id) await releaseDeliverySlot({ slotId: reservedSlot.id, orderId: orderNumber, isConfirmed: isCod });
      await releaseStock(processedItems);
      return res.status(400).json({ error: walletErr.message });
    }
  }

  if (couponCode) {
    try {
      await recordCouponUsage(couponCode, req.user, orderNumber, discountAmount);
    } catch (couponErr) {
      if (walletDeduction > 0) {
        await creditWallet({
          userId: req.user.id,
          amount: walletDeduction,
          idempotencyKey: `wallet_order_${orderNumber}_coupon_rollback`,
          orderId: orderNumber,
          title: `Refund for #${orderNumber}`,
          description: `Store credit restored after order could not be completed`
        });
      }
      if (reservedSlot?.id) await releaseDeliverySlot({ slotId: reservedSlot.id, orderId: orderNumber, isConfirmed: isCod });
      await releaseStock(processedItems);
      console.error('[Orders] Failed to record coupon usage, rolled back order:', couponErr.message);
      return res.status(409).json({ error: 'This coupon could not be applied to your order. Please try again.' });
    }
  }

  const availableCoolers = await findCoolers({ status: 'available' });
  const assignedCooler = availableCoolers[0] || null;
  if (assignedCooler) {
    await updateCooler(assignedCooler.id, {
      status: 'assigned',
      currentOrderId: orderNumber,
      currentUserId: req.user.id,
      currentUserName: req.user.name
    });
  }

  const now = new Date();
  const timeStr = `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;
  // Only shops and riders in the order's city (admin queue if none is available there).
  const assignedRider = await assignFleetRiderForOrder(null, { city: area.city });
  // Auto-dispatch to an available partner shop (falls back to admin queue if none is accepting orders)
  const assignedPartner = await assignPartnerForOrder(null, { city: area.city });

  const order = {
    id: orderNumber,
    orderNumber,
    deliveryPin,
    userId: req.user.id,
    customerName: req.user.name,
    customerEmail: req.user.email,
    customerPhone: req.user.phone ? normalizePhone(req.user.phone) : '',
    deliveryAddress: deliveryAddress || req.user.address || 'Address provided at checkout',
    city: area.city || city || req.user.city || '',
    serviceCity: area.city,
    items: processedItems,
    subtotal,
    discountAmount,
    couponCode: couponCode || null,
    shippingFee,
    memberFreeDelivery: pricing.memberFreeDelivery,
    tipAmount: pricing.tipAmount,
    walletDeduction,
    stockDeducted: true,
    total: netPayable,
    totalAmount: netPayable,
    status: 'Preparing',
    orderStatus: 'CONFIRMED',
    lifecycleStatus: 'CONFIRMED',
    partnerId: assignedPartner.partnerId,
    partnerName: assignedPartner.partnerName,
    partnerAssignedAt: assignedPartner.partnerAssignedAt,
    partnerDeclineHistory: [],
    needsReassignment: !assignedPartner.partnerId,
    paymentMethod: walletDeduction > 0 ? `Wallet (₹${walletDeduction}) + ${paymentMethod.toUpperCase()}` : paymentMethod,
    paymentStatus: netPayable === 0 ? 'PAID' : 'PENDING',
    coolerId: assignedCooler?.id || null,
    coolerModel: assignedCooler?.model || null,
    liveTemp: null,
    riderId: assignedRider?.riderId || null,
    riderFullName: assignedRider?.riderFullName || null,
    riderName: assignedRider?.riderName || null,
    riderPhone: assignedRider?.riderPhone || null,
    riderVehicle: assignedRider?.riderVehicle || null,
    deliveryExecutive: assignedRider?.deliveryExecutive || null,
    lifecycleTimestamps: {
      confirmedAt: now.toISOString(),
      assignedAt: now.toISOString()
    },
    tempLog: [],
    deliverySlotId: assignedDeliverySlotId,
    deliverySlot: assignedDeliverySlot,
    holdExpiresAt: assignedHoldExpiresAt,
    isPreorder: Boolean(reservedSlot?.isPreorder),
    specialDayName: reservedSlot?.event || null,
    deliveryType: isExpress ? 'express' : 'scheduled',
    expressFee: pricing.expressFee || 0,
    promisedBy: isExpress ? express.promisedBy : null,
    slotReleased: false,
    trackingCode: `BB-TRK-${crypto.randomBytes(3).toString('hex').toUpperCase()}`,
    pinAttempts: 0,
    pinLockedUntil: null,
    pickupCode,
    pickupAttempts: 0,
    pickupLockedUntil: null,
    createdAt: new Date().toISOString(),
    requestKey: req.orderRequestKey || null,
    deliveryNotes: deliveryNotes || ''
  };

  try {
    await createOrder(order);
  } catch (saveErr) {
    // The order could not be saved, so hand back everything already taken for it
    console.error('[Orders] Saving the order failed, rolling back:', saveErr.message);
    await releaseStock(processedItems).catch(() => {});
    if (reservedSlot?.id) await releaseDeliverySlot({ slotId: reservedSlot.id, orderId: orderNumber, isConfirmed: isCod }).catch(() => {});
    if (walletDeduction > 0) {
      await creditWallet({
        userId: req.user.id, amount: walletDeduction, idempotencyKey: `wallet_order_${orderNumber}_save_rollback`,
        orderId: orderNumber, title: `Refund for #${orderNumber}`, description: 'Store credit restored after the order could not be saved'
      }).catch(() => {});
    }
    if (assignedCooler) await updateCooler(assignedCooler.id, { status: 'available', currentOrderId: null, currentUserId: null, currentUserName: null }).catch(() => {});
    if (couponCode) await releaseCouponUsage(orderNumber).catch(() => {});
    return res.status(500).json({ error: 'We could not place your order. Nothing was charged, please try again.' });
  }
  notifyOrderDispatched(order);
  broadcastEvent('order.created', {
    orderId: order.id,
    userId: order.userId,
    partnerId: order.partnerId || null,
    riderId: order.riderId || null,
    status: order.orderStatus,
    total: order.totalAmount || order.total
  });
  const { pickupCode: _pc, pickupAttempts: _pa, pickupLockedUntil: _pl, ...safeOrder } = order;
  res.status(201).json(safeOrder);
});

// Helper to format consistent privacy-preserving assigned rider details
function sanitizeAssignedRider(order) {
  if (!order) return null;
  if (order.riderId) {
    const fullName = order.riderFullName || order.riderName || 'Assigned Fleet Rider';
    return {
      fullName,
      firstName: fullName.split(' ')[0],
      riderId: order.riderId ? `RD-${order.riderId.slice(-4).toUpperCase()}` : 'RD-FLEET',
      vehicle: order.riderVehicle || null,
      status: order.lifecycleStatus || order.status || 'Rider Assigned',
      estimatedArrival: order.riderEta || null,
      maskedPhone: order.riderPhone ? `${order.riderPhone.slice(0, 8)} •••${order.riderPhone.slice(-2)}` : '',
      secureCall: true,
      profilePhoto: order.riderAvatar || null
    };
  } else if (order.riderName || order.riderFullName || order.deliveryExecutive) {
    const cleanExec = order.deliveryExecutive ? order.deliveryExecutive.replace(/\s*\([^)]*\)/g, '').trim() : '';
    const fullName = order.riderFullName || cleanExec || order.riderName || 'Assigned Fleet Rider';
    return {
      fullName,
      firstName: fullName.split(' ')[0],
      riderId: 'RD-FLEET',
      vehicle: order.riderVehicle || null,
      status: order.lifecycleStatus || order.status || 'Rider Assigned',
      estimatedArrival: order.riderEta || null,
      maskedPhone: order.riderPhone ? `${order.riderPhone.slice(0, 8)} •••${order.riderPhone.slice(-2)}` : '',
      secureCall: true,
      profilePhoto: order.riderAvatar || null
    };
  }
  return null;
}

// Strict multi-role order privacy sanitizer:
// ONLY the owning customer may ever receive deliveryPin.
// ONLY the assigned rider may ever receive pickupCode.
function sanitizeOrderForUser(order, user) {
  if (!order) return null;
  const raw = (typeof order.toObject === 'function') ? order.toObject() : { ...order };
  const { deliveryPin, pinAttempts, pinLockedUntil, pickupCode, pickupAttempts, pickupLockedUntil, ...safeOrder } = raw;

  const isOwnerCustomer = Boolean(user && user.role === 'customer' && raw.userId === user.id);
  const isAssignedRider = Boolean(user && user.role === 'rider' && raw.riderId === user.id);

  if (isOwnerCustomer && deliveryPin) {
    safeOrder.deliveryPin = deliveryPin;
  }
  if (isOwnerCustomer) {
    // What the customer may do right now (drives the Cancel / Reschedule buttons and their messages).
    safeOrder.customerPolicy = customerOrderPolicy(raw);
  }
  if (isAssignedRider && pickupCode) {
    safeOrder.pickupCode = pickupCode;
  }

  // Rider privacy: customers see the rider's live position only while their order is on the road.
  if (user && user.role === 'customer') {
    const stage = String(raw.lifecycleStatus || raw.orderStatus || '').toUpperCase();
    if (stage !== 'OUT_FOR_DELIVERY' && stage !== 'ARRIVED') {
      safeOrder.riderLocation = null;
    }
  }

  return {
    ...safeOrder,
    assignedRider: sanitizeAssignedRider(raw)
  };
}

// FSSAI asks for the seller's licence number on the invoice. A customer's orders carry the number of
// the shop that supplied them (blank numbers are skipped, never filled in). Only the number is added:
// nothing else about the partner leaves the server.
async function addSellerFssai(orders, user) {
  if (!user || user.role !== 'customer') return orders;
  if (!orders.some(o => o && o.partnerId)) return orders;
  const partners = await findUsers({ role: 'partner' });
  const fssaiByShop = new Map();
  for (const p of partners) {
    const n = String(p.fssaiNumber || '').trim();
    if (!n) continue;
    if (p.id) fssaiByShop.set(p.id, n);
    if (p.shopId) fssaiByShop.set(p.shopId, n);
  }
  return orders.map(o => {
    const n = o && o.partnerId ? fssaiByShop.get(o.partnerId) : null;
    return n ? { ...o, partnerFssai: n } : o;
  });
}

app.get('/api/orders', authenticate, async (req, res) => {
  let filter = {};
  if (req.user.role === 'admin') {
    // Admin can view all orders; check stale partner orders for reassignment
    await autoDeclineStalePendingOrders();
  } else if (req.user.role === 'customer') {
    filter = { userId: req.user.id };
  } else if (req.user.role === 'rider') {
    filter = { riderId: req.user.id, orderStatus: { $ne: 'PENDING_PAYMENT' } };
  } else if (req.user.role === 'partner') {
    filter = {
      $or: [{ partnerId: req.user.shopId }, { partnerId: req.user.id }],
      orderStatus: { $ne: 'PENDING_PAYMENT' }
    };
  } else {
    return res.json([]);
  }

  const orders = await findOrders(filter);
  const sanitized = await addSellerFssai(orders.map(o => sanitizeOrderForUser(o, req.user)), req.user);
  res.json(sanitized);
});

app.get('/api/orders/:id', authenticate, async (req, res) => {
  const order = await findOrderById(req.params.id);
  if (!order) {
    return res.status(404).json({ error: 'Order not found' });
  }

  const isOwnerCustomer = req.user.role === 'customer' && order.userId === req.user.id;
  const isAssignedRider = req.user.role === 'rider' && order.riderId === req.user.id;
  const isAssignedPartner = req.user.role === 'partner' && (order.partnerId === req.user.shopId || order.partnerId === req.user.id);
  const isAdmin = req.user.role === 'admin';

  if (!isOwnerCustomer && !isAssignedRider && !isAssignedPartner && !isAdmin) {
    return res.status(403).json({ error: 'Access denied: You do not own or manage this order' });
  }

  const cooler = order.coolerId ? await findCoolerById(order.coolerId) : null;
  const [sanitized] = await addSellerFssai([sanitizeOrderForUser(order, req.user)], req.user);

  res.json({
    ...sanitized,
    coolerDetails: cooler
  });
});

// ==========================================
// 4A. RIDER ECOSYSTEM ENDPOINTS
// ==========================================

app.post('/api/rider/register', authLimiter, async (req, res) => {
  try {
    // TODO (Production): SMS Gateway / WhatsApp OTP verification (e.g. Twilio / Msg91 / Kaleyra).
    // Send 6-digit one-time password to `phone`, verify OTP token before persisting rider account.
    const { 
      name, email, phone, password, address, vehicleType, vehicleNumber, licenseNumber, upiId,
      licenseDocImage, rcDocImage, selfieImage
    } = req.body || {};
    if (!name || !email || !password || !phone || typeof email !== 'string' || typeof password !== 'string') {
      return res.status(400).json({ error: 'Valid name, email, phone, and password strings are required for rider onboarding' });
    }
    // Which city the rider works in: orders are only offered within the same city.
    const workCity = req.body?.city ? serviceCityFromName(req.body.city) : DEFAULT_SERVICE_CITY;
    if (!workCity) {
      return res.status(400).json({ error: `Choose a city we deliver in: ${SERVICE_CITIES.join(', ')}.` });
    }
    if (password.length < MIN_PASSWORD_LENGTH) {
      return res.status(400).json({ error: `Your password must be at least ${MIN_PASSWORD_LENGTH} characters.` });
    }
    for (const [field, value] of [['licenseDocImage', licenseDocImage], ['rcDocImage', rcDocImage], ['selfieImage', selfieImage]]) {
      if (value !== undefined && value !== null && value !== '' && !isValidDocumentDataUri(value)) {
        return res.status(400).json({ error: `${field} must be a base64 image or PDF data URI` });
      }
    }

    const cleanEmail = email.trim().toLowerCase();
    const existing = await findUser({ email: cleanEmail });
    if (existing) {
      // Resubmitting after a dropped connection: the first attempt already went through.
      if (existing.role === 'rider' && existing.password && bcrypt.compareSync(password, existing.password)) {
        const status = existing.approvalStatus || 'pending_approval';
        return res.status(200).json({
          alreadySubmitted: true,
          approvalStatus: status,
          message: status === 'approved'
            ? 'Your rider account is already approved. Please sign in.'
            : 'We already received your application. It is pending Operations approval.'
        });
      }
      return res.status(409).json({ error: 'An account with this email already exists. Try signing in instead.' });
    }
    const emailProblem = await registrationEmailError(cleanEmail, req.body?.emailCode);
    if (emailProblem) return res.status(emailProblem.status).json(emailProblem);

    const cleanPhone = String(phone).replace(/\D/g, '');
    const riderId = `usr_rider_${uuidv4().slice(0, 6)}`;

    // Store KYC documents separately in UserDocument collection (no base64 inside User document)
    let licenseDocId = '';
    let licenseDocUrl = '';
    let rcDocId = '';
    let rcDocUrl = '';
    let selfieDocId = '';
    let selfieDocUrl = '';

    if (licenseDocImage && typeof licenseDocImage === 'string') {
      licenseDocId = `doc_dl_${uuidv4().slice(0, 8)}`;
      licenseDocUrl = `/api/admin/users/${riderId}/documents/${licenseDocId}`;
      await createUserDocument({
        id: licenseDocId,
        userId: riderId,
        docType: 'licenseDoc',
        data: licenseDocImage,
        fileSize: Math.round(licenseDocImage.length * 0.75),
        createdAt: new Date().toISOString()
      });
      scheduleDocumentVerification({
        documentId: licenseDocId, dataUri: licenseDocImage, docType: 'licenseDoc',
        submittedFields: { name, licenseNumber }
      });
    }

    if (rcDocImage && typeof rcDocImage === 'string') {
      rcDocId = `doc_rc_${uuidv4().slice(0, 8)}`;
      rcDocUrl = `/api/admin/users/${riderId}/documents/${rcDocId}`;
      await createUserDocument({
        id: rcDocId,
        userId: riderId,
        docType: 'rcDoc',
        data: rcDocImage,
        fileSize: Math.round(rcDocImage.length * 0.75),
        createdAt: new Date().toISOString()
      });
      scheduleDocumentVerification({
        documentId: rcDocId, dataUri: rcDocImage, docType: 'rcDoc',
        submittedFields: { vehicleNumber }
      });
    }

    if (selfieImage && typeof selfieImage === 'string') {
      selfieDocId = `doc_selfie_${uuidv4().slice(0, 8)}`;
      selfieDocUrl = `/api/admin/users/${riderId}/documents/${selfieDocId}`;
      await createUserDocument({
        id: selfieDocId,
        userId: riderId,
        docType: 'selfie',
        data: selfieImage,
        fileSize: Math.round(selfieImage.length * 0.75),
        createdAt: new Date().toISOString()
      });
      scheduleDocumentVerification({
        documentId: selfieDocId, dataUri: selfieImage, docType: 'selfie',
        submittedFields: { name }
      });
    }

    const newRider = {
      id: riderId,
      name: String(name).trim(),
      email: cleanEmail,
      emailVerified: signupEmailVerified(),
      phone: normalizePhone(String(phone)),
      password: bcrypt.hashSync(String(password), 10),
      role: 'rider',
      approvalStatus: 'pending_approval',
      city: workCity,
      address: typeof address === 'string' ? address : workCity,
      vehicleType: typeof vehicleType === 'string' ? vehicleType : 'Electric 2-Wheeler (EV)',
      vehicleNumber: typeof vehicleNumber === 'string' ? vehicleNumber : 'KA-04-EV-TEMP',
      licenseNumber: typeof licenseNumber === 'string' ? licenseNumber : 'DL-TEMP-PENDING',
      licenseDocId,
      licenseDocUrl,
      rcDocId,
      rcDocUrl,
      selfieDocId,
      selfieDocUrl,
      upiId: typeof upiId === 'string' ? upiId : `${cleanPhone.slice(-10)}@okaxis`,
      online: false,
      earningsToday: 0,
      deliveriesToday: 0,
      rating: null,
      ratingCount: 0,
      createdAt: new Date().toISOString()
    };

    await createUser(newRider);
    const { password: _, ...safeRider } = newRider;
    res.status(201).json({
      message: 'Rider registration submitted. Your application is under review by Operations.',
      rider: safeRider
    });
  } catch (err) {
    res.status(400).json({ error: err.message || 'Rider registration failed' });
  }
});

app.post('/api/rider/login', authLimiter, async (req, res) => {
  try {
    // TODO (Production): Phone + OTP login authentication (e.g. Twilio Verify / Firebase Auth / Msg91).
    // Verify phone via one-time SMS/WhatsApp PIN before issuing JWT session token.
    const { email, password } = req.body || {};
    const input = (typeof email === 'string' ? email : '').toLowerCase().trim();
    if (!input || !password || typeof password !== 'string') {
      return res.status(400).json({ error: 'Rider email/phone and password required' });
    }

    const cleanDigits = input.replace(/[^0-9]/g, '');
    let user = await findUser({ email: input });
    if (!user && cleanDigits.length >= 10) {
      const riders = await findUsers({ role: 'rider' });
      user = riders.find(u => u.phone && String(u.phone).replace(/[^0-9]/g, '').endsWith(cleanDigits));
    }

    const isPwMatch = Boolean(user && user.password && bcrypt.compareSync(password, user.password));
    if (!user || !isPwMatch) {
      return res.status(401).json({ error: 'Invalid credentials. Please verify your rider credentials.' });
    }

    if (user.role !== 'rider' && user.role !== 'admin') {
      return res.status(403).json({ error: 'Access denied: This login is exclusively for BrisketBox Delivery Riders.' });
    }

    if (user.approvalStatus === 'pending_approval') {
      return res.status(403).json({
        error: 'Your rider application is currently Pending Approval from the Operations Admin.',
        approvalStatus: 'pending_approval'
      });
    }

    if (user.approvalStatus === 'rejected') {
      return res.status(403).json({
        error: 'Your rider application was not approved by Operations.',
        approvalStatus: 'rejected'
      });
    }

    if (user.approvalStatus === 'suspended') {
      return res.status(403).json({
        error: 'Your rider partner account is currently suspended.',
        approvalStatus: 'suspended'
      });
    }

    const token = createToken(user);
    const { password: _, ...userWithoutPw } = user;
    res.json({ user: userWithoutPw, token });
  } catch (err) {
    res.status(400).json({ error: err.message || 'Rider login failed' });
  }
});

app.get('/api/rider/me', authenticate, requireRole('rider'), async (req, res) => {
  const { password: _, licenseDocImage: _ld, rcDocImage: _rc, selfieImage: _si, fssaiDocImage: _fs, ...safeRider } = req.user;
  try {
    const allRiderOrders = await findOrders({ riderId: req.user.id });
    const today = new Date();
    today.setHours(0, 0, 0, 0);

    const deliveredOrders = allRiderOrders.filter(o => 
      o.orderStatus === 'DELIVERED' || o.lifecycleStatus === 'DELIVERED'
    );

    const deliveredToday = deliveredOrders.filter(o => {
      const d = o.deliveredAt ? new Date(o.deliveredAt) : (o.updatedAt ? new Date(o.updatedAt) : null);
      return d && d >= today;
    });

    const deliveriesToday = deliveredToday.length;
    // Flat pay per delivered order, worked out from today's deliveries (no hidden bonus, and no
    // stale stored total carried over from earlier days).
    const earningsToday = deliveriesToday * RIDER_PAY_PER_DELIVERY;

    safeRider.deliveriesToday = deliveriesToday;
    safeRider.totalDeliveries = deliveredOrders.length || req.user.totalDeliveries || 0;
    safeRider.earningsToday = earningsToday;
    // Only show a rating backed by real customer ratings; otherwise the app shows "New rider".
    safeRider.ratingCount = req.user.ratingCount || 0;
    safeRider.rating = safeRider.ratingCount > 0 ? req.user.rating : null;
  } catch (err) {
    // Keep safeRider as is if query fails
  }
  res.json(safeRider);
});

// ---------------------------------------------------------------------------
// Rider profile changes: the rider asks, Operations approves. Nothing on the account changes
// until an admin approves, because payouts (UPI), sign-in (phone) and KYC (vehicle, licence)
// depend on these details.
// ---------------------------------------------------------------------------
const RIDER_VEHICLE_TYPES = ['Electric 2-Wheeler (EV)', 'Motorcycle (Petrol)', 'Scooter'];
const RIDER_CHANGE_DOCS = { licenseDocImage: ['licenseDoc', 'doc_dl_', 'licenseDocId', 'licenseDocUrl'], rcDocImage: ['rcDoc', 'doc_rc_', 'rcDocId', 'rcDocUrl'] };

/** Checks the requested rider details. Returns { fields } with clean values, or { error }. */
async function cleanRiderProfileChange(body, rider) {
  const fields = {};
  const text = v => (typeof v === 'string' ? v.trim() : '');

  if (body.phone !== undefined) {
    const phone = normalizeIndianMobile(body.phone);
    if (!phone) return { error: 'Enter a valid 10-digit Indian mobile number.' };
    if (normalizeIndianMobile(rider.phone) !== phone) {
      const other = await findAccountByPhone(phone, 'rider');
      if (other && other.id !== rider.id) return { error: 'Another rider account already uses this mobile number.' };
      fields.phone = phone;
    }
  }
  if (body.vehicleType !== undefined) {
    if (!RIDER_VEHICLE_TYPES.includes(body.vehicleType)) return { error: `Vehicle type must be one of: ${RIDER_VEHICLE_TYPES.join(', ')}.` };
    if (body.vehicleType !== rider.vehicleType) fields.vehicleType = body.vehicleType;
  }
  if (body.vehicleNumber !== undefined) {
    const v = text(body.vehicleNumber).toUpperCase().replace(/\s+/g, ' ');
    if (!/^[A-Z0-9][A-Z0-9 -]{5,14}$/.test(v)) return { error: 'Enter the vehicle number as on the RC, for example KA-01-EV-4521.' };
    if (v !== rider.vehicleNumber) fields.vehicleNumber = v;
  }
  if (body.licenseNumber !== undefined) {
    const v = text(body.licenseNumber).toUpperCase().replace(/\s+/g, '');
    if (!/^[A-Z0-9-]{8,20}$/.test(v)) return { error: 'Enter the driving licence number as printed on the licence.' };
    if (v !== rider.licenseNumber) fields.licenseNumber = v;
  }
  if (body.upiId !== undefined) {
    const v = text(body.upiId).toLowerCase();
    if (!/^[a-z0-9._-]{2,256}@[a-z]{2,64}$/.test(v)) return { error: 'Enter a valid UPI ID, for example name@okaxis.' };
    if (v !== rider.upiId) fields.upiId = v;
  }
  for (const field of Object.keys(RIDER_CHANGE_DOCS)) {
    const value = body[field];
    if (value === undefined || value === null || value === '') continue;
    if (!isValidDocumentDataUri(value)) return { error: 'Documents must be a photo (JPG/PNG/WebP) or PDF.' };
    fields[field] = value;
  }
  return { fields };
}

app.post('/api/rider/profile-change', authenticate, requireRole('rider'), async (req, res) => {
  try {
    const rider = req.user;
    if (rider.pendingProfileChange) {
      return res.status(409).json({ error: 'You already have a change waiting for approval. Cancel it first to send a new one.' });
    }
    const { fields, error } = await cleanRiderProfileChange(req.body || {}, rider);
    if (error) return res.status(400).json({ error });
    if (Object.keys(fields).length === 0) return res.status(400).json({ error: 'Nothing changed.' });

    // New document photos are stored as documents now and only linked to the account on approval.
    const changes = {};
    const newDocs = {};
    for (const [key, value] of Object.entries(fields)) {
      const doc = RIDER_CHANGE_DOCS[key];
      if (!doc) { changes[key] = value; continue; }
      const [docType, prefix] = doc;
      const docId = `${prefix}${uuidv4().slice(0, 8)}`;
      await createUserDocument({
        id: docId, userId: rider.id, docType, data: value,
        fileSize: Math.round(value.length * 0.75), createdAt: new Date().toISOString()
      });
      newDocs[docType] = { id: docId, url: `/api/admin/users/${rider.id}/documents/${docId}` };
    }

    const pendingProfileChange = {
      id: `chg_${uuidv4().slice(0, 8)}`,
      changes,
      documents: newDocs,
      // What the rider had before, so Operations can compare.
      previous: Object.fromEntries(Object.keys(changes).map(k => [k, rider[k] ?? ''])),
      requestedAt: new Date().toISOString()
    };
    const updated = await updateUser(rider.id, { pendingProfileChange });
    if (!updated) return res.status(404).json({ error: 'Rider not found' });
    res.status(201).json({ success: true, pendingProfileChange });
  } catch (err) {
    console.error('[Rider profile change]', err?.message || err);
    res.status(500).json({ error: 'Could not send your change. Please try again.' });
  }
});

app.delete('/api/rider/profile-change', authenticate, requireRole('rider'), async (req, res) => {
  if (!req.user.pendingProfileChange) return res.status(404).json({ error: 'There is no change waiting for approval.' });
  await updateUser(req.user.id, { pendingProfileChange: null });
  res.json({ success: true });
});

app.patch('/api/rider/status', authenticate, requireRole('rider'), requireApproved, async (req, res) => {
  const { online } = req.body;
  const updated = await updateUser(req.user.id, { online: !!online, isOnline: !!online });
  const { password: _, ...safeRider } = updated;

  // Going online picks up the oldest run that is waiting for a rider (placed while nobody was
  // available), skipping runs this rider already rejected. One run per toggle keeps load fair.
  if (online) {
    const waiting = (await findOrders({ orderStatus: { $in: ['CONFIRMED', 'PREPARING', 'QUALITY_CHECK', 'PACKED', 'READY_FOR_PICKUP'] } }))
      .filter(o => !o.riderId && !(o.riderRejectHistory || []).some(h => h.riderId === req.user.id))
      .sort((a, b) => new Date(a.createdAt || 0) - new Date(b.createdAt || 0));
    const run = waiting[0];
    if (run) {
      const name = req.user.name || 'Delivery Partner';
      await updateOrder(run.id, {
        riderId: req.user.id,
        riderFullName: name,
        riderName: name.split(' ')[0],
        riderPhone: req.user.phone || '',
        riderVehicle: req.user.vehicleType
          ? `${req.user.vehicleType}${req.user.vehicleNumber ? ` (${req.user.vehicleNumber})` : ''}`
          : (req.user.vehicleNumber || null),
        deliveryExecutive: name
      });
      broadcastEvent('order.assigned', { orderId: run.id, riderId: req.user.id, offerRiderId: req.user.id, partnerId: run.partnerId, userId: run.userId });
      safeRider.pickedUpWaitingOrderId = run.id;
    }
  }

  res.json(safeRider);
});

app.patch('/api/rider/location', authenticate, requireRole('rider'), requireApproved, async (req, res) => {
  const { lat, lng, speed, heading } = req.body;
  if (typeof lat !== 'number' || typeof lng !== 'number') {
    return res.status(400).json({ error: 'Valid lat and lng numbers required' });
  }

  const riderLocation = {
    lat,
    lng,
    speed: typeof speed === 'number' ? speed : 0,
    heading: typeof heading === 'number' ? heading : 0,
    timestamp: new Date().toISOString()
  };

  try {
    await updateUser(req.user.id, { lastLocation: riderLocation, lastLocationAt: new Date() });
    const activeOrders = await findOrders({
      riderId: req.user.id,
      orderStatus: { $in: ['OUT_FOR_DELIVERY', 'ARRIVED', 'PACKED', 'READY_FOR_PICKUP'] }
    });
    for (const ord of activeOrders) {
      await updateOrder(ord.id, { riderLocation });
      broadcastEvent('rider.location', {
        orderId: ord.id,
        userId: ord.userId,
        riderId: req.user.id,
        location: riderLocation
      });
    }
  } catch (err) {
    console.error('Error updating rider location:', err);
  }

  res.json({ success: true, location: riderLocation });
});

app.get('/api/rider/orders', authenticate, requireRole('rider'), requireApproved, async (req, res) => {
  const assigned = await findOrders({ riderId: req.user.id });
  const sanitized = assigned.map(o => sanitizeOrderForUser(o, req.user));
  res.json(sanitized);
});

// The PIN limiter guards delivery-PIN guessing only. Applying it to every stage change made a rider
// with two runs hit "Too many PIN attempts" just by marking them picked up / arrived.
const pinLimiterForDelivery = (req, res, next) => (
  normalizeLifecycle(req.body?.lifecycleStatus) === ORDER_LIFECYCLE.DELIVERED ? pinLimiter(req, res, next) : next()
);

app.patch('/api/rider/orders/:id/lifecycle', authenticate, requireRole('rider'), requireApproved, pinLimiterForDelivery, validate(riderLifecycleSchema), async (req, res) => {
  const { lifecycleStatus, pin, coolerReturned, podImage, notes } = req.body;
  const order = await findOrderById(req.params.id);
  if (!order) {
    return res.status(404).json({ error: 'Order not found' });
  }

  // Ensure rider can only update their own assigned order
  if (req.user.role !== 'admin' && order.riderId !== req.user.id) {
    return res.status(403).json({ error: 'Access denied: You are not the assigned rider for this order' });
  }

  // State machine validation
  const targetStatus = normalizeLifecycle(lifecycleStatus);
  if (!isValidTransition(order.lifecycleStatus, targetStatus)) {
    return res.status(400).json({
      error: `Invalid lifecycle transition from '${order.lifecycleStatus || order.status}' to '${targetStatus}'.`
    });
  }

  if (!canRoleExecuteTransition('rider', order.lifecycleStatus, targetStatus)) {
    return res.status(403).json({
      error: `Riders are not authorized to transition order to '${targetStatus}'.`
    });
  }

  if (order.riderId && order.riderId !== req.user.id && req.user.role !== 'admin') {
    return res.status(403).json({ error: 'You are not assigned to this delivery run' });
  }

  // DELIVERED lifecycle state must always go through handleOrderHandover for atomic PIN verification & rate limiting
  if (lifecycleStatus === 'DELIVERED' || targetStatus === ORDER_LIFECYCLE.DELIVERED) {
    return handleOrderHandover(req, res);
  }

  const nowIso = new Date().toISOString();
  const timestamps = { ...(order.lifecycleTimestamps || {}) };

  let statusLabel = order.status;
  let targetOrderStatus = order.orderStatus;
  if (lifecycleStatus === 'PICKED_UP') {
    timestamps.pickedUpAt = timestamps.pickedUpAt || nowIso;
    statusLabel = 'Picked Up from Hub';
    targetOrderStatus = 'READY_FOR_PICKUP';
  } else if (lifecycleStatus === 'OUT_FOR_DELIVERY') {
    timestamps.outForDeliveryAt = timestamps.outForDeliveryAt || nowIso;
    statusLabel = 'Out for Delivery';
    targetOrderStatus = 'OUT_FOR_DELIVERY';
  } else if (lifecycleStatus === 'ARRIVED') {
    timestamps.arrivedAt = timestamps.arrivedAt || nowIso;
    statusLabel = 'Arrived at Customer Doorstep';
    targetOrderStatus = 'ARRIVED';
  } else if (lifecycleStatus === 'RETURNED_TO_HUB') {
    timestamps.returnedToHubAt = nowIso;
    statusLabel = 'Returned to Hub (Customer Unreachable)';
    targetOrderStatus = 'RETURNED_TO_HUB';
  }

  const updates = {
    orderStatus: targetOrderStatus,
    lifecycleStatus: lifecycleStatus || order.lifecycleStatus,
    status: statusLabel,
    riderId: req.user.id,
    riderName: req.user.name.split(' ')[0],
    riderFullName: req.user.name,
    riderPhone: req.user.phone ? normalizePhone(req.user.phone) : '',
    riderVehicle: req.user.vehicleType ? `${req.user.vehicleType} (${req.user.vehicleNumber || ''})` : 'EV 2-Wheeler',
    lifecycleTimestamps: timestamps
  };

  if (coolerReturned) {
    updates.coolerReturned = true;
  }

  if (lifecycleStatus === 'RETURNED_TO_HUB') {
    updates.returnReason = req.body.returnReason || 'Customer Unreachable';
    updates.returnPhoto = req.body.returnPhoto || podImage || null;
    updates.handoverNotes = notes || 'Customer unreachable 10-min wait protocol completed';
  }

  const updatedOrder = await updateOrder(order.id, updates);
  broadcastEvent('order.status_changed', {
    orderId: order.id,
    orderNumber: order.orderNumber,
    status: targetOrderStatus,
    lifecycleStatus,
    userId: order.userId,
    partnerId: order.partnerId,
    riderId: order.riderId
  });
  res.json(sanitizeOrderForUser(updatedOrder, req.user));
});

app.post('/api/rider/orders/:id/accept', authenticate, requireRole('rider'), requireApproved, async (req, res) => {
  const order = await findOrderById(req.params.id);
  if (!order) return res.status(404).json({ error: 'Order not found' });
  // Only the rider the run is offered to may accept it. Previously an unassigned run could be
  // "accepted" by anyone, which stamped riderAcceptedAt without giving that rider the order.
  if (req.user.role !== 'admin' && order.riderId !== req.user.id) {
    return res.status(order.riderId ? 403 : 409).json({
      error: order.riderId ? 'Order is assigned to another courier partner' : 'This run is no longer offered to you'
    });
  }

  const updated = await updateOrder(order.id, {
    riderAcceptedAt: new Date().toISOString()
  });
  // Rider accepting a run is not a customer-facing stage change, so no userId (no customer push).
  broadcastEvent('order.status_changed', { orderId: order.id, status: order.orderStatus, acceptedBy: req.user.id, riderId: req.user.id, partnerId: order.partnerId });
  res.json({ success: true, message: 'Order offer accepted', order: sanitizeOrderForUser(updated, req.user) });
});

app.post('/api/rider/orders/:id/reject', authenticate, requireRole('rider'), requireApproved, async (req, res) => {
  const order = await findOrderById(req.params.id);
  if (!order) return res.status(404).json({ error: 'Order not found' });

  // 1. Authorization: Only the assigned rider may reject the order offer
  if (!order.riderId || order.riderId !== req.user.id) {
    return res.status(403).json({ error: 'Access denied: You are not assigned to this order offer' });
  }

  // 2. Lifecycle: Only allow rejecting before pickup (lifecycle not yet PICKED_UP/OUT_FOR_DELIVERY/DELIVERED)
  const currentLifecycle = String(order.lifecycleStatus || order.orderStatus || '').toUpperCase();
  const lockedStatuses = ['PICKED_UP', 'OUT_FOR_DELIVERY', 'DELIVERED', 'RETURNED_TO_HUB', 'COMPLETED'];
  if (lockedStatuses.includes(currentLifecycle)) {
    return res.status(400).json({ error: `Cannot reject order once picked up or in transit (current status: ${currentLifecycle})` });
  }

  // Offer the run to the next rider, never to one who already rejected it.
  // Falls back to the admin dispatch queue when nobody else is available.
  const rejectHistory = [
    ...(Array.isArray(order.riderRejectHistory) ? order.riderRejectHistory : []),
    { riderId: req.user.id, reason: req.body.reason || 'Declined or timed out by courier partner', at: new Date().toISOString() }
  ];
  const nextRider = await assignFleetRiderForOrder(null, {
    excludeRiderIds: rejectHistory.map(h => h.riderId),
    city: orderServiceCity(order)
  });
  await updateOrder(order.id, {
    riderId: nextRider.riderId,
    riderName: nextRider.riderName,
    riderFullName: nextRider.riderFullName,
    riderPhone: nextRider.riderPhone,
    riderVehicle: nextRider.riderVehicle,
    deliveryExecutive: nextRider.deliveryExecutive,
    riderLocation: null,
    riderAcceptedAt: null,
    assignedRider: null,
    riderRejectHistory: rejectHistory,
    rejectionReason: req.body.reason || 'Declined or timed out by courier partner'
  });
  if (nextRider.riderId) notifyRiderNewRun({ ...order, riderId: nextRider.riderId });
  broadcastEvent('order.assigned', {
    orderId: order.id,
    riderId: nextRider.riderId,
    offerRiderId: nextRider.riderId,
    unassigned: !nextRider.riderId,
    partnerId: order.partnerId,
    userId: order.userId
  });
  res.json({
    success: true,
    reassigned: Boolean(nextRider.riderId),
    message: nextRider.riderId
      ? 'Order offer rejected and offered to the next available rider'
      : 'Order offer rejected and returned to dispatch queue'
  });
});

app.post('/api/orders/:id/call', authenticate, requireRole('rider', 'partner', 'admin'), async (req, res) => {
  const order = await findOrderById(req.params.id);
  if (!order) return res.status(404).json({ error: 'Order not found' });

  const target = req.body?.target || (req.user.role === 'partner' ? 'rider' : 'customer');

  // 1. Riders must be the assigned rider (403 if order.riderId is null or someone else)
  if (req.user.role === 'rider') {
    if (!order.riderId || order.riderId !== req.user.id) {
      return res.status(403).json({ error: 'Access denied: You are not assigned to this order' });
    }
  }

  // 2. Partners must own the order (order.partnerId === req.user.shopId || req.user.id)
  if (req.user.role === 'partner') {
    const isOwner = (order.partnerId && (order.partnerId === req.user.shopId || order.partnerId === req.user.id)) ||
                    (req.user.shopId && req.user.shopId === order.shopId);
    if (!isOwner && req.user.role !== 'admin') {
      return res.status(403).json({ error: 'Access denied: You do not own this order' });
    }

    // Partners calling the customer should be blocked entirely; they should only call the assigned rider
    if (target === 'customer') {
      return res.status(403).json({ error: 'Access denied: Partners are blocked from calling customers directly. Contact assigned rider only.' });
    }

    if (!order.riderId) {
      return res.status(400).json({ error: 'No delivery rider has been assigned to this order yet' });
    }
  }

  let rawPhone = '';
  let targetType = 'customer';
  if (req.user.role === 'partner' || target === 'rider') {
    targetType = 'rider';
    rawPhone = order.assignedRider?.phone || order.riderPhone || '';
  } else {
    targetType = 'customer';
    rawPhone = order.customerPhone || order.addressDetails?.phone || '';
  }

  const callLogEntry = {
    callerId: req.user.id,
    callerName: req.user.name,
    callerRole: req.user.role,
    target: targetType,
    timestamp: new Date().toISOString()
  };

  const existingLogs = Array.isArray(order.callLogs) ? order.callLogs : [];
  await updateOrder(order.id, {
    callLogs: [...existingLogs, callLogEntry]
  });

  const last4 = rawPhone ? String(rawPhone).slice(-4) : '0000';

  res.json({
    success: true,
    target: targetType,
    maskedPhone: `+91-XXXX-XX-${last4}`,
    last4,
    virtualBridge: `tel:+918047192800,${order.orderNumber || order.id.slice(-4)}`,
    callLoggedAt: callLogEntry.timestamp
  });
});

// --- Web Push subscriptions ---
app.get('/api/push/public-key', (req, res) => {
  const key = getPushPublicKey();
  res.json({ enabled: Boolean(key), publicKey: key });
});

app.post('/api/push/subscribe', authenticate, async (req, res) => {
  if (!getPushPublicKey()) return res.status(503).json({ error: 'Push notifications are not configured on this server.' });
  try {
    await saveSubscription(req.user, req.body?.subscription, req.headers['user-agent'] || '');
    res.status(201).json({ success: true });
  } catch (err) {
    res.status(err.statusCode || 500).json({ error: err.message || 'Failed to save subscription' });
  }
});

// Diagnostic: push a test notification to the caller's own devices and report the push service's answer.
app.post('/api/push/test', authenticate, async (req, res) => {
  const result = await sendTestNotification(req.user.id, req.user.role);
  res.json(result);
});

app.post('/api/push/unsubscribe', authenticate, async (req, res) => {
  const endpoint = req.body?.endpoint;
  if (typeof endpoint !== 'string') return res.status(400).json({ error: 'endpoint is required' });
  await removeSubscription(req.user.id, endpoint);
  res.json({ success: true });
});

app.get('/api/events', authenticate, (req, res) => {
  res.writeHead(200, {
    'Content-Type': 'text/event-stream',
    'Cache-Control': 'no-cache, no-transform',
    'Connection': 'keep-alive'
  });

  res.write(`event: connected\ndata: {"status":"connected","timestamp":"${new Date().toISOString()}"}\n\n`);

  const client = { 
    res, 
    userId: req.user?.id, 
    role: req.user?.role,
    shopId: req.user?.shopId || req.user?.id
  };
  sseClients.add(client);

  const heartbeat = setInterval(() => {
    try {
      res.write(': heartbeat\n\n');
    } catch {
      clearInterval(heartbeat);
      sseClients.delete(client);
    }
  }, 25000);

  req.on('close', () => {
    clearInterval(heartbeat);
    sseClients.delete(client);
  });
});

// Cold-chain compliance scan per analytical-scripts/cooler_health.py
app.post('/api/rider/cooler-check', authenticate, requireRole('rider'), requireApproved, async (req, res) => {
  const { coolerId, orderId } = req.body;
  if (!coolerId) {
    return res.status(400).json({ error: 'Cooler ID is required' });
  }

  const order = orderId ? await findOrderById(orderId) : null;
  if (orderId && !order) {
    return res.status(404).json({ error: 'Order not found' });
  }
  if (order && req.user.role !== 'admin' && order.riderId !== req.user.id) {
    return res.status(403).json({ error: 'Access denied: You are not assigned to this order.' });
  }
  const logs = order?.tempLog || order?.temperatureLog || [];
  
  const outOfRange = logs.filter(r => typeof r.temp === 'number' && (r.temp < 0.0 || r.temp > 4.0));
  const isColdChainMaintained = outOfRange.length === 0;
  const finalTemp = logs.length > 0 && typeof logs[logs.length - 1].temp === 'number'
    ? logs[logs.length - 1].temp 
    : (order?.liveTemp ?? null);

  const stage = isColdChainMaintained ? 'GOOD' : 'CRITICAL';

  res.json({
    coolerId,
    orderId: order?.id || null,
    stage,
    isColdChainMaintained,
    finalTemp,
    outOfRangeCount: outOfRange.length,
    message: isColdChainMaintained
      ? (finalTemp !== null
          ? `Cold chain maintained at ${finalTemp}°C.`
          : 'Cold chain maintained. Temperature not recorded.')
      : `Cold chain breach detected during delivery (${outOfRange.map(o => `${o.temp}°C at ${o.time}`).join(', ')}). Retained for hub audit.`
  });
});

// ==========================================
// 4B. BUTCHER / PARTNER SHOP ENDPOINTS
// ==========================================

app.post('/api/partner/register', authLimiter, async (req, res) => {
  try {
    // TODO (Production): SMS Gateway / WhatsApp OTP phone number verification (e.g. Twilio / Msg91).
    // Verify vendor phone ownership via SMS OTP before submitting partner application.
    const { 
      shopName, ownerName, email, phone, password, address, fssaiNumber, categories, operatingHours, description,
      fssaiDocImage 
    } = req.body || {};
    if (!shopName || !ownerName || !email || !password || typeof email !== 'string' || typeof password !== 'string') {
      return res.status(400).json({ error: 'Valid shop name, owner name, email, and password strings are required' });
    }
    // Which city the shop works in: orders are only offered within the same city.
    const workCity = req.body?.city ? serviceCityFromName(req.body.city) : DEFAULT_SERVICE_CITY;
    if (!workCity) {
      return res.status(400).json({ error: `Choose a city we deliver in: ${SERVICE_CITIES.join(', ')}.` });
    }
    if (password.length < MIN_PASSWORD_LENGTH) {
      return res.status(400).json({ error: `Your password must be at least ${MIN_PASSWORD_LENGTH} characters.` });
    }
    if (fssaiDocImage !== undefined && fssaiDocImage !== null && fssaiDocImage !== '' && !isValidDocumentDataUri(fssaiDocImage)) {
      return res.status(400).json({ error: 'fssaiDocImage must be a base64 image or PDF data URI' });
    }

    const cleanEmail = email.trim().toLowerCase();
    const existing = await findUser({ email: cleanEmail });
    if (existing) {
      return res.status(409).json({ error: 'An account with this email already exists' });
    }
    const emailProblem = await registrationEmailError(cleanEmail, req.body?.emailCode);
    if (emailProblem) return res.status(emailProblem.status).json(emailProblem);

    const cleanFssai = typeof fssaiNumber === 'string' ? fssaiNumber.trim() : '';
    const partnerId = `usr_partner_${uuidv4().slice(0, 6)}`;
    const shopId = `shop_${uuidv4().slice(0, 8)}`;

    let fssaiDocId = '';
    let fssaiDocUrl = '';
    if (fssaiDocImage && typeof fssaiDocImage === 'string') {
      fssaiDocId = `doc_fssai_${uuidv4().slice(0, 8)}`;
      fssaiDocUrl = `/api/admin/users/${partnerId}/documents/${fssaiDocId}`;
      await createUserDocument({
        id: fssaiDocId,
        userId: partnerId,
        docType: 'fssaiDoc',
        data: fssaiDocImage,
        fileSize: Math.round(fssaiDocImage.length * 0.75),
        createdAt: new Date().toISOString()
      });
      scheduleDocumentVerification({
        documentId: fssaiDocId, dataUri: fssaiDocImage, docType: 'fssaiDoc',
        submittedFields: { shopName, ownerName, fssaiNumber: cleanFssai }
      });
    }

    const newPartner = {
      id: partnerId,
      name: String(ownerName).trim(),
      shopName: String(shopName).trim(),
      shopId,
      email: cleanEmail,
      emailVerified: signupEmailVerified(),
      phone: typeof phone === 'string' && phone.trim() ? normalizePhone(phone) : '',
      password: bcrypt.hashSync(String(password), 10),
      role: 'partner',
      approvalStatus: 'pending_approval',
      city: workCity,
      address: typeof address === 'string' ? address : `${workCity} Depot`,
      fssaiNumber: cleanFssai,
      fssaiDocId,
      fssaiDocUrl,
      categories: Array.isArray(categories) ? categories : ['Fresh Chicken', 'Tender Mutton', 'Fish & Seafood'],
      operatingHours: typeof operatingHours === 'string' && operatingHours.trim() ? operatingHours.trim() : '05:30 AM - 09:30 PM',
      description: typeof description === 'string' && description.trim() ? description.trim() : 'Butcher station & seafood hub',
      createdAt: new Date().toISOString()
    };

    await createUser(newPartner);
    const { password: _, ...safePartner } = newPartner;
    res.status(201).json({
      message: 'Partner shop application submitted successfully. Pending Admin verification.',
      partner: safePartner
    });
  } catch (err) {
    res.status(400).json({ error: err.message || 'Partner registration failed' });
  }
});

app.post('/api/partner/login', authLimiter, async (req, res) => {
  try {
    // TODO (Production): Phone + OTP 2-Factor Authentication for Partner Station vendors.
    // Verify phone via OTP SMS before issuing partner authentication session token.
    const { email, password } = req.body || {};
    const input = (typeof email === 'string' ? email : '').toLowerCase().trim();
    if (!input || !password || typeof password !== 'string') {
      return res.status(400).json({ error: 'Partner business email and password required' });
    }

    const cleanDigits = input.replace(/[^0-9]/g, '');
    let user = await findUser({ email: input });
    if (!user && cleanDigits.length >= 10) {
      const partners = await findUsers({ role: 'partner' });
      user = partners.find(u => u.phone && String(u.phone).replace(/[^0-9]/g, '').endsWith(cleanDigits));
    }

    const isPwMatch = Boolean(user && user.password && bcrypt.compareSync(password, user.password));
    if (!user || !isPwMatch) {
      return res.status(401).json({ error: 'Invalid credentials. Please verify your shop partner login.' });
    }

    if (user.role !== 'partner' && user.role !== 'admin') {
      return res.status(403).json({ error: 'Access denied: This login is exclusively for Butcher / Partner Shops.' });
    }

    if (user.approvalStatus === 'pending_approval') {
      return res.status(403).json({
        error: 'Your partner shop application is currently Pending Approval from BrisketBox Operations Admin.',
        approvalStatus: 'pending_approval'
      });
    }

    if (user.approvalStatus === 'rejected') {
      return res.status(403).json({
        error: 'Your partner shop application was not approved by Operations.',
        approvalStatus: 'rejected'
      });
    }

    if (user.approvalStatus === 'suspended') {
      return res.status(403).json({
        error: 'Your shop partner account is currently suspended.',
        approvalStatus: 'suspended'
      });
    }

    const token = createToken(user);
    setAuthCookie(res, token);
    const { password: _, ...userWithoutPw } = user;
    res.json({ user: userWithoutPw, token });
  } catch (err) {
    res.status(400).json({ error: err.message || 'Partner login failed' });
  }
});

app.get('/api/partner/me', authenticate, requireRole('partner'), (req, res) => {
  const { password: _, licenseDocImage: _ld, rcDocImage: _rc, selfieImage: _si, fssaiDocImage: _fs, ...safePartner } = req.user;
  const rawAcct = req.user.bankAccountNumber || '';
  safePartner.bankAccountMasked = rawAcct ? `****${rawAcct.slice(-4)}` : (req.user.upiId ? req.user.upiId : '');
  safePartner.bankName = req.user.bankName || '';
  safePartner.bankAccountNumber = rawAcct ? `****${rawAcct.slice(-4)}` : '';
  safePartner.bankIfsc = req.user.bankIfsc || '';
  safePartner.upiId = req.user.upiId || '';
  safePartner.fssaiNumber = req.user.fssaiNumber || '';
  safePartner.fssaiDocId = req.user.fssaiDocId || '';
  safePartner.fssaiDocUrl = req.user.fssaiDocUrl || '';
  safePartner.approvalStatus = req.user.approvalStatus || 'approved';
  safePartner.acceptingOrders = req.user.acceptingOrders !== false;
  safePartner.ratingCount = req.user.ratingCount || 0;
  safePartner.rating = safePartner.ratingCount > 0 ? req.user.rating : null;
  res.json(safePartner);
});

// Store "Online / Paused" toggle. Paused shops receive no new auto-dispatched orders;
// orders already assigned to them stay with them.
app.patch('/api/partner/store-status', authenticate, requireRole('partner'), requireApproved, async (req, res) => {
  const { acceptingOrders } = req.body || {};
  if (typeof acceptingOrders !== 'boolean') {
    return res.status(400).json({ error: 'acceptingOrders must be true or false' });
  }
  await updateUser(req.user.id, { acceptingOrders });
  res.json({ success: true, acceptingOrders });
});

/** What a shop can withdraw right now: its share of delivered orders minus pending/paid payout requests. */
async function computePartnerBalance(user) {
  const partnerId = user.shopId || user.id;
  const partnerOrders = await findOrders({ $or: [{ partnerId: user.shopId }, { partnerId: user.id }] });
  const deliveredGross = partnerOrders
    .filter(o => o.orderStatus === 'DELIVERED' || o.lifecycleStatus === 'DELIVERED')
    .reduce((sum, o) => sum + (o.totalAmount || o.total || 0), 0);
  const totalNetPayout = Math.round(deliveredGross * PARTNER_PAYOUT_SHARE * 100) / 100;
  const committedPayouts = (await findPayoutRequests({ partnerId }))
    .filter(p => p.status === 'PENDING' || p.status === 'PAID' || p.status === 'PROCESSED')
    .reduce((sum, p) => sum + (Number(p.amount) || 0), 0);
  return { totalNetPayout, committedPayouts, availableBalance: Math.max(0, Math.round((totalNetPayout - committedPayouts) * 100) / 100) };
}

app.get('/api/partner/stats', authenticate, requireRole('partner'), requireApproved, async (req, res) => {
  try {
    const range = (req.query.range || 'week').toLowerCase();
    const partnerOrders = await findOrders({
      $or: [{ partnerId: req.user.shopId }, { partnerId: req.user.id }]
    });

    const now = new Date();
    let currentStart = new Date(now);
    let prevStart = new Date(now);
    let prevEnd = new Date(now);

    if (range === 'today') {
      currentStart.setHours(0, 0, 0, 0);
      prevEnd = new Date(currentStart);
      prevStart.setDate(prevStart.getDate() - 1);
      prevStart.setHours(0, 0, 0, 0);
    } else if (range === 'month') {
      currentStart.setDate(currentStart.getDate() - 30);
      prevEnd = new Date(currentStart);
      prevStart.setDate(prevStart.getDate() - 60);
    } else {
      // 'week' default (7 days)
      currentStart.setDate(currentStart.getDate() - 7);
      prevEnd = new Date(currentStart);
      prevStart.setDate(prevStart.getDate() - 14);
    }

    const validStatuses = ['CONFIRMED', 'PREPARING', 'PACKED', 'READY_FOR_PICKUP', 'OUT_FOR_DELIVERY', 'ARRIVED', 'DELIVERED'];

    const currentOrders = partnerOrders.filter(o => {
      const d = o.createdAt ? new Date(o.createdAt) : null;
      const status = (o.orderStatus || o.lifecycleStatus || '').toUpperCase();
      return d && d >= currentStart && validStatuses.includes(status);
    });

    const prevOrders = partnerOrders.filter(o => {
      const d = o.createdAt ? new Date(o.createdAt) : null;
      const status = (o.orderStatus || o.lifecycleStatus || '').toUpperCase();
      return d && d >= prevStart && d < prevEnd && validStatuses.includes(status);
    });

    const gross = currentOrders.reduce((sum, o) => sum + (o.totalAmount || o.total || 0), 0);
    const netPayout = Math.round(gross * PARTNER_PAYOUT_SHARE * 100) / 100; // shop's share of sales
    const orderCount = currentOrders.length;
    const avgOrderValue = orderCount > 0 ? Math.round(gross / orderCount) : 0;
    const onTimeRate = null; // not measured yet: no prep deadline is recorded per order

    const prevGross = prevOrders.reduce((sum, o) => sum + (o.totalAmount || o.total || 0), 0);
    let percentChange = 0;
    if (prevGross > 0) {
      percentChange = Math.round(((gross - prevGross) / prevGross) * 1000) / 10;
    } else if (gross > 0) {
      percentChange = 100.0;
    }

    // Daily breakdown for the last 7 days
    const dayNames = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
    const dailyBreakdown = [];
    const sevenDaysAgo = new Date(now);
    sevenDaysAgo.setDate(sevenDaysAgo.getDate() - 6);
    sevenDaysAgo.setHours(0, 0, 0, 0);

    let maxDailyGross = 1;
    for (let i = 0; i < 7; i++) {
      const dayDate = new Date(sevenDaysAgo);
      dayDate.setDate(dayDate.getDate() + i);
      const nextDay = new Date(dayDate);
      nextDay.setDate(nextDay.getDate() + 1);

      const dayOrders = partnerOrders.filter(o => {
        const d = o.createdAt ? new Date(o.createdAt) : null;
        return d && d >= dayDate && d < nextDay && validStatuses.includes((o.orderStatus || o.lifecycleStatus || '').toUpperCase());
      });
      const dayGross = dayOrders.reduce((sum, o) => sum + (o.totalAmount || o.total || 0), 0);
      if (dayGross > maxDailyGross) maxDailyGross = dayGross;

      const isToday = i === 6;
      dailyBreakdown.push({
        day: isToday ? 'Today' : dayNames[dayDate.getDay()],
        val: `₹${dayGross.toLocaleString('en-IN')}`,
        raw: dayGross,
        height: '20%',
        active: isToday
      });
    }

    // Scale heights for SVG chart
    dailyBreakdown.forEach(item => {
      const pct = maxDailyGross > 0 ? Math.max(20, Math.round((item.raw / maxDailyGross) * 95)) : 20;
      item.height = `${pct}%`;
    });

    const { availableBalance } = await computePartnerBalance(req.user);
    res.json({
      range,
      gross,
      netPayout,
      availableBalance,
      orderCount,
      avgOrderValue,
      onTimeRate,
      percentChange,
      dailyBreakdown
    });
  } catch (err) {
    res.status(500).json({ error: 'Failed to compute partner statistics', message: err.message });
  }
});

const partnerPayoutLocks = new Map();
function withPartnerPayoutLock(partnerId, fn) {
  const prev = partnerPayoutLocks.get(partnerId) || Promise.resolve();
  const next = prev.then(fn, fn);
  partnerPayoutLocks.set(partnerId, next.catch(() => {}));
  return next;
}

app.post('/api/partner/payout-requests', authenticate, requireRole('partner'), requireApproved, async (req, res) => {
  const { amount, bankName, bankAccountNumber, bankIfsc, upiId } = req.body || {};
  const numAmount = Number(amount);
  if (!Number.isFinite(numAmount) || numAmount <= 0) {
    return res.status(400).json({ error: 'Valid payout amount is required' });
  }

  // Payout account resolution: No fake fallbacks ('HDFC Bank', '****4921', 'HDFC0001234')
  const effectiveBankName = bankName || req.user.bankName || '';
  const effectiveAccountNumber = bankAccountNumber || req.user.bankAccountNumber || '';
  const effectiveIfsc = bankIfsc || req.user.bankIfsc || '';
  const effectiveUpi = upiId || req.user.upiId || '';

  if (!effectiveUpi && (!effectiveAccountNumber || !effectiveIfsc)) {
    return res.status(400).json({ error: 'Add a payout account first' });
  }

  // Mask bank account number - never store or return full account number
  const maskedAcct = effectiveAccountNumber ? (effectiveAccountNumber.startsWith('****') ? effectiveAccountNumber : `****${String(effectiveAccountNumber).slice(-4)}`) : '';

  // Available balance: shop share of delivered orders minus payout requests already pending/paid
  const partnerId = req.user.shopId || req.user.id;
  const result = await withPartnerPayoutLock(partnerId, async () => {
    const { availableBalance } = await computePartnerBalance(req.user);

    if (numAmount > availableBalance) {
      return {
        ok: false,
        status: 400,
        body: {
          error: `Requested payout amount ₹${numAmount} exceeds available balance ₹${availableBalance.toFixed(2)}`,
          availableBalance
        }
      };
    }

    const payoutReq = await createPayoutRequest({
      id: `PAYOUT-${Date.now()}-${crypto.randomInt(100, 1000)}`,
      partnerId,
      partnerName: req.user.shopName || req.user.name,
      amount: numAmount,
      currency: 'INR',
      bankName: effectiveBankName,
      bankAccountNumber: maskedAcct,
      bankIfsc: effectiveIfsc,
      upiId: effectiveUpi,
      status: 'PENDING',
      createdAt: new Date().toISOString()
    });

    return {
      ok: true,
      status: 201,
      body: {
        success: true,
        message: 'Instant payout request submitted and pending processing',
        payoutRequest: payoutReq,
        availableBalance: Math.max(0, Math.round((availableBalance - numAmount) * 100) / 100)
      }
    };
  });

  res.status(result.status).json(result.body);
});

app.get('/api/partner/payout-requests', authenticate, requireRole('partner'), async (req, res) => {
  const requests = await findPayoutRequests({ partnerId: req.user.shopId || req.user.id });
  const sanitized = requests.map(r => ({
    ...r,
    bankAccountNumber: r.bankAccountNumber ? (r.bankAccountNumber.startsWith('****') ? r.bankAccountNumber : `****${String(r.bankAccountNumber).slice(-4)}`) : ''
  }));
  res.json(sanitized);
});

app.get('/api/partner/products', authenticate, requireRole('partner'), requireApproved, async (req, res) => {
  const allProds = await findProducts();
  if (req.user.role === 'admin') {
    return res.json(allProds);
  }
  const ownShopIds = [req.user.shopId, req.user.id].filter(Boolean);
  const partnerProds = allProds.filter(p => p.partnerId && ownShopIds.includes(p.partnerId));
  res.json(partnerProds);
});

app.post('/api/partner/products', authenticate, requireRole('partner'), requireApproved, async (req, res) => {
  const { name, category, description, price, mrp, unit, netWeight, pieces, serves, origin, cutStyle, stock, image } = req.body;
  if (!name || !price || !category) {
    return res.status(400).json({ error: 'Name, price, and category are required' });
  }

  const newProd = {
    id: `prod_${uuidv4().slice(0, 8)}`,
    partnerId: req.user.shopId || 'shop_central_butcher',
    partnerName: req.user.shopName || req.user.name,
    name,
    category,
    description: description || 'Daily fresh dressed cuts chilled for delivery.',
    price: parseInt(price, 10),
    mrp: parseInt(mrp || price, 10),
    unit: unit || '500g',
    netWeight: netWeight || '450g',
    grossWeight: '550g',
    pieces: pieces || '4-6 Pieces',
    serves: serves || 'Serves 2-3',
    eta: 'Today',
    chillingMethod: 'Chilled pack Cold Chain',
    origin: origin || 'Direct Sourcing',
    cutStyle: cutStyle || 'Butcher Fresh Cut',
    stock: parseInt(stock, 10) || 30,
    image: image || placeholderImageFor(category),
    imageUrl: image || placeholderImageFor(category),
    sealed: true,
    inStock: true
  };

  const created = await createProduct(newProd);
  res.status(201).json(created);
});

app.patch('/api/partner/products/:id/stock', authenticate, requireRole('partner'), requireApproved, async (req, res) => {
  const { stock, inStock } = req.body;
  const prod = await findProductById(req.params.id);
  if (!prod) return res.status(404).json({ error: 'Product not found' });
  // A shop may only manage its own listings, never another shop's or unowned central catalog items.
  const ownShopIds = [req.user.shopId, req.user.id].filter(Boolean);
  if (req.user.role !== 'admin' && (!prod.partnerId || !ownShopIds.includes(prod.partnerId))) {
    return res.status(403).json({ error: 'You can only update stock for your own shop\'s products' });
  }

  const updates = {};
  if (typeof stock === 'number' && Number.isInteger(stock) && stock >= 0) updates.stock = stock;
  if (typeof inStock === 'boolean') updates.inStock = inStock;

  const updated = await updateProduct(prod.id, updates);
  res.json(updated);
});

export function getDeliverySlotStartTime(order) {
  if (!order) return null;
  if (order.slotStartTime) {
    const d = new Date(order.slotStartTime);
    if (!isNaN(d.getTime())) return d;
  }
  const slotStr = order.deliverySlotId || order.deliverySlot || '';
  if (typeof slotStr === 'string') {
    // Match YYYY-MM-DD_HH-HH or YYYY-MM-DD_HH
    const match = slotStr.match(/^(\d{4}-\d{2}-\d{2})_(\d{2})(?:-(\d{2}))?/);
    if (match) {
      const datePart = match[1];
      const startHour = match[2];
      const d = new Date(`${datePart}T${startHour}:00:00+05:30`);
      if (!isNaN(d.getTime())) return d;
    }
    const parsed = new Date(slotStr);
    if (!isNaN(parsed.getTime()) && slotStr.includes('-') && slotStr.length >= 10) {
      return parsed;
    }
  }
  return null;
}

export async function autoDeclineStalePendingOrders(targetPartnerId = null) {
  // Only query orders where partnerId matches (never include partnerId: null)
  const query = targetPartnerId
    ? {
        partnerId: targetPartnerId,
        orderStatus: { $in: ['PENDING', 'Pending', 'CONFIRMED', 'Confirmed'] }
      }
    : {
        partnerId: { $ne: null },
        orderStatus: { $in: ['PENDING', 'Pending', 'CONFIRMED', 'Confirmed'] }
      };

  const candidateOrders = await findOrders(query);
  const now = Date.now();
  const threeMinutesMs = 3 * 60 * 1000;
  const thirtyMinutesMs = 30 * 60 * 1000;
  const sixtyMinutesMs = 60 * 60 * 1000;

  for (const order of candidateOrders) {
    // Must strictly have both partnerId and partnerAssignedAt set
    if (!order.partnerId || !order.partnerAssignedAt) {
      continue;
    }

    // Must be unaccepted
    const isUnaccepted = !order.partnerAcceptedAt && !order.prepStartedAt &&
      (order.lifecycleStatus === 'PENDING' || order.lifecycleStatus === 'CONFIRMED' || !order.lifecycleStatus || order.orderStatus === 'CONFIRMED' || order.orderStatus === 'PENDING');

    if (!isUnaccepted) {
      continue;
    }

    // Skip scheduled orders whose delivery slot starts more than 60 minutes from now
    const slotStart = getDeliverySlotStartTime(order);
    if (slotStart && (slotStart.getTime() - now > sixtyMinutesMs)) {
      continue;
    }

    const assignedAtMs = new Date(order.partnerAssignedAt).getTime();
    if (isNaN(assignedAtMs)) {
      continue;
    }

    // Measure 3 minutes from partnerAssignedAt
    if (now - assignedAtMs < threeMinutesMs) {
      continue;
    }

    const paidAtMs = order.paidAt ? new Date(order.paidAt).getTime() : (order.createdAt ? new Date(order.createdAt).getTime() : now);
    // The 30-minute clock starts when the order became actionable for shops, not at payment.
    // For a scheduled order paid long before its slot, that is when its acceptance window opened
    // (60 min before slot start); otherwise a single timeout would cancel instead of reassigning.
    const acceptanceWindowOpenMs = slotStart ? slotStart.getTime() - sixtyMinutesMs : paidAtMs;
    const actionableSinceMs = Math.max(paidAtMs, acceptanceWindowOpenMs);
    const is30MinSincePayment = (now - actionableSinceMs) >= thirtyMinutesMs;

    await passOrderToNextPartner(order, {
      reasonCode: 'timeout_no_response',
      now,
      cancelIfExpired: is30MinSincePayment,
      expiredCancelReason: 'Order auto-cancelled: 30 minutes passed since payment without shop acceptance.'
    });
  }
}

/**
 * The shop currently holding `order` gave it up (timed out or declined). Record that, then offer
 * the order to the next available shop, never one that already gave it up. After 3 different
 * shops (or when `cancelIfExpired`), cancel through cancelOrder so stock, slot and refund are released.
 * With no other shop available, the order falls back to the admin dispatch queue.
 */
async function passOrderToNextPartner(order, { reasonCode, reasonText = null, now = Date.now(), cancelIfExpired = false, expiredCancelReason = '' }) {
  const currentPartnerId = order.partnerId;
  const atIso = new Date(now).toISOString();
  const history = Array.isArray(order.partnerDeclineHistory) ? [...order.partnerDeclineHistory] : [];
  history.push({ partnerId: currentPartnerId, reason: reasonCode, ...(reasonText ? { note: reasonText } : {}), at: atIso });

  const distinctPartners = new Set(history.map(h => h.partnerId)).size;
  const declineFields = {
    partnerDeclineHistory: history,
    declineReason: reasonText || reasonCode,
    partnerDeclinedAt: atIso
  };

  if (distinctPartners >= 3 || cancelIfExpired) {
    // Cancel properly through unified cancelOrder path so stock, delivery slot, and refund are released
    const cancelReason = distinctPartners >= 3
      ? `Order auto-cancelled: Exceeded maximum partner rejection limit (3 partners ${reasonCode === 'timeout_no_response' ? 'timed out' : 'declined or timed out'}).`
      : expiredCancelReason;

    try {
      await cancelOrder({
        orderId: order.id,
        user: { role: 'admin', id: 'system_auto_decline' },
        reason: cancelReason
      });
      await updateOrder(order.id, declineFields);
      broadcastEvent('order.cancelled', {
        orderId: order.id,
        status: 'CANCELLED',
        lifecycleStatus: 'CANCELLED',
        reason: cancelReason,
        partnerId: currentPartnerId,
        userId: order.userId
      });
    } catch (err) {
      console.error(`Failed to cancel order ${order.id} after ${reasonCode}:`, err);
    }
    return { cancelled: true, partnerId: null };
  }

  const nextPartner = await assignPartnerForOrder(null, {
    excludePartnerIds: history.map(h => h.partnerId),
    city: orderServiceCity(order)
  });
  await updateOrder(order.id, {
    partnerId: nextPartner.partnerId,
    partnerName: nextPartner.partnerName,
    partnerAssignedAt: nextPartner.partnerAssignedAt,
    needsReassignment: !nextPartner.partnerId,
    ...declineFields
  });

  broadcastEvent('order.partner_timeout', {
    orderId: order.id,
    status: order.orderStatus,
    lifecycleStatus: order.lifecycleStatus,
    needsReassignment: !nextPartner.partnerId,
    previousPartnerId: currentPartnerId,
    partnerId: currentPartnerId,
    userId: order.userId,
    reason: reasonCode
  });
  if (nextPartner.partnerId) {
    notifyPartnerNewOrder({ ...order, partnerId: nextPartner.partnerId });
    broadcastEvent('order.assigned', {
      orderId: order.id,
      partnerId: nextPartner.partnerId,
      userId: order.userId
    });
  }
  return { cancelled: false, partnerId: nextPartner.partnerId };
}

// NOTE: On Vercel serverless environments, background timers (setInterval) are best-effort
// because serverless instances freeze or terminate between requests. The real enforcement
// guarantees happen on demand: per-request in GET /api/partner/orders and the admin dispatch view.
if (process.env.NODE_ENV !== 'test') {
  setInterval(() => {
    autoDeclineStalePendingOrders().catch(err => console.error('Periodic order auto-decline error:', err));
  }, 30000);
}

app.get('/api/partner/orders', authenticate, requireRole('partner'), requireApproved, async (req, res) => {
  const partnerId = req.user.shopId || req.user.id;
  await autoDeclineStalePendingOrders(partnerId);

  const partnerOrders = await findOrders({
    $or: [{ partnerId: req.user.shopId }, { partnerId: req.user.id }]
  });
  const sanitized = partnerOrders.map(o => sanitizeOrderForUser(o, req.user));
  res.json(sanitized);
});

app.post('/api/partner/orders/:id/handover', authenticate, requireRole('partner'), requireApproved, async (req, res) => {
  const { pickupCode } = req.body;
  const order = await findOrderById(req.params.id);
  if (!order) return res.status(404).json({ error: 'Order not found' });

  if (req.user.role !== 'admin' && order.partnerId && order.partnerId !== req.user.shopId && order.partnerId !== req.user.id) {
    return res.status(403).json({ error: 'Access denied: You are not the assigned partner shop for this order' });
  }

  const validPickupCode = String(order.pickupCode || '').trim();
  if (!validPickupCode) {
    return res.status(400).json({ error: 'Order has no pickup verification code configured. Handover cannot be verified.' });
  }

  const enteredCode = String(pickupCode || '').trim();
  if (!enteredCode) {
    return res.status(400).json({ error: 'Rider pickup verification code is required.' });
  }

  const nowMs = Date.now();
  if (order.pickupLockedUntil && new Date(order.pickupLockedUntil).getTime() > nowMs) {
    const remainingSec = Math.max(1, Math.ceil((new Date(order.pickupLockedUntil).getTime() - nowMs) / 1000));
    return res.status(429).json({
      error: `Pickup verification locked due to failed attempts. Please wait ${remainingSec}s before retrying.`,
      locked: true,
      remainingSec
    });
  }

  if (enteredCode !== validPickupCode) {
    const attempts = (order.pickupAttempts || 0) + 1;
    if (attempts >= 3) {
      await updateOrder(order.id, {
        pickupAttempts: attempts,
        pickupLockedUntil: new Date(nowMs + 300000)
      });
      return res.status(429).json({
        error: '3 incorrect pickup code attempts. Security lockout active for 5 minutes. Courier must verify with dispatcher.',
        locked: true,
        remainingSec: 300
      });
    }
    await updateOrder(order.id, { pickupAttempts: attempts });
    return res.status(400).json({
      error: `Invalid 4-digit pickup code. ${3 - attempts} attempt(s) remaining before security lockout.`,
      remainingAttempts: 3 - attempts
    });
  }

  // Correct pickup code matched!
  const now = new Date();
  const nowIso = now.toISOString();
  const timestamps = { ...(order.lifecycleTimestamps || {}) };
  timestamps.pickedUpAt = timestamps.pickedUpAt || nowIso;

  if (order.coolerId) {
    await updateCooler(order.coolerId, { status: 'in_transit' }).catch(() => {});
  }

  const updated = await updateOrder(order.id, {
    status: 'Out for Delivery',
    orderStatus: 'OUT_FOR_DELIVERY',
    lifecycleStatus: 'OUT_FOR_DELIVERY',
    handoverPinVerified: true,
    handoverTimestamp: nowIso,
    pickupAttempts: 0,
    pickupLockedUntil: null,
    lifecycleTimestamps: timestamps
  });

  broadcastEvent('order.status_changed', {
    orderId: updated.id,
    status: updated.orderStatus,
    lifecycleStatus: updated.lifecycleStatus,
    userId: updated.userId,
    partnerId: updated.partnerId,
    riderId: updated.riderId || null
  });

  res.json({
    success: true,
    message: 'Pickup code verified. Order handed over to courier.',
    order: sanitizeOrderForUser(updated, req.user)
  });
});

app.patch('/api/partner/orders/:id/status', authenticate, requireRole('partner'), requireApproved, validate(partnerOrderStatusSchema), async (req, res) => {
  const { status, lifecycleStatus, prepStage, weighedWeight, sealTag, batchLotId, coolerId, itemPrepList, dressingLossLog, pickupCode } = req.body;
  const order = await findOrderById(req.params.id);
  if (!order) return res.status(404).json({ error: 'Order not found' });

  if (req.user.role !== 'admin' && order.partnerId && order.partnerId !== req.user.shopId && order.partnerId !== req.user.id) {
    return res.status(403).json({ error: 'Access denied: You are not the assigned partner shop for this order' });
  }

  // If partner is marking handover to courier via status update, require and verify pickupCode
  const targetStatus = normalizeLifecycle(lifecycleStatus || status);

  // "Decline order": a shop cannot cancel the customer's order, it hands it back. The order is
  // offered to the next shop (cancelled only after 3 shops pass on it), exactly like a timeout.
  if (targetStatus === ORDER_LIFECYCLE.CANCELLED && req.user.role !== 'admin') {
    const isMine = Boolean(order.partnerId && (order.partnerId === req.user.shopId || order.partnerId === req.user.id));
    const current = normalizeLifecycle(order.lifecycleStatus || order.orderStatus);
    if (!isMine) {
      return res.status(403).json({ error: 'Access denied: You are not the assigned partner shop for this order' });
    }
    if (current !== ORDER_LIFECYCLE.CONFIRMED || order.partnerAcceptedAt) {
      return res.status(400).json({ error: 'Only new orders you have not accepted yet can be declined. Contact operations for this order.' });
    }
    const reasonText = typeof req.body.declineReason === 'string' && req.body.declineReason.trim()
      ? req.body.declineReason.trim()
      : 'Declined by shop';
    const outcome = await passOrderToNextPartner(order, { reasonCode: 'declined_by_shop', reasonText });
    return res.json({
      success: true,
      declined: true,
      reassigned: Boolean(outcome.partnerId),
      cancelled: outcome.cancelled,
      orderId: order.id
    });
  }
  if (targetStatus === 'OUT_FOR_DELIVERY' || lifecycleStatus === 'PICKED_UP' || status === 'Out for Delivery') {
    const validPickupCode = String(order.pickupCode || '').trim();
    if (!validPickupCode) {
      return res.status(400).json({ error: 'Order has no pickup verification code configured. Handover cannot be verified.' });
    }
    const enteredCode = String(pickupCode || '').trim();
    if (!enteredCode) {
      return res.status(400).json({ error: 'Rider pickup verification code is required for handover.' });
    }
    const nowMs = Date.now();
    if (order.pickupLockedUntil && new Date(order.pickupLockedUntil).getTime() > nowMs) {
      const remainingSec = Math.max(1, Math.ceil((new Date(order.pickupLockedUntil).getTime() - nowMs) / 1000));
      return res.status(429).json({
        error: `Pickup verification locked due to failed attempts. Please wait ${remainingSec}s before retrying.`,
        locked: true,
        remainingSec
      });
    }
    if (enteredCode !== validPickupCode) {
      const attempts = (order.pickupAttempts || 0) + 1;
      if (attempts >= 3) {
        await updateOrder(order.id, {
          pickupAttempts: attempts,
          pickupLockedUntil: new Date(nowMs + 300000)
        });
        return res.status(429).json({
          error: '3 incorrect pickup code attempts. Security lockout active for 5 minutes. Courier must verify with dispatcher.',
          locked: true,
          remainingSec: 300
        });
      }
      await updateOrder(order.id, { pickupAttempts: attempts });
      return res.status(400).json({
        error: `Invalid 4-digit pickup code. ${3 - attempts} attempt(s) remaining before security lockout.`,
        remainingAttempts: 3 - attempts
      });
    }
  }

  if (!isValidTransition(order.lifecycleStatus, targetStatus)) {
    return res.status(400).json({
      error: `Invalid lifecycle transition from '${order.lifecycleStatus || order.status}' to '${targetStatus}'.`
    });
  }

  if (!canRoleExecuteTransition('partner', order.lifecycleStatus, targetStatus)) {
    return res.status(403).json({
      error: `Partner shops are not authorized to transition order to '${targetStatus}'.`
    });
  }

  // A pre-order (booked days ahead) is cut fresh on its delivery day, not when it arrives.
  if (order.isPreorder && req.user.role !== 'admin') {
    const slotStart = getDeliverySlotStartTime(order);
    if (slotStart && getISTComponents(slotStart).dateStr > getISTComponents(new Date()).dateStr) {
      return res.status(400).json({
        error: `This is a pre-order for ${order.deliverySlot || getISTComponents(slotStart).dateStr}. Start cutting it on the delivery day so it reaches the customer fresh.`
      });
    }
  }

  const now = new Date();
  const nowIso = now.toISOString();

  let resolvedLifecycle = (lifecycleStatus === 'READY_FOR_PICKUP' || status === 'Cold Box Packed') ? 'PACKED' : (lifecycleStatus || order.lifecycleStatus || 'PREPARING');
  if (targetStatus === 'OUT_FOR_DELIVERY') {
    resolvedLifecycle = 'OUT_FOR_DELIVERY';
  }

  const timestamps = { ...(order.lifecycleTimestamps || {}) };
  if (normalizeLifecycle(resolvedLifecycle) === 'PREPARING') {
    timestamps.preparingAt = timestamps.preparingAt || nowIso;
  }
  if (resolvedLifecycle === 'PACKED' || status === 'Cold Box Packed') {
    timestamps.preparingAt = timestamps.preparingAt || order.partnerAcceptedAt || nowIso;
    timestamps.packedAt = timestamps.packedAt || nowIso;
  }
  if (resolvedLifecycle === 'OUT_FOR_DELIVERY') {
    timestamps.pickedUpAt = timestamps.pickedUpAt || nowIso;
    // The stored schema keeps outForDeliveryAt (pickedUpAt is not persisted by MongoDB).
    timestamps.outForDeliveryAt = timestamps.outForDeliveryAt || nowIso;
  }

  const updates = {
    lifecycleStatus: resolvedLifecycle,
    // Keep orderStatus in step: the customer tracking page and admin dashboard read it first, so
    // without this a customer saw "Confirmed" the whole time the shop was cutting and packing.
    orderStatus: resolvedLifecycle === 'PACKED' ? 'PACKED' : normalizeLifecycle(resolvedLifecycle),
    status: status || (resolvedLifecycle === 'OUT_FOR_DELIVERY' ? 'Out for Delivery' : 'Cold Box Packed'),
    prepStage: prepStage || status,
    partnerId: req.user.shopId || order.partnerId,
    partnerName: req.user.shopName || req.user.name || order.partnerName,
    // The shop app sends "500g"; the order stores grams as a number (a string failed MongoDB's
    // Number cast, so packing an order errored in production).
    weighedWeight: parseGrams(weighedWeight) ?? order.weighedWeight ?? null,
    sealTag: sealTag || order.sealTag || ((resolvedLifecycle === 'PACKED' || status === 'Cold Box Packed') ? `FS-${crypto.randomInt(10000, 100000)}` : null),
    coolerId: coolerId || order.coolerId,
    batchLotId: batchLotId || order.batchLotId,
    butcherName: req.user.name || order.butcherName,
    itemPrepList: itemPrepList || order.itemPrepList,
    dressingLossLog: dressingLossLog || order.dressingLossLog,
    partnerAcceptedAt: order.partnerAcceptedAt || nowIso,
    lifecycleTimestamps: timestamps
  };

  if (targetStatus === 'OUT_FOR_DELIVERY') {
    updates.pickupAttempts = 0;
    updates.pickupLockedUntil = null;
    updates.handoverPinVerified = true;
    updates.handoverTimestamp = nowIso;
  }

  // Bill by actual packed weight: when the box is packed, refund any underweight line (once).
  let weightRefund = null;
  if (resolvedLifecycle === 'PACKED' && !order.weightAdjustment && Array.isArray(itemPrepList)) {
    const { amount, items } = computeWeightAdjustment(order, itemPrepList);
    if (amount > 0) {
      const { codReduced, walletCredited } = splitWeightRefund(order, amount);
      if (walletCredited > 0) {
        await creditWallet({
          userId: order.userId,
          amount: walletCredited,
          idempotencyKey: `weight-adjust-${order.id}`,
          orderId: order.id,
          title: 'Weight adjustment refund',
          description: `Order #${order.orderNumber || order.id} was packed under the ordered weight`
        });
      }
      if (codReduced > 0) {
        const due = Math.round(Number(order.totalAmount ?? order.total) || 0);
        updates.totalAmount = due - codReduced;
        updates.total = due - codReduced;
      }
      weightRefund = { amount, codReduced, walletCredited, items, at: nowIso };
      updates.weightAdjustment = weightRefund;
    }
  }

  // Honest-weight receipt and freshness passport, created once when the box is packed.
  if (resolvedLifecycle === 'PACKED') {
    if (!order.weightReport && Array.isArray(itemPrepList)) {
      updates.weightReport = { ...buildWeightReport(order, itemPrepList, weightRefund || order.weightAdjustment), at: nowIso };
    }
    if (!order.passportToken) updates.passportToken = newPassportToken();
  }

  const updatedOrder = await updateOrder(order.id, updates);
  if (weightRefund) {
    pushToUsers([updatedOrder.userId], {
      title: 'Weight adjusted in your favour',
      body: `Order #${updatedOrder.orderNumber || updatedOrder.id} was packed slightly under weight. ₹${weightRefund.amount} ${weightRefund.walletCredited > 0 ? 'refunded to your BrisketBox wallet' : 'taken off your cash-on-delivery amount'}.`,
      url: '/tracking',
      tag: `weight-${updatedOrder.id}`
    });
  }
  broadcastEvent('order.status_changed', {
    orderId: updatedOrder.id,
    status: updatedOrder.orderStatus,
    lifecycleStatus: updatedOrder.lifecycleStatus,
    userId: updatedOrder.userId,
    partnerId: updatedOrder.partnerId,
    riderId: updatedOrder.riderId || null
  });
  res.json(sanitizeOrderForUser(updatedOrder, req.user));
});

// ==========================================
// 4B-2. FRESHNESS PASSPORT, PACK PHOTO, RECIPES, GROUP ORDERS, FESTIVAL DAYS
// ==========================================

// Public freshness passport (opened from the QR code on the seal label). No personal data.
app.get('/api/passport/:token', async (req, res) => {
  const token = String(req.params.token || '');
  if (!isPassportToken(token)) return res.status(404).json({ error: 'Passport not found' });
  const order = await findOrder({ passportToken: token });
  if (!order) return res.status(404).json({ error: 'Passport not found' });
  const shopRecord = await shopWeightRecord(order.partnerId).catch(() => null);
  res.set('Cache-Control', 'no-store');
  res.json(buildPassport(order, { shopRecord }));
});

// Photo of the packed order, taken at the scale by the shop preparing it.
const PACK_PHOTO_MAX_CHARS = 900_000; // about 650 KB of image; the app sends ~150-250 KB
const PACK_PHOTO_DATA_URI = /^data:(image\/(?:jpeg|png|webp));base64,([A-Za-z0-9+/]+=*)$/;
const PACK_PHOTO_STAGES = ['PREPARING', 'QUALITY_CHECK', 'PACKED', 'READY_FOR_PICKUP'];

app.post('/api/partner/orders/:id/pack-photo', authenticate, requireRole('partner'), requireApproved, async (req, res) => {
  const order = await findOrderById(req.params.id);
  if (!order) return res.status(404).json({ error: 'Order not found' });
  const isMine = Boolean(order.partnerId && (order.partnerId === req.user.shopId || order.partnerId === req.user.id));
  if (req.user.role !== 'admin' && !isMine) {
    return res.status(403).json({ error: 'Access denied: You are not the assigned partner shop for this order' });
  }
  const stage = normalizeLifecycle(order.lifecycleStatus || order.orderStatus);
  if (!PACK_PHOTO_STAGES.includes(stage) && !PACK_PHOTO_STAGES.includes(String(order.lifecycleStatus || '').toUpperCase())) {
    return res.status(400).json({ error: 'A pack photo can be added while the order is being cut or packed, before the rider picks it up.' });
  }
  const image = typeof req.body?.image === 'string' ? req.body.image : '';
  const match = image.match(PACK_PHOTO_DATA_URI);
  if (!match) return res.status(400).json({ error: 'Send the photo as a JPEG, PNG or WebP image.' });
  if (image.length > PACK_PHOTO_MAX_CHARS) return res.status(413).json({ error: 'The photo is too large. Please take it again.' });

  const photo = await createPackPhoto({
    id: `pp_${crypto.randomBytes(12).toString('hex')}`,
    orderId: order.id,
    partnerId: order.partnerId || null,
    mimeType: match[1],
    data: image
  });
  const previousId = order.packPhotoId;
  const updated = await updateOrder(order.id, { packPhotoId: photo.id, packPhotoAt: new Date().toISOString() });
  if (previousId && previousId !== photo.id) await deletePackPhoto(previousId).catch(() => {});

  if (!previousId) {
    pushToUsers([updated.userId], {
      title: 'See your packed order',
      body: `Order #${updated.orderNumber || updated.id} has been packed. Tap to see the photo from the shop.`,
      url: '/tracking',
      // Same tag as the "packed" status alert, so the phone shows one notification, not two.
      tag: `order-${updated.id}`
    });
  }
  broadcastEvent('order.pack_photo', { orderId: updated.id, userId: updated.userId, partnerId: updated.partnerId });
  res.status(201).json({ success: true, packPhotoId: photo.id, packPhotoUrl: `/api/pack-photos/${photo.id}` });
});

app.get('/api/pack-photos/:id', async (req, res) => {
  const id = String(req.params.id || '');
  if (!/^pp_[a-f0-9]{24}$/.test(id)) return res.status(404).json({ error: 'Photo not found' });
  const photo = await findPackPhotoById(id);
  const match = typeof photo?.data === 'string' ? photo.data.match(PACK_PHOTO_DATA_URI) : null;
  if (!match) return res.status(404).json({ error: 'Photo not found' });
  res.set('Content-Type', match[1]);
  // The id is random and a photo never changes (a retake gets a new id).
  res.set('Cache-Control', 'public, max-age=604800, immutable');
  res.send(Buffer.from(match[2], 'base64'));
});

// Recipe to cart: recipes for a cut, and a priced pack plan for N people.
app.get('/api/recipes', (req, res) => {
  const productId = typeof req.query.productId === 'string' ? req.query.productId : null;
  res.json(RECIPES.filter(r => !productId || r.productId === productId).map(publicRecipe));
});

app.get('/api/recipes/:id/plan', async (req, res) => {
  const recipe = findRecipe(req.params.id);
  if (!recipe || recipe.id !== req.params.id) return res.status(404).json({ error: 'Recipe not found' });
  const product = await findProductById(recipe.productId);
  try {
    res.json(planRecipe(recipe, Number(req.query.people), product));
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

// Apartment group orders
app.post('/api/groups', authenticate, async (req, res) => {
  try {
    const group = await createGroup({ user: req.user, building: req.body?.building, pincode: req.body?.pincode, slotId: req.body?.slotId });
    res.status(201).json(await publicGroupView(group));
  } catch (err) {
    if (!err.statusCode) throw err;
    res.status(err.statusCode).json({ error: err.message });
  }
});

app.get('/api/groups/mine', authenticate, async (req, res) => {
  res.json(await listMyGroups(req.user));
});

app.get('/api/groups/:code', async (req, res) => {
  const group = await getGroupByCode(req.params.code);
  if (!group) return res.status(404).json({ error: 'Group not found. Check the code and try again.' });
  res.json(await publicGroupView(group));
});

app.post('/api/groups/:code/close', authenticate, async (req, res) => {
  try {
    const group = await closeGroup(req.params.code, req.user);
    res.json(await publicGroupView(group));
  } catch (err) {
    if (!err.statusCode) throw err;
    res.status(err.statusCode).json({ error: err.message });
  }
});

// Festival / pre-booking days
app.get('/api/special-days', async (req, res) => {
  const days = await listUpcomingSpecialDays().catch(() => []);
  res.json(days.map(d => ({ id: d.id, date: d.date, name: d.name, maxOrdersPerSlot: d.maxOrdersPerSlot ?? null })));
});

app.post('/api/admin/special-days', authenticate, requireAdmin, async (req, res) => {
  try {
    const day = await addSpecialDay(req.body || {}, req.user.id);
    res.status(201).json({ id: day.id, date: day.date, name: day.name, maxOrdersPerSlot: day.maxOrdersPerSlot ?? null });
  } catch (err) {
    if (!err.statusCode) throw err;
    res.status(err.statusCode).json({ error: err.message });
  }
});

app.delete('/api/admin/special-days/:id', authenticate, requireAdmin, async (req, res) => {
  const removed = await removeSpecialDay(String(req.params.id || ''));
  if (!removed) return res.status(404).json({ error: 'Festival day not found' });
  res.json({ success: true });
});

// Database backup: the admin page reads it page by page and saves one file on the admin's device.
app.get(['/api/admin/backup', '/api/admin/backup/:collection'], authenticate, requireAdmin, async (req, res) => {
  if (mongoose.connection.readyState !== 1) return res.status(503).json({ error: 'The database is not connected.' });
  res.set('Cache-Control', 'no-store');
  if (!req.params.collection) {
    console.log(`[Backup] download started by ${req.user.id}`);
    return res.json(await backupCollections());
  }
  const page = await backupPage(String(req.params.collection), Math.max(0, parseInt(req.query.skip, 10) || 0));
  if (page === null) return res.status(404).json({ error: 'Nothing to back up by that name.' });
  res.type('application/json').send(page);
});

// Fresh start: archive all orders and customer accounts so the shop begins from zero.
app.get('/api/admin/fresh-start', authenticate, requireAdmin, async (req, res) => {
  if (mongoose.connection.readyState !== 1) return res.status(503).json({ error: 'The database is not connected.' });
  res.json(await freshStartCounts());
});

app.post('/api/admin/fresh-start', authenticate, requireAdmin, async (req, res) => {
  if (req.body?.confirm !== 'CLEAR') return res.status(400).json({ error: 'Type CLEAR to confirm.' });
  if (mongoose.connection.readyState !== 1) return res.status(503).json({ error: 'The database is not connected.' });
  const result = await runFreshStart();
  console.log(`[Fresh start] by ${req.user.id}: ${result.removed.orders} orders, ${result.removed.customers} customers -> ${result.archive}`);
  res.json(result);
});

// ==========================================
// 4C. ADMIN MULTI-PORTAL MANAGEMENT ENDPOINTS
// ==========================================

app.get('/api/admin/users/:id/documents', authenticate, requireAdmin, async (req, res) => {
  const docs = await findUserDocuments({ userId: req.params.id });
  // List metadata only; the (large) image data is fetched per document on demand.
  res.json(docs.map(({ data, _id, __v, ...meta }) => ({
    ...meta,
    mimeType: typeof data === 'string' && data.startsWith('data:') ? data.slice(5, data.indexOf(';')) : (meta.contentType || 'image/jpeg')
  })));
});

app.get('/api/admin/users/:id/documents/:docId', authenticate, requireAdmin, async (req, res) => {
  const docs = await findUserDocuments({ userId: req.params.id, id: req.params.docId });
  const doc = docs[0];
  if (!doc) return res.status(404).json({ error: 'Document not found' });
  res.json(doc);
});

// Manual AI re-check: covers documents uploaded before AI verification existed, or where the
// first check errored out. Runs synchronously (unlike the fire-and-forget check at upload time)
// so the admin gets the result in the same request instead of having to poll or refresh.
app.post('/api/admin/users/:id/documents/:docId/recheck', authenticate, requireAdmin, async (req, res) => {
  if (!isDocumentVerificationEnabled()) {
    return res.status(409).json({ error: 'Document checking is not configured yet.' });
  }

  const docs = await findUserDocuments({ userId: req.params.id, id: req.params.docId });
  const doc = docs[0];
  if (!doc) return res.status(404).json({ error: 'Document not found' });

  const applicant = await findUserById(req.params.id);
  const submittedFields = {
    licenseDoc: { name: applicant?.name, licenseNumber: applicant?.licenseNumber },
    rcDoc: { vehicleNumber: applicant?.vehicleNumber },
    selfie: { name: applicant?.name },
    fssaiDoc: { shopName: applicant?.shopName, ownerName: applicant?.name, fssaiNumber: applicant?.fssaiNumber }
  }[doc.docType] || {};

  const verdict = await verifyDocumentWithGemini({ dataUri: doc.data, docType: doc.docType, submittedFields });
  const updated = await updateUserDocument(doc.id, { aiVerification: verdict });
  res.json(updated);
});

// --- Payouts (manual settlement): admin pays by UPI/bank outside the app, then records it here ---
const maskAccount = (acct) => (acct ? `****${String(acct).slice(-4)}` : '');

app.get('/api/admin/payout-requests', authenticate, requireAdmin, async (req, res) => {
  const status = typeof req.query.status === 'string' ? req.query.status.toUpperCase() : null;
  const all = await findPayoutRequests(status ? { status } : {});
  // Admin needs the full account details to make the transfer; IFSC/UPI are shown as stored.
  res.json(all.map(({ _id, __v, ...p }) => p));
});

app.patch('/api/admin/payout-requests/:id', authenticate, requireAdmin, async (req, res) => {
  const action = String(req.body?.status || '').toUpperCase();
  const reference = typeof req.body?.paymentReference === 'string' ? req.body.paymentReference.trim().slice(0, 100) : '';
  const note = typeof req.body?.adminNotes === 'string' ? req.body.adminNotes.trim().slice(0, 300) : '';
  if (action !== 'PROCESSED' && action !== 'REJECTED') {
    return res.status(400).json({ error: "status must be 'PROCESSED' (paid) or 'REJECTED'" });
  }
  if (action === 'PROCESSED' && reference.length < 4) {
    return res.status(400).json({ error: 'Enter the UPI / bank transaction reference of the payment you made' });
  }
  if (action === 'REJECTED' && !note) {
    return res.status(400).json({ error: 'Give a reason so the shop knows why the payout was rejected' });
  }

  const updated = await updatePayoutRequestIfStatus(req.params.id, 'PENDING', {
    status: action,
    paymentReference: action === 'PROCESSED' ? reference : '',
    adminNotes: note,
    processedBy: req.user.id,
    processedAt: new Date().toISOString()
  });
  if (!updated) {
    const existing = (await findPayoutRequests({ id: req.params.id }))[0];
    if (!existing) return res.status(404).json({ error: 'Payout request not found' });
    return res.status(409).json({ error: `This payout is already ${existing.status}` });
  }

  const owners = (await findUsers({ role: 'partner' })).filter(u => u.shopId === updated.partnerId || u.id === updated.partnerId);
  pushToUsers(owners.map(u => u.id), action === 'PROCESSED'
    ? { title: 'Payout sent', body: `₹${updated.amount} has been paid to ${maskAccount(updated.bankAccountNumber) || updated.upiId || 'your account'} (ref ${reference}).`, url: '/partner', tag: `payout-${updated.id}` }
    : { title: 'Payout request rejected', body: `Your ₹${updated.amount} payout request was rejected: ${note}`, url: '/partner', tag: `payout-${updated.id}` });

  const { _id, __v, ...clean } = updated;
  res.json({ success: true, payoutRequest: clean });
});

app.get('/api/admin/riders', authenticate, requireAdmin, async (req, res) => {
  const riders = await findUsers({ role: 'rider' });
  const safeRiders = riders.map(({ password: _, ...r }) => r);
  res.json(safeRiders);
});

app.patch('/api/admin/riders/:id/approval', authenticate, requireAdmin, async (req, res) => {
  const { approvalStatus } = req.body;
  if (!['approved', 'rejected', 'suspended', 'pending_approval'].includes(approvalStatus)) {
    return res.status(400).json({ error: 'Invalid approval status' });
  }

  const updated = await updateUser(req.params.id, { approvalStatus });
  if (!updated) return res.status(404).json({ error: 'Rider not found' });
  const { password: _, ...safeRider } = updated;
  res.json(safeRider);
});

// Approve or reject a rider's requested profile change. Approving copies the new details (and any
// new licence / RC photo) onto the account; either way the rider sees the outcome in the app.
app.patch('/api/admin/riders/:id/profile-change', authenticate, requireAdmin, async (req, res) => {
  const { decision, changeId } = req.body || {};
  const note = typeof req.body?.note === 'string' ? req.body.note.trim().slice(0, 300) : '';
  if (!['approve', 'reject'].includes(decision)) return res.status(400).json({ error: "decision must be 'approve' or 'reject'" });
  if (decision === 'reject' && !note) return res.status(400).json({ error: 'Give a reason so the rider knows why the change was rejected.' });

  const rider = await findUser({ id: req.params.id, role: 'rider' });
  if (!rider) return res.status(404).json({ error: 'Rider not found' });
  const pending = rider.pendingProfileChange;
  if (!pending) return res.status(409).json({ error: 'This rider has no change waiting for approval.' });
  if (changeId && pending.id !== changeId) return res.status(409).json({ error: 'The rider changed their request. Refresh and check it again.' });

  const updates = { pendingProfileChange: null };
  if (decision === 'approve') {
    // Check again: the phone number may have been taken since the rider asked.
    if (pending.changes?.phone) {
      const other = await findAccountByPhone(pending.changes.phone, 'rider');
      if (other && other.id !== rider.id) return res.status(409).json({ error: 'Another rider now uses this mobile number. Reject the change and ask the rider to contact support.' });
    }
    Object.assign(updates, pending.changes || {});
    for (const [, [docType, , idField, urlField]] of Object.entries(RIDER_CHANGE_DOCS)) {
      const doc = pending.documents?.[docType];
      if (doc) { updates[idField] = doc.id; updates[urlField] = doc.url; }
    }
  }
  updates.lastProfileChange = {
    id: pending.id,
    status: decision === 'approve' ? 'approved' : 'rejected',
    fields: [...Object.keys(pending.changes || {}), ...Object.keys(pending.documents || {})],
    note,
    decidedAt: new Date().toISOString()
  };

  const updated = await updateUser(rider.id, updates);
  pushToUsers([rider.id], decision === 'approve'
    ? { title: 'Profile change approved', body: 'Your new details are now on your BrisketBox rider account.', url: '/rider', tag: `profile-${pending.id}` }
    : { title: 'Profile change not approved', body: `Your profile change was rejected: ${note}`, url: '/rider', tag: `profile-${pending.id}` });

  const { password: _, ...safeRider } = updated;
  res.json(safeRider);
});

app.get('/api/admin/partners', authenticate, requireAdmin, async (req, res) => {
  const partners = await findUsers({ role: 'partner' });
  const safePartners = partners.map(({ password: _, ...p }) => p);
  res.json(safePartners);
});

app.patch('/api/admin/partners/:id/approval', authenticate, requireAdmin, async (req, res) => {
  const { approvalStatus } = req.body;
  if (!['approved', 'rejected', 'suspended', 'pending_approval'].includes(approvalStatus)) {
    return res.status(400).json({ error: 'Invalid approval status' });
  }

  const updated = await updateUser(req.params.id, { approvalStatus });
  if (!updated) return res.status(404).json({ error: 'Partner shop not found' });
  const { password: _, ...safePartner } = updated;
  res.json(safePartner);
});

// Admin: change the city a shop or rider works in (orders are only offered within one city).
app.patch('/api/admin/users/:id/city', authenticate, requireAdmin, async (req, res) => {
  const city = serviceCityFromName(req.body?.city);
  if (!city) return res.status(400).json({ error: `Choose one of: ${SERVICE_CITIES.join(', ')}.` });
  const target = await findUserById(req.params.id);
  if (!target || !['partner', 'rider'].includes(target.role)) {
    return res.status(404).json({ error: 'Shop or rider not found' });
  }
  const updated = await updateUser(target.id, { city });
  const { password: _, ...safe } = updated;
  res.json(safe);
});

app.patch('/api/admin/orders/:id/assign', authenticate, requireAdmin, async (req, res) => {
  const { riderId, partnerId } = req.body;
  const order = await findOrderById(req.params.id);
  if (!order) return res.status(404).json({ error: 'Order not found' });

  // Same city only: a city's orders go to that city's shops and riders (Mumbai shop -> Mumbai rider).
  const partner = partnerId ? await findUser({ $or: [{ shopId: partnerId }, { id: partnerId }] }) : null;
  const rider = riderId ? await findUserById(riderId) : null;
  const currentShop = !partner && order.partnerId ? await findUser({ $or: [{ shopId: order.partnerId }, { id: order.partnerId }] }) : null;
  const orderCity = orderServiceCity(order) || (partner ? staffCity(partner) : currentShop ? staffCity(currentShop) : null);
  if (orderCity && partner && staffCity(partner) !== orderCity) {
    return res.status(400).json({ error: `${partner.shopName || partner.name} is in ${staffCity(partner)}, but this order is for ${orderCity}. Choose a ${orderCity} shop.` });
  }
  if (orderCity && rider && staffCity(rider) !== orderCity) {
    return res.status(400).json({ error: `${rider.name} rides in ${staffCity(rider)}, but this order is for ${orderCity}. Choose a ${orderCity} rider.` });
  }

  const updates = {};
  if (riderId) {
    if (rider) {
      updates.riderId = rider.id;
      updates.riderName = rider.name.split(' ')[0];
      updates.riderFullName = rider.name;
      updates.riderPhone = rider.phone;
      updates.riderVehicle = rider.vehicleType ? `${rider.vehicleType}${rider.vehicleNumber ? ` (${rider.vehicleNumber})` : ''}` : (rider.vehicleNumber || null);
      updates.deliveryExecutive = `${rider.name}${rider.phone ? ` (${rider.phone})` : ''}`;
      updates.riderAcceptedAt = null;
      // Assigning a rider does not move the order forward: the shop still prepares and hands over,
      // and the rider marks pickup. (Previously this jumped straight to OUT_FOR_DELIVERY.)
      updates.lifecycleTimestamps = {
        ...(order.lifecycleTimestamps || {}),
        assignedAt: new Date().toISOString()
      };
    }
  }

  if (partnerId) {
    if (partner) {
      updates.partnerId = partner.shopId || partner.id;
      updates.partnerName = partner.shopName || partner.name;
      updates.partnerAssignedAt = new Date().toISOString();
      updates.needsReassignment = false;
    }
  } else if (partnerId === null) {
    updates.partnerId = null;
    updates.partnerName = null;
    updates.partnerAssignedAt = null;
    updates.needsReassignment = true;
  }

  const updatedOrder = await updateOrder(order.id, updates);
  if (updates.riderId && updates.riderId !== order.riderId) notifyRiderNewRun(updatedOrder);
  if (updates.partnerId && updates.partnerId !== order.partnerId) notifyPartnerNewOrder(updatedOrder);
  res.json(updatedOrder);
});

// Database-Persistent Handover PIN Verification
const handleOrderHandover = async (req, res) => {
  const { pin, deliveryPin, coolerReturned, podImage, notes, cashCollected, cashAmount } = req.body;
  const order = await findOrderById(req.params.id);
  if (!order) {
    return res.status(404).json({ error: 'Order not found' });
  }

  const isAdmin = req.user && req.user.role === 'admin';
  const isApprovedRider = req.user && req.user.role === 'rider' && req.user.approvalStatus === 'approved';
  const isAssignedRider = isApprovedRider && Boolean(order.riderId && order.riderId === req.user.id);
  if (!isAdmin && !isAssignedRider) {
    return res.status(403).json({ error: 'Access denied: Only the assigned and approved delivery rider or operations admin can complete order handover.' });
  }

  // Handover is allowed ONLY from OUT_FOR_DELIVERY or ARRIVED
  const currentLifecycle = normalizeLifecycle(order.lifecycleStatus || order.orderStatus || order.status);
  if (!['OUT_FOR_DELIVERY', 'ARRIVED'].includes(currentLifecycle)) {
    if (['DELIVERED', 'COMPLETED'].includes(currentLifecycle)) {
      return res.status(400).json({ 
        error: `Order has already been delivered and completed. Current status is '${currentLifecycle}'.` 
      });
    }
    return res.status(400).json({ 
      error: `Order handover is only permitted from 'OUT_FOR_DELIVERY' or 'ARRIVED' status. Current status is '${currentLifecycle}'.` 
    });
  }

  // COD Cash Validation (validate payload BEFORE consuming PIN attempts):
  // - A rider cannot choose a lower, partial, excessive, or negative cash amount.
  // - Delivery of a COD order must record exactly the server-calculated amount due.
  // - Never add cash for a prepaid order!
  const isCod = Boolean(order.paymentMethod?.toLowerCase().includes('cash') || order.paymentMethod?.toLowerCase().includes('cod'));
  const serverAmountDue = Math.round(Number(order.totalAmount || order.total || 0));

  let collectedCashNum = 0;

  if (isCod) {
    const rawCash = cashAmount !== undefined ? cashAmount : (req.body.cashCollected !== undefined ? req.body.cashCollected : serverAmountDue);
    const parsedCash = Number(rawCash);

    if (isNaN(parsedCash) || parsedCash <= 0 || Math.round(parsedCash) !== serverAmountDue) {
      return res.status(400).json({
        error: `Invalid cash amount for Cash on Delivery. Exactly the server-calculated amount due (₹${serverAmountDue}) must be recorded. Received: ${rawCash}`
      });
    }

    collectedCashNum = serverAmountDue;
  } else {
    // Prepaid orders: Never collect cash!
    if (cashAmount !== undefined && Number(cashAmount) > 0) {
      return res.status(400).json({
        error: 'Cash collection is not permitted for prepaid orders.'
      });
    }
    collectedCashNum = 0;
  }

  const enteredPin = String(pin || deliveryPin || '').trim();
  const validPin = String(order.deliveryPin || '').trim();
  const nowDate = new Date();
  const nowMs = nowDate.getTime();
  const isMongo = mongoose.connection && mongoose.connection.readyState === 1;

  if (!validPin) {
    return res.status(400).json({
      error: 'Order has no delivery PIN configured. Handover cannot be verified.'
    });
  }

  if (!enteredPin) {
    return res.status(400).json({
      error: 'Customer delivery verification PIN is required.'
    });
  }
    if (isMongo) {
      // 1. If previous lock has expired, reset pinAttempts and pinLockedUntil atomically
      await Order.updateOne(
        {
          _id: order._id,
          pinLockedUntil: { $ne: null, $lte: nowDate }
        },
        {
          $set: { pinAttempts: 0, pinLockedUntil: null }
        }
      );

      // 2. Reserve an attempt atomically BEFORE comparing the PIN
      // Condition: pinAttempts < 3 and not locked (pinLockedUntil is null or <= nowDate)
      // Only requests that win one of the 3 attempt slots may compare the PIN!
      const reservation = await Order.findOneAndUpdate(
        {
          _id: order._id,
          pinAttempts: { $lt: 3 },
          $or: [
            { pinLockedUntil: null },
            { pinLockedUntil: { $lte: nowDate } }
          ]
        },
        {
          $inc: { pinAttempts: 1 }
        },
        {
          returnDocument: 'after'
        }
      );

      // If no slot was won, order is locked or max attempts already reached!
      if (!reservation) {
        // Ensure lock timestamp is recorded if 3 attempts were consumed
        const currentDoc = await Order.findById(order._id).lean();
        if (currentDoc && (currentDoc.pinAttempts || 0) >= 3 && !currentDoc.pinLockedUntil) {
          const lockUntilDate = new Date(nowMs + 300000);
          await Order.updateOne({ _id: order._id }, { $set: { pinLockedUntil: lockUntilDate } });
        }
        const lockDate = currentDoc?.pinLockedUntil ? new Date(currentDoc.pinLockedUntil) : new Date(nowMs + 300000);
        const remainingSec = Math.max(1, Math.ceil((lockDate.getTime() - nowMs) / 1000));
        return res.status(429).json({
          error: `Handover locked due to 3 failed PIN attempts. Please wait ${remainingSec}s before retrying.`,
          locked: true,
          remainingSec
        });
      }

      // Slot won! Only NOW compare the PIN
      const attemptNum = reservation.pinAttempts; // 1, 2, or 3
      if (enteredPin !== validPin) {
        if (attemptNum >= 3) {
          const lockUntilDate = new Date(nowMs + 300000);
          await Order.updateOne({ _id: order._id }, { $set: { pinLockedUntil: lockUntilDate } });
          return res.status(429).json({
            error: '3 incorrect PIN attempts. Security lockout active for 5 minutes. Customer must verify in person.',
            locked: true,
            remainingSec: 300
          });
        }
        return res.status(400).json({
          error: `Invalid 4-digit PIN. ${3 - attemptNum} attempt(s) remaining before security lockout.`,
          remainingAttempts: 3 - attemptNum
        });
      }

      // Correct PIN matched and won a valid slot! Handover proceeds.
    } else {
      // In-memory fallback
      const currentDoc = await findOrderById(order.id);
      const isLocked = currentDoc.pinLockedUntil && new Date(currentDoc.pinLockedUntil).getTime() > nowMs;
      if (isLocked || (currentDoc.pinAttempts || 0) >= 3) {
        const lockUntilDate = currentDoc.pinLockedUntil ? new Date(currentDoc.pinLockedUntil) : new Date(nowMs + 300000);
        const remainingSec = Math.max(1, Math.ceil((lockUntilDate.getTime() - nowMs) / 1000));
        return res.status(429).json({
          error: `Handover locked due to failed PIN attempts. Please wait ${remainingSec}s before retrying.`,
          locked: true,
          remainingSec
        });
      }

      const attemptNum = (currentDoc.pinAttempts || 0) + 1;
      await updateOrder(order.id, { pinAttempts: attemptNum });

      if (enteredPin !== validPin) {
        if (attemptNum >= 3) {
          await updateOrder(order.id, { pinLockedUntil: new Date(nowMs + 300000) });
          return res.status(429).json({
            error: '3 incorrect PIN attempts. Security lockout active for 5 minutes. Customer must verify in person.',
            locked: true,
            remainingSec: 300
          });
        }
        return res.status(400).json({
          error: `Invalid 4-digit PIN. ${3 - attemptNum} attempt(s) remaining before security lockout.`,
          remainingAttempts: 3 - attemptNum
        });
      }
    }

  const now = new Date();
  const nowIso = now.toISOString();
  const timeStr = `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;

  const timestamps = { ...(order.lifecycleTimestamps || {}) };
  timestamps.deliveredAt = timestamps.deliveredAt || nowIso;

  let handoverTemp = null;
  if (req.body.temp !== undefined || req.body.temperature !== undefined) {
    const parsed = Number(req.body.temp !== undefined ? req.body.temp : req.body.temperature);
    if (!isNaN(parsed) && parsed >= -30 && parsed <= 60) {
      handoverTemp = Number(parsed.toFixed(1));
    }
  }

  const updatedLog = handoverTemp !== null ? [
    ...(order.tempLog || []),
    {
      time: timeStr,
      temp: handoverTemp,
      event: `Delivered & Temperature verified (${handoverTemp}°C).`,
      source: 'STAFF_CHECK',
      recordedBy: req.user?.name || req.user?.email || 'Fleet Executive'
    }
  ] : (order.tempLog || []);

  let updatedOrder = null;

  if (isMongo) {
    const session = await mongoose.startSession();
    try {
      await session.withTransaction(async () => {
        // ATOMIC CLAIM: Only one request can transition orderStatus to DELIVERED
        const claimed = await Order.findOneAndUpdate(
          {
            _id: order._id,
            orderStatus: { $ne: 'DELIVERED' }
          },
          {
            $set: {
              status: 'Delivered',
              orderStatus: 'DELIVERED',
              lifecycleStatus: 'DELIVERED',
              lifecycleTimestamps: timestamps,
              coolerReturned: Boolean(coolerReturned),
              podImage: podImage || order.podImage,
              handoverNotes: notes || order.handoverNotes,
              deliveredAt: nowIso,
              cashCollected: collectedCashNum,
              paymentStatus: isCod ? 'PAID' : order.paymentStatus,
              liveTemp: handoverTemp !== null ? handoverTemp : (order.liveTemp ?? null),
              tempLog: updatedLog,
              pinAttempts: 0,
              pinLockedUntil: null
            }
          },
          { new: true, session }
        );

        if (!claimed) {
          const err = new Error('Order has already been handed over and completed.');
          err.statusCode = 400;
          throw err;
        }

        // ONLY THE WINNER MAY RECORD CASH FOR COD ORDERS, USING $inc:
        if (isCod && collectedCashNum > 0 && req.user && req.user.id) {
          await User.updateOne(
            { id: req.user.id },
            { $inc: { cashInHand: collectedCashNum } },
            { session }
          );
        }

        // Release cooler if returned
        if (coolerReturned && claimed.coolerId) {
          await Cooler.findOneAndUpdate(
            { id: claimed.coolerId },
            { $set: { status: 'available', currentOrderId: null, currentUserId: null } },
            { session }
          );
        }

        updatedOrder = claimed.toObject();
      });
    } catch (err) {
      return res.status(err.statusCode || 400).json({ error: err.message });
    } finally {
      await session.endSession();
    }
  } else {
    // LowDB fallback
    updatedOrder = await updateOrder(order.id, {
      status: 'Delivered',
      orderStatus: 'DELIVERED',
      lifecycleStatus: 'DELIVERED',
      lifecycleTimestamps: timestamps,
      coolerReturned: !!coolerReturned,
      podImage: podImage || order.podImage,
      handoverNotes: notes || order.handoverNotes,
      deliveredAt: nowIso,
      cashCollected: collectedCashNum,
      paymentStatus: collectedCashNum > 0 ? 'PAID' : order.paymentStatus,
      liveTemp: handoverTemp !== null ? handoverTemp : (order.liveTemp ?? null),
      tempLog: updatedLog,
      pinAttempts: 0,
      pinLockedUntil: null
    });

    if (isCod && collectedCashNum > 0 && req.user && req.user.role === 'rider') {
      const rider = await findUserById(req.user.id);
      if (rider) {
        await updateUser(rider.id, { cashInHand: (rider.cashInHand || 0) + collectedCashNum });
      }
    }

    if (coolerReturned && order.coolerId) {
      await updateCooler(order.coolerId, { status: 'available' });
    }
  }

  res.json({
    success: true,
    message: 'Delivery handover completed and verified',
    order: sanitizeOrderForUser(updatedOrder, req.user)
  });
};

// Rider Cash Deposit Request: Rider creates a PENDING request.
// cashInHand changes ONLY after an operations admin confirms it.
app.post('/api/rider/cash-deposit', authenticate, requireRole('rider'), requireApproved, async (req, res) => {
  const { amount, depotId, notes } = req.body;
  const depositAmt = Math.round(Number(amount));
  if (isNaN(depositAmt) || depositAmt <= 0) {
    return res.status(400).json({ error: 'Please specify a valid positive cash deposit amount' });
  }

  const rider = await findUserById(req.user.id);
  const currentCash = Number(rider?.cashInHand || 0);
  if (depositAmt > currentCash) {
    return res.status(400).json({
      error: `Deposit amount (₹${depositAmt}) exceeds current cash in hand (₹${currentCash}).`
    });
  }

  const depositId = `DEP-${Date.now()}-${uuidv4().slice(0, 6)}`;
  const receiptNo = `DEP-RCP-${Math.floor(100000 + Math.random() * 900000)}`;

  const deposit = await CashDeposit.create({
    id: depositId,
    riderId: req.user.id,
    riderName: req.user.name,
    amount: depositAmt,
    status: 'PENDING',
    depotId: depotId || 'DEPOT-BLR-CENTRAL',
    receiptNo,
    notes: notes || 'Rider cash handover at depot counter'
  });

  res.json({
    success: true,
    message: 'Cash deposit request submitted. Awaiting operations admin verification and confirmation.',
    deposit,
    currentCashInHand: currentCash,
    receiptNo
  });
});

// Admin Cash Deposits Queue
app.get('/api/admin/cash-deposits', authenticate, requireAdmin, async (req, res) => {
  const isMongo = Boolean(mongoose.connection && mongoose.connection.readyState === 1);
  if (!isMongo) {
    return res.json([]);
  }
  const { status } = req.query;
  const query = {};
  if (status) query.status = status;
  const deposits = await CashDeposit.find(query).sort({ createdAt: -1 }).lean();
  res.json(deposits);
});

// Admin Confirm Cash Deposit: Atomic update and audit record; prevents double confirmation
app.post('/api/admin/cash-deposits/:id/confirm', authenticate, requireAdmin, async (req, res) => {
  const isMongo = Boolean(mongoose.connection && mongoose.connection.readyState === 1);
  if (!isMongo) {
    return res.status(503).json({ error: 'Database unavailable' });
  }

  const session = await mongoose.startSession();
  try {
    let result = null;
    await session.withTransaction(async () => {
      // Atomic claim: only transition from PENDING to CONFIRMED
      const deposit = await CashDeposit.findOneAndUpdate(
        { id: req.params.id, status: 'PENDING' },
        {
          $set: {
            status: 'CONFIRMED',
            confirmedBy: req.user.id,
            confirmedAt: new Date().toISOString()
          }
        },
        { new: true, session }
      );

      if (!deposit) {
        const err = new Error('Deposit request not found, or has already been confirmed/rejected.');
        err.statusCode = 400;
        throw err;
      }

      // Atomically decrement rider's cashInHand
      await User.updateOne(
        { id: deposit.riderId },
        { $inc: { cashInHand: -deposit.amount } },
        { session }
      );

      result = deposit.toObject();
    });

    const refreshedRider = await User.findOne({ id: result.riderId }).lean();
    res.json({
      success: true,
      message: `Cash deposit of ₹${result.amount} confirmed for rider ${result.riderName}`,
      deposit: result,
      riderRemainingCash: refreshedRider?.cashInHand || 0
    });
  } catch (err) {
    res.status(err.statusCode || 400).json({ error: err.message });
  } finally {
    await session.endSession();
  }
});

// Admin Refund Queue for REFUND_REQUIRED and REFUND_PENDING orders
app.get('/api/admin/refunds/queue', authenticate, requireAdmin, async (req, res) => {
  try {
    const queue = await getRefundQueue(req.query);
    res.json(queue);
  } catch (err) {
    res.status(err.statusCode || 500).json({ error: err.message });
  }
});

// Admin-Only Idempotent Order Refund Action
app.post('/api/admin/orders/:id/refund', authenticate, requireAdmin, async (req, res) => {
  try {
    const idempotencyKey = req.headers['idempotency-key'] || req.body?.idempotencyKey;
    const reason = req.body?.reason || 'Operations admin initiated refund';
    const result = await processOrderRefund({
      orderId: req.params.id,
      adminUser: req.user,
      reason,
      idempotencyKey
    });
    res.json(result);
  } catch (err) {
    res.status(err.statusCode || 400).json({ error: err.message });
  }
});

// Admin Check Refund Status
app.post('/api/admin/orders/:id/refund/status', authenticate, requireAdmin, async (req, res) => {
  try {
    const result = await checkRefundStatus({ orderId: req.params.id });
    res.json(result);
  } catch (err) {
    res.status(err.statusCode || 400).json({ error: err.message });
  }
});
app.get('/api/admin/orders/:id/refund/status', authenticate, requireAdmin, async (req, res) => {
  try {
    const result = await checkRefundStatus({ orderId: req.params.id });
    res.json(result);
  } catch (err) {
    res.status(err.statusCode || 400).json({ error: err.message });
  }
});

app.post('/api/orders/:id/handover', authenticate, handleOrderHandover);
app.put('/api/orders/:id/handover', authenticate, handleOrderHandover);

// Update prep / delivery status
const handleUpdateStatus = async (req, res) => {
  const { 
    status, 
    orderStatus, 
    coolerId, 
    notes, 
    note, 
    weighedWeight,
    batchLotId,
    sealTag,
    butcherName,
    riderLocation,
    deliveryExecutive
  } = req.body;

  const order = await findOrderById(req.params.id);
  if (!order) {
    return res.status(404).json({ error: 'Order not found' });
  }

  const isAdmin = req.user && req.user.role === 'admin';
  const isApprovedRider = req.user && req.user.role === 'rider' && req.user.approvalStatus === 'approved';
  const isAssignedRider = isApprovedRider && Boolean(order.riderId && order.riderId === req.user.id);
  const isApprovedPartner = req.user && req.user.role === 'partner' && req.user.approvalStatus === 'approved';
  const isAssignedPartner = isApprovedPartner && Boolean(order.partnerId && (order.partnerId === req.user.id || (req.user.shopId && order.partnerId === req.user.shopId)));

  if (!isAdmin && !isAssignedRider && !isAssignedPartner) {
    return res.status(403).json({ error: 'Access denied: Only authorized, approved station partners, assigned riders, or operations admins can update order status.' });
  }

  // Normalize target status before checks. No status spelling may bypass PIN delivery.
  // A request with no status at all (e.g. a rider GPS ping) changes no stage. Previously
  // normalizeLifecycle('') turned it into CONFIRMED, which was rejected for orders on the road
  // and, for an admin, rolled a running order back to CONFIRMED.
  const requestedStatus = status || orderStatus;
  const targetStatus = requestedStatus ? normalizeLifecycle(requestedStatus) : null;

  // Delivery CANNOT be marked via status update; it MUST go through PIN verification
  if (targetStatus === 'DELIVERED') {
    return res.status(400).json({ error: 'Orders can only be marked DELIVERED via the /api/orders/:id/handover route with customer delivery PIN verification.' });
  }

  // Cancellation MUST go through unified cancelOrder
  if (targetStatus === 'CANCELLED') {
    try {
      const cancelled = await cancelOrder({ orderId: order.id, user: req.user, reason: notes || note || 'Cancelled via status update' });
      return res.json(sanitizeOrderForUser(cancelled, req.user));
    } catch (err) {
      return res.status(err.statusCode || 400).json({ error: err.message });
    }
  }

  const currentStatus = normalizeLifecycle(order.lifecycleStatus || order.orderStatus || order.status);
  const resolvedOrderStatus = targetStatus || currentStatus;
  const isStageChange = Boolean(targetStatus) && resolvedOrderStatus !== currentStatus;

  // Validate state machine transition & role permissions
  if (isStageChange) {
    if (!isValidTransition(currentStatus, resolvedOrderStatus)) {
      return res.status(400).json({
        error: `Invalid order state transition from '${currentStatus}' to '${resolvedOrderStatus}'.`
      });
    }

    if (!canRoleExecuteTransition(req.user.role, currentStatus, resolvedOrderStatus)) {
      return res.status(403).json({
        error: `Role '${req.user.role}' is not authorized to execute order transition from '${currentStatus}' to '${resolvedOrderStatus}'.`
      });
    }
  }

  const now = new Date();
  const timeStr = `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;

  if (isStageChange && resolvedOrderStatus === 'OUT_FOR_DELIVERY' && order.coolerId) {
    await updateCooler(order.coolerId, { status: 'in_transit' });
  }

  const updates = {
    coolerId: coolerId || order.coolerId,
    weighedWeight: parseGrams(weighedWeight) ?? order.weighedWeight ?? null,
    batchLotId: batchLotId || order.batchLotId,
    sealTag: sealTag || order.sealTag,
    butcherName: butcherName || order.butcherName,
    riderLocation: riderLocation || order.riderLocation,
    deliveryExecutive: deliveryExecutive || order.deliveryExecutive
  };
  if (targetStatus) {
    // orderStatus and lifecycleStatus move together; the tracking page, rider app and state
    // machine checks read different ones, so updating only orderStatus left them disagreeing.
    updates.status = status || resolvedOrderStatus;
    updates.orderStatus = resolvedOrderStatus;
    updates.lifecycleStatus = resolvedOrderStatus;
    updates.prepStage = status;
  }
  if (isStageChange) {
    const stampKey = {
      PREPARING: 'preparingAt',
      READY_FOR_PICKUP: 'packedAt',
      OUT_FOR_DELIVERY: 'pickedUpAt',
      ARRIVED: 'arrivedAt',
      RETURNED_TO_HUB: 'returnedToHubAt'
    }[resolvedOrderStatus];
    if (stampKey) {
      updates.lifecycleTimestamps = { ...(order.lifecycleTimestamps || {}), [stampKey]: order.lifecycleTimestamps?.[stampKey] || now.toISOString() };
    }
  }

  const updatedOrder = await updateOrder(order.id, updates);
  if (isStageChange) {
    broadcastEvent('order.status_changed', {
      orderId: updatedOrder.id,
      orderNumber: updatedOrder.orderNumber,
      status: updatedOrder.orderStatus,
      lifecycleStatus: updatedOrder.lifecycleStatus,
      userId: updatedOrder.userId,
      partnerId: updatedOrder.partnerId,
      riderId: updatedOrder.riderId || null
    });
  }

  res.json(sanitizeOrderForUser(updatedOrder, req.user));
};

app.patch('/api/orders/:id/status', authenticate, handleUpdateStatus);
app.put('/api/orders/:id/status', authenticate, handleUpdateStatus);

// Customer Order Cancellation (Unified Cancellation Service)
// --- Delivery ratings: the customer rates the rider and the shop once, after delivery ---
const isStarRating = (v) => Number.isInteger(v) && v >= 1 && v <= 5;
const addToAverage = (avg, count, value) => {
  const n = Number(count) || 0;
  const current = n > 0 && Number.isFinite(Number(avg)) ? Number(avg) : 0;
  return { rating: Math.round(((current * n + value) / (n + 1)) * 100) / 100, ratingCount: n + 1 };
};

app.post('/api/orders/:id/rate', authenticate, async (req, res) => {
  const order = await findOrderById(req.params.id);
  if (!order) return res.status(404).json({ error: 'Order not found' });
  if (req.user.role !== 'customer' || order.userId !== req.user.id) {
    return res.status(403).json({ error: 'Only the customer who placed this order can rate it' });
  }
  const stage = String(order.lifecycleStatus || order.orderStatus || '').toUpperCase();
  if (stage !== 'DELIVERED' && stage !== 'COMPLETED') {
    return res.status(400).json({ error: 'You can rate an order after it has been delivered' });
  }
  if (order.customerRating) {
    return res.status(409).json({ error: 'This order has already been rated' });
  }

  const { riderRating, shopRating } = req.body || {};
  const comment = typeof req.body?.comment === 'string' ? req.body.comment.trim().slice(0, 500) : '';
  if (riderRating === undefined && shopRating === undefined) {
    return res.status(400).json({ error: 'Rate the rider, the shop, or both (1 to 5 stars)' });
  }
  if ((riderRating !== undefined && !isStarRating(riderRating)) || (shopRating !== undefined && !isStarRating(shopRating))) {
    return res.status(400).json({ error: 'Ratings must be whole numbers from 1 to 5' });
  }

  const customerRating = {
    riderRating: riderRating ?? null,
    shopRating: shopRating ?? null,
    comment,
    at: new Date().toISOString()
  };
  // Record on the order first so a retry can never count the same rating twice.
  const updatedOrder = await updateOrder(order.id, { customerRating });

  if (riderRating !== undefined && order.riderId) {
    const rider = await findUserById(order.riderId);
    if (rider) await updateUser(rider.id, addToAverage(rider.rating, rider.ratingCount, riderRating));
  }
  if (shopRating !== undefined && order.partnerId) {
    const owners = await findUsers({ role: 'partner' });
    for (const p of owners.filter(u => u.shopId === order.partnerId || u.id === order.partnerId)) {
      await updateUser(p.id, addToAverage(p.rating, p.ratingCount, shopRating));
    }
  }

  res.json({ success: true, order: sanitizeOrderForUser(updatedOrder, req.user) });
});

app.post('/api/orders/:id/cancel', authenticate, async (req, res) => {
  try {
    // Customers follow the cancellation policy; admins (and system jobs) do not.
    if (req.user.role === 'customer') {
      const order = await findOrderById(req.params.id);
      if (!order) return res.status(404).json({ error: 'Order not found' });
      if (order.userId !== req.user.id) return res.status(403).json({ error: 'Access denied: You are not authorized to cancel this order.' });
      const policy = customerOrderPolicy(order);
      if (!policy.canCancel) return res.status(400).json({ error: policy.cancelReason, policy });
    }
    const cancelled = await cancelOrder({
      orderId: req.params.id, 
      user: req.user, 
      reason: req.body?.reason || 'Customer requested cancellation' 
    });

    res.json({ success: true, message: 'Order cancelled successfully', order: sanitizeOrderForUser(cancelled, req.user) });
  } catch (err) {
    res.status(err.statusCode || 400).json({ error: err.message });
  }
});

// Reschedule a scheduled order to another slot (customer policy: until 2 h before the slot, max 2 times).
app.post('/api/orders/:id/reschedule', authenticate, async (req, res) => {
  const order = await findOrderById(req.params.id);
  if (!order) return res.status(404).json({ error: 'Order not found' });
  if (req.user.role !== 'customer' || order.userId !== req.user.id) {
    return res.status(403).json({ error: 'Only the customer who placed this order can reschedule it' });
  }
  const policy = customerOrderPolicy(order);
  if (!policy.canReschedule) return res.status(400).json({ error: policy.rescheduleReason, policy });

  const newSlotId = typeof req.body?.deliverySlotId === 'string' ? req.body.deliverySlotId.trim() : '';
  if (!newSlotId) return res.status(400).json({ error: 'Choose a new delivery slot' });
  if (newSlotId === order.deliverySlotId) return res.status(400).json({ error: 'That is already your delivery slot' });

  const ref = order.orderNumber || order.id;
  let reserved;
  try {
    // Order is already confirmed (paid or COD), so book the new slot as confirmed.
    reserved = (await reserveDeliverySlot({ slotId: newSlotId, orderId: ref, orderNumber: ref, userId: req.user.id, isCod: true })).slot;
  } catch (slotErr) {
    return res.status(400).json({ error: slotErr.message });
  }

  const isCod = /cash|\bcod\b/i.test(String(order.paymentMethod || ''));
  if (reserved?.isPreorder && isCod) {
    const open = (await findOrders({ userId: req.user.id, isPreorder: true }))
      .filter(o => o.id !== order.id && /cash|\bcod\b/i.test(String(o.paymentMethod || '')) &&
        !['DELIVERED', 'CANCELLED', 'FAILED', 'EXPIRED', 'RETURNED_TO_HUB', 'REFUNDED'].includes(String(o.orderStatus || '').toUpperCase()));
    if (open.length >= MAX_OPEN_COD_PREORDERS) {
      await releaseDeliverySlot({ slotId: reserved.id, orderId: ref, isConfirmed: true });
      return res.status(400).json({
        error: `You already have ${open.length} cash-on-delivery pre-orders open. Pay online for this one, or wait until one is delivered.`
      });
    }
  }
  if (order.deliverySlotId) {
    await releaseDeliverySlot({ slotId: order.deliverySlotId, orderId: ref, isConfirmed: true }).catch(() => {});
  }

  const updated = await updateOrder(order.id, {
    deliverySlotId: reserved.id,
    deliverySlot: reserved.label,
    slotStartTime: null,
    rescheduleCount: (Number(order.rescheduleCount) || 0) + 1,
    // Moving to a day after tomorrow (or a festival day) makes it a pre-order, and back again
    // (unless the shop has already started it).
    isPreorder: Boolean(reserved.isPreorder) && !order.partnerAcceptedAt,
    specialDayName: reserved.event || null
  });
  broadcastEvent('order.status_changed', { orderId: updated.id, orderNumber: updated.orderNumber, partnerId: updated.partnerId, riderId: updated.riderId });
  res.json({ success: true, order: sanitizeOrderForUser(updated, req.user), policy: customerOrderPolicy(updated) });
});

// Customer Concierge Support & Contact Form Submission (Anti-Spam Rate Limited)
// Ticket numbers read as date + 6 random characters (no 0/O or 1/I, so they can be read out over the phone).
const TICKET_ALPHABET = '23456789ABCDEFGHJKLMNPQRSTUVWXYZ';
const newTicketId = () => {
  const day = new Date(Date.now() + 5.5 * 3600 * 1000).toISOString().slice(2, 10).replace(/-/g, ''); // India date
  return `TKT-${day}-${Array.from({ length: 6 }, () => TICKET_ALPHABET[crypto.randomInt(TICKET_ALPHABET.length)]).join('')}`;
};

const TICKET_PHOTO_MAX_CHARS = 900_000; // about 650 KB; the app sends ~150-300 KB
app.post('/api/contact', contactLimiter, authenticateOptional, async (req, res) => {
  const text = (value, max) => String(value || '').trim().slice(0, max);
  const name = text(req.body.name, 100);
  const phone = text(req.body.phone, 20);
  const message = text(req.body.message, 2000);
  if (!name || !phone || !message) {
    return res.status(400).json({ error: 'Name, phone number, and message are required.' });
  }

  const image = typeof req.body.image === 'string' ? req.body.image : '';
  if (image && !PACK_PHOTO_DATA_URI.test(image)) return res.status(400).json({ error: 'Send the photo as a JPEG, PNG or WebP image.' });
  if (image.length > TICKET_PHOTO_MAX_CHARS) return res.status(413).json({ error: 'The photo is too large. Please choose a smaller one.' });

  const ticket = {
    userId: req.user?.id || null,
    subject: text(req.body.subject, 120),
    preferredContact: ['phone', 'whatsapp', 'email'].includes(req.body.preferredContact) ? req.body.preferredContact : 'phone',
    photoId: image ? `tp_${crypto.randomBytes(12).toString('hex')}` : null,
    name,
    email: text(req.body.email, 200),
    phone,
    category: text(req.body.category, 60) || 'general',
    orderId: text(req.body.orderId, 80) || null,
    message,
    status: 'OPEN',
    createdAt: new Date().toISOString()
  };

  // The number is only handed out once the ticket is stored under it; a clash picks another number.
  let saved = false;
  for (let attempt = 0; attempt < 3 && !saved; attempt++) {
    ticket.id = newTicketId();
    try {
      if ((await findContacts({ id: ticket.id })).length) continue;
      // Photo first, so a ticket is never stored pointing at a photo that was not saved.
      if (ticket.photoId) {
        await createTicketPhoto({ id: ticket.photoId, ticketId: ticket.id, data: image });
      }
      await createContact({ ...ticket });
      saved = true;
    } catch (e) {
      console.error('[Support] Could not save ticket:', e.message);
    }
  }
  if (!saved) {
    return res.status(503).json({ error: 'We could not save your request. Please try again, or call support.' });
  }

  try {
    await sendSupportTicketEmail(ticket);
  } catch (e) {
    console.warn(`[Support] Ticket ${ticket.id} saved but the email to support failed:`, e.message);
  }

  res.json({
    success: true,
    ticketId: ticket.id,
    message: 'Your message has been delivered to BrisketBox Customer Support.'
  });
});

const ticketView = ({ id, name, email, phone, category, subject, orderId, message, status, preferredContact, photoId, createdAt, resolvedAt }) => ({
  id, name, email, phone, category, subject: subject || '', orderId, message, status,
  preferredContact: preferredContact || 'phone', photoUrl: photoId ? `/api/ticket-photos/${photoId}` : null,
  createdAt, resolvedAt: resolvedAt || null
});

// A customer's own tickets, matched on the account that raised them (never on a typed phone or email).
app.get('/api/support/tickets', authenticate, async (req, res) => {
  try {
    const tickets = (await findContacts({ userId: req.user.id }))
      .sort((a, b) => new Date(b.createdAt || 0) - new Date(a.createdAt || 0))
      .slice(0, 50)
      .map(ticketView);
    res.json(tickets);
  } catch (e) {
    console.error('[Support] Could not list a customer\'s tickets:', e.message);
    res.status(503).json({ error: 'Could not load your tickets. Please try again.' });
  }
});

app.get('/api/ticket-photos/:id', async (req, res) => {
  const id = String(req.params.id || '');
  if (!/^tp_[a-f0-9]{24}$/.test(id)) return res.status(404).json({ error: 'Photo not found' });
  const photo = await findTicketPhotoById(id);
  const match = typeof photo?.data === 'string' ? photo.data.match(PACK_PHOTO_DATA_URI) : null;
  if (!match) return res.status(404).json({ error: 'Photo not found' });
  res.set('Content-Type', match[1]);
  res.set('Cache-Control', 'private, max-age=604800');
  res.send(Buffer.from(match[2], 'base64'));
});

// Support tickets for the admin dashboard.
app.get('/api/admin/tickets', authenticate, requireAdmin, async (req, res) => {
  try {
    const time = (t) => new Date(t.createdAt || 0).getTime();
    const tickets = (await findContacts())
      // Open ones first, so the limit can never hide a ticket that still needs a reply.
      .sort((a, b) => (a.status === 'RESOLVED') - (b.status === 'RESOLVED') || time(b) - time(a))
      .slice(0, 500)
      .map(ticketView);
    res.json(tickets);
  } catch (e) {
    console.error('[Support] Could not list tickets:', e.message);
    res.status(503).json({ error: 'Could not load tickets. Please try again.' });
  }
});

app.patch('/api/admin/tickets/:id', authenticate, requireAdmin, async (req, res) => {
  const status = req.body.status;
  if (!['OPEN', 'IN_PROGRESS', 'RESOLVED'].includes(status)) {
    return res.status(400).json({ error: 'Status must be OPEN, IN_PROGRESS or RESOLVED.' });
  }
  try {
    const updated = await updateContact(String(req.params.id), { status, resolvedAt: status === 'RESOLVED' ? new Date().toISOString() : null });
    if (!updated) return res.status(404).json({ error: 'Ticket not found.' });
    res.json({ success: true, id: updated.id, status: updated.status });
  } catch (e) {
    console.error('[Support] Could not update ticket:', e.message);
    res.status(503).json({ error: 'Could not update the ticket. Please try again.' });
  }
});

// Voice search: the app records a short clip and gets the words back.
const voiceLimiter = rateLimit({
  windowMs: 10 * 60 * 1000,
  max: isTest ? 50000 : 30,
  skip: () => isTest,
  standardHeaders: true,
  legacyHeaders: false,
  validate: { xForwardedForHeader: false, default: false },
  message: { error: 'Too many voice searches. Please wait a few minutes, or type instead.' }
});

app.post('/api/voice/transcribe', voiceLimiter, async (req, res) => {
  if (!speechEnabled()) return res.status(503).json({ error: 'Voice search is not switched on yet. Please type instead.' });
  const audio = req.body?.audio;
  if (typeof audio === 'string' && audio.length > MAX_AUDIO_CHARS) return res.status(413).json({ error: 'That recording is too long. Try a shorter one.' });
  const parsed = parseAudio(audio);
  if (!parsed) return res.status(400).json({ error: 'Send a short audio recording.' });
  try {
    res.json({ text: await transcribe(parsed) });
  } catch (e) {
    console.warn('[Voice] Transcription failed:', e.message);
    res.status(502).json({ error: 'Could not understand that just now. Please try again or type.' });
  }
});

// Staff Temperature Check Route
// Records real temperature reading from authorized staff or calibrated sensor probe with audit trail
app.post('/api/orders/:id/temperature', authenticate, async (req, res) => {
  const order = await findOrderById(req.params.id);
  if (!order) {
    return res.status(404).json({ error: 'Order not found' });
  }

  const isAdmin = req.user.role === 'admin';
  const isApprovedPartner = req.user.role === 'partner' && req.user.approvalStatus === 'approved' &&
    Boolean(order.partnerId && (order.partnerId === req.user.shopId || order.partnerId === req.user.id));
  const isAssignedRider = req.user.role === 'rider' && req.user.approvalStatus === 'approved' &&
    Boolean(order.riderId && order.riderId === req.user.id);

  if (!isAdmin && !isApprovedPartner && !isAssignedRider) {
    return res.status(403).json({ error: 'Access denied: Only authorized staff or assigned fleet riders can record temperature checks' });
  }

  const rawTemp = req.body.temp !== undefined ? req.body.temp : req.body.temperature;
  const tempNum = Number(rawTemp);
  if (rawTemp === undefined || rawTemp === null || isNaN(tempNum) || tempNum < -30 || tempNum > 60) {
    return res.status(400).json({ error: 'Invalid temperature reading. Temperature must be a valid number between -30°C and 60°C.' });
  }

  const rawSource = String(req.body.source || 'STAFF_CHECK').toUpperCase();
  const source = ['STAFF_CHECK', 'SENSOR'].includes(rawSource) ? rawSource : 'STAFF_CHECK';
  const recordedBy = req.user.name || req.user.email || req.user.id;

  const now = new Date();
  // India time: the server runs in UTC on Vercel, so local hours were 5h30m behind.
  const timeStr = getISTComponents(now).timeStr;
  const roundedTemp = Number(tempNum.toFixed(1));

  const logEntry = {
    time: timeStr,
    at: now.toISOString(),
    temp: roundedTemp,
    event: req.body.event || req.body.notes || `Staff temperature check recorded by ${recordedBy} (${source === 'SENSOR' ? 'IoT Sensor Probe' : 'Calibrated Staff Thermometer'})`,
    source,
    recordedBy
  };

  const updatedLog = [...(order.tempLog || []), logEntry];

  await updateOrder(order.id, {
    liveTemp: roundedTemp,
    tempLog: updatedLog
  });

  res.json({
    success: true,
    liveTemp: roundedTemp,
    tempLog: updatedLog,
    recordedEntry: logEntry
  });
});

app.post('/api/orders/:id/simulate-temp', (req, res) => {
  res.status(404).json({ error: 'simulate-temp endpoint has been removed. All temperatures must be recorded by authorized staff or real sensors.' });
});

// ==========================================
// 4. REUSABLE COOLER FLEET & RETURNS
// ==========================================

app.get('/api/coolers', authenticate, async (req, res) => {
  if (req.user.role === 'admin') {
    return res.json(await findCoolers());
  }
  const userCoolers = await findCoolers({ currentUserId: req.user.id });
  res.json(userCoolers);
});

app.get('/api/coolers/my-coolers', authenticate, async (req, res) => {
  const coolers = await findCoolers({ currentUserId: req.user.id });
  res.json({ coolers });
});

// 1. Fleet-wide Cooler Health Overview
app.get('/api/admin/coolers/health', authenticate, requireAdmin, async (req, res) => {
  try {
    const [coolers, orders] = await Promise.all([
      findCoolers(),
      findOrders()
    ]);
    const overview = generateFleetHealthOverview({ coolers, orders });
    res.json({
      success: true,
      ...overview
    });
  } catch (err) {
    console.error('[Cooler Health] Fleet overview error:', err);
    res.status(500).json({ error: 'Failed to generate fleet health overview' });
  }
});

// 2. Specific Cooler Health Diagnostic (By QR Code or Box ID)
const handleCoolerHealthDiagnostic = async (req, res) => {
  try {
    const qrOrId = (req.params.qr || req.params.coolerId || '').trim();
    const coolers = await findCoolers();
    let cooler = findCooler(coolers, qrOrId);

    if (!cooler) {
      return res.status(404).json({
        found: false,
        qr: qrOrId,
        error: `No cooler found for ID or QR code '${qrOrId}'.`
      });
    }

    const orders = await findOrders();
    const dbData = { coolers, orders };
    const tempCheck = getTemperatureCheck(cooler, dbData);
    const fleetDetails = getFleetDetails(cooler, dbData);
    const health = calculateHealthScore(cooler, tempCheck, fleetDetails);

    res.json({
      success: true,
      found: true,
      cooler,
      tempCheck,
      fleetDetails,
      health
    });
  } catch (err) {
    console.error('[Cooler Health] Diagnostic error:', err);
    res.status(500).json({ error: 'Failed to run cooler health diagnostic' });
  }
};

app.get('/api/admin/coolers/:qr/health', authenticate, requireAdmin, handleCoolerHealthDiagnostic);
app.get('/api/coolers/:qr/health', authenticate, requireAdmin, handleCoolerHealthDiagnostic);

// 3. Cooler Maintenance / Operational Actions (Sanitize, Flag Breakdown, Decommission)
app.post('/api/admin/coolers/:id/action', authenticate, requireAdmin, validate(coolerActionSchema), async (req, res) => {
  try {
    const coolerId = req.params.id;
    const { action, notes } = req.body;
    const cooler = await findCoolerById(coolerId);

    if (!cooler) {
      return res.status(404).json({ error: `Cooler ${coolerId} not found` });
    }

    const updates = {};
    const timestamp = new Date().toISOString();

    if (action === 'sanitize') {
      updates.status = 'available';
      updates.lastSanitizedDate = timestamp.split('T')[0];
      updates.cyclesUsed = (cooler.cyclesUsed || 0) + 1;
      updates.lastSanitizedNotes = notes || 'UV-C sanitization & wash completed';
    } else if (action === 'flag_damage' || action === 'flag_maintenance') {
      updates.status = 'damaged';
      updates.maintenanceReason = notes || 'Thermal gasket wear or lid seal compromise detected';
      updates.flaggedAt = timestamp;
    } else if (action === 'decommission') {
      updates.status = 'decommissioned';
      updates.decommissionReason = notes || 'Retired after maximum lifecycle wear';
      updates.retiredAt = timestamp;
    } else if (action === 'recommission') {
      updates.status = 'available';
      updates.maintenanceReason = null;
      updates.recommissionedAt = timestamp;
    } else {
      return res.status(400).json({ error: 'Invalid action. Supported: sanitize, flag_damage, decommission, recommission' });
    }

    const updated = await updateCooler(coolerId, updates);
    res.json({
      success: true,
      message: `Action '${action}' applied successfully to ${coolerId}`,
      cooler: updated
    });
  } catch (err) {
    console.error('[Cooler Health] Action error:', err);
    res.status(500).json({ error: 'Failed to apply cooler action' });
  }
});

// ==========================================
// 4B. COLD BOX QR SCANNER, TELEMETRY & DIAGNOSTICS (Ashik Spec)
// ==========================================
app.get('/api/coolers/inspect/:coolerId', authenticate, requireAdmin, async (req, res) => {
  const rawId = (req.params.coolerId || '').trim();
  const cleanId = rawId.replace(/^https?:\/\/[^\/]+\/(coolers\/)?/i, '').replace(/^BRISKETBOX-/i, '').replace(/^TV-/i, '');
  
  const coolers = await findCoolers();
  let cooler = coolers.find(c => 
    c.id.toLowerCase() === cleanId.toLowerCase() || 
    c.id.toLowerCase() === rawId.toLowerCase() ||
    (c.qrCode && c.qrCode.toLowerCase() === rawId.toLowerCase()) ||
    c.id.toLowerCase().includes(cleanId.toLowerCase())
  );

  if (!cooler) {
    return res.status(404).json({ error: `Cooler Box "${rawId}" not found in fleet directory.` });
  }

  const orders = await findOrders();

  const order = (cooler.currentOrderId ? orders.find(o => o.id === cooler.currentOrderId) : null) ||
    orders.find(o => o.coolerId === cooler.id) || null;

  const isDamagedBox = cooler.status === 'damaged' || cooler.status === 'maintenance';
  const liveTemp = order?.liveTemp !== undefined ? order.liveTemp : null;
  const isCompliant = liveTemp !== null ? (liveTemp >= 0.0 && liveTemp <= 4.0) : null;
  const tempLog = order?.tempLog || [];

  const dispatchDate = order ? new Date(order.createdAt || Date.now() - 26 * 3600 * 1000) : new Date(Date.now() - 24 * 3600 * 1000);
  const now = new Date();
  const tatHours = Math.max(1, Math.round((now - dispatchDate) / (1000 * 60 * 60)));
  const tatStatus = tatHours <= 48 ? 'OPTIMAL_UNDER_48H' : (tatHours <= 72 ? 'STANDARD_WINDOW' : 'OVERDUE');

  const dbData = { coolers, orders };
  const tempCheck = getTemperatureCheck({ ...cooler, status: isDamagedBox ? 'damaged' : cooler.status }, dbData);
  const fleetDetails = getFleetDetails({ ...cooler, status: isDamagedBox ? 'damaged' : cooler.status }, dbData);
  const health = calculateHealthScore({ ...cooler, status: isDamagedBox ? 'damaged' : cooler.status }, tempCheck, fleetDetails);

  res.json({
    success: true,
    cooler: {
      ...cooler,
      qrUrl: `https://brisketbox.in/coolers/${cooler.id}`
    },
    order: order ? {
      id: order.id,
      orderNumber: order.orderNumber || order.id,
      customerName: order.customerName,
      customerPhone: order.customerPhone || '',
      customerEmail: order.customerEmail,
      deliveryAddress: order.deliveryAddress,
      totalAmount: order.totalAmount || order.total,
      deliveryDate: order.createdAt,
      itemsSummary: (order.items || []).map(i => `${i.quantity || 1}x ${i.name || i.product?.name || 'Fresh Cut'}`).join(', ')
    } : null,
    telemetry: {
      liveTemp,
      targetRange: 'Chilled',
      isCompliant,
      complianceRate: tempLog.length > 0 
        ? Math.round((tempLog.filter(t => t.temp >= 0 && t.temp <= 4).length / tempLog.length) * 100)
        : null,
      thermalHealthScore: null,
      insulationCondition: isDamagedBox ? 'NEEDS_GASKET_INSPECTION' : 'NORMAL',
      tempLog,
      tatHours: order ? tatHours : null,
      tatStatus: order ? tatStatus : null,
      cyclesUsed: cooler.cyclesUsed || 0,
      maxHoldingHours: cooler.maxHoldingHours || 36,
      singleUsePlasticBoxesSaved: null
    },
    tempCheck,
    fleetDetails,
    health
  });
});

app.post('/api/coolers/inspect/:coolerId/flag-damage', authenticate, requireAdmin, async (req, res) => {
  const rawId = (req.params.coolerId || '').trim();
  const cleanId = rawId.replace(/^https?:\/\/[^\/]+\/(coolers\/)?/i, '').replace(/^BRISKETBOX-/i, '').replace(/^TV-/i, '');
  
  const coolers = await findCoolers();
  let cooler = coolers.find(c => 
    c.id.toLowerCase() === cleanId.toLowerCase() || 
    c.id.toLowerCase() === rawId.toLowerCase() ||
    (c.qrCode && c.qrCode.toLowerCase() === rawId.toLowerCase())
  );

  if (!cooler) {
    return res.status(404).json({ error: 'Cooler box not found' });
  }

  const { reason = 'Temperature breach detected' } = req.body;
  const updated = await updateCooler(cooler.id, {
    status: 'maintenance',
    maintenanceReason: reason,
    lastInspectedDate: new Date().toISOString()
  });

  res.json({
    success: true,
    message: `Box #${cooler.id} quarantined for maintenance: "${reason}".`,
    cooler: updated
  });
});

app.get('/api/admin/cooler-analytics', authenticate, requireAdmin, async (req, res) => {
  const [coolers, orders] = await Promise.all([
    findCoolers(),
    findOrders()
  ]);

  const totalCoolers = coolers.length;
  const withCustomer = coolers.filter(c => c.status === 'with_customer').length;
  // No separate customer return-for-refund flow exists anymore; the box always goes back with
  // the rider at handover, so this status is no longer reachable and will always read 0.
  const returnRequested = coolers.filter(c => c.status === 'return_requested').length;
  const available = coolers.filter(c => c.status === 'available').length;
  const inMaintenance = coolers.filter(c => c.status === 'maintenance' || c.status === 'sanitizing').length;

  const ordersWithLogs = orders.filter(o => o.tempLog && o.tempLog.length > 0);
  const compliantOrders = ordersWithLogs.filter(o => o.tempLog.every(t => t.temp >= 0 && t.temp <= 4));
  const coldChainCompliance = ordersWithLogs.length > 0
    ? Number(((compliantOrders.length / ordersWithLogs.length) * 100).toFixed(1))
    : null;

  res.json({
    success: true,
    metrics: {
      totalFleetSize: totalCoolers,
      availableCount: available,
      withCustomerCount: withCustomer,
      returnRequestedCount: returnRequested,
      maintenanceCount: inMaintenance,
      coldChainComplianceRate: coldChainCompliance !== null ? `${coldChainCompliance}%` : null
    }
  });
});

// ==========================================
// 5. IN-APP VAULT WALLET
// ==========================================
app.get('/api/wallet', authenticate, async (req, res) => {
  const user = await findUserById(req.user.id);
  if (!user) {
    return res.status(404).json({ error: 'User not found' });
  }

  res.json({
    balance: user.walletBalance || 0,
    transactions: user.walletTransactions || [],
    upiId: user.upiId || ''
  });
});

// ==========================================
// 5. OPERATIONS METRICS
// ==========================================

app.get('/api/admin/metrics', authenticate, requireAdmin, async (req, res) => {
  const [orders, coolers, products] = await Promise.all([
    findOrders(),
    findCoolers(),
    findProducts()
  ]);

  const totalRevenue = orders.reduce((sum, o) => sum + (o.subtotal || 0), 0);
  const activeOrders = orders.filter(o => o.status !== 'Delivered' && o.status !== 'Cancelled').length;
  const coolersInCustody = coolers.filter(c => c.status === 'with_customer' || c.status === 'in_transit').length;
  const totalCoolers = coolers.length;

  res.json({
    totalRevenue,
    totalOrders: orders.length,
    activeOrders,
    coolersInCustody,
    totalCoolersFleet: totalCoolers,
    availableCoolers: coolers.filter(c => c.status === 'available').length,
    // Real figures only; null when there is no data yet.
    coldChainCompliance: (() => {
      const logged = orders.filter(o => Array.isArray(o.tempLog) && o.tempLog.length > 0);
      if (logged.length === 0) return null;
      const ok = logged.filter(o => o.tempLog.every(t => t.temp >= 0 && t.temp <= 4)).length;
      return Number(((ok / logged.length) * 100).toFixed(1));
    })(),
    productsCount: products.length
  });
});

// Admin Database Backup Snapshot
app.post('/api/admin/backup', authenticate, requireAdmin, (req, res) => {
  try {
    const backupResult = createBackup();
    res.json({
      success: true,
      message: `Database backup created successfully: ${backupResult.fileName}`,
      ...backupResult
    });
  } catch (err) {
    res.status(500).json({ error: 'Failed to create backup snapshot', details: err.message });
  }
});

// Admin Customer Management
// Admin fallback for a locked-out customer, rider or butcher: sets a one-time temporary password
// that the admin passes on; the user then signs in and can change it via Forgot password.
app.post('/api/admin/users/:id/reset-password', authenticate, requireAdmin, async (req, res) => {
  try {
    const target = await findUserById(req.params.id);
    if (!target) return res.status(404).json({ error: 'User not found' });
    if (target.role === 'admin') return res.status(403).json({ error: 'Admin passwords cannot be reset from here.' });
    const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghjkmnpqrstuvwxyz23456789';
    const temporaryPassword = Array.from({ length: 10 }, () => alphabet[crypto.randomInt(0, alphabet.length)]).join('');
    await updateUser(target.id, { password: bcrypt.hashSync(temporaryPassword, 10), passwordChangedAt: new Date().toISOString() });
    res.json({ success: true, temporaryPassword, name: target.name, role: target.role });
  } catch (err) {
    res.status(500).json({ error: 'Could not reset the password.' });
  }
});

app.get('/api/admin/users', authenticate, requireAdmin, async (req, res) => {
  const [allUsers, allOrders] = await Promise.all([
    findUsers(),
    findOrders()
  ]);

  const users = allUsers.map(u => {
    const { password, ...userWithoutPw } = u;
    const userOrders = allOrders.filter(o => o.userId === u.id || o.customerEmail === u.email);
    const totalSpent = userOrders.reduce((sum, o) => sum + (o.paymentStatus === 'PAID' ? (o.total || o.subtotal || 0) : 0), 0);
    return {
      ...userWithoutPw,
      totalOrders: userOrders.length,
      totalSpent
    };
  });
  res.json(users);
});

// Admin Fleet: Register New Cooler
app.post('/api/coolers', authenticate, requireAdmin, async (req, res) => {
  const { id, qrCode, model, assignedHub } = req.body;
  if (!id) return res.status(400).json({ error: 'Cooler ID is required (e.g. BOX-BLR-109)' });

  const existing = await findCoolerById(id);
  if (existing) return res.status(409).json({ error: 'Cooler ID already exists' });

  const newCooler = {
    id,
    qrCode: qrCode || `BRISKETBOX-${id}`,
    model: model || 'insulated bag 18L - Reusable EPP Cold-Gel Box',
    status: 'available',
    currentOrderId: null,
    currentUserId: null,
    currentUserName: null,
    cyclesUsed: 0,
    lastSanitizedDate: new Date().toISOString().split('T')[0],
    maxHoldingHours: 36,
    assignedHub: assignedHub || 'Bengaluru Central Hub Depot'
  };
  
  const created = await createCooler(newCooler);
  res.status(201).json(created);
});

// Admin Fleet: Update Cooler Status / Sanitation cycle
app.patch('/api/coolers/:id/status', authenticate, requireAdmin, async (req, res) => {
  const { status, assignedHub } = req.body;
  const cooler = await findCoolerById(req.params.id);
  if (!cooler) return res.status(404).json({ error: 'Cooler not found' });
  
  const updates = { status };
  if (status === 'available') {
    updates.lastSanitizedDate = new Date().toISOString().split('T')[0];
    updates.cyclesUsed = (cooler.cyclesUsed || 0) + 1;
  }
  if (assignedHub) updates.assignedHub = assignedHub;
  
  const updated = await updateCooler(req.params.id, updates);
  res.json(updated);
});

// Admin Courier & Fleet Assignment for Order
app.patch('/api/orders/:id/courier', authenticate, requireAdmin, async (req, res) => {
  const { deliveryExecutive, coolerId } = req.body;
  const order = await findOrderById(req.params.id);
  if (!order) return res.status(404).json({ error: 'Order not found' });
  
  const updates = {};
  if (deliveryExecutive) updates.deliveryExecutive = deliveryExecutive;
  if (coolerId) {
    updates.coolerId = coolerId;
    await updateCooler(coolerId, {
      status: 'assigned',
      currentOrderId: order.id,
      currentUserId: order.userId,
      currentUserName: order.customerName
    });
  }
  
  const updated = await updateOrder(req.params.id, updates);
  res.json(updated);
});

// vercel.json sends only addresses the shop does not use to this handler. The body is the normal page,
// so people still see the shop's own "page not found" screen, but search engines now get a real 404
// instead of a "200 OK" for every mistyped or stale address.
app.get(/^\/(?!api(\/|$)).*/, async (req, res) => {
  // A real page with a trailing slash (/catalog/) goes to its clean address. Leading slashes are
  // collapsed so an address like //example.com/ can never become a redirect to another site.
  if (req.path.length > 1 && req.path.endsWith('/')) {
    const clean = '/' + req.path.replace(/^\/+/, '').replace(/\/+$/, '');
    return res.redirect(308, clean + req.url.slice(req.path.length));
  }
  res.status(404).set('Cache-Control', 'public, s-maxage=60');
  try {
    const origin = `${req.protocol}://${req.get('host')}`;
    res.set('Content-Type', 'text/html; charset=utf-8').send(await loadIndexHtml(origin));
  } catch {
    res.type('text/plain').send('Page not found.');
  }
});

// An unknown /api address is a plain JSON 404 (not the framework's default error page).
app.use('/api', (req, res) => {
  res.status(404).json({ error: 'Not found' });
});

// Central Production Error Handler (Zero stack trace or internal path leaks)
app.use((err, req, res, next) => {
  // A handler that already answered and then failed: nothing more can be sent.
  if (res.headersSent) return next(err);
  const isProd = process.env.NODE_ENV === 'production' || !!process.env.VERCEL;
  const statusCode = err.status || err.statusCode || (err.name === 'ZodError' ? 400 : 500);

  if (err.message && err.message.includes('CORS')) {
    return res.status(403).json({ error: 'Access denied by BrisketBox CORS policy' });
  }

  if (err.name === 'ZodError') {
    return res.status(400).json({
      error: 'Request validation failed',
      details: (err.issues || err.errors || []).map(e => ({ field: (e.path || []).join('.'), message: e.message }))
    });
  }

  // Sanitize MongoDB / Mongoose errors
  if (err.name === 'CastError' || err.name === 'ValidationError') {
    return res.status(400).json({ error: 'Invalid data format or database constraint violation' });
  }

  console.error(`[API Error] ${req.method} ${req.url}:`, err.message || err);

  res.status(statusCode).json({
    error: isProd ? 'An unexpected server error occurred. Our team has been notified.' : (err.message || 'Server error'),
    ...(isProd ? {} : { debugMessage: err.message })
  });
});

const isDirectRun = process.argv[1] && fileURLToPath(import.meta.url) === path.resolve(process.argv[1]);

if (!process.env.VERCEL && isDirectRun) {
  app.get('*', (req, res) => {
    const indexHtml = path.join(clientDist, 'index.html');
    res.sendFile(indexHtml);
  });

  const HOST = process.env.HOST || '0.0.0.0';
  app.listen(PORT, HOST, () => {
    console.log(`[BrisketBox API] Running on http://${HOST}:${PORT}`);
  });
}

export default app;
