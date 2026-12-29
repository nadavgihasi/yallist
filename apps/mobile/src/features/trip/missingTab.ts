import type { ListKind } from '@yallist/domain';

import { he, missingCount } from '@/i18n/he';

import type { TripView } from './derive';

/**
 * A list's tab, with how many of its things are missing, as the top of the trip counts them
 * (docs/specs/counts.md). No number when none is, or once the trip is over.
 */
export function missingTab(
  name: string,
  view: Pick<TripView, 'glance'>,
  list: ListKind,
  ended: boolean,
): { label: string; accessibilityLabel?: string } {
  const n = ended ? 0 : view.glance.missing.filter((i) => i.list === list).length;
  if (n === 0) return { label: name };
  return {
    label: he.trip.tabCount(name, n),
    accessibilityLabel: `${name}, ${missingCount(n)}`,
  };
}
