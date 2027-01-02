import { he } from '@/i18n/he';
import { countdown, daysBetween, today } from '@/lib/dates';

export interface Sun {
  /** Days to the trip, for the sun's height. */
  days: number;
  /** What is written on it: a small line, the big one, a small line. None after the trip. */
  words?: [string, string, string];
  /** The same, as a sentence. */
  label: string;
}

/** What a trip's sun says, and how high it stands. Pass `now` from `useToday()`. */
export function sunOf(startsOn: string, endsOn: string, now = today()): Sun {
  const { phase, label } = countdown(startsOn, endsOn, now);
  const days = daysBetween(now, startsOn);
  const c = he.countdown.sun;
  if (phase === 'before') return { days, words: [c.in, `${days}`, c.days], label };
  if (phase === 'tomorrow') return { days, words: ['', c.tomorrow, ''], label };
  if (phase === 'today') return { days, words: ['', c.today, ''], label };
  if (phase === 'after') return { days: 0, label };
  // During the trip it starts high and sinks a little every day.
  const day = 1 - days;
  const last = daysBetween(startsOn, endsOn) + 1;
  return {
    days: 21 - (19 * (day - 1)) / (last - 1),
    words: [c.day, `${day}`, c.outOf(last)],
    label,
  };
}
