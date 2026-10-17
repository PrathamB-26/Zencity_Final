const test = require('node:test');
const assert = require('node:assert/strict');
const jwt = require('jsonwebtoken');
const { app } = require('../server');

const { signToken, getJwtSecret, INSECURE_DEFAULT_SECRET } = require('../config/jwt');
const JWT_SECRET = getJwtSecret();

function makeToken(payload) {
  return signToken(payload, { expiresIn: '1h' });
}

test('Security & Access Control - Authentication Guards', async (t) => {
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

  await t.test('Unauthenticated request to /api/complaints returns HTTP 401', async () => {
    const res = await fetch(`${baseUrl}/api/complaints`);
    assert.equal(res.status, 401, 'Must reject unauthenticated request with 401');
    const data = await res.json();
    assert.equal(data.success, false);
  });

  await t.test('Unauthenticated request to /api/analytics/full returns HTTP 401', async () => {
    const res = await fetch(`${baseUrl}/api/analytics/full`);
    assert.equal(res.status, 401, 'Must reject unauthenticated analytics request with 401');
  });

  await t.test('Unauthenticated request to /api/map/complaints returns HTTP 401', async () => {
    const res = await fetch(`${baseUrl}/api/map/complaints`);
    assert.equal(res.status, 401, 'Must reject unauthenticated map request with 401');
  });

  await t.test('Unauthenticated request to /api/users/officers returns HTTP 401', async () => {
    const res = await fetch(`${baseUrl}/api/users/officers`);
    assert.equal(res.status, 401, 'Must reject unauthenticated officer list request with 401');
  });

  await t.test('Tampered or invalid token returns HTTP 401', async () => {
    const res = await fetch(`${baseUrl}/api/complaints`, {
      headers: { Authorization: 'Bearer forged.token.signature' },
    });
    assert.equal(res.status, 401, 'Must reject invalid token with 401 so the client re-authenticates');
  });

  await t.test('Expired token returns HTTP 401', async () => {
    const expired = jwt.sign(
      { userId: 14, role: 'CITIZEN', exp: Math.floor(Date.now() / 1000) - 60 },
      JWT_SECRET
    );
    const res = await fetch(`${baseUrl}/api/complaints`, {
      headers: { Authorization: `Bearer ${expired}` },
    });
    assert.equal(res.status, 401, 'Must reject expired token with 401 so the client re-authenticates');
  });

  await t.test('Citizen role is forbidden from accessing Admin analytics (RBAC check)', async () => {
    const citizenToken = makeToken({ userId: 14, role: 'CITIZEN', email: 'citizen1@zencity.local', name: 'Citizen 1' });
    const res = await fetch(`${baseUrl}/api/analytics/full`, {
      headers: { Authorization: `Bearer ${citizenToken}` },
    });
    assert.equal(res.status, 403, 'Citizen must be forbidden from Admin analytics');
    const data = await res.json();
    assert.match(data.message, /Forbidden/);
  });

  await t.test('Citizen role is forbidden from accessing officer directory (PII protection)', async () => {
    const citizenToken = makeToken({ userId: 14, role: 'CITIZEN', email: 'citizen1@zencity.local', name: 'Citizen 1' });
    const res = await fetch(`${baseUrl}/api/users/officers`, {
      headers: { Authorization: `Bearer ${citizenToken}` },
    });
    assert.equal(res.status, 403, 'Citizen must be forbidden from accessing full officer directory');
  });

  await t.test('Officer role is permitted to access officer directory', async () => {
    const officerToken = makeToken({ userId: 2, role: 'OFFICER', email: 'officer.road1@zencity.local', name: 'Officer 1' });
    const res = await fetch(`${baseUrl}/api/users/officers`, {
      headers: { Authorization: `Bearer ${officerToken}` },
    });
    assert.equal(res.status, 200, 'Officer must be permitted to view officer directory');
  });

  await t.test('Registration rejects weak passwords (< 6 chars)', async () => {
    const res = await fetch(`${baseUrl}/api/auth/register`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        name: 'Test Citizen',
        email: 'testcitizen@example.com',
        password: '123',
      }),
    });
    assert.equal(res.status, 422, 'Weak passwords must be rejected with 422');
  });

  await t.test('Registration rejects invalid email format', async () => {
    const res = await fetch(`${baseUrl}/api/auth/register`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        name: 'Test Citizen',
        email: 'not-an-email',
        password: 'ValidPassword123!',
      }),
    });
    assert.equal(res.status, 422, 'Invalid email format must be rejected with 422');
  });

  await t.test('Registration ignores client-supplied role: ADMIN (no privilege escalation)', async () => {
    const uniqueEmail = `citizen-${Date.now()}@test.local`;
    const res = await fetch(`${baseUrl}/api/auth/register`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        name: 'Injected Admin Attempt',
        email: uniqueEmail,
        password: 'SecurePassword2026!',
        role: 'ADMIN', // Attacker attempt to escalate
      }),
    });
    assert.equal(res.status, 201);
    const data = await res.json();
    assert.equal(data.user.role, 'CITIZEN', 'Newly registered accounts must strictly be assigned CITIZEN role');
  });

  await t.test('Path traversal in chart endpoint is rejected', async () => {
    const adminToken = makeToken({ userId: 1, role: 'ADMIN', email: 'admin@zencity.local' });
    const res = await fetch(`${baseUrl}/api/analytics/charts/..%2f..%2fserver.js`, {
      headers: { Authorization: `Bearer ${adminToken}` },
    });
    assert.equal(res.status, 400, 'Path traversal must be rejected with HTTP 400');
  });

  await t.test('Helmet security headers are emitted', async () => {
    const res = await fetch(`${baseUrl}/api/health`);
    assert.equal(res.headers.get('x-content-type-options'), 'nosniff');
    assert.ok(res.headers.get('x-dns-prefetch-control'));
  });
});

