import { expect, test } from '@playwright/test';

import { addItem, newTrip, signIn } from './helpers';

test('the tabs count what is missing, and say nothing once it is taken', async ({ page }) => {
  await signIn(page, 'Dana');
  await newTrip(page);
  const bring = page.locator('#trip-tab-bring').last();
  const buy = page.locator('#trip-tab-buy').last();
  await expect(bring).toHaveText('ציוד');

  await addItem(page, 'Tent');
  await expect(bring).toHaveText('ציוד · 1');
  await expect(bring).toHaveAccessibleName('ציוד, חסר 1');
  await expect(page.locator('#trip-part-shared')).toHaveText('משותף · 1');
  // What each brings for themselves isn't missing for the group.
  await page.locator('#trip-add').click();
  await page.locator('#item-form-name').fill('Towel');
  await page.getByRole('radio', { name: /^לכל אחד/ }).click();
  await page.locator('#item-form-save').click();
  await expect(page.locator('#trip-part-mine')).toHaveText('הרשימה שלי');
  await expect(bring).toHaveText('ציוד · 1');

  await buy.click();
  await addItem(page, 'Milk');
  await expect(buy).toHaveText('קניות · 1');
  await page.locator('#item-claim').filter({ visible: true }).click();
  await expect(buy).toHaveText('קניות');
  await expect(bring).toHaveText('ציוד · 1');
});
