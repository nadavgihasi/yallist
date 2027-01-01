import { describe, expect, it } from 'vitest';

import type { TripSummary } from '@/state/types';

import { nextStep } from './nextStep';

const START = '2026-08-20';
const organizer = { userId: 'me', role: 'organizer' };
const member = { userId: 'me', role: 'member' };
const friend = { userId: 'noa', role: 'organizer' };

interface Changes {
  trip?: object;
  members?: object[];
  itemCount?: number;
  glance?: object;
}

/** A trip with nothing left for me to do, but for `changes`. */
const summary = ({ trip, members, itemCount = 5, glance }: Changes = {}) =>
  ({
    trip: {
      startsOn: START,
      endsOn: '2026-08-22',
      meetupText: 'חוף דוגית',
      meetupTime: '08:30',
      ...trip,
    },
    members: members ?? [organizer, friend],
    itemCount,
    glance: { shared: 5, missing: 2, mine: 1, missingNames: ['קפה'], ...glance },
  }) as unknown as TripSummary;

const on = (day: string, changes?: Changes) => nextStep(summary(changes), day, 'me');

describe('nextStep', () => {
  it('has nothing to say when nothing is left for me', () => {
    expect(on('2026-08-18')).toBeUndefined();
  });

  it('says when and where we leave, the day before and on the first day', () => {
    const when = { hour: '08:30', place: 'חוף דוגית' };
    expect(on('2026-08-19')).toEqual({ kind: 'tomorrow', ...when });
    expect(on(START)).toEqual({ kind: 'today', ...when });
    expect(on('2026-08-21')).toBeUndefined();
  });

  it('leaves out an hour or a place it has no words for', () => {
    const link = { meetupText: 'https://maps.app.goo.gl/abc', meetupTime: null };
    expect(on('2026-08-19', { trip: link })).toEqual({ kind: 'tomorrow' });
    // Leaving comes before anything else that's missing.
    expect(on('2026-08-19', { itemCount: 0, members: [organizer], trip: link })).toEqual({
      kind: 'tomorrow',
    });
  });

  it('asks for items first, then for friends', () => {
    expect(on('2026-08-01', { itemCount: 0, members: [organizer] })).toEqual({ kind: 'items' });
    expect(on('2026-08-01', { members: [organizer] })).toEqual({ kind: 'invite' });
  });

  it('asks an organizer for a place in the last week, and an hour in the last three days', () => {
    const none = { meetupText: undefined, meetupTime: null };
    expect(on('2026-08-12', { trip: none })).toBeUndefined();
    expect(on('2026-08-13', { trip: none })).toEqual({ kind: 'place' });
    const noHour = { meetupTime: null };
    expect(on('2026-08-16', { trip: noHour })).toBeUndefined();
    expect(on('2026-08-17', { trip: noHour })).toEqual({ kind: 'hour' });
    expect(on('2026-08-17', { trip: none, members: [member, friend] })).toBeUndefined();
  });

  it('takes a point on the map for a place', () => {
    const point = { meetupText: undefined, meetupPoint: { lat: 32.8, lng: 35.6 } };
    expect(on('2026-08-15', { trip: point })).toBeUndefined();
  });

  it("doesn't ask for an hour an older API can't hold", () => {
    expect(on('2026-08-18', { trip: { meetupTime: undefined } })).toBeUndefined();
  });

  it('asks me to choose something while things are missing and nothing is mine', () => {
    expect(on('2026-08-01', { glance: { mine: 0 } })).toEqual({ kind: 'choose' });
    expect(on('2026-08-01', { glance: { mine: 0, missing: 0 } })).toBeUndefined();
  });
});
