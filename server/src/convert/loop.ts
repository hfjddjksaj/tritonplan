import type { Dir } from 'node:fs';
import { chmod, lstat, mkdir, opendir, rename, rm } from 'node:fs/promises';
import { join } from 'node:path';
import { setTimeout as sleep } from 'node:timers/promises';
import { GALLERY_LIMITS } from '@triton/shared';
import { answerCrashed, convertOne, Stopped, type QueuedFile, type Run } from './job';

/** The names the server gives (gallery/queue.ts). Everything else in the queue is left alone. */
const NAME_RE = /^([0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12})\.(pdf|docx?|pptx?)$/;
const LOOK_EVERY_MS = 1000;

/**
 * Converts what the server puts in in/, one file at a time, until told to stop. A file stays in busy/ while it is
 * worked on, so one found there at the start is one the converter did not survive: it is answered and not tried
 * again. An error that is not about the file ends the converter, and leaves the file there too. While the disk is nearly
 * full nothing is taken: the server leaves the results where they are then, and they would fill the rest of it.
 */
export async function convertQueue(queueDir: string, run: Run, stop: AbortSignal, freeBytes: () => number): Promise<void> {
  const [incoming, busy] = [join(queueDir, 'in'), join(queueDir, 'busy')];
  // The server is another user of the same group. The directories pass the group on to what is made in them (setgid).
  for (const dir of [busy, join(queueDir, 'out'), join(queueDir, 'work')]) {
    if (await mkdir(dir, { recursive: true })) await chmod(dir, 0o2770);
  }
  for await (const file of filesIn(busy)) {
    await answerCrashed(file, queueDir);
    await rm(file.path, { force: true });
  }

  while (!stop.aborted) {
    const next = freeBytes() < GALLERY_LIMITS.minWorkingBytes ? undefined : await oldestIn(incoming);
    if (!next) {
      await sleep(LOOK_EVERY_MS, undefined, { signal: stop }).catch(() => {});
      continue;
    }
    const file = { ...next, path: join(busy, `${next.id}.${next.ext}`) };
    try {
      await rename(next.path, file.path);
    } catch (e) {
      if ((e as NodeJS.ErrnoException).code === 'ENOENT') continue; // the server took it back
      throw e;
    }
    try {
      await convertOne(file, queueDir, run, stop);
    } catch (e) {
      if (!(e instanceof Stopped)) throw e;
      await rename(file.path, next.path);
      continue;
    }
    await rm(file.path, { force: true });
  }
}

async function oldestIn(dir: string): Promise<QueuedFile | undefined> {
  let oldest: Found | undefined;
  for await (const file of filesIn(dir)) if (!oldest || file.mtimeMs < oldest.mtimeMs) oldest = file;
  return oldest;
}

type Found = QueuedFile & { mtimeMs: number };

/** The files the server queued in a directory. One name at a time: a file that took a converter over can leave any number. */
async function* filesIn(dir: string): AsyncGenerator<Found> {
  let names: Dir;
  try {
    names = await opendir(dir);
  } catch (e) {
    if ((e as NodeJS.ErrnoException).code === 'ENOENT') return; // the server makes in/ with the first upload
    throw e;
  }
  for await (const { name } of names) {
    const [, id, ext] = NAME_RE.exec(name) ?? [];
    if (!id || !ext) continue;
    const path = join(dir, name);
    const stat = await lstat(path).catch(() => null);
    if (stat?.isFile()) yield { id, ext, path, mtimeMs: stat.mtimeMs };
  }
}
