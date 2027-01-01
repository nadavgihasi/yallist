import type { Expense } from '@yallist/domain';
import { beforeEach, describe, expect, it } from 'vitest';

import {
  allDrafts,
  clearDrafts,
  dropDraft,
  findDraft,
  isOnItsWay,
  keepDraft,
  refuseDraft,
  type ExpenseDraft,
  type PaymentDraft,
  type RunDraft,
} from '@/state/moneyDrafts';
import type { TripData } from '@/state/types';

import { arrived, draftForm, runAsExpense } from './draftState';
import { sameExpense, type ExpenseValues } from './expenseChanges';

const sent: ExpenseValues = {
  description: 'Ice',
  paidBy: 'dana',
  spentOn: '2027-01-08',
  amountAgorot: 12000,
  shares: ['dana', 'ron'],
  parts: [],
  weights: {},
};
const expenseDraft: ExpenseDraft = {
  kind: 'expense',
  id: 'e1',
  tripId: 't',
  refused: false,
  amount: '100+20',
  what: 'Ice',
  payer: 'dana',
  day: '2027-01-08',
  shares: ['dana', 'ron'],
  amounts: {},
  values: sent,
  choice: { mode: 'equal' },
  receipt: 'file://receipt.jpg',
};
const paymentDraft: PaymentDraft = {
  kind: 'payment',
  id: 'p1',
  tripId: 't',
  refused: false,
  from: 'ron',
  to: 'dana',
  amount: '80',
};
const runDraft: RunDraft = {
  kind: 'run',
  id: 'd1',
  tripId: 't',
  refused: false,
  runId: 'r1',
  shopper: 'dana',
  itemIds: ['pita', 'ice'],
  amount: '230',
  shares: ['dana', 'ron'],
  values: { ...sent, amountAgorot: 23000 },
  parts: [],
  choice: {},
};
const expense = (over: Partial<Expense>): Expense => ({
  id: 'x',
  description: 'Ice',
  amountAgorot: 12000,
  paidBy: 'dana',
  shares: ['dana', 'ron'],
  spentOn: '2027-01-08',
  ...over,
});
const trip = (over: Partial<TripData> = {}) =>
  ({ expenses: [], payments: [], runs: [], ...over }) as Pick<
    TripData,
    'expenses' | 'payments' | 'runs'
  >;
const openRun = { id: 'r1', shopperId: 'dana' } as TripData['runs'][number];

describe('money drafts', () => {
  beforeEach(clearDrafts);

  it('keeps everything typed through a refusal, until it is dropped', () => {
    keepDraft(expenseDraft);
    refuseDraft('e1');
    expect(findDraft('e1')).toEqual({ ...expenseDraft, refused: true });
    dropDraft('e1');
    expect(allDrafts()).toEqual([]);
  });

  it('takes the place of the draft it was reopened from', () => {
    keepDraft({ ...expenseDraft, refused: true });
    keepDraft(paymentDraft);
    keepDraft({ ...expenseDraft, amount: '90' });
    expect(allDrafts().map((d) => [d.id, d.amount, d.refused])).toEqual([
      ['e1', '90', false],
      ['p1', '80', false],
    ]);
  });

  it('gets a new id where the old one is spent', () => {
    keepDraft(expenseDraft);
    refuseDraft('e1', 'e2');
    expect(findDraft('e1')).toBeUndefined();
    expect(findDraft('e2')).toMatchObject({ what: 'Ice', refused: true });
  });

  it('holds a row until the API answers about it, or about an edit of it', () => {
    keepDraft(expenseDraft);
    keepDraft(paymentDraft);
    keepDraft({ ...expenseDraft, id: 'edit', expenseId: 'e3' });
    expect(['e1', 'p1', 'e3', 'other'].map(isOnItsWay)).toEqual([true, true, true, false]);
    refuseDraft('e1');
    dropDraft('p1');
    refuseDraft('edit');
    expect(['e1', 'p1', 'e3'].map(isOnItsWay)).toEqual([false, false, false]);
  });
});

