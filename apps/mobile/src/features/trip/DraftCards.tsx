import { formatShekel, parseShekel } from '@yallist/domain';
import { useFocusEffect } from 'expo-router';
import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { Icon } from '@/components/Icon';
import { Card } from '@/components/ListGroup';
import { PillButton } from '@/components/PillButton';
import { he } from '@/i18n/he';
import { testId } from '@/lib/testId';
import { allDrafts, dropDraft, subscribeDrafts, type MoneyDraft } from '@/state/moneyDrafts';
import { useTripPending } from '@/state/trips';
import type { TripData } from '@/state/types';
import { colors, space, type } from '@/theme';

import type { TripView } from './derive';
import { openDraft, settleArrived } from './sendDraft';

/** What the API didn't take, on top of the money tab until it's fixed or thrown away. */
export function DraftCards({ data, view }: { data: TripData; view: TripView }) {
  const all = useSyncExternalStore(subscribeDrafts, allDrafts, allDrafts);
  const drafts = all.filter((d) => d.refused && d.tripId === data.trip.id);

  // The trip may have it all the same, once it loads again: only the answer was lost. While a
  // change is on its way the trip shows it as if it were saved, a refused edit included.
  const pending = useTripPending(data.trip.id);
  useEffect(() => {
    if (pending) return;
    for (const d of all) if (d.refused && d.tripId === data.trip.id) settleArrived(d, data);
  }, [all, data, pending]);

  return drafts.map((d) => <DraftCard key={d.id} draft={d} view={view} />);
}

function DraftCard({ draft, view }: { draft: MoneyDraft; view: TripView }) {
  const [asking, setAsking] = useState(false);
  // A double tap opens one form.
  const opened = useRef(false);
  useFocusEffect(
    useCallback(() => {
      opened.current = false;
    }, []),
  );
  const amount = formatShekel(parseShekel(draft.amount) ?? 0);
  const what =
    draft.kind === 'expense'
      ? draft.what.trim()
      : draft.kind === 'run'
        ? he.shop.finish.expense
        : he.payment.sentence(
            he.payment.fromName(view.displayNameOf(draft.from)),
            he.payment.toName(view.displayNameOf(draft.to)),
          );
  const photo = draft.kind !== 'payment' && !!draft.receipt;
  return (
    <View {...testId('money-draft')}>
      <Card gap={space[3]}>
        <View style={styles.head}>
          <Icon name="alert" size={20} color={colors.brandStrong} />
          <View style={styles.text}>
            <Text style={styles.title} accessibilityRole="header">
              {he.drafts.title(what, amount)}
            </Text>
            <Text style={styles.caption}>{photo ? he.drafts.keptPhoto : he.drafts.kept}</Text>
          </View>
        </View>
        {asking && (
          <Text style={styles.ask} accessibilityRole="alert">
            {he.drafts.dropAsk}
          </Text>
        )}
        <View style={styles.actions}>
          <PillButton
            label={he.drafts.fix}
            variant="soft"
            size="sm"
            accessibilityLabel={`${he.drafts.fix}: ${what}, ${amount}`}
            onPress={() => {
              if (opened.current) return;
              opened.current = true;
              openDraft(draft.id);
            }}
            {...testId('money-draft-fix')}
          />
          <PillButton
            label={asking ? he.drafts.dropYes : he.drafts.drop}
            variant={asking ? 'danger' : 'quiet'}
            size="sm"
            accessibilityLabel={`${asking ? he.drafts.dropYes : he.drafts.drop}: ${what}, ${amount}`}
            onPress={() => (asking ? dropDraft(draft.id) : setAsking(true))}
            {...testId('money-draft-drop')}
          />
          {asking && (
            <PillButton
              label={he.drafts.dropNo}
              variant="quiet"
              size="sm"
              onPress={() => setAsking(false)}
            />
          )}
        </View>
      </Card>
    </View>
  );
}

/** Over the save button of a form that was reopened: why it's back. */
export function DraftReason({ runOver = false }: { runOver?: boolean }) {
  return (
    <Text style={styles.reason} {...testId('money-draft-reason')}>
      {runOver ? he.drafts.runOver : he.drafts.reason}
    </Text>
  );
}

const styles = StyleSheet.create({
  head: { flexDirection: 'row', gap: space[3] },
  text: { flex: 1, gap: 2 },
  title: { ...type.itemTitle, color: colors.ink },
  caption: { ...type.caption, color: colors.inkMuted },
  ask: { ...type.caption, color: colors.brandStrong },
  actions: { flexDirection: 'row', flexWrap: 'wrap', gap: space[2] },
  reason: { ...type.caption, color: colors.brandStrong, textAlign: 'center' },
});
