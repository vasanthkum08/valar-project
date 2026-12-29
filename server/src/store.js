import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  getPool,
  getPostgresUrl,
  loadDbFromPostgres,
  saveDbToPostgres,
} from './postgres.js';
import { ensureHrModules } from './hrSeed.js';
import { createSeedDatabase } from './seed.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const IS_VERCEL = Boolean(process.env.VERCEL);
const DATA_DIR = IS_VERCEL
  ? '/tmp/apex-hrms-data'
  : path.resolve(__dirname, '../data');
const DB_PATH = path.join(DATA_DIR, 'db.json');
const UPLOADS_DIR = IS_VERCEL
  ? '/tmp/apex-hrms-uploads'
  : path.resolve(__dirname, '../uploads');

const SCHEMA_VERSION = 'apex-hrms-v2';

let cachedDb = null;

export function isPostgresConfigured() {
  return Boolean(getPostgresUrl());
}

export function ensureDirectories() {
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
  if (!fs.existsSync(UPLOADS_DIR)) {
    fs.mkdirSync(UPLOADS_DIR, { recursive: true });
  }
}

export function getUploadsDir() {
  ensureDirectories();
  return UPLOADS_DIR;
}

export async function loadDb() {
  if (cachedDb) return cachedDb;

  const pool = getPool();
  if (pool) {
    const pgDb = await loadDbFromPostgres(pool);
    if (pgDb) {
      cachedDb = ensureHrModules(pgDb);
      return cachedDb;
    }
    const fresh = createSeedDatabase();
    await saveDb(fresh);
    return fresh;
  }

  ensureDirectories();
  if (!fs.existsSync(DB_PATH)) {
    cachedDb = createSeedDatabase();
    await saveDb(cachedDb);
    return cachedDb;
  }

  try {
    const raw = fs.readFileSync(DB_PATH, 'utf-8');
    const parsed = JSON.parse(raw);
    if (
      parsed?.schemaVersion !== SCHEMA_VERSION ||
      !Array.isArray(parsed?.shops) ||
      !Array.isArray(parsed?.users) ||
      !Array.isArray(parsed?.attendances) ||
      !Array.isArray(parsed?.employeeRequests) ||
      !Array.isArray(parsed?.tasks) ||
      !Array.isArray(parsed?.announcements) ||
      !Array.isArray(parsed?.activityLogs)
    ) {
      cachedDb = createSeedDatabase();
      await saveDb(cachedDb);
      return cachedDb;
    }
    cachedDb = ensureHrModules(parsed);
    return cachedDb;
  } catch {
    cachedDb = createSeedDatabase();
    await saveDb(cachedDb);
    return cachedDb;
  }
}

export async function saveDb(db) {
  db.schemaVersion = SCHEMA_VERSION;
  cachedDb = db;

  const pool = getPool();
  if (pool) {
    await saveDbToPostgres(pool, db);
    return;
  }

  ensureDirectories();
  const tmpPath = `${DB_PATH}.tmp`;
  fs.writeFileSync(tmpPath, JSON.stringify(db, null, 2), 'utf-8');
  fs.renameSync(tmpPath, DB_PATH);
}

export async function resetDb() {
  cachedDb = null;
  const fresh = createSeedDatabase();
  await saveDb(fresh);
  return fresh;
}
