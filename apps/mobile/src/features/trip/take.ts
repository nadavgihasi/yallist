import { claimCap, type Item } from '@yallist/domain';

import { he } from '@/i18n/he';
import { splitItems } from '@/lib/share';
import { applyAction } from '@/state/reducer';
import type { TripData } from '@/state/types';

/** How many to offer at once when `cap` are free, all of them last. Under 3, plus is as quick. */
export const claimChoices = (cap: number): number[] =>
  cap < 3 ? [] : [...[1, 2, 4].filter((n) => n < cap), cap];

/** What a tap on a claim control is confirmed with, and what taking it back restores. */
export interface Confirmation {
  text: string;
  was: { quantity: number; packed: boolean };
  canUndo: boolean;
}

/**
 * Whether setting my claim on `item` needs a word: a number I picked, or a tap that takes the row
 * out of the list, as `stays` tells of the trip after it. Undefined when the row itself shows it.
 */
export function confirmClaim({
  data,
  item,
  quantity,
  me,
  stays,
  picked,
}: {
  data: TripData;
  item: Item;
  quantity: number;
  me: string;
  stays: (after: TripData) => boolean;
  picked: boolean;
}): Confirmation | undefined {
  const mineOf = (trip: TripData) =>
    trip.claims.find((c) => c.itemId === item.id && c.userId === me);
  const after = applyAction(data, { type: 'setClaim', itemId: item.id, quantity }, me);
  const before = mineOf(data);
  const was = { quantity: before?.quantity ?? 0, packed: !!before?.packed };
  const now = mineOf(after)?.quantity ?? 0;
  if (now === was.quantity || (!picked && stays(after))) return undefined;
  const words = he.trip.take;
  return {
    text:
      now === 0
        ? words.released(splitItems([{ name: item.name, quantity: 1 }]))
        : item.kind === 'qty' && item.unit
          ? words.takenUnit(splitItems([{ name: item.name, quantity: 1 }]), now, item.unit)
          : words.taken(splitItems([{ name: item.name, quantity: item.kind === 'qty' ? now : 1 }])),
    was,
    // Not out of a shopping run, which a claim can't rejoin, and not past what's needed now.
    canUndo: !before?.runId && was.quantity <= claimCap(item, after.claims, me),
  };
}
