import { describe, expect, it } from 'vitest';

import { changedFields } from './tripChanges';

const opened = { name: 'צפון', startsOn: '2030-01-01', endsOn: '2030-01-03' };

describe('changedFields', () => {
  it('is empty when nothing was touched', () => {
    expect(changedFields(opened, { ...opened })).toEqual({});
  });

  it('keeps only what was changed, the name trimmed', () => {
    expect(changedFields(opened, { ...opened, name: ' דרום ' })).toEqual({ name: 'דרום' });
    expect(changedFields(opened, { ...opened, endsOn: '2030-01-05' })).toEqual({
      endsOn: '2030-01-05',
    });
    expect(
      changedFields(opened, { ...opened, startsOn: '2030-02-01', endsOn: '2030-02-03' }),
    ).toEqual({ startsOn: '2030-02-01', endsOn: '2030-02-03' });
  });

  it('ignores spaces around the name, typed or already stored', () => {
    expect(changedFields(opened, { ...opened, name: 'צפון ' })).toEqual({});
    const padded = { ...opened, name: ' צפון ' };
    expect(changedFields(padded, { ...padded })).toEqual({});
  });
});
