// Lunar New Year: a gate hung with lanterns over a street of acts (dragon, lion, snack stalls), fireworks above the
// old town far off.
import { BACKDROP_H } from '../look';
import { Px, rng, mound, type Dice } from './px';
import {
  PEACH, T, boxOf, clampI, contour, crown, cut, flipped, framed, mist, mountains, one, pick, shuffled, smoke, soft, spots, spread,
  trunk, vegOf,
} from './kit';
import { ITEMS, clawd, script, type Pose } from './clawd';
import { act, inOrder } from './stage';
import type { Beat, Critter, Part, ParticleSet, SkinArt, Strip } from './types';

/** Taller than a season's strip: the gate, and the lantern lines and rockets over it. */
const STREET_H = 100;
const RED = ['#8E2A2A', '#C23B32', '#E0574A', '#F27E6B'];
const GOLD = ['#B9862E', '#E9B949', '#FBE08A'];
const TILES = ['#2C404A', '#3F5A66', '#5B7C88', '#7FA0AB'];
const LANTERN = ['..yyy..', '.rRRRd.', 'rRRRRRd', 'rRhRRRd', 'rRRyRRd', 'rRRRRRd', 'rRRRRRd', '.rRRRd.', '..yyy..', '...y...', '..y.y..', '..y.y..'];
const LANTERN_PAL = { y: GOLD[1], r: RED[3], R: RED[2], d: RED[0], h: '#FFD9CF' };
const SMALL_LANTERN = ['.yyy.', 'rRRRd', 'rRhRd', 'rRRRd', 'rRRRd', '.yyy.', '..y..', '..y..'];

const KID = ['..hhh..', '.hhhhh.', '.hsssh.', '.sksks.', '.csssc.', '..nnn..', '.jjyjj.', 'sjjjjjs', '.jjyjj.', '.jjjjj.', '.pp.pp.', '.bb.bb.'];
const KID_UP = ['...hhh...', '..hhhhh..', '..hsssh..', 's.sksks.s', 'j.csssc.j', '.jjnnnjj.', '..jjyjj..', '..jjjjj..', '..jjyjj..', '..jjjjj..', '..pp.pp..', '..bb.bb..'];
const KID_POLE = ['..hhh...', '.hhhhh.s', '.hsssh.j', '.sksks.j', '.csssc.j', '..nnnjj.', '.jjyjj..', 'sjjjjj..', '.jjyjj..', '.jjjjj..', '.pp.pp..', '.bb.bb..'];
const JACKETS = ['#D9483B', '#E9B949', '#3FA27A', '#3F8FC2', '#E77FA3', '#D9483B'];
const kidPal = (r: Dice, jacket?: string) => {
  const j = jacket ?? pick(r, JACKETS);
  return {
    h: r() < 0.3 ? pick(r, ['#D9483B', '#E9B949']) : pick(r, ['#2B2F3A', '#4A3428']), s: '#F9D3B0', k: '#2B2F3A', c: '#F4A58F',
    n: j === '#D9483B' ? '#FFFFFF' : '#D9483B', j, y: j === '#E9B949' ? '#D9483B' : '#F6C945', p: pick(r, ['#3D4A68', '#2F3B55', '#5A3A27']),
    b: '#2B2F3A',
  };
};

const DRAGON_HEAD = [
  '.....g...g.....',
  '....gg..gg.....',
  '..eEgGrrGg.....',
  '.eEERrrrrrrr...',
  'eEERrWWkrrrrr..',
  'eEErrWkkrrrrGG.',
  'EEErrrrrrrrrrrG',
  'eEErrwdwdwdwdw.',
  '.EErddppppddd..',
  '.eErrwdwdwdw...',
  '..eErrrrrrr....',
  '...eeWeWeW.....',
  '....e.W.e......',
];
const DRAGON_PAL = { r: RED[2], R: RED[1], g: GOLD[1], G: GOLD[2], e: '#3FA27A', E: '#2F7F5F', W: '#FFFFFF', w: '#FFFFFF', k: '#2B2F3A', d: '#6B1F24', p: '#F29DB7' };
const DRAGON_X0 = 6;
/** One drawing of the dancing dragon: tail at the left, head at the right, on the poles that carry it, each down to its
 *  carrier's hand. */
function dragonFrame(len: number, phase: number, poles: number[], hands: number[]): Px {
  const X0 = DRAGON_X0, px = new Px(len + 30, 46), mid = 17;
  const yc = (x: number) => Math.round(mid + 4 * Math.sin((x / 40) * Math.PI * 2 + phase));
  poles.forEach((p, i) => { for (let y = yc(p) + 4; y <= hands[i]; y++) px.set(X0 + p, y, y % 5 === 0 ? '#6B4A3A' : '#8A6248'); });
  const tail = 12;
  for (let x = 0; x <= len; x++) {
    const c = yc(x), half = x < tail ? Math.max(1, Math.round((x / tail) * 3)) : 3;
    for (let d = -half; d <= half; d++) {
      let col = RED[2];
      if (d === -half) col = RED[1];
      else if (d === half) col = x % 3 === 0 ? GOLD[1] : GOLD[2];
      else if (d === half - 1) col = '#F6C945';
      else if ((x + (d + 4) * 2) % 4 === 0) col = '#F6C945';
      px.set(X0 + x, c + d, col);
    }
    if (x >= tail - 4) { // the fin along the back, the fringe underneath
      if (x % 4 < 2) px.set(X0 + x, c - half - 1, '#3FA27A');
      if (x % 4 === 0) px.set(X0 + x, c - half - 2, '#7CCB8F');
      if (x % 2 === 0) px.set(X0 + x, c + half + 1, '#FFF1C9');
    }
  }
  ([
    [-1, 0, GOLD[1]], [-2, -1, RED[2]], [-3, -2, GOLD[1]], [-2, 1, RED[2]], [-3, 2, GOLD[2]], [-4, 0, RED[1]],
  ] as [number, number, string][]).forEach(([dx, dy, col]) => px.set(X0 + dx, yc(0) + dy, col)); // the flame on the tail
  const hx = X0 + len - 1, hy = yc(len) - 7;
  px.sprite(DRAGON_HEAD, DRAGON_PAL, hx, hy);
  px.line(hx + 14, hy + 5, hx + 18, hy + 2, GOLD[1]); px.set(hx + 19, hy + 2, GOLD[1]); px.set(hx + 20, hy + 3, GOLD[1]); // whiskers
  px.line(hx + 14, hy + 7, hx + 18, hy + 9, GOLD[1]); px.set(hx + 19, hy + 9, RED[2]);
  px.outline((c) => contour(c));
  return px;
}

const LION = [
  '.................ww.....',
  '..............wwwrrwww..',
  '.............wrrrggrrrw.',
  '............wrrrrggrrrrw',
  '...rrrrrrrrrwrWWrrrWWrrw',
  '..rryrryrryrwrWkrrrWkrrw',
  'w.ryrryrryrrwwrrrGGrrrww',
  'wwrrryrryrryrwrrkkkkkrrw',
  '.wryrryrryrrywwrkppppkww',
  '..wwwwwwwwwwww.wwkkkkww.',
  '...w.w.w.w.w.w..wwwwww..',
  '....yy...yy.......yy.yy.',
  '....yy...yy.......yy.yy.',
  '....wy...wy.......wy.wy.',
  '....kk...kk.......kk.kk.',
];
const LION_PAL = { r: RED[2], y: '#F6C945', w: '#FFFFFF', W: '#FFFFFF', k: '#2B2F3A', G: '#3FA27A', g: GOLD[2], p: '#F29DB7' };
const DRUM = [
  '..ccccccccc..', '.rrrrrrrrrrr.', 'rrgrgrgrgrgrr', 'rRrrrrrrrrrRr', 'rRrrrrrrrrrRr', 'rRrrrrrrrrrRr', 'rrgrgrgrgrgrr', '.rrrrrrrrrrr.',
  '..ccccccccc..', '..b.......b..', '.bb.......bb.', '.b.........b.',
];
const DRUM_PAL = { c: '#F3E6C8', r: '#D9483B', R: '#A8322E', g: '#F6C945', b: '#8A6248' };
const STONE_LION = ['..ggg...', '.gGGGg..', '.gkGkg..', '.gGGGg..', '..ggg...', '.rrrrr..', '.gGGGg..', 'gGGGGGg.', 'gGgGgGg.', 'ggggggg.', '.sssss..', 'sssssss.'];
const STONE_PAL = { g: '#9AA3B2', G: '#C3CAD5', k: '#2B2F3A', r: RED[2], s: '#B8BFCA' };

