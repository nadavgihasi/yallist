import { expect, test, type Locator, type Page } from '@playwright/test';

import { addItem, newTrip, openTrip, signIn } from './helpers';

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

/** Two taps of a finger on the same place, whatever stands there by the second. */
async function twice(page: Page, target: Locator) {
  await target.click({ trial: true });
  const box = (await target.boundingBox())!;
  for (let i = 0; i < 2; i++) {
    await page.touchscreen.tap(box.x + box.width / 2, box.y + box.height / 2);
    await page.waitForTimeout(150);
  }
}

test.describe('by touch', () => {
  test.use({ hasTouch: true });

  test('the second tap of a double tap does nothing on the view the first one opened', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await signIn(page, 'דנה');
    await newTrip(page);
    for (const name of ['Tent', 'Stove', 'Lamp', 'Rope', 'Axe', 'Mat']) await addItem(page, name);
    await openTrip(page);
    await twice(page, page.locator('#trip-hero-missing').filter({ visible: true }));
    await expect(page.locator('#trip-tab-missing')).toHaveAttribute('aria-selected', 'true');
    await page.waitForTimeout(500);
    await expect(page).not.toHaveURL(/items/);

    // The form's own button, where the way to it was.
    await page.goto('./trips/new');
    const create = (await page.locator('#new-trip-create').boundingBox())!;
    await page.goto('./');
    const add = page.locator('#home-new-trip');
    await expect(add).toBeVisible();
    const at = (await add.boundingBox())!;
    const scroll = at.y + at.height / 2 - (create.y + create.height / 2);
    await page.mouse.move(195, 420);
    await page.mouse.wheel(0, scroll);
    await page.waitForTimeout(300);
    await twice(page, add);
    await page.waitForTimeout(1_000);
    await expect(page).toHaveURL(/trips\/new/);
  });
});
