import { useIsMutating } from '@tanstack/react-query';
import { formatShekel } from '@yallist/domain';
import { useEffect, useRef, useState, useSyncExternalStore, type ReactNode } from 'react';
import { Pressable, StyleSheet, Text, useWindowDimensions, View } from 'react-native';

import { Tap } from '@/components/Tap';
import { Avatar } from '@/components/Avatar';
import { Callout } from '@/components/Callout';
import { Segments } from '@/components/Controls';
import { EmptyState } from '@/components/EmptyState';
import { Icon } from '@/components/Icon';
import { Group, NextCard } from '@/components/Rows';
import { PillButton } from '@/components/PillButton';
import { showToast } from '@/components/Toast';
import { he, joinNames } from '@/i18n/he';
import { formatMoment, today } from '@/lib/dates';
import { newId } from '@/lib/newId';
import { open } from '@/lib/open';
import { shareToWhatsApp } from '@/lib/shareToWhatsApp';
import { testId } from '@/lib/testId';
import { isOnItsWay, subscribeDrafts } from '@/state/moneyDrafts';
import { useReceiptUpload } from '@/state/receipts';
import type { Action } from '@/state/reducer';
import { awaitAnswer, tripKey, useTripAction } from '@/state/trips';
import type { TripData } from '@/state/types';
import { colors, radius, space, type } from '@/theme';

import { amountWidth } from './amountSize';
import { balanceState, BalanceList } from './BalanceList';
import type { TripView } from './derive';
import { dayLabel, expenseDays, expenseEffect, type ExpenseEffect } from './expenseDays';
import { FitAmount } from './FitAmount';
import { MONEY_PARTS, type MoneyPart } from './parts';
import { PayNumberAsk } from './PayNumberAsk';
import { PayRow } from './PayRow';
import { expenseKey } from './reveal';
import { RevealTarget } from './RevealTarget';
import { DraftCards } from './DraftCards';
import { sharedText } from './runSplit';
import { settleShareText } from './settle';

const OWED_AVATAR = 36;

/**
 * The money tab, in two views (`part`): the expenses, and settling up (my number, who pays
 * whom, the payments). The trip screen keeps the view in the URL.
 */
