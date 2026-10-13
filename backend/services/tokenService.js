const crypto = require('crypto');
const db = require('../config/db');

// In-memory fallback token revocation and lifecycle tracking store
const revokedTokens = new Set();
const userRevocationTimestamps = new Map();
const resetTokens = new Map(); // tokenHash => { userId, email, expiresAt, used: boolean }

// Sweep expired entries every 15 minutes to prevent memory leaks in resetTokens
const CLEANUP_INTERVAL_MS = 15 * 60 * 1000;
setInterval(() => {
  const now = Date.now();
  for (const [hash, entry] of resetTokens.entries()) {
    if (entry.expiresAt < now) {
      resetTokens.delete(hash);
    }
  }
}, CLEANUP_INTERVAL_MS).unref();

/**
 * Revokes a specific JWT token persistently in the database and in-memory fallback
 * @param {string} token - The raw JWT token
 * @param {number|null} [userId] - User ID if known
 * @param {Date|string|null} [expiresAt] - Expiration timestamp
 */
async function revokeToken(token, userId = null, expiresAt = null) {
  if (!token) return;
  const hash = crypto.createHash('sha256').update(String(token)).digest('hex');
  revokedTokens.add(hash);

  const expiry = expiresAt instanceof Date 
    ? expiresAt 
    : (expiresAt ? new Date(expiresAt) : new Date(Date.now() + 7 * 24 * 60 * 60 * 1000));

  if (db.isPostgresAvailable()) {
    try {
      await db.query(
        `INSERT INTO revoked_tokens (token_hash, user_id, expires_at)
         VALUES ($1, $2, $3)
         ON CONFLICT (token_hash) DO NOTHING;`,
        [hash, userId ? Number(userId) : null, expiry]
      );
    } catch (err) {
      console.error('[TokenService] Persistent revocation insert failed:', err.message);
    }
  }
}

/**
 * Checks whether an individual JWT token has been revoked (async DB query + memory fallback)
 * @param {string} token - The raw JWT token
 * @returns {Promise<boolean>}
 */
async function isTokenRevoked(token) {
  if (!token) return false;
  const hash = crypto.createHash('sha256').update(String(token)).digest('hex');

  if (revokedTokens.has(hash)) {
    return true;
  }

  if (db.isPostgresAvailable()) {
    try {
      const res = await db.query(
        'SELECT 1 FROM revoked_tokens WHERE token_hash = $1 AND expires_at > NOW() LIMIT 1;',
        [hash]
      );
      if (res.rows.length > 0) {
        revokedTokens.add(hash);
        return true;
      }
      return false;
    } catch (err) {
      console.error('[TokenService] Persistent revocation query failed:', err.message);
      return revokedTokens.has(hash);
    }
  }

  return revokedTokens.has(hash);
}

/**
 * Cleans up expired revoked tokens from the database
 */
async function cleanupExpiredTokens() {
  if (db.isPostgresAvailable()) {
    try {
      await db.query("DELETE FROM password_reset_tokens WHERE expires_at < NOW() - INTERVAL '1 day';");
      const res = await db.query('DELETE FROM revoked_tokens WHERE expires_at < NOW();');
      if (res && res.rowCount > 0) {
        console.log(`[TokenService] Cleaned up ${res.rowCount} expired revoked tokens.`);
      }
    } catch (err) {
      console.error('[TokenService] Cleanup expired tokens failed:', err.message);
    }
  }
}

/**
 * Revokes all active sessions for a user issued prior to this moment
 * (invoked upon password reset, account deactivation, or administrative session wipe)
 */
async function revokeAllUserSessions(userId) {
  if (!userId) return;
  const now = Date.now();
  userRevocationTimestamps.set(Number(userId), now);
  if (db.isPostgresAvailable()) {
    try {
      await db.query(
        `INSERT INTO user_session_revocations (user_id, revoked_at) VALUES ($1, $2)
         ON CONFLICT (user_id) DO UPDATE SET revoked_at = EXCLUDED.revoked_at;`,
        [Number(userId), new Date(now)]
      );
    } catch (err) {
      console.error('[TokenService] Persistent session revocation failed:', err.message);
    }
  }
}

/**
 * Checks if a token was issued before the user's latest session revocation timestamp
 * @param {number} userId - The user ID from JWT payload
 * @param {number} tokenIat - The issued-at timestamp in seconds from JWT payload
 * @param {number} [tokenAuthTime] - Optional millisecond-precision auth time from JWT payload
 */
