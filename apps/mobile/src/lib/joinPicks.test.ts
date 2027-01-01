import { describe, expect, it } from 'vitest';

import {
  amountChoices,
  keepPicks,
  pickedToSay,
  pickLines,
  pickResult,
  type Offered,
} from './joinPicks';

const tent: Offered = { id: 'tent', name: 'Tent', list: 'bring', left: 1 };
const water: Offered = { id: 'water', name: 'מים', list: 'buy', left: 6 };
const chosen = [
  { itemId: 'water', quantity: 4 },
  { itemId: 'tent', quantity: 1 },
];

describe('keepPicks', () => {
  it('drops what is gone, and has it back when the preview does', () => {
    expect(keepPicks(chosen, [water])).toEqual([{ itemId: 'water', quantity: 4 }]);
    expect(keepPicks(chosen, [tent, water])).toEqual(chosen);
  });

  it("comes down to what's left", () => {
    expect(keepPicks(chosen, [{ ...water, left: 2 }])).toEqual([{ itemId: 'water', quantity: 2 }]);
  });

  it('is empty while there is no preview, or on an API from before picking', () => {
    expect(keepPicks(chosen, undefined)).toEqual([]);
  });
});

it('offers 1, 2 and 4 below what is left, then all of it', () => {
  expect([2, 3, 4, 6].map(amountChoices)).toEqual([
    [1, 2],
    [1, 2, 3],
    [1, 2, 4],
    [1, 2, 4, 6],
  ]);
});

it('asks for each pick on the list it was seen on', () => {
  expect(pickLines(chosen, [tent, water], 'me')).toEqual([
    { itemId: 'water', list: 'buy', userId: 'me', held: 0, add: 4 },
    { itemId: 'tent', list: 'bring', userId: 'me', held: 0, add: 1 },
  ]);
});

describe('pickResult', () => {
  const lines = [
    { itemId: 'water', held: 0, add: 4 },
    { itemId: 'tent', held: 0, add: 1 },
  ];

  it("doesn't count what I held before", () => {
    const more = [{ itemId: 'water', held: 2, add: 2 }];
    expect(pickResult(more, [{ itemId: 'water', quantity: 3 }])).toBe('some');
    expect(pickResult(more, [{ itemId: 'water', quantity: 4 }])).toBe('all');
  });

  it.each([
    ['all', [4, 1]],
    ['some', [2, 1]],
    ['some', [4, 0]],
    ['none', [0, 0]],
  ])('is %s for %j', (result, [w, t]) => {
    const given = [
      { itemId: 'water', quantity: w! },
      { itemId: 'tent', quantity: t! },
    ].filter((g) => g.quantity > 0);
    expect(pickResult(lines, given)).toBe(result);
  });
});

describe('pickedToSay', () => {
  it('believes the trip over the address', () => {
    expect(pickedToSay('failed', 2)).toBe('all');
    expect(pickedToSay('failed', 0)).toBe('failed');
    // What someone back in their trip holds says nothing of what they ticked.
    expect(pickedToSay('failedHeld', 2)).toBe('failed');
    expect(pickedToSay('all', 0)).toBeUndefined();
    expect(pickedToSay('some', 1)).toBe('some');
    expect(pickedToSay('none', 0)).toBe('none');
  });

  it('ignores anything else in the address', () => {
    expect(pickedToSay(undefined, 1)).toBeUndefined();
    expect(pickedToSay('x', 1)).toBeUndefined();
  });
});
