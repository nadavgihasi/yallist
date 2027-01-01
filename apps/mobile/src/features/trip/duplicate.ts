import { he } from '@/i18n/he';
import type { TripData } from '@/state/types';

/** The old name as typed, but a whole-word year equal to the old trip's becomes the new one. */
export function nameForYear(name: string, startsOn: string, nextStartsOn: string): string {
  // The character before is matched and put back: a lookbehind throws on Safari before 16.4.
  const year = new RegExp(`(^|[^\\p{L}\\p{N}])${startsOn.slice(0, 4)}(?![\\p{L}\\p{N}])`, 'gu');
  return name.replace(year, (_, before: string) => before + nextStartsOn.slice(0, 4));
}

/** What a trip started from this one gets, such as `12 פריטי ציוד · 8 לקניות`; empty with no lists. */
export function comesAlong({ items, categories }: Pick<TripData, 'items' | 'categories'>): string {
  const gear = items.filter((i) => i.list === 'bring').length;
  const shopping = items.length - gear;
  return [
    gear && he.again.gear(gear),
    shopping && he.again.shopping(shopping),
    categories.length && he.again.categories(categories.length),
  ]
    .filter(Boolean)
    .join(' · ');
}
