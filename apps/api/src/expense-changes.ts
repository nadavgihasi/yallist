import { owedShares, type ExpensePart } from '@yallist/domain';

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
      part.amountAgorot === b[i]!.amountAgorot && people(part.shares) === people(b[i]!.shares),
  );

/** Whether everyone owes the same for both. */
function sameOwed(a: Expense, b: Expense) {
  const [owedA, owedB] = [owedShares(a), owedShares(b)];
  return [...owedA.keys(), ...owedB.keys()].every(
    (id) => (owedA.get(id) ?? 0) === (owedB.get(id) ?? 0),
  );
}

/**
 * What an edit changed, as money history says it: the amount, who paid, how it is split, or its
 * name or date. For the same amount, the split is what each person owes: the app's form builds the
 * parts again on every save, each labelled as whoever saves sees that person, so the parts alone
 * can differ when nothing did.
 */
export function expenseChanges(before: Expense, after: Expense) {
  return {
    amount: before.amountAgorot !== after.amountAgorot,
    payer: before.paidBy !== after.paidBy,
    split:
      before.amountAgorot === after.amountAgorot
        ? !sameOwed(before, after)
        : people(before.shares) !== people(after.shares) ||
          !sameWeights(before.weights, after.weights) ||
          !sameParts(before.parts, after.parts),
    details: before.description !== after.description || before.spentOn !== after.spentOn,
  };
}
