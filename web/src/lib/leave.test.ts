import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { saveBeforeLeaving } from './leave';

beforeEach(() => void vi.useFakeTimers());
afterEach(() => void vi.useRealTimers());

describe('saveBeforeLeaving', () => {
  /** Whether it has let go yet, asked without waiting for it. */
  function start(flush: () => Promise<unknown>) {
    const s = { done: false };
    void saveBeforeLeaving(flush).then(() => { s.done = true; });
    return s;
  }

  it('starts the save at once and waits for it', async () => {
    let saved!: () => void;
    const flush = vi.fn(() => new Promise<void>((r) => { saved = r; }));
    const s = start(flush);
    expect(flush).toHaveBeenCalledTimes(1);
    await vi.advanceTimersByTimeAsync(500);
    expect(s.done).toBe(false);
    saved();
    await vi.advanceTimersByTimeAsync(0);
    expect(s.done).toBe(true);
  });

  it('waits 3,000 ms at most', async () => {
    const s = start(() => new Promise(() => {}));
    await vi.advanceTimersByTimeAsync(2_999);
    expect(s.done).toBe(false);
    await vi.advanceTimersByTimeAsync(1);
    expect(s.done).toBe(true);
  });

  it('a save that fails, now or after it was given up on, does not throw', async () => {
    await expect(saveBeforeLeaving(() => Promise.reject(new Error('offline')))).resolves.toBeUndefined();
    await expect(saveBeforeLeaving(() => { throw new Error('at once'); })).resolves.toBeUndefined();
    const s = start(() => new Promise((_, reject) => { setTimeout(() => reject(new Error('late')), 5_000); }));
    await vi.advanceTimersByTimeAsync(6_000); // an unhandled rejection would fail the run
    expect(s.done).toBe(true);
  });
});
