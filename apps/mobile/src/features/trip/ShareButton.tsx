import { Pressable, type PressableStateCallbackType, StyleSheet } from 'react-native';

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
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      {...testId(id)}
      onPress={() => shareToWhatsApp(message)}
      style={(state: PressableStateCallbackType & { focused?: boolean }) => [
        styles.share,
        onTint && styles.onTint,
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
  onTint: { backgroundColor: colors.card },
  pressed: { opacity: 0.75 },
  focus: { outlineWidth: 2, outlineStyle: 'solid', outlineColor: colors.primary },
});
