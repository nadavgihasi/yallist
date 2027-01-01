import type { Claim, Expense, Item } from '@yallist/domain';
import { describe, expect, it } from 'vitest';

import type { TripData, TripMember } from '@/state/types';

import {
  bringBack,
  canSplit,
  draftRows,
  everyonesPart,
  heldBesides,
  leaveOut,
  move,
  sendsParts,
  setOff,
  shortOf,
  splitDraft,
  startEdits,
  toLines,
  type Draft,
  type Edits,
} from './split';

const member = (userId: string, day: number, status: TripMember['status'] = 'active') =>
  ({
    userId,
    displayName: userId,
    role: 'member',
    status,
    joinedAt: `2026-11-0${day}T10:00:00Z`,
    color: '#FFD9C2',
  }) as TripMember;

const item = (id: string, extra: Partial<Item> = {}): Item => ({
  id,
  name: id,
  list: 'bring',
  kind: 'single',
  quantityNeeded: 1,
  position: 0,
  ...extra,
});
const chairs = (needed: number, extra: Partial<Item> = {}) =>
  item('chairs', { kind: 'qty', quantityNeeded: needed, ...extra });
const claim = (itemId: string, userId: string, quantity = 1): Claim => ({
  itemId,
  userId,
  quantity,
});

function trip({
  items = [],
  claims = [],
  members = [member('dana', 1), member('noa', 2), member('ron', 3)],
  categories = [],
  companions = {},
  expenses = [],
}: {
  items?: Item[];
  claims?: Claim[];
  members?: TripMember[];
  categories?: { id: string; position: number; list?: 'bring' | 'buy' }[];
  companions?: Record<string, number>;
  expenses?: Expense[];
}) {
  return {
    items,
    claims,
    members,
    categories,
    expenses,
    rides: { companions },
  } as unknown as TripData;
}

const shown = (draft: Draft, edits: Edits) =>
  draftRows(draft, edits).rows.map((r) => `${r.itemId} ${r.userId} ${r.add}${r.off ? ' off' : ''}`);

describe('splitDraft', () => {
  it("goes by the list's order: category, none last, then place in it, then id", () => {
    const items = [
      item('loose'),
      item('b', { categoryId: 'late', position: 0 }),
      item('d', { categoryId: 'early', position: 2 }),
      item('c', { categoryId: 'early', position: 1 }),
      item('a', { categoryId: 'early', position: 2 }),
    ];
    const categories = [
      { id: 'late', position: 1 },
      { id: 'early', position: 0 },
    ];
    expect(splitDraft(trip({ items, categories })).items.map((i) => i.itemId)).toEqual([
      'c',
      'a',
      'd',
      'b',
      'loose',
    ]);
  });

  it("covers only what's missing of the shared lists, and no item still on its way", () => {
    const items = [
      item('tent'),
      item('stove'),
      chairs(4),
      item('towel', { kind: 'each' }),
      item('coal', { list: 'buy' }),
      item('pending:1'),
    ];
    const draft = splitDraft(
      trip({ items, claims: [claim('tent', 'noa'), claim('chairs', 'dana', 3)] }),
    );
    expect(draft.items.map((i) => [i.itemId, i.missing])).toEqual([
      ['chairs', 1],
      ['stove', 1],
      ['coal', 1],
    ]);
    expect(draft.held).toEqual([claim('tent', 'noa'), claim('chairs', 'dana', 3)]);
  });

  it('counts who comes with each, first joined first, and only active members', () => {
    const members = [
      member('ron', 3),
      member('dana', 1),
      member('asking', 1, 'pending'),
      member('gone', 1, 'removed'),
      member('noa', 1),
    ];
    const draft = splitDraft(trip({ items: [chairs(8)], members, companions: { ron: 3 } }));
    expect(draft.people).toEqual([
      { userId: 'dana', party: 1 },
      { userId: 'noa', party: 1 },
      { userId: 'ron', party: 4 },
    ]);
  });
});

