import { describe, expect, it } from 'vitest';

import type { Action } from './reducer';
import { refusalText } from './refusal';

import { he } from '@/i18n/he';

const claim: Action = { type: 'setClaim', itemId: 'i', quantity: 1 };
const seat: Action = { type: 'setRide', ride: { kind: 'seat', driverId: 'ron' } };
const car: Action = {
  type: 'setRide',
  ride: { kind: 'car', seats: 2, place: null, leavesAt: null },
};
const item = { list: 'buy' as const, name: 'קרח', kind: 'single' as const, quantityNeeded: 1 };

describe('refusalText', () => {
  it.each<[Action, string]>([
    [claim, he.errors.claimTaken],
    [{ type: 'addToRun', runId: 'r', itemId: 'i' }, he.errors.claimTaken],
    [{ type: 'addCategory', id: 'c', list: 'buy', name: 'קירור' }, he.errors.categoryExists],
    [{ type: 'editCategory', categoryId: 'c' }, he.errors.categoryExists],
    [
      { type: 'editItem', itemId: 'i', changes: { ...item, categoryId: null } },
      he.errors.itemEditRefused,
    ],
    [{ type: 'setInCart', itemId: 'i', inCart: true }, he.errors.runOver],
    [{ type: 'cancelRun', runId: 'r' }, he.errors.runOver],
    [
      {
        type: 'addItem',
        id: 'i',
        item: { ...item, categoryId: null },
        claim: 0,
        runId: 'r',
        at: 'now',
      },
      he.errors.runOver,
    ],
    [
      { type: 'addItem', id: 'i', item: { ...item, categoryId: null }, claim: 0, at: 'now' },
      he.errors.failed,
    ],
    [{ type: 'deleteItem', itemId: 'i' }, he.errors.failed],
  ])('says why %o was refused as a conflict', (action, text) => {
    expect(refusalText(action, 409)).toBe(text);
  });

  it.each([undefined, 400, 404, 500])('says only that it failed on %s', (status) => {
    expect(refusalText(claim, status)).toBe(he.errors.failed);
  });

  it('speaks of room, not a full car, when others come with me', () => {
    const add: Action = { type: 'setCompanions', count: 2 };
    expect(refusalText(add, 409)).toBe(he.rides.errors.noRoom);
    expect(refusalText(add, 404)).toBe(he.errors.failed);
    expect(refusalText(seat, 409, 2)).toBe(he.rides.errors.noRoom);
    expect(refusalText(seat, 409, 0)).toBe(he.rides.errors.full);
    expect(refusalText(seat, 404, 2)).toBe(he.rides.errors.gone);
  });

  it('says who may change how the trip splits', () => {
    const on: Action = { type: 'setSplitByPeople', on: true };
    expect(refusalText(on, 403)).toBe(he.people.organizersOnly);
    for (const status of [undefined, 404, 409, 500]) {
      expect(refusalText(on, status)).toBe(he.errors.failed);
    }
  });

  it('says what happened to a car', () => {
    expect(refusalText(seat, 409)).toBe(he.rides.errors.full);
    expect(refusalText(seat, 404)).toBe(he.rides.errors.gone);
    expect(refusalText(car, 409)).toBe(he.rides.errors.seatsTaken);
    expect(refusalText(car, 404)).toBe(he.errors.failed);
    expect(refusalText(seat, undefined)).toBe(he.errors.failed);
    expect(refusalText({ type: 'dropRide', kind: 'seat' }, 409)).toBe(he.errors.failed);
    expect(refusalText({ type: 'setRide', ride: { kind: 'own' } }, 409)).toBe(he.errors.failed);
  });

  it('says that a meal is gone, or that the trip changed around it', () => {
    const meal = {
      id: 'm1',
      day: '2026-11-13',
      slot: 'dinner' as const,
      name: 'פויקה',
      cooks: [],
    };
    const add: Action = { type: 'addMeal', meal };
    const edit: Action = {
      type: 'editMeal',
      mealId: 'm1',
      changes: {},
      cooks: { add: ['me'], remove: [] },
    };
    expect(refusalText(edit, 404)).toBe(he.meals.errors.gone);
    expect(refusalText(add, 410)).toBe(he.meals.errors.gone);
    expect(refusalText(add, 400)).toBe(he.meals.errors.changed);
    // 404: no such trip for me, or an API from before meals.
    for (const status of [undefined, 404, 409, 500]) {
      expect(refusalText(add, status)).toBe(he.errors.failed);
    }
  });

  it('says only that typed ingredients failed: a deleted meal refuses nothing', () => {
    const action: Action = {
      type: 'addIngredients',
      mealId: 'm1',
      items: [],
      id: 'a1',
      at: '2026-11-01T10:00:00Z',
    };
    for (const status of [undefined, 400, 404, 409]) {
      expect(refusalText(action, status)).toBe(he.errors.failed);
    }
  });
});
