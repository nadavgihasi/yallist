import { describe, expect, it } from 'vitest';

import {
  balances,
  formatShekel,
  MAX_WEIGHT,
  owedShares,
  parseShekel,
  shekelInput,
  splitByWeight,
  splitEqually,
  suggestTransfers,
  weightsByPeople,
} from './money';
import type { Expense, ExpensePart, Payment } from './types';

const expense = (paidBy: string, amountAgorot: number, shares: string[]): Expense => ({
  id: `${paidBy}-${amountAgorot}`,
  description: '',
  paidBy,
  amountAgorot,
  shares,
});

describe('splitEqually', () => {
  it('splits evenly when divisible', () => {
    expect([...splitEqually(900, ['a', 'b', 'c'])]).toEqual([
      ['a', 300],
      ['b', 300],
      ['c', 300],
    ]);
  });

  it('gives the remainder one agora at a time in user-id order', () => {
    expect(Object.fromEntries(splitEqually(1000, ['c', 'a', 'b']))).toEqual({
      a: 334,
      b: 333,
      c: 333,
    });
    expect(Object.fromEntries(splitEqually(1001, ['c', 'a', 'b']))).toEqual({
      a: 334,
      b: 334,
      c: 333,
    });
  });

  it('always sums to the amount', () => {
    for (const amount of [1, 7, 99, 12345]) {
      const sum = [...splitEqually(amount, ['a', 'b', 'c', 'd', 'e', 'f', 'g']).values()].reduce(
        (s, v) => s + v,
        0,
      );
      expect(sum).toBe(amount);
    }
  });

  it('returns nothing for no participants', () => {
    expect(splitEqually(100, []).size).toBe(0);
  });
});

describe('balances', () => {
  it('credits the payer and debits participants, honoring exclusions', () => {
    const b = balances(
      ['a', 'b', 'c'],
      [expense('a', 900, ['a', 'b', 'c']), expense('b', 400, ['a', 'b'])],
      [],
    );
    expect(Object.fromEntries(b)).toEqual({ a: 900 - 300 - 200, b: 400 - 300 - 200, c: -300 });
  });

  it('includes recorded payments', () => {
    const payments: Payment[] = [
      {
        id: 'p',
        fromUser: 'c',
        toUser: 'a',
        amountAgorot: 300,
        createdBy: 'b',
        createdAt: '2026-11-18T10:00:00.000Z',
      },
    ];
    const b = balances(['a', 'b', 'c'], [expense('a', 900, ['a', 'b', 'c'])], payments);
    expect(Object.fromEntries(b)).toEqual({ a: 300, b: -300, c: 0 });
  });

  it('handles a payer who is not among the shares', () => {
    const b = balances(['a', 'b', 'c'], [expense('a', 600, ['b', 'c'])], []);
    expect(Object.fromEntries(b)).toEqual({ a: 600, b: -300, c: -300 });
  });

  it('ignores an expense with no shares', () => {
    const b = balances(['a', 'b'], [expense('a', 600, [])], []);
    expect(Object.fromEntries(b)).toEqual({ a: 0, b: 0 });
  });

  it('always sums to zero', () => {
    const b = balances(
      ['a', 'b', 'c'],
      [expense('a', 1000, ['a', 'b', 'c']), expense('c', 777, ['b', 'c'])],
      [],
    );
    expect([...b.values()].reduce((s, v) => s + v, 0)).toBe(0);
  });
});

