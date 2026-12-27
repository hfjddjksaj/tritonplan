/**
 * What the server says about the gallery, kept while the page is open: a page that comes back shows at once what it
 * showed before and asks again when that has grown old, and all who show the same share one request. It is the only cache
 * there is. `useAnswer` shows an answer; after a change of ours, `forget` says which ones no longer hold; `retry` is for whoever
 * has no use for the one there is, and `hold` keeps one on screen that has gone.
 */
import { useCallback, useRef, useSyncExternalStore } from 'react';
import type { ApiResult } from '../cloud/api';
import { apiGet } from '../cloud/get';
import { nav } from '../nav';

export type Failed = Extract<ApiResult, { ok: false }>;
export type Answer<T> = { ok: true; body: T } | Failed;

/** Without a session, or without the right to be here. */
export const isShut = (failed: { status: number } | null | undefined): boolean => failed?.status === 401 || failed?.status === 403;

let turns = 0;
/** A number higher than any before, taken as one asks: of two answers that say the same, the one with the higher is newer. */
export const turn = (): number => ++turns;

/** GET /api/gallery + `path`. Never throws. Past the cache: for what is asked once, like a page of a file. */
export async function ask<T>(path: string, signal?: AbortSignal): Promise<Answer<T>> {
  const r = await apiGet(`/api/gallery${path}`, signal);
  // While there is a gallery there is a list of courses, be it empty. It has been closed since this page was opened.
  if (!r.ok && r.status === 404 && path === '/courses') nav.assign('/');
  return r as Answer<T>;
}

/** How long an answer is as good as new. */
const FRESH_MS = 60_000;
/** So long nobody new asks after a failure, or a page that shows it in another component would ask in a circle. */
const FAILED_MS = 3_000;
/** `apiGet` limits the wait for an answer to begin; this is for one that began and broke off. */
const GIVE_UP_MS = 60_000;

/** What is on screen of one path. Replaced as a whole, never changed. */
interface Shown { value: unknown; failed: Failed | null }
const NOTHING: Shown = { value: null, failed: null };

/** One path. Its requests are numbered in the order they are sent. */
interface Kept {
  shown: Shown;
  users: Set<() => void>;
  /** The last request sent, and whether it is still out. */
  sent: number;
  out: boolean;
  /** The request that `shown.value` answers. */
  from: number;
  /** The last one that failed, which `shown.failed` tells of. */
  failedFrom: number;
  /** The first one that is new enough: `forget` was called before it was sent. */
  since: number;
  /** The last one that was for another account. */
  void: number;
  /** Until when nobody asks again of their own accord. */
  until: number;
  /** Whether to ask is about to be looked at. */
  due: boolean;
  /** Somebody waits for it from now on: a page that opens, or Try again. A failure alone on screen makes way for that. */
  anew: boolean;
  /** How many want what is on screen to stay as it is (`hold`). */
  holds: number;
}

const kept = new Map<string, Kept>();

function keep(path: string): Kept {
  let k = kept.get(path);
  if (!k) {
    k = { shown: NOTHING, users: new Set(), sent: 0, out: false, from: 0, failedFrom: 0, since: 0, void: 0, until: 0, due: false, anew: false, holds: 0 };
    kept.set(path, k);
  }
  return k;
}

function show(k: Kept, shown: Shown): void {
  k.shown = shown;
  for (const tell of [...k.users]) tell();
}

const sameFailure = (a: Failed | null, b: Failed) =>
  a !== null && a.status === b.status && a.error === b.error && a.retryAfter === b.retryAfter;

/**
 * Asks, if somebody shows this, it is not new enough, and no request that will be is out already. Once all that happens
 * in one go has happened, so that three reasons to ask, or coming, going and coming again, are one request.
 */
function look(path: string, k: Kept): void {
  if (k.due) return;
  k.due = true;
  queueMicrotask(() => {
    const { anew } = k;
    k.due = k.anew = false;
    const asked = k.out && k.sent >= k.since;
    if (!k.users.size || k.holds || (!asked && Date.now() < k.until)) return;
    // Asking has to look different from having failed, to whoever has just begun to wait. To nobody else: what is on
    // screen, with all that has been typed under it, does not go before there is news.
    if (anew && k.shown.failed && k.shown.value === null) show(k, NOTHING);
    if (!asked) void send(path, k);
  });
}

