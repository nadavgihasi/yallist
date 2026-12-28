import { testClient } from 'hono/testing';
import type { Sql } from 'postgres';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { mergeUser } from '../dal/profiles';
import { createDb, type Db } from '../db/client';
import { migrate } from '../db/migrate';
import { createTestDatabase, DATABASE_URL, signInAsGuest, testApp } from '../test-db';

// The races run at both levels: on `snapshot`, as on DSQL, only a write to the car's row stops two
// riders from taking its last seat.
describe.skipIf(!DATABASE_URL).each([
  ['read committed', false],
  ['snapshot', true],
])('rides (%s)', (_name, snapshot) => {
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
    const join = (u: Guest) =>
      client.invites[':token'].join.$post({ param: { token: data.inviteToken }, json: {} }, as(u));
    for (const u of people.slice(1)) await join(u);
    const param = { tripId: data.trip.id };
    const mine = client.trips[':tripId'].rides.mine;
    return {
      people,
      param,
      join,
      car: (u: Guest, seats: number) =>
        mine.$put({ param, json: { kind: 'car', seats, place: null, leavesAt: null } }, as(u)),
      seat: (u: Guest, d: Guest) =>
        mine.$put({ param, json: { kind: 'seat', driverId: d.id } }, as(u)),
      own: (u: Guest) => mine.$put({ param, json: { kind: 'own' } }, as(u)),
      undo: (u: Guest, kind: 'car' | 'seat' | 'own') =>
        mine.$delete({ param, query: { kind } }, as(u)),
      rides: async (u: Guest) =>
        (await (await client.trips[':tripId'].$get({ param }, as(u))).json()).rides,
      rows: () =>
        sql`select user_id, driver_id, kind from trip_rides where trip_id = ${param.tripId}`,
    };
  }
  const statusOf = (r: { status: number }) => r.status;

  it('never gives out more seats than a car has', async () => {
    for (let round = 0; round < 5; round++) {
      const t = await trip(9);
      const [d, ...rest] = t.people as [Guest, ...Guest[]];
      await t.car(d, 3);
      const got = (await Promise.all(rest.map((u) => t.seat(u, d)))).map(statusOf).sort();
      expect(got).toEqual([200, 200, 200, 409, 409, 409, 409, 409]);
      expect((await t.rides(d)).cars[0]!.riders).toHaveLength(3);
    }
  }, 60000);

  it('keeps one ride each while people move between cars and one is deleted', async () => {
    for (let round = 0; round < 8; round++) {
      const t = await trip(6);
      const [a, b, ...r] = t.people as [Guest, Guest, ...Guest[]];
      await t.car(a, 4);
      await t.car(b, 4);
      for (const u of r) await t.seat(u, a);
      const res = await Promise.all([
        ...r.flatMap((u) => [t.seat(u, b), t.seat(u, a)]),
        t.undo(a, 'car'),
        t.car(b, 1),
      ]);
      expect(res.map(statusOf).every((s) => [200, 404, 409].includes(s))).toBe(true);
      const { cars } = await t.rides(b);
      expect(cars).toHaveLength(1);
      expect(cars[0]!.riders.length).toBeLessThanOrEqual(cars[0]!.seats);
      expect((await t.rows()).filter((x) => x.driver_id === a.id)).toEqual([]);
    }
  }, 60000);

  it('leaves no seat behind when the driver is removed as people get in', async () => {
    for (let round = 0; round < 8; round++) {
      const t = await trip(6);
      const [o, d, ...r] = t.people as [Guest, Guest, ...Guest[]];
      await t.car(d, 4);
      const res = await Promise.all([
        ...r.map((u) => t.seat(u, d)),
        client.trips[':tripId'].members[':userId'].$delete(
          { param: { ...t.param, userId: d.id } },
          as(o),
        ),
      ]);
      expect(res.at(-1)!.status).toBe(200);
      expect(await t.rows()).toEqual([]);
    }
  }, 120000);

  it('hides the rides of a member an older API removed, and clears them when they come back', async () => {
    const t = await trip(3);
    const [o, d, r] = t.people as [Guest, Guest, Guest];
    await t.car(d, 2);
    await t.seat(r, d);
    // As that API does it: the membership changes and the rides stay.
    await sql`update trip_members set status = 'removed', removed_reason = 'left'
      where trip_id = ${t.param.tripId} and user_id = ${d.id}`;
    expect(await t.rides(o)).toEqual({ cars: [], own: [] });
    expect(await t.rows()).toHaveLength(2);
    expect((await t.join(d)).status).toBe(200);
    expect(await t.rows()).toEqual([]);
  });

  it('keeps one ride per person, repeats change nothing, and the log names people in columns', async () => {
    const t = await trip(4);
    published.length = 0;
    const [a, b, c, d] = t.people as [Guest, Guest, Guest, Guest];
    await t.car(a, 2);
    expect(published).toEqual([t.param.tripId]);
    await t.car(a, 2);
    await t.car(b, 1);
    await t.seat(c, a);
    await t.seat(c, a);
    await t.seat(d, a);
    expect(statusOf(await t.car(a, 1))).toBe(409);
    expect(statusOf(await t.seat(a, b))).toBe(400);
    expect(statusOf(await t.own(a))).toBe(400);
    expect(statusOf(await t.seat(c, d))).toBe(404);
    await t.seat(c, b);
    expect((await t.rides(a)).cars.map((x) => x.riders)).toEqual([[d.id], [c.id]]);
    await t.undo(c, 'car'); // stale: ignored
    await t.own(d);
    await t.own(d);
    await t.car(c, 8);
    expect((await t.rides(a)).cars.map((x) => [x.driverId, x.riders])).toEqual([
      [a.id, []],
      [b.id, []],
      [c.id, []],
    ]);
    await t.seat(b, c); // refused, drives
    await t.undo(b, 'car');
    await t.seat(b, c);
    await client.trips[':tripId'].leave.$post({ param: t.param }, as(c));
    await client.trips[':tripId'].leave.$post({ param: t.param }, as(d));
    expect(await t.rides(b)).toMatchObject({ cars: [{ driverId: a.id, riders: [] }], own: [] });
    await t.join(d);
    expect((await t.rides(d)).own).toEqual([]);
    const log =
      await sql`select type, payload, actor, to_user from activity where trip_id = ${t.param.tripId} and (type like 'car%' or type like 'seat%' or type like 'ride%') order by created_at`;
    expect(log.map((l) => l.type)).toEqual([
      'car_offered',
      'car_offered',
      'seat_taken',
      'seat_taken',
      'seat_taken',
      'ride_own',
      'car_offered',
      'car_deleted',
      'seat_taken',
      'seat_lost',
    ]);
    for (const l of log) expect(JSON.stringify(l.payload)).not.toMatch(/[0-9a-f]{8}-/);
    expect(log.at(-1)).toMatchObject({ actor: c.id, to_user: b.id });
  });

  it('merges two rides of one person, with one car or seat left', async () => {
    const check = async (
      setup: (
        t: Awaited<ReturnType<typeof trip>>,
        g: Guest,
        acc: Guest,
        x: Guest,
        y: Guest,
      ) => Promise<unknown>,
      want: (acc: Guest, x: Guest, y: Guest) => unknown,
    ) => {
      const t = await trip(5);
      const [, g, acc, x, y] = t.people as [Guest, Guest, Guest, Guest, Guest];
      await setup(t, g, acc, x, y);
      await mergeUser(db, g.id, acc.id);
      const r = await t.rides(acc);
      expect({ cars: r.cars.map((c) => [c.driverId, c.riders]), own: r.own }).toEqual(
        want(acc, x, y),
      );
      expect((await t.rows()).filter((q) => q.user_id === g.id || q.driver_id === g.id)).toEqual(
        [],
      );
      expect((await t.rows()).length).toBe(
        r.own.length + r.cars.reduce((n, c) => n + 1 + c.riders.length, 0),
      );
    };
    await check(
      async (t, g, a, x, y) => {
        await t.car(g, 1);
        await t.car(a, 1);
        await t.seat(x, g);
        await t.seat(y, a);
      },
      (a, _x, y) => ({ cars: [[a.id, [y.id]]], own: [] }),
    );
    await check(
      async (t, g, a, x) => {
        await t.car(g, 2);
        await t.seat(a, g);
        await t.seat(x, g);
      },
      (a, x) => ({ cars: [[a.id, [x.id]]], own: [] }),
    );
    await check(
      async (t, g, a, x) => {
        await t.car(a, 2);
        await t.seat(g, a);
        await t.seat(x, a);
      },
      (a, x) => ({ cars: [[a.id, [x.id]]], own: [] }),
    );
    await check(
      async (t, g, a, x, y) => {
        await t.car(x, 1);
        await t.car(y, 1);
        await t.seat(g, x);
        await t.seat(a, y);
      },
      (a, x, y) => ({
        cars: [
          [x.id, []],
          [y.id, [a.id]],
        ],
        own: [],
      }),
    );
    await check(
      async (t, g, a, x) => {
        await t.car(g, 1);
        await t.own(a);
        await t.seat(x, g);
      },
      (a, x) => ({ cars: [[a.id, [x.id]]], own: [] }),
    );
    await check(
      async (t, g, _a, x) => {
        await t.car(x, 1);
        await t.seat(g, x);
      },
      (a, x) => ({ cars: [[x.id, [a.id]]], own: [] }),
    );
  }, 60000);

  it('merges a driver while people get into their car', async () => {
    for (let round = 0; round < 8; round++) {
      const t = await trip(6);
      const [, g, acc, ...r] = t.people as [Guest, Guest, Guest, ...Guest[]];
      await t.car(g, 2);
      if (round % 2) await t.car(acc, 1);
      const [m, ...res] = await Promise.allSettled([
        mergeUser(db, g.id, acc.id),
        ...r.map((u) => t.seat(u, g)),
      ]);
      expect(m.status).toBe('fulfilled');
      for (const r of res)
        expect([200, 404, 409]).toContain(r.status === 'fulfilled' && r.value.status);
      const { cars } = await t.rides(acc);
      expect(cars[0]!.riders.length).toBeLessThanOrEqual(cars[0]!.seats);
      expect((await t.rows()).filter((q) => q.driver_id === g.id)).toEqual([]);
    }
  }, 120000);
});
