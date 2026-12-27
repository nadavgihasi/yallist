import type { QueryClient } from '@tanstack/react-query';

import type { ProfileChanges } from './profile';
import { tripsKey } from './trips';

/** What others see of me in a trip: it comes with each trip's members, not from my profile. */
const SEEN_IN_TRIPS = ['displayName', 'avatarColor', 'paymentPhone'] as const;

export const seenInTrips = (changes: ProfileChanges) =>
  SEEN_IN_TRIPS.some((key) => changes[key] !== undefined);

/** Reloads the trips after I changed how I look in them, so none keeps, say, an old phone. */
export function reloadTrips(queryClient: QueryClient) {
  void queryClient.invalidateQueries({ queryKey: tripsKey });
  void queryClient.invalidateQueries({ queryKey: ['trip'] });
}
