import type { Claim, Expense, Item, Meal, Payment, Rides } from '@yallist/domain';
import { describe, expect, it } from 'vitest';

import type { TripData, TripMember } from '@/state/types';

import { deriveTrip } from './derive';
import { deriveRecap, recapShareText } from './recap';
import { deriveRides } from './rides';

const LAST = '2026-12-31';
const AFTER = '2027-01-01';

const member = (
  userId: string,
  role: TripMember['role'] = 'member',
  status: TripMember['status'] = 'active',
): TripMember => ({
  userId,
  displayName: userId,
  role,
  status,
  joinedAt: '2026-11-01T10:00:00Z',
  color: '#FFD9C2',
});
const item = (name: string, list: Item['list'] = 'bring', kind: Item['kind'] = 'single') =>
  ({ id: name, name, list, kind, quantityNeeded: 1, position: 0 }) as Item;
const claim = (itemId: string, userId = 'me') =>
  ({ itemId, userId, quantity: 1, packed: false }) as Claim;
const expense = (amountAgorot: number, itemIds: string[] = []): Expense => ({
  id: `e${amountAgorot}`,
  itemIds,
  description: 'x',
  amountAgorot,
  paidBy: 'me',
  shares: ['me'],
});
const transfer = (from: string, to: string, amountAgorot = 1000) => ({ from, to, amountAgorot });
const meal: Meal = { id: 'm', day: LAST, slot: 'dinner', name: 'm', cooks: [] };

interface Setup {
  day?: string;
  names?: string[];
  former?: string[];
  organizer?: boolean;
  album?: string;
  items?: Item[];
  claims?: Claim[];
  expenses?: Expense[];
  payments?: Payment[];
  transfers?: ReturnType<typeof transfer>[];
  companions?: Record<string, number> | null;
  meals?: Meal[];
  /** An API from before them. */
  old?: ('rides' | 'meals')[];
}

function see(setup: Setup = {}) {
  return load(setup).recap;
}

function load({
  day = AFTER,
  names = ['dana', 'me', 'noa'],
  former = [],
  organizer = false,
  album,
  items = [],
  claims = [],
  expenses = [],
  payments = [],
  transfers = [],
  companions = {},
  meals = [],
  old = [],
}: Setup = {}) {
  const rides = { cars: [], own: [], ...(companions && { companions }) } as unknown as Rides;
  const data = {
    trip: { name: 'קמפינג', startsOn: '2026-12-30', endsOn: LAST, albumUrl: album },
    members: [
      ...names.map((n) => member(n, organizer && n === 'me' ? 'organizer' : 'member')),
      ...former.map((n) => member(n, 'member', 'removed')),
    ],
    items,
    claims,
    expenses,
    payments,
    runs: [],
    transfers,
    rides: old.includes('rides') ? undefined : rides,
    meals: old.includes('meals') ? undefined : meals,
  } as unknown as TripData;
  const view = deriveTrip(data, 'me');
  return { data, view, recap: deriveRecap(data, view, deriveRides(data, view, 'me'), day) };
}

