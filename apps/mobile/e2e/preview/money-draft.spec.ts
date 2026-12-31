import { expect, test, type Page } from '@playwright/test';

import { newTrip, signIn } from './helpers';

/** Answers the next POST or PATCH to `path` with `status`. */
const refuse = (page: Page, path: RegExp, status: number) =>
  page.route(path, (route) =>
    ['POST', 'PATCH'].includes(route.request().method())
      ? route.fulfill({ status, json: { error: 'No' } })
      : route.fallback(),
  );

test('a refused expense comes back with everything that was typed', async ({ page }) => {
  await signIn(page, 'Dana');
  await newTrip(page, 'Kinneret');
  const tripUrl = page.url();
  await page.goto(`${tripUrl}?tab=money`);
  const draft = page.locator('#money-draft');

  await refuse(page, /\/expenses$/, 409);
  await page.locator('#trip-add').click();
  await page.locator('#expense-amount').fill('100+20');
  await page.locator('#expense-what').fill('Ice');
  await page.locator('#expense-save').click();
  await expect(page.getByText('ההוצאה לא נשמרה')).toBeVisible();
  await expect(page.getByText(/^נשמר ·/)).toHaveCount(0);
  await expect(draft).toContainText('Ice');
  await expect(draft).toContainText('₪120');

  // Closing the form keeps it.
  await page.locator('#money-draft-fix').click();
  await expect(page.locator('#expense-amount')).toHaveValue('100+20');
  await expect(page.locator('#expense-what')).toHaveValue('Ice');
  await expect(page.locator('#money-draft-reason')).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(page.locator('#expense-amount')).toHaveCount(0);
  await expect(draft).toBeVisible();

  await page.unroute(/\/expenses$/);
  await page.locator('#money-draft-fix').click();
  await page.locator('#expense-save').click();
  await expect(page.getByText(/^נשמר ·/)).toBeVisible();
  await expect(draft).toHaveCount(0);
  await expect(page.locator('#expense-row')).toHaveCount(1);

  // An edit too: what it changed is still a change after it was refused.
  await refuse(page, /\/expenses\/[\w-]+$/, 500);
  await page.locator('#expense-row').click();
  await page.locator('#expense-edit').click();
  await page.locator('#expense-amount').fill('150');
  await page.locator('#expense-save').click();
  await expect(draft).toContainText('₪150');
  await page.unroute(/\/expenses\/[\w-]+$/);
  // From the message: the expense's own sheet is still open over the card.
  await page.locator('#toast-action').click();
  await expect(page.locator('#expense-amount')).toHaveValue('150');
  await page.locator('#expense-save').click();
  await expect(page.getByText('ההוצאה עודכנה: ₪150')).toBeVisible();
  await expect(page.locator('#expense-row')).toContainText('₪150');
});

test('an expense whose answer got lost is saved once, as it was corrected', async ({ page }) => {
  await signIn(page, 'Dana');
  await newTrip(page, 'Kinneret');
  await page.goto(`${page.url()}?tab=money`);
  // It arrives; its answer doesn't, and neither does the trip after it.
  let lost = false;
  await page.route(/\/trips\/[\w-]+(\/expenses)?$/, async (route) => {
    if (!lost) return route.fallback();
    if (route.request().method() === 'POST') await route.fetch();
    else if (route.request().method() !== 'GET') return route.fallback();
    return route.abort();
  });
  await page.locator('#trip-add').click();
  await page.locator('#expense-amount').fill('100');
  await page.locator('#expense-what').fill('Ice');
  lost = true;
  await page.locator('#expense-save').click();
  await page.locator('#toast-action').click();
  await page.locator('#expense-amount').fill('130');
  lost = false;
  await page.locator('#expense-save').click();
  await expect(page.locator('#expense-row')).toHaveCount(1);
  await expect(page.locator('#expense-row')).toContainText('₪130');
  await expect(page.locator('#money-draft')).toHaveCount(0);
});

test('a refused payment can be sent again, or thrown away', async ({ page, browser, baseURL }) => {
  await signIn(page, 'Dana');
  await newTrip(page, 'Kinneret');
  const tripUrl = page.url();
  await page.locator('#trip-invite').click();
  const message = await page.locator('#invite-message').textContent();
  const token = /\/j\/([\w-]+)/.exec(message ?? '')![1]!;
  const noa = await (await browser.newContext({ baseURL })).newPage();
  await noa.goto(`./j/${token}`);
  await noa.locator('#join-name').fill('Noa');
  await noa.locator('#join-submit').click();
  await expect(noa.locator('#trip-title')).toHaveText('Kinneret');

  await page.goto(`${tripUrl}/expenses/new`);
  await page.locator('#expense-amount').fill('100');
  await page.locator('#expense-what').fill('Gas');
  await page.locator('#expense-save').click();
  await page.goto(`${tripUrl}?tab=money&part=settle`);
  const draft = page.locator('#money-draft');
  await refuse(page, /\/payments$/, 500);
  await page.locator('#trip-add').click();
  await page.locator('#payment-amount').fill('30');
  await page.locator('#payment-save').click();
  await expect(page.getByText('התשלום לא נרשם')).toBeVisible();
  await expect(draft).toContainText('₪30');
  await page.locator('#money-draft-fix').click();
  await expect(page.locator('#payment-amount')).toHaveValue('30');
  await page.unroute(/\/payments$/);
  await page.locator('#payment-save').click();
  await expect(page.getByText('נרשם תשלום של ₪30')).toBeVisible();
  await expect(draft).toHaveCount(0);

  await refuse(page, /\/payments$/, 500);
  await page.locator('#trip-add').click();
  await page.locator('#payment-save').click();
  await expect(draft).toBeVisible();
  await page.locator('#money-draft-drop').click();
  await page.locator('#money-draft-drop').click();
  await expect(draft).toHaveCount(0);
  await noa.context().close();
});
