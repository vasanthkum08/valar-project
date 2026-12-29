import { computeRecordHours, formatIstTime12 } from './helpers.js';

/**
 * In-memory SSE subscriber map keyed by userId for instant real-time pushes.
 */
const subscribers = new Map();

export function formatTime12h(time24) {
  return formatIstTime12(time24, true);
}

export function getUserNotifications(db, user) {
  const list = Array.isArray(db.notifications) ? db.notifications : [];
  return list
    .filter((n) => {
      if (n.recipientUserId !== user.id) return false;
      if (user.role === 'admin' && n.shopCode !== user.assignedShop) return false;
      return true;
    })
    .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
}

export function countUnreadNotifications(db, user) {
  return getUserNotifications(db, user).filter((n) => !n.isRead).length;
}

/**
 * Create deduplicated check-in / check-out notifications for the employee's
 * shop HR Manager(s) and all active MD / Super Admins.
 * Mutates db.notifications in memory; caller persists via saveDb and then calls
 * dispatchNotificationEvents(created).
 */
export function recordAttendanceNotification(db, { employee, attendance, eventType }) {
  if (!employee || !attendance || !['check-in', 'check-out'].includes(eventType)) {
    return [];
  }
  if (!Array.isArray(db.notifications)) {
    db.notifications = [];
  }

  const rawTime =
    eventType === 'check-in'
      ? attendance.checkInTimestamp || attendance.checkIn
      : attendance.checkOutTimestamp || attendance.checkOut;
  if (!rawTime) return [];

  const displayTime = formatTime12h(rawTime);
  const hoursWorked =
    eventType === 'check-out'
      ? computeRecordHours(attendance, db)
      : null;

  const message =
    eventType === 'check-in'
      ? `${employee.fullName} checked in successfully at ${displayTime}.`
      : `${employee.fullName} checked out successfully at ${displayTime}.`;

  const shop = db.shops.find((s) => s.shopCode === (attendance.shop || employee.assignedShop));
  const shopCode = attendance.shop || employee.assignedShop || null;

  const recipients = db.users.filter((u) => {
    if (u.status !== 'Active' || u.id === employee.id) return false;
    if (u.role === 'md') return true;
    if (u.role === 'admin' && shopCode && u.assignedShop === shopCode) return true;
    return false;
  });

  const created = [];
  const createdAt = new Date().toISOString();

  for (const recipient of recipients) {
    const duplicate = db.notifications.some(
      (n) =>
        n.recipientUserId === recipient.id &&
        n.attendanceId === attendance.id &&
        n.eventType === eventType
    );
    if (duplicate) continue;

    const notif = {
      id: `notif-${attendance.id}-${eventType}-${recipient.id}`,
      recipientUserId: recipient.id,
      recipientRole: recipient.role,
      employeeUserId: employee.id,
      employeeName: employee.fullName,
      employeeCode: employee.employeeId,
      department: employee.department || 'Operations',
      shopCode,
      shopName: shop?.shopName || employee.shopName || shopCode || '',
      attendanceId: attendance.id,
      eventType,
      date: attendance.date,
      time: displayTime,
      time24: rawTime,
      hoursWorked,
      attendanceStatus: attendance.status || 'Present',
      message,
      isRead: false,
      readAt: null,
      createdAt,
    };

    db.notifications.unshift(notif);
    created.push(notif);
  }

  if (db.notifications.length > 500) {
    db.notifications = db.notifications.slice(0, 500);
  }

  return created;
}

export function emitNotificationEvent(userId, eventName, payload) {
  const userStreams = subscribers.get(userId);
  if (!userStreams || userStreams.size === 0) return;

  const serialized = `event: ${eventName}\ndata: ${JSON.stringify(payload)}\n\n`;
  for (const res of userStreams) {
    try {
      res.write(serialized);
    } catch {
      userStreams.delete(res);
    }
  }
}

export function dispatchNotificationEvents(db, createdNotifications) {
  if (!Array.isArray(createdNotifications) || createdNotifications.length === 0) return;

  for (const notif of createdNotifications) {
    const recipient = db.users.find((u) => u.id === notif.recipientUserId);
    const unreadCount = recipient ? countUnreadNotifications(db, recipient) : 1;
    emitNotificationEvent(notif.recipientUserId, 'notification', {
      notification: notif,
      unreadCount,
    });
  }
}

