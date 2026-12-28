import { QueryClient, type MutationOptions } from '@tanstack/react-query';
import { beforeEach, describe, expect, it, vi } from 'vitest';

// Not hooks here: `useMutation` is mocked, so they are plain calls.
import { useExitTrip as exitTrip, useTripAction as tripAction, tripKey } from './trips';

// The hooks run outside React: `useMutation` hands back its options (as `mutate` too, which is
// all `useTripAction` returns), and a real mutation cache runs them.
const mocks = vi.hoisted(
  (): {
    client?: unknown;
    requests: { method: string; path: string; body: unknown }[];
    respond: () => Promise<Response>;
  } => ({ requests: [], respond: () => Promise.resolve(Response.json({})) }),
);

vi.mock('@tanstack/react-query', async (original) => ({
  ...(await original<typeof import('@tanstack/react-query')>()),
  useMutation: (options: object) => ({ options, mutate: options }),
  useQueryClient: () => mocks.client,
}));
vi.mock('expo-router', () => ({ router: { dismissTo: () => {} } }));
vi.mock('react', () => ({ useCallback: (f: unknown) => f, useEffect: () => {} }));
vi.mock('@/components/Toast', () => ({ showToast: () => {} }));
vi.mock('@/lib/realtime', () => ({}));
vi.mock('./moneyHistory', () => ({ activityKey: () => ['activity'] }));
vi.mock('./receipts', () => ({}));
vi.mock('./store', () => ({ useMe: () => ({ userId: 'me' }) }));
vi.mock('@/lib/api', async () => {
  const { hc } = await import('hono/client');
  const fetch = async (input: RequestInfo | URL, init?: RequestInit) => {
    mocks.requests.push({
      method: init?.method ?? 'GET',
      path: new URL(input instanceof Request ? input.url : input).pathname,
      body: typeof init?.body === 'string' ? JSON.parse(init.body) : undefined,
    });
    return mocks.respond();
  };
  return { api: hc('http://api.test', { fetch }), statusOf: () => undefined };
});

let client: QueryClient;
beforeEach(() => {
  client = new QueryClient();
  mocks.client = client;
  mocks.requests = [];
  mocks.respond = () => Promise.resolve(Response.json({}));
});

function run<T>(options: unknown, variables: T): Promise<unknown> {
  const mutation = options as MutationOptions<unknown, Error, T>;
  return client.getMutationCache().build(client, mutation).execute(variables);
}
const change = () => tripAction('t1') as unknown;
const exit = () => (exitTrip('t1') as unknown as { options: unknown }).options;
const promote = { type: 'setRole', userId: 'ron', role: 'organizer' } as const;
const promotion = {
  method: 'PUT',
  path: '/trips/t1/members/ron/role',
  body: { role: 'organizer' },
};

describe('setRole', () => {
  it("is sent to the member's role", async () => {
    await run(change(), promote);
    expect(mocks.requests).toEqual([promotion]);
  });
});

describe('leaving a trip', () => {
  it('waits for the changes made before it', async () => {
    let answer = () => {};
    mocks.respond = () =>
      new Promise((resolve) => {
        answer = () => resolve(Response.json({}));
      });
    const promoted = run(change(), promote);
    const left = run(exit(), undefined);
    await vi.waitFor(() => expect(mocks.requests).not.toHaveLength(0));
    await new Promise((resolve) => setTimeout(resolve, 20));
    expect(mocks.requests).toEqual([promotion]);
    answer();
    mocks.respond = () => Promise.resolve(Response.json({}));
    await Promise.all([promoted, left]);
    expect(mocks.requests[1]).toMatchObject({ method: 'POST', path: '/trips/t1/leave' });
  });

  it('refetches the trip when refused', async () => {
    client.setQueryData(tripKey('t1'), {});
    mocks.respond = () => Promise.resolve(Response.json({}, { status: 409 }));
    await expect(run(exit(), undefined)).rejects.toThrow();
    expect(client.getQueryState(tripKey('t1'))?.isInvalidated).toBe(true);
  });
});
