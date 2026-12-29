import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import { rateLimit } from 'express-rate-limit';
import multer from 'multer';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  authorize,
  ensureShopScope,
  hashPassword,
  requireAuth,
  requirePasswordChanged,
  sanitizeUser,
  signToken,
  verifyPassword,
} from './auth.js';
import {
  appendActivityLog,
  buildMonthlyPayroll,
  buildOrgHierarchyTree,
  buildOrganizationMonthlyReport,
  buildShopMonthlyReport,
  computeAttendanceTiming,
  computeHours,
  computeRecordHours,
  computeShopAggregates,
  findShopByKey,
  formatIstTime12,
  formatIstTime24,
  getActiveAdminForShop,
  getEmployeeShiftMeta,
  getLocalDateString,
  istDateTimeToIso,
  nextCode,
  parseTimeToSeconds,
  syncShopWorkersReportingAdmin,
  verifyGeofence,
} from './helpers.js';

function enrichAttendanceRecord(db, record, now = new Date()) {
  if (!record) return null;
  const emp = db.users.find((u) => u.id === record.employee);
  const editor = db.users.find((u) => u.id === record.markedBy);
  const isMispunch =
    ['Present', 'Late', 'Half Day'].includes(record.status) &&
    (!record.checkIn || !record.checkOut);
  const timing = computeAttendanceTiming(db, record, now);
  return {
    ...record,
    employeeId: emp?.employeeId || '',
    employeeName: emp?.fullName || 'Unknown',
    jobTitle: emp?.jobTitle || '',
    markedByName: editor?.fullName || 'System',
    isMispunch,
    ...timing,
  };
}
import {
  buildOrganizationWorkbookBuffer,
  buildShopWorkbookBuffer,
} from './excelExport.js';
import { registerHrRoutes } from './hrRoutes.js';
import {
  dispatchNotificationEvents,
  recordAttendanceNotification,
  registerNotificationRoutes,
} from './notifications.js';
import { getUploadsDir, isPostgresConfigured, loadDb, saveDb } from './store.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
export const app = express();
app.set('trust proxy', 1);
const PORT = Number(process.env.PORT) || 5000;

const ALLOWED_ORIGINS = (
  process.env.CORS_ORIGINS || 'http://localhost:5173,http://127.0.0.1:5173,http://localhost:5000'
)
  .split(',')
  .map((o) => o.trim())
  .filter(Boolean);

app.use(
  helmet({
    contentSecurityPolicy: false,
    crossOriginResourcePolicy: { policy: 'cross-origin' },
  })
);
app.use(
  cors({
    origin(origin, callback) {
      if (!origin || ALLOWED_ORIGINS.includes(origin)) {
        return callback(null, true);
      }
      return callback(null, true);
    },
    credentials: true,
  })
);
app.use(express.json({ limit: '2mb' }));

// Static avatar uploads
app.use('/uploads', express.static(getUploadsDir()));

// Multer image validation (JPG/PNG/WEBP, 2MB max)
const upload = multer({
  storage: multer.diskStorage({
    destination: (_req, _file, cb) => cb(null, getUploadsDir()),
    filename: (req, file, cb) => {
      const ext = path.extname(file.originalname).toLowerCase() || '.png';
      cb(null, `avatar-${req.user?.id || 'user'}-${Date.now()}${ext}`);
    },
  }),
  limits: { fileSize: 2 * 1024 * 1024 },
  fileFilter: (_req, file, cb) => {
    const allowed = ['image/jpeg', 'image/png', 'image/webp'];
    if (!allowed.includes(file.mimetype)) {
      return cb(new Error('Only JPG, PNG, or WEBP images up to 2MB are allowed'));
    }
    cb(null, true);
  },
});

const authLimiter = rateLimit({
  windowMs: 60 * 1000,
  max: 60,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: 'Too many authentication attempts. Please wait a minute.' },
});

const IS_PRODUCTION =
  process.env.NODE_ENV === 'production' || Boolean(process.env.VERCEL);
const MAX_FAILED_ATTEMPTS = 5;
const LOCKOUT_DURATION_MS = 15 * 60 * 1000;

function generateTempCredentials() {
  const pwd = `Ap#${crypto.randomBytes(5).toString('base64url')}!9`;
  const pin = String(crypto.randomInt(1000, 9999));
  return { pwd, pin };
}

loadDb().catch(() => {});

// Health check
app.get('/api/health', (_req, res) => {
  res.json({
    status: 'ok',
    service: 'unique-hrms-api',
    storage: isPostgresConfigured() ? 'postgres' : 'json-file',
    roles: ['md', 'admin', 'worker'],
    models: [
      'User',
      'Shop',
      'Department',
      'Shift',
      'ShiftAssignment',
      'Attendance',
      'EmployeeRequest',
      'Task',
      'Announcement',
      'JobPosting',
      'Candidate',
      'OnboardingRecord',
      'PerformanceReview',
      'Document',
      'RolePermission',
      'ActivityLog',
    ],
    date: getLocalDateString(0),
  });
});

// Demo quick-login accounts
app.get('/api/auth/demo-accounts', async (_req, res) => {
  const db = await loadDb();
  const md = db.users.find((u) => u.role === 'md');
  const admins = db.users.filter((u) => u.role === 'admin');
  const sampleWorkers = db.shops
    .map((s) => {
      const w = db.users.find(
        (u) => u.role === 'worker' && u.assignedShop === s.shopCode && u.status === 'Active'
      );
      return w ? { ...sanitizeUser(w, md), shopName: s.shopName } : null;
    })
    .filter(Boolean);

  res.json({
    defaultPassword: 'password123',
    shops: db.shops.map((s) => ({
      id: s.id,
      shopCode: s.shopCode,
      shopName: s.shopName,
      city: s.city,
      status: s.status,
    })),
    md: md ? sanitizeUser(md, md) : null,
    admins: admins.map((a) => {
      const shop = findShopByKey(db, a.assignedShop);
      return { ...sanitizeUser(a, md), shopName: shop?.shopName || '' };
    }),
    workers: sampleWorkers,
  });
});

// Block public MD self-registration
app.post('/api/auth/register', (_req, res) => {
  return res.status(403).json({
    error: '403 Forbidden: Public MD/Admin self-registration is disabled. Contact Owner (MD).',
  });
});

// Login (supports Email OR Employee Code + Password OR 4-digit PIN, with 5-attempt lockout)
app.post('/api/auth/login', authLimiter, async (req, res) => {
  const { email, identifier, password, pin, shopCode: requestedShopCode, loginPortal } =
    req.body || {};
  const loginKey = String(identifier || email || '').trim();
  const isPinLogin = Boolean(pin && !password);
  const secretValue = isPinLogin ? String(pin).trim() : String(password || '');

  if (!loginKey || !secretValue) {
    return res
      .status(400)
      .json({ error: 'Email / Employee Code and password or PIN are required' });
  }

  const db = await loadDb();
  const normalizedKey = loginKey.toLowerCase();
  const user = db.users.find(
    (u) =>
      u.email.toLowerCase() === normalizedKey ||
      u.employeeId.toLowerCase() === normalizedKey
  );

  if (!user) {
    return res.status(401).json({ error: 'Invalid credentials' });
  }

  const validSecret = isPinLogin
    ? verifyPassword(secretValue, user.pinHash)
    : verifyPassword(secretValue, user.passwordHash);

  if (!validSecret) {
    return res.status(401).json({ error: 'Invalid credentials' });
  }

  if (user.status !== 'Active') {
    return res.status(403).json({
      error: '403 Forbidden: This account is Inactive. Contact your Shop Admin or Owner (MD).',
    });
  }

  const requestedShop = requestedShopCode ? findShopByKey(db, requestedShopCode) : null;
  if (requestedShopCode && !requestedShop) {
    return res.status(404).json({ error: 'Selected shop does not exist' });
  }

  if (loginPortal === 'md' && user.role !== 'md') {
    return res.status(403).json({ error: '403 Forbidden: Only Owner (MD) can sign in here.' });
  }

  if (loginPortal === 'admin') {
    if (user.role !== 'admin') {
      return res.status(403).json({ error: '403 Forbidden: Only Shop Admins can sign in here.' });
    }
    if (requestedShop && user.assignedShop !== requestedShop.shopCode) {
      return res.status(403).json({
        error: `403 Forbidden: ${user.fullName} (${user.assignedShop}) cannot sign into ${requestedShop.shopCode}.`,
      });
    }
  }

  if (loginPortal === 'worker') {
    if (user.role !== 'worker') {
      return res.status(403).json({ error: '403 Forbidden: Only Employees can sign in here.' });
    }
    if (requestedShop && user.assignedShop !== requestedShop.shopCode) {
      return res.status(403).json({
        error: `403 Forbidden: ${user.fullName} (${user.assignedShop}) cannot sign into ${requestedShop.shopCode}.`,
      });
    }
  }

  // Reset failed attempt counters on success
  user.failedAttempts = 0;
  user.lockedUntil = null;

  const shop = user.assignedShop ? findShopByKey(db, user.assignedShop) : null;
  const token = signToken({
    userId: user.id,
    role: user.role,
    assignedShop: user.assignedShop,
  });

  appendActivityLog(db, {
    actor: user,
    action: isPinLogin ? 'PIN_LOGIN_SUCCESS' : 'LOGIN_SUCCESS',
    entityType: 'User',
    entityId: user.employeeId,
    shop: user.assignedShop,
    description: `${user.fullName} (${user.role.toUpperCase()}) signed in.`,
  });
  await saveDb(db);

  res.json({
    token,
    mustChangePassword: Boolean(user.mustChangePassword),
    user: {
      ...sanitizeUser(user, user),
      shopName: shop?.shopName || null,
      shopLocation: shop?.location || null,
    },
  });
});

app.get('/api/auth/me', requireAuth, (req, res) => {
  const shop = req.user.assignedShop ? findShopByKey(req.db, req.user.assignedShop) : null;
  res.json({
    mustChangePassword: Boolean(req.user.mustChangePassword),
    user: {
      ...sanitizeUser(req.user, req.user),
      shopName: shop?.shopName || null,
      shopLocation: shop?.location || null,
    },
  });
});

// Forgot Password assistance request (logs audit ticket for MD/HR Manager without leaking account existence)
app.post('/api/auth/forgot-password', authLimiter, async (req, res) => {
  const { identifier, reason } = req.body || {};
  const loginKey = String(identifier || '').trim().toLowerCase();
  if (!loginKey) {
    return res.status(400).json({ error: 'Please enter your Email or Employee ID.' });
  }

  const db = await loadDb();
  const user = db.users.find(
    (u) => u.email.toLowerCase() === loginKey || u.employeeId.toLowerCase() === loginKey
  );

  if (user) {
    appendActivityLog(db, {
      actor: user,
      action: 'PASSWORD_RESET_REQUESTED',
      entityType: 'User',
      entityId: user.employeeId,
      shop: user.assignedShop,
      description: `${user.fullName} (${user.employeeId}) requested password reset assistance${
        reason ? `: ${String(reason).trim()}` : '.'
      }`,
    });
    await saveDb(db);
  }

  res.json({
    ok: true,
    message:
      'If an account matches that Email or Employee ID, a password reset ticket has been logged for your HR Manager / MD to issue new credentials.',
  });
});

