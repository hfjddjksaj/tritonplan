// Lantern Festival: a teal night on a canal, and everything in it is about tangyuan. A porcelain bowl as big as a hut,
// full of them, asleep in the steam; a shop, a kneading table, a millstone, people with bowls on their knees; paper
// rabbits and lotus flowers with a light inside, lotus lights on the water. Clawd shakes the bamboo sieve in which
// fillings roll in rice flour until they are yuanxiao, and one of them gets out of hand.
import { BACKDROP_H } from '../look';
import { Px, hexToRgb, rgbToHex, rng, type Dice } from './px';
import { T, bole, boxOf, clampI, crown, cut, flipped, mist, one, pick, shuffled, smoke, spread, type TreeKit } from './kit';
import { BANG, CELL, MID, pose, script, type Pose } from './clawd';
import { act, inOrder } from './stage';
import { edge, kid, person, who, type Outfit } from './folk';
import type { Beat, Critter, Part, ParticleSet, SkinArt, Strip } from './types';

const MARKET_H = 100;
const G = MARKET_H - 13, top = G - 1; // the first row of the quay, and the row that feet stand on

const TEAL = ['#17474D', '#20656A', '#2F8486', '#5FABA8', '#A5D3CD', '#D8EDE8'];
const RICE = ['#C9C4B6', '#E6E0D2', '#F7F3E9', '#FFFFFF'];
const APRICOT = ['#C26F2C', '#EB9C4C', '#FAC67C', '#FFE6BC', '#FFF5E0'];
const PINK = ['#C9727C', '#ECA3A6', '#F9D2CE'];
const BAMBOO = ['#6A5B3E', '#93804F', '#BCA76E', '#DCCB98'];
const POST = ['#274F54', '#3C6E72', '#5C9092'];
const STONE = ['#4C7C80', '#7DA9AA', '#9FC3C1', '#C3DCD8'];
const WATER = ['#2E777B', '#479796', '#6FB5B1', '#A9D6D0'];
const SESAME = ['#2A2B30', '#514D52'];
const RIM = '#7FA6A3'; // the line around what is white

/** The line around things here: a deeper shade of the thing's own colour, never black. */
function line(c: string): string {
  if (c.length > 7 || c === RIM) return ''; // light has no edge, and a line none of its own
  if (RICE.includes(c) || c === TEAL[5]) return RIM;
  if (c === TEAL[4] || c === TEAL[3]) return TEAL[2];
  if (TEAL.includes(c) || POST.includes(c)) return '#143C42';
  if (STONE.includes(c)) return '#3E6A6E';
  if (APRICOT.includes(c)) return '#A9622B';
  if (BAMBOO.includes(c)) return '#5B4D33';
  if (PINK.includes(c)) return '#A85E68';
  if (SESAME.includes(c)) return '#1F2024';
  return edge(c);
}
const shade = (c: string, k = 0.2): string => { const [r, g, b] = hexToRgb(c); return rgbToHex(r + (26 - r) * k, g + (74 - g) * k, b + (82 - b) * k); };
/** Puts a drawing on another one, its top left corner at (x, y). */
function lay(on: Px, p: Px, x: number, y: number): void { for (let j = 0; j < p.h; j++) for (let i = 0; i < p.w; i++) on.set(x + i, y + j, p.get(i, j)); }
const inked = (rows: string[], pal: Record<string, string>): Px => new Px(rows[0].length + 2, rows.length + 2).sprite(rows, pal, 1, 1).outline(line);

/* ---------------------------------------------------------------- the bowl */
/** The great bowl: half as wide as this, on a lit stand. */
const HALF = 23, LIP = top - 38; // the row its rim is on
type Mood = 'asleep' | 'start' | 'awake' | 'blink';
/** One of them, `rad` across the middle: light from the upper left, a face on the front of it. */
function dumpling(p: Px, cx: number, cy: number, rad: number, mood: Mood, pink: boolean, look = 0): void {
  const [dark, mid, light] = pink ? [PINK[1], '#F6C2BE', PINK[2]] : [RICE[0], RICE[1], RICE[2]];
  p.disc(cx + 0.5, cy + 0.5, rad + 1.1, pink ? '#C98A90' : RIM);
  p.disc(cx + 0.5, cy + 0.5, rad, (x, y) => {
    const d = Math.hypot(x - cx + rad * 0.35, y - cy + rad * 0.4);
    return d < rad * 0.42 ? RICE[3] : d < rad * 1.02 ? light : d < rad * 1.24 ? mid : dark;
  });
  const e = Math.round(rad * 0.42), y = cy + 1;
  for (const s of [-1, 1]) {
    const x = cx + s * e;
    if (mood === 'asleep' || mood === 'blink') p.set(x - 1, y, SESAME[1]).set(x, y + 1, SESAME[1]).set(x + 1, y, SESAME[1]);
    else p.vline(x + look, y - (mood === 'start' ? 2 : 1), mood === 'start' ? 3 : 2, SESAME[0]).set(x + look, y - (mood === 'start' ? 2 : 1), mood === 'start' ? '#6B7E80' : SESAME[0]);
    p.set(cx + s * (e + 2), y + 2, pink ? '#E58A92' : PINK[1]);
  }
  if (mood === 'start') p.rect(cx, y + 2, 1, 2, SESAME[1]); else if (mood !== 'asleep') p.set(cx, y + 2, PINK[0]);
}
/** What is in the bowl: sweet soup, five of them, a spoon. The middle of the rim is at (cx, y); `up`: how far they are thrown. */
function filling(p: Px, cx: number, y: number, mood: Mood, up = 0, look = 0): void {
  p.ellipse(cx + 0.5, y + 0.5, HALF - 1, 5, APRICOT[3]);
  for (const [dx, dy, wd] of [[-19, 1, 5], [15, 2, 5], [-2, 4, 6]]) p.hline(cx + dx, y + dy, wd, APRICOT[2]);
  dumpling(p, cx - 13, y - 4 - up, 6.5, mood, false, look);
  for (let i = 0; i <= 22; i++) { // the spoon's handle, from the soup up over the edge
    const x = cx + 12 + Math.round(i * 0.42), Y = y - i;
    p.hline(x - 1, Y, 4, i % 22 > 17 ? TEAL[4] : RICE[2]).set(x + 2, Y, RICE[0]).set(x - 2, Y, RIM).set(x + 3, Y, RIM);
    if (i === 22) p.hline(x - 1, Y - 1, 4, RIM);
  }
  dumpling(p, cx + 14, y - 3 - up, 6, mood, true, look);
  dumpling(p, cx + 1, y - 8 - up, 7, mood, false, look);
  dumpling(p, cx - 6, y + 1 - up, 7, mood, false, look);
  dumpling(p, cx + 8, y + 2 - up, 6.5, mood, false, look);
}
const lipAt = (dx: number) => Math.round(5 * Math.sqrt(Math.max(0, 1 - (dx / (HALF + 0.5)) ** 2)));
/** All of it, on (cx, top). */
function bowl(px: Px, cx: number): void {
  // the stand: two steps and a drum of lit paper
  px.rect(cx - HALF, top - 2, HALF * 2 + 1, 3, STONE[2]).hline(cx - HALF, top - 2, HALF * 2 + 1, STONE[3]).hline(cx - HALF, top, HALF * 2 + 1, STONE[1]);
  px.rect(cx - 20, top - 4, 41, 2, TEAL[1]).hline(cx - 20, top - 4, 41, TEAL[3]);
  for (let x = -18; x <= 18; x++) {
    const k = (((x + 4) % 9) + 9) % 9, far = Math.abs(x) > 14;
    for (let y = 0; y < 9; y++) px.set(cx + x, top - 13 + y, k === 8
      ? TEAL[1]
      : y === 0 || y === 8 ? TEAL[2] : far ? APRICOT[2] : Math.abs(k - 3.5) < 3 && y > 1 && y < 7 ? APRICOT[3] : APRICOT[2]);
  }
  for (const m of [-9, 0, 9]) {
    px.disc(cx + m + 0.5, top - 8.5, 2.6, RICE[3]).set(cx + m + 1, top - 8, RICE[1]).set(cx + m, top - 7, RICE[1]).set(cx + m, top - 9, m ? PINK[1] : SESAME[1]);
  } // on every pane one of them
  px.rect(cx - 21, top - 15, 43, 2, TEAL[2]).hline(cx - 21, top - 15, 43, TEAL[4]);
  px.rect(cx - 9, top - 18, 19, 3, TEAL[1]).hline(cx - 9, top - 17, 19, TEAL[4]);
  // the inside, then the wall of it in front
  px.ellipse(cx + 0.5, LIP + 0.5, HALF + 0.5, 5.6, TEAL[5]);
  filling(px, cx, LIP, 'asleep');
  const deep = 19;
  for (let y = 0; y <= deep; y++) {
    const t = y / deep, hw = Math.round(9 + (HALF - 9) * (1 - t * t) ** 0.62);
    for (let x = -hw; x <= hw; x++) {
      const Y = LIP + y + (y < 6 ? 0 : 0), over = LIP + lipAt(x);
      if (Y < over) continue;
      const v = x / (hw + 0.5), tone = v < -0.72 ? 2 : v < -0.42 ? 3 : v > 0.62 ? 1 : 2;
      px.set(cx + x, Y, TEAL[tone]);
    }
  }
  const glaze = (x: number, y: number, c: string) => {
    const u = px.get(cx + x, y);
    if (u === TEAL[1] || u === TEAL[2] || u === TEAL[3]) px.set(cx + x, y, u === TEAL[1] ? shade(c, 0.22) : c);
  };
  for (let x = -HALF; x <= HALF; x++) { // the lip, a line under it, clouds, and petals round the foot
    const y = LIP + lipAt(x);
    px.set(cx + x, y, RICE[3]).set(cx + x, y + 1, x > 13 ? RICE[1] : RICE[2]);
    glaze(x, y + 3, TEAL[4]);
  }
  for (const m of [-14, 0, 14]) for (const [dx, dy] of [
    [-4, 2], [-3, 1], [-2, 1], [-1, 0], [0, 0], [1, 0], [2, 1], [3, 1], [4, 2], [-3, 3], [-2, 3], [-1, 2], [0, 3], [1, 2], [2, 3], [3, 3],
  ]) glaze(m + dx, LIP + lipAt(m) + 5 + dy - (Math.abs(m) > 9 ? 0 : 0), TEAL[5]);
  for (let x = -HALF; x <= HALF; x++) {
    const k = Math.abs((((x + 4) % 8) + 8) % 8 - 4), y0 = LIP + deep - 6 + (k > 2 ? (k - 2) * 2 : k > 1 ? 1 : 0);
    glaze(x, y0, TEAL[5]);
    if (k === 0) glaze(x, y0 + 2, TEAL[4]);
    if (k === 4) for (let y = y0; y <= LIP + deep; y++) glaze(x, y, TEAL[4]);
  }
}
/** The same five when something runs into the stand: nothing, thrown up, wide awake, a blink. Laid over the bowl. */
const WAKE = { w: HALF * 2 + 3, h: 34, up: 27 };
function wakes(dir: number): Px[] {
  const c = HALF + 1;
  return ([null, ['start', 2], ['start', 0], ['awake', 0], ['blink', 0]] as ([Mood, number] | null)[]).map((m) => {
    const p = new Px(WAKE.w, WAKE.h);
    if (!m) return p;
    filling(p, c, WAKE.up, m[0], m[1], -dir);
    for (let x = 0; x < p.w; x++) for (let y = WAKE.up + lipAt(x - c); y < p.h; y++) p.d[y * p.w + x] = null; // behind the lip
    return p;
  });
}

