import { randomUUID } from 'node:crypto';

import { testClient } from 'hono/testing';
import type { Sql } from 'postgres';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { COPY_MAX } from '../dal/items';
import { createDb } from '../db/client';
import { migrate } from '../db/migrate';
import { createTestDatabase, DATABASE_URL, signInAsGuest, testApp } from '../test-db';

describe.skipIf(!DATABASE_URL)('starting a trip from another', () => {
  let sql: Sql;
  let drop: () => Promise<void>;
  let app: ReturnType<typeof testApp>;
  let client: ReturnType<typeof testClient<ReturnType<typeof testApp>>>;

  beforeAll(async () => {
    ({ sql, drop } = await createTestDatabase());
    await migrate(sql, { dsql: false });
    app = testApp(createDb(sql));
    client = testClient(app);
  });
  afterAll(() => drop());

  type Guest = Awaited<ReturnType<typeof signInAsGuest>>;
  const as = (user: Guest) => ({ headers: user.headers });
  const detail = (user: Guest, tripId: string) =>
    client.trips[':tripId'].$get({ param: { tripId } }, as(user));
  const send = (user: Guest, method: string, path: string, body?: object) =>
    app.request(path, {
      method,
      headers: { ...user.headers, 'content-type': 'application/json' },
      body: body && JSON.stringify(body),
    });
  const must = async (res: Response | Promise<Response>) => {
    const { status } = await res;
    expect(status).toBeLessThan(300);
  };
  const next = { name: 'צפון שוב', startsOn: '2027-11-04', endsOn: '2027-11-06' };
  const again = (user: Guest, tripId: string, json: object = {}) =>
    client.trips[':tripId'].duplicate.$post(
      { param: { tripId }, json: { ...next, ...json } },
      as(user),
    );

  /** Dana's finished trip, with Ron: a camping list, and a bit of everything that stays behind. */
  async function lastYear() {
    const [dana, ron] = await Promise.all([signInAsGuest(app, 'דנה'), signInAsGuest(app, 'רון')]);
    const res = await client.trips.$post(
      {
        json: {
          name: 'צפון',
          startsOn: '2025-11-05',
          endsOn: '2025-11-07',
          template: 'camp',
          meetupText: 'Ein Gedi',
        },
      },
      as(dana),
    );
    const { trip, inviteToken, items, categories } = await res.json();
    const at = `/trips/${trip.id}`;
    await must(send(ron, 'POST', `/invites/${inviteToken}/join`, {}));
    const bring = items.filter((i) => i.list === 'bring');
    const [tent, deleted] = bring;
    const buy = items.find((i) => i.list === 'buy')!;
    // Its color, and one with nothing in it.
    await must(send(dana, 'PATCH', `${at}/categories/${categories[0]!.id}`, { color: 3 }));
    await must(send(dana, 'POST', `${at}/categories`, { list: 'bring', name: 'ריקה' }));
    await must(send(dana, 'PATCH', `${at}/items/${tent!.id}`, { note: 'של אבא' }));
    await must(send(dana, 'DELETE', `${at}/items/${deleted!.id}`));
    await must(
      send(ron, 'PUT', `${at}/items/${tent!.id}/claim`, { quantity: tent!.quantityNeeded }),
    );
    await must(send(ron, 'PUT', `${at}/items/${tent!.id}/packed`, { packed: true }));
    await must(
      send(dana, 'POST', `${at}/expenses`, {
        description: 'קניות',
        amountAgorot: 5000,
        shares: [dana.id, ron.id],
        itemId: buy.id,
      }),
    );
    await must(
      send(ron, 'POST', `${at}/payments`, {
        fromUser: ron.id,
        toUser: dana.id,
        amountAgorot: 1000,
      }),
    );
    await must(
      send(dana, 'PUT', `${at}/rides/mine`, { kind: 'car', seats: 3, place: null, leavesAt: null }),
    );
    await must(
      send(dana, 'POST', `${at}/meals`, {
        id: randomUUID(),
        day: '2025-11-05',
        slot: 'dinner',
        name: 'על האש',
        cooks: [],
      }),
    );
    // As on an ingredient.
    await sql`update items set meal_id = (select id from trip_meals where trip_id = ${trip.id})
      where id = ${buy.id}`;
    return { dana, ron, tripId: trip.id, deleted: deleted!.name };
  }

  it('copies the lists as they are, and nothing of who took or paid for what', async () => {
    const { dana, tripId, deleted } = await lastYear();
    await sql`update trips set meetup_time = '08:30', stay_place = 'צימר', stay_check_in = '15:00',
      stay_check_out = '11:00', stay_note = 'קוד 2580' where id = ${tripId}`;
    const before = await (await detail(dana, tripId)).json();
    const logged = () => sql`select id from activity where trip_id = ${tripId}`;
    const activity = (await logged()).length;

    const res = await again(dana, tripId);
    expect(res.status).toBe(201);
    const { trip } = await res.json();
    expect(trip).toMatchObject({ ...next, template: 'camp', startedFrom: tripId });
    expect(trip.cover).toBe(before.trip.cover);
    expect(trip.meetupText).toBeUndefined();
    expect(trip.meetupTime).toBeNull();
    expect(trip.stay).toEqual({ place: null, checkIn: null, checkOut: null, note: null });

    const after = await (await detail(dana, trip.id)).json();
    const lists = ({ items, categories }: Pick<typeof after, 'items' | 'categories'>) => ({
      categories: categories.map(({ list, name, color }) => ({ list, name, color })),
      items: items.map((i) => ({
        list: i.list,
        name: i.name,
        kind: i.kind,
        quantityNeeded: i.quantityNeeded,
        unit: i.unit,
        displayQty: i.displayQty,
        category: categories.find((c) => c.id === i.categoryId)?.name,
      })),
    });
    expect(lists(after)).toEqual(lists(before));
    expect(after.categories.map((c) => c.name)).toContain('ריקה');
    expect(after.categories.some((c) => c.color === 3)).toBe(true);
    expect(after.items.map((i) => i.name)).not.toContain(deleted);
    expect(after.items.some((i) => i.note !== undefined || i.mealId !== undefined)).toBe(false);
    expect(after).toMatchObject({ claims: [], expenses: [], payments: [], runs: [], meals: [] });
    expect(after.rides?.cars).toEqual([]);
    expect(after.members).toMatchObject([{ userId: dana.id, role: 'organizer' }]);

    // The old trip is as it was, its log too.
    expect(await (await detail(dana, tripId)).json()).toEqual(before);
    expect(await logged()).toHaveLength(activity);
  });

  it('is for any member, and for no one else', async () => {
    const { dana, ron, tripId } = await lastYear();
    const mine = await again(ron, tripId);
    expect(mine.status).toBe(201);
    const { trip, members } = await mine.json();
    expect(members).toMatchObject([{ userId: ron.id, role: 'organizer' }]);
    expect((await detail(dana, trip.id)).status).toBe(404);

    expect((await again(await signInAsGuest(app, 'זר'), tripId)).status).toBe(404);
    await must(send(dana, 'DELETE', `/trips/${tripId}/members/${ron.id}`));
    expect((await again(ron, tripId)).status).toBe(404);
  });

  it('is made once when it is sent twice, also at once', async () => {
    const { dana, tripId } = await lastYear();
    const id = randomUUID();
    const answers = await Promise.all([again(dana, tripId, { id }), again(dana, tripId, { id })]);
    const [first, second] = await Promise.all(answers.map((r) => r.json()));
    expect(answers.map((r) => r.status)).toEqual([201, 201]);
    expect(first!.trip.id).toBe(id);
    expect(second).toEqual(first);
    expect(await sql`select id from trips where started_from = ${tripId}`).toHaveLength(1);
  });

  it('refuses lists that are too long, rather than copying a part', async () => {
    const { dana, tripId } = await lastYear();
    await sql`insert into items (trip_id, list, category, position, name, kind, created_by)
      select ${tripId}, 'bring', '', n, 'פריט ' || n, 'single', ${dana.id}
      from generate_series(100, ${100 + COPY_MAX}::int) n`;
    expect((await again(dana, tripId)).status).toBe(409);
    expect(await sql`select id from trips where started_from = ${tripId}`).toHaveLength(0);
  });

  it('stays when the old trip is deleted', async () => {
    const { dana, tripId } = await lastYear();
    const { trip } = await (await again(dana, tripId)).json();
    await must(send(dana, 'DELETE', `/trips/${tripId}`));
    const left = await detail(dana, trip.id);
    expect(left.status).toBe(200);
    expect((await left.json()).items.length).toBeGreaterThan(0);
  });

  it('takes a new cover and place, and refuses dates out of order', async () => {
    const { dana, tripId } = await lastYear();
    const res = await again(dana, tripId, { cover: 'desert', meetupText: 'Masada' });
    expect((await res.json()).trip).toMatchObject({ cover: 'desert', meetupText: 'Masada' });
    expect((await again(dana, tripId, { endsOn: '2027-11-01' })).status).toBe(400);
  });
});
