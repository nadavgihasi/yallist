import { formatShekel, MAX_WEIGHT } from '@yallist/domain';
import { Platform, StyleSheet, Text, useWindowDimensions, View } from 'react-native';

import { Tap } from '@/components/Tap';
import { Avatar } from '@/components/Avatar';
import { Icon } from '@/components/Icon';
import { he } from '@/i18n/he';
import { aloud } from '@/lib/aloud';
import { ltr, startsLtr } from '@/lib/bidi';
import { testId } from '@/lib/testId';
import { colors, radius, space, type } from '@/theme';

import type { TripView } from './derive';
import { namedAloud } from './rides';

/**
 * Who shares an expense by people: each one with how many people they pay for, a stepper to
 * change it, and what that comes to.
 */
export function WeightList({
  view,
  shares,
  weights,
  extra,
  owed,
  onChange,
}: {
  view: TripView;
  shares: string[];
  weights: Record<string, number>;
  /** How many come with each person, shown beside the name. */
  extra?: Record<string, number>;
  /** What each person pays, from the same split; empty while the amount is missing. */
  owed: ReadonlyMap<string, number>;
  onChange: (weights: Record<string, number>) => void;
}) {
  // As on the rides card: a narrow phone gives the picture's room to the name.
  const narrow = useWindowDimensions().width < 360;
  const weightOf = (id: string) => weights[id] ?? 1;
  const set = (id: string, weight: number) => {
    const { [id]: _old, ...rest } = weights;
    onChange(weight === 1 ? rest : { ...rest, [id]: weight });
  };
  return (
    <View style={styles.list} {...testId('expense-weights')}>
      {shares.map((id) => {
        const weight = weightOf(id);
        const name = view.displayNameOf(id);
        const amount = owed.get(id);
        const n = extra?.[id] ?? 0;
        return (
          <View key={id} style={styles.row}>
            {!narrow && <Avatar person={view.avatarOf(id)} size={40} ring={false} />}
            <View style={styles.who}>
              {/* The count is its own text, so a long name never takes or reorders it. */}
              <View style={styles.nameRow} {...(n > 0 && aloud(namedAloud(view.nameOf(id), n)))}>
                <Text
                  style={[
                    styles.name,
                    styles.shrink,
                    startsLtr(view.nameOf(id)) ? styles.ltr : styles.rtl,
                  ]}
                  numberOfLines={1}
                >
                  {view.nameOf(id)}
                </Text>
                {n > 0 && (
                  <Text style={[styles.name, styles.count]} {...testId(`weight-extra-${id}`)}>
                    {ltr(`+${n}`)}
                  </Text>
                )}
              </View>
              {amount !== undefined && (
                <Text style={[styles.amount, weight > 1 && styles.amountMore]}>
                  {formatShekel(amount)}
                </Text>
              )}
            </View>
            <View style={styles.stepper}>
              <Step
                icon="minus"
                label={he.addExpense.weightLess(name)}
                disabled={weight <= 1}
                onPress={() => set(id, weight - 1)}
                testID={`weight-less-${id}`}
              />
              <Text
                style={styles.value}
                accessibilityLabel={he.addExpense.weightOf(name, weight)}
                aria-live="polite"
                {...testId(`weight-${id}`)}
              >
                {weight}
              </Text>
              <Step
                icon="plus"
                label={he.addExpense.weightMore(name)}
                disabled={weight >= MAX_WEIGHT}
                onPress={() => set(id, weight + 1)}
                testID={`weight-more-${id}`}
              />
            </View>
          </View>
        );
      })}
    </View>
  );
}

function Step({
  icon,
  label,
  disabled,
  onPress,
  testID,
}: {
  icon: 'minus' | 'plus';
  label: string;
  disabled: boolean;
  onPress: () => void;
  testID: string;
}) {
  return (
    <Tap
      label={label}
      state={{ disabled }}
      onPress={onPress}
      style={({ pressed }) => [
        styles.stepTarget,
        disabled && { opacity: 0.4 },
        pressed && { opacity: 0.75 },
      ]}
      {...testId(testID)}
    >
      <View style={styles.step}>
        <Icon name={icon} size={18} color={colors.primaryStrong} />
      </View>
    </Tap>
  );
}

/** Under the list: how many people the rest is split between, and what each comes to. */
export const perWeightText = (
  rest: number | undefined,
  shares: string[],
  weights: Record<string, number>,
) => {
  const total = shares.reduce((sum, id) => sum + (weights[id] ?? 1), 0);
  if (!rest || total === 0) return undefined;
  return he.addExpense.peopleTotal(total, formatShekel(Math.floor(rest / total)));
};

const styles = StyleSheet.create({
  list: { gap: space[2] },
  row: { flexDirection: 'row', alignItems: 'center', gap: space[3], minHeight: 56 },
  who: { flex: 1, gap: 2 },
  nameRow: { flexDirection: 'row', alignItems: 'center', gap: space[1] },
  name: { ...type.row, color: colors.ink },
  shrink: { flexShrink: 1, minWidth: 0 },
  ltr: { writingDirection: 'ltr', ...(Platform.OS === 'web' && { textAlign: 'right' as const }) },
  rtl: { writingDirection: 'rtl' },
  count: { flexShrink: 0 },
  // Hugs its text, so a left-to-right amount starts under the name, not at the row's far end.
  amount: {
    ...type.caption,
    color: colors.inkMuted,
    fontVariant: ['tabular-nums'],
    alignSelf: 'flex-start',
  },
  amountMore: { fontFamily: type.row.fontFamily, color: colors.primaryStrong },
  stepper: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space[1],
    padding: 2,
    borderRadius: radius.pill,
    backgroundColor: colors.primaryTint,
  },
  // A 44px target around the 40px circle, without making the stepper any bigger.
  stepTarget: { margin: -2, alignItems: 'center', justifyContent: 'center' },
  step: {
    width: 40,
    height: 40,
    borderRadius: 20,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.card,
  },
  value: { ...type.stepNumber, color: colors.primaryStrong, minWidth: 28, textAlign: 'center' },
});
