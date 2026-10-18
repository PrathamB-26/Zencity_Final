// End-to-end tests run the real API and the Vite dev server against PostgreSQL.
// The database must already be migrated and seeded (backend: npm run migrate && npm run seed);
// DB_* and JWT_SECRET come from the environment, as in CI.
const { defineConfig, devices } = require('@playwright/test');

// Dedicated ports so a locally running dev stack (5000/5173) is never reused by accident
const API_PORT = process.env.E2E_API_PORT || '5055';
const WEB_PORT = process.env.E2E_WEB_PORT || '5175';

module.exports = defineConfig({
  testDir: './tests',
  // The flows share one database and move complaints through their lifecycle, so run them in order
  fullyParallel: false,
  workers: 1,
  retries: process.env.CI ? 1 : 0,
  timeout: 60_000,
  expect: { timeout: 10_000 },
  reporter: process.env.CI ? [['list'], ['html', { open: 'never' }]] : 'list',
  use: {
    baseURL: `http://localhost:${WEB_PORT}`,
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure',
  },
  projects: [{ name: 'chromium', use: { ...devices['Desktop Chrome'] } }],
  webServer: [
    {
      command: 'node server.js',
      cwd: '../backend',
      url: `http://127.0.0.1:${API_PORT}/health`,
      reuseExistingServer: !process.env.CI,
      timeout: 60_000,
      env: {
        ...process.env,
        PORT: API_PORT,
        NODE_ENV: 'development',
        RATE_LIMIT_DISABLED: 'true',
        CLIENT_URL: `http://localhost:${WEB_PORT}`,
      },
    },
    {
      command: `npx vite --port ${WEB_PORT} --strictPort`,
      cwd: '../frontend',
      url: `http://localhost:${WEB_PORT}`,
      reuseExistingServer: !process.env.CI,
      timeout: 60_000,
      env: { ...process.env, API_PROXY_TARGET: `http://127.0.0.1:${API_PORT}` },
    },
  ],
});