/* ------------------------------------------------------ Clawd and the sieve */
const SIEVE = 16, HOME = 33; // from the start of its corner: the middle of the sieve, where Clawd stands to shake it
/** How long its corner is, when there is this much room: the basket, the sieve, a run, and the stand of the bowl at the end of it. */
const cornerOf = (room: number) => (room > 190 ? 88 : room > 108 ? 74 : 61);
const FLOUR = ['#F6F1E6', '#E9E3D5', '#D5D3C8'];
/** Fillings to yuanxiao in eight looks, each level and tipped to either side. 23 wide, the middle of the rim at (11, 14). */
function sieves(): Px[] {
  const at = [[-6, 0], [-1, -1], [4, 0], [-3, 2], [7, 1], [2, 2], [-8, 1]];
  const small = (p: Px, x: number, y: number, look: number) => {
    if (look === 0) p.rect(x, y, 2, 2, SESAME[0]).set(x, y, SESAME[1]);
    else if (look === 1) p.rect(x, y - 1, 3, 3, FLOUR[2]).set(x + 1, y, SESAME[1]).set(x, y - 1, FLOUR[0]);
    else if (look === 2) p.rect(x, y - 1, 3, 3, FLOUR[0]).set(x + 2, y + 1, RICE[0]).set(x + 2, y, FLOUR[1]).set(x + 1, y + 1, FLOUR[1]);
    else p.rect(x, y - 2, 4, 4, FLOUR[0]).set(x, y - 2, null).rect(x + 1, y - 2, 2, 1, RICE[3]).vline(x + 3, y - 1, 2, RICE[0]).hline(x + 1, y + 1, 2, RICE[0]);
  };
  return Array.from({ length: 24 }, (_, i) => {
    const look = Math.floor(i / 3), tilt = [0, 1, -1][i % 3], p = new Px(23, 21), c = 11, y0 = 14;
    const dy = (x: number) => Math.round((x / 10) * tilt);
    for (let x = -10; x <= 10; x++) { // the rim and the wall of it in front, woven
      const h = Math.round(3.4 * Math.sqrt(1 - (x / 10.6) ** 2)), y = y0 + dy(x);
      for (let j = -h; j <= h; j++) p.set(c + x, y + j, (x * 5 + j * 3 + 60) % 11 < 3 ? FLOUR[1] : (x + j) % 2 ? '#CDBB86' : '#DDCDA0'); p.set(c + x, y - h, BAMBOO[1]);
      p.set(c + x, y + h, BAMBOO[3]).set(c + x, y + h + 1, x % 2 ? BAMBOO[1] : BAMBOO[2]).set(c + x, y + h + 2, x % 2 ? BAMBOO[2] : BAMBOO[1]);
    }
    p.set(c - 10, y0 + dy(-10) + 1, BAMBOO[1]).set(c + 10, y0 + dy(10) + 1, BAMBOO[1]);
    if (look < 7) {
      const few = look > 3 ? [0, 3, 6, 4] : [0, 1, 2, 3, 4, 5, 6].slice(0, look === 3 ? 6 : 7);
      few.forEach((k) => {
        const [x, y] = at[k], sx = clampI(x + tilt * 2 + (look === 0 ? (k % 2) - tilt : 0), -8, 6);
        small(p, c + sx, y0 + y - 1 + dy(sx) - (tilt && k % 3 === 0 ? 2 : 0), Math.min(look, 3));
      });
      if (look === 4 || look === 5) {
        const rad = look === 4 ? 3.2 : 4.4, y = y0 - rad + (look === 4 ? 1 : 0) - (tilt > 0 ? 1 : 0);
        p.disc(c + 1.5, y + 0.5, rad + 1, RIM).disc(c + 1.5, y + 0.5, rad, (X, Y) => (Math.hypot(X - c + 0.5, Y - y + 1.5) < rad * 0.6 ? RICE[3] : X - c + Y - y > rad ? RICE[1] : RICE[2]));
      }
    }
    return p.outline(line);
  });
}
/** The one that got away, three sizes of it, each at four turns. The middle of a drawing is the middle of the ball. */
const BIG = 17;
function balls(): Px[] {
  return [new Px(BIG, BIG), ...[4.4, 5.6, 6.8].flatMap((rad) => [0, 1, 2, 3].map((q) => {
    const p = new Px(BIG, BIG), c = 8;
    p.disc(c + 0.5, c + 0.5, rad + 1, RIM)
      .disc(c + 0.5, c + 0.5, rad, (x, y) => {
        const d = Math.hypot(x - c + rad * 0.35, y - c + rad * 0.4);
        return d < rad * 0.45 ? RICE[3] : d < rad * 1.05 ? RICE[2] : d < rad * 1.25 ? RICE[1] : RICE[0];
      });
    for (const [a, d] of [[0.3, 0.55], [2.5, 0.65], [4.3, 0.4]]) {
      const t = a + (q * Math.PI) / 2;
      p.set(c + Math.cos(t) * d * rad, c + Math.sin(t) * d * rad, a > 4 ? SESAME[1] : RICE[0]);
    }
    return p;
  }))];
}
/** Clawd in there: a yuanxiao with legs. `turn`: rolling, so many quarters round; without it, it stands. */
function dough({ turn, legs = [2, 2, 2, 2], eyes = 'open', look = 0, arms = 0 }: { turn?: number; legs?: number[]; eyes?: 'open' | 'shut' | 'wide'; look?: number; arms?: number }): Px {
  const p = new Px(CELL.w, CELL.h), CLAY = '#D77757', c = MID, cy = turn === undefined ? 11 : 12, rad = 7;
  const bit = (a: number, from: number, to: number, side = 0) => {
    for (let d = from; d <= to; d++) p.set(c + Math.cos(a) * d - Math.sin(a) * side, cy + Math.sin(a) * d + Math.cos(a) * side, CLAY);
  };
  if (turn === undefined) {
    [-4, -2, 2, 4].forEach((x, i) => p.vline(c + x, CELL.h - 3, legs[i] + 1, CLAY));
    for (const s of [-1, 1]) p.set(c + s * 8, cy + 2 - arms, CLAY).set(c + s * 9, cy + 1 - arms, CLAY).set(c + s * 9, cy + 2 - arms, CLAY);
  } else for (const [a, side] of [[0, -2], [0, 2], [Math.PI, 0]]) bit(a + (turn * Math.PI) / 2 + 0.35, 6, 9, side);
  p.disc(c + 0.5, cy + 0.5, rad + 0.9, RIM)
    .disc(c + 0.5, cy + 0.5, rad, (x, y) => { const d = Math.hypot(x - c + 2.4, y - cy + 2.8); return d < 3 ? RICE[3] : d < 7.2 ? RICE[2] : d < 8.6 ? RICE[1] : RICE[0]; });
  if (turn === undefined) {
    for (const x of [-3, 3]) if (eyes === 'shut') p.hline(c + x - 1, cy + 1, 3, SESAME[1]); else p.vline(c + x + look, cy - (eyes === 'wide' ? 1 : 0), eyes === 'wide' ? 3 : 2, '#141414');
    p.set(c - 5, cy + 3, PINK[1]).set(c + 5, cy + 3, PINK[1]).set(c + 2, cy - 5, SESAME[1]).set(c - 4, cy - 3, RICE[0]);
  } else {
    const t = (turn * Math.PI) / 2 + 0.9;
    for (const k of [0, 1]) for (const [dx, dy] of [[0, 0], [1, 1], [1, 0], [0, 1]]) p.set(c + Math.cos(t + k * 1.1) * 3.6 + dx, cy + Math.sin(t + k * 1.1) * 3.6 + dy, k ? CLAY : '#141414');
  }
  return p;
}
/** The same pose under a coat of flour. */
const floured = (p: Px): Px => {
  const o = new Px(p.w, p.h);
  p.d.forEach((c, i) => { o.d[i] = c === '#D77757' ? (i % 7 === 3 ? '#E9C9B6' : FLOUR[0]) : c?.length === 9 ? RIM : c; });
  return o;
};

/** What it needs, on the ground: the basket for the finished ones, the block the sieve rocks on. */
function corner(mid: Px, front: Px, at: (x: number) => number): void {
  const b = at(3);
  [[-2, -7], [1, -7], [-1, -9], [2, -5], [-3, -5]].forEach(([dx, dy]) => mid.rect(b + dx - 1, top + dy, 3, 3, RICE[2])
    .set(b + dx + 1, top + dy + 2, RICE[0]).set(b + dx - 1, top + dy, RICE[3]));
  for (let y = 0; y < 5; y++) for (let x = -3; x <= 3; x++) if (Math.abs(x) < 3 || y < 4) front.set(b + x, top - 4 + y, y === 0 ? BAMBOO[3] : (x + y) % 2 ? BAMBOO[1] : BAMBOO[2]);
  const s = at(SIEVE);
  mid.rect(s - 6, top - 1, 13, 2, BAMBOO[1]).hline(s - 6, top - 1, 13, BAMBOO[2]).rect(s - 3, top - 3, 7, 2, BAMBOO[0]);
}
/**
 * Its round. It shakes the sieve; four times more flour, and the fillings are white and round. One does not stop growing:
 * it hops over Clawd's head and rolls away. Clawd after it, a dive, and it is in the ball itself, until they run into
 * the stand of the great bowl, where five sleepers sit up. There it stands, a yuanxiao with legs. It shakes, it sneezes,
 * it is a crab again; back to the sieve, the good ones into the basket, new fillings in.
 */