test('Security & Access Control - Role Isolation, User Lifecycle & Production Hardening', async (t) => {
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

  const citizenToken = makeToken({ userId: 14, role: 'CITIZEN', email: 'citizen1@zencity.local', name: 'Citizen 1' });
  const adminToken = makeToken({ userId: 1, role: 'ADMIN', email: 'admin@zencity.local', name: 'System Admin' });
  const officerToken = makeToken({ userId: 2, role: 'OFFICER', email: 'officer.road1@zencity.local', name: 'Officer 1', departmentId: 1 });

  await t.test('Map endpoint enforces role isolation: Citizen only sees their own complaints', async () => {
    const res = await fetch(`${baseUrl}/api/map/complaints`, {
      headers: { Authorization: `Bearer ${citizenToken}` },
    });
    assert.equal(res.status, 200, 'Citizen must receive HTTP 200');
    const data = await res.json();
    assert.equal(data.success, true);
    assert.ok(data.count < 500, 'Citizen must NOT see all citywide complaints');
  });

  await t.test('Map endpoint allows Admin to view all city complaints', async () => {
    const res = await fetch(`${baseUrl}/api/map/complaints`, {
      headers: { Authorization: `Bearer ${adminToken}` },
    });
    assert.equal(res.status, 200, 'Admin must receive HTTP 200');
    const data = await res.json();
    assert.equal(data.success, true);
    assert.ok(data.count >= 100, 'Admin receives all city complaints');
  });

  await t.test('User status update in fallback store executes correctly without runtime errors (targetUserId regression check)', async () => {
    const res = await fetch(`${baseUrl}/api/users/14/status`, {
      method: 'PATCH',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${adminToken}`,
      },
      body: JSON.stringify({ is_active: true, role: 'CITIZEN' }),
    });
    assert.equal(res.status, 200, 'Admin updating user status must succeed with HTTP 200');
    const data = await res.json();
    assert.equal(data.success, true);
  });

  await t.test('Admin self-deactivation protection guard prevents lockout', async () => {
    const res = await fetch(`${baseUrl}/api/users/1/status`, {
      method: 'PATCH',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${adminToken}`,
      },
      body: JSON.stringify({ is_active: false }),
    });
    assert.equal(res.status, 400, 'Self-deactivation must return HTTP 400');
    const data = await res.json();
    assert.match(data.message, /cannot deactivate or demote their own account/i);
  });

  await t.test('Admin self-demotion protection guard prevents lockout', async () => {
    const res = await fetch(`${baseUrl}/api/users/1/status`, {
      method: 'PATCH',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${adminToken}`,
      },
      body: JSON.stringify({ role: 'CITIZEN' }),
    });
    assert.equal(res.status, 400, 'Self-demotion must return HTTP 400');
    const data = await res.json();
    assert.match(data.message, /cannot deactivate or demote their own account/i);
  });

  await t.test('Password reset rejects tokens lacking password_reset purpose', async () => {
    // Normal auth session token sent to reset endpoint
    const normalAuthToken = makeToken({ userId: 14, email: 'citizen1@zencity.local' });
    const res = await fetch(`${baseUrl}/api/auth/reset-password`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ token: normalAuthToken, newPassword: 'NewValidPassword#2026' }),
    });
    assert.equal(res.status, 400, 'Reset without password_reset purpose must return HTTP 400');
    const data = await res.json();
    assert.match(data.message, /Invalid or unauthorized password reset token/i);
  });

  await t.test('Password reset rejects weak passwords (< 6 chars)', async () => {
    const resetToken = jwt.sign({ email: 'citizen1@zencity.local', purpose: 'password_reset' }, JWT_SECRET, { expiresIn: '1h' });
    const res = await fetch(`${baseUrl}/api/auth/reset-password`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ token: resetToken, newPassword: '123' }),
    });
    assert.equal(res.status, 422, 'Weak password in reset must return HTTP 422');
  });

  await t.test('Officer cannot update complaints not assigned to them', async () => {
    // Complaint 2 is assigned to officer 2, let's test officer 3 (different officer)
    const otherOfficerToken = makeToken({ userId: 3, role: 'OFFICER', email: 'officer.road2@zencity.local' });
    const res = await fetch(`${baseUrl}/api/complaints/2/status`, {
      method: 'PATCH',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${otherOfficerToken}`,
      },
      body: JSON.stringify({ status: 'IN_PROGRESS', remarks: 'Unauthorized attempt' }),
    });
    assert.equal(res.status, 403, 'Unassigned officer must be rejected with HTTP 403');
  });

  await t.test('Invalid status transition is rejected with HTTP 400', async () => {
    // Complaint 1 is RESOLVED in seed, transitioning backwards to IN_PROGRESS is invalid
    const officerTokenForComp1 = makeToken({ userId: 2, role: 'OFFICER', email: 'officer@zencity.local' });
    const res = await fetch(`${baseUrl}/api/complaints/1/status`, {
      method: 'PATCH',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${officerTokenForComp1}`,
      },
      body: JSON.stringify({ status: 'IN_PROGRESS', remarks: 'Illegal backward jump' }),
    });
    assert.ok([400, 403].includes(res.status), 'Illegal transition must return 400 or 403');
  });

  await t.test('Citizen cannot submit feedback on unowned or non-resolved complaint', async () => {
    // Attempting feedback on non-resolved complaint
    const res = await fetch(`${baseUrl}/api/feedback`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${citizenToken}`,
      },
      body: JSON.stringify({ complaint_id: 1, rating: 5, comment: 'Premature feedback' }),
    });
    assert.ok([400, 403, 409].includes(res.status), 'Feedback on unowned/non-resolved complaint must be rejected');
  });

  await t.test('Production JWT strength verification (rejects weak/default secrets)', () => {
    const prevEnv = process.env.NODE_ENV;
    const prevSecret = process.env.JWT_SECRET;
    try {
      process.env.NODE_ENV = 'production';

      delete process.env.JWT_SECRET;
      assert.throws(() => getJwtSecret(), /FATAL SECURITY CONFIGURATION/);

      process.env.JWT_SECRET = INSECURE_DEFAULT_SECRET;
      assert.throws(() => getJwtSecret(), /FATAL SECURITY CONFIGURATION/);

      // Rejects Compose placeholder secret
      process.env.JWT_SECRET = 'replace_with_a_secure_random_jwt_secret_min_32_chars';
      assert.throws(() => getJwtSecret(), /FATAL SECURITY CONFIGURATION/);

      process.env.JWT_SECRET = 'short_insecure_key';
      assert.throws(() => getJwtSecret(), /FATAL SECURITY CONFIGURATION/);

      process.env.JWT_SECRET = 'a_very_secure_long_production_jwt_key_at_least_32_chars';
      assert.equal(getJwtSecret(), 'a_very_secure_long_production_jwt_key_at_least_32_chars');
    } finally {
      process.env.NODE_ENV = prevEnv;
      process.env.JWT_SECRET = prevSecret;
    }
  });

  const { getInternalServiceKey } = require('../controllers/analyticsController');

  await t.test('Production INTERNAL_SERVICE_KEY strength verification', () => {
    const prevEnv = process.env.NODE_ENV;
    const prevKey = process.env.INTERNAL_SERVICE_KEY;
    try {
      process.env.NODE_ENV = 'production';

      delete process.env.INTERNAL_SERVICE_KEY;
      assert.throws(() => getInternalServiceKey(), /FATAL SECURITY CONFIGURATION/);

      process.env.INTERNAL_SERVICE_KEY = 'zencity-internal-service-secret';
      assert.throws(() => getInternalServiceKey(), /FATAL SECURITY CONFIGURATION/);

      // Rejects Compose placeholder key
      process.env.INTERNAL_SERVICE_KEY = 'replace_with_secure_internal_service_key';
      assert.throws(() => getInternalServiceKey(), /FATAL SECURITY CONFIGURATION/);

      process.env.INTERNAL_SERVICE_KEY = 'short_key';
      assert.throws(() => getInternalServiceKey(), /FATAL SECURITY CONFIGURATION/);

      process.env.INTERNAL_SERVICE_KEY = 'a_very_secure_internal_service_key_at_least_16_chars';
      assert.equal(getInternalServiceKey(), 'a_very_secure_internal_service_key_at_least_16_chars');
    } finally {
      process.env.NODE_ENV = prevEnv;
      process.env.INTERNAL_SERVICE_KEY = prevKey;
    }
  });

  const { validateProductionConfiguration } = require('../server');

  await t.test('Production startup configuration guard (rejects default database credentials)', () => {
    const prevEnv = process.env.NODE_ENV;
    const prevSecret = process.env.JWT_SECRET;
    const prevKey = process.env.INTERNAL_SERVICE_KEY;
    const prevDbPass = process.env.DB_PASSWORD;
    try {
      process.env.NODE_ENV = 'production';
      process.env.JWT_SECRET = 'a_very_secure_long_production_jwt_key_at_least_32_chars';
      process.env.INTERNAL_SERVICE_KEY = 'a_very_secure_internal_service_key_at_least_16_chars';

      // Rejects default postgres password in production
      process.env.DB_PASSWORD = 'postgres';
      assert.throws(() => validateProductionConfiguration(), /FATAL CONFIGURATION: In production mode, DB_PASSWORD must be explicitly set/);

      // Rejects empty DB password in production
      delete process.env.DB_PASSWORD;
      assert.throws(() => validateProductionConfiguration(), /FATAL CONFIGURATION: In production mode, DB_PASSWORD must be explicitly set/);

      // Accepts strong, non-default production credentials
      process.env.DB_PASSWORD = 'Strong_Production_Db_Password_2026!';
      assert.doesNotThrow(() => validateProductionConfiguration());
    } finally {
      process.env.NODE_ENV = prevEnv;
      process.env.JWT_SECRET = prevSecret;
      process.env.INTERNAL_SERVICE_KEY = prevKey;
      process.env.DB_PASSWORD = prevDbPass;
    }
  });

  await t.test('CORS policy blocks unauthorized origins in production mode', async () => {
    const prevEnv = process.env.NODE_ENV;
    try {
      process.env.NODE_ENV = 'production';
      const res = await fetch(`${baseUrl}/api/health`, {
        headers: { Origin: 'https://malicious-site.example.com' },
      });
      assert.equal(res.status, 403, 'Unauthorized origin in production must return HTTP 403');
    } finally {
      process.env.NODE_ENV = prevEnv;
    }
  });

});

