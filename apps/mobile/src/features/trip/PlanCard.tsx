import type { ReactNode } from 'react';
import { Platform, Pressable, StyleSheet, Text, useWindowDimensions, View } from 'react-native';

import { Icon } from '@/components/Icon';
import { Group, Row } from '@/components/Rows';
import { PillButton } from '@/components/PillButton';
import { andMore, fitNames, he, missingCount, missingNames, peopleNames } from '@/i18n/he';
import { rtl } from '@/lib/bidi';
import { weekday } from '@/lib/dates';
import { open } from '@/lib/open';
import { shareToWhatsApp } from '@/lib/shareToWhatsApp';
import { testId } from '@/lib/testId';
import { useToday } from '@/lib/useToday';
import type { TripData, TripMember } from '@/state/types';
import { colors, radius, space, type } from '@/theme';
import { useBreakpoint } from '@/theme/breakpoint';

import { toAvatar, type TripView } from './derive';
import { partsText } from './partsText';
import type { ListTarget, Plan, PlanLists } from './plan';
import { CoveredFaces, PillLook, RideRow, rowStyles } from './PlanRows';
import { ShareMissing } from './ShareMissing';
import { everyonesPart } from './split';
import type { ThingRow } from './tomorrow';
import { TomorrowThings } from './TomorrowThings';
import { MoneyRow } from './MoneyRow';
import { cooksLine } from './mealText';
import { nextMeal } from './nextSteps';
import type { MoneyPart } from './parts';
import { MeetupRow, StayRow } from './TripLinks';
import { NextSteps } from './NextSteps';

/**
 * Before the trip's days: where we meet, what's missing, who I ride with and what we eat. The
 * evening before it says so, and lists what I still have to pack or buy.
 */
