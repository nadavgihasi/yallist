import type { Category, Expense, Item } from '@yallist/domain';
import { describe, expect, it } from 'vitest';

import { foldPurchases, isRunPurchase } from './receipts';

const item = (id: string, over: Partial<Item> = {}): Item => ({
  id,
  list: 'buy',
  position: 0,
  name: id,
  kind: 'single',
  quantityNeeded: 1,
  ...over,
});
const expense = (id: string, itemIds: string[], over: Partial<Expense> = {}): Expense => ({
  id,
  itemIds,
  itemCount: itemIds.length,
  description: `קניות · ${itemIds.length} פריטים`,
  amountAgorot: 64000,
  paidBy: 'me',
  shares: ['me'],
  ...over,
});
const category = (id: string, position: number): Category => ({
  id,
  list: 'buy',
  name: id,
  position,
});

const categories = [category('drinks', 1), category('meat', 0)];
const items = [
  item('loose', { position: 0 }),
  item('water', { categoryId: 'drinks', position: 0 }),
  item('pita', { categoryId: 'meat', position: 1 }),
  item('steak', { categoryId: 'meat', position: 0 }),
];
const all = new Set(items.map((i) => i.id));
const fold = (expenses: Expense[], visible: ReadonlySet<string> = all, list = items) =>
  foldPurchases(list, visible, categories, expenses);
const ids = (list: readonly { id: string }[]) => list.map((i) => i.id);

describe('isRunPurchase', () => {
  it('is a purchase of more than one item, deleted ones included', () => {
    expect(isRunPurchase(expense('e', ['a']))).toBe(false);
    expect(isRunPurchase(expense('e', ['a', 'b']))).toBe(true);
    expect(isRunPurchase(expense('e', ['a'], { itemCount: 8 }))).toBe(true);
  });
});

describe('foldPurchases', () => {
  it('folds a run across categories, by category (none last) then position', () => {
    const { receipts, folded } = fold([expense('run', ['loose', 'water', 'pita', 'steak'])]);
    expect(receipts).toHaveLength(1);
    expect(receipts[0]).toMatchObject({ count: 4, deleted: 0 });
    expect(ids(receipts[0]!.items)).toEqual(['steak', 'pita', 'water', 'loose']);
    expect(folded).toEqual(all);
  });

  it('leaves one bought item where it is', () => {
    expect(fold([expense('e', ['water'])])).toEqual({ receipts: [], folded: new Set() });
  });

  it('still folds the one item left of a run of 8', () => {
    const { receipts, folded } = fold([expense('run', ['water'], { itemCount: 8 })]);
    expect(receipts[0]).toMatchObject({ count: 8, deleted: 7 });
    expect(folded).toEqual(new Set(['water']));
  });

  it('has no row for a run whose items were all deleted', () => {
    expect(fold([expense('run', [], { itemCount: 8 })]).receipts).toEqual([]);
  });

  it('puts the newest first, by createdAt', () => {
    const { receipts } = fold([
      expense('new', ['water', 'pita'], { createdAt: '2026-12-02T10:00:00.000Z' }),
      expense('old', ['steak', 'loose'], { createdAt: '2026-12-01T10:00:00.000Z' }),
    ]);
    expect(receipts.map((r) => r.expense.id)).toEqual(['new', 'old']);
  });

  it('without createdAt, takes the later expense as the newer', () => {
    const { receipts } = fold([
      expense('first', ['water', 'pita']),
      expense('second', ['steak', 'loose']),
    ]);
    expect(receipts.map((r) => r.expense.id)).toEqual(['second', 'first']);
  });

  it('shows only the visible items, keeping the whole count and what was deleted', () => {
    const run = expense('run', ['water', 'pita', 'steak'], { itemCount: 5 });
    const { receipts, folded } = fold([run], new Set(['pita']));
    expect(receipts[0]).toMatchObject({ count: 5, deleted: 2 });
    expect(ids(receipts[0]!.items)).toEqual(['pita']);
    expect(folded).toEqual(new Set(['water', 'pita', 'steak']));
  });

  it('has no row for a run with nothing visible, and still folds its items', () => {
    const { receipts, folded } = fold([expense('run', ['water', 'pita'])], new Set(['loose']));
    expect(receipts).toEqual([]);
    expect(folded).toEqual(new Set(['water', 'pita']));
  });

  it('shows an item in two expenses once', () => {
    const { receipts } = fold([expense('a', ['water', 'pita']), expense('b', ['water', 'steak'])]);
    expect(receipts.flatMap((r) => ids(r.items)).filter((id) => id === 'water')).toHaveLength(1);
  });

  it('puts an item of a deleted category with the uncategorized ones', () => {
    const list = [item('gone', { categoryId: 'deleted' }), items[1]!];
    const { receipts } = fold(
      [expense('run', ['gone', 'water'])],
      new Set(['gone', 'water']),
      list,
    );
    expect(ids(receipts[0]!.items)).toEqual(['water', 'gone']);
  });

  it('leaves out the description a run gets by itself', () => {
    const described = (description: string) =>
      fold([expense('run', ['water', 'pita'], { description })]).receipts[0]!.description;
    expect(described('קניות · פריט אחד')).toBeUndefined();
    expect(described('קניות · 8 פריטים')).toBeUndefined();
    expect(described('שופרסל דיל')).toBe('שופרסל דיל');
    expect(described('קניות · 8 פריטים ועוד')).toBe('קניות · 8 פריטים ועוד');
  });
});
