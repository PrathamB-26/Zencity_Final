/**
 * ============================================================================
 * ZENCITY: DISPOSABLE POSTGRESQL LIFECYCLE & INTEGRITY TEST SUITE
 * ============================================================================
 * Exercises fresh empty database creation, sequential migration execution,
 * schema/view creation, seed idempotency, constraint enforcement, transaction
 * atomicity, and clean teardown on a real, temporary PostgreSQL database.
 * ============================================================================
 */

const { test, describe, before, after } = require('node:test');
const assert = require('node:assert/strict');
const path = require('path');
const { Pool } = require('pg');
require('dotenv').config({ path: path.join(__dirname, '..', '.env') });

const migrate = require('../scripts/migrate');
const seed = require('../scripts/seed');

const DISPOSABLE_DB_NAME = 'zencity_disposable_lifecycle_test_db';
const MIGRATIONS_DIR = path.resolve(__dirname, '..', '..', 'database', 'migrations');

describe('Phase 3: Real PostgreSQL Disposable Lifecycle & Migration Suite', () => {
  let maintenancePool = null;
  let disposablePool = null;
  let canConnectToPg = false;

  before(async () => {
    maintenancePool = new Pool({
      host: process.env.DB_HOST || 'localhost',
      port: parseInt(process.env.DB_PORT || '5432', 10),
      database: 'postgres',
      user: process.env.DB_USER || 'postgres',
      password: process.env.DB_PASSWORD || 'postgres',
      connectionTimeoutMillis: 3000,
    });

    try {
      const client = await maintenancePool.connect();
      await client.query('SELECT 1');
      client.release();
      canConnectToPg = true;
    } catch (err) {
      console.warn(`PostgreSQL maintenance connection unavailable: ${err.message}. Skipping disposable tests.`);
      canConnectToPg = false;
      return;
    }

    // Ensure any leftover previous test database is cleanly dropped
    const client = await maintenancePool.connect();
    try {
      await client.query(`DROP DATABASE IF EXISTS ${DISPOSABLE_DB_NAME} WITH (FORCE)`);
      await client.query(`CREATE DATABASE ${DISPOSABLE_DB_NAME}`);
    } finally {
      client.release();
    }

    disposablePool = new Pool({
      host: process.env.DB_HOST || 'localhost',
      port: parseInt(process.env.DB_PORT || '5432', 10),
      database: DISPOSABLE_DB_NAME,
      user: process.env.DB_USER || 'postgres',
      password: process.env.DB_PASSWORD || 'postgres',
      connectionTimeoutMillis: 3000,
      max: 5,
    });
  });

  after(async () => {
    if (disposablePool) {
      await disposablePool.end();
    }
    if (maintenancePool && canConnectToPg) {
      const client = await maintenancePool.connect();
      try {
        await client.query(`DROP DATABASE IF EXISTS ${DISPOSABLE_DB_NAME} WITH (FORCE)`);
      } catch (err) {
        // ignore teardown drop error
      } finally {
        client.release();
        await maintenancePool.end();
      }
    }
  });

  // 1. Fresh database migration execution from scratch
  test('1. Runs all versioned migrations sequentially from an empty database', async (t) => {
    if (!canConnectToPg) {
      t.skip('PostgreSQL unavailable');
      return;
    }

    const res = await migrate.runMigrations({
      pool: disposablePool,
      migrationsDir: MIGRATIONS_DIR,
    });

    const migrationFiles = migrate.getMigrationFiles(MIGRATIONS_DIR);
    assert.strictEqual(res.appliedCount, migrationFiles.length, `Must apply all ${migrationFiles.length} migrations on a fresh database`);
    assert.strictEqual(res.alreadyAppliedCount, 0, 'No migrations should have been previously applied');
    assert.strictEqual(res.totalFound, migrationFiles.length, `Should discover ${migrationFiles.length} migration files`);

    // Verify schema_migrations table tracks all discovered versions
    const client = await disposablePool.connect();
    try {
      const migRows = await client.query('SELECT version FROM schema_migrations ORDER BY id ASC');
      assert.deepStrictEqual(
        migRows.rows.map((r) => r.version),
        migrationFiles
      );
    } finally {
      client.release();
    }
  });

  // 2. Migration idempotency: running migrations again does nothing
  test('2. Migration runner is strictly idempotent on subsequent runs', async (t) => {
    if (!canConnectToPg) {
      t.skip('PostgreSQL unavailable');
      return;
    }

    const migrationFiles = migrate.getMigrationFiles(MIGRATIONS_DIR);
    const res = await migrate.runMigrations({
      pool: disposablePool,
      migrationsDir: MIGRATIONS_DIR,
    });

    assert.strictEqual(res.appliedCount, 0, 'Must apply 0 migrations on second run');
    assert.strictEqual(res.alreadyAppliedCount, migrationFiles.length, `All ${migrationFiles.length} migrations should already be recorded`);
  });

  // 3. Schema verification: all 8 core tables exist in the new database
  test('3. Fresh database contains all 8 normalized core 3NF tables', async (t) => {
    if (!canConnectToPg) {
      t.skip('PostgreSQL unavailable');
      return;
    }

    const expectedTables = [
      'departments',
      'wards',
      'users',
      'categories',
      'complaints',
      'complaint_status_history',
      'feedback',
      'notifications',
    ];

    const client = await disposablePool.connect();
    try {
      const res = await client.query(`
        SELECT table_name
        FROM information_schema.tables
        WHERE table_schema = 'public' AND table_type = 'BASE TABLE';
      `);
      const existingTables = new Set(res.rows.map((r) => r.table_name));
      for (const table of expectedTables) {
        assert.ok(existingTables.has(table), `Table ${table} must exist in fresh migrated database`);
      }
    } finally {
      client.release();
    }
  });

  // 4. Analytical views verification: all 6 views created successfully
  test('4. Fresh database contains all 6 analytical SQL views', async (t) => {
    if (!canConnectToPg) {
      t.skip('PostgreSQL unavailable');
      return;
    }

    const expectedViews = [
      'monthly_complaint_statistics',
      'department_performance',
      'ward_complaint_summary',
      'complaint_resolution_statistics',
      'category_statistics',
      'overdue_complaints',
    ];

    const client = await disposablePool.connect();
    try {
      const res = await client.query(`
        SELECT table_name
        FROM information_schema.views
        WHERE table_schema = 'public';
      `);
      const existingViews = new Set(res.rows.map((r) => r.table_name));
      for (const view of expectedViews) {
        assert.ok(existingViews.has(view), `View ${view} must exist in fresh migrated database`);
      }
    } finally {
      client.release();
    }
  });

  // 5. Database seeding on fresh database
  test('5. Seeding populates initial dataset safely and idempotently', async (t) => {
    if (!canConnectToPg) {
      t.skip('PostgreSQL unavailable');
      return;
    }

    const res1 = await seed.runSeed({ pool: disposablePool });
    assert.strictEqual(res1.success, true);
    assert.ok(typeof res1.duration === 'number');

    // Verify row counts populated
    const client = await disposablePool.connect();
    try {
      const deptCount = await client.query('SELECT COUNT(*) FROM departments');
      assert.strictEqual(parseInt(deptCount.rows[0].count, 10), 6);

      const wardCount = await client.query('SELECT COUNT(*) FROM wards');
      assert.strictEqual(parseInt(wardCount.rows[0].count, 10), 12);

      const catCount = await client.query('SELECT COUNT(*) FROM categories');
      assert.strictEqual(parseInt(catCount.rows[0].count, 10), 14);

      const userCount = await client.query('SELECT COUNT(*) FROM users');
      assert.ok(parseInt(userCount.rows[0].count, 10) >= 15);
    } finally {
      client.release();
    }

    // Re-run seed to test ON CONFLICT DO NOTHING idempotency
    const res2 = await seed.runSeed({ pool: disposablePool });
    assert.strictEqual(res2.success, true);
  });

  // 6. Analytical views execute properly on seeded data
  test('6. Analytical views execute with correct calculations on seeded data', async (t) => {
    if (!canConnectToPg) {
      t.skip('PostgreSQL unavailable');
      return;
    }

    const client = await disposablePool.connect();
    try {
      // Monthly statistics
      const monthlyRes = await client.query('SELECT * FROM monthly_complaint_statistics');
      assert.ok(monthlyRes.rows.length > 0, 'monthly_complaint_statistics must return rows');

      // Department performance
      const deptRes = await client.query('SELECT * FROM department_performance');
      assert.strictEqual(deptRes.rows.length, 6, 'department_performance must summarize all 6 departments');
      for (const row of deptRes.rows) {
        assert.ok(row.department_name, 'department_name must be present');
        assert.ok(row.resolution_rate_percentage !== undefined);
      }

      // Ward complaint summary
      const wardRes = await client.query('SELECT * FROM ward_complaint_summary');
      assert.strictEqual(wardRes.rows.length, 12, 'ward_complaint_summary must summarize all 12 wards');

      // Category statistics
      const catRes = await client.query('SELECT * FROM category_statistics');
      assert.strictEqual(catRes.rows.length, 14, 'category_statistics must summarize all 14 categories');
    } finally {
      client.release();
    }
  });

  // 7. Relational integrity & Foreign Key constraints
  test('7. Foreign key and delete constraint enforcement', async (t) => {
    if (!canConnectToPg) {
      t.skip('PostgreSQL unavailable');
      return;
    }

    const client = await disposablePool.connect();
    try {
      const userWithComp = await client.query('SELECT user_id FROM complaints LIMIT 1');
      const ownerId = userWithComp.rows[0].user_id;

      // ON DELETE RESTRICT on users: deleting a user with complaints must fail (23503)
      await assert.rejects(
        async () => {
          await client.query('DELETE FROM users WHERE user_id = $1', [ownerId]);
        },
        (err) => err.code === '23503',
        'Deleting user who owns complaints must fail with foreign key violation 23503'
      );

      const catWithComp = await client.query('SELECT category_id FROM complaints LIMIT 1');
      const catId = catWithComp.rows[0].category_id;

      // ON DELETE RESTRICT on categories: deleting category with complaints must fail (23503)
      await assert.rejects(
        async () => {
          await client.query('DELETE FROM categories WHERE category_id = $1', [catId]);
        },
        (err) => err.code === '23503',
        'Deleting category referenced by complaints must fail with foreign key violation 23503'
      );
    } finally {
      client.release();
    }
  });

  // 8. Transaction atomicity: verified rollback on failure
  test('8. Multi-table transaction rollback preserves database consistency', async (t) => {
    if (!canConnectToPg) {
      t.skip('PostgreSQL unavailable');
      return;
    }

    const client = await disposablePool.connect();
    try {
      const citizenRes = await client.query("SELECT user_id FROM users WHERE role = 'CITIZEN' LIMIT 1");
      const citizenId = citizenRes.rows[0].user_id;

      const initialCount = parseInt(
        (await client.query('SELECT COUNT(*) FROM complaints')).rows[0].count,
        10
      );

      await client.query('BEGIN');
      await client.query(`
        INSERT INTO complaints (user_id, category_id, ward_id, title, description, priority, status)
        VALUES ($1, 1, 1, 'Transactional Test Complaint', 'Testing rollback', 'HIGH', 'SUBMITTED')
      `, [citizenId]);

      // Intentionally trigger a CHECK violation on status history
      await assert.rejects(
        async () => {
          await client.query(`
            INSERT INTO complaint_status_history (complaint_id, new_status)
            VALUES (999999, 'INVALID_STATUS')
          `);
        },
        (err) => err.code === '23514' || err.code === '23503'
      );

      await client.query('ROLLBACK');

      const afterCount = parseInt(
        (await client.query('SELECT COUNT(*) FROM complaints')).rows[0].count,
        10
      );

      assert.strictEqual(afterCount, initialCount, 'Complaint count must remain unchanged after rollback');
    } finally {
      client.release();
    }
  });
});
