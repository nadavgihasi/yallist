import type { CoverId } from '@yallist/domain';
import { StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { AvatarStack } from '@/components/Avatar';
import { COVERS } from '@/components/coverScenes';
import { Icon } from '@/components/Icon';
import { Logo } from '@/components/Logo';
import { PillButton } from '@/components/PillButton';
import { homeScene, PANEL_NAME_TOP, panelScene, titleStep } from '@/components/scene/geometry';
import { NightGround } from '@/components/scene/NightGround';
import { Scene } from '@/components/scene/Scene';
import { sunOf, type Sun } from '@/components/scene/sun';
import { Tap } from '@/components/Tap';
import { toAvatar } from '@/features/trip/derive';
import { ProfileButton } from '@/features/profile/ProfileButton';
import { headcountOf, he } from '@/i18n/he';
import { formatRange } from '@/lib/dates';
import { open } from '@/lib/open';
import { testId } from '@/lib/testId';
import type { TripSummary } from '@/state/types';
import { avatarSize, colors, fonts, space, type } from '@/theme';

/** With no trip ahead: the app's own evening, its sun high and saying nothing. */
const NO_TRIP: { cover: CoverId; sun: Sun } = { cover: 'camp', sun: { days: 12, label: '' } };

const openTrip = (data: TripSummary) =>
  open({ pathname: '/trips/[tripId]', params: { tripId: data.trip.id } });

/** The top of home on a phone: the nearest trip's place under its sun, which opens it. */
export function HomeTop({
  next,
  now,
  width,
  inset,
}: {
  next?: TripSummary;
  now: string;
  width: number;
  inset: number;
}) {
  const { height, hz, disc } = homeScene(width);
  const { cover, sun } = next
    ? { cover: next.trip.cover, sun: sunOf(next.trip.startsOn, next.trip.endsOn, now) }
    : NO_TRIP;
  const scene = (
    <Scene
      cover={cover}
      sun={sun}
      width={width}
      height={height + inset}
      hz={hz + inset}
      disc={{ ...disc, top: disc.top + inset }}
      animate
    />
  );
  const step = next && titleStep(next.trip.name, width - 130);
  // One line on the narrowest phone, where two would push what to do off the screen.
  const title = step && type.tripTitle[step === 'lg' && width < 360 ? 'md' : step];
  return (
    <View>
      {next ? (
        <Tap
          role="link"
          label={[
            next.trip.name,
            sun.label,
            formatRange(next.trip.startsOn, next.trip.endsOn),
          ].join(', ')}
          onPress={() => openTrip(next)}
          testID="home-next-trip"
          // On the web a hovered link darkens, which would show the picture's edge on the paper.
          {...({ dataSet: { still: true } } as object)}
          style={({ pressed }) => pressed && styles.pressed}
        >
          <View {...testId(`trip-card-cover-${cover}`)}>{scene}</View>
          <View style={styles.titleRow}>
            <View style={styles.titles}>
              <Text style={[title, styles.title]}>{next.trip.name}</Text>
              <Text style={styles.dates}>{formatRange(next.trip.startsOn, next.trip.endsOn)}</Text>
            </View>
            <View style={styles.toTrip}>
              <Text style={styles.toTripText}>{he.home.toTrip}</Text>
              <Icon name="chevronEnd" size={18} strokeWidth={2.5} color={colors.primaryStrong} />
            </View>
          </View>
        </Tap>
      ) : (
        scene
      )}
      <View style={[styles.bar, { top: inset + space[2] }]} pointerEvents="box-none">
        <Brand dark={COVERS[cover].dark} />
        <ProfileButton />
      </View>
    </View>
  );
}

/** Home's panel on a wide window: the same, at full height, with who comes on the night ground. */
export function HomePanel({
  next,
  now,
  width,
}: {
  next?: TripSummary;
  now: string;
  width: number;
}) {
  const { height } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const name = next?.trip.name ?? '';
  const { title, ground, hz, disc } = panelScene(
    name,
    width,
    height - insets.top - insets.bottom,
    next ? 'home' : 'bare',
  );
  const { cover, sun } = next
    ? { cover: next.trip.cover, sun: sunOf(next.trip.startsOn, next.trip.endsOn, now) }
    : NO_TRIP;
  const color = COVERS[cover].dark ? colors.onPrimary : colors.ink;
  return (
    <View style={{ width, height }} {...testId(`trip-card-cover-${cover}`)}>
      <Scene
        cover={cover}
        sun={sun}
        width={width}
        height={height}
        hz={hz + insets.top}
        disc={{ ...disc, top: disc.top + insets.top }}
        wave={false}
        animate
      />
      <View style={[styles.panelBrand, { top: 18 + insets.top }]}>
        <Brand dark={COVERS[cover].dark} height={28} />
      </View>
      {next && (
        <>
          <View style={[styles.panelName, { top: PANEL_NAME_TOP + insets.top }]}>
            <Text
              style={[styles.panelTitle, { color, fontSize: title.size, lineHeight: title.line }]}
              accessibilityRole="header"
            >
              {name}
            </Text>
            <Text style={[styles.panelDates, { color }]}>
              {formatRange(next.trip.startsOn, next.trip.endsOn)}
            </Text>
            <PillButton
              label={he.home.toTrip}
              size="lg"
              wide
              style={styles.panelOpen}
              onPress={() => openTrip(next)}
              {...testId('home-next-trip')}
            />
          </View>
          <NightGround width={width} height={ground + insets.bottom}>
            <AvatarStack people={next.members.map(toAvatar)} max={6} size={avatarSize.md} />
            <Text style={styles.coming}>{headcountOf(next.members.length, next.peopleCount)}</Text>
          </NightGround>
        </>
      )}
    </View>
  );
}

/** The logo is drawn in ink: on a night sky it stands on a piece of paper. */
function Brand({ dark, height = 34 }: { dark?: boolean; height?: number }) {
  return (
    <View style={dark && styles.brandPaper}>
      <Logo height={height} />
    </View>
  );
}

const styles = StyleSheet.create({
  pressed: { opacity: 0.85 },
  bar: {
    position: 'absolute',
    start: space.screen,
    end: space[4],
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  brandPaper: {
    backgroundColor: colors.ground,
    borderRadius: 999,
    paddingHorizontal: space[4],
    paddingVertical: space[1],
  },
  titleRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: space[3],
    paddingHorizontal: space.screen,
    paddingTop: space[2],
    paddingBottom: space[2],
  },
  titles: { flex: 1, minWidth: 0, gap: 2 },
  title: { color: colors.ink, writingDirection: 'rtl' },
  dates: { ...type.caption, color: colors.inkMuted },
  toTrip: { flexDirection: 'row', alignItems: 'center', gap: 6, minHeight: space.touch },
  toTripText: { ...type.action, color: colors.primaryStrong },
  panelBrand: { position: 'absolute', start: space[6] },
  panelName: {
    position: 'absolute',
    start: space[6],
    end: space[6],
    gap: 5,
  },
  panelTitle: { fontFamily: fonts.black, letterSpacing: -0.6, writingDirection: 'rtl' },
  panelDates: { fontFamily: fonts.bold, fontSize: 15, lineHeight: 20 },
  panelOpen: { marginTop: space[3] },
  coming: { ...type.body, color: colors.onPrimary },
});
