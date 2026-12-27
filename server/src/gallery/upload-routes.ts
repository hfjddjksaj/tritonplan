/// <reference lib="es2024.arraybuffer" /> for ArrayBuffer.transfer
import { createHash } from 'node:crypto';
import { on } from 'node:events';
import { mkdir, open, rename, type FileHandle } from 'node:fs/promises';
import { dirname } from 'node:path';
import { Readable } from 'node:stream';
import type { ReadableStream as WebStream } from 'node:stream/web';
import type { HttpBindings } from '@hono/node-server';
import { Hono, type Context, type MiddlewareHandler } from 'hono';
import { bodyLimit } from 'hono/body-limit';
import { z } from 'zod';
import {
  cleanInstructor, cleanTitle, GALLERY_LIMITS, instructorKey, isUploadQuarter, normalizeCourse,
  type GalleryPlacement, type UploadStatus,
} from '@triton/shared';
import type { Deps } from '../app';
import { tx } from '../db/db';
import { requireUser, type AppEnv } from '../http/guard';
import type { RateLimiter } from '../http/rate-limit';
import { identityHashes, isBanned, SAME_PERSON } from './access';
import { arrivalsOf } from './arriving';
import { extensionOf, galleryFiles, isFileId } from './files';
import { logFailure } from './import';
import { knownCourses } from './known-courses';
import type { Question } from './mismatch';
import { enqueue } from './queue';
import { advance, decide } from './pipeline';
import {
  getFile, insertFile, JOIN_TAKEN_AWAY, NO_BLOCKED_COPY, setPlacement, setState, wasShown, type FileRow, type GalleryState,
} from './store';

const HOUR = 3_600_000;
const DAY = 24 * HOUR;
const LISTED_DAYS = 30;
/** How long a file merged on arrival still reads as being worked on. */
const MERGE_UNTOLD_MS = 60_000;
/** Files of one account that may arrive at the same moment. Each holds back disk space from everybody else's. */
const OPEN_AT_ONCE = 3;

const STATUS: Record<GalleryState, UploadStatus> = {
  uploading: 'working', converting: 'working', checking: 'working',
  held: 'review', asking: 'question',
  shown: 'done', merged: 'done',
  hidden: 'removed', blocked: 'removed',
  refused: 'refused', failed: 'failed',
};

/** What the person who sent a file is told about it. */
export const uploadStatus = (state: GalleryState): UploadStatus => STATUS[state];

/**
 * Whether a file was merged as soon as it had arrived, less than a minute ago. To say "done" that fast would tell its
 * sender that somebody had sent the document before. It never went through the converter, so it has no pages.
 */
const isJustMerged = ({ state, pages, updated_at }: FileRow, now: Date): boolean =>
  state === 'merged' && pages === null && now.getTime() - Date.parse(updated_at) < MERGE_UNTOLD_MS;

/** An upload is listed to its sender, and its question counted, when it was announced after this. */
const listedSince = (now: Date): string => new Date(now.getTime() - LISTED_DAYS * DAY).toISOString();

export const labels = z.object({
  course: z.string(),
  quarter: z.string(),
  kind: z.enum(['syllabus', 'slides']),
  instructors: z.array(z.string()),
  title: z.string().nullish(),
  newCourse: z.boolean().optional(),
});
const createBody = labels.extend({ fileName: z.string(), bytes: z.number().int().positive() });

