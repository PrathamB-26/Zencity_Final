/**
 * ============================================================================
 * ZENCITY: CREATE FIRST ADMINISTRATOR
 * ============================================================================
 * Production databases start without the demo seed, so this script creates
 * (or promotes) an ADMIN account from environment variables:
 *
 *   ADMIN_EMAIL=ops@city.gov ADMIN_NAME="City Ops" ADMIN_PASSWORD='...' npm run create-admin
 *
 * The password must be 12-128 characters. Existing accounts with the same email
 * are promoted to ADMIN and get the new password. Nothing is printed except the email.
 * ============================================================================
 */

const path = require('path');
const bcrypt = require('bcrypt');
const { Pool } = require('pg');
require('dotenv').config({ path: path.join(__dirname, '..', '.env') });

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function readAdminInput(env = process.env) {
  const email = String(env.ADMIN_EMAIL || '').trim().toLowerCase();
  const name = String(env.ADMIN_NAME || 'Administrator').trim();
  const password = env.ADMIN_PASSWORD || '';

  if (!EMAIL_REGEX.test(email)) throw new Error('ADMIN_EMAIL must be a valid email address.');
  if (name.length < 2 || name.length > 150) throw new Error('ADMIN_NAME must be 2-150 characters.');
  if (password.length < 12 || password.length > 128) throw new Error('ADMIN_PASSWORD must be 12-128 characters.');
  return { email, name, password };
}

async function createAdmin({ pool = null, env = process.env } = {}) {
  const { email, name, password } = readAdminInput(env);
  const activePool = pool || new Pool({
    host: env.DB_HOST || 'localhost',
    port: parseInt(env.DB_PORT || '5432', 10),
    database: env.DB_NAME || 'zencity_db',
    user: env.DB_USER || 'postgres',
    password: env.DB_PASSWORD || 'postgres',
    connectionTimeoutMillis: 5000,
  });

  try {
    const passwordHash = await bcrypt.hash(password, 12);
    const result = await activePool.query(
      `INSERT INTO users (name, email, password_hash, role, is_active)
       VALUES ($1, $2, $3, 'ADMIN', true)
       ON CONFLICT (email) DO UPDATE
         SET role = 'ADMIN', is_active = true, password_hash = EXCLUDED.password_hash
       RETURNING user_id, (xmax = 0) AS inserted`,
      [name, email, passwordHash]
    );
    return { userId: result.rows[0].user_id, created: result.rows[0].inserted, email };
  } finally {
    if (!pool) await activePool.end();
  }
}

if (require.main === module) {
  createAdmin()
    .then(({ created, email }) => {
      console.log(`✅ ${created ? 'Created' : 'Promoted'} administrator ${email}.`);
    })
    .catch((err) => {
      console.error(`❌ Could not create administrator: ${err.message}`);
      process.exit(1);
    });
}

module.exports = { createAdmin, readAdminInput };
