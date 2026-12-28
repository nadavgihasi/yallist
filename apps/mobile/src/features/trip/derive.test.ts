import { describe, expect, it } from 'vitest';

import type { TripData } from '@/state/types';

import { deriveTrip, initial, notIn } from './derive';

describe('initial', () => {
  it('keeps an emoji whole', () => {
    expect(initial('🦄 Moon')).toBe('🦄');
  });

  it('takes the first letter in Hebrew and in English', () => {
    expect(initial('נועה')).toBe('נ');
    expect(initial('Ron Levi')).toBe('R');
  });

  it('skips leading spaces', () => {
    expect(initial('  Dana')).toBe('D');
  });

  it('shows ? for an empty name', () => {
    expect(initial('')).toBe('?');
    expect(initial('   ')).toBe('?');
  });
});

describe('notIn', () => {
  it('is who has left the trip, each once', () => {
    const view = { activeIds: ['me', 'dana'] };
    expect(notIn(view, ['dana', 'gone', 'me', 'gone'])).toEqual(['gone']);
    expect(notIn(view, ['me'])).toEqual([]);
  });
});

describe('deriveTrip', () => {
  const item = (id: string, kind: string, position: number) => ({
    id,
    kind,
    position,
    list: 'bring',
    quantityNeeded: 1,
  });
  const view = (claimed: string[]) =>
    deriveTrip(
      {
        trip: { id: 't' },
        members: [{ userId: 'me', status: 'active', displayName: 'דנה', companions: 0 }],
        items: [item('tent', 'single', 0), item('bag', 'each', 1)],
        claims: claimed.map((itemId) => ({ itemId, userId: 'me', quantity: 1, runId: null })),
        expenses: [],
        payments: [],
        runs: [],
      } as unknown as TripData,
      'me',
    );

  it("leaves what everyone brings for themselves out of the trip's readiness", () => {
    const { glance } = view([]);
    expect(glance.missing.map((i) => i.id)).toEqual(['tent']);
    expect(view(['bag']).glance).toEqual(glance);
    expect(view(['tent']).glance.missing).toEqual([]);
  });
});
