import { expect, test, type Page } from '@playwright/test';

import { newTrip, signIn } from './helpers';

/** What the app sends when it saves the trip's settings. */
function changesSent(page: Page) {
  const sent: unknown[] = [];
  page.on('request', (r) => {
    if (r.method() === 'PATCH') sent.push(r.postDataJSON());
  });
  return sent;
}

test('sets an hour to meet, then a place, and clears the hour', async ({ page }) => {
  await signIn(page, 'Dana');
  await newTrip(page);
  const sent = changesSent(page);
  const hour = page.locator('#trip-bar-meetup-time').filter({ visible: true });
  const save = page.locator('#trip-meetup-save');

  await page.locator('#trip-bar-add-meetup').click();
  await expect(page.locator('#trip-meetup-time-clear')).toHaveCount(0);
  await page.locator('#trip-meetup-time').fill('08:30');
  await save.click();
  // No place yet: the hour shows on its own, and an organizer can add where.
  await expect(hour).toHaveText('08:30');
  await page.locator('#trip-bar-add-place').click();
  await page.locator('#trip-meetup-name').fill('Ein Gedi');
  await save.click();
  await expect(page.locator('#trip-bar-meetup')).toHaveAccessibleName(/Ein Gedi.*08:30/);
  await expect(page.locator('#trip-bar-waze')).toBeVisible();

  await page.locator('#trip-bar-meetup').click();
  await expect(page.locator('#trip-meetup-hour')).toContainText('08:30');
  await page.locator('#trip-meetup-edit').click();
  await page.locator('#trip-meetup-time-clear').click();
  await save.click();
  await expect(page.locator('#trip-meetup-hour')).toHaveCount(0);
  await expect(page.locator('#trip-meetup-text')).toHaveText('Ein Gedi');
  await expect
    .poll(() => sent)
    .toEqual([
      { meetupTime: '08:30' },
      { meetupText: 'Ein Gedi', meetupPoint: null },
      { meetupTime: null },
    ]);
});

test('an API from before the hour gets no field for it', async ({ page }) => {
  await page.route(/\/trips\/[0-9a-f-]{36}$/, async (route) => {
    const request = route.request();
    // The page itself can have the same path.
    if (request.method() !== 'GET' || request.isNavigationRequest()) return route.continue();
    const response = await route.fetch();
    const data = (await response.json()) as { trip: { meetupTime?: unknown } };
    delete data.trip.meetupTime;
    await route.fulfill({ response, json: data });
  });
  await signIn(page, 'Dana');
  await newTrip(page);
  await page.reload();
  await page.locator('#trip-bar-add-meetup').click();
  await expect(page.locator('#trip-meetup-name')).toBeVisible();
  await expect(page.locator('#trip-meetup-time')).toHaveCount(0);
});
