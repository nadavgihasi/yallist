import type { QueryClient } from '@tanstack/react-query';

import type { ProfileChanges } from './profile';
import { tripsKey } from './trips';

/**
 * What each trip shows of my profile, in its own copy. Not my name: a trip keeps the one I joined
 * with.
 */
const SEEN_IN_TRIPS = ['avatarColor', 'paymentPhone'] as const;

export const seenInTrips = (changes: ProfileChanges) =>
  SEEN_IN_TRIPS.some((key) => changes[key] !== undefined);

/**
 * Reloads the trips after I changed how I look in them, so none keeps, say, an old phone. Not a
 * trip with a change of mine still pending: that would briefly show it without the change, and it
 * reloads after its last change anyway (`useTripAction`).
 */
export function reloadTrips(queryClient: QueryClient) {
  void queryClient.invalidateQueries({ queryKey: tripsKey });
  void queryClient.invalidateQueries({
    queryKey: ['trip'],
    predicate: ({ queryKey }) => !queryClient.isMutating({ mutationKey: queryKey }),
  });
}
