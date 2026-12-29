import {
  linkedExpense,
  purchasedCount,
  type Category,
  type Expense,
  type Item,
} from '@yallist/domain';

/** One shop on the buy list: a purchase of several items, under one row. */
export interface Receipt {
  expense: Expense;
  /** How many items it covered, those deleted since included. */
  count: number;
  /** Those the list's filter shows, by category and then position. */
  items: Item[];
  deleted: number;
  /** Only one somebody wrote: the run's own says just the count, which the row already does. */
  description?: string;
}

/** `runDescription` in `apps/api/src/dal/runs.ts`, which this has to keep matching. */
const RUN_DESCRIPTION = /^קניות · (פריט אחד|\d+ פריטים)$/;

/** A shopping run's purchase, also once only one of its items is left: its amount is the run's. */
export const isRunPurchase = (expense: Expense) => purchasedCount(expense) > 1;

/** The newest first; an expense the app just made has no `createdAt`, but is last in the list. */
function newestFirst(expenses: readonly Expense[]) {
  return (a: Receipt, b: Receipt) =>
    a.expense.createdAt && b.expense.createdAt
      ? b.expense.createdAt.localeCompare(a.expense.createdAt)
      : expenses.indexOf(b.expense) - expenses.indexOf(a.expense);
}

/**
 * The buy list's runs: a row for each with something to show, and every item that goes under one
 * (`folded`), shown or not, to leave out of its category.
 */
export function foldPurchases(
  items: readonly Item[],
  visible: ReadonlySet<string>,
  categories: readonly Category[],
  expenses: readonly Expense[],
): { receipts: Receipt[]; folded: Set<string> } {
  const runs = new Map<Expense, Item[]>();
  const folded = new Set<string>();
  // By item, not by the expenses' `itemIds`, so each shows under one purchase.
  for (const item of items) {
    const expense = linkedExpense(item.id, expenses);
    if (!expense || !isRunPurchase(expense)) continue;
    folded.add(item.id);
    const run = runs.get(expense);
    if (run) run.push(item);
    else runs.set(expense, [item]);
  }

  const places = new Map(
    [...categories].sort((a, b) => a.position - b.position).map((c, place) => [c.id, place]),
  );
  const placeOf = (item: Item) => places.get(item.categoryId ?? '') ?? places.size;
  const receipts = [...runs].flatMap(([expense, live]) => {
    const shown = live
      .filter((i) => visible.has(i.id))
      .sort(
        (a, b) => placeOf(a) - placeOf(b) || a.position - b.position || a.id.localeCompare(b.id),
      );
    if (shown.length === 0) return [];
    const count = purchasedCount(expense);
    const { description } = expense;
    return [
      {
        expense,
        count,
        items: shown,
        // Against all the live ones: what a filter hides wasn't deleted.
        deleted: count - live.length,
        description: RUN_DESCRIPTION.test(description) ? undefined : description,
      },
    ];
  });
  return { receipts: receipts.sort(newestFirst(expenses)), folded };
}
