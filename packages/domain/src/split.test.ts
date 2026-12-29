import { describe, expect, it } from 'vitest';

import { splitMissing, type Need, type Person } from './split';

const person = (userId: string, party = 1): Person => ({ userId, party });
const need = (itemId: string, missing = 1): Need => ({ itemId, missing });
const line = (itemId: string, userId: string, add = 1) => ({ itemId, userId, add });
const family = [person('dana'), person('noa'), person('ron', 4)];

describe('splitMissing', () => {
  it('splits the example of the plan', () => {
    const needs = [need('tent'), need('stove'), need('cooler'), need('chairs', 6), need('table')];
    expect(splitMissing(needs, [], family)).toEqual([
      line('tent', 'ron'),
      line('stove', 'ron'),
      line('cooler', 'dana'),
      line('chairs', 'noa'),
      line('chairs', 'ron', 4),
      line('chairs', 'dana'),
      line('table', 'ron'),
    ]);
  });

  it('goes round a quantity in turns the size of each party', () => {
    // Ron's four, one each, then another turn, which the lightest for their size starts.
    expect(splitMissing([need('chairs', 10)], [], family)).toEqual([
      line('chairs', 'ron', 8),
      line('chairs', 'dana'),
      line('chairs', 'noa'),
    ]);
  });

  it('tops up a part-held turn first', () => {
    const held = [{ itemId: 'chairs', userId: 'ron', quantity: 2 }];
    // Ron's turn still has two in it; then one each.
    expect(splitMissing([need('chairs', 4)], held, family)).toEqual([
      line('chairs', 'ron', 2),
      line('chairs', 'dana'),
      line('chairs', 'noa'),
    ]);
  });

  it('counts what people hold already', () => {
    const held = [
      { itemId: 'a', userId: 'dana', quantity: 1 },
      { itemId: 'b', userId: 'dana', quantity: 3 },
      { itemId: 'c', userId: 'noa', quantity: 1 },
      // Someone who isn't taking part.
      { itemId: 'd', userId: 'gone', quantity: 1 },
    ];
    const people = [person('dana'), person('noa')];
    expect(splitMissing([need('x'), need('y'), need('z')], held, people)).toEqual([
      line('x', 'noa'),
      line('y', 'dana'),
      line('z', 'noa'),
    ]);
  });

  it('gives a family more than one person, but not by heads', () => {
    const needs = Array.from({ length: 9 }, (_, i) => need(`item${i}`));
    const lines = splitMissing(needs, [], family);
    const count = (userId: string) => lines.filter((l) => l.userId === userId).length;
    // By heads it would be 6, 2 and 1.
    expect([count('ron'), count('dana'), count('noa')]).toEqual([5, 2, 2]);
  });

  it('breaks ties by the order of the people', () => {
    const needs = [need('a'), need('b'), need('c')];
    expect(splitMissing(needs, [], [person('noa'), person('dana')])).toEqual([
      line('a', 'noa'),
      line('b', 'dana'),
      line('c', 'noa'),
    ]);
  });

  it('proposes nothing with nobody to give it to', () => {
    expect(splitMissing([need('tent')], [], [])).toEqual([]);
  });

  it('gives the same split for the same trip, and changes none of what it was given', () => {
    const needs = [need('tent'), need('chairs', 9)];
    const held = [{ itemId: 'chairs', userId: 'dana', quantity: 1 }];
    const first = splitMissing(needs, held, family);
    expect(splitMissing(needs, held, family)).toEqual(first);
    expect(needs).toEqual([need('tent'), need('chairs', 9)]);
    expect(held).toEqual([{ itemId: 'chairs', userId: 'dana', quantity: 1 }]);
  });
});
