import Svg, { Circle, Path } from 'react-native-svg';

import { colors } from '@/theme';

/**
 * Rounded-stroke icons on a 24px grid: the handoff's set (docs/design/icons), the rest adapted from
 * Lucide (ISC). Directional ones are drawn for RTL.
 */
const ICONS = {
  /** chevron-right: "back" in RTL. */
  back: ['M9 5l7 7-7 7'],
  /** A row that opens something, pointing the reading direction (left in RTL). */
  chevronEnd: ['M15 5l-7 7 7 7'],
  arrowEnd: ['M19 12H5', 'M11 6l-6 6 6 6'],
  plus: ['M12 5v14', 'M5 12h14'],
  minus: ['M5 12h14'],
  check: ['M5 12.5l4.5 4.5L19 7'],
  /** In a circle: Callout tips. */
  info: ['M12 16v-4.5', 'M12 8h.01'],
  /** In a circle: error toasts. */
  alert: ['M12 7.5V13', 'M12 16.5h.01'],
  close: ['M18 6 6 18', 'M6 6l12 12'],
  /** locate: crosshairs, "where I am". */
  locate: ['M12 2v3', 'M12 19v3', 'M2 12h3', 'M19 12h3'],
  /** map-pin */
  pin: ['M12 21s-7-6.2-7-11.5a7 7 0 0 1 14 0C19 14.8 12 21 12 21Z'],
  pencil: ['M12 20h9', 'M16.5 3.5a2.12 2.12 0 0 1 3 3L7 19l-4 1 1-4Z'],
  calendar: [
    'M5 4h14a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2Z',
    'M16 2v4',
    'M8 2v4',
    'M3 10h18',
  ],
  /** Lucide car, with two wheels in CIRCLES. */
  car: [
    'M19 17h2c.6 0 1-.4 1-1v-3c0-.9-.7-1.7-1.5-1.9C18.7 10.6 16 10 16 10s-1.3-1.4-2.2-2.3c-.5-.4-1.1-.7-1.8-.7H5c-.6 0-1.1.4-1.4.9l-1.4 2.9A3.7 3.7 0 0 0 2 12v4c0 .6.4 1 1 1h2',
    'M9 17h6',
  ],
  /** A part that opens in place; turned upside down once open. */
  chevronDown: ['M6 9l6 6 6-6'],
  /** Countdowns. Clocks never flip. */
  clock: ['M12 7v5l3 2'],
  /** Upload-style share: a box with an arrow out of it. */
  share: ['M4 12v7a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-7', 'M16 6l-4-4-4 4', 'M12 2v13'],
  bell: ['M6 8a6 6 0 0 1 12 0c0 7 3 9 3 9H3s3-2 3-9', 'M10.3 21a1.94 1.94 0 0 0 3.4 0'],
  settings: [
    'M4 21v-7',
    'M4 10V3',
    'M12 21v-9',
    'M12 8V3',
    'M20 21v-5',
    'M20 12V3',
    'M1 14h6',
    'M9 8h6',
    'M17 16h6',
  ],
  /** Lucide user, with a head in CIRCLES. */
  user: ['M5 21a7 7 0 0 1 14 0'],
  userPlus: ['M15 19v-1a4 4 0 0 0-4-4H7a4 4 0 0 0-4 4v1', 'M19 8v6', 'M16 11h6'],
  bring: [
    'M4 10a4 4 0 0 1 4-4h8a4 4 0 0 1 4 4v10a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2Z',
    'M9 6V4a2 2 0 0 1 2-2h2a2 2 0 0 1 2 2v2',
    'M8 21v-5a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v5',
  ],
  /** My bag (התיק שלי): a bag with a handle and a strap. */
  bag: [
    'M8 7V5.5A2.5 2.5 0 0 1 10.5 3h3A2.5 2.5 0 0 1 16 5.5V7',
    'M9 7h6a4 4 0 0 1 4 4v6a4 4 0 0 1-4 4H9a4 4 0 0 1-4-4v-6a4 4 0 0 1 4-4Z',
    'M9 14h6',
    'M9 14v2',
    'M15 14v2',
  ],
  // Trip tiles.
  tent: ['M3.5 20 12 5l8.5 15', 'M9 20l3-5.5 3 5.5', 'M2 20h20'],
  mountain: ['M2.5 19 9 8l4 6.5 2.5-3.5 6 8z'],
  /** Lucide plane. */
  plane: [
    'M17.8 19.2 16 11l3.5-3.5C21 6 21.5 4 21 3c-1-.5-3 0-4.5 1.5L13 8 4.8 6.2c-.5-.1-.9.1-1.1.5l-.3.5c-.2.5-.1 1 .3 1.3L9 12l-2 3H4l-1 1 3 2 2 3 1-1v-3l3-2 3.5 5.3c.3.4.8.5 1.3.3l.5-.2c.4-.3.6-.7.5-1.2z',
  ],
  /** Lucide snowflake. */
  snowflake: [
    'M2 12h20',
    'M12 2v20',
    'm20 16-4-4 4-4',
    'm4 8 4 4-4 4',
    'm16 4-4 4-4-4',
    'm8 20 4-4 4 4',
  ],
  sun: [
    'M12 2.5v2',
    'M12 19.5v2',
    'M2.5 12h2',
    'M19.5 12h2',
    'M5.3 5.3l1.4 1.4',
    'M17.3 17.3l1.4 1.4',
    'M5.3 18.7l1.4-1.4',
    'M17.3 6.7l1.4-1.4',
  ],
  flame: [
    'M12 3c.5 3 4 5 4 9.5a4 4 0 0 1-8 0c0-2 1-3.5 2-4.5 0 2 .8 3 2 3.5 0-3-1-5 0-8.5z',
    'M5 21h14',
  ],
  /** coins: where I stand with the trip's money */
  coins: [
    'M14 8A6 6 0 1 1 2 8a6 6 0 0 1 12 0Z',
    'M18.09 10.37A6 6 0 1 1 10.34 18',
    'M7 6h1v4',
    'm16.71 13.88.7.71-2.82 2.82',
  ],
  receipt: [
    'M4 2v20l2-1 2 1 2-1 2 1 2-1 2 1 2-1 2 1V2l-2 1-2-1-2 1-2-1-2 1-2-1-2 1Z',
    'M14 8H8',
    'M16 12H8',
    'M13 16H8',
  ],
  camera: [
    'M14.5 4h-5L7 7H4a2 2 0 0 0-2 2v9a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2V9a2 2 0 0 0-2-2h-3l-2.5-3z',
  ],
  image: [
    'M5 3h14a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2z',
    'm21 15-3.086-3.086a2 2 0 0 0-2.828 0L6 21',
  ],
  cart: ['M3 4h2l2.5 11h10L20 8H6.5'],
  utensils: ['M7 3v18', 'M4 3v5a3 3 0 0 0 6 0V3', 'M17 21v-7', 'M17 14h-3V8c0-3 1.5-5 3-5z'],
  /** "More options" (three dots). */
  more: ['M12 5h.01', 'M12 12h.01', 'M12 19h.01'],
  /** The same, lying down: what can be done with a whole list. */
  dots: ['M5 12h.01', 'M12 12h.01', 'M19 12h.01'],
  trash: [
    'M3 6h18',
    'M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6',
    'M8 6V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2',
  ],
} as const;

