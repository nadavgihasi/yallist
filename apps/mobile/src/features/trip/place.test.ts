import { describe, expect, it } from 'vitest';

import { LIST_SEGMENTS, listParams, paramsFor, placeOf } from './place';

describe('placeOf', () => {
  it('opens the trip without a tab, or with one it does not know', () => {
    expect(placeOf({}).place).toBe('trip');
    expect(placeOf({ tab: 'chat' }).place).toBe('trip');
  });

  it("opens the list from the old app's links", () => {
    expect(placeOf({ tab: 'bring' })).toMatchObject({ place: 'list', list: 'bring' });
    expect(placeOf({ tab: 'bring', part: 'shared' })).toMatchObject({ list: 'bring' });
    expect(placeOf({ tab: 'buy' })).toMatchObject({ place: 'list', list: 'buy' });
    expect(placeOf({ tab: 'bring', part: 'mine' })).toMatchObject({ place: 'list', list: 'mine' });
  });

  it('reads the part of money only on money', () => {
    expect(placeOf({ tab: 'money', part: 'settle' })).toMatchObject({
      place: 'money',
      money: 'settle',
    });
    expect(placeOf({ tab: 'people', part: 'settle' })).toMatchObject({
      place: 'people',
      money: 'expenses',
    });
  });

  it('comes back to the same place through the URL', () => {
    for (const place of ['trip', 'money', 'people'] as const)
      expect(placeOf(paramsFor(place)).place).toBe(place);
    for (const list of LIST_SEGMENTS)
      expect(placeOf(listParams(list))).toMatchObject({ place: 'list', list });
  });
});
