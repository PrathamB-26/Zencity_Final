const crypto = require('crypto');

// Public tracking codes: 12 uppercase hex characters (48 random bits).
// PostgreSQL generates the same format as the column default (see migration 011);
// this generator is used by the in-memory store.
const TRACKING_CODE_REGEX = /^[0-9A-F]{12}$/;

function generateTrackingCode() {
  return crypto.randomBytes(6).toString('hex').toUpperCase();
}

module.exports = { generateTrackingCode, TRACKING_CODE_REGEX };
