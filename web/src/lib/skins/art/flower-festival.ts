// The Flower Festival (huazhao), the birthday of all flowers: an old garden late on a golden afternoon. Red silk is tied to
// the boughs of a magnolia, for luck; cakes are made of petals, flowers sold from a barrow, butterflies chased with a round
// fan, a zither played on a mat. Clawd has the lowest bough to see to. Far off, pavilions among trees in blossom.
// Those the day is told of are there too. Nüyi, who drums and sings and makes a hundred plants grow (Huainanzi), has the
// long bough. Cui Xuanwei had a company of girls to supper who were flowers, and with them Aunt Wind, who spilt her wine
// on Pomegranate; he put up a red banner for them, and when the storm came nothing fell in his garden (a Tang tale).
import { BACKDROP_H } from '../look';
import { Px, noise2, rng, type Dice } from './px';
import { T, boxOf, clampI, cut, flipped, hillLine, lay, mist, one, pick, shed, shuffled, smoke, soft, spread } from './kit';
import { BANG, CELL, MID, pose, script, type Pose } from './clawd';
import { SKINS, kid, person, who, type Look, type Outfit, type Who } from './folk';
import { act, inOrder } from './stage';
import type { Beat, Critter, Part, ParticleSet, SkinArt, Strip } from './types';

const GARDEN_H = 100;
const G = GARDEN_H - 9, top = G - 1; // the first row of the paving, and the row that feet stand on

const MAG = ['#7B2C66', '#A83C8A', '#CB5CAC', '#E391C9', '#F5C6E3'];
const ROUGE = ['#963062', '#C24C84', '#E084AD', '#F6BFD8'];
const LILAC = ['#6A5892', '#9079B8', '#B7A4D8', '#DCD0EE'];
const IVORY = ['#CBAE98', '#E9D6C2', '#F9EEDF', '#FFFAF2'];
const APRICOT = ['#CF935F', '#EDBD90', '#F9DCBF'];
const GOLD = ['#B4852F', '#DDB04E', '#F3D88F', '#FCF1CB'];
const SILK = ['#9A2230', '#D43A3B', '#F0705F'];
const BARK = ['#6C4F5F', '#8B6B78', '#AE9096', '#CDB4B1'];
const SAGE = ['#6F8468', '#94A985', '#BDCBA7'];
const STONE = ['#B49D9E', '#D8C5BC', '#EDE0D3', '#FAF3E8'];
const SUNNY = ['#FFF6E0', '#FAE9C9']; // the paving where the late sun lies on it
const TILE = ['#5D5170', '#7D7093', '#A298B5', '#CAC3D6'];
const WOOD = ['#6E4A44', '#94685A', '#B98C72', '#DDB794'];
const WATER = ['#A3B8CF', '#C2D2E0', '#DEE8EF'];
const PLASTER = ['#FFF3D9', '#FBF2E8'];
const WHITE = '#FFFFFF';

/** The line around things: a deeper shade of the thing's own colour, never black. */
function line(c: string): string {
  if (c.length > 7) return ''; // light and shadow have no edge
  if (LOCKS.includes(c) || c === SKINS[0] || c === SKINS[1] || c === '#F2A08E') return folk(c);
  if (IVORY.includes(c) || STONE.includes(c) || PLASTER.includes(c) || c === WHITE) return '#B8988C';
  if (GOLD.includes(c)) return '#A37530';
  if (BARK.includes(c)) return '#5C4252';
  if (c === MAG[4] || c === MAG[3]) return '#A9508E';
  if (c === MAG[2]) return MAG[1];
  if (SILK.includes(c)) return SILK[0];
  return soft(c);
}
type Spot = [x: number, y: number];
/** Lays a drawing on another. */

/* ------------------------------------------------------------- the magnolia */
/** Its flowers stand upright on bare wood: open, a goblet, half shut, a bud. l light, m the outside, d where it is darkest, w the inside, g the stalk. */
const BLOOMS = [
  ['.....l.....', '....lml....', 'll..lml..ll', 'lwllmmmllwl', '.lwlmmmlwl.', '.mlwlmlwlm.', '..mllmllm..', '..dmmmmmd..', '...dmmmd...', '....ddd....', '.....g.....'],
  ['...l...', '..lml..', 'l.lml.l', 'wllmllw', 'mwlmlwm', 'mlmmmlm', '.mmlmm.', '.dmmmd.', '..ddd..', '...g...'],
  ['..l..', '.lml.', 'llmll', 'mlmlm', 'mlmlm', '.mlm.', '.ddd.', '..g..'],
  ['.l.', '.m.', 'lmm', 'lmd', '.d.', '.g.'],
];
const TINTS: Record<string, string>[] = [
  { l: MAG[4], m: MAG[2], d: MAG[1], w: IVORY[3], g: BARK[1] }, { l: MAG[3], m: MAG[1], d: MAG[0], w: MAG[4], g: BARK[1] },
  { l: ROUGE[3], m: ROUGE[2], d: ROUGE[1], w: IVORY[3], g: BARK[1] }, { l: WHITE, m: IVORY[2], d: ROUGE[3], w: GOLD[3], g: BARK[1] },
];
/** A bough: how thick it starts and ends, and the points it goes through, across and up from the foot; Clawd's side is the right. */
const BOUGHS: [number, number, Spot[]][] = [
  [6, 4, [[0, 0], [-2, 9], [1, 18], [-1, 27]]],
  [2, 1, [[-1, 25], [-9, 37], [-14, 50], [-13, 62], [-17, 70]]], [3, 1, [[-1, 26], [3, 40], [0, 55], [3, 68], [2, 78]]], [2, 1, [[1, 23], [11, 35], [18, 48], [19, 60], [17, 69]]],
  [2, 1, [[1, 15], [10, 21], [19, 24], [27, 24], [33, 28]]], [2, 1, [[-1, 17], [-13, 25], [-23, 28], [-29, 36]]],
  [1, 1, [[-10, 39], [-21, 45], [-26, 53]]], [1, 1, [[-14, 52], [-7, 60], [-7, 68]]], [1, 1, [[2, 44], [10, 54], [11, 64]]], [1, 1, [[1, 58], [-4, 67], [-5, 74]]],
  [1, 1, [[18, 50], [25, 57], [26, 63]]], [1, 1, [[-17, 27], [-20, 33], [-19, 38]]], [3, 2, [[1, 31], [10, 36], [22, 39], [38, 40], [54, 41], [62, 45]]], // the last is hers
];
/** Where flowers stand: [across, up, which]. */
const FLOWERS: [number, number, number][] = [
  [-7, 67, 1], [26, 62, 1], [-5, 74, 3], [-31, 44, 3], [-29, 36, 0], [30, 28, 2], [-19, 38, 1], [63, 45, 2],
  [-13, 57, 2], [19, 55, 2], [-20, 45, 2], [1, 60, 2], [-9, 38, 3], [6, 49, 3], [15, 38, 1], [-23, 28, 3], [10, 22, 3], [23, 56, 3], [-14, 50, 3], [2, 44, 2], [-10, 25, 2], [20, 25, 3], [-6, 33, 3], [7, 30, 3], [-11, 44, 3], [4, 70, 3], [18, 48, 3], [-3, 52, 3],
];
/** Those that open when the drum tells them to, one after the other, the top one last. */
const OPENING: Spot[] = [[17, 69], [-26, 53], [11, 63], [-17, 70], [2, 78]];
/** Where red silk hangs: [across, up, how long]. The bough on Clawd's side keeps a place free. */
const SLIPS: [number, number, number][] = [
  [-25, 45, 12], [-11, 42, 14], [7, 50, 12], [19, 37, 11], [-20, 26, 12], [-8, 32, 10], [57, 41, 9], [-14, 57, 10], [18, 54, 9], [2, 37, 11],
  [9, 60, 9],
];
const REACH = 38; // how far it spreads to either side of its foot, flowers and all
/** A slip of silk, two wide, hung at (x, y): it bends as it hangs and ends in two points. */
function slip(px: Px, x: number, y: number, long: number, bend: number): void {
  px.set(x - 1, y - 1, SILK[1]).set(x + 1, y - 1, SILK[0]).set(x, y, SILK[0]).set(x - 1, y + 1, SILK[1]).set(x + 1, y + 1, SILK[1]);
  for (let i = 1; i < long; i++) {
    const X = x + Math.round(Math.sin(i / 3.2 + bend) * 1.3 + (bend > 1 ? i / 8 : -i / 8)), end = i === long - 1;
    px.set(X, y + i, i % 6 < 2 ? SILK[2] : SILK[1]).set(X + (end ? 2 : 1), y + i, end ? SILK[1] : SILK[0]);
  }
}
/** One flower with the line around it, its stalk in the last row. */
function bloom(kind: number, tint: Record<string, string>, flip = false): Px {
  const b = one(BLOOMS[kind], tint), f = new Px(b.w + 2, b.h + 1);
  lay(f, flip ? flipped(b) : b, 1, 1);
  return f.outline((c) => (c === BARK[1]
    ? ''
    : c === GOLD[3] || c === IVORY[2] || c === WHITE ? '#D3A3B4' : c === ROUGE[3] || c === ROUGE[2] ? ROUGE[1] : c === MAG[4] || c === MAG[3] || c === MAG[2] ? MAG[1] : line(c)));
}
/** The magnolia on (cx, top), its low bough on side `d`. The wood and the flowers stand still; the silk does not. */
function magnolia(px: Px, parts: Part[], r: Dice, cx: number, d: 1 | -1): void {
  const wood = new Px(px.w, px.h), nz = noise2(Math.floor(r() * 1e4));
  for (const [from, to, pts] of BOUGHS) {
    const long = pts.slice(1).reduce((n, [x, y], i) => n + Math.hypot(x - pts[i][0], y - pts[i][1]), 0);
    let gone = 0;
    pts.slice(1).forEach(([x, y], i) => {
      const [x0, y0] = pts[i], far = Math.hypot(x - x0, y - y0), across = Math.abs(y - y0) >= Math.abs(x - x0) * 0.9;
      for (let k = 0; k <= far; k += 0.5) {
        const t = k / far, wd = Math.round(from + (to - from) * ((gone + k) / long)), X = cx + d * (x0 + (x - x0) * t), Y = top - (y0 + (y - y0) * t);
        for (let q = 0; q < wd; q++) {
          const s = q - (wd - 1) / 2, c = wd === 1 ? BARK[1] : q === 0 ? BARK[2] : q === wd - 1 && wd > 2 ? BARK[0] : nz(X / 1.7, Y / 4) > 0.62 ? BARK[0] : BARK[1];
          if (across) wood.set(X + s, Y, c); else wood.set(X, Y + s, c);
        }
      }
      gone += far;
    });
  }
  for (const [dx, h] of [[-6, 1], [-5, 2], [5, 2], [6, 1], [-4, 3], [4, 4]]) wood.vline(cx + dx, top - h + 1, h, dx < 0 ? BARK[2] : BARK[0]); // roots
  wood.set(cx - 1, top - 13, BARK[0]).set(cx, top - 14, BARK[0]).set(cx + 1, top - 13, BARK[3]).set(cx, top - 12, BARK[3]); // a knot
  lay(px, wood.outline(BARK[0]), 0, 0);
  const hues = shuffled(r, [0, 0, 1, 2, 0, 3, 1, 0, 2, 3, 0, 1]);
  FLOWERS.forEach(([dx, up, kind], i) => {
    const f = bloom(kind, TINTS[hues[i % hues.length]], r() < 0.5);
    lay(px, f, cx + d * dx - (f.w >> 1), top - up - f.h + 1);
  });
  [0, 1, 2].forEach((g) => {
    const p = new Px(REACH * 2 + 6, GARDEN_H);
    SLIPS.forEach(([dx, up, long], i) => { if (i % 3 === g) slip(p, REACH + 3 + d * dx, top - up, long, r() * 2); });
    parts.push({ type: 'sway', ...cut(p, cx - REACH - 3, 0)!, amp: g === 1 ? 2 : 1, dur: T(2.6 + r() * 1.4), delay: T(-r() * 4) });
  });
  shed(parts, r, { x0: cx - 28, x1: cx + 28, y0: top - 66, y1: top - 34, ground: () => top, n: 4, make: (q) => petal(q) });
}
/** What falls from the trees here. */
const PETALS = [[MAG[3], MAG[4]], [MAG[2], MAG[3]], [ROUGE[2], ROUGE[3]], [IVORY[1], IVORY[2]], [GOLD[1], GOLD[2]]];
const petal = (r: Dice): Px => { const [a, b] = pick(r, PETALS); return one(pick(r, [['ab'], ['a', 'b'], ['ab', '.a'], ['.b', 'ab']]), { a, b }); };

