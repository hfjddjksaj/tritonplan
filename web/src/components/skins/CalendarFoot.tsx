// Tells styles/skins.css where the week calendar ends, so that the scene can stand on its bottom edge. Draws nothing,
// and measures nothing unless there is a scene.
import { useLayoutEffect, type RefObject } from 'react';
import { SkinBoundary } from './SkinBoundary';
import { useSkin } from './SkinProvider';

type Scroller = RefObject<HTMLElement | null>;

/**
 * How far under the day canvas the calendar goes on, written to `--cal-foot` on the scroller: to the end of the
 * scroll, which is the lower half of the last hour label, or to the card's bottom edge where the card is taller than
 * the grid (a tall window, a big phone). What has to stand on the calendar's bottom edge runs on by this much and
 * lengthens nothing.
 */
function useFoot(scroller: Scroller): void {
  useLayoutEffect(() => {
    const el = scroller.current;
    const canvas = el?.querySelector('.cal-canvas');
    if (!el || !canvas || typeof ResizeObserver === 'undefined') return;
    let said = '';
    const measure = () => {
      const canvasEnd = canvas.getBoundingClientRect().bottom;
      // Where the scroller stops showing: its box, less a bottom border and a horizontal scrollbar.
      const shownTo = el.getBoundingClientRect().bottom - (el.offsetHeight - el.clientHeight - el.clientTop);
      // The card's empty room under the canvas, counted with the grid scrolled back to the top.
      const room = shownTo - (canvasEnd + el.scrollTop);
      // How far the last hour label hangs out under the canvas: where the scroll ends.
      const lastHour = el.querySelector('.cal-gutter__hour:last-child');
      const overhang = (lastHour?.getBoundingClientRect().bottom ?? canvasEnd) - canvasEnd;
      // Down to a 16th of a px, never up: a hair too much would lengthen the scroll.
      const foot = `${Math.floor(Math.max(0, room, overhang) * 16) / 16}px`;
      if (foot === said) return;
      said = foot;
      el.style.setProperty('--cal-foot', foot);
    };
    measure(); // in the layout effect, before anything paints: what runs on by it is sized once, not twice
    // The canvas moves when the header above it changes height, which no observer of the canvas would hear of.
    const observer = new ResizeObserver(measure);
    for (const watched of [el, canvas, el.querySelector('.cal-head')]) if (watched) observer.observe(watched);
    return () => {
      observer.disconnect();
      el.style.removeProperty('--cal-foot');
    };
  }, [scroller]);
}

function Foot({ scroller }: { scroller: Scroller }): null {
  useFoot(scroller);
  return null;
}

/** For the week calendar, rendered after its scroller: React has set the scroller's ref by the time this measures. */
export function CalendarFoot({ scroller }: { scroller: Scroller }): JSX.Element | null {
  if (!useSkin()?.skin) return null;
  return (
    <SkinBoundary>
      <Foot scroller={scroller} />
    </SkinBoundary>
  );
}
