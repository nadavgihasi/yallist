import { parseShekel } from '@yallist/domain';

import { he } from '@/i18n/he';

/** "+972501234567" → "0501234567": what Bit and PayBox take when it's pasted. */
export const localPhone = (e164: string) => `0${e164.replace(/^\+972/, '')}`;

/**
 * My name and number for the shared settle-up message: only while someone owes me. The group
 * reads it, so nobody else's phone is ever a candidate.
 */
export function phoneToShare(
  transfers: { to: string }[],
  me: string,
  name: string,
  paymentPhone: string | null | undefined,
): { name: string; phone: string } | undefined {
  if (!paymentPhone || !transfers.some((t) => t.to === me)) return undefined;
  return { name, phone: localPhone(paymentPhone) };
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
