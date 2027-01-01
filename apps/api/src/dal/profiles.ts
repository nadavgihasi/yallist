import { and, count, eq, inArray, isNull, ne, or, sql } from 'drizzle-orm';

import type { Db } from '../db/client';
import {
  accounts,
  activity,
  bagItems,
  expensePartShares,
  expenseParts,
  expenses,
  expenseShares,
  feedback,
  payments,
  profiles,
  sessions,
  tripMembers,
  tripRides,
  users,
} from '../db/schema';
import { transact, type Executor } from '../db/tx';
import { legacyRemovedReason } from './activity';
import { dropRide, findRide, lockCar, seatsTaken } from './rides';

export async function findProfile(tx: Executor, userId: string) {
  const [profile] = await tx.select().from(profiles).where(eq(profiles.id, userId));
  return profile;
}

/** Locks the user's profile row until the transaction ends, serializing that user's writes. */
export async function lockProfile(tx: Executor, userId: string) {
  await tx.select({ id: profiles.id }).from(profiles).where(eq(profiles.id, userId)).for('update');
}

/** Changes the given profile fields; returns the updated profile. */
export async function updateProfile(
  tx: Executor,
  userId: string,
  changes: Partial<Omit<typeof profiles.$inferInsert, 'id' | 'createdAt' | 'updatedAt'>>,
) {
  const [profile] = await tx
    .update(profiles)
    .set({ ...changes, updatedAt: new Date() })
    .where(eq(profiles.id, userId))
    .returning();
  return profile;
}

export const insertProfile = (tx: Executor, values: typeof profiles.$inferInsert) =>
  tx.insert(profiles).values(values);

/** The user's name as they set it in their profile. */
export const displayNameOf = async (tx: Executor, user: { id: string; name: string }) =>
  (await findProfile(tx, user.id))?.displayName ?? user.name;

/** Tables keyed by (something, user_id): where both users have a row, the account's wins. */
export const USER_KEYED = [
  ['trip_members', 'trip_id'],
  ['claims', 'item_id'],
  ['expense_shares', 'expense_id'],
  ['expense_part_shares', 'part_id'],
  ['trip_rides', 'trip_id'],
  ['meal_cooks', 'meal_id'],
] as const;

/** Every column that references a profile (dal/profiles.test.ts checks it against the schema). */
export const USER_COLUMNS = [
  ['trips', 'created_by'],
  ['trip_members', 'user_id'],
  ['items', 'created_by'],
  ['claims', 'user_id'],
  ['claims', 'assigned_by'],
  ['expenses', 'paid_by'],
  ['expenses', 'created_by'],
  ['expense_shares', 'user_id'],
  ['expense_part_shares', 'user_id'],
  ['payments', 'from_user'],
  ['payments', 'to_user'],
  ['payments', 'created_by'],
  ['activity', 'actor'],
  ['activity', 'from_user'],
  ['activity', 'to_user'],
  ['feedback', 'user_id'],
  ['shopping_runs', 'shopper_id'],
  ['bag_items', 'user_id'],
  // The car before its riders: someone taking a seat meanwhile holds the car's row, so this waits.
  ['trip_rides', 'user_id'],
  ['trip_rides', 'driver_id'],
  ['trip_meals', 'created_by'],
  ['meal_cooks', 'user_id'],
] as const;

/** The user's trips, as their home screen lists them: none, and the account can be deleted. */
export async function countActiveTrips(tx: Executor, userId: string) {
  const [row] = await tx
    .select({ n: count() })
    .from(tripMembers)
    .where(and(eq(tripMembers.userId, userId), eq(tripMembers.status, 'active')));
  return row?.n ?? 0;
}

/** Stands in for a deleted user's name wherever their rows stay (see deleteUser). */
export const DELETED_NAME = 'חשבון שנמחק';

/**
 * The trips, of these, that the user was in before asking to join: they did more there than ask,
 * or the money names them. Someone an organizer approved and then removed may have done nothing
 * themselves, and still owe a share.
 */
