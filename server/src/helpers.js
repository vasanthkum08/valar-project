/**
 * Apex HRMS Query, Geofence, Aggregation & Audit Helpers
 */

export const IST_TIMEZONE = 'Asia/Kolkata';

const istPartsFormatter = new Intl.DateTimeFormat('en-GB', {
  timeZone: IST_TIMEZONE,
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
  hour: '2-digit',
  minute: '2-digit',
  second: '2-digit',
  hourCycle: 'h23',
});

export function getIstDateParts(dateInput = new Date()) {
  const date = dateInput instanceof Date ? dateInput : new Date(dateInput);
  const parts = istPartsFormatter.formatToParts(date);
  const map = {};
  for (const p of parts) {
    if (p.type !== 'literal') map[p.type] = p.value;
  }
  const hour = map.hour === '24' ? '00' : map.hour;
  return {
    year: map.year,
    month: map.month,
    day: map.day,
    hour,
    minute: map.minute,
    second: map.second,
  };
}

export function getLocalDateString(offsetDays = 0) {
  const target = new Date(Date.now() + offsetDays * 86400000);
  const { year, month, day } = getIstDateParts(target);
  return `${year}-${month}-${day}`;
}

export function getMonthPrefix(dateStr) {
  return String(dateStr || getLocalDateString(0)).slice(0, 7);
}

export function formatIstTime24(dateInput = new Date(), includeSeconds = false) {
  const { hour, minute, second } = getIstDateParts(dateInput);
  return includeSeconds ? `${hour}:${minute}:${second}` : `${hour}:${minute}`;
}

export function istDateTimeToIso(dateStr, timeStr) {
  if (!dateStr || !timeStr) return null;
  const match = String(timeStr).trim().match(/^(\d{1,2}):(\d{2})(?::(\d{2}))?$/);
  if (!match) return null;
  const hh = String(Number(match[1])).padStart(2, '0');
  const mm = String(Number(match[2])).padStart(2, '0');
  const ss = String(Number(match[3] || 0)).padStart(2, '0');
  const parsed = new Date(`${dateStr}T${hh}:${mm}:${ss}+05:30`);
  return Number.isNaN(parsed.getTime()) ? null : parsed.toISOString();
}

