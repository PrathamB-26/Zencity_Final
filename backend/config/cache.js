/**
 * Lightweight in-memory TTL cache for rarely-changing reference data.
 * No external dependencies needed.
 */
const cacheStore = new Map();

function get(key) {
  const entry = cacheStore.get(key);
  if (!entry) return null;
  if (Date.now() > entry.expiresAt) {
    cacheStore.delete(key);
    return null;
  }
  return entry.value;
}

function set(key, value, ttlMs = 5 * 60 * 1000) {
  cacheStore.set(key, { value, expiresAt: Date.now() + ttlMs });
}

function invalidate(key) {
  cacheStore.delete(key);
}

module.exports = { get, set, invalidate };
