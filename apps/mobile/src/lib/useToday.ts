import { useFocusEffect } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { AppState } from 'react-native';

import { today } from './dates';
import { MEAL_OVER_AT } from './mealHours';
import { msUntilHour } from './msUntilHour';

const MIDNIGHT = [0];

/** A timer stops while a laptop sleeps, and nothing says it woke: look again this often. */
const LONGEST_WAIT = 15 * 60_000;

/**
 * What `read` says, read again when the screen regains focus, when the app comes back to the
 * foreground, and as the local clock reaches one of `hours` while the screen stays open. `read`
 * and `hours` must be the same on every render.
 */
function useClock(read: () => string, hours: readonly number[]): string {
  const [value, setValue] = useState(read);
  useFocusEffect(useCallback(() => setValue(read()), [read]));
  useEffect(() => {
    let timer: ReturnType<typeof setTimeout>;
    const arm = () => {
      timer = setTimeout(
        () => {
          setValue(read());
          arm();
        },
        Math.min(msUntilHour(new Date(), hours), LONGEST_WAIT),
      );
    };
    arm();
    const sub = AppState.addEventListener('change', (state) => {
      if (state !== 'active') return;
      setValue(read());
      // A timer doesn't run in the background, so it is set again from the time it is now.
      clearTimeout(timer);
      arm();
    });
    return () => {
      clearTimeout(timer);
      sub.remove();
    };
  }, [read, hours]);
  return value;
}

/** Today's date (ISO), so a countdown never says "מחר" on the day itself. */
export function useToday(): string {
  return useClock(today, MIDNIGHT);
}

/** Midnight, and the hours at which a meal of the today card is over. */
const CARD_HOURS = [0, ...Object.values(MEAL_OVER_AT)];
const dayAndHour = () => `${today()} ${new Date().getHours()}`;

/** Today's date and the local hour, for the today card. */
export function useDayAndHour(): { day: string; hour: number } {
  const [day, hour] = useClock(dayAndHour, CARD_HOURS).split(' ');
  return { day: day!, hour: Number(hour) };
}
