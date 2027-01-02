import { expect, test } from '@playwright/test';

import { addItem, newTrip, openList, signIn } from './helpers';

test('the headline and the bar count what is missing, and say nothing once it is taken', async ({
  page,
}) => {
  await signIn(page, 'Dana');
  await newTrip(page);
  const headline = page.locator('#list-headline');
  const bar = page.locator('#trip-tab-list');
  await expect(bar).toHaveText('הרשימה');
  await openList(page);
  await expect(headline).toHaveText('מה צריך?');

  await addItem(page, 'Tent');
  await expect(headline).toHaveText('חסר אחד להביא');
  await expect(bar).toHaveAccessibleName('הרשימה, חסר 1');
  // What each brings for themselves isn't missing for the group.
  await page.locator('#trip-add').click();
  await page.locator('#item-form-name').fill('Towel');
  await page.getByRole('radio', { name: /^לכל אחד/ }).click();
  await page.locator('#item-form-save').click();
  await expect(page.getByText('Towel').filter({ visible: true })).toBeVisible();
  await expect(page.locator('#trip-tab-mine')).toHaveText('אצלי');
  await expect(bar).toHaveText('הרשימה 1');

  await openList(page, 'buy');
  await addItem(page, 'Milk');
  await expect(headline).toHaveText('חסר אחד לקנות');
  // The bar counts both lists together.
  await expect(bar).toHaveText('הרשימה 2');
  await openList(page, 'missing');
  await expect(headline).toHaveText('חסרים 2 דברים');
  await page.getByRole('button', { name: 'אני אקנה: Milk' }).last().click();
  await expect(headline).toHaveText('חסר דבר אחד');
  await expect(page.locator('#trip-tab-mine')).toHaveText('אצלי 1');
  await openList(page, 'buy');
  await expect(headline).toHaveText('אין מה לקנות');
});
