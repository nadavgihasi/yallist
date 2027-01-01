import { formatShekel } from '@yallist/domain';
import { Link } from 'expo-router';
import { useState } from 'react';
import { Pressable, StyleSheet, Text, useWindowDimensions, View } from 'react-native';

import { AvatarStack } from '@/components/Avatar';
import { Countdown } from '@/components/Countdown';
import { Cover } from '@/components/Cover';
import { StatusRing } from '@/components/StatusRing';
import { toAvatar } from '@/features/trip/derive';
import { myBalance } from '@/features/trip/settle';
import {
  fitNames,
  headcountOf,
  he,
  missingCount,
  missingNames,
  openTransfers,
  peopleNames,
} from '@/i18n/he';
import { formatRange, monthName } from '@/lib/dates';
import { testId } from '@/lib/testId';
import { useMe } from '@/state/store';
import type { TripSummary } from '@/state/types';
import { colors, radius, space, surface, type } from '@/theme';

import { cardGlance } from './cardGlance';
import { nextStep } from './nextStep';
import { NextStepRow } from './NextStepRow';

/**
 * An upcoming trip: its scene with the countdown, then name and dates, one line with what's missing
 * and what's mine, and who's in. `now` comes from `useToday()`. The `next` trip also names the
 * first few missing items, and what I should do about it.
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
  const balance = myBalance(data.transfers, me);
  const step = next ? nextStep(data, now, me) : undefined;
  const link = (
    <Link href={{ pathname: '/trips/[tripId]', params: { tripId: trip.id } }} asChild>
      <Pressable
        {...press}
        style={
          step ? (pressed ? styles.pressed : undefined) : pressed ? styles.cardPressed : styles.card
        }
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
            {balance !== 0 && <Balance balance={balance} testID="trip-card-balance" />}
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
  if (!step) return link;
  return (
    // Side by side: a link inside another can't be reached by screen readers.
    <View style={styles.card}>
      {link}
      <NextStepRow tripId={trip.id} step={step} />
    </View>
  );
}

/** What I'm owed, or what I have to send. */
function Balance({ balance, testID }: { balance: number; testID: string }) {
  return (
    <Text
      style={[styles.balance, { color: balance > 0 ? colors.owed : colors.brandStrong }]}
      {...testId(testID)}
    >
      {balance > 0 ? he.home.owedToMe(formatShekel(balance)) : he.home.iOwe(formatShekel(-balance))}
    </Text>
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

/**
 * A past trip as one row, with a piece of its cover as the recap has it: what I still have to send
 * or get under its name, or a check once none of my transfers is open.
 */
export function PastTripRow({ data }: { data: TripSummary }) {
  const { trip } = data;
  // Already only the transfers I'm part of.
  const open = data.transfers.length;
  const balance = myBalance(data.transfers, useMe().userId);
  const [pressed, press] = usePressed();
  return (
    <Link href={{ pathname: '/trips/[tripId]', params: { tripId: trip.id } }} asChild>
      <Pressable
        {...press}
        style={pressed ? styles.pastPressed : styles.past}
        accessibilityRole="link"
        {...testId('home-past-trip')}
      >
        <Cover scene={trip.cover} style={styles.thumb} />
        <View style={styles.texts}>
          <Text style={styles.progressText}>{trip.name}</Text>
          <Text style={styles.caption}>
            {monthName(trip.startsOn)} · {headcountOf(data.members.length, data.peopleCount)}
          </Text>
          {balance !== 0 ? (
            <Balance balance={balance} testID="past-trip-balance" />
          ) : (
            // Transfers that net to nothing are still to be made.
            open > 0 && <Text style={styles.transfers}>{openTransfers(open)}</Text>
          )}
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
  pressed: { opacity: 0.75 },
  cardPressed: { ...card, opacity: 0.75 },
  past,
  pastPressed: { ...past, opacity: 0.75 },
  cover: { height: 88 },
  thumb: { width: 56, height: 56, borderRadius: 56 * radius.iconRatio },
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
