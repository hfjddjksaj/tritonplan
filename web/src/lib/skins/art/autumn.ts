// Autumn: a maple letting go of its leaves, pumpkins along a fence, mushrooms, a barn and hay bales far off.
import { BACKDROP_H } from '../look';
import { Px, rng, mound, ramp, type Dice } from './px';
import {
  MAPLE, STRIP_H, bole, boxOf, clampI, cloud, contour, crown, fillBelow, framed, grassBlades, ground, hillLine, mist, mountains, one, pick,
  roundTrees, soft, spots, terrain, vegOf, type HeightFn, type Piece,
} from './kit';
import { ITEMS, clawd } from './clawd';
import type { Critter, Part, ParticleSet, SkinArt, Strip } from './types';

export function pumpkin(px: Px, cx: number, baseY: number, rx: number, ry: number): void {
  const cols = ramp('#E8842C', 4, { spread: 0.3 });
  for (let y = -ry; y <= ry; y++) for (let x = -rx; x <= rx; x++) {
    if ((x / (rx + 0.35)) ** 2 + (y / (ry + 0.35)) ** 2 > 1) continue;
    const rib = Math.abs(x) % 3 === 2 || (x === 0 && rx > 3);
    let i = 2;
    if (x < -rx * 0.35 && y < 0) i = 3;
    if (x > rx * 0.45 || y > ry * 0.55) i = 1;
    if (rib) i = Math.max(0, i - 1);
    px.set(cx + x, baseY - ry + y, cols[i]);
  }
  px.set(cx, baseY - ry * 2 - 1, '#5E7A3A'); px.set(cx + 1, baseY - ry * 2 - 2, '#5E7A3A'); px.set(cx, baseY - ry * 2, '#4A6230');
}

export const MUSHROOM = ['..rrr..', '.rwrrr.', 'rrrrwrr', 'rwrrrrr', '.RRRRR.', '..ccc..', '..cCc..'];
export const MUSH_PAL = { r: '#D9483B', w: '#FFF3E4', R: '#9E2F2C', c: '#F3E3C8', C: '#D8C2A0' };

