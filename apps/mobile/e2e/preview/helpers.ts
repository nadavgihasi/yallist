import { expect, type Locator, type Page, type Response } from '@playwright/test';

/** A new guest from a clean context, on the empty home screen. */
export async function signIn(page: Page, name: string) {
  await page.goto('./');
  await page.locator('#login-guest').click();
  await page.locator('#login-name').fill(name);
  await page.locator('#login-start').click();
  // The first requests after a deploy wake the Lambda and the database.
  await expect(page.locator('#home-new-trip')).toBeVisible({ timeout: 30_000 });
}

/** The date (YYYY-MM-DD) in the test's own time zone, `days` from today. */
export function dateIn(days: number) {
  const date = new Date();
  date.setDate(date.getDate() + days);
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

/** From home: a blank trip, ending on its screen. `startsOn`: otherwise the form's own date. */
export async function newTrip(page: Page, name = 'E2E trip', startsOn?: string) {
  await page.locator('#home-new-trip').click();
  await page.locator('#new-trip-template-blank').click();
  await page.locator('#new-trip-name').fill(name);
  if (startsOn) {
    const dates = page.locator('input[type=date]').filter({ visible: true });
    await dates.nth(0).fill(startsOn);
  }
  await page.locator('#new-trip-create').click();
  await expect(page.locator('#trip-title')).toHaveText(name);
}

/** On the trip screen: the list, on one of its views. */
export async function openList(
  page: Page,
  segment: 'missing' | 'bring' | 'buy' | 'mine' = 'bring',
) {
  // Going again keeps the old trip mounted under the new one.
  await page.locator('#trip-tab-list').filter({ visible: true }).click();
  await page.locator(`#trip-tab-${segment}`).filter({ visible: true }).click();
  // The address too, for a reload right after it.
  await expect(page).toHaveURL(
    segment === 'buy'
      ? /tab=buy/
      : segment === 'bring'
        ? /tab=bring(?!.*part=)/
        : new RegExp(`part=${segment}`),
  );
}

/** On the list: what is behind its three dots. */
export const openMenu = (page: Page) =>
  page.locator('#list-menu').filter({ visible: true }).click();

/** On the list: whether its menu offers to split what's missing. Leaves the menu closed. */
export async function offersSplit(page: Page) {
  await openMenu(page);
  await expect(page.locator('#category-new')).toBeVisible();
  const offered = (await page.locator('#split-open').count()) > 0;
  await openMenu(page);
  return offered;
}

/** On the trip screen: the trip's own place, with its plan. */
export async function openTrip(page: Page) {
  await page.locator('#trip-tab-trip').filter({ visible: true }).click();
  // The address too, for a reload right after it.
  await expect(page).not.toHaveURL(/[?&]tab=/);
}

/** On the trip screen: adds an item to the list that is open, or to what we bring. */
export async function addItem(page: Page, name: string) {
  // The list's own button: money has one of its own.
  const list = page.locator('#trip-tab-list');
  await expect(list).toBeVisible();
  if ((await list.getAttribute('aria-selected')) !== 'true') await openList(page);
  await page.locator('#trip-add').click();
  await page.locator('#item-form-name').fill(name);
  await page.locator('#item-form-save').click();
  // The row shows at once: the sheet closes only when the API has it.
  await expect(page.locator('#item-form-name')).toHaveCount(0);
  await expect(page.getByText(name, { exact: true }).filter({ visible: true })).toBeVisible();
}

/** A JPEG of the given size, drawn in the page: say a phone photo, larger than the app uploads. */
export async function photo(page: Page, width: number, height: number) {
  const base64 = await page.evaluate(
    ({ w, h }) => {
      const canvas = document.createElement('canvas');
      canvas.width = w;
      canvas.height = h;
      const ctx = canvas.getContext('2d')!;
      const gradient = ctx.createLinearGradient(0, 0, w, h);
      gradient.addColorStop(0, '#1f7a5c');
      gradient.addColorStop(1, '#f2c14e');
      ctx.fillStyle = gradient;
      ctx.fillRect(0, 0, w, h);
      return canvas.toDataURL('image/jpeg', 0.9).split(',')[1]!;
    },
    { w: width, h: height },
  );
  return { name: 'photo.jpg', mimeType: 'image/jpeg', buffer: Buffer.from(base64, 'base64') };
}

/**
 * Clicks `button`, which opens the browser's file picker (expo-image-picker's
 * `<input type="file">`), and picks `file` in it, as a person would.
 */
export async function pickFile(button: Locator, file: Awaited<ReturnType<typeof photo>>) {
  const chooser = button.page().waitForEvent('filechooser');
  await button.click();
  await (await chooser).setFiles(file);
}

const BUCKET = /^https:\/\/[^/]+\.s3\.[^/]+\.amazonaws\.com\//;

/** The upload to the photos bucket: a presigned POST from the page, allowed by the bucket's CORS. */
export const isBucketUpload = (r: Response) =>
  r.request().method() === 'POST' && BUCKET.test(r.url());

/** A photo under `prefix` the page loads from the bucket through a presigned GET. */
export const isBucketGet = (prefix: string) => (r: Response) =>
  r.request().method() === 'GET' &&
  BUCKET.test(r.url()) &&
  new URL(r.url()).pathname.startsWith(`/${prefix}`) &&
  r.url().includes('X-Amz-Signature=');