export function MoneyTab({
  data,
  view,
  me,
  part,
  onPart,
}: {
  data: TripData;
  view: TripView;
  me: string;
  part: MoneyPart;
  onPart: (part: MoneyPart) => void;
}) {
  const act = useTripAction(data.trip.id);
  const { fontScale } = useWindowDimensions();
  // Transfers come from the API: until it answers, a second tap would pay twice.
  const saving = useIsMutating({ mutationKey: tripKey(data.trip.id) }) > 0;
  // `saving` only takes hold after a render: two taps in one frame (a double tap, or a tap on
  // the button that moved under the finger) would both get through. This blocks the second at
  // once, until the first has been answered.
  const recording = useRef(false);
  useEffect(() => {
    if (!saving) recording.current = false;
  }, [saving]);
  const sum = (xs: { amountAgorot: number }[]) => xs.reduce((n, x) => n + x.amountAgorot, 0);
  const names = (ids: string[]) => joinNames([...new Set(ids)].map(view.displayNameOf));

  // The greedy matcher can split my debt across several people, so show all of it. My own
  // transfers live in the card at the top; the list below has only everyone else's.
  const myOpen = view.transfers.filter((t) => t.from === me);
  const toMe = view.transfers.filter((t) => t.to === me);
  const others = view.transfers.filter((t) => t.from !== me && t.to !== me);
  const title =
    myOpen.length > 0 ? he.money.payTo(names(myOpen.map((t) => t.to))) : he.balances.getsMine;
  const amount = sum(myOpen.length > 0 ? myOpen : toMe);

  // Recorded payments fold into one line; one just recorded opens it and stands out a moment.
  const [showPayments, setShowPayments] = useState(false);
  const [fresh, setFresh] = useState<string>();
  useEffect(() => {
    if (!fresh) return;
    const timer = setTimeout(() => setFresh(undefined), 4000);
    return () => clearTimeout(timer);
  }, [fresh]);

  // Anyone records any payment, and it counts at once: nobody confirms it. Once the API has it,
  // the toast names it and offers to take it back.
  const record = (fromUser: string, toUser: string, amountAgorot: number) => {
    if (recording.current) return;
    recording.current = true;
    const sent = { id: newId(), fromUser, toUser, amountAgorot };
    const action: Action = { type: 'recordPayment', ...sent, at: new Date().toISOString() };
    awaitAnswer(action, {
      onSaved: (payment) => {
        const id = (payment as { id?: string } | undefined)?.id;
        if (id) {
          setFresh(id);
          setShowPayments(true);
        }
        const text = he.money.recordedPair(
          view.nameOf(fromUser),
          view.nameOf(toUser),
          formatShekel(amountAgorot),
        );
        const undo = id
          ? {
              label: he.money.undo,
              onPress: () => {
                act({ type: 'deletePayment', paymentId: id });
                showToast(he.money.undone);
              },
            }
          : undefined;
        showToast(text, 'success', undo);
      },
      // useTripAction says it failed.
      onError: () => undefined,
    });
    act(action);
  };
  // Square: nothing open either way (what I paid is already in the transfers).
  const square = myOpen.length === 0 && toMe.length === 0;

  const tabs = (
    <Segments
      options={MONEY_PARTS.map((p) => ({
        value: p,
        label:
          p === 'expenses'
            ? he.trip.tabCount(he.money.parts.expenses, data.expenses.length)
            : he.money.parts.settle,
      }))}
      value={part}
      onChange={onPart}
      testID="money-part"
    />
  );

  const drafts = <DraftCards data={data} view={view} />;

  if (part === 'expenses') {
    return (
      <View style={styles.wrap}>
        {tabs}
        {drafts}
        <Expenses
          data={data}
          view={view}
          me={me}
          owed={toMe.length > 0}
          onSettle={() => onPart('settle')}
        />
        <HistoryLink tripId={data.trip.id} />
      </View>
    );
  }

  return (
    <View style={styles.wrap}>
      {tabs}
      {drafts}
      {data.expenses.length === 0 && data.payments.length === 0 ? (
        // Nothing spent yet: nothing to celebrate, and nothing to settle.
        <EmptyState title={he.money.noExpenses} text={he.money.noExpensesText} />
      ) : (
        <Standing open={!square}>
          {square ? (
            // Nothing to pay or receive: the done check, as on a packed item, instead of ₪0.
            <View style={styles.square}>
              <View style={styles.squareCheck}>
                <Icon name="check" size={28} color={colors.onPrimary} />
              </View>
              <Text style={styles.squareTitle}>{he.money.allSquare}</Text>
              <Text style={styles.heroText}>{he.money.allSquareText}</Text>
            </View>
          ) : (
            <>
              <Text style={styles.heroTitle}>{title}</Text>
              {/* Owing in orange, owed in teal: the same colours as the balances below. */}
              <FitAmount
                agorot={amount}
                fontSize={type.bigNumber.fontSize}
                style={[
                  styles.heroAmount,
                  { color: myOpen.length > 0 ? colors.brandStrong : colors.owed },
                ]}
              />
            </>
          )}
          {myOpen.length > 0 ? (
            <View style={styles.payRows}>
              <Text style={styles.heroText}>{he.settle.payIn}</Text>
              {myOpen.map((t) => (
                <PayRow
                  key={t.to}
                  view={view}
                  transfer={t}
                  tripName={data.trip.name}
                  saving={saving}
                  onMark={(amountAgorot) => record(me, t.to, amountAgorot)}
                />
              ))}
            </View>
          ) : (
            toMe.length > 0 && (
              <View style={styles.owedRows}>
                {toMe.map((t, i) => (
                  <View key={t.from} style={[styles.owedRow, i > 0 && styles.rowRule]}>
                    {/* As wide as the amount at least: when that leaves no room for the button,
                        the button wraps. */}
                    <View
                      style={[
                        styles.owedPerson,
                        {
                          minWidth:
                            OWED_AVATAR +
                            space[3] +
                            fontScale *
                              amountWidth(formatShekel(t.amountAgorot), type.row.fontSize),
                        },
                      ]}
                    >
                      <Avatar person={view.avatarOf(t.from)} size={OWED_AVATAR} ring={false} />
                      {/* The bare name: a Hebrew letter before an English one would make the line
                          right to left, and cut off the name's start. */}
                      <View style={styles.owedWho}>
                        <Text style={styles.owedName} numberOfLines={1}>
                          {view.displayNameOf(t.from)}
                        </Text>
                        <Text style={styles.amount}>{formatShekel(t.amountAgorot)}</Text>
                      </View>
                    </View>
                    <PillButton
                      label={he.money.received}
                      accessibilityLabel={he.money.receivedFrom(
                        formatShekel(t.amountAgorot),
                        view.displayNameOf(t.from),
                      )}
                      variant="pill"
                      style={styles.owedButton}
                      icon={<Icon name="check" size={16} color={colors.primaryStrong} />}
                      disabled={saving}
                      onPress={() => record(t.from, me, t.amountAgorot)}
                      {...testId(`received-${t.from}`)}
                    />
                  </View>
                ))}
              </View>
            )
          )}
        </Standing>
      )}

      {toMe.length > 0 && <PayNumberAsk tripId={data.trip.id} canDecline={false} />}

      {view.transfers.length > 0 && (
        <PillButton
          label={he.money.shareSettle}
          accessibilityLabel={he.money.shareSettleLabel}
          variant="pill"
          size="md"
          wide
          icon={<Icon name="share" size={20} color={colors.primaryStrong} />}
          disabled={saving}
          onPress={() => shareToWhatsApp(settleShareText(data.trip.name, view, me))}
          {...testId('settle-share')}
        />
      )}

      {/* Everyone else's open transfers, then the payments recorded so far, folded. */}
      {data.expenses.length + data.payments.length > 0 && (
        <Group title={he.money.settling}>
          {others.length === 0 && (
            <Text style={styles.expenseWho}>
              {view.transfers.length === 0 ? he.money.noneOpen : he.money.othersSquare}
            </Text>
          )}
          {others.length > 0 && view.transfers.length > others.length && (
            <Text style={styles.subhead}>{he.money.betweenOthers}</Text>
          )}
          {others.map((t) => (
            <View key={`${t.from}-${t.to}`} style={styles.transfer} {...testId('transfer')}>
              <FromTo view={view} from={t.from} to={t.to} />
              <View style={styles.transferEnd}>
                <Text style={styles.amount}>{formatShekel(t.amountAgorot)}</Text>
                <PillButton
                  label={he.money.transferPaid}
                  accessibilityLabel={he.money.transferPaidLabel(
                    view.displayNameOf(t.from),
                    view.displayNameOf(t.to),
                    formatShekel(t.amountAgorot),
                  )}
                  variant="pill"
                  disabled={saving}
                  onPress={() => record(t.from, t.to, t.amountAgorot)}
                  {...testId('transfer-paid')}
                />
              </View>
            </View>
          ))}

          {/* Why someone may pay a person who never paid for them. */}
          {view.transfers.length > 1 && (others.length > 0 || myOpen.length > 0) && (
            <Text style={styles.why}>{he.money.fewestTransfers}</Text>
          )}

          {data.payments.length > 0 && (
            <>
              <View style={styles.divider} />
              <Tap
                state={{ expanded: showPayments }}
                onPress={() => setShowPayments(!showPayments)}
                style={({ pressed }) => [styles.toggle, pressed && { opacity: 0.75 }]}
                {...testId('payments-toggle')}
              >
                <Text style={styles.toggleText}>
                  {he.money.paymentsCount(data.payments.length)}
                </Text>
                <View style={{ transform: [{ rotate: showPayments ? '90deg' : '-90deg' }] }}>
                  <Icon name="chevronEnd" size={18} color={colors.inkMuted} />
                </View>
              </Tap>
            </>
          )}
          {showPayments &&
            [...data.payments].reverse().map((p) => (
              <Pressable
                key={p.id}
                accessibilityRole="button"
                accessibilityLabel={he.money.openPayment(
                  view.displayNameOf(p.fromUser),
                  view.displayNameOf(p.toUser),
                  formatShekel(p.amountAgorot),
                )}
                onPress={() =>
                  open({
                    pathname: '/trips/[tripId]/payments/[paymentId]',
                    params: { tripId: data.trip.id, paymentId: p.id },
                  })
                }
                style={({ pressed }) => [
                  styles.payment,
                  p.id === fresh && styles.fresh,
                  pressed && { opacity: 0.75 },
                ]}
                {...testId('payment-row')}
              >
                <View style={styles.transfer}>
                  <FromTo view={view} from={p.fromUser} to={p.toUser} />
                  <Text style={[styles.amount, p.id !== fresh && styles.paid]}>
                    {formatShekel(p.amountAgorot)}
                  </Text>
                </View>
                <View style={styles.recorded}>
                  <Icon name="check" size={16} color={colors.brand} />
                  <Text style={styles.expenseWho}>
                    {p.createdBy === me
                      ? he.money.recordedByMe(formatMoment(p.createdAt))
                      : he.money.recordedBy(
                          view.displayNameOf(p.createdBy),
                          formatMoment(p.createdAt),
                        )}
                  </Text>
                </View>
              </Pressable>
            ))}
        </Group>
      )}

      {data.expenses.length > 0 && <BalanceList data={data} view={view} me={me} saving={saving} />}
      <HistoryLink tripId={data.trip.id} />
    </View>
  );
}

