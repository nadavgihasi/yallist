import type { CoverId } from '@yallist/domain';
import { memo, useEffect } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import Animated, {
  Easing,
  useAnimatedStyle,
  useSharedValue,
  withTiming,
} from 'react-native-reanimated';
import Svg, { Circle, Defs, G, Path, RadialGradient, Rect, Stop } from 'react-native-svg';

import { COVERS } from '../coverScenes';

import { coverSunY, landPlace, wavePath, type Disc } from './geometry';
import type { Sun } from './sun';

import { useReducedMotion } from '@/lib/useReducedMotion';
import { colors, fonts, motion } from '@/theme';

/** The glow reaches this far, in radii of the disc. */
const GLOW = 1.5;
/** A drawing holds text and land together, so large text stops here. */
const MAX_FONT_SCALE = 1.15;

/**
 * A trip's place: its cover's sky, its sun with the countdown on it, and its land in front of the
 * sun. `hz` is where the land begins, from the top. Nothing in it is laid out by its content, so
 * it never measures itself.
 */
export function Scene({
  cover,
  sun,
  width,
  height,
  hz,
  disc,
  wave = true,
  animate = false,
}: {
  cover: CoverId;
  sun: Sun;
  width: number;
  height: number;
  hz: number;
  disc: Disc;
  /** The paper's wave at the bottom; the wide panel has none. */
  wave?: boolean;
  /** Sink once from yesterday's place to today's. */
  animate?: boolean;
}) {
  const parts = COVERS[cover];
  const y = coverSunY(parts, sun.days, width, hz, disc);
  const yesterday = coverSunY(parts, sun.days + 1, width, hz, disc) - y;
  const sinking = useSinking(animate ? yesterday : 0);
  const box = { end: disc.x - disc.r, top: y - disc.r, width: disc.r * 2, height: disc.r * 2 };
  return (
    <View style={{ width, height, backgroundColor: parts.sky, overflow: 'hidden' }}>
      <Animated.View style={[styles.layer, box, sinking]} aria-hidden>
        <SunDisc color={parts.disc?.fill ?? parts.sun!} r={disc.r} days={sun.days} />
      </Animated.View>
      <Land cover={cover} width={width} height={height} hz={hz} wave={wave} />
      {sun.words && (
        <Animated.View style={[styles.layer, box, sinking]} aria-hidden>
          <SunWords words={sun.words} r={disc.r} set={sun.days <= 0 ? 0.95 : 0.5} />
        </Animated.View>
      )}
    </View>
  );
}

/** Moves from `from` to its place, once per mount. */
function useSinking(from: number) {
  const reduced = useReducedMotion();
  const offset = useSharedValue(from);
  useEffect(() => {
    offset.set(
      reduced
        ? 0
        : withTiming(0, { duration: motion.sun, easing: Easing.bezier(...motion.easing.out) }),
    );
  }, [offset, reduced]);
  return useAnimatedStyle(() => ({ transform: [{ translateY: offset.get() }] }));
}

/** Warmer the nearer the trip is. Drawn once and moved as a layer. */
const SunDisc = memo(function SunDisc({
  color,
  r,
  days,
}: {
  color: string;
  r: number;
  days: number;
}) {
  const glow = 0.25 + Math.max(0, 1 - days / 21) * 0.4;
  const size = r * 2 * GLOW;
  const id = `glow-${color.slice(1)}-${Math.round(glow * 100)}`;
  return (
    <Svg
      width={size}
      height={size}
      viewBox={`${-GLOW} ${-GLOW} ${GLOW * 2} ${GLOW * 2}`}
      style={{ position: 'absolute', top: r - size / 2, start: r - size / 2 }}
    >
      <Defs>
        <RadialGradient id={id} cx="0" cy="0" r={GLOW} gradientUnits="userSpaceOnUse">
          <Stop offset={1 / GLOW} stopColor={color} stopOpacity={glow} />
          <Stop offset={1.3 / GLOW} stopColor={color} stopOpacity={glow * 0.55} />
          <Stop offset="1" stopColor={color} stopOpacity="0" />
        </RadialGradient>
      </Defs>
      <Circle r={GLOW} fill={`url(#${id})`} />
      <Circle r="1" fill={color} />
    </Svg>
  );
});

/** Drawn once per cover and size: neither scrolling nor the day reaches it. */
const Land = memo(function Land({
  cover,
  width,
  height,
  hz,
  wave,
}: {
  cover: CoverId;
  width: number;
  height: number;
  hz: number;
  wave: boolean;
}) {
  const parts = COVERS[cover];
  const { scale, x, y } = landPlace(parts, width, hz);
  return (
    <Svg width={width} height={height} style={styles.land} aria-hidden>
      <G transform={`translate(${x} ${y}) scale(${scale})`}>
        {/* The land carries on below the drawing. */}
        <Rect y="298" width="390" height={height} fill={parts.ground} />
        {parts.back}
        {parts.land}
        {parts.header}
      </G>
      {wave && <Path d={wavePath(width, height)} fill={colors.ground} />}
    </Svg>
  );
});

function SunWords({
  words: [over, big, under],
  r,
  set,
}: {
  words: [string, string, string];
  r: number;
  /** How much of the disc the land hides, for one word on its own: it stands in what is left. */
  set: number;
}) {
  if (!over) {
    return (
      <View style={styles.words}>
        <Text
          maxFontSizeMultiplier={MAX_FONT_SCALE}
          style={[styles.big, { fontSize: r * 0.56, lineHeight: r * 0.72, marginBottom: r * set }]}
        >
          {big}
        </Text>
      </View>
    );
  }
  // The digits' own line is taller than what they fill: pull the small lines towards them.
  const digits = r * (big.length > 2 ? 0.72 : big.length > 1 ? 0.98 : 1.12);
  const small = { fontSize: r * 0.235, lineHeight: r * 0.3 };
  return (
    <View style={[styles.words, { paddingBottom: r * 0.06 }]}>
      <Text maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.small, small]}>
        {over}
      </Text>
      <Text
        maxFontSizeMultiplier={MAX_FONT_SCALE}
        style={[
          styles.big,
          styles.digits,
          {
            fontSize: digits,
            lineHeight: digits * 1.2,
            marginVertical: (r * 0.9 - digits * 1.2) / 2,
          },
        ]}
      >
        {big}
      </Text>
      <Text maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.small, small]}>
        {under}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  layer: { position: 'absolute' },
  land: { position: 'absolute', top: 0, start: 0 },
  words: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  small: { fontFamily: fonts.bold, color: colors.ink },
  big: { fontFamily: fonts.black, color: colors.ink, textAlign: 'center' },
  digits: { letterSpacing: -2, fontVariant: ['tabular-nums'] },
});
