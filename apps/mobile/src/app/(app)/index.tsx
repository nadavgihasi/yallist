import type { TemplateId } from '@yallist/domain';
import { useIsFocused } from 'expo-router';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Callout } from '@/components/Callout';
import { Cover } from '@/components/Cover';
import { EmptyState } from '@/components/EmptyState';
import { ActionBar } from '@/components/ActionBar';
import { ScreenHeader } from '@/components/ScreenHeader';
import { Skeleton } from '@/components/Skeleton';
import { TemplateTile } from '@/components/TemplateTile';
import { VersionLine } from '@/components/VersionLine';
import { PastTripRow, TripCard } from '@/features/home/TripCard';
import { ProfileButton } from '@/features/profile/ProfileButton';
import { he } from '@/i18n/he';
import { daysBetween } from '@/lib/dates';
import { open } from '@/lib/open';
import { useToday } from '@/lib/useToday';
import { checkConnection } from '@/state/connection';
import { useTrips } from '@/state/trips';
import { colors, layout, radius, size, space, type } from '@/theme';
import { useBreakpoint } from '@/theme/breakpoint';

/** The templates home offers as one-tap starts (the blank list stays in the new-trip picker). */
const STARTS: TemplateId[] = ['camp', 'grill', 'zimmer', 'beach'];

export default function Home() {
  // Only while in sight: under an open trip, its changes mark the list stale, and it refetches
  // once home is back.
  const trips = useTrips({ subscribed: useIsFocused() });
  const now = useToday();
  const insets = useSafeAreaInsets();
  const wide = useBreakpoint() !== 'phone';
  const pad = wide ? 32 : space.screen;
  const gap = space.group;

  // The API sorts them by start date.
  const all = trips.data?.trips ?? [];
  const upcoming = all.filter((t) => daysBetween(now, t.trip.endsOn) >= 0);
  const past = all.filter((t) => daysBetween(now, t.trip.endsOn) < 0).reverse();
  const empty = trips.isSuccess && all.length === 0;

  return (
    <View style={styles.screen}>
      <ScrollView
        contentContainerStyle={[
          styles.content,
          { paddingTop: (wide ? 32 : space[2]) + insets.top, paddingHorizontal: pad, gap },
        ]}
      >
        <ScreenHeader title={he.home.title} end={<ProfileButton />} />

        {/* Paused with nothing to show: no signal, not a load that is on its way. */}
        {trips.isPending && trips.fetchStatus !== 'paused' ? (
          <Skeleton style={{ gap }}>
            {[0, 1].map((i) => (
              <TripCardSkeleton key={i} />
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
          <FirstHome />
        ) : (
          <View style={{ gap }}>
            {upcoming.map((t, i) => (
              <TripCard key={t.trip.id} data={t} now={now} next={i === 0} />
            ))}
            {past.length > 0 && (
              <View>
                <Text style={styles.h2} accessibilityRole="header">
                  {he.home.past}
                </Text>
                {past.map((t) => (
                  <PastTripRow key={t.trip.id} data={t} />
                ))}
              </View>
            )}
            {wide && (
              <>
                <Starts title={he.home.openTrip} columns={2} />
                <Callout {...he.home.invite} />
              </>
            )}
          </View>
        )}
        <VersionLine />
      </ScrollView>
      <ActionBar
        safe
        label={empty ? he.firstHome.cta : he.home.newTrip}
        testID="home-new-trip"
        onPress={() => open('/trips/new')}
      />
    </View>
  );
}

/** The illustrated card, the three steps and one-tap starts. */
function FirstHome() {
  return (
    <View style={styles.first}>
      <View>
        <Cover scene="camp" style={styles.illustration} />
        <View style={styles.illustratedBody}>
          <Text style={styles.cardTitle}>{he.firstHome.emptyTitle}</Text>
          <Text style={styles.body}>{he.firstHome.emptyText}</Text>
        </View>
      </View>
      <View style={styles.steps}>
        {he.firstHome.steps.map(([title, text], i) => (
          <View key={title} style={styles.step}>
            <View style={styles.stepNum}>
              <Text style={styles.stepNumText}>{i + 1}</Text>
            </View>
            <View style={styles.stepTexts}>
              <Text style={styles.stepTitle}>{title}</Text>
              <Text style={styles.caption}>{text}</Text>
            </View>
          </View>
        ))}
      </View>
      <Starts title={he.home.startFrom} columns={2} />
    </View>
  );
}

/** A `TripCard` while trips load: cover band, then the title, the dates and the line at a glance. */
function TripCardSkeleton() {
  return (
    <Skeleton.Card cover={88}>
      <View style={styles.skeletonLines}>
        <Skeleton.Line width="70%" height={20} />
        <Skeleton.Line width="45%" />
        <Skeleton.Line width="55%" />
      </View>
    </Skeleton.Card>
  );
}

/** Template tiles that open a new trip with that template picked. */
function Starts({ title, columns }: { title: string; columns: 1 | 2 }) {
  return (
    <View style={styles.starts}>
      <View style={styles.startsHead}>
        <Text style={styles.startsTitle}>{title}</Text>
        <Text style={styles.caption}>{he.home.oneTap}</Text>
      </View>
      <View style={styles.tiles}>
        {STARTS.map((t) => (
          <View key={t} style={columns === 2 ? styles.halfTile : styles.fullTile}>
            <TemplateTile
              template={t}
              row
              testID={`home-template-${t}`}
              onPress={() => open({ pathname: '/trips/new', params: { template: t } })}
            />
          </View>
        ))}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.ground },
  content: {
    width: '100%',
    maxWidth: layout.wideMax,
    alignSelf: 'center',
    paddingBottom: space[6],
  },
  starts: { gap: space[2] },
  startsHead: {
    flexDirection: 'row',
    alignItems: 'baseline',
    justifyContent: 'space-between',
    gap: space[2],
    flexWrap: 'wrap',
  },
  startsTitle: { ...type.section, color: colors.ink },
  tiles: { flexDirection: 'row', flexWrap: 'wrap', gap: space[2] },
  // Two equal columns at any width; a lone last tile would stretch, but there are four.
  halfTile: { flexBasis: '40%', flexGrow: 1 },
  fullTile: { width: '100%' },
  skeletonLines: { gap: space[3] },
  first: { gap: space.group },
  h2: { ...type.section, color: colors.ink },
  caption: { ...type.caption, color: colors.inkMuted },
  body: { ...type.body, color: colors.inkMuted },
  // Tall enough that the `slice` crop keeps the tent in view at any card width.
  illustration: { aspectRatio: 390 / 240, borderRadius: radius.card, overflow: 'hidden' },
  illustratedBody: { paddingTop: space[4], gap: space[2] },
  steps: { gap: space[5], paddingVertical: space[3] },
  cardTitle: { ...type.section, color: colors.ink },
  step: { flexDirection: 'row', alignItems: 'center', gap: 14 },
  stepNum: {
    width: size.step,
    height: size.step,
    borderRadius: size.step / 2,
    backgroundColor: colors.primaryTint,
    alignItems: 'center',
    justifyContent: 'center',
  },
  stepNumText: { ...type.stepNumber, color: colors.primary },
  stepTexts: { flex: 1, gap: space[1] },
  stepTitle: { ...type.row, color: colors.ink },
});