export function formatIstTime12(input, includeSeconds = true) {
  if (!input) return '';
  if (input instanceof Date || /T|\d{4}-\d{2}-\d{2}/.test(String(input))) {
    const parsed = input instanceof Date ? input : new Date(input);
    if (!Number.isNaN(parsed.getTime())) {
      const { hour, minute, second } = getIstDateParts(parsed);
      const h = Number(hour);
      const suffix = h >= 12 ? 'PM' : 'AM';
      const hour12 = h % 12 === 0 ? 12 : h % 12;
      const base = `${String(hour12).padStart(2, '0')}:${minute}`;
      return includeSeconds ? `${base}:${second} ${suffix}` : `${base} ${suffix}`;
    }
  }
  const parts = String(input).trim().split(':').map(Number);
  if (parts.length < 2 || Number.isNaN(parts[0]) || Number.isNaN(parts[1])) {
    return String(input);
  }
  const [h, m, s] = parts;
  const suffix = h >= 12 ? 'PM' : 'AM';
  const hour12 = h % 12 === 0 ? 12 : h % 12;
  const base = `${String(hour12).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
  if (includeSeconds && parts.length >= 3 && !Number.isNaN(s)) {
    return `${base}:${String(s).padStart(2, '0')} ${suffix}`;
  }
  return `${base} ${suffix}`;
}

export function parseTimeToSeconds(timeStr) {
  if (!timeStr) return null;
  const parts = String(timeStr).trim().split(':').map(Number);
  if (parts.length < 2 || Number.isNaN(parts[0]) || Number.isNaN(parts[1])) return null;
  const s = parts.length >= 3 && !Number.isNaN(parts[2]) ? parts[2] : 0;
  return parts[0] * 3600 + parts[1] * 60 + s;
}

export function getEmployeeShiftMeta(db, employeeId) {
  const assignment = (db?.shiftAssignments || []).find((a) => a.employeeId === employeeId);
  const shift = assignment ? (db?.shifts || []).find((s) => s.id === assignment.shiftId) : null;
  const startTime = shift?.startTime || '09:00';
  const endTime = shift?.endTime || '18:00';
  const graceMinutes = Number(shift?.graceMinutes ?? 15);
  const shiftBreakMinutes = Number(shift?.breakMinutes ?? 45);
  const startSecs = parseTimeToSeconds(startTime) ?? 9 * 3600;
  const endSecs = parseTimeToSeconds(endTime) ?? 18 * 3600;
  let spanSecs = endSecs - startSecs;
  if (spanSecs <= 0) spanSecs += 24 * 3600;
  const spanMinutes = Math.round(spanSecs / 60);
  const requiredWorkingMinutes = Math.max(0, spanMinutes - shiftBreakMinutes);

  return {
    shiftId: shift?.id || null,
    shiftName: shift?.name || 'General Shift',
    startTime,
    endTime,
    graceMinutes,
    shiftBreakMinutes,
    spanMinutes,
    requiredWorkingMinutes,
  };
}

export function computeAttendanceTiming(db, record, now = new Date()) {
  const shiftMeta = getEmployeeShiftMeta(db, record?.employee);
  const startIso =
    record?.checkInTimestamp ||
    (record?.date && record?.checkIn ? istDateTimeToIso(record.date, record.checkIn) : null);
  const endIso =
    record?.checkOutTimestamp ||
    (record?.date && record?.checkOut ? istDateTimeToIso(record.date, record.checkOut) : null);

  const checkInDisplay = record?.checkInTimestamp
    ? formatIstTime12(record.checkInTimestamp, true)
    : formatIstTime12(record?.checkIn, false);
  const checkOutDisplay = record?.checkOutTimestamp
    ? formatIstTime12(record.checkOutTimestamp, true)
    : formatIstTime12(record?.checkOut, false);

  if (!startIso) {
    return {
      ...shiftMeta,
      checkInDisplay,
      checkOutDisplay,
      grossSeconds: 0,
      approvedBreakMinutes: 0,
      workedSeconds: 0,
      workedMinutes: 0,
      hoursWorked: 0,
      remainingMinutes: shiftMeta.requiredWorkingMinutes,
      remainingSeconds: shiftMeta.requiredWorkingMinutes * 60,
    };
  }

  const startMs = Date.parse(startIso);
  const effectiveEndMs = endIso ? Date.parse(endIso) : now.getTime();
  const grossSeconds = Math.max(0, Math.floor((effectiveEndMs - startMs) / 1000));

  let approvedBreakMinutes = 0;
  if (
    record?.approvedBreakMinutes !== undefined &&
    record?.approvedBreakMinutes !== null &&
    !Number.isNaN(Number(record.approvedBreakMinutes))
  ) {
    approvedBreakMinutes = Math.max(0, Number(record.approvedBreakMinutes));
  } else if (grossSeconds >= 4 * 3600) {
    approvedBreakMinutes = shiftMeta.shiftBreakMinutes;
  }

  const workedSeconds = Math.max(0, grossSeconds - approvedBreakMinutes * 60);
  const workedMinutes = Math.floor(workedSeconds / 60);
  const hoursWorked = endIso ? Number((workedSeconds / 3600).toFixed(2)) : 0;
  const requiredSeconds = shiftMeta.requiredWorkingMinutes * 60;
  const remainingSeconds = Math.max(0, requiredSeconds - workedSeconds);
  const remainingMinutes = Math.max(0, shiftMeta.requiredWorkingMinutes - workedMinutes);

  return {
    ...shiftMeta,
    checkInDisplay,
    checkOutDisplay,
    grossSeconds,
    approvedBreakMinutes,
    workedSeconds,
    workedMinutes,
    hoursWorked,
    remainingMinutes,
    remainingSeconds,
  };
}

export function computeHours(checkIn, checkOut) {
  if (!checkIn || !checkOut) return 0;
  const inSecs = parseTimeToSeconds(checkIn);
  const outSecs = parseTimeToSeconds(checkOut);
  if (inSecs === null || outSecs === null) return 0;
  const diffSecs = outSecs - inSecs;
  if (diffSecs <= 0) return 0;
  return Number((diffSecs / 3600).toFixed(2));
}

export function computeRecordHours(record, db = null) {
  if (!record) return 0;
  if (
    record.totalWorkingSeconds !== undefined &&
    record.totalWorkingSeconds !== null &&
    !Number.isNaN(Number(record.totalWorkingSeconds))
  ) {
    return Number((Math.max(0, Number(record.totalWorkingSeconds)) / 3600).toFixed(2));
  }
  if (record.checkInTimestamp && record.checkOutTimestamp) {
    return computeAttendanceTiming(db, record).hoursWorked;
  }
  return computeHours(record.checkIn, record.checkOut);
}

/**
 * Haversine distance in meters between two lat/lng coordinates.
 */
export function calculateDistanceMeters(lat1, lng1, lat2, lng2) {
  if (
    [lat1, lng1, lat2, lng2].some(
      (v) => v === undefined || v === null || Number.isNaN(Number(v))
    )
  ) {
    return null;
  }
  const toRad = (deg) => (Number(deg) * Math.PI) / 180;
  const R = 6371000;
  const dLat = toRad(Number(lat2) - Number(lat1));
  const dLng = toRad(Number(lng2) - Number(lng1));
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLng / 2) ** 2;
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return Math.round(R * c);
}

export function verifyGeofence(shop, locationInput) {
  if (!locationInput || locationInput.lat === undefined || locationInput.lng === undefined) {
    return null;
  }
  const lat = Number(locationInput.lat);
  const lng = Number(locationInput.lng);
  if (Number.isNaN(lat) || Number.isNaN(lng)) return null;

  const shopLoc = shop?.location;
  const distanceMeters =
    shopLoc && shopLoc.lat !== undefined && shopLoc.lng !== undefined
      ? calculateDistanceMeters(lat, lng, shopLoc.lat, shopLoc.lng)
      : null;

  const radius = Number(shopLoc?.geofenceRadiusMeters || 150);
  const verifiedWithinShop = distanceMeters !== null ? distanceMeters <= radius : false;

  return {
    lat,
    lng,
    address: locationInput.address
      ? String(locationInput.address).trim()
      : `${lat.toFixed(4)}, ${lng.toFixed(4)}`,
    distanceMeters,
    verifiedWithinShop,
  };
}

export function findShopByKey(db, key) {
  if (!key) return null;
  const k = String(key).trim();
  return (
    db.shops.find(
      (s) =>
        s.id === k ||
        s.shopId === k ||
        s.shopCode.toUpperCase() === k.toUpperCase()
    ) || null
  );
}

export function getActiveAdminForShop(db, shopCode) {
  return (
    db.users.find(
      (u) =>
        u.role === 'admin' &&
        u.assignedShop === shopCode &&
        u.status === 'Active'
    ) || null
  );
}

export function syncShopWorkersReportingAdmin(db, shopCode) {
  const activeAdmin = getActiveAdminForShop(db, shopCode);
  const shop = findShopByKey(db, shopCode);
  if (shop) {
    shop.assignedAdmin = activeAdmin ? activeAdmin.id : null;
  }
  db.users.forEach((u) => {
    if (u.role === 'worker' && u.assignedShop === shopCode) {
      u.reportingAdmin = activeAdmin ? activeAdmin.id : null;
    }
  });
  return activeAdmin;
}

export function appendActivityLog(
  db,
  { actor, action, entityType, entityId, shop = null, description, metadata = {} }
) {
  const log = {
    id: `log-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`,
    actor: actor?.id || 'system',
    actorName: actor?.fullName || 'System',
    actorRole: actor?.role || 'system',
    action,
    entityType,
    entityId: entityId || null,
    shop,
    description,
    metadata,
    createdAt: new Date().toISOString(),
    isDemoData: false,
  };
  db.activityLogs.unshift(log);
  return log;
}

export function nextCode(items, field, prefix) {
  let maxNum = 0;
  for (const item of items) {
    const val = String(item[field] || '');
    const m = val.match(new RegExp(`^${prefix}-(\\d+)$`, 'i'));
    if (m) {
      const n = Number(m[1]);
      if (n > maxNum) maxNum = n;
    }
  }
  return `${prefix}-${String(maxNum + 1).padStart(4, '0')}`;
}

export function computeShopAggregates(db, shop, dateStr) {
  const todayStr = dateStr || getLocalDateString(0);
  const workers = db.users.filter(
    (u) => u.role === 'worker' && u.assignedShop === shop.shopCode
  );
  const activeWorkers = workers.filter((w) => w.status === 'Active');
  const inactiveWorkers = workers.filter((w) => w.status !== 'Active');

  const dayAtt = db.attendances.filter(
    (a) => a.shop === shop.shopCode && a.date === todayStr
  );
  const presentToday = dayAtt.filter((a) =>
    ['Present', 'Late', 'Half Day'].includes(a.status)
  ).length;
  const absentToday = dayAtt.filter((a) => a.status === 'Absent').length;
  const leaveToday = dayAtt.filter((a) => a.status === 'Leave').length;
  const mispunchesToday = dayAtt.filter(
    (a) => ['Present', 'Late', 'Half Day'].includes(a.status) && (!a.checkIn || !a.checkOut)
  ).length;

  const shopTasks = db.tasks.filter((t) => t.shop === shop.shopCode);
  const tasksDone = shopTasks.filter((t) => t.status === 'Completed').length;
  const tasksActive = shopTasks.filter((t) => t.status === 'In Progress').length;
  const tasksPending = shopTasks.filter((t) => t.status === 'Pending').length;

  const pendingRequests = db.employeeRequests.filter(
    (r) => r.shop === shop.shopCode && r.status === 'Pending'
  ).length;

  const admin = getActiveAdminForShop(db, shop.shopCode);

  return {
    totalWorkers: workers.length,
    activeWorkers: activeWorkers.length,
    inactiveWorkers: inactiveWorkers.length,
    presentToday,
    absentToday,
    leaveToday,
    mispunchesToday,
    tasksTotal: shopTasks.length,
    tasksDone,
    tasksActive,
    tasksPending,
    pendingRequests,
    admin: admin
      ? {
          id: admin.id,
          employeeId: admin.employeeId,
          fullName: admin.fullName,
          email: admin.email,
          phone: admin.phone,
          status: admin.status,
        }
      : null,
  };
}

export function buildShopMonthlyReport(db, shopCode, monthStr) {
  const shop = findShopByKey(db, shopCode);
  if (!shop) return null;

  const targetMonth = getMonthPrefix(monthStr);
  const admin = getActiveAdminForShop(db, shop.shopCode);
  const workers = db.users.filter(
    (u) => u.role === 'worker' && u.assignedShop === shop.shopCode
  );
  const monthAtt = db.attendances.filter(
    (a) => a.shop === shop.shopCode && String(a.date).startsWith(targetMonth)
  );
  const shopTasks = db.tasks.filter((t) => t.shop === shop.shopCode);
  const shopReqs = db.employeeRequests.filter((r) => r.shop === shop.shopCode);

  let totalPresent = 0;
  let totalLate = 0;
  let totalHalfDay = 0;
  let totalLeave = 0;
  let totalAbsent = 0;
  let totalHours = 0;
  let mispunches = 0;

  const roster = workers.map((w) => {
    const wAtt = monthAtt.filter((a) => a.employee === w.id);
    const pCount = wAtt.filter((a) => a.status === 'Present').length;
    const lCount = wAtt.filter((a) => a.status === 'Late').length;
    const hCount = wAtt.filter((a) => a.status === 'Half Day').length;
    const lvCount = wAtt.filter((a) => a.status === 'Leave').length;
    const aCount = wAtt.filter((a) => a.status === 'Absent').length;
    const wHours = wAtt.reduce((sum, a) => sum + computeHours(a.checkIn, a.checkOut), 0);
    const wMispunch = wAtt.filter(
      (a) => ['Present', 'Late', 'Half Day'].includes(a.status) && (!a.checkIn || !a.checkOut)
    ).length;

    totalPresent += pCount;
    totalLate += lCount;
    totalHalfDay += hCount;
    totalLeave += lvCount;
    totalAbsent += aCount;
    totalHours += wHours;
    mispunches += wMispunch;

    const wTasks = shopTasks.filter((t) => t.assignedTo === w.id);

    return {
      id: w.id,
      employeeId: w.employeeId,
      fullName: w.fullName,
      email: w.email,
      jobTitle: w.jobTitle,
      department: w.department,
      status: w.status,
      present: pCount,
      late: lCount,
      halfDay: hCount,
      leave: lvCount,
      absent: aCount,
      mispunches: wMispunch,
      hoursWorked: Number(wHours.toFixed(2)),
      tasksAssigned: wTasks.length,
      tasksDone: wTasks.filter((t) => t.status === 'Completed').length,
    };
  });

  const tasksSummary = {
    total: shopTasks.length,
    completed: shopTasks.filter((t) => t.status === 'Completed').length,
    inProgress: shopTasks.filter((t) => t.status === 'In Progress').length,
    pending: shopTasks.filter((t) => t.status === 'Pending').length,
  };

  return {
    month: targetMonth,
    generatedAt: new Date().toISOString(),
    shop,
    admin: admin
      ? {
          id: admin.id,
          employeeId: admin.employeeId,
          fullName: admin.fullName,
          email: admin.email,
          phone: admin.phone,
        }
      : null,
    summary: {
      totalWorkers: workers.length,
      activeWorkers: workers.filter((w) => w.status === 'Active').length,
      inactiveWorkers: workers.filter((w) => w.status !== 'Active').length,
      totalPresent,
      totalLate,
      totalHalfDay,
      totalLeave,
      totalAbsent,
      mispunches,
      totalHours: Number(totalHours.toFixed(2)),
      pendingRequests: shopReqs.filter((r) => r.status === 'Pending').length,
      tasks: tasksSummary,
    },
    roster,
    tasks: shopTasks.map((t) => {
      const assignee = workers.find((w) => w.id === t.assignedTo);
      return {
        ...t,
        assigneeName: assignee?.fullName || 'Unassigned',
        assigneeEmployeeId: assignee?.employeeId || '',
      };
    }),
  };
}

export function buildOrganizationMonthlyReport(db, monthStr) {
  const targetMonth = getMonthPrefix(monthStr);
  const shopReports = db.shops.map((s) => buildShopMonthlyReport(db, s.shopCode, targetMonth));

  const totals = shopReports.reduce(
    (acc, rep) => {
      acc.totalShops += 1;
      if (rep.shop.status === 'Active') acc.activeShops += 1;
      if (rep.admin) acc.activeAdmins += 1;
      acc.totalWorkers += rep.summary.totalWorkers;
      acc.activeWorkers += rep.summary.activeWorkers;
      acc.inactiveWorkers += rep.summary.inactiveWorkers;
      acc.totalPresent += rep.summary.totalPresent;
      acc.totalLate += rep.summary.totalLate;
      acc.totalHalfDay += rep.summary.totalHalfDay;
      acc.totalLeave += rep.summary.totalLeave;
      acc.totalAbsent += rep.summary.totalAbsent;
      acc.mispunches += rep.summary.mispunches;
      acc.totalHours = Number((acc.totalHours + rep.summary.totalHours).toFixed(2));
      acc.pendingRequests += rep.summary.pendingRequests;
      acc.tasks.total += rep.summary.tasks.total;
      acc.tasks.completed += rep.summary.tasks.completed;
      acc.tasks.inProgress += rep.summary.tasks.inProgress;
      acc.tasks.pending += rep.summary.tasks.pending;
      return acc;
    },
    {
      totalShops: 0,
      activeShops: 0,
      activeAdmins: 0,
      totalWorkers: 0,
      activeWorkers: 0,
      inactiveWorkers: 0,
      totalPresent: 0,
      totalLate: 0,
      totalHalfDay: 0,
      totalLeave: 0,
      totalAbsent: 0,
      mispunches: 0,
      totalHours: 0,
      pendingRequests: 0,
      tasks: { total: 0, completed: 0, inProgress: 0, pending: 0 },
    }
  );

  // Department breakdown
  const deptMap = new Map();
  db.users
    .filter((u) => u.role === 'worker')
    .forEach((u) => {
      const dept = u.department || 'Retail Operations';
      const entry = deptMap.get(dept) || { department: dept, total: 0, active: 0 };
      entry.total += 1;
      if (u.status === 'Active') entry.active += 1;
      deptMap.set(dept, entry);
    });

  const md = db.users.find((u) => u.role === 'md');

  return {
    month: targetMonth,
    generatedAt: new Date().toISOString(),
    md: md
      ? {
          id: md.id,
          employeeId: md.employeeId,
          fullName: md.fullName,
          email: md.email,
        }
      : null,
    summary: totals,
    departmentBreakdown: Array.from(deptMap.values()),
    shopDistribution: shopReports.map((r) => ({
      shopCode: r.shop.shopCode,
      shopName: r.shop.shopName,
      city: r.shop.city,
      status: r.shop.status,
      adminName: r.admin?.fullName || 'Unassigned',
      adminEmail: r.admin?.email || '-',
      totalWorkers: r.summary.totalWorkers,
      activeWorkers: r.summary.activeWorkers,
      totalPresent: r.summary.totalPresent,
      totalLate: r.summary.totalLate,
      totalLeave: r.summary.totalLeave,
      totalAbsent: r.summary.totalAbsent,
      tasksDone: r.summary.tasks.completed,
      tasksTotal: r.summary.tasks.total,
      pendingRequests: r.summary.pendingRequests,
    })),
    employeesRoster: shopReports.flatMap((r) =>
      r.roster.map((w) => ({ ...w, shopCode: r.shop.shopCode, shopName: r.shop.shopName }))
    ),
    tasks: shopReports.flatMap((r) =>
      r.tasks.map((t) => ({ ...t, shopName: r.shop.shopName }))
    ),
  };
}

export function buildOrgHierarchyTree(db, dateStr) {
  const targetDate = dateStr || getLocalDateString(0);
  const md = db.users.find((u) => u.role === 'md');
  const dayAtt = db.attendances.filter((a) => a.date === targetDate);
  const attMap = new Map(dayAtt.map((a) => [a.employee, a]));

  return {
    date: targetDate,
    md: md
      ? {
          id: md.id,
          employeeId: md.employeeId,
          fullName: md.fullName,
          email: md.email,
          jobTitle: md.jobTitle,
        }
      : null,
    shops: db.shops.map((shop) => {
      const admin = getActiveAdminForShop(db, shop.shopCode);
      const workers = db.users
        .filter((u) => u.role === 'worker' && u.assignedShop === shop.shopCode)
        .map((w) => {
          const att = attMap.get(w.id);
          return {
            id: w.id,
            employeeId: w.employeeId,
            fullName: w.fullName,
            jobTitle: w.jobTitle,
            department: w.department,
            status: w.status,
            todayStatus: w.status !== 'Active' ? 'Inactive' : att?.status || 'Unmarked',
            checkIn: att?.checkIn || '',
            checkOut: att?.checkOut || '',
          };
        });
      return {
        shopCode: shop.shopCode,
        shopName: shop.shopName,
        city: shop.city,
        status: shop.status,
        admin: admin
          ? {
              id: admin.id,
              employeeId: admin.employeeId,
              fullName: admin.fullName,
              email: admin.email,
            }
          : null,
        workers,
      };
    }),
  };
}

export function buildMonthlyPayroll(db, { shopCode = null, employeeId = null, monthStr = null }) {
  const targetMonth = getMonthPrefix(monthStr);
  let users = db.users.filter((u) => u.role === 'worker');
  if (employeeId) {
    users = users.filter((u) => u.id === employeeId);
  } else if (shopCode) {
    users = users.filter((u) => u.assignedShop === shopCode);
  }

  const monthAtt = db.attendances.filter((a) => String(a.date).startsWith(targetMonth));

  const slips = users.map((u) => {
    const baseSalary = Number(u.salary || 30000);
    const basicPay = Math.round(baseSalary * 0.5);
    const hra = Math.round(baseSalary * 0.25);
    const specialAllowance = baseSalary - basicPay - hra;

    const uAtt = monthAtt.filter((a) => a.employee === u.id);
    const present = uAtt.filter((a) => a.status === 'Present').length;
    const late = uAtt.filter((a) => a.status === 'Late').length;
    const halfDay = uAtt.filter((a) => a.status === 'Half Day').length;
    const leave = uAtt.filter((a) => a.status === 'Leave').length;
    const absent = uAtt.filter((a) => a.status === 'Absent').length;
    const hoursWorked = Number(
      uAtt.reduce((sum, a) => sum + computeHours(a.checkIn, a.checkOut), 0).toFixed(2)
    );

    const perDay = baseSalary / 30;
    const lopDays = absent + halfDay * 0.5;
    const lopDeduction = Math.round(lopDays * perDay);
    const latePenalty = Math.round(late * 150);
    const totalDeductions = lopDeduction + latePenalty;
    const netPay = Math.max(0, baseSalary - totalDeductions);

    const shop = findShopByKey(db, u.assignedShop);
    return {
      employee: u.id,
      employeeId: u.employeeId,
      fullName: u.fullName,
      email: u.email,
      jobTitle: u.jobTitle,
      department: u.department,
      shopCode: u.assignedShop,
      shopName: shop?.shopName || '',
      month: targetMonth,
      status: u.status,
      baseSalary,
      basicPay,
      hra,
      specialAllowance,
      present,
      late,
      halfDay,
      leave,
      absent,
      hoursWorked,
      lopDeduction,
      latePenalty,
      totalDeductions,
      netPay,
    };
  });

  const totals = slips.reduce(
    (acc, s) => {
      acc.totalGross += s.baseSalary;
      acc.totalDeductions += s.totalDeductions;
      acc.totalNet += s.netPay;
      return acc;
    },
    { totalGross: 0, totalDeductions: 0, totalNet: 0 }
  );

  return { month: targetMonth, count: slips.length, totals, slips };
}

