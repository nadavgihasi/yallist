import type { Meal } from '@yallist/domain';
import { describe, expect, it } from 'vitest';

import { he } from '@/i18n/he';

import {
  emptySlots,
  mealEdit,
  mealsStatus,
  menuShareText,
  nextSpot,
  spotFrom,
  tripDays,
} from './meals';

const dates = { startsOn: '2026-12-30', endsOn: '2027-01-01' };
const BEFORE = '2026-12-20';
const meal = (day: string, slot: Meal['slot'], cooks: string[] = [], name = 'פויקה'): Meal => ({
  id: `${day}-${slot}-${name}`,
  day,
  slot,
  name,
  cooks,
});
const full = (day: string) =>
  (['breakfast', 'lunch', 'dinner'] as const).map((s) => meal(day, s, ['me']));

describe('days and slots', () => {
  it('lists the days of the trip over a new year', () => {
    expect(tripDays(dates)).toEqual(['2026-12-30', '2026-12-31', '2027-01-01']);
    expect(tripDays({ startsOn: '2026-12-30', endsOn: '2026-12-30' })).toEqual(['2026-12-30']);
  });

  it('asks for the main meals only', () => {
    expect(emptySlots([meal('2026-12-30', 'lunch')], '2026-12-30')).toEqual([
      'breakfast',
      'dinner',
    ]);
    expect(emptySlots(full('2026-12-30'), '2026-12-30')).toEqual([]);
  });
});

describe('where a new meal goes', () => {
  it('is the first main meal missing, from day 1 before the trip and from today during it', () => {
    expect(nextSpot([], dates, BEFORE)).toEqual({ day: '2026-12-30', slot: 'breakfast' });
    expect(nextSpot([], dates, '2026-12-31')).toEqual({ day: '2026-12-31', slot: 'breakfast' });
    expect(nextSpot(full('2026-12-31'), dates, '2026-12-31')).toEqual({
      day: '2027-01-01',
      slot: 'breakfast',
    });
  });

  it('is a snack once every main meal is planned', () => {
    const all = tripDays(dates).flatMap(full);
    expect(nextSpot(all, dates, BEFORE)).toEqual({ day: '2026-12-30', slot: 'snack' });
    expect(nextSpot(all, dates, '2026-12-31')).toEqual({ day: '2026-12-31', slot: 'snack' });
  });

  it('is the one in the URL only when it is real', () => {
    const at = (day?: string, slot?: string) => spotFrom({ day, slot }, [], dates, BEFORE);
    expect(at('2026-12-31', 'dinner')).toEqual({ day: '2026-12-31', slot: 'dinner' });
    const next = { day: '2026-12-30', slot: 'breakfast' };
    expect(at('2027-06-01', 'dinner')).toEqual(next);
    expect(at('2026-12-31', 'brunch')).toEqual(next);
    expect(at()).toEqual(next);
  });
});

describe('the card', () => {
  const status = (meals: Meal[] | undefined, now = BEFORE, alone = false) =>
    mealsStatus(meals, dates, now, alone);

  it('is not there without meals in the API, or with none planned once the trip is over', () => {
    expect(status(undefined)).toBeUndefined();
    expect(status([], '2027-01-02')).toBeUndefined();
  });

  it('invites to plan', () => {
    expect(status([])).toBe(he.meals.start);
    expect(status([], BEFORE, true)).toBe(he.meals.startAlone);
  });

  it('counts the meals and those without a cook', () => {
    const [a, b, c] = [
      meal('2026-12-30', 'dinner'),
      meal('2026-12-31', 'lunch'),
      meal('2026-12-31', 'dinner', ['me']),
    ];
    expect(status([a, b, c])).toBe('3 ארוחות · 2 מחכות למבשלים');
    expect(status([a, c])).toBe('2 ארוחות · אחת מחכה למבשלים');
    expect(status([a])).toBe('ארוחה אחת · מחכה למבשלים');
    expect(status([c])).toBe('ארוחה אחת · יש מי שמבשל');
    expect(status([c, meal('2027-01-01', 'lunch', ['me'])])).toBe('2 ארוחות · לכולן יש מבשלים');
    expect(status([a, b], BEFORE, true)).toBe('2 ארוחות');
    expect(status([a, b], '2027-01-05')).toBe('2 ארוחות');
  });

  it("says today's meals on a day of the trip, and doesn't ask for cooks of eaten ones", () => {
    const eaten = meal('2026-12-30', 'dinner');
    const today = [meal('2026-12-31', 'breakfast', [], 'שקשוקה'), meal('2026-12-31', 'dinner')];
    expect(status([eaten, ...today], '2026-12-31')).toBe(
      'היום: \u2067שקשוקה\u2069, \u2067פויקה\u2069',
    );
    expect(status([eaten], '2026-12-31')).toBe('ארוחה אחת');
  });
});

describe('what an edit sends', () => {
  const opened = meal('2026-12-30', 'dinner', ['dana', 'ron']);
  const { id: _, ...same } = opened;

  it('is only what changed, with cooks as who joins and who leaves', () => {
    expect(mealEdit(opened, { ...same, name: 'על האש', cooks: ['ron', 'me'] })).toEqual({
      changes: { name: 'על האש' },
      cooks: { add: ['me'], remove: ['dana'] },
    });
  });

  it('is nothing when nothing changed', () => {
    expect(mealEdit(opened, same)).toBeUndefined();
  });
});

describe('menuShareText', () => {
  const trip = { ...dates, name: 'קמפינג' };
  const names: Record<string, string> = { me: 'נועה', dana: 'דנה' };
  const share = (meals: Meal[], now = BEFORE) =>
    menuShareText(trip, meals, now, (id) => names[id]!, 'https://yallist.app/j/abc');

  it('leaves out days without meals, days gone by and meals outside the dates', () => {
    const text = share(
      [
        meal('2026-12-29', 'dinner', [], 'לפני'),
        meal('2026-12-30', 'dinner', [], 'אתמול'),
        meal('2026-12-31', 'lunch', ['me', 'dana'], 'פסטה'),
      ],
      '2026-12-31',
    );
    expect(text).toContain('פסטה');
    expect(text).toContain('מבשלים: נועה ודנה');
    expect(text).not.toContain('לפני');
    expect(text).not.toContain('אתמול');
    expect(text?.match(/יום /g)).toHaveLength(1);
  });

  it('has nothing to send without a meal ahead', () => {
    expect(share([])).toBeUndefined();
    expect(share([meal('2026-12-29', 'dinner')])).toBeUndefined();
    expect(share([meal('2026-12-30', 'dinner')], '2027-01-05')).toBeUndefined();
  });
});
