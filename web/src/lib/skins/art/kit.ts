// What two or more skins draw with: the ground, the lines around things, the pieces that move, the far scenery.
// A skin's file holds only what is its own, and no skin imports another.
import { Px, rng, noise2, hexToRgb, rgbToHsl, hslToHex, type Color, type Dice } from './px';
import type { Part, Strip } from './types';

/** How tall a season's strip is. */
export const STRIP_H = 76;
/** The height of the ground at x, counted from the bottom of the strip. */
export type HeightFn = (x: number) => number;
/** A sprite and where it sits on the strip. */
export interface Piece { px: Px; x: number; y: number }

export const clampI = (v: number, a: number, b: number): number => Math.max(a, Math.min(b, Math.round(v)));
/** One decimal, for the seconds a move takes. */
export const T = (v: number): number => +v.toFixed(1);

/** The line around living things: one step down the shade it borders. Never black, and never
 *  louder than the fill (a pale tint darkened in HSL comes out hot, so its chroma is capped). */
export function soft(c: string): string {
  let [h, s, l] = rgbToHsl(...hexToRgb(c.slice(0, 7)));
  if (s < 0.16) { h = 216; s = 0.3; }
  const d = ((255 - h + 540) % 360) - 180;
  return hslToHex(h + d * 0.1, Math.min(s, l > 0.9 ? 0.42 : 0.55), Math.max(0.2, Math.min(l * 0.74 - 0.04, 0.28 + 0.32 * l)));
}

/** A contour colour for any fill: darker, a little more saturated, pulled toward blue-violet. */
export function contour(hex: string, amt = 0.36): string {
  let [h, s, l] = rgbToHsl(...hexToRgb(hex.slice(0, 7)));
  if (s < 0.16) { h = 216; s = 0.3; }
  const d = ((255 - h + 540) % 360) - 180;
  return hslToHex(h + d * 0.16, Math.min(1, s * 1.05 + 0.05), Math.max(0.16, l * (1 - amt) - 0.04));
}

/** The line through `points` ([x, height], left to right), in steps of `step`. */
export function heightFn(points: [number, number][], step = 2): HeightFn {
  return (x) => {
    if (x < points[0][0]) return 0;
    for (let i = 0; i < points.length - 1; i++) {
      const [x0, h0] = points[i], [x1, h1] = points[i + 1];
      if (x >= x0 && x <= x1) return Math.round((h0 + ((h1 - h0) * (x - x0)) / (x1 - x0 || 1)) / step) * step;
    }
    return points.at(-1)![1];
  };
}

interface TerrainOptions { top: string[]; body: string[]; seed?: number; topDepth?: number; grain?: number }
/** Ground: a lit top layer (hi, mid, lo) over a speckled body (dark, base, light). */
export function terrain(px: Px, hf: HeightFn, { top, body, seed = 1, topDepth = 3, grain = 2.4 }: TerrainOptions): void {
  const r = rng(seed), nz = noise2(seed + 11);
  for (let x = 0; x < px.w; x++) {
    const hgt = hf(x);
    if (hgt <= 0) continue;
    const ty = px.h - hgt;
    for (let y = ty; y < px.h; y++) {
      const d = y - ty;
      let c: string;
      if (d === 0) c = top[0];
      else if (d < topDepth - 1) c = top[1];
      else if (d === topDepth - 1) c = r() < 0.55 ? top[1] : top[2];
      else if (d === topDepth && r() < 0.42) c = top[2];
      else {
        const v = nz(x / grain, y / grain);
        c = v > 0.66 ? body[2] : v < 0.31 ? body[0] : body[1];
      }
      px.set(x, y, c);
    }
  }
}

interface GroundOptions { lo?: number; hi?: number; every?: number; flats?: [number, number, number][] }
/** Rolling ground. `flats`: [x0, x1, height] spans that stay level (a building needs one). */
export function ground(w: number, r: Dice, { lo = 5, hi = 9, every = 44, flats = [] }: GroundOptions = {}): HeightFn {
  const roll = () => lo + Math.floor(r() * (hi - lo + 1));
  const pts: [number, number][] = [[0, roll()]];
  for (let x = every * (0.4 + r() * 0.6); x < w - 8; x += every * (0.6 + r() * 0.9)) {
    const X = Math.round(x);
    if (flats.some(([a, b]) => X > a - 10 && X < b + 10)) continue;
    pts.push([X, roll()]);
  }
  pts.push([w, roll()]);
  for (const [a, b, hgt] of flats) pts.push([a, hgt], [b, hgt]);
  pts.sort((p, q) => p[0] - q[0]);
  return heightFn(pts, 1);
}

/** Up to n x-positions in [a, b], at least `gap` apart and outside the `avoid` spans. */
export function spots(r: Dice, n: number, a: number, b: number, gap: number, avoid: [number, number][] = []): number[] {
  const out: number[] = [];
  for (let t = 0; t < n * 60 && out.length < n; t++) {
    const x = Math.round(a + r() * (b - a));
    if (out.some((o) => Math.abs(o - x) < gap)) continue;
    if (avoid.some(([p, q]) => x >= p && x <= q)) continue;
    out.push(x);
  }
  return out.sort((p, q) => p - q);
}