function sieving(S: number, long: number, dir: 1 | -1, cx: number, seed: number): Part[] {
  const at = (x: number) => (dir > 0 ? S + x : S + long - 1 - x), foot = G, r = rng(seed * 11 + 7);
  const as = (p: Pose | Px, paint?: (p: Px) => void): Px => { // drawn with the sieve on its left; the other way round it is the mirror image
    const d = p instanceof Px ? p : pose(p); paint?.(d);
    if (dir > 0) return d;
    const o = new Px(CELL.w, CELL.h); for (let y = 0; y < CELL.h; y++) for (let x = 0; x <= MID * 2; x++) o.set(MID * 2 - x, y, d.get(x, y));
    return o;
  };
  const scoop = (cols: string[]) => (p: Px) => { p.hline(1, 11, 4, BAMBOO[1]).hline(1, 10, 4, cols[0]).hline(2, 9, 2, cols[1]).set(4, 12, BAMBOO[1]); };
  const s = script({
    still: as({}), blink: as({ shut: true }), left: as({ look: -1 }), right: as({ look: 1 }), cheer: as({ left: 'out', right: 'out' }), low: as({ legs: 'folded' }), high: as({ legs: 'air', left: 'out', right: 'out' }),
    push0: as({ look: -1, left: 'out', legs: 'a' }), push1: as({ look: -1, left: 'out', legs: 'b' }), hold: as({ look: -1, left: 'out' }), proud: as({ shut: true, left: 'up', right: 'up' }),
    flour: as({ look: -1, left: 'up' }, scoop([FLOUR[0], RICE[3]])), fling: as({ look: -1, left: 'out' }), nuts: as({ look: -1, left: 'up' }, scoop([SESAME[0], SESAME[1]])),
    gasp: as({ look: -1, left: 'up', right: 'up' }), upward: as({ left: 'up', right: 'up' }), bang: as({ look: 1, over: BANG }),
    l0: as({ look: -1, legs: 'a' }), l1: as({ look: -1, legs: 'b' }), r0: as({ look: 1, legs: 'a', right: 'fore' }), r1: as({ look: 1, legs: 'b', right: 'fore' }), dive: as({ look: 1, legs: 'air', left: 'out', right: 'fore' }),
    t0: dough({ turn: 0 }), t1: dough({ turn: dir > 0 ? 1 : 3 }), t2: dough({ turn: 2 }), t3: dough({ turn: dir > 0 ? 3 : 1 }),
    ball: dough({}), ballBlink: dough({ eyes: 'shut' }), ballWide: dough({ eyes: 'wide', arms: 1 }), ballTo: dough({ look: dir }), ballOff: dough({ look: -dir }), b0: dough({ legs: [1, 2, 1, 2], look: -dir }), b1: dough({ legs: [2, 1, 2, 1], look: -dir }), ballUp: dough({ legs: [1, 1, 1, 1], eyes: 'wide', arms: 2 }),
    white: floured(as({})), whiteBlink: floured(as({ shut: true })), whiteUp: floured(as({ shut: true, left: 'up', right: 'up' })), sneeze: as({ shut: true, legs: 'folded', left: 'out', right: 'out' }),
  });
  type Name = Parameters<typeof s.put>[0];
  const tray: Beat[] = [], ball: Beat[] = [], puffs: Beat[] = [], bits: Beat[] = [], wake: Beat[] = [];
  let X = HOME;
  const put = (n: Name, ms: number, up = 0) => s.put(n, ms, at(X), foot - up);
  const sieve = (look: number, tilt = 0, dx = 0, t = s.now()) => tray.push([t, at(SIEVE) - 11 + dx * dir, top - 21, look * 3 + (dir > 0 ? tilt : [0, 2, 1][tilt])]);
  const walk = (goal: number, ms: number, a: Name, b: Name) => { for (let i = 0; X !== goal; i++) { X += Math.sign(goal - X); put((i >> 1) % 2 ? b : a, ms); } };
  /** A cloud of flour, its middle at (x, y): small, or as big as it gets. */
  const puff = (x: number, y: number, small = false, t = s.now()) => {
    (small ? [1, 2, 4] : [1, 2, 3, 4]).forEach((n, i) => puffs.push([t + i * 120, at(x) - 12, y - 10, n]));
    puffs.push([t + (small ? 3 : 4) * 120 + 40, at(x) - 12, y - 10, 0]);
  };
  const roll = (t: number, x: number, y: number, size: number, turn: number) => ball.push([
    t, at(Math.round(x)) - 8, Math.round(y) - 8, 1 + size * 4 + (((dir > 0 ? turn : -turn) % 4) + 4) % 4,
  ]);
  const shake = (look: number, n: number) => {
    for (let i = 0; i < n; i++) { const dx = [0, 1, 0, -1][i % 4]; X = HOME + dx; sieve(look, [0, 1, 0, 2][i % 4], dx); put(i % 2 ? 'push1' : 'push0', 130); }
    X = HOME;
    sieve(look);
  };

  // ---- from fillings to yuanxiao
  shake(0, 12);
  for (const look of [1, 2, 3]) {
    put('hold', 160); put('flour', 420); put('fling', 90); puff(SIEVE, top - 11, true); put('fling', 300); sieve(look);
    shake(look, 12);
  }
  put('proud', 620); put('still', 260);
  // ---- one of them goes on growing
  for (let i = 0; i < 4; i++) { sieve(4, 1 + (i % 2)); put('left', 170); }
  X = HOME; for (let i = 0; i < 3; i++) { X++; sieve(i < 1 ? 4 : 5, 1 + (i % 2)); put(i % 2 ? 'l1' : 'l0', 130); }
  for (let i = 0; i < 4; i++) { sieve(5, 1 + (i % 2)); put('gasp', 120); }
  // ---- over its head
  const land = X + 11, E = long - 9, caught = E - (long > 70 ? (long > 80 ? 22 : 14) : 5), hop = 15, from = s.now();
  sieve(6);
  for (let i = 0; i <= hop; i++) { const k = i / hop; roll(from + i * 45, SIEVE + 1 + (land - SIEVE - 1) * k, top - 12 + 7 * k - 25 * 4 * k * (1 - k) * 0.9, i < 8 ? 0 : 1, i >> 2); }
  put('gasp', 200); put('upward', 300); put('right', hop * 45 - 500);
  puff(land, top - 3, true);
  const bounce = [2, 4, 5, 4, 2, 0]; bounce.forEach((up, i) => roll(s.now() + i * 45, land + Math.min(1, i >> 1), top - 5 - up, 1, 1 + (i >> 1)));
  put('bang', 460);
  // ---- after it, and in
  const start = s.now(), run = caught - 9 - X, t = run * 62;
  for (let i = 1; i <= caught - land; i++) roll(start + (i / (caught - land)) * t - 20, land + i, top - 6, i > (caught - land) / 2 ? 2 : 1, 2 + (i >> 2));
  walk(caught - 9, 62, 'r0', 'r1');
  [1, 2, 3, 4, 4, 4, 3, 2, 0].forEach((up) => { X++; put('dive', 32, up); });
  ball.push([s.now(), at(caught) - 8, top - 14, 0]);
  puff(X, top - 7);
  for (let i = 0; X < E; i++) { X++; put((['t0', 't1', 't2', 't3'] as const)[(i >> 2) % 4], 58); }
  // ---- the bowl
  const hit = s.now(), wx = cx - HALF - 1, wy = LIP - WAKE.up, stir = (ms: number, n: number) => wake.push([ms, wx, wy, n]);
  puff(E + 4, top - 8);
  for (const [ms, n] of [[0, 1], [130, 2], [900, 3], [2500, 4], [2640, 3]]) stir(hit + ms, n);
  for (const up of [2, 4, 3, 1]) { X--; put('ballUp', 65, up); }
  put('ballWide', 760); put('ballBlink', 140); put('ball', 520); put('ballTo', 900); put('ballBlink', 140); put('ballTo', 420); put('ballOff', 380);
  for (let i = 0; i < 3; i++) { X--; put(i % 2 ? 'b1' : 'b0', 190); }
  put('ballBlink', 300);
  // ---- out of it
  for (let i = 0; i < 10; i++) { X += i % 2 ? 1 : -1; if (i === 2) puff(X, top - 8); if (i === 7) puff(X, top - 7); put(i < 6 ? (i % 2 ? 'b0' : 'b1') : 'whiteBlink', 75); }
  put('white', 620); put('whiteBlink', 130); put('white', 340); put('whiteUp', 560);
  puff(X, top - 6); stir(s.now(), 2); stir(s.now() + 700, 3); stir(s.now() + 2100, 4); stir(s.now() + 2500, 0);
  put('sneeze', 420); put('blink', 200); put('still', 420);
  for (let i = 0; i < 2; i++) { put('low', 120); put('high', 80, 3); put('high', 130, 4); put('high', 80, 2); put('low', 110); }
  put('left', 240); walk(HOME, long > 80 ? 62 : 74, 'l0', 'l1');
  // ---- the good ones into the basket, new fillings in
  put('hold', 260); sieve(6, 2); put('hold', 120);
  [1, 2, 3].forEach((n, i) => bits.push([s.now() + i * 110, at(SIEVE - 6) - 14, top - 22, n])); bits.push([s.now() + 330, at(SIEVE - 6) - 14, top - 22, 0]);
  sieve(7, 2); put('hold', 360); sieve(7); put('blink', 130); put('nuts', 480); put('fling', 60);
  [4, 5, 6].forEach((n, i) => bits.push([s.now() + i * 90, at(SIEVE + 4) - 14, top - 22, n])); bits.push([s.now() + 270, at(SIEVE + 4) - 14, top - 22, 0]);
  put('fling', 270); sieve(0); put('hold', 300 + Math.round(r() * 200));
  const crab = s.part(), dur = crab.dur;

  // ---- the drawings of the rest
  const clouds = [0, 1, 2, 3, 4].map((n) => {
    const p = new Px(25, 21), blobs: [number, number, number, number][][] = [
      [], [[12, 13, 3.4, 0], [9, 14, 2.4, 1]], [[12, 11, 4.4, 0], [6, 13, 3.4, 1], [18, 13, 3.4, 1], [12, 15, 3, 0]],
      [[11, 9, 4, 0], [4, 11, 3, 1], [19, 11, 3.2, 0], [15, 14, 2.4, 1], [7, 15, 2, 1]],
      [[9, 6, 2.2, 1], [2.5, 9, 1.8, 2], [21, 8, 2, 1], [15, 11, 1.4, 2]],
    ];
    for (const [x, y, rad, c] of blobs[n]) p.disc(x, y, rad, [FLOUR[0], FLOUR[1], FLOUR[2]][c]);
    if (n === 2 || n === 3) for (const [x, y] of [[1, 5], [23, 6], [6, 3], [17, 3]]) p.set(x, y, FLOUR[1]);
    return p.outline((c) => (n < 4 ? '#B9CFCB' : c === FLOUR[2] ? '' : '#CADAD6'));
  });
  const thrown = [0, 1, 2, 3, 4, 5, 6].map((n) => {
    const p = new Px(29, 22), to = n < 4 ? -1 : -1, k = n < 4 ? (n - 1) / 2 : (n - 4) / 2;
    if (n) for (let i = 0; i < 4; i++) {
      const u = Math.min(1, k * 0.8 + i * 0.09), x = 22 + to * u * (n < 4 ? 19 : 13), y = (n < 4 ? 12 : 9) - Math.sin(u * Math.PI) * 6 + u * (n < 4 ? 4 : 6) + (i % 2);
      if (n < 4) p.rect(x, y, 3, 3, RICE[2]).set(x + 2, y + 2, RICE[0]); else p.rect(x, y, 2, 2, SESAME[0]);
    }
    return (dir > 0 ? p : flipped(p)).outline(line);
  });
  const none = (list: Beat[], x: number, y: number) => inOrder([[0, x, y, 0], ...list]);
  return [
    act(wakes(dir), none(wake, wx, wy), dur), act(sieves(), inOrder(tray), dur), act(thrown, none(bits, at(SIEVE - 6) - 14, top - 22), dur),
    act(balls(), none(ball, at(SIEVE) - 8, top - 20), dur), act(clouds, none(puffs, at(SIEVE) - 12, top - 20), dur), crab,
  ];
}

