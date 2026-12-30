import { randomUUID } from 'node:crypto';

import {
  COVER_IDS,
  PERSON_NAME_MAX,
  templateFor,
  TEMPLATES,
  TRIP_NAME_MAX,
  type CoverId,
  type TemplateId,
} from '@yallist/domain';
import { testClient } from 'hono/testing';
import type { Sql } from 'postgres';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { mergeUser } from '../dal/profiles';
import { createDb, type Db } from '../db/client';
import { migrate } from '../db/migrate';
import { createTestDatabase, DATABASE_URL, signInAsGuest, testApp } from '../test-db';

describe.skipIf(!DATABASE_URL)('trips, invites, items and claims', () => {
  let sql: Sql;
  let drop: () => Promise<void>;
  let db: Db;
  let app: ReturnType<typeof testApp>;
  let client: ReturnType<typeof testClient<ReturnType<typeof testApp>>>;

  beforeAll(async () => {
    ({ sql, drop } = await createTestDatabase());
    await migrate(sql, { dsql: false });
    db = createDb(sql);
    app = testApp(db);
    client = testClient(app);
  });

  afterAll(() => drop());

  type Guest = Awaited<ReturnType<typeof signInAsGuest>>;
  const guest = (name: string) => signInAsGuest(app, name);
  const as = (user: Guest) => ({ headers: user.headers });

  async function createTrip(
    user: Guest,
    extra: {
      requireApproval?: boolean;
      template?: TemplateId;
      startsOn?: string;
      endsOn?: string;
      cover?: CoverId;
      meetupText?: string;
    } = {},
  ) {
    const res = await client.trips.$post(
      {
        json: {
          name: 'צפון',
          startsOn: '2026-11-05',
          endsOn: '2026-11-07',
          template: 'camp',
          ...extra,
        },
      },
      as(user),
    );
    expect(res.status).toBe(201);
    return res.json();
  }

  const detail = (user: Guest, tripId: string) =>
    client.trips[':tripId'].$get({ param: { tripId } }, as(user));
  const join = (user: Guest, token: string) =>
    client.invites[':token'].join.$post({ param: { token }, json: {} }, as(user));
  const claim = (user: Guest, tripId: string, itemId: string, quantity: number) =>
    client.trips[':tripId'].items[':itemId'].claim.$put(
      { param: { tripId, itemId }, json: { quantity } },
      as(user),
    );
  const activityTypes = async (tripId: string) =>
    (
      await sql<{ type: string }[]>`
        select type from activity where trip_id = ${tripId} order by created_at`
    ).map((r) => r.type);

  /** A trip with an organizer and one active member. */
  async function tripWithMember() {
    const organizer = await guest('organizer');
    const member = await guest('member');
    const data = await createTrip(organizer);
    expect((await join(member, data.inviteToken)).status).toBe(200);
    return { organizer, member, data };
  }

  describe('create and read', () => {
    it('creates a trip from its template with the creator as organizer', async () => {
      const dana = await guest('דנה');
      const data = await createTrip(dana);

      expect(data.trip).toMatchObject({
        name: 'צפון',
        template: 'camp',
        cover: 'camp',
        status: 'planning',
      });
      expect(data.inviteToken).toMatch(/^[\w-]{22}$/);
      expect(data.members).toEqual([
        expect.objectContaining({ userId: dana.id, role: 'organizer', status: 'active' }),
      ]);
      const camp = templateFor('camp', data.trip.startsOn);
      expect(data.items).toHaveLength(camp.length);
      // The template's categories, in order, each holding its items.
      const names = (list: string) =>
        data.categories.filter((cat) => cat.list === list).map((cat) => cat.name);
      const templateNames = (list: string) => [
        ...new Set(camp.filter((t) => t.list === list).map((t) => t.category)),
      ];
      expect(names('bring')).toEqual(templateNames('bring'));
      expect(names('buy')).toEqual(templateNames('buy'));
      const first = data.categories[0]!;
      expect(data.items.filter((i) => i.categoryId === first.id).map((i) => i.name)).toEqual(
        camp.filter((t) => t.category === first.name).map((t) => t.name),
      );
      expect(await activityTypes(data.trip.id)).toEqual(['trip_created']);
    });

    // `blank` seeds nothing.
    it.each(
      (Object.keys(TEMPLATES) as TemplateId[]).flatMap((template) => [
        [template, '2027-01-15'] as const,
        [template, '2027-07-15'] as const,
      ]),
    )(
      "seeds the %s template's items for %s, list by list in template order, with their fields",
      async (template, day) => {
        const { trip } = await createTrip(await guest('seed'), {
          template,
          startsOn: day,
          endsOn: day,
        });

        const rows = await sql`
          select i.list, i.position, c.name as category, i.name, i.kind,
            i.quantity_needed as "quantityNeeded", i.unit, i.display_qty as "displayQty",
            i.note, i.category as "legacyCategory"
          from items i left join trip_categories c on c.id = i.category_id
          where i.trip_id = ${trip.id} order by i.list, i.position`;
        const expected = (['bring', 'buy'] as const).flatMap((list) =>
          templateFor(template, day)
            .filter((t) => t.list === list)
            .map((t, position) => ({
              list,
              position,
              category: t.category,
              name: t.name,
              kind: t.kind,
              quantityNeeded: t.quantityNeeded,
              unit: t.unit ?? null,
              displayQty: t.displayQty ?? null,
              note: null,
              legacyCategory: '',
            })),
        );
        expect(rows).toEqual(expected);
      },
    );

    it('lists my trips with item counts and what I took', async () => {
      const { organizer, member, data } = await tripWithMember();
      const single = data.items.find((i) => i.kind === 'single')!;
      expect((await claim(member, data.trip.id, single.id, 1)).status).toBe(200);
      // Everyone brings their own: mine to tick, but no part of what the group still misses.
      const each = data.items.find((i) => i.kind === 'each')!;
      expect((await claim(member, data.trip.id, each.id, 1)).status).toBe(200);
      const shared = data.items.filter((i) => i.kind !== 'each');

      const res = await client.trips.$get({}, as(member));
      expect(res.status).toBe(200);
      const { trips } = await res.json();
      expect(trips).toEqual([
        expect.objectContaining({
          itemCount: data.items.length,
          doneCount: 1,
          glance: {
            shared: shared.length,
            missing: shared.length - 1,
            mine: 1,
            missingNames: shared
              .filter((i) => i.id !== single.id)
              .slice(0, 3)
              .map((i) => i.name),
          },
          mine: expect.arrayContaining([single.name, each.name]),
          missingNames: data.items
            .filter((i) => i.id !== single.id)
            .slice(0, 3)
            .map((i) => i.name),
        }),
      ]);
      expect(trips[0]!.members.map((m) => m.userId)).toEqual([organizer.id, member.id]);
    });

    it('hides a trip from non-members and pending members', async () => {
      const organizer = await guest('organizer');
      const data = await createTrip(organizer, { requireApproval: true });
      const stranger = await guest('stranger');
      const pending = await guest('pending');
      expect(await (await join(pending, data.inviteToken)).json()).toMatchObject({
        status: 'pending',
      });

      expect((await detail(stranger, data.trip.id)).status).toBe(404);
      expect((await detail(pending, data.trip.id)).status).toBe(404);
      expect((await client.trips.$get({}, as(pending))).status).toBe(200);
      expect((await (await client.trips.$get({}, as(pending))).json()).trips).toEqual([]);
      const anonymous = await app.request(`/trips/${data.trip.id}`);
      expect(anonymous.status).toBe(401);
    });

    it('lets only organizers change the trip', async () => {
      const { organizer, member, data } = await tripWithMember();
      const tripId = data.trip.id;
      const patch = (user: Guest, json: { name?: string; endsOn?: string }) =>
        client.trips[':tripId'].$patch({ param: { tripId }, json }, as(user));

      expect((await patch(member, { name: 'x' })).status).toBe(403);
      expect((await patch(organizer, { endsOn: '2026-11-01' })).status).toBe(400);
      const res = await patch(organizer, { name: 'דרום' });
      expect(res.status).toBe(200);
      expect(await res.json()).toMatchObject({ name: 'דרום', endsOn: '2026-11-07' });
    });

    it('takes a trip name up to the limit, when creating and when renaming', async () => {
      const organizer = await guest('organizer');
      const longest = 'x'.repeat(TRIP_NAME_MAX);
      const create = (name: string) =>
        client.trips.$post(
          { json: { name, startsOn: '2026-11-05', endsOn: '2026-11-07', template: 'camp' } },
          as(organizer),
        );
      expect((await create(`${longest}x`)).status).toBe(400);
      const created = await create(longest);
      expect(created.status).toBe(201);
      const tripId = (await created.json()).trip.id;

      const rename = (name: string) =>
        client.trips[':tripId'].$patch({ param: { tripId }, json: { name } }, as(organizer));
      expect((await rename(`${longest}x`)).status).toBe(400);
      expect((await rename(longest)).status).toBe(200);
    });

    it("covers a trip with its template's cover unless one is picked", async () => {
      const dana = await guest('דנה');
      expect((await createTrip(dana, { template: 'grill' })).trip.cover).toBe('picnic');
      expect((await createTrip(dana, { template: 'blank' })).trip.cover).toBe('trail');
      const picked = await createTrip(dana, { template: 'camp', cover: 'desert' });
      expect(picked.trip.cover).toBe('desert');
      expect((await (await detail(dana, picked.trip.id)).json()).trip.cover).toBe('desert');
    });

    it('changes the cover, and only to one of the covers', async () => {
      const { organizer, member, data } = await tripWithMember();
      const tripId = data.trip.id;
      const patch = (user: Guest, cover: string) =>
        client.trips[':tripId'].$patch(
          { param: { tripId }, json: { cover: cover as CoverId } },
          as(user),
        );

      expect((await patch(member, 'city')).status).toBe(403);
      expect((await patch(organizer, 'mars')).status).toBe(400);
      const res = await patch(organizer, 'city');
      expect(res.status).toBe(200);
      expect(await res.json()).toMatchObject({ cover: 'city', template: 'camp' });
      const { trips } = await (await client.trips.$get({}, as(member))).json();
      expect(trips[0]!.trip.cover).toBe('city');

      const bad = await client.trips.$post(
        {
          json: {
            name: 'x',
            startsOn: '2026-11-05',
            endsOn: '2026-11-05',
            template: 'camp',
            cover: 'mars' as CoverId,
          },
        },
        as(organizer),
      );
      expect(bad.status).toBe(400);
    });

    it('saves every cover, the newer ones included', async () => {
      const { organizer, data } = await tripWithMember();
      for (const cover of COVER_IDS) {
        const res = await client.trips[':tripId'].$patch(
          { param: { tripId: data.trip.id }, json: { cover } },
          as(organizer),
        );
        expect(res.status).toBe(200);
        expect(await res.json()).toMatchObject({ cover });
      }
    });

    it('takes the meetup place with the new trip: a place or an allowed link', async () => {
      const organizer = await guest('organizer');
      const { trip } = await createTrip(organizer, { meetupText: '  חניון עין גדי  ' });
      expect(trip.meetupText).toBe('חניון עין גדי');
      const got = await client.trips[':tripId'].$get({ param: { tripId: trip.id } }, as(organizer));
      expect(await got.json()).toMatchObject({ trip: { meetupText: 'חניון עין גדי' } });
      expect(await activityTypes(trip.id)).toEqual(['trip_created']);

      const link = 'https://maps.app.goo.gl/AbC123';
      expect((await createTrip(organizer, { meetupText: link })).trip.meetupText).toBe(link);
      expect((await createTrip(organizer)).trip.meetupText).toBeUndefined();

      for (const meetupText of ['https://example.com/place', '  ', 'x'.repeat(301), null]) {
        const res = await app.request('/trips', {
          method: 'POST',
          headers: { ...organizer.headers, 'content-type': 'application/json' },
          body: JSON.stringify({
            name: 'צפון',
            startsOn: '2026-11-05',
            endsOn: '2026-11-07',
            template: 'camp',
            meetupText,
          }),
        });
        expect(res.status).toBe(400);
      }
    });

    it('sets the meetup place, its point and the photo album: organizers only, allowed links only', async () => {
      const { organizer, member, data } = await tripWithMember();
      const tripId = data.trip.id;
      type Links = {
        meetupText?: string | null;
        meetupPoint?: { lat: number; lng: number } | null;
        albumUrl?: string | null;
      };
      const patch = (user: Guest, json: Links) =>
        client.trips[':tripId'].$patch({ param: { tripId }, json }, as(user));
      const album = 'https://photos.app.goo.gl/AbC123';

      expect((await patch(member, { meetupText: 'חניון עין גדי' })).status).toBe(403);
      for (const meetupText of [
        'https://example.com/place',
        'http://waze.com/ul?q=x',
        '  ',
        'x'.repeat(301),
      ]) {
        expect((await patch(organizer, { meetupText })).status).toBe(400);
      }
      for (const albumUrl of [
        'http://photos.app.goo.gl/AbC123',
        'https://photos.google.com.evil.example/x',
        'https://drive.google.com/x',
        `${album}/${'x'.repeat(300)}`,
      ]) {
        expect((await patch(organizer, { albumUrl })).status).toBe(400);
      }
      for (const meetupPoint of [
        { lat: 91, lng: 35 },
        { lat: 31, lng: -181 },
        { lat: 31, lng: 35, zoom: 3 } as { lat: number; lng: number },
      ]) {
        expect((await patch(organizer, { meetupPoint })).status).toBe(400);
      }

      const res = await patch(organizer, { meetupText: ' חניון עין גדי ', albumUrl: album });
      expect(res.status).toBe(200);
      expect(await res.json()).toMatchObject({ meetupText: 'חניון עין גדי', albumUrl: album });
      const link = 'https://maps.app.goo.gl/AbC123';
      expect((await patch(organizer, { meetupText: link })).status).toBe(200);
      const meetupPoint = { lat: 31.461823, lng: 35.3881 };
      expect((await patch(organizer, { meetupPoint })).status).toBe(200);
      // Every member sees them.
      expect((await (await detail(member, tripId)).json()).trip).toMatchObject({
        meetupText: link,
        meetupPoint,
        albumUrl: album,
      });
      expect(await activityTypes(tripId)).toContain('trip_updated');

      const cleared = { meetupText: null, meetupPoint: null, albumUrl: null };
      expect((await patch(organizer, cleared)).status).toBe(200);
      const { trip } = await (await detail(member, tripId)).json();
      expect(trip.meetupText).toBeUndefined();
      expect(trip.meetupPoint).toBeUndefined();
      expect(trip.albumUrl).toBeUndefined();
    });
  });

  describe('the hour to meet', () => {
    it('is set and cleared by organizers, seen by all, and left alone by a change without it', async () => {
      const { organizer, member, data } = await tripWithMember();
      const tripId = data.trip.id;
      expect(data.trip.meetupTime).toBeNull();
      type Changes = {
        meetupTime?: string | null;
        meetupText?: string | null;
        startsOn?: string;
        endsOn?: string;
      };
      const patch = (user: Guest, json: Changes) =>
        client.trips[':tripId'].$patch({ param: { tripId }, json }, as(user));
      const seen = async () => (await (await detail(member, tripId)).json()).trip.meetupTime;

      expect((await patch(member, { meetupTime: '08:30' })).status).toBe(403);
      for (const meetupTime of ['8:30', '24:00', '08:60', '08:30:00', '', 'בבוקר']) {
        expect((await patch(organizer, { meetupTime })).status).toBe(400);
      }
      expect(await seen()).toBeNull();

      // Without a place.
      const res = await patch(organizer, { meetupTime: '08:30' });
      expect(await res.json()).toMatchObject({ meetupTime: '08:30' });
      expect(await seen()).toBe('08:30');

      // As an app from before the hour sends a place, or no place, or other dates.
      await patch(organizer, { meetupText: 'Ein Gedi' });
      await patch(organizer, { meetupText: null });
      await patch(organizer, { startsOn: '2027-03-04', endsOn: '2027-03-05' });
      expect(await seen()).toBe('08:30');

      expect((await patch(organizer, { meetupTime: null })).status).toBe(200);
      expect(await seen()).toBeNull();
    });
  });

  describe('where the group sleeps', () => {
    const none = { place: null, checkIn: null, checkOut: null, note: null };

    it('is written by organizers, a field at a time, and seen by members only', async () => {
      const { organizer, member, data } = await tripWithMember();
      const tripId = data.trip.id;
      expect(data.trip.stay).toEqual(none);
      type Changes = { stay?: Partial<Record<keyof typeof none, string | null>>; name?: string };
      const patch = (user: Guest, json: Changes) =>
        client.trips[':tripId'].$patch({ param: { tripId }, json }, as(user));
      const seen = async () => (await (await detail(member, tripId)).json()).trip.stay;

      const note = 'הזמנה 4417\nקוד לשער 2580';
      expect((await patch(member, { stay: { note } })).status).toBe(403);
      for (const stay of [
        { checkIn: '15' },
        { checkOut: '25:00' },
        { place: 'https://evil.example/x' },
        { place: ' ' },
        { note: 'x'.repeat(501) },
      ]) {
        expect((await patch(organizer, { stay })).status).toBe(400);
      }
      expect(await seen()).toEqual(none);

      await patch(organizer, { stay: { place: 'צימר בגליל', checkIn: '15:00' } });
      await patch(organizer, { stay: { checkOut: '11:00', note: ` ${note} ` } });
      const all = { place: 'צימר בגליל', checkIn: '15:00', checkOut: '11:00', note };
      expect(await seen()).toEqual(all);

      // As an app from before it changes the trip.
      await patch(organizer, { name: 'סוף שבוע' });
      await patch(organizer, { stay: {} });
      expect(await seen()).toEqual(all);

      // Neither the log nor the invite page, which anyone with the link can open, has any of it.
      const logged = await sql`select payload from activity where trip_id = ${tripId}`;
      const [row] = await sql`select invite_token from trips where id = ${tripId}`;
      const token = row!.invite_token as string;
      const invite = await client.invites[':token'].$get({ param: { token } });
      expect(invite.status).toBe(200);
      const open = JSON.stringify(logged) + (await invite.text());
      for (const secret of ['2580', '4417', 'צימר בגליל', '15:00']) {
        expect(open).not.toContain(secret);
      }

      await patch(organizer, { stay: { place: null, note: '  ' } });
      expect(await seen()).toEqual({ ...none, checkIn: '15:00', checkOut: '11:00' });
    });
  });

  describe('splitting by people', () => {
    it('is off on a new trip and on a row from before the column', async () => {
      const { organizer, data } = await tripWithMember();
      expect(data.trip.splitByPeople).toBe(false);
      const [row] = await sql`
        select split_by_people from trips where id = ${data.trip.id}`;
      expect(row!.split_by_people).toBeNull();
      const read = await (await detail(organizer, data.trip.id)).json();
      expect(read.trip.splitByPeople).toBe(false);
    });

    it('is turned on and off by organizers only, also after the trip ended', async () => {
      const { organizer, member, data } = await tripWithMember();
      const tripId = data.trip.id;
      const patch = (user: Guest, json: { splitByPeople?: boolean; status?: 'ended' }) =>
        client.trips[':tripId'].$patch({ param: { tripId }, json }, as(user));
      const read = async (user: Guest) =>
        (await (await detail(user, tripId)).json()).trip.splitByPeople;
      const updates = async () =>
        (
          await sql<{ payload: Record<string, unknown> }[]>`
            select payload from activity
            where trip_id = ${tripId} and type = 'trip_updated' order by created_at`
        ).map((r) => r.payload);

      expect((await patch(member, { splitByPeople: true })).status).toBe(403);
      expect(await read(organizer)).toBe(false);
      expect(await updates()).toEqual([]);

      const on = await patch(organizer, { splitByPeople: true });
      expect((await on.json()).splitByPeople).toBe(true);
      expect(await read(organizer)).toBe(true);
      expect(await read(member)).toBe(true);
      await patch(organizer, { status: 'ended' });
      const off = await patch(organizer, { splitByPeople: false });
      expect(off.status).toBe(200);
      expect(await read(member)).toBe(false);
      expect((await patch(organizer, { splitByPeople: true })).status).toBe(200);
      expect(await read(member)).toBe(true);

      expect(await updates()).toEqual([
        { fields: ['splitByPeople'], splitByPeople: true },
        { fields: ['status'] },
        { fields: ['splitByPeople'], splitByPeople: false },
        { fields: ['splitByPeople'], splitByPeople: true },
      ]);
    });
  });

  describe('invites', () => {
    it('previews a trip by token without signing in, showing only the basics', async () => {
      const { data } = await tripWithMember();
      const res = await client.invites[':token'].$get({ param: { token: data.inviteToken } });
      expect(res.status).toBe(200);
      const preview = await res.json();
      expect(Object.keys(preview).sort()).toEqual([
        'cover',
        'endsOn',
        'memberCount',
        'members',
        'missingCount',
        'missingItems',
        'name',
        'peopleCount',
        'picks',
        'startsOn',
      ]);
      // The camp list has items everyone brings for themselves, which nobody else can cover.
      const shared = data.items.filter((i) => i.kind !== 'each');
      expect(shared.length).toBeLessThan(data.items.length);
      expect(preview).toMatchObject({
        cover: 'camp',
        memberCount: 2,
        missingCount: shared.length,
      });
      expect(preview.missingItems).toEqual(shared.slice(0, 6).map((i) => i.name));
      // Of what can be picked: the same six, and nothing about who holds what.
      expect(preview.picks).toEqual(
        shared
          .slice(0, 6)
          .map(({ id, name, list, quantityNeeded }) => ({ id, name, list, left: quantityNeeded })),
      );
    });

    it('offers a guest only what the claims request would give', async () => {
      const organizer = await guest('organizer');
      const data = await createTrip(organizer, { template: 'blank' });
      const tripId = data.trip.id;
      const add = async (
        name: string,
        list: 'bring' | 'buy',
        kind: 'single' | 'qty' | 'each' = 'single',
      ) => {
        const res = await client.trips[':tripId'].items.$post(
          {
            param: { tripId },
            json: { name, list, kind, ...(kind === 'qty' && { quantityNeeded: 5 }) },
          },
          as(organizer),
        );
        return (await res.json()).id;
      };
      const claim = async (itemId: string, quantity: number) =>
        expect(
          (
            await client.trips[':tripId'].items[':itemId'].claim.$put(
              { param: { tripId, itemId }, json: { quantity } },
              as(organizer),
            )
          ).status,
        ).toBe(200);
      const preview = async () =>
        (await client.invites[':token'].$get({ param: { token: data.inviteToken } })).json();

      const chairs = await add('chairs', 'bring', 'qty');
      const tent = await add('tent', 'bring');
      await add('bag', 'bring', 'each');
      const water = await add('water', 'buy', 'qty');
      for (const n of [1, 2, 3, 4]) await add(`thing ${n}`, 'bring');
      await claim(chairs, 2);
      await claim(tent, 1);
      const before = await preview();
      expect(before.picks.find((p) => p.id === chairs)?.left).toBe(3);
      expect(before.picks.map((p) => p.name)).toEqual(before.missingItems);
      expect(before.picks.map((p) => p.name)).not.toContain('tent');
      expect(before.picks.map((p) => p.name)).not.toContain('bag');

      // Partly in a run: still missing, and nothing takes its place.
      await claim(water, 2);
      const run = await client.trips[':tripId'].runs.$post(
        { param: { tripId }, json: { itemIds: [water] } },
        as(organizer),
      );
      expect(run.status).toBe(200);
      await sql`update claims set quantity = 2 where item_id = ${water}`;
      const during = await preview();
      expect(during.missingItems).toContain('water');
      expect(during.picks.map((p) => p.name)).toEqual(
        during.missingItems.filter((n) => n !== 'water'),
      );

      await client.trips[':tripId'].$patch(
        { param: { tripId }, json: { requireApproval: true } },
        as(organizer),
      );
      const closed = await preview();
      expect(closed.picks).toEqual([]);
      expect(closed.missingItems).toEqual(during.missingItems);
    });

    it("names who's in to anyone with the link: display names and colors, nothing else", async () => {
      const organizer = await guest('organizer');
      const data = await createTrip(organizer, { requireApproval: true });
      const [member, waiting, removed, left] = [
        await guest('member'),
        await guest('waiting'),
        await guest('removed'),
        await guest('left'),
      ];
      for (const user of [member, waiting, removed, left]) await join(user, data.inviteToken);
      const tripId = data.trip.id;
      const decide = (user: Guest, action: 'approve' | 'decline') =>
        client.trips[':tripId'].members[':userId'][action].$post(
          { param: { tripId, userId: user.id } },
          as(organizer),
        );
      expect((await decide(member, 'approve')).status).toBe(200);
      expect((await decide(removed, 'decline')).status).toBe(200);
      // Was in, then left.
      expect((await decide(left, 'approve')).status).toBe(200);
      expect(
        (await client.trips[':tripId'].leave.$post({ param: { tripId } }, as(left))).status,
      ).toBe(200);

      const res = await client.invites[':token'].$get({ param: { token: data.inviteToken } });
      const { members, memberCount } = await res.json();
      // Active members only, in joining order; not who is waiting, was turned away or left.
      expect(members.map((m) => m.name)).toEqual(['organizer', 'member']);
      expect(memberCount).toBe(2);
      for (const m of members) {
        expect(Object.keys(m).sort()).toEqual(['color', 'name']);
        expect(m.color).toMatch(/^#/);
      }
    });

    it('names at most 8 members, and counts them all', async () => {
      const organizer = await guest('organizer');
      const data = await createTrip(organizer);
      for (let i = 1; i <= 9; i++) await join(await guest(`m${i}`), data.inviteToken);
      const res = await client.invites[':token'].$get({ param: { token: data.inviteToken } });
      const { members, memberCount } = await res.json();
      expect(members).toHaveLength(8);
      expect(memberCount).toBe(10);
    });

    it('counts who comes without the app, on the invite and on my list of trips', async () => {
      const { member, data } = await tripWithMember();
      const tripId = data.trip.id;
      const res = await client.trips[':tripId'].rides.companions.$put(
        { param: { tripId }, json: { count: 3 } },
        as(member),
      );
      expect(res.status).toBe(200);
      const preview = await client.invites[':token'].$get({ param: { token: data.inviteToken } });
      expect(await preview.json()).toMatchObject({ memberCount: 2, peopleCount: 5 });
      const mine = await (await client.trips.$get({}, as(member))).json();
      expect(mine.trips.map((t) => t.peopleCount)).toEqual([5]);
    });

    it("tells a signed-in caller their own membership, and a stranger nobody's", async () => {
      const organizer = await guest('organizer');
      const data = await createTrip(organizer, { requireApproval: true });
      const [waiting, stranger, declined] = [
        await guest('waiting'),
        await guest('stranger'),
        await guest('declined'),
      ];
      await join(waiting, data.inviteToken);
      await join(declined, data.inviteToken);
      const decline = client.trips[':tripId'].members[':userId'].decline.$post(
        { param: { tripId: data.trip.id, userId: declined.id } },
        as(organizer),
      );
      expect((await decline).status).toBe(200);

      const membership = async (user?: Guest) => {
        const res = await client.invites[':token'].$get(
          { param: { token: data.inviteToken } },
          user && as(user),
        );
        return (await res.json()).membership;
      };
      const tripId = data.trip.id;
      expect(await membership(organizer)).toEqual({ status: 'active', tripId });
      expect(await membership(waiting)).toEqual({ status: 'pending', tripId });
      expect(await membership(stranger)).toEqual({ status: 'none' });
      expect(await membership(declined)).toEqual({ status: 'none' });
      expect(await membership()).toBeUndefined();
    });

    it('joins once, however many times the link is opened', async () => {
      const { member, data } = await tripWithMember();
      const again = await join(member, data.inviteToken);
      expect(await again.json()).toEqual({ tripId: data.trip.id, status: 'active' });
      const members = await (await detail(member, data.trip.id)).json();
      expect(members.members).toHaveLength(2);
      expect(await activityTypes(data.trip.id)).toEqual(['trip_created', 'member_joined']);
    });

    it('takes a joining name up to the limit', async () => {
      const data = await createTrip(await guest('organizer'));
      const member = await guest('member');
      const joinAs = (displayName: string) =>
        client.invites[':token'].join.$post(
          { param: { token: data.inviteToken }, json: { displayName } },
          as(member),
        );
      expect((await joinAs('x'.repeat(PERSON_NAME_MAX + 1))).status).toBe(400);
      expect((await joinAs('x'.repeat(PERSON_NAME_MAX))).status).toBe(200);
    });

    it('rejects a rotated token, and only organizers rotate', async () => {
      const { organizer, member, data } = await tripWithMember();
      const rotate = (user: Guest) =>
        client.trips[':tripId'].invite.rotate.$post({ param: { tripId: data.trip.id } }, as(user));
      expect((await rotate(member)).status).toBe(403);

      const res = await rotate(organizer);
      expect(res.status).toBe(200);
      const { inviteToken } = await res.json();
      expect(inviteToken).not.toBe(data.inviteToken);

      const late = await guest('late');
      const old = data.inviteToken;
      expect((await client.invites[':token'].$get({ param: { token: old } })).status).toBe(404);
      expect((await join(late, old)).status).toBe(404);
      expect((await join(late, inviteToken)).status).toBe(200);
    });
  });

  describe('members', () => {
    const memberPath = (tripId: string, userId: string) => ({ param: { tripId, userId } });

    it('approves and declines join requests', async () => {
      const organizer = await guest('organizer');
      const data = await createTrip(organizer, { requireApproval: true });
      const [yes, no] = [await guest('yes'), await guest('no')];
      await join(yes, data.inviteToken);
      await join(no, data.inviteToken);
      const members = client.trips[':tripId'].members[':userId'];
      const joinedAt = async () =>
        (await (await detail(organizer, data.trip.id)).json()).members.find(
          (m) => m.userId === yes.id,
        )?.joinedAt ?? '';
      const askedAt = await joinedAt();

      expect((await members.approve.$post(memberPath(data.trip.id, yes.id), as(yes))).status).toBe(
        404,
      );
      expect(
        (await members.approve.$post(memberPath(data.trip.id, yes.id), as(organizer))).status,
      ).toBe(200);
      expect(
        (await members.decline.$post(memberPath(data.trip.id, no.id), as(organizer))).status,
      ).toBe(200);

      // They joined when they were let in, not when they asked.
      expect(Date.parse(await joinedAt())).toBeGreaterThan(Date.parse(askedAt));
      expect((await detail(yes, data.trip.id)).status).toBe(200);
      expect((await detail(no, data.trip.id)).status).toBe(404);
      expect((await join(no, data.inviteToken)).status).toBe(403);
    });

    it('never removes or demotes the last organizer', async () => {
      const { organizer, member, data } = await tripWithMember();
      const tripId = data.trip.id;
      const members = client.trips[':tripId'].members[':userId'];
      const setRole = (userId: string, role: 'organizer' | 'member') =>
        members.role.$put({ ...memberPath(tripId, userId), json: { role } }, as(organizer));

      expect((await members.$delete(memberPath(tripId, organizer.id), as(organizer))).status).toBe(
        409,
      );
      expect((await setRole(organizer.id, 'member')).status).toBe(409);

      expect((await setRole(member.id, 'organizer')).status).toBe(200);
      expect((await setRole(organizer.id, 'member')).status).toBe(200);
      // The organizer stepped down, so they can't manage members any more.
      expect((await setRole(member.id, 'member')).status).toBe(403);
    });

    it('drops the claims of a removed member', async () => {
      const { organizer, member, data } = await tripWithMember();
      const item = data.items.find((i) => i.kind === 'single')!;
      await claim(member, data.trip.id, item.id, 1);

      const res = await client.trips[':tripId'].members[':userId'].$delete(
        memberPath(data.trip.id, member.id),
        as(organizer),
      );
      expect(res.status).toBe(200);
      const after = await (await detail(organizer, data.trip.id)).json();
      expect(after.claims).toEqual([]);
      expect((await detail(member, data.trip.id)).status).toBe(404);
      expect((await claim(member, data.trip.id, item.id, 1)).status).toBe(404);
    });

    it('lets a member leave, dropping their claims; not the last organizer', async () => {
      const { organizer, member, data } = await tripWithMember();
      const tripId = data.trip.id;
      const leave = (user: Guest) =>
        client.trips[':tripId'].leave.$post({ param: { tripId } }, as(user));
      const item = data.items.find((i) => i.kind === 'single')!;
      await claim(member, tripId, item.id, 1);

      expect((await leave(organizer)).status).toBe(409);
      const res = await leave(member);
      expect(res.status).toBe(200);
      expect(await res.json()).toEqual({ userId: member.id, status: 'removed' });
      expect((await detail(member, tripId)).status).toBe(404);
      expect((await (await client.trips.$get({}, as(member))).json()).trips).toEqual([]);
      const after = await (await detail(organizer, tripId)).json();
      expect(after.claims).toEqual([]);
      expect(after.members.find((m) => m.userId === member.id)?.status).toBe('removed');
      expect(await activityTypes(tripId)).toContain('member_left');
      // Gone already.
      expect((await leave(member)).status).toBe(404);
    });

    it('lets a member who left join again from the link; not one who was removed', async () => {
      const { organizer, member, data } = await tripWithMember();
      const tripId = data.trip.id;
      const removed = await guest('removed');
      await join(removed, data.inviteToken);
      await client.trips[':tripId'].members[':userId'].$delete(
        memberPath(tripId, removed.id),
        as(organizer),
      );
      await client.trips[':tripId'].leave.$post({ param: { tripId } }, as(member));

      const again = await join(member, data.inviteToken);
      expect(again.status).toBe(200);
      expect(await again.json()).toEqual({ tripId, status: 'active' });
      expect((await detail(member, tripId)).status).toBe(200);
      expect((await join(removed, data.inviteToken)).status).toBe(403);

      // Removed after coming back: the link no longer lets them in.
      await client.trips[':tripId'].members[':userId'].$delete(
        memberPath(tripId, member.id),
        as(organizer),
      );
      expect((await join(member, data.inviteToken)).status).toBe(403);
    });

    // A guest who links an account becomes the account's user (mergeUser): the log still names
    // the guest in who was removed, so the reason they're out must not be read from it.
    it('keeps a removed member out after they link an account', async () => {
      const { organizer, member, data } = await tripWithMember();
      const tripId = data.trip.id;
      await client.trips[':tripId'].leave.$post({ param: { tripId } }, as(member));
      expect((await join(member, data.inviteToken)).status).toBe(200);
      await client.trips[':tripId'].members[':userId'].$delete(
        memberPath(tripId, member.id),
        as(organizer),
      );
      const account = await guest('account');

      await mergeUser(db, member.id, account.id);

      expect((await join(account, data.inviteToken)).status).toBe(403);
      expect((await detail(account, tripId)).status).toBe(404);
    });

    const reasonOf = async (tripId: string, userId: string) =>
      (
        await sql<{ status: string; reason: string | null }[]>`
          select status, removed_reason as reason from trip_members
          where trip_id = ${tripId} and user_id = ${userId}`
      )[0];

    it('records how a member got out, and clears it when they are back', async () => {
      const organizer = await guest('organizer');
      const data = await createTrip(organizer, { requireApproval: true });
      const tripId = data.trip.id;
      const [left, removed, declined] = [
        await guest('left'),
        await guest('removed'),
        await guest('declined'),
      ];
      for (const user of [left, removed, declined]) await join(user, data.inviteToken);
      const members = client.trips[':tripId'].members[':userId'];
      for (const user of [left, removed])
        await members.approve.$post(memberPath(tripId, user.id), as(organizer));
      await members.decline.$post(memberPath(tripId, declined.id), as(organizer));
      await members.$delete(memberPath(tripId, removed.id), as(organizer));
      await client.trips[':tripId'].leave.$post({ param: { tripId } }, as(left));

      expect(await reasonOf(tripId, left.id)).toEqual({ status: 'removed', reason: 'left' });
      expect(await reasonOf(tripId, removed.id)).toEqual({ status: 'removed', reason: 'removed' });
      expect(await reasonOf(tripId, declined.id)).toEqual({
        status: 'removed',
        reason: 'declined',
      });
      expect((await join(removed, data.inviteToken)).status).toBe(403);
      expect((await join(declined, data.inviteToken)).status).toBe(403);
      // Asks again, then is let in: no reason on a pending or active member.
      expect(await (await join(left, data.inviteToken)).json()).toEqual({
        tripId,
        status: 'pending',
      });
      expect(await reasonOf(tripId, left.id)).toEqual({ status: 'pending', reason: null });
      await members.approve.$post(memberPath(tripId, left.id), as(organizer));
      expect(await reasonOf(tripId, left.id)).toEqual({ status: 'active', reason: null });
    });

    it('reads the log for members removed before the reason was recorded', async () => {
      const { organizer, member, data } = await tripWithMember();
      const tripId = data.trip.id;
      const removed = await guest('removed');
      await join(removed, data.inviteToken);
      await client.trips[':tripId'].members[':userId'].$delete(
        memberPath(tripId, removed.id),
        as(organizer),
      );
      await client.trips[':tripId'].leave.$post({ param: { tripId } }, as(member));
      await sql`update trip_members set removed_reason = null where trip_id = ${tripId}`;

      expect((await join(removed, data.inviteToken)).status).toBe(403);
      expect((await join(member, data.inviteToken)).status).toBe(200);
    });

    it('settles a legacy reason when the member links an account', async () => {
      const { organizer, member, data } = await tripWithMember();
      const tripId = data.trip.id;
      await client.trips[':tripId'].leave.$post({ param: { tripId } }, as(member));
      await join(member, data.inviteToken);
      await client.trips[':tripId'].members[':userId'].$delete(
        memberPath(tripId, member.id),
        as(organizer),
      );
      await sql`update trip_members set removed_reason = null where trip_id = ${tripId}`;
      const account = await guest('account');

      await mergeUser(db, member.id, account.id);

      expect(await reasonOf(tripId, account.id)).toEqual({ status: 'removed', reason: 'removed' });
      expect((await join(account, data.inviteToken)).status).toBe(403);
    });

    it('settles a legacy leaver when they link an account, so they can still come back', async () => {
      const { member, data } = await tripWithMember();
      const tripId = data.trip.id;
      await client.trips[':tripId'].leave.$post({ param: { tripId } }, as(member));
      await sql`update trip_members set removed_reason = null where trip_id = ${tripId}`;
      const account = await guest('account');

      await mergeUser(db, member.id, account.id);

      expect(await reasonOf(tripId, account.id)).toEqual({ status: 'removed', reason: 'left' });
      expect((await join(account, data.inviteToken)).status).toBe(200);
    });

    it('refuses a reason on a member who is not removed', async () => {
      const { member, data } = await tripWithMember();
      const tripId = data.trip.id;
      for (const status of ['active', 'pending']) {
        await expect(
          sql`update trip_members set status = ${status}, removed_reason = 'left'
              where trip_id = ${tripId} and user_id = ${member.id}`,
        ).rejects.toThrow(/trip_members_removed_reason_status_check/);
      }
      // What the API before this column did on a rejoin: status only, the reason left behind.
      await client.trips[':tripId'].leave.$post({ param: { tripId } }, as(member));
      await expect(
        sql`update trip_members set status = 'active'
            where trip_id = ${tripId} and user_id = ${member.id}`,
      ).rejects.toThrow(/trip_members_removed_reason_status_check/);
    });

    describe('linking an account that is in the trip too', () => {
      type Out = 'left' | 'removed' | 'declined' | null;

      /**
       * The guest and the account each in the trip (which needs approval), each out the given way
       * or still in; `legacy`: their reasons wiped, as if out before the column existed.
       */
      async function both(guestOut: Out, accountOut: Out, { legacy = false } = {}) {
        const organizer = await guest('organizer');
        const data = await createTrip(organizer, { requireApproval: true });
        const tripId = data.trip.id;
        const members = client.trips[':tripId'].members[':userId'];
        const [guestUser, account] = [await guest('guest'), await guest('account')];
        for (const [user, out] of [
          [guestUser, guestOut],
          [account, accountOut],
        ] as const) {
          await join(user, data.inviteToken);
          const path = memberPath(tripId, user.id);
          if (out === 'declined') {
            await members.decline.$post(path, as(organizer));
            continue;
          }
          await members.approve.$post(path, as(organizer));
          if (out === 'left')
            await client.trips[':tripId'].leave.$post({ param: { tripId } }, as(user));
          if (out === 'removed') await members.$delete(path, as(organizer));
        }
        if (legacy)
          await sql`update trip_members set removed_reason = null where trip_id = ${tripId}`;
        await mergeUser(db, guestUser.id, account.id);
        return { tripId, account, token: data.inviteToken };
      }

      it('keeps them out if either was removed or declined', async () => {
        for (const [guestOut, accountOut, legacy, reason] of [
          ['removed', 'left', false, 'removed'],
          ['left', 'removed', false, 'removed'],
          ['removed', 'left', true, 'removed'],
          ['declined', 'left', false, 'declined'],
        ] as const) {
          const { tripId, account, token } = await both(guestOut, accountOut, { legacy });
          expect(await reasonOf(tripId, account.id)).toEqual({ status: 'removed', reason });
          expect((await join(account, token)).status).toBe(403);
        }
      });

      it('lets them back in if both left', async () => {
        const { tripId, account, token } = await both('left', 'left');
        expect(await reasonOf(tripId, account.id)).toEqual({ status: 'removed', reason: 'left' });
        expect((await join(account, token)).status).toBe(200);
      });

      it('drops the reason when the guest is still in', async () => {
        const { tripId, account } = await both(null, 'removed');
        expect(await reasonOf(tripId, account.id)).toEqual({ status: 'active', reason: null });
      });
    });

    it('lets an organizer leave once another member is organizer', async () => {
      const { organizer, member, data } = await tripWithMember();
      const tripId = data.trip.id;
      await client.trips[':tripId'].members[':userId'].role.$put(
        { ...memberPath(tripId, member.id), json: { role: 'organizer' } },
        as(organizer),
      );
      expect(
        (await client.trips[':tripId'].leave.$post({ param: { tripId } }, as(organizer))).status,
      ).toBe(200);
      expect((await detail(member, tripId)).status).toBe(200);
    });
  });

  describe('items and claims', () => {
    it('caps claims at what is still needed', async () => {
      const { organizer, member, data } = await tripWithMember();
      const tripId = data.trip.id;
      const qty = data.items.find((i) => i.kind === 'qty')!;
      const each = data.items.find((i) => i.kind === 'each')!;

      expect((await claim(member, tripId, qty.id, qty.quantityNeeded + 1)).status).toBe(409);
      expect((await claim(member, tripId, qty.id, qty.quantityNeeded - 1)).status).toBe(200);
      const over = await claim(organizer, tripId, qty.id, 2);
      expect(over.status).toBe(409);
      expect(await over.json()).toEqual({ error: 'At most 1 can be claimed' });
      expect((await claim(organizer, tripId, qty.id, 1)).status).toBe(200);
      expect((await claim(member, tripId, each.id, 2)).status).toBe(409);

      // 0 drops the claim, freeing it for others.
      expect((await claim(member, tripId, qty.id, 0)).status).toBe(200);
      expect((await claim(organizer, tripId, qty.id, qty.quantityNeeded)).status).toBe(200);
      const after = await (await detail(member, tripId)).json();
      expect(after.claims).toEqual([
        {
          itemId: qty.id,
          userId: organizer.id,
          quantity: qty.quantityNeeded,
          arrived: false,
          packed: false,
        },
      ]);
    });

    it('lets only one of two racing claims take the last unit', async () => {
      const { organizer, member, data } = await tripWithMember();
      const item = data.items.find((i) => i.kind === 'single')!;
      const results = await Promise.all([
        claim(organizer, data.trip.id, item.id, 1),
        claim(member, data.trip.id, item.id, 1),
      ]);
      expect(results.map((r) => r.status).sort()).toEqual([200, 409]);
    });

    it('rejects claims from non-members', async () => {
      const { data } = await tripWithMember();
      const stranger = await guest('stranger');
      expect((await claim(stranger, data.trip.id, data.items[0]!.id, 1)).status).toBe(404);
    });

    it('adds, edits and soft-deletes items', async () => {
      const { organizer, member, data } = await tripWithMember();
      const tripId = data.trip.id;
      const items = client.trips[':tripId'].items;

      const bad = await items.$post(
        { param: { tripId }, json: { list: 'buy', name: 'מים', kind: 'qty' } },
        as(member),
      );
      expect(bad.status).toBe(400);
      const added = await items.$post(
        {
          param: { tripId },
          json: { list: 'buy', name: 'מים', kind: 'qty', quantityNeeded: 6 },
        },
        as(member),
      );
      expect(added.status).toBe(201);
      const item = await added.json();
      const buyCount = data.items.filter((i) => i.list === 'buy').length;
      expect(item).toMatchObject({ name: 'מים', position: buyCount, quantityNeeded: 6 });

      await claim(organizer, tripId, item.id, 4);
      const edit = (json: { quantityNeeded?: number; note?: string | null }) =>
        items[':itemId'].$patch({ param: { tripId, itemId: item.id }, json }, as(member));
      expect((await edit({ quantityNeeded: 3 })).status).toBe(409);
      expect(await (await edit({ quantityNeeded: 8, note: 'מינרליים' })).json()).toMatchObject({
        quantityNeeded: 8,
        note: 'מינרליים',
      });

      const del = await items[':itemId'].$delete(
        { param: { tripId, itemId: item.id } },
        as(member),
      );
      expect(del.status).toBe(204);
      const after = await (await detail(member, tripId)).json();
      expect(after.items.map((i) => i.id)).not.toContain(item.id);
      expect(after.claims).toEqual([]);
      expect((await claim(organizer, tripId, item.id, 1)).status).toBe(404);
      expect(await activityTypes(tripId)).toEqual([
        'trip_created',
        'member_joined',
        'item_added',
        'claim_set',
        'item_updated',
        'item_deleted',
      ]);
    });

    describe('packed', () => {
      const pack = (user: Guest, tripId: string, itemId: string, packed: boolean) =>
        client.trips[':tripId'].items[':itemId'].packed.$put(
          { param: { tripId, itemId }, json: { packed } },
          as(user),
        );
      const claimsOf = async (user: Guest, tripId: string) =>
        (await (await detail(user, tripId)).json()).claims;

      it('packs my own claim, and the whole group sees it', async () => {
        const { organizer, member, data } = await tripWithMember();
        const tripId = data.trip.id;
        const single = data.items.find((i) => i.kind === 'single')!;
        await claim(member, tripId, single.id, 1);

        const res = await pack(member, tripId, single.id, true);
        expect(await res.json()).toEqual({ itemId: single.id, userId: member.id, packed: true });
        expect(await claimsOf(organizer, tripId)).toEqual([
          { itemId: single.id, userId: member.id, quantity: 1, arrived: false, packed: true },
        ]);
        // Packing twice is a no-op; unpacking clears it.
        expect((await pack(member, tripId, single.id, true)).status).toBe(200);
        expect((await pack(member, tripId, single.id, false)).status).toBe(200);
        expect((await claimsOf(member, tripId))[0]!.packed).toBe(false);
      });

      it("refuses anyone who doesn't own a claim on the item", async () => {
        const { organizer, member, data } = await tripWithMember();
        const tripId = data.trip.id;
        const [single, unclaimed] = data.items.filter((i) => i.kind === 'single');
        await claim(member, tripId, single!.id, 1);

        expect((await pack(organizer, tripId, single!.id, true)).status).toBe(409);
        expect((await pack(organizer, tripId, single!.id, false)).status).toBe(409);
        expect((await pack(member, tripId, unclaimed!.id, true)).status).toBe(409);
        const stranger = await guest('stranger');
        expect((await pack(stranger, tripId, single!.id, true)).status).toBe(404);
        const unknown = '00000000-0000-4000-8000-000000000000';
        expect((await pack(member, tripId, unknown, true)).status).toBe(404);
        expect((await claimsOf(member, tripId))[0]!.packed).toBe(false);
      });

      it('unpacks when I claim more, and stays packed when I claim less', async () => {
        const { member, data } = await tripWithMember();
        const tripId = data.trip.id;
        const qty = data.items.find((i) => i.kind === 'qty')!;
        const packedNow = async () => (await claimsOf(member, tripId))[0]!.packed;
        await claim(member, tripId, qty.id, 1);
        await pack(member, tripId, qty.id, true);

        await claim(member, tripId, qty.id, 2);
        expect(await packedNow()).toBe(false);
        await pack(member, tripId, qty.id, true);
        await claim(member, tripId, qty.id, 1);
        expect(await packedNow()).toBe(true);
        await claim(member, tripId, qty.id, 1);
        expect(await packedNow()).toBe(true);
      });
    });
  });

  describe('editing items', () => {
    const items = () => client.trips[':tripId'].items;
    type Changes = Parameters<ReturnType<typeof items>[':itemId']['$patch']>[0]['json'];
    const edit = (user: Guest, tripId: string, itemId: string, json: Changes) =>
      items()[':itemId'].$patch({ param: { tripId, itemId }, json }, as(user));

    it('changes any field and logs which ones changed', async () => {
      // Moving to the other list leaves the item's category behind.
      const { member, data } = await tripWithMember();
      const tripId = data.trip.id;
      const item = data.items.find((i) => i.list === 'bring' && i.kind === 'single')!;
      const res = await edit(member, tripId, item.id, {
        name: 'כיסאות',
        list: 'buy',
        kind: 'qty',
        quantityNeeded: 6,
        unit: 'יח׳',
        displayQty: '6',
        note: 'מתקפלים',
      });
      expect(res.status).toBe(200);
      const buyCount = data.items.filter((i) => i.list === 'buy').length;
      expect(await res.json()).toEqual({
        id: item.id,
        list: 'buy',
        position: buyCount,
        name: 'כיסאות',
        kind: 'qty',
        quantityNeeded: 6,
        unit: 'יח׳',
        displayQty: '6',
        note: 'מתקפלים',
        createdBy: item.createdBy,
        createdAt: item.createdAt,
      });
      const [logged] = await sql<{ payload: { fields: string[] } }[]>`
        select payload from activity where trip_id = ${tripId} and type = 'item_updated'`;
      expect(logged!.payload.fields.sort()).toEqual(
        [
          'categoryId',
          'displayQty',
          'kind',
          'list',
          'name',
          'note',
          'quantityNeeded',
          'unit',
        ].sort(),
      );
    });

    it('keeps the quantity at or above what is claimed', async () => {
      const { organizer, member, data } = await tripWithMember();
      const tripId = data.trip.id;
      const qty = data.items.find((i) => i.kind === 'qty')!;
      expect((await edit(member, tripId, qty.id, { quantityNeeded: 6 })).status).toBe(200);
      expect((await claim(organizer, tripId, qty.id, 3)).status).toBe(200);
      expect((await claim(member, tripId, qty.id, 2)).status).toBe(200);
      const low = await edit(member, tripId, qty.id, { quantityNeeded: 4 });
      expect(low.status).toBe(409);
      expect(await low.json()).toEqual({ error: 'Less than already claimed' });
      expect((await edit(member, tripId, qty.id, { quantityNeeded: 5 })).status).toBe(200);
      expect((await edit(member, tripId, qty.id, { quantityNeeded: 1 })).status).toBe(400);
    });

    it('changes the kind only while nobody claimed the item', async () => {
      const { organizer, member, data } = await tripWithMember();
      const tripId = data.trip.id;
      const [free, taken] = data.items.filter((i) => i.kind === 'single');
      expect((await edit(member, tripId, free!.id, { kind: 'qty' })).status).toBe(400);
      const toQty = await edit(member, tripId, free!.id, { kind: 'qty', quantityNeeded: 3 });
      expect(await toQty.json()).toMatchObject({ kind: 'qty', quantityNeeded: 3 });
      expect(
        (await edit(member, tripId, free!.id, { kind: 'each', quantityNeeded: 1 })).status,
      ).toBe(200);

      await claim(organizer, tripId, taken!.id, 1);
      const res = await edit(member, tripId, taken!.id, { kind: 'each' });
      expect(res.status).toBe(409);
      expect(await res.json()).toEqual({ error: 'Already claimed' });
    });

    it('keeps a bought item on the buy list', async () => {
      const { organizer, member, data } = await tripWithMember();
      const tripId = data.trip.id;
      const [bought, open] = data.items.filter((i) => i.list === 'buy' && i.kind !== 'each');
      const expense = await client.trips[':tripId'].expenses.$post(
        {
          param: { tripId },
          json: {
            description: 'x',
            amountAgorot: 1000,
            shares: [organizer.id],
            itemId: bought!.id,
          },
        },
        as(organizer),
      );
      expect(expense.status).toBe(201);
      const res = await edit(member, tripId, bought!.id, { list: 'bring' });
      expect(res.status).toBe(409);
      expect(await res.json()).toEqual({ error: 'Already bought' });
      expect((await edit(member, tripId, open!.id, { list: 'bring' })).status).toBe(200);
    });

    it('hides items from non-members', async () => {
      const { data } = await tripWithMember();
      const stranger = await guest('stranger');
      const res = await edit(stranger, data.trip.id, data.items[0]!.id, { name: 'x' });
      expect(res.status).toBe(404);
    });
  });

  describe('categories', () => {
    const categories = () => client.trips[':tripId'].categories;
    const add = (user: Guest, tripId: string, list: 'bring' | 'buy', name: string) =>
      categories().$post({ param: { tripId }, json: { list, name } }, as(user));
    const rename = (user: Guest, tripId: string, categoryId: string, name: string) =>
      categories()[':categoryId'].$patch(
        { param: { tripId, categoryId }, json: { name } },
        as(user),
      );
    const reorder = (user: Guest, tripId: string, list: 'bring' | 'buy', categoryIds: string[]) =>
      categories().order.$put({ param: { tripId }, json: { list, categoryIds } }, as(user));
    const remove = (user: Guest, tripId: string, categoryId: string) =>
      categories()[':categoryId'].$delete({ param: { tripId, categoryId } }, as(user));
    const listOf = async (user: Guest, tripId: string, list: 'bring' | 'buy') =>
      (await (await categories().$get({ param: { tripId } }, as(user))).json()).categories
        .filter((cat) => cat.list === list)
        .map((cat) => cat.name);
    const items = () => client.trips[':tripId'].items;

    it('adds, renames, reorders and deletes categories, and logs each', async () => {
      const { member, data } = await tripWithMember();
      const tripId = data.trip.id;
      const before = await listOf(member, tripId, 'buy');

      const res = await add(member, tripId, 'buy', ' פירות ');
      expect(res.status).toBe(201);
      const fruit = await res.json();
      expect(fruit).toMatchObject({ list: 'buy', name: 'פירות', position: before.length });
      // Names are unique per list, ignoring case; the other list may reuse one.
      expect((await add(member, tripId, 'buy', 'פירות')).status).toBe(409);
      expect((await add(member, tripId, 'bring', 'פירות')).status).toBe(201);
      const fruitEn = await (await add(member, tripId, 'buy', 'Fruit')).json();
      expect((await add(member, tripId, 'buy', 'FRUIT')).status).toBe(409);
      expect((await rename(member, tripId, fruitEn.id, 'פירות')).status).toBe(409);
      expect((await rename(member, tripId, fruitEn.id, 'fruit')).status).toBe(200);

      expect(await (await rename(member, tripId, fruit.id, 'פירות וירקות')).json()).toMatchObject({
        id: fruit.id,
        name: 'פירות וירקות',
      });

      const ids = data.categories.filter((cat) => cat.list === 'buy').map((cat) => cat.id);
      const order = [fruit.id, ...ids.reverse(), fruitEn.id];
      const reordered = await reorder(member, tripId, 'buy', order);
      expect(reordered.status).toBe(200);
      expect((await reordered.json()).categories.map((cat) => cat.id)).toEqual(order);
      expect(await listOf(member, tripId, 'buy')).toEqual([
        'פירות וירקות',
        ...[...before].reverse(),
        'fruit',
      ]);
      // A stale order (missing, extra or repeated categories) is refused.
      expect((await reorder(member, tripId, 'buy', order.slice(1))).status).toBe(409);
      expect((await reorder(member, tripId, 'buy', [...order, order[0]!])).status).toBe(409);
      expect((await reorder(member, tripId, 'bring', order)).status).toBe(409);

      expect((await remove(member, tripId, fruitEn.id)).status).toBe(204);
      expect((await remove(member, tripId, fruitEn.id)).status).toBe(404);
      expect(await listOf(member, tripId, 'buy')).not.toContain('fruit');

      expect((await activityTypes(tripId)).slice(2)).toEqual([
        'category_added',
        'category_added',
        'category_added',
        'category_renamed',
        'category_renamed',
        'categories_reordered',
        'category_deleted',
      ]);
    });

    it('sets and clears a category color, without logging it', async () => {
      const { member, data } = await tripWithMember();
      const tripId = data.trip.id;
      const patch = (categoryId: string, json: { name?: string; color?: number | null }) =>
        categories()[':categoryId'].$patch({ param: { tripId, categoryId }, json }, as(member));
      const category = data.categories[0]!;
      expect(category).not.toHaveProperty('color');

      expect(await (await patch(category.id, { color: 3 })).json()).toMatchObject({
        id: category.id,
        name: category.name,
        color: 3,
      });
      const after = await (await detail(member, tripId)).json();
      expect(after.categories.find((cat) => cat.id === category.id)?.color).toBe(3);
      // A rename keeps the color; null goes back to the color of its place.
      expect((await (await patch(category.id, { name: 'חדש' })).json()).color).toBe(3);
      expect(await (await patch(category.id, { color: null })).json()).not.toHaveProperty('color');
      for (const color of [-1, 6, 1.5]) {
        expect((await patch(category.id, { color })).status).toBe(400);
      }
      expect((await patch(category.id, {})).status).toBe(400);

      const created = await categories().$post(
        { param: { tripId }, json: { list: 'buy', name: 'פירות', color: 0 } },
        as(member),
      );
      expect(await created.json()).toMatchObject({ name: 'פירות', color: 0 });
      expect((await activityTypes(tripId)).slice(2)).toEqual([
        'category_renamed',
        'category_added',
      ]);
    });

    it('deletes a category with items: they become uncategorized', async () => {
      const { member, data } = await tripWithMember();
      const tripId = data.trip.id;
      const category = data.categories[0]!;
      const inside = data.items.filter((i) => i.categoryId === category.id);
      expect(inside.length).toBeGreaterThan(0);
      await items()[':itemId'].$delete({ param: { tripId, itemId: inside[0]!.id } }, as(member));

      expect((await remove(member, tripId, category.id)).status).toBe(204);
      const after = await (await detail(member, tripId)).json();
      expect(after.categories.map((cat) => cat.id)).not.toContain(category.id);
      for (const { id } of inside.slice(1)) {
        expect(after.items.find((i) => i.id === id)).not.toHaveProperty('categoryId');
      }
    });

    it('puts items into a category of their list, or none', async () => {
      const { member, data } = await tripWithMember();
      const tripId = data.trip.id;
      const bringCat = data.categories.find((cat) => cat.list === 'bring')!;
      const buyCat = data.categories.find((cat) => cat.list === 'buy')!;
      const create = (categoryId?: string | null) =>
        items().$post(
          { param: { tripId }, json: { list: 'bring', name: 'מחצלת', kind: 'single', categoryId } },
          as(member),
        );
      const edit = (itemId: string, json: { categoryId?: string | null; list?: 'buy' }) =>
        items()[':itemId'].$patch({ param: { tripId, itemId }, json }, as(member));

      const created = await create(bringCat.id);
      expect(created.status).toBe(201);
      const item = await created.json();
      expect(item.categoryId).toBe(bringCat.id);
      expect((await create(buyCat.id)).status).toBe(400);
      expect((await create('00000000-0000-4000-8000-000000000000')).status).toBe(404);
      expect(await (await create(null)).json()).not.toHaveProperty('categoryId');

      expect((await edit(item.id, { categoryId: buyCat.id })).status).toBe(400);
      const other = data.categories.filter((cat) => cat.list === 'bring')[1]!;
      expect((await (await edit(item.id, { categoryId: other.id })).json()).categoryId).toBe(
        other.id,
      );
      expect(await (await edit(item.id, { categoryId: null })).json()).not.toHaveProperty(
        'categoryId',
      );
      const moved = await edit(item.id, { list: 'buy', categoryId: buyCat.id });
      expect(await moved.json()).toMatchObject({ list: 'buy', categoryId: buyCat.id });
    });

    it('hides categories from non-members', async () => {
      const { data } = await tripWithMember();
      const tripId = data.trip.id;
      const stranger = await guest('stranger');
      const category = data.categories[0]!;
      expect((await categories().$get({ param: { tripId } }, as(stranger))).status).toBe(404);
      expect((await add(stranger, tripId, 'bring', 'x')).status).toBe(404);
      expect((await rename(stranger, tripId, category.id, 'x')).status).toBe(404);
      expect((await reorder(stranger, tripId, 'bring', [category.id])).status).toBe(404);
      expect((await remove(stranger, tripId, category.id)).status).toBe(404);
      // A category of another trip can't be used, renamed or deleted through this one.
      const { member, data: mine } = await tripWithMember();
      expect((await rename(member, mine.trip.id, category.id, 'x')).status).toBe(404);
      expect((await remove(member, mine.trip.id, category.id)).status).toBe(404);
      expect(
        (
          await items().$post(
            {
              param: { tripId: mine.trip.id },
              json: { list: category.list, name: 'x', kind: 'single', categoryId: category.id },
            },
            as(member),
          )
        ).status,
      ).toBe(404);
    });
  });

  describe('a trip sent twice', () => {
    const send = (user: Guest, json: { id?: string; name?: string; meetupText?: string } = {}) =>
      client.trips.$post(
        {
          json: {
            name: 'צפון',
            startsOn: '2026-11-05',
            endsOn: '2026-11-07',
            template: 'camp',
            ...json,
          },
        },
        as(user),
      );
    const tripsOf = (user: Guest) =>
      sql`select id, name from trips where created_by = ${user.id} order by id`;
    const logged = (tripId: string) =>
      sql`select type from activity where trip_id = ${tripId} and type = 'trip_created'`;
    async function answer(res: Response) {
      return { status: res.status, body: await res.json() };
    }

    it('keeps the place of the first send', async () => {
      const user = await guest('twice');
      const id = randomUUID();
      expect((await send(user, { id, meetupText: 'Ein Gedi' })).status).toBe(201);
      const again = await send(user, { id, meetupText: 'Masada' });
      expect(await again.json()).toMatchObject({ trip: { meetupText: 'Ein Gedi' } });
    });

    it.each([
      [
        'one after the other',
        async (again: () => Promise<Response>) => [await again(), await again()],
      ],
      ['at once', (again: () => Promise<Response>) => Promise.all([again(), again()])],
    ])('is made once, %s', async (_, twice) => {
      const user = await guest('twice');
      const id = randomUUID();
      const [first, second] = await Promise.all(
        (await twice(async () => send(user, { id }))).map(answer),
      );
      expect(first).toMatchObject({ status: 201, body: { trip: { id } } });
      expect(second).toEqual(first);
      expect(await tripsOf(user)).toEqual([{ id, name: 'צפון' }]);
      expect(await logged(id)).toHaveLength(1);
    });

    it('keeps the stored name when the repeat says otherwise', async () => {
      const user = await guest('renamer');
      const id = randomUUID();
      await send(user, { id });
      const again = await answer(await send(user, { id, name: 'דרום' }));
      expect(again).toMatchObject({ status: 201, body: { trip: { id, name: 'צפון' } } });
      expect(await tripsOf(user)).toEqual([{ id, name: 'צפון' }]);
    });

    it('is not shown for its id to another person, or to a creator who left', async () => {
      const [creator, other] = await Promise.all([guest('creator'), guest('other')]);
      const id = randomUUID();
      const { inviteToken } = (await (await send(creator, { id })).json()) as {
        inviteToken: string;
      };
      const refused = { status: 409, body: { error: 'Id already used' } };
      expect(await answer(await send(other, { id }))).toEqual(refused);
      expect(await tripsOf(other)).toEqual([]);

      // Still refused to a member who didn't create it.
      await client.invites[':token'].join.$post(
        { param: { token: inviteToken }, json: {} },
        as(other),
      );
      expect(await answer(await send(other, { id }))).toEqual(refused);

      await client.trips[':tripId'].members[':userId'].role.$put(
        { param: { tripId: id, userId: other.id }, json: { role: 'organizer' } },
        as(creator),
      );
      const left = await client.trips[':tripId'].leave.$post(
        { param: { tripId: id } },
        as(creator),
      );
      expect(left.status).toBe(200);
      expect(await answer(await send(creator, { id }))).toEqual(refused);
      expect(await logged(id)).toHaveLength(1);
    });

    // Older builds send no id. Guards what worked before, so it passes without the change too.
    it('is made each time without an id', async () => {
      const user = await guest('old-build');
      await send(user);
      await send(user);
      expect(await tripsOf(user)).toHaveLength(2);
    });
  });
});
