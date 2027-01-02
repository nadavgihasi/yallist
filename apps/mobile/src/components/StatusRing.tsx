import type { ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';

import { Icon } from './Icon';

import { colors } from '@/theme';

export type RingState = 'open' | 'held' | 'done';

/**
 * The mark at the start of a list row: dashed when nobody has it, a solid ring when someone does, a
 * filled brand circle with a check when it's done. With `icon`, what the thing is stands in it, and
 * it is larger to hold it.
 */
export function StatusRing({
  state,
  label,
  icon,
}: {
  state: RingState;
  label?: string;
  icon?: ReactNode;
}) {
  const box = [styles.ring, !!icon && styles.large];
  if (state === 'done') {
    return (
      <View style={[box, styles.done]} accessibilityRole="image" accessibilityLabel={label}>
        <Icon name="check" size={icon ? 20 : 16} color={colors.onPrimary} strokeWidth={3} />
      </View>
    );
  }
  return (
    <View
      style={[box, styles.outline, state === 'open' && styles.dashed]}
      importantForAccessibility="no"
      accessibilityElementsHidden
      aria-hidden
    >
      {icon}
    </View>
  );
}

export const RING_WITH_ICON = 38;

const styles = StyleSheet.create({
  ring: {
    width: 28,
    height: 28,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
  },
  large: { width: RING_WITH_ICON, height: RING_WITH_ICON, borderRadius: RING_WITH_ICON / 2 },
  done: { backgroundColor: colors.brand },
  outline: { borderWidth: 2, borderColor: colors.inkMuted },
  dashed: { borderStyle: 'dashed' },
});
