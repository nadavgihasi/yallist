/**
 * Runs one start at a time: until it calls `done`, further runs do nothing. It takes effect at
 * once, where a disabled button only does after a re-render, so a quick second tap can't get by.
 */
export function oneAtATime() {
  let busy = false;
  return (start: (done: () => void) => void): void => {
    if (busy) return;
    busy = true;
    // A `done` counts once, so a late second call can't free a newer start.
    let finished = false;
    const done = () => {
      if (finished) return;
      finished = true;
      busy = false;
    };
    try {
      start(done);
    } catch (error) {
      // Nothing is in flight to call `done`, so free the next run.
      done();
      throw error;
    }
  };
}
