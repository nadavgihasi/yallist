import { describe, expect, it } from 'vitest';

import { ltr } from './bidi';
import { calendarUrl, type CalendarTrip } from './calendarUrl';

const bare = { id: 'trip-1', name: 'סוף שבוע & כיף', startsOn: '2026-12-31', endsOn: '2026-12-31' };
const event = (more: Partial<CalendarTrip> = {}) => {
  const url = new URL(calendarUrl({ ...bare, ...more }, 'https://yallist.example/'));
  const get = (key: string) => url.searchParams.get(key);
  return { url, get, lines: get('details')!.replaceAll('\u200F', '').split('\n') };
};
const link = 'https://maps.app.goo.gl/abc';

describe('calendarUrl', () => {
  it('is an all-day event that ends the day after the last one', () => {
    const { url, get, lines } = event();
    expect(url.origin + url.pathname).toBe('https://calendar.google.com/calendar/render');
    expect(get('action')).toBe('TEMPLATE');
    expect(get('text')).toBe(bare.name);
    expect(get('dates')).toBe('20261231/20270101');
    expect(get('location')).toBeNull();
    expect(lines).toEqual(['לטיול ב־Yallist: https://yallist.example/trips/trip-1']);
  });

  it('is where the group sleeps, or else where it meets', () => {
    const meet = { meetupText: 'צומת גולני', meetupTime: '09:30' };
    expect(event(meet).get('location')).toBe('צומת גולני');
    const both = event({ ...meet, stay: { place: 'צימר הגפן', checkIn: '15:00' } });
    expect(both.get('location')).toBe('צימר הגפן');
    expect(both.lines[0]).toBe(`שעת מפגש: ${ltr('09:30')}`);
    expect(both.lines[1]).toContain('צומת גולני');
    expect(both.lines[2]).toBe(`כניסה ללינה: ${ltr('15:00')}`);
    const hourOnly = event({ ...meet, stay: { place: null, checkIn: '15:00' } });
    expect(hourOnly.get('location')).toBe('צומת גולני');
  });

  it('puts a map link or a point in the text, not in the location', () => {
    const { get, lines } = event({
      meetupText: 'חניון',
      meetupPoint: { lat: 31.5, lng: 35.4 },
      stay: { place: link, checkIn: null },
    });
    expect(get('location')).toBeNull();
    expect(lines).toContain('ניווט לנקודת המפגש: https://waze.com/ul?ll=31.5,35.4&navigate=yes');
    expect(lines).toContain(`ניווט ללינה: ${link}`);
  });

  it('leaves out the note and everything else about the trip', () => {
    const trip = {
      ...bare,
      stay: { place: 'צימר', checkIn: '15:00', checkOut: '11:00', note: 'קוד 2580' },
      inviteToken: 'secret-token',
    };
    const url = decodeURIComponent(calendarUrl(trip, 'https://yallist.example'));
    expect(url).not.toContain('2580');
    expect(url).not.toContain('secret-token');
  });
});
