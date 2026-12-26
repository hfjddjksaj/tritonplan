// Little New Year in a Jiangnan water town: a week before the Spring Festival every house is turned inside out and cleaned.
// Batik quilts on bamboo racks, a tub full of suds, the furniture out on the quay with the cat asleep on it, paper-cuts for
// the windows, a stall with malt candy. White walls, slate roofs. Clawd has the beam of the porch to dust.
import { BACKDROP_H } from '../look';
import { Px, rng, type Dice } from './px';
import { T, boxOf, clampI, cut, fillBelow, flipped, hillLine, lay, mist, one, pick, roundTrees, shuffled, soft, spread, type Piece } from './kit';
import { BANG, CELL, pose, script, type Pose } from './clawd';
import { act, inOrder } from './stage';
import { FEET, HAIRS, KID_FEET, KID_WAIST, SKINS, WAIST, kid, person, who, type KidLook, type Look, type Outfit, type Who } from './folk';
import type { Beat, Critter, Part, ParticleSet, SkinArt, Strip } from './types';

/** Taller than a season's strip: the house with its gables, and a canal in front of it all. */
const YARD_H = 102;
const G = YARD_H - 12, top = G - 1; // the first row of the paving, and the row that feet stand on

const WALL = ['#D3DBE1', '#E4E9EB', '#F3F5F2', '#FFFFFC'];
const SLATE = ['#4C5B6A', '#637584', '#7D8F9B', '#9BABB5', '#C6D0D6'];
const COBALT = ['#2F569F', '#3E6CBC', '#5C89CF', '#A6C2EC', '#EAF1FC'];
const BAMBOO = ['#3E6E4C', '#5C9160', '#86B577', '#B6D69A'];
const POLE = ['#8F9A62', '#BAC287', '#DDE2B4'];
const WOOD = ['#69574D', '#877162', '#A58C76', '#CBB59B'];
const VERM = ['#B5372C', '#DA5140'];
const AMBER = ['#B97A2E', '#E3A94C', '#F5D48C', '#FFF3D6'];
const STONE = ['#8995A0', '#A5B0B8', '#C2CACF', '#DCE1E3'];
const WATER = ['#6C87AE', '#92AACB', '#C6D4E8'];
const GLAZE = ['#6F4E3E', '#92694F', '#B98A67'];
const AWNING = '#F6F8EC', AWNING_SHADE = '#E3EAD8';
const WHITE = '#FFFFFF', INK = '#2B2F3A', WEB = '#AEB9C2';

/** The line around things here: a deeper shade of the thing's own colour, never black. */
function line(c: string): string {
  if (c.length > 7 || c === WEB) return ''; // dust has no edge, and a thread is a line itself
  if (WALL.includes(c)) return '#8D9AA6';
  if (SLATE.includes(c)) return c === SLATE[4] || c === SLATE[3] ? '#7D8D99' : '#434F5B';
  if (COBALT.includes(c)) return c === COBALT[4] || c === COBALT[3] ? '#5B7FBE' : '#2C4E92';
  if (c === WHITE) return '#8FA3C0';
  if (POLE.includes(c)) return '#79834F';
  if (STONE.includes(c)) return '#7B8893';
  if (c === AWNING || c === AWNING_SHADE) return '#8FA67C';
  if (AMBER.includes(c)) return '#A4692A';
  if (c === SKINS[0] || c === SKINS[1] || c === '#F2A08E') return '#B5734C';
  return soft(c);
}
type Spot = [x: number, y: number];

/* ------------------------------------------------------------- white walls */
/** Tiles along the top of a wall from xa to xb, their first row at y; the ends that are free turn up. */
function coping(px: Px, xa: number, xb: number, y: number, left = true, right = true): void {
  for (let x = xa; x <= xb; x++) {
    const k = (x - xa) % 3;
    px.set(x, y, SLATE[0]).set(x, y + 1, k === 0 ? SLATE[1] : SLATE[3]).set(x, y + 2, k === 0 ? SLATE[0] : SLATE[2]).set(x, y + 3, k === 1 ? SLATE[4] : SLATE[1]);
  }
  if (left) px.set(xa - 1, y, SLATE[0]).set(xa - 2, y - 1, SLATE[0]).set(xa - 2, y - 2, SLATE[0]).rect(xa, y - 1, 2, 1, SLATE[1]).set(xa - 1, y + 3, SLATE[1]);
  if (right) px.set(xb + 1, y, SLATE[0]).set(xb + 2, y - 1, SLATE[0]).set(xb + 2, y - 2, SLATE[0]).rect(xb - 1, y - 1, 2, 1, SLATE[1]).set(xb + 1, y + 3, SLATE[1]);
}
const PAPER_CUT = ['....rrr....', '..rr.r.rr..', '.r.rrrrr.r.', '.rrr.r.rrr.', 'r.r.rrr.r.r', 'rrrrr.rrrrr', 'r.r.rrr.r.r', '.rrr.r.rrr.', '.r.rrrrr.r.', '..rr.r.rr..', '....rrr....'];
const SMALL_CUT = ['.r.r.', 'rrrrr', '.r.r.', 'rrrrr', '.r.r.'];
/** A window of lattice, 11 by 11, with a paper-cut on it or without. */
function lattice(px: Px, x: number, y: number, cutOut: boolean): void {
  px.rect(x, y, 11, 11, SLATE[1]).rect(x + 1, y + 1, 9, 9, '#FBF6E6');
  for (const k of [3, 7]) px.vline(x + k, y + 1, 9, WOOD[3]).hline(x + 1, y + k, 9, WOOD[3]);
  if (cutOut) px.rect(x + 3, y + 3, 5, 5, '#FBF6E6').sprite(SMALL_CUT, { r: VERM[1] }, x + 3, y + 3);
}
/** Whitewash that has seen some rain: a wall from y0 down to the ground. */
function whitewash(px: Px, r: Dice, xa: number, xb: number, y0: number, y1 = top): void {
  for (let x = xa; x <= xb; x++) px.vline(x, y0, y1 - y0 + 1, x > xb - 3 ? WALL[1] : x === xa ? WALL[3] : WALL[2]);
  for (let i = 0; i < (xb - xa) / 5; i++) px.vline(xa + 1 + Math.floor(r() * (xb - xa - 2)), y0, 2 + Math.floor(r() * 7), WALL[1]);
  for (let i = 0; i < (xb - xa) / 9; i++) {
    const x = xa + 2 + Math.floor(r() * (xb - xa - 7)), y = y1 - 5 - Math.floor(r() * 6);
    px.hline(x, y, 3 + Math.floor(r() * 3), WALL[0]).hline(x + 1, y + 1, 2, WALL[0]);
  }
}

const HALF = 27; // the house's walls
/** The house on (cx, top): a wall that climbs in steps, tiles on every step, a round window with the finest paper-cut of the street. */
function house(px: Px, r: Dice, cx: number): void {
  const steps: [half: number, y: number][] = [[HALF, top - 45], [19, top - 59], [11, top - 72]];
  for (const [half, y] of steps) whitewash(px, r, cx - half, cx + half, y);
  steps.forEach(([half, y], i) => { // painted lines under the tiles, then the tiles
    const inner = steps[i + 1]?.[0];
    const from = (s: number) => (inner === undefined ? -half : s < 0 ? -half : inner + 1), to = (s: number) => (inner === undefined ? half : s < 0 ? -inner - 1 : half);
    for (const s of inner === undefined ? [0] : [-1, 1]) {
      const a = cx + from(s), b = cx + to(s);
      px.hline(a, y + 1, b - a + 1, WALL[3]).hline(a, y + 2, b - a + 1, SLATE[4]).hline(a, y + 4, b - a + 1, SLATE[4]);
      coping(px, a - (s <= 0 ? 1 : 0), b + (s >= 0 ? 1 : 0), y - 3, s <= 0, s >= 0);
    }
  });
  for (const s of [-1, 1]) px.vline(cx + s * HALF, top - 40, 36, s < 0 ? WALL[3] : WALL[0]);
  // the ridge ornament
  px.rect(cx - 1, top - 78, 3, 2, SLATE[1]).set(cx, top - 79, SLATE[1]);
  // the moon window
  const wy = top - 46;
  px.disc(cx + 0.5, wy + 0.5, 10.6, SLATE[1]).disc(cx + 0.5, wy + 0.5, 9.4, SLATE[4]).disc(cx + 0.5, wy + 0.5, 8.4, SLATE[2]).disc(cx + 0.5, wy + 0.5, 7.4, '#FBF6E6');
  for (const k of [-7, 7]) px.vline(cx + k, wy - 2, 5, WOOD[3]).hline(cx - 2, wy + k, 5, WOOD[3]);
  px.sprite(PAPER_CUT, { r: VERM[1] }, cx - 5, wy - 5);
  // small windows either side of the door
  for (const s of [-1, 1]) {
    const x = cx + s * 19 - 5;
    lattice(px, x, top - 32, true);
    px.hline(x - 1, top - 34, 13, SLATE[1]).hline(x - 1, top - 33, 13, SLATE[3]).hline(x - 1, top - 21, 13, SLATE[4]);
  }
  // the door under its own small roof
  px.rect(cx - 9, top - 24, 19, 24, SLATE[4]).rect(cx - 8, top - 24, 1, 24, SLATE[3]).rect(cx + 8, top - 24, 1, 24, SLATE[3]);
  px.rect(cx - 6, top - 20, 13, 20, SLATE[0]).rect(cx - 5, top - 19, 5, 18, SLATE[1]).rect(cx + 1, top - 19, 5, 18, SLATE[1]);
  for (const s of [-1, 1]) px.rect(cx + (s < 0 ? -4 : 2), top - 17, 3, 6, SLATE[2])
    .rect(cx + (s < 0 ? -4 : 2), top - 8, 3, 5, SLATE[2]).set(cx + s, top - 10, AMBER[1]).set(cx + s, top - 9, AMBER[0]);
  coping(px, cx - 11, cx + 11, top - 29);
  px.hline(cx - 9, top - 25, 19, SLATE[0]);
  px.hline(cx - 9, top - 1, 19, STONE[3]).hline(cx - 11, top, 23, STONE[2]);
  for (const s of [-1, 1]) pot(px, cx + s * 16);
  for (let x = -HALF; x <= HALF; x++) if (Math.abs(x) > 11 && !px.get(cx + x, top + 1)) px.set(cx + x, top, (x + 60) % 7 === 0 ? STONE[0] : STONE[1]);
}
/** An orchid in a glazed pot. */
function pot(px: Px, x: number): void {
  px.sprite(['..l....l..', '...l..l...', '.l..ll..l.', '..l.gl.l..', '...gglg...', '....gg....'], { l: BAMBOO[2], g: BAMBOO[0] }, x - 5, top - 10);
  px.sprite(['bbbbbb', '.bwbB.', '.bbbB.', '..bB..'], { b: COBALT[1], w: COBALT[4], B: COBALT[0] }, x - 3, top - 4);
}

