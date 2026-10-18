// Session handling: an expired or revoked token sends the user back to sign-in
// with their stored session cleared, instead of leaving pages failing silently.
const { test, expect } = require('@playwright/test');
const jwt = require('jsonwebtoken');
const { apiCall, uniqueCitizen, registerCitizen } = require('./helpers');

const storedSession = (page) => page.evaluate(() => ({
  token: localStorage.getItem('zencity_token'),
  user: localStorage.getItem('zencity_user'),
}));

test('an expired token redirects to sign-in and clears the stored session', async ({ page, request }) => {
  const citizen = uniqueCitizen('expired');
  const { user } = await registerCitizen(request, citizen);
  test.skip(!process.env.JWT_SECRET, 'needs the API JWT_SECRET to mint an expired token');
  const expired = jwt.sign(
    { userId: user.user_id, role: 'CITIZEN', exp: Math.floor(Date.now() / 1000) - 60 },
    process.env.JWT_SECRET
  );

  await page.goto('/login');
  await page.evaluate(([token, u]) => {
    localStorage.setItem('zencity_token', token);
    localStorage.setItem('zencity_user', JSON.stringify(u));
  }, [expired, user]);

  await page.goto('/citizen/complaints');
  await expect(page).toHaveURL(/\/login/);
  expect(await storedSession(page)).toEqual({ token: null, user: null });
});

test('a session revoked elsewhere ends on the next request', async ({ page, request }) => {
  const citizen = uniqueCitizen('revoked');
  await registerCitizen(request, citizen);

  await page.goto('/login');
  await page.getByLabel(/email address/i).fill(citizen.email);
  await page.getByLabel(/^password/i).fill(citizen.password);
  await page.getByRole('button', { name: /^sign in$/i }).click();
  await expect(page).toHaveURL(/\/citizen\/dashboard/);

  // Sign the same token out through the API, as another tab or device would
  const { token } = await storedSession(page);
  expect((await apiCall(request, 'POST', '/auth/logout', token)).status).toBe(200);

  await page.getByRole('link', { name: /my complaints/i }).first().click();
  await expect(page).toHaveURL(/\/login/);
  expect((await storedSession(page)).token).toBeNull();
});
