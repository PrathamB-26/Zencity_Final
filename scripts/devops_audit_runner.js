const fs = require('fs');
const path = require('path');
const { execSync } = require('child_process');

const ROOT_DIR = path.resolve(__dirname, '..');

console.log('=== ZENCITY PHASE 11: DEVOPS & INFRASTRUCTURE AUDIT ===\n');

// 1. Check file existence
const filesToCheck = [
  'docker-compose.yml',
  'docker-compose.prod.yml',
  'docker-compose.dev.yml',
  'backend/Dockerfile',
  'frontend/Dockerfile',
  'data_visualization/Dockerfile',
  'frontend/nginx.conf',
  '.github/workflows',
  '.env.example',
  'backend/.env.example',
  'data_visualization/.env.example',
  'frontend/.env.example'
];

filesToCheck.forEach(f => {
  const p = path.join(ROOT_DIR, f);
  if (fs.existsSync(p)) {
    const isDir = fs.statSync(p).isDirectory();
    console.log(`[FOUND] ${f} ${isDir ? '(directory)' : ''}`);
    if (isDir) {
      const sub = fs.readdirSync(p);
      console.log(`        Contents: ${sub.join(', ')}`);
    }
  } else {
    console.log(`[NOT FOUND] ${f}`);
  }
});

// 2. Audit Dockerfiles for non-root users, multi-stage builds, pin versions
const dockerfiles = ['backend/Dockerfile', 'frontend/Dockerfile', 'data_visualization/Dockerfile'];
console.log('\n--- DOCKERFILE AUDITS ---');
dockerfiles.forEach(df => {
  const p = path.join(ROOT_DIR, df);
  if (fs.existsSync(p)) {
    const content = fs.readFileSync(p, 'utf8');
    const hasMultiStage = (content.match(/FROM /g) || []).length > 1;
    const hasUser = /USER\s+[a-zA-Z0-9_-]+/i.test(content);
    const usesAlpineOrSlim = /alpine|slim/i.test(content);
    const usesLatest = /:latest/i.test(content);
    console.log(`\nAudit of ${df}:`);
    console.log(` - Multi-stage build: ${hasMultiStage}`);
    console.log(` - Non-root USER specified: ${hasUser}`);
    console.log(` - Lightweight base (alpine/slim): ${usesAlpineOrSlim}`);
    console.log(` - Tagged with :latest (anti-pattern): ${usesLatest}`);
  }
});

// 3. Audit docker-compose.yml
console.log('\n--- DOCKER-COMPOSE AUDIT ---');
const composePath = path.join(ROOT_DIR, 'docker-compose.yml');
if (fs.existsSync(composePath)) {
  const comp = fs.readFileSync(composePath, 'utf8');
  console.log(`- Contains restart policies: ${comp.includes('restart:')}`);
  console.log(`- Contains healthchecks: ${comp.includes('healthcheck:')}`);
  console.log(`- Contains resource limits (cpus/memory): ${comp.includes('limits:') || comp.includes('mem_limit')}`);
  console.log(`- Exposes Postgres port to host: ${comp.includes('5432:5432')}`);
  console.log(`- Exposes Analytics port to host: ${comp.includes('8000:8000')}`);
  console.log(`- Weak JWT_SECRET fallback present: ${comp.includes('replace_with_a_secure_random_jwt_secret_min_32_chars')}`);
  console.log(`- Weak INTERNAL_SERVICE_KEY fallback present: ${comp.includes('replace_with_secure_internal_service_key')}`);
  console.log(`- Custom bridge network defined: ${comp.includes('networks:')}`);
}

// 4. Check docker inspect on live containers
console.log('\n--- LIVE CONTAINER METRICS ---');
try {
  const out = execSync('docker ps --format "table {{.Names}}\t{{.Status}}\t{{.Ports}}"', { encoding: 'utf8' });
  console.log(out);
} catch (e) {
  console.log('Error querying docker ps:', e.message);
}