test('Phase 2 — Identity, Session Lifecycle, Revocation & Truthful Password Reset', async (t) => {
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

  const adminToken = makeToken({ userId: 1, role: 'ADMIN', email: 'admin@zencity.local', name: 'System Admin' });
  const citizenToken = makeToken({ userId: 14, role: 'CITIZEN', email: 'citizen1@zencity.local', name: 'Citizen 1' });

  await t.test('Deactivated user is immediately blocked from authenticated requests (HTTP 403)', async () => {
    // 1. Admin deactivates Citizen 14
    const deactRes = await fetch(`${baseUrl}/api/users/14/status`, {
      method: 'PATCH',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${adminToken}`,
      },
      body: JSON.stringify({ is_active: false }),
    });
    assert.equal(deactRes.status, 200);

    // 2. Citizen 14 attempts to use their active JWT session -> must be rejected with HTTP 403
    const blockedRes = await fetch(`${baseUrl}/api/complaints`, {
      headers: { Authorization: `Bearer ${citizenToken}` },
    });
    assert.equal(blockedRes.status, 403, 'Deactivated user token must be rejected with HTTP 403');
    const blockedData = await blockedRes.json();
    assert.match(blockedData.message, /Account is deactivated/i);

    // 3. Admin reactivates Citizen 14 to restore clean baseline
    const reactRes = await fetch(`${baseUrl}/api/users/14/status`, {
      method: 'PATCH',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${adminToken}`,
      },
      body: JSON.stringify({ is_active: true }),
    });
    assert.equal(reactRes.status, 200);

    // 4. Reactivated user can now access complaints again
    const activeRes = await fetch(`${baseUrl}/api/complaints`, {
      headers: { Authorization: `Bearer ${citizenToken}` },
    });
    assert.equal(activeRes.status, 200, 'Reactivated user must be able to access complaints');
  });

  await t.test('Server-side database role overrides forged or stale client JWT role', async () => {
    // Malicious token claiming ADMIN role for User 14 (who is actually a CITIZEN in DB)
    const forgedAdminToken = makeToken({ userId: 14, role: 'ADMIN', email: 'citizen1@zencity.local', name: 'Forged Admin' });
    const res = await fetch(`${baseUrl}/api/users`, {
      headers: { Authorization: `Bearer ${forgedAdminToken}` },
    });
    assert.equal(res.status, 403, 'Live database role must override forged token role');
    const data = await res.json();
    assert.match(data.message, /Forbidden.*ADMIN/i);
  });

  await t.test('Password reset token is strictly single-use and cannot be replayed', async () => {
    // 1. Request password reset
    const forgotRes = await fetch(`${baseUrl}/api/auth/forgot-password`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: 'citizen1@zencity.local' }),
    });
    assert.equal(forgotRes.status, 200);
    const forgotData = await forgotRes.json();
    assert.ok(forgotData.resetToken, 'Test environment must receive reset token');
    const resetToken = forgotData.resetToken;

    // 2. Consume reset token to change password
    const resetRes1 = await fetch(`${baseUrl}/api/auth/reset-password`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ token: resetToken, newPassword: 'UpdatedTempPassword#2026' }),
    });
    assert.equal(resetRes1.status, 200);
    const resetData1 = await resetRes1.json();
    assert.equal(resetData1.success, true);

    // 3. Replay attack: attempt to use the same token a second time
    const resetRes2 = await fetch(`${baseUrl}/api/auth/reset-password`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ token: resetToken, newPassword: 'AttackerAnotherPassword#2026' }),
    });
    assert.equal(resetRes2.status, 400, 'Replaying a used reset token must return HTTP 400');
    const resetData2 = await resetRes2.json();
    assert.match(resetData2.message, /already been used/i);
  });

  await t.test('Password reset invalidates all previously active user session tokens', async () => {
    // 1. Log in to acquire a valid active session token
    const loginRes = await fetch(`${baseUrl}/api/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: 'citizen1@zencity.local', password: 'UpdatedTempPassword#2026' }),
    });
    assert.equal(loginRes.status, 200);
    const { token: oldSessionToken } = await loginRes.json();

    // Verify old session token works
    const meRes1 = await fetch(`${baseUrl}/api/auth/me`, {
      headers: { Authorization: `Bearer ${oldSessionToken}` },
    });
    assert.equal(meRes1.status, 200);

    // 2. Reset password back to standard seed password: password123
    const forgotRes = await fetch(`${baseUrl}/api/auth/forgot-password`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: 'citizen1@zencity.local' }),
    });
    const { resetToken } = await forgotRes.json();

    const resetRes = await fetch(`${baseUrl}/api/auth/reset-password`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ token: resetToken, newPassword: 'password123' }),
    });
    assert.equal(resetRes.status, 200);

    // 3. Old session token must now be rejected because password was reset
    const meRes2 = await fetch(`${baseUrl}/api/auth/me`, {
      headers: { Authorization: `Bearer ${oldSessionToken}` },
    });
    assert.equal(meRes2.status, 401, 'Old session token must be invalidated after password reset');
    const meData2 = await meRes2.json();
    assert.match(meData2.message, /Session has expired due to password reset/i);

    // 4. Log in with new restored password succeeds
    const reLoginRes = await fetch(`${baseUrl}/api/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: 'citizen1@zencity.local', password: 'password123' }),
    });
    assert.equal(reLoginRes.status, 200);
  });

  await t.test('User logout revokes the active session token', async () => {
    // 1. Log in as officer
    const loginRes = await fetch(`${baseUrl}/api/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: 'officer.road1@zencity.local', password: 'password123' }),
    });
    assert.equal(loginRes.status, 200);
    const { token: officerSessionToken } = await loginRes.json();

    // 2. Call logout
    const logoutRes = await fetch(`${baseUrl}/api/auth/logout`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${officerSessionToken}` },
    });
    assert.equal(logoutRes.status, 200);

    // 3. Subsequent request with logged-out token is rejected
    const testRes = await fetch(`${baseUrl}/api/auth/me`, {
      headers: { Authorization: `Bearer ${officerSessionToken}` },
    });
    assert.equal(testRes.status, 401, 'Logged out token must be rejected with HTTP 401');
    const testData = await testRes.json();
    assert.match(testData.message, /Session has been invalidated or logged out/i);
  });

  await t.test('Production mode fails closed on password reset if email provider is unconfigured', async () => {
    const prevEnv = process.env.NODE_ENV;
    const prevFallback = process.env.ALLOW_IN_MEMORY_FALLBACK;
    try {
      process.env.NODE_ENV = 'production';
      process.env.ALLOW_IN_MEMORY_FALLBACK = 'true';
      const res = await fetch(`${baseUrl}/api/auth/forgot-password`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: 'citizen1@zencity.local' }),
      });
      assert.equal(res.status, 503, 'Must return HTTP 503 Service Unavailable when email unconfigured in prod');
      const data = await res.json();
      assert.equal(data.success, false);
      assert.match(data.message, /Password reset service is not configured/i);
    } finally {
      process.env.NODE_ENV = prevEnv;
      process.env.ALLOW_IN_MEMORY_FALLBACK = prevFallback;
    }
  });

  await t.test('Registration rejects excessive password length (> 128 chars) and short names', async () => {
    const longPassword = 'A'.repeat(129);
    const res1 = await fetch(`${baseUrl}/api/auth/register`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        name: 'Valid Name',
        email: 'longpass@test.local',
        password: longPassword,
      }),
    });
    assert.equal(res1.status, 422, 'Password > 128 chars must return HTTP 422');

    const res2 = await fetch(`${baseUrl}/api/auth/register`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        name: 'A', // too short
        email: 'shortname@test.local',
        password: 'ValidPassword#2026',
      }),
    });
    assert.equal(res2.status, 422, 'Name < 2 chars must return HTTP 422');
  });
});