describe('editing the draft', () => {
  // Dana gets the tent and a chair, Noa the stove and a chair, Ron two chairs.
  const draft = splitDraft(
    trip({
      items: [item('tent'), item('stove', { position: 1 }), chairs(4, { position: 2 })],
      companions: { ron: 1 },
    }),
  );
  const start = startEdits(draft);
  const all = shown(draft, start);

  it('starts as the rule splits it', () => {
    expect(all).toEqual([
      'tent ron 1',
      'stove dana 1',
      'chairs dana 1',
      'chairs noa 1',
      'chairs ron 2',
    ]);
  });

  it('moves a whole line, joining theirs for the same item', () => {
    expect(shown(draft, move(start, 'chairs', 'ron', 'dana'))).toEqual([
      'tent ron 1',
      'stove dana 1',
      'chairs dana 3',
      'chairs noa 1',
    ]);
  });

  it('takes a line out and puts it back', () => {
    const out = setOff(start, 'tent', 'ron', true);
    expect(shown(draft, out)[0]).toBe('tent ron 1 off');
    expect(toLines(draft, draftRows(draft, out).rows).map((l) => l.itemId)).not.toContain('tent');
    expect(shown(draft, setOff(out, 'tent', 'ron', false))).toEqual(all);
  });

  it('gives someone only what is moved to them, not what was taken out before', () => {
    const edits = move(setOff(start, 'chairs', 'ron', true), 'chairs', 'dana', 'ron');
    expect(shown(draft, edits)).toContain('chairs ron 1');
  });

  it("doesn't hand out again what was taken out when someone else is left out", () => {
    const edits = leaveOut(draft, setOff(start, 'chairs', 'ron', true), 'noa');
    expect(shown(draft, edits).filter((r) => r.startsWith('chairs'))).toEqual([
      'chairs dana 2',
      'chairs ron 2 off',
    ]);
  });

  it('gives a line to nobody when everyone else took that item out', () => {
    const off = setOff(setOff(start, 'chairs', 'ron', true), 'chairs', 'noa', true);
    const without = leaveOut(draft, off, 'dana');
    expect(shown(draft, without).filter((r) => r.startsWith('chairs'))).toEqual([
      'chairs noa 1 off',
      'chairs ron 2 off',
    ]);
    expect(shown(draft, bringBack(without, 'dana'))).toEqual(shown(draft, off));
  });

  it("splits only the lines of who's left out, and gives them back", () => {
    const without = leaveOut(draft, start, 'ron');
    const rows = shown(draft, without);
    expect(rows.filter((r) => r.includes(' ron '))).toEqual([]);
    // What the others had is as it was, or grew.
    expect(rows).toEqual(['tent noa 1', 'stove dana 1', 'chairs dana 2', 'chairs noa 2']);
    expect(shown(draft, bringBack(without, 'ron'))).toEqual(all);
  });

  it("doesn't bring back a line that was changed since", () => {
    const without = leaveOut(draft, start, 'ron');
    const back = bringBack(move(without, 'tent', 'noa', 'dana'), 'ron');
    expect(shown(draft, back)).toEqual([
      'tent dana 1',
      'stove dana 1',
      'chairs dana 1',
      'chairs noa 1',
      'chairs ron 2',
    ]);
  });

  it('gives a line back to whoever it first moved off', () => {
    const twice = leaveOut(draft, leaveOut(draft, start, 'ron'), 'noa');
    expect(new Set(draftRows(draft, twice).rows.map((r) => r.userId))).toEqual(new Set(['dana']));
    expect(shown(draft, bringBack(bringBack(twice, 'noa'), 'ron'))).toEqual(all);
    expect(shown(draft, bringBack(bringBack(twice, 'ron'), 'noa'))).toEqual(all);
  });

  it('leaves a taken out line with its person', () => {
    const edits = leaveOut(draft, setOff(start, 'tent', 'ron', true), 'ron');
    expect(shown(draft, edits).some((r) => r.startsWith('tent'))).toBe(false);
    expect(shown(draft, bringBack(edits, 'ron'))).toContain('tent ron 1 off');
  });
});

describe('the request', () => {
  it('says what each held in the draft, and counts what else they hold', () => {
    const claims = [claim('chairs', 'dana', 2), claim('tent', 'dana')];
    const draft = splitDraft(
      trip({ items: [item('tent'), chairs(4)], claims, members: [member('dana', 1)] }),
    );
    const { rows } = draftRows(draft, startEdits(draft));
    expect(toLines(draft, rows)).toEqual([
      { itemId: 'chairs', userId: 'dana', list: 'bring', add: 2, held: 2 },
    ]);
    expect(heldBesides(draft, 'dana', rows)).toBe(1);
  });

  it('stops at the 200 lines one request takes', () => {
    const items = Array.from({ length: 201 }, (_, i) => item(`i${i}`, { position: i }));
    const draft = splitDraft(trip({ items }));
    const { rows, capped } = draftRows(draft, startEdits(draft));
    expect(rows).toHaveLength(200);
    expect(capped).toBe(true);
    expect(toLines(draft, rows)).toHaveLength(200);
  });
});

