import {
  formatShekel,
  owedShares,
  RUN_MAX_AGOROT,
  runSummary,
  type Expense,
} from '@yallist/domain';
import { useLocalSearchParams } from 'expo-router';
import { useState, type ReactNode } from 'react';
import { Platform, Pressable, StyleSheet, Text, View } from 'react-native';

import { SegmentedControl } from '@/components/Controls';
import { AmountField } from '@/components/Fields';
import { Icon } from '@/components/Icon';
import { PillButton } from '@/components/PillButton';
import { Sheet } from '@/components/Sheet';
import { showToast } from '@/components/Toast';
import { amountsOf, sharesOf } from '@/features/trip/amountSplit';
import { useCloseSheet } from '@/features/trip/closeSheet';
import { deriveTrip } from '@/features/trip/derive';
import { DraftReason } from '@/features/trip/DraftCards';
import { sameMoney, savedValues } from '@/features/trip/expenseChanges';
import { perPersonText } from '@/features/trip/labels';
import { PeopleLine } from '@/features/trip/PeopleLine';
import {
  keepMode,
  peopleSplit,
  splitNow,
  splitSetting,
  stepWeights,
  type SplitChoice,
  type SplitMode,
} from '@/features/trip/peopleSplit';
import { ReceiptField } from '@/features/trip/ReceiptField';
import { RunParts } from '@/features/trip/RunParts';
import { runSplit, type PartDraft } from '@/features/trip/runSplit';
import { correctExpense, sendDraft } from '@/features/trip/sendDraft';
import { SharePicker, useShares } from '@/features/trip/SharePicker';
import { SplitWhy } from '@/features/trip/SplitWhy';
import { typedAmount } from '@/features/trip/typedAmount';
import { perWeightText, WeightList } from '@/features/trip/WeightList';
import { he } from '@/i18n/he';
import { spentDay, today } from '@/lib/dates';
import { newId } from '@/lib/newId';
import { testId } from '@/lib/testId';
import { findDraft, type RunDraft } from '@/state/moneyDrafts';
import { pickReceipt } from '@/state/receipts';
import { useMe } from '@/state/store';
import { useTrip, useTripAction } from '@/state/trips';
import type { TripData } from '@/state/types';
import { colors, space, type } from '@/theme';

/** A run is split equally or by weight; a part is its own amount. */
const SPLIT_MODES: readonly SplitMode[] = ['equal', 'weights'];

/** At the till (PACKING_SHOPPING_SPEC §6.7): one amount for the whole run. */
export default function FinishRun() {
  const params = useLocalSearchParams<{ tripId: string; draft?: string }>();
  const { tripId } = params;
  // One the API refused, as it was when the form opened.
  const [found] = useState(() => findDraft(params.draft));
  const data = useTrip(tripId);
  const me = useMe().userId;
  const run = data?.runs.find((r) => r.shopperId === me);
  if (!data || !run) return null;
  const draft = found?.kind === 'run' && found.runId === run.id ? found : undefined;
  return <FinishRunBody data={data} runId={run.id} draft={draft} />;
}

