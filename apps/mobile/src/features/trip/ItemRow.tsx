import {
  formatShekel,
  bagItemFor,
  packingStatus,
  type BagItem,
  type Claim,
  type Item,
  type Packing,
} from '@yallist/domain';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { Tap } from '@/components/Tap';
import { AvatarStack } from '@/components/Avatar';
import { Icon } from '@/components/Icon';
import { PillButton } from '@/components/PillButton';
import { StatusRing, type RingState } from '@/components/StatusRing';
import { he } from '@/i18n/he';
import { isolate } from '@/lib/bidi';
import { isPending } from '@/state/reducer';
import { testId } from '@/lib/testId';
import { colors, space, type } from '@/theme';

import type { TripView } from './derive';
import { ClaimStepper, ClaimStrip, useChoices } from './ClaimStepper';
import { isRunPurchase } from './receipts';
import { TONE_COLOR, endedLine, neededText, packedText, quantityText, statusLine } from './labels';
import { noteLine, ringClaim } from './rowActions';
import { justClaimed } from './useClaim';

/** Dashed while something is still missing, a ring once covered, a brand check once packed. */
const RING: Record<Packing, RingState> = { missing: 'open', covered: 'held', packed: 'done' };

export function ItemRow({
  item,
  claims,
  view,
  me,
  bag = [],
  onOpen,
  onOpenExpense,
  onClaim: claim,
  onPack,
  showMeal = true,
  ended = false,
  folded = false,
  stepper = true,
}: {
  item: Item;
  claims: readonly Claim[];
  view: TripView;
  me: string;
  /** My bag: a bring item of the same name is marked, or offered, as mine. */
  bag?: readonly BagItem[];
  onOpen: () => void;
  /** A bought item's price opens its purchase. */
  onOpenExpense?: (expenseId: string) => void;
  /** `picked`: taken with the button of a qty item, which says so and offers to undo. */
  onClaim: (quantity: number, picked?: boolean) => void;
  onPack: (packed: boolean) => void;
  /** Says which meal it's an ingredient of: not on the meal's own sheet. */
  showMeal?: boolean;
  /** The trip is over: who took it or what it cost, with nothing to claim or pack. */
  ended?: boolean;
  /** Listed under its purchase's row, which already says who bought it and for how much. */
  folded?: boolean;
  /** Mine goes up and down in the row; else the button takes one more while some is missing. */
  stepper?: boolean;
}) {
  // Shown before the API made it: to read only, as there's no id to send yet.
  const pending = isPending(item.id);
  const meal = showMeal ? view.mealOf(item.mealId) : undefined;
  const status = view.status(item);
  const planned = bagLine(
    item,
    statusLine(item, status, claims, view, me, ended),
    status.kind,
    bag,
    me,
    claims,
  );
  // The dashed ring and the button already say that it's missing.
  const plain = status.kind === 'missing' && !planned.detail;
  const line =
    folded || (plain && !ended) ? undefined : ended ? endedLine(planned, status) : planned;
  const qty = ended ? quantityText(item, claims, true) : neededText(item);
  const packed = ended ? undefined : packedText(item, claims, view.activeIds);
  const mine = view.myQuantity(item.id);
  // Not the second tap of a double tap: the row it was meant for may have left the list, or its
  // numbers closed, and this one moved up under the finger.
  const onClaim = (quantity: number, picked?: boolean) => {
    if (!justClaimed()) claim(quantity, picked);
  };
  const choices = useChoices(item, claims, me, onClaim);
  const myClaim = claims.find((c) => c.itemId === item.id && c.userId === me);
  // Nobody has it (or not all of it) and I have none of it: the dashed ring claims it.
  const ringQuantity = ringClaim(item, status, claims, me);
  const note = noteLine(item.note);

  // Once bought (it has an expense), claims are settled: show who has it instead of controls.
  const bought = status.kind === 'bought';
  // Bought is a brand check too (HANDOFF.md color rule).
  const ring = bought ? 'done' : RING[packingStatus(item, claims, view.activeIds).status];
  let action = null;
  // In my bag, a per-person item is mine by itself: what's left is packing it (the ring).
  const fromBag = item.kind === 'each' && !!myClaim && inMyBag(item, bag);
  const holders = () => {
    const people = claims.filter((c) => c.itemId === item.id).map((c) => view.avatarOf(c.userId));
    return people.length > 0 ? <AvatarStack people={people} size={32} /> : null;
  };
  if (pending) {
    // Nothing to do with it yet.
  } else if (status.kind === 'bought' && isRunPurchase(status.expense)) {
    // The amount is the whole run's, so no one item of it shows it as a price.
  } else if (ended && !(bought && onOpenExpense)) {
    action = holders();
  } else if (item.kind === 'each' && !bought) {
    action = fromBag ? null : (
      <PillButton
        label={he.trip.have}
        variant={mine ? 'solid' : 'pill'}
        icon={mine ? <Icon name="check" size={16} color={colors.onPrimary} /> : undefined}
        state={{ pressed: mine > 0 }}
        onPress={() => onClaim(mine ? 0 : 1)}
      />
    );
  } else if (status.kind === 'bought' && onOpenExpense) {
    // The price, tappable: the purchase it's part of (who paid, each person's part, the receipt).
    const { expense } = status;
    action = (
      <PillButton
        label={formatShekel(expense.amountAgorot)}
        variant="pill"
        accessibilityLabel={he.expense.open(expense.description)}
        {...testId('item-expense')}
        onPress={() => onOpenExpense(expense.id)}
      />
    );
  } else if (item.kind === 'qty' && !bought) {
    action =
      !stepper && mine > 0 && choices.cap > mine ? (
        <PillButton
          label={he.trip.more[item.list]}
          accessibilityLabel={he.trip.ringClaim(he.trip.more[item.list], item.name)}
          variant="pill"
          onPress={choices.onPlus}
          {...testId('item-more')}
        />
      ) : (
        <ClaimStepper item={item} from={choices} full={holders()} />
      );
  } else if (status.kind === 'missing') {
    action = (
      <PillButton
        label={item.list === 'buy' ? he.trip.claimBuy : he.trip.claimBring}
        accessibilityLabel={he.trip.ringClaim(claimLabel(item), item.name)}
        variant="pill"
        {...testId('item-claim')}
        onPress={() => onClaim(item.quantityNeeded)}
      />
    );
  } else if (status.kind === 'mine') {
    action = (
      <PillButton
        label={he.trip.release}
        variant="text"
        accessibilityLabel={he.trip.releaseLabel}
        {...testId('item-release')}
        icon={<Icon name="close" size={16} color={colors.primaryStrong} />}
        onPress={() => onClaim(0)}
      />
    );
  } else {
    action = holders();
  }

  const row = (
    <View style={styles.row}>
      {/* My claim on a bring item: the ring packs it. Bought items are packed from my bag; one to
          buy that I marked as mine already is unmarked here. Once the trip is over there's no
          ring: nothing is left to take or pack. */}
      {ended ? null : !pending &&
        myClaim &&
        (item.list === 'bring' || (myClaim.packed && !bought)) ? (
        <Tap
          label={myClaim.packed ? he.trip.unpack : he.trip.pack}
          state={{ pressed: !!myClaim.packed }}
          {...testId(myClaim.packed ? 'item-unpack' : 'item-pack')}
          onPress={() => onPack(!myClaim.packed)}
          style={styles.toggle}
        >
          <StatusRing state={myClaim.packed ? 'done' : ring} label={he.status.packed} />
        </Tap>
      ) : !pending && ringQuantity !== undefined ? (
        <Tap
          label={he.trip.ringClaim(claimLabel(item), item.name)}
          {...testId('item-ring-claim')}
          onPress={() => onClaim(ringQuantity)}
          style={styles.toggle}
        >
          <StatusRing state={ring} />
        </Tap>
      ) : (
        <StatusRing
          state={ring}
          label={folded ? he.status.bought : (line?.label ?? he.status.missing)}
        />
      )}
      <Pressable
        style={styles.main}
        onPress={() => !justClaimed() && onOpen()}
        disabled={pending}
        accessibilityRole="button"
      >
        <Text style={styles.name}>
          {item.name}
          {/* Isolated, so an English word or number ending the name doesn't pull it across, and
              in one piece: `500 גרם` doesn't wrap between the number and its unit. */}
          {!!qty && (
            <Text style={styles.qty}>{`\u00a0${isolate(qty.replaceAll(' ', '\u00a0'))}`}</Text>
          )}
        </Text>
        {line && (
          <Text
            style={[
              styles.status,
              { color: TONE_COLOR[line.tone] },
              line.tone === 'mine' && styles.mine,
            ]}
          >
            {line.label}
            {!!line.detail && <Text style={styles.detail}> · {line.detail}</Text>}
            {!!packed && <Text style={styles.detail}> · {packed}</Text>}
          </Text>
        )}
        {meal ? (
          // One line with the note, so it costs no height where there's one already.
          <View style={styles.meal}>
            <Icon name="utensils" size={14} color={colors.inkMuted} />
            <Text style={[styles.note, styles.mealText]} numberOfLines={1}>
              <Text
                accessibilityLabel={he.meals.ingredients.onItem(meal.name)}
                {...testId('item-meal')}
              >
                {isolate(meal.name)}
              </Text>
              {!!note && <Text {...testId('item-note')}> · {note}</Text>}
            </Text>
          </View>
        ) : (
          !!note && (
            <Text style={styles.note} numberOfLines={1} {...testId('item-note')}>
              {note}
            </Text>
          )
        )}
      </Pressable>
      {action}
    </View>
  );
  // Only on what can be taken: a pending, bought or past item has no button to open it.
  if (item.kind !== 'qty' || pending || bought || ended) return row;
  return (
    <View>
      {row}
      <ClaimStrip item={item} from={choices} />
    </View>
  );
}

