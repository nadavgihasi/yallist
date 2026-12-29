import { expect, test } from '@playwright/test';

import { addItem, dateIn, newTrip, signIn } from './helpers';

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
  await page.locator('#trip-tab-buy').last().click();
  await addItem(page, 'Milk');
  await page.locator('#item-claim').filter({ visible: true }).click();
  await page.locator('#trip-tab-bring').last().click();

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
  await page.locator('#trip-tab-money').last().click();
  await page.locator('#trip-tab-bring').last().click();
  await expect(ticks).toHaveCount(3);
  await expect(ticks.nth(0)).toHaveAttribute('aria-pressed', 'true');

  // On the next visit only what's left is listed.
  await page.reload();
  await expect(ticks).toHaveCount(1);
  await expect(things).toContainText('Towel');

  // What I marked as already with me isn't picked for a run, and its ring takes the mark back.
  await page.locator('#trip-tab-buy').last().click();
  await page.locator('#shop-start').click();
  await expect(page.getByRole('checkbox', { name: /Milk/ })).not.toBeChecked();
  await page.getByRole('button', { name: 'סגירה' }).click();
  await page.locator('#item-unpack').filter({ visible: true }).click();
  await expect.poll(() => sent.at(-1)).toBe('packed false');
  await page.locator('#trip-tab-bring').last().click();
  await expect(ticks).toHaveCount(2);
});
