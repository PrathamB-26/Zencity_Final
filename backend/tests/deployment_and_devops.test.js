const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const { app } = require('../server');
const analyticsController = require('../controllers/analyticsController');
const { getJwtSecret, INSECURE_DEFAULT_SECRET } = require('../config/jwt');

test('Phase 8: Production Deployment, DevOps & Observability', async (t) => {
  let server;
  let baseUrl;

  await new Promise((resolve) => {
    server = app.listen(0, () => {
      const port = server.address().port;
      baseUrl = `http://127.0.0.1:${port}`;
      resolve();
    });
  });

  t.after(() => {
    if (server) server.close();
  });

  // =========================================================================
  // 1. Health Diagnostics & Observability
  // =========================================================================
  await t.test('1. Health Check Endpoint Observability & Metrics', async (t) => {
    await t.test('Root /health returns comprehensive system diagnostics', async () => {
      const res = await fetch(`${baseUrl}/health`);
      assert.equal(res.status, 200);
      const data = await res.json();

      assert.equal(data.status, 'healthy');
      assert.equal(data.service, 'ZenCity Municipal Backend API');
      assert.equal(data.version, '1.0.0');
      assert.ok(typeof data.uptime === 'number' && data.uptime >= 0);
      assert.ok(typeof data.timestamp === 'string');
      assert.ok(data.node_version.startsWith('v'));
      assert.ok(typeof data.process.pid === 'number');
      assert.ok(typeof data.process.memory_mb.rss === 'number');
      assert.ok(typeof data.process.memory_mb.heap_used === 'number');
      assert.ok(typeof data.process.memory_mb.heap_total === 'number');
      assert.ok(data.database === 'postgresql_connected' || data.database === 'memory_fallback');
      assert.ok(data.database_engine === 'PostgreSQL' || data.database_engine === 'In-Memory Relational Engine');
      assert.ok(data.downstream);
      assert.ok(data.downstream.circuit_breaker === 'OPEN' || data.downstream.circuit_breaker === 'CLOSED');
    });

    await t.test('/api/health exposes identical schema for API clients', async () => {
      const res = await fetch(`${baseUrl}/api/health`);
      assert.equal(res.status, 200);
      const data = await res.json();
      assert.equal(data.status, 'healthy');
      assert.equal(data.version, '1.0.0');
      assert.ok(data.downstream);
    });
  });

  // =========================================================================
  // 2. Request Tracing & Correlation ID Propagation
  // =========================================================================
  await t.test('2. Request Tracing & Correlation ID (X-Request-Id)', async (t) => {
    await t.test('Generates new UUID X-Request-Id when none is provided', async () => {
      const res = await fetch(`${baseUrl}/health`);
      const reqId = res.headers.get('x-request-id');
      assert.ok(reqId, 'X-Request-Id must be set in response headers');
      assert.ok(reqId.length >= 32, 'X-Request-Id must be a valid correlation ID');
    });

    await t.test('Propagates incoming X-Request-Id header when supplied by client or gateway', async () => {
      const customId = 'trace-client-probe-778899-xyz';
      const res = await fetch(`${baseUrl}/health`, {
        headers: { 'X-Request-Id': customId },
      });
      assert.equal(res.headers.get('x-request-id'), customId);
    });
  });

  // =========================================================================
  // 3. Downstream Service Observability & Circuit Breaker Inspection
  // =========================================================================
  await t.test('3. Downstream Analytics Bridge & Circuit Breaker Observability', () => {
    const status = analyticsController.getDownstreamStatus();
    assert.ok(typeof status === 'object' && status !== null);
    assert.ok(typeof status.analytics_service_url === 'string');
    assert.ok(status.circuit_breaker === 'OPEN' || status.circuit_breaker === 'CLOSED');
    assert.ok(typeof status.cache_loaded === 'boolean');
  });

  // =========================================================================
  // 4. Container & Docker Configuration Hardening
  // =========================================================================
  await t.test('4. Docker & Container Security Artifacts', async (t) => {
    const rootDir = path.join(__dirname, '..', '..');

    await t.test('Root .dockerignore exists and excludes secrets, dependencies, and venvs', () => {
      const dockerignorePath = path.join(rootDir, '.dockerignore');
      assert.ok(fs.existsSync(dockerignorePath), 'Root .dockerignore must exist');
      const content = fs.readFileSync(dockerignorePath, 'utf8');
      assert.ok(content.includes('.env'));
      assert.ok(content.includes('node_modules'));
      assert.ok(content.includes('.venv') || content.includes('venv'));
    });

    await t.test('Backend .dockerignore excludes local node_modules, tests, and env files', () => {
      const beIgnore = path.join(rootDir, 'backend', '.dockerignore');
      assert.ok(fs.existsSync(beIgnore), 'backend/.dockerignore must exist');
      const content = fs.readFileSync(beIgnore, 'utf8');
      assert.ok(content.includes('node_modules'));
      assert.ok(content.includes('.env'));
      assert.ok(content.includes('tests'));
    });

    await t.test('Frontend .dockerignore excludes local node_modules and build dist', () => {
      const feIgnore = path.join(rootDir, 'frontend', '.dockerignore');
      assert.ok(fs.existsSync(feIgnore), 'frontend/.dockerignore must exist');
      const content = fs.readFileSync(feIgnore, 'utf8');
      assert.ok(content.includes('node_modules'));
      assert.ok(content.includes('dist'));
    });

    await t.test('Data visualization .dockerignore excludes virtual environment and pycache', () => {
      const pyIgnore = path.join(rootDir, 'data_visualization', '.dockerignore');
      assert.ok(fs.existsSync(pyIgnore), 'data_visualization/.dockerignore must exist');
      const content = fs.readFileSync(pyIgnore, 'utf8');
      assert.ok(content.includes('.venv') || content.includes('venv'));
      assert.ok(content.includes('__pycache__'));
    });

    await t.test('Backend Dockerfile enforces non-root USER node and HEALTHCHECK probe', () => {
      const dockerfilePath = path.join(rootDir, 'backend', 'Dockerfile');
      assert.ok(fs.existsSync(dockerfilePath));
      const content = fs.readFileSync(dockerfilePath, 'utf8');
      assert.ok(content.includes('USER node'), 'Backend Dockerfile must run as non-root node user');
      assert.ok(content.includes('HEALTHCHECK'), 'Backend Dockerfile must declare HEALTHCHECK');
      assert.ok(content.includes('AS runner') || content.includes('AS builder'), 'Backend Dockerfile must use multi-stage build');
    });

    await t.test('Frontend Dockerfile enforces multi-stage build and HEALTHCHECK probe', () => {
      const dockerfilePath = path.join(rootDir, 'frontend', 'Dockerfile');
      assert.ok(fs.existsSync(dockerfilePath));
      const content = fs.readFileSync(dockerfilePath, 'utf8');
      assert.ok(content.includes('AS builder'));
      assert.ok(content.includes('HEALTHCHECK'));
    });

    await t.test('Data visualization Dockerfile enforces non-root USER appuser and native HEALTHCHECK', () => {
      const dockerfilePath = path.join(rootDir, 'data_visualization', 'Dockerfile');
      assert.ok(fs.existsSync(dockerfilePath));
      const content = fs.readFileSync(dockerfilePath, 'utf8');
      assert.ok(content.includes('USER appuser'), 'Python Dockerfile must run as non-root user');
      assert.ok(content.includes('HEALTHCHECK'), 'Python Dockerfile must declare HEALTHCHECK');
    });

    await t.test('docker-compose.yml defines all 4 core services with health checks and restart policies', () => {
      const composePath = path.join(rootDir, 'docker-compose.yml');
      assert.ok(fs.existsSync(composePath));
      const content = fs.readFileSync(composePath, 'utf8');
      assert.ok(content.includes('postgres:'));
      assert.ok(content.includes('backend:'));
      assert.ok(content.includes('analytics:'));
      assert.ok(content.includes('frontend:'));
      assert.ok(content.includes('restart: unless-stopped'));
      assert.ok(content.includes('zencity-network'));
      assert.ok(content.includes('service_healthy'));
    });

    await t.test('docker-compose.yml enforces internal network isolation (no exposed PostgreSQL or Analytics ports)', () => {
      const composePath = path.join(rootDir, 'docker-compose.yml');
      const content = fs.readFileSync(composePath, 'utf8');
      assert.ok(!content.includes('5432:5432'), 'Postgres must not expose host port 5432 in production compose');
      assert.ok(!content.includes('8000:8000'), 'Analytics must not expose host port 8000 in production compose');
    });

    await t.test('docker-compose.yml enforces mandatory secrets without weak fallback defaults', () => {
      const composePath = path.join(rootDir, 'docker-compose.yml');
      const content = fs.readFileSync(composePath, 'utf8');
      assert.ok(!content.includes('replace_with_a_secure_random_jwt_secret_min_32_chars'), 'Must not contain weak JWT fallback');
      assert.ok(!content.includes('replace_with_secure_internal_service_key'), 'Must not contain weak internal key fallback');
      assert.ok(content.includes('JWT_SECRET: ${JWT_SECRET:?'));
      assert.ok(content.includes('INTERNAL_SERVICE_KEY: ${INTERNAL_SERVICE_KEY:?'));
      assert.ok(content.includes('POSTGRES_PASSWORD: ${POSTGRES_PASSWORD:?'));
    });

    await t.test('docker-compose.dev.yml provides opt-in localhost port binding for development', () => {
      const devComposePath = path.join(rootDir, 'docker-compose.dev.yml');
      assert.ok(fs.existsSync(devComposePath), 'docker-compose.dev.yml must exist');
      const devContent = fs.readFileSync(devComposePath, 'utf8');
      assert.ok(devContent.includes('127.0.0.1:5432:5432'));
      assert.ok(devContent.includes('127.0.0.1:8000:8000'));
    });

    await t.test('docker-compose.prod.yml exists for hardened production deployments', () => {
      const prodComposePath = path.join(rootDir, 'docker-compose.prod.yml');
      assert.ok(fs.existsSync(prodComposePath), 'docker-compose.prod.yml must exist');
    });
  });


  // =========================================================================
  // 5. Nginx Reverse Proxy Hardening & Security Headers
  // =========================================================================
  await t.test('5. Nginx Production Web Server Configuration', () => {
    const nginxPath = path.join(__dirname, '..', '..', 'frontend', 'nginx.conf');
    assert.ok(fs.existsSync(nginxPath));
    const content = fs.readFileSync(nginxPath, 'utf8');
    assert.ok(content.includes('add_header X-Frame-Options "SAMEORIGIN"'));
    assert.ok(content.includes('add_header X-Content-Type-Options "nosniff"'));
    assert.ok(content.includes('gzip on;'));
    assert.ok(content.includes('location /nginx-health'));
    assert.ok(content.includes('location /assets/'));
    assert.ok(content.includes('proxy_pass http://backend:5000/api/'));
    assert.ok(content.includes('proxy_set_header X-Request-Id $request_id'));
  });

  // =========================================================================
  // 6. Environment Templates & Secrets Synchronization
  // =========================================================================
  await t.test('6. Environment Configuration Templates Coverage', () => {
    const rootDir = path.join(__dirname, '..', '..');
    const rootEnv = fs.readFileSync(path.join(rootDir, '.env.example'), 'utf8');
    const beEnv = fs.readFileSync(path.join(rootDir, 'backend', '.env.example'), 'utf8');
    const feEnv = fs.readFileSync(path.join(rootDir, 'frontend', '.env.example'), 'utf8');
    const pyEnv = fs.readFileSync(path.join(rootDir, 'data_visualization', '.env.example'), 'utf8');

    assert.ok(rootEnv.includes('JWT_SECRET'));
    assert.ok(rootEnv.includes('INTERNAL_SERVICE_KEY'));
    assert.ok(rootEnv.includes('POSTGRES_USER'));
    assert.ok(beEnv.includes('JWT_SECRET'));
    assert.ok(beEnv.includes('INTERNAL_SERVICE_KEY'));
    assert.ok(feEnv.includes('VITE_API_URL'));
    assert.ok(pyEnv.includes('INTERNAL_SERVICE_KEY'));
  });
});
