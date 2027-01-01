import { randomBytes } from 'node:crypto';

import {
  activeMemberIds,
  ALBUM_URL_MAX,
  claimsFor,
  COVER_IDS,
  coverFor,
  isDone,
  isLatLng,
  isMeetupPlace,
  MEETUP_MAX,
  parseAlbumUrl,
  peopleComing,
  STAY_NOTE_MAX,
  TRIP_NAME_MAX,
  tripGlance,
} from '@yallist/domain';
import { Hono } from 'hono';
import { z } from 'zod';

import { clientId, clockTime, fail, validate } from '../access';
import { requireUser, type Auth } from '../auth';
import { logActivity } from '../dal/activity';
import { deleteMemberClaims } from '../dal/claims';
import { copyLists, seedItems } from '../dal/items';
import { dropCooking, shiftMeals } from '../dal/meals';
import {
  activeTripIds,
  countActiveOrganizers,
  findMember,
  insertMember,
  lockMember,
  requireMember,
  setMember,
} from '../dal/members';
import { displayNameOf } from '../dal/profiles';
import { dropRide } from '../dal/rides';
import { cancelMemberRuns } from '../dal/runs';
import {
  deleteActivity,
  deleteTrip,
  findTrip,
  insertTrip,
  loadTrips,
  lockTrip,
  readTrip,
  setTrip,
} from '../dal/trips';
import type { Db } from '../db/client';
import { ROLES, TEMPLATE_IDS, tripMembers, TRIP_STATUSES } from '../db/schema';
import { transact, transactCreate, type Tx } from '../db/tx';
import { deleteReceipt, type ReceiptStore } from '../receipts';
import { settleUp, toTrip } from '../trip-data';

/** 128 bits from a CSPRNG, URL-safe (SPEC §5): the invite link is a bearer capability. */
const newInviteToken = () => randomBytes(16).toString('base64url');

const date = z.iso.date();
const tripFields = {
  name: z.string().trim().min(1).max(TRIP_NAME_MAX),
  startsOn: date,
  endsOn: date,
  requireApproval: z.boolean(),
  cover: z.enum(COVER_IDS),
};
const datesInOrder = (t: { startsOn?: string; endsOn?: string }) =>
  !t.startsOn || !t.endsOn || t.startsOn <= t.endsOn;
const datesMessage = { message: 'endsOn is before startsOn', path: ['endsOn'] };

// Only links to the allowed hosts: members open them with a tap.
const meetupText = z
  .string()
  .trim()
  .max(MEETUP_MAX)
  .refine(isMeetupPlace, 'Not a place or a Google Maps or Waze link');

const createTrip = z
  .object({
    ...tripFields,
    id: clientId,
    requireApproval: tripFields.requireApproval.optional(),
    // Defaults to the template's.
    cover: tripFields.cover.optional(),
    template: z.enum(TEMPLATE_IDS),
    meetupText: meetupText.optional(),
  })
  .refine(datesInOrder, datesMessage);
const duplicateTrip = z
  .object({
    name: tripFields.name,
    startsOn: date,
    endsOn: date,
    id: clientId,
    // Defaults to the old trip's.
    cover: tripFields.cover.optional(),
    meetupText: meetupText.optional(),
  })
  .refine(datesInOrder, datesMessage);
const daysBetween = (from: string, to: string) => (Date.parse(to) - Date.parse(from)) / 86_400_000;
const updateTrip = z
  .object({
    ...tripFields,
    status: z.enum(TRIP_STATUSES),
    // Not in `tripFields`: a new trip starts off.
    splitByPeople: z.boolean(),
    // Null clears them. Links only to the allowed hosts, as for `meetupText`.
    meetupText: meetupText.nullable(),
    meetupPoint: z
      .object({ lat: z.number(), lng: z.number() })
      .strict()
      .refine(isLatLng, 'Not a point on the map')
      .nullable(),
    meetupTime: clockTime.nullable(),
    // One field at a time: what's left out stays, and null clears it.
    stay: z
      .object({
        place: meetupText.nullable(),
        checkIn: clockTime.nullable(),
        checkOut: clockTime.nullable(),
        note: z
          .string()
          .trim()
          .max(STAY_NOTE_MAX)
          .nullable()
          .transform((note) => note || null),
      })
      .partial(),
    albumUrl: z
      .string()
      .trim()
      .max(ALBUM_URL_MAX)
      .refine((url) => parseAlbumUrl(url) !== undefined, 'Not a Google Photos link')
      .nullable(),
  })
  .partial()
  .refine(datesInOrder, datesMessage);

