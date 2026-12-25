// The way to the converter and back: queueDir/in, busy and out. The converter writes there too, and a stranger's file
// may have taken it over, so the server follows no link in it: at the other end could be the gallery or the accounts.

import { accessSync, constants, lstatSync } from 'node:fs';
import { chmod, lstat, mkdir, open, rename, unlink, type FileHandle } from 'node:fs/promises';
import { join } from 'node:path';

// Windows has neither O_DIRECTORY nor O_NOFOLLOW; there they are undefined, which counts as 0 here.
const { O_CREAT, O_DIRECTORY, O_EXCL, O_NOFOLLOW, O_RDONLY, O_WRONLY, R_OK, W_OK, X_OK } = constants;
const CHUNK = 1_000_000;

/**
 * Which of in/, busy/ and out/ is something else than a directory, such as a link, or closed to the server. One that is
 * not there is only not made yet.
 */
export function queueTrouble(queueDir: string): { dir: string; code: string } | undefined {
  for (const dir of ['in', 'busy', 'out']) {
    const path = join(queueDir, dir);
    try {
      const stat = lstatSync(path, { throwIfNoEntry: false });
      if (!stat) continue;
      if (!stat.isDirectory()) return { dir, code: 'ENOTDIR' };
      accessSync(path, R_OK | W_OK | X_OK);
    } catch (e) {
      return { dir, code: (e as NodeJS.ErrnoException).code ?? 'unknown error' };
    }
  }
}

export interface Entered {
  /** Leads to the directory that was opened, whatever its old name leads to by now. */
  path: string;
  close: () => Promise<void>;
}

/**
 * Opens a directory of the queue, and no link to one: the converter can put a link in the place of any name there, at
 * any moment. Linux reaches an open directory through /proc. Elsewhere, where only tests and development run, its name
 * has to do.
 */
export async function enter(path: string): Promise<Entered> {
  if (process.platform === 'linux') {
    const dir = await open(path, O_RDONLY | O_DIRECTORY | O_NOFOLLOW);
    return { path: `/proc/self/fd/${dir.fd}`, close: () => dir.close() };
  }
  if (!(await lstat(path)).isDirectory()) throw Object.assign(new Error('Not a directory'), { code: 'ENOTDIR' });
  return { path, close: async () => {} };
}

/** The copies being made. */
const underWay = new Set<string>();

/**
 * Hands a copy of a file to the converter, which takes whatever is in in/ and ignores *.part. The converter is
 * another user of the same group, so the mode is set and not left to the umask: it reads the file, and it moves it
 * out of the directory. The directory passes its group on to the files (setgid). A copy that fails or that `stop` cuts
 * short is taken back. While one is being made, another for the same file is not begun: it would take the first one's
 * place, and the first would hand it over half done.
 */
export async function enqueue(queueDir: string, id: string, ext: string, from: string, stop?: AbortSignal): Promise<void> {
  const copy = join(queueDir, `${id}.${ext}`);
  if (underWay.has(copy)) return;
  underWay.add(copy);
  try {
    await handOver(queueDir, `${id}.${ext}`, from, stop);
  } finally {
    underWay.delete(copy);
  }
}

async function handOver(queueDir: string, name: string, from: string, stop?: AbortSignal): Promise<void> {
  const trouble = queueTrouble(queueDir);
  if (trouble) throw Object.assign(new Error(`${trouble.dir}/ in the queue cannot be used`), { code: trouble.code });
  const made = await mkdir(join(queueDir, 'in'), { recursive: true });
  stop?.throwIfAborted();
  const dir = await enter(join(queueDir, 'in'));
  try {
    stop?.throwIfAborted();
    if (made) await chmod(dir.path, 0o2770);
    stop?.throwIfAborted();
    const to = join(dir.path, name);
    const part = `${to}.part`;
    await unlink(part).catch(ignoreMissing); // left by a crash, or put there
    stop?.throwIfAborted();
    // Only as a new file: writing into one that is there would write through a link.
    const copy = await open(part, O_WRONLY | O_CREAT | O_EXCL | O_NOFOLLOW, 0o600);
    try {
      try {
        await copyInto(copy, from, stop);
        await copy.chmod(0o660);
      } finally {
        await copy.close();
      }
      stop?.throwIfAborted();
      await rename(part, to);
    } catch (e) {
      await unlink(part).catch(() => {}); // what went wrong first is what counts
      throw e;
    }
  } finally {
    await dir.close();
  }
}

/** With one buffer: a stream would leave 500 MB of them to the garbage collector. */
async function copyInto(target: FileHandle, from: string, stop?: AbortSignal): Promise<void> {
  stop?.throwIfAborted();
  const source = await open(from, O_RDONLY);
  try {
    const buffer = Buffer.allocUnsafe(CHUNK);
    for (;;) {
      stop?.throwIfAborted();
      const { bytesRead } = await source.read(buffer, 0, CHUNK, null);
      stop?.throwIfAborted();
      if (bytesRead === 0) return;
      await target.writeFile(buffer.subarray(0, bytesRead));
    }
  } finally {
    await source.close();
  }
}

export function ignoreMissing(e: NodeJS.ErrnoException): void {
  if (e.code !== 'ENOENT') throw e;
}
