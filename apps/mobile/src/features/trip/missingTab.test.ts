import { describe, expect, it } from 'vitest';

import type { TripView } from './derive';
import { missingTab } from './missingTab';

const view = {
  glance: { missing: [{ list: 'bring' }, { list: 'bring' }, { list: 'buy' }] },
} as unknown as TripView;
const covered = { glance: { missing: [] } } as unknown as TripView;

describe('missingTab', () => {
  it("counts only what its list misses, so the tabs add up to the trip's number", () => {
    expect(missingTab('ציוד', view, 'bring', false)).toEqual({
      label: 'ציוד · 2',
      accessibilityLabel: 'ציוד, חסרים 2',
    });
    expect(missingTab('קניות', view, 'buy', false)).toEqual({
      label: 'קניות · 1',
      accessibilityLabel: 'קניות, חסר 1',
    });
  });

  it('is only the name when nothing is missing, and once the trip is over', () => {
    expect(missingTab('ציוד', covered, 'bring', false)).toEqual({ label: 'ציוד' });
    expect(missingTab('ציוד', view, 'bring', true)).toEqual({ label: 'ציוד' });
  });
});
