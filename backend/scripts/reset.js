/**
 * ============================================================================
 * ZENCITY: DATABASE RESET RUNNER (GUARDED TEARDOWN)
 * ============================================================================
 * Drops all analytical views, tables, and migration tracking records.
 * STRICTLY PROTECTED against accidental production execution.
 * ============================================================================
 */

const fs = require('fs');
const path = require('path');
const { Pool } = require('pg');
require('dotenv').config({ path: path.join(__dirname, '..', '.env') });

const RESET_SQL_PATH = path.resolve(__dirname, '..', '..', 'database', 'reset.sql');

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
 * Executes reset.sql with strict environment safety guardrails.
 */
async function runReset({ pool = null, resetFilePath = RESET_SQL_PATH, force = false } = {}) {
  const isProduction = process.env.NODE_ENV === 'production';
  const confirmCode = process.env.CONFIRM_DESTRUCTIVE_RESET;

  if (isProduction && confirmCode !== 'yes_destroy_production_database' && !force) {
    throw new Error(
      'FATAL DESTRUCTIVE ACTION ABORTED: Refusing to reset database in production mode. ' +
      'To force reset, specify CONFIRM_DESTRUCTIVE_RESET=yes_destroy_production_database.'
    );
  }

  if (!fs.existsSync(resetFilePath)) {
    throw new Error(`Reset SQL file not found at: ${resetFilePath}`);
  }

  const activePool = getPool(pool);
  const client = await activePool.connect();

  try {
    const resetSql = fs.readFileSync(resetFilePath, 'utf8');
    console.log(`[RESET] Executing guarded database reset from ${path.basename(resetFilePath)}...`);
    const start = Date.now();
    await client.query(resetSql);
    const duration = Date.now() - start;
    console.log(`[RESET] Database teardown completed successfully in ${duration}ms.`);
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
      console.log('Initiating guarded ZenCity database reset...');
      const res = await runReset();
      console.log(`✅ Database reset complete (${res.duration}ms). Ready for clean migrations.`);
    } catch (err) {
      console.error(`❌ Reset aborted: ${err.message}`);
      process.exit(1);
    }
  })();
}

module.exports = {
  runReset,
  RESET_SQL_PATH,
};
