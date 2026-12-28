import type { Car, Rides } from '@yallist/domain';
import { describe, expect, it } from 'vitest';

import type { TripData, TripMember } from '@/state/types';

import { deriveTrip } from './derive';
import { deriveRides, ridesShareText, ridesShown, ridesStatus } from './rides';

const member = (userId: string, status: TripMember['status'] = 'active'): TripMember => ({
  userId,
  displayName: userId,
  role: 'member',
  status,
  joinedAt: '2026-11-01T10:00:00Z',
  color: '#FFD9C2',
});

const car = (driverId: string, riders: string[] = [], seats = 3): Car => ({
  driverId,
  seats,
  riders,
});

function trip(rides: Rides | undefined, names = ['dana', 'me', 'noa']): TripData {
  return {
    members: names.map((n) => member(n)),
    items: [],
    claims: [],
    expenses: [],
    payments: [],
    runs: [],
    transfers: [],
    rides,
  } as unknown as TripData;
}

/** What I see of `cars` and `own`, and the line about them. */
function see(
  cars: Car[],
  own: string[] = [],
  { ended = false, names = undefined as string[] | undefined } = {},
) {
  const data = trip({ cars, own, companions: {} }, names);
  const view = deriveTrip(data, 'me');
  const rides = deriveRides(data, view, 'me')!;
  return {
    ...rides,
    status: ridesStatus(rides, view, ended),
    shown: ridesShown(rides, view, ended),
  };
}

const name = (n: string) => `⁨${n}⁩`;

describe('deriveRides', () => {
  it('lists who has no ride, me first, and counts the free seats', () => {
    const got = see([car('dana', ['gil'], 2), car('tal')], ['ben'], {
      names: ['noa', 'dana', 'gil', 'tal', 'ben', 'me'],
    });
    expect(got.state).toBe('none');
    expect(got.noRide).toEqual(['me', 'noa']);
    expect(got.free).toBe(4);
    expect(got.myCar).toBeUndefined();
  });

  it('knows the car I drive or sit in', () => {
    expect(see([car('me')])).toMatchObject({ state: 'driving', myCar: car('me') });
    expect(see([car('dana', ['me'])])).toMatchObject({
      state: 'seated',
      myCar: car('dana', ['me']),
    });
    expect(see([car('dana')], ['me']).state).toBe('own');
  });

  it('counts only members who are in the trip', () => {
    const data = trip({ cars: [car('dana')], own: [], companions: {} }, ['dana', 'me']);
    data.members.push(member('gone', 'removed'), member('waiting', 'pending'));
    expect(deriveRides(data, deriveTrip(data, 'me'), 'me')!.noRide).toEqual(['me']);
  });

  it('is nothing when the API sends no rides', () => {
    const data = trip(undefined);
    expect(deriveRides(data, deriveTrip(data, 'me'), 'me')).toBeUndefined();
  });
});

describe('ridesShown', () => {
  it('asks for two people or a car, and after the trip for a car', () => {
    expect(see([]).shown).toBe(true);
    expect(see([], [], { names: ['me'] }).shown).toBe(false);
    expect(see([car('me')], [], { names: ['me'] }).shown).toBe(true);
    expect(see([], [], { ended: true }).shown).toBe(false);
    expect(see([car('dana')], [], { ended: true }).shown).toBe(true);
  });
});

describe('ridesStatus', () => {
  it.each<[string, Car[], string[], string]>([
    ['no cars', [], [], 'באים עם רכב? מציעים מקומות'],
    [
      'undecided, one short, one free',
      [car('dana', ['noa'], 2)],
      [],
      'חסר טרמפ אחד · מקום פנוי אחד',
    ],
    ['undecided, two short, three free', [car('dana')], [], 'חסרים 2 טרמפים · 3 פנויים'],
    ['undecided, nothing free', [car('dana', ['noa'], 1)], [], 'חסר טרמפ אחד · אין מקום פנוי'],
    ['driving, nobody yet', [car('me')], [], 'הרכב שלך · 3 פנויים'],
    ['driving, one seat', [car('me', [], 1)], [], 'הרכב שלך · מקום פנוי אחד'],
    ['driving, some taken', [car('me', ['noa'])], [], 'הרכב שלך · 1 מתוך 3 תפוסים'],
    ['driving, full', [car('me', ['noa'], 1)], [], 'הרכב שלך · מלא'],
    ['seated', [car('dana', ['me'])], [], `ברכב של ${name('dana')}`],
    ['on my own, someone short', [car('dana')], ['me'], 'אגיע לבד · חסר טרמפ אחד'],
    ['on my own, all sorted', [car('dana', ['noa'])], ['me'], 'אגיע לבד · כולם מסודרים'],
  ])('%s', (_, cars, own, status) => {
    expect(see(cars, own).status).toBe(status);
  });

  it.each<[string, Car[], string[], string]>([
    ['drove', [car('me', ['noa'])], [], 'הרכב שלך'],
    ['rode', [car('dana', ['me'])], [], `ברכב של ${name('dana')}`],
    ['had none, one car', [car('dana')], [], 'רכב אחד'],
    ['came alone, two cars', [car('dana'), car('noa')], ['me'], '2 רכבים'],
  ])('after the trip, when I %s', (_, cars, own, status) => {
    expect(see(cars, own, { ended: true }).status).toBe(status);
  });
});

describe('ridesShareText', () => {
  it('sends what the card shows, with my name instead of "me"', () => {
    const cars = [{ ...car('dana', ['gil']), place: 'חיפה', leavesAt: '06:30' }, car('me')];
    const data = trip({ cars, own: ['ben'], companions: {} }, ['dana', 'gil', 'me', 'ben', 'noa']);
    data.members[2]!.displayName = 'רון';
    const view = deriveTrip(data, 'me');
    const text = ridesShareText('כנרת', deriveRides(data, view, 'me')!, view, 'https://x.y/j/a');
    expect(text.replace(/[\u200f\u2066\u2068\u2069]/g, '')).toBe(
      [
        'מי נוסע עם מי לכנרת:',
        '',
        '🚗 הרכב של dana: יש 2 מקומות פנויים',
        'יציאה: חיפה, בשעה 06:30',
        '',
        '🚗 הרכב של רון: יש 3 מקומות פנויים',
        '',
        'בלי הסעה: noa',
        '',
        'בוחרים מקום כאן: https://x.y/j/a',
      ].join('\n'),
    );
  });
});
