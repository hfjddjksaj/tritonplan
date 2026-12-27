// Takes what the converter made of a file into the gallery. The converter opens strangers' files and may have been
// taken over by one, so nothing in out/ is trusted: not what kind of file is there, nor its size, nor what it says.

import { constants, lstatSync } from 'node:fs';
import { lstat, mkdir, open, opendir, rm, rmdir, unlink, writeFile, type FileHandle } from 'node:fs/promises';
import { basename, join } from 'node:path';
import { setImmediate as nextTurn } from 'node:timers/promises';
import { z } from 'zod';
import { GALLERY_LIMITS } from '@triton/shared';
import type { Deps } from '../app';
import type { FailReason } from '../convert/job';
import { tx } from '../db/db';
import { galleryFiles, isFileId } from './files';
import { jpegSize } from './jpeg';
import { knownCourses } from './known-courses';
import { findMismatch } from './mismatch';
import { printOf, TEXT_BYTES } from './prints';
import { enter, ignoreMissing, type Entered } from './queue';
import { PAGES_PER_SHEET } from './review';
import { mayTry, putOff } from './setbacks';
import { getFile, setState } from './store';

const HOUR = 3_600_000;
const PAGE_BYTES = 10_000_000;
/** Of all pages of one file together. They stay for as long as the file does. */
const PAGES_BYTES = 200_000_000;
const SHEET_BYTES = 3_000_000;
const RESULT_BYTES = 10_000;
/** What is copied at a time. */
const CHUNK = 1_000_000;
/** More than twice the names in the largest result. */
const RESULT_NAMES = 1000;
const JPEG = Buffer.from([0xff, 0xd8, 0xff]);

const REASONS = ['locked', 'broken', 'too_many_pages', 'too_heavy', 'too_slow'] as const satisfies FailReason[];
const resultJson = z.discriminatedUnion('ok', [
  z.object({ ok: z.literal(true), pages: z.int().min(1).max(GALLERY_LIMITS.maxPages), modifiedAt: z.string().nullable() }),
  z.object({ ok: z.literal(false), reason: z.enum(REASONS) }),
]);

/** The file gets no pages: the converter says so, or what it left is not what it writes. Any other error is ours. */
class NoPages extends Error {
  constructor(readonly reason: FailReason) {
    super(reason);
  }
}

/** Which file and what kind of error. Never its message, which can quote a path or a document. */
export function logFailure(what: string, e: unknown): void {
  const kind = e instanceof Error ? ((e as NodeJS.ErrnoException).code ?? e.name) : typeof e;
  console.error(`Gallery: ${what} failed: ${kind}`);
}

/** Takes in every conversion that has finished, the oldest file first. What fails has its turn again after a minute. */
export const importFinished = (deps: Deps, stop?: AbortSignal): Promise<void> =>
  insideOut(deps, stop, async (out) => {
    // Asked for by name. What else the converter put there could be a million names, and is no concern of this.
    const waiting = deps.db.prepare("SELECT id FROM gallery_files WHERE state = 'converting' ORDER BY created_at, rowid").all() as { id: string }[];
    for (const { id } of waiting) {
      const from = join(out, id);
      if (!mayTry(deps, id) || !lstatSync(from, { throwIfNoEntry: false })) continue;
      if (deps.freeBytes() < GALLERY_LIMITS.minWorkingBytes) return;
      try {
        await importResult(deps, id, from, stop);
      } catch (e) {
        stop?.throwIfAborted();
        putOff(deps, id, () => logFailure(id, e));
      }
      stop?.throwIfAborted();
    }
  });

/**
 * Clears out/ of results nobody waits for, <id>, and of what a conversion cut short leaves there, .<id>.tmp; none takes
 * an hour. Any other name is not ours to delete. One name at a time, as there can be any number.
 */
export const clearOut = (deps: Deps, stop?: AbortSignal): Promise<void> =>
  insideOut(deps, stop, async (out) => {
    let failed = 0;
    let why: unknown;
    for await (const { name } of await opendir(out)) {
      stop?.throwIfAborted();
      const path = join(out, name);
      try {
        if (isFileId(name)) {
          if (getFile(deps.db, name)?.state === 'converting') continue;
        } else {
          if (!(name.startsWith('.') && name.endsWith('.tmp') && isFileId(name.slice(1, -4)))) continue;
          const { mtimeMs } = await lstat(path);
          stop?.throwIfAborted();
          if (deps.now().getTime() - mtimeMs <= HOUR) continue;
        }
        await remove(path, Infinity, stop);
      } catch (e) {
        failed++;
        why = e;
      }
      stop?.throwIfAborted();
    }
    if (failed) logFailure(`clearing out/ of ${failed} entries`, why);
  });

async function insideOut(deps: Deps, stop: AbortSignal | undefined, work: (out: string) => Promise<void>): Promise<void> {
  let out: Entered;
  try {
    out = await enter(join(deps.config.gallery.queueDir, 'out'));
  } catch (e) {
    if (codeOf(e) === 'ENOENT') return; // the converter has not run yet
    throw e;
  }
  try {
    stop?.throwIfAborted();
    await work(out.path);
  } finally {
    await out.close();
  }
}

