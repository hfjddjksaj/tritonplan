// The Flower Festival (huazhao), the birthday of all flowers: an old garden late on a golden afternoon. Red silk is tied to
// the boughs of a magnolia, for luck; cakes are made of petals, flowers sold from a barrow, butterflies chased with a round
// fan, a zither played on a mat. Clawd has the lowest bough to see to. Far off, pavilions among trees in blossom.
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
  [1, 1, [[13, 38], [24, 43], [30, 51]]], [1, 1, [[18, 50], [26, 58], [28, 65]]], [1, 1, [[-17, 27], [-20, 33], [-19, 38]]], [1, 1, [[24, 43], [33, 42], [35, 46]]],
];
/** Where flowers stand: [across, up, which]. */
const FLOWERS: [number, number, number][] = [
  [2, 78, 0], [-17, 70, 0], [17, 69, 0], [-7, 67, 1], [11, 63, 0], [28, 65, 1], [-5, 74, 3], [-26, 53, 0], [30, 51, 0], [-31, 44, 3], [-29, 36, 0], [35, 46, 2], [33, 28, 1], [-19, 38, 1],
  [-13, 57, 2], [19, 55, 2], [-20, 45, 2], [1, 60, 2], [-9, 38, 3], [6, 49, 3], [14, 40, 1], [-23, 28, 3], [10, 22, 3], [23, 56, 3], [-14, 50, 3], [2, 44, 2], [-10, 25, 2], [20, 25, 3], [-6, 33, 3], [7, 30, 3], [-11, 44, 3], [4, 70, 3], [18, 48, 3], [-3, 52, 3],
];
/** Where red silk hangs: [across, up, how long]. The bough on Clawd's side keeps a place free. */
const SLIPS: [number, number, number][] = [
  [-25, 45, 12], [-11, 42, 14], [7, 50, 12], [22, 42, 13], [-20, 26, 12], [-8, 32, 10], [31, 42, 11], [-14, 57, 10], [18, 54, 9], [2, 37, 11],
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
    const rows = BLOOMS[kind], b = one(rows, TINTS[hues[i % hues.length]]), f = new Px(b.w + 2, b.h + 1);
    lay(f, r() < 0.5 ? b : flipped(b), 1, 1); f.outline((c) => (c === BARK[1]
      ? ''
      : c === GOLD[3] || c === IVORY[2] || c === WHITE ? '#D3A3B4' : c === ROUGE[3] || c === ROUGE[2] ? ROUGE[1] : c === MAG[4] || c === MAG[3] || c === MAG[2] ? MAG[1] : line(c)));
    lay(px, f, cx + d * dx - (f.w >> 1), top - up - rows.length);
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
/** What Clawd needs beside the foot of the tree: steps under the low bough, and room to walk. */
const STAGE = 62, STEPS = 16;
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
/**
 * Clawd ties red silk to the bough. The round begins with the bow it has just made, and a bow of its own to go with it. The
 * wind takes the ribbon; Clawd goes after it, and on the way back the wind winds it up in it, with the bow on its head.
 * A butterfly takes that for a flower. Clawd does not dare to breathe. Then it unwinds itself, climbs back up, and ties
 * it again, properly. Three pieces that keep time with each other: crab, ribbon, butterfly. Written for a tree on the
 * left of it; with `d` -1 everything is the other way round.
 */
function tying(px: Px, sx: number, d: 1 | -1, branch: number, wings: Record<string, string>): Part[] {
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
  at('gust', 420);
  for (const n of ['w1', 'w1b', 'w1', 'w1b', 'w2', 'w2b', 'w2', 'w2b'] as Name[]) at(n, 105);
  at('allLow', 260); at('all', 420); at('allLeft', 330); at('allRight', 330); at('allBlink', 130);
  for (let i = 0; i < 2; i++) { X += i ? 1 : -1; at('allAir', 110, 2); at('allLow', 130); }
  at('all', 520); at('allLow', 420);
  // ---- a flower!
  const head: Spot = [X, foot - 5 - 5 - 7]; // where a butterfly sits on the bow
  const flit = (from: number, a: Spot, b: Spot, n: number, ms: number): number => {
    for (let i = 0; i < n; i++) {
      const k = i / n;
      fly.push([from + i * ms, Math.round(a[0] + (b[0] - a[0]) * k + Math.sin(i * 1.3) * 2), Math.round(a[1] + (b[1] - a[1]) * k + Math.cos(i * 1.7) * 2.5), [0, 1, 2, 1][i % 4]]);
    }
    return from + n * ms;
  };
  const comes = s.now() - 1900, lands = flit(comes, [X + 16, top - 44], head, 24, 85);
  at('allRight', Math.max(200, lands - s.now())); at('allLow', 240);
  const off = lands + 6200;
  for (let t = lands, k = 0; t < off; t += k % 5 === 4 ? 900 : 260, k++) fly.push([t, head[0], head[1], [0, 1, 2, 1, 0][k % 5]]);
  at('allLow', 1200); at('allShut', 130); at('allLow', 1000); at('allLowL', 700); at('allShut', 420); at('allLow', 900); at('allShut', 130); at('allLow', off - s.now());
  const away = flit(off, head, [X - 26, top - 62], 26, 85); fly.push([away, X - 26, top - 62, 3]);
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

  const crab = s.part(), blank = new Px(23, 17);
  const ribbons = RIBBON.map((rows) => { const p = new Px(23, 17).sprite(rows, RED, 1, 1); return (d > 0 ? p : flipped(p)).outline(line); });
  fly.push([0, head[0], head[1], 3]);
  return [act([...ribbons, blank], inOrder(silk), crab.dur), act([...flutter(wings), new Px(9, 8)], inOrder(fly.map(([t, x, y, n]): Beat => [t, side(x) - 4, y, n])), crab.dur), crab];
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
/** An old apricot in a tray, on a stand, 24 wide: pads of blossom on a bent trunk. */
function bonsai(px: Px, r: Dice, x: number): void {
  const [li, m, dk] = pick(r, [[GOLD[3], GOLD[2], GOLD[1]], [WHITE, ROUGE[3], ROUGE[2]], [IVORY[3], APRICOT[2], APRICOT[1]]]), flip = r() < 0.5,
    X = (dx: number) => x + (flip ? 23 - dx : dx);
  px.rect(x + 4, top - 11, 16, 2, WOOD[2]).hline(x + 4, top - 11, 16, WOOD[3]).hline(x + 6, top - 8, 12, WOOD[1]); // the stand
  for (const dx of [5, 17]) px.vline(x + dx, top - 9, 10, WOOD[2]).vline(x + dx + 1, top - 9, 10, WOOD[1]);
  px.rect(x + 5, top - 15, 14, 3, LILAC[2]).hline(x + 4, top - 15, 16, LILAC[3]).hline(x + 6, top - 12, 12, LILAC[1]).hline(x + 7, top - 16, 10, SAGE[1]);
  ([[11, 16], [12, 19], [9, 23], [13, 28], [11, 32]] as Spot[]).forEach(([dx, up], i, l) => {
    if (i) px.line(X(l[i - 1][0]), top - l[i - 1][1], X(dx), top - up, BARK[1]).line(X(l[i - 1][0]) + 1, top - l[i - 1][1], X(dx) + 1, top - up, i < 3 ? BARK[0] : BARK[1]);
  });
  px.line(X(10), top - 24, X(4), top - 25, BARK[1]).line(X(12), top - 28, X(19), top - 28, BARK[1]);
  for (const [dx, up, a, b] of [[4, 27, 4.6, 2.6], [19, 30, 4.8, 2.8], [11, 34, 5.6, 3.4]]) px.ellipse(X(dx) + 0.5, top - up + 0.5, a, b, (_, v) => (r() < 0.16
    ? MAG[2]
    : v < top - up - b * 0.2 ? li : v > top - up + b * 0.4 ? dk : m));
}
/** A slender pole with a long silk pennant, to keep the wind off the flowers. */
function pennant(back: Px, parts: Part[], r: Dice, x: number, k: number): void {
  const high = 58 + (x % 7),
    [a, b, c] = [[MAG[2], MAG[1], GOLD[2]], [APRICOT[1], APRICOT[0], ROUGE[1]], [LILAC[2], LILAC[1], IVORY[3]], [ROUGE[2], ROUGE[1], GOLD[2]]][k % 4],
    side = k % 2 ? 1 : -1;
  back.vline(x, top - high, high + 1, WOOD[2])
    .vline(x + 1, top - high, high + 1, WOOD[1]).rect(x - 1, top - high - 2, 4, 2, GOLD[1]).set(x, top - high - 3, GOLD[2])
    .set(x + 1, top - high - 3, GOLD[2]);
  back.hline(side > 0 ? x + 1 : x - 9, top - high + 3, 10, WOOD[1]).rect(x - 1, top - 1, 4, 2, STONE[1]);
  const p = new Px(16, 46), X0 = 4;
  for (let y = 0; y < 38; y++) {
    const X = X0 + Math.round(Math.sin(y / 6.5 + k) * 1.4), wd = 7, tail = y > 32 ? y - 32 : 0;
    for (let i = 0; i < wd; i++) if (!tail || Math.abs(i - 3) >= tail - 1) p.set(X + i, y + 1, i === 0 || i === wd - 1
      ? b
      : y % 11 === 5 || (y % 11 === 4 && i === 3) || (y % 11 === 6 && i === 3) ? c : a);
  }
  parts.push({ type: 'sway', ...cut(p, side > 0 ? x - 2 : x - 12, top - high + 3, line)!, amp: 1, dur: T(2.8 + r() * 1.6), delay: T(-r() * 4) });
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

/** The painter at work, 34 wide: a scroll on a stand, the magnolia coming out nicely. */
function painter(px: Px, front: Px, r: Dice, x0: number): void {
  px.rect(x0 + 3, top - 31, 20, 2, WOOD[1])
    .vline(x0 + 4, top - 29, 30, WOOD[1]).vline(x0 + 21, top - 29, 30, WOOD[0]).hline(x0 + 2, top, 5, WOOD[0]).hline(x0 + 19, top, 5, WOOD[0])
    .hline(x0 + 4, top - 5, 18, WOOD[1]);
  px.rect(x0 + 6, top - 28, 14, 21, IVORY[3])
    .hline(x0 + 5, top - 28, 16, LILAC[1]).hline(x0 + 5, top - 8, 16, LILAC[1]).vline(x0 + 6, top - 27, 19, IVORY[1])
    .vline(x0 + 19, top - 27, 19, IVORY[1]);
  px.line(x0 + 8, top - 10, x0 + 12, top - 17, BARK[1])
    .line(x0 + 12, top - 17, x0 + 11, top - 21, BARK[1]).line(x0 + 12, top - 16, x0 + 16, top - 19, BARK[1])
    .sprite(BLOOMS[3], TINTS[0], x0 + 10, top - 27).sprite(BLOOMS[3], TINTS[2], x0 + 15, top - 25).set(x0 + 17, top - 11, SILK[1])
    .set(x0 + 17, top - 12, SILK[1]);
  const p = flipped(gentleman(r, { right: 'reach', head: 'scholar', beside: 2, extra: (q) => q.line(14, 9, 16, 7, BARK[0]) }));
  lay(front, p, x0 + 18, top - 16);
  px.rect(x0 + 32, top - 4, 5, 5, LILAC[2]).set(x0 + 33, top - 5, ROUGE[1]).set(x0 + 35, top - 5, GOLD[1]); // a jar of colours
}

/** A little pond and the garden's great stone, 48 wide; two carp. */
function pond(px: Px, front: Px, parts: Part[], r: Dice, x0: number): void {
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
  pot(px, r, x0 + 24, top, 1); px.sprite(POSIES[3][0], POSIES[3][1], x0 + 33, top - 7);
  for (let x = 0; x < 46; x++) for (let y = 0; y < 7; y++) { // a rim of stones, the water in it
    const e = ((x - 22.5) / 23) ** 2 + ((y - 3) / 3.7) ** 2; if (e <= 1) px.set(x0 + 1 + x, G + y, e > 0.72
      ? (x % 5 === 4 ? STONE[0] : y < 3 ? STONE[3] : STONE[2])
      : (x + y * 3) % 13 < 3 ? WATER[2] : y < 2 ? WATER[0] : WATER[1]);
  }
  ([[SILK[2], WHITE], [GOLD[1], IVORY[3]]]).forEach(([a, b], i) => parts.push({
    type: 'pace', px: one(['t.aab.', '.aabaa', 't.aa..'], { a, b, t: b }), x: x0 + 10 + i * 15, y: G + 1 + i, dur: T(5 + i * 2 + r()),
    delay: T(-r() * 5),
  }));
  const child = kid(guest(r, { a: ROUGE[1] }), { head: pick(r, ['tails', 'buns'] as const), body: 'robe', right: 'fore', line: none });
  lay(front, flipped(child), x0 + 35, top - 13);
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

/** Somebody by themselves, 17 wide: with a blossoming bough, a basket of flowers, or a pot just bought. */
function alone(front: Px, r: Dice, x0: number): void {
  const what = Math.floor(r() * 3), [a, b] = pick(r, [[MAG[2], MAG[4]], [ROUGE[1], ROUGE[3]], [GOLD[1], GOLD[3]]]);
  if (what === 0) {
    lay(front, lady(r, { left: 'hold' }), x0, top - 16);
    front.line(x0 + 13, top - 5, x0 + 16, top - 17, BARK[1]).line(x0 + 15, top - 12, x0 + 12, top - 15, BARK[1]);
    for (const [x, y] of [[16, 18], [12, 16], [15, 14], [17, 11], [14, 9]]) front.sprite(['.a.', 'aba', '.a.'], { a, b }, x0 + x - 1, top - y - 1);
  }
  else if (what === 1) {
    lay(front, lady(r, { right: 'fore' }), x0, top - 16);
    front.sprite(['.www.', 'w...w', 'abaab', 'bBbBb', 'BbBbB', '.bBb.'].map((q, i) => (i > 2 ? q.replace(/b/g, 'c') : q)), { w: WOOD[1], a, b, c: WOOD[2], B: WOOD[3] }, x0 + 11, top - 8);
  }
  else { lay(front, gentleman(r, { left: 'fore', right: 'fore' }), x0, top - 16); pot(front, r, x0 + 5, top - 1, Math.floor(r() * 5)); }
}

/* --------------------------------------------------------------- the garden */
type Act = 'gate' | 'cakes' | 'barrow' | 'zither' | 'painter' | 'pond' | 'chase' | 'gather' | 'pear' | 'stroll' | 'bonsai' | 'flag' | 'alone';
/** How much of the garden each takes. */
const ROOM: Record<Act, number> = { gate: 68, cakes: 52, barrow: 60, zither: 48, painter: 42, pond: 52, chase: 46, gather: 36, pear: 40, stroll: 30, bonsai: 28, flag: 17, alone: 19 };
const SHOWPIECES: Act[] = ['gate', 'cakes', 'barrow', 'zither', 'pond'], OTHERS: Act[] = ['chase', 'stroll', 'gather', 'painter', 'pear', 'bonsai'];
/** What fills a wide garden, again and again. */
const FILL: Act[] = ['stroll', 'pear', 'chase', 'gather', 'gate', 'bonsai', 'pond', 'cakes', 'painter', 'stroll', 'zither', 'barrow', 'alone', 'alone'];

function flowerStrip(w: number, seed: number): Strip {
  const r = rng(seed), back = new Px(w, GARDEN_H), mid = new Px(w, GARDEN_H), front = new Px(w, GARDEN_H);
  const parts: Part[] = [], late: Part[] = [], silk: Part[] = [], tree: Part[] = [];
  // ---- the magnolia, and beside it, on the side with more room, where Clawd works: both whole on the narrowest strip
  let cx = clampI(w * (0.24 + r() * 0.52), REACH, w - 1 - REACH);
  const roomy = [w - 1 - cx >= STAGE, cx >= STAGE], coin = r() < 0.5;
  const d: 1 | -1 = roomy[0] && roomy[1] ? (coin ? 1 : -1) : roomy[0] ? 1 : roomy[1] ? -1 : coin ? 1 : -1;
  if (!roomy[0] && !roomy[1]) cx = d > 0 ? clampI(REACH + r() * 8, REACH, w - 1 - STAGE) : clampI(w - 1 - REACH - r() * 8, STAGE, w - 1 - REACH);
  magnolia(mid, tree, r, cx, d);
  const show = tying(mid, cx + d * STEPS, d, top - 23, WINGS[0]);
  const [x0, x1] = d > 0 ? [cx - REACH, cx + STAGE] : [cx - STAGE, cx + REACH];

  // ---- who is where: every act has a stretch of the garden to itself, in a different order each time
  const sides = [{ a: 1, b: x0, acts: [] as Act[] }, { a: x1, b: w - 1, acts: [] as Act[] }];
  const free = (s: (typeof sides)[number]) => s.b - s.a - s.acts.reduce((n, a) => n + ROOM[a], 0);
  const settle = (what: Act): boolean => { const [side] = sides.filter((s) => free(s) >= ROOM[what]).sort((p, q) => free(q) - free(p)); side?.acts.push(what); return side !== undefined; };
  const main = shuffled(r, SHOWPIECES), rest = shuffled(r, OTHERS);
  [main[0], rest[0], main[1], 'flag' as const, rest[1], rest[2], main[2], 'flag' as const, rest[3], main[3], rest[4], main[4], rest[5]].forEach(settle);
  for (let x = 640; x < w; x += 260) settle('flag');
  while (shuffled(r, FILL).filter(settle).length > 0); // then whatever fits, round after round
  const placed: [Act, number][] = [];
  for (const { a, b, acts } of sides) {
    const twins = (l: Act[]) => l.filter((k, i) => k === l[i + 1] || k === l[i + 2]).length + l.filter((k, i) => k === 'pear' && l[i + 1] === 'bonsai').length * 0.5;
    const order = Array.from({ length: 60 }, () => shuffled(r, acts)).sort((p, q) => twins(p) - twins(q))[0], xs = spread(r, order.map((k) => ROOM[k]), a, b, 0.3);
    order.forEach((k, i) => placed.push([k, xs[i]]));
    if (!acts.length && b - a >= 14) {
      const small = b - a < 17 || r() < 0.4;
      lay(front, small
        ? kid(guest(r, { a: ROUGE[1] }), { head: 'buns', body: 'robe', line: none })
        : lady(r, { face: 'up' }), Math.round((a + b) / 2) - (small ? 6 : 7), top - (small ? 13 : 16));
    }
  }
  let flags = Math.floor(r() * 4);
  for (const [what, x] of placed) {
    if (what === 'flag') pennant(mid, silk, r, x + (flags % 2 ? 3 : 11), flags++);
    else if (what === 'alone') alone(front, r, x + 1);
    else if (what === 'gate') gate(mid, front, parts, r, x + 4);
    else if (what === 'cakes') cakes(mid, late, r, x + 4, placed.filter(([k, X]) => k === 'cakes' && X < x).length);
    else if (what === 'barrow') barrow(mid, front, r, x + 2);
    else if (what === 'zither') zither(mid, front, parts, late, r, x + 2);
    else if (what === 'painter') painter(mid, front, r, x + 2);
    else if (what === 'pond') pond(mid, front, parts, r, x + 2);
    else if (what === 'chase') chase(parts, r, x + 1);
    else if (what === 'gather') gather(front, parts, r, x + 3);
    else if (what === 'pear') pear(mid, front, parts, r, x + 2);
    else if (what === 'stroll') stroll(front, r, x + 4);
    else { bonsai(mid, r, x + 1); hover(parts, r, x + (r() < 0.5 ? 0 : 15), top - 46, pick(r, WINGS)); }
  }
  // ---- beds of flowers wherever nothing is
  for (let x = 4 + Math.floor(r() * 12); x < w - 16; x += 24 + Math.floor(r() * 30)) if (Math.abs(x + 8 - (cx + d * 30)) > 34) bed(back, r, x, 2 + Math.floor(r() * 2));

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
  return { px: back, landmark: cx, box, parts: [...silk, ...parts, ...tree, ...late, ...show] };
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
