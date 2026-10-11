/**
 * ============================================================================
 * ZenCity CI & Pre-Commit Production-Readiness Verification Suite
 * ============================================================================
 * Orchestrates full cross-stack verification:
 * 1. Configuration & Security Hygiene Checks
 * 2. Unified Multi-Service Test Suite (Backend, Frontend, Python Analytics)
 * 3. Live API Integration & Workflow Verification
 * 4. Automated Security & RBAC Audit
 * 5. Frontend Production Bundle Build & Optimization
 * ============================================================================
 */

const { spawnSync } = require('child_process');
const path = require('path');
const fs = require('fs');

const rootDir = path.resolve(__dirname, '..');
const isWindows = process.platform === 'win32';
const npmCmd = isWindows ? 'npm.cmd' : 'npm';

console.log('================================================================');
console.log('   ZenCity Continuous Integration & Pre-Commit Verification');
console.log('================================================================\n');

let stepCount = 0;
let passedCount = 0;
const results = [];

function runStep(name, cmd, args, cwd) {
  stepCount++;
  console.log(`[STAGE ${stepCount}] ${name}...`);
  const start = Date.now();
  const proc = spawnSync(cmd, args, {
    cwd,
    stdio: 'inherit',
    env: process.env,
    shell: isWindows,
  });
  const elapsed = ((Date.now() - start) / 1000).toFixed(2);
  const success = proc.status === 0;

  if (success) {
    passedCount++;
    results.push({ name, status: 'PASSED', elapsed: `${elapsed}s` });
    console.log(`>>> [PASSED] ${name} in ${elapsed}s\n`);
  } else {
    results.push({ name, status: 'FAILED', elapsed: `${elapsed}s`, exitCode: proc.status });
    console.error(`>>> [FAILED] ${name} (exit code ${proc.status}) in ${elapsed}s\n`);
  }
  return success;
}

// 1. Secrets & Ignore Hygiene Check
stepCount++;
console.log(`[STAGE ${stepCount}] Configuration & Secret Hygiene Audit...`);
try {
  const gitignore = fs.readFileSync(path.join(rootDir, '.gitignore'), 'utf8');
  const envExample = fs.readFileSync(path.join(rootDir, '.env.example'), 'utf8');

  let hygieneOk = true;
  if (!gitignore.includes('.env')) {
    console.error('FAIL: .gitignore must exclude .env files');
    hygieneOk = false;
  }
  if (!gitignore.includes('node_modules')) {
    console.error('FAIL: .gitignore must exclude node_modules');
    hygieneOk = false;
  }
  if (envExample.includes('very_secret_real_password') || envExample.includes('postgrespassword123!')) {
    console.error('FAIL: .env.example contains real credentials');
    hygieneOk = false;
  }

  if (hygieneOk) {
    passedCount++;
    results.push({ name: 'Configuration & Secret Hygiene Audit', status: 'PASSED', elapsed: '0.01s' });
    console.log(`>>> [PASSED] Configuration & Secret Hygiene Audit in 0.01s\n`);
  } else {
    results.push({ name: 'Configuration & Secret Hygiene Audit', status: 'FAILED', elapsed: '0.01s' });
  }
} catch (err) {
  results.push({ name: 'Configuration & Secret Hygiene Audit', status: 'FAILED', error: err.message });
}

// 2. Unified Multi-Service Test Suite (Backend 198, Frontend 23, Analytics 24)
runStep(
  'Unified Multi-Service Test Suite (run_all_tests.js)',
  'node',
  ['scripts/run_all_tests.js'],
  rootDir
);

// 3. Live API Integration & Workflow Verification (53 scenarios)
runStep(
  'Live API Integration & Workflow Verification',
  'node',
  ['tests/api_integration_runner.js'],
  path.join(rootDir, 'backend')
);

// 4. Automated Security & RBAC Audit (11 security tests)
runStep(
  'Automated Security & RBAC Audit',
  'node',
  ['tests/security_audit_runner.js'],
  path.join(rootDir, 'backend')
);

// 5. Frontend Production Bundle Build & Optimization
runStep(
  'Frontend Production Distribution Build (Vite)',
  npmCmd,
  ['run', 'build'],
  path.join(rootDir, 'frontend')
);

console.log('================================================================');
console.log('                  CI VERIFICATION SUMMARY');
console.log('================================================================');
results.forEach((r) => {
  const badge = r.status === 'PASSED' ? '[PASS]' : '[FAIL]';
  console.log(`${badge} ${r.name.padEnd(55)} (${r.elapsed || 'N/A'})`);
});
console.log('================================================================');
console.log(`Total Stages: ${stepCount} | Passed: ${passedCount} | Failed: ${stepCount - passedCount}`);

if (passedCount === stepCount) {
  console.log('\n[CI SUCCESS] All pipeline stages verified. Ready for commit/deployment.\n');
  process.exit(0);
} else {
  console.error('\n[CI FAILURE] One or more verification stages failed.\n');
  process.exit(1);
}
