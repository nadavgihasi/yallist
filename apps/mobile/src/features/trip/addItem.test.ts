import { findCatalogItem, type Category, type Item } from '@yallist/domain';
import { describe, expect, it } from 'vitest';

import type { Action } from '@/state/reducer';

import {
  duplicateOf,
  fillFromCatalog,
  fixedQuantity,
  NEW,
  sameIds,
  saved,
  toChanges,
  toSave,
  typedCatalogItem,
  type Draft,
} from './addItem';

const add = {
  type: 'addItem',
  id: 'i1',
  item: { list: 'bring', name: 'אוהל', kind: 'single', quantityNeeded: 1, categoryId: null },
  claim: 0,
  at: '2026-11-01T10:00:00.000Z',
} satisfies Action;

describe('saved', () => {
  it('waits for the API before the sheet may close', async () => {
    let answer: (() => void) | undefined;
    let done = false;
    const save = saved((_, { onSaved }) => (answer = onSaved), add, true).then(() => (done = true));
    await Promise.resolve();
    expect(done).toBe(false);
    answer!();
    await save;
    expect(done).toBe(true);
  });

  it('fails when the API refuses, so the sheet keeps the text', async () => {
    const error = new Error('400');
    await expect(saved((_, { onError }) => onError(error), add, true)).rejects.toBe(error);
  });

  it('closes once the change is said to wait for the signal', async () => {
    await saved((_, { onWaiting }) => onWaiting!(), add, true);
  });

  it('closes at once offline: the change queues, shown on the list, as before', async () => {
    let sent = false;
    await saved(() => (sent = true), add, false);
    expect(sent).toBe(true);
  });
});

describe('sameIds', () => {
  const ids = ['i1', 'c1', 'i2', 'c2', 'i3', 'c3'];

  it('keeps them for the same save, and gives new ones once it was changed', () => {
    let at = 0;
    const next = () => ids[at++]!;
    const first = sameIds(undefined, add.item, 'לינה', next);
    expect(first).toMatchObject({ item: 'i1', category: 'c1' });
    expect(sameIds(first, { ...add.item }, 'לינה', next)).toBe(first);
    const renamed = sameIds(first, { ...add.item, name: 'ציליה' }, 'לינה', next);
    expect(renamed).toMatchObject({ item: 'i2', category: 'c2' });
    expect(sameIds(renamed, { ...add.item, name: 'ציליה' }, 'שינה', next).item).toBe('i3');
  });

  it('keeps them once the category has an id, or a rule counts more people', () => {
    let at = 0;
    const next = () => ids[at++]!;
    const pot = { ...add.item, kind: 'qty' as const, perPeople: 4, quantityNeeded: 2 };
    const first = sameIds(undefined, pot, 'לינה', next);
    const again = { ...pot, categoryId: 'made', quantityNeeded: 3 };
    expect(sameIds(first, again, 'לינה', next)).toBe(first);
    const fixed = sameIds(first, { ...pot, perPeople: undefined }, 'לינה', next);
    expect(fixed.item).toBe('i2');
  });
});

const typed = (name: string, list: Draft['list'] = 'bring'): Draft => ({
  list,
  name,
  kind: 'single',
  qty: 4,
  category: undefined,
  newName: '',
});
const light: Category = { id: 'light', list: 'bring', name: 'תאורה וניווט', position: 0 };

/** What saving sends for a draft, filled in by the catalog name it has, as the sheet does. */
const saving = (draft: Draft, categories: Category[]) => {
  const entry = typedCatalogItem(draft);
  return toSave(entry ? fillFromCatalog(draft, entry, categories) : draft, categories, 1);
};

describe('typedCatalogItem', () => {
  it('knows a catalog name, or another name for it, typed in full on its list', () => {
    expect(typedCatalogItem(typed('פנס ראש'))?.name).toBe('פנס ראש');
    expect(typedCatalogItem(typed('מים', 'buy'))?.name).toBe('מים');
    expect(typedCatalogItem(typed(' גריל '))?.name).toBe('מנגל');
  });

  it('leaves a part of a name, or a name on the other list, alone', () => {
    expect(typedCatalogItem(typed('פנס ר'))).toBeUndefined();
    expect(typedCatalogItem(typed('הסירה של דני'))).toBeUndefined();
    // Water is bought: typed on the bring list it stays there, as typed.
    expect(typedCatalogItem(typed('מים', 'bring'))).toBeUndefined();
  });
});

describe('toSave', () => {
  it('saves a fully typed catalog name in its category', () => {
    expect(saving(typed('פנס ראש'), [light])).toEqual({
      item: {
        list: 'bring',
        name: 'פנס ראש',
        kind: findCatalogItem('פנס ראש')!.kind,
        quantityNeeded: 1,
        categoryId: 'light',
      },
      newCategory: undefined,
    });
    expect(saving(typed('מים', 'buy'), []).newCategory).toBe('שתייה');
  });

  it('saves a typed synonym as the catalog item, with its count', () => {
    expect(saving(typed('שקי שינה'), [])).toEqual({
      item: { list: 'bring', name: 'שק שינה', kind: 'each', quantityNeeded: 1, categoryId: null },
      newCategory: 'לינה',
    });
  });

  it('saves a name the catalog doesn’t know as typed', () => {
    expect(saving(typed(' הסירה של דני '), [light])).toEqual({
      item: {
        list: 'bring',
        name: 'הסירה של דני',
        kind: 'single',
        quantityNeeded: 1,
        categoryId: null,
      },
      newCategory: undefined,
    });
  });

  it('puts a new category named as one the list has into that one', () => {
    const draft = { ...typed('פנס'), category: NEW, newName: ' תאורה וניווט ' };
    expect(toSave(draft, [light], 1).item.categoryId).toBe('light');
    expect(toSave(draft, [light], 1).newCategory).toBeUndefined();
  });
});

