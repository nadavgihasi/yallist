import { he } from '@/i18n/he';

import type { Action } from './reducer';

/**
 * What to say when the API didn't take `action`: `status` says why, if it answered. `companions`:
 * how many came with me before it, for whom a car may have room for one but not all.
 */
export function refusalText(action: Action, status: number | undefined, companions = 0): string {
  if (action.type === 'setCompanions' && status === 409) return he.rides.errors.noRoom;
  if (action.type === 'setSplitByPeople' && status === 403) return he.people.organizersOnly;
  if (action.type === 'setRide') {
    const { kind } = action.ride;
    if (kind === 'seat' && status === 409) {
      return companions > 0 ? he.rides.errors.noRoom : he.rides.errors.full;
    }
    if (kind === 'seat' && status === 404) return he.rides.errors.gone;
    if (kind === 'car' && status === 409) return he.rides.errors.seatsTaken;
  }
  if (action.type === 'addMeal' || action.type === 'editMeal') {
    // 410: this very meal was added, then deleted, while its answer was lost.
    if (status === 410 || (status === 404 && action.type === 'editMeal')) {
      return he.meals.errors.gone;
    }
    if (status === 400) return he.meals.errors.changed;
  }
  const conflict = status === 409;
  return !conflict
    ? he.errors.failed
    : action.type === 'setClaim' || action.type === 'addToRun'
      ? he.errors.claimTaken
      : action.type === 'addCategory' || action.type === 'editCategory'
        ? he.errors.categoryExists
        : action.type === 'editItem'
          ? he.errors.itemEditRefused
          : action.type === 'setInCart' ||
              action.type === 'cancelRun' ||
              (action.type === 'addItem' && action.runId)
            ? he.errors.runOver
            : he.errors.failed;
}
