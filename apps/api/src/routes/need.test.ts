import { randomUUID } from 'node:crypto';
import { testClient } from 'hono/testing';
import type { Sql } from 'postgres';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { createDb, type Db } from '../db/client';
import { migrate } from '../db/migrate';
import { createTestDatabase, DATABASE_URL, signInAsGuest, testApp } from '../test-db';

// Quantities that follow who's coming (docs/specs/per-person-quantities.md). The races run at both
// levels: `snapshot` is the nearest Postgres has to DSQL.
describe.skipIf(!DATABASE_URL).each([
  ['read committed', false],
  ['snapshot', true],
])('quantities that follow the group (%s)', (_name, snapshot) => {
  let sql: Sql;
  let db: Db;
  let drop: () => Promise<void>;
  let app: ReturnType<typeof testApp>;
  let client: ReturnType<typeof testClient<ReturnType<typeof testApp>>>;
  beforeAll(async () => {
    ({ sql, drop } = await createTestDatabase({ snapshot }));
    await migrate(sql, { dsql: false });
    db = createDb(sql);
    app = testApp(db);
    client = testClient(app);
  });
  afterAll(() => drop());
  type Guest = Awaited<ReturnType<typeof signInAsGuest>>;
  const as = (u: Guest) => ({ headers: u.headers });
  const dates = { startsOn: '2027-03-05', endsOn: '2027-03-07' };

  /** A blank trip of `n` people; the first made it. */
  async function trip(n: number) {
    const people = await Promise.all(
      Array.from({ length: n }, (_, i) => signInAsGuest(app, `p${i}`)),
    );
    const data = await (
      await client.trips.$post({ json: { name: 'x', ...dates, template: 'blank' } }, as(people[0]!))
    ).json();
    const me = people[0]!;
    const param = { tripId: data.trip.id };
    const join = (u: Guest) =>
      client.invites[':token'].join.$post({ param: { token: data.inviteToken }, json: {} }, as(u));
    for (const u of people.slice(1)) await join(u);
    const items = client.trips[':tripId'].items;
    const get = async () => (await client.trips[':tripId'].$get({ param }, as(me))).json();
    const item = async (id: string) => (await get()).items.find((i) => i.id === id)!;
    const add = (json: Record<string, unknown>) =>
      items.$post(
        { param, json: { list: 'bring', name: randomUUID(), kind: 'qty', ...json } as never },
        as(me),
      );
    return {
      people,
      me,
      param,
      token: data.inviteToken,
      join,
      get,
      item,
      add,
      /** A qty item with a rule, as the API answers it. */
      rule: async (perPeople: number, more: Record<string, unknown> = {}) =>
        (await add({ perPeople, ...more })).json(),
      edit: (itemId: string, json: Record<string, unknown>) =>
        items[':itemId'].$patch({ param: { ...param, itemId }, json: json }, as(me)),
      claim: (u: Guest, itemId: string, quantity: number) =>
        items[':itemId'].claim.$put({ param: { ...param, itemId }, json: { quantity } }, as(u)),
      bring: (u: Guest, count: number) =>
        client.trips[':tripId'].rides.companions.$put({ param, json: { count } }, as(u)),
      remove: (u: Guest) =>
        client.trips[':tripId'].members[':userId'].$delete(
          { param: { ...param, userId: u.id } },
          as(me),
        ),
      stored: async (itemId: string) =>
        (await sql`select quantity_needed, per_people, kind from items where id = ${itemId}`)[0]!,
      claims: async (itemId: string) =>
        Object.fromEntries(
          (await sql`select user_id, quantity from claims where item_id = ${itemId}`).map((c) => [
            c.user_id as string,
            c.quantity as number,
          ]),
        ),
    };
  }

  it('follows everyone coming, on every read, without writing the item', async () => {
    const t = await trip(3);
    const [, ron, dana] = t.people as [Guest, Guest, Guest];
    const chairs = await t.rule(2);
    expect(chairs).toMatchObject({ quantityNeeded: 2, perPeople: 2 });
    const number = async () => (await t.item(chairs.id)).quantityNeeded;
    await t.bring(ron, 4);
    expect(await number()).toBe(4);
    await t.bring(ron, 1);
    expect(await number()).toBe(2);
    await t.bring(dana, 2);
    expect(await number()).toBe(3);
    await t.remove(dana);
    expect(await number()).toBe(2);
    await t.join(await signInAsGuest(app, 'new'));
    await t.join(await signInAsGuest(app, 'newer'));
    expect(await number()).toBe(3);
    // Someone waiting to be approved isn't coming yet.
    await client.trips[':tripId'].$patch(
      { param: t.param, json: { requireApproval: true } },
      as(t.me),
    );
    await t.join(await signInAsGuest(app, 'waiting'));
    expect(await number()).toBe(3);
    expect(await t.stored(chairs.id)).toMatchObject({ quantity_needed: 2, per_people: 2 });
  });

  it('counts the worked-out number on the home card and the invite', async () => {
    const t = await trip(2);
    const [me, ron] = t.people as [Guest, Guest];
    const chairs = await t.rule(1);
    expect((await t.claim(me, chairs.id, 2)).status).toBe(200);
    const missing = async () => {
      const home = await (await client.trips.$get({}, as(me))).json();
      const card = home.trips.find((c) => c.trip.id === t.param.tripId)!;
      const invite = await (
        await client.invites[':token'].$get({ param: { token: t.token } })
      ).json();
      return [card.glance.missing, invite.missingCount];
    };
    expect(await missing()).toEqual([0, 0]);
    await t.bring(ron, 1);
    expect(await missing()).toEqual([1, 1]);
  });

  it('takes a rule on a new qty item only, ignoring the number sent with it', async () => {
    const t = await trip(3);
    const tent = await t.rule(2, { quantityNeeded: 9 });
    expect(tent).toMatchObject({ quantityNeeded: 2, perPeople: 2 });
    // One is enough for them, which only a rule may say; the row holds 2 for an older API.
    const pot = await t.rule(20);
    expect(pot.quantityNeeded).toBe(1);
    expect(await t.stored(pot.id)).toMatchObject({ quantity_needed: 2, per_people: 20 });
    for (const bad of [
      { kind: 'single', perPeople: 2 },
      { kind: 'each', perPeople: 2 },
      { perPeople: 0 },
      { perPeople: 21 },
      { perPeople: null, quantityNeeded: 1 },
    ]) {
      expect((await t.add(bad)).status, JSON.stringify(bad)).toBe(400);
    }
    const fixed = await (await t.add({ perPeople: null, quantityNeeded: 4 })).json();
    expect(fixed).toMatchObject({ quantityNeeded: 4 });
    expect(fixed.perPeople).toBeUndefined();
  });

  it('keeps or drops the rule as an edit says', async () => {
    const t = await trip(6);
    const me = t.me;
    const chairs = await t.rule(2);
    const edited = async (json: Record<string, unknown>) => {
      const res = await t.edit(chairs.id, json);
      expect(res.status, JSON.stringify(json)).toBe(200);
      return res.json();
    };
    // An older app's saves: no number, the one it saw, or one too small to be fixed.
    for (const sent of [{}, { quantityNeeded: 3 }, { quantityNeeded: 1 }]) {
      expect(await edited({ note: JSON.stringify(sent), ...sent })).toMatchObject({
        quantityNeeded: 3,
        perPeople: 2,
      });
    }
    // Another number is a fixed one, even if the row happens to hold it already.
    await t.bring(me, 4);
    expect((await t.item(chairs.id)).quantityNeeded).toBe(5);
    const typed = await edited({ quantityNeeded: 3 });
    expect(typed).toMatchObject({ quantityNeeded: 3 });
    expect(typed.perPeople).toBeUndefined();
    expect(await t.stored(chairs.id)).toMatchObject({ quantity_needed: 3, per_people: null });
    // Back on: the number sent with it is ignored.
    expect(await edited({ perPeople: 1, quantityNeeded: 7 })).toMatchObject({
      quantityNeeded: 10,
      perPeople: 1,
    });
    // Off with a number, then off without one: the largest of 2, the need and what's claimed.
    expect(await edited({ perPeople: null, quantityNeeded: 4 })).toMatchObject({
      quantityNeeded: 4,
    });
    await edited({ perPeople: 5 });
    expect(await edited({ perPeople: null })).toMatchObject({ quantityNeeded: 2 });
    await edited({ perPeople: 1 });
    expect(await edited({ perPeople: null })).toMatchObject({ quantityNeeded: 10 });
    expect(await t.stored(chairs.id)).toMatchObject({ quantity_needed: 10, per_people: null });
    // Turned off as the need is shown, though the row holds another number.
    await edited({ perPeople: 2 });
    await t.bring(me, 0);
    expect(await edited({ perPeople: null, quantityNeeded: 3 })).toMatchObject({
      quantityNeeded: 3,
    });
    expect(await t.stored(chairs.id)).toMatchObject({ quantity_needed: 3, per_people: null });
  });

  it('keeps a fixed number at least what is claimed, though a rule may need less', async () => {
    const t = await trip(4);
    const [me, ron] = t.people as [Guest, Guest];
    const chairs = await t.rule(1);
    await t.claim(me, chairs.id, 4);
    await t.remove(ron);
    for (const sent of [{ quantityNeeded: 2 }, { perPeople: null, quantityNeeded: 3 }]) {
      expect((await t.edit(chairs.id, sent)).status).toBe(409);
    }
    // Saving the item as it is, or changing its rule, is never refused for the claims.
    expect((await t.edit(chairs.id, { name: 'כיסאות', quantityNeeded: 3 })).status).toBe(200);
    expect((await t.edit(chairs.id, { perPeople: 3 })).status).toBe(200);
    expect(await (await t.edit(chairs.id, { perPeople: null })).json()).toMatchObject({
      quantityNeeded: 4,
    });
  });

  it('renames an item that needs one, and drops the rule with the kind', async () => {
    const t = await trip(1);
    const pot = await t.rule(2);
    expect(await (await t.edit(pot.id, { name: 'סיר' })).json()).toMatchObject({
      quantityNeeded: 1,
      perPeople: 2,
    });
    expect((await t.edit(pot.id, { kind: 'single', perPeople: 2 })).status).toBe(400);
    const single = await (await t.edit(pot.id, { kind: 'single', quantityNeeded: 1 })).json();
    expect(single.perPeople).toBeUndefined();
    expect(await t.stored(pot.id)).toMatchObject({ quantity_needed: 1, per_people: null });
    expect(await (await t.edit(pot.id, { kind: 'qty', perPeople: 1 })).json()).toMatchObject({
      quantityNeeded: 1,
      perPeople: 1,
    });

    // An API from before rules changes the kind and leaves the column: it counts for nothing.
    await sql`update items set kind = 'single', quantity_needed = 1 where id = ${pot.id}`;
    expect((await t.item(pot.id)).perPeople).toBeUndefined();
    const back = await (await t.edit(pot.id, { kind: 'qty', quantityNeeded: 5 })).json();
    expect(back).toMatchObject({ quantityNeeded: 5 });
    expect(back.perPeople).toBeUndefined();
    expect(await t.stored(pot.id)).toMatchObject({ per_people: null });
  });

  it('takes no claim away when fewer are needed, and lets it only go down', async () => {
    const t = await trip(6);
    const [me, ron] = t.people as [Guest, Guest];
    const chairs = await t.rule(1);
    await t.claim(me, chairs.id, 3);
    await t.claim(ron, chairs.id, 3);
    for (const u of t.people.slice(2)) await t.remove(u);
    expect((await t.item(chairs.id)).quantityNeeded).toBe(2);
    expect((await t.claim(me, chairs.id, 2)).status).toBe(200);
    expect((await t.claim(me, chairs.id, 4)).status).toBe(409);
    expect((await t.claim(me, chairs.id, 3)).status).toBe(409);
    expect((await t.claim(me, chairs.id, 0)).status).toBe(200);
    expect(await t.claims(chairs.id)).toEqual({ [ron.id]: 3 });
  });

  it('splits what is left of the worked-out number', async () => {
    const t = await trip(3);
    const [me, ron] = t.people as [Guest, Guest];
    const chairs = await t.rule(1);
    await t.bring(ron, 2);
    const res = await client.trips[':tripId'].claims.$post(
      { param: t.param, json: { lines: [{ itemId: chairs.id, userId: ron.id, held: 0, add: 9 }] } },
      as(me),
    );
    expect(await res.json()).toMatchObject({ given: [{ quantity: 5 }] });
  });

  it('claims the need for a shopping run, and never less than the shopper had', async () => {
    const t = await trip(4);
    const [me, ron, dana] = t.people as [Guest, Guest, Guest];
    const water = await t.rule(1, { list: 'buy' });
    const ice = await t.rule(1, { list: 'buy' });
    await t.claim(me, water.id, 3);
    await t.remove(ron);
    await t.remove(dana);
    // Water: 2 needed, 3 had. Ice: 2 needed, none had, though its row was saved with 4.
    const { run } = (await (
      await client.trips[':tripId'].runs.$post(
        { param: t.param, json: { itemIds: [water.id] } },
        as(me),
      )
    ).json()) as { run: { id: string } };
    expect(await t.claims(water.id)).toEqual({ [me.id]: 3 });
    const added = await client.trips[':tripId'].runs[':runId'].items.$post(
      { param: { ...t.param, runId: run.id }, json: { itemId: ice.id } },
      as(me),
    );
    expect(added.status).toBe(200);
    expect(await t.claims(ice.id)).toEqual({ [me.id]: 2 });
    await client.trips[':tripId'].runs[':runId'].cancel.$post(
      { param: { ...t.param, runId: run.id } },
      as(me),
    );
    expect(await t.claims(water.id)).toEqual({ [me.id]: 3 });
    expect(await t.claims(ice.id)).toEqual({});
    await client.trips[':tripId'].runs.$post(
      { param: t.param, json: { itemIds: [ice.id] } },
      as(me),
    );
    expect(await t.claims(ice.id)).toEqual({ [me.id]: 2 });
  });

  it('brings the rule into a trip started from this one, counting its own people', async () => {
    const t = await trip(6);
    const chairs = await t.rule(2, { name: 'כיסאות' });
    const copy = await (
      await client.trips[':tripId'].duplicate.$post(
        { param: t.param, json: { name: 'y', ...dates } },
        as(t.me),
      )
    ).json();
    expect(copy.items).toMatchObject([{ quantityNeeded: 1, perPeople: 2 }]);
    expect(await t.stored(copy.items[0]!.id)).toMatchObject({ quantity_needed: 2, per_people: 2 });
    expect(chairs.quantityNeeded).toBe(3);

    const into = await trip(5);
    await client.trips[':tripId'].$get({ param: t.param }, as(t.me));
    await into.join(t.me);
    const copied = await (
      await client.trips[':tripId'].items.copy.$post(
        { param: into.param, json: { fromTripId: t.param.tripId, itemIds: [chairs.id] } },
        as(t.me),
      )
    ).json();
    expect(copied.added).toMatchObject([{ quantityNeeded: 3, perPeople: 2 }]);
    expect(await t.stored(copied.added[0]!.id)).toMatchObject({
      quantity_needed: 3,
      per_people: 2,
    });

    // Typed items are fixed numbers.
    const typed = await (
      await client.trips[':tripId'].items.bulk.$post(
        {
          param: into.param,
          json: {
            items: [
              {
                list: 'bring',
                name: 'שמיכות',
                kind: 'qty',
                quantityNeeded: 4,
                category: null,
                perPeople: 2,
              } as never,
            ],
          },
        },
        as(into.me),
      )
    ).json();
    expect(typed.added).toMatchObject([{ quantityNeeded: 4 }]);
    expect(typed.added[0]!.perPeople).toBeUndefined();
  });

  // Not on `snapshot`: both only lock the item's row, over which DSQL fails one of them and
  // Postgres doesn't. The same as for a fixed number.
  it.skipIf(snapshot)(
    'gives the last one to only one of two who take it at once',
    async () => {
      const t = await trip(3);
      const [me, ron, dana] = t.people as [Guest, Guest, Guest];
      const chairs = await t.rule(1);
      await t.claim(me, chairs.id, 2);
      const got = await Promise.all([t.claim(ron, chairs.id, 1), t.claim(dana, chairs.id, 1)]);
      expect(got.map((r) => r.status).sort()).toEqual([200, 409]);
    },
    30000,
  );

  it('loses no claim while the number goes down', async () => {
    const t = await trip(3);
    const [me, ron] = t.people as [Guest, Guest];
    const chairs = await t.rule(1);
    await t.bring(me, 2);
    await t.claim(me, chairs.id, 4);
    // Whichever comes first: ron fits while five are needed, and is refused once three are.
    const [took, left] = await Promise.all([t.claim(ron, chairs.id, 1), t.bring(me, 0)]);
    expect(left.status).toBe(200);
    expect([200, 409]).toContain(took.status);
    const held = { [me.id]: 4, ...(took.status === 200 && { [ron.id]: 1 }) };
    expect(await t.claims(chairs.id)).toEqual(held);
    expect((await t.item(chairs.id)).quantityNeeded).toBe(3);
    // More than needed now: it may only go down.
    expect((await t.claim(me, chairs.id, 5)).status).toBe(409);
    expect((await t.claim(me, chairs.id, 3)).status).toBe(200);
  }, 30000);
});
