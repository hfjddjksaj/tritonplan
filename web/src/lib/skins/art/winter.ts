// Winter: a cabin with a lit window among snow-laden pines, a snowman, snow in the air, blue mountains far off.
import { BACKDROP_H } from '../look';
import { Px, rng, mound, type Dice } from './px';
import {
  STRIP_H, T, boxOf, clampI, contour, cut, fillBelow, framed, ground, hillLine, mist, mountains, one, shed, smoke, soft, spots, sway,
  terrain, type Piece,
} from './kit';
import type { Critter, Part, ParticleSet, SkinArt, Strip } from './types';

const SNOWMAN = [
  '...KKK....', '...KKK....', '..KKKKK...', '...wwb....', '..wkwkb...', '..wwooo...', '..wwwbb...',
  '.rrrrrr...', 's.wwwbRs..', '.swwwwbs..', '.wwkwwbb..', '.wwwwwbb..', '.wwkwwbb..', '..wwwbb...',
];
const SNOWMAN_PAL = { K: '#2B2F3A', w: '#FBFDFF', b: '#C6D6EC', k: '#2B2F3A', o: '#F08A2C', r: '#D9483B', R: '#A8322E', s: '#6B4A3A' };
const SNOW = ['#FFFFFF', '#EEF4FB', '#CADAEF'];
const PINE_GREENS = ['#346A5F', '#44897A', '#63AC92'];
const PINE_SNOW = ['#D5E2F2', '#F4F8FD', '#FEFEFF'];
const BARKS = ['#8A6248', '#6B4A3A'];
interface PineSize { tiers: number; tierH: number; baseHalf: number; trunkH: number }
const pineSize = (s: number): PineSize => (s > 0.62 ? { tiers: 5, tierH: 9, baseHalf: 10, trunkH: 4 } : s > 0.26 ? { tiers: 4, tierH: 8, baseHalf: 8, trunkH: 3 } : { tiers: 3, tierH: 6, baseHalf: 5, trunkH: 2 });

interface PineOptions extends Partial<PineSize> { shrink?: number; greens?: string[]; snow?: string[] }
/** A snow-laden conifer, tiers `from` up to `to` (0 is the lowest, and brings the trunk with it). */
function pineInto(px: Px, cx: number, baseY: number, { tiers = 4, tierH = 8, baseHalf = 9, shrink = 2, greens = PINE_GREENS, snow = PINE_SNOW, trunkH = 3 }: PineOptions, from = 0, to = tiers): void {
  if (from === 0) for (let i = 0; i < trunkH; i++) { px.set(cx - 1, baseY - i, BARKS[0]); px.set(cx, baseY - i, BARKS[1]); }
  let yb = baseY - trunkH;
  for (let t = 0; t < tiers; t++) {
    const half = Math.max(2, baseHalf - t * shrink);
    const h = Math.max(4, tierH - (t > 1 ? 1 : 0));
    const yt = yb - h + 1;
    if (t >= from && t < to) {
      for (let y = yt; y <= yb; y++) {
        const hw = Math.max(0, Math.round((half * (y - yt + 1)) / h));
        for (let x = cx - hw; x <= cx + hw; x++) {
          const rel = (x - cx) / (hw || 1);
          px.set(x, y, y === yb ? greens[0] : rel < -0.3 ? greens[2] : rel > 0.38 ? greens[0] : greens[1]);
        }
      }
      for (let x = cx - half + 1; x <= cx + half - 1; x += 2) px.set(x, yb + 1, greens[0]);
      if (snow) for (let y = yt; y <= yt + Math.ceil(h * 0.6); y++) {
        const hw = Math.max(0, Math.round((half * (y - yt + 1)) / h));
        px.set(cx - hw, y, snow[1]);
        if (hw > 1) px.set(cx - hw + 1, y, y % 2 ? snow[2] : snow[1]);
        if (hw > 3 && y > yt + 1) px.set(cx - hw + 2, y, snow[2]);
        if (y <= yt + 2 && hw > 0) px.set(cx + hw, y, snow[0]);
      }
    }
    yb = yt + Math.floor(h * 0.4);
  }
  if (snow && to === tiers) { px.set(cx, yb - 3, snow[2]); px.set(cx, yb - 2, snow[2]); px.set(cx - 1, yb - 2, snow[1]); }
}
/** The upper tiers of a pine as a piece of their own, so they can lean in the wind. */
function pineTop(cx: number, baseY: number, size: PineSize): Piece {
  const c = new Px(size.baseHalf * 2 + 9, size.tiers * size.tierH + size.trunkH + 8);
  const lx = size.baseHalf + 4, ly = c.h - 3;
  pineInto(c, lx, ly, size, 1);
  return cut(c, cx - lx, baseY - ly, soft)!; // never empty: every size has a second tier
}

