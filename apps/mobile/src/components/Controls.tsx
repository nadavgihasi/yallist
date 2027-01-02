import { StyleSheet, Text, View } from 'react-native';

import { Tap } from './Tap';
import { testId } from '@/lib/testId';
import { colors, type } from '@/theme';

/**
 * Words over a 3px line, no fill: the views of the list and of money, and the few choices at
 * the head of a form. `endLast` sets the last one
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
