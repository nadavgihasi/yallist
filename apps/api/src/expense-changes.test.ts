import { describe, expect, it } from 'vitest';

import { expenseChanges } from './expense-changes';

const before = {
  description: 'פחמים',
  amountAgorot: 900,
  paidBy: 'a',
  spentOn: null,
  shares: ['a', 'b'],
  weights: { a: 2 },
  parts: [{ label: 'בשר', amountAgorot: 100, shares: ['a', 'b'] }],
};
const none = { amount: false, payer: false, split: false, details: false };
const changes = (after: Partial<typeof before> | { spentOn: string }) =>
  expenseChanges(before, { ...before, ...after });

describe('expenseChanges', () => {
  it('ignores the order of shares and a weight of 1 that was left out', () => {
    expect(
      changes({
        shares: ['b', 'a'],
        weights: { a: 2, b: 1 } as typeof before.weights,
        parts: [{ label: 'בשר', amountAgorot: 100, shares: ['b', 'a'] }],
      }),
    ).toEqual(none);
  });

  it('says what changed', () => {
    expect(changes({ amountAgorot: 1000 })).toEqual({ ...none, amount: true });
    expect(changes({ paidBy: 'b' })).toEqual({ ...none, payer: true });
    expect(changes({ description: 'קרח' })).toEqual({ ...none, details: true });
    expect(changes({ spentOn: '2026-11-05' })).toEqual({ ...none, details: true });
  });

  it('counts who shares, weights and parts as the split', () => {
    const split = { ...none, split: true };
    expect(changes({ shares: ['a'] })).toEqual(split);
    expect(changes({ weights: { a: 3 } })).toEqual(split);
    expect(changes({ weights: {} as typeof before.weights })).toEqual(split);
    expect(changes({ parts: [] })).toEqual(split);
    for (const part of [{ label: 'יין' }, { amountAgorot: 200 }, { shares: ['a'] }]) {
      expect(changes({ parts: [{ ...before.parts[0]!, ...part }] })).toEqual(split);
    }
  });
});
