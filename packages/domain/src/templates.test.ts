import { describe, expect, it } from 'vitest';

import { findCatalogItem } from './catalog';
import { isCold, templateFor, TEMPLATES } from './templates';

const all = Object.entries(TEMPLATES).flatMap(([template, items]) =>
  items.map((item) => ({ template, ...item })),
);

// New trips copy these items as they are, so they must pass the same checks as an item a
// member adds (apps/api/src/routes/items.ts, categories.ts).
describe('TEMPLATES', () => {
  it('gives every item a valid quantity for its kind', () => {
    for (const item of all) {
      const label = `${item.template}: ${item.name}`;
      if (item.kind === 'qty') expect(item.quantityNeeded, label).toBeGreaterThanOrEqual(2);
      else expect(item.quantityNeeded, label).toBe(1);
    }
  });

  it('keeps every item within the item and category limits', () => {
    for (const item of all) {
      const label = `${item.template}: ${item.name}`;
      expect(item.name.length, label).toBeGreaterThan(0);
      expect(item.name.length, label).toBeLessThanOrEqual(80);
      expect(item.unit?.length ?? 0, label).toBeLessThanOrEqual(20);
      expect(item.displayQty?.length ?? 0, label).toBeLessThanOrEqual(20);
      expect(item.category.length, label).toBeGreaterThan(0);
      expect(item.category.length, label).toBeLessThanOrEqual(40);
    }
  });

  it('keeps each list of a template free of duplicate names', () => {
    for (const items of Object.values(TEMPLATES)) {
      for (const list of ['bring', 'buy'] as const) {
        const names = items.filter((i) => i.list === list).map((i) => i.name);
        expect(new Set(names).size).toBe(names.length);
      }
    }
  });

  it('infers the kind: a quantity makes it qty, else single, unless set', () => {
    expect(TEMPLATES.camp.find((i) => i.name === 'פחמים')).toMatchObject({
      kind: 'qty',
      quantityNeeded: 2,
      unit: 'שקים',
    });
    expect(TEMPLATES.camp.find((i) => i.name === 'מנגל')).toMatchObject({
      kind: 'single',
      quantityNeeded: 1,
    });
    expect(TEMPLATES.camp.find((i) => i.name === 'שק שינה')).toMatchObject({
      kind: 'each',
      quantityNeeded: 1,
    });
  });

  it('starts the blank template empty', () => {
    expect(TEMPLATES.blank).toEqual([]);
  });
});

describe('templateFor', () => {
  const ids = Object.keys(TEMPLATES) as (keyof typeof TEMPLATES)[];
  const names = (id: (typeof ids)[number], day: string) => templateFor(id, day).map((i) => i.name);

  it('is cold from November to March', () => {
    const cold = Array.from({ length: 12 }, (_, i) => i + 1).filter((m) =>
      isCold(`2027-${String(m).padStart(2, '0')}-15`),
    );
    expect(cold).toEqual([1, 2, 3, 11, 12]);
  });

  it('offers a cabin in January cocoa, not coal, and keeps the swimsuit', () => {
    const january = names('zimmer', '2027-01-15');
    expect(january).toEqual(expect.arrayContaining(['בגד ים', 'שוקו']));
    expect(january).not.toEqual(expect.arrayContaining(['פחמים']));
    expect(templateFor('beach', '2027-01-15').find((i) => i.name === 'בגדים חמים')).toEqual({
      list: 'bring',
      category: 'כללי',
      name: 'בגדים חמים',
      kind: 'each',
      quantityNeeded: 1,
    });
  });

  it('puts warm clothes with the general things, not with the chairs', () => {
    const clothes = templateFor('grill', '2027-01-15').find((i) => i.name === 'בגדים חמים');
    expect(clothes?.category).toBe('כללי');
  });

  it.each(ids)('keeps %s as it is in summer, and as long in winter, with nothing twice', (id) => {
    expect(templateFor(id, '2027-07-15')).toEqual(TEMPLATES[id]);
    const winter = templateFor(id, '2027-01-15');
    expect(winter).toHaveLength(TEMPLATES[id].length);
    for (const list of ['bring', 'buy']) {
      const inList = winter.filter((i) => i.list === list).map((i) => i.name);
      expect(new Set(inList).size).toBe(inList.length);
    }
    for (const item of winter) expect(findCatalogItem(item.name)?.list, item.name).toBeDefined();
  });

  it('changes the templates for the open air and the cabin only', () => {
    const changed = ids.filter(
      (id) => names(id, '2027-01-15').join() !== names(id, '2027-07-15').join(),
    );
    expect(changed).toEqual(['camp', 'grill', 'zimmer', 'beach', 'hike']);
  });
});
