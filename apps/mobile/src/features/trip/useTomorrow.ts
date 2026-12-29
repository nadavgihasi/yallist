import { useMemo, useState } from 'react';

import { useTripAction } from '@/state/trips';
import type { TripData } from '@/state/types';

import type { TripView } from './derive';
import { tickActions, type ThingRow } from './tomorrow';
import { dropUndo } from './useClaim';

/**
 * The things ticked on the card for the evening before. Kept by the trip screen, as the card goes
 * away when another tab opens and its ticked rows should still be there after.
 */
export function useTomorrow(tripId: string) {
  const act = useTripAction(tripId);
  // Item id, and whether the tick also claimed it.
  const [ticked, setTicked] = useState<ReadonlyMap<string, boolean>>(new Map());
  const ticks = useMemo<ReadonlySet<string>>(() => new Set(ticked.keys()), [ticked]);
  const toggle = (data: TripData, view: TripView, { item, ticked: was, claimed }: ThingRow) => {
    // An undo from before would take this back too.
    dropUndo();
    tickActions(data, view, item, !was, ticked.get(item.id) ?? false).forEach((action) =>
      act(action),
    );
    setTicked((prev) => {
      const next = new Map(prev);
      if (was) next.delete(item.id);
      // Still true when only the claim went through and this is a second try.
      else next.set(item.id, !claimed || prev.get(item.id) === true);
      return next;
    });
  };
  return { ticks, toggle };
}
