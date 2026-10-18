// Regression tests for the Phase 3 roadmap changes: self-service profile edits and
// authenticated password change (run against PostgreSQL).
const test = require('node:test');
const assert = require('node:assert/strict');
const { app } = require('../server');

test('Phase 3: account management', async (t) => {
  let server;
  let baseUrl;
  await new Promise((resolve) => {
    server = app.listen(0, () => {
      baseUrl = `http://127.0.0.1:${server.address().port}`;
      resolve();
    });
  });
  t.after(() => server.close());

  const call = (method, url, token, body) => fetch(`${baseUrl}${url}`, {
    method,
    headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) },
    body: body ? JSON.stringify(body) : undefined,
  });

  // A throwaway citizen so password changes never touch the seeded demo accounts
  const email = `phase3.${Date.now()}@zencity.local`;
  const reg = await call('POST', '/api/auth/register', null, { name: 'Phase Three', email, password: 'OriginalPass#1' });
  assert.equal(reg.status, 201);
  let { token } = await reg.json();

  await t.test('PATCH /auth/me updates name and phone and returns the profile', async () => {
    const res = await call('PATCH', '/api/auth/me', token, { name: 'Phase Three Renamed', phone: '+91 98765 43210' });
    assert.equal(res.status, 200);
    const { user } = await res.json();
    assert.equal(user.name, 'Phase Three Renamed');
    assert.equal(user.phone, '+91 98765 43210');
    assert.equal(user.email, email);
  });

  await t.test('PATCH /auth/me validates its fields and ignores role changes', async () => {
    assert.equal((await call('PATCH', '/api/auth/me', token, { name: 'x' })).status, 422);
    assert.equal((await call('PATCH', '/api/auth/me', token, { phone: 'not a phone' })).status, 422);
    assert.equal((await call('PATCH', '/api/auth/me', token, {})).status, 422);
    const res = await call('PATCH', '/api/auth/me', token, { name: 'Phase Three', role: 'ADMIN' });
    assert.equal((await res.json()).user.role, 'CITIZEN');
  });

  await t.test('PATCH /auth/me requires authentication', async () => {
    assert.equal((await call('PATCH', '/api/auth/me', null, { name: 'Nobody' })).status, 401);
  });

  await t.test('change-password rejects a wrong current password', async () => {
    const res = await call('POST', '/api/auth/change-password', token, { currentPassword: 'WrongPass#1', newPassword: 'BrandNewPass#2' });
    assert.equal(res.status, 422);
    assert.match((await res.json()).message, /current password is incorrect/i);
  });

  await t.test('change-password rejects reusing the same password and short passwords', async () => {
    assert.equal((await call('POST', '/api/auth/change-password', token, { currentPassword: 'OriginalPass#1', newPassword: 'OriginalPass#1' })).status, 422);
    assert.equal((await call('POST', '/api/auth/change-password', token, { currentPassword: 'OriginalPass#1', newPassword: 'short' })).status, 422);
  });

  await t.test('change-password signs out other sessions but keeps this one', async () => {
    const otherSession = (await (await call('POST', '/api/auth/login', null, { email, password: 'OriginalPass#1' })).json()).token;
    await new Promise((r) => setTimeout(r, 5));

    const res = await call('POST', '/api/auth/change-password', token, { currentPassword: 'OriginalPass#1', newPassword: 'BrandNewPass#2' });
    assert.equal(res.status, 200);
    const fresh = (await res.json()).token;
    assert.ok(fresh);

    assert.equal((await call('GET', '/api/auth/me', otherSession)).status, 401, 'other sessions are revoked');
    assert.equal((await call('GET', '/api/auth/me', fresh)).status, 200, 'the returned token works');
    assert.equal((await call('POST', '/api/auth/login', null, { email, password: 'OriginalPass#1' })).status, 401);
    assert.equal((await call('POST', '/api/auth/login', null, { email, password: 'BrandNewPass#2' })).status, 200);
    token = fresh;
  });
});
