import type { Car, Claim, Item, Meal, Rides } from '@yallist/domain';
import { describe, expect, it } from 'vitest';

import { he } from '@/i18n/he';
import { isolate, ltr } from '@/lib/bidi';
import type { TripData, TripMember } from '@/state/types';

import { deriveTrip } from './derive';
import { derivePlan } from './plan';
import { deriveRides } from './rides';

const RLM = '\u200F';
const FIRST = '2026-12-30';
const BEFORE = '2026-12-29';

const member = (userId: string, role: TripMember['role'] = 'member'): TripMember => ({
  userId,
  displayName: userId,
  role,
  status: 'active',
  joinedAt: '2026-11-01T10:00:00Z',
  color: '#FFD9C2',
});
const car = (driverId: string, riders: string[] = [], extra: Partial<Car> = {}): Car => ({
  driverId,
  seats: 3,
  riders,
  ...extra,
});
const item = (name: string, list: Item['list'] = 'bring', kind: Item['kind'] = 'single') =>
  ({ id: name, name, list, kind, quantityNeeded: 1, position: 0 }) as Item;
const claim = (itemId: string, userId = 'me') =>
  ({ itemId, userId, quantity: 1, packed: false }) as Claim;
const meal = (name: string, cooks: string[] = []): Meal => ({
  id: name,
  day: FIRST,
  slot: 'dinner',
  name,
  cooks,
});

interface Setup {
  day?: string;
  names?: string[];
  organizer?: boolean;
  place?: string;
  meetupTime?: string | null;
  items?: Item[];
  claims?: Claim[];
  cars?: Car[];
  own?: string[];
  companions?: Record<string, number> | null;
  meals?: Meal[];
  hideLists?: boolean;
  welcoming?: boolean;
  ticks?: string[];
  control?: boolean;
  /** An API from before them. */
  old?: ('rides' | 'meals')[];
}

function see({
  day = BEFORE,
  names = ['dana', 'me', 'noa'],
  organizer = false,
  place,
  meetupTime = null,
  items = [],
  claims = [],
  cars = [],
  own = [],
  companions = {},
  meals = [],
  hideLists = false,
  welcoming = false,
  ticks = [],
  control = true,
  old = [],
}: Setup = {}) {
  const rides = { cars, own, ...(companions && { companions }) } as Rides;
  const data = {
    trip: { startsOn: FIRST, endsOn: '2027-01-01', meetupText: place, meetupTime },
    members: names.map((n) => member(n, organizer && n === 'me' ? 'organizer' : 'member')),
    items,
    claims,
    expenses: [],
    payments: [],
    runs: [],
    transfers: [],
    rides: old.includes('rides') ? undefined : rides,
    meals: old.includes('meals') ? undefined : meals,
  } as unknown as TripData;
  const view = deriveTrip(data, 'me');
  return derivePlan(data, view, deriveRides(data, view, 'me'), day, {
    hideLists,
    welcoming,
    ticks: new Set(ticks),
    control,
  });
}

describe('derivePlan', () => {
  it('is there only before the first day', () => {
    expect(see()).toBeDefined();
    expect(see({ day: FIRST })).toBeUndefined();
    expect(see({ day: '2027-01-05' })).toBeUndefined();
  });

  it('is not there with nothing to show', () => {
    const bare: Setup = { hideLists: true, old: ['rides', 'meals'] };
    expect(see(bare)).toBeUndefined();
    expect(see({ ...bare, organizer: true })?.place).toBe('add');
  });

  it('asks only an organizer for a place', () => {
    expect(see()?.place).toBeUndefined();
    expect(see({ organizer: true })?.place).toBe('add');
    expect(see({ place: 'חניון' })?.place).toBe('set');
  });

  it('has the meeting row for an hour with no place, for everyone', () => {
    expect(see({ meetupTime: '08:30' })?.place).toBe('set');
    expect(see({ meetupTime: '08:30', organizer: true })?.place).toBe('set');
    const bare: Setup = { hideLists: true, old: ['rides', 'meals'] };
    expect(see({ ...bare, meetupTime: '08:30' })?.place).toBe('set');
  });
});

describe('the lists row', () => {
  // Not the evening before, whose card says mine and sends elsewhere.
  const lists = (setup: Setup) => see({ day: '2026-12-28', ...setup })?.lists;

  it('tells nothing, only personal, all covered and missing apart', () => {
    expect(lists({})).toMatchObject({ state: 'empty', share: false });
    expect(lists({ items: [item('שק שינה', 'bring', 'each')] })).toMatchObject({
      state: 'personal',
      share: false,
      open: { tab: 'bring', part: 'mine', filter: 'all' },
    });
    expect(lists({ items: [item('אוהל')], claims: [claim('אוהל', 'dana')] })).toMatchObject({
      state: 'covered',
      share: true,
      open: { tab: 'bring', part: 'shared', filter: 'all' },
    });
    // Only things to buy are shared: the bring list would open empty.
    expect(lists({ items: [item('קפה', 'buy')], claims: [claim('קפה', 'dana')] })).toMatchObject({
      state: 'covered',
      open: { tab: 'buy', filter: 'all' },
    });
    expect(lists({ items: [item('אוהל')] })).toMatchObject({ state: 'missing', missing: 1 });
  });

  it('names and opens the list that misses more, bring on a tie', () => {
    const tent = item('אוהל');
    const milk = item('חלב', 'buy');
    expect(lists({ items: [milk, tent] })).toMatchObject({
      missing: 2,
      list: 'bring',
      names: ['אוהל'],
      labelled: true,
      open: { tab: 'bring', part: 'shared', filter: 'missing' },
    });
    expect(lists({ items: [tent, milk, item('ביצים', 'buy')] })).toMatchObject({
      list: 'buy',
      names: ['חלב', 'ביצים'],
      open: { tab: 'buy', filter: 'missing' },
    });
    expect(lists({ items: [milk] })?.labelled).toBe(false);
  });

  it('opens mine where I have more', () => {
    const items = [item('אוהל'), item('חלב', 'buy'), item('ביצים', 'buy')];
    expect(lists({ items })?.mine).toBeUndefined();
    expect(lists({ items, claims: [claim('אוהל')] })?.mine).toEqual({
      count: 1,
      open: { tab: 'bring', part: 'mine', filter: 'all' },
    });
    expect(lists({ items, claims: [claim('חלב'), claim('ביצים')] })?.mine).toEqual({
      count: 2,
      open: { tab: 'buy', filter: 'mine' },
    });
  });

  it('is hidden while the welcome card shows', () => {
    expect(lists({ items: [item('אוהל')], hideLists: true })).toBeUndefined();
  });
});

