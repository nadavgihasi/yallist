import { partsMessage } from '@/lib/share';
import { tripInviteUrl } from '@/lib/tripInviteUrl';
import type { TripData } from '@/state/types';

import type { TripView } from './derive';
import type { Parts } from './split';

/** The WhatsApp message with everyone's part, by the names the trip knows them by. */
export const partsText = (data: TripData, view: TripView, parts: Parts) =>
  partsMessage(
    data.trip,
    { ...parts, people: parts.people.map((p) => ({ ...p, name: view.displayNameOf(p.userId) })) },
    // The invite sheet's https link, not the app's own scheme (#210).
    tripInviteUrl(data.inviteToken),
  );
