import type { Car, Rides } from '@yallist/domain';
import { describe, expect, it } from 'vitest';

import type { TripData, TripMember } from '@/state/types';

import { deriveTrip } from './derive';
import {
  canSetCompanions,
  deriveRides,
  named,
  namedAloud,
  offersFirstCar,
  ridesShareText,
  ridesShown,
  ridesStatus,
  welcome,
} from './rides';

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
  { ended = false, names = undefined as string[] | undefined, companions = {} } = {},
) {
  const data = trip({ cars, own, companions }, names);
  const view = deriveTrip(data, 'me');
  const rides = deriveRides(data, view, 'me')!;
  return {
    ...rides,
    status: ridesStatus(rides, view, ended),
    shown: ridesShown(rides, view, ended),
  };
}

const name = (n: string) => `⁨${n}⁩`;

describe('offersFirstCar', () => {
  it('asks for a car under the today card, but not twice under the plan card', () => {
    expect(offersFirstCar(see([]), false)).toBe(true);
    expect(offersFirstCar(see([]), true)).toBe(false);
    expect(offersFirstCar(see([car('dana')]), false)).toBe(false);
  });
});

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

  it('adds up who comes with the members who are in the trip', () => {
    const companions = { dana: 2, me: 1, gone: 3, waiting: 4 };
    const data = trip({ cars: [], own: [], companions }, ['dana', 'me', 'noa']);
    data.members.push(member('gone', 'removed'), member('waiting', 'pending'));
    expect(deriveRides(data, deriveTrip(data, 'me'), 'me')!.extra).toBe(3);
  });

  it('adds nobody for an API that sends no companions', () => {
    const data = trip({ cars: [], own: [] } as unknown as Rides);
    expect(deriveRides(data, deriveTrip(data, 'me'), 'me')!.extra).toBe(0);
  });

  it('is nothing when the API sends no rides', () => {
    const data = trip(undefined);
    expect(deriveRides(data, deriveTrip(data, 'me'), 'me')).toBeUndefined();
  });
});

describe('canSetCompanions', () => {
  const rides = (value: unknown) => {
    const data = trip(value as Rides | undefined);
    return deriveRides(data, deriveTrip(data, 'me'), 'me');
  };
  const empty = { cars: [], own: [], companions: {} };

  it('takes rides with companions, on a trip not over', () => {
    expect(canSetCompanions(rides(empty), false)).toBe(true);
    expect(canSetCompanions(rides(empty), true)).toBe(false);
    expect(canSetCompanions(rides({ cars: [], own: [] }), false)).toBe(false);
    expect(canSetCompanions(rides(undefined), false)).toBe(false);
  });
});

describe('welcome', () => {
  const both = (card: boolean, ridesControl: boolean) => ({ card, ridesControl });

  it('asks who comes along right after joining, in place of the rides card', () => {
    expect(welcome(true, false, 2, true)).toEqual(both(true, false));
    expect(welcome(true, false, 0, true)).toEqual(both(true, false));
  });

  it('only asks what to bring where nobody can be added', () => {
    expect(welcome(true, false, 2, false)).toEqual(both(true, false));
    expect(welcome(true, false, 0, false)).toEqual(both(false, false));
  });

  it('shows neither until it knows whether it was dismissed', () => {
    expect(welcome(true, undefined, 2, true)).toEqual(both(false, false));
  });

  it('stays away once dismissed, also with `joined` left in the URL', () => {
    expect(welcome(true, true, 2, true)).toEqual(both(false, true));
  });

  it('tells what came of the picks, also when nothing is missing or it was put away before', () => {
    expect(welcome(true, false, 0, false, true)).toEqual(both(true, false));
    expect(welcome(true, true, 0, true, true)).toEqual(both(true, false));
    expect(welcome(true, undefined, 2, true, true)).toEqual(both(false, false));
    expect(welcome(false, true, 2, true, true)).toEqual(both(false, true));
  });

  it('is only for who just joined', () => {
    expect(welcome(false, false, 2, true)).toEqual(both(false, true));
    expect(welcome(false, undefined, 2, true)).toEqual(both(false, true));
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

describe('with companions', () => {
  const names = ['dana', 'me', 'noa', 'gil'];

  it('counts seats: taken, free, waiting and mine', () => {
    const got = see([car('dana', ['noa'], 4)], [], {
      names,
      companions: { noa: 1, me: 2, gil: 1, dana: 3 },
    });
    expect(got).toMatchObject({ free: 2, mine: 2, need: 3, waiting: 5, fits: false });
    expect(see([car('dana', [], 3)], [], { companions: { me: 2 } }).fits).toBe(true);
    // Not split between cars.
    expect(see([car('dana', [], 2), car('noa', [], 2)], [], { companions: { me: 2 } }).fits).toBe(
      false,
    );
  });

  it('has no free seat, not fewer, in a car taken past its seats', () => {
    const cars = [car('dana', ['noa'], 2), car('gil', [], 2)];
    expect(see(cars, [], { names, companions: { noa: 4 } }).free).toBe(2);
    expect(see([car('me', ['noa'], 2)], [], { companions: { noa: 4 } }).status).toBe(
      'הרכב שלך · מלא',
    );
  });

  it('knows nothing of them from an older API', () => {
    const data = trip({ cars: [car('dana', ['noa'])], own: [] } as unknown as Rides);
    const got = deriveRides(data, deriveTrip(data, 'me'), 'me')!;
    expect(got).toMatchObject({ companions: undefined, mine: 0, need: 1, waiting: 1, free: 2 });
  });

  it.each<[string, Car[], string[], Rides['companions'], string]>([
    ['undecided, with two', [car('dana', ['noa'], 4)], [], { me: 2 }, 'חסרים 3 טרמפים · 3 פנויים'],
    ['on my own, all sorted', [car('dana', ['noa'])], ['me'], { me: 2 }, 'אגיע לבד · כולם מסודרים'],
    ['seated, alone', [car('dana', ['me'])], [], { noa: 2 }, `ברכב של ${name('dana')}`],
    ['seated, with two', [car('dana', ['me'])], [], { me: 2 }, `3 מקומות ברכב של ${name('dana')}`],
    [
      'driving, some taken',
      [car('me', ['noa'])],
      [],
      { noa: 1, me: 2 },
      'הרכב שלך · 2 מתוך 3 תפוסים',
    ],
    ['driving, full', [car('me', ['noa'])], [], { noa: 2 }, 'הרכב שלך · מלא'],
  ])('says %s', (_, cars, own, companions, status) => {
    expect(see(cars, own, { companions }).status).toBe(status);
  });

  it('does not count seats in the line about a ride that is over', () => {
    const got = see([car('dana', ['me'])], [], { ended: true, companions: { me: 2 } });
    expect(got.status).toBe(`ברכב של ${name('dana')}`);
  });

  it('writes and says who comes with a name', () => {
    expect(named('נועה')).toBe(name('נועה'));
    expect(named('Noa', 2)).toBe(`${name('Noa')} \u2066+2\u2069`);
    expect(namedAloud('Noa', 2)).toBe(`${name('Noa')} ועוד 2`);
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
