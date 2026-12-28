import type { Item } from '@yallist/domain';
import { describe, expect, it } from 'vitest';

import { applyAction } from './reducer';
import type { TripData, TripMember } from './types';

const member = (userId: string, role: TripMember['role'] = 'member'): TripMember => ({
  userId,
  displayName: userId,
  role,
  status: 'active',
  joinedAt: '2026-11-01T10:00:00Z',
  color: '#FFD9C2',
});

const chairs: Item = {
  id: 'chairs',
  list: 'bring',
  categoryId: 'sitting',
  position: 0,
  name: 'כיסאות מתקפלים',
  kind: 'qty',
  quantityNeeded: 8,
};
const meat: Item = {
  ...chairs,
  id: 'meat',
  list: 'buy',
  name: 'בשר',
  kind: 'single',
  quantityNeeded: 1,
};

function trip(overrides: Partial<TripData> = {}): TripData {
  return {
    trip: {
      id: 't1',
      name: 'קמפינג',
      startsOn: '2026-11-13',
      endsOn: '2026-11-14',
      template: 'camp',
      cover: 'camp',
      status: 'planning',
      requireApproval: false,
      meetupText: undefined,
      meetupPoint: undefined,
      albumUrl: undefined,
      createdAt: '2026-10-24T00:00:00.000Z',
    },
    inviteToken: 'token',
    members: [member('me', 'organizer'), member('ron')],
    categories: [],
    items: [chairs, meat],
    claims: [],
    expenses: [],
    payments: [],
    runs: [],
    rides: { cars: [], own: [] },
    balances: {},
    transfers: [],
    ...overrides,
  };
}

describe('setClaim', () => {
  it('caps a claim at what is still needed, as the API will', () => {
    const t = trip({ claims: [{ itemId: 'chairs', userId: 'ron', quantity: 6 }] });
    const next = applyAction(t, { type: 'setClaim', itemId: 'chairs', quantity: 5 }, 'me');
    expect(next.claims.find((c) => c.userId === 'me')?.quantity).toBe(2);
  });

  it('removes the claim at zero', () => {
    const t = trip({ claims: [{ itemId: 'meat', userId: 'me', quantity: 1 }] });
    expect(applyAction(t, { type: 'setClaim', itemId: 'meat', quantity: 0 }, 'me').claims).toEqual(
      [],
    );
  });

  it('assigns to another member, moving it from whoever had it, and records who did', () => {
    const t = trip({ claims: [{ itemId: 'meat', userId: 'me', quantity: 1 }] });
    const next = applyAction(
      t,
      { type: 'setClaim', itemId: 'meat', quantity: 1, userId: 'ron', from: 'me' },
      'me',
    );
    expect(next.claims).toEqual([
      { itemId: 'meat', userId: 'ron', quantity: 1, assignedBy: 'me', packed: false },
    ]);
  });

  it("caps an assignment at what's still needed, and unassigns at zero", () => {
    const t = trip({ claims: [{ itemId: 'chairs', userId: 'me', quantity: 6 }] });
    const assigned = applyAction(
      t,
      { type: 'setClaim', itemId: 'chairs', quantity: 5, userId: 'ron' },
      'me',
    );
    expect(assigned.claims.find((c) => c.userId === 'ron')?.quantity).toBe(2);
    const unassigned = applyAction(
      assigned,
      { type: 'setClaim', itemId: 'chairs', quantity: 0, userId: 'ron' },
      'me',
    );
    expect(unassigned.claims).toEqual(t.claims);
  });
});

describe('setPacked', () => {
  it('packs and unpacks only my claim', () => {
    const t = trip({
      claims: [
        { itemId: 'chairs', userId: 'me', quantity: 2 },
        { itemId: 'chairs', userId: 'ron', quantity: 2 },
      ],
    });
    const packed = applyAction(t, { type: 'setPacked', itemId: 'chairs', packed: true }, 'me');
    expect(packed.claims.map((c) => [c.userId, c.packed])).toEqual([
      ['me', true],
      ['ron', undefined],
    ]);
    const unpacked = applyAction(
      packed,
      { type: 'setPacked', itemId: 'chairs', packed: false },
      'me',
    );
    expect(unpacked.claims[0]!.packed).toBe(false);
  });

  it('is cleared when I claim more, and kept when I claim less', () => {
    const t = trip({ claims: [{ itemId: 'chairs', userId: 'me', quantity: 2, packed: true }] });
    const more = applyAction(t, { type: 'setClaim', itemId: 'chairs', quantity: 3 }, 'me');
    expect(more.claims).toEqual([{ itemId: 'chairs', userId: 'me', quantity: 3, packed: false }]);
    const less = applyAction(t, { type: 'setClaim', itemId: 'chairs', quantity: 1 }, 'me');
    expect(less.claims).toEqual([{ itemId: 'chairs', userId: 'me', quantity: 1, packed: true }]);
  });
});

