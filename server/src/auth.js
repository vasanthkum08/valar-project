import crypto from 'node:crypto';
import bcrypt from 'bcryptjs';
import { loadDb } from './store.js';

const TOKEN_SECRET = process.env.JWT_SECRET || 'apex-hrms-dev-secret-2026';

export function hashPassword(password, rounds = 10) {
  return bcrypt.hashSync(String(password), rounds);
}

export function verifyPassword(password, hash) {
  if (!hash) return false;
  return bcrypt.compareSync(String(password), String(hash));
}

export function sanitizeUser(user, viewer = null) {
  if (!user) return null;
  const {
    passwordHash,
    pinHash,
    failedAttempts,
    lockedUntil,
    ...safe
  } = user;

  // Privacy protection: hide salary, dob, emergencyContact from other employees and other shops' Admins
  if (viewer) {
    const isSelf = viewer.id === user.id;
    const isMd = viewer.role === 'md';
    const isOwnShopAdmin =
      viewer.role === 'admin' &&
      user.role === 'worker' &&
      viewer.assignedShop === user.assignedShop;

    if (!isSelf && !isMd && !isOwnShopAdmin) {
      delete safe.salary;
      delete safe.dob;
      delete safe.emergencyContact;
    }
  }
  return safe;
}

export function signToken(payload) {
  const header = Buffer.from(JSON.stringify({ alg: 'HS256', typ: 'JWT' })).toString('base64url');
  const iatMs = Date.now();
  const iat = Math.floor(iatMs / 1000);
  const exp = iat + 60 * 60 * 24 * 7;
  const body = Buffer.from(
    JSON.stringify({
      ...payload,
      iat,
      iatMs,
      exp,
    })
  ).toString('base64url');
  const signature = crypto
    .createHmac('sha256', TOKEN_SECRET)
    .update(`${header}.${body}`)
    .digest('base64url');
  return `${header}.${body}.${signature}`;
}

export function verifyToken(token) {
  try {
    const parts = String(token).split('.');
    if (parts.length !== 3) return null;
    const [header, body, signature] = parts;
    const expected = crypto
      .createHmac('sha256', TOKEN_SECRET)
      .update(`${header}.${body}`)
      .digest('base64url');
    const sigBuf = Buffer.from(signature);
    const expBuf = Buffer.from(expected);
    if (sigBuf.length !== expBuf.length || !crypto.timingSafeEqual(sigBuf, expBuf)) {
      return null;
    }
    const parsed = JSON.parse(Buffer.from(body, 'base64url').toString('utf-8'));
    const nowSec = Math.floor(Date.now() / 1000);
    if (parsed.exp && nowSec > parsed.exp) return null;
    return parsed;
  } catch {
    return null;
  }
}

export async function requireAuth(req, res, next) {
  try {
    const authHeader = req.headers.authorization || '';
    const token = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';
    if (!token) {
      return res.status(401).json({ error: 'Authentication required' });
    }
    const decoded = verifyToken(token);
    if (!decoded) {
      return res.status(401).json({ error: 'Invalid or expired session token' });
    }

    const db = await loadDb();
    const user = db.users.find((u) => u.id === decoded.userId);
    if (!user || user.status !== 'Active') {
      return res.status(401).json({ error: 'Account not found or deactivated' });
    }

    // passwordChangedAt revocation check (millisecond precision)
    if (user.passwordChangedAt) {
      const changedMs = new Date(user.passwordChangedAt).getTime();
      const tokenIssuedMs = decoded.iatMs ?? (decoded.iat ? decoded.iat * 1000 : 0);
      if (tokenIssuedMs < changedMs) {
        return res
          .status(401)
          .json({ error: 'Session revoked after password change. Please log in again.' });
      }
    }

    req.user = user;
    req.db = db;
    next();
  } catch (err) {
    next(err);
  }
}

export function requirePasswordChanged(_req, _res, next) {
  next();
}

export function authorize(...roles) {
  return (req, res, next) => {
    if (!req.user || !roles.includes(req.user.role)) {
      return res.status(403).json({
        error: `403 Forbidden: Access restricted to [${roles.join(', ')}]`,
      });
    }
    next();
  };
}

/**
 * Enforces strict working-shop isolation for 'admin' and 'worker' roles.
 * Owner ('md') has organization-wide access across all 10 shops.
 */
export function ensureShopScope(req, res, next) {
  if (!req.user) {
    return res.status(401).json({ error: 'Authentication required' });
  }
  if (req.user.role === 'md') {
    return next();
  }

  const authShop = req.user.assignedShop;
  if (!authShop) {
    return res.status(403).json({
      error: '403 Forbidden: No working shop assigned to this account',
    });
  }

  const requestedShopKeys = [
    req.params?.shopCode,
    req.params?.shopId,
    req.query?.shop,
    req.query?.shopCode,
    req.query?.assignedShop,
    req.body?.shop,
    req.body?.shopCode,
    req.body?.assignedShop,
  ].filter((v) => v !== undefined && v !== null && String(v).trim() !== '');

  for (const val of requestedShopKeys) {
    const normalized = String(val).trim().toUpperCase();
    const shopObj = req.db.shops.find(
      (s) =>
        s.shopCode.toUpperCase() === normalized ||
        s.shopId.toUpperCase() === normalized ||
        s.id.toUpperCase() === normalized
    );
    const targetCode = shopObj ? shopObj.shopCode : normalized;
    if (targetCode !== authShop) {
      return res.status(403).json({
        error: `403 Forbidden: Cross-shop access blocked! Your session is strictly scoped to ${authShop}, cannot access ${val}.`,
      });
    }
  }

  next();
}
