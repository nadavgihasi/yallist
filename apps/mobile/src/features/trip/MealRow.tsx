import type { Meal } from '@yallist/domain';
import { router } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { Animated, Platform, Pressable, StyleSheet, Text, View } from 'react-native';

import { AvatarStack } from '@/components/Avatar';
import { Icon } from '@/components/Icon';
import { PillButton } from '@/components/PillButton';
import { he, peopleNames } from '@/i18n/he';
import { isolate } from '@/lib/bidi';
import { formatShort } from '@/lib/dates';
import { testId } from '@/lib/testId';
import { useReducedMotion } from '@/lib/useReducedMotion';
import type { Action } from '@/state/reducer';
import { colors, motion, space, type } from '@/theme';

import type { TripView } from './derive';
import { MealIngredients } from './MealIngredients';

/** Starts a line right to left even when its first name is in English. */
const RLM = '\u200F';

/** One tap: makes me one of the cooks, or takes it back. */
export const toggleCooking = (meal: Meal, me: string): Action => ({
  type: 'editMeal',
  mealId: meal.id,
  changes: {},
  cooks: meal.cooks.includes(me) ? { add: [], remove: [me] } : { add: [me], remove: [] },
});

/** A meal: what and when, which opens it, then who cooks and one tap to be one of them. */
export function MealRow({
  tripId,
  meal,
  view,
  me,
  act,
  ended,
  dated,
}: {
  tripId: string;
  meal: Meal;
  view: TripView;
  me: string;
  act: (action: Action) => void;
  /** Over: only to read. */
  ended: boolean;
  /** Says its day too: it isn't under one. */
  dated: boolean;
}) {
  const { id, slot, name, cooks, day } = meal;
  const mine = cooks.includes(me);
  const alone = view.activeIds.length === 1;
  const when = he.meals.slotNames[slot];
  const names = peopleNames(cooks.map((c) => isolate(view.nameOf(c))));
  const toggle = () => act(toggleCooking(meal, me));
  const texts = (
    <View style={styles.texts}>
      <Text style={styles.caption}>{dated ? `${formatShort(day)} · ${when}` : when}</Text>
      <Text style={styles.name}>{isolate(name)}</Text>
    </View>
  );

  return (
    <View style={styles.meal} {...testId(`meal-${id}`)}>
      {ended ? (
        texts
      ) : (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={he.meals.edit(when, name)}
          onPress={() =>
            router.push({
              pathname: '/trips/[tripId]/meals/[mealId]',
              params: { tripId, mealId: id },
            })
          }
          style={({ pressed }) => [styles.open, pressed && styles.pressed]}
          {...testId(`meal-row-${id}`)}
        >
          {texts}
          <Icon name="chevronEnd" size={16} color={colors.inkMuted} />
        </Pressable>
      )}
      {!alone && (!ended || cooks.length > 0) && (
        <View style={styles.cooks}>
          {cooks.length > 0 ? (
            <View
              style={styles.who}
              accessible
              accessibilityLabel={he.meals.cooks(names)}
              {...testId(`meal-who-${id}`)}
            >
              <AvatarStack people={cooks.map(view.avatarOf)} />
              <Text style={[styles.caption, styles.names]}>{RLM + names}</Text>
            </View>
          ) : (
            <Text style={[styles.ask, styles.who]}>{he.meals.whoCooks}</Text>
          )}
          {!ended && (
            <PillButton
              label={he.meals.cook}
              accessibilityLabel={he.meals.cookLabel(name)}
              {...pressedState(mine)}
              variant={mine ? 'solid' : 'soft'}
              size="sm"
              icon={mine ? <Check /> : undefined}
              onPress={toggle}
              {...testId(`meal-cook-${id}`)}
            />
          )}
        </View>
      )}
      <MealIngredients tripId={tripId} meal={meal} view={view} ended={ended} />
    </View>
  );
}

/** A toggle button: the web has a state of its own for one. */
export const pressedState = (on: boolean) =>
  Platform.OS === 'web'
    ? ({ 'aria-pressed': on } as object)
    : { accessibilityState: { selected: on } };

/** The check on "I cook": it pops in when tapped, but not on meals that open with it. */
export function Check() {
  const reduced = useReducedMotion();
  const [shown] = useState(() => new Animated.Value(0));
  const still = useRef(reduced);
  useEffect(() => {
    const pop = Animated.timing(shown, {
      toValue: 1,
      duration: still.current ? 0 : motion.fast,
      useNativeDriver: Platform.OS !== 'web',
    });
    pop.start();
    return () => pop.stop();
  }, [shown]);
  return (
    <Animated.View style={{ opacity: shown, transform: [{ scale: shown }] }}>
      <Icon name="check" size={16} color={colors.onPrimary} strokeWidth={3} />
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  meal: { gap: space[1] },
  open: { flexDirection: 'row', alignItems: 'center', gap: space[2], minHeight: space.touch },
  pressed: { opacity: 0.75 },
  texts: { flex: 1, minWidth: 0 },
  name: { ...type.itemTitle, color: colors.ink },
  caption: { ...type.caption, color: colors.inkMuted },
  ask: { ...type.caption, fontFamily: type.itemTitle.fontFamily, color: colors.brandStrong },
  cooks: { flexDirection: 'row', alignItems: 'center', gap: space[2], minHeight: space.touch },
  // Names that don't fit beside the avatars go under them, rather than break mid-word.
  who: {
    flex: 1,
    minWidth: 0,
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    columnGap: space[2],
  },
  names: { flexShrink: 1, maxWidth: '100%' },
});
