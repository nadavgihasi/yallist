import { describe, expect, it } from 'vitest';

import { he } from '@/i18n/he';
import type { TripMember } from '@/state/types';

import type { TripView } from './derive';
import { localPhone, myBalance, partialAmount, settleShareText } from './settle';

describe('localPhone', () => {
  it('turns the stored number into the one Bit and PayBox take', () => {
    expect(localPhone('+972501234567')).toBe('0501234567');
  });
});

describe('partialAmount', () => {
  it('takes any amount up to what is owed', () => {
    expect(partialAmount('45', 10000)).toEqual({ agorot: 4500 });
    expect(partialAmount('100', 10000)).toEqual({ agorot: 10000 });
    expect(partialAmount('12.5', 10000)).toEqual({ agorot: 1250 });
  });

  it('says why it cannot be marked', () => {
    expect(partialAmount('', 10000)).toEqual({});
    expect(partialAmount('abc', 10000)).toEqual({ error: he.invalidAmount });
    expect(partialAmount('0', 10000)).toEqual({ error: he.invalidAmount });
    expect(partialAmount('100.01', 10000)).toEqual({ error: he.settle.overOwed });
  });
});

describe('settleShareText', () => {
  const member = (userId: string, displayName: string, paymentPhone: string | null) =>
    [userId, { userId, displayName, paymentPhone } as TripMember] as const;
  const viewOf = (minePhone: string | null, transfers: TripView['transfers']) => {
    const memberById = new Map([
      member('me', 'נועה', minePhone),
      member('ron', 'רון', '+972502222222'),
      member('dana', 'דנה', '+972503333333'),
    ]);
    const displayNameOf = (id: string) => memberById.get(id)?.displayName ?? he.unknownPerson;
    return { transfers, memberById, displayNameOf };
  };
  const toMe = { from: 'ron', to: 'me', amountAgorot: 9000 };
  const fromMe = { from: 'me', to: 'dana', amountAgorot: 1500 };

  it('gives my number, and nobody else’s, while someone owes me', () => {
    const text = settleShareText('כנרת', viewOf('+972501111111', [toMe, fromMe]), 'me');
    expect(text).toContain('העברה לנועה בביט או בפייבוקס: 0501111111');
    expect(text.match(/05\d{8}/g)).toEqual(['0501111111']);
  });

  it('gives no number when nobody owes me, or I have none', () => {
    expect(settleShareText('כנרת', viewOf('+972501111111', [fromMe]), 'me')).not.toMatch(/05\d/);
    expect(settleShareText('כנרת', viewOf(null, [toMe]), 'me')).not.toMatch(/05\d/);
  });

  it('names everyone as the group knows them, me too', () => {
    const gone = { from: 'gone', to: 'dana', amountAgorot: 500 };
    const text = settleShareText('כנרת', viewOf(null, [toMe, fromMe, gone]), 'me');
    expect(text).toContain('₪90 מרון לנועה');
    expect(text).toContain('₪15 מנועה לדנה');
    expect(text).toContain(`₪5 מ${he.unknownPerson} לדנה`);
    expect(text).not.toContain(he.me);
  });
});

describe('myBalance', () => {
  const t = (from: string, to: string, amountAgorot: number) => ({ from, to, amountAgorot });

  it('is what I am owed less what I owe, leaving others out', () => {
    expect(myBalance([t('ron', 'me', 8000), t('dana', 'noa', 100)], 'me')).toBe(8000);
    expect(myBalance([t('me', 'ron', 12000), t('me', 'dana', 500)], 'me')).toBe(-12500);
    expect(myBalance([t('me', 'ron', 500), t('dana', 'me', 500)], 'me')).toBe(0);
    expect(myBalance([], 'me')).toBe(0);
  });
});
