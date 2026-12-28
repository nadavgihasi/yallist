import { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { PersonChip } from '@/components/Chips';
import { fieldStyles } from '@/components/Fields';
import { he } from '@/i18n/he';
import { colors, fonts } from '@/theme';

import type { TripView } from './derive';
import { perPersonText } from './labels';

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
}) {
  const perPerson = perPersonText(amount, shares.length);
  const toggle = (id: string) =>
    onChange(shares.includes(id) ? shares.filter((s) => s !== id) : [...shares, id]);
  return (
    <View style={styles.wrap}>
      <Text style={fieldStyles.label}>{label}</Text>
      {note !== undefined && <Text style={styles.hint}>{note}</Text>}
      <View style={styles.chips} accessibilityLabel={label}>
        {ids.map((id) => (
          <PersonChip
            key={id}
            person={view.avatarOf(id)}
            name={view.nameOf(id)}
            selected={shares.includes(id)}
            onPress={() => toggle(id)}
          />
        ))}
      </View>
      {/* Under the chips, on a line of its own: beside the label it squeezed it. */}
      {perPerson !== undefined && (
        <Text style={styles.per} accessibilityLiveRegion="polite">
          {he.item.perPerson(perPerson)}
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
