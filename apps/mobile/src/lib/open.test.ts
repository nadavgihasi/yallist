import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const push = vi.hoisted(() => vi.fn());
vi.mock('expo-router', () => ({ router: { push } }));

const { LOCK_MS, once, open, unlock } = await import('./open');

beforeEach(() => {
  vi.useFakeTimers();
});

afterEach(() => {
  unlock();
  push.mockClear();
  vi.useRealTimers();
});

describe('once', () => {
  it('acts once for a double tap, and again once the lock times out', () => {
    const save = vi.fn();
    once('save', save);
    vi.advanceTimersByTime(LOCK_MS - 1);
    once('save', save);
    expect(save).toHaveBeenCalledTimes(1);
    vi.advanceTimersByTime(1);
    once('save', save);
    expect(save).toHaveBeenCalledTimes(2);
  });

  it('lets another button act meanwhile', () => {
    const save = vi.fn();
    open('/bag');
    once('save', save);
    expect(save).toHaveBeenCalledTimes(1);
  });

  it('acts again at once after an unlock', () => {
    open('/bag');
    unlock();
    open('/bag');
    expect(push).toHaveBeenCalledTimes(2);
  });

  it('lets a press open what it opens, all of it', () => {
    open('/bag');
    once('row', () => {
      open('/bag');
      open('/profile');
    });
    expect(push).toHaveBeenCalledTimes(3);
  });

  it('keeps the lock when the press throws', () => {
    const fail = () => {
      throw new Error('no');
    };
    expect(() => once('save', fail)).toThrow('no');
    expect(() => once('save', fail)).not.toThrow();
  });
});

describe('open', () => {
  it('opens a screen once for a double tap', () => {
    open({ pathname: '/trips/[tripId]', params: { tripId: '1' } });
    open({ pathname: '/trips/[tripId]', params: { tripId: '1' } });
    open({ pathname: '/trips/[tripId]', params: { tripId: '2' } });
    expect(push).toHaveBeenCalledTimes(2);
  });
});
