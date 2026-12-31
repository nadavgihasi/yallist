import { weightsByPeople, type Rides } from '@yallist/domain';

import { he } from '@/i18n/he';
import type { TripData } from '@/state/types';

import type { TripView } from './derive';
import { perPersonText } from './labels';

/** How an expense is split: equally, by weight, or each person's part typed (Splitwise's). */
export type SplitMode = 'equal' | 'weights' | 'parts';

/** What the trip gives: +N and 1+N by id, active members only. */
export interface People {
  extra: Record<string, number>;
  weights: Record<string, number>;
}

/** What I chose myself; anything missing follows the trip. */
export interface SplitChoice {
  mode?: SplitMode;
  weights?: Record<string, number>;
}

/** Whether the trip splits by people. Undefined from an API from before the setting. */
export const splitSetting = (data: TripData): boolean | undefined => data.trip.splitByPeople;

/**
 * Undefined while there's nothing to weigh by: the setting is off, or nobody brings anyone. `here`
 * weighs this one expense though the trip's setting is off.
 */
export function peopleSplit(data: TripData, view: TripView, here = false): People | undefined {
  if (!splitSetting(data) && !here) return undefined;
  // An API from before rides, or before companions, sends neither.
  const rides = data.rides as Rides | undefined;
  const companions: Rides['companions'] | undefined = rides?.companions;
  if (!companions) return undefined;
  const weights = weightsByPeople(view.activeIds, companions);
  if (Object.keys(weights).length === 0) return undefined;
  const extra = Object.fromEntries(Object.keys(weights).map((id) => [id, companions[id]!]));
  return { extra, weights };
}

/** Whether any of `ids` brings someone. */
export const bringsPeople = (ids: readonly string[], people: People | undefined) =>
  !!people && ids.some((id) => people.extra[id]);

/**
 * How many people an equal split between `shares` leaves out of the count, to offer splitting by
 * people: undefined where that would change nothing, or the trip already does it. An API from
 * before the setting can't, so it isn't offered there.
 */
export function uncounted(
  data: TripData,
  view: TripView,
  shares: readonly string[],
): { shares: number; people: number } | undefined {
  if (splitSetting(data) !== false || shares.length < 2) return undefined;
  const people = peopleSplit(data, view, true);
  if (!bringsPeople(shares, people)) return undefined;
  return {
    shares: shares.length,
    people: shares.reduce((sum, id) => sum + (people?.weights[id] ?? 1), 0),
  };
}

/**
 * The split as it stands now, worked out on every render so that what I didn't choose follows the
 * trip. `used` is what gets sent: the weights of those in `shares`, only when splitting by weight.
 */
export function splitNow(choice: SplitChoice, shares: string[], people: People | undefined) {
  const mode = choice.mode ?? (bringsPeople(shares, people) ? 'weights' : 'equal');
  // For everyone, so ticking someone again brings theirs back.
  const weights = choice.weights ?? people?.weights ?? {};
  const used: Record<string, number> =
    mode === 'weights'
      ? Object.fromEntries(Object.entries(weights).filter(([id]) => shares.includes(id)))
      : {};
  return {
    mode,
    weights,
    used,
    byPeople: !!people && !choice.weights,
    canReset: !!people && !!choice.weights,
  };
}

/**
 * The choice after ticking or unticking: unticking the last one who brings someone doesn't move
 * the form back to an equal split.
 */
export function keepMode(
  choice: SplitChoice,
  shares: string[],
  next: string[],
  people: People | undefined,
): SplitChoice {
  const drops =
    !choice.mode &&
    splitNow(choice, shares, people).mode === 'weights' &&
    splitNow(choice, next, people).mode === 'equal';
  return drops ? { ...choice, mode: 'weights' } : choice;
}

const sameWeights = (a: Record<string, number>, b: Record<string, number>) =>
  Object.keys(a).length === Object.keys(b).length &&
  Object.entries(a).every(([id, weight]) => b[id] === weight);

/** The choice after stepping a weight. Stepped back to the trip's, the weights follow it again. */
export const stepWeights = (
  next: Record<string, number>,
  people: People | undefined,
): SplitChoice =>
  people && sameWeights(next, people.weights)
    ? { mode: 'weights' }
    : { mode: 'weights', weights: next };

/**
 * The line under the chips: what each one pays, or each person where some weigh more. A saved
 * expense (no `extra`) with weights gets none: its chips already say how many each one pays for.
 */
export function shareLine(
  amount: number | undefined,
  shares: readonly string[],
  weights: Record<string, number> = {},
  extra?: Record<string, number>,
): string | undefined {
  const total = shares.reduce((sum, id) => sum + (weights[id] ?? 1), 0);
  if (total > shares.length && !extra) return undefined;
  const per = perPersonText(amount, total);
  if (per === undefined) return undefined;
  return total > shares.length ? he.item.perHead(per) : he.item.perPerson(per);
}

/**
 * Whether the API saved a run equally though weights went with it: a deploy overlap or a
 * rollback. Weights of 1 are never echoed, so they don't count.
 */
export const weightsDropped = (
  weights: Record<string, number> | undefined,
  saved: { weights?: Record<string, number> },
) => !saved.weights && Object.values(weights ?? {}).some((weight) => weight > 1);
