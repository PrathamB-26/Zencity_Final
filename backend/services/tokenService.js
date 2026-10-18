const crypto = require('crypto');
const db = require('../config/db');
const authCache = require('./authCache');

// PostgreSQL (revoked_tokens, user_session_revocations, password_reset_tokens) is the
// source of truth, so every instance agrees. revokedCache only short-circuits repeat
// lookups of tokens already known to be revoked: tokenHash -> expiry (ms).
const revokedCache = new Map();

const hashToken = (token) => crypto.createHash('sha256').update(String(token)).digest('hex');

function pruneRevokedCache(now = Date.now()) {
  for (const [hash, expiresAt] of revokedCache.entries()) {
    if (expiresAt <= now) revokedCache.delete(hash);
  }
}

/**
 * Revokes a specific JWT (logout). Throws if the revocation cannot be stored.
 * @param {string} token - The raw JWT token
 * @param {number|null} [userId] - User ID if known
 * @param {Date|string|null} [expiresAt] - When the token would have expired
 */
async function revokeToken(token, userId = null, expiresAt = null) {
  if (!token) return;
  const hash = hashToken(token);
  const expiry = expiresAt ? new Date(expiresAt) : new Date(Date.now() + 7 * 24 * 60 * 60 * 1000);
  await db.query(
    `INSERT INTO revoked_tokens (token_hash, user_id, expires_at)
     VALUES ($1, $2, $3)
     ON CONFLICT (token_hash) DO NOTHING;`,
    [hash, userId ? Number(userId) : null, expiry]
  );
  revokedCache.set(hash, expiry.getTime());
  authCache.forgetToken(hash);
}

/**
 * Checks whether an individual JWT has been revoked.
 * @param {string} token - The raw JWT token
 * @returns {Promise<boolean>}
 */
async function isTokenRevoked(token) {
  if (!token) return false;
  const hash = hashToken(token);
  const cached = revokedCache.get(hash);
  if (cached && cached > Date.now()) return true;
  if (authCache.isKnownNotRevoked(hash)) return false;

  const res = await db.query(
    'SELECT expires_at FROM revoked_tokens WHERE token_hash = $1 AND expires_at > NOW() LIMIT 1;',
    [hash]
  );
  if (res.rows.length > 0) {
    revokedCache.set(hash, new Date(res.rows[0].expires_at).getTime());
    return true;
  }
  authCache.setKnownNotRevoked(hash);
  return false;
}

/**
 * Deletes expired revocations and reset tokens, and prunes the in-process cache.
 */
async function cleanupExpiredTokens() {
  pruneRevokedCache();
  authCache.prune();
  await db.query("DELETE FROM password_reset_tokens WHERE expires_at < NOW() - INTERVAL '1 day';");
  const res = await db.query('DELETE FROM revoked_tokens WHERE expires_at < NOW();');
  if (res && res.rowCount > 0) {
    console.log(`[TokenService] Cleaned up ${res.rowCount} expired revoked tokens.`);
  }
}

/**
 * Revokes all sessions for a user issued before now
 * (password reset, account deactivation, role change).
 */
async function revokeAllUserSessions(userId) {
  if (!userId) return;
  await db.query(
    `INSERT INTO user_session_revocations (user_id, revoked_at) VALUES ($1, $2)
     ON CONFLICT (user_id) DO UPDATE SET revoked_at = EXCLUDED.revoked_at;`,
    [Number(userId), new Date()]
  );
  authCache.invalidateUser(userId);
}

/**
 * Checks if a token was issued before the user's latest session revocation.
 * @param {number} userId - The user ID from JWT payload
 * @param {number} tokenIat - The issued-at timestamp in seconds from JWT payload
 * @param {number} [tokenAuthTime] - Optional millisecond-precision auth time from JWT payload
 */
