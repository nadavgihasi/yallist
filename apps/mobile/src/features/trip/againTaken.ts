import { useSyncExternalStore } from 'react';

import { useTripAction } from '@/state/trips';

import type { Offered, Taken } from './bringAgain';

// Outside React: the card and the sheet both take, and the card says what was taken.
let current: { tripId: string; items: Taken[] } | undefined;
const listeners = new Set<() => void>();
const set = (next: typeof current) => {
  current = next;
  listeners.forEach((listener) => listener());
};
const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => void listeners.delete(listener);
};
const NONE: Taken[] = [];

/** What was taken on this trip since the card was last left. */
export const useTaken = (tripId: string) =>
  useSyncExternalStore(subscribe, () => (current?.tripId === tripId ? current.items : NONE));

export const forgetTaken = () => set(undefined);

/** Puts the items on me, one claim each, so a refusal of one doesn't stop the rest. */
export function useTakeAgain(tripId: string) {
  const act = useTripAction(tripId);
  return (offered: readonly Offered[]) => {
    for (const { item, quantity } of offered) {
      act({ type: 'setClaim', itemId: item.id, quantity });
    }
    set({ tripId, items: offered.map(({ item }) => ({ id: item.id, name: item.name })) });
  };
}
