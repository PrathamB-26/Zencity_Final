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

test('Phase 2: service layer behaviour on PostgreSQL', async (t) => {
  const db = require('../config/db');
  const { signToken } = require('../config/jwt');
  const tokenService = require('../services/tokenService');
  let server;
  let baseUrl;
  await new Promise((resolve) => {
    server = app.listen(0, () => {
      baseUrl = `http://127.0.0.1:${server.address().port}`;
      resolve();
    });
  });
  t.after(() => server.close());

  const tokenFor = (payload) => signToken(payload, { expiresIn: '1h' });
  const call = (method, url, tok, body) => fetch(`${baseUrl}${url}`, {
    method,
    headers: { 'Content-Type': 'application/json', ...(tok ? { Authorization: `Bearer ${tok}` } : {}) },
    body: body ? JSON.stringify(body) : undefined,
  });
  const admin = tokenFor({ userId: 1, role: 'ADMIN' });

  // Fixture: two officers of one department, a citizen, and a complaint in that department
  const { rows: [officerA] } = await db.query(
    `SELECT u.user_id, u.department_id FROM users u
      WHERE u.role = 'OFFICER' AND u.is_active AND u.department_id IN (
        SELECT department_id FROM users WHERE role = 'OFFICER' AND is_active GROUP BY department_id HAVING COUNT(*) >= 2)
      ORDER BY u.user_id LIMIT 1`
  );
  const { rows: [officerB] } = await db.query(
    "SELECT user_id FROM users WHERE role = 'OFFICER' AND is_active AND department_id = $1 AND user_id <> $2 ORDER BY user_id LIMIT 1",
    [officerA.department_id, officerA.user_id]
  );
  const { rows: [citizen] } = await db.query("SELECT user_id FROM users WHERE role = 'CITIZEN' AND is_active ORDER BY user_id LIMIT 1");
  const { rows: [category] } = await db.query('SELECT category_id FROM categories WHERE default_department_id = $1 AND is_active LIMIT 1', [officerA.department_id]);
  const citizenTok = tokenFor({ userId: citizen.user_id, role: 'CITIZEN' });
  const officerATok = tokenFor({ userId: officerA.user_id, role: 'OFFICER' });

  const created = await call('POST', '/api/complaints', citizenTok, {
    title: 'Phase 2 scope probe', description: 'Created by phase2_fixes.test.js', category_id: category.category_id, ward_id: 1,
  });
  assert.equal(created.status, 201);
  const complaintId = (await created.json()).complaint.complaint_id;
  // Assigned to officer B, so officer A only shares the department
  assert.equal((await call('PATCH', `/api/complaints/${complaintId}/assign`, admin, { assigned_officer_id: officerB.user_id })).status, 200);

  await t.test('officers can open department complaints but not see the reporter contact', async () => {
    const res = await call('GET', `/api/complaints/${complaintId}`, officerATok);
    assert.equal(res.status, 200);
    const { complaint } = await res.json();
    assert.equal(complaint.citizen_email, null);
    assert.equal(complaint.citizen_phone, null);
  });

  await t.test('officer list defaults to their own queue; assigned=all adds the department', async () => {
    const mine = await (await call('GET', '/api/complaints?limit=100&search=Phase%202%20scope%20probe', officerATok)).json();
    assert.ok(!mine.data.some((c) => c.complaint_id === complaintId));
    const all = await (await call('GET', '/api/complaints?limit=100&assigned=all&search=Phase%202%20scope%20probe', officerATok)).json();
    assert.ok(all.data.some((c) => c.complaint_id === complaintId));
  });

  await t.test('the map uses the same visibility rule', async () => {
    await db.query('UPDATE complaints SET latitude = 18.5, longitude = 73.8 WHERE complaint_id = $1', [complaintId]);
    const map = await (await call('GET', '/api/map/complaints?limit=1000', officerATok)).json();
    assert.ok(map.data.some((c) => c.complaint_id === complaintId));
  });

  await t.test('LIKE wildcards in search are matched literally', async () => {
    const res = await (await call('GET', '/api/complaints?limit=5&search=%25%25%25', admin)).json();
    assert.equal(res.pagination.total, 0);
  });

  await t.test('edits use the filing rules and leave an audit entry', async () => {
    await db.query("UPDATE complaints SET status = 'SUBMITTED', assigned_officer_id = NULL WHERE complaint_id = $1", [complaintId]);
    assert.equal((await call('PATCH', `/api/complaints/${complaintId}`, citizenTok, { title: 'ab' })).status, 422);
    const ok = await call('PATCH', `/api/complaints/${complaintId}`, citizenTok, { title: 'Phase 2 scope probe (edited)' });
    assert.equal(ok.status, 200);
    const { rows } = await db.query(
      "SELECT remarks FROM complaint_status_history WHERE complaint_id = $1 AND remarks LIKE 'Complaint details edited%'",
      [complaintId]
    );
    assert.equal(rows.length, 1);
    assert.match(rows[0].remarks, /title/);
  });

  await t.test('withdrawing notifies the assigned officer', async () => {
    await db.query("UPDATE complaints SET status = 'ASSIGNED', assigned_officer_id = $2 WHERE complaint_id = $1", [complaintId, officerB.user_id]);
    assert.equal((await call('POST', `/api/complaints/${complaintId}/withdraw`, citizenTok)).status, 200);
    const { rows } = await db.query(
      "SELECT 1 FROM notifications WHERE complaint_id = $1 AND user_id = $2 AND type = 'COMPLAINT_WITHDRAWN'",
      [complaintId, officerB.user_id]
    );
    assert.equal(rows.length, 1);
  });

  await t.test('deactivating an officer returns their open cases for reassignment', async () => {
    await db.query("UPDATE complaints SET status = 'IN_PROGRESS', assigned_officer_id = $2 WHERE complaint_id = $1", [complaintId, officerB.user_id]);
    try {
      const res = await call('PATCH', `/api/users/${officerB.user_id}/status`, admin, { is_active: false });
      assert.equal(res.status, 200);
      assert.ok((await res.json()).released_complaints >= 1);
      const { rows: [after] } = await db.query('SELECT status, assigned_officer_id FROM complaints WHERE complaint_id = $1', [complaintId]);
      assert.equal(after.status, 'SUBMITTED');
      assert.equal(after.assigned_officer_id, null);
    } finally {
      await call('PATCH', `/api/users/${officerB.user_id}/status`, admin, { is_active: true });
    }
  });

  await t.test('is_active must be a boolean', async () => {
    const res = await call('PATCH', `/api/users/${officerB.user_id}/status`, admin, { is_active: 'nope' });
    assert.equal(res.status, 422);
  });

  await t.test('inactive categories do not accept new complaints', async () => {
    const createdCat = await call('POST', '/api/categories', admin, {
      category_name: `Phase 2 inactive probe ${Date.now()}`, category_group: 'Testing', default_department_id: officerA.department_id,
    });
    assert.equal(createdCat.status, 201);
    const categoryId = (await createdCat.json()).data.category_id;
    try {
      assert.equal((await call('PATCH', `/api/categories/${categoryId}/status`, admin)).status, 200);
      const res = await call('POST', '/api/complaints', citizenTok, {
        title: 'Inactive category probe', description: 'Should be rejected', category_id: categoryId, ward_id: 1,
      });
      assert.equal(res.status, 422);
    } finally {
      await db.query('DELETE FROM categories WHERE category_id = $1', [categoryId]);
      require('../config/cache').invalidate('ref:categories');
    }
  });

  await t.test('the revoked-token cache drops expired entries', async () => {
    await tokenService.revokeToken('phase2-expiring-token', null, new Date(Date.now() + 50));
    const before = tokenService._revokedCacheSizeForTests();
    tokenService._pruneRevokedCacheForTests(Date.now() + 1000);
    assert.ok(tokenService._revokedCacheSizeForTests() < before);
  });

  t.after(async () => {
    await db.query('DELETE FROM complaints WHERE complaint_id = $1', [complaintId]);
  });
});
