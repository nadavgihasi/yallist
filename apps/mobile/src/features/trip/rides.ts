import { seatsNeeded, seatsTaken, type Car, type Rides } from '@yallist/domain';

import { andMore, he } from '@/i18n/he';
import { isolate, ltr } from '@/lib/bidi';
import { ridesMessage } from '@/lib/share';
import type { TripData } from '@/state/types';

import type { TripView } from './derive';

/** A name as the card writes it: `נועה +2` when others come with them. */
export const named = (name: string, n = 0) =>
  n ? `${isolate(name)} ${ltr(`+${n}`)}` : isolate(name);

/** The same, as a screen reader should say it: `נועה ועוד 2`. */
export const namedAloud = (name: string, n = 0) =>
  n ? `${isolate(name)} ${andMore(n)}` : isolate(name);

/** The seats still to take in `car`: none, not fewer, when an older API overfilled it. */
export const freeSeats = (car: Car, companions: Rides['companions'] | undefined) =>
  Math.max(0, car.seats - seatsTaken(car, companions));

/**
 * The trip's rides as I see them: the cars, the one I drive or sit in, who has no ride (me first),
 * who comes on their own, and the free seats. A member needs a seat for themselves and for each
 * who comes with them. Undefined from an API that sends no rides.
 */
export function deriveRides(data: TripData, view: TripView, me: string) {
  const rides = data.rides as Rides | undefined;
  if (!rides) return undefined;
  const { cars, own } = rides;
  // Undefined from an API from before them.
  const companions = rides.companions as Rides['companions'] | undefined;
  const driving = cars.find((c) => c.driverId === me);
  const myCar: Car | undefined = driving ?? cars.find((c) => c.riders.includes(me));
  const state = driving ? 'driving' : myCar ? 'seated' : own.includes(me) ? 'own' : 'none';
  const sorted = new Set([...own, ...cars.flatMap((c) => [c.driverId, ...c.riders])]);
  const noRide = view.active
    .map((m) => m.userId)
    .filter((id) => !sorted.has(id))
    .sort((a, b) => Number(b === me) - Number(a === me));
  const freeIn = cars.map((c) => freeSeats(c, companions));
  const free = freeIn.reduce((sum, n) => sum + n, 0);
  const mine = companions?.[me] ?? 0;
  const need = seatsNeeded(companions, me);
  const waiting = noRide.reduce((sum, id) => sum + seatsNeeded(companions, id), 0);
  const fits = freeIn.some((n) => n >= need);
  // Active members only: a change not yet refetched, or an old cache, may hold someone else's.
  const extra = view.activeIds.reduce((sum, id) => sum + (companions?.[id] ?? 0), 0);
  return {
    cars,
    own,
    myCar,
    state,
    noRide,
    free,
    companions,
    mine,
    need,
    waiting,
    fits,
    extra,
  } as const;
}

export type RidesView = NonNullable<ReturnType<typeof deriveRides>>;

/** Whether I can say who comes with me: not after the trip, nor on an API from before them. */
export const canSetCompanions = (rides: RidesView | undefined, ended: boolean) =>
  !ended && rides?.companions !== undefined;

/**
 * Right after joining: whether the welcome card shows, and whether the rides card may show its own
 * control for who comes with me, so the screen asks once. `dismissed`: undefined until known.
 * `picked`: things were ticked before joining, so the card has their result to tell, also to
 * someone who put it away before they left and came back.
 */
export function welcome(
  joined: boolean,
  dismissed: boolean | undefined,
  missing: number,
  canSet: boolean,
  picked = false,
) {
  return {
    card:
      joined && (picked ? dismissed !== undefined : dismissed === false && (canSet || missing > 0)),
    ridesControl: !joined || (dismissed === true && !picked),
  };
}

/** A trip has something to show: cars to look at, or people who may yet share one. */
export const ridesShown = (rides: RidesView, view: TripView, ended: boolean) =>
  rides.cars.length > 0 || (!ended && view.active.length >= 2);

/** Without cars the rides card asks for the first one, unless the row above it already does. */
export const offersFirstCar = (rides: RidesView, offeredAbove: boolean) =>
  rides.cars.length === 0 && !offeredAbove;

/** The card's one line: my ride if I have one, otherwise how the group stands. */
export function ridesStatus(rides: RidesView, view: TripView, ended: boolean): string {
  const { cars, myCar, state, noRide, free, need, waiting, companions } = rides;
  const words = he.rides;
  if (cars.length === 0) return words.empty;
  if (state === 'seated') {
    const driver = view.displayNameOf(myCar!.driverId);
    return need > 1 && !ended ? words.inCarSeats(need, driver) : words.inCarOf(driver);
  }
  if (state === 'driving') {
    if (ended) return words.myCar;
    const { seats } = myCar!;
    const taken = seatsTaken(myCar!, companions);
    const count = taken === 0 ? words.free(seats) : words.taken(taken, seats);
    return `${words.myCar} · ${count}`;
  }
  if (ended) return words.cars(cars.length);
  const group = noRide.length === 0 ? words.allSorted : words.missing(waiting);
  return state === 'own' ? `${words.onOwn} · ${group}` : `${group} · ${words.free(free)}`;
}

/** The rides as a message for the group, in the card's order. Everyone is named, me included. */
export function ridesShareText(
  tripName: string,
  rides: RidesView,
  view: TripView,
  link: string,
): string {
  const { companions } = rides;
  const cars = rides.cars.map((car) => ({
    driver: view.displayNameOf(car.driverId),
    companions: companions?.[car.driverId] ?? 0,
    free: freeSeats(car, companions),
    place: car.place,
    leavesAt: car.leavesAt,
  }));
  const noRide = rides.noRide.map((id) => ({
    name: view.displayNameOf(id),
    companions: companions?.[id] ?? 0,
  }));
  return ridesMessage(tripName, cars, noRide, link);
}
