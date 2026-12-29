import { useEffect, useSyncExternalStore } from 'react';

// Outside React: a strip opens deep in a row, and the floating button is the screen's.
let open = 0;
const listeners = new Set<() => void>();
const add = (n: number) => {
  open += n;
  listeners.forEach((listener) => listener());
};
const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => void listeners.delete(listener);
};

/** Counts a strip of numbers while it's open, also when its row goes with it. */
export function useCountStrip(isOpen: boolean) {
  useEffect(() => {
    if (!isOpen) return;
    add(1);
    return () => add(-1);
  }, [isOpen]);
}

/** Whether a strip of numbers is open: on a low row, the floating button would cover it. */
export const useStripOpen = () => useSyncExternalStore(subscribe, () => open > 0);
