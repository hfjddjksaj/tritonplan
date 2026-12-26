/**
 * The files on their way to the gallery. One queue lives as long as the gallery does, so it goes on while one looks
 * around, and nothing leaves its list but what the server has or what was cancelled.
 */
import type { GalleryPlacement } from '@triton/shared';
import { failureText } from '../../components/auth/copy';
import { apiDelete, apiPost, NO_ANSWER, type ApiResult } from '../cloud/api';
import {
  DAILY_LIMIT, failedText, FILE_TOO_BIG, GALLERY_FULL, NOT_A_DOCUMENT, SIGNED_OUT_UPLOAD, UPLOAD_STOPPED, UPLOADS_OFF,
} from './copy';

export interface QueueItem {
  key: string;
  placement: GalleryPlacement;
  newCourse: boolean;
  file: File;
  id: string | null;
  state: 'waiting' | 'sending' | 'stopped';
  /** Bytes. */
  sent: number;
  /** Why it stopped. */
  problem: string | null;
  /** Whether trying again can help. */
  again: boolean;
}

export interface Sending { done: Promise<ApiResult>; abort(): void }

export interface QueueDeps {
  register(form: GalleryPlacement & { fileName: string; bytes: number; newCourse?: true }): Promise<ApiResult>;
  send(id: string, file: File, onSent: (bytes: number) => void): Sending;
  drop(id: string): Promise<ApiResult>;
  /** The server has it now; the item is gone from the queue. */
  onTaken(): void;
}

export interface UploadQueue {
  /** The same array until something has changed. */
  items(): readonly QueueItem[];
  add(files: { placement: GalleryPlacement; newCourse: boolean; file: File }[]): void;
  cancel(key: string): void;
  again(key: string): void;
  /** Whether closing the page would lose a file that can still be sent. */
  busy(): boolean;
  subscribe(fn: () => void): () => void;
  /** Stops everything and forgets the list, asking the server nothing: for when another account has signed in. */
  close(): void;
}

/** As many as the server takes from one account at once. */
const AT_ONCE = 3;
/** Before another try at a file the server is not ready for: the account sends from elsewhere, or an old connection is still open. */
const WAIT_MS = 10_000;
/** Progress comes many times a second. */
const TELL_EVERY_MS = 100;

/** As much of a file as the server reads to tell what it is, and little enough to be sent before an answer comes. */
const ASK_BYTES = 1024;

/** XMLHttpRequest, as fetch does not say how far a body has got. */
function sendFile(id: string, file: File, onSent: (bytes: number) => void): Sending {
  let xhr: XMLHttpRequest;
  let aborted = false;
  const put = (body: Blob, progress?: (bytes: number) => void) => new Promise<ApiResult>((resolve) => {
    xhr = new XMLHttpRequest();
    xhr.onload = () => resolve(answerOf(xhr.status, xhr.responseText));
    // A connection that breaks, and a file that can no longer be read from the disk.
    xhr.onerror = xhr.onabort = () => resolve(NO_ANSWER);
    if (progress) xhr.upload.onprogress = (e) => progress(e.loaded);
    xhr.open('PUT', `/api/gallery/uploads/${id}/file`);
    xhr.setRequestHeader('Content-Type', 'application/octet-stream');
    xhr.send(body);
  });
  const done = put(file, onSent).then(async (r) => {
    if (r !== NO_ANSWER || aborted) return r;
    // The server refuses without reading the rest and hangs up, and a browser that is still sending then reports only
    // a broken connection. A body short enough to be gone by then gets the answer: "incomplete" if nothing is wrong.
    const asked = await put(file.slice(0, ASK_BYTES));
    return !asked.ok && asked.error === 'incomplete' ? NO_ANSWER : asked;
  });
  return {
    done,
    abort: () => {
      aborted = true;
      xhr.abort();
    },
  };
}

