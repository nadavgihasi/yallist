import { expect, test, type Page } from '@playwright/test';

import { newTrip, signIn } from './helpers';

/** What the page handed to the system's share sheet: one line per file. */
const shared = (page: Page) =>
  page.evaluate(() => (window as unknown as { shared: string[] }).shared);

/** Stands in for the share sheet, which headless Chromium doesn't have. */
const stubShare = (page: Page, closes: boolean) =>
  page.addInitScript((refuse) => {
    const files: string[] = [];
    Object.assign(window, { shared: files });
    navigator.canShare = () => true;
    navigator.share = async (data) => {
      // As a browser does when the tap is too old by the time the picture is ready.
      if (!navigator.userActivation.isActive) throw new DOMException('', 'NotAllowedError');
      const extra = Object.keys(data ?? {}).join();
      for (const f of data?.files ?? []) {
        const image = await createImageBitmap(f);
        const { width, height } = image;
        const ctx = new OffscreenCanvas(width, height).getContext('2d')!;
        ctx.drawImage(image, 0, 0);
        const at = (x: number, y: number) => ctx.getImageData(x, y, 1, 1).data.join();
        // The cover is there: its sky and its ground aren't the paper under the text.
        const art = [at(20, 20), at(20, 900)].every((c) => c !== at(20, 1800)) ? 'art' : 'blank';
        files.push(`${extra} ${f.type} ${width}x${height} ${art}`);
      }
      if (refuse) throw new DOMException('', 'AbortError');
    };
  }, closes);

async function openPicture(page: Page) {
  await signIn(page, 'Dana');
  await newTrip(page, 'Galilee weekend');
  await page.locator('#trip-invite').click();
  await page.locator('#invite-picture').click();
  await expect(page.locator('#picture-preview')).toBeVisible();
}

test('the trip is a picture to share, with nothing beside it', async ({ page }) => {
  await stubShare(page, false);
  await openPicture(page);
  await expect(page.locator('#picture-preview')).toHaveAttribute(
    'aria-label',
    /^יוצאים!, Galilee weekend, .*משתתף אחד$/,
  );
  await page.locator('#picture-share').click();
  await expect.poll(() => shared(page)).toEqual(['files image/png 1080x1920 art']);
  await expect(page.getByText('התמונה נשמרה בהורדות')).toHaveCount(0);
});

test('closing the share sheet says nothing and saves nothing', async ({ page }) => {
  await stubShare(page, true);
  await openPicture(page);
  let downloads = 0;
  page.on('download', () => downloads++);
  await page.locator('#picture-share').click();
  await expect.poll(async () => (await shared(page)).length).toBe(1);
  await expect(page.locator('#picture-share')).toBeEnabled();
  await expect(page.getByRole('status').filter({ hasText: /\S/ })).toHaveCount(0);
  expect(downloads).toBe(0);
});

test('where files cannot be shared, it is saved', async ({ page }) => {
  await page.addInitScript(() => {
    navigator.canShare = () => false;
  });
  await openPicture(page);
  const download = page.waitForEvent('download');
  await page.locator('#picture-share').click();
  expect((await download).suggestedFilename()).toBe('trip.png');
  await expect(page.getByText('התמונה נשמרה בהורדות')).toBeVisible();
});
