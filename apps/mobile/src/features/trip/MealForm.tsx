import { MEAL_NAME_MAX, MEAL_SLOTS, type Meal, type MealSlot } from '@yallist/domain';
import { useEffect, useRef, useState, type ComponentRef } from 'react';
import { Platform, ScrollView, StyleSheet, Text, View, type TextInput } from 'react-native';

import { FilterChip, PersonChip, SuggestionChip } from '@/components/Chips';
import { SegmentedControl } from '@/components/Controls';
import { TextField, fieldStyles } from '@/components/Fields';
import { Icon } from '@/components/Icon';
import { PillButton } from '@/components/PillButton';
import { Sheet } from '@/components/Sheet';
import { he } from '@/i18n/he';
import { startsLtr } from '@/lib/bidi';
import { formatTiny } from '@/lib/dates';
import { testId } from '@/lib/testId';
import { colors, space, type } from '@/theme';

import type { TripView } from './derive';
import { tripDays, type Dates } from './meals';

type Fields = Omit<Meal, 'id'>;

/** A long English name shows from its start; the field stays right to left for the rest. */
const webLtr = Platform.OS === 'web' ? { dir: 'ltr', style: { textAlign: 'right' } as const } : {};

/** A new meal, or with `onDelete` one that exists: what, when and who cooks. */
export function MealForm({
  dates,
  view,
  me,
  initial,
  onSave,
  onDelete,
  onClose,
  hasItems = false,
}: {
  dates: Dates;
  view: TripView;
  me: string;
  /** Read once, as the form opens. */
  initial: Fields;
  onSave: (fields: Fields) => void;
  onDelete?: () => void;
  onClose: () => void;
  /** Items are its ingredients: deleting it says they stay. */
  hasItems?: boolean;
}) {
  const [opened] = useState(initial);
  const [name, setName] = useState(opened.name);
  const [picked, setDay] = useState(opened.day);
  const [slot, setSlot] = useState<MealSlot>(opened.slot);
  const [cooks, setCooks] = useState(opened.cooks);
  const [missing, setMissing] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const input = useRef<ComponentRef<typeof TextInput>>(null);

  const inTrip = tripDays(dates);
  // A meal the trip's dates left behind may stay where it is.
  const days = onDelete && !inTrip.includes(opened.day) ? [opened.day, ...inTrip] : inTrip;
  // The dates and the people may change while the form is open.
  const day = days.includes(picked) ? picked : days[0]!;
  const people = [me, ...view.activeIds.filter((id) => id !== me)];
  const text = name.trim();

  const save = () => {
    if (!text) {
      setMissing(true);
      input.current?.focus();
      return;
    }
    onSave({ day, slot, name: text, cooks: cooks.filter((id) => view.activeIds.includes(id)) });
  };

  return (
    <Sheet
      title={onDelete ? he.meals.sheet.editTitle : he.meals.sheet.newTitle}
      onClose={onClose}
      footer={
        confirming ? (
          <View style={styles.confirm}>
            <Text style={styles.confirmTitle} accessibilityRole="alert">
              {he.meals.sheet.confirmTitle}
            </Text>
            {hasItems && <Text style={styles.stays}>{he.meals.ingredients.staysOnLists}</Text>}
            <View style={styles.confirmButtons}>
              <PillButton
                label={he.meals.sheet.confirmDelete}
                variant="danger"
                icon={<Icon name="trash" size={18} color={colors.brandStrong} />}
                onPress={onDelete}
                {...testId('meal-delete-confirm')}
              />
              <PillButton
                label={he.meals.sheet.cancel}
                variant="text"
                onPress={() => setConfirming(false)}
                {...testId('meal-delete-cancel')}
              />
            </View>
          </View>
        ) : (
          <>
            <PillButton
              once
              label={onDelete ? he.meals.sheet.save : he.meals.sheet.add}
              size="lg"
              wide
              onPress={save}
              {...testId('meal-save')}
            />
            {onDelete && (
              <PillButton
                label={he.meals.sheet.delete}
                variant="danger"
                wide
                icon={<Icon name="trash" size={18} color={colors.brandStrong} />}
                onPress={() => setConfirming(true)}
                {...testId('meal-delete')}
              />
            )}
          </>
        )
      }
    >
      <View style={styles.field}>
        <TextField
          ref={input}
          label={he.meals.title}
          value={name}
          onChangeText={(next) => {
            setName(next);
            setMissing(false);
          }}
          placeholder={he.meals.sheet.placeholder}
          error={missing ? he.meals.sheet.nameMissing : undefined}
          autoFocus={!onDelete}
          maxLength={MEAL_NAME_MAX}
          returnKeyType="done"
          onSubmitEditing={save}
          {...(startsLtr(name) && webLtr)}
          {...testId('meal-name')}
        />
        {!text && (
          <View style={styles.chips}>
            {he.meals.sheet.ideas[slot].map((idea) => (
              <SuggestionChip
                key={idea}
                label={idea}
                onPress={() => {
                  setName(idea);
                  setMissing(false);
                }}
              />
            ))}
          </View>
        )}
      </View>
      {days.length > 1 && <DayPicker days={days} value={day} onChange={setDay} />}
      <View style={styles.field}>
        <Text style={fieldStyles.label}>{he.meals.sheet.slot}</Text>
        <SegmentedControl
          options={MEAL_SLOTS.map((s) => ({
            value: s,
            label: he.meals.slots[s],
            accessibilityLabel: he.meals.slotNames[s],
          }))}
          value={slot}
          onChange={setSlot}
          style={styles.track}
          testID="meal-slot"
        />
      </View>
      {people.length > 1 && (
        <View style={styles.field}>
          <Text style={fieldStyles.label}>{he.meals.whoCooks}</Text>
          <View style={styles.chips}>
            {people.map((id) => {
              const on = cooks.includes(id);
              return (
                <PersonChip
                  key={id}
                  person={view.avatarOf(id)}
                  name={view.nameOf(id)}
                  selected={on}
                  onPress={() => setCooks(on ? cooks.filter((c) => c !== id) : [...cooks, id])}
                  testID={`meal-cooks-${id}`}
                />
              );
            })}
          </View>
        </View>
      )}
    </Sheet>
  );
}

