import { StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Icon, type IconName } from './Icon';
import { Tap } from './Tap';

import { colors, layout, radius, size, space, type } from '@/theme';

/**
 * A place's own action, in the layout under the page, so it never covers a row. `solid` is the one
 * filled button of the screen, `plain` the same in white where something else comes first, and
 * `field` looks like the input it opens. `safe` where nothing is under it: a trip's nav bar already
 * keeps clear of the system's.
 */
export function ActionBar({
  label,
  accessibilityLabel,
  onPress,
  testID,
  look = 'solid',
  icon = 'plus',
  disabled,
  once,
  safe = false,
  fill = false,
}: {
  label: string;
  /** When the visible label is short and the name should say more. */
  accessibilityLabel?: string;
  onPress: () => void;
  testID?: string;
  look?: 'solid' | 'plain' | 'field';
  icon?: IconName | false;
  disabled?: boolean;
  /** Acts once for a double tap. */
  once?: boolean;
  safe?: boolean;
  /** As wide as the page over it, where that is wider than one column. */
  fill?: boolean;
}) {
  const insets = useSafeAreaInsets();
  const field = look === 'field';
  const ink = look === 'solid' ? colors.onPrimary : field ? colors.inkMuted : colors.primaryStrong;
  return (
    <View style={[styles.bar, safe && { paddingBottom: space[3] + insets.bottom }]}>
      <Tap
        label={accessibilityLabel}
        onPress={onPress}
        disabled={disabled}
        once={once}
        style={({ pressed }) => [
          styles.button,
          fill && styles.fill,
          look === 'solid' && styles.solid,
          field && styles.field,
          pressed && styles.pressed,
          disabled && styles.disabled,
        ]}
        testID={testID}
      >
        {icon && <Icon name={icon} color={field ? colors.primary : ink} strokeWidth={2.75} />}
        <Text style={[styles.label, field && styles.hint, { color: ink }]} numberOfLines={1}>
          {label}
        </Text>
      </Tap>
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
    width: '100%',
    // As wide as the content of a screen, which has its own sides.
    maxWidth: layout.wideMax - 2 * space.screen,
    alignSelf: 'center',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: space[2],
    minHeight: size.button,
    paddingHorizontal: space[4],
    borderRadius: radius.pill,
    backgroundColor: colors.card,
  },
  fill: { maxWidth: undefined },
  solid: { backgroundColor: colors.primary },
  field: {
    justifyContent: 'flex-start',
    minHeight: 46,
    borderWidth: 1,
    borderColor: colors.inkFaint,
  },
  pressed: { opacity: 0.8 },
  disabled: { opacity: 0.4 },
  label: { ...type.button, flexShrink: 1 },
  hint: { ...type.body },
});
