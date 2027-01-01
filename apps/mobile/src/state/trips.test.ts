import {
  onlineManager,
  QueryClient,
  QueryObserver,
  type MutationFilters,
  type MutationOptions,
} from '@tanstack/react-query';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { he } from '@/i18n/he';

// Not hooks here: `useMutation` is mocked, so they are plain calls.
import type { Action } from './reducer';
import {
  awaitAnswer,
  useExitTrip as exitTrip,
  useFinishWaiting as finishWaiting,
  useTripAction as tripAction,
  tripKey,
  tripsKey,
} from './trips';

// The hooks run outside React: `useMutation` hands back its options (as `mutate` too, which is
// all `useTripAction` returns), and a real mutation cache runs them.
const mocks = vi.hoisted(
  (): {
    client?: unknown;
    requests: { method: string; path: string; query?: string; body: unknown }[];
    respond: () => Promise<Response>;
    uploadReceipt: (...args: unknown[]) => Promise<boolean>;
    showToast: (...args: unknown[]) => void;
    token?: string;
    connectionLost: () => void;
  } => ({
    requests: [],
    respond: () => Promise.resolve(Response.json({})),
    uploadReceipt: vi.fn(() => Promise.resolve(true)),
    showToast: vi.fn(),
    connectionLost: () => {},
  }),
);

vi.mock('@tanstack/react-query', async (original) => ({
  ...(await original<typeof import('@tanstack/react-query')>()),
  useMutation: (options: object) => ({ options, mutate: options }),
  useMutationState: ({ filters }: { filters: MutationFilters }) =>
    (mocks.client as QueryClient).getMutationCache().findAll(filters),
  useQueryClient: () => mocks.client,
}));
vi.mock('expo-router', () => ({ router: { dismissTo: () => {} } }));
vi.mock('react', () => ({ useCallback: (f: unknown) => f, useEffect: () => {} }));
vi.mock('@/components/Toast', () => ({ showToast: mocks.showToast }));
vi.mock('@/lib/realtime', () => ({}));
// The theme pulls in react-native, which these unit tests don't run.
vi.mock('@/theme', () => ({ colors: {} }));
vi.mock('./connection', () => ({ connectionLost: () => mocks.connectionLost() }));
vi.mock('./moneyHistory', () => ({ activityKey: () => ['activity'] }));
vi.mock('./receipts', () => ({ uploadReceipt: mocks.uploadReceipt }));
vi.mock('./store', () => ({ useMe: () => ({ userId: 'me' }) }));
vi.mock('@/lib/api', async () => {
  const { hc } = await import('hono/client');
  const fetch = async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = new URL(input instanceof Request ? input.url : input);
    mocks.requests.push({
      method: init?.method ?? 'GET',
      path: url.pathname,
      ...(url.search && { query: url.search }),
      body: typeof init?.body === 'string' ? JSON.parse(init.body) : undefined,
    });
    return mocks.respond();
  };
  return {
    api: hc('http://api.test', { fetch }),
    statusOf: (error: { statusCode?: number }) => error.statusCode,
    sessionToken: () => mocks.token,
  };
});

