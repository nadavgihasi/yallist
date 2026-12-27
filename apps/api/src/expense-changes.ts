import type { ExpensePart } from '@yallist/domain';

interface Expense {
  description: string;
  amountAgorot: number;
  paidBy: string;
  spentOn: string | null;
  shares: string[];
  weights: Record<string, number>;
  parts: ExpensePart[];
}

/** Who shares: a set, whatever order the client sent. */
const people = (ids: string[]) => [...ids].sort().join();

/** A missing weight is 1, so compare person by person. */
const sameWeights = (a: Expense['weights'], b: Expense['weights']) =>
  Object.keys({ ...a, ...b }).every((id) => (a[id] ?? 1) === (b[id] ?? 1));

const sameParts = (a: ExpensePart[], b: ExpensePart[]) =>
  a.length === b.length &&
  a.every(
    (part, i) =>
      part.label === b[i]!.label &&
      part.amountAgorot === b[i]!.amountAgorot &&
      people(part.shares) === people(b[i]!.shares),
  );

/**
 * What an edit changed, as money history says it: the amount, who paid, how it is split, or its
 * name or date.
 */
export function expenseChanges(before: Expense, after: Expense) {
  return {
    amount: before.amountAgorot !== after.amountAgorot,
    payer: before.paidBy !== after.paidBy,
    split:
      people(before.shares) !== people(after.shares) ||
      !sameWeights(before.weights, after.weights) ||
      !sameParts(before.parts, after.parts),
    details: before.description !== after.description || before.spentOn !== after.spentOn,
  };
}
