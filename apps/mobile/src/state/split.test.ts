import { beforeEach, describe, expect, it, vi } from 'vitest';

import { takePicks } from './split';

const mocks = vi.hoisted(() => ({ fetch: vi.fn() }));
vi.mock('react', () => ({ useSyncExternalStore: () => true }));
vi.mock('./trips', () => ({}));
vi.mock('@/lib/api', async () => {
  const { DetailedError, hc } = await import('hono/client');
  return {
    api: hc('http://api', { fetch: mocks.fetch }),
    statusOf: (e: unknown) => (e instanceof DetailedError ? e.statusCode : undefined),
  };
});

const lines = [{ itemId: 'tent', list: 'bring' as const, userId: 'me', held: 0, add: 1 }];
const given = () =>
  Response.json({ given: [{ itemId: 'tent', userId: 'me', quantity: 1 }], skipped: [] });
const refused = (status: number) => new Response('{}', { status });
const bodies = () => mocks.fetch.mock.calls.map(([, init]) => (init as RequestInit).body);

describe('takePicks', () => {
  beforeEach(() => void mocks.fetch.mockReset());

  it.each([
    ['the connection drops', () => Promise.reject(new TypeError('Network request failed'))],
    ['the server fails', () => Promise.resolve(refused(503))],
  ])('sends the same lines once more when %s', async (_, first) => {
    mocks.fetch.mockImplementationOnce(first).mockImplementationOnce(() => given());
    expect(await takePicks('trip', lines)).toBe('all');
    expect(bodies()).toEqual([JSON.stringify({ lines }), JSON.stringify({ lines })]);
  });

  it('adds to what someone who was in the trip all along already holds', async () => {
    const claims = [
      { itemId: 'tent', userId: 'other', quantity: 4 },
      { itemId: 'tent', userId: 'me', quantity: 2 },
    ];
    mocks.fetch
      .mockImplementationOnce(async () => Response.json({ claims }))
      .mockImplementationOnce(async () =>
        Response.json({ given: [{ itemId: 'tent', userId: 'me', quantity: 3 }], skipped: [] }),
      );
    expect(await takePicks('trip', lines, true)).toBe('all');
    expect(bodies()[1]).toBe(JSON.stringify({ lines: [{ ...lines[0], held: 2 }] }));
  });

  it('says a failure apart for someone who may hold things', async () => {
    mocks.fetch.mockImplementation(async () => refused(500));
    expect(await takePicks('trip', lines, true)).toBe('failedHeld');
    // The trip didn't load, so nothing was sent.
    expect(mocks.fetch).toHaveBeenCalledTimes(1);
  });

  it('gives up after the second, and at once when refused', async () => {
    mocks.fetch.mockImplementation(async () => refused(500));
    expect(await takePicks('trip', lines)).toBe('failed');
    expect(mocks.fetch).toHaveBeenCalledTimes(2);
    mocks.fetch.mockReset().mockImplementation(async () => refused(404));
    expect(await takePicks('trip', lines)).toBe('failed');
    expect(mocks.fetch).toHaveBeenCalledTimes(1);
  });

  it('waits ten seconds at most, both tries together', async () => {
    vi.useFakeTimers();
    try {
      mocks.fetch.mockImplementation(
        (_url: string, init: RequestInit) =>
          new Promise((_resolve, reject) =>
            init.signal!.addEventListener('abort', () => reject(new Error('aborted'))),
          ),
      );
      const result = takePicks('trip', lines);
      await vi.advanceTimersByTimeAsync(10_000);
      expect(await result).toBe('failed');
      expect(mocks.fetch).toHaveBeenCalledTimes(1);
    } finally {
      vi.useRealTimers();
    }
  });
});
