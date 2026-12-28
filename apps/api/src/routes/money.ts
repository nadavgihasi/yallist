import { MAX_WEIGHT, MONEY_MAX_AGOROT } from '@yallist/domain';
import { Hono } from 'hono';
import { z } from 'zod';

import { clientId, fail, validate } from '../access';
import { requireUser, type Auth } from '../auth';
import { activityAbout, logActivity } from '../dal/activity';
import {
  deleteExpense,
  expenseSplit,
  findExpense,
  findExpenseById,
  findPurchase,
  insertExpense,
  updateExpense,
} from '../dal/expenses';
import { findItem } from '../dal/items';
import { activeUserIds, findMember, requireMember } from '../dal/members';
import { deletePayment, findPaymentById, insertPayment, lockPayment } from '../dal/payments';
import type { Db } from '../db/client';
import type { expenses, tripMembers } from '../db/schema';
import { transact, transactCreate, type Tx } from '../db/tx';
import { expenseChanges } from '../expense-changes';
import { deleteReceipt, type ReceiptStore } from '../receipts';
import { toExpense, toPayment } from '../trip-data';

import { assertPartsFit, part } from './runs';

/** Agorot, positive. */
const agorot = z.int().min(1).max(MONEY_MAX_AGOROT);

/** A run's part stops at the run's limit; an expense's, such as one person's amount, doesn't. */
const expensePart = part.extend({ amountAgorot: agorot });

/**
 * More than a run's checkout takes: an expense split by each person's amount has a part for each
 * of them but one, and as many people as may share it.
 */
const MAX_EXPENSE_PARTS = 100;

/** By user id, 1 to MAX_WEIGHT; see `Expense.weights`. */
const weights = z
  .record(z.uuid(), z.int().min(1).max(MAX_WEIGHT))
  // 1 is everyone's default and isn't stored: answer with what is.
  .transform((w) => Object.fromEntries(Object.entries(w).filter(([, n]) => n !== 1)));

/** Weights only for people who share the expense. */
function assertWeightsFit(weightsIn: Record<string, number>, shares: string[]) {
  if (!Object.keys(weightsIn).every((id) => shares.includes(id))) {
    throw fail(400, 'Weights are for people who share the expense');
  }
}

/** `YYYY-MM-DD`, as trips' dates, in a plausible range (a typo like 1926 or 2062 is refused). */
const spentOn = z.iso
  .date()
  .refine((d) => d >= '2000-01-01' && d <= '2100-12-31', 'spentOn is out of range');

const addExpense = z.object({
  id: clientId,
  description: z.string().trim().min(1).max(80),
  amountAgorot: agorot,
  /** Defaults to the caller. */
  paidBy: z.uuid().optional(),
  /** The active members it is split between: what any parts leave, by their weights. */
  shares: z.array(z.uuid()).min(1).max(100),
  /** A buy-list item this purchase covers; it then counts as bought. */
  itemId: z.uuid().optional(),
  /** Amounts split between some of the trip only, as at a shopping run's checkout. */
  parts: z.array(expensePart).max(MAX_EXPENSE_PARTS).optional(),
  /** How many shares of the rest some of `shares` take; anyone else takes 1. */
  weights: weights.optional(),
  /** The day it was spent, when not today. */
  spentOn: spentOn.optional(),
});

/**
 * A change to an expense: only the fields given change. `shares`, `weights` and `parts` replace
 * what it had; `parts: []` drops its parts, `weights: {}` its weights. New `shares` without
 * `weights` keep the weights of those still in.
 */
const editExpense = z.object({
  description: z.string().trim().min(1).max(80).optional(),
  amountAgorot: agorot.optional(),
  paidBy: z.uuid().optional(),
  shares: z.array(z.uuid()).min(1).max(100).optional(),
  parts: z.array(expensePart).max(MAX_EXPENSE_PARTS).optional(),
  weights: weights.optional(),
  spentOn: spentOn.optional(),
});