describe('shortOf', () => {
  it('counts lines that gave less than the draft said, not those that gave it or more', () => {
    const line = (itemId: string, held: number, add: number) => ({
      itemId,
      userId: 'dana',
      held,
      add,
    });
    const given = (itemId: string, quantity: number) => ({ itemId, userId: 'dana', quantity });
    expect(
      shortOf(
        [line('chairs', 1, 2), line('cups', 0, 2), line('tent', 0, 1), line('gone', 0, 1)],
        [given('chairs', 2), given('cups', 3), given('tent', 1)],
      ),
    ).toBe(1);
  });
});

describe('canSplit', () => {
  const items = [item('tent')];

  it('takes something missing, two people and a trip that goes on', () => {
    expect(canSplit(trip({ items }), false)).toBe(true);
    expect(canSplit(trip({ items }), true)).toBe(false);
    expect(
      canSplit(trip({ items, members: [member('dana', 1), member('noa', 2, 'pending')] }), false),
    ).toBe(false);
    expect(canSplit(trip({ items, claims: [claim('tent', 'dana')] }), false)).toBe(false);
  });

  it('counts only saved, shared items', () => {
    const others = [item('towel', { kind: 'each' }), item('pending:1')];
    expect(canSplit(trip({ items: others }), false)).toBe(false);
  });

  it('takes shopping alone, unless it is bought or being bought', () => {
    const coal = [item('coal', { list: 'buy', kind: 'qty', quantityNeeded: 3 })];
    expect(canSplit(trip({ items: coal }), false)).toBe(true);
    const inRun = [{ ...claim('coal', 'dana'), runId: 'run' }];
    expect(canSplit(trip({ items: coal, claims: inRun }), false)).toBe(false);
    const expenses = [{ id: 'e', itemIds: ['coal'] } as Expense];
    expect(canSplit(trip({ items: coal, expenses }), false)).toBe(false);
  });
});

describe('splitting the shopping too', () => {
  const buy = (id: string, categoryId?: string, extra: Partial<Item> = {}) =>
    item(id, { list: 'buy', categoryId, ...extra });
  const categories = [
    { id: 'drinks', position: 0, list: 'buy' as const },
    { id: 'meat', position: 1, list: 'buy' as const },
  ];
  const items = [
    item('tent'),
    buy('cola', 'drinks'),
    buy('beer', 'drinks', { position: 1, kind: 'qty', quantityNeeded: 6 }),
    buy('steak', 'meat', { displayQty: '2 ק״ג' }),
    buy('ice'),
  ];
  const draft = splitDraft(trip({ items, categories }));
  const start = startEdits(draft);

  it('gives the equipment first, then the shopping by category', () => {
    // Dana brings, so the others buy first; the drinks go to one of them.
    expect(shown(draft, start)).toEqual([
      'tent dana 1',
      'cola noa 1',
      'beer noa 6',
      'steak ron 1',
      'ice dana 1',
    ]);
    const { rows } = draftRows(draft, start);
    expect(toLines(draft, rows).map((l) => l.list)).toEqual(['bring', 'buy', 'buy', 'buy', 'buy']);
    expect(rows.map((r) => r.amount)).toEqual([
      undefined,
      undefined,
      undefined,
      '2 ק״ג',
      undefined,
    ]);
  });

  it('counts what people hold on both lists', () => {
    const claims = [claim('ice', 'dana'), claim('steak', 'dana')];
    expect(shown(...both(trip({ items, categories, claims })))[0]).toBe('tent noa 1');
  });

  it('gives what is left of a category to whoever has the rest of it', () => {
    const claims = [claim('cola', 'dana')];
    expect(shown(...both(trip({ items, categories, claims })))).toContain('beer dana 6');
    // A category of the other list is none here.
    const old = categories.map((c) => ({ ...c, list: 'bring' as const }));
    expect(shown(...both(trip({ items, categories: old, claims })))).not.toContain('beer dana 6');
  });

  it('keeps a category together when its buyer is left out, and gives it back', () => {
    const without = leaveOut(draft, start, 'noa');
    const drinks = draftRows(draft, without).rows.filter((r) => /cola|beer/.test(r.itemId));
    expect(drinks).toHaveLength(2);
    expect(new Set(drinks.map((r) => r.userId)).size).toBe(1);
    expect(shown(draft, bringBack(without, 'noa'))).toEqual(shown(draft, start));
  });

  it('breaks a category up only where nobody can take all of it', () => {
    // Dana took the cola out, and Ron the beer.
    const off = setOff(
      setOff(
        {
          ...start,
          chunks: [
            ...start.chunks,
            { itemId: 'cola', userId: 'dana', add: 1 },
            { itemId: 'beer', userId: 'ron', add: 1 },
          ],
        },
        'cola',
        'dana',
        true,
      ),
      'beer',
      'ron',
      true,
    );
    const rows = shown(draft, leaveOut(draft, off, 'noa'));
    expect(rows).toContain('cola ron 1');
    expect(rows).toContain('beer dana 6');
  });

  function both(data: TripData): [Draft, Edits] {
    const made = splitDraft(data);
    return [made, startEdits(made)];
  }
});

