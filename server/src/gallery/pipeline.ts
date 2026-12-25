// Carries every uploaded file on until it is shown, merged into a near-copy, held for the owner or turned away. Where
// a file stands is its state in the database: a stop or a crash at any point leaves one the next tick goes on from.

import { existsSync, statSync } from 'node:fs';
import { readdir, readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { setImmediate as nextTurn } from 'node:timers/promises';
import { GALLERY_LIMITS } from '@triton/shared';
import type { Deps } from '../app';
import { tx, type Db } from '../db/db';
import { galleryFiles, isFileId } from './files';
import { clearOut, importFinished, logFailure } from './import';
import { betterOf, sameDocument, type Print } from './prints';
import { enqueue, replacedInQueue } from './queue';
import { claudeReview, PAGES_PER_SHEET, SHEET_BYTES_LIMIT, type Review, type ReviewResult } from './review';
import { addInstructors, getFile, JOIN_TAKEN_AWAY, setState, type FileRow, type GalleryState } from './store';

const MINUTE = 60_000;
const HOUR = 60 * MINUTE;
const DAY = 24 * HOUR;
const TICK_MS = 2000;
const REVIEWS_PER_DAY = 300;

/** One pass over everything that can move on. Two at once would do the same work twice. */
export function tick(deps: Deps, review: Review, stop?: AbortSignal): Promise<void> {
  return untilStopped(stop, async () => {
    let sound = isQueueSound(deps);
    if (sound) {
      await importFinished(deps, stop);
      stop?.throwIfAborted();
      await requeueLost(deps, stop);
    }
    advanceAnswered(deps);
    for (;;) {
      stop?.throwIfAborted();
      const next = deps.db.prepare("SELECT id FROM gallery_files WHERE state = 'checking' ORDER BY created_at, rowid LIMIT 1").get() as
        | { id: string }
        | undefined;
      if (!next) return;
      await reviewOrHold(deps, next.id, review, stop);
      stop?.throwIfAborted();
      // A review can take two minutes, and there can be many of them.
      sound &&= isQueueSound(deps);
      if (sound) await importFinished(deps, stop);
    }
  });
}

/** An answer is stored before it is acted on. What a crash left between the two has nothing to ask and nobody waiting. */
function advanceAnswered(deps: Deps): void {
  const left = deps.db.prepare("SELECT id FROM gallery_files WHERE state = 'asking' AND confirmed = 1").all() as { id: string }[];
  for (const { id } of left) {
    try {
      advance(deps, id);
    } catch (e) {
      logFailure(id, e);
    }
  }
}

/** With a link in the place of one of its directories the queue is left alone altogether: the converter was taken over. */
function isQueueSound({ config }: Deps): boolean {
  const replaced = replacedInQueue(config.gallery.queueDir);
  if (replaced) console.error(`Gallery: ${replaced}/ in the queue is no directory, so nothing is taken from the queue or put into it`);
  return !replaced;
}

/** Rejects like `work`, except once it was told to stop: the database can be closed by then, and nothing is wrong. */
async function untilStopped(stop: AbortSignal | undefined, work: () => Promise<void>): Promise<void> {
  if (stop?.aborted) return;
  try {
    await work();
  } catch (e) {
    if (!stop?.aborted) throw e;
  }
}

/** Queues again what a crash kept from the converter. After an upload the copy into in/ can take a while, so not at once. */
async function requeueLost({ db, config, freeBytes, now }: Deps, stop?: AbortSignal): Promise<void> {
  const { filesDir, queueDir } = config.gallery;
  const files = galleryFiles(filesDir);
  const lost = db
    .prepare("SELECT id, ext, bytes FROM gallery_files WHERE state = 'converting' AND updated_at <= ? ORDER BY created_at, rowid")
    .all(new Date(now().getTime() - 2 * MINUTE).toISOString()) as { id: string; ext: string; bytes: number }[];
  for (const { id, ext, bytes } of lost) {
    try {
      // In the order a file goes through them, so that one on its way cannot be missed.
      const places = [join('in', `${id}.${ext}`), join('busy', `${id}.${ext}`), join('out', id)];
      if (places.some((place) => existsSync(join(queueDir, place)))) continue;
      const original = files.original(id, ext);
      if (!existsSync(original)) {
        if (setState(db, id, ['converting'], 'failed', { reason: 'broken' }, now())) files.drop(id, 'all');
        continue;
      }
      if (freeBytes() - bytes < GALLERY_LIMITS.minWorkingBytes) continue;
      // Counts the two minutes anew, so a copy that fails is not tried again with every tick. No longer converting: the
      // owner decided on it while the ones before it were copied.
      if (!setState(db, id, ['converting'], 'converting', {}, now())) continue;
      await enqueue(queueDir, id, ext, original, stop);
    } catch (e) {
      stop?.throwIfAborted();
      logFailure(id, e);
    }
    stop?.throwIfAborted();
  }
}

async function reviewOrHold(deps: Deps, id: string, review: Review, stop?: AbortSignal): Promise<void> {
  const { db, now } = deps;
  const hold = (reason: string) => setState(db, id, ['checking'], 'held', { reason }, now());
  try {
    const result = await reviewFile(deps, id, review, stop);
    stop?.throwIfAborted();
    if (result.pass) advance(deps, id);
    else hold(result.reason);
  } catch (e) {
    stop?.throwIfAborted();
    logFailure(id, e);
    // Not tried again: that would pay for a review every two seconds.
    hold('unavailable');
  }
}

/** Has one file reviewed, if today's reviews are not used up and its sheets are all there and not too much for the memory. */
async function reviewFile({ db, config, now }: Deps, id: string, review: Review, stop?: AbortSignal): Promise<ReviewResult> {
  const files = galleryFiles(config.gallery.filesDir);
  const { pages, course, kind } = getFile(db, id)!;
  if (reviewsOf(db, today(now())) >= REVIEWS_PER_DAY) return { pass: false, reason: 'unavailable' };

  const paths = Array.from({ length: Math.ceil(pages! / PAGES_PER_SHEET) }, (_, i) => files.sheet(id, i + 1));
  const sizes = paths.flatMap((path) => statSync(path, { throwIfNoEntry: false })?.size ?? []);
  const total = sizes.reduce((sum, size) => sum + size, 0);
  if (sizes.length < paths.length || total > SHEET_BYTES_LIMIT) {
    console.log(`Gallery: ${id} held, ${sizes.length} of ${paths.length} sheets, ${total} bytes`);
    return { pass: false, reason: 'unsure' };
  }
  const sheets: Buffer[] = [];
  for (const path of paths) {
    sheets.push(await readFile(path));
    stop?.throwIfAborted();
  }
  const text = await readFile(files.text(id), 'utf8');
  stop?.throwIfAborted();

  // Before the call: one that is cut short can have cost something too.
  const day = today(now());
  db.prepare("INSERT INTO app_meta (key, value) VALUES ('gallery_reviews', ?) ON CONFLICT (key) DO UPDATE SET value = excluded.value").run(
    `${day} ${reviewsOf(db, day) + 1}`,
  );
  return review({ sheets, text, course, kind });
}

const today = (now: Date) => now.toISOString().slice(0, 10);

/** How many reviews a day has had. Only the last day with one is kept. */
function reviewsOf(db: Db, day: string): number {
  const row = db.prepare("SELECT value FROM app_meta WHERE key = 'gallery_reviews'").get() as { value: string } | undefined;
  const [last, count] = row?.value.split(' ') ?? [];
  return last === day ? Number(count) : 0;
}

/** What is left to delete once a decision is stored. If a crash comes first, the sweep finds it. */
type Leftovers = { id: string; what: 'all' | 'all but pages' }[];

const UNDECIDED: GalleryState[] = ['checking', 'asking', 'held'];
const PUBLISHABLE: GalleryState[] = [...UNDECIDED, 'hidden', 'shown'];

/**
 * Takes a file on that has passed its review: to the question its document raises, else into the gallery. A question
 * whose uploader is gone is for the owner to decide.
 */
export function advance(deps: Deps, id: string, by?: 'owner'): void {
  decide(deps, (now) => {
    const file = getFile(deps.db, id);
    if (!file || !UNDECIDED.includes(file.state)) return [];
    const open = file.question && !file.confirmed;
    if (!open || (by === 'owner' && !file.uploader_id)) return place(deps.db, file, now, by);
    const [to, reason] = file.uploader_id ? (['asking', null] as const) : (['held', 'unsure'] as const);
    if (file.state !== to) setState(deps.db, id, [file.state], to, { reason }, now);
    return [];
  });
}

/** Shows a file, unless it is a near-copy of one that was taken away or of a better one. Also for one restored or moved. */
export function publish(deps: Deps, id: string, by?: 'owner'): void {
  decide(deps, (now) => {
    const file = getFile(deps.db, id);
    return file && PUBLISHABLE.includes(file.state) ? place(deps.db, file, now, by) : [];
  });
}

function decide({ db, config, now }: Deps, decision: (now: Date) => Leftovers): void {
  for (const { id, what } of tx(db, () => decision(now()))) {
    try {
      galleryFiles(config.gallery.filesDir).drop(id, what);
    } catch (e) {
      logFailure(id, e); // the decision stands
    }
  }
}

function place(db: Db, file: FileRow, now: Date, by?: 'owner'): Leftovers {
  const { id, state } = file;
  const mine = storedPrint(db, id);
  const twins = twinsOf(db, file, mine);
  /** Files are only deleted when the state has changed. */
  const move = (which: string, to: GalleryState, set: Parameters<typeof setState>[4], what: 'all' | 'all but pages'): Leftovers =>
    setState(db, which, PUBLISHABLE, to, set, now) ? [{ id: which, what }] : [];

  // Blocking a file leaves its copies elsewhere shown. The owner can still move, hide and restore those.
  const kept = by === 'owner' && (state === 'shown' || state === 'hidden');
  if (!kept && twins.some((twin) => twin.state === 'blocked')) {
    return move(id, 'refused', { reason: 'taken_down', question: null }, 'all');
  }
  if (by !== 'owner' && twins.some((twin) => twin.state === 'hidden')) {
    setState(db, id, [state], 'held', { reason: 'like_hidden' }, now);
    return [];
  }

  const shown = twins.filter((twin) => twin.state === 'shown');
  const fresh = { id, words: mine.words, modifiedAt: file.doc_modified_at };
  const all = [...shown, fresh];
  const best = all.reduce((a, b) => (betterOf(a, b) === 'fresh' ? b : a));
  const merged = all
    .filter((one) => one !== best)
    .flatMap((other) => {
      addInstructors(db, best.id, getFile(db, other.id)!.instructors);
      db.prepare('UPDATE gallery_files SET merged_into = ? WHERE merged_into = ?').run(best.id, other.id);
      return move(other.id, 'merged', { merged_into: best.id, reason: null, question: null }, 'all');
    });
  // The title people know it by.
  const { title } = shown[0] ?? file;
  return [...merged, ...move(best.id, 'shown', { title, merged_into: null, reason: null, question: null }, 'all but pages')];
}

interface StoredPrint extends Print {
  sha256: string;
}

interface Twin extends StoredPrint {
  id: string;
  state: GalleryState;
  title: string | null;
  modifiedAt: string | null;
}

/**
 * The files with the same bytes or nearly the same text, the oldest first: taken away from anywhere, shown only in the
 * same place. One that was merged into a file taken away counts like it, unless that is the file asked about.
 */
function twinsOf(db: Db, file: FileRow, mine: StoredPrint): Twin[] {
  const others = db
    .prepare(
      `SELECT f.id, COALESCE(m.state, f.state) AS state, f.title, f.doc_modified_at AS modifiedAt, p.sha256, p.words, p.shingles
       FROM gallery_files f JOIN gallery_prints p ON p.file_id = f.id ${JOIN_TAKEN_AWAY}
       WHERE f.id <> ? AND m.id IS NOT ? AND (f.state IN ('blocked', 'hidden') OR m.id IS NOT NULL OR (
         f.state = 'shown' AND f.course = ? AND f.quarter = ? AND f.kind = ?
         AND EXISTS (SELECT 1 FROM gallery_instructors WHERE file_id = f.id AND key IN (SELECT key FROM gallery_instructors WHERE file_id = ?))))
       ORDER BY f.created_at, f.rowid`,
    )
    .iterate(file.id, file.id, file.course, file.quarter, file.kind, file.id) as Iterable<Omit<Twin, 'shingles'> & PrintRow>;
  const twins: Twin[] = [];
  for (const row of others) {
    const other = { ...row, shingles: shinglesOf(row) };
    if (other.sha256 === mine.sha256 || sameDocument(other, mine)) twins.push(other);
  }
  return twins;
}

type PrintRow = Omit<StoredPrint, 'shingles'> & { shingles: Uint8Array | null };

function storedPrint(db: Db, id: string): StoredPrint {
  const row = db.prepare('SELECT sha256, words, shingles FROM gallery_prints WHERE file_id = ?').get(id) as unknown as PrintRow;
  return { ...row, shingles: shinglesOf(row) };
}

/** From a copy: the bytes can lie anywhere in memory, and numbers have to start at a multiple of four. */
const shinglesOf = ({ shingles }: PrintRow) => shingles && new Uint32Array(new Uint8Array(shingles).buffer);

/** Deletes what nobody has decided on for a month, and what a crash left behind. */
export function sweep(deps: Deps, stop?: AbortSignal): Promise<void> {
  const { db, config, freeBytes, now } = deps;
  const files = galleryFiles(config.gallery.filesDir);
  const before = (ms: number) => new Date(now().getTime() - ms).toISOString();
  return untilStopped(stop, async () => {
    if (freeBytes() < GALLERY_LIMITS.minConvertingBytes) console.error('Gallery: the disk is nearly full, so nothing more is converted');
    // Questions whose uploaders have left since. The owner has a month from now.
    db.prepare("UPDATE gallery_files SET state = 'held', reason = 'unsure', updated_at = ? WHERE state = 'asking' AND uploader_id IS NULL").run(before(0));
    // Explicit files wait for the owner, who may have to report them.
    const over = db
      .prepare(
        `SELECT id FROM gallery_files WHERE (state = 'uploading' AND created_at <= ?)
         OR (state IN ('asking', 'held', 'failed', 'refused') AND updated_at <= ? AND (state <> 'held' OR reason IS NOT 'explicit'))`,
      )
      .all(before(2 * HOUR), before(30 * DAY)) as { id: string }[];
    for (const { id } of over) {
      try {
        // The files first: the row is what a crash in between is noticed by.
        files.drop(id, 'all');
        db.prepare('DELETE FROM gallery_files WHERE id = ?').run(id);
      } catch (e) {
        logFailure(id, e);
      }
    }
    for (const entry of await readdir(config.gallery.filesDir, { withFileTypes: true })) {
      stop?.throwIfAborted();
      const id = entry.name;
      if (!isFileId(id) || !entry.isDirectory()) continue; // not ours
      try {
        const state = getFile(db, id)?.state;
        if (state === 'shown' || state === 'hidden') files.drop(id, 'all but pages');
        else if (!state || ['merged', 'blocked', 'refused', 'failed'].includes(state)) files.drop(id, 'all');
      } catch (e) {
        logFailure(id, e);
      }
      await nextTurn();
    }
    stop?.throwIfAborted();
    if (isQueueSound(deps)) await clearOut(deps, stop);
  });
}

/** Starts the timers. Returns stop, which does not wait for what is under way: that ends by itself and leaves no trace. */
export function startGallery(deps: Deps): () => void {
  const { enabled, anthropicKey } = deps.config.gallery;
  if (!enabled) return () => {};
  const review = claudeReview(anthropicKey);
  const stop = new AbortController();
  const every = (ms: number, name: string, job: () => Promise<void>) => {
    let running = false;
    const timer = setInterval(async () => {
      if (running) return;
      running = true;
      try {
        await job();
      } catch (e) {
        logFailure(name, e); // escaping a timer callback, it would take the process down
      } finally {
        running = false;
      }
    }, ms);
    timer.unref();
    return timer;
  };
  const timers = [
    every(TICK_MS, 'tick', () => tick(deps, review, stop.signal)),
    every(HOUR, 'sweep', () => sweep(deps, stop.signal)),
  ];
  return () => {
    stop.abort();
    for (const timer of timers) clearInterval(timer);
  };
}
