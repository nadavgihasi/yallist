import type { Expense } from '@yallist/domain';
import { onlineManager } from '@tanstack/react-query';
import { router } from 'expo-router';

import { showToast } from '@/components/Toast';
import { he } from '@/i18n/he';
import { statusOf } from '@/lib/api';
import { newId } from '@/lib/newId';
import {
  dropDraft,
  findDraft,
  keepDraft,
  refuseDraft,
  type ExpenseDraft,
  type MoneyDraft,
} from '@/state/moneyDrafts';
import { uploadReceipt } from '@/state/receipts';
import type { Action } from '@/state/reducer';
import { queryClient } from '@/state/store';
import { awaitAnswer, tripKey } from '@/state/trips';
import type { TripData } from '@/state/types';

import { arrived, draftForm } from './draftState';
import { savedValues } from './expenseChanges';

/**
 * Sends a money form's change and keeps what was typed until the API takes it. Only then `saved`
 * says so; a refusal says it wasn't saved and offers the form again.
 */
export function sendDraft(
  act: (action: Action) => void,
  draft: MoneyDraft,
  action: Action,
  saved?: (answer: unknown) => void,
) {
  keepDraft(draft);
  awaitAnswer(action, {
    onSaved: (answer) => {
      // Signed out meanwhile: it's no longer this person's to hear about.
      if (!findDraft(draft.id)) return;
      dropDraft(draft.id);
      saved?.(answer);
    },
    onError: (error) => {
      // The session ended, which cleared the drafts and has its own message.
      if (!findDraft(draft.id)) return true;
      // 410: this very row was added, then deleted, while its answer was lost.
      const id = statusOf(error) === 410 ? newId() : draft.id;
      refuseDraft(draft.id, id);
      showToast(he.drafts.refused[draft.kind], 'error', {
        label: he.drafts.fix,
        spoken: he.drafts.fixSpoken[draft.kind],
        onPress: () => openDraft(id),
      });
      return true;
    },
    onWaiting: () => {
      // A run says so on the list itself.
      if (draft.kind !== 'run' && findDraft(draft.id)) showToast(he.drafts.waiting);
    },
  });
  act(action);
  // A run has no word of its own: the list shows it, and says so while it waits.
  if (draft.kind !== 'run')
    showToast(onlineManager.isOnline() ? he.drafts.sending : he.drafts.waiting);
}

/**
 * Changes an expense that arrived the first time, before it was corrected: only the answer was
 * lost. The correction is a draft of its own, so a refusal doesn't lose it.
 */
export function correctExpense(
  act: (action: Action) => void,
  saved: Expense,
  typed: Omit<ExpenseDraft, 'id' | 'expenseId' | 'opened' | 'changes'>,
  said: () => void,
) {
  const { description, paidBy, spentOn, amountAgorot, shares, parts, weights } = typed.values;
  const changes = { description, paidBy, spentOn, amountAgorot, shares, parts, weights };
  sendDraft(
    act,
    // Its row's own id: sent as a new expense, it would find that row again.
    { ...typed, id: saved.id, expenseId: saved.id, opened: savedValues(saved), changes },
    { type: 'editExpense', expenseId: saved.id, changes },
    said,
  );
}

/** Sends a photo to an expense that is already saved. */
export function sendReceipt(tripId: string, expenseId: string, uri: string) {
  void uploadReceipt(tripId, expenseId, uri).then(
    (ok) => ok || showToast(he.receipt.failedToast, 'error'),
  );
}

/** Drops a draft that reached the trip after all, and sends the photo that waited for the answer. */
export function settleArrived(draft: MoneyDraft, data: TripData): boolean {
  const found = arrived(draft, data);
  if (!found.arrived) return false;
  dropDraft(draft.id);
  const receipt = draft.kind !== 'payment' && draft.receipt;
  if (receipt && found.expense && !found.expense.hasReceipt) {
    sendReceipt(draft.tripId, found.expense.id, receipt);
  }
  showToast(he.drafts.arrived[draft.kind], 'success');
  return true;
}

/** Opens the form a refused draft came from, on what was typed. */
export function openDraft(id: string) {
  const draft = findDraft(id);
  const data = draft && queryClient.getQueryData<TripData>(tripKey(draft.tripId));
  // One that isn't refused may be on its way, its row on screen only because it waits: that
  // would pass for saved.
  if (!draft?.refused || !data || settleArrived(draft, data)) return;
  const params = { tripId: draft.tripId, draft: id };
  const to = draftForm(draft, data);
  if (to.form === 'edit') {
    router.push({
      pathname: '/trips/[tripId]/expenses/[expenseId]/edit',
      params: { ...params, expenseId: to.expenseId },
    });
  } else if (to.form === 'payment') {
    router.push({ pathname: '/trips/[tripId]/payments/new', params });
  } else if (to.form === 'run') {
    router.push({ pathname: '/trips/[tripId]/shop/finish', params });
  } else {
    router.push({ pathname: '/trips/[tripId]/expenses/new', params });
  }
}
