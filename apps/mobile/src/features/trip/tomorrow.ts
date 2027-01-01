import { linkedExpense, type Claim, type Item } from '@yallist/domain';

import { addDays } from '@/lib/dates';
import { isPending, type Action } from '@/state/reducer';
import type { TripData } from '@/state/types';

import type { TripView } from './derive';
import type { ListTarget } from './plan';

/** Something of mine to do before we leave: pack it, buy it, or have my own. */
export interface ThingRow {
  item: Item;
  action: 'pack' | 'buy' | 'each';
  /** Mine: the item may need more, from others. */
  quantity: number;
  claimed: boolean;
  ticked: boolean;
  /** Not sent yet, so there's nothing to tick or open. */
  pending: boolean;
}

export interface Tomorrow {
  rows: ThingRow[];
  /** What's left beyond the rows, and the list with most of it. */
  more?: { count: number; open: ListTarget };
  /** Nothing of mine is left. */
  done: boolean;
}

/** Rows shown at a time. */
const PAGE = 4;

export const isEve = (day: string, startsOn: string) => day === addDays(startsOn, -1);

const claimOf = (data: TripData, itemId: string, me: string): Claim | undefined =>
  data.claims.find((c) => c.itemId === itemId && c.userId === me);

/**
 * What I still have to pack or buy, the evening before (docs/specs/tomorrow-card.md): undefined on
 * a trip with no items. `ticks`: the items ticked on this visit, which stay in their place.
 */
export function deriveTomorrow(
  data: TripData,
  view: TripView,
  ticks: ReadonlySet<string>,
): Tomorrow | undefined {
  if (view.items.length === 0) return undefined;
  const listed = view.items.flatMap((item): ThingRow[] => {
    if (linkedExpense(item.id, data.expenses)) return [];
    const claim = claimOf(data, item.id, view.me);
    // In the cart: the shopping run has it.
    const open = claim ? !claim.packed && !claim.inCart : item.kind === 'each';
    const ticked = !open && claim?.packed === true && ticks.has(item.id);
    if (!open && !ticked) return [];
    return [
      {
        item,
        action: item.kind === 'each' ? 'each' : item.list === 'buy' ? 'buy' : 'pack',
        quantity: claim?.quantity ?? 1,
        claimed: claim !== undefined,
        ticked,
        pending: isPending(item.id),
      },
    ];
  });
  const of = (action: ThingRow['action']) => listed.filter((r) => r.action === action);
  const all = [...of('pack'), ...of('buy'), ...of('each')];

  // The next rows open under the ticked ones, so none moves and each can still be unticked.
  const firstOpen = all.findIndex((r) => !r.ticked);
  // As far as the last ticked one too: unticking an earlier row must not hide it.
  const reach = Math.max(firstOpen, all.map((r) => r.ticked).lastIndexOf(true));
  let end = firstOpen < 0 ? all.length : (Math.floor(reach / PAGE) + 1) * PAGE;
  // "One more" would take the room of the row itself.
  if (end === all.length - 1) end = all.length;
  const hidden = all.slice(end).filter((r) => !r.ticked);
  const toBuy = hidden.filter((r) => r.item.list === 'buy').length;
  return {
    rows: all.slice(0, end),
    ...(hidden.length > 0 && {
      more: {
        count: hidden.length,
        open:
          toBuy > hidden.length - toBuy
            ? { tab: 'buy', filter: 'mine' }
            : { tab: 'bring', part: 'mine', filter: 'all' },
      },
    }),
    done: firstOpen < 0,
  };
}

/**
 * What ticking (`on`) or unticking an item sends, in order. `claimedByTick`: my claim on an "each"
 * item came from the tick, so it goes with it.
 */
export function tickActions(
  data: TripData,
  view: TripView,
  item: Item,
  on: boolean,
  claimedByTick: boolean,
): Action[] {
  const itemId = item.id;
  const claim = claimOf(data, itemId, view.me);
  // In the cart too, or finishing the run without it would put it back on the list.
  const inMyRun = claim?.runId !== undefined && claim.runId === view.myRun?.id;
  if (on) {
    return [
      ...(claim ? [] : [{ type: 'setClaim' as const, itemId, quantity: 1 }]),
      { type: 'setPacked', itemId, packed: true },
      ...(inMyRun ? [{ type: 'setInCart' as const, itemId, inCart: true }] : []),
    ];
  }
  if (claimedByTick) return [{ type: 'setClaim', itemId, quantity: 0 }];
  return [
    ...(inMyRun ? [{ type: 'setInCart' as const, itemId, inCart: false }] : []),
    { type: 'setPacked', itemId, packed: false },
  ];
}
