// The first of April, and nothing is as it should be: the grass is pink, the trees are turquoise and stand on their heads
// with their roots in the air, and so does the cottage, its lawn on top and the cat asleep on that. Round about a horse is
// driven to market by its farmer, a fish angles for people, the washing stands up from the line, a kite flies a child.
// Clawd is the prankster, and the one who is fooled. Far off half the village hangs from the clouds.
import { BACKDROP_H } from '../look';
import { Px, mound, noise2, rng, type Dice } from './px';
import { T, boxOf, clampI, cut, flipped, hillLine, lay, mist, one, pick, shuffled, spread } from './kit';
import { BANG, CELL, MID, held, pose, script } from './clawd';
import { KID_WAIST, edge, kid, person, who, type Outfit } from './folk';
import { act, inOrder } from './stage';
import type { Beat, Critter, Part, ParticleSet, SkinArt, Strip } from './types';

const FOOLS_H = 104;
const G = FOOLS_H - 9, top = G - 1; // the first row of the ground, and the row that feet stand on

const PINK = ['#C9739A', '#E390B3', '#F3AFCA', '#FACBDD', '#FEE4EE'];
const TEAL = ['#2B9AA0', '#44B7B8', '#74D0CC', '#A9E4DD', '#D6F4EF'];
const LEMON = ['#CFA63A', '#EBCB50', '#F8E483', '#FDF3BC'];
const MILK = ['#CFDCE0', '#E6EFF0', '#F7FBFA', '#FFFFFF'];
const CLAY = '#D77757', INK = '#3A4652', WHITE = '#FFFFFF';

/** The line around things here: a deeper shade of the thing's own colour, never black. */
function line(c: string): string {
  if (c.length > 7) return ''; // steam, glass and thread have no edge
  if (TEAL.includes(c)) return '#1F7F88';
  if (PINK.includes(c)) return '#B25F87';
  if (LEMON.includes(c)) return '#A88430';
  if (MILK.includes(c)) return '#8FA9B2';
  return edge(c);
}
/** The other way up. */
const upended = (p: Px): Px => { const o = new Px(p.w, p.h); for (let y = 0; y < p.h; y++) for (let x = 0; x < p.w; x++) o.d[(p.h - 1 - y) * p.w + x] = p.d[y * p.w + x]; return o; };
type Spot = [x: number, y: number];

/* ------------------------------------------------------------ what swims about */
const FISH = ['....ff.....', 'a..aaaaa...', 'aa.aaaaaa..', '.aaaaaawka.', 'aa.aaaaaap.', 'a..bbbbb...', '....ff.....'];
const FISHES: Record<string, string>[] = [
  {
    a: LEMON[1], b: LEMON[2], f: PINK[1], w: WHITE, k: INK, p: PINK[0],
  }, { a: TEAL[1], b: TEAL[3], f: LEMON[1], w: WHITE, k: INK, p: PINK[1] }, { a: PINK[1], b: PINK[3], f: TEAL[1], w: WHITE, k: INK, p: PINK[0] },
];

/* --------------------------------------------------------------- the cottage */
/** The cottage as it was built, with the piece of lawn it stood on; `COTTAGE.x` is its middle. */
const COTTAGE = { w: 66, h: 60, x: 33 };
function cottage(r: Dice): Px {
  const p = new Px(COTTAGE.w, COTTAGE.h), m = COTTAGE.x, eave = 29;
  // the chimney first, the roof goes over it
  p.rect(m - 22, 9, 7, 16, PINK[1]).vline(m - 22, 9, 16, PINK[3]).vline(m - 16, 9, 16, PINK[0]).rect(m - 23, 7, 9, 2, PINK[2]).hline(m - 23, 7, 9, PINK[4]);
  for (let y = 11; y < 22; y += 3) p.hline(m - 21, y, 5, PINK[0]).set(m - 20 + ((y >> 1) % 2) * 2, y + 1, PINK[0]);
  // the front of the house up to the gable, and the roof over it to either side
  for (let y = 7; y < 49; y++) { const half = y < eave ? y - 6 : 20; for (let x = -half; x <= half; x++) p.set(m + x, y, y === eave ? MILK[0] : x > half - 3 || y > 46 ? MILK[1] : MILK[2]); }
  p.hline(m - 20, eave, 41, PINK[1]).hline(m - 20, eave + 1, 41, PINK[0]); // a beam, posts, struts in the gable
  for (const x of [-20, 19]) p.vline(m + x, eave, 19, PINK[1]).vline(m + x + 1, eave, 19, x < 0 ? PINK[2] : PINK[0]);
  for (let x = 0; x <= 27; x++) for (let k = 0; k < 8; k++) { // the two slopes, tiled
    const y = x + k, c = k === 0 ? TEAL[3] : k > 5 ? TEAL[0] : (x + (k >> 1) * 2) % 4 === 0 ? TEAL[0] : k < 3 ? TEAL[2] : TEAL[1];
    if (k < 7 || x < 27) p.set(m + x, y, c).set(m - x, y, k > 5 || (x + (k >> 1) * 2) % 4 === 0 ? TEAL[0] : k === 0 ? TEAL[4] : k < 3 ? TEAL[3] : TEAL[2]);
  }
  p.rect(m - 1, 0, 3, 9, TEAL[2]).vline(m + 1, 0, 9, TEAL[1]).hline(m - 1, 0, 3, LEMON[1]);
  p.disc(m + 0.5, 19.5, 5.4, LEMON[0]).disc(m + 0.5, 19.5, 4.2, (x, y) => (x + y < m + 18 ? LEMON[3] : LEMON[1])).vline(m, 15, 9, MILK[2]).hline(m - 4, 19, 9, MILK[2]);
  // door and windows
  p.rect(m - 5, 35, 11, 14, TEAL[0])
    .rect(m - 4, 34, 9, 1, TEAL[0]).rect(m - 4, 36, 9, 13, LEMON[1]).rect(m - 3, 35, 7, 1, LEMON[1]).vline(m - 4, 36, 13, LEMON[2])
    .vline(m + 4, 36, 13, LEMON[0]).vline(m, 36, 13, LEMON[0]).set(m + 2, 43, PINK[0]).rect(m - 2, 37, 2, 3, TEAL[3])
    .rect(m + 1, 37, 2, 3, TEAL[3]);
  for (const x of [-16, 9]) { // with a box of flowers under each window
    p.rect(m + x, 33, 8, 9, TEAL[1]).rect(m + x + 1, 34, 6, 7, TEAL[4]).rect(m + x + 1, 34, 2, 3, WHITE).vline(m + x + 3, 34, 7, MILK[2]).hline(m + x + 1, 37, 6, MILK[2]);
    p.rect(m + x - 1, 43, 10, 2, LEMON[0]).hline(m + x - 1, 43, 10, LEMON[1]);
    for (let i = 0; i < 10; i++) p.set(m + x - 1 + i, 42, i % 2 ? TEAL[0] : TEAL[1]).set(m + x - 1 + i, 41 - (i % 3 === 0 ? 1 : 0), i % 3 === 2 ? null : i % 2 ? PINK[1] : PINK[0]);
  }
  p.hline(m - 6, 48, 13, MILK[1]).hline(m - 7, 49, 15, MILK[0]);
  // the lawn, torn out of the ground with everything that stood on it
  for (let i = 0; i < 3; i++) p.vline(m + 23 + i * 2, 43 + (i % 2), 6, MILK[3]);
  p.hline(m + 22, 46, 7, MILK[1]);
  const nz = noise2(Math.floor(r() * 1e6) + 3);
  for (let x = -30; x <= 30; x++) {
    const deep = Math.round(3 + 3 * Math.sqrt(Math.max(0, 1 - (x / 30.5) ** 2)) + (nz(x / 3, 1.3) - 0.5) * 3);
    for (let y = 0; y < deep; y++) { const v = nz(x / 4, y / 2 + 9); p.set(m + x, 49 + y, y < 1 ? PINK[2] : y < 3 ? (v > 0.55 ? PINK[0] : PINK[1]) : v > 0.62 ? TEAL[4] : '#B4DFD9'); }
    if (r() < 0.62) p.vline(m + x, 47 + Math.floor(r() * 2), 2, r() < 0.5 ? PINK[1] : PINK[2]);
  }
  for (let i = 0; i < 5; i++) { const x = m - 24 + i * 12 + Math.floor(r() * 4); p.vline(x, 53, 3 + Math.floor(r() * 2), LEMON[0]).set(x + 1, 56, LEMON[0]); } // roots
  return p;
}
/** The gnome of that lawn, 7 wide, 13 high. */
const GNOME = ['...y...', '..yy...', '..yyy..', '.yyyyy.', '.YYYYY.', '.sksks.', '.wwpww.', '.wwwww.', '..www..', '.ttwtt.', '.ttttt.', '.bbbbb.', '.kk.kk.'];

