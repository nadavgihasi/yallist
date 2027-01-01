import type { Claim } from '@yallist/domain';
import { and, eq, inArray, sql } from 'drizzle-orm';

import { claims, items } from '../db/schema';
import type { Executor, Tx } from '../db/tx';

const toClaim = (c: typeof claims.$inferSelect) => ({
  ...c,
  runId: c.runId ?? undefined,
  heldQuantity: c.heldQuantity ?? undefined,
  assignedBy: c.assignedBy ?? undefined,
});

/** The item's claims, locked. */
export async function lockClaims(tx: Tx, itemId: string): Promise<Claim[]> {
  const rows = await tx.select().from(claims).where(eq(claims.itemId, itemId)).for('update');
  return rows.map(toClaim);
}

/**
 * The claims on these items, not locked: taking or giving an item locks it first, so holding the
 * items (`lockItems`) keeps more from being claimed. Leaving the trip, merging a guest and a
 * shopping run's own changes don't lock it; they never add to what's claimed of it.
 */
export async function listClaims(tx: Tx, itemIds: string[]): Promise<Claim[]> {
  const rows = await tx.select().from(claims).where(inArray(claims.itemId, itemIds));
  return rows.map(toClaim);
}

/**
 * Sets several claims at once, each to more than it was, so the extra isn't packed yet. A row with
 * no `assignedBy` (the writer's own) keeps the record there is. Not for claims in a shopping run.
 */
export async function raiseClaims(
  tx: Executor,
  rows: { itemId: string; userId: string; quantity: number; assignedBy?: string }[],
) {
  await tx
    .insert(claims)
    .values(rows)
    .onConflictDoUpdate({
      target: [claims.itemId, claims.userId],
      set: {
        quantity: sql`excluded.quantity`,
        packedAt: null,
        assignedBy: sql`coalesce(excluded.assigned_by, ${claims.assignedBy})`,
      },
    });
}

const mine = (itemId: string, userId: string) =>
  and(eq(claims.itemId, itemId), eq(claims.userId, userId));

/**
 * Sets the user's claim on the item; 0 drops it. `existing`: their claim, if they have one.
 * Claiming more takes it out of their bag: the extra isn't packed yet. `assignedBy`: the other
 * member who set it for them, recorded on the claim; the user's own change keeps the record.
 * Changed while in a run, it's also what they keep after it.
 */
export async function setClaim(
  tx: Executor,
  itemId: string,
  userId: string,
  quantity: number,
  existing: Pick<Claim, 'quantity' | 'heldQuantity'> | undefined,
  assignedBy?: string,
) {
  const assigned = assignedBy ? { assignedBy } : {};
  if (quantity === 0) await tx.delete(claims).where(mine(itemId, userId));
  else if (!existing) await tx.insert(claims).values({ itemId, userId, quantity, ...assigned });
  else {
    const unpack = quantity > existing.quantity ? { packedAt: null } : {};
    const held = existing.heldQuantity ? { heldQuantity: quantity } : {};
    await tx
      .update(claims)
      .set({ quantity, ...unpack, ...held, ...assigned })
      .where(mine(itemId, userId));
  }
}

/** Packs or unpacks the user's claim. False when they have no claim on the item. */
export async function setPacked(tx: Executor, itemId: string, userId: string, packed: boolean) {
  const updated = await tx
    .update(claims)
    .set({ packedAt: packed ? sql`now()` : null })
    .where(mine(itemId, userId))
    .returning({ itemId: claims.itemId });
  return updated.length > 0;
}

/** Drops the user's claims on every item of the trip. */
export async function deleteMemberClaims(tx: Executor, tripId: string, userId: string) {
  const tripItems = tx.select({ id: items.id }).from(items).where(eq(items.tripId, tripId));
  await tx.delete(claims).where(and(eq(claims.userId, userId), inArray(claims.itemId, tripItems)));
}