/* ------------------------------------------------------- Clawd and its ribbon */
/** What Clawd needs beside the foot of the tree: steps under the low bough, and room to walk; she who sits above it has the same. */
const STAGE = 68, STEPS = 16;
const BUTTERFLY = [
  [
    'aa...aa', 'abb.bba', 'abbkbba', '.abkba.', '.aakaa.', '..aka..',
  ], ['.a...a.', '.ab.ba.', '.abkba.', '..bkb..', '..aka..', '...k...'], ['..a.a..', '..a.a..', '..bkb..', '...k...', '..aka..', '...k...'],
];
const WINGS: Record<string, string>[] = [
  { a: GOLD[1], b: GOLD[2], k: BARK[0] }, { a: LILAC[1], b: LILAC[3], k: BARK[0] }, { a: ROUGE[1], b: ROUGE[3], k: BARK[0] },
  { a: APRICOT[0], b: IVORY[3], k: BARK[0] },
];
const flutter = (pal: Record<string, string>): Px[] => BUTTERFLY.map((rows) => new Px(9, 8).sprite(rows, pal, 1, 1).outline(line));
const RED = { r: SILK[1], h: SILK[2], d: SILK[0] };
/** The ribbon by itself, 21 wide, the bough at (10, 0): tied, two ways; undone; in the air, two ways; on the ground; half tied. */
const RIBBON: string[][] = [
  [
    '..........r..........', '.....rrr..r..rrr.....', '....rhhrr.r.rrhhr....', '....rh.drrhrrd.hr....', '....rhrrrrhhrrrhr....',
    '.....rrd.rrr.drr.....', '........rr.rr........', '.......rr...rr.......', '.......rh...hr.......', '......rr.....rr......',
    '......rh......rh.....', '.......rr.....rr.....', '......r.r....r.r.....',
  ],
  [
    '..........r..........', '.....rrr..r..rrr.....', '....rhhrr.r.rrhhr....', '....rh.drrhrrd.hr....', '....rhrrrrhhrrrhr....',
    '.....rrd.rrr.drr.....', '........rr.rr........', '........rr..rr.......', '.......rh....rr......', '.......rr....rh......',
    '......rr....rr.......', '......rh....rr.......', '.....r.r...r.r.......',
  ],
  [
    '..........r..........', '.........rrr.........', '........rr.rr........', '........rh.rr........', '........rr..rr.......',
    '.......rr...rh.......', '.......rh...rr.......', '.......rr....rr......', '........rr...rh......', '........rh...rr......',
    '........rr..rr.......', '.......r.r..rh.......', '............rr.......', '...........r.r.......',
  ],
  ['.....................', '..rrr................', '.rhhrrr......rrrr....', '.r...rhrr...rrhhrr...', '.......rhrrrrd...rr..', '.........rrrd.....r..'],
  ['.....................', '...............rrr...', '...rrrr......rrhhrr..', '..rrhhrrr...rrd...r..', '..r.....hrrrhr.......', '..........rrd........'],
  ['....rrr....rrrr......', '..rrhhhrrrrrhhrrrr...', '.rrd..rrrhhrrd..drr..'],
  [
    '..........r..........', '....rrr..rrr.........', '...rhhrrrrhr.........', '...rh.drrhrr.........', '....rrrrd.rr.........',
    '.........rr.rr.......', '........rr...rr......', '........rh....rh.....', '.......rr.....rr.....', '.......rr....rr......',
    '........rh...rh......', '........rr....rr.....', '.......r.r...r.r.....',
  ],
];
/** Clawd with the ribbon round it: `turns` of it, the last one with a bow on its head. `back`: seen from behind. */
function wound(p: Pose, turns: number, back = false): Px {
  const c = pose(p), y0 = p.legs === 'folded' ? CELL.h - 5 : CELL.h - 7, x0 = MID - 4;
  if (back) for (let y = 1; y < 3; y++) c.hline(x0, y0 + y, 9, '#D77757');
  ([[4, 0], [3, 1], [0, 0]] as Spot[]).slice(0, turns)
    .forEach(([y, k]) => { for (let x = -1; x < 10; x++) c.set(x0 + x, y0 + y, (x + k * 3) % 5 === 0 ? SILK[2] : x > 7 ? SILK[0] : SILK[1]); });
  if (turns < 3) for (let i = 0; i < 5; i++) c.set(x0 + (back ? -2 - i : 10 + i), y0 + 3 + Math.round(Math.sin(i / 1.4) * 1.3) - (i >> 1), i % 3 ? SILK[1] : SILK[2]);
  else c.sprite(['.rrr...rrr.', 'rhhrr.rrhhr', 'rh.drhrd.hr', '.rrrrhrrrr.', '...rr.rr...'], RED, x0 - 1, y0 - 5)
    .set(x0 - 2, y0 + 4, SILK[1]).set(x0 - 3, y0 + 5, SILK[1]).set(x0 - 3, y0 + 6, p.legs === 'folded' ? null : SILK[2]);
  return c;
}
/** Clawd with the ribbon in its right hand, trailing behind it. */
function carrying(p: Pose, k: 0 | 1): Px {
  const c = pose({ ...p, right: 'up' }), x0 = MID + 5, y0 = CELL.h - 9;
  for (let i = 0; i < 10; i++) {
    const x = x0 + Math.round(i * 0.42 + Math.sin((i + k * 2.5) / 1.6) * 0.9), y = y0 + i;
    c.set(x, y, i % 4 === 1 ? SILK[2] : SILK[1]).set(x + 1, y, i % 4 === 3 ? SILK[0] : SILK[1]);
  }
  return c.set(x0 - 2, y0 + 2, SILK[1]).set(x0 - 1, y0 + 1, SILK[1]);
}
/** A drawing of Clawd the other way round. */
const turned = (c: Px): Px => { const o = new Px(c.w, c.h); for (let y = 0; y < c.h; y++) for (let x = 0; x <= MID * 2; x++) o.set(MID * 2 - x, y, c.get(x, y)); return o; };
/** Moments in Clawd's round, in ms, that the others go by: the wind that takes the ribbon, the ribbon on the ground, the wind that winds Clawd up, that over, the butterfly down and off again, the bow tied. */
interface Clock { dur: number; gone: number; lies: number; again: number; calm: number; lands: number; off: number; tied: number }
/**
 * Clawd ties red silk to the bough. The round begins with the bow it has just made, and a bow of its own to go with it. The
 * wind takes the ribbon; Clawd goes after it, and on the way back the wind winds it up in it, with the bow on its head.
 * A butterfly takes that for a flower. Clawd does not dare to breathe. Then it unwinds itself, climbs back up, and ties
 * it again, properly. Three pieces that keep time with each other: crab, ribbon, butterfly. Written for a tree on the
 * left of it; with `d` -1 everything is the other way round.
 */
function tying(px: Px, sx: number, d: 1 | -1, branch: number, wings: Record<string, string>): { pieces: Part[]; clock: Clock } {
  const foot = top + 1, BX = sx + 10, LIE = sx + 31, both = { left: 'up', right: 'up' } as const, high = { left: 'out', right: 'out' } as const, side = (x: number) => sx + d * (x - sx);
  /** How high the steps are under x. */
  const level = (x: number) => (x <= sx + 5 ? 12 : x <= sx + 11 ? 8 : x <= sx + 17 ? 4 : 0);
  for (let x = sx - 6; x <= sx + 17; x++) { // a flight of three, lacquered: treads, risers
    const h = level(x), end = x === sx - 6 || x === sx + 17;
    for (let i = 0; i < h; i++) {
      const y = top - i, tread = i === h - 1, riser = i === h - 2;
      px.set(side(x), y, tread ? IVORY[3] : riser ? LILAC[0] : end || level(x + 1) < h ? LILAC[1] : i % 4 === 3 ? LILAC[1] : i % 4 === 2 ? LILAC[0] : LILAC[2]);
    }
  }
  const drawn = {
    still: {}, blink: { shut: true }, left: { look: -1 }, right: { look: 1 }, low: { legs: 'folded' }, nodL: { look: -1, legs: 'folded' }, nod: { legs: 'folded', shut: true }, cheer: { legs: 'air', ...high }, bang: { look: 1, over: BANG }, what: { look: 1, ...both },
    r0: { look: 1, legs: 'a' }, r1: { look: 1, legs: 'b' }, take: { look: 1, legs: 'folded', right: 'fore' },
    c0: carrying({ look: -1, legs: 'a' }, 0), c1: carrying({ look: -1, legs: 'b' }, 1), show0: carrying({ left: 'up' }, 0), show1: carrying({ left: 'up' }, 1), gust: carrying({ look: 1, left: 'up' }, 0),
    w1: wound({ legs: 'a', ...both }, 1), w1b: wound({ legs: 'b', ...both }, 1, true), w2: wound({ legs: 'a' }, 2), w2b: wound({ legs: 'b' }, 2, true),
    all: wound({}, 3), allBlink: wound({ shut: true }, 3), allLeft: wound({ look: -1 }, 3), allRight: wound({ look: 1 }, 3), allLow: wound({ legs: 'folded' }, 3), allLowL: wound({ legs: 'folded', look: -1 }, 3), allAir: wound({ legs: 'air' }, 3), allShut: wound({ legs: 'folded', shut: true }, 3),
    tie0: { look: 1, left: 'up', right: 'out' }, tie1: { look: 1, left: 'over', right: 'out' }, tie2: { look: 1, left: 'over', right: 'up' }, pat: { look: 1, right: 'out' },
  } satisfies Record<string, Pose | Px>;
  type Name = keyof typeof drawn;
  const all: Record<Name, Pose | Px> = d > 0 ? drawn : (Object.fromEntries(Object.entries(drawn).map(([k, v]) => [k, turned(v instanceof Px ? v : pose(v))])) as Record<Name, Px>);
  const s = script(all);
  let X = sx, H = 12;
  const at = (n: Name, ms: number, up = 0) => s.put(n, ms, side(X), foot - H - up);
  const pause = (ms: number, n: Name = 'still') => { at(n, ms * 0.6); at('blink', 130); at(n, ms * 0.4); };
  /** On foot to `goal`, up and down the steps on the way. */
  const walk = (goal: number, ms: number, a: Name, b: Name) => {
    for (let i = 0; X !== goal; i++) {
      X += Math.sign(goal - X);
      const to = level(X), n = (i >> 1) % 2 ? b : a;
      if (Math.abs(to - H) > 3) { H += Math.sign(to - H) * 2; at(n, ms * 0.7); }
      H = to;
      at(n, ms);
    }
  };
  const silk: Beat[] = [], fly: Beat[] = [], NONE = RIBBON.length;
  const cloth = (t: number, n: number, x = BX, y = branch) => silk.push([Math.round(t), side(x) - 11, y - 1, n]); // (x, y): where it is tied
  /** It hangs there and moves in the breeze from `from` to `to`. */
  const wave = (from: number, to: number) => { for (let t = from, k = 0; t < to - 200; t += 640, k++) cloth(t, k % 2); };

  // ---- the bow is tied; so Clawd bows, to one side and to the other
  at('pat', 500); at('still', 300);
  for (let i = 0; i < 2; i++) { at('low', 110); at('cheer', 90, 2); at('cheer', 150, 3); at('cheer', 90, 2); at('low', 110); }
  at('left', 420); at('nodL', 300); at('nod', 420); at('still', 260); at('right', 420); at('low', 220); at('nod', 420); pause(900);
  wave(0, s.now());
  // ---- the wind
  const gone = s.now(), down = top - 3 - branch - 2;
  cloth(gone, 2); cloth(gone + 260, 3, BX + 1, branch + 2);
  for (let i = 1; i <= 15; i++) {
    const k = i / 15;
    cloth(gone + 260 + i * 105, 3 + ((i >> 1) % 2), Math.round(BX + (LIE - BX) * k + Math.sin(k * 9) * 5), Math.round(branch + 2 + down * k ** 1.25));
  }
  const lies = gone + 260 + 16 * 105;
  cloth(lies, 5, LIE, top - 1);
  at('right', 330); at('what', 640); at('right', lies - s.now() - 60);
  // ---- down after it: a stop on the second step, where there is room over its head
  walk(sx + 9, 90, 'r0', 'r1'); at('bang', 700); walk(LIE - 9, 80, 'r0', 'r1');
  at('take', 380); cloth(s.now(), NONE, LIE, top - 1);
  for (let i = 0; i < 4; i++) at(i % 2 ? 'show1' : 'show0', 190);
  // ---- and round it goes
  const again = s.now();
  at('gust', 420);
  for (const n of ['w1', 'w1b', 'w1', 'w1b', 'w2', 'w2b', 'w2', 'w2b'] as Name[]) at(n, 105);
  const calm = s.now();
  at('allLow', 260); at('all', 420); at('allLeft', 330); at('allRight', 330); at('allBlink', 130);
  for (let i = 0; i < 2; i++) { X += i ? 1 : -1; at('allAir', 110, 2); at('allLow', 130); }
  at('all', 520); at('allLow', 420);
  // ---- a flower!
  const head: Spot = [X, foot - 5 - 5 - 7]; // where a butterfly sits on the bow
  const flit = (from: number, a: Spot, b: Spot, n: number, ms: number): number => {
    for (let i = 0; i < n; i++) {
      const k = i / n;
      fly.push([
        from + i * ms, Math.round(a[0] + (b[0] - a[0]) * k + Math.sin(k * Math.PI) * 9 + Math.sin(i * 1.3) * 2),
        Math.round(a[1] + (b[1] - a[1]) * k + Math.cos(i * 1.7) * 2.5), [0, 1, 2, 1][i % 4],
      ]);
    }
    return from + n * ms;
  };
  const perch: Spot = [sx + 39, top - 82]; // the great flower she wears
  const sits = (from: number, to: number) => {
    for (let t = from, k = 0; t < to; k++) {
      const blown = (t > gone - 200 && t < lies) || (t > again - 200 && t < calm);
      fly.push([t, ...perch, blown ? 2 : [0, 1, 2, 1][k % 4]]);
      t += k % 4 === 3 ? 1500 : 300;
    }
  };
  const comes = s.now() - 1900, lands = flit(comes, perch, head, 24, 85);
  sits(0, comes);
  at('allRight', Math.max(200, lands - s.now())); at('allLow', 240);
  const off = lands + 6200;
  for (let t = lands, k = 0; t < off; t += k % 5 === 4 ? 900 : 260, k++) fly.push([t, head[0], head[1], [0, 1, 2, 1, 0][k % 5]]);
  at('allLow', 1200); at('allShut', 130); at('allLow', 1000); at('allLowL', 700); at('allShut', 420); at('allLow', 900); at('allShut', 130); at('allLow', off - s.now());
  const away = flit(off, head, perch, 26, 85);
  at('all', 420); at('allLeft', 1300);
  // ---- unwound, back up, and once more
  for (const n of ['w2b', 'w2', 'w2b', 'w2', 'w1b', 'w1', 'w1b', 'w1'] as Name[]) at(n, 95);
  for (let i = 0; i < 5; i++) at(i % 2 ? 'show1' : 'show0', 170);
  walk(sx, 90, 'c0', 'c1');
  at('show0', 200); at('show1', 200);
  cloth(s.now(), 2); at('tie0', 420);
  for (let i = 0; i < 3; i++) { at('tie1', 170); at('tie0', 170); }
  cloth(s.now(), 6); at('tie2', 420); at('tie1', 200); at('tie2', 300); at('tie0', 260);
  const tied = s.now();
  at('pat', 700); at('right', 500);
  wave(tied, s.now());

  sits(away, s.now());
  const crab = s.part(), blank = new Px(23, 17);
  const ribbons = RIBBON.map((rows) => { const p = new Px(23, 17).sprite(rows, RED, 1, 1); return (d > 0 ? p : flipped(p)).outline(line); });
  return {
    pieces: [act([...ribbons, blank], inOrder(silk), crab.dur), act(flutter(wings), inOrder(fly.map(([t, x, y, n]): Beat => [t, side(x) - 4, y, n])), crab.dur), crab],
    clock: { dur: crab.dur, gone, lies, again, calm, lands, off, tied },
  };
}

/* ------------------------------------------------- who the day belongs to */
/** She who makes the flowers grow is dressed as one: a green bodice, a skirt of petals. H h hair, s S skin, l lashes, m lips. */
const FLORA: Record<string, string> = {
  H: '#59405C', h: '#7F6282', s: '#FBE0C9', S: '#EDBFA0', k: '#33293A', l: '#96604A', c: '#F2A99B', m: '#C4545A', p: ROUGE[3], q: ROUGE[2],
  r: ROUGE[1], R: ROUGE[0], w: '#FFFFFF', W: IVORY[1], g: '#A9BF6C', G: '#7E9A4C', e: '#D3DE9E', y: GOLD[1], Y: GOLD[3], a: APRICOT[1], A: APRICOT[2],
  v: LILAC[2], V: LILAC[3], o: SILK[1], O: SILK[0], u: GOLD[0], i: '#8E5468',
};
/** The line around her; hair has none of its own. */
const seam = (c: string): string => (c === FLORA.H || c === FLORA.h
  ? '#463049'
  : [FLORA.s, FLORA.S, FLORA.k, FLORA.l, FLORA.c, FLORA.m].includes(c)
    ? '#C08A6A'
    : c === FLORA.g || c === FLORA.G || c === FLORA.e
      ? '#667F3C'
      : c === FLORA.p || c === FLORA.q || c === FLORA.r || c === FLORA.w ? '#A9476F' : c === FLORA.o || c === FLORA.O ? '#7E1B28' : line(c));