/** A house dressed for the new year: red door with couplets, lit lattice windows, snow on the tiles. */
function house(px: Px, parts: Part[], r: Dice, x0: number, base: number, wd: number, wallH: number): void {
  for (let j = 0; j < wallH; j++) for (let i = 0; i < wd; i++) px.set(x0 + i, base - j, j < 3 ? ((i + j * 3) % 6 === 0 ? '#8F99A8' : '#B4BDC9') : i >= wd - 2 ? '#E6D7C2' : '#F6EBDD');
  const dw = 12, dh = 14, dx = x0 + Math.round((wd - dw) / 2);
  px.rect(dx - 1, base - dh, dw + 2, dh + 1, '#7A2A26');
  px.rect(dx, base - dh + 1, dw, dh, '#D0392F');
  px.vline(dx, base - dh + 1, dh, '#E65B4C'); px.vline(dx + 6, base - dh + 1, dh, '#8E2A2A');
  for (const cxd of [dx + 3, dx + 9]) { // the gold diamond pasted on each leaf
    const cy = base - 8;
    for (let a = -2; a <= 2; a++) for (let b = -2; b <= 2; b++) { const m = Math.abs(a) + Math.abs(b); if (m <= 2) px.set(cxd + a, cy + b, m === 1 ? '#B02E28' : '#F6C945'); }
  }
  px.set(dx + 5, base - 3, '#F6C945'); px.set(dx + 7, base - 3, '#F6C945');
  px.hline(dx - 2, base, dw + 4, '#DCE1E8');
  for (const sx of [dx + dw + 2]) for (let y = base - dh + 1; y <= base - 3; y++) { px.set(sx, y, RED[2]); px.set(sx + 1, y, (base - y) % 3 === 0 ? '#F6C945' : RED[2]); }
  px.rect(dx, base - dh - 4, dw, 3, RED[2]);
  for (let i = 1; i < dw - 1; i += 2) px.set(dx + i, base - dh - 3, '#F6C945');
  for (const wx of [x0 + 3, x0 + wd - 10]) {
    const wy = base - 17;
    px.rect(wx, wy, 7, 7, '#9E2B27');
    px.rect(wx + 1, wy + 1, 5, 5, '#FFD970');
    px.vline(wx + 3, wy + 1, 5, '#C8372F'); px.hline(wx + 1, wy + 3, 5, '#C8372F');
    px.set(wx + 3, wy + 3, '#F6C945');
  }
  const eave = base - wallH, roofH = 9;
  px.hline(x0, eave + 1, wd, '#D8C9B4');
  let lastA = 0, lastB = 0;
  for (let j = 0; j < roofH; j++) {
    const y = eave - j, inset = Math.round(j * 1.25) - 3;
    const a = x0 + inset, b = x0 + wd - 1 - inset;
    for (let x = a; x <= b; x++) {
      const q = (x - x0 + 60) % 3;
      let c = j === 0 ? (q === 0 ? TILES[0] : TILES[3]) : q === 0 ? TILES[0] : q === 1 ? TILES[2] : TILES[1];
      if (j >= roofH - 3 || (j === roofH - 4 && q !== 0) || (j === roofH - 5 && (x * 7 + j) % 5 === 0)) c = x > b - 2 ? '#CADAEF' : x - a < 4 || (x + j) % 4 === 0 ? '#FFFFFF' : '#EEF4FB';
      px.set(x, y, c);
    }
    lastA = a; lastB = b;
  }
  px.hline(lastA - 1, eave - roofH, lastB - lastA + 3, '#FFFFFF');
  px.set(lastA - 2, eave - roofH - 1, TILES[1]); px.set(lastB + 2, eave - roofH - 1, TILES[1]);
  for (const [tx, s] of [[x0 - 4, -1], [x0 + wd + 3, 1]]) { px.set(tx, eave - 1, TILES[0]); px.set(tx + s, eave - 2, TILES[1]); px.set(tx, eave - 2, '#FFFFFF'); }
  // a lantern under each end of the eave
  for (const lx of [x0 - 5, x0 + wd]) parts.push({ type: 'sway', ...cut(one(SMALL_LANTERN, LANTERN_PAL), lx, eave + 2, contour)!, amp: 1, dur: T(2 + r() * 1.4), delay: T(-r() * 4) });
}

/** Somebody on a stool, putting up the last strip of red paper by the door: what keeps Nian away, they say. */
function paster(px: Px, r: Dice, x: number, top: number): void {
  px.hline(x - 9, top - 3, 9, '#A9774E'); for (const l of [-8, -2]) px.vline(x - 9 + l + 8, top - 2, 3, '#8A6248');
  px.rect(x, top - 17, 3, 12, RED[2]); px.vline(x, top - 17, 12, RED[3]); for (let y = top - 15; y < top - 6; y += 3) px.set(x + 1, y, '#F6C945');
  px.sprite(KID_POLE, kidPal(r, '#3F8FC2'), x - 8, top - 15);
}

/** The gate, standing on `top`. Says where its pillars begin and how far out, and at what height, its eaves end. */
function gate(px: Px, cx: number, top: number): { pillarTop: number; eave: [number, number] } {
  const roofTop = top - 44, rows = 8;
  for (let j = 0; j < rows; j++) {
    const y = roofTop + 3 + j;
    const half = 17 + Math.round(j * 1.9);
    for (let x = cx - half; x <= cx + half; x++) {
      const rib = (x - cx + 200) % 4;
      let c = rib === 0 ? TILES[0] : rib === 1 ? TILES[2] : TILES[1];
      if (j === 0) c = rib === 0 ? TILES[1] : TILES[3];
      if (j === rows - 1) c = rib === 1 ? GOLD[1] : TILES[0];
      px.set(x, y, c);
    }
    if (j >= rows - 3) {
      const q = j - (rows - 3);
      px.set(cx - half - 1, y - 1 - q, TILES[1]); px.set(cx + half + 1, y - 1 - q, TILES[0]);
      px.set(cx - half - 2, y - 2 - q, TILES[2]); px.set(cx + half + 2, y - 2 - q, TILES[1]);
    }
  }
  const eaveY = roofTop + 3 + rows - 1, eaveHalf = 17 + Math.round((rows - 1) * 1.9);
  [-1, 1].forEach((s) => { px.set(cx + s * (eaveHalf + 3), eaveY - 5, GOLD[1]); px.set(cx + s * (eaveHalf + 3), eaveY - 6, GOLD[2]); px.set(cx + s * (eaveHalf + 2), eaveY - 4, TILES[0]); });
  px.hline(cx - 16, roofTop + 2, 33, TILES[0]); px.hline(cx - 15, roofTop + 1, 31, '#FFFFFF'); px.hline(cx - 12, roofTop, 22, '#EEF4FB'); // snow along the ridge
  px.rect(cx - 1, roofTop - 3, 3, 3, GOLD[1]); px.set(cx, roofTop - 4, GOLD[2]); px.set(cx + 1, roofTop - 2, GOLD[0]);
  [-1, 1].forEach((s) => { px.set(cx + s * 16, roofTop, GOLD[1]); px.set(cx + s * 17, roofTop - 1, GOLD[1]); px.set(cx + s * 17, roofTop + 1, TILES[0]); });
  const by = eaveY + 1;
  for (let x = cx - 26; x <= cx + 26; x++) {
    const q = (x - cx + 200) % 6;
    px.set(x, by, q < 2 ? '#2F7FA8' : q < 4 ? '#3FA27A' : RED[1]);
    px.set(x, by + 1, q % 2 ? RED[0] : GOLD[0]);
  }
  const beamY = by + 2;
  px.rect(cx - 24, beamY, 49, 5, RED[1]); px.hline(cx - 24, beamY, 49, GOLD[1]); px.hline(cx - 24, beamY + 4, 49, RED[0]);
  for (let x = cx - 21; x <= cx + 21; x += 6) { px.set(x, beamY + 2, GOLD[1]); px.set(x + 1, beamY + 2, '#2F7FA8'); px.set(x + 2, beamY + 2, GOLD[1]); }
  px.rect(cx - 6, beamY - 1, 13, 8, GOLD[1]); px.rect(cx - 5, beamY, 11, 6, RED[1]);
  [[-3, 2], [-2, 2], [-3, 3], [0, 1], [0, 2], [0, 3], [0, 4], [2, 2], [3, 2], [3, 3], [2, 4], [-2, 4]].forEach(([dx, dy]) => px.set(cx + dx, beamY + dy, GOLD[2]));
  const pillarTop = beamY + 5;
  // a swag of red silk under the beam, gathered into a ball at the middle
  for (let i = -15; i <= 15; i++) { const y = pillarTop + Math.round(3 * (1 - (Math.abs(i) / 15) ** 2)); px.set(cx + i, y, RED[2]); px.set(cx + i, y + 1, i % 3 === 0 ? RED[1] : RED[3]); }
  px.disc(cx + 0.5, pillarTop + 4.5, 2.6, RED[2]); px.set(cx - 1, pillarTop + 3, RED[3]); px.set(cx, pillarTop + 5, GOLD[1]);
  [-19, 16].forEach((dx) => {
    const x0 = cx + dx;
    for (let y = pillarTop; y <= top - 3; y++) { px.set(x0, y, RED[3]); px.set(x0 + 1, y, RED[2]); px.set(x0 + 2, y, RED[1]); px.set(x0 + 3, y, RED[0]); }
    px.hline(x0, pillarTop + 1, 4, GOLD[1]); px.hline(x0, top - 6, 4, GOLD[1]);
    for (let y = pillarTop + 4; y <= top - 9; y += 3) px.set(x0 + 1, y, GOLD[1]); // a couplet down each pillar
    px.rect(x0 - 1, top - 2, 6, 3, '#AEB4BF'); px.hline(x0 - 1, top - 2, 6, '#D5D9E0'); px.vline(x0 + 4, top - 2, 3, '#8B92A0');
  });
  return { pillarTop, eave: [eaveHalf + 2, eaveY - 3] };
}

