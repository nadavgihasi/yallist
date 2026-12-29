import type { Claim } from './types';

/**
 * Splitting what's left (docs/specs/split-whats-left.md): who brings the shared items that are
 * still missing. A proposal only; nothing here is saved.
 */

export interface Person {
  userId: string;
  /** Themselves and who comes with them: `seatsNeeded`. */
  party: number;
}

export interface Need {
  itemId: string;
  missing: number;
}

export interface SplitLine {
  itemId: string;
  userId: string;
  add: number;
}

type Held = Pick<Claim, 'itemId' | 'userId' | 'quantity'>;

/**
 * How much of the load is theirs: each person they bring counts as half. A family needs four chairs,
 * but it doesn't have four times the hands, and by heads alone it got nearly every single item.
 * Doubled, to stay whole.
 */
const strength = (person: Person) => person.party + 1;

/**
 * Hands out `needs`, in the order given. `held`: every claim on the shared items, which is what
 * each person carries already. `people`: in tie-break order.
 *
 * A quantity goes round in turns of up to the party's size. Within a turn it goes to whoever
 * would then carry the fewest different items for their strength (`strength`).
 */
export function splitMissing(
  needs: readonly Need[],
  held: readonly Held[],
  people: readonly Person[],
): SplitLine[] {
  const unitsByPerson = new Map(people.map((p) => [p.userId, new Map<string, number>()]));
  for (const claim of held) {
    const units = unitsByPerson.get(claim.userId);
    units?.set(claim.itemId, (units.get(claim.itemId) ?? 0) + claim.quantity);
  }

  const lines: SplitLine[] = [];
  for (const { itemId, missing } of needs) {
    const given = new Map<string, SplitLine>();
    let left = missing;
    while (left > 0 && people.length > 0) {
      const ranked = people.map((person) => {
        const units = unitsByPerson.get(person.userId)!;
        const has = units.get(itemId) ?? 0;
        return {
          ...person,
          units,
          has,
          turns: Math.floor(has / person.party),
          load: units.size + (has > 0 ? 0 : 1),
        };
      });
      // Costs are compared by cross-multiplying, so no rounding decides a tie.
      const next = ranked.reduce((best, p) =>
        p.turns < best.turns ||
        (p.turns === best.turns && p.load * strength(best) < best.load * strength(p))
          ? p
          : best,
      );
      const add = Math.min(left, next.party - (next.has % next.party));
      next.units.set(itemId, next.has + add);
      left -= add;
      const line = given.get(next.userId);
      if (line) line.add += add;
      else given.set(next.userId, { itemId, userId: next.userId, add });
    }
    lines.push(...given.values());
  }
  return lines;
}
