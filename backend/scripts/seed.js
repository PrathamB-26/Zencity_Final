/**
 * ============================================================================
 * ZENCITY: DATABASE SEED RUNNER
 * ============================================================================
 * Safe, repeatable database seeding script using database/seed.sql.
 * Utilizes ON CONFLICT DO NOTHING to prevent primary key or uniqueness violations.
 * ============================================================================
 */

const fs = require('fs');
const path = require('path');
const { Pool } = require('pg');
require('dotenv').config({ path: path.join(__dirname, '..', '.env') });

const SEED_SQL_PATH = path.resolve(__dirname, '..', '..', 'database', 'seed.sql');

function getPool(customPool = null) {
  if (customPool) return customPool;
  return new Pool({
    host: process.env.DB_HOST || 'localhost',
    port: parseInt(process.env.DB_PORT || '5432', 10),
    database: process.env.DB_NAME || 'zencity_db',
    user: process.env.DB_USER || 'postgres',
    password: process.env.DB_PASSWORD || 'postgres',
    connectionTimeoutMillis: 5000,
  });
}

/**
 * Runs seed.sql against PostgreSQL database.
 */
async function runSeed({ pool = null, seedFilePath = SEED_SQL_PATH } = {}) {
  if (process.env.NODE_ENV === 'production' && process.env.ALLOW_PRODUCTION_SEED !== 'true') {
    throw new Error(
      'FATAL: Refusing to seed mock demo data into production environment. To explicitly authorize seeding in production, set ALLOW_PRODUCTION_SEED=true.'
    );
  }

  if (!fs.existsSync(seedFilePath)) {
    throw new Error(`Seed file not found at: ${seedFilePath}`);
  }

  const activePool = getPool(pool);
  const client = await activePool.connect();

  try {
    const seedSql = fs.readFileSync(seedFilePath, 'utf8');
    console.log(`[SEED] Executing seed SQL from ${path.basename(seedFilePath)} (${Math.round(seedSql.length / 1024)} KB)...`);
    const start = Date.now();
    await client.query(seedSql);
    const duration = Date.now() - start;
    console.log(`[SEED] Seed script completed successfully in ${duration}ms.`);
    return { success: true, duration };
  } finally {
    client.release();
    if (!pool) {
      await activePool.end();
    }
  }
}

// CLI Execution entrypoint
if (require.main === module) {
  (async () => {
    try {
      console.log('Starting ZenCity database seeding...');
      const res = await runSeed();
      console.log(`✅ Database successfully seeded (${res.duration}ms). Safe and idempotent.`);
    } catch (err) {
      console.error(`❌ Seeding error: ${err.message}`);
      process.exit(1);
    }
  })();
}

module.exports = {
  runSeed,
  SEED_SQL_PATH,
};