async function isUserSessionRevoked(userId, tokenIat, tokenAuthTime = null) {
  if (!userId) return false;
  let revokedAt = userRevocationTimestamps.get(Number(userId));
  if (db.isPostgresAvailable()) {
    try {
      // Primary-key lookup; the database is the source of truth so every instance agrees
      const res = await db.query('SELECT revoked_at FROM user_session_revocations WHERE user_id = $1', [Number(userId)]);
      if (res.rows[0]) revokedAt = Math.max(revokedAt || 0, new Date(res.rows[0].revoked_at).getTime());
    } catch (err) {
      console.error('[TokenService] Persistent session revocation lookup failed:', err.message);
    }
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
 * Creates an unguessable, cryptographically secure single-use password reset token
 * @param {object} user - User object with user_id and email
 * @param {number} ttlMinutes - Expiration time in minutes (default: 15)
 * @returns {string} The raw unhashed reset token to deliver to the user
 */
async function createPasswordResetToken(user, ttlMinutes = 15) {
  const rawToken = crypto.randomBytes(32).toString('hex');
  const tokenHash = crypto.createHash('sha256').update(rawToken).digest('hex');
  const expiresAt = Date.now() + ttlMinutes * 60 * 1000;

  resetTokens.set(tokenHash, {
    userId: user.user_id || user.userId,
    email: user.email.toLowerCase(),
    expiresAt,
    used: false,
    createdAt: Date.now(),
  });

  if (db.isPostgresAvailable()) {
    try {
      await db.query(
        `INSERT INTO password_reset_tokens (token_hash, user_id, email, expires_at)
         VALUES ($1, $2, $3, $4);`,
        [tokenHash, Number(user.user_id || user.userId), user.email.toLowerCase(), new Date(expiresAt)]
      );
    } catch (err) {
      console.error('[TokenService] Persistent reset token insert failed:', err.message);
    }
  }

  return rawToken;
}

/**
 * Consumes and marks a reset token as used (single-use enforcement)
 * Supports both random hex tokens (SHA-256 at rest) and purpose-bound JWT reset tokens
 * @param {string} rawToken - The raw reset token received from client
 * @param {string} [decodedJwtEmail] - Optional email if token was decoded as JWT
 * @returns {Promise<{ valid: boolean, email?: string, userId?: number, reason?: string }>}
 */
async function consumePasswordResetToken(rawToken, decodedJwtEmail = null) {
  if (!rawToken || typeof rawToken !== 'string') {
    return { valid: false, reason: 'Token is required.' };
  }

  const tokenHash = crypto.createHash('sha256').update(rawToken).digest('hex');

  if (db.isPostgresAvailable()) {
    try {
      // Atomic single-use consumption: only one concurrent request can flip used_at
      const upd = await db.query(
        `UPDATE password_reset_tokens SET used_at = NOW()
         WHERE token_hash = $1 AND used_at IS NULL AND expires_at > NOW()
         RETURNING user_id, email;`,
        [tokenHash]
      );
      if (upd.rows[0]) {
        const entry = resetTokens.get(tokenHash);
        if (entry) entry.used = true;
        return { valid: true, email: upd.rows[0].email, userId: upd.rows[0].user_id };
      }
      const existing = await db.query(
        'SELECT used_at, expires_at FROM password_reset_tokens WHERE token_hash = $1',
        [tokenHash]
      );
      if (existing.rows[0]) {
        resetTokens.delete(tokenHash);
        return existing.rows[0].used_at
          ? { valid: false, reason: 'This reset token has already been used. Please request a new one.' }
          : { valid: false, reason: 'Password reset token has expired. Please request a new one.' };
      }
    } catch (err) {
      console.error('[TokenService] Persistent reset token consume failed:', err.message);
    }
  }

  const entry = resetTokens.get(tokenHash);

  if (entry) {
    if (entry.used) {
      return { valid: false, reason: 'This reset token has already been used. Please request a new one.' };
    }
    if (Date.now() > entry.expiresAt) {
      resetTokens.delete(tokenHash);
      return { valid: false, reason: 'Password reset token has expired. Please request a new one.' };
    }
    // Mark as used immediately to guarantee single-use semantics
    entry.used = true;
    return { valid: true, email: entry.email, userId: entry.userId };
  }

  // Fallback for purpose-bound JWT tokens (backward compatibility):
  // Check if token hash is in used set or DB
  const isRevoked = await isTokenRevoked(rawToken);
  if (isRevoked || revokedTokens.has(tokenHash)) {
    return { valid: false, reason: 'This reset token has already been used. Please request a new one.' };
  }

  if (decodedJwtEmail) {
    // Invalidate the JWT reset token so it can never be reused
    await revokeToken(rawToken);
    revokedTokens.add(tokenHash);
    return { valid: true, email: decodedJwtEmail.toLowerCase() };
  }

  return { valid: false, reason: 'Invalid or unauthorized password reset token.' };
}

/**
 * Resets state for testing isolation
 */
async function clearTokenStateForTests() {
  revokedTokens.clear();
  userRevocationTimestamps.clear();
  resetTokens.clear();
  if (db.isPostgresAvailable()) {
    try {
      await db.query('TRUNCATE TABLE password_reset_tokens, user_session_revocations;');
    } catch (e) {
      // Ignored in tests
    }
    try {
      await db.query('TRUNCATE TABLE revoked_tokens RESTART IDENTITY;');
    } catch (e) {
      // Ignored in tests
    }
  }
}

async function preloadRevokedTokens() {
  if (!db.isPostgresAvailable()) return;
  try {
    const res = await db.query(
      'SELECT token_hash FROM revoked_tokens WHERE expires_at > NOW()',
      []
    );
    for (const row of res.rows) {
      revokedTokens.add(row.token_hash);
    }
    console.log(`[TokenService] Preloaded ${res.rows.length} revoked tokens into memory.`);
  } catch (err) {
    console.warn('[TokenService] Preload revoked tokens failed:', err.message);
  }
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
};
