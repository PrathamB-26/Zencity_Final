const test = require('node:test');
const assert = require('node:assert/strict');
const { app } = require('../server');
const { signToken } = require('../config/jwt');
const { sendStatusUpdateEmail } = require('../services/emailService');
const { VALID_TRANSITIONS } = require('../controllers/complaintController');
const cache = require('../config/cache');
const db = require('../config/db');

function makeToken(payload) {
  return signToken(payload, { expiresIn: '1h' });
}

test('ZenCity Audit 10/10 New Features Verification', async (t) => {
  let server;
  let baseUrl;

  await new Promise((resolve) => {
    server = app.listen(0, () => {
      const port = server.address().port;
      baseUrl = `http://127.0.0.1:${port}`;
      resolve();
    });
  });

  t.after(() => {
    server.close();
  });

  // 1. PATCH /api/complaints/:id returns 400 if status is not SUBMITTED
  await t.test('1. PATCH /api/complaints/:id returns 400 if status is not SUBMITTED', async () => {
    // User 14 is a valid CITIZEN in the seed data
    const mDb = db.getMemoryDb();
    let complaint = mDb.complaints.find((c) => c.user_id === 14 && c.status !== 'SUBMITTED');
    if (!complaint) {
      complaint = mDb.complaints.find((c) => c.user_id === 14) || mDb.complaints[0];
      complaint.user_id = 14;
      complaint.status = 'IN_PROGRESS';
    }

    const token = makeToken({ userId: 14, role: 'CITIZEN' });
    const res = await fetch(`${baseUrl}/api/complaints/${complaint.complaint_id}`, {
      method: 'PATCH',
      headers: {
        Authorization: `Bearer ${token}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ title: 'Attempt to edit non-submitted complaint' }),
    });

    assert.equal(res.status, 400, 'Must return HTTP 400 when editing non-SUBMITTED complaint');
    const data = await res.json();
    assert.equal(data.success, false);
    assert.match(data.message, /only submitted complaints can be edited/i);
  });

  // 2. POST /api/complaints/:id/withdraw returns 403 if not the owning citizen
  await t.test('2. POST /api/complaints/:id/withdraw returns 403 if not the owning citizen', async () => {
    const mDb = db.getMemoryDb();
    let complaint = mDb.complaints.find((c) => c.user_id === 14);
    if (!complaint) {
      complaint = mDb.complaints[0];
      complaint.user_id = 14;
    }
    complaint.status = 'SUBMITTED';

    // User 15 is another valid CITIZEN (not the owner of complaint 14)
    const nonOwnerToken = makeToken({ userId: 15, role: 'CITIZEN' });
    const res = await fetch(`${baseUrl}/api/complaints/${complaint.complaint_id}/withdraw`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${nonOwnerToken}`,
        'Content-Type': 'application/json',
      },
    });

    assert.equal(res.status, 403, 'Must return HTTP 403 when withdrawing another user complaint');
    const data = await res.json();
    assert.equal(data.success, false);
    assert.match(data.message, /only withdraw your own complaints/i);
  });

  // 3. GET /api/notifications/unread-count returns a number
  await t.test('3. GET /api/notifications/unread-count returns a number', async () => {
    const token = makeToken({ userId: 14, role: 'CITIZEN' });
    const res = await fetch(`${baseUrl}/api/notifications/unread-count`, {
      headers: { Authorization: `Bearer ${token}` },
    });

    assert.equal(res.status, 200, 'Must return HTTP 200');
    const data = await res.json();
    assert.equal(data.success, true);
    assert.equal(typeof data.unread_count, 'number', 'unread_count must be a number');
    assert.ok(data.unread_count >= 0, 'unread_count must be non-negative');
  });

  // 4. GET /api/analytics/export/complaints.csv returns 401 without a token
  await t.test('4. GET /api/analytics/export/complaints.csv returns 401 without a token', async () => {
    const res = await fetch(`${baseUrl}/api/analytics/export/complaints.csv`);
    assert.equal(res.status, 401, 'Must reject unauthenticated CSV export request with 401');
    const data = await res.json();
    assert.equal(data.success, false);
  });

  // 5. GET /api/analytics/export/complaints.csv returns 403 for CITIZEN role
  await t.test('5. GET /api/analytics/export/complaints.csv returns 403 for CITIZEN role', async () => {
    const citizenToken = makeToken({ userId: 14, role: 'CITIZEN' });
    const res = await fetch(`${baseUrl}/api/analytics/export/complaints.csv`, {
      headers: { Authorization: `Bearer ${citizenToken}` },
    });

    assert.equal(res.status, 403, 'Must reject CITIZEN role from accessing admin CSV export');
    const data = await res.json();
    assert.equal(data.success, false);
  });

  // 6. Test email service sendStatusUpdateEmail in dev mode logs and returns { success: true, mode: 'dev_console' }
  await t.test('6. Email service sendStatusUpdateEmail returns success and dev_console mode', async () => {
    const prevEnv = process.env.NODE_ENV;
    process.env.NODE_ENV = 'development';
    try {
      const emailResult = await sendStatusUpdateEmail({
        toEmail: 'citizen@zencity.test',
        toName: 'Citizen Jane',
        complaintId: 42,
        complaintTitle: 'Burst Water Pipe',
        oldStatus: 'SUBMITTED',
        newStatus: 'ASSIGNED',
        remarks: 'Assigned to Water Works Department',
      });

      assert.equal(emailResult.success, true);
      assert.equal(emailResult.mode, 'dev_console');
      assert.equal(emailResult.delivered, false);
    } finally {
      process.env.NODE_ENV = prevEnv;
    }
  });

  // 7. Test WITHDRAWN appears in VALID_TRANSITIONS keys
  await t.test('7. WITHDRAWN appears in VALID_TRANSITIONS keys', () => {
    assert.ok(Object.keys(VALID_TRANSITIONS).includes('WITHDRAWN'), 'WITHDRAWN must be present in VALID_TRANSITIONS');
    assert.deepEqual(VALID_TRANSITIONS.WITHDRAWN, [], 'WITHDRAWN must be a terminal state with empty transitions array');
    assert.ok(VALID_TRANSITIONS.SUBMITTED.includes('WITHDRAWN'), 'SUBMITTED must allow transition to WITHDRAWN');
    assert.ok(VALID_TRANSITIONS.ASSIGNED.includes('WITHDRAWN'), 'ASSIGNED must allow transition to WITHDRAWN');
  });

  // 8. Test the in-memory cache (backend/config/cache.js) correctly evicts entries after TTL
  await t.test('8. In-memory cache correctly stores and evicts entries after TTL', async () => {
    cache.set('ttl_test_key', { sample: 'data' }, 50); // 50ms TTL
    assert.deepEqual(cache.get('ttl_test_key'), { sample: 'data' }, 'Cache must return value before TTL expiration');

    await new Promise((resolve) => setTimeout(resolve, 60));
    assert.equal(cache.get('ttl_test_key'), null, 'Cache must evict entry after TTL expires');

    cache.set('invalidate_test_key', 'val', 5000);
    cache.invalidate('invalidate_test_key');
    assert.equal(cache.get('invalidate_test_key'), null, 'Invalidated key must return null immediately');
  });
});