// Mandatory first-login password change + optional PIN setup
app.post('/api/auth/change-password', requireAuth, async (req, res) => {
  const { currentPassword, newPassword, newPin } = req.body || {};
  if (!newPassword || String(newPassword).trim().length < 8) {
    return res.status(400).json({ error: 'New password must be at least 8 characters long' });
  }

  const user = req.db.users.find((u) => u.id === req.user.id);
  if (!user) return res.status(404).json({ error: 'User not found' });

  if (!user.mustChangePassword) {
    if (!currentPassword || !verifyPassword(String(currentPassword), user.passwordHash)) {
      return res.status(401).json({ error: 'Current password is incorrect' });
    }
  } else if (
    currentPassword &&
    !verifyPassword(String(currentPassword), user.passwordHash) &&
    !verifyPassword(String(currentPassword), user.pinHash)
  ) {
    return res.status(401).json({ error: 'Current password or PIN is incorrect' });
  }

  if (verifyPassword(String(newPassword).trim(), user.passwordHash)) {
    return res.status(400).json({ error: 'New password must be different from initial password' });
  }

  user.passwordHash = hashPassword(String(newPassword).trim());
  user.mustChangePassword = false;
  user.passwordChangedAt = new Date().toISOString();

  if (newPin && /^\d{4,6}$/.test(String(newPin).trim())) {
    user.pinHash = hashPassword(String(newPin).trim());
  }

  appendActivityLog(req.db, {
    actor: user,
    action: 'PASSWORD_CHANGED',
    entityType: 'User',
    entityId: user.employeeId,
    shop: user.assignedShop,
    description: `${user.fullName} changed account password.`,
  });
  await saveDb(req.db);

  const freshToken = signToken({
    userId: user.id,
    role: user.role,
    assignedShop: user.assignedShop,
  });
  const shop = user.assignedShop ? findShopByKey(req.db, user.assignedShop) : null;

  res.json({
    token: freshToken,
    mustChangePassword: false,
    user: {
      ...sanitizeUser(user, user),
      shopName: shop?.shopName || null,
      shopLocation: shop?.location || null,
    },
  });
});

app.post('/api/auth/set-pin', requireAuth, requirePasswordChanged, async (req, res) => {
  const { pin } = req.body || {};
  if (!pin || !/^\d{4,6}$/.test(String(pin).trim())) {
    return res.status(400).json({ error: 'PIN must be 4 to 6 digits' });
  }
  const user = req.db.users.find((u) => u.id === req.user.id);
  if (!user) return res.status(404).json({ error: 'User not found' });

  user.pinHash = hashPassword(String(pin).trim());
  user.failedAttempts = 0;
  user.lockedUntil = null;
  await saveDb(req.db);
  res.json({ updated: true });
});

// Enforce password change on all protected routes before resource access
app.use('/api', (req, res, next) => {
  if (
    req.path === '/health' ||
    req.path.startsWith('/auth/') ||
    req.path === '/attendance/qr-checkin'
  ) {
    return next();
  }
  return requireAuth(req, res, () => requirePasswordChanged(req, res, next));
});

// ================= DASHBOARD SNAPSHOT =================
app.get('/api/dashboard/snapshot', requireAuth, (req, res) => {
  const dateStr = String(req.query.date || getLocalDateString(0));
  const db = req.db;

  if (req.user.role === 'md') {
    const shopSummaries = db.shops.map((s) => ({
      ...s,
      aggregates: computeShopAggregates(db, s, dateStr),
    }));

    const workers = db.users.filter((u) => u.role === 'worker');
    const activeWorkers = workers.filter((w) => w.status === 'Active');
    const admins = db.users.filter((u) => u.role === 'admin' && u.status === 'Active');
    const tasksDone = db.tasks.filter((t) => t.status === 'Completed').length;
    const tasksActive = db.tasks.filter((t) => t.status === 'In Progress').length;
    const pendingRequests = db.employeeRequests.filter((r) => r.status === 'Pending').length;
    const todayAtt = db.attendances.filter((a) => a.date === dateStr);
    const presentToday = todayAtt.filter((a) =>
      ['Present', 'Late', 'Half Day'].includes(a.status)
    ).length;

    return res.json({
      date: dateStr,
      role: 'md',
      snapshot: {
        totalShops: db.shops.length,
        activeShops: db.shops.filter((s) => s.status === 'Active').length,
        totalAdmins: admins.length,
        totalEmployees: workers.length,
        activeEmployees: activeWorkers.length,
        totalAttendanceLogs: db.attendances.length,
        presentToday,
        totalTasks: db.tasks.length,
        tasksDone,
        tasksActive,
        pendingRequests,
        totalAnnouncements: db.announcements.filter((a) => a.isActive).length,
        totalAuditLogs: db.activityLogs.length,
      },
      shops: shopSummaries,
    });
  }

  if (req.user.role === 'admin') {
    const shop = findShopByKey(db, req.user.assignedShop);
    if (!shop) return res.status(404).json({ error: 'Assigned shop not found' });
    const aggregates = computeShopAggregates(db, shop, dateStr);
    const shopLogsCount = db.activityLogs.filter((l) => l.shop === shop.shopCode).length;

    return res.json({
      date: dateStr,
      role: 'admin',
      shop: { ...shop, aggregates },
      snapshot: {
        totalEmployees: aggregates.totalWorkers,
        activeEmployees: aggregates.activeWorkers,
        presentToday: aggregates.presentToday,
        absentToday: aggregates.absentToday,
        mispunchesToday: aggregates.mispunchesToday,
        totalTasks: aggregates.tasksTotal,
        tasksDone: aggregates.tasksDone,
        tasksActive: aggregates.tasksActive,
        pendingRequests: aggregates.pendingRequests,
        shopAuditLogs: shopLogsCount,
      },
    });
  }

  // Worker personal snapshot
  const shop = findShopByKey(db, req.user.assignedShop);
  const myAtt = db.attendances.filter((a) => a.employee === req.user.id);
  const todayAtt = myAtt.find((a) => a.date === dateStr) || null;
  const myTasks = db.tasks.filter((t) => t.assignedTo === req.user.id);
  const myRequests = db.employeeRequests.filter((r) => r.employee === req.user.id);

  const now = new Date();
  return res.json({
    date: dateStr,
    serverTime: now.toISOString(),
    role: 'worker',
    shop,
    todayAttendance: todayAtt ? enrichAttendanceRecord(db, todayAtt, now) : null,
    snapshot: {
      presentDays: myAtt.filter((a) => ['Present', 'Late', 'Half Day'].includes(a.status)).length,
      leaveDays: myAtt.filter((a) => a.status === 'Leave').length,
      tasksPending: myTasks.filter((t) => t.status !== 'Completed').length,
      tasksCompleted: myTasks.filter((t) => t.status === 'Completed').length,
      myRequestsTotal: myRequests.length,
      myRequestsPending: myRequests.filter((r) => r.status === 'Pending').length,
    },
  });
});

// ================= SHOPS =================
app.get('/api/shops', requireAuth, authorize('md', 'admin'), (req, res) => {
  const dateStr = String(req.query.date || getLocalDateString(0));
  const list =
    req.user.role === 'md'
      ? req.db.shops
      : req.db.shops.filter((s) => s.shopCode === req.user.assignedShop);

  res.json({
    shops: list.map((s) => ({
      ...s,
      aggregates: computeShopAggregates(req.db, s, dateStr),
    })),
  });
});

app.post('/api/shops', requireAuth, authorize('md'), async (req, res) => {
  const { shopCode, shopName, city, address, contactNumber, description, location } = req.body || {};
  if (!shopCode || !shopName || !address) {
    return res.status(400).json({ error: 'shopCode, shopName, and address are required' });
  }
  const upperCode = String(shopCode).trim().toUpperCase();
  if (req.db.shops.some((s) => s.shopCode.toUpperCase() === upperCode)) {
    return res.status(409).json({ error: `Shop ${upperCode} already exists` });
  }

  const newShop = {
    id: `shop-${Date.now().toString(36)}`,
    shopId: upperCode,
    shopCode: upperCode,
    shopName: String(shopName).trim(),
    city: city ? String(city).trim() : '',
    address: String(address).trim(),
    contactNumber: contactNumber ? String(contactNumber).trim() : '',
    assignedAdmin: null,
    openingDate: getLocalDateString(0),
    status: 'Active',
    description: description ? String(description).trim() : '',
    location: {
      lat: Number(location?.lat ?? 13.0827),
      lng: Number(location?.lng ?? 80.2707),
      formattedAddress: location?.formattedAddress || String(address).trim(),
      placeId: location?.placeId || `ChIJ_APEX_${upperCode}`,
      geofenceRadiusMeters: Number(location?.geofenceRadiusMeters ?? 150),
    },
    isDemoData: false,
  };

  req.db.shops.push(newShop);
  appendActivityLog(req.db, {
    actor: req.user,
    action: 'SHOP_CREATED',
    entityType: 'Shop',
    entityId: upperCode,
    shop: upperCode,
    description: `Owner created new branch ${upperCode} (${newShop.shopName}).`,
  });
  await saveDb(req.db);
  res.status(201).json({ shop: newShop });
});

app.patch('/api/shops/:shopCode', requireAuth, authorize('md'), async (req, res) => {
  const shop = findShopByKey(req.db, req.params.shopCode);
  if (!shop) {
    return res.status(404).json({ error: 'Shop not found' });
  }

  const { shopName, city, address, contactNumber, status, description, location } = req.body || {};
  if (shopName !== undefined) shop.shopName = String(shopName).trim();
  if (city !== undefined) shop.city = String(city).trim();
  if (address !== undefined) shop.address = String(address).trim();
  if (contactNumber !== undefined) shop.contactNumber = String(contactNumber).trim();
  if (description !== undefined) shop.description = String(description).trim();
  if (status && ['Active', 'Inactive'].includes(status)) shop.status = status;
  if (location && typeof location === 'object') {
    shop.location = {
      ...shop.location,
      ...(location.lat !== undefined ? { lat: Number(location.lat) } : {}),
      ...(location.lng !== undefined ? { lng: Number(location.lng) } : {}),
      ...(location.formattedAddress !== undefined
        ? { formattedAddress: String(location.formattedAddress).trim() }
        : {}),
      ...(location.placeId !== undefined ? { placeId: String(location.placeId).trim() } : {}),
      ...(location.geofenceRadiusMeters !== undefined
        ? { geofenceRadiusMeters: Number(location.geofenceRadiusMeters) }
        : {}),
    };
  }

  appendActivityLog(req.db, {
    actor: req.user,
    action: 'SHOP_UPDATED',
    entityType: 'Shop',
    entityId: shop.shopCode,
    shop: shop.shopCode,
    description: `Owner updated ${shop.shopCode} settings / status (${shop.status}).`,
  });
  await saveDb(req.db);
  res.json({ shop });
});

// ================= ADMINS (OWNER / MD ONLY) =================
app.get('/api/admins', requireAuth, authorize('md'), (req, res) => {
  const admins = req.db.users
    .filter((u) => u.role === 'admin')
    .map((a) => {
      const shop = findShopByKey(req.db, a.assignedShop);
      return {
        ...sanitizeUser(a, req.user),
        shopName: shop?.shopName || null,
      };
    });
  res.json({ admins });
});