/** Everything of hers is drawn on 62 by 58; she sits at (SEAT, 34), looking left, `at` px from the trunk. */
const SEAT = 36, HERS = { w: 62, h: 58, at: 50 };
type Mood = 'watch' | 'blink' | 'raise' | 'tap' | 'glad' | 'hold' | 'cross' | 'laugh' | 'laugh2';
const MOODS: Mood[] = ['watch', 'blink', 'raise', 'tap', 'glad', 'hold', 'cross', 'laugh', 'laugh2'];
const PEONY = ['..qqq.qqq..', '.qppqqqppq.', 'qpppRRRpppq', 'qppRryrRppq', '.qpRyYyRpq.', 'qppRryrRppq', 'qpppRRRpppq', '.qppqpqppq.', '..qq.q.qq..'];
const DAISY = ['.ww.', 'wyyw', 'wyyw', '.ww.'], ROSE = ['.rr.', 'rqqr', 'rqpr', '.rr.'], APRICOTS = ['.aa.', 'aAAa', 'aAAa', '.aa.'];
/** Her head, 28 by 28, turned a little to the left; the chin is on row 24, the neck comes out at column 12. */
function face(k: Mood): Px {
  const p = new Px(28, 28), F = FLORA, on = (draw: (q: Px) => void) => { const q = new Px(28, 28); draw(q); lay(p, q.outline(seam), 0, 0); }, cx = 11,
    cy = 17.5, L = 6, R = 12; // L, R: her eyes
  on((q) => { q.ellipse(cx + 2.2, cy - 1.6, 8.6, 8, F.H).rect(cx + 6, cy, 5, 7, F.H).rect(cx + 6, cy + 5, 4, 4, F.H).vline(cx + 8, cy - 2, 9, F.h); }); // the hair at the back
  on((q) => q.ellipse(cx, cy, 7, 6.6, (x, y) => (x > cx + 4.4 || (y > cy + 4.6 && x > cx) ? F.S : F.s)));
  for (let x = 3; x < 19; x++) for (let y = 8; y < 24; y++) { // hair at the brow, parted over the mark, and a lock before each ear
    const t = (x - 9) / 6.4; if (p.get(x, y) && y <= 10.8 + t * t * (t < 0 ? 5 : 3.8) && Math.hypot((x - cx - 1.6) / 8.4, (y - cy + 1.2) / 8.2) < 1) p.set(x, y, F.H);
  }
  p.vline(4, 15, 5, F.H).set(5, 14, F.H).vline(17, 15, 6, F.H).vline(18, 15, 8, F.H).set(16, 15, F.H);
  p.set(9, 12, F.o).set(8, 13, F.o).set(10, 13, F.o).set(9, 14, F.o).set(9, 13, F.Y); // a flower painted on her forehead
  const shut = k === 'tap' || k === 'laugh' || k === 'laugh2', cross = k === 'cross';
  for (const x of [L, R]) { const out = x === L ? x - 1 : x + 2, inn = x === L ? x + 1 : x;
    if (cross) p.set(out, 13, F.H).set(x === L ? x : x + 1, 14, F.H).set(inn, 15, F.H); else p.hline(x, k === 'glad' ? 13 : 14, 2, F.h).set(out, k === 'glad' ? 14 : 15, F.h);
    if (shut) p.set(x - 1, 18, F.k).hline(x, 17, 2, F.k).set(x + 2, 18, F.k);
    else if (k === 'blink') p.hline(x === L ? x - 1 : x, 18, 3, F.l);
    else if (k === 'hold') p.set(out, 16, F.k).hline(x, 17, 2, F.k).set(out, 18, F.k);
    else p.rect(x, 16, 2, 3, F.k).set(x, k === 'glad' ? 17 : 16, F.w).set(x + 1, 18, F.i);
  }
  p.hline(4, 20, 2, F.c).set(5, 19, F.c).hline(14, 20, 3, F.c).hline(14, 19, 2, F.c).set(9, 19, F.S);
  if (k.startsWith('laugh') || k === 'glad') p.hline(8, 21, 4, F.m)
    .hline(9, 22, 2, F.m).hline(9, 21, 2, F.w); else if (k === 'hold') p.hline(9, 21, 2, F.m); else if (cross) p.hline(9, 21, 2, F.m).set(8, 22, F.m).set(11, 22, F.m); else p.set(8, 20, F.m).set(11, 20, F.m).hline(9, 21, 2, F.m);
  on((q) => q.sprite(['gg.', 'Ggg', '.Gg'], F, 11, 4).sprite(['.gg', 'ggG', 'gG.'], F, 22, 10).sprite(PEONY, F, 13, 2)); // her crown
  on((q) => q.sprite(DAISY, F, 3, 9)); on((q) => q.sprite(ROSE, F, 6, 6)); on((q) => q.sprite(APRICOTS, F, 10, 5));
  return p;
}
const FLORA_BODICE = ['....sss....', '..pwsssw...', '.qpgwswgpq.', 'qppgGwGgppq', 'qppgGgGgppq', '.qpgGgGgpq.', '..yyyyyyy..', '..YyYyYyY..'];
/** A length of silk along a curve; it turns as it goes and shows its other side. */
function streamer(p: Px, n: number, turn: number, [a, b, c]: string[], at: (t: number) => Spot): void {
  for (let i = 0; i <= n; i++) {
    const t = i / n, [x, y] = at(t), [X, Y] = at(t + 0.02), long = Math.hypot(X - x, Y - y) || 1, nx = (y - Y) / long, ny = (X - x) / long,
      face = Math.cos(t * 7 - turn), half = (0.4 + 0.9 * Math.abs(face)) * (t > 0.93 ? 0.5 : 1);
    for (let k = -half; k <= half; k += 0.4) p.set(Math.round(x + nx * k), Math.round(y + ny * k), face < 0 ? b : k > half - 0.8 ? c : a);
  }
}
/** Her hair, her sashes and her skirt: four drawings of the breeze, then two of the wind. */
function skirts(n: number): Px {
  const windy = n > 3, ph = ((windy ? n - 4 : n) / (windy ? 2 : 4)) * Math.PI * 2, back = new Px(HERS.w, HERS.h), p = new Px(HERS.w, HERS.h), X = SEAT, up = windy ? 1 : 0;
  streamer(back, 90, ph, [FLORA.g, FLORA.G, FLORA.e], (t) => (up
    ? [X + 2 + t * 22, 30 - t * 7 + Math.sin(t * 9 - ph) * 3 * t]
    : [X + 3 + t * 13, 29 + t * 21 - Math.sin(t * 3) * 6 + Math.sin(t * 6 - ph) * 1.8 * t]));
  streamer(back, 80, ph + 2, [FLORA.A, FLORA.a, FLORA.w], (t) => (up
    ? [X + 2 + t * 20, 31 + t * 5 + Math.sin(t * 8 - ph + 1) * 3 * t]
    : [X + 2 + t * 8, 31 + t * 15 + Math.sin(t * 5 + 1 - ph) * 2 * t]));
  back.outline(seam); lay(p, back, 0, 0);
  const own = new Px(HERS.w, HERS.h);
  for (let i = 0; i < 20; i++) {
    const t = i / 19, x = X + 4.5 + (up ? t * t * 15 : t * 2 + Math.sin(t * 5 - ph) * 1.5 * t), y = 18 + i * (up ? 0.6 : 0.9), half = 2.8 * (1 - t * 0.8);
    for (let k = -half; k <= half; k++) own.set(x + k, y, Math.abs(k + 0.6) < 0.6 ? FLORA.h : FLORA.H).set(x + k, y + 1, FLORA.H);
  } // hair down her back
  // the skirt: over her knees, over the bough and down, in one sweep; sepals, then two rows of petals
  const sw = up ? 2.6 : Math.sin(ph) * 1.2, fly = (y: number) => (y > 35 ? ((y - 35) / 11) ** 1.4 * sw : 0);
  const left = (y: number) => X - 5 - Math.sin((Math.min(1, (y - 27) / 5) * Math.PI) / 2) * 10 - Math.max(0, y - 32) * 0.1 + fly(y),
    right = (y: number) => X + 4 + Math.sin(Math.min(1, (y - 27) / 7) * 1.8) * 2.4 - (Math.max(0, y - 35) / 11) ** 1.2 * 7 + fly(y) * 1.5;
  const tip = (u: number, n: number, off: number): [number, number] => { const f = (((u * n + off) % 1) + 1) % 1; return [f, Math.sqrt(Math.max(0, 1 - (2 * f - 1) ** 2))]; };
  for (let y = 27; y < 50; y++) for (let x = Math.round(left(y)); x <= right(y); x++) {
    const u = (x - left(y)) / Math.max(1, right(y) - left(y)), slope = (1 - u) * 2, [f1, t1] = tip(u, 3, 0.1), [f2, t2] = tip(u, 3, 0.6),
      e1 = 34 + slope + t1 * 3.5, e2 = 41.5 + slope + t2 * 3.5, leaf = (x - X + 61) % 5, e0 = 28.5 + [0, 2, 3, 2, 0][leaf];
    if (y <= e0 && x > X - 9) own.set(x, y, leaf === 2 ? FLORA.e : leaf ? FLORA.g : FLORA.G);
    else if (y <= e1) own.set(x, y, y > e1 - 1.2 ? FLORA.w : f1 < 0.14 && y > 31 ? FLORA.r : f1 < 0.55 ? FLORA.p : FLORA.q);
    else if (y <= e2) own.set(x, y, y > e2 - 1.4 ? FLORA.q : y < e1 + 1.4 ? FLORA.p : f2 < 0.14 ? FLORA.q : f2 < 0.6 ? FLORA.w : '#FCE0EB');
  }
  for (const dx of [0, 5]) own.sprite(['Ggg.', 'gggg'], FLORA, Math.round(X - 15 + dx + fly(45) + (dx ? -sw : sw) * 0.4), 46 - (dx >> 2)); // her slippers
  lay(p, own.outline(seam), 0, 0);
  return p;
}
/** The drum on her knees: red, its two skins held by one long cord. */
const DRUM = ['...YYYYYYY...', '.YYwwwwwwwYY.', 'uYwwwwwwwwwYu', 'uYYYYYYYYYYYu', 'WoooooWooooOW', 'oWoooWoWooOWO', 'ooWoWoooWOWOO', 'oooWoooooWOOO', 'uYYYYYYYYYYYu', '.uuuuuuuuuuu.'];
const STICK = { up: ['.oo...', 'oOoo..', 'oooo..', '.ooG..', '....G.', '.....G'], down: ['.oo....', 'oOooGG.', 'oooo..G', '.oo....'] };
/** From the waist up, with her drum; HIGH rows more on top, for the flowers. */
const HIGH = 4;
function mood(k: Mood): Px {
  const p = new Px(HERS.w, HERS.h), low = k === 'laugh2' || k === 'tap' ? 1 : 0, X = SEAT,
    put = (rows: string[], x: number, y: number) => lay(p, new Px(HERS.w, HERS.h).sprite(rows, FLORA, x, y + HIGH).outline(seam), 0, 0);
  put(FLORA_BODICE, X - 6, 21); lay(p, face(k), X - 13, HIGH - 3 + low);
  put(DRUM, X - 22, 24);
  // her arms: a wide sleeve and a hand each, the far one at the rim of the drum
  put(['.ss', 'sss', 'sp.', 'pp.', 'pq.'], X - 11, 23);
  if (k === 'raise' || k === 'glad') { put(STICK.up, X - 19, 10); put(['ss......', 'sss.....', '.spp....', '.wppp...', '.wpppp..', '..wpppp.', '...wpppq', '....wppq'], X - 13, 15); }
  else if (k === 'tap') { put(STICK.down, X - 18, 22); put(['ss.......', 'sssppp...', '.wwppppq.', '..wwppppq', '....wwppq'], X - 11, 23); }
  else put(['.ss......', 'sssppp...', '.wwppppq.', '..wwppppq', '....wwppq'], X - 13, 23);
  if (k === 'tap') for (const [x, y] of [[-22, 21], [-23, 20], [-19, 19], [-19, 18], [-24, 24], [-25, 24]]) p.set(X + x, y + HIGH, GOLD[1]); // it rings
  return p;
}

/** Aunt Wind, a guest without manners: a stout lady on a cloud of her own, a sack of wind over her shoulder. */
const AUNTIE: Record<string, string> = {
  H: '#837C93', h: '#B3AEC0', s: '#F6D2B6', S: '#E8B798', k: '#4A4052', l: '#8A5644', c: '#F0A594', C: '#E68472', m: '#BE5A60', j: '#A3A9D2',
  J: '#868CBE', i: '#C9CEE9', w: '#FFFFFF', y: GOLD[1], Y: GOLD[3], b: APRICOT[1], B: APRICOT[0], d: APRICOT[2], v: LILAC[3], V: LILAC[2],
};
const hem = (c: string): string => (c === AUNTIE.H || c === AUNTIE.h
  ? '#696279'
  : [AUNTIE.s, AUNTIE.S, AUNTIE.k, AUNTIE.l, AUNTIE.c, AUNTIE.C, AUNTIE.m].includes(c)
    ? '#BE8466'
    : c === AUNTIE.j || c === AUNTIE.J || c === AUNTIE.i
      ? '#6E74A8'
      : c === AUNTIE.b || c === AUNTIE.B || c === AUNTIE.d ? '#B98663' : c === AUNTIE.v || c === AUNTIE.V || c === AUNTIE.w ? '#9C8FC2' : line(c));
