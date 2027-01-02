import type { Category, Item, ListKind } from '@yallist/domain';

import type { TripData } from '@/state/types';

import { deriveTrip, type TripView } from './derive';
import type { ListSegment } from './place';
import { foldPurchases, type Receipt } from './receipts';

/** Rows under one heading, the missing ones first and the settled ones behind a line. */
export interface ListGroup {
  key: string;
  /** What heads it: a category, or a whole list. None for a list without categories. */
  category?: Category;
  list?: ListKind;
  /** Its place among its list's categories, for its accent. */
  at: number;
  rows: Item[];
  settled: Item[];
  missing: number;
}

export interface ListView {
  groups: ListGroup[];
  /** The buy list's shops, each under one row. */
  receipts: Receipt[];
  /** What the headline counts. */
  count: number;
}

/**
 * What the list place shows on each of its views (docs/design/redesign/direction.md, Navigation):
 * everything missing by list; one list by category; or what's mine. Plain data in and out.
 */
export function listView(
  segment: ListSegment,
  data: Pick<TripData, 'categories' | 'claims' | 'expenses'>,
  view: Pick<TripView, 'items' | 'glance' | 'done' | 'myQuantity'>,
  ended = false,
): ListView {
  if (segment === 'missing') {
    const groups = (['bring', 'buy'] as const).map((list) => {
      const rows = view.glance.missing.filter((i) => i.list === list);
      return { key: list, list, at: 0, rows, settled: [], missing: rows.length };
    });
    return {
      groups: groups.filter((g) => g.rows.length > 0),
      receipts: [],
      count: view.glance.missing.length,
    };
  }
  if (segment === 'mine') {
    const mine = view.items.filter((i) => view.myQuantity(i.id) > 0);
    // What everyone brings for themselves is mine before I said so.
    const own = view.items.filter((i) => i.kind === 'each');
    const bring = view.items.filter(
      (i) => i.list === 'bring' && (mine.includes(i) || own.includes(i)),
    );
    const buy = view.items.filter((i) => i.list === 'buy' && (mine.includes(i) || own.includes(i)));
    const groups: ListGroup[] = [
      { key: 'bring', list: 'bring', at: 0, rows: bring, settled: [], missing: 0 },
      { key: 'buy', list: 'buy', at: 0, rows: buy, settled: [], missing: 0 },
    ];
    // As everywhere else it's counted: without what each brings for themselves.
    const count = view.glance.mine.length;
    return { groups: groups.filter((g) => g.rows.length > 0), receipts: [], count };
  }

  const listed = view.items.filter((i) => i.list === segment);
  // What everyone brings for themselves is under what's mine.
  const items = segment === 'bring' ? listed.filter((i) => i.kind !== 'each') : listed;
  const categories = data.categories
    .filter((c) => c.list === segment)
    .sort((a, b) => a.position - b.position);
  const known = new Set(categories.map((c) => c.id));
  const { receipts, folded } = foldPurchases(
    segment === 'buy' ? items : [],
    new Set(items.map((i) => i.id)),
    categories,
    data.expenses,
  );
  const settledNow = (i: Item) => !ended && view.done(i);
  const groups = [...categories, undefined]
    .map((category, at): ListGroup & { used: boolean; shown: boolean } => {
      const inGroup = (i: Item) =>
        category ? i.categoryId === category.id : !i.categoryId || !known.has(i.categoryId);
      const all = items.filter(inGroup);
      // A shop's items are under its own row.
      const shown = all.filter((i) => !folded.has(i.id));
      return {
        key: category?.id ?? 'none',
        category,
        at,
        rows: shown.filter((i) => !settledNow(i)),
        settled: shown.filter(settledNow),
        missing: ended ? 0 : all.filter((i) => i.kind !== 'each' && !view.done(i)).length,
        used: listed.some(inGroup),
        shown: all.length > 0,
      };
    })
    // An empty category shows, so there's somewhere to add its first item.
    .filter((g) => g.shown || (!ended && g.category && !g.used))
    .map(({ used: _used, shown: _shown, ...group }) => group);
  return {
    groups,
    receipts,
    count: view.glance.missing.filter((i) => i.list === segment).length,
  };
}

/**
 * How far the group is on its way to having everything, 0 to 1, by what is shared: where the
 * friends stand between home and the tent.
 */
export function coveredShare(view: Pick<TripView, 'glance'>): number {
  const { shared, missing } = view.glance;
  return shared.length === 0 ? 0 : 1 - missing.length / shared.length;
}

/**
 * The view that shows `item`: the one that's open, if it does; else what's mine, or its own list,
 * where it may be `behind` the line of its category (that group's key).
 */
export function whereIs(
  item: Item,
  openNow: ListSegment | undefined,
  data: TripData,
  me: string,
): { segment: ListSegment; behind?: string } {
  const view = deriveTrip(data, me);
  const has = (segment: ListSegment) =>
    listView(segment, data, view).groups.some((g) => g.rows.some((i) => i.id === item.id));
  if (openNow && has(openNow)) return { segment: openNow };
  if (has('mine')) return { segment: 'mine' };
  const behind = listView(item.list, data, view).groups.find((g) =>
    g.settled.some((i) => i.id === item.id),
  );
  return { segment: item.list, behind: behind?.key };
}
