import pg from 'pg';

const { Pool } = pg;

let poolInstance = null;
let schemaReady = false;

export function getPostgresUrl() {
  return process.env.DATABASE_URL || process.env.POSTGRES_URL || '';
}

export function getPool() {
  const connectionString = getPostgresUrl();
  if (!connectionString) return null;
  if (!poolInstance) {
    const isLocal =
      connectionString.includes('localhost') || connectionString.includes('127.0.0.1');
    poolInstance = new Pool({
      connectionString,
      ssl: isLocal ? false : { rejectUnauthorized: false },
      max: 5,
    });
  }
  return poolInstance;
}

export async function ensurePostgresSchema(pool) {
  if (schemaReady) return;
  await pool.query(`
    CREATE TABLE IF NOT EXISTS shops (
      id TEXT PRIMARY KEY,
      shop_code TEXT UNIQUE NOT NULL,
      data JSONB NOT NULL
    );

    CREATE TABLE IF NOT EXISTS users (
      id TEXT PRIMARY KEY,
      employee_id TEXT UNIQUE NOT NULL,
      email TEXT UNIQUE NOT NULL,
      role TEXT NOT NULL,
      assigned_shop TEXT,
      status TEXT NOT NULL,
      data JSONB NOT NULL
    );

    CREATE UNIQUE INDEX IF NOT EXISTS unique_active_admin_per_shop
      ON users (assigned_shop)
      WHERE role = 'admin' AND status = 'Active';

    CREATE TABLE IF NOT EXISTS attendances (
      id TEXT PRIMARY KEY,
      employee TEXT NOT NULL,
      shop TEXT NOT NULL,
      date TEXT NOT NULL,
      data JSONB NOT NULL,
      UNIQUE (employee, date)
    );

    CREATE TABLE IF NOT EXISTS employee_requests (
      id TEXT PRIMARY KEY,
      request_code TEXT UNIQUE NOT NULL,
      employee TEXT NOT NULL,
      shop TEXT NOT NULL,
      status TEXT NOT NULL,
      data JSONB NOT NULL
    );

    CREATE TABLE IF NOT EXISTS tasks (
      id TEXT PRIMARY KEY,
      task_code TEXT UNIQUE NOT NULL,
      assigned_to TEXT NOT NULL,
      shop TEXT NOT NULL,
      status TEXT NOT NULL,
      data JSONB NOT NULL
    );

    CREATE TABLE IF NOT EXISTS announcements (
      id TEXT PRIMARY KEY,
      target_shop TEXT,
      is_active BOOLEAN NOT NULL,
      data JSONB NOT NULL
    );

    CREATE TABLE IF NOT EXISTS activity_logs (
      id TEXT PRIMARY KEY,
      shop TEXT,
      created_at TIMESTAMPTZ NOT NULL,
      data JSONB NOT NULL
    );

    CREATE TABLE IF NOT EXISTS hr_collections (
      key TEXT PRIMARY KEY,
      data JSONB NOT NULL
    );

    CREATE TABLE IF NOT EXISTS notifications (
      id TEXT PRIMARY KEY,
      recipient_user_id TEXT NOT NULL,
      recipient_role TEXT NOT NULL,
      shop TEXT,
      event_type TEXT NOT NULL,
      attendance_id TEXT,
      is_read BOOLEAN NOT NULL DEFAULT FALSE,
      created_at TIMESTAMPTZ NOT NULL,
      data JSONB NOT NULL
    );

    CREATE UNIQUE INDEX IF NOT EXISTS unique_notif_recipient_event
      ON notifications (recipient_user_id, attendance_id, event_type);
  `);
  schemaReady = true;
}

const HR_COLLECTION_KEYS = [
  'departments',
  'shifts',
  'shiftAssignments',
  'jobPostings',
  'candidates',
  'onboardingRecords',
  'performanceReviews',
  'documents',
  'rolePermissions',
  'holidays',
];

