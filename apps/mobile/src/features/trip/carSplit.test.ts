import { owedShares, type Car, type Rides } from '@yallist/domain';
import { describe, expect, it, vi } from 'vitest';

import type { TripData, TripMember } from '@/state/types';

import { carSplit, isCarShares } from './carSplit';
import { deriveTrip } from './derive';
import { splitNow } from './peopleSplit';

// The theme pulls in react-native, which these unit tests don't run.
vi.mock('@/theme', () => ({ colors: {} }));

const member = (userId: string, status: TripMember['status'] = 'active'): TripMember => ({
  userId,
  displayName: userId,
  role: 'member',
  status,
  joinedAt: '2026-11-01T10:00:00Z',
  color: '#FFD9C2',
});

const car: Car = { driverId: 'dana', seats: 4, riders: ['me', 'gone'] };

function trip(rides: unknown): TripData {
  return {
    trip: { splitByPeople: false },
    members: [member('dana'), member('me'), member('noa'), member('gone', 'removed')],
    items: [],
    claims: [],
    expenses: [],
    payments: [],
    runs: [],
    rides,
  } as unknown as TripData;
}

const rides = (companions: Record<string, number> = {}): Rides => ({
  cars: [car],
  own: [],
  companions,
});

const split = (data: TripData, driverId = 'dana', me = 'me') =>
  carSplit(data, deriveTrip(data, me), driverId, me);

describe('carSplit', () => {
  it('is the driver paying, between the driver and the riders still in the trip', () => {
    const expected = { payer: 'dana', shares: ['dana', 'me'], people: undefined };
    expect(split(trip(rides()))).toEqual(expected);
    expect(split(trip(rides()), 'dana', 'dana')).toEqual(expected);
  });

  it('weighs by who comes with each, though the trip does not split by people', () => {
    const people = split(trip(rides({ dana: 2, noa: 3, gone: 1 })))!.people;
    // Noa isn't in the car, but weighs right if she is ticked.
    expect(people).toEqual({ extra: { dana: 2, noa: 3 }, weights: { dana: 3, noa: 4 } });
  });

  it('opens equally when only someone outside the car brings people', () => {
    const { shares, people } = split(trip(rides({ noa: 3 })))!;
    expect(splitNow({}, shares, people)).toMatchObject({ mode: 'equal', used: {} });
    expect(splitNow({}, [...shares, 'noa'], people).used).toEqual({ noa: 4 });
  });

  it('splits ₪100 with a driver who brings 2 and one rider into 75 and 25', () => {
    const { shares, people } = split(trip(rides({ dana: 2 })))!;
    const { mode, used } = splitNow({}, shares, people);
    expect(mode).toBe('weights');
    const owed = owedShares({ amountAgorot: 10000, shares, weights: used });
    expect(Object.fromEntries(owed)).toEqual({ dana: 7500, me: 2500 });
  });

  it('splits equally on an API without companions', () => {
    expect(split(trip({ cars: [car], own: [] }))?.people).toBeUndefined();
  });

  it('is nothing for an unknown car, a car I am not in, a former driver, or without rides', () => {
    expect(split(trip(rides()), 'nobody')).toBeUndefined();
    expect(split(trip(rides()), 'dana', 'noa')).toBeUndefined();
    const former: Car = { driverId: 'gone', seats: 4, riders: ['me'] };
    expect(split(trip({ ...rides(), cars: [former] }), 'gone')).toBeUndefined();
    expect(split(trip(undefined))).toBeUndefined();
  });
});

describe('isCarShares', () => {
  it("is true for exactly a car's people who are still in the trip", () => {
    const data = trip(rides());
    expect(isCarShares(['me', 'dana'], data)).toBe(true);
    expect(isCarShares(['me'], data)).toBe(false);
    expect(isCarShares(['me', 'dana', 'noa'], data)).toBe(false);
    expect(isCarShares(['me', 'noa'], data)).toBe(false);
    expect(isCarShares(['me', 'dana'], trip(undefined))).toBe(false);
    const alone = trip({ ...rides(), cars: [{ driverId: 'me', seats: 4, riders: [] }] });
    expect(isCarShares(['me'], alone)).toBe(false);
  });
});
