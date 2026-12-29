import { formatShekel } from '@yallist/domain';
import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import { Pressable, StyleSheet, Text, useWindowDimensions, View } from 'react-native';

import { Avatar } from '@/components/Avatar';
import { Icon } from '@/components/Icon';
import { Card } from '@/components/ListGroup';
import { PillButton } from '@/components/PillButton';
import { andMore, fitNames, he, missingNames, openTransfers, peopleNames } from '@/i18n/he';
import { rtl, startsLtr } from '@/lib/bidi';
import { testId } from '@/lib/testId';
import { siteUrl } from '@/lib/tripInviteUrl';
import type { TripData } from '@/state/types';
import { avatarSize, colors, fonts, radius, size, space, type } from '@/theme';

import type { TripView } from './derive';
import { FitAmount } from './FitAmount';
import type { MoneyPart } from './parts';
import { PictureButton } from './PictureButton';
import type { ListTarget } from './plan';
import { FadeIn, rowStyles } from './PlanRows';
import { recapShareText, type Recap, type RecapSettle } from './recap';
import { ShareButton } from './ShareButton';
import { openLink } from './TripLinks';

/** How many people the card lists by what they took; the rest are behind its link. */
const TOOK_SHOWN = 4;

/** Trips whose faces already came in: once per trip while the app is open, not on every tab. */
const arrived = new Set<string>();

/** A finished trip, in about one screenshot: who was there, who took what, the money, photos. */
export function RecapCard({
  data,
  view,
  recap,
  onOpenList,
  onOpenMoney,
}: {
  data: TripData;
  view: TripView;
  recap: Recap;
  onOpenList: (target: ListTarget) => void;
  onOpenMoney: (part: MoneyPart) => void;
}) {
  const tripId = data.trip.id;
  const { people, took, total, settle, album } = recap;
  const { albumUrl } = data.trip;
  const more = took.length - TOOK_SHOWN;
  const story = recapShareText(data.trip, view, recap, siteUrl());

  return (
    <View {...testId('trip-recap')}>
      <Card gap={0} style={styles.card}>
        <View style={styles.band}>
          <Text style={styles.title} accessibilityRole="header">
            {he.recap.title}
          </Text>
          {story && (
            <ShareButton label={he.recap.share} id="trip-recap-share" message={story} onTint />
          )}
        </View>
        <View style={styles.body}>
          {people && <People tripId={tripId} view={view} people={people} />}
          <PictureButton tripId={tripId} id="recap-picture" variant="soft" />
          {took.length > 0 && (
            <View style={styles.block}>
              <Text style={styles.heading} accessibilityRole="header">
                {he.recap.took}
              </Text>
              {took.slice(0, TOOK_SHOWN).map((person) => (
                <Took key={person.userId} view={view} person={person} />
              ))}
              <Link
                label={
                  more > 0
                    ? `${he.recap.morePeople(more)} · ${he.recap.fullList}`
                    : he.recap.fullList
                }
                id="trip-recap-list"
                onPress={() => onOpenList(recap.list)}
              />
            </View>
          )}
          {(total !== undefined || settle) && (
            <View style={styles.block}>
              {total !== undefined && (
                <View>
                  <Text style={styles.caption}>{he.recap.spent}</Text>
                  <FitAmount agorot={total} fontSize={type.stat.fontSize} style={styles.total} />
                </View>
              )}
              {settle && <SettleRow settle={settle} onPress={() => onOpenMoney('settle')} />}
            </View>
          )}
          {recap.noExpenses && (
            <Link
              label={he.recap.noExpenses}
              id="trip-recap-money"
              onPress={() => onOpenMoney('expenses')}
            />
          )}
          {album === 'open' && albumUrl && (
            <PillButton
              label={he.links.album}
              variant="soft"
              size="lg"
              icon={<Icon name="image" size={20} color={colors.primaryStrong} />}
              onPress={() => openLink(albumUrl)}
              {...testId('trip-recap-album')}
            />
          )}
          {album === 'add' && (
            <View style={styles.block}>
              <Text style={styles.caption}>{he.links.albumEmpty}</Text>
              <PillButton
                label={he.links.addAlbum}
                variant="soft"
                size="sm"
                icon={<Icon name="plus" size={16} color={colors.primaryStrong} />}
                onPress={() =>
                  router.push({ pathname: '/trips/[tripId]/album', params: { tripId } })
                }
                style={styles.start}
                {...testId('trip-recap-add-album')}
              />
            </View>
          )}
          {recap.menu && (
            <Link
              label={he.meals.open}
              id="trip-recap-menu"
              quiet
              onPress={() => router.push({ pathname: '/trips/[tripId]/meals', params: { tripId } })}
            />
          )}
        </View>
      </Card>
    </View>
  );
}

