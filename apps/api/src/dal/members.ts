import { peopleComing } from '@yallist/domain';
import { and, count, eq, inArray, sql } from 'drizzle-orm';

import { fail } from '../access';
import { tripMembers, type RemovedReason } from '../db/schema';
import type { Executor, Tx } from '../db/tx';

type Member = typeof tripMembers.$inferSelect;

/** The user's membership of the trip in any status. Writes pass `lock`. */
export async function findMember(
  tx: Executor,
  tripId: string,
  userId: string,
  { lock = false } = {},
) {
  const query = tx
    .select()
    .from(tripMembers)
    .where(and(eq(tripMembers.tripId, tripId), eq(tripMembers.userId, userId)));
  const [member] = await (lock ? query.for('update') : query);
  return member;
}

/**
 * The caller's active membership of the trip, or 404 (a non-member can't tell whether the trip
 * exists). With `organizer`, a plain member gets 403. Writes pass `lock`, so a concurrent change
 * to the caller's membership (say, being removed) conflicts with the write instead of racing it.
 */
export async function requireMember(
  tx: Tx,
  tripId: string,
  userId: string,
  { organizer = false, lock = false } = {},
) {
  const member = await findMember(tx, tripId, userId, { lock });
  if (member?.status !== 'active') throw fail(404, 'Trip not found');
  if (organizer && member.role !== 'organizer') throw fail(403, 'Organizers only');
  return member;
}

/**
 * The users' memberships of the trip in any status, locked in one query in user id order, so two
 * writes locking the same two members (say, each assigning an item to the other) can't deadlock.
 */
export const lockMembers = (tx: Tx, tripId: string, userIds: string[]) =>
  tx
    .select()
    .from(tripMembers)
    .where(and(eq(tripMembers.tripId, tripId), inArray(tripMembers.userId, userIds)))
    .orderBy(tripMembers.userId)
    .for('update');

/**
 * Writes the member's row, changing nothing. Taking a seat has to conflict with their raising
 * `companions` at the same time, and Postgres doesn't fail a transaction over a row that was only
 * locked (DSQL does, so production has both).
 */
export const writeMember = (tx: Tx, tripId: string, userId: string) =>
  tx
    .update(tripMembers)
    .set({ companions: sql`${tripMembers.companions}` })
    .where(and(eq(tripMembers.tripId, tripId), eq(tripMembers.userId, userId)));

/** How many people come with the member; none is stored as null. */
export const saveCompanions = (tx: Tx, tripId: string, userId: string, count: number) =>
  tx
    .update(tripMembers)
    .set({ companions: count || null })
    .where(and(eq(tripMembers.tripId, tripId), eq(tripMembers.userId, userId)));

/** Another member of the trip, in any status, locked. */
export async function lockMember(tx: Tx, tripId: string, userId: string) {
  const member = await findMember(tx, tripId, userId, { lock: true });
  if (!member) throw fail(404, 'Member not found');
  return member;
}

export const insertMember = (tx: Executor, values: typeof tripMembers.$inferInsert) =>
  tx.insert(tripMembers).values(values);

/**
 * Changes the member's role or status. Making them `removed` takes how they got out
 * (`removedReason`); any other status clears it, whatever `values` holds. Becoming active, on
 * approval or on coming back, is when they joined: the app compares it with older expenses. Any
 * change of status also clears who comes with them, which they said for the trip as it was.
 */
export const setMember = (
  tx: Executor,
  member: Member,
  values:
    | { role: Member['role']; status?: never }
    | { role?: Member['role']; status: 'active' | 'pending' }
    | { role?: Member['role']; status: 'removed'; removedReason: RemovedReason },
) =>
  tx
    .update(tripMembers)
    .set(
      values.status === undefined
        ? values
        : {
            ...values,
            removedReason: values.status === 'removed' ? values.removedReason : null,
            companions: null,
            ...(values.status === 'active' && member.status !== 'active'
              ? { joinedAt: sql`now()` }
              : {}),
          },
    )
    .where(and(eq(tripMembers.tripId, member.tripId), eq(tripMembers.userId, member.userId)));

export async function countActiveOrganizers(tx: Executor, tripId: string) {
  const [{ organizers } = { organizers: 0 }] = await tx
    .select({ organizers: count() })
    .from(tripMembers)
    .where(
      and(
        eq(tripMembers.tripId, tripId),
        eq(tripMembers.role, 'organizer'),
        eq(tripMembers.status, 'active'),
      ),
    );
  return organizers;
}

/** The trips the user is an active member of. */
export async function activeTripIds(tx: Executor, userId: string) {
  const rows = await tx
    .select({ tripId: tripMembers.tripId })
    .from(tripMembers)
    .where(and(eq(tripMembers.userId, userId), eq(tripMembers.status, 'active')));
  return rows.map((r) => r.tripId);
}

/** The user ids of everyone with a membership of the trip, in any status. */
export async function memberUserIds(tx: Executor, tripId: string) {
  const rows = await tx
    .select({ userId: tripMembers.userId })
    .from(tripMembers)
    .where(eq(tripMembers.tripId, tripId));
  return new Set(rows.map((r) => r.userId));
}

/** The trip's active members' user ids. */
export async function activeUserIds(tx: Executor, tripId: string) {
  const rows = await tx
    .select({ userId: tripMembers.userId })
    .from(tripMembers)
    .where(and(eq(tripMembers.tripId, tripId), eq(tripMembers.status, 'active')));
  return new Set(rows.map((r) => r.userId));
}

/** The trip's active members and how many come with each, as `toRides` takes them. */
export const activeMembers = (tx: Executor, tripId: string) =>
  tx
    .select({ userId: tripMembers.userId, companions: tripMembers.companions })
    .from(tripMembers)
    .where(and(eq(tripMembers.tripId, tripId), eq(tripMembers.status, 'active')));

/**
 * Everyone coming: the active members and who comes with them. Not locked: a join or leave
 * committing at the same moment may be missed, and the next read counts it.
 */
export async function countPeople(tx: Executor, tripId: string) {
  const members = await activeMembers(tx, tripId);
  return peopleComing(
    members.map((m) => m.userId),
    Object.fromEntries(members.map((m) => [m.userId, m.companions ?? 0])),
  );
}
