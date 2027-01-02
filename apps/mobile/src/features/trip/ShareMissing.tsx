import { he } from '@/i18n/he';
import { coveredMessage, missingMessage } from '@/lib/share';
import { tripInviteUrl } from '@/lib/tripInviteUrl';
import { useToday } from '@/lib/useToday';
import type { TripData } from '@/state/types';

import { coveredThanks } from './covered';
import type { TripView } from './derive';
import { partsText } from './partsText';
import { missingByList } from './plan';
import { ShareButton } from './ShareButton';
import { everyonesPart, sendsParts } from './split';

/**
 * The round button that sends the trip's lists to WhatsApp: everyone's part once someone in a group
 * took something, and until then what's missing, or that nothing is.
 */
export function ShareMissing({ data, view }: { data: TripData; view: TripView }) {
  const { label, text } = useListsMessage(data, view);
  return <ShareButton label={label} id="trip-hero-share" message={text} />;
}

/** That message, and what its button is called. */
export function useListsMessage(data: TripData, view: TripView): { label: string; text: string } {
  const day = useToday();
  const parts = everyonesPart(data);
  const all = sendsParts(data, parts);
  const covered = view.glance.missing.length === 0;
  const names = missingByList(view);
  // The invite sheet's https link, not the app's own scheme (#210).
  const link = tripInviteUrl(data.inviteToken);
  return {
    label: all ? he.share.parts.button : covered ? he.covered.share : he.hero.share,
    text: all
      ? partsText(data, view, parts, day)
      : covered
        ? coveredMessage(data.trip, view.glance.shared.length, coveredThanks(data, view), link)
        : missingMessage(data.trip, [...names.bring, ...names.buy], link),
  };
}
