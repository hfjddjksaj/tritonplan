import { chmod, copyFile, mkdir, rename, rm } from 'node:fs/promises';
import { join } from 'node:path';

/**
 * Hands a copy of a file to the converter, which takes whatever is in in/ and ignores *.part. The converter is
 * another user of the same group, so the mode is set and not left to the umask: it reads the file, and it moves it
 * out of the directory. The directory passes its group on to the files (setgid). A copy that `stop` cuts short stays
 * as a *.part, which the next one for this file replaces.
 */
export async function enqueue(queueDir: string, id: string, ext: string, from: string, stop?: AbortSignal): Promise<void> {
  const dir = join(queueDir, 'in');
  if (await mkdir(dir, { recursive: true })) await chmod(dir, 0o2770);
  stop?.throwIfAborted();
  const to = join(dir, `${id}.${ext}`);
  const part = `${to}.part`;
  try {
    await copyFile(from, part);
    stop?.throwIfAborted();
    await chmod(part, 0o660);
    stop?.throwIfAborted();
    await rename(part, to);
  } catch (e) {
    stop?.throwIfAborted();
    await rm(part, { force: true });
    throw e;
  }
}
