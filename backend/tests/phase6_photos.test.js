// Complaint photos (roadmap 6): stored through services/storage.js and served only via
// GET /api/complaints/:id/photo to people who may open the complaint. Uses the local
// driver in a throwaway directory; the S3 driver is covered by storage_s3.test.js.
const os = require('os');
const fs = require('fs');
const path = require('path');

const uploadsDir = fs.mkdtempSync(path.join(os.tmpdir(), 'zencity-photos-'));
process.env.UPLOADS_DIR = uploadsDir;
process.env.STORAGE_DRIVER = 'local';

const test = require('node:test');
const assert = require('node:assert/strict');
const { app } = require('../server');
const db = require('../config/db');

// Smallest valid PNG (1x1 transparent pixel)
const PNG = Buffer.from(
  '89504E470D0A1A0A0000000D4948445200000001000000010806000000' +
  '1F15C4890000000D49444154789C6360000002000154A24F5D0000000049454E44AE426082',
  'hex'
);

test('Phase 6: complaint photos', async (t) => {
  let server;
  let baseUrl;
  await new Promise((resolve) => {
    server = app.listen(0, () => {
      baseUrl = `http://127.0.0.1:${server.address().port}`;
      resolve();
    });
  });
  t.after(() => {
    server.close();
    fs.rmSync(uploadsDir, { recursive: true, force: true });
  });

  const register = async (label) => {
    const res = await fetch(`${baseUrl}/api/auth/register`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name: `Photo ${label}`, email: `photo.${label}.${Date.now()}@zencity.local`, password: 'PhotoPass#1' }),
    });
    return (await res.json()).token;
  };
  const owner = await register('owner');
  const intruder = await register('intruder');
  const { rows: [category] } = await db.query('SELECT category_id FROM categories WHERE is_active ORDER BY category_id LIMIT 1');

  const fileCount = () => fs.readdirSync(uploadsDir).length;
  const form = (fields, photo = PNG) => {
    const fd = new FormData();
    for (const [k, v] of Object.entries(fields)) fd.append(k, String(v));
    if (photo) fd.append('image', new Blob([photo], { type: 'image/png' }), 'photo.png');
    return fd;
  };
  const auth = (token) => ({ Authorization: `Bearer ${token}` });

  const created = await fetch(`${baseUrl}/api/complaints`, {
    method: 'POST',
    headers: auth(owner),
    body: form({ title: 'Photo complaint', description: 'Has a photo attached', category_id: category.category_id, ward_id: 1 }),
  });
  assert.equal(created.status, 201);
  const { complaint } = await created.json();
  t.after(() => db.query('DELETE FROM complaints WHERE complaint_id = $1', [complaint.complaint_id]));

  await t.test('the photo is stored under a random key, not a public path', () => {
    assert.match(complaint.image, /^complaint-\d+-[0-9a-f]{16}\.png$/);
    assert.ok(fs.existsSync(path.join(uploadsDir, complaint.image)));
  });

  await t.test('the owner can fetch it through the API', async () => {
    const res = await fetch(`${baseUrl}/api/complaints/${complaint.complaint_id}/photo`, { headers: auth(owner) });
    assert.equal(res.status, 200);
    assert.equal(res.headers.get('content-type'), 'image/png');
    assert.match(res.headers.get('cache-control'), /private/);
    assert.equal(res.headers.get('x-content-type-options'), 'nosniff');
    assert.deepEqual(Buffer.from(await res.arrayBuffer()), PNG);
  });

  await t.test('other citizens, anonymous visitors and the old /uploads path get nothing', async () => {
    assert.equal((await fetch(`${baseUrl}/api/complaints/${complaint.complaint_id}/photo`, { headers: auth(intruder) })).status, 403);
    assert.equal((await fetch(`${baseUrl}/api/complaints/${complaint.complaint_id}/photo`)).status, 401);
    assert.equal((await fetch(`${baseUrl}/uploads/${complaint.image}`)).status, 404);
    const docket = await (await fetch(`${baseUrl}/api/complaints/public/${complaint.tracking_code}`)).json();
    assert.equal(docket.complaint.image, undefined);
  });

  await t.test('a complaint without a photo answers 404', async () => {
    const res = await fetch(`${baseUrl}/api/complaints`, {
      method: 'POST',
      headers: { ...auth(owner), 'Content-Type': 'application/json' },
      body: JSON.stringify({ title: 'No photo', description: 'Nothing attached', category_id: category.category_id, ward_id: 1 }),
    });
    const id = (await res.json()).complaint.complaint_id;
    try {
      assert.equal((await fetch(`${baseUrl}/api/complaints/${id}/photo`, { headers: auth(owner) })).status, 404);
    } finally {
      await db.query('DELETE FROM complaints WHERE complaint_id = $1', [id]);
    }
  });

  await t.test('replacing the photo deletes the old file', async () => {
    const before = complaint.image;
    const res = await fetch(`${baseUrl}/api/complaints/${complaint.complaint_id}`, {
      method: 'PATCH', headers: auth(owner), body: form({}),
    });
    assert.equal(res.status, 200);
    const after = (await res.json()).complaint.image;
    assert.notEqual(after, before);
    // Removal of the old file is best-effort and asynchronous
    await new Promise((r) => setTimeout(r, 100));
    assert.equal(fs.existsSync(path.join(uploadsDir, before)), false);
    assert.ok(fs.existsSync(path.join(uploadsDir, after)));
  });

  await t.test('a rejected request leaves no stored file behind', async () => {
    const before = fileCount();
    const badCategory = await fetch(`${baseUrl}/api/complaints`, {
      method: 'POST', headers: auth(owner),
      body: form({ title: 'Bad category', description: 'Should be rejected', category_id: 999999, ward_id: 1 }),
    });
    assert.equal(badCategory.status, 400);
    const forbiddenEdit = await fetch(`${baseUrl}/api/complaints/${complaint.complaint_id}`, {
      method: 'PATCH', headers: auth(intruder), body: form({}),
    });
    assert.equal(forbiddenEdit.status, 403);
    const fakeImage = await fetch(`${baseUrl}/api/complaints`, {
      method: 'POST', headers: auth(owner),
      body: form({ title: 'Fake image', description: 'Script renamed to png', category_id: category.category_id, ward_id: 1 }, Buffer.from('<?php echo 1; ?> padding')),
    });
    assert.equal(fakeImage.status, 400);
    assert.equal(fileCount(), before);
  });
});