export function PlanCard({
  data,
  view,
  plan,
  settled,
  ridesOpen,
  onRide,
  onMeetup,
  onStay,
  onTick,
  onOpenList,
  rides,
  onOpenMoney,
  aside,
}: {
  data: TripData;
  view: TripView;
  plan: Plan;
  /** Covered, and with others to show: their faces under the lists row. */
  settled: boolean;
  ridesOpen: boolean;
  onRide: () => void;
  onMeetup: () => void;
  onStay: () => void;
  /** Ticks or unticks something of mine, the evening before. */
  onTick: (row: ThingRow) => void;
  onOpenList: (target: ListTarget) => void;
  /** Who rides with whom, once it's opened: right under what opened it. */
  rides?: ReactNode;
  onOpenMoney: (part: MoneyPart) => void;
  /** In two columns: what leads, and the meals and money beside it. */
  aside?: 'lead' | 'rest';
}) {
  const narrow = useWindowDimensions().width < 360;
  const tripId = data.trip.id;
  const { eve, send, things, place, stay, organizer, lists, ride, meals } = plan;
  // Only on the web: natively, a labelled parent would swallow the rows' buttons.
  const group =
    Platform.OS === 'web' ? ({ role: 'group', 'aria-label': he.plan.label } as object) : {};

  const first = nextMeal(data.meals, data.trip.startsOn);
  const missing = lists?.state === 'missing';
  // Only before the evening before: then a seat is one of the things to settle tonight.
  const gap = !!ride?.choose;
  const mineNames = missingNames(
    fitNames(
      view.glance.mine.map((i) => i.name),
      narrow ? 20 : 30,
    ),
    view.glance.mine.length,
  );
  const listsRow = lists && (
    // Side by side: a button inside another can't be reached by screen readers.
    <View style={styles.pair}>
      <ListsRow
        lists={lists}
        faces={settled ? view.active : undefined}
        narrow={narrow}
        onPress={() => onOpenList(lists.open)}
      />
      {eve && lists.mine && (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={he.hero.openMine(he.status.mineQty(lists.mine.count))}
          onPress={() => onOpenList(lists.mine!.open)}
          style={({ pressed }) => [styles.mineTarget, pressed && rowStyles.pressed]}
          {...testId('trip-hero-mine')}
        >
          <Text style={styles.mine}>{he.status.mineQty(lists.mine.count)}</Text>
        </Pressable>
      )}
      {lists.share && <ShareMissing data={data} view={view} />}
    </View>
  );
  const rideRow = ride && (
    <View style={ride.noCars ? styles.pair : undefined}>
      <View style={ride.noCars && rowStyles.grow}>
        <RideRow
          ride={ride}
          id="plan-ride"
          choose={ride.choose}
          open={ride.expands ? ridesOpen : undefined}
          beside={ride.noCars}
          label={ride.noCars ? `${he.rides.title} ${he.rides.empty}` : undefined}
          onPress={onRide}
        />
      </View>
      {ride.noCars && (
        <PillButton
          label={he.rides.offer}
          variant="pill"
          onPress={() => open({ pathname: '/trips/[tripId]/car', params: { tripId } })}
          {...testId('rides-offer')}
        />
      )}
    </View>
  );

  const rest = (
    <>
      {meals && first ? (
        <Row
          start={<Icon name="utensils" color={colors.inkMuted} />}
          title={he.next.meal(weekday(first.day), first.slot, first.name)}
          caption={cooksLine(first, view)}
          link
          onPress={() => open({ pathname: '/trips/[tripId]/meals', params: { tripId } })}
          id="meals-card"
        />
      ) : (
        meals && (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={[
              he.meals.title,
              meals.status,
              meals.mine > 0 && `· ${he.status.mineQty(meals.mine)}`,
            ]
              .filter(Boolean)
              .join(' ')}
            onPress={() => open({ pathname: '/trips/[tripId]/meals', params: { tripId } })}
            style={({ pressed }) => [rowStyles.row, pressed && rowStyles.pressed]}
            {...testId('meals-card')}
          >
            {!narrow && <Icon name="utensils" color={colors.inkMuted} />}
            <View style={rowStyles.grow}>
              <Text style={rowStyles.name}>{he.meals.title}</Text>
              <View style={styles.wrap}>
                <Text style={rowStyles.caption} {...testId('meals-status')}>
                  {/* The dot ends this text, so it never opens a line where the count wraps. */}
                  {meals.mine > 0 ? `${meals.status} ·` : meals.status}
                </Text>
                {meals.mine > 0 && (
                  <Text style={[rowStyles.caption, styles.mineCaption]}>
                    {he.status.mineQty(meals.mine)}
                  </Text>
                )}
              </View>
            </View>
            {meals.empty ? (
              <PillLook label={he.meals.plan} />
            ) : (
              <Icon name="chevronEnd" size={16} color={colors.inkMuted} />
            )}
          </Pressable>
        )
      )}
      <MoneyRow data={data} view={view} onOpenMoney={onOpenMoney} />
    </>
  );

  if (aside === 'rest') return <View style={styles.card}>{rest}</View>;
  return (
    <View {...group} {...testId('plan-card')}>
      <Group
        title={eve ? he.tomorrow.title : undefined}
        titleId="plan-tomorrow"
        action={eve && send && <SendTomorrow data={data} view={view} />}
        style={styles.card}
      >
        {place === 'set' && (
          <MeetupRow bare showHour trip={data.trip} organizer={organizer} onOpen={onMeetup} />
        )}
        {place === 'add' && (
          <View style={rowStyles.row}>
            {!narrow && <Icon name="pin" color={colors.inkMuted} />}
            <Text style={[rowStyles.name, rowStyles.grow]}>{he.plan.place}</Text>
            <PillButton
              label={he.links.add}
              accessibilityLabel={he.links.addMeetup}
              variant="pill"
              onPress={() => open({ pathname: '/trips/[tripId]/meetup', params: { tripId } })}
              {...testId('trip-bar-add-meetup')}
            />
          </View>
        )}
        {stay && <StayRow {...stay} onOpen={onStay} />}
        {/* The evening before, who I ride with and what's mine come before what's missing. */}
        {!eve && (gap || missing) && (
          <NextSteps
            data={data}
            view={view}
            ride={gap ? ride : undefined}
            ridesOpen={ridesOpen}
            onRide={onRide}
            missing={missing}
            onMissing={() => onOpenList(lists!.open)}
          />
        )}
        {!eve && gap && ridesOpen && rides}
        {!eve && !missing && listsRow}
        {!eve && lists?.mine && (
          <Row
            start={<Icon name="bag" color={colors.inkMuted} />}
            title={he.list.headline.mine(lists.mine.count)}
            caption={mineNames}
            link
            onPress={() => onOpenList(lists.mine!.open)}
            id="trip-hero-mine"
          />
        )}
        {(eve || !gap) && rideRow}
        {(eve || !gap) && ridesOpen && rides}
        {things && (
          <TomorrowThings
            tripId={tripId}
            things={things}
            onToggle={onTick}
            onOpenList={onOpenList}
          />
        )}
        {eve && listsRow}
        {!aside && rest}
      </Group>
    </View>
  );
}