const tripParam = z.object({ tripId: z.uuid() });
const expenseParam = z.object({ tripId: z.uuid(), expenseId: z.uuid() });
const paymentParam = z.object({ tripId: z.uuid(), paymentId: z.uuid() });

/** Editing or deleting an expense or its receipt: whoever added it, whoever paid, or an organizer. */
export function assertMayChange(
  expense: typeof expenses.$inferSelect,
  member: typeof tripMembers.$inferSelect,
) {
  const me = member.userId;
  if (expense.createdBy !== me && expense.paidBy !== me && member.role !== 'organizer') {
    throw fail(403, 'Only who added or paid it, or an organizer');
  }
}

/** A create may only answer with a row that this user added to this trip. */
function assertMine(row: { tripId: string; createdBy: string | null }, tripId: string, me: string) {
  if (row.tripId !== tripId || row.createdBy !== me) throw fail(409, 'Id already used');
}

/**
 * The expense an earlier send of this create added, answered as it is now: it wins over what this
 * one says. Undefined: none yet. One that was deleted since isn't added back.
 */
async function sentExpense(tx: Tx, tripId: string, me: string, id: string) {
  const expense = await findExpenseById(tx, id);
  if (!expense) {
    const logged = await activityAbout(tx, tripId, [id], []);
    if (logged.length > 0) throw fail(410, 'The expense was deleted');
    return undefined;
  }
  assertMine(expense, tripId, me);
  const { shares, itemIds, itemCount, parts, weights } = await expenseSplit(tx, id);
  return toExpense(expense, shares, itemIds, itemCount, parts, weights);
}

/** The same for a payment. */
async function sentPayment(tx: Tx, tripId: string, me: string, id: string) {
  const payment = await findPaymentById(tx, id);
  if (!payment) {
    const logged = await activityAbout(tx, tripId, [], [id]);
    if (logged.length > 0) throw fail(410, 'The payment was deleted');
    return undefined;
  }
  assertMine(payment, tripId, me);
  return toPayment(payment);
}