/** A cat, asleep, startled, with something on its head, and laughing; 18 wide and 15 high, its paws on the last row but one. */
const NAP = ['.c...c............', '.ccccc............', '.ccccc..cccccc....', 'ckkckkccccoooccc..', 'cccpcccccccooocc..', '.ccccccccccccccct.', '..cccccccccctttt..'];
const AWAKE = [
  '.c...c............', '.ccccc............', 'ccccccc...........', 'cwkcwkc...........', 'cwkcwkccccccc.....', 'cccpccccccoooc....',
  '.cccccccccccooc..t', '..cccccccccccccctt', '..cc.cc..cc.ccct..',
];
const CAT = { w: 20, h: 17 };
function cat(mood: 'nap' | 'purr' | 'fright' | 'hat' | 'cross' | 'laugh' | 'laugh2'): Px {
  const p = new Px(CAT.w, CAT.h), pal = { c: MILK[2], o: LEMON[1], p: PINK[1], k: INK, w: WHITE, t: LEMON[1] }, foot = CAT.h - 2;
  if (mood === 'nap' || mood === 'purr') p.sprite(NAP, pal, 1, foot - 6).set(mood === 'purr' ? 18 : 17, foot - 3, LEMON[1]);
  else {
    const y = foot - 8 - (mood === 'laugh2' ? 1 : 0);
    p.sprite(AWAKE, pal, 1, y);
    if (mood === 'cross' || mood === 'hat') for (const x of [2, 5]) p.set(x, y + 3, MILK[2]).set(x + 1, y + 3, MILK[0]);
    if (mood === 'laugh' || mood === 'laugh2') {
      for (const x of [2, 5]) p.set(x, y + 3, MILK[2]).set(x + 1, y + 3, INK).set(x, y + 4, INK).set(x + 1, y + 4, MILK[2]).set(x - 1, y + 4, MILK[2]);
      p.hline(3, y + 6, 3, PINK[0]).set(4, y + 7, PINK[0]);
    }
    if (mood === 'hat') p.sprite(PEEL.head, PEEL_PAL, 1, y - 2);
  }
  return p.outline(line);
}

/* ------------------------------------------------------------- the banana skin */
const PEEL_PAL = { y: LEMON[1], Y: LEMON[2], w: LEMON[3], b: '#8E6E3C' };
const PEEL = {
  flat: ['....b....', '...yyy...', '.yyYyYyy.', 'yyw.y.wyy'],
  head: ['...b...', '..yyy..', 'yyYyYyy', 'y..y..y'],
  fly: ['..b..', '.yyy.', '.yYy.', 'yywyy', 'y.y.y', 'y.y.y'],
};
const PEEL_CELL = 13;
/** The skin by itself: nothing, on the ground, and three ways it turns in the air. */
function peels(): Px[] {
  const put = (rows: string[], x: number, y: number) => new Px(PEEL_CELL, PEEL_CELL).sprite(rows, PEEL_PAL, x, y);
  const quarter = (p: Px) => { const o = new Px(p.w, p.h); for (let y = 0; y < p.h; y++) for (let x = 0; x < p.w; x++) o.set(p.h - 1 - y, x, p.get(x, y)); return o; };
  const fly = put(PEEL.fly, 4, 3), a = quarter(fly), b = quarter(a), c = quarter(b);
  return [new Px(PEEL_CELL, PEEL_CELL), put(PEEL.flat, 2, PEEL_CELL - 5), fly, a, b, c].map((p) => p.outline(line));
}

/* ------------------------------------------------------------- Clawd, and how it goes */
const mirrored = (p: Px): Px => { const o = new Px(p.w, p.h); for (let y = 0; y < p.h; y++) for (let x = 0; x <= MID * 2; x++) o.set(MID * 2 - x, y, p.get(x, y)); return o; };
/** Turned a quarter `n` times about the middle of its body, `up` px over the ground. */
const turned = (p: Px, n: number, up = 0): Px => {
  const o = new Px(p.w, p.h), cy = p.h - 5;
  for (let y = 0; y < p.h; y++) for (let x = 0; x < p.w; x++) {
    const c = p.get(x, y);
    if (!c) continue;
    let dx = x - MID, dy = y - cy;
    for (let k = 0; k < n; k++) [dx, dy] = [-dy, dx];
    o.set(MID + dx, cy + dy + (n === 2 ? 1 : 0) - up, c);
  }
  return o;
};
/** Upside down and up on its hands: which hand is forward, and what its legs do about it. */
function onHands(step: 0 | 1 | 2, { shut = false, kick = 0 } = {}): Px {
  const p = new Px(CELL.w, CELL.h), foot = CELL.h - 1, y0 = foot - 8, x0 = MID - 4;
  p.rect(x0, y0, 9, 5, CLAY);
  for (const [side, out] of [[-1, step === 1 ? 2 : 1], [1, step === 2 ? 2 : 1]] as const) {
    const x = MID + side * 5;
    p.set(x, y0 + 1, CLAY).set(x + side, y0 + 2, CLAY).vline(x + side, y0 + 2, 5, CLAY).set(x + side * out, foot, CLAY).set(x + side * out, foot - 1, CLAY);
  }
  [0, 2, 6, 8].forEach((x, i) => { const long = kick && (i + kick) % 2 ? 3 : 2; p.vline(x0 + x + (kick ? (i < 2 ? -1 : 1) * (kick - 1) : 0), y0 - long, long, CLAY); });
  for (const x of [1, 7]) shut ? p.set(x0 + x, y0 + 2, '#9C4A32') : p.vline(x0 + x, y0 + 2, 2, '#141414');
  const was = [...p.d]; p.outline('#FFFFFFd9'); for (let i = CELL.w * (CELL.h - 2); i < p.d.length; i++) p.d[i] = was[i];
  return p;
}
/** The same drawing, `n` px higher in its cell. */
const raised = (p: Px, n: number): Px => { const o = new Px(p.w, p.h); for (let y = n; y < p.h; y++) for (let x = 0; x < p.w; x++) o.set(x, y - n, p.get(x, y)); return o; };

const STAGE: Spot = [33, 74]; // left and right of the middle of the cottage: Clawd's side is the right one
const BUSH = { w: 26, h: 20 };
/** The bush it hides behind: still, and shaken to either side. */
function bush(lean: number, leaves: boolean): Px {
  const p = new Px(BUSH.w, BUSH.h), foot = BUSH.h - 2, m = 12.5 + lean;
  mound(p, [[m - 6, foot - 4, 5], [m + 6, foot - 4, 5], [m, foot - 6, 6.6], [m - 2, foot - 3, 5], [m + 3, foot - 3, 5]], TEAL, { seed: 4, noise: 0.2, grain: 2, rim: false });
  for (let x = 0; x < BUSH.w; x++) for (let y = foot + 1; y < BUSH.h; y++) p.d[y * BUSH.w + x] = null;
  for (const [x, y] of [[-7, -5], [-1, -9], [5, -7], [1, -3], [8, -3], [-4, -2]] as const) p.sprite(['.p.', 'pyp', '.p.'], { p: WHITE, y: LEMON[1] }, Math.round(m + x) - 1, foot + y - 1);
  if (leaves) p.set(3, 3, TEAL[1]).set(4, 3, TEAL[2]).set(21, 2, TEAL[1]).set(21, 3, TEAL[2]).set(12, 1, TEAL[1]);
  return p.outline(line);
}
/** What it sees when it stands on its hands: the cottage, the right way up at last. */
const SEEN = ['.....a....', '....aaacc.', '...aaaaac.', '..aaaaaaa.', '.aaaaaaaaa', '..wwwwwww.', '..wbwywbw.', '..wwwywww.', 'gggggggggg'];
const THINK = { w: 21, h: 22 };
function thoughts(): Px[] {
  const dots = (n: number) => { const p = new Px(THINK.w, THINK.h); p.sprite(['aa', 'aa'], { a: WHITE }, 10, 19); if (n > 1) p.sprite(['aaa', 'aaa'], { a: WHITE }, 9, 15); return p; };
  const full = dots(1);
  full.ellipse(10.5, 8, 9.3, 7, WHITE).disc(5, 12, 2.6, WHITE).disc(16, 12, 2.6, WHITE).disc(5, 4.4, 2.6, WHITE).disc(16, 4.4, 2.6, WHITE);
  full.sprite(SEEN, { a: TEAL[1], c: PINK[1], w: MILK[1], b: TEAL[2], y: LEMON[0], g: PINK[1] }, 5, 3);
  return [new Px(THINK.w, THINK.h), dots(1).outline('#8FA9B2'), dots(2).outline('#8FA9B2'), full.outline('#8FA9B2')];
}
/** The goldfish of the cottage: to the right and to the left, two strokes each, with a bubble, and gone. */
function goldfish(): Px[] {
  const f = (flip: boolean, stroke: number, bubble = 0) => {
    const p = new Px(21, 13).sprite(FISH, FISHES[0], 5, 4, { flip });
    if (stroke) { const x = flip ? 15 : 5; for (const y of [5, 9]) p.d[y * p.w + x] = null; p.set(x, 7, LEMON[1]); }
    p.outline(line);
    if (bubble) { const x = flip ? 2 : 17; p.sprite(bubble > 1 ? ['.a.', 'a.a', '.a.'] : ['a'], { a: TEAL[1] }, x, bubble > 1 ? 6 : 8); }
    return p;
  };
  return [f(false, 0), f(false, 1), f(true, 0), f(true, 1), f(true, 0, 1), f(true, 1, 2), f(false, 0, 1), f(false, 1, 2)];
}

/**
 * The prank. Clawd eats a banana, puts the skin where somebody is bound to come by, and hides. Nobody here walks on the
 * ground: the goldfish swims over it, has a look, and comes to see who is in the bush. Clawd goes to see what is wrong,
 * hops over the skin, finds nobody, turns round, and has forgotten about it. It comes down on its head, and from there the
 * cottage is the right way up. Then it falls over; and what flew up to the cat comes down on it.
 */