describe('deleteItem', () => {
  it('drops claims but keeps the expense, unlinked, so balances do not change', () => {
    const t = trip({
      claims: [{ itemId: 'meat', userId: 'me', quantity: 1 }],
      expenses: [
        {
          id: 'e1',
          itemIds: ['meat'],
          description: 'בשר',
          amountAgorot: 45000,
          paidBy: 'me',
          shares: ['me'],
        },
      ],
    });
    const next = applyAction(t, { type: 'deleteItem', itemId: 'meat' }, 'me');
    expect(next.items.map((i) => i.id)).toEqual(['chairs']);
    expect(next.claims).toEqual([]);
    expect(next.expenses).toEqual([expect.objectContaining({ id: 'e1', itemIds: [] })]);
  });

  it("keeps a shopping run's item count, so the item left isn't priced at the run's total", () => {
    const t = trip({
      expenses: [
        {
          id: 'run',
          itemIds: ['meat', 'chairs'],
          description: 'קניות · 2 פריטים',
          amountAgorot: 41290,
          paidBy: 'me',
          shares: ['me'],
        },
      ],
    });
    const next = applyAction(t, { type: 'deleteItem', itemId: 'chairs' }, 'me');
    expect(next.expenses).toEqual([
      expect.objectContaining({ itemIds: ['meat'], itemCount: 2, amountAgorot: 41290 }),
    ]);
  });
});

describe('editItem', () => {
  it('shows the edited fields at once', () => {
    const changes = {
      list: 'bring',
      name: 'צידנית',
      kind: 'qty',
      quantityNeeded: 2,
      categoryId: 'food',
    } as const;
    const next = applyAction(trip(), { type: 'editItem', itemId: 'meat', changes }, 'me');
    expect(next.items).toEqual([chairs, { ...meat, ...changes }]);
  });

  it('sets or clears a buy item’s amount, and keeps it when left out', () => {
    const changes = { ...meat, categoryId: null, displayQty: '2 ק״ג' };
    const set = applyAction(trip(), { type: 'editItem', itemId: 'meat', changes }, 'me');
    expect(set.items[1]!.displayQty).toBe('2 ק״ג');
    const cleared = { ...changes, displayQty: null };
    expect(
      applyAction(set, { type: 'editItem', itemId: 'meat', changes: cleared }, 'me').items[1]!
        .displayQty,
    ).toBeUndefined();
    const kept = { ...changes, displayQty: undefined };
    expect(
      applyAction(set, { type: 'editItem', itemId: 'meat', changes: kept }, 'me').items[1]!
        .displayQty,
    ).toBe('2 ק״ג');
  });

  it('moves the item out of its category, or waits for a new one', () => {
    const changes = { ...chairs, categoryId: null };
    const out = applyAction(trip(), { type: 'editItem', itemId: 'chairs', changes }, 'me');
    expect(out.items[0]).toEqual({ ...chairs, categoryId: undefined });
    const action = { type: 'editItem', itemId: 'chairs', changes, newCategory: 'חדש' } as const;
    expect(applyAction(trip(), action, 'me').items[0]).toEqual(chairs);
  });
});

describe('categories', () => {
  const t = () =>
    trip({
      categories: [
        { id: 'sitting', list: 'bring', name: 'ישיבה', position: 0 },
        { id: 'sleeping', list: 'bring', name: 'לינה', position: 1 },
      ],
    });

  it('renames and reorders at once', () => {
    const renamed = applyAction(
      t(),
      { type: 'editCategory', categoryId: 'sitting', name: 'כיסאות' },
      'me',
    );
    expect(renamed.categories[0]).toMatchObject({ id: 'sitting', name: 'כיסאות' });
    const colored = applyAction(
      t(),
      { type: 'editCategory', categoryId: 'sitting', color: 2 },
      'me',
    );
    expect(colored.categories[0]).toMatchObject({ id: 'sitting', name: 'ישיבה', color: 2 });
    const cleared = applyAction(
      colored,
      { type: 'editCategory', categoryId: 'sitting', color: null },
      'me',
    );
    expect(cleared.categories[0]).not.toHaveProperty('color');
    const order = ['sleeping', 'sitting'];
    const action = { type: 'reorderCategories', list: 'bring', categoryIds: order } as const;
    expect(applyAction(t(), action, 'me').categories.map((c) => [c.id, c.position])).toEqual([
      ['sitting', 1],
      ['sleeping', 0],
    ]);
  });

  it('deletes a category and keeps its items, uncategorized', () => {
    const next = applyAction(t(), { type: 'deleteCategory', categoryId: 'sitting' }, 'me');
    expect(next.categories.map((c) => c.id)).toEqual(['sleeping']);
    expect(next.items[0]).toEqual({ ...chairs, categoryId: undefined });
  });
});

