import type { Car, Meal, Rides } from '@yallist/domain';
import { describe, expect, it } from 'vitest';

import { he } from '@/i18n/he';
import { isolate, ltr } from '@/lib/bidi';
import type { TripData, TripMember } from '@/state/types';

import { deriveTrip } from './derive';
import { deriveRides } from './rides';
import { deriveToday } from './today';

const RLM = '\u200F';
const FIRST = '2026-12-30';
const MIDDLE = '2026-12-31';
const LAST = '2027-01-01';

const member = (userId: string): TripMember => ({
  userId,
  displayName: userId,
  role: 'member',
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
const meal = (slot: Meal['slot'], cooks: string[] = [], day = MIDDLE): Meal => ({
  id: `${day}-${slot}`,
  day,
  slot,
  name: slot,
  cooks,
});

interface Setup {
  day?: string;
  hour?: number;
  names?: string[];
  trip?: Partial<TripData['trip']>;
  cars?: Car[];
  own?: string[];
  meals?: Meal[];
  /** An API from before them. */
  old?: ('rides' | 'meals')[];
}

function see({
  day = MIDDLE,
  hour = 8,
  names = ['dana', 'me', 'noa'],
  trip,
  cars = [],
  own = [],
  meals = [],
  old = [],
}: Setup = {}) {
  const rides: Rides = { cars, own, companions: {} };
  const data = {
    trip: { startsOn: FIRST, endsOn: LAST, meetupText: 'חניון', ...trip },
    members: names.map(member),
    items: [],
    claims: [],
    expenses: [],
    payments: [],
    runs: [],
    transfers: [],
    rides: old.includes('rides') ? undefined : rides,
    meals: old.includes('meals') ? undefined : meals,
  } as unknown as TripData;
  const view = deriveTrip(data, 'me');
  return deriveToday(data, view, deriveRides(data, view, 'me'), { day, hour });
}

const slots = (setup: Setup) => see(setup)?.meals?.map((m) => m.meal.slot);

describe('the days it shows on', () => {
  it('is only the trip’s own', () => {
    expect(see({ day: '2026-12-29' })).toBeUndefined();
    expect(see({ day: '2027-01-02' })).toBeUndefined();
    expect(see({ day: FIRST })).toMatchObject({ weekday: 'רביעי', lastDay: false });
    expect(see({ day: MIDDLE })).toMatchObject({ weekday: 'חמישי', lastDay: false });
    expect(see({ day: LAST })).toMatchObject({ weekday: 'שישי', lastDay: true });
  });

  it('takes a one-day trip as a first day', () => {
    const one = see({
      day: FIRST,
      trip: { endsOn: FIRST },
      cars: [car('dana', ['me'], { place: 'חיפה' })],
    });
    expect(one).toMatchObject({ lastDay: false });
    expect(one?.ride?.second).toContain('חיפה');
  });
});

describe('a meal added from the card', () => {
  it('goes to today’s first main meal that isn’t over', () => {
    const at = (hour: number) => see({ hour })?.addTo;
    expect(at(10)).toEqual({ day: MIDDLE, slot: 'breakfast' });
    expect(at(11)).toEqual({ day: MIDDLE, slot: 'lunch' });
    expect(at(16)).toEqual({ day: MIDDLE, slot: 'dinner' });
    expect(at(23)).toEqual({ day: MIDDLE, slot: 'dinner' });
  });
});

describe('my ride', () => {
  it('says whose car I sit in, with where and when on the first day only', () => {
    const cars = [car('dana', ['me', 'noa'], { place: 'חיפה', leavesAt: '09:00' })];
    expect(see({ day: FIRST, cars })?.ride).toEqual({
      state: 'seated',
      line: he.today.inCarOf,
      driver: 'dana',
      second: `${RLM}${ltr('09:00')} · ${isolate('חיפה')}`,
    });
    expect(see({ cars })?.ride).toEqual({
      state: 'seated',
      line: he.today.inCarOf,
      driver: 'dana',
    });
    expect(see({ day: FIRST, cars: [car('dana', ['me', 'noa'])] })?.ride?.second).toBeUndefined();
  });

  it('names my riders, or counts my seats', () => {
    expect(see({ cars: [car('me', ['dana', 'noa'])] })?.ride).toEqual({
      state: 'driving',
      line: he.rides.myCar,
      second: `${RLM}ברכב: ${isolate('dana')} ו־${isolate('noa')}`,
    });
    expect(see({ cars: [car('me')] })?.ride?.second).toBe(
      `${RLM}${he.rides.free(3)} · ${he.rides.missing(2)}`,
    );
  });

  it('adds who still waits', () => {
    expect(see({ own: ['me'] })?.ride).toEqual({
      state: 'own',
      line: he.rides.onOwn,
      second: RLM + he.rides.missing(2),
    });
    expect(see({ own: ['me', 'dana', 'noa'] })?.ride?.second).toBeUndefined();
  });

  it('asks on the first day, and later only where there are cars', () => {
    const asked = { state: 'none', line: he.today.noRide, second: RLM + he.rides.missing(3) };
    expect(see({ day: FIRST })?.ride).toEqual(asked);
    expect(see()?.ride).toBeUndefined();
    expect(see({ cars: [car('dana')] })?.ride?.state).toBe('none');
  });

  it('has no row for someone alone without a car, or from an older API', () => {
    expect(see({ day: FIRST, names: ['me'] })?.ride).toBeUndefined();
    expect(see({ day: FIRST, old: ['rides'] })?.ride).toBeUndefined();
  });
});

describe('today’s meals', () => {
  const day = [meal('dinner'), meal('breakfast'), meal('lunch'), meal('dinner', [], FIRST)];
  const own = ['me'];

  it('drops breakfast from 11 and lunch from 16', () => {
    expect(slots({ meals: day, own, hour: 10 })).toEqual(['breakfast', 'lunch']);
    expect(slots({ meals: day, own, hour: 11 })).toEqual(['lunch', 'dinner']);
    expect(slots({ meals: day, own, hour: 15 })).toEqual(['lunch', 'dinner']);
    expect(slots({ meals: day, own, hour: 16 })).toEqual(['dinner']);
    expect(slots({ meals: [meal('snack'), meal('dinner')], own, hour: 23 })).toEqual([
      'dinner',
      'snack',
    ]);
  });

  it('keeps the last one once all are over', () => {
    expect(slots({ meals: [meal('breakfast'), meal('lunch')], own, hour: 20 })).toEqual(['lunch']);
  });

  it('has one row where there is no ride row to stand in for the rides card', () => {
    expect(slots({ meals: day })).toEqual(['breakfast']);
    expect(slots({ meals: day, names: ['me'] })).toEqual(['breakfast']);
    expect(slots({ meals: day, old: ['rides'] })).toEqual(['breakfast']);
  });

  it('says who cooks', () => {
    const meals = [meal('breakfast'), meal('lunch', ['dana', 'me'])];
    expect(see({ meals, own })?.meals).toMatchObject([
      { cooking: 'open', others: [] },
      { cooking: 'mine', others: ['dana'] },
    ]);
    expect(see({ meals: [meal('dinner', ['noa'])], own })?.meals?.[0]?.cooking).toBe('others');
    expect(see({ meals, names: ['me'] })?.meals?.[0]?.cooking).toBeUndefined();
  });

  it('has no rows on a day without any, and none at all from an older API', () => {
    expect(see()?.meals).toEqual([]);
    expect(see({ old: ['meals'] })?.meals).toBeUndefined();
  });
});

describe('the whole card', () => {
  it('has a place only where one is set', () => {
    expect(see()?.meetup).toBe(true);
    expect(see({ trip: { meetupText: undefined } })?.meetup).toBe(false);
  });

  it('has the hour to meet on the first day only, also without a place', () => {
    const trip = { meetupText: undefined, meetupTime: '08:30' };
    expect(see({ day: FIRST, trip })).toMatchObject({ meetup: true, showHour: true });
    expect(see({ trip })).toMatchObject({ meetup: false, showHour: false });
    expect(see({ trip: { meetupTime: '08:30' } })).toMatchObject({ meetup: true, showHour: false });
    expect(see({ day: FIRST, trip, old: ['rides', 'meals'] })?.meetup).toBe(true);
  });

  it('is not there with nothing to show', () => {
    const none = { meetupText: undefined };
    expect(see({ trip: none, old: ['rides', 'meals'] })).toBeUndefined();
    expect(see({ trip: none, old: ['meals'] })).toBeUndefined();
    expect(see({ trip: none, old: ['meals'], own: ['me'] })?.ride).toBeDefined();
  });
});
