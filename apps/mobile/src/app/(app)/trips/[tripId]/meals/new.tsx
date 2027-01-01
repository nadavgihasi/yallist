import { useLocalSearchParams } from 'expo-router';
import { useEffect } from 'react';

import { useCloseSheet } from '@/features/trip/closeSheet';
import { deriveTrip } from '@/features/trip/derive';
import { MealForm } from '@/features/trip/MealForm';
import { spotFrom } from '@/features/trip/meals';
import { requestReveal } from '@/features/trip/reveal';
import { countdown } from '@/lib/dates';
import { newId } from '@/lib/newId';
import { useToday } from '@/lib/useToday';
import { useMe } from '@/state/store';
import { useTrip, useTripAction } from '@/state/trips';

/** A new meal, on the `day` and `slot` it was opened from. */
export default function NewMeal() {
  const { tripId, day, slot } = useLocalSearchParams<{
    tripId: string;
    day?: string;
    slot?: string;
  }>();
  const data = useTrip(tripId);
  const close = useCloseSheet(tripId);
  const act = useTripAction(tripId);
  const me = useMe().userId;
  const now = useToday();
  // Without `meals`, the API is from before them.
  const meals = data?.meals;
  const shut =
    data !== undefined &&
    (!meals || countdown(data.trip.startsOn, data.trip.endsOn, now).phase === 'after');
  useEffect(() => {
    if (shut) close();
  }, [shut, close]);
  if (!data || !meals || shut) return null;
  return (
    <MealForm
      dates={data.trip}
      view={deriveTrip(data, me)}
      me={me}
      initial={{ ...spotFrom({ day, slot }, meals, data.trip, now), name: '', cooks: [] }}
      onSave={(fields) =>
        close(() => {
          const meal = { id: newId(), ...fields };
          act({ type: 'addMeal', meal });
          requestReveal(tripId, { kind: 'meal', id: meal.id });
        })
      }
      onClose={close}
    />
  );
}
