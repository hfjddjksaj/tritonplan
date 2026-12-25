// Takes what the converter made of a file into the gallery. The converter opens strangers' files and may have been
// taken over by one, so nothing in out/ is trusted: not what kind of file is there, nor its size, nor what it says.

import { constants } from 'node:fs';
import { lstat, mkdir, open, readdir, rm, rmdir, unlink, writeFile, type FileHandle } from 'node:fs/promises';
import { basename, join } from 'node:path';
import { z } from 'zod';
import { GALLERY_LIMITS } from '@triton/shared';
import type { Deps } from '../app';
import type { FailReason } from '../convert/job';
import { tx } from '../db/db';
import { galleryFiles, isFileId } from './files';
import { knownCourses } from './known-courses';
import { findMismatch } from './mismatch';
import { printOf } from './prints';
import { PAGES_PER_SHEET } from './review';
import { getFile, setState } from './store';

const HOUR = 3_600_000;
const PAGE_BYTES = 10_000_000;
const SHEET_BYTES = 3_000_000;
const RESULT_BYTES = 10_000;
/** Of the text, which has no limit of its own. Comparing more would hold up every other request. */
const TEXT_BYTES = 1_000_000;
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

/** Takes in every finished conversion and deletes the results nobody waits for. What fails has its turn again next time. */
export const importFinished = (deps: Deps, stop?: AbortSignal): Promise<void> =>
  eachInOut(deps, stop, async (path, name) => {
    if (isFileId(name)) await importResult(deps, name, path, stop);
  });

/** Clears out/ of what is no result. A conversion cut short leaves such a directory, and none takes an hour. */
export const clearOut = (deps: Deps, stop?: AbortSignal): Promise<void> =>
  eachInOut(deps, stop, async (path, name) => {
    if (isFileId(name)) return;
    const { mtimeMs } = await lstat(path);
    stop?.throwIfAborted();
    if (deps.now().getTime() - mtimeMs > HOUR) await remove(path, stop);
  });

