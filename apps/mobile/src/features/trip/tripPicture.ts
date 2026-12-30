import type { CoverId } from '@yallist/domain';

import { headcount, he } from '@/i18n/he';
import { ltr } from '@/lib/bidi';
import type { CountdownPhase } from '@/lib/dates';

import { initial } from './derive';

/** A story's size, in the picture's own pixels. */
export const PICTURE_W = 1080;
export const PICTURE_H = 1920;

/** The widest a name under a circle may be, so two side by side stay apart. */
export const FACE_NAME_W = 160;

/** The widest a line may be: the rest is margin. */
const TEXT_W = 920;

/** The smallest a trip's name gets before it is cut. */
const SMALLEST = 56;

/**
 * All that a picture is made of. It leaves the group, so it is given no money, items, place, photos
 * or invite: only a trip-mate may see those.
 */
export interface PictureInput {
  cover: CoverId;
  name: string;
  /** As the trip's own screen says them. */
  dates: string;
  phase: CountdownPhase;
  /** Active members, in the trip's order. */
  members: readonly { userId: string; displayName: string; color?: string }[];
  me: string;
  /** How many come along without the app. */
  extra: number;
}

export interface Face {
  x: number;
  y: number;
  /** Diameter. */
  size: number;
  initial: string;
  color?: string;
  /** Under the circle, while there's room for names. */
  name?: string;
}

export interface TripPicture {
  cover: CoverId;
  kicker: string;
  ended: boolean;
  name: string;
  dates: string;
  faces: Face[];
  /** A last circle, for those who don't fit. */
  more?: { x: number; y: number; size: number; text: string };
  count: string;
}

const NAMED = 5;
const FACES = 10;
const PER_ROW = 5;

/** A letter or a digit, as emoji and symbols aren't. */
const LETTER = /[0-9A-Za-z\u00C0-\u1FFF\u3040-\uD7FF]/;

/** A first name, to go under its circle: `Moon` of `🦄 Moon`. */
const firstName = (name: string) => {
  const words = name.trim().split(/\s+/);
  return words.find((w) => LETTER.test(w)) ?? words[0]!;
};

type WidthOf = (text: string) => number;

/** As much of the text as `width` holds, ending in "…" if that isn't all of it. */
export function cutTo(text: string, width: number, widthOf: WidthOf): string {
  if (widthOf(text) <= width) return text;
  const letters = [...text];
  let end = letters.length - 1;
  const cut = () => `${letters.slice(0, end).join('').trimEnd()}…`;
  while (end > 1 && widthOf(cut()) > width) end--;
  return cut();
}

/** `n` circles in centered rows of five, the first of each row on the right. */
function places(n: number): { x: number; y: number; size: number }[] {
  const [size, gap, tops] = n <= NAMED ? [144, 32, [1350]] : [112, 24, [1330, 1456]];
  return Array.from({ length: n }, (_, at) => {
    const row = Math.floor(at / PER_ROW);
    const inRow = Math.min(PER_ROW, n - row * PER_ROW);
    const step = size + gap;
    const x = PICTURE_W / 2 + ((inRow - 1) / 2 - (at % PER_ROW)) * step;
    return { x, y: tops[row]!, size };
  });
}

/** What the picture says and where its faces go (docs/specs/trip-picture.md). */
export function tripPicture(input: PictureInput): TripPicture {
  const { cover, name, dates, phase, me, extra } = input;
  const members = [...input.members].sort(
    (a, b) => Number(b.userId === me) - Number(a.userId === me),
  );
  const shown = members.length > FACES ? members.slice(0, FACES - 1) : members;
  const spots = places(Math.min(members.length, FACES));
  const last = members.length > shown.length ? spots.at(-1) : undefined;
  const ended = phase === 'after';
  return {
    cover,
    ended,
    kicker: ended
      ? he.recap.title
      : phase === 'today' || phase === 'during'
        ? he.picture.during
        : he.picture.before,
    name,
    dates,
    faces: shown.map((m, at) => ({
      ...spots[at]!,
      initial: initial(m.displayName),
      ...(m.color && { color: m.color }),
      ...(members.length <= NAMED && { name: firstName(m.displayName) }),
    })),
    ...(last && { more: { ...last, text: ltr(`+${members.length - shown.length}`) } }),
    count: headcount(members.length, extra),
  };
}

/** The trip's name on one large line, or on two smaller ones, by how wide text really is. */
export function nameLines(
  name: string,
  widthOf: (text: string, fontSize: number) => number,
): { size: number; lines: string[] } {
  const text = name.trim().replace(/\s+/g, ' ');
  if (widthOf(text, 96) <= TEXT_W) return { size: 96, lines: [text] };
  const words = text.split(' ');
  for (const size of [80, 64, SMALLEST]) {
    const width = (t: string) => widthOf(t, size);
    if (width(text) <= TEXT_W) return { size, lines: [text] };
    // The break that leaves the two lines closest in width.
    const pairs = words
      .slice(1)
      .map((_, i) => [words.slice(0, i + 1).join(' '), words.slice(i + 1).join(' ')])
      .map((lines) => ({ lines, widest: Math.max(...lines.map(width)) }))
      .filter(({ widest }) => widest <= TEXT_W)
      .sort((a, b) => a.widest - b.widest);
    if (pairs[0]) return { size, lines: pairs[0].lines };
  }

  // Two lines can't hold it. As many whole words as fit, or as much of the first one as does.
  const size = SMALLEST;
  const fits = (t: string) => widthOf(t, size) <= TEXT_W;
  let n = words.length;
  while (n > 0 && !fits(words.slice(0, n).join(' '))) n--;
  const letters = [...words[0]!];
  let cut = letters.length;
  if (n === 0) while (cut > 1 && !fits(letters.slice(0, cut).join(''))) cut--;
  const first = n > 0 ? words.slice(0, n).join(' ') : letters.slice(0, cut).join('');
  const rest = text.slice(first.length).trim();
  return { size, lines: [first, cutTo(rest, TEXT_W, (t) => widthOf(t, size))] };
}