let client: QueryClient;
beforeEach(() => {
  client = new QueryClient();
  mocks.client = client;
  mocks.requests = [];
  vi.mocked(mocks.uploadReceipt).mockClear();
  mocks.respond = () => Promise.resolve(Response.json({}));
  mocks.token = 'mine';
  // As `connection.ts` does, without its checks: the tests say when the signal is back.
  mocks.connectionLost = () => onlineManager.setOnline(false);
  vi.mocked(mocks.showToast).mockClear();
  // Resumes what waits once online again, as under the app's provider.
  client.mount();
});
afterEach(() => {
  client.clear();
  client.unmount();
  onlineManager.setOnline(true);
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

describe('typed ingredients', () => {
  it("are sent together to items/bulk, without the app's own id", async () => {
    const items = [
      {
        list: 'buy' as const,
        name: 'בצל',
        kind: 'single' as const,
        quantityNeeded: 1,
        category: null,
      },
    ];
    await run(change(), { type: 'addIngredients', mealId: 'm1', items, id: 'a1', at: 'now' });
    expect(mocks.requests).toEqual([
      { method: 'POST', path: '/trips/t1/items/bulk', body: { items, mealId: 'm1' } },
    ]);
  });
});

describe('an item with a new category', () => {
  const item = { list: 'buy' as const, name: 'פחמים', kind: 'single' as const, quantityNeeded: 1 };
  const add = {
    type: 'addItem' as const,
    id: 'i1',
    item,
    claim: 0,
    newCategory: { id: 'c9', name: 'בישול' },
    at: 'now',
  };

  it('is sent with the ids of its action, however often', async () => {
    mocks.respond = () => Promise.resolve(Response.json({ id: 'c9' }));
    await run(change(), add);
    await run(change(), add);
    const requests = [
      {
        method: 'POST',
        path: '/trips/t1/categories',
        body: { id: 'c9', list: 'buy', name: 'בישול' },
      },
      { method: 'POST', path: '/trips/t1/items', body: { ...item, categoryId: 'c9', id: 'i1' } },
    ];
    expect(mocks.requests).toEqual([...requests, ...requests]);
  });

  it('goes into the one of that name, when it was made meanwhile', async () => {
    const taken = { id: 'c1', list: 'buy', name: 'בישול' };
    const other = { id: 'c2', list: 'bring', name: 'בישול' };
    mocks.respond = () => {
      const last = mocks.requests.at(-1)!;
      return Promise.resolve(
        last.path.endsWith('/categories')
          ? Response.json({}, { status: 409 })
          : Response.json({ id: 'i1', categories: [other, taken] }),
      );
    };
    await run(change(), add);
    expect(mocks.requests.at(-1)).toEqual({
      method: 'POST',
      path: '/trips/t1/items',
      body: { ...item, categoryId: 'c1', id: 'i1' },
    });
  });

  it('is refused as before when there is none', async () => {
    mocks.respond = () => Promise.resolve(Response.json({ categories: [] }, { status: 409 }));
    await expect(run(change(), add)).rejects.toThrow();
  });
});

describe('a new item with a rule that the person takes whole', () => {
  it('claims what the trip needs, not the stand-in that was sent', async () => {
    const item = {
      list: 'bring' as const,
      name: 'סיר',
      kind: 'qty' as const,
      quantityNeeded: 2,
      perPeople: 8,
      categoryId: null,
    };
    mocks.respond = () => Promise.resolve(Response.json({ id: 'i1', quantityNeeded: 1 }));
    await run(change(), { type: 'addItem', id: 'i1', item, claim: 2, at: 'now' });
    expect(mocks.requests.map((r) => r.body)).toEqual([{ ...item, id: 'i1' }, { quantity: 1 }]);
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
    // The shopping screens look through the waiting changes, and leaving isn't a finished run.
    expect(finishWaiting('t1')).toBe(false);
    await vi.waitFor(() => expect(mocks.requests).not.toHaveLength(0));
    await new Promise((resolve) => setTimeout(resolve, 20));
    expect(mocks.requests).toEqual([promotion]);
    answer();
    mocks.respond = () => Promise.resolve(Response.json({}));
    await Promise.all([promoted, left]);
    expect(mocks.requests[1]).toMatchObject({ method: 'POST', path: '/trips/t1/leave' });
  });

  it('refetches the trip, the home list and the money history when refused', async () => {
    const keys = [tripKey('t1'), tripsKey, ['activity']];
    for (const key of keys) client.setQueryData(key, {});
    mocks.respond = () => Promise.resolve(Response.json({}, { status: 409 }));
    await expect(run(exit(), undefined)).rejects.toThrow();
    for (const key of keys) expect(client.getQueryState(key)?.isInvalidated).toBe(true);
  });
});

describe('where and when to meet', () => {
  it('sends only what changed, so an hour never puts back an old place', async () => {
    const place = { meetupText: 'עין גדי', meetupPoint: null };
    await run(change(), { type: 'setMeetup', meetupTime: '08:30' });
    await run(change(), { type: 'setMeetup', meetupTime: null });
    await run(change(), { type: 'setMeetup', place });
    const bodies = [{ meetupTime: '08:30' }, { meetupTime: null }, place];
    expect(mocks.requests).toEqual(
      bodies.map((body) => ({ method: 'PATCH', path: '/trips/t1', body })),
    );
  });
});

describe('a new expense or payment', () => {
  const expense = { id: 'e1', description: 'קרח', amountAgorot: 900, paidBy: 'me', shares: ['me'] };
  const payment = { id: 'p1', toUser: 'u2', amountAgorot: 500 };

  it.each([
    ['expenses', { type: 'addExpense' as const, expense, at: 'now' }, expense],
    ['payments', { type: 'recordPayment' as const, ...payment, at: 'now' }, payment],
  ])('is sent to %s with the id of its action, however often', async (path, action, body) => {
    await run(change(), action);
    await run(change(), action);
    const request = { method: 'POST', path: `/trips/t1/${path}`, body };
    expect(mocks.requests).toEqual([request, request]);
  });

  it.each([
    [false, 1],
    [true, 0],
  ])('with a receipt already there (%s) uploads it %i times', async (hasReceipt, times) => {
    mocks.respond = () => Promise.resolve(Response.json({ id: 'e1', hasReceipt }));
    await run(change(), { type: 'addExpense', expense, receipt: 'photo.jpg', at: 'now' });
    await run(change(), {
      type: 'finishRun',
      runId: 'r1',
      amountAgorot: 900,
      shares: ['me'],
      receipt: 'photo.jpg',
    });
    expect(mocks.uploadReceipt).toHaveBeenCalledTimes(times * 2);
  });
});

describe('a finished shopping run', () => {
  const finished = { type: 'finishRun' as const, runId: 'r1', amountAgorot: 900, shares: ['me'] };
  const body = { amountAgorot: 900, shares: ['me'] };

  it.each([
    ['sends its weights', { me: 3 }, { ...body, weights: { me: 3 } }],
    ['sends no weights when it has none', {}, body],
  ])('%s', async (_, weights, sent) => {
    mocks.respond = () => Promise.resolve(Response.json({ id: 'e1', weights }));
    await run(change(), { ...finished, weights });
    expect(mocks.requests).toEqual([
      { method: 'POST', path: '/trips/t1/runs/r1/finish', body: sent },
    ]);
  });

  it('says so when the API saved it equally', async () => {
    vi.mocked(mocks.showToast).mockClear();
    mocks.respond = () => Promise.resolve(Response.json({ id: 'e1' }));
    await run(change(), { ...finished, weights: { me: 3 } });
    expect(mocks.showToast).toHaveBeenCalledWith(he.shop.finish.savedEqual, 'error');
  });
});

describe('rides', () => {
  const ride = { kind: 'car' as const, seats: 2, place: 'תל אביב', leavesAt: null };

  it.each([
    [
      { type: 'setRide' as const, ride },
      { method: 'PUT', body: ride, query: undefined },
    ],
    [
      { type: 'dropRide' as const, kind: 'seat' as const },
      { method: 'DELETE', body: undefined, query: '?kind=seat' },
    ],
  ])('sends %o to my ride', async (action, { method, body, query }) => {
    await run(change(), action);
    expect(mocks.requests).toEqual([
      { method, path: '/trips/t1/rides/mine', body, ...(query && { query }) },
    ]);
  });

  it('sends how many come with me', async () => {
    await run(change(), { type: 'setCompanions', count: 2 });
    expect(mocks.requests).toEqual([
      { method: 'PUT', path: '/trips/t1/rides/companions', body: { count: 2 } },
    ]);
  });

  it('says there is no room for all of us when a seat is refused', async () => {
    const rides = { cars: [], own: [], companions: { me: 2 } };
    client.setQueryData(tripKey('t1'), { rides });
    mocks.respond = () => Promise.resolve(Response.json({}, { status: 409 }));
    const seat = { type: 'setRide', ride: { kind: 'seat', driverId: 'ron' } } as const;
    await expect(run(change(), seat)).rejects.toThrow();
    expect(mocks.showToast).toHaveBeenCalledWith(he.rides.errors.noRoom, 'error');
  });
});

describe('meals', () => {
  const meal = { id: 'm1', day: '2026-11-13', slot: 'dinner' as const, name: 'פויקה', cooks: [] };
  const cook = {
    type: 'editMeal' as const,
    mealId: 'm1',
    changes: {},
    cooks: { add: ['me'], remove: [] },
  };

  it.each([
    [{ type: 'addMeal' as const, meal }, 'POST', '/trips/t1/meals', meal],
    [cook, 'PATCH', '/trips/t1/meals/m1', { cooks: cook.cooks }],
    [
      { ...cook, changes: { name: 'מרק' } },
      'PATCH',
      '/trips/t1/meals/m1',
      { name: 'מרק', cooks: cook.cooks },
    ],
    [{ type: 'deleteMeal' as const, mealId: 'm1' }, 'DELETE', '/trips/t1/meals/m1', undefined],
  ])('sends %o', async (action, method, path, body) => {
    await run(change(), action);
    expect(mocks.requests).toEqual([{ method, path, body }]);
  });

  it('takes back a meal that was refused, and says why', async () => {
    const before = { trip: {}, meals: [] };
    client.setQueryData(tripKey('t1'), before);
    mocks.respond = () => {
      // Shown while it waits for the answer.
      expect(client.getQueryData(tripKey('t1'))).toMatchObject({ meals: [meal] });
      return Promise.resolve(Response.json({}, { status: 400 }));
    };
    await expect(run(change(), { type: 'addMeal', meal })).rejects.toThrow();
    expect(client.getQueryData(tripKey('t1'))).toEqual(before);
    expect(mocks.showToast).toHaveBeenCalledWith(he.meals.errors.changed, 'error');
  });
});

describe('with no signal', () => {
  const noAnswer = () => Promise.reject(new TypeError('Failed to fetch'));
  const answer = (status = 200) => Promise.resolve(Response.json({}, { status }));
  const offline = () => vi.waitFor(() => expect(onlineManager.isOnline()).toBe(false));
  const back = () => onlineManager.setOnline(true);
  const album: Action = { type: 'setAlbum', albumUrl: 'https://a' };
  const cover: Action = { type: 'setCover', cover: 'ski' };
  const before = { trip: { cover: 'camp' }, meals: [] };
  const shown = () => client.getQueryData<{ trip: object }>(tripKey('t1'))!.trip;
  const patch = (body: object) => ({ method: 'PATCH', path: '/trips/t1', body });

  /** Sends `action` with a watch on what is told of it. */
  function watched(action: Action) {
    const told = { onSaved: vi.fn(), onError: vi.fn(), onWaiting: vi.fn() };
    awaitAnswer(action, told);
    return { told, done: run(change(), action).catch(() => {}) };
  }

  /** The trip on screen, its refetches listed with the requests. */
  function onScreen() {
    client.setQueryData(tripKey('t1'), before);
    const observer = new QueryObserver(client, {
      queryKey: tripKey('t1'),
      queryFn: () => {
        mocks.requests.push({ method: 'GET', path: '/trips/t1', body: undefined });
        return Promise.resolve(before);
      },
      staleTime: Infinity,
      // As after a while with no signal, when the copy is stale.
      refetchOnReconnect: 'always',
    });
    return observer.subscribe(() => {});
  }

  it('keeps the changes on screen, then sends each once, in order, before the refetch', async () => {
    const leave = onScreen();
    mocks.respond = noAnswer;
    const first = watched({ ...album });
    const second = watched({ ...cover });
    await offline();
    expect(shown()).toEqual({ cover: 'ski', albumUrl: 'https://a' });
    // Both are told, the one still in line too: its sheet must not hang.
    expect(first.told.onWaiting).toHaveBeenCalledOnce();
    expect(second.told.onWaiting).toHaveBeenCalledOnce();
    mocks.requests = [];
    mocks.respond = () => answer();
    back();
    await Promise.all([first.done, second.done]);
    // Every refetch comes after both: one before would wipe the change not yet sent.
    const [sentFirst, sentSecond, ...refetches] = mocks.requests;
    expect([sentFirst, sentSecond]).toEqual([
      patch({ albumUrl: 'https://a' }),
      patch({ cover: 'ski' }),
    ]);
    expect(refetches).not.toHaveLength(0);
    expect(refetches.every((r) => r.method === 'GET')).toBe(true);
    expect(first.told.onSaved).toHaveBeenCalledOnce();
    // Said once, not for each change that waits.
    expect(vi.mocked(mocks.showToast).mock.calls).toEqual([[he.drafts.waiting]]);
    leave();
  });

  it('waits for a change even when the signal is back at once, and refetches after it', async () => {
    const leave = onScreen();
    mocks.respond = noAnswer;
    mocks.connectionLost = () => {
      onlineManager.setOnline(false);
      mocks.requests = [];
      mocks.respond = () => answer();
      setTimeout(back, 5);
    };
    await watched({ ...album }).done;
    expect(mocks.requests[0]).toEqual(patch({ albumUrl: 'https://a' }));
    leave();
  });

  it.each([
    [[400, 200], { cover: 'ski' }],
    [[400, 400], { cover: 'camp' }],
    [[200, 400], { cover: 'camp', albumUrl: 'https://a' }],
  ])('rolls back only what is refused after the wait (%j)', async (statuses, trip) => {
    client.setQueryData(tripKey('t1'), before);
    mocks.respond = noAnswer;
    const first = watched({ ...album });
    const second = watched({ ...cover });
    await offline();
    const [a, b] = statuses as [number, number];
    mocks.respond = () => answer(mocks.requests.length === 2 ? a : b);
    back();
    await Promise.all([first.done, second.done]);
    expect(shown()).toEqual(trip);
    const refusals = vi.mocked(mocks.showToast).mock.calls.filter(([, tone]) => tone === 'error');
    expect(refusals).toHaveLength(statuses.filter((s) => s === 400).length);
  });

  const repeats: [Action, number][] = [
    [{ type: 'deleteItem', itemId: 'i' }, 404],
    [{ type: 'deleteCategory', categoryId: 'c' }, 404],
    [{ type: 'deleteExpense', expenseId: 'e' }, 404],
    [{ type: 'deletePayment', paymentId: 'p' }, 404],
    [{ type: 'approveMember', userId: 'u' }, 409],
    [{ type: 'declineMember', userId: 'u' }, 409],
    [{ type: 'removeMember', userId: 'u' }, 409],
    [{ type: 'cancelRun', runId: 'r' }, 409],
    [{ type: 'setPacked', itemId: 'i', packed: false }, 409],
  ];

  it.each(repeats)('takes %o that finds it done for saved', async (action, status) => {
    mocks.respond = () => (mocks.requests.length === 1 ? noAnswer() : answer(status));
    const { told, done } = watched({ ...action });
    await offline();
    back();
    await done;
    expect(told.onSaved).toHaveBeenCalledWith(undefined);
    expect(told.onError).not.toHaveBeenCalled();
  });

  it.each(repeats)('takes %o refused on the first try for refused', async (action, status) => {
    mocks.respond = () => answer(status);
    const { told, done } = watched({ ...action });
    await done;
    expect(told.onSaved).not.toHaveBeenCalled();
    expect(told.onError).toHaveBeenCalledOnce();
  });

  it('does not start a run twice', async () => {
    mocks.respond = noAnswer;
    const { told, done } = watched({ type: 'startRun', itemIds: ['i'] });
    await done;
    expect(mocks.requests).toHaveLength(1);
    expect(told.onError).toHaveBeenCalledOnce();
    expect(onlineManager.isOnline()).toBe(true);
  });

  it('does not send a change once someone else is signed in', async () => {
    client.setQueryData(tripKey('t1'), before);
    mocks.respond = noAnswer;
    const { told, done } = watched({ ...cover });
    await offline();
    mocks.token = 'theirs';
    vi.mocked(mocks.showToast).mockClear();
    const theirs = { trip: { cover: 'beach' } };
    client.setQueryData(tripKey('t1'), theirs);
    mocks.respond = () => answer();
    back();
    await done;
    expect(mocks.requests).toHaveLength(1);
    expect(client.getQueryData(tripKey('t1'))).toEqual(theirs);
    expect(told.onError).not.toHaveBeenCalled();
    expect(mocks.showToast).not.toHaveBeenCalled();
  });

  it.each([400, 401])(
    'leaves the next person alone when a refusal comes late (%i)',
    async (status) => {
      client.setQueryData(tripKey('t1'), before);
      mocks.respond = () => {
        // Signed out while the request was on its way.
        mocks.token = undefined;
        client.removeQueries();
        return answer(status);
      };
      const { told, done } = watched({ ...cover });
      await done;
      expect(client.getQueryData(tripKey('t1'))).toBeUndefined();
      expect(told.onError).not.toHaveBeenCalled();
      expect(mocks.showToast).not.toHaveBeenCalled();
    },
  );

  it('does not tell the next person that a change of the last one waits', async () => {
    mocks.respond = () => {
      mocks.token = 'theirs';
      return noAnswer();
    };
    await watched({ ...cover }).done;
    expect(mocks.showToast).not.toHaveBeenCalled();
    expect(onlineManager.isOnline()).toBe(true);
  });

  it('gives up on a request that fails again and again while the API answers', async () => {
    mocks.connectionLost = () => {};
    mocks.respond = noAnswer;
    const { told, done } = watched({ ...cover });
    await done;
    expect(mocks.requests).toHaveLength(21);
    expect(told.onError).toHaveBeenCalledOnce();
    expect(told.onWaiting).toHaveBeenCalledOnce();
  });
});