function prank(cx: number, foot: number): Part[] {
  const banana = (left: number) => held(['.ww.', '.ww.', '.ww.', '.ww.', 'yWWy', 'y.YY', '..y.'].map((row, i) => (i < 4 - left ? '....' : row)), { w: '#FFFDF0', W: LEMON[3], y: LEMON[1], Y: LEMON[2] }, [2, 6], '#A88430');
  const whole = held(['...b', '..yy', '.yyY', 'yyY.', 'yY..', 'y...'], PEEL_PAL, [1, 5], '#A88430'), skin = held(['..b..', '.yyy.', 'yyYyy', 'y.y.y'], PEEL_PAL, [2, 2], '#A88430');
  const wearing = (q: Parameters<typeof pose>[0]) => {
    const p = pose(q);
    lay(p, new Px(9, 6).sprite(PEEL.head, PEEL_PAL, 1, 1).outline(line), MID - 4, CELL.h - 12 + (q.legs === 'folded' ? 2 : 0));
    return p;
  };
  const air = pose({ left: 'out', right: 'out', legs: 'air' });
  const bang = (p: Px, y: number) => { const o = raised(p, 0); return o.sprite(BANG, { k: '#141414' }, MID - 2, y); };
  const s = script({
    still: {}, blink: { shut: true }, left: { look: -1 }, right: { look: 1 }, low: { legs: 'folded' }, up: { right: 'up' }, shrug: { left: 'out', right: 'out' }, shrugShut: { left: 'out', right: 'out', shut: true },
    l0: { look: -1, legs: 'a' }, l1: { look: -1, legs: 'b' }, r0: { look: 1, legs: 'a' }, r1: { look: 1, legs: 'b' }, high: { look: -1, legs: 'air', left: 'out', right: 'out' },
    b3: { right: 'up', item: banana(4) }, b3shut: { right: 'up', item: banana(4), shut: true }, b2: { right: 'up', item: banana(2) }, b2shut: { right: 'up', item: banana(2), shut: true }, b1: { right: 'up', item: banana(0), shut: true },
    skin: { right: 'up', item: skin }, skinLeft: { right: 'up', item: skin, look: -1 }, skinBang: { right: 'up', item: skin, look: -1, over: BANG }, sl0: { right: 'up', item: skin, look: -1, legs: 'a' }, sl1: { right: 'up', item: skin, look: -1, legs: 'b' }, sr0: { right: 'up', item: skin, look: 1, legs: 'a' }, sr1: { right: 'up', item: skin, look: 1, legs: 'b' },
    whole: { right: 'up', item: whole }, wholeUp: { right: 'out', left: 'out', item: whole }, wl0: { right: 'up', item: whole, look: -1, legs: 'a' }, wl1: { right: 'up', item: whole, look: -1, legs: 'b' }, wholeShut: { right: 'up', item: whole, shut: true },
    put: mirrored(pose({ look: 1, legs: 'folded', right: 'fore' })), hee0: { shut: true, legs: 'folded', left: 'over', right: 'over' }, hee1: raised(pose({ shut: true, legs: 'folded', left: 'over', right: 'over' }), 1),
    peep: raised(pose({ look: -1 }), 10), peepUp: raised(pose({ look: -1 }), 12), peepShut: raised(pose({ shut: true }), 10), peepRight: raised(pose({ look: 1 }), 10), peepIn: raised(pose({}), 5), peepWhole: raised(pose({ right: 'up', item: whole }), 10),
    seek: { look: -1, left: 'over' }, sigh: { look: -1, legs: 'folded', shut: true }, poke: mirrored(pose({ look: 1, legs: 'a', right: 'fore' })),
    s0: { look: 1, left: 'out', right: 'out', legs: 'a' }, s1: { left: 'out', right: 'up', legs: 'air' }, s2: raised(turned(air, 3), 1),
    t2: turned(air, 3, 5), t3: turned(air, 2, 9), t4: turned(air, 1, 12), t5: raised(air, 13), t6: turned(air, 3, 12), t7: turned(air, 2, 9), t8: turned(air, 2, 5), t9: turned(air, 2),
    flat: turned(pose({ shut: true, legs: 'a' }), 2, -1), flatB: turned(pose({ shut: true, legs: 'b' }), 2, -1), head: turned(pose({}), 2, -1), headKick: turned(pose({ legs: 'air' }), 2, -1),
    h0: onHands(0), h1: onHands(1), h2: onHands(2), hShut: onHands(0, { shut: true }), hKick: onHands(0, { kick: 1 }), hKick2: onHands(0, { shut: true, kick: 2 }), hBang: bang(onHands(0), 2),
    fall3: turned(pose({ left: 'out', right: 'out' }), 3), dizzy0: { shut: true, over: ['a...a', '..a..', '.....'] }, dizzy1: { shut: true, over: ['..a..', 'a...a', '.....'] },
    hat: wearing({}), hatUp: wearing({ legs: 'folded', shut: true }), hatLeft: wearing({ look: -1 }), hatRight: wearing({ look: 1 }), hatShut: wearing({ shut: true }), hatSigh: wearing({ legs: 'folded', shut: true }),
  });
  type Name = Parameters<typeof s.put>[0];
  const P = cx + 23, B = cx + 62, S = cx + 40;
  let X = S;
  const at = (n: Name, ms: number, up = 0) => s.put(n, ms, X, foot - up);
  const walk = (goal: number, ms: number, names?: [Name, Name]) => {
    const d = Math.sign(goal - X), [a, b] = names ?? (d < 0 ? ['l0', 'l1'] : ['r0', 'r1']) as [Name, Name];
    for (let i = 0; X !== goal; i++) { X += d; at((i >> 1) % 2 ? b : a, ms); }
  };

  // --- what keeps time with it
  const peel: Beat[] = [], fish: Beat[] = [], catAt: Beat[] = [], leaves: Beat[] = [], bubble: Beat[] = [];
  const peelIs = (n: number, x: number, y: number, t = s.now()) => peel.push([t, x - 6, y - PEEL_CELL + 2, n]); // (x, y): the middle of where it lies
  const gone = (t = s.now()) => peelIs(0, P, foot, t);
  const MOODS = ['nap', 'purr', 'fright', 'hat', 'cross', 'laugh', 'laugh2'] as const, catX = cx + 1, catY = foot - 54 - CAT.h;
  const catIs = (n: (typeof MOODS)[number], t = s.now()) => catAt.push([t, catX, catY, MOODS.indexOf(n)]);
  const rustle = (t: number, n: number) => {
    for (let i = 0; i < n; i++) leaves.push([t + i * 90, B - 13, foot - BUSH.h + 2, 1 + (i % 2)]);
    leaves.push([t + n * 90, B - 13, foot - BUSH.h + 2, 0]);
  };
  const home: Spot = [cx + 38, foot - 44];
  /** The goldfish swims from where it is to (x, y), the middle of it, in so many ms. */
  let F: Spot = home;
  const swim = (t0: number, [x, y]: Spot, ms: number, sink = 0): number => {
    const n = Math.max(1, Math.round(ms / 85)), [x0, y0] = F, left = x < x0;
    for (let i = 1; i <= n; i++) {
      const k = i / n, e = k * k * (3 - 2 * k);
      fish.push([t0 + ((i - 1) * ms) / n, Math.round(x0 + (x - x0) * e) - 10, Math.round(y0 + (y - y0) * e + sink * Math.sin(k * Math.PI)) - 7, (left ? 2 : 0) + ((i >> 1) % 2)]);
    }
    F = [x, y];
    return t0 + ms;
  };
  const fishIs = (t: number, n: number) => fish.push([t, F[0] - 10, F[1] - 7, n]);
  const idle = (from: number, to: number) => { for (let t = from, i = 0; t < to; t += 460, i++) fishIs(t, 2 + (i % 2)); };

  leaves.push([0, B - 13, foot - BUSH.h + 2, 0]); bubble.push([0, cx, foot - 40, 0]); gone(0);
  // a banana
  at('b3', 460); at('b3shut', 240); at('b2', 340); at('b2shut', 240); at('b1', 420); at('skin', 320);
  at('skinLeft', 320); at('skinBang', 600); // and an idea
  walk(P + 7, 78, ['sl0', 'sl1']); at('skinLeft', 160);
  peelIs(1, P, foot); at('put', 420); at('low', 160); at('hee0', 150);
  for (let i = 0; i < 4; i++) { at('hee1', 110); at('hee0', 110); }
  at('right', 140); walk(B, 52);
  rustle(s.now() - 260, 5); at('peepIn', 200); at('peep', 420);
  // somebody is coming
  const comes = s.now(); idle(0, comes);
  let t = swim(comes, [cx + 32, foot - 26], 800); t = swim(t, [P + 4, foot - 13], 800, 2);
  at('peepShut', 120); at('peep', 780); at('peepUp', 1100); // now!
  fishIs(t, 2); fishIs(t + 300, 4); fishIs(t + 560, 5); fishIs(t + 860, 2); t += 1000;
  const over = t; t = swim(t, [cx + 45, foot - 17], 1100, 2); // on it goes, over the skin
  at('peepUp', over - s.now()); at('peep', 420); at('peepShut', 130); at('peep', t - s.now());
  fishIs(t, 0); fishIs(t + 380, 6); fishIs(t + 640, 7); fishIs(t + 980, 0); // who is that in there?
  at('peep', 400); at('peepShut', 120); at('peepUp', 480); at('peepIn', 420);
  t = swim(t + 1300, [cx + 47, foot - 34], 560); t = swim(t, home, 700); const back = t;
  at('peep', 360); at('peepRight', 380); at('peepShut', 220);
  // what is wrong with it?
  walk(P + 9, 52); at('left', 300); at('poke', 240); at('left', 200); at('poke', 220); at('shrug', 300); at('shrugShut', 260); at('left', 160); at('low', 120);
  for (let i = 0; i < 17; i++) { X--; at('high', 26, Math.round(4 * Math.sin((i / 16) * Math.PI))); } // over it
  at('low', 120); at('seek', 620); at('left', 200); at('seek', 520); at('sigh', 520); at('right', 260);
  walk(P - 1, 74);
  // oh
  X++; peelIs(1, X, foot); at('s0', 70);
  for (let i = 0; i < 9; i++) { X++; peelIs(1, X + 1, foot); at(i < 4 ? 's0' : i < 7 ? 's1' : 's2', 34 - i); }
  const launch = s.now(), [px0, py0]: Spot = [X + 1, foot], [px1, py1]: Spot = [catX + 5, catY + CAT.h - 9];
  for (let i = 0; i <= 13; i++) {
    const k = i / 13;
    peelIs(2 + (i % 4), Math.round(px0 + (px1 - px0) * k + 13 * Math.sin(k * Math.PI)), Math.round(py0 + (py1 - py0) * k - 14 * Math.sin(k * Math.PI)), launch + i * 62);
  } // up it goes
  for (let q = 0; q < launch; q += 1100) catIs((q / 1100) % 2 ? 'purr' : 'nap', q);
  const hit = launch + 14 * 62; gone(hit); catIs('hat', hit);
  for (const n of ['t2', 't3', 't4', 't5', 't6', 't7', 't8', 't9'] as const) { X++; at(n, n === 't5' ? 110 : 68); }
  at('flat', 130); at('flatB', 130); at('flat', 130); at('flatB', 130); at('flat', 420);
  at('head', 520); at('headKick', 160); at('head', 160); at('headKick', 160); at('head', 380);
  // but look at that
  at('h0', 420); at('hBang', 620);
  const think = s.now(), bx = X - 10, by = foot - 34; ([[0, 1], [160, 2], [340, 3]] as Spot[]).forEach(([d, n]) => bubble.push([think + d, bx, by, n]));
  at('h0', 600); at('hShut', 130); at('h0', 360); for (let i = 0; i < 4; i++) { at('hKick2', 130, i % 2); at('hKick', 130); }
  bubble.push([s.now(), bx, by, 0]);
  for (let i = 0; i < 7; i++) { X--; at(i % 2 ? 'h1' : 'h2', 120); } for (let i = 0; i < 7; i++) { X++; at(i % 2 ? 'h2' : 'h1', 120); }
  at('hKick2', 160); at('fall3', 130); at('low', 140); for (let i = 0; i < 4; i++) at(i % 2 ? 'dizzy0' : 'dizzy1', 150); at('still', 300);
  // the cat has had enough of its new hat
  const off = s.now(); catIs('cross', hit + 1500); catIs('hat', hit + 1900); catIs('fright', off);
  const [qx, qy]: Spot = [X, foot - 6]; for (let i = 0; i <= 11; i++) {
    const k = i / 11;
    peelIs(2 + ((i + 1) % 4), Math.round(px1 + (qx - px1) * k), Math.round(py1 + (qy - py1) * k * k - 9 * Math.sin(k * Math.PI)), off + i * 58);
  }
  at('left', 260); at('still', off + 12 * 58 - s.now()); gone();
  at('hatUp', 160); at('hat', 380); at('hatLeft', 280); at('hatShut', 130); at('hatRight', 280); at('hatSigh', 640);
  for (let i = 0, a = s.now() - 1500; i < 9; i++) catIs(i % 2 ? 'laugh2' : 'laugh', a + i * 190); catIs('nap', s.now() + 500);
  at('hat', 240); at('skin', 240); // there is always another banana
  walk(B, 56, ['sr0', 'sr1']); const dig = s.now(); at('peepIn', 160); rustle(dig, 8); at('low', 460); at('peepWhole', 640);
  walk(S, 54, ['wl0', 'wl1']); at('whole', 200); at('wholeShut', 130); at('wholeUp', 300); at('whole', 160);
  idle(back, s.now());

  const crab = s.part(), dur = crab.dur;
  return [
    act(MOODS.map(cat), inOrder(catAt), dur), act(peels(), inOrder(peel), dur), crab,
    act([bush(0, false), bush(-1, true), bush(1, false)], inOrder(leaves), dur), act(goldfish(), inOrder(fish), dur), act(thoughts(), inOrder(bubble), dur),
  ];
}

