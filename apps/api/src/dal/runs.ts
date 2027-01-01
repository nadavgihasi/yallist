import { and, asc, eq, isNotNull, isNull, sql } from 'drizzle-orm';

import { fail } from '../access';
import { claims, items, shoppingRuns } from '../db/schema';
import type { Executor, Tx } from '../db/tx';
import { toItem } from '../trip-data';

type Run = typeof shoppingRuns.$inferSelect;

/** `קניות · 4 פריטים`: the run's expense, as the money tab lists it. */
export const runDescription = (n: number) => `קניות · ${n === 1 ? 'פריט אחד' : `${n} פריטים`}`;

export const toRun = (run: Run) => ({
  id: run.id,
  shopperId: run.shopperId,
  startedAt: run.startedAt.toISOString(),
});

/** The shopper's active run in the trip, if any. */
export async function findActiveRun(tx: Executor, tripId: string, shopperId: string) {
  const [run] = await tx
    .select()
    .from(shoppingRuns)
    .where(
      and(
        eq(shoppingRuns.tripId, tripId),
        eq(shoppingRuns.shopperId, shopperId),
        eq(shoppingRuns.status, 'active'),
      ),
    );
  return run;
}

export async function insertRun(tx: Executor, tripId: string, shopperId: string) {
  const [run] = await tx
    .insert(shoppingRuns)
    .values({ tripId, shopperId, status: 'active', active: true })
    .returning();
  return run!;
}

/** The trip's run, locked, for its shopper: 404 or 403 otherwise. */
export async function lockRun(tx: Tx, tripId: string, runId: string, shopperId: string) {
  const [run] = await tx
    .select()
    .from(shoppingRuns)
    .where(and(eq(shoppingRuns.id, runId), eq(shoppingRuns.tripId, tripId)))
    .for('update');
  if (!run) throw fail(404, 'Shopping run not found');
  if (run.shopperId !== shopperId) throw fail(403, 'Only the shopper');
  return run;
}

/** `lockRun` for a change only an active run takes: 409 once it is over. */
export async function lockActiveRun(tx: Tx, tripId: string, runId: string, shopperId: string) {
  const run = await lockRun(tx, tripId, runId, shopperId);
  if (run.status !== 'active') throw fail(409, 'The shopping run is over');
  return run;
}

/** The run's claims on items still on the list, in list order. */
export const runClaims = (tx: Executor, runId: string) =>
  tx
    .select({ itemId: claims.itemId, inCart: isNotNull(claims.inCartAt).mapWith(Boolean) })
    .from(claims)
    .innerJoin(items, eq(items.id, claims.itemId))
    .where(and(eq(claims.runId, runId), isNull(items.deletedAt)))
    .orderBy(asc(items.position));

/**
 * Claims the whole item for the run's shopper. `held`: how much of it they already had, which may
 * be more than a rule now needs and is never lowered.
 */
export async function claimForRun(
  tx: Executor,
  run: Run,
  item: typeof items.$inferSelect,
  people: number,
  held: number | undefined,
) {
  const quantity = Math.max(toItem(item, people).quantityNeeded, held ?? 0);
  const claim = { quantity, runId: run.id };
  if (held === undefined) {
    await tx.insert(claims).values({ ...claim, itemId: item.id, userId: run.shopperId });
  } else {
    await tx
      .update(claims)
      .set({ ...claim, heldQuantity: held, inCartAt: null })
      .where(and(eq(claims.itemId, item.id), eq(claims.userId, run.shopperId)));
  }
}

export const setInCart = (tx: Executor, itemId: string, userId: string, inCart: boolean) =>
  tx
    .update(claims)
    .set({ inCartAt: inCart ? new Date() : null })
    .where(and(eq(claims.itemId, itemId), eq(claims.userId, userId)));

/**
 * Ends the run. What it bought (`done`) stays claimed by the shopper, out of the cart. Of the rest,
 * the shopper keeps what was theirs before the run, and everything else goes back to the list.
 */
export async function endRun(
  tx: Executor,
  runId: string,
  end: { status: 'done'; expenseId: string } | { status: 'cancelled' },
) {
  const unbought =
    end.status === 'done'
      ? and(eq(claims.runId, runId), isNull(claims.inCartAt))
      : eq(claims.runId, runId);
  await tx.delete(claims).where(and(unbought, isNull(claims.heldQuantity)));
  await tx
    .update(claims)
    .set({ quantity: sql`${claims.heldQuantity}`, runId: null, heldQuantity: null, inCartAt: null })
    .where(unbought);
  if (end.status === 'done') {
    await tx
      .update(claims)
      .set({ inCartAt: null, heldQuantity: null })
      .where(eq(claims.runId, runId));
  }
  await tx
    .update(shoppingRuns)
    .set({ ...end, active: null, finishedAt: new Date() })
    .where(eq(shoppingRuns.id, runId));
}

/** Cancels the member's active runs in the trip (they're being removed from it). */
export async function cancelMemberRuns(tx: Executor, tripId: string, userId: string) {
  const run = await findActiveRun(tx, tripId, userId);
  if (run) await endRun(tx, run.id, { status: 'cancelled' });
}
