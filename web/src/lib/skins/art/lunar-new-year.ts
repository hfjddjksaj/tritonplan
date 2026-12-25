// Lunar New Year: a gate hung with lanterns over a street of acts (dragon, lion, snack stalls), fireworks above the
// old town far off.
import { BACKDROP_H } from '../look';
import { Px, rng, mound, type Dice } from './px';
import {
  PEACH, T, boxOf, clampI, contour, crown, cut, flipped, framed, mist, mountains, one, pick, shuffled, smoke, soft, spots, spread,
  trunk, vegOf,
} from './kit';
import { ITEMS, clawd, script, type Pose } from './clawd';
import type { Critter, Part, ParticleSet, SkinArt, Strip } from './types';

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
  return { h: r() < 0.3 ? pick(r, ['#D9483B', '#E9B949']) : pick(r, ['#2B2F3A', '#4A3428']), s: '#F9D3B0', k: '#2B2F3A', c: '#F4A58F', n: j === '#D9483B' ? '#FFFFFF' : '#D9483B', j, y: j === '#E9B949' ? '#D9483B' : '#F6C945', p: pick(r, ['#3D4A68', '#2F3B55', '#5A3A27']), b: '#2B2F3A' };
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
  ([[-1, 0, GOLD[1]], [-2, -1, RED[2]], [-3, -2, GOLD[1]], [-2, 1, RED[2]], [-3, 2, GOLD[2]], [-4, 0, RED[1]]] as [number, number, string][]).forEach(([dx, dy, col]) => px.set(X0 + dx, yc(0) + dy, col)); // the flame on the tail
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
const DRUM = ['..ccccccccc..', '.rrrrrrrrrrr.', 'rrgrgrgrgrgrr', 'rRrrrrrrrrrRr', 'rRrrrrrrrrrRr', 'rRrrrrrrrrrRr', 'rrgrgrgrgrgrr', '.rrrrrrrrrrr.', '..ccccccccc..', '..b.......b..', '.bb.......bb.', '.b.........b.'];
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
  for (const sx of [dx - 4, dx + dw + 2]) for (let y = base - dh + 1; y <= base - 3; y++) { px.set(sx, y, RED[2]); px.set(sx + 1, y, (base - y) % 3 === 0 ? '#F6C945' : RED[2]); }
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
  [[x0, y0], [x1, y1]].forEach(([x, y], i) => { if (!posts[i]) return; px.rect(x, y - 1, 2, top - y + 2, '#7B5544'); px.vline(x, y - 1, top - y + 2, '#9C7460'); px.rect(x - 1, y - 3, 4, 2, GOLD[1]); });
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
/** A string of firecrackers, going off at the bottom. */
function crackers(px: Px, parts: Part[], r: Dice, x: number, y0: number, n: number): void {
  for (let i = 0; i < n; i++) {
    const y = y0 + i * 3, s = i % 2 ? 1 : -1;
    px.vline(x, y, 3, '#5A4636');
    px.rect(x + (s > 0 ? 1 : -2), y, 2, 2, RED[2]); px.set(x + (s > 0 ? 2 : -2), y, GOLD[1]);
  }
  const by = y0 + n * 3;
  const flash = new Px(9, 9);
  for (let q = 0; q < 8; q++) { const a = (q * Math.PI) / 4; for (const d of [1.5, 3, 4]) flash.set(4 + Math.cos(a) * d, 4 + Math.sin(a) * d, d === 4 ? '#F08A2C' : '#FBD46A'); }
  flash.set(4, 4, '#FFFFFF');
  parts.push({ type: 'blink', px: flash, x: x - 4, y: by - 4, dur: T(0.5 + r() * 0.3), delay: T(-r()) });
  smoke(parts, x, by - 2, { rise: 12, drift: 6, n: 3, dur: 2.6, cols: ['#E3E6EC', '#D2D7E0'] });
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
  for (let j = 0; j < 5; j++) for (let i = -4 + j; i < 28 - j; i++) px.set(x0 + i - 1, top - 31 - j, Math.floor((i + 40) / 4) % 2 ? (j === 4 ? '#F58A7A' : '#E0574A') : j === 4 ? '#FFFFFF' : '#F6EAD4');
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
  for (const bar of ['on', ...shuffled(r, ['on', 'on', 'blink', 'left', 'on', 'right', 'on', 'blink', 'on', 'on', 'left', 'right'] as const)] as const) {
    DANCE.forEach(({ lift }, f) => s.put(`${bar}${f as 0 | 1 | 2}`, 300, x, foot - lift));
  }
  return s.part();
}
/** Clawd on the big drum, beating it with its feet. */
function drummerOn(r: Dice, x: number, foot: number): Part {
  const s = script({ still: {}, blink: { shut: true }, down: { legs: 'folded' }, up: { legs: 'air', left: 'out', right: 'out' }, hi: { right: 'up' }, wave: { right: 'out' }, left: { look: -1 }, right: { look: 1 } });
  for (const then of shuffled(r, ['wave', 'look', 'blink', 'wave'] as const)) {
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
  const zone = [cx - 46, cx + 46];

  // ---- who stands where: every act gets a stretch of street to itself, in a different order each time
  const roomL = zone[0] - 6, roomR = w - zone[1] - 6;
  let slots: [Act, number][] = [['stalls', 64], ['dragon', 120], ['lion', 64], roomR >= 58 ? ['blossom', 34] : ['house', 56]];
  let used = slots.reduce((a, [, wd]) => a + wd, 0);
  if (roomL - used >= 44 && roomR < 58) { slots.push(['blossom', 34]); used += 34; }
  if (used > roomL) { // a narrow street: only the acts that fit, the showpieces first (dragon, lion, stalls, then the rest)
    const keep: [Act, number][] = [];
    used = 0;
    for (const act of [slots[1], slots[2], slots[0], ...slots.slice(3)]) if (used + act[1] <= roomL) { keep.push(act); used += act[1]; }
    slots = keep;
  }
  slots = shuffled(r, slots);
  const at = spread(r, slots.map(([, wd]) => wd), 6, zone[0], 0.2);
  const placed = slots.map(([what, wd], i): [Act, number, number] => [what, at[i], wd]);
  const has = (act: Act) => placed.some(([what]) => what === act);
  // what Clawd does here: a hand with the dragon; on a street too short for one the drum; a walk where there is neither
  const job = has('dragon') ? 'dragon' : has('lion') ? 'drum' : 'walk';
  const edges = [placed.length ? Math.max(2, placed[0][1] - 3) : 2]; // a post in every gap between two acts
  for (let i = 1; i < placed.length; i++) edges.push(Math.round((placed[i - 1][1] + placed[i - 1][2] + placed[i][1]) / 2));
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
  for (const s of [-1, 1]) back.sprite(STONE_LION, STONE_PAL, cx + s * 36 - 4, top - 11, { flip: s > 0 });
  for (const dx of [-26, 26]) crackers(back, late, r, cx + dx, pillarTop + 1, 8);
  [-9, 6].forEach((dx) => { back.vline(cx + dx + 3, pillarTop + 5, 2, '#5A4636'); parts.push({ type: 'sway', ...cut(one(LANTERN, LANTERN_PAL), cx + dx, pillarTop + 7, contour)!, amp: 1, dur: T(2.6 + r()), delay: T(-r() * 3) }); });
  const kid = (rows: string[], X: number, opt: { jacket?: string; flip?: boolean } = {}) => front.sprite(rows, kidPal(r, opt.jacket), X, top - rows.length + 1, { flip: !!opt.flip });
  const blossom: number[] = [];
  for (const [what, sx] of placed) {
    if (what === 'house') {
      const x0 = sx + 6, wd = 44, m = x0 + wd / 2;
      house(back, parts, r, x0, top, wd, 21 + Math.floor(r() * 3));
      kumquat(back, m - 17, top, seed + sx); kumquat(back, m + 16, top, seed + sx + 1);
      kid(r() < 0.5 ? KID : KID_UP, r() < 0.5 ? x0 - 1 : x0 + wd - 8, { flip: r() < 0.5 });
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
      parts.push({ type: 'bob', ...cut(flip ? flipped(lion) : lion, flip ? sx + 34 : sx + 2, top - 15, contour)!, dur: 0.5, delay: T(-r()) }); // it dances: up on the beat
      const drumX = flip ? sx + 2 : sx + 34, drummer = drumX + 14;
      front.sprite(DRUM, DRUM_PAL, drumX, top - 11);
      if (job === 'drum') {
        kidPal(r, '#D9483B'); // (the dice stay as they were)
        parts.push(drummerOn(rng(seed + 5), drumX + 6, top - 11));
      } else {
        kid(KID_UP, drummer, { jacket: '#D9483B' });
        front.vline(drummer, top - 11, 3, '#8A6248'); front.vline(drummer + 8, top - 11, 3, '#8A6248');
      }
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
  if (job === 'walk') clawd(back, parts, seed, { gy, item: ITEMS.packet });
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
  const tops = mountains(px, r, { n: Math.max(3, Math.round(w / 130)), minH: 134, maxH: 160, floor: 122, roll: 7, lit: '#EDE1E3', shade: '#E1D2D6', rim: '#CDB9C0', slope: [0.45, 0.85], jag: 2 });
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

export const art: SkinArt = { stripH: STREET_H, strip: lunarNewYearStrip, backdrop: lunarNewYearBack, particles, critter };
