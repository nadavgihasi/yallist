import { MEAL_SLOTS, type Meal, type MealSlot } from '@yallist/domain';

import { he } from '@/i18n/he';
import { addDays, countdown, formatRange } from '@/lib/dates';
import { menuMessage } from '@/lib/share';
import type { CookChanges, MealChanges } from '@/state/reducer';

/** What a trip's days are planned from: its dates. */
export interface Dates {
  startsOn: string;
  endsOn: string;
}

/** The meals a day is expected to have. A snack is a bonus, so nothing asks for one. */
export const MAIN_SLOTS: MealSlot[] = MEAL_SLOTS.filter((s) => s !== 'snack');

export function tripDays({ startsOn, endsOn }: Dates): string[] {
  const days = [];
  for (let day = startsOn; day <= endsOn; day = addDays(day, 1)) days.push(day);
  return days;
}

export const isOutside = (day: string, { startsOn, endsOn }: Dates) =>
  day < startsOn || day > endsOn;

/** The main meals nobody planned that day yet. */
export const emptySlots = (meals: Meal[], day: string): MealSlot[] =>
  MAIN_SLOTS.filter((slot) => !meals.some((m) => m.day === day && m.slot === slot));

/** Where a new meal goes unless told: the first main meal still missing, from today on. */
export function nextSpot(
  meals: Meal[],
  dates: Dates,
  now: string,
): { day: string; slot: MealSlot } {
  const from = isOutside(now, dates) ? dates.startsOn : now;
  for (const day of tripDays(dates)) {
    const slot = day >= from && emptySlots(meals, day)[0];
    if (slot) return { day, slot };
  }
  return { day: from, slot: 'snack' };
}

/** `nextSpot`, or the day and the slot in the URL where they are real ones. */
export function spotFrom(
  params: { day?: string; slot?: string },
  meals: Meal[],
  dates: Dates,
  now: string,
): { day: string; slot: MealSlot } {
  const slot = MEAL_SLOTS.find((s) => s === params.slot);
  const day = tripDays(dates).find((d) => d === params.day);
  return slot && day ? { day, slot } : nextSpot(meals, dates, now);
}

/** The card's line, or undefined where there's no card: nothing was planned and the trip is over. */
export function mealsStatus(
  meals: Meal[] | undefined,
  dates: Dates,
  now: string,
  alone: boolean,
): string | undefined {
  // An API from before meals sends none.
  if (!meals) return undefined;
  const { phase } = countdown(dates.startsOn, dates.endsOn, now);
  const ended = phase === 'after';
  if (meals.length === 0) {
    return ended ? undefined : alone ? he.meals.startAlone : he.meals.start;
  }
  const count = he.meals.count(meals.length);
  if (ended) return count;
  const today = meals.filter((m) => m.day === now);
  if (today.length > 0 && !isOutside(now, dates)) return he.meals.today(today.map((m) => m.name));
  if (alone) return count;
  // Nobody has to cook a meal that was already eaten.
  const waiting = meals.filter((m) => m.cooks.length === 0 && m.day >= now).length;
  if (waiting > 0) return `${count} · ${he.meals.waiting(waiting, meals.length)}`;
  return meals.every((m) => m.cooks.length > 0)
    ? `${count} · ${he.meals.covered(meals.length)}`
    : count;
}

/**
 * The menu as a message for the group, from today on. Undefined where there's nothing to send: no
 * meal is left within the trip's dates. Every cook is named, me included.
 */
export function menuShareText(
  trip: Dates & { name: string },
  meals: Meal[],
  now: string,
  nameOf: (id: string) => string,
  link: string,
): string | undefined {
  const menu = tripDays(trip)
    .filter((day) => day >= now)
    .map((day) => ({
      day: he.meals.day(formatRange(day, day)),
      meals: meals
        .filter((m) => m.day === day)
        .map((m) => ({ slot: he.meals.slots[m.slot], name: m.name, cooks: m.cooks.map(nameOf) })),
    }))
    .filter((d) => d.meals.length > 0);
  return menu.length > 0 ? menuMessage(trip.name, menu, link) : undefined;
}

/** What Save sends: what differs from the meal as the sheet opened, or undefined for nothing. */
export function mealEdit(
  opened: Meal,
  next: Omit<Meal, 'id'>,
): { changes: MealChanges; cooks: CookChanges } | undefined {
  const { day, slot, name } = next;
  const changes = {
    ...(day !== opened.day && { day }),
    ...(slot !== opened.slot && { slot }),
    ...(name !== opened.name && { name }),
  };
  const cooks = {
    add: next.cooks.filter((id) => !opened.cooks.includes(id)),
    remove: opened.cooks.filter((id) => !next.cooks.includes(id)),
  };
  return Object.keys(changes).length + cooks.add.length + cooks.remove.length > 0
    ? { changes, cooks }
    : undefined;
}
