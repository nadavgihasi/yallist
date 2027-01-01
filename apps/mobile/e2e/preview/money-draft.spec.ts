import { expect, test, type Page } from '@playwright/test';

import { addItem, newTrip, signIn } from './helpers';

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

/** From `lose(true)` on, a POST or PATCH to `path` arrives but its answer doesn't, nor the trip after it. */
async function losable(page: Page, path: string) {
  let lost = false;
  await page.route(new RegExp(`/trips/[\\w-]+(/${path})?$`), async (route) => {
    const method = route.request().method();
    if (!lost || !['GET', 'POST', 'PATCH'].includes(method)) return route.fallback();
    if (method !== 'GET') await route.fetch();
    return route.abort();
  });
  return (on: boolean) => void (lost = on);
}

/** The app sends a change with no answer again for about 15 s before it gives the draft back. */
const GIVEN_UP = { timeout: 45_000 };

test('an expense whose answer got lost is saved once, as it was corrected', async ({ page }) => {
  await signIn(page, 'Dana');
  await newTrip(page, 'Kinneret');
  await page.goto(`${page.url()}?tab=money`);
  const draft = page.locator('#money-draft');
  const row = page.locator('#expense-row');
  const lose = await losable(page, 'expenses');
  await page.locator('#trip-add').click();
  await page.locator('#expense-amount').fill('100');
  await page.locator('#expense-what').fill('Ice');
  lose(true);
  await page.locator('#expense-save').click();
  await page.locator('#toast-action').click(GIVEN_UP);
  await page.locator('#expense-amount').fill('130');
  lose(false);

  // The correction is refused: the ₪100 that did arrive doesn't pass for it.
  await refuse(page, /\/expenses$/, 500);
  await page.locator('#expense-save').click();
  await expect(row).toContainText('₪100');
  await expect(draft).toContainText('₪130');
  await page.unroute(/\/expenses$/);

  // Nor does it when only the edit that follows is refused.
  await refuse(page, /\/expenses\/[\w-]+$/, 500);
  await page.locator('#money-draft-fix').click();
  await page.locator('#expense-save').click();
  await expect(page.getByText('ההוצאה לא נשמרה')).toBeVisible();
  await expect(draft).toContainText('₪130');
  await expect(page.getByText(/^נשמר ·/)).toHaveCount(0);
  await page.unroute(/\/expenses\/[\w-]+$/);

  await page.locator('#money-draft-fix').click();
  await expect(page.locator('#expense-amount')).toHaveValue('130');
  await page.locator('#expense-save').click();
  await expect(row).toContainText('₪130');
  await expect(row).toHaveCount(1);
  await expect(draft).toHaveCount(0);
});

test('an edit whose answer got lost can be put back as it was', async ({ page }) => {
  await signIn(page, 'Dana');
  await newTrip(page, 'Kinneret');
  await page.goto(`${page.url()}?tab=money`);
  const row = page.locator('#expense-row');
  const edit = /\/expenses\/[\w-]+$/;
  await page.locator('#trip-add').click();
  await page.locator('#expense-amount').fill('100');
  await page.locator('#expense-what').fill('Ice');
  await page.locator('#expense-save').click();
  await expect(row).toContainText('₪100');

  const lose = await losable(page, 'expenses/[\\w-]+');
  await row.click();
  await page.locator('#expense-edit').click();
  await page.locator('#expense-amount').fill('120');
  lose(true);
  await page.locator('#expense-save').click();
  await page.locator('#toast-action').click(GIVEN_UP);
  // The ₪120 did arrive. Back at ₪100 there seems to be nothing to send, and there is.
  await page.locator('#expense-amount').fill('100');
  lose(false);
  await refuse(page, edit, 500);
  await page.locator('#expense-save').click();
  await expect(row).toContainText('₪120');
  await page.unroute(edit);
  // Refused once more, it still has to go. The expense's own sheet covers the card.
  await page.locator('#toast-action').click();
  await expect(page.locator('#expense-amount')).toHaveValue('100');
  await page.locator('#expense-save').click();
  await expect(page.getByText('ההוצאה עודכנה: ₪100')).toBeVisible();
  await expect(row).toContainText('₪100');
  await expect(page.locator('#money-draft')).toHaveCount(0);
});

test('a shop whose answer got lost keeps the split it was corrected to', async ({
  page,
  browser,
  baseURL,
}) => {
  await signIn(page, 'Dana');
  await newTrip(page, 'Kinneret');
  await page.locator('#trip-invite').click();
  const message = await page.locator('#invite-message').textContent();
  const token = /\/j\/([\w-]+)/.exec(message ?? '')![1]!;
  const noa = await (await browser.newContext({ baseURL })).newPage();
  await noa.goto(`./j/${token}`);
  await noa.locator('#join-name').fill('Noa');
  await noa.locator('#join-submit').click();
  await expect(noa.locator('#trip-title')).toHaveText('Kinneret');
  await noa.context().close();

  await page.goto(page.url().replace(/(trips\/[\w-]+).*/, '$1?tab=buy'));
  await addItem(page, 'Milk');
  await page.locator('#shop-start').click();
  await page.locator('#shop-start-save').click();
  await page.locator('#shop-item-Milk').click();
  await page.locator('#shop-checkout').click();
  const amount = page.locator('#shop-finish-amount');
  await amount.fill('100');
  const lose = await losable(page, 'runs/[\\w-]+/finish');
  lose(true);
  await page.locator('#shop-finish-save').click();
  await page.locator('#toast-action').click(GIVEN_UP);
  await expect(amount).toHaveValue('100');

  // It did arrive, split between both. Noa isn't in it after all, and it was ₪130.
  await amount.fill('130');
  await page.getByText('שינוי', { exact: true }).click();
  await page.getByRole('checkbox', { name: 'Noa' }).click();
  lose(false);
  await page.locator('#shop-finish-save').click();
  await expect(page.getByText('הקנייה לא נשמרה')).toBeVisible();
  await page.locator('#toast-action').click();
  await expect(page.locator('#expense-amount')).toHaveValue('130');
  const edit = page.waitForRequest((r) => r.method() === 'PATCH');
  await page.locator('#expense-save').click();
  expect((await edit).postDataJSON()).toMatchObject({
    amountAgorot: 13000,
    shares: [expect.any(String)],
  });
  await expect(page.getByText('ההוצאה עודכנה: ₪130')).toBeVisible();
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

  // It arrives, and is corrected; the first one can't be removed, so the second isn't added.
  await page.unroute(/\/payments$/);
  const lose = await losable(page, 'payments');
  await page.locator('#trip-add').click();
  await page.locator('#payment-amount').fill('11');
  lose(true);
  await page.locator('#payment-save').click();
  await page.locator('#toast-action').click(GIVEN_UP);
  await page.locator('#payment-amount').fill('12');
  lose(false);
  let removable = false;
  const added: string[] = [];
  await page.route(/\/payments(\/[\w-]+)?$/, (route) => {
    const method = route.request().method();
    if (method === 'POST') added.push(route.request().postData() ?? '');
    return method === 'DELETE' && !removable
      ? route.fulfill({ status: 500, json: { error: 'No' } })
      : route.fallback();
  });
  await page.locator('#payment-save').click();
  await expect(draft).toContainText('₪12');
  expect(added).toHaveLength(1);
  removable = true;
  await page.locator('#money-draft-fix').click();
  await page.locator('#payment-save').click();
  await expect(page.getByText('נרשם תשלום של ₪12')).toBeVisible();
  await expect(draft).toHaveCount(0);
  await noa.context().close();
});
