import { useId, type ComponentRef, type Ref } from 'react';
import {
  Platform,
  Pressable,
  type AccessibilityRole,
  type GestureResponderEvent,
  type PressableProps,
  type PressableStateCallbackType,
  type StyleProp,
  type View,
  type ViewStyle,
} from 'react-native';

import { a11y, type A11yState } from '@/lib/a11y';
import { isEcho, once as onceOnly } from '@/lib/open';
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

/** In a browser the space bar presses a button by itself, and a tab only if told to. */
const spaceActs =
  Platform.OS === 'web'
    ? ({
        onKeyDown: (e: { key: string; currentTarget: HTMLElement; preventDefault: () => void }) => {
          if (e.key !== ' ') return;
          e.preventDefault();
          e.currentTarget.click();
        },
      } as object)
    : undefined;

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
  const press =
    onPress &&
    ((event: GestureResponderEvent) => {
      if (isEcho(event.nativeEvent)) return;
      if (once) onceOnly(id, () => onPress(event));
      else onPress(event);
    });
  return (
    <Pressable
      accessibilityRole={role}
      accessibilityLabel={label}
      {...a11y(state)}
      {...testId(testID)}
      disabled={off}
      onPress={press}
      style={typeof style === 'function' ? (s: TapState) => [box, style(s)] : [box, style]}
      {...(role === 'tab' && spaceActs)}
      {...rest}
    />
  );
}
