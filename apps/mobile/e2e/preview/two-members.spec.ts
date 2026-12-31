import { test as base, expect, type Page } from '@playwright/test';

import { addItem, newTrip, signIn } from './helpers';

// Two people on one trip, each in their own browser context (session), in one test: what Maestro
// can't drive, against what the local stack doesn't run (AppSync Events).

const API_URL = process.env.E2E_API_URL;
const REALTIME_HOST = process.env.E2E_REALTIME_HOST;

/** `page` is Dana's session; `noa` a second one, with its own video. */
const test = base.extend<{ noa: Page }>({
  noa: async ({ browser, viewport, baseURL }, provide, testInfo) => {
    const context = await browser.newContext({
      viewport,
      baseURL,
      recordVideo: { dir: testInfo.outputPath('noa'), size: viewport ?? undefined },
    });
    await provide(await context.newPage());
    await context.close();
  },
});
test.use({ permissions: ['clipboard-read', 'clipboard-write'] });

const sessionToken = (page: Page) =>
  page.evaluate(
    () => (JSON.parse(localStorage.getItem('yallist/session')!) as { token: string }).token,
  );

/** Does what claims, and waits for the API to have it. */
async function claimed(page: Page, tap: () => Promise<void>, times = 1) {
  let left = times;
  const saved = page.waitForResponse(
    (r) => r.request().method() === 'PUT' && r.url().endsWith('/claim') && --left === 0,
  );
  await tap();
  expect((await saved).ok()).toBe(true);
}

/**
 * Dana makes a trip with a Tent that needs her approval to join, and copies its invite link;
 * Noa opens it in her own session, sees Dana is in, and asks to join; Dana approves her. Ends
 * with Noa on the trip (past the "what will you bring" prompt) and Dana on its first tab.
 * `onTrip` runs once the trip exists, before anyone joins.
 */
async function join(dana: Page, noa: Page, onTrip?: (tripId: string) => Promise<void>) {
  await signIn(dana, 'Dana');
  await newTrip(dana);
  await addItem(dana, 'Tent');
  const tripUrl = dana.url();
  const tripId = new URL(tripUrl).pathname.split('/').at(-1)!;

  // The app has no switch for it yet, so through the API, from the page (CORS for a PATCH).
  const res = await dana.evaluate(
    async ([api, tripId, token]) =>
      (
        await fetch(`${api}/trips/${tripId}`, {
          method: 'PATCH',
          headers: { authorization: `Bearer ${token}`, 'content-type': 'application/json' },
          body: JSON.stringify({ requireApproval: true }),
        })
      ).status,
    [API_URL!, tripId, await sessionToken(dana)] as const,
  );
  expect(res).toBe(200);
  await onTrip?.(tripId);

  // The cover invites: the invite sheet shows the message with the link in it, and
  // copies the link alone too.
  await dana.locator('#trip-invite').click();
  await dana.locator('#invite-copy-link').click();
  const link = await dana.evaluate(() => navigator.clipboard.readText());
  await expect(dana.locator('#invite-message')).toContainText(link);
  await dana.keyboard.press('Escape');
  await dana.locator('#trip-tab-people').click();
  // Under the preview's base path, which the shared router's root doesn't serve.
  expect(link.startsWith(new URL('j/', process.env.E2E_WEB_URL).href)).toBe(true);

  await noa.goto(link);
  await expect(noa.getByRole('heading', { name: 'E2E trip' })).toBeVisible({ timeout: 30_000 });
  // Whose trip it is, before joining: names (and initials), nothing else.
  await expect(noa.locator('#join-members')).toContainText('Dana כבר בטיול');
  await noa.locator('#join-name').fill('Noa');
  await noa.locator('#join-submit').click();
  await expect(noa.locator('#join-check')).toBeVisible();

  // Dana sees the request once her trip refetches: on a reload, after its 10 s staleTime.
  await expect(async () => {
    await dana.reload();
    await expect(dana.locator('#people-approve')).toBeVisible({ timeout: 5_000 });
  }).toPass({ timeout: 45_000 });
  // The button hides at once, before the API has the approval: wait for its answer, or Noa's
  // check can reach the API first (and find her still waiting).
  const approved = dana.waitForResponse(
    (r) => r.request().method() === 'POST' && r.url().endsWith('/approve'),
  );
  await dana.locator('#people-approve').click();
  expect((await approved).ok()).toBe(true);
  await expect(dana.locator('#people-approve')).toBeHidden();
  await noa.locator('#join-check').click();
  await expect(noa.locator('#trip-title')).toHaveText('E2E trip');
  // Once in, asked once who comes with her and what she'll bring: the Tent has no one yet. The
  // plan card's ride row offers nothing of the kind until the welcome card is dismissed.
  await expect(noa.locator('#joined-pick')).toBeVisible();
  await expect(noa.locator('#joined-companions-add')).toBeVisible();
  await expect(noa.locator('#rides-companions-add')).toHaveCount(0);
  await noa.locator('#joined-later').click();
  await expect(noa.locator('#joined-pick')).toBeHidden();
  await expect(noa.locator('#joined-companions-add')).toHaveCount(0);
  await noa.locator('#plan-ride').click();
  await expect(noa.locator('#rides-companions-add')).toBeVisible();
  await noa.locator('#plan-ride').click();
  await expect(noa.locator('#rides-companions-add')).toHaveCount(0);
  // Off the manage tab: the cover and the cards are on the first one.
  await dana.locator('#trip-tab-bring').click();
  return tripId;
}

test.skip(!API_URL, 'E2E_API_URL (the preview stage output `api`) not set');

test('join through an invite link; the plan card then points at what is missing', async ({
  page: dana,
  noa,
}) => {
  await join(dana, noa);
  // Only organizers are asked to add a meetup point.
  await expect(noa.locator('#trip-bar-add-meetup')).toHaveCount(0);
  // The plan card opens the missing list.
  await dana.locator('#trip-hero-missing').click();
  await expect(dana.getByText('Tent', { exact: true }).filter({ visible: true })).toBeVisible();
  await expect(dana.locator('#item-claim')).toBeVisible();
});

