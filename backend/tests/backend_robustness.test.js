const { test, describe, before, after } = require('node:test');
const assert = require('node:assert/strict');
const jwt = require('jsonwebtoken');
const app = require('../server');
const { getJwtSecret } = require('../config/jwt');
const upload = require('../middleware/upload');

describe('Phase 4: Backend Robustness, Error Handling & Business Logic', () => {
  let server;
  let baseUrl;
  const port = 5199;

  const adminToken = jwt.sign(
    { userId: 1, role: 'ADMIN', email: 'admin@zencity.local' },
    getJwtSecret(),
    { expiresIn: '1h' }
  );

  const citizenToken = jwt.sign(
    { userId: 28, role: 'CITIZEN', email: 'citizen@zencity.local' },
    getJwtSecret(),
    { expiresIn: '1h' }
  );

  const officerToken = jwt.sign(
    { userId: 2, role: 'OFFICER', email: 'officer@zencity.local' },
    getJwtSecret(),
    { expiresIn: '1h' }
  );

  before(async () => {
    server = app.startServer(port);
    baseUrl = `http://127.0.0.1:${port}`;
  });

  after(async () => {
    if (app.stopServer) {
      await app.stopServer();
    }
  });

  // ==========================================================================
  // 1. Uniform JSON Responses & Standard Error Handling
  // ==========================================================================
  describe('1. Standardized Error Handling & Uniform JSON Contracts', () => {
    test('Undefined routes return standard HTTP 404 JSON response', async () => {
      const res = await fetch(`${baseUrl}/api/non_existent_endpoint`);
      assert.strictEqual(res.status, 404);
      const data = await res.json();
      assert.strictEqual(data.success, false);
      assert.strictEqual(data.message, 'Resource not found.');
    });

    test('Invalid integer complaint ID returns HTTP 400', async () => {
      const res = await fetch(`${baseUrl}/api/complaints/invalid_id`, {
        headers: { Authorization: `Bearer ${citizenToken}` },
      });
      assert.strictEqual(res.status, 400);
      const data = await res.json();
      assert.strictEqual(data.success, false);
      assert.match(data.message, /Invalid complaint ID/i);
    });

    test('Zero or negative complaint ID returns HTTP 400', async () => {
      const res = await fetch(`${baseUrl}/api/complaints/0`, {
        headers: { Authorization: `Bearer ${citizenToken}` },
      });
      assert.strictEqual(res.status, 400);
      const data = await res.json();
      assert.strictEqual(data.success, false);
    });

    test('Invalid user ID in updateUserStatus returns HTTP 400', async () => {
      const res = await fetch(`${baseUrl}/api/users/not-a-number/status`, {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${adminToken}`,
        },
        body: JSON.stringify({ is_active: false }),
      });
      assert.strictEqual(res.status, 400);
      const data = await res.json();
      assert.strictEqual(data.success, false);
      assert.match(data.message, /Invalid user ID/i);
    });

    test('Invalid notification ID in markAsRead returns HTTP 400', async () => {
      const res = await fetch(`${baseUrl}/api/notifications/invalid-id/read`, {
        method: 'PATCH',
        headers: { Authorization: `Bearer ${citizenToken}` },
      });
      assert.strictEqual(res.status, 400);
      const data = await res.json();
      assert.strictEqual(data.success, false);
      assert.match(data.message, /Invalid notification ID/i);
    });
  });

  // ==========================================================================
  // 2. Input Validation & Bounds Checking
  // ==========================================================================
  describe('2. Comprehensive Input Validation & Coordinate Bounds', () => {
    test('createComplaint rejects non-integer category_id and ward_id with HTTP 422', async () => {
      const res = await fetch(`${baseUrl}/api/complaints`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${citizenToken}`,
        },
        body: JSON.stringify({
          title: 'Broken streetlight',
          description: 'Streetlight has been flickering for days.',
          category_id: 'non-numeric',
          ward_id: 1,
        }),
      });
      assert.strictEqual(res.status, 422);
      const data = await res.json();
      assert.strictEqual(data.success, false);
      assert.match(data.message, /positive integers/i);
    });

    test('createComplaint rejects out-of-bounds latitude (> 90) with HTTP 422', async () => {
      const res = await fetch(`${baseUrl}/api/complaints`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${citizenToken}`,
        },
        body: JSON.stringify({
          title: 'Damaged sidewalk',
          description: 'Sidewalk blocks broken.',
          category_id: 1,
          ward_id: 1,
          latitude: 95.0,
          longitude: 73.85,
        }),
      });
      assert.strictEqual(res.status, 422);
      const data = await res.json();
      assert.strictEqual(data.success, false);
      assert.match(data.message, /Latitude must be a valid number between -90 and 90/i);
    });

    test('createComplaint rejects out-of-bounds longitude (> 180) with HTTP 422', async () => {
      const res = await fetch(`${baseUrl}/api/complaints`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${citizenToken}`,
        },
        body: JSON.stringify({
          title: 'Damaged sidewalk',
          description: 'Sidewalk blocks broken.',
          category_id: 1,
          ward_id: 1,
          latitude: 18.52,
          longitude: 200.0,
        }),
      });
      assert.strictEqual(res.status, 422);
      const data = await res.json();
      assert.strictEqual(data.success, false);
      assert.match(data.message, /Longitude must be a valid number between -180 and 180/i);
    });

    test('assignComplaint rejects empty assignment payload with HTTP 422', async () => {
      const res = await fetch(`${baseUrl}/api/complaints/1/assign`, {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${adminToken}`,
        },
        body: JSON.stringify({}),
      });
      assert.strictEqual(res.status, 422);
      const data = await res.json();
      assert.strictEqual(data.success, false);
      assert.match(data.message, /department_id or assigned_officer_id is required/i);
    });
  });

  // ==========================================================================
  // 3. Upload Restrictions & File Security
  // ==========================================================================
  describe('3. File Upload Safety & Extension Constraints', () => {
    test('Multer configuration enforces 5MB limit and strict file filter', () => {
      assert.ok(upload.limits, 'Multer limits must be defined');
      assert.strictEqual(upload.limits.fileSize, 5 * 1024 * 1024, 'File size limit must be exactly 5MB');
      assert.strictEqual(typeof upload.fileFilter, 'function', 'fileFilter must be defined');
    });

    test('fileFilter rejects non-image extension (.sh, .exe, .pdf)', () => {
      let accepted = null;
      let filterError = null;

      const fakeFile = {
        originalname: 'exploit.sh',
        mimetype: 'application/x-sh',
      };

      upload.fileFilter({}, fakeFile, (err, pass) => {
        filterError = err;
        accepted = pass;
      });

      assert.strictEqual(accepted, false);
      assert.ok(filterError instanceof Error);
      assert.match(filterError.message, /Only image files/i);
    });

    test('fileFilter accepts valid image formats (JPEG, PNG, WebP)', () => {
      const validCases = [
        { originalname: 'photo.jpg', mimetype: 'image/jpeg' },
        { originalname: 'evidence.png', mimetype: 'image/png' },
        { originalname: 'pothole.webp', mimetype: 'image/webp' },
      ];

      for (const item of validCases) {
        let accepted = null;
        let filterError = null;
        upload.fileFilter({}, item, (err, pass) => {
          filterError = err;
          accepted = pass;
        });
        assert.strictEqual(filterError, null);
        assert.strictEqual(accepted, true);
      }
    });
  });

  // ==========================================================================
  // 4. Rate Limiting & Lifecycle Shutdown
  // ==========================================================================
  describe('4. Rate Limiting Headers & Graceful Server Lifecycle', () => {
    test('General API requests receive rate limit headers', async () => {
      // CI disables rate limiting for the rest of the suite; the limiter reads the flag
      // per request, so enable it just for this call and restore it afterwards.
      const previous = process.env.RATE_LIMIT_DISABLED;
      delete process.env.RATE_LIMIT_DISABLED;
      try {
        const res = await fetch(`${baseUrl}/api/categories`);
        assert.strictEqual(res.status, 200);
        assert.ok(res.headers.has('ratelimit-limit') || res.headers.has('x-ratelimit-limit'));
      } finally {
        if (previous === undefined) delete process.env.RATE_LIMIT_DISABLED;
        else process.env.RATE_LIMIT_DISABLED = previous;
      }
    });

    test('stopServer and gracefulShutdown are exported for clean teardown', () => {
      assert.strictEqual(typeof app.stopServer, 'function');
      assert.strictEqual(typeof app.gracefulShutdown, 'function');
    });
  });

  // ==========================================================================
  // 5. Phase 4: API Contracts, Magic Bytes, Payload Ceilings & Circuit Resilience
  // ==========================================================================
  describe('5. Phase 4: API Contracts, Payload Ceilings, Upload Safety & Resilience', () => {
    test('Malformed JSON payload returns standard HTTP 400 error', async () => {
      const res = await fetch(`${baseUrl}/api/auth/login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: '{"email": "broken-json',
      });
      assert.strictEqual(res.status, 400);
      const data = await res.json();
      assert.strictEqual(data.success, false);
      assert.match(data.message, /Malformed JSON payload/i);
    });

    test('Oversized request payload (> 1MB) returns HTTP 413 Payload Too Large', async () => {
      const hugeString = 'A'.repeat(1.2 * 1024 * 1024);
      const res = await fetch(`${baseUrl}/api/auth/login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: 'test@zencity.local', password: hugeString }),
      });
      assert.strictEqual(res.status, 413);
      const data = await res.json();
      assert.strictEqual(data.success, false);
      assert.match(data.message, /Payload Too Large/i);
    });

    test('upload.isValidImageBuffer accurately identifies valid image signatures', () => {
      assert.strictEqual(typeof upload.isValidImageBuffer, 'function');

      // Genuine JPEG header
      const jpegBuf = Buffer.from([0xFF, 0xD8, 0xFF, 0xE0, 0x00, 0x10, 0x4A, 0x46, 0x49, 0x46, 0x00, 0x01]);
      assert.strictEqual(upload.isValidImageBuffer(jpegBuf), true);

      // Genuine PNG header
      const pngBuf = Buffer.from([0x89, 0x50, 0x4E, 0x47, 0x0D, 0x0A, 0x1A, 0x0A, 0x00, 0x00, 0x00, 0x0D]);
      assert.strictEqual(upload.isValidImageBuffer(pngBuf), true);

      // Genuine WebP header
      const webpBuf = Buffer.from([0x52, 0x49, 0x46, 0x46, 0x00, 0x00, 0x00, 0x00, 0x57, 0x45, 0x42, 0x50]);
      assert.strictEqual(upload.isValidImageBuffer(webpBuf), true);

      // Malicious PHP / Shell script pretending to be image
      const shellBuf = Buffer.from('<?php echo "evil"; ?>');
      assert.strictEqual(upload.isValidImageBuffer(shellBuf), false);

      // HTML file pretending to be image
      const htmlBuf = Buffer.from('<html><script>alert(1)</script></html>');
      assert.strictEqual(upload.isValidImageBuffer(htmlBuf), false);

      // Too short buffer
      const shortBuf = Buffer.from([0xFF, 0xD8]);
      assert.strictEqual(upload.isValidImageBuffer(shortBuf), false);
    });

    test('Missing static uploaded file returns dedicated HTTP 404 response', async () => {
      const res = await fetch(`${baseUrl}/uploads/non_existent_image_12345.jpg`);
      assert.strictEqual(res.status, 404);
      const data = await res.json();
      assert.strictEqual(data.success, false);
      assert.strictEqual(data.message, 'Requested image not found.');
    });

    test('Map complaints endpoint clamps excessive limits to 1000', async () => {
      const res = await fetch(`${baseUrl}/api/map?limit=99999`, {
        headers: { Authorization: `Bearer ${adminToken}` },
      });
      assert.strictEqual(res.status, 200);
      const data = await res.json();
      assert.strictEqual(data.success, true);
      assert.ok(Array.isArray(data.data));
      assert.ok(data.data.length <= 1000);
    });

    test('createComplaint rejects too short title (< 3 chars) with HTTP 422', async () => {
      const res = await fetch(`${baseUrl}/api/complaints`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${citizenToken}`,
        },
        body: JSON.stringify({
          title: 'Hi',
          description: 'Valid complaint description here.',
          category_id: 1,
          ward_id: 1,
        }),
      });
      assert.strictEqual(res.status, 422);
      const data = await res.json();
      assert.strictEqual(data.success, false);
      assert.match(data.message, /Title must be between 3 and 200 characters/i);
    });

    test('createComplaint rejects too short description (< 5 chars) with HTTP 422', async () => {
      const res = await fetch(`${baseUrl}/api/complaints`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${citizenToken}`,
        },
        body: JSON.stringify({
          title: 'Valid Complaint Title',
          description: 'No',
          category_id: 1,
          ward_id: 1,
        }),
      });
      assert.strictEqual(res.status, 422);
      const data = await res.json();
      assert.strictEqual(data.success, false);
      assert.match(data.message, /Description must be between 5 and 2000 characters/i);
    });

    test('createCategory rejects short category_name (< 2 chars) with HTTP 422', async () => {
      const res = await fetch(`${baseUrl}/api/categories`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${adminToken}`,
        },
        body: JSON.stringify({
          category_name: 'X',
          category_group: 'Infrastructure',
        }),
      });
      assert.strictEqual(res.status, 422);
      const data = await res.json();
      assert.strictEqual(data.success, false);
      assert.match(data.message, /Category name must be between 2 and 100 characters/i);
    });

    test('updateUserStatus synchronizes live role preventing stale token elevation', async () => {
      // 1. Issue token for officer user 3
      const targetOfficerToken = jwt.sign(
        { userId: 3, role: 'OFFICER', email: 'officer_demote_test@zencity.local', authTime: Date.now() },
        getJwtSecret(),
        { expiresIn: '1h' }
      );

      try {
        // 2. Admin updates role to CITIZEN
        const res = await fetch(`${baseUrl}/api/users/3/status`, {
          method: 'PATCH',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${adminToken}`,
          },
          body: JSON.stringify({ role: 'CITIZEN' }),
        });
        assert.strictEqual(res.status, 200);

        // 3. User attempts to access officer-only resource with old token -> rejected (403 due to live role sync)
        const testRes = await fetch(`${baseUrl}/api/complaints/1/status`, {
          method: 'PATCH',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${targetOfficerToken}`,
          },
          body: JSON.stringify({ status: 'IN_PROGRESS' }),
        });
        assert.strictEqual(testRes.status, 403, 'Stale token must be rejected with 403 due to live role synchronization');
      } finally {
        // Always restore user 3 back to OFFICER
        await fetch(`${baseUrl}/api/users/3/status`, {
          method: 'PATCH',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${adminToken}`,
          },
          body: JSON.stringify({ role: 'OFFICER' }),
        });
      }
    });
  });
});