describe('owedShares', () => {
  const part = (amountAgorot: number, shares: string[]): ExpensePart => ({
    label: 'אלכוהול',
    amountAgorot,
    shares,
  });
  const run = (amountAgorot: number, shares: string[], parts: ExpensePart[]): Expense => ({
    ...expense('a', amountAgorot, shares),
    parts,
  });
  const total = (owed: Map<string, number>) => [...owed.values()].reduce((s, v) => s + v, 0);

  it('splits equally between the shares without parts', () => {
    expect(owedShares(expense('a', 900, ['a', 'b', 'c']))).toEqual(
      splitEqually(900, ['a', 'b', 'c']),
    );
  });

  it('leaves out who is not part of it', () => {
    expect(Object.fromEntries(owedShares(expense('a', 900, ['a', 'c'])))).toEqual({
      a: 450,
      c: 450,
    });
  });

  it('splits a part between its own people and the rest between everyone', () => {
    // ₪300 run: ₪120 of alcohol for a, b, c, d; the other ₪180 for all five.
    const e = run(30000, ['a', 'b', 'c', 'd', 'e'], [part(12000, ['a', 'b', 'c', 'd'])]);
    expect(Object.fromEntries(owedShares(e))).toEqual({
      a: 3000 + 3600,
      b: 3000 + 3600,
      c: 3000 + 3600,
      d: 3000 + 3600,
      e: 3600,
    });
  });

  it('takes several parts, and people in some of them only', () => {
    const e = run(
      10000,
      ['a', 'b', 'c'],
      [part(3000, ['a', 'b']), { label: 'בשר', amountAgorot: 4000, shares: ['b', 'c', 'x'] }],
    );
    const owed = owedShares(e);
    expect(total(owed)).toBe(10000);
    expect(owed.get('x')).toBe(1333);
    expect(owed.get('b')).toBe(1500 + 1334 + 1000);
  });

  it('always adds up to the total, the remainders by user id', () => {
    for (const amount of [1001, 9999, 12345, 100]) {
      const e = run(amount + 77, ['c', 'a', 'b'], [part(amount, ['b', 'd', 'a'])]);
      expect(total(owedShares(e)), String(amount)).toBe(amount + 77);
    }
    // 100 between 3: the first id by sort order gets the extra agora, in each group alike.
    const e = run(200, ['c', 'b', 'a'], [part(100, ['c', 'b', 'a'])]);
    expect(Object.fromEntries(owedShares(e))).toEqual({ a: 68, b: 66, c: 66 });
  });

  it('can leave nothing for the rest', () => {
    const e = run(500, [], [part(500, ['a', 'b'])]);
    expect(Object.fromEntries(owedShares(e))).toEqual({ a: 250, b: 250 });
  });

  it('refuses parts over the total, or an amount nobody shares', () => {
    expect(owedShares(run(500, ['a'], [part(600, ['a'])])).size).toBe(0);
    expect(owedShares(run(500, ['a'], [part(100, [])])).size).toBe(0);
    expect(owedShares(run(500, [], [part(100, ['a'])])).size).toBe(0);
  });

  it('settles a run with a part, a former member among its people', () => {
    // a paid ₪300; ₪120 alcohol for a, b and x (removed since); the rest for a, b, c.
    const e = run(30000, ['a', 'b', 'c'], [part(12000, ['a', 'b', 'x'])]);
    const b = balances(['a', 'b', 'c'], [e], []);
    expect(Object.fromEntries(b)).toEqual({
      a: 30000 - 4000 - 6000,
      b: -4000 - 6000,
      c: -6000,
      x: -4000,
    });
    expect([...b.values()].reduce((s, v) => s + v, 0)).toBe(0);
    const transfers = suggestTransfers(b);
    expect(transfers.reduce((s, t) => s + t.amountAgorot, 0)).toBe(20000);
    expect(transfers.every((t) => t.to === 'a')).toBe(true);
  });

  it('holds for random totals, parts and people', () => {
    // A small seeded generator: the same cases every run.
    let seed = 173181;
    const rand = (n: number) => {
      seed = (seed * 1103515245 + 12345) % 2 ** 31;
      return seed % n;
    };
    const people = ['p0', 'p1', 'p2', 'p3', 'p4', 'p5', 'p6', 'p7'];
    const some = () => {
      const picked = people.filter(() => rand(2) === 0);
      return picked.length > 0 ? picked : [people[rand(people.length)]!];
    };
    const shuffled = (ids: string[]) => [...ids].sort(() => rand(3) - 1);
    for (let n = 0; n < 2000; n++) {
      const total = 1 + rand(10_000_000);
      const parts: ExpensePart[] = [];
      let left = total - 1;
      for (let i = rand(4); i > 0 && left > 0; i--) {
        // Now and then a part that leaves exactly one agora for the rest.
        const amount = rand(10) === 0 ? left : 1 + rand(left);
        parts.push(part(amount, some()));
        left -= amount;
      }
      const shares = some();
      const e = { ...run(total, shares, parts), paidBy: people[rand(people.length)]! };
      const owed = owedShares(e);

      // What each owes, worked out independently: per group, the floor, and one more agora for
      // the first (amount mod n) people in id order.
      const expected = new Map<string, number>();
      // `left` is what the parts left of total − 1: the rest is that and the one agora kept back.
      for (const g of [...parts, { amountAgorot: left + 1, shares }]) {
        const ids = [...new Set(g.shares)].sort();
        ids.forEach((id, i) => {
          const share =
            Math.floor(g.amountAgorot / ids.length) + (i < g.amountAgorot % ids.length ? 1 : 0);
          expected.set(id, (expected.get(id) ?? 0) + share);
        });
      }
      expect(owed).toEqual(expected);
      for (const v of owed.values()) {
        expect(Number.isInteger(v)).toBe(true);
        expect(v).toBeGreaterThanOrEqual(0);
      }
      expect([...owed.values()].reduce((s, v) => s + v, 0)).toBe(total);
      // The same however the people are ordered.
      const reordered = {
        ...e,
        shares: shuffled(shares),
        parts: parts.map((p) => ({ ...p, shares: shuffled(p.shares) })),
      };
      expect(owedShares(reordered)).toEqual(owed);
      // Balances sum to zero, and the transfers settle them to the agora.
      const b = balances(people, [e], []);
      expect([...b.values()].reduce((s, v) => s + v, 0)).toBe(0);
      const settled = new Map(b);
      for (const t of suggestTransfers(b)) {
        settled.set(t.from, settled.get(t.from)! + t.amountAgorot);
        settled.set(t.to, settled.get(t.to)! - t.amountAgorot);
      }
      expect([...settled.values()].every((v) => v === 0)).toBe(true);
    }
  });

  it('charges the payer nothing when they share none of it', () => {
    const e = { ...run(41290, ['b', 'c'], [part(12000, ['c', 'd'])]), paidBy: 'a' };
    const b = balances(['a', 'b', 'c', 'd'], [e], []);
    expect(owedShares(e).has('a')).toBe(false);
    expect(Object.fromEntries(b)).toEqual({ a: 41290, b: -14645, c: -20645, d: -6000 });
  });
});

