/**
 * What the server says about the gallery, kept while the page is open: a page that comes back shows at once what it
 * showed before and asks again when that has grown old, and all who show the same share one request. It is the only cache
 * there is. `useAnswer` shows an answer; after a change of ours, `forget` says which ones no longer hold.
 */
import { useCallback, useSyncExternalStore } from 'react';
import type { ApiResult } from '../cloud/api';
import { apiGet } from '../cloud/get';
import { nav } from '../nav';

export type Failed = Extract<ApiResult, { ok: false }>;
export type Answer<T> = { ok: true; body: T } | Failed;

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
  /** The first one that is new enough: `forget` was called before it was sent. */
  since: number;
  /** The last one that was for another account. */
  void: number;
  /** Until when nobody asks again of their own accord. */
  until: number;
  /** Whether to ask is about to be looked at. */
  due: boolean;
}

const kept = new Map<string, Kept>();

function keep(path: string): Kept {
  let k = kept.get(path);
  if (!k) {
    k = { shown: NOTHING, users: new Set(), sent: 0, out: false, from: 0, since: 0, void: 0, until: 0, due: false };
    kept.set(path, k);
  }
  return k;
}

function show(k: Kept, shown: Shown): void {
  k.shown = shown;
  for (const tell of [...k.users]) tell();
}

/**
 * Asks, if somebody shows this, it is not new enough, and no request that will be is out already. Once all that happens
 * in one go has happened, so that three reasons to ask, or coming, going and coming again, are one request.
 */
function look(path: string, k: Kept): void {
  if (k.due) return;
  k.due = true;
  queueMicrotask(() => {
    k.due = false;
    if (!k.users.size || (k.out && k.sent >= k.since) || Date.now() < k.until) return;
    void send(path, k);
  });
}

async function send(path: string, k: Kept): Promise<void> {
  const n = ++k.sent;
  k.out = true;
  // With something to show, a failure stays beside it until there is news: a page that asks every few seconds must not
  // blink. With nothing to show, asking has to look different from having failed.
  if (k.shown.failed && k.shown.value === null) show(k, NOTHING);
  const ctl = new AbortController();
  const timer = setTimeout(() => ctl.abort(), GIVE_UP_MS);
  const answer = await ask<unknown>(path, ctl.signal);
  clearTimeout(timer);

  if (n <= k.void) return;
  const last = n === k.sent;
  if (last) k.out = false;
  if (last && n >= k.since) k.until = Date.now() + (answer.ok ? FRESH_MS : FAILED_MS);
  if (answer.ok) {
    if (n < k.from) return; // a newer one is on screen
    k.from = n;
    show(k, { value: answer.body, failed: last ? null : k.shown.failed });
  } else if (last) {
    show(k, { value: k.shown.value, failed: answer });
  }
}

/**
 * The answer to `path`; null: nothing to ask for yet. While there is neither a value nor a failure it is on its way. A
 * failure beside a value is about the last attempt, and the value is the one from before. `again` asks now, unless the
 * answer is on its way (Try again, or every few seconds). After a change of ours use `forget`: what is on its way may
 * have been read before it.
 */
export function useAnswer<T>(path: string | null): { value: T | null; failed: Failed | null; again(): void } {
  const watch = useCallback((tell: () => void) => {
    if (path === null) return () => {};
    const k = keep(path);
    k.users.add(tell);
    look(path, k);
    return () => { k.users.delete(tell); };
  }, [path]);
  const { value, failed } = useSyncExternalStore(watch, () => (path !== null && kept.get(path)?.shown) || NOTHING);
  const again = useCallback(() => {
    const k = path === null ? undefined : kept.get(path);
    if (!k) return;
    k.until = 0;
    look(path!, k);
  }, [path]);
  return { value: value as T | null, failed, again };
}

/** What begins with `prefix` is no longer new: whoever shows it asks again, and keeps the old value on screen meanwhile. */
export function forget(prefix = ''): void {
  for (const [path, k] of kept) {
    if (!path.startsWith(prefix)) continue;
    k.until = 0;
    k.since = k.sent + 1;
    look(path, k);
  }
}

/** For whoever comes back to the page: what is on screen and no longer new is asked for again. */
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
