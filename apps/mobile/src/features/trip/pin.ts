/** The covered postcard's height (`CoveredPostcard`). */
export const POSTCARD_HEIGHT = 118;

/**
 * Whether all of the postcard would be on screen with its top `top` down the page, so it isn't
 * played out of sight. `coveredTop` is how much of the view the trip's header covers.
 */
export function cardInView(p: {
  /** Undefined until measured. */
  top: number | undefined;
  scrollY: number;
  viewport: number;
  coveredTop: number;
}): boolean {
  'worklet';
  return (
    p.top !== undefined &&
    p.top - p.scrollY >= p.coveredTop &&
    p.top - p.scrollY + POSTCARD_HEIGHT <= p.viewport
  );
}
