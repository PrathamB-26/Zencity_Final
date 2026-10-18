// A citizen disputes a resolution: the complaint reopens to IN_PROGRESS, the
// "Reopen" option disappears (one dispute per complaint) and the officer is told.
const { test, expect } = require('@playwright/test');
const { SEED, apiCall, apiLogin, uiLogin, uniqueCitizen, registerCitizen, roadOfficerAndCategory } = require('./helpers');

test('citizen disputes a resolved complaint and it reopens', async ({ page, request }) => {
  const { adminToken, officer, category } = await roadOfficerAndCategory(request);
  const citizen = uniqueCitizen('dispute');
  const { token: citizenToken } = await registerCitizen(request, citizen);
  const officerToken = (await apiLogin(request, SEED.roadOfficer)).token;

  // Set up a RESOLVED complaint through the API (the UI path is covered by lifecycle.spec.js)
  const created = await apiCall(request, 'POST', '/complaints', citizenToken, {
    title: `Leaning lamp post ${Date.now()}`, description: 'The lamp post leans over the road.', category_id: category.category_id, ward_id: 1,
  });
  expect(created.status).toBe(201);
  const id = created.body.complaint.complaint_id;
  expect((await apiCall(request, 'PATCH', `/complaints/${id}/assign`, adminToken, { assigned_officer_id: officer.user_id })).status).toBe(200);
  for (const status of ['IN_PROGRESS', 'RESOLVED']) {
    expect((await apiCall(request, 'PATCH', `/complaints/${id}/status`, officerToken, { status, remarks: `Moved to ${status}` })).status).toBe(200);
  }

  await uiLogin(page, citizen);
  await page.goto(`/citizen/complaints/${id}`);
  await page.getByRole('button', { name: /reopen complaint/i }).click();
  const dialog = page.getByRole('dialog', { name: /reopen this complaint/i });
  await dialog.getByLabel(/what is still wrong/i).fill('The post was straightened but is already leaning again.');
  await dialog.getByRole('button', { name: /reopen complaint/i }).click();

  await expect(dialog).toBeHidden();
  // The status badge (the progress track repeats the stage name)
  await expect(page.locator('header').getByText('In progress').first()).toBeVisible();
  await expect(page.getByRole('img', { name: /stage 3 of 4: in progress/i })).toBeVisible();
  await expect(page.getByRole('button', { name: /reopen complaint/i })).toHaveCount(0);
  await expect(page.getByText(/citizen dispute: the post was straightened/i)).toBeVisible();

  const notifications = await apiCall(request, 'GET', '/notifications', officerToken);
  expect(notifications.body.data.some((n) => n.complaint_id === id && n.type === 'COMPLAINT_DISPUTED')).toBe(true);

  // A second dispute is refused by the API even if attempted directly
  await apiCall(request, 'PATCH', `/complaints/${id}/status`, officerToken, { status: 'RESOLVED', remarks: 'Fixed again' });
  const second = await apiCall(request, 'POST', `/complaints/${id}/dispute`, citizenToken, { dispute_reason: 'Trying to dispute a second time.' });
  expect(second.status).toBe(400);
});
