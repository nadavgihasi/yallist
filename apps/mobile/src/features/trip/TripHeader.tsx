import { useState, type ReactNode } from 'react';
import {
  Platform,
  StyleSheet,
  Text,
  type TextStyle,
  useWindowDimensions,
  View,
} from 'react-native';
import Animated, {
  Extrapolation,
  interpolate,
  useAnimatedReaction,
  useAnimatedStyle,
  type SharedValue,
} from 'react-native-reanimated';
import { scheduleOnRN } from 'react-native-worklets';

import { COVERS } from '@/components/coverScenes';
import { Icon, type IconName } from '@/components/Icon';
import { EVENING_H } from '@/components/scene/Evening';
import { titleStep, tripScene } from '@/components/scene/geometry';
import { Scene } from '@/components/scene/Scene';
import { Strip, STRIP_H } from '@/components/scene/Strip';
import { sunOf } from '@/components/scene/sun';
import { Tap } from '@/components/Tap';
import { he } from '@/i18n/he';
import { formatRange } from '@/lib/dates';
import { testId } from '@/lib/testId';
import type { TripData } from '@/state/types';
import { colors, fonts, space, type } from '@/theme';

import type { PlaceId } from './place';

/** Lines of about one length, where the browser can: no last word on its own. */
const balanced = (Platform.OS === 'web' ? { textWrap: 'balance' } : {}) as TextStyle;
/** Text over a drawing grows only this much. */
const MAX_FONT_SCALE = 1.15;

/** How tall the header is on a place, open and once the page is scrolled. */
export function useHeaderSize(
  place: PlaceId,
  width: number,
  inset: number,
  /** The list has its evening. */
  evening = false,
) {
  const { fontScale } = useWindowDimensions();
  const scene = tripScene(width, fontScale > 1);
  const min = STRIP_H + inset;
  const max = place === 'trip' ? scene.height + inset : evening ? EVENING_H + inset : min;
  return { scene, min, max };
}

/**
 * The top of a trip: its place with the sun and the name on הטיול, which scrolls away with the page
 * down to a strip of the same landscape, and only the strip on the other places. It lies over the
 * page's top and lets a drag on the sky through to it.
 */
export function TripHeader({
  place,
  trip,
  now,
  width,
  inset,
  scrollY,
  collapsed,
  onBack,
  action,
  walk,
  evening,
}: {
  place: PlaceId;
  trip: TripData['trip'];
  now: string;
  width: number;
  inset: number;
  scrollY: SharedValue<number>;
  /** The page is scrolled past the scene: only the strip is left. */
  collapsed: boolean;
  onBack: () => void;
  action?: HeaderAction;
  /** What stands on the strip, where a place has something there. */
  walk?: ReactNode;
  /** In the strip's place until the page scrolls: everything on the list is covered. */
  evening?: ReactNode;
}) {
  const { scene, min, max } = useHeaderSize(place, width, inset, !!evening);
  const way = max - min;
  const open = place === 'trip';
  const tall = open || !!evening;
  const strip = !tall || collapsed;
  const { disc } = scene;
  const cover = COVERS[trip.cover];
  const onSky = cover.dark || evening ? colors.onPrimary : colors.ink;
  const sun = sunOf(trip.startsOn, trip.endsOn, now);

  // The scene moves with the page, so its wave stays on the first row, and stops under the strip.
  const moved = useAnimatedStyle(() => ({
    transform: [{ translateY: -Math.min(Math.max(scrollY.get(), 0), way) }],
  }));
  // Gone before they reach the back button, which stays.
  // By then they're also out of reach.
  const [gone, setGone] = useState(false);
  useAnimatedReaction(
    () => scrollY.get() >= FADED,
    (is, was) => {
      if (is !== was) scheduleOnRN(setGone, is);
    },
  );
  const texts = useAnimatedStyle(() => ({
    opacity: interpolate(scrollY.get(), [0, FADED], [1, 0], Extrapolation.CLAMP),
  }));
  const stripShown = useAnimatedStyle(() => ({
    opacity: tall ? interpolate(scrollY.get(), [way * 0.8, way], [0, 1], Extrapolation.CLAMP) : 1,
  }));

  const smallTitle = useAnimatedStyle(() => ({
    opacity: open ? interpolate(scrollY.get(), [20, 40], [0, 1], Extrapolation.CLAMP) : 1,
  }));

  const room = width - space.screen * 2 - disc.r * 2 - 16;
  const small = width < 360;
  const title = type.tripTitle[titleStep(trip.name, small ? room / 0.86 : room)];
  const shrink = small ? 0.86 : 1;
  const dates = formatRange(trip.startsOn, trip.endsOn);
  return (
    <View style={[styles.header, { width }]} pointerEvents="box-none">
      <Animated.View
        style={[{ width, height: scene.height + inset }, !open && styles.hidden, moved]}
        pointerEvents="box-none"
        {...testId(`trip-hero-cover-${trip.cover}`)}
      >
        <View style={StyleSheet.absoluteFill} pointerEvents="none">
          <Scene
            cover={trip.cover}
            sun={sun}
            width={width}
            height={scene.height + inset}
            hz={scene.hz + inset}
            disc={{ ...disc, top: disc.top + inset }}
            animate
          />
          <Animated.View
            style={[styles.texts, { top: 62 + inset, width: room }, texts]}
            aria-hidden={strip}
          >
            <Text
              style={[
                title,
                styles.rtl,
                balanced,
                {
                  color: onSky,
                  fontSize: title.fontSize * shrink,
                  lineHeight: title.lineHeight * shrink,
                },
              ]}
              numberOfLines={3}
              maxFontSizeMultiplier={MAX_FONT_SCALE}
              accessibilityRole="header"
              {...testId(open ? 'trip-title' : undefined)}
            >
              {trip.name}
            </Text>
            <Text style={[styles.dates, { color: onSky }]} maxFontSizeMultiplier={MAX_FONT_SCALE}>
              {small ? dates.split(', ').pop() : dates}
            </Text>
          </Animated.View>
          {/* The sun says it in three lines; here it is one sentence. */}
          {sun.words && (
            <Text style={styles.spoken} {...testId(open ? 'trip-countdown' : undefined)}>
              {sun.label}
            </Text>
          )}
        </View>
        {action && (
          <Animated.View
            style={[styles.action, { top: space[2] + inset }, texts]}
            pointerEvents={gone ? 'none' : 'box-none'}
          >
            <InvitePill action={action} hidden={strip || gone} />
          </Animated.View>
        )}
      </Animated.View>
      {evening && (
        <Animated.View style={[styles.evening, moved]} pointerEvents="none">
          {evening}
        </Animated.View>
      )}
      <Animated.View
        // Once it's there it takes its taps, or they would reach the rows that scrolled under it.
        pointerEvents={strip ? 'auto' : 'none'}
        aria-hidden={!strip}
        style={[styles.strip, { height: min }, stripShown]}
      >
        <Strip width={width} inset={inset} />
        {walk}
      </Animated.View>
      {/* Beside the arrow as soon as the large one fades, over the sky and then over the strip. */}
      <Animated.View
        pointerEvents="none"
        aria-hidden={open && !strip}
        style={[
          styles.smallTitle,
          { top: inset + space[2], end: strip || !open ? space[4] : disc.r * 2 + space[4] },
          smallTitle,
        ]}
      >
        <Text
          style={[styles.smallText, { color: strip ? colors.ink : onSky }]}
          numberOfLines={1}
          maxFontSizeMultiplier={MAX_FONT_SCALE}
          accessibilityRole="header"
          {...testId(open ? undefined : 'trip-title')}
        >
          {trip.name}
        </Text>
      </Animated.View>
      <BackArrow onPress={onBack} color={strip ? colors.ink : onSky} top={inset + space[2]} />
    </View>
  );
}