/**
 * Activity rows deleted per transaction when deleting a trip, well under DSQL's 3,000 rows. The
 * log gains a row with every change, so a long-lived trip can have more than that.
 */
const ACTIVITY_BATCH = 2000;

const tripParam = z.object({ tripId: z.uuid() });
const memberParam = z.object({ tripId: z.uuid(), userId: z.uuid() });

/** A new trip with the caller as its organizer and only member. */
async function startTrip(
  tx: Tx,
  user: { id: string; name: string },
  values: Omit<Parameters<typeof insertTrip>[1], 'inviteToken' | 'createdBy'>,
) {
  const { id: tripId } = await insertTrip(tx, {
    ...values,
    inviteToken: newInviteToken(),
    createdBy: user.id,
  });
  await insertMember(tx, {
    tripId,
    userId: user.id,
    role: 'organizer',
    status: 'active',
    displayName: await displayNameOf(tx, user),
  });
  return tripId;
}

/** The trip a create sent before already made, to its creator while still in it. */
async function sentTrip(tx: Tx, id: string | undefined, userId: string, photos: ReceiptStore) {
  const sent = id ? await findTrip(tx, id) : undefined;
  if (!sent) return undefined;
  const member = await findMember(tx, sent.id, userId, { lock: true });
  if (sent.createdBy !== userId || member?.status !== 'active') {
    throw fail(409, 'Id already used');
  }
  return (await loadTrips(tx, [sent.id], photos))[0]!;
}

/** The target member, locked; the caller must be an organizer. */
async function organizerAction(tx: Tx, tripId: string, callerId: string, userId: string) {
  // Lock the trip first: organizer changes then run one at a time, so two organizers can't
  // demote or remove each other at once and leave the trip without one.
  await lockTrip(tx, tripId);
  await requireMember(tx, tripId, callerId, { organizer: true, lock: true });
  return lockMember(tx, tripId, userId);
}

async function assertNotLastOrganizer(tx: Tx, member: typeof tripMembers.$inferSelect) {
  if (member.role !== 'organizer' || member.status !== 'active') return;
  if ((await countActiveOrganizers(tx, member.tripId)) <= 1) {
    throw fail(409, 'A trip needs at least one organizer');
  }
}

