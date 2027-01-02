import type { ReactNode } from 'react';
import {
  Platform,
  StyleSheet,
  Text,
  useWindowDimensions,
  View,
  type TextStyle,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import type { AvatarPerson } from '@/components/Avatar';
import { COVERS } from '@/components/coverScenes';
import { PANEL_NAME_TOP, panelScene } from '@/components/scene/geometry';
import { Evening } from '@/components/scene/Evening';
import { NightGround } from '@/components/scene/NightGround';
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
  evening = false,
  people,
  rail,
}: {
  trip: TripData['trip'];
  now: string;
  width: number;
  onBack: () => void;
  action?: HeaderAction;
  /** Everything on the list is covered: its evening, with `people`, for the day. */
  evening?: boolean;
  people: AvatarPerson[];
  /** The four places, given the height of a row. */
  rail: (rowHeight: number) => ReactNode;
}) {
  const { height } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const { low, title, ground, hz, disc } = panelScene(
    trip.name,
    width,
    height - insets.top - insets.bottom,
  );
  const color = evening || COVERS[trip.cover].dark ? colors.onPrimary : colors.ink;
  const night = height - ground - insets.bottom;
  const sun = sunOf(trip.startsOn, trip.endsOn, now);
  return (
    <View style={{ width, height }} {...testId(`trip-hero-cover-${trip.cover}`)}>
      {evening ? (
        <Evening
          width={width}
          inset={insets.top}
          height={height}
          ground={night - 24}
          wave={false}
          people={people}
        />
      ) : (
        <Scene
          cover={trip.cover}
          sun={sun}
          width={width}
          height={height}
          hz={hz + insets.top}
          disc={{ ...disc, top: disc.top + insets.top }}
          wave={false}
          animate
        />
      )}
      <BackArrow onPress={onBack} color={color} top={space[2] + insets.top} />
      <View style={[styles.name, { top: PANEL_NAME_TOP + insets.top }]} pointerEvents="none">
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
      <NightGround width={width} height={ground + insets.bottom} top={low ? 18 : 26}>
        {rail(low ? 44 : 50)}
        {action && !low && <InvitePill action={action} wide />}
      </NightGround>
      {/* A low window: on the arrow's line, as on a phone. */}
      {action && low && (
        <View style={[styles.top, { top: space[2] + insets.top }]}>
          <InvitePill action={action} />
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  name: { position: 'absolute', start: space[6], end: space.screen, gap: 5 },
  title: { fontFamily: fonts.black, letterSpacing: -0.6, writingDirection: 'rtl' },
  dates: { fontFamily: fonts.bold, fontSize: 15, lineHeight: 20 },
  spoken: { position: 'absolute', width: 1, height: 1, opacity: 0, overflow: 'hidden' },
  top: { position: 'absolute', end: space[3] },
});
