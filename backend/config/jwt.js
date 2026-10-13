/**
 * ============================================================================
 * ZENCITY: CENTRALIZED JWT CONFIGURATION & UTILITY
 * ============================================================================
 * Ensures strong secrets in production and standardizes token signing/verification.
 * ============================================================================
 */

const jwt = require('jsonwebtoken');

const INSECURE_DEFAULT_SECRET = 'zencity_super_secret_jwt_key_2026_secure';

const WEAK_DEFAULT_SECRETS = new Set([
  INSECURE_DEFAULT_SECRET,
  'replace_with_a_secure_random_jwt_secret_min_32_chars',
  'replace_with_secure_jwt_secret_min_32_chars',
  'secret',
  'changeme',
  'password',
  '12345678901234567890123456789012',
]);

function getJwtSecret() {
  const secret = process.env.JWT_SECRET;
  if (process.env.NODE_ENV === 'production') {
    if (!secret || WEAK_DEFAULT_SECRETS.has(secret) || secret.length < 32) {
      throw new Error(
        'FATAL SECURITY CONFIGURATION: In production mode, JWT_SECRET must be explicitly set to a strong secret of at least 32 characters and cannot be a default placeholder.'
      );
    }
    return secret;
  }
  return secret || INSECURE_DEFAULT_SECRET;
}


function signToken(payload, options = {}) {
  const secret = getJwtSecret();
  const expiresIn = options.expiresIn || process.env.JWT_EXPIRES_IN || '24h';
  const enhancedPayload = { authTime: Date.now(), ...payload };
  return jwt.sign(enhancedPayload, secret, { ...options, expiresIn });
}

function verifyToken(token, callback) {
  const secret = getJwtSecret();
  if (typeof callback === 'function') {
    return jwt.verify(token, secret, callback);
  }
  return jwt.verify(token, secret);
}

module.exports = {
  getJwtSecret,
  signToken,
  verifyToken,
  INSECURE_DEFAULT_SECRET,
};
