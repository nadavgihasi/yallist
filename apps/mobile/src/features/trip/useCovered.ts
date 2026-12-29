import { useQueryClient } from '@tanstack/react-query';
import { useCallback, useEffect, useState } from 'react';

import { showToast } from '@/components/Toast';
import { he } from '@/i18n/he';
import { useDismissed } from '@/lib/useDismissed';
import { tripKey, useTripPending } from '@/state/trips';
import { motion } from '@/theme';

import { coveredNext, coveredState } from './covered';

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
  onSee: () => void;
}) {
  const queryClient = useQueryClient();
  const [seen, see] = useDismissed(`covered/${tripId}/${me}`);
  // Here, not in the card, which a tab switch takes off the page and `seen` must not.
  const [playing, setPlaying] = useState<{ tripId: string; played: boolean }>();
  // The trip something was seen missing on, until the toast or the postcard tells of the change.
  const [missed, setMissed] = useState<string>();
  const missing = (counts?.missing ?? 0) > 0;
  if (missing && playing) setPlaying(undefined);
  if (missing && missed !== tripId) setMissed(tripId);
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
    inView,
    sawMissing,
  });

  useEffect(() => {
    if (!next) return;
    // After a change seen here, the row's check is seen first. A trip that opens covered doesn't
    // wait, or the page would jump once drawn.
    const timer = setTimeout(
      () => {
        if (queryClient.isMutating({ mutationKey: tripKey(tripId) }) > 0) return;
        setMissed(undefined);
        if (next === 'play') {
          setPlaying({ tripId, played: false });
          see();
        } else {
          showToast(he.covered.title, 'success', { label: he.covered.see, onPress: onSee });
        }
      },
      sawMissing ? motion.slow : 0,
    );
    return () => clearTimeout(timer);
    // `sawMissing` and `onSee` are read, not watched: they shouldn't start the wait over.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [next, tripId, queryClient, see]);

  const onPlayed = useCallback(() => setPlaying((was) => was && { ...was, played: true }), []);
  return { state, animate: playing?.played === false, onPlayed };
}
