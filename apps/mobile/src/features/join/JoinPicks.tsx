import { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { ChipGroup, FilterChip } from '@/components/Chips';
import { Icon } from '@/components/Icon';
import { andMore, he } from '@/i18n/he';
import { amountChoices, type Offered, type Pick } from '@/lib/joinPicks';
import { testId } from '@/lib/testId';
import { colors, space, type } from '@/theme';

/**
 * What's missing, to tick before joining (docs/specs/join-and-bring.md): a chip for each thing,
 * equipment first and then shopping. Where several are missing a tick takes one, and a line of
 * numbers opens under the group for the last one ticked.
 */
export function JoinPicks({
  offered,
  picks,
  more,
  disabled,
  onChange,
}: {
  offered: Offered[];
  picks: Pick[];
  /** How many missing things have no chip here. */
  more: number;
  disabled: boolean;
  onChange: (picks: Pick[]) => void;
}) {
  const [asking, setAsking] = useState<string>();
  const taken = (id: string) => picks.find((p) => p.itemId === id)?.quantity;

  const toggle = ({ id, left }: Offered) => {
    const on = taken(id) === undefined;
    onChange(on ? [...picks, { itemId: id, quantity: 1 }] : picks.filter((p) => p.itemId !== id));
    if (on) setAsking(left > 1 ? id : undefined);
    else if (asking === id) setAsking(undefined);
  };

  const group = (list: Offered['list']) => {
    const things = offered.filter((o) => o.list === list);
    if (things.length === 0) return null;
    const several = things.find((o) => o.id === asking && o.left > 1 && taken(o.id));
    const question = several && he.join.pickAmount(several.name, he.trip.take.howMany[list]);
    return (
      <View style={styles.group}>
        {list === 'buy' && (
          <View style={styles.buy}>
            <Icon name="cart" size={18} color={colors.inkMuted} />
            <Text style={styles.buyText} accessibilityRole="header">
              {he.split.buyHeader}
            </Text>
          </View>
        )}
        <View role="group" aria-label={he.join.pickGroup[list]} style={styles.chips}>
          {things.map((o) => (
            <PickChip
              key={o.id}
              thing={o}
              quantity={taken(o.id)}
              disabled={disabled}
              onPress={() => toggle(o)}
            />
          ))}
        </View>
        {several && question && !disabled && (
          <View style={styles.amount} {...testId('join-amount')}>
            <Text style={styles.note}>{question}</Text>
            <ChipGroup label={question}>
              {amountChoices(several.left).map((n) => (
                <FilterChip
                  key={n}
                  label={n === several.left ? he.trip.take.all(n) : String(n)}
                  selected={taken(several.id) === n}
                  onPress={() =>
                    onChange(
                      picks.map((p) => (p.itemId === several.id ? { ...p, quantity: n } : p)),
                    )
                  }
                  testID={`join-amount-${n}`}
                />
              ))}
            </ChipGroup>
          </View>
        )}
      </View>
    );
  };

  return (
    <View style={styles.all} {...testId('join-picks')}>
      <Text style={styles.note}>{he.join.pickHint}</Text>
      {group('bring')}
      {group('buy')}
      {more > 0 && <Text style={styles.note}>{andMore(more)}</Text>}
    </View>
  );
}

/** The look of `PersonChip`, but a long name wraps: it is what's being promised. */
function PickChip({
  thing: { id, name, left },
  quantity,
  disabled,
  onPress,
}: {
  thing: Offered;
  /** How many I'm taking; undefined when it isn't ticked. */
  quantity: number | undefined;
  disabled: boolean;
  onPress: () => void;
}) {
  const on = quantity !== undefined;
  const label =
    left === 1
      ? name
      : on
        ? he.join.pickedLabel(name, quantity, left)
        : he.join.pickLabel(name, left);
  return (
    <Pressable
      role="checkbox"
      aria-checked={on}
      aria-label={label}
      disabled={disabled}
      onPress={onPress}
      style={[styles.chip, on && styles.on]}
      {...testId(`join-pick-${id}`)}
    >
      <Text style={[styles.name, on && styles.onText]}>{name}</Text>
      {left > 1 && (
        <Text style={[styles.number, on && styles.onText]}>
          {he.split.times(on ? quantity : left)}
        </Text>
      )}
      {on && (
        <View style={styles.check}>
          <Icon name="check" size={16} color={colors.onPrimary} strokeWidth={3} />
        </View>
      )}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  all: { gap: space[3] },
  group: { gap: space[2] },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: space[2] },
  buy: { flexDirection: 'row', alignItems: 'center', gap: space[1] },
  buyText: { ...type.label, color: colors.inkMuted },
  note: { ...type.caption, color: colors.inkMuted },
  amount: { gap: space[2] },
  chip: {
    minHeight: 44,
    maxWidth: '100%',
    paddingHorizontal: space[4],
    paddingVertical: space[2],
    borderRadius: 22,
    borderWidth: 1.5,
    borderColor: colors.hairline,
    backgroundColor: colors.card,
    flexDirection: 'row',
    alignItems: 'center',
    gap: space[2],
  },
  on: { backgroundColor: colors.primary, borderColor: colors.primary },
  // Down to nothing, or a word longer than the line pushes the number and the check out.
  // On the right when it wraps, in English too.
  name: {
    ...type.buttonSm,
    color: colors.ink,
    flexShrink: 1,
    minWidth: 0,
    textAlign: 'right',
    writingDirection: 'rtl',
  },
  number: { ...type.buttonSm, color: colors.inkMuted, flexShrink: 0 },
  check: { flexShrink: 0 },
  onText: { color: colors.onPrimary },
});