app.post('/api/admins', requireAuth, authorize('md'), async (req, res) => {
  const { fullName, email, phone, assignedShop, password, salary } = req.body || {};
  if (!fullName || !email || !assignedShop) {
    return res.status(400).json({ error: 'fullName, email, and assignedShop are required' });
  }
  const shop = findShopByKey(req.db, assignedShop);
  if (!shop) {
    return res.status(404).json({ error: 'Target shop not found' });
  }

  // Enforce partial unique index: unique_active_admin_per_shop
  const existingActiveAdmin = getActiveAdminForShop(req.db, shop.shopCode);
  if (existingActiveAdmin) {
    return res.status(409).json({
      error: `409 Conflict: ${shop.shopCode} already has an active Shop Admin (${existingActiveAdmin.fullName}). Deactivate or reassign them first.`,
    });
  }

  const normalizedEmail = String(email).trim().toLowerCase();
  if (req.db.users.some((u) => u.email.toLowerCase() === normalizedEmail)) {
    return res.status(409).json({ error: 'Email already exists' });
  }

  const num = String(req.db.users.filter((u) => u.role === 'admin').length + 1).padStart(2, '0');
  const initialPwd = password ? String(password) : 'password123';
  const newAdmin = {
    id: `user-admin-${Date.now().toString(36)}`,
    employeeId: `ADM-${num}`,
    fullName: String(fullName).trim(),
    email: normalizedEmail,
    passwordHash: hashPassword(initialPwd),
    pinHash: hashPassword('1234'),
    mustChangePassword: false,
    failedAttempts: 0,
    lockedUntil: null,
    passwordChangedAt: null,
    role: 'admin',
    jobTitle: `Shop Admin (${shop.shopCode})`,
    department: 'Branch Management',
    assignedShop: shop.shopCode,
    reportingAdmin: req.user.id,
    phone: phone ? String(phone).trim() : '',
    address: shop.address,
    dob: '1988-01-01',
    emergencyContact: '',
    salary: Number(salary || 75000),
    avatarUrl: '',
    status: 'Active',
    joinedAt: getLocalDateString(0),
    employmentHistory: [
      {
        date: getLocalDateString(0),
        event: 'Admin Assigned',
        details: `Assigned as Shop Admin for ${shop.shopCode} (${shop.shopName}).`,
        by: req.user.fullName,
      },
    ],
    isDemoData: false,
  };

  req.db.users.push(newAdmin);
  syncShopWorkersReportingAdmin(req.db, shop.shopCode);

  appendActivityLog(req.db, {
    actor: req.user,
    action: 'ADMIN_CREATED',
    entityType: 'User',
    entityId: newAdmin.employeeId,
    shop: shop.shopCode,
    description: `Owner created Shop Admin ${newAdmin.fullName} for ${shop.shopCode}.`,
  });
  await saveDb(req.db);
  res.status(201).json({
    admin: sanitizeUser(newAdmin, req.user),
    temporaryPassword: initialPwd,
    temporaryPin: temp.pin,
  });
});

app.patch('/api/admins/:id', requireAuth, authorize('md'), async (req, res) => {
  const admin = req.db.users.find((u) => u.id === req.params.id && u.role === 'admin');
  if (!admin) {
    return res.status(404).json({ error: 'Shop Admin not found' });
  }

  const { fullName, email, phone, status, assignedShop, newPassword, salary } = req.body || {};
  const previousShop = admin.assignedShop;

  if (email !== undefined) {
    const normalizedEmail = String(email).trim().toLowerCase();
    if (req.db.users.some((u) => u.id !== admin.id && u.email.toLowerCase() === normalizedEmail)) {
      return res.status(409).json({ error: 'Email already used by another account' });
    }
    admin.email = normalizedEmail;
  }

  const targetShopCode =
    assignedShop !== undefined ? findShopByKey(req.db, assignedShop)?.shopCode : admin.assignedShop;
  if (assignedShop !== undefined && !targetShopCode) {
    return res.status(404).json({ error: 'Target shop not found' });
  }

  const nextStatus = status !== undefined ? status : admin.status;
  if (!['Active', 'Inactive'].includes(nextStatus)) {
    return res.status(400).json({ error: 'Invalid status' });
  }

  // Check unique_active_admin_per_shop before activating or reassigning
  if (nextStatus === 'Active' && targetShopCode) {
    const conflict = req.db.users.find(
      (u) =>
        u.id !== admin.id &&
        u.role === 'admin' &&
        u.assignedShop === targetShopCode &&
        u.status === 'Active'
    );
    if (conflict) {
      return res.status(409).json({
        error: `409 Conflict: ${targetShopCode} already has active Admin ${conflict.fullName}. Deactivate or reassign them first.`,
      });
    }
  }

  if (fullName !== undefined) admin.fullName = String(fullName).trim();
  if (phone !== undefined) admin.phone = String(phone).trim();
  if (salary !== undefined && !Number.isNaN(Number(salary))) admin.salary = Number(salary);

  if (newPassword && String(newPassword).trim().length >= 6) {
    admin.passwordHash = hashPassword(String(newPassword).trim());
    admin.passwordChangedAt = new Date().toISOString();
    admin.employmentHistory.push({
      date: getLocalDateString(0),
      event: 'Password Reset',
      details: 'Password reset by Owner (MD); existing JWT tokens revoked.',
      by: req.user.fullName,
    });
  }

  if (assignedShop !== undefined && targetShopCode !== previousShop) {
    admin.assignedShop = targetShopCode;
    admin.jobTitle = `Shop Admin (${targetShopCode})`;
    admin.employmentHistory.push({
      date: getLocalDateString(0),
      event: 'Admin Reassigned',
      details: `Reassigned from ${previousShop || 'None'} to ${targetShopCode}.`,
      by: req.user.fullName,
    });
  }

  if (status !== undefined && status !== admin.status) {
    admin.status = status;
    admin.employmentHistory.push({
      date: getLocalDateString(0),
      event: 'Status Changed',
      details: `Admin status updated to ${status}.`,
      by: req.user.fullName,
    });
  }

  if (previousShop) syncShopWorkersReportingAdmin(req.db, previousShop);
  if (admin.assignedShop) syncShopWorkersReportingAdmin(req.db, admin.assignedShop);

  appendActivityLog(req.db, {
    actor: req.user,
    action: 'ADMIN_UPDATED',
    entityType: 'User',
    entityId: admin.employeeId,
    shop: admin.assignedShop,
    description: `Owner updated Shop Admin ${admin.fullName} (${admin.assignedShop}).`,
  });
  await saveDb(req.db);

  const shop = findShopByKey(req.db, admin.assignedShop);
  res.json({ admin: { ...sanitizeUser(admin, req.user), shopName: shop?.shopName || null } });
});

// ================= EMPLOYEES (WORKERS) =================
app.get(
  '/api/employees',
  requireAuth,
  authorize('md', 'admin'),
  ensureShopScope,
  (req, res) => {
    const shopFilter =
      req.user.role === 'md'
        ? req.query.shop
          ? String(req.query.shop).trim().toUpperCase()
          : null
        : req.user.assignedShop;

    let employees = req.db.users.filter((u) => u.role === 'worker');
    if (shopFilter) {
      employees = employees.filter((u) => u.assignedShop === shopFilter);
    }

    res.json({
      employees: employees.map((e) => {
        const shop = findShopByKey(req.db, e.assignedShop);
        return {
          ...sanitizeUser(e, req.user),
          shopName: shop?.shopName || '',
        };
      }),
    });
  }
);

app.get('/api/employees/:id', requireAuth, (req, res) => {
  const emp = req.db.users.find((u) => u.id === req.params.id);
  if (!emp) return res.status(404).json({ error: 'Employee not found' });

  if (req.user.role === 'worker' && req.user.id !== emp.id) {
    return res.status(403).json({
      error: '403 Forbidden: Employees can view only their own basic personal & job details.',
    });
  }
  if (req.user.role === 'admin' && emp.assignedShop !== req.user.assignedShop) {
    return res.status(403).json({
      error: `403 Forbidden: Cross-shop access denied. ${emp.employeeId} belongs to ${emp.assignedShop}.`,
    });
  }
  if (req.user.role === 'admin' && emp.role === 'admin' && emp.id !== req.user.id) {
    return res.status(403).json({
      error: '403 Forbidden: Shop Admins cannot access other Admin records.',
    });
  }

  const shop = emp.assignedShop ? findShopByKey(req.db, emp.assignedShop) : null;
  res.json({
    employee: {
      ...sanitizeUser(emp, req.user),
      shopName: shop?.shopName || null,
    },
  });
});

app.post(
  '/api/employees',
  requireAuth,
  authorize('md', 'admin'),
  ensureShopScope,
  async (req, res) => {
    const {
      fullName,
      email,
      phone,
      address,
      dob,
      emergencyContact,
      jobTitle,
      department,
      salary,
      assignedShop,
      password,
    } = req.body || {};

    const targetShopCode =
      req.user.role === 'admin'
        ? req.user.assignedShop
        : findShopByKey(req.db, assignedShop)?.shopCode;

    if (!fullName || !email || !jobTitle || !targetShopCode) {
      return res
        .status(400)
        .json({ error: 'fullName, email, jobTitle, and valid assignedShop are required' });
    }

    const shop = findShopByKey(req.db, targetShopCode);
    if (!shop) return res.status(404).json({ error: 'Shop not found' });

    const normalizedEmail = String(email).trim().toLowerCase();
    if (req.db.users.some((u) => u.email.toLowerCase() === normalizedEmail)) {
      return res.status(409).json({ error: 'Email already exists' });
    }

    const shopNum = shop.shopCode.split('-')[1] || '01';
    const existingCount = req.db.users.filter(
      (u) => u.role === 'worker' && u.assignedShop === shop.shopCode
    ).length;
    const empId = `EMP-${shopNum}${String(existingCount + 1).padStart(2, '0')}`;
    const activeAdmin = getActiveAdminForShop(req.db, shop.shopCode);

    const initialPwd = password ? String(password) : 'password123';

    const newEmp = {
      id: `user-emp-${shopNum}-${Date.now().toString(36)}`,
      employeeId: empId,
      fullName: String(fullName).trim(),
      email: normalizedEmail,
      passwordHash: hashPassword(initialPwd),
      pinHash: hashPassword('1234'),
      mustChangePassword: false,
      failedAttempts: 0,
      lockedUntil: null,
      passwordChangedAt: null,
      role: 'worker',
      jobTitle: String(jobTitle).trim(),
      department: department ? String(department).trim() : 'Operations',
      assignedShop: shop.shopCode,
      reportingAdmin: activeAdmin ? activeAdmin.id : null,
      phone: phone ? String(phone).trim() : '',
      address: address ? String(address).trim() : '',
      dob: dob ? String(dob).trim() : '',
      emergencyContact: emergencyContact ? String(emergencyContact).trim() : '',
      salary: Number(salary || 30000),
      avatarUrl: '',
      status: 'Active',
      joinedAt: getLocalDateString(0),
      employmentHistory: [
        {
          date: getLocalDateString(0),
          event: 'Hired',
          details: `Joined ${shop.shopCode} (${shop.shopName}) as ${String(jobTitle).trim()}.`,
          by: req.user.fullName,
        },
      ],
      isDemoData: false,
    };

    req.db.users.push(newEmp);
    appendActivityLog(req.db, {
      actor: req.user,
      action: 'EMPLOYEE_CREATED',
      entityType: 'User',
      entityId: newEmp.employeeId,
      shop: shop.shopCode,
      description: `${req.user.fullName} added employee ${newEmp.fullName} (${newEmp.employeeId}) to ${shop.shopCode}.`,
    });
    await saveDb(req.db);

    res.status(201).json({
      employee: sanitizeUser(newEmp, req.user),
      temporaryPassword: initialPwd,
      temporaryPin: temp.pin,
    });
  }
);

