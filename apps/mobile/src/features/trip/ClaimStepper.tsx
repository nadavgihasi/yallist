import { claimCap, type Claim, type Item } from '@yallist/domain';
import { useEffect, useRef, useState, type ComponentRef, type Ref } from 'react';
import { Platform, Pressable, StyleSheet, Text, View } from 'react-native';

import { Icon } from '@/components/Icon';
import { PillButton } from '@/components/PillButton';
import { he } from '@/i18n/he';
import { focusOn } from '@/lib/aloud';
import { testId } from '@/lib/testId';
import { colors, space, type } from '@/theme';

import { useCountStrip } from './openStrips';
import { claimChoices } from './take';

/** The numbers the first plus offers on `item`, under its row or its sheet's stepper. */
export function useChoices(
  item: Item,
  claims: readonly Claim[],
  me: string,
  onClaim: (quantity: number, picked?: boolean) => void,
) {
  const [opened, setOpened] = useState(false);
  const minus = useRef<ComponentRef<typeof View>>(null);
  const mine = claims.find((c) => c.itemId === item.id && c.userId === me)?.quantity ?? 0;
  const cap = claimCap(item, claims, me);
  const choices = item.kind === 'qty' && mine === 0 ? claimChoices(cap) : [];
  // Taken, by me or by others: it doesn't open again by itself once some are free.
  if (opened && choices.length === 0) setOpened(false);
  return {
    mine,
    cap,
    choices,
    open: opened && choices.length > 0,
    minus,
    onPlus: () => (choices.length > 0 ? setOpened(!opened) : onClaim(mine + 1)),
    onMinus: () => onClaim(mine - 1),
    choose: (quantity: number) => {
      setOpened(false);
      onClaim(quantity, true);
      // The number that had the keyboard is gone. The phone's reader is busy with the toast.
      if (Platform.OS === 'web') setTimeout(() => focusOn(minus.current));
    },
  };
}
type Choices = ReturnType<typeof useChoices>;

/** "+ 2 −" stepper for my share of a qty item. */
export function ClaimStepper({ item, from }: { item: Item; from: Choices }) {
  const { mine, cap, choices, open, minus, onPlus, onMinus } = from;
  const asks = choices.length > 0;
  return (
    <View style={stepperStyles.stepper}>
      <StepButton
        icon="plus"
        label={asks ? he.trip.take.howMany[item.list] : he.trip.plusOne}
        disabled={cap <= mine}
        expanded={asks ? open : undefined}
        onPress={onPlus}
        testID="item-plus"
      />
      <Text style={stepperStyles.count}>{mine}</Text>
      <StepButton
        ref={minus}
        icon="minus"
        label={he.trip.minusOne}
        disabled={mine === 0}
        onPress={onMinus}
      />
    </View>
  );
}

/** How many to take, each number one tap: 1, 2, 4 or all that's missing. */
export function ClaimStrip({ item, from }: { item: Item; from: Choices }) {
  const words = he.trip.take;
  const { choices, open, choose } = from;
  const first = useRef<ComponentRef<typeof View>>(null);
  useEffect(() => {
    if (open) focusOn(first.current);
  }, [open]);
  useCountStrip(open);
  if (!open) return null;
  const action = item.list === 'buy' ? he.trip.claimBuy : he.trip.claimBring;
  return (
    <View role="group" aria-label={words.howMany[item.list]} style={stepperStyles.strip}>
      {choices.map((n, at) => {
        const all = at === choices.length - 1;
        return (
          <PillButton
            key={all ? 'all' : n}
            ref={at === 0 ? first : undefined}
            label={all ? words.all(n) : String(n)}
            accessibilityLabel={(all ? words.allLabel : words.some)(action, n, item.name)}
            variant="soft"
            size="sm"
            style={stepperStyles.choice}
            onPress={() => choose(n)}
            {...testId(`take-${n}`)}
          />
        );
      })}
    </View>
  );
}

export function StepButton({
  icon,
  label,
  disabled,
  expanded,
  onPress,
  testID,
  ref,
}: {
  icon: 'plus' | 'minus';
  label: string;
  disabled: boolean;
  /** For one that opens something: whether it's open. */
  expanded?: boolean;
  onPress: () => void;
  testID?: string;
  ref?: Ref<ComponentRef<typeof View>>;
}) {
  return (
    <Pressable
      ref={ref}
      accessibilityRole="button"
      accessibilityLabel={label}
      aria-expanded={expanded}
      disabled={disabled}
      onPress={onPress}
      {...testId(testID)}
      style={[stepperStyles.step, expanded && stepperStyles.stepOpen, disabled && { opacity: 0.3 }]}
    >
      <Icon name={icon} size={20} color={expanded ? colors.onPrimary : colors.primaryStrong} />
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
  stepOpen: { borderRadius: 22, backgroundColor: colors.primary },
  // At the row's end, under the stepper; a long number wraps.
  strip: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'flex-end',
    gap: space[2],
    marginTop: space[2],
  },
  choice: { minWidth: space.touch },
  count: {
    minWidth: 20,
    textAlign: 'center',
    ...type.buttonSm,
    color: colors.primaryStrong,
  },
});