/** The cottage on its roof, dug into the grass, and what goes with it: smoke that sinks, a gnome, a cage. */
function landmark(back: Px, front: Px, parts: Part[], r: Dice, cx: number): void {
  const p = cottage(r);
  p.sprite(GNOME, { y: LEMON[1], Y: LEMON[0], s: '#F9D3B0', k: INK, w: MILK[2], p: PINK[1], t: TEAL[1], b: TEAL[0] }, COTTAGE.x - 29, 36);
  const c = upended(p); lay(back, c, cx - COTTAGE.x, top - COTTAGE.h + 3);
  for (let x = -9; x <= 9; x++) {
    const h = Math.round(4 * (1 - Math.abs(x) / 11) + (x % 3 === 0 ? 1 : 0));
    front.vline(cx + x, top - h + 1, h, x % 3 ? PINK[2] : PINK[1]).set(cx + x, top - h, h > 2 && x % 2 ? PINK[3] : null);
  } // turf thrown up where it came down
  // smoke out of the chimney, down to the grass and along it: three drawings, each puff a third of the way to the next
  for (let of = 0; of < 3; of++) {
    const q = new Px(24, 14);
    for (let i = 0; i < 4; i++) {
      const k = i + of / 3, down = Math.min(k * 5.5, 7.5), aside = k < 1.4 ? 0 : (k - 1.4) * 3.7, rad = 1.3 + k * 0.42;
      if (k < 3.9) q.disc(18.5 - aside, 2.5 + down, rad, i % 2 ? '#DFE9EE' : '#EDF3F6');
    }
    parts.push({ type: 'frame', px: q.outline('#B9CCD5'), x: cx - 41, y: top - 9, of, n: 3, dur: 1.5 });
  }
  // the cage the goldfish lives in, on a hook under the lawn, its door open
  const gx = cx + 38, gy = foot0 - 44;
  back.hline(gx - 13, gy - 12, 14, LEMON[1]).vline(gx, gy - 12, 3, LEMON[0]);
  const bars = new Px(19, 19);
  for (let x = 0; x < 17; x++) { const h = Math.round(7.4 * Math.sqrt(1 - ((x - 8) / 8.6) ** 2)); bars.vline(1 + x, 9 - h, x % 4 === 0 ? 9 + h : 1, x % 4 === 0 ? '#E3C45AAA' : LEMON[1]); }
  bars.hline(1, 9, 17, LEMON[1]).hline(1, 17, 17, LEMON[0]).hline(1, 16, 17, LEMON[1]);
  lay(back, bars, gx - 9, gy - 9);
}
const foot0 = top + 1;

/* ------------------------------------------------------- the wrong way round */
const OUTFITS: Outfit[] = [
  [TEAL[1], TEAL[0], LEMON[1], '#8E7F9C', '#76688A'], [LEMON[1], LEMON[0], PINK[1], '#5F8C98', '#4B7682'], [PINK[1], PINK[0], WHITE, '#6C93A0', '#567C8A'], [MILK[2], MILK[0], TEAL[1], PINK[1], PINK[0]],
  [TEAL[3], TEAL[2], PINK[1], '#A98A5C', '#8E7148'], [PINK[3], PINK[2], TEAL[0], '#5F8C98', '#4B7682'],
];
const folk = (r: Dice, k = Math.floor(r() * OUTFITS.length), more = {}) => who(r, OUTFITS[k % OUTFITS.length], { b: '#7A6A84', ...more });

/** A tree on its crown, 40 wide and 62 high: the trunk goes up, the roots are in the air with the earth still on them. */
function tree(px: Px, parts: Part[], r: Dice, x: number, seed: number): void {
  const d = rng(seed), lobes: [number, number, number][] = [
    [-9, -9, 9.5], [9, -9, 9.5], [0, -12, 12], [-6, -19, 9], [7, -18, 9], [0, -25, 7.5],
  ].map(([a, b, q]) => [x + a + (d() - 0.5) * 3, top + 1 + b + (d() - 0.5) * 2, q]);
  const crown = new Px(px.w, px.h);
  mound(crown, lobes, TEAL.slice(0, 4), { seed, noise: 0.3, grain: 2, rim: false });
  for (let i = 0; i < 26; i++) {
    const X = Math.round(x - 18 + d() * 36), Y = Math.round(top - d() * 31), c = d() < 0.5 ? TEAL[4] : TEAL[0];
    if (crown.get(X, Y) && crown.get(X + 1, Y)) crown.set(X, Y, c).set(X + 1, Y, d() < 0.5 ? c : null);
  } // leaves
  for (let i = 0; i < 8; i++) {
    const X = Math.round(x - 15 + ((i * 11) % 28) + d() * 3), Y = Math.round(top - 5 - d() * 22);
    if (crown.get(X - 1, Y - 1) && crown.get(X + 4, Y + 4)) crown.sprite(['.t.', 'yYy', 'yyo', '.o.'], { y: LEMON[1], Y: LEMON[3], o: LEMON[0], t: TEAL[0] }, X, Y);
  } // lemons, standing on their stalks
  const wood = [LEMON[0], '#DDBB62', '#F0D893'], t = new Px(48, 40), m = 24;
  for (let i = 0; i < 24; i++) {
    const wd = i < 9 ? 5 : i < 14 ? 6 : i < 17 ? 8 : i < 20 ? 11 : 14, y = 39 - i;
    for (let k = 0; k < wd; k++) t.set(m - (wd >> 1) + k, y, k === 0 ? wood[2] : k >= wd - 1 ? wood[0] : (i * 5 + k * 3) % 7 < 2 ? wood[0] : wood[1]);
  }
  // the roots go out and then up, thinner and thinner, and fork
  for (const [dx, up, lean] of [[-19, 8, 0.5], [-9, 14, 0.9], [2, 12, 0.3], [10, 15, 0.8], [20, 9, 0.6]] as const) {
    const end = dx + Math.round((d() - 0.5) * 3), at = (k: number): Spot => [m + end * k ** (1 - 0.4 * lean) + 1.4 * Math.sin(k * 7), 17 - up * k ** (1 + lean)];
    for (let i = 0; i <= 24; i++) {
      const k = i / 24, [X, Y] = at(k);
      t.set(X, Y, wood[1]);
      if (k < 0.8) t.set(X, Y + 1, wood[0]);
      if (k < 0.55) t.set(X, Y - 1, wood[2]);
      if (k < 0.3) t.set(X, Y + 2, wood[0]);
    }
    if (Math.abs(dx) > 8) { const [X, Y] = at(0.55), out = Math.sign(dx); t.line(X, Y, X + out * 5, Y - 1, wood[1]).set(X + out * 6, Y - 2, wood[1]); }
  }
  for (const [dx, up] of [[-14, 3], [-5, 9], [6, 7], [15, 5]] as const) t.line(m + dx * 0.4, 17, m + dx * 0.8, 17 - up, wood[0]).line(m + dx * 0.8, 17 - up, m + dx, 14 - up, wood[1]);
  for (let X = -11; X <= 11; X++) {
    const h = 1 + Math.floor(d() * 3);
    t.set(m + X, 18, '#B4DFD9').set(m + X, 19, PINK[1]).set(m + X, 20, X % 2 ? PINK[2] : PINK[1]).vline(m + X, 21, h, X % 3 ? PINK[2] : PINK[1]);
    if (Math.abs(X) < 9 && d() < 0.7) t.set(m + X, 17, d() < 0.5 ? TEAL[4] : '#B4DFD9');
  } // the turf it came out of
  const roots = cut(t, x - m, top - 29 - 39 + 5, line)!;
  parts.push({ type: 'sway', px: roots.px, x: roots.x, y: roots.y, amp: 1, dur: T(3 + r()), delay: T(-r() * 3) });
  const c = cut(crown, 0, 0, line)!;
  parts.push({ type: 'sway', px: c.px, x: c.x, y: c.y, amp: 1, dur: 60, delay: 0 }); // before the trunk
  if (r() < 0.6) {
    const b = new Px(10, 8).sprite(['..aaa...', '.aakaa..', 'yaaaaa.a', '..aAAaaa', '..aaaaa.', '...y.y..'], { a: PINK[1], A: PINK[0], k: INK, y: LEMON[0] }, 1, 1, { flip: r() < 0.5 })
      .outline(line);
    parts.push({ type: 'hop', px: b, x: x - 6 + Math.floor(r() * 6), y: roots.y + 4, dur: T(3 + r() * 2), delay: T(-r() * 3) });
  }
}