/** The cabin, its left wall at `cx0`, standing on `base`. Says where its smoke comes out. */
function cabin(px: Px, cx0: number, base: number): { chimney: [number, number] } {
  const cw = 32, wallH = 15;
  const logs = ['#6A452E', '#8C5E3D', '#A9774E'];
  for (let j = 0; j < wallH; j++) px.hline(cx0, base - j, cw, logs[j % 3]);
  for (let j = 0; j < wallH; j += 3) { px.set(cx0, base - j - 1, '#C99666'); px.set(cx0 + cw - 1, base - j - 1, '#5A3A27'); }
  px.rect(cx0 + 5, base - 10, 7, 11, '#4A3022');
  px.rect(cx0 + 6, base - 9, 5, 10, '#6B4630');
  px.vline(cx0 + 8, base - 9, 10, '#5A3A27');
  px.set(cx0 + 10, base - 4, '#F2C14E');
  const wx = cx0 + 17, wy = base - 11;
  px.rect(wx, wy, 9, 8, '#3E2A1F');
  px.rect(wx + 1, wy + 1, 7, 6, '#FFD970');
  px.rect(wx + 1, wy + 1, 3, 2, '#FFF3BF');
  px.rect(wx + 5, wy + 4, 3, 3, '#F5B547');
  px.vline(wx + 4, wy + 1, 6, '#3E2A1F'); px.hline(wx + 1, wy + 4, 7, '#3E2A1F');
  px.hline(wx - 1, wy + 8, 11, '#C99666');
  const roofBase = base - wallH;
  for (let j = 0; j < 11; j++) {
    const y = roofBase - j;
    const inset = Math.round(j * 1.45) - 3;
    const x0 = cx0 + inset, x1 = cx0 + cw - 1 - inset;
    if (x1 < x0) break;
    for (let x = x0; x <= x1; x++) {
      let c = j < 2 ? '#4B3B48' : j === 2 ? '#CADAEF' : SNOW[1];
      if (j >= 3 && x - x0 < 3) c = SNOW[0];
      if (j >= 3 && x1 - x < 2) c = SNOW[2];
      if (j >= 6 && (x + j) % 5 === 0) c = SNOW[0];
      px.set(x, y, c);
    }
  }
  px.hline(cx0 - 3, roofBase + 1, cw + 6, '#3A2C38');
  [[-2, 2], [3, 1], [13, 3], [20, 1], [27, 2], [cw + 1, 3]].forEach(([dx, n]) => {
    for (let i = 0; i < n; i++) px.set(cx0 + dx, roofBase + 2 + i, i === n - 1 ? '#CFE3F7' : '#E8F3FD');
  });
  px.rect(cx0 + 22, roofBase - 13, 5, 8, '#8E98AA');
  px.vline(cx0 + 26, roofBase - 13, 8, '#6C7689');
  px.set(cx0 + 23, roofBase - 10, '#6C7689'); px.set(cx0 + 24, roofBase - 7, '#A9B3C4');
  px.rect(cx0 + 21, roofBase - 15, 7, 2, SNOW[1]); px.hline(cx0 + 21, roofBase - 15, 4, SNOW[0]);
  return { chimney: [cx0 + 24, roofBase - 17] };
}

