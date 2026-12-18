import jwt from 'jsonwebtoken';
import mongoose from 'mongoose';
import { User } from '../models/User.js';
import { db } from '../db.js';

export function validateProductionEnv() {
  if (process.env.NODE_ENV === 'production') {
    const requiredVars = [
      'JWT_SECRET',
      'MONGODB_URI',
      'RAZORPAY_KEY_ID',
      'RAZORPAY_KEY_SECRET',
      'RAZORPAY_WEBHOOK_SECRET'
    ];

    const missing = requiredVars.filter(v => !process.env[v] || process.env[v].trim() === '');
    if (missing.length > 0) {
      console.error(`[FATAL CONFIGURATION ERROR] Missing required production environment variables: ${missing.join(', ')}`);
      console.error('[FATAL CONFIGURATION ERROR] Server cannot start in production mode without explicit secrets.');
      throw new Error(`Production startup failed: missing required environment variables: ${missing.join(', ')}`);
    }
  }
}

export function getJwtSecret() {
  if (process.env.NODE_ENV === 'production') {
    if (!process.env.JWT_SECRET || process.env.JWT_SECRET.trim() === '') {
      throw new Error('JWT_SECRET must be configured in production environment.');
    }
    return process.env.JWT_SECRET;
  }
  return process.env.JWT_SECRET || 'brisketbox-dev-local-secret-key-2026';
}

export function parseCookies(cookieHeader) {
  if (!cookieHeader) return {};
  return cookieHeader.split(';').reduce((acc, cookie) => {
    const [name, ...val] = cookie.trim().split('=');
    if (!name) return acc;
    const rawVal = val.join('=');
    try {
      acc[name] = decodeURIComponent(rawVal);
    } catch {
      acc[name] = rawVal;
    }
    return acc;
  }, {});
}

export function getAuthTokenFromReq(req) {
  const authHeader = req.headers?.authorization;
  if (authHeader && authHeader.startsWith('Bearer ')) {
    return authHeader.split(' ')[1].trim();
  }
  const cookies = parseCookies(req.headers?.cookie);
  if (cookies.token) {
    return cookies.token.trim();
  }
  return null;
}

export function setAuthCookie(res, token) {
  const isProd = process.env.NODE_ENV === 'production';
  const { iat, exp } = jwt.decode(token);
  const cookieOptions = [
    `token=${token}`,
    'HttpOnly',
    'Path=/',
    `Max-Age=${exp - iat}`, // the cookie lasts as long as the token
    'SameSite=Lax'
  ];
  if (isProd) {
    cookieOptions.push('Secure');
  }
  res.setHeader('Set-Cookie', cookieOptions.join('; '));
}

export function clearAuthCookie(res) {
  const isProd = process.env.NODE_ENV === 'production';
  const cookieOptions = [
    'token=',
    'HttpOnly',
    'Path=/',
    'Max-Age=0',
    'SameSite=Lax'
  ];
  if (isProd) {
    cookieOptions.push('Secure');
  }
  res.setHeader('Set-Cookie', cookieOptions.join('; '));
}

export function createToken(user, options = {}) {
  const payload = {
    id: user.id,
    email: user.email,
    role: user.role,
    name: user.name,
    shopId: user.shopId,
    tokenVersion: user.tokenVersion || 0
  };

  return jwt.sign(payload, getJwtSecret(), {
    // Short-lived for production hardening. Riders get a full shift, so they are not signed out mid-delivery.
    expiresIn: options.expiresIn || (user.role === 'rider' ? '12h' : '2h')
  });
}

export function verifyToken(token) {
  return jwt.verify(token, getJwtSecret());
}

function getTokenRejectionReason(user, decoded) {
  if (!user) return { status: 401, error: 'User account not found' };
  if (user.approvalStatus === 'suspended' || user.approvalStatus === 'rejected') {
    return { status: 403, error: `Your account is ${user.approvalStatus}. Please contact operations.` };
  }
  if ((user.role === 'partner' || user.role === 'rider') && user.approvalStatus && user.approvalStatus !== 'approved') {
    return {
      status: 403,
      error: 'Your account is pending administrator approval. Please wait for operations verification.',
      approvalStatus: user.approvalStatus
    };
  }
  if (user.passwordChangedAt && decoded?.iat) {
    const changedAtSec = Math.floor(new Date(user.passwordChangedAt).getTime() / 1000);
    if (Number.isFinite(changedAtSec) && decoded.iat < changedAtSec) {
      return { status: 401, error: 'Session invalidated after password change. Please sign in again.' };
    }
  }
  if (typeof user.tokenVersion === 'number' && (decoded?.tokenVersion ?? 0) !== user.tokenVersion) {
    return { status: 401, error: 'Session expired or revoked. Please sign in again.' };
  }
  return null;
}

export const authenticate = async (req, res, next) => {
  const token = getAuthTokenFromReq(req);
  if (!token) {
    return res.status(401).json({ error: 'Authentication required. No token provided.' });
  }

  try {
    const decoded = verifyToken(token);
    let user = null;
    if (mongoose.connection && mongoose.connection.readyState === 1) {
      user = await User.findOne({ id: decoded.id }).lean();
    } else if (process.env.NODE_ENV !== 'production') {
      user = db.findById('users', decoded.id);
    }
    const rejection = getTokenRejectionReason(user, decoded);
    if (rejection) {
      return res.status(rejection.status).json({
        error: rejection.error,
        ...(rejection.approvalStatus ? { approvalStatus: rejection.approvalStatus } : {})
      });
    }
    req.user = user;
    next();
  } catch (err) {
    return res.status(401).json({ error: 'Session expired or invalid. Please sign in again.' });
  }
};

export const authenticateOptional = async (req, res, next) => {
  const token = getAuthTokenFromReq(req);
  if (!token) {
    req.user = null;
    return next();
  }

  try {
    const decoded = verifyToken(token);
    let user = null;
    if (mongoose.connection && mongoose.connection.readyState === 1) {
      user = await User.findOne({ id: decoded.id }).lean();
    } else if (process.env.NODE_ENV !== 'production') {
      user = db.findById('users', decoded.id);
    }
    const rejection = getTokenRejectionReason(user, decoded);
    req.user = rejection ? null : user;
  } catch (err) {
    req.user = null;
  }
  next();
};

export const requireAdmin = (req, res, next) => {
  if (req.user?.role !== 'admin') {
    return res.status(403).json({ error: 'Operations admin permissions required' });
  }
  next();
};

export const requireRole = (...roles) => (req, res, next) => {
  if (!req.user || (!roles.includes(req.user.role) && req.user.role !== 'admin')) {
    return res.status(403).json({ error: `Access forbidden: Requires ${roles.join(' or ')} permission` });
  }
  next();
};

export const requireApproved = (req, res, next) => {
  if (['rider', 'partner'].includes(req.user?.role) && req.user.approvalStatus !== 'approved' && req.user.role !== 'admin') {
    return res.status(403).json({ 
      error: 'Your account is pending administrator approval. Please wait for operations verification.',
      approvalStatus: req.user.approvalStatus || 'pending_approval'
    });
  }
  next();
};