type Gust = 'mend' | 'sly' | 'sly2' | 'draw' | 'full' | 'blow' | 'blow2' | 'laugh' | 'laugh2' | 'red' | 'empty' | 'empty2' | 'sulk' | 'sulk2';
const GUSTS: Gust[] = ['mend', 'sly', 'sly2', 'draw', 'full', 'blow', 'blow2', 'laugh', 'laugh2', 'red', 'empty', 'empty2', 'sulk', 'sulk2'];
const BLUSTER = { w: 42, h: 42 }, AUNT = 42; // the room she takes beside the tree
/** She looks to the right, the way she blows. */
function auntie(k: Gust): Px {
  const p = new Px(BLUSTER.w, BLUSTER.h), on = (draw: (q: Px) => void) => { const q = new Px(BLUSTER.w, BLUSTER.h); draw(q); lay(p, q.outline(hem), 0, 0); };
  const blows = k === 'blow' || k === 'blow2', hot = k === 'red', puffed = k === 'full' || blows || hot, away = k.startsWith('sulk'),
    spent = away || k.startsWith('empty'), glad = k.startsWith('laugh');
  const low = k === 'laugh2' || k === 'empty2' ? 1 : 0, X = 21 + (blows ? 2 : k === 'draw' || k === 'full' ? -1 : 0), Y = 14 + low, c = AUNTIE;
  // the sack behind her: full, less so, flat
  const full = k === 'full' ? 7.8 : k === 'mend' ? 4 : k === 'blow2' || hot ? 5 : 7, sx = X - 11.5, sy = 22 - full * 0.3;
  on((q) => {
    if (!spent) {
      q.ellipse(sx, sy, full, full * 0.95, (x, y) => (x + y < sx + sy - full * 0.55 ? c.d : x + y > sx + sy + full * 0.7 ? c.B : c.b));
      for (let i = 0; i < 18; i++) { const a = i / 2.9, t = i / 18; q.set(sx + Math.cos(a) * full * 0.55 * t, sy + Math.sin(a) * full * 0.5 * t, c.w); }
      q.line(X - 8, 24, X - 4, 25, c.B).vline(X - 7, 23, 3, c.y);
    }
    else q.sprite(['.....bb..', '.bbbbbb..', 'bbdbbbBB.', '.BBbbBBBB'], c, 2, 32);
  });
  on((q) => {
    for (const [x, y, n] of [[8, 37, 4], [15, 35, 5], [23, 35.5, 5.5], [31, 36, 4.5], [36, 38, 3.2]] as const) q.disc(x, y, n, (_, Y0) => (Y0 < y - n * 0.2 ? c.w : c.v));
    for (let x = 5; x < 38; x++) q.set(x, 40, c.V).set(x, 39, x % 9 < 6 ? c.v : c.V);
    q.hline(17, 38, 4, c.V).hline(28, 38, 4, c.V);
  }); // what she sits on
  on((q) => {
    q.ellipse(X - 0.5, 30, 8.6, 8, (x, y) => (y > 35 ? '' : x < X - 6 ? c.i : x > X + 4 ? c.J : c.j))
      .hline(X - 9, 29, 17, c.Y).hline(X - 9, 30, 17, c.y).sprite(['w...w', 'iw.wi', '.iwi.'], c, X - 1, 22);
    for (const [x, y] of [[-5, 33], [1, 34], [5, 32], [-4, 26], [5, 26]]) q.set(X + x, y, c.i);
  }); // her robe, round as a bell
  on((q) => { // her head: hair blown out of its knot, cheeks
    for (const [dx, dy, n] of blows
      ? [[-6, -3, 6], [-7, 0, 5], [-6, 2, 4]]
      : spent ? [[-6, 2, 3], [-6, 5, 2]] : [[-6, 0, 3], [-6, 3, 3]]) for (let i = 0; i < n; i++) q.set(X + dx - i, Y + dy + (blows ? 0 : spent ? i : (i * i) / 5 - 1), i % 3 ? c.H : c.h);
    q.ellipse(X - 0.5, Y - 0.5, 6, 5.5, (x, y) => ((x * 2 + y) % 9 === 0 ? c.h : c.H))
      .disc(X - 3.5, Y - 7, 2.6, (x, y) => (x + y < X + Y - 13 ? c.h : c.H)).hline(X - 5, Y - 5, 4, c.y).line(X - 6, Y - 9, X, Y - 5, c.y)
      .set(X + 1, Y - 4, c.m).set(X + 2, Y - 4, c.Y);
    q.ellipse(X + 1.5, Y + 1.5, 5.4, 4.9, (x) => (x < X - 3 ? c.S : c.s));
    if (puffed) q.disc(X - 1, Y + 4, 3.5, c.s)
      .disc(X - 1, Y + 4, 2.2, hot ? c.C : c.c).disc(X + 7.5, Y + 4, 3, c.s).disc(X + 8, Y + 4, 1.9, hot ? c.C : c.c).set(X - 3, Y + 2, c.s)
      .set(X + 7, Y + 2, c.w).set(X - 2, Y + 2, c.w); });
  for (const e of [X - 1, X + 4]) { const inn = e < X ? 1 : -1; // eyes and brows, one after the other
    if (puffed) p.hline(e - 1, Y, 3, c.k).set(e + inn, Y - 1, c.H).set(e, Y - 2, c.H).set(e - inn, Y - 2, c.H);
    else if (glad) p.set(e - 1, Y + 1, c.k).set(e, Y, c.k).set(e + 1, Y + 1, c.k).hline(e - 1, Y - 2, 3, c.H);
    else if (away) p.vline(e - 1, Y, 2, c.k).set(e + inn, Y - 1, c.H).set(e, Y - 2, c.H).set(e - inn, Y - 2, c.H);
    else if (spent) p.hline(e - 1, Y, 3, c.k).hline(e - 1, Y + 1, 3, c.S).hline(e - 1, Y - 2, 3, c.H);
    else p.vline(e + (k === 'sly2' ? 1 : 0), Y, 2, c.k).hline(e - 1, Y - 2, 3, c.H).set(e + inn, Y - 1, c.H);
  }
  if (!puffed) p.hline(X - 3, Y + 3, 2, c.c).hline(X + 4, Y + 3, 2, c.c).set(X + 2, Y + 2, c.S);
  if (blows || hot) p.rect(X + 3, Y + 3, 2, 3, c.m); else if (k === 'full') p.hline(X + 3, Y + 4, 2, c.m); else if (k === 'draw') p.rect(X + 1, Y + 4, 2, 2, c.m); else if (glad) p.rect(X, Y + 4, 4, 2, c.m).hline(X, Y + 4, 4, c.w);
  else if (away) p.hline(X + 1, Y + 4, 2, c.m)
    .set(X, Y + 5, c.m).set(X + 3, Y + 5, c.m); else if (spent) p.rect(X + 1, Y + 4, 2, 3, c.m)
      .rect(X + 1, Y + 5, 2, 2, c.c).sprite(['.i.', 'iwi', '.i.'], c, X + 8, Y - 3 + low * 2); else p.hline(X + 1, Y + 4, 2, c.m).set(X + 3, Y + 3, c.m);
  on((q) => { // what her hands do
    if (blows || hot) q.sprite(['...ss', '.jjss', 'jjjj.', 'jJ...'], c, X + 1, 20); else if (glad) q.sprite(['jjj...', '.jjjss', '...Jss'], c, X - 4, 26 + low); else if (away) q.sprite(['jjj...jjj', 'jjjj.jjjJ', '.jJssjjJ.', '..ssjjJ..'], c, X - 5, 24);
    else if (spent) q.sprite(['jj', 'jJ', 'jJ', 'ss'], c, X + 6, 26 + low); else q.sprite(['..ss.', '.sss.', '.jjj.', 'jjjJ.', '.jJ..'], c, X - 7, 22);
  });
  if (away) p.sprite(k === 'sulk' ? ['.VV..V', 'V.VV.V', '.V.VV.'] : ['V.VV..', '.VV.VV', 'VV.V.V'], c, X + 8, 1); // what she thinks of it
  return p;
}

/** A piece that is drawn looking one way and may be seen from the other side of the tree: its left edge is `dx` from the trunk. */
const mirrored = (cx: number, d: 1 | -1, list: Px[], dx: number): [Px[], number] => [d > 0 ? list : list.map(flipped), d > 0 ? cx + dx : cx - dx - list[0].w + 1];
/** Drawings of one size without the room that none of them uses, and how much of it was on the left and on top. */
function trimmed(list: Px[]): [Px[], number, number] {
  const all = list.map((p) => p.bbox()), x0 = Math.min(...all.map((b) => b.x0)), y0 = Math.min(...all.map((b) => b.y0)),
    w = Math.max(...all.map((b) => b.x1)) - x0 + 1, h = Math.max(...all.map((b) => b.y1)) - y0 + 1;
  return [list.map((p) => { const o = new Px(w, h); lay(o, p, -x0, -y0); return o; }), x0, y0];
}
/**
 * She sits on the long bough and drums, and at every stroke another flower of the tree opens. When the wind comes they
 * shut, and she looks at Aunt Wind as one looks at such a guest; at what the wind does to Clawd she has to laugh.
 */
function flora(cx: number, d: 1 | -1, c: Clock): Part[] {
  const up: [number, Mood][] = [[0, 'watch']], down: Beat[] = [], strokes: number[] = [],
    say = (t: number, ...list: [Mood, number][]): number => { for (const [m, ms] of list) { up.push([t, m]); t += ms; } return t; };
  const stroke = (t: number) => { strokes.push(t); say(t - 400, ['raise', 400], ['tap', 280], ['glad', 570]); };
  say(500, ['laugh', 260], ['laugh2', 220], ['laugh', 260], ['laugh2', 220], ['laugh', 300], ['watch', 1500], ['blink', 140], ['watch', 0]);
  say(c.gone - 120, ['hold', c.lies - c.gone + 320], ['cross', 1300], ['watch', 900], ['blink', 140], ['watch', 0]);
  say(c.again - 60, ['hold', c.calm - c.again + 260], ['watch', 500], ['laugh', 240], ['laugh2', 200], ['laugh', 240], ['laugh2', 200], ['laugh', 420], ['watch', 0]);
  for (let i = 0; i < OPENING.length - 1; i++) stroke(c.lands + 700 + i * 1250);
  say(strokes[strokes.length - 1] + 850, ['watch', 0]);
  say(c.off + 1500, ['blink', 140], ['watch', 0]);
  stroke(c.tied + 160);
  say(c.tied + 1010, ['watch', 0]);
  const calm = (t: number) => t < c.gone - 80 || (t >= c.lies && t < c.again - 40) || t >= c.calm;
  for (let t = 0, k = 0; t < c.dur * 1000 - 60; k++) {
    down.push([t, 0, 0, calm(t) ? k % 4 : 4 + (k % 2)]);
    const n = t + (calm(t) ? 760 : 180);
    t = calm(t) && !calm(n) ? (t < c.gone ? c.gone - 80 : c.again - 40) : n;
  }
  const place = (all: Px[], beats: Beat[], more = 0): Part => {
    const [list, dx, dy] = trimmed(all), [px, x] = mirrored(cx, d, list, HERS.at - SEAT + dx), y = top - 41 - 34 - more + dy;
    return act(px, inOrder(beats.map(([t, , , n]): Beat => [t, x, y, n])), c.dur);
  };
  const opens = OPENING.map(([dx, upTo], i): Part => {
    const tint = TINTS[[1, 2, 0, 3, 0][i]], spark = new Px(15, 14),
      list = [3, 2, 1, 0].map((kind) => { const p = new Px(15, 14), f = bloom(kind, tint); lay(p, f, 7 - (f.w >> 1), 14 - f.h); return p; });
    lay(spark, list[3], 0, 0); for (const [x, y] of [[0, 3], [1, 1], [14, 3], [13, 1], [0, 8], [14, 8]]) spark.set(x, y, GOLD[1]);
    const t = strokes[i], shut = c.gone + 200 + i * 230, x = cx + d * dx - 7, y = top - upTo - 13, at = ([when, n]: [number, number]): Beat => [when, x, y, n];
    return act([...list, spark], inOrder(([[0, 3], [shut, 2], [shut + 130, 1], [shut + 280, 0], [t + 40, 1], [t + 90, 2], [t + 150, 4], [t + 620, 3]] as [number, number][]).map(at)), c.dur);
  });
  return [...opens, place([0, 1, 2, 3, 4, 5].map(skirts), down), place(MOODS.map(mood), up.map(([t, m]): Beat => [t, 0, 0, MOODS.indexOf(m)]), HIGH)];
}
/** Three curls of wind with a petal or two: out of her mouth, down before the tree and under its boughs to where Clawd is. */
const CURLS = [
  ['.............', '.............', '......aaa....', '.....a...a...', '.....a.a.a...', '.......a.a...', '.aaaaaaaa....', '..bbbbbb.....', '.............', '.............', '.............'],
  [
    '..........aaaa......', '.........a....a.....', '.........a.aa.a..q..', '...........a..a.....', 'aaaaaaaaaaaaaa......', '.bbbbbbbbbbbb.......',
    '....................', '.p.aaaaaaaaaaaaa....', '...bbbbbbbbbb...a...', '............a...a...', '.............aaa....',
  ],
  [
    '...........aaaa.....', '..........a....a....', '..........a.aa.a....', '............a..a.q..', '..aaaaaaaaaaaaa.....', '...bbbbbbbbbbb......',
    '....................', '.....aaaaaaaaaaaa...', 'p....bbbbbbbbb...a..', '.............a...a..', '..............aaa...',
  ],
];
function winds(cx: number, d: 1 | -1, c: Clock): Part[] {
  const own = [new Px(20, 11), ...CURLS.map((rows) => new Px(20, 11).sprite(rows, { a: LILAC[1], b: LILAC[3], p: MAG[3], q: ROUGE[2] }, 0, 0))];
  const ways: [Spot[], number][] = [
    [[[-46, 60], [-44, 38], [-30, 20], [4, 15], [34, 18], [62, 26]], 0], [[[-46, 62], [-42, 52], [-38, 34], [-22, 10], [16, 30], [44, 12]], 420],
    [[[-46, 58], [-46, 30], [-34, 10], [-8, 26], [24, 12], [60, 8]], 840],
  ];
  return ways.map(([way, late]) => {
    const beats: Beat[] = [], [list] = mirrored(cx, d, own, 0), put = (t: number, at: number, n: number) => {
      const i = Math.min(way.length - 2, Math.floor(at)), k = at - i, x = Math.round(way[i][0] + (way[i + 1][0] - way[i][0]) * k), up = way[i][1] + (way[i + 1][1] - way[i][1]) * k;
      beats.push([t, d > 0 ? cx + x : cx - x - 19, Math.round(top - up - 5), n]);
    };
    put(0, 0, 0);
    for (const [from, long] of [
      [c.gone - 60 + late, 1200], [c.again - 40 + late * 0.3, c.calm - c.again - 80],
    ]) {
      const n = Math.round(long / 140);
      for (let i = 0; i < n; i++) put(from + i * 140, (i / n) * (way.length - 1), i < 2 ? 1 : 2 + ((i >> 1) % 2));
      put(from + n * 140, way.length - 1, 0);
    }
    return act(list, inOrder(beats), c.dur);
  });
}
/** She blows the ribbon off its bough, and Clawd into the ribbon, and enjoys it. Then she sees how much red there is in this tree. */
function aunt(cx: number, d: 1 | -1, c: Clock): Part {
  const [list, x] = mirrored(cx, d, GUSTS.map(auntie), -REACH - AUNT + 1), y = top - 78, beats: Beat[] = [];
  let up = 0;
  const say = (t: number, ...moods: [Gust, number][]) => { for (const [g, ms] of moods) { beats.push([t, x, y + (up++ % 2), GUSTS.indexOf(g)]); t += ms; } return t; };
  const twice = (a: Gust, b: Gust, n: number, ms: number): [Gust, number][] => Array.from({ length: n * 2 }, (_, i) => [i % 2 ? b : a, ms]);
  say(0, ['sly', 900], ['sly2', 1200], ['sly', 900], ['sly2', 700], ['sly', 0]);
  say(c.gone - 1300, ['draw', 420], ['draw', 380], ['full', 420], ['blow', 0]);
  const rest = say(c.gone + 160, ...twice('blow', 'blow2', 5, 170));
  say(rest, ['mend', 500], ...twice('laugh', 'laugh2', 2, 240), ['sly', 0]);
  say(c.again - 900, ['draw', 420], ['full', 400], ['blow', 0]);
  let t = say(c.again + 120, ...twice('blow', 'blow2', 4, 160), ...twice('laugh', 'laugh2', 5, 230));
  t = say(t, ['sly', 500], ['sly2', 700], ['draw', 400], ['red', 420], ['red', 420], ['red', 420], ...twice('empty', 'empty2', 6, 330)); // and nothing comes of it
  for (let k = 0; t < c.tied - 700; k++) t = say(t, [k % 2 ? 'sulk2' : 'sulk', k % 3 ? 900 : 1500]);
  say(c.tied - 400, ['mend', 800]);
  return act(list, inOrder(beats), c.dur);
}

