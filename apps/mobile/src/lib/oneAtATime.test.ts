import { describe, expect, it, vi } from 'vitest';

import { oneAtATime } from './oneAtATime';

describe('oneAtATime', () => {
  it('does nothing until the earlier start is done', () => {
    const run = oneAtATime();
    const second = vi.fn();
    run(() => {});
    run(second);
    expect(second).not.toHaveBeenCalled();
  });

  it('runs again after done', () => {
    const run = oneAtATime();
    const next = vi.fn();
    run((done) => done());
    run(next);
    expect(next).toHaveBeenCalledOnce();
  });

  it('runs again after a start that threw', () => {
    const run = oneAtATime();
    const next = vi.fn();
    expect(() =>
      run(() => {
        throw new Error('no');
      }),
    ).toThrow('no');
    run(next);
    expect(next).toHaveBeenCalledOnce();
  });

  it("ignores an old start's done once a newer one has begun", () => {
    const run = oneAtATime();
    let oldDone = () => {};
    const third = vi.fn();
    run((done) => {
      oldDone = done;
    });
    oldDone();
    run(() => {});
    oldDone();
    run(third);
    expect(third).not.toHaveBeenCalled();
  });
});