/** Sends the group the plan for tomorrow, for those who never open the app. */
function SendTomorrow({ data, view }: { data: TripData; view: TripView }) {
  const day = useToday();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={he.share.tomorrow.button}
      onPress={() => void shareToWhatsApp(partsText(data, view, everyonesPart(data), day))}
      style={({ pressed }) => [rowStyles.bandLink, pressed && rowStyles.pressed]}
      {...testId('tomorrow-share')}
    >
      <Icon name="share" size={18} color={colors.ink} />
      <Text style={rowStyles.bandLinkText}>{he.covered.toGroup}</Text>
    </Pressable>
  );
}

/** How the lists stand, with the first missing names of the one that misses more. */
function ListsRow({
  lists,
  faces,
  narrow,
  onPress,
}: {
  lists: PlanLists;
  /** Everyone, once it's all covered. */
  faces: TripMember[] | undefined;
  narrow: boolean;
  onPress: () => void;
}) {
  const panel = useBreakpoint() === 'desktop';
  const { state, missing, list, names, labelled } = lists;
  const shown = fitNames(names, narrow || panel || labelled ? 12 : 18);
  const more = names.length - shown.length;
  const said = missingNames(shown, names.length);
  const count = missingCount(missing);
  const line =
    state === 'missing'
      ? count
      : state === 'empty'
        ? he.home.noItems
        : state === 'personal'
          ? he.trip.onlyPersonal
          : he.trip.allCovered;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={
        state === 'missing'
          ? `${he.hero.openMissing(count)}. ${labelled ? he.hero.missingIn[list](said) : said}`
          : state === 'empty'
            ? `${line}. ${he.plan.addItems}`
            : faces
              ? he.covered.said(peopleNames(faces.map((m) => m.displayName)))
              : line
      }
      onPress={onPress}
      style={({ pressed }) => [styles.lists, pressed && rowStyles.pressed]}
      {...testId(state === 'missing' ? 'trip-hero-missing' : 'plan-lists')}
    >
      {!narrow && <Icon name="bag" color={colors.inkMuted} />}
      <View style={rowStyles.grow}>
        <Text style={rowStyles.name}>{line}</Text>
        {faces && <CoveredFaces people={faces.map(toAvatar)} />}
        {state === 'empty' && <Text style={rowStyles.caption}>{he.plan.addItems}</Text>}
        {state === 'missing' && (
          <View style={rowStyles.nameLine}>
            {labelled && !narrow && (
              <Text style={[rowStyles.caption, rowStyles.lead]}>{he.hero.list[list]}</Text>
            )}
            <Text style={[rowStyles.caption, rowStyles.cut]} numberOfLines={1}>
              {/* One name keeps its own direction, so an English one is cut at its end. */}
              {shown.length === 1 ? rtl(shown[0]!) : missingNames(shown, shown.length)}
            </Text>
            {/* Apart from the names, so a long one is cut and the count never is. */}
            {more > 0 && <Text style={[rowStyles.caption, rowStyles.lead]}>{andMore(more)}</Text>}
          </View>
        )}
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  card: { paddingHorizontal: space[2] },
  // A row and what's beside it.
  pair: { flexDirection: 'row', alignItems: 'center', gap: space[2] },
  lists: {
    flex: 1,
    minWidth: 0,
    flexDirection: 'row',
    alignItems: 'center',
    gap: space[3],
    minHeight: 58,
  },
  mineTarget: {
    minWidth: space.touch,
    minHeight: space.touch,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: radius.input,
  },
  mine: { ...type.row, color: colors.brandStrong },
  mineCaption: { fontFamily: type.row.fontFamily, color: colors.brandStrong },
  wrap: { flexDirection: 'row', flexWrap: 'wrap', columnGap: space[1] },
});
