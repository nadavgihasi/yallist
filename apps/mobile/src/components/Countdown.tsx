import { Pill } from './Pill';

import { countdown } from '@/lib/dates';

/**
 * How long until the trip, or which day of it, as a pill on a cover.
 * Pass `now` from `useToday()` so it rolls over at midnight.
 */
export function Countdown({
  startsOn,
  endsOn,
  now,
  testID,
}: {
  startsOn: string;
  endsOn: string;
  now: string;
  testID?: string;
}) {
  const { label } = countdown(startsOn, endsOn, now);
  return <Pill label={label} tone="onCover" icon="clock" testID={testID} />;
}