/** The labels in their stored form, or the code of the first one that will not do. */
export function readPlacement(b: z.infer<typeof labels>, now: Date): GalleryPlacement | string {
  const course = normalizeCourse(b.course);
  if (!course) return 'bad_course';
  if (!isUploadQuarter(b.quarter, now)) return 'bad_quarter';
  const people = new Map<string, string>();
  for (const raw of b.instructors) {
    const name = cleanInstructor(raw);
    if (!name) return 'bad_instructor';
    const key = instructorKey(name);
    if (!people.has(key)) people.set(key, name);
  }
  if (!people.size || people.size > GALLERY_LIMITS.maxInstructors) return 'bad_instructor';
  // A course has one syllabus a quarter and many lectures, so only slides need telling apart.
  const title = b.kind === 'slides' ? cleanTitle(b.title ?? '') : null;
  if (title === '') return 'title_required';
  if (title && (title.length > GALLERY_LIMITS.titleMax || /\p{Cc}/u.test(title))) return 'bad_title';
  return { course, quarter: b.quarter, kind: b.kind, instructors: [...people.values()], title };
}

/** For requests that are a form. */
export const smallBody = bodyLimit({ maxSize: 16 * 1024, onError: (c) => c.json({ error: 'too_large' }, 413) });

const HEAD_BYTES = 1024;

/** Whether a file starts the way its extension says. `head` is its first HEAD_BYTES. */
function looksLike(ext: string, head: Buffer): boolean {
  // Readers accept a PDF with something in front of its header, and such files are about.
  if (ext === 'pdf') return head.includes('%PDF-');
  const magic = ext === 'docx' || ext === 'pptx' ? [0x50, 0x4b, 0x03, 0x04] : [0xd0, 0xcf, 0x11, 0xe0];
  return head.subarray(0, 4).equals(Buffer.from(magic));
}

/**
 * The body as a Node stream: the connection's own where there is one. Through the web stream every chunk would be
 * copied once more, and what waits for the garbage collector doubles.
 */
function bodyOf(c: Context<AppEnv>): Readable {
  const { incoming } = (c.env ?? {}) as Partial<HttpBindings>;
  // First, and alone: asking for `raw.body` already starts to read the connection.
  if (incoming) return incoming;
  const web = c.req.raw.body as WebStream<Uint8Array> | null;
  return web ? Readable.fromWeb(web) : Readable.from([]);
}

/** Why a file was not received, and with which status that is answered. The last is our own disk's fault. */
const NOT_RECEIVED = { too_large: 413, incomplete: 400, bad_type: 400, server: 500 } as const;

/** Streams a body to `path`, a chunk in memory at a time, and stops at the first sign that it is not the announced file. */
async function receive(
  body: Readable,
  path: string,
  { id, ext, bytes }: FileRow,
): Promise<{ sha256: string } | { error: keyof typeof NOT_RECEIVED }> {
  const hash = createHash('sha256');
  let head = Buffer.alloc(0);
  let size = 0;
  let out: FileHandle | undefined;
  try {
    await mkdir(dirname(path), { recursive: true });
    out = await open(path, 'w');
    if (body.destroyed) return { error: 'incomplete' }; // it would have no event left to wait for
    // Not the stream's own iterator: that one joins waiting chunks into new ones, and leaving it early would cut the
    // connection the answer still has to go out over.
    const chunks = on(body, 'data', { close: ['end', 'close'], highWaterMark: 1, lowWaterMark: 1 });
    for await (const [chunk] of chunks as AsyncIterable<[Uint8Array<ArrayBuffer>]>) {
      size += chunk.length;
      if (size > bytes) return { error: 'too_large' };
      if (head.length < HEAD_BYTES) {
        head = Buffer.concat([head, chunk.subarray(0, HEAD_BYTES - head.length)]);
        if (head.length === HEAD_BYTES && !looksLike(ext, head)) return { error: 'bad_type' };
      }
      hash.update(chunk);
      await out.appendFile(chunk);
      // Gives the memory back now: left to the garbage collector, some 40 MB of written chunks pile up first.
      if (chunk.length === chunk.buffer.byteLength) chunk.buffer.transfer(0);
    }
  } catch (e) {
    if (e === body.errored) return { error: 'incomplete' }; // the connection; everything else is the disk
    logFailure(id, e);
    return { error: 'server' };
  } finally {
    await out?.close();
  }
  if (size < bytes) return { error: 'incomplete' };
  return looksLike(ext, head) ? { sha256: hash.digest('hex') } : { error: 'bad_type' };
}

