// Tiny pixel-art toolkit: a canvas of colour strings, seeded dice, noise and shading.
// Colours are '#rrggbb' or '#rrggbbaa'. null = transparent.
//
// The skins are pictures of a seed: golden.test.ts pins every pixel, so a changed expression or one more roll of
// the dice anywhere in here, in kit.ts or in a skin's file is a different picture.

/** What a pixel can be set to; setting nothing leaves the pixel as it was. */
export type Color = string | null | undefined;
type Paint = Color | ((x: number, y: number) => Color);
/** Seeded dice: each call is the next number in [0, 1). */
export type Dice = () => number;
type Triple = [number, number, number];

export function rng(seed: number): () => number {
  let a = seed | 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function hexToRgb(h: string): Triple {
  const s = h.replace('#', '');
  return [parseInt(s.slice(0, 2), 16), parseInt(s.slice(2, 4), 16), parseInt(s.slice(4, 6), 16)];
}
export function rgbToHex(r: number, g: number, b: number): string {
  const c = (v: number) => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, '0');
  return `#${c(r)}${c(g)}${c(b)}`;
}
export function rgbToHsl(r: number, g: number, b: number): Triple {
  r /= 255; g /= 255; b /= 255;
  const max = Math.max(r, g, b), min = Math.min(r, g, b);
  let h = 0, s = 0;
  const l = (max + min) / 2;
  if (max !== min) {
    const d = max - min;
    s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
    if (max === r) h = (g - b) / d + (g < b ? 6 : 0);
    else if (max === g) h = (b - r) / d + 2;
    else h = (r - g) / d + 4;
    h *= 60;
  }
  return [h, s, l];
}
export function hslToHex(h: number, s: number, l: number): string {
  h = ((h % 360) + 360) % 360;
  s = Math.max(0, Math.min(1, s));
  l = Math.max(0, Math.min(1, l));
  const c = (1 - Math.abs(2 * l - 1)) * s;
  const x = c * (1 - Math.abs(((h / 60) % 2) - 1));
  const m = l - c / 2;
  let r = 0, g = 0, b = 0;
  if (h < 60) [r, g, b] = [c, x, 0];
  else if (h < 120) [r, g, b] = [x, c, 0];
  else if (h < 180) [r, g, b] = [0, c, x];
  else if (h < 240) [r, g, b] = [0, x, c];
  else if (h < 300) [r, g, b] = [x, 0, c];
  else [r, g, b] = [c, 0, x];
  return rgbToHex((r + m) * 255, (g + m) * 255, (b + m) * 255);
}

/** Move a hue toward a target along the short way round. */
function hueToward(h: number, target: number, amt: number): number {
  let d = ((target - h + 540) % 360) - 180;
  return h + d * amt;
}

/**
 * A pixel-art ramp around `hex`, dark → light. Darks drift toward blue-violet and gain
 * saturation; lights drift toward warm yellow and lose it — the classic hue-shifted ramp.
 */
export function ramp(hex: string, n = 4, { spread = 0.36, shift = 0.22 } = {}): string[] {
  const [h, s, l] = rgbToHsl(...hexToRgb(hex));
  const out: string[] = [];
  for (let i = 0; i < n; i++) {
    const t = n === 1 ? 0 : (i / (n - 1)) * 2 - 1; // -1 dark … +1 light
    const hh = t < 0 ? hueToward(h, 255, -t * shift) : hueToward(h, 52, t * shift);
    const ss = s * (t < 0 ? 1 + -t * 0.18 : 1 - t * 0.28);
    const ll = l + t * spread * (t < 0 ? Math.min(l, 0.5) / 0.5 : Math.min(1 - l, 0.5) / 0.5);
    out.push(hslToHex(hh, ss, ll));
  }
  return out;
}

