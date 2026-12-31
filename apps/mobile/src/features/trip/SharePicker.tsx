import { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { PersonChip } from '@/components/Chips';
import { fieldStyles } from '@/components/Fields';
import { he } from '@/i18n/he';
import { ltr } from '@/lib/bidi';
import { testId } from '@/lib/testId';
import { colors, fonts } from '@/theme';

import type { TripView } from './derive';
import { shareLine } from './peopleSplit';
import { namedAloud } from './rides';

/** "מתחלק בין" chips with a live per-person amount. Excluded people are dimmed. */
export function SharePicker({
  view,
  shares,
  onChange,
  amount,
  showHint = true,
  label = he.item.splitBetween,
  ids = view.activeIds,
  note,
  noteId,
  weights,
  extra,
}: {
  view: TripView;
  shares: string[];
  onChange: (shares: string[]) => void;
  amount: number | undefined;
  showHint?: boolean;
  label?: string;
  /** Who gets a chip: the trip's members, unless someone who left still shares it. */
  ids?: readonly string[];
  /** A line about the choice, between the label and the chips. */
  note?: string;
  noteId?: string;
  /** For an expense split by weight: each chip says who pays for more than one person. */
  weights?: Record<string, number>;
  /** How many come with each person, shown instead of the weight. */
  extra?: Record<string, number>;
}) {
  const line = shareLine(amount, shares, weights, extra);
  /** The chip's mark, and what it's read as. */
  const marked = (id: string) => {
    const n = extra?.[id] ?? 0;
    if (n > 0) return { mark: ltr(`+${n}`), label: namedAloud(view.nameOf(id), n) };
    const weight = weights?.[id] ?? 1;
    return weight > 1
      ? { mark: ltr(String(weight)), label: he.addExpense.weightOf(view.nameOf(id), weight) }
      : {};
  };
  const toggle = (id: string) =>
    onChange(shares.includes(id) ? shares.filter((s) => s !== id) : [...shares, id]);
  return (
    <View style={styles.wrap}>
      <Text style={fieldStyles.label}>{label}</Text>
      {note !== undefined && (
        <Text style={styles.hint} {...testId(noteId)}>
          {note}
        </Text>
      )}
      <View style={styles.chips} accessibilityLabel={label}>
        {ids.map((id) => (
          <PersonChip
            key={id}
            person={view.avatarOf(id)}
            name={view.nameOf(id)}
            selected={shares.includes(id)}
            onPress={() => toggle(id)}
            {...marked(id)}
          />
        ))}
      </View>
      {/* Under the chips, on a line of its own: beside the label it squeezed it. */}
      {line !== undefined && (
        <Text style={styles.per} accessibilityLiveRegion="polite">
          {line}
        </Text>
      )}
      {(showHint || shares.length === 0) && (
        <Text style={styles.hint}>
          {shares.length === 0
            ? he.item.pickSomeone
            : amount === undefined
              ? he.item.enterAmount
              : he.item.splitHint(shares.length, view.activeIds.length)}
        </Text>
      )}
    </View>
  );
}

/**
 * Shares default to every active member. Until someone changes them they follow the trip, which
 * may open from the saved copy, without who has joined since.
 */
export function useShares(view: TripView, initial?: string[]) {
  const [picked, setShares] = useState(initial);
  return [picked ?? view.activeIds, setShares] as const;
}

const styles = StyleSheet.create({
  wrap: { gap: 12 },
  per: { fontFamily: fonts.bold, fontSize: 16, lineHeight: 22, color: colors.primaryStrong },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  hint: { fontFamily: fonts.regular, fontSize: 13, color: colors.inkMuted },
});
