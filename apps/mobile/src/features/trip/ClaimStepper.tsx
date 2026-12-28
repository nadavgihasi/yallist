import type { ComponentRef, Ref } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { Icon } from '@/components/Icon';
import { he } from '@/i18n/he';
import { testId } from '@/lib/testId';
import { colors, type } from '@/theme';

/** "+ 2 −" stepper for my share of a qty item. */
export function ClaimStepper({
  mine,
  canAdd,
  onChange,
}: {
  mine: number;
  canAdd: boolean;
  onChange: (quantity: number) => void;
}) {
  return (
    <View style={stepperStyles.stepper}>
      <StepButton
        icon="plus"
        label={he.trip.plusOne}
        disabled={!canAdd}
        onPress={() => onChange(mine + 1)}
      />
      <Text style={stepperStyles.count}>{mine}</Text>
      <StepButton
        icon="minus"
        label={he.trip.minusOne}
        disabled={mine === 0}
        onPress={() => onChange(mine - 1)}
      />
    </View>
  );
}

export function StepButton({
  icon,
  label,
  disabled,
  onPress,
  testID,
  ref,
}: {
  icon: 'plus' | 'minus';
  label: string;
  disabled: boolean;
  onPress: () => void;
  testID?: string;
  ref?: Ref<ComponentRef<typeof View>>;
}) {
  return (
    <Pressable
      ref={ref}
      accessibilityRole="button"
      accessibilityLabel={label}
      disabled={disabled}
      onPress={onPress}
      {...testId(testID)}
      style={[stepperStyles.step, disabled && { opacity: 0.3 }]}
    >
      <Icon name={icon} size={20} color={colors.primaryStrong} />
    </Pressable>
  );
}

export const stepperStyles = StyleSheet.create({
  stepper: {
    flexDirection: 'row',
    alignItems: 'center',
    height: 44,
    borderRadius: 22,
    backgroundColor: colors.primaryTint,
  },
  step: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  count: {
    minWidth: 20,
    textAlign: 'center',
    ...type.buttonSm,
    color: colors.primaryStrong,
  },
});
