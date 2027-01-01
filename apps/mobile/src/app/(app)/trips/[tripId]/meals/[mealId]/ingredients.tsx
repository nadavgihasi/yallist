import { BULK_MAX_ITEMS, type BulkItem, type Item, type Meal } from '@yallist/domain';
import { router, useIsFocused, useLocalSearchParams } from 'expo-router';
import { useEffect, useRef, useState, type ComponentRef, type ReactNode } from 'react';
import {
  Animated,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  View,
  type TextInput,
} from 'react-native';

import { Input } from '@/components/Fields';
import { Icon } from '@/components/Icon';
import { PillButton } from '@/components/PillButton';
import { Sheet } from '@/components/Sheet';
import { showToast } from '@/components/Toast';
import { useCloseSheet } from '@/features/trip/closeSheet';
import { deriveTrip } from '@/features/trip/derive';
import {
  addAgain,
  ingredientsOf,
  planIngredients,
  type IngredientNote,
} from '@/features/trip/ingredients';
import { ItemRow } from '@/features/trip/ItemRow';
import { itemKey } from '@/features/trip/reveal';
import { RevealProvider, RevealTarget } from '@/features/trip/RevealTarget';
import { dropUndo, useClaim } from '@/features/trip/useClaim';
import { he } from '@/i18n/he';
import { formatTiny, countdown } from '@/lib/dates';
import { newId } from '@/lib/newId';
import { testId } from '@/lib/testId';
import { useReducedMotion } from '@/lib/useReducedMotion';
import { useToday } from '@/lib/useToday';
import { useBag } from '@/state/bag';
import { useMe } from '@/state/store';
import { useTripAction, useTripQuery } from '@/state/trips';
import type { TripData } from '@/state/types';
import { categoryAccent, colors, fonts, motion, size, space, type } from '@/theme';

/** How long the row just added stays marked. */
const FLASH_MS = 2400;

/** A meal's ingredients: typed one after another, each an item on the lists. */
export default function IngredientsSheet() {
  const { tripId, mealId } = useLocalSearchParams<{ tripId: string; mealId: string }>();
  const query = useTripQuery(tripId);
  const data = query.data;
  const close = useCloseSheet(tripId);
  // Without `takesItems`, the API is from before ingredients.
  const meal = data?.meals?.find((m) => m.id === mealId);
  // What the phone saved may be from before the meal: wait for the trip as it is now.
  const shut = data ? !meal?.takesItems && !query.isFetching : query.isError;
  // A meal that never was (an old link) wasn't deleted just now.
  const seen = useRef(false);
  useEffect(() => {
    if (meal) seen.current = true;
  }, [meal]);
  // A meal that takes no items is an older API's: to the menu, which has no line for them.
  const old = !!meal && shut;
  // Under another sheet it waits: closing now would close that one instead.
  const onTop = useIsFocused();
  useEffect(() => {
    if (!onTop) return;
    if (old) router.dismissTo({ pathname: '/trips/[tripId]/meals', params: { tripId } });
    else if (shut) close(() => seen.current && showToast(he.meals.deleted));
  }, [onTop, shut, old, close, tripId]);
  if (!data || !meal?.takesItems) return null;
  return <Ingredients data={data} meal={meal} close={close} />;
}

