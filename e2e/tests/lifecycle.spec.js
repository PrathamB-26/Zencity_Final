// The core journey through the real UI: a citizen files a complaint, an admin assigns it,
// the officer works it to RESOLVED, the citizen rates it (which closes it), and anyone
// with the tracking code can follow the status without seeing private details.
const { test, expect } = require('@playwright/test');
const { SEED, uiLogin, uniqueCitizen, roadOfficerAndCategory } = require('./helpers');

test('complaint lifecycle: file, assign, work, resolve, rate, track', async ({ browser, request }) => {
  const { officer, category } = await roadOfficerAndCategory(request);
  const citizen = uniqueCitizen('lifecycle');
  const title = `Broken kerb near E2E stop ${Date.now()}`;

  // 1. Citizen registers through the UI and files a complaint
  const citizenContext = await browser.newContext();
  const citizenPage = await citizenContext.newPage();
  await citizenPage.goto('/register');
  await citizenPage.getByLabel(/full name/i).fill(citizen.name);
  await citizenPage.getByLabel(/email address/i).fill(citizen.email);
  await citizenPage.getByLabel(/^password/i).fill(citizen.password);
  await citizenPage.getByLabel(/confirm password/i).fill(citizen.password);
  await citizenPage.getByRole('button', { name: /create account/i }).click();
  await expect(citizenPage).toHaveURL(/\/citizen\/dashboard/);

  await citizenPage.goto('/citizen/report');
  await citizenPage.locator('#c-title').fill(title);
  await citizenPage.locator('#c-cat').selectOption(String(category.category_id));
  await citizenPage.locator('#c-desc').fill('The kerb stone is cracked and sticks out into the walkway.');
  await citizenPage.locator('#c-ward').selectOption({ index: 1 });
  await citizenPage.getByRole('button', { name: /send complaint/i }).click();

  const dialog = citizenPage.getByRole('dialog', { name: /complaint sent/i });
  await expect(dialog).toBeVisible();
  const trackingCode = (await dialog.locator('.font-mono').first().innerText()).trim();
  expect(trackingCode).toMatch(/^[0-9A-F]{12}$/);
  const complaintId = Number((await dialog.getByText(/complaint #\d+/i).innerText()).match(/#(\d+)/)[1]);

  // 2. Admin assigns it to the road officer
  const adminContext = await browser.newContext();
  const adminPage = await adminContext.newPage();
  await uiLogin(adminPage, SEED.admin);
  await adminPage.goto('/admin/complaints');
  await adminPage.getByPlaceholder(/search by number or title/i).fill(String(complaintId));
  const row = adminPage.getByRole('row', { name: new RegExp(`#${complaintId}\\b`) });
  await row.getByRole('button', { name: /assign/i }).click();
  await adminPage.locator('#assign-officer').selectOption(String(officer.user_id));
  await adminPage.getByRole('button', { name: /confirm assignment/i }).click();
  await expect(row.getByText('Assigned')).toBeVisible();

  // 3. Officer moves it to IN_PROGRESS, then RESOLVED
  const officerContext = await browser.newContext();
  const officerPage = await officerContext.newPage();
  await uiLogin(officerPage, SEED.roadOfficer);
  await officerPage.goto('/officer/dashboard');
  const officerRow = officerPage.getByRole('row', { name: new RegExp(`#${complaintId}\\b`) });
  for (const [target, remark] of [['IN_PROGRESS', 'Crew dispatched with replacement kerb.'], ['RESOLVED', 'Kerb replaced and levelled.']]) {
    await officerRow.getByRole('button', { name: /update status/i }).click();
    await officerPage.getByLabel(/target transition status/i).selectOption(target);
    await officerPage.getByLabel(/work remarks/i).fill(remark);
    await officerPage.getByRole('button', { name: /confirm status transition/i }).click();
    await expect(officerPage.getByRole('dialog')).toBeHidden();
  }
  await expect(officerRow.getByText('Resolved')).toBeVisible();

  // 4. Citizen rates the repair, which closes the complaint
  await citizenPage.goto(`/citizen/complaints/${complaintId}`);
  await expect(citizenPage.getByText(/the crew says this is fixed/i)).toBeVisible();
  await citizenPage.getByRole('button', { name: '4 out of 5' }).click();
  await citizenPage.getByLabel(/anything the department should know/i).fill('Quick and tidy work.');
  await citizenPage.getByRole('button', { name: /rate and close complaint/i }).click();
  await expect(citizenPage.locator('header').getByText('Closed')).toBeVisible();

  // 5. Anyone with the tracking code sees the status, but not the description
  const publicContext = await browser.newContext();
  const publicPage = await publicContext.newPage();
  await publicPage.goto('/track');
  await publicPage.getByLabel(/tracking code, complaint number or keywords/i).fill(trackingCode.toLowerCase());
  await publicPage.getByRole('button', { name: /check status/i }).click();
  await expect(publicPage).toHaveURL(new RegExp(`/track/${trackingCode}$`));
  await expect(publicPage.getByRole('heading', { name: title })).toBeVisible();
  await expect(publicPage.getByText('Closed').first()).toBeVisible();
  await expect(publicPage.getByText(/kerb stone is cracked/i)).toHaveCount(0);
  await expect(publicPage.getByText(/kerb replaced and levelled/i)).toHaveCount(0);

  await Promise.all([citizenContext.close(), adminContext.close(), officerContext.close(), publicContext.close()]);
});
