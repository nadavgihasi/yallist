import type { ReactNode } from 'react';
import { StyleSheet, Text, View, type StyleProp, type ViewStyle } from 'react-native';

import { useSurface } from './Surface';
import { Tap, type TapProps } from './Tap';

import { colors, size as sizes, type } from '@/theme';

/**
 * solid = the one filled act; pill = any other act on a missing thing, white on paper and
 * paper-coloured on white; text = words only; danger = the same, for what can't be undone.
 */
type Variant = 'solid' | 'pill' | 'text' | 'danger';

const SIZES = {
  md: { height: sizes.buttonSm, padding: 16, text: type.action },
  lg: { height: sizes.button, padding: 26, text: type.button },
} as const;

export function PillButton({
  label,
  variant = 'solid',
  size = 'md',
  icon,
  wide = false,
  disabled,
  style,
  ...rest
}: Omit<TapProps, 'style' | 'children' | 'label' | 'minSize'> & {
  label: string;
  /** What a screen reader says, when the visible label is short. */
  accessibilityLabel?: string;
  variant?: Variant;
  size?: keyof typeof SIZES;
  /** Icon before the label (on the right in RTL), drawn in the label color. */
  icon?: ReactNode;
  wide?: boolean;
  style?: StyleProp<ViewStyle>;
}) {
  const onWhite = useSurface() === 'white';
  const { accessibilityLabel, ...tap } = rest;
  const s = SIZES[size];
  const bg =
    variant === 'solid'
      ? colors.primary
      : variant === 'pill'
        ? onWhite
          ? colors.ground
          : colors.card
        : 'transparent';
  const fg =
    variant === 'solid'
      ? colors.onPrimary
      : variant === 'danger'
        ? colors.brandStrong
        : colors.primaryStrong;
  return (
    <Tap
      label={accessibilityLabel}
      disabled={disabled}
      style={({ pressed }) => [
        styles.button,
        {
          minHeight: s.height,
          backgroundColor: bg,
          paddingHorizontal: s.padding,
          gap: size === 'lg' ? 12 : 8,
          opacity: disabled ? 0.4 : pressed ? 0.75 : 1,
        },
        variant === 'pill' && styles.pill,
        wide && styles.wide,
        style,
      ]}
      {...tap}
    >
      {icon && <View>{icon}</View>}
      <Text style={[s.text, { color: fg }]}>{label}</Text>
    </Tap>
  );
}

const styles = StyleSheet.create({
  button: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 999,
  },
  pill: { borderRadius: 22 },
  wide: { alignSelf: 'stretch' },
});
