/**
 * The account's appearance preferences while the planner is open: a change shows at once and is saved shortly
 * after. Beside the sync engine and apart from it, so a skin that cannot be saved never holds up a plan. It moves
 * UserPrefs around without knowing what a value means; look.ts does.
 */
import type { UserPrefs } from '@triton/shared';

/** null removes the key, which puts it back to its default. */
export type PrefsPatch = { [K in keyof UserPrefs]?: UserPrefs[K] | null };

export interface PrefsStore {
  readonly canEdit: boolean;
  /** The same object until something changes. */
  get(): UserPrefs;
  set(patch: PrefsPatch): void;
  subscribe(fn: () => void): () => void;
  /** What a refocus refresh found on the server. Ignored while a local change is unsaved. */
  adopt(server: UserPrefs | null): void;
  /** Told what was not saved. */
  onSaveFailed(fn: (lost: PrefsPatch) => void): () => void;
  /** A change is waiting to go out or its request is; false once disposed, when it can no longer be saved. */
  hasPending(): boolean;
  /** Send what is pending now; resolves when nothing is in flight. */
  flush(): Promise<void>;
  /** Stop for good: nothing more is sent, and nobody hears an answer that is still on its way. */
  dispose(): void;
}

const SAVE_DELAY_MS = 400;

const isEmpty = (o: object): boolean => Object.keys(o).length === 0;

function patched(prefs: UserPrefs, patch: PrefsPatch): UserPrefs {
  return Object.fromEntries(Object.entries({ ...prefs, ...patch }).filter(([, v]) => v != null));
}

/** The part of `patch` that would change `prefs`. */
function changesIn(patch: PrefsPatch, prefs: UserPrefs): PrefsPatch {
  return Object.fromEntries(
    Object.entries(patch).filter(([k, v]) => v !== undefined && v !== (prefs[k as keyof UserPrefs] ?? null)),
  );
}

const sameValues = (a: UserPrefs, b: UserPrefs): boolean => isEmpty(changesIn(a, b)) && isEmpty(changesIn(b, a));

export function createPrefsStore(o: {
  initial: UserPrefs | null;
  /** False (or a throw): not saved. */
  send: (patch: PrefsPatch) => Promise<boolean>;
  delayMs?: number;
  /** Every new value: a change, the one a failed save goes back to, an adopted one. */
  onChange?: (now: UserPrefs) => void;
}): PrefsStore {
  const delayMs = o.delayMs ?? SAVE_DELAY_MS;
  let acked: UserPrefs = o.initial ?? {}; // what the server last confirmed
  let now = acked;
  let pending: PrefsPatch = {}; // changed since the last request went out
  let running: Promise<void> | null = null;
  let timer: ReturnType<typeof setTimeout> | null = null;
  let disposed = false;
  const subs = new Set<() => void>();
  const failedSubs = new Set<(lost: PrefsPatch) => void>();

  const listen = <F>(to: Set<F>) => (fn: F) => {
    to.add(fn);
    return () => { to.delete(fn); };
  };
  const clearTimer = () => { if (timer) { clearTimeout(timer); timer = null; } };
  const show = (next: UserPrefs) => {
    if (sameValues(next, now)) return;
    now = next;
    o.onChange?.(now);
    for (const fn of [...subs]) fn();
  };

  const hasPending = () => !disposed && (running !== null || !isEmpty(pending));

  // Goes out at once; async, so that a throw is a failed request like any other, heard only once `running` is set.
  const send = async (patch: PrefsPatch) => o.send(patch);

  /** One request at a time; whatever changed meanwhile goes out as soon as it returns. */
  async function save(): Promise<void> {
    let ok = true;
    let patch: PrefsPatch = {};
    while (ok && !isEmpty(pending)) {
      patch = pending;
      pending = {};
      try { ok = await send(patch); } catch { ok = false; }
      if (disposed) return;
      if (ok) acked = patched(acked, patch);
    }
    running = null; // before anyone hears of a failure: a change they make in answer starts a save of its own
    if (ok) return;
    const lost = { ...patch, ...pending };
    pending = {};
    show(acked);
    for (const fn of [...failedSubs]) fn(lost);
  }

  function flush(): Promise<void> {
    clearTimer();
    if (!running && !isEmpty(pending)) running = save();
    return running ?? Promise.resolve();
  }

  return {
    canEdit: true,
    get: () => now,
    set(patch) {
      const changes = changesIn(patch, now);
      if (disposed || isEmpty(changes)) return;
      pending = { ...pending, ...changes };
      if (!running) {
        clearTimer();
        timer = setTimeout(() => void flush(), delayMs);
      }
      show(patched(now, changes));
    },
    subscribe: listen(subs),
    adopt(server) {
      if (disposed || hasPending()) return;
      acked = server ?? {};
      show(acked);
    },
    onSaveFailed: listen(failedSubs),
    hasPending,
    flush,
    dispose() {
      disposed = true;
      pending = {};
      clearTimer();
      subs.clear();
      failedSubs.clear();
    },
  };
}

/** For a page with no account to save to: shows `prefs`, and nothing changes them. */
export function fixedPrefsStore(prefs: UserPrefs | null): PrefsStore {
  const fixed = prefs ?? {};
  return {
    canEdit: false,
    get: () => fixed,
    set() {},
    subscribe: () => () => {},
    adopt() {},
    onSaveFailed: () => () => {},
    hasPending: () => false,
    flush: () => Promise.resolve(),
    dispose() {},
  };
}
