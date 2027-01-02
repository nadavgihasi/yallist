import {
  claimedQuantity,
  linkedExpense,
  parseShekel,
  peopleComing,
  purchasedCount,
  shekelInput,
  type Expense,
  type Item,
} from '@yallist/domain';
import { useIsFocused, useLocalSearchParams } from 'expo-router';
import { useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { AmountField, Input, fieldStyles } from '@/components/Fields';
import { Icon } from '@/components/Icon';
import { PillButton } from '@/components/PillButton';
import { Sheet } from '@/components/Sheet';
import { toChanges } from '@/features/trip/addItem';
import { canAssign } from '@/features/trip/assign';
import { AssignPicker } from '@/features/trip/AssignPicker';
import { ClaimStepper, ClaimStrip, useChoices } from '@/features/trip/ClaimStepper';
import { useCloseSheet } from '@/features/trip/closeSheet';
import { ItemForm } from '@/features/trip/ItemForm';
import { deriveTrip } from '@/features/trip/derive';
import { quantityText, statusLine, TONE_COLOR } from '@/features/trip/labels';
import { bringsPeople, peopleSplit, splitNow } from '@/features/trip/peopleSplit';
import { SharePicker, useShares } from '@/features/trip/SharePicker';
import { dropUndo, useClaim } from '@/features/trip/useClaim';
import { he } from '@/i18n/he';
import { newId } from '@/lib/newId';
import { open } from '@/lib/open';
import { testId } from '@/lib/testId';
import { isPending } from '@/state/reducer';
import { isOnItsWay, subscribeDrafts } from '@/state/moneyDrafts';
import { useMe } from '@/state/store';
import { useTripAction, useTripQuery } from '@/state/trips';
import type { TripData } from '@/state/types';
import { colors, fonts, type } from '@/theme';

export default function ItemSheet() {
  const { tripId, itemId, fromMeal } = useLocalSearchParams<{
    tripId: string;
    itemId: string;
    /** Opened over this meal's ingredients. */
    fromMeal?: string;
  }>();
  const query = useTripQuery(tripId);
  const data = query.data;
  const item = data?.items.find((i) => i.id === itemId && !isPending(i.id));
  const act = useTripAction(tripId);
  /** The item as it was when the form opened. */
  const [editing, setEditing] = useState<Item>();
  // Opened by URL, the trip may still be loading: wait for it before deciding the item is gone.
  const gone = data ? !item : query.isError;
  // Once only: deleting this item closes the sheet, then `gone` would close it again.
  const close = useCloseSheet(tripId);
  // Under its meal's ingredients it waits: closing now would close them instead.
  const onTop = useIsFocused();
  useEffect(() => {
    if (onTop && gone) close();
  }, [onTop, gone, close]);
  if (!data || !item) return null;
  // Editing swaps the sheet for the item form; closing the form comes back here.
  if (editing) {
    return (
      <ItemForm
        tripId={tripId}
        item={item}
        onSubmit={(edited, _claim, newCategory) => {
          act({
            type: 'editItem',
            itemId,
            changes: toChanges(edited, editing),
            newCategory: newCategory ? { id: newId(), name: newCategory } : undefined,
          });
          setEditing(undefined);
        }}
        onClose={() => setEditing(undefined)}
      />
    );
  }
  return (
    <ItemSheetBody
      key={item.id}
      tripId={tripId}
      data={data}
      item={item}
      onClose={close}
      onEdit={() => setEditing(item)}
      fromMeal={fromMeal}
    />
  );
}

/**
 * The item as the parent found it: reading the trip here again could see the item already
 * deleted (this sheet, or someone else) before the parent unmounts this, and crash (#70).
 */
function ItemSheetBody({
  tripId,
  data,
  item,
  onClose,
  onEdit,
  fromMeal,
}: {
  tripId: string;
  data: TripData;
  item: TripData['items'][number];
  onClose: (then?: () => void) => void;
  onEdit: () => void;
  fromMeal?: string;
}) {
  const me = useMe().userId;
  const act = useTripAction(tripId);
  const view = deriveTrip(data, me);
  const expense = linkedExpense(item.id, data.expenses);
  const meal = view.mealOf(item.mealId);
  const openMeal = () => {
    if (!meal) return;
    if (fromMeal === meal.id) return onClose();
    open({
      pathname: '/trips/[tripId]/meals/[mealId]/ingredients',
      params: { tripId, mealId: meal.id },
    });
  };
  const status = view.status(item);
  const line = statusLine(item, status, data.claims, view, me);
  const mine = view.myQuantity(item.id);

  const [price, setPrice] = useState(expense ? shekelInput(expense.amountAgorot) : '');
  const [shares, setShares] = useShares(view, expense?.shares);
  const [note, setNote] = useState(item.note ?? '');
  // As the expense form: a new expense follows who brings whom, a saved one keeps its weights.
  const trip = peopleSplit(data, view);
  const people = expense ? undefined : trip;
  const split = splitNow({}, shares, people);
  const splitNote = expense
    ? bringsPeople(shares, trip)
      ? he.addExpense.savedAsIs
      : undefined
    : bringsPeople(shares, people)
      ? he.item.byPeople
      : undefined;

  const coming = peopleComing(view.activeIds, data.rides?.companions);
  const taken = claimedQuantity(item.id, data.claims);
  const isBuy = item.list === 'buy';
  const qty = quantityText(item, data.claims);
  const amount = parseShekel(price);
  const bought = status.kind === 'bought';
  // A shopping run's purchase covers several items, or is split in parts: it's changed from the
  // money tab, never replaced by this item's price and an equal split, even once its other items
  // are deleted.
  const shared = !!expense && (purchasedCount(expense) > 1 || !!expense.parts?.length);
  // `each` items are everyone's own purchase, so they aren't priced as one shared expense.
  // From the expense form, and not sent yet: changed only once it is.
  const onItsWay = useSyncExternalStore(subscribeDrafts, () => !!expense && isOnItsWay(expense.id));
  const canPrice = isBuy && item.kind !== 'each' && (mine > 0 || !!expense) && !shared && !onItsWay;
  const expenseEdit =
    expense &&
    !onItsWay &&
    amount &&
    shares.length > 0 &&
    (amount !== expense.amountAgorot ||
      shares.length !== expense.shares.length ||
      shares.some((id) => !expense.shares.includes(id)))
      ? { ...expense, amountAgorot: amount, shares }
      : undefined;

  // Save edits however the sheet goes away (X, scrim, Escape, browser or Android back): keep the
  // latest valid ones in a ref and send them on unmount.
  const edits = useRef<{ note?: string; expense?: Expense }>({});
  useEffect(() => {
    edits.current = { note, expense: expenseEdit };
  });
  useEffect(() => {
    const original = item.note ?? '';
    return () => {
      const { note: latest, expense: edited } = edits.current;
      if (latest !== undefined && latest !== original)
        act({ type: 'setNote', itemId: item.id, note: latest });
      if (edited) {
        // In place: the purchase keeps its receipt and stays this item's.
        const { amountAgorot, shares: sharedBy } = edited;
        act({
          type: 'editExpense',
          expenseId: edited.id,
          changes: { amountAgorot, shares: sharedBy },
        });
      }
    };
    // Only on unmount: compare against the note as it was when the sheet opened.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const setClaim = useClaim(tripId, data);
  const claim = (quantity: number, picked?: boolean) => setClaim(item, quantity, picked);
  const choices = useChoices(item, data.claims, me, claim);

  const saveBought = () => {
    if (!amount || shares.length === 0) return;
    dropUndo();
    onClose(() =>
      act({
        type: 'addExpense',
        at: new Date().toISOString(),
        expense: {
          id: newId(),
          itemId: item.id,
          description: item.name,
          amountAgorot: amount,
          paidBy: me,
          shares,
          ...(Object.keys(split.used).length > 0 && { weights: split.used }),
        },
      }),
    );
  };

  // Deleting can't be undone: the first tap asks, the second deletes. The parent closes the
  // sheet once the item is gone; don't save edits to it on the way out.
  const [confirmingDelete, setConfirmingDelete] = useState(false);
  const remove = () => {
    if (!confirmingDelete) return setConfirmingDelete(true);
    edits.current = {};
    dropUndo();
    act({ type: 'deleteItem', itemId: item.id });
  };

  return (
    <Sheet
      title={item.name}
      subtitle={[qty, isBuy ? he.item.inBuy : he.item.inBring].filter(Boolean).join(', ')}
      onClose={onClose}
      top={92}
      gap={22}
      footer={
        <>
          {canPrice && !expense && (
            <PillButton
              once
              label={he.item.markBought}
              size="lg"
              wide
              disabled={!amount || shares.length === 0}
              onPress={saveBought}
            />
          )}
          {expense && !shared && onItsWay && (
            <Text style={styles.onItsWay}>{he.drafts.onItsWay}</Text>
          )}
          {expense && !shared && !onItsWay && (
            <PillButton
              label={he.item.unmarkBought}
              variant="text"
              size="lg"
              wide
              onPress={() => act({ type: 'deleteExpense', expenseId: expense.id })}
            />
          )}
          <PillButton
            label={he.item.edit}
            {...testId('item-edit')}
            variant="text"
            icon={<Icon name="pencil" size={18} color={colors.primaryStrong} />}
            onPress={onEdit}
          />
          <PillButton
            label={confirmingDelete ? he.item.confirmDelete : he.item.delete}
            {...testId('item-delete')}
            variant="danger"
            icon={<Icon name="trash" size={18} color={colors.brandStrong} />}
            onPress={remove}
          />
        </>
      }
    >
      <View style={styles.statusRow}>
        <View style={[styles.chip, { backgroundColor: chipBg(line.tone) }]}>
          {status.kind === 'bought' && <Icon name="check" size={16} color={colors.inkMuted} />}
          <Text style={[styles.chipText, { color: chipFg(line.tone) }]}>{line.label}</Text>
        </View>
        {item.kind === 'single' && status.kind === 'mine' && (
          <PillButton label={he.item.releaseMine} variant="text" onPress={() => claim(0)} />
        )}
        {item.kind === 'single' && status.kind === 'missing' && (
          <PillButton
            label={isBuy ? he.trip.claimBuy : he.trip.claimBring}
            variant="pill"
            onPress={() => claim(item.quantityNeeded)}
          />
        )}
        {item.kind === 'qty' && !bought && <ClaimStepper item={item} from={choices} />}
        {item.kind === 'each' && (
          <PillButton
            label={he.trip.have}
            variant="pill"
            icon={mine && <Icon name="check" size={16} color={colors.primaryStrong} />}
            onPress={() => claim(mine ? 0 : 1)}
          />
        )}
      </View>
      {!bought && <ClaimStrip item={item} from={choices} />}
      {!!line.detail && <Text style={styles.detail}>{line.detail}</Text>}
      {!!item.perPeople && (
        <View style={styles.rule} {...testId('item-rule')}>
          <Text style={styles.ruleText}>
            {he.item.ruleLine(item.perPeople, coming, item.quantityNeeded)}
          </Text>
          {taken > item.quantityNeeded && (
            <Text style={styles.ruleText}>{he.item.overClaimed(taken, item.quantityNeeded)}</Text>
          )}
        </View>
      )}

      {meal && (
        <Pressable
          accessibilityRole="button"
          onPress={openMeal}
          style={({ pressed }) => [styles.meal, pressed && styles.pressed]}
          {...testId('item-meal-open')}
        >
          <Icon name="utensils" size={18} color={colors.inkMuted} />
          <Text style={styles.mealText}>
            {he.meals.ingredients.forMeal(meal.name, he.meals.slotNames[meal.slot])}
          </Text>
          <Icon name="chevronEnd" size={16} color={colors.inkMuted} />
        </Pressable>
      )}

      {canAssign(item) && !bought && (
        <AssignPicker
          item={item}
          claims={data.claims}
          view={view}
          me={me}
          onAssign={(assignment) => {
            dropUndo();
            act({ type: 'setClaim', itemId: item.id, ...assignment });
          }}
        />
      )}

      {canPrice && (
        <>
          <AmountField
            label={he.item.price}
            value={price}
            onChangeText={setPrice}
            onSubmitEditing={saveBought}
            error={price.trim() && amount === undefined ? he.invalidAmount : undefined}
          />
          <SharePicker
            view={view}
            shares={shares}
            onChange={setShares}
            amount={amount}
            weights={expense ? expense.weights : split.used}
            extra={people?.extra}
            noteId="item-split-why"
            note={splitNote}
          />
        </>
      )}

      <View style={styles.field}>
        <Text style={fieldStyles.label}>{he.item.note}</Text>
        <Input
          value={note}
          onChangeText={setNote}
          multiline
          accessibilityLabel={he.item.note}
          style={styles.note}
        />
      </View>
    </Sheet>
  );
}

function chipBg(tone: keyof typeof TONE_COLOR) {
  return {
    missing: colors.ground,
    mine: colors.primary,
    ok: colors.ground,
    success: colors.ground,
  }[tone];
}
function chipFg(tone: keyof typeof TONE_COLOR) {
  return tone === 'mine' ? colors.onPrimary : TONE_COLOR[tone];
}

const styles = StyleSheet.create({
  onItsWay: { ...type.caption, color: colors.inkMuted },
  statusRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
  },
  chip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    height: 36,
    paddingHorizontal: 14,
    borderRadius: 18,
  },
  chipText: { fontFamily: fonts.bold, fontSize: 15 },
  detail: { fontFamily: fonts.regular, fontSize: 14, color: colors.inkMuted, marginTop: -8 },
  rule: { gap: 4, marginTop: -8 },
  ruleText: { ...type.caption, color: colors.inkMuted },
  field: { gap: 8 },
  meal: { flexDirection: 'row', alignItems: 'center', gap: 8, minHeight: 44 },
  pressed: { opacity: 0.75 },
  mealText: { flex: 1, fontFamily: fonts.bold, fontSize: 15, color: colors.ink },
  note: {
    minHeight: 72,
    paddingVertical: 14,
    paddingHorizontal: 16,
    borderRadius: 18,
    backgroundColor: colors.ground,
    fontFamily: fonts.regular,
    fontSize: 16,
    lineHeight: 22,
    color: colors.ink,
    textAlignVertical: 'top',
  },
});
