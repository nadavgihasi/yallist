import { describe, expect, it } from 'vitest';

import { neededFor, peopleComing, storedQuantity } from './need';

describe('peopleComing', () => {
  it('counts each active member and who comes with them', () => {
    expect(peopleComing(['me', 'ron', 'dana'], { ron: 3 })).toBe(6);
    // A pending or removed member isn't listed, whatever is said about who they bring.
    expect(peopleComing(['me'], { waiting: 4 })).toBe(1);
    // An API from before rides sends no companions.
    expect(peopleComing(['me', 'ron'])).toBe(2);
  });
});

describe('neededFor', () => {
  it('rounds up, and always needs one', () => {
    expect(neededFor(1, 9)).toBe(9);
    expect(neededFor(2, 8)).toBe(4);
    expect(neededFor(2, 9)).toBe(5);
    expect(neededFor(20, 1)).toBe(1);
    expect(neededFor(1, 1)).toBe(1);
    expect(neededFor(3, 0)).toBe(1);
  });

  it('is saved as at least 2', () => {
    expect(storedQuantity(20, 1)).toBe(2);
    expect(storedQuantity(2, 9)).toBe(5);
  });
});
