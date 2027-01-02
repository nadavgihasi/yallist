import { describe, expect, it } from 'vitest';

import { cardInView } from './pin';

describe('cardInView', () => {
  const at = { top: 300, scrollY: 0, viewport: 640, coveredTop: 24 };

  it('is true with the whole postcard on screen', () => {
    expect(cardInView(at)).toBe(true);
  });

  it('is false once its top is scrolled past', () => {
    expect(cardInView({ ...at, scrollY: 280 })).toBe(false);
  });

  it('is false with its end under the fold, and before it is measured', () => {
    expect(cardInView({ ...at, top: 540 })).toBe(false);
    expect(cardInView({ ...at, top: undefined })).toBe(false);
  });
});
