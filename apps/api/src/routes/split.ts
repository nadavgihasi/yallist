import { claimCap, SPLIT_MAX_LINES, type Claim } from '@yallist/domain';
import { Hono } from 'hono';
import { z } from 'zod';

import { fail, validate } from '../access';
import { requireUser, type Auth } from '../auth';
import { logActivities } from '../dal/activity';
import { listClaims, raiseClaims } from '../dal/claims';
import { findPurchases } from '../dal/expenses';
import { lockItems } from '../dal/items';
import { countPeople, lockMembers } from '../dal/members';
import type { Db } from '../db/client';
import { LISTS } from '../db/schema';
import { transact, type Tx } from '../db/tx';
import { toItem } from '../trip-data';

const line = z.object({
  itemId: z.uuid().toLowerCase(),
  /** The list the draft saw it on. Apps from before the shopping was split send none. */
  list: z.enum(LISTS).default('bring'),
  userId: z.uuid().toLowerCase(),
  /** How many they held when the draft was made: what makes sending it again safe. */
  held: z.int().min(0).max(999),
  add: z.int().min(1).max(999),
});
type Line = z.infer<typeof line>;

const split = z.object({
  lines: z
    .array(line)
    .min(1)
    .max(SPLIT_MAX_LINES)
    .refine((lines) => new Set(lines.map((l) => `${l.itemId} ${l.userId}`)).size === lines.length, {
      message: 'The same item and person twice',
    }),
});

const tripParam = z.object({ tripId: z.uuid() });

/**
 * Decides each line against the trip as it is now, in the order sent, and writes what it can: only
 * what is still missing, never less than someone holds. Lock order member → item, each set in id
 * order; no lock on the trip.
 */
async function handOut(tx: Tx, tripId: string, me: string, lines: Line[]) {
  const members = await lockMembers(tx, tripId, [me, ...new Set(lines.map((l) => l.userId))]);
  const active = new Set(members.filter((m) => m.status === 'active').map((m) => m.userId));
  if (!active.has(me)) throw fail(404, 'Trip not found');

  const itemIds = [...new Set(lines.map((l) => l.itemId))];
  const rows = await lockItems(tx, tripId, itemIds);
  const people = await countPeople(tx, tripId);
  const items = new Map(rows.map((i) => [i.id, toItem(i, people)]));
  // After the locks, so what another write just committed is counted.
  const claims: Claim[] = await listClaims(tx, itemIds);
  const toBuy = rows.filter((i) => i.list === 'buy').map((i) => i.id);
  const bought = await findPurchases(tx, toBuy);
  const inRun = new Set(claims.filter((c) => c.runId).map((c) => c.itemId));

  const given: { itemId: string; userId: string; quantity: number }[] = [];
  const skipped: { itemId: string; userId: string }[] = [];
  const written: { itemId: string; userId: string; quantity: number; assignedBy?: string }[] = [];
  for (const { itemId, userId, list, held, add } of lines) {
    const item = items.get(itemId);
    const claim = claims.find((c) => c.itemId === itemId && c.userId === userId);
    const had = claim?.quantity ?? 0;
    const skip = () => skipped.push({ itemId, userId });
    if (!item || item.list !== list || item.kind === 'each') skip();
    // Shopping that is bought, or that someone is out buying now, isn't handed out.
    else if (list === 'buy' && (bought.has(itemId) || inRun.has(itemId))) skip();
    // A claim in a run is the run's to change; fewer than they held means they released some.
    else if (!active.has(userId) || claim?.runId || had < held) skip();
    else if (had >= held + add) given.push({ itemId, userId, quantity: had });
    else {
      const quantity = Math.min(held + add, claimCap(item, claims, userId));
      if (quantity > had) {
        if (claim) claim.quantity = quantity;
        else claims.push({ itemId, userId, quantity });
        written.push({ itemId, userId, quantity, ...(userId !== me && { assignedBy: me }) });
        given.push({ itemId, userId, quantity });
      } else if (had > held) given.push({ itemId, userId, quantity: had });
      else skip();
    }
  }

  if (written.length > 0) {
    await raiseClaims(tx, written);
    await logActivities(
      tx,
      tripId,
      me,
      'claim_set',
      written.map(({ itemId, userId, quantity }) => ({
        payload: { itemId, quantity },
        ...(userId !== me && { toUser: userId }),
      })),
    );
  }
  return { given, skipped };
}

/**
 * Splitting what's left (docs/specs/split-whats-left.md, split-shopping-too.md): many items to
 * bring and to buy, handed out in one request.
 */
export const splitRoutes = (auth: Auth, db: Db) =>
  new Hono()
    .use(requireUser(auth))

    .post('/:tripId/claims', validate('param', tripParam), validate('json', split), async (c) => {
      const { tripId } = c.req.valid('param');
      const { lines } = c.req.valid('json');
      const me = c.var.user.id;
      return c.json(await transact(db, (tx) => handOut(tx, tripId, me, lines)));
    });