describe('the ride row', () => {
  const ride = (setup: Setup) => see(setup)?.ride;

  it('offers a car while there are none, also to who comes on their own', () => {
    const row = {
      line: he.rides.title,
      second: RLM + he.rides.empty,
      noCars: true,
      choose: false,
      expands: true,
      free: 0,
    };
    expect(ride({})).toEqual({ state: 'none', ...row });
    expect(ride({ own: ['me'] })).toEqual({ state: 'own', ...row });
  });

  it('opens nothing without cars when the control cannot show', () => {
    expect(ride({ control: false })?.expands).toBe(false);
    expect(ride({ companions: null })?.expands).toBe(false);
    expect(ride({ control: false, cars: [car('dana')] })?.expands).toBe(true);
  });

  it('says how the group stands while I have no ride', () => {
    expect(ride({ cars: [car('dana')] })).toEqual({
      state: 'none',
      line: he.today.noRide,
      second: `${RLM}${he.rides.missing(2)} · ${he.rides.free(3)}`,
      noCars: false,
      choose: true,
      expands: true,
      free: 3,
    });
  });

  it('offers a choice only where my party fits', () => {
    const cars = [car('dana', [], { seats: 1 })];
    expect(ride({ cars })?.choose).toBe(true);
    expect(ride({ cars, companions: { me: 1 } })?.choose).toBe(false);
  });

  it('says when and where my ride leaves, and not who else waits', () => {
    const leaving = { leavesAt: '08:30', place: 'תל אביב' };
    expect(ride({ cars: [car('dana', ['me'], leaving)] })).toMatchObject({
      state: 'seated',
      line: he.today.inCarOf,
      driver: 'dana',
      second: `${RLM}${ltr('08:30')} · ${isolate('תל אביב')}`,
      choose: false,
    });
    expect(ride({ cars: [car('dana', ['me'])] })?.second).toBeUndefined();
  });

  it('names who rides with me, or the free seats', () => {
    expect(ride({ cars: [car('me', ['dana'])] })?.second).toBe(
      RLM + he.rides.riders(isolate('dana')),
    );
    expect(ride({ cars: [car('me')] })?.second).toBe(RLM + he.rides.free(3));
  });

  it('on my own, says who still waits, or that all is sorted', () => {
    const cars = [car('dana')];
    expect(ride({ cars, own: ['me'] })?.second).toBe(RLM + he.rides.missing(1));
    expect(ride({ cars, own: ['me', 'noa'] })?.second).toBe(RLM + he.rides.allSorted);
  });

  it('is not there alone or from an old API', () => {
    expect(ride({ names: ['me'] })).toBeUndefined();
    expect(ride({ old: ['rides'] })).toBeUndefined();
  });
});

describe('the meals row', () => {
  it('counts the meals I cook, not when alone', () => {
    const meals = [meal('פויקה', ['me', 'dana']), meal('פסטה')];
    expect(see({ meals })?.meals).toMatchObject({ mine: 1, empty: false });
    expect(see({ meals, names: ['me'] })?.meals?.mine).toBe(0);
    expect(see()?.meals).toEqual({ status: he.meals.start, mine: 0, empty: true });
  });

  it('is not there from an old API', () => {
    expect(see({ old: ['meals'] })?.meals).toBeUndefined();
  });
});

describe('the evening before', () => {
  const items = [item('אוהל'), item('חלב', 'buy')];
  const claims = [claim('אוהל')];

  it('is only one day before, and then says what is mine in place of the count', () => {
    const eve = see({ items, claims });
    expect(eve).toMatchObject({ eve: true, things: { done: false, rows: [{ ticked: false }] } });
    expect(eve?.lists).toMatchObject({ state: 'missing', mine: undefined });
    const earlier = see({ items, claims, day: '2026-12-28' });
    expect(earlier).toMatchObject({ eve: false, things: undefined, lists: { mine: { count: 1 } } });
  });

  it('sends the plan from the band, in place of the lists row, unless I am alone', () => {
    expect(see({ items, claims })).toMatchObject({ send: true, lists: { share: false } });
    const alone = see({ items, claims, names: ['me'] });
    expect(alone).toMatchObject({ send: false, lists: { share: true } });
    const earlier = see({ items, claims, day: '2026-12-28' });
    expect(earlier).toMatchObject({ send: false, lists: { share: true } });
  });

  it('waits while the card after joining shows, and stays under the postcard', () => {
    expect(see({ items, claims, hideLists: true, welcoming: true })?.things).toBeUndefined();
    const postcard = see({ items, claims, hideLists: true });
    expect(postcard?.lists).toBeUndefined();
    expect(postcard?.things?.rows).toHaveLength(1);
  });

  it('is enough for the card to show', () => {
    expect(see({ items, hideLists: true, old: ['rides', 'meals'] })?.things?.done).toBe(true);
  });
});