describe('deriveRecap', () => {
  it('is there only from the day after', () => {
    expect(see({ day: '2026-12-29' })).toBeUndefined();
    expect(see({ day: LAST })).toBeUndefined();
    expect(see()).toBeDefined();
  });

  it('puts me first among the faces, not in who took what', () => {
    const recap = see({
      items: [item('אוהל'), item('פנס')],
      claims: [claim('אוהל', 'me'), claim('פנס', 'dana')],
    });
    expect(recap?.people).toEqual({
      ids: ['me', 'dana', 'noa'],
      count: '3 משתתפים',
      total: 3,
    });
    expect(recap?.took.map((p) => p.userId)).toEqual(['dana', 'me']);
  });

  it('counts companions, and members only on an old API', () => {
    const companions = { me: 2, dana: 1 };
    expect(see({ companions })?.people?.count).toBe('6 אנשים');
    expect(see({ companions: null })?.people?.count).toBe('3 משתתפים');
    expect(see({ old: ['rides'] })?.people?.count).toBe('3 משתתפים');
  });

  it('takes bring items and only bought buy items', () => {
    const recap = see({
      items: [item('קפה', 'buy'), item('קרח', 'buy'), item('אוהל')],
      claims: [claim('קפה'), claim('קרח'), claim('אוהל')],
      expenses: [expense(100, ['קרח'])],
    });
    expect(recap?.took).toEqual([{ userId: 'me', names: ['אוהל', 'קרח'] }]);
    expect(recap?.list).toEqual({ tab: 'bring', part: 'shared', filter: 'all' });
  });

  it('leaves out "each" items and former members', () => {
    const recap = see({
      former: ['gil'],
      items: [item('שק שינה', 'bring', 'each'), item('אוהל')],
      claims: [claim('שק שינה'), claim('אוהל', 'gil')],
    });
    expect(recap?.took).toEqual([]);
    expect(recap?.people?.ids).not.toContain('gil');
  });

  it('every row of the settle table', () => {
    const settle = (setup: Setup) => see(setup)?.settle;
    const spent = [expense(100)];
    expect(settle({ expenses: spent, transfers: [transfer('me', 'noa', 12000)] })).toEqual({
      kind: 'owe',
      agorot: 12000,
    });
    expect(settle({ expenses: spent, transfers: [transfer('noa', 'me', 8000)] })).toEqual({
      kind: 'owed',
      agorot: 8000,
    });
    expect(
      settle({ expenses: spent, transfers: [transfer('noa', 'dana'), transfer('gil', 'dana')] }),
    ).toEqual({ kind: 'square', open: 2 });
    // Mine net to nothing but are open: not everyone is sorted.
    expect(
      settle({ expenses: spent, transfers: [transfer('me', 'noa'), transfer('dana', 'me')] }),
    ).toEqual({ kind: 'square', open: 2 });
    expect(settle({ expenses: spent })).toEqual({ kind: 'settled' });
    expect(settle({})).toBeUndefined();
  });

  it("counts a former member's transfer in mine", () => {
    const recap = see({ former: ['gil'], transfers: [transfer('gil', 'me', 700)] });
    expect(recap?.settle).toEqual({ kind: 'owed', agorot: 700 });
  });

  it('alone: no faces, no list, settle row only with a transfer', () => {
    const alone: Setup = {
      names: ['me'],
      former: ['gil'],
      items: [item('אוהל')],
      claims: [claim('אוהל')],
      expenses: [expense(500)],
    };
    const recap = see(alone);
    expect(recap).toMatchObject({ took: [], total: 500 });
    expect(recap?.people).toBeUndefined();
    expect(recap?.settle).toBeUndefined();
    expect(see({ ...alone, transfers: [transfer('me', 'gil')] })?.settle?.kind).toBe('owe');
  });

  it('alone with companions: only the count', () => {
    const recap = see({ names: ['me'], companions: { me: 3 } });
    expect(recap?.people).toEqual({ ids: [], count: '4 אנשים', total: 4 });
  });

  it('no expenses: one link', () => {
    const recap = see();
    expect(recap).toMatchObject({ noExpenses: true });
    expect(recap?.total).toBeUndefined();
    expect(recap?.settle).toBeUndefined();
  });

  it('payments only: settle row, no total', () => {
    const recap = see({ payments: [{} as Payment] });
    expect(recap).toMatchObject({ noExpenses: false, settle: { kind: 'settled' } });
    expect(recap?.total).toBeUndefined();
  });

  it('album for organizer and member', () => {
    expect(see()?.album).toBeUndefined();
    expect(see({ organizer: true })?.album).toBe('add');
    expect(see({ album: 'https://photos.app.goo.gl/x' })?.album).toBe('open');
  });

  it('menu only with meals', () => {
    expect(see()?.menu).toBe(false);
    expect(see({ old: ['meals'] })?.menu).toBe(false);
    expect(see({ meals: [meal] })?.menu).toBe(true);
  });

  it('opens the buy list when nothing was brought', () => {
    const recap = see({
      items: [item('קפה', 'buy'), item('אוהל')],
      claims: [claim('קפה')],
      expenses: [expense(100, ['קפה'])],
    });
    expect(recap?.list).toEqual({ tab: 'buy', filter: 'all' });
  });
});

describe('recapShareText', () => {
  const share = (setup: Setup) => {
    const { data, view, recap } = load(setup);
    return recapShareText(data.trip, view, recap!, 'https://yallist.example');
  };

  it('tells the trip by names, mine too, and no debts', () => {
    const text = share({
      items: [item('אוהל')],
      claims: [claim('אוהל')],
      expenses: [expense(64000)],
      transfers: [transfer('noa', 'me', 12300)],
    });
    expect(text).toContain('3 משתתפים: me, dana ו־noa');
    expect(text).toContain('me: \u2067אוהל\u2069');
    expect(text).toContain('₪640');
    expect(text).not.toContain('123');
  });

  it('has nothing to tell of a trip alone with nothing in it', () => {
    expect(share({ names: ['me'] })).toBeUndefined();
  });
});