const PORCH = 44;
const COBWEB = ['wwwwwwwww', 'ww..w..w.', 'w.w.w.w..', 'w..ww....', 'wwwww....', 'w..w.....', 'w.w......', 'ww.......', 'w........'];
/** An open porch leaning on the house, `dir` of it; its beam has not been dusted since last year. Returns the room Clawd has. */
function porch(px: Px, r: Dice, x0: number, dir: number): Spot {
  const x1 = x0 + PORCH - 1, out = dir > 0 ? x1 : x0, by = top - 37;
  px.rect(x0, by, PORCH, top - by + 1, '#EEF1F0');
  for (let y = by + 6; y < top - 5; y += 4) for (let x = x0 + ((y >> 2) % 2) * 5 + 2; x < x1 - 4; x += 10) if (r() < 0.45) px.hline(x, y, 5, '#DDE4E7');
  px.rect(x0, top - 3, PORCH, 4, STONE[2]).hline(x0, top - 3, PORCH, STONE[3]);
  for (let x = x0 + 8; x < x1; x += 11) px.vline(x, top - 2, 3, STONE[1]);
  // tiles, in columns, round ends along the eave
  const a = dir > 0 ? x0 : x0 - 4, n = PORCH + 4;
  for (let i = 0; i < n; i++) {
    const c = [SLATE[0], SLATE[2], SLATE[3], SLATE[1]][i % 4], X = a + i;
    px.vline(X, by - 13, 10, c); if (i % 4 === 1 || i % 4 === 2) for (let y = by - 11; y < by - 4; y += 3) px.set(X, y, SLATE[1]);
    px.set(X, by - 3, i % 4 === 1 || i % 4 === 2 ? SLATE[4] : SLATE[1]); if (i % 4 === 1 || i % 4 === 2) px.set(X, by - 2, SLATE[2]);
  }
  px.hline(a, by - 14, n, SLATE[0]).hline(a, by - 15, n, SLATE[1]);
  for (let i = 3; i < n - 2; i += 6) px.rect(a + i, by - 16, 3, 1, SLATE[2]);
  { const e = dir > 0 ? a + n : a - 1; px.set(e, by - 15, SLATE[0]).set(e + dir, by - 16, SLATE[0]).set(e + dir, by - 17, SLATE[0]); }
  // rafters, the beam, the post on its stone
  for (let i = 2; i < PORCH - 2; i += 5) px.rect(x0 + i, by - 2, 2, 2, WOOD[2]);
  px.rect(x0, by, PORCH, 5, WOOD[1]).hline(x0, by, PORCH, WOOD[2]).hline(x0, by + 4, PORCH, WOOD[0]);
  for (let i = 0; i < 6; i++) px.hline(x0 + 3 + Math.floor(r() * (PORCH - 12)), by + 1 + Math.floor(r() * 3), 4 + Math.floor(r() * 4), '#8F8279');
  const post = dir > 0 ? out - 2 : out;
  px.rect(post, by + 5, 3, top - by - 6, WOOD[1]).vline(post, by + 5, top - by - 6, WOOD[2]);
  px.rect(post - (dir > 0 ? 1 : 0), top - 2, 4, 3, STONE[1]).hline(post - (dir > 0 ? 1 : 0), top - 2, 4, STONE[3]);
  const web = (x: number, flip: boolean) => px.sprite(COBWEB, { w: WEB }, x, by + 5, { flip });
  web(x0 + (dir > 0 ? 0 : 3), false); web(x1 - 8 - (dir > 0 ? 3 : 0), true);
  return dir > 0 ? [x0 + 1, x1 - 4] : [x0 + 4, x1 - 1];
}

/* ------------------------------------------------------------------- batik */
const FLOWER = ['.w.w.', 'ww.ww', '..w..', 'ww.ww', '.w.w.'], FISH = ['..www..w', '.w.wwww.', 'wwwwwww.', '..www..w'], SPRIG = ['w...w', '.w.w.', '..w..', 'w.w.w', '.www.', '..w..'];
/** A piece of batik: white on cobalt, or cobalt on white. A line inside its edge, a border at the foot. */
function batik(px: Px, x: number, y: number, w: number, h: number, design: number): void {
  const pale = design === 4, [cloth, fold, ink] = pale ? [COBALT[4], '#D3E0F5', COBALT[1]] : [COBALT[1], COBALT[0], COBALT[4]];
  const mid = (w - 1) / 2;
  for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) {
    if (j === h - 1 && (i + 2) % 7 < 2) continue; // it hangs in folds
    px.set(x + i, y + j, j === 0 ? (pale ? WHITE : COBALT[2]) : i > w - 3 || (i % 7 === 6 && j > 4) ? fold : cloth);
  }
  const stamp = (rows: string[], cx: number, cy: number) => rows.forEach((s, j) => [...s].forEach((ch, i) => {
    const X = Math.round(cx - s.length / 2 + i + 0.01), Y = cy + j;
    if (ch === 'w' && X > 1 && X < w - 2 && Y < h - 6 && Y > 1) px.set(x + X, y + Y, ink);
  }));
  const foot = h - 5; // the border: a line, teeth, a line
  for (let i = 1; i < w - 1; i++) { px.set(x + i, y + foot, ink); if (i % 3 !== 0) px.set(x + i, y + foot + 2, ink); }
  if (design === 0 || design === 4) for (let j = 3, k = 0; j < h - 8; j += 5, k++) for (let c = mid - 24 + (k % 2) * 4; c < w + 4; c += 8) stamp(FLOWER, c + 0.5, j);
  if (design === 1) for (let j = 3; j < h - 6; j += 2) for (let i = 2 + ((j >> 1) % 2); i < w - 2; i += 3) px.set(x + i, y + j, ink);
  if (design === 2) for (let j = 4, k = 0; j < h - 8; j += 7, k++) stamp(k % 2 ? FISH.map((s) => [...s].reverse().join('')) : FISH, mid + 0.5, j);
  if (design === 3) for (let j = 3; j < h - 9; j += 8) { stamp(SPRIG, mid + 0.5, j); for (let i = 2; i < w - 2; i += 2) if (j + 7 < h - 6) px.set(x + i, y + j + 7, ink); }
}
/** Something that hangs: the foot of it swings further than the rest. */
function hang(parts: Part[], p: Piece, r: Dice, dur = T(3 + r() * 1.6)): void {
  const c = p.px.h >> 1, delay = T(-r() * 5);
  for (const [y0, y1, amp] of [[0, c, 1], [c, p.px.h, 2]] as const) {
    const o = new Px(p.px.w, y1 - y0);
    for (let y = y0; y < y1; y++) for (let x = 0; x < p.px.w; x++) o.set(x, y - y0, p.px.get(x, y));
    parts.push({ type: 'sway', px: o, x: p.x, y: p.y + y0, amp, dur, delay });
  }
}
/** A bamboo pole, upright or across. */
function pole(px: Px, x: number, y: number, len: number, across = false): void {
  for (let i = 0; i < len; i++) for (const k of [0, 1]) px.set(across ? x + i : x + k, across ? y + k : y + i, i % 9 === 4 ? POLE[0] : k ? POLE[1] : POLE[2]);
}

/* ------------------------------------------------------------- the people */
const CLOTHES: Outfit[] = [
  ['#5F7FB8', '#46649C', '#EAF1FC', '#4B5566', '#3A4352'], ['#7F9B74', '#64805B', '#F1EBD2', '#565F6B', '#444C57'], ['#8C8FA8', '#70738D', '#F4F1E6', '#4B4F63', '#3B3F51'],
  ['#E8DFCB', '#CDC1A8', '#5C89CF', '#5B6C7B', '#435160'], ['#B98F86', '#9B726A', '#F6EBDD', '#5A5461', '#48424E'], ['#6A8E97', '#517480', '#F1EBD2', '#4E565F', '#3D454E'],
];
const dressed = (r: Dice, more: Partial<Who> = {}): Who => {
  const w = who(r, pick(r, CLOTHES), { h: pick(r, [COBALT[1], '#8C8FA8', '#7F9B74', '#E8DFCB']), H: COBALT[0], n: '#F2F0E8', ...more });
  return w.e === HAIRS[1] || w.e.startsWith('#3B') ? { ...w, e: '#45404D' } : w; // black hair in this light: a step paler, for the words above it
};
const STRAW: Partial<Who> = { h: AMBER[2], H: AMBER[1], t: COBALT[1] };
const HEADS: Look['head'][] = ['bun', 'bare', 'scarf', 'scarf', 'knit', 'bare', 'bun', 'cap'];
const grown = (r: Dice, look: Partial<Look> = {}, more: Partial<Who> = {}): Px => person(dressed(r, more), {
  head: pick(r, HEADS), body: pick(r, ['jacket', 'jacket', 'apron', 'shirt']), line, ...look,
});
const child = (r: Dice, look: Partial<KidLook> = {}): Px => kid(dressed(r), { head: pick(r, ['buns', 'tuft', 'tiger', 'tails', 'knit']), body: 'jacket', line, ...look });
/** Puts somebody on the ground with the middle at x. */
const stand = (on: Px, p: Px, x: number, foot = top) => lay(on, p, x - WAIST, foot - FEET);
const standKid = (on: Px, p: Px, x: number, foot = top) => lay(on, p, x - KID_WAIST, foot - KID_FEET);

const BOWL = ['wwwwwww', '.bwbwb.', '..www..'], BOWL_PAL = { w: COBALT[4], b: COBALT[1] };
/** A stack of bowls, never quite straight, its lowest at y. */
const bowls = (px: Px, x: number, y: number, n: number, r: Dice) => { for (let i = 0; i < n; i++) px.sprite(BOWL, BOWL_PAL, x + (i && r() < 0.5 ? (r() < 0.5 ? 1 : -1) : 0), y - i * 3); };
const DUST = ['#D9DEE2', '#C7CED4'];
/** Dust or steam that leaves a place for good, a little at a time. */
function puffs(late: Part[], x: number, y: number, { n = 3, rise = 9, drift = 6, dur = 2.4, cols = DUST } = {}): void {
  for (let i = 0; i < n; i++) {
    const rad = 1.3 + (i % 2) * 0.7, s = Math.ceil(rad * 2) + 1;
    late.push({
      type: 'puff', px: new Px(s, s).disc(s / 2, s / 2, rad, cols[i % cols.length]), x, y: y - (i % 3) * 3, rise, drift, dur,
      delay: +(-(i / n) * dur).toFixed(2), at: (i + 0.5) / n,
    });
  }
}
const BUBBLE = [['.bb.', 'bw.b', 'b..b', '.bb.'], ['.bbb.', 'bw..b', 'b...b', 'b...b', '.bbb.'], ['bb', 'bb']];
function bubbles(late: Part[], r: Dice, x0: number, x1: number, y: number, n: number): void {
  for (let i = 0; i < n; i++) late.push({
    type: 'puff', px: one(BUBBLE[i % 3], { b: i % 2 ? COBALT[3] : '#93BFD0', w: WHITE }),
    x: Math.round([x0, (x0 + x1) / 2, x1][i % 3] + (r() - 0.5) * 3), y, rise: 20 + Math.floor(r() * 16), drift: Math.round((r() - 0.5) * 8),
    dur: T(4.5 + r() * 2.5), delay: T(-r() * 7), at: T((i % 4) / 4 + 0.1),
  });
}