/** The colours of living things: they get the softer line. */
const VEG_WINTER = new Set([...PINE_GREENS, ...PINE_SNOW, ...BARKS]);
function winterStrip(w: number, seed: number): Strip {
  const h = STRIP_H;
  const r = rng(seed);
  const fg = new Px(w, h), parts: Part[] = [];
  const cabinX = Math.round(w * (0.64 + r() * 0.16));
  const hf = ground(w, r, { lo: 5, hi: 9, flats: [[cabinX - 6, cabinX + 38, 7]] });
  const gy = (x: number) => h - hf(clampI(x, 0, w - 1)) - 1;

  const pines: { x: number; s: number; behind: boolean; whole: boolean }[] = [];
  for (const gx of spots(r, Math.max(3, Math.round(w / 80)), 12, w - 12, 50)) {
    const n = 1 + Math.floor(r() * 3);
    for (let i = 0; i < n; i++) {
      const x = clampI(gx + (i - (n - 1) / 2) * (11 + r() * 8), 6, w - 7);
      const near = x > cabinX - 12 && x < cabinX + 44;
      pines.push({ x, s: r(), behind: near || r() < 0.45, whole: near });
    }
  }
  const tops: Piece[] = [];
  const drawPine = (p: (typeof pines)[number]) => {
    const size = pineSize(p.s);
    if (p.whole) { pineInto(fg, p.x, gy(p.x), size); return; } // beside the cabin: in one piece, so the roof can cover it
    pineInto(fg, p.x, gy(p.x), size, 0, 1);
    tops.push(pineTop(p.x, gy(p.x), size));
  };
  pines.filter((p) => p.behind).sort((a, b) => a.s - b.s).forEach(drawPine);
  const { chimney } = cabin(fg, cabinX, gy(cabinX + 16));
  pines.filter((p) => !p.behind).sort((a, b) => a.s - b.s).forEach(drawPine);

  terrain(fg, hf, { top: SNOW, body: ['#8FA8CE', '#A8BDDC', '#C3D3EA'], seed: seed + 21, topDepth: 4 });
  const drift = (x: number, rad: number) => mound(fg, [[x, gy(x) + 1, rad], [x + rad + 1, gy(x + rad + 1) + 1, Math.max(2, rad - 1)]], ['#CADAEF', '#EEF4FB', '#FFFFFF'], { seed: seed + x, noise: 0.05, rim: false });
  drift(cabinX - 5, 4); drift(cabinX + 31, 3);
  for (const x of spots(r, Math.round(w / 90), 8, w - 12, 30, [[cabinX - 12, cabinX + 44]])) drift(x, 2 + Math.floor(r() * 3));

  const [sx] = spots(r, 1, 16, w - 20, 0, [[cabinX - 14, cabinX + 46], ...pines.map((p): [number, number] => [p.x - 13, p.x + 4])]);
  if (sx != null) fg.sprite(SNOWMAN, SNOWMAN_PAL, sx, gy(sx + 4) - 13, { flip: r() < 0.5 });

  fg.outline((c) => (VEG_WINTER.has(c) ? soft(c) : contour(c)));

  for (const t of tops) {
    sway(parts, t, r, { top: 1, dur: T(3 + r() * 2) });
    // now and then a clump of snow slides off
    if (r() < 0.55) shed(parts, r, { x0: t.x + 3, x1: t.x + t.px.w - 4, y0: t.y + t.px.h * 0.5, y1: t.y + t.px.h - 2, ground: gy, n: 1, make: (q) => one(q() < 0.5 ? ['a'] : ['aa'], { a: '#C3D3EA' }), period: [12, 22] });
  }
  smoke(parts, chimney[0], chimney[1]);
  const probe = new Px(w, h); cabin(probe, cabinX, gy(cabinX + 16));
  const cb = probe.bbox();
  return { px: fg, landmark: cabinX + 16, box: boxOf(w, h, cb.x0 - 1, cb.y0 - 1, cb.x1 + 1, cb.y1 + 1), parts };
}

