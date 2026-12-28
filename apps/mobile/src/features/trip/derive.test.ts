import { describe, expect, it } from 'vitest';

import { initial, notIn } from './derive';

describe('initial', () => {
  it('keeps an emoji whole', () => {
    expect(initial('🦄 Moon')).toBe('🦄');
  });

  it('takes the first letter in Hebrew and in English', () => {
    expect(initial('נועה')).toBe('נ');
    expect(initial('Ron Levi')).toBe('R');
  });

  it('skips leading spaces', () => {
    expect(initial('  Dana')).toBe('D');
  });

  it('shows ? for an empty name', () => {
    expect(initial('')).toBe('?');
    expect(initial('   ')).toBe('?');
  });
});

describe('notIn', () => {
  it('is who has left the trip, each once', () => {
    const view = { activeIds: ['me', 'dana'] };
    expect(notIn(view, ['dana', 'gone', 'me', 'gone'])).toEqual(['gone']);
    expect(notIn(view, ['me'])).toEqual([]);
  });
});
