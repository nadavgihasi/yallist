import { MEAL_SLOTS, type Meal } from '@yallist/domain';
import { and, asc, eq, inArray, sql } from 'drizzle-orm';

import { items, mealCooks, tripMeals } from '../db/schema';
import type { Executor, Tx } from '../db/tx';

type MealRow = typeof tripMeals.$inferSelect;
type CookRow = typeof mealCooks.$inferSelect;

export const listMeals = (tx: Executor, tripIds: string[]) =>
  tx
    .select()
    .from(tripMeals)
    .where(inArray(tripMeals.tripId, tripIds))
    .orderBy(asc(tripMeals.day), asc(tripMeals.createdAt), asc(tripMeals.id));

const mealsOf = (tx: Executor, tripIds: string[]) =>
  tx.select({ id: tripMeals.id }).from(tripMeals).where(inArray(tripMeals.tripId, tripIds));

export const listCooks = (tx: Executor, tripIds: string[]) =>
  tx
    .select()
    .from(mealCooks)
    .where(inArray(mealCooks.mealId, mealsOf(tx, tripIds)))
    .orderBy(asc(mealCooks.since), asc(mealCooks.userId));

/**
 * One trip's meals (`rows`, as `listMeals` orders them) as the app gets them, in the order they're
 * eaten. Only active members cook: an API from before meals, still serving during a deploy,
 * removes a member and leaves them in the kitchen.
 */
export const toMeals = (rows: MealRow[], cooks: CookRow[], activeIds: string[]): Meal[] =>
  rows
    .map(({ id, day, slot, name }) => ({
      id,
      day,
      slot,
      name,
      cooks: cooks
        .filter((c) => c.mealId === id && activeIds.includes(c.userId))
        .map((c) => c.userId),
      takesItems: true,
    }))
    .sort((a, b) =>
      a.day === b.day
        ? MEAL_SLOTS.indexOf(a.slot) - MEAL_SLOTS.indexOf(b.slot)
        : a.day < b.day
          ? -1
          : 1,
    );

export async function findMealById(tx: Executor, id: string) {
  const [meal] = await tx.select().from(tripMeals).where(eq(tripMeals.id, id));
  return meal;
}

export const cooksOf = (tx: Executor, mealId: string) =>
  tx
    .select()
    .from(mealCooks)
    .where(eq(mealCooks.mealId, mealId))
    .orderBy(asc(mealCooks.since), asc(mealCooks.userId));

export async function insertMeal(tx: Tx, values: typeof tripMeals.$inferInsert) {
  const [meal] = await tx.insert(tripMeals).values(values).returning();
  return meal!;
}

/**
 * The trip's meal, locked by writing to it, with `changes`. Someone who starts to cook adds a row
 * of their own, which DSQL would commit beside the meal's deletion; both writing the meal's row
 * makes one of them wait (Postgres) or run again (DSQL).
 */
export async function lockMeal(
  tx: Tx,
  tripId: string,
  mealId: string,
  changes: Partial<Pick<MealRow, 'day' | 'slot' | 'name'>> = {},
) {
  const [meal] = await tx
    .update(tripMeals)
    .set({ ...changes, updatedAt: sql`now()` })
    .where(and(eq(tripMeals.id, mealId), eq(tripMeals.tripId, tripId)))
    .returning();
  return meal;
}

/** Adds cooks to a locked meal; returns those who weren't cooking it already. */
export async function addCooks(tx: Tx, mealId: string, userIds: string[]) {
  if (userIds.length === 0) return [];
  const added = await tx
    .insert(mealCooks)
    .values(userIds.map((userId) => ({ mealId, userId })))
    .onConflictDoNothing()
    .returning({ userId: mealCooks.userId });
  return added.map((c) => c.userId);
}

/** Takes cooks off a locked meal; returns those who were cooking it. */
export async function removeCooks(tx: Tx, mealId: string, userIds: string[]) {
  if (userIds.length === 0) return [];
  const removed = await tx
    .delete(mealCooks)
    .where(and(eq(mealCooks.mealId, mealId), inArray(mealCooks.userId, userIds)))
    .returning({ userId: mealCooks.userId });
  return removed.map((c) => c.userId);
}

/** Deletes a locked meal. Its ingredients stay on the lists, as items of no meal. */
export async function deleteMeal(tx: Tx, tripId: string, mealId: string) {
  await tx
    .update(items)
    .set({ mealId: null })
    .where(and(eq(items.tripId, tripId), eq(items.mealId, mealId)));
  await tx.delete(mealCooks).where(eq(mealCooks.mealId, mealId));
  await tx.delete(tripMeals).where(eq(tripMeals.id, mealId));
}

export async function deleteMeals(tx: Executor, tripId: string) {
  await tx.delete(mealCooks).where(inArray(mealCooks.mealId, mealsOf(tx, [tripId])));
  await tx.delete(tripMeals).where(eq(tripMeals.tripId, tripId));
}

/** Someone out of the trip cooks nothing in it. Their meals stay, for others to take. */
export const dropCooking = (tx: Tx, tripId: string, userId: string) =>
  tx
    .delete(mealCooks)
    .where(and(eq(mealCooks.userId, userId), inArray(mealCooks.mealId, mealsOf(tx, [tripId]))));

/** Moves every meal of the trip by `days`. */
export const shiftMeals = (tx: Tx, tripId: string, days: number) =>
  tx
    .update(tripMeals)
    .set({ day: sql`${tripMeals.day} + ${days}::integer`, updatedAt: sql`now()` })
    .where(eq(tripMeals.tripId, tripId));