describe('suggestTransfers', () => {
  it('matches largest debtor with largest creditor', () => {
    const t = suggestTransfers(
      new Map([
        ['a', 600],
        ['b', -400],
        ['c', -200],
      ]),
    );
    expect(t).toEqual([
      { from: 'b', to: 'a', amountAgorot: 400 },
      { from: 'c', to: 'a', amountAgorot: 200 },
    ]);
  });

  it('breaks ties by user id', () => {
    const t = suggestTransfers(
      new Map([
        ['b', 100],
        ['a', 100],
        ['d', -100],
        ['c', -100],
      ]),
    );
    expect(t).toEqual([
      { from: 'c', to: 'a', amountAgorot: 100 },
      { from: 'd', to: 'b', amountAgorot: 100 },
    ]);
  });

  it('settles every balance', () => {
    const b = balances(
      ['a', 'b', 'c', 'd'],
      [
        expense('a', 12345, ['a', 'b', 'c', 'd']),
        expense('b', 5000, ['b', 'c']),
        expense('d', 999, ['a', 'd']),
      ],
      [],
    );
    const left = new Map(b);
    for (const t of suggestTransfers(b)) {
      left.set(t.from, left.get(t.from)! + t.amountAgorot);
      left.set(t.to, left.get(t.to)! - t.amountAgorot);
    }
    expect([...left.values()].every((v) => v === 0)).toBe(true);
  });

  it('returns nothing when settled', () => {
    expect(suggestTransfers(new Map([['a', 0]]))).toEqual([]);
  });
});