/** A line of small lanterns and pennants between two points. The lanterns are pieces: they swing. */
function lanternLine(px: Px, parts: Part[], r: Dice, [x0, y0]: [number, number], [x1, y1]: [number, number], top: number, posts = [true, true]): void {
  const n = x1 - x0, sag = Math.min(7, 3 + Math.floor(n / 18));
  const ropeY = (t: number) => Math.round(y0 + (y1 - y0) * t + 4 * sag * t * (1 - t));
  [[x0, y0], [x1, y1]].forEach(([x, y], i) => {
    if (!posts[i]) return;
    px.rect(x, y - 1, 2, top - y + 2, '#7B5544');
    px.vline(x, y - 1, top - y + 2, '#9C7460');
    px.rect(x - 1, y - 3, 4, 2, GOLD[1]);
  });
  for (let i = 1; i < n; i++) px.set(x0 + i, ropeY(i / n), '#5A4636');
  const q = Math.max(2, Math.round(n / 9));
  for (let i = 1; i <= q; i++) {
    const t = i / (q + 1), lx = Math.round(x0 + n * t) - 2;
    if (i % 2 === 0 && q > 3) { // a pennant between two lanterns
      const col = pick(r, ['#F6C945', '#3FA27A', '#E0574A', '#3F8FC2']);
      for (let d = 0; d < 3; d++) for (let a = d; a < 5 - d; a++) px.set(lx + a, ropeY(t) + 1 + d, col);
      continue;
    }
    parts.push({ type: 'sway', ...cut(one(SMALL_LANTERN, LANTERN_PAL), lx, ropeY(t) + 1, contour)!, amp: 1, dur: T(1.9 + r() * 1.5), delay: T(-r() * 4) });
  }
}
/** A straw pole stuck with candied hawthorn skewers. */
function tanghulu(px: Px, x: number, top: number): void {
  for (let y = top - 20; y <= top; y++) px.set(x, y, y % 6 === 0 ? '#6B4A3A' : '#8A6248');
  px.ellipse(x + 0.5, top - 24, 2.6, 5, (X) => (X > x ? '#C9A95A' : '#E9D08A'));
  for (const [ux, uy] of [[-1, -0.25], [-0.8, -0.75], [-0.3, -1], [0.3, -1], [0.8, -0.75], [1, -0.25], [-1, 0.35], [1, 0.35]]) {
    const sx = x + 0.5 + ux * 2.4, sy = top - 24 + uy * 4.4;
    for (let d = 0; d < 7; d++) px.set(sx + ux * d, sy + uy * d, d < 2 ? '#D9C08A' : d % 2 ? '#F27E6B' : '#D9483B');
  }
}
function bunStall(px: Px, parts: Part[], x0: number, top: number): void {
  for (const sx of [x0 - 1, x0 + 22]) px.vline(sx, top - 31, 32, '#8C5E3D');
  for (let j = 0; j < 5; j++) for (let i = -4 + j; i < 28 - j; i++) px.set(x0 + i - 1, top - 31 - j, Math.floor((i + 40) / 4) % 2
    ? (j === 4 ? '#F58A7A' : '#E0574A')
    : j === 4 ? '#FFFFFF' : '#F6EAD4');
  for (let i = -3; i < 27; i += 4) px.set(x0 + i, top - 30, '#F6C945'); // tassels along the awning
  px.rect(x0, top - 9, 22, 2, '#A9774E'); px.hline(x0, top - 9, 22, '#C99666');
  px.rect(x0, top - 7, 22, 6, RED[2]); px.hline(x0, top - 2, 22, RED[1]);
  for (let i = 0; i < 22; i += 2) px.set(x0 + i, top - 1, '#F6C945');
  for (let a = -2; a <= 2; a++) for (let b = -2; b <= 2; b++) if (Math.abs(a) + Math.abs(b) <= 2) px.set(x0 + 11 + a, top - 4 + b, Math.abs(a) + Math.abs(b) === 1 ? RED[1] : '#F6C945');
  for (let t = 0; t < 3; t++) { px.rect(x0 + 2, top - 12 - t * 3, 10, 3, '#E7C98A'); px.hline(x0 + 2, top - 10 - t * 3, 10, '#C39A55'); px.vline(x0 + 11, top - 12 - t * 3, 3, '#C39A55'); }
  px.hline(x0 + 3, top - 19, 8, '#E7C98A'); px.hline(x0 + 5, top - 20, 4, '#F3DDA8');
  for (const bx of [x0 + 14, x0 + 18]) { px.rect(bx, top - 11, 3, 2, '#FFFFFF'); px.set(bx + 1, top - 12, '#FFFFFF'); px.set(bx + 2, top - 10, '#E3E6EC'); }
  smoke(parts, x0 + 7, top - 22, { rise: 12, drift: 7, n: 3, dur: 3.4, cols: ['#EDEFF3', '#DDE1E8'] });
}
/** A potted kumquat tree. */
function kumquat(px: Px, x: number, top: number, seed: number): void {
  px.rect(x - 2, top - 3, 5, 4, RED[1]); px.hline(x - 2, top - 3, 5, RED[3]); px.hline(x - 2, top - 1, 5, GOLD[1]); px.vline(x + 2, top - 3, 4, RED[0]);
  mound(px, [[x + 0.5, top - 7, 3.6], [x - 1.5, top - 5.6, 2.6], [x + 2.5, top - 5.6, 2.6]], ['#2F6B3C', '#3F8A48', '#63B552'], { seed, noise: 0.2, rim: false });
  const r = rng(seed + 9);
  for (let i = 0; i < 8; i++) { const X = Math.round(x - 3 + r() * 7), Y = Math.round(top - 10 + r() * 6); if (px.get(X, Y)) px.set(X, Y, i % 3 ? '#F6A22C' : '#FBC45A'); }
}
/** A small firework, seen close by. */
function burstPx(r: Dice, big = false): Px {
  const n = 8 + Math.floor(r() * 4), len = big ? 9 + Math.floor(r() * 5) : 5 + Math.floor(r() * 4), c = len + 3;
  const cols = pick(r, [['#E0574A', '#FBD46A'], ['#E9B949', '#F7B9CF'], ['#F29DB7', '#E9B949'], ['#3FA27A', '#FBE08A'], ['#F08A2C', '#FBE08A']]);
  const px = new Px(c * 2 + 1, c * 2 + 1);
  for (let q = 0; q < n; q++) {
    const a = (q / n) * Math.PI * 2 + 0.2;
    for (let d = 2; d <= len; d += d > len - 3 ? 1 : 2) px.set(c + Math.cos(a) * d, c + Math.sin(a) * d * 0.95 + (d / len) ** 2 * len * 0.12, d > len - 2 ? cols[1] : cols[0]);
    if (big) px.set(c + Math.cos(a + 0.25) * (len + 1.5), c + Math.sin(a + 0.25) * (len + 1.5) + len * 0.14, cols[1]);
  }
  px.set(c, c, cols[1]);
  return px;
}
/* ------------------------------------------------- the beast of New Year's Eve */
// Nian comes down from the mountain on the last night of the year, and is afraid of red, of light and of noise: that is
// what the red paper, the lanterns and the firecrackers are for. Everybody tells it; it was written down only lately.
const FUR = ['#403E8A', '#5759B2', '#7F86D8'], MANE = ['#9C92D2', '#C3B9EA', '#EAE3FB'], SCARF = ['#B3231F', '#E63A2E', '#FF7A66'];
const NIAN_PAL = { d: FUR[0], v: FUR[1], V: FUR[2], m: MANE[2], M: MANE[1], n: MANE[0], o: '#FBE3A0', O: '#DDAA4E', p: '#F29DB7' };
const NIAN_HEAD = [
  '.............o.............',
  '............ooO............',
  '............oOO............',
  '....dd.....oooOO.....dd....',
  '...dvVd.mm.oOOOO.mm.dVvd...',
  '...dvpvmmmmooOOOmmmmvpvd...',
  '..m.dmmmmmMmmmmmMmmmmmd.m..',
  '..mmmmmMvvvvvvvvvvvMmmmmm..',
  '...mmmvvvVVVVVVVVVvvvmmM...',
  '.mmmmMvVVVVVVVVVVVVVvMmmMM.',
  '..mmmvvVVVVVVVVVVVVVvvmmM..',
  'mmmmmvvvvvvvvvvvvvvvvvmmMMM',
  '.mmmMvvvvvvvvvvvvvvvvvMmMM.',
  '...mmvvvvvvvvvvvvvvvvvmM...',
  '.mmmmmvvvvvvvvvvvvvvvmmMMM.',
  '..mmmMvvvvvvvvvvvvvvvMmMM..',
  '.mmmMmvvvvvvvvvvvvvvvmMmMM.',
  '...mmmmvvvvvvvvvvvvvmmmM...',
  '..mmmMmmmvvvvvvvvvmmmMMmM..',
  '...mM.mmMmmmmmmmmmMmM.MM...',
  '.....mM.MMmMMMMMmM.MM......',
];
/** A drawing of it is NIAN.w by NIAN.h: the middle of its head is column NIAN.mid, its feet are on row NIAN.foot. */
const NIAN = { w: 51, h: 46, mid: 25, foot: 44 };
/** How far left of the middle of the gate it ends up, with the stone lion. */
const NIAN_AT = 44;
type Eyes = 'open' | 'left' | 'right' | 'down' | 'wide' | 'shut' | 'tight' | 'glad' | 'wink';
interface Mood { body: 'sit' | 'low' | 'air' | 'a' | 'b'; eyes: Eyes; mouth?: 'shut' | 'oh' | 'yell' | 'grin' | 'wobble'; up?: number; paws?: boolean; scarf?: boolean; tail?: 0 | 1; flip?: boolean }
function nian({ body, eyes, mouth = 'shut', up = 0, paws, scarf, tail = 0, flip }: Mood): Px {
  const c = new Px(NIAN.w, NIAN.h), C = NIAN.mid, F = NIAN.foot, [d, v, V] = FUR;
  const paw = (x: number, y: number, w = 5) => { c.rect(x, y - 2, w, 3, v); c.hline(x + 1, y - 2, w - 2, V); for (let i = 0; i < w; i += 2) c.set(x + i, y, MANE[2]); };
  const tuft = (x: number, y: number) => c.sprite(['.mm.', 'mmmm', 'mmmM', '.MM.'], NIAN_PAL, x, y);
  const side = body === 'a' || body === 'b';
  if (side) { // on tiptoe: a long low body behind the head, as quiet as it can be
    const step = body === 'a';
    for (const [x, on] of [[-20, step], [-15, !step], [-9, step], [-3, !step]] as const) {
      const y = on ? F : F - 2;
      c.rect(C + x, F - 8, 3, y - F + 8, x === -20 || x === -9 ? v : d);
      c.hline(C + x, y, 4, x === -20 || x === -9 ? V : v);
      c.set(C + x + 3, y, MANE[2]);
    }
    c.ellipse(C - 10.5, F - 11, 12, 6.5, (_, y) => (y < F - 14 ? V : y > F - 9 ? d : v));
    for (const x of [-18, -14, -9]) { c.set(C + x, F - 15, MANE[1]); c.set(C + x + 1, F - 14, MANE[1]); }
    c.line(C - 21, F - 13, C - 23, F - 17, v); c.line(C - 22, F - 13, C - 23, F - 16, v); tuft(C - 25, F - 22 + (step ? 0 : 1));
  } else {
    const t = tail ? 2 : 0;
    if (body !== 'low') { c.line(C - 7, F - 3, C - 14 - t, F - 6, v); c.line(C - 7, F - 4, C - 14 - t, F - 7, V); c.vline(C - 15 - t, F - 11, 5, v); tuft(C - 17 - t, F - 15); }
    if (body === 'low') { c.ellipse(C + 0.5, F - 6, 13.5, 8, (x, y) => (y < F - 11 ? V : x > C + 8 ? d : v)); for (const x of [-13, 9]) paw(C + x, F); }
    else {
      const lift = body === 'air' ? 1 : 0;
      c.ellipse(C + 0.5, F - 6, 9.5, 7.5, (x) => (x > C + 6 ? d : v)); c.ellipse(C + 0.5, F - 4, 5, 5, V);
      if (lift) { paw(C - 14, F - 1); paw(C + 10, F - 1); paw(C - 7, F + 1, 4); paw(C + 4, F + 1, 4); } else { paw(C - 9, F); paw(C + 5, F); }
    }
  }
  const y0 = F - (body === 'low' ? 19 : side ? 25 : 26) - up; // the top of its horn
  if (body === 'low' && up) c.rect(C - 7, y0 + 18, 15, up + 2, v); // its neck, stretched
  c.sprite(NIAN_HEAD, NIAN_PAL, C - 13, y0);
  if (mouth === 'yell') for (const [x, y] of [
    [-13, 7], [-14, 10], [-14, 14], [13, 7], [14, 10], [14, 14], [-7, 3], [7, 3], [-4, 4], [4, 4],
  ]) { c.set(C + x, y0 + y, MANE[1]); c.set(C + x + Math.sign(x), y0 + y - 1, MANE[1]); } // every hair on end
  const eye = (x: number, one: Eyes) => { // five wide, x its first column
    const at = (dx: number, dy: number, col: string) => c.set(C + x + dx, y0 + 8 + dy, col);
    if (one === 'shut' || one === 'glad' || one === 'tight') {
      const rows = one === 'glad'
        ? ['.kkk.', 'kk.kk', 'k...k']
        : one === 'shut' ? ['k...k', '.kkk.'] : x < 0 ? ['kk...', '..kk.', '....k', '..kk.', 'kk...'] : ['...kk', '.kk..', 'k....', '.kk..', '...kk'];
      c.sprite(rows, { k: '#23214F' }, C + x, y0 + (one === 'tight' ? 8 : 9)); return;
    }
    const big = one === 'wide' ? 1 : 0;
    for (let j = -big; j < 6; j++) for (let i = 0; i < 5; i++) if (!((j === -big || j === 5) && (i === 0 || i === 4))) at(i, j, '#FFFFFF');
    const [px, py] = one === 'left' ? [0, 1] : one === 'right' ? [2, 1] : one === 'down' ? [1, 3] : one === 'wide' ? [x < 0 ? 2 : 1, 2] : [1, 1], n = one === 'wide' ? 2 : 3;
    for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) at(px + i, py + j, '#23214F');
    if (n === 3) at(px, py, '#FFFFFF');
  };
  eye(-6, eyes === 'wink' ? 'shut' : eyes); eye(2, eyes === 'wink' ? 'right' : eyes);
  c.hline(C - 1, y0 + 13, 3, NIAN_PAL.p); c.set(C, y0 + 14, NIAN_PAL.p);
  const say = {
    shut: ['kkkkkkkkk', '.ww...ww.', '.w.....w.'], oh: ['..kkkkk..', '..kpppk..', '..kkkkk..'],
    yell: ['kkkkkkkkkkk', 'kwkwkwkwkwk', 'kkkpppppkkk', '.kwkkkkkwk.'], grin: ['k.........k', 'kwwwwwwwwwk', '.kwkwkwkwk.', '..kkpppkk..'],
    wobble: ['.kk..kk..', 'k..kk..kk'],
  }[mouth];
  c.sprite(say, { k: '#3A2A5E', w: '#FFFFFF', p: NIAN_PAL.p }, C - (say[0].length >> 1), y0 + 15);
  if (scarf) { // far too short for it, and very red
    c.hline(C - 8, y0 + 19, 17, SCARF[2]); c.rect(C - 9, y0 + 20, 19, 2, SCARF[1]); c.hline(C - 7, y0 + 22, 15, SCARF[0]);
    c.rect(C + 4, y0 + 21, 4, 6, SCARF[1]); c.vline(C + 4, y0 + 21, 6, SCARF[2]); c.hline(C + 4, y0 + 25, 4, '#F6C945'); for (const x of [4, 6]) c.set(C + x, y0 + 27, '#F6C945');
  }
  if (paws) for (const x of [-11, 3]) { // over its eyes: what it cannot see is not there
    c.sprite(['.dmdmdmd.', 'dvmvmvmvd', 'dvVVVVVvd', 'dvVVVVVvd', 'dvvVVVvvd', '.dvvvvvd.', '.dvvvvvd.', '.dvvvvvd.', '.dvvvvvd.', '.dvvvvvd.'], NIAN_PAL, C + x, y0 + 8);
  }
  c.outline((q) => (q[1] === 'F' || q === NIAN_PAL.O || q === FUR[0] ? soft(q) : FUR[0]));
  return flip ? flipped(c) : c;
}

