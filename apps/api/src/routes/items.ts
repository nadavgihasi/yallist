import { claimCap, claimedQuantity, PER_PEOPLE_MAX, storedQuantity } from '@yallist/domain';
import { Hono } from 'hono';
import { z } from 'zod';

import { clientId, fail, validate } from '../access';
import { requireUser, type Auth } from '../auth';
import { logActivity } from '../dal/activity';
import { bagMarks, inBag } from '../dal/bag';
import { lockCategory } from '../dal/categories';
import { lockClaims, setClaim, setPacked } from '../dal/claims';
import { findPurchase } from '../dal/expenses';
import {
  appendItem,
  deleteItem,
  endOfList,
  findItemById,
  lockItem,
  updateItem,
} from '../dal/items';
import { lockMeal } from '../dal/meals';
import { countPeople, lockMembers, requireMember } from '../dal/members';
import type { Db } from '../db/client';
import { KINDS, LISTS } from '../db/schema';
import { transact, transactCreate, type Tx } from '../db/tx';
import { toItem } from '../trip-data';

const text = (maxLength: number) => z.string().trim().min(1).max(maxLength);
const optionalText = (maxLength: number) => z.string().trim().max(maxLength).nullable();

const itemFields = {
  /** Null: uncategorized. */
  categoryId: z.uuid().nullable(),
  name: text(80),
  unit: optionalText(20),
  displayQty: optionalText(20),
  note: optionalText(500),
  /** The meal it's an ingredient of; null: none. */
  mealId: z.uuid().nullable(),
};

/**
 * Single and each items need exactly 1; a qty item with a fixed number needs at least 2 (SPEC §3).
 * One with a rule is worked out, and may be 1.
 */
const validQuantity = (i: { kind: string; quantityNeeded: number }) =>
  i.kind === 'qty' ? i.quantityNeeded >= 2 : i.quantityNeeded === 1;
const QUANTITY_RULE = 'quantityNeeded must be 1, or at least 2 for a qty item';

/** One for every this many people coming; null: a fixed number. */
const perPeople = z.int().min(1).max(PER_PEOPLE_MAX).nullable();
const RULE_KIND = 'Only a qty item follows the group';

const addItem = z
  .object({
    id: clientId,
    ...itemFields,
    list: z.enum(LISTS),
    kind: z.enum(KINDS),
    quantityNeeded: z.int().min(1).max(999).default(1),
    categoryId: itemFields.categoryId.optional(),
    unit: itemFields.unit.optional(),
    displayQty: itemFields.displayQty.optional(),
    note: itemFields.note.optional(),
    mealId: itemFields.mealId.optional(),
    perPeople: perPeople.optional(),
  })
  .refine((i) => !i.perPeople || i.kind === 'qty', { message: RULE_KIND, path: ['perPeople'] })
  // With a rule, `quantityNeeded` is ignored.
  .refine((i) => i.perPeople || validQuantity(i), {
    message: QUANTITY_RULE,
    path: ['quantityNeeded'],
  });
const editItem = z
  .object({
    ...itemFields,
    list: z.enum(LISTS),
    kind: z.enum(KINDS),
    quantityNeeded: z.int().min(1).max(999),
    perPeople,
  })
  .partial();

type ItemRow = Awaited<ReturnType<typeof lockItem>>;

/**
 * What a PATCH sets the quantity and the rule to. `was`: the item as the app shows it, the number
 * worked out. `claimed`: how much of it is taken.
 */
