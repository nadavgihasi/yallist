/**
 * Whether the group has everything it shares (docs/specs/covered-postcard.md). Plain data in and
 * out, so it's testable without React Native.
 */
import { claimsFor } from '@yallist/domain';

import type { TripData } from '@/state/types';

import type { TripView } from './derive';

export type CoveredState = 'postcard' | 'settled' | 'none';

/**
 * `shared` and `missing` count items, `members` the active ones. `playing`: the postcard started
 * on this visit, and stays until something is missing again.
 */
export function coveredState(p: {
  shared: number;
  missing: number;
  members: number;
  ended: boolean;
  playing: boolean;
}): CoveredState {
  // Alone there's no one to show, and a finished trip's recap card has the faces.
  if (p.ended || p.members < 2 || p.shared === 0 || p.missing > 0) return 'none';
  return p.playing ? 'postcard' : 'settled';
}

/** A shorter list settles without the postcard, so a longer one later still gets its turn. */
const POSTCARD_ITEMS = 3;

/** What to do now about a postcard not seen yet: play it, say it's there, or wait. */
export function coveredNext(p: {
  state: CoveredState;
  /** How many items are shared. */
  shared: number;
  /** On this device; undefined until read. */
  seen: boolean | undefined;
  /** The welcome card after joining shows, or may. */
  welcoming: boolean;
  /** Nothing of mine is on its way, and the trip is as the API last answered. */
  ready: boolean;
  /** No sheet or page is over the screen. */
  focused: boolean;
  /** The whole postcard would fit on screen where it goes. */
  inView: boolean;
  /** This screen showed something missing earlier in the visit. */
  sawMissing: boolean;
}): 'play' | 'toast' | undefined {
  const due = p.state === 'settled' && p.shared >= POSTCARD_ITEMS && p.seen === false;
  if (!due || p.welcoming || !p.ready || !p.focused) return undefined;
  if (p.inView) return 'play';
  return p.sawMissing ? 'toast' : undefined;
}

/** The names of those still in who took something shared, for the message to thank. */
export function coveredThanks(data: TripData, view: TripView): string[] {
  const took = new Set(
    view.glance.shared.flatMap((i) => claimsFor(i.id, data.claims).map((c) => c.userId)),
  );
  return view.active.filter((m) => took.has(m.userId)).map((m) => m.displayName);
}