const ELDER = ['..eee..', '..eee..', '...y...', '.eeeee.', '.essse.', '.sksks.', '.ceeec.', '.jeeej.', 'jjeeejj', 'sjjejjs', '.yyyyy.', '.jjjjj.', '.jjjjj.', '.bb.bb.'];
const ELDER_PAL = { e: '#F3F3F6', s: '#F9D3B0', k: '#2B2F3A', c: '#F4A58F', j: RED[2], y: GOLD[1], b: '#2B2F3A' };
/** Drawings by name, and the beats they are shown at: at `t` ms the middle of the feet is at x, `lift` px over the ground. */
function track<N extends string>(drawings: Record<N, Px>, mid: number, foot: number, ground: number) {
  const names = Object.keys(drawings) as N[], beats: Beat[] = [];
  let t = 0;
  return {
    list: Object.values(drawings) as Px[], beats,
    put(n: N, ms: number, x: number, lift = 0) { beats.push([t, x - mid, ground - foot - lift, names.indexOf(n)]); t += ms; },
    /** Holds whatever it shows until `at`. */
    until(at: number) { t = Math.max(t, at); },
    now: () => t,
  };
}
/** The old man who knew what it is afraid of: red paper, and a string of firecrackers on a pole. */
function elder(): Record<string, Px> {
  const draw = (left: number, spark = 0, more?: (p: Px, bottom: number) => void, eyes = true): Px => {
    const p = new Px(30, 38), X = 17, y0 = 23;
    p.line(X - 4, y0 + 8, X - 11, 11, '#8A6248');
    for (let i = 0; i < left; i++) {
      const y = 12 + i * 3, s = i % 2;
      p.vline(X - 11, y, 3, '#5A4636');
      p.rect(X - 11 + (s ? 1 : -2), y, 2, 2, RED[2]);
      p.set(X - 11 + (s ? 2 : -2), y, GOLD[1]);
    }
    p.sprite(ELDER, eyes ? ELDER_PAL : { ...ELDER_PAL, k: '#C98F63' }, X - 3, y0);
    p.set(X - 4, y0 + 8, ELDER_PAL.s); p.set(X - 3, y0 + 9, ELDER_PAL.j);
    p.outline((c) => (c === ELDER_PAL.e ? '#9AA3B8' : contour(c)));
    const by = 12 + left * 3;
    if (spark) { p.set(X - 11, by, '#FFFFFF'); for (const [x, y] of spark === 1 ? [[-1, 0], [1, 1], [0, 2]] : [[1, 0], [-1, 1], [0, -1]]) p.set(X - 11 + x, by + y, '#FBD46A'); }
    more?.(p, by);
    return p;
  };
  const bang = (big: boolean) => (p: Px, y: number) => {
    const n = big ? 10 : 8, len = big ? 5 : 3.6;
    for (let q = 0; q < n; q++) {
      const a = (q * Math.PI * 2) / n + (big ? 0.3 : 0);
      for (let d = 1.4; d <= len; d += 1.2) p.set(6 + Math.cos(a) * d, y + Math.sin(a) * d, d > len - 1.2 ? '#F08A2C' : '#FBD46A');
    }
    p.rect(5, y - 1, 3, 3, '#FFFFFF');
    for (const [x, dy] of big ? [[0, 6], [11, 4], [2, -7], [10, -6]] : [[1, 3], [12, 7], [0, -4], [9, -8]]) p.set(x, y + dy, RED[2]);
  };
  const smoke = (up: number) => (p: Px) => { for (const [x, y, d] of [[6, 22, 2.6], [8, 17, 2], [5, 13, 1.6]] as const) p.disc(x + (up ? 1 : 0), y - up * 3, d, '#DDE1E8cc'); };
  return {
    hold: draw(6), nod: draw(6, 0, undefined, false), fuse0: draw(6, 1), fuse1: draw(6, 2), b0: draw(5, 0, bang(false)), b1: draw(4, 0, bang(true)), b2: draw(3, 0, bang(false)), b3: draw(2, 0, bang(true)), b4: draw(1, 0, bang(false)), b5: draw(0, 0, bang(true)),
    puff0: draw(0, 0, smoke(0), false), puff1: draw(0, 0, smoke(1), false), bare: draw(0),
  };
}
/** The child with a scarf to give away. */
function giver(): Record<'carry' | 'a' | 'b' | 'offer' | 'reach' | 'stand' | 'glad' | 'homeA' | 'homeB', Px> {
  const pal = { h: '#2B2F3A', s: '#F9D3B0', k: '#2B2F3A', c: '#F4A58F', n: '#3FA27A', j: '#F2C14A', y: '#D9483B', p: '#3D4A68', b: '#2B2F3A' };
  const steps = [['.pp.pp.', '.bb.bb.'], ['.pp.pp.', '.bb....'], ['.pp.pp.', '....bb.']];
  const draw = (up: boolean, has: boolean, legs = 0, high = false): Px => {
    const p = new Px(17, 22), rows = up ? KID_UP : [...KID.slice(0, 10), ...steps[legs]], x0 = up ? 4 : 5, y0 = 9;
    p.sprite(rows, pal, x0, y0);
    if (has && up) {
      const y = y0 - (high ? 4 : 2);
      for (const x of [4, 12]) p.vline(x, y + 1, y0 + 3 - y, pal.s);
      p.rect(3, y, 11, 2, SCARF[1]);
      p.hline(3, y, 11, SCARF[2]);
      for (const x of [2, 13]) { p.rect(x, y, 2, 5, SCARF[1]); p.hline(x, y + 5, 2, '#F6C945'); }
    }
    if (has && !up) { p.rect(4, y0 + 7, 8, 2, SCARF[1]); p.hline(4, y0 + 7, 8, SCARF[2]); p.rect(3, y0 + 7, 2, 4, SCARF[1]); p.hline(3, y0 + 11, 2, '#F6C945'); }
    return p.outline((c) => contour(c));
  };
  return {
    carry: draw(false, true), a: draw(false, true, 1), b: draw(false, true, 2), offer: draw(true, true), reach: draw(true, true, 0, true),
    stand: draw(false, false), glad: draw(true, false), homeA: draw(false, true, 1), homeB: draw(false, true, 2),
  };
}
/**
 * What happens to Nian at the gate, on a round of `dur` seconds: it tiptoes `path` px to see the lights, the firecrackers
 * go off, it hides behind a stone lion a third of its size, and a child brings it something red to wear. With no room to
 * walk it is there already, and hides. `bangs`: moments in the round that are loud anyway; the first scare is on one.
 */
