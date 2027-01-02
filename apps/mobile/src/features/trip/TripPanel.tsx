import type { ReactNode } from 'react';
import {
  Platform,
  StyleSheet,
  Text,
  useWindowDimensions,
  View,
  type TextStyle,
} from 'react-native';
import Svg, { Path } from 'react-native-svg';

import { COVERS } from '@/components/coverScenes';
import { PANEL_NAME_TOP, panelScene } from '@/components/scene/geometry';
import { Scene } from '@/components/scene/Scene';
import { sunOf } from '@/components/scene/sun';
import { formatRange } from '@/lib/dates';
import { testId } from '@/lib/testId';
import type { TripData } from '@/state/types';
import { colors, fonts, space } from '@/theme';

import { BackArrow, InvitePill, type HeaderAction } from './TripHeader';

const balanced = (Platform.OS === 'web' ? { textWrap: 'balance' } : {}) as TextStyle;

/**
 * The trip's place as a full-height panel beside a wide page: the only picture on the screen, with
 * the name, the sun, and the places on its night ground.
 */
export function TripPanel({
  trip,
  now,
  width,
  onBack,
  action,
  rail,
}: {
  trip: TripData['trip'];
  now: string;
  width: number;
  onBack: () => void;
  action?: HeaderAction;
  /** The four places, given the height of a row. */
  rail: (rowHeight: number) => ReactNode;
}) {
  const { height } = useWindowDimensions();
  const { low, title, ground, hz, disc } = panelScene(trip.name, width, height);
  const color = COVERS[trip.cover].dark ? colors.onPrimary : colors.ink;
  const sun = sunOf(trip.startsOn, trip.endsOn, now);
  return (
    <View style={{ width, height }} {...testId(`trip-hero-cover-${trip.cover}`)}>
      <Scene
        cover={trip.cover}
        sun={sun}
        width={width}
        height={height}
        hz={hz}
        disc={disc}
        wave={false}
        animate
      />
      <BackArrow onPress={onBack} color={color} top={space[2]} />
      <View style={styles.name} pointerEvents="none">
        <Text
          style={[styles.title, balanced, { color, fontSize: title.size, lineHeight: title.line }]}
          accessibilityRole="header"
          {...testId('trip-title')}
        >
          {trip.name}
        </Text>
        <Text style={[styles.dates, { color }]}>{formatRange(trip.startsOn, trip.endsOn)}</Text>
        {sun.words && (
          <Text style={styles.spoken} {...testId('trip-countdown')}>
            {sun.label}
          </Text>
        )}
      </View>
      <View style={[styles.ground, { height: ground }]}>
        <Svg width={width} height={ground} style={styles.hill} aria-hidden>
          <Path
            d={`M0 14 C${width * 0.2} 2 ${width * 0.4} 18 ${width * 0.6} 9 C${width * 0.8} 1 ${width * 0.9} 13 ${width} 7 V${ground} H0 Z`}
            fill={colors.scene.night}
          />
        </Svg>
        <View style={{ paddingTop: low ? 18 : 26 }}>{rail(low ? 44 : 50)}</View>
        {action && !low && <InvitePill action={action} wide />}
      </View>
      {/* A low window: on the arrow's line, as on a phone. */}
      {action && low && (
        <View style={styles.top}>
          <InvitePill action={action} />
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  name: { position: 'absolute', top: PANEL_NAME_TOP, start: space[6], end: space.screen, gap: 5 },
  title: { fontFamily: fonts.black, letterSpacing: -0.6, writingDirection: 'rtl' },
  dates: { fontFamily: fonts.bold, fontSize: 15, lineHeight: 20 },
  spoken: { position: 'absolute', width: 1, height: 1, opacity: 0, overflow: 'hidden' },
  ground: {
    position: 'absolute',
    bottom: 0,
    start: 0,
    end: 0,
    paddingHorizontal: space[6],
    gap: space[3],
  },
  hill: { position: 'absolute', top: 0, start: 0 },
  top: { position: 'absolute', top: space[2], end: space[3] },
});
