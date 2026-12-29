/**
 * Whether the group has everything it shares (docs/specs/covered-postcard.md). Plain data in and
 * out, so it's testable without React Native.
 */
import { claimsFor } from '@yallist/domain';

import type { TripData } from '@/state/types';

import type { TripView } from './derive';

export type CoveredState = 'settled' | 'none';

/** `shared` and `missing` count items, `members` the active ones. */
export function coveredState(p: {
  shared: number;
  missing: number;
  members: number;
  ended: boolean;
}): CoveredState {
  // Alone there's no one to show, and a finished trip's recap card has the faces.
  return p.ended || p.members < 2 || p.shared === 0 || p.missing > 0 ? 'none' : 'settled';
}

/** The names of those still in who took something shared, for the message to thank. */
export function coveredThanks(data: TripData, view: TripView): string[] {
  const took = new Set(
    view.glance.shared.flatMap((i) => claimsFor(i.id, data.claims).map((c) => c.userId)),
  );
  return view.active.filter((m) => took.has(m.userId)).map((m) => m.displayName);
}
