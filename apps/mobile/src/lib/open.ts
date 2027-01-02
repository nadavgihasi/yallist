import { router, type Href } from 'expo-router';

/** How long a press keeps a second one of the same thing out. */
export const LOCK_MS = 700;

const held = new Map<string, ReturnType<typeof setTimeout>>();
let acting = false;

/** Lets everything act again: a sheet calls it as it closes. */
export function unlock() {
  held.forEach(clearTimeout);
  held.clear();
}

/**
 * Runs `act` unless `key` has just acted, so a double tap doesn't open a form twice or save twice.
 * The lock is per key: one for everything would also swallow the save of a form that was just
 * opened. What `act` opens or runs here in turn is part of the same press.
 */
export function once(key: string, act: () => void) {
  if (acting) return act();
  if (held.has(key)) return;
  held.set(
    key,
    setTimeout(() => held.delete(key), LOCK_MS),
  );
  acting = true;
  try {
    act();
  } finally {
    acting = false;
  }
}

/** `router.push`, once for a double tap. */
export const open = (href: Href) => once(JSON.stringify(href), () => router.push(href));
