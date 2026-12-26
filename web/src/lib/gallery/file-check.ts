/** What can be said of a file before it is sent. */
import { GALLERY_LIMITS } from '@triton/shared';
import { FILE_EMPTY, FILE_TOO_BIG, NOT_A_DOCUMENT } from './copy';

export const ACCEPT = '.pdf,.ppt,.pptx,.doc,.docx';
/** The server's rule (server/src/gallery/files.ts): what stands after the last dot, in any case. */
const SUFFIX = /\.(pdf|pptx?|docx?)$/i;

export function checkFile({ name, size }: { name: string; size: number }): string | null {
  if (!SUFFIX.test(name)) return NOT_A_DOCUMENT;
  if (size === 0) return FILE_EMPTY;
  return size > GALLERY_LIMITS.maxFileBytes ? FILE_TOO_BIG : null;
}

/** A first title for a deck, from the name of its file. May be empty. */
export function titleFromName(name: string): string {
  const title = name
    .replace(/\.[^.]*$/, '')
    .replace(/[_\-\s\p{Cc}]+/gu, ' ')
    .replace(/\b(?:lecture|lec) ?0*(\d+)(?![\p{L}\p{N}])/iu, 'Lecture $1')
    .trim();
  // The server counts UTF-16 units; a character made of two is not to be cut in half.
  return title.slice(0, GALLERY_LIMITS.titleMax).replace(/[\uD800-\uDBFF]$/, '').trimEnd();
}
