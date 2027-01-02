import { createElement, useState } from 'react';
import { View } from 'react-native';

import { DateTile, dateTileStyles, useFieldGround } from '@/components/Fields';
import { he } from '@/i18n/he';

type TimeInput = HTMLInputElement & { showPicker?: () => void };

/** Web: a native time input laid transparently over the whole tile, as DateField.web.tsx does. */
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
  const [hovered, setHovered] = useState(false);
  const [focused, setFocused] = useState(false);
  const open = (input: TimeInput) => {
    try {
      input.showPicker?.();
    } catch {
      // Not allowed here (e.g. a cross-origin iframe): typing the time still works.
    }
  };
  return (
    <View
      style={[
        dateTileStyles.tile,
        ground,
        (hovered || focused) && dateTileStyles.active,
        focused && dateTileStyles.focused,
      ]}
    >
      <DateTile
        label={label}
        text={value ?? he.rides.sheet.optional}
        icon="clock"
        muted={!value}
        active={hovered}
        focused={focused}
      />
      {createElement('input', {
        type: 'time',
        value: value ?? '',
        id: testID,
        'aria-label': said,
        onClick: (e: { currentTarget: TimeInput }) => open(e.currentTarget),
        onKeyDown: (e: { key: string; currentTarget: TimeInput; preventDefault: () => void }) => {
          if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault();
            open(e.currentTarget);
          }
        },
        onMouseEnter: () => setHovered(true),
        onMouseLeave: () => setHovered(false),
        onFocus: () => setFocused(true),
        onBlur: () => setFocused(false),
        // Empty while part of it is erased: "בלי שעה" is what clears it.
        onChange: (e: { target: { value: string } }) => {
          if (e.target.value) onChange(e.target.value);
        },
        style: {
          position: 'absolute',
          inset: 0,
          opacity: 0,
          width: '100%',
          height: '100%',
          margin: 0,
          cursor: 'pointer',
          border: 'none',
        },
      })}
    </View>
  );
}
