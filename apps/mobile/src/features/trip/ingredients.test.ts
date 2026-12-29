import type { Claim, Item, Meal } from '@yallist/domain';
import { describe, expect, it } from 'vitest';

import { he } from '@/i18n/he';

import { deriveTrip } from './derive';
import {
  addAgain,
  ingredientNames,
  ingredientsOf,
  ingredientStatus,
  planIngredients,
} from './ingredients';
import type { TripData } from '@/state/types';

const item = (id: string, name: string, rest: Partial<Item> = {}): Item => ({
  id,
  name,
  list: 'buy',
  position: 0,
  kind: 'single',
  quantityNeeded: 1,
  ...rest,
});

const words = he.meals.ingredients;

describe("a meal's ingredients", () => {
  it('are its items, oldest first, with the names on one right-to-left line', () => {
    const items = [
      item('c', 'שום', { mealId: 'm1', createdAt: '2026-11-02', position: 0 }),
      item('b', 'Oil', { mealId: 'm1', createdAt: '2026-11-01', position: 1 }),
      item('a', 'בצל', { mealId: 'm1', createdAt: '2026-11-01', position: 0 }),
      item('d', 'מלח', { mealId: 'm2' }),
    ];
    const mine = ingredientsOf(items, 'm1');
    expect(mine.map((i) => i.id)).toEqual(['a', 'b', 'c']);
    expect(ingredientNames(mine)).toBe('\u200F\u2068בצל\u2069, \u2068Oil\u2069, \u2068שום\u2069');
  });

  it('never cuts an emoji in half', () => {
    const mine = [item('a', 'Nineteen letters ok🍕 and more')];
    expect(ingredientNames(mine)).toBe('\u200F\u2068Nineteen letters ok🍕…\u2069');
  });

  it('shortens a long English name at its end, so the next ones show', () => {
    const mine = [item('a', 'Extra virgin cold pressed olive oil'), item('b', 'חלב')];
    expect(ingredientNames(mine)).toBe('\u200F\u2068Extra virgin cold pr…\u2069, \u2068חלב\u2069');
  });
});

describe('the meal row’s status', () => {
  const view = (items: Item[], claims: Claim[] = [], bought: string[] = []) =>
    deriveTrip(
      {
        members: ['me', 'ron'].map((userId) => ({ userId, status: 'active', displayName: userId })),
        items,
        claims,
        expenses: bought.map((id) => ({
          id: `e-${id}`,
          itemIds: [id],
          itemCount: 1,
          amountAgorot: 100,
          paidBy: 'me',
          shares: ['me'],
        })),
        runs: [],
        transfers: [],
      } as unknown as TripData,
      'me',
    );
  const three = ['a', 'b', 'c'].map((id) => item(id, id));
  const claim = (itemId: string): Claim => ({ itemId, userId: 'ron', quantity: 1 });
  const status = (
    items: Item[],
    claims: Claim[] = [],
    bought: string[] = [],
    flags = { alone: false, ended: false },
  ) => ingredientStatus(items, view(items, claims, bought), flags);

  it('counts what nobody has yet', () => {
    expect(status(three, [claim('a')])).toBe('3 מצרכים · חסרים 2');
    expect(status(three, [claim('a'), claim('b')])).toBe('3 מצרכים · אחד חסר');
    expect(status(three.slice(0, 1))).toBe('מצרך אחד · חסר');
  });

  it('says when everything has someone, or is bought', () => {
    const all = three.map((i) => claim(i.id));
    expect(status(three, all)).toBe('3 מצרכים · יש מי שמביא הכול');
    expect(status(three, all, ['a'])).toBe('3 מצרכים · יש מי שמביא הכול');
    expect(status(three, [], ['a', 'b', 'c'])).toBe('3 מצרכים · הכול נקנה');
    expect(status(three.slice(0, 1), [claim('a')])).toBe('מצרך אחד · יש מי שמביא');
    expect(status(three.slice(0, 1), [], ['a'])).toBe('מצרך אחד · נקנה');
  });

  it('only counts when alone or over, unless all is bought alone', () => {
    const alone = { alone: true, ended: false };
    expect(status(three, [], [], alone)).toBe('3 מצרכים');
    expect(status(three, [], ['a', 'b', 'c'], alone)).toBe('3 מצרכים · הכול נקנה');
    expect(status(three, [], ['a', 'b', 'c'], { alone: false, ended: true })).toBe('3 מצרכים');
  });
});