/** My own sum: the white card while there's something to act on, and on the paper once square. */
function Standing({ open, children }: { open: boolean; children: ReactNode }) {
  return open ? (
    <NextCard gap={space[1]}>{children}</NextCard>
  ) : (
    <View style={styles.summary}>{children}</View>
  );
}

/** The quiet end of both views, also when they are empty: who changed the money, and how. */
function HistoryLink({ tripId }: { tripId: string }) {
  return (
    <PillButton
      label={he.history.title}
      variant="text"
      icon={<Icon name="clock" size={18} color={colors.primaryStrong} />}
      style={styles.historyLink}
      onPress={() => open({ pathname: '/trips/[tripId]/money-history', params: { tripId } })}
      {...testId('money-history-link')}
    />
  );
}

/**
 * The expense log: the trip's total and my share (with where I stand, opening settling up), then
 * each day's expenses, newest first, each with my part of it. Or a way to add the first one.
 */
function Expenses({
  data,
  view,
  me,
  owed,
  onSettle,
}: {
  data: TripData;
  view: TripView;
  me: string;
  /** Someone has money to send me: a chance to say where to. */
  owed: boolean;
  onSettle: () => void;
}) {
  const balance = data.balances[me] ?? 0;
  const state = balanceState(balance);
  const askNumber = (fallback?: ReactNode) =>
    owed ? <PayNumberAsk tripId={data.trip.id} canDecline fallback={fallback} /> : fallback;
  return data.expenses.length === 0 ? (
    <>
      <EmptyState
        spot={data.trip.cover}
        title={he.money.noExpenses}
        text={he.money.noExpensesText}
        actions={[
          {
            label: he.money.addExpense,
            onPress: () =>
              open({
                pathname: '/trips/[tripId]/expenses/new',
                params: { tripId: data.trip.id },
              }),
          },
        ]}
      />
      {askNumber(<Callout title={he.states.tip} text={he.money.tip} />)}
    </>
  ) : (
    <>
      <View style={styles.summary}>
        <View style={styles.totals}>
          <View style={styles.total}>
            <Text style={styles.heroText}>{he.money.wholeTrip}</Text>
            <FitAmount
              agorot={view.totalSpent}
              fontSize={styles.stat.fontSize}
              style={styles.stat}
            />
          </View>
          <View style={styles.totalsRule} />
          <View style={styles.total}>
            <Text style={styles.heroText}>{he.money.myShare}</Text>
            <FitAmount agorot={view.myShare} fontSize={styles.stat.fontSize} style={styles.stat} />
          </View>
        </View>
        {balance !== 0 && (
          <Pressable
            accessibilityRole="button"
            onPress={onSettle}
            style={({ pressed }) => [styles.balanceLink, pressed && { opacity: 0.75 }]}
            {...testId('money-balance-link')}
          >
            <Text style={[styles.balanceLinkText, { color: state.color }]}>
              {he.money.balanceLink(
                balance > 0 ? he.balances.getsMine : he.balances.owesMine,
                formatShekel(Math.abs(balance)),
              )}
            </Text>
            <Icon name="chevronEnd" size={16} color={state.color} />
          </Pressable>
        )}
      </View>
      {askNumber()}
      {expenseDays(data.expenses, data.payments).map(({ day, expenses, payments, totalAgorot }) => (
        <Group key={day} title={dayLabel(day, today())} count={formatShekel(totalAgorot)}>
          {expenses.map((e) => {
            const who = [view.nameOf(e.paidBy), sharedText(e, view.activeIds, view.nameOf)]
              .filter(Boolean)
              .join(' · ');
            // Who shares each part, or pays for more people, is the point of it: a whole line.
            const uneven = Boolean(e.parts || e.weights);
            return (
              // The row opens the expense; its receipt has its own button beside it.
              <RevealTarget key={e.id} id={expenseKey(e.id)}>
                <View style={styles.expense}>
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel={he.expense.open(e.description)}
                    {...testId('expense-row')}
                    onPress={() =>
                      open({
                        pathname: '/trips/[tripId]/expenses/[expenseId]',
                        params: { tripId: data.trip.id, expenseId: e.id },
                      })
                    }
                    style={({ pressed }) => [styles.expenseOpen, pressed && { opacity: 0.75 }]}
                  >
                    <Avatar person={view.avatarOf(e.paidBy)} size={40} ring={false} />
                    <View style={styles.expenseBody}>
                      <View style={styles.expenseHead}>
                        <View style={styles.expenseBody}>
                          <Text style={styles.expenseWhat} numberOfLines={uneven ? 2 : 1}>
                            {e.description}
                          </Text>
                          {!uneven && (
                            <Text style={styles.expenseWho} numberOfLines={1}>
                              {who}
                            </Text>
                          )}
                        </View>
                        <View style={styles.expenseEnd}>
                          <Text style={styles.amount}>{formatShekel(e.amountAgorot)}</Text>
                          <EffectLine effect={expenseEffect(e, me)} />
                        </View>
                      </View>
                      {uneven && <Text style={styles.expenseWho}>{who}</Text>}
                    </View>
                  </Pressable>
                  <ReceiptButton tripId={data.trip.id} expense={e} />
                </View>
              </RevealTarget>
            );
          })}
          {/* Payments that day, quietly: they explain why balances moved. */}
          {payments.map((p) => (
            <Pressable
              key={p.id}
              accessibilityRole="button"
              accessibilityLabel={he.money.openPayment(
                view.displayNameOf(p.fromUser),
                view.displayNameOf(p.toUser),
                formatShekel(p.amountAgorot),
              )}
              onPress={() =>
                open({
                  pathname: '/trips/[tripId]/payments/[paymentId]',
                  params: { tripId: data.trip.id, paymentId: p.id },
                })
              }
              style={({ pressed }) => [styles.logPayment, pressed && { opacity: 0.75 }]}
              {...testId('log-payment')}
            >
              <View style={styles.logPaymentIcon}>
                <Icon name="check" size={16} color={colors.brand} />
              </View>
              <Text style={styles.expenseWho} numberOfLines={1}>
                {he.money.paidPair(view.nameOf(p.fromUser), view.nameOf(p.toUser))}
              </Text>
              <Text style={[styles.amount, styles.paid]}>{formatShekel(p.amountAgorot)}</Text>
            </Pressable>
          ))}
        </Group>
      ))}
    </>
  );
}

