// Short-lived, per-process cache for the lookups authenticateToken makes on every request:
// the live user row, the user's session-revocation time, and "this token is not revoked".
// Without it each authenticated request costs three extra queries before doing any work.
//
// Freshness: this instance invalidates entries the moment it changes a user, revokes
// sessions or logs a token out. Another instance's change becomes visible here within
// AUTH_CACHE_TTL_MS (default 30 s). Set AUTH_CACHE_TTL_MS=0 to disable caching.

const DEFAULT_TTL_MS = 30 * 1000;
const MAX_ENTRIES = 10000;

const ttlMs = () => {
  const raw = parseInt(process.env.AUTH_CACHE_TTL_MS, 10);
  return Number.isNaN(raw) || raw < 0 ? DEFAULT_TTL_MS : raw;
};

const users = new Map();          // userId -> { value, expiresAt }
const sessionRevocations = new Map(); // userId -> { value: revokedAtMs | null, expiresAt }
const tokensNotRevoked = new Map();   // tokenHash -> { value: true, expiresAt }

function read(map, key) {
  const entry = map.get(key);
  if (!entry) return undefined;
  if (entry.expiresAt <= Date.now()) {
    map.delete(key);
    return undefined;
  }
  return entry.value;
}

function write(map, key, value) {
  const ttl = ttlMs();
  if (ttl === 0) return;
  // Bounded: drop the oldest insertion when full (Map keeps insertion order)
  if (map.size >= MAX_ENTRIES) map.delete(map.keys().next().value);
  map.set(key, { value, expiresAt: Date.now() + ttl });
}

module.exports = {
  getUser: (userId) => read(users, Number(userId)),
  setUser: (userId, row) => write(users, Number(userId), row),
  getSessionRevocation: (userId) => read(sessionRevocations, Number(userId)),
  setSessionRevocation: (userId, revokedAtMs) => write(sessionRevocations, Number(userId), revokedAtMs),
  isKnownNotRevoked: (tokenHash) => read(tokensNotRevoked, tokenHash) === true,
  setKnownNotRevoked: (tokenHash) => write(tokensNotRevoked, tokenHash, true),
  forgetToken: (tokenHash) => tokensNotRevoked.delete(tokenHash),

  // Call after any change to a user's role, status, department, profile or sessions
  invalidateUser(userId) {
    users.delete(Number(userId));
    sessionRevocations.delete(Number(userId));
  },

  // Drops expired entries; run by the periodic token cleanup
  prune() {
    const now = Date.now();
    for (const map of [users, sessionRevocations, tokensNotRevoked]) {
      for (const [key, entry] of map.entries()) {
        if (entry.expiresAt <= now) map.delete(key);
      }
    }
  },

  clear() {
    users.clear();
    sessionRevocations.clear();
    tokensNotRevoked.clear();
  },

  _sizesForTests: () => ({ users: users.size, sessionRevocations: sessionRevocations.size, tokensNotRevoked: tokensNotRevoked.size }),
};