/** [x, y, w, h] around the given corners, kept inside a w×h strip. */
export const boxOf = (w: number, h: number, x0: number, y0: number, x1: number, y1: number): Strip['box'] => { const a = clampI(x0, 0, w - 1), b = clampI(y0, 0, h - 1); return [a, b, clampI(x1, 0, w - 1) - a + 1, clampI(y1, 0, h - 1) - b + 1]; };
/** A hand-typed sprite, as a drawing of its own. */
export const one = (rows: string[], pal: Record<string, string>): Px => { const p = new Px(Math.max(...rows.map((s) => s.length)), rows.length); p.sprite(rows, pal, 0, 0); return p; };
/** The same with a line around it. */
export const framed = (rows: string[], pal: Record<string, string>): Px => { const p = new Px(Math.max(...rows.map((s) => s.length)) + 2, rows.length + 2); p.sprite(rows, pal, 1, 1); p.outline((c) => contour(c)); return p; };

/* ----------------------------------------------------------- moving pieces */
/** Trim a drawing to what is on it, leave room for a line around it, draw the line, say where it sits. */
export function cut(px: Px, ox: number, oy: number, line?: (c: string) => string): Piece | null {
  const b = px.bbox();
  if (b.x1 < 0) return null;
  const o = new Px(b.x1 - b.x0 + 3, b.y1 - b.y0 + 3);
  for (let y = b.y0; y <= b.y1; y++) for (let x = b.x0; x <= b.x1; x++) { const c = px.get(x, y); if (c) o.d[(y - b.y0 + 1) * o.w + (x - b.x0 + 1)] = c; }
  if (line) o.outline(line);
  return { px: o, x: ox + b.x0 - 1, y: oy + b.y0 - 1 };
}
/** Rows [y0, y1) of a piece, as a piece of their own. */
function band(p: Piece, y0: number, y1: number): Piece {
  const o = new Px(p.px.w, y1 - y0);
  for (let y = y0; y < y1; y++) for (let x = 0; x < p.px.w; x++) { const c = p.px.get(x, y); if (c) o.d[(y - y0) * o.w + x] = c; }
  return { px: o, x: p.x, y: p.y + y0 };
}
interface SwayOptions { top?: number; low?: number | null; at?: number; dur?: number }
/** Sway a piece; with `low`, the upper part leans further than the lower. */
export function sway(parts: Part[], p: Piece, r: Dice, { top = 2, low = null, at = 0.55, dur }: SwayOptions = {}): void {
  const d = dur ?? T(2.4 + r() * 1.8), t = T(-r() * 6);
  if (low == null) { parts.push({ type: 'sway', px: p.px, x: p.x, y: p.y, amp: top, dur: d, delay: t }); return; }
  const c = Math.round(p.px.h * at);
  parts.push({ type: 'sway', ...band(p, c, p.px.h), amp: low, dur: d, delay: t });
  parts.push({ type: 'sway', ...band(p, 0, c), amp: top, dur: d, delay: t });
}
interface ShedOptions { x0: number; x1: number; y0: number; y1: number; ground: HeightFn; n: number; make: (r: Dice) => Px; period?: [number, number] }
/** Things that let go of a tree now and then and settle on the ground under it. */
export function shed(parts: Part[], r: Dice, { x0, x1, y0, y1, ground: gy, n, make, period = [10, 18] }: ShedOptions): void {
  for (let i = 0; i < n; i++) {
    const leaf = make(r);
    const x = Math.round(x0 + r() * (x1 - x0)), y = Math.round(y0 + r() * (y1 - y0));
    const dur = T(period[0] + r() * (period[1] - period[0]));
    parts.push({ type: 'drop', px: leaf, x, y, fall: Math.max(4, gy(x) - leaf.h + 1 - y), drift: 7 + Math.floor(r() * 9), dur, delay: T(-r() * dur) });
  }
}
/** Puffs leaving (x, y) one after another, climbing and thinning out. */
export function smoke(parts: Part[], x: number, y: number, { rise = 24, drift = 10, n = 4, dur = 5.6, cols = ['#D3DCE8', '#C0CCDC'] } = {}): void {
  for (let i = 0; i < n; i++) {
    const rad = 1.2 + (i % 3) * 0.5, s = Math.ceil(rad * 2) + 1, p = new Px(s, s);
    p.disc(s / 2, s / 2, rad, cols[i % 2]);
    parts.push({ type: 'puff', px: p, x, y, rise, drift, dur, delay: +(-(i / n) * dur).toFixed(2), at: (i + 0.6) / n });
  }
}