/* ------------------------------------------------------------- the people */
const COATS: Outfit[] = [
  [TEAL[2], TEAL[1], RICE[2], '#3A4B4F', '#2C3A3E'], ['#E3DAC6', '#C6BA9F', TEAL[2], '#4B696B', '#395456'], [APRICOT[1], '#C97F38', RICE[2], '#4A4642', '#383532'],
  [PINK[1], PINK[0], RICE[2], TEAL[1], TEAL[0]], ['#4B5B5F', '#364549', APRICOT[2], '#2F3C40', '#232D31'], ['#8DC3BB', '#69A39C', PINK[1], '#3A4B4F', '#2C3A3E'], ['#B9A26B', '#927D4C', RICE[2], '#4B5450', '#394140'],
];
const HEAD = ['bare', 'bun', 'buns', 'knit', 'fur', 'bare', 'flower'] as const, SMALL = ['buns', 'tuft', 'knit', 'tiger', 'tails', 'cap'] as const;
const body = (r: Dice) => pick(r, ['jacket', 'jacket', 'robe', 'skirt', 'shirt'] as const);
const wear = (r: Dice) => who(r, pick(r, COATS), { a: APRICOT[1], H: pick(r, [PINK[1], RICE[2]]) });
/** A bowl to eat from, held in front. */
const cupped = (p: Px, x: number, y: number): void => {
  p.hline(x, y, 5, RICE[2]).hline(x, y + 1, 5, TEAL[2]).hline(x + 1, y + 2, 3, TEAL[1]).set(x + 1, y - 1, RICE[3]).set(x + 3, y - 1, RICE[3]);
};

/* --------------------------------------------------------- lights to carry */
const GLOW = {
  y: APRICOT[2], Y: APRICOT[3], W: RICE[3], w: RICE[2], v: RICE[1], a: APRICOT[1], A: APRICOT[2], p: PINK[1], P: PINK[2], g: TEAL[3], G: TEAL[1],
  k: SESAME[0], t: APRICOT[1], b: BAMBOO[1], B: BAMBOO[3],
};
const RABBIT = [
  '...........ww..ww.', '...........wp..wp.', '...........wp..wp.', '...........ww..ww.', '...........wwwwww.', '..........wwwkwwkw', '..vwvwvww.wwwwwwpw', '.wwyyyyywwpwwwwwwp', 'wwyyYYYyywwwwwwww.',
  'wwyYWWWYyywwwwww..', 'wwyYWWWYyyww......', 'wwyyYYYyyyww......', '.wwyyyyyywww......', '..vwvwvwvwv.......', '.GGgggggggGG......', '.GBG......GBG.....', '..G........G......',
];
const HARE = [
  '.......ww.ww..', '.......wp.wp..', '.......wp.wp..', '.......wwwww..', '..www.wwkwkww.', '.wyyywwwwwwpw.', 'wyYYYywwwwww..', 'wyYWYywwww....',
  '.wyyyywww.....', '..wwwwww......', '....t..t......', '....t..t......',
];
const BUD = ['..P.P..', '.PpYpP.', 'PpYWYpP', '.ggggg.'];
const FISH = ['.....aa......', '...aAAAaa...a', '..aYAyAyAa.aa', '.akaYYyYyAaAa', '.aaYYYYyAaAA.', '..aAyAyAa.aAa', '...aaAaa...aa', '.....t.......', '.....t.......'];
const LOTUS_BUD = ['...P...', '..PpP..', '..PpP..', '.GPpPG.', '..gGg..'];
const LOTUS = ['.....P.....', '..P.PpP.P..', '.PpPpYpPpP.', 'PpPpYWYpPpP', '.pPpYYYpPp.', '..gGggGgg..', '...ggggg...'];
const MOONLET = ['..ggg..', '.wwYww.', 'wwYWYww', 'wYWWWYw', 'wwYWYww', '.wwYww.', '..ggg..', '...t...', '...t...', '...t...'];
/** Something hung by its middle from (x, y), which leans in the breeze; a soft light round it. */
function hang(parts: Part[], r: Dice, rows: string[], x: number, y: number, amp: 1 | 2 = 1): void {
  const w = rows[0].length, p = new Px(w + 10, rows.length + 13), mid = (w >> 1) + 5, cy = 7 + (rows.length >> 1);
  const lit = Math.min(8, 3 + (w >> 1));
  for (let j = 0; j < p.h; j++) for (let i = 0; i < p.w; i++) { const d = Math.hypot((i - mid) * 0.9, j - cy + 1); if (d < lit) p.set(i, j, d < lit - 2 ? '#FAC67C38' : '#FAC67C1c'); }
  const lamp = inked(rows, GLOW);
  p.vline(mid, 0, 7, BAMBOO[1]); lay(p, lamp, 4, 4);
  parts.push({ type: 'sway', px: p, x: x - mid, y, amp, dur: T(2.8 + r() * 1.8), delay: T(-r() * 5) });
}

/* --------------------------------------------------------- what is on the quay */
/** The layers of the picture, back to front. What is in `folk` and `near` has its line already. */
interface Layers { back: Px; mid: Px; folk: Px; front: Px; near: Px }
const PANES = '#FFF0D2';
/** The tangyuan shop, 58 wide: a tiled roof, a lit room behind a counter, the big pan on its stove. */
function shop(l: Layers, parts: Part[], late: Part[], r: Dice, x0: number, look: number): void {
  const m = x0 + 29, eave = top - 44, floor = top - 10;
  l.back.rect(x0 + 6, eave, 47, 44, PANES);
  for (let y = 0; y < 34; y++) for (let x = 0; x < 47; x++) if (y < 7 || (y < 10 && (x + y) % 2)) l.back.set(x0 + 6 + x, eave + y, APRICOT[3]); // the light is under the roof
  for (const y of [top - 27, top - 19]) { // shelves, with bowls and jars
    l.back.hline(x0 + 8, y, 43, BAMBOO[2]).hline(x0 + 8, y + 1, 43, BAMBOO[1]);
    for (let x = 10; x < 48; x += 6) {
      const X = x0 + x, k = Math.floor(r() * 4);
      if (k < 2) l.back.hline(X, y - 3, 5, k ? TEAL[4] : RICE[3]).hline(X, y - 2, 5, k ? TEAL[2] : TEAL[3]).hline(X + 1, y - 1, 3, k ? TEAL[1] : TEAL[2]);
      else if (k === 2) l.back.rect(X + 1, y - 5, 3, 1, BAMBOO[1]).rect(X, y - 4, 5, 4, TEAL[1]).vline(X + 1, y - 4, 4, TEAL[3]);
      else l.back.rect(X, y - 3, 4, 3, APRICOT[1]).hline(X, y - 3, 4, APRICOT[2]).set(X + 1, y - 4, BAMBOO[0]);
    }
  }
  for (const x of [x0 + 3, x0 + 53]) l.mid.rect(x, eave, 3, 45, POST[1]).vline(x, eave, 45, POST[2]).vline(x + 2, eave, 45, POST[0]).rect(x - 1, top - 2, 5, 3, STONE[1]);
  for (let y = 0; y < 12; y++) { // the roof: tiles in rows, corners that turn up
    const hw = 19 + Math.round((y / 11) ** 1.7 * 12);
    for (let x = -hw; x <= hw; x++) {
      const k = (x + 60) % 4, up = Math.abs(x) > 26 ? Math.abs(x) - 26 : 0;
      l.mid.set(m + x, eave - 12 + y - (up >> 1), k === 0 ? TEAL[0] : k === 1 ? TEAL[3] : y % 4 === 3 ? TEAL[1] : TEAL[2]);
    }
  }
  for (let x = -31; x <= 31; x++) {
    const up = Math.abs(x) > 26 ? (Math.abs(x) - 26) >> 1 : 0;
    l.mid.set(m + x, eave - up, (x + 60) % 4 < 2 ? TEAL[4] : TEAL[1]).set(m + x, eave + 1 - up, TEAL[0]);
  }
  l.mid.rect(m - 20, eave - 14, 41, 2, TEAL[3])
    .hline(m - 20, eave - 14, 41, TEAL[4]).rect(m - 22, eave - 16, 3, 3, TEAL[3]).rect(m + 20, eave - 16, 3, 3, TEAL[3])
    .set(m - 22, eave - 17, TEAL[4]).set(m + 22, eave - 17, TEAL[4]);
  l.mid.disc(m + 0.5, eave - 15.5, 3, RICE[2]).set(m, eave - 17, RICE[3]).set(m - 1, eave - 16, SESAME[1]).set(m + 1, eave - 16, SESAME[1]); // one of them on the ridge
  for (let k = 0; k < 4; k++) { // the short curtain, one on every cloth
    const x = x0 + 7 + k * 11, c = look % 2 ? [PINK[1], PINK[0]] : [TEAL[2], TEAL[1]];
    l.mid.rect(x, eave + 2, 10, 8, c[0])
      .vline(x + 9, eave + 2, 8, c[1]).hline(x, eave + 9, 10, c[1]).disc(x + 4.5, eave + 5.5, 2.6, RICE[2]).set(x + 5, eave + 6, RICE[0])
      .set(x + 3, eave + 4, RICE[3]);
  }
  // the cook, somebody who serves, and the counter in front of them
  const hand = (x: number, flip: boolean, cooks: boolean) => {
    const p = person(who(r, cooks
      ? [RICE[2], RICE[1], TEAL[2], TEAL[1], TEAL[0]]
      : pick(r, COATS), { h: cooks ? TEAL[2] : TEAL[1], H: TEAL[0], t: TEAL[2] }), {
        head: cooks ? 'scarf' : 'bun', body: 'apron', face: 'smile', left: 'hip', right: 'fore', beside: 3,
        extra: cooks ? (q) => q.line(13, 11, 16, 16, BAMBOO[1]) : undefined, line,
      });
    const o = new Px(p.w, 14); lay(o, p, 0, 0);
    parts.push({ type: 'bob', px: flip ? flipped(o) : o, x, y: floor - 13, dur: T(1.6 + r() * 0.8), delay: T(-r() * 2) });
  };
  l.front.rect(x0 + 4, floor, 50, 11, STONE[1]);
  for (let y = 0; y < 11; y++) for (let x = 0; x < 24; x++) l.front.set(x0 + 4 + x, floor + y, y % 3 === 2 || (x + (Math.floor(y / 3) % 2) * 3) % 6 === 0
    ? STONE[0]
    : STONE[2]); // the stove, of brick
  l.front.rect(x0 + 28, floor, 26, 11, TEAL[1]).hline(x0 + 27, floor, 28, BAMBOO[3]).hline(x0 + 27, floor + 1, 28, BAMBOO[1]);
  for (const x of [33, 41, 49]) l.front.disc(x0 + x + 0.5, floor + 6.5, 2.6, RICE[2]).set(x0 + x - 1, floor + 5, RICE[3]).set(x0 + x + 1, floor + 7, RICE[0]);
  l.front.ellipse(x0 + 16, floor + 7.5, 4.5, 3.6, '#24434A').rect(x0 + 12, floor + 8, 9, 3, '#24434A');
  l.front.ellipse(x0 + 16, floor, 12, 3.4, SESAME[1]).ellipse(x0 + 16, floor - 0.5, 11, 2.6, '#BFE0DA').hline(x0 + 3, floor, 2, SESAME[0]).hline(x0 + 27, floor, 2, SESAME[0]);
  hand(x0 + 9, false, true); hand(x0 + 32, r() < 0.5, false);
  [0, 1, 2].forEach((of) => late.push({
    type: 'frame',
    px: one([['..a...a.', '.aA.aAa.', 'aAYaAYAa'], ['...a..a.', 'a.aA.Aa.', 'aAYAaYAa'], ['.a..a...', '.Aa.Aa.a', 'aYAaAYAa']][of], { a: APRICOT[1], A: APRICOT[2], Y: RICE[3] }),
    x: x0 + 12, y: floor + 8, of, n: 3, dur: 0.7,
  }));
  [[8, 0], [13, 1], [18, 0], [22, 1], [15, -1]].forEach(([dx, dy], i) => late.push({
    type: 'bob', px: one(['.oo.', 'owWo', 'owwo'], { o: RIM, w: RICE[2], W: RICE[3] }), x: x0 + dx - 2, y: floor - 3 + dy,
    dur: T(1.4 + (i % 3) * 0.5), delay: T(-i * 0.4),
  }));
  smoke(late, x0 + 14, floor - 6, { rise: 26, drift: 5, n: 4, dur: 5, cols: ['#DCECE8', '#C9E0DB'] });
  for (const x of [47, 40]) for (let k = 0; k < (x === 47 ? 4 : 2); k++) l.near.hline(x0 + x, floor - 2 - k * 2, 6, k % 2 ? RICE[2] : TEAL[4])
    .hline(x0 + x + 1, floor - 1 - k * 2, 4, k % 2 ? TEAL[3] : TEAL[2]); // bowls in piles
  for (const x of [-1, 59]) hang(late, r, MOONLET, x0 + x, eave - 1);
}

