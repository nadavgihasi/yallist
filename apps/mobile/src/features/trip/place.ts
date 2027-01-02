import type { ListKind } from '@yallist/domain';

import { moneyPart, type MoneyPart } from './parts';

/**
 * A trip's four places, and where each link leads. The URL keeps the words of the tabs the app had
 * before (`bring`, `buy`, `money`, `people`), so a link opens the same thing in an older build.
 * Plain data, so it's testable without React Native.
 */
export const PLACES = ['trip', 'list', 'money', 'people'] as const;
export type PlaceId = (typeof PLACES)[number];

/** The list's views: everything missing, what to bring, what to buy, and everything that's mine. */
export const LIST_SEGMENTS = ['missing', 'bring', 'buy', 'mine'] as const;
export type ListSegment = (typeof LIST_SEGMENTS)[number];

/** A type, not an interface: the router takes only those as params. */
type Params = {
  tab?: string;
  part?: string;
};

export function placeOf({ tab, part }: Params): {
  place: PlaceId;
  list: ListSegment;
  money: MoneyPart;
} {
  return {
    place:
      tab === 'bring' || tab === 'buy'
        ? 'list'
        : tab === 'money' || tab === 'people'
          ? tab
          : 'trip',
    list:
      tab === 'buy'
        ? 'buy'
        : tab === 'bring' && (part === 'mine' || part === 'missing')
          ? part
          : 'bring',
    money: moneyPart(tab === 'money' ? part : undefined),
  };
}

/** The URL of a place. `undefined` clears a param. */
export function paramsFor(place: Exclude<PlaceId, 'list'>): Params {
  return { tab: place === 'trip' ? undefined : place, part: undefined };
}

export function listParams(segment: ListSegment): Params {
  // An older build reads a part it doesn't know as the whole list.
  return segment === 'mine' || segment === 'missing'
    ? { tab: 'bring', part: segment }
    : { tab: segment, part: undefined };
}

/** The list a segment shows. */
export const listOf = (segment: ListSegment): ListKind => (segment === 'buy' ? 'buy' : 'bring');