export async function loadDbFromPostgres(pool) {
  await ensurePostgresSchema(pool);
  const [shopsRes, usersRes, attRes, reqRes, tasksRes, annRes, logsRes, hrRes, notifRes] =
    await Promise.all([
      pool.query('SELECT data FROM shops ORDER BY shop_code ASC'),
      pool.query('SELECT data FROM users'),
      pool.query('SELECT data FROM attendances'),
      pool.query('SELECT data FROM employee_requests'),
      pool.query('SELECT data FROM tasks'),
      pool.query('SELECT data FROM announcements'),
      pool.query('SELECT data FROM activity_logs ORDER BY created_at DESC LIMIT 500'),
      pool.query('SELECT key, data FROM hr_collections'),
      pool.query('SELECT data FROM notifications ORDER BY created_at DESC LIMIT 500'),
    ]);

  if (shopsRes.rows.length === 0) {
    return null;
  }

  const extra = {};
  for (const row of hrRes.rows) {
    extra[row.key] = row.data;
  }

  return {
    schemaVersion: 'apex-hrms-v2',
    shops: shopsRes.rows.map((r) => r.data),
    users: usersRes.rows.map((r) => r.data),
    attendances: attRes.rows.map((r) => r.data),
    employeeRequests: reqRes.rows.map((r) => r.data),
    tasks: tasksRes.rows.map((r) => r.data),
    announcements: annRes.rows.map((r) => r.data),
    activityLogs: logsRes.rows.map((r) => r.data),
    notifications: notifRes.rows.map((r) => r.data),
    ...extra,
  };
}

export async function saveDbToPostgres(pool, db) {
  await ensurePostgresSchema(pool);
  const client = await pool.connect();
  try {
    await client.query('BEGIN');

    // Sync each collection cleanly inside transaction
    await client.query('DELETE FROM shops');
    for (const s of db.shops) {
      await client.query(
        'INSERT INTO shops (id, shop_code, data) VALUES ($1, $2, $3::jsonb)',
        [s.id, s.shopCode, JSON.stringify(s)]
      );
    }

    await client.query('DELETE FROM users');
    for (const u of db.users) {
      await client.query(
        'INSERT INTO users (id, employee_id, email, role, assigned_shop, status, data) VALUES ($1, $2, $3, $4, $5, $6, $7::jsonb)',
        [u.id, u.employeeId, u.email.toLowerCase(), u.role, u.assignedShop, u.status, JSON.stringify(u)]
      );
    }

    await client.query('DELETE FROM attendances');
    for (const a of db.attendances) {
      await client.query(
        'INSERT INTO attendances (id, employee, shop, date, data) VALUES ($1, $2, $3, $4, $5::jsonb)',
        [a.id, a.employee, a.shop, a.date, JSON.stringify(a)]
      );
    }

    await client.query('DELETE FROM employee_requests');
    for (const r of db.employeeRequests) {
      await client.query(
        'INSERT INTO employee_requests (id, request_code, employee, shop, status, data) VALUES ($1, $2, $3, $4, $5, $6::jsonb)',
        [r.id, r.requestCode, r.employee, r.shop, r.status, JSON.stringify(r)]
      );
    }

    await client.query('DELETE FROM tasks');
    for (const t of db.tasks) {
      await client.query(
        'INSERT INTO tasks (id, task_code, assigned_to, shop, status, data) VALUES ($1, $2, $3, $4, $5, $6::jsonb)',
        [t.id, t.taskCode, t.assignedTo, t.shop, t.status, JSON.stringify(t)]
      );
    }

    await client.query('DELETE FROM announcements');
    for (const an of db.announcements) {
      await client.query(
        'INSERT INTO announcements (id, target_shop, is_active, data) VALUES ($1, $2, $3, $4::jsonb)',
        [an.id, an.targetShop, Boolean(an.isActive), JSON.stringify(an)]
      );
    }

    await client.query('DELETE FROM activity_logs');
    for (const log of db.activityLogs.slice(0, 500)) {
      await client.query(
        'INSERT INTO activity_logs (id, shop, created_at, data) VALUES ($1, $2, $3, $4::jsonb)',
        [log.id, log.shop, log.createdAt || new Date().toISOString(), JSON.stringify(log)]
      );
    }

    await client.query('DELETE FROM notifications');
    for (const notif of (db.notifications || []).slice(0, 500)) {
      await client.query(
        `INSERT INTO notifications (id, recipient_user_id, recipient_role, shop, event_type, attendance_id, is_read, created_at, data)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9::jsonb)
         ON CONFLICT (recipient_user_id, attendance_id, event_type) DO NOTHING`,
        [
          notif.id,
          notif.recipientUserId,
          notif.recipientRole,
          notif.shopCode || null,
          notif.eventType,
          notif.attendanceId || null,
          Boolean(notif.isRead),
          notif.createdAt || new Date().toISOString(),
          JSON.stringify(notif),
        ]
      );
    }

    for (const key of HR_COLLECTION_KEYS) {
      if (db[key] !== undefined) {
        await client.query(
          `INSERT INTO hr_collections (key, data) VALUES ($1, $2::jsonb)
           ON CONFLICT (key) DO UPDATE SET data = EXCLUDED.data`,
          [key, JSON.stringify(db[key])]
        );
      }
    }

    await client.query('COMMIT');
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }
}
