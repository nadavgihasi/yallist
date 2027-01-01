import { parseShekel } from '@yallist/domain';

import { he } from '@/i18n/he';
import { settleMessage } from '@/lib/share';

import type { TripView } from './derive';

/** What I'm owed less what I owe: below 0 when I'm the one to pay. */
export const myBalance = (transfers: TripView['transfers'], me: string) =>
  transfers.reduce(
    (sum, t) => sum + (t.to === me ? t.amountAgorot : t.from === me ? -t.amountAgorot : 0),
    0,
  );

/** "+972501234567" → "0501234567": what Bit and PayBox take when it's pasted. */
export const localPhone = (e164: string) => `0${e164.replace(/^\+972/, '')}`;

/**
 * The settle-up message I send the group: every open transfer, in real names (the group reads it,
 * so no "אני"). The only phone in it is mine, and only while someone owes me.
 */
export function settleShareText(
  tripName: string,
  view: Pick<TripView, 'transfers' | 'memberById' | 'displayNameOf'>,
  me: string,
): string {
  const owed = view.transfers.some((t) => t.to === me);
  const phone = owed ? view.memberById.get(me)?.paymentPhone : undefined;
  return settleMessage(
    tripName,
    view.transfers.map((t) => ({
      from: view.displayNameOf(t.from),
      to: view.displayNameOf(t.to),
      amountAgorot: t.amountAgorot,
    })),
    phone ? { name: view.displayNameOf(me), phone: localPhone(phone) } : undefined,
  );
}

/**
 * A payment of part of what I owe someone, as typed: its agorot, or why it can't be marked.
 * Up to what's owed: more than that would turn the debt around.
 */
export function partialAmount(
  text: string,
  owed: number,
): { agorot: number; error?: undefined } | { agorot?: undefined; error?: string } {
  if (!text.trim()) return {};
  const agorot = parseShekel(text);
  if (agorot === undefined) return { error: he.invalidAmount };
  if (agorot > owed) return { error: he.settle.overOwed };
  return { agorot };
}
