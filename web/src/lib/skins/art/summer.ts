// Summer: a palm over a sandcastle at the water's edge, a low sun, a sail on the bay, islands far off.
import { BACKDROP_H } from '../look';
import { Px, rng, mound, type Dice } from './px';
import {
  STRIP_H, T, boxOf, clampI, cloud, contour, cut, flipped, framed, heightFn, mist, one, soft, spots, sway, terrain,
} from './kit';
import { ITEMS, clawd } from './clawd';
import type { Critter, Part, ParticleSet, SkinArt, Strip } from './types';

const FROND = ['#2F8044', '#49A246', '#7CCB5A', '#B4E57E'];
/** A palm rooted at (x, pb), leaning left (dir 1) or right (-1); its fronds are a piece of their own. */
export function palm(px: Px, parts: Part[], r: Dice, x: number, pb: number, dir: 1 | -1, trunkH: number): void {
  const tr = ['#8E6740', '#B88A5A', '#D6AE7C'];
  let crownX = x, crownY = pb;
  for (let i = 0; i < trunkH; i++) {
    const t = i / (trunkH - 1);
    const tx = x - dir * Math.sin(t * 1.25) * (trunkH * 0.29);
    const y = pb - i;
    const wd = i < 3 ? 5 : i > trunkH - 8 ? 3 : 4;
    const x0 = Math.round(tx - wd / 2);
    for (let k = 0; k < wd; k++) px.set(x0 + k, y, i % 4 === 3 ? tr[0] : k === 0 ? tr[2] : k === wd - 1 ? tr[0] : tr[1]);
    crownX = Math.round(tx); crownY = y;
  }
  const k = trunkH / 38;
  const c = new Px(70, 56), lx = 35, ly = 24;
  const frond = (ang: number, len: number, droop: number) => {
    let fx = lx, fy = ly;
    len = Math.round(len * k);
    for (let i = 0; i < len; i++) {
      const t = i / len;
      const a = ang + droop * t * t;
      fx += Math.cos(a); fy += Math.sin(a);
      const X = Math.round(fx), Y = Math.round(fy);
      c.set(X, Y - 1, FROND[3]); c.set(X, Y, FROND[2]); c.set(X, Y + 1, FROND[1]);
      const leaf = i % 2 === 0 ? 2 + Math.round(3 * Math.sin(Math.PI * t)) : 1;
      for (let q = 2; q < 2 + leaf; q++) c.set(X, Y + q, q === 1 + leaf ? FROND[0] : FROND[1]);
    }
  };
  frond(Math.PI * 1.08, 21, -0.9); frond(-Math.PI * 0.08, 20, 1.0);
  frond(Math.PI * 1.3, 17, -1.5); frond(-Math.PI * 0.3, 16, 1.6);
  frond(Math.PI * 0.9, 16, -1.5); frond(Math.PI * 0.1, 15, 1.5);
  frond(-Math.PI * 0.52, 9, 0.2);
  c.disc(lx - 1, ly + 3, 2.1, '#6B4A3A'); c.disc(lx + 3, ly + 4, 2.1, '#8E6740'); c.set(lx - 2, ly + 2, '#A9805A');
  sway(parts, cut(c, crownX - lx, crownY - ly, soft)!, r, { top: trunkH > 30 ? 2 : 1, dur: T(2.8 + r() * 1.6) });
}
export function sandcastle(px: Px, x0: number, sb: number): void {
  const sand = ['#C79F58', '#E0BE78', '#F2D896', '#FBE9B7'];
  px.rect(x0 + 1, sb - 5, 22, 6, sand[1]); px.hline(x0 + 1, sb - 5, 22, sand[2]); px.vline(x0 + 22, sb - 5, 6, sand[0]);
  const tower = (x: number, wd: number, hgt: number) => {
    px.rect(x, sb - hgt, wd, hgt + 1, sand[1]); px.vline(x, sb - hgt, hgt + 1, sand[2]); px.vline(x + wd - 1, sb - hgt, hgt + 1, sand[0]);
    for (let q = 0; q < wd; q += 2) px.set(x + q, sb - hgt - 1, sand[2]);
    px.set(x + Math.floor(wd / 2), sb - hgt + 3, '#8E6740');
  };
  tower(x0, 5, 10); tower(x0 + 19, 5, 10); tower(x0 + 8, 7, 14);
  px.rect(x0 + 10, sb - 3, 3, 4, '#8E6740'); px.set(x0 + 11, sb - 4, '#8E6740');
  px.vline(x0 + 11, sb - 22, 7, '#6B4A3A'); px.rect(x0 + 12, sb - 22, 4, 3, '#E8504A'); px.set(x0 + 15, sb - 21, '#F58A7A');
}
export function umbrella(px: Px, x: number, base: number): void {
  px.vline(x, base - 16, 17, '#8A6248');
  for (let dy = 0; dy < 7; dy++) {
    const half = Math.round(Math.sqrt(1 - ((6 - dy) / 7) ** 2) * 10);
    for (let dx = -half; dx <= half; dx++) {
      const stripe = Math.floor((dx + 10) / 3.5) % 2;
      px.set(x + dx, base - 23 + dy, stripe ? (dy < 2 ? '#F58A7A' : '#E8504A') : (dy < 2 ? '#FFFFFF' : '#F1EADC'));
    }
  }
  px.set(x, base - 24, '#E8504A');
  for (let i = 0; i < 11; i++) { px.set(x + 4 + i, base, i % 4 < 2 ? '#5BB7D8' : '#E9F6FB'); px.set(x + 4 + i, base - 1, i % 4 < 2 ? '#7FD0E8' : '#FFFFFF'); }
}
const SAND_SET = new Set(['#FBE9B7', '#F2D896', '#E3C27A', '#D4B26C', '#E8CC8A', '#F5E2AC', '#C79F58', '#E0BE78']);
export const BOAT = ['....m....', '...wm....', '..wwmW...', '.wwwmWW..', 'wwwwmWWW.', '....m....', 'hhhhhhhhh', '.HHHHHHH.'];
export const BOAT_PAL = { m: '#6B4A3A', w: '#FFFFFF', W: '#DCE7F2', h: '#E0574A', H: '#A8322E' };
export const CRAB = ['rr.....rr', 'r.r...r.r', '..rk.kr..', '.rrrrrrr.', 'rrRRRRRrr', '.rrrrrrr.', 'r.r...r.r'];
export const CRAB_PAL = { r: '#E0574A', R: '#F58A7A', k: '#2B2F3A' };
const SHELLS: [string[], Record<string, string>][] = [
  [['..o..', 'ooOoo', '.oOo.', '.o.o.'], { o: '#F08A5C', O: '#F9B48E' }],
  [['.pp.', 'pPpp', 'pppp'], { p: '#F7C9D6', P: '#FFFFFF' }],
];
function summerStrip(w: number, seed: number): Strip {
  const h = STRIP_H;
  const r = rng(seed);
  const fg = new Px(w, h), parts: Part[] = [];
  const shore = Math.round(w * (0.27 + r() * 0.1));
  const pts: [number, number][] = [[0, 3], [shore - 4, 3], [shore + 9, 6]];
  for (let x = shore + 34 + r() * 30; x < w - 10; x += 36 + r() * 40) pts.push([Math.round(x), 6 + Math.floor(r() * 5)]);
  pts.push([w, 7 + Math.floor(r() * 3)]);
  const hf = heightFn(pts, 1);
  const gy = (x: number) => h - hf(clampI(x, 0, w - 1)) - 1;
  const palmX = Math.round(w * (0.72 + r() * 0.14));

  // sun, low over the water; its rays are a piece, so they can shimmer
  const sunX = Math.round(shore * (0.3 + r() * 0.4)), sunY = h - 7 - 25;
  mound(fg, [[sunX, sunY, 8]], ['#F2A93B', '#FFD34E', '#FFE88A', '#FFF6C9'], { seed: 2, noise: 0.03, rim: true });
  const rays = new Px(34, 34);
  for (let q = 0; q < 8; q++) {
    const a = (q * Math.PI) / 4;
    for (const d of [12, 13, 14]) rays.set(17 + Math.cos(a) * d - 0.5, 17 + Math.sin(a) * d - 0.5, d === 14 ? '#FFE08A' : '#FFC94A');
  }
  parts.push({ type: 'blink', px: rays, x: sunX - 17, y: sunY - 17, dur: 2.4, delay: 0 });

  const [farPalm] = spots(r, 1, shore + 30, palmX - 70, 0);
  if (farPalm != null) palm(fg, parts, r, farPalm, gy(farPalm), -1, 27);
  const castleX = palmX - 44 - Math.floor(r() * 14);
  sandcastle(fg, castleX, gy(castleX + 11));
  palm(fg, parts, r, palmX, gy(palmX), 1, 38);
  const fronds = parts.at(-1)!;
  const used: [number, number][] = [[castleX - 6, palmX + 8], ...(farPalm != null ? [[farPalm - 8, farPalm + 8] as [number, number]] : [])];
  const [ux] = spots(r, 1, shore + 22, w - 26, 0, used.map(([a, b]): [number, number] => [a - 14, b + 4]));
  if (ux != null) { umbrella(fg, ux, gy(ux)); used.push([ux - 12, ux + 18]); }

  terrain(fg, hf, { top: ['#FBE9B7', '#F2D896', '#E3C27A'], body: ['#D4B26C', '#E8CC8A', '#F5E2AC'], seed: seed + 17, grain: 1.9 });

  // water: seven rows, a ragged shoreline, foam on top
  for (let j = 0; j < 7; j++) {
    const y = h - 1 - j;
    const x1 = shore + 3 - j - (j === 6 ? Math.floor(r() * 2) : 0);
    for (let x = 0; x <= x1; x++) {
      let c = j < 2 ? '#2F8FC2' : j < 5 ? '#49B3DA' : '#7FD0E8';
      if (j === 6) c = (x + 1) % 7 < 3 ? '#FFFFFF' : '#BDE8F5';
      if (j === 3 && (x % 9 === 2 || x % 9 === 3)) c = '#A9E0F2';
      if (j === 1 && x % 11 === 5) c = '#49B3DA';
      fg.set(x, y, c);
    }
  }
  [[shore + 4, h - 7], [shore + 5, h - 8], [shore + 7, h - 6]].forEach(([x, y]) => fg.set(x, y, '#FFFFFF'));
  const [boatX] = spots(r, 1, 10, shore - 24, 0, [[sunX - 16, sunX + 8]]);

  const shells = spots(r, Math.round(w / 70), shore + 14, w - 8, 22, used);
  const crabAt = shells.length > 2 ? shells.splice(Math.floor(r() * shells.length), 1)[0] : null;
  for (const x of shells) {
    const [rows, pal] = SHELLS[Math.floor(r() * SHELLS.length)];
    fg.sprite(rows, pal, x, gy(x + 2) - rows.length + 1);
  }
  fg.outline((c) => (SAND_SET.has(c.slice(0, 7).toUpperCase()) ? '#B48B4E' : contour(c)));

  if (boatX != null) { const b = one(BOAT, BOAT_PAL); parts.push({ type: 'bob', ...cut(r() < 0.5 ? flipped(b) : b, boatX, h - 14, contour)!, dur: 1.6, delay: T(-r() * 2) }); }
  if (crabAt != null) { r(); r(); } // the beach's own crab stood here; Clawd has its place now (the dice stay as they were)
  for (const x of spots(r, 3, 6, shore - 8, 16)) parts.push({ type: 'blink', px: one(['a.a', '.a.'], { a: '#FFFFFF' }), x, y: h - 5 + Math.floor(r() * 3), dur: T(1.6 + r() * 1.6), delay: T(-r() * 3) });
  clawd(fg, parts, seed, { gy, item: ITEMS.cone, from: shore + 8 });
  return { px: fg, landmark: palmX - 16, box: boxOf(w, h, Math.min(fronds.x, palmX - 3), fronds.y, Math.max(fronds.x + fronds.px.w - 1, palmX + 3), gy(palmX)), parts };
}

