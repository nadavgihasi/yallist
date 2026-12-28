import { CAR_PLACE_MAX, CAR_SEATS_MAX, COMPANIONS_MAX } from '@yallist/domain';
import { Hono } from 'hono';
import { z } from 'zod';

import { fail, validate } from '../access';
import { requireUser, type Auth } from '../auth';
import { logActivity } from '../dal/activity';
import {
  activeMembers,
  findMember,
  lockMembers,
  requireMember,
  saveCompanions,
  writeMember,
} from '../dal/members';
import {
  dropRide,
  findRide,
  listRides,
  lockCar,
  seatsTaken,
  setRide,
  toRides,
  updateCar,
} from '../dal/rides';
import type { Db } from '../db/client';
import { RIDE_KINDS } from '../db/schema';
import { transact, type Tx } from '../db/tx';

const car = z.object({
  kind: z.literal('car'),
  seats: z.int().min(1).max(CAR_SEATS_MAX),
  /** Null or empty: not said. */
  place: z
    .string()
    .trim()
    .max(CAR_PLACE_MAX)
    .nullable()
    .transform((p) => p || null),
  leavesAt: z
    .string()
    .regex(/^([01]\d|2[0-3]):[0-5]\d$/, 'Not a time (HH:MM)')
    .nullable(),
});
const ride = z.discriminatedUnion('kind', [
  car,
  z.object({ kind: z.literal('seat'), driverId: z.uuid().toLowerCase() }),
  z.object({ kind: z.literal('own') }),
]);

const tripParam = z.object({ tripId: z.uuid() });

async function offerCar(tx: Tx, tripId: string, me: string, input: z.output<typeof car>) {
  await requireMember(tx, tripId, me, { lock: true });
  const mine = await lockCar(tx, tripId, me);
  if (!mine) {
    await setRide(tx, tripId, me, input);
    await logActivity(tx, tripId, me, 'car_offered', { seats: input.seats });
    return;
  }
  const fields = (['seats', 'place', 'leavesAt'] as const).filter((f) => input[f] !== mine[f]);
  if (fields.length === 0) return;
  // Only when lowered: in a car overfilled during a deploy, the rest must still be editable.
  if (input.seats < mine.seats! && input.seats < (await seatsTaken(tx, tripId, me))) {
    throw fail(409, 'Seats already taken');
  }
  const { kind: _, ...changes } = input;
  await updateCar(tx, mine, changes);
  await logActivity(tx, tripId, me, 'car_updated', { fields });
}

async function takeSeat(tx: Tx, tripId: string, me: string, driverId: string) {
  const members = await lockMembers(tx, tripId, [me, driverId]);
  const active = (id: string) => members.some((m) => m.userId === id && m.status === 'active');
  if (!active(me)) throw fail(404, 'Trip not found');
  const mine = await findRide(tx, tripId, me);
  if (mine?.kind === 'car') throw fail(400, 'Delete your car first');
  if (!active(driverId)) throw fail(404, 'Car not found');
  if (mine?.driverId === driverId) return;
  await writeMember(tx, tripId, me);
  const theirs = await lockCar(tx, tripId, driverId);
  if (!theirs) throw fail(404, 'Car not found');
  const need = 1 + (members.find((m) => m.userId === me)!.companions ?? 0);
  if ((await seatsTaken(tx, tripId, driverId, me)) + need > theirs.seats!) {
    throw fail(409, 'The car is full');
  }
  await setRide(tx, tripId, me, { kind: 'seat', driverId });
  await logActivity(tx, tripId, me, 'seat_taken', {}, { toUser: driverId });
}

async function comeAlone(tx: Tx, tripId: string, me: string) {
  await requireMember(tx, tripId, me, { lock: true });
  const mine = await findRide(tx, tripId, me);
  if (mine?.kind === 'car') throw fail(400, 'Delete your car first');
  if (mine?.kind === 'own') return;
  await setRide(tx, tripId, me, { kind: 'own' });
  await logActivity(tx, tripId, me, 'ride_own');
}

/**
 * How many people come with `userId`, who take a seat each if they have one. `actor` is who says
 * so: themselves, until members can seat others.
 */
async function setCompanions(tx: Tx, tripId: string, actor: string, userId: string, count: number) {
  const member = await requireMember(tx, tripId, userId, { lock: true });
  const from = member.companions ?? 0;
  if (count === from) return;
  // Lowering only frees seats, so it needs no look at the car.
  const ride = count > from ? await findRide(tx, tripId, userId) : undefined;
  if (ride?.driverId) {
    const car = await lockCar(tx, tripId, ride.driverId);
    // A seat an old API left in a car nobody sees doesn't limit.
    const seen = car && (await findMember(tx, tripId, car.userId))?.status === 'active';
    if (seen && (await seatsTaken(tx, tripId, car.userId, userId)) + 1 + count > car.seats!) {
      throw fail(409, 'Not enough seats');
    }
  }
  await saveCompanions(tx, tripId, userId, count);
  const toUser = userId === actor ? undefined : userId;
  await logActivity(tx, tripId, actor, 'companions_changed', { from, to: count }, { toUser });
}

const ridesOf = async (tx: Tx, tripId: string) =>
  toRides(await listRides(tx, [tripId]), await activeMembers(tx, tripId));

/**
 * How the caller gets to the trip: one ride each, so there is one to set and to drop, and doing
 * either again changes nothing. Lock order: members → car → riders.
 */
export const rideRoutes = (auth: Auth, db: Db) =>
  new Hono()
    .use(requireUser(auth))

    // Offers or edits my car, takes a seat (leaving another), or says I come on my own.
    .put('/:tripId/rides/mine', validate('param', tripParam), validate('json', ride), async (c) => {
      const { tripId } = c.req.valid('param');
      const input = c.req.valid('json');
      const me = c.var.user.id;
      const rides = await transact(db, async (tx) => {
        if (input.kind === 'car') await offerCar(tx, tripId, me, input);
        else if (input.kind === 'seat') await takeSeat(tx, tripId, me, input.driverId);
        else await comeAlone(tx, tripId, me);
        return ridesOf(tx, tripId);
      });
      return c.json(rides);
    })

    .put(
      '/:tripId/rides/companions',
      validate('param', tripParam),
      validate('json', z.object({ count: z.int().min(0).max(COMPANIONS_MAX) })),
      async (c) => {
        const { tripId } = c.req.valid('param');
        const { count } = c.req.valid('json');
        const me = c.var.user.id;
        const rides = await transact(db, async (tx) => {
          await setCompanions(tx, tripId, me, me, count);
          return ridesOf(tx, tripId);
        });
        return c.json(rides);
      },
    )

    // Back to not having said. `kind` is what the caller sees themselves as: if they changed it
    // on another device meanwhile, nothing is dropped, least of all a car with riders.
    .delete(
      '/:tripId/rides/mine',
      validate('param', tripParam),
      validate('query', z.object({ kind: z.enum(RIDE_KINDS) })),
      async (c) => {
        const { tripId } = c.req.valid('param');
        const { kind } = c.req.valid('query');
        const me = c.var.user.id;
        const rides = await transact(db, async (tx) => {
          await requireMember(tx, tripId, me, { lock: true });
          const mine = await findRide(tx, tripId, me);
          if (mine?.kind === kind) {
            await dropRide(tx, tripId, me, me);
            const type = { car: 'car_deleted', seat: 'seat_left', own: 'ride_own_undone' }[kind];
            await logActivity(tx, tripId, me, type, {}, { toUser: mine.driverId ?? undefined });
          }
          return ridesOf(tx, tripId);
        });
        return c.json(rides);
      },
    );
