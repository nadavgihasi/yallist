import { testClient } from 'hono/testing';
import type { Sql } from 'postgres';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { DELETED_NAME, mergeUser } from '../dal/profiles';
import { createDb, type Db } from '../db/client';
import { migrate } from '../db/migrate';
import { createTestDatabase, DATABASE_URL, signInAsGuest, testApp, testReceipts } from '../test-db';

describe.skipIf(!DATABASE_URL)('DELETE /me', () => {
  let sql: Sql;
  let db: Db;
  let drop: () => Promise<void>;
  let app: ReturnType<typeof testApp>;
  let client: ReturnType<typeof testClient<ReturnType<typeof testApp>>>;
  const bucket = testReceipts();

  beforeAll(async () => {
    ({ sql, drop } = await createTestDatabase());
    await migrate(sql, { dsql: false });
    db = createDb(sql);
    app = testApp(db, undefined, undefined, bucket.store);
    client = testClient(app);
  });

  afterAll(() => drop());

  type Guest = Awaited<ReturnType<typeof signInAsGuest>>;
  const as = (user: Guest) => ({ headers: user.headers });
  const deleteMe = (user: Guest) => client.me.$delete({}, as(user));

  async function createTrip(user: Guest, requireApproval = false) {
    const res = await client.trips.$post(
      {
        json: {
          name: 'צפון',
          startsOn: '2026-11-05',
          endsOn: '2026-11-07',
          template: 'blank',
          requireApproval,
        },
      },
      as(user),
    );
    expect(res.status).toBe(201);
    return res.json();
  }
  const join = (user: Guest, token: string) =>
    client.invites[':token'].join.$post({ param: { token }, json: {} }, as(user));

  async function setPhoto(user: Guest) {
    const form = await (
      await client.me.avatar['upload-url'].$post(
        { json: { contentType: 'image/jpeg', size: 4 } },
        as(user),
      )
    ).json();
    const body = new FormData();
    for (const [name, value] of Object.entries(form.fields)) body.append(name, value);
    body.append('file', new Blob(['jpeg']));
    await bucket.routes.request(new URL(form.url).pathname, { method: 'POST', body });
    expect((await client.me.avatar.$post({ json: { key: form.key } }, as(user))).status).toBe(200);
    return form.key;
  }

  const rowCount = async (table: string, column: string, id: string) =>
    Number((await sql`select count(*) as n from ${sql(table)} where ${sql(column)} = ${id}`)[0]!.n);

  it('refuses while the user is in a trip, as organizer or member', async () => {
    const organizer = await signInAsGuest(app, 'דנה');
    const member = await signInAsGuest(app, 'רון');
    const data = await createTrip(organizer);
    expect((await join(member, data.inviteToken)).status).toBe(200);

    for (const user of [organizer, member]) {
      expect((await deleteMe(user)).status).toBe(409);
      expect((await client.me.$get({}, as(user))).status).toBe(200);
    }
  });

  it('deletes a user who was never in a trip, with their photo, feedback and sessions', async () => {
    const user = await signInAsGuest(app, 'דנה');
    const photo = await setPhoto(user);
    await sql`
      insert into feedback (user_id, title, body, app_version, platform, stage)
      values (${user.id}, 'idea', 'text', '1.0.0', 'web', 'test')`;

    expect((await deleteMe(user)).status).toBe(204);

    for (const [table, column] of [
      ['users', 'id'],
      ['profiles', 'id'],
      ['sessions', 'user_id'],
      ['accounts', 'user_id'],
      ['feedback', 'user_id'],
    ] as const) {
      expect(await rowCount(table, column, user.id)).toBe(0);
    }
    expect(await bucket.store.head(photo)).toBeUndefined();
    // Signed out everywhere.
    expect((await client.me.$get({}, as(user))).status).toBe(401);
  });

  it('can delete once they deleted their trip', async () => {
    const user = await signInAsGuest(app, 'דנה');
    const data = await createTrip(user);
    expect((await deleteMe(user)).status).toBe(409);
    const tripId = data.trip.id;
    expect((await client.trips[':tripId'].$delete({ param: { tripId } }, as(user))).status).toBe(
      204,
    );
    expect((await deleteMe(user)).status).toBe(204);
    expect(await rowCount('users', 'id', user.id)).toBe(0);
  });

  it('withdraws requests to join a trip', async () => {
    const organizer = await signInAsGuest(app, 'דנה');
    const user = await signInAsGuest(app, 'רון');
    const data = await createTrip(organizer, true);
    expect(await (await join(user, data.inviteToken)).json()).toMatchObject({ status: 'pending' });

    expect((await deleteMe(user)).status).toBe(204);
    expect(await rowCount('trip_members', 'user_id', user.id)).toBe(0);
    expect(await rowCount('users', 'id', user.id)).toBe(0);
  });

  it('keeps the history of a former member who asked to come back', async () => {
    const organizer = await signInAsGuest(app, 'דנה');
    const user = await signInAsGuest(app, 'רון');
    const data = await createTrip(organizer, true);
    const tripId = data.trip.id;
    await join(user, data.inviteToken);
    await client.trips[':tripId'].members[':userId'].approve.$post(
      { param: { tripId, userId: user.id } },
      as(organizer),
    );
    const res = await client.trips[':tripId'].expenses.$post(
      { param: { tripId }, json: { description: 'דלק', amountAgorot: 100, shares: [user.id] } },
      as(user),
    );
    expect(res.status).toBe(201);
    await client.trips[':tripId'].leave.$post({ param: { tripId } }, as(user));
    expect(await (await join(user, data.inviteToken)).json()).toMatchObject({ status: 'pending' });

    expect((await deleteMe(user)).status).toBe(204);

    const types = await sql`
      select type from activity where trip_id = ${tripId} and actor = ${user.id}`;
    expect(types.map((r) => r.type)).toContain('expense_added');
    expect(types.map((r) => r.type)).not.toContain('member_requested');

    expect(
      await sql`
        select status, removed_reason, display_name from trip_members where user_id = ${user.id}`,
    ).toEqual([{ status: 'removed', removed_reason: 'left', display_name: DELETED_NAME }]);
    const trip = await (
      await client.trips[':tripId'].$get({ param: { tripId } }, as(organizer))
    ).json();
    expect(trip.members).toContainEqual(
      expect.objectContaining({ userId: user.id, displayName: DELETED_NAME }),
    );
    const paid = await client.trips[':tripId'].payments.$post(
      { param: { tripId }, json: { fromUser: user.id, toUser: organizer.id, amountAgorot: 100 } },
      as(organizer),
    );
    expect(paid.status).toBe(201);
    const history = await (
      await client.trips[':tripId'].activity.$get(
        { param: { tripId }, query: { filter: 'money' } },
        as(organizer),
      )
    ).json();
    expect(history).toMatchObject({
      entries: [
        { kind: 'payment_added', fromUser: user.id, toUser: organizer.id },
        { kind: 'expense_added', actorId: user.id },
      ],
    });
  });

  it('keeps only the trip they were in before when withdrawing two requests', async () => {
    const organizer = await signInAsGuest(app, 'דנה');
    const user = await signInAsGuest(app, 'רון');
    const before = await createTrip(organizer, true);
    const never = await createTrip(organizer, true);
    const tripId = before.trip.id;
    await join(user, before.inviteToken);
    await client.trips[':tripId'].members[':userId'].approve.$post(
      { param: { tripId, userId: user.id } },
      as(organizer),
    );
    await client.trips[':tripId'].leave.$post({ param: { tripId } }, as(user));
    for (const { inviteToken } of [before, never]) {
      expect(await (await join(user, inviteToken)).json()).toMatchObject({ status: 'pending' });
    }

    expect((await deleteMe(user)).status).toBe(204);

    expect(
      await sql`
        select trip_id, status, removed_reason, display_name
        from trip_members where user_id = ${user.id}`,
    ).toEqual([
      { trip_id: tripId, status: 'removed', removed_reason: 'left', display_name: DELETED_NAME },
    ]);
    expect(
      await sql`select 1 from activity where actor = ${user.id} and type = 'member_requested'`,
    ).toHaveLength(0);
  });

  it('keeps a former member whose request to join came from a merged guest', async () => {
    const organizer = await signInAsGuest(app, 'דנה');
    const user = await signInAsGuest(app, 'רון');
    const guest = await signInAsGuest(app, 'רון');
    const data = await createTrip(organizer);
    const tripId = data.trip.id;
    await join(user, data.inviteToken);
    // Removed, not left: nothing says "member_left", but expenses may name them all the same.
    await client.trips[':tripId'].members[':userId'].$delete(
      { param: { tripId, userId: user.id } },
      as(organizer),
    );
    await sql`update trips set require_approval = true where id = ${tripId}`;
    expect(await (await join(guest, data.inviteToken)).json()).toMatchObject({ status: 'pending' });
    await mergeUser(db, guest.id, user.id);

    expect((await deleteMe(user)).status).toBe(204);
    expect(
      await sql`select status, display_name from trip_members where user_id = ${user.id}`,
    ).toEqual([{ status: 'removed', display_name: DELETED_NAME }]);
  });

  it.each(['shares', 'parts', 'payer'] as const)(
    'keeps a former member who did nothing but is named in an expense (%s)',
    async (named) => {
      const organizer = await signInAsGuest(app, 'דנה');
      const user = await signInAsGuest(app, 'רון');
      const guest = await signInAsGuest(app, 'רון');
      const data = await createTrip(organizer, true);
      const tripId = data.trip.id;
      const member = { param: { tripId, userId: user.id } };
      await join(user, data.inviteToken);
      await client.trips[':tripId'].members[':userId'].approve.$post(member, as(organizer));
      const added = await client.trips[':tripId'].expenses.$post(
        {
          param: { tripId },
          json: {
            description: 'דלק',
            amountAgorot: 100,
            paidBy: named === 'payer' ? user.id : organizer.id,
            shares: [named === 'shares' ? user.id : organizer.id],
            ...(named === 'parts' && {
              parts: [{ label: 'אלכוהול', amountAgorot: 40, shares: [user.id] }],
            }),
          },
        },
        as(organizer),
      );
      expect(added.status).toBe(201);
      await client.trips[':tripId'].members[':userId'].$delete(member, as(organizer));
      expect(await (await join(guest, data.inviteToken)).json()).toMatchObject({
        status: 'pending',
      });
      await mergeUser(db, guest.id, user.id);

      expect((await deleteMe(user)).status).toBe(204);
      expect(
        await sql`select status, display_name from trip_members where user_id = ${user.id}`,
      ).toEqual([{ status: 'removed', display_name: DELETED_NAME }]);
      const paid = await client.trips[':tripId'].payments.$post(
        { param: { tripId }, json: { fromUser: user.id, toUser: organizer.id, amountAgorot: 40 } },
        as(organizer),
      );
      expect(paid.status).toBe(201);
    },
  );

  it('does not wait for the trip, which an organizer answering the request holds', async () => {
    const organizer = await signInAsGuest(app, 'דנה');
    const user = await signInAsGuest(app, 'רון');
    const data = await createTrip(organizer);
    const tripId = data.trip.id;
    await join(user, data.inviteToken);
    await client.trips[':tripId'].leave.$post({ param: { tripId } }, as(user));
    await sql`update trips set require_approval = true where id = ${tripId}`;
    expect(await (await join(user, data.inviteToken)).json()).toMatchObject({ status: 'pending' });

    let deleting: ReturnType<typeof deleteMe> | undefined;
    const first = await sql.begin(async (tx) => {
      await tx`select 1 from trips where id = ${tripId} for update`;
      deleting = deleteMe(user);
      const waited = new Promise((resolve) => setTimeout(resolve, 2000, 'waited'));
      return Promise.race([deleting.then((res) => res.status), waited]);
    });
    await deleting;
    expect(first).toBe(204);
  });

  it('keeps what they did in a trip they were removed from, without their name', async () => {
    const organizer = await signInAsGuest(app, 'דנה');
    const user = await signInAsGuest(app, 'רון');
    await setPhoto(user);
    await client.me.$patch({ json: { paymentPhone: '0501234567' } }, as(user));
    const data = await createTrip(organizer);
    const tripId = data.trip.id;
    expect((await join(user, data.inviteToken)).status).toBe(200);
    const res = await client.trips[':tripId'].expenses.$post(
      {
        param: { tripId },
        json: { description: 'דלק', amountAgorot: 10000, shares: [user.id, organizer.id] },
      },
      as(user),
    );
    expect(res.status).toBe(201);
    expect(
      (
        await client.trips[':tripId'].members[':userId'].$delete(
          { param: { tripId, userId: user.id } },
          as(organizer),
        )
      ).status,
    ).toBe(200);

    expect((await deleteMe(user)).status).toBe(204);

    expect(await rowCount('expenses', 'paid_by', user.id)).toBe(1);
    expect(await sql`select display_name from trip_members where user_id = ${user.id}`).toEqual([
      { display_name: DELETED_NAME },
    ]);
    expect(
      await sql`select display_name, avatar_key, payment_phone from profiles where id = ${user.id}`,
    ).toEqual([{ display_name: DELETED_NAME, avatar_key: null, payment_phone: null }]);
    expect(await sql`select name, email, image from users where id = ${user.id}`).toEqual([
      { name: DELETED_NAME, email: `deleted-${user.id}@deleted.invalid`, image: null },
    ]);
    expect(await rowCount('sessions', 'user_id', user.id)).toBe(0);
    expect(await rowCount('accounts', 'user_id', user.id)).toBe(0);
    expect((await client.me.$get({}, as(user))).status).toBe(401);
  });

  it('needs a session', async () => {
    expect((await app.request('/me', { method: 'DELETE' })).status).toBe(401);
  });
});
