import { useId, type ComponentRef, type Ref } from 'react';
import {
  Pressable,
  type AccessibilityRole,
  type PressableProps,
  type PressableStateCallbackType,
  type StyleProp,
  type View,
  type ViewStyle,
} from 'react-native';

import { a11y, type A11yState } from '@/lib/a11y';
import { once as onceOnly } from '@/lib/open';
import { testId } from '@/lib/testId';
import { space } from '@/theme';

/** react-native-web adds `hovered` to Pressable's state. */
type TapState = PressableStateCallbackType & { hovered?: boolean };

export type TapProps = Omit<
  PressableProps,
  'style' | 'role' | 'accessibilityRole' | 'accessibilityLabel' | 'accessibilityState' | 'hitSlop'
> & {
  /** What a screen reader says, when what's drawn doesn't say it. */
  label?: string;
  role?: AccessibilityRole;
  state?: A11yState;
  /** Acts once for a double tap: for saves, and for what opens something. */
  once?: boolean;
  /**
   * The smallest box, a finger's size. Where the drawing is smaller, draw it inside and take the
   * difference back with negative margins.
   */
  minSize?: number;
  style?: StyleProp<ViewStyle> | ((state: TapState) => StyleProp<ViewStyle>);
  ref?: Ref<ComponentRef<typeof View>>;
};

/** Anything you can tap. */
export function Tap({
  label,
  role = 'button',
  state,
  once = false,
  minSize = space.touch,
  testID,
  disabled,
  onPress,
  style,
  ...rest
}: TapProps) {
  const id = useId();
  const off = state?.disabled ?? disabled ?? undefined;
  const box = { minWidth: minSize, minHeight: minSize };
  return (
    <Pressable
      accessibilityRole={role}
      accessibilityLabel={label}
      {...a11y(state)}
      {...testId(testID)}
      disabled={off}
      onPress={once && onPress ? (event) => onceOnly(id, () => onPress(event)) : onPress}
      style={typeof style === 'function' ? (s: TapState) => [box, style(s)] : [box, style]}
      {...rest}
    />
  );
}
