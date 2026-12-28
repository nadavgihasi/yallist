/** How wide characters are in Rubik, as parts of the font size: for a digit, the widest one. */
const BOLD = { digit: 0.71, separator: 0.3, shekel: 1.04 };
const REGULAR = { digit: 0.64, separator: 0.26, shekel: 0.84 };
/** "הוצאות " and "· חלק ", the words of he.balances.paidAndShare, in Rubik Regular. */
const PAID_WORD = 3.14;
const SHARE_WORD = 2.6;

/** The most room an amount, as formatShekel prints it, can take at a font size. */
export function amountWidth(text: string, fontSize: number, font = BOLD): number {
  let ems = 0;
  for (const c of text) {
    ems += c === ',' || c === '.' ? font.separator : c === '₪' ? font.shekel : font.digit;
  }
  return ems * fontSize;
}

/** The largest font size, up to `max`, at which an amount fits `width`. */
export function amountSize(text: string, width: number, max: number): number {
  return Math.max(14, Math.min(max, Math.floor(width / amountWidth(text, 1))));
}

/** The room he.balances.paidAndShare needs to take two lines: what was paid, then the share. */
export function paidAndShareWidth(paid: string, share: string, fontSize: number): number {
  return Math.max(
    PAID_WORD * fontSize + amountWidth(paid, fontSize, REGULAR),
    SHARE_WORD * fontSize + amountWidth(share, fontSize, REGULAR),
  );
}
