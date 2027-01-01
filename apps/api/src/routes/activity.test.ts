import { testClient } from 'hono/testing';
import type { Sql } from 'postgres';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { mergeUser } from '../dal/profiles';
import { createDb } from '../db/client';
import { migrate } from '../db/migrate';
import type { MoneyEntry } from '../money-history';
import { createTestDatabase, DATABASE_URL, signInAsGuest, testApp } from '../test-db';

describe.skipIf(!DATABASE_URL)('money history', () => {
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

  /** A trip with two active members; `a` organizes. */
  async function trip() {
    const a = await signInAsGuest(app, 'דנה');
    const b = await signInAsGuest(app, 'רון');
    const res = await client.trips.$post(
      { json: { name: 'Grill', startsOn: '2026-11-05', endsOn: '2026-11-05', template: 'blank' } },
      as(a),
    );
    const data = await res.json();
    await client.invites[':token'].join.$post(
      { param: { token: data.inviteToken }, json: {} },
      as(b),
    );
    return { a, b, tripId: data.trip.id, inviteToken: data.inviteToken };
  }

  const history = (user: Guest, tripId: string, cursor?: string) =>
    client.trips[':tripId'].activity.$get(
      { param: { tripId }, query: { filter: 'money', ...(cursor && { cursor }) } },
      as(user),
    );
  async function page(user: Guest, tripId: string, cursor?: string) {
    const res = await history(user, tripId, cursor);
    expect(res.status).toBe(200);
    const body: { entries: MoneyEntry[]; nextCursor: string | null } = await res.json();
    return body;
  }

  const addExpense = async (user: Guest, tripId: string, shares: string[]) =>
    (
      await client.trips[':tripId'].expenses.$post(
        { param: { tripId }, json: { description: 'פחמים', amountAgorot: 900, shares } },
        as(user),
      )
    ).json();
  const edit = async (
    user: Guest,
    tripId: string,
    expenseId: string,
    json: {
      description?: string;
      amountAgorot?: number;
      paidBy?: string;
      shares?: string[];
      weights?: Record<string, number>;
      parts?: { label: string; amountAgorot: number; shares: string[] }[];
      spentOn?: string;
    },
  ) => {
    const res = await client.trips[':tripId'].expenses[':expenseId'].$patch(
      { param: { tripId, expenseId }, json },
      as(user),
    );
    expect(res.status).toBe(200);
    return res.json();
  };
  const pay = async (user: Guest, tripId: string, toUser: string) =>
    (
      await client.trips[':tripId'].payments.$post(
        { param: { tripId }, json: { toUser, amountAgorot: 400 } },
        as(user),
      )
    ).json();
  const unpay = (user: Guest, tripId: string, paymentId: string) =>
    client.trips[':tripId'].payments[':paymentId'].$delete(
      { param: { tripId, paymentId } },
      as(user),
    );

  /** A row as an older API wrote it, or at a chosen microsecond. */
  const log = (
    tripId: string,
    actor: string,
    type: string,
    payload: Record<string, unknown>,
    at = '2026-11-01 10:00:00+00',
  ) => sql`
    insert into activity (trip_id, actor, type, payload, created_at)
    values (${tripId}, ${actor}, ${type}, ${JSON.stringify(payload)}::text::jsonb, ${at}::text::timestamptz)`;

  it('lists adds, edits and deletes newest first, with names and amounts', async () => {
    const { a, b, tripId } = await trip();
    const expense = await addExpense(a, tripId, [a.id, b.id]);
    await edit(a, tripId, expense.id, { amountAgorot: 1200, description: 'קרח' });
    const before = await page(b, tripId);
    expect(before.entries.map((e) => e.exists)).toEqual([true, true]);
    await client.trips[':tripId'].expenses[':expenseId'].$delete(
      { param: { tripId, expenseId: expense.id } },
      as(a),
    );

    const { entries, nextCursor } = await page(b, tripId);
    const common = {
      id: expect.any(String),
      at: expect.any(String),
      actorId: a.id,
      expenseId: expense.id,
      exists: false,
    };
    expect(entries).toEqual([
      { ...common, kind: 'expense_deleted', name: 'קרח', amountAgorot: 1200 },
      {
        ...common,
        kind: 'expense_edited',
        name: 'קרח',
        fromAgorot: 900,
        amountAgorot: 1200,
        changed: { payer: false, split: false, details: true },
      },
      { ...common, kind: 'expense_added', name: 'פחמים', amountAgorot: 900 },
    ]);
    expect(nextCursor).toBeNull();
  });

  it('flags a change of payer, split, and name or date', async () => {
    const { a, b, tripId } = await trip();
    const expense = await addExpense(a, tripId, [a.id, b.id]);
    await edit(a, tripId, expense.id, { paidBy: b.id });
    await edit(a, tripId, expense.id, { weights: { [a.id]: 2 } });
    await edit(a, tripId, expense.id, { shares: [a.id] });
    await edit(a, tripId, expense.id, { spentOn: '2026-11-04' });

    const { entries } = await page(a, tripId);
    const flags = entries.flatMap((e) => (e.kind === 'expense_edited' ? [e.changed] : []));
    const none = { payer: false, split: false, details: false };
    expect(flags.reverse()).toEqual([
      { ...none, payer: true },
      { ...none, split: true },
      { ...none, split: true },
      { ...none, details: true },
    ]);
  });

  it('leaves out a save that changed nothing', async () => {
    const { a, b, tripId } = await trip();
    const expense = await addExpense(a, tripId, [a.id, b.id]);
    // As older builds send it: every field, the shares in any order.
    const same = await edit(a, tripId, expense.id, {
      description: ' פחמים ',
      amountAgorot: 900,
      paidBy: a.id,
      shares: [b.id, a.id],
      weights: {},
    });
    expect(same).toMatchObject({ id: expense.id, amountAgorot: 900 });
    expect((await page(a, tripId)).entries.map((e) => e.kind)).toEqual(['expense_added']);
  });

  it('does not call it a new split when someone else saves the same amounts', async () => {
    const { a, b, tripId } = await trip();
    const expense = await addExpense(a, tripId, [a.id, b.id]);
    // Each person's amount goes in as a part, labelled as whoever saves sees them.
    const amounts = (label: string) => ({
      shares: [b.id],
      weights: {},
      parts: [{ label, amountAgorot: 500, shares: [a.id] }],
    });
    await edit(a, tripId, expense.id, amounts('אני'));
    const relabelled = await edit(a, tripId, expense.id, amounts('דנה'));
    expect(relabelled).toMatchObject({ parts: [{ label: 'דנה' }] });
    await edit(a, tripId, expense.id, { ...amounts('אני'), description: 'קרח' });

    const none = { payer: false, split: false, details: false };
    const { entries } = await page(a, tripId);
    expect(entries.map((e) => (e.kind === 'expense_edited' ? e.changed : e.kind))).toEqual([
      { ...none, details: true },
      { ...none, split: true },
      'expense_added',
    ]);
  });

  it('keeps user ids out of the payloads it logs', async () => {
    const { a, b, tripId } = await trip();
    const expense = await addExpense(a, tripId, [a.id, b.id]);
    await edit(a, tripId, expense.id, { paidBy: b.id, shares: [b.id] });
    const payment = await pay(a, tripId, b.id);
    await unpay(a, tripId, payment.id);

    const rows = await sql`
      select type, payload, from_user, to_user from activity
      where trip_id = ${tripId} and type like any (array['expense%', 'payment%'])`;
    expect(rows).toHaveLength(4);
    for (const r of rows) {
      expect(JSON.stringify(r.payload)).not.toContain(a.id);
      expect(JSON.stringify(r.payload)).not.toContain(b.id);
      expect([r.from_user, r.to_user]).toEqual(
        r.type.startsWith('payment') ? [a.id, b.id] : [null, null],
      );
    }
  });

  it('pages through entries tied or microseconds apart with no gaps or repeats', async () => {
    const { a, tripId } = await trip();
    for (let i = 0; i < 65; i++) {
      // Threes share a microsecond, and all 65 fall within one millisecond.
      const at = `2026-11-01 10:00:00.000${String(100 + Math.floor(i / 3))}+00`;
      await log(tripId, a.id, 'expense_added', { amountAgorot: i + 1 }, at);
    }

    const pages = [await page(a, tripId)];
    while (pages.at(-1)!.nextCursor && pages.length < 5) {
      pages.push(await page(a, tripId, pages.at(-1)!.nextCursor!));
    }

    expect(pages.map((p) => p.entries.length)).toEqual([30, 30, 5]);
    const entries = pages.flatMap((p) => p.entries);
    expect(new Set(entries.map((e) => e.id)).size).toBe(65);
    const expected = await sql`
      select id from activity where trip_id = ${tripId} and type = 'expense_added'
      order by created_at desc, id desc`;
    expect(entries.map((e) => e.id)).toEqual(expected.map((r) => r.id));
  });

  it('shows entries logged by older versions', async () => {
    const { a, b, tripId } = await trip();
    const living = await addExpense(a, tripId, [a.id]);
    await sql`delete from activity where trip_id = ${tripId}`;
    const [run, gone, early, unknown] = [1, 2, 3, 4].map(
      (n) => `00000000-0000-4000-8000-00000000000${n}`,
    ) as [string, string, string, string];
    const at = (n: number) => `2026-11-01 10:00:0${n}+00`;
    const marked = { paymentId: early, toUser: a.id, amountAgorot: 7 };
    await log(tripId, b.id, 'payment_marked', marked, at(0));
    await log(tripId, a.id, 'expense_added', { expenseId: living.id, amountAgorot: 900 }, at(1));
    await log(tripId, a.id, 'shopping_finished', { expenseId: run, count: 2 }, at(2));
    await log(tripId, a.id, 'expense_edited', { expenseId: run, fromAgorot: 5 }, at(3));
    await log(tripId, a.id, 'expense_deleted', { expenseId: gone, amountAgorot: 'x' }, at(4));
    await log(tripId, b.id, 'payment_deleted', { paymentId: early }, at(5));
    await log(tripId, b.id, 'payment_confirmed', { paymentId: early }, at(6));
    await log(tripId, b.id, 'payment_deleted', { paymentId: unknown }, at(7));

    const { entries } = await page(a, tripId);
    expect(entries).toMatchObject([
      { kind: 'payment_deleted', fromUser: null, toUser: null, amountAgorot: null },
      { kind: 'payment_deleted', fromUser: b.id, toUser: a.id, amountAgorot: 7, exists: false },
      { kind: 'expense_deleted', name: null, amountAgorot: null },
      { kind: 'expense_edited', name: 'קניות · 2 פריטים', changed: null, amountAgorot: null },
      { kind: 'expense_added', name: 'קניות · 2 פריטים' },
      { kind: 'expense_added', name: 'פחמים', exists: true },
      { kind: 'payment_added', fromUser: b.id, toUser: a.id },
    ]);
    expect(entries).toHaveLength(7);
  });

  it('names the account that a guest’s payment moved to', async () => {
    const { a, b, tripId, inviteToken } = await trip();
    const account = await signInAsGuest(app, 'חשבון');
    const payment = await pay(b, tripId, a.id);
    expect((await unpay(b, tripId, payment.id)).status).toBe(204);
    await client.invites[':token'].join.$post(
      { param: { token: inviteToken }, json: {} },
      as(account),
    );

    await mergeUser(createDb(sql), b.id, account.id);

    const { entries } = await page(a, tripId);
    expect(entries).toMatchObject(
      ['payment_deleted', 'payment_added'].map((kind) => ({
        kind,
        actorId: account.id,
        fromUser: account.id,
        toUser: a.id,
      })),
    );
  });

  it('is for active members only', async () => {
    const { a, b, tripId } = await trip();
    const stranger = await signInAsGuest(app, 'זר');
    expect((await history(stranger, tripId)).status).toBe(404);
    await client.trips[':tripId'].leave.$post({ param: { tripId } }, as(b));
    expect((await history(b, tripId)).status).toBe(404);
    expect((await app.request(`/trips/${tripId}/activity?filter=money`)).status).toBe(401);
    expect((await history(a, tripId, 'nonsense')).status).toBe(400);
    const unfiltered = await app.request(`/trips/${tripId}/activity`, { headers: a.headers });
    expect(unfiltered.status).toBe(400);
  });

  it('answers with no phone or email', async () => {
    const { a, b, tripId } = await trip();
    await client.me.$patch({ json: { paymentPhone: '0501234567' } }, as(b));
    await pay(a, tripId, b.id);
    const text = await (await history(a, tripId)).text();
    expect(text).toContain(b.id);
    expect(text).not.toContain('0501234567');
    expect(text).not.toContain('@');
  });
});
