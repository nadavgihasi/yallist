import { MEAL_SLOTS, meetupTarget, type Meal } from '@yallist/domain';

import { he, joinNames } from '@/i18n/he';
import { isolate, ltr } from '@/lib/bidi';
import { parseDate } from '@/lib/dates';
import { MEAL_OVER_AT } from '@/lib/mealHours';
import type { TripData } from '@/state/types';

import type { TripView } from './derive';
import { MAIN_SLOTS } from './meals';
import { named, ridesShown, type RidesView } from './rides';
import { stayRow } from './stay';

/** Starts a line right to left even when its first word is in English. */
const RLM = '\u200F';

/** A line of the card's cooks: none yet, me among them, or others. */
export type Cooking = 'open' | 'mine' | 'others';

export interface TodayRide {
  state: RidesView['state'];
  line: string;
  /** Whose car it is, after `line`: apart from it, so a long name is cut at its end. */
  driver?: string;
  second?: string;
}

/** Where I stand with the rides, and what to know about it. `departure`: from where and when. */
export function rideLine(rides: RidesView, view: TripView, departure: boolean) {
  const { state, myCar, companions } = rides;
  const words = he.rides;
  if (state === 'seated') {
    const { driverId, place, leavesAt } = myCar!;
    const detail =
      departure && (place || leavesAt)
        ? [leavesAt && ltr(leavesAt), place && isolate(place)].filter(Boolean).join(' · ')
        : undefined;
    return { state, line: he.today.inCarOf, driver: view.displayNameOf(driverId), detail };
  }
  if (state === 'driving') {
    const { riders, seats } = myCar!;
    const detail = riders.length
      ? words.riders(joinNames(riders.map((id) => named(view.nameOf(id), companions?.[id]))))
      : words.free(seats);
    return { state, line: words.myCar, detail };
  }
  return { state, line: state === 'own' ? words.onOwn : he.today.noRide };
}

/** A ride's row: its line, then whatever there is of `details`. */
export function rideRow(
  { state, line, driver }: Pick<TodayRide, 'state' | 'line' | 'driver'>,
  details: (string | undefined)[],
): TodayRide {
  const second = details.filter(Boolean).join(' · ');
  return { state, line, ...(driver && { driver }), ...(second && { second: RLM + second }) };
}

/** My ride in one line, and at most a second one. */
function todayRide(rides: RidesView, view: TripView, firstDay: boolean): TodayRide {
  // Where and when the ride leaves matters only on the way out.
  const ride = rideLine(rides, view, firstDay);
  const missing = rides.noRide.length > 0 ? he.rides.missing(rides.waiting) : undefined;
  return rideRow(ride, [ride.detail, missing]);
}

const overAt: Partial<Record<Meal['slot'], number>> = MEAL_OVER_AT;

/** Today's meals still ahead, in slot order; once all are over, the last one. */
function todayMeals(meals: Meal[], day: string, hour: number): Meal[] {
  const all = meals
    .filter((m) => m.day === day)
    .sort((a, b) => MEAL_SLOTS.indexOf(a.slot) - MEAL_SLOTS.indexOf(b.slot));
  const ahead = all.filter((m) => hour < (overAt[m.slot] ?? 24));
  return ahead.length > 0 ? ahead : all.slice(-1);
}

/**
 * What the today card shows: undefined outside the trip's days, or with no place, ride or meals
 * to tell about. `rides` and `meals` are missing from an older API.
 */
export function deriveToday(
  data: TripData,
  view: TripView,
  rides: RidesView | undefined,
  now: { day: string; hour: number },
) {
  const { startsOn, endsOn, meetupText, meetupPoint, meetupTime } = data.trip;
  const { day, hour } = now;
  if (day < startsOn || day > endsOn) return undefined;
  const firstDay = day === startsOn;
  // Later days still show where, but the hour was for the first one.
  const meetup =
    meetupTarget(meetupText, meetupPoint) !== undefined || (firstDay && Boolean(meetupTime));
  // After the way out, a ride nobody said anything about is no news.
  const ride =
    rides &&
    ridesShown(rides, view, false) &&
    (firstDay || rides.state !== 'none' || rides.cars.length > 0)
      ? todayRide(rides, view, firstDay)
      : undefined;
  const all = data.meals as Meal[] | undefined;
  const stay = stayRow(data.trip, day);
  if (!meetup && !stay && !ride && !all) return undefined;
  const alone = view.activeIds.length === 1;
  // Two rows where the card takes the rides card's place, else one, so the tabs don't move down.
  const meals =
    all &&
    todayMeals(all, day, hour)
      .slice(0, ride ? 2 : 1)
      .map((meal) => {
        const others = meal.cooks.filter((id) => id !== view.me);
        const cooking: Cooking | undefined = alone
          ? undefined
          : meal.cooks.includes(view.me)
            ? 'mine'
            : others.length > 0
              ? 'others'
              : 'open';
        return { meal, cooking, others };
      });
  // A meal added from here goes to the first one that isn't over yet.
  const addTo = { day, slot: MAIN_SLOTS.find((s) => hour < (overAt[s] ?? 24))! };
  return {
    weekday: he.dates.weekdays[parseDate(day).getDay()]!,
    lastDay: day === endsOn && !firstDay,
    meetup,
    /** Whether the hour to meet is still news. */
    showHour: firstDay,
    stay,
    ride,
    meals,
    addTo,
  };
}

export type Today = NonNullable<ReturnType<typeof deriveToday>>;
