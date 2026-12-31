import { linkedExpense, parseShekel, type Expense } from '@yallist/domain';

import type { MoneyDraft } from '@/state/moneyDrafts';
import type { TripData } from '@/state/types';

type Rows = Pick<TripData, 'expenses' | 'payments' | 'runs'>;

/** The expense that a run's draft made after all, though its answer never came. */
const runExpense = (draft: MoneyDraft & { kind: 'run' }, data: Rows) =>
  data.runs.some((r) => r.id === draft.runId)
    ? undefined
    : draft.itemIds
        .map((id) => linkedExpense(id, data.expenses))
        .find((e) => e?.paidBy === draft.shopper);

/**
 * Whether a refused draft is in the trip as it was typed: the API took it, and only its answer got
 * lost. `expense` is the row it made, if it makes one.
 */
export function arrived(draft: MoneyDraft, data: Rows) {
  if (draft.kind === 'payment') return { arrived: data.payments.some((p) => p.id === draft.id) };
  if (draft.kind === 'expense') {
    const expense = draft.expenseId ? undefined : data.expenses.find((e) => e.id === draft.id);
    return { arrived: !!expense, expense };
  }
  const expense = runExpense(draft, data);
  return { arrived: expense?.amountAgorot === parseShekel(draft.amount), expense };
}

/** The form that `draft` goes back to, by what's still there of what it was about. */
export function draftForm(
  draft: MoneyDraft,
  data: Rows,
): { form: 'payment' | 'run' | 'new' } | { form: 'edit'; expenseId: string } {
  if (draft.kind === 'payment') return { form: 'payment' };
  if (draft.kind === 'expense') {
    // Deleted meanwhile: what was typed can still be saved, as a new one.
    const { expenseId } = draft;
    return expenseId && data.expenses.some((e) => e.id === expenseId)
      ? { form: 'edit', expenseId }
      : { form: 'new' };
  }
  if (data.runs.some((r) => r.id === draft.runId)) return { form: 'run' };
  const expense = runExpense(draft, data);
  return expense ? { form: 'edit', expenseId: expense.id } : { form: 'new' };
}

/** Whether the row the API answered with is what was sent: it keeps the first of two requests. */
export const sameExpense = (
  saved: Pick<Expense, 'description' | 'amountAgorot' | 'paidBy' | 'shares'>,
  sent: Pick<Expense, 'description' | 'amountAgorot' | 'paidBy' | 'shares'>,
) =>
  saved.description === sent.description &&
  saved.amountAgorot === sent.amountAgorot &&
  saved.paidBy === sent.paidBy &&
  [...saved.shares].sort().join() === [...sent.shares].sort().join();