/** Trips, their settings and invite link, and membership management. All need a session. */
export const tripRoutes = (auth: Auth, db: Db, photos: ReceiptStore) =>
  new Hono()
    .use(requireUser(auth))

    // Create a trip from a template: the caller is its organizer.
    .post('/', validate('json', createTrip), async (c) => {
      const { id, template, cover, ...input } = c.req.valid('json');
      const user = c.var.user;
      const data = await transactCreate(db, async (tx) => {
        const sent = await sentTrip(tx, id, user.id, photos);
        if (sent) return sent;
        const tripId = await startTrip(tx, user, {
          ...input,
          id,
          template,
          cover: cover ?? coverFor(template),
        });
        await seedItems(tx, tripId, user.id, template, input.startsOn);
        await logActivity(tx, tripId, user.id, 'trip_created', { template });
        return (await loadTrips(tx, [tripId], photos))[0]!;
      });
      return c.json(data, 201);
    })

    // Start a trip from one I'm in: its lists, with new dates. Nobody else is added or told.
    .post(
      '/:tripId/duplicate',
      validate('param', tripParam),
      validate('json', duplicateTrip),
      async (c) => {
        const { tripId: fromTripId } = c.req.valid('param');
        const { id, cover, ...input } = c.req.valid('json');
        const user = c.var.user;
        const data = await transactCreate(db, async (tx) => {
          const sent = await sentTrip(tx, id, user.id, photos);
          if (sent) return sent;
          await requireMember(tx, fromTripId, user.id);
          const from = await readTrip(tx, fromTripId);
          const tripId = await startTrip(tx, user, {
            ...input,
            id,
            template: from.template,
            cover: cover ?? from.cover ?? coverFor(from.template),
            startedFrom: fromTripId,
          });
          await copyLists(tx, fromTripId, tripId, user.id);
          await logActivity(tx, tripId, user.id, 'trip_created', {
            template: from.template,
            fromTripId,
          });
          return (await loadTrips(tx, [tripId], photos))[0]!;
        });
        return c.json(data, 201);
      },
    )

    // My trips, with what the home screen shows for each.
    .get('/', async (c) => {
      const me = c.var.user.id;
      const all = await transact(db, async (tx) =>
        loadTrips(tx, await activeTripIds(tx, me), photos),
      );
      const summaries = all
        .sort((a, b) => a.trip.startsOn.localeCompare(b.trip.startsOn))
        .map((d) => {
          const activeIds = activeMemberIds(d.members);
          const missing = d.items.filter((i) => !isDone(i, d.claims, d.expenses, activeIds));
          const glance = tripGlance(d.items, d.claims, d.expenses, activeIds, me);
          return {
            trip: d.trip,
            // The cards don't send money: no payment phones.
            members: d.members
              .filter((m) => m.status === 'active')
              .map(({ paymentPhone: _, ...m }) => m),
            /** Everyone coming, those without the app too, as the trip's own screen counts them. */
            peopleCount: peopleComing(activeIds, d.rides.companions),
            /** What the card shows, as the trip's own screen counts it. */
            glance: {
              shared: glance.shared.length,
              missing: glance.missing.length,
              mine: glance.mine.length,
              /** The first few still missing, in list order: what the next trip's card names. */
              missingNames: glance.missing.slice(0, 3).map((i) => i.name),
            },
            // For apps from before `glance`, whose trip screen counts personal items too.
            itemCount: d.items.length,
            doneCount: d.items.length - missing.length,
            missingNames: missing.slice(0, 3).map((i) => i.name),
            mine: d.items
              .filter((i) => claimsFor(i.id, d.claims).some((cl) => cl.userId === me))
              .map((i) => i.name),
            /** Suggested transfers I'm part of: still to pay or to receive. */
            transfers: settleUp(d).transfers.filter((t) => t.from === me || t.to === me),
          };
        });
      return c.json({ trips: summaries });
    })

    // Everything the trip screens need, with balances. Active members only.
    .get('/:tripId', validate('param', tripParam), async (c) => {
      const { tripId } = c.req.valid('param');
      const data = await transact(db, async (tx) => {
        await requireMember(tx, tripId, c.var.user.id);
        return (await loadTrips(tx, [tripId], photos))[0]!;
      });
      return c.json({ ...data, ...settleUp(data) });
    })

    .patch('/:tripId', validate('param', tripParam), validate('json', updateTrip), async (c) => {
      const { tripId } = c.req.valid('param');
      const { meetupPoint, stay, ...fields } = c.req.valid('json');
      const changes = {
        ...fields,
        ...(meetupPoint !== undefined && {
          meetupLat: meetupPoint?.lat ?? null,
          meetupLng: meetupPoint?.lng ?? null,
        }),
        ...(stay?.place !== undefined && { stayPlace: stay.place }),
        ...(stay?.checkIn !== undefined && { stayCheckIn: stay.checkIn }),
        ...(stay?.checkOut !== undefined && { stayCheckOut: stay.checkOut }),
        ...(stay?.note !== undefined && { stayNote: stay.note }),
      };
      const trip = await transact(db, async (tx) => {
        const current = await lockTrip(tx, tripId);
        await requireMember(tx, tripId, c.var.user.id, { organizer: true, lock: true });
        if (!datesInOrder({ ...current, ...changes })) throw fail(400, datesMessage.message);
        const updated = await setTrip(tx, tripId, changes);
        // The whole trip moved: its meals move along. Otherwise each keeps its date.
        const moved = daysBetween(current.startsOn, updated.startsOn);
        if (moved !== 0 && moved === daysBetween(current.endsOn, updated.endsOn)) {
          await shiftMeals(tx, tripId, moved);
        }
        const { splitByPeople } = changes;
        await logActivity(tx, tripId, c.var.user.id, 'trip_updated', {
          fields: Object.keys(c.req.valid('json')),
          // The value too, so a notification can say on or off.
          ...(splitByPeople !== undefined && { splitByPeople }),
        });
        return updated;
      });
      return c.json(toTrip(trip));
    })

    // Organizers only; for every member, and for good. The activity log goes first, in batches
    // (a failure after them leaves the trip with its money history gone; deleting again finishes).
    // Then the rest, all at once: members can't see a half-deleted trip.
    .delete('/:tripId', validate('param', tripParam), async (c) => {
      const { tripId } = c.req.valid('param');
      const me = c.var.user.id;
      const activityBatch = () =>
        transact(db, async (tx) => {
          await requireMember(tx, tripId, me, { organizer: true });
          return deleteActivity(tx, tripId, ACTIVITY_BATCH);
        });
      while ((await activityBatch()) === ACTIVITY_BATCH);
      const receiptPaths = await transact(db, async (tx) => {
        await lockTrip(tx, tripId);
        await requireMember(tx, tripId, me, { organizer: true, lock: true });
        return deleteTrip(tx, tripId);
      });
      // After the commit, best effort, as when deleting an expense.
      await Promise.all(receiptPaths.map((key) => deleteReceipt(photos, key)));
      return c.body(null, 204);
    })

    // A new invite link; the old one stops working at once.
    .post('/:tripId/invite/rotate', validate('param', tripParam), async (c) => {
      const { tripId } = c.req.valid('param');
      const inviteToken = newInviteToken();
      await transact(db, async (tx) => {
        await lockTrip(tx, tripId);
        await requireMember(tx, tripId, c.var.user.id, { organizer: true, lock: true });
        await setTrip(tx, tripId, { inviteToken });
        await logActivity(tx, tripId, c.var.user.id, 'invite_rotated');
      });
      return c.json({ inviteToken });
    })

    .post('/:tripId/members/:userId/approve', validate('param', memberParam), async (c) => {
      const { tripId, userId } = c.req.valid('param');
      await transact(db, async (tx) => {
        const target = await organizerAction(tx, tripId, c.var.user.id, userId);
        if (target.status !== 'pending') throw fail(409, 'Not waiting for approval');
        await setMember(tx, target, { status: 'active' });
        await logActivity(tx, tripId, c.var.user.id, 'member_approved', { userId });
      });
      return c.json({ userId, status: 'active' as const });
    })

    .post('/:tripId/members/:userId/decline', validate('param', memberParam), async (c) => {
      const { tripId, userId } = c.req.valid('param');
      await transact(db, async (tx) => {
        const target = await organizerAction(tx, tripId, c.var.user.id, userId);
        if (target.status !== 'pending') throw fail(409, 'Not waiting for approval');
        await setMember(tx, target, { status: 'removed', removedReason: 'declined' });
        await logActivity(tx, tripId, c.var.user.id, 'member_declined', { userId });
      });
      return c.json({ userId, status: 'removed' as const });
    })

    // Removes an active member, cancels their shopping run and drops their claims: what they
    // took is missing again.
    .delete('/:tripId/members/:userId', validate('param', memberParam), async (c) => {
      const { tripId, userId } = c.req.valid('param');
      await transact(db, async (tx) => {
        const target = await organizerAction(tx, tripId, c.var.user.id, userId);
        if (target.status !== 'active') throw fail(409, 'Not an active member');
        await assertNotLastOrganizer(tx, target);
        await setMember(tx, target, { status: 'removed', removedReason: 'removed' });
        await cancelMemberRuns(tx, tripId, userId);
        await deleteMemberClaims(tx, tripId, userId);
        await dropRide(tx, tripId, userId, c.var.user.id);
        await dropCooking(tx, tripId, userId);
        await logActivity(tx, tripId, c.var.user.id, 'member_removed', { userId });
      });
      return c.json({ userId, status: 'removed' as const });
    })

    // The caller leaves the trip, as if an organizer removed them: their run is cancelled and
    // what they took is missing again; what they paid stays. The last organizer can't leave:
    // they delete the trip, or make someone else organizer first.
    .post('/:tripId/leave', validate('param', tripParam), async (c) => {
      const { tripId } = c.req.valid('param');
      const me = c.var.user.id;
      await transact(db, async (tx) => {
        await lockTrip(tx, tripId);
        const member = await requireMember(tx, tripId, me, { lock: true });
        await assertNotLastOrganizer(tx, member);
        await setMember(tx, member, { status: 'removed', removedReason: 'left' });
        await cancelMemberRuns(tx, tripId, me);
        await deleteMemberClaims(tx, tripId, me);
        await dropRide(tx, tripId, me, me);
        await dropCooking(tx, tripId, me);
        await logActivity(tx, tripId, me, 'member_left');
      });
      return c.json({ userId: me, status: 'removed' as const });
    })

    .put(
      '/:tripId/members/:userId/role',
      validate('param', memberParam),
      validate('json', z.object({ role: z.enum(ROLES) })),
      async (c) => {
        const { tripId, userId } = c.req.valid('param');
        const { role } = c.req.valid('json');
        await transact(db, async (tx) => {
          const target = await organizerAction(tx, tripId, c.var.user.id, userId);
          if (target.status !== 'active') throw fail(409, 'Not an active member');
          if (role === 'member') await assertNotLastOrganizer(tx, target);
          await setMember(tx, target, { role });
          await logActivity(tx, tripId, c.var.user.id, 'member_role_set', { userId, role });
        });
        return c.json({ userId, role });
      },
    );