/** A fir standing on its tip, 30 wide and 54 high. */
function fir(px: Px, x: number, look: number): void {
  const tall = 42, wide = 13 - (look % 2);
  ([[0, 13, 0, 7], [9, 26, 1, 10], [20, 42, 2, wide + 1]] as const).forEach(([y0, y1, a0, a1], n) => { // three skirts, each wider than the one under it
    for (let i = y0; i < y1; i++) { const k = (i - y0) / (y1 - y0 - 1), half = Math.round(a0 + (a1 - a0) * k ** 1.25), y = top + 1 - i;
      for (let a = -half; a <= half; a++) {
        if (i === y1 - 1 && (a + 40) % 4 > 1) continue;
        px.set(x + a, y, k > 0.86 ? TEAL[0] : a < -half * 0.3 ? ((a * 3 + i) % 5 === 0 ? TEAL[3] : TEAL[2]) : a > half * 0.5 ? TEAL[0] : (a * 3 + i * 5 + 90) % 9 < 2 ? TEAL[2] : TEAL[1]);
      } }
    if (n < 2) for (let a = -a1 - 1; a <= a1 + 1; a++) px.set(x + a, top + 1 - y1, Math.abs(a) > a1 - 2 ? TEAL[0] : null);
  });
  const y0 = top - tall + 1;
  px.rect(x - 2, y0 - 6, 5, 7, '#DDBB62').vline(x - 2, y0 - 6, 7, '#F0D893').vline(x + 2, y0 - 6, 7, LEMON[0]);
  for (const [dx, up] of [[-9, 2], [-5, 6], [0, 8], [5, 5], [9, 3]] as const) px.line(x, y0 - 6, x + dx, y0 - 7 - up, '#DDBB62').set(x + dx, y0 - 8 - up, LEMON[0]);
}

const HORSE = [
  '........mm..h.h.....', '.......mmmhhhhh.....', '......mmmhhhhhhh....', '......mmhhhkhhhhh...', '.....mmmhhhkhhhhhh..', '.....mmmhhhhhhhhhhh.', '.....mmhhhhhhhhnnnn.', '....mmmhhhhhh.hnknn.', '....mmhhhhhh...nnn..', '....mmhhhhhh........',
  '...mmhhhhhhhh.......', '...mmhhhhhhhhhhhh...', '...mhhhhhhhhhhhhhhh.', '...hhhhhhhhhh....bb.', '...hhhhhhhhhhh...bb.', '.t.hhhhhhhhhhh......', 'tt.hhhhhhhhhhhh.....', 'ttthhhhhhhhhhhh.....',
];
/** The horse sits in the cart and holds the reins; the farmer has the shafts. 62 wide. */
function cart(parts: Part[], r: Dice, x0: number, flip: boolean): void {
  const p = new Px(66, 40), foot = 38;
  p.sprite(HORSE, { h: MILK[2], m: PINK[1], n: PINK[3], k: INK, b: TEAL[0], t: PINK[1] }, 5, foot - 31);
  p.sprite(['....yyyy....', '...yyyyyy...', '...tttttt...', '.yyyyyyyyyy.'], { y: LEMON[2], t: PINK[0] }, 9, foot - 34);
  p.rect(3, foot - 15, 28, 9, TEAL[1])
    .hline(2, foot - 15, 30, LEMON[2]).hline(2, foot - 14, 30, LEMON[0]); for (let x = 8; x < 31; x += 6) p.vline(x, foot - 13, 7, TEAL[0]); p.hline(3, foot - 7, 28, TEAL[0]);
  for (const x of [9, 25]) {
    for (let a = 0; a < 40; a++) { const b = (a / 40) * Math.PI * 2; p.set(x + 0.4 + 5.4 * Math.cos(b), foot - 5 + 5.4 * Math.sin(b), LEMON[1]); }
    p.line(x - 4, foot - 5, x + 4, foot - 5, LEMON[0]).line(x, foot - 9, x, foot - 1, LEMON[0]).rect(x - 1, foot - 6, 3, 3, PINK[1]);
  }
  p.line(31, foot - 9, 52, foot - 6, LEMON[0]).line(31, foot - 8, 52, foot - 5, LEMON[1]);
  p.outline(line);
  lay(p, person(folk(r, pick(r, [1, 5])), { head: 'bare', body: 'shirt', left: 'down', right: 'down', face: pick(r, ['smile', 'up'] as const), line }), 45, foot - 16);
  p.line(23, foot - 19, 46, foot - 11, '#B25F87').rect(48, foot - 7, 9, 1, PINK[0]); // reins
  const c = cut(p, 0, 0)!;
  parts.push({ type: 'pace', px: flip ? flipped(c.px) : c.px, x: x0, y: top - foot + c.y, dur: T(3 + r()), delay: T(-r() * 3) });
}

const ANGLER = [
  '......www.........', '....wwwwwww.......', '....ttttttt.......', '...aaaaaaaaaa.....', '..aaaaaaaaaaaaa...', 'f.aaaaaaaawwkaaa..', 'ffaaaaaaaawwkaaap.', 'f.aaaaaaaaaaaaaapp', '..aaaAaaaaaaaaapp.', 'f.aaAAaaabbbbbbb..', 'ffaaaAaaabbbbbb...', 'f..aaaaaabbbbbb...', '...aaaaaaabbbb....', '....aaaaaabbb.....', '....aaaaaaab......',
];
/** A fish out in its boat on the meadow, angling for people with a doughnut. 62 wide. */
function boat(front: Px, parts: Part[], late: Part[], r: Dice, x0: number, flip: boolean): void {
  const p = new Px(56, 52), foot = 50;
  p.sprite(ANGLER, { a: TEAL[1], A: TEAL[0], b: TEAL[4], f: LEMON[1], w: WHITE, k: INK, p: PINK[1], t: PINK[1] }, 6, foot - 20);
  p.line(20, foot - 11, 49, foot - 36, LEMON[0]).line(20, foot - 10, 44, foot - 31, '#DDBB62').rect(20, foot - 11, 3, 3, TEAL[0]);
  for (let y = 0; y < 8; y++) {
    const a = [0, 0, 1, 1, 2, 3, 5, 7][y];
    p.hline(1 + a, foot - 7 + y, 33 - a - Math.round(a * 1.3), y === 0 ? LEMON[3] : y === 3 ? PINK[1] : y > 5 ? LEMON[0] : LEMON[1]);
  }
  p.outline(line);
  for (let y = foot - 35; y < foot - 25; y++) p.set(49, y, '#8FA9B2');
  const nut = new Px(11, 9).sprite(['..ppppp..', '.pppyppp.', 'pwp...ppp', 'ppp...pyp', '.dppppdd.', '..ddddd..'], { p: PINK[1], w: WHITE, y: LEMON[2], d: '#E0B56A' }, 1, 1)
    .outline(line); lay(p, nut, 44, foot - 26);
  const c = cut(p, 0, 0)!, out = flip ? flipped(c.px) : c.px;
  parts.push({ type: 'sway', px: out, x: flip ? x0 + 60 - out.w : x0, y: top - foot + c.y, amp: 1, dur: T(3.2 + r()), delay: T(-r() * 3) });
  const kidX = flip ? x0 + 5 : x0 + 42;
  late.push({
    type: 'hop',
    px: kid(folk(r, pick(r, [0, 1, 4])), { head: pick(r, ['tuft', 'buns', 'cap'] as const), body: 'tee', face: 'up', left: 'high', right: 'high', line }),
    x: kidX, y: top - 13, dur: T(2 + r()), delay: T(-r() * 2),
  });
  for (let i = 0; i < 38; i++) {
    const x = (flip ? x0 + 22 : x0) + i, h = 2 + ((i * 7 + 3) % 4 === 0 ? 2 : i % 3 === 0 ? 1 : 0);
    front.vline(x, top - h + 1, h, i % 3 ? PINK[2] : PINK[1]);
  } // the grass comes up to its waterline
}

