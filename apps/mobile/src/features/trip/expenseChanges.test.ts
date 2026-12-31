import { shekelInput, parseShekel, type ExpensePart } from '@yallist/domain';
import { describe, expect, it } from 'vitest';

import { amountSplit, amountsOf } from './amountSplit';
import { expenseChanges, type ExpenseValues } from './expenseChanges';

const opened: ExpenseValues = {
  description: 'דלק',
  paidBy: 'dana',
  spentOn: '2030-01-01',
  amountAgorot: 30000,
  shares: ['dana', 'noa', 'omer'],
  parts: [],
  weights: {},
};
const change = (now: Partial<ExpenseValues>, from = opened) =>
  expenseChanges(from, { ...from, ...now });
/** All four fields of the money, as they're sent together. */
const money = (now: Partial<ExpenseValues>, from = opened) => {
  const { amountAgorot, shares, parts, weights } = { ...from, ...now };
  return { amountAgorot, shares, parts, weights };
};

describe('expenseChanges', () => {
  it('is empty when nothing was touched', () => {
    expect(change({})).toEqual({});
    expect(change({ description: ' דלק ' })).toEqual({});
  });

  it('sends the description, the payer or the day alone', () => {
    expect(change({ description: ' סולר ' })).toEqual({ description: 'סולר' });
    expect(change({ paidBy: 'noa' })).toEqual({ paidBy: 'noa' });
    expect(change({ spentOn: '2029-12-31' })).toEqual({ spentOn: '2029-12-31' });
  });

  it('sends the whole split when any of it changed', () => {
    for (const now of [
      { amountAgorot: 32000 },
      { shares: ['dana', 'noa'] },
      { weights: { noa: 2 } },
    ]) {
      expect(change(now)).toEqual(money(now));
    }
    const weighted = { ...opened, weights: { noa: 2 } };
    expect(change({ weights: {} }, weighted)).toEqual(money({ weights: {} }, weighted));
  });

  it('sends what a refused edit sent once more, even back at what it was', () => {
    const tried = change({ amountAgorot: 32000, paidBy: 'noa' });
    expect(expenseChanges(opened, opened, tried)).toEqual({ paidBy: 'dana', ...money({}) });
    expect(expenseChanges(opened, { ...opened, spentOn: '2029-12-31' }, {})).toEqual({
      spentOn: '2029-12-31',
    });
  });

  it('ignores the order of who shares it, and weights of 1', () => {
    expect(change({ shares: ['omer', 'dana', 'noa'] })).toEqual({});
    expect(change({ weights: { noa: 1 } })).toEqual({});
  });

  // A shopping run's expense: a part shared by two, and the rest by everyone.
  const run = {
    amountAgorot: 30000,
    shares: ['dana', 'noa', 'omer'],
    parts: [{ label: 'בשר', amountAgorot: 10000, shares: ['noa', 'omer'] }] as ExpensePart[],
  };
  /** The form's values for it by amount, with these names and members in this order. */
  const byAmount = (
    order: string[],
    nameOf: (id: string) => string,
    amounts = amountsOf(run),
  ): ExpenseValues => {
    const { shares, parts, owed } = amountSplit(run.amountAgorot, amounts, order, nameOf);
    return { ...opened, shares, parts, owed };
  };
  const form = byAmount(['dana', 'noa', 'omer'], (id) => id);

  it('keeps a split by amount when only names or the member order changed', () => {
    const later = byAmount(['omer', 'noa', 'dana'], (id) => `${id} כהן`);
    expect(later.parts).not.toEqual(form.parts);
    expect(later.shares).not.toEqual(form.shares);
    expect(expenseChanges(form, later)).toEqual({});
    expect(expenseChanges(form, { ...later, description: 'קניות' })).toEqual({
      description: 'קניות',
    });
  });

  it('sends the whole split when what someone pays changed', () => {
    const moved = byAmount(['dana', 'noa', 'omer'], (id) => id, {
      dana: '40',
      noa: '160',
      omer: '100',
    });
    expect(expenseChanges(form, moved)).toEqual(money({}, moved));
  });

  it('counts switching from amounts to an equal split, and not switching back', () => {
    const equal = { ...opened, shares: form.shares };
    expect(expenseChanges(form, equal)).toEqual(money({}, equal));
    expect(
      expenseChanges(
        form,
        byAmount(['dana', 'noa', 'omer'], (id) => id),
      ),
    ).toEqual({});
  });

  it('reads back the amount the field opens with', () => {
    for (const agorot of [1, 10, 29, 1999, 3350, 100_000_000]) {
      expect(parseShekel(shekelInput(agorot))).toBe(agorot);
    }
  });
});
