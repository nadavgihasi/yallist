import { router } from 'expo-router';
import { useEffect, useState, type ReactNode } from 'react';
import {
  Animated,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  type TextStyle,
  useWindowDimensions,
  View,
} from 'react-native';

import { Icon } from '@/components/Icon';
import { Card } from '@/components/ListGroup';
import { PillButton } from '@/components/PillButton';
import { andMore, he, peopleNames } from '@/i18n/he';
import { isolate, startsLtr } from '@/lib/bidi';
import { testId } from '@/lib/testId';
import { useReducedMotion } from '@/lib/useReducedMotion';
import { useTripAction } from '@/state/trips';
import type { TripData } from '@/state/types';
import { colors, motion, radius, space, type } from '@/theme';

import type { TripView } from './derive';
import { Check, pressedState, toggleCooking } from './MealRow';
import type { Today, TodayRide } from './today';
import { MeetupRow } from './TripLinks';

/** Starts a line right to left even when its first name is in English. */
const RLM = '\u200F';

/** On the trip's days: where we meet, who I ride with, what we eat and who cooks. */
export function TodayCard({
  data,
  view,
  today,
  ridesOpen,
  onRide,
  onMeetup,
}: {
  data: TripData;
  view: TripView;
  today: Today;
  ridesOpen: boolean;
  onRide: () => void;
  onMeetup: () => void;
}) {
  const tripId = data.trip.id;
  const act = useTripAction(tripId);
  const openMenu = () => router.push({ pathname: '/trips/[tripId]/meals', params: { tripId } });
  const title = he.today.title(today.weekday);
  const { ride, meals } = today;

  return (
    <View {...testId('today-card')}>
      <Card gap={space[2]} style={styles.card}>
        <View style={styles.band}>
          <Text style={styles.title} accessibilityRole="header" {...testId('today-title')}>
            {today.lastDay ? `${title} · ${he.today.lastDay}` : title}
          </Text>
          {meals && (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={he.today.menuLabel}
              onPress={openMenu}
              style={({ pressed }) => [styles.menu, pressed && styles.pressed]}
              {...testId('today-menu')}
            >
              <Text style={styles.menuText}>{he.meals.open}</Text>
              <Icon name="chevronEnd" size={16} color={colors.ink} />
            </Pressable>
          )}
        </View>
        {today.meetup && (
          <MeetupRow bare trip={data.trip} organizer={false} ended={false} onOpen={onMeetup} />
        )}
        {ride && <RideRow ride={ride} open={ridesOpen} onPress={onRide} />}
        {meals?.map(({ meal, cooking, others }) => {
          const slot = he.meals.slots[meal.slot];
          const cookNames = others.map((id) => view.nameOf(id));
          const names = peopleNames(cookNames.map(isolate));
          // With an English name, the first one stands apart, so it's cut at its end and not its start.
          const apart = others.length > 0 && cookNames.some(startsLtr);
          const mine = cooking === 'mine';
          const cooks =
            cooking === 'open'
              ? he.meals.whoCooks
              : cooking === 'mine'
                ? others.length > 0
                  ? he.today.mineWith(names)
                  : he.today.mine
                : cooking === 'others'
                  ? RLM + names
                  : undefined;
          return (
            // The row and its pill side by side: one inside the other can't be reached by screen readers.
            <View key={meal.id} style={styles.row}>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={[`${slot}, ${isolate(meal.name)}`, cooks]
                  .filter(Boolean)
                  .join('. ')}
                onPress={openMenu}
                style={({ pressed }) => [styles.meal, pressed && styles.pressed]}
                {...testId(`today-meal-${meal.id}`)}
              >
                <NameLine lead={`${slot} ·`} leadStyle={styles.caption} name={meal.name} />
                {cooks !== undefined && apart ? (
                  <View style={styles.nameLine}>
                    {mine && (
                      <Text style={[styles.caption, styles.mine, styles.lead]}>
                        {he.today.mineAnd}
                      </Text>
                    )}
                    <Text
                      style={[
                        styles.caption,
                        mine && styles.mine,
                        styles.cut,
                        startsLtr(cookNames[0]!) && styles.ltr,
                      ]}
                      numberOfLines={1}
                    >
                      {cookNames[0]}
                    </Text>
                    {others.length > 1 && (
                      <Text style={[styles.caption, mine && styles.mine, styles.lead]}>
                        {andMore(others.length - 1)}
                      </Text>
                    )}
                  </View>
                ) : cooks !== undefined ? (
                  <Text
                    style={[
                      styles.caption,
                      cooking === 'open' && styles.ask,
                      cooking === 'mine' && styles.mine,
                    ]}
                    numberOfLines={2}
                  >
                    {cooks}
                  </Text>
                ) : null}
              </Pressable>
              {(cooking === 'open' || mine) && (
                <PillButton
                  label={he.meals.cook}
                  accessibilityLabel={he.meals.cookLabel(meal.name)}
                  {...pressedState(mine)}
                  variant={mine ? 'solid' : 'soft'}
                  size="sm"
                  icon={mine ? <Check /> : undefined}
                  onPress={() => act(toggleCooking(meal, view.me))}
                  {...testId(`today-cook-${meal.id}`)}
                />
              )}
            </View>
          );
        })}
        {meals?.length === 0 && (
          <View style={styles.row}>
            <Text style={[styles.caption, styles.grow]}>{he.today.noMeal}</Text>
            <PillButton
              label={he.links.add}
              accessibilityLabel={he.meals.addLabel}
              variant="soft"
              size="sm"
              onPress={() =>
                router.push({
                  pathname: '/trips/[tripId]/meals/new',
                  params: { tripId, ...today.addTo },
                })
              }
              {...testId('today-add-meal')}
            />
          </View>
        )}
      </Card>
    </View>
  );
}

