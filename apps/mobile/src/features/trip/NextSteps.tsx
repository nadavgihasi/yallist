import { StyleSheet, Text, View } from 'react-native';

import { Icon } from '@/components/Icon';
import { PillButton } from '@/components/PillButton';
import { NextCard } from '@/components/Rows';
import { Tap } from '@/components/Tap';
import { he, missingCount } from '@/i18n/he';
import { isolate } from '@/lib/bidi';
import { open } from '@/lib/open';
import { testId } from '@/lib/testId';
import type { TripData } from '@/state/types';
import { colors, space, type } from '@/theme';

import type { TripView } from './derive';
import { neededText } from './labels';
import { missingSteps } from './nextSteps';
import type { PlanRide } from './plan';
import { justClaimed, useClaim } from './useClaim';

/**
 * The trip's one white card: what is open for me first, as only I can settle it, then what nobody
 * has taken yet, each a tap away, and the way to all of it. Nothing with nothing to do.
 */
export function NextSteps({
  data,
  view,
  ride,
  ridesOpen = false,
  onRide,
  missing,
  quiet = false,
  onMissing,
}: {
  data: TripData;
  view: TripView;
  /** My own gap: cars have room for me and I haven't said how I come. */
  ride?: PlanRide;
  ridesOpen?: boolean;
  onRide?: () => void;
  /** Whether to offer what's missing. */
  missing: boolean;
  /** The screen's filled button is elsewhere. */
  quiet?: boolean;
  onMissing: () => void;
}) {
  const tripId = data.trip.id;
  const count = missing ? view.glance.missing.length : 0;
  const steps = missingSteps(view, data.claims, view.me, ride ? 1 : 2);
  // Taken, it leaves the card and the next one comes up: say what it was, with a way back.
  const claim = useClaim(tripId, data, () => false);
  if (!ride && count === 0) return null;
  return (
    <View style={styles.card}>
      <NextCard gap={0}>
        {ride && (
          // One target: the words and what looks like a button.
          <Tap
            state={{ expanded: ridesOpen }}
            onPress={onRide}
            testID="plan-ride"
            style={({ pressed }) => [styles.step, pressed && styles.pressed]}
          >
            <View style={styles.texts}>
              <Text style={styles.caption}>{he.next.seats(ride.free)}</Text>
              <Text style={styles.lead}>{ride.line}</Text>
            </View>
            <View style={[styles.act, (quiet || ridesOpen) && styles.actOpen]}>
              <Text style={[styles.actText, (quiet || ridesOpen) && styles.actTextOpen]}>
                {he.rides.choose}
              </Text>
            </View>
          </Tap>
        )}
        {count > 0 &&
          steps.map(({ item, take }, at) => {
            const buy = item.list === 'buy';
            const act = buy ? he.trip.claimBuy : he.trip.claimBring;
            const needed = neededText(item);
            // Not the second tap of a double tap: this one came up under the finger.
            const show = () =>
              !justClaimed() &&
              open({
                pathname: '/trips/[tripId]/items/[itemId]',
                params: { tripId, itemId: item.id },
              });
            return (
              <View key={item.id} style={[styles.step, (ride || at > 0) && styles.divided]}>
                <Tap
                  onPress={show}
                  style={({ pressed }) => [styles.texts, pressed && styles.pressed]}
                  testID={`next-item-${item.list}`}
                >
                  <Text style={styles.caption}>
                    {view.status(item).kind === 'partial'
                      ? missingCount(missingOf(item, data))
                      : buy
                        ? he.next.nobodyBuys
                        : he.next.nobodyBrings}
                  </Text>
                  <Text style={ride || at > 0 ? styles.name : styles.lead}>
                    {item.name}
                    {!!needed && (
                      <Text style={styles.needed}>
                        {`\u00a0${isolate(needed.replaceAll(' ', '\u00a0'))}`}
                      </Text>
                    )}
                  </Text>
                </Tap>
                <PillButton
                  label={take === undefined ? he.next.howMany : act}
                  accessibilityLabel={
                    take === undefined
                      ? `${he.trip.take.howMany[item.list]} ${item.name}`
                      : he.trip.ringClaim(act, item.name)
                  }
                  variant="pill"
                  onPress={() =>
                    take === undefined ? show() : !justClaimed() && claim(item, take, true)
                  }
                  {...testId('next-take')}
                />
              </View>
            );
          })}
        {count > 0 && (
          <View style={[styles.all, styles.divided]}>
            <Tap
              onPress={onMissing}
              label={he.hero.openMissing(missingCount(count))}
              style={({ pressed }) => [styles.toAll, pressed && styles.pressed]}
              testID="trip-hero-missing"
            >
              <Text style={styles.allText}>{he.next.all(count)}</Text>
              <Icon name="chevronEnd" size={18} strokeWidth={2.5} color={colors.primaryStrong} />
            </Tap>
          </View>
        )}
      </NextCard>
    </View>
  );
}

const missingOf = (item: TripData['items'][number], data: TripData) =>
  item.quantityNeeded -
  data.claims.reduce((n, c) => (c.itemId === item.id ? n + c.quantity : n), 0);

const styles = StyleSheet.create({
  card: { paddingVertical: space[2] },
  step: { flexDirection: 'row', alignItems: 'center', gap: space[3], paddingVertical: space[2] },
  divided: { borderTopWidth: 1, borderTopColor: colors.line },
  texts: { flex: 1, minWidth: 0, justifyContent: 'center' },
  caption: { ...type.caption, color: colors.inkMuted },
  lead: { ...type.nextStep, color: colors.ink },
  name: { ...type.row, color: colors.ink },
  needed: { ...type.body, color: colors.inkMuted },
  // The screen's one filled button: only I can choose my seat.
  act: {
    minHeight: 46,
    justifyContent: 'center',
    paddingHorizontal: space[5],
    borderRadius: 23,
    backgroundColor: colors.primary,
  },
  actOpen: { backgroundColor: colors.ground },
  actText: { ...type.button, color: colors.onPrimary },
  actTextOpen: { color: colors.primaryStrong },
  all: { flexDirection: 'row', alignItems: 'center', minHeight: 52, marginBottom: -space[1] },
  toAll: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 6 },
  allText: { ...type.action, color: colors.primaryStrong },
  pressed: { opacity: 0.7 },
});
