const test = require('node:test');
const assert = require('node:assert/strict');
const storage = require('../services/storage');
const { app } = require('../server');

test('Phase 1: Streaming I/O & Memory Hardening', async (t) => {
  let server;
  let baseUrl;
  let adminToken;

  await new Promise((resolve) => {
    server = app.listen(0, () => {
      baseUrl = `http://127.0.0.1:${server.address().port}`;
      resolve();
    });
  });

  t.after(() => {
    server.closeAllConnections?.();
    server.close();
    storage._resetForTests();
  });

  // Login as admin for CSV tests
  const loginRes = await fetch(`${baseUrl}/api/auth/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email: 'admin@zencity.local', password: 'password123' }),
  });
  if (loginRes.status === 200) {
    adminToken = (await loginRes.json()).token;
  }

  await t.test('1.1 Cursor-Streamed Complaint CSV Export emits chunked streaming headers', async () => {
    if (!adminToken) return;

    const res = await fetch(`${baseUrl}/api/analytics/export?format=csv`, {
      headers: { Authorization: `Bearer ${adminToken}` },
    });

    assert.strictEqual(res.status, 200);
    assert.ok(res.headers.get('content-type').includes('text/csv'));
    assert.ok(res.headers.get('content-disposition').includes('attachment; filename="zencity_complaints_'));
    assert.strictEqual(res.headers.get('transfer-encoding'), 'chunked');
    assert.strictEqual(res.headers.get('cache-control'), 'no-cache');

    const text = await res.text();
    const lines = text.split('\r\n').filter(Boolean);
    assert.ok(lines.length >= 1, 'Header must be present');
    assert.ok(lines[0].includes('complaint_id,title,status,priority'));
  });

  await t.test('1.2 S3 Media Pipeline generates presigned URLs for client offloading', async () => {
    const origEnv = { ...process.env };
    try {
      process.env.STORAGE_DRIVER = 's3';
      process.env.S3_BUCKET = 'zencity-test-bucket';
      process.env.S3_REGION = 'ap-south-1';
      process.env.S3_ACCESS_KEY_ID = 'test-access-key';
      process.env.S3_SECRET_ACCESS_KEY = 'test-secret-key-1234567890';
      storage._resetForTests();

      const s3Storage = storage.getStorage();
      assert.strictEqual(s3Storage.name, 's3');
      assert.strictEqual(typeof s3Storage.getDownloadUrl, 'function');

      const url = await s3Storage.getDownloadUrl('sample_photo.png', 300);
      assert.ok(url.startsWith('https://zencity-test-bucket.s3.ap-south-1.amazonaws.com/complaints/sample_photo.png?'));
      assert.ok(url.includes('X-Amz-Signature='));
      assert.ok(url.includes('X-Amz-Expires=300'));
    } finally {
      process.env = origEnv;
      storage._resetForTests();
    }
  });
});
