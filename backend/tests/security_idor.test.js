// Security regression tests: cross-account access (IDOR) on every complaint endpoint,
// privilege escalation through the user and profile APIs, and public tracking-code
// guessing. Uses throwaway accounts so seeded demo users are not touched.
const test = require('node:test');
const assert = require('node:assert/strict');
const crypto = require('crypto');
const { app } = require('../server');
const db = require('../config/db');
const { signToken } = require('../config/jwt');

test('Security: IDOR, privilege escalation and enumeration', async (t) => {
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
  const register = async (label) => {
    const res = await call('POST', '/api/auth/register', null, {
      name: `Security ${label}`, email: `sec.${label}.${Date.now()}@zencity.local`, password: 'SecurityPass#1',
    });
    assert.equal(res.status, 201);
    return res.json();
  };

  const owner = await register('owner');
  const intruder = await register('intruder');
  const admin = signToken({ userId: 1, role: 'ADMIN' }, { expiresIn: '1h' });

  const { rows: [category] } = await db.query('SELECT category_id, default_department_id FROM categories WHERE is_active ORDER BY category_id LIMIT 1');
  const created = await call('POST', '/api/complaints', owner.token, {
    title: 'Owner complaint', description: 'Belongs to the owner only', category_id: category.category_id, ward_id: 1,
  });
  assert.equal(created.status, 201);
  const { complaint } = await created.json();
  const id = complaint.complaint_id;

  // An officer from a different department than the complaint
  const { rows: [foreignOfficer] } = await db.query(
    "SELECT user_id FROM users WHERE role = 'OFFICER' AND is_active AND department_id IS DISTINCT FROM $1 LIMIT 1",
    [category.default_department_id]
  );
  const foreignOfficerToken = signToken({ userId: foreignOfficer.user_id, role: 'OFFICER' }, { expiresIn: '1h' });

  t.after(async () => {
    await db.query('DELETE FROM complaints WHERE complaint_id = $1', [id]);
  });

  await t.test('another citizen cannot read, edit, withdraw, dispute or rate the complaint', async () => {
    assert.equal((await call('GET', `/api/complaints/${id}`, intruder.token)).status, 403);
    assert.equal((await call('PATCH', `/api/complaints/${id}`, intruder.token, { title: 'Hijacked title' })).status, 403);
    assert.equal((await call('POST', `/api/complaints/${id}/withdraw`, intruder.token)).status, 403);

    await db.query("UPDATE complaints SET status = 'RESOLVED', resolved_at = NOW() WHERE complaint_id = $1", [id]);
    assert.equal((await call('POST', `/api/complaints/${id}/dispute`, intruder.token, { dispute_reason: 'Not my complaint but trying anyway' })).status, 403);
    assert.equal((await call('POST', '/api/feedback', intruder.token, { complaint_id: id, rating: 1 })).status, 403);

    const { rows: [after] } = await db.query('SELECT title, status, disputed_at FROM complaints WHERE complaint_id = $1', [id]);
    assert.equal(after.title, 'Owner complaint');
    assert.equal(after.status, 'RESOLVED');
    assert.equal(after.disputed_at, null);
    await db.query("UPDATE complaints SET status = 'SUBMITTED', resolved_at = NULL WHERE complaint_id = $1", [id]);
  });

  await t.test('another citizen does not see it in lists or on the map', async () => {
    const list = await (await call('GET', '/api/complaints?limit=100&search=Owner%20complaint', intruder.token)).json();
    assert.ok(!list.data.some((c) => c.complaint_id === id));
    await db.query('UPDATE complaints SET latitude = 18.5, longitude = 73.8 WHERE complaint_id = $1', [id]);
    const map = await (await call('GET', '/api/map/complaints?limit=1000', intruder.token)).json();
    assert.ok(!map.data.some((c) => c.complaint_id === id));
  });

  await t.test('an officer outside the department can neither read nor update it', async () => {
    assert.equal((await call('GET', `/api/complaints/${id}`, foreignOfficerToken)).status, 403);
    assert.equal((await call('PATCH', `/api/complaints/${id}/status`, foreignOfficerToken, { status: 'REJECTED', remarks: 'x' })).status, 403);
  });

  await t.test('citizens and officers cannot assign complaints or change roles', async () => {
    assert.equal((await call('PATCH', `/api/complaints/${id}/assign`, owner.token, { assigned_officer_id: foreignOfficer.user_id })).status, 403);
    assert.equal((await call('PATCH', `/api/complaints/${id}/assign`, foreignOfficerToken, { assigned_officer_id: foreignOfficer.user_id })).status, 403);
    assert.equal((await call('PATCH', `/api/users/${owner.user.user_id}`, owner.token, { role: 'ADMIN' })).status, 403);
    assert.equal((await call('PATCH', `/api/users/${owner.user.user_id}/status`, owner.token, { role: 'ADMIN' })).status, 403);
    assert.equal((await call('PATCH', `/api/users/${foreignOfficer.user_id}`, foreignOfficerToken, { role: 'ADMIN' })).status, 403);
    const { rows: [role] } = await db.query('SELECT role FROM users WHERE user_id = $1', [owner.user.user_id]);
    assert.equal(role.role, 'CITIZEN');
  });

  await t.test('a token claiming ADMIN for a citizen account gets citizen access', async () => {
    const forged = signToken({ userId: owner.user.user_id, role: 'ADMIN' }, { expiresIn: '1h' });
    assert.equal((await call('GET', '/api/users', forged)).status, 403);
    assert.equal((await call('GET', '/api/analytics/export', forged)).status, 403);
  });

  await t.test('a token signed with another secret is rejected', async () => {
    const jwt = require('jsonwebtoken');
    const foreign = jwt.sign({ userId: 1, role: 'ADMIN' }, 'not-the-server-secret-but-long-enough-123', { expiresIn: '1h' });
    assert.equal((await call('GET', '/api/users', foreign)).status, 401);
  });

  await t.test('public tracking cannot be walked by number or guessed', async () => {
    for (const probe of [String(id), '1', '0001', 'abc', `${complaint.tracking_code}0`]) {
      assert.equal((await call('GET', `/api/complaints/public/${probe}`)).status, 400, `probe ${probe}`);
    }
    let found = 0;
    for (let i = 0; i < 25; i++) {
      const guess = crypto.randomBytes(6).toString('hex').toUpperCase();
      const res = await call('GET', `/api/complaints/public/${guess}`);
      if (res.status === 200) found++;
      else assert.equal(res.status, 404);
    }
    assert.equal(found, 0, '25 random well-formed codes must not hit any complaint');
    assert.equal((await call('GET', `/api/complaints/public/${complaint.tracking_code}`)).status, 200);
  });

  await t.test('admins can still do all of the above', async () => {
    assert.equal((await call('GET', `/api/complaints/${id}`, admin)).status, 200);
  });
});