/* ------------------------------------------------------- what is going on */
/** Quilts in the sun over a bamboo rack, and somebody who beats the dust out of the last one. 78 wide. */
function quilts(back: Px, parts: Part[], late: Part[], r: Dice, x0: number): void {
  const y = top - 37, long = 60;
  for (const x of [x0 + 5, x0 + long - 6]) {
    back.line(x - 5, top, x + 2, y - 4, POLE[1])
      .line(x - 4, top, x + 3, y - 4, POLE[0]).line(x + 6, top, x - 1, y - 4, POLE[1]).line(x + 7, top, x, y - 4, POLE[0])
      .rect(x - 1, y + 2, 4, 2, WOOD[1]);
  }
  pole(back, x0, y, long, true);
  const order = shuffled(r, [0, 1, 2, 3, 4]), wide = shuffled(r, [15, 17, 13]);
  let x = x0 + 5;
  wide.forEach((w, i) => { const p = new Px(w + 2, 34), h = 25 + ((i * 3 + wide[0]) % 5); batik(p, 1, 1, w, h, order[i]); hang(parts, cut(p, x - 1, y - 2, line)!, r); x += w + 2; });
  const wearing = dressed(r), X = x0 + long + 8, hit = X - 11;
  const beat = (up: number) => person(wearing, { head: 'scarf', body: 'apron', face: 'left', line, left: up === 0 ? 'high' : up === 1 ? 'wave' : 'out', right: 'hip' });
  [0, 1, 2].forEach((of) => {
    const p = new Px(34, 34), P = beat(of); lay(p, P, 14, 12);
    const at: Spot = [[17, 17], [16, 20], [15, 23]][of] as Spot, to: Spot = [[13, 9], [8, 14], [6, 23]][of] as Spot;
    p.line(at[0], at[1], to[0], to[1], WOOD[1]); p.sprite(['.www.', 'w.w.w', 'ww.ww', 'w.w.w', '.www.'], { w: WOOD[2] }, to[0] - 3 - (of === 2 ? 1 : 0), to[1] - 4 + (of === 2 ? 2 : 0));
    parts.push({ type: 'frame', px: p, x: X - 21, y: top - 28, of, n: 3, dur: 1.2 });
  });
  puffs(late, hit, top - 18, { n: 4, rise: 12, drift: 9, dur: 2.4 });
}

/** Lengths of batik from the dyer's, hung out from a frame as high as the roofs. 57 wide. */
function lengths(back: Px, front: Px, parts: Part[], r: Dice, x0: number): void {
  const y = top - 72, n = 4;
  for (const x of [x0 + 1, x0 + 50]) { pole(back, x, y - 4, top - y + 5); back.rect(x - 1, top - 3, 4, 4, STONE[1]).hline(x - 1, top - 3, 4, STONE[3]); }
  pole(back, x0 - 2, y, 57, true);
  back.rect(x0, y - 1, 3, 4, WOOD[1]).rect(x0 + 49, y - 1, 3, 4, WOOD[1]);
  const order = shuffled(r, [0, 1, 2, 3, 4]);
  for (let i = 0; i < n; i++) {
    const p = new Px(14, 66), h = 48 + ((i * 5 + order[0] * 3) % 11);
    batik(p, 1, 1, 11, h, order[i]);
    hang(parts, cut(p, x0 + 2 + i * 12, y - 2, line)!, r, T(3.4 + r() * 1.2));
  }
  // somebody with a forked pole, somebody who plays hide-and-seek
  const p = grown(r, { left: 'high', right: 'hip', face: 'up', head: 'bun' });
  stand(front, p, x0 + 34); front.vline(x0 + 34 - 5, top - 40, 33, POLE[0]).set(x0 + 28, top - 41, POLE[0]).set(x0 + 30, top - 41, POLE[0]);
  parts.push({ type: 'pace', px: child(r, { left: 'up', right: 'up', face: 'laugh' }), x: x0 + 9, y: top - KID_FEET, dur: T(3 + r()), delay: T(-r() * 3) });
}

/** The tub: pots, bowls and suds, two at it. 58 wide. */
function tub(mid: Px, parts: Part[], late: Part[], r: Dice, x0: number): void {
  const m = x0 + 22;
  [[-9, 'scarf'], [8, 'bun']].forEach(([dx, head], i) => parts.push({
    type: 'bob', px: grown(r, { head: head as 'bun', body: 'shirt', left: 'hold', right: 'hold' }), x: m + (dx as number) - WAIST, y: top - FEET - 9,
    dur: 0.9, delay: T(-i * 0.45),
  }));
  const t = new Px(40, 22);
  for (let x = 0; x < 34; x++) {
    const lean = Math.abs(x - 16.5) > 15 ? 2 : 0;
    for (let y = lean ? 0 : 0; y < 11 - (Math.abs(x - 16.5) > 15.5 ? 4 : 0); y++) t.set(3 + x, 9 + y, y === 0
      ? WOOD[3]
      : y === 3 || y === 8 ? SLATE[1] : x % 5 === 0 ? WOOD[1] : x > 27 ? WOOD[1] : WOOD[2]);
  }
  for (let x = 2; x < 32; x++) {
    const h = Math.round(2.2 + 1.1 * Math.sin(x * 0.55) + 1.1 * Math.sin(x * 1.3 + 1));
    for (let y = 0; y < h; y++) t.set(3 + x, 8 - y, y === h - 1 && (x * 3) % 4 ? WHITE : (x + y * 2) % 5 === 0 ? COBALT[3] : COBALT[4]);
  }
  t.sprite(['..w.', '.wbw', 'wbw.', '.w..'], BOWL_PAL, 18, 2);
  parts.push({ type: 'bob', px: cut(t, 0, 0, line)!.px, x: m - 18, y: top - 14, dur: 1.8, delay: T(-r()) });
  bubbles(late, r, m - 17, m + 17, top - 14, 6); // up between the two and beside them
  // washed: bowls in stacks on a board, a pot upside down to dry
  const X = x0 + 42;
  mid.rect(X - 1, top - 4, 17, 2, WOOD[2]).hline(X - 1, top - 4, 17, WOOD[3]).vline(X, top - 2, 3, WOOD[0]).vline(X + 14, top - 2, 3, WOOD[0]);
  bowls(mid, X - 1, top - 7, 4 + Math.floor(r() * 2), r); bowls(mid, X + 8, top - 7, 2 + Math.floor(r() * 2), r);
}

const CAT = ['.........g...g.', '.........gg.gg.', '..ggGgg..ggGgg.', '.gGgGgGgggGgGgg', 'ggGgGgGggkkgkkg', 'ggggggggggwpwg.', 'gGgGggggwwwwwg.', '.wwgggggwwgww..'];
const CAT_PAL = { w: '#F4F2EA', g: '#8D98A4', G: '#6B7783', k: '#434D58', p: '#E08E86' };
/** The furniture is out on the quay: a table, a chair on it, a chest, a rolled mat, and on top of all that the cat. 52 wide. */
function furniture(mid: Px, parts: Part[], r: Dice, x0: number): void {
  const t = (x: number, y: number, w: number, h: number) => {
    mid.rect(x, y, w, 3, WOOD[2]).hline(x, y, w, WOOD[3]).hline(x + 1, y + 3, w - 2, WOOD[0]);
    for (const X of [x + 1, x + w - 3]) mid.rect(X, y + 3, 2, h - 3, WOOD[1]).vline(X, y + 3, h - 3, WOOD[2]);
  };
  t(x0 + 2, top - 17, 30, 18); // the big square table
  for (let i = 0; i < 3; i++) mid.hline(x0 + 8 + i * 7, top - 13, 4, WOOD[1]);
  // under it a basket, on it a chair and a chest
  mid.sprite(['.pppppppp.', 'pqpqpqpqpq', 'qpqpqpqpqp', 'pqpqpqpqpq', '.qpqpqpqp.', '.PPPPPPPP.'], { p: POLE[1], q: POLE[2], P: POLE[0] }, x0 + 12, top - 5);
  mid.rect(x0 + 4, top - 28, 14, 11, SLATE[1]).rect(x0 + 5, top - 27, 12, 9, SLATE[2]).hline(x0 + 4, top - 24, 14, SLATE[0]).rect(x0 + 10, top - 25, 2, 3, AMBER[1]);
  mid.rect(x0 + 21, top - 33, 2, 16, WOOD[1])
    .rect(x0 + 29, top - 33, 2, 16, WOOD[1]).hline(x0 + 20, top - 34, 12, WOOD[2]).hline(x0 + 21, top - 30, 10, WOOD[2])
    .rect(x0 + 25, top - 30, 2, 6, WOOD[2]).rect(x0 + 20, top - 24, 12, 2, WOOD[2]).hline(x0 + 20, top - 24, 12, WOOD[3])
    .hline(x0 + 22, top - 19, 8, WOOD[2]);
  // a rolled mat and a wardrobe beside it
  for (let y = 0; y < 34; y++) for (let x = 0; x < 5; x++) mid.set(x0 + 35 + x, top - y, y === 9 || y === 25 ? COBALT[1] : x === 4 ? POLE[0] : (y + x) % 3 === 0 ? POLE[1] : POLE[2]);
  mid.rect(x0 + 36, top - 34, 3, 1, POLE[0]);
  mid.rect(x0 + 41, top - 12, 11, 13, WOOD[2]).hline(x0 + 41, top - 12, 11, WOOD[3]).vline(x0 + 51, top - 11, 12, WOOD[1]);
  for (const y of [top - 9, top - 4]) mid.rect(x0 + 42, y, 9, 4, WOOD[1]).rect(x0 + 43, y + 1, 7, 2, WOOD[2]).set(x0 + 46, y + 1, AMBER[1]);
  mid.rect(x0 + 42, top - 16, 9, 4, COBALT[4]).hline(x0 + 42, top - 14, 9, COBALT[1]).rect(x0 + 43, top - 19, 7, 3, COBALT[1]).hline(x0 + 44, top - 18, 5, COBALT[3]); // folded cloth on it
  const cat = new Px(18, 10).sprite(CAT, CAT_PAL, 1, 1).outline('#56616D');
  parts.push({ type: 'bob', px: cat, x: x0 + 3, y: top - 37, dur: T(2.6 + r()), delay: T(-r() * 2) });
  parts.push({ type: 'sway', px: one(['gg.', '.gg', '.Gg', '.gg', '.Gg', 'gg.', 'w..'], { g: '#8D98A4', G: '#6B7783', w: '#F4F2EA' }), x: x0 + 3, y: top - 30, amp: 1, dur: 2.2, delay: 0 });
}

