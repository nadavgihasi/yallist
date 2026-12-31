import { isMeetupPlace, MEETUP_MAX, STAY_NOTE_MAX } from '@yallist/domain';
import { useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { Platform, StyleSheet, useWindowDimensions, View } from 'react-native';

import { TextField } from '@/components/Fields';
import { PillButton } from '@/components/PillButton';
import { Sheet } from '@/components/Sheet';
import { TimeField } from '@/components/TimeField';
import { useCloseSheet } from '@/features/trip/closeSheet';
import { stayChanges } from '@/features/trip/stay';
import { he } from '@/i18n/he';
import { formatTiny } from '@/lib/dates';
import { testId } from '@/lib/testId';
import { useTrip, useTripAction } from '@/state/trips';
import type { TripData } from '@/state/types';
import { space } from '@/theme';

/** Sets where the group sleeps (organizers): the place, the hours to come and go, and a note. */
export default function TripStay() {
  const { tripId } = useLocalSearchParams<{ tripId: string }>();
  const data = useTrip(tripId);
  // The fields copy the trip once, when they mount: opened by URL, wait for it first. An older API
  // doesn't send them, and would drop what's written.
  if (!data?.trip.stay) return null;
  return <Form trip={data.trip} />;
}

function Form({ trip }: { trip: TripData['trip'] }) {
  const close = useCloseSheet(trip.id);
  const act = useTripAction(trip.id);
  const narrow = useWindowDimensions().width < 360;
  // As the form first showed it: a refetch replaces `trip`, and Save compares with this.
  const [opened] = useState(trip.stay);
  const [place, setPlace] = useState(opened.place ?? '');
  const [checkIn, setCheckIn] = useState(opened.checkIn);
  const [checkOut, setCheckOut] = useState(opened.checkOut);
  const [note, setNote] = useState(opened.note ?? '');

  const bad = place.trim() !== '' && !isMeetupPlace(place);
  const save = () => {
    if (bad) return;
    // Only what changed, so it never puts back what someone else just wrote.
    const stay = stayChanges(opened, { place, checkIn, checkOut, note });
    close(() => Object.keys(stay).length > 0 && act({ type: 'setStay', stay }));
  };

  return (
    <Sheet
      title={he.stay.title}
      subtitle={he.stay.subtitle}
      onClose={close}
      footer={
        <PillButton
          label={he.links.save}
          size="lg"
          wide
          disabled={bad}
          {...testId('trip-stay-save')}
          onPress={save}
        />
      }
    >
      <TextField
        label={he.stay.name}
        hint={he.stay.nameHint}
        value={place}
        onChangeText={setPlace}
        placeholder={he.stay.namePlaceholder}
        maxLength={MEETUP_MAX}
        error={bad ? he.links.badMeetup : undefined}
        {...testId('trip-stay-name')}
      />
      <View style={[styles.hours, narrow && styles.stacked]}>
        <Hour
          label={he.stay.checkInField(formatTiny(trip.startsOn))}
          said={he.stay.checkInValue(checkIn)}
          clearLabel={he.stay.clearIn}
          value={checkIn}
          onChange={setCheckIn}
          narrow={narrow}
          id="trip-stay-check-in"
        />
        <Hour
          label={he.stay.checkOutField(formatTiny(trip.endsOn))}
          said={he.stay.checkOutValue(checkOut)}
          clearLabel={he.stay.clearOut}
          value={checkOut}
          onChange={setCheckOut}
          narrow={narrow}
          id="trip-stay-check-out"
        />
      </View>
      <TextField
        label={he.stay.note}
        hint={he.stay.noteHint}
        value={note}
        onChangeText={setNote}
        multiline
        maxLength={STAY_NOTE_MAX}
        style={styles.note}
        {...testId('trip-stay-note-field')}
      />
    </Sheet>
  );
}

/** An hour, with a way to take it back once it's set. */
function Hour({
  label,
  said,
  clearLabel,
  value,
  onChange,
  narrow,
  id,
}: {
  label: string;
  said: string;
  clearLabel: string;
  value: string | null;
  onChange: (value: string | null) => void;
  narrow: boolean;
  id: string;
}) {
  return (
    <View style={[styles.hour, !narrow && styles.half]}>
      {/* The tile grows to fill a row. */}
      <View style={styles.tile}>
        <TimeField
          label={label}
          said={said}
          value={value ?? undefined}
          // A cleared time input on the web gives an empty text.
          onChange={(time) => onChange(time || null)}
          testID={id}
        />
      </View>
      {value && (
        <PillButton
          label={he.stay.clear}
          accessibilityLabel={clearLabel}
          variant="quiet"
          size="sm"
          onPress={() => onChange(null)}
          style={styles.clear}
          {...testId(`${id}-clear`)}
        />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  hours: { flexDirection: 'row', gap: space[2] },
  stacked: { flexDirection: 'column' },
  hour: { gap: space[2] },
  half: { flex: 1 },
  tile: { flexDirection: 'row' },
  clear: { alignSelf: 'flex-start' },
  note: {
    minHeight: 112,
    maxHeight: 208,
    paddingVertical: space[3],
    textAlignVertical: 'top',
    // A phone's field grows with its text by itself; a browser's has to be told.
    ...(Platform.OS === 'web' && ({ fieldSizing: 'content' } as object)),
  },
});
