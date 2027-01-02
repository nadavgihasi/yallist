import { expect, test } from '@playwright/test';

import { newTrip, signIn } from './helpers';

test('a double click on "new expense" opens one form', async ({ page }) => {
  await signIn(page, 'דנה');
  await newTrip(page);
  await page.goto(`${page.url()}?tab=money`);
  await page.locator('#trip-add').dblclick();
  await expect(page.locator('#expense-what')).toHaveCount(1);
  // One close is enough: no second form waits under the first.
  await page.locator('#sheet-close').click();
  await expect(page.locator('#expense-what')).toHaveCount(0);
  await expect(page.locator('#trip-add')).toBeVisible();
});
