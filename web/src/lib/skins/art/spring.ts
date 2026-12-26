// Spring: a cherry tree in blossom over tulips and daisies, a rabbit, orchards and a windmill far off.
import { BACKDROP_H } from '../look';
import { Px, rng, mound } from './px';
import {
  SAKURA, STRIP_H, T, bole, boxOf, clampI, cloud, contour, crown, cut, fillBelow, flipped, framed, grassBlades, ground, hillLine, mist,
  mountains, one, pick, roundTrees, soft, spots, terrain, vegOf, type HeightFn, type Piece,
} from './kit';
import { ITEMS, clawd } from './clawd';
import type { Critter, Part, ParticleSet, SkinArt, Strip } from './types';

export const BUNNY = ['..w..w.....', '..wp.wp....', '..wp.wp....', '..wwwww....', '.wkwwwww...', '.wwwwwwwww.', '..wwwwwwwwT', '..wwwwwwwwT', '..bb...bbw.'];
export const BUNNY_PAL = { w: '#FFFFFF', p: '#F7A8BE', k: '#2B2F3A', b: '#D9DEE8', T: '#EEF1F6' };

export const TULIP = ['.a.', 'aAa', 'aAa', '.g.', '.g.', 'gg.', '.g.'];
export const DAISY = ['.w.', 'wyw', '.w.', '.g.', '.g.'];
/** Where a flower stands, 't' for a tulip or 'd' for a daisy, and its two colours. */
type Flower = [x: number, kind: 't' | 'd', a: string, A: string];
function flowers(px: Px, hf: HeightFn, list: Flower[]): void {
  for (const [x, kind, a, A] of list) {
    const base = px.h - hf(x) - 1;
    if (kind === 't') px.sprite(TULIP, { a, A, g: '#3E8A45' }, x - 1, base - 6);
    else px.sprite(DAISY, { w: a, y: A, g: '#3E8A45' }, x - 1, base - 4);
  }
}

export const TULIP_COLS = [['#E8504A', '#F58A7A'], ['#F6C945', '#FFE89A'], ['#B27BE0', '#D5B0F2'], ['#F29DB7', '#FBD0DD']];
export const BUSH = ['#2F6B3C', '#3F8A48', '#63B552', '#9BD873'];
const VEG_SPRING = new Set([...vegOf(SAKURA), ...BUSH]);
function springStrip(w: number, seed: number): Strip {
  const h = STRIP_H;
  const r = rng(seed);
  const fg = new Px(w, h), parts: Part[] = [];
  const hf = ground(w, r, { lo: 5, hi: 10 });
  const gy = (x: number) => h - hf(clampI(x, 0, w - 1)) - 1;
  const treeX = Math.round(w * (0.66 + r() * 0.18));
  const others = spots(r, Math.max(1, Math.round(w / 190)), 34, w * 0.56, 96);
  const trees = others.map((x, i): [number, number, number] => [x, 0.68 + r() * 0.14, seed + 3 + i]);
  trees.push([treeX, 1, seed + 12]);
  for (const [x, s, sd] of trees) bole(fg, x, gy(x), s, sd, SAKURA);

  const trunks: [number, number][] = [[treeX - 7, treeX + 7], ...others.map((x): [number, number] => [x - 6, x + 6])];
  for (const x of spots(r, Math.round(w / 105), 14, w - 14, 58, trunks)) {
    mound(fg, [[x, gy(x) - 2, 6], [x + 7, gy(x + 7) - 1, 5], [x - 6, gy(x - 6), 4]], BUSH, { seed: seed + x, noise: 0.2, rim: false });
    [[-3, -5], [3, -6], [8, -3], [-7, -2]].forEach(([dx, dy]) => { if (r() < 0.75) fg.set(x + dx, gy(x) + dy, r() < 0.6 ? '#FFE27A' : '#FFFFFF'); });
  }

  terrain(fg, hf, { top: ['#9BD873', '#63B552', '#3E8A45'], body: ['#7A5238', '#9A6B4A', '#B58560'], seed: seed + 31 });
  grassBlades(fg, hf, ['#9BD873', '#63B552'], seed + 8, { density: 0.42, to: w });
  const list: Flower[] = []; // flowers come in small clumps with bare grass between
  for (const cx of spots(r, Math.round(w / 36), 6, w - 6, 18)) {
    const n = 1 + Math.floor(r() * 3);
    for (let i = 0; i < n; i++) {
      const x = clampI(cx + i * (5 + Math.floor(r() * 3)), 3, w - 4);
      if (r() < 0.5) { const [a, A] = TULIP_COLS[Math.floor(r() * TULIP_COLS.length)]; list.push([x, 't', a, A]); }
      else list.push([x, 'd', r() < 0.7 ? '#FFFFFF' : '#F7B9CF', '#F6C945']);
    }
  }
  flowers(fg, hf, list);
  const bunnies = spots(r, Math.max(1, Math.round(w / 260)), 20, w - 24, 80, trunks.map(([a, b]): [number, number] => [a - 12, b + 2]));
  fg.outline((c) => (VEG_SPRING.has(c) ? soft(c) : contour(c)));

  let mark: Piece | null = null;
  for (const [x, s, sd] of trees) { const p = crown(parts, x, gy(x), s, sd, gy, SAKURA); if (x === treeX) mark = p; }
  for (const bx of bunnies) { // each rabbit is its own piece: it hops now and then
    const b = one(BUNNY, BUNNY_PAL);
    parts.push({ type: 'hop', ...cut(r() < 0.5 ? flipped(b) : b, bx, gy(bx + 4) - 8, contour)!, dur: T(5 + r() * 5), delay: T(-r() * 8) });
  }
  clawd(fg, parts, seed, { gy, item: ITEMS.tulip });
  return { px: fg, landmark: treeX, box: boxOf(w, h, mark!.x, mark!.y, mark!.x + mark!.px.w - 1, gy(treeX)), parts };
}