/** Everyone's faces and how many came. Read out as the names, then the count. */
function People({
  tripId,
  view,
  people: { ids, count },
}: {
  tripId: string;
  view: TripView;
  people: NonNullable<Recap['people']>;
}) {
  // One row of circles, the "+N" among them.
  const max = useWindowDimensions().width < 360 ? 5 : 6;
  const [first] = useState(() => !arrived.has(tripId));
  useEffect(() => {
    arrived.add(tripId);
  }, [tripId]);
  const shown = ids.length > max ? ids.slice(0, max - 1) : ids;
  const extra = ids.length - shown.length;
  const faces = ids.length > 0 && (
    <View style={styles.faces} aria-hidden importantForAccessibility="no-hide-descendants">
      {shown.map((id) => (
        <Avatar key={id} person={view.avatarOf(id)} size={avatarSize.lg} />
      ))}
      {extra > 0 && (
        <View style={styles.more}>
          <Text style={styles.moreText}>+{extra}</Text>
        </View>
      )}
    </View>
  );
  return (
    <View
      accessible
      accessibilityLabel={[ids.length > 0 && peopleNames(ids.map(view.displayNameOf)), count]
        .filter(Boolean)
        .join(', ')}
      style={styles.block}
    >
      {faces && first ? <FadeIn rise={space[2]}>{faces}</FadeIn> : faces}
      <Text style={styles.caption}>{count}</Text>
    </View>
  );
}

/** One person and the first things they took. */
function Took({ view, person }: { view: TripView; person: Recap['took'][number] }) {
  const narrow = useWindowDimensions().width < 360;
  const name = view.nameOf(person.userId);
  const shown = fitNames(person.names, narrow ? 22 : 30);
  const more = person.names.length - shown.length;
  return (
    <View style={styles.took}>
      <Avatar person={view.avatarOf(person.userId)} size={avatarSize.sm} />
      <View style={styles.tookTexts}>
        <Text style={[styles.name, startsLtr(name) && rowStyles.ltr]} numberOfLines={1}>
          {name}
        </Text>
        <View style={[rowStyles.nameLine, styles.line]}>
          <Text style={[rowStyles.caption, rowStyles.cut]} numberOfLines={1}>
            {/* One name keeps its own direction, so an English one is cut at its end. */}
            {shown.length === 1 ? rtl(shown[0]!) : missingNames(shown, shown.length)}
          </Text>
          {/* Apart from the names, so a long one is cut and the count never is. */}
          {more > 0 && <Text style={[rowStyles.caption, rowStyles.lead]}>{andMore(more)}</Text>}
        </View>
      </View>
    </View>
  );
}

function settleText(settle: RecapSettle): string {
  switch (settle.kind) {
    case 'owe':
      return he.home.iOwe(formatShekel(settle.agorot));
    case 'owed':
      return he.home.owedToMe(formatShekel(settle.agorot));
    case 'square':
      return `${he.money.allSquare} · ${openTransfers(settle.open)}`;
    case 'settled':
      return he.recap.allSettled;
  }
}

const SETTLE_COLOR: Record<RecapSettle['kind'], string> = {
  owe: colors.brandStrong,
  owed: colors.owed,
  square: colors.ink,
  settled: colors.ink,
};

