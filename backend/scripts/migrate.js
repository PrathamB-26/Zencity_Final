/**
 * ============================================================================
 * ZENCITY: DATABASE MIGRATION RUNNER
 * ============================================================================
 * Versioned, transactional, and repeatable migration system.
 * Tracks executed migrations in the 'schema_migrations' table.
 * ============================================================================
 */

const fs = require('fs');
const path = require('path');
const { Pool } = require('pg');
require('dotenv').config({ path: path.join(__dirname, '..', '.env') });

const DEFAULT_MIGRATIONS_DIR = path.resolve(__dirname, '..', '..', 'database', 'migrations');

function getPool(customPool = null) {
  if (customPool) return customPool;
  return new Pool({
    host: process.env.DB_HOST || 'localhost',
    port: parseInt(process.env.DB_PORT || '5432', 10),
    database: process.env.DB_NAME || 'zencity_db',
    user: process.env.DB_USER || 'postgres',
    password: process.env.DB_PASSWORD || 'postgres',
    connectionTimeoutMillis: 3000,
  });
}

/**
 * Ensures schema_migrations tracking table exists.
 */
async function initMigrationTable(client) {
  const query = `
    CREATE TABLE IF NOT EXISTS schema_migrations (
      id SERIAL PRIMARY KEY,
      version VARCHAR(255) UNIQUE NOT NULL,
      applied_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
      execution_time_ms INTEGER NOT NULL
    );
  `;
  await client.query(query);
}

/**
 * Returns list of already-applied migration records.
 */
async function getAppliedMigrations(client) {
  await initMigrationTable(client);
  const res = await client.query('SELECT version, applied_at, execution_time_ms FROM schema_migrations ORDER BY id ASC');
  return res.rows;
}

/**
 * Discovers and sorts all SQL migration files in the migrations directory.
 */
function getMigrationFiles(migrationsDir = DEFAULT_MIGRATIONS_DIR) {
  if (!fs.existsSync(migrationsDir)) {
    return [];
  }
  return fs
    .readdirSync(migrationsDir)
    .filter((f) => f.endsWith('.sql'))
    .sort();
}

/**
 * Applies a single migration inside an isolated SQL transaction.
 */
async function applyMigration(client, filename, filepath) {
  const sqlContent = fs.readFileSync(filepath, 'utf8');
  const startTime = Date.now();

  try {
    await client.query('BEGIN');
    await client.query(sqlContent);
    const duration = Date.now() - startTime;
    await client.query(
      'INSERT INTO schema_migrations (version, execution_time_ms) VALUES ($1, $2)',
      [filename, duration]
    );
    await client.query('COMMIT');
    return { version: filename, execution_time_ms: duration, success: true };
  } catch (err) {
    try {
      await client.query('ROLLBACK');
    } catch (rbErr) {
      // rollback error suppressed
    }
    throw new Error(`Migration ${filename} failed: ${err.message}`);
  }
}

/**
 * Applies all pending migrations in alphabetical order.
 */
async function runMigrations({ pool = null, migrationsDir = DEFAULT_MIGRATIONS_DIR } = {}) {
  const activePool = getPool(pool);
  const client = await activePool.connect();

  try {
    await initMigrationTable(client);
    const appliedRows = await getAppliedMigrations(client);
    const appliedSet = new Set(appliedRows.map((r) => r.version));

    const files = getMigrationFiles(migrationsDir);
    const pending = files.filter((f) => !appliedSet.has(f));

    const applied = [];
    for (const file of pending) {
      const fullPath = path.join(migrationsDir, file);
      console.log(`[MIGRATE] Applying ${file}...`);
      const result = await applyMigration(client, file, fullPath);
      applied.push(result);
      console.log(`[MIGRATE] Successfully applied ${file} (${result.execution_time_ms}ms)`);
    }

    return {
      totalFound: files.length,
      alreadyAppliedCount: appliedRows.length,
      appliedCount: applied.length,
      applied,
    };
  } finally {
    client.release();
    if (!pool) {
      await activePool.end();
    }
  }
}

/**
 * Returns migration status for all discovered migrations.
 */
async function getMigrationStatus({ pool = null, migrationsDir = DEFAULT_MIGRATIONS_DIR } = {}) {
  const activePool = getPool(pool);
  const client = await activePool.connect();

  try {
    await initMigrationTable(client);
    const appliedRows = await getAppliedMigrations(client);
    const appliedMap = new Map(appliedRows.map((r) => [r.version, r]));
    const files = getMigrationFiles(migrationsDir);

    return files.map((file) => {
      const record = appliedMap.get(file);
      return {
        version: file,
        status: record ? 'APPLIED' : 'PENDING',
        applied_at: record ? record.applied_at : null,
        execution_time_ms: record ? record.execution_time_ms : null,
      };
    });
  } finally {
    client.release();
    if (!pool) {
      await activePool.end();
    }
  }
}

// CLI Execution entrypoint
if (require.main === module) {
  const command = process.argv[2] || 'up';

  (async () => {
    try {
      if (command === 'status') {
        const statuses = await getMigrationStatus();
        console.log('\n--- ZenCity Migration Status ---');
        console.table(
          statuses.map((s) => ({
            Version: s.version,
            Status: s.status,
            'Applied At': s.applied_at ? new Date(s.applied_at).toLocaleString() : 'N/A',
            'Duration (ms)': s.execution_time_ms ?? 'N/A',
          }))
        );
      } else if (command === 'up') {
        console.log('Running ZenCity database migrations...');
        const res = await runMigrations();
        console.log(
          `\n✅ Migrations completed. ${res.appliedCount} applied, ${res.alreadyAppliedCount} previously recorded.`
        );
      } else {
        console.error(`Unknown command "${command}". Available commands: "up", "status".`);
        process.exit(1);
      }
    } catch (err) {
      console.error(`❌ Migration error: ${err.message || err.code || String(err)}`);
      process.exit(1);
    }
  })();
}

module.exports = {
  initMigrationTable,
  getAppliedMigrations,
  getMigrationFiles,
  applyMigration,
  runMigrations,
  getMigrationStatus,
  DEFAULT_MIGRATIONS_DIR,
};
