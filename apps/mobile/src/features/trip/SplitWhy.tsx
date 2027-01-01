import { useEffect, useRef, type ComponentRef } from 'react';
import { AccessibilityInfo, Platform, StyleSheet, Text, View } from 'react-native';

import { PillButton } from '@/components/PillButton';
import { he } from '@/i18n/he';
import { testId } from '@/lib/testId';
import { colors, fonts } from '@/theme';

/** Why the weights are what they are, or, once one was changed, the way back to the trip's. */
export function SplitWhy({ canReset, onReset }: { canReset: boolean; onReset: () => void }) {
  const line = useRef<ComponentRef<typeof View>>(null);
  // The button goes as it's used: focus follows to the line that replaces it.
  const asked = useRef(false);

  useEffect(() => {
    const target = line.current;
    if (!asked.current || !target) return;
    asked.current = false;
    if (Platform.OS === 'web') target.focus();
    else AccessibilityInfo.sendAccessibilityEvent(target, 'focus');
  }, [canReset]);

  if (canReset) {
    return (
      <PillButton
        label={he.addExpense.resetWeights}
        variant="quiet"
        size="sm"
        style={styles.reset}
        onPress={() => {
          asked.current = true;
          onReset();
        }}
        {...testId('expense-weights-reset')}
      />
    );
  }
  return (
    <View ref={line} accessible tabIndex={-1}>
      <Text style={styles.why} {...testId('expense-split-why')}>
        {he.addExpense.byPeople}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  reset: { alignSelf: 'flex-start' },
  why: { fontFamily: fonts.regular, fontSize: 13, color: colors.inkMuted },
});
