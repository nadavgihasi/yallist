import type { Rides } from '@yallist/domain';

import { partsMessage, tomorrowMessage } from '@/lib/share';
import { tripInviteUrl } from '@/lib/tripInviteUrl';
import type { TripData } from '@/state/types';

import type { TripView } from './derive';
import type { Parts } from './split';
import { isEve } from './tomorrow';

/**
 * The WhatsApp message with everyone's part, by the names the trip knows them by. On the evening
 * before (`day`: today) it's the plan for tomorrow, with the cars.
 */
export function partsText(data: TripData, view: TripView, parts: Parts, day: string): string {
  const named = {
    ...parts,
    people: parts.people.map((p) => ({ ...p, name: view.displayNameOf(p.userId) })),
  };
  // The invite sheet's https link, not the app's own scheme (#210).
  const link = tripInviteUrl(data.inviteToken);
  if (!isEve(day, data.trip.startsOn)) return partsMessage(data.trip, named, link);
  // An API from before rides sends none.
  const cars = ((data.rides as Rides | undefined)?.cars ?? []).map((car) => ({
    driver: view.displayNameOf(car.driverId),
    place: car.place,
    leavesAt: car.leavesAt,
  }));
  return tomorrowMessage(data.trip, cars, named, link);
}
