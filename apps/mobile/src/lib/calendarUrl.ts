import { meetupLinks, meetupTarget, parseMapLink, type LatLng } from '@yallist/domain';

import { he } from '@/i18n/he';

import { isolate, ltr } from './bidi';
import { addDays } from './dates';

/**
 * All that a calendar event is made of. Calendars are often shared, so it is given no note about
 * where the group sleeps, money, phone numbers or invite.
 */
export interface CalendarTrip {
  id: string;
  name: string;
  startsOn: string;
  endsOn: string;
  meetupText?: string;
  meetupPoint?: LatLng;
  meetupTime?: string | null;
  /** Missing from an older API. */
  stay?: { place: string | null; checkIn: string | null };
}

const compact = (iso: string) => iso.replaceAll('-', '');

/** Starts a line right to left even when it goes on in English. */
const RLM = '\u200F';

/** Google Calendar's form for a new event, filled in with the trip (docs/specs/add-to-calendar.md). */
export function calendarUrl(trip: CalendarTrip, site: string): string {
  const { meetupText, meetupPoint, meetupTime, stay } = trip;
  const named = (place: string | null | undefined) =>
    place && !parseMapLink(place) ? place : undefined;
  const meetup = named(meetupText);
  const location = stay?.place ? named(stay.place) : meetup;
  // A calendar can't search for a link or a point, so those are lines to tap.
  const wayTo = (place: string | null | undefined, point?: LatLng) => {
    const links = meetupLinks(place ?? undefined, point);
    return links && ('link' in links || point)
      ? meetupTarget(place ?? undefined, point)?.url
      : undefined;
  };
  const meetupWay = wayTo(meetupText, meetupPoint);
  const stayWay = wayTo(stay?.place);
  const words = he.calendar;
  const details = [
    meetupTime && words.time(ltr(meetupTime)),
    meetup && words.place(isolate(meetup)),
    meetupWay && words.navigate(meetupWay),
    stay?.checkIn && words.checkIn(ltr(stay.checkIn)),
    stayWay && words.navigateStay(stayWay),
    words.trip(`${site.replace(/\/+$/, '')}/trips/${trip.id}`),
  ].filter(Boolean);
  const params = {
    action: 'TEMPLATE',
    text: trip.name,
    // All day. The end is the day after the last one.
    dates: `${compact(trip.startsOn)}/${compact(addDays(trip.endsOn, 1))}`,
    ...(location && { location }),
    details: details.map((line) => RLM + line).join('\n'),
  };
  const query = Object.entries(params).map(([key, value]) => `${key}=${encodeURIComponent(value)}`);
  return `https://calendar.google.com/calendar/render?${query.join('&')}`;
}
