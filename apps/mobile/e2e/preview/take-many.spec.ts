import { expect, test, type Page } from '@playwright/test';

import { addItem, newTrip, signIn } from './helpers';

/** The quantities my claims were set to, as the app sends them. */
function claimsSent(page: Page) {
  const sent: number[] = [];
  page.on('request', (r) => {
    if (r.method() === 'PUT' && r.url().endsWith('/claim'))
      sent.push((r.postDataJSON() as { quantity: number }).quantity);
  });
  return sent;
}

test('takes several at once from what is missing, and takes it back', async ({ page }) => {
  await signIn(page, 'Dana');
  await newTrip(page);
  await page.locator('#trip-add').click();
  await page.locator('#item-form-name').fill('Chairs');
  // Four, unless changed.
  await page.getByRole('radio', { name: /^כמות/ }).click();
  await page.locator('#item-form-save').click();
  await addItem(page, 'Tent');
  await page.getByRole('radio', { name: /^חסר/ }).click();
  const sent = claimsSent(page);
  const said = page.getByRole('status').filter({ hasText: 'אצלך' });

  const plus = page.locator('#item-plus');
  await plus.click();
  await expect(plus).toHaveAttribute('aria-expanded', 'true');
  await expect(page.locator('#take-1')).toBeFocused();
  await expect(page.getByRole('group', { name: 'כמה להביא?' }).getByRole('button')).toHaveText([
    '1',
    '2',
    'הכול (4)',
  ]);
  await page.locator('#take-4').click();
  await expect(plus).toHaveCount(0);
  await expect(said).toContainText('Chairs');
  await page.locator('#toast-action').click();
  await expect(plus).toHaveAttribute('aria-expanded', 'false');
  await expect(page.getByText('בוטל', { exact: true })).toBeVisible();
  await expect.poll(() => sent).toEqual([4, 0]);

  // Taken again another way, on the item's sheet: the undo of the first would take that back too.
  await plus.click();
  await page.locator('#take-2').click();
  await expect(page.locator('#toast-action')).toBeVisible();
  // Past the moment in which a row ignores the second tap of a double tap.
  await page.waitForTimeout(500);
  await page.getByRole('button', { name: /^Chairs/ }).click();
  await page.getByRole('checkbox', { name: /אני/ }).click();
  await expect(page.locator('#toast-action')).toHaveCount(0, { timeout: 2_000 });
  await page.getByRole('button', { name: 'סגירה' }).click();

  // One of a kind leaves the list as well.
  await page.locator('#item-claim').click();
  await expect(page.locator('#item-claim')).toHaveCount(0);
  await expect(said).toContainText('Tent');
  await page.locator('#toast-action').click();
  await expect(page.locator('#item-claim')).toBeVisible();
  await expect.poll(() => sent).toEqual([4, 0, 2, 0, 1, 0]);
});

/** Adds chairs to the open list and takes two, which offers the undo. */
async function takeTwo(page: Page) {
  await page.locator('#trip-add').click();
  await page.locator('#item-form-name').fill('Chairs');
  await page.getByRole('radio', { name: /^כמות/ }).click();
  await page.locator('#item-form-save').click();
  await page.locator('#item-plus').click();
  await page.locator('#take-2').click();
  await expect(page.locator('#toast-action')).toBeVisible();
}

// Well inside the 6 seconds it stays up by itself.
const undoGone = (page: Page) =>
  expect(page.locator('#toast-action')).toHaveCount(0, { timeout: 2_000 });

test('the undo goes once what was taken is packed', async ({ page }) => {
  await signIn(page, 'Dana');
  await newTrip(page);
  await takeTwo(page);
  await page.locator('#item-pack').click();
  await undoGone(page);
});

test('the undo goes once what was taken joins a shopping run', async ({ page }) => {
  await signIn(page, 'Dana');
  await newTrip(page);
  await page.locator('#trip-tab-buy').click();
  await addItem(page, 'Milk');
  await page.getByRole('radio', { name: /^חסר/ }).click();
  await page.locator('#item-claim').click();
  await expect(page.locator('#toast-action')).toBeVisible();
  await page.locator('#shop-start').click();
  await page.locator('#shop-start-save').click();
  await undoGone(page);
});

test('the add button makes room for the numbers, and a double tap opens nothing', async ({
  page,
}) => {
  await signIn(page, 'Dana');
  await newTrip(page);
  for (const name of ['Chairs', 'Mats']) {
    await page.locator('#trip-add').click();
    await page.locator('#item-form-name').fill(name);
    await page.getByRole('radio', { name: /^כמות/ }).click();
    await page.locator('#item-form-save').click();
  }
  await page.getByRole('radio', { name: /^חסר/ }).click();
  const plus = page.locator('#item-plus').first();
  await expect(page.locator('#trip-add')).toBeVisible();
  await plus.click();
  await expect(page.locator('#trip-add')).toHaveCount(0);
  await plus.click();
  await expect(page.locator('#trip-add')).toBeVisible();

  await plus.click();
  // The strip closes on the first tap, and the next row moves up under the second.
  const one = (await page.locator('#take-1').boundingBox())!;
  await page.mouse.dblclick(one.x + one.width / 2, one.y + one.height / 2, { delay: 50 });
  await expect(page.locator('#toast-action')).toBeVisible();
  await expect(page).not.toHaveURL(/items/);
});
