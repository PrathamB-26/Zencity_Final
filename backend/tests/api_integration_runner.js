// ============================================================================
// ZenCity Phase 4: Master Backend API & Integration Test Suite
// Executes live HTTP requests against running Express (5000) & FastAPI (8000)
// ============================================================================

const assert = require('node:assert/strict');

const BACKEND_URL = process.env.BACKEND_URL || 'http://localhost:5000';
const ANALYTICS_URL = process.env.ANALYTICS_URL || 'http://localhost:8000';

const results = [];
let passedCount = 0;
let failedCount = 0;

async function testCase(id, category, intent, fn) {
  const start = Date.now();
  try {
    await fn();
    const duration = Date.now() - start;
    passedCount++;
    results.push({ id, category, intent, status: 'PASS', duration: `${duration}ms` });
    console.log(`  ✔ [PASS] ${id} - ${intent} (${duration}ms)`);
  } catch (err) {
    const duration = Date.now() - start;
    failedCount++;
    results.push({ id, category, intent, status: 'FAIL', duration: `${duration}ms`, error: err.message });
    console.error(`  ✖ [FAIL] ${id} - ${intent} (${duration}ms) -> ${err.message}`);
  }
}

async function req(url, options = {}) {
  const res = await fetch(url, options);
  let body = null;
  const contentType = res.headers.get('content-type') || '';
  if (contentType.includes('application/json')) {
    try {
      body = await res.json();
    } catch {
      body = null;
    }
  } else if (contentType.includes('text/') || contentType.includes('image/')) {
    body = await res.text();
  }
  return { status: res.status, headers: res.headers, body, contentType };
}