describe('everyonesPart', () => {
  const buy = (id: string, extra: Partial<Item> = {}) => item(id, { list: 'buy', ...extra });
  const bought = (...itemIds: string[]) => [{ id: 'e', itemIds } as Expense];

  it('gives each what they bring and buy, and says what is missing on both lists', () => {
    const items = [
      item('tent'),
      chairs(4, { position: 1 }),
      buy('coal', { displayQty: '2 ק״ג' }),
      buy('ice', { position: 1 }),
      item('bag', { kind: 'each', position: 2 }),
    ];
    // Six chairs is more than needed, and stays as said.
    const claims = [claim('chairs', 'noa', 6), claim('coal', 'dana')];
    expect(everyonesPart(trip({ items, claims }))).toEqual({
      people: [
        {
          userId: 'dana',
          bring: [],
          buy: [{ name: 'coal', quantity: 1, amount: '2 ק״ג' }],
        },
        { userId: 'noa', bring: [{ name: 'chairs', quantity: 6 }], buy: [] },
      ],
      each: ['bag'],
      missing: ['tent', 'ice'],
      covered: false,
    });
  });

  it('gives each their number of a quantity, and not the whole amount', () => {
    const items = [buy('ice', { kind: 'qty', quantityNeeded: 3, displayQty: '3 שקיות' })];
    const claims = [claim('ice', 'dana', 1), claim('ice', 'noa', 2)];
    expect(everyonesPart(trip({ items, claims })).people).toEqual([
      { userId: 'dana', bring: [], buy: [{ name: 'ice', quantity: 1 }] },
      { userId: 'noa', bring: [], buy: [{ name: 'ice', quantity: 2 }] },
    ]);
  });

  it('gives as something to bring what they marked as already with them', () => {
    const items = [item('tent'), buy('milk'), buy('ice', { position: 1 })];
    const claims = [
      claim('tent', 'dana'),
      { ...claim('milk', 'dana'), packed: true },
      claim('ice', 'dana'),
    ];
    expect(everyonesPart(trip({ items, claims })).people).toEqual([
      {
        userId: 'dana',
        bring: [
          { name: 'tent', quantity: 1 },
          { name: 'milk', quantity: 1 },
        ],
        buy: [{ name: 'ice', quantity: 1 }],
      },
    ]);
  });

  it('goes by the lists’ categories, and names nobody who is gone', () => {
    const items = [
      item('pan', { categoryId: 'kitchen' }),
      item('tent', { categoryId: 'sleep', position: 1 }),
      item('rope'),
    ];
    const categories = [
      { id: 'kitchen', list: 'bring' as const, name: 'kitchen', position: 1 },
      { id: 'sleep', list: 'bring' as const, name: 'sleep', position: 0 },
    ];
    const claims = [...items.map((i) => claim(i.id, 'dana')), claim('tent', 'gone')];
    const { people } = everyonesPart(trip({ items, categories, claims }));
    expect(people.map((p) => p.userId)).toEqual(['dana']);
    expect(people[0]?.bring.map((i) => i.name)).toEqual(['tent', 'pan', 'rope']);
  });

  it('leaves out what was bought, also when nobody had taken it', () => {
    const items = [buy('coal'), buy('ice', { position: 1 }), buy('cups', { kind: 'each' })];
    const data = trip({
      items,
      claims: [claim('coal', 'dana')],
      expenses: bought('coal', 'ice', 'cups'),
    });
    const parts = everyonesPart(data);
    expect(parts).toEqual({ people: [], each: [], missing: [], covered: true });
    expect(sendsParts(data, parts)).toBe(false);
  });

  it('names no pending member, and doesn’t call it covered before an item is saved', () => {
    const data = trip({
      members: [member('dana', 1), member('noa', 2, 'pending')],
      items: [item('tent'), item('pending:x')],
      claims: [claim('tent', 'dana'), claim('tent', 'noa')],
    });
    const parts = everyonesPart(data);
    expect(parts.people.map((p) => p.userId)).toEqual(['dana']);
    expect(parts).toMatchObject({ missing: [], covered: false });
    // Alone there's nobody to send parts to.
    expect(sendsParts(data, parts)).toBe(false);
    const two = { ...data, members: [member('dana', 1), member('noa', 2)] };
    expect(sendsParts(two, everyonesPart(two))).toBe(true);
  });
});
