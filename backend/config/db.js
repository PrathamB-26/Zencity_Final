const { Pool } = require('pg');
const fs = require('fs');
const path = require('path');
const { generateTrackingCode } = require('../utils/trackingCode');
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

let isPostgresAvailable = false;
let checkDone = false;

// In-memory fallback dataset for seamless offline execution
let memoryDb = null;

// PostgreSQL fills complaints.tracking_code by column default; the memory store must do it itself.
function assignTrackingCodes(complaints) {
  for (const c of complaints || []) {
    if (!c.tracking_code) c.tracking_code = generateTrackingCode();
  }
}

function loadMemorySeed() {
  if (memoryDb) return memoryDb;

  // Prefer pre-parsed JSON seed for reliability
  const jsonSeedPath = path.join(__dirname, '..', '..', 'database', 'seed.json');
  if (fs.existsSync(jsonSeedPath)) {
    try {
      memoryDb = JSON.parse(fs.readFileSync(jsonSeedPath, 'utf8'));
      assignTrackingCodes(memoryDb.complaints);
      console.log('[MemoryDB] Loaded from seed.json');
      return memoryDb;
    } catch (err) {
      console.warn('[MemoryDB] seed.json parse failed, falling back to SQL parser:', err.message);
    }
  }

  try {
    const seedPath = path.join(__dirname, '..', '..', 'database', 'seed.sql');
    if (!fs.existsSync(seedPath)) return null;
    const content = fs.readFileSync(seedPath, 'utf8');

    // Parse departments
    const departments = [];
    const deptRegex = /\((\d+),\s*'([^']+)',\s*'([^']+)'\)/g;
    let m;
    while ((m = deptRegex.exec(content)) !== null && departments.length < 6) {
      departments.push({ department_id: parseInt(m[1]), department_name: m[2], description: m[3] });
    }

    // Parse wards
    const wards = [];
    const wardRegex = /\((\d+),\s*'([^']+)',\s*'([^']+)',\s*([\d.]+),\s*([\d.]+)\)/g;
    while ((m = wardRegex.exec(content)) !== null && wards.length < 12) {
      wards.push({
        ward_id: parseInt(m[1]),
        ward_name: m[2],
        zone: m[3],
        center_latitude: parseFloat(m[4]),
        center_longitude: parseFloat(m[5]),
      });
    }

    // Parse categories
    const categories = [];
    const catRegex = /\((\d+),\s*'([^']+)',\s*'([^']+)',\s*'([^']+)',\s*(\d+),\s*(true|false)\)/g;
    while ((m = catRegex.exec(content)) !== null && categories.length < 14) {
      categories.push({
        category_id: parseInt(m[1]),
        category_name: m[2],
        category_group: m[3],
        description: m[4],
        default_department_id: parseInt(m[5]),
        is_active: m[6] === 'true',
      });
    }

    // Parse users
    const users = [];
    const userRegex = /\((\d+),\s*'([^']+)',\s*'([^']+)',\s*'([^']+)',\s*'([^']+)',\s*'([^']+)',\s*(\d+|NULL),\s*(true|false)\)/g;
    while ((m = userRegex.exec(content)) !== null) {
      users.push({
        user_id: parseInt(m[1]),
        name: m[2],
        email: m[3],
        phone: m[4],
        password_hash: m[5],
        role: m[6],
        department_id: m[7] !== 'NULL' ? parseInt(m[7]) : null,
        is_active: m[8] === 'true',
        created_at: new Date().toISOString(),
      });
    }

    // Parse complaints
    const complaints = [];
    const compRegex = /\((\d+),\s*(\d+),\s*(\d+),\s*(\d+),\s*(\d+),\s*(\d+|NULL),\s*'([^']*)',\s*'([^']*)',\s*('[^']*'|NULL),\s*'([^']*)',\s*([\d.-]+),\s*([\d.-]+),\s*'([^']*)',\s*'([^']*)',\s*'([^']*)',\s*'([^']*)',\s*('([^']*)'|NULL)\)/g;
    while ((m = compRegex.exec(content)) !== null) {
      complaints.push({
        complaint_id: parseInt(m[1]),
        user_id: parseInt(m[2]),
        category_id: parseInt(m[3]),
        department_id: parseInt(m[4]),
        ward_id: parseInt(m[5]),
        assigned_officer_id: m[6] !== 'NULL' ? parseInt(m[6]) : null,
        title: m[7],
        description: m[8],
        image: m[9] !== 'NULL' ? m[9].replace(/'/g, '') : null,
        location_text: m[10],
        latitude: parseFloat(m[11]),
        longitude: parseFloat(m[12]),
        priority: m[13],
        status: m[14],
        due_date: m[15],
        created_at: m[16],
        resolved_at: m[17] !== 'NULL' && m[18] ? m[18] : null,
      });
    }
    assignTrackingCodes(complaints);

    // Parse status history
    const history = [];
    const histRegex = /\((\d+),\s*(\d+),\s*(NULL|'[^']*'),\s*'([^']*)',\s*(\d+|NULL),\s*'([^']*)',\s*'([^']*)'\)/g;
    while ((m = histRegex.exec(content)) !== null) {
      history.push({
        history_id: parseInt(m[1]),
        complaint_id: parseInt(m[2]),
        old_status: m[3] !== 'NULL' ? m[3].replace(/'/g, '') : null,
        new_status: m[4],
        changed_by: m[5] !== 'NULL' ? parseInt(m[5]) : null,
        changed_at: m[6],
        remarks: m[7],
      });
    }

    // Parse feedback
    const feedback = [];
    const fbRegex = /\((\d+),\s*(\d+),\s*(\d+),\s*(\d+),\s*'([^']*)',\s*'([^']*)'\)/g;
    while ((m = fbRegex.exec(content)) !== null) {
      feedback.push({
        feedback_id: parseInt(m[1]),
        complaint_id: parseInt(m[2]),
        user_id: parseInt(m[3]),
        rating: parseInt(m[4]),
        comment: m[5],
        created_at: m[6],
      });
    }

    // Parse notifications
    const notifications = [];
    const notifRegex = /\((\d+),\s*(\d+),\s*(\d+),\s*'([^']*)',\s*'([^']*)',\s*(true|false),\s*'([^']*)'\)/g;
    while ((m = notifRegex.exec(content)) !== null) {
      notifications.push({
        notification_id: parseInt(m[1]),
        user_id: parseInt(m[2]),
        complaint_id: parseInt(m[3]),
        type: m[4],
        message: m[5],
        is_read: m[6] === 'true',
        created_at: m[7],
      });
    }

    memoryDb = {
      departments,
      wards,
      categories,
      users,
      complaints,
      history,
      feedback,
      notifications,
    };
    return memoryDb;
  } catch (err) {
    console.error('Error loading fallback seed store:', err.message);
    return null;
  }
}

function isMemoryFallbackAllowed() {
  if (process.env.NODE_ENV === 'production') {
    return process.env.ALLOW_IN_MEMORY_FALLBACK === 'true';
  }
  return process.env.ALLOW_IN_MEMORY_FALLBACK !== 'false';
}

async function checkDatabaseConnection(force = false) {
  if (checkDone && !force) return isPostgresAvailable;
  try {
    const client = await pool.connect();
    await client.query('SELECT 1');
    client.release();
    isPostgresAvailable = true;
    console.log('✅ PostgreSQL connected successfully to', process.env.DB_NAME || 'zencity_db');
  } catch (err) {
    isPostgresAvailable = false;
    if (process.env.NODE_ENV === 'production' && !isMemoryFallbackAllowed()) {
      console.error(
        `🚨 FATAL DATABASE ERROR: PostgreSQL connection unavailable (${err.message}). In-memory fallback is strictly disabled in production mode.`
      );
    } else {
      console.warn(`⚠️ PostgreSQL connection unavailable (${err.message}). Using local relational store fallback.`);
      loadMemorySeed();
    }
  }
  checkDone = true;
  return isPostgresAvailable;
}

function databaseGuard(req, res, next) {
  if (isPostgresAvailable) {
    res.setHeader('X-ZenCity-Data-Source', 'postgresql');
    res.setHeader('X-ZenCity-Demo-Mode', 'false');
    return next();
  }

  res.setHeader('X-ZenCity-Data-Source', 'in-memory-demo');
  res.setHeader('X-ZenCity-Demo-Mode', 'true');

  if (!isMemoryFallbackAllowed()) {
    return res.status(503).json({
      success: false,
      message: 'Database service is unavailable. In-memory fallback is disabled in production.',
    });
  }

  next();
}

// Initial check
checkDatabaseConnection();

module.exports = {
  pool,
  query: async (text, params) => {
    await checkDatabaseConnection();
    if (isPostgresAvailable) {
      return pool.query(text, params);
    }
    // Return empty rows or let fallback services handle in memory
    throw new Error('POSTGRESQL_OFFLINE');
  },
  getClient: async () => {
    await checkDatabaseConnection();
    if (isPostgresAvailable) {
      return pool.connect();
    }
    throw new Error('POSTGRESQL_OFFLINE');
  },
  closePool: async () => {
    if (pool) {
      await pool.end();
    }
  },
  checkDatabaseConnection,
  isPostgresAvailable: () => isPostgresAvailable,
  isMemoryFallbackAllowed,
  databaseGuard,
  getMemoryDb: () => {
    if (!memoryDb && isMemoryFallbackAllowed()) loadMemorySeed();
    return memoryDb;
  },
  _setPostgresAvailableForTesting: (val) => {
    isPostgresAvailable = val;
    checkDone = true;
  },
};
