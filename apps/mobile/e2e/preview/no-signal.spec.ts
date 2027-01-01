import { expect, test, type Page } from '@playwright/test';

import { addItem, newTrip, signIn } from './helpers';

// With no signal as Android has it: requests fail and no `offline` event says why.

const API_URL = process.env.E2E_API_URL;
test.skip(!API_URL, 'E2E_API_URL (the preview stage output `api`) not set');

const item = (page: Page) => page.getByText('Charcoal', { exact: true }).filter({ visible: true });

test('changes made with no signal stay, and are saved once when it is back', async ({ page }) => {
  await signIn(page, 'Dana');
  await newTrip(page, 'Kinneret');
  await page.route(`${API_URL}/**`, (route) => route.abort());

  await addItem(page, 'Charcoal');
  await page.locator('#item-claim').click();
  await expect(page.locator('#item-release')).toBeVisible();
  await page.locator('#trip-tab-money').click();
  await page.locator('#trip-add').click();
  await page.locator('#expense-amount').fill('100');
  await page.locator('#expense-what').fill('Ice');
  await page.locator('#expense-save').click();
  await expect(page.getByText('אין חיבור. יישלח כשיחזור')).toBeVisible();
  await expect(page.locator('#expense-row')).toContainText('Ice');
  // Not to be changed until it's sent: refused, both it and the correction would come back.
  await page.locator('#expense-row').click();
  await expect(page.locator('#expense-on-its-way')).toBeVisible();
  await expect(page.locator('#expense-edit')).toHaveCount(0);
  await expect(page.locator('#expense-delete')).toHaveCount(0);
  await page.getByRole('button', { name: 'סגירה' }).click();
  await expect(page.locator('#expense-on-its-way')).toHaveCount(0);
  await page.locator('#trip-tab-bring').click();
  await expect(item(page)).toBeVisible();
  await expect(page.locator('#item-release')).toBeVisible();

  await page.unroute(`${API_URL}/**`);
  // The expense was last in line.
  await expect(page.getByText(/^נשמר ·/)).toBeVisible({ timeout: 45_000 });
  await page.reload();
  await expect(item(page)).toHaveCount(1);
  await expect(page.locator('#item-release')).toBeVisible();
  await page.locator('#trip-tab-money').click();
  await expect(page.locator('#expense-row')).toHaveCount(1);
  await expect(page.locator('#money-draft')).toHaveCount(0);
});

test('an expense whose answer got lost once is saved once', async ({ page }) => {
  await signIn(page, 'Dana');
  await newTrip(page, 'Kinneret');
  await page.goto(`${page.url()}?tab=money`);
  let lost = false;
  await page.route(/\/trips\/[\w-]+\/expenses$/, async (route) => {
    if (lost || route.request().method() !== 'POST') return route.fallback();
    lost = true;
    await route.fetch();
    return route.abort();
  });

  await page.locator('#trip-add').click();
  await page.locator('#expense-amount').fill('100');
  await page.locator('#expense-what').fill('Ice');
  await page.locator('#expense-save').click();
  await expect(page.getByText(/^נשמר ·/)).toBeVisible();
  await expect(page.locator('#expense-row')).toHaveCount(1);
  await expect(page.locator('#money-draft')).toHaveCount(0);
  await page.reload();
  await expect(page.locator('#expense-row')).toHaveCount(1);
  await expect(page.locator('#money-draft')).toHaveCount(0);
});