function FinishRunBody({
  data,
  runId,
  draft,
}: {
  data: TripData;
  runId: string;
  draft?: RunDraft;
}) {
  const me = useMe().userId;
  const tripId = data.trip.id;
  const act = useTripAction(tripId);
  // Back to the store screen, which leaves for the trip once the run is over.
  const close = useCloseSheet(tripId);
  const view = deriveTrip(data, me);
  const [amount, setAmount] = useState(draft?.amount ?? '');
  const [shares, setShares] = useShares(view, draft?.shares);
  const [editShares, setEditShares] = useState(false);
  // Parts of the total split between other people (alcohol, meat); none by default.
  const [parts, setParts] = useState<PartDraft[]>(draft?.parts ?? []);
  const [receipt, setReceipt] = useState(draft?.receipt);
  const [choice, setChoice] = useState<SplitChoice>(draft?.choice ?? {});

  const { inCart, notInCart } = runSummary(view.runClaims(runId), view.items);
  // Left on the shelf: what was mine before the run stays mine.
  const held = new Set(view.runClaims(runId).flatMap((c) => (c.heldQuantity ? [c.itemId] : [])));
  const stays = notInCart.filter((i) => held.has(i.id));
  const returns = notInCart.filter((i) => !held.has(i.id));
  const { agorot, error: amountError } = typedAmount(amount, RUN_MAX_AGOROT);
  // An API without the setting drops weights: it gets, and the screen shows, an equal split.
  const canWeigh = splitSetting(data) !== undefined;
  // By people for this run alone, while the trip splits equally (PeopleLine).
  const [here, setHere] = useState(false);
  const people = peopleSplit(data, view, here);
  const { mode, weights, used, byPeople, canReset } = splitNow(
    canWeigh ? choice : { mode: 'equal' },
    shares,
    people,
  );
  const weighted = mode === 'weights';
  const split = runSplit(agorot, shares, parts, used);
  const valid = !!agorot && !split.error;
  const total = shares.reduce((sum, id) => sum + (used[id] ?? 1), 0);
  const perPerson =
    parts.length === 0 ? perPersonText(agorot, weighted ? total : shares.length) : undefined;
  const rest = split.error ? undefined : split.rest;
  const restLine = perWeightText(rest, shares, used);

  const title = () => {
    if (parts.length > 0) return he.shop.finish.byParts;
    if (perPerson === undefined) return he.shop.finish.enterAmount;
    if (!weighted) return he.shop.finish.perPerson(perPerson);
    return byPeople ? he.item.perHead(perPerson) : he.addExpense.split.weights;
  };
  const text = () => {
    if (parts.length > 0) return split.error ?? he.shop.finish.whoPays;
    if (!weighted) return he.shop.finish.split(shares.length, view.activeIds.length);
    if (byPeople) return he.shop.finish.byPeople(total);
    return perWeightText(agorot, shares, used) ?? he.addExpense.split.weights;
  };

  const save = () => {
    if (!valid || inCart.length === 0) return;
    const sent = { amountAgorot: agorot, shares, parts: split.parts, weights: used };
    const values = {
      ...sent,
      description: he.shop.finish.expense,
      paidBy: me,
      spentOn: today(),
      ...(split.parts.length > 0 && { owed: owedShares(sent) }),
    };
    close(() =>
      sendDraft(
        act,
        {
          kind: 'run',
          id: draft?.id ?? newId(),
          tripId,
          refused: false,
          runId,
          shopper: me,
          itemIds: inCart.map((i) => i.id),
          amount,
          shares,
          values,
          parts,
          choice: { mode, ...(weighted && { weights: used }) },
          receipt,
        },
        {
          type: 'finishRun',
          runId,
          ...sent,
          receipt,
        },
        (answer) => {
          const saved = answer as Expense;
          if (!draft || sameMoney(savedValues(saved), values)) return;
          const spentOn = spentDay(saved);
          correctExpense(
            act,
            saved,
            {
              kind: 'expense',
              tripId,
              refused: false,
              values: { ...values, description: saved.description, spentOn },
              amount,
              what: saved.description,
              payer: me,
              day: spentOn,
              shares: sharesOf(sent),
              amounts: split.parts.length > 0 ? amountsOf(sent) : {},
              choice: split.parts.length > 0 ? { mode: 'parts' } : { mode, weights: used },
            },
            () => showToast(he.editExpense.saved(formatShekel(agorot)), 'success'),
          );
        },
      ),
    );
  };
  const cancel = () => close(() => act({ type: 'cancelRun', runId }));
  const photo = async () => {
    try {
      // The web's file input offers the camera on phones too.
      const uri = await pickReceipt(Platform.OS === 'web' ? 'library' : 'camera');
      if (uri) setReceipt(uri);
    } catch (error) {
      console.warn('Receipt pick failed', error);
      showToast(he.errors.failed, 'error');
    }
  };

  return (
    <Sheet
      title={he.shop.finish.title}
      onClose={close}
      gap={space[4]}
      footer={
        inCart.length === 0 ? (
          <>
            <PillButton label={he.shop.finish.empty} size="lg" wide disabled />
            <PillButton label={he.shop.cancel} variant="quiet" wide onPress={cancel} />
          </>
        ) : (
          <>
            <PeopleLine
              data={data}
              view={view}
              shares={shares}
              equal={!weighted}
              here={here && byPeople && weighted}
              onChange={(only) => {
                setHere(only);
                // Weights typed by hand before would count over the trip's numbers.
                setChoice({});
              }}
            />
            {draft && <DraftReason />}
            <PillButton
              label={he.shop.finish.save}
              size="lg"
              wide
              disabled={!valid}
              onPress={save}
              {...testId('shop-finish-save')}
            />
          </>
        )
      }
    >
      <AmountField
        label={he.shop.finish.amount}
        value={amount}
        onChangeText={setAmount}
        size="lg"
        testID="shop-finish-amount"
        onSubmitEditing={save}
        error={amountError}
      />
      {receipt ? (
        <ReceiptField uri={receipt} onChange={setReceipt} />
      ) : (
        <PillButton
          label={he.shop.finish.receipt}
          variant="soft"
          wide
          icon={<Icon name="camera" size={20} color={colors.primaryStrong} />}
          onPress={() => void photo()}
        />
      )}

      {inCart.length > 0 && (
        <Summary
          mark={
            <View style={[styles.mark, styles.bought]}>
              <Icon name="check" size={18} color={colors.onPrimary} strokeWidth={3} />
            </View>
          }
          title={he.shop.finish.bought(inCart.length)}
          text={inCart.map((i) => i.name).join(', ')}
        />
      )}
      {returns.length > 0 && (
        <Summary
          mark={<View style={[styles.mark, styles.returns]} />}
          title={he.shop.finish.returns(returns.map((i) => i.name))}
          text={he.shop.finish.returnsHint}
        />
      )}
      {stays.length > 0 && (
        <Summary
          mark={<View style={[styles.mark, styles.returns]} />}
          title={he.shop.finish.stays(stays.map((i) => i.name))}
          text={he.shop.finish.staysHint}
        />
      )}
      <Summary
        mark={
          <View style={[styles.mark, styles.split]}>
            <Icon name="userPlus" size={18} />
          </View>
        }
        title={title()}
        text={text()}
        action={
          <Pressable
            accessibilityRole="button"
            accessibilityState={{ expanded: editShares }}
            onPress={() => setEditShares(!editShares)}
            style={styles.change}
          >
            <Text style={styles.changeText}>{he.shop.finish.change}</Text>
          </Pressable>
        }
      />
      {editShares && (
        <>
          {canWeigh && (people || weighted) && (
            <SegmentedControl
              options={SPLIT_MODES.map((value) => ({ value, label: he.addExpense.split[value] }))}
              value={mode}
              onChange={(next) => setChoice({ ...choice, mode: next })}
              testID="shop-finish-mode"
            />
          )}
          <SharePicker
            view={view}
            shares={shares}
            onChange={(next) => {
              setShares(next);
              setChoice(keepMode(choice, shares, next, people));
            }}
            amount={weighted ? undefined : parts.length > 0 ? split.rest : agorot}
            showHint={!weighted}
            label={
              parts.length > 0 && split.rest !== undefined && split.rest > 0
                ? he.shop.finish.rest(formatShekel(split.rest))
                : undefined
            }
          />
          {weighted && (
            <>
              {byPeople || canReset ? (
                <SplitWhy canReset={canReset} onReset={() => setChoice({ mode: 'weights' })} />
              ) : (
                <Text style={styles.text}>{he.addExpense.weightsHint}</Text>
              )}
              <WeightList
                view={view}
                shares={shares}
                weights={weights}
                extra={people?.extra}
                owed={split.restOwed}
                onChange={(next) => setChoice(stepWeights(next, people))}
              />
              {/* Without parts, the summary above says the same. */}
              {parts.length > 0 && restLine !== undefined && (
                <Text style={styles.text}>{restLine}</Text>
              )}
            </>
          )}
          <RunParts
            view={view}
            parts={parts}
            onChange={setParts}
            note={weighted ? he.shop.finish.partsEqual : undefined}
          />
        </>
      )}
      {/* Under the parts, where they're edited: the total they come out of, and why it can't be
          saved yet or what each pays. */}
      {parts.length > 0 && (
        <View style={styles.owed} {...testId('shop-finish-owed')}>
          <Text style={styles.title} accessibilityRole="header">
            {agorot ? he.shop.finish.whoPaysOf(formatShekel(agorot)) : he.shop.finish.whoPays}
          </Text>
          {split.error && (
            <Text style={styles.error} accessibilityLiveRegion="polite">
              {split.error}
            </Text>
          )}
          {view.activeIds
            .map((id): [string, number] => [id, split.owed.get(id) ?? 0])
            .filter(([, owed]) => owed > 0)
            .map(([id, owed]) => (
              <View key={id} style={styles.owedRow}>
                <Text style={styles.text}>{view.displayNameOf(id)}</Text>
                <Text style={styles.owedAmount}>{formatShekel(owed)}</Text>
              </View>
            ))}
        </View>
      )}
    </Sheet>
  );
}

