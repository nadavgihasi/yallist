import { describe, expect, it, vi } from 'vitest';

import { he } from '@/i18n/he';
import type { TripData, TripMember } from '@/state/types';

import { deriveTrip } from './derive';
import {
  keepMode,
  peopleSplit,
  shareLine,
  splitNow,
  splitSetting,
  stepWeights,
  uncounted,
  weightsDropped,
  type People,
  type SplitChoice,
} from './peopleSplit';

// The theme pulls in react-native, which these unit tests don't run.
vi.mock('@/theme', () => ({ colors: {} }));

const member = (userId: string, status: TripMember['status'] = 'active'): TripMember => ({
  userId,
  displayName: userId,
  role: 'member',
  status,
  joinedAt: '2026-11-01T10:00:00Z',
  color: '#FFD9C2',
});

function trip(on: boolean | undefined, rides: unknown): TripData {
  return {
    trip: on === undefined ? {} : { splitByPeople: on },
    members: [member('dana'), member('me'), member('noa'), member('gone', 'removed')],
    items: [],
    claims: [],
    expenses: [],
    payments: [],
    runs: [],
    categories: [],
    rides,
  } as unknown as TripData;
}

const split = (data: TripData) => peopleSplit(data, deriveTrip(data, 'me'));
const companions = (by: Record<string, number>) => ({ cars: [], own: [], companions: by });

/** The trip where each of `by` brings that many. */
const people = (by: Record<string, number>): People | undefined =>
  split(trip(true, companions(by)));

const everyone = ['dana', 'me', 'noa'];

describe('peopleSplit', () => {
  it('gives who comes with each active member, and their weight', () => {
    expect(people({ dana: 3, me: 0 })).toEqual({ extra: { dana: 3 }, weights: { dana: 4 } });
  });

  it('gives nothing without the setting, or from an older API', () => {
    const rides = companions({ dana: 3 });
    expect(split(trip(false, rides))).toBeUndefined();
    expect(split(trip(undefined, rides))).toBeUndefined();
    expect(split(trip(true, undefined))).toBeUndefined();
    expect(split(trip(true, { cars: [], own: [] }))).toBeUndefined();
  });

  it('gives nothing when nobody brings anyone', () => {
    expect(people({})).toBeUndefined();
    // A number left behind by someone since removed.
    expect(people({ gone: 2 })).toBeUndefined();
  });

  it('tells the setting apart from an API without it', () => {
    expect(splitSetting(trip(true, undefined))).toBe(true);
    expect(splitSetting(trip(false, undefined))).toBe(false);
    expect(splitSetting(trip(undefined, undefined))).toBeUndefined();
  });
});

describe('splitNow', () => {
  const three = people({ dana: 3 });
  const two = people({ dana: 1 });

  it('follows the trip until something is chosen', () => {
    expect(splitNow({}, everyone, three)).toEqual({
      mode: 'weights',
      weights: { dana: 4 },
      used: { dana: 4 },
      byPeople: true,
      canReset: false,
    });
    expect(splitNow({}, everyone, two).used).toEqual({ dana: 2 });
    expect(splitNow({}, ['me', 'noa'], three).mode).toBe('equal');
    expect(splitNow({}, everyone, undefined)).toEqual({
      mode: 'equal',
      weights: {},
      used: {},
      byPeople: false,
      canReset: false,
    });
  });

  it('keeps someone unticked in the weights, but doesn’t use theirs', () => {
    const now = splitNow({ mode: 'weights' }, ['me', 'noa'], three);
    expect(now.weights).toEqual({ dana: 4 });
    expect(now.used).toEqual({});
  });

  it('keeps a picked mode, and lets the weights follow', () => {
    const equal: SplitChoice = { mode: 'equal' };
    expect(splitNow(equal, everyone, three)).toMatchObject({ mode: 'equal', used: {} });
    expect(splitNow(equal, everyone, two).weights).toEqual({ dana: 2 });
    expect(splitNow({ mode: 'weights' }, everyone, two).used).toEqual({ dana: 2 });
    expect(splitNow({ mode: 'weights' }, everyone, undefined)).toMatchObject({
      mode: 'weights',
      used: {},
    });
  });

  it('keeps stepped weights when a number changes or the setting goes off', () => {
    const stepped = stepWeights({ dana: 4, me: 2 }, three);
    expect(stepped).toEqual({ mode: 'weights', weights: { dana: 4, me: 2 } });
    for (const now of [three, two, undefined]) {
      expect(splitNow(stepped, everyone, now).used).toEqual({ dana: 4, me: 2 });
    }
    expect(splitNow(stepped, everyone, two)).toMatchObject({ byPeople: false, canReset: true });
    expect(splitNow(stepped, everyone, undefined).canReset).toBe(false);
  });

  it('lets weights stepped without a picked mode pick it', () => {
    // Stepped back to everyone at 1 on a trip that gives more: still a choice.
    expect(splitNow(stepWeights({}, three), everyone, three)).toMatchObject({
      mode: 'weights',
      used: {},
      canReset: true,
    });
  });

  it('follows the trip again once stepped back to it, or reset', () => {
    expect(stepWeights({ dana: 4 }, three)).toEqual({ mode: 'weights' });
    expect(splitNow({ mode: 'weights' }, everyone, two)).toMatchObject({
      weights: { dana: 2 },
      byPeople: true,
      canReset: false,
    });
  });

  it('sends no weights on a picked equal split', () => {
    expect(splitNow({ mode: 'equal' }, everyone, three).used).toEqual({});
  });

  it('gives a saved expense’s choice the same split whatever the trip says', () => {
    const saved: SplitChoice = { mode: 'weights', weights: { me: 3 } };
    for (const now of [three, two, undefined]) {
      expect(splitNow(saved, everyone, now)).toMatchObject({ mode: 'weights', used: { me: 3 } });
    }
  });
});

