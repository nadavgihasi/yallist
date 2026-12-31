import { linkedExpense, parseShekel } from '@yallist/domain';

import type { MoneyDraft } from '@/state/moneyDrafts';
import type { TripData } from '@/state/types';

import { sameExpense, sameMoney, savedValues } from './expenseChanges';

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
 * lost. One corrected since isn't: its first version is there, and the correction still has to be
 * sent. Nor is an edit, ever: a refused one can still show in the trip, put back by the rollback of
 * a later change. Sending it again is harmless. `expense` is the row it made or edited, if any.
 */
export function arrived(draft: MoneyDraft, data: Rows) {
  if (draft.kind === 'payment') {
    const { id, from, to, amount } = draft;
    return {
      arrived: data.payments.some(
        (p) =>
          p.id === id &&
          p.fromUser === from &&
          p.toUser === to &&
          p.amountAgorot === parseShekel(amount),
      ),
    };
  }
  if (draft.kind === 'expense') {
    const expense = data.expenses.find((e) => e.id === (draft.expenseId ?? draft.id));
    const added = !draft.expenseId && !!expense;
    return { arrived: added && sameExpense(expense, draft.values), expense };
  }
  const expense = runExpense(draft, data);
  return { arrived: !!expense && sameMoney(savedValues(expense), draft.values), expense };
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
