import { StyleSheet } from 'react-native';

import { Tap } from '@/components/Tap';
import { Icon } from '@/components/Icon';
import { shareToWhatsApp } from '@/lib/shareToWhatsApp';
import { testId } from '@/lib/testId';
import { colors, size } from '@/theme';

/** The round button that sends a message to WhatsApp. `onTint` where it sits on a color. */
export function ShareButton({
  label,
  message,
  id,
  onTint = false,
}: {
  label: string;
  message: string;
  id: string;
  onTint?: boolean;
}) {
  return (
    <Tap
      label={label}
      {...testId(id)}
      onPress={() => shareToWhatsApp(message)}
      style={(state) => [styles.share, onTint && styles.onTint, state.pressed && styles.pressed]}
    >
      <Icon name="share" size={20} color={colors.primaryStrong} />
    </Tap>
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
  onTint: { backgroundColor: colors.card },
  pressed: { opacity: 0.75 },
});
