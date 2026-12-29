import { describe, expect, it } from 'vitest';

import { addClears, pinOffset, tabsMinHeight, cardInView } from './pin';

describe('pinOffset', () => {
  it('is where the tabs reach the pinned bar, never above the top', () => {
    expect(pinOffset(400, 0, 64)).toBe(336);
    expect(pinOffset(400, 24, 64)).toBe(312);
    expect(pinOffset(40, 24, 64)).toBe(0);
  });
});

describe('tabsMinHeight', () => {
  it('lets a short tab scroll up to the pinned bar', () => {
    const geometry = { insetTop: 24, insetBottom: 48, barAboveTabs: 64, gapBelow: 12 };
    const clearance = 120;
    for (const viewport of [667, 844]) {
      const tabsY = 380;
      const min = tabsMinHeight({ viewport, clearance, ...geometry });
      // The page: everything above the tabs, the tabs at their least height, then what's under.
      const content = tabsY + min + geometry.gapBelow + clearance + geometry.insetBottom;
      expect(content - viewport).toBe(pinOffset(tabsY, geometry.insetTop, geometry.barAboveTabs));
    }
  });

  it('is never negative', () => {
    expect(
      tabsMinHeight({
        viewport: 100,
        insetTop: 0,
        insetBottom: 0,
        barAboveTabs: 64,
        gapBelow: 12,
        clearance: 120,
      }),
    ).toBe(0);
  });
});

describe('addClears', () => {
  const at = { controlsBottom: 700, scrollY: 0, viewport: 664, insetBottom: 0, pinAt: 400 };

  it('waits until the last control is above the button', () => {
    expect(addClears(at)).toBe(false);
    expect(addClears({ ...at, scrollY: 123 })).toBe(false);
    expect(addClears({ ...at, scrollY: 124 })).toBe(true);
    expect(addClears({ ...at, scrollY: 124, insetBottom: 24 })).toBe(false);
    expect(addClears({ ...at, viewport: 844 })).toBe(true);
  });

  it('shows once pinned on a short screen, where a short list scrolls no further', () => {
    const short = { ...at, viewport: 360, pinAt: 400 };
    expect(addClears({ ...short, scrollY: 399 })).toBe(false);
    expect(addClears({ ...short, scrollY: 400 })).toBe(true);
  });

  it('waits for the page to be laid out', () => {
    expect(addClears({ ...at, controlsBottom: 0, viewport: 0, pinAt: 0 })).toBe(false);
  });
});

describe('cardInView', () => {
  const at = { top: 300, scrollY: 0, viewport: 640, insetTop: 24, lift: 0 };

  it('is true with the whole postcard on screen', () => {
    expect(cardInView(at)).toBe(true);
  });

  it('is false once its top is scrolled past', () => {
    expect(cardInView({ ...at, scrollY: 280 })).toBe(false);
  });

  it('is false when holding the rows in place would push its top out', () => {
    const near = { ...at, scrollY: 200 };
    expect(cardInView(near)).toBe(true);
    expect(cardInView({ ...near, lift: 90 })).toBe(false);
  });

  it('is false with its end under the fold, and before it is measured', () => {
    expect(cardInView({ ...at, top: 540 })).toBe(false);
    expect(cardInView({ ...at, top: undefined })).toBe(false);
  });
});
