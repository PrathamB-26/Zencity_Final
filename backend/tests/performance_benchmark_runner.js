const axios = require('axios');
const http = require('http');
const jwt = require('jsonwebtoken');
const { Pool } = require('pg');
const path = require('path');
require('dotenv').config({ path: path.join(__dirname, '..', '..', '.env') });

const BASE_URL = process.env.API_URL || 'http://localhost:5000/api';
const JWT_SECRET = 'zencity_super_secure_production_jwt_secret_key_2026_enterprise_hardening';

// Keep-alive agent for high concurrency HTTP benchmarking
const httpAgent = new http.Agent({ keepAlive: true, maxSockets: 100 });
const client = axios.create({ httpAgent, timeout: 5000 });

const token = jwt.sign(
  { userId: 1, role: 'ADMIN', email: 'admin@zencity.local' },
  JWT_SECRET,
  { expiresIn: '2h' }
);
const authHeaders = { Authorization: `Bearer ${token}` };

function calculatePercentiles(latencies) {
  if (latencies.length === 0) return { p50: 0, p90: 0, p95: 0, p99: 0, min: 0, max: 0, avg: 0 };
  const sorted = [...latencies].sort((a, b) => a - b);
  const getP = (p) => sorted[Math.min(sorted.length - 1, Math.floor((p / 100) * sorted.length))];
  const sum = sorted.reduce((acc, v) => acc + v, 0);
  return {
    min: sorted[0],
    p50: getP(50),
    p90: getP(90),
    p95: getP(95),
    p99: getP(99),
    max: sorted[sorted.length - 1],
    avg: Number((sum / sorted.length).toFixed(2)),
  };
}

async function runConcurrentBenchmark(name, requestFn, totalRequests, concurrency) {
  console.log(`\n--- Benchmarking: ${name} ---`);
  console.log(`Requests: ${totalRequests} | Concurrency: ${concurrency}`);

  const latencies = [];
  let successCount = 0;
  let errorCount = 0;
  let rateLimitedCount = 0;
  const startTime = Date.now();

  let currentIndex = 0;

  async function worker() {
    while (currentIndex < totalRequests) {
      const idx = currentIndex++;
      const reqStart = Date.now();
      try {
        const res = await requestFn(idx);
        const dur = Date.now() - reqStart;
        latencies.push(dur);
        if (res.status >= 200 && res.status < 300) {
          successCount++;
        } else if (res.status === 429) {
          rateLimitedCount++;
        } else {
          errorCount++;
        }
      } catch (err) {
        const dur = Date.now() - reqStart;
        latencies.push(dur);
        if (err.response?.status === 429) {
          rateLimitedCount++;
        } else {
          errorCount++;
        }
      }
    }
  }

  const workers = Array.from({ length: concurrency }, () => worker());
  await Promise.all(workers);

  const totalDurationMs = Date.now() - startTime;
  const totalDurationSec = totalDurationMs / 1000;
  const rps = Number((totalRequests / totalDurationSec).toFixed(2));
  const stats = calculatePercentiles(latencies);

  console.log(`Completed in: ${totalDurationSec.toFixed(2)}s | Throughput: ${rps} req/sec`);
  console.log(`Results: ${successCount} OK, ${rateLimitedCount} Rate-Limited (429), ${errorCount} Errors`);
  console.log(`Latencies (ms): min=${stats.min}, p50=${stats.p50}, p90=${stats.p90}, p95=${stats.p95}, p99=${stats.p99}, max=${stats.max}, avg=${stats.avg}`);

  return { name, totalRequests, concurrency, totalDurationSec, rps, successCount, rateLimitedCount, errorCount, stats };
}

