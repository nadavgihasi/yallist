import { expect, test, type Page } from '@playwright/test';

import { addItem, newTrip, signIn, openList } from './helpers';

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
  await openList(page);
  await page.locator('#trip-add').click();
  await page.locator('#item-form-name').fill('Chairs');
  // Four, unless changed.
  await page.getByRole('radio', { name: /^כמות/ }).click();
  await page.locator('#item-form-save').click();
  await addItem(page, 'Tent');
  await page.getByRole('radio', { name: /^חסר/ }).click();
  const sent = claimsSent(page);
  const said = page.getByRole('status').filter({ hasText: 'אצלך' });

  const take = page.locator('#item-take');
  await take.click();
  await expect(take).toHaveAttribute('aria-expanded', 'true');
  await expect(page.locator('#take-1')).toBeFocused();
  await expect(page.getByRole('group', { name: 'כמה להביא?' }).getByRole('button')).toHaveText([
    '1',
    '2',
    'הכול (4)',
  ]);
  await page.locator('#take-4').click();
  await expect(take).toHaveCount(0);
  await expect(said).toContainText('Chairs');
  await page.locator('#toast-action').click();
  await expect(take).toHaveAttribute('aria-expanded', 'false');
  await expect(page.getByText('בוטל', { exact: true })).toBeVisible();
  await expect.poll(() => sent).toEqual([4, 0]);
  // Past the moment in which the control ignores the rest of a double tap.
  await page.waitForTimeout(500);

  // Taken again another way, on the item's sheet: the undo of the first would take that back too.
  await take.click();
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
  await page.locator('#item-take').click();
  await page.locator('#take-2').click();
  await expect(page.locator('#toast-action')).toBeVisible();
}

// Well inside the 6 seconds it stays up by itself.
const undoGone = (page: Page) =>
  expect(page.locator('#toast-action')).toHaveCount(0, { timeout: 2_000 });

test('the undo goes once what was taken is packed', async ({ page }) => {
  await signIn(page, 'Dana');
  await newTrip(page);
  await openList(page);
  await takeTwo(page);
  await page.locator('#item-pack').click();
  await undoGone(page);
});

test('the undo goes once what was taken joins a shopping run', async ({ page }) => {
  await signIn(page, 'Dana');
  await newTrip(page);
  await openList(page, 'buy');
  await addItem(page, 'Milk');
  await page.getByRole('radio', { name: /^חסר/ }).click();
  await page.locator('#item-claim').click();
  await expect(page.locator('#toast-action')).toBeVisible();
  await page.locator('#shop-start').click();
  await page.locator('#shop-start-save').click();
  await undoGone(page);
});

test('the add button stays while the numbers are open, and a double tap takes one', async ({
  page,
}) => {
  await signIn(page, 'Dana');
  await newTrip(page);
  await openList(page);
  for (const name of ['Chairs', 'Mats']) {
    await page.locator('#trip-add').click();
    await page.locator('#item-form-name').fill(name);
    await page.getByRole('radio', { name: /^כמות/ }).click();
    await page.locator('#item-form-save').click();
  }
  await page.getByRole('radio', { name: /^חסר/ }).click();
  const take = page.locator('#item-take').first();
  await expect(page.locator('#trip-add')).toBeVisible();
  await take.click();
  await expect(page.locator('#trip-add')).toBeVisible();
  await take.click();

  await take.click();
  // The strip closes on the first tap, and the next row moves up under the second.
  const one = (await page.locator('#take-1').boundingBox())!;
  await page.mouse.dblclick(one.x + one.width / 2, one.y + one.height / 2, { delay: 50 });
  await expect(page.locator('#toast-action')).toBeVisible();
  await expect(page).not.toHaveURL(/items/);
});

