import {
  bulkItemFor,
  ITEM_NAME_MAX,
  parseBulkText,
  sameItem,
  type BulkItem,
  type Item,
  type Meal,
} from '@yallist/domain';

import type { TripView } from './derive';

import { he } from '@/i18n/he';
import { isolate, startsLtr } from '@/lib/bidi';
import type { NewItemInput } from '@/state/reducer';

/** Starts a line right to left even when its first name is in English. */
const RLM = '\u200F';

/** A meal's items, oldest first; added together, in their list's order. */
export const ingredientsOf = (items: readonly Item[], mealId: string) =>
  items
    .filter((i) => i.mealId === mealId)
    .sort(
      (a, b) => (a.createdAt ?? '').localeCompare(b.createdAt ?? '') || a.position - b.position,
    );

const LTR_NAME_MAX = 20;
/**
 * A long English name is shortened here: the line's own "…" would cover its start, and hide the
 * names after it.
 */
const shortName = (name: string) => {
  // By whole characters: a cut through an emoji shows as a broken one.
  const letters = [...name];
  return startsLtr(name) && letters.length > LTR_NAME_MAX
    ? `${letters.slice(0, LTR_NAME_MAX).join('').trimEnd()}…`
    : name;
};

/** The names on one line. */
export const ingredientNames = (items: readonly Item[]) =>
  RLM + items.map((i) => isolate(shortName(i.name))).join(', ');

/** The meal row's line: how many, and how far along the shopping is. */
export function ingredientStatus(
  items: readonly Item[],
  view: Pick<TripView, 'done' | 'status'>,
  { alone, ended }: { alone: boolean; ended: boolean },
): string {
  const words = he.meals.ingredients;
  const total = items.length;
  const count = words.count(total);
  if (ended) return count;
  if (items.every((i) => view.status(i).kind === 'bought')) {
    return `${count} · ${words.bought(total)}`;
  }
  // Nobody to wait for.
  if (alone) return count;
  const missing = items.filter((i) => !view.done(i)).length;
  return `${count} · ${missing > 0 ? words.missing(missing, total) : words.taken(total)}`;
}

/** What the sheet says about what was typed; `again`: it can be added a second time. */
export interface IngredientNote {
  text: string;
  again?: BulkItem;
}

export interface IngredientPlan {
  /** What goes to the API: to add, or to link to the meal. */
  send: BulkItem[];
  /** The names whose rows to show: added, linked or already here. */
  show: string[];
  note?: IngredientNote;
  /** Nothing is taken and the text stays, to shorten. */
  tooLong?: true;
}

/**
 * What typing `text` on a meal does. The same item on either list is never added twice: one on no
 * meal is linked to this one (under its own list and name, which is how the API finds it).
 */
export function planIngredients(
  text: string,
  items: readonly Item[],
  meals: readonly Meal[],
  mealId: string,
): IngredientPlan {
  const words = he.meals.ingredients;
  const lines = parseBulkText(text).map((line) => bulkItemFor(line, 'buy'));
  if (lines.some((l) => l.name.length > ITEM_NAME_MAX)) {
    return { send: [], show: [], note: { text: words.tooLong }, tooLong: true };
  }
  const plan: IngredientPlan = { send: [], show: [] };
  const typed: string[] = [];
  for (const line of lines) {
    if (typed.some((name) => sameItem(name, line.name))) continue;
    typed.push(line.name);
    const held = items.filter((i) => sameItem(i.name, line.name));
    const mealOf = (i: Item) => meals.find((m) => m.id === i.mealId);
    const here = held.find((i) => i.mealId === mealId);
    const free = held.findLast((i) => !mealOf(i));
    if (here) {
      plan.show.push(here.name);
      plan.note = { text: words.here(here.name) };
    } else if (free) {
      plan.send.push({ ...line, list: free.list, name: free.name });
      plan.show.push(free.name);
      plan.note = { text: words.linked(free.name) };
    } else if (held[0]) {
      const other = held[0];
      plan.note = { text: words.other(other.name, mealOf(other)!.name), again: line };
    } else {
      plan.send.push(line);
      plan.show.push(line.name);
      if (line.list === 'bring') plan.note = { text: words.gear(line.name) };
    }
  }
  return plan;
}

/** `להוסיף עוד`: a second one, as a plain add, in the list's category of that name or a new one. */
export function addAgain(
  { list, name, kind, quantityNeeded, category, displayQty }: BulkItem,
  categories: readonly { id: string; list: string; name: string }[],
  mealId: string,
): { item: NewItemInput; newCategory?: string } {
  const own = categories.find(
    (c) => c.list === list && c.name.toLowerCase() === category?.toLowerCase(),
  );
  return {
    item: {
      list,
      name,
      kind,
      quantityNeeded,
      categoryId: own?.id ?? null,
      ...(displayQty && { displayQty }),
      mealId,
    },
    newCategory: own ? undefined : (category ?? undefined),
  };
}
