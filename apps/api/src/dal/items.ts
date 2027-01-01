import { storedQuantity, templateFor, type TemplateId } from '@yallist/domain';
import { and, asc, eq, inArray, isNull, max } from 'drizzle-orm';

import { fail } from '../access';
import { items } from '../db/schema';
import type { Executor, Tx } from '../db/tx';
import { insertCategories, listCategories } from './categories';

type NewItem = Omit<
  typeof items.$inferInsert,
  'tripId' | 'position' | 'createdBy' | 'legacyCategory'
>;
type ItemChanges = Partial<Omit<NewItem, 'id'> & { position: number }>;

/** A live (not deleted) item of the trip. Writes pass `lock`: claims and edits run one at a time. */
export async function findItem(
  tx: Executor,
  tripId: string,
  itemId: string,
  { lock = false } = {},
) {
  const query = tx
    .select()
    .from(items)
    .where(and(eq(items.id, itemId), eq(items.tripId, tripId), isNull(items.deletedAt)));
  const [item] = await (lock ? query.for('update') : query);
  return item;
}

/** By the id its creator chose: any trip's, deleted ones too. */
export async function findItemById(tx: Executor, itemId: string) {
  const [item] = await tx.select().from(items).where(eq(items.id, itemId));
  return item;
}

export async function lockItem(tx: Tx, tripId: string, itemId: string) {
  const item = await findItem(tx, tripId, itemId, { lock: true });
  if (!item) throw fail(404, 'Item not found');
  return item;
}

/**
 * The trip's live items among these, locked in id order, so two writes locking several of the
 * same items can't deadlock. One that's gone is left out.
 */
export const lockItems = (tx: Tx, tripId: string, itemIds: string[]) =>
  tx
    .select()
    .from(items)
    .where(and(inArray(items.id, itemIds), eq(items.tripId, tripId), isNull(items.deletedAt)))
    .orderBy(items.id)
    .for('update');

/** The position after the last item of the list. */
export async function endOfList(tx: Executor, tripId: string, list: NewItem['list']) {
  const [last] = await tx
    .select({ position: max(items.position) })
    .from(items)
    .where(and(eq(items.tripId, tripId), eq(items.list, list)));
  return (last?.position ?? -1) + 1;
}

/** Adds the item at the end of its list. */
export async function appendItem(tx: Executor, tripId: string, createdBy: string, item: NewItem) {
  const position = await endOfList(tx, tripId, item.list);
  const [created] = await tx
    .insert(items)
    .values({ ...item, tripId, position, createdBy, legacyCategory: '' })
    .returning();
  return created!;
}

/**
 * Copies the template's categories and items into the trip: the bring list, then the buy list,
 * each in the template's order, with its position in its list. What fits the season of `startsOn`.
 */
export async function seedItems(
  tx: Executor,
  tripId: string,
  createdBy: string,
  template: TemplateId,
  startsOn: string,
) {
  const seed = (['bring', 'buy'] as const).flatMap((list) =>
    templateFor(template, startsOn)
      .filter((item) => item.list === list)
      .map((item, position) => ({ ...item, position })),
  );
  if (seed.length === 0) return;
  // In order of first appearance, one per list and name.
  const categories = new Map(
    seed.map((i) => [`${i.list}/${i.category}`, { list: i.list, name: i.category }]),
  );
  const categoryIds = await insertCategories(tx, tripId, [...categories.values()]);
  await tx.insert(items).values(
    seed.map(({ category, ...item }) => ({
      ...item,
      tripId,
      createdBy,
      categoryId: categoryIds.get(`${item.list}/${category}`),
      legacyCategory: '',
    })),
  );
}

/**
 * The most items and categories a new trip copies from another, together: well under DSQL's 3,000
 * rows in a transaction, with room for the trip's own.
 */
export const COPY_MAX = 2000;

/**
 * Copies another trip's categories, empty ones too, and its items into a new, empty trip, in the
 * same order. What they are, not who took them, their purchases, notes or meals, which belong to
 * that trip.
 */
export async function copyLists(
  tx: Executor,
  fromTripId: string,
  tripId: string,
  createdBy: string,
) {
  const [categories, source] = await Promise.all([
    listCategories(tx, [fromTripId]),
    tx
      .select()
      .from(items)
      .where(and(eq(items.tripId, fromTripId), isNull(items.deletedAt)))
      .orderBy(asc(items.list), asc(items.position)),
  ]);
  if (categories.length + source.length > COPY_MAX) throw fail(409, 'Too much to copy');
  const key = (c: { list: string; name: string }) => `${c.list}/${c.name}`;
  const newIds = await insertCategories(
    tx,
    tripId,
    categories.map(({ list, name, color }) => ({ list, name, color })),
  );
  const categoryIds = new Map(categories.map((c) => [c.id, newIds.get(key(c))]));
  if (source.length === 0) return;
  const next = { bring: 0, buy: 0 };
  await tx.insert(items).values(
    source.map(({ list, name, kind, quantityNeeded, perPeople, unit, displayQty, categoryId }) => ({
      list,
      name,
      kind,
      // A rule comes along, and counts the new trip's one person.
      ...(kind === 'qty' && perPeople
        ? { perPeople, quantityNeeded: storedQuantity(perPeople, 1) }
        : { quantityNeeded }),
      unit,
      displayQty,
      categoryId: categoryId && categoryIds.get(categoryId),
      position: next[list]++,
      tripId,
      createdBy,
      legacyCategory: '',
    })),
  );
}

export async function updateItem(tx: Executor, itemId: string, changes: ItemChanges) {
  const [item] = await tx.update(items).set(changes).where(eq(items.id, itemId)).returning();
  return item!;
}

/** Soft delete: the item and its claims disappear from the trip, the history stays. */
export const deleteItem = (tx: Executor, itemId: string) =>
  tx.update(items).set({ deletedAt: new Date() }).where(eq(items.id, itemId));
