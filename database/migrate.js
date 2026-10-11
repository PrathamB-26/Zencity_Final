/**
 * ============================================================================
 * ZENCITY: DATABASE MIGRATION RUNNER (ROOT ENTRYPOINT)
 * ============================================================================
 * Discovers and applies sequential, transactional migrations from database/migrations.
 * Tracks applied migrations in 'schema_migrations' table.
 * ============================================================================
 */

const path = require('path');
const backendMigratePath = path.resolve(__dirname, '..', 'backend', 'scripts', 'migrate.js');

// Proxy to the centralized migration runner in backend/scripts/migrate.js
const migrate = require(backendMigratePath);

if (require.main === module) {
  const command = process.argv[2] || 'up';

  (async () => {
    try {
      if (command === 'status') {
        const statuses = await migrate.getMigrationStatus({
          migrationsDir: path.resolve(__dirname, 'migrations'),
        });
        console.log('\n--- ZenCity Database Migration Status ---');
        console.table(
          statuses.map((s) => ({
            Version: s.version,
            Status: s.status,
            'Applied At': s.applied_at ? new Date(s.applied_at).toLocaleString() : 'N/A',
            'Duration (ms)': s.execution_time_ms ?? 'N/A',
          }))
        );
      } else if (command === 'up') {
        console.log('Applying pending ZenCity database migrations...');
        const res = await migrate.runMigrations({
          migrationsDir: path.resolve(__dirname, 'migrations'),
        });
        console.log(
          `\n✅ Migrations complete. ${res.appliedCount} applied, ${res.alreadyAppliedCount} previously recorded.`
        );
      } else {
        console.error(`Unknown command "${command}". Available commands: "up", "status".`);
        process.exit(1);
      }
    } catch (err) {
      console.error(`❌ Migration execution failed: ${err.message || err.code || String(err)}`);
      process.exit(1);
    }
  })();
}

module.exports = migrate;
