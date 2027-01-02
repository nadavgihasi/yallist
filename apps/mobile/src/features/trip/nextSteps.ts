import { claimCap, MEAL_SLOTS, type Claim, type Item, type Meal } from '@yallist/domain';

import { isPending } from '@/state/reducer';

import type { TripView } from './derive';

/** Something missing to take from the trip itself. */
export interface MissingStep {
  item: Item;
  /** What one tap takes; undefined where I have to say how many, so it opens. */
  take?: number;
}

/**
 * The missing things to offer first: what one tap settles before what needs a number, what to bring
 * before what to buy, each in the list's order.
 */
export function missingSteps(
  view: Pick<TripView, 'glance'>,
  claims: readonly Claim[],
  me: string,
  max: number,
): MissingStep[] {
  // One still being added has no id to take it by.
  const known = view.glance.missing.filter((i) => !isPending(i.id));
  const steps = known.map((item): MissingStep => {
    if (item.kind !== 'qty') return { item, take: item.quantityNeeded };
    const mine = claims.find((c) => c.itemId === item.id && c.userId === me)?.quantity ?? 0;
    const cap = claimCap(item, claims, me);
    return mine === 0 && cap <= 2 ? { item, take: cap } : { item };
  });
  const rank = (s: MissingStep) =>
    (s.take === undefined ? 2 : 0) + (s.item.list === 'bring' ? 0 : 1);
  return steps.sort((a, b) => rank(a) - rank(b)).slice(0, max);
}

/** The first meal from `day` on, by day and then by its time in the day. */
export function nextMeal(meals: readonly Meal[] | undefined, day: string): Meal | undefined {
  return (meals ?? [])
    .filter((m) => m.day >= day)
    .sort(
      (a, b) =>
        a.day.localeCompare(b.day) || MEAL_SLOTS.indexOf(a.slot) - MEAL_SLOTS.indexOf(b.slot),
    )[0];
}