/* ------------------------------------------------------------ in the garden */
/** What people wear on a day like this: light silk, a sash, a skirt. */
const SILKS: Outfit[] = [
  [APRICOT[2], APRICOT[1], ROUGE[1], ROUGE[2], ROUGE[1]], [IVORY[2], IVORY[1], MAG[1], MAG[2], MAG[1]], [LILAC[3], LILAC[2], GOLD[1], LILAC[1], LILAC[0]], [GOLD[2], GOLD[1], MAG[1], IVORY[2], IVORY[1]],
  [ROUGE[3], ROUGE[2], IVORY[3], APRICOT[2], APRICOT[1]], [MAG[3], MAG[2], GOLD[2], IVORY[2], IVORY[1]], [SAGE[2], SAGE[1], ROUGE[1], IVORY[3], IVORY[1]],
];
const HAIR = ['tall', 'flower', 'bun', 'buns'] as const;
const LOCKS = ['#50435A', '#5A4656', '#634C54'];
const FACES = [[SKINS[0], '#F2A08E'], [SKINS[0], '#F2A08E'], [SKINS[1], '#F2A08E'], [SKINS[1], '#F2A08E'], [SKINS[2], '#B5734C']];
/** Somebody at the festival: dark hair, so that a face this small stands out from it, but not so dark that words over a crowd suffer. */
const guest = (r: Dice, more: Partial<Who>): Who => { const [s, c] = pick(r, FACES); return who(r, pick(r, SILKS), { s, c, e: pick(r, LOCKS), ...more }); };
/** The line around somebody dressed in pale silk; those laid on a layer get theirs with the layer. */
const none = (): string => '';
const folk = (c: string): string => (LOCKS.includes(c)
  ? '#463A4E'
  : IVORY.includes(c) || c === WHITE ? '#B08A86' : GOLD.includes(c) || APRICOT.includes(c) ? '#A8743F' : c === SKINS[0] || c === SKINS[1] || c === '#F2A08E' ? '#B5734C' : soft(c));
const lady = (r: Dice, look: Partial<Look> = {}): Px => person(guest(r, { a: pick(r, [GOLD[1], ROUGE[1], WHITE]), H: GOLD[2] }), { head: pick(r, HAIR), body: 'skirt', line: none, ...look });
const gentleman = (r: Dice, look: Partial<Look> = {}): Px => person(guest(r, { h: BARK[1], H: BARK[0], a: GOLD[1] }), {
  head: pick(r, ['scholar', 'bun', 'bare'] as const), body: 'robe', line: none, ...look,
});

/** Flowers in a pot or a bed: how each kind is drawn, the foot in the last row. */
const POSIES: [string[], Record<string, string>][] = [
  [['..mm...', '.mlmm..', '.mmmd.m', '..md.ml', 'g..g..m', 'gg.g.g.', '.gGgg..'], { m: MAG[2], l: MAG[4], d: MAG[1], g: SAGE[1], G: SAGE[0] }], // camellias
  [['.w.w.w.', 'wywywyw', '.w.w.w.', 'g.g.g.g', 'g.g.g.g', '.ggggg.'], { w: WHITE, y: GOLD[1], g: SAGE[1] }], // narcissi
  [['...r...', '..rRr..', '.rRRRr.', 'rRRlRRr', '.rRRRr.', 'g.rrr.g', '.gg.gg.'], { r: ROUGE[2], R: ROUGE[1], l: ROUGE[3], g: SAGE[1] }], // a peony
  [['o......', 'lo..o..', '.g.olo.', '.g..g..', 'g.gg.g.', '.g.gg..'], { o: LILAC[1], l: LILAC[3], g: SAGE[1] }], // orchids
  [['..y.y..', '.yYyYy.', 'yYy.yYy', 'y.yYy.y', '.y.g.y.', '...g...'], { y: GOLD[1], Y: GOLD[2], g: SAGE[0] }], // winter jasmine
  [['.i..i..', 'iIi.Ii.', '.b.iIi.', '.bb.b..', '..bb...', '...b...'], { i: ROUGE[3], I: ROUGE[1], b: BARK[1] }], // a plum bough
];
const POTS = [[LILAC[3], LILAC[2], LILAC[1]], [IVORY[3], IVORY[2], ROUGE[2]], [APRICOT[1], APRICOT[0], IVORY[2]], [TILE[3], TILE[2], GOLD[1]]];
function pot(px: Px, r: Dice, x: number, foot: number, kind: number): void {
  const [rows, pal] = POSIES[kind % POSIES.length], [a, b, c] = pick(r, POTS);
  px.sprite(rows, pal, x, foot - 3 - rows.length).hline(x, foot - 3, 7, a).hline(x + 1, foot - 2, 5, c).hline(x + 1, foot - 1, 5, a).set(x + 5, foot - 1, b).hline(x + 2, foot, 3, b);
}
/** A low bed of flowers with a rim of round stones, `n` plants long. */
function bed(px: Px, r: Dice, x: number, n: number): void {
  for (let i = 0; i < n; i++) { const [rows, pal] = POSIES[Math.floor(r() * 5)]; px.sprite(rows, pal, x + 1 + i * 6, top - 1 - rows.length + Math.floor(r() * 2)); }
  for (let i = 0; i < n * 6 + 2; i += 4) px.rect(x + i, top - 1, 3, 2, STONE[2]).set(x + i, top - 1, STONE[3]).set(x + i + 2, top, STONE[1]);
}
/** An oil-paper parasol, 21 wide: its colour, the shade, the ring painted round it. */
const PAPER = [[ROUGE[2], ROUGE[1], IVORY[3]], [GOLD[2], GOLD[1], MAG[2]], [LILAC[2], LILAC[1], IVORY[3]], [IVORY[2], IVORY[1], ROUGE[2]], [APRICOT[1], APRICOT[0], IVORY[3]]];
function parasol(px: Px, r: Dice, m: number, y: number, long: number): void {
  const [a, b, c] = pick(r, PAPER);
  px.vline(m, y + 6, long, WOOD[1]).vline(m, y - 2, 2, WOOD[0]);
  for (let j = 0; j < 8; j++) {
    const hw = Math.round(10.5 * Math.sqrt(1 - ((7 - j) / 8) ** 2));
    for (let x = -hw; x <= hw; x++) {
      const rib = Math.round((x / (hw + 0.5)) * 5) !== Math.round(((x + 1) / (hw + 0.5)) * 5);
      px.set(m + x, y + j, j === 5 && !rib ? c : rib || x > hw * 0.5 ? b : a);
    }
  }
  for (let x = -9; x <= 9; x += 3) px.set(m + x, y + 8, b);
  for (const [dx, dy] of [[-4, 2], [3, 3]]) px.set(m + dx, y + dy, c).set(m + dx + 1, y + dy, c).set(m + dx, y + dy + 1, c);
}

/** A moon gate in a white wall, 60 wide, wisteria over the top of it. */
function gate(px: Px, front: Px, parts: Part[], r: Dice, x0: number): void {
  const m = x0 + 30, y0 = top - 45, cy = top - 17, rad = 16;
  for (let y = y0; y <= top; y++) for (let x = 0; x < 58; x++) { // late sun lies across the plaster
    const slant = (x + (y - y0) * 1.3) % 34, c = y > top - 4 ? STONE[1] : slant < 9 ? PLASTER[0] : slant < 11 ? IVORY[3] : PLASTER[1];
    px.set(x0 + 1 + x, y, c);
  }
  const view = new Px(rad * 2 + 5, rad * 2 + 5), c = rad + 2; // what is on the other side: evening light, a tree, a path to a pavilion
  for (let y = 0; y < view.h; y++) for (let x = 0; x < view.w; x++) view.set(x, y, y > c + 7 ? '#F6E6CF' : y > c + 5 ? '#EBCFC6' : y > c - 4 ? '#FCE7C8' : '#FDF2DA');
  view.sprite([
    '.....t.....', '....ttt....', '...ttttt...', '.ttttttttt.', 'T.TTTTTTT.T', '..p.www.p..', '..p.www.p..', '..p.www.p..', '..ppppppp..',
  ], { t: LILAC[2], T: LILAC[1], p: ROUGE[2], w: '#FFF9EE' }, c - 10, c - 2);
  for (const [x, y, q] of [[8, -4, 4], [13, -1, 4], [4, 0, 3.4], [10, 2, 4]]) view.disc(c + x, c + y, q, (X, Y) => (Y - c < y - 1 ? MAG[4] : (X * 3 + Y * 5) % 7 < 2 ? MAG[2] : MAG[3]));
  view.vline(c + 9, c + 5, 5, BARK[1]).vline(c + 10, c + 5, 5, BARK[1]);
  for (let i = 0; i < 9; i++) view.hline(c - 3 - (i >> 1), c + 8 + i, 3 + i, STONE[3]);
  for (let y = 0; y < view.h; y++) for (let x = 0; x < view.w; x++) {
    const q = Math.hypot(x - c, y - c), Y = cy + y - c;
    if (Y <= top && q < rad + 2.2) px.set(m + x - c, Y, q >= rad ? (x + y < c * 2 ? TILE[2] : TILE[1]) : q >= rad - 1.4 ? STONE[1] : view.get(x, y));
  }
  for (let x = -2; x < 62; x++) {
    px.set(x0 + x, y0 - 5, TILE[2]).set(x0 + x, y0 - 4, x % 4 < 2 ? TILE[1] : TILE[2]).set(x0 + x, y0 - 3, x % 4 < 2 ? TILE[0] : TILE[1]).set(x0 + x, y0 - 2, x % 4 < 3 ? TILE[1] : TILE[0]);
    if (x > 0 && x < 60) px.set(x0 + x, y0 - 1, STONE[1]);
  }
  for (const s of [-1, 1]) px.rect(m + s * 32 - 1, y0 - 7, 3, 2, TILE[1]);
  for (const s of [-1, 1]) { // a window with a lattice, either side
    const X = m + s * 23 - 3; px.rect(X, y0 + 6, 8, 9, TILE[2]).rect(X + 1, y0 + 7, 6, 7, '#F7E3BE');
    for (let i = 0; i < 7; i++) for (let j = 0; j < 6; j++) if ((i + j) % 3 === 0 || (j - i + 9) % 3 === 0) px.set(X + 1 + j, y0 + 7 + i, TILE[2]);
  }
  const side = r() < 0.5 ? -1 : 1, vine = new Px(66, 34);
  for (let i = 0; i < 40; i++) {
    const x = side < 0 ? i : 64 - i, y = 5 + Math.round(Math.sin(i / 5) * 2);
    px.set(x0 - 1 + x, y0 - 10 + y, BARK[1]).set(x0 - 1 + x, y0 - 9 + y, i % 5 ? BARK[1] : SAGE[1]);
    if (i % 3 === 0) px.set(x0 - 1 + x, y0 - 11 + y, SAGE[1]).set(x0 + x, y0 - 11 + y, SAGE[2]);
  }
  [[1, 15], [7, 19], [13, 14], [18, 20], [24, 13], [29, 16], [35, 11]].forEach(([i, long]) => { // racemes: wide where they hang from, one flower at the tip
    const x = side < 0 ? i : 59 - i, y1 = 8 + (i % 3);
    for (let j = 0; j < long; j++) {
      const hw = Math.max(0, Math.round(2.4 * (1 - j / long) + (j < 2 ? -0.6 : 0)));
      for (let q = -hw; q <= hw; q++) vine.set(x + 2 + q, y1 + j, r() < 0.3 ? LILAC[3] : q > 0 || j > long * 0.7 ? LILAC[1] : LILAC[2]);
    }
  });
  parts.push({ type: 'sway', ...cut(vine, x0 - 1, y0 - 10, line)!, amp: 1, dur: T(3.4 + r()), delay: T(-r() * 3) });
  if (r() < 0.7) lay(front, r() < 0.5 ? lady(r) : gentleman(r), m - 7 + Math.round((r() - 0.5) * 8), top - 16);
}

const CAKE = ['.a.a.', 'aabaa', '.aba.', 'cc.cc'], CAKES = [
  [MAG[3], GOLD[1], MAG[2]], [IVORY[3], ROUGE[1], IVORY[1]], [GOLD[2], ROUGE[1], GOLD[1]], [ROUGE[3], GOLD[1], ROUGE[2]],
  [LILAC[3], GOLD[1], LILAC[2]],
];
/** Cakes made with petals, 44 wide: steamers on one end, the cakes on shelves at the other, an awning of silk. */
function cakes(px: Px, late: Part[], r: Dice, x0: number, look: number): void {
  const [cloth, shade] = look % 2 ? [LILAC[2], LILAC[1]] : [ROUGE[2], ROUGE[1]];
  for (const x of [1, 41]) px.vline(x0 + x, top - 40, 41, WOOD[2]).vline(x0 + x + 1, top - 40, 41, WOOD[1]);
  lay(px, lady(r, { head: 'scarf', body: 'apron' }), x0 + 11, top - 24);
  px.rect(x0, top - 13, 44, 2, WOOD[3]).hline(x0, top - 11, 44, WOOD[1]); // the counter, a cloth before it
  for (let x = 0; x < 42; x++) {
    const k = x % 14;
    px.vline(x0 + 1 + x, top - 10, 9 + (k > 3 && k < 11 ? 1 : 0), k === 13 || k === 0 ? shade : cloth);
    if (k === 7) px.sprite(['.w.', 'wyw', '.w.'], { w: IVORY[3], y: GOLD[1] }, x0 + x, top - 7);
  }
  px.rect(x0 + 25, top - 24, 16, 1, WOOD[2]).rect(x0 + 25, top - 23, 1, 10, WOOD[1]).rect(x0 + 40, top - 23, 1, 10, WOOD[1]); // a shelf on the counter
  let k = Math.floor(r() * 5);
  for (const [X, Y] of [[25, -28], [31, -28], [37, -28], [27, -17], [33, -17]]) { const [a, b, c] = CAKES[k++ % 5]; px.sprite(CAKE, { a, b, c }, x0 + X, top + Y); }
  for (let j = 0; j < 3; j++) {
    px.rect(x0 + 2, top - 17 - j * 4, 11, 4, WOOD[3]).hline(x0 + 2, top - 17 - j * 4, 11, IVORY[2]).hline(x0 + 2, top - 15 - j * 4, 11, WOOD[2]).vline(x0 + 12, top - 17 - j * 4, 4, WOOD[2]);
  } // steamers
  px.rect(x0 + 4, top - 27, 7, 2, WOOD[3]).hline(x0 + 5, top - 28, 5, IVORY[2]).set(x0 + 7, top - 29, WOOD[1]);
  for (let x = -2; x <= 46; x++) {
    const seg = Math.floor((x + 2) / 7) % 2, drop = [0, 1, 2, 2, 2, 1, 0][(x + 2) % 7];
    for (let y = 0; y < 7 + drop; y++) {
      const inn = Math.max(0, 3 - y);
      if (x < -2 + inn || x > 46 - inn) continue;
      px.set(x0 + x, top - 45 + y, y > 6 ? (seg ? GOLD[1] : shade) : seg ? (y > 4 ? IVORY[1] : IVORY[3]) : y > 4 ? shade : cloth);
    }
  }
  px.hline(x0 + 1, top - 46, 42, GOLD[1]);
  smoke(late, x0 + 7, top - 30, { rise: 9, drift: 3, n: 3, dur: 3.6, cols: ['#F4EAEA', '#E6DADF'] });
}

