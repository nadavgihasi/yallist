import { SPLIT_MAX_LINES } from '@yallist/domain';
import { testClient } from 'hono/testing';
import type { Sql } from 'postgres';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { createDb } from '../db/client';
import { migrate } from '../db/migrate';
import { createTestDatabase, DATABASE_URL, signInAsGuest, testApp } from '../test-db';

describe.skipIf(!DATABASE_URL)("splitting what's left", () => {
  let sql: Sql;
  let drop: () => Promise<void>;
  let app: ReturnType<typeof testApp>;
  let client: ReturnType<typeof testClient<ReturnType<typeof testApp>>>;
  let published: string[] = [];

  beforeAll(async () => {
    ({ sql, drop } = await createTestDatabase());
    await migrate(sql, { dsql: false });
    app = testApp(createDb(sql), async (tripId) => void published.push(tripId));
    client = testClient(app);
  });

  afterAll(() => drop());

  type Guest = Awaited<ReturnType<typeof signInAsGuest>>;
  const as = (user: Guest) => ({ headers: user.headers });
  type Line = {
    itemId: string;
    userId: string;
    held: number;
    add: number;
    list?: 'bring' | 'buy';
  };

  /** A camp trip that `a` organizes, with plain members `b` and `c`. */
  async function trip() {
    const [a, b, c] = (await Promise.all(['a', 'b', 'c'].map((n) => signInAsGuest(app, n)))) as [
      Guest,
      Guest,
      Guest,
    ];
    const res = await client.trips.$post(
      { json: { name: 'צפון', startsOn: '2026-11-05', endsOn: '2026-11-07', template: 'camp' } },
      as(a),
    );
    const data = await res.json();
    for (const user of [b, c]) {
      const joined = await client.invites[':token'].join.$post(
        { param: { token: data.inviteToken }, json: {} },
        as(user),
      );
      expect(joined.status).toBe(200);
    }
    const bring = data.items.filter((i) => i.list === 'bring');
    const singles = bring.filter((i) => i.kind === 'single');
    const qty = bring.find((i) => i.kind === 'qty')!;
    // Room for several turns.
    const grown = await client.trips[':tripId'].items[':itemId'].$patch(
      { param: { tripId: data.trip.id, itemId: qty.id }, json: { quantityNeeded: 6 } },
      as(a),
    );
    expect(grown.status).toBe(200);
    return {
      a,
      b,
      c,
      tripId: data.trip.id,
      single: singles[0]!,
      other: singles[1]!,
      third: singles[2]!,
      qty: { ...qty, quantityNeeded: 6 },
      each: bring.find((i) => i.kind === 'each')!,
      buy: data.items.find((i) => i.list === 'buy' && i.kind === 'single')!,
      buys: data.items.filter((i) => i.list === 'buy' && i.kind === 'single'),
    };
  }

  const send = (user: Guest, tripId: string, lines: Line[]) =>
    client.trips[':tripId'].claims.$post({ param: { tripId }, json: { lines } }, as(user));
  const split = async (user: Guest, tripId: string, lines: Line[]) => {
    const res = await send(user, tripId, lines);
    expect(res.status).toBe(200);
    return res.json();
  };
  const line = (item: { id: string }, user: Guest, add = 1, held = 0): Line => ({
    itemId: item.id,
    userId: user.id,
    held,
    add,
  });
  const toBuy = (item: { id: string }, user: Guest): Line => ({ ...line(item, user), list: 'buy' });
  const startRun = (user: Guest, tripId: string, itemIds: string[]) =>
    client.trips[':tripId'].runs.$post({ param: { tripId }, json: { itemIds } }, as(user));
  const buyIt = (user: Guest, tripId: string, itemId: string) =>
    client.trips[':tripId'].expenses.$post(
      {
        param: { tripId },
        json: { description: 'x', amountAgorot: 100, shares: [user.id], itemId },
      },
      as(user),
    );
  const claim = (user: Guest, tripId: string, itemId: string, quantity: number) =>
    client.trips[':tripId'].items[':itemId'].claim.$put(
      { param: { tripId, itemId }, json: { quantity } },
      as(user),
    );
  const claimsOf = async (user: Guest, tripId: string, itemId?: string) => {
    const res = await client.trips[':tripId'].$get({ param: { tripId } }, as(user));
    return (await res.json()).claims.filter((cl) => !itemId || cl.itemId === itemId);
  };
  const claimLog = (tripId: string) =>
    sql<{ actor: string; to_user: string | null; payload: Record<string, unknown> }[]>`
      select actor, to_user, payload from activity
      where trip_id = ${tripId} and type = 'claim_set'
      order by payload->>'itemId', to_user`;
  const total = (claims: { quantity: number }[]) => claims.reduce((n, c) => n + c.quantity, 0);

  it('takes what a guest picked on the invite once they join, and only once', async () => {
    const { a, b, tripId } = await trip();
    const { inviteToken } = await (
      await client.trips[':tripId'].$get({ param: { tripId } }, as(a))
    ).json();
    // Leave little enough missing for the preview to name both lists.
    const all = await (await client.trips[':tripId'].$get({ param: { tripId } }, as(a))).json();
    const keep = ['bring', 'buy'].flatMap((list) =>
      all.items.filter((i) => i.list === list && i.kind !== 'each').slice(0, 2),
    );
    for (const i of all.items)
      if (!keep.some((k) => k.id === i.id))
        await client.trips[':tripId'].items[':itemId'].$delete(
          { param: { tripId, itemId: i.id } },
          as(a),
        );
    const preview = await (
      await client.invites[':token'].$get({ param: { token: inviteToken } })
    ).json();
    expect(new Set(preview.picks.map((p) => p.list))).toEqual(new Set(['bring', 'buy']));
    expect(preview.picks).toHaveLength(4);

    const guest = await signInAsGuest(app, 'guest');
    const lines: Line[] = preview.picks.map((p) => ({
      itemId: p.id,
      list: p.list,
      userId: guest.id,
      held: 0,
      add: p.left,
    }));
    expect((await send(guest, tripId, lines)).status).toBe(404);
    await client.invites[':token'].join.$post(
      { param: { token: inviteToken }, json: {} },
      as(guest),
    );
    const gone = preview.picks[0]!;
    expect((await claim(b, tripId, gone.id, gone.left)).status).toBe(200);
    const first = await split(guest, tripId, lines);
    expect(first.skipped.map((l) => l.itemId)).toEqual([gone.id]);
    expect(first.given).toHaveLength(3);
    const logged = async () =>
      Number((await sql`select count(*) from activity where trip_id = ${tripId}`)[0]!.count);
    const before = await logged();
    expect(await split(guest, tripId, lines)).toEqual(first);
    expect(await logged()).toBe(before);
  });

  it('hands out many items at once, as ordinary claims given by the caller', async () => {
    const { a, b, c, tripId, single, other, qty } = await trip();
    published = [];
    const result = await split(a, tripId, [
      line(single, b),
      line(other, a),
      line(qty, b, 1),
      line(qty, c, 1),
    ]);
    expect(result).toEqual({
      given: [
        { itemId: single.id, userId: b.id, quantity: 1 },
        { itemId: other.id, userId: a.id, quantity: 1 },
        { itemId: qty.id, userId: b.id, quantity: 1 },
        { itemId: qty.id, userId: c.id, quantity: 1 },
      ],
      skipped: [],
    });
    expect(published).toEqual([tripId]);

    expect(await claimsOf(c, tripId, single.id)).toMatchObject([
      { userId: b.id, quantity: 1, assignedBy: a.id },
    ]);
    // The caller's own line is theirs, taken by them.
    expect((await claimsOf(c, tripId, other.id))[0]).not.toHaveProperty('assignedBy');

    const log = await claimLog(tripId);
    expect(log).toHaveLength(4);
    expect(log.every((e) => e.actor === a.id && !('userId' in e.payload))).toBe(true);
    expect(log.map((e) => [e.payload.itemId, e.to_user])).toEqual(
      expect.arrayContaining([
        [single.id, b.id],
        [other.id, null],
        [qty.id, b.id],
        [qty.id, c.id],
      ]),
    );

    // Its owner releases it like any other.
    expect((await claim(b, tripId, single.id, 0)).status).toBe(200);
    expect(await claimsOf(a, tripId, single.id)).toEqual([]);
  });

  it('adds nothing and logs nothing when sent again', async () => {
    const { a, b, c, tripId, single, qty } = await trip();
    const lines = [line(single, b), line(qty, c, 2)];
    const first = await split(a, tripId, lines);
    const claims = await claimsOf(a, tripId);
    expect(await split(a, tripId, lines)).toEqual(first);
    expect(await claimsOf(a, tripId)).toEqual(claims);
    expect(await claimLog(tripId)).toHaveLength(2);
  });

  it('grows a claim, unpacking it and keeping who gave it', async () => {
    const { a, b, c, tripId, qty } = await trip();
    await split(b, tripId, [line(qty, c)]);
    await claim(a, tripId, qty.id, 1);
    for (const user of [a, c]) {
      const packed = await client.trips[':tripId'].items[':itemId'].packed.$put(
        { param: { tripId, itemId: qty.id }, json: { packed: true } },
        as(user),
      );
      expect(packed.status).toBe(200);
    }
    // a grows their own and c's, so c's is now a's doing.
    const result = await split(a, tripId, [line(qty, a, 1, 1), line(qty, c, 1, 1)]);
    expect(result.skipped).toEqual([]);
    const claims = await claimsOf(a, tripId, qty.id);
    expect(claims).toHaveLength(2);
    expect(claims.find((cl) => cl.userId === a.id)).toEqual({
      itemId: qty.id,
      userId: a.id,
      quantity: 2,
      arrived: false,
      packed: false,
    });
    expect(claims.find((cl) => cl.userId === c.id)).toMatchObject({
      quantity: 2,
      packed: false,
      assignedBy: a.id,
    });

    // Growing my own keeps the record of who gave it to me.
    await split(c, tripId, [line(qty, c, 1, 2)]);
    expect((await claimsOf(a, tripId, qty.id)).find((cl) => cl.userId === c.id)).toMatchObject({
      quantity: 3,
      assignedBy: a.id,
    });
  });

  it('hands out what to bring and what to buy together, once', async () => {
    const { a, b, c, tripId, single, buys } = await trip();
    published = [];
    const lines = [line(single, b), toBuy(buys[0]!, b), toBuy(buys[1]!, c)];
    const first = await split(a, tripId, lines);
    expect(first.skipped).toEqual([]);
    expect(first.given.map((g) => g.userId)).toEqual([b.id, b.id, c.id]);
    expect(published).toEqual([tripId]);
    expect(await claimsOf(c, tripId, buys[1]!.id)).toMatchObject([
      { userId: c.id, quantity: 1, assignedBy: a.id },
    ]);
    // Saying who buys spends nothing.
    const data = await (await client.trips[':tripId'].$get({ param: { tripId } }, as(a))).json();
    expect(data.expenses).toEqual([]);

    expect(await split(a, tripId, lines)).toEqual(first);
    expect((await claimLog(tripId)).map((e) => e.to_user).sort()).toEqual(
      [b.id, b.id, c.id].sort(),
    );

    // Theirs to buy until they release it.
    expect(await (await startRun(b, tripId, [buys[1]!.id])).json()).toMatchObject({
      run: null,
      skipped: [{ itemId: buys[1]!.id, claimedBy: c.id }],
    });
    expect((await claim(c, tripId, buys[1]!.id, 0)).status).toBe(200);
    expect(await (await startRun(b, tripId, [buys[1]!.id])).json()).toMatchObject({
      claimed: [buys[1]!.id],
    });
  });

  it('skips shopping that is bought, being bought, or on the other list', async () => {
    const { a, b, c, tripId, single, other, buys } = await trip();
    const [bought, inRun, plain, fine] = buys.map((i) => ({ id: i.id })) as [
      { id: string },
      { id: string },
      { id: string },
      { id: string },
    ];
    expect((await buyIt(b, tripId, bought.id)).status).toBe(201);
    expect((await startRun(b, tripId, [inRun.id])).status).toBe(200);
    const moved = await client.trips[':tripId'].items[':itemId'].$patch(
      { param: { tripId, itemId: single.id }, json: { list: 'buy' } },
      as(a),
    );
    expect(moved.status).toBe(200);
    const lines = [
      toBuy(bought, c),
      toBuy(inRun, c),
      line(plain, c), // an app that knows of gear only
      line(single, c), // on the buy list since the draft
      toBuy(other, c), // on the equipment list
      toBuy(fine, c),
    ];
    const result = await split(a, tripId, lines);
    expect(result.given).toEqual([{ itemId: fine.id, userId: c.id, quantity: 1 }]);
    expect(result.skipped).toHaveLength(5);
  });

  it('leaves one holder when it races a shopping run or a purchase', async () => {
    for (let round = 0; round < 5; round++) {
      const { a, b, c, tripId, buys } = await trip();
      const [run, purchase] = [buys[0]!.id, buys[1]!.id];
      const statuses = (
        await Promise.all([
          send(a, tripId, [toBuy(buys[0]!, c), toBuy(buys[1]!, c)]),
          startRun(b, tripId, [run]),
          buyIt(b, tripId, purchase),
        ])
      ).map((r) => r.status);
      expect(statuses[0]).toBe(200);
      expect(statuses.every((s) => s < 500)).toBe(true);
      expect(await claimsOf(a, tripId, run)).toHaveLength(1);
      expect((await claimsOf(a, tripId, purchase)).length).toBeLessThanOrEqual(1);
    }
  });

  it('adds only what is still missing', async () => {
    const { a, b, c, tripId, qty } = await trip();
    const needed = qty.quantityNeeded;
    await claim(b, tripId, qty.id, needed - 1);
    const result = await split(a, tripId, [line(qty, c, 3), line(qty, a, 1)]);
    expect(result).toEqual({
      given: [{ itemId: qty.id, userId: c.id, quantity: 1 }],
      skipped: [{ itemId: qty.id, userId: a.id }],
    });
    expect(total(await claimsOf(a, tripId, qty.id))).toBe(needed);
    // Sent again: what was partly given is still given, and nothing more is.
    expect(await split(a, tripId, [line(qty, c, 3)])).toEqual({
      given: [{ itemId: qty.id, userId: c.id, quantity: 1 }],
      skipped: [],
    });
    expect(await claimLog(tripId)).toHaveLength(2);
  });

  it('skips what can no longer be given, and gives the rest', async () => {
    const { a, b, c, tripId, single, other, third, qty, each, buy } = await trip();
    const stranger = await signInAsGuest(app, 'stranger');
    const elsewhere = await trip();
    await claim(b, tripId, single.id, 1);
    await client.trips[':tripId'].items[':itemId'].$delete(
      { param: { tripId, itemId: other.id } },
      as(a),
    );
    await client.trips[':tripId'].members[':userId'].$delete(
      { param: { tripId, userId: c.id } },
      as(a),
    );
    const lines = [
      line(single, a), // covered
      line(other, a), // deleted
      line(elsewhere.single, a), // another trip's
      line(each, a), // everyone brings their own
      line(buy, a), // the buy list
      line(third, c), // no longer a member
      line(third, stranger), // never was one
      line(qty, b, 1, 1), // released since the draft
      line(third, b), // fine
    ];
    const result = await split(a, tripId, lines);
    expect(result.given).toEqual([{ itemId: third.id, userId: b.id, quantity: 1 }]);
    expect(result.skipped).toEqual(
      lines.slice(0, -1).map(({ itemId, userId }) => ({ itemId, userId })),
    );
    expect(await claimLog(tripId)).toHaveLength(2);
    expect(await claimsOf(a, tripId)).toHaveLength(2);
  });

  it('takes 1 to 200 lines, each item and person once', async () => {
    const { a, b, tripId, single } = await trip();
    const many = Array.from({ length: SPLIT_MAX_LINES + 1 }, () =>
      line({ id: crypto.randomUUID() }, b),
    );
    expect((await send(a, tripId, many)).status).toBe(400);
    expect((await send(a, tripId, [])).status).toBe(400);
    expect((await send(a, tripId, [line(single, b), line(single, b)])).status).toBe(400);
    expect((await send(a, tripId, [line(single, b, 0)])).status).toBe(400);
    expect(await claimsOf(a, tripId)).toEqual([]);

    const most = await split(a, tripId, many.slice(1));
    expect(most.skipped).toHaveLength(SPLIT_MAX_LINES);
  });

  it('is for active members only', async () => {
    const { a, b, tripId, single } = await trip();
    const stranger = await signInAsGuest(app, 'stranger');
    const res = await send(stranger, tripId, [line(single, a)]);
    expect(res.status).toBe(404);
    expect(await res.json()).toEqual({ error: 'Trip not found' });
    expect(await claimsOf(b, tripId)).toEqual([]);
  });

  it("never over-claims in a race with someone's claim or a second split", async () => {
    for (let round = 0; round < 5; round++) {
      const { a, b, c, tripId, single, other, qty } = await trip();
      const needed = qty.quantityNeeded;
      const [first, second, taken] = await Promise.all([
        send(a, tripId, [line(single, b), line(other, c), line(qty, b, needed)]),
        send(b, tripId, [line(qty, a, needed), line(other, a), line(single, c)]),
        claim(c, tripId, qty.id, 1),
      ]);
      expect([first.status, second.status]).toEqual([200, 200]);
      expect([200, 409]).toContain(taken.status);
      expect(total(await claimsOf(a, tripId, qty.id))).toBe(needed);
      expect(await claimsOf(a, tripId, single.id)).toHaveLength(1);
      expect(await claimsOf(a, tripId, other.id)).toHaveLength(1);
    }
  });

  it('waits for a claim being written on an item, and counts it', async () => {
    const { a, b, c, tripId, qty } = await trip();
    // As the claim route does, held open while the split arrives: the item locked, then the claim.
    let write = () => {};
    let locked = () => {};
    const isLocked = new Promise<void>((resolve) => (locked = resolve));
    const released = new Promise<void>((resolve) => (write = resolve));
    const claiming = sql.begin(async (tx) => {
      await tx`select id from items where id = ${qty.id} for update`;
      locked();
      await released;
      await tx`insert into claims (item_id, user_id, quantity) values (${qty.id}, ${c.id}, 4)`;
    });
    await isLocked;
    const splitting = split(a, tripId, [line(qty, b, 6)]);
    await new Promise((resolve) => setTimeout(resolve, 200));
    write();
    await claiming;
    expect((await splitting).given).toEqual([{ itemId: qty.id, userId: b.id, quantity: 2 }]);
  });

  // Plain Postgres can deadlock the three, through the trip row that leaving locks and every
  // activity row refers to: `transact` retries, after Postgres takes a second to notice.
  it(
    'gets along with an item being deleted and a member leaving meanwhile',
    { timeout: 20_000 },
    async () => {
      for (let round = 0; round < 5; round++) {
        const { a, b, c, tripId, single, other } = await trip();
        const [result, deleted, left] = await Promise.all([
          send(a, tripId, [line(single, b), line(other, c)]),
          client.trips[':tripId'].items[':itemId'].$delete(
            { param: { tripId, itemId: single.id } },
            as(b),
          ),
          client.trips[':tripId'].leave.$post({ param: { tripId } }, as(c)),
        ]);
        expect([result.status, deleted.status, left.status]).toEqual([200, 204, 200]);
        // Whichever came first, the one who left holds nothing and the deleted item is gone.
        expect((await claimsOf(a, tripId)).filter((cl) => cl.userId === c.id)).toEqual([]);
        expect(await claimsOf(a, tripId, single.id)).toEqual([]);
      }
    },
  );
});
