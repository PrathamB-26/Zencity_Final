const fs = require('fs');
const path = require('path');

// Where complaint photos live. Two drivers, chosen by STORAGE_DRIVER:
//   local (default)  files under UPLOADS_DIR (default backend/uploads); fine for one instance
//                    with a persistent volume, as in docker-compose.
//   s3               any S3-compatible bucket (AWS S3, Cloudflare R2, MinIO) via S3_BUCKET,
//                    S3_REGION, S3_ENDPOINT, S3_ACCESS_KEY_ID, S3_SECRET_ACCESS_KEY and
//                    S3_FORCE_PATH_STYLE. Needed on hosts with ephemeral disks or several instances.
// Photos are never served directly: GET /api/complaints/:id/photo checks access first.

const CONTENT_TYPES = { '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.png': 'image/png', '.webp': 'image/webp' };

// complaints.image holds the storage key. Rows created before this module stored
// "/uploads/<file>"; the key is the file name either way, and never a path.
function toKey(stored) {
  if (!stored) return null;
  const key = path.basename(String(stored));
  return /^[A-Za-z0-9._-]+$/.test(key) ? key : null;
}

const contentTypeFor = (key) => CONTENT_TYPES[path.extname(key).toLowerCase()] || 'application/octet-stream';

function notFoundError() {
  const err = new Error('Photo not found.');
  err.status = 404;
  return err;
}

function localDriver() {
  const dir = process.env.UPLOADS_DIR || path.join(__dirname, '..', 'uploads');
  fs.mkdirSync(dir, { recursive: true });
  return {
    name: 'local',
    async save(tempPath, key) {
      try {
        await fs.promises.rename(tempPath, path.join(dir, key));
      } catch (err) {
        if (err.code !== 'EXDEV') throw err;
        // Temp dir on another device (common in containers): copy, then remove the temp file
        await fs.promises.copyFile(tempPath, path.join(dir, key));
        await fs.promises.unlink(tempPath).catch(() => {});
      }
    },
    async read(key) {
      const file = path.join(dir, key);
      const stat = await fs.promises.stat(file).catch(() => null);
      if (!stat || !stat.isFile()) throw notFoundError();
      return { body: fs.createReadStream(file), contentType: contentTypeFor(key), size: stat.size };
    },
    async remove(key) {
      await fs.promises.unlink(path.join(dir, key)).catch(() => {});
    },
  };
}

function s3Driver() {
  const { S3Client, PutObjectCommand, GetObjectCommand, DeleteObjectCommand } = require('@aws-sdk/client-s3');
  const { getSignedUrl } = require('@aws-sdk/s3-request-presigner');
  const bucket = process.env.S3_BUCKET;
  if (!bucket) throw new Error('STORAGE_DRIVER=s3 requires S3_BUCKET.');
  const client = new S3Client({
    region: process.env.S3_REGION || 'auto',
    endpoint: process.env.S3_ENDPOINT || undefined,
    forcePathStyle: process.env.S3_FORCE_PATH_STYLE === 'true',
    credentials: process.env.S3_ACCESS_KEY_ID
      ? { accessKeyId: process.env.S3_ACCESS_KEY_ID, secretAccessKey: process.env.S3_SECRET_ACCESS_KEY }
      : undefined,
  });
  const prefix = process.env.S3_PREFIX || 'complaints/';

  return {
    name: 's3',
    async save(tempPath, key) {
      const body = await fs.promises.readFile(tempPath);
      await client.send(new PutObjectCommand({ Bucket: bucket, Key: prefix + key, Body: body, ContentType: contentTypeFor(key) }));
      await fs.promises.unlink(tempPath).catch(() => {});
    },
    async read(key) {
      try {
        const res = await client.send(new GetObjectCommand({ Bucket: bucket, Key: prefix + key }));
        return { body: res.Body, contentType: res.ContentType || contentTypeFor(key), size: res.ContentLength };
      } catch (err) {
        if (err.name === 'NoSuchKey' || err.$metadata?.httpStatusCode === 404) throw notFoundError();
        throw err;
      }
    },
    async getDownloadUrl(key, expiresIn = 300) {
      const command = new GetObjectCommand({ Bucket: bucket, Key: prefix + key });
      return getSignedUrl(client, command, { expiresIn });
    },
    async remove(key) {
      await client.send(new DeleteObjectCommand({ Bucket: bucket, Key: prefix + key })).catch(() => {});
    },
  };
}

let driver = null;
function getStorage() {
  if (!driver) driver = process.env.STORAGE_DRIVER === 's3' ? s3Driver() : localDriver();
  return driver;
}

module.exports = { getStorage, toKey, contentTypeFor, _resetForTests: () => { driver = null; } };
