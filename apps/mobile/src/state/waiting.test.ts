import { describe, expect, it } from 'vitest';

import type { Action } from './reducer';
import type { TripData } from './types';
import { rollBack, type Waiting } from './waiting';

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