function Summary({
  mark,
  title,
  text,
  action,
}: {
  mark: ReactNode;
  title: string;
  text: string;
  action?: ReactNode;
}) {
  return (
    <View style={styles.summary}>
      {mark}
      <View style={styles.summaryText}>
        <Text style={styles.title}>{title}</Text>
        <Text style={styles.text}>{text}</Text>
      </View>
      {action}
    </View>
  );
}

const styles = StyleSheet.create({
  summary: { flexDirection: 'row', alignItems: 'center', gap: space[3] },
  summaryText: { flex: 1, gap: 2 },
  title: { ...type.itemTitle, color: colors.ink },
  text: { ...type.caption, color: colors.inkMuted },
  mark: { width: 32, height: 32, borderRadius: 16, alignItems: 'center', justifyContent: 'center' },
  bought: { backgroundColor: colors.brand },
  returns: { borderWidth: 2, borderStyle: 'dashed', borderColor: colors.inkMuted },
  split: { backgroundColor: colors.ground },
  change: { minHeight: space.touch, justifyContent: 'center', paddingHorizontal: space[1] },
  changeText: { ...type.buttonSm, color: colors.primaryStrong },
  owed: { gap: space[1] },
  error: { ...type.caption, color: colors.brandStrong },
  owedRow: { flexDirection: 'row', justifyContent: 'space-between', gap: space[3] },
  owedAmount: { ...type.itemTitle, color: colors.ink },
});
