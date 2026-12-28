import { MEAL_NAME_MAX, MEAL_SLOTS } from '@yallist/domain';
import { Hono } from 'hono';
import { z } from 'zod';

import { clientId, fail, validate } from '../access';
import { requireUser, type Auth } from '../auth';
import { logActivity, mealWasDeleted } from '../dal/activity';
import {
  addCooks,
  cooksOf,
  deleteMeal,
  findMealById,
  insertMeal,
  lockMeal,
  removeCooks,
  toMeals,
} from '../dal/meals';
import { activeUserIds, lockMembers, requireMember } from '../dal/members';
import { tripDates } from '../dal/trips';
import type { Db } from '../db/client';
import type { tripMeals } from '../db/schema';
import { transact, transactCreate, type Tx } from '../db/tx';

const fields = {
  day: z.iso.date(),
  slot: z.enum(MEAL_SLOTS),
  name: z.string().trim().min(1).max(MEAL_NAME_MAX),
};
const people = z.array(z.uuid().toLowerCase()).max(100);
const addMeal = z.object({ id: clientId, ...fields, cooks: people.default([]) });
/**
 * Only the fields given change. Cooks are who joins and who leaves, never the whole list: two
 * people who start cooking at once are both in.
 */
const editMeal = z.object({
  day: fields.day.optional(),
  slot: fields.slot.optional(),
  name: fields.name.optional(),
  cooks: z.object({ add: people.default([]), remove: people.default([]) }).optional(),
});

const tripParam = z.object({ tripId: z.uuid() });
// Lower case, as ids are stored: `mealWasDeleted` compares them as text.
const mealParam = z.object({ tripId: z.uuid(), mealId: z.uuid().toLowerCase() });

/**
 * The caller and whoever they put in the kitchen, all active and locked, so removing one of them
 * meanwhile conflicts with it instead of racing it.
 */
async function requireCooks(tx: Tx, tripId: string, me: string, cooks: string[]) {
  const members = await lockMembers(tx, tripId, [...new Set([me, ...cooks])]);
  const active = (id: string) => members.some((m) => m.userId === id && m.status === 'active');
  if (!active(me)) throw fail(404, 'Trip not found');
  if (!cooks.every(active)) throw fail(400, 'Every cook must be an active member');
}

/** Not locked: a trip whose dates change right now may leave the meal outside them, as any change. */
async function assertInTrip(tx: Tx, tripId: string, day: string) {
  const trip = await tripDates(tx, tripId);
  if (!trip || day < trip.startsOn || day > trip.endsOn) {
    throw fail(400, "The day is outside the trip's dates");
  }
}

async function answer(tx: Tx, meal: typeof tripMeals.$inferSelect) {
  const active = await activeUserIds(tx, meal.tripId);
  return toMeals([meal], await cooksOf(tx, meal.id), [...active])[0]!;
}

/** What the group eats and who cooks it. Any active member may change any of it, as with items. */
export const mealRoutes = (auth: Auth, db: Db) =>
  new Hono()
    .use(requireUser(auth))

    .post('/:tripId/meals', validate('param', tripParam), validate('json', addMeal), async (c) => {
      const { tripId } = c.req.valid('param');
      const { id, cooks, ...values } = c.req.valid('json');
      const me = c.var.user.id;
      const meal = await transactCreate(db, async (tx) => {
        await requireMember(tx, tripId, me);
        // Before the checks below, which a repeat could fail: a cook may have left since.
        const sent = id && (await findMealById(tx, id));
        if (sent) {
          if (sent.tripId !== tripId || sent.createdBy !== me) throw fail(409, 'Id already used');
          return answer(tx, sent);
        }
        if (id && (await mealWasDeleted(tx, tripId, id))) throw fail(410, 'The meal was deleted');
        await requireCooks(tx, tripId, me, cooks);
        await assertInTrip(tx, tripId, values.day);
        const created = await insertMeal(tx, { ...values, id, tripId, createdBy: me });
        await logActivity(tx, tripId, me, 'meal_added', { mealId: created.id, ...values });
        for (const toUser of await addCooks(tx, created.id, cooks)) {
          await logActivity(tx, tripId, me, 'meal_cook_added', { mealId: created.id }, { toUser });
        }
        return answer(tx, created);
      });
      return c.json(meal, 201);
    })

    .patch(
      '/:tripId/meals/:mealId',
      validate('param', mealParam),
      validate('json', editMeal),
      async (c) => {
        const { tripId, mealId } = c.req.valid('param');
        const { cooks = { add: [], remove: [] }, ...changes } = c.req.valid('json');
        const me = c.var.user.id;
        const meal = await transact(db, async (tx) => {
          await requireCooks(tx, tripId, me, cooks.add);
          const before = await lockMeal(tx, tripId, mealId);
          if (!before) throw fail(404, 'Meal not found');
          const changed = (['day', 'slot', 'name'] as const).filter(
            (f) => changes[f] !== undefined && changes[f] !== before[f],
          );
          // Only a new day: a meal the trip's dates left behind can still get a cook.
          if (changed.includes('day')) await assertInTrip(tx, tripId, changes.day!);
          const after = changed.length ? (await lockMeal(tx, tripId, mealId, changes))! : before;
          if (changed.length) {
            await logActivity(tx, tripId, me, 'meal_updated', { mealId, fields: changed });
          }
          for (const toUser of await removeCooks(tx, mealId, cooks.remove)) {
            await logActivity(tx, tripId, me, 'meal_cook_removed', { mealId }, { toUser });
          }
          for (const toUser of await addCooks(tx, mealId, cooks.add)) {
            await logActivity(tx, tripId, me, 'meal_cook_added', { mealId }, { toUser });
          }
          return answer(tx, after);
        });
        return c.json(meal);
      },
    )

    // Deleting it again changes nothing: the first answer may have been lost.
    .delete('/:tripId/meals/:mealId', validate('param', mealParam), async (c) => {
      const { tripId, mealId } = c.req.valid('param');
      const me = c.var.user.id;
      await transact(db, async (tx) => {
        await requireMember(tx, tripId, me, { lock: true });
        const meal = await lockMeal(tx, tripId, mealId);
        if (!meal) return;
        await deleteMeal(tx, tripId, mealId);
        await logActivity(tx, tripId, me, 'meal_deleted', { mealId, name: meal.name });
      });
      return c.body(null, 204);
    });