describe('members', () => {
  it('approves a pending member', () => {
    const t = trip({
      members: [member('me', 'organizer'), { ...member('dana'), status: 'pending' }],
    });
    const next = applyAction(t, { type: 'approveMember', userId: 'dana' }, 'me');
    expect(next.members[1]?.status).toBe('active');
  });

  it('removes a member and frees what they took', () => {
    const t = trip({ claims: [{ itemId: 'meat', userId: 'ron', quantity: 1 }] });
    const next = applyAction(t, { type: 'removeMember', userId: 'ron' }, 'me');
    expect(next.members[1]?.status).toBe('removed');
    expect(next.claims).toEqual([]);
  });

  it('makes a member an organizer, and back, changing nothing else', () => {
    const t = trip({
      members: [member('me', 'organizer'), member('ron'), member('dana')],
      claims: [{ itemId: 'meat', userId: 'ron', quantity: 1 }],
    });
    const promoted = applyAction(t, { type: 'setRole', userId: 'ron', role: 'organizer' }, 'me');
    expect(promoted).toEqual({
      ...t,
      members: [member('me', 'organizer'), member('ron', 'organizer'), member('dana')],
    });
    const demote = { type: 'setRole', userId: 'ron', role: 'member' } as const;
    expect(applyAction(promoted, demote, 'me')).toEqual(t);
  });
});

describe('payments', () => {
  it('deletes a payment at once', () => {
    const payment = {
      id: 'p1',
      fromUser: 'ron',
      toUser: 'me',
      amountAgorot: 9000,
      createdBy: 'dana',
      createdAt: '2026-11-14T10:00:00.000Z',
    };
    const next = applyAction(
      trip({ payments: [payment] }),
      { type: 'deletePayment', paymentId: 'p1' },
      'me',
    );
    expect(next.payments).toEqual([]);
  });
});

describe('trip', () => {
  it('changes the cover at once', () => {
    expect(applyAction(trip(), { type: 'setCover', cover: 'winter' }, 'me').trip.cover).toBe(
      'winter',
    );
  });

  it('edits name and dates at once', () => {
    const edited = applyAction(
      trip(),
      {
        type: 'editTrip',
        name: 'דרום',
        startsOn: '2030-01-02',
        endsOn: '2030-01-04',
      },
      'me',
    ).trip;
    expect(edited).toMatchObject({
      name: 'דרום',
      startsOn: '2030-01-02',
      endsOn: '2030-01-04',
    });
  });

  it('leaves the fields an edit does not carry', () => {
    const before = trip();
    const edited = applyAction(before, { type: 'editTrip', name: 'דרום' }, 'me').trip;
    expect(edited).toStrictEqual({ ...before.trip, name: 'דרום' });
  });

  it('sets and clears the meetup place and its point at once', () => {
    const meetupPoint = { lat: 31.46, lng: 35.39 };
    const set = applyAction(
      trip({ trip: { ...trip().trip, albumUrl: 'https://photos.app.goo.gl/x' } }),
      { type: 'setMeetup', meetupText: 'עין גדי', meetupPoint },
      'me',
    );
    expect(set.trip).toMatchObject({ meetupText: 'עין גדי', meetupPoint });
    const cleared = applyAction(
      set,
      { type: 'setMeetup', meetupText: null, meetupPoint: null },
      'me',
    );
    expect(cleared.trip.meetupText).toBeUndefined();
    expect(cleared.trip.meetupPoint).toBeUndefined();
    // The album is its own setting.
    expect(cleared.trip.albumUrl).toBe('https://photos.app.goo.gl/x');
  });

  it('sets and clears the album at once', () => {
    const album = 'https://photos.app.goo.gl/x';
    const set = applyAction(trip(), { type: 'setAlbum', albumUrl: album }, 'me');
    expect(set.trip.albumUrl).toBe(album);
    expect(
      applyAction(set, { type: 'setAlbum', albumUrl: null }, 'me').trip.albumUrl,
    ).toBeUndefined();
  });
});

