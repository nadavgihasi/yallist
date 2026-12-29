import {
  claimedQuantity,
  linkedExpense,
  seatsNeeded,
  SPLIT_MAX_LINES,
  splitMissing,
  type Claim,
  type Item,
  type ListKind,
  type Need,
  type Person,
  type SplitLine,
} from '@yallist/domain';

import { isPending } from '@/state/reducer';
import type { TripData } from '@/state/types';

/** Splitting what's left (docs/specs/split-whats-left.md): the draft, and the edits to it. */

/** The trip as it was when the draft opened; nothing that changes later reshuffles it. */
export interface Draft {
  /** What's missing, in list order. */
  items: (Need & Pick<Item, 'name' | 'kind'> & { needed: number })[];
  /** Every claim on a shared item of the bring list. */
  held: Pick<Claim, 'itemId' | 'userId' | 'quantity'>[];
  /** The active members, first joined first. */
  people: Person[];
  lines: SplitLine[];
}

/** Part of a line, as the draft stands. */
export interface Chunk {
  itemId: string;
  userId: string;
  add: number;
  /** Taken out: shown, and not handed out. */
  off?: boolean;
  /** Whose it was before they were left out, while nobody has changed it since. */
  home?: string;
}

export interface Edits {
  chunks: Chunk[];
  /** Left out of this draft. */
  out: string[];
}

/** One line on screen: what one person is given of one item. */
export interface Row {
  itemId: string;
  userId: string;
  name: string;
  kind: Item['kind'];
  add: number;
  /** How many the item needs, to say `×4 מתוך 8`. */
  needed: number;
  off: boolean;
}

/** A list's saved items the group shares. */
const sharedOf = (data: TripData, list: ListKind) =>
  data.items.filter((i) => i.list === list && i.kind !== 'each' && !isPending(i.id));

const missingOf = (data: TripData, item: Item) =>
  item.quantityNeeded - claimedQuantity(item.id, data.claims);

const activeMembers = (data: TripData) => data.members.filter((m) => m.status === 'active');

/** Whether there's something to hand out, and someone to share it with. */
export const canSplit = (data: TripData, ended: boolean) =>
  !ended &&
  activeMembers(data).length >= 2 &&
  sharedOf(data, 'bring').some((i) => missingOf(data, i) > 0);

/** Items as their list shows them: by category, none last, then place in it. */
function inListOrder(data: TripData, items: Item[]) {
  const place = new Map(data.categories.map((c) => [c.id, c.position]));
  const at = (i: Item) => place.get(i.categoryId ?? '') ?? Number.MAX_SAFE_INTEGER;
  return [...items].sort(
    (a, b) => at(a) - at(b) || a.position - b.position || a.id.localeCompare(b.id),
  );
}

const joinOrder = (data: TripData) =>
  activeMembers(data).sort(
    (a, b) => Date.parse(a.joinedAt) - Date.parse(b.joinedAt) || a.userId.localeCompare(b.userId),
  );

/** Who has what of the shared list as the trip stands, and what's still missing of it. */
export function whoBrings(data: TripData) {
  const shared = inListOrder(data, sharedOf(data, 'bring'));
  const people = joinOrder(data)
    .map(({ userId }) => ({
      userId,
      items: shared.flatMap((i) => {
        const claim = data.claims.find((c) => c.itemId === i.id && c.userId === userId);
        return claim ? [{ name: i.name, quantity: claim.quantity }] : [];
      }),
    }))
    .filter((p) => p.items.length > 0);
  return { people, missing: shared.filter((i) => missingOf(data, i) > 0).map((i) => i.name) };
}

/** Everyone's part of both lists, for the message (docs/specs/send-everyones-part.md). */
export interface Parts {
  /** Only those with something still to bring or buy, first joined first. */
  people: {
    userId: string;
    bring: { name: string; quantity: number }[];
    buy: { name: string; quantity: number; amount?: string }[];
  }[];
  /** What everyone brings for themselves. */
  each: string[];
  missing: string[];
  /** Nothing shared is missing, also not something that isn't saved yet. */
  covered: boolean;
}