test('a claim reaches the other member over AppSync Events', async ({ page: dana, noa }) => {
  test.skip(!REALTIME_HOST, 'E2E_REALTIME_HOST (the preview stage output `realtime`) not set');
  // Dana's session subscribes to the trip's channel, as the app would: a WebSocket from the
  // site's origin, with her session token for the realtime authorizer. From a tab of its own,
  // which her reloads while joining don't close, and from the start: AppSync can drop events for
  // a few seconds after confirming a subscription (src/lib/realtime.ts), and joining takes longer.
  const listener = await dana.context().newPage();
  const tripId = await join(dana, noa, async (tripId) => {
    await listener.goto('./');
    await listener.evaluate(
      async ([httpHost, tripId, token]) => {
        const auth = { host: httpHost, Authorization: token };
        const header = btoa(JSON.stringify(auth))
          .replace(/\+/g, '-')
          .replace(/\//g, '_')
          .replace(/=+$/, '');
        const ws = new WebSocket(
          `wss://${httpHost.replace('appsync-api', 'appsync-realtime-api')}/event/realtime`,
          ['aws-appsync-event-ws', `header-${header}`],
        );
        const events: string[] = [];
        Object.assign(window, { realtimeEvents: events });
        await new Promise<void>((resolve, reject) => {
          ws.onopen = () => ws.send(JSON.stringify({ type: 'connection_init' }));
          ws.onerror = () => reject(new Error('WebSocket failed'));
          ws.onmessage = ({ data }) => {
            const message = JSON.parse(data as string) as { type: string; event?: string };
            if (message.type === 'connection_ack') {
              const channel = `/trips/${tripId}`;
              const id = crypto.randomUUID();
              ws.send(JSON.stringify({ type: 'subscribe', id, channel, authorization: auth }));
            } else if (message.type === 'subscribe_success') resolve();
            else if (message.type === 'data') events.push(message.event!);
            else if (message.type.endsWith('error')) reject(new Error(String(data)));
          };
        });
      },
      [REALTIME_HOST!, tripId, await sessionToken(dana)] as const,
    );
  });
  await dana.locator('#trip-tab-bring').click();
  const events = () =>
    listener.evaluate(() => (window as unknown as { realtimeEvents: string[] }).realtimeEvents);
  const before = (await events()).length;

  await noa.locator('#item-claim').click();
  await expect(noa.locator('#item-release')).toBeVisible();
  // Marked with Noa's app session (her client skips its own echo), and nothing about her.
  await expect
    .poll(async () => (await events()).slice(before).map((e) => JSON.parse(e) as object))
    .toContainEqual({ type: 'changed', tripId, client: expect.stringMatching(/^[0-9a-z]{20}$/) });

  // The app subscribes too (src/lib/realtime.ts), so Dana's list shows the claim without a reload.
  await expect(dana.locator('#item-claim')).toBeHidden({ timeout: 10_000 });
});

test('packing reaches the other member, who cannot toggle it', async ({ page: dana, noa }) => {
  test.skip(!REALTIME_HOST, 'E2E_REALTIME_HOST (the preview stage output `realtime`) not set');
  await join(dana, noa);
  await dana.locator('#trip-tab-bring').click();
  await expect(dana.locator('#bring-packed')).toHaveText('0 ארוזים');

  await noa.locator('#item-claim').click();
  await noa.locator('#item-pack').click();
  await expect(noa.locator('#item-unpack')).toBeVisible();

  // Over AppSync Events: no reload. Noa's claim isn't Dana's to pack, so she gets no toggle.
  await expect(dana.locator('#bring-packed')).toHaveText('ארוז 1', { timeout: 10_000 });
  await expect(dana.locator('#item-pack, #item-unpack')).toHaveCount(0);
});

test('deleting a trip sends the other member home', async ({ page: dana, noa }) => {
  test.skip(!REALTIME_HOST, 'E2E_REALTIME_HOST (the preview stage output `realtime`) not set');
  await join(dana, noa);
  await dana.locator('#trip-tab-people').click();
  await dana.locator('#trip-delete').click();
  await dana.locator('#trip-delete-name').fill('E2E trip');
  await dana.locator('#trip-delete-confirm').click();
  await expect(dana.locator('#home-new-trip')).toBeVisible();

  // Noa still had it open: its realtime event refetches it, and the 404 takes her home.
  await expect(noa.getByText('הטיול נמחק או שכבר אין לך גישה אליו')).toBeVisible();
  await expect(noa.locator('#home-new-trip')).toBeVisible();
  await expect(noa.locator('#trip-title')).toBeHidden();
});

test('the open money history shows the other member’s change', async ({ page: dana, noa }) => {
  test.skip(!REALTIME_HOST, 'E2E_REALTIME_HOST (the preview stage output `realtime`) not set');
  await join(dana, noa);
  await dana.locator('#trip-tab-money').click();
  await dana.locator('#money-history-link').click();
  await expect(dana.getByText('עוד אין היסטוריה')).toBeVisible();

  await noa.locator('#trip-tab-money').click();
  await noa.locator('#trip-add').click();
  await noa.locator('#expense-amount').fill('100');
  await noa.locator('#expense-what').fill('Gas');
  await noa.locator('#expense-save').click();

  // Over AppSync Events: no reload, and the sheet stays open.
  await expect(dana.locator('#money-history-row')).toContainText('Gas', { timeout: 10_000 });
});

test('anyone records a payment, it counts at once, and the payer can delete it', async ({
  page: dana,
  noa,
}) => {
  await join(dana, noa);
  // Dana pays ₪100 for the two of them: Noa owes her ₪50.
  await dana.locator('#trip-tab-money').click();
  await dana.locator('#trip-add').click();
  await dana.locator('#expense-amount').fill('100');
  await dana.locator('#expense-what').fill('Gas');
  await dana.locator('#expense-save').click();
  await expect(dana.getByText('Gas')).toBeVisible();
  await dana.locator('#money-part-settle').click();
  // Mine: in the card at the top, not in the list of everyone else's.
  const received = dana.locator('[id^="received-"]');
  await expect(received).toHaveCount(1);
  await expect(dana.locator('#transfer')).toHaveCount(0);

  // Dana, the receiver, records it: nobody confirms it, and nothing is left to settle. The toast
  // offers to take it back.
  await received.click();
  await expect(dana.getByText('ביטול', { exact: true })).toBeVisible();
  await expect(dana.getByText('אין העברות פתוחות')).toBeVisible();
  await expect(dana.locator('#payment-row')).toContainText('נרשם על ידך');

  // Noa sees it as recorded by Dana, and as the payer may delete it.
  await noa.goto(dana.url());
  await expect(noa.locator('#payments-toggle')).toBeVisible({ timeout: 15_000 });
  await noa.locator('#payments-toggle').click();
  await expect(noa.locator('#payment-row')).toContainText('נרשם ע״י Dana');
  await noa.locator('#payment-row').click();
  await noa.locator('#payment-delete').click();
  await noa.locator('#payment-delete-confirm').click();
  await expect(noa.locator('#payment-row')).toHaveCount(0);
  // She owes Dana again: her pay row is back in the top card.
  await expect(noa.getByText('להעביר לDana')).toBeVisible();
});

test('a meal reaches the others, who can cook it, and leaves with them on the page', async ({
  page: dana,
  noa,
}) => {
  test.skip(!REALTIME_HOST, 'E2E_REALTIME_HOST (the preview stage output `realtime`) not set');
  await join(dana, noa);
  await dana.locator('#meals-card').click();
  await dana.locator('[id^="meal-slot-"][id$="-dinner"]').first().click();
  await dana.locator('#meal-name').fill('פויקה');
  await dana.locator('#meal-save').click();
  await expect(dana.locator('[id^="meal-row-"]')).toHaveCount(1);

  // Over AppSync Events: no reload.
  await expect(noa.locator('#meals-status')).toHaveText('ארוחה אחת · מחכה למבשלים', {
    timeout: 10_000,
  });
  await noa.locator('#meals-card').click();
  await noa.locator('[id^="meal-cook-"]').click();
  await expect(noa.locator('[id^="meal-cook-"]')).toHaveAttribute('aria-pressed', 'true');
  await expect(dana.locator('[id^="meal-who-"]')).toBeVisible({ timeout: 10_000 });

  // An ingredient typed on the meal reaches the other member, on the meal and its sheet.
  await dana.locator('[id^="meal-ingredients-"]').click();
  await dana.locator('#ingredient-input').fill('תפוחי אדמה');
  await dana.locator('#ingredient-input').press('Enter');
  await expect(dana.locator('#ingredient-input')).toBeFocused();
  await dana.locator('#sheet-close').click();
  await expect(noa.locator('[id^="meal-ingredients-"]')).toContainText('מצרך אחד · חסר', {
    timeout: 10_000,
  });
  await noa.locator('[id^="meal-ingredients-"]').click();
  await expect(noa.getByText('תפוחי אדמה').last()).toBeVisible();
  await noa.locator('#sheet-close').click();

  // Deleted while Noa has it open: her sheet closes with it.
  await noa.locator('[id^="meal-row-"]').click();
  await expect(noa.locator('#meal-save')).toBeVisible();
  await dana.locator('[id^="meal-row-"]').click();
  await dana.locator('#meal-delete').click();
  await dana.locator('#meal-delete-confirm').click();
  await expect(noa.locator('#meal-save')).toHaveCount(0, { timeout: 10_000 });
  await expect(noa.locator('[id^="meal-row-"]')).toHaveCount(0);

  // Back returns to the trip as she left it, its view included.
  const trip = noa.url().replace(/\/meals.*/, '');
  await noa.goto(`${trip}?tab=bring&part=mine`);
  await noa.locator('#meals-card').click();
  await noa.locator('#meals-back').click();
  await expect(noa).toHaveURL(/part=mine/);
});

test('a meal deleted under an open ingredient closes its sheet only once that one closes', async ({
  page: dana,
  noa,
}) => {
  test.skip(!REALTIME_HOST, 'E2E_REALTIME_HOST (the preview stage output `realtime`) not set');
  await join(dana, noa);
  await dana.locator('#meals-card').click();
  await dana.locator('[id^="meal-slot-"][id$="-dinner"]').first().click();
  await dana.locator('#meal-name').fill('פויקה');
  await dana.locator('#meal-save').click();
  await dana.locator('[id^="meal-ingredients-"]').click();
  await dana.locator('#ingredient-input').fill('תפוחי אדמה');
  await dana.locator('#ingredient-input').press('Enter');
  await dana.locator('#sheet-close').click();

  await noa.locator('#meals-card').click();
  await noa.locator('[id^="meal-ingredients-"]').click();
  await noa.getByText('תפוחי אדמה').last().click();
  await expect(noa.locator('#item-meal-open')).toBeVisible();
  await dana.locator('[id^="meal-row-"]').click();
  await dana.locator('#meal-delete').click();
  await dana.locator('#meal-delete-confirm').click();

  // The item stays, without the meal, and its sheet stays open.
  await expect(noa.locator('#item-meal-open')).toHaveCount(0, { timeout: 10_000 });
  await noa.locator('#sheet-close').last().click();
  await expect(noa.locator('#sheet-close')).toHaveCount(0);
  await expect(noa).toHaveURL(/\/meals$/);
});

test('a seat in a car reaches the driver, and deleting the car frees it', async ({
  page: dana,
  noa,
}) => {
  test.skip(!REALTIME_HOST, 'E2E_REALTIME_HOST (the preview stage output `realtime`) not set');
  await join(dana, noa);
  await dana.locator('#rides-offer').click();
  // One seat: from the three a new car starts with.
  await dana.locator('#car-seats-minus').click();
  await dana.locator('#car-seats-minus').click();
  await dana.locator('#car-save').click();
  await expect(dana.locator('#plan-ride')).toContainText('מקום פנוי אחד');

  // Noa brings someone: one seat is too few for both, until Dana offers two.
  await noa.locator('#plan-ride').click();
  await noa.locator('#rides-companions-add').click();
  await expect(noa.locator('[id^="rides-noroom-"]')).toBeVisible();
  // The trip now counts people, over AppSync Events for Dana.
  await expect(dana.locator('#trip-caption')).toContainText('3 אנשים', { timeout: 10_000 });
  await dana.locator('#plan-ride').click();
  await dana.locator('#rides-edit').click();
  await dana.locator('#car-seats-plus').click();
  await dana.locator('#car-save').click();
  await noa.locator('[id^="rides-join-"]').click();
  await expect(noa.locator('[id^="rides-leave-"]')).toBeVisible();

  // Over AppSync Events: no reload.
  await expect(dana.locator('#plan-ride')).toContainText('Noa', { timeout: 10_000 });

  await dana.locator('#rides-edit').click();
  await dana.locator('#car-delete').click();
  await dana.locator('#car-delete-confirm').click();
  await expect(noa.locator('#plan-ride')).toContainText('באים עם רכב? מציעים מקומות', {
    timeout: 10_000,
  });
  await expect(noa.locator('[id^="rides-leave-"]')).toHaveCount(0);
  await expect(noa.locator('#rides-companions-count')).toHaveText('1');

  // The manage tab holds the same number; back at 0 its stepper stays.
  await noa.locator('#trip-tab-people').click();
  await expect(noa.locator('#people-companions-count')).toHaveText('1');
  await noa.locator('#people-companions-minus').click();
  await expect(noa.locator('#people-companions-count')).toHaveText('0');
  // The head count is on the first tab only.
  await noa.locator('#trip-tab-bring').click();
  await expect(noa.locator('#trip-caption')).toContainText('2 משתתפים');
});

test('an organizer splits the trip by how many people each one brings', async ({
  page: dana,
  noa,
}) => {
  test.skip(!REALTIME_HOST, 'E2E_REALTIME_HOST (the preview stage output `realtime`) not set');
  await join(dana, noa);
  await noa.locator('#plan-ride').click();
  await noa.locator('#rides-companions-add').click();
  await expect(dana.locator('#trip-caption')).toContainText('3 אנשים', { timeout: 10_000 });

  /** Taps Dana's switch, and waits for the API to have it. */
  const toggle = async () => {
    await dana.locator('#trip-tab-people').click();
    const saved = dana.waitForResponse((r) => r.request().method() === 'PATCH');
    await dana.locator('#people-split-switch').click();
    expect((await saved).ok()).toBe(true);
  };
  await toggle();
  await noa.locator('#trip-tab-people').click();
  await expect(noa.locator('#people-split-note')).toBeVisible({ timeout: 10_000 });

  // ₪90 between the two: Noa weighs 2, so ₪60 is hers.
  await dana.locator('#trip-tab-money').click();
  await dana.locator('#trip-add').click();
  await dana.locator('#expense-amount').fill('90');
  await dana.locator('#expense-what').fill('Gas');
  const extra = dana.locator('[id^="weight-extra-"]');
  await expect(extra).toHaveCount(1);
  const noaId = (await extra.getAttribute('id'))!.replace('weight-extra-', '');
  await expect(dana.locator(`#weight-${noaId}`)).toHaveText('2');
  await dana.locator('#expense-save').click();
  await expect(dana.getByText('Gas')).toBeVisible();
  const owes = async () => {
    await dana.locator('#trip-tab-money').click();
    await dana.locator('#money-part-settle').click();
    await expect(dana.locator(`#balance-${noaId}`)).toContainText('₪60');
  };
  await owes();

  // Neither her number nor the setting changes what was saved.
  await noa.locator('#people-companions-plus').click();
  await dana.locator('#trip-tab-bring').click();
  await expect(dana.locator('#trip-caption')).toContainText('4 אנשים', { timeout: 10_000 });
  await toggle();
  await expect(noa.locator('#people-split-note')).toBeHidden({ timeout: 10_000 });
  await owes();
});

test('an equal split that misses who someone brings offers to count them', async ({
  page: dana,
  noa,
}) => {
  await join(dana, noa);
  await noa.locator('#plan-ride').click();
  const counted = noa.waitForResponse((r) => r.url().endsWith('/rides/companions'));
  await noa.locator('#rides-companions-add').click();
  expect((await counted).ok()).toBe(true);

  const open = async (page: typeof dana) => {
    await page.reload();
    await page.locator('#trip-tab-money').click();
    await page.locator('#trip-add').click();
    await expect(page.locator('#people-offer')).toBeVisible();
  };
  const extra = '[id^="weight-extra-"]';

  // A member: for this expense alone.
  await open(noa);
  // Weights typed by hand before accepting don't count.
  await noa.locator('#expense-split-weights').click();
  await noa.locator('[id^="weight-more-"]').first().click();
  await noa.locator('#expense-split-equal').click();
  await noa.locator('#people-offer-accept').click();
  await expect(noa.locator(extra)).toHaveCount(1);
  await expect(noa.locator('#people-offer')).toBeHidden();
  await expect(noa.locator('#people-offer-done')).toBeVisible();
  await expect(noa.locator('#expense-split-why')).toBeVisible();
  await expect(noa.locator('#expense-weights-reset')).toHaveCount(0);
  await expect(noa.locator('#people-offer-trip')).toHaveCount(0);
  await noa.waitForTimeout(500);
  await noa.locator('#people-offer-undo').click();
  await expect(noa.locator(extra)).toHaveCount(0);
  // It states a fact, so taking it back leaves it there.
  await expect(noa.locator('#people-offer')).toBeVisible();

  // An organizer: this expense, then the trip, and back.
  await open(dana);
  const changes: unknown[] = [];
  dana.on('request', (r) => {
    if (r.method() === 'PATCH') changes.push(r.postDataJSON());
  });
  // A double tap counts once: the button to take it back comes up in the same place.
  await dana.locator('#people-offer-accept').dblclick();
  await expect(dana.locator('#people-offer-done')).toContainText('מתחלקים ל־3');
  await expect(dana.locator(extra)).toHaveCount(1);
  expect(changes).toEqual([]);
  // Longer than a double tap.
  await dana.waitForTimeout(500);
  await dana.locator('#people-offer-trip').click();
  await expect(dana.locator('#people-offer-done')).toContainText('מעכשיו הטיול לפי אנשים');
  await dana.waitForTimeout(500);
  await dana.locator('#people-offer-undo').click();
  await expect(dana.locator(extra)).toHaveCount(0);
  await expect(dana.locator('#people-offer')).toBeVisible();
  await expect.poll(() => changes).toEqual([{ splitByPeople: true }, { splitByPeople: false }]);

  await dana.waitForTimeout(500);
  // Saved in one tap from beside Save: Noa pays for two of the three.
  await dana.locator('#expense-amount').fill('90');
  await dana.locator('#expense-what').fill('Gas');
  await dana.locator('#people-offer-accept').click();
  const saved = dana.waitForRequest((r) => r.method() === 'POST' && r.url().endsWith('/expenses'));
  await dana.locator('#expense-save').click();
  const { weights } = (await saved).postDataJSON() as { weights: Record<string, number> };
  expect(Object.values(weights)).toEqual([2]);
});

test('going again offers the invite to the last group, and adds nobody by itself', async ({
  page: dana,
  noa,
}) => {
  const tripId = await join(dana, noa);
  // What each of them brings this time: Dana the Tent, Noa a second item.
  await dana.locator('#trip-tab-bring').click();
  await claimed(dana, () => dana.locator('#item-claim').click());
  await addItem(dana, 'Stove');
  await expect(async () => {
    await noa.reload();
    await expect(noa.getByText('Stove', { exact: true })).toBeVisible({ timeout: 5_000 });
  }).toPass({ timeout: 45_000 });
  await claimed(noa, () => noa.locator('#item-claim').click());
  await addItem(noa, 'Lamp');
  await claimed(noa, () => noa.locator('#item-claim').click());
  // Over: through the API, as a new trip's form takes no past dates.
  const res = await dana.evaluate(
    async ([api, tripId, token]) =>
      (
        await fetch(`${api}/trips/${tripId}`, {
          method: 'PATCH',
          headers: { authorization: `Bearer ${token}`, 'content-type': 'application/json' },
          body: JSON.stringify({ startsOn: '2025-01-10', endsOn: '2025-01-12' }),
        })
      ).status,
    [API_URL!, tripId, await sessionToken(dana)] as const,
  );
  expect(res).toBe(200);
  await dana.reload();
  await dana.locator('#trip-again').click();
  await dana.locator('#new-trip-create').click();

  await expect(dana.locator('#invite-last-group')).toContainText('Noa');
  await expect(dana.locator('#invite-message')).toContainText('יוצאים שוב!');
  await expect(dana.locator('#invite-whatsapp')).toBeVisible();
  await dana.locator('#invite-copy-link').click();
  const link = await dana.evaluate(() => navigator.clipboard.readText());

  await dana.locator('#sheet-close').click();
  // The lists came along.
  await expect(
    dana.getByText('Tent', { exact: true }).filter({ visible: true }).last(),
  ).toBeVisible();

  // What she brought last time, to take again: it stays hers, and isn't offered twice.
  await expect(dana.locator('#again-offer')).toContainText('Tent');
  await expect(dana.locator('#again-offer')).not.toContainText('Stove');
  await claimed(dana, () => dana.locator('#again-offer-accept').click());
  await expect(dana.locator('#again-offer-done')).toContainText('Tent');
  await dana.reload();
  await expect(dana.locator('#item-release')).toBeVisible();
  await expect(dana.locator('#again-offer, #again-offer-done')).toHaveCount(0);

  // Noa isn't in the new trip until she opens its link.
  await noa.goto(link);
  await expect(noa.locator('#join-members')).toContainText('Dana כבר בטיול', { timeout: 30_000 });
  await expect(noa.getByRole('button', { name: 'הצטרפות לטיול' })).toBeVisible();

  // Joined, she is offered only hers, takes it, and takes it back.
  await noa.getByRole('button', { name: 'הצטרפות לטיול' }).click();
  await noa.locator('#joined-later').click();
  await expect(noa.locator('#again-offer')).toContainText('Stove');
  await expect(noa.locator('#again-offer')).not.toContainText('Tent');
  await claimed(noa, () => noa.locator('#again-offer-accept').click(), 2);
  await expect(noa.locator('#again-offer-done')).toContainText('2 פריטים אצלך');
  await claimed(noa, () => noa.locator('#again-offer-undo').click(), 2);
  await expect(noa.locator('#again-offer')).toContainText('Stove');

  // Only one of the two, with no signal, and off to another tab: the other isn't offered again.
  await noa.context().setOffline(true);
  await noa.locator('#again-offer-pick').click();
  await noa.getByRole('checkbox', { name: 'Lamp' }).click();
  await noa.locator('#again-pick-save').click();
  await expect(noa.locator('#again-offer-done')).toContainText('Stove');
  await noa.locator('#trip-tab-money').click();
  await claimed(noa, () => noa.context().setOffline(false));
  await noa.locator('#trip-tab-bring').click();
  await expect(noa.locator('#item-release')).toBeVisible();
  await noa.locator('#trip-tab-money').click();
  await noa.locator('#trip-tab-bring').click();
  await expect(noa.locator('#item-release')).toBeVisible();
  await expect(noa.locator('#again-offer, #again-offer-done')).toHaveCount(0);
});

/** Three things to bring, two of them Dana's: one claim from covered. */
async function nearlyCovered(dana: Page, noa: Page) {
  await dana.locator('#trip-tab-bring').click();
  for (const name of ['Stove', 'Lamp']) await addItem(dana, name);
  // The Tent and the Stove: a claimed row has no button left.
  for (let i = 0; i < 2; i++) {
    await claimed(dana, () => dana.locator('#item-claim').first().click());
  }
  await expect(async () => {
    await noa.reload();
    await expect(noa.getByText('Lamp', { exact: true })).toBeVisible({ timeout: 5_000 });
  }).toPass({ timeout: 45_000 });
  await expect(noa.locator('#trip-hero-missing')).toBeVisible();
}

test('the last thing taken puts the postcard up once, for each of them', async ({
  page: dana,
  noa,
}) => {
  await join(dana, noa);
  await nearlyCovered(dana, noa);

  // Refused, as when someone else got there first: nothing to celebrate.
  // The answer is slow, so the wait that starts the postcard ends before it.
  await noa.route('**/claim', async (route) => {
    await new Promise((done) => setTimeout(done, 1500));
    await route.fulfill({ status: 409, json: {} });
  });
  let answered = false;
  const refused = noa
    .waitForResponse((r) => r.url().endsWith('/claim'))
    .then(() => (answered = true));
  await noa.locator('#item-claim').click();
  await expect(noa.locator('#covered-row-faces')).toBeVisible();
  await noa.waitForTimeout(1000);
  expect(answered).toBe(false);
  await expect(noa.locator('#covered-postcard')).toHaveCount(0);
  await refused;
  await expect(noa.locator('#trip-hero-missing')).toBeVisible();
  // Past the wait that would have started it.
  await noa.waitForTimeout(1500);
  await expect(noa.locator('#covered-postcard')).toHaveCount(0);
  await noa.unroute('**/claim');

  await claimed(noa, () => noa.locator('#item-claim').click());
  await expect(noa.locator('#covered-postcard')).toBeVisible();
  await expect(noa.locator('#plan-lists')).toHaveCount(0);
  await noa.locator('#trip-tab-money').click();
  await noa.locator('#trip-tab-bring').click();
  await expect(noa.locator('#covered-postcard')).toBeVisible();
  // The next visit has the row.
  await noa.reload();
  await expect(noa.locator('#covered-row-faces')).toBeVisible();
  await expect(noa.locator('#covered-postcard')).toHaveCount(0);

  // Dana gets hers when she next looks, finished at once with reduced motion.
  await dana.emulateMedia({ reducedMotion: 'reduce' });
  // Whether the postcard was ever drawn part way: with animation it is, for about a second.
  await dana.addInitScript(() => {
    const w = window as unknown as { faded: boolean };
    w.faded = false;
    const look = () => {
      const card = document.querySelector('#covered-postcard');
      const opacity = card ? Number(getComputedStyle(card).opacity) : 1;
      if (opacity > 0 && opacity < 1) w.faded = true;
      requestAnimationFrame(look);
    };
    look();
  });
  await dana.reload();
  await expect(dana.locator('#covered-postcard')).toHaveCSS('opacity', '1', { timeout: 15_000 });
  const started = await dana.evaluate(() => (window as unknown as { faded?: boolean }).faded);
  expect(started).toBe(false);
  await dana.evaluate(() => {
    window.open = (url) => {
      Object.assign(window, { opened: String(url) });
      return null;
    };
  });
  await dana.locator('#covered-share').click();
  const opened = await dana.evaluate(() => (window as unknown as { opened: string }).opened);
  const text = new URL(opened).searchParams.get('text')!;
  expect(text).toContain('3 מתוך 3 מסודרים');
  expect(text).toContain('Dana');
  expect(text).toContain('Noa');
  expect(text).toContain(new URL('j/', process.env.E2E_WEB_URL).href);
});

test('the postcard moves no row under a finger, and its toast goes when it stops being true', async ({
  page: dana,
  noa,
}) => {
  await join(dana, noa);
  await nearlyCovered(dana, noa);
  const lamp = noa.getByText('Lamp', { exact: true });
  const top = async () => (await lamp.boundingBox())!.y;

  // Scrolled a little, with the place for the postcard still on screen.
  await noa.mouse.move(195, 600);
  await noa.mouse.wheel(0, 60);
  await noa.waitForTimeout(500);
  const before = await top();
  await claimed(noa, () => noa.locator('#item-claim').click());
  await expect(noa.locator('#covered-postcard')).toBeInViewport({ ratio: 1 });
  expect(Math.abs((await top()) - before)).toBeLessThan(3);
  await claimed(noa, () => noa.locator('#item-release').click());
  await expect(noa.locator('#covered-postcard')).toHaveCount(0);
  expect(Math.abs((await top()) - before)).toBeLessThan(3);

  // Dana, scrolled down past it: a toast, until what she took is free again.
  await dana.reload();
  await expect(dana.locator('#trip-hero-missing')).toBeVisible();
  await dana.locator('#item-claim').scrollIntoViewIfNeeded();
  await dana.mouse.move(195, 600);
  await dana.mouse.wheel(0, 2000);
  await dana.waitForTimeout(500);
  await claimed(dana, () => dana.locator('#item-claim').click());
  const see = dana.getByRole('button', { name: 'לראות' });
  await expect(see).toBeVisible();
  await dana.locator('#item-release').first().click();
  await expect(see).toHaveCount(0, { timeout: 2_000 });
});

test('a claim that never left the phone puts no postcard up', async ({ page: dana, noa }) => {
  await join(dana, noa);
  await nearlyCovered(dana, noa);

  const context = noa.context();
  const url = noa.url();
  await context.setOffline(true);
  await noa.locator('#item-claim').click();
  await expect(noa.locator('#covered-row-faces')).toBeVisible();
  // The app saves its cache within a second or so, but not the change that waits.
  await noa.waitForTimeout(2500);
  await noa.close();
  await context.setOffline(false);

  // Opened again while the API can't be reached: the saved copy looks covered.
  const again = await context.newPage();
  await again.route(`${API_URL}/**`, (route) => route.abort());
  await again.goto(url);
  await expect(again.locator('#covered-row-faces')).toBeVisible();
  await again.waitForTimeout(8000);
  await expect(again.locator('#covered-postcard')).toHaveCount(0);

  await again.unroute(`${API_URL}/**`);
  await expect(async () => {
    await again.reload();
    await expect(again.locator('#trip-hero-missing')).toBeVisible({ timeout: 5_000 });
  }).toPass({ timeout: 45_000 });
  // Their one turn is still theirs.
  await claimed(again, () => again.locator('#item-claim').click());
  await expect(again.locator('#covered-postcard')).toBeVisible();
});

test('covered while on the shopping list: a toast leads to the postcard', async ({
  page: dana,
  noa,
}) => {
  test.skip(!REALTIME_HOST, 'E2E_REALTIME_HOST (the preview stage output `realtime`) not set');
  await join(dana, noa);
  await nearlyCovered(dana, noa);
  await dana.locator('#trip-tab-buy').click();

  // Over AppSync Events: no reload.
  await claimed(noa, () => noa.locator('#item-claim').click());
  await dana.getByRole('button', { name: 'לראות' }).click();
  await expect(dana.locator('#covered-postcard')).toBeInViewport();

  // Something missing again: it goes at once.
  await noa.locator('#item-release').click();
  await expect(dana.locator('#trip-hero-missing')).toBeVisible({ timeout: 10_000 });
  await expect(dana.locator('#covered-postcard')).toHaveCount(0);
});

test('a refused setting is not mine to undo once someone else turns it on', async ({
  page: dana,
  noa,
}) => {
  await join(dana, noa);
  await noa.locator('#plan-ride').click();
  const counted = noa.waitForResponse((r) => r.url().endsWith('/rides/companions'));
  await noa.locator('#rides-companions-add').click();
  expect((await counted).ok()).toBe(true);
  await dana.reload();
  await dana.locator('#trip-tab-money').click();
  await dana.locator('#trip-add').click();
  await dana.locator('#people-offer-accept').click();
  const tripPath = /\/trips\/[0-9a-f-]{36}$/;
  await dana.route(tripPath, async (route) => {
    const method = route.request().method();
    if (method === 'PATCH') return route.fulfill({ status: 403, json: {} });
    if (method !== 'GET' || route.request().resourceType() === 'document') return route.fallback();
    const response = await route.fetch();
    const data = (await response.json()) as { trip: object };
    // Off until it was refused, then another organizer's.
    if (refused) data.trip = { ...data.trip, splitByPeople: true };
    return route.fulfill({ response, json: data });
  });
  let refused = false;
  await dana.waitForTimeout(500);
  await dana.locator('#people-offer-trip').click();
  await expect(dana.getByText('רק מארגנים יכולים לשנות את זה')).toBeVisible();
  await expect(dana.locator('#people-offer-done')).toContainText('מתחלקים ל־3');
  refused = true;

  // As if she came back to the app, until the trip is stale and fetched again.
  await expect(async () => {
    await dana.evaluate(() => window.dispatchEvent(new Event('visibilitychange')));
    await expect(dana.locator('#people-offer-done')).toHaveCount(0, { timeout: 1_000 });
  }).toPass({ timeout: 20_000 });
  await dana.unrouteAll({ behavior: 'ignoreErrors' });
});

test('the count under the name opens who is coming, and a place on a card opens the place', async ({
  page: dana,
  noa,
}) => {
  await join(dana, noa);
  const trip = `${API_URL}/trips/${new URL(noa.url()).pathname.split('/').at(-1)!}`;
  const set = await dana.request.patch(trip, {
    headers: { authorization: `Bearer ${await sessionToken(dana)}` },
    data: { meetupText: 'Ein Gedi parking' },
  });
  expect(set.ok()).toBe(true);
  await noa.reload();

  await noa.locator('#trip-people').click();
  // Mine is the first row though Dana joined before me, with the people I bring under it.
  await expect(noa.locator('#people-companions-add')).toBeInViewport();
  await noa.locator('#people-companions-add').click();
  await expect(noa.locator('#people-companions-count')).toHaveText('1');
  const top = async (id: string) => (await noa.locator(id).boundingBox())!.y;
  expect(await top('#people-companions-count')).toBeLessThan(await top('#people-invite'));
  expect(await top('#people-invite')).toBeLessThan(await top('#trip-meetup-text'));

  await noa.locator('#trip-tab-bring').filter({ visible: true }).click();
  await noa.locator('#trip-bar-meetup').click();
  await expect(noa.locator('#trip-meetup-text')).toBeInViewport();
});

test('the shopping is split too, from its own list, and with the equipment', async ({
  page: dana,
  noa,
}) => {
  await join(dana, noa);
  await dana.locator('#item-claim').click();
  await expect(dana.locator('#split-open')).toHaveCount(0);
  await dana.locator('#trip-tab-buy').click();
  await addItem(dana, 'Coal');
  await addItem(dana, 'Ice');
  const split = async (title: string, lines: number) => {
    await dana.locator('#split-open').filter({ visible: true }).click();
    await expect(dana.getByRole('heading', { name: title })).toBeVisible();
    await expect(dana.locator('[id^="split-line-"]')).toHaveCount(lines);
  };
  await split('מי קונה מה?', 2);
  await expect(dana.locator('[id^="split-buy-"]').first()).toBeVisible();
  await dana.getByRole('button', { name: 'סגירה' }).click();

  await dana.locator('#trip-tab-bring').click();
  await addItem(dana, 'Stove');
  await split('מי מביא ומי קונה?', 3);
  const sent = dana.waitForRequest((r) => r.method() === 'POST' && r.url().endsWith('/claims'));
  await dana.locator('#split-apply').click();
  const { lines } = (await sent).postDataJSON() as { lines: { list: string }[] };
  expect(lines.map((l) => l.list)).toEqual(['bring', 'buy', 'buy']);
  await expect(dana.locator('#split-brings')).toContainText('לקנות: ');
  await expect(dana.locator('#split-result')).toHaveCount(0);
  await dana.locator('#split-close').click();
  // Closing goes back a page, which a reload would cut short.
  await expect(dana.locator('#split-brings')).toHaveCount(0);

  // Saved on both lists: nothing is left to split on either.
  await dana.reload();
  await expect(dana.locator('#trip-title')).toBeVisible();
  await expect(dana.locator('#split-open')).toHaveCount(0);
  await dana.locator('#trip-tab-buy').click();
  await expect(dana.getByText('Coal').filter({ visible: true }).first()).toBeVisible();
  await expect(dana.locator('#split-open')).toHaveCount(0);
});

test('what is missing is split between the two, and hers is hers to release', async ({
  page: dana,
  noa,
}) => {
  await join(dana, noa);
  await addItem(dana, 'Stove');
  await dana.locator('#split-open').click();
  // One each: the Tent is Dana's, who joined first, and the Stove Noa's.
  await expect(dana.locator('[id^="split-line-"]')).toHaveCount(2);
  const saved = dana.waitForResponse(
    (r) => r.request().method() === 'POST' && r.url().endsWith('/claims'),
  );
  await dana.locator('#split-apply').click();
  expect((await saved).ok()).toBe(true);
  await expect(dana.locator('#split-send')).toBeVisible();
  await dana.locator('#split-close').click();

  // Saved: still there after a reload, with nothing left to split.
  await dana.reload();
  await expect(dana.locator('#item-release')).toHaveCount(1);
  await expect(dana.locator('#split-open')).toHaveCount(0);

  // Noa has hers as any claim, once her trip refetches: on a reload, after its 10 s staleTime.
  await expect(async () => {
    await noa.reload();
    await expect(noa.locator('#item-release')).toBeVisible({ timeout: 5_000 });
  }).toPass({ timeout: 45_000 });
  await claimed(noa, () => noa.locator('#item-release').click());

  await expect(async () => {
    await dana.reload();
    await expect(dana.locator('#split-open')).toBeVisible({ timeout: 5_000 });
  }).toPass({ timeout: 45_000 });
});

test('a guest picks what to bring before joining, and takes what is still free', async ({
  page: dana,
  noa,
  browser,
  baseURL,
}) => {
  await signIn(dana, 'Dana');
  await newTrip(dana);
  const trip = `${API_URL}/trips/${new URL(dana.url()).pathname.split('/').at(-1)!}`;
  const as = async (page: Page) => ({ authorization: `Bearer ${await sessionToken(page)}` });
  const add = async (name: string, list: string, quantityNeeded = 1) => {
    const res = await dana.request.post(`${trip}/items`, {
      headers: await as(dana),
      data: { name, list, kind: quantityNeeded > 1 ? 'qty' : 'single', quantityNeeded },
    });
    return ((await res.json()) as { id: string }).id;
  };
  const [tent, stove, coal] = [
    await add('Tent', 'bring'),
    await add('Stove', 'bring'),
    await add('Coal', 'buy', 5),
  ];
  await dana.locator('#trip-invite').click();
  await dana.locator('#invite-copy-link').click();
  const link = await dana.evaluate(() => navigator.clipboard.readText());

  await noa.goto(link);
  for (const id of [tent, stove, coal]) await noa.locator(`#join-pick-${id}`).click();
  await noa.locator('#join-amount-4').click();
  // Dana is faster with one of them.
  const claimed = await dana.request.put(`${trip}/items/${stove}/claim`, {
    headers: await as(dana),
    data: { quantity: 1 },
  });
  expect(claimed.ok()).toBe(true);

  const sent: string[] = [];
  noa.on('request', (r) => {
    if (r.method() === 'POST') sent.push(new URL(r.url()).pathname.split('/').at(-1)!);
  });
  // Signing in asks for the preview again. Here it answers once she's in and before her picks are
  // taken, saying she's already a member: that must not open the trip without them.
  const isIn = noa.waitForResponse((r) => r.url().endsWith('/join') && r.ok());
  let toldMember = () => {};
  const told = new Promise<void>((resolve) => (toldMember = resolve));
  await noa.route('**/invites/*', async (route) => {
    if (!route.request().headers().authorization) return route.continue();
    await isIn;
    const response = await route.fetch();
    expect(((await response.json()) as { membership: object }).membership).toMatchObject({
      status: 'active',
    });
    await route.fulfill({ response });
    toldMember();
  });
  await noa.route('**/claims', async (route) => {
    await told;
    await noa.waitForTimeout(500);
    await route.continue();
  });
  await noa.locator('#join-name').fill('Noa');
  await noa.locator('#join-submit').dblclick();

  const result = noa.locator('#joined-mine');
  await expect(result).toContainText('Tent');
  await expect(result).toContainText('Coal\u2066×4');
  await expect(result).toContainText('כבר נלקח');
  await expect(result).not.toContainText('Stove');
  await expect(noa.getByText('כבר יש לך מקום בטיול הזה')).toHaveCount(0);
  expect(sent.filter((p) => p === 'anonymous')).toHaveLength(1);
  expect(sent.filter((p) => p === 'claims')).toHaveLength(1);
  await noa.reload();
  await expect(result).toContainText('Tent');
  await noa.locator('#joined-done').click();
  await expect(result).toHaveCount(0);

  // Someone whose picks can't be saved is in all the same, and told.
  const context = await browser.newContext({ baseURL });
  const ron = await context.newPage();
  await ron.route('**/claims', (route) => route.abort());
  await ron.goto(link);
  await ron.locator(`#join-pick-${coal}`).click();
  await ron.locator('#join-name').fill('Ron');
  await ron.locator('#join-submit').click();
  await expect(ron.locator('#joined-mine')).toContainText('לא נרשמו');
  await expect(ron.locator('#joined-pick')).toBeVisible();
  await context.close();
});
