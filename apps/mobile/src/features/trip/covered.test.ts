import type { Claim, Item } from '@yallist/domain';
import { describe, expect, it } from 'vitest';

import type { TripData, TripMember } from '@/state/types';

import { coveredNext, coveredState, coveredThanks } from './covered';
import { deriveTrip } from './derive';

describe('coveredState', () => {
  const covered = { shared: 3, missing: 0, members: 2, ended: false, playing: false };

  it('is settled once nothing shared is missing, however short the list', () => {
    expect(coveredState(covered)).toBe('settled');
    expect(coveredState({ ...covered, shared: 1 })).toBe('settled');
  });

  it.each([
    ['something is missing', { missing: 1 }],
    ['the trip is over', { ended: true }],
    ['I am alone', { members: 1 }],
    ['nothing is shared', { shared: 0 }],
  ])('is nothing when %s', (_, over) => {
    expect(coveredState({ ...covered, ...over })).toBe('none');
    // Nor does a postcard that was playing stay.
    expect(coveredState({ ...covered, playing: true, ...over })).toBe('none');
  });

  it('keeps the postcard that started', () => {
    expect(coveredState({ ...covered, playing: true })).toBe('postcard');
  });
});

describe('coveredNext', () => {
  const due = {
    state: 'settled',
    shared: 3,
    seen: false,
    welcoming: false,
    ready: true,
    focused: true,
    inView: true,
    sawMissing: false,
  } as const;

  it('plays where it can be seen, and otherwise tells of a change seen live', () => {
    expect(coveredNext(due)).toBe('play');
    expect(coveredNext({ ...due, sawMissing: true })).toBe('play');
    expect(coveredNext({ ...due, inView: false, sawMissing: true })).toBe('toast');
    expect(coveredNext({ ...due, inView: false })).toBeUndefined();
  });

  it.each([
    ['nothing is covered', { state: 'none' }],
    ['it is already playing', { state: 'postcard' }],
    ['the list is short', { shared: 2 }],
    ['it was seen', { seen: true }],
    ['whether it was seen is not read yet', { seen: undefined }],
    ['the welcome card shows', { welcoming: true }],
    ['a change is on its way or the trip is being fetched', { ready: false }],
    ['a sheet is over the screen', { focused: false }],
  ] as const)('waits while %s', (_, over) => {
    expect(coveredNext({ ...due, sawMissing: true, ...over })).toBeUndefined();
    expect(coveredNext({ ...due, sawMissing: true, inView: false, ...over })).toBeUndefined();
  });
});

describe('coveredThanks', () => {
  const member = (userId: string, status: TripMember['status'] = 'active') =>
    ({ userId, displayName: userId, status }) as TripMember;
  const item = (id: string, kind: Item['kind'] = 'single') =>
    ({ id, name: id, list: 'bring', kind, quantityNeeded: 1, position: 0 }) as Item;
  const claim = (itemId: string, userId: string) => ({ itemId, userId, quantity: 1 }) as Claim;

  it('thanks those still in who took something shared', () => {
    const data = {
      members: [member('dana'), member('noa'), member('ron'), member('gil', 'removed')],
      items: [item('tent'), item('stove'), item('bag', 'each')],
      claims: [
        claim('tent', 'noa'),
        claim('stove', 'gil'),
        claim('bag', 'ron'),
        claim('bag', 'dana'),
        claim('stove', 'noa'),
      ],
      expenses: [],
      runs: [],
    } as unknown as TripData;
    expect(coveredThanks(data, deriveTrip(data, 'dana'))).toEqual(['noa']);
  });
});

describe('what counts as covered', () => {
  const item = (id: string, kind: Item['kind'] = 'single') =>
    ({ id, name: id, list: 'buy', kind, quantityNeeded: 1, position: 0 }) as Item;
  const view = (expenses: object[]) =>
    deriveTrip(
      {
        members: [],
        items: [item('ice'), item('cup', 'each')],
        claims: [],
        expenses,
        runs: [],
      } as unknown as TripData,
      'dana',
    );

  it('leaves out what everyone brings for themselves, and counts what was bought', () => {
    expect(view([]).glance.missing.map((i) => i.id)).toEqual(['ice']);
    const bought = view([{ itemIds: ['ice'], itemCount: 1, shares: [], amountAgorot: 100 }]);
    expect(bought.glance.missing).toEqual([]);
  });
});