/**
 * Decides where a file that has arrived goes: refused, merged into its twin, or on to the converter. Null when it was
 * given up meanwhile.
 */
function settle({ db, config }: Deps, file: FileRow, sha256: string, now: Date): GalleryState | null {
  const files = galleryFiles(config.gallery.filesDir);
  return tx(db, () => {
    const same = db
      .prepare(
        `SELECT f.id, COALESCE(m.state, f.state) AS state
         FROM gallery_prints p JOIN gallery_files f ON f.id = p.file_id ${JOIN_TAKEN_AWAY} WHERE p.sha256 = ? AND ${NO_BLOCKED_COPY}`,
      )
      .all(sha256) as { id: string; state: GalleryState }[];
    const blocked = same.some((other) => other.state === 'blocked');
    // Not merged then, although it may be shown here too: once it is converted it is held for the owner.
    const waits = same.some((other) => other.state === 'hidden' || other.state === 'refused');
    const shown = same.filter((other) => other.state === 'shown').map((other) => getFile(db, other.id)!);
    // With a name the shown one does not have it goes the whole way, through the review: everybody can read that name.
    const twin = shown.find(
      (other) =>
        other.course === file.course && other.quarter === file.quarter && other.kind === file.kind &&
        file.instructors.every(({ key }) => other.instructors.some((i) => i.key === key)) && !files.hasLostPages(other.id),
    );
    const state = blocked ? 'refused' : twin && !waits ? 'merged' : 'converting';
    const set = state === 'refused' ? { reason: 'taken_down' } : state === 'merged' ? { merged_into: twin!.id } : {};
    if (!setState(db, file.id, ['uploading'], state, set, now)) return null;
    db.prepare('INSERT INTO gallery_prints (file_id, sha256) VALUES (?, ?)').run(file.id, sha256);
    return state;
  });
}

/** How many of this account's files wait for an answer, counted over the same days as its list, so the two agree. */
export function countQuestions({ db, now }: Deps, userId: string): number {
  const { n } = db
    .prepare("SELECT COUNT(*) AS n FROM gallery_files WHERE uploader_id = ? AND created_at > ? AND state = 'asking'")
    .get(userId, listedSince(now())) as { n: number };
  return n;
}

