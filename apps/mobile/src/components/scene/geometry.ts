import type { CoverParts } from '../coverScenes';

/** Where the disc stands: its radius, its centre from the left edge, and how high it may climb. */
export interface Disc {
  r: number;
  x: number;
  top: number;
}

/** The phone's scene at the top of a trip, without the safe area. */
export function tripScene(width: number, largeText = false) {
  const small = width < 360;
  const r = small ? 56 : 66;
  const height = (small ? 310 : 328) + (largeText ? 14 : 0);
  return { height, hz: height - 128, disc: { r, x: r + 16, top: 58 } satisfies Disc };
}

/** Home's scene: the largest sun of the app, in the middle under the logo. */
export function homeScene(width: number) {
  const small = width < 360;
  const r = small ? 88 : 104;
  const height = small ? 338 : 394;
  return { height, hz: height - 136, disc: { r, x: width / 2, top: 34 } satisfies Disc };
}

/**
 * The centre of the sun, `days` before the trip, over a horizon at `hz`. Three weeks ahead it is at
 * its highest; two days ahead it touches the hills; tomorrow it is a quarter set, and today half.
 * `clear` is how far something on the land (a roof, a treetop) rises above the horizon behind it.
 */
export function sunY(days: number, hz: number, { r, top }: Disc, clear = 0): number {
  if (days <= 0) return hz - r * 0.06;
  if (days === 1) return hz - r * 0.38;
  const highest = top + r;
  const above = Math.max(r * 0.72, r * 0.62 + clear + (clear ? 8 : 0));
  const lowest = Math.max(highest, hz - above);
  const t = Math.min(1, Math.max(0, (21 - days) / 19));
  return highest + (lowest - highest) * t ** 1.3;
}

/** The sun of a cover: until the last day it stays clear of land that was moved down. */
export function coverSunY(
  cover: CoverParts,
  days: number,
  width: number,
  hz: number,
  disc: Disc,
): number {
  const horizon = days < 2 ? hz + (cover.drop ?? 0) : hz;
  return sunY(days, horizon, disc, Math.max(0, cover.horizon - cover.top) * landScale(width));
}

const landScale = (width: number) => Math.min(1.4, Math.max(1, width / 390));

/** Moves and scales the land (390 wide) so that its horizon is at `hz` and it fills `width`. */
export function landPlace(cover: CoverParts, width: number, hz: number) {
  const scale = landScale(width);
  return {
    scale,
    x: (width - 390 * scale) / 2,
    y: hz + (cover.drop ?? 0) - cover.horizon * scale,
  };
}

/** The paper's edge at the bottom of a scene, `height` high. */
export function wavePath(w: number, h: number): string {
  return `M0 ${h - 10} C${w * 0.18} ${h - 24} ${w * 0.38} ${h + 2} ${w * 0.6} ${h - 12} C${w * 0.8} ${h - 24} ${w * 0.9} ${h - 8} ${w} ${h - 16} V${h + 1} H0 Z`;
}

/**
 * The size of a trip's name over its scene: smaller the longer it is, and small enough for its
 * longest word to fit `room` unbroken.
 */
export function titleStep(name: string, room: number): 'lg' | 'md' | 'sm' {
  const word = Math.max(...name.split(/\s+/).map((w) => w.length));
  // Rubik Black's letters are about 0.62 of its size wide.
  const fits = (size: number) => word * size * 0.62 <= room;
  if (name.length <= 18 && fits(36)) return 'lg';
  return name.length <= 30 && fits(27) ? 'md' : 'sm';
}

/**
 * The full-height panel beside a wide page (docs/design/redesign/direction.md, Wide). Windows under
 * 768px high get a lower night ground, and a sun that takes what the name leaves.
 */
export function panelScene(
  name: string,
  width: number,
  height: number,
  /** `home`: a button under the name and a low ground. `bare`: no name and no ground. */
  kind: 'trip' | 'home' | 'bare' = 'trip',
) {
  const low = height < 768;
  const title =
    name.length <= 18
      ? { size: 33, line: 37 }
      : low && name.length > 30
        ? { size: 22, line: 26 }
        : { size: 27, line: 31 };
  // Where the name and the dates end, from the letters' average width.
  const lines = Math.ceil((name.length * title.size * 0.55) / (width - 44));
  const home = kind === 'home';
  const end = PANEL_NAME_TOP + title.line * lines + 5 + 22 + (home ? 70 : 0);
  const ground = kind === 'bare' ? 0 : home ? (low ? 92 : 146) : low ? 206 : 314;
  const hz = kind === 'bare' ? height - 190 : height - ground - (low ? 92 : 104);
  const r = height > 1000 ? 84 : low ? Math.min(74, (hz - end - 14) / 2.34) : 74;
  // Under the name and its glow, however many lines it takes.
  const tall = height > 1000;
  const top = Math.max(end + 8 + r * 0.34, low ? 0 : home ? (tall ? 300 : 236) : tall ? 230 : 172);
  return { low, title, ground, hz, disc: { r, x: width / 2, top } satisfies Disc };
}

/** The line of the trip's name in the panel, which the page beside it starts on too. */
export const PANEL_NAME_TOP = 62;

/** Beside the lit tent, two before it and three after, from the left. */
export function eveningSpots(count: number, width: number): number[] {
  const middle = width / 2;
  return [-102, 62, -140, 100, 138].slice(0, count).map((x) => middle + x);
}
