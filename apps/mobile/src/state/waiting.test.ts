import type { Mutation } from '@tanstack/react-query';
import type { PersistedClient } from '@tanstack/react-query-persist-client';
import { describe, expect, it } from 'vitest';

import type { Action } from './reducer';
import type { TripData } from './types';
import { rollBack, withoutWaiting, type Waiting } from './waiting';

const data = (cover: string) => ({ trip: { cover, albumUrl: undefined }, items: [] });
const trip = (cover: string) => data(cover) as unknown as TripData;
const waiting = (variables: Action, before: TripData): Waiting => ({
  state: { variables, context: { before } },
});

describe('rollBack', () => {
  it('applies the later changes to the trip from before the refused one', () => {
    const album = waiting({ type: 'setAlbum', albumUrl: 'https://a' }, trip('beach'));
    const cover = waiting({ type: 'setCover', cover: 'ski' }, trip('beach'));
    const shown = rollBack(trip('camp'), [album, cover], 'me');
    expect(shown.trip).toMatchObject({ cover: 'ski', albumUrl: 'https://a' });
    // Each now takes back to a trip without the refused change.
    expect(album.state.context.before).toEqual(trip('camp'));
    expect(cover.state.context.before!.trip).toMatchObject({
      cover: 'camp',
      albumUrl: 'https://a',
    });
  });
});

describe('withoutWaiting', () => {
  const pending = (key: string[], before: TripData, status = 'pending') =>
    ({
      options: { mutationKey: key },
      state: { status, context: { before } },
    }) as unknown as Mutation;
  const query = (queryKey: string[], shown: string) => ({
    queryKey,
    queryHash: queryKey.join(),
    state: { data: trip(shown) },
  });
  const client = {
    buster: 'b',
    timestamp: 1,
    clientState: {
      mutations: [],
      queries: [query(['trip', 't1'], 'shown'), query(['trip', 't2'], 'other')],
    },
  } as unknown as PersistedClient;
  const covers = (saved: PersistedClient) =>
    saved.clientState.queries.map((q) => (q.state.data as TripData).trip.cover);

  it('is the same with nothing waiting', () => {
    const done = pending(['trip', 't1'], trip('old'), 'success');
    const leaving = pending(['trip', 't1', 'leave'], trip('old'));
    expect(withoutWaiting(client, [])).toBe(client);
    expect(withoutWaiting(client, [done, leaving])).toBe(client);
  });

  it.each([
    ['one change', ['camp']],
    ['two, from before the first', ['camp', 'beach']],
  ])('saves the trip without %s, and leaves the others and its input', (_, befores) => {
    const waits = befores.map((cover) => pending(['trip', 't1'], trip(cover)));
    expect(covers(withoutWaiting(client, waits))).toEqual(['camp', 'other']);
    expect(covers(client)).toEqual(['shown', 'other']);
  });
});
