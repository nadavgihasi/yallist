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
import { changedFields } from '@/features/trip/tripChanges';
import { he } from '@/i18n/he';
import { endAfterMovingStart } from '@/lib/dates';
import { testId } from '@/lib/testId';
import { useTrip, useTripAction } from '@/state/trips';
import type { TripData } from '@/state/types';
import { colors, space } from '@/theme';

/**
 * Edits the trip's name and dates (organizers): saves what was changed, the name trimmed, and
 * closes the sheet. Moving the start keeps the end after it. Where the group meets is its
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
  // As the form first showed it: a refetch replaces `trip`, and Save compares with this.
  const [opened] = useState(trip);
  const [name, setName] = useState(opened.name);
  const [startsOn, setStartsOn] = useState(opened.startsOn);
  const [endsOn, setEndsOn] = useState(opened.endsOn);

  const ready = name.trim().length > 0;
  const changes = changedFields(opened, { name, startsOn, endsOn });
  const save = () => {
    if (!ready) return;
    close(() => Object.keys(changes).length > 0 && act({ type: 'editTrip', ...changes }));
  };

  return (
    <Sheet
      title={he.renameTrip.title}
      subtitle={he.renameTrip.hint}
      onClose={close}
      footer={
        <PillButton
          once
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
