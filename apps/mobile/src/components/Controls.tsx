import { StyleSheet, Text, View, type StyleProp, type ViewStyle } from 'react-native';

import { Tap } from './Tap';
import { testId } from '@/lib/testId';
import { colors, type } from '@/theme';

/** Pill segments on a white track (trip.html tabs); pass a `ground` track when it sits on a card. */
export function SegmentedControl<T extends string>({
  options,
  value,
  onChange,
  style,
  testID,
  hidden = false,
}: {
  options: { value: T; label: string; accessibilityLabel?: string }[];
  value: T;
  onChange: (value: T) => void;
  style?: StyleProp<ViewStyle>;
  /** Each segment gets `<testID>-<value>`. */
  testID?: string;
  /** Another copy stands in for this one: hidden from screen readers and the tab order. */
  hidden?: boolean;
}) {
  return (
    <View style={[styles.track, style]} accessibilityRole="tablist" aria-hidden={hidden}>
      {options.map((o) => {
        const selected = o.value === value;
        return (
          <Tap
            key={o.value}
            role="tab"
            label={o.accessibilityLabel}
            state={{ selected }}
            tabIndex={hidden ? -1 : undefined}
            {...testId(testID && `${testID}-${o.value}`)}
            onPress={() => onChange(o.value)}
            style={[styles.segment, selected && styles.selected]}
          >
            <Text
              style={[type.action, { color: selected ? colors.onPrimary : colors.inkMuted }]}
              numberOfLines={1}
            >
              {o.label}
            </Text>
          </Tap>
        );
      })}
    </View>
  );
}

/**
 * Words over a 3px line, no fill: the views of the list and of money. `endLast` sets the last one
 * apart, at the far end: what's mine, beside the views of everything.
 */
export function Segments<T extends string>({
  options,
  value,
  onChange,
  testID,
  endLast = false,
}: {
  options: { value: T; label: string; accessibilityLabel?: string }[];
  value: T;
  onChange: (value: T) => void;
  /** Each segment gets `<testID>-<value>`. */
  testID?: string;
  endLast?: boolean;
}) {
  return (
    <View style={styles.segments} accessibilityRole="tablist">
      {options.map((o, at) => {
        const selected = o.value === value;
        return (
          <Tap
            key={o.value}
            role="tab"
            label={o.accessibilityLabel}
            state={{ selected }}
            {...testId(testID && `${testID}-${o.value}`)}
            onPress={() => onChange(o.value)}
            style={({ hovered }) => [
              styles.words,
              endLast && at === options.length - 1 && styles.last,
              selected && styles.wordsOn,
              hovered && !selected && styles.hover,
            ]}
          >
            <Text style={[styles.word, selected && styles.wordOn]} numberOfLines={1}>
              {o.label}
            </Text>
          </Tap>
        );
      })}
    </View>
  );
}

/** On/off switch. Knob sits at the start when off and the end when on (RTL-aware via flex). */
export function Switch({
  value,
  onChange,
  label,
  testID,
}: {
  value: boolean;
  onChange: (value: boolean) => void;
  label: string;
  testID?: string;
}) {
  return (
    <Tap
      role="switch"
      {...testId(testID)}
      label={label}
      state={{ checked: value }}
      onPress={() => onChange(!value)}
      style={({ hovered }) => [styles.switchTarget, hovered && styles.hover]}
    >
      <View
        style={[
          styles.switchTrack,
          {
            justifyContent: value ? 'flex-end' : 'flex-start',
            backgroundColor: value ? colors.primary : colors.line,
          },
        ]}
      >
        <View style={styles.knob} />
      </View>
    </Tap>
  );
}

const styles = StyleSheet.create({
  track: {
    flexDirection: 'row',
    gap: 4,
    padding: 4,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: colors.hairline,
    backgroundColor: colors.card,
  },
  // Grow from each label's own width, so a long label ("קניות • 10") isn't cut at 390px.
  segment: {
    flexGrow: 1,
    flexShrink: 1,
    minHeight: 44,
    paddingHorizontal: 8,
    borderRadius: 999,
    alignItems: 'center',
    justifyContent: 'center',
  },
  selected: { backgroundColor: colors.primary },
  segments: {
    flexDirection: 'row',
    gap: 20,
    borderBottomWidth: 1,
    borderBottomColor: colors.line,
  },
  words: {
    alignItems: 'center',
    justifyContent: 'center',
    borderBottomWidth: 3,
    borderBottomColor: 'transparent',
    marginBottom: -1,
  },
  last: { marginStart: 'auto' },
  word: { ...type.body, color: colors.inkMuted },
  wordOn: { fontFamily: type.section.fontFamily, color: colors.ink },
  wordsOn: { borderBottomColor: colors.primary },
  // A 44px target around the 32px track, in the track's own room.
  switchTarget: { justifyContent: 'center', marginVertical: -6 },
  switchTrack: {
    width: 52,
    height: 32,
    padding: 3,
    borderRadius: 16,
    flexDirection: 'row',
    alignItems: 'center',
  },
  hover: { opacity: 0.85 },
  knob: { width: 26, height: 26, borderRadius: 13, backgroundColor: colors.card },
});