export function everyonesPart(data: TripData): Parts {
  // Bought already, in a shopping run or not: nobody's to bring any more.
  const left = data.items.filter((i) => i.list === 'bring' || !linkedExpense(i.id, data.expenses));
  const trip = { ...data, items: left };
  const bring = inListOrder(data, sharedOf(trip, 'bring'));
  const buy = inListOrder(data, sharedOf(trip, 'buy'));
  const taken = (items: Item[], userId: string) =>
    items.flatMap((i) => {
      const claim = data.claims.find((c) => c.itemId === i.id && c.userId === userId);
      // The amount is the whole item's: on a quantity people share, it'd be everyone's.
      const amount = i.kind === 'qty' ? undefined : i.displayQty;
      return claim ? [{ name: i.name, quantity: claim.quantity, amount, have: claim.packed }] : [];
    });
  const plain = ({ name, quantity }: { name: string; quantity: number }) => ({ name, quantity });
  const isMissing = (i: Item) => missingOf(data, i) > 0;
  return {
    people: joinOrder(data)
      .map(({ userId }) => {
        const toBuy = taken(buy, userId);
        return {
          userId,
          // Something to buy that they marked as already with them is only to bring.
          bring: [...taken(bring, userId), ...toBuy.filter((i) => i.have)].map(plain),
          buy: toBuy.filter((i) => !i.have).map((i) => ({ ...plain(i), amount: i.amount })),
        };
      })
      .filter((p) => p.bring.length + p.buy.length > 0),
    each: (['bring', 'buy'] as const).flatMap((list) =>
      inListOrder(
        data,
        left.filter((i) => i.list === list && i.kind === 'each' && !isPending(i.id)),
      ).map((i) => i.name),
    ),
    missing: [...bring, ...buy].filter(isMissing).map((i) => i.name),
    covered: !left.some((i) => i.kind !== 'each' && isMissing(i)),
  };
}

/** Whether the trip's share button sends everyone's part, or as before only what's missing. */
export const sendsParts = (data: TripData, parts: Parts) =>
  activeMembers(data).length >= 2 && parts.people.length > 0;

export function splitDraft(data: TripData): Draft {
  const shared = inListOrder(data, sharedOf(data, 'bring'));
  const items = shared
    .map((i) => ({
      itemId: i.id,
      name: i.name,
      kind: i.kind,
      needed: i.quantityNeeded,
      missing: missingOf(data, i),
    }))
    .filter((i) => i.missing > 0);
  const ids = new Set(shared.map((i) => i.id));
  const held = data.claims
    .filter((c) => ids.has(c.itemId))
    .map(({ itemId, userId, quantity }) => ({ itemId, userId, quantity }));
  const people = joinOrder(data)
    // An API from before rides sends no companions.
    .map((m) => ({ userId: m.userId, party: seatsNeeded(data.rides?.companions, m.userId) }));
  return { items, held, people, lines: splitMissing(items, held, people) };
}

export const startEdits = (draft: Draft): Edits => ({ chunks: draft.lines, out: [] });

const same = (c: Chunk, itemId: string, userId: string) =>
  c.itemId === itemId && c.userId === userId;

/**
 * The whole line goes to `to`. What was taken out of theirs is dropped, not added to it: they get
 * what was moved and nothing more.
 */
export function move(edits: Edits, itemId: string, from: string, to: string): Edits {
  if (from === to) return edits;
  const moved = edits.chunks
    .filter((c) => same(c, itemId, from))
    .map((c) => ({ itemId, userId: to, add: c.add }));
  const rest = edits.chunks.filter(
    (c) => !same(c, itemId, from) && !(c.off && same(c, itemId, to)),
  );
  return { ...edits, chunks: [...rest, ...moved] };
}

/** Takes the line out, or puts it back. */
export const setOff = (edits: Edits, itemId: string, userId: string, off: boolean): Edits => ({
  ...edits,
  chunks: edits.chunks.map((c) =>
    same(c, itemId, userId) ? { itemId, userId, add: c.add, off } : c,
  ),
});

