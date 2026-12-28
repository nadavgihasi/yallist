import type { Car, Rides } from '@yallist/domain';

import { he } from '@/i18n/he';
import { ridesMessage } from '@/lib/share';
import type { TripData } from '@/state/types';

import type { TripView } from './derive';

/**
 * The trip's rides as I see them: the cars, the one I drive or sit in, who has no ride (me first),
 * who comes on their own, and the free seats. Undefined from an API that sends no rides.
 */
export function deriveRides(data: TripData, view: TripView, me: string) {
  const rides = data.rides as Rides | undefined;
  if (!rides) return undefined;
  const { cars, own } = rides;
  const driving = cars.find((c) => c.driverId === me);
  const myCar: Car | undefined = driving ?? cars.find((c) => c.riders.includes(me));
  const state = driving ? 'driving' : myCar ? 'seated' : own.includes(me) ? 'own' : 'none';
  const sorted = new Set([...own, ...cars.flatMap((c) => [c.driverId, ...c.riders])]);
  const noRide = view.active
    .map((m) => m.userId)
    .filter((id) => !sorted.has(id))
    .sort((a, b) => Number(b === me) - Number(a === me));
  const free = cars.reduce((sum, c) => sum + Math.max(0, c.seats - c.riders.length), 0);
  return { cars, own, myCar, state, noRide, free } as const;
}

export type RidesView = NonNullable<ReturnType<typeof deriveRides>>;

/** A trip has something to show: cars to look at, or people who may yet share one. */
export const ridesShown = (rides: RidesView, view: TripView, ended: boolean) =>
  rides.cars.length > 0 || (!ended && view.active.length >= 2);

/** The card's one line: my ride if I have one, otherwise how the group stands. */
export function ridesStatus(rides: RidesView, view: TripView, ended: boolean): string {
  const { cars, myCar, state, noRide, free } = rides;
  const words = he.rides;
  if (cars.length === 0) return words.empty;
  if (state === 'seated') return words.inCarOf(view.displayNameOf(myCar!.driverId));
  if (state === 'driving') {
    if (ended) return words.myCar;
    const { seats, riders } = myCar!;
    const count = riders.length === 0 ? words.free(seats) : words.taken(riders.length, seats);
    return `${words.myCar} · ${count}`;
  }
  if (ended) return words.cars(cars.length);
  const group = noRide.length === 0 ? words.allSorted : words.missing(noRide.length);
  return state === 'own' ? `${words.onOwn} · ${group}` : `${group} · ${words.free(free)}`;
}

/** The rides as a message for the group, in the card's order, without people who left the trip. */
export function ridesShareText(
  tripName: string,
  rides: RidesView,
  view: TripView,
  link: string,
): string {
  const active = new Set(view.active.map((m) => m.userId));
  const cars = rides.cars
    .filter((c) => active.has(c.driverId))
    .map((c) => ({
      driver: view.displayNameOf(c.driverId),
      free: Math.max(0, c.seats - c.riders.filter((id) => active.has(id)).length),
      place: c.place,
      leavesAt: c.leavesAt,
    }));
  return ridesMessage(tripName, cars, rides.noRide.map(view.displayNameOf), link);
}
