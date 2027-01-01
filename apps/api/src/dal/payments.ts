import { and, eq, inArray } from 'drizzle-orm';

import { fail } from '../access';
import { payments } from '../db/schema';
import type { Executor, Tx } from '../db/tx';

export async function insertPayment(tx: Executor, values: typeof payments.$inferInsert) {
  const [payment] = await tx.insert(payments).values(values).returning();
  return payment!;
}

export async function lockPayment(tx: Tx, tripId: string, paymentId: string) {
  const [payment] = await tx
    .select()
    .from(payments)
    .where(and(eq(payments.id, paymentId), eq(payments.tripId, tripId)))
    .for('update');
  if (!payment) throw fail(404, 'Payment not found');
  return payment;
}

/** The payment of this id in any trip, locked: what a create sent again looks for. */
export async function findPaymentById(tx: Tx, paymentId: string) {
  const [payment] = await tx
    .select()
    .from(payments)
    .where(eq(payments.id, paymentId))
    .for('update');
  return payment;
}

/** The two sides of those of the trip's payments that still exist. */
export const paymentPeople = (tx: Executor, tripId: string, ids: string[]) =>
  tx
    .select({ id: payments.id, fromUser: payments.fromUser, toUser: payments.toUser })
    .from(payments)
    .where(and(eq(payments.tripId, tripId), inArray(payments.id, ids)));

export const deletePayment = (tx: Executor, paymentId: string) =>
  tx.delete(payments).where(eq(payments.id, paymentId));
