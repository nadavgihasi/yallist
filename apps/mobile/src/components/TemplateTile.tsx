import { TEMPLATES, type TemplateId } from '@yallist/domain';
import { StyleSheet, Text, View, type AccessibilityRole } from 'react-native';

import { Tap } from './Tap';
import { TripTile } from './TripTile';

import { he, itemsCount } from '@/i18n/he';
import { testId } from '@/lib/testId';
import { colors, radius, space, type } from '@/theme';

/**
 * A trip template to start from: its tile, name and how many items it brings. `row` lays it out
 * as a line (home); otherwise stacked (the new-trip picker, where it's a radio).
 */
export function TemplateTile({
  template,
  onPress,
  testID,
  selected,
  role = 'button',
  row = false,
}: {
  template: TemplateId;
  onPress: () => void;
  testID: string;
  selected?: boolean;
  role?: AccessibilityRole;
  row?: boolean;
}) {
  const count = TEMPLATES[template].length;
  return (
    <Tap
      role={role}
      label={he.newTrip.templates[template]}
      state={selected === undefined ? undefined : { checked: selected }}
      {...testId(testID)}
      onPress={onPress}
      style={({ pressed }) => [
        row ? styles.row : styles.stack,
        selected && styles.on,
        pressed && styles.pressed,
      ]}
    >
      <TripTile template={template} size={44} />
      <View style={styles.texts}>
        <Text style={styles.name}>{he.newTrip.templates[template]}</Text>
        <Text style={styles.meta}>{count ? itemsCount(count) : he.newTrip.blankHint}</Text>
      </View>
    </Tap>
  );
}

const styles = StyleSheet.create({
  stack: {
    minHeight: 120,
    gap: space[2],
    padding: space[4],
    borderWidth: 1,
    borderColor: colors.line,
    borderRadius: radius.card,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space[3],
    minHeight: 58,
    paddingVertical: space[1],
    borderRadius: radius.input,
  },
  texts: { gap: space[2], flexShrink: 1 },
  on: { borderColor: colors.primary, backgroundColor: colors.primaryTint },
  pressed: { opacity: 0.75 },
  name: { ...type.row, color: colors.ink },
  meta: { ...type.caption, color: colors.inkMuted },
});
