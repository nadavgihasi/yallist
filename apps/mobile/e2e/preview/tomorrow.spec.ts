import { expect, test } from '@playwright/test';

import { addItem, dateIn, newTrip, openList, openTrip, signIn } from './helpers';

test('the evening before: ticks off what is mine, and takes a tick back', async ({ page }) => {
  await signIn(page, 'Dana');
  await newTrip(page, 'E2E trip', dateIn(1));
  await expect(page.locator('#plan-tomorrow')).toHaveText('מחר יוצאים');

  await addItem(page, 'Tent');
  await page.locator('#item-claim').click();
  await page.locator('#trip-add').click();
  await page.locator('#item-form-name').fill('Towel');
  await page.getByRole('radio', { name: /^לכל אחד/ }).click();
  await page.locator('#item-form-save').click();
  // Adding it opens my list: a tap on another tab before that would be lost.
  await expect(page.locator('#item-form-name')).toHaveCount(0);
  await expect(page.getByText('Towel').filter({ visible: true }).last()).toBeVisible();
  await expect(page.locator('#trip-tab-mine')).toHaveAttribute('aria-selected', 'true');
  await openList(page, 'buy');
  await addItem(page, 'Milk');
  await page.locator('#item-claim').filter({ visible: true }).click();
  await openTrip(page);

  const sent: string[] = [];
  page.on('request', (r) => {
    if (r.method() !== 'PUT') return;
    const what = new URL(r.url()).pathname.split('/').at(-1);
    sent.push(`${what} ${Object.values(r.postDataJSON() as object).join()}`);
  });
  const things = page.locator('#tomorrow-things');
  const ticks = things.locator('[id^="tomorrow-tick-"]');
  // What I bring, what I buy, then what each brings.
  await expect(things.locator('[id^="tomorrow-item-"]')).toHaveText([
    /^Tent/,
    /^Milk.*לקנות/,
    /^Towel.*לכל אחד/,
  ]);
  await expect(ticks.nth(1)).toHaveAccessibleName('סימון שיש לי: Milk');
  for (const at of [0, 1, 2]) await ticks.nth(at).click();
  await expect(page.locator('#tomorrow-done')).toBeVisible();
  await expect.poll(() => sent).toEqual(['packed true', 'packed true', 'claim 1', 'packed true']);

  // The tick took the towel, so taking the tick back leaves it. The rest stay, also after a tab.
  await ticks.nth(2).click();
  await expect.poll(() => sent.at(-1)).toBe('claim 0');
  await expect(page.locator('#tomorrow-done')).toHaveCount(0);
  await page.locator('#trip-tab-money').click();
  await openTrip(page);
  await expect(ticks).toHaveCount(3);
  await expect(ticks.nth(0)).toHaveAttribute('aria-pressed', 'true');

  // On the next visit only what's left is listed.
  await page.reload();
  await expect(ticks).toHaveCount(1);
  await expect(things).toContainText('Towel');

  // What I marked as already with me isn't picked for a run, and its ring takes the mark back.
  await openList(page, 'buy');
  await page.locator('#shop-start').click();
  await expect(page.getByRole('checkbox', { name: /Milk/ })).not.toBeChecked();
  await page.getByRole('button', { name: 'סגירה' }).click();
  await openList(page, 'mine');
  // The Milk's: what is to buy comes after what is to bring.
  await page.locator('#item-unpack').filter({ visible: true }).last().click();
  await expect.poll(() => sent.at(-1)).toBe('packed false');
  await openTrip(page);
  await expect(ticks).toHaveCount(2);
});

test('the evening before: a second try after a refusal can still be taken back', async ({
  page,
}) => {
  await signIn(page, 'Dana');
  await newTrip(page, 'E2E trip', dateIn(1));
  await openList(page);
  await page.locator('#trip-add').click();
  await page.locator('#item-form-name').fill('Towel');
  await page.getByRole('radio', { name: /^לכל אחד/ }).click();
  await page.locator('#item-form-save').click();
  await expect(page.locator('#item-form-name')).toHaveCount(0);
  await openTrip(page);
  const tick = page.locator('[id^="tomorrow-tick-"]');
  await expect(tick).toHaveCount(1);

  // The claim goes through and the packing doesn't: the towel is mine, and not packed.
  await page.route(/\/packed$/, (route) =>
    route.request().method() === 'PUT'
      ? route.fulfill({ status: 409, json: {} })
      : route.continue(),
  );
  const refused = page.waitForResponse((r) => r.status() === 409);
  await tick.click();
  await refused;
  await expect(tick).toHaveAttribute('aria-pressed', 'false');
  await page.unroute(/\/packed$/);

  const packed = page.waitForResponse((r) => r.url().endsWith('/packed') && r.ok());
  await tick.click();
  await packed;
  await expect(tick).toHaveAttribute('aria-pressed', 'true');
  // The first tick took it, so it's given up and not only unpacked.
  const last = page.waitForRequest((r) => r.method() === 'PUT');
  await tick.click();
  const request = await last;
  expect(new URL(request.url()).pathname).toMatch(/\/claim$/);
  expect(request.postDataJSON()).toEqual({ quantity: 0 });
});

test('the evening before: one tap sends the group the plan for tomorrow', async ({
  page,
  browser,
  viewport,
}) => {
  await signIn(page, 'Dana');
  await newTrip(page, 'E2E trip', dateIn(1));
  await addItem(page, 'Tent');
  await page.locator('#item-claim').click();
  await addItem(page, 'Stove');
  await openTrip(page);
  // Alone there's no group to send it to.
  await expect(page.locator('#trip-hero-share')).toBeVisible();
  await expect(page.locator('#tomorrow-share')).toHaveCount(0);

  await page.locator('#trip-invite').click();
  const link = /https?:\S+?(?=[\u2066-\u2069\s]|$)/.exec(
    await page.locator('#invite-message').innerText(),
  )![0];
  await page.keyboard.press('Escape');
  const friend = await browser.newContext({ viewport });
  const noa = await friend.newPage();
  await noa.goto(link);
  await noa.locator('#join-name').fill('Noa');
  await noa.locator('#join-submit').click();
  await expect(noa.locator('#trip-title')).toBeVisible({ timeout: 30_000 });
  await friend.close();

  await page.reload();
  await expect(page.locator('#trip-hero-share')).toHaveCount(0);
  await page.locator('#rides-offer').click();
  await page.locator('#car-time').fill('07:00');
  await page.locator('#car-save').click();
  await expect(page.locator('#rides-offer')).toHaveCount(0);
  await page.evaluate(() => {
    const opened: string[] = [];
    Object.assign(window, { opened });
    window.open = (url?: string | URL) => {
      opened.push(String(url));
      return null;
    };
  });
  await page.locator('#tomorrow-share').click();
  const url = await page.evaluate(
    () => (window as unknown as { opened: string[] }).opened[0] ?? '',
  );
  const text = (new URL(url).searchParams.get('text') ?? '').replace(/[\u2066-\u2069\u200f]/g, '');
  const lines = text.split('\n').filter(Boolean);
  expect(lines[0]).toMatch(/^מחר יוצאים \(.*\): E2E trip$/);
  // Noa has neither a car nor anything to bring.
  expect(lines.slice(1)).toEqual([
    '🚗 הרכב של Dana: 07:00',
    'Dana: Tent',
    'עוד חסר: Stove. מי מביא?',
    `כל הרשימה כאן: ${link}`,
  ]);
});
