import { onlineManager, useMutation, useQueryClient } from '@tanstack/react-query';
import { parseResponse, type InferRequestType } from 'hono/client';
import { useSyncExternalStore } from 'react';

import { api, statusOf } from '@/lib/api';
import { pickResult, type PickOutcome } from '@/lib/joinPicks';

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

/** Joining waits for this answer, so both tries together get no longer. */
const PICKS_MS = 10_000;

/**
 * Takes what a guest ticked before joining, once they're in. Never throws: they are in the trip
 * either way, and it says how this went. A lost answer or a server error is tried once more,
 * which gives nothing twice (`held`).
 *
 * `mayHold`: they may have been in the trip all along (signed in just now, on a new device), so
 * what they already hold is read first. Without it the API would take that for these picks.
 */
export async function takePicks(
  tripId: string,
  picks: Lines,
  mayHold = false,
): Promise<PickOutcome> {
  const stop = new AbortController();
  const timer = setTimeout(() => stop.abort(), PICKS_MS);
  const init = { signal: stop.signal };
  const send = (lines: Lines) =>
    parseResponse(
      api.trips[':tripId'].claims.$post({ param: { tripId }, json: { lines } }, { init }),
    );
  try {
    const claims = mayHold
      ? (await parseResponse(api.trips[':tripId'].$get({ param: { tripId } }, { init }))).claims
      : [];
    const lines = picks.map((line) => ({
      ...line,
      held:
        claims.find((c) => c.itemId === line.itemId && c.userId === line.userId)?.quantity ??
        line.held,
    }));
    const { given } = await send(lines).catch((error: unknown) => {
      if (stop.signal.aborted || (statusOf(error) ?? 500) < 500) throw error;
      return send(lines);
    });
    return pickResult(lines, given);
  } catch {
    return mayHold ? 'failedHeld' : 'failed';
  } finally {
    clearTimeout(timer);
  }
}

export const useOnline = () =>
  useSyncExternalStore(
    (changed) => onlineManager.subscribe(changed),
    () => onlineManager.isOnline(),
    () => true,
  );
