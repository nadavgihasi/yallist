import type { Claim, Item } from '@yallist/domain';
import { describe, expect, it } from 'vitest';

import { againState, bringAgain, oldTripData } from './bringAgain';

const item = (id: string, name: string, over: Partial<Item> = {}): Item => ({
  id,
  list: 'bring',
  position: 0,
  name,
  kind: 'single',
  quantityNeeded: 1,
  ...over,
});
const claim = (itemId: string, userId = 'me', quantity = 1): Claim => ({
  itemId,
  userId,
  quantity,
});
const run = (before: Item[], mine: Claim[], now: Item[], claims: Claim[] = []) =>
  bringAgain({ items: before, claims: mine, categories: [] }, now, [], claims, 'me');
const offeredIds = (result: ReturnType<typeof run>) => result.offered.map((o) => o.item.id);

const tent = item('old', 'אוהל');
const chairs = item('old', 'כיסאות', { kind: 'qty', quantityNeeded: 4 });

describe('bringAgain', () => {
  it('offers what I brought, with its quantity', () => {
    const now = item('new', 'כיסאות', { kind: 'qty', quantityNeeded: 4 });
    expect(run([chairs], [claim('old', 'me', 2)], [now]).offered).toEqual([
      { item: now, quantity: 2, left: false },
    ]);
  });

  it('offers what is left, and names what someone else has all of', () => {
    const now = item('new', 'כיסאות', { kind: 'qty', quantityNeeded: 4 });
    const mine = [claim('old', 'me', 2)];
    expect(run([chairs], mine, [now], [claim('new', 'ron', 3)]).offered).toEqual([
      { item: now, quantity: 1, left: true },
    ]);
    expect(run([chairs], mine, [now], [claim('new', 'ron', 4)])).toEqual({
      offered: [],
      taken: [now],
    });
  });

  it.each([
    ['renamed', [item('new', 'ברזנט')], []],
    ['deleted', [], []],
    ['already mine', [item('new', 'אוהל')], [claim('new')]],
    ['each now', [item('new', 'אוהל', { kind: 'each' })], []],
    ['on the buy list', [item('new', 'אוהל', { list: 'buy' })], []],
    ['in another unit', [item('new', 'אוהל', { unit: 'ק״ג' })], []],
    ['not yet saved', [item('pending:1', 'אוהל')], []],
  ])('says nothing of an item %s', (_, now, claims) => {
    expect(run([tent], [claim('old')], now, claims)).toEqual({ offered: [], taken: [] });
  });

  it('offers nothing of an item that was "each" or someone else’s', () => {
    const now = [item('new', 'אוהל')];
    expect(run([item('old', 'אוהל', { kind: 'each' })], [claim('old')], now).offered).toEqual([]);
    expect(run([tent], [claim('old', 'ron')], now).offered).toEqual([]);
  });

  it('matches a name as my bag does', () => {
    expect(offeredIds(run([tent], [claim('old')], [item('new', 'אוהלים')]))).toEqual(['new']);
  });

  it('pairs two of one name in order, and offers one only once', () => {
    const before = [item('a', 'אוהל'), item('b', 'אוהל', { position: 1 })];
    const now = [item('x', 'אוהל'), item('y', 'אוהל', { position: 1 })];
    expect(offeredIds(run(before, [claim('a', 'ron'), claim('b')], now))).toEqual(['y']);
    expect(offeredIds(run(before, [claim('a'), claim('b')], [now[0]!]))).toEqual(['x']);
  });
});

describe('againState', () => {
  const base = {
    taken: [
      { id: 'a', name: 'אוהל' },
      { id: 'b', name: 'גזיה' },
    ],
    claims: [] as Claim[],
    me: 'me',
    pending: false,
    dismissed: false,
    offered: 2,
    ended: false,
  };

  it('counts all I tapped while pending, then what I hold', () => {
    expect(againState({ ...base, pending: true })).toMatchObject({ kind: 'done', count: 2 });
    expect(againState({ ...base, claims: [claim('b')], dismissed: true })).toEqual({
      kind: 'done',
      count: 1,
      name: 'גזיה',
    });
  });

  it('offers again once every claim was refused', () => {
    expect(againState(base)).toEqual({ kind: 'offer' });
  });

  it('shows nothing once dismissed, ended, unknown or with nothing to offer', () => {
    const none = { kind: 'none' };
    expect(againState({ ...base, taken: [], dismissed: true })).toEqual(none);
    expect(againState({ ...base, taken: [], dismissed: undefined })).toEqual(none);
    expect(againState({ ...base, taken: [], offered: 0 })).toEqual(none);
    expect(againState({ ...base, pending: true, ended: true })).toEqual(none);
  });
});

describe('oldTripData', () => {
  it('drops a saved copy of a trip I can no longer open, and keeps it offline', () => {
    expect(oldTripData('saved', 404)).toBeUndefined();
    expect(oldTripData('saved', undefined)).toBe('saved');
  });
});
