import type { Item } from '@yallist/domain';

import { ACTION_MS, showToast } from '@/components/Toast';
import { he } from '@/i18n/he';
import type { Action } from '@/state/reducer';
import { useMe } from '@/state/store';
import { awaitAnswer, useTripAction } from '@/state/trips';
import type { TripData } from '@/state/types';

import { confirmClaim } from './take';

/** Takes the last confirmation down, and when it goes by itself. One toast shows at a time. */
let takeDown: (() => void) | undefined;
let until = 0;
/** Counts what `dropUndo` hears of, so an undo still being sent can tell that something followed. */
let change = 0;

/** Longer than a double tap. */
export const DOUBLE_TAP_MS = 400;
let saidAt = 0;

/**
 * Right after a confirmation, when the row may have left the list: the second tap of a double tap
 * lands on the row that moved up, and shouldn't open it.
 */
export const justClaimed = () => Date.now() - saidAt < DOUBLE_TAP_MS;

/** How long the last confirmation still offers its undo, in ms: another toast would replace it. */
export const confirmLeft = () => Math.max(0, until - Date.now());

/**
 * Takes the last confirmation down once something else changed what it's about: its undo would
 * take that back too. For a change that doesn't go through `useClaim`: a claim, packing, a
 * shopping run, buying.
 */
export function dropUndo() {
  change++;
  takeDown?.();
  takeDown = undefined;
  until = 0;
}

const always = () => true;

/**
 * Sets my claim on an item. A number `picked` from the choices, or a tap that takes the row out of
 * the list (`stays` tells, from the trip after it), is confirmed with a toast that takes it back.
 */
export function useClaim(
  tripId: string,
  data: TripData,
  stays: (item: Item, after: TripData) => boolean = always,
) {
  const me = useMe().userId;
  const act = useTripAction(tripId);
  return (item: Item, quantity: number, picked = false) => {
    dropUndo();
    const said = confirmClaim({
      data,
      item,
      quantity,
      me,
      stays: (after) => stays(item, after),
      picked,
    });
    act({ type: 'setClaim', itemId: item.id, quantity });
    if (!said) return;
    const { was } = said;
    saidAt = Date.now();
    const undo = () => {
      until = 0;
      saidAt = 0;
      takeDown = undefined;
      const undone = ++change;
      const back: Action = { type: 'setClaim', itemId: item.id, quantity: was.quantity };
      // Packed again only once it's mine again, so a refusal says so once, and not if it changed
      // again meanwhile.
      if (was.packed)
        awaitAnswer(back, {
          onSaved: () => {
            if (change === undone) act({ type: 'setPacked', itemId: item.id, packed: true });
          },
          onError: () => undefined,
        });
      act(back);
      showToast(he.trip.take.undone);
    };
    takeDown = showToast(
      said.text,
      'success',
      said.canUndo ? { label: he.trip.take.undo, onPress: undo } : undefined,
    );
    if (said.canUndo) until = Date.now() + ACTION_MS;
  };
}
