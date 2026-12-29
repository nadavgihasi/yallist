import { formatShekel, type Category } from '@yallist/domain';
import { router } from 'expo-router';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { Icon } from '@/components/Icon';
import { Card } from '@/components/ListGroup';
import { StatusRing } from '@/components/StatusRing';
import { he } from '@/i18n/he';
import { isolate, startsLtr } from '@/lib/bidi';
import { testId } from '@/lib/testId';
import { useTripAction } from '@/state/trips';
import type { TripData } from '@/state/types';
import { categoryAccent, colors, space, type } from '@/theme';

import type { TripView } from './derive';
import { ItemRow } from './ItemRow';
import { FadeIn, rowStyles } from './PlanRows';
import type { Receipt } from './receipts';

/** The buy list's runs: a row each, which opens the expense and can show what was bought. */
export function ReceiptsCard({
  receipts,
  categories,
  data,
  view,
  me,
  ended,
  open,
  onToggle,
}: {
  receipts: readonly Receipt[];
  /** The list's, in order: an item keeps its category's accent here. */
  categories: readonly Category[];
  data: TripData;
  view: TripView;
  me: string;
  ended: boolean;
  open: ReadonlySet<string>;
  onToggle: (expenseId: string) => void;
}) {
  const tripId = data.trip.id;
  const act = useTripAction(tripId);
  return (
    <Card gap={space[3]}>
      <View style={styles.header}>
        <Text style={styles.title} accessibilityRole="header">
          {he.status.bought}
        </Text>
      </View>
      {receipts.map(({ expense, count, items, deleted, description }) => {
        const shown = open.has(expense.id);
        const amount = formatShekel(expense.amountAgorot);
        const who =
          expense.paidBy === me
            ? he.shop.receipt.mine
            : he.shop.receipt.by(view.displayNameOf(expense.paidBy));
        const chevron = shown ? he.shop.receipt.hide : he.shop.receipt.show;
        return (
          <View key={expense.id} style={styles.receipt}>
            <View style={styles.row}>
              <StatusRing state="done" label={he.status.bought} />
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={he.shop.receipt.open(count, amount, who, description)}
                onPress={() =>
                  router.push({
                    pathname: '/trips/[tripId]/expenses/[expenseId]',
                    params: { tripId, expenseId: expense.id },
                  })
                }
                style={styles.main}
                {...testId(`receipt-open-${expense.id}`)}
              >
                {/* It may wrap before the amount, so the rest is held together. */}
                <Text style={styles.name}>
                  {`${he.shop.receipt.row(count)} ·`.replaceAll(' ', '\u00a0')} {amount}
                </Text>
                <View style={styles.sub}>
                  <Text style={styles.who} numberOfLines={1}>
                    {who}
                    {!!description && ' ·'}
                  </Text>
                  {/* On its own, so an English one is cut at its end. */}
                  {!!description && (
                    <Text
                      style={[styles.description, startsLtr(description) && rowStyles.ltr]}
                      numberOfLines={1}
                    >
                      {isolate(description)}
                    </Text>
                  )}
                </View>
              </Pressable>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={chevron(count, who, amount)}
                accessibilityState={{ expanded: shown }}
                aria-expanded={shown}
                onPress={() => onToggle(expense.id)}
                style={styles.toggle}
                {...testId(`receipt-toggle-${expense.id}`)}
              >
                <View style={shown && styles.turned}>
                  <Icon name="chevronDown" size={18} color={colors.inkMuted} />
                </View>
              </Pressable>
            </View>
            {shown && (
              <FadeIn>
                <View style={styles.receipt}>
                  {items.map((item) => {
                    // As on a meal's sheet: by its place among all the list's categories.
                    const at = categories.findIndex((c) => c.id === item.categoryId);
                    return (
                      <ItemRow
                        key={item.id}
                        item={item}
                        claims={data.claims}
                        view={view}
                        me={me}
                        ended={ended}
                        folded
                        accent={categoryAccent(
                          categories[at]?.color,
                          at < 0 ? categories.length : at,
                        )}
                        onOpen={() =>
                          router.push({
                            pathname: '/trips/[tripId]/items/[itemId]',
                            params: { tripId, itemId: item.id },
                          })
                        }
                        onClaim={(quantity) => act({ type: 'setClaim', itemId: item.id, quantity })}
                        onPack={(packed) => act({ type: 'setPacked', itemId: item.id, packed })}
                      />
                    );
                  })}
                  {deleted > 0 && (
                    <Text style={styles.deleted}>{he.expense.deletedItems(deleted)}</Text>
                  )}
                </View>
              </FadeIn>
            )}
          </View>
        );
      })}
    </Card>
  );
}

const styles = StyleSheet.create({
  // As a category card's header, with nothing beside the title.
  header: { justifyContent: 'center', minHeight: 36 },
  title: { ...type.itemTitle, color: colors.ink },
  receipt: { gap: space[3] },
  row: { flexDirection: 'row', alignItems: 'center', gap: space[3] },
  main: { flex: 1, minWidth: 0, gap: space[1], justifyContent: 'center', minHeight: space.touch },
  name: { ...type.itemTitle, color: colors.ink },
  sub: { flexDirection: 'row', gap: space[1] },
  // Only the description gives way: a name shrunk by even a fraction of a pixel gets a "…".
  who: { ...type.caption, color: colors.inkMuted, flexShrink: 0, maxWidth: '100%' },
  description: { ...type.caption, color: colors.inkMuted, flexShrink: 1, minWidth: 0 },
  toggle: {
    width: space.touch,
    height: space.touch,
    alignItems: 'center',
    justifyContent: 'center',
  },
  turned: { transform: [{ rotate: '180deg' }] },
  deleted: { ...type.caption, color: colors.inkMuted },
});