export function attachNotificationStream(req, res, db) {
  res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
  res.setHeader('Cache-Control', 'no-cache, no-transform');
  res.setHeader('Connection', 'keep-alive');
  res.setHeader('X-Accel-Buffering', 'no');
  if (typeof res.flushHeaders === 'function') {
    res.flushHeaders();
  }

  const userId = req.user.id;
  if (!subscribers.has(userId)) {
    subscribers.set(userId, new Set());
  }
  subscribers.get(userId).add(res);

  const unreadCount = countUnreadNotifications(db, req.user);
  res.write(`event: ready\ndata: ${JSON.stringify({ unreadCount })}\n\n`);

  const keepAlive = setInterval(() => {
    try {
      res.write(': keepalive\n\n');
    } catch {
      clearInterval(keepAlive);
    }
  }, 25000);
  if (typeof keepAlive.unref === 'function') {
    keepAlive.unref();
  }

  req.on('close', () => {
    clearInterval(keepAlive);
    const set = subscribers.get(userId);
    if (set) {
      set.delete(res);
      if (set.size === 0) {
        subscribers.delete(userId);
      }
    }
  });
}

export function registerNotificationRoutes(app, { requireAuth, loadDb, saveDb }) {
  app.get('/api/notifications/stream', requireAuth, async (req, res) => {
    if (req.user.role === 'worker') {
      return res.status(403).json({
        error: '403 Forbidden: Attendance notifications are available to HR Managers and MD only',
      });
    }
    return attachNotificationStream(req, res, req.db);
  });

  app.get('/api/notifications', requireAuth, async (req, res) => {
    if (req.user.role === 'worker') {
      return res.status(403).json({
        error: '403 Forbidden: Attendance notifications are available to HR Managers and MD only',
      });
    }

    const allOwned = getUserNotifications(req.db, req.user);
    const unreadCount = allOwned.filter((n) => !n.isRead).length;

    const statusFilter = String(req.query.status || 'all').toLowerCase();
    const eventFilter = String(req.query.eventType || 'all').toLowerCase();
    const limitParam = req.query.limit ? Number(req.query.limit) : 50;
    const limit = Number.isFinite(limitParam) && limitParam > 0 ? Math.min(limitParam, 500) : 50;

    let filtered = allOwned;
    if (statusFilter === 'unread') {
      filtered = filtered.filter((n) => !n.isRead);
    } else if (statusFilter === 'read') {
      filtered = filtered.filter((n) => n.isRead);
    }
    if (eventFilter === 'check-in' || eventFilter === 'check-out') {
      filtered = filtered.filter((n) => n.eventType === eventFilter);
    }

    res.json({
      notifications: filtered.slice(0, limit),
      unreadCount,
      totalCount: allOwned.length,
    });
  });

  app.patch('/api/notifications/read-all', requireAuth, async (req, res) => {
    if (req.user.role === 'worker') {
      return res.status(403).json({ error: '403 Forbidden' });
    }

    const owned = getUserNotifications(req.db, req.user);
    const nowIso = new Date().toISOString();
    let updatedCount = 0;

    for (const notif of owned) {
      if (!notif.isRead) {
        notif.isRead = true;
        notif.readAt = nowIso;
        updatedCount += 1;
      }
    }

    if (updatedCount > 0) {
      await saveDb(req.db);
      emitNotificationEvent(req.user.id, 'sync', { unreadCount: 0 });
    }

    res.json({ updatedCount, unreadCount: 0 });
  });

  app.patch('/api/notifications/:id/read', requireAuth, async (req, res) => {
    if (req.user.role === 'worker') {
      return res.status(403).json({ error: '403 Forbidden' });
    }

    const list = Array.isArray(req.db.notifications) ? req.db.notifications : [];
    const notif = list.find(
      (n) =>
        n.id === req.params.id &&
        n.recipientUserId === req.user.id &&
        (req.user.role !== 'admin' || n.shopCode === req.user.assignedShop)
    );

    if (!notif) {
      return res.status(404).json({ error: 'Notification not found' });
    }

    if (!notif.isRead) {
      notif.isRead = true;
      notif.readAt = new Date().toISOString();
      await saveDb(req.db);
    }

    const unreadCount = countUnreadNotifications(req.db, req.user);
    emitNotificationEvent(req.user.id, 'sync', { unreadCount, notificationId: notif.id });
    res.json({ notification: notif, unreadCount });
  });
}
