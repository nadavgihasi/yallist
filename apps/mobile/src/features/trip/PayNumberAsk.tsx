import { formatIsraeliMobile, parseIsraeliMobile } from '@yallist/domain';
import { useState, type ReactNode } from 'react';
import { Platform, StyleSheet, Text, View } from 'react-native';

import { TextField } from '@/components/Fields';
import { Card } from '@/components/ListGroup';
import { PillButton } from '@/components/PillButton';
import { showToast } from '@/components/Toast';
import { he } from '@/i18n/he';
import { testId } from '@/lib/testId';
import { useDismissed } from '@/lib/useDismissed';
import { useProfile, useUpdateProfile } from '@/state/profile';
import { colors, space, type } from '@/theme';

/**
 * Asks someone who is owed money for the number to pay them at, and saves it to their profile
 * right here. With `canDecline` it can be turned down, for this trip on this device; without, it
 * asks until there is a number.
 */
export function PayNumberAsk({
  tripId,
  canDecline,
  fallback = null,
}: {
  tripId: string;
  canDecline: boolean;
  /** What stands here when there's nothing to ask. */
  fallback?: ReactNode;
}) {
  const profile = useProfile();
  const update = useUpdateProfile();
  const [declined, decline] = useDismissed(`pay-number/${tripId}`);
  const [phone, setPhone] = useState('');
  const [invalid, setInvalid] = useState(false);

  // The save shows in the cached profile at once: stay until it's answered, so a refused number
  // is still here to send again.
  const saving = update.isPending;
  if (!saving) {
    if (!profile.data || profile.data.paymentPhone) return fallback;
    if (canDecline && declined !== false) return fallback;
  }

  const save = () => {
    if (saving || !phone.trim()) return;
    const parsed = parseIsraeliMobile(phone);
    setInvalid(!parsed);
    if (!parsed) return;
    setPhone(formatIsraeliMobile(parsed));
    update.mutate(
      { paymentPhone: parsed },
      { onSuccess: () => showToast(he.settle.phoneSaved, 'success') },
    );
  };

  return (
    <View {...testId('pay-number-ask')}>
      <Card>
        <Text style={styles.title} accessibilityRole="header">
          {he.settle.addPhoneTitle}
        </Text>
        <TextField
          label={he.profile.phone}
          value={phone}
          onChangeText={(text) => {
            setPhone(text);
            setInvalid(false);
          }}
          onSubmitEditing={save}
          // An invalid number keeps the keyboard open, to correct it.
          submitBehavior="submit"
          {...(Platform.OS === 'web' && { blurOnSubmit: false })}
          placeholder={he.profile.phonePlaceholder}
          inputMode="tel"
          autoComplete="tel"
          returnKeyType="done"
          // Digits read left to right even in a Hebrew screen.
          style={styles.ltr}
          {...testId('pay-number-input')}
        />
        {invalid ? (
          <Text style={styles.error} accessibilityLiveRegion="polite">
            {he.profile.phoneInvalid}
          </Text>
        ) : (
          <Text style={styles.text}>{he.settle.addPhoneText}</Text>
        )}
        <View style={styles.actions}>
          <PillButton
            label={saving ? he.settle.savingPhone : he.settle.savePhone}
            size="sm"
            disabled={saving || !phone.trim()}
            onPress={save}
            {...testId('pay-number-save')}
          />
          {canDecline && !saving && (
            <PillButton
              label={he.settle.phoneLater}
              variant="quiet"
              size="sm"
              onPress={decline}
              {...testId('pay-number-later')}
            />
          )}
        </View>
      </Card>
    </View>
  );
}

const styles = StyleSheet.create({
  title: { ...type.itemTitle, color: colors.ink },
  text: { ...type.caption, color: colors.inkMuted },
  error: { ...type.caption, fontFamily: type.itemTitle.fontFamily, color: colors.brandStrong },
  ltr: { writingDirection: 'ltr', textAlign: 'right' },
  actions: { flexDirection: 'row', flexWrap: 'wrap', gap: space[2] },
});
