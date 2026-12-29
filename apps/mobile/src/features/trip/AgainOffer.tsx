import { useIsMutating, useQueryClient } from '@tanstack/react-query';
import { router } from 'expo-router';
import { useEffect, useMemo } from 'react';
import { useWindowDimensions, View } from 'react-native';

import { Callout } from '@/components/Callout';
import { andMore, fitNames, he, joinNames } from '@/i18n/he';
import { isolate, ltr, rtl, startsLtr } from '@/lib/bidi';
import { testId } from '@/lib/testId';
import { useDismissed } from '@/lib/useDismissed';
import { useMe } from '@/state/store';
import { tripKey, useOldTrip, useTripAction } from '@/state/trips';
import type { TripData } from '@/state/types';

import { forgetTaken, useTakeAgain, useTaken } from './againTaken';
import { againState, matchAgain, splitAgain } from './bringAgain';
import { FadeIn } from './PlanRows';

/**
 * On a trip started from another: what I brought then, to take again in one tap, and after that
 * how much is on me, with a way back.
 */
export function AgainOffer({ data, ended }: { data: TripData; ended: boolean }) {
  const tripId = data.trip.id;
  const me = useMe().userId;
  const narrow = useWindowDimensions().width < 360;
  const act = useTripAction(tripId);
  const take = useTakeAgain(tripId);
  const taken = useTaken(tripId);
  const [dismissed, dismiss, restore] = useDismissed(`bring-again/${tripId}`);
  const { data: old } = useOldTrip(data.trip.startedFrom, dismissed === false && !ended);
  const matches = useMemo(
    () => (old ? matchAgain(old, data.items, data.categories, me) : []),
    [old, data.items, data.categories, me],
  );
  const { offered, taken: others } = splitAgain(matches, data.claims, me);
  // Read at once as well: the hook hears of a change a tick after the tap.
  const queryClient = useQueryClient();
  const mutationKey = tripKey(tripId);
  const pending = useIsMutating({ mutationKey }) > 0 || queryClient.isMutating({ mutationKey }) > 0;
  const state = againState({
    taken,
    claims: data.claims,
    me,
    pending,
    dismissed,
    offered: offered.length,
    ended,
  });

  // Only once the answers are in: queued claims are lost with the app, and the offer should return.
  const settled = state.kind === 'done' && !pending;
  useEffect(() => {
    if (settled && dismissed === false) dismiss();
  }, [settled, dismissed, dismiss]);
  // The done card goes with the screen, the tab or the view. While claims still wait for a
  // connection it stays: forgotten now, the offer would return with what was left unticked.
  useEffect(
    () => () => {
      if (queryClient.isMutating({ mutationKey: tripKey(tripId) }) === 0) forgetTaken();
    },
    [queryClient, tripId],
  );

  if (state.kind === 'none') return null;
  const words = he.bringAgain;

  if (state.kind === 'done') {
    const undo = () => {
      for (const { id } of taken) {
        const packed = data.claims.some((c) => c.itemId === id && c.userId === me && c.packed);
        if (!packed) act({ type: 'setClaim', itemId: id, quantity: 0 });
      }
      forgetTaken();
      restore();
    };
    return (
      <FadeIn>
        <View accessibilityLiveRegion="polite" {...testId('again-offer-done')}>
          <Callout
            title={state.count === 1 ? words.doneOne(state.name) : words.done(state.count)}
            second={{ label: words.undo, onPress: undo, testID: 'again-offer-undo' }}
          />
        </View>
      </FadeIn>
    );
  }

  /** The names there is room for on one line, then how many are left out. */
  const line = (entries: { name: string; quantity?: number }[], lead?: string) => {
    const times = (quantity = 1) => (quantity > 1 ? ` ${ltr(`×${quantity}`)}` : '');
    const labels = entries.map((e) => e.name + times(e.quantity));
    const shown = entries.slice(0, fitNames(labels, narrow ? 22 : 30).length);
    const more = entries.length - shown.length;
    const rest = more > 0 ? andMore(more) : '';
    // One name keeps its own direction, so an English one is cut at its end, before its count.
    if (shown.length === 1) {
      const { name, quantity } = shown[0]!;
      const tail = `${times(quantity).trim()} ${rest}`.trim();
      return { lead, head: name, tail, ltr: startsLtr(name) };
    }
    const head = shown.map((e) => rtl(e.name) + times(e.quantity)).join(', ');
    return { lead, head: `\u200F${head}`, tail: rest };
  };

  const all = joinNames(offered.map((o) => isolate(o.item.name)));
  return (
    <FadeIn>
      <View {...testId('again-offer')}>
        <Callout
          title={words.title}
          text={line(offered.map((o) => ({ name: o.item.name, quantity: o.quantity })))}
          more={
            others.length > 0
              ? line(
                  others.map((i) => ({ name: i.name })),
                  words.others,
                )
              : undefined
          }
          action={{
            label: words.take(offered.length),
            accessibilityLabel: words.takeLabel(all),
            onPress: () => take(offered),
            testID: 'again-offer-accept',
          }}
          second={
            offered.length > 1
              ? {
                  label: words.pick,
                  onPress: () =>
                    router.push({ pathname: '/trips/[tripId]/again', params: { tripId } }),
                  testID: 'again-offer-pick',
                }
              : undefined
          }
          onClose={{ label: words.close, onPress: dismiss, testID: 'again-offer-close' }}
        />
      </View>
    </FadeIn>
  );
}