async function quantityChange(
  was: ItemRow,
  { quantityNeeded, perPeople: sent }: { quantityNeeded?: number; perPeople?: number | null },
  kind: ItemRow['kind'],
  claimed: () => Promise<number>,
): Promise<{ quantityNeeded?: number; perPeople?: number | null }> {
  if (kind !== 'qty') {
    if (sent) throw fail(400, RULE_KIND);
    return { quantityNeeded, perPeople: null };
  }
  if (sent) return { perPeople: sent };
  if (sent === null) {
    return {
      quantityNeeded: quantityNeeded ?? Math.max(2, was.quantityNeeded, await claimed()),
      perPeople: null,
    };
  }
  if (!was.perPeople) return { quantityNeeded };
  // An app from before rules sends the number back as it saw it, which keeps the rule.
  const kept =
    quantityNeeded === undefined || quantityNeeded < 2 || quantityNeeded === was.quantityNeeded;
  return kept ? {} : { quantityNeeded, perPeople: null };
}

/**
 * The category an item is put into, locked so it can't be deleted meanwhile. Lock order:
 * trip → member → meal → category → item → claims.
 */
async function categoryFor(tx: Tx, tripId: string, categoryId: string | null | undefined) {
  return categoryId ? lockCategory(tx, tripId, categoryId) : undefined;
}
/**
 * The meal an item is put into, locked so deleting it can't leave the item pointing at it. One
 * deleted meanwhile is none: the item would have stayed without it.
 */
async function mealFor(tx: Tx, tripId: string, mealId: string | null | undefined) {
  return mealId ? ((await lockMeal(tx, tripId, mealId))?.id ?? null) : mealId;
}
const CATEGORY_RULE = 'The category is on the other list';

/**
 * The caller assigning an item, and who it's assigned to: both active members of the trip, both
 * locked (in one order), so removing either meanwhile conflicts with the assignment instead of
 * racing it.
 */
async function requireAssigner(tx: Tx, tripId: string, me: string, userId: string) {
  const members = await lockMembers(tx, tripId, [me, userId]);
  const active = (id: string) => members.some((m) => m.userId === id && m.status === 'active');
  if (!active(me)) throw fail(404, 'Trip not found');
  if (!active(userId)) throw fail(404, 'Member not found');
}

/**
 * The item an earlier send of this create added, as it is now: it wins over what this one says.
 * Undefined: none yet. One that was deleted since isn't added back.
 */
async function sentItem(tx: Tx, tripId: string, me: string, id: string) {
  const item = await findItemById(tx, id);
  if (!item) return undefined;
  if (item.tripId !== tripId || item.createdBy !== me) throw fail(409, 'Id already used');
  if (item.deletedAt) throw fail(410, 'The item was deleted');
  return item;
}

const tripParam = z.object({ tripId: z.uuid() });
const itemParam = z.object({ tripId: z.uuid(), itemId: z.uuid() });

/**
 * The bring and buy lists. Any active member may change them. An edit may change any field, as
 * long as the item stays valid: the kind only while nobody claimed it, the quantity never below
 * what's claimed, and a bought item stays on the buy list.
 */