async function tripsWithHistory(tx: Executor, userId: string, tripIds: string[]) {
  const rows = [
    ...(await tx
      .select({ tripId: activity.tripId })
      .from(activity)
      .where(
        and(
          inArray(activity.tripId, tripIds),
          or(
            and(eq(activity.actor, userId), ne(activity.type, 'member_requested')),
            eq(activity.fromUser, userId),
            eq(activity.toUser, userId),
          ),
        ),
      )),
    ...(await tx
      .select({ tripId: expenses.tripId })
      .from(expenses)
      .where(and(inArray(expenses.tripId, tripIds), eq(expenses.paidBy, userId)))),
    ...(await tx
      .select({ tripId: expenses.tripId })
      .from(expenseShares)
      .innerJoin(expenses, eq(expenses.id, expenseShares.expenseId))
      .where(and(inArray(expenses.tripId, tripIds), eq(expenseShares.userId, userId)))),
    ...(await tx
      .select({ tripId: expenses.tripId })
      .from(expensePartShares)
      .innerJoin(expenseParts, eq(expenseParts.id, expensePartShares.partId))
      .innerJoin(expenses, eq(expenses.id, expenseParts.expenseId))
      .where(and(inArray(expenses.tripId, tripIds), eq(expensePartShares.userId, userId)))),
    ...(await tx
      .select({ tripId: payments.tripId })
      .from(payments)
      .where(
        and(
          inArray(payments.tripId, tripIds),
          or(eq(payments.fromUser, userId), eq(payments.toUser, userId)),
        ),
      )),
  ];
  return [...new Set(rows.map((r) => r.tripId))];
}

/**
 * Deletes the user: profile, Better Auth user (its sessions and accounts cascade), feedback, bag
 * and requests to join trips. The caller checks they're in no trip. Rows in trips they were in
 * before (their membership, what they brought, paid, were paid) are the other members' history, so
 * they stay; then the user and profile stay too, as rows with no personal data, and their name in
 * those trips becomes DELETED_NAME. Returns their photo's key, for the caller to delete once
 * committed.
 */
export async function deleteUser(tx: Executor, userId: string) {
  const id = sql.identifier;
  const photo = (await findProfile(tx, userId))?.avatarKey ?? undefined;
  await tx.delete(feedback).where(eq(feedback.userId, userId));
  await tx.delete(bagItems).where(eq(bagItems.userId, userId));
  // A request to join goes, with its log entry. Someone who was in the trip before goes back to
  // having left: expenses still name them, and a payment with them needs the membership.
  const isPending = and(eq(tripMembers.userId, userId), eq(tripMembers.status, 'pending'));
  const pending = await tx.select().from(tripMembers).where(isPending).for('update');
  if (pending.length > 0) {
    const tripIds = pending.map((p) => p.tripId);
    const before = await tripsWithHistory(tx, userId, tripIds);
    // With the name, so the update below skips these rows: Postgres rechecks the foreign key of a
    // row written twice, which deadlocks with an organizer who approves or declines right now.
    await tx
      .update(tripMembers)
      .set({ status: 'removed', removedReason: 'left', displayName: DELETED_NAME })
      .where(and(isPending, inArray(tripMembers.tripId, before)));
    await tx.delete(tripMembers).where(isPending);
    await tx
      .delete(activity)
      .where(
        and(
          eq(activity.actor, userId),
          eq(activity.type, 'member_requested'),
          inArray(activity.tripId, tripIds),
        ),
      );
  }

  let referenced = false;
  for (const [table, column] of USER_COLUMNS) {
    const rows = await tx.execute(
      sql`select 1 from ${id(table)} where ${id(column)} = ${userId} limit 1`,
    );
    if (rows.length > 0) referenced = true;
  }
  if (!referenced) {
    await tx.delete(profiles).where(eq(profiles.id, userId));
    await tx.delete(users).where(eq(users.id, userId));
    return photo;
  }

  await tx
    .update(tripMembers)
    .set({ displayName: DELETED_NAME })
    .where(and(eq(tripMembers.userId, userId), ne(tripMembers.displayName, DELETED_NAME)));
  await updateProfile(tx, userId, {
    displayName: DELETED_NAME,
    avatarKey: null,
    paymentPhone: null,
  });
  await tx
    .update(users)
    .set({
      name: DELETED_NAME,
      // Unique, and no one's: signing in with the same Google account makes a new user.
      email: `deleted-${userId}@deleted.invalid`,
      emailVerified: false,
      image: null,
      updatedAt: new Date(),
    })
    .where(eq(users.id, userId));
  await tx.delete(sessions).where(eq(sessions.userId, userId));
  await tx.delete(accounts).where(eq(accounts.userId, userId));
  return photo;
}

