import {
  onlineManager,
  useIsMutating,
  useMutation,
  useMutationState,
  useQuery,
  useQueryClient,
} from '@tanstack/react-query';
import { router } from 'expo-router';
import { parseResponse, type InferRequestType, type InferResponseType } from 'hono/client';
import { useCallback, useEffect } from 'react';

import { showToast } from '@/components/Toast';
import { oldTripData } from '@/features/trip/bringAgain';
import { weightsDropped } from '@/features/trip/peopleSplit';
import { he } from '@/i18n/he';
import { api, sessionToken, statusOf } from '@/lib/api';
import { isOwnEvent, REALTIME_HOST, watch } from '@/lib/realtime';

import { connectionLost } from './connection';
import { activityKey } from './moneyHistory';
import { uploadReceipt } from './receipts';
import { applyAction, type Action, type ItemChanges, type NewCategory } from './reducer';
import { refusalText } from './refusal';
import { useMe } from './store';
import type { TripData } from './types';
import { rollBack, type Waiting } from './waiting';

/**
 * Query keys. Everything about one trip is one query, so a "trip changed" event (realtime)
 * only needs to refetch `tripKey(id)`, with the money history (`activityKey`) if it is open, and
 * mark `tripsKey` (the home screen's) stale.
 */
export const tripsKey = ['trips'] as const;
export const tripKey = (tripId: string) => ['trip', tripId] as const;

/**
 * Every trip of mine, in full: a heavy request. `subscribed: false` while its screen is out of
 * sight (home under an open trip): then invalidating it only marks it stale, and it refetches
 * when the screen is back, if stale by then.
 */
export const useTrips = ({ subscribed = true } = {}) =>
  useQuery({ queryKey: tripsKey, queryFn: () => parseResponse(api.trips.$get()), subscribed });

const tripOptions = (tripId: string) => ({
  queryKey: tripKey(tripId),
  queryFn: () => parseResponse(api.trips[':tripId'].$get({ param: { tripId } })),
});

/** `subscribed` as in `useTrips`. */
export const useTripQuery = (tripId: string, { subscribed = true } = {}) =>
  useQuery({ ...tripOptions(tripId), subscribed });

/**
 * The trip this one was started from, to read what I brought then. Nothing if I'm not on it (the
 * API answers 404); offline, the copy saved on the device. `loading` while the answer may still
 * come.
 */
export function useOldTrip(tripId: string | undefined, enabled: boolean) {
  const query = useQuery({
    ...tripOptions(tripId ?? ''),
    enabled: enabled && !!tripId,
    // A finished trip hardly changes.
    staleTime: 24 * 60 * 60 * 1000,
    // Or a 404 would be asked again on every tab switch.
    retryOnMount: false,
  });
  return {
    data: oldTripData(query.data, statusOf(query.error)),
    // Not while offline with nothing saved: that waits for no one.
    loading: query.isLoading,
  };
}

/**
 * Keeps the trip fresh while its screen is open: other members' changes arrive as events on its
 * realtime channel, and each one refetches the trip. The home list only goes stale: it refetches
 * when home is shown again (`useTrips`). Only while the trip loads fine: not for a trip we can't
 * open, and offline the refetch on reconnect re-enables it. Screens open on the same trip (the
 * shop run over the trip) share one subscription (`watch`).
 */
export function useTripUpdates(tripId: string, enabled: boolean) {
  const queryClient = useQueryClient();
  useEffect(() => {
    if (!REALTIME_HOST || !enabled) return;
    const key = tripKey(tripId);
    const refresh = () => {
      // While a change of ours is pending, its onSettled refetches after the last; refetching
      // now would briefly show the server without the queued changes.
      if (queryClient.isMutating({ mutationKey: key })) return;
      void queryClient.invalidateQueries({ queryKey: key });
      void queryClient.invalidateQueries({ queryKey: activityKey(tripId) });
      void queryClient.invalidateQueries({ queryKey: tripsKey, refetchType: 'none' });
    };
    return watch({
      host: REALTIME_HOST,
      channel: `/trips/${tripId}`,
      token: sessionToken,
      // Our own changes publish events too, marked with our client id: their onSettled already
      // refetched. Other sessions of the same user have other ids, so they still refresh.
      onEvent: (event) => isOwnEvent(event) || refresh(),
      onSubscribed: refresh,
    });
  }, [queryClient, tripId, enabled]);
}