const COW = [
  '.l.........l.', '.ll.......ll.', '..lwwwwwwwl..', 'ddwwwwwaawwdd', '.dwwwwwaaawd.', '..wkwwwakaw..', '..wkwwwaka...', '..wwwwwwww...',
  '..ppppppppp..', '.pppkpppkppp.', '.ppppppppppp.', '..pPPPPPPPp..',
];
/** A cow at a table in the open, and a waiter with the hay. 46 wide. */
function cafe(px: Px, under: Px, late: Part[], r: Dice, x0: number, flip: boolean): void {
  const m = x0 + (flip ? 32 : 14), c = new Px(23, 28);
  c.rect(5, 12, 13, 12, MILK[2])
    .rect(6, 15, 4, 5, TEAL[1]).rect(14, 19, 4, 4, TEAL[1])
    .sprite(COW.map((s) => s.padEnd(13, '.')), { l: LEMON[1], w: MILK[2], a: TEAL[1], d: MILK[0], k: INK, p: PINK[2], P: PINK[1] }, 5, 1)
    .sprite(['w.www.w', '.wwwww.', '..www..', '...w...'], { w: LEMON[2] }, 8, 13);
  lay(under, c.outline(line), m - 11, top - 27);
  for (let y = 0; y < 11; y++) for (let x = -12; x <= 12; x++) if (y < 2 || Math.abs(x) < 12 - (y > 8 ? 0 : 1)) px.set(m + x, top - 10 + y, y === 0
    ? WHITE
    : y === 1 ? MILK[1] : ((x + 40) >> 1) % 2 === ((y >> 1) % 2) ? PINK[2] : y > 8 ? MILK[1] : WHITE); // a checked cloth
  px.sprite(['wwwww.', 'wtttww', 'wtttw.', '.www..'], { w: WHITE, t: TEAL[1] }, m - 9, top - 14)
    .sprite(['...r..', '..ppp.', '.ppppp', '.yyyyy', '.ppppp', 'wwwwwww'], { r: PINK[0], p: PINK[1], y: LEMON[2], w: MILK[0] }, m + 2, top - 16);
  const w0 = person(folk(r, 3, { p: '#6C93A0', P: '#567C8A' }), {
    head: 'tie', body: 'apron', left: 'hip', right: 'wave', beside: 7, line,
    extra: (p) => p.rect(9, 7, 11, 1, MILK[0]).sprite(['y.yy.y.', '.yyYyy.', 'yYyyYyy', '.yyyyy.'], { y: LEMON[1], Y: LEMON[0] }, 11, 3),
  });
  late.push({ type: 'bob', px: flip ? flipped(w0) : w0, x: flip ? x0 - 1 : x0 + 27, y: top - 16, dur: 1.8, delay: T(-r()) });
}

/** The washing, up from the line as if it hung, 50 wide. */
function washing(px: Px, parts: Part[], r: Dice, x0: number): void {
  for (const x of [x0 + 2, x0 + 46]) px.rect(x, top - 22, 2, 23, '#DDBB62').vline(x + 1, top - 22, 23, LEMON[0]).hline(x - 1, top - 22, 4, LEMON[1]);
  for (let i = 0; i <= 43; i++) px.set(x0 + 3 + i, top - 20 - Math.round(3 * Math.sin((i / 43) * Math.PI)), '#7E98A2EE');
  const THINGS: [string[], Record<string, string>][] = [
    [['aa.....aa', 'aaaaaaaaa', '.aaawaaa.', '..aaaaa..', '..awawa..', '..aaaaa..', '..awawa..', '..aaaaa..'], { a: TEAL[1], w: LEMON[2] }],
    [['aa...aa', 'aa...aa', 'aa...aa', 'aaa.aaa', 'aaa.aaa', 'aaaaaaa', 'aaaaaaa', 'bbbbbbb'], { a: '#6C93A0', b: LEMON[1] }],
    [['aa..', 'aaa.', '.aa.', '.bb.', '.aa.', '.bb.'], { a: PINK[1], b: WHITE }],
    [['aaaaaaa', 'abababa', 'aaaaaaa', '.aaaaa.', '.aaaaa.', '..aaa..', '.wwwww.', '.a...a.'], { a: PINK[1], b: PINK[4], w: LEMON[1] }],
  ];
  shuffled(r, THINGS).forEach(([rows, pal], i) => {
    const k = (i * 11 + 9) / 43, y = top - 20 - Math.round(3 * Math.sin(k * Math.PI)), w = rows[0].length, p = new Px(w + 2, rows.length + 4).sprite(rows, pal, 1, 1).outline(line);
    p.set(2, rows.length + 1, LEMON[0]).set(2, rows.length + 2, LEMON[0]).set(w - 1, rows.length + 1, LEMON[0]).set(w - 1, rows.length + 2, LEMON[0]);
    parts.push({ type: 'sway', px: p, x: x0 + 3 + Math.round(k * 43) - (w >> 1) - 1, y: y - rows.length - 1, amp: i % 2 ? 1 : 2, dur: T(2.2 + r()), delay: T(-r() * 3) });
  });
}

/** A kite with a child on a string, 26 wide on the ground; the child is up where the kite would be. */
function kite(parts: Part[], late: Part[], r: Dice, x: number, w: number, keep: Spot): void {
  const y0 = top - 46 - Math.floor(r() * 8), dir = x + 30 > w - 4 ? -1 : 1, kx = clampI(x + (dir > 0 ? 10 : -6), 0, w - 16), up = kx + 15 > keep[0] && kx < keep[1] ? y0 - 34 : y0;
  const x1 = Math.min(kx, x) - 1, p = new Px(Math.max(kx + 16, x + 20) - x1 + 2, top - up + 2), from: Spot = [x + 15 - x1, top - 14 - up], to: Spot = [kx + KID_WAIST - x1, 12];
  for (let i = 0; i <= 50; i++) { const k = i / 50; p.set(from[0] + (to[0] - from[0]) * k + 4 * Math.sin(k * Math.PI), from[1] + (to[1] - from[1]) * k, '#7E98A2CC'); }
  lay(p, kid(folk(r, pick(r, [1, 0, 2])), { head: pick(r, ['tails', 'tuft', 'knit'] as const), body: 'tee', face: 'laugh', left: 'wave', right: 'wave', line }), kx - x1, 0);
  parts.push({ type: 'sway', px: p, x: x1, y: up, amp: 2, dur: T(3 + r()), delay: T(-r() * 3) });
  const k = new Px(21, 24), [a, b] = r() < 0.5 ? [LEMON[1], PINK[1]] : [PINK[1], LEMON[1]];
  for (let y = 0; y < 19; y++) { const h = y < 8 ? y * 0.95 : (18 - y) * 0.76; for (let d = -Math.floor(h); d <= h; d++) k.set(8 + d, 1 + y, (d < 0) === (y < 8) ? a : b); }
  k.vline(6, 6, 2, INK)
    .vline(10, 6, 2, INK).set(6, 10, INK).hline(7, 11, 3, INK).set(10, 10, INK).line(13, 8, 16, 7, TEAL[1]).rect(15, 5, 3, 4, TEAL[1])
    .line(8, 19, 5, 22, TEAL[1]).sprite(['a.a', '.a.', 'a.a'], { a: TEAL[1] }, 3, 20);
  late.push({ type: 'bob', px: k.outline(line), x, y: top - 22, dur: 1.6, delay: T(-r()) });
}

/** Under an umbrella that is the wrong way out, a duck on the water in it. 19 wide. */
function umbrella(late: Part[], r: Dice, x0: number): void {
  const p = person(folk(r), {
    head: pick(r, ['bun', 'bare', 'scarf'] as const), body: pick(r, ['tee', 'dress', 'shirt'] as const), left: 'hip', right: 'up', line,
  }), o = new Px(21, 36), [a, b] = pick(r, [[PINK[1], PINK[3]], [LEMON[1], LEMON[3]]]);
  lay(o, p, 0, 18);
  o.vline(13, 15, 11, LEMON[0]);
  const u = new Px(21, 17);
  for (let y = 0; y < 7; y++) {
    const h = [9, 9, 8, 7, 6, 4, 2][y];
    for (let d = -h; d <= h; d++) u.set(10 + d, 8 + y, y === 0 ? (Math.abs(d) > 7 ? a : TEAL[3]) : Math.abs(d) % 6 < 3 ? a : b);
  }
  u.sprite(['..yy...', '.yyky..', '..yyoo.', 'y.yyy..', 'yyyyyy.', '.yyyyy.'], { y: LEMON[2], k: INK, o: PINK[0] }, 7, 2).vline(10, 15, 1, a).outline(line);
  lay(o, u, 2, 0);
  late.push({ type: 'bob', px: o, x: x0, y: top - 34, dur: T(1.8 + r() * 0.6), delay: T(-r()) });
}

