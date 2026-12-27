/**
 * The page images of one open file. They are fetched here and not by the browser's own lazy loading, because only so does
 * one know why a page has not come, can call off what has been scrolled past, and has at once what one scrolls back to:
 * the server forbids the browser to keep them. They live in memory, and are let go when the file is left.
 */
import { getWithTimeout, NO_ANSWER, resultOf, type ApiResult } from '../cloud/api';
import { isShut } from './answers';

/** What a refusal says that is about more than one page. `gone`: the file, or this page of it, is not there. */
export type Stopped = { why: 'signed-out' } | { why: 'gone' } | { why: 'too-many'; minutes: number };

/** `url`: of the image, as soon as it is there. */
export interface PageImage { state: 'waiting' | 'ready' | 'failed'; url: string | null }

export interface PageLoader {
  /** What is in view, counted from 1. It fetches that and two pages on either side, and calls off the rest. */
  want(first: number, last: number): void;
  /**
   * What is in view this moment, though it may be flying by. Nothing of it is asked for, but what has been scrolled away
   * from is not either, and none of these pages, nor the two on either side, are let go.
   */
  see(first: number, last: number): void;
  /** The same object until there is news of that page. */
  page(n: number): PageImage;
  /** Why nothing is asked for any more until `again`. */
  stopped(): Stopped | null;
  /** Asks again for a page that failed. Without `n`, after a stop: goes on, unless the same refusal comes at once. */
  again(n?: number): void;
  subscribe(fn: () => void): () => void;
  close(): void;
}

/** So many pages before and after those in view. */
export const AROUND = 2;
const AT_ONCE = 4;
/** `getWithTimeout` limits the wait for an answer to begin; this is for one that began and does not end. */
const GIVE_UP_MS = 60_000;
/**
 * So much of a file stays in memory. A page weighs 200 to 500 kB, so nearly every file stays there whole; the largest the
 * server takes has 200 MB of them.
 */
export const KEEP_BYTES = 150_000_000;

interface View { first: number; last: number }

const WAITING: PageImage = { state: 'waiting', url: null };
const FAILED: PageImage = { state: 'failed', url: null };

export function createPageLoader({ id, pages }: { id: string; pages: number }): PageLoader {
  const have = new Map<number, { image: PageImage; bytes: number }>();
  const failed = new Set<number>();
  const out = new Map<number, AbortController>();
  const users = new Set<() => void>();
  /** What is to be fetched, and what is in view now. */
  let view: View | null = null;
  let now: View | null = null;
  let stop: Stopped | null = null;
  /** What it had stopped for when it was told to go on. The same again, before any page has come, is about the page alone. */
  let doubted: Stopped['why'] | null = null;
  let closed = false;

  const tell = () => { for (const fn of [...users]) fn(); };
  /** How far from the view. */
  const away = (n: number) => (now ? Math.max(now.first - n, n - now.last, 0) : 0);

  function callOff(n: number): void {
    const ctl = out.get(n);
    out.delete(n); // first: what comes of it now is nobody's
    ctl?.abort();
  }

  /** The view from its top, and then what is around it, from near to far. */
  function* wanted(): Generator<number> {
    if (!view) return;
    for (let n = view.first; n <= view.last; n++) yield n;
    for (let d = 1; d <= AROUND; d++) yield* [view.last + d, view.first - d];
  }

  function go(): void {
    if (stop || closed) return;
    for (const n of wanted()) {
      if (out.size >= AT_ONCE) return;
      if (n >= 1 && n <= pages && away(n) <= AROUND && !have.has(n) && !failed.has(n) && !out.has(n)) void load(n);
    }
  }

  async function load(n: number): Promise<void> {
    const ctl = new AbortController();
    out.set(n, ctl);
    const timer = setTimeout(() => ctl.abort(), GIVE_UP_MS);
    let got: Blob | ApiResult;
    try {
      const r = await getWithTimeout(`/api/gallery/files/${id}/pages/${n}`, ctl);
      got = r.ok ? await r.blob() : await resultOf(r);
    } catch {
      got = NO_ANSWER;
    }
    clearTimeout(timer);
    if (out.get(n) !== ctl) return;
    out.delete(n);
    if (!('ok' in got)) {
      have.set(n, { image: { state: 'ready', url: URL.createObjectURL(got) }, bytes: got.size });
      doubted = null;
      lighten();
    } else if (!got.ok) {
      refused(n, got);
    }
    tell();
    go();
  }

  function refused(n: number, { status, retryAfter = 60 }: Extract<ApiResult, { ok: false }>): void {
    const why: Stopped | null =
      isShut({ status }) ? { why: 'signed-out' }
      : status === 404 ? { why: 'gone' }
      : status === 429 ? { why: 'too-many', minutes: Math.max(1, Math.ceil(retryAfter / 60)) }
      : null;
    const again = why?.why === doubted;
    if (why?.why === 'gone' || again || !why) failed.add(n);
    if (!why || again) return;
    stop = why;
    for (const other of [...out.keys()]) callOff(other);
  }

  /** Lets go of the pages farthest from the view while there is too much. */
  function lighten(): void {
    let bytes = [...have.values()].reduce((sum, h) => sum + h.bytes, 0);
    if (bytes <= KEEP_BYTES) return;
    for (const n of [...have.keys()].sort((a, b) => away(b) - away(a))) {
      if (bytes <= KEEP_BYTES || away(n) <= AROUND) return;
      bytes -= have.get(n)!.bytes;
      letGo(n);
    }
  }
  function letGo(n: number): void {
    URL.revokeObjectURL(have.get(n)!.image.url!);
    have.delete(n);
  }

  return {
    want(first, last) {
      view = now = { first, last };
      for (const n of [...out.keys()]) if (away(n) > AROUND) callOff(n);
      go();
    },
    see(first, last) {
      now = { first, last };
      go(); // it may be back where it was
    },
    page: (n) => have.get(n)?.image ?? (failed.has(n) ? FAILED : WAITING),
    stopped: () => stop,
    again(n) {
      if (n !== undefined) {
        failed.delete(n);
        doubted = null;
      } else if (stop) {
        // A page that is not there is no more there now. Whatever else has failed may come.
        if (stop.why !== 'gone') failed.clear();
        doubted = stop.why === 'too-many' ? null : stop.why;
      }
      stop = null;
      tell();
      go();
    },
    subscribe(fn) {
      users.add(fn);
      return () => { users.delete(fn); };
    },
    close() {
      closed = true;
      for (const n of [...out.keys()]) callOff(n);
      for (const n of [...have.keys()]) letGo(n);
    },
  };
}