/** The trip, once loaded. The trip screen handles loading and errors; sheets above it use this. */
export const useTrip = (tripId: string): TripData | undefined => useTripQuery(tripId).data;

type NewTrip = InferRequestType<typeof api.trips.$post>['json'];

/** What follows a new trip, however it was made. */
function useTripCreated() {
  const queryClient = useQueryClient();
  return {
    onSuccess: (data: InferResponseType<typeof api.trips.$post, 201>) => {
      // Opens without another round trip; a new trip has nothing to settle.
      queryClient.setQueryData(tripKey(data.trip.id), { ...data, balances: {}, transfers: [] });
      void queryClient.invalidateQueries({ queryKey: tripsKey });
    },
    onError: () => showToast(he.errors.failed, 'error'),
  };
}

export function useCreateTrip() {
  return useMutation({
    // Fails at once with no signal, rather than waiting with the screen open.
    networkMode: 'always',
    mutationFn: (json: NewTrip) => parseResponse(api.trips.$post({ json })),
    ...useTripCreated(),
  });
}

type DuplicateTrip = InferRequestType<(typeof api.trips)[':tripId']['duplicate']['$post']>['json'];

/** A new trip with the lists of `from`. */
export function useDuplicateTrip() {
  return useMutation({
    networkMode: 'always',
    mutationFn: ({ from, ...json }: DuplicateTrip & { from: string }) =>
      parseResponse(api.trips[':tripId'].duplicate.$post({ param: { tripId: from }, json })),
    ...useTripCreated(),
  });
}

/** Home, and the trip out of the caches: what's left once it's gone (deleted, or we were removed). */
export function useLeaveTrip(tripId: string) {
  const queryClient = useQueryClient();
  return useCallback(
    (message: string) => {
      router.dismissTo('/');
      showToast(message);
      // After leaving the screen, so its query isn't refetched for a trip that's gone.
      setTimeout(() => {
        queryClient.removeQueries({ queryKey: tripKey(tripId) });
        void queryClient.invalidateQueries({ queryKey: tripsKey });
      });
    },
    [queryClient, tripId],
  );
}

/** Deletes the trip for everyone (organizers), then goes home. */
export function useDeleteTrip(tripId: string) {
  const leave = useLeaveTrip(tripId);
  return useMutation({
    // Fails at once with no signal, rather than waiting with the sheet open.
    networkMode: 'always',
    // Under the trip's key: its realtime refresh waits while this is pending.
    mutationKey: [...tripKey(tripId), 'delete'],
    mutationFn: () => parseResponse(api.trips[':tripId'].$delete({ param: { tripId } })),
    onSuccess: () => leave(he.deleteTrip.deleted),
    onError: () => showToast(he.errors.failed, 'error'),
  });
}

/** The user leaves the trip (POST /trips/:id/leave), then goes home. */
export function useExitTrip(tripId: string) {
  const leave = useLeaveTrip(tripId);
  const queryClient = useQueryClient();
  const key = tripKey(tripId);
  return useMutation({
    // Under the trip's key: its realtime refresh waits while this is pending.
    mutationKey: [...key, 'leave'],
    // In line with the trip's changes (`useTripAction`): leaving right after making someone else
    // an organizer must reach the server after it, or it's refused.
    scope: { id: key.join('/') },
    mutationFn: () => parseResponse(api.trips[':tripId'].leave.$post({ param: { tripId } })),
    onSuccess: () => leave(he.leaveTrip.left),
    onError: () => {
      showToast(he.errors.failed, 'error');
      // A change queued before this one left its refetches to it.
      for (const queryKey of [key, tripsKey, activityKey(tripId)]) {
        void queryClient.invalidateQueries({ queryKey });
      }
    },
  });
}

