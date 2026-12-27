/** How large the pages of an open file are. */
import { useCallback, useEffect, useRef, useState } from 'react';
import type { GalleryKind } from '@triton/shared';
import { readJson, writeJson } from '../storage';
import type { FileView } from './file';
import { USUAL } from './page-layout';

/** `auto`: as large as the window has room for (`pageWidth`). `width`: across all of it. A number: percent. */
export type Zoom = 'auto' | 'width' | number;

export const LEVELS = [50, 75, 100, 125, 150, 200, 300];
/** At 100% a page is this wide, which is a sheet of paper in its real size. */
const FULL = 820;
/** On either side of a page as wide as the window. */
export const EDGE = 20;

export const percentOf = (width: number): number => Math.round((width / FULL) * 100);

/** Width by height of the pages, of several sizes the middle one. */
export function shapeOf({ kind, sizes }: Pick<FileView, 'kind' | 'sizes'>): number {
  const shapes = (sizes.length ? sizes : [USUAL[kind]]).map(([w, h]) => w / h).sort((a, b) => a - b);
  return shapes[shapes.length >> 1]!;
}

/**
 * How wide the pages are in a view of that size, `gap` apart. By itself a whole page is in view, as a slide is when it is
 * shown, but never smaller than at 100%, or a sheet of paper could not be read on a low screen.
 */
export function pageWidth(zoom: Zoom, view: { width: number; height: number }, shape: number, gap: number): number {
  if (typeof zoom === 'number') return Math.round((FULL * zoom) / 100);
  const most = view.width - 2 * EDGE;
  const whole = zoom === 'auto' ? Math.max(FULL, (view.height - 2 * gap) * shape) : most;
  return Math.max(1, Math.floor(Math.min(whole, most)));
}

/** The next level up (1) or down (-1) from what the pages are at, or null at the end. */
export const nextLevel = (percent: number, by: 1 | -1): number | null =>
  (by > 0 ? LEVELS.find((l) => l > percent) : LEVELS.filter((l) => l < percent).at(-1)) ?? null;

/** Slides and sheets of paper are not read at the same size, so each kind keeps its own, in this browser. */
type Kept = Partial<Record<GalleryKind, Zoom>>;
const KEY = 'triton-planner:gallery-zoom:v1';
const isZoom = (v: unknown) => v === undefined || v === 'auto' || v === 'width' || LEVELS.includes(v as number);
const isKept = (v: unknown): v is Kept =>
  typeof v === 'object' && v !== null && isZoom((v as Kept).syllabus) && isZoom((v as Kept).slides);

/** `kind` undefined: it is not known yet. */
export function useZoom(kind: GalleryKind | undefined): [Zoom, (zoom: Zoom) => void] {
  const [kept, keep] = useState<Kept>(() => readJson(KEY, isKept) ?? {});
  const change = useCallback((zoom: Zoom) => {
    if (kind) keep((now) => ({ ...now, [kind]: zoom }));
  }, [kind]);
  // What there is from the start is what was read, and nothing new.
  const first = useRef(kept);
  useEffect(() => {
    if (kept !== first.current) writeJson(KEY, kept);
  }, [kept]);
  return [(kind && kept[kind]) ?? 'auto', change];
}
