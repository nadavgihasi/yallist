import { QueryClient } from '@tanstack/react-query';
import { describe, expect, it, vi } from 'vitest';

import { reloadTrips, seenInTrips } from './myTrips';

// The real module loads React Native.
vi.mock('./trips', () => ({ tripsKey: ['trips'] }));

describe('seenInTrips', () => {
  it('is true for my color and phone, also when the phone is removed', () => {
    expect(seenInTrips({ avatarColor: '#FFD9C2' })).toBe(true);
    expect(seenInTrips({ paymentPhone: '+972501234567' })).toBe(true);
    expect(seenInTrips({ paymentPhone: null })).toBe(true);
  });

  it('is false for my own settings, and for my name, which joined trips keep', () => {
    expect(seenInTrips({ displayName: 'נועה' })).toBe(false);
    expect(seenInTrips({ showItemIcons: false })).toBe(false);
    expect(seenInTrips({ notifyUpdates: true })).toBe(false);
  });
});

describe('reloadTrips', () => {
  it('marks every trip and the home list stale, and leaves the profile', () => {
    const queryClient = new QueryClient();
    const keys = [['trip', 'a'], ['trip', 'b'], ['trips'], ['me', 'u1']];
    for (const key of keys) queryClient.setQueryData(key, {});
    reloadTrips(queryClient);
    expect(keys.map((key) => queryClient.getQueryState(key)?.isInvalidated)).toEqual([
      true,
      true,
      true,
      false,
    ]);
  });

  it('leaves a trip with a change of mine still pending, until that change is sent', () => {
    const queryClient = new QueryClient();
    const keys = [
      ['trip', 'a'],
      ['trip', 'b'],
    ];
    for (const key of keys) queryClient.setQueryData(key, {});
    void queryClient
      .getMutationCache()
      .build(queryClient, { mutationKey: ['trip', 'a'], mutationFn: () => new Promise(() => {}) })
      .execute(undefined);
    reloadTrips(queryClient);
    expect(keys.map((key) => queryClient.getQueryState(key)?.isInvalidated)).toEqual([false, true]);
  });
});
