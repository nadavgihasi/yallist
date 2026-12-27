import { z } from 'zod';

import { runDescription } from './dal/runs';

/** An activity row, as money history reads it. */
export interface MoneyRow {
  id: string;
  actor: string | null;
  type: string;
  payload: unknown;
  fromUser: string | null;
  toUser: string | null;
  createdAt: Date;
}

interface Base {
  id: string;
  at: string;
  actorId: string | null;
  amountAgorot: number | null;
  /** The expense or payment is still there to open. */
  exists: boolean;
}

type ExpenseBase = Base & { expenseId: string | null; name: string | null };

export type MoneyEntry =
  | (ExpenseBase & { kind: 'expense_added' | 'expense_deleted' })
  | (ExpenseBase & {
      kind: 'expense_edited';
      fromAgorot: number | null;
      /** Null: an edit logged before what changed was. */
      changed: { payer: boolean; split: boolean; details: boolean } | null;
    })
  | (Base & {
      kind: 'payment_added' | 'payment_deleted';
      paymentId: string | null;
      fromUser: string | null;
      toUser: string | null;
    });

/** What the rows refer to, as it is now. */
export interface Lookups {
  /** Everyone with a membership of the trip: the app has their names. */
  members: ReadonlySet<string>;
  /** Existing expenses' names, by id. */
  expenses: ReadonlyMap<string, string>;
  /** Existing payments' two sides, by id. */
  payments: ReadonlyMap<string, { fromUser: string; toUser: string }>;
  /** Other entries about what the rows can't name by themselves, oldest first. */
  about?: MoneyRow[];
}

// Old payloads lack fields: a missing or unreadable one is null, never an error.
const orNull = <T extends z.ZodType>(schema: T) => schema.nullable().catch(null);

const payloadSchema = z
  .object({
    expenseId: orNull(z.uuid()),
    paymentId: orNull(z.uuid()),
    description: orNull(z.string().min(1)),
    count: orNull(z.int().min(1)),
    amountAgorot: orNull(z.int()),
    fromAgorot: orNull(z.int()),
    fromUser: orNull(z.uuid()),
    toUser: orNull(z.uuid()),
    payerChanged: orNull(z.boolean()),
    splitChanged: orNull(z.boolean()),
    detailsChanged: orNull(z.boolean()),
  })
  .partial();

export const readPayload = (payload: unknown) => payloadSchema.catch({}).parse(payload);

/** The name the entry itself holds; a shopping run's is exact when rebuilt from its item count. */
function ownName(row: MoneyRow) {
  const { description, count } = readPayload(row.payload);
  if (description) return description;
  return row.type === 'shopping_finished' && count ? runDescription(count) : null;
}

/** The payment's two sides as the entry itself has them. */
function ownPeople(row: MoneyRow) {
  if (row.fromUser || row.toUser) return { fromUser: row.fromUser, toUser: row.toUser };
  const { fromUser, toUser } = readPayload(row.payload);
  // Before payments could be recorded for others, only the payer logged one, without `fromUser`.
  return toUser ? { fromUser: fromUser ?? row.actor, toUser } : null;
}

function toEntry(row: MoneyRow, lookups: Lookups): MoneyEntry {
  const { members, expenses, payments, about = [] } = lookups;
  const payload = readPayload(row.payload);
  const member = (id: string | null | undefined) => (id && members.has(id) ? id : null);
  const base = {
    id: row.id,
    at: row.createdAt.toISOString(),
    actorId: member(row.actor),
    amountAgorot: payload.amountAgorot ?? null,
  };

  if (row.type === 'payment_marked' || row.type === 'payment_deleted') {
    const paymentId = payload.paymentId ?? null;
    const current = paymentId ? payments.get(paymentId) : undefined;
    // The oldest deletions logged only the id: the rest is in the entry that recorded it.
    const recorded =
      paymentId === null
        ? undefined
        : about.find(
            (r) => r.type === 'payment_marked' && readPayload(r.payload).paymentId === paymentId,
          );
    const sides =
      row.fromUser || row.toUser
        ? ownPeople(row)
        : (current ?? ownPeople(row) ?? (recorded && ownPeople(recorded)));
    return {
      ...base,
      amountAgorot:
        base.amountAgorot ?? (recorded && readPayload(recorded.payload).amountAgorot) ?? null,
      kind: row.type === 'payment_marked' ? 'payment_added' : 'payment_deleted',
      exists: current !== undefined,
      paymentId,
      fromUser: member(sides?.fromUser),
      toUser: member(sides?.toUser),
    };
  }

  const expenseId = payload.expenseId ?? null;
  const current = expenseId ? expenses.get(expenseId) : undefined;
  const earliest = () =>
    about
      .filter((r) => expenseId && readPayload(r.payload).expenseId === expenseId)
      .map(ownName)
      .find((name) => name !== null);
  const expense = {
    ...base,
    exists: current !== undefined,
    expenseId,
    name: ownName(row) ?? current ?? earliest() ?? null,
  };
  if (row.type !== 'expense_edited') {
    return {
      ...expense,
      kind: row.type === 'expense_deleted' ? 'expense_deleted' : 'expense_added',
    };
  }
  const { payerChanged, splitChanged, detailsChanged } = payload;
  return {
    ...expense,
    kind: 'expense_edited',
    fromAgorot: payload.fromAgorot ?? null,
    changed:
      typeof payerChanged === 'boolean' &&
      typeof splitChanged === 'boolean' &&
      typeof detailsChanged === 'boolean'
        ? { payer: payerChanged, split: splitChanged, details: detailsChanged }
        : null,
  };
}

/** The activity rows as money history shows them, in the same order. */
export const toMoneyEntries = (rows: MoneyRow[], lookups: Lookups) =>
  rows.map((row) => toEntry(row, lookups));

/** Where a page ended: the last row's `created_at` as Postgres writes it, and its id. */
export const toCursor = (row: { createdAtText: string; id: string }) =>
  Buffer.from(JSON.stringify([row.createdAtText, row.id])).toString('base64url');

/** Postgres has no year 0. */
const TIMESTAMP =
  /^(?!0000)(\d{4}-\d{2}-\d{2}) (\d{2}:\d{2}:\d{2}(?:\.\d{1,6})?)[+-](?:0\d|1[0-5])(?::[0-5]\d){0,2}$/;

const cursorSchema = z.tuple([
  z.string().refine((text) => {
    const [, date, time] = TIMESTAMP.exec(text) ?? [];
    // A real day and time, so that a made-up cursor is a 400 and not the database's error.
    return z.iso.datetime().safeParse(`${date}T${time}Z`).success;
  }),
  z.uuid(),
]);

/** The cursor's row, or null if it isn't one of ours. */
export function fromCursor(cursor: string) {
  try {
    const [createdAtText, id] = cursorSchema.parse(
      JSON.parse(Buffer.from(cursor, 'base64url').toString()),
    );
    return { createdAtText, id };
  } catch {
    return null;
  }
}
