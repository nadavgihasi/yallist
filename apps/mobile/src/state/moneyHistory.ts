import { useInfiniteQuery } from '@tanstack/react-query';
import { parseResponse, type InferResponseType } from 'hono/client';

import { api } from '@/lib/api';

export type MoneyEntry = InferResponseType<
  (typeof api.trips)[':tripId']['activity']['$get'],
  200
>['entries'][number];

/** The trip's activity log. Not saved on the device (`isPersisted`). */
export const activityKey = (tripId: string) => ['activity', tripId] as const;

/** Who added, changed or deleted which expense or payment, newest first, a page at a time. */
export const useMoneyHistory = (tripId: string) =>
  useInfiniteQuery({
    queryKey: [...activityKey(tripId), 'money'],
    queryFn: ({ pageParam }) =>
      parseResponse(
        api.trips[':tripId'].activity.$get({
          param: { tripId },
          query: { filter: 'money', ...(pageParam && { cursor: pageParam }) },
        }),
      ),
    initialPageParam: '',
    getNextPageParam: (last) => last.nextCursor ?? undefined,
    // Every loaded page refetches on a change, so they aren't kept for long once out of sight.
    gcTime: 5 * 60 * 1000,
    // Offline fails rather than waits, so the screen can say a connection is needed; web would
    // otherwise sit on the placeholder, or on a "more" button that does nothing.
    networkMode: 'always',
    refetchOnReconnect: true,
  });