describe('formatShekel / parseShekel', () => {
  it('groups thousands, and shows agorot only when there are any', () => {
    expect(formatShekel(9000)).toBe('₪90');
    expect(formatShekel(1235)).toBe('₪12.35');
    expect(formatShekel(41290)).toBe('₪412.90');
    expect(formatShekel(7980)).toBe('₪79.80');
    expect(formatShekel(5)).toBe('₪0.05');
    expect(formatShekel(0)).toBe('₪0');
    expect(formatShekel(204000)).toBe('₪2,040');
    expect(formatShekel(4115226)).toBe('₪41,152.26');
    expect(formatShekel(123456789)).toBe('₪1,234,567.89');
    expect(formatShekel(-1050)).toBe('-₪10.50');
  });

  it('rounds a fraction of an agora to the nearest agora', () => {
    expect(formatShekel(13763.33)).toBe('₪137.63');
    expect(formatShekel(13763.5)).toBe('₪137.64');
    expect(formatShekel(9999.6)).toBe('₪100');
  });

  it('fills an amount input with two decimals, which parses back', () => {
    expect(shekelInput(41290)).toBe('412.90');
    expect(shekelInput(9000)).toBe('90.00');
    expect(parseShekel(shekelInput(41290))).toBe(41290);
  });

  it('parses', () => {
    expect(parseShekel('450')).toBe(45000);
    expect(parseShekel('₪12.5')).toBe(1250);
    expect(parseShekel('12,35')).toBe(1235);
    expect(parseShekel('0')).toBeUndefined();
    expect(parseShekel('abc')).toBeUndefined();
    // A sum, as typed at the till.
    expect(parseShekel('120+45')).toBe(16500);
    expect(parseShekel('12.5 + 7.25 + ₪3')).toBe(2275);
    expect(parseShekel('120+')).toBe(12000);
    expect(parseShekel('120++5')).toBeUndefined();
    expect(parseShekel('+')).toBeUndefined();
    expect(parseShekel('1.234')).toBeUndefined();
  });

  it('reads a comma between thousands', () => {
    expect(parseShekel('1,000')).toBe(100000);
    expect(parseShekel('₪2,040')).toBe(204000);
    expect(parseShekel('1,000.50')).toBe(100050);
    expect(parseShekel('1,234,567')).toBe(123456700);
    expect(parseShekel('1,000+45.5')).toBe(104550);
  });

  it('still reads a decimal comma', () => {
    expect(parseShekel('12,5')).toBe(1250);
    expect(parseShekel('12,35')).toBe(1235);
    expect(parseShekel('1000,50')).toBe(100050);
  });

  it('refuses a comma that is neither', () => {
    for (const input of ['1,00,0', '10,00.5', '1,0000', '0,500', '1,000,50', '1.000,50'])
      expect(parseShekel(input), input).toBeUndefined();
  });

  it('ignores the direction marks that come with a copied amount', () => {
    const marks = '\u200e\u200f\u061c\u202a\u202b\u202c\u202d\u202e\u2066\u2067\u2068\u2069';
    for (const mark of marks) {
      const input = `${mark}₪${mark}1,${mark}000${mark}`;
      expect(parseShekel(input), `U+${mark.charCodeAt(0).toString(16)}`).toBe(100000);
    }
  });

  it('takes the ₪ before or after a number, spaced or not', () => {
    for (const input of ['₪ 1,000', '1,000 ₪', '1,000₪', '₪\u00a01,000', '1,000\u00a0₪'])
      expect(parseShekel(input), input).toBe(100000);
    expect(parseShekel('1,000 ₪ + 45.5 ₪')).toBe(104550);
    expect(parseShekel('₪5₪')).toBe(500);
  });

  it('still refuses what is not a positive amount', () => {
    for (const input of ['1 000', '₪', '-5', '₪-5', '-₪5', '5-', '₪₪5'])
      expect(parseShekel(input), input).toBeUndefined();
  });

  it('parses back what it formats', () => {
    for (const n of [1, 5, 99, 100, 1050, 99999, 100000, 204000, 4115226, 100000000, 123456789])
      expect(parseShekel(formatShekel(n)), formatShekel(n)).toBe(n);
  });
});