const CIRCLES: Partial<Record<IconName, { cx: number; cy: number; r: number }[]>> = {
  user: [{ cx: 12, cy: 8, r: 4 }],
  car: [
    { cx: 7, cy: 17, r: 2 },
    { cx: 17, cy: 17, r: 2 },
  ],
  userPlus: [{ cx: 9, cy: 7.5, r: 3.5 }],
  clock: [{ cx: 12, cy: 12, r: 9 }],
  info: [{ cx: 12, cy: 12, r: 9 }],
  alert: [{ cx: 12, cy: 12, r: 9 }],
  sun: [{ cx: 12, cy: 12, r: 4 }],
  camera: [{ cx: 12, cy: 13, r: 3 }],
  image: [{ cx: 9, cy: 9, r: 2 }],
  pin: [{ cx: 12, cy: 9.5, r: 2.5 }],
  locate: [
    { cx: 12, cy: 12, r: 7 },
    { cx: 12, cy: 12, r: 2.5 },
  ],
  cart: [
    { cx: 9, cy: 19, r: 1.5 },
    { cx: 17, cy: 19, r: 1.5 },
  ],
};

export type IconName = keyof typeof ICONS;

export function Icon({
  name,
  size = 22,
  color = colors.ink,
  strokeWidth = 2.25,
}: {
  name: IconName;
  size?: number;
  color?: string;
  strokeWidth?: number;
}) {
  return (
    <Svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke={color}
      strokeWidth={strokeWidth}
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      {ICONS[name].map((d) => (
        <Path key={d} d={d} />
      ))}
      {CIRCLES[name]?.map((c) => (
        <Circle key={`${c.cx}-${c.cy}`} {...c} />
      ))}
    </Svg>
  );
}
