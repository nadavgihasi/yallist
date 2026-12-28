import { describe, expect, it } from 'vitest';

import { pastTripState } from './pastTrip';

const transfer = { from: 'a', to: 'b', amountAgorot: 100 };

describe('pastTripState', () => {
  it('shows the check only once everything was arranged and settled', () => {
    expect(pastTripState({ transfers: [] }, 0)).toBe('done');
  });

  it('shows how much got arranged when not everything did', () => {
    expect(pastTripState({ transfers: [] }, 24)).toBe('partial');
    expect(pastTripState({ transfers: [] }, 1)).toBe('partial');
  });

  it('shows open transfers first', () => {
    expect(pastTripState({ transfers: [transfer] }, 24)).toBe('transfers');
  });
});
