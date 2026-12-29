/**
 * Where the trip screen's tabs pin (phone and tablet): once they scroll up to the pinned bar, the
 * bar's copy takes over. Plain numbers, so it's testable without React Native.
 */

/** The scroll offset where the tabs, `tabsY` down the page, meet the pinned bar's tabs. */
export const pinOffset = (tabsY: number, insetTop: number, barAboveTabs: number) =>
  Math.max(0, tabsY - insetTop - barAboveTabs);

/**
 * The least height for the tabs and their content, so the page can always scroll up to
 * `pinOffset`: switching to a short tab while pinned then stays pinned, without a jump. Under
 * the tabs come `gapBelow`, then the add button's `clearance` and the bottom inset.
 */
export const tabsMinHeight = (p: {
  viewport: number;
  insetTop: number;
  insetBottom: number;
  barAboveTabs: number;
  gapBelow: number;
  clearance: number;
}) =>
  Math.max(0, p.viewport - p.insetTop - p.barAboveTabs - p.gapBelow - p.clearance - p.insetBottom);

/** The covered postcard's height (`CoveredPostcard`). */
export const POSTCARD_HEIGHT = 118;

/** At most how much taller the page gets when the postcard comes in, in place of a row. */
export const POSTCARD_GROWTH = 90;

/**
 * Whether all of the postcard would be on screen with its top `top` down the page, so it isn't
 * played out of sight. Unknown until measured. `lift`: how much the page may scroll as it comes
 * in, so the rows under it stay where they are.
 */
export const cardInView = (p: {
  top: number | undefined;
  scrollY: number;
  viewport: number;
  insetTop: number;
  lift: number;
}) =>
  p.top !== undefined &&
  p.top - p.scrollY - p.lift >= p.insetTop &&
  p.top - p.scrollY + POSTCARD_HEIGHT <= p.viewport;

/** The tabs' height, and how much of the bottom the floating button takes, with room around it. */
export const TABS = 56;
const FLOATING = 88;

/**
 * Whether the floating button, at the bottom of the view, is clear of the controls above the list,
 * whose end is `controlsBottom` down the page. Always once the tabs are pinned (from `pinAt`): on a
 * short screen a short list scrolls no further, and the button would never show.
 */
export const addClears = (p: {
  controlsBottom: number;
  scrollY: number;
  viewport: number;
  insetBottom: number;
  pinAt: number;
}) =>
  p.controlsBottom > 0 &&
  (p.controlsBottom - p.scrollY <= p.viewport - p.insetBottom - FLOATING || p.scrollY >= p.pinAt);
