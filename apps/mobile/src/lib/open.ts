import { router, type Href } from 'expo-router';

/** How long a press keeps a second one of the same thing out. */
export const LOCK_MS = 700;

const held = new Map<string, ReturnType<typeof setTimeout>>();
let acting = false;

interface Spot {
  pageX: number;
  pageY: number;
}
/** Where the last press was, and the last one that opened another view. */
let last: Spot | undefined;
let moved: (Spot & { at: number }) | undefined;

/** Lets everything act again: a sheet calls it as it closes. */
export function unlock() {
  held.forEach(clearTimeout);
  held.clear();
  moved = undefined;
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

/** Longer than a double tap. */
const ECHO_MS = 400;
/** How far apart a finger's two taps land. */
const ECHO_PX = 24;

/** The press under way opens another view, under the same finger. */
export function movedOn() {
  moved = last && { ...last, at: Date.now() };
}

/**
 * Whether this press is the second tap of a double tap whose first one opened another view: it was
 * meant for what stood there, not for what does now. Every `Tap` asks. A keyboard's press has no
 * place, and a mouse is aimed: neither is ever one.
 */
export function isEcho({ pageX, pageY, pointerType }: Partial<Spot> & { pointerType?: string }) {
  const spot = pageX && pageY ? { pageX, pageY } : undefined;
  if (
    spot &&
    moved &&
    pointerType !== 'mouse' &&
    Date.now() - moved.at < ECHO_MS &&
    Math.abs(spot.pageX - moved.pageX) < ECHO_PX &&
    Math.abs(spot.pageY - moved.pageY) < ECHO_PX
  )
    return true;
  last = spot;
  return false;
}

/** `router.push`, once for a double tap. */
export const open = (href: Href) =>
  once(JSON.stringify(href), () => {
    movedOn();
    router.push(href);
  });