function Ingredients({ data, meal, close }: { data: TripData; meal: Meal; close: () => void }) {
  const words = he.meals.ingredients;
  const tripId = data.trip.id;
  const act = useTripAction(tripId);
  const claim = useClaim(tripId, data);
  const me = useMe().userId;
  const now = useToday();
  const view = deriveTrip(data, me);
  const bag = useBag().data ?? [];
  const ended = countdown(data.trip.startsOn, data.trip.endsOn, now).phase === 'after';
  const rows = keyed(ingredientsOf(view.items, meal.id));
  // Rows there when the sheet opened don't fade in.
  const [atOpen] = useState(() => new Set(rows.map((r) => r.key)));
  const [text, setText] = useState('');
  const [note, setNote] = useState<IngredientNote | undefined>(() =>
    rows.length === 0 ? { text: words.hint } : undefined,
  );
  // An object, so the same row flashes again.
  const [flash, setFlash] = useState<{ name: string }>();
  useEffect(() => {
    if (!flash) return;
    const done = setTimeout(() => setFlash(undefined), FLASH_MS);
    return () => clearTimeout(done);
  }, [flash]);
  const flashed = flash && rows.findLast((r) => r.item.name === flash.name);
  const input = useRef<ComponentRef<typeof TextInput>>(null);
  // Only with nothing to show first; decided as the sheet opens.
  const [autoFocus] = useState(rows.length === 0);

  const add = () => {
    const plan = planIngredients(text, data.items, view.meals, meal.id);
    if (plan.tooLong) return setNote(plan.note);
    if (plan.send.length === 0 && plan.show.length === 0 && !plan.note) return;
    for (let at = 0; at < plan.send.length; at += BULK_MAX_ITEMS) {
      act({
        type: 'addIngredients',
        mealId: meal.id,
        items: plan.send.slice(at, at + BULK_MAX_ITEMS),
        id: newId(),
        at: new Date().toISOString(),
      });
    }
    setText('');
    setNote(plan.note);
    const last = plan.show.at(-1);
    setFlash(last ? { name: last } : undefined);
  };
  const again = (line: BulkItem) => {
    const { item, newCategory } = addAgain(line, data.categories, meal.id);
    act({
      type: 'addItem',
      id: newId(),
      item,
      claim: 0,
      newCategory: newCategory ? { id: newId(), name: newCategory } : undefined,
      at: new Date().toISOString(),
    });
    setNote(undefined);
    setFlash({ name: item.name });
    input.current?.focus();
  };

  return (
    <Sheet
      title={words.title}
      subtitle={words.subtitle(meal.name, he.meals.slotNames[meal.slot], formatTiny(meal.day))}
      onClose={close}
      gap={space[3]}
    >
      {!ended && (
        <View style={styles.entry}>
          <View style={styles.field}>
            <Input
              ref={input}
              value={text}
              onChangeText={setText}
              placeholder={words.placeholder}
              accessibilityLabel={words.field(meal.name)}
              autoFocus={autoFocus}
              returnKeyType="done"
              onSubmitEditing={add}
              // Stays focused, and the keyboard up, for the next one.
              submitBehavior="submit"
              {...(Platform.OS === 'web' && { blurOnSubmit: false })}
              style={styles.input}
              {...testId('ingredient-input')}
            />
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={words.add}
              onPress={() => {
                add();
                input.current?.focus();
              }}
              // On the web a press would take the focus from the field.
              {...(Platform.OS === 'web' &&
                ({ onMouseDown: (e: { preventDefault(): void }) => e.preventDefault() } as object))}
              style={styles.plus}
              {...testId('ingredient-add')}
            >
              <Icon name="plus" size={20} color={colors.onPrimary} strokeWidth={2.5} />
            </Pressable>
          </View>
          <View style={styles.feedback}>
            <Text
              style={styles.note}
              accessibilityLiveRegion="polite"
              {...testId('ingredient-note')}
            >
              {note?.text}
            </Text>
            {note?.again && (
              <PillButton
                label={words.addAnyway}
                size="sm"
                variant="soft"
                onPress={() => again(note.again!)}
                {...testId('ingredient-add-anyway')}
              />
            )}
          </View>
        </View>
      )}
      <RevealProvider value={{ register, flashing: flashed?.key }}>
        {[...rows].reverse().map(({ item, key }) => {
          const categories = data.categories
            .filter((c) => c.list === item.list)
            .sort((a, b) => a.position - b.position);
          const index = categories.findIndex((c) => c.id === item.categoryId);
          return (
            <FadeIn key={key} fresh={!atOpen.has(key)}>
              <RevealTarget id={key}>
                <ItemRow
                  item={item}
                  claims={data.claims}
                  view={view}
                  me={me}
                  showMeal={false}
                  bag={item.list === 'bring' ? bag : undefined}
                  accent={categoryAccent(
                    categories[index]?.color,
                    index < 0 ? categories.length : index,
                  )}
                  onOpen={() =>
                    router.push({
                      pathname: '/trips/[tripId]/items/[itemId]',
                      params: { tripId, itemId: item.id, fromMeal: meal.id },
                    })
                  }
                  onOpenExpense={(expenseId) =>
                    router.push({
                      pathname: '/trips/[tripId]/expenses/[expenseId]',
                      params: { tripId, expenseId },
                    })
                  }
                  onClaim={(quantity, picked) => claim(item, quantity, picked)}
                  onPack={(packed) => {
                    dropUndo();
                    act({ type: 'setPacked', itemId: item.id, packed });
                  }}
                />
              </RevealTarget>
            </FadeIn>
          );
        })}
      </RevealProvider>
    </Sheet>
  );
}

/** Nothing here scrolls to a row: the newest are under the field. */
const register = () => {};

/**
 * Each item with a key that holds while its id goes from the app's to the API's: its list and name,
 * numbered where there are two.
 */
function keyed(items: Item[]) {
  const seen = new Map<string, number>();
  return items.map((item) => {
    const name = itemKey(item.list, item.name);
    const n = seen.get(name) ?? 0;
    seen.set(name, n + 1);
    return { item, key: `${name}:${n}` };
  });
}

/** A row added while the sheet is open fades in. */
function FadeIn({ fresh, children }: { fresh: boolean; children: ReactNode }) {
  const reduced = useReducedMotion();
  const [opacity] = useState(() => new Animated.Value(fresh ? 0 : 1));
  const still = useRef(reduced);
  useEffect(() => {
    const fade = Animated.timing(opacity, {
      toValue: 1,
      duration: still.current ? 0 : motion.base,
      useNativeDriver: Platform.OS !== 'web',
    });
    fade.start();
    return () => fade.stop();
  }, [opacity]);
  return <Animated.View style={{ opacity }}>{children}</Animated.View>;
}

const styles = StyleSheet.create({
  entry: { gap: space[2] },
  field: { flexDirection: 'row', alignItems: 'center', gap: space[2] },
  input: {
    flex: 1,
    minWidth: 0,
    minHeight: 52,
    paddingHorizontal: space[4],
    borderRadius: 18,
    backgroundColor: colors.ground,
    fontFamily: fonts.regular,
    fontSize: 16,
    color: colors.ink,
  },
  plus: {
    width: size.avatar,
    height: size.avatar,
    borderRadius: size.avatar / 2,
    backgroundColor: colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  feedback: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: space[2] },
  // A line's height even when empty, so the rows don't jump.
  note: {
    ...type.caption,
    color: colors.inkMuted,
    flexShrink: 1,
    minHeight: type.caption.lineHeight,
  },
});