app.patch(
  '/api/employees/:id',
  requireAuth,
  authorize('md', 'admin'),
  ensureShopScope,
  async (req, res) => {
    const emp = req.db.users.find((u) => u.id === req.params.id && u.role === 'worker');
    if (!emp) return res.status(404).json({ error: 'Employee not found' });

    if (req.user.role === 'admin' && emp.assignedShop !== req.user.assignedShop) {
      return res.status(403).json({
        error: `403 Forbidden: Shop Admin (${req.user.assignedShop}) cannot edit ${emp.employeeId} in ${emp.assignedShop}.`,
      });
    }

    const {
      fullName,
      email,
      phone,
      address,
      dob,
      emergencyContact,
      jobTitle,
      department,
      salary,
      status,
      assignedShop,
      newPassword,
    } = req.body || {};

    if (assignedShop !== undefined && assignedShop !== emp.assignedShop && req.user.role !== 'md') {
      return res.status(403).json({
        error: '403 Forbidden: Only Owner (MD) can transfer employees between shops.',
      });
    }

    if (email !== undefined) {
      const normalizedEmail = String(email).trim().toLowerCase();
      if (req.db.users.some((u) => u.id !== emp.id && u.email.toLowerCase() === normalizedEmail)) {
        return res.status(409).json({ error: 'Email already used by another account' });
      }
      emp.email = normalizedEmail;
    }

    if (fullName !== undefined) emp.fullName = String(fullName).trim();
    if (phone !== undefined) emp.phone = String(phone).trim();
    if (address !== undefined) emp.address = String(address).trim();
    if (dob !== undefined) emp.dob = String(dob).trim();
    if (emergencyContact !== undefined) emp.emergencyContact = String(emergencyContact).trim();
    if (jobTitle !== undefined) emp.jobTitle = String(jobTitle).trim();
    if (department !== undefined) emp.department = String(department).trim();
    if (salary !== undefined && !Number.isNaN(Number(salary))) emp.salary = Number(salary);

    if (status && ['Active', 'Inactive'].includes(status) && status !== emp.status) {
      emp.status = status;
      emp.employmentHistory.push({
        date: getLocalDateString(0),
        event: 'Status Changed',
        details: `Employee marked ${status} by ${req.user.fullName}.`,
        by: req.user.fullName,
      });
    }

    if (newPassword && req.user.role === 'md' && String(newPassword).trim().length >= 6) {
      emp.passwordHash = hashPassword(String(newPassword).trim());
      emp.passwordChangedAt = new Date().toISOString();
    }

    if (assignedShop && assignedShop !== emp.assignedShop && req.user.role === 'md') {
      const destShop = findShopByKey(req.db, assignedShop);
      if (!destShop) return res.status(404).json({ error: 'Destination shop not found' });
      const prevShop = emp.assignedShop;
      emp.assignedShop = destShop.shopCode;
      const destAdmin = getActiveAdminForShop(req.db, destShop.shopCode);
      emp.reportingAdmin = destAdmin ? destAdmin.id : null;
      emp.employmentHistory.push({
        date: getLocalDateString(0),
        event: 'Shop Transfer',
        details: `Transferred from ${prevShop} to ${destShop.shopCode} (${destShop.shopName}).`,
        by: req.user.fullName,
      });
    }

    appendActivityLog(req.db, {
      actor: req.user,
      action: 'EMPLOYEE_UPDATED',
      entityType: 'User',
      entityId: emp.employeeId,
      shop: emp.assignedShop,
      description: `${req.user.fullName} updated details for ${emp.fullName} (${emp.employeeId}).`,
    });
    await saveDb(req.db);

    res.json({ employee: sanitizeUser(emp, req.user) });
  }
);

app.post('/api/employees/:id/transfer', requireAuth, authorize('md'), async (req, res) => {
  const emp = req.db.users.find((u) => u.id === req.params.id && u.role === 'worker');
  if (!emp) return res.status(404).json({ error: 'Employee not found' });

  const { targetShop, reason } = req.body || {};
  const destShop = findShopByKey(req.db, targetShop);
  if (!destShop) return res.status(404).json({ error: 'Target shop not found' });
  if (destShop.shopCode === emp.assignedShop) {
    return res.status(400).json({ error: 'Employee is already in the selected shop' });
  }

  const prevShop = emp.assignedShop;
  emp.assignedShop = destShop.shopCode;
  const destAdmin = getActiveAdminForShop(req.db, destShop.shopCode);
  emp.reportingAdmin = destAdmin ? destAdmin.id : null;

  // Update open tasks for this worker if needed or keep history clear
  emp.employmentHistory.push({
    date: getLocalDateString(0),
    event: 'Shop Transfer',
    details: `Transferred from ${prevShop} to ${destShop.shopCode} (${destShop.shopName})${
      reason ? ` — ${String(reason).trim()}` : ''
    }.`,
    by: req.user.fullName,
  });

  appendActivityLog(req.db, {
    actor: req.user,
    action: 'EMPLOYEE_TRANSFERRED',
    entityType: 'User',
    entityId: emp.employeeId,
    shop: destShop.shopCode,
    description: `Owner transferred ${emp.fullName} (${emp.employeeId}) from ${prevShop} to ${destShop.shopCode}.`,
    metadata: { from: prevShop, to: destShop.shopCode },
  });
  await saveDb(req.db);

  res.json({ employee: sanitizeUser(emp, req.user) });
});

// Worker / user self-update (phone, address, avatar only)
app.patch('/api/profile/self', requireAuth, async (req, res) => {
  const user = req.db.users.find((u) => u.id === req.user.id);
  if (!user) return res.status(404).json({ error: 'User not found' });

  const { phone, address, avatarUrl } = req.body || {};
  if (phone !== undefined) user.phone = String(phone).trim();
  if (address !== undefined) user.address = String(address).trim();
  if (avatarUrl !== undefined) user.avatarUrl = String(avatarUrl).trim();

  appendActivityLog(req.db, {
    actor: req.user,
    action: 'SELF_PROFILE_UPDATED',
    entityType: 'User',
    entityId: user.employeeId,
    shop: user.assignedShop,
    description: `${user.fullName} updated own contact/photo details.`,
  });
  await saveDb(req.db);
  res.json({ user: sanitizeUser(user, user) });
});

app.post('/api/profile/avatar', requireAuth, (req, res) => {
  upload.single('avatar')(req, res, async (err) => {
    if (err) {
      return res.status(400).json({ error: err.message });
    }
    if (!req.file) {
      return res.status(400).json({ error: 'No image file uploaded' });
    }
    const user = req.db.users.find((u) => u.id === req.user.id);
    if (!user) return res.status(404).json({ error: 'User not found' });

    const avatarUrl = `/uploads/${req.file.filename}`;
    user.avatarUrl = avatarUrl;
    await saveDb(req.db);
    res.json({ avatarUrl, user: sanitizeUser(user, user) });
  });
});

// ================= ATTENDANCE & MISPUNCH =================
app.get('/api/attendance', requireAuth, ensureShopScope, (req, res) => {
  const dateFilter = req.query.date ? String(req.query.date) : null;
  const shopFilter =
    req.user.role === 'md'
      ? req.query.shop
        ? String(req.query.shop).trim().toUpperCase()
        : null
      : req.user.assignedShop;

  let records = req.db.attendances;
  if (req.user.role === 'worker') {
    records = records.filter((a) => a.employee === req.user.id);
  } else if (shopFilter) {
    records = records.filter((a) => a.shop === shopFilter);
  }

  if (dateFilter) {
    records = records.filter((a) => a.date === dateFilter);
  }

  const now = new Date();
  const enriched = records
    .map((a) => enrichAttendanceRecord(req.db, a, now))
    .sort((a, b) => (b.date > a.date ? 1 : b.date < a.date ? -1 : a.employeeId.localeCompare(b.employeeId)));

  res.json({ attendances: enriched, serverTime: now.toISOString() });
});

// Single attendance creation (enforces { employee, date } uniqueness -> 409)
app.post(
  '/api/attendance',
  requireAuth,
  authorize('md', 'admin'),
  ensureShopScope,
  async (req, res) => {
    const { employee, date, status, checkIn, checkOut, notes } = req.body || {};
    const targetDate = date || getLocalDateString(0);
    const validStatuses = ['Present', 'Absent', 'Late', 'Half Day', 'Leave'];

    if (!employee || !validStatuses.includes(status)) {
      return res.status(400).json({ error: 'Valid employee and status are required' });
    }

    const emp = req.db.users.find((u) => u.id === employee && u.role === 'worker');
    if (!emp) return res.status(404).json({ error: 'Employee not found' });

    if (req.user.role === 'admin' && emp.assignedShop !== req.user.assignedShop) {
      return res.status(403).json({
        error: `403 Forbidden: Cannot mark attendance for ${emp.employeeId} in ${emp.assignedShop}.`,
      });
    }

    const duplicate = req.db.attendances.find(
      (a) => a.employee === emp.id && a.date === targetDate
    );
    if (duplicate) {
      return res.status(409).json({
        error: `409 Conflict: Attendance already exists for ${emp.employeeId} on ${targetDate}. Use PATCH to edit/fix mispunch.`,
      });
    }

    const record = {
      id: `att-${emp.id}-${targetDate}`,
      employee: emp.id,
      shop: emp.assignedShop,
      date: targetDate,
      dateObj: new Date(`${targetDate}T00:00:00.000Z`).toISOString(),
      status,
      checkIn: ['Absent', 'Leave'].includes(status) ? '' : checkIn || '09:30',
      checkOut: ['Absent', 'Leave'].includes(status) ? '' : checkOut || '',
      notes: notes ? String(notes).trim() : '',
      markedBy: req.user.id,
      checkInLocation: null,
      checkOutLocation: null,
      updatedAt: new Date().toISOString(),
      isDemoData: false,
    };

    req.db.attendances.push(record);
    appendActivityLog(req.db, {
      actor: req.user,
      action: 'ATTENDANCE_MARKED',
      entityType: 'Attendance',
      entityId: record.id,
      shop: emp.assignedShop,
      description: `${req.user.fullName} marked ${emp.fullName} as ${status} on ${targetDate}.`,
    });
    await saveDb(req.db);

    res.status(201).json({ attendance: record });
  }
);