/** A signpost whose arms point at each other, and somebody who has been standing there for a while. 34 wide. */
function sign(px: Px, front: Px, r: Dice, x0: number): void {
  const m = x0 + 12;
  px.rect(m, top - 33, 2, 34, '#DDBB62').vline(m + 1, top - 33, 34, LEMON[0]).rect(m - 1, top - 1, 4, 2, MILK[0]).sprite(['.a.', 'aaa', '.a.'], { a: PINK[1] }, m - 1, top - 36);
  const arm = (x: number, y: number, a: string, b: string, right: boolean) => {
    for (let j = 0; j < 7; j++) for (let i = 0; i < 11; i++) {
      const tip = 3 - Math.abs(j - 3);
      if (i < 8 + tip) px.set(right ? x + i : x + 10 - i, y + j, j === 0 ? WHITE : j === 6 ? b : a);
    }
    for (let i = 2; i < 7; i++) px.set(right ? x + i : x + 10 - i, y + 3, b);
  };
  arm(m - 11, top - 31, LEMON[2], LEMON[0], true); arm(m + 2, top - 31, PINK[2], PINK[0], false);
  arm(m - 11, top - 22, TEAL[2], TEAL[0], true); arm(m + 2, top - 22, LEMON[2], LEMON[0], false);
  lay(front, person(folk(r), {
    head: pick(r, ['straw', 'cap', 'bun'] as const), body: 'shirt', face: 'left', left: 'fore', right: 'high', line,
    over: (p) => p.sprite(['wwwww', 'wtwtw', 'wwtww', 'wpwww'], { w: WHITE, t: TEAL[1], p: PINK[1] }, 0, 10),
  }), x0 + 18, top - 16);
}

/** A bird in a fishbowl on a stool, 18 wide. */
function bowl(px: Px, parts: Part[], r: Dice, x0: number): void {
  const m = x0 + 9;
  px.rect(m - 6, top - 10, 13, 2, LEMON[1])
    .hline(m - 6, top - 10, 13, LEMON[3]).line(m - 5, top - 8, m - 6, top, LEMON[0]).line(m + 5, top - 8, m + 6, top, LEMON[0])
    .hline(m - 5, top - 4, 11, LEMON[0]);
  const p = new Px(19, 18);
  p.ellipse(9.5, 9.5, 8, 7, (x, y) => (y < 5 ? '#F4FBFB' : y === 5 ? TEAL[2] : x < 5 && y < 9 ? WHITE : TEAL[4])).rect(4, 1, 11, 2, TEAL[3]).hline(4, 1, 11, WHITE);
  p.sprite(['..aaa...', '.akaaa..', 'yaaaaa.a', '..aAAaaa', '..aaaaa.'], { a: PINK[1], A: PINK[0], k: INK, y: LEMON[0] }, 5, 7)
    .set(4, 7, WHITE).set(3, 5, WHITE).set(13, 14, TEAL[1]).set(12, 15, TEAL[1]).set(12, 13, TEAL[1]);
  parts.push({ type: 'sway', px: p.outline(line), x: m - 9, y: top - 27, amp: 1, dur: T(2.4 + r()), delay: T(-r() * 2) });
}

const DOG = [
  '...hhhhh....', '..hhhhhhh...', '.wwwwwwww...', 'oowwkwwwww..', 'oowwkwwwwwkk', 'oowwwwwwwww.', '.o.wwwwpp...', '..rrrrr.....', '.wwwwww.....',
  '.wwwwwwww...', '.wwwwww.ww..', 'wwwwoow.....', 'wwwwooww....', '.www.www....', '.ww...ww....', '.www..www...',
];
/** A dog in a hat takes somebody for a walk, 34 wide. */
function walkies(parts: Part[], r: Dice, x0: number, flip: boolean): void {
  const p = new Px(38, 24), foot = 22;
  p.sprite(DOG, { w: MILK[2], o: LEMON[1], k: INK, p: PINK[1], r: TEAL[0], h: PINK[1] }, 2, foot - 15).outline(line);
  const k = kid(folk(r, pick(r, [0, 1, 4])), {
    head: pick(r, ['bare', 'tails', 'cap', 'buns'] as const), body: 'jacket', face: 'laugh', left: 'back', right: 'fore', line,
    extra: (q) => q.line(2, 11, 1, 13, '#EDBE94').hline(4, 11, 5, PINK[0]),
  });
  for (let i = 0; i <= 14; i++) p.set(11 + i, foot - 5 - Math.round(-2 * Math.sin((i / 14) * Math.PI)) + Math.round(i / 14), '#B25F87'); // the lead, from its paw to a belt
  lay(p, k, 23, foot - 13);
  const c = cut(p, 0, 0)!;
  parts.push({ type: 'pace', px: flip ? flipped(c.px) : c.px, x: x0, y: top - foot + c.y, dur: T(2.8 + r()), delay: T(-r() * 2) });
}

const SNAIL = [
  '......ttttt.c.....', '.....tttttttc.....', '....ttttttttt.k.k.', '...ttttttttttts.s.', '....wwwwwwwww.s.s.', '....wbwyywbww.ssss',
  '....wwwyywwww.sssp', '.ssssssssssssssss.', 'ssssssssssssssss..', '.SSSSSSSSSSSSSS...',
];
/** A snail with a house of its own, the right way up. 19 wide. */
function snail(parts: Part[], r: Dice, x0: number, flip: boolean): void {
  const p = new Px(20, 12).sprite(SNAIL, { p: PINK[1], t: TEAL[1], c: PINK[1], w: MILK[2], b: TEAL[3], y: LEMON[1], s: LEMON[2], S: LEMON[1], k: INK }, 1, 1).outline(line);
  parts.push({ type: 'pace', px: flip ? flipped(p) : p, x: x0, y: top - 9, dur: T(7 + r() * 3), delay: T(-r() * 5) });
}

/** Fish on their way north, five in a wedge. */
function wedge(r: Dice): Px {
  const p = new Px(54, 34); [[40, 13], [26, 7], [27, 20], [12, 1], [13, 26]].forEach(([x, y], i) => p.sprite(FISH, FISHES[(i + Math.floor(r() * 3)) % 3], x, y));
  return p.outline(line);
}

/* ----------------------------------------------------------------- the place */
type Act = 'tree' | 'fir' | 'cart' | 'boat' | 'cafe' | 'washing' | 'kite' | 'umbrella' | 'sign' | 'bowl' | 'dog' | 'snail';
const ROOM: Record<Act, number> = { tree: 41, fir: 31, cart: 62, boat: 64, cafe: 52, washing: 52, kite: 26, umbrella: 25, sign: 36, bowl: 20, dog: 36, snail: 22 };
const SHOWPIECES: Act[] = ['cart', 'boat', 'cafe', 'washing'], OTHERS: Act[] = ['kite', 'umbrella', 'sign', 'bowl', 'dog', 'snail'];
const FILL: Act[] = ['tree', 'fir', 'kite', 'washing', 'boat', 'umbrella', 'snail', 'cafe', 'tree', 'cart', 'sign', 'bowl', 'dog'];

function foolsStrip(w: number, seed: number): Strip {
  const r = rng(seed), back = new Px(w, FOOLS_H), under = new Px(w, FOOLS_H), mid = new Px(w, FOOLS_H), front = new Px(w, FOOLS_H);
  const sky: Part[] = [], far: Part[] = [], parts: Part[] = [], late: Part[] = [];
  const lo = Math.max(STAGE[0], w * 0.2), hi = Math.min(w - STAGE[1] - 1, w * 0.7), cx = clampI(lo + r() * Math.max(0, hi - lo), STAGE[0], Math.max(STAGE[0], w - STAGE[1] - 1));
  const sides = [{ a: 1, b: cx - STAGE[0] - 3, acts: [] as Act[] }, { a: cx + STAGE[1], b: w - 1, acts: [] as Act[] }];
  const free = (s: (typeof sides)[number]) => s.b - s.a - s.acts.reduce((n, a) => n + ROOM[a], 0);
  /** Gives an act a place on the emptier side. False when it fits on neither. */
  const settle = (what: Act): boolean => { const [side] = sides.filter((s) => free(s) >= ROOM[what]).sort((p, q) => free(q) - free(p)); side?.acts.push(what); return side !== undefined; };
  const wood = shuffled(r, ['tree', 'fir'] as Act[]), first = w < 260
    ? shuffled(r, [wood[0], ...SHOWPIECES, 'dog', 'umbrella', 'kite', 'sign'] as Act[])
    : [wood[0], ...shuffled(r, SHOWPIECES).slice(0, w < 420 ? 1 : 3), wood[1]];
  [...first, ...shuffled(r, OTHERS), ...shuffled(r, SHOWPIECES)].filter((a, i, l) => l.indexOf(a) === i).forEach(settle);
  const used = (a: Act) => sides.reduce((n, s) => n + s.acts.filter((k) => k === a).length, 0);
  while (shuffled(r, FILL).sort((p, q) => used(p) - used(q)).filter(settle).length > 0); // then whatever fits, what is not there yet first
  const seen: Partial<Record<Act, number>> = {};
  for (const { a, b, acts } of sides) {
    const near = (l: Act[]) => l.reduce((n, k, i) => n + (k === l[i + 1] ? 3 : 0) + (k === l[i + 2] ? 2 : 0) + (k === l[i + 3] ? 1 : 0)
      + ((k === 'tree' && l[i + 1] === 'fir') || (k === 'fir' && l[i + 1] === 'tree') ? 1 : 0), 0);
    const order = Array.from({ length: 24 }, () => shuffled(r, acts)).sort((p, q) => near(p) - near(q))[0] ?? [], xs = spread(r, order.map((k) => ROOM[k]), a, b, 0.3);
    order.forEach((what, i) => {
      const x = xs[i], n = (seen[what] = (seen[what] ?? -1) + 1);
      if (what === 'tree') tree(mid, far, r, x + 20, seed + x * 7);
      else if (what === 'fir') fir(back, x + 15, n + seed);
      else if (what === 'cart') cart(parts, r, x + 1, r() < 0.5);
      else if (what === 'boat') boat(front, parts, late, r, x + 1, r() < 0.5);
      else if (what === 'cafe') cafe(mid, under, late, r, x + 1, r() < 0.5);
      else if (what === 'washing') washing(back, parts, r, x);
      else if (what === 'kite') kite(far, late, r, x + 2, w, [cx - 34, cx + 50]);
      else if (what === 'umbrella') umbrella(late, r, x + 2);
      else if (what === 'sign') sign(back, front, r, x + 1);
      else if (what === 'bowl') bowl(back, parts, r, x + 1);
      else if (what === 'dog') walkies(parts, r, x + 1, r() < 0.5);
      else snail(parts, r, x + 1, r() < 0.5);
    });
  }
  landmark(back, front, parts, r, cx);

  // ---- the ground: pink grass on turquoise earth
  const nz = noise2(seed + 21);
  for (let x = 0; x < w; x++) for (let y = 0; y < 9; y++) {
    const v = nz(x / 5, y / 2.2), deep = 3 + Math.round(nz(x / 3, 7.7) * 2);
    mid.set(x, G + y, y === 0 ? PINK[3] : y < deep ? (v > 0.58 ? PINK[1] : PINK[2]) : v > 0.7 ? TEAL[4] : v < 0.28 ? '#A5D8D2' : '#C3E8E2');
  }
  for (let i = 0; i < w / 19; i++) mid.hline(Math.floor(r() * (w - 4)), G + 6 + Math.floor(r() * 2), 2, LEMON[2]);
  back.outline(line);
  mid.outline(line);
  for (const layer of [under, mid, front]) for (let i = 0; i < layer.d.length; i++) if (layer.d[i]) back.d[i] = layer.d[i];
  for (let x = 1; x < w - 2; x += 2 + Math.floor(r() * 7)) if ((x < cx - 10 || x > cx + 10) && !back.get(x, top)) {
    back.vline(x, top - Math.floor(r() * 2), 3, PINK[2]).set(x + 1, top, PINK[1]);
    if (r() < 0.1) back.vline(x, top - 3, 3, TEAL[1]).sprite(['.a.', 'aba', '.a.'], { a: r() < 0.5 ? WHITE : LEMON[2], b: PINK[0] }, x - 1, top - 6);
  }
  for (let i = 0; i < Math.max(1, Math.round(w / 460)); i++) sky.push({
    type: 'cross', px: wedge(r), x: Math.floor(w * (0.12 + r() * 0.6)), y: -58 + Math.floor(r() * 16), from: -Math.floor(w), to: Math.floor(w),
    rise: 10, dur: T(34 + r() * 16), delay: T(-r() * 34),
  });
  return { px: back, landmark: cx, box: boxOf(w, FOOLS_H, cx - 31, top - 66, cx + 31, top + 1), parts: [...sky, ...far, ...parts, ...late, ...prank(cx, foot0)] };
}