/** Under an expense's total: what it does to me, in the balance colours. */
function EffectLine({ effect }: { effect: ExpenseEffect }) {
  const [text, color] =
    effect.kind === 'lent'
      ? [he.money.lent(formatShekel(effect.amountAgorot)), colors.owed]
      : effect.kind === 'share'
        ? [he.money.myPart(formatShekel(effect.amountAgorot)), colors.brandStrong]
        : effect.kind === 'own'
          ? [he.money.ownExpense, colors.inkMuted]
          : [he.money.notInIt, colors.inkMuted];
  return <Text style={[styles.myPart, { color }]}>{text}</Text>;
}

/**
 * "who → whom": each side gets half the row and a long name ends in "…", so the row stays one
 * line and a short name is never squeezed by a long one.
 */
function FromTo({ view, from, to }: { view: TripView; from: string; to: string }) {
  return (
    <View style={styles.transferWho}>
      <View style={styles.transferPerson}>
        <Avatar person={view.avatarOf(from)} ring={false} />
        <Text style={styles.transferName} numberOfLines={1}>
          {view.nameOf(from)}
        </Text>
      </View>
      <Icon name="arrowEnd" size={18} color={colors.inkFaint} />
      <View style={styles.transferPerson}>
        <Avatar person={view.avatarOf(to)} ring={false} />
        <Text style={styles.transferName} numberOfLines={1}>
          {view.nameOf(to)}
        </Text>
      </View>
    </View>
  );
}

