import { COMPANIONS_MAX } from '@yallist/domain';
import { useEffect, useRef, type ComponentRef } from 'react';
import { AccessibilityInfo, Platform, Pressable, StyleSheet, Text, View } from 'react-native';

import { Icon } from '@/components/Icon';
import { he } from '@/i18n/he';
import { testId } from '@/lib/testId';
import { colors, space, type } from '@/theme';

import { StepButton, stepperStyles } from './ClaimStepper';

/**
 * How many come without the app: a quiet button while nobody does, then a stepper. `stepper`:
 * show it also at 0.
 */
export function CompanionsRow({
  count,
  canAdd,
  note,
  stepper,
  onChange,
}: {
  count: number;
  canAdd: boolean;
  note?: string;
  stepper: boolean;
  onChange: (count: number) => void;
}) {
  const plus = useRef<ComponentRef<typeof View>>(null);
  const why = useRef<ComponentRef<typeof View>>(null);
  // The button goes as the stepper comes: focus follows to where the next tap is, or in a full
  // car, where both step buttons are off, to the note that says so.
  const asked = useRef(false);
  const words = he.rides.companions;
  const open = stepper || count > 0;

  useEffect(() => {
    const target = canAdd ? plus.current : why.current;
    if (!open || !asked.current || !target) return;
    asked.current = false;
    if (Platform.OS === 'web') target.focus();
    else AccessibilityInfo.sendAccessibilityEvent(target, 'focus');
  }, [open, canAdd]);

  if (!open) {
    return (
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={words.addLabel}
        onPress={() => {
          asked.current = true;
          onChange(1);
        }}
        style={({ pressed }) => [styles.add, pressed && styles.pressed]}
        {...testId('rides-companions-add')}
      >
        <Icon name="plus" size={16} color={colors.primaryStrong} />
        <Text style={styles.addText}>{words.add}</Text>
      </Pressable>
    );
  }

  return (
    <View style={styles.block}>
      <View style={styles.row}>
        <View style={styles.texts}>
          <Text style={styles.title}>{words.title}</Text>
          <Text style={styles.caption}>{words.hint}</Text>
        </View>
        <View style={stepperStyles.stepper}>
          <StepButton
            ref={plus}
            icon="plus"
            label={words.more}
            disabled={!canAdd || count >= COMPANIONS_MAX}
            onPress={() => onChange(count + 1)}
            testID="rides-companions-plus"
          />
          <Text
            style={stepperStyles.count}
            accessibilityLabel={words.count(count)}
            aria-live="polite"
            {...testId('rides-companions-count')}
          >
            {count}
          </Text>
          <StepButton
            icon="minus"
            label={words.fewer}
            disabled={count === 0}
            onPress={() => onChange(count - 1)}
            testID="rides-companions-minus"
          />
        </View>
      </View>
      {note && (
        <View ref={why} accessible tabIndex={-1}>
          <Text style={styles.caption}>{note}</Text>
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  add: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'flex-start',
    gap: space[1],
    minHeight: space.touch,
  },
  pressed: { opacity: 0.75 },
  addText: { ...type.buttonSm, color: colors.primaryStrong },
  block: { gap: space[1] },
  row: { flexDirection: 'row', alignItems: 'center', gap: space[2] },
  texts: { flex: 1, minWidth: 0 },
  title: { ...type.itemTitle, color: colors.ink },
  caption: { ...type.caption, color: colors.inkMuted },
});