/** A flower seller's barrow, 58 wide with whoever sells them: pots on three steps. */
function barrow(px: Px, front: Px, r: Dice, x0: number): void {
  const order = shuffled(r, [0, 1, 2, 3, 4, 5]);
  px.rect(x0 + 6, top - 31, 28, 1, WOOD[2]).rect(x0 + 3, top - 20, 34, 1, WOOD[2]).rect(x0, top - 9, 40, 3, WOOD[2]).hline(x0, top - 9, 40, WOOD[3]).hline(x0, top - 6, 40, WOOD[0]);
  for (const x of [4, 35]) px.vline(x0 + x, top - 20, 12, WOOD[1]).vline(x0 + x + (x < 9 ? 3 : -3), top - 31, 11, WOOD[1]);
  px.hline(x0 + 38, top - 10, 7, WOOD[2]).set(x0 + 45, top - 11, WOOD[1]).rect(x0 + 37, top - 5, 2, 6, WOOD[1]);
  [0, 1, 2].forEach((i) => pot(px, r, x0 + 7 + i * 10, top - 32, order[i])); [0, 1, 2].forEach((i) => pot(px, r, x0 + 6 + i * 11, top - 21, order[i + 3])); [0, 1, 2, 3].forEach((i) => pot(px, r, x0 + 2 + i * 9, top - 10, order[(i + 1) % 6]));
  px.disc(x0 + 12.5, top - 4.5, 5.6, WOOD[1])
    .disc(x0 + 12.5, top - 4.5, 4.2, IVORY[2]).vline(x0 + 12, top - 9, 9, WOOD[2]).hline(x0 + 8, top - 5, 9, WOOD[2])
    .rect(x0 + 11, top - 6, 3, 3, ROUGE[1]);
  lay(front, gentleman(r, { head: 'straw', body: 'jacket', left: 'fore' }), x0 + 42, top - 16);
}

/** The upper `h` rows of a drawing: the rest is behind something. */
const cropped = (p: Px, h: number): Px => { const o = new Px(p.w, h); for (let y = 0; y < h; y++) for (let x = 0; x < p.w; x++) o.set(x, y, p.get(x, y)); return o; };
const NOTES = [['..nnn', '..n.n', '..n.n', 'nnn.n', 'nn.nn', '...nn'], ['.nn', '.n.', '.n.', 'nn.', 'nn.']];
/** A zither on a low table, a mat under it, 44 wide, and a child who has sat down to listen. */
function zither(px: Px, front: Px, parts: Part[], late: Part[], r: Dice, x0: number): void {
  for (let x = 0; x < 42; x++) for (let y = 0; y < 3; y++) px.set(x0 + 1 + x, G + y, x === 0 || x === 41 || y === 2 ? ROUGE[1] : (x + y) % 6 === 0 ? GOLD[2] : ROUGE[2]);
  parts.push({ type: 'bob', px: cropped(lady(r, { left: 'hold', right: 'hold', head: 'tall', line: folk }), 13), x: x0 + 8, y: top - 20, dur: 2.4, delay: T(-r() * 2) });
  for (const x of [3, 26]) front.vline(x0 + x, top - 5, 6, WOOD[1]).vline(x0 + x + 1, top - 5, 6, WOOD[0]); // the table, a cloth on it
  for (let x = 0; x < 30; x++) front.vline(x0 + x, top - 7, x % 6 === 5 ? 3 : 2 + (x < 6 || x > 23 ? 3 : 0), x < 6 || x > 23 ? (x % 6 > 3 ? LILAC[1] : LILAC[2]) : LILAC[2]);
  front.hline(x0 + 1, top - 10, 28, '#C98A4E')
    .hline(x0, top - 9, 30, '#A9683A').hline(x0 + 2, top - 9, 26, '#D9A06A').hline(x0, top - 8, 30, '#7F4A32').set(x0, top - 10, '#7F4A32')
    .set(x0 + 29, top - 10, '#7F4A32'); // the zither: a bowed top, its bridges
  for (let i = 0; i < 8; i++) front.set(x0 + 4 + i * 3, top - 11 - (i % 2), IVORY[3]).set(x0 + 4 + i * 3, top - 10, IVORY[3]);
  lay(front, kid(guest(r, { a: ROUGE[1] }), { head: 'buns', body: 'robe', face: 'up', line: none }), x0 + 30, top - 13);
  [MAG[1], LILAC[1], ROUGE[1]].forEach((n, i) => late.push({
    type: 'puff', px: one(NOTES[i % 2], { n }), x: x0 + 12 + i * 8, y: top - 22, rise: 20 + i * 4, drift: i % 2 ? -7 : 6, dur: 6, delay: T(-i * 2),
    at: 0.25 + i * 0.22,
  }));
}

/** A little pond and the garden's great stone, 48 wide; two carp, and somebody who may sleep a while longer. */
function pond(px: Px, parts: Part[], late: Part[], r: Dice, x0: number): void {
  const st = new Px(24, 34), nz = noise2(Math.floor(r() * 999) + 5),
    lobes: [number, number, number][] = [[12, 27, 8], [8, 21, 6], [15, 18, 6.5], [11, 11, 5.5], [15, 6, 4.5], [6, 29, 5], [18, 28, 5]];
  for (let y = 0; y < 34; y++) for (let x = 0; x < 24; x++) if (lobes.some(([a, b, c]) => Math.hypot(x - a, y - b) < c + (nz(x / 3, y / 3) - 0.5) * 2)) st.set(x, y, x + y * 0.4 + (nz(x / 2.4, y / 3.6) - 0.5) * 12 < 15
    ? TILE[3]
    : x + y * 0.3 > 24 ? TILE[1] : TILE[2]);
  for (const [a, b, rx, ry] of [
    [12, 21, 2.2, 3], [9, 13, 1.6, 2], [16, 10, 1.4, 1.8], [16, 25, 1.6, 2],
  ]) for (let y = -4; y <= 4; y++) for (let x = -3; x <= 3; x++) if ((x / rx) ** 2 + (y / ry) ** 2 <= 1) st.d[(b + y) * 24 + a + x] = (x / (rx - 0.6)) ** 2 + (y / (ry - 0.6)) ** 2 <= 1
    ? null
    : TILE[1];
  lay(px, st, x0 + 3, top - 32);
  pot(px, r, x0 + 24, top, 1);
  for (let x = 0; x < 46; x++) for (let y = 0; y < 7; y++) { // a rim of stones, the water in it
    const e = ((x - 22.5) / 23) ** 2 + ((y - 3) / 3.7) ** 2; if (e <= 1) px.set(x0 + 1 + x, G + y, e > 0.72
      ? (x % 5 === 4 ? STONE[0] : y < 3 ? STONE[3] : STONE[2])
      : (x + y * 3) % 13 < 3 ? WATER[2] : y < 2 ? WATER[0] : WATER[1]);
  }
  ([[SILK[2], WHITE], [GOLD[1], IVORY[3]]]).forEach(([a, b], i) => parts.push({
    type: 'pace', px: one(['t.aab.', '.aabaa', 't.aa..'], { a, b, t: b }), x: x0 + 10 + i * 15, y: G + 1 + i, dur: T(5 + i * 2 + r()),
    delay: T(-r() * 5),
  }));
  // Lotus is in bed: her month is the sixth
  const BUD = [
    '.......p.......', '......pPp......', '.....pPPPp.....', '....pPPwPPp....', '...pPPwwwPPp...', '..pPPwwwwwPPp..', '..pPPeeeeePPp..',
    '.pPPeeeeeeePPp.', '.pPPesssssePPp.', '.pPPellsllePPp.', '.qPPecsmscePPq.', '.qpPPesssePPpq.', '..qpPPPPPPPpq..', '...qqpppppqq...',
    'gGGGGGGGGGGGGGg', '.ggggggggggggg.',
  ];
  const bud: Record<string, string> = { p: '#EFA6C4', P: '#FBD9E6', q: '#D67FA6', w: WHITE, e: LOCKS[1], s: SKINS[0], l: '#96604A', c: '#F2A08E', m: '#C4545A', g: SAGE[0], G: SAGE[1] };
  parts.push({
    type: 'bob', px: new Px(17, 18).sprite(BUD, bud, 1, 1).outline((c) => (c === bud.p || c === bud.q || c === bud.P ? '#B45C86' : line(c))),
    x: x0 + 31, y: G - 13, dur: 3.2, delay: T(-r() * 3),
  });
  [0, 1, 2].forEach((i) => late.push({
    type: 'puff',
    px: one(i === 1 ? ['zzz', '.z.', 'zzz'] : ['zzzz', '..z.', '.z..', 'zzzz'].flatMap((q, k) => (k === 1 ? ['...z', q] : [q])), { z: LILAC[0] }),
    x: x0 + 43, y: G - 15, rise: 21, drift: 8, dur: 5.4, delay: T(-i * 1.8), at: 0.2 + i * 0.3,
  }));
}

/** A butterfly that stays about the same place. */
function hover(parts: Part[], r: Dice, x: number, y: number, pal: Record<string, string>): void {
  const all = flutter(pal), dur = T(0.7 + r() * 0.5);
  [[0, 1], [1, 0], [2, 2]].forEach(([dx, dy], of) => parts.push({ type: 'frame', px: all[of], x: x + dx, y: y + dy, of, n: 3, dur }));
}
/** A round fan, and somebody after the butterflies with it, 44 wide. */
function chase(parts: Part[], r: Dice, x0: number): void {
  const flip = r() < 0.5, fan = (q: Px) => { q.disc(17.5, 5.5, 3.6, IVORY[3]).set(17, 4, ROUGE[2]).set(16, 5, ROUGE[2]).set(17, 5, MAG[2]).set(18, 6, SAGE[1]).line(15, 8, 14, 9, WOOD[1]); };
  const girl = lady(r, { right: 'reach', head: pick(r, ['flower', 'tall'] as const), beside: 7, extra: fan, line: folk }), g = flip ? flipped(girl) : girl;
  parts.push({ type: 'pace', px: g, x: x0 + (flip ? 17 : 0), y: top - 16, dur: T(3 + r()), delay: T(-r() * 3) });
  const small = kid(guest(r, { a: GOLD[1] }), { head: 'buns', body: 'dress', face: 'laugh', left: 'up', right: 'up', line: folk });
  parts.push({ type: 'hop', px: small, x: x0 + (flip ? 2 : 27), y: top - 13, dur: T(1.8 + r()), delay: T(-r() * 2) });
  const kinds = shuffled(r, WINGS);
  [[flip ? 8 : 22, 28], [flip ? 0 : 31, 20], [flip ? 16 : 14, 35]].forEach(([x, up], i) => hover(parts, r, x0 + x, top - up, kinds[i]));
}

/** Two children with a basket of petals, 31 wide. */
function gather(front: Px, parts: Part[], r: Dice, x0: number): void {
  const dress = () => guest(r, { a: ROUGE[1] }), heads = ['buns', 'bare', 'tails'] as const;
  lay(front, kid(dress(), { head: pick(r, heads), body: 'robe', right: 'fore', line: none }), x0, top - 13);
  parts.push({
    type: 'hop',
    px: kid(dress(), {
      head: pick(r, heads), body: 'dress', face: 'laugh', left: 'up', right: 'up', line: folk,
      over: (p) => { p.set(2, 3, MAG[3]).set(10, 2, IVORY[3]).set(1, 5, ROUGE[2]); },
    }),
    x: x0 + 18, y: top - 13, dur: T(2 + r()), delay: T(-r() * 2),
  });
  front.sprite(['..mrmwm..', '.mwmrmym.', 'bBbBbBbBb', 'BbBbBbBbB', '.bBbBbBb.', '.BbBbBbB.'], { m: MAG[2], r: ROUGE[2], w: IVORY[3], y: GOLD[1], b: WOOD[2], B: WOOD[3] }, x0 + 11, top - 5);
}

/** A young pear tree in white, 36 wide, and somebody tying silk to it. */
function pear(px: Px, front: Px, parts: Part[], r: Dice, x0: number): void {
  const m = x0 + 16, tips: [number, number, number][] = [[-12, 33, 5], [-5, 42, 6], [5, 46, 5], [12, 38, 6], [3, 34, 5], [-13, 25, 4], [14, 28, 4]];
  px.line(m, top, m - 1, top - 16, BARK[1]).line(m + 1, top, m, top - 16, BARK[0]).line(m - 1, top, m - 2, top - 14, BARK[2]);
  for (const [dx, up] of tips) px.line(m, top - 14, m + dx * 0.5, top - up * 0.7, BARK[1]).line(m + dx * 0.5, top - up * 0.7, m + dx, top - up, BARK[1]);
  for (const [dx, up, rad] of tips) for (let i = 0; i < rad * 9; i++) {
    const a = r() * 7, q = Math.sqrt(r()) * rad, x = Math.round(m + dx + Math.cos(a) * q), y = Math.round(top - up + Math.sin(a) * q * 0.8);
    px.rect(x, y, 2, 1, r() < 0.55 ? WHITE : r() < 0.6 ? '#FBEFD9' : GOLD[3]).set(x, y + 1, r() < 0.5 ? '#EFD9C4' : IVORY[3]);
    if (r() < 0.12) px.set(x, y, ROUGE[2]);
  }
  const p = new Px(40, 60); for (const [i, [dx, up]] of [[-9, 26], [2, 31], [11, 24]].entries()) slip(p, 20 + dx, 58 - up, 10, i);
  parts.push({ type: 'sway', ...cut(p, m - 20, top - 58)!, amp: 1, dur: T(2.6 + r()), delay: T(-r() * 3) });
  lay(front, lady(r, { right: 'high', left: 'high', face: 'up' }), m + 4, top - 16);
}
/** Two out for a walk under one parasol, 24 wide. */
function stroll(front: Px, r: Dice, x0: number): void {
  lay(front, lady(r), x0 - 1, top - 16); lay(front, r() < 0.5 ? gentleman(r) : lady(r), x0 + 9, top - 16);
  parasol(front, r, x0 + 11, top - 26, 13);
}

