const { test, describe, before, after } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const jwt = require('jsonwebtoken');

const app = require('../server');
const db = require('../config/db');
const { getJwtSecret } = require('../config/jwt');
const migrate = require('../scripts/migrate');

describe('Phase 5: Performance, Viewport Queries, CSV Export & Dispute Workflow', () => {
  let server;
  let baseUrl;
  const port = 5235;

  const adminToken = jwt.sign(
    { userId: 1, role: 'ADMIN', email: 'admin@zencity.local', authTime: Date.now() },
    getJwtSecret(),
    { expiresIn: '1h' }
  );

  const citizenToken = jwt.sign(
    { userId: 14, role: 'CITIZEN', email: 'citizen1@zencity.local', authTime: Date.now() },
    getJwtSecret(),
    { expiresIn: '1h' }
  );

  const otherCitizenToken = jwt.sign(
    { userId: 15, role: 'CITIZEN', email: 'citizen2@zencity.local', authTime: Date.now() },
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
  // 1. Trigram GIN Search Indexes (Migration 005)
  // ==========================================================================
  describe('1. Trigram GIN Search Indexes Verification', () => {
    test('005_trgm_indexes.sql exists and contains GIN trgm index declarations', () => {
      const migPath = path.resolve(__dirname, '..', '..', 'database', 'migrations', '005_trgm_indexes.sql');
      assert.ok(fs.existsSync(migPath), '005_trgm_indexes.sql must exist');
      const content = fs.readFileSync(migPath, 'utf8');
      assert.ok(content.includes('CREATE EXTENSION IF NOT EXISTS pg_trgm;'));
      assert.ok(content.includes('idx_users_name_trgm'));
      assert.ok(content.includes('idx_users_email_trgm'));
      assert.ok(content.includes('idx_complaints_title_trgm'));
      assert.ok(content.includes('gin_trgm_ops'));
    });

    test('migration runner discovers 005_trgm_indexes.sql', () => {
      const files = migrate.getMigrationFiles();
      assert.ok(files.includes('005_trgm_indexes.sql'), 'Must discover 005_trgm_indexes.sql in migration list');
    });
  });

  // ==========================================================================
  // 2. Viewport-Bounded Map Queries
  // ==========================================================================
  describe('2. Viewport-Bounded Spatial Map Query', () => {
    test('GET /api/map/complaints with viewport bounds filters results', async () => {
      // Query with Pune bounding box
      const res = await fetch(
        `${baseUrl}/api/map/complaints?bounds_north=18.60&bounds_south=18.45&bounds_east=73.95&bounds_west=73.75`,
        { headers: { Authorization: `Bearer ${adminToken}` } }
      );

      assert.strictEqual(res.status, 200);
      const data = await res.json();
      assert.strictEqual(data.success, true);
      assert.ok(Array.isArray(data.data));

      // Each returned complaint must fall within the requested bounds
      for (const item of data.data) {
        const lat = parseFloat(item.latitude);
        const lon = parseFloat(item.longitude);
        assert.ok(lat >= 18.45 && lat <= 18.60, `Latitude ${lat} out of bounds`);
        assert.ok(lon >= 73.75 && lon <= 73.95, `Longitude ${lon} out of bounds`);
      }
    });

    test('GET /api/map/complaints with empty bounds returns zero out-of-bounds pins', async () => {
      // Query with very small rectangle where no complaints exist
      const res = await fetch(
        `${baseUrl}/api/map/complaints?bounds_north=1.0&bounds_south=0.5&bounds_east=1.0&bounds_west=0.5`,
        { headers: { Authorization: `Bearer ${adminToken}` } }
      );

      assert.strictEqual(res.status, 200);
      const data = await res.json();
      assert.strictEqual(data.success, true);
      assert.strictEqual(data.data.length, 0);
    });
  });

  // ==========================================================================
  // 3. Admin CSV Data Export Endpoint
  // ==========================================================================
  describe('3. Admin CSV Data Export Endpoint', () => {
    test('GET /api/analytics/export rejects unauthorized access (no token)', async () => {
      const res = await fetch(`${baseUrl}/api/analytics/export`);
      assert.strictEqual(res.status, 401);
    });

    test('GET /api/analytics/export forbids Citizen with 403 Forbidden', async () => {
      const res = await fetch(`${baseUrl}/api/analytics/export`, {
        headers: { Authorization: `Bearer ${citizenToken}` },
      });
      assert.strictEqual(res.status, 403);
    });

    test('GET /api/analytics/export permits Admin and streams CSV file with headers', async () => {
      const res = await fetch(`${baseUrl}/api/analytics/export?format=csv`, {
        headers: { Authorization: `Bearer ${adminToken}` },
      });

      assert.strictEqual(res.status, 200);
      const contentType = res.headers.get('content-type');
      assert.ok(contentType.includes('text/csv'), 'Must serve text/csv content type');

      const disposition = res.headers.get('content-disposition');
      assert.ok(disposition.includes('attachment; filename="zencity_complaints_'), 'Must include attachment disposition');

      const csvText = await res.text();
      const lines = csvText.split('\n');
      assert.ok(lines.length >= 1, 'CSV must contain at least a header row');

      const header = lines[0].trim();
      assert.ok(header.includes('complaint_id'));
      assert.ok(header.includes('title'));
      assert.ok(header.includes('status'));
      assert.ok(header.includes('priority'));
      assert.ok(header.includes('category'));
      assert.ok(header.includes('ward'));
      assert.ok(header.includes('department'));
      assert.ok(header.includes('citizen_name'));
      assert.ok(header.includes('officer_name'));
      assert.ok(header.includes('created_at'));
      assert.ok(header.includes('resolved_at'));
      assert.ok(header.includes('resolution_days'));
    });

    test('GET /api/analytics/export rejects invalid format with 400', async () => {
      const res = await fetch(`${baseUrl}/api/analytics/export?format=xml`, {
        headers: { Authorization: `Bearer ${adminToken}` },
      });
      assert.strictEqual(res.status, 400);
    });

    test('GET /api/analytics/export accepts valid date filters', async () => {
      const res = await fetch(`${baseUrl}/api/analytics/export?from=2026-01-01&to=2026-12-31`, {
        headers: { Authorization: `Bearer ${adminToken}` },
      });
      assert.strictEqual(res.status, 200);
    });
  });

  // ==========================================================================
  // 4. Citizen Complaint Dispute & Reopen Workflow
  // ==========================================================================
  describe('4. Citizen Complaint Dispute Workflow', () => {
    let resolvedComplaintId;

    before(async () => {
      // Find or setup a RESOLVED complaint owned by citizen #14
      if (db.isPostgresAvailable()) {
        const check = await db.query(
          `SELECT complaint_id FROM complaints WHERE user_id = 14 AND status = 'RESOLVED' LIMIT 1`
        );
        if (check.rows.length > 0) {
          resolvedComplaintId = check.rows[0].complaint_id;
        } else {
          // Update one complaint of user 14 to RESOLVED for testing
          const findAny = await db.query(
            `SELECT complaint_id FROM complaints WHERE user_id = 14 LIMIT 1`
          );
          if (findAny.rows.length > 0) {
            resolvedComplaintId = findAny.rows[0].complaint_id;
            await db.query(
              `UPDATE complaints SET status = 'RESOLVED', resolved_at = NOW() WHERE complaint_id = $1`,
              [resolvedComplaintId]
            );
          }
        }
        if (resolvedComplaintId) {
          await db.query(
            `UPDATE complaints SET status = 'RESOLVED', resolved_at = NOW(), disputed_at = NULL WHERE complaint_id = $1`,
            [resolvedComplaintId]
          );
          await db.query(
            `DELETE FROM complaint_status_history WHERE complaint_id = $1 AND remarks LIKE 'Citizen dispute:%'`,
            [resolvedComplaintId]
          );
        }
      }
    });

    test('POST /api/complaints/:id/dispute rejects short reason (<10 chars) with 422', async () => {
      if (!resolvedComplaintId) return;

      const res = await fetch(`${baseUrl}/api/complaints/${resolvedComplaintId}/dispute`, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${citizenToken}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ dispute_reason: 'Short' }),
      });

      assert.strictEqual(res.status, 422);
      const data = await res.json();
      assert.strictEqual(data.success, false);
    });

    test('POST /api/complaints/:id/dispute forbids foreign citizen (IDOR protection) with 403', async () => {
      if (!resolvedComplaintId) return;

      const res = await fetch(`${baseUrl}/api/complaints/${resolvedComplaintId}/dispute`, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${otherCitizenToken}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ dispute_reason: 'Trying to dispute someone elses complaint' }),
      });

      assert.strictEqual(res.status, 403);
    });

    test('POST /api/complaints/:id/dispute reopens ticket to IN_PROGRESS and records dispute history', async () => {
      if (!resolvedComplaintId) return;

      const disputeText = 'The pothole was only partially filled with sand instead of asphalt and washed away.';
      const res = await fetch(`${baseUrl}/api/complaints/${resolvedComplaintId}/dispute`, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${citizenToken}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ dispute_reason: disputeText }),
      });

      assert.strictEqual(res.status, 200);
      const data = await res.json();
      assert.strictEqual(data.success, true);

      // Verify status transitioned to IN_PROGRESS
      const getRes = await fetch(`${baseUrl}/api/complaints/${resolvedComplaintId}`, {
        headers: { Authorization: `Bearer ${citizenToken}` },
      });
      const compData = await getRes.json();
      assert.strictEqual(compData.complaint.status, 'IN_PROGRESS');

      // Verify dispute recorded in status history
      const history = compData.complaint.history || [];
      const disputeEntry = history.find((h) => h.remarks && h.remarks.includes(disputeText));
      assert.ok(disputeEntry, 'Dispute history entry must exist in timeline');
    });

    test('POST /api/complaints/:id/dispute rejects second dispute attempt on same complaint', async () => {
      if (!resolvedComplaintId) return;

      // First set status back to RESOLVED to test second dispute prevention
      if (db.isPostgresAvailable()) {
        await db.query(
          `UPDATE complaints SET status = 'RESOLVED', resolved_at = NOW() WHERE complaint_id = $1`,
          [resolvedComplaintId]
        );
      }

      const res = await fetch(`${baseUrl}/api/complaints/${resolvedComplaintId}/dispute`, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${citizenToken}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ dispute_reason: 'Second dispute attempt should be rejected.' }),
      });

      assert.strictEqual(res.status, 400);
      const data = await res.json();
      assert.strictEqual(data.success, false);
      assert.ok(data.message.includes('already been disputed'));
    });
  });
});
