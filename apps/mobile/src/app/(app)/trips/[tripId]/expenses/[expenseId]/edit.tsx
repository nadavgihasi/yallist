import { useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';

import { useCloseSheet } from '@/features/trip/closeSheet';
import { ExpenseForm } from '@/features/trip/ExpenseForm';
import { findDraft } from '@/state/moneyDrafts';
import { useTrip } from '@/state/trips';

/** Fixes an expense in place (the add-expense sheet, prefilled). */
export default function EditExpense() {
  const { tripId, expenseId, ...params } = useLocalSearchParams<{
    tripId: string;
    expenseId: string;
    draft?: string;
  }>();
  // An edit the API refused, as it was when the form opened.
  const [found] = useState(() => findDraft(params.draft));
  const draft = found?.kind === 'payment' ? undefined : found;
  const data = useTrip(tripId);
  const expense = data?.expenses.find((e) => e.id === expenseId);
  const close = useCloseSheet(tripId);
  // Deleted meanwhile.
  useEffect(() => {
    if (data && !expense) close();
  }, [data, expense, close]);
  if (!data || !expense) return null;
  return <ExpenseForm data={data} expense={expense} draft={draft} />;
}
