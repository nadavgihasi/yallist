import { expect, test, type Page } from '@playwright/test';

import { addItem, dateIn, newTrip, signIn } from './helpers';

const home = async (page: Page) => {
  await page.goto('./');
  await expect(page.locator('#home-next-trip')).toBeVisible();
};

test('the next trip says what to do about it, and leads there', async ({ page }) => {
  await signIn(page, 'Dana');
  await newTrip(page, 'Kinneret', dateIn(5));
  const step = page.locator('#home-next-step');

  await home(page);
  await expect(step).toHaveAccessibleName('מוסיפים מה להביא');
  await step.click();
  await expect(page.locator('#trip-title')).toHaveText('Kinneret');
  await addItem(page, 'Tent');

  await home(page);
  await expect(step).toHaveAccessibleName('מזמינים חברים');
  await step.click();
  await expect(page.locator('#invite-message')).toBeVisible();
  // The trip is under the sheet, not an empty screen.
  await page.locator('#sheet-close').click();
  await expect(page.locator('#trip-title').filter({ visible: true })).toHaveText('Kinneret');
});

test('a double tap on the step opens it once, and it works again after coming back', async ({
  page,
}) => {
  await signIn(page, 'Dana');
  await newTrip(page, 'Kinneret', dateIn(5));
  await addItem(page, 'Tent');
  const step = page.locator('#home-next-step');

  await home(page);
  await step.dblclick();
  await expect(page.locator('#invite-message')).toHaveCount(1);
  await page.locator('#sheet-close').click();
  await expect(page.locator('#trip-title').filter({ visible: true })).toHaveText('Kinneret');
  await page.goBack();
  await expect(step).toBeVisible();
  await step.click();
  await expect(page.locator('#invite-message')).toBeVisible();
});

test('the day before, it says when and where we leave', async ({ page }) => {
  await signIn(page, 'Dana');
  await newTrip(page, 'Kinneret', dateIn(1));
  await page.locator('#trip-bar-add-meetup').click();
  await page.locator('#trip-meetup-time').fill('08:30');
  await page.locator('#trip-meetup-name').fill('Dugit Beach');
  await page.locator('#trip-meetup-save').click();
  await expect(page.locator('#trip-bar-meetup')).toHaveAccessibleName(/Dugit Beach/);

  await home(page);
  const step = page.locator('#home-next-step');
  await expect(step).toContainText('מחר יוצאים');
  await expect(step).toContainText('08:30');
  await expect(step).toContainText('Dugit Beach');
  await step.click();
  await expect(page.locator('#plan-tomorrow')).toBeVisible();
});
