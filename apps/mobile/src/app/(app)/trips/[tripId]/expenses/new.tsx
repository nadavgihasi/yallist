import { useLocalSearchParams } from 'expo-router';
import { useState } from 'react';

import { ExpenseForm } from '@/features/trip/ExpenseForm';
import { findDraft } from '@/state/moneyDrafts';
import { useTrip } from '@/state/trips';

export default function AddExpense() {
  // `car` is the driver of the car whose costs this splits.
  // `draft`: one the API refused, to fix and send again.
  const params = useLocalSearchParams<{ tripId: string; car?: string; draft?: string }>();
  const { tripId } = params;
  // As it was when the form opened: saving it again changes it.
  const [found] = useState(() => findDraft(params.draft));
  const draft = found?.kind === 'payment' ? undefined : found;
  const car = draft?.kind === 'expense' ? draft.carId : params.car;
  const data = useTrip(tripId);
  if (!data) return null;
  return <ExpenseForm data={data} carId={car} draft={draft} />;
}
