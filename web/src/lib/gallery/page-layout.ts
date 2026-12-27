/** Where the pages of an open file lie, one below the other, before any of them has come. */
import type { FileView } from './file';

/** `top`: how far below the top of the first page. */
export interface PageBox { top: number; height: number }

/** Of a page whose size is not known: a sheet of paper, or a screen. */
export const USUAL = { syllabus: [17, 22], slides: [16, 9] } as const satisfies Record<string, [number, number]>;

/** In whole pixels, so that 400 of them add up to what the browser makes of them. */
export function layoutPages(file: Pick<FileView, 'kind' | 'pages' | 'sizes'>, width: number, gap: number): PageBox[] {
  let top = 0;
  return Array.from({ length: file.pages }, (_, i) => {
    const [w, h] = file.sizes[i] ?? USUAL[file.kind];
    const box = { top, height: Math.round((width * h) / w) };
    top += box.height + gap;
    return box;
  });
}

/**
 * The pages that are in view, counted from 1, and the one that one is at. That is the one that fills most of the view, of
 * several alike the first; at the very bottom it is the last, which may be too short to fill most of anything.
 */
export function pagesInView(
  boxes: readonly PageBox[], scrollTop: number, viewHeight: number,
): { first: number; last: number; current: number } {
  const bottom = scrollTop + viewHeight;
  let [first, last, current, most] = [0, 0, 0, 0];
  boxes.forEach(({ top, height }, i) => {
    const seen = Math.min(top + height, bottom) - Math.max(top, scrollTop);
    if (seen <= 0) return;
    first ||= i + 1;
    last = i + 1;
    if (!current || seen > most + 1) [most, current] = [seen, i + 1]; // a screen's pixels may take a part of one off a page
  });
  if (!first) first = last = current = scrollTop < 0 ? 1 : boxes.length;
  const end = boxes.at(-1);
  if (end && scrollTop > 0 && bottom >= end.top + end.height) current = last;
  return { first, last, current };
}
