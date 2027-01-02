import { claimCap, type Claim, type Item } from '@yallist/domain';
import { useEffect, useRef, useState, type ComponentRef, type ReactNode, type Ref } from 'react';
import { Platform, Pressable, StyleSheet, Text, View } from 'react-native';

import { Icon } from '@/components/Icon';
import { PillButton } from '@/components/PillButton';
import { useSurface } from '@/components/Surface';
import { he } from '@/i18n/he';
import { focusOn } from '@/lib/aloud';
import { testId } from '@/lib/testId';
import { colors, space, type } from '@/theme';

import { claimChoices } from './take';
import { DOUBLE_TAP_MS } from './useClaim';

/** How I take `item`: one button while I have none, and the numbers it offers under it. */
export function useChoices(
  item: Item,
  claims: readonly Claim[],
  me: string,
  onClaim: (quantity: number, picked?: boolean) => void,
) {
  const [opened, setOpened] = useState(false);
  const minus = useRef<ComponentRef<typeof View>>(null);
  const take = useRef<ComponentRef<typeof View>>(null);
  // The button and the stepper take each other's place under the finger: the next tap of a quick
  // few would undo what the last one did.
  const swappedAt = useRef(0);
  const swap = () => (swappedAt.current = Date.now());
  const settled = () => Date.now() - swappedAt.current >= DOUBLE_TAP_MS;
  const mine = claims.find((c) => c.itemId === item.id && c.userId === me)?.quantity ?? 0;
  const cap = claimCap(item, claims, me);
  const choices = item.kind === 'qty' && mine === 0 ? claimChoices(cap) : [];
  // Taken, by me or by others: it doesn't open again by itself once some are free.
  if (opened && choices.length === 0) setOpened(false);
  // What had the keyboard is gone once the swap shows, which can be a moment after the tap. The
  // phone's reader is busy with the toast.
  const focusNext = useRef<typeof minus>(undefined);
  const has = mine > 0;
  useEffect(() => {
    if (Platform.OS === 'web') focusOn(focusNext.current?.current);
    focusNext.current = undefined;
  }, [has]);
  const choose = (quantity: number) => {
    swap();
    setOpened(false);
    onClaim(quantity, true);
    focusNext.current = minus;
  };
  return {
    mine,
    cap,
    choices,
    open: opened && choices.length > 0,
    minus,
    take,
    // With one or two free there's nothing to ask: the tap takes what's missing.
    onTake: () => {
      if (!settled()) return;
      if (choices.length > 0) setOpened(!opened);
      else choose(cap);
    },
    onPlus: () => settled() && onClaim(mine + 1),
    onMinus: () => {
      if (!settled()) return;
      onClaim(mine - 1);
      if (mine > 1) return;
      swap();
      focusNext.current = take;
    },
    choose,
  };
}
type Choices = ReturnType<typeof useChoices>;

/**
 * My share of a qty item: a button that takes it while I have none, then "+ 2 −". `full` stands
 * in when others have it all.
 */
export function ClaimStepper({
  item,
  from,
  full = null,
}: {
  item: Item;
  from: Choices;
  full?: ReactNode;
}) {
  const { mine, cap, choices, open, minus, take, onTake, onPlus, onMinus } = from;
  const white = useSurface() === 'white';
  if (mine === 0) {
    if (cap <= 0) return full;
    const action = item.list === 'buy' ? he.trip.claimBuy : he.trip.claimBring;
    return (
      <PillButton
        ref={take}
        label={action}
        accessibilityLabel={he.trip.take.one(action, item.name)}
        // In a sheet the filled button is the footer's; the numbers under it say it's open.
        variant={open && !white ? 'solid' : 'pill'}
        aria-expanded={choices.length > 0 ? open : undefined}
        onPress={onTake}
        {...testId('item-take')}
      />
    );
  }
  return (
    <View style={[stepperStyles.stepper, { backgroundColor: white ? colors.ground : colors.card }]}>
      <StepButton
        icon="plus"
        label={he.trip.plusOne}
        disabled={cap <= mine}
        onPress={onPlus}
        testID="item-plus"
      />
      <Text style={stepperStyles.count}>{mine}</Text>
      <StepButton
        ref={minus}
        icon="minus"
        label={he.trip.minusOne}
        disabled={false}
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
            variant="pill"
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
  // At the row's end, under the button; a long number wraps.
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
    ...type.action,
    color: colors.primaryStrong,
  },
});
