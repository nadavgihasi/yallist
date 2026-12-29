import { claimsFor, linkedExpense } from '@yallist/domain';

import { headcount } from '@/i18n/he';
import { countdown } from '@/lib/dates';
import { recapMessage } from '@/lib/share';
import type { TripData } from '@/state/types';

import type { TripView } from './derive';
import type { ListTarget } from './plan';
import type { RidesView } from './rides';
import { myBalance } from './settle';

export type RecapSettle =
  | { kind: 'owe' | 'owed'; agorot: number }
  /** Mine is closed; `open` transfers of others aren't. */
  | { kind: 'square'; open: number }
  | { kind: 'settled' };

export interface Recap {
  /** Me first. No ids when alone with companions: the count says it. */
  people?: { ids: string[]; count: string; total: number };
  /** Everyone who took something, in member order, with the names of what they took. */
  took: { userId: string; names: string[] }[];
  /** Where the full list is. */
  list: ListTarget;
  /** In agorot, only above 0. */
  total?: number;
  settle?: RecapSettle;
  /** No money was recorded: one link stands for the total and the settle row. */
  noExpenses: boolean;
  album?: 'open' | 'add';
  menu: boolean;
}

/**
 * What a finished trip's card shows, from the day after it ended. Only what was recorded, and no
 * one's debts but mine.
 */
export function deriveRecap(
  data: TripData,
  view: TripView,
  rides: RidesView | undefined,
  day: string,
): Recap | undefined {
  const { trip, expenses, payments } = data;
  if (countdown(trip.startsOn, trip.endsOn, day).phase !== 'after') return undefined;
  const { activeIds, transfers, me } = view;
  const alone = activeIds.length === 1;
  const extra = rides?.extra ?? 0;
  const people =
    alone && extra === 0
      ? undefined
      : {
          ids: alone ? [] : [...activeIds].sort((a, b) => Number(b === me) - Number(a === me)),
          count: headcount(activeIds.length, extra),
          total: activeIds.length + extra,
        };

  // Shared things that were taken: all there was to bring, and what was in fact bought.
  const items = view.items
    .filter(
      (i) =>
        i.kind !== 'each' && (i.list === 'bring' || linkedExpense(i.id, expenses) !== undefined),
    )
    .sort((a, b) => Number(b.list === 'bring') - Number(a.list === 'bring'));
  const took = (alone ? [] : activeIds)
    .map((userId) => ({
      userId,
      names: items
        .filter((i) => claimsFor(i.id, data.claims).some((c) => c.userId === userId))
        .map((i) => i.name),
    }))
    .filter((p) => p.names.length > 0);
  const brought = items.some(
    (i) =>
      i.list === 'bring' && claimsFor(i.id, data.claims).some((c) => activeIds.includes(c.userId)),
  );

  const balance = myBalance(transfers, me);
  const settle: RecapSettle | undefined =
    balance !== 0
      ? { kind: balance < 0 ? 'owe' : 'owed', agorot: Math.abs(balance) }
      : transfers.length > 0
        ? { kind: 'square', open: transfers.length }
        : !alone && (expenses.length > 0 || payments.length > 0)
          ? { kind: 'settled' }
          : undefined;
  const organizer = view.memberById.get(me)?.role === 'organizer';

  return {
    people,
    took,
    list: brought ? { tab: 'bring', part: 'shared', filter: 'all' } : { tab: 'buy', filter: 'all' },
    ...(view.totalSpent > 0 && { total: view.totalSpent }),
    settle,
    noExpenses: expenses.length === 0 && payments.length === 0 && transfers.length === 0,
    album: trip.albumUrl ? 'open' : organizer ? 'add' : undefined,
    // An API from before meals sends none.
    menu: ((data.meals as TripData['meals'] | undefined)?.length ?? 0) > 0,
  };
}

/**
 * The finished trip as a WhatsApp message, or undefined when there's nothing to tell. The settle
 * row stays out of it: friends who weren't there may read it.
 */
export function recapShareText(
  trip: TripData['trip'],
  view: TripView,
  { people, took, total }: Recap,
  site: string,
): string | undefined {
  if (!people && took.length === 0 && total === undefined) return undefined;
  return recapMessage(
    trip,
    people && { ...people, names: people.ids.map(view.displayNameOf) },
    took.map((p) => ({ name: view.displayNameOf(p.userId), items: p.names })),
    total,
    site,
  );
}
