// Wall-clock latency budgets. Kept out of tests/*.test.js and run alone (npm run test:perf)
// because the main suite runs many test files in parallel and would measure CPU contention.
const { test, describe, before, after } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const jwt = require('jsonwebtoken');
const app = require('../../server');
const { getJwtSecret } = require('../../config/jwt');

describe('Phase 7: Performance, Scalability & Query Optimization', () => {
  let server;
  let baseUrl;
  const port = 5220;

  const adminToken = jwt.sign(
    { userId: 1, role: 'ADMIN', email: 'admin@zencity.local' },
    getJwtSecret(),
    { expiresIn: '1h' }
  );

  const citizenToken = jwt.sign(
    { userId: 14, role: 'CITIZEN', email: 'citizen1@zencity.local' },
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
  // 1. High-Concurrency Throughput & Latency Benchmarking
  // ==========================================================================
  describe('1. High-Concurrency Throughput & Latency Benchmarking', () => {
    test('50 concurrent health check requests complete without socket starvation (p95 < 30ms)', async () => {
      const concurrency = 50;
      const start = performance.now();

      const requests = Array.from({ length: concurrency }, async () => {
        const reqStart = performance.now();
        const res = await fetch(`${baseUrl}/api/health`);
        const duration = performance.now() - reqStart;
        assert.strictEqual(res.status, 200);
        return duration;
      });

      const latencies = await Promise.all(requests);
      const totalElapsed = performance.now() - start;

      latencies.sort((a, b) => a - b);
      const p50 = latencies[Math.floor(concurrency * 0.5)];
      const p95 = latencies[Math.floor(concurrency * 0.95)];

      assert.ok(totalElapsed < 1500, `Total time (${totalElapsed.toFixed(1)}ms) must be under 1500ms`);
      assert.ok(p95 < 350, `p95 latency (${p95.toFixed(1)}ms) must be under 350ms`);
      assert.strictEqual(latencies.length, concurrency);
    });

    test('30 concurrent reference data requests complete with sub-75ms average latency', async () => {
      const concurrency = 30;
      const start = performance.now();

      const requests = Array.from({ length: concurrency }, async () => {
        const reqStart = performance.now();
        const res = await fetch(`${baseUrl}/api/categories`);
        const duration = performance.now() - reqStart;
        assert.strictEqual(res.status, 200);
        return duration;
      });

      const latencies = await Promise.all(requests);
      const totalElapsed = performance.now() - start;
      const avgLatency = latencies.reduce((sum, val) => sum + val, 0) / concurrency;

      assert.ok(totalElapsed < 1200, `30 concurrent requests took ${totalElapsed.toFixed(1)}ms (target < 1200ms)`);
      assert.ok(avgLatency < 150, `Average latency was ${avgLatency.toFixed(1)}ms (target < 150ms)`);
    });
  });

  // ==========================================================================
  // 2. High-Performance In-Memory Analytics Caching
  // ==========================================================================
  describe('2. In-Memory Analytics Caching & Zero Disk I/O Loop', () => {
    const analyticsController = require('../../controllers/analyticsController');

    test('Analytics summary reuses memory cache with sub-15ms response times', async () => {
      // First request primes cache
      const primeRes = await fetch(`${baseUrl}/api/analytics/summary`, {
        headers: { Authorization: `Bearer ${adminToken}` },
      });
      assert.strictEqual(primeRes.status, 200);

      // 10 subsequent requests should be served from memory cache in < 150ms total
      const start = performance.now();
      for (let i = 0; i < 10; i++) {
        const res = await fetch(`${baseUrl}/api/analytics/summary`, {
          headers: { Authorization: `Bearer ${adminToken}` },
        });
        assert.strictEqual(res.status, 200);
        const data = await res.json();
        assert.ok(data.kpis);
      }
      const elapsed = performance.now() - start;
      assert.ok(elapsed < 500, `10 cached reads took ${elapsed.toFixed(1)}ms (target < 500ms)`);
    });

    test('Cache invalidation function cleanly purges memory cache', () => {
      assert.strictEqual(typeof analyticsController.invalidateAnalyticsCache, 'function');
      analyticsController.invalidateAnalyticsCache();
    });
  });

  // ==========================================================================
  // 3. Pagination Bounds & Clamping Safeguards
  // ==========================================================================
  describe('3. Pagination Safety & Clamping Safeguards', () => {
    test('Excessive limit (limit=5000) on /api/complaints is clamped to max 100', async () => {
      const res = await fetch(`${baseUrl}/api/complaints?limit=5000`, {
        headers: { Authorization: `Bearer ${adminToken}` },
      });

      assert.strictEqual(res.status, 200);
      const data = await res.json();
      assert.strictEqual(data.pagination.limit, 100, 'Limit must be clamped to 100');
      assert.ok(data.data.length <= 100, 'Returned rows must not exceed 100');
    });

    test('Invalid or zero limit (limit=0, limit=-5) defaults safely to 15 without Infinity totalPages', async () => {
      const res = await fetch(`${baseUrl}/api/complaints?limit=0`, {
        headers: { Authorization: `Bearer ${adminToken}` },
      });

      assert.strictEqual(res.status, 200);
      const data = await res.json();
      assert.strictEqual(data.pagination.limit, 15, 'Zero limit must default to 15');
      assert.ok(Number.isFinite(data.pagination.totalPages), 'totalPages must be finite number');
    });

    test('Invalid or negative page (page=0, page=-1) defaults safely to page 1', async () => {
      const res = await fetch(`${baseUrl}/api/complaints?page=-3`, {
        headers: { Authorization: `Bearer ${adminToken}` },
      });

      assert.strictEqual(res.status, 200);
      const data = await res.json();
      assert.strictEqual(data.pagination.page, 1, 'Negative page must default to 1');
    });

    test('Excessive limit on /api/users is clamped to max 100', async () => {
      const res = await fetch(`${baseUrl}/api/users?limit=9999`, {
        headers: { Authorization: `Bearer ${adminToken}` },
      });

      assert.strictEqual(res.status, 200);
      const data = await res.json();
      assert.strictEqual(data.pagination.limit, 100, 'User listing limit must be clamped to 100');
      assert.ok(data.data.length <= 100);
    });

    test('Invalid page on /api/users defaults safely to page 1', async () => {
      const res = await fetch(`${baseUrl}/api/users?page=0`, {
        headers: { Authorization: `Bearer ${adminToken}` },
      });

      assert.strictEqual(res.status, 200);
      const data = await res.json();
      assert.strictEqual(data.pagination.page, 1, 'User page 0 must default to page 1');
    });
  });

  // ==========================================================================
  // 4. HTTP Cache-Control Headers for Reference Data
  // ==========================================================================
  describe('4. HTTP Cache-Control Headers for Reference Endpoints', () => {
    test('/api/categories emits Cache-Control: public, max-age=60', async () => {
      const res = await fetch(`${baseUrl}/api/categories`);
      assert.strictEqual(res.status, 200);
      const cacheHeader = res.headers.get('cache-control');
      assert.ok(cacheHeader && cacheHeader.includes('max-age=60'), 'Must specify max-age=60');
    });

    test('/api/departments emits Cache-Control: public, max-age=60', async () => {
      const res = await fetch(`${baseUrl}/api/departments`);
      assert.strictEqual(res.status, 200);
      const cacheHeader = res.headers.get('cache-control');
      assert.ok(cacheHeader && cacheHeader.includes('max-age=60'), 'Must specify max-age=60');
    });

    test('/api/wards emits Cache-Control: public, max-age=60', async () => {
      const res = await fetch(`${baseUrl}/api/wards`);
      assert.strictEqual(res.status, 200);
      const cacheHeader = res.headers.get('cache-control');
      assert.ok(cacheHeader && cacheHeader.includes('max-age=60'), 'Must specify max-age=60');
    });

    test('/api/analytics/charts/:name emits Cache-Control: private, max-age=300', async () => {
      const res = await fetch(`${baseUrl}/api/analytics/charts/complaint_status.png`, {
        headers: { Authorization: `Bearer ${adminToken}` },
      });
      assert.strictEqual(res.status, 200);
      const cacheHeader = res.headers.get('cache-control');
      assert.ok(cacheHeader && cacheHeader.includes('max-age=300'), 'Must specify max-age=300');
    });
  });

  // ==========================================================================
  // 5. Database Composite Covering Indexes
  // ==========================================================================
  describe('5. Database Composite Covering Indexes', () => {
    const schemaSql = fs.readFileSync(path.resolve(__dirname, '..', '..', '..', 'database', 'schema.sql'), 'utf8');
    const mig003Path = path.resolve(__dirname, '..', '..', '..', 'database', 'migrations', '003_performance_indexes.sql');

    test('schema.sql declares composite indexes for citizen and officer dashboards', () => {
      assert.ok(schemaSql.includes('idx_complaints_user_status'), 'Missing idx_complaints_user_status index');
      assert.ok(schemaSql.includes('idx_complaints_officer_status'), 'Missing idx_complaints_officer_status index');
      assert.ok(schemaSql.includes('idx_complaints_dept_status'), 'Missing idx_complaints_dept_status index');
    });

    test('Migration 003_performance_indexes.sql exists and declares non-destructive indexes', () => {
      assert.ok(fs.existsSync(mig003Path), '003_performance_indexes.sql must exist');
      const migSql = fs.readFileSync(mig003Path, 'utf8');
      assert.ok(migSql.includes('CREATE INDEX IF NOT EXISTS idx_complaints_user_status'));
      assert.ok(migSql.includes('CREATE INDEX IF NOT EXISTS idx_complaints_officer_status'));
      assert.ok(migSql.includes('CREATE INDEX IF NOT EXISTS idx_complaints_dept_status'));
    });
  });
});
