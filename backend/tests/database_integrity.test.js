const { test, describe } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');

const migrate = require('../scripts/migrate');
const seed = require('../scripts/seed');

describe('Phase 3: Database Integrity, Migrations & Data Safety', () => {
  const schemaPath = path.resolve(__dirname, '..', '..', 'database', 'schema.sql');
  const resetPath = path.resolve(__dirname, '..', '..', 'database', 'reset.sql');
  const seedPath = path.resolve(__dirname, '..', '..', 'database', 'seed.sql');
  const migrationsDir = path.resolve(__dirname, '..', '..', 'database', 'migrations');

  // ==========================================================================
  // 1. Separation of Destructive Operations & Schema Safety
  // ==========================================================================
  describe('1. Schema Safety & Non-Destructive DDL', () => {
    test('schema.sql must NOT contain destructive DROP TABLE operations', () => {
      const schemaSql = fs.readFileSync(schemaPath, 'utf8');
      assert.strictEqual(
        /DROP\s+TABLE/i.test(schemaSql),
        false,
        'schema.sql must not drop tables on initialization'
      );
      assert.strictEqual(
        /DROP\s+VIEW/i.test(schemaSql),
        false,
        'schema.sql must not drop views on initialization'
      );
    });

    test('reset.sql must exist and house all explicit DROP statements', () => {
      assert.ok(fs.existsSync(resetPath), 'reset.sql must exist');
      const resetSql = fs.readFileSync(resetPath, 'utf8');
      assert.ok(/DROP\s+TABLE\s+IF\s+EXISTS\s+complaints\s+CASCADE/i.test(resetSql));
      assert.ok(/DROP\s+TABLE\s+IF\s+EXISTS\s+users\s+CASCADE/i.test(resetSql));
      assert.ok(/DROP\s+TABLE\s+IF\s+EXISTS\s+departments\s+CASCADE/i.test(resetSql));
      assert.ok(/DROP\s+TABLE\s+IF\s+EXISTS\s+schema_migrations\s+CASCADE/i.test(resetSql));
    });

    test('schema.sql creates all 8 core tables with IF NOT EXISTS', () => {
      const schemaSql = fs.readFileSync(schemaPath, 'utf8');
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

      for (const table of expectedTables) {
        const regex = new RegExp(`CREATE\\s+TABLE\\s+IF\\s+NOT\\s+EXISTS\\s+${table}`, 'i');
        assert.ok(regex.test(schemaSql), `Missing CREATE TABLE IF NOT EXISTS for ${table}`);
      }
    });

    test('schema.sql creates all performance indexes with IF NOT EXISTS', () => {
      const schemaSql = fs.readFileSync(schemaPath, 'utf8');
      const expectedIndexes = [
        'idx_complaints_status',
        'idx_complaints_priority',
        'idx_complaints_category_id',
        'idx_complaints_department_id',
        'idx_complaints_ward_id',
        'idx_complaints_user_id',
        'idx_complaints_officer_id',
        'idx_complaints_created_at',
        'idx_complaints_coordinates',
        'idx_history_complaint_id',
        'idx_notifications_user_read',
      ];

      for (const idx of expectedIndexes) {
        const regex = new RegExp(`CREATE\\s+INDEX\\s+IF\\s+NOT\\s+EXISTS\\s+${idx}`, 'i');
        assert.ok(regex.test(schemaSql), `Missing CREATE INDEX IF NOT EXISTS for ${idx}`);
      }
    });
  });

  // ==========================================================================
  // 2. Database Constraints & Foreign Key Rules
  // ==========================================================================
  describe('2. Check Constraints & Foreign Key Integrity', () => {
    const schemaSql = fs.readFileSync(schemaPath, 'utf8');

    test('enforces check_resolved_after_created constraint on complaints', () => {
      assert.ok(
        /CONSTRAINT\s+check_resolved_after_created\s+CHECK\s*\(\s*resolved_at\s+IS\s+NULL\s+OR\s+resolved_at\s*>=\s*created_at\s*\)/i.test(
          schemaSql
        ),
        'check_resolved_after_created constraint missing or incorrectly defined'
      );
    });

    test('enforces valid role CHECK constraint on users (CITIZEN, OFFICER, ADMIN)', () => {
      assert.ok(
        /CHECK\s*\(\s*role\s+IN\s*\(\s*'CITIZEN'\s*,\s*'OFFICER'\s*,\s*'ADMIN'\s*\)\s*\)/i.test(schemaSql),
        'User role CHECK constraint missing'
      );
    });

    test('enforces valid status CHECK constraint on complaints', () => {
      assert.ok(
        /status\s+VARCHAR\(20\)[^,]*CHECK\s*\(\s*status\s+IN\s*\(\s*'SUBMITTED'\s*,\s*'ASSIGNED'\s*,\s*'IN_PROGRESS'\s*,\s*'RESOLVED'\s*,\s*'CLOSED'\s*,\s*'REJECTED'(?:\s*,\s*'WITHDRAWN')?\s*\)\s*\)/i.test(
          schemaSql
        ),
        'Complaint status CHECK constraint missing'
      );
    });

    test('enforces valid priority CHECK constraint on complaints', () => {
      assert.ok(
        /priority\s+VARCHAR\(20\)[^,]*CHECK\s*\(\s*priority\s+IN\s*\(\s*'LOW'\s*,\s*'MEDIUM'\s*,\s*'HIGH'\s*,\s*'CRITICAL'\s*\)\s*\)/i.test(
          schemaSql
        ),
        'Complaint priority CHECK constraint missing'
      );
    });

    test('enforces geographic bounding CHECK constraints on coordinates', () => {
      assert.ok(
        /latitude\s+NUMERIC\(9,\s*6\)\s+CHECK\s*\(\s*latitude\s+BETWEEN\s+-90(?:\.0)?\s+AND\s+90(?:\.0)?\s*\)/i.test(
          schemaSql
        ),
        'Latitude CHECK constraint missing'
      );
      assert.ok(
        /longitude\s+NUMERIC\(9,\s*6\)\s+CHECK\s*\(\s*longitude\s+BETWEEN\s+-180(?:\.0)?\s+AND\s+180(?:\.0)?\s*\)/i.test(
          schemaSql
        ),
        'Longitude CHECK constraint missing'
      );
    });

    test('enforces citizen feedback rating CHECK constraint between 1 and 5', () => {
      assert.ok(
        /rating\s+SMALLINT\s+NOT\s+NULL\s+CHECK\s*\(\s*rating\s+BETWEEN\s+1\s+AND\s+5\s*\)/i.test(schemaSql),
        'Feedback rating CHECK constraint missing'
      );
    });

    test('enforces 1-to-1 relationship on feedback per complaint via UNIQUE constraint', () => {
      assert.ok(
        /complaint_id\s+INT\s+NOT\s+NULL\s+UNIQUE\s+REFERENCES\s+complaints\(complaint_id\)/i.test(schemaSql),
        'Feedback must have UNIQUE constraint on complaint_id'
      );
    });

    test('enforces ON DELETE RESTRICT on complaints foreign keys to prevent orphan cascades', () => {
      assert.ok(
        /user_id\s+INT\s+NOT\s+NULL\s+REFERENCES\s+users\(user_id\)\s+ON\s+DELETE\s+RESTRICT/i.test(schemaSql)
      );
      assert.ok(
        /category_id\s+INT\s+NOT\s+NULL\s+REFERENCES\s+categories\(category_id\)\s+ON\s+DELETE\s+RESTRICT/i.test(
          schemaSql
        )
      );
      assert.ok(
        /ward_id\s+INT\s+NOT\s+NULL\s+REFERENCES\s+wards\(ward_id\)\s+ON\s+DELETE\s+RESTRICT/i.test(schemaSql)
      );
    });
  });

  // ==========================================================================
  // 3. Versioned Migration Runner & Repeatability
  // ==========================================================================
  describe('3. Migration Runner & Transaction Safety', () => {
    test('discovers migration files in sequential lexicographical order', () => {
      const files = migrate.getMigrationFiles(migrationsDir);
      assert.ok(files.length >= 2, 'Should discover at least 2 migrations');
      assert.strictEqual(files[0], '001_initial_schema.sql');
      assert.strictEqual(files[1], '002_create_views.sql');
    });

    test('creates schema_migrations tracking table with version and timestamp', async () => {
      const queriesExecuted = [];
      const mockClient = {
        query: async (sql, params) => {
          queriesExecuted.push({ sql, params });
          return { rows: [] };
        },
      };

      await migrate.initMigrationTable(mockClient);
      assert.ok(queriesExecuted.length > 0);
      assert.ok(
        queriesExecuted[0].sql.includes('CREATE TABLE IF NOT EXISTS schema_migrations'),
        'Must execute CREATE TABLE IF NOT EXISTS schema_migrations'
      );
      assert.ok(queriesExecuted[0].sql.includes('version VARCHAR(255) UNIQUE NOT NULL'));
      assert.ok(queriesExecuted[0].sql.includes('execution_time_ms INTEGER NOT NULL'));
    });

    test('applies migration within an atomic transaction with BEGIN and COMMIT', async () => {
      const queriesExecuted = [];
      const mockClient = {
        query: async (sql, params) => {
          queriesExecuted.push({ sql: String(sql).trim(), params });
          return { rows: [] };
        },
      };

      const testMigrationFile = '002_create_views.sql';
      const testMigrationPath = path.join(migrationsDir, testMigrationFile);

      const result = await migrate.applyMigration(mockClient, testMigrationFile, testMigrationPath);

      assert.strictEqual(result.success, true);
      assert.strictEqual(result.version, testMigrationFile);
      assert.ok(typeof result.execution_time_ms === 'number');

      // Verify BEGIN was first and COMMIT was last
      assert.strictEqual(queriesExecuted[0].sql, 'BEGIN');
      const insertRecordQuery = queriesExecuted.find((q) =>
        q.sql.includes('INSERT INTO schema_migrations')
      );
      assert.ok(insertRecordQuery, 'Must insert record into schema_migrations');
      assert.strictEqual(insertRecordQuery.params[0], testMigrationFile);
      assert.strictEqual(queriesExecuted[queriesExecuted.length - 1].sql, 'COMMIT');
    });

    test('rolls back transaction with ROLLBACK when a migration fails', async () => {
      const queriesExecuted = [];
      const mockClient = {
        query: async (sql) => {
          const trimmed = String(sql).trim();
          queriesExecuted.push(trimmed);
          if (trimmed.includes('CREATE OR REPLACE VIEW')) {
            throw new Error('SIMULATED_SYNTAX_ERROR');
          }
          return { rows: [] };
        },
      };

      const testMigrationFile = '002_create_views.sql';
      const testMigrationPath = path.join(migrationsDir, testMigrationFile);

      await assert.rejects(
        async () => {
          await migrate.applyMigration(mockClient, testMigrationFile, testMigrationPath);
        },
        /Migration 002_create_views\.sql failed: SIMULATED_SYNTAX_ERROR/
      );

      assert.ok(queriesExecuted.includes('BEGIN'), 'Must have executed BEGIN');
      assert.ok(queriesExecuted.includes('ROLLBACK'), 'Must have executed ROLLBACK upon error');
      assert.ok(!queriesExecuted.includes('COMMIT'), 'Must NOT have executed COMMIT upon error');
    });
  });

  // ==========================================================================
  // 4. Seed Script Idempotency & Safety
  // ==========================================================================
  describe('4. Seed Idempotency & Safety', () => {
    test('seed.sql uses ON CONFLICT DO NOTHING on every table insertion', () => {
      const seedSql = fs.readFileSync(seedPath, 'utf8');

      const expectedEntities = [
        'departments',
        'wards',
        'categories',
        'users',
        'complaints',
        'complaint_status_history',
        'feedback',
        'notifications',
      ];

      for (const entity of expectedEntities) {
        const regex = new RegExp(`INSERT\\s+INTO\\s+${entity}[\\s\\S]*?ON\\s+CONFLICT\\s+DO\\s+NOTHING;`, 'i');
        assert.ok(regex.test(seedSql), `Entity ${entity} must use ON CONFLICT DO NOTHING in seed.sql`);
      }
    });

    test('seed.sql wraps all insertions inside an atomic transaction (BEGIN ... COMMIT)', () => {
      const seedSql = fs.readFileSync(seedPath, 'utf8');
      assert.ok(/^\s*BEGIN;/m.test(seedSql), 'seed.sql must begin with BEGIN;');
      assert.ok(/COMMIT;\s*$/m.test(seedSql), 'seed.sql must conclude with COMMIT;');
    });

    test('runSeed verifies existence of seed file before execution', async () => {
      await assert.rejects(
        async () => {
          await seed.runSeed({ seedFilePath: '/non/existent/path/seed.sql' });
        },
        /Seed file not found at/
      );
    });
  });

  // ==========================================================================
  // 5. Analytical Views Schema Verification
  // ==========================================================================
  describe('5. Analytical Views Integrity', () => {
    const viewsFile = path.join(migrationsDir, '002_create_views.sql');
    const viewsSql = fs.readFileSync(viewsFile, 'utf8');

    const expectedViews = [
      'monthly_complaint_statistics',
      'department_performance',
      'ward_complaint_summary',
      'complaint_resolution_statistics',
      'category_statistics',
      'overdue_complaints',
    ];

    for (const viewName of expectedViews) {
      test(`view ${viewName} is defined with CREATE OR REPLACE VIEW`, () => {
        const regex = new RegExp(`CREATE\\s+OR\\s+REPLACE\\s+VIEW\\s+${viewName}`, 'i');
        assert.ok(regex.test(viewsSql), `View ${viewName} must be defined with CREATE OR REPLACE VIEW`);
      });
    }
  });

  // ==========================================================================
  // 6. Connection Pool Configuration & Error Handling
  // ==========================================================================
  describe('6. Connection Pool Lifecycle & Resilience', () => {
    const db = require('../config/db');

    test('connection pool exports active pool instance with error listener', () => {
      assert.ok(db.pool, 'db.pool must exist');
      const errorListeners = db.pool.listeners('error');
      assert.ok(
        errorListeners.length > 0,
        'Pool must have an unhandled error listener registered to prevent process crashes'
      );
    });

    test('connection pool exports closePool and checkDatabaseConnection functions', () => {
      assert.strictEqual(typeof db.closePool, 'function', 'closePool must be a function');
      assert.strictEqual(
        typeof db.checkDatabaseConnection,
        'function',
        'checkDatabaseConnection must be a function'
      );
    });

    test('query and getClient behave gracefully in both online and offline states', async () => {
      const isOnline = await db.checkDatabaseConnection();
      if (isOnline) {
        const result = await db.query('SELECT 1 as test');
        assert.ok(result.rows && result.rows.length > 0, 'Online query must execute and return rows');
        const client = await db.getClient();
        assert.ok(client, 'Online getClient must acquire client from pool');
        client.release();
        return;
      }

      await assert.rejects(
        async () => {
          await db.query('SELECT 1');
        },
        /POSTGRESQL_OFFLINE/,
        'Offline query must throw POSTGRESQL_OFFLINE'
      );

      await assert.rejects(
        async () => {
          await db.getClient();
        },
        /POSTGRESQL_OFFLINE/,
        'Offline getClient must throw POSTGRESQL_OFFLINE'
      );
    });
  });

  // ==========================================================================
  // 7. Root Migration Entrypoint Verification
  // ==========================================================================
  describe('7. Root Migration Entrypoint Verification', () => {
    const rootMigratePath = path.resolve(__dirname, '..', '..', 'database', 'migrate.js');

    test('root database/migrate.js exists and exports migration runner functions', () => {
      assert.ok(fs.existsSync(rootMigratePath), 'database/migrate.js must exist');
      const rootMigrate = require(rootMigratePath);
      assert.strictEqual(typeof rootMigrate.runMigrations, 'function');
      assert.strictEqual(typeof rootMigrate.getMigrationStatus, 'function');
      assert.strictEqual(typeof rootMigrate.getMigrationFiles, 'function');
    });
  });

  // ==========================================================================
  // 8. Production Fail-Closed Safety & In-Memory Fallback Guardrails
  // ==========================================================================
  describe('8. Production Fail-Closed Safety & In-Memory Fallback Guardrails', () => {
    const db = require('../config/db');
    const reset = require('../scripts/reset');

    test('isMemoryFallbackAllowed strictly returns false in production unless explicitly opted in', () => {
      const origEnv = process.env.NODE_ENV;
      const origOpt = process.env.ALLOW_IN_MEMORY_FALLBACK;
      try {
        process.env.NODE_ENV = 'production';
        delete process.env.ALLOW_IN_MEMORY_FALLBACK;
        assert.strictEqual(db.isMemoryFallbackAllowed(), false, 'Must be false by default in production');

        process.env.ALLOW_IN_MEMORY_FALLBACK = 'true';
        assert.strictEqual(db.isMemoryFallbackAllowed(), true, 'Must allow opt-in if explicitly true');

        process.env.ALLOW_IN_MEMORY_FALLBACK = 'false';
        assert.strictEqual(db.isMemoryFallbackAllowed(), false, 'Must be false when explicitly disabled');
      } finally {
        process.env.NODE_ENV = origEnv;
        if (origOpt !== undefined) process.env.ALLOW_IN_MEMORY_FALLBACK = origOpt;
        else delete process.env.ALLOW_IN_MEMORY_FALLBACK;
      }
    });

    test('databaseGuard sets truthful headers and returns 503 when offline in production', () => {
      const origEnv = process.env.NODE_ENV;
      const origOpt = process.env.ALLOW_IN_MEMORY_FALLBACK;
      try {
        process.env.NODE_ENV = 'production';
        delete process.env.ALLOW_IN_MEMORY_FALLBACK;
        db._setPostgresAvailableForTesting(false);

        const headers = {};
        let responseStatus = null;
        let responseBody = null;
        let nextCalled = false;

        const req = {};
        const res = {
          setHeader: (k, v) => { headers[k] = v; },
          status: (code) => {
            responseStatus = code;
            return {
              json: (data) => { responseBody = data; },
            };
          },
        };

        db.databaseGuard(req, res, () => { nextCalled = true; });

        assert.strictEqual(headers['X-ZenCity-Data-Source'], 'in-memory-demo');
        assert.strictEqual(headers['X-ZenCity-Demo-Mode'], 'true');
        assert.strictEqual(responseStatus, 503, 'Must return 503 in production when database is offline');
        assert.strictEqual(responseBody.success, false);
        assert.strictEqual(nextCalled, false, 'next() must NOT be called on 503 failure');
      } finally {
        process.env.NODE_ENV = origEnv;
        if (origOpt !== undefined) process.env.ALLOW_IN_MEMORY_FALLBACK = origOpt;
        else delete process.env.ALLOW_IN_MEMORY_FALLBACK;
        db._setPostgresAvailableForTesting(true);
      }
    });

    test('seed.js aborts immediately in production mode unless explicitly authorized', async () => {
      const origEnv = process.env.NODE_ENV;
      const origSeed = process.env.ALLOW_PRODUCTION_SEED;
      try {
        process.env.NODE_ENV = 'production';
        delete process.env.ALLOW_PRODUCTION_SEED;

        await assert.rejects(
          async () => {
            await seed.runSeed();
          },
          /FATAL: Refusing to seed mock demo data into production environment/
        );
      } finally {
        process.env.NODE_ENV = origEnv;
        if (origSeed !== undefined) process.env.ALLOW_PRODUCTION_SEED = origSeed;
        else delete process.env.ALLOW_PRODUCTION_SEED;
      }
    });

    test('reset.js aborts immediately in production mode unless explicit confirmation code provided', async () => {
      const origEnv = process.env.NODE_ENV;
      const origCode = process.env.CONFIRM_DESTRUCTIVE_RESET;
      try {
        process.env.NODE_ENV = 'production';
        delete process.env.CONFIRM_DESTRUCTIVE_RESET;

        await assert.rejects(
          async () => {
            await reset.runReset();
          },
          /FATAL DESTRUCTIVE ACTION ABORTED: Refusing to reset database in production mode/
        );
      } finally {
        process.env.NODE_ENV = origEnv;
        if (origCode !== undefined) process.env.CONFIRM_DESTRUCTIVE_RESET = origCode;
        else delete process.env.CONFIRM_DESTRUCTIVE_RESET;
      }
    });
  });
});
