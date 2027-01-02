import { useEffect, type ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, {
  Easing,
  useAnimatedStyle,
  useSharedValue,
  withDelay,
  withTiming,
} from 'react-native-reanimated';
import Svg, { Circle, Defs, Path, RadialGradient, Rect, Stop } from 'react-native-svg';

import { eveningSpots, wavePath } from './geometry';

import { Avatar, type AvatarPerson } from '@/components/Avatar';
import { testId } from '@/lib/testId';
import { useReducedMotion } from '@/lib/useReducedMotion';
import { colors, motion } from '@/theme';

/** The header's evening on a phone, without the safe area, and the line its tent stands on. */
export const EVENING_H = 236;
const EVENING_GROUND = 182;
const FACE = 34;

/** How far across the sky, and how far down it. */
const STARS = [
  [0.12, 0.36],
  [0.26, 0.51],
  [0.4, 0.34],
  [0.66, 0.4],
  [0.8, 0.56],
  [0.92, 0.37],
  [0.55, 0.32],
] as const;

/**
 * Everything is covered: evening falls, the tent is lit from inside and the friends gather around
 * it. Over the list on a phone, and in the panel of a wide window in the place of the day.
 */
export function Evening({
  width,
  inset = 0,
  height = EVENING_H + inset,
  ground = EVENING_GROUND + inset,
  wave = true,
  people,
}: {
  width: number;
  inset?: number;
  height?: number;
  /** The line the tent stands on, from the top. */
  ground?: number;
  /** The paper's wave at the bottom; the wide panel has none. */
  wave?: boolean;
  people: AvatarPerson[];
}) {
  const tent = width / 2 - 20;
  const { night, sun } = colors.scene;
  const g = ground;
  const spots = eveningSpots(people.length, width);
  return (
    <View style={{ width, height }} aria-hidden {...testId('list-evening')}>
      <Svg width={width} height={height}>
        <Defs>
          <RadialGradient id="lit-tent">
            <Stop offset="0" stopColor={sun} stopOpacity="0.95" />
            <Stop offset="0.45" stopColor={colors.illustration.sky} stopOpacity="0.45" />
            <Stop offset="1" stopColor={colors.illustration.sky} stopOpacity="0" />
          </RadialGradient>
        </Defs>
        <Rect width={width} height={height} fill={DUSK} />
        {STARS.map(([x, y]) => (
          <Circle key={x} cx={x * width} cy={inset + y * (g - inset)} r="2" fill={sun} />
        ))}
        <Path
          d={`M0 ${g - 22} C${width * 0.2} ${g - 50} ${width * 0.4} ${g - 30} ${width * 0.6} ${g - 46} C${width * 0.8} ${g - 58} ${width * 0.9} ${g - 40} ${width} ${g - 50} V${height} H0 Z`}
          fill={RIDGE}
        />
        <Circle cx={tent} cy={g - 26} r="130" fill="url(#lit-tent)" />
        <Path
          d={`M0 ${g} C${width * 0.25} ${g - 8} ${width * 0.6} ${g + 8} ${width} ${g - 4} V${height} H0 Z`}
          fill={night}
        />
        <Path
          d={`M${tent - 58} ${g + 6} L${tent} ${g - 80} L${tent + 58} ${g + 6} Z`}
          fill={CANVAS}
        />
        <Path d={`M${tent} ${g + 6} V${g - 52} L${tent + 28} ${g + 6} Z`} fill={LIGHT} />
        {wave && <Path d={wavePath(width, height)} fill={colors.ground} />}
      </Svg>
      {spots.map((x, i) => (
        <Arriving key={i} at={i}>
          <View style={[styles.face, { end: x - FACE / 2, top: g - 27 + (i % 2) * 4 }]}>
            <Avatar person={people[i]!} size={FACE} />
          </View>
        </Arriving>
      ))}
    </View>
  );
}

/** The canvas lit from inside, and the light itself; the sky and the hills after the sun. */
const DUSK = '#3A2F7A';
const RIDGE = '#54398F';
const CANVAS = '#FFE27A';
const LIGHT = '#FFF6DC';

/** One after the other, as the evening opens; all there at once with reduced motion. */
function Arriving({ at, children }: { at: number; children: ReactNode }) {
  const reduced = useReducedMotion();
  const here = useSharedValue(0);
  useEffect(() => {
    here.set(
      reduced
        ? 1
        : withDelay(
            motion.base + at * 120,
            withTiming(1, { duration: motion.slow, easing: Easing.bezier(...motion.easing.out) }),
          ),
    );
  }, [at, here, reduced]);
  const style = useAnimatedStyle(() => ({
    opacity: here.get(),
    transform: [{ translateY: (1 - here.get()) * 16 }],
  }));
  return (
    <Animated.View style={[StyleSheet.absoluteFill, style]} pointerEvents="none">
      {children}
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  face: { position: 'absolute' },
});
