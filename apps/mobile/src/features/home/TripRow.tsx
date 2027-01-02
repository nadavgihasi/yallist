import { formatShekel } from '@yallist/domain';
import { StyleSheet, Text, View } from 'react-native';

import { Cover } from '@/components/Cover';
import { Icon } from '@/components/Icon';
import { StatusRing } from '@/components/StatusRing';
import { Tap } from '@/components/Tap';
import { myBalance } from '@/features/trip/settle';
import { headcountOf, he, openTransfers } from '@/i18n/he';
import { countdown, monthName } from '@/lib/dates';
import { open } from '@/lib/open';
import { testId } from '@/lib/testId';
import { useMe } from '@/state/store';
import type { TripSummary } from '@/state/types';
import { colors, space, type } from '@/theme';

/**
 * A trip after the nearest one, or one that is over (`past`): a piece of its cover, its name, when
 * and how many come, and what I still have to send or get.
 */
export function TripRow({
  data,
  now,
  past = false,
}: {
  data: TripSummary;
  now: string;
  past?: boolean;
}) {
  const { trip, members, peopleCount } = data;
  // Already only the transfers I'm part of.
  const transfers = data.transfers.length;
  const balance = myBalance(data.transfers, useMe().userId);
  const when = past ? monthName(trip.startsOn) : countdown(trip.startsOn, trip.endsOn, now).label;
  return (
    <Tap
      role="link"
      onPress={() => open({ pathname: '/trips/[tripId]', params: { tripId: trip.id } })}
      style={({ pressed }) => [styles.row, pressed && styles.pressed]}
      testID={past ? 'home-past-trip' : 'home-later-trip'}
    >
      <Cover scene={trip.cover} style={styles.thumb} />
      <View style={styles.texts}>
        <Text style={styles.name}>{trip.name}</Text>
        <Text style={styles.caption}>
          {when} · {headcountOf(members.length, peopleCount)}
        </Text>
        {balance !== 0 ? (
          <Text
            style={[styles.balance, { color: balance > 0 ? colors.owed : colors.brandStrong }]}
            {...testId(past ? 'past-trip-balance' : 'trip-card-balance')}
          >
            {balance > 0
              ? he.home.owedToMe(formatShekel(balance))
              : he.home.iOwe(formatShekel(-balance))}
          </Text>
        ) : (
          // Transfers that net to nothing are still to be made.
          transfers > 0 && <Text style={styles.balance}>{openTransfers(transfers)}</Text>
        )}
      </View>
      {past && transfers === 0 ? (
        <StatusRing state="done" label={he.home.pastSettled} />
      ) : (
        <Icon name="chevronEnd" size={20} color={colors.inkMuted} />
      )}
    </Tap>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space[3],
    minHeight: 76,
    paddingVertical: space[2],
  },
  pressed: { opacity: 0.75 },
  thumb: { width: 76, height: 58, borderRadius: 16 },
  texts: { flex: 1, minWidth: 0, gap: 2 },
  // An English name starts at the right too.
  name: { ...type.row, color: colors.ink, writingDirection: 'rtl' },
  caption: { ...type.caption, color: colors.inkMuted },
  balance: { ...type.caption, fontFamily: type.row.fontFamily, color: colors.brandStrong },
});
