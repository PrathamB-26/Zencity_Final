const test = require('node:test');
const assert = require('node:assert/strict');
const bcrypt = require('bcrypt');

test('Security & Cryptography - Password Verification', async (t) => {
  await t.test('Real bcrypt hash must match password123', async () => {
    const seedHash = '$2b$10$7llW8HhuI7t8GDNY0RcyUeXPfpHl20/Lv2XPA3mPM2F3XJJ9Ip0n.';
    const isMatch = await bcrypt.compare('password123', seedHash);
    assert.equal(isMatch, true, 'password123 must match the seed hash');
  });

  await t.test('Arbitrary passwords must fail bcrypt verification', async () => {
    const seedHash = '$2b$10$7llW8HhuI7t8GDNY0RcyUeXPfpHl20/Lv2XPA3mPM2F3XJJ9Ip0n.';
    const isMatch = await bcrypt.compare('wrongpassword', seedHash);
    assert.equal(isMatch, false, 'Invalid passwords must be rejected');
  });

  await t.test('User registration produces verifiable hashes', async () => {
    const userPassword = 'MySecretPassword#2026';
    const salt = await bcrypt.genSalt(10);
    const hash = await bcrypt.hash(userPassword, salt);
    
    assert.equal(await bcrypt.compare(userPassword, hash), true);
    assert.equal(await bcrypt.compare('password123', hash), false, 'password123 must NOT match arbitrary user passwords');
  });
});

const { VALID_TRANSITIONS, calculateDueDate } = require('../controllers/complaintController');

test('Domain Logic - Complaint State Machine Transitions (Production Implementation)', (t) => {
  assert.ok(VALID_TRANSITIONS, 'VALID_TRANSITIONS must be exported from complaintController');
  assert.deepEqual(VALID_TRANSITIONS['SUBMITTED'], ['ASSIGNED', 'REJECTED', 'WITHDRAWN']);
  assert.ok(VALID_TRANSITIONS['SUBMITTED'].includes('ASSIGNED'));
  assert.ok(VALID_TRANSITIONS['SUBMITTED'].includes('WITHDRAWN'));
  assert.ok(!VALID_TRANSITIONS['SUBMITTED'].includes('CLOSED'), 'Cannot jump from SUBMITTED to CLOSED directly');
  assert.ok(!VALID_TRANSITIONS['IN_PROGRESS'].includes('CLOSED'), 'Must resolve before closing');
  assert.equal(VALID_TRANSITIONS['CLOSED'].length, 0, 'CLOSED is terminal');
  assert.equal(VALID_TRANSITIONS['WITHDRAWN'].length, 0, 'WITHDRAWN is terminal');
});

test('SLA Priority Computation (Production Implementation)', (t) => {
  assert.equal(typeof calculateDueDate, 'function', 'calculateDueDate must be exported from complaintController');
  const base = new Date('2026-01-01T00:00:00Z');
  assert.equal(calculateDueDate('CRITICAL', base).toISOString(), '2026-01-02T00:00:00.000Z');
  assert.equal(calculateDueDate('HIGH', base).toISOString(), '2026-01-03T00:00:00.000Z');
  assert.equal(calculateDueDate('MEDIUM', base).toISOString(), '2026-01-05T00:00:00.000Z');
  assert.equal(calculateDueDate('LOW', base).toISOString(), '2026-01-08T00:00:00.000Z');
});

test('Application Baseline - Express Configuration, Startup & Health Endpoints', async (t) => {
  const serverModule = require('../server');
  const { app, parsePort, startServer } = serverModule;

  await t.test('Module exports both Express app and named properties', () => {
    assert.equal(typeof serverModule, 'function', 'Default export must be express app function');
    assert.equal(typeof app, 'function', 'Named app must be express app function');
    assert.equal(serverModule, app, 'Default and named app export must be identical');
    assert.equal(typeof startServer, 'function', 'startServer function must be exported');
    assert.equal(typeof parsePort, 'function', 'parsePort function must be exported');
  });

  await t.test('parsePort correctly validates inputs and reports errors', () => {
    assert.equal(parsePort('3000'), 3000);
    assert.equal(parsePort(8080), 8080);
    assert.equal(parsePort(0), 0, 'Port 0 (ephemeral) must be allowed for test servers');
    assert.equal(parsePort(''), 5000, 'Empty string must default to 5000');
    assert.equal(parsePort(undefined), 5000, 'Undefined must default to 5000');
    assert.equal(parsePort(null), 5000, 'Null must default to 5000');

    assert.throws(() => parsePort('abc'), /Invalid PORT specified/);
    assert.throws(() => parsePort('-5'), /Invalid PORT specified/);
    assert.throws(() => parsePort('70000'), /Invalid PORT specified/);
    assert.throws(() => parsePort('5000abc'), /Invalid PORT specified/);
    assert.throws(() => parsePort('3000.5'), /Invalid PORT specified/);
  });

  await t.test('startServer starts and returns listening server idempotently', () => {
    const s1 = startServer(0);
    assert.ok(s1);
    const s2 = startServer(0);
    assert.strictEqual(s1, s2, 'Calling startServer when already listening must return existing server instance');
    s1.close();
  });

  await t.test('Both /health and /api/health endpoints respond with healthy status', async () => {
    await new Promise((resolve, reject) => {
      const testServer = app.listen(0, async () => {
        const port = testServer.address().port;
        try {
          // Check root /health (container orchestrator probe)
          const rootRes = await fetch(`http://127.0.0.1:${port}/health`);
          assert.equal(rootRes.status, 200, 'Root /health must return HTTP 200');
          const rootData = await rootRes.json();
          assert.equal(rootData.status, 'healthy');
          assert.ok(rootData.service);
          assert.ok(rootData.uptime !== undefined);

          // Check /api/health (standard API endpoint)
          const apiRes = await fetch(`http://127.0.0.1:${port}/api/health`);
          assert.equal(apiRes.status, 200, '/api/health must return HTTP 200');
          const apiData = await apiRes.json();
          assert.equal(apiData.status, 'healthy');
          assert.equal(apiData.service, 'ZenCity Municipal Backend API');
          assert.ok(apiData.database, 'Health check must include database status');

          testServer.close(resolve);
        } catch (err) {
          testServer.close(() => reject(err));
        }
      });
    });
  });
});