/* ---------------------------------------------------- the flowers, as guests */
/** A flower as a girl: its blossom for a hat, its own colours. h H y the blossom, light, shade and heart; g a leaf. */
const SPIRITS = {
  plum: {
    hat: ['....hh.hh....', '...hhHhHhh...', '..hhHyyyHhh..', '..hHyyYyyHh..', '...hhHyHhh...', '...hhh.hhh...'],
    pal: { h: '#D4476C', H: '#F08AA2', y: GOLD[3], Y: GOLD[1], g: BARK[1] }, dress: ['#D4476C', '#AE3458', WHITE, '#F3A3B5', '#DE7590'],
  },
  peach: {
    hat: ['.....h.h.....', '..hhhHhHhhh..', '.hHHHhyhHHHh.', '..hHHyYyHHh..', '.hHHHhyhHHHh.', '..hhh.g.hhh..'],
    pal: { h: '#EE9AA0', H: '#FBD0CC', y: ROUGE[1], Y: GOLD[2], g: SAGE[1] }, dress: ['#F9C3BF', '#EE9AA0', SAGE[1], '#FDE3DC', '#F2B5B0'],
  },
  pomegranate: {
    hat: ['..h..h.h..h..', '..hHhHhHhHh..', '.hHhHyHyHhHh.', '..hhHhHhHhh..', '...hhhhhhh...', '....DDDDD....'],
    pal: { h: '#DE5130', H: '#F5875A', y: GOLD[2], Y: GOLD[1], g: SAGE[1], D: '#A93A28' },
    dress: ['#EC6A3E', '#C94A2A', GOLD[2], '#F39A62', '#DE7440'],
  },
} satisfies Record<string, { hat: string[]; pal: Record<string, string>; dress: Outfit }>;
function spirit(r: Dice, kind: keyof typeof SPIRITS, look: Partial<Look> = {}): Px {
  const { hat, pal, dress } = SPIRITS[kind];
  return person(who(r, dress, { s: SKINS[0], c: '#F2A08E', e: pick(r, LOCKS), b: SAGE[0] }), {
    head: 'bare', body: 'skirt', line: (c) => ((Object.values(pal) as string[]).includes(c) ? soft(c) : folk(c)), ...look,
    extra: (p) => { p.sprite(hat, pal, 1, 0); look.extra?.(p); },
  });
}
/** Two or more drawings, over and over. */
const loop = (parts: Part[], list: Px[], x: number, y: number, dur: number): void => list.forEach((px, of) => parts.push({ type: 'frame', px, x, y, of, n: list.length, dur }));

/** What is left of the party that Aunt Wind was asked to, 40 wide: her cup on its side, and Pomegranate, who had a clean skirt. */
function spilt(front: Px, parts: Part[], r: Dice, x0: number, flip: boolean): void {
  const p = new Px(40, 26), y = 24, WINE = ['#A8466A', '#CC7C97'];
  p.rect(1, y - 7, 21, 2, WOOD[3]).hline(1, y - 6, 21, WOOD[2]).rect(3, y - 5, 2, 6, WOOD[2]).rect(18, y - 5, 2, 6, WOOD[2]); // a low table
  p.sprite(['..aa..', '..bb..', '.aabb.', 'aaabbb', 'arrrrb', 'aaabbb', '.abbb.'], { a: LILAC[3], b: LILAC[2], r: ROUGE[2] }, 3, y - 14)
    .sprite(['.aab', 'aacb', '.aab'], { a: IVORY[3], b: IVORY[1], c: WINE[0] }, 14, y - 10); // the jar, the cup
  p.hline(11, y - 8, 4, WINE[0]).hline(9, y - 7, 5, WINE[1]).vline(10, y - 6, 4, WINE[0]).vline(12, y - 6, 2, WINE[1]).hline(8, y, 7, WINE[1]).hline(9, y + 1, 4, WINE[0]);
  lay(front, flip ? flipped(p.outline(line)) : p.outline(line), x0, top - y);
  const stained = (q: Px) => { q.set(8, 13, WINE[0]).rect(8, 14, 3, 2, WINE[0]).set(7, 14, WINE[1]).set(10, 13, WINE[1]).set(9, 15, WINE[1]); };
  const list = [spirit(r, 'pomegranate', { right: 'hip', left: 'high', face: 'up', extra: stained }), spirit(r, 'pomegranate', { right: 'hip', left: 'wave', face: 'up', extra: stained })];
  loop(parts, list.map((q) => (flip ? flipped(q) : q)), flip ? x0 + 1 : x0 + 24, top - 16, 0.9);
}
/** Cui Xuanwei, who was asked for a favour, 38 wide: he plants a red banner with sun, moon and five stars, and behind it nothing falls. */
function banner(back: Px, front: Px, parts: Part[], r: Dice, x0: number, flip: boolean): void {
  const at = (dx: number) => (flip ? x0 + 37 - dx : x0 + dx), X = at(21), high = 58;
  back.vline(X, top - high, high + 1, WOOD[2])
    .vline(X + 1, top - high, high + 1, WOOD[1]).rect(X - 1, top - high - 2, 4, 2, GOLD[1]).set(X, top - high - 3, GOLD[2])
    .set(X + 1, top - high - 3, GOLD[2]).hline(flip ? X - 13 : X + 2, top - high + 2, 13, WOOD[1]);
  const p = new Px(20, 46), g: Record<string, string> = { y: GOLD[2], Y: GOLD[3] };
  for (let y = 0; y < 36; y++) {
    const X0 = 3 + Math.round(Math.sin(y / 7) * 1.3), tail = y > 31 ? y - 31 : 0;
    for (let i = 0; i < 11; i++) if (!tail || Math.abs(i - 5) >= tail) p.set(X0 + i, y + 1, i === 0 || i === 10 ? GOLD[1] : (i + y) % 11 === 3 ? SILK[2] : i > 7 ? SILK[0] : SILK[1]);
  }
  p.sprite(['.yy.', 'yYYy', 'yYYy', '.yy.'], g, 7, 4)
    .sprite(['.yy', 'yy.', 'yy.', '.yy'], g, 7, 12); for (const [x, y] of [[6, 20], [10, 21], [8, 24], [6, 27], [10, 28]]) p.set(x, y, g.y).set(x + 1, y, g.Y); // sun, moon, stars
  parts.push({ type: 'sway', ...cut(p, flip ? X - 15 : X, top - high + 2, line)!, amp: 1, dur: T(2.8 + r()), delay: T(-r() * 3) });
  for (const [dx, w] of [[18, 8], [20, 4]]) back.hline(at(dx) - (flip ? w - 1 : 0), top - (dx > 18 ? 2 : 1), w, WOOD[1])
    .hline(at(dx) - (flip ? w - 1 : 0), top - (dx > 18 ? 1 : 0), w, WOOD[0]); // earth heaped round its foot
  const old = person(guest(r, {
    e: '#CFC6CF', h: BARK[1], H: BARK[0], j: SAGE[2], J: SAGE[1], t: IVORY[3], p: SAGE[2], P: SAGE[1], s: SKINS[0],
  }), { head: 'scholar', body: 'robe', right: 'reach', left: 'fore', beside: 3, line: none, extra: (q) => { q.set(7, 10, '#E9E2E6').set(6, 10, '#E9E2E6').set(7, 11, '#E9E2E6'); } });
  lay(front, flip ? flipped(old) : old, flip ? x0 + 37 - 4 - old.w + 1 : x0 + 5, top - 16);
  [2, 4].forEach((k, i) => { const [rows, pal] = POSIES[k]; front.sprite(rows, pal, at(i ? 30 : 0) - (flip ? 6 : 0), top + 1 - rows.length); });
}
/** Plum has come out in the first month, as she must, and warms her hands, 32 wide: there is snow yet. */
function shivers(front: Px, parts: Part[], late: Part[], r: Dice, x0: number): void {
  const flip = r() < 0.5, p = new Px(32, 20), y = 18, c: Record<string, string> = { b: GOLD[0], B: GOLD[1], r: '#E2583A', o: '#F6A04E', y: GOLD[3] };
  for (let i = 0; i < 30; i++) { const h = Math.round(1.4 + 1.8 * Math.sin((i / 29) * Math.PI) ** 0.6); p.vline(i + 1, y - h + 1, h + 1, i % 7 < 2 ? '#D3E0EF' : '#EDF3FA'); }
  p.sprite(['..o.y....', '.royroro.', 'BBBBBBBBb', '.BBbBbbb.', '..Bbbbb..', '..b...b..'], c, 20, y - 7); // a brazier
  lay(front, flip
    ? flipped(p.outline((q) => (q === '#D3E0EF' || q === '#EDF3FA' ? '#A9BEDA' : line(q))))
    : p.outline((q) => (q === '#D3E0EF' || q === '#EDF3FA' ? '#A9BEDA' : line(q))), x0, top - y);
  const muffled = (q: Px) => {
    q.hline(4, 10, 7, WHITE).hline(4, 11, 6, '#D3E0EF').vline(4, 11, 3, WHITE).set(3, 0, WHITE).set(4, 0, WHITE).set(9, 0, WHITE).set(10, 0, WHITE).hline(5, 1, 2, WHITE);
  };
  const her = spirit(r, 'plum', { left: 'fore', right: 'fore', face: 'laugh', extra: muffled }),
    stands = [0, 1, 0, 1, 0, 0].map((dx) => { const q = new Px(17, 18); lay(q, her, dx, 0); return flip ? flipped(q) : q; });
  loop(parts, stands, x0 + (flip ? 11 : 4), top - 17, 0.9);
  smoke(late, x0 + (flip ? 7 : 24), top - 8, { rise: 10, drift: 3, n: 2, dur: 3.4, cols: ['#F4EAEA', '#E6DADF'] });
}
/** Peach is late for her own birthday, 52 wide: the cake is on the table, one of the guests has been there for some time. */
function birthday(front: Px, parts: Part[], r: Dice, x0: number): void {
  const flip = r() < 0.5, p = new Px(34, 36), y = 34, { pal } = SPIRITS.peach,
    w: Record<string, string> = { ...pal, m: MAG[2], M: MAG[4], w: IVORY[3], r: ROUGE[2], a: APRICOT[1], A: APRICOT[2], i: IVORY[1] };
  for (let x = 0; x < 29; x++) p.vline(2 + x, y - 9, 6 + [0, 1, 2, 2, 1, 0][x % 6], x % 6 === 5 ? LILAC[1] : LILAC[2]); p.hline(1, y - 10, 31, WOOD[3])
    .hline(1, y - 9, 31, WOOD[2]).rect(4, y - 2, 2, 3, WOOD[1]).rect(27, y - 2, 2, 3, WOOD[1]);
  p.sprite(['..hh.hh..', '.hHHhHHh.', '..hHyHh..', '.hHyYyHh.', '..hhyhh..', '...h.h...'], w, 12, y - 27); // one great blossom on top
  p.sprite([
    '....wwwwwwwww....', '...wwwwwwwwwww...', '...ArAArAArAAa...', '...rwrwrwrwrwr...', '..wwwwwwwwwwwww..', '.wwwwwwwwwwwwwww.', '.AmAAmAAmAAmAAma.',
    '.mMmmMmmMmmMmmMm.', '.AmAAmAAmAAmAAma.', '.aaaaaaaaaaaaaaa.', 'iiiiiiiiiiiiiiiii',
  ], w, 8, y - 21);
  lay(front, p.outline((q) => ((Object.values(pal) as string[]).includes(q) ? soft(q) : line(q))), x0 + (flip ? 18 : 0), top - y);
  const bored = kid(guest(r, { a: ROUGE[1] }), { head: 'buns', body: 'robe', face: 'up', line: none });
  lay(front, bored, x0 + (flip ? 41 : -2), top - 12);
  const her = spirit(r, 'peach', { left: 'out', right: 'high', face: 'laugh' });
  parts.push({ type: 'pace', px: flip ? her : flipped(her), x: x0 + (flip ? 1 : 36), y: top - 16, dur: 1.6, delay: T(-r()) });
}

/* --------------------------------------------------------------- the garden */
type Act = 'gate' | 'cakes' | 'barrow' | 'zither' | 'pond' | 'chase' | 'gather' | 'pear' | 'stroll' | 'banner' | 'shivers' | 'birthday';
/** How much of the garden each takes. */
const ROOM: Record<Act, number> = { gate: 68, cakes: 52, barrow: 60, zither: 48, pond: 54, chase: 46, gather: 36, pear: 40, stroll: 30, banner: 44, shivers: 36, birthday: 56 };
const STORY: Act[] = ['pond', 'birthday', 'shivers'], SHOWPIECES: Act[] = ['gate', 'cakes', 'barrow', 'zither'], OTHERS: Act[] = ['chase', 'stroll', 'gather', 'pear'];
/** What fills a wide garden, again and again. */
const FILL: Act[] = ['stroll', 'pear', 'chase', 'gather', 'gate', 'cakes', 'stroll', 'zither', 'barrow'];

