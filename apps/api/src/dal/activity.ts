import { and, asc, desc, eq, inArray, or, sql } from 'drizzle-orm';

import { activity, type RemovedReason } from '../db/schema';
import type { Executor } from '../db/tx';

/** Records a change in the trip's activity feed, in the transaction that makes it. */
export async function logActivity(
  tx: Executor,
  tripId: string,
  actor: string,
  type: string,
  payload: Record<string, unknown> = {},
  /**
   * A payment's two sides, or in `toUser` who a ride's or a cook's entry is about, or who a split
   * gave an item to: user ids go in columns, never in the payload.
   */
  people: { fromUser?: string; toUser?: string } = {},
) {
  await tx.insert(activity).values({ tripId, actor, type, payload, ...people });
}

/** `logActivity` for several entries of one kind, in one insert. */
export async function logActivities(
  tx: Executor,
  tripId: string,
  actor: string,
  type: string,
  entries: { payload: Record<string, unknown>; toUser?: string }[],
) {
  await tx.insert(activity).values(entries.map((e) => ({ tripId, actor, type, ...e })));
}

/** The entries that move a balance: what money history lists. */
const MONEY_TYPES = [
  'expense_added',
  'shopping_finished',
  'expense_edited',
  'expense_deleted',
  'payment_marked',
  'payment_deleted',
];

const entry = {
  id: activity.id,
  actor: activity.actor,
  type: activity.type,
  payload: activity.payload,
  fromUser: activity.fromUser,
  toUser: activity.toUser,
  createdAt: activity.createdAt,
};

/**
 * Up to `limit` of the trip's money entries, newest first, from after the entry at `after`.
 * `createdAtText` is for the next cursor: a Date holds milliseconds, the column microseconds.
 */
export function activityPage(
  tx: Executor,
  tripId: string,
  limit: number,
  after?: { createdAtText: string; id: string },
) {
  // `::text` first: postgres.js on its own sends a timestamp parameter through a Date, dropping
  // the microseconds. Drizzle turns that off today; the cursor doesn't count on it.
  const at = sql`${after?.createdAtText}::text::timestamptz`;
  return tx
    .select({ ...entry, createdAtText: sql<string>`${activity.createdAt}::text` })
    .from(activity)
    .where(
      and(
        eq(activity.tripId, tripId),
        inArray(activity.type, MONEY_TYPES),
        after &&
          and(
            sql`${activity.createdAt} <= ${at}`,
            sql`(${activity.createdAt} < ${at} or ${activity.id} < ${after.id})`,
          ),
      ),
    )
    .orderBy(desc(activity.createdAt), desc(activity.id))
    .limit(limit);
}

/** The trip's money entries about these expenses and payments, oldest first. */
export function activityAbout(
  tx: Executor,
  tripId: string,
  expenseIds: string[],
  paymentIds: string[],
) {
  return tx
    .select(entry)
    .from(activity)
    .where(
      and(
        eq(activity.tripId, tripId),
        inArray(activity.type, MONEY_TYPES),
        or(
          inArray(sql`${activity.payload}->>'expenseId'`, expenseIds),
          inArray(sql`${activity.payload}->>'paymentId'`, paymentIds),
        ),
      ),
    )
    .orderBy(asc(activity.createdAt), asc(activity.id));
}

/**
 * Who added the category, by its log entry (the table doesn't say); undefined: the trip never had
 * it, or it's older than the log.
 */
export async function categoryAddedBy(tx: Executor, tripId: string, categoryId: string) {
  const [row] = await tx
    .select({ actor: activity.actor })
    .from(activity)
    .where(
      and(
        eq(activity.tripId, tripId),
        eq(activity.type, 'category_added'),
        sql`${activity.payload}->>'categoryId' = ${categoryId}`,
      ),
    )
    .limit(1);
  return row;
}

/** Whether the trip had this meal, and someone deleted it. */
export async function mealWasDeleted(tx: Executor, tripId: string, mealId: string) {
  const [row] = await tx
    .select({ id: activity.id })
    .from(activity)
    .where(
      and(
        eq(activity.tripId, tripId),
        eq(activity.type, 'meal_deleted'),
        sql`${activity.payload}->>'mealId' = ${mealId}`,
      ),
    )
    .limit(1);
  return row !== undefined;
}

const REASON_OF = {
  member_left: 'left',
  member_removed: 'removed',
  member_declined: 'declined',
} as const satisfies Record<string, RemovedReason>;

/**
 * Legacy fallback, only for a `removed` membership whose `removed_reason` is null (removed before
 * that column existed): how the user last got out of the trip, read from the activity log. Absent
 * a matching entry, `removed`, so an unknown reason never lets anyone back in.
 *
 * Not reliable once the user has linked an account: mergeUser moves `activity.actor` (who left)
 * but not the user id inside payloads (who was removed or declined). mergeUser therefore calls
 * this before it moves anything and stores the answer, so the merged membership has its reason.
 */
export async function legacyRemovedReason(
  tx: Executor,
  tripId: string,
  userId: string,
): Promise<RemovedReason> {
  const [last] = await tx
    .select({ type: activity.type })
    .from(activity)
    .where(
      and(
        eq(activity.tripId, tripId),
        or(
          and(eq(activity.type, 'member_left'), eq(activity.actor, userId)),
          and(
            inArray(activity.type, ['member_removed', 'member_declined']),
            sql`${activity.payload}->>'userId' = ${userId}`,
          ),
        ),
      ),
    )
    .orderBy(desc(activity.createdAt))
    .limit(1);
  return REASON_OF[last?.type as keyof typeof REASON_OF] ?? 'removed';
}
