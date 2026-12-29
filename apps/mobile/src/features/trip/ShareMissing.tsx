import { he } from '@/i18n/he';
import { coveredMessage, missingMessage } from '@/lib/share';
import { tripInviteUrl } from '@/lib/tripInviteUrl';
import type { TripData } from '@/state/types';

import { coveredThanks } from './covered';
import type { TripView } from './derive';
import { missingByList } from './plan';
import { ShareButton } from './ShareButton';

/** The round button that sends what's missing to WhatsApp, or that nothing is. */
export function ShareMissing({ data, view }: { data: TripData; view: TripView }) {
  const covered = view.glance.missing.length === 0;
  const names = missingByList(view);
  // The invite sheet's https link, not the app's own scheme (#210).
  const link = tripInviteUrl(data.inviteToken);
  return (
    <ShareButton
      label={covered ? he.covered.share : he.hero.share}
      id="trip-hero-share"
      message={
        covered
          ? coveredMessage(data.trip, view.glance.shared.length, coveredThanks(data, view), link)
          : missingMessage(data.trip, [...names.bring, ...names.buy], link)
      }
    />
  );
}
