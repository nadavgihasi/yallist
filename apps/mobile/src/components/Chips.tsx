import type { ReactNode } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { useSurface } from './Surface';
import { Tap } from './Tap';
import { Avatar, type AvatarPerson } from './Avatar';
import { Icon } from './Icon';

import { startsLtr } from '@/lib/bidi';
import { testId } from '@/lib/testId';
import { colors, type } from '@/theme';

/** Filter / choice chip with an optional count (`הכול 20`): solid violet when selected, an outlined card otherwise. */
export function FilterChip({
  label,
  count,
  selected,
  onPress,
  testID,
}: {
  label: string;
  count?: number;
  selected: boolean;
  onPress: () => void;
  testID?: string;
}) {
  const color = selected ? colors.onPrimary : colors.ink;
  return (
    <Tap
      role="radio"
      state={{ checked: selected }}
      onPress={onPress}
      style={[styles.chip, styles.filter, selected && styles.filterOn]}
      {...testId(testID)}
    >
      <Text style={[type.action, { color }]}>{label}</Text>
      {count !== undefined && (
        <Text style={[styles.count, { color: selected ? colors.onPrimary : colors.inkMuted }]}>
          {count}
        </Text>
      )}
    </Tap>
  );
}

/** Person toggle chip (who shares an expense), with an optional count. A long name is cut short. */
export function PersonChip({
  person,
  name,
  count,
  mark,
  label,
  selected,
  onPress,
  testID,
}: {
  person: AvatarPerson;
  name: string;
  count?: number;
  /** A short text beside the name that is never cut, such as "+3". */
  mark?: string;
  /** Read in place of the name and the mark. */
  label?: string;
  selected: boolean;
  onPress: () => void;
  testID?: string;
}) {
  // Selected is a solid violet chip with a check, as selected chips are; left out, an outline.
  const color = selected ? colors.onPrimary : colors.inkMuted;
  return (
    <Tap
      role="checkbox"
      state={{ checked: selected }}
      label={label}
      onPress={onPress}
      style={[styles.chip, styles.person, selected ? styles.personOn : styles.personOff]}
      {...testId(testID)}
    >
      <Avatar person={person} ring={false} dimmed={!selected} />
      <Text style={[type.action, styles.personName, { color }]} numberOfLines={1}>
        {name}
      </Text>
      {mark !== undefined && <Text style={[type.action, styles.mark, { color }]}>{mark}</Text>}
      {count !== undefined && <Text style={[type.action, { color }]}>({count})</Text>}
      {selected && <Icon name="check" size={16} color={colors.onPrimary} strokeWidth={3} />}
    </Tap>
  );
}

/** Quick-fill chip, with a leading "+" unless `plus={false}`. Sits on a card. */
export function SuggestionChip({
  label,
  tail,
  onPress,
  plus = true,
  icon,
  accessibilityLabel,
  testID,
}: {
  label: string;
  /** What someone typed, after the label: apart, so an English one too is cut at its end. */
  tail?: string;
  onPress: () => void;
  plus?: boolean;
  /** Shown before the label, in place of the "+". */
  icon?: ReactNode;
  /** When the visible label needs what's around it ("ערב"). */
  accessibilityLabel?: string;
  testID?: string;
}) {
  const onPaper = useSurface() === 'paper';
  return (
    <Tap
      label={accessibilityLabel}
      onPress={onPress}
      style={[
        styles.chip,
        styles.suggestion,
        onPaper && styles.suggestionOnPaper,
        tail !== undefined && styles.tailed,
      ]}
      {...testId(testID)}
    >
      {icon ?? (plus && <Text style={[type.action, styles.plus]}>+</Text>)}
      <Text
        style={[type.action, styles.suggestionLabel, tail !== undefined && styles.lead]}
        numberOfLines={1}
      >
        {label}
      </Text>
      {tail !== undefined && (
        <Text
          style={[type.action, styles.suggestionLabel, startsLtr(tail) && styles.ltr]}
          numberOfLines={1}
        >
          {tail}
        </Text>
      )}
    </Tap>
  );
}

/** Wraps radio chips so screen readers announce them as one choice. */
export function ChipGroup({ label, children }: { label: string; children: ReactNode }) {
  return (
    <View style={styles.group} accessibilityRole="radiogroup" accessibilityLabel={label}>
      {children}
    </View>
  );
}

const styles = StyleSheet.create({
  group: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  chip: {
    minHeight: 44,
    paddingHorizontal: 16,
    borderRadius: 999,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  filter: { borderWidth: 1, borderColor: colors.line, backgroundColor: colors.card },
  filterOn: { borderColor: colors.primary, backgroundColor: colors.primary },
  count: { ...type.caption, fontVariant: ['tabular-nums'] },
  person: { paddingStart: 6, maxWidth: '100%', borderWidth: 1.5 },
  personOn: { backgroundColor: colors.primary, borderColor: colors.primary },
  personOff: { backgroundColor: colors.card, borderColor: colors.line },
  personName: { flexShrink: 1 },
  mark: { flexShrink: 0 },
  suggestion: { maxWidth: 220, backgroundColor: colors.ground },
  suggestionOnPaper: { backgroundColor: colors.card },
  tailed: { maxWidth: '100%', gap: 4 },
  lead: { flexShrink: 0 },
  ltr: { writingDirection: 'ltr' },
  plus: { color: colors.inkMuted },
  suggestionLabel: { flexShrink: 1, color: colors.ink },
});
