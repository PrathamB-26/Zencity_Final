/* eslint-disable prefer-const */
const test = require('node:test');
const assert = require('node:assert/strict');
const { app } = require('../server');
const db = require('../config/db');

test('Phase 4: Predictive Resolution Time ML Engine Integration', async (t) => {
  let server;
  let baseUrl;
  let citizenToken;
  let otherCitizenToken;
  let complaintId;

  await new Promise((resolve) => {
    server = app.listen(0, () => {
      baseUrl = `http://127.0.0.1:${server.address().port}`;
      resolve();
    });
  });

  t.after(() => {
    server.closeAllConnections?.();
    server.close();
  });

  // Register primary citizen
  const reg1 = await fetch(`${baseUrl}/api/auth/register`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      name: 'ML Citizen One',
      email: `ml.citizen1.${Date.now()}@zencity.local`,
      password: 'password123',
    }),
  });
  assert.strictEqual(reg1.status, 201);
  const data1 = await reg1.json();
  citizenToken = data1.token;

  // Register secondary citizen
  const reg2 = await fetch(`${baseUrl}/api/auth/register`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      name: 'ML Citizen Two',
      email: `ml.citizen2.${Date.now()}@zencity.local`,
      password: 'password123',
    }),
  });
  assert.strictEqual(reg2.status, 201);
  const data2 = await reg2.json();
  otherCitizenToken = data2.token;

  // Create complaint for citizen 1
  const createRes = await fetch(`${baseUrl}/api/complaints`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${citizenToken}`,
    },
    body: JSON.stringify({
      title: 'Water pipe leaking at junction',
      description: 'Severe water leak on main road causing traffic delays.',
      category_id: 1,
      ward_id: 1,
      priority: 'HIGH',
      location_text: 'Junction 4',
      latitude: 19.076,
      longitude: 72.8777,
    }),
  });
  assert.strictEqual(createRes.status, 201);
  const created = await createRes.json();
  complaintId = created.complaint.complaint_id;

  await t.test('4.1 Rejects unauthenticated estimate request with HTTP 401', async () => {
    const res = await fetch(`${baseUrl}/api/complaints/${complaintId}/estimate`);
    assert.strictEqual(res.status, 401);
  });

  await t.test('4.2 Enforces RBAC / IDOR: another citizen cannot estimate this complaint', async () => {
    const res = await fetch(`${baseUrl}/api/complaints/${complaintId}/estimate`, {
      headers: { Authorization: `Bearer ${otherCitizenToken}` },
    });
    assert.strictEqual(res.status, 403);
  });

  await t.test('4.3 Owner receives valid resolution estimate and prediction structure', async () => {
    const res = await fetch(`${baseUrl}/api/complaints/${complaintId}/estimate`, {
      headers: { Authorization: `Bearer ${citizenToken}` },
    });
    assert.strictEqual(res.status, 200);
    const body = await res.json();
    assert.strictEqual(body.success, true);
    assert.strictEqual(body.complaint_id, complaintId);
    assert.strictEqual(body.priority, 'HIGH');
    assert.ok(body.prediction, 'Prediction payload must be present');
    assert.ok(typeof body.prediction.estimated_hours === 'number');
    assert.ok(typeof body.prediction.estimated_days === 'number');
    assert.strictEqual(body.prediction.sla_target_hours, 48);
    assert.ok(body.prediction.estimated_completion_date);
    assert.ok(body.prediction.confidence);
  });

  await t.test('4.4 Resolved complaints report resolved status and 0 remaining hours', async () => {
    // Temporarily mark complaint as RESOLVED directly in DB
    await db.query(
      "UPDATE complaints SET status = 'RESOLVED', resolved_at = NOW() WHERE complaint_id = $1",
      [complaintId]
    );

    const res = await fetch(`${baseUrl}/api/complaints/${complaintId}/estimate`, {
      headers: { Authorization: `Bearer ${citizenToken}` },
    });
    assert.strictEqual(res.status, 200);
    const body = await res.json();
    assert.strictEqual(body.success, true);
    assert.strictEqual(body.is_resolved, true);
    assert.strictEqual(body.prediction.estimated_hours, 0);
  });
});
