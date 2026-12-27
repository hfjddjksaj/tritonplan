/**
 * The files on their way to the gallery. One queue lives as long as the gallery does, so it goes on while one looks
 * around, and nothing leaves its list but what the server has or what was cancelled.
 */
import type { GalleryPlacement } from '@triton/shared';
import { failureText } from '../../components/auth/copy';
import { apiDelete, apiPost, NO_ANSWER, type ApiResult } from '../cloud/api';
import { isShut } from './answers';
import {
  DAILY_LIMIT, failedText, FILE_TOO_BIG, GALLERY_FULL, NOT_A_DOCUMENT, SIGNED_OUT_UPLOAD, UNCONFIRMED_UPLOAD, UPLOAD_STOPPED, UPLOADS_OFF,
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

/** Whether it has yet to be uploaded and still can be. */
export const isUnsent = ({ state, again }: QueueItem): boolean => state !== 'stopped' || again;

export interface Sending { done: Promise<ApiResult>; abort(): void }

export interface QueueDeps {
  register(form: GalleryPlacement & { fileName: string; bytes: number; newCourse?: true }): Promise<ApiResult>;
  send(id: string, file: File, onSent: (bytes: number) => void): Sending;
  /**
   * What the server has against the file, asked with its first KB and nothing more. `incomplete`: nothing, the whole
   * of it may be sent. A file that is no longer than that is received by the asking.
   */
  ask(id: string, file: File): Sending;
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
/** Whole files that go up for one press of Upload or Try again, however the line behaves. */
const SENDS = 2;
/** For an announcement and for giving an upload up, which are small. */
const ANSWER_MS = 30_000;
/** Refusals of the labels, which nothing in the list can change. */
const WRONG_LABELS = new Set([
  'unknown_course', 'bad_course', 'bad_quarter', 'bad_instructor', 'title_required', 'bad_title', 'invalid_request',
]);
/** Progress comes many times a second. */
const TELL_EVERY_MS = 100;

/** As much of a file as the server reads to tell what it is, and little enough to be sent before an answer comes. */
const ASK_BYTES = 1024;

/**
 * XMLHttpRequest, as fetch does not say how far a body has got. The server refuses without reading the rest and hangs
 * up, and a browser that is still sending then reports only a broken connection: hence `ask`.
 */
function put(id: string, body: Blob, onSent?: (bytes: number) => void): Sending {
  const xhr = new XMLHttpRequest();
  const done = new Promise<ApiResult>((resolve) => {
    xhr.onload = () => resolve(answerOf(xhr.status, xhr.responseText));
    // A connection that breaks, and a file that can no longer be read from the disk.
    xhr.onerror = xhr.onabort = () => resolve(NO_ANSWER);
    if (onSent) xhr.upload.onprogress = (e) => onSent(e.loaded);
    xhr.open('PUT', `/api/gallery/uploads/${id}/file`);
    xhr.setRequestHeader('Content-Type', 'application/octet-stream');
    xhr.send(body);
  });
  return { done, abort: () => xhr.abort() };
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
  send: put,
  ask: (id, file) => put(id, file.slice(0, ASK_BYTES)),
  drop: (id) => apiDelete(`/api/gallery/uploads/${id}`, {}),
  onTaken: () => {},
};

type Refusal = Extract<ApiResult, { ok: false }>;

/** Refusals that pass by themselves. */
const isBusy = (r: Refusal) => r.error === 'too_many_open' || r.error === 'already_uploading';

/** What a stopped file says, and whether trying again can help. */
function why(r: Refusal): Pick<QueueItem, 'problem' | 'again'> {
  const no = (problem: string) => ({ problem, again: false });
  const retry = (problem: string) => ({ problem, again: true });
  if (r.error === 'daily_limit') return no(DAILY_LIMIT);
  if (r.error === 'uploads_off') return no(UPLOADS_OFF);
  if (r.error === 'bad_type') return no(NOT_A_DOCUMENT);
  if (r.status === 413) return no(FILE_TOO_BIG);
  if (WRONG_LABELS.has(r.error)) return no(failureText(r));
  if (r.error === 'full') return retry(GALLERY_FULL);
  if (isShut(r)) return retry(r.status === 401 ? SIGNED_OUT_UPLOAD : UNCONFIRMED_UPLOAD);
  if (r.status === 429) return retry(failedText(r));
  if (r.status === 0 || r.status >= 500 || r.error === 'incomplete') return retry(UPLOAD_STOPPED);
  return retry(failureText(r));
}

/**
 * No answer, once it has taken too long. The request goes on: what it says after all goes to `late`, so that an id the
 * server has given out is not left behind.
 */
function within(request: Promise<ApiResult>, late?: (r: ApiResult) => void): Promise<ApiResult> {
  return new Promise((resolve) => {
    let over = false;
    const timer = setTimeout(() => {
      over = true;
      resolve(NO_ANSWER);
    }, ANSWER_MS);
    void request.catch(() => NO_ANSWER).then((r) => {
      if (over) return late?.(r);
      clearTimeout(timer);
      resolve(r);
    });
  });
}

const idOf = (r: ApiResult): string | null => {
  const id = r.ok ? (r.body as { id?: unknown } | null)?.id : null;
  return typeof id === 'string' ? id : null;
};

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

  const busy = () => entries.some(({ item }) => isUnsent(item));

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
    const r = await within(deps.drop(id));
    if (!closed && !r.ok && r.error === 'already_uploaded') deps.onTaken();
  }

  /** Waits for a request that cancel and close can call off. */
  async function hear(e: Entry, request: () => Sending): Promise<ApiResult> {
    try {
      const sending = request();
      e.stop = () => sending.abort();
      return await sending.done;
    } catch {
      return NO_ANSWER;
    } finally {
      e.stop = null;
    }
  }

  /**
   * One turn, which is one press of Upload or Try again: announce, send, and see what became of it. The whole file
   * only goes when the server has just said that it takes it, by giving a new id or by answering the question.
   */
  async function turn(e: Entry): Promise<void> {
    const { file, placement, newCourse } = e.item;
    /** The id was given in this turn and has not waited since, so the server cannot have cleared it away. */
    let announced = false;
    let clear = false;
    let sends = 0;
    for (;;) {
      if (e.item.id === null) {
        set(e, { state: 'sending' });
        if (e.gone) return;
        const dropLate = (id: string | null) => {
          if (!closed && id !== null) void drop(id);
        };
        const r = await within(
          (async () => deps.register({ ...placement, fileName: file.name, bytes: file.size, ...(newCourse && { newCourse }) }))(),
          (late) => dropLate(idOf(late)),
        );
        const id = idOf(r);
        if (e.gone) return dropLate(id);
        if (id === null) return stopped(e, r.ok ? NO_ANSWER : r);
        announced = clear = true;
        set(e, { id });
        if (e.gone) return;
      }
      const id = e.item.id!;

      let answer: ApiResult;
      if (clear) {
        if (sends === SENDS) return stopped(e, NO_ANSWER);
        sends++;
        clear = false;
        // Until here a file that waits, or is being tried again, reads as waiting: asking is not sending.
        set(e, { state: 'sending', sent: 0 });
        if (e.gone) return;
        answer = await hear(e, () => deps.send(id, file, (bytes) => {
          if (e.gone || e.item.state !== 'sending') return;
          e.item = { ...e.item, sent: Math.min(bytes, file.size) };
          if (e.item.sent === file.size) publish();
          else progressed();
        }));
        if (e.gone) return;
        if (!answer.ok && answer.status === 0) {
          answer = await hear(e, () => deps.ask(id, file));
          if (e.gone) return;
          // Nothing against the file, so it was the line. So it was too when the last send breaks and the server
          // is still busy with what it got.
          if (!answer.ok && (answer.error === 'incomplete' || (sends === SENDS && isBusy(answer)))) answer = NO_ANSWER;
        }
      } else {
        answer = await hear(e, () => deps.ask(id, file));
        if (e.gone) return;
        if (!answer.ok && answer.error === 'incomplete') {
          clear = true;
          continue;
        }
      }

      if (answer.ok || answer.error === 'already_uploaded') return taken(e);
      if (isBusy(answer)) {
        set(e, { state: 'waiting', sent: 0 });
        if (e.gone) return;
        await new Promise<void>((resolve) => {
          const timer = setTimeout(resolve, WAIT_MS);
          // A wait that is called off never ends: the turn is simply dropped.
          e.stop = () => clearTimeout(timer);
        });
        e.stop = null;
        announced = false;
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