/** The neighbours' window: one up the ladder with a paper-cut, one below who says a bit to the left. 62 wide. */
function windowDressing(mid: Px, front: Px, parts: Part[], r: Dice, x0: number): void {
  const y0 = top - 41;
  whitewash(mid, r, x0 + 2, x0 + 47, y0);
  mid.hline(x0 + 2, y0 + 1, 46, WALL[3]).hline(x0 + 2, y0 + 2, 46, SLATE[4]);
  // a roof of tiles towards us
  for (let y = 0; y < 11; y++) for (let x = y < 9 ? 2 - Math.floor(y / 3) : -1; x < 48 + Math.floor(y / 3); x++) {
    const k = (x + 40) % 4;
    mid.set(x0 + x, y0 - 11 + y, y === 10 ? (k === 1 || k === 2 ? SLATE[4] : SLATE[1]) : k === 0 ? SLATE[0] : k === 3 ? SLATE[1] : y % 3 === 2 ? SLATE[1] : k === 1 ? SLATE[2] : SLATE[3]);
  }
  mid.rect(x0 + 2, y0 - 13, 46, 2, SLATE[0]).hline(x0 + 2, y0 - 13, 46, SLATE[1]); for (const s of [x0 + 1, x0 + 48]) mid.set(s, y0 - 14, SLATE[0]).set(s, y0 - 13, SLATE[0]);
  // two casements of lattice: one is done
  for (const [i, x] of [x0 + 6, x0 + 26].entries()) {
    mid.rect(x, y0 + 7, 18, 18, WOOD[1]).rect(x + 1, y0 + 8, 16, 16, '#FBF6E6').vline(x + 8, y0 + 8, 16, WOOD[1]).vline(x + 9, y0 + 8, 16, WOOD[1]);
    for (const k of [3, 6, 11, 14]) mid.vline(x + k, y0 + 8, 16, WOOD[3]); for (const k of [4, 8, 12]) mid.hline(x + 1, y0 + 7 + k, 16, WOOD[3]);
    if (!i) { mid.disc(x + 9, y0 + 16, 6.4, '#FBF6E6'); mid.sprite(PAPER_CUT, { r: VERM[1] }, x + 4, y0 + 11); }
    mid.hline(x - 1, y0 + 25, 20, SLATE[3]);
  }
  mid.rect(x0 + 2, top - 3, 46, 4, STONE[2]).hline(x0 + 2, top - 3, 46, STONE[3]);
  const lx = x0 + 33; // the ladder
  front.line(lx - 5, top, lx - 2, y0 + 26, POLE[0]).line(lx + 5, top, lx + 2, y0 + 26, POLE[0]);
  for (let y = top - 2; y > y0 + 27; y -= 3) { const h = Math.round(5 - ((top - y) / 21) * 3); front.hline(lx - h, y, h * 2, POLE[1]); }
  const up = new Px(15, 25); lay(up, grown(r, { head: 'bun', body: 'jacket', left: 'high', right: 'high', face: 'up' }), 0, 7);
  up.sprite(['..rrr..', '.r.r.r.', 'rrr.rrr', 'r.rrr.r', 'rrr.rrr', '.r.r.r.', '..rrr..'], { r: VERM[1] }, WAIST - 3, 1);
  parts.push({ type: 'pace', px: up, x: lx - WAIST - 2, y: top - 9 - FEET - 7, dur: 4, delay: 0 });
  stand(front, grown(r, { right: 'wave', left: 'hip', face: 'up' }), x0 + 53);
}

/** Paper, scissors, and what is done hung up to look at. 44 wide. */
function paperCuts(mid: Px, front: Px, parts: Part[], r: Dice, x0: number): void {
  for (const x of [x0 + 3, x0 + 38]) pole(mid, x, top - 41, 42);
  for (let i = 0; i <= 33; i++) mid.set(x0 + 5 + i, top - 38 + Math.round(2.4 * Math.sin((i / 33) * Math.PI)), WEB);
  [[8, 0], [18, 1], [28, 0]].forEach(([dx, k], i) => {
    const p = new Px(9, 11);
    p.rect(0, 0, 9, 10, '#FFFDF6').hline(0, 10, 9, '#DDD8CB');
    p.sprite(k
      ? ['r.rrr.r', '.rr.rr.', 'rr.r.rr', 'r.rrr.r', 'rr.r.rr', '.rr.rr.', 'r.rrr.r']
      : ['...r...', '.rrrrr.', '.r.r.r.', 'rrr.rrr', '.r.r.r.', '.rrrrr.', '...r...'], { r: VERM[1] }, 1, 1);
    parts.push({ type: 'sway', px: cut(p, 0, 0, () => '#A9B2B8')!.px, x: x0 + dx - 1, y: top - 37 + (i === 1 ? 1 : 0), amp: 1, dur: T(2.6 + r()), delay: T(-r() * 3) });
  });
  [0, 1, 2].forEach((of) => parts.push({ type: 'frame', px: SNIP[of], x: x0 + 27, y: top - 16, of, n: 3, dur: 0.9 }));
  stand(mid, grown(r, { head: 'bun', body: 'jacket', left: 'hold', right: 'fore' }), x0 + 21, top - 5);
  front.rect(x0 + 6, top - 9, 30, 2, WOOD[2]).hline(x0 + 6, top - 9, 30, WOOD[3]); // the table
  for (let x = 0; x < 28; x++) front.vline(x0 + 7 + x, top - 7, x % 7 === 6 ? 5 : 6, x % 7 === 6 ? COBALT[0] : COBALT[1]);
  for (let x = 2; x < 27; x += 5) front.set(x0 + 7 + x, top - 5, COBALT[4]).set(x0 + 6 + x, top - 4, COBALT[4]).set(x0 + 8 + x, top - 4, COBALT[4]).set(x0 + 7 + x, top - 3, COBALT[4]);
  front.vline(x0 + 8, top - 1, 2, WOOD[0]).vline(x0 + 33, top - 1, 2, WOOD[0]);
  front.rect(x0 + 9, top - 11, 6, 2, VERM[1]).hline(x0 + 9, top - 10, 6, VERM[0]).set(x0 + 29, top - 10, VERM[1]).set(x0 + 31, top - 10, VERM[1]).set(x0 + 26, top - 10, VERM[0]);
  parts.push({
    type: 'hop', px: child(r, { right: 'high', face: 'laugh', over: (p) => p.sprite(['r.r', '.r.', 'r.r'], { r: VERM[1] }, KID_WAIST + 3, 3) }),
    x: x0 + 41 - KID_WAIST, y: top - KID_FEET, dur: T(2.4 + r()), delay: T(-r() * 2),
  });
}
const SNIP = [['s...s', '.s.s.', '..s..', '.b.b.'], ['..s.s', '..ss.', '..s..', '.b.b.'], ['...s.', '..ss.', '..s..', '.bb..']].map((rows) => one(rows, { s: SLATE[2], b: COBALT[0] }));

const MELON = ['.aAb.', 'aWAab', 'aAAab', '.aab.'], MELON_PALE = ['.wWv.', 'wWWwv', 'wWwwv', '.vvv.'];
/** Malt candy under a green awning: little melons, amber and white, in flat baskets. 50 wide. */
function candy(mid: Px, front: Px, parts: Part[], r: Dice, x0: number): void {
  const pal = { a: AMBER[1], A: AMBER[2], W: AMBER[3], b: AMBER[0], w: '#FBF1DC', v: '#E2CFA8' };
  for (const x of [x0 + 3, x0 + 34]) pole(mid, x, top - 38, 39);
  for (let x = -1; x <= 39; x++) {
    const seg = Math.floor((x + 1) / 5) % 2, long = [5, 6, 7, 6, 5][(x + 1) % 5];
    for (let y = 0; y < 4 + long; y++) mid.set(x0 + x + (y < 3 ? (x < 19 ? 1 : -1) : 0), top - 43 + y, seg
      ? (y > 8 ? AWNING_SHADE : AWNING)
      : y < 2 ? BAMBOO[2] : y > 8 ? BAMBOO[0] : BAMBOO[1]);
  }
  stand(mid, grown(r, { head: 'cap', body: 'apron', left: 'hold', right: 'wave' }), x0 + 19, top - 9);
  front.rect(x0 + 2, top - 11, 35, 2, WOOD[2]).hline(x0 + 2, top - 11, 35, WOOD[3]);
  for (let x = 0; x < 33; x++) front.vline(x0 + 3 + x, top - 9, 9, x % 8 === 7 ? WOOD[0] : x % 8 === 0 ? WOOD[2] : WOOD[1]);
  front.hline(x0 + 3, top - 5, 33, WOOD[2]);
  for (const [i, x] of [x0 + 3, x0 + 25].entries()) { // baskets heaped with it
    front.rect(x, top - 14, 11, 2, POLE[1]).hline(x, top - 14, 11, POLE[2]).hline(x + 1, top - 12, 9, POLE[0]);
    for (const [dx, dy] of [[0, -17], [6, -17], [3, -20]]) front.sprite((dx + i) % 2 ? MELON_PALE : MELON, pal, x + dx, top + dy);
  }
  for (const [dx, k] of [[15, 0], [20, 1]]) front.sprite(k ? MELON_PALE : MELON, pal, x0 + dx, top - 15);
  standKid(front, child(r, { left: 'up', face: 'up' }), x0 + 44);
  if (r() < 0.6) parts.push({
    type: 'hop', px: child(r, { right: 'up', face: 'laugh', over: (p) => p.sprite(['.aA.', 'aWAb', '.ab.'], pal, KID_WAIST + 2, 0) }),
    x: x0 - 3 - KID_WAIST + 1, y: top - KID_FEET, dur: T(1.8 + r()), delay: T(-r() * 2),
  });
}

