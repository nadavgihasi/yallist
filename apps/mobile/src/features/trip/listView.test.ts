import { describe, expect, it } from 'vitest';

import type { TripData } from '@/state/types';

import { deriveTrip } from './derive';
import { coveredShare, listView, whereIs } from './listView';

const item = (id: string, over: object = {}) => ({
  id,
  name: id,
  kind: 'single',
  position: 0,
  list: 'bring',
  quantityNeeded: 1,
  ...over,
});
const data = (claimed: Record<string, string>, items: object[]) =>
  ({
    trip: { id: 't' },
    members: [
      { userId: 'me', status: 'active', displayName: 'דנה', companions: 0 },
      { userId: 'yoav', status: 'active', displayName: 'יואב', companions: 0 },
    ],
    categories: [
      { id: 'sleep', list: 'bring', name: 'לינה', position: 1 },
      { id: 'fire', list: 'bring', name: 'אש', position: 0 },
      { id: 'games', list: 'bring', name: 'משחקים', position: 2 },
      { id: 'drinks', list: 'buy', name: 'שתייה', position: 0 },
    ],
    items,
    claims: Object.entries(claimed).map(([itemId, userId]) => ({
      itemId,
      userId,
      quantity: 1,
      runId: null,
    })),
    expenses: [],
    runs: [],
    balances: {},
    transfers: [],
  }) as unknown as TripData;
const items = [
  item('grill', { categoryId: 'fire' }),
  item('coal', { categoryId: 'fire', position: 1 }),
  item('tent', { categoryId: 'sleep' }),
  item('bag', { categoryId: 'sleep', kind: 'each' }),
  item('cola', { list: 'buy', categoryId: 'drinks' }),
  item('ice', { list: 'buy' }),
];
const show = (
  segment: Parameters<typeof listView>[0],
  claimed: Record<string, string> = {},
  ended = false,
) => {
  const trip = data(claimed, items);
  return listView(segment, trip, deriveTrip(trip, 'me'), ended);
};
const ids = (list: { id: string }[]) => list.map((i) => i.id);

describe('listView', () => {
  it('has everything missing from both lists, and nothing everyone brings', () => {
    const { groups, count } = show('missing', { coal: 'yoav' });
    expect(groups.map((g) => [g.list, ids(g.rows)])).toEqual([
      ['bring', ['grill', 'tent']],
      ['buy', ['cola', 'ice']],
    ]);
    expect(count).toBe(4);
    const all = { grill: 'me', coal: 'me', tent: 'me', cola: 'me', ice: 'me' };
    expect(show('missing', all).groups).toEqual([]);
  });

  it('puts what is settled behind a line in its category, and keeps an empty one', () => {
    const { groups, count } = show('bring', { coal: 'yoav', tent: 'me' });
    expect(groups.map((g) => [g.key, ids(g.rows), ids(g.settled), g.missing])).toEqual([
      ['fire', ['grill'], ['coal'], 1],
      ['sleep', [], ['tent'], 0],
      ['games', [], [], 0],
    ]);
    expect(count).toBe(1);
  });

  it('ends with what has no category', () => {
    expect(show('buy').groups.map((g) => g.key)).toEqual(['drinks', 'none']);
  });

  it('has what I took and what everyone brings, by list', () => {
    const { groups, count } = show('mine', { tent: 'me', cola: 'me', coal: 'yoav' });
    expect(groups.map((g) => [g.list, ids(g.rows)])).toEqual([
      ['bring', ['tent', 'bag']],
      ['buy', ['cola']],
    ]);
    expect(count).toBe(2);
  });

  it('is one plain list once the trip is over, without empty categories', () => {
    const { groups } = show('bring', { coal: 'yoav' }, true);
    expect(groups.map((g) => [g.key, ids(g.rows), g.missing])).toEqual([
      ['fire', ['grill', 'coal'], 0],
      ['sleep', ['tent'], 0],
    ]);
  });
});

describe('coveredShare', () => {
  it('goes from home to the tent as shared things are taken', () => {
    const share = (claimed: Record<string, string>) =>
      coveredShare(deriveTrip(data(claimed, items), 'me'));
    expect(share({})).toBe(0);
    expect(share({ grill: 'me', bag: 'me' })).toBeCloseTo(0.2);
    expect(share({ grill: 'me', coal: 'me', tent: 'me', cola: 'me', ice: 'me' })).toBe(1);
  });
});

describe('whereIs', () => {
  const where = (id: string, openNow?: Parameters<typeof listView>[0], claimed = {}) => {
    const trip = data(claimed, items);
    return whereIs(
      trip.items.find((i) => i.id === id)!,
      openNow,
      trip,
      'me',
    );
  };

  it('stays where the item shows', () => {
    expect(where('grill', 'missing')).toEqual({ segment: 'missing' });
    expect(where('tent', 'bring')).toEqual({ segment: 'bring' });
  });

  it('goes to what is mine, or to its list, opening its line there', () => {
    expect(where('bag', 'bring')).toEqual({ segment: 'mine' });
    expect(where('tent', 'missing', { tent: 'me' })).toEqual({ segment: 'mine' });
    expect(where('tent', 'missing', { tent: 'yoav' })).toEqual({
      segment: 'bring',
      behind: 'sleep',
    });
    expect(where('cola', 'mine')).toEqual({ segment: 'buy', behind: undefined });
  });
});
