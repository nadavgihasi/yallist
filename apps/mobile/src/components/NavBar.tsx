import { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import Animated, { Easing, useAnimatedStyle, withTiming } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Path } from 'react-native-svg';

import { testId } from '@/lib/testId';
import { useReducedMotion } from '@/lib/useReducedMotion';
import { colors, fonts, motion } from '@/theme';

/** The hill line rises into the page this much; the bar's own height is 64 under it. */
const HILL = 8;
const TENT = { width: 30, height: 24, above: 11 } as const;

export interface Place<T extends string> {
  id: T;
  label: string;
  /** What is missing there, in yellow. Zero shows nothing. */
  count?: number;
  /** The label with its count as a sentence, for screen readers. */
  spoken?: string;
}

/**
 * A trip's four places, on the night ground at the bottom. A tent stands over the one that is
 * open. Part of the layout: the page ends above the tent and never runs under it.
 */
export function NavBar<T extends string>({
  places,
  value,
  onChange,
  label,
}: {
  places: readonly Place<T>[];
  value: T;
  /** Also called for the place that is open, so that it can scroll to its top. */
  onChange: (id: T) => void;
  label: string;
}) {
  const insets = useSafeAreaInsets();
  const reduced = useReducedMotion();
  const [width, setWidth] = useState(0);
  const step = width / places.length;
  const at = places.findIndex((p) => p.id === value);
  // Transforms aren't mirrored: in RTL the first place is at the right.
  const tent = useAnimatedStyle(() => {
    const x = -at * step;
    return {
      transform: [
        {
          translateX: reduced
            ? x
            : withTiming(x, {
                duration: motion.base,
                easing: Easing.bezier(...motion.easing.out),
              }),
        },
      ],
    };
  }, [at, step, reduced]);
  const height = HILL + 64 + insets.bottom;
  return (
    <View style={styles.wrap} onLayout={(e) => setWidth(e.nativeEvent.layout.width)}>
      <View style={{ height }}>
        {width > 0 && (
          <Svg width={width} height={height} style={styles.ground} aria-hidden>
            <Path
              d={`M0 14 C${width * 0.2} 2 ${width * 0.4} 16 ${width * 0.6} 8 C${width * 0.8} 1 ${width * 0.9} 12 ${width} 7 V${height} H0 Z`}
              fill={colors.scene.night}
            />
          </Svg>
        )}
        {width > 0 && (
          <Animated.View style={[styles.tent, { start: step / 2 - TENT.width / 2 }, tent]}>
            <Svg width={TENT.width} height={TENT.height} aria-hidden>
              <Path d="M0 24 L15 0 L30 24 Z" fill={colors.scene.tent} />
              <Path d="M15 24 V9 L23 24 Z" fill={colors.scene.tentDoor} />
            </Svg>
          </Animated.View>
        )}
        <View style={styles.places} accessibilityRole="tablist" accessibilityLabel={label}>
          {places.map((p) => {
            const on = p.id === value;
            return (
              <Pressable
                key={p.id}
                accessibilityRole="tab"
                aria-selected={on}
                accessibilityLabel={p.spoken ?? p.label}
                onPress={() => onChange(p.id)}
                style={({ pressed }) => [styles.place, pressed && styles.pressed]}
                {...testId(`trip-tab-${p.id}`)}
              >
                <Text
                  maxFontSizeMultiplier={1.15}
                  numberOfLines={1}
                  style={[styles.label, on && styles.on]}
                >
                  {p.label}
                  {!!p.count && <Text style={styles.count}> {p.count}</Text>}
                </Text>
              </Pressable>
            );
          })}
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  // Room for the tent, so that it stands on the page's own ground and over nothing.
  wrap: { paddingTop: TENT.above, backgroundColor: colors.ground },
  ground: { position: 'absolute', top: 0, start: 0 },
  tent: { position: 'absolute', top: -TENT.above },
  places: { flexDirection: 'row', height: 64, marginTop: HILL },
  place: { flex: 1, alignItems: 'center', justifyContent: 'center', paddingTop: 4 },
  pressed: { opacity: 0.7 },
  label: { fontFamily: fonts.regular, fontSize: 16, lineHeight: 22, color: colors.onPrimary },
  on: { fontFamily: fonts.extraBold },
  count: { fontFamily: fonts.bold, fontSize: 15, color: colors.scene.tent },
});
