import { formatShekel } from '@yallist/domain';
import { Link } from 'expo-router';
import { useState } from 'react';
import { Pressable, StyleSheet, Text, useWindowDimensions, View } from 'react-native';

import { AvatarStack } from '@/components/Avatar';
import { Countdown } from '@/components/Countdown';
import { Cover } from '@/components/Cover';
import { StatusRing } from '@/components/StatusRing';
import { TripTile } from '@/components/TripTile';
import { toAvatar } from '@/features/trip/derive';
import {
  fitNames,
  he,
  missingCount,
  missingNames,
  openTransfers,
  participants,
  peopleNames,
} from '@/i18n/he';
import { formatRange, monthName } from '@/lib/dates';
import { testId } from '@/lib/testId';
import { useMe } from '@/state/store';
import type { TripSummary } from '@/state/types';
import { colors, space, surface, type } from '@/theme';

import { cardGlance } from './cardGlance';

/**
 * An upcoming trip: its scene with the countdown, then name and dates, one line with what's missing
 * and what's mine, and who's in. `now` comes from `useToday()`. The `next` trip also names the
 * first few missing items.
 */
export function TripCard({
  data,
  now,
  next = false,
}: {
  data: TripSummary;
  now: string;
  next?: boolean;
}) {
  const { trip, itemCount } = data;
  const { shared, missing, mine, missingNames: names } = cardGlance(data);
  const [pressed, press] = usePressed();
  const narrow = useWindowDimensions().width < 360;
  const me = useMe().userId;
  // The transfers here are only mine: what I'm owed less what I owe.
  const balance = data.transfers.reduce(
    (sum, t) => sum + (t.to === me ? t.amountAgorot : t.from === me ? -t.amountAgorot : 0),
    0,
  );
  return (
    <Link href={{ pathname: '/trips/[tripId]', params: { tripId: trip.id } }} asChild>
      <Pressable
        {...press}
        style={pressed ? styles.cardPressed : styles.card}
        accessibilityRole="link"
        {...testId(next ? 'home-next-trip' : undefined)}
      >
        <Cover scene={trip.cover} style={styles.cover} testID={`trip-card-cover-${trip.cover}`}>
          <View style={styles.countdown}>
            <Countdown startsOn={trip.startsOn} endsOn={trip.endsOn} now={now} />
          </View>
        </Cover>
        <View style={styles.body}>
          <View style={styles.texts}>
            <Text style={styles.name}>{trip.name}</Text>
            <Text style={styles.caption}>{formatRange(trip.startsOn, trip.endsOn)}</Text>
            {/* Where I stand, so it's known without opening the trip. */}
            {balance !== 0 && (
              <Text
                style={[styles.balance, { color: balance > 0 ? colors.owed : colors.brandStrong }]}
                {...testId('trip-card-balance')}
              >
                {balance > 0
                  ? he.home.owedToMe(formatShekel(balance))
                  : he.home.iOwe(formatShekel(-balance))}
              </Text>
            )}
          </View>
          {itemCount === 0 ? (
            <Text style={styles.caption}>{he.home.noItems}</Text>
          ) : shared === 0 ? (
            <Text style={styles.caption}>{he.trip.onlyPersonal}</Text>
          ) : (
            <View style={styles.glance}>
              <Text style={styles.line} {...testId('trip-card-glance')}>
                {whole(missing === 0 ? he.trip.allCovered : missingCount(missing))}
                {mine > 0 && (
                  <>
                    <Text style={styles.dot}> · </Text>
                    <Text style={styles.mine}>{whole(he.status.mineQty(mine))}</Text>
                  </>
                )}
              </Text>
              {next && missing > 0 && (
                <Text style={styles.missing}>
                  {missingNames(fitNames(names, narrow ? 40 : 55), missing)}
                </Text>
              )}
            </View>
          )}
          <AvatarStack
            people={data.members.map(toAvatar)}
            max={4}
            label={peopleNames(data.members.map((m) => m.displayName))}
          />
        </View>
      </Pressable>
    </Link>
  );
}

/** Pressed as state: a style function or array on a `Link asChild` breaks on web (see `past`). */
function usePressed() {
  const [pressed, setPressed] = useState(false);
  return [
    pressed,
    { onPressIn: () => setPressed(true), onPressOut: () => setPressed(false) },
  ] as const;
}

/** Keeps a count beside its word, so the line breaks only between its halves. */
const whole = (text: string) => text.replaceAll(' ', '\u00a0');

/** A past trip as one row: my open transfers under its name, or a check once I'm settled up. */
export function PastTripRow({ data }: { data: TripSummary }) {
  const { trip } = data;
  // Already only the transfers I'm part of.
  const open = data.transfers.length;
  const [pressed, press] = usePressed();
  return (
    <Link href={{ pathname: '/trips/[tripId]', params: { tripId: trip.id } }} asChild>
      <Pressable
        {...press}
        style={pressed ? styles.pastPressed : styles.past}
        accessibilityRole="link"
        {...testId('home-past-trip')}
      >
        <TripTile template={trip.template} />
        <View style={styles.texts}>
          <Text style={styles.progressText}>{trip.name}</Text>
          <Text style={styles.caption}>
            {monthName(trip.startsOn)} · {participants(data.members.length)}
          </Text>
          {open > 0 && <Text style={styles.transfers}>{openTransfers(open)}</Text>}
        </View>
        {open === 0 && <StatusRing state="done" label={he.home.pastSettled} />}
      </Pressable>
    </Link>
  );
}

const card = { ...surface, overflow: 'hidden' } as const;
// One object, not `[card, past]`: an array style on the `Link asChild` Pressable reaches the DOM
// as indexed keys on web and crashes the home screen (YALLIST-APP-1).
const past = {
  ...card,
  flexDirection: 'row',
  alignItems: 'center',
  gap: space[4],
  padding: space[5],
} as const;

const styles = StyleSheet.create({
  card,
  cardPressed: { ...card, opacity: 0.75 },
  past,
  pastPressed: { ...past, opacity: 0.75 },
  cover: { height: 88 },
  countdown: { position: 'absolute', top: space[3], start: space[3] },
  body: { padding: space[5], gap: space[4] },
  texts: { flex: 1, gap: space[1] },
  name: { ...type.sectionTitle, color: colors.ink },
  caption: { ...type.caption, color: colors.inkMuted },
  balance: { ...type.caption, fontFamily: type.itemTitle.fontFamily },
  glance: { gap: space[1] },
  line: { ...type.itemTitle, color: colors.ink },
  dot: { color: colors.inkMuted },
  mine: { color: colors.brandStrong },
  missing: { ...type.caption, color: colors.ink },
  progressText: { ...type.itemTitle, color: colors.ink },
  transfers: { ...type.caption, fontFamily: type.itemTitle.fontFamily, color: colors.brandStrong },
});
