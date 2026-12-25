import { existsSync, readdirSync, rmSync, statfsSync, statSync } from 'node:fs';
import { rm } from 'node:fs/promises';
import { join } from 'node:path';

const ID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
const EXTENSIONS = ['pdf', 'doc', 'docx', 'ppt', 'pptx'];

export const isFileId = (id: string): boolean => ID_RE.test(id);

/** What kind of document a file name says it is, or null when it is none we take. Nothing else of a name is used. */
export function extensionOf(fileName: string): string | null {
  const ext = fileName.slice(fileName.lastIndexOf('.') + 1).toLowerCase();
  return fileName.includes('.') && EXTENSIONS.includes(ext) ? ext : null;
}

/** Free space on the disk that holds a directory. */
export function freeBytesAt(dir: string): number {
  const disk = statfsSync(dir);
  return disk.bavail * disk.bsize;
}

/** Where each gallery file lives. Every path is built from a checked id; nothing from a request reaches a path. */
export function galleryFiles(filesDir: string) {
  const dir = (id: string) => {
    if (!isFileId(id)) throw new Error('Not a gallery file id');
    return join(filesDir, id);
  };
  const original = (id: string, ext: string) => {
    if (!EXTENSIONS.includes(ext)) throw new Error('Not a gallery file extension');
    return join(dir(id), `original.${ext}`);
  };
  const pagesDir = (id: string) => join(dir(id), 'pages');
  const page = (id: string, n: number) => join(pagesDir(id), `p-${String(n).padStart(4, '0')}.jpg`);
  const sheetsDir = (id: string) => join(dir(id), 'sheets');
  /** Everything but the pages is only needed until a file is shown. */
  const leftovers = (id: string, what: 'all' | 'all but pages'): string[] => {
    const at = dir(id);
    if (what === 'all') return [at];
    return existsSync(at) ? readdirSync(at).filter((name) => name !== 'pages').map((name) => join(at, name)) : [];
  };
  return {
    original,
    pagesDir,
    page,
    sheetsDir,
    sheet: (id: string, n: number) => join(sheetsDir(id), `s-${String(n).padStart(3, '0')}.jpg`),
    text: (id: string) => join(dir(id), 'text.txt'),
    /**
     * Whether the pages of a file that had some are gone. Not while the gallery's whole directory is missing or closed:
     * on a disk that is mounted late, everything is still there.
     */
    hasLostPages(id: string): boolean {
      const first = page(id, 1);
      try {
        return !statSync(first, { throwIfNoEntry: false }) && statSync(filesDir).isDirectory();
      } catch {
        return false;
      }
    },
    drop(id: string, what: 'all' | 'all but pages'): void {
      for (const path of leftovers(id, what)) rmSync(path, { recursive: true, force: true });
    },
    /** Like drop, for many files one after the other: 400 pages and 500 MB of original take their time. */
    async dropInTurns(id: string, what: 'all' | 'all but pages'): Promise<void> {
      for (const path of leftovers(id, what)) await rm(path, { recursive: true, force: true });
    },
  };
}
