import { expect, test } from '@playwright/test';

import { addItem, newTrip, openList, openMenu, openTrip, signIn } from './helpers';

test('the trip by keyboard: space on the tabs, Escape on the menu, nothing unseen in focus', async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 600 });
  await signIn(page, 'Dana');
  await newTrip(page);
  for (const name of ['Tent', 'Stove', 'Lamp']) await addItem(page, name);
  await openList(page);
  await page.locator('#trip-tab-mine').focus();
  await page.keyboard.press('Space');
  await expect(page.locator('#trip-tab-mine')).toHaveAttribute('aria-selected', 'true');

  await openMenu(page);
  await expect(page.locator('#category-new')).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(page.locator('#category-new')).toHaveCount(0);

  await openTrip(page);
  const invite = page.locator('#trip-invite').filter({ visible: true });
  await expect(invite).toHaveAttribute('tabindex', '0');
  // Scrolled a little: it has faded, and nothing can reach it.
  await page.mouse.move(195, 400);
  await page.mouse.wheel(0, 60);
  await expect(page.locator('#trip-invite')).toHaveAttribute('tabindex', '-1');
  await page.mouse.wheel(0, -200);
  await expect(page.locator('#trip-invite')).toHaveAttribute('tabindex', '0');
});

test('a category with everything taken can still be edited', async ({ page }) => {
  await signIn(page, 'Dana');
  await newTrip(page);
  await openList(page);
  await openMenu(page);
  await page.locator('#category-new').click();
  await page.getByRole('dialog').getByRole('textbox').first().fill('Kitchen');
  await page.keyboard.press('Enter');
  await page
    .getByRole('button', { name: /Kitchen/ })
    .last()
    .click();
  await page.locator('#item-form-name').fill('Pot');
  await page.locator('#item-form-save').click();
  await page.locator('#item-claim').click();
  await page.locator('[id^=list-settled-]').click();
  await page.locator('#list-edit-settled').click();
  await expect(page).toHaveURL(/categories/);
});