export const useInvite = (token: string) =>
  useQuery({
    queryKey: ['invite', token],
    queryFn: () => parseResponse(api.invites[':token'].$get({ param: { token } })),
  });

export const joinTrip = (token: string) =>
  parseResponse(api.invites[':token'].join.$post({ param: { token }, json: {} }));

async function send(tripId: string, action: Action): Promise<unknown> {
  const trip = api.trips[':tripId'];
  const param = { tripId };
  /** The item, put into a category created for it first when `newCategory` is given. */
  const withNewCategory = async <T extends ItemChanges>(item: T, newCategory?: NewCategory) => {
    if (!newCategory) return item;
    const json = { list: item.list, ...newCategory };
    const category = await parseResponse(trip.categories.$post({ param, json })).catch(
      async (error: unknown) => {
        // An earlier change that waited with this one, or another member, made it meanwhile.
        if (statusOf(error) !== 409) throw error;
        const { categories } = await parseResponse(trip.$get({ param }));
        const made = categories.find(
          (c) => c.list === item.list && c.name.toLowerCase() === newCategory.name.toLowerCase(),
        );
        if (!made) throw error;
        return made;
      },
    );
    return { ...item, categoryId: category.id };
  };
  const claim = (itemId: string, quantity: number, assign?: { userId?: string; from?: string }) =>
    parseResponse(
      trip.items[':itemId'].claim.$put({
        param: { ...param, itemId },
        json: { quantity, ...assign },
      }),
    );
  switch (action.type) {
    case 'setClaim':
      return claim(action.itemId, action.quantity, { userId: action.userId, from: action.from });
    case 'setPacked':
      return parseResponse(
        trip.items[':itemId'].packed.$put({
          param: { ...param, itemId: action.itemId },
          json: { packed: action.packed },
        }),
      );
    case 'addItem': {
      const json = { ...(await withNewCategory(action.item, action.newCategory)), id: action.id };
      const item = await parseResponse(trip.items.$post({ param, json }));
      if (action.runId) {
        return parseResponse(
          trip.runs[':runId'].items.$post({
            param: { ...param, runId: action.runId },
            json: { itemId: item.id },
          }),
        );
      }
      // The number asked for may be a rule's stand-in, over what the trip needs.
      return action.claim > 0 && claim(item.id, Math.min(action.claim, item.quantityNeeded));
    }
    case 'addIngredients': {
      const { items, mealId } = action;
      return parseResponse(trip.items.bulk.$post({ param, json: { items, mealId } }));
    }
    case 'deleteItem':
      return parseResponse(
        trip.items[':itemId'].$delete({ param: { ...param, itemId: action.itemId } }),
      );
    case 'editItem':
      return parseResponse(
        trip.items[':itemId'].$patch({
          param: { ...param, itemId: action.itemId },
          json: await withNewCategory(action.changes, action.newCategory),
        }),
      );
    case 'addCategory': {
      const { id, list, name, color } = action;
      return parseResponse(trip.categories.$post({ param, json: { id, list, name, color } }));
    }
    case 'editCategory': {
      const { categoryId, name, color } = action;
      return parseResponse(
        trip.categories[':categoryId'].$patch({
          param: { ...param, categoryId },
          json: { name, color },
        }),
      );
    }
    case 'reorderCategories': {
      const { list, categoryIds } = action;
      return parseResponse(trip.categories.order.$put({ param, json: { list, categoryIds } }));
    }
    case 'deleteCategory':
      return parseResponse(
        trip.categories[':categoryId'].$delete({
          param: { ...param, categoryId: action.categoryId },
        }),
      );
    case 'setNote':
      return parseResponse(
        trip.items[':itemId'].$patch({
          param: { ...param, itemId: action.itemId },
          json: { note: action.note || null },
        }),
      );
    case 'addExpense': {
      const expense = await parseResponse(trip.expenses.$post({ param, json: action.expense }));
      // Not awaited: the expense is saved either way; the money tab shows progress and retry.
      // A repeat may find the receipt already there.
      if (action.receipt && !expense.hasReceipt) {
        void uploadReceipt(tripId, expense.id, action.receipt).then(
          (ok) => ok || showToast(he.receipt.failedToast, 'error'),
        );
      }
      return expense;
    }
    case 'editExpense':
      return parseResponse(
        trip.expenses[':expenseId'].$patch({
          param: { ...param, expenseId: action.expenseId },
          json: action.changes,
        }),
      );
    case 'deleteExpense':
      return parseResponse(
        trip.expenses[':expenseId'].$delete({ param: { ...param, expenseId: action.expenseId } }),
      );
    case 'deleteReceipt':
      return parseResponse(
        trip.expenses[':expenseId'].receipt.$delete({
          param: { ...param, expenseId: action.expenseId },
        }),
      );
    case 'recordPayment': {
      const { id, toUser, amountAgorot, fromUser } = action;
      return parseResponse(
        trip.payments.$post({ param, json: { id, toUser, amountAgorot, fromUser } }),
      );
    }
    case 'deletePayment':
      return parseResponse(
        trip.payments[':paymentId'].$delete({ param: { ...param, paymentId: action.paymentId } }),
      );
    case 'approveMember':
    case 'declineMember':
    case 'removeMember': {
      const member = trip.members[':userId'];
      const memberParam = { param: { ...param, userId: action.userId } };
      if (action.type === 'approveMember') return parseResponse(member.approve.$post(memberParam));
      if (action.type === 'declineMember') return parseResponse(member.decline.$post(memberParam));
      return parseResponse(member.$delete(memberParam));
    }
    case 'setRole':
      return parseResponse(
        trip.members[':userId'].role.$put({
          param: { ...param, userId: action.userId },
          json: { role: action.role },
        }),
      );
    case 'setCover':
      return parseResponse(trip.$patch({ param, json: { cover: action.cover } }));
    case 'editTrip': {
      const { type: _type, ...json } = action;
      return parseResponse(trip.$patch({ param, json }));
    }
    case 'setMeetup': {
      const { place, meetupTime } = action;
      return parseResponse(trip.$patch({ param, json: { ...place, meetupTime } }));
    }
    case 'setStay':
      return parseResponse(trip.$patch({ param, json: { stay: action.stay } }));
    case 'setAlbum':
      return parseResponse(trip.$patch({ param, json: { albumUrl: action.albumUrl } }));
    case 'setSplitByPeople':
      return parseResponse(trip.$patch({ param, json: { splitByPeople: action.on } }));
    case 'startRun':
      return parseResponse(trip.runs.$post({ param, json: { itemIds: action.itemIds } }));
    case 'addToRun':
      return parseResponse(
        trip.runs[':runId'].items.$post({
          param: { ...param, runId: action.runId },
          json: { itemId: action.itemId },
        }),
      );
    case 'setInCart':
      return parseResponse(
        trip.items[':itemId'].cart.$put({
          param: { ...param, itemId: action.itemId },
          json: { inCart: action.inCart },
        }),
      );
    case 'finishRun': {
      const { runId, amountAgorot, shares, parts, weights, receipt } = action;
      const expense = await parseResponse(
        trip.runs[':runId'].finish.$post({
          param: { ...param, runId },
          json: {
            amountAgorot,
            shares,
            ...(parts?.length && { parts }),
            ...(weights && Object.keys(weights).length > 0 && { weights }),
          },
        }),
      );
      // Said rather than sent again: the expense is saved, and can be edited.
      if (weightsDropped(weights, expense)) showToast(he.shop.finish.savedEqual, 'error');
      if (receipt && !expense.hasReceipt) {
        void uploadReceipt(tripId, expense.id, receipt).then(
          (ok) => ok || showToast(he.receipt.failedToast, 'error'),
        );
      }
      return expense;
    }
    case 'cancelRun':
      return parseResponse(
        trip.runs[':runId'].cancel.$post({ param: { ...param, runId: action.runId } }),
      );
    case 'setRide':
      return parseResponse(trip.rides.mine.$put({ param, json: action.ride }));
    case 'setCompanions':
      return parseResponse(trip.rides.companions.$put({ param, json: { count: action.count } }));
    case 'dropRide':
      return parseResponse(trip.rides.mine.$delete({ param, query: { kind: action.kind } }));
    case 'addMeal':
      return parseResponse(trip.meals.$post({ param, json: action.meal }));
    case 'editMeal':
      return parseResponse(
        trip.meals[':mealId'].$patch({
          param: { ...param, mealId: action.mealId },
          json: { ...action.changes, cooks: action.cooks },
        }),
      );
    case 'deleteMeal':
      return parseResponse(
        trip.meals[':mealId'].$delete({ param: { ...param, mealId: action.mealId } }),
      );
  }
}

