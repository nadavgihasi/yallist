import type { Rides } from '@yallist/domain';
import { and, asc, eq, inArray, ne, sql } from 'drizzle-orm';

import { tripMembers, tripRides } from '../db/schema';
import type { Executor, Tx } from '../db/tx';
import { logActivity } from './activity';

type Ride = typeof tripRides.$inferSelect;
type NewRide =
  | { kind: 'car'; seats: number; place: string | null; leavesAt: string | null }
  | { kind: 'seat'; driverId: string }
  | { kind: 'own' };

const isRideOf = (tripId: string, userId: string) =>
  and(eq(tripRides.tripId, tripId), eq(tripRides.userId, userId));

export const listRides = (tx: Executor, tripIds: string[]) =>
  tx
    .select()
    .from(tripRides)
    .where(inArray(tripRides.tripId, tripIds))
    .orderBy(asc(tripRides.since), asc(tripRides.userId));

/**
 * One trip's rows as the app gets them. Only active members, and seats in cars that are there: an
 * API from before rides, still serving during a deploy, removes a member without their rides.
 */
export function toRides(
  rows: Ride[],
  members: { userId: string; companions: number | null }[],
): Rides {
  const activeIds = members.map((m) => m.userId);
  const active = rows.filter((r) => activeIds.includes(r.userId));
  return {
    cars: active
      .filter((r) => r.kind === 'car')
      .map((car) => ({
        driverId: car.userId,
        seats: car.seats!,
        place: car.place ?? undefined,
        leavesAt: car.leavesAt ?? undefined,
        riders: active.filter((r) => r.driverId === car.userId).map((r) => r.userId),
      })),
    own: active.filter((r) => r.kind === 'own').map((r) => r.userId),
    companions: Object.fromEntries(
      members.flatMap((m) => (m.companions ? [[m.userId, m.companions]] : [])),
    ),
  };
}

/** The member's ride, if any. Not locked: the caller holds their membership's lock. */
export async function findRide(tx: Executor, tripId: string, userId: string) {
  const [ride] = await tx.select().from(tripRides).where(isRideOf(tripId, userId));
  return ride;
}

/**
 * The driver's car, locked by writing to it. Two riders taking the last seat add different rows,
 * which DSQL would let both commit; both writing the car's row makes one of them wait (Postgres)
 * or run again (DSQL), and then count the other. Every change to a car, or to who may sit in it,
 * starts here or deletes the row.
 */
export async function lockCar(tx: Tx, tripId: string, driverId: string) {
  const [car] = await tx
    .update(tripRides)
    .set({ updatedAt: sql`now()` })
    .where(and(isRideOf(tripId, driverId), eq(tripRides.kind, 'car')))
    .returning();
  return car;
}

/**
 * The seats that active members other than `except` take in the car, each with who comes with
 * them; the caller has it locked.
 */
export async function seatsTaken(tx: Tx, tripId: string, driverId: string, except?: string) {
  const [row] = await tx
    .select({
      // Postgres answers a sum as text.
      n: sql`coalesce(sum(1 + coalesce(${tripMembers.companions}, 0)), 0)`.mapWith(Number),
    })
    .from(tripRides)
    .innerJoin(
      tripMembers,
      and(eq(tripMembers.tripId, tripRides.tripId), eq(tripMembers.userId, tripRides.userId)),
    )
    .where(
      and(
        eq(tripRides.tripId, tripId),
        eq(tripRides.driverId, driverId),
        eq(tripMembers.status, 'active'),
        except ? ne(tripRides.userId, except) : undefined,
      ),
    );
  return row!.n;
}

/** Makes this the member's ride, in place of whatever they had. */
export async function setRide(tx: Tx, tripId: string, userId: string, ride: NewRide) {
  // Not an update: the driver deleting their car may delete our row between a read and this.
  await tx.delete(tripRides).where(isRideOf(tripId, userId));
  await tx.insert(tripRides).values({ tripId, userId, ...ride });
}

export const updateCar = (
  tx: Tx,
  car: Ride,
  changes: Partial<Pick<Ride, 'seats' | 'place' | 'leavesAt'>>,
) => tx.update(tripRides).set(changes).where(isRideOf(car.tripId, car.userId));

/**
 * Drops the member's ride. A car's riders are back to having none, each with a log entry saying
 * so, as their own row is all that said it. The car's row goes first (see lockCar).
 */
export async function dropRide(tx: Tx, tripId: string, userId: string, actor: string) {
  await tx.delete(tripRides).where(isRideOf(tripId, userId));
  const riders = await tx
    .delete(tripRides)
    .where(and(eq(tripRides.tripId, tripId), eq(tripRides.driverId, userId)))
    .returning({ userId: tripRides.userId });
  for (const rider of riders) {
    await logActivity(tx, tripId, actor, 'seat_lost', {}, { toUser: rider.userId });
  }
}
