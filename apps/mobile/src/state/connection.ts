import { onlineManager } from '@tanstack/react-query';
import { AppState } from 'react-native';

import { reachable } from '@/lib/api';
import { backoff } from '@/lib/realtime';

/**
 * Whether the API can be reached, learnt from the requests themselves: React Native sends no
 * `offline` event, and a browser none for Wi-Fi without internet. A request with no answer sets
 * TanStack's switch to offline, which pauses changes, and `/health` is asked until it answers.
 */

/** The checks running since the connection was lost, if any. */
let polling:
  { attempt: number; timer?: ReturnType<typeof setTimeout>; stop: () => void } | undefined;
let checking = false;

/** Call when a request got no answer. */
export function connectionLost() {
  onlineManager.setOnline(false);
  if (polling) return;
  const appState = AppState.addEventListener('change', (state) => {
    if (state === 'active') void checkConnection();
  });
  // Online for any reason: a check, or the browser's own event.
  const unsubscribe = onlineManager.subscribe((online) => {
    if (online) polling?.stop();
  });
  polling = {
    attempt: 0,
    stop: () => {
      clearTimeout(polling?.timer);
      appState.remove();
      unsubscribe();
      polling = undefined;
    },
  };
  // Never at once: the change that found out has to be paused before the connection is back.
  schedule();
}

function schedule() {
  if (!polling) return;
  clearTimeout(polling.timer);
  polling.timer = setTimeout(() => void checkConnection(), backoff(polling.attempt++));
}

/** Checks now, unless a check is on its way. An answer of any status means online. */
export async function checkConnection() {
  if (checking) return;
  checking = true;
  clearTimeout(polling?.timer);
  const answered = await reachable();
  checking = false;
  if (answered) onlineManager.setOnline(true);
  else schedule();
}
