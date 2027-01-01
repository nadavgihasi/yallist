// Quantities that follow who's coming (docs/specs/per-person-quantities.md).

import { seatsNeeded } from './rides';
import type { Rides } from './types';

/** Everyone coming: the active members and who comes with them. */
export const peopleComing = (
  activeIds: readonly string[],
  companions?: Rides['companions'],
): number => activeIds.reduce((sum, id) => sum + seatsNeeded(companions, id), 0);

/** How many a quantity of one for every `perPeople` needs; at least one. */
export const neededFor = (perPeople: number, people: number): number =>
  Math.max(1, Math.ceil(people / perPeople));

/**
 * The number saved beside a rule, which only an API from before rules reads: it refuses to edit a
 * qty item below 2.
 */
export const storedQuantity = (perPeople: number, people: number): number =>
  Math.max(2, neededFor(perPeople, people));
