import { formatShekel, MONEY_MAX_AGOROT, parseShekel } from '@yallist/domain';

import { he } from '@/i18n/he';

/**
 * A money field's text: its agorot, or why it can't be saved. The form closes before the API
 * answers, so an amount over its limit has to be stopped here, or what was typed is lost.
 */
export function typedAmount(
  text: string,
  max = MONEY_MAX_AGOROT,
): { agorot: number; error?: undefined } | { agorot?: undefined; error?: string } {
  if (!text.trim()) return {};
  const agorot = parseShekel(text);
  if (agorot === undefined) return { error: he.invalidAmount };
  if (agorot > max) return { error: he.amountTooBig(formatShekel(max)) };
  return { agorot };
}
