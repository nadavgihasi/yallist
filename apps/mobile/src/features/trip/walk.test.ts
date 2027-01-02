import { describe, expect, it } from 'vitest';

import { walkers } from './walk';

describe('walkers', () => {
  it('starts at home and ends at the tent', () => {
    expect(walkers(5, 0, 390).spots).toEqual([252, 279, 306, 333, 360]);
    expect(walkers(5, 1, 390).spots[0]).toBe(76);
  });

  it('only moves on as more is taken', () => {
    const leaders = [0, 0.2, 0.5, 0.9, 1].map((share) => walkers(4, share, 320).spots[0]!);
    expect([...leaders].sort((a, b) => b - a)).toEqual(leaders);
  });

  it('keeps everyone on a narrow strip, and counts the rest', () => {
    const { spots, more } = walkers(14, 0, 320);
    expect(spots).toHaveLength(6);
    expect(more).toBe(9);
    expect(Math.max(...spots)).toBeLessThanOrEqual(290);
    expect(Math.min(...spots)).toBeGreaterThanOrEqual(76);
  });
});
