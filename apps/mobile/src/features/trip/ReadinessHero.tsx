import { Pressable, StyleSheet, Text, View } from 'react-native';

import { Icon } from '@/components/Icon';
import { Card } from '@/components/ListGroup';
import { ProgressRing } from '@/components/ProgressRing';
import { firstNames, he, missingCount, openTransfers } from '@/i18n/he';
import { countdown } from '@/lib/dates';
import { missingMessage } from '@/lib/share';
import { shareToWhatsApp } from '@/lib/shareToWhatsApp';
import { testId } from '@/lib/testId';
import { tripInviteUrl } from '@/lib/tripInviteUrl';
import type { TripData } from '@/state/types';
import { colors, radius, size, space, type } from '@/theme';

import type { TripView } from './derive';

/**
 * The top of a trip: how ready it is, what's mine, and one way to act: open what's missing (or
 * invite, while you're alone), or send the missing list to WhatsApp. Who's in is beside the
 * trip's name, and the countdown on its cover.
 */
export function ReadinessHero({
  data,
  view,
  me,
  now,
  onMissing,
  onMine,
  onInvite,
}: {
  data: TripData;
  view: TripView;
  me: string;
  now: string;
  onMissing: () => void;
  /** Opens the list on what's mine: the line names only the first few. */
  onMine: () => void;
  onInvite: () => void;
}) {
  const { trip } = data;
  const { phase } = countdown(trip.startsOn, trip.endsOn, now);
  // Bring list first, each in list order.
  const { shared, mine } = view.glance;
  const missing = [...view.glance.missing]
    .sort((a, b) => (a.list === b.list ? 0 : a.list === 'bring' ? -1 : 1))
    .map((i) => i.name);
  const onlyPersonal = view.items.length > 0 && shared.length === 0;
  const solo = view.active.length === 1;
  // The first few and `ועוד 11`, not every name over three lines.
  const mineNames = firstNames(mine.map((i) => i.name));
  const myTransfers = view.transfers.filter((t) => t.from === me || t.to === me).length;

  let action;
  if (phase === 'after') {
    action = (
      <Text style={styles.line}>
        {myTransfers > 0 ? openTransfers(myTransfers) : he.money.settled}
      </Text>
    );
  } else if (solo) {
    action = (
      <Cta label={he.hero.solo} icon="userPlus" testID="trip-hero-invite" onPress={onInvite} />
    );
  } else if (missing.length > 0) {
    action = (
      <Cta
        label={he.hero.missing(
          missingCount(missing.length),
          missing.slice(0, 3),
          missing.length > 3,
        )}
        testID="trip-hero-missing"
        onPress={onMissing}
      />
    );
  } else {
    action = (
      <Text style={styles.line}>{onlyPersonal ? he.trip.onlyPersonal : he.trip.allCovered}</Text>
    );
  }

  return (
    <Card gap={space[3]}>
      {shared.length > 0 && (
        <View style={styles.top}>
          <View style={styles.texts}>
            {mine.length > 0 ? (
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={he.hero.mineLabel(mineNames)}
                {...testId('trip-hero-mine')}
                onPress={onMine}
                style={({ pressed }) => pressed && styles.pressed}
              >
                <Text style={styles.mine} numberOfLines={2}>
                  {he.home.mine}
                  {mineNames}
                </Text>
              </Pressable>
            ) : (
              <Text style={styles.covered}>
                {he.hero.covered(shared.length - missing.length, shared.length)}
              </Text>
            )}
          </View>
          <ProgressRing done={shared.length - missing.length} total={shared.length} />
        </View>
      )}
      <View style={styles.actions}>
        {action}
        {/* With nothing shared, the message would say that all is covered. */}
        {phase !== 'after' && !onlyPersonal && (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={he.hero.share}
            {...testId('trip-hero-share')}
            onPress={() =>
              shareToWhatsApp(
                missingMessage(
                  trip,
                  missing,
                  // The invite sheet's https link, not the app's own scheme (#210).
                  tripInviteUrl(data.inviteToken),
                ),
              )
            }
            style={({ pressed }) => [styles.share, pressed && styles.pressed]}
          >
            <Icon name="share" size={20} color={colors.primaryStrong} />
          </Pressable>
        )}
      </View>
    </Card>
  );
}

/** The tonal call to action, chevron at the end. */
function Cta({
  label,
  icon,
  testID,
  onPress,
}: {
  label: string;
  icon?: 'userPlus';
  testID: string;
  onPress: () => void;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      {...testId(testID)}
      onPress={onPress}
      style={({ pressed }) => [styles.cta, pressed && styles.pressed]}
    >
      {icon && <Icon name={icon} size={18} color={colors.primaryStrong} />}
      <Text style={styles.ctaText} numberOfLines={1}>
        {label}
      </Text>
      <Icon name="chevronEnd" size={18} color={colors.primaryStrong} strokeWidth={2.5} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  top: { flexDirection: 'row', alignItems: 'center', gap: space[4] },
  texts: { flex: 1 },
  covered: { ...type.caption, color: colors.inkMuted },
  mine: { ...type.caption, fontFamily: type.itemTitle.fontFamily, color: colors.brandStrong },
  actions: { flexDirection: 'row', alignItems: 'center', gap: space[2] },
  line: { ...type.itemTitle, color: colors.ink, flex: 1 },
  cta: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: space[2],
    minHeight: size.buttonSm,
    paddingHorizontal: space[4],
    paddingVertical: space[2],
    borderRadius: radius.card,
    backgroundColor: colors.primaryTint,
  },
  ctaText: { ...type.buttonSm, color: colors.primaryStrong, flex: 1 },
  share: {
    width: size.buttonSm,
    height: size.buttonSm,
    borderRadius: size.buttonSm / 2,
    backgroundColor: colors.primaryTint,
    alignItems: 'center',
    justifyContent: 'center',
  },
  pressed: { opacity: 0.75 },
});
