import { describe, expect, it } from 'vitest';

import { isolate, rtl } from '@/lib/bidi';
import type { MoneyEntry } from '@/state/moneyHistory';

import { historyDays, historyTarget, historyText } from './moneyHistoryText';

const names: Record<string, string> = { me: 'דנה', noa: 'נועה', ron: 'רון' };
const at = new Date(2026, 10, 5, 9, 7).toISOString();
const base = { id: '1', at, actorId: 'noa', amountAgorot: 12000, exists: true };
const expense = { ...base, expenseId: 'e', name: 'דלק' };
const added: MoneyEntry = { ...expense, kind: 'expense_added' };
const payment: MoneyEntry = {
  ...base,
  kind: 'payment_added',
  paymentId: 'p',
  fromUser: 'ron',
  toUser: 'noa',
};
const edited = (
  changed: Partial<Record<'payer' | 'split' | 'details', boolean>> | null,
  fromAgorot: number | null = 12000,
): MoneyEntry => ({
  ...expense,
  kind: 'expense_edited',
  fromAgorot,
  changed: changed && { payer: false, split: false, details: false, ...changed },
});
const text = (entry: MoneyEntry) => historyText(entry, 'me', (id) => names[id]!);

describe('historyText', () => {
  it('says who did what, in the first person for me', () => {
    const kinds: [MoneyEntry, string, string, string][] = [
      [added, 'plus', 'הוספתי', 'נוספה ע״י'],
      [edited(null), 'pencil', 'ערכתי', 'נערכה ע״י'],
      [{ ...expense, kind: 'expense_deleted' }, 'trash', 'מחקתי', 'נמחקה ע״י'],
      [payment, 'check', 'רשמתי', 'נרשם ע״י'],
      [{ ...payment, kind: 'payment_deleted' }, 'trash', 'מחקתי', 'נמחק ע״י'],
    ];
    for (const [entry, icon, mine, other] of kinds) {
      expect(text(entry)).toMatchObject({
        icon,
        byline: `${other} ${isolate('נועה')}\u00a0· 09:07`,
      });
      expect(text({ ...entry, actorId: 'me' }).byline).toBe(`${mine}\u00a0· 09:07`);
    }
    expect(text({ ...added, actorId: null }).byline).toBe(
      `נוספה ע״י ${isolate('לא ידוע')}\u00a0· 09:07`,
    );
  });

  it('titles an expense by its name, and says so when none was kept', () => {
    expect(text(added)).toMatchObject({
      title: rtl('דלק'),
      amount: '₪120',
      label: `דלק, ₪120, נוספה ע״י ${isolate('נועה')}\u00a0· 09:07`,
    });
    expect(text({ ...added, name: null }).title).toBe(rtl('הוצאה'));
    const noAmount = text({ ...added, amountAgorot: null });
    expect(noAmount.amount).toBeUndefined();
    expect(noAmount.label).toBe(`דלק, נוספה ע״י ${isolate('נועה')}\u00a0· 09:07`);
  });

  it('titles a payment by its sides, and reads it as a sentence', () => {
    expect(text(payment).title).toBe(`${isolate('רון')} ← ${isolate('נועה')}`);
    expect(text(payment).label).toContain('תשלום מרון לנועה, ₪120');
    const mine: MoneyEntry = { ...payment, fromUser: 'me', toUser: null };
    expect(text(mine).title).toBe(`${isolate('אני')} ← ${isolate('לא ידוע')}`);
    expect(text(mine).label).toContain('תשלום ממני ללא ידוע');
    expect(text({ ...mine, fromUser: null, toUser: 'me' }).label).toContain('תשלום מלא ידוע אליי');
  });

  it('shows the previous amount only when it changed', () => {
    expect(text(edited(null, 9000)).previous).toBe('קודם ₪90');
    expect(text(edited(null, 12000)).previous).toBeUndefined();
    expect(text(edited(null, null)).previous).toBeUndefined();
    expect(text({ ...edited(null, 9000), amountAgorot: null }).previous).toBeUndefined();
    expect(text(edited(null, 9000)).changes).toBeUndefined();
    expect(text(edited(null)).changes).toBeUndefined();
  });

  it('lists what an edit changed', () => {
    const changes = (...args: Parameters<typeof edited>) => text(edited(...args)).changes;
    expect(changes({ payer: true })).toBe('שינוי: מי ששילם');
    expect(changes({ split: true })).toBe('שינוי: החלוקה');
    expect(changes({ details: true })).toBe('שינוי: השם או התאריך · היתרות לא השתנו');
    expect(changes({ payer: true, split: true })).toBe('שינוי: מי ששילם, החלוקה');
    expect(changes({ payer: true, details: true })).toBe('שינוי: מי ששילם, השם או התאריך');
    expect(changes({ split: true, details: true })).toBe('שינוי: החלוקה, השם או התאריך');
    expect(changes({ payer: true, split: true, details: true })).toBe(
      'שינוי: מי ששילם, החלוקה, השם או התאריך',
    );
    // With a new amount, or one that isn't known, nothing says the balances stayed the same.
    expect(changes({}, 9000)).toBeUndefined();
    expect(changes({ details: true }, 9000)).toBe('שינוי: השם או התאריך');
    expect(changes({ details: true }, null)).toBe('שינוי: השם או התאריך');
    expect(changes({ split: true, details: true }, 9000)).toBe('שינוי: החלוקה, השם או התאריך');
  });

  it('quiets what is gone', () => {
    expect(text(added).gone).toBe(false);
    expect(text({ ...added, exists: false }).gone).toBe(true);
  });

  it('gives a kind it does not know a generic row', () => {
    const entry = { ...base, kind: 'refund' } as unknown as MoneyEntry;
    expect(text(entry)).toEqual({
      icon: 'info',
      title: 'שינוי בכסף',
      amount: undefined,
      previous: undefined,
      changes: undefined,
      byline: `ע״י ${isolate('נועה')}\u00a0· 09:07`,
      label: `שינוי בכסף, ע״י ${isolate('נועה')}\u00a0· 09:07`,
      gone: false,
    });
    expect(text({ ...entry, actorId: 'me' }).byline).toBe('שינוי שלי\u00a0· 09:07');
    expect(historyTarget(entry, 't')).toBeUndefined();
  });
});

describe('historyTarget', () => {
  it('opens only what still exists', () => {
    expect(historyTarget(added, 't')).toEqual({
      pathname: '/trips/[tripId]/expenses/[expenseId]',
      params: { tripId: 't', expenseId: 'e' },
    });
    expect(historyTarget(payment, 't')).toEqual({
      pathname: '/trips/[tripId]/payments/[paymentId]',
      params: { tripId: 't', paymentId: 'p' },
    });
    expect(historyTarget({ ...added, exists: false }, 't')).toBeUndefined();
    expect(historyTarget({ ...payment, exists: false }, 't')).toBeUndefined();
    expect(historyTarget({ ...added, expenseId: null }, 't')).toBeUndefined();
    expect(historyTarget({ ...payment, paymentId: null }, 't')).toBeUndefined();
  });
});

describe('historyDays', () => {
  it('groups by the local day, keeping the order', () => {
    const on = (day: number, hour: number) => ({
      at: new Date(2026, 10, day, hour, 30).toISOString(),
    });
    const entries = [on(6, 23), on(6, 0), on(5, 23)];
    expect(historyDays(entries)).toEqual([
      { day: '2026-11-06', entries: entries.slice(0, 2) },
      { day: '2026-11-05', entries: entries.slice(2) },
    ]);
  });
});