async function importResult(deps: Deps, id: string, from: string, stop?: AbortSignal): Promise<void> {
  const { db, config } = deps;
  if (getFile(db, id)?.state === 'converting') {
    try {
      await take(deps, id, from, stop);
    } catch (e) {
      stop?.throwIfAborted();
      if (!(e instanceof NoPages)) throw e;
      if (setState(db, id, ['converting'], 'failed', { reason: e.reason }, deps.now())) galleryFiles(config.gallery.filesDir).drop(id, 'all');
    }
    stop?.throwIfAborted();
  }
  // Only now: until the state is stored, a crash means that the import is done again.
  await remove(from, RESULT_NAMES, stop);
}

/** Copies a result, then stores what is known of the file with its move to `checking`. */
async function take(deps: Deps, id: string, from: string, stop?: AbortSignal): Promise<void> {
  const { db, config } = deps;
  const files = galleryFiles(config.gallery.filesDir);
  const buffer = Buffer.allocUnsafe(CHUNK);
  const dir = await enter(from).catch((e: unknown) => {
    throw isNoDirectory(e) ? new NoPages('broken') : e;
  });
  try {
    stop?.throwIfAborted();
    const result = await readResult(join(dir.path, 'result.json'), stop);
    const pages = Array.from({ length: result.pages }, (_, i) => files.page(id, i + 1));
    // The converter and the gallery give a page the same name.
    const source = (to: string) => join(dir.path, basename(to));
    const weight = pages.reduce((sum, page) => sum + (lstatSync(source(page), { throwIfNoEntry: false })?.size ?? 0), 0);
    /** Said here: in the converter's log the same file is "ok". */
    const tooHeavy = (bytes: number) => {
      console.error(`Gallery: ${id} is given up, its pages take ${bytes} bytes`);
      return new NoPages('too_heavy');
    };
    if (weight > PAGES_BYTES) throw tooHeavy(weight);
    for (const made of [files.pagesDir(id), files.sheetsDir(id)]) {
      await rm(made, { recursive: true, force: true }); // an import cut short may have left some
      stop?.throwIfAborted();
      await mkdir(made, { recursive: true });
      stop?.throwIfAborted();
    }
    let copied = 0;
    const copy = (to: string, limit: number, look?: (head: Buffer) => void) =>
      withFile(source(to), limit, stop, async (file) => {
        copied += await copyJpeg(file, to, limit, buffer, stop, look);
      });
    const sizes: [number, number][] = [];
    const measure = (head: Buffer) => {
      const size = jpegSize(head);
      if (!size) throw new NoPages('broken');
      sizes.push(size);
    };
    for (const page of pages) {
      if (!(await copy(page, PAGE_BYTES, measure))) throw new NoPages('broken');
      if (copied > PAGES_BYTES) throw tooHeavy(copied); // they have grown since they were weighed
      stop?.throwIfAborted();
    }
    await syncToDisk(pages, files.pagesDir(id), stop);
    for (let n = 1; n <= Math.ceil(result.pages / PAGES_PER_SHEET); n++) {
      await copy(files.sheet(id, n), SHEET_BYTES); // one can be missing, which the review looks at
      stop?.throwIfAborted();
    }
    let text = '';
    const found = await withFile(join(dir.path, 'text.txt'), Infinity, stop, async (file) => {
      // As a stream, so that a character cut in half at the end is left out.
      text = new TextDecoder().decode(await fill(buffer.subarray(0, TEXT_BYTES), file, stop), { stream: true });
    });
    if (!found) throw new NoPages('broken');
    stop?.throwIfAborted();
    await writeFile(files.text(id), text);
    stop?.throwIfAborted();
    const known = await knownCourses(deps, stop);
    stop?.throwIfAborted();
    const { words, shingles } = printOf(text);
    await nextTurn(); // the print and the question each read the whole text, and others wait meanwhile
    stop?.throwIfAborted();

    // Nothing waits from here on, so the labels asked about are the ones stored.
    const file = getFile(db, id);
    if (!file) return;
    const subjects = new Set([...known].map((course) => course.split(' ')[0]!));
    const labels = { ...file, instructors: file.instructors.map((i) => i.name) };
    const question = file.confirmed ? null : findMismatch(text, labels, subjects, deps.now());
    tx(db, () => {
      const set = { pages: result.pages, sizes: JSON.stringify(sizes), doc_modified_at: result.modifiedAt, question: question && JSON.stringify(question) };
      if (!setState(db, id, ['converting'], 'checking', set, deps.now())) return;
      db.prepare('UPDATE gallery_prints SET words = ?, shingles = ? WHERE file_id = ?').run(words, shingles && new Uint8Array(shingles.buffer), id);
    });
  } finally {
    await dir.close();
  }
}

