import type { Claim, Expense, Item } from '@yallist/domain';
import { describe, expect, it } from 'vitest';

import { applyAction, type Action } from '@/state/reducer';
import type { TripData } from '@/state/types';

import { deriveTrip } from './derive';
import { deriveTomorrow, isEve, tickActions } from './tomorrow';

const item = (id: string, extra: Partial<Item> = {}): Item => ({
  id,
  name: id,
  list: 'bring',
  kind: 'single',
  quantityNeeded: 1,
  position: 0,
  ...extra,
});
const claim = (itemId: string, extra: Partial<Claim> = {}) =>
  ({ itemId, userId: 'me', quantity: 1, packed: false, ...extra }) as Claim;
const bought = (itemId: string) =>
  ({
    id: `e-${itemId}`,
    itemIds: [itemId],
    amountAgorot: 900,
    paidBy: 'me',
    shares: ['me'],
  }) as Expense;

function trip(items: Item[], claims: Claim[] = [], extra: Partial<TripData> = {}) {
  return {
    trip: { startsOn: '2026-12-30', endsOn: '2027-01-01' },
    members: ['me', 'dana'].map((userId) => ({
      userId,
      displayName: userId,
      role: 'member',
      status: 'active',
    })),
    items: items.map((i, position) => ({ ...i, position })),
    claims,
    expenses: [],
    payments: [],
    runs: [],
    transfers: [],
    ...extra,
  } as unknown as TripData;
}
const see = (data: TripData, ticks: string[] = []) =>
  deriveTomorrow(data, deriveTrip(data, 'me'), new Set(ticks));
const ids = (data: TripData, ticks: string[] = []) => see(data, ticks)?.rows.map((r) => r.item.id);

describe('isEve', () => {
  it('is only the day before', () => {
    const start = '2027-01-01';
    expect(['2026-12-30', '2026-12-31', start].map((day) => isEve(day, start))).toEqual([
      false,
      true,
      false,
    ]);
  });
});

describe('deriveTomorrow', () => {
  it('lists what I took to bring, then to buy, then what each brings, in list order', () => {
    const items = [
      item('towel', { kind: 'each' }),
      item('milk', { list: 'buy' }),
      item('tent'),
      item('hat', { kind: 'each', list: 'buy' }),
      item('stove'),
      item('free'),
      item('hers'),
    ];
    const claims = [
      claim('stove'),
      claim('milk'),
      claim('tent'),
      claim('hers', { userId: 'dana' }),
    ];
    const seen = see(trip(items, claims))!;
    // Five: "one more" would take the last one's room.
    expect(seen.rows.map((r) => [r.item.id, r.action])).toEqual([
      ['tent', 'pack'],
      ['stove', 'pack'],
      ['milk', 'buy'],
      ['towel', 'each'],
      ['hat', 'each'],
    ]);
    expect(seen).toMatchObject({ done: false });
    expect(seen.more).toBeUndefined();
  });

  it('leaves out what is packed, bought or in my cart', () => {
    const items = [
      item('packed'),
      item('bought', { list: 'buy' }),
      item('cart', { list: 'buy' }),
      item('socks', { kind: 'each', list: 'buy' }),
      item('bag', { kind: 'each' }),
    ];
    const claims = [
      claim('packed', { packed: true }),
      claim('bought'),
      claim('cart', { runId: 'r', inCart: true }),
      // Mine by my bag, and still to pack.
      claim('bag', { fromBag: true }),
    ];
    const expenses = [bought('bought'), bought('socks')];
    expect(ids(trip(items, claims, { expenses }))).toEqual(['bag']);
  });

  it('is done with nothing left, and not there with no items at all', () => {
    expect(see(trip([]))).toBeUndefined();
    expect(see(trip([item('free')]))).toEqual({ rows: [], done: true });
  });

  it('says how much of it is mine, and what was not sent yet', () => {
    const chairs = item('chairs', { kind: 'qty', quantityNeeded: 8 });
    const data = trip(
      [chairs, item('pending:1', { kind: 'each' })],
      [claim('chairs', { quantity: 3 })],
    );
    expect(see(data)?.rows[0]).toMatchObject({ quantity: 3, claimed: true, pending: false });
    expect(see(data)?.rows[1]).toMatchObject({ claimed: false, pending: true });
  });

  describe('a long list', () => {
    const many = (n: number, packed = 0, extra: Partial<Item> = {}) => {
      const items = Array.from({ length: n }, (_, i) => item(`i${i + 1}`, extra));
      return trip(
        items,
        items.map((i, at) => claim(i.id, { packed: at < packed })),
      );
    };
    const names = (n: number) => Array.from({ length: n }, (_, i) => `i${i + 1}`);

    it('keeps a ticked row in sight when an earlier one is unticked', () => {
      const data = many(10, 5);
      data.claims[0]!.packed = false;
      expect(ids(data, names(5))).toEqual(names(8));
    });

    it('shows four, or five when only one more is left', () => {
      expect(ids(many(4))).toEqual(names(4));
      expect(ids(many(5))).toEqual(names(5));
      expect(ids(many(6))).toEqual(names(4));
      expect(see(many(6))?.more).toEqual({
        count: 2,
        open: { tab: 'bring', part: 'mine', filter: 'all' },
      });
      expect(see(many(6, 0, { list: 'buy' }))?.more?.open).toEqual({ tab: 'buy', filter: 'mine' });
    });

    it('opens the next ones under the ticked ones, which stay', () => {
      expect(ids(many(9, 3), names(3))).toEqual(names(4));
      const next = see(many(10, 4), names(4))!;
      expect(next.rows.map((r) => r.ticked)).toEqual([
        ...Array(4).fill(true),
        ...Array(4).fill(false),
      ]);
      expect(next.more?.count).toBe(2);
      expect(ids(many(9, 4), names(4))).toEqual(names(9));
      expect(see(many(9, 9), names(9))).toMatchObject({ done: true });
      expect(ids(many(9, 9), names(9))).toEqual(names(9));
    });

    it('shows a tick that was refused, or undone elsewhere, as open', () => {
      expect(see(many(2), ['i1'])?.rows[0]).toMatchObject({ ticked: false });
    });
  });
});

