import { expect, test } from '@playwright/test';

import { addItem, newTrip, signIn } from './helpers';

test('a wide window has the trip in a panel, and keeps the place as it narrows', async ({
  page,
}) => {
  await signIn(page, 'Dana');
  await newTrip(page, 'Kinneret');
  await addItem(page, 'Tent');
  await page.setViewportSize({ width: 1100, height: 800 });
  // Everything at the top of a phone's trip is here too, once.
  for (const id of ['trip-title', 'trip-back', 'trip-invite', 'trip-countdown', 'trip-tab-list'])
    await expect(page.locator(`#${id}`)).toHaveCount(1);
  await expect(page.locator('#trip-tab-list')).toHaveAttribute('aria-selected', 'true');
  await page.locator('#trip-tab-money').click();
  await expect(page.locator('#money-part-settle')).toBeVisible();
  await page.setViewportSize({ width: 390, height: 844 });
  await expect(page.locator('#trip-tab-money')).toHaveAttribute('aria-selected', 'true');
  await expect(page.locator('#trip-title')).toHaveText('Kinneret');
});

test('the strip takes the taps of what scrolled under it', async ({ page }) => {
  await signIn(page, 'Dana');
  await newTrip(page);
  for (const name of ['Tent', 'Stove', 'Lamp', 'Chairs', 'Mats', 'Ice', 'Cups', 'Plates', 'Salt'])
    await addItem(page, name);
  await page.mouse.move(195, 500);
  await page.mouse.wheel(0, 300);
  await page.waitForTimeout(300);
  for (const y of [20, 60, 85]) await page.mouse.click(200, y);
  await expect(page).not.toHaveURL(/items/);
});
