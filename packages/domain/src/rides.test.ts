import { describe, expect, it } from 'vitest';

import { seatsNeeded, seatsTaken } from './rides';

const car = { driverId: 'd', seats: 4, riders: ['a', 'b'] };

describe('seats', () => {
  it('counts a member with who comes with them', () => {
    expect(seatsNeeded({ a: 2 }, 'a')).toBe(3);
    expect(seatsNeeded({ a: 2 }, 'b')).toBe(1);
    expect(seatsNeeded(undefined, 'a')).toBe(1);
  });

  it('counts the seats riders take, and not the driver own companions', () => {
    expect(seatsTaken(car, { a: 2, d: 5 })).toBe(4);
    expect(seatsTaken(car, { a: 2 }, 'a')).toBe(1);
    expect(seatsTaken(car, undefined)).toBe(2);
    expect(seatsTaken({ ...car, riders: [] }, { a: 2 })).toBe(0);
  });
});
