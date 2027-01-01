import postgres, { type Sql } from 'postgres';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';

import { createApp } from './app';
import { mergeUser, type Auth } from './auth';
import { createDb, type Db } from './db/client';
import { migrate } from './db/migrate';
import {
  createTestDatabase,
  DATABASE_URL,
  signInAsGuest as signIn,
  testApp,
  testReceipts,
} from './test-db';

describe('GET /health', () => {
  it('returns ok', async () => {
    // Never connects: the route doesn't touch the database.
    const app = testApp(createDb(postgres('postgres://localhost/unused')));
    const res = await app.request('/health');
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ ok: true });
  });
});

describe('CORS', () => {
  // API Gateway forwards preflights to the app; a 404 here made browsers block every request.
  it('answers preflights from the web app, allowing the bearer token', async () => {
    const app = testApp(createDb(postgres('postgres://localhost/unused')));
    const res = await app.request('/api/auth/sign-in/social', {
      method: 'OPTIONS',
      headers: {
        origin: 'https://example.cloudfront.net',
        'access-control-request-method': 'POST',
        'access-control-request-headers': 'authorization,content-type',
      },
    });
    expect(res.status).toBe(204);
    expect(res.headers.get('access-control-allow-origin')).toBe('*');
    expect(res.headers.get('access-control-allow-methods')).toContain('POST');
    expect(res.headers.get('access-control-allow-headers')).toBe('authorization,content-type');
  });
});

describe('requireUser on /trips', () => {
  // Each router mounted on /trips has its own requireUser, and Hono runs all of them up to the
  // one with the route. A fake session keeps this off the database: the bad ids fail with 400.
  const appWith = (session: unknown) => {
    const getSession = vi.fn(async () => session);
    const auth = { api: { getSession } } as unknown as Auth;
    const db = createDb(postgres('postgres://localhost/unused'));
    const receipts = testReceipts().store;
    return { getSession, app: createApp(auth, db, async () => {}, { stage: 'test' }, receipts) };
  };

  // One route of each router, in the order app.ts mounts them.
  const routes = [
    ['GET', '/trips/x'],
    ['GET', '/trips/x/categories'],
    ['DELETE', '/trips/x/items/x'],
    ['POST', '/trips/x/items/bulk'],
    ['DELETE', '/trips/x/payments/x'],
    ['GET', '/trips/x/expenses/x/receipt'],
    ['POST', '/trips/x/runs/x/cancel'],
  ] as const;

  it('looks up the session once, even for a route of the last router', async () => {
    const { app, getSession } = appWith({ user: { id: 'user' }, session: {} });
    const res = await app.request('/trips/x/runs/x/cancel', { method: 'POST' });
    expect(res.status).toBe(400);
    expect(getSession).toHaveBeenCalledTimes(1);
  });

  it('rejects requests without a session in every router', async () => {
    const { app } = appWith(null);
    for (const [method, path] of routes) {
      expect((await app.request(path, { method })).status, `${method} ${path}`).toBe(401);
    }
  });
});

