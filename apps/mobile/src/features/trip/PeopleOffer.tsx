import { useState } from 'react';
import { View } from 'react-native';

import { Callout } from '@/components/Callout';
import { he } from '@/i18n/he';
import { testId } from '@/lib/testId';
import { useDismissed } from '@/lib/useDismissed';
import { useMe } from '@/state/store';
import { useTripAction } from '@/state/trips';
import type { TripData } from '@/state/types';

import type { TripView } from './derive';
import { splitSetting, uncounted } from './peopleSplit';

/**
 * Offers to split by people where an equal split misses those someone brings: the trip's setting
 * for an organizer, who can also take it back here, and this one expense for anyone else. Turned
 * down once, it stays away on this device.
 */
export function PeopleOffer({
  data,
  view,
  shares,
  equal,
  onAccept,
}: {
  data: TripData;
  view: TripView;
  shares: readonly string[];
  /** Whether it's split equally now: any other way was chosen on purpose. */
  equal: boolean;
  /** Follow the trip's numbers from here on; `here` when only this expense does. */
  onAccept: (here: boolean) => void;
}) {
  const tripId = data.trip.id;
  const me = useMe().userId;
  const act = useTripAction(tripId);
  const [dismissed, dismiss] = useDismissed(`people-offer/${tripId}`);
  const [turnedOn, setTurnedOn] = useState(false);
  const words = he.peopleOffer;

  // Only while the setting holds: a refusal rolls it back, and then the offer returns.
  if (turnedOn && splitSetting(data)) {
    return (
      <View accessibilityLiveRegion="polite" {...testId('people-offer-done')}>
        <Callout
          title={words.done}
          second={{
            label: words.undo,
            onPress: () => {
              setTurnedOn(false);
              dismiss();
              act({ type: 'setSplitByPeople', on: false });
            },
            testID: 'people-offer-undo',
          }}
        />
      </View>
    );
  }

  const found = equal && dismissed === false ? uncounted(data, view, shares) : undefined;
  if (!found) return null;
  const organizer = view.memberById.get(me)?.role === 'organizer';
  return (
    <View {...testId('people-offer')}>
      <Callout
        title={words.title(found.shares, found.people)}
        text={organizer ? words.organizerText : words.memberText}
        action={{
          label: organizer ? words.forTrip : words.justHere,
          onPress: () => {
            if (organizer) {
              setTurnedOn(true);
              act({ type: 'setSplitByPeople', on: true });
            }
            onAccept(!organizer);
          },
          testID: 'people-offer-accept',
        }}
        second={{ label: words.later, onPress: dismiss, testID: 'people-offer-later' }}
      />
    </View>
  );
}