function flowerStrip(w: number, seed: number): Strip {
  const r = rng(seed), back = new Px(w, GARDEN_H), mid = new Px(w, GARDEN_H), front = new Px(w, GARDEN_H);
  const parts: Part[] = [], late: Part[] = [], tree: Part[] = [];
  // ---- the magnolia, and beside it, on the side with more room, where Clawd works: both whole on the narrowest strip
  let cx = clampI(w * (0.24 + r() * 0.52), REACH, w - 1 - REACH);
  const roomy = [w - 1 - cx >= STAGE, cx >= STAGE], coin = r() < 0.5, windy = w >= REACH + AUNT + STAGE + 2;
  const d: 1 | -1 = roomy[0] && roomy[1] ? (coin ? 1 : -1) : roomy[0] ? 1 : roomy[1] ? -1 : coin ? 1 : -1;
  if (windy) cx = d > 0 ? clampI(cx, REACH + AUNT, w - 1 - STAGE) : clampI(cx, STAGE, w - 1 - REACH - AUNT); // and the wind has a side to come from
  else if (!roomy[0] && !roomy[1]) cx = d > 0 ? clampI(REACH + r() * 8, REACH, w - 1 - STAGE) : clampI(w - 1 - REACH - r() * 8, STAGE, w - 1 - REACH);
  magnolia(mid, tree, r, cx, d);
  const { pieces, clock } = tying(mid, cx + d * STEPS, d, top - 23, WINGS[0]), far = REACH + (windy ? AUNT : 0);
  const [x0, x1] = d > 0 ? [cx - far, cx + STAGE] : [cx - STAGE, cx + far];

  // ---- who is where: every act has a stretch of the garden to itself, in a different order each time
  const sides = [{ a: 1, b: x0, acts: [] as Act[] }, { a: x1, b: w - 1, acts: [] as Act[] }], lee = sides[d > 0 ? 0 : 1];
  const free = (s: (typeof sides)[number]) => s.b - s.a - s.acts.reduce((n, a) => n + ROOM[a], 0);
  const settle = (what: Act): boolean => { const [side] = sides.filter((s) => free(s) >= ROOM[what]).sort((p, q) => free(q) - free(p)); side?.acts.push(what); return side !== undefined; };
  const planted = free(lee) >= ROOM.banner; // next to the guest it is meant for
  if (planted) { if (d > 0) lee.b -= ROOM.banner; else lee.a += ROOM.banner; }
  const tale = shuffled(r, STORY), main = shuffled(r, SHOWPIECES), rest = shuffled(r, OTHERS);
  [tale[0], main[0], tale[1], rest[0], tale[2], main[1], rest[1], main[2], rest[2], main[3], rest[3]].forEach(settle);
  while (shuffled(r, FILL).filter(settle).length > 0); // then whatever fits, round after round
  const placed: [Act, number][] = [];
  for (const { a, b, acts } of sides) {
    const twins = (l: Act[]) => l.filter((k, i) => k === l[i + 1] || k === l[i + 2]).length;
    const order = Array.from({ length: 60 }, () => shuffled(r, acts)).sort((p, q) => twins(p) - twins(q))[0], xs = spread(r, order.map((k) => ROOM[k]), a, b, 0.3);
    order.forEach((k, i) => placed.push([k, xs[i]]));
    if (!acts.length && b - a >= 14) {
      const small = b - a < 17 || r() < 0.4;
      lay(front, small
        ? kid(guest(r, { a: ROUGE[1] }), { head: 'buns', body: 'robe', line: none })
        : lady(r, { face: 'up' }), Math.round((a + b) / 2) - (small ? 6 : 7), top - (small ? 13 : 16));
    }
  }
  for (const [what, x] of placed) {
    if (what === 'gate') gate(mid, front, parts, r, x + 4);
    else if (what === 'cakes') cakes(mid, late, r, x + 4, placed.filter(([k, X]) => k === 'cakes' && X < x).length);
    else if (what === 'barrow') barrow(mid, front, r, x + 2);
    else if (what === 'zither') zither(mid, front, parts, late, r, x + 2);
    else if (what === 'pond') pond(mid, parts, late, r, x + 2);
    else if (what === 'chase') chase(parts, r, x + 1);
    else if (what === 'gather') gather(front, parts, r, x + 3);
    else if (what === 'pear') pear(mid, front, parts, r, x + 2);
    else if (what === 'stroll') stroll(front, r, x + 4);
    else if (what === 'shivers') shivers(front, parts, late, r, x + 2);
    else if (what === 'birthday') birthday(front, parts, r, x + 2);
  }
  if (planted) banner(back, front, parts, r, d > 0 ? x0 - ROOM.banner + 4 : x1 + 2, d < 0);
  if (windy) spilt(front, parts, r, d > 0 ? cx - far + 1 : cx + REACH + 2, d < 0);
  // ---- beds of flowers wherever nothing is
  for (let x = 4 + Math.floor(r() * 12); x < w - 16; x += 24 + Math.floor(r() * 30)) if (Math.abs(x + 8 - (cx + d * 30)) > 36
    && (!windy || Math.abs(x + 8 - (cx - d * (REACH + 22))) > 24)) bed(back, r, x, 2 + Math.floor(r() * 2));

  // ---- the paving, with what has blown together on it
  for (let x = 0; x < w; x++) for (let y = 0; y < 9; y++) {
    if (mid.get(x, G + y)) continue;
    const row = y < 1 ? 0 : y < 4 ? 1 : 2,
      joint = y === 4 || (row === 1 ? (x + (seed % 9)) % 19 === 0 : row === 2 ? (x + 9 + (seed % 9)) % 23 === 0 : false),
      sun = (x + 400 - y * 3) % 58 < 21;
    mid.set(x, G + y, y === 0 ? (sun ? SUNNY[0] : STONE[3]) : y === 8 ? STONE[0] : joint ? STONE[1] : sun ? SUNNY[1] : (x * 7 + y * 13) % 29 < 3 ? STONE[1] : STONE[2]);
  }
  const paved = new Set([...STONE, ...SUNNY]);
  back.outline(line);
  for (const layer of [mid, front]) layer.outline(line, { only: (c) => !paved.has(c) });
  for (const layer of [mid, front]) for (let y = 0; y < GARDEN_H; y++) for (let x = 0; x < w; x++) back.set(x, y, layer.get(x, y));
  const drift = noise2(seed + 41);
  for (let i = 0; i < w * 1.1; i++) {
    const x = Math.floor(r() * w), y = G + Math.floor(r() * r() * 9);
    if (drift(x / 13, 0.4) < 0.36 || !paved.has(back.get(x, y) ?? '')) continue;
    const [a, b] = pick(r, PETALS);
    back.set(x, y, a);
    if (r() < 0.6) back.set(x + 1, y, b);
  }

  const box = boxOf(w, GARDEN_H, cx - REACH, 0, cx + REACH, top + 1);
  return { px: back, landmark: cx, box, parts: [...parts, ...tree, ...late, ...(windy ? [aunt(cx, d, clock)] : []), ...winds(cx, d, clock), ...flora(cx, d, clock), ...pieces] };
}

/* ------------------------------------------------------------ the far garden */
const MISTY = {
  roof: ['#CFC3DF', '#B9ABD0', '#A99AC4'], wall: ['#FBEFE0', '#F0DDCB'], post: '#D9AFC0',
  trees: [['#F9DDE9', '#F0C5DA', '#E3AECB'], ['#FCEBDA', '#F6DABF', '#EBC6A5'], ['#EADDF2', '#D9C8E7', '#C7B3DA'], ['#FBF0CF', '#F3E0AC', '#E8CF8E']],
};
/** A pavilion with its eaves turned up, `wd` wide at the roof, one or two roofs high. */
function pavilion(px: Px, cx: number, base: number, wd: number, tiers: number): void {
  let y = base;
  for (let t = 0; t < tiers; t++) {
    const half = Math.round((wd / 2) * (1 - t * 0.28)), wallH = t ? 5 : 9, last = t === tiers - 1, rh = last ? 8 : 5;
    for (let i = 0; i < wallH; i++) for (let x = -half + 4; x <= half - 4; x++) px.set(cx + x, y - i, (x + half) % 5 === 4 || Math.abs(x) === half - 4
      ? MISTY.post
      : i > wallH - 3 || (i < 3 && !t) ? MISTY.wall[1] : t ? MISTY.wall[0] : '#FFF9EE');
    y -= wallH;
    for (let i = 0; i < rh; i++) {
      const hw = Math.round(last ? half * (1 - i / rh) ** 1.5 : half * (0.62 + 0.35 * (1 - i / rh) ** 1.5)) + (i === 0 ? 1 : 0);
      for (let x = -hw; x <= hw; x++) px.set(cx + x, y - i, i === 0 ? MISTY.roof[2] : x < -hw * 0.2 ? MISTY.roof[0] : MISTY.roof[1]);
    }
    for (const s of [-1, 1]) px.set(cx + s * (half + 1), y - 1, MISTY.roof[2]).set(cx + s * (half + 2), y - 2, MISTY.roof[2]).set(cx + s * (half + 3), y - 3, MISTY.roof[2]);
    y -= rh;
  }
  px.vline(cx, y - 2, 3, MISTY.roof[2]).set(cx, y - 3, '#EBCB7E');
}
/** Blossom that hangs together like a cloud, on a stem or two. */
function farTree(px: Px, r: Dice, x: number, base: number, size: number, [li, m, dk]: string[]): void {
  const mid = base - size * 1.2;
  for (let i = 0; i < size; i++) px.set(x + (i > size * 0.5 ? 1 : 0), base - i, '#CDB3BA');
  for (let q = 0; q < 6; q++) {
    const a = (q / 6) * 6.28 + r(), ex = Math.cos(a) * size * 0.62, ey = Math.sin(a) * size * 0.3, rad = size * (0.3 + r() * 0.16);
    px.ellipse(x + ex, mid + ey, rad * 1.25, rad * 0.85, (X, Y) => (Y < mid + ey - rad * 0.2 && X < x + ex + rad * 0.5 ? li : Y > mid + ey + rad * 0.35 ? dk : m));
  }
  for (let i = 0; i < size * 1.6; i++) {
    const X = Math.round(x + (r() - 0.5) * size * 2.2), Y = Math.round(mid + (r() - 0.5) * size * 1.1);
    if (px.get(X, Y) === m) px.set(X, Y, r() < 0.6 ? li : dk);
  }
}
function flowerBack(w: number, seed: number): Px {
  const h = BACKDROP_H, r = rng(seed * 19 + 7), px = new Px(w, h);
  const far = hillLine(w, r, { base: 146, amp: 12, wave: 90, rough: 1.5 }), near = hillLine(w, r, { base: 124, amp: 7, wave: 64, rough: 1.5 }),
    lawn = hillLine(w, r, { base: 104, amp: 4, wave: 80 });
  const line0 = (tops: number[], x: number) => h - tops[clampI(x, 0, w - 1)], sun = clampI(w * (0.15 + r() * 0.7), 24, w - 24);
  px.disc(sun + 0.5, h - 158.5, 15, '#FBE7B4').disc(sun + 0.5, h - 158.5, 12.5, '#FDF1CF');
  const fill = (tops: number[], [a, b, c]: string[]) => {
    for (let x = 0; x < w; x++) for (let y = h - tops[x]; y < h; y++) { const dd = y - (h - tops[x]); px.set(x, y, dd === 0 ? c : (dd >> 2) % 5 === 4 && (x + dd * 2) % 17 < 9 ? b : a); }
  };
  const wood = (tops: number[], from: number, gap: [number, number], size: [number, number], sunk: number, skip: (x: number) => boolean = () => false) => {
    for (let x = from; x < w; x += gap[0] + r() * gap[1]) {
      const X = Math.round(x);
      if (!skip(X)) farTree(px, r, X, line0(tops, X) + sunk, size[0] + Math.floor(r() * size[1]), pick(r, MISTY.trees));
    }
  };
  fill(far, ['#EEE4F3', '#E7DAEE', '#D8C8E4']);
  wood(far, 6 + r() * 16, [15, 26], [5, 3], 2);
  fill(near, ['#FAEDE2', '#F6E3D6', '#EBCFC6']);
  const stops: { x: number; wd: number; t: number }[] = [];
  for (let x = 20 + r() * 40; x < w - 12; x += 88 + r() * 60) stops.push({ x: Math.round(x), wd: 21 + Math.floor(r() * 4) * 2, t: r() < 0.45 ? 2 : 1 });
  for (let i = 1; i < stops.length; i++) if (r() < 0.7) for (let x = stops[i - 1].x + 8; x < stops[i].x - 8; x++) { // a covered walk from one to the next
    const y = line0(near, x) + 2; px.vline(x, y - 9, 2, x % 3 ? MISTY.roof[0] : MISTY.roof[1])
      .set(x, y - 7, MISTY.roof[2]); if (x % 7 < 1) px.vline(x, y - 6, 7, MISTY.post); else px.set(x, y - 2, MISTY.post);
  }
  for (const s of stops) {
    const y = line0(near, s.x) + 3;
    px.hline(s.x - (s.wd >> 1), y, s.wd, MISTY.wall[1]).hline(s.x - (s.wd >> 1) - 1, y + 1, s.wd + 2, '#E3CDBF');
    pavilion(px, s.x, y - 1, s.wd, s.t);
  }
  wood(near, r() * 14, [17, 24], [8, 5], 4, (X) => stops.some((s) => Math.abs(s.x - X) < s.wd / 2 + 6));
  fill(lawn, ['#FDF6EA', '#FAEEDD', '#F2DFC8']);
  wood(lawn, 10 + r() * 20, [34, 44], [11, 4], 4);
  mist(px, { from: 104, to: 58, seed });
  return px;
}

/* --------------------------------------------------- particles and creature */
const particles: ParticleSet = {
  speed: [20, 36],
  items: [
    [26, (r) => { const [a, b] = pick(r, PETALS.slice(0, 3)); return one(pick(r, [['.ab', 'aab', '.a.'], ['ab.', 'aab'], ['.a', 'ab', 'a.']]), { a, b }); }, 'fall'],
    [16, () => one(['.ww', 'wwp', 'wp.'], { w: '#F1DCC6', p: '#E8AEC4' }), 'fall'],
    [14, (r) => { const [a, b] = pick(r, PETALS); return one(['ab'], { a, b }); }, 'fall'],
    [12, () => one(['.a.', 'aba', '.a.'], { a: '#F0D48A', b: '#DDB04E' }), 'twinkle'],
    [9, (r) => one(pick(r, [['aa.aa', 'abkba', '.aka.'], ['a...a', 'abkba', '.bkb.', '..k..']]), pick(r, WINGS)), 'still'],
  ],
};
/** A snail with a garden on its shell. */
const SNAIL = [
  '......w.w.......', '.....wywyw......', '..rr.mwmwl......', '.rRRrmmyl.......', '..rrsSSSSs......', '...sSssssSs.bb..', '..sSsSSSssSbbbb.', '..sSsSsSssSbbkb.', '..sSssSSssSbbbc.', '...sSssssSbbbb..', '.BbbsSSSSbbbb...', 'BbbbbbbbbbbB....',
];
const critter: Critter = {
  px: new Px(18, 14).sprite(SNAIL, {
    w: IVORY[3], y: GOLD[1], r: ROUGE[2], R: ROUGE[1], m: MAG[2], l: SAGE[1], s: LILAC[1], S: LILAC[2], b: '#F3C9A9', B: '#DDA585', k: '#2B2F3A',
    c: '#F2A08E',
  }, 1, 1)
    .outline((c) => (c === '#F3C9A9' || c === '#DDA585' ? '#A8694F' : c === LILAC[1] || c === LILAC[2] ? '#5B4A82' : line(c)))
    .vline(13, 3, 3, '#A8694F').vline(16, 3, 4, '#A8694F').set(12, 2, '#7A4634').set(17, 2, '#7A4634').set(13, 2, '#A8694F')
    .set(16, 2, '#A8694F'),
  faces: 1,
};

export const art: SkinArt = { stripH: GARDEN_H, strip: flowerStrip, backdrop: flowerBack, particles, critter };
