import { router } from 'expo-router';
import { Platform, Pressable, StyleSheet, Text, useWindowDimensions, View } from 'react-native';

import { Icon } from '@/components/Icon';
import { Card } from '@/components/ListGroup';
import { PillButton } from '@/components/PillButton';
import { andMore, fitNames, he, missingCount, missingNames, peopleNames } from '@/i18n/he';
import { rtl } from '@/lib/bidi';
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
import { MeetupRow, StayRow } from './TripLinks';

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
}) {
  const narrow = useWindowDimensions().width < 360;
  const tripId = data.trip.id;
  const { eve, send, things, place, stay, organizer, lists, ride, meals } = plan;
  // Only on the web: natively, a labelled parent would swallow the rows' buttons.
  const group =
    Platform.OS === 'web' ? ({ role: 'group', 'aria-label': he.plan.label } as object) : {};

  const listsRow = lists && (
    // Side by side: a button inside another can't be reached by screen readers.
    <View style={styles.pair}>
      <ListsRow
        lists={lists}
        faces={settled ? view.active : undefined}
        narrow={narrow}
        onPress={() => onOpenList(lists.open)}
      />
      {lists.mine && (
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
          variant="soft"
          size="sm"
          onPress={() => router.push({ pathname: '/trips/[tripId]/car', params: { tripId } })}
          {...testId('rides-offer')}
        />
      )}
    </View>
  );

  return (
    <View {...group} {...testId('plan-card')}>
      <Card gap={space[2]} style={[styles.card, eve && styles.eve]}>
        {eve && (
          <View style={rowStyles.band}>
            <Text
              style={rowStyles.bandTitle}
              accessibilityRole="header"
              {...testId('plan-tomorrow')}
            >
              {he.tomorrow.title}
            </Text>
            {send && <SendTomorrow data={data} view={view} />}
          </View>
        )}
        {place === 'set' && (
          <MeetupRow bare showHour trip={data.trip} organizer={organizer} onOpen={onMeetup} />
        )}
        {place === 'add' && (
          <View style={rowStyles.row}>
            {!narrow && <Icon name="pin" size={20} color={colors.inkMuted} />}
            <Text style={[rowStyles.name, rowStyles.grow]}>{he.plan.place}</Text>
            <PillButton
              label={he.links.add}
              accessibilityLabel={he.links.addMeetup}
              variant="soft"
              size="sm"
              onPress={() =>
                router.push({ pathname: '/trips/[tripId]/meetup', params: { tripId } })
              }
              {...testId('trip-bar-add-meetup')}
            />
          </View>
        )}
        {stay && <StayRow {...stay} onOpen={onStay} />}
        {/* The evening before, who I ride with and what's mine come before what's missing. */}
        {!eve && listsRow}
        {rideRow}
        {things && (
          <TomorrowThings
            tripId={tripId}
            things={things}
            onToggle={onTick}
            onOpenList={onOpenList}
          />
        )}
        {eve && listsRow}
        {meals && (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={[
              he.meals.title,
              meals.status,
              meals.mine > 0 && `· ${he.status.mineQty(meals.mine)}`,
            ]
              .filter(Boolean)
              .join(' ')}
            onPress={() => router.push({ pathname: '/trips/[tripId]/meals', params: { tripId } })}
            style={({ pressed }) => [rowStyles.row, pressed && rowStyles.pressed]}
            {...testId('meals-card')}
          >
            {!narrow && <Icon name="utensils" size={20} color={colors.inkMuted} />}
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
        )}
      </Card>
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
      {!narrow && <Icon name="bag" size={20} color={colors.inkMuted} />}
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
  card: { padding: 0, paddingVertical: space[2] },
  // The band fills the card's top.
  eve: { paddingTop: 0, overflow: 'hidden' },
  // A row and what's beside it: the row brings its own side at the start.
  pair: { flexDirection: 'row', alignItems: 'center', gap: space[2], paddingEnd: space[4] },
  lists: {
    flex: 1,
    minWidth: 0,
    flexDirection: 'row',
    alignItems: 'center',
    gap: space[2],
    minHeight: space.touch,
    paddingStart: space[4],
  },
  mineTarget: {
    minWidth: space.touch,
    minHeight: space.touch,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: radius.input,
  },
  mine: { ...type.itemTitle, color: colors.brandStrong },
  mineCaption: { fontFamily: type.itemTitle.fontFamily, color: colors.brandStrong },
  wrap: { flexDirection: 'row', flexWrap: 'wrap', columnGap: space[1] },
});