const LEAF = ['#8E3423', '#C24E2B', '#E87E36', '#F6B04E', '#FBD777'];
export function fence(px: Px, x0: number, len: number, gy: HeightFn): void {
  for (let x = x0; x <= x0 + len; x += 8) {
    px.rect(x, gy(x) - 8, 2, 9, '#8C5E3D'); px.vline(x, gy(x) - 8, 9, '#A9774E');
    px.set(x, gy(x) - 9, '#A9774E'); px.set(x + 1, gy(x) - 9, '#8C5E3D');
    if (x + 8 <= x0 + len) for (const [dy, c] of [[-7, '#A9774E'], [-6, '#6A452E'], [-3, '#A9774E'], [-2, '#6A452E']] as [number, string][]) px.line(x + 1, gy(x) + dy, x + 8, gy(x + 8) + dy, c);
  }
}
const VEG_AUTUMN = new Set([...vegOf(MAPLE), ...LEAF]);
function autumnStrip(w: number, seed: number): Strip {
  const h = STRIP_H;
  const r = rng(seed);
  const fg = new Px(w, h), parts: Part[] = [];
  const hf = ground(w, r, { lo: 5, hi: 10 });
  const gy = (x: number) => h - hf(clampI(x, 0, w - 1)) - 1;
  const treeX = Math.round(w * (0.68 + r() * 0.16));
  const others = spots(r, Math.max(1, Math.round(w / 210)), 36, w * 0.56, 100);

  const fences = spots(r, Math.max(1, Math.round(w / 200)), 8, w - 60, 100, [[treeX - 56, treeX + 10]]).map((x): [number, number] => [x, 24 + 8 * Math.floor(r() * 4)]);
  fences.forEach(([x, len]) => fence(fg, x, len, gy));
  const trees = others.map((x, i): [number, number, number] => [x, 0.68 + r() * 0.14, seed + 3 + i]);
  trees.push([treeX, 1, seed + 23]);
  for (const [x, s, sd] of trees) bole(fg, x, gy(x), s, sd, MAPLE);

  const trunks: [number, number][] = [[treeX - 7, treeX + 7], ...others.map((x): [number, number] => [x - 6, x + 6])];
  for (const x of spots(r, Math.round(w / 170), 16, w - 16, 80, trunks.map(([a, b]): [number, number] => [a - 6, b + 6]))) {
    mound(fg, [[x, gy(x), 6], [x + 8, gy(x + 8) + 1, 5], [x - 7, gy(x - 7) + 1, 4]], LEAF, { seed: seed + x, noise: 0.34, grain: 1.6, rim: false });
  }
  for (const [fx, len] of fences) { // pumpkins sit by the fences, in twos and threes
    let x = fx + len + 6 + Math.floor(r() * 6);
    const n = 1 + Math.floor(r() * 3);
    for (let i = 0; i < n; i++) { const big = r() < 0.55; pumpkin(fg, x, gy(x), big ? 6 : 4, big ? 4 : 3); x += (big ? 12 : 9) + Math.floor(r() * 3); }
  }
  for (const x of spots(r, Math.round(w / 110), 10, w - 12, 40, trunks)) {
    if (r() < 0.6) fg.sprite(MUSHROOM, MUSH_PAL, x, gy(x + 3) - 6);
    fg.sprite(['.rr.', 'rwrr', '.RR.', '.cc.'], MUSH_PAL, x + 8, gy(x + 9) - 3);
  }

  terrain(fg, hf, { top: ['#E2CF62', '#BFA94C', '#8E7C3A'], body: ['#7A5238', '#9A6B4A', '#B58560'], seed: seed + 44 });
  grassBlades(fg, hf, ['#E2CF62', '#BFA94C'], seed + 14, { density: 0.3, to: w });
  for (let i = 0; i < w / 9; i++) { const x = 4 + Math.floor(r() * (w - 8)); fg.set(x, gy(x), LEAF[1 + Math.floor(r() * 4)]); if (r() < 0.5) fg.set(x + 1, gy(x + 1), LEAF[2]); }

  fg.outline((c) => (VEG_AUTUMN.has(c) ? soft(c) : contour(c)));
  let mark: Piece | null = null;
  for (const [x, s, sd] of trees) { const p = crown(parts, x, gy(x), s, sd, gy, MAPLE); if (x === treeX) mark = p; }
  clawd(fg, parts, seed, { gy, item: ITEMS.leaf });
  return { px: fg, landmark: treeX, box: boxOf(w, h, mark!.x, mark!.y, mark!.x + mark!.px.w - 1, gy(treeX)), parts };
}

