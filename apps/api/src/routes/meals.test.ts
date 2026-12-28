import { testClient } from 'hono/testing';
import type { Sql } from 'postgres';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { mergeUser } from '../dal/profiles';
import { createDb, type Db } from '../db/client';
import { migrate } from '../db/migrate';
import { createTestDatabase, DATABASE_URL, signInAsGuest, testApp } from '../test-db';

// The races run at both levels: on `snapshot`, as on DSQL, only writes to one row conflict.
describe.skipIf(!DATABASE_URL).each([
  ['read committed', false],
  ['snapshot', true],
])('meals (%s)', (_name, snapshot) => {
  let sql: Sql;
  let db: Db;
  const published: string[] = [];
  let drop: () => Promise<void>;
  let app: ReturnType<typeof testApp>;
  let client: ReturnType<typeof testClient<ReturnType<typeof testApp>>>;
  beforeAll(async () => {
    ({ sql, drop } = await createTestDatabase({ snapshot }));
    await migrate(sql, { dsql: false });
    db = createDb(sql);
    app = testApp(db, async (tripId) => void published.push(tripId));
    client = testClient(app);
  });
  afterAll(() => drop());
  type Guest = Awaited<ReturnType<typeof signInAsGuest>>;
  const as = (u: Guest) => ({ headers: u.headers });
  const dinner = { day: '2026-11-05', slot: 'dinner' as const, name: 'פויקה' };

  async function trip(n: number) {
    const people = await Promise.all(
      Array.from({ length: n }, (_, i) => signInAsGuest(app, `p${i}`)),
    );
    const data = await (
      await client.trips.$post(
        { json: { name: 'x', startsOn: '2026-11-05', endsOn: '2026-11-07', template: 'blank' } },
        as(people[0]!),
      )
    ).json();
    const param = { tripId: data.trip.id };
    const join = (u: Guest) =>
      client.invites[':token'].join.$post({ param: { token: data.inviteToken }, json: {} }, as(u));
    for (const u of people.slice(1)) await join(u);
    const at = client.trips[':tripId'];
    const meal = at.meals[':mealId'];
    type New = Parameters<typeof at.meals.$post>[0]['json'];
    type Edit = Parameters<typeof meal.$patch>[0]['json'];
    const add = (u: Guest, json: Partial<New> = {}) =>
      at.meals.$post({ param, json: { ...dinner, ...json } }, as(u));
    return {
      people: people as [Guest, ...Guest[]],
      param,
      join,
      add,
      added: async (u: Guest, json: Partial<New> = {}) => {
        const res = await add(u, json);
        if (res.status !== 201) throw new Error(`Status ${res.status}`);
        return res.json();
      },
      edit: (u: Guest, mealId: string, json: Edit) =>
        meal.$patch({ param: { ...param, mealId }, json }, as(u)),
      remove: (u: Guest, mealId: string) => meal.$delete({ param: { ...param, mealId } }, as(u)),
      dates: (u: Guest, startsOn: string, endsOn: string) =>
        at.$patch({ param, json: { startsOn, endsOn } }, as(u)),
      meals: async (u: Guest) => (await (await at.$get({ param }, as(u))).json()).meals,
      log: () => sql`select type, payload, actor, to_user from activity
        where trip_id = ${param.tripId} and type like 'meal%' order by created_at, id`,
      cookRows: () => sql`select user_id from meal_cooks
        where meal_id in (select id from trip_meals where trip_id = ${param.tripId})`,
    };
  }

  it('lists what anyone adds in the order it is eaten, and tells the trip', async () => {
    const t = await trip(2);
    const [a, b] = t.people as [Guest, Guest];
    published.length = 0;
    await t.added(b, { day: '2026-11-06', slot: 'breakfast', name: 'שקשוקה' });
    await t.added(a, { cooks: [b.id, a.id] });
    await t.added(a, { slot: 'lunch', name: '  כריכים ' });
    expect(published).toEqual([t.param.tripId, t.param.tripId, t.param.tripId]);
    const meals = await t.meals(b);
    expect(meals.map((m) => m.name)).toEqual(['כריכים', 'פויקה', 'שקשוקה']);
    expect(meals[1]!.cooks.sort()).toEqual([a.id, b.id].sort());
    expect(meals[0]!.cooks).toEqual([]);
    // Who cooks is in a column, which linking an account moves, and never in the payload.
    const log = await t.log();
    expect(log.filter((l) => l.type === 'meal_cook_added').map((l) => l.to_user)).toHaveLength(2);
    expect(JSON.stringify(log.map((l) => l.payload))).not.toContain(b.id);
  });

  it('adds a meal once however often it is sent, and not again once deleted', async () => {
    const t = await trip(2);
    const [a, b] = t.people as [Guest, Guest];
    const id = crypto.randomUUID();
    const sent = await Promise.all([t.add(a, { id }), t.add(a, { id })]);
    expect(sent.map((r) => r.status)).toEqual([201, 201]);
    expect(await t.meals(a)).toHaveLength(1);
    expect((await t.add(b, { id })).status).toBe(409);
    // However the id was written.
    expect((await t.remove(b, id.toUpperCase())).status).toBe(204);
    expect((await t.remove(b, id)).status).toBe(204);
    expect((await t.add(a, { id })).status).toBe(410);
    expect(await t.meals(a)).toEqual([]);
    expect((await t.log()).filter((l) => l.type === 'meal_deleted')).toHaveLength(1);
  });

  it('keeps everyone who starts to cook at once', async () => {
    const t = await trip(5);
    const { id } = await t.added(t.people[0]);
    const all = await Promise.all(t.people.map((u) => t.edit(u, id, { cooks: { add: [u.id] } })));
    expect(all.map((r) => r.status)).toEqual([200, 200, 200, 200, 200]);
    expect((await t.meals(t.people[0]))[0]!.cooks).toHaveLength(5);
    // Again changes nothing, and logs nothing.
    await t.edit(t.people[1]!, id, { cooks: { add: [t.people[1]!.id] } });
    expect((await t.log()).filter((l) => l.type === 'meal_cook_added')).toHaveLength(5);
  });

  it('never leaves a cook without a meal when it is deleted meanwhile', async () => {
    const t = await trip(3);
    const [a, b, c] = t.people as [Guest, Guest, Guest];
    for (let round = 0; round < 5; round++) {
      const { id } = await t.added(a);
      const [removed, ...cooks] = await Promise.all([
        t.remove(a, id),
        t.edit(b, id, { cooks: { add: [b.id] } }),
        t.edit(c, id, { cooks: { add: [c.id] } }),
      ]);
      expect(removed.status).toBe(204);
      for (const r of cooks) expect([200, 404]).toContain(r.status);
    }
    expect(await t.meals(a)).toEqual([]);
    expect(await t.cookRows()).toHaveLength(0);
  });

  it('changes only what is given', async () => {
    const t = await trip(2);
    const [a, b] = t.people as [Guest, Guest];
    const { id } = await t.added(a, { cooks: [a.id] });
    expect(await (await t.edit(b, id, { name: 'פסטה' })).json()).toEqual({
      ...dinner,
      id,
      name: 'פסטה',
      cooks: [a.id],
    });
    const swapped = await t.edit(b, id, { cooks: { add: [b.id], remove: [a.id] } });
    expect((await swapped.json()).cooks).toEqual([b.id]);
    await t.edit(b, id, { name: 'פסטה' });
    const updates = (await t.log()).filter((l) => l.type === 'meal_updated');
    expect(updates.map((l) => l.payload)).toEqual([{ mealId: id, fields: ['name'] }]);
  });

  it('takes only days of the trip, cooks who are in it, and its own meals', async () => {
    const t = await trip(1);
    const other = await trip(1);
    const [a] = t.people;
    const [stranger] = other.people;
    expect((await t.add(a, { day: '2026-11-08' })).status).toBe(400);
    expect((await t.add(a, { cooks: [stranger.id] })).status).toBe(400);
    expect((await t.add(stranger)).status).toBe(404);
    const { id } = await t.added(a);
    expect((await t.edit(a, id, { day: '2026-11-04' })).status).toBe(400);
    expect((await other.edit(stranger, id, { name: 'x' })).status).toBe(404);
    expect((await other.remove(stranger, id)).status).toBe(204);
    expect(await t.meals(a)).toHaveLength(1);
  });

  it('moves meals with the trip, and leaves them when only its length changes', async () => {
    const t = await trip(1);
    const [a] = t.people;
    const { id } = await t.added(a);
    await t.added(a, { day: '2026-11-07' });
    const days = async () => (await t.meals(a)).map((m) => m.day);
    // Over the end of a month.
    expect((await t.dates(a, '2026-11-28', '2026-11-30')).status).toBe(200);
    expect(await days()).toEqual(['2026-11-28', '2026-11-30']);
    await t.dates(a, '2026-11-29', '2026-11-30');
    expect(await days()).toEqual(['2026-11-28', '2026-11-30']);
    // Outside the trip now, and it can still get a cook.
    expect((await t.edit(a, id, { cooks: { add: [a.id] } })).status).toBe(200);
  });

  it('drops a cook who leaves or is removed, for good', async () => {
    const t = await trip(3);
    const [a, b, c] = t.people as [Guest, Guest, Guest];
    const { id } = await t.added(b, { cooks: [b.id, c.id] });
    const at = client.trips[':tripId'];
    expect((await at.leave.$post({ param: t.param }, as(b))).status).toBe(200);
    const out = { ...t.param, userId: c.id };
    expect((await at.members[':userId'].$delete({ param: out }, as(a))).status).toBe(200);
    expect(await t.cookRows()).toHaveLength(0);
    // The API from before meals leaves the row: it doesn't show, and rejoining doesn't revive it.
    await sql`insert into meal_cooks (meal_id, user_id) values (${id}, ${b.id})`;
    expect((await t.meals(a))[0]!.cooks).toEqual([]);
    await t.join(b);
    expect(await t.meals(b)).toMatchObject([{ id, cooks: [] }]);
  });

  it('moves meals and cooking to a linked account, once each', async () => {
    const t = await trip(3);
    const [a, guest, account] = t.people as [Guest, Guest, Guest];
    await t.added(guest, { cooks: [guest.id, account.id] });
    await t.added(guest, { slot: 'lunch', cooks: [guest.id] });
    await mergeUser(db, guest.id, account.id);
    expect((await t.meals(a)).map((m) => m.cooks)).toEqual([[account.id], [account.id]]);
  });
});
