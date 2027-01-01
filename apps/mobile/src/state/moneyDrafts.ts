import type { ExpenseValues } from '@/features/trip/expenseChanges';
import type { SplitChoice } from '@/features/trip/peopleSplit';
import type { PartDraft } from '@/features/trip/runSplit';

import type { ExpenseChanges } from './reducer';

/**
 * What was typed into a money form, kept until the API takes it: the sheet closes at once, and a
 * refusal must not lose it. In memory only, like the changes that wait for a connection.
 */
interface Draft {
  /** For a new expense or payment also its row's id, so sending it again never records it twice. */
  id: string;
  tripId: string;
  /** The API didn't take it; until then it's on its way. */
  refused: boolean;
}

export interface ExpenseDraft extends Draft {
  kind: 'expense';
  /** The expense it edits, and what its form first held (`expenseChanges`). */
  expenseId?: string;
  opened?: ExpenseValues;
  /** What an edit sent, over all its tries: the API may have any of it. */
  changes?: ExpenseChanges;
  /** What was sent, to tell whether it arrived after all. */
  values: ExpenseValues;
  carId?: string;
  amount: string;
  what: string;
  payer: string;
  day: string;
  shares: string[];
  amounts: Record<string, string>;
  choice: SplitChoice;
  itemId?: string;
  receipt?: string;
}

export interface PaymentDraft extends Draft {
  kind: 'payment';
  from: string;
  to: string;
  amount: string;
}

export interface RunDraft extends Draft {
  kind: 'run';
  runId: string;
  shopper: string;
  /** What was in the cart, to find the expense it may have made after all. */
  itemIds: string[];
  amount: string;
  shares: string[];
  /** As in `ExpenseDraft`. */
  values: ExpenseValues;
  parts: PartDraft[];
  choice: SplitChoice;
  receipt?: string;
}

export type MoneyDraft = ExpenseDraft | PaymentDraft | RunDraft;

// A new array on every change: `useSyncExternalStore` compares by identity.
let drafts: readonly MoneyDraft[] = [];
const listeners = new Set<() => void>();

function set(next: readonly MoneyDraft[]) {
  drafts = next;
  listeners.forEach((l) => l());
}

export const subscribeDrafts = (listener: () => void) => {
  listeners.add(listener);
  return () => void listeners.delete(listener);
};

export const allDrafts = () => drafts;

export const findDraft = (id: string | undefined) => drafts.find((d) => d.id === id);

/**
 * Whether the expense or payment `id`, or an edit of it, is still on its way to the API. It can't be
 * changed or deleted meanwhile: refused, each change comes back as a draft of its own, and the money
 * could be recorded once for each.
 */
export const isOnItsWay = (id: string) =>
  drafts.some((d) => !d.refused && (d.id === id || (d.kind === 'expense' && d.expenseId === id)));

/** Keeps `draft`, newest first, in place of the one it was reopened from. */
export const keepDraft = (draft: MoneyDraft) =>
  set([draft, ...drafts.filter((d) => d.id !== draft.id)]);

export const dropDraft = (id: string) => set(drafts.filter((d) => d.id !== id));

/** The API refused it. `newId`: the id is spent, as that very row was added and then deleted. */
export const refuseDraft = (id: string, newId = id) =>
  set(drafts.map((d) => (d.id === id ? { ...d, id: newId, refused: true } : d)));

/** Another person's money must never show: on signing in and out. */
export const clearDrafts = () => set([]);
