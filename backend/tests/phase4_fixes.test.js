// Regression tests for the Phase 4 roadmap changes: the auth lookup cache
// (services/authCache.js) and chart cache headers (run against PostgreSQL).
const test = require('node:test');
const assert = require('node:assert/strict');
const { app } = require('../server');
const db = require('../config/db');
const authCache = require('../services/authCache');
const { signToken } = require('../config/jwt');

test('Phase 4: auth cache and caching headers', async (t) => {
  let server;
  let baseUrl;
  await new Promise((resolve) => {
    server = app.listen(0, () => {
      baseUrl = `http://127.0.0.1:${server.address().port}`;
      resolve();
    });
  });
  const previousTtl = process.env.AUTH_CACHE_TTL_MS;
  t.after(() => {
    server.close();
    if (previousTtl === undefined) delete process.env.AUTH_CACHE_TTL_MS;
    else process.env.AUTH_CACHE_TTL_MS = previousTtl;
  });

  const call = (method, url, token, body) => fetch(`${baseUrl}${url}`, {
    method,
    headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) },
    body: body ? JSON.stringify(body) : undefined,
  });
  const admin = signToken({ userId: 1, role: 'ADMIN' }, { expiresIn: '1h' });

  // A throwaway citizen so status changes never touch the seeded demo accounts
  const reg = await call('POST', '/api/auth/register', null, {
    name: 'Phase Four', email: `phase4.${Date.now()}@zencity.local`, password: 'PhaseFourPass#1',
  });
  const { token, user } = await reg.json();

  const countQueries = async (fn) => {
    let count = 0;
    const original = db.pool.query;
    db.pool.query = (...args) => { count++; return original.apply(db.pool, args); };
    try {
      await fn();
    } finally {
      db.pool.query = original;
    }
    return count;
  };

  await t.test('a warm cache serves the auth lookups without extra queries', async () => {
    delete process.env.AUTH_CACHE_TTL_MS;
    authCache.clear();
    const cold = await countQueries(() => call('GET', '/api/notifications/unread-count', token));
    const warm = await countQueries(() => call('GET', '/api/notifications/unread-count', token));
    assert.equal(cold, 4, 'revoked-token, session-revocation, user and count queries');
    assert.equal(warm, 1, 'only the endpoint query once the auth lookups are cached');
  });

  await t.test('deactivation through the API applies immediately on this instance', async () => {
    assert.equal((await call('GET', '/api/auth/me', token)).status, 200);
    assert.equal((await call('PATCH', `/api/users/${user.user_id}/status`, admin, { is_active: false })).status, 200);
    try {
      assert.equal((await call('GET', '/api/auth/me', token)).status, 403);
    } finally {
      await call('PATCH', `/api/users/${user.user_id}/status`, admin, { is_active: true });
    }
    assert.equal((await call('GET', '/api/auth/me', token)).status, 200);
  });

  await t.test('logout applies immediately even when the token was cached as valid', async () => {
    const session = (await (await call('POST', '/api/auth/login', null, { email: user.email, password: 'PhaseFourPass#1' })).json()).token;
    assert.equal((await call('GET', '/api/auth/me', session)).status, 200);
    assert.equal((await call('POST', '/api/auth/logout', session)).status, 200);
    assert.equal((await call('GET', '/api/auth/me', session)).status, 401);
  });

  await t.test('a change made elsewhere is picked up once the TTL passes', async () => {
    process.env.AUTH_CACHE_TTL_MS = '150';
    authCache.clear();
    assert.equal((await call('GET', '/api/auth/me', token)).status, 200);
    // Simulates another instance deactivating the account (no local invalidation)
    await db.query('UPDATE users SET is_active = false WHERE user_id = $1', [user.user_id]);
    try {
      assert.equal((await call('GET', '/api/auth/me', token)).status, 200, 'still cached');
      await new Promise((r) => setTimeout(r, 200));
      assert.equal((await call('GET', '/api/auth/me', token)).status, 403, 'refreshed after the TTL');
    } finally {
      await db.query('UPDATE users SET is_active = true WHERE user_id = $1', [user.user_id]);
      authCache.invalidateUser(user.user_id);
    }
  });

  await t.test('AUTH_CACHE_TTL_MS=0 disables caching', async () => {
    process.env.AUTH_CACHE_TTL_MS = '0';
    authCache.clear();
    await call('GET', '/api/notifications/unread-count', token);
    const second = await countQueries(() => call('GET', '/api/notifications/unread-count', token));
    assert.equal(second, 4);
  });

  await t.test('admin-only chart images are not marked publicly cacheable', async () => {
    const res = await call('GET', '/api/analytics/charts/complaint_status.png', admin);
    assert.equal(res.status, 200);
    const cacheControl = res.headers.get('cache-control');
    assert.match(cacheControl, /private/);
    assert.doesNotMatch(cacheControl, /public/);
  });
});
