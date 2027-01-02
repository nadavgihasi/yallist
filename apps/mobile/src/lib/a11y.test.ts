import { describe, expect, it, vi } from 'vitest';

const platform = vi.hoisted(() => ({ OS: 'web' }));
vi.mock('react-native', () => ({ Platform: platform }));

const { a11y } = await import('./a11y');

describe('a11y', () => {
  it('names only the states it was given', () => {
    platform.OS = 'web';
    expect(a11y()).toEqual({});
    expect(a11y({ checked: false })).toEqual({ 'aria-checked': false });
    expect(a11y({ selected: true, expanded: false, disabled: true })).toEqual({
      'aria-selected': true,
      'aria-expanded': false,
      'aria-disabled': true,
    });
  });

  it('says a toggle is pressed on web, and selected on native', () => {
    platform.OS = 'web';
    expect(a11y({ pressed: false })).toEqual({ 'aria-pressed': false });
    platform.OS = 'android';
    expect(a11y({ pressed: true })).toEqual({ 'aria-selected': true });
  });
});
