import { describe, expect, it } from 'vitest';

import { msUntilHour } from './msUntilHour';

const at = (h: number, m = 0, s = 0) => new Date(2026, 11, 31, h, m, s);
const HOURS = [0, 11, 16];
const hour = 3_600_000;

describe('msUntilHour', () => {
  it('goes to the next of the hours', () => {
    expect(msUntilHour(at(10, 59, 59), HOURS)).toBe(1000);
    expect(msUntilHour(at(11), HOURS)).toBe(5 * hour);
    expect(msUntilHour(at(15, 30), HOURS)).toBe(hour / 2);
  });

  it('goes over midnight, into a new year too', () => {
    expect(msUntilHour(at(16), HOURS)).toBe(8 * hour);
    expect(msUntilHour(at(23, 59), [0])).toBe(60_000);
    expect(msUntilHour(at(0), [0])).toBe(24 * hour);
  });
});
