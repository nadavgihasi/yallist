import type { Item, Meal } from '@yallist/domain';
import { describe, expect, it } from 'vitest';

import { applyAction, isPending, type Action } from './reducer';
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
      splitByPeople: false,
      meetupText: undefined,
      meetupPoint: undefined,
      meetupTime: null,
      stay: { place: null, checkIn: null, checkOut: null, note: null },
      albumUrl: undefined,
      startedFrom: undefined,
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
    rides: { cars: [], own: [], companions: {} },
    meals: [],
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
    const newCategory = { id: 'c9', name: 'חדש' };
    const action = { type: 'editItem', itemId: 'chairs', changes, newCategory } as const;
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
      { type: 'setMeetup', place: { meetupText: 'עין גדי', meetupPoint } },
      'me',
    );
    expect(set.trip).toMatchObject({ meetupText: 'עין גדי', meetupPoint });
    const cleared = applyAction(
      set,
      { type: 'setMeetup', place: { meetupText: null, meetupPoint: null } },
      'me',
    );
    expect(cleared.trip.meetupText).toBeUndefined();
    expect(cleared.trip.meetupPoint).toBeUndefined();
    // The album is its own setting.
    expect(cleared.trip.albumUrl).toBe('https://photos.app.goo.gl/x');
  });

  it('keeps the hour to meet when only the place changes, and the place when only the hour does', () => {
    const meet = (data: TripData, change: Omit<Extract<Action, { type: 'setMeetup' }>, 'type'>) =>
      applyAction(data, { type: 'setMeetup', ...change }, 'me');
    const hour = meet(trip(), { meetupTime: '08:30' });
    expect(hour.trip).toMatchObject({ meetupText: undefined, meetupTime: '08:30' });
    const both = meet(hour, { place: { meetupText: 'עין גדי', meetupPoint: null } });
    expect(both.trip).toMatchObject({ meetupText: 'עין גדי', meetupTime: '08:30' });
    const noHour = meet(both, { meetupTime: null });
    expect(noHour.trip).toMatchObject({ meetupText: 'עין גדי', meetupTime: null });
  });

  it('changes only what was sent of where the group sleeps', () => {
    const first = applyAction(
      trip(),
      { type: 'setStay', stay: { place: 'צימר', checkIn: '15:00' } },
      'me',
    );
    const next = applyAction(first, { type: 'setStay', stay: { place: null, note: 'קוד' } }, 'me');
    expect(next.trip.stay).toEqual({ place: null, checkIn: '15:00', checkOut: null, note: 'קוד' });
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

describe('new rows, before the API answers', () => {
  const at = '2026-11-01T12:00:00.000Z';
  const by = { createdBy: 'me', createdAt: at };
  const melon = {
    type: 'addItem' as const,
    id: 'i9',
    item: {
      list: 'buy' as const,
      name: 'אבטיח',
      kind: 'single' as const,
      quantityNeeded: 1,
      categoryId: null,
    },
    claim: 0,
    at,
  };
  const row = { id: 'i9', list: 'buy', name: 'אבטיח', kind: 'single', quantityNeeded: 1, ...by };
  const food = { id: 'food', list: 'buy' as const, name: 'פירות', position: 2 };

  it('puts an item last on its list, once however often applied', () => {
    const once = applyAction(trip(), melon, 'me');
    expect(once.items.at(-1)).toEqual({ ...row, position: 1 });
    expect(once.claims).toEqual([]);
    expect(applyAction(once, melon, 'me')).toEqual(once);
  });

  it('keeps its rule, meal and amount, and claims no more than it needs', () => {
    const pots = {
      list: 'bring' as const,
      name: 'סיר',
      kind: 'qty' as const,
      quantityNeeded: 5,
      perPeople: 2,
      categoryId: 'sitting',
      mealId: 'm1',
      displayQty: '2 ק״ג',
    };
    const next = applyAction(trip(), { ...melon, item: pots, claim: 5 }, 'me');
    // Two members, one for every two.
    expect(next.items.at(-1)).toEqual({
      ...pots,
      ...by,
      id: 'i9',
      position: 1,
      quantityNeeded: 1,
    });
    expect(next.claims).toEqual([{ itemId: 'i9', userId: 'me', quantity: 1 }]);
  });

  it('makes the new category first, or takes the one of that name', () => {
    const add = { ...melon, newCategory: { id: 'c9', name: 'פירות' } };
    const made = applyAction(trip(), add, 'me');
    expect(made.categories).toEqual([{ id: 'c9', list: 'buy', name: 'פירות', position: 0 }]);
    expect(made.items.at(-1)).toMatchObject({ categoryId: 'c9' });
    const had = applyAction(trip({ categories: [food] }), add, 'me');
    expect(had.categories).toEqual([food]);
    expect(had.items.at(-1)).toMatchObject({ categoryId: 'food' });
  });

  it('puts one added in the store into my run, whole', () => {
    const next = applyAction(trip(), { ...melon, runId: 'r1' }, 'me');
    expect(next.claims).toEqual([{ itemId: 'i9', userId: 'me', quantity: 1, runId: 'r1' }]);
  });

  it('puts a category last on its list, once', () => {
    const add: Action = { type: 'addCategory', id: 'c9', list: 'buy', name: 'שתייה', color: 3 };
    const once = applyAction(trip({ categories: [food] }), add, 'me');
    expect(once.categories).toEqual([
      food,
      { id: 'c9', list: 'buy', name: 'שתייה', color: 3, position: 3 },
    ]);
    expect(applyAction(once, add, 'me')).toEqual(once);
  });

  it('adds an expense, its item bought', () => {
    const expense = {
      id: 'e1',
      description: 'בשר',
      amountAgorot: 900,
      paidBy: 'me',
      shares: ['me'],
      itemId: 'meat',
    };
    const add: Action = { type: 'addExpense', expense, at };
    const once = applyAction(trip(), add, 'me');
    const { itemId: _, ...fields } = expense;
    expect(once.expenses).toEqual([
      { ...fields, itemIds: ['meat'], itemCount: 1, hasReceipt: false, ...by },
    ]);
    expect(applyAction(once, add, 'me')).toEqual(once);
  });

  it('records a payment, by me or for another', () => {
    const add: Action = { type: 'recordPayment', id: 'p1', toUser: 'ron', amountAgorot: 500, at };
    const once = applyAction(trip(), add, 'me');
    expect(once.payments).toEqual([
      { id: 'p1', fromUser: 'me', toUser: 'ron', amountAgorot: 500, ...by },
    ]);
    expect(applyAction(once, add, 'me')).toEqual(once);
    const theirs = applyAction(trip(), { ...add, fromUser: 'ron', toUser: 'me' }, 'me');
    expect(theirs.payments[0]).toMatchObject({ fromUser: 'ron', createdBy: 'me' });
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

  it('takes what I said I would buy into the run, and leaves it mine unless bought', () => {
    const packs: Item = { ...water, kind: 'qty', quantityNeeded: 6 };
    const mine = { itemId: 'water', userId: 'me', quantity: 2 };
    const t = trip({ items: [packs], claims: [mine], runs: [run] });
    const taken = applyAction(t, { type: 'addToRun', runId: 'r1', itemId: 'water' }, 'me');
    expect(taken.claims).toEqual([{ ...mine, quantity: 6, runId: 'r1', heldQuantity: 2 }]);
    const finish: Action = { type: 'finishRun', runId: 'r1', amountAgorot: 100, shares: ['me'] };
    expect(applyAction(taken, finish, 'me').claims).toEqual([mine]);
    expect(applyAction(taken, { type: 'cancelRun', runId: 'r1' }, 'me').claims).toEqual([mine]);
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

describe('rides', () => {
  const car = (driverId: string, riders: string[] = [], seats = 3) => ({ driverId, seats, riders });
  const withRides = (cars: ReturnType<typeof car>[], own: string[] = []) =>
    trip({ rides: { cars, own, companions: {} } });
  const rides = (t: TripData, action: Action) => applyAction(t, action, 'me').rides;
  const offer = (seats = 3, place: string | null = null, leavesAt: string | null = null) =>
    ({ type: 'setRide', ride: { kind: 'car', seats, place, leavesAt } }) as const;
  const sit = (driverId: string) =>
    ({ type: 'setRide', ride: { kind: 'seat', driverId } }) as const;
  const own = { type: 'setRide', ride: { kind: 'own' } } as const;

  it('adds my car last, in place of my seat or "on my own"', () => {
    const t = withRides([car('ron', ['me'])]);
    expect(rides(t, offer(2, 'תל אביב', '09:00'))).toEqual({
      cars: [car('ron'), { ...car('me', [], 2), place: 'תל אביב', leavesAt: '09:00' }],
      own: [],
      companions: {},
    });
    expect(rides(withRides([], ['me', 'ron']), offer())).toEqual({
      cars: [car('me')],
      own: ['ron'],
      companions: {},
    });
  });

  it('changes my car in place, keeping its riders', () => {
    const t = trip({
      rides: {
        cars: [{ ...car('me', ['noa']), place: 'חיפה', leavesAt: '08:00' }, car('ron')],
        own: [],
        companions: {},
      },
    });
    expect(rides(t, offer(4))).toEqual({
      cars: [car('me', ['noa'], 4), car('ron')],
      own: [],
      companions: {},
    });
  });

  it('takes a seat last in the car, leaving the one I had', () => {
    const t = withRides([car('ron', ['me', 'noa']), car('dana', ['gil'])], ['tal']);
    expect(rides(t, sit('dana'))).toEqual({
      cars: [car('ron', ['noa']), car('dana', ['gil', 'me'])],
      own: ['tal'],
      companions: {},
    });
    expect(rides(withRides([car('ron')], ['me']), sit('ron'))).toEqual({
      cars: [car('ron', ['me'])],
      own: [],
      companions: {},
    });
  });

  it.each([
    ['there is no such car', withRides([car('ron')]), 'dana'],
    ['it is full', withRides([car('ron', ['noa'], 1)], ['me']), 'ron'],
    ['I drive', withRides([car('me'), car('ron')]), 'ron'],
    ['I am already in it', withRides([car('ron', ['me', 'noa'])]), 'ron'],
  ])('keeps the rides when %s', (_, t, driverId) => {
    expect(rides(t, sit(driverId))).toEqual(t.rides);
  });

  it('marks me as coming on my own, unless I drive', () => {
    expect(rides(withRides([car('ron', ['me'])]), own)).toEqual({
      cars: [car('ron')],
      own: ['me'],
      companions: {},
    });
    const driving = withRides([car('me', ['noa'])]);
    expect(rides(driving, own)).toEqual(driving.rides);
  });

  it('drops my ride only of the kind I saw, with the riders of a car', () => {
    const driving = withRides([car('me', ['noa']), car('ron')]);
    expect(rides(driving, { type: 'dropRide', kind: 'seat' })).toEqual(driving.rides);
    expect(rides(driving, { type: 'dropRide', kind: 'own' })).toEqual(driving.rides);
    expect(rides(driving, { type: 'dropRide', kind: 'car' })).toEqual({
      cars: [car('ron')],
      own: [],
      companions: {},
    });
    const seated = withRides([car('ron', ['me'])]);
    expect(rides(seated, { type: 'dropRide', kind: 'car' })).toEqual(seated.rides);
    expect(rides(seated, { type: 'dropRide', kind: 'seat' })).toEqual({
      cars: [car('ron')],
      own: [],
      companions: {},
    });
    expect(rides(withRides([], ['me']), { type: 'dropRide', kind: 'own' })).toEqual({
      cars: [],
      own: [],
      companions: {},
    });
  });

  it("drops a removed member's car, seat and word", () => {
    const t = withRides([car('ron', ['noa']), car('dana', ['ron'])], ['ron']);
    expect(rides(t, { type: 'removeMember', userId: 'ron' })).toEqual({
      cars: [car('dana')],
      own: [],
      companions: {},
    });
    expect(rides(t, { type: 'declineMember', userId: 'ron' })).toEqual(t.rides);
  });

  it('leaves a trip without rides, from an older API, as it is', () => {
    const t = trip();
    delete (t as Partial<TripData>).rides;
    for (const action of [offer(), sit('ron'), own]) {
      expect(applyAction(t, action, 'me')).toBe(t);
    }
    expect(applyAction(t, { type: 'dropRide', kind: 'car' }, 'me')).toBe(t);
    const removed = applyAction(t, { type: 'removeMember', userId: 'ron' }, 'me');
    expect(removed).not.toHaveProperty('rides');
  });

  const add = (count: number) => ({ type: 'setCompanions', count }) as const;
  const bringing = (
    cars: ReturnType<typeof car>[],
    companions: Record<string, number>,
    own: string[] = [],
  ) => trip({ rides: { cars, own, companions } });
  const after = (t: TripData, action: Action) => rides(t, action).companions;

  it('sets how many come with me, with 0 as none', () => {
    const t = bringing([], { noa: 1 });
    expect(after(t, add(2))).toEqual({ noa: 1, me: 2 });
    expect(after(bringing([], { noa: 1, me: 2 }), add(0))).toEqual({ noa: 1 });
  });

  it('adds nobody past the seats of the car I sit in, and still lets them go', () => {
    const t = bringing([car('ron', ['me', 'noa'], 4)], { noa: 1 });
    expect(after(t, add(1))).toEqual({ noa: 1, me: 1 });
    expect(after(t, add(2))).toEqual({ noa: 1 });
    const over = bringing([car('ron', ['me'], 2)], { me: 4 });
    expect(after(over, add(3))).toEqual({ me: 3 });
    expect(after(over, add(5))).toEqual({ me: 4 });
    // A driver's take none of the seats.
    expect(after(bringing([car('me', ['noa'], 1)], {}), add(5))).toEqual({ me: 5 });
  });

  it('takes a seat only where all who come with me fit', () => {
    const t = bringing([car('ron', ['noa'])], { me: 1, noa: 1 });
    expect(rides(t, sit('ron'))).toEqual(t.rides);
    const room = bringing([car('ron', ['noa'])], { me: 1 });
    expect(rides(room, sit('ron')).cars).toEqual([car('ron', ['noa', 'me'])]);
  });

  it.each<[string, Action]>([
    ['offering a car', offer()],
    ['taking a seat', sit('dana')],
    ['coming alone', own],
    ['dropping my seat', { type: 'dropRide', kind: 'seat' }],
  ])('keeps every number on %s', (_, action) => {
    const t = bringing([car('ron', ['me']), car('dana')], { me: 1, ron: 2 });
    expect(after(t, action)).toEqual({ me: 1, ron: 2 });
  });

  it("drops a removed member's number", () => {
    const t = bringing([car('ron', ['noa'])], { ron: 2, noa: 1 });
    expect(after(t, { type: 'removeMember', userId: 'ron' })).toEqual({ noa: 1 });
  });

  it('keeps no number for an API from before them', () => {
    const t = trip({ rides: { cars: [car('ron')], own: [] } as unknown as TripData['rides'] });
    expect(applyAction(t, add(2), 'me').rides).toEqual(t.rides);
    expect(rides(t, sit('ron'))).not.toHaveProperty('companions');
    expect(rides(t, sit('ron')).cars).toEqual([car('ron', ['me'])]);
  });
});

describe('setSplitByPeople', () => {
  const set = (t: TripData, on: boolean) =>
    applyAction(t, { type: 'setSplitByPeople', on }, 'me').trip;

  it('turns the setting on and off', () => {
    const off = trip();
    expect(set(off, true).splitByPeople).toBe(true);
    const on = trip({ trip: { ...off.trip, splitByPeople: true } });
    expect(set(on, false).splitByPeople).toBe(false);
  });

  it('does nothing for a trip from an API without it', () => {
    const { splitByPeople: _old, ...rest } = trip().trip;
    const old = trip({ trip: rest as TripData['trip'] });
    expect(applyAction(old, { type: 'setSplitByPeople', on: true }, 'me')).toEqual(old);
  });
});

describe('meals', () => {
  const meal = (id: string, day: string, slot: Meal['slot'], cooks: string[] = []): Meal => ({
    id,
    day,
    slot,
    name: id,
    cooks,
  });
  const lunch = meal('lunch', '2026-11-13', 'lunch', ['ron']);
  const dinner = meal('dinner', '2026-11-13', 'dinner', ['ron']);
  const t = trip({ meals: [lunch, dinner] });
  const ids = (data: TripData) => data.meals.map((m) => m.id);
  const cook = (mealId: string, cooks: { add: string[]; remove: string[] }): Action => ({
    type: 'editMeal',
    mealId,
    changes: {},
    cooks,
  });

  it('adds a meal in its place in the day, once', () => {
    const add: Action = { type: 'addMeal', meal: meal('eggs', '2026-11-13', 'breakfast') };
    const next = applyAction(t, add, 'me');
    expect(ids(next)).toEqual(['eggs', 'lunch', 'dinner']);
    expect(ids(applyAction(next, add, 'me'))).toEqual(['eggs', 'lunch', 'dinner']);
    const second = applyAction(t, { ...add, meal: meal('soup', '2026-11-13', 'lunch') }, 'me');
    expect(ids(second)).toEqual(['lunch', 'soup', 'dinner']);
  });

  it('changes only the fields given, and moves the meal to its new place', () => {
    const next = applyAction(
      t,
      {
        type: 'editMeal',
        mealId: 'lunch',
        changes: { day: '2026-11-14' },
        cooks: { add: [], remove: [] },
      },
      'me',
    );
    expect(ids(next)).toEqual(['dinner', 'lunch']);
    expect(next.meals[1]).toEqual({ ...lunch, day: '2026-11-14' });
  });

  it('adds and removes cooks beside the others, however often it runs', () => {
    const joined = applyAction(t, cook('dinner', { add: ['me'], remove: [] }), 'me');
    const again = applyAction(joined, cook('dinner', { add: ['me'], remove: [] }), 'me');
    expect(again.meals[1]!.cooks).toEqual(['ron', 'me']);
    const left = applyAction(again, cook('dinner', { add: [], remove: ['me'] }), 'me');
    expect(left.meals[1]!.cooks).toEqual(['ron']);
  });

  it('deletes a meal, and leaves a missing one alone', () => {
    expect(ids(applyAction(t, { type: 'deleteMeal', mealId: 'lunch' }, 'me'))).toEqual(['dinner']);
    expect(ids(applyAction(t, { type: 'deleteMeal', mealId: 'gone' }, 'me'))).toEqual(ids(t));
    expect(applyAction(t, cook('gone', { add: ['me'], remove: [] }), 'me').meals).toEqual(t.meals);
  });

  it('keeps the ingredients of a deleted meal, as items of no meal', () => {
    const [first, second] = t.items;
    const data = {
      ...t,
      items: [
        { ...first!, mealId: 'lunch' },
        { ...second!, mealId: 'dinner' },
      ],
    };
    const next = applyAction(data, { type: 'deleteMeal', mealId: 'lunch' }, 'me');
    expect(next.items.map((i) => i.mealId)).toEqual([undefined, 'dinner']);
  });

  it('takes a removed member out of the kitchen', () => {
    const next = applyAction(t, { type: 'removeMember', userId: 'ron' }, 'me');
    expect(next.meals.map((m) => m.cooks)).toEqual([[], []]);
  });

  it('moves with the trip, but not when its length or only its name changes', () => {
    const edit = (fields: object) =>
      applyAction(t, { type: 'editTrip', ...fields }, 'me').meals.map((m) => m.day);
    const moved = { startsOn: '2026-11-29', endsOn: '2026-11-30' };
    expect(edit(moved)).toEqual(['2026-11-29', '2026-11-29']);
    expect(edit({ endsOn: '2026-11-15' })).toEqual(['2026-11-13', '2026-11-13']);
    expect(edit({ name: 'אחר' })).toEqual(['2026-11-13', '2026-11-13']);
  });

  it('takes items on a meal just added, unless the API doesn’t', () => {
    const add: Action = { type: 'addMeal', meal: meal('eggs', '2026-11-13', 'breakfast') };
    expect(applyAction(t, add, 'me').meals[0]!.takesItems).toBe(false);
    const takes = trip({ meals: [{ ...lunch, takesItems: true }] });
    expect(applyAction(takes, add, 'me').meals[0]!.takesItems).toBe(true);
  });

  it('keeps the meal of an edited item unless the change names one', () => {
    const data = trip({ meals: [lunch], items: [{ ...trip().items[0]!, mealId: 'lunch' }] });
    const { id, list, name, kind, quantityNeeded } = data.items[0]!;
    const edit = (mealId?: string | null) =>
      applyAction(
        data,
        {
          type: 'editItem',
          itemId: id,
          changes: {
            list,
            name,
            kind,
            quantityNeeded,
            categoryId: null,
            ...(mealId !== undefined && { mealId }),
          },
        },
        'me',
      ).items[0]!.mealId;
    expect(edit()).toBe('lunch');
    expect(edit('dinner')).toBe('dinner');
    expect(edit(null)).toBeUndefined();
  });

  it('shows typed ingredients at once, and links what a list has on no meal', () => {
    const onion = { ...trip().items[0]!, id: 'onion', list: 'buy' as const, name: 'בצל' };
    const salt = { ...onion, id: 'salt', name: 'מלח', position: 1, mealId: 'dinner' };
    const data = trip({
      meals: [lunch, dinner],
      items: [onion, salt],
      categories: [{ id: 'veg', list: 'buy', name: 'ירקות', position: 0 }],
    });
    const line = (name: string) => ({
      list: 'buy' as const,
      name,
      kind: 'single' as const,
      quantityNeeded: 1,
      category: 'ירקות',
    });
    const action: Action = {
      type: 'addIngredients',
      mealId: 'lunch',
      items: ['בצל', 'מלח', 'שום'].map(line),
      id: 'a1',
      at: '2026-11-01T10:00:00.000Z',
    };
    const next = applyAction(data, action, 'me');
    expect(next.items.map((i) => [i.name, i.mealId])).toEqual([
      ['בצל', 'lunch'],
      ['מלח', 'dinner'],
      ['שום', 'lunch'],
    ]);
    expect(next.items[2]).toMatchObject({ categoryId: 'veg', position: 2, createdBy: 'me' });
    expect(isPending(next.items[2]!.id)).toBe(true);
    expect(isPending(next.items[0]!.id)).toBe(false);
    // Nothing is added twice.
    expect(applyAction(next, action, 'me').items).toEqual(next.items);
    // Deleted meanwhile: they go in all the same, on no meal.
    const gone = applyAction(data, { ...action, mealId: 'gone' }, 'me');
    expect(gone.items.map((i) => i.mealId)).toEqual([undefined, 'dinner', undefined]);
  });

  it('changes nothing with an API from before meals', () => {
    const { meals: _, ...rest } = t;
    const old = rest as TripData;
    for (const action of [
      { type: 'addMeal', meal: lunch },
      { type: 'deleteMeal', mealId: 'lunch' },
      cook('lunch', { add: ['me'], remove: [] }),
      { type: 'removeMember', userId: 'ron' },
      { type: 'editTrip', startsOn: '2026-11-14', endsOn: '2026-11-15' },
    ] satisfies Action[]) {
      expect(applyAction(old, action, 'me')).not.toHaveProperty('meals');
    }
  });
});

describe('a quantity that follows the group', () => {
  // One for every two: two people need one.
  const tents: Item = { ...chairs, id: 'tents', quantityNeeded: 1, perPeople: 2 };
  const withTents = (overrides: Partial<TripData> = {}) =>
    trip({
      members: [member('me', 'organizer'), member('ron'), { ...member('dana'), status: 'pending' }],
      items: [chairs, tents],
      ...overrides,
    });
  const needs = (data: TripData) => data.items.map((i) => i.quantityNeeded);

  it('is worked out again after each change of who is coming', () => {
    let t = withTents();
    const after = (action: Action) => needs((t = applyAction(t, action, 'me')));
    expect(after({ type: 'setCompanions', count: 3 })).toEqual([8, 3]);
    expect(after({ type: 'approveMember', userId: 'dana' })).toEqual([8, 3]);
    expect(after({ type: 'setCompanions', count: 4 })).toEqual([8, 4]);
    expect(after({ type: 'removeMember', userId: 'ron' })).toEqual([8, 3]);
    expect(after({ type: 'setCompanions', count: 0 })).toEqual([8, 1]);
  });

  it('leaves the trip as it was where nothing changes', () => {
    const t = withTents();
    expect(applyAction(t, { type: 'setInCart', itemId: 'x', inCart: true }, 'me').items).toBe(
      t.items,
    );
    expect(applyAction(t, { type: 'startRun', itemIds: [] }, 'me')).toBe(t);
  });

  it('takes the rule from an edit, and drops it for a fixed number or another kind', () => {
    const edit = (changes: Partial<Extract<Action, { type: 'editItem' }>['changes']>) =>
      applyAction(
        withTents({ rides: { cars: [], own: [], companions: { me: 4 } } }),
        {
          type: 'editItem',
          itemId: 'tents',
          changes: {
            list: 'bring',
            name: 'אוהלים',
            kind: 'qty',
            quantityNeeded: 6,
            categoryId: null,
            ...changes,
          },
        },
        'me',
      ).items[1]!;
    expect(edit({ perPeople: 1 })).toMatchObject({ quantityNeeded: 6, perPeople: 1 });
    expect(edit({ perPeople: 3, quantityNeeded: 9 })).toMatchObject({ quantityNeeded: 2 });
    const fixed = edit({ perPeople: null, quantityNeeded: 5 });
    expect(fixed.quantityNeeded).toBe(5);
    expect(fixed.perPeople).toBeUndefined();
    const single = edit({ kind: 'single', quantityNeeded: 1 });
    expect(single.quantityNeeded).toBe(1);
    expect(single.perPeople).toBeUndefined();
  });

  it('keeps what a shopper already had when their run takes it', () => {
    const t = withTents({
      items: [{ ...tents, list: 'buy' }],
      claims: [{ itemId: 'tents', userId: 'me', quantity: 3 }],
    });
    const next = applyAction(t, { type: 'addToRun', runId: 'r', itemId: 'tents' }, 'me');
    expect(next.claims).toMatchObject([{ quantity: 3, heldQuantity: 3, runId: 'r' }]);
  });
});