/**
 * Hands out only their lines, by the same rule over what everyone else has in the draft. Whoever's
 * line for an item was taken out gets no more of it; with nobody else, the line leaves with them.
 */
export function leaveOut(draft: Draft, edits: Edits, userId: string): Edits {
  const out = [...edits.out, userId];
  const theirs = edits.chunks.filter((c) => c.userId === userId && !c.off);
  let chunks = edits.chunks.filter((c) => !theirs.includes(c));
  const people = draft.people.filter((p) => !out.includes(p.userId));
  const given = chunks
    .filter((c) => !c.off)
    .map((c) => ({ itemId: c.itemId, userId: c.userId, quantity: c.add }));
  // In list order, one chunk at a time, so each keeps where it came from.
  const order = new Map(draft.items.map((i, index) => [i.itemId, index]));
  for (const chunk of [...theirs].sort((a, b) => order.get(a.itemId)! - order.get(b.itemId)!)) {
    const refused = (p: Person) => chunks.some((c) => c.off && same(c, chunk.itemId, p.userId));
    const takers = people.filter((p) => !refused(p));
    if (takers.length === 0) {
      chunks = [...chunks, chunk];
      continue;
    }
    const lines = splitMissing(
      [{ itemId: chunk.itemId, missing: chunk.add }],
      [...draft.held, ...given],
      takers,
    );
    given.push(...lines.map((l) => ({ itemId: l.itemId, userId: l.userId, quantity: l.add })));
    chunks = [...chunks, ...lines.map((l) => ({ ...l, home: chunk.home ?? userId }))];
  }
  return { chunks, out };
}

/** Back in, with the lines that moved off them and that nobody changed since. */
export const bringBack = (edits: Edits, userId: string): Edits => ({
  out: edits.out.filter((id) => id !== userId),
  chunks: edits.chunks.map((c) =>
    c.home === userId ? { itemId: c.itemId, userId, add: c.add } : c,
  ),
});

/**
 * The lines on screen, in list order, then by joining order. No more than one request takes, so
 * what shows is what is sent.
 */
export function draftRows(draft: Draft, edits: Edits): { rows: Row[]; capped: boolean } {
  const rows: Row[] = [];
  for (const { itemId, name, kind, needed } of draft.items) {
    for (const { userId } of draft.people) {
      if (edits.out.includes(userId)) continue;
      const chunks = edits.chunks.filter((c) => same(c, itemId, userId));
      if (chunks.length === 0) continue;
      const add = chunks.reduce((sum, c) => sum + c.add, 0);
      rows.push({ itemId, userId, name, kind, needed, add, off: chunks.every((c) => !!c.off) });
    }
  }
  return { rows: rows.slice(0, SPLIT_MAX_LINES), capped: rows.length > SPLIT_MAX_LINES };
}

/** The request's lines: what's shown and not taken out, with what each held in the draft. */
export const toLines = (draft: Draft, rows: readonly Row[]) =>
  rows
    .filter((r) => !r.off)
    .map(({ itemId, userId, add }) => ({
      itemId,
      userId,
      add,
      held: claimedQuantity(
        itemId,
        draft.held.filter((c) => c.userId === userId),
      ),
    }));

type Given = { itemId: string; userId: string; quantity: number };

/** How many lines gave someone less than the draft said, because others took some meanwhile. */
export const shortOf = (
  lines: readonly { itemId: string; userId: string; held: number; add: number }[],
  given: readonly Given[],
) =>
  given.filter((g) =>
    lines.some(
      (l) => l.itemId === g.itemId && l.userId === g.userId && g.quantity < l.held + l.add,
    ),
  ).length;

/** How many different items the person holds besides the ones the draft gives them. */
export const heldBesides = (draft: Draft, userId: string, rows: readonly Row[]) => {
  const given = new Set(rows.filter((r) => r.userId === userId && !r.off).map((r) => r.itemId));
  return new Set(
    draft.held.filter((c) => c.userId === userId && !given.has(c.itemId)).map((c) => c.itemId),
  ).size;
};
