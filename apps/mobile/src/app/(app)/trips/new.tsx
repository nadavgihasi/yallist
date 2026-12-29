import {
  coverFor,
  isCold,
  isMeetupPlace,
  MEETUP_MAX,
  TRIP_NAME_MAX,
  type CoverId,
  type TemplateId,
} from '@yallist/domain';
import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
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

import { Cover } from '@/components/Cover';
import { CoverPicker } from '@/components/CoverPicker';
import { DateField } from '@/components/DateField';
import { SuggestionChip } from '@/components/Chips';
import { StateScreen } from '@/components/EmptyState';
import { TextField, fieldStyles } from '@/components/Fields';
import { Icon } from '@/components/Icon';
import { Card } from '@/components/ListGroup';
import { Loader } from '@/components/Loader';
import { Callout } from '@/components/Callout';
import { PillButton } from '@/components/PillButton';
import { TemplateTile } from '@/components/TemplateTile';
import { comesAlong, nameForYear } from '@/features/trip/duplicate';
import { lastGroup } from '@/features/trip/lastGroup';
import { FadeIn } from '@/features/trip/PlanRows';
import { he } from '@/i18n/he';
import { statusOf } from '@/lib/api';
import { endAfterMovingStart, formatRange, nextDates, nextWeekend, today } from '@/lib/dates';
import { keptId } from '@/lib/keptId';
import { oneAtATime } from '@/lib/oneAtATime';
import { testId } from '@/lib/testId';
import { useMe } from '@/state/store';
import { useCreateTrip, useDuplicateTrip, useTripQuery } from '@/state/trips';
import type { TripData } from '@/state/types';
import { colors, radius, size, space, surface, type } from '@/theme';
import { useBreakpoint } from '@/theme/breakpoint';

const KINDS: TemplateId[] = [
  'camp',
  'grill',
  'zimmer',
  'beach',
  'hike',
  'trek',
  'flight',
  'ski',
  'blank',
];

/**
 * Web gets a real blur behind the cover label; native keeps the dark translucent panel.
 * Cast because RN's ViewStyle lacks the web-only `backdropFilter` without the generated expo types (as in CI).
 */
const coverLabelBlur = (Platform.OS === 'web' ? { backdropFilter: 'blur(14px)' } : {}) as ViewStyle;

/** Keeps the desktop cover preview in view while the form scrolls (web only). */
const sticky = (Platform.OS === 'web' ? { position: 'sticky', top: 24 } : {}) as ViewStyle;

/** What a template puts in the two lists, by the season of the trip's first day. */
function previewOf(template: Exclude<TemplateId, 'blank'>, startsOn: string) {
  const cold: Partial<Record<TemplateId, readonly string[]>> = he.newTrip.coldPreviews;
  return (isCold(startsOn) && cold[template]) || he.newTrip.previews[template];
}

/** `?from=<trip>` goes again: the same form, filled from that trip. */
export default function NewTrip() {
  const { from } = useLocalSearchParams<{ from?: string }>();
  return from ? <Again key={from} from={from} /> : <NewTripForm />;
}

/** Loads the old trip first, so the blank form never shows in its place. */
function Again({ from }: { from: string }) {
  const query = useTripQuery(from);
  const status = statusOf(query.error);
  if (query.data && status !== 404) return <NewTripForm source={query.data} />;
  // Offline, a query waits paused and still pending: that's the offline screen, not a wait.
  if (query.isPending && query.fetchStatus !== 'paused') {
    return <Loader line={he.states.loading} />;
  }
  const home = { label: he.states.toTrips, onPress: () => router.replace('/') };
  return (status ?? 500) < 500 ? (
    <StateScreen spot="signpost" {...he.states.notFound} actions={[home]} />
  ) : (
    <StateScreen
      spot="noSignal"
      {...he.states.offline}
      actions={[{ label: he.errors.retry, onPress: () => void query.refetch() }, home]}
    />
  );
}

