import type { Claim, Item } from '@yallist/domain';
import { describe, expect, it } from 'vitest';

import type { TripData } from '@/state/types';

import { claimChoices, confirmClaim } from './take';

describe('claimChoices', () => {
  it('offers 1, 2 and 4 below what is missing, then all of it', () => {
    expect(claimChoices(3)).toEqual([1, 2, 3]);
    expect(claimChoices(4)).toEqual([1, 2, 4]);
    expect(claimChoices(5)).toEqual([1, 2, 4, 5]);
    expect(claimChoices(999)).toEqual([1, 2, 4, 999]);
  });

  it('offers nothing where plus is as quick', () => {
    expect(claimChoices(0)).toEqual([]);
    expect(claimChoices(2)).toEqual([]);
  });
});

describe('confirmClaim', () => {
  const chairs: Item = {
    id: 'chairs',
    name: 'כיסאות',
    list: 'bring',
    kind: 'qty',
    quantityNeeded: 8,
    position: 0,
  };
  const tent: Item = { ...chairs, id: 'tent', name: 'אוהל', kind: 'single', quantityNeeded: 1 };
  const mine = (item: Item, quantity: number, extra: Partial<Claim> = {}): Claim => ({
    itemId: item.id,
    userId: 'dana',
    quantity,
    ...extra,
  });
  const confirm = (
    item: Item,
    quantity: number,
    { claims = [] as Claim[], stays = true, picked = false } = {},
  ) =>
    confirmClaim({
      data: { items: [item], claims } as unknown as TripData,
      item,
      quantity,
      me: 'dana',
      stays: () => stays,
      picked,
    });
  /** Without the marks that set names and numbers apart. */
  const plain = (text?: string) => text?.replace(/[\u2066-\u2069]/g, '');

  it('says what I have after a number I picked, also when the row stays', () => {
    const said = confirm(chairs, 4, { picked: true });
    expect(plain(said?.text)).toBe('אצלך: כיסאות ×4');
    expect(said).toMatchObject({ was: { quantity: 0, packed: false }, canUndo: true });
  });

  it('says what a tap did when the row goes, and nothing when it stays', () => {
    expect(plain(confirm(tent, 1, { stays: false })?.text)).toBe('אצלך: אוהל');
    const released = confirm(tent, 0, { claims: [mine(tent, 1)], stays: false });
    expect(plain(released?.text)).toBe('כבר לא אצלך: אוהל');
    expect(confirm(tent, 1)).toBeUndefined();
  });

  it('asks about the trip as it is after the tap', () => {
    const seen: Claim[][] = [];
    confirmClaim({
      data: { items: [tent], claims: [] } as unknown as TripData,
      item: tent,
      quantity: 1,
      me: 'dana',
      stays: (after) => !!seen.push(after.claims),
      picked: false,
    });
    expect(seen).toMatchObject([[mine(tent, 1)]]);
  });

  it('remembers that it was packed, which taking more undoes', () => {
    const claims = [mine(chairs, 2, { packed: true })];
    const said = confirm(chairs, 3, { claims, stays: false });
    expect(said?.was).toEqual({ quantity: 2, packed: true });
  });

  it('counts in the item’s unit', () => {
    const water = { ...chairs, name: 'מים', unit: 'שישיות' };
    expect(plain(confirm(water, 4, { picked: true })?.text)).toBe('אצלך: מים, 4 שישיות');
  });

  it('gives no more than is free, and says nothing when none is', () => {
    const others = (quantity: number) => [{ ...mine(chairs, quantity), userId: 'ron' }];
    const said = confirm(chairs, 8, { claims: others(5), picked: true });
    expect(plain(said?.text)).toBe('אצלך: כיסאות ×3');
    expect(confirm(chairs, 8, { claims: others(8), picked: true })).toBeUndefined();
  });

  it('offers no way back that the API would refuse', () => {
    const inRun = confirm(tent, 0, { claims: [mine(tent, 1, { runId: 'r' })], stays: false });
    expect(inRun?.canUndo).toBe(false);
    // Eight are needed now, and I had ten.
    const fewer = confirm(chairs, 9, { claims: [mine(chairs, 10)], stays: false });
    expect(fewer?.canUndo).toBe(false);
  });
});
