import { randomUUID } from 'node:crypto';

import { testClient } from 'hono/testing';
import type { Sql } from 'postgres';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { createDb } from '../db/client';
import { migrate } from '../db/migrate';
import { createTestDatabase, DATABASE_URL, signInAsGuest, testApp } from '../test-db';

type Guest = Awaited<ReturnType<typeof signInAsGuest>>;
type Send = () => Promise<Response>;

describe.skipIf(!DATABASE_URL)('an item or a category sent twice', () => {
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

  const as = (user: Guest) => ({ headers: user.headers });
  async function trip() {
    const [a, b] = await Promise.all([signInAsGuest(app, 'a'), signInAsGuest(app, 'b')]);
    const json = {
      name: 'צפון',
      startsOn: '2026-11-05',
      endsOn: '2026-11-07',
      template: 'blank' as const,
    };
    const { trip, inviteToken } = await (await client.trips.$post({ json }, as(a))).json();
    await client.invites[':token'].join.$post({ param: { token: inviteToken }, json: {} }, as(b));
    return { a, b, tripId: trip.id };
  }
  const sendItem = (
    user: Guest,
    tripId: string,
    json: { id?: string; name?: string; categoryId?: string; list?: 'bring' | 'buy' },
  ) =>
    client.trips[':tripId'].items.$post(
      { param: { tripId }, json: { list: 'bring', name: 'אוהל', kind: 'single', ...json } },
      as(user),
    );
  const sendCategory = (user: Guest, tripId: string, json: { id?: string; name?: string }) =>
    client.trips[':tripId'].categories.$post(
      { param: { tripId }, json: { list: 'bring', name: 'לינה', ...json } },
      as(user),
    );
  const senders = { item: sendItem, category: sendCategory };
  const remove = {
    item: (user: Guest, tripId: string, itemId: string) =>
      client.trips[':tripId'].items[':itemId'].$delete({ param: { tripId, itemId } }, as(user)),
    category: (user: Guest, tripId: string, categoryId: string) =>
      client.trips[':tripId'].categories[':categoryId'].$delete(
        { param: { tripId, categoryId } },
        as(user),
      ),
  };
  const answer = async (res: Response) => ({ status: res.status, body: await res.json() });
  const stored = async (tripId: string) => ({
    item: (await sql`select id from items where trip_id = ${tripId} and deleted_at is null`).length,
    category: (await sql`select id from trip_categories where trip_id = ${tripId}`).length,
    log: (
      await sql`
        select type from activity
        where trip_id = ${tripId} and type in ('item_added', 'category_added')
        order by created_at, id`
    ).map((l) => l.type as string),
  });

  const kinds = ['item', 'category'] as const;
  const orders: [string, (send: Send) => Promise<Response[]>][] = [
    ['one after the other', async (send) => [await send(), await send()]],
    ['at once', (send) => Promise.all([send(), send()])],
  ];

  describe.each(kinds)('%s', (kind) => {
    const send = senders[kind];

    it.each(orders)('is added and logged once, %s', async (_, twice) => {
      const { a, tripId } = await trip();
      const id = randomUUID();
      const sent = await twice(async () => send(a, tripId, { id }));
      const [first, second] = await Promise.all(sent.map(answer));
      expect(first).toMatchObject({ status: 201, body: { id } });
      expect(second).toEqual(first);
      const after = await stored(tripId);
      expect(after[kind]).toBe(1);
      expect(after.log).toEqual([`${kind}_added`]);
    });

    it('is answered as it is now, not as the repeat says', async () => {
      const { a, tripId } = await trip();
      const id = randomUUID();
      await send(a, tripId, { id, name: 'ראשון' });
      const again = await answer(await send(a, tripId, { id: id.toUpperCase(), name: 'שני' }));
      expect(again).toMatchObject({ status: 201, body: { id, name: 'ראשון' } });
    });

    it('is not brought back once it was deleted', async () => {
      const { a, tripId } = await trip();
      const id = randomUUID();
      await send(a, tripId, { id });
      expect((await remove[kind](a, tripId, id)).status).toBe(204);
      expect((await send(a, tripId, { id })).status).toBe(410);
      expect((await stored(tripId))[kind]).toBe(0);
    });

    it("tells nothing about someone else's, or another trip's", async () => {
      const [{ a, b, tripId }, other] = [await trip(), await trip()];
      const id = randomUUID();
      await send(a, tripId, { id, name: 'סוד' });
      const refused = { status: 409, body: { error: 'Id already used' } };
      expect(await answer(await send(b, tripId, { id }))).toEqual(refused);
      expect(await answer(await send(other.a, other.tripId, { id }))).toEqual(refused);
      expect((await stored(other.tripId))[kind]).toBe(0);
      expect((await stored(tripId)).log).toEqual([`${kind}_added`]);
    });

    it('is added each time without an id', async () => {
      const { a, tripId } = await trip();
      await send(a, tripId, { name: 'א' });
      await send(a, tripId, { name: 'ב' });
      expect((await stored(tripId))[kind]).toBe(2);
    });
  });

  it('answers a repeated item whose category is gone by now', async () => {
    const { a, tripId } = await trip();
    const categoryId = (await (await sendCategory(a, tripId, {})).json()).id;
    const id = randomUUID();
    await sendItem(a, tripId, { id, categoryId });
    await remove.category(a, tripId, categoryId);
    expect((await sendItem(a, tripId, { id, categoryId })).status).toBe(201);
    expect((await stored(tripId)).item).toBe(1);
  });
});
