/** Something missing that the invite preview offers to take before joining. */
export interface Offered {
  id: string;
  name: string;
  list: 'bring' | 'buy';
  /** How many are still missing. */
  left: number;
}

/** What a guest ticked on the join page. */
export interface Pick {
  itemId: string;
  quantity: number;
}

/**
 * How the picks went, for the welcome card. `failedHeld`: failed, for someone who may have held
 * things before, so having some doesn't mean that only the answer got lost.
 */
export const PICKED = ['all', 'some', 'none', 'failed', 'failedHeld'] as const;
export type PickOutcome = (typeof PICKED)[number];
/** What the card says of it. */
export type Picked = Exclude<PickOutcome, 'failedHeld'>;

/**
 * The picks that still hold. What is gone from the preview drops off and an amount comes down to
 * what's left; the choice itself is kept, so a preview that comes back brings it back too.
 */
export function keepPicks(chosen: readonly Pick[], offered: readonly Offered[] = []): Pick[] {
  return chosen.flatMap((pick) => {
    const left = offered.find((o) => o.id === pick.itemId)?.left ?? 0;
    return left > 0 ? [{ ...pick, quantity: Math.min(pick.quantity, left) }] : [];
  });
}

/** The amounts to choose from when several are missing: 1, 2 and 4 below what's left, then all. */
export const amountChoices = (left: number): number[] => [
  ...[1, 2, 4].filter((n) => n < left),
  left,
];

/** The picks as lines of the request that hands out items. A new member holds nothing yet. */
export const pickLines = (picks: readonly Pick[], offered: readonly Offered[], userId: string) =>
  picks.flatMap(({ itemId, quantity }) => {
    const list = offered.find((o) => o.id === itemId)?.list;
    return list ? [{ itemId, list, userId, held: 0, add: quantity }] : [];
  });

/** What came of the lines, by what the API says I now hold. */
export function pickResult(
  lines: readonly { itemId: string; held: number; add: number }[],
  given: readonly { itemId: string; quantity: number }[],
): Picked {
  if (given.length === 0) return 'none';
  const whole = lines.every((l) =>
    given.some((g) => g.itemId === l.itemId && g.quantity >= l.held + l.add),
  );
  return whole ? 'all' : 'some';
}

/**
 * What the welcome card says of the picks, from the address (`picked`) and what the trip shows as
 * mine. Undefined: nothing to say. A failure with something of mine there only lost its answer.
 */
export function pickedToSay(param: string | undefined, mine: number): Picked | undefined {
  const picked = PICKED.find((p) => p === param);
  if (picked === 'all' || picked === 'some') return mine > 0 ? picked : undefined;
  if (picked === 'failedHeld') return 'failed';
  return picked === 'failed' && mine > 0 ? 'all' : picked;
}