/**
 * Moves everything of user `from` to user `to` and deletes `from`'s profile. `to` keeps its own
 * photo, else takes `from`'s. Returns the key of `from`'s photo if `to` kept its own, for the
 * caller to delete once this has committed.
 */
export async function mergeUser(db: Db, from: string, to: string) {
  const id = sql.identifier;
  return transact(db, async (tx) => {
    // Trips both are in, where the two rides and numbers become one: read before rows move.
    const memberships = await tx
      .select({ tripId: tripMembers.tripId, userId: tripMembers.userId })
      .from(tripMembers)
      .where(inArray(tripMembers.userId, [from, to]))
      .orderBy(tripMembers.tripId);
    const theirs = new Set(memberships.filter((m) => m.userId === from).map((m) => m.tripId));
    const shared = memberships
      .filter((m) => m.userId === to && theirs.has(m.tripId))
      .map((m) => m.tripId);
    // Removed before removed_reason existed: settle why from the log now, while it still names
    // each of them as they were (the move below breaks that; see legacyRemovedReason). Only the
    // reason is written, and only while the row is still removed with none: the select doesn't
    // lock, so a member who joined again meanwhile is left as they are.
    const legacy = await tx
      .select({ tripId: tripMembers.tripId, userId: tripMembers.userId })
      .from(tripMembers)
      .where(
        and(
          inArray(tripMembers.userId, [from, to]),
          eq(tripMembers.status, 'removed'),
          isNull(tripMembers.removedReason),
        ),
      );
    for (const { tripId, userId } of legacy) {
      await tx
        .update(tripMembers)
        .set({ removedReason: await legacyRemovedReason(tx, tripId, userId) })
        .where(
          and(
            eq(tripMembers.tripId, tripId),
            eq(tripMembers.userId, userId),
            eq(tripMembers.status, 'removed'),
            isNull(tripMembers.removedReason),
          ),
        );
    }
    // Where both are in a trip, the account keeps the stronger membership, so a trip never
    // loses its organizer: an active organizer beats member, and active beats pending beats
    // removed. A removed organizer's role doesn't carry over. The reason goes with the status:
    // none unless removed; where both are removed, the stricter one, so the merge can't let
    // back in someone an organizer removed or declined. They joined when the first of the two
    // became active, or someone left out of an expense on purpose would look like a newcomer.
    await tx.execute(sql`
      update trip_members b set
        role = case
          when (a.role = 'organizer' and a.status = 'active')
            or (b.role = 'organizer' and b.status = 'active') then 'organizer'
          else 'member' end,
        status = case
          when a.status = 'active' or (a.status = 'pending' and b.status = 'removed') then a.status
          else b.status end,
        removed_reason = case
          when a.status <> 'removed' or b.status <> 'removed' then null
          when b.removed_reason <> 'left' then b.removed_reason
          else a.removed_reason end,
        joined_at = case
          when a.status = 'active' and (b.status <> 'active' or a.joined_at < b.joined_at)
            then a.joined_at
          else b.joined_at end,
        -- One person with the same people: the larger number, as too many seats is easier to fix
        -- than a child left out. What a removed or pending row still holds doesn't count.
        companions = greatest(
          case when a.status = 'active' then a.companions end,
          case when b.status = 'active' then b.companions end)
      from trip_members a
      where a.trip_id = b.trip_id and a.user_id = ${from} and b.user_id = ${to}`);
    // Where both took part of a qty item, the account takes both parts, so nothing goes missing.
    // The sum may be over what's needed, which a quantity that follows who's coming allows anyway:
    // nobody is asked to bring less.
    await tx.execute(sql`
      update claims b set quantity = b.quantity + a.quantity
      from claims a, items i
      where a.item_id = b.item_id and i.id = b.item_id and i.kind = 'qty'
        and a.user_id = ${from} and b.user_id = ${to}`);
    // One active shopping run per shopper and trip: where both have one, `from`'s claims join
    // the account's run and `from`'s run ends.
    await tx.execute(sql`
      update claims c set run_id = b.id
      from shopping_runs a, shopping_runs b
      where c.run_id = a.id and a.shopper_id = ${from} and a.active
        and b.trip_id = a.trip_id and b.shopper_id = ${to} and b.active`);
    await tx.execute(sql`
      update shopping_runs a set status = 'cancelled', active = null, finished_at = now()
      where a.shopper_id = ${from} and a.active and exists (
        select 1 from shopping_runs b
        where b.trip_id = a.trip_id and b.shopper_id = ${to} and b.active)`);
    // The account's bag keeps its own row for a name both bags hold.
    await tx.execute(sql`
      delete from bag_items a where a.user_id = ${from} and exists (
        select 1 from bag_items b
        where b.user_id = ${to} and b.name = a.name and b.deleted_at is null)`);
    // The cars either sits in, locked before any ride goes: the merged number may not fit, and
    // nobody may get in between the count below and the commit.
    for (const tripId of shared) {
      const seated = await tx
        .select({ driverId: tripRides.driverId })
        .from(tripRides)
        .where(and(eq(tripRides.tripId, tripId), inArray(tripRides.userId, [from, to])));
      const drivers = seated.flatMap((r) => r.driverId ?? []).sort();
      for (const driverId of drivers) await lockCar(tx, tripId, driverId);
    }
    // A car beats a seat or coming alone, as others may sit in it; otherwise the account's ride
    // stays. This also keeps the account from sitting in what is now its own car.
    await tx.execute(sql`
      delete from trip_rides b using trip_rides a
      where a.trip_id = b.trip_id and a.user_id = ${from} and b.user_id = ${to}
        and a.kind = 'car' and b.kind <> 'car'`);
    for (const [table, key] of USER_KEYED) {
      await tx.execute(sql`
        delete from ${id(table)} a where a.user_id = ${from} and exists (
          select 1 from ${id(table)} b where b.${id(key)} = a.${id(key)} and b.user_id = ${to})`);
    }
    // Both drove: the guest's car is gone, and its riders have no ride, as when a driver deletes it.
    await tx.execute(sql`
      delete from trip_rides r where r.driver_id = ${from} and not exists (
        select 1 from trip_rides c where c.trip_id = r.trip_id and c.user_id = ${from})`);
    for (const [table, column] of USER_COLUMNS) {
      await tx.execute(
        sql`update ${id(table)} set ${id(column)} = ${to} where ${id(column)} = ${from}`,
      );
    }
    // A car is never overfilled: the account's seat goes, and nobody else in the car is touched.
    for (const tripId of shared) {
      const seat = await findRide(tx, tripId, to);
      if (!seat?.driverId) continue;
      const car = await findRide(tx, tripId, seat.driverId);
      if (car?.seats && (await seatsTaken(tx, tripId, seat.driverId)) > car.seats) {
        await dropRide(tx, tripId, to, to);
      }
    }
    const [guest, account] = await Promise.all([findProfile(tx, from), findProfile(tx, to)]);
    const photo = guest?.avatarKey;
    if (photo && !account?.avatarKey) await updateProfile(tx, to, { avatarKey: photo });
    await tx.delete(profiles).where(eq(profiles.id, from));
    return account?.avatarKey ? (photo ?? undefined) : undefined;
  });
}
