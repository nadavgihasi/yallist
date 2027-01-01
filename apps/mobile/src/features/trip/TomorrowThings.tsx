import { router } from 'expo-router';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { StatusRing } from '@/components/StatusRing';
import { he } from '@/i18n/he';
import { startsLtr } from '@/lib/bidi';
import { testId } from '@/lib/testId';
import { colors, space, type } from '@/theme';

import { pressedState } from './MealRow';
import type { ListTarget } from './plan';
import { rowStyles } from './PlanRows';
import type { ThingRow, Tomorrow } from './tomorrow';

/** How much of it is mine, or the item's own free text. */
function amount({ item, quantity }: ThingRow): string | undefined {
  if (item.kind !== 'qty') return item.displayQty;
  return item.unit ? `${quantity} ${item.unit}` : `×${quantity}`;
}

/** The evening before: what I still have to pack or buy, each ticked off in its place. */
export function TomorrowThings({
  tripId,
  things,
  onToggle,
  onOpenList,
}: {
  tripId: string;
  things: Tomorrow;
  onToggle: (row: ThingRow) => void;
  onOpenList: (target: ListTarget) => void;
}) {
  const { rows, more, done } = things;
  const words = he.tomorrow;
  return (
    <View {...testId('tomorrow-things')}>
      <Text style={styles.heading} accessibilityRole="header">
        {words.heading}
      </Text>
      {rows.map((row) => {
        const { item, action, ticked, pending } = row;
        const qty = amount(row);
        const ring = ticked ? 'done' : action === 'each' && !row.claimed ? 'open' : 'held';
        return (
          // Side by side: a button inside another can't be reached by screen readers.
          <View key={item.id} style={styles.row} {...testId(`tomorrow-item-${item.id}`)}>
            {pending ? (
              <View style={styles.toggle}>
                <StatusRing state={ring} />
              </View>
            ) : (
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={(ticked
                  ? words.untick
                  : action === 'buy'
                    ? words.have
                    : words.pack)(item.name)}
                {...pressedState(ticked)}
                onPress={() => onToggle(row)}
                style={({ pressed }) => [styles.toggle, pressed && rowStyles.pressed]}
                {...testId(`tomorrow-tick-${item.id}`)}
              >
                <StatusRing state={ring} />
              </Pressable>
            )}
            <Pressable
              accessibilityRole="button"
              disabled={pending}
              onPress={() =>
                router.push({
                  pathname: '/trips/[tripId]/items/[itemId]',
                  params: { tripId, itemId: item.id },
                })
              }
              style={({ pressed }) => [styles.main, pressed && rowStyles.pressed]}
            >
              <Text
                style={[
                  styles.name,
                  ticked && styles.muted,
                  rowStyles.cut,
                  startsLtr(item.name) && rowStyles.ltr,
                ]}
                numberOfLines={1}
              >
                {item.name}
              </Text>
              {!!qty && (
                <Text
                  style={[rowStyles.caption, item.kind === 'qty' ? rowStyles.lead : styles.qty]}
                  numberOfLines={1}
                >
                  {qty}
                </Text>
              )}
              {action !== 'pack' && (
                <Text style={[rowStyles.caption, styles.tag]}>
                  {action === 'buy' ? words.buy : he.status.forEach}
                </Text>
              )}
            </Pressable>
          </View>
        );
      })}
      {more && (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={words.moreLabel(more.count)}
          onPress={() => onOpenList(more.open)}
          style={({ pressed }) => [styles.more, pressed && rowStyles.pressed]}
          {...testId('tomorrow-more')}
        >
          <Text style={styles.moreText}>{words.more(more.count)}</Text>
        </Pressable>
      )}
      <View aria-live="polite">
        {done && (
          <Text style={styles.done} {...testId('tomorrow-done')}>
            {words.done}
          </Text>
        )}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  heading: {
    ...type.caption,
    color: colors.inkMuted,
    paddingHorizontal: space[4],
    marginTop: space[2],
  },
  // The ring sits over the other rows' icons, in a full-size target.
  row: { flexDirection: 'row', alignItems: 'center', paddingEnd: space[4] },
  toggle: {
    width: space.touch,
    height: space.touch,
    marginStart: space[1],
    alignItems: 'center',
    justifyContent: 'center',
  },
  main: {
    flex: 1,
    minWidth: 0,
    minHeight: space.touch,
    flexDirection: 'row',
    alignItems: 'center',
    gap: space[1],
  },
  name: { ...type.body, color: colors.ink },
  muted: { color: colors.inkMuted },
  // A long free text gives way before the name does; a number never does.
  qty: { flexShrink: 2, minWidth: 0 },
  tag: { flexShrink: 0, marginStart: 'auto' },
  more: { minHeight: space.touch, justifyContent: 'center', paddingHorizontal: space[4] },
  moreText: { ...type.buttonSm, color: colors.primaryStrong },
  done: { ...type.caption, color: colors.ink, paddingHorizontal: space[4], paddingTop: space[1] },
});