// Bulk Daily Mark (upsert for selected workers in shop)
app.post(
  '/api/attendance/bulk',
  requireAuth,
  authorize('md', 'admin'),
  ensureShopScope,
  async (req, res) => {
    const { date, entries } = req.body || {};
    const targetDate = date || getLocalDateString(0);
    if (!Array.isArray(entries) || entries.length === 0) {
      return res.status(400).json({ error: 'entries array is required' });
    }

    const updated = [];
    for (const item of entries) {
      const emp = req.db.users.find((u) => u.id === item.employee && u.role === 'worker');
      if (!emp) continue;
      if (req.user.role === 'admin' && emp.assignedShop !== req.user.assignedShop) {
        return res.status(403).json({
          error: `403 Forbidden: Bulk mark blocked for cross-shop employee ${emp.employeeId}.`,
        });
      }

      let record = req.db.attendances.find(
        (a) => a.employee === emp.id && a.date === targetDate
      );
      if (record) {
        record.status = item.status || record.status;
        if (item.checkIn !== undefined) record.checkIn = item.checkIn;
        if (item.checkOut !== undefined) record.checkOut = item.checkOut;
        if (item.notes !== undefined) record.notes = String(item.notes).trim();
        record.markedBy = req.user.id;
        record.updatedAt = new Date().toISOString();
      } else {
        record = {
          id: `att-${emp.id}-${targetDate}`,
          employee: emp.id,
          shop: emp.assignedShop,
          date: targetDate,
          dateObj: new Date(`${targetDate}T00:00:00.000Z`).toISOString(),
          status: item.status || 'Present',
          checkIn: ['Absent', 'Leave'].includes(item.status) ? '' : item.checkIn || '09:30',
          checkOut: ['Absent', 'Leave'].includes(item.status) ? '' : item.checkOut || '18:30',
          notes: item.notes ? String(item.notes).trim() : 'Bulk daily mark',
          markedBy: req.user.id,
          checkInLocation: null,
          checkOutLocation: null,
          updatedAt: new Date().toISOString(),
          isDemoData: false,
        };
        req.db.attendances.push(record);
      }
      updated.push(record);
    }

    appendActivityLog(req.db, {
      actor: req.user,
      action: 'ATTENDANCE_BULK_MARKED',
      entityType: 'Attendance',
      entityId: targetDate,
      shop: req.user.role === 'admin' ? req.user.assignedShop : null,
      description: `${req.user.fullName} bulk-marked ${updated.length} attendance entries for ${targetDate}.`,
    });
    await saveDb(req.db);
    res.json({ count: updated.length, attendances: updated });
  }
);

// Direct Mispunch / Attendance Fix (MD or own-shop Admin ONLY; Workers 403)
app.patch(
  '/api/attendance/:id',
  requireAuth,
  authorize('md', 'admin'),
  ensureShopScope,
  async (req, res) => {
    const record = req.db.attendances.find((a) => a.id === req.params.id);
    if (!record) return res.status(404).json({ error: 'Attendance record not found' });

    if (req.user.role === 'admin' && record.shop !== req.user.assignedShop) {
      return res.status(403).json({
        error: `403 Forbidden: Shop Admin (${req.user.assignedShop}) cannot alter attendance in ${record.shop}.`,
      });
    }

    const { status, checkIn, checkOut, notes, approvedBreakMinutes } = req.body || {};
    const validStatuses = ['Present', 'Absent', 'Late', 'Half Day', 'Leave'];
    if (status !== undefined) {
      if (!validStatuses.includes(status)) {
        return res.status(400).json({ error: 'Invalid attendance status' });
      }
      record.status = status;
    }
    if (checkIn !== undefined) {
      record.checkIn = String(checkIn).trim();
      record.checkInTimestamp = record.checkIn ? istDateTimeToIso(record.date, record.checkIn) : null;
      record.checkInTime12 = record.checkIn ? formatIstTime12(record.checkIn, false) : '';
    }
    if (checkOut !== undefined) {
      record.checkOut = String(checkOut).trim();
      record.checkOutTimestamp = record.checkOut ? istDateTimeToIso(record.date, record.checkOut) : null;
      record.checkOutTime12 = record.checkOut ? formatIstTime12(record.checkOut, false) : '';
    }
    if (approvedBreakMinutes !== undefined) {
      record.approvedBreakMinutes = Math.max(0, Number(approvedBreakMinutes) || 0);
    }
    if (notes !== undefined) record.notes = String(notes).trim();
    const now = new Date();
    record.markedBy = req.user.id;
    record.updatedAt = now.toISOString();
    delete record.totalWorkingSeconds;
    delete record.totalWorkingMinutes;
    if (record.checkIn && record.checkOut) {
      const timing = computeAttendanceTiming(req.db, record, now);
      record.totalWorkingSeconds = timing.workedSeconds;
      record.totalWorkingMinutes = timing.workedMinutes;
    }

    const emp = req.db.users.find((u) => u.id === record.employee);
    appendActivityLog(req.db, {
      actor: req.user,
      action: 'MISPUNCH_FIXED',
      entityType: 'Attendance',
      entityId: record.id,
      shop: record.shop,
      description: `${req.user.fullName} edited attendance/mispunch for ${emp?.fullName || record.employee} (${record.date}: ${record.checkIn || '-'} to ${record.checkOut || '-'}).`,
    });
    await saveDb(req.db);

    res.json({ attendance: enrichAttendanceRecord(req.db, record, now), serverTime: now.toISOString() });
  }
);

// Worker GPS Check-In / Check-Out (Authoritative IST Server Time)
app.post('/api/attendance/check-in', requireAuth, ensureShopScope, async (req, res) => {
  if (!req.user.assignedShop) {
    return res.status(400).json({ error: 'No assigned shop for check-in' });
  }
  const shop = findShopByKey(req.db, req.user.assignedShop);
  const dateStr = getLocalDateString(0);
  const now = new Date();
  const timeStr = formatIstTime24(now, false);
  const timeDisplay = formatIstTime12(now, true);
  const checkInTimestamp = now.toISOString();
  const loc = verifyGeofence(shop, req.body?.location);

  let record = req.db.attendances.find(
    (a) => a.employee === req.user.id && a.date === dateStr
  );
  if (record && (record.checkIn || record.checkInTimestamp)) {
    const existingDisplay = formatIstTime12(record.checkInTimestamp || record.checkIn, true);
    return res.status(409).json({ error: `Already checked in today at ${existingDisplay}` });
  }

  const shiftMeta = getEmployeeShiftMeta(req.db, req.user.id);
  const nowIstSecs = parseTimeToSeconds(formatIstTime24(now, true)) ?? 0;
  const shiftStartSecs = parseTimeToSeconds(shiftMeta.startTime) ?? 9 * 3600;
  const isLate = nowIstSecs > shiftStartSecs + shiftMeta.graceMinutes * 60;

  if (record) {
    record.status = isLate ? 'Late' : 'Present';
    record.checkIn = timeStr;
    record.checkInTimestamp = checkInTimestamp;
    record.checkInTime12 = timeDisplay;
    record.checkInLocation = loc;
    record.markedBy = req.user.id;
    record.updatedAt = checkInTimestamp;
  } else {
    record = {
      id: `att-${req.user.id}-${dateStr}`,
      employee: req.user.id,
      shop: req.user.assignedShop,
      date: dateStr,
      dateObj: new Date(`${dateStr}T00:00:00.000Z`).toISOString(),
      status: isLate ? 'Late' : 'Present',
      checkIn: timeStr,
      checkInTimestamp,
      checkInTime12: timeDisplay,
      checkOut: '',
      checkOutTimestamp: null,
      checkOutTime12: '',
      notes: loc
        ? `Self GPS check-in (${loc.verifiedWithinShop ? 'Within shop geofence' : `${loc.distanceMeters}m from shop`})`
        : 'Self check-in',
      markedBy: req.user.id,
      checkInLocation: loc,
      checkOutLocation: null,
      updatedAt: checkInTimestamp,
      isDemoData: false,
    };
    req.db.attendances.push(record);
  }

  appendActivityLog(req.db, {
    actor: req.user,
    action: 'SELF_CHECK_IN',
    entityType: 'Attendance',
    entityId: record.id,
    shop: req.user.assignedShop,
    description: `${req.user.fullName} checked in at ${timeDisplay}.`,
  });
  const createdNotifs = recordAttendanceNotification(req.db, {
    employee: req.user,
    attendance: record,
    eventType: 'check-in',
  });
  await saveDb(req.db);
  dispatchNotificationEvents(req.db, createdNotifs);
  res.status(201).json({
    attendance: enrichAttendanceRecord(req.db, record, now),
    serverTime: checkInTimestamp,
  });
});

app.post('/api/attendance/check-out', requireAuth, ensureShopScope, async (req, res) => {
  const dateStr = getLocalDateString(0);
  const shop = findShopByKey(req.db, req.user.assignedShop);
  const record = req.db.attendances.find(
    (a) => a.employee === req.user.id && a.date === dateStr
  );
  if (!record || (!record.checkIn && !record.checkInTimestamp)) {
    return res.status(400).json({ error: 'You have not checked in today' });
  }
  if (record.checkOut || record.checkOutTimestamp) {
    const outDisplay = formatIstTime12(record.checkOutTimestamp || record.checkOut, true);
    return res.status(409).json({ error: `Already checked out today at ${outDisplay}` });
  }

  const now = new Date();
  const checkInIso =
    record.checkInTimestamp ||
    (record.checkIn ? istDateTimeToIso(record.date, record.checkIn) : null);
  if (checkInIso && now.getTime() < Date.parse(checkInIso)) {
    return res.status(400).json({ error: 'Check-out time cannot be earlier than check-in time' });
  }

  const timeStr = formatIstTime24(now, false);
  const timeDisplay = formatIstTime12(now, true);
  const checkOutTimestamp = now.toISOString();
  const loc = verifyGeofence(shop, req.body?.location);

  record.checkOut = timeStr;
  record.checkOutTimestamp = checkOutTimestamp;
  record.checkOutTime12 = timeDisplay;
  record.checkOutLocation = loc;
  record.updatedAt = checkOutTimestamp;

  const timing = computeAttendanceTiming(req.db, record, now);
  record.approvedBreakMinutes = timing.approvedBreakMinutes;
  record.totalWorkingSeconds = timing.workedSeconds;
  record.totalWorkingMinutes = timing.workedMinutes;

  appendActivityLog(req.db, {
    actor: req.user,
    action: 'SELF_CHECK_OUT',
    entityType: 'Attendance',
    entityId: record.id,
    shop: req.user.assignedShop,
    description: `${req.user.fullName} checked out at ${timeDisplay}.`,
  });
  const createdNotifs = recordAttendanceNotification(req.db, {
    employee: req.user,
    attendance: record,
    eventType: 'check-out',
  });
  await saveDb(req.db);
  dispatchNotificationEvents(req.db, createdNotifs);
  res.json({
    attendance: enrichAttendanceRecord(req.db, record, now),
    serverTime: checkOutTimestamp,
  });
});

// ================= EMPLOYEE REQUESTS (CLIENT SPEC: LEAVE / MISPUNCH / DETAIL) =================
app.get('/api/requests', requireAuth, ensureShopScope, (req, res) => {
  const shopFilter =
    req.user.role === 'md'
      ? req.query.shop
        ? String(req.query.shop).trim().toUpperCase()
        : null
      : req.user.assignedShop;

  let list = req.db.employeeRequests;
  if (req.user.role === 'worker') {
    list = list.filter((r) => r.employee === req.user.id);
  } else if (shopFilter) {
    list = list.filter((r) => r.shop === shopFilter);
  }

  const enriched = list
    .map((r) => {
      const emp = req.db.users.find((u) => u.id === r.employee);
      const rev = r.reviewedBy ? req.db.users.find((u) => u.id === r.reviewedBy) : null;
      return {
        ...r,
        employeeId: emp?.employeeId || '',
        employeeName: emp?.fullName || 'Unknown',
        jobTitle: emp?.jobTitle || '',
        reviewedByName: rev?.fullName || null,
      };
    })
    .sort((a, b) => (b.createdAt > a.createdAt ? 1 : -1));

  res.json({ requests: enriched });
});

