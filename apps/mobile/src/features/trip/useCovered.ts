import { useQueryClient } from '@tanstack/react-query';
import { useCallback, useEffect, useRef, useState } from 'react';

import { showToast } from '@/components/Toast';
import { he } from '@/i18n/he';
import { useDismissed } from '@/lib/useDismissed';
import { tripKey, useTripPending } from '@/state/trips';
import { motion } from '@/theme';

import { coveredNext, coveredState } from './covered';
import { confirmLeft } from './useClaim';

/**
 * What the trip screen shows once everything shared is taken, and the postcard's one turn: per
 * person, device and trip. `onSee` is the button of the toast that tells of it out of view.
 */
export function useCovered({
  tripId,
  me,
  counts,
  ended,
  welcoming,
  answered,
  focused,
  inView,
  inViewLifted,
  onSee,
}: {
  tripId: string;
  me: string;
  /** Undefined until the trip loads. */
  counts: { shared: number; missing: number; members: number } | undefined;
  ended: boolean;
  welcoming: boolean;
  /** The trip on screen is the API's own, and isn't being fetched again. */
  answered: boolean;
  focused: boolean;
  inView: boolean;
  /** Still in view after the page scrolls by the room it takes, to hold the rows in place. */
  inViewLifted: boolean;
  onSee: () => void;
}) {
  const queryClient = useQueryClient();
  const [seen, see] = useDismissed(`covered/${tripId}/${me}`);
  // Here, not in the card, which a tab switch takes off the page and `seen` must not.
  const [playing, setPlaying] = useState<{ tripId: string; played: boolean; live: boolean }>();
  // The trip something was seen missing on, until the postcard or a tap on the toast.
  const [missed, setMissed] = useState<string>();
  // The toast is up, or was: it says it once.
  const [told, setTold] = useState(false);
  const takeDown = useRef<() => void>(undefined);
  const missing = (counts?.missing ?? 0) > 0;
  if (missing && playing) setPlaying(undefined);
  if (missing && missed !== tripId) setMissed(tripId);
  if (missing && told) setTold(false);
  const sawMissing = missed === tripId;
  const state = counts
    ? coveredState({ ...counts, ended, playing: playing?.tripId === tripId })
    : 'none';
  const pending = useTripPending(tripId);
  const next = coveredNext({
    state,
    shared: counts?.shared ?? 0,
    seen,
    welcoming,
    ready: !pending && answered,
    focused,
    // A change seen here comes while they may be tapping rows, which must not move.
    inView: sawMissing ? inViewLifted : inView,
    sawMissing: sawMissing && !told,
  });

  useEffect(() => {
    if (!next) return;
    // After a change seen here, the row's check is seen first. A trip that opens covered doesn't
    // wait, or the page would jump once drawn.
    const timer = setTimeout(
      () => {
        if (queryClient.isMutating({ mutationKey: tripKey(tripId) }) > 0) return;
        if (next === 'play') {
          setMissed(undefined);
          setPlaying({ tripId, played: false, live: sawMissing });
          see();
        } else {
          setTold(true);
          takeDown.current = showToast(he.covered.title, 'success', {
            label: he.covered.see,
            onPress: () => {
              setMissed(undefined);
              onSee();
            },
          });
        }
      },
      // The toast waits for the undo of the claim that covered it, which it would replace.
      Math.max(sawMissing ? motion.slow : 0, next === 'toast' ? confirmLeft() : 0),
    );
    return () => clearTimeout(timer);
    // `sawMissing` and `onSee` are read, not watched: they shouldn't start the wait over.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [next, tripId, queryClient, see]);

  // The toast is true and useful only until the postcard is up, or something is missing again.
  useEffect(() => {
    if (state !== 'settled') return;
    return () => takeDown.current?.();
  }, [state, tripId]);

  const onPlayed = useCallback(() => setPlaying((was) => was && { ...was, played: true }), []);
  return { state, animate: playing?.played === false, live: !!playing?.live, onPlayed };
}
