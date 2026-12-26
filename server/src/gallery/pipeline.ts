// Carries every uploaded file on until it is shown, merged into a near-copy, held for the owner or turned away. Where
// a file stands is its state in the database: a stop or a crash at any point leaves one the next tick goes on from.

import { accessSync, constants, existsSync, statSync } from 'node:fs';
import { readdir, readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { setImmediate as nextTurn } from 'node:timers/promises';
import { GALLERY_LIMITS } from '@triton/shared';
import type { Deps } from '../app';
import { tx, type Db } from '../db/db';
import { countToday, timesToday } from './daily';
import { arrivalsOf } from './arriving';
import { galleryFiles, isFileId } from './files';
import { clearOut, importFinished, logFailure } from './import';
import { sendDigest } from './owner-mail';
import { betterOf, holdsMost, holdsMostOf, sameCopy, sameDocument, type Print } from './prints';
import { enqueue, queueTrouble } from './queue';
import { claudeReview, PAGES_PER_SHEET, SHEET_BYTES_LIMIT, type Review, type ReviewResult } from './review';
import { mayTry, putOff } from './setbacks';
import {
  addInstructors, getFile, JOIN_STANDING, JOIN_TAKEN_AWAY, NO_BLOCKED_COPY, setState, wasShown, type FileRow, type GalleryState,
} from './store';

const MINUTE = 60_000;
const HOUR = 60 * MINUTE;
const DAY = 24 * HOUR;
const TICK_MS = 2000;
const REVIEWS_PER_DAY = 300;

/** One pass over everything that can move on. Two at once would do the same work twice. */
export function tick(deps: Deps, review: Review, stop?: AbortSignal): Promise<void> {
  return untilStopped(stop, async () => {
    if (isQueueSound(deps) && isDiskThere(deps)) {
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
      if (isQueueSound(deps) && isDiskThere(deps)) await importFinished(deps, stop);
    }
  });
}

/** An answer is stored before it is acted on. What a crash left between the two has nothing to ask and nobody waiting. */
function advanceAnswered(deps: Deps): void {
  const left = deps.db.prepare("SELECT id FROM gallery_files WHERE state = 'asking' AND confirmed = 1").all() as { id: string }[];
  for (const { id } of left) {
    try {
      decide(deps, (now) => advance(deps, id, now));
    } catch (e) {
      logFailure(id, e);
    }
  }
}

/**
 * With a link in the place of one of its directories the queue is left alone altogether: the converter was taken over.
 * So it is with one that is closed to the server, and the next look at either is in a minute.
 */
function isQueueSound(deps: Deps): boolean {
  if (!mayTry(deps, 'queue')) return false;
  const trouble = queueTrouble(deps.config.gallery.queueDir);
  if (!trouble) return true;
  const { dir, code } = trouble;
  putOff(deps, 'queue', () => console.error(`Gallery: ${dir}/ in the queue cannot be used (${code}), so nothing is taken from the queue or put into it`));
  return false;
}

/**
 * Whether the gallery's directory can be used, which holds everything but the queue. While it cannot, as on a disk that
 * is mounted late, no file may be taken for lost.
 */
function isDiskThere(deps: Deps): boolean {
  if (!mayTry(deps, 'disk')) return false;
  try {
    accessSync(deps.config.gallery.filesDir, constants.R_OK | constants.W_OK | constants.X_OK);
    deps.freeBytes();
    return true;
  } catch (e) {
    const code = (e as NodeJS.ErrnoException).code ?? 'unknown error';
    putOff(deps, 'disk', () => console.error(`Gallery: its directory cannot be used (${code}), so nothing is taken in and no file is given up`));
    return false;
  }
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
    if (result.pass) decide(deps, (at) => advance(deps, id, at));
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
  const { pages, course, kind, title, instructors } = getFile(db, id)!;
  if (timesToday(db, 'gallery_reviews', now()) >= REVIEWS_PER_DAY) return { pass: false, reason: 'unavailable' };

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
  countToday(db, 'gallery_reviews', now());
  return review({ sheets, pages: pages!, text, course, kind, title, instructors: instructors.map((i) => i.name) });
}

/** What is left to delete once a decision is stored. If a crash comes first, the sweep finds it. */
export type Leftovers = { id: string; what: 'all' | 'all but pages' }[];

const UNDECIDED: GalleryState[] = ['checking', 'asking', 'held'];
const PUBLISHABLE: GalleryState[] = [...UNDECIDED, 'hidden', 'shown'];

/**
 * Takes a file on that has passed its review: to the question its document raises, else into the gallery. A question
 * whose uploader is gone is for the owner to decide, and so is every held file. For use inside `decide`, like `publish`.
 */
export function advance(deps: Deps, id: string, now: Date, by?: 'owner'): Leftovers {
  const { db } = deps;
  const file = getFile(db, id);
  if (!file || !UNDECIDED.includes(file.state) || (file.state === 'held' && by !== 'owner')) return [];
  const open = file.question && !file.confirmed;
  if (!open || (by === 'owner' && !file.uploader_id)) return place(deps, file, now, by);
  const [to, reason] = file.uploader_id ? (['asking', null] as const) : (['held', 'unsure'] as const);
  if (file.state !== to) setState(db, id, [file.state], to, { reason }, now);
  return [];
}

/**
 * Shows a file, unless it is a near-copy of one that was taken away or refused, or of a better one. Also for one
 * restored or moved. One that was hidden before it was ever shown goes back to wait for the owner's approval.
 */
export function publish(deps: Deps, id: string, now: Date, by?: 'owner'): Leftovers {
  const { db } = deps;
  const file = getFile(db, id);
  if (!file || !PUBLISHABLE.includes(file.state)) return [];
  if (file.state !== 'hidden' || wasShown(file)) return place(deps, file, now, by);
  setState(db, id, ['hidden'], 'held', {}, now);
  return [];
}

/** Stores a decision, all of it or nothing, and only then deletes the files it leaves over. */
export function decide({ db, config, now }: Deps, decision: (now: Date) => Leftovers): void {
  for (const { id, what } of tx(db, () => decision(now()))) {
    try {
      galleryFiles(config.gallery.filesDir).drop(id, what);
    } catch (e) {
      logFailure(id, e); // the decision stands
    }
  }
}

function place({ db, config }: Deps, file: FileRow, now: Date, by?: 'owner'): Leftovers {
  const { id, state } = file;
  const files = galleryFiles(config.gallery.filesDir);
  if (files.hasLostPages(id)) return giveUp(db, id, now);
  const mine = storedPrint(db, id)!;
  const twins = twinsOf(db, file, mine);
  /** Files are only deleted when the state has changed. */
  const move = (which: string, to: GalleryState, set: Parameters<typeof setState>[4], what: 'all' | 'all but pages'): Leftovers =>
    setState(db, which, PUBLISHABLE, to, set, now) ? [{ id: which, what }] : [];

  // Blocking a file leaves its copies elsewhere shown. The owner can still move, hide and restore those.
  const kept = by === 'owner' && (state === 'shown' || state === 'hidden');
  // Not even the owner's approval lets a copy in. One that only holds most of the blocked document is theirs to judge:
  // it can be next year's syllabus, or the same slides with pages added to get past this. So is a part of it.
  if (!kept && twins.some((twin) => twin.state === 'blocked' && isCopy(twin, mine))) {
    return move(id, 'refused', { reason: 'taken_down', question: null }, 'all');
  }
  const like = DECIDED.find((decided) => twins.some((twin) => twin.state === decided));
  if (by !== 'owner' && like) {
    setState(db, id, [state], 'held', { reason: `like_${like}` }, now);
    return [];
  }

  const shown = twins.filter((twin) => twin.state === 'shown');
  const fresh = { id, words: mine.words, modifiedAt: file.doc_modified_at };
  // One without its pages, as after a lost disk, gives way to any that has them.
  const best = [...shown.filter((twin) => !files.hasLostPages(twin.id)), fresh].reduce((a, b) => (betterOf(a, b) === 'fresh' ? b : a));
  const merged = [...shown, fresh]
    .filter((one) => one !== best)
    .flatMap((other) => {
      addInstructors(db, best.id, getFile(db, other.id)!.instructors);
      db.prepare('UPDATE gallery_files SET merged_into = ? WHERE merged_into = ?').run(best.id, other.id);
      db.prepare('UPDATE gallery_reports SET file_id = ? WHERE file_id = ?').run(best.id, other.id);
      return move(other.id, 'merged', { merged_into: best.id, reason: null, question: null }, 'all');
    });
  // The title people know it by.
  const { title } = shown[0] ?? file;
  return [...merged, ...move(best.id, 'shown', { title, merged_into: null, reason: null, question: null }, 'all but pages')];
}

/**
 * Ends a file whose pages are gone, and what was merged into it, so that nothing is merged into it any more and whoever
 * sent it can send it again.
 */
const giveUp = (db: Db, id: string, now: Date): Leftovers => end(db, id, 'failed', 'broken', now);

/**
 * Ends a file together with what was merged into it, so that no copy comes back and nobody is told that theirs is in
 * the gallery. The rows stay, and with them the prints. For use inside `decide`.
 */
export function end(db: Db, id: string, state: 'blocked' | 'refused' | 'failed', reason: string | null, now: Date): Leftovers {
  const those = db.prepare('SELECT id, state FROM gallery_files WHERE id = ? OR merged_into = ?').all(id, id) as Pick<FileRow, 'id' | 'state'>[];
  for (const one of those) setState(db, one.id, [one.state], state, { reason, question: null }, now);
  return those.map((one) => ({ id: one.id, what: 'all' }));
}

/**
 * Takes what is listed and cannot be opened out of the listing: after a lost disk, or a backup from before a file was
 * blocked. A hidden file without pages stays hidden, as that is what keeps the document from coming in again.
 */
async function giveUpLost(deps: Deps, stop?: AbortSignal): Promise<void> {
  if (!isDiskThere(deps)) return;
  const { db, config } = deps;
  const files = galleryFiles(config.gallery.filesDir);
  const shown = db.prepare("SELECT id FROM gallery_files WHERE state = 'shown'").all() as { id: string }[];
  let lost = 0;
  for (const { id } of shown) {
    await nextTurn();
    stop?.throwIfAborted();
    if (!files.hasLostPages(id)) continue;
    decide(deps, (now) => {
      if (getFile(db, id)?.state !== 'shown') return [];
      lost++;
      return giveUp(db, id, now);
    });
  }
  if (lost) console.error(`Gallery: ${lost} file(s) had lost their pages and are no longer listed`);
}

/** What the owner has decided on files that keeps others like them out, in the order it is asked about. */
const DECIDED = ['blocked', 'hidden', 'refused'] as const;
type Decided = (typeof DECIDED)[number];
export const isDecided = (state: GalleryState): state is Decided => (DECIDED as readonly GalleryState[]).includes(state);

/** SQL: whether the owner has decided so on the file `f` or on the one it was merged into. Goes with JOIN_TAKEN_AWAY. */
const IS_DECIDED = `(${NO_BLOCKED_COPY} AND (f.state IN ('blocked', 'hidden', 'refused') OR m.id IS NOT NULL))`;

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
 * The files with the same bytes or nearly the same text, the oldest first: taken away or refused by the owner from
 * anywhere, also when one is in the other; shown only in the same place. One that was merged into a file taken away
 * counts like it, unless that is the file asked about.
 */
function twinsOf(db: Db, file: FileRow, mine: StoredPrint): Twin[] {
  const others = db
    .prepare(
      `SELECT f.id, COALESCE(m.state, f.state) AS state, f.title, f.doc_modified_at AS modifiedAt, p.sha256, p.words, p.shingles
       FROM gallery_files f JOIN gallery_prints p ON p.file_id = f.id ${JOIN_TAKEN_AWAY}
       WHERE f.id <> ? AND m.id IS NOT ? AND (${IS_DECIDED} OR (
         f.state = 'shown' AND f.course = ? AND f.quarter = ? AND f.kind = ?
         AND EXISTS (SELECT 1 FROM gallery_instructors WHERE file_id = f.id AND key IN (SELECT key FROM gallery_instructors WHERE file_id = ?))))
       ORDER BY f.created_at, f.rowid`,
    )
    .iterate(file.id, file.id, file.course, file.quarter, file.kind, file.id) as Iterable<Omit<Twin, 'shingles'> & PrintRow>;
  const twins: Twin[] = [];
  for (const row of others) {
    const other = { ...row, shingles: shinglesOf(row) };
    if (isLike(mine, other, row.state)) twins.push(other);
  }
  return twins;
}

const isCopy = (a: StoredPrint, b: StoredPrint) => a.sha256 === b.sha256 || sameCopy(a, b);
/**
 * Whether a file is like `other`. What was taken away must not come back inside something longer; but two files that
 * are shown are one document only when neither is much longer.
 */
const isLike = (file: StoredPrint, other: StoredPrint, state: GalleryState) =>
  file.sha256 === other.sha256 || (state === 'shown' ? sameDocument : holdsMost)(file, other);

/** Of the prints compared at a time. Those of 200 ordinary files are 5 MB; made to be large, they could be 400. */
const PRINT_BYTES = 20_000_000;

/**
 * For each of these files the one whose decision it would meet if it were published by itself now: the oldest it is like, or
 * the one that was merged into. For the owner, whose approval goes past all of them but a copy of something blocked. Only
 * its id, as all else may have changed by the end: prints are loaded once, those decided on once for each PRINT_BYTES of
 * the others, and other requests get their turn in between.
 */
export async function decidedAlike(db: Db, ids: string[]): Promise<Map<string, string>> {
  const decided = db
    .prepare(
      `SELECT f.id, s.id AS standing, COALESCE(m.state, f.state) AS state FROM gallery_files f ${JOIN_TAKEN_AWAY} ${JOIN_STANDING}
       WHERE ${IS_DECIDED} ORDER BY f.created_at, f.rowid`,
    )
    .all() as { id: string; standing: string; state: Decided }[];
  decided.sort((a, b) => DECIDED.indexOf(a.state) - DECIDED.indexOf(b.state));
  const found = new Map<string, string>();
  for (let next = 0; next < ids.length; ) {
    const asked: { id: string; print: StoredPrint }[] = [];
    for (let bytes = 0; next < ids.length && bytes < PRINT_BYTES; next++) {
      const print = storedPrint(db, ids[next]!);
      if (print) asked.push({ id: ids[next]!, print });
      bytes += print?.shingles?.byteLength ?? 0;
    }
    const compare = holdsMostOf(asked.map((file) => file.print));
    for (const { id, standing } of decided) {
      await nextTurn();
      const other = storedPrint(db, id);
      if (!other) continue; // removed meanwhile
      // As isLike says, for all of them together.
      const isLikeIt = compare(other);
      for (const file of asked) {
        if (!found.has(file.id) && (file.print.sha256 === other.sha256 || isLikeIt(file.print))) found.set(file.id, standing);
      }
    }
  }
  return found;
}

/**
 * The files still shown that are like this one or like what was merged into it, by the rule for files taken away. For
 * the owner, who has taken this one away and may not know of the others. Gives others their turn like decidedAlike.
 */
export async function shownAlike(db: Db, id: string): Promise<string[]> {
  const taken = versionsOf(db, id);
  const compare = holdsMostOf(taken);
  const shown = db.prepare("SELECT id FROM gallery_files WHERE state = 'shown' ORDER BY course, quarter, created_at, rowid").all() as { id: string }[];
  const found: string[] = [];
  for (const { id: other } of shown) {
    await nextTurn();
    const print = other !== id && storedPrint(db, other);
    if (!print) continue;
    const isLikeIt = compare(print);
    if (taken.some((one) => one.sha256 === print.sha256 || isLikeIt(one))) found.push(other);
  }
  return found;
}

/**
 * The other blocked files that would still turn this one away, or a version that was merged into it, if it came again:
 * those it is a copy of. For the owner, before they delete it. Gives others their turn like decidedAlike.
 */
export async function blockedAlike(db: Db, id: string): Promise<string[]> {
  const mine = versionsOf(db, id);
  const blocked = db
    .prepare(
      `SELECT f.id, s.id AS standing FROM gallery_files f ${JOIN_STANDING}
       WHERE f.state = 'blocked' AND f.id <> ? AND f.merged_into IS NOT ? ORDER BY s.course, s.quarter, s.created_at, s.rowid`,
    )
    .all(id, id) as { id: string; standing: string }[];
  const found = new Set<string>();
  for (const { id: other, standing } of blocked) {
    if (found.has(standing)) continue;
    await nextTurn();
    const print = storedPrint(db, other);
    if (print && mine.some((one) => isCopy(one, print))) found.add(standing);
  }
  return [...found];
}

/** The prints of a file and of what was merged into it. */
function versionsOf(db: Db, id: string): StoredPrint[] {
  const versions = db.prepare('SELECT id FROM gallery_files WHERE id = ? OR merged_into = ?').all(id, id) as { id: string }[];
  return versions.flatMap((version) => storedPrint(db, version.id) ?? []);
}

type PrintRow = Omit<StoredPrint, 'shingles'> & { shingles: Uint8Array | null };

function storedPrint(db: Db, id: string): StoredPrint | null {
  const row = db.prepare('SELECT sha256, words, shingles FROM gallery_prints WHERE file_id = ?').get(id) as PrintRow | undefined;
  return row ? { ...row, shingles: shinglesOf(row) } : null;
}

/** From a copy: the bytes can lie anywhere in memory, and numbers have to start at a multiple of four. */
const shinglesOf = ({ shingles }: PrintRow) => shingles && new Uint32Array(new Uint8Array(shingles).buffer);

/** Deletes what nobody has decided on for a month, what a crash left behind, and reports long closed. */
export function sweep(deps: Deps, stop?: AbortSignal): Promise<void> {
  const { db, config, freeBytes, now } = deps;
  const files = galleryFiles(config.gallery.filesDir);
  const before = (ms: number) => new Date(now().getTime() - ms).toISOString();
  return untilStopped(stop, async () => {
    const isThere = isDiskThere(deps);
    if (isThere && freeBytes() < GALLERY_LIMITS.minConvertingBytes) console.error('Gallery: the disk is nearly full, so nothing more is converted');
    // Questions whose uploaders have left since. The owner has a month from now.
    const unanswered = db.prepare("SELECT id FROM gallery_files WHERE state = 'asking' AND uploader_id IS NULL").all() as { id: string }[];
    for (const { id } of unanswered) setState(db, id, ['asking'], 'held', { reason: 'unsure' }, now());
    // Explicit files wait for the owner, who may have to report them.
    const isOver = `((state = 'uploading' AND created_at <= ?)
      OR (state IN ('asking', 'held', 'failed', 'refused') AND updated_at <= ? AND (state <> 'held' OR reason IS NOT 'explicit')))`;
    const since = [before(2 * HOUR), before(30 * DAY)] as const;
    const over = db.prepare(`SELECT id FROM gallery_files WHERE ${isOver}`).all(...since) as { id: string }[];
    // Asked again: others get their turn while files are deleted, and one can be answered or approved meanwhile.
    const forget = db.prepare(`DELETE FROM gallery_files WHERE id = ? AND ${isOver}`);
    for (const { id } of over) {
      if (arrivalsOf(db).has(id)) continue; // announced long ago, and on its way at last
      try {
        // The row first, so that nobody can decide on a file that is being deleted. Files without a row, which a crash in
        // between leaves, are deleted below.
        if (forget.run(id, ...since).changes) await files.dropInTurns(id, 'all');
      } catch (e) {
        stop?.throwIfAborted();
        logFailure(id, e);
      }
      stop?.throwIfAborted();
    }
    // A visitor may have typed an address into one, and the file it is about can stay for ever.
    db.prepare('DELETE FROM gallery_reports WHERE closed_at <= ?').run(before(30 * DAY));
    await giveUpLost(deps, stop);
    for (const entry of isThere ? await readdir(config.gallery.filesDir, { withFileTypes: true }) : []) {
      stop?.throwIfAborted();
      const id = entry.name;
      if (!isFileId(id) || !entry.isDirectory()) continue; // not ours
      try {
        const file = getFile(db, id);
        // One hidden before it was shown keeps all it has: it may be evidence, and it can still be approved.
        if (file?.state === 'shown' || (file?.state === 'hidden' && wasShown(file))) await files.dropInTurns(id, 'all but pages');
        else if (!file || ['merged', 'blocked', 'refused', 'failed'].includes(file.state)) await files.dropInTurns(id, 'all');
      } catch (e) {
        stop?.throwIfAborted();
        logFailure(id, e);
      }
      stop?.throwIfAborted();
      await nextTurn();
    }
    stop?.throwIfAborted();
    if (isQueueSound(deps)) await clearOut(deps, stop);
  });
}

/**
 * Starts the timers, and looks for files that have lost their pages, unless `isNew`: a gallery whose directory was only
 * made now may be waiting for its disk. Returns stop, which does not wait for what is under way: that ends by itself
 * and leaves no trace.
 */
export function startGallery(deps: Deps, isNew = false): () => void {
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
  if (!isNew) void untilStopped(stop.signal, () => giveUpLost(deps, stop.signal)).catch((e: unknown) => logFailure('start', e));
  else if (deps.db.prepare("SELECT 1 FROM gallery_files WHERE state = 'shown'").get()) {
    console.error('Gallery: the directory TP_GALLERY_DIR names was missing and has been made. If its disk is not back in an hour, files without pages leave the listing');
  }
  const timers = [
    every(TICK_MS, 'tick', () => tick(deps, review, stop.signal)),
    every(HOUR, 'sweep', () => sweep(deps, stop.signal)),
    every(HOUR, 'digest', () => sendDigest(deps)),
  ];
  return () => {
    stop.abort();
    for (const timer of timers) clearInterval(timer);
  };
}
