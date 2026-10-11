const { test, describe, before, after } = require('node:test');
const assert = require('node:assert/strict');
const bcrypt = require('bcryptjs');
const app = require('../server');
const db = require('../config/db');

describe('Phase 6: End-to-End Municipal Integration Workflows & Regression Prevention', { concurrency: 1 }, () => {
  let server;
  let baseUrl;
  const port = 5210;

  before(async () => {
    server = app.startServer(port);
    baseUrl = `http://127.0.0.1:${port}`;

    try {
      const adminRes = await fetch(`${baseUrl}/api/auth/login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: adminEmail, password: 'password123' }),
      });
      const adminData = await adminRes.json();
      if (adminData.token) adminToken = adminData.token;

      const officerRes = await fetch(`${baseUrl}/api/auth/login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: officerEmail, password: 'password123' }),
      });
      const officerData = await officerRes.json();
      if (officerData.token) officerToken = officerData.token;

      const citizenRes = await fetch(`${baseUrl}/api/auth/login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: 'citizen1@zencity.local', password: 'password123' }),
      });
      const citizenData = await citizenRes.json();
      if (citizenData.token) {
        citizenToken = citizenData.token;
        citizenUserId = citizenData.user.user_id;
      }
    } catch {
      // In-memory fallback
    }
  });

  after(async () => {
    if (app.stopServer) {
      await app.stopServer();
    }
  });

  // State shared across user journey steps
  let citizenToken = '';
  let citizenUserId = null;
  let citizenEmail = '';
  const citizenPassword = 'SecureCitizenPassword#2026';

  let officerToken = '';
  const officerEmail = 'officer.road1@zencity.local';

  let adminToken = '';
  const adminEmail = 'admin@zencity.local';

  let createdComplaintId = null;

  // ==========================================================================
  // 1. Citizen Registration, Authentication & Security Guards
  // ==========================================================================
  describe('1. Citizen Registration & Authentication Journey', () => {
    test('Registration rejects weak password (< 6 chars) with HTTP 422', async () => {
      const res = await fetch(`${baseUrl}/api/auth/register`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: 'Jane Citizen',
          email: 'jane.citizen@zencity.test',
          password: '123',
        }),
      });
      assert.strictEqual(res.status, 422);
      const data = await res.json();
      assert.strictEqual(data.success, false);
      assert.match(data.message, /at least 6 characters/i);
    });

    test('Registration rejects invalid email format with HTTP 422', async () => {
      const res = await fetch(`${baseUrl}/api/auth/register`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: 'Jane Citizen',
          email: 'not-an-email-address',
          password: citizenPassword,
        }),
      });
      assert.strictEqual(res.status, 422);
      const data = await res.json();
      assert.strictEqual(data.success, false);
      assert.match(data.message, /valid email address/i);
    });

    test('Registration successfully registers Citizen and forces CITIZEN role regardless of payload', async () => {
      citizenEmail = `citizen.${Date.now()}@zencity.test`;
      const res = await fetch(`${baseUrl}/api/auth/register`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: 'Verified Citizen',
          email: citizenEmail,
          phone: '9876543210',
          password: citizenPassword,
          role: 'ADMIN', // Privilege escalation injection attempt
        }),
      });

      assert.strictEqual(res.status, 201);
      const data = await res.json();
      assert.strictEqual(data.success, true);
      assert.ok(data.token, 'Must return JWT token upon registration');
      assert.strictEqual(data.user.role, 'CITIZEN', 'Injected role must be overridden to CITIZEN');
      assert.strictEqual(data.user.email, citizenEmail.toLowerCase());
      assert.ok(data.user.user_id);

      citizenUserId = data.user.user_id;
    });

    test('Duplicate registration with same email returns HTTP 409 Conflict', async () => {
      const res = await fetch(`${baseUrl}/api/auth/register`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: 'Duplicate Citizen',
          email: citizenEmail,
          password: citizenPassword,
        }),
      });

      assert.strictEqual(res.status, 409);
      const data = await res.json();
      assert.strictEqual(data.success, false);
      assert.match(data.message, /already exists/i);
    });

    test('Citizen login with wrong password returns HTTP 401', async () => {
      const res = await fetch(`${baseUrl}/api/auth/login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          email: citizenEmail,
          password: 'IncorrectPassword#999',
        }),
      });

      assert.strictEqual(res.status, 401);
      const data = await res.json();
      assert.strictEqual(data.success, false);
      assert.match(data.message, /incorrect/i);
    });

    test('Citizen login with non-existent email returns HTTP 401', async () => {
      const res = await fetch(`${baseUrl}/api/auth/login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          email: 'ghost.user.404@nowhere.test',
          password: citizenPassword,
        }),
      });

      assert.strictEqual(res.status, 401);
      const data = await res.json();
      assert.strictEqual(data.success, false);
      assert.match(data.message, /incorrect/i);
    });

    test('Citizen login with valid credentials returns HTTP 200 and auth token', async () => {
      const res = await fetch(`${baseUrl}/api/auth/login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          email: citizenEmail,
          password: citizenPassword,
        }),
      });

      assert.strictEqual(res.status, 200);
      const data = await res.json();
      assert.strictEqual(data.success, true);
      assert.ok(data.token);
      assert.strictEqual(data.user.role, 'CITIZEN');

      citizenToken = data.token;
    });

    test('Officer login with seed credentials succeeds', async () => {
      const res = await fetch(`${baseUrl}/api/auth/login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          email: officerEmail,
          password: 'password123',
        }),
      });

      assert.strictEqual(res.status, 200);
      const data = await res.json();
      assert.strictEqual(data.success, true);
      assert.strictEqual(data.user.role, 'OFFICER');

      officerToken = data.token;
    });

    test('Admin login with seed credentials succeeds', async () => {
      const res = await fetch(`${baseUrl}/api/auth/login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          email: adminEmail,
          password: 'password123',
        }),
      });

      assert.strictEqual(res.status, 200);
      const data = await res.json();
      assert.strictEqual(data.success, true);
      assert.strictEqual(data.user.role, 'ADMIN');

      adminToken = data.token;
    });
  });

  // ==========================================================================
  // 2. Municipal Reference Data Endpoints
  // ==========================================================================
  describe('2. Municipal Reference Data Inspection', () => {
    test('Categories endpoint returns all active municipal categories', async () => {
      const res = await fetch(`${baseUrl}/api/categories`);
      assert.strictEqual(res.status, 200);
      const data = await res.json();
      assert.strictEqual(data.success, true);
      assert.ok(Array.isArray(data.data));
      assert.ok(data.data.length > 0);
      assert.ok(data.data.some((c) => c.category_name.includes('Pothole') || c.category_name.includes('Road')));
    });

    test('Departments endpoint returns municipal departments list', async () => {
      const res = await fetch(`${baseUrl}/api/departments`);
      assert.strictEqual(res.status, 200);
      const data = await res.json();
      assert.strictEqual(data.success, true);
      assert.ok(Array.isArray(data.data));
      assert.ok(data.data.length > 0);
    });

    test('Wards endpoint returns administrative wards list', async () => {
      const res = await fetch(`${baseUrl}/api/wards`);
      assert.strictEqual(res.status, 200);
      const data = await res.json();
      assert.strictEqual(data.success, true);
      assert.ok(Array.isArray(data.data));
      assert.ok(data.data.length > 0);
    });
  });

  // ==========================================================================
  // 3. Citizen Complaint Submission & Bounds Checking
  // ==========================================================================
  describe('3. Citizen Complaint Submission & SLA Computation', () => {
    test('createComplaint rejects missing required fields with HTTP 422', async () => {
      const res = await fetch(`${baseUrl}/api/complaints`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${citizenToken}`,
        },
        body: JSON.stringify({
          title: 'Missing other fields',
        }),
      });

      assert.strictEqual(res.status, 422);
      const data = await res.json();
      assert.strictEqual(data.success, false);
      assert.match(data.message, /required/i);
    });

    test('createComplaint creates valid complaint with SUBMITTED status and computed due_date', async () => {
      const res = await fetch(`${baseUrl}/api/complaints`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${citizenToken}`,
        },
        body: JSON.stringify({
          title: 'Deep pothole on Shivaji Road',
          description: 'Large hazard causing severe traffic bottleneck near Deccan Gymkhana.',
          category_id: 1,
          ward_id: 1,
          location_text: 'Shivaji Road near Deccan Corner',
          latitude: 18.5204,
          longitude: 73.8567,
          priority: 'HIGH',
        }),
      });

      assert.strictEqual(res.status, 201);
      const data = await res.json();
      assert.strictEqual(data.success, true);
      assert.ok(data.complaint);
      assert.strictEqual(data.complaint.status, 'SUBMITTED');
      assert.strictEqual(data.complaint.priority, 'HIGH');
      assert.strictEqual(data.complaint.user_id, citizenUserId);
      assert.ok(data.complaint.due_date, 'SLA due_date must be computed');

      createdComplaintId = data.complaint.complaint_id;
    });

    test('Citizen receives immediate notification upon complaint creation', async () => {
      const res = await fetch(`${baseUrl}/api/notifications`, {
        headers: { Authorization: `Bearer ${citizenToken}` },
      });

      assert.strictEqual(res.status, 200);
      const data = await res.json();
      assert.strictEqual(data.success, true);
      assert.ok(Array.isArray(data.data));
      const submittedNotif = data.data.find((n) => n.complaint_id === createdComplaintId);
      assert.ok(submittedNotif, 'Notification for complaint submission must exist');
      assert.strictEqual(submittedNotif.type, 'COMPLAINT_SUBMITTED');
    });
  });

  // ==========================================================================
  // 4. Role Isolation & Data Scoping
  // ==========================================================================
  describe('4. Role Isolation & Data Scoping', () => {
    test('Citizen listing only returns complaints authored by the requesting citizen', async () => {
      const res = await fetch(`${baseUrl}/api/complaints`, {
        headers: { Authorization: `Bearer ${citizenToken}` },
      });

      assert.strictEqual(res.status, 200);
      const data = await res.json();
      assert.strictEqual(data.success, true);
      assert.ok(Array.isArray(data.data));
      assert.ok(data.data.every((c) => c.user_id === citizenUserId));
      assert.ok(data.data.some((c) => c.complaint_id === createdComplaintId));
    });

    test('Citizen cannot view complaint details belonging to another citizen', async () => {
      // Complaint #2 belongs to another user
      const res = await fetch(`${baseUrl}/api/complaints/2`, {
        headers: { Authorization: `Bearer ${citizenToken}` },
      });

      assert.strictEqual(res.status, 403);
      const data = await res.json();
      assert.strictEqual(data.success, false);
      assert.match(data.message, /Forbidden/i);
    });

    test('Citizen can view details of their own complaint including status history', async () => {
      const res = await fetch(`${baseUrl}/api/complaints/${createdComplaintId}`, {
        headers: { Authorization: `Bearer ${citizenToken}` },
      });

      assert.strictEqual(res.status, 200);
      const data = await res.json();
      assert.strictEqual(data.success, true);
      assert.strictEqual(data.complaint.complaint_id, createdComplaintId);
      assert.ok(Array.isArray(data.complaint.history));
      assert.ok(data.complaint.history.length >= 1);
      assert.strictEqual(data.complaint.history[0].new_status, 'SUBMITTED');
    });
  });

  // ==========================================================================
  // 5. Admin Assignment & Officer Workflow Transitions
  // ==========================================================================
  describe('5. Admin Assignment & Officer Status Transition Workflow', () => {
    test('Admin successfully assigns complaint to Department 1 and Officer 2', async () => {
      const res = await fetch(`${baseUrl}/api/complaints/${createdComplaintId}/assign`, {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${adminToken}`,
        },
        body: JSON.stringify({
          department_id: 1,
          assigned_officer_id: 2,
          remarks: 'Assigned to Ward Road Maintenance crew.',
        }),
      });

      assert.strictEqual(res.status, 200);
      const data = await res.json();
      assert.strictEqual(data.success, true);
    });

    test('Officer sees newly assigned complaint in assigned cases queue via role-isolated list', async () => {
      const res = await fetch(`${baseUrl}/api/complaints`, {
        headers: { Authorization: `Bearer ${officerToken}` },
      });

      assert.strictEqual(res.status, 200);
      const data = await res.json();
      assert.strictEqual(data.success, true);
      assert.ok(Array.isArray(data.data));
      const match = data.data.find((c) => c.complaint_id === createdComplaintId);
      assert.ok(match, 'Newly assigned complaint must be present in officer queue');
      assert.strictEqual(match.status, 'ASSIGNED');
    });

    test('Officer advances complaint status from ASSIGNED to IN_PROGRESS', async () => {
      const res = await fetch(`${baseUrl}/api/complaints/${createdComplaintId}/status`, {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${officerToken}`,
        },
        body: JSON.stringify({
          status: 'IN_PROGRESS',
          remarks: 'Road crew dispatched with bitumen patcher.',
        }),
      });

      assert.strictEqual(res.status, 200);
      const data = await res.json();
      assert.strictEqual(data.success, true);
    });

    test('Officer cannot execute illegal backward or skipping transitions (e.g. IN_PROGRESS to CLOSED)', async () => {
      const res = await fetch(`${baseUrl}/api/complaints/${createdComplaintId}/status`, {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${officerToken}`,
        },
        body: JSON.stringify({
          status: 'CLOSED', // Illegal: must be RESOLVED first
          remarks: 'Premature closure attempt',
        }),
      });

      assert.strictEqual(res.status, 400);
      const data = await res.json();
      assert.strictEqual(data.success, false);
      assert.match(data.message, /Invalid status transition/i);
    });

    test('Officer resolves complaint: status transitions to RESOLVED with resolved_at set', async () => {
      const res = await fetch(`${baseUrl}/api/complaints/${createdComplaintId}/status`, {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${officerToken}`,
        },
        body: JSON.stringify({
          status: 'RESOLVED',
          remarks: 'Pothole asphalt laid and compacted. Traffic flowing smoothly.',
        }),
      });

      assert.strictEqual(res.status, 200);
      const data = await res.json();
      assert.strictEqual(data.success, true);

      // Verify resolved_at is now set on the complaint
      const checkRes = await fetch(`${baseUrl}/api/complaints/${createdComplaintId}`, {
        headers: { Authorization: `Bearer ${citizenToken}` },
      });
      const checkData = await checkRes.json();
      assert.strictEqual(checkData.complaint.status, 'RESOLVED');
      assert.ok(checkData.complaint.resolved_at);
    });
  });

  // ==========================================================================
  // 6. Citizen Feedback & Automatic Closure Lifecycle
  // ==========================================================================
  describe('6. Citizen Feedback & Automatic Closure Lifecycle', () => {
    test('Feedback rejects out-of-range rating (> 5) with HTTP 422', async () => {
      const res = await fetch(`${baseUrl}/api/feedback`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${citizenToken}`,
        },
        body: JSON.stringify({
          complaint_id: createdComplaintId,
          rating: 6,
          comment: 'Invalid 6 star rating',
        }),
      });

      assert.strictEqual(res.status, 422);
      const data = await res.json();
      assert.strictEqual(data.success, false);
    });

    test('Feedback rejects rating < 1 with HTTP 422', async () => {
      const res = await fetch(`${baseUrl}/api/feedback`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${citizenToken}`,
        },
        body: JSON.stringify({
          complaint_id: createdComplaintId,
          rating: 0,
          comment: 'Invalid 0 star rating',
        }),
      });

      assert.strictEqual(res.status, 422);
      const data = await res.json();
      assert.strictEqual(data.success, false);
    });

    test('Citizen submits valid 5-star feedback; complaint automatically closes with audit entry', async () => {
      const res = await fetch(`${baseUrl}/api/feedback`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${citizenToken}`,
        },
        body: JSON.stringify({
          complaint_id: createdComplaintId,
          rating: 5,
          comment: 'Outstanding repair speed and quality. Pothole completely gone!',
        }),
      });

      assert.strictEqual(res.status, 201);
      const data = await res.json();
      assert.strictEqual(data.success, true);
      assert.strictEqual(data.feedback.rating, 5);

      // Verify complaint is now automatically CLOSED
      const compRes = await fetch(`${baseUrl}/api/complaints/${createdComplaintId}`, {
        headers: { Authorization: `Bearer ${citizenToken}` },
      });
      const compData = await compRes.json();
      assert.strictEqual(compData.complaint.status, 'CLOSED');

      // Verify audit history includes resolution and citizen feedback closure
      const lastHistory = compData.complaint.history[compData.complaint.history.length - 1];
      assert.strictEqual(lastHistory.new_status, 'CLOSED');
      assert.match(lastHistory.remarks, /Citizen feedback recorded/i);
    });

    test('Duplicate feedback submission on the same complaint returns HTTP 409 Conflict', async () => {
      const res = await fetch(`${baseUrl}/api/feedback`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${citizenToken}`,
        },
        body: JSON.stringify({
          complaint_id: createdComplaintId,
          rating: 5,
          comment: 'Second feedback attempt',
        }),
      });

      assert.strictEqual(res.status, 409);
      const data = await res.json();
      assert.strictEqual(data.success, false);
      assert.match(data.message, /already been submitted/i);
    });
  });

  // ==========================================================================
  // 7. Notification Management & Lifecycle
  // ==========================================================================
  describe('7. Citizen Notifications & Read Receipts', () => {
    let targetNotifId = null;

    test('Citizen retrieves notifications list with unread items', async () => {
      const res = await fetch(`${baseUrl}/api/notifications`, {
        headers: { Authorization: `Bearer ${citizenToken}` },
      });

      assert.strictEqual(res.status, 200);
      const data = await res.json();
      assert.strictEqual(data.success, true);
      assert.ok(Array.isArray(data.data));
      assert.ok(data.data.length > 0);
      targetNotifId = data.data[0].notification_id;
    });

    test('Citizen marks single notification as read', async () => {
      const res = await fetch(`${baseUrl}/api/notifications/${targetNotifId}/read`, {
        method: 'PATCH',
        headers: { Authorization: `Bearer ${citizenToken}` },
      });

      assert.strictEqual(res.status, 200);
      const data = await res.json();
      assert.strictEqual(data.success, true);
    });

    test('Citizen marks all notifications as read', async () => {
      const res = await fetch(`${baseUrl}/api/notifications/read`, {
        method: 'PATCH',
        headers: { Authorization: `Bearer ${citizenToken}` },
      });

      assert.strictEqual(res.status, 200);
      const data = await res.json();
      assert.strictEqual(data.success, true);

      // Verify all notifications are read
      const checkRes = await fetch(`${baseUrl}/api/notifications`, {
        headers: { Authorization: `Bearer ${citizenToken}` },
      });
      const checkData = await checkRes.json();
      assert.ok(checkData.data.every((n) => n.is_read === true));
    });
  });

  // ==========================================================================
  // 8. Administrative Governance & Analytics
  // ==========================================================================
  describe('8. Administrative Governance & Analytics Security', () => {
    test('Admin lists user accounts with role filtering', async () => {
      const res = await fetch(`${baseUrl}/api/users?role=OFFICER`, {
        headers: { Authorization: `Bearer ${adminToken}` },
      });

      assert.strictEqual(res.status, 200);
      const data = await res.json();
      assert.strictEqual(data.success, true);
      assert.ok(Array.isArray(data.data));
      assert.ok(data.data.every((u) => u.role === 'OFFICER'));
    });

    test('Admin retrieves analytics summary with valid KPIs', async () => {
      const res = await fetch(`${baseUrl}/api/analytics/summary`, {
        headers: { Authorization: `Bearer ${adminToken}` },
      });

      assert.strictEqual(res.status, 200);
      const data = await res.json();
      assert.strictEqual(data.success, true);
      assert.ok(data.kpis);
      assert.ok(typeof data.kpis.total_complaints === 'number');
    });

    test('Admin retrieves database view statistics', async () => {
      const res = await fetch(`${baseUrl}/api/analytics/db-views`, {
        headers: { Authorization: `Bearer ${adminToken}` },
      });

      assert.strictEqual(res.status, 200);
      const data = await res.json();
      assert.strictEqual(data.success, true);
      assert.ok(Array.isArray(data.department_performance));
      assert.ok(Array.isArray(data.ward_summary));
    });

    test('Analytics refresh endpoint rejects unauthenticated and invalid token requests', async () => {
      // Missing token
      const noTokenRes = await fetch(`${baseUrl}/api/analytics/refresh`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
      });
      assert.strictEqual(noTokenRes.status, 401);

      // Citizen token
      const citizenRes = await fetch(`${baseUrl}/api/analytics/refresh`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${citizenToken}`,
        },
      });
      assert.strictEqual(citizenRes.status, 403);
    });
  });
});
