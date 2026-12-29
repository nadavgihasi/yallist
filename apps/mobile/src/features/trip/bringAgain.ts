import { claimCap, itemKey, type Category, type Claim, type Item } from '@yallist/domain';

import { isPending } from '@/state/reducer';

/** A trip's lists, as much of them as the matching reads. */
interface Lists {
  items: readonly Item[];
  claims: readonly Claim[];
  categories: readonly Category[];
}

/** An item of this trip that I brought last time, and how much of it then. */
export interface Again {
  item: Item;
  quantity: number;
}

export interface Offered extends Again {
  /** Less is left than I brought last time. */
  left: boolean;
}

/** The bring list's live items in the order the list shows them. */
function inListOrder(items: readonly Item[], categories: readonly Category[]): Item[] {
  const place = new Map(
    categories
      .filter((c) => c.list === 'bring')
      .sort((a, b) => a.position - b.position)
      .map((c, i) => [c.id, i]),
  );
  const of = (item: Item) => place.get(item.categoryId ?? '') ?? place.size;
  return items
    .filter((i) => i.list === 'bring' && !isPending(i.id))
    .sort((a, b) => of(a) - of(b) || a.position - b.position);
}

/**
 * This trip's items that are the ones I brought on `old`, in list order. Items of one name pair
 * up in order, counting everyone's, so two people who each brought a tent aren't both offered the
 * first. Names go through the catalog, which is slow: memoize on the lists.
 */
export function matchAgain(
  old: Lists,
  items: readonly Item[],
  categories: readonly Category[],
  me: string,
): Again[] {
  const now = inListOrder(items, categories);
  const byName = new Map<string, Item[]>();
  for (const item of now) {
    const key = itemKey(item.name);
    byName.set(key, [...(byName.get(key) ?? []), item]);
  }
  const mine = new Map(old.claims.filter((c) => c.userId === me).map((c) => [c.itemId, c]));
  const seen = new Map<string, number>();
  const found = new Map<string, number>();
  for (const before of inListOrder(old.items, old.categories)) {
    const key = itemKey(before.name);
    const nth = seen.get(key) ?? 0;
    seen.set(key, nth + 1);
    const group = byName.get(key);
    const item = group?.[Math.min(nth, group.length - 1)];
    const claim = mine.get(before.id);
    // Everyone brings their own "each" item; 2 bags aren't 2 kilos.
    if (!item || !claim || before.kind === 'each' || item.kind === 'each') continue;
    if ((before.unit ?? '') !== (item.unit ?? '') || found.has(item.id)) continue;
    found.set(item.id, claim.quantity);
  }
  return now.flatMap((item) => {
    const quantity = found.get(item.id);
    return quantity ? [{ item, quantity }] : [];
  });
}

/** Of the matches, what I can still take and what others already have. */
export function splitAgain(
  matches: readonly Again[],
  claims: readonly Claim[],
  me: string,
): { offered: Offered[]; taken: Item[] } {
  const offered: Offered[] = [];
  const taken: Item[] = [];
  for (const { item, quantity } of matches) {
    if (claims.some((c) => c.itemId === item.id && c.userId === me)) continue;
    const cap = claimCap(item, claims, me);
    if (cap > 0) offered.push({ item, quantity: Math.min(quantity, cap), left: cap < quantity });
    else taken.push(item);
  }
  return { offered, taken };
}

export const bringAgain = (
  old: Lists,
  items: readonly Item[],
  categories: readonly Category[],
  claims: readonly Claim[],
  me: string,
) => splitAgain(matchAgain(old, items, categories, me), claims, me);

/** What was taken in one go, from the card or the sheet. */
export interface Taken {
  id: string;
  name: string;
}

export type AgainState =
  { kind: 'offer' } | { kind: 'done'; count: number; name: string } | { kind: 'none' };

/**
 * Which card shows. While my changes are pending, what I tapped counts: a refusal of one restores
 * the trip from before it, so later claims vanish until the refetch. After that, what I hold, and
 * with none of it the offer returns.
 */
export function againState({
  taken,
  claims,
  me,
  pending,
  dismissed,
  offered,
  ended,
}: {
  taken: readonly Taken[];
  claims: readonly Claim[];
  me: string;
  pending: boolean;
  /** Undefined until known. */
  dismissed: boolean | undefined;
  offered: number;
  ended: boolean;
}): AgainState {
  if (ended) return { kind: 'none' };
  const held = pending
    ? taken
    : taken.filter((t) => claims.some((c) => c.itemId === t.id && c.userId === me));
  if (held.length > 0) return { kind: 'done', count: held.length, name: held[0]!.name };
  return dismissed === false && offered > 0 ? { kind: 'offer' } : { kind: 'none' };
}

/** The old trip to match against: none once I can't open it, even with a copy saved on the device. */
export const oldTripData = <T>(data: T | undefined, status: number | undefined): T | undefined =>
  status === 404 ? undefined : data;
