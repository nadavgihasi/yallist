import { StyleSheet } from 'react-native';

import { Tap } from '@/components/Tap';
import { Icon } from '@/components/Icon';
import { shareToWhatsApp } from '@/lib/shareToWhatsApp';
import { testId } from '@/lib/testId';
import { colors, size } from '@/theme';

/** The round button that sends a message to WhatsApp. */
export function ShareButton({
  label,
  message,
  id,
}: {
  label: string;
  message: string;
  id: string;
}) {
  return (
    <Tap
      label={label}
      {...testId(id)}
      onPress={() => shareToWhatsApp(message)}
      style={(state) => [styles.share, state.pressed && styles.pressed]}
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
  pressed: { opacity: 0.75 },
});
