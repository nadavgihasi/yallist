import { router } from 'expo-router';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { Icon } from '@/components/Icon';
import { Card } from '@/components/ListGroup';
import { PillButton } from '@/components/PillButton';
import { andMore, he, peopleNames } from '@/i18n/he';
import { isolate, startsLtr } from '@/lib/bidi';
import { testId } from '@/lib/testId';
import { useTripAction } from '@/state/trips';
import type { TripData } from '@/state/types';
import { colors, space, type } from '@/theme';

import type { TripView } from './derive';
import { Check, pressedState, toggleCooking } from './MealRow';
import { NameLine, RideRow, rowStyles } from './PlanRows';
import type { Today } from './today';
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
              style={({ pressed }) => [styles.menu, pressed && rowStyles.pressed]}
              {...testId('today-menu')}
            >
              <Text style={styles.menuText}>{he.meals.open}</Text>
              <Icon name="chevronEnd" size={16} color={colors.ink} />
            </Pressable>
          )}
        </View>
        {today.meetup && (
          <MeetupRow
            bare
            showHour={today.showHour}
            trip={data.trip}
            organizer={view.memberById.get(view.me)?.role === 'organizer'}
            onOpen={onMeetup}
          />
        )}
        {ride && (
          <RideRow
            ride={ride}
            id="today-ride"
            choose={ride.state === 'none'}
            open={ridesOpen}
            onPress={onRide}
          />
        )}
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
            <View key={meal.id} style={rowStyles.row}>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={[`${slot}, ${isolate(meal.name)}`, cooks]
                  .filter(Boolean)
                  .join('. ')}
                onPress={openMenu}
                style={({ pressed }) => [styles.meal, pressed && rowStyles.pressed]}
                {...testId(`today-meal-${meal.id}`)}
              >
                <NameLine lead={`${slot} ·`} leadStyle={rowStyles.caption} name={meal.name} />
                {cooks !== undefined && apart ? (
                  <View style={rowStyles.nameLine}>
                    {mine && (
                      <Text style={[rowStyles.caption, styles.mine, rowStyles.lead]}>
                        {he.today.mineAnd}
                      </Text>
                    )}
                    <Text
                      style={[
                        rowStyles.caption,
                        mine && styles.mine,
                        rowStyles.cut,
                        startsLtr(cookNames[0]!) && rowStyles.ltr,
                      ]}
                      numberOfLines={1}
                    >
                      {cookNames[0]}
                    </Text>
                    {others.length > 1 && (
                      <Text style={[rowStyles.caption, mine && styles.mine, rowStyles.lead]}>
                        {andMore(others.length - 1)}
                      </Text>
                    )}
                  </View>
                ) : cooks !== undefined ? (
                  <Text
                    style={[
                      rowStyles.caption,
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
          <View style={rowStyles.row}>
            <Text style={[rowStyles.caption, rowStyles.grow]}>{he.today.noMeal}</Text>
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
  meal: { flex: 1, minWidth: 0, minHeight: space.touch, justifyContent: 'center' },
  // As on the line at a glance: ink for what's missing, orange for what's mine.
  ask: { fontFamily: type.itemTitle.fontFamily, color: colors.ink },
  mine: { fontFamily: type.itemTitle.fontFamily, color: colors.brandStrong },
});
