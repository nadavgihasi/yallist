import { expect, test } from '@playwright/test';

import { addItem, newTrip, openList, signIn } from './helpers';

test('the tabs count what is missing, and say nothing once it is taken', async ({ page }) => {
  await signIn(page, 'Dana');
  await newTrip(page);
  const bring = page.locator('#trip-tab-bring');
  const buy = page.locator('#trip-tab-buy');
  const bar = page.locator('#trip-tab-list');
  await expect(bar).toHaveText('הרשימה');
  await openList(page);
  await expect(bring).toHaveText('להביא');

  await addItem(page, 'Tent');
  await expect(bring).toHaveText('להביא · 1');
  await expect(bring).toHaveAccessibleName('להביא, חסר 1');
  await expect(bar).toHaveAccessibleName('הרשימה, חסר 1');
  // What each brings for themselves isn't missing for the group.
  await page.locator('#trip-add').click();
  await page.locator('#item-form-name').fill('Towel');
  await page.getByRole('radio', { name: /^לכל אחד/ }).click();
  await page.locator('#item-form-save').click();
  await expect(page.locator('#trip-tab-mine')).toHaveText('אצלי');
  await expect(bring).toHaveText('להביא · 1');

  await buy.click();
  await addItem(page, 'Milk');
  await expect(buy).toHaveText('לקנות · 1');
  // The bar counts both lists together.
  await expect(bar).toHaveText('הרשימה 2');
  await page.locator('#item-claim').filter({ visible: true }).click();
  await expect(buy).toHaveText('לקנות');
  await expect(bring).toHaveText('להביא · 1');
});
