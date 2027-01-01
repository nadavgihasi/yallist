import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { api, reachable } from './api';

vi.mock('react-native', () => ({ Platform: { OS: 'android' } }));

let signal: AbortSignal;
/** A fetch that answers only as `answer` says, given the request's signal. */
const stub = (answer: () => Promise<Response>) =>
  vi.stubGlobal('fetch', (_: unknown, init: RequestInit) => {
    signal = init.signal!;
    return answer();
  });
const aborted = () =>
  new Promise<never>((_, reject) => signal.addEventListener('abort', () => reject(signal.reason)));

beforeEach(() => void vi.useFakeTimers());
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe('a request', () => {
  it('is given up after 35 s', async () => {
    stub(aborted);
    const failed = expect(api.trips.$get()).rejects.toThrow();
    await vi.advanceTimersByTimeAsync(34_999);
    expect(signal.aborted).toBe(false);
    await vi.advanceTimersByTimeAsync(1);
    expect(signal.aborted).toBe(true);
    await failed;
  });

  it('is given up when only its body hangs', async () => {
    stub(() => {
      const body = new ReadableStream({
        start: (c) => signal.addEventListener('abort', () => c.error(signal.reason)),
      });
      return Promise.resolve(new Response(body));
    });
    const res = await api.trips.$get();
    const failed = expect(res.text()).rejects.toThrow();
    await vi.advanceTimersByTimeAsync(35_000);
    expect(signal.aborted).toBe(true);
    await failed;
  });

  it('still obeys the signal of its caller', async () => {
    stub(aborted);
    const stop = new AbortController();
    const request = api.trips.$get({}, { init: { signal: stop.signal } });
    const failed = expect(request).rejects.toThrow();
    await vi.advanceTimersByTimeAsync(1);
    stop.abort();
    expect(signal.aborted).toBe(true);
    await failed;
  });
});

describe('reachable', () => {
  it('is true on any answer, an error too', async () => {
    stub(() => Promise.resolve(new Response('', { status: 500 })));
    await expect(reachable()).resolves.toBe(true);
  });

  it('is false with no answer, and gives up after 10 s', async () => {
    stub(() => Promise.reject(new TypeError('Failed to fetch')));
    await expect(reachable()).resolves.toBe(false);
    stub(aborted);
    const answer = reachable();
    await vi.advanceTimersByTimeAsync(9_999);
    expect(signal.aborted).toBe(false);
    await vi.advanceTimersByTimeAsync(1);
    await expect(answer).resolves.toBe(false);
  });
});
