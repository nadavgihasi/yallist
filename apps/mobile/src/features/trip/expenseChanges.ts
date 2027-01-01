import { owedShares, type Expense, type ExpensePart } from '@yallist/domain';

import { spentDay } from '@/lib/dates';
import type { ExpenseChanges } from '@/state/reducer';

/** What the expense form holds, as it would save it. */
export interface ExpenseValues {
  description: string;
  paidBy: string;
  spentOn: string;
  /** Missing only while the form can't be saved. */
  amountAgorot?: number;
  shares: string[];
  parts: ExpensePart[];
  weights: Record<string, number>;
  /** By amount, what each person pays; absent when split equally or by weight. */
  owed?: ReadonlyMap<string, number>;
}

/** A saved expense as its form would hold it. */
export const savedValues = (expense: Expense): ExpenseValues => ({
  description: expense.description,
  paidBy: expense.paidBy,
  spentOn: spentDay(expense),
  amountAgorot: expense.amountAgorot,
  shares: expense.shares,
  parts: expense.parts ?? [],
  weights: expense.weights ?? {},
  ...(expense.parts?.length && { owed: owedShares(expense) }),
});

/**
 * Whether everyone pays the same in both, however each is split: an amount for one person alone
 * is saved as an equal split.
 */
export function sameMoney(a: ExpenseValues, b: ExpenseValues) {
  const owed = ({ amountAgorot = 0, ...v }: ExpenseValues) =>
    new Map([...(v.owed ?? owedShares({ ...v, amountAgorot }))].filter(([, agorot]) => agorot > 0));
  return a.amountAgorot === b.amountAgorot && sameEntries(owed(a), owed(b));
}

/** Whether the API has the expense as the form sent it: it keeps the first of two requests. */
export function sameExpense(saved: Expense, sent: ExpenseValues) {
  const has = savedValues(saved);
  return (
    has.description === sent.description.trim() &&
    has.paidBy === sent.paidBy &&
    has.spentOn === sent.spentOn &&
    sameMoney(has, sent)
  );
}

/**
 * What the person changed in the expense form, to save just that. `opened` is what the form first
 * held, not the expense as it is now: a refetch meanwhile must not make untouched fields count as
 * changes and write the old values back. The amount and its split depend on each other, so they're
 * sent all together or not at all. `tried` is what a refused edit sent: only its answer may have
 * got lost, so those fields go again, even back at what they were.
 */
export function expenseChanges(
  opened: ExpenseValues,
  now: ExpenseValues,
  tried: ExpenseChanges = {},
): ExpenseChanges {
  const description = now.description.trim();
  return {
    ...(('description' in tried || description !== opened.description.trim()) && { description }),
    ...(('paidBy' in tried || now.paidBy !== opened.paidBy) && { paidBy: now.paidBy }),
    ...(('spentOn' in tried || now.spentOn !== opened.spentOn) && { spentOn: now.spentOn }),
    ...(('amountAgorot' in tried || moneyChanged(opened, now)) && {
      amountAgorot: now.amountAgorot,
      shares: now.shares,
      parts: now.parts,
      weights: now.weights,
    }),
  };
}

/**
 * Whether anyone would pay differently. By amount that's who owes what: the parts' labels and who
 * takes the rest come from names and the member order, which a refetch can change.
 */
function moneyChanged(a: ExpenseValues, b: ExpenseValues) {
  if (a.amountAgorot !== b.amountAgorot) return true;
  if (a.owed || b.owed) return !a.owed || !b.owed || !sameEntries(a.owed, b.owed);
  const weighted = (v: ExpenseValues) =>
    new Map(v.shares.map((id) => [id, v.weights[id] ?? 1] as const));
  return !sameEntries(weighted(a), weighted(b));
}

const sameEntries = (a: ReadonlyMap<string, number>, b: ReadonlyMap<string, number>) =>
  a.size === b.size && [...a].every(([key, value]) => b.get(key) === value);