function nianComes(cx: number, top: number, path: number, dur: number, bangs: number[]): Part[] {
  const at = cx - NIAN_AT, home = at - path, gateway = cx + 1, by = cx - 27, oldX = cx + 38, D = dur * 1000;
  const sit = { body: 'sit' } as const, low = { body: 'low' } as const;
  const moods = {
    sit: nian({ ...sit, eyes: 'open' }), right: nian({ ...sit, eyes: 'right' }), blink: nian({ ...sit, eyes: 'shut' }), oh: nian({ ...sit, eyes: 'right', mouth: 'oh' }),
    a: nian({ body: 'a', eyes: 'right', mouth: 'wobble' }), b: nian({ body: 'b', eyes: 'right', mouth: 'wobble' }), look: nian({ body: 'a', eyes: 'left', mouth: 'wobble' }),
    yell: nian({ body: 'air', eyes: 'wide', mouth: 'yell' }), fright: nian({ ...sit, eyes: 'wide', mouth: 'yell' }),
    cower: nian({ ...low, eyes: 'tight', mouth: 'wobble', paws: true }), peekR: nian({ ...low, eyes: 'right', mouth: 'wobble', up: 7 }), peekL: nian({ ...low, eyes: 'left', mouth: 'wobble', up: 7 }), peekWide: nian({ ...low, eyes: 'wide', mouth: 'wobble', up: 7 }),
    brave: nian({ ...sit, eyes: 'tight', mouth: 'wobble' }), on: nian({ ...sit, eyes: 'tight', mouth: 'wobble', scarf: true }), wink: nian({ ...sit, eyes: 'wink', mouth: 'wobble', scarf: true }), down: nian({ ...sit, eyes: 'down', scarf: true }), thanks: nian({ ...sit, eyes: 'right', mouth: 'grin', scarf: true }),
    glad0: nian({ ...sit, eyes: 'glad', mouth: 'grin', scarf: true }), glad1: nian({
      ...sit, eyes: 'glad', mouth: 'grin', scarf: true, tail: 1,
    }), hop: nian({ body: 'air', eyes: 'glad', mouth: 'grin', scarf: true }),
    ah: nian({ ...sit, eyes: 'shut', mouth: 'oh', scarf: true, up: 1 }), choo: nian({ ...sit, eyes: 'tight', mouth: 'yell' }),
    runA: nian({ body: 'a', eyes: 'wide', mouth: 'yell', flip: true }), runB: nian({ body: 'b', eyes: 'wide', mouth: 'yell', flip: true }),
  };
  const flying = (up: boolean) => framed(up
    ? ['..rrrr.......', 'yRRRRRrr.....', 'yR..RRRRRrrry', '......RRRRRRy']
    : ['.......rrrr..', '.....rrRRRRRy', 'yrrrRRRRR..Ry', 'yRRRRRR......'], { r: SCARF[2], R: SCARF[1], y: '#F6C945' });
  const man = elder(), child = giver(), scarf = { none: new Px(15, 6), up: flying(true), down: flying(false) }, stone = { none: new Px(10, 14), lion: framed(STONE_LION, STONE_PAL) };
  /** The whole of it, with `extra` ms more to be glad in. */
  const tell = (extra: number) => {
    const n = track(moods, NIAN.mid, NIAN.foot, top), e = track(man, 17, 36, top), k = track(child, 8, 20, top), f = track(scarf, 7, 5, top);
    // The stone lion twice, behind Nian and before it; neither shows while Nian sits on the very spot, or hops there.
    const under = track(stone, 5, 12, top), guard = track(stone, 5, 12, top);
    const jump = (how: 'yell' | 'hop') => { for (const l of [2, 5, 7, 7, 5, 2]) n.put(how, 70, at, l); };
    const shiver = (times: number) => { for (let i = 0; i < times; i++) n.put('cower', 90, at + (i % 2)); n.put('cower', 260, at); };
    under.put(path ? 'lion' : 'none', 0, at); guard.put(path ? 'none' : 'lion', 0, at);
    // it comes to see the lights
    if (path) {
      n.put('right', 900, home); n.put('blink', 130, home); n.put('right', 600 + extra * 0.25, home);
      for (let i = 1; i <= path; i++) { n.put((i >> 2) % 2 ? 'a' : 'b', 95, home + i); if (i === Math.round(path * 0.55)) { n.put('look', 700, home + i); n.put('a', 350, home + i); } }
    } else {
      shiver(6); n.put('peekR', 900, at); n.put('cower', 500, at); n.put('peekL', 700, at); n.put('peekR', 700 + extra * 0.25, at);
      guard.until(n.now()); guard.put('none', 0, at);
      n.put('sit', 500, at);
    }
    if (path) { under.until(n.now()); under.put('none', 0, at); }
    n.put('oh', 1100, at); n.put('blink', 130, at); n.put('oh', 700, at);
    // and somebody was waiting for it
    const bang = n.now();
    e.put('hold', 700, oldX); e.put('nod', 140, oldX); e.until(bang - 1300);
    for (let i = 0; i < 6; i++) e.put(i % 2 ? 'fuse1' : 'fuse0', 200, oldX);
    e.until(bang - 100); for (const b of ['b0', 'b1', 'b2', 'b3', 'b4', 'b5']) e.put(b, 230, oldX);
    for (let i = 0; i < 3; i++) { e.put('puff0', 260, oldX); e.put('puff1', 260, oldX); }
    e.put('bare', 5200, oldX); e.put('hold', 100, oldX);
    jump('yell');
    guard.until(n.now() - 70); guard.put('lion', 0, at);
    shiver(12); n.put('peekWide', 700, at); n.put('cower', 500, at); n.put('peekL', 700, at); n.put('peekR', 600, at);
    // a child, with something in its hands, and it is red
    const steps = gateway - by;
    k.put('carry', 0, gateway); k.until(bang + 1900);
    for (let i = 1; i <= steps; i++) k.put((i >> 1) % 2 ? 'a' : 'b', 95, gateway - i);
    const here = k.now();
    k.put('carry', 400, by); k.put('offer', 1700, by);
    n.until(here - 300); n.put('peekWide', 600, at); shiver(8); n.put('peekR', 900, at);
    guard.until(n.now()); guard.put('none', 0, at);
    n.put('brave', 900, at); k.until(n.now() - 500); k.put('reach', 500, by); k.put('stand', 900, by);
    n.put('on', 700, at); n.put('wink', 800, at); n.put('down', 900, at); n.put('thanks', 700, at);
    const gladFrom = n.now();
    const wag = (ms: number) => { for (let i = 0; i < Math.max(1, Math.round(ms / 340)); i++) { n.put('glad0', 170, at); n.put('glad1', 170, at); } };
    wag(1000 + extra * 0.3); jump('hop'); n.put('glad0', 120, at); jump('hop'); wag(1000 + extra * 0.45);
    k.until(gladFrom); while (k.now() < n.now() - 200) { k.put('glad', 150, by, 2); k.put('glad', 260, by); }
    // then it tickles
    k.put('stand', 0, by); n.put('ah', 700, at, 0); n.put('choo', 380, at);
    const off = n.now() - 380, from = at + 8, up = [18, 22, 25, 27, 27, 26, 24, 21];
    f.put('none', 0, at); f.until(off); up.forEach((h, i) => f.put(i % 2 ? 'up' : 'down', 100, Math.round(from + ((by - from) * (i + 1)) / up.length), h)); f.put('none', 0, at);
    k.until(off + 100); k.put('glad', 700, by); k.put('offer', 900, by);
    // and its own sneeze is the loudest thing it ever heard
    n.put('fright', 380, at); for (const l of [2, 4, 4, 2]) n.put('yell', 70, at, l);
    if (path) {
      under.until(n.now());
      under.put('lion', 0, at);
      for (let x = at - 2, i = 0; x > home; x -= 2, i++) n.put((i >> 1) % 2 ? 'runA' : 'runB', 60, x);
      n.put('fright', 500, home);
      n.put('right', 500, home);
    }
    else { guard.until(n.now() - 70); guard.put('lion', 0, at); shiver(6); }
    for (let i = 1; i <= steps; i++) k.put((i >> 1) % 2 ? 'homeA' : 'homeB', 95, by + i);
    k.put('carry', 0, gateway);
    return { ms: Math.max(n.now(), k.now(), e.now()), bang, all: [e, under, n, guard, k, f] };
  };
  const least = tell(0).ms, times = Math.max(1, Math.floor(D / (least + 1500))), L = D / times;
  const { all, bang } = tell(Math.max(0, L - least - 200)), turn = bangs.length ? bangs[0] - bang : 0;
  return all.map(({ list, beats }) => act(list, inOrder(Array.from({ length: times }, (_, i) => beats.map(([t, ...rest]): Beat => [(((t + i * L + turn) % D) + D) % D, ...rest]))
    .flat()), dur));
}