describe.skipIf(!DATABASE_URL)('auth', () => {
  let sql: Sql;
  let drop: () => Promise<void>;
  let db: Db;
  let app: ReturnType<typeof testApp>;

  beforeAll(async () => {
    ({ sql, drop } = await createTestDatabase());
    await migrate(sql, { dsql: false });
    db = createDb(sql);
    app = testApp(db);
  });

  afterAll(() => drop());

  const signInAsGuest = (name: string) => signIn(app, name);

  const me = (token?: string) =>
    app.request('/me', { headers: token ? { authorization: `Bearer ${token}` } : {} });

  it('signs in a guest and returns their profile for the bearer token', async () => {
    const { token, id } = await signInAsGuest('דנה');
    const res = await me(token);
    expect(res.status).toBe(200);
    expect(await res.json()).toMatchObject({ id, displayName: 'דנה' });
  });

  it('rejects requests without a valid token', async () => {
    expect((await me()).status).toBe(401);
    expect((await me('not-a-token')).status).toBe(401);
  });

  it('moves a guest’s data to the account they link, keeping the stronger membership on overlap', async () => {
    const guest = await signInAsGuest('guest');
    const account = await signInAsGuest('account');
    const [trip] = await sql<{ id: string }[]>`
      insert into trips (name, starts_on, ends_on, template, invite_token, created_by)
      values ('Trip', '2026-11-01', '2026-11-02', 'camp', 'token', ${guest.id}) returning id`;
    await sql`
      insert into trip_members (trip_id, user_id, role, status, display_name)
      values (${trip!.id}, ${guest.id}, 'organizer', 'active', 'guest'),
             (${trip!.id}, ${account.id}, 'member', 'active', 'account')`;
    await sql`
      insert into feedback (user_id, title, body, app_version, platform, stage)
      values (${guest.id}, 'Idea', '', '1.0.0', 'web', 'test')`;

    await mergeUser(db, guest.id, account.id);

    // The guest organized the trip, so the account takes over as organizer.
    expect(await sql`select user_id, role from trip_members`).toEqual([
      { user_id: account.id, role: 'organizer' },
    ]);
    expect(await sql`select created_by from trips`).toEqual([{ created_by: account.id }]);
    expect(await sql`select user_id from feedback`).toEqual([{ user_id: account.id }]);
    expect(await sql`select id from profiles where id = ${guest.id}`).toEqual([]);
  });

  it('moves who shares a part of an expense, once where both did', async () => {
    const guest = await signInAsGuest('guest');
    const account = await signInAsGuest('account');
    const [trip] = await sql<{ id: string }[]>`
      insert into trips (name, starts_on, ends_on, template, invite_token, created_by)
      values ('P', '2026-11-01', '2026-11-02', 'camp', 'token-p', ${account.id}) returning id`;
    const [expense] = await sql<{ id: string }[]>`
      insert into expenses (trip_id, description, amount_agorot, paid_by, created_by)
      values (${trip!.id}, 'run', 1000, ${account.id}, ${account.id}) returning id`;
    const parts = await sql<{ id: string }[]>`
      insert into expense_parts (expense_id, position, label, amount_agorot)
      values (${expense!.id}, 0, 'a', 100), (${expense!.id}, 1, 'b', 100) returning id`;
    const [both, guestOnly] = parts.map((p) => p.id);
    await sql`
      insert into expense_part_shares (part_id, user_id) values
        (${both!}, ${guest.id}), (${both!}, ${account.id}), (${guestOnly!}, ${guest.id})`;

    await mergeUser(db, guest.id, account.id);

    const rows = await sql`
      select part_id, user_id from expense_part_shares
      where part_id in (${both!}, ${guestOnly!}) order by part_id = ${guestOnly!}`;
    expect(rows).toEqual([
      { part_id: both, user_id: account.id },
      { part_id: guestOnly, user_id: account.id },
    ]);
  });

  it('keeps the stronger role and status of overlapping memberships', async () => {
    const guest = await signInAsGuest('guest');
    const account = await signInAsGuest('account');
    const trips = await sql<{ id: string }[]>`
      insert into trips (name, starts_on, ends_on, template, invite_token, created_by)
      values ('A', '2026-11-01', '2026-11-02', 'camp', 'token-a', ${account.id}),
             ('B', '2026-11-01', '2026-11-02', 'camp', 'token-b', ${account.id})
      returning id`;
    const [a, b] = trips.map((t) => t.id);
    await sql`
      insert into trip_members (trip_id, user_id, role, status, display_name) values
        (${a!}, ${guest.id}, 'member', 'active', 'guest'),
        (${a!}, ${account.id}, 'member', 'pending', 'account'),
        (${b!}, ${guest.id}, 'member', 'pending', 'guest'),
        (${b!}, ${account.id}, 'organizer', 'active', 'account')`;

    await mergeUser(db, guest.id, account.id);

    const rows = await sql`
      select trip_id, user_id, role, status from trip_members
      where trip_id in (${a!}, ${b!}) order by trip_id = ${b!}`;
    expect(rows).toEqual([
      { trip_id: a, user_id: account.id, role: 'member', status: 'active' },
      { trip_id: b, user_id: account.id, role: 'organizer', status: 'active' },
    ]);
  });

  it('keeps when the person first became active, whichever of the two memberships it was', async () => {
    const guest = await signInAsGuest('guest');
    const account = await signInAsGuest('account');
    const trips = await sql<{ id: string }[]>`
      insert into trips (name, starts_on, ends_on, template, invite_token, created_by)
      values ('A', '2026-11-01', '2026-11-02', 'camp', 'joined-a', ${account.id}),
             ('B', '2026-11-01', '2026-11-02', 'camp', 'joined-b', ${account.id}),
             ('C', '2026-11-01', '2026-11-02', 'camp', 'joined-c', ${account.id})
      returning id`;
    const [a, b, c] = trips.map((t) => t.id);
    await sql`
      insert into trip_members (trip_id, user_id, role, status, display_name, joined_at) values
        (${a!}, ${guest.id}, 'member', 'active', 'guest', '2026-10-01T00:00Z'),
        (${a!}, ${account.id}, 'member', 'active', 'account', '2026-10-05T00:00Z'),
        (${b!}, ${guest.id}, 'member', 'pending', 'guest', '2026-10-01T00:00Z'),
        (${b!}, ${account.id}, 'member', 'active', 'account', '2026-10-05T00:00Z'),
        (${c!}, ${guest.id}, 'member', 'active', 'guest', '2026-10-05T00:00Z'),
        (${c!}, ${account.id}, 'member', 'pending', 'account', '2026-10-01T00:00Z')`;

    await mergeUser(db, guest.id, account.id);

    const joinedOn = async (tripId: string) =>
      (
        await sql<{ day: string }[]>`
          select to_char(joined_at at time zone 'UTC', 'YYYY-MM-DD') as day
          from trip_members where trip_id = ${tripId}`
      ).map((m) => m.day);
    expect(await joinedOn(a!)).toEqual(['2026-10-01']);
    expect(await joinedOn(b!)).toEqual(['2026-10-05']);
    expect(await joinedOn(c!)).toEqual(['2026-10-05']);
  });

  it('does not make the account organizer from a removed organizer membership', async () => {
    const guest = await signInAsGuest('guest');
    const account = await signInAsGuest('account');
    const [trip] = await sql<{ id: string }[]>`
      insert into trips (name, starts_on, ends_on, template, invite_token, created_by)
      values ('C', '2026-11-01', '2026-11-02', 'camp', 'token-c', ${guest.id}) returning id`;
    await sql`
      insert into trip_members (trip_id, user_id, role, status, display_name) values
        (${trip!.id}, ${guest.id}, 'organizer', 'removed', 'guest'),
        (${trip!.id}, ${account.id}, 'member', 'active', 'account')`;

    await mergeUser(db, guest.id, account.id);

    expect(
      await sql`select user_id, role, status from trip_members where trip_id = ${trip!.id}`,
    ).toEqual([{ user_id: account.id, role: 'member', status: 'active' }]);
  });

  it('adds up both users’ parts of a qty item, and keeps one claim on other items', async () => {
    const guest = await signInAsGuest('guest');
    const account = await signInAsGuest('account');
    const [trip] = await sql<{ id: string }[]>`
      insert into trips (name, starts_on, ends_on, template, invite_token, created_by)
      values ('D', '2026-11-01', '2026-11-02', 'camp', 'token-d', ${account.id}) returning id`;
    const item = async (kind: string, quantityNeeded: number) =>
      (
        await sql<{ id: string }[]>`
          insert into items (trip_id, list, category, position, name, kind, quantity_needed,
            created_by)
          values (${trip!.id}, 'bring', '', 0, ${kind}, ${kind}, ${quantityNeeded}, ${account.id})
          returning id`
      )[0]!.id;
    const [tents, towels] = [await item('qty', 5), await item('each', 1)];
    await sql`
      insert into claims (item_id, user_id, quantity) values
        (${tents}, ${guest.id}, 2), (${tents}, ${account.id}, 1),
        (${towels}, ${guest.id}, 1), (${towels}, ${account.id}, 1)`;

    await mergeUser(db, guest.id, account.id);

    expect(
      await sql`select item_id, user_id, quantity from claims
        where item_id in (${tents}, ${towels}) order by item_id = ${towels}`,
    ).toEqual([
      { item_id: tents, user_id: account.id, quantity: 3 },
      { item_id: towels, user_id: account.id, quantity: 1 },
    ]);
  });

  it('keeps one active shopping run per trip, with both users’ items in it', async () => {
    const guest = await signInAsGuest('guest');
    const account = await signInAsGuest('account');
    const [trip] = await sql<{ id: string }[]>`
      insert into trips (name, starts_on, ends_on, template, invite_token, created_by)
      values ('E', '2026-11-01', '2026-11-02', 'camp', 'token-e', ${account.id}) returning id`;
    const run = async (userId: string) =>
      (
        await sql<{ id: string }[]>`
          insert into shopping_runs (trip_id, shopper_id, status, active)
          values (${trip!.id}, ${userId}, 'active', true) returning id`
      )[0]!.id;
    const [guestRun, accountRun] = [await run(guest.id), await run(account.id)];
    const [item] = await sql<{ id: string }[]>`
      insert into items (trip_id, list, category, position, name, kind, created_by)
      values (${trip!.id}, 'buy', '', 0, 'ice', 'single', ${account.id}) returning id`;
    await sql`
      insert into claims (item_id, user_id, quantity, run_id)
      values (${item!.id}, ${guest.id}, 1, ${guestRun})`;

    await mergeUser(db, guest.id, account.id);

    expect(
      await sql`select id, shopper_id, status from shopping_runs
        where trip_id = ${trip!.id} order by status`,
    ).toEqual([
      { id: accountRun, shopper_id: account.id, status: 'active' },
      { id: guestRun, shopper_id: account.id, status: 'cancelled' },
    ]);
    expect(await sql`select user_id, run_id from claims where item_id = ${item!.id}`).toEqual([
      { user_id: account.id, run_id: accountRun },
    ]);
  });

  it('keeps the account’s photo, else takes the guest’s; returns the one left over', async () => {
    const photo = async (name: string, key: string | null) => {
      const user = await signInAsGuest(name);
      await sql`update profiles set avatar_key = ${key} where id = ${user.id}`;
      return user;
    };
    const keyOf = async (id: string) =>
      (await sql<{ k: string | null }[]>`select avatar_key k from profiles where id = ${id}`)[0]!.k;

    const [guest1, account1] = [await photo('g1', 'avatars/g1/a.jpg'), await photo('a1', null)];
    expect(await mergeUser(db, guest1.id, account1.id)).toBeUndefined();
    expect(await keyOf(account1.id)).toBe('avatars/g1/a.jpg');

    const [guest2, account2] = [
      await photo('g2', 'avatars/g2/a.jpg'),
      await photo('a2', 'avatars/a2/a.jpg'),
    ];
    expect(await mergeUser(db, guest2.id, account2.id)).toBe('avatars/g2/a.jpg');
    expect(await keyOf(account2.id)).toBe('avatars/a2/a.jpg');

    const [guest3, account3] = [await photo('g3', null), await photo('a3', 'avatars/a3/a.jpg')];
    expect(await mergeUser(db, guest3.id, account3.id)).toBeUndefined();
    expect(await keyOf(account3.id)).toBe('avatars/a3/a.jpg');
  });
});
