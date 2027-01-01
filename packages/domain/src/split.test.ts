import { describe, expect, it } from 'vitest';

import { splitMissing, splitShopping, type Need, type Person } from './split';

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

describe('splitShopping', () => {
  const one = (itemId: string, userId: string) => ({ itemId, userId, quantity: 1 });
  const gear = [one('cooler', 'dana'), one('tent', 'ron'), one('stove', 'ron')];
  const drinks = new Map(['cola', 'beer', 'water'].map((id) => [id, 'drinks']));

  it('gives a category whole, to whoever carries least for their size', () => {
    const needs = [need('cola'), need('steak'), need('beer', 6), need('water'), need('ice')];
    const categoryOf = new Map([...drinks, ['steak', 'meat']]);
    // In the order of the list, though the drinks were given out together.
    expect(splitShopping([...needs, need('coal')], gear, family, categoryOf)).toEqual([
      line('cola', 'ron'),
      line('steak', 'noa'),
      line('beer', 'ron', 6),
      line('water', 'ron'),
      line('ice', 'dana'),
      line('coal', 'noa'),
    ]);
  });

  it('gives the rest of a category to whoever has the most in it', () => {
    const needs = [need('water')];
    expect(splitShopping(needs, [...gear, one('cola', 'dana')], family, drinks)).toEqual([
      line('water', 'dana'),
    ]);
    // Different things, not how many of one.
    const held = [
      { itemId: 'beer', userId: 'noa', quantity: 5 },
      one('beer', 'dana'),
      one('cola', 'dana'),
    ];
    expect(splitShopping(needs, held, family, drinks)).toEqual([line('water', 'dana')]);
  });

  it('breaks a tie in a category by load, then by the order of the people', () => {
    const people = [person('dana'), person('noa')];
    const held = [one('cola', 'dana'), one('beer', 'noa')];
    expect(splitShopping([need('water')], held, people, drinks)).toEqual([line('water', 'dana')]);
    expect(splitShopping([need('water')], [...held, one('tent', 'dana')], people, drinks)).toEqual([
      line('water', 'noa'),
    ]);
  });

  it('gives a quantity with no category whole too, and nothing with nobody there', () => {
    expect(splitShopping([need('rolls', 12)], [], family, new Map())).toEqual([
      line('rolls', 'ron', 12),
    ]);
    expect(splitShopping([need('rolls', 12)], [], [], new Map())).toEqual([]);
  });
});
