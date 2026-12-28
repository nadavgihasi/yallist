import { router } from 'expo-router';
import { Pressable, StyleSheet, Text, useWindowDimensions, View } from 'react-native';

import { Icon } from '@/components/Icon';
import { Card } from '@/components/ListGroup';
import { he } from '@/i18n/he';
import { testId } from '@/lib/testId';
import type { TripData } from '@/state/types';
import { colors, radius, space, type } from '@/theme';

import type { TripView } from './derive';
import { mealsStatus } from './meals';

/** What we eat: one line on where the menu stands, which opens the meals page. */
export function MealsCard({ data, view, now }: { data: TripData; view: TripView; now: string }) {
  const narrow = useWindowDimensions().width < 360;
  const status = mealsStatus(data.meals, data.trip, now, view.activeIds.length === 1);
  if (status === undefined) return null;
  return (
    <Card style={styles.card}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`${he.meals.title} ${status}`}
        onPress={() =>
          router.push({ pathname: '/trips/[tripId]/meals', params: { tripId: data.trip.id } })
        }
        style={({ pressed }) => [styles.row, pressed && styles.pressed]}
        {...testId('meals-card')}
      >
        {!narrow && <Icon name="utensils" size={24} color={colors.inkMuted} />}
        <View style={styles.texts}>
          <Text style={styles.title} accessibilityRole="header">
            {he.meals.title}
          </Text>
          <Text style={styles.status} numberOfLines={2} {...testId('meals-status')}>
            {status}
          </Text>
        </View>
        {/* Looks like a small soft PillButton; the row around it is what's pressed. */}
        <View style={styles.open}>
          <Text style={styles.openText}>
            {data.meals.length === 0 ? he.meals.plan : he.meals.open}
          </Text>
        </View>
      </Pressable>
    </Card>
  );
}

const styles = StyleSheet.create({
  card: { padding: space[4] },
  row: { flexDirection: 'row', alignItems: 'center', gap: space[2], minHeight: space.touch },
  pressed: { opacity: 0.75 },
  texts: { flex: 1, minWidth: 0 },
  title: { ...type.itemTitle, color: colors.ink },
  status: { ...type.caption, color: colors.inkMuted },
  open: {
    minHeight: space.touch,
    paddingHorizontal: space[4],
    borderRadius: radius.pill,
    backgroundColor: colors.primaryTint,
    justifyContent: 'center',
  },
  openText: { ...type.buttonSm, color: colors.primaryStrong },
});
