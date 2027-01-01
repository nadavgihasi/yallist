import { useLocalSearchParams } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import type { Meal } from '@yallist/domain';

import { showToast } from '@/components/Toast';
import { useCloseSheet } from '@/features/trip/closeSheet';
import { deriveTrip } from '@/features/trip/derive';
import { MealForm } from '@/features/trip/MealForm';
import { mealEdit } from '@/features/trip/meals';
import { requestReveal } from '@/features/trip/reveal';
import { he } from '@/i18n/he';
import { countdown } from '@/lib/dates';
import { useToday } from '@/lib/useToday';
import type { Action } from '@/state/reducer';
import { useMe } from '@/state/store';
import { awaitAnswer, useTripAction, useTripQuery } from '@/state/trips';
import type { TripData } from '@/state/types';

/** Edits or deletes a meal. */
export default function MealSheet() {
  const { tripId, mealId } = useLocalSearchParams<{ tripId: string; mealId: string }>();
  const query = useTripQuery(tripId);
  const data = query.data;
  const close = useCloseSheet(tripId);
  const now = useToday();
  // Without `meals`, the API is from before them.
  const meals = data?.meals;
  const meal = meals?.find((m) => m.id === mealId);
  const shut = data
    ? !meals || countdown(data.trip.startsOn, data.trip.endsOn, now).phase === 'after'
    : query.isError;
  const gone = !!meals && !meal;
  // A meal that never was (an old link) wasn't deleted just now.
  const seen = useRef(false);
  useEffect(() => {
    if (meal) seen.current = true;
  }, [meal]);
  // `close` runs once: deleting it here closes the sheet first, and says so itself.
  useEffect(() => {
    if (shut) close();
    else if (gone) close(() => seen.current && showToast(he.meals.deleted));
  }, [shut, gone, close]);
  if (!data || !meal || shut) return null;
  return <Edit data={data} meal={meal} close={close} />;
}

function Edit({
  data,
  meal,
  close,
}: {
  data: TripData;
  meal: Meal;
  close: (then?: () => void) => void;
}) {
  const tripId = data.trip.id;
  const act = useTripAction(tripId);
  const me = useMe().userId;
  // As the form first showed it: a refetch replaces `meal`, and Save compares with this.
  const [opened] = useState(meal);
  const remove = () =>
    close(() => {
      const action: Action = { type: 'deleteMeal', mealId: meal.id };
      // `useTripAction` shows the error.
      awaitAnswer(action, { onSaved: () => showToast(he.meals.deleted), onError: () => {} });
      act(action);
    });
  return (
    <MealForm
      dates={data.trip}
      view={deriveTrip(data, me)}
      me={me}
      initial={opened}
      onSave={(fields) =>
        close(() => {
          const edit = mealEdit(opened, fields);
          if (!edit) return;
          act({ type: 'editMeal', mealId: meal.id, ...edit });
          requestReveal(tripId, { kind: 'meal', id: meal.id });
        })
      }
      onDelete={remove}
      hasItems={!!meal.takesItems && data.items.some((i) => i.mealId === meal.id)}
      onClose={close}
    />
  );
}
