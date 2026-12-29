import type { Claim, Item } from '@yallist/domain';
import { describe, expect, it } from 'vitest';

import type { TripData, TripMember } from '@/state/types';

import { coveredState, coveredThanks } from './covered';
import { deriveTrip } from './derive';

describe('coveredState', () => {
  const covered = { shared: 3, missing: 0, members: 2, ended: false };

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
