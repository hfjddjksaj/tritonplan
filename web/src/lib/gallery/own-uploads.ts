/** What became of the files one has added in the last 30 days. The list keeps itself up to date while anything in it is under way. */
import type { GalleryKind, UploadStatus } from '@triton/shared';
import { ask, forget, isShut, turn, type Failed } from './answers';
import { thanksLine } from './copy';

export interface OwnUpload {
  id: string;
  course: string;
  quarter: string;
  kind: GalleryKind;
  title: string | null;
  instructors: string[];
  format: 'pdf' | 'ppt' | 'pptx' | 'doc' | 'docx';
  status: UploadStatus;
  /** Why it `failed` or was `refused`. */
  reason?: string;
  question?: Question;
}

/** Where the document says something else than its labels. */
export interface Question { quarter?: { said: string }; course?: { said: string }; instructor?: { missing: string } }

export interface OwnUploads {
  /** Newest first. null: not known yet. */
  rows(): readonly OwnUpload[] | null;
  /** When they were asked for (`turn`). */
  asked(): number;
  /** Why the last attempt to have them failed. The rows are then those from before. */
  failed(): Failed | null;
  /** For the last file that came into the gallery while one was there. */
  thanks(): string | null;
  /** Asks now. `sent`: something was just sent, which is under way until a list has it. */
  refresh(sent?: boolean): Promise<void>;
  /** The list is kept up to date for as long as somebody listens. */
  subscribe(fn: () => void): () => void;
  /** Forgets everything, for good: for when another account has signed in. */
  close(): void;
}

const QUICK_MS = 5_000;
const SLOW_MS = 15_000;
/** So long after something was sent it is asked for quickly. */
const QUICK_FOR_MS = 120_000;
/** As in answers.ts: for an answer that began and broke off. */
const GIVE_UP_MS = 60_000;

const isWorking = (upload: OwnUpload) => upload.status === 'working';

export function createOwnUploads(): OwnUploads {
  const listeners = new Set<() => void>();
  let rows: readonly OwnUpload[] | null = null;
  let asked = 0;
  let failed: Failed | null = null;
  /** The id of the file that is thanked for. */
  let thanked: string | null = null;
  let closed = false;
  let quickUntil = 0;
  /** The server wants to be left alone until then. */
  let quietUntil = 0;
  /** Something was sent, and no list was asked for and had since. */
  let missing = false;
  let timer: ReturnType<typeof setTimeout> | undefined;
  /** The request on its way, and the one that is to follow it. */
  let out: Promise<void> | null = null;
  let next: Promise<void> | null = null;

  const tell = () => { for (const fn of [...listeners]) fn(); };

  /** Whether the list may be out of date. Without a session there is no use in asking: that is the account's matter. */
  const isOld = () => !isShut(failed) &&
    (failed?.status === 429 || missing || (rows?.some(isWorking) ?? false));

  function plan() {
    clearTimeout(timer);
    if (closed || out || !listeners.size || document.visibilityState === 'hidden' || !isOld()) return;
    const now = Date.now();
    timer = setTimeout(() => void refresh(), Math.max(now < quickUntil ? QUICK_MS : SLOW_MS, quietUntil - now));
  }

  function onVisible() {
    if (document.visibilityState === 'hidden') clearTimeout(timer);
    else if (Date.now() < quietUntil) plan();
    else if (rows || failed) void refresh();
  }

  function take(list: readonly OwnUpload[]) {
    const before = rows && new Map(rows.map((r) => [r.id, r.status]));
    const turned = (status: UploadStatus) => list.find((r) => r.status === status && before?.get(r.id) !== status);
    rows = list;
    failed = null;
    const done = turned('done');
    // Before anybody can press View: a list of the course from a minute ago would lead them to an older quarter.
    if (done) forget('/courses');
    if (!before) return;
    if (done) thanked = done.id;
    if (turned('working')) quickUntil = Date.now() + QUICK_FOR_MS;
  }

  async function read() {
    clearTimeout(timer);
    const ctl = new AbortController();
    const limit = setTimeout(() => ctl.abort(), GIVE_UP_MS);
    const awaited = missing;
    missing = false;
    const mine = turn();
    const r = await ask<{ uploads?: OwnUpload[] } | null>('/uploads', ctl.signal);
    clearTimeout(limit);
    if (closed) return;
    quietUntil = 0;
    if (r.ok) {
      asked = mine;
      take(Array.isArray(r.body?.uploads) ? r.body.uploads : []);
    } else {
      missing ||= awaited;
      if (r.status === 429) quietUntil = Date.now() + (r.retryAfter ?? 0) * 1000;
      if (failed?.status !== r.status || failed.error !== r.error) failed = r;
    }
    tell();
  }

  function refresh(sent = false): Promise<void> {
    if (closed) return Promise.resolve();
    if (sent) {
      missing = true;
      quickUntil = Date.now() + QUICK_FOR_MS;
    }
    // What is on its way may have been read before there was what one wants to see.
    if (out) return next ??= out.then(() => { next = null; return refresh(); });
    return out = read().finally(() => {
      out = null;
      plan();
    });
  }

  return {
    rows: () => rows,
    asked: () => asked,
    failed: () => failed,
    thanks() {
      const upload = rows?.find((r) => r.id === thanked);
      return upload?.status === 'done' ? thanksLine(upload) : null;
    },
    refresh,
    subscribe(fn) {
      if (!listeners.size) document.addEventListener('visibilitychange', onVisible);
      listeners.add(fn);
      plan();
      return () => {
        listeners.delete(fn);
        if (listeners.size) return;
        document.removeEventListener('visibilitychange', onVisible);
        clearTimeout(timer);
      };
    },
    close() {
      closed = true;
      clearTimeout(timer);
      rows = failed = thanked = null;
      tell();
    },
  };
}
