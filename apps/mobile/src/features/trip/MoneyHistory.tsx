import { router } from 'expo-router';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { EmptyState } from '@/components/EmptyState';
import { Icon } from '@/components/Icon';
import { PillButton } from '@/components/PillButton';
import { Skeleton } from '@/components/Skeleton';
import { he } from '@/i18n/he';
import { statusOf } from '@/lib/api';
import { testId } from '@/lib/testId';
import { useToday } from '@/lib/useToday';
import { useMoneyHistory, type MoneyEntry } from '@/state/moneyHistory';
import { colors, fonts, space, type } from '@/theme';

import { dayLabel } from './expenseDays';
import { historyDays, historyTarget, historyText } from './moneyHistoryText';

/** The trip's money history, by day: every state of it, and more a page at a time. */
export function MoneyHistory({
  tripId,
  me,
  nameOf,
}: {
  tripId: string;
  me: string;
  nameOf: (id: string) => string;
}) {
  const history = useMoneyHistory(tripId);
  const today = useToday();

  // Rows already loaded stay, whatever happens to a later fetch.
  if (!history.data) {
    if (history.isError) {
      // No answer at all, rather than a refusal: we're offline.
      const state = statusOf(history.error) === undefined ? he.history.offline : he.history.failed;
      return (
        <EmptyState
          {...state}
          actions={[{ label: he.errors.retry, onPress: () => void history.refetch() }]}
        />
      );
    }
    return (
      <Skeleton style={styles.skeleton}>
        {(['40%', '90%', '70%', '85%', '60%'] as const).map((width) => (
          <Skeleton.Line key={width} width={width} />
        ))}
      </Skeleton>
    );
  }

  const entries = history.data.pages.flatMap((page) => page.entries);
  if (entries.length === 0) return <EmptyState {...he.history.empty} />;

  return (
    <>
      {historyDays(entries).map((day) => (
        <View key={day.day} style={styles.section}>
          <Text style={styles.heading} accessibilityRole="header">
            {dayLabel(day.day, today)}
          </Text>
          {day.entries.map((entry) => (
            <Row key={entry.id} entry={entry} tripId={tripId} me={me} nameOf={nameOf} />
          ))}
        </View>
      ))}
      {history.hasNextPage && (
        <View style={styles.more}>
          {history.isFetchNextPageError && (
            <Text style={styles.moreFailed}>{he.history.moreFailed}</Text>
          )}
          <PillButton
            label={
              history.isFetchingNextPage
                ? he.history.moreLoading
                : history.isFetchNextPageError
                  ? he.errors.retry
                  : he.history.more
            }
            variant="quiet"
            wide
            // Also while the loaded pages refetch: asking for more would cancel that.
            disabled={history.isFetching}
            onPress={() => void history.fetchNextPage()}
            {...testId('money-history-more')}
          />
        </View>
      )}
    </>
  );
}

function Row({
  entry,
  tripId,
  me,
  nameOf,
}: {
  entry: MoneyEntry;
  tripId: string;
  me: string;
  nameOf: (id: string) => string;
}) {
  const row = historyText(entry, me, nameOf);
  const target = historyTarget(entry, tripId);
  const content = (
    <>
      <View style={styles.icon}>
        <Icon
          name={row.icon}
          size={20}
          color={row.icon === 'check' ? colors.brand : colors.inkMuted}
        />
      </View>
      {/* Names and amounts each get their own line, so neither is squeezed. */}
      <View style={styles.text}>
        <Text
          style={[styles.title, row.gone && styles.gone]}
          // A payment's two names are never cut.
          numberOfLines={'paymentId' in entry ? undefined : 2}
        >
          {row.title}
        </Text>
        {row.amount && (
          <View style={styles.amounts}>
            <Text style={[styles.amount, row.gone && styles.gone]}>{row.amount}</Text>
            {row.previous && <Text style={styles.caption}>{row.previous}</Text>}
          </View>
        )}
        {row.changes && <Text style={styles.caption}>{row.changes}</Text>}
        <Text style={styles.caption}>{row.byline}</Text>
      </View>
      <View style={styles.chevron}>
        {target && <Icon name="chevronEnd" size={18} color={colors.inkFaint} />}
      </View>
    </>
  );
  return target ? (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={row.label}
      onPress={() => router.push(target)}
      style={({ pressed }) => [styles.row, pressed && { opacity: 0.75 }]}
      {...testId('money-history-row')}
    >
      {content}
    </Pressable>
  ) : (
    <View
      accessible
      accessibilityLabel={row.label}
      style={styles.row}
      {...testId('money-history-row')}
    >
      {content}
    </View>
  );
}

const styles = StyleSheet.create({
  skeleton: { gap: space[4] },
  section: { gap: space[1] },
  heading: { ...type.label, color: colors.inkMuted },
  row: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: space[2],
    minHeight: 52,
    paddingVertical: space[2],
  },
  icon: { paddingTop: 1 },
  text: { flex: 1, gap: 2 },
  title: { ...type.itemTitle, color: colors.ink, writingDirection: 'rtl' },
  amounts: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'baseline', columnGap: space[2] },
  amount: { ...type.itemTitle, color: colors.ink, fontVariant: ['tabular-nums'] },
  gone: { fontFamily: fonts.regular, color: colors.inkMuted },
  caption: { ...type.caption, color: colors.inkMuted },
  // Kept on rows that open nothing, so the text lines up.
  chevron: { width: 18, alignSelf: 'center' },
  more: { gap: space[2] },
  moreFailed: { ...type.caption, color: colors.inkMuted, textAlign: 'center' },
});