async function send(path: string, k: Kept): Promise<void> {
  const n = ++k.sent;
  k.out = true;
  const ctl = new AbortController();
  const timer = setTimeout(() => ctl.abort(), GIVE_UP_MS);
  const answer = await ask<unknown>(path, ctl.signal);
  clearTimeout(timer);

  if (n <= k.void) return;
  const last = n === k.sent;
  if (last) k.out = false;
  if (k.holds) {
    k.until = 0; // it is asked for again after that
    return;
  }
  if (last && n >= k.since) k.until = Date.now() + (answer.ok ? FRESH_MS : FAILED_MS);
  if (answer.ok) {
    if (n < k.from) return; // a newer one is on screen
    k.from = n;
    show(k, { value: answer.body, failed: k.failedFrom > n ? k.shown.failed : null });
  } else if (last) {
    // That it is not there is an answer as well, and no old value stands beside it, nor one that was asked for before.
    const gone = answer.status === 404;
    if (gone) k.from = n;
    k.failedFrom = n;
    if (!sameFailure(k.shown.failed, answer)) show(k, { value: gone ? null : k.shown.value, failed: answer });
  }
}

/** How many requests there have been for it. */
const sentFor = (path: string | null) => (path === null ? 0 : kept.get(path)?.sent ?? 0);

/**
 * The answer to `path`; null: nothing to ask for yet. While there is neither a value nor a failure it is on its way. A
 * failure beside a value is about the last attempt, and the value is the one from before. The same failure again is no
 * news, and `failed` stays the same object: whoever asks every few seconds goes by a clock, not by what came back. `again`
 * asks now, unless the answer is on its way (Try again, or every few seconds). After a change of ours use `forget`: what
 * is on its way may have been read before it.
 * `current`: the value is as good as new. One that is not may be shown, but that something is missing in it means nothing.
 * `anew`: it was asked for after whoever calls this has come to `path`, and is not one that was kept, however new.
 */
export function useAnswer<T>(path: string | null): {
  value: T | null; current: boolean; anew: boolean; failed: Failed | null; again(): void;
} {
  /** The last request there was when `path` was come to. */
  const came = useRef<{ path: string | null; sent: number } | null>(null);
  if (came.current?.path !== path) came.current = { path, sent: sentFor(path) };
  const watch = useCallback((tell: () => void) => {
    if (path === null) return () => {};
    const k = keep(path);
    if (!k.users.size) k.anew = true;
    k.users.add(tell);
    look(path, k);
    return () => { k.users.delete(tell); };
  }, [path]);
  const { value, failed } = useSyncExternalStore(watch, () => (path !== null && kept.get(path)?.shown) || NOTHING);
  const again = useCallback(() => {
    const k = path === null ? undefined : kept.get(path);
    if (!k) return;
    k.until = 0;
    k.anew = true;
    look(path!, k);
  }, [path]);
  const current = value !== null && failed === null && Date.now() < keep(path!).until;
  const anew = value !== null && keep(path!).from > came.current!.sent;
  return { value: value as T | null, current, anew, failed, again };
}

/** What begins with `prefix` is no longer new: whoever shows it asks again, and keeps what is on screen meanwhile. */
export function forget(prefix = ''): void {
  for (const [path, k] of kept) {
    if (!path.startsWith(prefix)) continue;
    k.until = 0;
    k.since = k.sent + 1;
    look(path, k);
  }
}

/**
 * What is on screen of `path` stays as it is, and is not asked for, until the function this gives is called: for a dialog
 * that has more to ask about a file which its first answer has ended.
 */
export function hold(path: string): () => void {
  const k = keep(path);
  let held = true;
  k.holds++;
  return () => {
    if (!held) return;
    held = false;
    k.holds--;
    look(path, k);
  };
}

/** `again` for whoever has no use for the value there is and waits for another: the failure beside it goes off the screen. */
export function retry(path: string): void {
  const k = keep(path);
  k.until = 0;
  if (k.shown.failed) show(k, { value: k.shown.value, failed: null });
  look(path, k);
}

/** For whoever comes back to the page: what is on screen and no longer new is asked for again, and stays until then. */
export function renew(): void {
  for (const [path, k] of kept) look(path, k);
}

/** The same for everybody, so that signing in does not take the course one is looking at off the screen. */
const isPublic = (path: string) => /^\/courses(\/|$)/.test(path);

/** For another account, or other rights: nothing of what was answered before is theirs, nor what is still on its way. */
export function forgetAccount(): void {
  for (const [path, k] of kept) {
    if (isPublic(path)) continue;
    k.void = k.sent;
    k.out = false;
    k.until = 0;
    if (k.shown !== NOTHING) show(k, NOTHING);
    look(path, k);
  }
}

/** Tests only: what a page load does. */
export function resetAnswersForTests(): void {
  kept.clear();
}
