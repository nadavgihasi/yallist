import type { Meal, MealSlot } from '@yallist/domain';
import { router, useFocusEffect, useLocalSearchParams } from 'expo-router';
import { useCallback, useEffect, useMemo, useRef, useState, type ComponentRef } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { SuggestionChip } from '@/components/Chips';
import { EmptyState, StateScreen } from '@/components/EmptyState';
import { FLOATING_CLEARANCE, FloatingAction } from '@/components/FloatingAction';
import { Icon } from '@/components/Icon';
import { Card } from '@/components/ListGroup';
import { Pill } from '@/components/Pill';
import { PillButton } from '@/components/PillButton';
import { Skeleton } from '@/components/Skeleton';
import { useCloseSheet } from '@/features/trip/closeSheet';
import { deriveTrip } from '@/features/trip/derive';
import { MealRow } from '@/features/trip/MealRow';
import { emptySlots, isOutside, menuShareText, tripDays } from '@/features/trip/meals';
import {
  clearReveal,
  mealKey,
  pendingReveal,
  revealOffset,
  revealTarget,
} from '@/features/trip/reveal';
import { RevealProvider, RevealTarget, type ViewNode } from '@/features/trip/RevealTarget';
import { he } from '@/i18n/he';
import { statusOf } from '@/lib/api';
import { rtl } from '@/lib/bidi';
import { countdown, formatRange } from '@/lib/dates';
import { open } from '@/lib/open';
import { shareToWhatsApp } from '@/lib/shareToWhatsApp';
import { testId } from '@/lib/testId';
import { tripInviteUrl } from '@/lib/tripInviteUrl';
import { useReducedMotion } from '@/lib/useReducedMotion';
import { useToday } from '@/lib/useToday';
import { useMe } from '@/state/store';
import { useTripAction, useTripQuery, useTripUpdates } from '@/state/trips';
import type { TripData } from '@/state/types';
import { colors, size, space, type } from '@/theme';

/** How long a meal just saved stays marked after the page scrolls to it. */
const FLASH_MS = 2400;

const toTrip = (tripId: string) =>
  router.dismissTo({ pathname: '/trips/[tripId]', params: { tripId } });

/** The menu: every day of the trip, its meals and who cooks them. */
export default function MealsPage() {
  const { tripId } = useLocalSearchParams<{ tripId: string }>();
  const query = useTripQuery(tripId);
  useTripUpdates(tripId, query.isSuccess);
  const insets = useSafeAreaInsets();
  const data = query.data;
  // An API from before meals sends none.
  const meals = data?.meals;
  const old = !!data && !meals;
  useEffect(() => {
    if (old) toTrip(tripId);
  }, [old, tripId]);
  if (data && meals) return <Menu data={data} meals={meals} />;
  if (query.isPending || old) {
    return (
      <View style={styles.screen}>
        <Skeleton style={[styles.page, { paddingTop: space[6] + insets.top }]}>
          {[0, 1].map((i) => (
            <Skeleton.Card key={i}>
              <Skeleton.Line width="50%" />
              <Skeleton.Line width="80%" />
            </Skeleton.Card>
          ))}
        </Skeleton>
      </View>
    );
  }
  const home = { label: he.states.toTrips, onPress: () => router.replace('/') };
  return (statusOf(query.error) ?? 500) < 500 ? (
    <StateScreen spot="signpost" {...he.states.notFound} actions={[home]} />
  ) : (
    <StateScreen
      spot="noSignal"
      {...he.states.offline}
      actions={[{ label: he.errors.retry, onPress: () => void query.refetch() }, home]}
    />
  );
}