describe('a quantity that follows the group', () => {
  const tent: Draft = { ...typed('גזייה'), name: 'גזייה', kind: 'qty', qty: 6 };

  it('sends the rule, with a number an API from before rules takes', () => {
    expect(toSave({ ...tent, perPeople: 2 }, [], 9).item).toMatchObject({
      quantityNeeded: 5,
      perPeople: 2,
    });
    expect(toSave({ ...tent, perPeople: 8 }, [], 3).item.quantityNeeded).toBe(2);
    expect(toSave(tent, [], 9).item).toMatchObject({ quantityNeeded: 6, perPeople: null });
  });

  it('sends none for another kind', () => {
    const { item } = toSave({ ...tent, kind: 'single', perPeople: 2 }, [], 9);
    expect(item.quantityNeeded).toBe(1);
    expect(item).not.toHaveProperty('perPeople');
  });

  it('leaves a fixed number when turned off, never under what is taken', () => {
    expect(fixedQuantity(2, 9, 0)).toBe(5);
    expect(fixedQuantity(8, 3, 0)).toBe(2);
    expect(fixedQuantity(2, 4, 6)).toBe(6);
    // A rule that was only tried gives the number back.
    expect(fixedQuantity(1, 6, 0, 8)).toBe(8);
    expect(fixedQuantity(1, 6, 9, 8)).toBe(9);
  });

  it('leaves out of an edit a quantity nobody touched', () => {
    const opened = (over: Partial<Item>) =>
      ({ id: 'i', list: 'bring', name: 'x', kind: 'qty', quantityNeeded: 6, ...over }) as Item;
    const edit = (d: Partial<Draft>, was: Partial<Item>) =>
      toChanges(toSave({ ...tent, ...d }, [], 9).item, opened(was));
    const counted = ['kind', 'quantityNeeded', 'perPeople'];
    const has = (changes: object) => counted.filter((k) => k in changes);
    expect(has(edit({}, {}))).toEqual([]);
    // The number a rule needs may have changed under the form.
    expect(has(edit({ perPeople: 2 }, { perPeople: 2, quantityNeeded: 3 }))).toEqual([]);
    expect(has(edit({ qty: 7 }, {}))).toEqual(counted);
    expect(has(edit({ perPeople: 2 }, {}))).toEqual(counted);
    expect(has(edit({}, { perPeople: 2 }))).toEqual(counted);
    expect(has(edit({}, { kind: 'single', quantityNeeded: 1 }))).toEqual(counted);
  });

  it('is turned off by a catalog pick', () => {
    const next = fillFromCatalog({ ...tent, perPeople: 2 }, findCatalogItem('גריל')!, []);
    expect(next.perPeople).toBeUndefined();
  });
});

describe('fillFromCatalog', () => {
  it('puts a typed catalog name in its category, the trip’s own when it has one', () => {
    const entry = findCatalogItem('פנס ראש')!;
    expect(fillFromCatalog(typed('פנס ראש'), entry, [light])).toMatchObject({
      name: 'פנס ראש',
      category: 'light',
    });
    expect(fillFromCatalog(typed('פנס ראש'), entry, [])).toMatchObject({
      category: NEW,
      newName: 'תאורה וניווט',
    });
  });

  it('takes the catalog’s count and its name for a synonym', () => {
    const entry = findCatalogItem('גריל')!;
    expect(fillFromCatalog(typed('גריל'), entry, [])).toMatchObject({
      name: 'מנגל',
      kind: entry.kind,
      newName: 'בישול ועל האש',
    });
    const each = findCatalogItem('שק שינה')!;
    expect(each.kind).toBe('each');
    expect(fillFromCatalog(typed('שק שינה'), each, []).kind).toBe('each');
  });

  it('keeps a category already picked on the list', () => {
    const mine: Category = { id: 'mine', list: 'bring', name: 'שלי', position: 1 };
    const draft = { ...typed('פנס ראש'), category: 'mine' };
    expect(fillFromCatalog(draft, findCatalogItem('פנס ראש')!, [mine]).category).toBe('mine');
  });
});

describe('duplicateOf', () => {
  const item = (id: string, name: string, list: Item['list'] = 'bring'): Item => ({
    id,
    list,
    position: 0,
    name,
    kind: 'single',
    quantityNeeded: 1,
  });
  const items = [item('tent', 'אוהל'), item('grill', 'מנגל'), item('water', 'מים', 'buy')];

  it('finds the same name again', () => {
    expect(duplicateOf(items, { list: 'bring', name: 'אוהל' })?.id).toBe('tent');
    expect(duplicateOf(items, { list: 'bring', name: ' אוהל ' })?.id).toBe('tent');
  });

  it('finds another name for an item the list has', () => {
    expect(duplicateOf(items, { list: 'bring', name: 'גריל' })?.id).toBe('grill');
  });

  it('only looks in the list being added to', () => {
    expect(duplicateOf(items, { list: 'bring', name: 'מים' })).toBeUndefined();
    expect(duplicateOf(items, { list: 'bring', name: 'כיסא' })).toBeUndefined();
  });
});