export const itemRoutes = (auth: Auth, db: Db) =>
  new Hono()
    .use(requireUser(auth))

    .post('/:tripId/items', validate('param', tripParam), validate('json', addItem), async (c) => {
      const { tripId } = c.req.valid('param');
      const input = c.req.valid('json');
      const me = c.var.user.id;
      const item = await transactCreate(db, async (tx) => {
        await requireMember(tx, tripId, me, { lock: true });
        // Before the checks below, which a repeat could fail: its category may be gone by now.
        const sent = input.id && (await sentItem(tx, tripId, me, input.id));
        if (sent) return toItem(sent, await countPeople(tx, tripId));
        const mealId = await mealFor(tx, tripId, input.mealId);
        const category = await categoryFor(tx, tripId, input.categoryId);
        if (category && category.list !== input.list) throw fail(400, CATEGORY_RULE);
        const people = await countPeople(tx, tripId);
        const created = await appendItem(tx, tripId, me, {
          ...input,
          mealId,
          ...(input.perPeople && { quantityNeeded: storedQuantity(input.perPeople, people) }),
        });
        await logActivity(tx, tripId, me, 'item_added', { itemId: created.id, name: created.name });
        return toItem(created, people);
      });
      return c.json(item, 201);
    })

    .patch(
      '/:tripId/items/:itemId',
      validate('param', itemParam),
      validate('json', editItem),
      async (c) => {
        const { tripId, itemId } = c.req.valid('param');
        const input = c.req.valid('json');
        const me = c.var.user.id;
        const item = await transact(db, async (tx) => {
          await requireMember(tx, tripId, me, { lock: true });
          const changes = { ...input };
          if ('mealId' in input) changes.mealId = await mealFor(tx, tripId, input.mealId);
          const category = await categoryFor(tx, tripId, changes.categoryId);
          const current = await lockItem(tx, tripId, itemId);
          const people = await countPeople(tx, tripId);
          const shown = toItem(current, people);
          // Compared with what the app shows, not with the row: beside a rule, or left over from
          // one, the stored values aren't the item's.
          const was = {
            ...current,
            quantityNeeded: shown.quantityNeeded,
            perPeople: shown.perPeople ?? null,
          };
          // Moved to the other list without picking a category there: uncategorized.
          if (changes.list && changes.list !== current.list && !('categoryId' in changes)) {
            changes.categoryId = null;
          }
          const claimed = async () => claimedQuantity(itemId, await lockClaims(tx, itemId));
          const { quantityNeeded, perPeople, ...others } = changes;
          const wanted = {
            ...others,
            ...(await quantityChange(
              was,
              { quantityNeeded, perPeople },
              changes.kind ?? current.kind,
              claimed,
            )),
          };
          const changed = Object.fromEntries(
            Object.entries(wanted).filter(
              ([k, v]) => v !== undefined && v !== was[k as keyof typeof was],
            ),
          ) as typeof changes;
          const fields = Object.keys(changed);
          if (fields.length === 0) return shown;

          const next = { ...was, ...changed };
          // A worked-out number may be 1, and under what's claimed once people leave.
          const fixed = !next.perPeople;
          if (fixed && !validQuantity(next)) throw fail(400, QUANTITY_RULE);
          if (category && category.list !== next.list) throw fail(400, CATEGORY_RULE);
          const recounted = fixed && (!!changed.quantityNeeded || !!was.perPeople);
          if (changed.kind || recounted) {
            const taken = await claimed();
            // A claim means something else per kind (a share, the whole item, "I have mine"),
            // so there is no safe conversion: the kind changes only before anyone claims.
            if (changed.kind && taken > 0) throw fail(409, 'Already claimed');
            if (fixed && next.quantityNeeded < taken) throw fail(409, 'Less than already claimed');
          }
          // The bring list has no purchases: unmark it as bought first.
          if (changed.list === 'bring' && (await findPurchase(tx, itemId))) {
            throw fail(409, 'Already bought');
          }

          // Moved to the other list: at its end, like a new item.
          const updated = await updateItem(tx, itemId, {
            ...changed,
            // Written every time: the row may hold a rule's stand-in, or a rule its kind dropped.
            quantityNeeded: next.perPeople
              ? storedQuantity(next.perPeople, people)
              : next.quantityNeeded,
            perPeople: next.perPeople,
            ...(changed.list && { position: await endOfList(tx, tripId, changed.list) }),
          });
          await logActivity(tx, tripId, me, 'item_updated', { itemId, name: updated.name, fields });
          return toItem(updated, people);
        });
        return c.json(item);
      },
    )

    // Soft delete: the item and its claims disappear from the trip, the history stays.
    .delete('/:tripId/items/:itemId', validate('param', itemParam), async (c) => {
      const { tripId, itemId } = c.req.valid('param');
      const me = c.var.user.id;
      await transact(db, async (tx) => {
        await requireMember(tx, tripId, me, { lock: true });
        const item = await lockItem(tx, tripId, itemId);
        await deleteItem(tx, itemId);
        await logActivity(tx, tripId, me, 'item_deleted', { itemId, name: item.name });
      });
      return c.body(null, 204);
    })

    // Sets a member's claim on an item; 0 drops it. Never past what's still needed (SPEC §4).
    // Mine by default. With `userId`, any active member assigns it to another one, who then has
    // it as if they took it. `from`: the member it moves from (reassigning), whose claim is
    // dropped first, in the same transaction, if they still have one.
    .put(
      '/:tripId/items/:itemId/claim',
      validate('param', itemParam),
      validate(
        'json',
        z.object({
          quantity: z.int().min(0).max(999),
          userId: z.uuid().optional(),
          from: z.uuid().optional(),
        }),
      ),
      async (c) => {
        const { tripId, itemId } = c.req.valid('param');
        const me = c.var.user.id;
        const { quantity, userId = me, from } = c.req.valid('json');
        const assigning = userId !== me;
        await transact(db, async (tx) => {
          if (assigning) await requireAssigner(tx, tripId, me, userId);
          else await requireMember(tx, tripId, me, { lock: true });
          const item = await lockItem(tx, tripId, itemId);
          // Everyone brings their own: only they can say they have it.
          if (assigning && item.kind === 'each') throw fail(400, 'Everyone brings their own');
          let current = await lockClaims(tx, itemId);
          const had = current.find((cl) => cl.userId === userId);
          const moved = from === userId ? undefined : current.find((cl) => cl.userId === from);
          // A claim in someone's shopping run is changed from the run, by its shopper.
          const othersClaims = [
            assigning ? had : undefined,
            moved?.userId === me ? undefined : moved,
          ];
          if (othersClaims.some((cl) => cl?.runId)) throw fail(409, 'In a shopping run');
          // A bought item is done: who got it is no one else's to change.
          const forOthers = assigning || (moved !== undefined && moved.userId !== me);
          if (forOthers && (await findPurchase(tx, itemId))) throw fail(409, 'Already bought');
          if (moved) {
            await setClaim(tx, itemId, moved.userId, 0, moved);
            current = current.filter((cl) => cl !== moved);
          }
          const cap = claimCap(toItem(item, await countPeople(tx, tripId)), current, userId);
          if (quantity > cap) throw fail(409, `At most ${cap} can be claimed`);
          await setClaim(tx, itemId, userId, quantity, had, assigning ? me : undefined);
          await logActivity(tx, tripId, me, 'claim_set', {
            itemId,
            quantity,
            ...(assigning && { userId }),
            ...(moved && { from: moved.userId }),
          });
        });
        return c.json({ itemId, userId, quantity });
      },
    )

    // Packs or unpacks my claim on an item (packing spec §4). Only the claim's owner can: there's
    // no way to name anyone else's. Everyone sees it, through the usual trip refetch.
    .put(
      '/:tripId/items/:itemId/packed',
      validate('param', itemParam),
      validate('json', z.object({ packed: z.boolean() })),
      async (c) => {
        const { tripId, itemId } = c.req.valid('param');
        const { packed } = c.req.valid('json');
        const me = c.var.user.id;
        await transact(db, async (tx) => {
          await requireMember(tx, tripId, me, { lock: true });
          const item = await lockItem(tx, tripId, itemId);
          // A per-person item in my bag is mine without a claim (dal/bag.ts): packing stores
          // one, and unpacking drops it again, so the bag goes on deciding.
          const fromBag = bagMarks(item) && (await inBag(tx, me, item.name));
          const had = (await lockClaims(tx, itemId)).find((cl) => cl.userId === me);
          if (fromBag && !had && packed) await setClaim(tx, itemId, me, 1, undefined);
          else if (fromBag && had && !packed) return setClaim(tx, itemId, me, 0, had);
          if (!(await setPacked(tx, itemId, me, packed))) throw fail(409, 'Not claimed by you');
        });
        return c.json({ itemId, userId: me, packed });
      },
    );
