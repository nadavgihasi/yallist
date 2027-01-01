import { formatShekel, linkedExpense, owedShares, shekelInput } from '@yallist/domain';
import { useRef, useState, type ComponentRef } from 'react';
import { StyleSheet, Text, TextInput, View } from 'react-native';

import { FilterChip, SuggestionChip } from '@/components/Chips';
import { SegmentedControl } from '@/components/Controls';
import { DateField } from '@/components/DateField';
import { Icon } from '@/components/Icon';
import { AmountField, TextField, fieldStyles } from '@/components/Fields';
import { PillButton } from '@/components/PillButton';
import { Sheet } from '@/components/Sheet';
import { showToast } from '@/components/Toast';
import { he } from '@/i18n/he';
import { addDays, spentDay, today } from '@/lib/dates';
import { newId } from '@/lib/newId';
import { testId } from '@/lib/testId';
import { dropDraft, type ExpenseDraft, type RunDraft } from '@/state/moneyDrafts';
import { useMe } from '@/state/store';
import { useTripAction } from '@/state/trips';
import type { TripData } from '@/state/types';
import { colors, fonts, space, type } from '@/theme';

import { AmountList } from './AmountList';
import { amountSplit, amountsOf, sharesOf } from './amountSplit';
import { carSplit, sameShares } from './carSplit';
import { useCloseSheet } from './closeSheet';
import { deriveTrip, notIn } from './derive';
import { DraftReason } from './DraftCards';
import { runAsExpense } from './draftState';
import { expenseChanges, sameExpense, savedValues, type ExpenseValues } from './expenseChanges';
import { lastSplit } from './lastSplit';
import {
  bringsPeople,
  keepMode,
  peopleSplit,
  splitNow,
  stepWeights,
  type SplitChoice,
  type SplitMode,
} from './peopleSplit';
import { PeopleLine } from './PeopleLine';
import { ReceiptField } from './ReceiptField';
import { requestReveal } from './reveal';
import { PersonPicker } from './PersonPicker';
import { correctExpense, sendDraft, sendReceipt } from './sendDraft';
import { SharePicker } from './SharePicker';
import { SplitWhy } from './SplitWhy';
import { typedAmount } from './typedAmount';
import { perWeightText, WeightList } from './WeightList';

type Expense = TripData['expenses'][number];

const SPLIT_MODES: readonly SplitMode[] = ['equal', 'weights', 'parts'];

/**
 * Adds an expense, or with `expense` fixes one in place: the same fields, prefilled. An edited
 * expense keeps its receipt and the items it covers, so neither is offered here; one split in
 * parts (a shopping run's too) opens with what each person pays. A new one with `carId` is filled
 * in for the people in that driver's car.
 */