/** Expenses and settle-up payments. Balances and suggested transfers come with the trip data. */
export const moneyRoutes = (auth: Auth, db: Db, receipts: ReceiptStore) =>
  new Hono()
    .use(requireUser(auth))

    .post(
      '/:tripId/expenses',
      validate('param', tripParam),
      validate('json', addExpense),
      async (c) => {
        const { tripId } = c.req.valid('param');
        const {
          id,
          shares: shareIds,
          paidBy = c.var.user.id,
          itemId,
          parts: partsIn = [],
          weights: weightsIn = {},
          ...input
        } = c.req.valid('json');
        const me = c.var.user.id;
        const shares = [...new Set(shareIds)];
        const parts = partsIn.map((p) => ({ ...p, shares: [...new Set(p.shares)] }));
        assertWeightsFit(weightsIn, shares);
        assertPartsFit(parts, input.amountAgorot);
        const expense = await transactCreate(db, async (tx) => {
          await requireMember(tx, tripId, me, { lock: true });
          // Before the checks below, which a repeat could fail: its own item is bought by now.
          const sent = id && (await sentExpense(tx, tripId, me, id));
          if (sent) return sent;
          const active = await activeUserIds(tx, tripId);
          if (!active.has(paidBy)) throw fail(400, 'paidBy is not an active member');
          if (![...shares, ...parts.flatMap((p) => p.shares)].every((id) => active.has(id))) {
            throw fail(400, 'Every share must be an active member');
          }
          if (itemId) {
            // Locked, so two purchases of one item can't both go through.
            const item = await findItem(tx, tripId, itemId, { lock: true });
            if (item?.list !== 'buy') throw fail(400, 'itemId is not on the buy list');
            if (await findPurchase(tx, itemId)) throw fail(409, 'Already bought');
          }
          const created = await insertExpense(
            tx,
            { ...input, id, tripId, paidBy, createdBy: me },
            shares,
            itemId ? [itemId] : [],
            parts,
            weightsIn,
          );
          await logActivity(tx, tripId, me, 'expense_added', {
            expenseId: created.id,
            description: created.description,
            amountAgorot: created.amountAgorot,
          });
          return toExpense(created, shares, itemId ? [itemId] : [], undefined, parts, weightsIn);
        });
        return c.json(expense, 201);
      },
    )

    // Fixes an expense in place, by whoever may delete it. Its receipt and the items it covers
    // stay. Someone who left the trip can stay its payer or keep sharing it, but isn't added.
    .patch(
      '/:tripId/expenses/:expenseId',
      validate('param', expenseParam),
      validate('json', editExpense),
      async (c) => {
        const { tripId, expenseId } = c.req.valid('param');
        const {
          shares: shareIds,
          parts: partsIn,
          weights: weightsIn,
          ...values
        } = c.req.valid('json');
        const me = c.var.user.id;
        const shares = shareIds && [...new Set(shareIds)];
        const parts = partsIn?.map((p) => ({ ...p, shares: [...new Set(p.shares)] }));
        const result = await transact(db, async (tx) => {
          const member = await requireMember(tx, tripId, me, { lock: true });
          const expense = await findExpense(tx, tripId, expenseId, { lock: true });
          assertMayChange(expense, member);
          const before = await expenseSplit(tx, expenseId);
          const active = await activeUserIds(tx, tripId);
          if (values.paidBy && values.paidBy !== expense.paidBy && !active.has(values.paidBy)) {
            throw fail(400, 'paidBy is not an active member');
          }
          const had = new Set([...before.shares, ...before.parts.flatMap((p) => p.shares)]);
          const added = [...(shares ?? []), ...(parts ?? []).flatMap((p) => p.shares)];
          if (!added.every((id) => active.has(id) || had.has(id))) {
            throw fail(400, 'Every share must be an active member');
          }
          const amountAgorot = values.amountAgorot ?? expense.amountAgorot;
          assertPartsFit(parts ?? before.parts, amountAgorot);
          const nextShares = shares ?? before.shares;
          const nextWeights =
            weightsIn ??
            Object.fromEntries(
              Object.entries(before.weights).filter(([id]) => nextShares.includes(id)),
            );
          assertWeightsFit(nextWeights, nextShares);
          // Weights live on the share rows: a change to either rewrites them.
          const rewrite = shares !== undefined || weightsIn !== undefined;

          const changes = expenseChanges(
            { ...expense, ...before },
            {
              description: values.description ?? expense.description,
              amountAgorot,
              paidBy: values.paidBy ?? expense.paidBy,
              spentOn: values.spentOn ?? expense.spentOn,
              shares: nextShares,
              weights: nextWeights,
              parts: parts ?? before.parts,
            },
          );
          const updated = await updateExpense(tx, expenseId, values, {
            shares: rewrite ? nextShares : undefined,
            weights: nextWeights,
            parts,
          });
          // A save may send fields as they were (older builds send all of them): one that changes
          // nothing isn't an edit. It is still written, because the parts' labels may differ.
          if (Object.values(changes).some(Boolean)) {
            await logActivity(tx, tripId, me, 'expense_edited', {
              expenseId,
              description: updated.description,
              fromAgorot: expense.amountAgorot,
              amountAgorot,
              payerChanged: changes.payer,
              splitChanged: changes.split,
              detailsChanged: changes.details,
            });
          }
          return toExpense(
            updated,
            nextShares,
            before.itemIds,
            before.itemCount,
            parts ?? before.parts,
            nextWeights,
          );
        });
        return c.json(result);
      },
    )

    // By whoever added it, whoever paid, or an organizer.
    .delete('/:tripId/expenses/:expenseId', validate('param', expenseParam), async (c) => {
      const { tripId, expenseId } = c.req.valid('param');
      const me = c.var.user.id;
      const { receiptPath } = await transact(db, async (tx) => {
        const member = await requireMember(tx, tripId, me, { lock: true });
        const expense = await findExpense(tx, tripId, expenseId, { lock: true });
        assertMayChange(expense, member);
        await deleteExpense(tx, expenseId);
        await logActivity(tx, tripId, me, 'expense_deleted', {
          expenseId,
          description: expense.description,
          amountAgorot: expense.amountAgorot,
        });
        return expense;
      });
      // After the commit, best effort: an orphaned photo is unreachable, not exposed.
      if (receiptPath) await deleteReceipt(receipts, receiptPath);
      return c.body(null, 204);
    })

    // Someone paid someone back. Anyone in the trip records it, for any two people in it, and it
    // counts at once: nobody confirms it. The counterparties can be former members: removal
    // leaves their balance to settle, and they can't record it themselves.
    .post(
      '/:tripId/payments',
      validate('param', tripParam),
      validate(
        'json',
        z.object({
          id: clientId,
          toUser: z.uuid(),
          amountAgorot: agorot,
          fromUser: z.uuid().optional(),
        }),
      ),
      async (c) => {
        const { tripId } = c.req.valid('param');
        const me = c.var.user.id;
        const { id, toUser, amountAgorot, fromUser = me } = c.req.valid('json');
        if (toUser === fromUser) throw fail(400, 'Cannot pay yourself');
        const payment = await transactCreate(db, async (tx) => {
          await requireMember(tx, tripId, me, { lock: true });
          const sent = id && (await sentPayment(tx, tripId, me, id));
          if (sent) return sent;
          for (const userId of [fromUser, toUser]) {
            const member = await findMember(tx, tripId, userId);
            if (member?.status !== 'active' && member?.status !== 'removed') {
              throw fail(400, 'Not a member of the trip');
            }
          }
          const created = await insertPayment(tx, {
            id,
            tripId,
            fromUser,
            toUser,
            amountAgorot,
            status: 'confirmed',
            confirmedAt: new Date(),
            createdBy: me,
          });
          await logActivity(
            tx,
            tripId,
            me,
            'payment_marked',
            { paymentId: created.id, amountAgorot },
            { fromUser, toUser },
          );
          return toPayment(created);
        });
        return c.json(payment, 201);
      },
    )

    // Payments no longer wait for the receiver, but Android builds from before still offer
    // "קיבלתי את הכסף" on payments made back then. Answer as if confirmed, so the tap works.
    .post('/:tripId/payments/:paymentId/confirm', validate('param', paymentParam), async (c) => {
      const { tripId, paymentId } = c.req.valid('param');
      await transact(db, async (tx) => {
        await requireMember(tx, tripId, c.var.user.id);
        await lockPayment(tx, tripId, paymentId);
      });
      return c.json({ id: paymentId, status: 'confirmed' as const });
    })

    // A payment recorded by mistake: by whoever recorded it, either side of it, or an organizer.
    .delete('/:tripId/payments/:paymentId', validate('param', paymentParam), async (c) => {
      const { tripId, paymentId } = c.req.valid('param');
      const me = c.var.user.id;
      await transact(db, async (tx) => {
        const member = await requireMember(tx, tripId, me, { lock: true });
        const payment = toPayment(await lockPayment(tx, tripId, paymentId));
        const involved = [payment.createdBy, payment.fromUser, payment.toUser].includes(me);
        if (!involved && member.role !== 'organizer') {
          throw fail(403, 'Only who recorded it, its payer or receiver, or an organizer');
        }
        await deletePayment(tx, paymentId);
        await logActivity(
          tx,
          tripId,
          me,
          'payment_deleted',
          { paymentId, amountAgorot: payment.amountAgorot },
          { fromUser: payment.fromUser, toUser: payment.toUser },
        );
      });
      return c.body(null, 204);
    });
