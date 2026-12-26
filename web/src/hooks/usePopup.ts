/**
 * A panel that opens from a button: the list of a MenuSelect, the quarters of the gallery's form. Whoever has one portals
 * it to <body> with `style`, which gives it fixed coordinates, so that no scrolling dialog and no island of the map clips
 * it. A press elsewhere closes it, and so do Escape and Tab in it (`onKey`), which then stop here: they must not close the
 * dialog or the map it sits in.
 */
import {
  useEffect, useLayoutEffect, useState,
  type CSSProperties, type KeyboardEvent as ReactKeyboardEvent, type RefObject,
} from 'react';
import { useClickAway } from './useClickAway';

const GAP = 6;
const EDGE = 8;

export function usePopup(
  trigger: RefObject<HTMLElement | null>,
  panel: RefObject<HTMLElement | null>,
  /** It is as wide as its button, but no narrower than this if the window has room. */
  minWidth: number,
  /** Which edge of the button it lines up with. */
  align: 'start' | 'end' = 'start',
) {
  const [open, setOpen] = useState(false);
  const [place, setPlace] = useState<CSSProperties | null>(null);

  useLayoutEffect(() => {
    if (!open) return;
    const measure = () => {
      const r = trigger.current!.getBoundingClientRect();
      const vw = window.innerWidth;
      const vh = window.innerHeight;
      const width = Math.min(Math.max(r.width, minWidth), vw - EDGE * 2);
      const left = Math.max(EDGE, Math.min(align === 'end' ? r.right - width : r.left, vw - width - EDGE));
      const below = vh - r.bottom - GAP - EDGE;
      const above = r.top - GAP - EDGE;
      // Open downward unless the list would get cramped there and there is more room above.
      setPlace(
        below >= 180 || below >= above
          ? { left, width, top: r.bottom + GAP, maxHeight: Math.max(below, 120) }
          : { left, width, bottom: vh - r.top + GAP, maxHeight: above },
      );
    };
    measure();
    window.addEventListener('resize', measure);
    window.addEventListener('scroll', measure, true);
    return () => {
      window.removeEventListener('resize', measure);
      window.removeEventListener('scroll', measure, true);
    };
  }, [open, align]);
  useClickAway(open, panel, () => setOpen(false), trigger);

  /** Closes it and gives the focus back to its button. */
  const close = () => {
    setOpen(false);
    trigger.current?.focus();
  };
  return {
    open,
    setOpen,
    close,
    /** It has its place. Until then it is hidden, and a browser gives no focus to what is hidden. */
    ready: open && place !== null,
    style: { position: 'fixed', ...(place ?? { visibility: 'hidden' }) } as CSSProperties,
    onKey: (e: ReactKeyboardEvent) => {
      if (e.key !== 'Escape' && e.key !== 'Tab') return;
      e.preventDefault();
      e.stopPropagation();
      close();
    },
  };
}
