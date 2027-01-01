/**
 * Wraps a number run ("6/24", "8–9.11") in LRI…PDI (U+2066…U+2069), so it keeps its order inside
 * a Hebrew sentence with other neutrals around it. Nested `<Text>` does not isolate; this does.
 */
export function ltr(text: string): string {
  return `⁦${text}⁩`;
}

/**
 * Wraps an item name in RLI…PDI (U+2067…U+2069): it reads right to left as it was typed, even
 * when it starts with an English word or a number, and its English words and numbers don't run
 * into what's next to it (`סוללות AA, 2 גזיות` would show the `2` next to `סוללות`).
 */
export function rtl(text: string): string {
  return `\u2067${text}\u2069`;
}

/**
 * Wraps a run in FSI…PDI (U+2068…U+2069): it keeps its own direction and doesn't join the text
 * next to it, as an item's quantity after a name ending in English would.
 */
export function isolate(text: string): string {
  return `\u2068${text}\u2069`;
}

/**
 * Whether a text starts in a left-to-right language: its first letter decides, as in `isolate`.
 * A text that may be cut short needs this on its own `<Text>`: in a right-to-left one, the "…"
 * covers the start of an English line, not its end.
 */
export function startsLtr(text: string): boolean {
  const first = /[A-Za-z\u00C0-\u024F\u0370-\u08FF\uFB1D-\uFDFF\uFE70-\uFEFC]/.exec(text)?.[0];
  return first !== undefined && first < '\u0590';
}
