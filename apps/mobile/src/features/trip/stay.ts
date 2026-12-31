import { parseBookingUrl } from '@yallist/domain';

import type { TripData } from '@/state/types';

/** Coming in or going out, and when. */
export interface StayHour {
  kind: 'in' | 'out';
  time: string;
}

/**
 * Where the group sleeps, for a row on a card on `day`: coming in until the first day is over, and
 * going out on the last. Undefined with no place, or with an API from before it.
 */
export function stayRow(
  trip: Pick<TripData['trip'], 'startsOn' | 'endsOn'> & { stay?: TripData['trip']['stay'] },
  day: string,
): { place: string; hour?: StayHour } | undefined {
  const { stay, startsOn, endsOn } = trip;
  if (!stay?.place) return undefined;
  const { place, checkIn, checkOut } = stay;
  if (day <= startsOn) return checkIn ? { place, hour: { kind: 'in', time: checkIn } } : { place };
  if (day === endsOn && checkOut) return { place, hour: { kind: 'out', time: checkOut } };
  return { place };
}

type Stay = TripData['trip']['stay'];

/** What to send of a filled-in form: only what differs from `opened`, and null for what was emptied. */
export function stayChanges(
  opened: Stay,
  form: Omit<Stay, 'place' | 'note'> & { place: string; note: string },
): Partial<Stay> {
  const next: Stay = {
    ...form,
    place: form.place.trim() || null,
    note: form.note.trim() || null,
  };
  const keys = ['place', 'checkIn', 'checkOut', 'note'] as const;
  return Object.fromEntries(keys.filter((k) => next[k] !== opened[k]).map((k) => [k, next[k]]));
}

/** Whether anything about the place to sleep is set. */
export const hasStay = ({ place, checkIn, checkOut, note }: Stay) =>
  Boolean(place || checkIn || checkOut || note);

/** The note cut around its links to booking sites; what's typed around a link isn't part of it. */
export function noteParts(note: string): { text: string; url?: string }[] {
  return note
    .split(/(https:\/\/[^\s<>\u0590-\u05FF]*[^\s<>\u0590-\u05FF.,;:!?)\]}"'*~])/)
    .filter(Boolean)
    .map((text) => {
      const url = parseBookingUrl(text);
      return url ? { text, url } : { text };
    });
}
