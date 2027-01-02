import { Platform } from 'react-native';

export interface A11yState {
  selected?: boolean;
  checked?: boolean;
  expanded?: boolean;
  /** A toggle button, on or off. */
  pressed?: boolean;
  disabled?: boolean;
}

/**
 * `state` as `aria-*` props, which React Native maps itself and react-native-web needs: it
 * ignores `accessibilityState`. Native has no `pressed`, so it reads as selected.
 */
export function a11y({ selected, checked, expanded, pressed, disabled }: A11yState = {}) {
  const web = Platform.OS === 'web';
  const props = {
    'aria-selected': selected ?? (web ? undefined : pressed),
    'aria-checked': checked,
    'aria-expanded': expanded,
    'aria-disabled': disabled,
    'aria-pressed': web ? pressed : undefined,
  };
  // Without the unset ones, which would override what the caller passed itself.
  return Object.fromEntries(Object.entries(props).filter(([, value]) => value !== undefined));
}