test('one tap takes the last two, and the stepper comes after it', async ({ page }) => {
  await signIn(page, 'Dana');
  await newTrip(page);
  await openList(page);
  await page.locator('#trip-add').click();
  await page.locator('#item-form-name').fill('Tents');
  await page.getByRole('radio', { name: /^כמות/ }).click();
  // Two, down from four.
  const less = page.getByRole('button', { name: 'אחד פחות', exact: true });
  await less.click();
  await less.click();
  await page.locator('#item-form-save').click();
  const sent = claimsSent(page);

  const take = page.getByRole('button', { name: 'אני אביא: Tents' });
  const minus = page.getByRole('button', { name: 'אחד פחות' });
  await expect(minus).toHaveCount(0);
  await take.click();
  await expect(page.locator('#take-1')).toHaveCount(0);
  await expect(page.getByRole('status').filter({ hasText: 'אצלך' })).toContainText('Tents');
  await expect(take).toHaveCount(0);
  await expect(minus).toBeFocused();
  // Past the moment in which the control ignores the rest of a double tap.
  await page.waitForTimeout(500);
  await minus.click();
  await minus.click();
  // Down to none, the button is back and has the keyboard.
  await expect(take).toBeFocused();
  await expect(minus).toHaveCount(0);
  await expect.poll(() => sent).toEqual([2, 1, 0]);

  // A double tap where minus comes up under the finger takes them and leaves it at that.
  await page.waitForTimeout(500);
  const box = (await take.boundingBox())!;
  await page.mouse.dblclick(box.x + 22, box.y + box.height / 2, { delay: 50 });
  await expect(page.locator('#toast-action')).toBeVisible();
  await page.waitForTimeout(500);
  expect(sent).toEqual([2, 1, 0, 2]);
  // By the keyboard, on its sheet too, which swaps them a moment later.
  await page.getByRole('button', { name: /^Tents/ }).click();
  const sheet = page.getByRole('dialog');
  const inSheet = sheet.getByRole('button', { name: 'אחד פחות' });
  // An opening sheet takes the focus for itself.
  await inSheet.waitFor();
  await page.waitForTimeout(500);
  await inSheet.focus();
  await page.keyboard.press('Enter');
  // No hand is quicker than the screen, but this is.
  await expect(sheet.getByText('אצלך 1', { exact: true })).toBeVisible();
  await page.keyboard.press('Enter');
  await expect(sheet.locator('#item-take')).toBeFocused();
  await page.waitForTimeout(500);
  await page.keyboard.press('Enter');
  await expect(inSheet).toBeFocused();
  expect(sent.splice(4)).toEqual([1, 0, 2]);
  await page.getByRole('button', { name: 'סגירה' }).click();
  await expect(page).not.toHaveURL(/items/);
  await page.waitForTimeout(500);
  // One minus too many doesn't take them all again.
  const less2 = (await minus.boundingBox())!;
  for (let i = 0; i < 3; i++) {
    await page.mouse.click(less2.x + less2.width / 2, less2.y + less2.height / 2);
    // As quick as a finger is.
    await page.waitForTimeout(120);
  }
  await page.waitForTimeout(500);
  expect(sent).toEqual([2, 1, 0, 2, 1, 0]);
});

test('a double tap takes one item, not the next one that moves up', async ({ page }) => {
  await signIn(page, 'Dana');
  await newTrip(page);
  await openList(page);
  await addItem(page, 'Tent');
  await addItem(page, 'Stove');
  await page.getByRole('radio', { name: /^חסר/ }).click();
  const claims = page.locator('#item-claim');
  await expect(claims).toHaveCount(2);
  const sent = claimsSent(page);
  const box = (await claims.first().boundingBox())!;
  const [x, y] = [box.x + box.width / 2, box.y + box.height / 2];
  await page.mouse.click(x, y);
  // Once the row has left and the next one is there.
  await expect(claims).toHaveCount(1);
  await page.mouse.click(x, y);
  await page.waitForTimeout(500);
  expect(sent).toEqual([1]);
  await claims.click();
  await expect.poll(() => sent).toEqual([1, 1]);
});