/** A small bridge over the mouth of a side canal, and somebody with two buckets on it. 66 wide. */
function bridge(mid: Px, parts: Part[], r: Dice, x0: number): void {
  const m = x0 + 33, rise = (x: number) => Math.round(21 * Math.max(0, Math.cos(((x - 33) / 33) * (Math.PI / 2))) ** 0.9);
  for (let x = 0; x <= 66; x++) {
    const y = top - rise(x), arch = 15 ** 2 - (x - 33) ** 2, under = arch > 0 ? top + 2 - Math.round(Math.sqrt(arch) * 1.02) : top + 1;
    for (let Y = y; Y < Math.min(under, top + 1); Y++) mid.set(x0 + x, Y, Y === y
      ? STONE[3]
      : Y === y + 1 ? STONE[0] : arch > 0 && Y > under - 3 ? ((x + 2) % 4 ? STONE[3] : STONE[1]) : (Y - y) % 5 === 4 || (x + Math.floor((Y - y) / 5) * 4) % 9 === 0 ? STONE[1] : STONE[2]);
    if (arch > 0) for (let Y = under; Y <= top + 6; Y++) mid.set(x0 + x, Y, Y < under + 3 ? '#8098BF' : (x * 3 + Y * 5) % 13 < 3 ? WATER[2] : WATER[1]);
    if (x % 8 === 1 && x > 4 && x < 64) mid.rect(x0 + x - 1, y - 6, 2, 6, STONE[2]).vline(x0 + x, y - 6, 6, STONE[1]).hline(x0 + x - 1, y - 7, 2, STONE[3]);
    else mid.set(x0 + x, y - 4, STONE[1]).set(x0 + x, y - 5, STONE[3]);
  }
  mid.sprite(['l.l.', '.lgl', 'lgl.', '.l..'], { l: BAMBOO[2], g: BAMBOO[1] }, m - 19, top - 8).sprite(['.l.', 'lgl', '.l.'], { l: BAMBOO[2], g: BAMBOO[1] }, m + 17, top - 12);
  const p = new Px(33, 26); lay(p, grown(r, { head: 'straw', body: 'jacket', right: 'up', left: 'down' }, STRAW), 9, 6);
  for (let i = -13; i <= 13; i++) p.set(16 + i, 13 + Math.round((i * i) / 90), WOOD[1]);
  for (const s of [-1, 1]) {
    const x = 16 + s * 12;
    p.line(x, 16, x - 2, 19, WEB).line(x, 16, x + 2, 19, WEB);
    p.sprite(['wWwWw', 'ddddd', 'wwwwW', '.www.'], { w: WOOD[2], W: WATER[2], d: WOOD[0] }, x - 2, 20);
  }
  parts.push({ type: 'pace', px: p, x: m - 16 - 2, y: top - 21 - 6 - FEET, dur: T(4.4 + r()), delay: T(-r() * 3) });
}

/** Bamboo, as tall as the house, and a jar under it. 28 wide. */
function bamboo(back: Px, mid: Px, parts: Part[], r: Dice, x0: number, jar: boolean): void {
  const n = 4 + Math.floor(r() * 2), leaves = new Px(44, 70), ox = x0 - 8, oy = top - 70;
  for (let i = 0; i < n; i++) {
    const x = x0 + 4 + Math.round((i / (n - 1)) * 18), h = 44 + Math.floor(r() * 20), lean = Math.round((i - (n - 1) / 2) * 1.4);
    for (let y = 0; y < h; y++) {
      const X = x + Math.round(lean * (y / h) ** 2), c = (y + i * 3) % 8 === 7 ? BAMBOO[0] : null;
      back.set(X, top - y, c ?? BAMBOO[2]).set(X + 1, top - y, c ?? BAMBOO[1]);
    }
    for (let k = 0; k < 4; k++) { // sprays of leaves up the top half
      const y = h * (0.52 + 0.16 * k) + r() * 4, cx = x + lean + (k % 2 ? 1 : -1) * (2 + r() * 4) - ox, cy = top - y - oy;
      for (let q = 0; q < 6; q++) {
        const a = -0.5 + q * 0.62 + r() * 0.3, d = 3 + r() * 3, s = q % 2 ? 1 : -1, c = pick(r, [BAMBOO[1], BAMBOO[2], BAMBOO[2], BAMBOO[3], BAMBOO[0]]);
        leaves.line(cx, cy, cx + s * Math.cos(a) * d * 1.2, cy + Math.abs(Math.sin(a)) * d, c);
      }
    }
  }
  const p = cut(leaves, ox, oy, (c) => (c === BAMBOO[3] || c === BAMBOO[2] ? BAMBOO[1] : BAMBOO[0]))!, half = p.px.h >> 1;
  for (const [y0, y1, amp] of [[half, p.px.h, 1], [0, half, 2]] as const) {
    const o = new Px(p.px.w, y1 - y0);
    for (let y = y0; y < y1; y++) for (let x = 0; x < p.px.w; x++) o.set(x, y - y0, p.px.get(x, y));
    parts.push({ type: 'sway', px: o, x: p.x, y: p.y + y0, amp, dur: 3.6, delay: -1.2 });
  }
  if (jar) { // for water: it is as high as a child
    const X = x0 + 14; mid.ellipse(X, top - 6.5, 9, 7.6, (x, y) => (y > top ? '' : x < X - 4 ? GLAZE[2] : x > X + 4 ? GLAZE[0] : GLAZE[1]))
      .rect(X - 7, top - 14, 14, 2, GLAZE[2]).hline(X - 6, top - 13, 12, WATER[1]).hline(X - 7, top - 12, 14, GLAZE[0]);
    mid.hline(X - 7, top - 8, 14, GLAZE[0]).line(X + 2, top - 14, X + 9, top - 20, POLE[0]);
  }
}

/** Two of them with the wardrobe between them. 46 wide. */
function carriers(parts: Part[], r: Dice, x0: number): void {
  const p = new Px(46, 34);
  lay(p, grown(r, { body: 'jacket', right: 'fore', left: 'down' }), 0, 15); lay(p, grown(r, { body: 'jacket', left: 'fore', right: 'down' }), 31, 15);
  const c = new Px(22, 28); c.rect(1, 1, 20, 24, WOOD[2])
    .rect(0, 1, 22, 2, WOOD[3]).rect(2, 4, 8, 13, WOOD[1]).rect(12, 4, 8, 13, WOOD[1]).rect(3, 5, 6, 11, '#EADFC8').rect(13, 5, 6, 11, '#EADFC8');
  for (const X of [3, 13]) c.vline(X + 2, 5, 11, WOOD[3]).hline(X, 9, 6, WOOD[3]).hline(X, 13, 6, WOOD[3]);
  c.set(9, 11, AMBER[1]).set(12, 11, AMBER[1]).rect(2, 18, 18, 5, WOOD[1]).rect(3, 19, 16, 3, WOOD[2]).rect(10, 20, 2, 1, AMBER[1]).rect(2, 25, 2, 2, WOOD[0]).rect(18, 25, 2, 2, WOOD[0]);
  lay(p, cut(c, 0, 0, line)!.px, 11, 1);
  parts.push({ type: 'pace', px: p, x: x0, y: top - 31, dur: T(3.2 + r()), delay: T(-r() * 3) });
}

/** Somebody with a broom. 26 wide. */
function sweeper(parts: Part[], late: Part[], r: Dice, x0: number): void {
  const wearing = dressed(r), head = pick(r, ['scarf', 'bare', 'knit'] as const);
  [0, 1, 2].forEach((of) => {
    const p = new Px(30, 26); lay(p, person(wearing, { head, body: 'jacket', left: 'hold', right: 'hold', line }), 2, 8);
    const foot: Spot = [[23, 23], [19, 24], [15, 24]][of] as Spot;
    p.line(8 + of, 12, foot[0], foot[1] - 5, POLE[0]).line(9 + of, 12, foot[0] + 1, foot[1] - 5, POLE[1]);
    p.sprite(['.bb.', '.ss.', 'ssSs', 'sSsS', 'sSsS'], { b: COBALT[1], s: AMBER[2], S: AMBER[1] }, foot[0] - 2 + (1 - of), foot[1] - 4);
    parts.push({ type: 'frame', px: p, x: x0, y: top - 24, of, n: 3, dur: 1.5 });
  });
  puffs(late, x0 + 24, top - 4, { n: 3, rise: 5, drift: -7, dur: 2.2 });
}

/* ------------------------------------------------------------------- Clawd */
const SOOT = ['#5D6873', '#7B8791', '#9BA6AF', '#C0C9CF'];
/** The crab after what the beam had in store for it. */
function sooty(p: Px): Px { p.d = p.d.map((c) => (c === '#D77757' ? '#8B959E' : c === '#9C4A32' ? '#5D6873' : c)); return p; }
/**
 * Clawd dusts the beam with a feather duster on a pole three times its own height. A stroke, another, and a year of
 * soot comes down on it: grey from head to foot, it blinks, it cannot help it, and one sneeze later it is itself again, a
 * good way back. Then the owner of the web comes down to see who was there. They both get a fright. The corner stays as it is.
 * Crab, pole, soot and spider keep time with each other. It needs 38 px from `a` on.
 */