/** resultOf of lib/cloud/api, for an answer that is no Response. A proxy's error has no JSON. */
function answerOf(status: number, text: string): ApiResult {
  type Body = { error?: unknown; retryAfter?: unknown } | null;
  let body: Body = null;
  try {
    body = JSON.parse(text) as Body;
  } catch { /* a page of HTML, or nothing */ }
  if (status >= 200 && status < 300) return { ok: true, body };
  return {
    ok: false,
    status,
    error: typeof body?.error === 'string' ? body.error : 'error',
    ...(typeof body?.retryAfter === 'number' && { retryAfter: body.retryAfter }),
  };
}

const DEPS: QueueDeps = {
  register: (form) => apiPost('/api/gallery/uploads', form),
  send: sendFile,
  drop: (id) => apiDelete(`/api/gallery/uploads/${id}`, {}),
  onTaken: () => {},
};

type Refusal = Extract<ApiResult, { ok: false }>;

/** What a stopped file says, and whether trying again can help. */
function why(r: Refusal): Pick<QueueItem, 'problem' | 'again'> {
  const no = (problem: string) => ({ problem, again: false });
  const retry = (problem: string) => ({ problem, again: true });
  if (r.error === 'daily_limit') return no(DAILY_LIMIT);
  if (r.error === 'uploads_off') return no(UPLOADS_OFF);
  if (r.error === 'bad_type') return no(NOT_A_DOCUMENT);
  if (r.status === 413) return no(FILE_TOO_BIG);
  if (r.error === 'full') return retry(GALLERY_FULL);
  if (r.status === 401 || r.status === 403) return retry(SIGNED_OUT_UPLOAD);
  if (r.status === 429) return retry(failedText(r));
  if (r.status === 0 || r.status >= 500 || r.error === 'incomplete') return retry(UPLOAD_STOPPED);
  return retry(failureText(r));
}

interface Entry {
  item: QueueItem;
  /** Cancelled, or the queue was closed: whatever was under way for it has nothing more to say. */
  gone: boolean;
  /** Ends the request or the wait it is in. */
  stop: (() => void) | null;
}

