import { Pressable, type PressableStateCallbackType, StyleSheet } from 'react-native';

import { Icon } from '@/components/Icon';
import { he } from '@/i18n/he';
import { missingMessage } from '@/lib/share';
import { shareToWhatsApp } from '@/lib/shareToWhatsApp';
import { testId } from '@/lib/testId';
import { tripInviteUrl } from '@/lib/tripInviteUrl';
import type { TripData } from '@/state/types';
import { colors, size } from '@/theme';

import type { TripView } from './derive';
import { missingByList } from './plan';

/** The round button that sends what's missing to WhatsApp. */
export function ShareMissing({ data, view }: { data: TripData; view: TripView }) {
  const names = missingByList(view);
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={he.hero.share}
      {...testId('trip-hero-share')}
      onPress={() =>
        shareToWhatsApp(
          missingMessage(
            data.trip,
            [...names.bring, ...names.buy],
            // The invite sheet's https link, not the app's own scheme (#210).
            tripInviteUrl(data.inviteToken),
          ),
        )
      }
      style={(state: PressableStateCallbackType & { focused?: boolean }) => [
        styles.share,
        state.pressed && styles.pressed,
        state.focused && styles.focus,
      ]}
    >
      <Icon name="share" size={20} color={colors.primaryStrong} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  share: {
    width: size.buttonSm,
    height: size.buttonSm,
    borderRadius: size.buttonSm / 2,
    backgroundColor: colors.primaryTint,
    alignItems: 'center',
    justifyContent: 'center',
  },
  pressed: { opacity: 0.75 },
  focus: { outlineWidth: 2, outlineStyle: 'solid', outlineColor: colors.primary },
});
