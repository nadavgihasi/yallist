import { seatsTaken } from '@yallist/domain';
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
      bring: (u: Guest, count: number) =>
        client.trips[':tripId'].rides.companions.$put({ param, json: { count } }, as(u)),
      /** As stored, whatever the member's status. */
      stored: async (u: Guest) =>
        (
          await sql`select companions from trip_members
            where trip_id = ${param.tripId} and user_id = ${u.id}`
        )[0]?.companions as number | null | undefined,
      log: () =>
        sql`select payload, actor, to_user from activity
          where trip_id = ${param.tripId} and type = 'companions_changed' order by created_at`,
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
    expect(await t.rides(o)).toEqual({ cars: [], own: [], companions: {} });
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

  /** The seats the riders of `d`'s car take, as the card counts them. */
  async function taken(t: Awaited<ReturnType<typeof trip>>, d: Guest) {
    const rides = await t.rides(d);
    const car = rides.cars.find((c) => c.driverId === d.id)!;
    return seatsTaken(car, rides.companions);
  }

  it('gives a member a seat for each who comes with them, or none', async () => {
    const t = await trip(5);
    const [a, b, x, y] = t.people as [Guest, Guest, Guest, Guest];
    await t.car(a, 2);
    await t.car(b, 4);
    await t.bring(x, 2);
    await t.bring(y, 1);
    expect(statusOf(await t.seat(x, a))).toBe(409);
    await t.seat(x, b);
    expect(statusOf(await t.seat(x, a))).toBe(409);
    expect((await t.rides(a)).cars.map((c) => c.riders)).toEqual([[], [x.id]]);
    expect(statusOf(await t.seat(y, a))).toBe(200);
    expect(await taken(t, a)).toBe(2);
    expect((await t.rides(a)).companions).toEqual({ [x.id]: 2, [y.id]: 1 });
  });

  it('never splits the last seats between parties racing for them', async () => {
    for (let round = 0; round < 5; round++) {
      const t = await trip(7);
      const [d, ...rest] = t.people as [Guest, ...Guest[]];
      await t.car(d, 4);
      for (const u of rest) await t.bring(u, 1);
      const got = (await Promise.all(rest.map((u) => t.seat(u, d)))).map(statusOf).sort();
      expect(got).toEqual([200, 200, 409, 409, 409, 409]);
      expect(await taken(t, d)).toBe(4);
    }
  }, 60000);

  it('gives the last seat to a rider who adds someone or to one who joins, not both', async () => {
    for (let round = 0; round < 8; round++) {
      const t = await trip(3);
      const [d, r, j] = t.people as [Guest, Guest, Guest];
      await t.car(d, 2);
      await t.seat(r, d);
      const got = (await Promise.all([t.bring(r, 1), t.seat(j, d)])).map(statusOf).sort();
      expect(got).toEqual([200, 409]);
      expect(await taken(t, d)).toBe(2);
    }
  }, 60000);

  it('checks the seat of someone who adds a person while taking it on another device', async () => {
    for (let round = 0; round < 12; round++) {
      const t = await trip(2);
      const [d, u] = t.people as [Guest, Guest];
      await t.car(d, 1);
      const both = [() => t.bring(u, 1), () => t.seat(u, d)];
      if (round % 2) both.reverse();
      const got = (await Promise.all(both.map((f) => f()))).map(statusOf).sort();
      expect(got).toEqual([200, 409]);
      expect(await taken(t, d)).toBeLessThanOrEqual(1);
    }
  }, 60000);

  it('refuses to add a person in a full car, or to offer fewer seats than are taken', async () => {
    const t = await trip(3);
    const [d, r] = t.people as [Guest, Guest, Guest];
    await t.car(d, 3);
    await t.bring(r, 1);
    await t.seat(r, d);
    expect(statusOf(await t.bring(r, 2))).toBe(200);
    expect(statusOf(await t.bring(r, 3))).toBe(409);
    expect(await t.stored(r)).toBe(2);
    expect((await t.log()).map((l) => l.payload)).toEqual([
      { from: 0, to: 1 },
      { from: 1, to: 2 },
    ]);
    expect(statusOf(await t.car(d, 2))).toBe(409);
    expect((await t.rides(d)).cars[0]!.seats).toBe(3);
  });

  it('lets everyone out of a car an older API overfilled, and nobody further in', async () => {
    const t = await trip(3);
    const [d, r, j] = t.people as [Guest, Guest, Guest];
    await t.car(d, 3);
    await t.seat(r, d);
    await sql`update trip_members set companions = 5
      where trip_id = ${t.param.tripId} and user_id = ${r.id}`;
    expect(statusOf(await t.seat(j, d))).toBe(409);
    expect(statusOf(await t.bring(r, 6))).toBe(409);
    const moved = await client.trips[':tripId'].rides.mine.$put(
      { param: t.param, json: { kind: 'car', seats: 3, place: 'x', leavesAt: null } },
      as(d),
    );
    expect(moved.status).toBe(200);
    expect(statusOf(await t.car(d, 4))).toBe(200);
    expect(statusOf(await t.bring(r, 4))).toBe(200);
    expect(await t.stored(r)).toBe(4);
  });

  it("isn't limited by a seat an older API left in a removed driver's car", async () => {
    const t = await trip(2);
    const [r, d] = t.people as [Guest, Guest];
    await t.car(d, 1);
    await t.seat(r, d);
    expect(statusOf(await t.bring(r, 1))).toBe(409);
    await sql`update trip_members set status = 'removed', removed_reason = 'left'
      where trip_id = ${t.param.tripId} and user_id = ${d.id}`;
    expect(statusOf(await t.bring(r, 1))).toBe(200);
  });

  it('keeps the number whatever the ride, also through the requests of an older app', async () => {
    const t = await trip(4);
    const [o, u, d] = t.people as [Guest, Guest, Guest, Guest];
    expect(statusOf(await t.bring(u, 2))).toBe(200);
    const kept = async () => expect((await t.rides(o)).companions).toEqual({ [u.id]: 2 });
    await kept();
    await t.car(d, 4);
    await t.seat(u, d);
    await kept();
    await t.undo(u, 'seat');
    await t.own(u);
    await kept();
    await t.undo(u, 'own');
    await t.car(u, 2);
    await kept();
    await t.undo(u, 'car');
    await t.seat(u, d);
    await t.undo(d, 'car');
    await kept();
    await t.car(d, 4);
    await t.seat(u, d);
    await client.trips[':tripId'].leave.$post({ param: t.param }, as(d));
    await kept();
  });

  it('clears the number on a change of status', async () => {
    const t = await trip(5);
    const [o, leaves, removed, asks, old] = t.people as [Guest, Guest, Guest, Guest, Guest];
    for (const u of [leaves, removed, asks, old]) await t.bring(u, 2);
    await client.trips[':tripId'].leave.$post({ param: t.param }, as(leaves));
    expect(await t.stored(leaves)).toBeNull();
    const member = (u: Guest) => ({ param: { ...t.param, userId: u.id } });
    await client.trips[':tripId'].members[':userId'].$delete(member(removed), as(o));
    expect(await t.stored(removed)).toBeNull();
    await sql`update trip_members set status = 'pending'
      where trip_id = ${t.param.tripId} and user_id = ${asks.id}`;
    const declined = await client.trips[':tripId'].members[':userId'].decline.$post(
      member(asks),
      as(o),
    );
    expect(declined.status).toBe(200);
    expect(await t.stored(asks)).toBeNull();
    // As an older API removes a member: the number stays, hidden, until they come back.
    await sql`update trip_members set status = 'removed', removed_reason = 'left'
      where trip_id = ${t.param.tripId} and user_id = ${old.id}`;
    expect((await t.rides(o)).companions).toEqual({});
    await t.join(old);
    expect(await t.stored(old)).toBeNull();
  });

  it('logs each change once, with no id in it, and takes 0 to 7 from members only', async () => {
    const t = await trip(2);
    const [, u] = t.people as [Guest, Guest];
    published.length = 0;
    await t.bring(u, 3);
    expect(published).toEqual([t.param.tripId]);
    await t.bring(u, 3);
    await t.bring(u, 0);
    expect(await t.stored(u)).toBeNull();
    expect([...(await t.log())]).toEqual([
      { payload: { from: 0, to: 3 }, actor: u.id, to_user: null },
      { payload: { from: 3, to: 0 }, actor: u.id, to_user: null },
    ]);
    for (const count of [8, -1, 1.5]) expect(statusOf(await t.bring(u, count))).toBe(400);
    expect(statusOf(await t.bring(await signInAsGuest(app, 'out'), 1))).toBe(404);
    const data = await (await client.trips[':tripId'].$get({ param: t.param }, as(u))).json();
    for (const m of data.members) expect(m).not.toHaveProperty('companions');
  });

  it('gives merged accounts the larger number of their memberships that count', async () => {
    const check = async (
      guest: number,
      account: number | 'not in the trip',
      removed: 'guest' | 'account' | undefined,
      want: number | null,
    ) => {
      const t = await trip(account === 'not in the trip' ? 2 : 3);
      const [, g] = t.people as [Guest, Guest];
      const acc = t.people[2] ?? (await signInAsGuest(app, 'acc'));
      if (guest) await t.bring(g, guest);
      if (account !== 'not in the trip' && account) await t.bring(acc, account);
      // As an older API removes a member: their number stays on the row.
      if (removed) {
        const gone = removed === 'guest' ? g : acc;
        await sql`update trip_members set status = 'removed', removed_reason = 'left'
          where trip_id = ${t.param.tripId} and user_id = ${gone.id}`;
      }
      await mergeUser(db, g.id, acc.id);
      expect(await t.stored(acc)).toBe(want);
    };
    await check(2, 'not in the trip', undefined, 2);
    await check(2, 1, undefined, 2);
    await check(1, 3, undefined, 3);
    await check(0, 2, undefined, 2);
    await check(2, 0, undefined, 2);
    await check(0, 0, undefined, null);
    await check(3, 1, 'guest', 1);
    await check(1, 3, 'account', 1);
  }, 60000);

  it('takes the seat of a merged account whose number no longer fits, and nobody else', async () => {
    const t = await trip(4);
    const [d, g, acc, x] = t.people as [Guest, Guest, Guest, Guest];
    await t.car(d, 3);
    await t.seat(acc, d);
    await t.seat(x, d);
    await t.bring(g, 2);
    await mergeUser(db, g.id, acc.id);
    const rides = await t.rides(d);
    expect(rides.cars[0]!.riders).toEqual([x.id]);
    expect(rides.companions).toEqual({ [acc.id]: 2 });
  });

  it('never overfills a car by merging while someone gets in', async () => {
    for (let round = 0; round < 8; round++) {
      const t = await trip(4);
      const [d, g, acc, j] = t.people as [Guest, Guest, Guest, Guest];
      await t.car(d, 3);
      await t.seat(acc, d);
      await t.bring(g, 2);
      const [merged, joined] = await Promise.allSettled([
        mergeUser(db, g.id, acc.id),
        t.seat(j, d),
      ]);
      expect(merged.status).toBe('fulfilled');
      expect([200, 409]).toContain(joined.status === 'fulfilled' && joined.value.status);
      expect(await taken(t, d)).toBeLessThanOrEqual(3);
    }
  }, 120000);
});
