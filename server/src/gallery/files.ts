import { rmSync } from 'node:fs';
import { join } from 'node:path';

const ID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
const EXTENSIONS = ['pdf', 'doc', 'docx', 'ppt', 'pptx'];

export const isFileId = (id: string): boolean => ID_RE.test(id);

/** What kind of document a file name says it is, or null when it is none we take. Nothing else of a name is used. */
export function extensionOf(fileName: string): string | null {
  const ext = fileName.slice(fileName.lastIndexOf('.') + 1).toLowerCase();
  return fileName.includes('.') && EXTENSIONS.includes(ext) ? ext : null;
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
  return {
    original,
    pagesDir,
    page: (id: string, n: number) => join(pagesDir(id), `p-${String(n).padStart(4, '0')}.jpg`),
    sheetsDir: (id: string) => join(dir(id), 'sheets'),
    drop(id: string, what: 'original' | 'all'): void {
      const paths = what === 'all' ? [dir(id)] : EXTENSIONS.map((ext) => original(id, ext));
      for (const path of paths) rmSync(path, { recursive: true, force: true });
    },
  };
}