/** What a stretch of the street can hold. */
type Act = 'stalls' | 'dragon' | 'lion' | 'blossom' | 'house';
const STREET = new Set(['#F3E7D4', '#E6D5BB', '#D2BD9B', '#EBDCC4']);
/** Which of the dragon's poles Clawd has. */
const MINE = 2;
/** What it does in each of the dragon's three drawings, and the row its pole comes down to in them: down with the wave,
 *  and up with it. */
const DANCE = [
  { hand: 41, lift: 0, legs: 'folded', left: 'down' },
  { hand: 36, lift: 3, legs: 'air', left: 'out' },
  { hand: 39, lift: 0, legs: undefined, left: 'down' },
] as const;
/** Clawd under the dragon, in step with it: a bar is once through its three drawings, and the first drawing's time. */
function dancer(r: Dice, x: number, foot: number): Part {
  const bars = { on: {}, left: { look: -1 }, right: { look: 1 }, blink: {} } as const;
  type Bar = keyof typeof bars;
  const poses = {} as Record<`${Bar}${0 | 1 | 2}`, Pose>;
  for (const bar of Object.keys(bars) as Bar[]) {
    DANCE.forEach(({ legs, left }, f) => { poses[`${bar}${f as 0 | 1 | 2}`] = { ...bars[bar], shut: bar === 'blink' && f === 2, legs, left, right: 'up' }; });
  }
  const s = script(poses);
  for (let i = 0; i < 3; i++) for (const bar of ['on', ...shuffled(r, ['on', 'on', 'blink', 'left', 'on', 'right', 'on', 'blink', 'on', 'on', 'left', 'right'] as const)] as const) {
    DANCE.forEach(({ lift }, f) => s.put(`${bar}${f as 0 | 1 | 2}`, 300, x, foot - lift));
  }
  return s.part();
}
/** Clawd on the big drum, beating it with its feet. `rolls` learns when it starts. */
function drummerOn(r: Dice, x: number, foot: number, rolls: number[]): Part {
  const s = script({
    still: {}, blink: { shut: true }, down: { legs: 'folded' }, up: { legs: 'air', left: 'out', right: 'out' }, hi: { right: 'up' },
    wave: { right: 'out' }, left: { look: -1 }, right: { look: 1 },
  });
  for (let k = 0; k < 2; k++) for (const then of shuffled(r, ['wave', 'look', 'blink', 'wave'] as const)) {
    rolls.push(s.now());
    for (let i = 0; i < 6; i++) { s.put('down', 130, x, foot); s.put('up', 70, x, foot - 2); s.put('up', 130, x, foot - 4); s.put('up', 70, x, foot - 2); s.put('down', 100, x, foot); }
    if (then === 'wave') for (let i = 0; i < 4; i++) { s.put('hi', 190, x, foot); s.put('wave', 190, x, foot); }
    if (then === 'look') { s.put('left', 700, x, foot); s.put('right', 700, x, foot); }
    s.put('still', 500, x, foot); s.put('blink', 130, x, foot); s.put('still', 400, x, foot);
  }
  return s.part();
}
function lunarNewYearStrip(w: number, seed: number): Strip {
  const h = STREET_H;
  const r = rng(seed);
  const back = new Px(w, h), front = new Px(w, h), parts: Part[] = [], late: Part[] = [], sky: Part[] = [];
  const G = h - 6, top = G - 1;
  const cx = clampI(w * (0.72 + r() * 0.11), 48, Math.max(48, w - 48)); // a narrow street still shows the whole gate
  const gy = () => top;
  const zone = [cx - NIAN_AT - 14, cx + 46]; // the gate, with Nian on one side of it and the old man on the other

  // ---- who stands where: every act gets a stretch of street to itself, in a different order each time; the dragon and
  // the lion first, then a way for Nian to come along, then as many of the others as leave the street some air
  const roomL = zone[0] - 6, roomR = w - zone[1] - 6;
  let slots: [Act, number][] = [], used = 0, path = 0;
  const take = (what: Act, wd: number, air = 0) => { if (used + wd + air <= roomL) { slots.push([what, wd]); used += wd; } };
  take('dragon', 120);
  take('lion', slots.length ? 64 : 48);
  if (roomL - used >= 44) { path = Math.min(64, roomL - used - 24); used += path + 14; }
  if (roomR < 58) take('house', 56, 18);
  take('stalls', 64, 34);
  if (roomR < 36 || roomR >= 58) take('blossom', 34, 90);
  const upTo = zone[0] - (path ? path + 14 : 0);
  slots = shuffled(r, slots);
  const at = spread(r, slots.map(([, wd]) => wd), 6, upTo, 0.2);
  const placed = slots.map(([what, wd], i): [Act, number, number] => [what, at[i], wd]);
  const has = (act: Act) => placed.some(([what]) => what === act);
  // what Clawd does here: a hand with the dragon; on a street too short for one the drum; a walk where there is neither
  const job = has('dragon') ? 'dragon' : has('lion') ? 'drum' : 'walk';
  const edges = [placed.length ? Math.max(2, placed[0][1] - 3) : 2]; // a post in every gap between two acts
  for (let i = 1; i < placed.length; i++) edges.push(Math.round((placed[i - 1][1] + placed[i - 1][2] + placed[i][1]) / 2));
  // and one more before the line comes down to the gate, which would be through the dragon
  if (path || placed.at(-1)?.[0] === 'dragon') edges.push(Math.round((placed.at(-1)![1] + placed.at(-1)![2] + upTo) / 2));
  const rx = zone[1] + 6;
  if (roomR >= 58) placed.push(['house', rx + Math.floor(r() * (roomR - 56)), 56]);
  else if (roomR >= 36) placed.push(['blossom', rx + Math.floor(r() * (roomR - 34)), 34]);

  // ---- lantern lines, high over the street: post to post, tying off on the gate's eaves
  const probe = new Px(w, h);
  const { pillarTop, eave } = gate(probe, cx, top); // on a blank sheet: only to learn where the eaves will be, and how much room it takes
  const gb = probe.bbox();
  const post = (px: number): [number, number] => [px, top - 63 - Math.floor(r() * 5)];
  const posts = edges.map(post);
  for (let i = 0; i < posts.length - 1; i++) lanternLine(back, parts, r, posts[i], posts[i + 1], top);
  lanternLine(back, parts, r, posts.at(-1)!, [cx - eave[0], eave[1]], top, [true, false]);
  lanternLine(back, parts, r, [cx + eave[0], eave[1]], post(w - 5), top, [false, true]);

  // ---- the gate, and whatever in each stretch stands behind the people
  gate(back, cx, top);
  [-9, 6].forEach((dx) => {
    back.vline(cx + dx + 3, pillarTop + 5, 2, '#5A4636');
    parts.push({ type: 'sway', ...cut(one(LANTERN, LANTERN_PAL), cx + dx, pillarTop + 7, contour)!, amp: 1, dur: T(2.6 + r()), delay: T(-r() * 3) });
  });
  const kid = (rows: string[], X: number, opt: { jacket?: string; flip?: boolean } = {}) => front.sprite(rows, kidPal(r, opt.jacket), X, top - rows.length + 1, { flip: !!opt.flip });
  const blossom: number[] = [], rolls: number[] = [];
  for (const [what, sx] of placed) {
    if (what === 'house') {
      const x0 = sx + 6, wd = 44, m = x0 + wd / 2;
      house(back, parts, r, x0, top, wd, 21 + Math.floor(r() * 3));
      kumquat(back, m + 16, top, seed + sx + 1);
      paster(front, r, m - 13, top);
    } else if (what === 'blossom') {
      trunk(back, sx + 17, top, 17, 4, PEACH.bark, seed + sx);
      blossom.push(sx + 17);
      kid(r() < 0.5 ? KID : KID_UP, sx + (r() < 0.5 ? 2 : 22), { flip: r() < 0.5 });
    } else if (what === 'dragon') {
      const len = 80, poles = [9, 27, 45, 63, 84], handY = 35; // 35: just above a carrier's raised hand, in the dragon's own drawing
      poles.forEach((p, i) => {
        const jacket = i % 2 ? '#E9B949' : '#D9483B';
        if (i === MINE) kidPal(r, jacket); // Clawd is under this one now (the dice stay as they were)
        else kid(KID_POLE, sx + p - 7, { jacket });
      });
      for (let f = 0; f < 3; f++) {
        const hands = poles.map((_, i) => (i === MINE ? DANCE[f].hand : handY));
        parts.push({ type: 'frame', px: dragonFrame(len, (-f * Math.PI * 2) / 3, poles, hands), x: sx - DRAGON_X0, y: top - 46, of: f, n: 3, dur: 0.9 });
      }
      parts.push(dancer(rng(seed + 5), sx + poles[MINE] - 6, top + 1));
      const lead = sx + len + 27; // the pearl the dragon chases, carried ahead of it
      kid(KID_POLE, lead - 7, { jacket: '#3FA27A' });
      const pearl = new Px(11, 25);
      pearl.vline(5, 8, 17, '#8A6248');
      pearl.disc(5.5, 4.5, 3.2, (X, Y) => (X < 5 && Y < 4 ? '#FFF1C9' : X > 6 || Y > 5 ? GOLD[1] : '#F6C945'));
      pearl.set(1, 2, RED[2]); pearl.set(9, 1, RED[2]); pearl.set(10, 4, '#F08A2C'); pearl.set(0, 5, '#F08A2C');
      pearl.outline((c) => contour(c));
      parts.push({ type: 'bob', px: pearl, x: lead - 5, y: top - 11 - 24, dur: 0.6, delay: 0 });
    } else if (what === 'lion') {
      const flip = r() < 0.5, lion = one(LION, LION_PAL);
      parts.push({
        type: 'bob', ...cut(flip ? flipped(lion) : lion, flip ? sx + (job === 'drum' ? 23 : 34) : sx + 1, top - 15, contour)!, dur: 0.5,
        delay: T(-r()),
      }); // it dances: up on the beat
      const drumX = flip ? sx + 2 : sx + (job === 'drum' ? 33 : 34), drummer = drumX + 14;
      front.sprite(DRUM, DRUM_PAL, drumX, top - 11);
      if (job === 'drum') { kidPal(r, '#D9483B'); parts.push(drummerOn(rng(seed + 5), drumX + 6, top - 11, rolls)); continue; }
      kid(KID_UP, drummer, { jacket: '#D9483B' });
      front.vline(drummer, top - 11, 3, '#8A6248'); front.vline(drummer + 8, top - 11, 3, '#8A6248');
    } else {
      tanghulu(front, sx + 10, top);
      kid(KID_POLE, sx + 3);
      bunStall(front, late, sx + 30, top);
      kid(KID, sx + 19, { flip: true });
      kid(KID_UP, sx + 55);
    }
  }

  // ---- the street itself: warm flagstones, a red carpet through the gate, firecracker paper everywhere
  for (let X = 0; X < w; X++) for (let y = G; y < h; y++) {
    const d = y - G;
    let c = d === 0 ? '#F3E7D4' : '#E6D5BB';
    if (d > 0 && (d % 3 === 0 || (X + (Math.floor(d / 3) % 2) * 4) % 8 === 0)) c = '#D2BD9B';
    else if (d > 0 && r() < 0.14) c = '#EBDCC4';
    if (Math.abs(X - cx) <= 12) c = Math.abs(X - cx) === 12 ? GOLD[1] : d === 0 ? RED[3] : (X + d) % 5 === 0 ? RED[1] : RED[2];
    back.set(X, y, c);
  }
  for (let i = 0; i < w / 5; i++) { const X = 3 + Math.floor(r() * (w - 6)); if (Math.abs(X - cx) > 13) back.set(X, G + (r() < 0.5 ? 0 : 1), r() < 0.7 ? RED[2] : GOLD[1]); }
  for (let i = 0; i < w / 9; i++) back.set(3 + Math.floor(r() * (w - 6)), G - 1, r() < 0.65 ? RED[2] : GOLD[1]);
  for (let i = 0, X = cx - NIAN_AT - path - 8; X < cx - NIAN_AT - 14; i++, X += 9 + Math.floor(r() * 3)) {
    back.hline(X, G + 1 + (i % 2) * 2, 4, '#A79FC4');
    for (const q of [0, 2, 4]) back.set(X + q, G + (i % 2) * 2, '#A79FC4');
  }
  const VEG = vegOf(PEACH);
  back.outline((c) => (STREET.has(c) ? '#B9A27F' : VEG.has(c) ? soft(c) : contour(c)));
  front.outline((c) => contour(c));
  for (let y = 0; y < G; y++) for (let X = 0; X < w; X++) { const c = front.d[y * w + X]; if (c) back.d[y * w + X] = c; }

  // lantern light, once the lines are drawn
  [-9, 6].forEach((dx) => {
    const lx = cx + dx + 3, ly = pillarTop + 12;
    for (let y = -8; y <= 8; y++) for (let X = -8; X <= 8; X++) {
      const d = Math.hypot(X, y);
      if (d > 8 || back.get(lx + X, ly + y)) continue;
      back.set(lx + X, ly + y, d < 5.5 ? '#FFD27A55' : '#FFD27A2e');
    }
  });
  for (const tx of blossom) crown(parts, tx, top, 0.7, seed + tx, gy, PEACH);
  // rockets bursting over it all; they go under everything else that moves
  for (const bx of spots(r, Math.max(3, Math.round(w / 100)), 16, w - 16, 56, [[cx - 20, cx + 20]])) {
    const b = burstPx(r, r() < 0.4);
    sky.push({ type: 'blink', px: b, x: bx - (b.w >> 1), y: Math.round(r() * (b.h > 20 ? 4 : 12)), dur: T(1.1 + r() * 1.3), delay: T(-r() * 3) });
  }
  const crab: Part[] = [];
  if (job === 'walk') {
    const [from, to] = zone[0] >= 40 ? [0, zone[0]] : [cx - 32, cx + 24];
    clawd(back, crab, seed, { from, to, gy, item: ITEMS.packet });
  } // beside Nian, or under the gate
  const round = [...parts, ...late, ...crab].find((p) => p.type === 'act')!.dur; // everything that is timed keeps time with Clawd
  late.push(...nianComes(cx, top, path, round, rolls), ...crab);
  return { px: back, landmark: cx, box: boxOf(w, h, gb.x0 - 1, gb.y0 - 1, gb.x1 + 1, gb.y1 + 1), parts: [...sky, ...parts, ...late] };
}