/** A table where they are made, 50 wide: dough, black sesame, pink beans, white ones in rows. */
function kneading(l: Layers, parts: Part[], r: Dice, x0: number): void {
  const m = x0 + 25, y = top - 9;
  const folk = [[2, 'hold'], [17, 'fore'], [32, 'hold']] as const;
  folk.forEach(([dx, arm], i) => {
    const p = person(who(r, COATS[(i * 2 + Math.floor(r() * 3)) % COATS.length], { a: APRICOT[1] }), {
      head: pick(r, ['bun', 'scarf', 'bare', 'buns'] as const), body: i === 1 ? 'apron' : 'jacket', left: arm, right: 'hold', line,
    }), o = new Px(p.w, 15);
    lay(o, p, 0, 0);
    if (i === 1) parts.push({ type: 'bob', px: o, x: x0 + dx, y: y - 13, dur: 0.9, delay: T(-r()) }); else lay(l.folk, o, x0 + dx, y - 13);
  });
  const t = l.front;
  t.ellipse(m + 0.5, y + 1.5, 24, 3.6, BAMBOO[1]).ellipse(m + 0.5, y + 0.5, 24, 3.2, BAMBOO[3]).ellipse(m + 0.5, y + 0.5, 21, 2.2, '#EADFB8');
  for (const x of [m - 17, m + 16]) t.rect(x, y + 4, 2, 6, BAMBOO[1]).vline(x, y + 4, 6, BAMBOO[2]);
  t.rect(m - 9, y + 5, 19, 1, BAMBOO[1]);
  for (let x = -14; x <= 14; x++) t.vline(m + x, y + 4, 2 + (Math.abs(((x + 28) % 7) - 3) < 2 ? 2 : 1), Math.floor((x + 28) / 7) % 2 ? TEAL[2] : RICE[2]); // the cloth
  const n = l.near;
  const dish = (x: number, heap: string, light: string) => n.hline(x, y, 7, TEAL[4])
    .hline(x + 1, y + 1, 5, TEAL[2]).hline(x + 1, y - 1, 5, heap).hline(x + 2, y - 2, 3, heap).set(x + 2, y - 2, light);
  dish(m - 21, SESAME[0], '#7A7478'); dish(m + 14, PINK[0], PINK[2]);
  n.ellipse(m + 0.5, y, 5, 2.2, RICE[2]).hline(m - 2, y - 2, 4, RICE[3]).hline(m - 3, y + 1, 8, RICE[0]); // the dough
  for (const X of [m - 13, m + 6]) {
    n.rect(X, y - 1, 8, 4, TEAL[3]).hline(X, y + 2, 8, TEAL[2]);
    for (const [dx, dy] of [[0, -1], [3, -1], [6, -1], [0, 1], [3, 1], [6, 1]]) n.rect(X + dx, y + dy, 2, 2, RICE[3]).set(X + dx + 1, y + dy + 1, RICE[0]);
  } // the finished ones, on trays
}

/** A millstone turning rice into flour, 42 wide; somebody walks with the bar. */
function mill(l: Layers, parts: Part[], r: Dice, x0: number): void {
  const c = x0 + 15, p = l.front;
  p.rect(c - 9, top - 7, 3, 8, BAMBOO[1])
    .rect(c + 7, top - 7, 3, 8, BAMBOO[1]).vline(c - 9, top - 7, 8, BAMBOO[2]).vline(c + 7, top - 7, 8, BAMBOO[2])
    .rect(c - 11, top - 9, 23, 2, BAMBOO[2]).hline(c - 11, top - 9, 23, BAMBOO[3]);
  p.ellipse(c + 0.5, top - 11, 12, 3, STONE[1]).ellipse(c + 0.5, top - 12, 12, 2.6, STONE[3]).ellipse(c + 0.5, top - 12, 10, 1.7, RICE[2]);
  for (let y = 0; y < 7; y++) for (let x = -7; x <= 7; x++) p.set(c + x, top - 19 + y, x < -4 ? STONE[2] : x > 3 ? STONE[0] : STONE[1]);
  p.ellipse(c + 0.5, top - 19, 7.5, 2.2, STONE[3]).ellipse(c + 0.5, top - 19, 3, 1, RICE[3]).ellipse(c + 0.5, top - 12.5, 7.5, 1.4, STONE[0]);
  p.rect(c - 1, top - 23, 4, 4, RICE[2]).hline(c, top - 24, 2, RICE[3]).set(c + 2, top - 20, RICE[0]); // rice to go in
  p.rect(c - 15, top - 11, 4, 2, STONE[2]).rect(c - 15, top - 9, 2, 3, RICE[3]); // the spout, and a pail under it
  p.rect(c - 18, top - 5, 8, 6, BAMBOO[1]).hline(c - 18, top - 5, 8, RICE[3]).hline(c - 18, top - 3, 8, BAMBOO[3]).hline(c - 18, top, 8, BAMBOO[0]);
  [0, 1, 2].forEach((of) => {
    const g = new Px(15, 5);
    for (let x = -7; x <= 7; x++) if ((x + 30 + of * 2) % 6 === 0) g.vline(x + 7, 0, 5, x > 3 ? '#35626A' : STONE[0]);
    parts.push({ type: 'frame', px: g, x: c - 7, y: top - 17, of, n: 3, dur: 1.5 });
  });
  const body0 = flipped(person(wear(r), { head: 'scarf', body: 'jacket', left: 'down', right: 'fore', line })), o = new Px(40, 18);
  lay(o, body0, 18, 0); for (let x = 2; x <= 19; x++) o.set(x, 7 + Math.round((x - 2) / 5), BAMBOO[1]).set(x, 8 + Math.round((x - 2) / 5), BAMBOO[0]);
  parts.push({ type: 'pace', px: o, x: c + 1, y: top - 16, dur: 3.4, delay: T(-r() * 3) });
}

/** Two with their bowls at a low table, 42 wide. */
function supper(l: Layers, parts: Part[], late: Part[], r: Dice, x0: number): void {
  const m = x0 + 21;
  for (const side of [-1, 1]) {
    const small = side > 0 && r() < 0.5, x = side < 0 ? x0 + 1 : x0 + 27;
    l.front.rect(side < 0 ? x0 + 5 : x0 + 31, top - 5, 7, 2, BAMBOO[3])
      .rect(side < 0 ? x0 + 6 : x0 + 32, top - 3, 1, 4, BAMBOO[1]).rect(side < 0 ? x0 + 10 : x0 + 36, top - 3, 1, 4, BAMBOO[1]);
    const p = small
      ? kid(wear(r), { head: pick(r, SMALL), body: 'jacket', left: 'hold', right: 'hold', over: (q) => cupped(q, 4, 11), line })
      : person(wear(r), { head: pick(r, HEAD), body: 'sit', face: pick(r, ['smile', 'laugh'] as const), left: 'hold', right: 'hold', over: (q) => cupped(q, 6, 11), line });
    parts.push({ type: 'bob', px: side > 0 ? flipped(p) : p, x: small ? x + 1 : x, y: small ? top - 17 : top - 18, dur: T(1.8 + r()), delay: T(-r() * 2) });
  }
  const t = l.front;
  t.rect(m - 7, top - 7, 15, 2, BAMBOO[2]).hline(m - 7, top - 7, 15, BAMBOO[3]).rect(m - 6, top - 5, 2, 6, BAMBOO[1]).rect(m + 5, top - 5, 2, 6, BAMBOO[1]);
  t.hline(m - 5, top - 10, 10, RICE[3]).hline(m - 5, top - 9, 10, TEAL[3]).hline(m - 4, top - 8, 8, TEAL[2]);
  for (const x of [-4, -1, 2]) t.rect(m + x, top - 12, 3, 2, RICE[2]).set(m + x, top - 12, RICE[3]);
  smoke(late, m - 1, top - 15, { rise: 18, drift: 4, n: 3, dur: 4.4, cols: ['#DCECE8', '#C9E0DB'] });
}

