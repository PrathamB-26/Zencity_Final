// Shared helpers for the end-to-end specs.
const { expect } = require('@playwright/test');

const API = `http://127.0.0.1:${process.env.E2E_API_PORT || '5055'}/api`;

// Demo accounts loaded by database/seed.sql (see README "Demo Login Credentials")
const SEED = {
  admin: { email: 'admin@zencity.local', password: 'password123' },
  roadOfficer: { email: 'officer.road1@zencity.local', password: 'password123' },
};

async function apiCall(request, method, path, token, data) {
  const res = await request.fetch(`${API}${path}`, {
    method,
    headers: token ? { Authorization: `Bearer ${token}` } : {},
    data,
  });
  const body = await res.json().catch(() => ({}));
  return { status: res.status(), body };
}

async function apiLogin(request, { email, password }) {
  const { status, body } = await apiCall(request, 'POST', '/auth/login', null, { email, password });
  expect(status, `API login for ${email}`).toBe(200);
  return body;
}

async function uiLogin(page, { email, password }) {
  await page.goto('/login');
  await page.getByLabel(/email address/i).fill(email);
  await page.getByLabel(/^password/i).fill(password);
  await page.getByRole('button', { name: /^sign in$/i }).click();
  await expect(page).not.toHaveURL(/\/login/);
}

// A fresh citizen per test keeps flows independent of each other and of seeded data
function uniqueCitizen(label) {
  const stamp = `${Date.now()}${Math.floor(Math.random() * 1000)}`;
  return { name: `E2E ${label}`, email: `e2e.${label}.${stamp}@zencity.local`, password: 'E2ePassword#1' };
}

async function registerCitizen(request, citizen) {
  const { status, body } = await apiCall(request, 'POST', '/auth/register', null, citizen);
  expect(status).toBe(201);
  return body;
}

// The road officer and a category routed to their department
async function roadOfficerAndCategory(request) {
  const admin = await apiLogin(request, SEED.admin);
  const officer = (await apiLogin(request, SEED.roadOfficer)).user;
  const { body } = await apiCall(request, 'GET', '/categories', admin.token);
  const category = body.data.find((c) => c.is_active && c.default_department_id === officer.department_id);
  expect(category, 'an active category for the road department').toBeTruthy();
  return { adminToken: admin.token, officer, category };
}

module.exports = { API, SEED, apiCall, apiLogin, uiLogin, uniqueCitizen, registerCitizen, roadOfficerAndCategory };