/** What `startRun` answers: the run, and the items someone else got first. */
export type StartedRun = InferResponseType<(typeof api.trips)[':tripId']['runs']['$post'], 200>;

/** Told when the API took a change or refused it: before the trip refetches, so not held up by it. */
export interface Answer {
  /** `data`: what the API answered, such as the payment it recorded. */
  onSaved: (data?: unknown) => void;
  /** True when it told the person itself, in place of the general message. */
  onError: (error: unknown) => boolean | void;
  /** No signal: the change waits, and is sent once the connection is back. Told once. */
  onWaiting?: () => void;
}

/** The `Answer` each change waits on, if any: one per action object. */
const answers = new WeakMap<Action, Answer>();

/** Has `answer` told when the API takes or refuses `action`, sent next with `useTripAction`. */
export const awaitAnswer = (action: Action, answer: Answer) => void answers.set(action, answer);

/** A change got no answer: it stays in line and is sent again. */
class ConnectionLost extends Error {}
/** Someone else is signed in since the change was made: it must not go out as theirs. */
class SessionChanged extends Error {}
/**
 * How many times one change is sent again. Enough for any real loss of signal, which pauses it
 * instead; this stops one that keeps failing while `/health` answers, after about 15 s.
 */
const RESENDS = 20;

/** What is kept about a change while it is being sent. */
const sends = new WeakMap<Action, { token?: string; lost: boolean }>();