async function readResult(path: string, stop?: AbortSignal): Promise<{ pages: number; modifiedAt: string | null }> {
  let json: unknown;
  await withFile(path, RESULT_BYTES, stop, async (file) => {
    const said = await fill(Buffer.alloc(RESULT_BYTES), file, stop);
    try {
      json = JSON.parse(said.toString());
    } catch {
      throw new NoPages('broken');
    }
  });
  stop?.throwIfAborted();
  const { data: result } = resultJson.safeParse(json);
  if (!result?.ok) throw new NoPages(result?.reason ?? 'broken');
  const modified = new Date(result.modifiedAt ?? NaN);
  return { pages: result.pages, modifiedAt: Number.isNaN(modified.getTime()) ? null : modified.toISOString() };
}

/**
 * Waits until the pages are on the disk itself. The original is deleted once they are shown, so after a power cut
 * nothing could make them again. All of them after the last is written: most have got there by then.
 */
async function syncToDisk(pages: string[], pagesDir: string, stop?: AbortSignal): Promise<void> {
  // The directory holds their names. Windows cannot open one.
  for (const path of process.platform === 'win32' ? pages : [...pages, pagesDir]) {
    const file = await open(path, path === pagesDir ? 'r' : 'r+');
    try {
      stop?.throwIfAborted();
      await file.sync();
    } finally {
      await file.close();
    }
    stop?.throwIfAborted();
  }
}

/**
 * Copies from the open file, so that what was checked is what is stored. Returns how much it was. `look` is given the
 * start of it, as much as the buffer holds.
 */
async function copyJpeg(
  from: FileHandle,
  to: string,
  limit: number,
  buffer: Buffer,
  stop?: AbortSignal,
  look?: (head: Buffer) => void,
): Promise<number> {
  const target = await open(to, 'w');
  try {
    let size = 0;
    for (;;) {
      stop?.throwIfAborted();
      const chunk = await fill(buffer, from, stop);
      if (size === 0) {
        if (!chunk.subarray(0, JPEG.length).equals(JPEG)) throw new NoPages('broken');
        look?.(chunk);
      }
      if (chunk.length === 0) return size;
      size += chunk.length;
      if (size > limit) throw new NoPages('broken'); // it has grown since it was opened
      await target.writeFile(chunk);
    }
  } finally {
    await target.close();
  }
}

/** Reads on until the buffer is full or the file ends. */
async function fill(buffer: Buffer, file: FileHandle, stop?: AbortSignal): Promise<Buffer> {
  let size = 0;
  while (size < buffer.length) {
    const { bytesRead } = await file.read(buffer, size, buffer.length - size, null);
    stop?.throwIfAborted();
    if (bytesRead === 0) break;
    size += bytesRead;
  }
  return buffer.subarray(0, size);
}

// Windows has neither of the last two; there they are undefined, which counts as 0 here.
const { O_RDONLY, O_NOFOLLOW, O_NONBLOCK } = constants;

/**
 * Opens a file of a result for `use`. False when there is none; anything but a plain file of at most `limit` bytes is
 * broken.
 */
async function withFile(
  path: string,
  limit: number,
  stop: AbortSignal | undefined,
  use: (file: FileHandle) => Promise<void>,
): Promise<boolean> {
  const seen = await lstat(path).catch((e: unknown) => {
    if (codeOf(e) === 'ENOENT') return null;
    throw e;
  });
  stop?.throwIfAborted();
  if (!seen) return false;
  if (!seen.isFile()) throw new NoPages('broken');
  // It can be another one by now. Opening a named pipe would wait for its other end, for ever, without O_NONBLOCK.
  const file = await open(path, O_RDONLY | O_NOFOLLOW | O_NONBLOCK).catch((e: unknown) => {
    throw codeOf(e) === 'ELOOP' ? new NoPages('broken') : e;
  });
  try {
    const stat = await file.stat();
    stop?.throwIfAborted();
    if (!stat.isFile() || stat.size > limit) throw new NoPages('broken');
    await use(file);
    return true;
  } finally {
    await file.close();
  }
}

/**
 * Deletes an entry of out/, or of a directory there that holds more than `most` names only as many: the sweep goes on.
 * What the converter makes there is flat, so a directory inside it is an error and stays.
 */
async function remove(path: string, most: number, stop?: AbortSignal): Promise<void> {
  let dir: Entered;
  try {
    dir = await enter(path);
  } catch (e) {
    stop?.throwIfAborted();
    if (codeOf(e) === 'ENOENT') return;
    if (!isNoDirectory(e)) throw e;
    return unlink(path).catch(ignoreMissing); // of a link, the link itself
  }
  try {
    stop?.throwIfAborted();
    let left = most;
    for await (const { name } of await opendir(dir.path)) {
      stop?.throwIfAborted();
      if (left-- === 0) return;
      await unlink(join(dir.path, name)).catch(ignoreMissing); // a tick and a sweep can meet here
      stop?.throwIfAborted();
    }
  } finally {
    await dir.close();
  }
  stop?.throwIfAborted();
  await rmdir(path).catch(ignoreMissing);
}

const codeOf = (e: unknown) => (e as NodeJS.ErrnoException).code;
/** What opening something else as a directory ends with; for a link it depends on the system. */
const isNoDirectory = (e: unknown) => ['ENOTDIR', 'ELOOP'].includes(codeOf(e) ?? '');