/** Where I stand, the whole row opening the settle-up view. */
function SettleRow({ settle, onPress }: { settle: RecapSettle; onPress: () => void }) {
  const text = settleText(settle);
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${text}. ${he.recap.toSettle}`}
      onPress={onPress}
      style={({ pressed }) => [styles.settle, pressed && rowStyles.pressed]}
      {...testId('trip-recap-settle')}
    >
      <View style={styles.standing}>
        {settle.kind === 'settled' && (
          <Icon name="check" size={18} color={colors.brand} strokeWidth={3} />
        )}
        <Text style={[styles.settleText, { color: SETTLE_COLOR[settle.kind] }]}>{text}</Text>
      </View>
      {/* Together, so it drops under a long text as one. */}
      <View style={styles.cta}>
        <Text style={styles.linkText}>{he.recap.toSettle}</Text>
        <Icon name="chevronEnd" size={16} color={colors.primaryStrong} />
      </View>
    </Pressable>
  );
}

function Link({
  label,
  id,
  quiet = false,
  onPress,
}: {
  label: string;
  id: string;
  quiet?: boolean;
  onPress: () => void;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      onPress={onPress}
      style={({ pressed }) => [styles.link, pressed && rowStyles.pressed]}
      {...testId(id)}
    >
      <Text style={[styles.linkText, quiet && styles.quiet]}>{label}</Text>
      <Icon name="chevronEnd" size={16} color={quiet ? colors.inkMuted : colors.primaryStrong} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  card: { padding: 0, overflow: 'hidden' },
  // As on the today card, which is never on screen with this one.
  band: {
    flexDirection: 'row',
    alignItems: 'center',
    minHeight: space.touch,
    paddingHorizontal: space[4],
    paddingVertical: space[2],
    backgroundColor: colors.illustration.sky,
  },
  title: { ...type.sectionTitle, color: colors.ink, flex: 1 },
  body: { padding: space[4], gap: space[4] },
  block: { gap: space[2] },
  heading: { ...type.label, color: colors.inkMuted },
  caption: { ...type.caption, color: colors.inkMuted },
  faces: { flexDirection: 'row', flexWrap: 'wrap', gap: space[2] },
  more: {
    width: avatarSize.lg,
    height: avatarSize.lg,
    borderRadius: avatarSize.lg / 2,
    backgroundColor: colors.primaryTint,
    borderWidth: 2,
    borderColor: colors.card,
    alignItems: 'center',
    justifyContent: 'center',
  },
  moreText: { fontFamily: fonts.extraBold, fontSize: 18, color: colors.primaryStrong },
  took: { flexDirection: 'row', alignItems: 'flex-start', gap: space[3] },
  // At the start, not stretched: an English name stays beside its face.
  tookTexts: { flex: 1, minWidth: 0, alignItems: 'flex-start' },
  name: { ...type.itemTitle, color: colors.ink, maxWidth: '100%' },
  line: { alignSelf: 'stretch' },
  // An amount alone has no letters to say which way it runs: without this it sits at the left.
  total: { ...type.stat, color: colors.ink, writingDirection: 'rtl' },
  settle: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    alignContent: 'center',
    justifyContent: 'space-between',
    columnGap: space[3],
    rowGap: space[1],
    minHeight: size.buttonLg,
    paddingVertical: space[2],
    paddingHorizontal: space[4],
    borderRadius: radius.input,
    // Not a tint: the green of an amount I'm owed is too faint on it.
    backgroundColor: colors.ground,
    borderWidth: 1,
    borderColor: colors.hairline,
  },
  standing: { flexDirection: 'row', alignItems: 'center', gap: space[2], flexShrink: 1 },
  settleText: { ...type.itemTitle, flexShrink: 1 },
  cta: { flexDirection: 'row', alignItems: 'center', gap: space[1], marginStart: 'auto' },
  link: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'flex-start',
    gap: space[1],
    minHeight: space.touch,
  },
  linkText: { ...type.buttonSm, color: colors.primaryStrong },
  quiet: { color: colors.inkMuted },
  start: { alignSelf: 'flex-start' },
});
