import { Pressable, StyleSheet, Text, View } from 'react-native';

import { Icon } from './Icon';

import { testId } from '@/lib/testId';
import { colors, radius, size, space, type } from '@/theme';

/**
 * A place's own action, in the layout under the page, so it never covers a row. `solid` is the one
 * filled button of the screen, `plain` the same in white where something else comes first, and
 * `field` looks like the input it opens.
 */
export function ActionBar({
  label,
  accessibilityLabel,
  onPress,
  testID,
  look = 'solid',
}: {
  label: string;
  /** When the visible label is short and the name should say more. */
  accessibilityLabel?: string;
  onPress: () => void;
  testID?: string;
  look?: 'solid' | 'plain' | 'field';
}) {
  const field = look === 'field';
  const ink = look === 'solid' ? colors.onPrimary : field ? colors.inkMuted : colors.primaryStrong;
  return (
    <View style={styles.bar}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={accessibilityLabel}
        onPress={onPress}
        style={({ pressed }) => [
          styles.button,
          look === 'solid' && styles.solid,
          field && styles.field,
          pressed && styles.pressed,
        ]}
        {...testId(testID)}
      >
        <Icon name="plus" color={field ? colors.primary : ink} strokeWidth={2.75} />
        <Text style={[styles.label, field && styles.hint, { color: ink }]} numberOfLines={1}>
          {label}
        </Text>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  bar: {
    paddingHorizontal: space[4],
    paddingTop: space[2],
    paddingBottom: space[1],
    backgroundColor: colors.ground,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: colors.line,
  },
  button: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: space[2],
    minHeight: size.button,
    paddingHorizontal: space[4],
    borderRadius: radius.pill,
    backgroundColor: colors.card,
  },
  solid: { backgroundColor: colors.primary },
  field: {
    justifyContent: 'flex-start',
    minHeight: 46,
    borderWidth: 1,
    borderColor: colors.inkFaint,
  },
  pressed: { opacity: 0.8 },
  label: { ...type.button, flexShrink: 1 },
  hint: { ...type.body },
});
