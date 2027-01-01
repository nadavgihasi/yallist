import type { Item, Meal } from '@yallist/domain';
import { router } from 'expo-router';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { Icon } from '@/components/Icon';
import { he } from '@/i18n/he';
import { testId } from '@/lib/testId';
import { colors, space, type } from '@/theme';

import type { TripView } from './derive';
import { ingredientNames, ingredientsOf, ingredientStatus } from './ingredients';

/** A meal row's last line: how its shopping stands, opening the items themselves. */
export function MealIngredients({
  tripId,
  meal,
  view,
  ended,
}: {
  tripId: string;
  meal: Meal;
  view: TripView;
  ended: boolean;
}) {
  const items: Item[] = ingredientsOf(view.items, meal.id);
  if (!meal.takesItems || (ended && items.length === 0)) return null;
  const status =
    items.length > 0
      ? ingredientStatus(items, view, { alone: view.activeIds.length === 1, ended })
      : undefined;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={he.meals.ingredients.open(meal.name, status ?? '')}
      onPress={() =>
        router.push({
          pathname: '/trips/[tripId]/meals/[mealId]/ingredients',
          params: { tripId, mealId: meal.id },
        })
      }
      style={({ pressed }) => [styles.line, pressed && styles.pressed]}
      {...testId(`meal-ingredients-${meal.id}`)}
    >
      {status ? (
        <>
          <Icon name="cart" size={18} color={colors.inkMuted} />
          <View style={styles.texts}>
            <Text style={styles.status}>{status}</Text>
            <Text style={styles.names} numberOfLines={1}>
              {ingredientNames(items)}
            </Text>
          </View>
          <Icon name="chevronEnd" size={16} color={colors.inkMuted} />
        </>
      ) : (
        <>
          <Icon name="plus" size={16} color={colors.primaryStrong} strokeWidth={2.5} />
          <Text style={styles.add}>{he.meals.ingredients.title}</Text>
        </>
      )}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  line: { flexDirection: 'row', alignItems: 'center', gap: space[2], minHeight: space.touch },
  pressed: { opacity: 0.75 },
  texts: { flex: 1, minWidth: 0 },
  status: { ...type.caption, fontFamily: type.itemTitle.fontFamily, color: colors.ink },
  names: { ...type.caption, color: colors.inkMuted },
  add: { ...type.caption, fontFamily: type.itemTitle.fontFamily, color: colors.primaryStrong },
});
