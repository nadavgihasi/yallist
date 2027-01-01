import { CAR_PLACE_MAX, CAR_SEATS_MAX, seatsNeeded, seatsTaken, type Rides } from '@yallist/domain';
import { useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { TextField, fieldStyles } from '@/components/Fields';
import { Icon } from '@/components/Icon';
import { PillButton } from '@/components/PillButton';
import { Sheet } from '@/components/Sheet';
import { TimeField } from '@/components/TimeField';
import { showToast } from '@/components/Toast';
import { StepButton, stepperStyles } from '@/features/trip/ClaimStepper';
import { useCloseSheet } from '@/features/trip/closeSheet';
import { deriveTrip } from '@/features/trip/derive';
import { he } from '@/i18n/he';
import { countdown, formatShort } from '@/lib/dates';
import { testId } from '@/lib/testId';
import { useToday } from '@/lib/useToday';
import type { Action } from '@/state/reducer';
import { useMe } from '@/state/store';
import { awaitAnswer, useTrip, useTripAction } from '@/state/trips';
import type { TripData } from '@/state/types';
import { colors, fonts, space, type } from '@/theme';

/** Seats a new car starts with: a regular car, without the driver or who comes with them. */
const DEFAULT_SEATS = 3;

/** Offers my car, or edits or deletes it when I already drive. */
export default function CarSheet() {
  const { tripId } = useLocalSearchParams<{ tripId: string }>();
  const data = useTrip(tripId);
  const close = useCloseSheet(tripId);
  const now = useToday();
  // Over: the rides only tell who went. Without `rides`, the API is from before them.
  const rides = data?.rides;
  const shut =
    data !== undefined &&
    (!rides || countdown(data.trip.startsOn, data.trip.endsOn, now).phase === 'after');
  useEffect(() => {
    if (shut) close();
  }, [shut, close]);
  if (!data || !rides || shut) return null;
  return <Form data={data} rides={rides} close={close} />;
}

function Form({
  data,
  rides,
  close,
}: {
  data: TripData;
  rides: Rides;
  close: (then?: () => void) => void;
}) {
  const me = useMe().userId;
  const act = useTripAction(data.trip.id);
  const view = deriveTrip(data, me);
  const car = rides.cars.find((c) => c.driverId === me);
  // As the form first showed it: a refetch replaces `rides`, and Save compares with this.
  const [opened] = useState(car);
  // Who comes with me sits in the car too, and takes none of the seats offered.
  const companions = seatsNeeded(rides.companions, me) - 1;
  const [picked, setSeats] = useState(opened?.seats ?? Math.max(1, DEFAULT_SEATS - companions));
  const [place, setPlace] = useState(opened?.place ?? '');
  const [leavesAt, setLeavesAt] = useState(opened?.leavesAt);
  const [confirming, setConfirming] = useState(false);
  // Read live: someone may get in while the form is open.
  const taken = car ? seatsTaken(car, rides.companions) : 0;
  // An older API may have overfilled the car past what can be offered.
  const min = Math.min(CAR_SEATS_MAX, Math.max(1, taken));
  const seats = Math.max(picked, min);
  const seatedWith = opened ? undefined : rides.cars.find((c) => c.riders.includes(me));

  /** Sends the change, with `toast` once the API agreed to it. */
  const send = (action: Action, toast: () => void) => {
    // `useTripAction` shows the error.
    awaitAnswer(action, { onSaved: toast, onError: () => {} });
    act(action);
  };
  const save = () => {
    const ride = {
      kind: 'car' as const,
      seats,
      place: place.trim() || null,
      leavesAt: leavesAt ?? null,
    };
    const unchanged =
      opened &&
      ride.seats === opened.seats &&
      ride.place === (opened.place ?? null) &&
      ride.leavesAt === (opened.leavesAt ?? null);
    close(() => {
      if (unchanged) return;
      send({ type: 'setRide', ride }, () =>
        showToast(opened ? he.rides.toasts.saved : he.rides.toasts.added, 'success'),
      );
    });
  };
  const remove = () =>
    close(() => send({ type: 'dropRide', kind: 'car' }, () => showToast(he.rides.toasts.deleted)));

  return (
    <Sheet
      title={opened ? he.rides.sheet.editTitle : he.rides.sheet.newTitle}
      onClose={close}
      footer={
        confirming ? (
          <View style={styles.confirm}>
            <Text style={styles.confirmTitle} accessibilityRole="alert">
              {he.rides.sheet.confirmTitle}
            </Text>
            <Text style={styles.caption}>{he.rides.sheet.confirmText(taken)}</Text>
            <View style={styles.confirmButtons}>
              <PillButton
                label={he.rides.sheet.confirmDelete}
                variant="danger"
                icon={<Icon name="trash" size={18} color={colors.brandStrong} />}
                onPress={remove}
                {...testId('car-delete-confirm')}
              />
              <PillButton
                label={he.rides.sheet.cancel}
                variant="quiet"
                onPress={() => setConfirming(false)}
                {...testId('car-delete-cancel')}
              />
            </View>
          </View>
        ) : (
          <>
            <PillButton
              label={opened ? he.rides.sheet.save : he.rides.sheet.add}
              size="lg"
              wide
              onPress={save}
              {...testId('car-save')}
            />
            {opened && (
              <PillButton
                label={he.rides.sheet.delete}
                variant="danger"
                wide
                icon={<Icon name="trash" size={18} color={colors.brandStrong} />}
                onPress={() => setConfirming(true)}
                {...testId('car-delete')}
              />
            )}
          </>
        )
      }
    >
      <View style={styles.field}>
        <Text style={fieldStyles.label}>
          {he.rides.sheet.seats}
          <Text style={styles.hint}>
            {' '}
            {companions ? he.rides.sheet.seatsHintWith : he.rides.sheet.seatsHint}
          </Text>
        </Text>
        <View style={[stepperStyles.stepper, styles.stepper]}>
          <StepButton
            icon="plus"
            label={he.rides.sheet.moreSeats}
            disabled={seats >= CAR_SEATS_MAX}
            onPress={() => setSeats(seats + 1)}
            testID="car-seats-plus"
          />
          <Text
            style={stepperStyles.count}
            accessibilityLabel={he.rides.sheet.seatsCount(seats)}
            aria-live="polite"
            {...testId('car-seats-count')}
          >
            {seats}
          </Text>
          <StepButton
            icon="minus"
            label={he.rides.sheet.fewerSeats}
            disabled={seats <= min}
            onPress={() => setSeats(seats - 1)}
            testID="car-seats-minus"
          />
        </View>
        {taken > 0 && seats === min && (
          <Text style={styles.caption}>{he.rides.sheet.atMin(taken)}</Text>
        )}
      </View>
      <TextField
        label={he.rides.sheet.place}
        hint={he.rides.sheet.optional}
        value={place}
        onChangeText={setPlace}
        placeholder={he.rides.sheet.placePlaceholder}
        maxLength={CAR_PLACE_MAX}
        returnKeyType="done"
        onSubmitEditing={save}
        {...testId('car-place')}
      />
      <View style={styles.time}>
        {/* The tile grows to fill a row of them; here it is on its own. */}
        <View style={styles.timeRow}>
          <TimeField
            label={he.rides.sheet.time(formatShort(data.trip.startsOn))}
            said={he.rides.sheet.timeValue(leavesAt)}
            value={leavesAt}
            onChange={setLeavesAt}
            testID="car-time"
          />
        </View>
        {leavesAt && (
          <PillButton
            label={he.rides.sheet.clearTime}
            variant="quiet"
            size="sm"
            onPress={() => setLeavesAt(undefined)}
            style={styles.clear}
            {...testId('car-time-clear')}
          />
        )}
      </View>
      {seatedWith && (
        <Text style={styles.caption}>
          {(companions ? he.rides.sheet.leavesSeats : he.rides.sheet.leavesSeat)(
            view.displayNameOf(seatedWith.driverId),
          )}
        </Text>
      )}
    </Sheet>
  );
}

const styles = StyleSheet.create({
  field: { gap: space[2] },
  hint: { fontFamily: fonts.regular, color: colors.inkMuted },
  stepper: { alignSelf: 'flex-start' },
  time: { gap: space[2] },
  timeRow: { flexDirection: 'row' },
  clear: { alignSelf: 'flex-start' },
  caption: { ...type.caption, color: colors.inkMuted },
  confirm: { gap: space[2] },
  confirmTitle: { ...type.itemTitle, color: colors.ink },
  confirmButtons: { flexDirection: 'row', gap: space[2], flexWrap: 'wrap' },
});
