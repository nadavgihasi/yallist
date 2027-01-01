import { expect, test } from '@playwright/test';

import { newTrip, signIn } from './helpers';

// A trip that has ended shows as a row under "past trips" on home. That row once passed a style
// array to an expo-router `Link asChild`, which reached the DOM as indexed keys: Chrome threw
// "Failed to set an indexed property [0] on 'CSSStyleDeclaration'" and every visit to home
// showed the error screen (Sentry YALLIST-APP-1). Only a real browser DOM throws it, so it's
// tested here and not in vitest.
test('home shows a past trip without crashing', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));

  await signIn(page, 'Dana');
  await newTrip(page, 'Past trip');

  // Moves it into the past: the edit sheet's start date has no minimum, unlike a new trip's.
  await page.locator('#trip-tab-people').click();
  await page.locator('#trip-rename-edit').click();
  const dates = page.locator('input[type=date]').filter({ visible: true });
  await dates.nth(0).fill('2025-01-10');
  await dates.nth(1).fill('2025-01-12');
  // The sheet closes at once and saves in the background.
  const saved = page.waitForResponse(
    (r) => r.request().method() === 'PATCH' && /\/trips\/[^/]+$/.test(new URL(r.url()).pathname),
  );
  await page.locator('#trip-rename-save').click();
  expect((await saved).ok()).toBe(true);
  await page.locator('#trip-tab-bring').last().click();
  // Over: the recap card stands for the countdown, and nothing asks for a meetup point, a friend
  // or a new item any more.
  await expect(page.locator('#trip-recap')).toContainText('היה טיול!');
  await expect(page.locator('#trip-countdown')).toHaveCount(0);
  await expect(page.locator('#trip-invite')).toHaveCount(0);
  // Alone and with no money recorded, there's nothing to settle.
  await expect(page.locator('#trip-recap-settle')).toHaveCount(0);
  await expect(page.locator('#trip-bar-add-meetup')).toHaveCount(0);
  // The list is up, so the missing button isn't just the tab before it.
  await expect(page.getByText('לא היו פריטים ברשימה').filter({ visible: true })).toBeVisible();
  await expect(page.locator('#trip-add')).toHaveCount(0);
  // Home through the app, as a person goes back to it. Its trip list is the in-memory one the save
  // just refreshed; a reload could restore the persisted list from before the save.
  // The last one: scrolled down to the edit button, the page has a pinned bar with its own back
  // button on top of the page's.
  await page.getByRole('button', { name: 'חזרה לכל הטיולים' }).last().click();
  await expect(page.locator('#home-past-trip')).toBeVisible();
  await expect(page.locator('#home-past-trip')).toContainText('Past trip');
  await expect(page.locator('#error-retry')).toBeHidden();

  // Going again from it: a new trip to come, with its name and no recap. Alone last time, so no
  // invite sheet opens over it.
  await page.locator('#home-past-trip').click();
  await page.locator('#trip-again').click();
  await expect(page.locator('#new-trip-name')).toHaveValue('Past trip');
  await expect(page.locator('#new-trip-from')).toBeVisible();
  await expect(page.locator('#new-trip-template-blank')).toHaveCount(0);
  await page.locator('#new-trip-create').click();
  await expect(page.locator('#trip-countdown')).toBeVisible();
  // The old trip stays mounted under the new one, so only what shows counts.
  await expect(page.locator('#trip-recap').filter({ visible: true })).toHaveCount(0);
  await expect(page.locator('#invite-message')).toHaveCount(0);
  expect(errors).toEqual([]);
});
