import { describe, expect, it } from 'vitest';

import { fromCursor, toCursor, toMoneyEntries, type Lookups, type MoneyRow } from './money-history';

const [A, B, E, P] = [1, 2, 3, 4].map((n) => `00000000-0000-4000-8000-00000000000${n}`) as [
  string,
  string,
  string,
  string,
];

const row = (type: string, payload: unknown, more: Partial<MoneyRow> = {}): MoneyRow => ({
  id: E,
  actor: A,
  type,
  payload,
  fromUser: null,
  toUser: null,
  createdAt: new Date('2026-11-05T10:00:00Z'),
  ...more,
});

const nothing: Lookups = { members: new Set([A, B]), expenses: new Map(), payments: new Map() };
const entry = (r: MoneyRow, lookups: Partial<Lookups> = {}) =>
  toMoneyEntries([r], { ...nothing, ...lookups })[0]!;

describe('toMoneyEntries', () => {
  it('turns bad or missing fields into nulls', () => {
    for (const payload of [null, 7, 'x', { expenseId: 'x', amountAgorot: '9', description: 4 }]) {
      expect(entry(row('expense_edited', payload, { actor: E }))).toEqual({
        id: E,
        at: '2026-11-05T10:00:00.000Z',
        kind: 'expense_edited',
        actorId: null,
        amountAgorot: null,
        fromAgorot: null,
        changed: null,
        exists: false,
        expenseId: null,
        name: null,
      });
    }
  });

  it('names an expense: the entry, a run’s item count, the current one, the earliest logged', () => {
    const expenses = new Map([[E, 'עכשיו']]);
    const about = [
      row('expense_edited', { expenseId: E }),
      row('expense_edited', { expenseId: E, description: 'ראשון' }),
      row('expense_deleted', { expenseId: E, description: 'אחרון' }),
    ];
    const name = (r: MoneyRow, lookups: Partial<Lookups>) =>
      (entry(r, lookups) as { name: string | null }).name;

    const own = row('expense_added', { expenseId: E, description: 'אז' });
    expect(name(own, { expenses, about })).toBe('אז');
    const run = row('shopping_finished', { expenseId: E, count: 3 });
    expect(name(run, { expenses, about })).toBe('קניות · 3 פריטים');
    const bare = row('expense_added', { expenseId: E });
    expect(name(bare, { expenses, about })).toBe('עכשיו');
    expect(name(bare, { about })).toBe('ראשון');
    expect(name(bare, {})).toBeNull();
    expect(name(bare, { about: [row('shopping_finished', { expenseId: E, count: 1 })] })).toBe(
      'קניות · פריט אחד',
    );
  });

  it('takes a payment’s sides from the columns, the payment, the entry, then its recording', () => {
    const sides = (r: MoneyRow, lookups: Partial<Lookups> = {}) => {
      const e = entry(r, lookups) as { fromUser: string | null; toUser: string | null };
      return [e.fromUser, e.toUser];
    };
    const payments = new Map([[P, { fromUser: B, toUser: A }]]);
    const logged = row('payment_deleted', { paymentId: P, fromUser: A, toUser: B });

    expect(sides(row('payment_deleted', logged.payload, { toUser: B }), { payments })).toEqual([
      null,
      B,
    ]);
    expect(sides(logged, { payments })).toEqual([B, A]);
    expect(sides(logged)).toEqual([A, B]);
    // Without `fromUser`, the actor paid.
    expect(sides(row('payment_marked', { paymentId: P, toUser: B }))).toEqual([A, B]);
    const bare = row('payment_deleted', { paymentId: P }, { actor: B });
    const about = [row('payment_marked', { paymentId: P, toUser: B, amountAgorot: 500 })];
    expect(entry(bare, { about })).toMatchObject({
      kind: 'payment_deleted',
      actorId: B,
      fromUser: A,
      toUser: B,
      amountAgorot: 500,
    });
    expect(sides(bare)).toEqual([null, null]);
    // Someone with no membership of the trip can't be named.
    expect(sides(row('payment_marked', {}, { fromUser: E, toUser: B }))).toEqual([null, B]);
  });

  it('reads back its own cursor, and refuses any other', () => {
    const last = { createdAtText: '2026-11-05 12:00:00.000001+02', id: E };
    expect(fromCursor(toCursor(last))).toEqual(last);
    const bad = [
      'x',
      toCursor({ ...last, id: 'x' }),
      toCursor({ ...last, createdAtText: 'yesterday' }),
      toCursor({ ...last, createdAtText: '2026-13-05 12:00:00+00' }),
      toCursor({ ...last, createdAtText: '0000-01-01 00:00:00+00' }),
    ];
    for (const cursor of bad) expect(fromCursor(cursor)).toBeNull();
  });
});
