// Regression tests for the Phase 1 roadmap fixes: public tracking codes and
// complaint lifecycle integrity. They run against PostgreSQL when it is reachable
// and against the in-memory store otherwise.
const test = require('node:test');
const assert = require('node:assert/strict');
const { app } = require('../server');
const { signToken } = require('../config/jwt');
const db = require('../config/db');
const { checkStatusTransition, nextResolvedAt } = require('../controllers/complaintController');
const { readAdminInput } = require('../scripts/create-admin');

test('create-admin validates its input before touching the database', () => {
  assert.throws(() => readAdminInput({ ADMIN_EMAIL: 'not-an-email', ADMIN_PASSWORD: 'long-enough-password' }), /ADMIN_EMAIL/);
  assert.throws(() => readAdminInput({ ADMIN_EMAIL: 'ops@city.gov', ADMIN_PASSWORD: 'short' }), /ADMIN_PASSWORD/);
  assert.deepEqual(
    readAdminInput({ ADMIN_EMAIL: ' Ops@City.gov ', ADMIN_PASSWORD: 'long-enough-password' }),
    { email: 'ops@city.gov', name: 'Administrator', password: 'long-enough-password' }
  );
});

const ADMIN = { userId: 1, role: 'ADMIN', email: 'admin@zencity.local', name: 'Admin' };

function token(payload) {
  return signToken(payload, { expiresIn: '1h' });
}

async function getComplaint(id) {
  if (db.isPostgresAvailable()) {
    const r = await db.query('SELECT * FROM complaints WHERE complaint_id = $1', [id]);
    return r.rows[0];
  }
  return db.getMemoryDb().complaints.find((c) => c.complaint_id === id);
}

async function setComplaint(id, fields) {
  if (db.isPostgresAvailable()) {
    const keys = Object.keys(fields);
    const sets = keys.map((k, i) => `${k} = $${i + 2}`).join(', ');
    await db.query(`UPDATE complaints SET ${sets} WHERE complaint_id = $1`, [id, ...keys.map((k) => fields[k])]);
    return;
  }
  Object.assign(db.getMemoryDb().complaints.find((c) => c.complaint_id === id), fields);
}

async function findOfficers() {
  if (db.isPostgresAvailable()) {
    const r = await db.query("SELECT user_id, department_id FROM users WHERE role = 'OFFICER' AND is_active = true AND department_id IS NOT NULL ORDER BY user_id");
    return r.rows;
  }
  return db.getMemoryDb().users.filter((u) => u.role === 'OFFICER' && u.is_active && u.department_id);
}

async function anyComplaintId() {
  if (db.isPostgresAvailable()) {
    const r = await db.query('SELECT complaint_id FROM complaints ORDER BY complaint_id LIMIT 1');
    return r.rows[0].complaint_id;
  }
  return db.getMemoryDb().complaints[0].complaint_id;
}

