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
