import type { TemplateId } from '@yallist/domain';
import { useIsFocused } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import type { ReactNode } from 'react';
import { ScrollView, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { COVERS } from '@/components/coverScenes';
import { EmptyState } from '@/components/EmptyState';
import { Icon } from '@/components/Icon';
import { PillButton } from '@/components/PillButton';
import { PANEL_NAME_TOP } from '@/components/scene/geometry';
import { Skeleton } from '@/components/Skeleton';
import { TemplateTile } from '@/components/TemplateTile';
import { VersionLine } from '@/components/VersionLine';
import { HomePanel, HomeTop } from '@/features/home/HomeTop';
import { NextTrip } from '@/features/home/NextTrip';
import { TripRow } from '@/features/home/TripRow';
import { ProfileButton } from '@/features/profile/ProfileButton';
import { he } from '@/i18n/he';
import { daysBetween } from '@/lib/dates';
import { open } from '@/lib/open';
import { testId } from '@/lib/testId';
import { useToday } from '@/lib/useToday';
import { checkConnection } from '@/state/connection';
import { useTrips } from '@/state/trips';
import { colors, layout, space, type } from '@/theme';
import { usePanelWidth } from '@/theme/breakpoint';

/** The templates home offers as one-tap starts (the blank list stays in the new-trip picker). */
const STARTS: TemplateId[] = ['camp', 'grill', 'zimmer', 'beach'];

const newTrip = () => open('/trips/new');

/**
 * Home is the nearest trip: its place under its sun, then what it asks of me. The other trips
 * follow as rows. A wide window has the place in a panel beside them.
 */
export default function Home() {
  // Only while in sight: under an open trip, its changes mark the list stale, and it refetches
  // once home is back.
  const focused = useIsFocused();
  const trips = useTrips({ subscribed: focused });
  const now = useToday();
  const insets = useSafeAreaInsets();
  const { width: windowWidth } = useWindowDimensions();
  const panel = usePanelWidth();
  const width = Math.min(windowWidth, layout.contentMax);

  // The API sorts them by start date.
  const all = trips.data?.trips ?? [];
  const upcoming = all.filter((t) => daysBetween(now, t.trip.endsOn) >= 0);
  const [next, ...later] = upcoming;
  const past = all.filter((t) => daysBetween(now, t.trip.endsOn) < 0).reverse();
  const empty = trips.isSuccess && all.length === 0;

  const create = (
    <PillButton
      label={he.home.newTrip}
      variant="text"
      icon={<Icon name="plus" size={20} strokeWidth={2.5} color={colors.primaryStrong} />}
      style={styles.create}
      onPress={newTrip}
      {...testId('home-new-trip')}
    />
  );
  // The first heading under the nearest trip has the way to a new one.
  const lists = (
    <>
      {later.length > 0 && (
        <Section title={he.home.later} action={create}>
          {later.map((t) => (
            <TripRow key={t.trip.id} data={t} now={now} />
          ))}
        </Section>
      )}
      {past.length > 0 && (
        <Section title={he.home.past} action={later.length === 0 && create}>
          {past.map((t) => (
            <TripRow key={t.trip.id} data={t} now={now} past />
          ))}
        </Section>
      )}
      {later.length === 0 && (
        <Section
          title={next ? he.home.where.more : he.home.where.next}
          action={past.length === 0 && create}
        >
          <Starts />
        </Section>
      )}
    </>
  );
  const body: ReactNode =
    // Paused with nothing to show: no signal, not a load that is on its way.
    trips.isPending && trips.fetchStatus !== 'paused' ? (
      <Skeleton style={styles.loading}>
        <Skeleton.Line width="70%" height={28} />
        {[55, 70, 45].map((w) => (
          <Skeleton.Line key={w} width={`${w}%`} />
        ))}
      </Skeleton>
    ) : !trips.data ? (
      <EmptyState
        spot="noSignal"
        {...he.states.offline}
        actions={[
          {
            label: he.errors.retry,
            onPress: () => {
              void checkConnection();
              void trips.refetch();
            },
          },
        ]}
      />
    ) : empty ? (
      <FirstHome wide={panel !== undefined} />
    ) : panel && windowWidth >= 1024 && next ? (
      <View style={styles.columns}>
        <View style={styles.half}>
          <Text style={[styles.heading, styles.lead]} accessibilityRole="header">
            {he.trip.beforeLeaving}
          </Text>
          <NextTrip summary={next} now={now} focused={focused} beside />
        </View>
        <View style={[styles.half, styles.listsWide]}>{lists}</View>
      </View>
    ) : (
      <>
        {next && (
          <NextTrip summary={next} now={now} focused={focused} beside={panel !== undefined} />
        )}
        {lists}
      </>
    );

  if (panel) {
    return (
      <View style={[styles.screen, styles.row]}>
        <HomePanel next={next} now={now} width={panel} />
        <ScrollView
          style={styles.beside}
          contentContainerStyle={[
            styles.wide,
            {
              paddingTop: PANEL_NAME_TOP + insets.top,
              paddingBottom: space[6] + insets.bottom,
            },
            empty && styles.middle,
          ]}
        >
          <View style={[styles.profile, { top: space[2] + insets.top }]}>
            <ProfileButton />
          </View>
          {body}
          <VersionLine />
        </ScrollView>
      </View>
    );
  }
  return (
    <View style={[styles.screen, styles.center]}>
      {focused && next && COVERS[next.trip.cover].dark && <StatusBar style="light" />}
      <ScrollView style={{ width }} contentContainerStyle={{ paddingBottom: insets.bottom }}>
        <HomeTop next={next} now={now} width={width} inset={insets.top} />
        {body}
        <VersionLine />
      </ScrollView>
    </View>
  );
}

/** No trips yet: one question, one button, and lists that are ready. */
function FirstHome({ wide }: { wide: boolean }) {
  return (
    <View style={[styles.first, wide && styles.firstWide]}>
      <Text style={[type.tripTitle.lg, styles.question]} accessibilityRole="header">
        {he.firstHome.title}
      </Text>
      <Text style={styles.text}>{he.firstHome.text}</Text>
      <PillButton
        label={he.firstHome.cta}
        size="lg"
        wide={!wide}
        icon={<Icon name="plus" strokeWidth={2.75} color={colors.onPrimary} />}
        style={wide && styles.firstButton}
        onPress={newTrip}
        {...testId('home-new-trip')}
      />
      <Text style={[styles.caption, styles.or]}>{he.firstHome.or}</Text>
      <Starts />
    </View>
  );
}

function Section({
  title,
  action,
  children,
}: {
  title: string;
  action?: ReactNode;
  children: ReactNode;
}) {
  return (
    <View style={styles.section}>
      <View style={styles.head}>
        <Text style={styles.heading} accessibilityRole="header">
          {title}
        </Text>
        {action}
      </View>
      {children}
    </View>
  );
}

/** Ready lists: each opens a new trip with its kind picked. */
function Starts() {
  return (
    <View style={styles.tiles}>
      {STARTS.map((t) => (
        <View key={t} style={styles.tile}>
          <TemplateTile
            template={t}
            row
            testID={`home-template-${t}`}
            onPress={() => open({ pathname: '/trips/new', params: { template: t } })}
          />
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.ground },
  center: { alignItems: 'center' },
  row: { flexDirection: 'row' },
  beside: { flex: 1 },
  wide: {
    maxWidth: 1000,
    paddingHorizontal: space.screen,
  },
  middle: { flexGrow: 1, justifyContent: 'center' },
  profile: { position: 'absolute', end: space.screen, zIndex: 1 },
  columns: { flexDirection: 'row', gap: space[6] },
  half: { flex: 1, minWidth: 0 },
  // Beside the trip's name in the panel, as the first heading of the other column is.
  lead: { flex: 0, paddingHorizontal: space.screen, paddingVertical: 10 },
  listsWide: { marginTop: -space[5] },
  loading: { paddingHorizontal: space.screen, gap: space[4] },
  section: { paddingHorizontal: space.screen, paddingTop: space[5] },
  head: { flexDirection: 'row', alignItems: 'center', gap: space[3], minHeight: space.touch },
  heading: { ...type.section, color: colors.ink, flex: 1 },
  create: { paddingHorizontal: 0 },
  first: { paddingHorizontal: space.screen, gap: space[3] },
  firstWide: { maxWidth: 560, alignSelf: 'center', width: '100%' },
  firstButton: { alignSelf: 'flex-start', minWidth: 320 },
  question: { color: colors.ink },
  text: { ...type.body, color: colors.inkMuted },
  caption: { ...type.caption, color: colors.inkMuted },
  or: { paddingTop: space[3] },
  tiles: { flexDirection: 'row', flexWrap: 'wrap', columnGap: space[4] },
  // Two equal columns at any width.
  tile: { flexBasis: '40%', flexGrow: 1 },
});
