import * as Linking from 'expo-linking';
import { Platform, Share } from 'react-native';

import { openWhatsApp } from './share';

/**
 * WhatsApp first: that's where the group is (#51); in a new tab on web. The share sheet if it
 * can't open.
 */
export async function shareToWhatsApp(text: string) {
  try {
    await openWhatsApp(text, Platform.OS, Linking.openURL);
  } catch {
    await Share.share({ message: text }).catch(() => {});
  }
}
