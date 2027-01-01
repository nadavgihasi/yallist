import { expect, test } from '@playwright/test';

import { newTrip, signIn } from './helpers';

test('someone owed money is asked where to send it, and the payer sees the number', async ({
  page: dana,
  browser,
  viewport,
  baseURL,
}) => {
  await signIn(dana, 'Dana');
  await newTrip(dana, 'Kinneret');
  const tripUrl = dana.url();
  await dana.locator('#trip-invite').click();
  const message = await dana.locator('#invite-message').textContent();
  const token = /\/j\/([\w-]+)/.exec(message ?? '')![1]!;

  const context = await browser.newContext({ viewport, baseURL });
  const noa = await context.newPage();
  await noa.goto(`./j/${token}`);
  await noa.locator('#join-name').fill('Noa');
  await noa.locator('#join-submit').click();
  await expect(noa.locator('#trip-title')).toHaveText('Kinneret');

  await dana.goto(`${tripUrl}?tab=money`);
  const ask = dana.locator('#pay-number-ask');
  const number = dana.locator('#pay-number-input');
  const save = dana.locator('#pay-number-save');
  await expect(dana.locator('#money-part-expenses')).toBeVisible();
  await expect(ask).toHaveCount(0);

  await dana.locator('#trip-add').click();
  await dana.locator('#expense-amount').fill('100');
  await dana.locator('#expense-what').fill('Gas');
  await dana.locator('#expense-save').click();
  await expect(ask).toBeVisible();

  // Turned down among the expenses, it still asks where the money moves.
  await dana.locator('#pay-number-later').click();
  await expect(ask).toHaveCount(0);
  await dana.locator('#money-part-settle').click();
  await expect(ask).toBeVisible();
  await expect(dana.locator('#pay-number-later')).toHaveCount(0);

  // Enter on a wrong number leaves the focus there, to correct it.
  await number.fill('12345');
  await number.press('Enter');
  await expect(ask).toContainText('מספר נייד ישראלי');
  await expect(number).toBeFocused();

  // A refused number is still there to send again.
  await number.fill('0501234567');
  await dana.route('**/me', (route) =>
    route.request().method() === 'PATCH' ? route.fulfill({ status: 500 }) : route.fallback(),
  );
  await save.click();
  await expect(dana.getByText('השינוי לא נשמר')).toBeVisible();
  await expect(number).toHaveValue('050-123-4567');
  await dana.unroute('**/me');

  await number.press('Enter');
  await expect(dana.getByText('המספר נשמר')).toBeVisible();
  await expect(ask).toHaveCount(0);

  await noa.goto(`${tripUrl}?tab=money&part=settle`);
  await expect(noa.locator('#pay-copy-phone')).toBeVisible();
  await expect(noa.locator('#pay-number-ask')).toHaveCount(0);
  await context.close();
});