describe('keepMode', () => {
  const three = people({ dana: 3 });

  it('stays on weights when the last one who brings someone is unticked', () => {
    const choice = keepMode({}, everyone, ['me', 'noa'], three);
    expect(choice).toEqual({ mode: 'weights' });
    expect(splitNow(choice, everyone, three).used).toEqual({ dana: 4 });
  });

  it('leaves the choice alone otherwise', () => {
    expect(keepMode({}, everyone, ['dana'], three)).toEqual({});
    expect(keepMode({}, ['me'], everyone, three)).toEqual({});
    expect(keepMode({ mode: 'equal' }, everyone, ['me'], three)).toEqual({ mode: 'equal' });
    expect(keepMode({}, everyone, ['me'], undefined)).toEqual({});
  });
});

describe('shareLine', () => {
  // ₪100 doesn't divide by 3 or by 6.
  it('says what each one pays while everyone weighs 1', () => {
    expect(shareLine(10000, everyone, {}, {})).toBe(he.item.perPerson('₪33.33 או ₪33.34'));
    expect(shareLine(10000, everyone)).toBe(he.item.perPerson('₪33.33 או ₪33.34'));
    // A weight of someone who doesn't share it doesn't count.
    expect(shareLine(10000, everyone, { gone: 3 })).toBe(he.item.perPerson('₪33.33 או ₪33.34'));
  });

  it('says what each person pays where some bring others', () => {
    expect(shareLine(10000, everyone, { dana: 4 }, { dana: 3 })).toBe(
      he.item.perHead('₪16.66 או ₪16.67'),
    );
  });

  it('says nothing for a saved expense with weights', () => {
    expect(shareLine(10000, everyone, { dana: 4 })).toBeUndefined();
  });

  it('says nothing without an amount or anyone to share it', () => {
    expect(shareLine(undefined, everyone)).toBeUndefined();
    expect(shareLine(10000, [])).toBeUndefined();
  });
});

describe('uncounted', () => {
  const left = (on: boolean | undefined, by: Record<string, number>, shares = everyone) => {
    const data = trip(on, companions(by));
    return uncounted(data, deriveTrip(data, 'me'), shares);
  };

  it('counts the people an equal split leaves out', () => {
    expect(left(false, { dana: 3, noa: 1 })).toEqual({ shares: 3, people: 7 });
  });

  it('counts only those who share it', () => {
    expect(left(false, { dana: 3, noa: 1 }, ['me', 'noa'])).toEqual({ shares: 2, people: 3 });
    expect(left(false, { dana: 3 }, ['me', 'noa'])).toBeUndefined();
  });

  it('is nothing for one person alone, who pays it all either way', () => {
    expect(left(false, { dana: 3 }, ['dana'])).toBeUndefined();
  });

  it('is nothing once the trip splits by people, or from an API that can’t', () => {
    expect(left(true, { dana: 3 })).toBeUndefined();
    expect(left(undefined, { dana: 3 })).toBeUndefined();
  });
});

describe('peopleSplit for one expense', () => {
  it('weighs it though the trip’s setting is off', () => {
    const data = trip(false, companions({ dana: 3 }));
    const here = peopleSplit(data, deriveTrip(data, 'me'), true);
    expect(here).toEqual({ extra: { dana: 3 }, weights: { dana: 4 } });
    expect(splitNow({}, everyone, here)).toMatchObject({ mode: 'weights', used: { dana: 4 } });
  });
});

describe('weightsDropped', () => {
  it('tells when weights went and none came back', () => {
    expect(weightsDropped({ dana: 4 }, {})).toBe(true);
    expect(weightsDropped({ dana: 4 }, { weights: { dana: 4 } })).toBe(false);
    expect(weightsDropped({}, {})).toBe(false);
    expect(weightsDropped(undefined, {})).toBe(false);
    // All 1 is an equal split, which the API saves without weights.
    expect(weightsDropped({ dana: 1 }, {})).toBe(false);
  });
});