/* ------------------------------------------------------------- far scenery */
const COTTAGE = ['.......c......', '.......c.rr...', '....rrrrrrrr..', '..rrrrrrrrrrrr', '.rrrrrrrrrrrrr', '..wwwwwwwwwww.', '..wbbwwwddwww.', '..wbbwwwddwww.', '..wwwwwwddwww.'];
const COTTAGE_PAL = { c: '#CDBBB0', r: '#E9A093', w: '#FAF4EA', b: '#BFD8EA', d: '#CFAE8C' };
const MILL = ['....b.....b....', '.....b...b.....', '......b.b......', '.......h.......', '......bwb......', '.....b.w.b.....', '....b.www.b....', '......www......', '......www......', '.....wwwww.....', '.....wwdww.....', '.....wwdww.....'];
const BLOSSOM_FAR = [['#FCE9EE', '#F7D5DF', '#EFC0CF'], ['#FBE3EA', '#F4CAD8', '#EBB4C7']];
const GREEN_FAR = [['#D3EBC6', '#BCDDAE', '#A8D09B'], ['#CBE6BE', '#B0D7A4', '#9BC990']];
function springBack(w: number, seed: number): Px {
  const h = BACKDROP_H;
  const r = rng(seed * 31 + 9);
  const px = new Px(w, h);
  for (const cx of [w * (0.1 + r() * 0.2), w * (0.42 + r() * 0.2), w * (0.74 + r() * 0.2)]) cloud(px, cx, h - 152 - r() * 30, 30 + r() * 26, ['#F6F9FD', '#E9F0F8', '#D9E5F2'], r);
  mountains(px, r, { n: Math.max(3, Math.round(w / 120)), minH: 116, maxH: 152, floor: 102, roll: 7, lit: '#D6EAE2', shade: '#C6DFD8', rim: '#AFCFC7', slope: [0.42, 0.8], jag: 2 });
  // an orchard hill: mostly green, the pink in drifts
  const mid = hillLine(w, r, { base: 96, amp: 11, wave: 86 });
  roundTrees(px, mid, r, { gap: [6, 13], size: [3, 5], clump: true, lift: 1, trunk: '#CDBFB2', pal: (q) => pick(q, q() < 0.32 ? BLOSSOM_FAR : GREEN_FAR) });
  fillBelow(px, mid, (x, y, d) => (d < 2 ? '#D3EBC6' : d < 14 ? '#C3E2B6' : '#B7DBAC'));
  const near = hillLine(w, r, { base: 72, amp: 10, wave: 58 });
  const cot = clampI(w * (0.16 + r() * 0.26), 20, w - 40), mill = clampI(w * (0.56 + r() * 0.3), 20, w - 30);
  px.sprite(COTTAGE, COTTAGE_PAL, cot, h - near[cot + 7] - 8);
  px.sprite(MILL, { b: '#C9B7A6', h: '#B5A392', w: '#F6EEE2', d: '#D2B694' }, mill, h - near[mill + 7] - 11);
  roundTrees(px, near, r, { gap: [16, 44], size: [4, 7], clump: true, lift: 2, trunk: '#C4B3A4', pal: (q) => pick(q, q() < 0.5 ? BLOSSOM_FAR : GREEN_FAR) });
  fillBelow(px, near, (x, y, d) => (d < 2 ? '#C5E5B4' : d < 9 ? '#B2DBA2' : '#A6D398'));
  mist(px, { from: 86, to: 30, seed });
  return px;
}

/* --------------------------------------------------- particles and creature */
const particles: ParticleSet = {
  speed: [20, 34],
  items: [
    [40, (r) => one(['a'], { a: r() < 0.5 ? '#F29DB7' : '#F7C3D4' }), 'fall'],
    [34, () => one(['ab', 'b.'], { a: '#F29DB7', b: '#F7C3D4' }), 'fall'],
    [18, () => one(['.ab', 'abb', 'b..'], { a: '#F7B9CF', b: '#F29DB7' }), 'fall'],
    [8, (r) => one(['y.y', 'yKy', 'o.o'], r() < 0.5 ? { y: '#F6C945', o: '#F08A2C', K: '#3A2C38' } : { y: '#8FC4F0', o: '#5B9BD8', K: '#3A2C38' }), 'still'],
  ],
};
const critter: Critter = { px: framed(BUNNY, BUNNY_PAL), faces: -1 };

export const art: SkinArt = { stripH: STRIP_H, strip: springStrip, backdrop: springBack, particles, critter };