function dusting(a: number): Part[] {
  const foot = top + 1, beam = top - 32; // the first row under the beam
  const looks = {
    still: {}, blink: { shut: true }, left: { look: -1 }, right: { look: 1 },
    hold: { right: 'up' }, holdOut: { right: 'out' }, holdLeft: { right: 'up', look: -1 }, holdRight: { right: 'up', look: 1 }, holdShut: { right: 'up', shut: true },
    r0: { right: 'up', look: 1, legs: 'a' }, r1: { right: 'up', look: 1, legs: 'b' }, l0: { right: 'up', look: -1, legs: 'a' }, l1: { right: 'up', look: -1, legs: 'b' },
    w0: { look: 1, legs: 'a' }, w1: { look: 1, legs: 'b' },
    toe: { right: 'up', left: 'up', legs: 'air' }, low: { legs: 'folded' }, flat: { legs: 'folded', shut: true },
    bang: { look: 1, over: BANG, left: 'up', right: 'up' }, leap: { look: 1, legs: 'air', left: 'out', right: 'out' },
    run0: { look: -1, legs: 'a', left: 'over', right: 'over' }, run1: { look: -1, legs: 'b', left: 'over', right: 'over' },
    duck: { legs: 'folded', shut: true, left: 'over', right: 'over' }, peek: { look: 1, legs: 'folded', left: 'over', right: 'over' },
    hiUp: { right: 'up', left: 'up' }, hiOut: { right: 'up', left: 'out' }, tossed: { shut: true, legs: 'air', left: 'out', right: 'out' }, cheer: { left: 'out', right: 'out' },
  } satisfies Record<string, Pose>;
  const grey = {
    gFlat: { legs: 'folded', shut: true }, gLow: { legs: 'folded' }, gStill: {}, gBlink: { shut: true }, gLeft: { look: -1 }, gRight: { look: 1 }, gAh: { shut: true, left: 'up', right: 'up' }, gAhh: { shut: true, left: 'out', right: 'out' },
  } satisfies Record<string, Pose>;
  /** In the thick of it: nothing to be seen, then two eyes. */
  const thick = (eyes: boolean): Px => {
    const p = new Px(CELL.w, CELL.h);
    for (const [x, y, rad, c] of [[4, 16, 4, 2], [16, 16, 4.4, 1], [10, 10, 4.6, 2], [6, 12, 4, 1], [15, 11, 3.8, 0], [10, 16, 4.8, 1]]) p.disc(x, y, rad, SOOT[c]);
    if (eyes) for (const x of [6, 12]) p.rect(x, 14, 3, 3, WHITE).rect(x + 1, 15, 1, 2, INK);
    return p;
  };
  type Name = keyof typeof looks | keyof typeof grey | 'gone' | 'eyes';
  const s = script<Name>({
    ...looks, gone: thick(false), eyes: thick(true),
    ...(Object.fromEntries(Object.entries(grey).map(([k, v]) => [k, sooty(pose(v))])) as Record<keyof typeof grey, Px>),
  });
  const wand: Beat[] = [], soot: Beat[] = [], spider: Beat[] = [];

  // ---- the pole: five ways it leans, by how far its tip is from the hand
  const LEANS = [-8, -4, 0, 4, 8], PH: Spot = [19, 44];
  const FEATHERS = ['...w...', '..wcw..', '.wcwcw.', 'wcwbwcw', '.cwbwc.', 'wcwbwcw', '.wcbcw.', 'wcwbwcw', '.cwbwc.', '.wcbcw.', '..wbw..', '..bbb..'];
  const wands = [new Px(39, 52), ...LEANS.map((lean) => {
    const p = new Px(39, 52), [hx, hy] = PH, tip = 25;
    FEATHERS.forEach((row, k) => p.sprite([row], { w: '#F7FAFD', c: COBALT[3], b: COBALT[2] }, hx - 3 + Math.round((lean * (tip + 11 - k)) / tip), hy - tip - 11 + k)); // the whole of it leans
    p.outline(line);
    for (let i = -6; i < tip; i++) { const x = hx + Math.round((lean * i) / tip), y = hy - i, c = (i + 8) % 7 === 0 ? POLE[0] : null; p.set(x, y, c ?? POLE[1]).set(x + 1, y, POLE[0]); }
    return p;
  })];
  let X = a + 9, lean = 0;
  const top0 = foot - 7; // the hand that is up
  const take = (l: number, up = 0) => { lean = l; wand.push([s.now(), X + 6 - PH[0], top0 - up - PH[1], 1 + LEANS.indexOf(l)]); };
  const at = (n: Name, ms: number, up = 0) => s.put(n, ms, X, foot - up);

  // ---- soot: specks from a stroke, then the lot, then what a sneeze does with it
  const SW = 41, SH = 44, mid = 20, r = rng(5);
  const speckle = (n: number, x0: number, x1: number, y0: number, y1: number, cols: string[]) => {
    const p = new Px(SW, SH);
    for (let i = 0; i < n; i++) p.set(x0 + r() * (x1 - x0), y0 + r() * (y1 - y0), pick(r, cols));
    return p;
  };
  const cloud = (list: [number, number, number, number][], alpha = '') => { const p = new Px(SW, SH); for (const [x, y, rad, c] of list) p.disc(x, y, rad, SOOT[c] + alpha); return p; };
  const clouds = [
    new Px(SW, SH),
    speckle(12, mid - 5, mid + 6, 0, 6, SOOT.slice(0, 3)), speckle(11, mid - 6, mid + 7, 7, 16, SOOT.slice(1)), speckle(7, mid - 7, mid + 8, 18, 29, SOOT.slice(2)),
    cloud([[mid, 1, 4, 1], [mid - 4, 0, 3, 2], [mid + 4, 1, 3, 0]]),
    cloud([[mid, 14, 6, 1], [mid - 3, 6, 4, 2], [mid + 3, 9, 5, 0], [mid + 1, 20, 4.5, 0], [mid - 2, 18, 4, 1]]),
    cloud([[mid - 8, 37, 5, 2], [mid + 8, 38, 5, 1], [mid, 34, 8, 1], [mid - 4, 38, 5.5, 0], [mid + 5, 33, 5, 2], [mid - 3, 30, 4, 2]]),
    cloud([[mid - 12, 37, 5, 2], [mid + 12, 37, 5, 2], [mid - 6, 32, 6, 2], [mid + 6, 32, 6, 1], [mid, 36, 6, 1], [mid, 27, 4, 3]], 'dd'),
    cloud([[mid - 15, 34, 4, 3], [mid + 15, 34, 4, 3], [mid - 9, 27, 4, 3], [mid + 8, 26, 4, 3], [mid + 1, 22, 3, 3]], 'aa'),
    cloud([[mid - 17, 30, 2.5, 3], [mid + 17, 29, 2.5, 3], [mid - 10, 21, 2.4, 3], [mid + 9, 19, 2.4, 3]], '77'),
    cloud([[mid + 2, 36, 5, 1], [mid + 8, 35, 5, 0], [mid + 13, 33, 4, 1], [mid - 2, 32, 4, 2]]),
    cloud([[mid + 7, 35, 5, 2], [mid + 13, 33, 5.5, 1], [mid + 18, 37, 3, 2], [mid + 11, 28, 4, 2], [mid + 1, 33, 3, 3]], 'dd'),
    cloud([[mid + 13, 32, 4, 3], [mid + 18, 29, 3, 3], [mid + 10, 24, 3, 3]], '99'),
  ];
  const sootAt = (t: number, cx: number, y: number, n: number) => soot.push([t, Math.round(cx) - mid, y, n]);
  const specks = () => { const t = s.now(), x = X + 7 + lean; [1, 2, 3, 0].forEach((n, i) => sootAt(t + i * 140, x, beam + 3, n)); };

  // ---- the spider on its thread
  const LONG = [0, 4, 9, 14, 19, 23], SPIDER = [
    ['l.......l', '.l.bbb.l.', '..bbbbb..', 'llbWbWbll', '..bbbbb..', '.l.bbb.l.', 'l.......l'], ['.........', 'll.bbb.ll', '..bbbbb..', '.lbWbWbl.', 'l.bbbbb.l', '.l.bbb.l.', '.l.....l.'],
  ], SPIDER_PAL = { l: SLATE[0], b: SLATE[0], W: WHITE };
  const dangling = (k: number, len: number, aside = 0) => new Px(18, 34).line(8, 0, 8 + aside, len, WEB).sprite(SPIDER[k], SPIDER_PAL, 4 + aside, len);
  const spiders = [new Px(18, 34), ...LONG.flatMap((len) => [dangling(0, len), dangling(1, len)]), dangling(1, 23, -2), dangling(0, 23, 2)];
  const sx = a + 21, hung = (t: number, k: number, legs = 0) => spider.push([t, sx - 8, beam, k < 0 ? 0 : 1 + k * 2 + legs]),
    swing = (t: number, side: number) => spider.push([t, sx - 8, beam, 13 + side]);

  // ---- the round
  const walk = (goal: number, ms: number) => {
    const dir = Math.sign(goal - X);
    for (let i = 0; X !== goal; i++) { X += dir; if (i % 2 === 0) lean = LEANS[[1, 2, 3, 2][(i >> 1) % 4]]; take(lean); at(`${dir > 0 ? 'r' : 'l'}${((i >> 1) % 2) as 0 | 1}`, ms); }
  };
  const stroke = () => {
    take(-8);
    at('holdLeft', 190);
    take(-4);
    at('hold', 70);
    take(4);
    at('hold', 70);
    take(8);
    specks();
    at('holdRight', 210);
    take(4);
    at('hold', 60);
    take(-4);
    at('hold', 60);
  };
  take(0); at('hold', 600); at('holdShut', 130); at('hold', 300);
  stroke(); stroke(); take(0); at('hold', 420);
  walk(a + 14, 150); at('hold', 200); stroke(); stroke(); stroke(); take(0); at('holdShut', 130); at('hold', 420);
  walk(a + 20, 150); at('holdRight', 500); // there is something up there
  for (let i = 0; i < 3; i++) {
    take(0, 0);
    at('low', 90);
    take(0, 2);
    at('toe', 150, 2);
    sootAt(s.now(), X + 7, beam + 3, 1);
    sootAt(s.now() + 90, X + 7, beam + 3, 2);
    take(0, 0);
    at('hold', 160);
  }
  take(0); at('hold', 520); at('holdShut', 130); at('holdRight', 380); // nothing?
  const fall = s.now();
  sootAt(fall, X, beam, 4); sootAt(fall + 170, X, beam, 5); at('holdRight', 170); at('holdShut', 110);
  const hit = s.now();
  ([[60, 6], [260, 7], [620, 8], [980, 9], [1350, 0]] as const).forEach(([ms, n]) => sootAt(hit + ms, X, foot - SH + 1, n));
  const left = a + 29; // the pole stands where it was let go
  wand.push([hit, left - PH[0], foot - 6 - PH[1], 1 + LEANS.indexOf(4)]);
  at('gone', 620); at('eyes', 240); at('gone', 130); at('eyes', 260); at('gLow', 500); at('gBlink', 160); at('gLow', 420); at('gStill', 620); at('gBlink', 130); at('gStill', 160); at('gBlink', 130); at('gStill', 480);
  at('gLeft', 620); at('gRight', 620); at('gStill', 260);
  at('gAh', 300); at('gStill', 180); at('gAh', 340); at('gStill', 120); at('gAhh', 620, 1);
  const choo = s.now();
  ([[0, 10], [130, 11], [330, 12], [620, 0]] as const).forEach(([ms, n]) => sootAt(choo + ms, X + 4, foot - SH + 1, n));
  const back = X - (a + 6);
  for (let i = 0; i < back; i++) { X--; at('tossed', 36, Math.round(4 * Math.sin(((i + 1) / (back + 1)) * Math.PI))); }
  at('flat', 380); at('low', 260); at('still', 420); at('blink', 130); at('right', 300); at('cheer', 260); at('low', 100); at('cheer', 260, 2); at('low', 100); at('still', 520); // clean!
  // back for the pole, and somebody comes down
  const down = s.now() + 200;
  LONG.forEach((_, k) => { hung(down + k * 300, k, k % 2); });
  for (let t = down + 1900, k = 0; t < down + 2900; t += 260, k++) hung(t, 5, k % 2);
  at('left', 700);
  for (let i = 0; X < sx - 12; i++) { X++; at(`w${((i >> 1) % 2) as 0 | 1}`, 105); }
  at('still', Math.max(120, down + 2100 - s.now())); at('blink', 130); at('right', 720); // face to face
  const boo = s.now();
  at('bang', 620);
  swing(boo + 80, 0); swing(boo + 330, 1); swing(boo + 600, 0); swing(boo + 900, 1);
  for (let i = 0; i < 8; i++) { X--; at('leap', 34, Math.round(4 * Math.sin(((i + 1) / 9) * Math.PI))); }
  for (let i = 0; X > a + 6; i++) { X--; at(`run${((i >> 1) % 2) as 0 | 1}`, 60); }
  const gone = boo + 1300;
  [5, 4, 3, 2, 1, 0].forEach((k, i) => hung(gone + i * 130, k, i % 2)); hung(gone + 800, -1);
  at('duck', Math.max(900, gone + 1500 - s.now())); at('peek', 900); at('duck', 300); at('peek', 700); at('low', 260); at('still', 420); at('blink', 130); at('still', 260);
  // on tiptoe past it to the pole, home with it; that corner can stay as it is
  for (let i = 0; X < left - 6; i++) { X++; at(`w${((i >> 1) % 2) as 0 | 1}`, 170); }
  at('right', 260); take(0); at('holdRight', 420); at('holdShut', 130);
  walk(a + 9, 120); take(0); at('hold', 260);
  for (let i = 0; i < 3; i++) { at('hiUp', 180); at('hiOut', 180); } // hello from down here
  at('hold', 300);

  const crab = s.part(), dur = crab.dur;
  return [act(wands, inOrder(wand), dur), act(spiders, inOrder([[0, sx - 8, beam, 0], ...spider]), dur), act(clouds, inOrder([[0, X - mid, beam, 0], ...soot]), dur), crab];
}