async function isUserSessionRevoked(userId, tokenIat, tokenAuthTime = null) {
  if (!userId) return false;
  let revokedAt = authCache.getSessionRevocation(userId);
  if (revokedAt === undefined) {
    const res = await db.query('SELECT revoked_at FROM user_session_revocations WHERE user_id = $1', [Number(userId)]);
    revokedAt = res.rows[0] ? new Date(res.rows[0].revoked_at).getTime() : null;
    authCache.setSessionRevocation(userId, revokedAt);
  }
  if (!revokedAt) return false;

  // If token carries high-resolution authTime, compare directly
  if (tokenAuthTime && typeof tokenAuthTime === 'number') {
    return tokenAuthTime < revokedAt;
  }
  // Fallback to integer seconds iat
  if (tokenIat && typeof tokenIat === 'number') {
    return (tokenIat * 1000) < (revokedAt - 999);
  }
  return false;
}

/**
 * Creates an unguessable, single-use password reset token; only its SHA-256 hash is stored.
 * @param {object} user - User object with user_id and email
 * @param {number} ttlMinutes - Expiration time in minutes (default: 15)
 * @returns {Promise<string>} The raw token to deliver to the user
 */
async function createPasswordResetToken(user, ttlMinutes = 15) {
  const rawToken = crypto.randomBytes(32).toString('hex');
  await db.query(
    `INSERT INTO password_reset_tokens (token_hash, user_id, email, expires_at)
     VALUES ($1, $2, $3, $4);`,
    [hashToken(rawToken), Number(user.user_id || user.userId), user.email.toLowerCase(), new Date(Date.now() + ttlMinutes * 60 * 1000)]
  );
  return rawToken;
}

/**
 * Consumes a reset token (single use, atomic).
 * @param {string} rawToken - The raw reset token received from client
 * @returns {Promise<{ valid: boolean, email?: string, userId?: number, reason?: string }>}
 */
async function consumePasswordResetToken(rawToken) {
  if (!rawToken || typeof rawToken !== 'string') {
    return { valid: false, reason: 'Token is required.' };
  }
  const tokenHash = hashToken(rawToken);

  // Only one concurrent request can flip used_at
  const upd = await db.query(
    `UPDATE password_reset_tokens SET used_at = NOW()
     WHERE token_hash = $1 AND used_at IS NULL AND expires_at > NOW()
     RETURNING user_id, email;`,
    [tokenHash]
  );
  if (upd.rows[0]) {
    return { valid: true, email: upd.rows[0].email, userId: upd.rows[0].user_id };
  }

  const existing = await db.query('SELECT used_at FROM password_reset_tokens WHERE token_hash = $1', [tokenHash]);
  if (existing.rows[0]) {
    return existing.rows[0].used_at
      ? { valid: false, reason: 'This reset token has already been used. Please request a new one.' }
      : { valid: false, reason: 'Password reset token has expired. Please request a new one.' };
  }
  return { valid: false, reason: 'Invalid or unauthorized password reset token.' };
}

/**
 * Resets state for testing isolation
 */
async function clearTokenStateForTests() {
  revokedCache.clear();
  authCache.clear();
  await db.query('TRUNCATE TABLE password_reset_tokens, user_session_revocations;').catch(() => {});
  await db.query('TRUNCATE TABLE revoked_tokens RESTART IDENTITY;').catch(() => {});
}

// Warms the cache with currently revoked tokens on startup
async function preloadRevokedTokens() {
  const res = await db.query('SELECT token_hash, expires_at FROM revoked_tokens WHERE expires_at > NOW()', []);
  for (const row of res.rows) {
    revokedCache.set(row.token_hash, new Date(row.expires_at).getTime());
  }
  console.log(`[TokenService] Preloaded ${res.rows.length} revoked tokens into memory.`);
}

module.exports = {
  revokeToken,
  isTokenRevoked,
  cleanupExpiredTokens,
  revokeAllUserSessions,
  isUserSessionRevoked,
  createPasswordResetToken,
  consumePasswordResetToken,
  clearTokenStateForTests,
  preloadRevokedTokens,
  _revokedCacheSizeForTests: () => revokedCache.size,
  _pruneRevokedCacheForTests: pruneRevokedCache,
};