describe('typing ingredients', () => {
  const meals: Meal[] = [
    { id: 'm1', day: '2026-11-13', slot: 'dinner', name: 'פויקה', cooks: [], takesItems: true },
    { id: 'm2', day: '2026-11-14', slot: 'breakfast', name: 'שקשוקה', cooks: [], takesItems: true },
  ];
  const plan = (text: string, items: Item[] = []) => planIngredients(text, items, meals, 'm1');

  it('adds to the buy list, as typed, and takes nothing from nothing', () => {
    expect(plan('2 ק״ג תפוחי אדמה').send).toMatchObject([
      { list: 'buy', name: 'תפוחי אדמה', displayQty: '2 ק״ג' },
    ]);
    expect(plan('  , ')).toEqual({ send: [], show: [] });
  });

  it('says when the catalog puts one with the equipment', () => {
    const { send, note } = plan('מנגל');
    expect(send).toMatchObject([{ list: 'bring', name: 'מנגל' }]);
    expect(note?.text).toBe(words.gear('מנגל'));
  });

  it('links one on no meal, by its own list and name', () => {
    const { send, note } = plan('גריל', [item('g', 'מנגל', { list: 'bring' })]);
    expect(send).toMatchObject([{ list: 'bring', name: 'מנגל' }]);
    expect(note?.text).toBe(words.linked('מנגל'));
    // A meal that was deleted is no meal.
    expect(plan('בצל', [item('o', 'בצל', { mealId: 'gone' })]).send).toHaveLength(1);
  });

  it('adds nothing for one already here, and shows its row', () => {
    const got = plan('בצל', [item('o', 'בצל', { mealId: 'm1' }), item('p', 'בצל')]);
    expect(got.send).toEqual([]);
    expect(got.show).toEqual(['בצל']);
    expect(got.note).toEqual({ text: words.here('בצל') });
  });

  it('offers a second one of another meal’s', () => {
    const got = plan('בצל', [item('o', 'בצל', { mealId: 'm2' })]);
    expect(got.send).toEqual([]);
    expect(got.note?.text).toBe(words.other('בצל', 'שקשוקה'));
    expect(got.note?.again).toMatchObject({ name: 'בצל', list: 'buy' });
  });

  it('takes several at once, with the last note needed', () => {
    const got = plan('בצל, שום, בצל, מלח', [item('o', 'בצל'), item('m', 'מלח', { mealId: 'm1' })]);
    expect(got.send.map((i) => i.name)).toEqual(['בצל', 'שום']);
    expect(got.note?.text).toBe(words.here('מלח'));
  });

  it('keeps a text with a name too long', () => {
    expect(plan(`בצל, ${'א'.repeat(81)}`)).toEqual({
      send: [],
      show: [],
      note: { text: words.tooLong },
      tooLong: true,
    });
  });

  it('adds a second one into the list’s category, or a new one', () => {
    const line = {
      list: 'buy' as const,
      name: 'בצל',
      kind: 'single' as const,
      quantityNeeded: 1,
      category: 'ירקות',
    };
    expect(addAgain(line, [{ id: 'c1', list: 'buy', name: 'ירקות' }], 'm1')).toEqual({
      item: {
        list: 'buy',
        name: 'בצל',
        kind: 'single',
        quantityNeeded: 1,
        categoryId: 'c1',
        mealId: 'm1',
      },
      newCategory: undefined,
    });
    expect(addAgain(line, [], 'm1')).toMatchObject({
      item: { categoryId: null },
      newCategory: 'ירקות',
    });
  });
});
