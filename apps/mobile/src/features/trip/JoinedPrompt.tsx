import { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { Icon } from '@/components/Icon';
import { Group } from '@/components/Rows';
import { PillButton } from '@/components/PillButton';
import { andMore, he } from '@/i18n/he';
import type { Picked } from '@/lib/joinPicks';
import { testId } from '@/lib/testId';
import { useTripAction } from '@/state/trips';
import { colors, space, type } from '@/theme';

import { Companions } from './CompanionsRow';
import type { TripView } from './derive';
import type { RidesView } from './rides';

/**
 * Right after joining a trip, once: who comes with me, what still has no one bringing it, and a
 * way to pick from those. `onPick` opens the list with more of them, filtered to what's missing;
 * any button calls `onClose`, which puts the card away for good on this device. To someone who
 * ticked things before joining it says what became of them instead of asking again.
 */
export function JoinedPrompt({
  tripId,
  view,
  rides,
  canSet,
  picked,
  live,
  onCompanions,
  onPick,
  onClose,
}: {
  tripId: string;
  view: TripView;
  rides: RidesView | undefined;
  /** Whether I can say who comes with me (`canSetCompanions`). */
  canSet: boolean;
  picked: Picked | undefined;
  /** Whether my count is the one read out when it changes. */
  live: boolean;
  onCompanions: () => void;
  onPick: (list: 'bring' | 'buy') => void;
  onClose: () => void;
}) {
  const act = useTripAction(tripId);
  // Once touched, the stepper stays at 0 too, so it doesn't vanish under the finger.
  const [stepper, setStepper] = useState(false);
  const missing = view.glance.missing.length;
  const bring = view.glance.missing.filter((i) => i.list === 'bring').length;
  const has = picked === 'all' || picked === 'some';
  // Whoever already took something is done unless they want more.
  const asking = missing > 0 && !has;
  const mine = view.glance.mine.map((i) => ({
    name: i.name,
    quantity: view.myQuantity(i.id),
  }));
  const pick = () => {
    onClose();
    onPick(bring >= missing - bring ? 'bring' : 'buy');
  };
  // One tree whether or not something is missing, so the stepper and its focus stay as that changes.
  return (
    <Group gap={space[3]} style={styles.card}>
      <View style={styles.header} accessibilityLiveRegion="polite">
        <Icon name="userPlus" color={colors.primaryStrong} />
        <View style={styles.texts}>
          <Text style={styles.title}>{he.joined.title}</Text>
          {has ? (
            <View style={styles.mine} {...testId('joined-mine')}>
              <Text style={styles.text}>{he.joined.mine}</Text>
              {/* A line each, so long names stay apart. The name has its own direction: in a
                  right-to-left line, an English one would lose its beginning. */}
              {mine.slice(0, NAMED).map((i, at) => (
                <View key={at} style={styles.thing}>
                  <Text style={[styles.text, styles.name]} numberOfLines={1}>
                    {i.name}
                  </Text>
                  {i.quantity > 1 && <Text style={styles.text}>{he.split.times(i.quantity)}</Text>}
                </View>
              ))}
              {mine.length > NAMED && (
                <Text style={styles.text}>{andMore(mine.length - NAMED)}</Text>
              )}
              {picked === 'some' && <Text style={styles.text}>{he.joined.someTaken}</Text>}
            </View>
          ) : (
            <Text style={styles.text} {...testId(picked && 'joined-mine')}>
              {text(picked, missing)}
            </Text>
          )}
        </View>
      </View>
      {canSet && (
        <Companions
          idPrefix="joined-companions"
          live={live}
          rides={rides!}
          view={view}
          act={act}
          stepper={stepper}
          onUse={() => {
            setStepper(true);
            onCompanions();
          }}
        />
      )}
      <View style={styles.actions}>
        <PillButton
          label={asking ? he.joined.pick : he.joined.done}
          {...testId(asking ? 'joined-pick' : 'joined-done')}
          onPress={asking ? pick : onClose}
          style={styles.grow}
        />
        {missing > 0 && (
          <PillButton
            label={has ? he.joined.more : he.joined.later}
            variant="text"
            {...testId(has ? 'joined-more' : 'joined-later')}
            onPress={has ? pick : onClose}
          />
        )}
      </View>
    </Group>
  );
}

/** Past this many of my things, the card only counts the rest. */
const NAMED = 3;

function text(picked: 'none' | 'failed' | undefined, missing: number) {
  const words = he.joined;
  const today = missing > 0 ? words.text(missing) : words.nothingMissing;
  if (!picked) return today;
  if (missing === 0) return words.allTakenNoMore;
  return picked === 'failed' ? words.picksFailed : `${words.allTaken} ${today}`;
}

const styles = StyleSheet.create({
  card: { paddingHorizontal: space[2] },
  header: { flexDirection: 'row', alignItems: 'flex-start', gap: space[3] },
  texts: { flex: 1, gap: space[1] },
  title: { ...type.row, color: colors.ink },
  text: { ...type.caption, color: colors.inkMuted },
  mine: { gap: space[1] },
  thing: { flexDirection: 'row', gap: space[1] },
  name: { color: colors.ink, flexShrink: 1 },
  actions: { flexDirection: 'row', gap: space[2] },
  grow: { flexGrow: 1 },
});
