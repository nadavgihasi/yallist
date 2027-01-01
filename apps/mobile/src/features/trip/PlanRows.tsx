import { useEffect, useState, type ReactNode } from 'react';
import {
  Animated,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  type TextStyle,
  useWindowDimensions,
  View,
} from 'react-native';

import { AvatarStack, type AvatarPerson } from '@/components/Avatar';
import { Icon } from '@/components/Icon';
import { he } from '@/i18n/he';
import { isolate, startsLtr } from '@/lib/bidi';
import { testId } from '@/lib/testId';
import { useReducedMotion } from '@/lib/useReducedMotion';
import { avatarSize, colors, motion, radius, space, type } from '@/theme';

import type { TodayRide } from './today';

/** What the rows of the today card and of the plan card before the trip share. */

/** My ride, one target that shows and hides the rides card under this one. */
export function RideRow({
  ride,
  id,
  choose,
  open,
  beside = false,
  label,
  onPress,
}: {
  ride: TodayRide;
  id: string;
  /** Ends with what looks like a button to pick a seat, while closed. */
  choose: boolean;
  /** Undefined where the row leads elsewhere, with nothing to open under it. */
  open: boolean | undefined;
  /** A button sits at its end, so it draws nothing there. */
  beside?: boolean;
  /** Read out instead of the ride's own words. */
  label?: string;
  onPress: () => void;
}) {
  const narrow = useWindowDimensions().width < 360;
  const { line, driver, second } = ride;
  const said = driver ? `${line} ${isolate(driver)}` : line;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label ?? he.today.rideLabel([said, second].filter(Boolean).join('. '))}
      aria-expanded={open}
      onPress={onPress}
      style={({ pressed }) => [
        rowStyles.row,
        beside && styles.beside,
        pressed && rowStyles.pressed,
      ]}
      {...testId(id)}
    >
      {!narrow && <Icon name="car" size={20} color={colors.inkMuted} />}
      <View style={rowStyles.grow}>
        {driver ? (
          <NameLine lead={line} leadStyle={rowStyles.name} name={driver} />
        ) : (
          <Text style={rowStyles.name} numberOfLines={1}>
            {line}
          </Text>
        )}
        {second && (
          <Text style={rowStyles.caption} numberOfLines={2}>
            {second}
          </Text>
        )}
      </View>
      {choose && !open ? (
        <PillLook label={he.rides.choose} />
      ) : (
        open !== undefined &&
        !beside && (
          <View style={open && styles.chevronOpen}>
            <Icon name="chevronDown" size={20} color={colors.inkMuted} />
          </View>
        )
      )}
    </Pressable>
  );
}

/** Looks like a small soft PillButton; the row around it is what's pressed. */
export function PillLook({ label }: { label: string }) {
  return (
    <View style={styles.pill}>
      <Text style={styles.pillText}>{label}</Text>
    </View>
  );
}

/** Who's in, under a covered trip's "הכול מכוסה". The row around it says their names. */
export function CoveredFaces({ people }: { people: AvatarPerson[] }) {
  return (
    <View
      style={styles.faces}
      aria-hidden
      importantForAccessibility="no-hide-descendants"
      {...testId('covered-row-faces')}
    >
      <AvatarStack people={people} max={5} size={avatarSize.xs} />
    </View>
  );
}

/** A name after a word or two, on one line: apart, so an English one too is cut at its end. */
export function NameLine({
  lead,
  leadStyle,
  name,
}: {
  lead: string;
  leadStyle: TextStyle;
  name: string;
}) {
  return (
    <View style={rowStyles.nameLine}>
      <Text style={[leadStyle, rowStyles.lead]}>{lead}</Text>
      <Text
        style={[rowStyles.name, rowStyles.cut, startsLtr(name) && rowStyles.ltr]}
        numberOfLines={1}
      >
        {name}
      </Text>
    </View>
  );
}

/** Fades in what just came up, rising `rise` px into place; at once with reduced motion. */
export function FadeIn({ children, rise = 0 }: { children: ReactNode; rise?: number }) {
  const reduced = useReducedMotion();
  const [opacity] = useState(() => new Animated.Value(reduced ? 1 : 0));
  useEffect(() => {
    const fade = Animated.timing(opacity, {
      toValue: 1,
      duration: reduced ? 0 : motion.base,
      useNativeDriver: Platform.OS !== 'web',
    });
    fade.start();
    return () => fade.stop();
  }, [opacity, reduced]);
  const translateY = opacity.interpolate({ inputRange: [0, 1], outputRange: [rise, 0] });
  return <Animated.View style={{ opacity, transform: [{ translateY }] }}>{children}</Animated.View>;
}

export const rowStyles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space[2],
    minHeight: space.touch,
    paddingHorizontal: space[4],
  },
  // The one warm fill on the screen, on the evening before and on the trip's days: "we're out", not another form.
  band: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space[2],
    minHeight: space.touch,
    paddingHorizontal: space[4],
    backgroundColor: colors.illustration.sky,
  },
  /** A button at the band's end. */
  bandLink: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space[1],
    minHeight: space.touch,
    minWidth: space.touch,
  },
  bandLinkText: { ...type.buttonSm, color: colors.ink },
  bandTitle: { ...type.itemTitle, color: colors.ink, flex: 1 },
  pressed: { opacity: 0.75 },
  grow: { flex: 1, minWidth: 0 },
  name: { ...type.itemTitle, color: colors.ink },
  caption: { ...type.caption, color: colors.inkMuted },
  nameLine: { flexDirection: 'row', alignItems: 'baseline', gap: space[1] },
  lead: { flexShrink: 0 },
  cut: { flexShrink: 1, minWidth: 0 },
  ltr: { writingDirection: 'ltr' },
});

const styles = StyleSheet.create({
  faces: { alignSelf: 'flex-start' },
  beside: { paddingEnd: 0 },
  // Lower than a button, as the row is the target: it stays clear of the pill in the next row.
  pill: {
    minHeight: 36,
    paddingHorizontal: space[4],
    borderRadius: radius.pill,
    backgroundColor: colors.primaryTint,
    justifyContent: 'center',
  },
  pillText: { ...type.buttonSm, color: colors.primaryStrong },
  chevronOpen: { transform: [{ rotate: '180deg' }] },
});
