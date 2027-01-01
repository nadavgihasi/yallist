import { filterItems, formatShekel, type ListFilter } from '@yallist/domain';
import { router, useFocusEffect, useLocalSearchParams } from 'expo-router';
import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type ComponentRef,
} from 'react';
import {
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
  type ViewStyle,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { AvatarStack } from '@/components/Avatar';
import { SegmentedControl } from '@/components/Controls';
import { Countdown } from '@/components/Countdown';
import { Cover } from '@/components/Cover';
import { StateScreen } from '@/components/EmptyState';
import { FLOATING_CLEARANCE, FloatingAction } from '@/components/FloatingAction';
import { Icon } from '@/components/Icon';
import { Card } from '@/components/ListGroup';
import { PillButton } from '@/components/PillButton';
import { Skeleton } from '@/components/Skeleton';
import type { CompanionsPlace } from '@/features/trip/CompanionsRow';
import { CoveredPostcard } from '@/features/trip/CoveredPostcard';
import { deriveTrip, toAvatar } from '@/features/trip/derive';
import { JoinedPrompt } from '@/features/trip/JoinedPrompt';
import { ListTab } from '@/features/trip/ListTab';
import { MoneyTab } from '@/features/trip/MoneyTab';
import { missingTab } from '@/features/trip/missingTab';
import { bringPart, moneyPart, myItems, partOf, type MoneyPart } from '@/features/trip/parts';
import { PeopleTab } from '@/features/trip/PeopleTab';
import { useStripOpen } from '@/features/trip/openStrips';
import {
  addClears,
  cardInView,
  pinOffset,
  POSTCARD_GROWTH,
  POSTCARD_HEIGHT,
  TABS as TABS_HEIGHT,
  tabsMinHeight,
} from '@/features/trip/pin';
import { derivePlan, mineTarget, missingTarget, type ListTarget } from '@/features/trip/plan';
import { FadeIn } from '@/features/trip/PlanRows';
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
import { justClaimed } from '@/features/trip/useClaim';
import { useCovered } from '@/features/trip/useCovered';
import { useTomorrow } from '@/features/trip/useTomorrow';
import { AlbumPill, MeetupRow } from '@/features/trip/TripLinks';
import { he, headcount, peopleNames } from '@/i18n/he';
import { countdown, formatRange } from '@/lib/dates';
import { statusOf } from '@/lib/api';
import { pickedToSay } from '@/lib/joinPicks';
import { testId } from '@/lib/testId';
import { useDismissed } from '@/lib/useDismissed';
import { useReducedMotion } from '@/lib/useReducedMotion';
import { useDayAndHour } from '@/lib/useToday';
import { checkConnection } from '@/state/connection';
import { useMe } from '@/state/store';
import { useLeaveTrip, useTripQuery, useTripUpdates } from '@/state/trips';
import { colors, radius, size, space, type } from '@/theme';
import { contentMaxWidth, useBreakpoint } from '@/theme/breakpoint';

const TABS = ['bring', 'buy', 'money', 'people'] as const;
type Tab = (typeof TABS)[number];

/** Keeps the desktop side panel in view while the list scrolls (web only). */
const sticky = (Platform.OS === 'web' ? { position: 'sticky', top: 24 } : {}) as ViewStyle;

/**
 * Phone and tablet: once the tabs reach the top, a bar with the trip's name and the tabs stays
 * pinned there. From the safe area to the tabs: its top padding, the back button's row, the gap.
 */
const BAR_ABOVE_TABS = space[2] + size.avatar + space[3];
/** Phone and tablet: the gap between the page's blocks, a little tighter than desktop's. */
const COLUMN_GAP = space[3];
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
  const { tripId, itemId, list, categoryId, offer } = params;
  const query = useTripQuery(tripId);
  useTripUpdates(tripId, query.isSuccess);
  const data = query.data;
  const me = useMe();
  const insets = useSafeAreaInsets();
  const bp = useBreakpoint();
  // Desktop: who's in and the money summary in a side panel beside the list.
  const desktop = bp === 'desktop';
  // The tab lives in the URL (`?tab=buy`) so reload and Back keep it.
  const tab: Tab = TABS.find((t) => t === params.tab) ?? 'bring';
  // A tab opens on its first view unless told which.
  const setTab = (next: Tab, part?: string) => router.setParams({ tab: next, part });
  // The view inside the tab, also in the URL; each tab reads its own.
  const bringView = bringPart(params.part);
  const moneyView = moneyPart(params.part);
  const setPart = (next: string) => {
    router.setParams({ part: next });
    setFilter('all');
  };
  // Lifted from ListTab, so the hero's "missing" button can open a list already filtered.
  const [filter, setFilter] = useState<ListFilter>('all');
  // Here, so the rides card stays open across tab switches.
  const [ridesOpen, setRidesOpen] = useState(false);
  // Which shops show their items on the buy list, here for the same reason.
  const [openReceipts, setOpenReceipts] = useState<ReadonlySet<string>>(new Set());
  const toggleReceipt = (expenseId: string) =>
    setOpenReceipts((was) => {
      const next = new Set(was);
      if (!next.delete(expenseId)) next.add(expenseId);
      return next;
    });
  // The same count may show in two places: only the last one pressed reads its change out.
  const [spoken, setSpoken] = useState<CompanionsPlace>();
  // The welcome card after joining, here so it and the rides card change together.
  const [joinedDone, dismissJoined] = useDismissed(`joined/${tripId}`);
  const scrollRef = useRef<ComponentRef<typeof ScrollView>>(null);
  // Phone and tablet: how far down the tabs are, and whether they're pinned to the top.
  const tabsY = useRef(0);
  const [pinned, setPinned] = useState(false);
  const showPinned = !desktop && pinned;
  // Phone and tablet: only the first tab has the cover and the cards. The rest start with a slim
  // bar in the pinned bar's place, so their own rows are on the first screen.
  const compact = !desktop && tab !== 'bring';
  const lastTab = useRef(tab);
  // Where the first tab was left, to come back to.
  const bringLeft = useRef({ y: 0, pinned: false });
  const pickTab = (next: Tab) => {
    setTab(next);
    setFilter('all');
    // The open tab again: back to its start, under the pinned tabs.
    if (next === tab && pinned) {
      scrollRef.current?.scrollTo({
        y: pinOffset(tabsY.current, insets.top, BAR_ABOVE_TABS),
        animated: false,
      });
    }
  };
  // Phone and tablet: room under the tabs for a short tab, so switching to it while pinned
  // stays pinned instead of jumping the page back down.
  const [viewport, setViewport] = useState(0);
  // Phone and tablet: the floating button waits until the last control above the list (its filters,
  // else the tabs) is above it, or it would cover them, or a button of the cards over them.
  const [addFits, setAddFits] = useState(false);
  const scrollY = useRef(0);
  const viewportNow = useRef(0);
  const controlsBottom = useRef(0);
  const placeAdd = () =>
    setAddFits(
      addClears({
        controlsBottom: controlsBottom.current,
        scrollY: scrollY.current,
        viewport: viewportNow.current,
        insetBottom: insets.bottom,
        pinAt: pinOffset(tabsY.current, insets.top, BAR_ABOVE_TABS),
      }),
    );
  // Phone and tablet: numbers opened on a low row would be under the button, so it steps aside.
  // It's back once the page moves well away, or a strip left open would keep it from coming back.
  const stripOpen = useStripOpen();
  const stripFrom = useRef(0);
  const [leftStrip, setLeftStrip] = useState(false);
  if (leftStrip && !stripOpen) setLeftStrip(false);
  useEffect(() => {
    stripFrom.current = scrollY.current;
  }, [stripOpen]);
  // Phone and tablet: the covered postcard starts only where all of it can be seen. The slot is
  // where it goes, around the plan card or the hero.
  const [cardFits, setCardFits] = useState(false);
  const [cardFitsLifted, setCardFitsLifted] = useState(false);
  const slotRef = useRef<ViewNode>(null);
  const slotY = useRef<number>(undefined);
  const placeCard = () => {
    const at = {
      top: slotY.current,
      scrollY: scrollY.current,
      viewport: viewportNow.current,
      insetTop: insets.top,
    };
    setCardFits(cardInView({ ...at, lift: 0 }));
    setCardFitsLifted(cardInView({ ...at, lift: POSTCARD_GROWTH }));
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
  const tabsRef = useRef<ViewNode>(null);
  const controlsRef = useRef<ViewNode>(null);
  /** Finds the tabs and the last control above the list on the page now, then places the button. */
  const measure = () => {
    const content = scrollRef.current?.getInnerViewNode();
    if (!content) return;
    const slot = slotRef.current;
    if (slot) {
      slot.measureLayout(content, (_x, y) => {
        slotY.current = y;
        placeCard();
      });
    } else {
      slotY.current = undefined;
      placeCard();
    }
    tabsRef.current?.measureLayout(content, (_x, y) => {
      tabsY.current = y;
      const controls = controlsRef.current;
      if (!controls) {
        controlsBottom.current = y + TABS_HEIGHT;
        placeAdd();
        return;
      }
      controls.measureLayout(content, (_cx, top, _w, height) => {
        controlsBottom.current = top + height;
        placeAdd();
      });
    });
  };
  // After every render: another view of the list, or a shopping run's banner, moves the filters
  // while the page keeps its size. The state is a boolean, so this settles at once.
  useEffect(() => {
    if (!desktop) measure();
  });
  // A slim tab opens at its top, and the first tab where it was left. Before paint, so the last
  // tab's offset never shows; a button that opens a tab scrolls after this, and wins.
  useLayoutEffect(() => {
    const was = lastTab.current;
    lastTab.current = tab;
    if (desktop || was === tab) return;
    // Measured again on the new tab's page, before the postcard may start on it.
    slotY.current = undefined;
    setCardFits(false);
    setCardFitsLifted(false);
    if (was === 'bring') bringLeft.current = { y: scrollY.current, pinned };
    const to = tab === 'bring' ? bringLeft.current : { y: 0, pinned: false };
    scrollRef.current?.scrollTo({ y: to.y, animated: false });
    scrollY.current = to.y;
    // Not only on scroll: the page may already be there, and then no scroll comes.
    setPinned(to.pinned);
    // `pinned` is read, not watched: only a new tab moves the page.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tab]);
  // Phone and tablet: the pinned bar's height, which covers the top of the page once it shows.
  const pinnedHeight = useRef(0);
  /** Scrolls to `node`, measured on the page now, so after whatever just changed above it. */
  const scrollToNode = (node: ViewNode, offset: (y: number, height: number) => number) => {
    const content = scrollRef.current?.getInnerViewNode();
    if (!content) return;
    node.measureLayout(content, (_x, y, _w, height) =>
      scrollRef.current?.scrollTo({ y: offset(y, height), animated: !reduced }),
    );
  };
  /**
   * After a button above the tabs changed what they show (a tab, a filter): bring the tabs up to
   * the top, pinned on phone and tablet, so the list it opened starts right under them.
   */
  const focusList = () =>
    requestAnimationFrame(() => {
      const node = tabsRef.current;
      if (!node) return;
      scrollToNode(node, (y) =>
        desktop ? Math.max(0, y - space[6]) : pinOffset(y, insets.top, BAR_ABOVE_TABS) + 1,
      );
    });
  // Only on top: a sheet over this screen shows its row once it closes. Not until the effect says
  // so, as opening a sheet's URL mounts this screen already covered.
  const [focused, setFocused] = useState(false);
  useFocusEffect(
    useCallback(() => {
      setFocused(true);
      return () => setFocused(false);
    }, []),
  );
  // A sheet added something: open its tab (and a filter that shows it), then scroll to it. The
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
    // The view it shows in: my list keeps what's on it, the rest goes where it lives.
    const part =
      target.tab === 'money'
        ? 'expenses'
        : target.tab === 'bring' && item
          ? tab === 'bring' &&
            bringView === 'mine' &&
            myItems([item], data.claims, me.userId).length > 0
            ? 'mine'
            : partOf(item)
          : undefined;
    const current = tab === 'money' ? moneyView : tab === 'bring' ? bringView : undefined;
    const moved = target.tab !== tab || part !== current;
    if (moved) setTab(target.tab, part);
    if (moved || (item && filter !== 'all')) {
      const ids = deriveTrip(data, me.userId).activeIds;
      const hidden =
        item &&
        filterItems([item], filter, data.claims, data.expenses, ids, me.userId).length === 0;
      if (moved || hidden) setFilter('all');
    }
    setFlashing(target.key);
    // `tab` and `filter` are read, not watched: changing them shouldn't show the row again.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [focused, data, tripId, me.userId]);
  /* eslint-enable react-hooks/set-state-in-effect */
  // Once its row is on the page (a tab switch renders it), scroll it to the middle of the view.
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
          coveredTop: desktop ? 0 : pinnedHeight.current || insets.top + BAR_ABOVE_TABS + 56,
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
  const clock = useDayAndHour();
  const now = clock.day;
  // Above the loading return: the covered hook runs on every render.
  const derived = data && deriveTrip(data, me.userId);
  const ended = !!data && countdown(data.trip.startsOn, data.trip.endsOn, now).phase === 'after';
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
    // The saved copy can hold a claim that never left the phone: only the API's answer counts.
    answered: query.isFetchedAfterMount && !query.isFetching && !query.isError,
    focused,
    // On desktop the side panel is always there; the other tabs of a phone have no cards.
    inView: desktop || (!compact && cardFits),
    inViewLifted: desktop || (!compact && cardFitsLifted),
    onSee: () => setWantCard(true),
  });
  // The rows stay under the finger that took the last one, and when the postcard goes: the page
  // scrolls by the room it takes or leaves. Before paint, so nothing is seen to jump.
  const postcardUp = covered.state === 'postcard';
  const wasUp = useRef(postcardUp);
  useLayoutEffect(() => {
    if (wasUp.current === postcardUp) return;
    wasUp.current = postcardUp;
    if (desktop || compact || (postcardUp && !covered.live)) return;
    const slot = slotRef.current;
    const tabs = tabsRef.current;
    if (!slot || !tabs || slotY.current === undefined) return;
    // From the top of the slot, which stays where it was measured.
    const now = slotY.current + tabs.getBoundingClientRect().top - slot.getBoundingClientRect().top;
    const to = Math.max(0, scrollY.current + now - tabsY.current);
    tabsY.current = now;
    scrollRef.current?.scrollTo({ y: to, animated: false });
    // Only the postcard coming or going: the rest is read then.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [postcardUp]);
  // To the top of the equipment tab, where being in view starts the postcard.
  useEffect(() => {
    if (!wantCard || !focused) return;
    if (tab !== 'bring') {
      bringLeft.current = { y: 0, pinned: false };
      pickTab('bring');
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
          coveredTop: insets.top,
        }),
      );
    });
    return () => cancelAnimationFrame(frame);
    // Only the request and where we are: the rest is read once it's taken.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [wantCard, focused, tab]);
  // Every "invite friends" button opens the invite sheet, which shows what will be sent.
  const invite = () => router.push({ pathname: '/trips/[tripId]/invite', params: { tripId } });
  // A sheet opened by URL hands its params to this screen underneath it. Clear them once this
  // screen is focused again: `router.setParams` targets the focused route, not necessarily this one.
  useFocusEffect(
    useCallback(() => {
      if (itemId || list || categoryId) {
        router.setParams({ itemId: undefined, list: undefined, categoryId: undefined });
      }
    }, [itemId, list, categoryId]),
  );

  useFocusEffect(
    useCallback(() => {
      if (!offer) return;
      // Cleared first, so closing the sheet or reloading doesn't bring it back.
      router.setParams({ offer: undefined });
      router.push({ pathname: '/trips/[tripId]/invite', params: { tripId } });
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
      return <TripSkeleton top={space[6] + insets.top} />;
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
  // The tab starts with who's coming; a place is further down, so it's scrolled to.
  const openPeopleTab = () => {
    pickTab('people');
    focusList();
  };
  const openPlace = (key: PlaceKey) => {
    pickTab('people');
    // Cleared first, so tapping the place that was just shown scrolls to it again.
    setFlashing(undefined);
    requestAnimationFrame(() => setFlashing(key));
  };
  const tabs = [
    { value: 'bring' as const, ...missingTab(he.trip.tabs.bring, view, 'bring', ended) },
    { value: 'buy' as const, ...missingTab(he.trip.tabs.buy, view, 'buy', ended) },
    { value: 'money' as const, label: he.trip.tabs.money },
    { value: 'people' as const, label: he.trip.tabs.people },
  ];

  // Until it's known whether the welcome card was put away, the lists row waits too.
  const welcoming = shown.card || (joined && joinedDone === undefined);
  const plan = derivePlan(data, view, rides, now, {
    hideLists: welcoming || covered.state === 'postcard',
    welcoming,
    ticks: tomorrow.ticks,
    control: shown.ridesControl,
  });
  const openList = ({ tab: next, part, filter: nextFilter }: ListTarget) => {
    setTab(next, part);
    setFilter(nextFilter);
    focusList();
  };

  const openMoney = (part: MoneyPart) => {
    setTab('money', part);
    focusList();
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
  // Phone and tablet: above the tabs. Desktop: in the side panel.
  const hero = !before && !ended && (
    // The postcard takes the hero's place for that one visit.
    <View ref={slotRef} collapsable={false}>
      {postcard || (
        <ReadinessHero
          data={data}
          view={view}
          settled={settled}
          onMissing={(l) => openList(missingTarget(l))}
          onMine={() => openList(mineTarget(view))}
          onInvite={invite}
        />
      )}
    </View>
  );

  const toggleRides = () => setRidesOpen((was) => !was);
  const planCard = plan && (
    <PlanCard
      data={data}
      view={view}
      plan={plan}
      settled={settled}
      ridesOpen={ridesOpen}
      onRide={
        plan.ride?.expands
          ? toggleRides
          : () => router.push({ pathname: '/trips/[tripId]/car', params: { tripId } })
      }
      onMeetup={() => openPlace(MEETUP_KEY)}
      onStay={() => openPlace(STAY_KEY)}
      onTick={(row) => tomorrow.toggle(data, view, row)}
      onOpenList={openList}
    />
  );
  // Before the trip the postcard sits over the plan card, whose lists row it stands in for.
  const planSlot = before && (postcard || planCard) && (
    <View ref={slotRef} collapsable={false} style={styles.slot}>
      {postcard}
      {planCard}
    </View>
  );

  // Phone and tablet: under the dates, above the hero. Desktop: at the top of the side panel.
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
      {/* White and outlined, so the settle row stays the one tinted thing to tap. */}
      <PillButton
        label={he.again.button}
        accessibilityLabel={he.again.buttonLabel(trip.name)}
        variant="card"
        size="lg"
        wide
        icon={<Icon name="calendar" size={20} color={colors.ink} />}
        onPress={() => router.push({ pathname: '/trips/new', params: { from: tripId } })}
        {...testId('trip-again')}
      />
    </>
  );

  // Under the hero, in the side panel on desktop. With a ride row in a card: right under that card,
  // once asked. After the trip only where a car's fuel may still be added, under the recap.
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

  // Settling up with someone to settle with: the floating button records a payment.
  const payNext =
    tab === 'money' &&
    moneyView === 'settle' &&
    (view.activeIds.length > 1 || view.transfers.length > 0);
  // Nothing's added to the lists of a finished trip; expenses still are, as receipts turn up late.
  const add =
    tab === 'people' || (ended && tab !== 'money')
      ? null
      : tab === 'money'
        ? payNext
          ? // Settling up, the next step is recording a payment, not another expense.
            () => router.push({ pathname: '/trips/[tripId]/payments/new', params: { tripId } })
          : () => router.push({ pathname: '/trips/[tripId]/expenses/new', params: { tripId } })
        : () =>
            router.push({
              pathname: '/trips/[tripId]/items/new',
              // From my own list, a new item starts as "everyone brings their own".
              params: {
                tripId,
                list: tab,
                ...(tab === 'bring' && bringView === 'mine' && { kind: 'each' }),
              },
            });

  const goBack = () => (router.canGoBack() ? router.back() : router.replace('/'));
  // Its own id in the pinned bar, which shows while the cover's copy is still on the page.
  const backButton = (id: string) => (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={he.trip.back}
      onPress={goBack}
      style={styles.back}
      {...testId(id)}
    >
      <Icon name="back" strokeWidth={2.5} />
    </Pressable>
  );
  const back = backButton('trip-back');
  const inviteButton = (
    <PillButton
      label={he.trip.invite}
      // On the cover (phone and tablet), white like the cover's other buttons.
      variant={desktop ? 'soft' : 'card'}
      icon={<Icon name="userPlus" size={18} color={colors.primaryStrong} />}
      {...testId('trip-invite')}
      onPress={invite}
    />
  );
  const editCover = () => router.push({ pathname: '/trips/[tripId]/cover', params: { tripId } });
  const coverEdit =
    organizer &&
    (desktop ? (
      <PillButton
        label={he.cover.changeShort}
        accessibilityLabel={he.cover.change}
        variant="card"
        size="sm"
        icon={<Icon name="image" size={16} color={colors.ink} />}
        {...testId('trip-cover-edit')}
        onPress={editCover}
      />
    ) : (
      // In the cover's row with back and invite: round like back, so all three fit at 320px.
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={he.cover.change}
        {...testId('trip-cover-edit')}
        onPress={editCover}
        style={styles.back}
      >
        <Icon name="image" size={20} color={colors.ink} />
      </Pressable>
    ));
  // Phone and tablet: a short tab still scrolls up to the pinned tabs.
  const minHeight = tabsMinHeight({
    viewport,
    insetTop: insets.top,
    insetBottom: insets.bottom,
    barAboveTabs: BAR_ABOVE_TABS,
    gapBelow: COLUMN_GAP,
    clearance: FLOATING_CLEARANCE,
  });

  return (
    <View style={styles.screen}>
      <ScrollView
        ref={scrollRef}
        onLayout={(e) => {
          viewportNow.current = e.nativeEvent.layout.height;
          setViewport(viewportNow.current);
          placeAdd();
          placeCard();
        }}
        // On the web the tabs' `onLayout` misses a card that appears above them: they only move.
        onContentSizeChange={measure}
        // The hero scrolls away under a bar with the name and the tabs (phone and tablet).
        onScroll={
          desktop
            ? undefined
            : (e) => {
                const next =
                  tabsY.current > 0 &&
                  // A slim tab's own bar is already in the pinned one's place.
                  e.nativeEvent.contentOffset.y > 0 &&
                  e.nativeEvent.contentOffset.y >=
                    pinOffset(tabsY.current, insets.top, BAR_ABOVE_TABS);
                if (next !== pinned) setPinned(next);
                scrollY.current = e.nativeEvent.contentOffset.y;
                if (stripOpen && Math.abs(scrollY.current - stripFrom.current) > FLOATING_CLEARANCE)
                  setLeftStrip(true);
                placeAdd();
                placeCard();
              }
        }
        scrollEventThrottle={16}
        contentContainerStyle={[
          styles.page,
          !desktop && styles.column,
          !desktop && styles.columnTight,
          { paddingTop: (compact ? space[2] : space[6]) + insets.top },
        ]}
      >
        {compact ? (
          // Laid out as the pinned bar is, so the tabs stay where they are between the slim tabs.
          <View style={styles.compactBar}>
            {back}
            <Text
              style={styles.pinnedTitle}
              numberOfLines={1}
              accessibilityRole="header"
              {...testId('trip-title')}
            >
              {trip.name}
            </Text>
            <Text style={styles.caption} numberOfLines={1}>
              {countdown(trip.startsOn, trip.endsOn, now).label}
            </Text>
          </View>
        ) : (
          <>
            {desktop && (
              <View style={styles.topBar}>
                {back}
                {!ended && inviteButton}
              </View>
            )}
            <Cover
              scene={trip.cover}
              style={[styles.cover, desktop && styles.coverDesktop]}
              testID={`trip-hero-cover-${trip.cover}`}
              horizon
            >
              {!desktop && (
                // Phone and tablet: back and invite on the cover, not a row of their own above it.
                <View style={styles.coverBar}>
                  {back}
                  <View style={styles.coverActions}>
                    {coverEdit}
                    {!ended && inviteButton}
                  </View>
                </View>
              )}
              <View style={[styles.coverRow, desktop && styles.coverRowDesktop]}>
                {/* Its own box: the pill's `alignSelf` would otherwise lift it to the row's top. */}
                <View>
                  {!ended && (
                    <Countdown
                      startsOn={trip.startsOn}
                      endsOn={trip.endsOn}
                      now={now}
                      testID="trip-countdown"
                    />
                  )}
                </View>
                <View style={styles.coverActions}>
                  {!ended && <AlbumPill trip={trip} />}
                  {desktop && coverEdit}
                </View>
              </View>
            </Cover>
            <View style={styles.titles}>
              <View style={styles.titleRow}>
                <Text
                  style={[styles.title, styles.titleText]}
                  accessibilityRole="header"
                  {...testId('trip-title')}
                >
                  {trip.name}
                </Text>
                {/* Who's in, beside the name: not a row of its own in the hero. */}
                {!ended && view.active.length > 1 && (
                  // The count under the name opens the same, and says the names.
                  <Pressable
                    accessible={false}
                    aria-hidden
                    tabIndex={-1}
                    onPress={openPeopleTab}
                    {...testId('trip-faces')}
                  >
                    <AvatarStack people={view.active.map(toAvatar)} max={4} />
                  </Pressable>
                )}
              </View>
              <View style={styles.captionRow} {...testId('trip-caption')}>
                <Text style={styles.caption}>{formatRange(trip.startsOn, trip.endsOn)}</Text>
                {/* The recap card has the people. */}
                {!ended && (
                  <>
                    <Text style={styles.caption}>·</Text>
                    <Pressable
                      accessibilityRole="button"
                      accessibilityLabel={he.trip.whoComes(
                        people,
                        peopleNames(view.active.map((m) => m.displayName)),
                      )}
                      onPress={openPeopleTab}
                      style={({ pressed }) => [styles.people, pressed && { opacity: 0.75 }]}
                      {...testId('trip-people')}
                    >
                      <Text style={[styles.caption, styles.peopleText]}>{people}</Text>
                      <Icon name="chevronEnd" size={14} color={colors.primaryStrong} />
                    </Pressable>
                  </>
                )}
              </View>
              {!before && !ended && !today?.meetup && (
                <MeetupRow
                  showHour={now === trip.startsOn}
                  trip={trip}
                  organizer={organizer}
                  onOpen={() => openPlace(MEETUP_KEY)}
                />
              )}
            </View>
          </>
        )}

        {shown.card && !compact && (
          <JoinedPrompt
            tripId={tripId}
            view={view}
            rides={rides}
            canSet={canSet}
            picked={picked}
            live={spoken === 'joined-companions'}
            onCompanions={() => setSpoken('joined-companions')}
            onPick={(next) => {
              setTab(next);
              setFilter('missing');
              focusList();
            }}
            onClose={() => {
              dismissJoined();
              router.setParams({ joined: undefined, picked: undefined });
            }}
          />
        )}
        {!desktop && !compact && (planSlot || todayCard || recapCard)}
        {!desktop && !compact && ridesUnder && ridesCard}
        {!desktop && !compact && hero}
        {!desktop && !compact && !ridesUnder && ridesCard}
        <View
          style={desktop ? styles.columns : { minHeight }}
          onLayout={(e) => {
            tabsY.current = e.nativeEvent.layout.y;
            measure();
          }}
        >
          <View style={[styles.main, desktop && styles.mainDesktop]}>
            <View ref={tabsRef} collapsable={false}>
              {/* Pinned, the bar's copy is the tabs: this one is out of reach of screen readers
                and the keyboard, and the test ids go with the one in view. */}
              <SegmentedControl
                options={tabs}
                value={tab}
                onChange={pickTab}
                testID={showPinned ? undefined : 'trip-tab'}
                hidden={showPinned}
              />
            </View>
            <RevealProvider value={reveals}>
              {(tab === 'bring' || tab === 'buy') && (
                <ListTab
                  key={tab}
                  list={tab}
                  part={tab === 'bring' ? bringView : undefined}
                  data={data}
                  view={view}
                  me={me.userId}
                  filter={filter}
                  onFilter={setFilter}
                  onPart={tab === 'bring' ? setPart : undefined}
                  controlsRef={controlsRef}
                  ended={ended}
                  openReceipts={openReceipts}
                  onToggleReceipt={toggleReceipt}
                />
              )}
              {tab === 'people' && (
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
              {tab === 'money' && (
                <MoneyTab
                  data={data}
                  view={view}
                  me={me.userId}
                  part={moneyView}
                  onPart={setPart}
                />
              )}
            </RevealProvider>
          </View>
          {desktop && (
            // Not sticky with the cars open, or with the recap: a panel taller than the window would
            // hide its end.
            <View style={[styles.side, !ridesOpen && !ended && sticky]}>
              {planSlot || todayCard || recapCard}
              {ridesUnder && ridesCard}
              {hero}
              {!ridesUnder && ridesCard}
              {/* Beside the expenses too: that view has no balance of its own. */}
              {!ended && view.totalSpent > 0 && (tab !== 'money' || moneyView === 'expenses') && (
                <Card gap={space[1]}>
                  <Text style={styles.sideTitle}>{he.trip.tabs.money}</Text>
                  <Text style={styles.caption}>
                    {he.money.share(formatShekel(view.myShare), formatShekel(view.totalSpent))}
                  </Text>
                </Card>
              )}
            </View>
          )}
        </View>
        <View style={{ height: FLOATING_CLEARANCE + insets.bottom }} />
      </ScrollView>
      {showPinned && (
        <View
          style={[styles.pinned, { paddingTop: space[2] + insets.top }]}
          onLayout={(e) => (pinnedHeight.current = e.nativeEvent.layout.height)}
        >
          <View style={[styles.pinnedInner, styles.column]}>
            <View style={styles.pinnedBar}>
              {backButton('trip-pinned-back')}
              <Text style={styles.pinnedTitle} numberOfLines={1}>
                {trip.name}
              </Text>
              <Text style={styles.caption} numberOfLines={1}>
                {countdown(trip.startsOn, trip.endsOn, now).label}
              </Text>
            </View>
            <SegmentedControl options={tabs} value={tab} onChange={pickTab} testID="trip-tab" />
          </View>
        </View>
      )}
      {add && (desktop || (addFits && (!stripOpen || leftStrip))) && (
        <FloatingAction
          label={
            payNext ? he.trip.fabShort.payment : he.trip.fabShort[tab as 'bring' | 'buy' | 'money']
          }
          accessibilityLabel={
            payNext ? he.trip.fab.payment : he.trip.fab[tab as 'bring' | 'buy' | 'money']
          }
          testID="trip-add"
          // It comes back as the numbers close, under the second tap of a double tap on one.
          onPress={() => !justClaimed() && add()}
        />
      )}
    </View>
  );
}

/** The trip while it loads: cover and title, the plan's rows, then a list. */
function TripSkeleton({ top }: { top: number }) {
  return (
    <View style={styles.screen}>
      <Skeleton style={[styles.page, styles.column, { paddingTop: top }]}>
        <Skeleton.Card cover={128}>
          <Skeleton.Line width="60%" height={28} />
          <Skeleton.Line width="40%" />
        </Skeleton.Card>
        <Skeleton.Card>
          {[55, 70, 45, 60].map((w) => (
            <View key={w} style={[styles.skeletonRow, styles.skeletonPlan]}>
              <Skeleton.Line width={`${w}%`} />
            </View>
          ))}
        </Skeleton.Card>
        <Skeleton.Card>
          {[70, 50, 60].map((w) => (
            <View key={w} style={styles.skeletonRow}>
              <Skeleton.Circle size={size.ring.status} />
              <Skeleton.Line width={`${w}%`} />
            </View>
          ))}
        </Skeleton.Card>
      </Skeleton>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.ground },
  skeletonRow: { flexDirection: 'row', alignItems: 'center', gap: space[3] },
  skeletonPlan: { minHeight: space.touch },
  page: {
    width: '100%',
    maxWidth: contentMaxWidth,
    alignSelf: 'center',
    paddingHorizontal: space.screen,
    gap: space[4],
  },
  // Phone and tablet: one column, capped so rows don't stretch across a tablet.
  column: { maxWidth: 640 },
  // Phone and tablet: a little tighter, so the list starts higher.
  columnTight: { gap: COLUMN_GAP },
  topBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: space[4],
  },
  back: {
    width: size.avatar,
    height: size.avatar,
    borderRadius: size.avatar / 2,
    backgroundColor: colors.card,
    borderWidth: 1,
    borderColor: colors.hairline,
    alignItems: 'center',
    justifyContent: 'center',
  },
  // Phone and tablet: back and invite at its top. Desktop: taller, under its own top bar.
  cover: { height: 128, borderRadius: radius.card },
  coverDesktop: { height: 220 },
  // The countdown and the album along the cover's bottom. Lower on phone and tablet, so the 28px
  // pills in their 44px row sit 12px from the edge.
  coverRow: {
    position: 'absolute',
    bottom: space[1],
    start: space[3],
    end: space[3],
    minHeight: size.buttonSm,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: space[2],
  },
  coverRowDesktop: { bottom: space[3] },
  coverBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: space[2],
    padding: space[3],
  },
  coverActions: { flexDirection: 'row', alignItems: 'center', gap: space[2] },
  titles: { gap: space[1] },
  titleRow: { flexDirection: 'row', alignItems: 'center', gap: space[3] },
  titleText: { flex: 1 },
  // Long unbroken words wrap at the column's width instead of overflowing it.
  title: { ...type.pageTitle, color: colors.ink },
  caption: { ...type.caption, color: colors.inkMuted },
  captionRow: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', columnGap: 4 },
  // A full touch target that takes one line's room: web ignores `hitSlop`.
  people: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 2,
    minHeight: space.touch,
    minWidth: space.touch,
    marginVertical: (type.caption.lineHeight - space.touch) / 2,
  },
  peopleText: { color: colors.primaryStrong },
  columns: { flexDirection: 'row', alignItems: 'flex-start', gap: space[6] },
  main: { gap: space[4] },
  mainDesktop: { flex: 1, minWidth: 0 },
  side: { width: 340, gap: space[4] },
  slot: { gap: space[2] },
  sideTitle: { ...type.itemTitle, color: colors.ink },
  // Over the top of the scroll view, on the page's ground, the list scrolling under it.
  pinned: {
    position: 'absolute',
    top: 0,
    start: 0,
    end: 0,
    paddingBottom: space[3],
    backgroundColor: colors.ground,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: colors.line,
  },
  pinnedInner: {
    width: '100%',
    alignSelf: 'center',
    paddingHorizontal: space.screen,
    gap: space[3],
  },
  pinnedBar: { flexDirection: 'row', alignItems: 'center', gap: space[3] },
  compactBar: { flexDirection: 'row', alignItems: 'center', gap: space[3] },
  pinnedTitle: { ...type.itemTitle, color: colors.ink, flex: 1 },
});
