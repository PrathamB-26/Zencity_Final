const { Pool } = require('pg');
const fs = require('fs');
const path = require('path');
const localEnvPath = path.join(__dirname, '..', '.env');
if (fs.existsSync(localEnvPath)) {
  require('dotenv').config({ path: localEnvPath });
} else {
  require('dotenv').config();
}

const rawDbPort = parseInt(process.env.DB_PORT, 10);
const dbPort = !Number.isNaN(rawDbPort) && rawDbPort > 0 && rawDbPort <= 65535 ? rawDbPort : 5432;

const pool = new Pool({
  host: process.env.DB_HOST || 'localhost',
  port: dbPort,
  database: process.env.DB_NAME || 'zencity_db',
  user: process.env.DB_USER || 'postgres',
  password: process.env.DB_PASSWORD || 'postgres',
  max: parseInt(process.env.DB_POOL_MAX || '20', 10),
  idleTimeoutMillis: parseInt(process.env.DB_IDLE_TIMEOUT_MS || '30000', 10),
  connectionTimeoutMillis: parseInt(process.env.DB_CONN_TIMEOUT_MS || '3000', 10),
});

// Unhandled error listener for idle clients in pool
pool.on('error', (err) => {
  console.error('⚠️ Unexpected error on idle PostgreSQL client pool:', err.message || err);
});

// PostgreSQL is the only data store. This flag only drives /health and the 503 guard;
// queries always go to the pool, so a database that comes back is used immediately.
let isPostgresAvailable = false;
let lastCheckAt = 0;
let inflightCheck = null;
const RECHECK_INTERVAL_MS = 5000;

// Concurrent callers share one in-flight probe, so requests arriving during startup
// wait for the first result instead of seeing "unavailable".
function checkDatabaseConnection(force = false) {
  if (inflightCheck) return inflightCheck;
  if (!force && lastCheckAt && Date.now() - lastCheckAt < RECHECK_INTERVAL_MS) {
    return Promise.resolve(isPostgresAvailable);
  }
  const wasAvailable = isPostgresAvailable;
  const firstCheck = lastCheckAt === 0;
  inflightCheck = pool.query('SELECT 1')
    .then(() => {
      if (!wasAvailable) console.log('✅ PostgreSQL connected successfully to', process.env.DB_NAME || 'zencity_db');
      isPostgresAvailable = true;
    })
    .catch((err) => {
      if (wasAvailable || firstCheck) console.error(`🚨 PostgreSQL connection unavailable (${err.message}).`);
      isPostgresAvailable = false;
    })
    .then(() => {
      lastCheckAt = Date.now();
      inflightCheck = null;
      return isPostgresAvailable;
    });
  return inflightCheck;
}

// Answers 503 on /api routes while the database is unreachable (re-checked at most every 5 s).
async function databaseGuard(req, res, next) {
  if (isPostgresAvailable || (await checkDatabaseConnection())) {
    return next();
  }
  return res.status(503).json({
    success: false,
    message: 'Database service is unavailable. Please try again shortly.',
  });
}

// Initial check
checkDatabaseConnection(true);

module.exports = {
  pool,
  query: async (text, params) => {
    try {
      const result = await pool.query(text, params);
      isPostgresAvailable = true;
      return result;
    } catch (err) {
      // Connection-level failures (not SQL errors) mark the database as down for the guard
      if (!err.code || err.code === 'ECONNREFUSED' || err.code === '57P01') isPostgresAvailable = false;
      throw err;
    }
  },
  getClient: () => pool.connect(),
  closePool: async () => {
    if (pool) {
      await pool.end();
    }
  },
  checkDatabaseConnection,
  isPostgresAvailable: () => isPostgresAvailable,
  databaseGuard,
  _setPostgresAvailableForTesting: (val) => {
    isPostgresAvailable = val;
    lastCheckAt = Date.now();
  },
};
