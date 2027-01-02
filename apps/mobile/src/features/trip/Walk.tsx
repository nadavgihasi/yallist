import { useEffect, type ReactNode } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import Animated, {
  Easing,
  useAnimatedStyle,
  useSharedValue,
  withTiming,
} from 'react-native-reanimated';
import Svg, { Path } from 'react-native-svg';

import { Avatar, type AvatarPerson } from '@/components/Avatar';
import { ridge, STRIP_H } from '@/components/scene/Strip';
import { useReducedMotion } from '@/lib/useReducedMotion';
import { avatarSize, colors, fonts, motion } from '@/theme';

import { walkers } from './walk';

/**
 * The friends on their way along the ridge to the tent, on the list's strip: the more is taken, the
 * further they are. A drawing: the headline under it says the same in words.
 */
export function Walk({
  people,
  share,
  width,
  inset,
}: {
  people: AvatarPerson[];
  /** How much of what is shared is taken, 0 to 1. */
  share: number;
  width: number;
  inset: number;
}) {
  const { spots, more } = walkers(people.length, share, width);
  return (
    <View style={[styles.strip, { width, top: inset }]} pointerEvents="none" aria-hidden>
      <Svg width={width} height={STRIP_H} style={styles.path}>
        <Path
          d={trail(width)}
          fill="none"
          stroke={colors.scene.sun}
          strokeWidth={3}
          strokeLinecap="round"
          strokeDasharray="1 8"
          opacity={0.75}
        />
      </Svg>
      {spots.map((x, i) => (
        <Walker key={i} x={width - x} y={ridge(x, width) - SIZE + 4}>
          {i === spots.length - 1 && more > 0 ? (
            <View style={styles.more}>
              <Text style={styles.moreText}>+{more}</Text>
            </View>
          ) : (
            <Avatar person={people[i]!} size={SIZE} />
          )}
        </Walker>
      ))}
    </View>
  );
}

const SIZE = avatarSize.sm;

/** Takes a step when the share changes; stands in place when it first shows. */
function Walker({
  x,
  y,
  children,
}: {
  /** From the start side. */
  x: number;
  y: number;
  children: ReactNode;
}) {
  const reduced = useReducedMotion();
  const at = useSharedValue({ x, y });
  useEffect(() => {
    const to = { x, y };
    at.set(
      reduced
        ? to
        : withTiming(to, { duration: motion.slow, easing: Easing.bezier(...motion.easing.out) }),
    );
  }, [at, reduced, x, y]);
  const style = useAnimatedStyle(() => ({
    transform: [{ translateX: -(at.get().x - SIZE / 2) }, { translateY: at.get().y }],
  }));
  return <Animated.View style={[styles.walker, style]}>{children}</Animated.View>;
}

/** Dots from home, at the start side, to the tent's door. */
function trail(width: number): string {
  let d = `M${width} ${(ridge(width, width) + 3).toFixed(1)}`;
  for (let x = width - 6; x >= 56; x -= 6) d += ` L${x} ${(ridge(x, width) + 3).toFixed(1)}`;
  return d;
}

const styles = StyleSheet.create({
  strip: { position: 'absolute', start: 0, height: STRIP_H },
  path: { position: 'absolute', top: 0, start: 0 },
  walker: { position: 'absolute', top: 0, start: 0 },
  more: {
    width: SIZE,
    height: SIZE,
    borderRadius: SIZE / 2,
    borderWidth: 2,
    borderColor: colors.card,
    backgroundColor: colors.scene.sun,
    alignItems: 'center',
    justifyContent: 'center',
  },
  moreText: { fontFamily: fonts.extraBold, fontSize: 11, color: colors.ink },
});
