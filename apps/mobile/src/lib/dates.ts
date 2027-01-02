import { he } from '@/i18n/he';

/** Dates are stored as `YYYY-MM-DD` (local, no time zone). */

const { weekdays: WEEKDAYS, weekdayLetters: LETTERS, months: MONTHS } = he.dates;
/** `בנובמבר` → `נובמבר` */
const MONTH_NAMES = MONTHS.map((m) => m.slice(1));

export function parseDate(iso: string): Date {
  const [y, m, d] = iso.split('-').map(Number);
  return new Date(y!, m! - 1, d);
}

export function toISODate(date: Date): string {
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

export function addDays(iso: string, days: number): string {
  const d = parseDate(iso);
  d.setDate(d.getDate() + days);
  return toISODate(d);
}

export function today(): string {
  return toISODate(new Date());
}

/** Whole days from `from` to `to` (both ISO). */
export function daysBetween(from: string, to: string): number {
  return Math.round((parseDate(to).getTime() - parseDate(from).getTime()) / 86_400_000);
}

/** ` 2027` when the date isn't in the current year, else empty. */
function yearSuffix(d: Date): string {
  return d.getFullYear() === new Date().getFullYear() ? '' : ` ${d.getFullYear()}`;
}

/**
 * `חמישי–שבת, 13–14 בנובמבר` / `שישי, 28 בנובמבר` / `שישי, 31 באוקטובר – ראשון, 2 בנובמבר`.
 * Adds the year when the trip isn't this year.
 */
export function formatRange(startsOn: string, endsOn: string): string {
  const a = parseDate(startsOn);
  const b = parseDate(endsOn);
  const wa = WEEKDAYS[a.getDay()];
  const wb = WEEKDAYS[b.getDay()];
  const sameYear = a.getFullYear() === b.getFullYear();
  if (startsOn === endsOn) return `${wa}, ${a.getDate()} ${MONTHS[a.getMonth()]}${yearSuffix(a)}`;
  if (sameYear && a.getMonth() === b.getMonth()) {
    return `${wa}–${wb}, ${a.getDate()}–${b.getDate()} ${MONTHS[a.getMonth()]}${yearSuffix(a)}`;
  }
  const startYear = sameYear ? '' : ` ${a.getFullYear()}`;
  return `${wa}, ${a.getDate()} ${MONTHS[a.getMonth()]}${startYear} – ${wb}, ${b.getDate()} ${MONTHS[b.getMonth()]}${sameYear ? yearSuffix(b) : ` ${b.getFullYear()}`}`;
}

/** `חמישי, 13.11` */
export function formatShort(iso: string): string {
  const d = parseDate(iso);
  return `${WEEKDAYS[d.getDay()]}, ${d.getDate()}.${d.getMonth() + 1}`;
}

/** `ה׳ 13.11`, for a row of days to choose from. */
export function formatTiny(iso: string): string {
  const d = parseDate(iso);
  return `${LETTERS[d.getDay()]} ${d.getDate()}.${d.getMonth() + 1}`;
}

/** A moment's time of day, local: `21:40`. */
export function formatTime(iso: string): string {
  const d = new Date(iso);
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

/** A moment (ISO timestamp) in local time: `חמישי, 12 בנובמבר · 21:40`. */
export function formatMoment(iso: string): string {
  const d = new Date(iso);
  const day = toISODate(d);
  return `${formatRange(day, day)} · ${formatTime(iso)}`;
}

/** The day an expense was spent: the one entered, else the local day it was added. */
export function spentDay(expense: { spentOn?: string; createdAt?: string }): string {
  return expense.spentOn ?? (expense.createdAt ? toISODate(new Date(expense.createdAt)) : today());
}

/** `אוגוסט` / `אוגוסט 2025` */
export function monthName(iso: string): string {
  const d = parseDate(iso);
  return `${MONTH_NAMES[d.getMonth()]}${yearSuffix(d)}`;
}

/** `שישי` */
export const weekday = (iso: string): string => WEEKDAYS[parseDate(iso).getDay()]!;

export type CountdownPhase = 'before' | 'tomorrow' | 'today' | 'during' | 'after';

/**
 * Where a trip is in time, and how to say it: `עוד 14 ימים` / `מחר!` / `היום` (a one-day trip) /
 * `יום 1 מתוך 2` from the first day to the last / `הסתיים`.
 */
export function countdown(
  startsOn: string,
  endsOn: string,
  now = today(),
): { phase: CountdownPhase; label: string } {
  const c = he.countdown;
  const days = daysBetween(now, startsOn);
  if (days > 1) return { phase: 'before', label: days === 2 ? c.twoDays : c.days(days) };
  if (days === 1) return { phase: 'tomorrow', label: c.tomorrow };
  if (daysBetween(now, endsOn) < 0) return { phase: 'after', label: c.ended };
  if (startsOn === endsOn) return { phase: 'today', label: c.today };
  return { phase: 'during', label: c.day(1 - days, daysBetween(startsOn, endsOn) + 1) };
}

/** The end date after the start moves to `nextStart`: kept, unless the start passed it; then the trip keeps its length. */
export function endAfterMovingStart(startsOn: string, endsOn: string, nextStart: string): string {
  if (endsOn >= nextStart) return endsOn;
  return addDays(nextStart, Math.max(0, daysBetween(startsOn, endsOn)));
}

const FRIDAY = 5;

/** The dates a new trip starts from: the first Friday to Saturday at least a week away. */
export function nextWeekend(now = today()): { startsOn: string; endsOn: string } {
  const week = addDays(now, 7);
  const startsOn = addDays(week, (FRIDAY - parseDate(week).getDay() + 7) % 7);
  return { startsOn, endsOn: addDays(startsOn, 1) };
}

/**
 * Dates for going again: the same length, 364 days on until the start isn't past, so the
 * weekdays stay.
 */
export function nextDates(
  startsOn: string,
  endsOn: string,
  now = today(),
): { startsOn: string; endsOn: string } {
  let next = addDays(startsOn, 364);
  while (next < now) next = addDays(next, 364);
  return { startsOn: next, endsOn: addDays(next, daysBetween(startsOn, endsOn)) };
}
