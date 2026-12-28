import type { ExpensePart } from '@yallist/domain';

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

/**
 * What the person changed in the expense form, to save just that. `opened` is what the form first
 * held, not the expense as it is now: a refetch meanwhile must not make untouched fields count as
 * changes and write the old values back. The amount and its split depend on each other, so they're
 * sent all together or not at all.
 */
export function expenseChanges(opened: ExpenseValues, now: ExpenseValues): ExpenseChanges {
  const description = now.description.trim();
  return {
    ...(description !== opened.description.trim() && { description }),
    ...(now.paidBy !== opened.paidBy && { paidBy: now.paidBy }),
    ...(now.spentOn !== opened.spentOn && { spentOn: now.spentOn }),
    ...(moneyChanged(opened, now) && {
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