/** Opens the expense's receipt, or adds one; shows an upload in flight or failed. */
function ReceiptButton({
  tripId,
  expense,
}: {
  tripId: string;
  expense: TripData['expenses'][number];
}) {
  const upload = useReceiptUpload(expense.id);
  const onItsWay = useSyncExternalStore(subscribeDrafts, () => isOnItsWay(expense.id));
  const percent = Math.round((upload?.progress ?? 0) * 100);
  const label = upload
    ? upload.failed
      ? he.receipt.failed
      : he.receipt.uploading(percent)
    : expense.hasReceipt
      ? he.receipt.open
      : he.receipt.add;
  const color = upload?.failed
    ? colors.brandStrong
    : expense.hasReceipt
      ? colors.primaryStrong
      : colors.inkFaint;
  return (
    <Tap
      label={label}
      // Not sent yet: there is nothing to attach a photo to.
      disabled={onItsWay && !expense.hasReceipt}
      {...testId('expense-receipt')}
      onPress={() =>
        open({
          pathname: '/trips/[tripId]/expenses/[expenseId]/receipt',
          params: { tripId, expenseId: expense.id },
        })
      }
      style={({ pressed }) => [
        styles.receipt,
        expense.hasReceipt && { backgroundColor: colors.primaryTint },
        pressed && { opacity: 0.75 },
      ]}
    >
      {upload && !upload.failed ? (
        <Text style={styles.receiptPercent}>{percent}%</Text>
      ) : (
        <Icon name="receipt" size={20} color={color} />
      )}
    </Tap>
  );
}

