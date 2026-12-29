import type { ComponentRef } from 'react';
import { AccessibilityInfo, Platform, type View } from 'react-native';

/**
 * Makes a view one element that reads as `label`; on the web only an image's label hides the
 * text inside.
 */
export const aloud = (label: string) =>
  Platform.OS === 'web'
    ? ({ role: 'img', 'aria-label': label } as object)
    : { accessible: true, accessibilityLabel: label };

/** Moves the keyboard and the screen reader to `node`, where what was in focus went away. */
export function focusOn(node: ComponentRef<typeof View> | null | undefined) {
  if (!node) return;
  if (Platform.OS === 'web') (node as unknown as HTMLElement).focus();
  else AccessibilityInfo.sendAccessibilityEvent(node, 'focus');
}
