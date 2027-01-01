import { describe, expect, it } from 'vitest';

import type { TripSummary } from '@/state/types';

import { lastGroup } from './lastGroup';

const member = (userId: string, status = 'active') => ({ userId, status, displayName: userId });
const old = {
  trip: { id: 'old', name: 'כנרת' },
  members: [member('me'), member('noa'), member('moshe'), member('waiting', 'pending')],
} as unknown as TripSummary;
const made = (startedFrom: string | undefined, ...ids: string[]) => ({
  trip: { startedFrom },
  members: ['me', ...ids].map((userId) => ({ userId })),
});

describe('lastGroup', () => {
  it('is the old trip’s active members, without me', () => {
    const group = lastGroup(made('old'), [old], 'me');
    expect(group?.name).toBe('כנרת');
    expect(group?.members.map((m) => m.userId)).toEqual(['noa', 'moshe']);
  });

  it('leaves out who is already on the new trip', () => {
    expect(lastGroup(made('old', 'noa'), [old], 'me')?.members.map((m) => m.userId)).toEqual([
      'moshe',
    ]);
  });

  it('is nothing once everyone is in', () => {
    expect(lastGroup(made('old', 'noa', 'moshe'), [old], 'me')).toBeUndefined();
  });

  it('is nothing without an old trip among mine', () => {
    expect(lastGroup(made(undefined), [old], 'me')).toBeUndefined();
    // Deleted, or I left it.
    expect(lastGroup(made('gone'), [old], 'me')).toBeUndefined();
  });
});
