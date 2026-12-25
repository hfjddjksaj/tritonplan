// Course blocks as frosted glass over the seasonal scene. A calendar puts what useGlass answers on its outermost
// element; the look itself is styles/skins.css.
import type { CSSProperties } from 'react';
import { useSkin } from './SkinProvider';

/** False where there is no matchMedia (jsdom). */
const asksFor = (media: string) => typeof window.matchMedia === 'function' && window.matchMedia(media).matches;

/**
 * Whether glass shows on this device at all: the browser can blur what is behind a block, mix colours and tell a
 * calendar with a scene in it, and the student has not asked the system for less transparency, more contrast or a
 * palette of their own. The stylesheet asks the same before it draws any.
 */
export function glassSupported(): boolean {
  if (typeof CSS === 'undefined' || typeof CSS.supports !== 'function') return false;
  const blurs = CSS.supports('backdrop-filter', 'blur(1px)') || CSS.supports('-webkit-backdrop-filter', 'blur(1px)');
  const mixes = CSS.supports('color', 'color-mix(in srgb, red, blue)');
  const tells = CSS.supports('selector(:has(*))');
  const solid = ['(prefers-reduced-transparency: reduce)', '(prefers-contrast: more)', '(forced-colors: active)'].some(asksFor);
  return blurs && mixes && tells && !solid;
}

/**
 * The classes and custom properties that make a calendar's course blocks glass once the scene is drawn in it (the
 * stylesheet looks for that); empty while the student has them solid. The blur is a class, `glass--b7` for 7 px: some
 * Safaris cannot take it from a custom property (skins.css says which).
 */
export function useGlass(desktop: boolean): { className: string; style: CSSProperties } {
  const glass = useSkin()?.glass;
  if (!desktop || !glass?.on) return { className: '', style: {} };
  const { fill, blur, ink } = glass;
  const style = {
    '--glass-fill': `${Math.round(fill * 100)}%`,
    '--glass-ink': `${ink.text}%`,
    '--glass-tag': `${ink.tag}%`,
  };
  return { className: `glass glass--b${blur}`, style: style as CSSProperties };
}