/* ------------------------------------------------------------- far scenery */
const BARN = ['......rrrr......', '....rrrrrrrr....', '..rrrrrrrrrrrr..', '.rrrrrrrrrrrrrr.', '.bbbbbbwwbbbbbb.', '.bbwwbbwwbbwwbb.', '.bbwwbbbbbbwwbb.', '.bbbbbddddbbbbb.', '.bbbbbdwwdbbbbb.', '.bbbbbddddbbbbb.'];
const BARN_PAL = { r: '#CDB3B4', b: '#EBB8AA', w: '#FAF3EA', d: '#DDA394' };
const SILO = ['.ss.', 'ssss', 'tttt', 'tttt', 'tTtt', 'tttt', 'tTtt', 'tttt', 'tttt', 'tttt', 'tttt', 'tttt'];
const BALE = ['.yyyy.', 'yYyyyy', 'yyYyyo', 'yyyyoo', '.yooo.'];
const AUTUMN_TOPS = [['#FBE7B5', '#F5D292', '#EBBE77'], ['#F9D6AE', '#F2BC8B', '#E8A572'], ['#F6C8B6', '#EDAD98', '#E1957F'], ['#F4EDB8', '#EADF96', '#DACD7C']];
function autumnBack(w: number, seed: number): Px {
  const h = BACKDROP_H;
  const r = rng(seed * 31 + 17);
  const px = new Px(w, h);
  for (const cx of [w * (0.12 + r() * 0.25), w * (0.6 + r() * 0.25)]) cloud(px, cx, h - 158 - r() * 24, 28 + r() * 24, ['#FAF7F5', '#F1EBEA', '#E6DDDE'], r);
  // a skein of geese
  { const gx = w * (0.3 + r() * 0.4), gy = h - 168 - r() * 12; for (let i = -3; i <= 3; i++) { const x = Math.round(gx + i * 7), y = Math.round(gy + Math.abs(i) * 3); px.set(x - 1, y - 1, '#B5AABB'); px.set(x, y, '#B5AABB'); px.set(x + 1, y - 1, '#B5AABB'); } }
  mountains(px, r, { n: Math.max(3, Math.round(w / 104)), minH: 118, maxH: 172, floor: 102, lit: '#E6DDE8', shade: '#D8CCDC', rim: '#BFB0C9', slope: [0.6, 1.05] });
  // a forest of round tops in the colours of the turn
  const mid = hillLine(w, r, { base: 98, amp: 11, wave: 80 });
  fillBelow(px, mid, (x, y, d) => (d < 9 ? '#F0D9AE' : '#EBD0A2'));
  roundTrees(px, mid, r, { gap: [5, 9], size: [4, 7], pal: (q) => pick(q, AUTUMN_TOPS), trunk: null, lift: -2 });
  const near = hillLine(w, r, { base: 72, amp: 9, wave: 62 });
  fillBelow(px, near, (x, y, d) => (d < 2 ? '#F2E6B6' : (y + Math.floor(x / 3)) % 7 === 0 ? '#E5D49A' : '#ECDCA6')); // stubble rows
  const bx = clampI(w * (0.14 + r() * 0.36), 16, w - 60);
  px.sprite(SILO, { s: '#CFC9CF', t: '#EAE5E2', T: '#D9D3D2' }, bx + 17, h - near[bx + 18] - 11);
  px.sprite(BARN, BARN_PAL, bx, h - near[bx + 8] - 9);
  for (let x = 12 + r() * 30; x < w - 10; x += 26 + r() * 60) {
    if (x > bx - 12 && x < bx + 34) continue;
    px.sprite(BALE, { y: '#F4E3A4', Y: '#FBF0C4', o: '#E3CE86' }, Math.round(x), h - near[clampI(x + 3, 0, w - 1)] - 4);
  }
  roundTrees(px, near, r, { gap: [30, 78], size: [6, 9], pal: (q) => pick(q, AUTUMN_TOPS.slice(0, 3)), trunk: '#C9AE9A' });
  mist(px, { from: 86, to: 30, seed });
  return px;
}

/* --------------------------------------------------- particles and creature */
const leafPal = (r: Dice) => [{ a: '#F6B04E', b: '#E87E36', c: '#8E3423' }, { a: '#FBD777', b: '#F6B04E', c: '#C24E2B' }, { a: '#E87E36', b: '#C24E2B', c: '#8E3423' }][Math.floor(r() * 3)];
const particles: ParticleSet = {
  speed: [16, 28],
  items: [
    [34, (r) => one(['a'], { a: LEAF[1 + Math.floor(r() * 4)] }), 'fall'],
    [34, (r) => one(['ab', 'bc'], leafPal(r)), 'fall'],
    [26, (r) => one(['.ab', 'abb', 'c..'], leafPal(r)), 'fall'],
    [6, (r) => one(['..ab', '.abb', 'abb.', 'c...'], leafPal(r)), 'fall'],
  ],
};
const SQUIRREL = ['.bb........', 'bBBb...b.b.', 'bBBBb.bbbb.', 'bBBBb.bkbb.', '.bBBbbbbbbn', '..bBbbbbb..', '..bbbwwbb..', '..bbbwwb.a.', '...bb.bb...'];
const SQUIRREL_PAL = { b: '#B5652F', B: '#D98A4E', w: '#F6E3C8', k: '#2B2F3A', n: '#2B2F3A', a: '#8A6248' };
const critter: Critter = { px: framed(SQUIRREL, SQUIRREL_PAL), faces: 1 };

export const art: SkinArt = { stripH: STRIP_H, strip: autumnStrip, backdrop: autumnBack, particles, critter };
