import { linkedExpense, parseShekel, type Expense } from '@yallist/domain';

import type { ExpenseDraft, MoneyDraft, RunDraft } from '@/state/moneyDrafts';
import type { TripData } from '@/state/types';

import { amountsOf, sharesOf } from './amountSplit';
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

/**
 * What the expense form holds for a run that is over: the split as it was last corrected, not the
 * one that `made`, the expense it made if any, was saved with.
 */
export function runAsExpense(
  { amount, shopper, values, choice }: Pick<RunDraft, 'amount' | 'shopper' | 'values' | 'choice'>,
  made?: Expense,
): Pick<ExpenseDraft, 'amount' | 'what' | 'payer' | 'day' | 'shares' | 'amounts' | 'choice'> {
  const split = { ...values, amountAgorot: values.amountAgorot ?? 0 };
  const byAmount = values.parts.length > 0;
  const row = made ? savedValues(made) : values;
  return {
    amount,
    what: row.description,
    payer: made?.paidBy ?? shopper,
    day: row.spentOn,
    shares: sharesOf(split),
    amounts: byAmount ? amountsOf(split) : {},
    choice: byAmount ? { mode: 'parts' } : choice,
  };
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
