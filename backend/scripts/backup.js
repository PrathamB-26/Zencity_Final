/**
 * ============================================================================
 * ZenCity: Automated Database Backup Utility
 * ============================================================================
 * Creates timestamped database backups.
 * 1. Checks for pg_dump CLI utility and executes compressed or SQL dump.
 * 2. If pg_dump is not in PATH, falls back to programmatic data export via pg client.
 * ============================================================================
 */

const { spawnSync } = require('child_process');
const fs = require('fs');
const path = require('path');
const { Pool } = require('pg');
require('dotenv').config({ path: path.join(__dirname, '..', '.env') });

const BACKUP_DIR = path.resolve(__dirname, '..', '..', 'database', 'backups');
fs.mkdirSync(BACKUP_DIR, { recursive: true });

const timestamp = new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19);
const defaultBackupFile = path.join(BACKUP_DIR, `zencity_backup_${timestamp}.sql`);

const host = process.env.DB_HOST || 'localhost';
const port = process.env.DB_PORT || '5432';
const database = process.env.DB_NAME || 'zencity_db';
const user = process.env.DB_USER || 'postgres';
const password = process.env.DB_PASSWORD || 'postgres';

async function performBackup() {
  console.log(`[BACKUP] Starting ZenCity database backup for "${database}" on ${host}:${port}...`);

  // Check if pg_dump is available in system PATH
  const pgDumpCheck = spawnSync(process.platform === 'win32' ? 'pg_dump.exe' : 'pg_dump', ['--version']);
  if (pgDumpCheck.status === 0) {
    console.log('[BACKUP] pg_dump detected. Creating SQL archive...');
    const env = { ...process.env, PGPASSWORD: password };
    const dumpProc = spawnSync(
      process.platform === 'win32' ? 'pg_dump.exe' : 'pg_dump',
      ['-h', host, '-p', String(port), '-U', user, '-d', database, '-Fp', '-f', defaultBackupFile],
      { env, stdio: 'inherit' }
    );

    if (dumpProc.status === 0 && fs.existsSync(defaultBackupFile)) {
      const stats = fs.statSync(defaultBackupFile);
      console.log(`✅ [BACKUP SUCCESS] Backup written via pg_dump to:\n   ${defaultBackupFile} (${(stats.size / 1024).toFixed(1)} KB)`);
      return;
    }
  }

  // Fallback: Programmatic export via node-postgres
  console.log('[BACKUP] pg_dump not in PATH. Running programmatic table snapshot via PostgreSQL client...');
  const pool = new Pool({
    host,
    port: parseInt(port, 10),
    database,
    user,
    password,
    connectionTimeoutMillis: 5000,
  });

  const client = await pool.connect();
  try {
    const tables = [
      'departments',
      'wards',
      'users',
      'categories',
      'complaints',
      'complaint_status_history',
      'feedback',
      'notifications',
    ];

    let sqlOutput = `-- ZenCity Programmatic Snapshot\n-- Generated: ${new Date().toISOString()}\n-- Database: ${database}\n\n`;

    for (const tbl of tables) {
      try {
        const res = await client.query(`SELECT * FROM ${tbl}`);
        sqlOutput += `-- Table: ${tbl} (${res.rows.length} rows)\n`;
        if (res.rows.length > 0) {
          const cols = Object.keys(res.rows[0]);
          for (const row of res.rows) {
            const vals = cols.map((c) => {
              const val = row[c];
              if (val === null || val === undefined) return 'NULL';
              if (typeof val === 'number' || typeof val === 'boolean') return String(val);
              // Dates must be ISO-8601; String(Date) yields "Sat Oct 10 2026 ... GMT+0530 (...)",
              // which PostgreSQL cannot parse on restore.
              if (val instanceof Date) return `'${val.toISOString()}'`;
              if (typeof val === 'object') return `'${JSON.stringify(val).replace(/'/g, "''")}'`;
              return `'${String(val).replace(/'/g, "''")}'`;
            });
            sqlOutput += `INSERT INTO ${tbl} (${cols.join(', ')}) VALUES (${vals.join(', ')}) ON CONFLICT DO NOTHING;\n`;
          }
          // Keep SERIAL sequences ahead of the restored ids so new inserts do not collide.
          sqlOutput += `SELECT setval(pg_get_serial_sequence('${tbl}', '${cols[0]}'), (SELECT COALESCE(MAX(${cols[0]}), 1) FROM ${tbl}));\n`;
        }
        sqlOutput += '\n';
      } catch (err) {
        console.warn(`[BACKUP] Note: Table "${tbl}" could not be read (${err.message})`);
      }
    }

    fs.writeFileSync(defaultBackupFile, sqlOutput, 'utf8');
    const stats = fs.statSync(defaultBackupFile);
    console.log(`✅ [BACKUP SUCCESS] Programmatic snapshot written to:\n   ${defaultBackupFile} (${(stats.size / 1024).toFixed(1)} KB)`);
  } finally {
    client.release();
    await pool.end();
  }
}

if (require.main === module) {
  performBackup().catch((err) => {
    console.error(`❌ [BACKUP FAILED] ${err.message}`);
    process.exit(1);
  });
}

module.exports = { performBackup, defaultBackupFile };
