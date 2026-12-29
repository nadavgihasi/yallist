import { useEffect, useRef, useState, type ComponentRef } from 'react';
import {
  AccessibilityInfo,
  Platform,
  StyleSheet,
  Text,
  useWindowDimensions,
  View,
} from 'react-native';

import { PillButton } from '@/components/PillButton';
import { he } from '@/i18n/he';
import { testId } from '@/lib/testId';
import { useMe } from '@/state/store';
import { useTripAction } from '@/state/trips';
import type { TripData } from '@/state/types';
import { colors, space, type } from '@/theme';

import type { TripView } from './derive';
import { splitSetting, uncounted } from './peopleSplit';

/** Shorter than this, the keyboard is up and the field being typed needs the room. */
const MIN_HEIGHT = 420;

/** The buttons trade places under the finger: a double tap's second tap isn't meant for the next. */
const SECOND_TAP_MS = 400;

/**
 * Beside Save: an equal split that misses those someone brings says so, and one tap counts them,
 * for this expense alone. An organizer can then make it the trip's rule. Either can be taken back
 * here.
 */
export function PeopleLine({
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
  /** Start the split over, following the trip's setting; `here` when this expense is by people. */
  onChange: (here: boolean) => void;
}) {
  const me = useMe().userId;
  const act = useTripAction(data.trip.id);
  const { height } = useWindowDimensions();
  const [turnedOn, setTurnedOn] = useState(false);
  const words = he.peopleOffer;

  // Only while the setting holds: a refusal rolls it back, and this expense stays by people. If
  // it's on again later, that was someone else, and isn't mine to undo.
  const on = !!splitSetting(data);
  const [wasOn, setWasOn] = useState(on);
  if (on !== wasOn) {
    setWasOn(on);
    if (!on) setTurnedOn(false);
  }
  const forTrip = turnedOn && on;
  const found = uncounted(data, view, shares);
  const state = forTrip
    ? 'trip'
    : !found
      ? undefined
      : here
        ? 'here'
        : equal
          ? 'before'
          : undefined;

  const line = useRef<ComponentRef<typeof View>>(null);
  // The button goes as it's used: focus follows to the line that says what it did.
  const asked = useRef(false);
  useEffect(() => {
    const target = line.current;
    if (!asked.current || !target) return;
    asked.current = false;
    if (Platform.OS === 'web') target.focus();
    else AccessibilityInfo.sendAccessibilityEvent(target, 'focus');
  }, [state]);

  const tappedAt = useRef(0);
  const tap = (then: () => void) => () => {
    const now = Date.now();
    if (now - tappedAt.current < SECOND_TAP_MS) return;
    tappedAt.current = now;
    asked.current = true;
    then();
  };

  if (!state || height < MIN_HEIGHT) return null;
  const people = found?.people ?? 0;
  const undo = tap(() => {
    if (forTrip) act({ type: 'setSplitByPeople', on: false });
    setTurnedOn(false);
    onChange(false);
  });
  return (
    <View
      style={styles.row}
      accessibilityLiveRegion="polite"
      {...testId(state === 'before' ? 'people-offer' : 'people-offer-done')}
    >
      <View ref={line} accessible tabIndex={-1} style={styles.says}>
        <Text style={styles.text}>
          {state === 'trip'
            ? words.forTrip
            : state === 'here'
              ? words.byPeople(people)
              : words.missed(people, shares.length)}
        </Text>
      </View>
      <View style={styles.actions}>
        {state === 'before' && (
          <PillButton
            label={words.count(people)}
            accessibilityLabel={words.countLabel(people)}
            variant="quiet"
            size="sm"
            onPress={tap(() => onChange(true))}
            {...testId('people-offer-accept')}
          />
        )}
        {state === 'here' && view.memberById.get(me)?.role === 'organizer' && (
          <PillButton
            label={words.wholeTrip}
            accessibilityLabel={words.wholeTripLabel}
            variant="quiet"
            size="sm"
            onPress={tap(() => {
              setTurnedOn(true);
              act({ type: 'setSplitByPeople', on: true });
            })}
            {...testId('people-offer-trip')}
          />
        )}
        {state !== 'before' && (
          <PillButton
            label={words.undo}
            variant="quiet"
            size="sm"
            onPress={undo}
            {...testId('people-offer-undo')}
          />
        )}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    gap: space[2],
    minHeight: space.touch,
    marginBottom: space[1],
  },
  says: { flexGrow: 1, flexShrink: 1 },
  text: { ...type.caption, color: colors.ink },
  actions: { flexDirection: 'row', gap: space[2], marginStart: 'auto' },
});
