// Public tracking without an account: codes work, complaint numbers and guesses do not
// reveal anything, and pages stay usable at phone width.
const { test, expect } = require('@playwright/test');
const { apiCall, uniqueCitizen, registerCitizen, roadOfficerAndCategory } = require('./helpers');

test('a tracking code shows status only; a complaint number asks you to sign in', async ({ page, request }) => {
  const { category } = await roadOfficerAndCategory(request);
  const { token } = await registerCitizen(request, uniqueCitizen('tracking'));
  const created = await apiCall(request, 'POST', '/complaints', token, {
    title: `Blocked storm drain ${Date.now()}`,
    description: 'Private detail: water floods my front gate at number 12.',
    category_id: category.category_id,
    ward_id: 2,
    location_text: 'Outside house number 12',
  });
  const { complaint_id: id, tracking_code: code } = created.body.complaint;

  await page.goto(`/track/${code}`);
  await expect(page.getByRole('heading', { name: created.body.complaint.title })).toBeVisible();
  await expect(page.getByText('Submitted').first()).toBeVisible();
  await expect(page.getByText(/private detail/i)).toHaveCount(0);
  await expect(page.getByText(/house number 12/i)).toHaveCount(0);

  await page.goto(`/citizen/complaints/${id}`);
  await expect(page.getByRole('heading', { name: new RegExp(`sign in to open complaint #${id}`, 'i') })).toBeVisible();
  await expect(page.getByText(/private detail/i)).toHaveCount(0);

  await page.goto('/track/0123456789AB');
  await expect(page.getByRole('alert')).toContainText(/no complaint matches this tracking code/i);
});

test.describe('phone width', () => {
  test.use({ viewport: { width: 375, height: 812 } });

  for (const path of ['/', '/login', '/register', '/track']) {
    test(`${path} has no horizontal scrolling`, async ({ page }) => {
      await page.goto(path);
      await page.waitForLoadState('networkidle');
      const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
      expect(overflow).toBeLessThanOrEqual(0);
    });
  }
});
