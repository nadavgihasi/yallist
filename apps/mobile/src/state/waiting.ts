import type { Mutation } from '@tanstack/react-query';
import type { PersistedClient } from '@tanstack/react-query-persist-client';

import { applyAction, type Action } from './reducer';
import type { TripData } from './types';

/** A change of one trip that still waits, as its mutation holds it. */
export interface Waiting {
  state: { variables: Action; context: { before?: TripData } };
}

/**
 * The trip once a change is refused: `before` it, with the changes made after it applied again.
 * Each of them now remembers the trip without the refused one, or its own refusal would bring that
 * one back.
 */
export function rollBack(before: TripData, later: readonly Waiting[], me: string): TripData {
  return later.reduce((data, { state }) => {
    state.context.before = data;
    return applyAction(data, state.variables, me);
  }, before);
}

/**
 * `client` as it should be saved: each trip as the API has it, without the changes that wait. The
 * queue isn't saved, so after a restart a change that was never sent would look saved. A copy: the
 * screen keeps showing them.
 */
export function withoutWaiting(
  client: PersistedClient,
  mutations: readonly Mutation<unknown, Error, unknown, unknown>[],
): PersistedClient {
  // From before the first change of each trip that still waits, by trip id.
  const held = new Map<unknown, TripData>();
  for (const { options, state } of mutations) {
    // The changes' own key, as `tripKey`: leaving or deleting wait under longer ones.
    const [root, tripId, ...rest] = options.mutationKey ?? [];
    const { before } = (state.context ?? {}) as { before?: TripData };
    if (state.status !== 'pending' || root !== 'trip' || rest.length > 0) continue;
    if (before && !held.has(tripId)) held.set(tripId, before);
  }
  if (held.size === 0) return client;
  const queries = client.clientState.queries.map((query) => {
    const [root, tripId] = query.queryKey;
    const data = root === 'trip' ? held.get(tripId) : undefined;
    return data ? { ...query, state: { ...query.state, data } } : query;
  });
  return { ...client, clientState: { ...client.clientState, queries } };
}
