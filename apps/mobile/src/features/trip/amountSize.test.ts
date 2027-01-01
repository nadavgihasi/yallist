import { formatShekel } from '@yallist/domain';
import { describe, expect, it } from 'vitest';

import { amountSize, paidAndShareWidth } from './amountSize';

// Widths of the printed amounts at a font size of 1, measured in a browser with Rubik ExtraBold.
const MEASURED: [agorot: number, ems: number][] = [
  [1458017, 6.39],
  [33336666, 7.07],
  [88888888, 7.17],
  [100000000, 6.39],
];

describe('amountSize', () => {
  it.each([246, 316])('fits large amounts in %i px, and no smaller than needed', (width) => {
    for (const [agorot, ems] of MEASURED) {
      const size = amountSize(formatShekel(agorot), width, 56);
      expect(size * ems).toBeLessThanOrEqual(width);
      if (size < 56) expect(size * ems).toBeGreaterThan(width * 0.85);
    }
  });

  it('keeps the full size when the amount fits', () => {
    expect(amountSize(formatShekel(55103), 316, 56)).toBe(56);
    expect(amountSize(formatShekel(100000000), 600, 56)).toBe(56);
  });

  it('fits a trip of over a million in half a card on a 320 px screen', () => {
    // Every digit at the widest there is.
    expect(amountSize('₪8,888,888.88', 110, 22) * 8.14).toBeLessThanOrEqual(110);
  });

  it('never gets too small to read', () => {
    expect(amountSize(formatShekel(100000000), 20, 56)).toBe(12);
  });
});

describe('paidAndShareWidth', () => {
  it('has room for the longer of the two lines', () => {
    // Measured in a browser at 14 px: the word and the amount of each line.
    expect(paidAndShareWidth('₪333,366.66', '₪0', 14)).toBeGreaterThanOrEqual(44 + 86);
    expect(paidAndShareWidth('₪0', '₪333,366.66', 14)).toBeGreaterThanOrEqual(37 + 86);
  });

  it('leaves an ordinary amount beside the balance on a 390 px screen', () => {
    // 234 px for both, of which the balance takes 99 and the gap 8.
    expect(paidAndShareWidth('₪12,345.67', '₪0', 14)).toBeLessThanOrEqual(234 - 99 - 8);
  });
});
