import { useEffect, useState } from 'react';
import {
  AccessibilityInfo,
  Animated,
  Easing,
  Platform,
  StyleSheet,
  Text,
  useWindowDimensions,
  View,
} from 'react-native';

import { Avatar } from '@/components/Avatar';
import { Icon } from '@/components/Icon';
import { Card } from '@/components/ListGroup';
import { PillButton } from '@/components/PillButton';
import { he, peopleNames } from '@/i18n/he';
import { aloud } from '@/lib/aloud';
import { coveredMessage } from '@/lib/share';
import { shareToWhatsApp } from '@/lib/shareToWhatsApp';
import { testId } from '@/lib/testId';
import { tripInviteUrl } from '@/lib/tripInviteUrl';
import type { TripData } from '@/state/types';
import { avatarSize, colors, fonts, motion, space, type } from '@/theme';
import { useBreakpoint } from '@/theme/breakpoint';

import { coveredThanks } from './covered';
import type { TripView } from './derive';

/** Circles in the one row of faces, the "+N" among them. */
const FACES = 5;
const STAMP = 32;
/** When the faces start to come in, how far apart, and when the stamp lands. */
const FACES_AT = 150;
const FACE_STEP = 60;
const STAMP_AT = 650;

/** Everything shared is taken: everyone's faces and a button that tells the group. */
export function CoveredPostcard({
  data,
  view,
  animate,
  onPlayed,
}: {
  data: TripData;
  view: TripView;
  /** False once it has played: coming back to it shows it finished. */
  animate: boolean;
  onPlayed: () => void;
}) {
  const width = useWindowDimensions().width;
  const desktop = useBreakpoint() === 'desktop';
  // Smaller where the row is narrow: at 320px it must still fit beside the button.
  const size = width < 390 || desktop ? avatarSize.md : avatarSize.lg;
  const me = view.memberById.get(view.me);
  const people = [...(me ? [me] : []), ...view.active.filter((m) => m.userId !== view.me)];
  const shown = people.length > FACES ? people.slice(0, FACES - 1) : people;
  const extra = people.length - shown.length;
  const { card, faces, stamp } = useEntrance(animate, onPlayed);
  const popIn = (i: number) => ({
    opacity: faces[i],
    transform: [{ scale: faces[i]!.interpolate({ inputRange: [0, 1], outputRange: [0.6, 1] }) }],
  });
  // Only on the web: natively, a labelled parent would swallow the button.
  const group =
    Platform.OS === 'web' ? ({ role: 'group', 'aria-label': he.covered.label } as object) : {};

  return (
    <Animated.View
      {...group}
      {...testId('covered-postcard')}
      // Read out as it comes, not again on the way back to it.
      accessibilityLiveRegion={animate ? 'polite' : 'none'}
      style={{ opacity: card }}
    >
      <Card gap={0} style={styles.card}>
        <View style={styles.band}>
          <Text style={styles.title} accessibilityRole="header">
            {he.covered.title}
          </Text>
          <Animated.View
            aria-hidden
            importantForAccessibility="no-hide-descendants"
            style={[
              styles.stamp,
              {
                opacity: stamp,
                transform: [
                  { scale: stamp.interpolate({ inputRange: [0, 1], outputRange: [1.6, 1] }) },
                  { rotate: '-8deg' },
                ],
              },
            ]}
          >
            <Icon name="check" size={18} color={colors.onPrimary} strokeWidth={3} />
          </Animated.View>
        </View>
        <View style={styles.body}>
          <View style={styles.faces}>
            <View
              style={styles.row}
              {...aloud(peopleNames(view.active.map((m) => m.displayName)))}
              {...testId('covered-faces')}
            >
              {shown.map((m, i) => (
                <Animated.View key={m.userId} style={[i > 0 && styles.overlap, popIn(i)]}>
                  <Avatar person={view.avatarOf(m.userId)} size={size} />
                </Animated.View>
              ))}
              {extra > 0 && (
                <Animated.View
                  style={[
                    styles.more,
                    styles.overlap,
                    { width: size, height: size, borderRadius: size / 2 },
                    popIn(shown.length),
                  ]}
                >
                  <Text style={[styles.moreText, { fontSize: Math.round(size * 0.38) }]}>
                    +{extra}
                  </Text>
                </Animated.View>
              )}
            </View>
          </View>
          <PillButton
            label={he.covered.toGroup}
            accessibilityLabel={he.covered.share}
            variant="soft"
            size="sm"
            icon={<Icon name="share" size={16} color={colors.primaryStrong} />}
            onPress={() =>
              shareToWhatsApp(
                coveredMessage(
                  data.trip,
                  view.glance.shared.length,
                  coveredThanks(data, view),
                  tripInviteUrl(data.inviteToken),
                ),
              )
            }
            {...testId('covered-share')}
          />
        </View>
      </Card>
    </Animated.View>
  );
}

/** The card fades in, the faces pop in one by one, then the stamp lands. */
function useEntrance(animate: boolean, onPlayed: () => void) {
  const [values] = useState(() => {
    const value = () => new Animated.Value(animate ? 0 : 1);
    return { card: value(), faces: Array.from({ length: FACES }, value), stamp: value() };
  });
  useEffect(() => {
    if (!animate) return;
    const { card, faces, stamp } = values;
    let live = true;
    let run: Animated.CompositeAnimation | undefined;
    const step = (value: Animated.Value, delay: number) =>
      Animated.timing(value, {
        toValue: 1,
        delay,
        duration: motion.base,
        easing: Easing.bezier(...(motion.easing.out as [number, number, number, number])),
        useNativeDriver: Platform.OS !== 'web',
      });
    // Asked here: `useReducedMotion` says "no" until it knows, and the card would start moving.
    void AccessibilityInfo.isReduceMotionEnabled().then((reduced) => {
      if (!live) return;
      if (reduced) {
        [card, ...faces, stamp].forEach((value) => value.setValue(1));
        onPlayed();
        return;
      }
      run = Animated.parallel([
        step(card, 0),
        ...faces.map((face, i) => step(face, FACES_AT + i * FACE_STEP)),
        step(stamp, STAMP_AT),
      ]);
      // Also when stopped, as by a tab switch.
      run.start(onPlayed);
    });
    return () => {
      live = false;
      run?.stop();
    };
    // Once, on the way in: `animate` turning false must not stop it.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  return values;
}

const styles = StyleSheet.create({
  card: { padding: 0, overflow: 'hidden' },
  // Not the sky of the today card, which is above this one on the trip's days.
  band: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space[2],
    minHeight: space.touch,
    paddingHorizontal: space[4],
    paddingVertical: space[2],
    backgroundColor: colors.illustration.sun,
  },
  title: { ...type.sectionTitle, color: colors.ink, flex: 1 },
  stamp: {
    width: STAMP,
    height: STAMP,
    borderRadius: STAMP / 2,
    backgroundColor: colors.brand,
    alignItems: 'center',
    justifyContent: 'center',
  },
  body: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space[3],
    paddingVertical: space[3],
    paddingHorizontal: space[4],
  },
  faces: { flex: 1, minWidth: 0, alignItems: 'flex-start' },
  row: { flexDirection: 'row' },
  overlap: { marginStart: -space[2] },
  more: {
    backgroundColor: colors.primaryTint,
    borderWidth: 2,
    borderColor: colors.card,
    alignItems: 'center',
    justifyContent: 'center',
  },
  moreText: { fontFamily: fonts.extraBold, color: colors.primaryStrong },
});