/** Smooth value noise in 2D, 0..1. */
export function noise2(seed: number): (x: number, y: number) => number {
  const r = rng(seed);
  const table = new Float32Array(4096);
  for (let i = 0; i < 4096; i++) table[i] = r();
  const at = (x: number, y: number) => table[((x * 73856093) ^ (y * 19349663)) & 4095];
  return (x: number, y: number) => {
    const xi = Math.floor(x), yi = Math.floor(y);
    const xf = x - xi, yf = y - yi;
    const u = xf * xf * (3 - 2 * xf), v = yf * yf * (3 - 2 * yf);
    const a = at(xi, yi), b = at(xi + 1, yi), c = at(xi, yi + 1), d = at(xi + 1, yi + 1);
    return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
  };
}

export class Px {
  w: number;
  h: number;
  d: (string | null)[];
  constructor(w: number, h: number) {
    this.w = w;
    this.h = h;
    this.d = new Array(w * h).fill(null);
  }
  in(x: number, y: number): boolean { return x >= 0 && y >= 0 && x < this.w && y < this.h; }
  get(x: number, y: number): string | null { return this.in(x, y) ? this.d[y * this.w + x] : null; }
  set(x: number, y: number, c: Color): this {
    x = Math.round(x); y = Math.round(y);
    if (this.in(x, y) && c) this.d[y * this.w + x] = c;
    return this;
  }
  rect(x: number, y: number, w: number, h: number, c: Color): this {
    for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) this.set(x + i, y + j, c);
    return this;
  }
  hline(x: number, y: number, len: number, c: Color): this { return this.rect(x, y, len, 1, c); }
  vline(x: number, y: number, len: number, c: Color): this { return this.rect(x, y, 1, len, c); }
  line(x0: number, y0: number, x1: number, y1: number, c: Color): this {
    x0 = Math.round(x0); y0 = Math.round(y0); x1 = Math.round(x1); y1 = Math.round(y1);
    const dx = Math.abs(x1 - x0), dy = -Math.abs(y1 - y0);
    const sx = x0 < x1 ? 1 : -1, sy = y0 < y1 ? 1 : -1;
    let err = dx + dy;
    for (;;) {
      this.set(x0, y0, c);
      if (x0 === x1 && y0 === y1) break;
      const e2 = 2 * err;
      if (e2 >= dy) { err += dy; x0 += sx; }
      if (e2 <= dx) { err += dx; y0 += sy; }
    }
    return this;
  }
  disc(cx: number, cy: number, r: number, c: Paint): this {
    for (let y = Math.floor(cy - r); y <= Math.ceil(cy + r); y++)
      for (let x = Math.floor(cx - r); x <= Math.ceil(cx + r); x++)
        if ((x + 0.5 - cx) ** 2 + (y + 0.5 - cy) ** 2 <= r * r) this.set(x, y, typeof c === 'function' ? c(x, y) : c);
    return this;
  }
  ellipse(cx: number, cy: number, rx: number, ry: number, c: Paint): this {
    for (let y = Math.floor(cy - ry); y <= Math.ceil(cy + ry); y++)
      for (let x = Math.floor(cx - rx); x <= Math.ceil(cx + rx); x++)
        if (((x + 0.5 - cx) / rx) ** 2 + ((y + 0.5 - cy) / ry) ** 2 <= 1) this.set(x, y, typeof c === 'function' ? c(x, y) : c);
    return this;
  }
  /** Hand-typed sprite: rows of chars, '.' or ' ' transparent, others looked up in pal. */
  sprite(rows: string[], pal: Record<string, string>, x: number, y: number, { flip = false } = {}): this {
    rows.forEach((row, j) => {
      const chars = [...row];
      chars.forEach((ch, i) => {
        if (ch === '.' || ch === ' ') return;
        const c = pal[ch];
        if (!c) throw new Error(`sprite: no colour for "${ch}"`);
        this.set(x + (flip ? chars.length - 1 - i : i), y + j, c);
      });
    });
    return this;
  }
  blit(o: Px, x: number, y: number): this {
    for (let j = 0; j < o.h; j++) for (let i = 0; i < o.w; i++) { const c = o.get(i, j); if (c) this.set(x + i, y + j, c); }
    return this;
  }
  /** Paint `color` on every empty pixel that touches a filled one (4-neighbour, or 8 with diag). */
  outline(color: string | ((c: string) => string), { diag = false, only }: { diag?: boolean; only?: (c: string) => boolean } = {}): this {
    const add: [number, number, string][] = [];
    for (let y = 0; y < this.h; y++) for (let x = 0; x < this.w; x++) {
      if (this.get(x, y)) continue;
      const n = [[1, 0], [-1, 0], [0, 1], [0, -1], ...(diag ? [[1, 1], [-1, 1], [1, -1], [-1, -1]] : [])];
      for (const [dx, dy] of n) {
        const c = this.get(x + dx, y + dy);
        if (c && (!only || only(c))) { add.push([x, y, typeof color === 'function' ? color(c) : color]); break; }
      }
    }
    for (const [x, y, c] of add) this.set(x, y, c);
    return this;
  }
  /** The corners of what is drawn, both inclusive; x1 is -1 on an empty canvas. */
  bbox(): { x0: number; y0: number; x1: number; y1: number } {
    let x0 = this.w, y0 = this.h, x1 = -1, y1 = -1;
    for (let y = 0; y < this.h; y++) for (let x = 0; x < this.w; x++) if (this.get(x, y)) {
      if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y;
    }
    return { x0, y0, x1, y1 };
  }
  /** The picture as RGBA bytes, row by row, the way an ImageData holds it. No colour is 0,0,0,0. */
  rgba(): Uint8ClampedArray<ArrayBuffer> {
    const out = new Uint8ClampedArray(this.w * this.h * 4);
    this.d.forEach((c, i) => {
      if (!c) return;
      out[i * 4] = parseInt(c.slice(1, 3), 16); out[i * 4 + 1] = parseInt(c.slice(3, 5), 16); out[i * 4 + 2] = parseInt(c.slice(5, 7), 16);
      out[i * 4 + 3] = c.length > 7 ? parseInt(c.slice(7, 9), 16) : 255;
    });
    return out;
  }
}

