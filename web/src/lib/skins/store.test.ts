import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { UserPrefs } from '@triton/shared';
import { createPrefsStore, fixedPrefsStore, type PrefsPatch } from './store';

/** A server whose answers the test gives one by one: `answer(true)` settles the request that is out. */
function server() {
  const waiting: ((ok: boolean) => void)[] = [];
  const send = vi.fn((_patch: PrefsPatch) => new Promise<boolean>((resolve) => { waiting.push(resolve); }));
  const answer = async (ok: boolean) => {
    waiting.shift()!(ok);
    await vi.advanceTimersByTimeAsync(0);
  };
  return { send, answer };
}
const accepts = () => vi.fn(async (_patch: PrefsPatch) => true);

beforeEach(() => { vi.useFakeTimers(); });
afterEach(() => { vi.useRealTimers(); });

describe('createPrefsStore', () => {
  it('shows a change at once and saves it 400 ms after the last one', async () => {
    const send = accepts();
    const store = createPrefsStore({ initial: null, send });
    expect(store.canEdit).toBe(true);
    for (const glassBlur of [4, 5, 6]) {
      store.set({ glassBlur });
      expect(store.get().glassBlur).toBe(glassBlur);
      await vi.advanceTimersByTimeAsync(100);
    }
    await vi.advanceTimersByTimeAsync(299);
    expect(send).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(1);
    expect(send.mock.calls).toEqual([[{ glassBlur: 6 }]]);
    await vi.advanceTimersByTimeAsync(10_000);
    expect(send).toHaveBeenCalledTimes(1);
  });

  it('sends a change made during a request when it returns', async () => {
    const { send, answer } = server();
    const store = createPrefsStore({ initial: null, send });
    store.set({ skin: 'winter', glassBlur: 5 });
    await vi.advanceTimersByTimeAsync(400);
    store.set({ glassFill: 0.8 });
    await vi.advanceTimersByTimeAsync(5000);
    expect(send).toHaveBeenCalledTimes(1); // one request at a time
    await answer(true);
    expect(send.mock.calls).toEqual([[{ skin: 'winter', glassBlur: 5 }], [{ glassFill: 0.8 }]]);
    await answer(true);
    expect(store.get()).toEqual({ skin: 'winter', glassBlur: 5, glassFill: 0.8 });
    expect(send).toHaveBeenCalledTimes(2);
  });

  it('removes a key with null', async () => {
    const send = accepts();
    const store = createPrefsStore({ initial: null, send });
    store.set({ glassFill: 0.6 });
    store.set({ glassFill: null });
    expect(store.get()).toEqual({});
    expect('glassFill' in store.get()).toBe(false);
    await vi.advanceTimersByTimeAsync(400);
    expect(send.mock.calls).toEqual([[{ glassFill: null }]]);
  });

  it('holding a key while offline: one request, one notice, back to the saved value, no retry', async () => {
    const { send, answer } = server();
    const heard = vi.fn();
    const failed = vi.fn();
    const store = createPrefsStore({ initial: { glassBlur: 7 }, send });
    store.onSaveFailed(failed);
    for (let i = 0; i < 30; i++) {
      store.set({ glassBlur: 8 + (i % 2) });
      await vi.advanceTimersByTimeAsync(30);
    }
    await vi.advanceTimersByTimeAsync(400);
    store.set({ skin: 'off' }); // still waiting when the answer comes: dropped with the rest
    store.subscribe(heard);
    await answer(false);
    expect(send).toHaveBeenCalledTimes(1);
    expect(failed).toHaveBeenCalledTimes(1);
    expect(heard).toHaveBeenCalledTimes(1);
    expect(store.get()).toEqual({ glassBlur: 7 });
    await vi.advanceTimersByTimeAsync(10_000);
    expect(send).toHaveBeenCalledTimes(1);
    expect(failed).toHaveBeenCalledTimes(1);

    store.set({ glassBlur: 9 }); // the next change is a fresh try, carrying nothing of what was dropped
    await vi.advanceTimersByTimeAsync(400);
    expect(send.mock.calls[1]).toEqual([{ glassBlur: 9 }]);
  });

  it('goes back to the last value the server took, not the first one', async () => {
    const { send, answer } = server();
    const store = createPrefsStore({ initial: { skin: 'winter', glassFill: 0.4 }, send });
    store.set({ skin: 'spring', glassFill: null });
    await vi.advanceTimersByTimeAsync(400);
    await answer(true);
    store.set({ skin: 'off' });
    await vi.advanceTimersByTimeAsync(400);
    await answer(false);
    expect(store.get()).toEqual({ skin: 'spring' });
  });

  it('says what was lost: what was sent, and what changed while it was out', async () => {
    const { send, answer } = server();
    const failed = vi.fn();
    const store = createPrefsStore({ initial: { skin: 'winter' }, send });
    store.onSaveFailed(failed);
    store.set({ news: 'skins' });
    await vi.advanceTimersByTimeAsync(400);
    store.set({ glassBlur: 9 });
    await answer(false);
    expect(failed.mock.calls).toEqual([[{ news: 'skins', glassBlur: 9 }]]);
    expect(store.get()).toEqual({ skin: 'winter' });
  });

  it('a request that throws counts as failed', async () => {
    const failed = vi.fn();
    const store = createPrefsStore({ initial: null, send: () => Promise.reject(new Error('offline')) });
    store.onSaveFailed(failed);
    store.set({ skin: 'off' });
    await store.flush();
    expect(failed).toHaveBeenCalledTimes(1);
    expect(store.get()).toEqual({});
  });

  it('one that throws before it even starts counts as failed too, and the next change is sent', async () => {
    const failed = vi.fn();
    const send = vi.fn(async (_patch: PrefsPatch) => true).mockImplementationOnce(() => { throw new Error('no fetch'); });
    const store = createPrefsStore({ initial: { skin: 'winter' }, send });
    store.onSaveFailed(failed);
    store.set({ skin: 'off' });
    await vi.advanceTimersByTimeAsync(400);
    expect(failed).toHaveBeenCalledTimes(1);
    expect(store.get()).toEqual({ skin: 'winter' });
    expect(store.hasPending()).toBe(false);

    store.set({ skin: 'spring' });
    await vi.advanceTimersByTimeAsync(400);
    expect(send).toHaveBeenLastCalledWith({ skin: 'spring' });
    expect(store.get()).toEqual({ skin: 'spring' });
    expect(store.hasPending()).toBe(false);
    expect(failed).toHaveBeenCalledTimes(1);
  });

  it('a change made on hearing of the failure is saved like any other', async () => {
    const { send, answer } = server();
    const store = createPrefsStore({ initial: null, send });
    const off = store.onSaveFailed(() => store.set({ glassBlur: 4 }));
    store.set({ skin: 'off' });
    await vi.advanceTimersByTimeAsync(400);
    await answer(false);
    off();
    expect(store.get()).toEqual({ glassBlur: 4 });
    await vi.advanceTimersByTimeAsync(400);
    expect(send.mock.calls[1]).toEqual([{ glassBlur: 4 }]);
  });

  it('get() is the same object until something changes, and only a change is heard or sent', async () => {
    const send = accepts();
    const heard = vi.fn();
    const onChange = vi.fn();
    const store = createPrefsStore({ initial: { skin: 'winter' }, send, onChange });
    const off = store.subscribe(heard);
    const before = store.get();
    store.set({ skin: 'winter' });
    store.set({ glassFill: null });
    store.adopt({ skin: 'winter' });
    expect(store.get()).toBe(before);
    expect(heard).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(1000);
    expect(send).not.toHaveBeenCalled();

    store.set({ skin: 'off' });
    const after = store.get();
    expect(after).not.toBe(before);
    expect(before).toEqual({ skin: 'winter' }); // what a reader holds is never edited under it
    await vi.advanceTimersByTimeAsync(1000); // saved: nothing the student sees changed
    expect(store.get()).toBe(after);
    expect(heard).toHaveBeenCalledTimes(1);
    off();
    store.set({ skin: 'winter' });
    expect(heard).toHaveBeenCalledTimes(1);
  });

  it('onChange hears every value shown: each change, the one gone back to, and an adopted one', async () => {
    const { send, answer } = server();
    const seen: UserPrefs[] = [];
    const store = createPrefsStore({ initial: null, send, onChange: (now) => seen.push(now) });
    expect(seen).toEqual([]);
    store.set({ glassBlur: 4 });
    store.set({ glassBlur: 5 });
    await vi.advanceTimersByTimeAsync(400);
    await answer(false);
    store.adopt({ skin: 'spring' });
    expect(seen).toEqual([{ glassBlur: 4 }, { glassBlur: 5 }, {}, { skin: 'spring' }]);
  });

  it('adopts the server value only when nothing local is unsaved', async () => {
    const { send, answer } = server();
    const heard = vi.fn();
    const store = createPrefsStore({ initial: { skin: 'winter' }, send });
    store.adopt({ skin: 'spring' });
    expect(store.get()).toEqual({ skin: 'spring' });
    store.subscribe(heard);
    store.adopt(null);
    expect(store.get()).toEqual({});
    expect(heard).toHaveBeenCalledTimes(1);

    store.set({ skin: 'off' }); // waiting out the 400 ms
    store.adopt({ skin: 'summer' });
    expect(store.get()).toEqual({ skin: 'off' });
    await vi.advanceTimersByTimeAsync(400); // the request is out
    store.adopt({ skin: 'summer' });
    expect(store.get()).toEqual({ skin: 'off' });
    await answer(true);
    store.adopt({ skin: 'summer' });
    expect(store.get()).toEqual({ skin: 'summer' });

    // Adopted is what the server holds, so a failed save goes back to it.
    store.set({ skin: 'off' });
    await vi.advanceTimersByTimeAsync(400);
    await answer(false);
    expect(store.get()).toEqual({ skin: 'summer' });
  });

  it('hasPending from the change until the server has answered for all of it', async () => {
    const { send, answer } = server();
    const store = createPrefsStore({ initial: null, send });
    const whenFailed = vi.fn(() => store.hasPending());
    store.onSaveFailed(whenFailed);
    expect(store.hasPending()).toBe(false);
    store.set({ glassFill: null }); // changes nothing
    expect(store.hasPending()).toBe(false);

    store.set({ skin: 'off' });
    expect(store.hasPending()).toBe(true); // waiting out the 400 ms
    await vi.advanceTimersByTimeAsync(400);
    expect(store.hasPending()).toBe(true); // the request is out
    store.set({ glassBlur: 9 });
    await answer(true);
    expect(store.hasPending()).toBe(true); // the later change is out now
    await answer(true);
    expect(store.hasPending()).toBe(false);

    store.set({ skin: 'winter' });
    await vi.advanceTimersByTimeAsync(400);
    await answer(false);
    expect(whenFailed).toHaveReturnedWith(false);
    expect(store.hasPending()).toBe(false);

    store.set({ skin: 'winter' });
    await vi.advanceTimersByTimeAsync(400);
    store.dispose(); // like a stopped engine: nothing here can be saved any more
    expect(store.hasPending()).toBe(false);
  });

  it('flush sends now and resolves when idle; dispose cancels the timer', async () => {
    const { send, answer } = server();
    const store = createPrefsStore({ initial: null, send });
    await store.flush(); // nothing to send
    expect(send).not.toHaveBeenCalled();

    let done = false;
    store.set({ skin: 'off' });
    void store.flush().then(() => { done = true; });
    expect(send.mock.calls).toEqual([[{ skin: 'off' }]]);
    store.set({ glassBlur: 9 });
    await answer(true); // the first returned; the later change went out in its place
    expect(send.mock.calls[1]).toEqual([{ glassBlur: 9 }]);
    expect(done).toBe(false);
    await answer(true);
    expect(done).toBe(true);
    await vi.advanceTimersByTimeAsync(1000);
    expect(send).toHaveBeenCalledTimes(2);

    store.set({ skin: 'winter' });
    store.dispose();
    await vi.advanceTimersByTimeAsync(1000);
    await store.flush();
    expect(send).toHaveBeenCalledTimes(2);
  });

  it('a disposed store is silent: an answer still on its way, or a later change, does nothing', async () => {
    const { send, answer } = server();
    const heard = vi.fn();
    const store = createPrefsStore({ initial: null, send, onChange: heard });
    store.set({ skin: 'off' });
    await vi.advanceTimersByTimeAsync(400);
    heard.mockClear();
    store.subscribe(heard);
    store.onSaveFailed(heard);
    store.dispose();
    await answer(false);
    store.set({ skin: 'winter' });
    store.adopt({ skin: 'winter' });
    await vi.advanceTimersByTimeAsync(1000);
    expect(heard).not.toHaveBeenCalled();
    expect(send).toHaveBeenCalledTimes(1);
    expect(store.get()).toEqual({ skin: 'off' });
  });
});

describe('fixedPrefsStore', () => {
  it('a fixed store never sends and cannot be edited', async () => {
    const heard = vi.fn();
    const store = fixedPrefsStore({ skin: 'off' });
    store.subscribe(heard);
    store.onSaveFailed(heard);
    const before = store.get();
    expect(store.canEdit).toBe(false);
    store.set({ skin: 'winter' });
    expect(store.hasPending()).toBe(false);
    store.adopt({ skin: 'spring' });
    await store.flush();
    store.dispose();
    await vi.advanceTimersByTimeAsync(1000);
    expect(store.get()).toBe(before);
    expect(before).toEqual({ skin: 'off' });
    expect(heard).not.toHaveBeenCalled();
    expect(fixedPrefsStore(null).get()).toEqual({});
  });
});