describe('tickActions', () => {
  const packed = (itemId: string, on: boolean): Action => ({
    type: 'setPacked',
    itemId,
    packed: on,
  });
  const inCart = (itemId: string, on: boolean): Action => ({
    type: 'setInCart',
    itemId,
    inCart: on,
  });
  const run = { runs: [{ id: 'r', shopperId: 'me' }] } as unknown as Partial<TripData>;

  it.each([
    ['mine', trip([item('x')], [claim('x')]), false, [packed('x', true)], [packed('x', false)]],
    [
      'in my run',
      trip([item('x', { list: 'buy' })], [claim('x', { runId: 'r' })], run),
      false,
      [packed('x', true), inCart('x', true)],
      [inCart('x', false), packed('x', false)],
    ],
    [
      'for each, not marked',
      trip([item('x', { kind: 'each' })]),
      true,
      [{ type: 'setClaim', itemId: 'x', quantity: 1 }, packed('x', true)],
      [{ type: 'setClaim', itemId: 'x', quantity: 0 }],
    ],
    [
      'for each, marked before',
      trip([item('x', { kind: 'each' })], [claim('x')]),
      false,
      [packed('x', true)],
      [packed('x', false)],
    ],
  ] as [string, TripData, boolean, Action[], Action[]][])(
    'something %s: ticks it, and back',
    (_, before, claimed, tick, untick) => {
      const actions = (data: TripData, on: boolean) =>
        tickActions(data, deriveTrip(data, 'me'), data.items[0]!, on, claimed);
      const after = (data: TripData, list: Action[]) =>
        list.reduce((d, action) => applyAction(d, action, 'me'), data);
      expect(actions(before, true)).toEqual(tick);
      const ticked = after(before, tick);
      expect(see(ticked, ['x'])).toMatchObject({ done: true, rows: [{ ticked: true }] });
      expect(actions(ticked, false)).toEqual(untick);
      const back = after(ticked, untick);
      expect(see(back)).toMatchObject({ done: false, rows: [{ ticked: false }] });
      expect(back.claims).toHaveLength(before.claims.length);
    },
  );
});