/* ------------------------------------------------------------- far scenery */
/** The far town's roofs, hazier than the street's TILES. */
const TILE = ['#B4C0CE', '#C6D0DB', '#D8DFE8'];
const WALLS = [['#F7EBDD', '#EBDCCA'], ['#F4D5CF', '#E9C2BB'], ['#F6E6CB', '#EAD6B4']];
/** A row house of the old town, seen from far off: tiled roof with lifted eaves, a lit window, a lantern. */
function farHouse(px: Px, r: Dice, x0: number, base: number, wd: number, wallH: number): void {
  const [wall, wallSh] = pick(r, WALLS);
  for (let j = 0; j < wallH; j++) for (let i = 0; i < wd; i++) px.set(x0 + i, base - j, i > wd - 3 ? wallSh : wall);
  const roofH = 4 + Math.floor(r() * 2), eave = base - wallH;
  for (let j = 0; j < roofH; j++) {
    const inset = j - 2;
    for (let i = inset; i < wd - inset; i++) px.set(x0 + i, eave - j, j === 0 ? TILE[0] : (i + j) % 3 === 0 ? TILE[0] : j === roofH - 1 ? TILE[2] : TILE[1]);
  }
  px.set(x0 - 3, eave - 1, TILE[0]); px.set(x0 + wd + 2, eave - 1, TILE[0]);
  // lit windows, a door now and then, lanterns under the eave
  for (let i = 2; i < wd - 3; i += 5) {
    if (wallH > 6 && r() < 0.8) { px.rect(x0 + i, base - wallH + 2, 2, 3, '#FBE7A8'); }
    if (r() < 0.5) px.rect(x0 + i, base - 3, 2, 4, '#E9A79D');
  }
  for (let i = 1; i < wd; i += 4 + Math.floor(r() * 3)) { px.set(x0 + i, eave + 1, '#EC8F84'); px.set(x0 + i, eave + 2, '#EC8F84'); }
}
/** The gate tower on the town wall. */
function gateTower(px: Px, cx: number, base: number): void {
  const wall = '#DDD6D2', wallSh = '#CEC6C3', red = '#EDB2A8', redSh = '#E19D93';
  for (let j = 0; j < 14; j++) for (let i = -34; i <= 34; i++) px.set(cx + i, base - j, j === 13 ? '#E9E3DF' : (i + j * 3) % 9 === 0 && j % 3 === 1 ? wallSh : wall);
  for (let i = -34; i <= 34; i += 4) px.rect(cx + i, base - 16, 2, 2, wall);                      // battlements
  for (let j = 0; j < 9; j++) { const half = j < 6 ? 4 : 4 - (j - 5); for (let i = -half; i <= half; i++) px.set(cx + i, base - j, '#BDB3B4'); } // archway
  const tier = (y: number, half: number, hgt: number) => {
    for (let j = 0; j < hgt; j++) for (let i = -half + 2; i <= half - 2; i++) px.set(cx + i, y - j, Math.abs(i) % 5 === 0 ? redSh : j === hgt - 2 && Math.abs(i) % 5 === 2 ? '#FBE7A8' : red);
    for (let j = 0; j < 4; j++) for (let i = -half - 3 + j * 2; i <= half + 3 - j * 2; i++) px.set(cx + i, y - hgt - j, j === 0 ? TILE[0] : (i + j) % 3 === 0 ? TILE[0] : TILE[1]);
    px.set(cx - half - 4, y - hgt - 1, TILE[0]); px.set(cx + half + 4, y - hgt - 1, TILE[0]);
    px.set(cx - half - 5, y - hgt - 2, TILE[0]); px.set(cx + half + 5, y - hgt - 2, TILE[0]);
    for (let i = -half + 1; i <= half - 1; i += 4) { px.set(cx + i, y - hgt + 1, '#EC8F84'); px.set(cx + i, y - hgt + 2, '#EC8F84'); }
  };
  tier(base - 16, 22, 8);
  tier(base - 28, 15, 7);
  px.rect(cx - 1, base - 41, 3, 2, '#F3D58E');
}
/** A pagoda on a far hill. */
function pagoda(px: Px, cx: number, base: number, tiers = 5): void {
  let y = base;
  for (let t = 0; t < tiers; t++) {
    const half = 7 - t;
    px.rect(cx - half + 2, y - 4, half * 2 - 3, 5, '#EDCDC8');
    for (let i = -half - 1; i <= half + 1; i++) px.set(cx + i, y - 5, '#BEC8D5');
    for (let i = -half + 1; i <= half - 1; i++) px.set(cx + i, y - 6, '#CDD6E0');
    px.set(cx - half - 2, y - 6, '#BEC8D5'); px.set(cx + half + 2, y - 6, '#BEC8D5');
    y -= 7;
  }
  px.vline(cx, y - 5, 6, '#E9CC8C');
}
/** A firework: dotted rays, brighter at the tips, a faint trail up to it. */
function firework(px: Px, cx: number, cy: number, rad: number, [core, tip]: string[], r: Dice): void {
  const n = 10 + Math.floor(r() * 5);
  for (let q = 0; q < n; q++) {
    const a = (q / n) * Math.PI * 2 + r() * 0.2;
    for (let d = 3; d <= rad; d += 2) {
      const droop = (d / rad) ** 2 * rad * 0.16;
      px.set(cx + Math.cos(a) * d, cy + Math.sin(a) * d * 0.96 + droop, d > rad - 3 ? tip : core);
    }
    if (rad > 11) px.set(cx + Math.cos(a + 0.3) * (rad + 3), cy + Math.sin(a + 0.3) * (rad + 3) + rad * 0.2, tip);
  }
  px.set(cx, cy, tip);
  for (let i = rad + 5; i < rad + 14; i += 4) px.set(cx, cy + i, core + '99');
}
const FIRE = [['#F3A79E', '#F8CFC9'], ['#F2CF7E', '#FAE7B4'], ['#F1B3CB', '#F9D8E4'], ['#A8D8C2', '#D2EEE1'], ['#F0B98A', '#F9DDC0']];
function lunarNewYearBack(w: number, seed: number): Px {
  const h = BACKDROP_H;
  const r = rng(seed * 31 + 21);
  const px = new Px(w, h);
  // fireworks first, so roofs and hills stand in front of them
  let k = Math.floor(r() * FIRE.length);
  for (let x = 24 + r() * 30; x < w - 16; x += 46 + r() * 56) {
    const rad = 9 + Math.floor(r() * 12);
    firework(px, Math.round(x), Math.round(rad + 4 + r() * 34), rad, FIRE[k++ % FIRE.length], r);
  }
  const tops = mountains(px, r, {
    n: Math.max(3, Math.round(w / 130)), minH: 134, maxH: 160, floor: 122, roll: 7, lit: '#EDE1E3', shade: '#E1D2D6', rim: '#CDB9C0',
    slope: [0.45, 0.85], jag: 2,
  });
  const px0 = clampI(w * (0.08 + r() * 0.2), 16, w - 16);
  pagoda(px, px0, h - tops[px0] + 2);
  // the old town: a ragged row of roofs, and the gate tower
  const street = h - 98;
  const tower = clampI(w * (0.3 + r() * 0.22), 60, w - 60);
  for (let x = -4; x < w; ) {
    const wd = 11 + Math.floor(r() * 12), wallH = 5 + Math.floor(r() * 9);
    if (!(x + wd > tower - 40 && x < tower + 40)) farHouse(px, r, x, street, wd, wallH);
    x += wd + (r() < 0.25 ? 3 + Math.floor(r() * 5) : 0);
  }
  gateTower(px, tower, street);
  for (let y = street + 1; y < h; y++) for (let x = 0; x < w; x++) px.set(x, y, y === street + 1 ? '#EDE4DC' : '#F1EAE3');
  mist(px, { from: 112, to: 66, seed });
  return px;
}

