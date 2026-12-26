import { MONEY_MAX_AGOROT, RUN_MAX_AGOROT } from '@yallist/domain';
import { describe, expect, it } from 'vitest';

import { he } from '@/i18n/he';

import { typedAmount } from './typedAmount';

describe('typedAmount', () => {
  const tooBig = { error: he.amountTooBig('₪1,000,000') };

  it('takes an amount up to ₪1,000,000', () => {
    expect(typedAmount('12.5')).toEqual({ agorot: 1250 });
    expect(typedAmount('1000000')).toEqual({ agorot: MONEY_MAX_AGOROT });
    expect(typedAmount('600000+400000')).toEqual({ agorot: MONEY_MAX_AGOROT });
    expect(typedAmount('1,000,000')).toEqual({ agorot: MONEY_MAX_AGOROT });
  });

  it('says why it cannot be saved', () => {
    expect(typedAmount('')).toEqual({});
    expect(typedAmount('  ')).toEqual({});
    expect(typedAmount('abc')).toEqual({ error: he.invalidAmount });
    expect(typedAmount('1000000.01')).toEqual(tooBig);
    expect(typedAmount('1,000,000.01')).toEqual(tooBig);
    expect(typedAmount('600000+400000.01')).toEqual(tooBig);
  });

  it('takes a smaller limit, as a shopping run has', () => {
    expect(typedAmount('100000', RUN_MAX_AGOROT)).toEqual({ agorot: RUN_MAX_AGOROT });
    expect(typedAmount('100000.01', RUN_MAX_AGOROT)).toEqual({
      error: he.amountTooBig('₪100,000'),
    });
  });
});
