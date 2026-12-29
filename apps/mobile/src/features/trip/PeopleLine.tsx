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
 * for an organizer, and this one expense for anyone else. Either can be taken back here. Turned down
 * once, it stays away on this device.
 */
export function PeopleOffer({
  data,
  view,
  shares,
  equal,
  here,
  onChange,
}: {
  data: TripData;
  view: TripView;
  shares: readonly string[];
  /** Whether it's split equally now: any other way was chosen on purpose. */
  equal: boolean;
  /** Whether this expense alone is split by people now. */
  here: boolean;
  /** Start the split over, following the trip's setting; `here` when only this expense is by people. */
  onChange: (here: boolean) => void;
}) {
  const tripId = data.trip.id;
  const me = useMe().userId;
  const act = useTripAction(tripId);
  const [dismissed, dismiss] = useDismissed(`people-offer/${tripId}`);
  const [turnedOn, setTurnedOn] = useState(false);
  const words = he.peopleOffer;

  // Only while the setting holds: a refusal rolls it back, and then the offer returns.
  const forTrip = turnedOn && splitSetting(data);
  if (forTrip || here) {
    return (
      <View accessibilityLiveRegion="polite" {...testId('people-offer-done')}>
        <Callout
          title={forTrip ? words.done : words.doneHere}
          second={{
            label: words.undo,
            onPress: () => {
              setTurnedOn(false);
              dismiss();
              if (forTrip) act({ type: 'setSplitByPeople', on: false });
              onChange(false);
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
            onChange(!organizer);
          },
          testID: 'people-offer-accept',
        }}
        second={{ label: words.later, onPress: dismiss, testID: 'people-offer-later' }}
      />
    </View>
  );
}