/* ----------------------------------------------------------------- the quay */
type Act = 'lengths' | 'quilts' | 'window' | 'paper' | 'tub' | 'candy' | 'furniture' | 'bridge' | 'bamboo' | 'jar' | 'carriers' | 'sweeper';
/** How much of the quay each takes. */
const ROOM: Record<Act, number> = { lengths: 58, quilts: 80, window: 64, paper: 50, tub: 60, candy: 58, furniture: 56, bridge: 70, bamboo: 32, jar: 32, carriers: 50, sweeper: 30 };
/** What fills a wide quay, again and again. */
const FILL: Act[] = ['bamboo', 'sweeper', 'lengths', 'carriers', 'furniture', 'window', 'quilts', 'tub', 'jar', 'paper', 'bridge', 'candy'];

/** A garden wall along the back, with openwork windows in it. */
function gardenWall(px: Px, r: Dice, x0: number, x1: number): void {
  const y0 = top - 23;
  whitewash(px, r, x0, x1, y0); px.hline(x0, y0 + 1, x1 - x0 + 1, WALL[3]).hline(x0, y0 + 2, x1 - x0 + 1, SLATE[4]);
  coping(px, x0, x1, y0 - 3);
  px.rect(x0, top - 2, x1 - x0 + 1, 3, STONE[2]).hline(x0, top - 2, x1 - x0 + 1, STONE[3]);
  for (let x = x0 + 12 + Math.floor(r() * 8), k = Math.floor(r() * 3); x < x1 - 10; x += 27 + Math.floor(r() * 12), k++) {
    const cy = top - 12, inside = (X: number, Y: number) => (k % 3 === 0
      ? Math.hypot(X, Y) < 6.3
      : k % 3 === 1 ? Math.abs(X) + Math.abs(Y) < 8 && Math.abs(Y) < 6 : Math.abs(X) < 7 && Math.abs(Y) < 5);
    for (let Y = -7; Y <= 7; Y++) for (let X = -8; X <= 8; X++) if (inside(X, Y)) px.set(x + X, cy + Y, !inside(X - 1, Y) || !inside(X + 1, Y) || !inside(X, Y - 1) || !inside(X, Y + 1)
      ? SLATE[3]
      : (X + Y + 40) % 4 === 0 || (X - Y + 40) % 4 === 0 ? SLATE[4] : '#DCE8DD');
  }
}

/** A boat with a black awning goes by with somebody's new year in it. */
function boat(r: Dice): Px {
  const p = new Px(66, 27), y = 20;
  lay(p, grown(r, { head: 'straw', body: 'jacket', left: 'fore', right: 'hold' }, STRAW), 3, y - FEET + 1);
  p.line(4, 13, 0, 25, WOOD[1]).line(5, 13, 1, 25, WOOD[2]);
  for (let x = 0; x < 25; x++) {
    const h = Math.round(10 * Math.sqrt(1 - ((x - 12) / 13) ** 2));
    for (let Y = 0; Y <= h; Y++) p.set(20 + x, y - Y, x % 8 === 0 ? SLATE[2] : Y === h ? SLATE[2] : (x + Y * 2) % 4 === 0 ? SLATE[0] : SLATE[1]);
  }
  p.rect(47, y - 9, 8, 9, WOOD[2])
    .hline(47, y - 9, 8, WOOD[3]).rect(48, y - 6, 6, 2, WOOD[1]).set(51, y - 5, AMBER[1]).rect(48, y - 13, 7, 4, COBALT[1])
    .hline(49, y - 12, 5, COBALT[4]).hline(49, y - 10, 5, COBALT[3]);
  for (let x = 0; x < 62; x++) {
    const lift = x < 7 ? 7 - x : x > 53 ? x - 53 : 0, up = Math.min(4, lift >> 1);
    for (let Y = 0; Y < 6 - up; Y++) p.set(2 + x, y + 1 - up + Y, Y === 0 ? WOOD[3] : Y === 1 ? WOOD[1] : WOOD[0]);
  }
  return p.outline(line);
}

function littleNewYearStrip(w: number, seed: number): Strip {
  const r = rng(seed), back = new Px(w, YARD_H), mid = new Px(w, YARD_H), front = new Px(w, YARD_H);
  const parts: Part[] = [], late: Part[] = [];
  // ---- the house, and beside it the porch where Clawd works: both whole on the narrowest strip
  const need = 78;
  let cx = clampI(w * (0.28 + r() * 0.44), 30, w - 31);
  if (w < 270) cx = r() < 0.5 ? Math.min(w - need, 30 + Math.floor(r() * 3)) : Math.max(need, w - 31 - Math.floor(r() * 3)); // all the room there is on one side
  const dir = w - cx >= need && (cx < need || w - cx >= cx) ? 1 : -1, P = dir > 0 ? cx + HALF + 1 : cx - HALF - PORCH;
  const [a] = porch(mid, r, P, dir);
  house(mid, r, cx);

  // ---- who stands where: every act has a stretch of the quay to itself, in a different order each time
  const x0 = Math.min(cx - HALF - 4, P - 5), x1 = Math.max(cx + HALF + 4, P + PORCH + 5);
  const sides = [{ a: 1, b: x0, acts: [] as Act[] }, { a: x1, b: w - 1, acts: [] as Act[] }];
  const free = (s: (typeof sides)[number]) => s.b - s.a - s.acts.reduce((n, k) => n + ROOM[k], 0);
  /** Gives an act a place on the emptier side. False when it fits on neither. */
  const settle = (what: Act): boolean => {
    const [side] = sides.filter((s) => free(s) >= ROOM[what]).sort((p, q) => free(q) - free(p));
    side?.acts.push(what);
    return side !== undefined;
  };
  const cloth = shuffled(r, ['lengths', 'quilts'] as Act[]), cuts = shuffled(r, ['window', 'paper'] as Act[]);
  [
    ...shuffled(r, [cloth[0], 'candy', cuts[0]] as Act[]), ...shuffled(r, ['tub', cloth[1], 'furniture', 'bridge'] as Act[]), 'jar', cuts[1],
    'sweeper', 'bamboo', 'carriers',
  ].forEach((k) => settle(k as Act));
  while (shuffled(r, FILL).filter(settle).length > 0); // then whatever fits, round after round
  const placed: [Act, number][] = [], alone: number[] = [];
  for (const { a: from, b: to, acts } of sides) {
    const alike = (k: Act): string => (k === 'lengths' || k === 'quilts' ? 'cloth' : k === 'jar' ? 'bamboo' : k);
    const twins = (l: Act[]) => l.reduce((n, k, i) => n + [1, 2, 3].filter((d) => l[i + d] && alike(l[i + d]) === alike(k)).reduce((m, d) => m + 4 - d, 0), 0); // the closer, the worse
    const order = Array.from({ length: 40 }, () => shuffled(r, acts)).sort((p, q) => twins(p) - twins(q))[0], xs = spread(r, order.map((k) => ROOM[k]), from, to, 0.3);
    order.forEach((k, i) => placed.push([k, xs[i]]));
    const taken = order.map((k, i): [number, number] => [xs[i], xs[i] + ROOM[k]]); // whoever is on their own, wherever two acts leave room
    [[from, from] as [number, number], ...taken].forEach(([, at], i) => {
      const end = taken[i]?.[0] ?? to, n = Math.floor((end - at) / 17);
      for (let k = 0; k < n; k++) alone.push(Math.round(at + ((k + 0.5) / n) * (end - at) + (r() - 0.5) * 3));
    });
  }

  // ---- the garden wall, wherever no house and no canal is
  const wall = new Px(w, YARD_H), holes = [
    [Math.min(cx - HALF, P), Math.max(cx + HALF, P + PORCH - 1)],
    ...placed.filter(([k]) => k === 'bridge' || k === 'window').map(([k, x]) => (k === 'bridge' ? [x + 1, x + 69] : [x + 1, x + 51])),
  ].sort((p, q) => p[0] - q[0]);
  let from = -4;
  for (const [h0, h1] of [...holes, [w + 4, w + 4]]) { if (h0 - from > 2) gardenWall(wall, r, from, h0 - 1); from = h1 + 1; }

  for (const [what, x] of placed) {
    if (what === 'lengths') lengths(back, front, parts, r, x + 2);
    else if (what === 'quilts') quilts(back, parts, late, r, x + 1);
    else if (what === 'window') windowDressing(mid, front, parts, r, x + 1);
    else if (what === 'paper') paperCuts(mid, front, parts, r, x + 1);
    else if (what === 'tub') tub(mid, parts, late, r, x + 1);
    else if (what === 'candy') candy(mid, front, parts, r, x + 8);
    else if (what === 'furniture') furniture(mid, parts, r, x + 2);
    else if (what === 'bridge') bridge(mid, parts, r, x + 2);
    else if (what === 'carriers') carriers(parts, r, x + 2);
    else if (what === 'sweeper') sweeper(parts, late, r, x + 1);
    else bamboo(back, mid, parts, r, x + 2, what === 'jar');
  }
  for (let i = 0, x = P + 4 + Math.floor(r() * 12); i < 3 && x < P + PORCH - 6; i++, x += 6 + Math.floor(r() * 12)) if (r() < 0.75) parts.push({
    type: 'hop', px: r() < 0.5 ? SPARROW : flipped(SPARROW), x, y: top - 57, dur: T(2.6 + r() * 3), delay: T(-r() * 4),
  }); // on the porch, out of the way
  alone.forEach((x) => helper(front, parts, r, clampI(x, 8, w - 9)));

  // ---- paving, its edge, the canal
  for (let x = 0; x < w; x++) {
    for (let y = 0; y < 5; y++) if (!mid.get(x, G + y)) mid.set(x, G + y, y === 0
      ? STONE[3]
      : (x + (y < 3 ? 0 : 8)) % 17 === 0 ? STONE[0] : y === 2 ? STONE[1] : r() < 0.08 ? STONE[1] : STONE[2]);
    if (!mid.get(x, G + 5)) mid.set(x, G + 5, STONE[3]).set(x, G + 6, x % 12 === 0 ? STONE[0] : STONE[1]);
    for (let y = 7; y < 12; y++) mid.set(x, G + y, y === 7 ? WATER[0] : WATER[1]);
  }
  for (let y = 8; y < 12; y++) for (let x = Math.floor(r() * 14); x < w; x += 9 + Math.floor(r() * 20)) mid.hline(x, G + y, 3 + Math.floor(r() * 7), r() < 0.65 ? WATER[2] : r() < 0.5 ? '#E4F0EE' : WATER[0]);
  for (const layer of [wall, back, mid, front]) layer.outline(line);
  for (const layer of [back, mid, front]) lay(wall, layer, 0, 0);
  for (const [, x] of placed.filter(([k]) => k === 'bridge')) for (let y = top - 27; y <= top; y++) for (let X = x + 1; X < x + 70; ) { // the canal goes on behind the bridge, out of the haze
    const n = 5 + Math.floor(r() * 12), c = r() < 0.13 + (y - top + 27) / 20 ? (r() < 0.12 ? '#E6F0EF' : r() < 0.12 ? '#B4C4DC' : '#BED9DA') : '';
    for (let i = 0; i < n && X < x + 70; i++, X++) if (c && !wall.get(X, y)) wall.set(X, y, c);
  }

  const px = boat(r), dur = T(38 + r() * 14 + w / 60);
  const passing: Part[] = [{ type: 'cross', px, x: -px.w, y: YARD_H - px.h, from: 0, to: w + px.w, rise: 0, dur, delay: T(-dur * (0.72 + r() * 0.2)) }];
  return { px: wall, landmark: cx, box: boxOf(w, YARD_H, cx - 30, top - 80, cx + 30, top + 1), parts: [...parts, ...late, ...passing, ...dusting(a)] };
}

