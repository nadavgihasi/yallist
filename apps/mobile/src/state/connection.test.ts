import { onlineManager } from '@tanstack/react-query';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { connectionLost } from './connection';

const mocks = vi.hoisted(() => ({
  reachable: vi.fn(() => Promise.resolve(false)),
  appState: new Set<(state: string) => void>(),
}));

vi.mock('react-native', () => ({
  AppState: {
    addEventListener: (_: string, listener: (state: string) => void) => {
      mocks.appState.add(listener);
      return { remove: () => mocks.appState.delete(listener) };
    },
  },
}));
vi.mock('@/lib/api', () => ({ reachable: mocks.reachable }));

const wait = (ms: number) => vi.advanceTimersByTimeAsync(ms);
const checks = () => mocks.reachable.mock.calls.length;

beforeEach(() => {
  vi.useFakeTimers();
  // The shortest of each delay.
  vi.spyOn(Math, 'random').mockReturnValue(0);
  mocks.reachable.mockReset().mockResolvedValue(false);
});
afterEach(() => {
  onlineManager.setOnline(true);
  vi.restoreAllMocks();
  vi.useRealTimers();
});

describe('a lost connection', () => {
  it('is offline at once, and asks for the first time only later', async () => {
    connectionLost();
    expect(onlineManager.isOnline()).toBe(false);
    await wait(499);
    expect(checks()).toBe(0);
    await wait(1);
    expect(checks()).toBe(1);
  });

  it('is asked about less and less often, up to every half minute or so', async () => {
    connectionLost();
    await wait(500);
    await wait(999);
    expect(checks()).toBe(1);
    await wait(1);
    expect(checks()).toBe(2);
    await wait(2000);
    expect(checks()).toBe(3);
    await wait(120_000);
    const so = checks();
    await wait(15_000);
    expect(checks()).toBe(so + 1);
  });

  it('is asked about at once when the app comes back', async () => {
    connectionLost();
    mocks.appState.forEach((l) => l('background'));
    expect(checks()).toBe(0);
    mocks.appState.forEach((l) => l('active'));
    expect(checks()).toBe(1);
  });

  it.each([
    ['an answer', () => mocks.reachable.mockResolvedValue(true)],
    ['the browser saying so', () => onlineManager.setOnline(true)],
  ])('ends with %s', async (_, end) => {
    connectionLost();
    end();
    await wait(500);
    expect(onlineManager.isOnline()).toBe(true);
    const so = checks();
    await wait(120_000);
    expect(checks()).toBe(so);
    expect(mocks.appState.size).toBe(0);
  });

  it('is watched once, however many changes found out', async () => {
    connectionLost();
    connectionLost();
    await wait(500);
    expect(checks()).toBe(1);
    expect(mocks.appState.size).toBe(1);
  });
});
