import { formatShekel } from '@yallist/domain';

import type { IconName } from '@/components/Icon';
import { he } from '@/i18n/he';
import { isolate, rtl } from '@/lib/bidi';
import { formatTime, toISODate } from '@/lib/dates';
import type { MoneyEntry } from '@/state/moneyHistory';

/** The rows by local day, in the order they came: newest first. */
export function historyDays<E extends { at: string }>(entries: readonly E[]) {
  const days = new Map<string, E[]>();
  for (const entry of entries) {
    const day = toISODate(new Date(entry.at));
    const rows = days.get(day);
    if (rows) rows.push(entry);
    else days.set(day, [entry]);
  }
  return [...days].map(([day, rows]) => ({ day, entries: rows }));
}

const ICON_OF: Record<MoneyEntry['kind'], IconName> = {
  expense_added: 'plus',
  expense_edited: 'pencil',
  expense_deleted: 'trash',
  payment_added: 'check',
  payment_deleted: 'trash',
};

/** A kind a newer API added: it gets a generic row. */
const isKnown = (entry: MoneyEntry) => Object.hasOwn(ICON_OF, entry.kind);

/** What an edit changed, if it says: only the name or date leaves the balances as they were. */
function changesText(entry: MoneyEntry) {
  if (entry.kind !== 'expense_edited' || !entry.changed) return undefined;
  const { payer, split, details } = entry.changed;
  const { parts } = he.history;
  const list = [payer && parts.payer, split && parts.split, details && parts.details].filter(
    (part) => part !== false,
  );
  if (list.length === 0) return undefined;
  const text = he.history.changes(list.join(', '));
  const sameAmount = entry.amountAgorot !== null && entry.amountAgorot === entry.fromAgorot;
  return sameAmount && !payer && !split ? `${text} · ${he.history.sameBalances}` : text;
}

/** Everything one row says. `nameOf` is a member's display name. */
export function historyText(entry: MoneyEntry, me: string, nameOf: (id: string) => string) {
  const person = (id: string | null) => (id ? nameOf(id) : he.unknownPerson);
  const known = isKnown(entry);
  const copy = known ? he.history.by[entry.kind] : he.history.by.unknown;
  const who = entry.actorId === me ? copy.mine : copy.other(isolate(person(entry.actorId)));
  // The dot stays with the name, so a long one doesn't leave it at the start of a line.
  const byline = `${who}\u00a0· ${formatTime(entry.at)}`;

  let title: string;
  /** The title as a screen reader says it. */
  let spoken: string;
  if (!known) {
    title = spoken = he.history.unknownTitle;
  } else if ('paymentId' in entry) {
    const { fromUser, toUser } = entry;
    const short = (id: string | null) => isolate(id === me ? he.me : person(id));
    title = he.money.paidPair(short(fromUser), short(toUser));
    spoken = he.payment.sentence(
      fromUser === me ? he.payment.fromMe : he.payment.fromName(person(fromUser)),
      toUser === me ? he.payment.toMe : he.payment.toName(person(toUser)),
    );
  } else {
    spoken = entry.name ?? he.history.unnamed;
    title = rtl(spoken);
  }

  const amountAgorot = known ? entry.amountAgorot : null;
  const fromAgorot = entry.kind === 'expense_edited' ? entry.fromAgorot : null;
  const amountChanged = amountAgorot !== null && fromAgorot !== null && amountAgorot !== fromAgorot;
  const amount = amountAgorot === null ? undefined : formatShekel(amountAgorot);
  const previous = amountChanged ? he.history.previous(formatShekel(fromAgorot)) : undefined;
  const changes = changesText(entry);

  return {
    icon: known ? ICON_OF[entry.kind] : ('info' as const),
    title,
    amount,
    previous,
    changes,
    byline,
    label: [spoken, amount, previous, changes, byline].filter(Boolean).join(', '),
    /** What it tells about is gone: shown quietly. */
    gone: known && !entry.exists,
  };
}

/** The screen a row opens, if the expense or payment is still there. */
export function historyTarget(entry: MoneyEntry, tripId: string) {
  if (!isKnown(entry) || !entry.exists) return undefined;
  if ('paymentId' in entry) {
    const { paymentId } = entry;
    return paymentId
      ? ({
          pathname: '/trips/[tripId]/payments/[paymentId]',
          params: { tripId, paymentId },
        } as const)
      : undefined;
  }
  const { expenseId } = entry;
  return expenseId
    ? ({
        pathname: '/trips/[tripId]/expenses/[expenseId]',
        params: { tripId, expenseId },
      } as const)
    : undefined;
}
