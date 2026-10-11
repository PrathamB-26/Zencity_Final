const { spawnSync } = require('child_process');
const path = require('path');

const rootDir = path.resolve(__dirname, '..');
const isWindows = process.platform === 'win32';
const npmCmd = isWindows ? 'npm.cmd' : 'npm';
const pythonVenvExe = isWindows
  ? path.join(rootDir, 'data_visualization', '.venv', 'Scripts', 'python.exe')
  : path.join(rootDir, 'data_visualization', '.venv', 'bin', 'python');

console.log('================================================================');
console.log('   ZenCity Unified Test Suite Orchestrator (Phase 6)');
console.log('================================================================\n');

let totalSuites = 0;
let passedSuites = 0;
const results = [];

function runStep(name, cmd, args, cwd) {
  totalSuites++;
  console.log(`[SUITE ${totalSuites}] Running ${name}...`);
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
    passedSuites++;
    results.push({ name, status: 'PASSED', elapsed: `${elapsed}s` });
    console.log(`>>> [PASSED] ${name} in ${elapsed}s\n`);
  } else {
    results.push({ name, status: 'FAILED', elapsed: `${elapsed}s`, exitCode: proc.status });
    console.error(`>>> [FAILED] ${name} (exit code ${proc.status}) in ${elapsed}s\n`);
  }
}

// 1. Backend Test Suites
runStep(
  'Backend Integration & Unit Suites (Node test runner)',
  npmCmd,
  ['test'],
  path.join(rootDir, 'backend')
);

// 2. Frontend Reliability Test Suite
runStep(
  'Frontend Accessibility & UX Suites (Node test runner)',
  npmCmd,
  ['test'],
  path.join(rootDir, 'frontend')
);

// 3. Data Visualization & Analytics Suite
const localVenvPython = isWindows ? '.\\.venv\\Scripts\\python.exe' : './.venv/bin/python';
const pythonCmd = require('fs').existsSync(path.join(rootDir, 'data_visualization', isWindows ? '.venv\\Scripts\\python.exe' : '.venv/bin/python'))
  ? localVenvPython
  : 'python';

runStep(
  'Data Visualization & Analytics Suite (pytest)',
  pythonCmd,
  ['-m', 'pytest', 'test_api_baseline.py'],
  path.join(rootDir, 'data_visualization')
);

console.log('================================================================');
console.log('                   UNIFIED TEST RUN SUMMARY');
console.log('================================================================');
results.forEach((r) => {
  const badge = r.status === 'PASSED' ? '[PASS]' : '[FAIL]';
  console.log(`${badge} ${r.name.padEnd(55)} (${r.elapsed})`);
});
console.log('================================================================');
console.log(`Total Test Suites: ${totalSuites} | Passed: ${passedSuites} | Failed: ${totalSuites - passedSuites}`);

if (passedSuites === totalSuites) {
  console.log('\n[ALL TESTS PASSED] The ZenCity platform is fully verified and regression-free.\n');
  process.exit(0);
} else {
  console.error('\n[TEST FAILURES DETECTED] Review error logs above.\n');
  process.exit(1);
}
