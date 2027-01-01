import { expect, it } from 'vitest';

import { PERSON_NAME_MAX, TRIP_NAME_MAX } from './limits';

// Installed Android builds send names this long: a lower limit would refuse them.
it('takes names as long as older builds send', () => {
  expect(TRIP_NAME_MAX).toBeGreaterThanOrEqual(80);
  expect(PERSON_NAME_MAX).toBeGreaterThanOrEqual(50);
});
