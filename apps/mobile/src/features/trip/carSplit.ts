import { weightsByPeople, type Rides } from '@yallist/domain';

import type { TripData } from '@/state/types';

import type { TripView } from './derive';
import type { People } from './peopleSplit';

/** What an expense for a car's costs starts from. */
export interface CarSplit {
  /** The driver. */
  payer: string;
  /** The driver and the riders. */
  shares: string[];
  /** Who comes with whom in the whole trip, so someone ticked later weighs right too. */
  people: People | undefined;
}

/**
 * The split of a car I'm in, or undefined. It weighs by people whether or not the trip does: in a
 * car, a seat is what costs.
 */
export function carSplit(
  data: TripData,
  view: TripView,
  driverId: string,
  me: string,
): CarSplit | undefined {
  // An API from before rides, or before companions, sends neither.
  const rides = data.rides as Rides | undefined;
  const car = rides?.cars.find((c) => c.driverId === driverId);
  if (!car || !view.activeIds.includes(driverId)) return undefined;
  const shares = [driverId, ...car.riders].filter((id) => view.activeIds.includes(id));
  if (!shares.includes(me)) return undefined;
  const companions = (rides!.companions as Rides['companions'] | undefined) ?? {};
  const weights = weightsByPeople(view.activeIds, companions);
  const extra = Object.fromEntries(Object.keys(weights).map((id) => [id, companions[id]!]));
  const people = Object.keys(weights).length > 0 ? { extra, weights } : undefined;
  return { payer: driverId, shares, people };
}

export const sameShares = (a: readonly string[], b: readonly string[]) =>
  a.length === b.length && a.every((id) => b.includes(id));

/**
 * Whether these are exactly the people of one of the cars, and not the whole trip: then an expense
 * between them was likely that car's, and says nothing about how I usually split.
 */
export function isCarShares(
  shares: readonly string[],
  data: { rides?: Rides; members: readonly { userId: string; status: string }[] },
): boolean {
  const active = data.members.filter((m) => m.status === 'active').map((m) => m.userId);
  if (active.every((id) => shares.includes(id))) return false;
  // One person is no car to split: an expense of mine alone says as much as any other.
  if (shares.length < 2) return false;
  return !!data.rides?.cars.some((car) =>
    sameShares(
      shares,
      [car.driverId, ...car.riders].filter((id) => active.includes(id)),
    ),
  );
}