/* --------------------------------------------------- particles and creature */
const particles: ParticleSet = {
  speed: [14, 24],
  items: [
    [30, (r) => one(['a'], { a: r() < 0.6 ? '#E0574A' : '#E9B949' }), 'fall'],
    [16, (r) => one(pick(r, [['ab'], ['a', 'b'], ['a.', '.a']]), { a: '#E0574A', b: '#F27E6B' }), 'fall'],
    [16, () => one(['.a.', 'aba', '.a.'], { a: '#E9B949', b: '#FBE08A' }), 'twinkle'],
    [20, (r) => burstPx(r), 'twinkle'],
    [18, (r) => burstPx(r, true), 'twinkle'],
  ],
};
const CUB = ['.......ww....', '..rrrrwrrw...', '.ryryrwrrrw..', 'wrryrywWkrWkw', 'wryryrwrrGrrw', '.wwwwwwwkkkw.', '..y.y...www..', '..y.y....y.y.', '..k.k....k.k.'];
const CUB_PAL = { r: RED[2], y: '#F6C945', w: '#FFFFFF', W: '#FFFFFF', k: '#2B2F3A', G: '#3FA27A' };
const critter: Critter = { px: framed(CUB, CUB_PAL), faces: 1 };

export { lunarNewYearStrip };
export const art: SkinArt = { stripH: STREET_H, strip: lunarNewYearStrip, backdrop: lunarNewYearBack, particles, critter };
