import {
  Pressable,
  StyleSheet,
  Text,
  View,
  type PressableStateCallbackType,
  type StyleProp,
  type ViewStyle,
} from 'react-native';

import { testId } from '@/lib/testId';
import { colors, type } from '@/theme';

/** react-native-web adds these to Pressable's state. */
type WebState = PressableStateCallbackType & { hovered?: boolean; focused?: boolean };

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
          <Pressable
            key={o.value}
            accessibilityRole="tab"
            accessibilityLabel={o.accessibilityLabel}
            accessibilityState={{ selected }}
            tabIndex={hidden ? -1 : undefined}
            {...testId(testID && `${testID}-${o.value}`)}
            onPress={() => onChange(o.value)}
            style={[styles.segment, selected && styles.selected]}
          >
            <Text
              style={[type.buttonSm, { color: selected ? colors.onPrimary : colors.inkMuted }]}
              numberOfLines={1}
            >
              {o.label}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}

/**
 * The views inside a tab ("משותף" / "הרשימה שלי"): equal halves over a hairline, the selected
 * one underlined. Lighter than the tabs above it and unlike the filter chips below it.
 */
export function SubTabs<T extends string>({
  options,
  value,
  onChange,
  testID,
}: {
  options: { value: T; label: string; accessibilityLabel?: string }[];
  value: T;
  onChange: (value: T) => void;
  /** Each tab gets `<testID>-<value>`. */
  testID?: string;
}) {
  return (
    <View style={styles.subTrack} accessibilityRole="tablist">
      {options.map((o) => {
        const selected = o.value === value;
        return (
          <Pressable
            key={o.value}
            accessibilityRole="tab"
            accessibilityLabel={o.accessibilityLabel}
            accessibilityState={{ selected }}
            {...testId(testID && `${testID}-${o.value}`)}
            onPress={() => onChange(o.value)}
            style={(state: WebState) => [
              styles.subTab,
              selected && styles.subTabOn,
              state.hovered && !selected && styles.switchHover,
            ]}
          >
            <Text
              style={[type.buttonSm, { color: selected ? colors.primaryStrong : colors.inkMuted }]}
              numberOfLines={1}
            >
              {o.label}
            </Text>
          </Pressable>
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
    <Pressable
      accessibilityRole="switch"
      {...testId(testID)}
      accessibilityLabel={label}
      accessibilityState={{ checked: value }}
      onPress={() => onChange(!value)}
      hitSlop={6} // 32px track, 44px target
      style={(state: WebState) => [
        styles.switchTrack,
        {
          justifyContent: value ? 'flex-end' : 'flex-start',
          backgroundColor: value ? colors.primary : colors.line,
        },
        state.hovered && styles.switchHover,
        state.focused && styles.switchFocus,
      ]}
    >
      <View style={styles.knob} />
    </Pressable>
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
  subTrack: { flexDirection: 'row', borderBottomWidth: 1, borderBottomColor: colors.line },
  subTab: {
    flex: 1,
    minHeight: 44,
    paddingHorizontal: 8,
    alignItems: 'center',
    justifyContent: 'center',
    borderBottomWidth: 3,
    borderBottomColor: 'transparent',
    marginBottom: -1,
  },
  subTabOn: { borderBottomColor: colors.primary },
  switchTrack: {
    width: 52,
    height: 32,
    padding: 3,
    borderRadius: 16,
    flexDirection: 'row',
    alignItems: 'center',
  },
  switchHover: { opacity: 0.85 },
  // Keyboard focus ring on web.
  switchFocus: {
    outlineColor: colors.primary,
    outlineStyle: 'solid',
    outlineWidth: 2,
    outlineOffset: 2,
  },
  knob: { width: 26, height: 26, borderRadius: 13, backgroundColor: colors.card },
});