/* -------------------------------------------------------- half the village overhead */
function foolsBack(w: number, seed: number): Px {
  const r = rng(seed * 13 + 9), h = BACKDROP_H, px = new Px(w, h);
  /** A house as they are built here, 13 wide, standing on (x, y). */
  const hut = (on: Px, x: number, y: number, k: number) => on.sprite([
    '....aaaaa....', '...aaaaaaa.c.', '..aaaaaaaaac.', '.aaaaaaaaaaa.', '..wwwwwwwww..', '..wbwwddwbw..', '..wwwwddwww..',
  ], { a: ['#BDE6E0', '#FBD3E1', '#F6EBB6'][k % 3], c: '#F3C6D6', w: '#FFF7E6', b: '#BFE3E4', d: '#F1D9A0' }, x - 6, y - 6);
  const lolly = (on: Px, x: number, y: number, rad: number, k: number) => {
    on.vline(x, y - 4, 5, '#E9DDB0');
    on.ellipse(x + 0.5, y - 4 - rad, rad + 0.3, rad, (X, Y) => (X < x && Y < y - 4 - rad ? ['#D5F1EC', '#FDE3EC'][k % 2] : ['#BFE6E0', '#F8CFDE'][k % 2]));
  };
  // the hills there, drawn the right way up and hung from the clouds
  const H = 70, far = new Px(w, H), a = hillLine(w, r, { base: 40, amp: 15, wave: 62 }), b = hillLine(w, r, { base: 25, amp: 9, wave: 44 });
  const fill = (tops: number[], rim: string, lit: string, body: string) => {
    for (let x = 0; x < w; x++) for (let y = H - tops[x]; y < H; y++) { const d = y - H + tops[x]; far.set(x, y, d < 1 ? rim : d < 4 ? lit : body); }
  };
  fill(a, '#C4E8E1', '#DDF4EF', '#E6F7F3');
  for (let x = 12 + Math.floor(r() * 24); x < w - 10; x += 26 + Math.floor(r() * 44)) {
    const y = H - a[clampI(x, 0, w - 1)];
    if (r() < 0.45) hut(far, x, y, Math.floor(r() * 3)); else for (let q = 0; q < 1 + Math.floor(r() * 3); q++) lolly(far, x + q * 8, H - a[clampI(x + q * 8, 0, w - 1)], 3 + Math.floor(r() * 2), 0);
  }
  fill(b, '#F8CBDB', '#FDE1EA', '#FEECF2');
  for (let x = 24 + Math.floor(r() * 30); x < w - 10; x += 38 + Math.floor(r() * 60)) {
    const y = H - b[clampI(x, 0, w - 1)];
    if (r() < 0.55) hut(far, x, y, Math.floor(r() * 3)); else lolly(far, x, y, 4, 1);
  }
  const sky0 = 16;
  lay(px, upended(far), 0, sky0);
  for (let x = -6; x < w + 6; x += 7 + Math.floor(r() * 9)) {
    const rad = 5 + r() * 6;
    px.disc(x, sky0 + 3 - r() * 3, rad, (X, Y) => (Y < sky0 + 1 - rad * 0.5 ? '#FFFFFF' : Y > sky0 + 3 && X % 11 < 5 ? '#EAF6F6' : '#F3FAFA'));
  } // the clouds it hangs from
  for (let x = 0; x < w; x++) { let y = 0; while (y < sky0 + 14 && !px.get(x, y)) y++; if (y < sky0 + 14) px.set(x, y, '#D5E9EC'); }
  // the sun of such a day
  const sx = Math.round(w * (0.2 + r() * 0.6)), sy = sky0 + 78 + Math.floor(r() * 8);
  px.ellipse(sx, sy, 15, 9.5, '#FFFFFF').disc(sx - 11, sy + 3, 6, '#FFFFFF').disc(sx + 10, sy - 4, 6.5, '#FFFFFF').disc(sx + 4, sy + 7, 5, '#FFFFFF');
  px.outline((c) => (c === '#FFFFFF' ? '#E3E9DC' : ''), { only: (c) => c === '#FFFFFF' });
  px.disc(sx - 1, sy, 6, (X, Y) => (X < sx - 2 && Y < sy - 2 ? '#FFF6C9' : X > sx + 2 || Y > sy + 3 ? '#F6DD80' : '#FBE99E'));
  // and the hills that stayed
  const near = hillLine(w, r, { base: 84, amp: 9, wave: 90 }), low = hillLine(w, r, { base: 62, amp: 8, wave: 60 });
  for (let x = 0; x < w; x++) { for (let y = h - near[x]; y < h; y++) px.set(x, y, y === h - near[x] ? '#F9D2E0' : '#FEEBF2'); }
  for (let x = Math.floor(r() * 30); x < w; x += 22 + Math.floor(r() * 50)) for (let q = 0, m = 1 + Math.floor(r() * 3); q < m; q++) lolly(px, x + q * 8, h - near[clampI(x + q * 8, 0, w - 1)], 3 + Math.floor(r() * 3), 0);
  for (let x = 0; x < w; x++) for (let y = h - low[x]; y < h; y++) px.set(x, y, y === h - low[x] ? '#C9EAE4' : '#E9F8F5');
  mist(px, { from: 74, to: 30, seed });
  return px;
}

/* --------------------------------------------------- particles and creature */
const particles: ParticleSet = {
  speed: [18, 34],
  items: [
    [
      20,
      (r) => one(['..aa..', 'a.aaka', 'aaaaaa', 'a.bbb.'], pick(r, [
        { a: TEAL[2], b: TEAL[3], k: TEAL[0] }, { a: PINK[2], b: PINK[3], k: PINK[0] }, { a: LEMON[2], b: LEMON[3], k: LEMON[0] },
      ])),
      'fall',
    ], // a paper fish
    [22, (r) => one(r() < 0.5 ? ['.aa.', 'aw.a', 'a..a', '.aa.'] : ['.a.', 'a.a', '.a.'], { a: '#9FDAD6', w: '#FFFFFF' }), 'fall'], // bubbles that sink
    [
      12,
      () => one(['..s..', '..s..', '..k..', '.aaa.', 'aaaaA', 'aaaaA', 'awaaA', '.aaA.'], { s: '#BFD0D6', k: PINK[0], a: PINK[2], A: PINK[1], w: WHITE }),
      'still',
    ], // a balloon on its string, hanging
    [8, () => one(['b..', 'yy.', 'Yyy', '.Yy', '..b'], { y: LEMON[1], Y: LEMON[2], b: '#B08A4A' }), 'still'],
  ],
};
/** The paper fish that is pinned to people's backs on this day, on legs of its own. */
const WALKER = [
  '......fff.......', '.....ffffff.....', 'a...aaaaaaaa....', 'aa.aaAaaaaaaa...', 'aaaaaAaaaawwka..', '.aaaaaAaaawwkaa.', '.aaaaaAaaaaaaapp',
  'aaaaaAaaaaaaaap.', 'aa.aaAbbbbbbbb..', 'a...bbbbbbbb....', '.....y....y.....', '.....y....y.....', '.....yy...yy....',
];
const critter: Critter = { px: new Px(18, 15).sprite(WALKER, { a: TEAL[1], A: TEAL[0], b: TEAL[4], f: LEMON[1], w: WHITE, k: INK, p: PINK[1], y: PINK[0] }, 1, 1).outline(line), faces: 1 };

export const art: SkinArt = { stripH: FOOLS_H, strip: foolsStrip, backdrop: foolsBack, particles, critter };