/** One row of days to scroll through, which opens on the selected one. */
function DayPicker({
  days,
  value,
  onChange,
}: {
  days: string[];
  value: string;
  onChange: (day: string) => void;
}) {
  const row = useRef<ComponentRef<typeof ScrollView>>(null);
  const chip = useRef<ComponentRef<typeof View>>(null);
  const [first] = useState(value);
  // On the web, where right-to-left offsets are negative, the browser does it itself.
  useEffect(() => {
    if (Platform.OS !== 'web') return;
    const node = chip.current as unknown as HTMLElement | null;
    node?.scrollIntoView({ block: 'nearest', inline: 'center' });
  }, []);
  return (
    <View style={styles.field}>
      <Text style={fieldStyles.label}>{he.meals.sheet.day}</Text>
      <ScrollView
        ref={row}
        horizontal
        style={styles.dayRow}
        showsHorizontalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={styles.days}
        accessibilityRole="radiogroup"
        accessibilityLabel={he.meals.sheet.day}
      >
        {days.map((day) => (
          <View
            key={day}
            ref={day === first ? chip : undefined}
            onLayout={
              day === first && Platform.OS !== 'web'
                ? (e) =>
                    row.current?.scrollTo({
                      x: Math.max(0, e.nativeEvent.layout.x - space[6]),
                      animated: false,
                    })
                : undefined
            }
          >
            <FilterChip
              label={formatTiny(day)}
              selected={day === value}
              onPress={() => onChange(day)}
              testID={`meal-day-${day}`}
            />
          </View>
        ))}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  field: { gap: space[2] },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: space[2] },
  // To the sheet's edges, so a day that doesn't fit peeks in.
  dayRow: { marginHorizontal: -space[5] },
  days: { gap: space[2], paddingHorizontal: space[5] },
  track: { backgroundColor: colors.ground },
  confirm: { gap: space[2] },
  confirmTitle: { ...type.row, color: colors.ink },
  stays: { ...type.caption, color: colors.inkMuted },
  confirmButtons: { flexDirection: 'row', gap: space[2], flexWrap: 'wrap' },
});
