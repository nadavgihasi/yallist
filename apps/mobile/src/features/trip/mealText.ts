import type { Meal } from '@yallist/domain';

import { he, joinNames } from '@/i18n/he';

import type { TripView } from './derive';

/** Who cooks a meal, under its name. */
export function cooksLine(meal: Meal, view: Pick<TripView, 'me' | 'displayNameOf'>): string {
  const { cooks } = meal;
  if (cooks.length === 0) return he.next.nobodyCooks;
  if (cooks.length === 1 && cooks[0] === view.me) return he.next.youCook;
  return he.next.cooks(joinNames(cooks.map(view.displayNameOf)));
}
