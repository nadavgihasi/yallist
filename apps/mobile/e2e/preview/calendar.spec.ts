import { expect, test } from '@playwright/test';

import { newTrip, signIn } from './helpers';

test('the trip opens as a new event in Google Calendar', async ({ page, context }) => {
  // Google itself isn't part of the test.
  await context.route('https://calendar.google.com/**', (route) => route.fulfill({ body: 'ok' }));
  await signIn(page, 'Dana');
  await newTrip(page);
  const tripId = /trips\/([0-9a-f-]{36})/.exec(page.url())![1]!;
  await page.locator('#trip-tab-people').filter({ visible: true }).click();
  const opened = context.waitForEvent('page');
  await page.locator('#trip-calendar').click();
  const url = new URL((await opened).url());
  expect(url.searchParams.get('dates')).toMatch(/^\d{8}\/\d{8}$/);
  expect(url.searchParams.get('details')).toContain(`/trips/${tripId}`);
});