/** A child with a paper rabbit on wheels, 40 wide. */
function pulling(parts: Part[], r: Dice, x0: number): void {
  const p = new Px(37, 20);
  for (let y = 0; y < 20; y++) for (let x = 0; x < 24; x++) { const d = Math.hypot(x - 7, y - 11); if (d < 8) p.set(x, y, d < 6 ? '#FAC67C38' : '#FAC67C1c'); }
  lay(p, inked(RABBIT, GLOW), 0, 1);
  p.line(15, 16, 25, 17, BAMBOO[1]);
  lay(p, kid(wear(r), { head: pick(r, SMALL), body: 'jacket', face: 'laugh', left: 'down', right: r() < 0.5 ? 'up' : 'down', line }), 23, 5);
  parts.push({ type: 'pace', px: r() < 0.5 ? p : flipped(p), x: x0, y: top - 18, dur: T(5 + r() * 2), delay: T(-r() * 4) });
}

const SLIPS = [RICE[2], APRICOT[2], TEAL[4], PINK[2], RICE[2], TEAL[5]];
/** Riddles on strips of paper, 42 wide, and who is stuck on one. */
function riddles(l: Layers, parts: Part[], r: Dice, x0: number): void {
  const p = l.mid;
  for (const x of [x0 + 2, x0 + 37]) {
    p.rect(x, top - 41, 2, 42, BAMBOO[2]).vline(x + 1, top - 41, 42, BAMBOO[1]);
    for (const y of [36, 24, 12]) p.hline(x, top - y, 2, BAMBOO[0]);
    p.rect(x - 1, top - 1, 4, 2, STONE[1]);
  }
  for (const y of [top - 39, top - 24]) p.hline(x0 - 1, y, 44, BAMBOO[3]).hline(x0 - 1, y + 1, 44, BAMBOO[1]);
  p.rect(x0 + 16, top - 45, 8, 1, TEAL[2])
    .hline(x0 + 12, top - 44, 16, TEAL[3]).hline(x0 + 7, top - 43, 26, TEAL[2]).hline(x0 + 1, top - 42, 38, TEAL[1])
    .hline(x0 - 1, top - 41, 42, TEAL[3]);
  for (const [row, y] of [top - 37, top - 22].entries()) for (let g = 0; g < 2; g++) {
    const s = new Px(17, 13);
    for (let i = 0; i < 3; i++) {
      const h = 7 + ((i * 2 + g + row * 3) % 4), c = SLIPS[(i + g * 3 + row * 2 + Math.floor(r() * 2)) % SLIPS.length];
      s.vline(1 + i * 5 + 2, 0, 2, BAMBOO[1]).rect(1 + i * 5, 2, 4, h, c).vline(1 + i * 5 + 3, 2, h, shade(c, 0.16)).hline(1 + i * 5, 2, 4, TEAL[2]);
    }
    parts.push({ type: 'sway', ...cut(s, x0 + 5 + g * 16, y - 1, line)!, amp: 1, dur: T(2.6 + r() * 1.6), delay: T(-r() * 4) });
  }
  const a = person(wear(r), {
    head: pick(r, HEAD), body: body(r), face: 'up', left: 'down', right: 'high', line,
  }), b = r() < 0.5
    ? kid(wear(r), { head: pick(r, SMALL), body: 'jacket', face: 'up', right: 'wave', line })
    : person(wear(r), { head: pick(r, HEAD), body: body(r), face: 'up', left: 'hip', right: 'hip', line });
  parts.push({ type: 'hop', px: a, x: x0 + 6, y: top - 16, dur: T(5 + r() * 3), delay: T(-r() * 4) }); lay(l.near, b, x0 + 23, top + 2 - b.h);
}

/** Lights for sale, 46 wide. */
function lights(l: Layers, _parts: Part[], late: Part[], r: Dice, x0: number, look: number): void {
  const p = l.mid, y0 = top - 47;
  for (const x of [x0 + 2, x0 + 41]) p.rect(x, y0, 2, 48, BAMBOO[2]).vline(x + 1, y0, 48, BAMBOO[1]).rect(x - 1, top - 1, 4, 2, STONE[1]);
  for (let x = -2; x <= 47; x++) {
    const k = Math.floor((x + 2) / 5) % 2;
    for (let y = 0; y < 5; y++) p.set(x0 + x, y0 - 5 + y + (Math.abs(x - 22) > 20 ? 1 : 0), k ? RICE[2] : look % 2 ? APRICOT[2] : TEAL[3]);
    if ((x + 2) % 5 > 0 && (x + 2) % 5 < 4) p.set(x0 + x, y0 + (Math.abs(x - 22) > 20 ? 1 : 0), k ? RICE[1] : look % 2 ? APRICOT[1] : TEAL[2]);
  }
  p.hline(x0, y0 + 21, 46, BAMBOO[3]).hline(x0, y0 + 22, 46, BAMBOO[1]);
  const upper = shuffled(r, [HARE, FISH, LOTUS]), lower = shuffled(r, [MOONLET, LOTUS, MOONLET]);
  upper.slice(0, 2).forEach((rows, i) => hang(late, r, rows, x0 + 13 + i * 19, y0 + 2));
  lower.slice(0, 2).forEach((rows, i) => hang(late, r, rows, x0 + 10 + i * 25, y0 + 23));
  const q = person(wear(r), { head: 'knit', body: 'jacket', face: 'laugh', left: 'hold', right: 'wave', line }), o = new Px(q.w, 14); lay(o, q, 0, 0); lay(l.folk, o, x0 + 15, top - 18);
  l.front.rect(x0 + 6, top - 6, 33, 7, TEAL[2]).hline(x0 + 5, top - 6, 35, BAMBOO[3]).hline(x0 + 6, top - 5, 33, TEAL[1]);
  for (let x = 0; x < 33; x++) if (x % 6 < 4) l.front.set(x0 + 6 + x, top - 3 + (x % 6 === 0 || x % 6 === 3 ? 0 : 1), RICE[2]);
}

const PLUM: TreeKit = {
  bark: ['#3B4C4C', '#586A68', '#80918B'], pal: ['#8DB3AE', '#BCD5CE', '#DFEAE3', '#F6F6EE', '#FFFFFF'], hi: '#F9D9D3', lo: '#A9C6BF',
  leaf: (r) => one(pick(r, [['a'], ['ab'], ['a', 'b']]), { a: '#E7EFEA', b: '#BFD6D0' }),
};
/** A white plum in flower with two lights in it, 44 wide. */
function plum(l: Layers, parts: Part[], late: Part[], r: Dice, x: number, s: number): void {
  const seed = Math.floor(r() * 1000);
  bole(l.back, x, top + 1, s, seed, PLUM);
  crown(parts, x, top + 1, s, seed, () => top + 1, PLUM);
  hang(late, r, pick(r, [HARE, FISH]), x - Math.round(12 * s), Math.round(top - 31 * s), 1); hang(late, r, MOONLET, x + Math.round(13 * s), Math.round(top - 32 * s), 1);
}
/** A bamboo pole that bends under its light. */
function pole(l: Layers, late: Part[], r: Dice, x: number, dir: number, rows: string[]): void {
  const h = 44 + Math.floor(r() * 7);
  for (let i = 0; i <= h; i++) {
    const lean = Math.round(12 * (i / h) ** 3.2), c = i % 9 === 8 ? BAMBOO[0] : BAMBOO[2];
    l.mid.set(x + lean * dir, top - i, c);
    if (i < h * 0.6) l.mid.set(x + 1 + lean * dir, top - i, BAMBOO[1]);
  }
  l.mid.rect(x - 1, top - 1, 4, 2, STONE[1]);
  hang(late, r, rows, x + 12 * dir, top - h, 2);
}

/** A boat with a woven roof, tied up behind the quay: what shows of it over the edge, 50 wide. */
function boat(parts: Part[], late: Part[], r: Dice, x0: number, flip: boolean): void {
  const p = new Px(52, 30), HULL = ['#234A4F', '#3A6A6E', '#5E8F90'], b = 28;
  for (let x = 0; x < 50; x++) {
    const k = Math.abs(x - 24.5) / 25, y = b - 5 - Math.round(6 * k ** 3);
    p.vline(1 + x, y, b - y + 1, HULL[1]).set(1 + x, y, HULL[2]).set(1 + x, y + 1, HULL[0]);
  }
  for (let x = -12; x <= 12; x++) {
    const h = Math.round(13 * Math.sqrt(1 - (x / 12.6) ** 2));
    for (let y = 0; y < h; y++) p.set(23 + x, b - 5 - y, (x + 14) % 7 === 0 ? BAMBOO[2] : (x + y) % 2 ? '#4C5A5A' : '#5F6E6C');
    p.set(23 + x, b - 5 - h, BAMBOO[2]);
  }
  p.rect(13, b - 11, 5, 6, APRICOT[3]).rect(14, b - 10, 3, 5, APRICOT[2]);
  lay(p, person(wear(r), { head: 'straw', body: 'shirt', left: 'down', right: 'fore', line }), 34, b - 20);
  for (let y = 0; y < 26; y++) p.set(48 - Math.round(y / 9), y + 1, BAMBOO[y % 7 === 6 ? 0 : 2]);
  p.vline(1, 3, 21, BAMBOO[2]).hline(1, 3, 6, BAMBOO[2]); // the bow light's post
  p.outline(line);
  const o = new Px(52, 30); lay(o, p, 0, 0); // nothing under the edge
  parts.push({ type: 'bob', px: flip ? flipped(o) : o, x: x0, y: top - 30, dur: T(4 + r() * 2), delay: T(-r() * 3) });
  hang(late, r, MOONLET, x0 + (flip ? 45 : 6), top - 26);
}

/** A mother duck and three behind her, on the water. */
const DUCKLING = ['.yy..', 'yykya', '.yyy.', 'yyyyy', '.yyy.'];
function ducks(): Px {
  const p = new Px(40, 9);
  [0, 1, 2].forEach((i) => p.sprite(DUCKLING, { y: '#F6D78E', k: SESAME[0], a: APRICOT[0] }, 1 + i * 8, 3 + (i % 2)));
  return p.sprite(['....www...', '....wkwaa.', '....www...', 'w...www...', 'wwwwwwwww.', '.wwvvvwww.', '..wwwwww..'], { w: RICE[2], v: RICE[0], k: SESAME[0], a: APRICOT[1] }, 27, 1)
    .outline(line);
}