interface MoundOptions { seed?: number; noise?: number; grain?: number; rim?: boolean; light?: Triple }
/**
 * A leafy / snowy mound shaded from a height field: each lobe is a dome, light comes from
 * the upper left, and the result is quantised onto `colors` (dark → light) with clumpy noise.
 */
export function mound(px: Px, lobes: Triple[], colors: string[], { seed = 1, noise = 0.18, grain = 2.6, rim = true, light = [-0.5, -0.68, 0.54] }: MoundOptions = {}): Px {
  const nz = noise2(seed);
  const L = Math.hypot(...light);
  const [lx, ly, lz] = light.map((v) => v / L);
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  for (const [cx, cy, r] of lobes) { x0 = Math.min(x0, cx - r); y0 = Math.min(y0, cy - r); x1 = Math.max(x1, cx + r); y1 = Math.max(y1, cy + r); }
  const inside = (x: number, y: number) => lobes.some(([cx, cy, r]) => (x + 0.5 - cx) ** 2 + (y + 0.5 - cy) ** 2 <= r * r);
  for (let y = Math.floor(y0); y <= Math.ceil(y1); y++) for (let x = Math.floor(x0); x <= Math.ceil(x1); x++) {
    let best = -1, bn: Triple | null = null;
    for (const [cx, cy, r] of lobes) {
      const dx = x + 0.5 - cx, dy = y + 0.5 - cy, d2 = dx * dx + dy * dy;
      if (d2 > r * r) continue;
      const hgt = Math.sqrt(r * r - d2);
      if (hgt > best) { best = hgt; bn = [dx / r, dy / r, hgt / r]; }
    }
    if (best < 0) continue;
    let i = bn![0] * lx + bn![1] * ly + bn![2] * lz; // -1..1
    i = i * 0.5 + 0.5 + (nz(x / grain, y / grain) - 0.5) * noise * 2;
    let idx = Math.floor(i * colors.length);
    idx = Math.max(0, Math.min(colors.length - 1, idx));
    if (rim && (!inside(x + 1, y) || !inside(x - 1, y) || !inside(x, y + 1) || !inside(x, y - 1))) idx = Math.max(0, Math.min(idx, 1) - 1);
    px.set(x, y, colors[idx]);
  }
  return px;
}