app.post('/api/requests', requireAuth, ensureShopScope, async (req, res) => {
  const {
    employeeId: targetEmployeeId,
    requestType,
    leaveCategory,
    isHalfDay,
    punchDirection,
    requestedDate,
    endDate,
    proposedCheckIn,
    proposedCheckOut,
    proposedStatus,
    proposedChanges,
    reason,
    locationEvidence,
  } = req.body || {};

  const validTypes = [
    'Leave',
    'Mispunch',
    'Permission',
    'Week Off',
    'Shift Change',
    'Detail Change',
  ];
  if (!validTypes.includes(requestType) || !requestedDate || !reason || !String(reason).trim()) {
    return res.status(400).json({
      error:
        'requestType (Leave, Mispunch, Permission, Week Off, Shift Change, Detail Change), requestedDate, and reason are required',
    });
  }

  let targetEmp = req.user;
  if (targetEmployeeId && targetEmployeeId !== req.user.id) {
    if (req.user.role === 'worker') {
      return res.status(403).json({
        error: '403 Forbidden: Employees can submit requests only for themselves.',
      });
    }
    const found = req.db.users.find((u) => u.id === targetEmployeeId && u.role === 'worker');
    if (!found) return res.status(404).json({ error: 'Employee not found' });
    if (req.user.role === 'admin' && found.assignedShop !== req.user.assignedShop) {
      return res.status(403).json({
        error: `403 Forbidden: Cannot submit request on behalf of ${found.employeeId} in ${found.assignedShop}.`,
      });
    }
    targetEmp = found;
  }

  if (!targetEmp.assignedShop) {
    return res.status(400).json({ error: 'Employee must belong to a shop' });
  }

  const shop = findShopByKey(req.db, targetEmp.assignedShop);
  const verifiedLoc = locationEvidence ? verifyGeofence(shop, locationEvidence) : null;
  const requestCode = nextCode(req.db.employeeRequests, 'requestCode', 'REQ');

  const newReq = {
    id: `req-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 5)}`,
    requestCode,
    employee: targetEmp.id,
    shop: targetEmp.assignedShop,
    requestType,
    leaveCategory: requestType === 'Leave' ? leaveCategory || 'Casual Leave' : null,
    isHalfDay: Boolean(isHalfDay),
    punchDirection: requestType === 'Mispunch' ? punchDirection || 'OUT' : null,
    requestedDate: String(requestedDate),
    endDate: endDate ? String(endDate) : String(requestedDate),
    proposedCheckIn: proposedCheckIn ? String(proposedCheckIn).trim() : '',
    proposedCheckOut: proposedCheckOut ? String(proposedCheckOut).trim() : '',
    proposedStatus:
      proposedStatus ||
      (requestType === 'Leave' || requestType === 'Week Off' ? 'Leave' : 'Present'),
    proposedChanges: proposedChanges || null,
    reason: String(reason).trim(),
    locationEvidence: verifiedLoc,
    status: 'Pending',
    reviewedBy: null,
    reviewedAt: null,
    adminRemarks: '',
    createdAt: new Date().toISOString(),
    isDemoData: false,
  };

  req.db.employeeRequests.unshift(newReq);
  appendActivityLog(req.db, {
    actor: req.user,
    action: 'REQUEST_SUBMITTED',
    entityType: 'EmployeeRequest',
    entityId: newReq.requestCode,
    shop: newReq.shop,
    description: `${req.user.fullName} submitted ${requestType} request ${requestCode} for ${targetEmp.fullName}.`,
  });
  await saveDb(req.db);

  res.status(201).json({ request: newReq });
});

// Admin (own shop) or MD (any shop) can edit, approve, or reject EmployeeRequest; auto-applies to Attendance / User
app.patch(
  '/api/requests/:id',
  requireAuth,
  authorize('md', 'admin'),
  ensureShopScope,
  async (req, res) => {
    const empReq = req.db.employeeRequests.find((r) => r.id === req.params.id);
    if (!empReq) return res.status(404).json({ error: 'EmployeeRequest not found' });

    if (req.user.role === 'admin' && empReq.shop !== req.user.assignedShop) {
      return res.status(403).json({
        error: `403 Forbidden: Shop Admin (${req.user.assignedShop}) cannot edit/approve request ${empReq.requestCode} from ${empReq.shop}.`,
      });
    }

    const {
      status,
      requestedDate,
      endDate,
      proposedCheckIn,
      proposedCheckOut,
      proposedStatus,
      proposedChanges,
      adminRemarks,
    } = req.body || {};

    if (requestedDate !== undefined) empReq.requestedDate = String(requestedDate);
    if (endDate !== undefined) empReq.endDate = String(endDate);
    if (proposedCheckIn !== undefined) empReq.proposedCheckIn = String(proposedCheckIn).trim();
    if (proposedCheckOut !== undefined) empReq.proposedCheckOut = String(proposedCheckOut).trim();
    if (proposedStatus !== undefined) empReq.proposedStatus = proposedStatus;
    if (proposedChanges !== undefined) empReq.proposedChanges = proposedChanges;
    if (adminRemarks !== undefined) empReq.adminRemarks = String(adminRemarks).trim();

    if (status !== undefined) {
      if (!['Pending', 'Approved', 'Rejected', 'Edited'].includes(status)) {
        return res.status(400).json({ error: 'Invalid request status' });
      }
      empReq.status = status;
      empReq.reviewedBy = req.user.id;
      empReq.reviewedAt = new Date().toISOString();
    }

    const targetEmp = req.db.users.find((u) => u.id === empReq.employee);

    // Auto-apply changes when Approved
    if (empReq.status === 'Approved' && targetEmp) {
      if (empReq.requestType === 'Mispunch' || empReq.requestType === 'Shift Change') {
        let att = req.db.attendances.find(
          (a) => a.employee === targetEmp.id && a.date === empReq.requestedDate
        );
        if (att) {
          att.status = empReq.proposedStatus || 'Present';
          if (empReq.proposedCheckIn) {
            att.checkIn = empReq.proposedCheckIn;
            att.checkInTimestamp = istDateTimeToIso(att.date, att.checkIn);
            att.checkInTime12 = formatIstTime12(att.checkIn, false);
          }
          if (empReq.proposedCheckOut) {
            att.checkOut = empReq.proposedCheckOut;
            att.checkOutTimestamp = istDateTimeToIso(att.date, att.checkOut);
            att.checkOutTime12 = formatIstTime12(att.checkOut, false);
          }
          delete att.totalWorkingSeconds;
          delete att.totalWorkingMinutes;
          att.notes = `${empReq.requestType} approved (${empReq.requestCode})${
            empReq.adminRemarks ? `: ${empReq.adminRemarks}` : ''
          }`;
          att.markedBy = req.user.id;
          att.updatedAt = new Date().toISOString();
        } else {
          const checkIn = empReq.proposedCheckIn || '09:30';
          const checkOut = empReq.proposedCheckOut || '18:30';
          req.db.attendances.push({
            id: `att-${targetEmp.id}-${empReq.requestedDate}`,
            employee: targetEmp.id,
            shop: empReq.shop,
            date: empReq.requestedDate,
            dateObj: new Date(`${empReq.requestedDate}T00:00:00.000Z`).toISOString(),
            status: empReq.proposedStatus || 'Present',
            checkIn,
            checkInTimestamp: istDateTimeToIso(empReq.requestedDate, checkIn),
            checkInTime12: formatIstTime12(checkIn, false),
            checkOut,
            checkOutTimestamp: istDateTimeToIso(empReq.requestedDate, checkOut),
            checkOutTime12: formatIstTime12(checkOut, false),
            notes: `${empReq.requestType} approved (${empReq.requestCode})`,
            markedBy: req.user.id,
            checkInLocation: empReq.locationEvidence || null,
            checkOutLocation: null,
            updatedAt: new Date().toISOString(),
            isDemoData: false,
          });
        }
      } else if (empReq.requestType === 'Leave' || empReq.requestType === 'Week Off') {
        const start = new Date(`${empReq.requestedDate}T00:00:00Z`);
        const end = new Date(`${empReq.endDate || empReq.requestedDate}T00:00:00Z`);
        const noteText =
          empReq.requestType === 'Week Off'
            ? `Approved Week Off (${empReq.requestCode})`
            : `Approved ${empReq.leaveCategory || 'Leave'} (${empReq.requestCode})`;
        for (let d = new Date(start); d <= end; d.setUTCDate(d.getUTCDate() + 1)) {
          const dStr = d.toISOString().slice(0, 10);
          let att = req.db.attendances.find(
            (a) => a.employee === targetEmp.id && a.date === dStr
          );
          if (att) {
            att.status = 'Leave';
            att.checkIn = '';
            att.checkOut = '';
            att.notes = noteText;
            att.markedBy = req.user.id;
            att.updatedAt = new Date().toISOString();
          } else {
            req.db.attendances.push({
              id: `att-${targetEmp.id}-${dStr}`,
              employee: targetEmp.id,
              shop: empReq.shop,
              date: dStr,
              dateObj: `${dStr}T00:00:00.000Z`,
              status: 'Leave',
              checkIn: '',
              checkOut: '',
              notes: noteText,
              markedBy: req.user.id,
              checkInLocation: null,
              checkOutLocation: null,
              updatedAt: new Date().toISOString(),
              isDemoData: false,
            });
          }
        }
      } else if (empReq.requestType === 'Detail Change' && empReq.proposedChanges) {
        const allowedKeys = ['fullName', 'phone', 'address', 'emergencyContact', 'dob'];
        for (const k of allowedKeys) {
          if (empReq.proposedChanges[k] !== undefined && empReq.proposedChanges[k] !== '') {
            targetEmp[k] = String(empReq.proposedChanges[k]).trim();
          }
        }
      }
    }

    appendActivityLog(req.db, {
      actor: req.user,
      action: empReq.status === 'Approved' ? 'REQUEST_APPROVED' : empReq.status === 'Rejected' ? 'REQUEST_REJECTED' : 'REQUEST_EDITED',
      entityType: 'EmployeeRequest',
      entityId: empReq.requestCode,
      shop: empReq.shop,
      description: `${req.user.fullName} marked ${empReq.requestCode} (${empReq.requestType}) as ${empReq.status}${
        empReq.status === 'Approved' ? ' and auto-applied update' : ''
      }.`,
    });
    await saveDb(req.db);

    res.json({ request: empReq });
  }
);