/* ------------------------------------------------------------- far scenery */
interface PinesOptions {
  gap?: [number, number]; size?: [number, number]; cols: [string, string]; dust?: string; from?: number; to?: number;
  clearing?: number; open?: [number, number];
}
/** Conifers standing on a line, as two-tone silhouettes. */
function pines(px: Px, top: number[], r: Dice, { gap = [5, 10], size = [9, 17], cols, dust, from = 0, to = px.w, clearing = 0, open = [18, 46] }: PinesOptions): void {
  for (let x = from + Math.floor(r() * gap[1]); x < to; x += r() < clearing ? open[0] + Math.floor(r() * (open[1] - open[0])) : gap[0] + Math.floor(r() * (gap[1] - gap[0] + 1))) {
    const s = size[0] + Math.floor(r() * (size[1] - size[0] + 1));
    const base = px.h - top[clampI(x, 0, px.w - 1)];
    const hw = Math.max(2, Math.round(s * 0.3));
    for (let dy = 0; dy < s; dy++) {
      const tier = Math.floor((dy * 3) / s);                       // three skirts
      const within = (dy - (tier * s) / 3) / (s / 3);
      const half = Math.round(((tier + 0.35 + within * 0.65) / 3) * hw);
      const y = base - s + dy;
      for (let dx = -half; dx <= half; dx++) px.set(x + dx, y, dust && dx < -half * 0.25 && within < 0.7 ? dust : dx > half * 0.4 ? cols[1] : cols[0]);
    }
    px.set(x, base, cols[1]);
  }
}

function winterBack(w: number, seed: number): Px {
  const r = rng(seed * 31 + 5);
  const px = new Px(w, BACKDROP_H);
  mountains(px, r, { n: Math.max(3, Math.round(w / 92)), minH: 132, maxH: 190, floor: 108, roll: 10, lit: '#D8E2F0', shade: '#C7D4E8', rim: '#A9BCD9', cap: '#FCFDFF', capShade: '#E7EEF7', capDepth: 17 });
  mountains(px, r, { n: Math.max(2, Math.round(w / 128)), minH: 102, maxH: 136, floor: 88, roll: 9, lit: '#C0CEE4', shade: '#AEBFDA', rim: '#93A8CC', cap: '#F7FAFD', capShade: '#DDE7F3', capDepth: 9 });
  // a far wood, small and close-set, then a nearer slope with taller trees standing in twos and threes
  const far = hillLine(w, r, { base: 82, amp: 7, wave: 90 });
  pines(px, far, r, { gap: [3, 6], size: [6, 11], cols: ['#B4C9D4', '#A2BAC8'], dust: '#E4EDF3', clearing: 0.16, open: [14, 40] });
  fillBelow(px, far, (x, y, d) => (d < 2 ? '#E8EFF6' : '#D3E0EB'));
  const top = hillLine(w, r, { base: 68, amp: 9, wave: 58 });
  pines(px, top, r, { gap: [5, 9], size: [12, 22], cols: ['#9DB8C5', '#86A6B7'], dust: '#DCE8F0', clearing: 0.42, open: [22, 64] });
  fillBelow(px, top, (x, y, d) => (d < 2 ? '#E3ECF4' : d < 5 ? '#C9D9E6' : '#B7CBDB'));
  mist(px, { from: 86, to: 30, seed });
  return px;
}

/* --------------------------------------------------- particles and creature */
const particles: ParticleSet = {
  speed: [28, 46],
  items: [
    [50, (r) => one(['a'], { a: r() < 0.5 ? '#8FA8D2' : '#A6BBDD' }), 'fall'],
    [26, () => one(['.a.', 'aba', '.a.'], { a: '#A6BBDD', b: '#7C97C8' }), 'fall'],
    [16, () => one(['a.a.a', '.aaa.', 'aabaa', '.aaa.', 'a.a.a'], { a: '#A9BEDF', b: '#7C97C8' }), 'fall'],
    [8, () => one(['...a...', '.a.a.a.', '..aaa..', 'aaabaaa', '..aaa..', '.a.a.a.', '...a...'], { a: '#9DB4DA', b: '#7C97C8' }), 'fall'],
  ],
};
const critter: Critter = { px: framed(SNOWMAN, SNOWMAN_PAL), faces: 1 };

export const art: SkinArt = { stripH: STRIP_H, strip: winterStrip, backdrop: winterBack, particles, critter };
