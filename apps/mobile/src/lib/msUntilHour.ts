/** Milliseconds from `at` to the next time the local clock reaches one of `hours` (0 to 23). */
export function msUntilHour(at: Date, hours: readonly number[]): number {
  const next = hours.map((hour) => {
    // Built from the date's parts, so a change of clocks doesn't shift it by an hour.
    const on = (day: number) => new Date(at.getFullYear(), at.getMonth(), day, hour);
    const sameDay = on(at.getDate());
    return (sameDay > at ? sameDay : on(at.getDate() + 1)).getTime();
  });
  return Math.min(...next) - at.getTime();
}