test('Phase 1: public tracking codes and lifecycle integrity', async (t) => {
  await db.checkDatabaseConnection();
  let server;
  let baseUrl;
  await new Promise((resolve) => {
    server = app.listen(0, () => {
      baseUrl = `http://127.0.0.1:${server.address().port}`;
      resolve();
    });
  });
  t.after(() => server.close());

  const adminHeaders = { Authorization: `Bearer ${token(ADMIN)}`, 'Content-Type': 'application/json' };
  const complaintId = await anyComplaintId();
  const original = { ...(await getComplaint(complaintId)) };
  t.after(async () => {
    await setComplaint(complaintId, {
      status: original.status,
      assigned_officer_id: original.assigned_officer_id,
      department_id: original.department_id,
      resolved_at: original.resolved_at,
    });
  });

  await t.test('public docket no longer accepts sequential complaint IDs', async () => {
    const res = await fetch(`${baseUrl}/api/complaints/public/${complaintId}`);
    assert.equal(res.status, 400);
  });

  await t.test('unknown tracking code returns 404', async () => {
    const res = await fetch(`${baseUrl}/api/complaints/public/000000000000`);
    assert.equal(res.status, 404);
  });

  await t.test('valid tracking code returns status-level fields only', async () => {
    const c = await getComplaint(complaintId);
    assert.match(c.tracking_code, /^[0-9A-F]{12}$/);
    const res = await fetch(`${baseUrl}/api/complaints/public/${c.tracking_code.toLowerCase()}`);
    assert.equal(res.status, 200);
    const { complaint } = await res.json();
    assert.equal(complaint.tracking_code, c.tracking_code);
    for (const hidden of ['description', 'image', 'latitude', 'longitude', 'location_text', 'officer_name', 'user_id', 'citizen_email', 'citizen_phone']) {
      assert.equal(complaint[hidden], undefined, `${hidden} must not be public`);
    }
    for (const h of complaint.history) {
      assert.equal(h.remarks, undefined, 'history remarks must not be public');
    }
  });

  await t.test('state-machine helper: admin cannot jump to arbitrary states', () => {
    const rejection = checkStatusTransition({ status: 'CLOSED' }, 'SUBMITTED', 'ADMIN', 'reason');
    assert.equal(rejection.status, 400);
    assert.equal(checkStatusTransition({ status: 'SUBMITTED' }, 'RESOLVED', 'ADMIN', 'x').status, 400);
  });

  await t.test('state-machine helper: admin reopen requires remarks', () => {
    assert.equal(checkStatusTransition({ status: 'RESOLVED' }, 'IN_PROGRESS', 'ADMIN', null).status, 422);
    assert.equal(checkStatusTransition({ status: 'RESOLVED' }, 'IN_PROGRESS', 'ADMIN', 'Crew left debris'), null);
    assert.equal(checkStatusTransition({ status: 'RESOLVED' }, 'IN_PROGRESS', 'OFFICER', 'x').status, 400);
  });

  await t.test('state-machine helper: ASSIGNED requires an officer', () => {
    assert.equal(checkStatusTransition({ status: 'SUBMITTED', assigned_officer_id: null }, 'ASSIGNED', 'ADMIN', null).status, 409);
  });

  await t.test('nextResolvedAt clears the timestamp when a case reopens', () => {
    const when = new Date('2026-01-01T00:00:00Z');
    assert.equal(nextResolvedAt({ resolved_at: when }, 'IN_PROGRESS'), null);
    assert.equal(nextResolvedAt({ resolved_at: when }, 'CLOSED'), when);
    assert.equal(nextResolvedAt({ resolved_at: when }, 'RESOLVED'), when);
  });

  await t.test('admin reopen via API clears resolved_at', async () => {
    await setComplaint(complaintId, { status: 'RESOLVED', resolved_at: new Date() });
    const res = await fetch(`${baseUrl}/api/complaints/${complaintId}/status`, {
      method: 'PATCH',
      headers: adminHeaders,
      body: JSON.stringify({ status: 'IN_PROGRESS', remarks: 'Citizen reported the leak is back.' }),
    });
    assert.equal(res.status, 200);
    const after = await getComplaint(complaintId);
    assert.equal(after.status, 'IN_PROGRESS');
    assert.equal(after.resolved_at, null);
  });

  await t.test('admin cannot force an illegal transition via API', async () => {
    await setComplaint(complaintId, { status: 'CLOSED' });
    const res = await fetch(`${baseUrl}/api/complaints/${complaintId}/status`, {
      method: 'PATCH',
      headers: adminHeaders,
      body: JSON.stringify({ status: 'SUBMITTED', remarks: 'try' }),
    });
    assert.equal(res.status, 400);
    assert.equal((await getComplaint(complaintId)).status, 'CLOSED');
  });

  await t.test('department-only assignment does not create an officer-less ASSIGNED complaint', async () => {
    await setComplaint(complaintId, { status: 'SUBMITTED', assigned_officer_id: null });
    const [officer] = await findOfficers();
    const res = await fetch(`${baseUrl}/api/complaints/${complaintId}/assign`, {
      method: 'PATCH',
      headers: adminHeaders,
      body: JSON.stringify({ department_id: officer.department_id }),
    });
    assert.equal(res.status, 200);
    const body = await res.json();
    assert.equal(body.status, 'SUBMITTED');
    const after = await getComplaint(complaintId);
    assert.equal(after.status, 'SUBMITTED');
    assert.equal(after.assigned_officer_id, null);
    assert.equal(after.department_id, officer.department_id);
  });

  await t.test('assigning an officer from a different department is rejected', async () => {
    await setComplaint(complaintId, { status: 'SUBMITTED', assigned_officer_id: null });
    const officers = await findOfficers();
    const a = officers[0];
    const b = officers.find((o) => o.department_id !== a.department_id);
    if (!b) return t.skip('Seed data has officers in only one department');
    const res = await fetch(`${baseUrl}/api/complaints/${complaintId}/assign`, {
      method: 'PATCH',
      headers: adminHeaders,
      body: JSON.stringify({ department_id: b.department_id, assigned_officer_id: a.user_id }),
    });
    assert.equal(res.status, 422);
    assert.equal((await getComplaint(complaintId)).status, 'SUBMITTED');
  });

  await t.test('assigning a matching officer moves the complaint to ASSIGNED', async () => {
    await setComplaint(complaintId, { status: 'SUBMITTED', assigned_officer_id: null });
    const [officer] = await findOfficers();
    const res = await fetch(`${baseUrl}/api/complaints/${complaintId}/assign`, {
      method: 'PATCH',
      headers: adminHeaders,
      body: JSON.stringify({ department_id: officer.department_id, assigned_officer_id: officer.user_id }),
    });
    assert.equal(res.status, 200);
    const after = await getComplaint(complaintId);
    assert.equal(after.status, 'ASSIGNED');
    assert.equal(after.assigned_officer_id, officer.user_id);
  });
});
