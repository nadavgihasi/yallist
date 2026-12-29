import { onlineManager, useMutation, useQueryClient } from '@tanstack/react-query';
import { parseResponse, type InferRequestType } from 'hono/client';
import { useSyncExternalStore } from 'react';

import { api } from '@/lib/api';

import { tripKey, tripsKey } from './trips';

type Lines = InferRequestType<(typeof api.trips)[':tripId']['claims']['$post']>['json']['lines'];

/**
 * Hands out a draft (POST /trips/:id/claims). Not a `useTripAction`: the sheet waits for the
 * answer, and offline it fails at once, so an old draft never waits in line to go out.
 */
export function useSplitClaims(tripId: string) {
  const queryClient = useQueryClient();
  const key = tripKey(tripId);
  // Returned, so the result is shown once the trip has it. After a failure too: the request may
  // have gone through and only its answer got lost.
  const refetch = () =>
    Promise.all([
      queryClient.invalidateQueries({ queryKey: key }),
      queryClient.invalidateQueries({ queryKey: tripsKey }),
    ]);
  return useMutation({
    // Under the trip's key: its realtime refresh waits while this is pending.
    mutationKey: [...key, 'split'],
    networkMode: 'always',
    mutationFn: (lines: Lines) =>
      parseResponse(api.trips[':tripId'].claims.$post({ param: { tripId }, json: { lines } })),
    onSuccess: refetch,
    onError: refetch,
  });
}

export const useOnline = () =>
  useSyncExternalStore(
    (changed) => onlineManager.subscribe(changed),
    () => onlineManager.isOnline(),
    () => true,
  );