describe('splitByWeight', () => {
  it('splits ₪300 by 2, 2, 1 as ₪120, ₪120, ₪60', () => {
    expect(splitByWeight(30000, ['a', 'b', 'c'], { a: 2, b: 2 })).toEqual(
      new Map([
        ['a', 12000],
        ['b', 12000],
        ['c', 6000],
      ]),
    );
  });

  it('is splitEqually when everyone weighs 1', () => {
    for (const amount of [1, 100, 1001, 99999]) {
      expect(splitByWeight(amount, ['c', 'a', 'b'])).toEqual(splitEqually(amount, ['c', 'a', 'b']));
    }
  });

  it('adds up exactly, the leftover agorot going by user id', () => {
    const split = splitByWeight(1000, ['b', 'a', 'c'], { a: 3, b: 2, c: 2 });
    // 1000 × 3/7 = 428.57, × 2/7 = 285.71: 428 + 285 + 285 = 998, two agorot to a and b.
    expect(split).toEqual(
      new Map([
        ['a', 429],
        ['b', 286],
        ['c', 285],
      ]),
    );
    expect([...split.values()].reduce((x, y) => x + y)).toBe(1000);
  });
});

describe('owedShares with weights', () => {
  it('weighs the rest, not the parts', () => {
    const owed = owedShares({
      amountAgorot: 30000,
      shares: ['a', 'b', 'c'],
      weights: { a: 2 },
      parts: [{ label: 'יין', amountAgorot: 8000, shares: ['a', 'b'] }],
    });
    // Wine ₪80 between a and b; the ₪220 left by 2, 1, 1.
    expect(owed).toEqual(
      new Map([
        ['a', 4000 + 11000],
        ['b', 4000 + 5500],
        ['c', 5500],
      ]),
    );
  });
});

describe('weightsByPeople', () => {
  const owedBy = (amountAgorot: number, ids: string[], companions: Record<string, number>) =>
    Object.fromEntries(
      owedShares({ amountAgorot, shares: ids, weights: weightsByPeople(ids, companions) }),
    );

  it('splits ₪100 by how many people each one brings, to the agora', () => {
    expect(owedBy(10000, ['a', 'b'], { a: 3 })).toEqual({ a: 8000, b: 2000 });
    expect(owedBy(10000, ['a', 'b', 'c'], { a: 3 })).toEqual({ a: 6667, b: 1667, c: 1666 });
  });

  it('gives the spare agorot by user id, not to the heaviest', () => {
    expect(owedBy(10000, ['a', 'b', 'c'], { c: 3 })).toEqual({ a: 1667, b: 1667, c: 6666 });
  });

  it('leaves out anyone who brings nobody, or is not asked about', () => {
    expect(weightsByPeople(['a', 'b'], {})).toEqual({});
    expect(weightsByPeople(['a'], { b: 2 })).toEqual({});
  });

  it('is 1 plus who comes along, never over MAX_WEIGHT', () => {
    expect(weightsByPeople(['a'], { a: 7 })).toEqual({ a: 8 });
    expect(weightsByPeople(['a'], { a: 50 })).toEqual({ a: MAX_WEIGHT });
  });

  it('weighs what the parts leave', () => {
    const owed = owedShares({
      amountAgorot: 10000,
      shares: ['a', 'b'],
      weights: weightsByPeople(['a', 'b'], { a: 3 }),
      parts: [{ label: 'יין', amountAgorot: 4000, shares: ['a', 'b'] }],
    });
    expect(Object.fromEntries(owed)).toEqual({ a: 6800, b: 3200 });
  });
});