function NewTripForm({ source }: { source?: TripData }) {
  const newTrip = useCreateTrip();
  const duplicate = useDuplicateTrip();
  const pending = newTrip.isPending || duplicate.isPending;
  const me = useMe();
  const [once] = useState(oneAtATime);
  const [idFor] = useState(keptId);
  const insets = useSafeAreaInsets();
  const bp = useBreakpoint();
  // Tablet: a centered column with an inline button. Desktop: cover preview beside the form.
  const wide = bp !== 'phone';
  const desktop = bp === 'desktop';
  // `?template=` from a home tile preselects it.
  const params = useLocalSearchParams<{ template?: string }>();
  const [template, setTemplate] = useState<TemplateId>(
    () => KINDS.find((k) => k === params.template) ?? 'camp',
  );
  // Going again: the old name and weekdays, to change if need be. Otherwise a coming weekend.
  const [next] = useState(() =>
    source ? nextDates(source.trip.startsOn, source.trip.endsOn, today()) : nextWeekend(today()),
  );
  const [name, setName] = useState(() =>
    source ? nameForYear(source.trip.name, source.trip.startsOn, next.startsOn) : '',
  );
  const [startsOn, setStartsOn] = useState(next.startsOn);
  const [endsOn, setEndsOn] = useState(next.endsOn);

  const [meetup, setMeetup] = useState('');
  // Optional: empty is left out of the request.
  const meetupText = meetup.trim();
  const badMeetup = meetupText !== '' && !isMeetupPlace(meetupText);

  // Follows the old trip, else the template, until one is picked.
  const [pickedCover, setCover] = useState<CoverId>();
  const cover = pickedCover ?? source?.trip.cover ?? coverFor(source?.trip.template ?? template);
  const lastMeetup = source?.trip.meetupText;
  const comes = source && comesAlong(source);

  const shownName = name.trim() || he.newTrip.fallbackName;

  const setStart = (iso: string) => {
    setStartsOn(iso);
    setEndsOn(endAfterMovingStart(startsOn, endsOn, iso));
  };
  const createLabel = pending ? he.newTrip.creating : he.newTrip.create;

  // Never done after a success: the screen is leaving, and another tap has nothing to add.
  const create = () => {
    // Before `once`, which would count a refused tap as the one create.
    if (badMeetup) return;
    once((done) => {
      const fields = {
        name: shownName,
        startsOn,
        endsOn: endsOn < startsOn ? startsOn : endsOn,
        cover,
        ...(meetupText && { meetupText }),
      };
      const open = (tripId: string, offer = false) =>
        router.replace({
          pathname: '/trips/[tripId]',
          params: { tripId, ...(offer && { offer: '1' }) },
        });
      if (source) {
        const from = source.trip.id;
        duplicate.mutate(
          { from, id: idFor({ from, ...fields }), ...fields },
          {
            // With people from last time to invite, the trip opens its invite sheet.
            onSuccess: (made) => open(made.trip.id, !!lastGroup(made, [source], me.userId)),
            onError: done,
          },
        );
        return;
      }
      newTrip.mutate(
        { id: idFor({ template, ...fields }), template, ...fields },
        { onSuccess: ({ trip }) => open(trip.id), onError: done },
      );
    });
  };

  return (
    <View style={styles.screen}>
      <ScrollView
        contentContainerStyle={[
          styles.content,
          wide && styles.contentWide,
          desktop && styles.contentDesktop,
          { paddingTop: (wide ? 32 : 12) + insets.top },
        ]}
        keyboardShouldPersistTaps="handled"
      >
        <View style={styles.topBar}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={he.newTrip.back}
            onPress={() => (router.canGoBack() ? router.back() : router.replace('/'))}
            style={styles.back}
          >
            <Icon name="back" strokeWidth={2.5} />
          </Pressable>
          <Text style={styles.h1} accessibilityRole="header">
            {source ? he.again.title : he.newTrip.title}
          </Text>
        </View>

        <View style={[styles.body, desktop && styles.columns]}>
          <View style={desktop && [styles.coverCol, sticky]}>
            <Cover scene={cover} style={[styles.cover, desktop && styles.coverDesktop]}>
              <View style={[styles.coverLabel, coverLabelBlur]}>
                <Text style={styles.coverName} numberOfLines={2}>
                  {shownName}
                </Text>
                <Text style={styles.coverDates}>{formatRange(startsOn, endsOn)}</Text>
              </View>
            </Cover>
          </View>

          <View style={[styles.body, desktop && styles.formCol]}>
            {/* What it's called and when first: the card above shows them as they're typed. */}
            <Card>
              <TextField
                label={he.newTrip.name}
                value={name}
                onChangeText={setName}
                placeholder={he.newTrip.namePlaceholder}
                maxLength={TRIP_NAME_MAX}
                {...testId('new-trip-name')}
              />
              <View style={styles.field}>
                <Text style={fieldStyles.label}>{he.newTrip.when}</Text>
                <View style={styles.dates}>
                  <DateField
                    label={he.newTrip.from}
                    value={startsOn}
                    min={today()}
                    onChange={setStart}
                  />
                  <DateField
                    label={he.newTrip.to}
                    value={endsOn}
                    min={startsOn}
                    onChange={setEndsOn}
                  />
                </View>
                {source && <Text style={styles.hint}>{he.again.datesHint}</Text>}
              </View>
              <TextField
                label={he.newTrip.meetup}
                value={meetup}
                onChangeText={setMeetup}
                placeholder={he.newTrip.meetupPlaceholder}
                maxLength={MEETUP_MAX}
                error={badMeetup ? he.links.badMeetup : undefined}
                {...testId('new-trip-meetup')}
              />
              {lastMeetup && !meetup && (
                <View style={styles.lastMeetup}>
                  <SuggestionChip
                    label={he.again.lastMeetup}
                    tail={lastMeetup}
                    plus={false}
                    onPress={() => setMeetup(lastMeetup)}
                    testID="new-trip-meetup-last"
                  />
                </View>
              )}
            </Card>
            {source ? (
              <FadeIn rise={space[2]}>
                <View style={styles.card} {...testId('new-trip-from')}>
                  <Text style={styles.h3}>{he.again.comes}</Text>
                  {comes ? (
                    <>
                      <Text style={styles.previewLine}>{comes}</Text>
                      <Text style={styles.hint}>{he.again.stays}</Text>
                    </>
                  ) : (
                    <Text style={styles.hint}>{he.again.noLists}</Text>
                  )}
                </View>
              </FadeIn>
            ) : (
              <View style={styles.section}>
                <View style={styles.sectionHead}>
                  <Text style={styles.h2}>{he.newTrip.kind}</Text>
                  <Text style={styles.hint}>{he.newTrip.kindHint}</Text>
                </View>
                <View
                  style={styles.grid}
                  accessibilityRole="radiogroup"
                  accessibilityLabel={he.newTrip.kind}
                >
                  {KINDS.map((k) => (
                    <View key={k} style={styles.tile}>
                      <TemplateTile
                        template={k}
                        role="radio"
                        selected={k === template}
                        testID={`new-trip-template-${k}`}
                        onPress={() => setTemplate(k)}
                      />
                    </View>
                  ))}
                </View>
              </View>
            )}

            <View style={styles.section}>
              <View style={styles.sectionHead}>
                <Text style={styles.h2}>{he.cover.title}</Text>
                <Text style={styles.hint}>{he.cover.hint}</Text>
              </View>
              <CoverPicker value={cover} onChange={setCover} />
            </View>

            {!source && (
              <>
                <View style={styles.card} accessibilityLiveRegion="polite">
                  <Text style={styles.h3}>{he.newTrip.preview}</Text>
                  {template === 'blank' ? (
                    <Text style={styles.hint}>{he.newTrip.previewBlank}</Text>
                  ) : (
                    <>
                      <Text style={styles.previewLine}>
                        <Text style={styles.strong}>{he.newTrip.previewBring}</Text>
                        {previewOf(template, startsOn)[0]}
                      </Text>
                      <Text style={styles.previewLine}>
                        <Text style={styles.strong}>{he.newTrip.previewBuy}</Text>
                        {previewOf(template, startsOn)[1]}
                      </Text>
                    </>
                  )}
                </View>
                <Callout title={he.states.tip} text={he.newTrip.tip} />
              </>
            )}
            {wide && (
              <PillButton
                label={createLabel}
                {...testId('new-trip-create')}
                size="lg"
                wide
                disabled={pending || badMeetup}
                onPress={create}
              />
            )}
          </View>
        </View>
        <View style={{ height: wide ? 40 : 110 }} />
      </ScrollView>
      {!wide && (
        <View style={[styles.ctaWrap, { bottom: 24 + insets.bottom }]}>
          <PillButton
            label={createLabel}
            {...testId('new-trip-create')}
            size="lg"
            wide
            float
            disabled={pending || badMeetup}
            onPress={create}
          />
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.ground },
  content: { paddingHorizontal: space.screen, gap: space[4] },
  contentWide: { width: '100%', maxWidth: 640, alignSelf: 'center', paddingHorizontal: space[6] },
  contentDesktop: { maxWidth: 1040, gap: space[6] },
  body: { gap: space[4] },
  columns: { flexDirection: 'row', alignItems: 'flex-start', gap: 32 },
  coverCol: { flex: 1 },
  formCol: { flex: 1.2 },
  coverDesktop: { height: 320 },
  topBar: { flexDirection: 'row', alignItems: 'center', gap: space[3] },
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
  h1: { ...type.pageTitle, color: colors.ink },
  // Phone and tablet: short enough that the form starts in view, the name field right under it.
  cover: { height: 150, borderRadius: radius.card },
  coverLabel: {
    position: 'absolute',
    start: 14,
    end: 14,
    bottom: 14,
    paddingVertical: space[3],
    paddingHorizontal: space[4],
    borderRadius: 20,
    // 0.55 and opaque text: the caption over the sun reaches 4.74:1 (was 3.19).
    backgroundColor: 'rgba(26,24,51,0.6)',
    gap: 2,
  },
  coverName: { ...type.sectionTitle, color: colors.onPrimary },
  coverDates: { ...type.caption, color: colors.onPrimary },
  section: { gap: space[3] },
  sectionHead: { gap: space[1] },
  h2: { ...type.itemTitle, color: colors.ink },
  h3: { ...type.itemTitle, color: colors.ink },
  hint: { ...type.caption, color: colors.inkMuted },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: space[2] },
  // Strict two columns, so a lone last tile stays half width (NewTripV2 grid). Any wider and the
  // two don't fit beside their gap at 320px.
  tile: { width: '48.5%' },
  card: { ...surface, padding: space[5], gap: space[3] },
  field: { gap: space[2] },
  lastMeetup: { alignSelf: 'flex-start', maxWidth: '100%' },
  dates: { flexDirection: 'row', gap: space[2] },
  previewLine: { ...type.body, color: colors.ink },
  strong: { fontFamily: type.itemTitle.fontFamily },
  ctaWrap: { position: 'absolute', start: space.screen, end: space.screen },
});
