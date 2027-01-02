import { DateTimePickerAndroid } from '@react-native-community/datetimepicker';
import { Pressable } from 'react-native';

import { DateTile, dateTileStyles, useFieldGround } from '@/components/Fields';
import { he } from '@/i18n/he';
import { testId } from '@/lib/testId';

/** Where the picker opens when no time is chosen: a likely time to set off. */
const OPENS_AT = '09:00';

/**
 * A time of day (`HH:MM`), or none. Android: the whole tile opens the system clock. The web build
 * uses TimeField.web.tsx.
 */
export function TimeField({
  label,
  said,
  value,
  onChange,
  testID,
}: {
  label: string;
  /** What it's read as: which time this is, and the one chosen. */
  said: string;
  value?: string;
  onChange: (value: string) => void;
  testID?: string;
}) {
  const ground = useFieldGround();
  const open = () => {
    const [hours, minutes] = (value ?? OPENS_AT).split(':').map(Number);
    DateTimePickerAndroid.open({
      mode: 'time',
      is24Hour: true,
      value: new Date(2000, 0, 1, hours, minutes),
      onChange: (event, date) => {
        if (event.type !== 'set' || !date) return;
        const pad = (n: number) => String(n).padStart(2, '0');
        onChange(`${pad(date.getHours())}:${pad(date.getMinutes())}`);
      },
    });
  };
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={said}
      onPress={open}
      {...testId(testID)}
      style={({ pressed }) => [dateTileStyles.tile, ground, pressed && dateTileStyles.active]}
    >
      {({ pressed }) => (
        <DateTile
          label={label}
          text={value ?? he.rides.sheet.optional}
          icon="clock"
          muted={!value}
          active={pressed}
        />
      )}
    </Pressable>
  );
}