describe('arrived', () => {
  it('knows a new expense and a payment by their ids', () => {
    expect(arrived(expenseDraft, trip()).arrived).toBe(false);
    const saved = expense({ id: 'e1' });
    expect(arrived(expenseDraft, trip({ expenses: [saved] }))).toEqual({
      arrived: true,
      expense: saved,
    });
    const payments = [
      { id: 'p1', fromUser: 'ron', toUser: 'dana', amountAgorot: 8000 },
    ] as TripData['payments'];
    expect(arrived(paymentDraft, trip()).arrived).toBe(false);
    expect(arrived(paymentDraft, trip({ payments })).arrived).toBe(true);
  });

  it('keeps a correction whose first version is the one that arrived', () => {
    const first = expense({ id: 'e1', amountAgorot: 10000 });
    expect(arrived(expenseDraft, trip({ expenses: [first] })).arrived).toBe(false);
    const payments = [
      { id: 'p1', fromUser: 'ron', toUser: 'dana', amountAgorot: 1100 },
    ] as TripData['payments'];
    expect(arrived(paymentDraft, trip({ payments })).arrived).toBe(false);
  });

  it('never takes an edit for saved: a rollback can leave it showing in the trip', () => {
    const edit = { ...expenseDraft, expenseId: 'x' };
    const before = expense({ amountAgorot: 10000 });
    expect(arrived(edit, trip({ expenses: [before] })).arrived).toBe(false);
    expect(arrived(edit, trip({ expenses: [expense({})] })).arrived).toBe(false);
  });

  it('knows a run by the expense it made, for the same amount', () => {
    const made = expense({ itemIds: ['ice'], amountAgorot: 23000 });
    expect(arrived(runDraft, trip({ expenses: [made] })).arrived).toBe(true);
    // Still shopping: that item was bought some other way.
    expect(arrived(runDraft, trip({ expenses: [made], runs: [openRun] })).arrived).toBe(false);
    const other = { ...made, amountAgorot: 100 };
    expect(arrived(runDraft, trip({ expenses: [other] })).arrived).toBe(false);
    // The same total, split before it was corrected.
    const alone = { ...made, shares: ['dana'] };
    expect(arrived(runDraft, trip({ expenses: [alone] })).arrived).toBe(false);
    const byRon = { ...made, paidBy: 'ron' };
    expect(arrived(runDraft, trip({ expenses: [byRon] })).arrived).toBe(false);
  });
});

describe('draftForm', () => {
  it('goes back to the form it came from', () => {
    expect(draftForm(expenseDraft, trip())).toEqual({ form: 'new' });
    expect(draftForm(paymentDraft, trip())).toEqual({ form: 'payment' });
    expect(draftForm(runDraft, trip({ runs: [openRun] }))).toEqual({ form: 'run' });
    const edit = { ...expenseDraft, expenseId: 'x' };
    expect(draftForm(edit, trip({ expenses: [expense({})] }))).toEqual({
      form: 'edit',
      expenseId: 'x',
    });
  });

  it('saves an edit of a deleted expense as a new one', () => {
    expect(draftForm({ ...expenseDraft, expenseId: 'gone' }, trip())).toEqual({ form: 'new' });
  });

  it('after a run is over, fixes the expense it made rather than adding a second one', () => {
    const made = expense({ id: 'made', itemIds: ['pita'], amountAgorot: 100 });
    expect(draftForm(runDraft, trip({ expenses: [made] }))).toEqual({
      form: 'edit',
      expenseId: 'made',
    });
    expect(draftForm(runDraft, trip())).toEqual({ form: 'new' });
  });
});

describe('runAsExpense', () => {
  const made = expense({ description: 'Shop', amountAgorot: 23000, spentOn: '2027-01-07' });

  it('keeps who was corrected to share it, not who the expense was saved with', () => {
    const values = { ...sent, amountAgorot: 23000, shares: ['ron'] };
    expect(runAsExpense({ ...runDraft, values }, made)).toEqual({
      amount: '230',
      what: 'Shop',
      payer: 'dana',
      day: '2027-01-07',
      shares: ['ron'],
      amounts: {},
      choice: {},
    });
  });

  it('keeps corrected weights', () => {
    const choice = { mode: 'weights' as const, weights: { ron: 3 } };
    expect(runAsExpense({ ...runDraft, choice }, made).choice).toEqual(choice);
  });

  it('turns parts into what each person pays, with an expense or without', () => {
    const values = {
      ...sent,
      amountAgorot: 23000,
      parts: [{ label: 'Wine', amountAgorot: 3000, shares: ['ron'] }],
    };
    const byAmount = {
      shares: ['ron', 'dana'],
      amounts: { dana: '100', ron: '130' },
      choice: { mode: 'parts' },
    };
    expect(runAsExpense({ ...runDraft, values }, made)).toMatchObject(byAmount);
    expect(runAsExpense({ ...runDraft, values })).toMatchObject({
      ...byAmount,
      what: 'Ice',
      day: '2027-01-08',
    });
  });
});

describe('sameExpense', () => {
  it('ignores the order of the shares', () => {
    expect(sameExpense(expense({ shares: ['ron', 'dana'] }), sent)).toBe(true);
  });

  it('tells every correction apart, the day and the split included', () => {
    expect(sameExpense(expense({}), { ...sent, amountAgorot: 1 })).toBe(false);
    expect(sameExpense(expense({}), { ...sent, description: 'Coal' })).toBe(false);
    expect(sameExpense(expense({}), { ...sent, paidBy: 'ron' })).toBe(false);
    expect(sameExpense(expense({}), { ...sent, spentOn: '2027-01-07' })).toBe(false);
    expect(sameExpense(expense({}), { ...sent, shares: ['dana'] })).toBe(false);
    expect(sameExpense(expense({}), { ...sent, weights: { ron: 2 } })).toBe(false);
    const owed = new Map([
      ['dana', 4000],
      ['ron', 8000],
    ]);
    const parts = [{ label: 'dana', amountAgorot: 4000, shares: ['dana'] }];
    const byAmount = { ...sent, shares: ['ron'], parts, owed };
    expect(sameExpense(expense({}), byAmount)).toBe(false);
    expect(sameExpense(expense({ shares: ['ron'], parts }), byAmount)).toBe(true);
  });
});