/* ---------------------------------------------------------------- the quay */
type Act = 'shop' | 'kneading' | 'mill' | 'supper' | 'rabbit' | 'riddles' | 'lights' | 'plum' | 'pair';
/** How much of the quay each takes. */
const ROOM: Record<Act, number> = { shop: 68, kneading: 54, mill: 56, supper: 46, rabbit: 44, riddles: 48, lights: 54, plum: 46, pair: 34 };
const SHOWPIECES: Act[] = ['shop', 'kneading', 'lights'], OTHERS: Act[] = ['rabbit', 'riddles', 'mill', 'supper', 'plum', 'pair'];
/** What fills a wide quay, again and again. */
const FILL: Act[] = ['pair', 'supper', 'rabbit', 'plum', 'shop', 'riddles', 'mill', 'pair', 'lights', 'kneading', 'rabbit'];

function lanternStrip(w: number, seed: number): Strip {
  const r = rng(seed), layer = () => new Px(w, MARKET_H), l: Layers = { back: layer(), mid: layer(), folk: layer(), front: layer(), near: layer() };
  const parts: Part[] = [], late: Part[] = [];
  // ---- the bowl, and beside it, on the side with more room, where Clawd works: both whole on the narrowest strip
  let cx = clampI(w * (0.32 + r() * 0.36), HALF + 1, w - HALF - 2);
  const least = cornerOf(0) + HALF + 1;
  if (Math.max(cx, w - cx) < least) cx = cx < w / 2 ? w - least : least;
  const left = cx > w - cx || (cx === w - cx && r() < 0.5), long = cornerOf((left ? cx : w - cx) - HALF - 1 > 190 && w < 260 ? 120 : (left ? cx : w - cx) - HALF - 1);
  const S = left ? cx - HALF - long : cx + HALF + 1, at = (x: number) => (left ? S + x : S + long - 1 - x);
  bowl(l.mid, cx); corner(l.mid, l.front, at);
  const crab = sieving(S, long, left ? 1 : -1, cx, seed);
  for (const [dx, dy, n] of [[-11, -8, 3], [3, -12, 4], [13, -7, 3]]) smoke(late, cx + dx, LIP + dy, { rise: 26, drift: dx < 0 ? 4 : 7, n, dur: 6.4, cols: ['#E3F0EC', '#CFE4DF'] });

  const moored: Part[] = [], lamps: Part[] = [];
  if (long > 70) boat(moored, lamps, r, at(left ? HOME + (long > 80 ? 4 : -2) : HOME + (long > 80 ? 55 : 49)), !left);
  parts.push(...moored, ...lamps);

  // ---- who stands where: every act has a stretch of the quay to itself, in a different order each time
  const sides = [{ a: 2, b: left ? S - 2 : cx - HALF - 3, acts: [] as Act[] }, { a: left ? cx + HALF + 4 : S + long + 2, b: w - 2, acts: [] as Act[] }];
  const free = (s: (typeof sides)[number]) => s.b - s.a - s.acts.reduce((n, a) => n + ROOM[a], 0);
  const settle = (what: Act): boolean => { const [side] = sides.filter((s) => free(s) >= ROOM[what]).sort((p, q) => free(q) - free(p)); side?.acts.push(what); return side !== undefined; };
  [...shuffled(r, SHOWPIECES), ...shuffled(r, OTHERS)].forEach(settle);
  while (shuffled(r, FILL).filter(settle).length > 0); // then whatever fits, round after round
  const placed: [Act, number][] = [], gaps: { x: number; wide: number; lean: number }[] = [], LOW: (Act | undefined)[] = ['kneading', 'mill', 'supper', 'rabbit', 'pair'];
  for (const { a, b, acts } of sides) {
    const twins = (list: Act[]) => list.filter((k, i) => k === list[i + 1] || k === list[i + 2]).length;
    const order = Array.from({ length: 12 }, () => shuffled(r, acts)).sort((p, q) => twins(p) - twins(q))[0], xs = spread(r, order.map((k) => ROOM[k]), a, b, 0.3);
    let end = a;
    order.forEach((k, i) => {
      placed.push([k, xs[i]]);
      gaps.push({ x: (end + xs[i]) >> 1, wide: xs[i] - end, lean: LOW.includes(k) ? 1 : LOW.includes(order[i - 1]) ? -1 : 0 });
      end = xs[i] + ROOM[k];
    });
    gaps.push({ x: (end + b) >> 1, wide: b - end, lean: LOW.includes(order.at(-1)) ? -1 : 0 });
  }
  const seen: Partial<Record<Act, number>> = {};
  for (const [what, x] of placed) {
    const look = (seen[what] = (seen[what] ?? -1) + 1);
    if (what === 'shop') shop(l, parts, late, r, x + 5, look);
    else if (what === 'kneading') kneading(l, parts, r, x + 2);
    else if (what === 'mill') mill(l, parts, r, x + 4);
    else if (what === 'supper') supper(l, parts, late, r, x + 2);
    else if (what === 'rabbit') { pulling(parts, r, x + 2); }
    else if (what === 'riddles') riddles(l, parts, r, x + 3);
    else if (what === 'lights') lights(l, parts, late, r, x + 4, look);
    else if (what === 'plum') plum(l, parts, late, r, x + 23, 0.78);
    else { // two on their way, a lotus in the child's hands
      const p = person(wear(r), { head: pick(r, HEAD), body: body(r), face: pick(r, ['smile', 'laugh'] as const), right: 'wave', line }),
        k = kid(wear(r), { head: pick(r, SMALL), body: 'jacket', face: 'laugh', left: 'hold', right: 'hold', beside: 4, line });
      const o = new Px(k.w, 15); lay(o, k, 0, 0); lay(o, inked(BUD, GLOW), 2, 8);
      if (r() < 0.5) {
        lay(l.near, p, x + 1, top - 16);
        parts.push({ type: 'hop', px: o, x: x + 16, y: top - 13, dur: T(4 + r() * 3), delay: T(-r() * 4) });
      } else { lay(l.near, p, x + 18, top - 16); parts.push({ type: 'hop', px: o, x: x + 1, y: top - 13, dur: T(4 + r() * 3), delay: T(-r() * 4) }); }
    }
  }
  // whoever is on their own and a light on a pole, wherever two acts leave room for them
  for (const { x, wide, lean } of gaps) {
    if (wide >= 14) {
      const p = r() < 0.6
        ? person(wear(r), { head: pick(r, HEAD), body: body(r), face: 'smile', left: pick(r, ['down', 'hip', 'wave'] as const), line })
        : kid(wear(r), { head: pick(r, SMALL), body: 'jacket', face: 'laugh', left: 'up', line });
      parts.push({ type: 'hop', px: p, x: clampI(x - 7, 0, w - p.w), y: top + 2 - p.h, dur: T(4 + r() * 4), delay: T(-r() * 5) });
    }
    else if (lean && wide >= 3 && x + lean * 20 > 0 && x + lean * 20 < w && Math.abs(x - cx) > HALF + 6) pole(l, late, r, x, lean, pick(r, [HARE, FISH, MOONLET]));
  }

  // ---- the paving, the edge of it, the canal and the lights on that
  for (let x = 0; x < w; x++) {
    for (let y = 0; y < 5; y++) l.mid.set(x, G + y, y === 0 ? STONE[3] : y === 3 || (x + (y > 3 ? 9 : 0)) % 19 === 0 ? STONE[1] : r() < 0.09 ? STONE[3] : STONE[2]);
    l.mid.set(x, G + 5, STONE[0]);
    for (let y = 6; y < 13; y++) l.mid.set(x, G + y, y === 6 ? WATER[0] : (x * 3 + y * 11) % 29 < 6 && y % 2 ? WATER[2] : (x * 5 + y * 7) % 41 < 5 ? WATER[3] : WATER[1]);
  }
  for (const p of [l.back, l.mid, l.front]) p.outline(line);
  const px = l.back; for (const p of [l.mid, l.folk, l.front, l.near]) lay(px, p, 0, 0);
  /** A lotus leaf flat on the water, `k` wide, with its notch. */
  const leaf = (x: number, k: number) => {
    px.hline(x + 1, G + 8, k - 2, TEAL[3]).hline(x, G + 9, k, TEAL[2]).hline(x + 1, G + 10, k - 2, TEAL[1]).set(x + (k >> 1), G + 10, WATER[1]).set(x + (k >> 1) + 1, G + 9, WATER[1]);
  };
  // Lotus lights here and there on the water, a bud or a few pads between them: never two of a kind at the same distance.
  const lotus = inked(LOTUS, GLOW), bud = inked(LOTUS_BUD, GLOW), n = clampI(w / 78, 2, 24), gap = w / n;
  for (let i = 0; i < n; i++) {
    const x = clampI((i + 0.1 + r() * 0.62) * gap, 1, w - 14), what = i % 3 === 1 ? r() : 1;
    const pads = (at: number, k: number) => { if (at > 1 && at + k < w - 1) leaf(at, k); };
    if (what < 0.55) parts.push({ type: 'bob', px: bud, x: x + 3, y: G + 4, dur: T(2.8 + r() * 1.6), delay: T(-r() * 3) });
    else {
      for (const [dy, dx, wd] of [[7, 1, 11], [9, 2, 8], [11, 4, 5]]) px.hline(x + dx, G + dy + 1, wd, dy > 7 ? APRICOT[2] : APRICOT[3]);
      parts.push({ type: 'bob', px: lotus, x, y: G + 4, dur: T(2.4 + r() * 1.6), delay: T(-r() * 3) });
    }
    if (r() < 0.6) { pads(x + 15 + Math.floor(r() * 3), 7); if (r() < 0.6) pads(x + 23 + Math.floor(r() * 4), 5); }
  }
  for (let i = 0; i < Math.max(1, Math.round(w / 700)); i++) {
    const p = ducks(), x = clampI(w * (0.15 + r() * 0.7), 0, w - 40);
    late.push({ type: 'cross', px: p, x, y: G + 5, from: -x - 44, to: w - x + 4, rise: 0, dur: Math.round(46 + w / 12), delay: T(-r() * 40) });
  }

  const box = boxOf(w, MARKET_H, cx - HALF - 1, LIP - 24, cx + HALF + 1, top + 1);
  return { px, landmark: cx, box, parts: [...parts, ...late, ...crab] };
}

