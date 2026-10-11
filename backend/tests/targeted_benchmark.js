const axios = require('axios');
const http = require('http');
const jwt = require('jsonwebtoken');
const { Pool } = require('pg');

const BASE_URL = 'http://localhost:5000/api';
const JWT_SECRET = 'zencity_super_secure_production_jwt_secret_key_2026_enterprise_hardening';

const httpAgent = new http.Agent({ keepAlive: true, maxSockets: 50 });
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

async function runBenchmark(name, requestFn, totalRequests, concurrency) {
  const latencies = [];
  let successCount = 0;
  let errorCount = 0;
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
        if (res.status >= 200 && res.status < 300) successCount++;
        else errorCount++;
      } catch (err) {
        latencies.push(Date.now() - reqStart);
        errorCount++;
      }
    }
  }

  await Promise.all(Array.from({ length: concurrency }, () => worker()));
  const totalDurationSec = (Date.now() - startTime) / 1000;
  const rps = Number((totalRequests / totalDurationSec).toFixed(2));
  const stats = calculatePercentiles(latencies);

  return { name, totalRequests, concurrency, rps, stats, successCount, errorCount };
}

async function run() {
  console.log('--- Targeted Unthrottled Benchmark Suite ---');

  // 1. Transactional Write
  const createdIds = [];
  const writeRes = await runBenchmark(
    'Transactional Writes (POST /api/complaints)',
    async (idx) => {
      const res = await client.post(
        `${BASE_URL}/complaints`,
        {
          title: `Load Ticket #${idx}`,
          description: `Transactional write benchmark complaint #${idx}`,
          category_id: 1,
          ward_id: 1,
          priority: 'LOW',
        },
        { headers: authHeaders }
      );
      if (res.data?.complaint?.complaint_id) createdIds.push(res.data.complaint.complaint_id);
      return res;
    },
    50,
    5
  );

  // Clean up test tickets
  if (createdIds.length > 0) {
    const pg = new Pool({ host: 'localhost', port: 5432, database: 'zencity_db', user: 'postgres', password: 'postgres' });
    await pg.query('DELETE FROM complaints WHERE complaint_id = ANY($1::int[])', [createdIds]);
    await pg.end();
  }

  // 2. Binary Image Streaming
  const imgRes = await runBenchmark(
    'Static Chart Streaming (GET /charts/complaint_status.png)',
    () => client.get(`${BASE_URL}/analytics/charts/complaint_status.png`, { responseType: 'arraybuffer' }),
    100,
    10
  );

  // 3. Full Analytics JSON Payload
  const fullRes = await runBenchmark(
    'Full Analytics JSON (GET /api/analytics/full)',
    () => client.get(`${BASE_URL}/analytics/full`, { headers: authHeaders }),
    50,
    5
  );

  console.table([writeRes, imgRes, fullRes].map((r) => ({
    Scenario: r.name,
    Requests: r.totalRequests,
    Concurrency: r.concurrency,
    'Throughput (req/s)': r.rps,
    'p50 (ms)': r.stats.p50,
    'p95 (ms)': r.stats.p95,
    'p99 (ms)': r.stats.p99,
    'Avg (ms)': r.stats.avg,
    Success: `${r.successCount}/${r.totalRequests}`,
  })));
}

run().catch((e) => {
  console.error(e);
  process.exit(1);
});