/** How far the page scrolls until the name and the action on the sky are gone. */
const FADED = 36;

/** The trip's own action, on its sky. */
export interface HeaderAction {
  label: string;
  icon: IconName;
  onPress: () => void;
  testID: string;
}

export function InvitePill({
  action,
  hidden = false,
  wide = false,
}: {
  action: HeaderAction;
  /** Scrolled away: out of reach of screen readers and the keyboard. */
  hidden?: boolean;
  /** As wide as what it's in. */
  wide?: boolean;
}) {
  return (
    <Tap
      onPress={action.onPress}
      aria-hidden={hidden}
      tabIndex={hidden ? -1 : 0}
      style={({ pressed }) => [styles.pill, wide && styles.pillWide, pressed && styles.pressed]}
      testID={action.testID}
    >
      <Icon name={action.icon} size={20} color={colors.ink} />
      <Text style={styles.pillText} maxFontSizeMultiplier={MAX_FONT_SCALE}>
        {action.label}
      </Text>
    </Tap>
  );
}

/** Back to all the trips. `top` is its distance from the top of the screen. */
export function BackArrow({
  onPress,
  color,
  top,
}: {
  onPress: () => void;
  color: string;
  top: number;
}) {
  return (
    <Tap
      label={he.trip.back}
      onPress={onPress}
      style={({ pressed }) => [styles.back, { top }, pressed && styles.pressed]}
      testID="trip-back"
    >
      <Icon name="back" size={28} strokeWidth={2.5} color={color} />
    </Tap>
  );
}

const styles = StyleSheet.create({
  header: { position: 'absolute', top: 0, start: 0 },
  hidden: { display: 'none' },
  evening: { position: 'absolute', top: 0, start: 0 },
  texts: { position: 'absolute', start: space.screen, gap: 5 },
  dates: { fontFamily: fonts.bold, fontSize: 14, lineHeight: 19 },
  spoken: { position: 'absolute', width: 1, height: 1, opacity: 0, overflow: 'hidden' },
  action: { position: 'absolute', end: space[3] },
  pill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    minHeight: space.touch,
    paddingHorizontal: space[4],
    borderRadius: space.touch / 2,
    backgroundColor: colors.ground,
  },
  pillWide: { justifyContent: 'center' },
  pillText: { ...type.action, color: colors.ink },
  pressed: { opacity: 0.75 },
  strip: { position: 'absolute', top: 0, start: 0, end: 0 },
  smallTitle: { position: 'absolute', start: space[2] + space.touch },
  smallText: { ...type.action, lineHeight: space.touch, writingDirection: 'rtl' },
  // An English name starts at the right too, as the dates under it do.
  rtl: { writingDirection: 'rtl' },
  back: {
    position: 'absolute',
    start: space[2],
    width: space.touch,
    height: space.touch,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
