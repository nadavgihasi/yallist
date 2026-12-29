import type { ListKind } from '@yallist/domain';

import type { TripView } from './derive';

/** The names of what's missing on each list, in list order. */
export function missingByList(view: TripView): Record<ListKind, string[]> {
  const names = (list: ListKind) =>
    view.glance.missing.filter((i) => i.list === list).map((i) => i.name);
  return { bring: names('bring'), buy: names('buy') };
}
