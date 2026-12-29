import { describe, expect, it } from 'vitest';

import type { TripData } from '@/state/types';

import { comesAlong, nameForYear } from './duplicate';

describe('nameForYear', () => {
  const rename = (name: string) => nameForYear(name, '2026-05-01', '2027-04-30');

  it('moves the old trip’s year on', () => {
    expect(rename('כנרת 2026')).toBe('כנרת 2027');
    expect(rename('2026: אילת (ב-2026)')).toBe('2027: אילת (ב-2027)');
  });

  it('keeps any other number, and a year inside a word', () => {
    expect(rename('כנרת 2025')).toBe('כנרת 2025');
    expect(rename('קוד 120260')).toBe('קוד 120260');
    expect(rename('כנרת ב2026')).toBe('כנרת ב2026');
  });
});

describe('comesAlong', () => {
  const comes = (lists: ('bring' | 'buy')[], categories: number) =>
    comesAlong({
      items: lists.map((list) => ({ list })) as TripData['items'],
      categories: Array.from<TripData['categories'][number]>({ length: categories }),
    });

  it('counts each list and the categories', () => {
    expect(comes(['bring', 'bring', 'buy', 'buy'], 3)).toBe('2 פריטי ציוד · 2 לקניות · 3 קטגוריות');
    expect(comes(['bring', 'buy'], 1)).toBe('פריט ציוד אחד · פריט אחד לקניות · קטגוריה אחת');
  });

  it('leaves out what there is none of', () => {
    expect(comes(['buy', 'buy'], 0)).toBe('2 לקניות');
    expect(comes([], 0)).toBe('');
  });
});
