import { meetupTarget } from '@yallist/domain';

import { daysBetween } from '@/lib/dates';
import { readable } from '@/lib/share';
import type { TripSummary } from '@/state/types';

import { cardGlance } from './cardGlance';

/** The days before the trip from which an organizer is asked where, and when, to meet. */
const PLACE_DAYS = 7;
const HOUR_DAYS = 3;

export type NextStep =
  /** We leave: when and where, as far as they're known. */
  | { kind: 'tomorrow' | 'today'; hour?: string; place?: string }
  | { kind: 'items' | 'invite' | 'place' | 'hour' | 'choose' };

/**
 * The one thing for me to do about my next trip, from what the home list already has
 * (docs/specs/home-next-step.md). `day`: today. Undefined when there's nothing to say.
 */
export function nextStep(data: TripSummary, day: string, me: string): NextStep | undefined {
  const { trip, members, itemCount } = data;
  // An API from before the hour, or a saved copy, sends no field: then nobody is asked for one.
  const hour = trip.meetupTime as string | null | undefined;
  const left = daysBetween(day, trip.startsOn);
  if (left < 0) return undefined;
  if (left <= 1) {
    const place = readable(trip.meetupText);
    return {
      kind: left === 0 ? 'today' : 'tomorrow',
      ...(hour && { hour }),
      ...(place && { place }),
    };
  }
  if (itemCount === 0) return { kind: 'items' };
  if (members.length === 1) return { kind: 'invite' };
  if (members.find((m) => m.userId === me)?.role === 'organizer') {
    if (left <= PLACE_DAYS && !meetupTarget(trip.meetupText, trip.meetupPoint)) {
      return { kind: 'place' };
    }
    if (left <= HOUR_DAYS && hour === null) return { kind: 'hour' };
  }
  const { missing, mine } = cardGlance(data);
  return missing > 0 && mine === 0 ? { kind: 'choose' } : undefined;
}