/** The actions whose `Answer` was told that they wait. */
const toldWaiting = new WeakSet<Action>();

/** Whether a refusal only says that an earlier try, whose answer got lost, already did it. */
function doneBefore(action: Action, status: number | undefined) {
  switch (action.type) {
    case 'deleteItem':
    case 'deleteCategory':
    case 'deleteExpense':
    case 'deletePayment':
      return status === 404;
    case 'approveMember':
    case 'declineMember':
    case 'removeMember':
    case 'cancelRun':
      return status === 409;
    case 'setPacked':
      // Unpacking a bag item drops the claim, so the repeat finds none.
      return status === 409 && !action.packed;
    default:
      return false;
  }
}

/**
 * Changes to one trip: shown at once where possible (`applyAction`), sent in order, rolled back
 * with a short message if the API refuses. With no signal they stay on screen, wait and go out
 * when it is back (while the app stays open: queued changes aren't persisted).
 */
export function useTripAction(tripId: string) {
  const me = useMe().userId;
  const queryClient = useQueryClient();
  const key = tripKey(tripId);
  const { mutate } = useMutation({
    mutationKey: key,
    // One at a time per trip: "+1, +1" must reach the server in that order.
    scope: { id: key.join('/') },
    mutationFn: async (action: Action) => {
      const sent = sends.get(action)!;
      if (sent.token !== sessionToken()) throw new SessionChanged();
      try {
        return await send(tripId, action);
      } catch (error) {
        // Failed after they signed out: the next person isn't told that it waits.
        if (sent.token !== sessionToken()) throw new SessionChanged();
        const status = statusOf(error);
        if (sent.lost && doneBefore(action, status)) return undefined;
        // Starting a run is not repeated: its sheet waits for the answer, and the repeat of one
        // that arrived would report my own items as taken.
        if (status !== undefined || action.type === 'startRun') throw error;
        // Said once a loss, or a change that waits would look saved.
        if (!sent.lost && onlineManager.isOnline()) showToast(he.drafts.waiting);
        sent.lost = true;
        connectionLost();
        tellWaiting();
        throw new ConnectionLost('No answer', { cause: error });
      }
    },
    retry: (count, error) => error instanceof ConnectionLost && count < RESENDS,
    // No delay: a change still asleep when the connection returns is not waited for, and the
    // refetch would wipe it off the screen.
    retryDelay: 0,
    onMutate: async (action) => {
      sends.set(action, { token: sessionToken(), lost: false });
      await queryClient.cancelQueries({ queryKey: key });
      const before = queryClient.getQueryData<TripData>(key);
      if (before) queryClient.setQueryData(key, applyAction(before, action, me));
      return { before };
    },
    onSuccess: (data, action) => answers.get(action)?.onSaved(data),
    onError: (error, action, context) => {
      // Nothing of the previous person's is left to roll back or to say, also when the refusal
      // came after they signed out.
      if (sends.get(action)?.token !== sessionToken()) return;
      if (context?.before) {
        // The changes waiting behind this one stay on screen, without it.
        const later = queryClient
          .getMutationCache()
          .findAll({ mutationKey: key, exact: true, status: 'pending' })
          .filter((m) => m.state.variables !== action && m.state.context) as unknown as Waiting[];
        queryClient.setQueryData(key, rollBack(context.before, later, me));
      }
      if (answers.get(action)?.onError(error)) return;
      // An API from before rides, or before companions, sends no number.
      const companions = context?.before?.rides?.companions?.[me];
      showToast(refusalText(action, statusOf(error), companions), 'error');
    },
    // Refetch after the last queued change only; an earlier refetch would undo later ones.
    // Returning the refetch keeps the change pending until the screen shows the server's state.
    // The home list refetches only if home is in sight (gone back before this settled); under
    // the trip it is just marked stale (`useTrips`).
    onSettled: () => {
      if (queryClient.isMutating({ mutationKey: key }) > 1) return;
      // Not awaited: no change on screen waits for the money history.
      void queryClient.invalidateQueries({ queryKey: activityKey(tripId) });
      return Promise.all([
        queryClient.invalidateQueries({ queryKey: key }),
        queryClient.invalidateQueries({ queryKey: tripsKey }),
      ]);
    },
  });
  return mutate;

  /**
   * Tells every change of the trip that waits: those queued behind the one that found out are not
   * sent until the signal is back, and their sheets must not hang until then.
   */
  function tellWaiting() {
    const pending = queryClient
      .getMutationCache()
      .findAll({ mutationKey: key, exact: true, status: 'pending' });
    for (const { state } of pending) {
      const action = state.variables as Action;
      if (toldWaiting.has(action)) continue;
      toldWaiting.add(action);
      answers.get(action)?.onWaiting?.();
    }
  }
}

/** Whether a change of mine to the trip is still on its way, queued offline included. */
export function useTripPending(tripId: string): boolean {
  const queryClient = useQueryClient();
  const mutationKey = tripKey(tripId);
  // Read at once as well: the hook hears of a change a tick after the tap.
  const heard = useIsMutating({ mutationKey }) > 0;
  return heard || queryClient.isMutating({ mutationKey }) > 0;
}

/** A finished run that is still waiting to reach the API (offline): label it until it syncs. */
export const useFinishWaiting = (tripId: string) =>
  useMutationState({
    filters: {
      mutationKey: tripKey(tripId),
      // Leaving waits under the same key, and has no variables.
      predicate: (m) =>
        m.state.isPaused && (m.state.variables as Action | undefined)?.type === 'finishRun',
    },
  }).length > 0;