/** Mounted inside galleryRoutes, behind its switch. */
export function uploadRoutes(deps: Deps, limiter: RateLimiter, ucsdOnly: MiddlewareHandler<AppEnv>): Hono<AppEnv> {
  const r = new Hono<AppEnv>();
  const { db, config } = deps;
  const files = galleryFiles(config.gallery.filesDir);
  const auth = requireUser(deps, limiter);

  const arriving = arrivalsOf(db);

  /**
   * Whether the disk can take one more file besides those on their way. Each needs its size twice, for the original
   * and for the copy in the queue. What has already been written of them counts again here, on the safe side.
   */
  const hasRoomFor = (bytes: number): boolean => {
    let coming = bytes;
    for (const upload of arriving.values()) coming += upload.bytes;
    return deps.freeBytes() - 2 * coming >= GALLERY_LIMITS.minFreeBytes;
  };

  const notBanned: MiddlewareHandler<AppEnv> = async (c, next) =>
    isBanned(db, identityHashes(db, c.get('userId'))) ? c.json({ error: 'uploads_off' }, 403) : next();

  r.post('/', auth, ucsdOnly, notBanned, smallBody, async (c) => {
    const parsed = createBody.safeParse(await c.req.json().catch(() => null));
    if (!parsed.success) return c.json({ error: 'invalid_request' }, 400);
    const { fileName, bytes, newCourse } = parsed.data;
    const placement = readPlacement(parsed.data, deps.now());
    if (typeof placement === 'string') return c.json({ error: placement }, 400);
    const ext = extensionOf(fileName);
    if (!ext) return c.json({ error: 'bad_type' }, 400);
    if (bytes > GALLERY_LIMITS.maxFileBytes) return c.json({ error: 'too_large' }, 413);
    if (!newCourse && !(await knownCourses(deps)).has(placement.course)) return c.json({ error: 'unknown_course' }, 409);

    // Nothing below waits, so two requests at once cannot both take the last place.
    const uploaderId = c.get('userId');
    const now = deps.now();
    const today = db
      .prepare(`SELECT COUNT(*) AS files, COALESCE(SUM(bytes), 0) AS bytes FROM gallery_files WHERE uploader_id IN (${SAME_PERSON}) AND created_at > ?2`)
      .get(uploaderId, new Date(now.getTime() - DAY).toISOString()) as { files: number; bytes: number };
    if (today.files + 1 > GALLERY_LIMITS.perDayFiles || today.bytes + bytes > GALLERY_LIMITS.perDayBytes) {
      return c.json({ error: 'daily_limit' }, 429);
    }
    if (!hasRoomFor(bytes)) return c.json({ error: 'full' }, 503);
    return c.json({ id: insertFile(db, { ...placement, ext, bytes, uploaderId }, now) });
  });

  /** The caller's own file. Somebody else's is answered like one that does not exist. */
  const ownFile = (c: Context<AppEnv>): FileRow | null => {
    const id = c.req.param('id')!;
    const file = isFileId(id) ? getFile(db, id) : null;
    return file?.uploader_id === c.get('userId') ? file : null;
  };

  r.get('/', auth, ucsdOnly, (c) => {
    // A file merged into one that was taken away counts as taken away, like the one the uploader would otherwise see.
    // One taken back stays as a row only to count against the day.
    const now = deps.now();
    const rows = db
      .prepare(
        `SELECT f.id, COALESCE(m.state, f.state) AS state FROM gallery_files f ${JOIN_TAKEN_AWAY}
         WHERE f.uploader_id = ? AND f.created_at > ? AND f.state <> 'uploading' AND f.reason IS NOT 'withdrawn'
         ORDER BY f.created_at DESC, f.rowid DESC`,
      )
      .all(c.get('userId'), listedSince(now)) as { id: string; state: GalleryState }[];
    const uploads = rows.map(({ id, state }) => {
      // Field by field: nothing else about a file is for its uploader, above all not that it was merged.
      const file = getFile(db, id)!;
      const { course, quarter, kind, title, instructors, reason, question } = file;
      // One that the owner hid before it was ever shown reads as it did: "removed" would tell that somebody has seen it.
      const status = isJustMerged(file, now) ? 'working' : state === 'hidden' && !wasShown(file) ? 'review' : uploadStatus(state);
      return {
        id, course, quarter, kind, title,
        instructors: instructors.map((i) => i.name),
        format: file.ext,
        status,
        // What holds a file for review is for the owner, who has not decided yet.
        ...((status === 'failed' || status === 'refused') && reason && { reason }),
        ...(status === 'question' && question && { question: JSON.parse(question) as Question }),
      };
    });
    return c.json({ uploads });
  });

  r.post('/:id/answer', auth, ucsdOnly, notBanned, smallBody, async (c) => {
    const file = ownFile(c);
    if (!file) return c.json({ error: 'not_found' }, 404);
    const notAsking = () => c.json({ error: 'not_asking' }, 409);
    if (file.state !== 'asking') return notAsking();
    const parsed = labels.safeParse(await c.req.json().catch(() => null));
    if (!parsed.success) return c.json({ error: 'invalid_request' }, 400);
    const placement = readPlacement(parsed.data, deps.now());
    if (typeof placement === 'string') return c.json({ error: placement }, 400);
    if (!parsed.data.newCourse && !(await knownCourses(deps)).has(placement.course)) return c.json({ error: 'unknown_course' }, 409);
    // Everybody can read the title and the names, so new ones are reviewed like those the file came with.
    const names = (list: string[]) => JSON.stringify([...list].sort());
    const isReworded = (placement.title !== null && placement.title !== file.title)
      || names(placement.instructors) !== names(file.instructors.map((i) => i.name));
    // Asked again in the writing: another answer can have arrived while this one was read.
    if (!setPlacement(db, file.id, placement, deps.now(), 'asking', isReworded ? 'checking' : undefined)) return notAsking();
    if (!isReworded) decide(deps, (now) => advance(deps, file.id, now));
    return c.json({ status: uploadStatus(getFile(db, file.id)!.state) });
  });

  r.put('/:id/file', auth, ucsdOnly, notBanned, async (c) => {
    const file = ownFile(c);
    if (!file) return c.json({ error: 'not_found' }, 404);
    const { id, ext, bytes } = file;
    if (file.state !== 'uploading') return c.json({ error: 'already_uploaded' }, 409);
    if (arriving.has(id)) return c.json({ error: 'already_uploading' }, 409);
    if (Number(c.req.header('content-length') ?? 0) > bytes) return c.json({ error: 'too_large' }, 413);
    const userId = c.get('userId');
    if ([...arriving.values()].filter((upload) => upload.userId === userId).length >= OPEN_AT_ONCE) return c.json({ error: 'too_many_open' }, 429);
    if (!hasRoomFor(bytes)) return c.json({ error: 'full' }, 503);

    const body = bodyOf(c);
    // Taken now: deleting the account while the file arrives must not get it past a ban.
    const sender = identityHashes(db, userId);
    const original = files.original(id, ext);
    const part = `${original}.part`;
    let kept = false;
    arriving.set(id, { body, bytes, userId });
    try {
      const got = await receive(body, part, file);
      if ('error' in got) return c.json({ error: got.error }, NOT_RECEIVED[got.error]);
      await rename(part, original);
      // Asked again, half an hour may have passed. Nothing waits between this and the record.
      if (isBanned(db, sender)) return c.json({ error: 'uploads_off' }, 403);
      const state = settle(deps, file, got.sha256, deps.now());
      if (!state) return c.json({ error: 'not_found' }, 404);
      kept = state === 'converting';
      if (kept) {
        // The row says converting and the original is there, so a file that is not queued now can be queued later.
        await enqueue(config.gallery.queueDir, id, ext, original).catch((e: NodeJS.ErrnoException) => {
          console.error(`Gallery file ${id} was not queued: ${e.code ?? 'unknown error'}`);
        });
      }
      // One merged just now is answered like one on its way to the converter: see isJustMerged.
      return c.json({ status: uploadStatus(state === 'merged' ? 'converting' : state) });
    } finally {
      arriving.delete(id);
      if (!kept) files.drop(id, 'all');
    }
  });

  r.delete('/:id', auth, (c) => {
    const file = ownFile(c);
    if (!file) return c.json({ error: 'not_found' }, 404);
    // One that is asked about can be taken back. Its row stays, so that doing it over and over does not get past the
    // day's limit; and as `failed` it is no decision about the document, which may be sent again.
    let takenBack = false;
    decide(deps, (now) => {
      takenBack = setState(db, file.id, ['asking'], 'failed', { reason: 'withdrawn', question: null }, now);
      return takenBack ? [{ id: file.id, what: 'all' }] : [];
    });
    if (takenBack) return c.json({ ok: true });
    if (file.state !== 'uploading') return c.json({ error: 'already_uploaded' }, 409);
    db.prepare('DELETE FROM gallery_files WHERE id = ?').run(file.id);
    // Ends the PUT, which then clears up after itself. Left alone it could fill the disk with files no limit counts.
    const upload = arriving.get(file.id);
    if (upload) upload.body.destroy();
    else files.drop(file.id, 'all'); // what a crash left of one
    return c.json({ ok: true });
  });

  return r;
}
