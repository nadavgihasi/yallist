import type { Claim, Item, Meal } from '@yallist/domain';
import { describe, expect, it } from 'vitest';

import { missingSteps, nextMeal } from './nextSteps';

const item = (id: string, over: Partial<Item> = {}): Item => ({
  id,
  name: id,
  list: 'bring',
  kind: 'single',
  quantityNeeded: 1,
  position: 0,
  ...over,
});
const steps = (missing: Item[], claims: Claim[] = [], max = 5) =>
  missingSteps({ glance: { shared: missing, missing, mine: [] } }, claims, 'me', max).map((s) => [
    s.item.id,
    s.take,
  ]);

describe('missingSteps', () => {
  it('offers what one tap settles first, gear before shopping', () => {
    const chairs = item('chairs', { kind: 'qty', quantityNeeded: 8 });
    const coolers = item('coolers', { kind: 'qty', quantityNeeded: 2 });
    const ice = item('ice', { list: 'buy' });
    expect(steps([chairs, ice, coolers, item('grill')])).toEqual([
      ['coolers', 2],
      ['grill', 1],
      ['ice', 1],
      ['chairs', undefined],
    ]);
  });

  it('asks how many more when some of it is already mine', () => {
    const coolers = item('coolers', { kind: 'qty', quantityNeeded: 2 });
    const mine = { itemId: 'coolers', userId: 'me', quantity: 1, packed: false } as Claim;
    expect(steps([coolers], [mine])).toEqual([['coolers', undefined]]);
  });

  it('waits for a thing that is still being added', () => {
    expect(steps([item('pending:meal:0'), item('grill')])).toEqual([['grill', 1]]);
  });

  it('keeps to what there is room for', () => {
    expect(steps([item('a'), item('b'), item('c')], [], 2)).toHaveLength(2);
  });
});

describe('nextMeal', () => {
  const meal = (name: string, day: string, slot: Meal['slot']): Meal => ({
    id: name,
    name,
    day,
    slot,
    cooks: [],
  });
  const meals = [
    meal('dinner', '2027-01-08', 'dinner'),
    meal('lunch', '2027-01-08', 'lunch'),
    meal('early', '2027-01-07', 'lunch'),
  ];

  it('is the first from that day on', () => {
    expect(nextMeal(meals, '2027-01-01')?.name).toBe('early');
    expect(nextMeal(meals, '2027-01-08')?.name).toBe('lunch');
    expect(nextMeal(meals, '2027-01-09')).toBeUndefined();
  });

  it('has none with an API from before meals', () => {
    expect(nextMeal(undefined, '2027-01-08')).toBeUndefined();
  });
});
