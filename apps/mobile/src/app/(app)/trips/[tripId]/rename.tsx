import { TRIP_NAME_MAX } from '@yallist/domain';
import { useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { DateField } from '@/components/DateField';
import { TextField, fieldStyles } from '@/components/Fields';
import { Icon } from '@/components/Icon';
import { PillButton } from '@/components/PillButton';
import { Sheet } from '@/components/Sheet';
import { useCloseSheet } from '@/features/trip/closeSheet';
import { he } from '@/i18n/he';
import { endAfterMovingStart } from '@/lib/dates';
import { testId } from '@/lib/testId';
import { useTrip, useTripAction } from '@/state/trips';
import type { TripData } from '@/state/types';
import { colors, space } from '@/theme';

/**
 * Edits the trip's name and dates (organizers): saves the trimmed name and closes the sheet,
 * nothing if unchanged. Moving the start keeps the end after it. Where the group meets is its
 * own section of the ניהול tab.
 */
export default function EditTrip() {
  const { tripId } = useLocalSearchParams<{ tripId: string }>();
  const data = useTrip(tripId);
  // The fields copy the trip once, when they mount: opened by URL, wait for it first.
  if (!data) return null;
  return <Form trip={data.trip} />;
}

function Form({ trip }: { trip: TripData['trip'] }) {
  const close = useCloseSheet(trip.id);
  const act = useTripAction(trip.id);
  const [name, setName] = useState(trip.name);
  const [startsOn, setStartsOn] = useState(trip.startsOn);
  const [endsOn, setEndsOn] = useState(trip.endsOn);

  const trimmed = name.trim();
  const ready = trimmed.length > 0;
  const changed = trimmed !== trip.name || startsOn !== trip.startsOn || endsOn !== trip.endsOn;
  const save = () => {
    if (!ready) return;
    close(() => changed && act({ type: 'editTrip', name: trimmed, startsOn, endsOn }));
  };

  return (
    <Sheet
      title={he.renameTrip.title}
      subtitle={he.renameTrip.hint}
      onClose={close}
      footer={
        <PillButton
          label={he.renameTrip.save}
          size="lg"
          wide
          icon={<Icon name="check" size={18} color={colors.onPrimary} />}
          disabled={!ready}
          {...testId('trip-rename-save')}
          onPress={save}
        />
      }
    >
      <View style={styles.form}>
        <TextField
          label={he.renameTrip.label}
          value={name}
          onChangeText={setName}
          placeholder={he.renameTrip.placeholder}
          maxLength={TRIP_NAME_MAX}
          autoFocus
          returnKeyType="done"
          onSubmitEditing={save}
          {...testId('trip-rename-name')}
        />
        <View style={styles.field}>
          <Text style={fieldStyles.label}>{he.newTrip.when}</Text>
          <View style={styles.dates}>
            <DateField
              label={he.newTrip.from}
              value={startsOn}
              onChange={(iso) => {
                setEndsOn(endAfterMovingStart(startsOn, endsOn, iso));
                setStartsOn(iso);
              }}
            />
            <DateField label={he.newTrip.to} value={endsOn} min={startsOn} onChange={setEndsOn} />
          </View>
        </View>
      </View>
    </Sheet>
  );
}

const styles = StyleSheet.create({
  form: { gap: space[4] },
  field: { gap: space[2] },
  dates: { flexDirection: 'row', gap: space[2] },
});