/* ------------------------------------------------- the town on the other bank */
const SHORE = 92; // how high the water reaches, from the bottom
const FAR = {
  sky: '#D9EDEA', walls: [['#D9EAE6', '#C3DCD8'], ['#CDE3DF', '#B7D4D0'], ['#E3EDE8', '#CCDFDA']],
  roof: [['#8FBDBB', '#76ABAA'], ['#A3CAC7', '#8ABAB7']], lit: ['#F7D08C', '#FBE3B4'], stone: ['#C4DAD6', '#A9C9C5', '#8FB7B4'],
};
/** A house on the far bank, one or two floors, the ends of its roof turned up. */
function house(px: Px, r: Dice, x0: number, base: number, wd: number, h: number, pale: boolean): void {
  const [wall, side] = pick(r, FAR.walls), [roof, dark] = FAR.roof[pale ? 1 : 0], floors = h > 17 ? 2 : 1;
  px.rect(x0, base - h, wd, h, wall).rect(x0 + wd - 3, base - h, 3, h, side);
  const tiles = (y: number, over: number, deep: number) => {
    for (let i = 0; i < deep; i++) { const out = Math.round(over * (i / (deep - 1)) ** 1.6); px.hline(x0 - out, y - deep + 1 + i, wd + out * 2, i % 2 ? dark : roof); }
    px.set(x0 - over - 1, y - 1, dark).set(x0 + wd + over, y - 1, dark).hline(x0 - over, y + 1, wd + over * 2, side);
  };
  if (floors === 2) tiles(base - (h >> 1), 2, 3);
  tiles(base - h, 3, 6);
  px.hline(x0 + 1, base - h - 6, wd - 2, dark).set(x0, base - h - 7, dark).set(x0 + wd - 1, base - h - 7, dark);
  for (let f = 0; f < floors; f++) for (let x = 3; x < wd - 5; x += 6) if (r() < 0.8) {
    const y = base - (h >> 1) * f - Math.min(8, (h / floors) | 0) + 1;
    px.rect(x0 + x, y, 3, 4, pick(r, FAR.lit)).set(x0 + x + 1, y + 1, '#E9B870');
  }
}
function lanternBack(w: number, seed: number): Px {
  const r = rng(seed * 19 + 5), h = BACKDROP_H, px = new Px(w, h), sea = h - SHORE;
  // the evening behind it, gone towards the top
  for (let y = 0; y < sea; y++) {
    const a = Math.round(Math.min(1, Math.ceil(((y - 4) / 74) * 7) / 7) * 215);
    if (a > 0) for (let x = 0; x < w; x++) px.set(x, y, FAR.sky + a.toString(16).padStart(2, '0'));
  }
  // where the canal goes under the bridge; the town on both sides of it
  const span = clampI(w * 0.2, 46, 74), bx = clampI(w * (0.3 + r() * 0.4), span * 0.6, w - span * 0.6), rad = span / 2 - 6;
  const moonX = clampI(bx + (r() < 0.5 ? -1 : 1) * (span * 0.55 + 10 + r() * 16), 14, w - 14), moonY = sea - 46;
  px.disc(moonX + 0.5, moonY + 0.5, 13, '#F1F1DF66')
    .disc(moonX + 0.5, moonY + 0.5, 9, '#FBF3DA').disc(moonX - 3, moonY - 1, 2, '#F2E6C4').disc(moonX + 3, moonY + 3, 1.6, '#F2E6C4')
    .disc(moonX + 2, moonY - 4, 1.2, '#F2E6C4');
  for (let i = 0; i < w / 40; i++) { const x = Math.floor(r() * w), y = 14 + Math.floor(r() * 34); if (Math.hypot(x - moonX, y - moonY) > 20) px.set(x, y, '#F4DDA6'); }
  for (let i = 0; i < w / 55; i++) {
    const x = 4 + Math.floor(r() * (w - 12)), y = 18 + Math.floor(r() * 40);
    if (Math.hypot(x - moonX, y - moonY) > 24) px.rect(x, y, 3, 3, '#F9D9A0').hline(x, y + 3, 3, '#EDB872').set(x + 1, y + 1, '#FFF3D6');
  } // lights let go into the sky
  for (let x = -8; x < w; ) { const wd = 15 + Math.floor(r() * 12); house(px, r, x, sea, wd, 24 + Math.floor(r() * 12), true); x += wd + 2 + Math.floor(r() * 7); }
  const tower = clampI(bx + (moonX > bx ? -1 : 1) * (span * 0.62 + 8 + r() * 14), 12, w - 12); // one that is taller
  for (let k = 0; k < 4; k++) {
    const hw = 9 - k * 1.6, y = sea - 22 - k * 10;
    px.rect(tower - hw + 2, y - 8, (hw - 2) * 2 + 1, 9, FAR.walls[1][0]);
    px.rect(tower - 1, y - 6, 3, 5, FAR.lit[k % 2]);
    for (let i = 0; i < 3; i++) px.hline(tower - hw - i, y - 10 + i, (hw + i) * 2 + 1, i % 2 ? '#76ABAA' : '#8FBDBB');
    px.set(tower - hw - 3, y - 9, '#76ABAA').set(tower + hw + 3, y - 9, '#76ABAA');
  }
  px.vline(tower, sea - 70, 8, '#76ABAA').rect(tower - 1, sea - 65, 3, 2, '#8FBDBB');
  px.rect(tower - 10, sea - 22, 21, 22, FAR.walls[1][0]);
  for (let x = -4; x < w; ) {
    const wd = 17 + Math.floor(r() * 14);
    if (x + wd < bx - span / 2 + 3 || x > bx + span / 2 - 5) house(px, r, x, sea, wd, 11 + Math.floor(r() * 10), false);
    x += wd + 1 + Math.floor(r() * 6);
  }
  // the bridge, steps up and steps down
  for (let x = -Math.ceil(span / 2) - 6; x <= span / 2 + 6; x++) {
    const k = Math.abs(x) / (span / 2 + 6), y = sea - Math.round((rad + 7) * Math.cos((k * Math.PI) / 2) ** 0.85) - 1;
    for (let Y = y; Y <= sea; Y++) if (Math.hypot(x, Y - sea) > rad) px.set(bx + x, Y, Y === y
      ? FAR.stone[2]
      : Math.hypot(x, Y - sea) < rad + 2 ? FAR.stone[2] : (x + Y * 3) % 9 === 0 ? FAR.stone[1] : FAR.stone[0]); else px.d[Y * w + clampI(bx + x, 0, w - 1)] = '#E6F3F0';
    if (x % 5 === 0) px.vline(bx + x, y - 4, 4, FAR.stone[1]); px.set(bx + x, y - 4, FAR.stone[2]);
  }
  for (const dx of [-rad * 0.7, 0, rad * 0.7]) {
    const y = sea - Math.round((rad + 7) * Math.cos((Math.abs(dx) / (span / 2 + 6)) * (Math.PI / 2)) ** 0.85) - 9;
    px.rect(bx + dx - 1, y, 3, 3, FAR.lit[0]).set(bx + dx, y + 1, '#FFF6DF');
  }

  // the canal: the town upside down in it, a trail under every light
  const over = [...px.d];
  for (let y = sea; y < h; y++) for (let x = 0; x < w; x++) {
    const d = y - sea, lean = [0, 0, 1, 1, 0, 0, -1, -1][d % 8], c = over[clampI(sea - 1 - d, 0, sea - 1) * w + clampI(x + lean, 0, w - 1)];
    const ring = Math.hypot(x - bx, d) <= rad, arch = Math.hypot(x - bx, d) < rad + 7 && !ring;
    px.set(x, y, d === 0 ? '#93BFBC' : d < 46 && ring ? '#E6F3F0' : d < 40 && arch ? '#B9D6D2' : c && c.length === 7 && d < 44 ? (FAR.lit.includes(c) ? '#F6DDAE' : '#C6DFDB') : '#D3E8E4');
  }
  for (let y = sea + 3; y < h; y += 2) for (let x = Math.floor(r() * 24); x < w; x += 14 + Math.floor(r() * 32)) px.hline(x, y, 5 + Math.floor(r() * 12), r() < 0.55 ? '#E9F5F2' : '#BBD9D5');
  for (let i = 0; i < 9; i++) px.hline(moonX - 4 + Math.floor(r() * 5), sea + 5 + i * 4, 4 + Math.floor(r() * 5), '#F8EFD3');
  for (let i = 0; i < w / 30; i++) {
    const x = Math.floor(r() * w), y = sea + 12 + Math.floor(r() * 34);
    px.hline(x - 1, y, 4, '#F2C98A').hline(x, y - 1, 2, '#FBE7BF').hline(x - 1, y + 2, 4, '#F8E3BC').hline(x, y + 4, 2, '#F8E3BC');
  } // lotus lights, a long way off
  mist(px, { from: 80, to: 38, seed });
  return px;
}

/* --------------------------------------------------- particles and creature */
const particles: ParticleSet = {
  speed: [20, 34],
  items: [
    [14, () => one(['.ooo.', 'oWwwo', 'owwvo', 'owvvo', '.ooo.'], { o: '#9DBFBA', W: '#FFFFFF', w: '#FAF7EF', v: '#E4DFD2' }), 'fall'], // a small one
    [8, () => one(['.ooo.', 'oWwko', 'owwvo', 'owvvo', '.ooo.'], { o: '#9DBFBA', W: '#FFFFFF', w: '#FAF7EF', v: '#E4DFD2', k: '#3A3B40' }), 'fall'],
    [26, (r) => one(pick(r, [['.a.', 'aba', '.a.'], ['a.a', '.b.', 'a.a'], ['.a', 'ab']]), { a: '#F4B45F', b: '#D98B35' }), 'fall'], // osmanthus
    [14, (r) => one(pick(r, [['ab'], ['a', 'b'], ['a.', '.b']]), { a: '#F0B8B6', b: '#E3979A' }), 'fall'],
    [18, () => one(['..a..', '.aba.', 'abcba', '.aba.', '..a..'], { a: '#FBE3B88c', b: '#F8CE8A', c: '#FFF6E2' }), 'twinkle'], // a light somewhere
    [14, () => one(['.a.', 'aba', '.a.'], { a: '#A5D3CD', b: '#5FABA8' }), 'twinkle'],
  ],
};
/** A yuanxiao on its way, bitten into: black sesame runs out of it. */
const BALL = [
  '....wwwwww.....', '..WWwwwwwwkk...', '.WWWwwwwwkKkk..', '.WWwwwwwwwkkkv.', 'WWwwwwwwwwwkkvv', 'wwwkwwwwkwwwkvv', 'wwwkwwwwkwwwkvv', 'wwpwwkkwwpwwvvv', 'wwwwwwwwwwwwvvv', '.wwwwwwwwwwvvv.', '.vwwwwwwwwvvvv.', '..vvvvvvvvvvv..', '....vvvvvvv....', '...tt....tt....', '...ttt...ttt...',
];
const critter: Critter = {
  px: new Px(17, 17).sprite(BALL, { W: '#FFFFFF', w: '#FAF6EC', v: '#DDD7C8', k: '#2A2B30', K: '#5D5A60', p: '#F0A6A8', t: TEAL[2] }, 1, 1)
    .outline((c) => (c === TEAL[2] ? TEAL[0] : '#6F9793')),
  faces: 1,
};

export const art: SkinArt = { stripH: MARKET_H, strip: lanternStrip, backdrop: lanternBack, particles, critter };
