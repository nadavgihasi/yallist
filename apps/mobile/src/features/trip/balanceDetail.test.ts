import { balances, type Expense, type Payment } from '@yallist/domain';
import { describe, expect, it } from 'vitest';

import { he } from '@/i18n/he';

import { balanceBreakdown, summaryShareText, tripTotals } from './balanceDetail';

const expense = (id: string, paidBy: string, amountAgorot: number, shares: string[]): Expense => ({
  id,
  description: id,
  amountAgorot,
  paidBy,
  shares,
});
const payment = (fromUser: string, toUser: string, amountAgorot: number): Payment => ({
  id: `${fromUser}-${toUser}`,
  fromUser,
  toUser,
  amountAgorot,
  createdBy: fromUser,
  createdAt: '2026-11-18T10:00:00.000Z',
});

describe('balanceBreakdown', () => {
  const expenses = [
    expense('zimmer', 'dana', 120000, ['me', 'dana', 'ron', 'noa']),
    expense('super', 'me', 64000, ['me', 'dana', 'ron', 'noa']),
    expense('fuel', 'noa', 28000, ['me', 'noa']),
    // Shared by nobody: counts for no one.
    expense('broken', 'ron', 5000, []),
  ];
  const payments = [payment('noa', 'me', 8000), payment('ron', 'dana', 10000)];

  it('adds up to the balance the money tab shows, for everyone', () => {
    const all = balances(['me', 'dana', 'ron', 'noa'], expenses, payments);
    for (const id of ['me', 'dana', 'ron', 'noa']) {
      expect(balanceBreakdown(id, expenses, payments).balance).toBe(all.get(id));
    }
  });

  it('lists what I paid, my share of each expense, and the payments', () => {
    const mine = balanceBreakdown('me', expenses, payments);
    expect(mine.paid.map((l) => [l.expense.id, l.amountAgorot])).toEqual([['super', 64000]]);
    expect(mine.owed.map((l) => [l.expense.id, l.amountAgorot])).toEqual([
      ['zimmer', 30000],
      ['super', 16000],
      ['fuel', 14000],
    ]);
    expect(mine.received).toEqual([payments[0]]);
    expect(mine).toMatchObject({ paidTotal: 64000, owedTotal: 60000, receivedTotal: 8000 });
    expect(mine.balance).toBe(64000 - 60000 - 8000);
  });

  it('skips an expense nobody can be charged for', () => {
    expect(balanceBreakdown('ron', expenses, payments).paid).toEqual([]);
  });
});

describe('tripTotals', () => {
  // Parts, weights and agorot left over; `gone` left and is square, so the balances hide them.
  const expenses: Expense[] = [
    {
      ...expense('super', 'me', 10000, ['me', 'dana', 'ron']),
      parts: [{ label: 'wine', amountAgorot: 1001, shares: ['dana', 'ron'] }],
      weights: { ron: 2 },
    },
    expense('ice', 'gone', 1000, ['gone']),
    expense('fuel', 'dana', 100, ['me', 'dana', 'ron']),
    // Can't be split: neither paid nor shared.
    expense('broken', 'ron', 5000, []),
    {
      ...expense('over', 'stranger', 100, ['me']),
      parts: [{ label: 'beer', amountAgorot: 200, shares: ['me'] }],
    },
  ];
  const active = ['me', 'dana', 'ron', 'idle'];
  const sum = (xs: number[]) => xs.reduce((n, x) => n + x, 0);

  it('adds up, paid and shares alike, to the total', () => {
    const { totalAgorot, people } = tripTotals(active, expenses);
    expect(totalAgorot).toBe(11100);
    expect(sum(people.map((p) => p.paidAgorot))).toBe(totalAgorot);
    expect(sum(people.map((p) => p.shareAgorot))).toBe(totalAgorot);
  });

  it('agrees with what each balance is made of', () => {
    for (const p of tripTotals(active, expenses).people) {
      const parts = balanceBreakdown(p.id, expenses, []);
      expect([p.paidAgorot, p.shareAgorot]).toEqual([parts.paidTotal, parts.owedTotal]);
    }
  });

  it('keeps a former member who is square, and leaves out whoever is in nothing', () => {
    expect(balances(active, expenses, []).get('gone') ?? 0).toBe(0);
    const { people } = tripTotals(active, expenses);
    expect(people.map((p) => p.id)).toEqual(['me', 'dana', 'ron', 'gone']);
    expect(people.at(-1)).toEqual({ id: 'gone', paidAgorot: 1000, shareAgorot: 1000 });
  });

  it('keeps someone who paid but shares nothing', () => {
    expect(tripTotals(['me', 'dana'], [expense('gift', 'dana', 500, ['me'])]).people).toEqual([
      { id: 'me', paidAgorot: 0, shareAgorot: 500 },
      { id: 'dana', paidAgorot: 500, shareAgorot: 0 },
    ]);
  });

  it('puts active members first, in their order', () => {
    const early = [expense('ice', 'gone', 1000, ['gone', 'me']), ...expenses];
    expect(tripTotals(['ron', 'me'], early).people.map((p) => p.id)).toEqual([
      'ron',
      'me',
      'gone',
      'dana',
    ]);
  });
});

describe('summaryShareText', () => {
  const names: Record<string, string> = { me: 'נועה', ron: 'רון' };
  const view = {
    activeIds: ['me', 'ron'],
    displayNameOf: (id: string) => names[id] ?? he.unknownPerson,
  };

  it('names everyone as the group knows them, me too', () => {
    const lines = summaryShareText(
      'כנרת',
      [expense('super', 'me', 3000, ['me', 'ron', 'gone'])],
      view,
    ).split('\n');
    expect(lines).toEqual([
      'סיכום ההוצאות של כנרת:',
      'סה״כ ₪30',
      '',
      '\u200fנועה: הוצאות ₪30, חלק ₪10',
      '\u200fרון: הוצאות ₪0, חלק ₪10',
      `\u200f${he.unknownPerson}: הוצאות ₪0, חלק ₪10`,
    ]);
  });
});