/* ------------------------------------------------------------- far scenery */
interface HillOptions { base: number; amp: number; wave?: number; rough?: number }
/** Heights (from the bottom) of a rolling line. */
export function hillLine(w: number, r: Dice, { base, amp, wave = 70, rough = 0 }: HillOptions): number[] {
  const nz = noise2(Math.floor(r() * 1e6) + 7), off = r() * 100;
  const out = new Array<number>(w);
  for (let x = 0; x < w; x++) {
    out[x] = Math.round(base + (nz(x / wave + off, 0.3) - 0.5) * 2 * amp + (rough ? (nz(x / 9 + off, 4.2) - 0.5) * 2 * rough : 0));
  }
  return out;
}

/** Fill everything under a line; `col(x, y, depth)` picks the colour, depth 0 on the line itself. */
export function fillBelow(px: Px, top: number[], col: string | ((x: number, y: number, depth: number) => string)): void {
  for (let x = 0; x < px.w; x++) {
    const ty = px.h - top[x];
    for (let y = Math.max(0, ty); y < px.h; y++) px.set(x, y, typeof col === 'function' ? col(x, y, y - ty) : col);
  }
}

interface MountainOptions {
  n: number; minH: number; maxH: number; floor?: number; roll?: number; slope?: [number, number]; jag?: number;
  lit: string; shade: string; rim?: string; cap?: string; capShade?: string; capDepth?: number;
}
interface Peak { x: number; hgt: number; sl: number; sr: number; foot?: boolean }
/** A ridge of mountains: faceted, lit from the left, an optional snow cap, a thin rim against the page. */
export function mountains(px: Px, r: Dice, { n, minH, maxH, floor = 0, roll = 8, lit, shade, rim, cap, capShade, capDepth = 0, slope = [0.72, 1.25], jag = 3 }: MountainOptions): number[] {
  const w = px.w, h = px.h;
  const peaks: Peak[] = [];
  for (let i = 0; i < n; i++) {
    peaks.push({ x: Math.round(((i + 0.12 + r() * 0.76) / n) * w), hgt: Math.round(minH + r() * (maxH - minH)), sl: slope[0] + r() * (slope[1] - slope[0]), sr: slope[0] + r() * (slope[1] - slope[0]) });
  }
  for (let i = 0; i < n + 2; i++) { // foothills
    peaks.push({ x: Math.round(r() * w), hgt: Math.round(floor + (0.25 + r() * 0.6) * (minH - floor)), sl: slope[0] * (0.5 + r() * 0.4), sr: slope[0] * (0.5 + r() * 0.4), foot: true });
  }
  const nz = noise2(Math.floor(r() * 1e6) + 3);
  const ZIG = [0, 2, 1, 3, 1, 2, 0, 1];
  const tops = new Array<number>(w);
  for (let x = 0; x < w; x++) {
    let best = -Infinity, bp = peaks[0];
    for (const p of peaks) { const v = p.hgt - Math.abs(x - p.x) * (x < p.x ? p.sl : p.sr); if (v > best) { best = v; bp = p; } }
    const top = Math.max(Math.round(floor + (nz(x / 41 + 9.1, 3.3) - 0.5) * 2 * roll), Math.round(best + (nz(x / 6, 0.5) - 0.5) * jag));
    tops[x] = top;
    const ty = h - top, peakY = h - bp.hgt;
    for (let y = Math.max(0, ty); y < h; y++) {
      // the lit face leans right as it comes down; noise bends the edge into ridges
      const isLit = x - bp.x + (nz(x / 13, y / 19) - 0.5) * 14 < (y - peakY) * 0.3;
      let c: Color = isLit ? lit : shade;
      if (capDepth && !bp.foot && y < peakY + capDepth + ZIG[x % ZIG.length] - Math.abs(x - bp.x) * 0.12) c = isLit ? cap : capShade;
      if (rim && y === ty) c = rim;
      px.set(x, y, c);
    }
  }
  if (rim) for (let x = 1; x < w; x++) { // close the rim on steep steps
    const a = h - tops[x - 1], b = h - tops[x];
    if (Math.abs(a - b) > 1) for (let y = Math.min(a, b); y <= Math.max(a, b); y++) px.set(a < b ? x - 1 : x, y, rim);
  }
  return tops;
}

interface MistOptions { from?: number; to?: number; steps?: number; seed?: number }
/**
 * The mist. Rows higher than `from` (counted from the bottom) stay whole; by `to` nothing is left.
 * The edge is wavy and stepped, so it reads as pixel fog and not as a gradient.
 */
export function mist(px: Px, { from = 84, to = 30, steps = 6, seed = 1 }: MistOptions): void {
  const nz = noise2(seed + 77);
  for (let y = 0; y < px.h; y++) for (let x = 0; x < px.w; x++) {
    const i = y * px.w + x, c = px.d[i];
    if (!c) continue;
    const up = px.h - 1 - y + (nz(x / 22, y / 7) - 0.5) * 12;
    const t = (up - to) / (from - to);
    if (t >= 1) continue;
    if (t <= 0) { px.d[i] = null; continue; }
    const a = Math.round((Math.ceil(t * steps) / steps) * 255);
    px.d[i] = a >= 255 ? c.slice(0, 7) : c.slice(0, 7) + a.toString(16).padStart(2, '0');
  }
}

