/** What can be said of a file before it is sent. */
import { cleanTitle, GALLERY_LIMITS } from '@triton/shared';
import { FILE_EMPTY, FILE_TOO_BIG, NO_TITLE, NOT_A_DOCUMENT, TITLE_TOO_LONG } from './copy';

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
  return cutToFit(title).trimEnd();
}

/** What the eye takes for one character. Firefox before 125 cannot tell: there a letter may lose its accent. */
const characters = (text: string): string[] =>
  Intl.Segmenter ? Array.from(new Intl.Segmenter().segment(text), ({ segment }) => segment) : [...text];

/** As many whole characters as the server takes. It counts UTF-16 units; one character to the eye can be several. */
function cutToFit(title: string): string {
  let cut = '';
  for (const character of characters(title)) {
    if (cut.length + character.length > GALLERY_LIMITS.titleMax) break;
    cut += character;
  }
  return cut;
}

/** A title as it will be shown, or what is wrong with it. */
export function readTitle(typed: string): { title: string } | { problem: string } {
  const title = cleanTitle(typed.replace(/\p{Cc}/gu, ' '));
  if (!title) return { problem: NO_TITLE };
  return title.length > GALLERY_LIMITS.titleMax ? { problem: TITLE_TOO_LONG } : { title };
}
