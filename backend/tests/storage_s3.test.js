// S3 storage driver against a real S3-compatible server. Skipped unless S3_TEST_ENDPOINT
// is set. Adobe S3Mock accepts any credentials, e.g.:
//   docker run -d -p 127.0.0.1:59000:9090 adobe/s3mock:3.11.0
//   S3_TEST_ENDPOINT=http://127.0.0.1:59000 S3_TEST_KEY=testkey S3_TEST_SECRET=testsecret123 node --test tests/storage_s3.test.js
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');

const endpoint = process.env.S3_TEST_ENDPOINT;

test('S3 storage driver', { skip: !endpoint && 'S3_TEST_ENDPOINT not set' }, async (t) => {
  const { S3Client, CreateBucketCommand } = require('@aws-sdk/client-s3');
  const bucket = `zencity-test-${Date.now()}`;
  Object.assign(process.env, {
    STORAGE_DRIVER: 's3',
    S3_BUCKET: bucket,
    S3_REGION: 'us-east-1',
    S3_ENDPOINT: endpoint,
    S3_FORCE_PATH_STYLE: 'true',
    S3_ACCESS_KEY_ID: process.env.S3_TEST_KEY,
    S3_SECRET_ACCESS_KEY: process.env.S3_TEST_SECRET,
  });
  const admin = new S3Client({
    region: 'us-east-1', endpoint, forcePathStyle: true,
    credentials: { accessKeyId: process.env.S3_TEST_KEY, secretAccessKey: process.env.S3_TEST_SECRET },
  });
  await admin.send(new CreateBucketCommand({ Bucket: bucket }));

  const storage = require('../services/storage');
  storage._resetForTests();
  const driver = storage.getStorage();
  assert.equal(driver.name, 's3');

  const key = 'complaint-1-0123456789abcdef.png';
  const tmp = path.join(os.tmpdir(), `s3-test-${Date.now()}.png`);
  const payload = Buffer.from('89504E470D0A1A0A-not-really-a-png', 'utf8');
  fs.writeFileSync(tmp, payload);

  await t.test('save uploads the object and removes the temp file', async () => {
    await driver.save(tmp, key);
    assert.equal(fs.existsSync(tmp), false);
  });

  await t.test('read streams it back with its content type', async () => {
    const { body, contentType } = await driver.read(key);
    const chunks = [];
    for await (const chunk of body) chunks.push(chunk);
    assert.deepEqual(Buffer.concat(chunks), payload);
    assert.equal(contentType, 'image/png');
  });

  await t.test('remove deletes it, and reading a missing key is a 404', async () => {
    await driver.remove(key);
    await assert.rejects(driver.read(key), (err) => err.status === 404);
  });
});
