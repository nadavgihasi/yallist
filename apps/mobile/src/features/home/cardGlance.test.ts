import { describe, expect, it } from 'vitest';

import { cardGlance } from './cardGlance';

const old = { itemCount: 24, doneCount: 4, mine: ['אוהל', 'שק שינה'], missingNames: ['קפה'] };

describe('cardGlance', () => {
  it("is the API's count of what the group shares", () => {
    const glance = { shared: 20, missing: 17, mine: 1, missingNames: ['קרח'] };
    expect(cardGlance({ ...old, glance })).toEqual(glance);
  });

  it('falls back to the old counts on an API from before it', () => {
    expect(cardGlance(old)).toEqual({ shared: 24, missing: 20, mine: 2, missingNames: ['קפה'] });
  });
});
