import { useLocalSearchParams } from 'expo-router';
import { useEffect, useMemo, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { CheckRow } from '@/components/CheckRow';
import { PillButton } from '@/components/PillButton';
import { Sheet } from '@/components/Sheet';
import { useTakeAgain } from '@/features/trip/againTaken';
import { matchAgain, splitAgain } from '@/features/trip/bringAgain';
import { useCloseSheet } from '@/features/trip/closeSheet';
import { he } from '@/i18n/he';
import { rtl } from '@/lib/bidi';
import { countdown } from '@/lib/dates';
import { testId } from '@/lib/testId';
import { useToday } from '@/lib/useToday';
import { useMe } from '@/state/store';
import { useOldTrip, useTrip } from '@/state/trips';
import type { TripData } from '@/state/types';
import { colors, space, type } from '@/theme';

/** "What to bring this time too?": pick some of what I brought on the trip this one started from. */
export default function BringAgain() {
  const { tripId } = useLocalSearchParams<{ tripId: string }>();
  const data = useTrip(tripId);
  if (!data) return null;
  return <BringAgainBody data={data} />;
}

function BringAgainBody({ data }: { data: TripData }) {
  const me = useMe().userId;
  const tripId = data.trip.id;
  const close = useCloseSheet(tripId);
  const take = useTakeAgain(tripId);
  const { startsOn, endsOn, startedFrom } = data.trip;
  const ended = countdown(startsOn, endsOn, useToday()).phase === 'after';
  const { data: old, loading } = useOldTrip(startedFrom, !ended);
  const matches = useMemo(
    () => (old ? matchAgain(old, data.items, data.categories, me) : []),
    [old, data.items, data.categories, me],
  );
  const { offered, taken } = splitAgain(matches, data.claims, me);
  // Opened by URL with nothing to say.
  const empty = ended || (!loading && offered.length === 0 && taken.length === 0);
  useEffect(() => {
    if (empty) close();
  }, [empty, close]);
  // Every one starts checked; ones someone takes meanwhile move down.
  const [unpicked, setUnpicked] = useState<ReadonlySet<string>>(new Set());
  const picked = offered.filter((o) => !unpicked.has(o.item.id));
  const toggle = (id: string) =>
    setUnpicked((prev) => {
      const next = new Set(prev);
      if (!next.delete(id)) next.add(id);
      return next;
    });
  if (empty || loading) return null;
  const words = he.bringAgain;

  return (
    <Sheet
      title={words.sheetTitle}
      onClose={close}
      gap={space[3]}
      footer={
        <PillButton
          once
          label={words.pickSave(picked.length)}
          size="lg"
          wide
          disabled={picked.length === 0}
          onPress={() => close(() => take(picked))}
          {...testId('again-pick-save')}
        />
      }
    >
      {offered.length > 0 && (
        <View>
          {offered.map(({ item, quantity, left }) => (
            <CheckRow
              key={item.id}
              label={item.name}
              detail={
                left ? words.left(quantity) : quantity > 1 ? words.times(quantity) : undefined
              }
              checked={!unpicked.has(item.id)}
              onToggle={() => toggle(item.id)}
              testID={`again-pick-${item.id}`}
            />
          ))}
        </View>
      )}
      {taken.length > 0 && (
        <View style={styles.taken}>
          <Text style={styles.heading} accessibilityRole="header">
            {words.takenTitle}
          </Text>
          <Text style={styles.names}>{`\u200F${taken.map((i) => rtl(i.name)).join(', ')}`}</Text>
        </View>
      )}
    </Sheet>
  );
}

const styles = StyleSheet.create({
  taken: { gap: space[1] },
  heading: { ...type.caption, color: colors.inkMuted },
  names: { ...type.body, color: colors.ink },
});