const styles = StyleSheet.create({
  historyLink: { alignSelf: 'center' },
  wrap: { gap: space.group, paddingHorizontal: space[2] },
  summary: { gap: space[1] },
  receipt: {
    width: space.touch,
    height: space.touch,
    borderRadius: space.touch / 2,
    alignItems: 'center',
    justifyContent: 'center',
  },
  receiptPercent: { ...type.caption, color: colors.primaryStrong },
  heroTitle: { ...type.caption, color: colors.inkMuted },
  heroAmount: { ...type.bigNumber, color: colors.primaryStrong },
  heroText: { ...type.caption, color: colors.inkMuted },
  payRows: { gap: space[3], marginTop: space[3] },
  payment: { gap: space[1] },
  fresh: {
    backgroundColor: colors.primaryTint,
    borderRadius: radius.input,
    marginHorizontal: -space[2],
    paddingHorizontal: space[2],
    paddingVertical: space[1],
  },
  toggle: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    minHeight: space.touch,
  },
  toggleText: { ...type.row, color: colors.ink },
  owedRows: { marginTop: space[3] },
  owedRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    alignContent: 'center',
    columnGap: space[3],
    rowGap: space[1],
    minHeight: 58,
    paddingVertical: space[1],
  },
  owedPerson: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: space[3] },
  // At the row's end also when it is on a line of its own.
  owedButton: { marginStart: 'auto' },
  rowRule: { borderTopWidth: 1, borderTopColor: colors.line },
  why: { ...type.caption, fontSize: 13, lineHeight: 18, color: colors.inkMuted },
  logPayment: { flexDirection: 'row', alignItems: 'center', gap: space[3], minHeight: space.touch },
  logPaymentIcon: {
    width: 40,
    height: 28,
    alignItems: 'center',
    justifyContent: 'center',
  },
  owedWho: { flex: 1, minWidth: 0, alignItems: 'flex-start' },
  owedName: { ...type.row, color: colors.ink, maxWidth: '100%' },
  paid: { color: colors.inkMuted },
  divider: { height: 1, backgroundColor: colors.line, marginVertical: space[1] },
  subhead: { ...type.label, color: colors.inkMuted },
  square: { alignItems: 'center', gap: space[2], paddingVertical: space[2] },
  squareCheck: {
    width: 56,
    height: 56,
    borderRadius: 28,
    backgroundColor: colors.brand,
    alignItems: 'center',
    justifyContent: 'center',
  },
  squareTitle: { ...type.section, color: colors.ink },
  totals: { flexDirection: 'row', alignItems: 'stretch', gap: space[3] },
  total: { flex: 1, gap: 2 },
  totalsRule: { width: 1, backgroundColor: colors.line },
  // Half a card each: smaller than `stat`, so ₪2,040.00 fits on one line.
  stat: { ...type.stat, fontSize: 22, lineHeight: 28, color: colors.ink },
  balanceLink: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space[1],
    minHeight: space.touch,
  },
  balanceLinkText: { ...type.row },
  expenseEnd: { alignItems: 'flex-end', gap: 2 },
  myPart: {
    ...type.caption,
    fontSize: 13,
    lineHeight: 18,
    color: colors.inkMuted,
    fontVariant: ['tabular-nums'],
  },
  recorded: { flexDirection: 'row', alignItems: 'center', gap: space[1] },
  transferEnd: { alignItems: 'flex-end', gap: space[1] },
  transfer: { flexDirection: 'row', alignItems: 'center', gap: space[2], minHeight: space.touch },
  transferWho: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: space[2] },
  transferPerson: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: space[2] },
  transferName: { ...type.row, color: colors.ink, flexShrink: 1 },
  amount: { ...type.row, color: colors.ink },
  expense: { flexDirection: 'row', alignItems: 'center', gap: space[1], minHeight: 58 },
  expenseOpen: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: space[3] },
  expenseHead: { flexDirection: 'row', alignItems: 'center', gap: space[3] },
  expenseBody: { flex: 1, gap: space[1] },
  expenseWhat: { ...type.row, color: colors.ink },
  expenseWho: { ...type.caption, color: colors.inkMuted },
});
