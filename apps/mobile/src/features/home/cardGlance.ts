import type { TripSummary } from '@/state/types';

type Glance = TripSummary['glance'];

/**
 * What a trip's card counts. An API from before `glance` counts personal items too, so its numbers
 * stand in until it's updated.
 */
export function cardGlance(
  data: Pick<TripSummary, 'itemCount' | 'doneCount' | 'mine' | 'missingNames'> & {
    glance?: Glance;
  },
): Glance {
  return (
    data.glance ?? {
      shared: data.itemCount,
      missing: data.itemCount - data.doneCount,
      mine: data.mine.length,
      missingNames: data.missingNames,
    }
  );
}