async function eachInOut(deps: Deps, stop: AbortSignal | undefined, act: (path: string, name: string) => Promise<void>): Promise<void> {
  let out: Entered;
  try {
    out = await enter(join(deps.config.gallery.queueDir, 'out'));
  } catch (e) {
    if (codeOf(e) === 'ENOENT') return; // the converter has not run yet
    throw e;
  }
  try {
    stop?.throwIfAborted();
    for (const name of await readdir(out.path)) {
      stop?.throwIfAborted();
      try {
        await act(join(out.path, name), name);
      } catch (e) {
        stop?.throwIfAborted();
        logFailure(isFileId(name) ? name : 'clearing out/', e);
      }
    }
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
  await remove(from, stop);
}

/** Copies a result, then stores what is known of the file with its move to `checking`. */
async function take(deps: Deps, id: string, from: string, stop?: AbortSignal): Promise<void> {
  const { db, config } = deps;
  const files = galleryFiles(config.gallery.filesDir);
  const buffer = Buffer.allocUnsafe(TEXT_BYTES);
  const dir = await enter(from).catch((e: unknown) => {
    throw isNoDirectory(e) ? new NoPages('broken') : e;
  });
  try {
    stop?.throwIfAborted();
    const result = await readResult(join(dir.path, 'result.json'), stop);
    for (const made of [files.pagesDir(id), files.sheetsDir(id)]) {
      await rm(made, { recursive: true, force: true }); // an import cut short may have left some
      stop?.throwIfAborted();
      await mkdir(made, { recursive: true });
      stop?.throwIfAborted();
    }
    // The converter and the gallery give a page the same name.
    const copy = (to: string, limit: number) =>
      withFile(join(dir.path, basename(to)), limit, stop, (file) => copyJpeg(file, to, limit, buffer, stop));
    for (let n = 1; n <= result.pages; n++) {
      if (!(await copy(files.page(id, n), PAGE_BYTES))) throw new NoPages('broken');
      stop?.throwIfAborted();
    }
    for (let n = 1; n <= Math.ceil(result.pages / PAGES_PER_SHEET); n++) {
      await copy(files.sheet(id, n), SHEET_BYTES); // one can be missing, which the review looks at
      stop?.throwIfAborted();
    }
    let text = '';
    const found = await withFile(join(dir.path, 'text.txt'), Infinity, stop, async (file) => {
      // As a stream, so that a character cut in half at the end is left out.
      text = new TextDecoder().decode(await fill(buffer, file, stop), { stream: true });
    });
    if (!found) throw new NoPages('broken');
    stop?.throwIfAborted();
    await writeFile(files.text(id), text);
    stop?.throwIfAborted();
    const known = await knownCourses(deps, stop);
    stop?.throwIfAborted();

    // Nothing waits from here on, so the labels asked about are the ones stored.
    const file = getFile(db, id);
    if (!file) return;
    const { words, shingles } = printOf(text);
    const subjects = new Set([...known, file.course].map((course) => course.split(' ')[0]!));
    const labels = { ...file, instructors: file.instructors.map((i) => i.name) };
    const question = file.confirmed ? null : findMismatch(text, labels, subjects);
    tx(db, () => {
      const set = { pages: result.pages, doc_modified_at: result.modifiedAt, question: question && JSON.stringify(question) };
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

/** Copies from the open file, so that what was checked is what is stored. */
async function copyJpeg(from: FileHandle, to: string, limit: number, buffer: Buffer, stop?: AbortSignal): Promise<void> {
  const target = await open(to, 'w');
  try {
    let size = 0;
    for (;;) {
      stop?.throwIfAborted();
      const chunk = await fill(buffer, from, stop);
      if (size === 0 && !chunk.subarray(0, JPEG.length).equals(JPEG)) throw new NoPages('broken');
      if (chunk.length === 0) return;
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

// Windows has none of these; there they are undefined, which counts as 0 here.
const { O_RDONLY, O_DIRECTORY, O_NOFOLLOW, O_NONBLOCK } = constants;

/** Opens a file of a result for `use`. False when there is none; anything but a plain file of at most `limit` bytes is broken. */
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

interface Entered {
  /** Leads to the directory that was opened, whatever its old name leads to by now. */
  path: string;
  close: () => Promise<void>;
}

/**
 * Opens a directory of the queue, and no link to one. The converter can put a link in the place of any name there, at
 * any moment, and the gallery or the accounts could be at its other end: a deletion would follow it. Linux reaches an
 * open directory through /proc. Elsewhere, where only tests and development run, its name has to do.
 */
async function enter(path: string): Promise<Entered> {
  if (process.platform === 'linux') {
    const dir = await open(path, O_RDONLY | O_DIRECTORY | O_NOFOLLOW);
    return { path: `/proc/self/fd/${dir.fd}`, close: () => dir.close() };
  }
  if (!(await lstat(path)).isDirectory()) throw Object.assign(new Error('Not a directory'), { code: 'ENOTDIR' });
  return { path, close: async () => {} };
}

/** Deletes an entry of out/. What the converter makes there is flat, so a directory inside it is an error and stays. */
async function remove(path: string, stop?: AbortSignal): Promise<void> {
  let dir: Entered;
  try {
    dir = await enter(path);
  } catch (e) {
    stop?.throwIfAborted();
    if (!isNoDirectory(e)) throw e;
    return unlink(path); // of a link, the link itself
  }
  try {
    stop?.throwIfAborted();
    for (const name of await readdir(dir.path)) {
      stop?.throwIfAborted();
      await unlink(join(dir.path, name));
    }
  } finally {
    await dir.close();
  }
  stop?.throwIfAborted();
  await rmdir(path);
}

const codeOf = (e: unknown) => (e as NodeJS.ErrnoException).code;
/** What opening something else as a directory ends with; for a link it depends on the system. */
const isNoDirectory = (e: unknown) => ['ENOTDIR', 'ELOOP'].includes(codeOf(e) ?? '');
