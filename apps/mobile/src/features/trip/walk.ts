/** At most this many stand on the path; the last one is "+4" when there are more. */
const MAX = 6;
/** Between two of them, and where the path starts and ends, from the sides of the strip. */
const GAP = 27;
const HOME = 30;
const TENT = 76;

/**
 * Where the friends stand on the path from home (the right) to the tent (the left): the centre of
 * each, from the left, the leader first. They walk in a row, and close up at both ends.
 */
export function walkers(
  count: number,
  share: number,
  width: number,
): { spots: number[]; more: number } {
  const shown = Math.min(count, MAX);
  const start = width - HOME;
  // The leader, never so near home that the last one is off the strip.
  const room = start - TENT - GAP * (shown - 1);
  const leader = TENT + room * (1 - Math.min(1, Math.max(0, share)));
  return {
    spots: Array.from({ length: shown }, (_, i) => Math.round(leader + GAP * i)),
    more: count > MAX ? count - MAX + 1 : 0,
  };
}