async function main() {
  console.log('================================================================');
  console.log('ZENCITY: PRODUCTION PERFORMANCE, LOAD & STRESS TEST SUITE');
  console.log('================================================================');

  const report = [];

  // TEST 1: Unauthenticated Health Check (Pure Event Loop Baseline)
  const benchHealth = await runConcurrentBenchmark(
    'Health Check Baseline (GET /health)',
    () => client.get('http://localhost:5000/health'),
    500,
    25
  );
  report.push(benchHealth);

  // TEST 2: High-Frequency Read Query (GET /api/complaints?limit=15)
  const benchComplaintsRead = await runConcurrentBenchmark(
    'Database Read Query (GET /api/complaints?limit=15)',
    () => client.get(`${BASE_URL}/complaints?limit=15`, { headers: authHeaders }),
    300,
    15
  );
  report.push(benchComplaintsRead);

  // TEST 3: Analytical DB Views Query (GET /api/analytics/db-views)
  const benchDbViews = await runConcurrentBenchmark(
    'Complex Relational Views (GET /api/analytics/db-views)',
    () => client.get(`${BASE_URL}/analytics/db-views`, { headers: authHeaders }),
    150,
    10
  );
  report.push(benchDbViews);

  // TEST 4: Static Chart Asset Streaming (GET /api/analytics/charts/complaint_status.png)
  const benchChartStream = await runConcurrentBenchmark(
    'Binary Image Streaming (GET /api/analytics/charts/complaint_status.png)',
    () => client.get(`${BASE_URL}/analytics/charts/complaint_status.png`, { responseType: 'arraybuffer' }),
    200,
    15
  );
  report.push(benchChartStream);

  // TEST 5: Transactional Write Throughput (POST /api/complaints)
  const createdIds = [];
  const benchWrite = await runConcurrentBenchmark(
    'Transactional Write (POST /api/complaints)',
    async (idx) => {
      const res = await client.post(
        `${BASE_URL}/complaints`,
        {
          title: `Load Test Complaint #${idx}`,
          description: `Generated during performance benchmark iteration #${idx}`,
          category_id: 1,
          ward_id: 1,
          priority: 'LOW',
        },
        { headers: authHeaders }
      );
      if (res.data?.complaint?.complaint_id) {
        createdIds.push(res.data.complaint.complaint_id);
      }
      return res;
    },
    100,
    10
  );
  report.push(benchWrite);

  // Clean up created load test complaints
  console.log(`\n[CLEANUP] Removing ${createdIds.length} benchmark test complaints from database...`);
  if (createdIds.length > 0) {
    const pgPool = new Pool({
      host: 'localhost',
      port: 5432,
      database: 'zencity_db',
      user: 'postgres',
      password: 'postgres',
    });
    try {
      await pgPool.query('DELETE FROM complaints WHERE complaint_id = ANY($1::int[])', [createdIds]);
      console.log('✅ Benchmark test records cleaned up.');
    } catch (e) {
      console.error('Warning: Cleanup query failed:', e.message);
    } finally {
      await pgPool.end();
    }
  }

  // TEST 6: Stress & Recovery Verification (Post-Load Health & Event Loop Check)
  console.log('\n--- Stress Recovery & Liveness Verification ---');
  const postLoadRes = await client.get('http://localhost:5000/health');
  console.log(`Post-stress health status: ${postLoadRes.data.status} | Uptime: ${postLoadRes.data.uptime}s`);
  console.log(`Heap Used: ${postLoadRes.data.process.memory_mb.heap_used} MB / ${postLoadRes.data.process.memory_mb.heap_total} MB`);

  console.log('\n================================================================');
  console.log('BENCHMARK SUMMARY TABLE:');
  console.log('================================================================');
  console.table(
    report.map((r) => ({
      Scenario: r.name,
      Reqs: r.totalRequests,
      Concurrency: r.concurrency,
      'RPS (req/s)': r.rps,
      'p50 (ms)': r.stats.p50,
      'p95 (ms)': r.stats.p95,
      'p99 (ms)': r.stats.p99,
      'Avg (ms)': r.stats.avg,
      'Success %': ((r.successCount / r.totalRequests) * 100).toFixed(1) + '%',
    }))
  );
}

main().catch((err) => {
  console.error('Fatal load test crash:', err);
  process.exit(1);
});