function Menu({ data, meals }: { data: TripData; meals: Meal[] }) {
  const { trip } = data;
  const tripId = trip.id;
  const act = useTripAction(tripId);
  const me = useMe().userId;
  const insets = useSafeAreaInsets();
  const now = useToday();
  const view = deriveTrip(data, me);
  const ended = countdown(trip.startsOn, trip.endsOn, now).phase === 'after';
  const message = menuShareText(
    trip,
    meals,
    now,
    view.displayNameOf,
    tripInviteUrl(data.inviteToken),
  );
  const outside = meals.filter((m) => isOutside(m.day, trip));
  // Goes back rather than to the trip's address, which would forget the tab it was on.
  const close = useCloseSheet(tripId);
  const { scrollRef, reveals, onViewport } = useShowRow(tripId, data, now);

  const add = (spot: { day?: string; slot?: MealSlot } = {}) =>
    open({ pathname: '/trips/[tripId]/meals/new', params: { tripId, ...spot } });
  const row = (meal: Meal, dated = false) => (
    <RevealTarget key={meal.id} id={mealKey(meal.id)}>
      <MealRow
        tripId={tripId}
        meal={meal}
        view={view}
        me={me}
        act={act}
        ended={ended}
        dated={dated}
      />
    </RevealTarget>
  );

  return (
    <View style={styles.screen}>
      <ScrollView
        ref={scrollRef}
        onLayout={(e) => onViewport(e.nativeEvent.layout.height)}
        contentContainerStyle={[styles.page, { paddingTop: space[6] + insets.top }]}
      >
        <View style={styles.header}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={he.shop.back}
            onPress={() => close()}
            style={styles.round}
            {...testId('meals-back')}
          >
            <Icon name="back" strokeWidth={2.5} />
          </Pressable>
          <View style={styles.titles}>
            <Text style={styles.title} accessibilityRole="header" {...testId('meals-title')}>
              {he.meals.title}
            </Text>
            <Text style={styles.caption} numberOfLines={1}>
              {rtl(trip.name)}
            </Text>
          </View>
        </View>

        {message && (
          <PillButton
            label={he.meals.share}
            variant="pill"
            icon={<Icon name="share" size={16} color={colors.primaryStrong} />}
            style={styles.share}
            onPress={() => void shareToWhatsApp(message)}
            {...testId('meals-share')}
          />
        )}

        <RevealProvider value={reveals}>
          {ended && meals.length === 0 ? (
            <EmptyState title={he.meals.none} text={he.meals.ended} />
          ) : (
            <>
              {meals.length === 0 && <Text style={styles.caption}>{he.meals.first}</Text>}
              {tripDays(trip).map((day) => {
                const planned = meals.filter((m) => m.day === day);
                // Once it's over there's nothing to plan on an empty day.
                if (ended && planned.length === 0) return null;
                const open = day < now ? [] : emptySlots(meals, day);
                const title = he.meals.day(formatRange(day, day));
                return (
                  <RevealTarget key={day} id={dayKey(day)}>
                    <Card>
                      <View style={styles.dayRow}>
                        <Text
                          style={styles.dayTitle}
                          accessibilityRole="header"
                          {...testId(`meals-day-${day}`)}
                        >
                          {title}
                        </Text>
                        {day === now && <Pill label={he.meals.todayPill} tone="primary" />}
                      </View>
                      {planned.map((m) => row(m))}
                      {open.length > 0 && (
                        <View style={styles.chips}>
                          {open.map((slot) => (
                            <SuggestionChip
                              key={slot}
                              label={he.meals.slots[slot]}
                              accessibilityLabel={he.meals.addTo(he.meals.slotNames[slot], title)}
                              onPress={() => add({ day, slot })}
                              testID={`meal-slot-${day}-${slot}`}
                            />
                          ))}
                        </View>
                      )}
                    </Card>
                  </RevealTarget>
                );
              })}
              {outside.length > 0 && (
                <Card>
                  <Text style={styles.dayTitle} accessibilityRole="header">
                    {he.meals.outside}
                  </Text>
                  {outside.map((m) => row(m, true))}
                </Card>
              )}
            </>
          )}
        </RevealProvider>
        <View style={{ height: FLOATING_CLEARANCE + insets.bottom }} />
      </ScrollView>
      {!ended && (
        <FloatingAction
          label={he.meals.add}
          accessibilityLabel={he.meals.addLabel}
          onPress={() => add()}
          testID="meals-add"
        />
      )}
    </View>
  );
}

