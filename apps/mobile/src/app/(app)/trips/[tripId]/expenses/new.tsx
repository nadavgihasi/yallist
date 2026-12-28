import { useLocalSearchParams } from 'expo-router';

import { ExpenseForm } from '@/features/trip/ExpenseForm';
import { useTrip } from '@/state/trips';

export default function AddExpense() {
  // `car` is the driver of the car whose costs this splits.
  const { tripId, car } = useLocalSearchParams<{ tripId: string; car?: string }>();
  const data = useTrip(tripId);
  if (!data) return null;
  return <ExpenseForm data={data} carId={car} />;
}
