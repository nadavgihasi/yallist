import { isMeetupPlace, MEETUP_MAX, type LatLng } from '@yallist/domain';
import { useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { TextField } from '@/components/Fields';
import { PillButton } from '@/components/PillButton';
import { Sheet } from '@/components/Sheet';
import { TimeField } from '@/components/TimeField';
import { useCloseSheet } from '@/features/trip/closeSheet';
import { MeetupMap } from '@/features/trip/map/MeetupMap';
import { he } from '@/i18n/he';
import { formatShort } from '@/lib/dates';
import { testId } from '@/lib/testId';
import { useTrip, useTripAction } from '@/state/trips';
import type { TripData } from '@/state/types';
import { space } from '@/theme';

/**
 * Sets when and where the group meets (organizers): an hour, and a place's name or a map link with
 * its point on the map. Each can be set without the other, and leaving it empty clears it.
 */
export default function TripMeetup() {
  const { tripId } = useLocalSearchParams<{ tripId: string }>();
  const data = useTrip(tripId);
  // The fields copy the trip once, when they mount: opened by URL, wait for it first.
  if (!data) return null;
  return <Form trip={data.trip} />;
}

function Form({ trip }: { trip: TripData['trip'] }) {
  const close = useCloseSheet(trip.id);
  const act = useTripAction(trip.id);
  // As the form first showed it: a refetch replaces `trip`, and Save compares with this.
  const [opened] = useState(trip);
  const [meetup, setMeetup] = useState(opened.meetupText ?? '');
  const [point, setPoint] = useState<LatLng | undefined>(opened.meetupPoint);
  const [time, setTime] = useState(opened.meetupTime);

  const meetupText = meetup.trim() || null;
  const meetupPoint = point ?? null;
  const bad = meetupText !== null && !isMeetupPlace(meetupText);
  // The name and the point describe one place, so a change to either saves both: one person's
  // name must not end up on another's point.
  const placeChanged =
    meetupText !== (opened.meetupText ?? null) ||
    meetupPoint?.lat !== opened.meetupPoint?.lat ||
    meetupPoint?.lng !== opened.meetupPoint?.lng;
  const save = () => {
    if (bad) return;
    // Only what changed, so saving an hour never puts back a place someone else just moved.
    const change = {
      ...(placeChanged && { place: { meetupText, meetupPoint } }),
      ...(time !== opened.meetupTime && { meetupTime: time }),
    };
    close(() => Object.keys(change).length > 0 && act({ type: 'setMeetup', ...change }));
  };

  return (
    <Sheet
      title={he.links.meetup}
      subtitle={he.links.meetupSubtitle}
      onClose={close}
      footer={
        <PillButton
          label={he.links.save}
          size="lg"
          wide
          disabled={bad}
          {...testId('trip-meetup-save')}
          onPress={save}
        />
      }
    >
      {/* An API from before the hour never sends it, and would drop one. */}
      {(opened.meetupTime as string | null | undefined) !== undefined && (
        <View style={styles.time}>
          {/* The tile grows to fill a row of them; here it is on its own. */}
          <View style={styles.timeRow}>
            <TimeField
              label={he.links.meetupTimeField(formatShort(trip.startsOn))}
              said={he.links.meetupTimeValue(time ?? undefined)}
              value={time ?? undefined}
              onChange={setTime}
              testID="trip-meetup-time"
            />
          </View>
          {time && (
            <PillButton
              label={he.links.clearMeetupTime}
              variant="quiet"
              size="sm"
              onPress={() => setTime(null)}
              style={styles.clear}
              {...testId('trip-meetup-time-clear')}
            />
          )}
        </View>
      )}
      <TextField
        label={he.links.meetupName}
        hint={he.links.meetupHint}
        value={meetup}
        onChangeText={setMeetup}
        placeholder={he.links.meetupPlaceholder}
        maxLength={MEETUP_MAX}
        error={bad ? he.links.badMeetup : undefined}
        {...testId('trip-meetup-name')}
      />
      <MeetupMap
        point={point}
        onPoint={setPoint}
        onName={(name) => !meetup.trim() && setMeetup(name.slice(0, MEETUP_MAX))}
      />
    </Sheet>
  );
}

const styles = StyleSheet.create({
  time: { gap: space[2] },
  timeRow: { flexDirection: 'row' },
  clear: { alignSelf: 'flex-start' },
});
