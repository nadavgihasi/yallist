import { he } from '@/i18n/he';
import { missingMessage } from '@/lib/share';
import { tripInviteUrl } from '@/lib/tripInviteUrl';
import type { TripData } from '@/state/types';

import type { TripView } from './derive';
import { missingByList } from './plan';
import { ShareButton } from './ShareButton';

/** The round button that sends what's missing to WhatsApp. */
export function ShareMissing({ data, view }: { data: TripData; view: TripView }) {
  const names = missingByList(view);
  return (
    <ShareButton
      label={he.hero.share}
      id="trip-hero-share"
      message={missingMessage(
        data.trip,
        [...names.bring, ...names.buy],
        // The invite sheet's https link, not the app's own scheme (#210).
        tripInviteUrl(data.inviteToken),
      )}
    />
  );
}
