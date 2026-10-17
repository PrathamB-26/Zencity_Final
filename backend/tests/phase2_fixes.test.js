// Regression tests for the Phase 2 roadmap changes (run against PostgreSQL).
const test = require('node:test');
const assert = require('node:assert/strict');
const jwt = require('jsonwebtoken');
const { app } = require('../server');
const { getJwtSecret } = require('../config/jwt');

test('Phase 2: removed legacy paths and enumeration defences', async (t) => {
  let server;
  let baseUrl;
  await new Promise((resolve) => {
    server = app.listen(0, () => {
      baseUrl = `http://127.0.0.1:${server.address().port}`;
      resolve();
    });
  });
  t.after(() => server.close());

  const post = (url, body) => fetch(`${baseUrl}${url}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });

  await t.test('purpose-bound JWT reset tokens are no longer accepted', async () => {
    const legacy = jwt.sign({ email: 'citizen1@zencity.local', userId: 14, purpose: 'password_reset' }, getJwtSecret(), { expiresIn: '15m' });
    const res = await post('/api/auth/reset-password', { token: legacy, newPassword: 'AnotherValidPass#2026' });
    assert.equal(res.status, 400);
  });

  await t.test('forgot-password no longer hands out a JWT reset token', async () => {
    const res = await post('/api/auth/forgot-password', { email: 'citizen1@zencity.local' });
    const data = await res.json();
    assert.equal(data.jwtResetToken, undefined);
  });

  await t.test('unknown email and wrong password get the same 401 response', async () => {
    const unknown = await post('/api/auth/login', { email: 'nobody-here@zencity.local', password: 'whatever-123' });
    const wrong = await post('/api/auth/login', { email: 'citizen1@zencity.local', password: 'definitely-wrong' });
    assert.equal(unknown.status, 401);
    assert.equal(wrong.status, 401);
    assert.equal((await unknown.json()).message, (await wrong.json()).message);
  });

  await t.test('the duplicate complaints.csv export route is gone', async () => {
    const res = await fetch(`${baseUrl}/api/analytics/export/complaints.csv`);
    assert.equal(res.status, 404);
  });
});