/** My ride, one target that shows and hides the rides card under this one. */
function RideRow({ ride, open, onPress }: { ride: TodayRide; open: boolean; onPress: () => void }) {
  const narrow = useWindowDimensions().width < 360;
  const { state, line, driver, second } = ride;
  const said = driver ? `${line} ${isolate(driver)}` : line;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={he.today.rideLabel([said, second].filter(Boolean).join('. '))}
      aria-expanded={open}
      onPress={onPress}
      style={({ pressed }) => [styles.row, pressed && styles.pressed]}
      {...testId('today-ride')}
    >
      {!narrow && <Icon name="car" size={20} color={colors.inkMuted} />}
      <View style={styles.grow}>
        {driver ? (
          <NameLine lead={line} leadStyle={styles.name} name={driver} />
        ) : (
          <Text style={styles.name} numberOfLines={1}>
            {line}
          </Text>
        )}
        {second && (
          <Text style={styles.caption} numberOfLines={2}>
            {second}
          </Text>
        )}
      </View>
      {state === 'none' && !open ? (
        // Looks like a small soft PillButton; the row around it is what's pressed.
        <View style={styles.choose}>
          <Text style={styles.chooseText}>{he.rides.choose}</Text>
        </View>
      ) : (
        <View style={open && styles.chevronOpen}>
          <Icon name="chevronDown" size={20} color={colors.inkMuted} />
        </View>
      )}
    </Pressable>
  );
}

/** A name after a word or two, on one line: apart, so an English one too is cut at its end. */
function NameLine({ lead, leadStyle, name }: { lead: string; leadStyle: TextStyle; name: string }) {
  return (
    <View style={styles.nameLine}>
      <Text style={[leadStyle, styles.lead]}>{lead}</Text>
      <Text style={[styles.name, styles.cut, startsLtr(name) && styles.ltr]} numberOfLines={1}>
        {name}
      </Text>
    </View>
  );
}

/** Fades in what a tap brought up; at once with reduced motion. */
export function FadeIn({ children }: { children: ReactNode }) {
  const reduced = useReducedMotion();
  const [opacity] = useState(() => new Animated.Value(reduced ? 1 : 0));
  useEffect(() => {
    const fade = Animated.timing(opacity, {
      toValue: 1,
      duration: reduced ? 0 : motion.base,
      useNativeDriver: Platform.OS !== 'web',
    });
    fade.start();
    return () => fade.stop();
  }, [opacity, reduced]);
  return <Animated.View style={{ opacity }}>{children}</Animated.View>;
}

const styles = StyleSheet.create({
  card: { padding: 0, overflow: 'hidden', paddingBottom: space[2] },
  // The one warm fill on the screen: "we're out", not another form.
  band: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space[2],
    minHeight: space.touch,
    paddingHorizontal: space[4],
    backgroundColor: colors.illustration.sky,
  },
  title: { ...type.itemTitle, color: colors.ink, flex: 1 },
  menu: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space[1],
    minHeight: space.touch,
    minWidth: space.touch,
  },
  menuText: { ...type.buttonSm, color: colors.ink },
  pressed: { opacity: 0.75 },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space[2],
    minHeight: space.touch,
    paddingHorizontal: space[4],
  },
  grow: { flex: 1, minWidth: 0 },
  meal: { flex: 1, minWidth: 0, minHeight: space.touch, justifyContent: 'center' },
  name: { ...type.itemTitle, color: colors.ink },
  caption: { ...type.caption, color: colors.inkMuted },
  nameLine: { flexDirection: 'row', alignItems: 'baseline', gap: space[1] },
  lead: { flexShrink: 0 },
  cut: { flexShrink: 1, minWidth: 0 },
  ltr: { writingDirection: 'ltr' },
  // As on the line at a glance: ink for what's missing, orange for what's mine.
  ask: { fontFamily: type.itemTitle.fontFamily, color: colors.ink },
  mine: { fontFamily: type.itemTitle.fontFamily, color: colors.brandStrong },
  // Lower than a button, as the row is the target: it stays clear of the pill in the next row.
  choose: {
    minHeight: 36,
    paddingHorizontal: space[4],
    borderRadius: radius.pill,
    backgroundColor: colors.primaryTint,
    justifyContent: 'center',
  },
  chooseText: { ...type.buttonSm, color: colors.primaryStrong },
  chevronOpen: { transform: [{ rotate: '180deg' }] },
});