const dayKey = (day: string) => `day:${day}`;

/** Opens the page on today, and on the way back from a sheet shows the meal it saved. */
function useShowRow(tripId: string, data: TripData, now: string) {
  const reduced = useReducedMotion();
  const scrollRef = useRef<ComponentRef<typeof ScrollView>>(null);
  const viewport = useRef(0);
  const [targets] = useState(() => new Map<string, ViewNode>());
  const register = useCallback(
    (key: string, node: ViewNode | null) => {
      if (node) targets.set(key, node);
      else targets.delete(key);
    },
    [targets],
  );
  // An object, so saving the same meal again shows it again.
  const [flash, setFlash] = useState<{ key: string }>();
  const reveals = useMemo(() => ({ register, flashing: flash?.key }), [register, flash]);

  const scrollTo = useCallback(
    (key: string, animated: boolean, offset: (y: number, height: number) => number) => {
      const node = targets.get(key);
      const content = scrollRef.current?.getInnerViewNode();
      if (!node || !content) return;
      node.measureLayout(content, (_x, y, _w, height) =>
        scrollRef.current?.scrollTo({ y: offset(y, height), animated }),
      );
    },
    [targets],
  );
  // Once, when the page has its size: the first day is at the top already.
  const [today] = useState(now > data.trip.startsOn && now <= data.trip.endsOn && now);
  const onViewport = (height: number) => {
    const first = viewport.current === 0;
    viewport.current = height;
    if (first && today) scrollTo(dayKey(today), false, (y) => Math.max(0, y - space[4]));
  };

  // Only on top: a sheet over this page shows its row once it closes.
  const [focused, setFocused] = useState(true);
  useFocusEffect(
    useCallback(() => {
      setFocused(true);
      return () => setFocused(false);
    }, []),
  );
  /* eslint-disable react-hooks/set-state-in-effect */
  // The request comes from outside React (`requestReveal`), so it's taken here, once on top.
  useEffect(() => {
    if (!focused) return;
    const reveal = pendingReveal(tripId);
    const target = reveal && revealTarget(reveal, data);
    if (target?.tab !== 'meals') return;
    clearReveal();
    setFlash({ key: target.key });
  }, [focused, data, tripId]);
  /* eslint-enable react-hooks/set-state-in-effect */
  useEffect(() => {
    if (!flash) return;
    const frame = requestAnimationFrame(() =>
      scrollTo(flash.key, !reduced, (rowY, rowHeight) =>
        revealOffset({ rowY, rowHeight, viewport: viewport.current, coveredTop: 0 }),
      ),
    );
    const done = setTimeout(() => setFlash(undefined), FLASH_MS);
    return () => {
      cancelAnimationFrame(frame);
      clearTimeout(done);
    };
  }, [flash, reduced, scrollTo]);
  return { scrollRef, reveals, onViewport };
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.ground },
  page: {
    width: '100%',
    maxWidth: 640,
    alignSelf: 'center',
    paddingHorizontal: space.screen,
    gap: space[4],
  },
  header: { flexDirection: 'row', alignItems: 'center', gap: space[3] },
  titles: { flex: 1, minWidth: 0 },
  title: { ...type.section, color: colors.ink },
  caption: { ...type.caption, color: colors.inkMuted },
  round: {
    width: size.avatar,
    height: size.avatar,
    borderRadius: size.avatar / 2,
    backgroundColor: colors.card,
    borderWidth: 1,
    borderColor: colors.hairline,
    alignItems: 'center',
    justifyContent: 'center',
  },
  share: { alignSelf: 'flex-start' },
  dayRow: {
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: space[2],
  },
  dayTitle: { ...type.row, fontFamily: type.section.fontFamily, color: colors.ink },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: space[2] },
});
