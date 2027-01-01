import {
  findCatalogItem,
  neededFor,
  sameItem,
  storedQuantity,
  type CatalogItem,
  type Category,
  type Item,
  type ItemKind,
  type ListKind,
} from '@yallist/domain';

import type { Action, ItemChanges, NewItemInput } from '@/state/reducer';
import type { Answer } from '@/state/trips';

/** The longest item name the API takes (`text(80)` in apps/api/src/routes/items.ts). */
export const ITEM_NAME_MAX = 80;

/** The counter shows once a name is this close to the limit. */
export const COUNTER_FROM = ITEM_NAME_MAX - 20;

/** Sends `action`, having `answer` told when the API takes or refuses it. */
type Act = (action: Action, answer: Answer) => void;

/**
 * Sends a change and settles once the API answered it, without waiting for the trip to refetch:
 * the add sheet stays open until then, so a failed save keeps what was typed. Offline, known now
 * or only once the request got no answer, the change queues (shown at once) as any other, so there
 * is nothing to wait for.
 */
export const saved = (act: Act, action: Action, online: boolean): Promise<void> =>
  new Promise((resolve, reject) => {
    act(action, { onSaved: () => resolve(), onError: reject, onWaiting: () => resolve() });
    if (!online) resolve();
  });

/** The ids of what the add sheet sent last. */
export interface SentIds {
  item: string;
  category: string;
  typed: string;
}

/**
 * The ids to save with. Saving again after a lost answer keeps them, so nothing is added twice;
 * once something was changed they are new, or the API would answer with the first version.
 * Compared by what the person chose: the first save may have made the category, which then has an
 * id in the trip, and a rule's number follows who's coming.
 */
export function sameIds(
  last: SentIds | undefined,
  item: NewItemInput,
  category: string | undefined,
  newId: () => string,
): SentIds {
  const typed = JSON.stringify({
    ...item,
    categoryId: undefined,
    quantityNeeded: item.perPeople ? undefined : item.quantityNeeded,
    category,
  });
  return last?.typed === typed ? last : { item: newId(), category: newId(), typed };
}

/** Marks the "new category" chip as the picked category. */
export const NEW = 'new';

/** What the add sheet holds. `category` is a category id, `NEW`, or undefined: uncategorized. */
export interface Draft {
  list: ListKind;
  name: string;
  kind: ItemKind;
  qty: number;
  /** The quantity follows who's coming, one for every this many; absent: `qty` is it. */
  perPeople?: number;
  category?: string;
  /** The name for a `NEW` category. */
  newName: string;
}

/** The draft's category, if it is on the draft's list (or `NEW`); else uncategorized. */
export const pickedCategory = (draft: Draft, categories: readonly Category[]) =>
  draft.category === NEW || categories.some((c) => c.id === draft.category && c.list === draft.list)
    ? draft.category
    : undefined;

/**
 * The draft as a catalog item fills it in: its name, list, how it's counted and its category (the
 * trip's own if it has one of that name, otherwise a new one, unless one is already picked). Both
 * tapping a suggestion and saving a name the catalog knows do this.
 */
export function fillFromCatalog(
  draft: Draft,
  entry: CatalogItem,
  categories: readonly Category[],
): Draft {
  const picked = pickedCategory(draft, categories);
  const own = categories.find((c) => c.list === entry.list && c.name === entry.category);
  const next: Draft = {
    ...draft,
    name: entry.name,
    list: entry.list,
    kind: entry.kind,
    qty: entry.kind === 'qty' ? entry.quantityNeeded : draft.qty,
    // The catalog's counts are fixed numbers.
    perPeople: undefined,
  };
  if (own) return { ...next, category: own.id };
  if (picked === undefined) return { ...next, category: NEW, newName: entry.category };
  return next;
}

/**
 * A new item's name typed in full as the catalog has it on this list, or another name for it
 * (`גריל` for `מנגל`): saving it fills it in as tapping its suggestion would. Not one on the other
 * list: typing doesn't move the item there; its suggestion still can.
 */
export function typedCatalogItem(draft: Draft): CatalogItem | undefined {
  const entry = findCatalogItem(draft.name);
  return entry?.list === draft.list ? entry : undefined;
}

/**
 * The number a rule leaves when turned off: the one from `before` it, or else what it needs. At
 * least 2, and never under what's already taken.
 */
export const fixedQuantity = (perPeople: number, people: number, taken: number, before?: number) =>
  Math.max(2, before ?? neededFor(perPeople, people), taken);

/** A qty draft's number as sent; with a rule, the stand-in an API from before rules accepts. */
const quantityOf = ({ qty, perPeople }: Draft, people: number) =>
  perPeople ? storedQuantity(perPeople, people) : qty;

/**
 * What saving the draft sends. `newCategory` is the name of a category to create for it.
 * `people`: everyone coming, which a rule follows.
 */
export function toSave(
  d: Draft,
  categories: readonly Category[],
  people: number,
): { item: NewItemInput; newCategory?: string } {
  const picked = pickedCategory(d, categories);
  const newName = d.newName.trim();
  // Typing an existing name picks that category instead of making a second one.
  const existing = categories.find(
    (c) => c.list === d.list && c.name.toLowerCase() === newName.toLowerCase(),
  );
  const categoryId = picked === NEW ? (existing?.id ?? null) : (picked ?? null);
  return {
    item: {
      list: d.list,
      name: d.name.trim(),
      kind: d.kind,
      quantityNeeded: d.kind !== 'qty' ? 1 : quantityOf(d, people),
      ...(d.kind === 'qty' && { perPeople: d.perPeople ?? null }),
      categoryId,
    },
    newCategory: picked === NEW && !existing ? newName : undefined,
  };
}

/**
 * What saving an edit sends. `opened`: the item as the form opened with it. A quantity nobody
 * touched is left out, or renaming an item would undo what someone else changed meanwhile.
 */
export function toChanges(item: NewItemInput, opened: Item): ItemChanges {
  const { kind, quantityNeeded, perPeople, ...rest } = item;
  const untouched =
    kind === 'qty' &&
    opened.kind === 'qty' &&
    (perPeople ?? undefined) === opened.perPeople &&
    (!!perPeople || quantityNeeded === opened.quantityNeeded);
  return untouched ? rest : item;
}

/**
 * The item a list already has under that name, or another name of it (`גריל` for `מנגל`): the same
 * check my bag makes, so both screens agree on what's a duplicate.
 */
export const duplicateOf = (
  items: readonly Item[],
  { list, name }: Pick<NewItemInput, 'list' | 'name'>,
): Item | undefined => items.find((i) => i.list === list && sameItem(i.name, name));
