import type { TripData } from '@/state/types';

export type TripFields = Pick<TripData['trip'], 'name' | 'startsOn' | 'endsOn'>;

/**
 * The fields the person changed in the trip form, to save just those. `opened` is the trip as the
 * form first showed it, not as it is now: a refetch meanwhile must not make untouched fields count
 * as changes and write the old values back. Names are compared trimmed, as they're saved.
 */
export function changedFields(opened: TripFields, now: TripFields): Partial<TripFields> {
  const name = now.name.trim();
  return {
    ...(name !== opened.name.trim() && { name }),
    ...(now.startsOn !== opened.startsOn && { startsOn: now.startsOn }),
    ...(now.endsOn !== opened.endsOn && { endsOn: now.endsOn }),
  };
}
