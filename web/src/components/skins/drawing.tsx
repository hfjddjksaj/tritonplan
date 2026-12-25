// What the scene and the creature are both drawn with: a pixel drawing on a canvas, the wait for a skin's code, and the
// size of an element once it has come to rest.
import { useEffect, useLayoutEffect, useRef, useState, type CanvasHTMLAttributes, type RefObject } from 'react';
import type { Px } from '../../lib/skins/art/px';
import type { SkinId } from '../../lib/skins/calendar';
import { ART_SCALE, sceneFit } from '../../lib/skins/look';

/** One drawing on a canvas of its own, each art pixel ART_SCALE CSS px across. */
export function Pic({ px, style, ...rest }: { px: Px } & CanvasHTMLAttributes<HTMLCanvasElement>) {
  const ref = useRef<HTMLCanvasElement>(null);
  useLayoutEffect(() => {
    if (typeof ImageData === 'undefined') return; // nothing to draw with
    ref.current?.getContext('2d')?.putImageData(new ImageData(px.rgba(), px.w, px.h), 0, 0);
  }, [px]);
  return (
    <canvas ref={ref} width={px.w} height={px.h} style={{ width: px.w * ART_SCALE, height: px.h * ART_SCALE, ...style }} {...rest} />
  );
}

/**
 * What `load` brings for the skin once it has arrived, asked for only while `wanted`. A chunk that cannot be fetched
 * (offline, or replaced by a deploy under an open page) leaves null, and is asked for again each time the page is
 * shown. `load` is one function for as long as the component lives.
 */
export function useLoaded<T>(load: (skin: SkinId) => Promise<T | null>, skin: SkinId, wanted: boolean): T | null {
  const [loaded, setLoaded] = useState<T | null>(null);
  const missing = wanted && !loaded;
  useEffect(() => {
    if (!missing) return;
    let live = true;
    const ask = () => {
      load(skin).then((arrived) => { if (live) setLoaded((had) => had ?? arrived); }, () => {});
    };
    const onShown = () => { if (document.visibilityState === 'visible') ask(); };
    ask();
    document.addEventListener('visibilitychange', onShown);
    return () => {
      live = false;
      document.removeEventListener('visibilitychange', onShown);
    };
  }, [load, skin, missing]);
  return loaded;
}

/** How long things must hold still before anything is drawn or done for how they now are. */
export const SETTLE_MS = 150;

/** An element's own size and the height of the window it is in, all in CSS px. */
interface Size { w: number; h: number; windowH: number }

/**
 * The element's size and its window's height once they have stopped changing: those a scene can be drawn for give way
 * to others only after SETTLE_MS without a further change, so dragging a window's edge redraws the scene once. Null
 * where nothing measures (no ResizeObserver) and until the element has a box.
 */
export function useSettledSize(ref: RefObject<HTMLElement | null>): Size | null {
  const [size, setSize] = useState<Size | null>(null);
  useEffect(() => {
    const el = ref.current;
    if (!el || typeof ResizeObserver === 'undefined') return;
    let timer: ReturnType<typeof setTimeout> | undefined;
    let box: { w: number; h: number } | null = null; // the element, as last reported
    let drawn = false; // the size in use is one a scene is drawn for
    const settle = () => {
      if (!box) return;
      const next = { ...box, windowH: window.innerHeight };
      drawn = sceneFit(next.w, next.windowH) !== null;
      setSize((prev) => (prev && prev.w === next.w && prev.h === next.h && prev.windowH === next.windowH ? prev : next));
    };
    const changed = () => {
      clearTimeout(timer);
      if (drawn) timer = setTimeout(settle, SETTLE_MS);
      else settle(); // nothing on screen to keep: draw as soon as there is room
    };
    const observer = new ResizeObserver((entries) => {
      const rect = entries?.[0]?.contentRect;
      if (!rect) return;
      box = { w: rect.width, h: rect.height };
      changed();
    });
    observer.observe(el);
    // A calendar that scrolls keeps its own height whatever the window's is: the observer would not hear of it.
    window.addEventListener('resize', changed);
    return () => {
      observer.disconnect();
      window.removeEventListener('resize', changed);
      clearTimeout(timer);
    };
  }, [ref]);
  return size;
}
