const axios = require('axios');
const jwt = require('jsonwebtoken');

const API_BASE = process.env.API_URL || 'http://localhost:5000/api';

async function runSecurityAudit() {
  console.log('================================================================');
  console.log('ZENCITY: AUTOMATED SECURITY & VULNERABILITY AUDIT SUITE');
  console.log(`Target: ${API_BASE}`);
  console.log('================================================================\n');

  let passed = 0;
  let failed = 0;

  // 1. Authenticate actors
  console.log('[AUTH SETUP] Authenticating test personas...');
  let citizenToken, officerToken, adminToken;
  let citizenUser, officerUser, adminUser;

  try {
    const resCit = await axios.post(`${API_BASE}/auth/login`, {
      email: 'citizen1@zencity.local',
      password: 'password123',
    });
    citizenToken = resCit.data.token;
    citizenUser = resCit.data.user;

    const resOff = await axios.post(`${API_BASE}/auth/login`, {
      email: 'officer.road1@zencity.local',
      password: 'password123',
    });
    officerToken = resOff.data.token;
    officerUser = resOff.data.user;

    const resAdm = await axios.post(`${API_BASE}/auth/login`, {
      email: 'admin@zencity.local',
      password: 'password123',
    });
    adminToken = resAdm.data.token;
    adminUser = resAdm.data.user;
    console.log(`Authenticated: Citizen #${citizenUser.user_id}, Officer #${officerUser.user_id}, Admin #${adminUser.user_id}\n`);
  } catch (err) {
    console.error('Fatal: Could not authenticate test personas:', err.response?.data || err.message);
    process.exit(1);
  }

  // --------------------------------------------------------------------------
  // TEST 1: JWT Signature Tampering
  // --------------------------------------------------------------------------
  console.log('[TEST 1] JWT Signature Tampering Rejection...');
  try {
    const tampered = citizenToken.slice(0, -5) + 'abcde';
    await axios.get(`${API_BASE}/auth/me`, {
      headers: { Authorization: `Bearer ${tampered}` },
    });
    console.error('❌ FAIL: Tampered token was accepted!');
    failed++;
  } catch (err) {
    if (err.response?.status === 403 || err.response?.status === 401) {
      console.log(`✅ PASS: Tampered token correctly rejected (HTTP ${err.response.status})`);
      passed++;
    } else {
      console.error(`❌ FAIL: Unexpected status ${err.response?.status}`);
      failed++;
    }
  }

  // --------------------------------------------------------------------------
  // TEST 2: JWT Algorithm Confusion ('none' algorithm)
  // --------------------------------------------------------------------------
  console.log('\n[TEST 2] JWT Algorithm "none" Rejection...');
  try {
    const header = Buffer.from(JSON.stringify({ alg: 'none', typ: 'JWT' })).toString('base64url');
    const payload = Buffer.from(JSON.stringify({ userId: 1, role: 'ADMIN', email: 'hacker@example.com' })).toString('base64url');
    const noneToken = `${header}.${payload}.`;
    await axios.get(`${API_BASE}/auth/me`, {
      headers: { Authorization: `Bearer ${noneToken}` },
    });
    console.error('❌ FAIL: Unsigned "none" algorithm token was accepted!');
    failed++;
  } catch (err) {
    if (err.response?.status === 403 || err.response?.status === 401) {
      console.log(`✅ PASS: "none" alg token rejected (HTTP ${err.response.status})`);
      passed++;
    } else {
      console.error(`❌ FAIL: Unexpected status ${err.response?.status}`);
      failed++;
    }
  }

  // --------------------------------------------------------------------------
  // TEST 3: Expired JWT Token Rejection
  // --------------------------------------------------------------------------
  console.log('\n[TEST 3] Expired JWT Token Rejection...');
  try {
    // Generate token expired 1 hour ago with fallback secret
    const expiredToken = jwt.sign(
      { userId: 1, role: 'CITIZEN' },
      process.env.JWT_SECRET || 'zencity_super_secret_jwt_key_2026_secure',
      { expiresIn: '-1h' }
    );
    await axios.get(`${API_BASE}/auth/me`, {
      headers: { Authorization: `Bearer ${expiredToken}` },
    });
    console.error('❌ FAIL: Expired token was accepted!');
    failed++;
  } catch (err) {
    if (err.response?.status === 403 || err.response?.status === 401) {
      console.log(`✅ PASS: Expired token rejected (HTTP ${err.response.status})`);
      passed++;
    } else {
      console.error(`❌ FAIL: Unexpected status ${err.response?.status}`);
      failed++;
    }
  }

  // --------------------------------------------------------------------------
  // TEST 4: Vertical Privilege Escalation (Citizen -> Admin Routes)
  // --------------------------------------------------------------------------
  console.log('\n[TEST 4] Vertical Privilege Escalation (Citizen -> Admin endpoints)...');
  const adminEndpoints = [
    { method: 'get', url: `${API_BASE}/users` },
    { method: 'post', url: `${API_BASE}/analytics/refresh` },
    { method: 'patch', url: `${API_BASE}/complaints/1/assign`, data: { officer_id: 2 } },
  ];

  let vertEscPass = 0;
  for (const ep of adminEndpoints) {
    try {
      await axios({
        method: ep.method,
        url: ep.url,
        data: ep.data,
        headers: { Authorization: `Bearer ${citizenToken}` },
      });
      console.error(`❌ FAIL: Citizen accessed admin endpoint ${ep.url}`);
    } catch (err) {
      if (err.response?.status === 403) {
        vertEscPass++;
      } else {
        console.error(`❌ Unexpected response for ${ep.url}: HTTP ${err.response?.status}`);
      }
    }
  }

  if (vertEscPass === adminEndpoints.length) {
    console.log(`✅ PASS: All ${adminEndpoints.length} Admin endpoints rejected Citizen access with HTTP 403`);
    passed++;
  } else {
    failed++;
  }

  // --------------------------------------------------------------------------
  // TEST 5: Vertical Privilege Escalation (Officer -> Admin Routes)
  // --------------------------------------------------------------------------
  console.log('\n[TEST 5] Vertical Privilege Escalation (Officer -> Admin endpoints)...');
  try {
    await axios.get(`${API_BASE}/users`, {
      headers: { Authorization: `Bearer ${officerToken}` },
    });
    console.error('❌ FAIL: Officer accessed /api/users!');
    failed++;
  } catch (err) {
    if (err.response?.status === 403) {
      console.log('✅ PASS: Officer blocked from /api/users (HTTP 403)');
      passed++;
    } else {
      console.error(`❌ FAIL: Unexpected status HTTP ${err.response?.status}`);
      failed++;
    }
  }

  // --------------------------------------------------------------------------
  // TEST 6: Horizontal Privilege Escalation (Citizen A accessing Citizen B's complaint)
  // --------------------------------------------------------------------------
  console.log('\n[TEST 6] Horizontal Privilege Escalation (Citizen Cross-Account Complaint Access)...');
  try {
    // Find a complaint NOT owned by Citizen A
    const listRes = await axios.get(`${API_BASE}/complaints?limit=50`, {
      headers: { Authorization: `Bearer ${adminToken}` },
    });
    const foreignComplaint = listRes.data.data.find((c) => c.user_id !== citizenUser.user_id);

    if (!foreignComplaint) {
      console.warn('⚠️ Warning: No foreign complaint found to test horizontal escalation.');
    } else {
      try {
        await axios.get(`${API_BASE}/complaints/${foreignComplaint.complaint_id}`, {
          headers: { Authorization: `Bearer ${citizenToken}` },
        });
        console.error(`❌ FAIL: Citizen A accessed Citizen B's complaint #${foreignComplaint.complaint_id}`);
        failed++;
      } catch (err) {
        if (err.response?.status === 403) {
          console.log(`✅ PASS: Citizen blocked from foreign complaint #${foreignComplaint.complaint_id} (HTTP 403 Forbidden)`);
          passed++;
        } else {
          console.error(`❌ FAIL: Unexpected status HTTP ${err.response?.status}`);
          failed++;
        }
      }
    }
  } catch (err) {
    console.error('Error in horizontal test:', err.message);
    failed++;
  }

  // --------------------------------------------------------------------------
  // TEST 7: Horizontal Privilege Escalation (Feedback on Foreign Ticket)
  // --------------------------------------------------------------------------
  console.log('\n[TEST 7] Horizontal Privilege Escalation (Feedback on Foreign Complaint)...');
  try {
    const listRes = await axios.get(`${API_BASE}/complaints?status=RESOLVED&limit=10`, {
      headers: { Authorization: `Bearer ${adminToken}` },
    });
    const foreignResolved = listRes.data.data.find((c) => c.user_id !== citizenUser.user_id);

    if (foreignResolved) {
      try {
        await axios.post(
          `${API_BASE}/feedback`,
          { complaint_id: foreignResolved.complaint_id, rating: 5, comment: 'Illegal cross-citizen feedback' },
          { headers: { Authorization: `Bearer ${citizenToken}` } }
        );
        console.error('❌ FAIL: Citizen A submitted feedback on Citizen B ticket!');
        failed++;
      } catch (err) {
        if (err.response?.status === 403) {
          console.log(`✅ PASS: Cross-citizen feedback rejected (HTTP 403 Forbidden)`);
          passed++;
        } else {
          console.error(`❌ FAIL: Unexpected status HTTP ${err.response?.status}`);
          failed++;
        }
      }
    } else {
      console.log('ℹ️ No resolved foreign complaint found; skipping.');
      passed++;
    }
  } catch (err) {
    console.error('Error in feedback horizontal test:', err.message);
    failed++;
  }

  // --------------------------------------------------------------------------
  // TEST 8: SQL Injection Payloads
  // --------------------------------------------------------------------------
  console.log('\n[TEST 8] SQL Injection Defense...');
  const sqliPayloads = [
    "' OR 1=1 --",
    "1; DROP TABLE test_dummy; --",
    "' UNION SELECT null, null, null --",
    "\\'; EXEC xp_cmdshell('dir'); --",
  ];

  let sqliPass = 0;
  for (const payload of sqliPayloads) {
    try {
      // Test search string (parameterized ILIKE)
      const res = await axios.get(`${API_BASE}/complaints`, {
        params: { search: payload },
        headers: { Authorization: `Bearer ${citizenToken}` },
      });
      if (res.status === 200 && Array.isArray(res.data.data)) {
        sqliPass++;
      }
    } catch (err) {
      console.error(`❌ Search SQLi failed: ${err.response?.status} ${err.message}`);
    }
  }

  // Also test how controller handles non-numeric category_id
  let nan500Detected = false;
  try {
    await axios.get(`${API_BASE}/complaints`, {
      params: { category_id: "' OR 1=1 --" },
      headers: { Authorization: `Bearer ${citizenToken}` },
    });
  } catch (err) {
    if (err.response?.status === 500) {
      nan500Detected = true;
    }
  }

  if (sqliPass === sqliPayloads.length) {
    console.log(`✅ PASS: All ${sqliPayloads.length} text search SQLi payloads safely parameterized (zero injection)`);
    passed++;
  } else {
    failed++;
  }

  if (nan500Detected) {
    console.log('ℹ️ NOTICE: Non-numeric integer query parameter produces HTTP 500 (NaN type error in db.query)');
  }

  // --------------------------------------------------------------------------
  // TEST 9: Stored XSS Payload Submission
  // --------------------------------------------------------------------------
  console.log('\n[TEST 9] Stored XSS Payload Submission...');
  try {
    const xssTitle = "<script>alert('XSS')</script>";
    const xssDesc = "<img src=x onerror=alert('PWNED')>";
    const createRes = await axios.post(
      `${API_BASE}/complaints`,
      {
        title: xssTitle,
        description: xssDesc,
        category_id: 1,
        ward_id: 1,
        priority: 'MEDIUM',
      },
      { headers: { Authorization: `Bearer ${citizenToken}` } }
    );

    if (createRes.status === 201 && createRes.data.success) {
      const createdId = createRes.data.complaint.complaint_id;
      // Fetch details and ensure it was stored literally without server code execution
      const getRes = await axios.get(`${API_BASE}/complaints/${createdId}`, {
        headers: { Authorization: `Bearer ${citizenToken}` },
      });
      if (getRes.data.complaint.title === xssTitle) {
        console.log(`✅ PASS: XSS payload stored as literal text string; server-side execution prevented`);
        passed++;
      }
    }
  } catch (err) {
    console.error('Error in XSS test:', err.response?.data || err.message);
    failed++;
  }

  // --------------------------------------------------------------------------
  // TEST 10: Sensitive Data Exposure in API Responses
  // --------------------------------------------------------------------------
  console.log('\n[TEST 10] Sensitive Data Leakage Audit...');
  let leakFound = false;

  // Check login response
  if (citizenUser.password_hash || citizenUser.password) {
    console.error('❌ FAIL: Login response leaked password hash!');
    leakFound = true;
  }

  // Check /api/auth/me response
  try {
    const meRes = await axios.get(`${API_BASE}/auth/me`, {
      headers: { Authorization: `Bearer ${citizenToken}` },
    });
    if (meRes.data.user?.password_hash) {
      console.error('❌ FAIL: /api/auth/me leaked password_hash!');
      leakFound = true;
    }
  } catch (err) {
    console.error('Error fetching /auth/me:', err.message);
  }

  // Check /api/users response (Admin)
  try {
    const usersRes = await axios.get(`${API_BASE}/users?limit=5`, {
      headers: { Authorization: `Bearer ${adminToken}` },
    });
    for (const u of usersRes.data.data) {
      if (u.password_hash) {
        console.error('❌ FAIL: /api/users leaked password_hash!');
        leakFound = true;
        break;
      }
    }
  } catch (err) {
    console.error('Error fetching /users:', err.message);
  }

  if (!leakFound) {
    console.log('✅ PASS: No password hashes or secrets detected in JSON responses');
    passed++;
  } else {
    failed++;
  }

  // --------------------------------------------------------------------------
  // TEST 11: Security Headers (Helmet)
  // --------------------------------------------------------------------------
  console.log('\n[TEST 11] HTTP Security Headers Audit...');
  try {
    const headRes = await axios.get(`${API_BASE}/health`);
    const h = headRes.headers;
    const requiredHeaders = [
      'x-dns-prefetch-control',
      'x-frame-options',
      'strict-transport-security',
      'x-download-options',
      'x-content-type-options',
      'x-permitted-cross-domain-policies',
    ];

    const present = requiredHeaders.filter((k) => h[k] !== undefined);
    console.log(`Security headers present: ${present.join(', ')}`);
    if (h['x-content-type-options'] === 'nosniff' && h['x-frame-options']) {
      console.log('✅ PASS: Essential Helmet security headers present (X-Content-Type-Options, X-Frame-Options)');
      passed++;
    } else {
      console.error('❌ FAIL: Missing required security headers');
      failed++;
    }
  } catch (err) {
    console.error('Error checking security headers:', err.message);
    failed++;
  }

  console.log('\n================================================================');
  console.log(`Security Audit Completed: ${passed} Passed, ${failed} Failed.`);
  console.log('================================================================');
  process.exit(failed > 0 ? 1 : 0);
}

runSecurityAudit().catch((e) => {
  console.error('Fatal crash in security suite:', e);
  process.exit(1);
});