export function ExpenseForm({
  data,
  expense,
  carId,
  draft,
}: {
  data: TripData;
  expense?: Expense;
  carId?: string;
  /** What was typed before the API refused it: the form opens on it. */
  draft?: ExpenseDraft | RunDraft;
}) {
  const typed = draft?.kind === 'expense' ? draft : undefined;
  // A run that is over is an expense like any other.
  const [start] = useState(() => (draft?.kind === 'run' ? runAsExpense(draft, expense) : typed));
  const me = useMe().userId;
  const act = useTripAction(data.trip.id);
  const view = deriveTrip(data, me);
  // The car as it is now, or as last seen once it's gone: the form doesn't empty under my hands.
  const liveCar = expense || !carId ? undefined : carSplit(data, view, carId, me);
  const [seenCar, setSeenCar] = useState(liveCar);
  if (liveCar && JSON.stringify(liveCar) !== JSON.stringify(seenCar)) setSeenCar(liveCar);
  const car = liveCar ?? seenCar;
  const [amount, setAmount] = useState(
    start?.amount ?? (expense ? shekelInput(expense.amountAgorot) : ''),
  );
  const [typedWhat, setWhat] = useState(start?.what ?? expense?.description);
  const what = typedWhat ?? (car ? he.addExpense.fuel : '');
  const [itemId, setItemId] = useState(() =>
    // Bought or deleted since: it would be refused again.
    typed &&
    data.items.some((i) => i.id === typed.itemId) &&
    !linkedExpense(typed.itemId!, data.expenses)
      ? typed.itemId
      : undefined,
  );
  const [pickedPayer, setPayer] = useState(start?.payer ?? expense?.paidBy);
  const payer = pickedPayer ?? car?.payer ?? me;
  // A new expense starts from how I split the last one, when it left someone out. Until I change
  // it, it follows the trip, which may open from the saved copy, without who has joined since.
  const last =
    expense || car || draft ? undefined : lastSplit(data.expenses, me, data.members, data.rides);
  const [startShares] = useState(() => expense && sharesOf(expense));
  const [picked, setShares] = useState(start?.shares ?? startShares);
  const shares = picked ?? car?.shares ?? last ?? view.activeIds;
  const [day, setDay] = useState(() => start?.day ?? (expense ? spentDay(expense) : today()));
  const [otherDay, setOtherDay] = useState(() => day !== today() && day !== addDays(today(), -1));
  const [amounts, setAmounts] = useState<Record<string, string>>(
    () => start?.amounts ?? (expense?.parts?.length ? amountsOf(expense) : {}),
  );
  // A saved expense's split is all chosen; a new one's follows the trip where I didn't choose.
  const [choice, setChoice] = useState<SplitChoice>(
    () =>
      start?.choice ??
      (expense
        ? {
            mode: expense.parts?.length ? 'parts' : expense.weights ? 'weights' : 'equal',
            weights: expense.weights ?? {},
          }
        : {}),
  );
  // By people for this expense alone, while the trip splits equally (PeopleLine).
  const [here, setHere] = useState(false);
  const trip = peopleSplit(data, view, here);
  const people = expense ? undefined : car ? car.people : trip;
  const { mode, weights, used: usedWeights, byPeople, canReset } = splitNow(choice, shares, people);
  // A saved expense doesn't follow the numbers, so where they'd matter it says so.
  const savedAsIs = !!expense && bringsPeople(shares, trip);
  const [receipt, setReceipt] = useState(draft?.receipt);
  // Save was tapped with something missing: each empty field says so.
  const [tried, setTried] = useState(false);
  const amountRef = useRef<ComponentRef<typeof TextInput>>(null);
  const whatRef = useRef<ComponentRef<typeof TextInput>>(null);

  const close = useCloseSheet(data.trip.id);
  const { agorot, error: amountError } = typedAmount(amount);
  const byAmount = mode === 'parts';
  // Who's offered an amount: anyone who had one keeps their row after leaving the trip.
  const amountIds = [
    ...view.activeIds,
    ...Object.keys(amounts).filter((id) => !view.activeIds.includes(id)),
  ];
  const split = amountSplit(agorot, amounts, amountIds, view.nameOf);
  // Likewise a chip for anyone who shared it, or was in the car, kept when unticked; and for
  // anyone ticked who has left since, so they can be unticked.
  const shareIds = [
    ...new Set([...view.activeIds, ...(startShares ?? car?.shares ?? []), ...shares]),
  ];
  // While the split is still the last expense's: how many members it leaves out.
  const asLast = last?.length === shares.length && last.every((id) => shares.includes(id));
  const leftOut = asLast ? view.activeIds.length - shares.length : 0;
  const carNote =
    car && sameShares(shares, car.shares)
      ? he.addExpense.carSplit(car.payer === me ? undefined : view.displayNameOf(car.payer))
      : undefined;
  // By amount, who shares it is whoever has an amount; the chips are for the other modes.
  const usedShares = byAmount ? split.shares : shares;
  const usedParts = byAmount ? split.parts : [];
  // The API takes no one who has left the trip on a new expense, and they may leave while the form
  // is open. Saying so here keeps what was typed.
  const payerLeft = expense ? [] : notIn(view, [payer]);
  const sharesLeft = expense ? [] : notIn(view, usedShares);
  const leftText =
    payerLeft.length > 0
      ? he.addExpense.payerLeft(view.displayNameOf(payer))
      : sharesLeft.length > 0
        ? he.addExpense.sharesLeft(sharesLeft.map(view.displayNameOf))
        : undefined;
  const owed = byAmount
    ? split.owed
    : agorot
      ? owedShares({ amountAgorot: agorot, shares, weights: usedWeights })
      : new Map<string, number>();
  const owedFor = (id: string) => owed.get(id) ?? 0;
  const values: ExpenseValues = {
    description: what.trim(),
    paidBy: payer,
    spentOn: day,
    amountAgorot: agorot,
    shares: usedShares,
    parts: usedParts,
    weights: usedWeights,
    ...(byAmount && { owed }),
  };
  // As the form first held it: what an edit is compared with.
  const [opened] = useState(() =>
    // A draft's values are changes already: compare with the expense before them.
    draft && expense ? (typed?.opened ?? savedValues(expense)) : values,
  );
  const unbought = expense
    ? []
    : view.items.filter((i) => i.list === 'buy' && !linkedExpense(i.id, data.expenses)).slice(0, 6);
  const valid =
    !!agorot && !!what.trim() && !leftText && (byAmount ? !split.error : shares.length > 0);
  // A payer who has since left the trip stays on the expense, so they stay on offer.
  // Whoever the form opened on comes right after me, in sight without scrolling the row.
  const firstPayer = expense?.paidBy ?? car?.payer;
  const payers = [
    ...new Set([...(firstPayer ? [me, firstPayer] : []), ...view.activeIds, payer]),
  ].filter((id) => id === payer || view.activeIds.includes(id));

  const save = () => {
    if (!valid) {
      // Rather than a button that does nothing: say what's missing and go to the first of it.
      setTried(true);
      if (!agorot) amountRef.current?.focus();
      else if (!what.trim()) whatRef.current?.focus();
      // Its line may be scrolled out of sight.
      else if (leftText) showToast(leftText, 'error');
      return;
    }
    close(() => {
      const changes = expense && expenseChanges(opened, values, typed?.changes);
      // A shop that ended some other way: its photo goes to the expense that it made.
      const sendPhoto = () => {
        if (expense && receipt && !expense.hasReceipt) {
          sendReceipt(data.trip.id, expense.id, receipt);
        }
      };
      // Nothing touched: no edit to send or announce.
      if (changes && Object.keys(changes).length === 0) {
        if (draft) dropDraft(draft.id);
        sendPhoto();
        return;
      }
      if (draft?.kind === 'run') dropDraft(draft.id);
      const kept: ExpenseDraft = {
        kind: 'expense',
        id: typed?.id ?? newId(),
        tripId: data.trip.id,
        refused: false,
        expenseId: expense?.id,
        opened: expense && opened,
        changes,
        values,
        carId,
        amount,
        what,
        payer,
        day,
        shares,
        amounts,
        // As the form showed it: what follows the trip may change by the time it's reopened.
        choice: { mode, ...(mode === 'weights' && { weights: usedWeights }) },
        itemId,
        receipt,
      };
      if (expense && changes) {
        sendDraft(act, kept, { type: 'editExpense', expenseId: expense.id, changes }, () => {
          sendPhoto();
          // An amount left alone may have changed meanwhile: say the one it has now.
          const saved = changes.amountAgorot ?? expense.amountAgorot;
          showToast(he.editExpense.saved(formatShekel(saved)), 'success');
        });
        return;
      }
      const fields = {
        description: what.trim(),
        amountAgorot: agorot,
        paidBy: payer,
        shares: usedShares,
        // Only a day other than today.
        ...(day !== today() && { spentOn: day }),
      };
      const uneven = {
        ...(usedParts.length > 0 && { parts: usedParts }),
        ...(Object.keys(usedWeights).length > 0 && { weights: usedWeights }),
      };
      const added = { id: kept.id, ...fields, ...uneven, itemId };
      // The money tab scrolls to it and marks it.
      requestReveal(data.trip.id, {
        kind: 'expense',
        description: fields.description,
        amountAgorot: agorot,
        before: data.expenses.map((e) => e.id),
      });
      // Its row shows before the API answers, so say when it went through, and what it costs me.
      const mine = owedFor(me);
      const at = new Date().toISOString();
      sendDraft(act, kept, { type: 'addExpense', expense: added, receipt, at }, (answer) => {
        const said = () =>
          showToast(
            mine
              ? he.addExpense.savedMine(formatShekel(mine))
              : he.addExpense.saved(formatShekel(agorot)),
            'success',
          );
        const saved = answer as Expense;
        if (!typed || sameExpense(saved, values)) said();
        else correctExpense(act, saved, { ...kept, receipt: undefined }, said);
      });
    });
  };

  return (
    <Sheet
      title={expense ? he.editExpense.title : he.addExpense.title}
      onClose={close}
      footer={
        <>
          {!expense && !car && (
            <PeopleLine
              data={data}
              view={view}
              shares={shares}
              equal={mode === 'equal'}
              here={here && byPeople && mode === 'weights'}
              onChange={(only) => {
                setHere(only);
                // Weights typed by hand before would count over the trip's numbers.
                setChoice({});
              }}
            />
          )}
          {draft && <DraftReason runOver={draft.kind === 'run'} />}
          <PillButton
            label={expense ? he.editExpense.save : he.addExpense.save}
            size="lg"
            wide
            onPress={save}
            {...testId('expense-save')}
          />
        </>
      }
    >
      <AmountField
        label={he.addExpense.amount}
        value={amount}
        onChangeText={setAmount}
        size="lg"
        testID="expense-amount"
        onSubmitEditing={save}
        ref={amountRef}
        error={amountError ?? (tried && !agorot ? he.addExpense.needAmount : undefined)}
      />
      {/* A calculator at the till: add another amount, see the total. The amount keyboard has
          no "+", so it's a button. */}
      <View style={styles.sumRow}>
        <PillButton
          label={he.addExpense.addToSum}
          variant="soft"
          size="sm"
          icon={<Icon name="plus" size={16} color={colors.primaryStrong} />}
          onPress={() => {
            setAmount((a) => (a.trim() && !a.trim().endsWith('+') ? `${a.trim()}+` : a));
            amountRef.current?.focus();
          }}
          {...testId('expense-amount-plus')}
        />
        {amount.includes('+') && agorot !== undefined && (
          <Text style={styles.sumTotal} accessibilityLiveRegion="polite">
            {he.addExpense.sumTotal(formatShekel(agorot))}
          </Text>
        )}
      </View>

      <View style={styles.field}>
        <TextField
          label={he.addExpense.what}
          value={what}
          onChangeText={(t) => {
            setWhat(t);
            setItemId(undefined);
          }}
          placeholder={he.addExpense.whatPlaceholder}
          ref={whatRef}
          error={tried && !what.trim() ? he.addExpense.needWhat : undefined}
          {...testId('expense-what')}
          onSubmitEditing={save}
          returnKeyType="done"
          maxLength={80}
          style={styles.whatInput}
        />
        {unbought.length > 0 && (
          <View style={styles.wrap}>
            <Text style={styles.meta}>{he.addExpense.fromList}</Text>
            {unbought.map((i) => (
              <SuggestionChip
                plus={false}
                key={i.id}
                label={i.name}
                onPress={() => {
                  setWhat(i.name);
                  setItemId(i.id);
                }}
              />
            ))}
          </View>
        )}
      </View>

      <PersonPicker
        view={view}
        ids={payers}
        value={payer}
        onChange={setPayer}
        label={he.addExpense.paidBy}
      />
      {payerLeft.length > 0 && (
        <Text
          style={styles.error}
          accessibilityLiveRegion="polite"
          {...testId('expense-payer-left')}
        >
          {he.addExpense.payerLeft(view.displayNameOf(payer))}
        </Text>
      )}

      <View style={styles.field}>
        <Text style={fieldStyles.label}>{he.addExpense.when}</Text>
        <View style={styles.wrap}>
          {[today(), addDays(today(), -1)].map((d, i) => (
            <FilterChip
              key={d}
              label={i === 0 ? he.addExpense.today : he.addExpense.yesterday}
              selected={!otherDay && day === d}
              onPress={() => {
                setOtherDay(false);
                setDay(d);
              }}
            />
          ))}
          <FilterChip
            label={he.addExpense.otherDay}
            selected={otherDay}
            onPress={() => setOtherDay(true)}
          />
        </View>
        {/* The calendar only for another day: today and yesterday are one tap each. */}
        {otherDay && <DateField label={he.addExpense.date} value={day} onChange={setDay} />}
      </View>

      <View style={styles.field}>
        <Text style={fieldStyles.label}>{he.addExpense.splitHow}</Text>
        <SegmentedControl
          options={SPLIT_MODES.map((value) => ({ value, label: he.addExpense.split[value] }))}
          value={mode}
          onChange={(next) => setChoice({ ...choice, mode: next })}
          testID="expense-split"
        />
        {savedAsIs && (
          <Text style={styles.meta} {...testId('expense-split-why')}>
            {he.addExpense.savedAsIs}
          </Text>
        )}
      </View>

      {!byAmount && (
        <>
          <SharePicker
            view={view}
            ids={shareIds}
            shares={shares}
            onChange={(next) => {
              setShares(next);
              setChoice(keepMode(choice, shares, next, people));
            }}
            amount={mode === 'equal' ? agorot : undefined}
            note={carNote ?? (leftOut > 0 ? he.addExpense.lastSplit(leftOut) : undefined)}
            noteId={carNote ? 'expense-split-car' : undefined}
            showHint={false}
          />
          {tried && shares.length === 0 && (
            <Text style={styles.error} accessibilityLiveRegion="polite">
              {he.addExpense.needShares}
            </Text>
          )}
        </>
      )}

      {mode === 'weights' && (
        <View style={styles.field}>
          {byPeople || canReset ? (
            <SplitWhy canReset={canReset} onReset={() => setChoice({ mode: 'weights' })} />
          ) : (
            !savedAsIs && <Text style={styles.meta}>{he.addExpense.weightsHint}</Text>
          )}
          <WeightList
            view={view}
            shares={shares}
            weights={weights}
            extra={people?.extra}
            owed={owed}
            onChange={(next) => setChoice(stepWeights(next, people))}
          />
          {perWeightText(agorot, shares, usedWeights) && (
            <Text style={styles.meta}>{perWeightText(agorot, shares, usedWeights)}</Text>
          )}
        </View>
      )}

      {byAmount && (
        <View style={styles.field}>
          <Text style={styles.meta}>{he.addExpense.amountsHint}</Text>
          <AmountList view={view} ids={amountIds} amounts={amounts} onChange={setAmounts} />
          {/* What's still to assign, or that it adds up: live, as the amounts are typed. Red once
              save was tried, or as soon as it's over the total. Not under a total that can't be
              used: its own field says why. */}
          {(!!agorot || (tried && !amountError)) && (
            <Text
              style={[
                styles.left,
                !split.error && styles.done,
                !!split.error && (tried || (split.left ?? 0) < 0) && styles.over,
              ]}
              accessibilityLiveRegion="polite"
              {...testId('expense-amounts-left')}
            >
              {split.error ?? he.addExpense.amountsDone}
            </Text>
          )}
        </View>
      )}

      {sharesLeft.length > 0 && (
        <Text
          style={styles.error}
          accessibilityLiveRegion="polite"
          {...testId('expense-shares-left')}
        >
          {he.addExpense.sharesLeft(sharesLeft.map(view.displayNameOf))}
        </Text>
      )}

      {!expense && <ReceiptField uri={receipt} onChange={setReceipt} />}
    </Sheet>
  );
}

const styles = StyleSheet.create({
  left: { ...type.itemTitle, color: colors.inkMuted },
  done: { color: colors.primaryStrong },
  over: { color: colors.brandStrong },
  error: { ...type.caption, color: colors.brandStrong },
  sumRow: { flexDirection: 'row', alignItems: 'center', gap: space[3], marginTop: -space[2] },
  sumTotal: { ...type.itemTitle, color: colors.primaryStrong },
  whatInput: { minHeight: 56, borderRadius: 20, paddingHorizontal: 18 },
  field: { gap: 10 },
  wrap: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 8 },
  meta: { fontFamily: fonts.regular, fontSize: 13, color: colors.inkMuted },
});