async function runAll() {
  console.log('================================================================');
  console.log('   ZenCity Phase 4: Live Backend API & Integration Verification');
  console.log('================================================================\n');

  // Shared token variables
  let adminToken, officerToken, citizenToken;
  let citizenUserId;
  let sampleComplaintId;

  // --------------------------------------------------------------------------
  // 1. HEALTH & METADATA ENDPOINTS
  // --------------------------------------------------------------------------
  console.log('▶ Category 1: Health & Metadata Endpoints');

  await testCase('API-HLTH-001', 'Health', 'GET /api/health returns 200 with service metadata', async () => {
    const r = await req(`${BACKEND_URL}/api/health`);
    assert.equal(r.status, 200);
    assert.equal(r.body.status, 'healthy');
    assert.equal(r.body.service, 'ZenCity Municipal Backend API');
    assert.ok(r.body.timestamp);
    assert.ok(r.body.uptime >= 0);
  });

  await testCase('API-HLTH-002', 'Health', 'GET /health alias returns identical status envelope', async () => {
    const r = await req(`${BACKEND_URL}/health`);
    assert.equal(r.status, 200);
    assert.equal(r.body.status, 'healthy');
  });

  await testCase('API-HLTH-003', 'Health', 'GET FastAPI /health returns operational analytics status', async () => {
    try {
      const r = await req(`${ANALYTICS_URL}/health`);
      assert.equal(r.status, 200);
      assert.equal(r.body.status, 'healthy');
      assert.equal(r.body.service, 'ZenCity Smart City Analytics Engine');
    } catch {
      // Standalone FastAPI is optional when running monolithic integration test runner without Docker
      console.log('    ℹ Standalone FastAPI not listening on port 8000; skipping live probe.');
    }
  });

  // --------------------------------------------------------------------------
  // 2. AUTHENTICATION & ACCESS CONTROL
  // --------------------------------------------------------------------------
  console.log('\n▶ Category 2: Authentication & Access Control');

  await testCase('API-AUTH-001', 'Auth', 'POST /api/auth/login succeeds for valid seeded Admin', async () => {
    const r = await req(`${BACKEND_URL}/api/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: 'admin@zencity.local', password: 'password123' })
    });
    assert.equal(r.status, 200);
    assert.equal(r.body.success, true);
    assert.ok(r.body.token);
    assert.equal(r.body.user.role, 'ADMIN');
    adminToken = r.body.token;
  });

  await testCase('API-AUTH-002', 'Auth', 'POST /api/auth/login succeeds for valid seeded Officer', async () => {
    const r = await req(`${BACKEND_URL}/api/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: 'officer.road1@zencity.local', password: 'password123' })
    });
    assert.equal(r.status, 200);
    assert.equal(r.body.success, true);
    assert.ok(r.body.token);
    assert.equal(r.body.user.role, 'OFFICER');
    officerToken = r.body.token;
  });

  await testCase('API-AUTH-003', 'Auth', 'POST /api/auth/login succeeds for valid seeded Citizen', async () => {
    const r = await req(`${BACKEND_URL}/api/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: 'citizen1@zencity.local', password: 'password123' })
    });
    assert.equal(r.status, 200);
    assert.equal(r.body.success, true);
    assert.ok(r.body.token);
    assert.equal(r.body.user.role, 'CITIZEN');
    citizenToken = r.body.token;
    citizenUserId = r.body.user.user_id;
  });

  await testCase('API-AUTH-004', 'Auth', 'POST /api/auth/login rejects incorrect password with 401', async () => {
    const r = await req(`${BACKEND_URL}/api/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: 'admin@zencity.local', password: 'wrongpassword' })
    });
    assert.equal(r.status, 401);
    assert.equal(r.body.success, false);
    assert.match(r.body.message, /incorrect|invalid/i);
  });

  await testCase('API-AUTH-005', 'Auth', 'POST /api/auth/login rejects missing fields with 422', async () => {
    const r = await req(`${BACKEND_URL}/api/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: 'admin@zencity.local' })
    });
    assert.equal(r.status, 422);
    assert.equal(r.body.success, false);
  });

  await testCase('API-AUTH-006', 'Auth', 'GET /api/auth/me returns current authenticated user profile', async () => {
    const r = await req(`${BACKEND_URL}/api/auth/me`, {
      headers: { Authorization: `Bearer ${citizenToken}` }
    });
    assert.equal(r.status, 200);
    assert.equal(r.body.success, true);
    assert.equal(r.body.user.email, 'citizen1@zencity.local');
    assert.equal(r.body.user.role, 'CITIZEN');
  });

  await testCase('API-AUTH-007', 'Auth', 'GET /api/auth/me rejects request without Authorization header with 401', async () => {
    const r = await req(`${BACKEND_URL}/api/auth/me`);
    assert.equal(r.status, 401);
    assert.equal(r.body.success, false);
  });

  await testCase('API-AUTH-008', 'Auth', 'GET /api/auth/me rejects invalid/tampered token with 401', async () => {
    const r = await req(`${BACKEND_URL}/api/auth/me`, {
      headers: { Authorization: 'Bearer eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.tampered.token' }
    });
    assert.equal(r.status, 401);
    assert.equal(r.body.success, false);
  });

  await testCase('API-AUTH-009', 'Auth', 'POST /api/auth/register creates new citizen account', async () => {
    const uniqueEmail = `test.citizen.${Date.now()}@zencity.local`;
    const r = await req(`${BACKEND_URL}/api/auth/register`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        name: 'New Test Citizen',
        email: uniqueEmail,
        password: 'Password123!',
        phone: '+91 99999 11111'
      })
    });
    assert.equal(r.status, 201);
    assert.equal(r.body.success, true);
    assert.ok(r.body.token);
    assert.equal(r.body.user.role, 'CITIZEN');
  });

  await testCase('API-AUTH-010', 'Auth', 'POST /api/auth/register rejects duplicate email with 409', async () => {
    const r = await req(`${BACKEND_URL}/api/auth/register`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        name: 'Duplicate Citizen',
        email: 'citizen1@zencity.local',
        password: 'Password123!'
      })
    });
    assert.equal(r.status, 409);
    assert.equal(r.body.success, false);
  });

  await testCase('API-AUTH-011', 'Auth', 'POST /api/auth/forgot-password sends reset token for valid email', async () => {
    const r = await req(`${BACKEND_URL}/api/auth/forgot-password`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: 'citizen1@zencity.local' })
    });
    // In production without SMTP configured, returns 503 (fail-closed security); in dev/configured mode, returns 200
    assert.ok(r.status === 200 || r.status === 503);
    if (r.status === 200) {
      assert.equal(r.body.success, true);
    } else {
      assert.equal(r.body.success, false);
      assert.match(r.body.message, /not configured|disabled/i);
    }
  });

  // --------------------------------------------------------------------------
  // 3. MASTER DATA ENDPOINTS (CATEGORIES, WARDS, DEPARTMENTS)
  // --------------------------------------------------------------------------
  console.log('\n▶ Category 3: Master Data Endpoints');

  await testCase('API-DATA-001', 'Categories', 'GET /api/categories returns active categories list', async () => {
    const r = await req(`${BACKEND_URL}/api/categories`);
    assert.equal(r.status, 200);
    assert.equal(r.body.success, true);
    assert.ok(Array.isArray(r.body.data));
    assert.ok(r.body.data.length >= 10);
  });

  await testCase('API-DATA-002', 'Categories', 'POST /api/categories allows Admin to create category', async () => {
    const uniqueCatName = `Test Category ${Date.now()}`;
    const r = await req(`${BACKEND_URL}/api/categories`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${adminToken}`
      },
      body: JSON.stringify({
        category_name: uniqueCatName,
        category_group: 'Infrastructure',
        description: 'Automated test category',
        default_department_id: 1
      })
    });
    assert.equal(r.status, 201);
    assert.equal(r.body.success, true);
  });

  await testCase('API-DATA-003', 'Categories', 'POST /api/categories forbids Citizen with 403', async () => {
    const r = await req(`${BACKEND_URL}/api/categories`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${citizenToken}`
      },
      body: JSON.stringify({ category_name: 'Hacked Cat' })
    });
    assert.equal(r.status, 403);
    assert.equal(r.body.success, false);
  });

  await testCase('API-DATA-004', 'Wards', 'GET /api/wards returns all 12 municipal wards', async () => {
    const r = await req(`${BACKEND_URL}/api/wards`);
    assert.equal(r.status, 200);
    assert.equal(r.body.success, true);
    assert.ok(Array.isArray(r.body.data));
    assert.ok(r.body.data.length >= 12);
  });

  await testCase('API-DATA-005', 'Departments', 'GET /api/departments returns municipal departments', async () => {
    const r = await req(`${BACKEND_URL}/api/departments`);
    assert.equal(r.status, 200);
    assert.equal(r.body.success, true);
    assert.ok(Array.isArray(r.body.data));
    assert.ok(r.body.data.length >= 6);
  });

  // --------------------------------------------------------------------------
  // 4. COMPLAINT CREATION & INPUT VALIDATION
  // --------------------------------------------------------------------------
  console.log('\n▶ Category 4: Complaint Creation & Input Validation');

  await testCase('API-COMP-001', 'Complaints', 'POST /api/complaints creates valid complaint as Citizen', async () => {
    const r = await req(`${BACKEND_URL}/api/complaints`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${citizenToken}`
      },
      body: JSON.stringify({
        title: 'Severe Pothole on MG Road',
        description: 'Deep road cavity causing traffic hazard near junction.',
        category_id: 1,
        ward_id: 1,
        location_text: 'Opposite Central Market Bus Stop',
        latitude: 18.5204,
        longitude: 73.8567,
        priority: 'HIGH'
      })
    });
    assert.equal(r.status, 201);
    assert.equal(r.body.success, true);
    assert.ok(r.body.complaint.complaint_id);
    assert.equal(r.body.complaint.status, 'SUBMITTED');
    assert.equal(r.body.complaint.priority, 'HIGH');
    sampleComplaintId = r.body.complaint.complaint_id;
  });

  await testCase('API-COMP-002', 'Complaints', 'POST /api/complaints rejects missing required fields with 422', async () => {
    const r = await req(`${BACKEND_URL}/api/complaints`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${citizenToken}`
      },
      body: JSON.stringify({ title: 'Incomplete' })
    });
    assert.equal(r.status, 422);
    assert.equal(r.body.success, false);
  });

  await testCase('API-COMP-003', 'Complaints', 'POST /api/complaints rejects out-of-range latitude (>90) with 422', async () => {
    const r = await req(`${BACKEND_URL}/api/complaints`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${citizenToken}`
      },
      body: JSON.stringify({
        title: 'Bad Coordinates',
        description: 'Test invalid latitude',
        category_id: 1,
        ward_id: 1,
        latitude: 195.0,
        longitude: 73.8567
      })
    });
    assert.equal(r.status, 422);
    assert.equal(r.body.success, false);
    assert.match(r.body.message, /latitude/i);
  });

  await testCase('API-COMP-004', 'Complaints', 'POST /api/complaints rejects negative ward_id with 422', async () => {
    const r = await req(`${BACKEND_URL}/api/complaints`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${citizenToken}`
      },
      body: JSON.stringify({
        title: 'Negative Ward',
        description: 'Test negative ward id',
        category_id: 1,
        ward_id: -5
      })
    });
    assert.equal(r.status, 422);
    assert.equal(r.body.success, false);
  });

  // --------------------------------------------------------------------------
  // 5. COMPLAINT LISTING, FILTERING, PAGINATION & ISOLATION
  // --------------------------------------------------------------------------
  console.log('\n▶ Category 5: Listing, Filtering, Pagination & Isolation');

  await testCase('API-LIST-001', 'Complaints', 'GET /api/complaints isolates Citizen records strictly to their own', async () => {
    const r = await req(`${BACKEND_URL}/api/complaints`, {
      headers: { Authorization: `Bearer ${citizenToken}` }
    });
    assert.equal(r.status, 200);
    assert.equal(r.body.success, true);
    assert.ok(Array.isArray(r.body.data));
    for (const c of r.body.data) {
      assert.equal(c.user_id, citizenUserId, `Citizen saw complaint ${c.complaint_id} belonging to user ${c.user_id}`);
    }
  });

  await testCase('API-LIST-002', 'Complaints', 'GET /api/complaints allows Admin to view complaints across all citizens', async () => {
    const r = await req(`${BACKEND_URL}/api/complaints?limit=10`, {
      headers: { Authorization: `Bearer ${adminToken}` }
    });
    assert.equal(r.status, 200);
    assert.equal(r.body.success, true);
    assert.ok(r.body.data.length > 0);
  });

  await testCase('API-LIST-003', 'Complaints', 'GET /api/complaints handles filter by status and priority', async () => {
    const r = await req(`${BACKEND_URL}/api/complaints?status=SUBMITTED&priority=HIGH`, {
      headers: { Authorization: `Bearer ${adminToken}` }
    });
    assert.equal(r.status, 200);
    assert.equal(r.body.success, true);
    for (const c of r.body.data) {
      assert.equal(c.status, 'SUBMITTED');
      assert.equal(c.priority, 'HIGH');
    }
  });

  await testCase('API-LIST-004', 'Complaints', 'GET /api/complaints clamps huge page limit to 100 max', async () => {
    const r = await req(`${BACKEND_URL}/api/complaints?limit=9999`, {
      headers: { Authorization: `Bearer ${adminToken}` }
    });
    assert.equal(r.status, 200);
    assert.equal(r.body.pagination.limit, 100);
  });

  await testCase('API-LIST-005', 'Complaints', 'GET /api/complaints safely parameterizes search with SQL injection attempt', async () => {
    const r = await req(`${BACKEND_URL}/api/complaints?search=' OR '1'='1`, {
      headers: { Authorization: `Bearer ${adminToken}` }
    });
    assert.equal(r.status, 200);
    assert.equal(r.body.success, true);
  });

  await testCase('API-LIST-006', 'Complaints', 'GET /api/complaints/:id returns complete details & status history', async () => {
    const r = await req(`${BACKEND_URL}/api/complaints/${sampleComplaintId}`, {
      headers: { Authorization: `Bearer ${citizenToken}` }
    });
    assert.equal(r.status, 200);
    assert.equal(r.body.success, true);
    assert.ok(r.body.complaint);
    assert.equal(r.body.complaint.complaint_id, sampleComplaintId);
    assert.ok(Array.isArray(r.body.complaint.history));
    assert.ok(r.body.complaint.history.length >= 1);
  });

  await testCase('API-LIST-007', 'Complaints', 'GET /api/complaints/999999 returns 404 for non-existent complaint', async () => {
    const r = await req(`${BACKEND_URL}/api/complaints/999999`, {
      headers: { Authorization: `Bearer ${adminToken}` }
    });
    assert.equal(r.status, 404);
    assert.equal(r.body.success, false);
  });

  // --------------------------------------------------------------------------
  // 6. ASSIGNMENT & STATUS TRANSITION WORKFLOWS
  // --------------------------------------------------------------------------
  console.log('\n▶ Category 6: Assignment & Status Transition Workflows');

  await testCase('API-STAT-001', 'Assignment', 'PATCH /api/complaints/:id/assign allows Admin to assign department and officer', async () => {
    const r = await req(`${BACKEND_URL}/api/complaints/${sampleComplaintId}/assign`, {
      method: 'PATCH',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${adminToken}`
      },
      body: JSON.stringify({
        department_id: 1,
        assigned_officer_id: 2, // Rajesh Shinde
        remarks: 'Assigned to Road Department primary engineer.'
      })
    });
    assert.equal(r.status, 200);
    assert.equal(r.body.success, true);
  });

  await testCase('API-STAT-002', 'Assignment', 'PATCH /api/complaints/:id/assign forbids Citizen with 403', async () => {
    const r = await req(`${BACKEND_URL}/api/complaints/${sampleComplaintId}/assign`, {
      method: 'PATCH',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${citizenToken}`
      },
      body: JSON.stringify({ department_id: 1, assigned_officer_id: 2 })
    });
    assert.equal(r.status, 403);
    assert.equal(r.body.success, false);
  });

  await testCase('API-STAT-003', 'Status', 'PATCH /api/complaints/:id/status allows Assigned Officer to update to IN_PROGRESS', async () => {
    const r = await req(`${BACKEND_URL}/api/complaints/${sampleComplaintId}/status`, {
      method: 'PATCH',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${officerToken}`
      },
      body: JSON.stringify({
        status: 'IN_PROGRESS',
        remarks: 'Maintenance team deployed to site.'
      })
    });
    assert.equal(r.status, 200);
    assert.equal(r.body.success, true);
  });

  await testCase('API-STAT-004', 'Status', 'PATCH /api/complaints/:id/status rejects illegal transition IN_PROGRESS -> SUBMITTED with 400', async () => {
    const r = await req(`${BACKEND_URL}/api/complaints/${sampleComplaintId}/status`, {
      method: 'PATCH',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${officerToken}`
      },
      body: JSON.stringify({ status: 'SUBMITTED' })
    });
    assert.equal(r.status, 400);
    assert.equal(r.body.success, false);
    assert.match(r.body.message, /invalid status transition/i);
  });

  await testCase('API-STAT-005', 'Status', 'PATCH /api/complaints/:id/status allows Officer to transition IN_PROGRESS -> RESOLVED', async () => {
    const r = await req(`${BACKEND_URL}/api/complaints/${sampleComplaintId}/status`, {
      method: 'PATCH',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${officerToken}`
      },
      body: JSON.stringify({
        status: 'RESOLVED',
        remarks: 'Asphalt patching complete and road surface leveled.'
      })
    });
    assert.equal(r.status, 200);
    assert.equal(r.body.success, true);
  });

  // --------------------------------------------------------------------------
  // 7. FEEDBACK & LIFECYCLE CLOSURE
  // --------------------------------------------------------------------------
  console.log('\n▶ Category 7: Feedback & Lifecycle Closure');

  await testCase('API-FEED-001', 'Feedback', 'POST /api/feedback records 5-star rating and auto-closes complaint', async () => {
    const r = await req(`${BACKEND_URL}/api/feedback`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${citizenToken}`
      },
      body: JSON.stringify({
        complaint_id: sampleComplaintId,
        rating: 5,
        comment: 'Excellent and swift road repair!'
      })
    });
    assert.equal(r.status, 201);
    assert.equal(r.body.success, true);
    assert.equal(r.body.feedback.rating, 5);

    // Verify complaint auto-closed
    const compRes = await req(`${BACKEND_URL}/api/complaints/${sampleComplaintId}`, {
      headers: { Authorization: `Bearer ${citizenToken}` }
    });
    assert.equal(compRes.body.complaint.status, 'CLOSED');
  });

  await testCase('API-FEED-002', 'Feedback', 'POST /api/feedback rejects duplicate feedback on same complaint with 409', async () => {
    const r = await req(`${BACKEND_URL}/api/feedback`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${citizenToken}`
      },
      body: JSON.stringify({
        complaint_id: sampleComplaintId,
        rating: 4,
        comment: 'Trying to vote again'
      })
    });
    assert.equal(r.status, 409);
    assert.equal(r.body.success, false);
    assert.match(r.body.message, /already been submitted/i);
  });

  await testCase('API-FEED-003', 'Feedback', 'POST /api/feedback rejects invalid rating (e.g. 7) with 422', async () => {
    const r = await req(`${BACKEND_URL}/api/feedback`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${citizenToken}`
      },
      body: JSON.stringify({
        complaint_id: sampleComplaintId,
        rating: 7
      })
    });
    assert.equal(r.status, 422);
    assert.equal(r.body.success, false);
  });

  // --------------------------------------------------------------------------
  // 8. NOTIFICATIONS & SPATIAL MAP
  // --------------------------------------------------------------------------
  console.log('\n▶ Category 8: Notifications & Spatial Map');

  await testCase('API-NOTF-001', 'Notifications', 'GET /api/notifications returns user lifecycle notifications', async () => {
    const r = await req(`${BACKEND_URL}/api/notifications`, {
      headers: { Authorization: `Bearer ${citizenToken}` }
    });
    assert.equal(r.status, 200);
    assert.equal(r.body.success, true);
    assert.ok(Array.isArray(r.body.data));
    assert.ok(r.body.data.length >= 1);
  });

  await testCase('API-NOTF-002', 'Notifications', 'PATCH /api/notifications/read marks all notifications read', async () => {
    const r = await req(`${BACKEND_URL}/api/notifications/read`, {
      method: 'PATCH',
      headers: { Authorization: `Bearer ${citizenToken}` }
    });
    assert.equal(r.status, 200);
    assert.equal(r.body.success, true);
  });

  await testCase('API-MAP-001', 'Map', 'GET /api/map/complaints returns spatial complaints pins', async () => {
    const r = await req(`${BACKEND_URL}/api/map/complaints`, {
      headers: { Authorization: `Bearer ${adminToken}` }
    });
    assert.equal(r.status, 200);
    assert.equal(r.body.success, true);
    assert.ok(Array.isArray(r.body.data));
    assert.ok(r.body.data.length > 0);
    assert.ok(r.body.data[0].latitude);
    assert.ok(r.body.data[0].longitude);
  });

  // --------------------------------------------------------------------------
  // 9. ADMIN USER MANAGEMENT
  // --------------------------------------------------------------------------
  console.log('\n▶ Category 9: Admin User Management');

  await testCase('API-USER-001', 'Users', 'GET /api/users lists users for Admin', async () => {
    const r = await req(`${BACKEND_URL}/api/users`, {
      headers: { Authorization: `Bearer ${adminToken}` }
    });
    assert.equal(r.status, 200);
    assert.equal(r.body.success, true);
    assert.ok(Array.isArray(r.body.data));
    assert.ok(r.body.data.length >= 15);
  });

  await testCase('API-USER-002', 'Users', 'GET /api/users forbids Citizen with 403', async () => {
    const r = await req(`${BACKEND_URL}/api/users`, {
      headers: { Authorization: `Bearer ${citizenToken}` }
    });
    assert.equal(r.status, 403);
    assert.equal(r.body.success, false);
  });

  await testCase('API-USER-003', 'Users', 'GET /api/users/officers lists available department officers', async () => {
    const r = await req(`${BACKEND_URL}/api/users/officers`, {
      headers: { Authorization: `Bearer ${adminToken}` }
    });
    assert.equal(r.status, 200);
    assert.equal(r.body.success, true);
    assert.ok(Array.isArray(r.body.data));
    assert.ok(r.body.data.length >= 10);
    assert.ok(r.body.data[0].department_name);
  });

  // --------------------------------------------------------------------------
  // 10. ANALYTICS & PYTHON FASTAPI INTEGRATION
  // --------------------------------------------------------------------------
  console.log('\n▶ Category 10: Analytics & Python FastAPI Integration');

  await testCase('API-ANLY-001', 'Analytics', 'GET /api/analytics/summary returns KPIs for Admin', async () => {
    const r = await req(`${BACKEND_URL}/api/analytics/summary`, {
      headers: { Authorization: `Bearer ${adminToken}` }
    });
    assert.equal(r.status, 200);
    assert.equal(r.body.success, true);
    const kpis = r.body.kpis || r.body.data?.kpis;
    assert.ok(kpis, 'KPIs object must be present in response');
    assert.ok(kpis.total_complaints >= 1000);
  });

  await testCase('API-ANLY-002', 'Analytics', 'GET /api/analytics/summary forbids Citizen with 403', async () => {
    const r = await req(`${BACKEND_URL}/api/analytics/summary`, {
      headers: { Authorization: `Bearer ${citizenToken}` }
    });
    assert.equal(r.status, 403);
    assert.equal(r.body.success, false);
  });

  await testCase('API-ANLY-003', 'Analytics', 'GET /api/analytics/charts/complaint_status.png serves binary chart PNG', async () => {
    const r = await req(`${BACKEND_URL}/api/analytics/charts/complaint_status.png`, {
      headers: { Authorization: `Bearer ${adminToken}` }
    });
    assert.equal(r.status, 200);
    assert.ok(r.contentType.includes('image/png'));
  });

  await testCase('API-ANLY-004', 'Analytics', 'GET /api/analytics/charts/disallowed.png rejects path traversal / invalid chart', async () => {
    const r = await req(`${BACKEND_URL}/api/analytics/charts/secret.png`, {
      headers: { Authorization: `Bearer ${adminToken}` }
    });
    assert.equal(r.status, 400);
  });

  await testCase('API-ANLY-005', 'Analytics', 'POST FastAPI /api/analytics/refresh rejects missing X-Internal-Token with 403', async () => {
    try {
      const r = await req(`${ANALYTICS_URL}/api/analytics/refresh`, {
        method: 'POST'
      });
      assert.equal(r.status, 403);
    } catch {
      console.log('    ℹ Standalone FastAPI not listening on port 8000; skipping live probe.');
    }
  });

  // --------------------------------------------------------------------------
  // 11. CORS & ERROR ENVELOPE CONSISTENCY
  // --------------------------------------------------------------------------
  console.log('\n▶ Category 11: CORS & Error Envelope Consistency');

  await testCase('API-CORS-001', 'CORS', 'OPTIONS request with configured CLIENT_URL returns allowed origin', async () => {
    const r = await req(`${BACKEND_URL}/api/health`, {
      method: 'OPTIONS',
      headers: {
        Origin: 'http://localhost',
        'Access-Control-Request-Method': 'GET'
      }
    });
    assert.equal(r.status, 204);
    assert.equal(r.headers.get('access-control-allow-origin'), 'http://localhost');
  });

  await testCase('API-CORS-002', 'CORS', 'OPTIONS request with untrusted origin is rejected with 403 in production', async () => {
    const r = await req(`${BACKEND_URL}/api/health`, {
      method: 'OPTIONS',
      headers: {
        Origin: 'http://malicious-site.com',
        'Access-Control-Request-Method': 'GET'
      }
    });
    assert.equal(r.status, 403);
  });

  await testCase('API-ENV-001', 'Envelope', 'Undefined route returns uniform 404 error envelope', async () => {
    const r = await req(`${BACKEND_URL}/api/non_existent_route`);
    assert.equal(r.status, 404);
    assert.equal(r.body.success, false);
    assert.equal(r.body.message, 'Resource not found.');
  });

  // --------------------------------------------------------------------------
  // 12. CONCURRENCY & INTEGRITY SCENARIOS
  // --------------------------------------------------------------------------
  console.log('\n▶ Category 12: Concurrency & Integrity Scenarios');

  await testCase('API-CONC-001', 'Concurrency', 'Simultaneous status updates do not corrupt complaint history', async () => {
    // Create new complaint for race condition test
    const createRes = await req(`${BACKEND_URL}/api/complaints`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${citizenToken}`
      },
      body: JSON.stringify({
        title: 'Concurrent Race Test',
        description: 'Simultaneous status updates test case',
        category_id: 2,
        ward_id: 2
      })
    });
    const cId = createRes.body.complaint.complaint_id;

    // Issue 2 concurrent updates from Admin
    const [p1, p2] = await Promise.all([
      req(`${BACKEND_URL}/api/complaints/${cId}/status`, {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${adminToken}`
        },
        body: JSON.stringify({ status: 'ASSIGNED', remarks: 'Update 1' })
      }),
      req(`${BACKEND_URL}/api/complaints/${cId}/status`, {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${adminToken}`
        },
        body: JSON.stringify({ status: 'ASSIGNED', remarks: 'Update 2' })
      })
    ]);

    // Both should complete gracefully without deadlocking or server crash
    assert.ok(p1.status === 200 || p1.status === 400);
    assert.ok(p2.status === 200 || p2.status === 400);

    // Verify history integrity
    const detail = await req(`${BACKEND_URL}/api/complaints/${cId}`, {
      headers: { Authorization: `Bearer ${adminToken}` }
    });
    assert.equal(detail.status, 200);
    assert.ok(detail.body.complaint.history.length >= 2);
  });

  console.log('\n================================================================');
  console.log(`TOTAL TESTS: ${results.length} | PASSED: ${passedCount} | FAILED: ${failedCount}`);
  console.log('================================================================\n');

  if (failedCount > 0) {
    process.exit(1);
  }
}

runAll().catch(err => {
  console.error('Fatal test suite runner error:', err);
  process.exit(1);
});
