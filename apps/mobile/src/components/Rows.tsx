import type { ReactNode } from 'react';
import {
  StyleSheet,
  Text,
  View,
  type StyleProp,
  type ViewProps,
  type ViewStyle,
} from 'react-native';

import { Icon } from './Icon';
import { Surface } from './Surface';
import { Tap } from './Tap';

import { testId } from '@/lib/testId';
import { colors, radius, space, type } from '@/theme';

/** Rows straight on the paper, under a section heading. No box: white is only where you act. */
export function Group({
  title,
  titleId,
  count,
  action,
  gap = 0,
  children,
  style,
  accessibilityLabel,
}: {
  title?: string;
  /** The heading's testID. */
  titleId?: string;
  count?: string;
  action?: ReactNode;
  gap?: number;
  children?: ReactNode;
  style?: StyleProp<ViewStyle>;
  accessibilityLabel?: string;
}) {
  return (
    <View style={[{ gap }, style]} accessibilityLabel={accessibilityLabel}>
      {title !== undefined && (
        <View style={[styles.heading, !!gap && styles.headingTight]}>
          <Text style={styles.title} accessibilityRole="header" {...testId(titleId)}>
            {title}
          </Text>
          {!!count && <Text style={styles.count}>{count}</Text>}
          {action}
        </View>
      )}
      {children}
    </View>
  );
}

/**
 * One row: two targets, the row and `end`. `link` leads elsewhere and `expanded` opens in place,
 * each with its chevron inside the row's target. Names wrap.
 */
export function Row({
  start,
  title,
  quantity,
  caption,
  end,
  onPress,
  expanded,
  link = false,
  role,
  id,
  minHeight = 58,
}: {
  /** An icon (24px, `inkMuted`), a face or a picture. */
  start?: ReactNode;
  title: string;
  quantity?: string;
  caption?: string;
  end?: ReactNode;
  onPress?: () => void;
  expanded?: boolean;
  link?: boolean;
  role?: 'button' | 'link';
  id?: string;
  minHeight?: number;
}) {
  const main = (
    <>
      {start}
      <View style={styles.texts}>
        <Text style={styles.name}>
          {title}
          {/* Joined to the name, so it never starts a line alone. */}
          {!!quantity && <Text style={styles.quantity}>{`\u00a0${quantity}`}</Text>}
        </Text>
        {!!caption && <Text style={styles.caption}>{caption}</Text>}
      </View>
      {expanded !== undefined ? (
        <View style={expanded && styles.open}>
          <Icon name="chevronDown" size={20} color={colors.inkMuted} />
        </View>
      ) : (
        link && <Icon name="chevronEnd" size={20} color={colors.inkMuted} />
      )}
    </>
  );
  return (
    <View style={[styles.row, { minHeight }]}>
      {onPress ? (
        <Tap
          role={role}
          state={expanded === undefined ? undefined : { expanded }}
          onPress={onPress}
          style={(state) => [styles.main, (state.hovered || state.pressed) && styles.pressed]}
          {...testId(id)}
        >
          {main}
        </Tap>
      ) : (
        <View style={styles.main}>{main}</View>
      )}
      {end}
    </View>
  );
}

/**
 * The one white card of a screen, around the one thing to act on. It reaches 8px from the side of
 * the screen, so what's in it starts where the rows do.
 */
export function NextCard({ children, gap = space[3] }: { children: ReactNode; gap?: number }) {
  return (
    <Surface on="white">
      <View style={[styles.next, { gap }]}>{children}</View>
    </Surface>
  );
}

/** A paper box inside a sheet, around what belongs together. */
export function Box({ style, ...props }: ViewProps) {
  return (
    <Surface on="paper">
      <View style={[styles.box, style]} {...props} />
    </Surface>
  );
}

const styles = StyleSheet.create({
  heading: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space[3],
    minHeight: space.touch,
  },
  // With a gap of its own under it, the heading needs no room below.
  headingTight: { minHeight: 24 },
  title: { ...type.section, color: colors.ink, flex: 1 },
  count: { ...type.caption, color: colors.inkMuted },
  row: { flexDirection: 'row', alignItems: 'center', gap: space[3] },
  main: {
    flex: 1,
    minWidth: 0,
    alignSelf: 'stretch',
    flexDirection: 'row',
    alignItems: 'center',
    gap: space[3],
    paddingVertical: space[2],
  },
  texts: { flex: 1, minWidth: 0, gap: 2 },
  // An English name starts at the right too.
  name: { ...type.row, color: colors.ink, writingDirection: 'rtl' },
  quantity: { color: colors.inkMuted },
  caption: { ...type.caption, color: colors.inkMuted },
  open: { transform: [{ rotate: '180deg' }] },
  pressed: { opacity: 0.75 },
  next: {
    marginHorizontal: -space[3],
    padding: space[3],
    borderRadius: radius.card,
    backgroundColor: colors.card,
  },
  box: { borderRadius: radius.card, backgroundColor: colors.ground },
});