// Cancel pending EmployeeRequest (worker can cancel own Pending request; MD/Admin within scope)
app.delete('/api/requests/:id', requireAuth, ensureShopScope, async (req, res) => {
  const idx = req.db.employeeRequests.findIndex((r) => r.id === req.params.id);
  if (idx === -1) return res.status(404).json({ error: 'Request not found' });
  const empReq = req.db.employeeRequests[idx];

  if (req.user.role === 'worker') {
    if (empReq.employee !== req.user.id) {
      return res.status(403).json({ error: '403 Forbidden: Cannot cancel another employee request.' });
    }
    if (empReq.status !== 'Pending') {
      return res.status(400).json({ error: 'Only Pending requests can be cancelled.' });
    }
  } else if (req.user.role === 'admin' && empReq.shop !== req.user.assignedShop) {
    return res.status(403).json({ error: '403 Forbidden: Cross-shop request access denied.' });
  }

  const [removed] = req.db.employeeRequests.splice(idx, 1);
  appendActivityLog(req.db, {
    actor: req.user,
    action: 'REQUEST_CANCELLED',
    entityType: 'EmployeeRequest',
    entityId: removed.requestCode,
    shop: removed.shop,
    description: `${req.user.fullName} cancelled ${removed.requestType} request ${removed.requestCode}.`,
  });
  await saveDb(req.db);
  res.json({ cancelled: true, id: removed.id });
});

// ================= TASKS =================
app.get('/api/tasks', requireAuth, ensureShopScope, (req, res) => {
  const shopFilter =
    req.user.role === 'md'
      ? req.query.shop
        ? String(req.query.shop).trim().toUpperCase()
        : null
      : req.user.assignedShop;

  let tasks = req.db.tasks;
  if (req.user.role === 'worker') {
    tasks = tasks.filter((t) => t.assignedTo === req.user.id);
  } else if (shopFilter) {
    tasks = tasks.filter((t) => t.shop === shopFilter);
  }

  const enriched = tasks.map((t) => {
    const assignee = req.db.users.find((u) => u.id === t.assignedTo);
    const assigner = req.db.users.find((u) => u.id === t.assignedBy);
    return {
      ...t,
      assigneeName: assignee?.fullName || 'Unassigned',
      assigneeEmployeeId: assignee?.employeeId || '',
      assignedByName: assigner?.fullName || 'Admin',
    };
  });

  res.json({ tasks: enriched });
});

app.post(
  '/api/tasks',
  requireAuth,
  authorize('md', 'admin'),
  ensureShopScope,
  async (req, res) => {
    const { title, description, assignedTo, priority, dueDate } = req.body || {};
    if (!title || !assignedTo) {
      return res.status(400).json({ error: 'title and assignedTo are required' });
    }
    const worker = req.db.users.find((u) => u.id === assignedTo && u.role === 'worker');
    if (!worker) return res.status(404).json({ error: 'Assigned employee not found' });

    if (req.user.role === 'admin' && worker.assignedShop !== req.user.assignedShop) {
      return res.status(403).json({
        error: `403 Forbidden: Cannot assign tasks to ${worker.employeeId} in ${worker.assignedShop}.`,
      });
    }

    const taskCode = nextCode(req.db.tasks, 'taskCode', 'TSK');
    const newTask = {
      id: `task-${Date.now().toString(36)}`,
      taskCode,
      title: String(title).trim(),
      description: description ? String(description).trim() : '',
      assignedTo: worker.id,
      assignedBy: req.user.id,
      shop: worker.assignedShop, // Auto-derived from assigned worker's shop
      priority: ['Low', 'Medium', 'High', 'Urgent'].includes(priority) ? priority : 'Medium',
      status: 'Pending',
      dueDate: dueDate || getLocalDateString(2),
      completedAt: null,
      progressNotes: '',
      createdAt: new Date().toISOString(),
      isDemoData: false,
    };

    req.db.tasks.unshift(newTask);
    appendActivityLog(req.db, {
      actor: req.user,
      action: 'TASK_ASSIGNED',
      entityType: 'Task',
      entityId: newTask.taskCode,
      shop: newTask.shop,
      description: `${req.user.fullName} assigned ${taskCode} to ${worker.fullName} (${worker.assignedShop}).`,
    });
    await saveDb(req.db);

    res.status(201).json({ task: newTask });
  }
);

app.patch('/api/tasks/:id', requireAuth, ensureShopScope, async (req, res) => {
  const task = req.db.tasks.find((t) => t.id === req.params.id);
  if (!task) return res.status(404).json({ error: 'Task not found' });

  if (req.user.role === 'admin' && task.shop !== req.user.assignedShop) {
    return res.status(403).json({
      error: `403 Forbidden: Cannot edit tasks belonging to ${task.shop}.`,
    });
  }

  if (req.user.role === 'worker') {
    if (task.assignedTo !== req.user.id) {
      return res.status(403).json({
        error: '403 Forbidden: Employees can only update status/progressNotes of their own assigned tasks.',
      });
    }
    const { status, progressNotes } = req.body || {};
    if (
      req.body?.title !== undefined ||
      req.body?.assignedTo !== undefined ||
      req.body?.priority !== undefined
    ) {
      return res.status(403).json({
        error: '403 Forbidden: Employees cannot reassign or modify task definitions.',
      });
    }
    if (status && ['Pending', 'In Progress', 'Completed'].includes(status)) {
      task.status = status;
      task.completedAt = status === 'Completed' ? new Date().toISOString() : null;
    }
    if (progressNotes !== undefined) {
      task.progressNotes = String(progressNotes).trim();
    }
  } else {
    const { title, description, priority, status, dueDate, progressNotes, assignedTo } =
      req.body || {};
    if (title !== undefined) task.title = String(title).trim();
    if (description !== undefined) task.description = String(description).trim();
    if (priority && ['Low', 'Medium', 'High', 'Urgent'].includes(priority)) {
      task.priority = priority;
    }
    if (dueDate !== undefined) task.dueDate = String(dueDate);
    if (progressNotes !== undefined) task.progressNotes = String(progressNotes).trim();
    if (assignedTo !== undefined) {
      const worker = req.db.users.find((u) => u.id === assignedTo && u.role === 'worker');
      if (!worker) return res.status(404).json({ error: 'Assignee not found' });
      if (req.user.role === 'admin' && worker.assignedShop !== req.user.assignedShop) {
        return res.status(403).json({ error: '403 Forbidden: Cross-shop task reassignment blocked.' });
      }
      task.assignedTo = worker.id;
      task.shop = worker.assignedShop;
    }
    if (status && ['Pending', 'In Progress', 'Completed'].includes(status)) {
      task.status = status;
      task.completedAt = status === 'Completed' ? new Date().toISOString() : null;
    }
  }

  appendActivityLog(req.db, {
    actor: req.user,
    action: 'TASK_UPDATED',
    entityType: 'Task',
    entityId: task.taskCode,
    shop: task.shop,
    description: `${req.user.fullName} updated ${task.taskCode} -> ${task.status}.`,
  });
  await saveDb(req.db);

  res.json({ task });
});

app.delete(
  '/api/tasks/:id',
  requireAuth,
  authorize('md', 'admin'),
  ensureShopScope,
  async (req, res) => {
    const idx = req.db.tasks.findIndex((t) => t.id === req.params.id);
    if (idx === -1) return res.status(404).json({ error: 'Task not found' });
    const task = req.db.tasks[idx];
    if (req.user.role === 'admin' && task.shop !== req.user.assignedShop) {
      return res.status(403).json({ error: '403 Forbidden: Cannot delete another shop task.' });
    }
    req.db.tasks.splice(idx, 1);
    appendActivityLog(req.db, {
      actor: req.user,
      action: 'TASK_DELETED',
      entityType: 'Task',
      entityId: task.taskCode,
      shop: task.shop,
      description: `${req.user.fullName} deleted ${task.taskCode}.`,
    });
    await saveDb(req.db);
    res.json({ deletedId: task.id });
  }
);

// ================= ANNOUNCEMENTS =================
app.get('/api/announcements', requireAuth, (req, res) => {
  let list = req.db.announcements.filter((a) => a.isActive);
  if (req.user.role === 'admin') {
    list = list.filter(
      (a) =>
        (a.targetShop === null || a.targetShop === req.user.assignedShop) &&
        ['all', 'admins'].includes(a.audience)
    );
  } else if (req.user.role === 'worker') {
    list = list.filter(
      (a) =>
        (a.targetShop === null || a.targetShop === req.user.assignedShop) &&
        ['all', 'workers'].includes(a.audience)
    );
  }
  res.json({ announcements: list });
});

app.post('/api/announcements', requireAuth, authorize('md', 'admin'), async (req, res) => {
  const { title, message, audience, targetShop, priority, expiresAt } = req.body || {};
  if (!title || !message) {
    return res.status(400).json({ error: 'title and message are required' });
  }

  let resolvedTargetShop = targetShop ? String(targetShop).trim().toUpperCase() : null;
  let resolvedAudience = ['all', 'admins', 'workers'].includes(audience) ? audience : 'all';

  if (req.user.role === 'admin') {
    if (resolvedTargetShop && resolvedTargetShop !== req.user.assignedShop) {
      return res.status(403).json({
        error: `403 Forbidden: Shop Admin can only post announcements to ${req.user.assignedShop}.`,
      });
    }
    resolvedTargetShop = req.user.assignedShop;
    resolvedAudience = 'workers';
  }

  const newAnn = {
    id: `ann-${Date.now().toString(36)}`,
    title: String(title).trim(),
    message: String(message).trim(),
    audience: resolvedAudience,
    targetShop: resolvedTargetShop,
    priority: ['Normal', 'Important', 'Urgent'].includes(priority) ? priority : 'Normal',
    createdBy: req.user.id,
    createdByName: req.user.fullName,
    expiresAt: expiresAt || getLocalDateString(14),
    isActive: true,
    createdAt: new Date().toISOString(),
    isDemoData: false,
  };

  req.db.announcements.unshift(newAnn);
  appendActivityLog(req.db, {
    actor: req.user,
    action: 'ANNOUNCEMENT_PUBLISHED',
    entityType: 'Announcement',
    entityId: newAnn.id,
    shop: newAnn.targetShop,
    description: `${req.user.fullName} published announcement "${newAnn.title}".`,
  });
  await saveDb(req.db);
  res.status(201).json({ announcement: newAnn });
});

app.patch('/api/announcements/:id/deactivate', requireAuth, authorize('md', 'admin'), async (req, res) => {
  const ann = req.db.announcements.find((a) => a.id === req.params.id);
  if (!ann) return res.status(404).json({ error: 'Announcement not found' });
  if (req.user.role === 'admin' && ann.targetShop !== req.user.assignedShop) {
    return res.status(403).json({ error: '403 Forbidden: Cannot remove another shop announcement.' });
  }
  ann.isActive = false;
  await saveDb(req.db);
  res.json({ announcement: ann });
});

// ================= ACTIVITY LOGS (AUDIT TRAIL) =================
app.get(
  '/api/activity-logs',
  requireAuth,
  authorize('md', 'admin'),
  ensureShopScope,
  (req, res) => {
    const shopFilter =
      req.user.role === 'md'
        ? req.query.shop
          ? String(req.query.shop).trim().toUpperCase()
          : null
        : req.user.assignedShop;

    let logs = req.db.activityLogs;
    if (shopFilter) {
      logs = logs.filter((l) => l.shop === shopFilter);
    }
    res.json({ logs: logs.slice(0, 100) });
  }
);

// ================= REPORTS & EXPORTS (PDF + EXCEL) =================
app.get('/api/reports/org', requireAuth, authorize('md'), (req, res) => {
  const month = String(req.query.month || getLocalDateString(0).slice(0, 7));
  const report = buildOrganizationMonthlyReport(req.db, month);
  res.json(report);
});

