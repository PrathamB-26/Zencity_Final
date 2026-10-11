/**
 * ============================================================================
 * ZenCity: Automated Database Restore Utility
 * ============================================================================
 * Restores SQL backup file into PostgreSQL.
 * 1. Resolves backup file from argument or picks the most recent in database/backups/.
 * 2. Enforces fail-closed production safeguard (CONFIRM_DESTRUCTIVE_RESTORE).
 * 3. Restores via psql CLI or fallback pg client.
 * ============================================================================
 */

const { spawnSync } = require('child_process');
const fs = require('fs');
const path = require('path');
const { Pool } = require('pg');
require('dotenv').config({ path: path.join(__dirname, '..', '.env') });

const BACKUP_DIR = path.resolve(__dirname, '..', '..', 'database', 'backups');

const host = process.env.DB_HOST || 'localhost';
const port = process.env.DB_PORT || '5432';
const database = process.env.DB_NAME || 'zencity_db';
const user = process.env.DB_USER || 'postgres';
const password = process.env.DB_PASSWORD || 'postgres';

function getLatestBackupFile() {
  if (!fs.existsSync(BACKUP_DIR)) return null;
  const files = fs.readdirSync(BACKUP_DIR).filter((f) => f.endsWith('.sql') || f.endsWith('.dump'));
  if (files.length === 0) return null;
  files.sort().reverse();
  return path.join(BACKUP_DIR, files[0]);
}

async function performRestore(targetFile = null) {
  const isProduction = process.env.NODE_ENV === 'production';
  if (isProduction && process.env.CONFIRM_DESTRUCTIVE_RESTORE !== 'yes_restore_database') {
    throw new Error(
      'FATAL PRODUCTION SAFEGUARD: Restoration is destructive to current data. ' +
      'In production, you must explicitly set CONFIRM_DESTRUCTIVE_RESTORE=yes_restore_database to proceed.'
    );
  }

  const backupPath = targetFile || process.argv[2] || getLatestBackupFile();
  if (!backupPath || !fs.existsSync(backupPath)) {
    throw new Error(`Backup file not found: ${backupPath || 'No backups available in ' + BACKUP_DIR}`);
  }

  console.log(`[RESTORE] Restoring ZenCity database "${database}" from:\n  ${backupPath}...`);

  // Check if psql is available in system PATH
  const psqlCheck = spawnSync(process.platform === 'win32' ? 'psql.exe' : 'psql', ['--version']);
  if (psqlCheck.status === 0 && backupPath.endsWith('.sql')) {
    console.log('[RESTORE] psql detected. Applying SQL script...');
    const env = { ...process.env, PGPASSWORD: password };
    const restoreProc = spawnSync(
      process.platform === 'win32' ? 'psql.exe' : 'psql',
      ['-h', host, '-p', String(port), '-U', user, '-d', database, '-f', backupPath],
      { env, stdio: 'inherit' }
    );

    if (restoreProc.status === 0) {
      console.log('✅ [RESTORE SUCCESS] Database successfully restored via psql.');
      return;
    }
  }

  // Fallback: Programmatic execution via pg client
  console.log('[RESTORE] Running programmatic SQL execution via PostgreSQL client...');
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
    const sqlContent = fs.readFileSync(backupPath, 'utf8');
    await client.query(sqlContent);
    console.log('✅ [RESTORE SUCCESS] Database successfully restored via PostgreSQL client.');
  } finally {
    client.release();
    await pool.end();
  }
}

if (require.main === module) {
  performRestore().catch((err) => {
    console.error(`❌ [RESTORE FAILED] ${err.message}`);
    process.exit(1);
  });
}

module.exports = { performRestore };
