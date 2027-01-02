import { meetupTarget, type ListFilter, type ListKind, type Meal } from '@yallist/domain';

import { he } from '@/i18n/he';
import type { TripData } from '@/state/types';

import type { TripView } from './derive';
import { mealsStatus } from './meals';
import type { BringPart } from './parts';
import { ridesShown, type RidesView } from './rides';
import { stayRow } from './stay';
import { rideLine, rideRow, type TodayRide } from './today';
import { deriveTomorrow, isEve } from './tomorrow';

/** The names of what's missing on each list, in list order. */
export function missingByList(view: TripView): Record<ListKind, string[]> {
  const names = (list: ListKind) =>
    view.glance.missing.filter((i) => i.list === list).map((i) => i.name);
  return { bring: names('bring'), buy: names('buy') };
}

/** A list to open: its tab, the view inside it and its filter. */
export interface ListTarget {
  tab: ListKind;
  part?: BringPart;
  filter: ListFilter;
}

/** Where what's mine is: my own list is the bring list's "mine". */
export function mineTarget(view: TripView): ListTarget {
  const count = (list: ListKind) => view.glance.mine.filter((i) => i.list === list).length;
  return count('bring') >= count('buy')
    ? { tab: 'bring', part: 'mine', filter: 'all' }
    : { tab: 'buy', filter: 'mine' };
}

export const missingTarget = (list: ListKind): ListTarget => ({
  tab: list,
  ...(list === 'bring' && { part: 'shared' as const }),
  filter: 'missing',
});

export interface PlanLists {
  state: 'empty' | 'personal' | 'missing' | 'covered';
  /** On both lists. */
  missing: number;
  /** The list that misses more, and the names it misses. */
  list: ListKind;
  names: string[];
  /** Both lists miss something, so the names say which list is theirs. */
  labelled: boolean;
  open: ListTarget;
  mine?: { count: number; open: ListTarget };
  /** With nothing shared, the message would say that all is covered. */
  share: boolean;
}

export interface PlanRide extends TodayRide {
  noCars: boolean;
  /** Some car has room for me and whoever comes with me. */
  choose: boolean;
  /** Whether there's something to show under the card. Otherwise the row offers a car. */
  expands: boolean;
  /** Free seats in all the cars. */
  free: number;
}

function planLists(view: TripView): PlanLists {
  const { shared, missing, mine } = view.glance;
  const names = missingByList(view);
  const list = names.bring.length >= names.buy.length ? 'bring' : 'buy';
  const state =
    missing.length > 0
      ? 'missing'
      : view.items.length === 0
        ? 'empty'
        : shared.length === 0
          ? 'personal'
          : 'covered';
  const personal: ListTarget = view.items.some((i) => i.list === 'bring')
    ? { tab: 'bring', part: 'mine', filter: 'all' }
    : { tab: 'buy', filter: 'all' };
  return {
    state,
    missing: missing.length,
    list,
    names: names[list],
    labelled: names.bring.length > 0 && names.buy.length > 0,
    open:
      state === 'missing'
        ? missingTarget(list)
        : state === 'personal'
          ? personal
          : state === 'covered' && !shared.some((i) => i.list === 'bring')
            ? { tab: 'buy', filter: 'all' }
            : { tab: 'bring', part: 'shared', filter: 'all' },
    ...(mine.length > 0 && { mine: { count: mine.length, open: mineTarget(view) } }),
    share: shared.length > 0,
  };
}

/** `control`: whether the rides card may ask who comes with me. */
function planRide(rides: RidesView, view: TripView, control: boolean): PlanRide {
  const { state, fits, waiting, free, companions } = rides;
  const words = he.rides;
  const noCars = rides.cars.length === 0;
  const canExpand = !noCars || (control && companions !== undefined);
  // Also for someone who comes on their own: the group still needs a car.
  if (noCars) {
    const row = rideRow({ state, line: words.title }, [words.empty]);
    return { ...row, noCars, choose: false, expands: canExpand, free };
  }
  const ride = rideLine(rides, view, true);
  const group = waiting > 0 ? words.missing(waiting) : words.allSorted;
  const details =
    state === 'none' ? [group, words.free(free)] : state === 'own' ? [group] : [ride.detail];
  return {
    ...rideRow(ride, details),
    noCars,
    choose: state === 'none' && fits,
    expands: canExpand,
    free,
  };
}

/**
 * What the plan card shows before the trip's days: the place, the lists, my ride and the meals.
 * Undefined from the first day on, or with nothing to tell. `hideLists`: the card after joining
 * or the covered postcard shows, and says itself how the lists stand. `welcoming`: the first of them
 * does, so what's mine waits too. `ticks`: what I ticked off on the evening before. `rides` and `meals` are missing from an older API.
 */
export function derivePlan(
  data: TripData,
  view: TripView,
  rides: RidesView | undefined,
  day: string,
  {
    hideLists,
    welcoming,
    ticks,
    control,
  }: {
    hideLists: boolean;
    welcoming: boolean;
    ticks: ReadonlySet<string>;
    control: boolean;
  },
) {
  const { trip } = data;
  if (day >= trip.startsOn) return undefined;
  const alone = view.activeIds.length === 1;
  const organizer = view.memberById.get(view.me)?.role === 'organizer';
  // An hour on its own counts: the row then says when, and lets an organizer add where.
  const place: 'set' | 'add' | undefined =
    meetupTarget(trip.meetupText, trip.meetupPoint) || trip.meetupTime
      ? 'set'
      : organizer
        ? 'add'
        : undefined;
  const eve = isEve(day, trip.startsOn);
  // Its address is looked up on the way; before that it would be one more row.
  const stay = eve ? stayRow(trip, day) : undefined;
  const things = eve && !welcoming ? deriveTomorrow(data, view, ticks) : undefined;
  const standing = hideLists ? undefined : planLists(view);
  // The things say what's mine.
  const listed = standing && things ? { ...standing, mine: undefined } : standing;
  // The band sends the plan for tomorrow, which has what the lists row's button would send.
  const send = eve && !alone;
  const lists = listed && send ? { ...listed, share: false } : listed;
  const ride = rides && ridesShown(rides, view, false) ? planRide(rides, view, control) : undefined;
  const all = data.meals as Meal[] | undefined;
  const status = mealsStatus(all, trip, day, alone);
  const meals =
    all && status !== undefined
      ? {
          status,
          empty: all.length === 0,
          /** How many I cook. Alone, that's no news. */
          mine: alone ? 0 : all.filter((m) => m.cooks.includes(view.me)).length,
        }
      : undefined;
  if (!place && !stay && !things && !lists && !ride && !meals) return undefined;
  return { eve, send, things, place, stay, organizer, lists, ride, meals };
}

export type Plan = NonNullable<ReturnType<typeof derivePlan>>;
