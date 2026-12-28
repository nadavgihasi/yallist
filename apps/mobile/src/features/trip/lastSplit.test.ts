import { describe, expect, it } from 'vitest';

import { lastSplit } from './lastSplit';

const expense = (createdBy: string, createdAt: string, shares: string[], description = 'קפה') => ({
  description,
  createdBy,
  createdAt,
  amountAgorot: 1000,
  shares,
});

describe('lastSplit', () => {
  const member = (userId: string, joinedAt = '2026-11-01T10:00:00Z', status = 'active') => ({
    userId,
    joinedAt,
    status,
  });
  const active = ['me', 'dana', 'ron', 'noa'].map((id) => member(id));

  it('is who shared the last expense I added', () => {
    const expenses = [
      expense('me', '2026-11-17T10:00:00Z', ['me', 'dana', 'ron', 'noa']),
      expense('me', '2026-11-18T10:00:00Z', ['me', 'noa']),
      expense('dana', '2026-11-18T12:00:00Z', ['dana', 'ron']),
    ];
    expect(lastSplit(expenses, 'me', active)).toEqual(['me', 'noa']);
  });

  it('is everyone who paid some of it when it was split by amounts', () => {
    const byAmounts = {
      ...expense('me', '2026-11-18T10:00:00Z', ['ron']),
      parts: [
        { label: 'אני', amountAgorot: 200, shares: ['me'] },
        { label: 'דנה', amountAgorot: 300, shares: ['dana'] },
      ],
    };
    expect(lastSplit([byAmounts], 'me', active)?.sort()).toEqual(['dana', 'me', 'ron']);
  });

  it('is everyone, also who joined since, after a split between everyone there at the time', () => {
    const expenses = [expense('me', '2026-11-18T10:00:00Z', ['me', 'dana'])];
    const later = ['ron', 'noa', 'yael', 'omer'].map((id) => member(id, '2026-11-19T10:00:00Z'));
    expect(lastSplit(expenses, 'me', [member('me'), member('dana'), ...later])).toBeUndefined();
    // Someone who has left, or still waits to be let in, wasn't left out.
    const others = [member('gone', undefined, 'removed'), member('waits', undefined, 'pending')];
    expect(
      lastSplit(expenses, 'me', [member('me'), member('dana'), ...others, ...later]),
    ).toBeUndefined();
  });

  it('stays without who I left out on purpose, and without who joined since', () => {
    const expenses = [expense('me', '2026-11-18T10:00:00Z', ['me', 'dana'])];
    const members = [
      member('me'),
      member('dana'),
      member('ron'),
      member('noa', '2026-11-19T10:00:00Z'),
    ];
    expect(lastSplit(expenses, 'me', members)).toEqual(['me', 'dana']);
  });

  const carOf = (driverId: string, ...riders: string[]) => ({
    cars: [{ driverId, seats: 4, riders }],
    own: [],
    companions: {},
  });

  it("passes over fuel shared by exactly a car's people", () => {
    const expenses = [
      expense('me', '2026-11-17T10:00:00Z', ['me', 'noa']),
      expense('me', '2026-11-18T10:00:00Z', ['me', 'dana', 'ron'], 'דלק'),
    ];
    const rides = carOf('dana', 'me', 'ron');
    expect(lastSplit(expenses, 'me', active, rides)).toEqual(['me', 'noa']);
    // With no other to go by, a new expense is between everyone.
    expect(lastSplit(expenses.slice(1), 'me', active, rides)).toBeUndefined();
    // Once the car changes, it can't be told apart any more.
    expect(lastSplit(expenses, 'me', active, carOf('dana', 'me'))).toEqual(['me', 'dana', 'ron']);
  });

  it("keeps another expense between a car's people, like a couple's", () => {
    const expenses = [expense('me', '2026-11-18T10:00:00Z', ['me', 'dana'])];
    expect(lastSplit(expenses, 'me', active, carOf('dana', 'me'))).toEqual(['me', 'dana']);
  });

  it('keeps a split between the whole trip, though one car holds it', () => {
    const expenses = [
      expense('me', '2026-11-17T10:00:00Z', ['me', 'noa']),
      expense('me', '2026-11-18T10:00:00Z', ['me', 'dana', 'ron', 'noa'], 'דלק'),
    ];
    const rides = carOf('dana', 'me', 'ron', 'noa');
    expect(lastSplit(expenses, 'me', active, rides)).toBeUndefined();
  });

  it('leaves out who has left, and is nothing without an expense of mine', () => {
    const expenses = [expense('me', '2026-11-18T10:00:00Z', ['me', 'gone'])];
    expect(lastSplit(expenses, 'me', active)).toEqual(['me']);
    expect(lastSplit(expenses, 'dana', active)).toBeUndefined();
    expect(
      lastSplit([expense('me', '2026-11-18T10:00:00Z', ['gone'])], 'me', active),
    ).toBeUndefined();
  });
});
