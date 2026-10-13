const { test, describe, before, after } = require('node:test');
const assert = require('node:assert/strict');
const app = require('../server');

// Regression tests for defects found in the project audit (assignment guards, FK validation,
// CSV formula injection, token-in-URL, officer PII, password policy).
describe('Audit regressions', { concurrency: 1 }, () => {
  const port = 5262;
  const baseUrl = `http://127.0.0.1:${port}`;
  let server;
  let admin;
  let citizen;
  let officer;

  const json = (token, body, method = 'POST') => ({
    method,
    headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const get = (path, token) => fetch(`${baseUrl}${path}`, { headers: token ? { Authorization: `Bearer ${token}` } : {} });
  const login = async (email) => {
    const res = await fetch(`${baseUrl}/api/auth/login`, json(null, { email, password: 'password123' }));
    const data = await res.json();
    return { token: data.token, user: data.user };
  };

  before(async () => {
    server = app.startServer(port);
    admin = await login('admin@zencity.local');
    citizen = await login('citizen1@zencity.local');
    officer = await login('officer.road1@zencity.local');
  });

  after(async () => {
    if (app.stopServer) await app.stopServer();
  });

  const newComplaint = async (overrides = {}) => {
    const res = await fetch(`${baseUrl}/api/complaints`, json(citizen.token, {
      title: 'Regression probe complaint',
      description: 'Probe description for regression tests',
      category_id: 1,
      ward_id: 1,
      ...overrides,
    }));
    return { res, body: await res.json() };
  };

  test('a non-existent ward_id or category_id returns 400, not 500', async () => {
    const badWard = await newComplaint({ ward_id: 99999 });
    assert.equal(badWard.res.status, 400);
    const badCat = await newComplaint({ category_id: 99999 });
    assert.equal(badCat.res.status, 400);
  });

  test('assigning a complaint to a non-officer account is rejected', async () => {
    const { body } = await newComplaint();
    const id = body.complaint.complaint_id;
    const res = await fetch(`${baseUrl}/api/complaints/${id}/assign`,
      json(admin.token, { assigned_officer_id: citizen.user.user_id }, 'PATCH'));
    assert.equal(res.status, 422);
  });

  test('assigning a complaint that is already closed is rejected with 409', async () => {
    const list = await (await get('/api/complaints?status=CLOSED&limit=1', admin.token)).json();
    const closed = (list.data || list.complaints || [])[0];
    if (!closed) return; // no closed complaint in this dataset
    const res = await fetch(`${baseUrl}/api/complaints/${closed.complaint_id}/assign`,
      json(admin.token, { assigned_officer_id: officer.user.user_id }, 'PATCH'));
    assert.equal(res.status, 409);
  });

  test('assigning only an officer keeps the complaint department', async () => {
    const { body } = await newComplaint();
    const id = body.complaint.complaint_id;
    const before = body.complaint.department_id;
    const res = await fetch(`${baseUrl}/api/complaints/${id}/assign`,
      json(admin.token, { assigned_officer_id: officer.user.user_id }, 'PATCH'));
    assert.equal(res.status, 200);
    const after = await (await get(`/api/complaints/${id}`, admin.token)).json();
    assert.ok(after.complaint.department_id, 'department must not be wiped');
    assert.ok(before === null || after.complaint.department_id === before || after.complaint.department_id === officer.user.department_id);
  });

  test('citizens cannot file a CRITICAL complaint; staff can raise priority on assignment', async () => {
    const crit = await newComplaint({ priority: 'CRITICAL' });
    assert.equal(crit.res.status, 422);

    const { body } = await newComplaint({ priority: 'HIGH' });
    const id = body.complaint.complaint_id;
    assert.equal(body.complaint.priority, 'HIGH');
    const res = await fetch(`${baseUrl}/api/complaints/${id}/assign`,
      json(admin.token, { assigned_officer_id: officer.user.user_id, priority: 'CRITICAL' }, 'PATCH'));
    assert.equal(res.status, 200);
    const detail = (await (await get(`/api/complaints/${id}`, admin.token)).json()).complaint;
    assert.equal(detail.priority, 'CRITICAL');
    const hours = (new Date(detail.due_date) - new Date(detail.created_at)) / 3600000;
    assert.ok(Math.abs(hours - 24) < 0.1, `CRITICAL SLA should be 24h, got ${hours}`);

    const bad = await fetch(`${baseUrl}/api/complaints/${id}/assign`,
      json(admin.token, { assigned_officer_id: officer.user.user_id, priority: 'URGENT' }, 'PATCH'));
    assert.equal(bad.status, 422);
  });

  test('the JWT in a ?token= query string is not accepted', async () => {
    const res = await get(`/api/auth/me?token=${encodeURIComponent(admin.token)}`);
    assert.equal(res.status, 401);
    const ok = await get('/api/auth/me', admin.token);
    assert.equal(ok.status, 200);
  });

  test('CSV export neutralizes spreadsheet formulas in text cells', async () => {
    const { res } = await newComplaint({ title: '=HYPERLINK("http://evil.example","x")' });
    assert.equal(res.status, 201);
    const csv = await (await get('/api/analytics/export?format=csv', admin.token)).text();
    const row = csv.split('\n').find((l) => l.includes('HYPERLINK'));
    assert.ok(row, 'exported row present');
    assert.ok(!/(^|,)"?=HYPERLINK/.test(row), 'cell must not start with =');
    assert.match(row, /'=HYPERLINK/);
  });

  test('an officer does not see citizen contact details on complaints not assigned to them', async () => {
    const list = await (await get('/api/complaints?limit=100', admin.token)).json();
    const all = list.data || list.complaints || [];
    const other = all.find((c) => c.department_id === officer.user.department_id
      && c.assigned_officer_id !== officer.user.user_id);
    if (!other) return;
    const res = await get(`/api/complaints/${other.complaint_id}`, officer.token);
    if (res.status !== 200) return;
    const detail = await res.json();
    assert.equal(detail.complaint.citizen_email ?? null, null);
    assert.equal(detail.complaint.citizen_phone ?? null, null);
  });

  test('registration rejects passwords shorter than 8 characters', async () => {
    const res = await fetch(`${baseUrl}/api/auth/register`, json(null, {
      name: 'Short Pass', email: `short${Date.now()}@example.com`, password: 'abc1234',
    }));
    assert.equal(res.status, 422);
  });
});
