import { Platform } from 'react-native';

/**
 * Makes a view one element that reads as `label`; on the web only an image's label hides the
 * text inside.
 */
export const aloud = (label: string) =>
  Platform.OS === 'web'
    ? ({ role: 'img', 'aria-label': label } as object)
    : { accessible: true, accessibilityLabel: label };