/** What the row's claim control says, which the ring does too: on a qty item, the stepper's +. */
const claimLabel = (item: Item) =>
  item.kind === 'each'
    ? he.trip.have
    : item.kind === 'qty'
      ? he.trip.plusOne
      : item.list === 'buy'
        ? he.trip.claimBuy
        : he.trip.claimBring;

const inMyBag = (item: Item, bag: readonly BagItem[]) =>
  item.list === 'bring' && bagItemFor(bag, item.name) !== undefined;

/**
 * The status line where my bag has the item: `בתיק שלך` on a per-person item it marks,
 * `עליך · מהתיק` on a common one I took, and `· בתיק שלך` on one nobody brings yet.
 */
function bagLine(
  item: Item,
  line: ReturnType<typeof statusLine>,
  status: string,
  bag: readonly BagItem[],
  me: string,
  claims: readonly Claim[],
): ReturnType<typeof statusLine> {
  if (!inMyBag(item, bag)) return line;
  const mine = claims.some((c) => c.itemId === item.id && c.userId === me);
  if (item.kind === 'each') return mine ? { label: he.bag.inBag, tone: 'mine' } : line;
  if (status === 'mine') return { label: he.bag.mineFromBag, tone: 'mine' };
  if (status === 'missing') return { ...line, detail: he.bag.inBag };
  return line;
}

const styles = StyleSheet.create({
  // A finger's size around the 28px ring, in the ring's own place.
  toggle: {
    width: space.touch,
    height: space.touch,
    margin: (28 - space.touch) / 2,
    alignItems: 'center',
    justifyContent: 'center',
  },
  row: { flexDirection: 'row', alignItems: 'center', gap: space[3], minHeight: 58 },
  main: { flex: 1, minWidth: 0, gap: 1, justifyContent: 'center', minHeight: space.touch },
  // Right to left even when the name starts with an English word, as it was typed.
  name: { ...type.row, color: colors.ink, writingDirection: 'rtl' },
  qty: { ...type.body, color: colors.inkMuted },
  status: { ...type.caption },
  mine: { fontFamily: type.row.fontFamily },
  detail: { fontFamily: type.caption.fontFamily, color: colors.inkMuted },
  note: { ...type.caption, color: colors.inkMuted },
  meal: { flexDirection: 'row', alignItems: 'center', gap: space[1] },
  mealText: { flex: 1, minWidth: 0 },
});
