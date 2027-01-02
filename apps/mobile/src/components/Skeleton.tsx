import { useEffect, useState, type ReactNode } from 'react';
import { Animated, Easing, StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';

import { useSurface } from './Surface';

import { he } from '@/i18n/he';
import { testId } from '@/lib/testId';
import { useReducedMotion } from '@/lib/useReducedMotion';
import { colors, radius, space } from '@/theme';

/** Placeholder fill: a line that shows on the paper, and paper on white. */
const useWell = () => (useSurface() === 'paper' ? colors.line : colors.ground);

/**
 * The shape of a screen while its data loads, pulsing (still under reduced motion). Labeled once
 * for screen readers, and `loading` for the UI tests to wait on its absence.
 */
function SkeletonRoot({ children, style }: { children: ReactNode; style?: StyleProp<ViewStyle> }) {
  const reduced = useReducedMotion();
  const [opacity] = useState(() => new Animated.Value(1));
  useEffect(() => {
    if (reduced) return;
    const half = { duration: 600, easing: Easing.inOut(Easing.ease), useNativeDriver: true };
    const pulse = Animated.loop(
      Animated.sequence([
        Animated.timing(opacity, { ...half, toValue: 0.55 }),
        Animated.timing(opacity, { ...half, toValue: 1 }),
      ]),
    );
    pulse.start();
    return () => {
      pulse.stop();
      opacity.setValue(1);
    };
  }, [reduced, opacity]);

  return (
    <Animated.View
      style={[style, { opacity }]}
      accessible
      accessibilityRole="progressbar"
      accessibilityLabel={he.states.loading}
      {...testId('loading')}
    >
      {children}
    </Animated.View>
  );
}

/** A line of text; `width` as a share of the row. */
function Line({ width = '100%', height = 14 }: { width?: `${number}%`; height?: number }) {
  const well = useWell();
  return <View style={{ width, height, borderRadius: height / 2, backgroundColor: well }} />;
}

function SkeletonCircle({ size }: { size: number }) {
  const well = useWell();
  return (
    <View style={{ width: size, height: size, borderRadius: size / 2, backgroundColor: well }} />
  );
}

/** A block of lines on the paper, under a cover of `cover` px. */
function SkeletonCard({
  cover,
  children,
  style,
}: {
  cover?: number;
  children?: ReactNode;
  style?: StyleProp<ViewStyle>;
}) {
  const well = useWell();
  return (
    <View style={style}>
      {cover !== undefined && (
        <View style={{ height: cover, borderRadius: radius.card, backgroundColor: well }} />
      )}
      {children && <View style={styles.body}>{children}</View>}
    </View>
  );
}

export const Skeleton = Object.assign(SkeletonRoot, {
  Line,
  Circle: SkeletonCircle,
  Card: SkeletonCard,
});

const styles = StyleSheet.create({
  body: { paddingVertical: space[3], gap: space[3] },
});