describe('changes that need a server id', () => {
  it('wait for the API', () => {
    const t = trip();
    const action = {
      type: 'addItem',
      item: { list: 'buy', name: 'אבטיח', kind: 'single', quantityNeeded: 1, categoryId: null },
      claim: 1,
    } as const;
    expect(applyAction(t, action, 'me')).toBe(t);
  });
});

describe('shopping runs', () => {
  const water: Item = { ...meat, id: 'water', name: 'מים', position: 1 };
  const run = { id: 'r1', shopperId: 'me', startedAt: '2026-11-12T08:00:00.000Z' };
  const inRun = (itemId: string, inCart?: boolean) => ({
    itemId,
    userId: 'me',
    quantity: 1,
    runId: 'r1',
    inCart,
  });

  it('adds an unclaimed item to the run, never one someone has', () => {
    const t = trip({ items: [chairs, meat, water], runs: [run] });
    const next = applyAction(t, { type: 'addToRun', runId: 'r1', itemId: 'water' }, 'me');
    expect(next.claims).toEqual([{ itemId: 'water', userId: 'me', quantity: 1, runId: 'r1' }]);
    const taken = trip({ claims: [{ itemId: 'meat', userId: 'ron', quantity: 1 }], runs: [run] });
    expect(applyAction(taken, { type: 'addToRun', runId: 'r1', itemId: 'meat' }, 'me')).toBe(taken);
  });

  it('checks my run items in and out of the cart', () => {
    const t = trip({ claims: [inRun('meat')], runs: [run] });
    const inCart = applyAction(t, { type: 'setInCart', itemId: 'meat', inCart: true }, 'me');
    expect(inCart.claims).toEqual([inRun('meat', true)]);
    const out = applyAction(inCart, { type: 'setInCart', itemId: 'meat', inCart: false }, 'me');
    expect(out.claims).toEqual([inRun('meat', undefined)]);
  });

  it('returns what is not in the cart on finish, and everything on cancel', () => {
    const t = trip({
      items: [chairs, meat, water],
      claims: [
        inRun('meat', true),
        inRun('water'),
        { itemId: 'chairs', userId: 'ron', quantity: 2 },
      ],
      runs: [run],
    });
    const finished = applyAction(
      t,
      { type: 'finishRun', runId: 'r1', amountAgorot: 100, shares: ['me'] },
      'me',
    );
    expect(finished.claims.map((c) => c.itemId)).toEqual(['meat', 'chairs']);
    expect(finished.runs).toEqual([run]);

    const cancelled = applyAction(t, { type: 'cancelRun', runId: 'r1' }, 'me');
    expect(cancelled.claims.map((c) => c.itemId)).toEqual(['chairs']);
    expect(cancelled.runs).toEqual([]);
  });
});

describe('editExpense', () => {
  const dinner = {
    id: 'e1',
    description: 'ארוחה',
    amountAgorot: 30000,
    paidBy: 'me',
    createdBy: 'me',
    shares: ['me', 'noa', 'ron'],
    parts: [{ label: 'יין', amountAgorot: 6000, shares: ['me', 'noa'] }],
    hasReceipt: true,
    itemIds: ['wine'],
  };
  const t = { ...trip(), expenses: [dinner] };

  it('changes only the fields given, keeping the receipt and items', () => {
    const edited = applyAction(
      t,
      { type: 'editExpense', expenseId: 'e1', changes: { amountAgorot: 32000, paidBy: 'noa' } },
      'me',
    );
    expect(edited.expenses).toEqual([{ ...dinner, amountAgorot: 32000, paidBy: 'noa' }]);
  });

  it('replaces the parts, and drops them when given none', () => {
    const parts = [{ label: 'בירה', amountAgorot: 2000, shares: ['ron'] }];
    const replaced = applyAction(
      t,
      { type: 'editExpense', expenseId: 'e1', changes: { parts } },
      'me',
    );
    expect(replaced.expenses[0]!.parts).toEqual(parts);
    const dropped = applyAction(
      t,
      { type: 'editExpense', expenseId: 'e1', changes: { parts: [] } },
      'me',
    );
    expect(dropped.expenses[0]).not.toHaveProperty('parts');
  });

  it('sets weights, and drops them when given none', () => {
    const weighted = applyAction(
      t,
      { type: 'editExpense', expenseId: 'e1', changes: { weights: { noa: 2 } } },
      'me',
    );
    expect(weighted.expenses[0]!.weights).toEqual({ noa: 2 });
    const equal = applyAction(
      weighted,
      { type: 'editExpense', expenseId: 'e1', changes: { weights: {} } },
      'me',
    );
    expect(equal.expenses[0]).not.toHaveProperty('weights');
  });
});