const SPARROW = one(['.....bb.', '....bkbn', 't..bwwb.', 'ttBBbw..', '..BBBb..', '...l.l..'], { b: '#A98767', B: '#7E6250', w: '#F1E7D8', k: INK, n: '#C99A4E', t: '#6B5445', l: '#8A6A50' });
/** One of the street with something in the hands. */
function helper(front: Px, parts: Part[], r: Dice, x: number): void {
  const kind = Math.floor(r() * 5);
  if (kind === 0) { // a tower of bowls
    const p = grown(r, { left: 'hold', right: 'hold', face: 'up' }), o = new Px(15, 30); lay(o, p, 0, 12);
    const tower = new Px(9, 16); bowls(tower, 1, 12, 4, r); lay(o, tower.outline(line), 3, 12); parts.push({
      type: 'pace', px: o, x: x - WAIST, y: top - FEET - 12, dur: T(3 + r()), delay: T(-r() * 3),
    });
  } else if (kind === 1) stand(front, grown(r, {
    left: 'hold', right: 'hold',
    over: (p) => p.sprite(['WWWWWWW', 'wcCcCcw', '.wwwww.'], { W: WOOD[3], w: WOOD[2], c: COBALT[1], C: COBALT[4] }, WAIST - 3, 12),
  }), x); // a basin
  else if (kind === 2) parts.push({
    type: 'hop',
    px: child(r, { left: 'high', right: 'high', over: (p) => p.sprite(['wwwwwww', 'WWWWWWW', '.w...w.'], { w: WOOD[3], W: WOOD[1] }, KID_WAIST - 3, 0) }),
    x: x - KID_WAIST, y: top - KID_FEET, dur: T(2 + r()), delay: T(-r() * 2),
  }); // a stool on the head
  else if (kind === 3) stand(front, grown(r, {
    left: 'hold', right: 'hold',
    over: (p) => { for (let i = 0; i < 9; i++) p.vline(3 + i, 10 + (i % 8 ? 0 : 1), i % 8 ? 5 : 3, i % 3 === 1 ? COBALT[4] : COBALT[1]); },
  }), x); // an armful of quilt
  else stand(front, grown(r, {
    right: 'wave', left: 'hip', over: (p) => p.line(13, 8, 13, 1, POLE[0]).sprite(['.l.g.', 'lgglg', '.lgl.'], { l: BAMBOO[2], g: BAMBOO[1] }, 10, 0),
  }), x); // off to dust something
}

/* ------------------------------------------------------ the village up the hill */
const FAR = { wall: ['#F6F7F9', '#E0E5EE'], roof: ['#A3B0C3', '#B9C4D3'], dark: '#8F9EB4', wood: '#CDBFB4' };
/** A far house: plain with a roof towards us, or gable on. Its foot is at y. */
function farHouse(px: Px, r: Dice, x: number, y: number, wd: number, h: number, gable: boolean): void {
  px.rect(x, y - h, wd, h, FAR.wall[0]).rect(x + wd - Math.ceil(wd / 5), y - h, Math.ceil(wd / 5), h, FAR.wall[1]);
  if (gable) for (const [k, up] of [[0, 0], [0.2, 4], [0.36, 8]]) {
    const a = x + Math.round(wd * k), b = x + wd - 1 - Math.round(wd * k);
    px.rect(a, y - h - up, b - a + 1, up + 1, FAR.wall[0]).hline(a - 1, y - h - up - 1, b - a + 3, FAR.dark).hline(a, y - h - up, b - a + 1, FAR.roof[0]);
  }
  else for (let i = 0; i < 5; i++) for (let X = i - 1; X < wd + 1 - i + 1; X++) px.set(x + X, y - h - 1 - i + 0, i === 4 ? FAR.dark : X % 3 ? FAR.roof[0] : FAR.roof[1]);
  for (let X = 3; X < wd - 3; X += 5) if (r() < 0.75) px.rect(x + X, y - h + 4, 2, 3, FAR.dark);
  if (h > 14) px.rect(x + Math.floor(wd / 2) - 1, y - 6, 3, 6, FAR.wood);
}
function littleNewYearBack(w: number, seed: number): Px {
  const r = rng(seed * 17 + 5), h = BACKDROP_H, px = new Px(w, h);
  // hills in washes of ink, each nearer one a little deeper
  for (const [base, amp, wave, rim, wash] of [[166, 20, 84, '#D5DDEA', '#E8EDF5'], [145, 17, 66, '#C3CEDF', '#DAE2EE'], [122, 9, 58, '#B5C2D6', '#CFD9E8']] as const) {
    fillBelow(px, hillLine(w, r, { base, amp, wave, rough: 1 }), (x, y, d) => (d < 1 ? rim : (x * 5 + y * 9) % 37 === 0 && d < 16 ? rim : wash));
  }
  // white houses in rows, one above the other, a wall of rough stone under each row
  const rows = [118, 101, 82];
  rows.forEach((up, k) => {
    const lie = hillLine(w, r, { base: up, amp: 4, wave: 74 }), foot = (x: number) => h - lie[clampI(x, 0, w - 1)];
    roundTrees(px, lie, r, { gap: [16, 44], size: [4, 6], trunk: '#BDB6B4', clump: true, pal: (q) => pick(q, [['#CBD8CB', '#B5C6B8', '#9FB3A5'], ['#D2DCE0', '#BCCAD3', '#A6B7C4']]) });
    const cloth = clampI((k + 0.15 + r() * 0.7) * (w / 3), 4, w - 34);
    for (let x = -6 - Math.floor(r() * 8); x < w; ) {
      const wd = 12 + Math.floor(r() * 12), clear = k > 0 && w > 200 && x + wd > cloth - 3 && x < cloth + 31;
      if (!clear && r() < 0.86) farHouse(px, r, x, foot(x + (wd >> 1)) + 1, wd, 10 + Math.floor(r() * 7) + k, r() < 0.5);
      x += wd + Math.floor(r() * 7);
    }
    // cloth at the dyer's, a long way off
    if (k > 0 && w > 200) {
      const y = foot(cloth + 14);
      px.hline(cloth, y - 25, 28, '#BFC7A4').vline(cloth, y - 27, 28, '#BFC7A4').vline(cloth + 27, y - 27, 28, '#BFC7A4');
      for (let i = 0; i < 5; i++) for (let Y = 0; Y < 14 + ((i * 3) % 5); Y++) px.hline(cloth + 2 + i * 5, y - 24 + Y, 4, Y % 4 === 2 ? '#DCE6F6' : i % 2 ? '#94AEDC' : '#ADC2E7');
    }
    for (let x = 0; x < w; x++) for (let y = foot(x); y < h; y++) {
      const d = y - foot(x);
      px.set(x, y, d === 0 ? '#B9C4D3' : d < 4 ? ((x + (d % 2) * 3) % 7 === 0 ? '#C6CFDC' : '#DDE3EB') : (x * 7 + y * 11) % 43 === 0 ? '#D3DBE6' : '#E9EDF3');
    }
  });
  mist(px, { from: 84, to: 44, seed });
  return px;
}

/* --------------------------------------------------- particles and creature */
const particles: ParticleSet = {
  speed: [22, 38],
  items: [
    [
      26,
      (r) => one(pick(r, [
        ['..ab', '.ab.', 'b...'], ['a...', 'bab.', '..ab'], ['.a', 'ab', 'ab', 'b.'], ['aab..', '..bba'],
      ]), pick(r, [{ a: '#9CC58C', b: '#6FA36C' }, { a: '#B9D79E', b: '#86B577' }])),
      'fall',
    ], // bamboo leaves
    [
      9,
      (r) => one(pick(r, [['.r.r.', 'rrrrr', '.r.r.', 'rrrrr', '.r.r.'], ['..r..', '.rrr.', 'rr.rr', '.rrr.', '..r..'], ['r.r', '.r.', 'r.r']]), { r: '#E26A58' }),
      'fall',
    ], // what falls from the scissors
    [18, () => one(['.a.', 'aba', '.a.'], { a: '#D6DEE4', b: '#B7C4CE' }), 'twinkle'], // dust in the sun
    [12, () => one(['ab', 'ba'], { a: '#EFE3BE', b: '#E1CE97' }), 'twinkle'],
  ],
};
/** A broom that does its rounds by itself. */
const BROOM = [
  '......oq......', '......pq......', '......pq......', '......oq......', '.....bbbb.....', '..b.bbBBbb.b..', '...bbbBBbbb...', '.....sSsS.....', '....sSssSs....', '...sSssssSs...', '...sskssksS...', '..sSskssksSs..', '..scsskkSscs..', '..SsSssSssSs..', '.sSssSssSssSs.', '.s.sS.sS.sS.s.', '....ff..ff....',
];
const critter: Critter = {
  px: new Px(16, 19).sprite(BROOM, { o: POLE[0], p: POLE[2], q: POLE[1], b: COBALT[1], B: COBALT[4], s: AMBER[2], S: AMBER[1], k: INK, c: '#F2A08E', f: WOOD[0] }, 1, 1)
    .outline((c) => (AMBER.includes(c) || c === '#F2A08E' ? '#A4692A' : line(c))),
  faces: 1,
};

export const art: SkinArt = { stripH: YARD_H, strip: littleNewYearStrip, backdrop: littleNewYearBack, particles, critter };
