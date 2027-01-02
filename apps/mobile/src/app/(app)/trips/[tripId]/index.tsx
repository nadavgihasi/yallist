import { router, useFocusEffect, useLocalSearchParams } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type ComponentRef,
  type ReactNode,
} from 'react';
import { StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import Animated, {
  useAnimatedReaction,
  useAnimatedScrollHandler,
  useSharedValue,
} from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { scheduleOnRN } from 'react-native-worklets';

import { ActionBar } from '@/components/ActionBar';
import { AvatarStack } from '@/components/Avatar';
import { COVERS } from '@/components/coverScenes';
import { StateScreen } from '@/components/EmptyState';
import { Icon } from '@/components/Icon';
import { NavBar, NavRail } from '@/components/NavBar';
import { PillButton } from '@/components/PillButton';
import { Evening } from '@/components/scene/Evening';
import { PANEL_NAME_TOP } from '@/components/scene/geometry';
import { Strip } from '@/components/scene/Strip';
import { Skeleton } from '@/components/Skeleton';
import type { CompanionsPlace } from '@/features/trip/CompanionsRow';
import { CoveredPostcard } from '@/features/trip/CoveredPostcard';
import { deriveTrip, toAvatar } from '@/features/trip/derive';
import { JoinedPrompt } from '@/features/trip/JoinedPrompt';
import { ListPlace } from '@/features/trip/ListPlace';
import { coveredShare, whereIs } from '@/features/trip/listView';
import { MoneyTab } from '@/features/trip/MoneyTab';
import type { MoneyPart } from '@/features/trip/parts';
import { PeopleTab } from '@/features/trip/PeopleTab';
import { cardInView, POSTCARD_HEIGHT } from '@/features/trip/pin';
import {
  listOf,
  listParams,
  paramsFor,
  placeOf,
  type ListSegment,
  type PlaceId,
} from '@/features/trip/place';
import { derivePlan, mineTarget, missingTarget, type ListTarget } from '@/features/trip/plan';
import { FadeIn } from '@/features/trip/PlanRows';
import { NextSteps } from '@/features/trip/NextSteps';
import { PlanCard } from '@/features/trip/PlanCard';
import { ReadinessHero } from '@/features/trip/ReadinessHero';
import { deriveRecap } from '@/features/trip/recap';
import { RecapCard } from '@/features/trip/RecapCard';
import {
  clearReveal,
  MEETUP_KEY,
  pendingReveal,
  revealOffset,
  revealTarget,
  STAY_KEY,
  type PlaceKey,
} from '@/features/trip/reveal';
import { RevealProvider, type ViewNode } from '@/features/trip/RevealTarget';
import { canSetCompanions, deriveRides, welcome } from '@/features/trip/rides';
import { RidesCard } from '@/features/trip/RidesCard';
import { deriveToday } from '@/features/trip/today';
import { TodayCard } from '@/features/trip/TodayCard';
import { Walk } from '@/features/trip/Walk';
import { useCovered } from '@/features/trip/useCovered';
import { useTomorrow } from '@/features/trip/useTomorrow';
import { TripHeader, useHeaderSize, type HeaderAction } from '@/features/trip/TripHeader';
import { TripPanel } from '@/features/trip/TripPanel';
import { AlbumPill, MeetupRow } from '@/features/trip/TripLinks';
import { Tap } from '@/components/Tap';
import { he, headcount, missingCount, peopleNames } from '@/i18n/he';
import { countdown } from '@/lib/dates';
import { statusOf } from '@/lib/api';
import { pickedToSay } from '@/lib/joinPicks';
import { movedOn, open } from '@/lib/open';
import { testId } from '@/lib/testId';
import { useDismissed } from '@/lib/useDismissed';
import { useReducedMotion } from '@/lib/useReducedMotion';
import { useDayAndHour } from '@/lib/useToday';
import { checkConnection } from '@/state/connection';
import { useMe } from '@/state/store';
import { useLeaveTrip, useTripQuery, useTripUpdates } from '@/state/trips';
import { colors, layout, size, space, type } from '@/theme';
import { usePanelWidth } from '@/theme/breakpoint';

/** How long a row just added stays marked after the page scrolls to it. */
const FLASH_MS = 2400;

export default function TripScreen() {
  const params = useLocalSearchParams<{
    tripId: string;
    tab?: string;
    /** The view inside the tab (`features/trip/parts.ts`): `mine`, `settle`. */
    part?: string;
    itemId?: string;
    list?: string;
    categoryId?: string;
    /** Set by the join page: we just got in, so ask once who comes along and what we'll bring. */
    joined?: string;
    /** Beside `joined`: what became of the things ticked on the join page (lib/joinPicks.ts). */
    picked?: string;
    /** Set after going again: the invite sheet opens over the new trip, once. */
    offer?: string;
  }>();
  const { tripId, itemId, list: sheetList, categoryId, offer } = params;
  const query = useTripQuery(tripId);
  useTripUpdates(tripId, query.isSuccess);
  const data = query.data;
  const me = useMe();
  const insets = useSafeAreaInsets();
  const { width: windowWidth } = useWindowDimensions();
  // A phone's width where there is no room for the panel.
  const width = Math.min(windowWidth, layout.contentMax);
  // A wide window has the trip's picture and its places in a panel beside the page.
  const panel = usePanelWidth();
  const columns = panel !== undefined && windowWidth >= 1024;
  // Where we are lives in the URL (`features/trip/place.ts`), so reload and Back keep it.
  const { place, list: segment, money: moneyView } = placeOf(params);
  const clock = useDayAndHour();
  const now = clock.day;
  // Above the loading return: the covered hook runs on every render.
  const derived = data && deriveTrip(data, me.userId);
  const ended = !!data && countdown(data.trip.startsOn, data.trip.endsOn, now).phase === 'after';
  // Everything the group shares is taken: evening falls on the list. It comes and goes on the view
  // of what's missing, or on the way in: on the others the rows would move under the finger.
  const allTaken =
    !ended && !!derived && derived.glance.shared.length > 0 && derived.glance.missing.length === 0;
  const [evening, setEvening] = useState(place === 'list' && allTaken);
  const [wasPlace, setWasPlace] = useState(place);
  if (wasPlace !== place) setWasPlace(place);
  const dusk =
    place === 'list' && (segment === 'missing' || wasPlace !== place ? allTaken : evening);
  if (dusk !== evening) setEvening(dusk);
  const phoneHeader = useHeaderSize(place, width, insets.top, dusk);
  const header = panel ? { min: 0, max: PANEL_NAME_TOP + insets.top } : phoneHeader;
  // The bar comes back to the list's last view.
  const [lastSegment, setLastSegment] = useState<ListSegment>(
    place === 'list' ? segment : 'missing',
  );
  if (place === 'list' && lastSegment !== segment) setLastSegment(segment);
  const openSegment = (next: ListSegment) => router.setParams(listParams(next));
  // Here, so the rides card stays open across tab switches.
  const [ridesOpen, setRidesOpen] = useState(false);
  // Which shops and categories show what is behind their line, here for the same reason.
  const [shownKeys, setShownKeys] = useState<ReadonlySet<string>>(new Set());
  const toggleKey = (key: string) =>
    setShownKeys((was) => {
      const next = new Set(was);
      if (!next.delete(key)) next.add(key);
      return next;
    });
  // The same count may show in two places: only the last one pressed reads its change out.
  const [spoken, setSpoken] = useState<CompanionsPlace>();
  // The welcome card after joining, here so it and the rides card change together.
  const [joinedDone, dismissJoined] = useDismissed(`joined/${tripId}`);
  const scrollRef = useRef<ComponentRef<typeof Animated.ScrollView>>(null);
  const contentRef = useRef<ViewNode>(null);
  // The header follows it without a render; React hears only when the scene is out of view, and
  // when the covered postcard would be seen whole.
  const scrollY = useSharedValue(0);
  const onScroll = useAnimatedScrollHandler((e) => {
    scrollY.set(e.contentOffset.y);
  });
  const [collapsed, setCollapsed] = useState(false);
  const way = panel ? 0 : header.max - header.min;
  useAnimatedReaction(
    () => way > 0 && scrollY.get() >= way - 1,
    (is, was) => {
      if (is !== was) scheduleOnRN(setCollapsed, is);
    },
    [way],
  );
  const [viewport, setViewport] = useState(0);
  const [cardFits, setCardFits] = useState(false);
  const slotRef = useRef<ViewNode>(null);
  const slotY = useSharedValue<number | undefined>(undefined);
  const coveredTop = header.min;
  useAnimatedReaction(
    () => cardInView({ top: slotY.get(), scrollY: scrollY.get(), viewport, coveredTop }),
    (is, was) => {
      if (is !== was) scheduleOnRN(setCardFits, is);
    },
    [viewport, coveredTop],
  );
  // Where each place was left, to come back to.
  const left = useRef<Partial<Record<PlaceId, number>>>({});
  const lastPlace = useRef(place);
  const goTo = (next: PlaceId) => {
    // The open place again: back to its top.
    if (next === place) {
      scrollRef.current?.scrollTo({ y: 0, animated: !reduced });
      return;
    }
    movedOn();
    router.setParams(next === 'list' ? listParams(lastSegment) : paramsFor(next));
  };
  const reduced = useReducedMotion();
  // Where each row is that a sheet may ask to show (`features/trip/reveal.ts`), and which flashes.
  const targets = useRef(new Map<string, ViewNode>()).current;
  const register = useCallback(
    (key: string, node: ViewNode | null) =>
      void (node ? targets.set(key, node) : targets.delete(key)),
    [targets],
  );
  const [flashing, setFlashing] = useState<string>();
  const reveals = useMemo(() => ({ register, flashing }), [register, flashing]);
  // After every render: a card that appears above it moves the slot while the page keeps its size.
  useEffect(() => {
    const slot = slotRef.current;
    if (!slot || !contentRef.current) return slotY.set(undefined);
    slot.measureLayout(contentRef.current, (_x, y) => slotY.set(y));
  });
  // Before paint, so the last place's offset never shows; a row to reveal scrolls after this.
  useLayoutEffect(() => {
    const was = lastPlace.current;
    lastPlace.current = place;
    if (was === place) return;
    left.current[was] = scrollY.get();
    const y = left.current[place] ?? 0;
    scrollRef.current?.scrollTo({ y, animated: false });
    scrollY.set(y);
  }, [place, scrollY]);
  /** Scrolls to `node`, measured on the page now, so after whatever just changed above it. */
  const scrollToNode = (node: ViewNode, offset: (y: number, height: number) => number) => {
    if (!contentRef.current) return;
    node.measureLayout(contentRef.current, (_x, y, _w, height) =>
      scrollRef.current?.scrollTo({ y: offset(y, height), animated: !reduced }),
    );
  };
  // Only on top: a sheet over this screen shows its row once it closes. Not until the effect says
  // so, as opening a sheet's URL mounts this screen already covered.
  const [focused, setFocused] = useState(false);
  useFocusEffect(
    useCallback(() => {
      setFocused(true);
      return () => setFocused(false);
    }, []),
  );
  // A sheet added something: open its place (on a view that shows it), then scroll to it. The
  // request comes from outside React (`requestReveal`), so it's taken here, once we're on top.
  /* eslint-disable react-hooks/set-state-in-effect */
  useEffect(() => {
    if (!focused || !data) return;
    const reveal = pendingReveal(tripId);
    const target = reveal && revealTarget(reveal, data);
    // A meal shows on its own page.
    if (!target || target.tab === 'meals') return;
    clearReveal();
    const item = data.items.find((i) => i.id === target.itemId);
    if (target.tab === 'money') {
      if (place !== 'money' || moneyView !== 'expenses') router.setParams(paramsFor('money'));
    } else if (item) {
      const { segment: to, behind } = whereIs(
        item,
        place === 'list' ? segment : undefined,
        data,
        me.userId,
      );
      if (place !== 'list' || segment !== to) router.setParams(listParams(to));
      if (behind) setShownKeys((was) => new Set(was).add(behind));
    }
    setFlashing(target.key);
    // The place is read, not watched: changing them shouldn't show the row again.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [focused, data, tripId, me.userId]);
  /* eslint-enable react-hooks/set-state-in-effect */
  // Once its row is on the page (another place renders it), scroll it to the middle of the view.
  useEffect(() => {
    if (!flashing) return;
    let tries = 0;
    let frame = 0;
    const go = () => {
      const node = targets.get(flashing);
      if (!node) {
        if (tries++ < 30) frame = requestAnimationFrame(go);
        return;
      }
      scrollToNode(node, (y, height) =>
        revealOffset({
          rowY: y,
          rowHeight: height,
          viewport,
          coveredTop,
        }),
      );
    };
    frame = requestAnimationFrame(go);
    const done = setTimeout(() => setFlashing(undefined), FLASH_MS);
    return () => {
      cancelAnimationFrame(frame);
      clearTimeout(done);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [flashing]);
  // After the trip there's no one to ask who's coming and what they'll bring.
  const joined = !ended && !!params.joined;
  const picked = joined ? pickedToSay(params.picked, derived?.glance.mine.length ?? 0) : undefined;
  // The toast's button: a request, so under a sheet it waits and after leaving it does nothing.
  const [wantCard, setWantCard] = useState(false);
  const tomorrow = useTomorrow(tripId);
  const covered = useCovered({
    tripId,
    me: me.userId,
    counts: derived && {
      shared: derived.glance.shared.length,
      missing: derived.glance.missing.length,
      members: derived.active.length,
    },
    ended,
    welcoming: joined && (joinedDone !== true || !!picked),
    // The saved copy may be behind the API: only its answer counts.
    answered: query.isFetchedAfterMount && !query.isFetching && !query.isError,
    focused,
    inView: place === 'trip' && cardFits,
    onSee: () => setWantCard(true),
  });
  // To the postcard's place on the trip, where being in view starts it.
  useEffect(() => {
    if (!wantCard || !focused) return;
    if (place !== 'trip') {
      left.current.trip = 0;
      goTo('trip');
      return;
    }
    const frame = requestAnimationFrame(() => {
      setWantCard(false);
      if (!slotRef.current) return;
      scrollToNode(slotRef.current, (y) =>
        revealOffset({
          rowY: y,
          rowHeight: POSTCARD_HEIGHT,
          viewport,
          coveredTop,
        }),
      );
    });
    return () => cancelAnimationFrame(frame);
    // Only the request and where we are: the rest is read once it's taken.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [wantCard, focused, place]);
  // Every "invite friends" button opens the invite sheet, which shows what will be sent.
  const invite = () => open({ pathname: '/trips/[tripId]/invite', params: { tripId } });
  // A sheet opened by URL hands its params to this screen underneath it. Clear them once this
  // screen is focused again: `router.setParams` targets the focused route, not necessarily this one.
  useFocusEffect(
    useCallback(() => {
      if (itemId || sheetList || categoryId) {
        router.setParams({ itemId: undefined, list: undefined, categoryId: undefined });
      }
    }, [itemId, sheetList, categoryId]),
  );

  useFocusEffect(
    useCallback(() => {
      if (!offer) return;
      // Cleared first, so closing the sheet or reloading doesn't bring it back.
      router.setParams({ offer: undefined });
      open({ pathname: '/trips/[tripId]/invite', params: { tripId } });
    }, [offer, tripId]),
  );

  // Open when it was deleted (its realtime event refetches it) or we were removed from it: home,
  // with a word on why, rather than a trip that no longer saves anything.
  const leave = useLeaveTrip(tripId);
  const gone = data !== undefined && statusOf(query.error) === 404;
  useEffect(() => {
    if (gone) leave(he.deleteTrip.gone);
  }, [gone, leave]);

  const home = { label: he.states.toTrips, onPress: () => router.replace('/') };
  if (!data || !derived) {
    // Paused with nothing to show: no signal, not a load that is on its way.
    if (query.isPending && query.fetchStatus !== 'paused') {
      return <TripSkeleton width={width} inset={insets.top} panel={panel} />;
    }
    // Not a member (or no such trip) is a 4xx; anything else may pass.
    return (statusOf(query.error) ?? 500) < 500 ? (
      <StateScreen spot="signpost" {...he.states.notFound} actions={[home]} />
    ) : (
      <StateScreen
        spot="noSignal"
        {...he.states.offline}
        actions={[
          {
            label: he.errors.retry,
            onPress: () => {
              void checkConnection();
              void query.refetch();
            },
          },
          home,
        ]}
      />
    );
  }

  const view = derived;
  const rides = deriveRides(data, view, me.userId);
  const { trip } = data;
  const organizer = view.memberById.get(me.userId)?.role === 'organizer';
  const canSet = canSetCompanions(rides, ended);
  const shown = welcome(joined, joinedDone, view.glance.missing.length, canSet, !!picked);
  // On the trip's own days.
  const today = deriveToday(data, view, rides, clock);
  // Before the trip and on its days a ride row stands in for the rides card until tapped.
  const before = now < trip.startsOn;
  const people = headcount(view.activeIds.length, rides?.extra ?? 0);
  const ridesUnder = before || today?.ride !== undefined;
  const openPlace = (key: PlaceKey) => {
    goTo('people');
    // Cleared first, so tapping the place that was just shown scrolls to it again.
    setFlashing(undefined);
    requestAnimationFrame(() => setFlashing(key));
  };
  const missing = ended ? 0 : view.glance.missing.length;
  const places = [
    { id: 'trip' as const, label: he.trip.places.trip },
    {
      id: 'list' as const,
      label: he.trip.places.list,
      count: missing,
      spoken: missing > 0 ? `${he.trip.places.list}, ${missingCount(missing)}` : undefined,
    },
    { id: 'money' as const, label: he.trip.places.money },
    { id: 'people' as const, label: he.trip.places.people },
  ];
  // Until it's known whether the welcome card was put away, the lists row waits too.
  const welcoming = shown.card || (joined && joinedDone === undefined);
  const plan = derivePlan(data, view, rides, now, {
    hideLists: welcoming || covered.state === 'postcard',
    welcoming,
    ticks: tomorrow.ticks,
    control: shown.ridesControl,
  });
  const openList = ({ tab, part, filter }: ListTarget) => {
    left.current.list = 0;
    movedOn();
    openSegment(
      filter === 'missing' ? 'missing' : filter === 'mine' || part === 'mine' ? 'mine' : tab,
    );
  };

  const openMoney = (part: MoneyPart) => {
    left.current.money = 0;
    router.setParams({ tab: 'money', part });
  };

  const settled = covered.state === 'settled';
  const postcard = covered.state === 'postcard' && (
    <CoveredPostcard
      data={data}
      view={view}
      animate={covered.animate}
      onPlayed={covered.onPlayed}
    />
  );

  // Before the trip the plan card says all of this, and after it there's nothing left to take.
  const hero = !before && !ended && (
    // The postcard takes the hero's place for that one visit.
    <View ref={slotRef} collapsable={false} style={styles.hero}>
      {postcard ||
        (view.glance.missing.length > 0 ? (
          <NextSteps
            data={data}
            view={view}
            missing
            onMissing={() => openList(missingTarget('bring'))}
          />
        ) : (
          <ReadinessHero
            data={data}
            view={view}
            settled={settled}
            onMissing={(l) => openList(missingTarget(l))}
            onMine={() => openList(mineTarget(view))}
            onInvite={invite}
          />
        ))}
    </View>
  );

  const toggleRides = () => setRidesOpen((was) => !was);
  // Under the hero. With a ride row in a card: right under that card, once asked. After the trip only where a car's fuel may still be added, under the recap.
  const ridesShow = ended
    ? (rides?.myCar?.riders.length ?? 0) > 0
    : !ridesUnder || (ridesOpen && (!plan || plan.ride?.expands));
  const rideDetails = ridesShow && (
    <RidesCard
      data={data}
      view={view}
      rides={rides}
      me={me.userId}
      now={now}
      open={ridesOpen}
      onToggle={toggleRides}
      control={shown.ridesControl}
      live={spoken === 'rides-companions'}
      onCompanions={() => setSpoken('rides-companions')}
      brief={ridesUnder}
      offered={before}
    />
  );
  const ridesCard = ridesUnder && rideDetails ? <FadeIn>{rideDetails}</FadeIn> : rideDetails;

  const planPart = (aside?: 'lead' | 'rest') =>
    plan && (
      <PlanCard
        aside={aside}
        data={data}
        view={view}
        plan={plan}
        settled={settled}
        ridesOpen={ridesOpen}
        onRide={
          plan.ride?.expands
            ? toggleRides
            : () => open({ pathname: '/trips/[tripId]/car', params: { tripId } })
        }
        onMeetup={() => openPlace(MEETUP_KEY)}
        onStay={() => openPlace(STAY_KEY)}
        onTick={(row) => tomorrow.toggle(data, view, row)}
        onOpenList={openList}
        onOpenMoney={openMoney}
        rides={ridesUnder && ridesCard}
      />
    );
  const planCard = planPart(columns ? 'lead' : undefined);
  // Before the trip the postcard sits over the plan card, whose lists row it stands in for.
  const planSlot = before && (postcard || planCard) && (
    <View ref={slotRef} collapsable={false} style={styles.slot}>
      {postcard}
      {planCard}
    </View>
  );

  // On the trip's own days.
  const todayCard = today && (
    <TodayCard
      data={data}
      view={view}
      today={today}
      ridesOpen={ridesOpen}
      onRide={toggleRides}
      onMeetup={() => openPlace(MEETUP_KEY)}
      onStay={() => openPlace(STAY_KEY)}
    />
  );

  // Once it's over, in the plan and today cards' place.
  const recap = deriveRecap(data, view, rides, now);
  const recapCard = recap && (
    <>
      <RecapCard
        key={trip.id}
        data={data}
        view={view}
        recap={recap}
        onOpenList={openList}
        onOpenMoney={openMoney}
      />
      <View style={styles.again}>
        <PillButton
          label={he.again.button}
          accessibilityLabel={he.again.buttonLabel(trip.name)}
          variant="pill"
          size="lg"
          wide
          icon={<Icon name="calendar" size={20} color={colors.ink} />}
          onPress={() => open({ pathname: '/trips/new', params: { from: tripId } })}
          {...testId('trip-again')}
        />
      </View>
    </>
  );

  // Settling up with someone to settle with: the next step is recording a payment.
  const payNext =
    place === 'money' &&
    moneyView === 'settle' &&
    (view.activeIds.length > 1 || view.transfers.length > 0);
  const list = listOf(segment);
  // Nothing's added to the lists of a finished trip; expenses still are, as receipts turn up late.
  const bar: ReactNode =
    place === 'money' ? (
      <ActionBar
        label={payNext ? he.trip.fabShort.payment : he.trip.fabShort.money}
        accessibilityLabel={payNext ? he.trip.fab.payment : he.trip.fab.money}
        // White while my own sum waits: settling it comes first.
        look={
          view.transfers.some((t) => t.from === me.userId || t.to === me.userId) ? 'plain' : 'solid'
        }
        testID="trip-add"
        onPress={() =>
          open({
            pathname: payNext ? '/trips/[tripId]/payments/new' : '/trips/[tripId]/expenses/new',
            params: { tripId },
          })
        }
      />
    ) : place === 'list' && !ended ? (
      <ActionBar
        label={he.trip.addField}
        accessibilityLabel={he.trip.fab[list]}
        look="field"
        fill={columns}
        testID="trip-add"
        onPress={() =>
          open({
            pathname: '/trips/[tripId]/items/new',
            // From my own list, a new item starts as "everyone brings their own".
            params: { tripId, list, ...(segment === 'mine' && { kind: 'each' }) },
          })
        }
      />
    ) : null;

  const goBack = () => (router.canGoBack() ? router.back() : router.replace('/'));
  const dark = (dusk || (COVERS[trip.cover].dark && place === 'trip')) && !collapsed;

  const action: HeaderAction | undefined = ended
    ? undefined
    : { label: he.trip.invite, icon: 'userPlus', onPress: invite, testID: 'trip-invite' };

  return (
    <View style={[styles.screen, panel !== undefined && styles.wide]}>
      {dark && !panel && <StatusBar style="light" />}
      {panel !== undefined && (
        <TripPanel
          trip={trip}
          now={now}
          width={panel}
          onBack={goBack}
          action={action}
          evening={dusk}
          people={view.active.map(toAvatar)}
          rail={(rowHeight) => (
            <NavRail
              places={places}
              value={place}
              onChange={goTo}
              label={trip.name}
              rowHeight={rowHeight}
            />
          )}
        />
      )}
      <View style={panel ? styles.beside : [styles.column, { width }]}>
        <View style={styles.page}>
          <Animated.ScrollView
            ref={scrollRef}
            onLayout={(e) => setViewport(e.nativeEvent.layout.height)}
            onScroll={onScroll}
            scrollEventThrottle={16}
          >
            <View
              ref={contentRef}
              collapsable={false}
              style={[
                styles.content,
                panel !== undefined && styles.contentWide,
                columns && (place === 'trip' || place === 'list') && styles.contentTwo,
                { paddingTop: header.max + (panel ? 0 : space[2]) },
              ]}
            >
              {/* The list has a headline of its own. */}
              {panel !== undefined && place !== 'list' && (
                <Text style={styles.headline} accessibilityRole="header">
                  {place === 'trip' && before ? he.trip.beforeLeaving : he.trip.places[place]}
                </Text>
              )}
              <RevealProvider value={reveals}>
                {place === 'trip' && (
                  <View style={columns && styles.columns}>
                    <View style={[styles.stack, columns && styles.half]}>
                      {shown.card && (
                        <JoinedPrompt
                          tripId={tripId}
                          view={view}
                          rides={rides}
                          canSet={canSet}
                          picked={picked}
                          live={spoken === 'joined-companions'}
                          onCompanions={() => setSpoken('joined-companions')}
                          onPick={(next) => openList(missingTarget(next))}
                          onClose={() => {
                            dismissJoined();
                            router.setParams({ joined: undefined, picked: undefined });
                          }}
                        />
                      )}
                      {!before && !ended && !today?.meetup && (
                        <MeetupRow
                          showHour={now === trip.startsOn}
                          trip={trip}
                          organizer={organizer}
                          onOpen={() => openPlace(MEETUP_KEY)}
                        />
                      )}
                      {planSlot || todayCard || recapCard}
                      {ridesUnder && !planCard && ridesCard}
                      {hero}
                      {!ridesUnder && ridesCard}
                    </View>
                    <View style={[styles.stack, columns && styles.half]}>
                      {columns && (plan || !ended) && (
                        <Text style={styles.section} accessibilityRole="header">
                          {he.trip.also}
                        </Text>
                      )}
                      {columns && planPart('rest')}
                      {/* The recap has the people and the album. */}
                      {!ended && (
                        <View style={styles.people} {...testId('trip-caption')}>
                          <Tap
                            label={he.trip.whoComes(
                              people,
                              peopleNames(view.active.map((m) => m.displayName)),
                            )}
                            onPress={() => goTo('people')}
                            style={({ pressed }) => [styles.peopleRow, pressed && styles.pressed]}
                            testID="trip-people"
                          >
                            <AvatarStack people={view.active.map(toAvatar)} max={5} />
                            <Text style={styles.peopleText}>{people}</Text>
                            <Icon name="chevronEnd" size={16} color={colors.inkMuted} />
                          </Tap>
                          <AlbumPill trip={trip} />
                        </View>
                      )}
                    </View>
                  </View>
                )}
                {place === 'list' && (
                  <ListPlace
                    segment={ended && segment === 'missing' ? 'bring' : segment}
                    onSegment={openSegment}
                    data={data}
                    view={view}
                    me={me.userId}
                    ended={ended}
                    shownKeys={shownKeys}
                    columns={columns}
                    onToggle={toggleKey}
                  />
                )}
                {place === 'people' && (
                  <PeopleTab
                    data={data}
                    view={view}
                    rides={rides}
                    me={me.userId}
                    ended={ended}
                    live={spoken === 'people-companions'}
                    onCompanions={() => setSpoken('people-companions')}
                    onInvite={invite}
                  />
                )}
                {place === 'money' && (
                  <MoneyTab
                    data={data}
                    view={view}
                    me={me.userId}
                    part={moneyView}
                    onPart={(part) => router.setParams({ tab: 'money', part })}
                  />
                )}
              </RevealProvider>
            </View>
          </Animated.ScrollView>
          {!panel && (
            <TripHeader
              place={place}
              trip={trip}
              now={now}
              width={width}
              inset={insets.top}
              scrollY={scrollY}
              collapsed={collapsed}
              onBack={goBack}
              action={action}
              evening={
                dusk && (
                  <Evening width={width} inset={insets.top} people={view.active.map(toAvatar)} />
                )
              }
              walk={
                place === 'list' && (
                  <Walk
                    people={view.active.map(toAvatar)}
                    share={coveredShare(view)}
                    width={width}
                    inset={insets.top}
                  />
                )
              }
            />
          )}
        </View>
        {bar && (
          <View
            style={[
              panel !== undefined && [styles.barWide, { paddingBottom: space[4] + insets.bottom }],
              columns && place === 'list' && styles.barTwo,
            ]}
          >
            {bar}
          </View>
        )}
        {!panel && <NavBar places={places} value={place} onChange={goTo} label={trip.name} />}
      </View>
    </View>
  );
}

/** The trip while it loads: its strip, then a few rows. */
function TripSkeleton({
  width,
  inset,
  panel,
}: {
  width: number;
  inset: number;
  panel: number | undefined;
}) {
  return (
    <View style={[styles.screen, panel !== undefined && styles.wide]}>
      {panel !== undefined && <View style={[styles.panelLoading, { width: panel }]} />}
      <View style={[styles.column, { width }]}>
        {!panel && <Strip width={width} inset={inset} />}
        <Skeleton style={[styles.content, styles.skeleton]}>
          <Skeleton.Line width="60%" height={28} />
          {[55, 70, 45, 60, 70, 50].map((w, i) => (
            <View key={i} style={styles.skeletonRow}>
              <Skeleton.Circle size={size.ring.status} />
              <Skeleton.Line width={`${w}%`} />
            </View>
          ))}
        </Skeleton>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.ground, alignItems: 'center' },
  column: { flex: 1 },
  wide: { flexDirection: 'row', alignItems: 'stretch' },
  beside: { flex: 1, minWidth: 0 },
  panelLoading: { backgroundColor: colors.illustration.sky },
  // Its text starts 40 from the panel; a long line is hard to read across.
  contentWide: { maxWidth: 680, paddingHorizontal: space.screen },
  contentTwo: { maxWidth: 1000 },
  // As wide as the page over it.
  barWide: { maxWidth: 680, paddingHorizontal: space[3] },
  barTwo: { maxWidth: 1000 },
  headline: { ...type.headline, color: colors.ink, paddingHorizontal: space[2] },
  // The page and the header over its top; the bars are under them, and cover nothing.
  page: { flex: 1, overflow: 'hidden' },
  content: { paddingHorizontal: space[3], paddingBottom: space[6], gap: space[3] },
  skeleton: { paddingTop: space[6], paddingHorizontal: space.screen },
  skeletonRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space[3],
    minHeight: space.touch,
  },
  slot: { gap: space[2] },
  stack: { gap: space[3] },
  columns: { flexDirection: 'row', gap: space[6] },
  half: { flex: 1, minWidth: 0 },
  // On the line of the headline over the other column, so the rows under both start level.
  section: {
    ...type.headline,
    color: colors.ink,
    paddingHorizontal: space[2],
    marginTop: -type.headline.lineHeight - space[3],
  },
  hero: { paddingHorizontal: space[2] },
  again: { paddingHorizontal: space[2] },
  people: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space[3],
    paddingHorizontal: space[2],
  },
  peopleRow: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: space[3],
    minHeight: 58,
  },
  peopleText: { ...type.row, color: colors.ink, flex: 1 },
  pressed: { opacity: 0.75 },
});
