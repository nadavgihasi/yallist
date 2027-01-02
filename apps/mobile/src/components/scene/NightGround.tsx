import type { ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';
import Svg, { Path } from 'react-native-svg';

import { colors, space } from '@/theme';

/** The night at the foot of a wide window's panel, under a line of hills. */
export function NightGround({
  width,
  height,
  top = 26,
  children,
}: {
  width: number;
  height: number;
  /** Where what's on it starts. */
  top?: number;
  children: ReactNode;
}) {
  return (
    <View style={[styles.ground, { height, paddingTop: top }]}>
      <Svg width={width} height={height} style={styles.hill} aria-hidden>
        <Path
          d={`M0 14 C${width * 0.2} 2 ${width * 0.4} 18 ${width * 0.6} 9 C${width * 0.8} 1 ${width * 0.9} 13 ${width} 7 V${height} H0 Z`}
          fill={colors.scene.night}
        />
      </Svg>
      {children}
    </View>
  );
}

const styles = StyleSheet.create({
  ground: {
    position: 'absolute',
    bottom: 0,
    start: 0,
    end: 0,
    paddingHorizontal: space[6],
    gap: space[3],
    alignItems: 'stretch',
  },
  hill: { position: 'absolute', top: 0, start: 0 },
});