export function createUploadQueue(overrides: Partial<QueueDeps> = {}): UploadQueue {
  const deps = { ...DEPS, ...overrides };
  const listeners = new Set<() => void>();
  /** Those whose turn it is, a wait for another try included: a file behind them is not announced only to wait too. */
  const running = new Set<Entry>();
  let entries: Entry[] = [];
  let view: readonly QueueItem[] = [];
  let keys = 0;
  let closed = false;
  let guarded = false;
  let quiet: ReturnType<typeof setTimeout> | undefined;
  let unsaid = false;

  const busy = () => entries.some(({ item }) => item.state !== 'stopped' || item.again);

  const holdUp = (e: BeforeUnloadEvent) => {
    e.preventDefault();
    e.returnValue = '';
  };

  function publish() {
    view = entries.map((e) => e.item);
    if (busy() !== guarded) {
      guarded = !guarded;
      if (guarded) window.addEventListener('beforeunload', holdUp);
      else window.removeEventListener('beforeunload', holdUp);
    }
    for (const fn of listeners) fn();
  }

  /** At once, then not again for a moment; what came in between is told when that is over. */
  function progressed() {
    if (quiet !== undefined) {
      unsaid = true;
      return;
    }
    publish();
    quiet = setTimeout(() => {
      quiet = undefined;
      if (unsaid) {
        unsaid = false;
        progressed();
      }
    }, TELL_EVERY_MS);
  }

  function set(e: Entry, change: Partial<QueueItem>) {
    e.item = { ...e.item, ...change };
    publish();
  }

  const stopped = (e: Entry, r: Refusal) => set(e, { state: 'stopped', sent: 0, ...why(r) });

  function remove(e: Entry) {
    e.gone = true;
    running.delete(e);
    entries = entries.filter((other) => other !== e);
  }

  function taken(e: Entry) {
    remove(e);
    publish();
    deps.onTaken();
  }

  /** Gives up an id on the server. One that has arrived whole in the meantime is the server's all the same. */
  async function drop(id: string) {
    const r = await deps.drop(id);
    if (!closed && !r.ok && r.error === 'already_uploaded') deps.onTaken();
  }

  /** One turn: announce, send, and see what became of it. */
  async function turn(e: Entry): Promise<void> {
    const { file, placement, newCourse } = e.item;
    let announced = false;
    for (;;) {
      set(e, { state: 'sending', sent: 0, problem: null, again: false });
      if (e.gone) return;
      if (e.item.id === null) {
        const r = await deps
          .register({ ...placement, fileName: file.name, bytes: file.size, ...(newCourse && { newCourse }) })
          .catch(() => NO_ANSWER);
        const id = r.ok ? (r.body as { id?: unknown } | null)?.id : undefined;
        if (e.gone) {
          if (!closed && typeof id === 'string') void drop(id);
          return;
        }
        if (typeof id !== 'string') return stopped(e, r.ok ? NO_ANSWER : r);
        announced = true;
        set(e, { id });
        if (e.gone) return;
      }

      let answer: ApiResult;
      try {
        const sending = deps.send(e.item.id!, file, (bytes) => {
          if (e.gone || e.item.state !== 'sending') return;
          e.item = { ...e.item, sent: Math.min(bytes, file.size) };
          if (e.item.sent === file.size) publish();
          else progressed();
        });
        e.stop = () => sending.abort();
        answer = await sending.done;
      } catch {
        answer = NO_ANSWER;
      }
      e.stop = null;
      if (e.gone) return;

      if (answer.ok || answer.error === 'already_uploaded') return taken(e);
      if (answer.error === 'too_many_open' || answer.error === 'already_uploading') {
        set(e, { state: 'waiting', sent: 0 });
        await new Promise<void>((resolve) => {
          const timer = setTimeout(resolve, WAIT_MS);
          // A wait that is called off never ends: the turn is simply dropped.
          e.stop = () => clearTimeout(timer);
        });
        e.stop = null;
        announced = false; // the id is no longer new
      } else if (answer.error === 'not_found' && !announced) {
        // The server clears away what was announced and not sent for two hours.
        set(e, { id: null });
      } else {
        return stopped(e, answer);
      }
    }
  }

  /** Gives the free turns to those that wait, in the order of the list. */
  function next() {
    for (const e of entries) {
      if (running.size >= AT_ONCE) return;
      if (e.gone || e.item.state !== 'waiting' || running.has(e)) continue;
      running.add(e);
      void turn(e).finally(() => {
        running.delete(e);
        next();
      });
    }
  }

  const find = (key: string) => entries.find((e) => e.item.key === key);

  return {
    items: () => view,
    busy,
    subscribe(fn) {
      listeners.add(fn);
      return () => { listeners.delete(fn); };
    },
    add(files) {
      if (closed) return;
      entries = [...entries, ...files.map(({ placement, newCourse, file }): Entry => ({
        item: { key: `upload-${++keys}`, placement, newCourse, file, id: null, state: 'waiting', sent: 0, problem: null, again: false },
        gone: false,
        stop: null,
      }))];
      publish();
      next();
    },
    cancel(key) {
      const e = find(key);
      if (!e) return;
      const { id } = e.item;
      remove(e);
      e.stop?.();
      publish();
      if (id !== null) void drop(id);
      next();
    },
    again(key) {
      const e = find(key);
      if (!e || e.item.state !== 'stopped' || !e.item.again) return;
      set(e, { state: 'waiting', problem: null, again: false });
      next();
    },
    close() {
      closed = true;
      clearTimeout(quiet);
      const all = entries;
      for (const e of all) remove(e);
      for (const e of all) e.stop?.();
      publish();
    },
  };
}