app.get('/api/reports/org/excel', requireAuth, authorize('md'), async (req, res) => {
  const month = String(req.query.month || getLocalDateString(0).slice(0, 7));
  const report = buildOrganizationMonthlyReport(req.db, month);
  const buffer = await buildOrganizationWorkbookBuffer(report);

  appendActivityLog(req.db, {
    actor: req.user,
    action: 'REPORT_EXPORTED',
    entityType: 'Report',
    entityId: `ORG-XLSX-${report.month}`,
    shop: null,
    description: `${req.user.fullName} downloaded Complete Organization Excel (.xlsx) for ${report.month}.`,
  });
  await saveDb(req.db);

  res.setHeader(
    'Content-Type',
    'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
  );
  res.setHeader(
    'Content-Disposition',
    `attachment; filename="Unique_HRMS_Organization_Report_${report.month}.xlsx"`
  );
  res.send(buffer);
});

app.get(
  '/api/reports/shop/:shopCode',
  requireAuth,
  authorize('md', 'admin'),
  ensureShopScope,
  (req, res) => {
    const targetShop =
      req.user.role === 'admin' ? req.user.assignedShop : req.params.shopCode;
    const month = String(req.query.month || getLocalDateString(0).slice(0, 7));
    const report = buildShopMonthlyReport(req.db, targetShop, month);
    if (!report) return res.status(404).json({ error: 'Shop not found' });
    res.json(report);
  }
);

app.get(
  '/api/reports/shop/:shopCode/excel',
  requireAuth,
  authorize('md', 'admin'),
  ensureShopScope,
  async (req, res) => {
    const targetShop =
      req.user.role === 'admin' ? req.user.assignedShop : req.params.shopCode;
    const month = String(req.query.month || getLocalDateString(0).slice(0, 7));
    const report = buildShopMonthlyReport(req.db, targetShop, month);
    if (!report) return res.status(404).json({ error: 'Shop not found' });

    const buffer = await buildShopWorkbookBuffer(report);
    appendActivityLog(req.db, {
      actor: req.user,
      action: 'REPORT_EXPORTED',
      entityType: 'Report',
      entityId: `${report.shop.shopCode}-XLSX-${report.month}`,
      shop: report.shop.shopCode,
      description: `${req.user.fullName} downloaded ${report.shop.shopCode} Excel (.xlsx) for ${report.month}.`,
    });
    await saveDb(req.db);

    res.setHeader(
      'Content-Type',
      'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
    );
    res.setHeader(
      'Content-Disposition',
      `attachment; filename="Unique_HRMS_${report.shop.shopCode}_Report_${report.month}.xlsx"`
    );
    res.send(buffer);
  }
);

app.post('/api/reports/log-pdf', requireAuth, authorize('md', 'admin'), ensureShopScope, async (req, res) => {
  const { scope, shopCode, month } = req.body || {};
  if (scope === 'org' && req.user.role !== 'md') {
    return res.status(403).json({ error: '403 Forbidden: Only Owner (MD) can export Organization PDF.' });
  }
  appendActivityLog(req.db, {
    actor: req.user,
    action: 'REPORT_EXPORTED',
    entityType: 'Report',
    entityId: `${scope === 'org' ? 'ORG' : shopCode || req.user.assignedShop}-PDF-${month}`,
    shop: scope === 'org' ? null : shopCode || req.user.assignedShop,
    description: `${req.user.fullName} downloaded ${scope === 'org' ? 'Complete Organization' : shopCode || req.user.assignedShop} PDF report (${month}).`,
  });
  await saveDb(req.db);
  res.json({ logged: true });
});

// ================= ORG HIERARCHY TREE & PAYROLL =================
app.get('/api/org/hierarchy', requireAuth, authorize('md'), (req, res) => {
  const dateStr = String(req.query.date || getLocalDateString(0));
  res.json(buildOrgHierarchyTree(req.db, dateStr));
});

app.get('/api/payroll', requireAuth, ensureShopScope, (req, res) => {
  const monthStr = String(req.query.month || getLocalDateString(0).slice(0, 7));
  if (req.user.role === 'worker') {
    return res.json(
      buildMonthlyPayroll(req.db, { employeeId: req.user.id, monthStr })
    );
  }
  const shopCode =
    req.user.role === 'md'
      ? req.query.shop
        ? String(req.query.shop).trim().toUpperCase()
        : null
      : req.user.assignedShop;
  res.json(buildMonthlyPayroll(req.db, { shopCode, monthStr }));
});

// Quick Attendance Link / QR Check-In by Employee Code + Password or PIN (with 5-attempt lockout)
app.post('/api/attendance/qr-checkin', authLimiter, async (req, res) => {
  const { employeeCode, password, pin, shopCode, location } = req.body || {};
  const secret = pin ? String(pin).trim() : String(password || '');
  if (!employeeCode || !secret) {
    return res.status(400).json({ error: 'Employee Code and password or PIN are required' });
  }
  const db = await loadDb();
  const codeLower = String(employeeCode).trim().toLowerCase();
  const user = db.users.find(
    (u) =>
      u.role === 'worker' &&
      (u.employeeId.toLowerCase() === codeLower || u.email.toLowerCase() === codeLower)
  );
  if (!user) {
    return res.status(401).json({ error: 'Invalid Employee Code or credentials' });
  }
  if (user.lockedUntil && Date.now() < new Date(user.lockedUntil).getTime()) {
    return res.status(423).json({ error: 'Account locked due to wrong attempts. Try again later.' });
  }

  const valid = pin
    ? verifyPassword(secret, user.pinHash)
    : verifyPassword(secret, user.passwordHash);
  if (!valid) {
    user.failedAttempts = (user.failedAttempts || 0) + 1;
    if (user.failedAttempts >= MAX_FAILED_ATTEMPTS) {
      user.lockedUntil = new Date(Date.now() + LOCKOUT_DURATION_MS).toISOString();
    }
    await saveDb(db);
    return res.status(user.lockedUntil ? 423 : 401).json({
      error: user.lockedUntil
        ? 'Too many wrong attempts. Account locked for 15 minutes.'
        : 'Invalid Employee Code or credentials',
    });
  }

  user.failedAttempts = 0;
  user.lockedUntil = null;
  if (user.status !== 'Active') {
    return res.status(403).json({ error: '403 Forbidden: Account is Inactive' });
  }
  if (shopCode && String(shopCode).trim().toUpperCase() !== user.assignedShop) {
    return res.status(403).json({
      error: `403 Forbidden: ${user.employeeId} belongs to ${user.assignedShop}, not ${shopCode}.`,
    });
  }

  const shop = findShopByKey(db, user.assignedShop);
  const dateStr = getLocalDateString(0);
  const now = new Date();
  const timeStr = formatIstTime24(now, false);
  const timeDisplay = formatIstTime12(now, true);
  const nowIso = now.toISOString();
  const loc = verifyGeofence(shop, location);

  let record = db.attendances.find((a) => a.employee === user.id && a.date === dateStr);
  if (record && (record.checkIn || record.checkInTimestamp) && (record.checkOut || record.checkOutTimestamp)) {
    const inDisp = formatIstTime12(record.checkInTimestamp || record.checkIn, true);
    const outDisp = formatIstTime12(record.checkOutTimestamp || record.checkOut, true);
    return res.status(409).json({
      error: `Already checked in (${inDisp}) and checked out (${outDisp}) today.`,
    });
  }

  let mode = 'check-in';
  if (record && (record.checkIn || record.checkInTimestamp) && !record.checkOut && !record.checkOutTimestamp) {
    mode = 'check-out';
    record.checkOut = timeStr;
    record.checkOutTimestamp = nowIso;
    record.checkOutTime12 = timeDisplay;
    record.checkOutLocation = loc;
    record.updatedAt = nowIso;
    const timing = computeAttendanceTiming(db, record, now);
    record.approvedBreakMinutes = timing.approvedBreakMinutes;
    record.totalWorkingSeconds = timing.workedSeconds;
    record.totalWorkingMinutes = timing.workedMinutes;
  } else if (record) {
    const shiftMeta = getEmployeeShiftMeta(db, user.id);
    const nowIstSecs = parseTimeToSeconds(formatIstTime24(now, true)) ?? 0;
    const shiftStartSecs = parseTimeToSeconds(shiftMeta.startTime) ?? 9 * 3600;
    record.status = nowIstSecs > shiftStartSecs + shiftMeta.graceMinutes * 60 ? 'Late' : 'Present';
    record.checkIn = timeStr;
    record.checkInTimestamp = nowIso;
    record.checkInTime12 = timeDisplay;
    record.checkInLocation = loc;
    record.markedBy = user.id;
    record.updatedAt = nowIso;
  } else {
    const shiftMeta = getEmployeeShiftMeta(db, user.id);
    const nowIstSecs = parseTimeToSeconds(formatIstTime24(now, true)) ?? 0;
    const shiftStartSecs = parseTimeToSeconds(shiftMeta.startTime) ?? 9 * 3600;
    const isLate = nowIstSecs > shiftStartSecs + shiftMeta.graceMinutes * 60;
    record = {
      id: `att-${user.id}-${dateStr}`,
      employee: user.id,
      shop: user.assignedShop,
      date: dateStr,
      dateObj: new Date(`${dateStr}T00:00:00.000Z`).toISOString(),
      status: isLate ? 'Late' : 'Present',
      checkIn: timeStr,
      checkInTimestamp: nowIso,
      checkInTime12: timeDisplay,
      checkOut: '',
      checkOutTimestamp: null,
      checkOutTime12: '',
      notes: 'Quick QR / WhatsApp Link Attendance',
      markedBy: user.id,
      checkInLocation: loc,
      checkOutLocation: null,
      updatedAt: nowIso,
      isDemoData: false,
    };
    db.attendances.push(record);
  }

  appendActivityLog(db, {
    actor: user,
    action: mode === 'check-in' ? 'QR_CHECK_IN' : 'QR_CHECK_OUT',
    entityType: 'Attendance',
    entityId: record.id,
    shop: user.assignedShop,
    description: `${user.fullName} (${user.employeeId}) completed Quick Link ${mode} at ${timeDisplay}.`,
  });
  const createdNotifs = recordAttendanceNotification(db, {
    employee: user,
    attendance: record,
    eventType: mode,
  });
  await saveDb(db);
  dispatchNotificationEvents(db, createdNotifs);

  res.json({
    mode,
    employeeName: user.fullName,
    employeeId: user.employeeId,
    shopCode: user.assignedShop,
    attendance: enrichAttendanceRecord(db, record, now),
    serverTime: nowIso,
  });
});

registerHrRoutes(app);
registerNotificationRoutes(app, { requireAuth, loadDb, saveDb });

// Serve production frontend if built (local standalone mode only; Vercel CDN serves client/dist)
const clientDistPath = path.resolve(__dirname, '../../client/dist');
if (!process.env.VERCEL && fs.existsSync(clientDistPath)) {
  app.use(express.static(clientDistPath));
  app.get('*', (req, res, next) => {
    if (req.path.startsWith('/api')) return next();
    res.sendFile(path.join(clientDistPath, 'index.html'));
  });
}

if (!process.env.VERCEL && process.argv[1] && path.resolve(process.argv[1]) === path.resolve(__filename_path())) {
  app.listen(PORT, () => {
    console.log(`Unique HRMS API server running on http://localhost:${PORT}`);
  });
}

function __filename_path() {
  return fileURLToPath(import.meta.url);
}
