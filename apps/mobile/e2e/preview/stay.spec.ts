import { expect, test } from '@playwright/test';

import { newTrip, signIn } from './helpers';

test('keeps where the group sleeps, a field at a time', async ({ page, context }) => {
  await context.route('https://www.booking.com/**', (route) => route.fulfill({ body: 'ok' }));
  await signIn(page, 'Dana');
  await newTrip(page);
  const sent: unknown[] = [];
  page.on('request', (r) => {
    if (r.method() === 'PATCH') sent.push(r.postDataJSON());
  });
  await page.locator('#trip-tab-people').filter({ visible: true }).click();
  await page.locator('#trip-stay-add').click();
  await page.locator('#trip-stay-name').fill('https://evil.example/x');
  await expect(page.locator('#trip-stay-save')).toBeDisabled();
  await page.locator('#trip-stay-name').fill('Rosh Pina 5');
  await page.locator('#trip-stay-check-in').fill('15:00');
  await page.locator('#trip-stay-note-field').fill('Code 2580\nhttps://www.booking.com/x');
  await page.locator('#trip-stay-save').click();

  await expect(page.locator('#trip-stay-place')).toHaveText('Rosh Pina 5');
  await expect(page.locator('#trip-stay-hours')).toContainText('15:00');
  await expect(page.locator('#trip-stay-note').getByRole('link')).toHaveText(
    'https://www.booking.com/x',
  );
  await expect(page.locator('#trip-stay-waze')).toBeVisible();
  for (const open of ['click', 'Enter']) {
    const opened = context.waitForEvent('page');
    const link = page.locator('#trip-stay-note').getByRole('link');
    await (open === 'click' ? link.click() : link.press(open));
    expect((await opened).url()).toBe('https://www.booking.com/x');
  }
  expect(context.pages()).toHaveLength(3);

  await page.locator('#trip-stay-edit').click();
  await page.locator('#trip-stay-check-in-clear').click();
  await page.locator('#trip-stay-save').click();
  await expect(page.locator('#trip-stay-hours')).toHaveCount(0);
  await expect
    .poll(() => sent)
    .toEqual([
      {
        stay: {
          place: 'Rosh Pina 5',
          checkIn: '15:00',
          note: 'Code 2580\nhttps://www.booking.com/x',
        },
      },
      { stay: { checkIn: null } },
    ]);
});

test('an API from before it gets nothing written there', async ({ page }) => {
  await page.route(/\/trips\/[0-9a-f-]{36}$/, async (route) => {
    const request = route.request();
    // The page itself can have the same path.
    if (request.method() !== 'GET' || request.isNavigationRequest()) return route.continue();
    const response = await route.fetch();
    const data = (await response.json()) as { trip: { stay?: unknown } };
    delete data.trip.stay;
    await route.fulfill({ response, json: data });
  });
  await signIn(page, 'Dana');
  await newTrip(page);
  // The first look can come from what creating the trip answered.
  const answered = page.waitForResponse(
    (r) => /\/trips\/[0-9a-f-]{36}$/.test(r.url()) && r.request().resourceType() === 'fetch',
  );
  await page.reload();
  await answered;
  await page.locator('#trip-tab-people').filter({ visible: true }).click();
  await expect(page.locator('#trip-meetup-add')).toBeVisible();
  await expect(page.locator('#trip-stay-add')).toHaveCount(0);
});