/* ------------------------------------------------------------- far scenery */
const LIGHTHOUSE = ['..gg..', '.gggg.', '.yyyy.', '.gggg.', '..ww..', '..rr..', '..rr..', '..ww..', '.wwww.', '.rrrr.', '.rrrr.', '.wwww.', '.wwww.'];
const LIGHT_PAL = { g: '#C3CFDC', y: '#FAE7A6', w: '#F8F5F0', r: '#EFB1A8' };
const FAR_BOAT = ['..w..', '.ww..', 'www..', 'wwww.', '..m..', 'hhhhh'];
function islet(px: Px, r: Dice, cx: number, sea: number, wd: number, hgt: number, cols: string[]): void {
  for (let dx = -wd; dx <= wd; dx++) {
    const t = dx / wd;
    const top = Math.round(hgt * Math.pow(Math.max(0, 1 - t * t), 0.7) + (r() < 0.3 ? 1 : 0));
    for (let i = 0; i < top; i++) px.set(cx + dx, sea - i, i >= top - 2 ? cols[0] : t > 0.25 ? cols[2] : cols[1]);
  }
}
function farPalm(px: Px, x: number, base: number, s: number, col: string): void {
  for (let i = 0; i < s; i++) px.set(x + Math.round(Math.sin(i / s) * 2), base - i, col);
  const tx = x + Math.round(Math.sin(1) * 2), ty = base - s;
  for (const [dx, dy] of [[-1, 0], [-2, 0], [-3, 1], [-4, 2], [1, 0], [2, 0], [3, 1], [4, 2], [-1, -1], [-2, -2], [1, -1], [2, -2], [0, -1], [-3, -2], [3, -2]]) px.set(tx + dx, ty + dy, col);
}
function summerBack(w: number, seed: number): Px {
  const h = BACKDROP_H;
  const r = rng(seed * 31 + 13);
  const px = new Px(w, h);
  const sea = h - 92; // the horizon row
  // a bank of cumulus standing on the horizon
  for (let x = -10 + r() * 30; x < w + 20; x += 70 + r() * 80) {
    const wd = 46 + r() * 50, lift = 4 + r() * 8;
    cloud(px, x, sea - lift, wd, ['#FBFCFE', '#EDF3FA', '#DCE8F4'], r);
    cloud(px, x + wd * 0.18, sea - lift - wd * 0.17, wd * 0.62, ['#FBFCFE', '#EDF3FA', '#DCE8F4'], r);
    if (r() < 0.6) cloud(px, x - wd * 0.1, sea - lift - wd * 0.3, wd * 0.34, ['#FBFCFE', '#EDF3FA', '#DCE8F4'], r);
  }
  for (const cx of [w * (0.08 + r() * 0.2), w * (0.5 + r() * 0.3)]) cloud(px, cx, sea - 62 - r() * 26, 22 + r() * 16, ['#F8FAFD', '#EAF1F9', '#DCE7F3'], r);
  // far water
  for (let y = sea; y < h; y++) for (let x = 0; x < w; x++) {
    const d = y - sea;
    let c = d === 0 ? '#A9D6E6' : d < 3 ? '#BFE2EE' : d < 16 ? '#CDE9F2' : '#D9EFF6';
    if (d > 1 && (x * 7 + d * 13) % 37 < (d < 10 ? 5 : 9) && d % 3 === 0) c = '#EAF7FB';
    px.set(x, y, c);
  }
  // islands, a lighthouse, sails
  const isles: number[] = [];
  for (let x = w * 0.08 + r() * 40; x < w - 30; x += 120 + r() * 110) isles.push(Math.round(x));
  isles.forEach((cx, i) => {
    const wd = 20 + Math.floor(r() * 22), hgt = 7 + Math.floor(r() * 8);
    islet(px, r, cx, sea, wd, hgt, ['#C9E5CF', '#B3D8BF', '#A2CDB2']);
    for (let k = 0; k < 2 + Math.floor(r() * 3); k++) farPalm(px, cx - wd * 0.6 + r() * wd * 1.1, sea - hgt * 0.55, 6 + Math.floor(r() * 4), '#93C0A6');
    if (i === Math.floor(isles.length / 2)) px.sprite(LIGHTHOUSE, LIGHT_PAL, cx + Math.round(wd * 0.35), sea - hgt * 0.5 - 13);
  });
  for (let x = 30 + r() * 60; x < w - 20; x += 90 + r() * 130) {
    if (isles.some((c) => Math.abs(c - x) < 34)) continue;
    px.sprite(FAR_BOAT, { w: '#FFFFFF', m: '#B8C7D6', h: '#E9B7AE' }, Math.round(x), sea - 4 + Math.floor(r() * 5), { flip: r() < 0.5 });
  }
  mist(px, { from: 80, to: 30, seed });
  return px;
}

/* --------------------------------------------------- particles and creature */
const particles: ParticleSet = {
  speed: [20, 30],
  items: [
    [38, (r) => one(['a'], { a: r() < 0.6 ? '#FFD34E' : '#8FC8E8' }), 'twinkle'],
    [30, () => one(['.a.', 'aba', '.a.'], { a: '#FFD34E', b: '#FFF1B0' }), 'twinkle'],
    [18, () => one(['aa.aa.', '..a..a'], { a: '#7FC8E0' }), 'still'],
    [14, (r) => (r() < 0.5 ? one(['w...w', '.w.w.', '..w..'], { w: '#8FA3BA' }) : one(['w..w', '.ww.'], { w: '#A9B8CB' })), 'still'],
  ],
};
const critter: Critter = { px: framed(CRAB, CRAB_PAL), faces: 1 };

export const art: SkinArt = { stripH: STRIP_H, strip: summerStrip, backdrop: summerBack, particles, critter };
