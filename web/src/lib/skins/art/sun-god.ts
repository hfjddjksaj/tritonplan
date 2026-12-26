// The Sun God Festival, UC San Diego's own: a field over the Pacific, the sun going down into it, and a stage with its
// lights already on. Clawd is the drummer. Round about: food trucks, a wheel, a silent disco, shirts dyed in spirals on a
// line, hammocks, a tube man who never tires; far off the pier and the cliffs.
// The statue the festival is named after is somebody's work and is not drawn here, nor anything like it: the only sun is
// the one in the sky and the half of one, all rays, over the stage.
import { BACKDROP_H } from '../look';
import { Px, noise2, rng, type Dice } from './px';
import { T, boxOf, clampI, cut, lay, mist, one, pick, shuffled, spread } from './kit';
import { BANG, MID, pose, script, type Pose } from './clawd';
import { SKINS, WAIST, edge, person, who, type Look, type Outfit, type Who } from './folk';
import { act, inOrder } from './stage';
import type { Beat, Critter, Part, ParticleSet, SkinArt, Strip } from './types';

const FIELD_H = 104;
const G = FIELD_H - 9, top = G - 1; // the first row of the ground, and the row that feet stand on

const CORAL = ['#B4523F', '#E0705A', '#F58F78', '#FBB69E', '#FDDACA'];
const PEACH = ['#E9A98A', '#F7CAAE', '#FCE3D2', '#FFF5EC'];
const CYAN = ['#0D7389', '#1899B1', '#2BC5DB', '#87E5EE', '#D3F6F9'];
const NEON = ['#A9B51F', '#D8E432', '#EEF674', '#FAFDC6'];
const STEEL = ['#5C566F', '#7B7590', '#A39EB6', '#CFCBDB'];
const FROND = ['#3C7C78', '#569A90', '#83BBA9', '#B4D9C4'];
const WOOD = ['#75524A', '#96705F', '#B99179', '#DBBBA2'];
const TURF = ['#B0747A', '#C28580', '#D1948A', '#E6B09C', '#F8CFB6'];
const WHITE = '#FFFFFF', INK = '#3A3548', PINK = '#F48FB0';

/** The line around things here: a deeper shade of the thing's own colour, never black. */
function line(c: string): string {
  if (c.length > 7) return ''; // light has no edge
  if (c === CYAN[3] || c === CYAN[4]) return CYAN[1];
  if (CYAN.includes(c)) return '#0B6174';
  if (NEON.includes(c)) return '#8B961C';
  if (LEMON.includes(c)) return '#A4822A';
  if (c === CORAL[3] || c === CORAL[4]) return CORAL[1];
  if (CORAL.includes(c)) return '#98432F';
  if (PEACH.includes(c) || c === WHITE) return '#BE8A77';
  if (c === STEEL[3]) return STEEL[1];
  if (STEEL.includes(c)) return '#4C465E';
  if (FROND.includes(c)) return '#316663';
  if (WOOD.includes(c)) return '#634540';
  if (TURF.includes(c)) return '#A66A70';
  return edge(c);
}
type Spot = [x: number, y: number];

/* -------------------------------------------------------------- the students */
const OUTFITS: Outfit[] = [
  [CORAL[2], CORAL[1], WHITE, '#6F8FB8', '#56749B'], [CYAN[2], CYAN[1], WHITE, STEEL[1], STEEL[0]], [NEON[1], NEON[0], CORAL[1], '#6F8FB8', '#56749B'], [WHITE, '#E3DDE9', CORAL[2], '#C79C80', '#A67C63'],
  ['#B9A4D8', '#9A83BE', NEON[2], '#6F8FB8', '#56749B'], ['#A9DDE8', '#80C3D1', CORAL[1], STEEL[1], STEEL[0]], [WHITE, '#E3DDE9', CYAN[2], CORAL[2], CORAL[1]], ['#7FC9B4', '#5DAB97', WHITE, '#C79C80', '#A67C63'],
];
const DYED = ['#F48FB0', '#3FBCD0', '#8E7CC0', '#F58F78']; // hair out of a bottle
type Wear = 'none' | 'bucket' | 'shades' | 'phones' | 'band' | 'cowboy' | 'halo' | 'bun';
const WEAR: Wear[] = ['none', 'bucket', 'shades', 'none', 'band', 'cowboy', 'halo', 'bun', 'shades', 'bucket'];
/** Somebody, dressed for it. */
function student(r: Dice, cloth: Outfit = pick(r, OUTFITS)): Who { const all = who(r, cloth, { b: '#EFEAF3' }); return r() < 0.22 ? { ...all, e: pick(r, DYED) } : all; }
/** What they wear on their heads, painted on. `tint`: hat, band, headphones. */
function wear(p: Px, what: Wear, tint: string[], y = 0): void {
  if (what === 'bucket') p.sprite(['..hhhhh..', '.hhhhhhH.', '.HHHHHHH.', 'hhhhhhhhH'], { h: tint[0], H: tint[1] }, 3, 3 + y);
  if (what === 'shades') p.sprite(['kkkkkkk', '.ck.ck.'], { k: INK, c: CYAN[2] }, 4, 7 + y);
  if (what === 'phones') p.sprite(['..aaaaa..', '.a.....a.'], { a: tint[1] }, 3, 4 + y).sprite(['tt.....tt', 'tT.....Tt', 'tt.....tt'], { t: tint[0], T: tint[1] }, 3, 6 + y);
  if (what === 'band') p.hline(4, 6 + y, 7, tint[0]).set(10, 6 + y, tint[1]);
  if (what === 'cowboy') p.sprite(['...hh.hh....', '..hhhhhhH...', '..tttttttt..', 'hhhhhhhhhhHH', '.HHHHHHHHHH.'], { h: tint[0], H: tint[1], t: WHITE }, 1, 1 + y);
  if (what === 'halo') p.sprite(['a.....a', '.b...b.', '.b...b.'], { a: tint[0], b: STEEL[2] }, 4, 2 + y)
    .set(3, 2 + y, tint[0]).set(5, 2 + y, tint[0]).set(4, 1 + y, tint[0]).set(9, 2 + y, tint[0]).set(11, 2 + y, tint[0]).set(10, 1 + y, tint[0]);
}
const TINTS = [[NEON[1], NEON[0]], [CYAN[2], CYAN[1]], [CORAL[2], CORAL[1]], [WHITE, '#DED7E6'], [PINK, '#D16C90']];
interface Guest extends Partial<Omit<Look, 'extra'>> { pal?: Who; on?: Wear; tint?: string[]; extra?: (p: Px) => void }
/** One of the guests, from the front. */
function guest(r: Dice, { pal = student(r), on = pick(r, WEAR), tint = pick(r, TINTS), extra, ...look }: Guest = {}): Px {
  return person(pal, {
    head: on === 'bun' ? 'bun' : 'bare', body: 'tee', line, ...look, extra: (p) => { if (on !== 'shades') wear(p, on, tint); extra?.(p); },
    over: (p) => { if (on === 'shades') wear(p, on, tint); look.over?.(p); },
  });
}
/** A stick that glows, up from (x, y). */
const glow = (p: Px, x: number, y: number, lean: number, c = NEON[2]): void => { for (let i = 0; i < 4; i++) p.set(x + Math.round((i * lean) / 2), y - i, i === 3 ? NEON[3] : c); };

/* ------------------------------------------------------------------ the stage */
const D = top - 18; // the row the band stands on
const F = D - 20; // and Clawd, on the seat behind the drums
const HALF = 47; // from the middle to either end of it
const WALL = { x: -35, y: D - 45, w: 71, h: 46 }; // the screen, from the middle
/** A length of truss, upright or lying. */
function truss(px: Px, x: number, y: number, w: number, h: number): void {
  const lies = w > h, n = lies ? w : h, t = (lies ? h : w) - 1;
  for (let i = 0; i < n; i++) {
    const k = i % (t * 2), zig = k < t ? k : t * 2 - k, put = (a: number, b: number, c: string) => px.set(x + (lies ? a : b), y + (lies ? b : a), c);
    for (let b = 1; b < t; b++) put(i, b, b === zig ? STEEL[1] : '');
    put(i, 0, STEEL[3]); put(i, t, STEEL[1]);
  }
}
/** What stands still of it, around cx. */
function stage(back: Px, px: Px, parts: Part[], r: Dice, cx: number): void {
  const beam = D - 51; // the first row of the truss across
  // half a sun over it, a flat board cut into rays
  for (let y = -21; y <= 0; y++) for (let x = -42; x <= 42; x++) {
    const d = Math.hypot(x / 2, y), wedge = Math.floor(((Math.atan2(-y, x / 1.5) + 1e-6) / Math.PI) * 15);
    if (d > 21) continue;
    back.set(cx + x, beam - 1 + y, d < 7.4
      ? (d < 5 ? NEON[2] : NEON[1])
      : d < 8.6 ? PEACH[3] : d > 19.4 ? CORAL[1] : wedge % 2 ? (d > 15 ? PEACH[1] : PEACH[2]) : d > 15 ? CORAL[2] : CORAL[3]);
  }
  // the wall behind the band, dark until the screen in front of it lights up
  px.rect(cx + WALL.x - 1, WALL.y - 1, WALL.w + 2, WALL.h + 1, CYAN[1]);
  truss(px, cx - HALF + 1, beam, HALF * 2 - 1, 6);
  for (const x of [cx - HALF + 2, cx + HALF - 8]) truss(px, x, beam + 6, 7, D - beam - 5);
  // two stacks of speakers
  for (const [i, x] of [cx - HALF + 1, cx + HALF - 10].entries()) for (let k = 0; k < 3; k++) {
    const y = D - 9 - k * 10; px.rect(x, y, 10, 10, STEEL[1]).hline(x, y, 10, STEEL[2]).vline(i ? x + 9 : x, y, 10, STEEL[2]).hline(x, y + 9, 10, STEEL[0]);
    if (k < 2) px.disc(x + 5, y + 5, 3.2, STEEL[0]).disc(x + 5, y + 5, 1.4, CYAN[2]); else px.rect(x + 2, y + 2, 6, 2, STEEL[0]).rect(x + 2, y + 5, 6, 2, STEEL[0]);
  }
  // the deck: a lit edge, cloth in folds under it
  px.rect(cx - HALF, D + 1, HALF * 2 + 1, 2, STEEL[3]).hline(cx - HALF, D + 3, HALF * 2 + 1, CYAN[2]);
  for (let x = -HALF; x <= HALF; x++) px.vline(cx + x, D + 4, top - D - 3, (x + 100) % 7 === 0 ? '#9C6C80' : (x + 100) % 7 < 3 ? '#B2808F' : '#C2929F');
  parts.push({ type: 'blink', px: one(['a'], { a: '#FF6B5A' }), x: cx + HALF - 5, y: D - 22, dur: 1.4, delay: T(-r()) });
}

/* what the screen shows, in lamps two px wide and high */
const DOTS = { w: 35, h: 22 };
type Lamp = (x: number, y: number) => string | null;
function shown(f: Lamp): Px {
  const p = new Px(WALL.w, WALL.h);
  for (let y = 0; y < WALL.h; y++) for (let x = 0; x < WALL.w; x++) {
    const X = Math.min(DOTS.w - 1, x >> 1), Y = Math.min(DOTS.h - 1, y >> 1);
    p.set(x, y, f(X, Y) ?? ((X + Y) % 2 ? '#22A8BF' : '#1F9FB6'));
  }
  return p;
}
const bars = (seed: number, loud: number, hot = false): Px => {
  const nz = noise2(seed), tall = Array.from({ length: 12 }, (_, i) => Math.max(2, Math.round(DOTS.h * loud * (0.35 + nz(i * 1.7, seed) * 0.8) * (0.75 + 0.35 * Math.abs(i - 5.5) / 5.5))));
  return shown((x, y) => {
    const i = Math.floor(x / 3), up = DOTS.h - 1 - y, t = tall[Math.min(11, i)];
    if (x % 3 === 2) return null;
    return up === t + 1 ? (hot ? CORAL[2] : NEON[2]) : up < t ? (up > t * 0.72 ? CYAN[4] : CYAN[3]) : null;
  });
};
const rays = (turn: number, a: string, b: string | null): Px => shown((x, y) => {
  const X = x - 17, Y = y - 9.5, d = Math.hypot(X, Y);
  return d < 4.4 ? NEON[2] : Math.floor(((Math.atan2(Y, X) + Math.PI) / (Math.PI * 2)) * 14 + turn) % 2 ? a : b;
});
const SHOWS = () => [
  shown((x, y) => (Math.abs(y - 11 - 3 * Math.sin(x / 4)) < 1 ? CYAN[3] : null)), shown((x, y) => (Math.abs(y - 11 + 3 * Math.sin(x / 4)) < 1 ? CYAN[3] : null)), // 0 1: waiting
  ...[1, 2, 3, 4].map((n) => shown((x, y) => {
    for (let i = 0; i < 4; i++) { const d = Math.hypot(x - 5 - i * 8, y - 5); if (d < (i < n ? 2.6 : 1.5)) return i === n - 1 ? NEON[2] : i < n ? CYAN[4] : CYAN[3]; }
    return null;
  })), // 2-5: the count
  ...[1, 2, 3, 4, 5, 6].map((n) => bars(n * 7 + 3, 0.5 + (n % 3) * 0.08)), // 6-11: the song
  ...[1, 2, 3, 4].map((n) => bars(n * 11 + 5, 0.6 + n * 0.12, n > 2)), // 12-15: louder
  rays(0, CORAL[3], CYAN[2]), rays(1, CORAL[3], CYAN[2]), // 16 17: the end of it
  ...[0, 1, 2].map((n) => shown((x, y) => {
    for (let i = 0; i < 3; i++) if (Math.hypot(x - 10 - i * 7, y - 6) < (i === n ? 2.6 : 1.4)) return i === n ? CYAN[4] : CYAN[3];
    return null;
  })), // 18-20: one moment, please
  shown((x, y) => {
    const X = Math.abs(((x + 2) % 12) - 6), Y = (y % 11) - 4;
    return Y >= -2 && X + Math.max(0, Y) <= 4 && !(Y === -2 && X < 1) && !(Y === -2 && X > 3) ? CORAL[3] : null;
  }), // 21: thank you
];
const LED = { wait: 0, count: 2, song: 6, loud: 12, end: 16, moment: 18, thanks: 21 };

/** Light from the truss: every lamp's cone, by where on the floor it falls. */
const LAMPS = [-29, -15, 0, 15, 29], COLS = [CYAN[4], NEON[2], WHITE, NEON[2], CYAN[4]];
const RIG = { w: 90, h: 64 };
function lights(aim: (number | null)[], cols = COLS, strong = '38'): Px {
  const p = new Px(RIG.w, RIG.h), mid = 45;
  aim.forEach((to, i) => {
    if (to === null) return;
    const from = LAMPS[i];
    for (let y = 5; y < RIG.h; y++) {
      const k = y / (RIG.h - 1), m = from + (to - from) * k, half = 0.8 + k * 6.5;
      for (let x = Math.ceil(m - half); x <= m + half; x++) if (!p.get(mid + x, y)) p.set(mid + x, y, cols[i] + strong);
    }
  });
  LAMPS.forEach((x, i) => p.rect(mid + x - 1, 0, 4, 4, STEEL[1]).rect(mid + x - 1, 3, 4, 1, aim[i] === null ? STEEL[2] : cols[i]));
  return p;
}
const RIGS = () => [
  lights([null, null, null, null, null]), lights([null, null, 0, null, null], COLS, '55'), // 0 dark, 1 on the drummer
  lights([-34, -8, 0, 8, 34]), lights([-18, -26, 6, 26, 18]), lights([-4, -34, -6, 34, 4]), // 2-4: the song
  lights([0, 0, 0, 0, 0], COLS, '40'), lights([-36, -18, 0, 18, 36], [NEON[2], WHITE, CORAL[4], WHITE, NEON[2]], '55'), // 5 all on the drummer, 6 everything
  lights([null, null, 24, null, 30]), lights([null, null, 6, null, 8]), lights([-10, null, -10, null, null]), lights([-32, null, -28, null, null]), // 7-10: after it, over the crowd
];
/** Long lights up into the evening from either tower; `lean` in px at the far end. */
const SKY = { w: 84, h: 74 };
const upward = (leans: [number, string][]): Px => {
  const p = new Px(SKY.w, SKY.h);
  for (const [lean, c] of leans) for (let y = 0; y < SKY.h; y++) {
    const k = 1 - y / (SKY.h - 1), m = SKY.w / 2 + lean * k, half = 0.7 + k * 3.6;
    if (k > 0.72 && (y * 7) % 10 < (k - 0.72) * 34) continue;
    for (let x = Math.ceil(m - half); x <= m + half; x++) p.set(x, y, c + (k > 0.7 ? '14' : k > 0.45 ? '20' : '2c'));
  }
  return p;
};

/* ------------------------------------------------------------------- the band */
/** On stage they are seen from the front; the wall behind them is bright. */
const BAND = { w: 24, h: 20 };
const onto = (p: Px, dx = 0, dy = 0): Px => { const o = new Px(BAND.w, BAND.h); lay(o, p, dx, dy); return o; };
const GUITAR = ['.........bb', '........nn.', '.gg.g.nnn..', 'gGGggnn....', '.gwwgg.....', 'gGwwggg....', 'gGGgggg....', '.ggggg.....'];
function band(r: Dice): { singer: Px[]; guitar: Px[] } {
  const s = student(r, [CORAL[2], CORAL[1], NEON[2], '#8E7CC0', '#7562A8']), g = student(r, [WHITE, '#E3DDE9', CORAL[2], '#6F8FB8', '#56749B']);
  const S = { ...s, e: pick(r, [PINK, '#8E7CC0', s.e]) }, neck = { g: '#8E7CC0', G: '#B9A4D8', w: PEACH[3], n: WOOD[2], b: WOOD[0] };
  const mic = (p: Px, x: number, y: number) => p.rect(x, y, 2, 2, STEEL[3]).set(x, y + 2, STEEL[1]).set(x - 1, y + 3, STEEL[1]);
  const sing = (look: Partial<Look>, y = 0, held = true) => onto(person(S, {
    head: 'tall', body: 'dress', right: 'hold', left: 'down', line, ...look, over: (p) => { if (held) mic(p, 9, 10); },
  }), 2, 1 + y);
  const play = (look: Partial<Look>, y = 0, lean = 0) => onto(person(g, {
    head: 'bare', body: 'shirt', left: 'hip', right: 'back', beside: 7, line, ...look,
    extra: (p) => { wear(p, 'band', TINTS[0]); p.sprite(GUITAR, neck, 5, 9 + lean); },
    over: (p) => { p.set(12, 11 + lean, g.s).set(8, 12 + lean, g.s); },
  }), 1, 1 + y);
  return {
    // 0 waits, 1 2 sings, 3 points at the drummer, 4 5 claps, 6 bows
    singer: [
      sing({}), sing({ face: 'laugh', left: 'wave' }), sing({ face: 'up', left: 'out' }, 1),
      sing({ face: 'laugh', right: 'reach', left: 'hip' }, 0, false), sing({ left: 'up', right: 'up', face: 'laugh' }, 0, false),
      sing({ left: 'high', right: 'high', face: 'laugh' }, 0, false), sing({ left: 'hip', right: 'hip' }, 1),
    ],
    // 0 waits, 1 2 plays, 3 leaps, 4 looks round, 5 bows
    guitar: [
      play({}), play({ face: 'laugh' }, 1), play({ face: 'laugh', left: 'fore' }, 0, 1), play({ face: 'laugh', left: 'up' }, -1),
      play({ face: 'left', left: 'out' }), play({ left: 'hip' }, 1, 1),
    ],
  };
}

/* ------------------------------------------------------- the first row, from behind */
const FAN = { w: 19, h: 26 };
/** Hair with the stage's light in it: seven dark heads in a row would be a hole in the picture. */
const LIT: Record<string, string> = { '#4A3428': '#7A5B4C', '#2F2B33': '#685F74', '#5B4030': '#8A6650', '#4A3A40': '#75606C', '#3B3540': '#6A6076', '#7B5236': '#946A4C' };
type FanLook = 'down' | 'dip' | 'up' | 'clap' | 'one' | 'treat';
const FANS: FanLook[] = ['down', 'dip', 'up', 'clap', 'one', 'treat'];
const LEMON = ['#C7A22C', '#E6C93E', '#F8E468', '#FFF6B4'];
const CHURRO = { a: '#B9713F', b: '#E3AC73', c: '#FBE6C6' };
function fan(r: Dice, i: number): Px[] {
  const c = student(r, OUTFITS[(i * 3 + Math.floor(r() * 2)) % OUTFITS.length]), hat = pick(r, WEAR.filter((x) => x !== 'shades')), tint = pick(r, TINTS),
    long = r() < 0.4, prop = Math.floor(r() * 3), sleeve = r() < 0.2;
  const hair = LIT[c.e] ?? c.e, back = { ...c, e: hair, t: c.j, k: hair, c: hair };
  return FANS.map((look) => {
    const p = person(back, { head: hat === 'bun' ? 'bun' : 'bare', body: 'tee', left: 'back', right: 'back', line: () => '', extra: (q) => {
      q.sprite(['.eeeeeee.', '.eeeeeee.', '.eeeeeee.', '..eeeee..'], back, 3, 6);
      if (long) q.sprite(['.eeeeeee.', '.eeeeeee.', '..eeeee..'], back, 3, 9);
      wear(q, hat, tint);
    } });
    const o = new Px(FAN.w, FAN.h), y = 7 + (look === 'dip' ? 1 : 0), arm = sleeve ? c.j : c.s;
    lay(o, p, 2, y);
    const limb = (side: number, pts: Spot[]) => pts.forEach(([out, up]) => o.set(2 + WAIST + side * out, y + 12 - up, arm));
    const HIGH: Spot[] = [[4, 1], [5, 2], [5, 3], [6, 4], [6, 5], [6, 6], [6, 7], [6, 8], [6, 9], [6, 10], [5, 11]], LOW: Spot[] = [[4, 0], [4, -1]],
      CLAP: Spot[] = [[4, 1], [5, 2], [5, 3], [5, 4], [5, 5], [4, 6], [4, 7], [3, 8]];
    if (look === 'down' || look === 'dip') for (const s of [-1, 1]) limb(s, LOW);
    if (look === 'up') for (const s of [-1, 1]) limb(s, HIGH);
    if (look === 'clap') for (const s of [-1, 1]) limb(s, CLAP);
    if (look === 'one' || look === 'treat') { limb(-1, LOW); limb(1, HIGH.slice(0, -2)); }
    o.outline(line);
    const hx = 2 + WAIST + 6, hy = y + 3;
    if (look === 'one') {
      if (prop === 0) glow(o, hx, hy - 1, 0); else if (prop === 1) glow(o, hx, hy - 1, 1, CYAN[3]); else o.rect(hx - 1, hy - 4, 3, 4, STEEL[1]).rect(hx - 1, hy - 4, 2, 3, CYAN[4]);
    }
    if (look === 'treat') o.sprite(['.ab', '.ba', '.ab', '.ba', 'cab'], CHURRO, hx - 1, hy - 5);
    return o;
  });
}

/* --------------------------------------------------------------- Clawd's round */
type Hand = 'hit' | 'up' | 'crash' | 'in' | 'cross';
type Held = 'stick' | 'churro' | 'none';
/** Clawd at the drums: each hand and what is in it. */
function drummer(left: Hand, right: Hand, { l = 'stick', r = 'stick', ...rest }: Pose & { l?: Held; r?: Held } = {}): Px {
  const armOf = (h: Hand): Pose['left'] => (h === 'hit' ? 'down' : h === 'cross' ? 'over' : 'up');
  const p = pose({ left: armOf(left), right: armOf(right), ...rest }), foot = p.h - 1;
  const at: Record<Hand, Spot[]> = {
    hit: [[7, 3], [8, 2], [9, 2], [10, 1]], up: [[7, 8], [8, 9], [8, 10], [9, 11]], crash: [[7, 7], [8, 7], [9, 7], [10, 7]],
    in: [[5, 8], [4, 9], [4, 10], [3, 11]], cross: [[2, 9], [1, 10], [0, 11], [-1, 12]],
  };
  for (const [side, hand, what] of [[-1, left, l], [1, right, r]] as const) if (what !== 'none') at[hand].forEach(([out, up], i) => {
    p.set(MID + side * out, foot - up, what === 'stick' ? (i === 3 ? NEON[3] : NEON[2]) : i % 2 ? CHURRO.a : CHURRO.b);
    if (what === 'churro') p.set(MID + side * out, foot - up + 1, i % 2 ? CHURRO.b : CHURRO.a);
  });
  return p;
}
/** Turned a quarter `n` times about the middle of its body. */
const turned = (p: Px, n: number): Px => {
  const o = new Px(p.w, p.h), cy = p.h - 5;
  for (let y = 0; y < p.h; y++) for (let x = 0; x < p.w; x++) {
    const c = p.get(x, y);
    if (!c) continue;
    let dx = x - MID, dy = y - cy;
    for (let k = 0; k < n; k++) [dx, dy] = [-dy, dx];
    o.set(MID + dx, cy + dy + (n === 2 ? 1 : 0), c);
  }
  return o;
};
/** A churro with so much of it left, in front of its mouth. */
const munching = (left: number, shut: boolean): Px => {
  const p = pose({ right: 'fore', shut }), foot = p.h - 1;
  for (let i = 0; i < left; i++) p.set(MID + 8, foot - 4 - i, i % 2 ? CHURRO.a : CHURRO.b).set(MID + 9, foot - 4 - i, i % 2 ? CHURRO.b : CHURRO.a);
  return p;
};

/** The drums on their riser: which cymbal has been hit, whether the big one sounds, sugar in the air. */
const KIT = { w: 48, h: 34, x: 23, y: 12 }; // where the middle of it, and the row under Clawd's feet, are on it
function drums(left: number, right: number, sugar = 0): Px {
  const p = new Px(KIT.w, KIT.h), m = KIT.x, f = KIT.y - 1, d = f + 20, thump = left + right > 0;
  p.rect(m - 19, d - 3, 39, 4, STEEL[2]).hline(m - 19, d - 3, 39, STEEL[3]).hline(m - 19, d, 39, STEEL[0]);
  for (let x = -17; x < 19; x += 5) p.rect(m + x, d - 2, 3, 2, thump ? NEON[2] : NEON[0]);
  p.vline(m, f + 1, 6, STEEL[0]).rect(m - 4, f + 1, 9, 2, STEEL[0]).hline(m - 4, f + 1, 9, STEEL[1]); // the seat
  for (const s of [-1, 1]) p.line(m + s * 16, f - 4, m + s * 17, d - 4, STEEL[3]);
  const tom = (x: number, w: number, y: number, h: number) => p.rect(x, y, w, h, NEON[1])
    .vline(x + w - 1, y, h, NEON[0]).vline(x + 1, y, h, NEON[2]).hline(x, y, w, WHITE).hline(x, y + h - 1, w, STEEL[3])
    .vline(x, y + h, d - 3 - y - h, STEEL[3]).vline(x + w - 1, y + h, d - 3 - y - h, STEEL[3]);
  tom(m - 20, 9, d - 12, 7); tom(m + 12, 9, d - 12, 7); tom(m - 13, 8, f + 1, 6); tom(m + 6, 8, f + 1, 6);
  p.disc(m + 0.5, d - 9.5, 6.6, NEON[1]).disc(m + 0.5, d - 9.5, 5.4, WHITE);
  p.sprite(thump
    ? ['....a....', '.a..a..a.', '..a...a..', '...bbb...', 'aabbbbbaa']
    : ['.........', '....a....', '..a...a..', '...bbb...', '.abbbbba.'], { a: CORAL[2], b: CORAL[1] }, m - 4, d - 13);
  p.outline(line);
  const rows = [['.aaaaaaa.', 'bbbcccbbb'], ['aa.......', '.aaaaa...', '...bcccbb', '......bbb'], ['.......aa', '...aaaaa.', 'bbcccb...', 'bbb......']],
    pal = { a: NEON[3], b: NEON[1], c: NEON[0] };
  for (const [side, n] of [[-1, left], [1, right]] as const) p.sprite(rows[n], pal, m + side * 16 - 4, f - 7 - (n ? 1 : 0));
  if (left) p.sprite(['w...w', '.....', '..w..'], { w: WHITE }, 2, 0);
  if (right) p.sprite(['w...w', '.....', '..w..'], { w: WHITE }, 40, 0);
  if (sugar) for (let i = 0; i < 8; i++) p.set(m + 7 + ((i * 5 + sugar * 3) % 11), f - 7 + ((i * 3 + sugar * 4) % 14), i % 2 ? CHURRO.c : WHITE);
  return p;
}
/** The stick that gets away, turning in the air. */
const STICKS = () => [
  new Px(8, 8),
  ...[[0, 1], [1, 1], [1, 0], [1, -1]].map(([dx, dy]) => { const p = new Px(8, 8); for (let i = -2; i <= 2; i++) p.set(3 + i * dx, 3 + i * dy, i === 2 ? NEON[3] : NEON[2]); return p; }),
];
/** Paper out of two guns, `n` moments after the shot. */
function cannon(n: number, seed: number): Px {
  const p = new Px(106, 70), r = rng(seed); if (!n) return p;
  const t = [0, 0.3, 0.62, 0.95, 1.35, 1.85, 2.4, 3][n];
  for (let i = 0; i < 70; i++) {
    const side = i % 2 ? 1 : -1, vx = -side * (4 + r() * 34), vy = 34 + r() * 48, c = pick(r, [CORAL[2], CYAN[2], NEON[1], WHITE, PINK, CYAN[3]]),
      x = 53 + side * 40 + vx * Math.min(t, 1.2) + Math.sin(i + t * 4) * 2, up = vy * Math.min(t, 1) - 17 * t * t * Math.min(1, t);
    if (up < 0 || r() < (n - 4) * 0.16) continue;
    p.set(x, 60 - up, c); if (i % 3 && n > 1) p.set(x + ((i + n) % 2), 60 - up + ((i + n + 1) % 2), c);
  }
  return p;
}

/**
 * The set. Clawd counts it in and they play; then the drummer has a bar to itself and takes ten, faster and faster, until
 * one stick flies up and away over the roof. It looks at its hand. It jumps for it; the first row catches it and passes it
 * along on their hands, and at the end of the row somebody is holding up a churro. Thrown back on stage it plays on with
 * that, sugar everywhere. The last beat, paper from both sides, a bow; it eats the churro, and down comes the stick.
 */
function theSet(cx: number, seed: number): Part[] {
  const r = rng(seed * 11 + 47);
  const tumble = pose({ legs: 'air', left: 'out', right: 'out' }), onBack = (legs: 'a' | 'b') => turned(pose({ legs, left: 'up', right: 'up' }), 2);
  const won = pose({ right: 'up' }), foot = won.h - 1;
  for (let i = 0; i < 5; i++) won.set(MID + 7, foot - 7 - i, i % 2 ? CHURRO.a : CHURRO.b).set(MID + 8, foot - 7 - i, i % 2 ? CHURRO.b : CHURRO.a);
  const C = { r: 'churro' } as const, N = { r: 'none' } as const;
  const s = script({
    ready: drummer('up', 'up'), blink: drummer('up', 'up', { shut: true }), apart: drummer('in', 'in'), click: drummer('cross', 'cross'),
    hu: drummer('hit', 'up'), uh: drummer('up', 'hit'), hh: drummer('hit', 'hit'), cu: drummer('crash', 'up', { look: -1 }), uc: drummer('up', 'crash', { look: 1 }), cc: drummer('crash', 'crash'), wild0: drummer('hit', 'up', { shut: true }), wild1: drummer('up', 'hit', { shut: true }),
    lost0: drummer('hit', 'up', N), lost1: drummer('up', 'hit', N), what: drummer('hit', 'up', { ...N, look: 1 }), oh: drummer('hit', 'up', { ...N, look: 1, over: BANG }), upLook: drummer('hit', 'crash', { ...N, look: 1 }),
    low: drummer('hit', 'hit', { ...N, legs: 'folded', l: 'none' }), leap: tumble, t1: turned(tumble, 1), t2: turned(tumble, 2), t3: turned(tumble, 3), back0: onBack('a'), back1: onBack('b'),
    stand: { left: 'out', right: 'out' }, won, wonHigh: pose({ legs: 'air', right: 'up', left: 'out' }), sees: { look: -1, over: BANG },
    chu: drummer('hit', 'up', C), cuh: drummer('up', 'hit', C), ccu: drummer('crash', 'up', { ...C, look: -1 }), cuc: drummer('up', 'crash', { ...C, look: 1 }), ccc: drummer('crash', 'crash', C), cready: drummer('up', 'up', C),
    bow: { legs: 'folded', shut: true }, still: {}, cheer: { left: 'out', right: 'out' }, high: { legs: 'air', left: 'out', right: 'out' },
    eat3: munching(4, false), eat2: munching(3, true), eat1: munching(2, false), eat0: munching(1, true), chew0: { shut: true }, chew1: { legs: 'folded', shut: true },
    ouch: { shut: true, over: ['a...a', '..a..', 'a...a'] }, found: { look: 1, over: BANG }, got: drummer('hit', 'up', { l: 'stick', r: 'stick', look: 1 }),
  });
  type Name = Parameters<typeof s.put>[0];
  const track = (x: number, y: number) => { const beats: Beat[] = []; return { beats, to: (n: number, at = s.now()) => { beats.push([at, x, y, n]); } }; };
  const wall = track(cx + WALL.x, WALL.y), rig = track(cx - 45, D - 45), cym = track(cx - KIT.x, F - KIT.y + 1), sing = track(cx - 38, D - BAND.h + 2),
    gtr = track(cx + 17, D - BAND.h + 2), paper = track(cx - 53, D - 54),
    sky = [track(cx - HALF + 5 - SKY.w / 2, D - 51 - SKY.h), track(cx + HALF - 5 - SKY.w / 2, D - 51 - SKY.h)], fly: Beat[] = [[0, cx, F - 20, 0]];
  const N_FANS = 7, seats = Array.from({ length: N_FANS }, (_, i) => cx - 41 + i * 12 + Math.floor(r() * 4)), fans = seats.map((x) => track(x - 2, top - 23 - Math.floor(r() * 2)));
  const all = (n: FanLook, at = s.now()) => fans.forEach((f) => f.to(FANS.indexOf(n), at));
  const mixed = (list: FanLook[], at = s.now(), shift = 0) => fans.forEach((f, i) => f.to(FANS.indexOf(list[(i * 2 + shift) % list.length]), at));
  const beams = (k: number, at = s.now()) => sky.forEach((q, i) => q.to(i ? 4 - (k % 5) : k % 5, at));

  const CARRY = top - 15; // the height of raised hands
  let X = cx, Y = F;
  const at = (n: Name, ms: number, up = 0) => s.put(n, ms, X, Y - up);
  cym.to(0); paper.to(0); beams(1);
  // ---- one, two, three, four
  wall.to(LED.wait); rig.to(1); sing.to(0); gtr.to(4); mixed(['down', 'one', 'down']);
  at('ready', 420); at('blink', 130); at('ready', 260);
  for (let i = 0; i < 4; i++) { at('apart', 190); wall.to(LED.count + i); if (i > 1) gtr.to(0); at('click', 270); }
  // ---- the song: every hit moves something
  let bar = 0;
  /** Half a second of it: `a` with the left, `b` with the right. */
  const beat = (a: Name, b: Name, up: Name, ms: number, crash: 0 | 1 | 2 | 3, sugar = false) => {
    const k = bar++;
    wall.to(LED.song + (k % 6)); rig.to(2 + (k % 3)); sing.to(k % 4 < 2 ? 1 : 2); gtr.to(1 + (k % 2)); mixed(k % 4 === 3
      ? ['up', 'one', 'clap']
      : ['dip', 'one', 'dip', 'clap'], s.now(), k >> 2); beams(k);
    if (crash & 1) cym.to(3); at(a, ms * 0.5); cym.to(sugar ? 8 : 0);
    fans.forEach((f, i) => { if (k % 4 !== 3) f.to(FANS.indexOf(i % 3 === (k >> 2) % 3 ? 'one' : 'down')); });
    if (crash & 2) cym.to(6); else if (sugar) cym.to(9); at(b, ms * 0.35); if (crash & 2) cym.to(0); at(up, ms * 0.15);
  };
  for (let i = 0; i < 8; i++) beat(i % 4 === 0 ? 'cu' : 'hu', i % 4 === 2 ? 'uc' : 'uh', 'ready', 500, i % 4 === 0 ? 1 : i % 4 === 2 ? 2 : 0);
  // ---- all alone: faster and faster
  sing.to(3); gtr.to(4); all('one');
  let k = 0;
  for (let ms = 185; ms > 62; ms *= 0.945, k++) {
    if (k % 3 === 0) { wall.to(LED.loud + Math.min(3, k >> 2) - (k % 2 && k > 11 ? 1 : 0)); rig.to(k > 13 ? 5 + ((k / 3) % 2) : 5); beams(k); }
    if (k % 2 === 0) fans.forEach((f, i) => f.to(FANS.indexOf(k < 8 ? ((i + (k >> 1)) % 2 ? 'dip' : 'down') : (i + (k >> 1)) % 2 ? 'up' : 'clap')));
    const crash = k % 5 === 4; if (crash) cym.to(k % 2 ? 6 : 3);
    at(crash ? (k % 2 ? 'uc' : 'cu') : k > 12 ? (k % 2 ? 'wild1' : 'wild0') : k % 2 ? 'uh' : 'hu', ms); if (crash) cym.to(0);
  }
  for (let i = 0; i < 8; i++) { if (i % 4 === 0) { cym.to(i % 8 ? 7 : 5); wall.to(LED.loud + 3 - ((i >> 2) % 2)); } at(i % 2 ? 'wild1' : 'wild0', 62); }
  // ---- there it goes, up over the roof
  const gone = s.now(); cym.to(0);
  for (let i = 0; i < 16; i++) fly.push([gone + i * 40, cx + 6 + Math.round(i * 0.8), F - 14 - i * 6, 1 + (i % 4)]);
  fly.push([gone + 640, cx + 18, F - 110, 0]);
  for (let i = 0; i < 5; i++) at(i % 2 ? 'lost1' : 'lost0', 95 + i * 22);
  wall.to(LED.moment); rig.to(1); all('down'); sing.to(0); gtr.to(4);
  at('what', 420); at('oh', 760); wall.to(LED.moment + 1); at('upLook', 420); at('lost0', 200); all('one'); wall.to(LED.moment + 2); at('low', 220);
  // ---- off the stage, head over heels
  all('up'); rig.to(7);
  for (let i = 0; i < 26; i++) {
    X++;
    Y = Math.max(-1e3, Y + (i < 7 ? -3 + (i >> 2) : i < 10 ? 0 : i < 14 ? 1 : 3));
    if (Y > CARRY) Y = CARRY;
    at(i > 21 ? 'back0' : (['leap', 't1', 't2', 't3'] as const)[Math.floor(i / 3.6) % 4], 34);
  }
  while (Y < CARRY) { Y = Math.min(CARRY, Y + 3); at('back0', 34); }
  // ---- along the first row on their hands
  const end = seats[0] + 16;
  for (let i = 0; X > end; i++) {
    X--;
    if (i % 4 === 0) {
      wall.to(LED.moment + ((i / 4) % 3));
      rig.to(X > cx + 14 ? 7 : X > cx - 4 ? 8 : X > cx - 20 ? 9 : 10);
      fans.forEach((f, q) => f.to(FANS.indexOf(q === 0 ? 'treat' : Math.abs(seats[q] + 7 - X) < 13 ? 'up' : (q + (i >> 2)) % 2 ? 'clap' : 'dip')));
    }
    at((i >> 2) % 2 ? 'back0' : 'back1', 52, [0, 0, 1, 2, 2, 1][(i >> 1) % 6]);
  }
  rig.to(10); at('t3', 90); at('sees', 620); fans[0].to(FANS.indexOf('one')); at('won', 360); all('up'); sing.to(4); gtr.to(3); at('wonHigh', 100, 2); at('wonHigh', 120, 3); at('won', 160); at('wonHigh', 100, 2); at('wonHigh', 120, 3); at('won', 240);
  // ---- one, two, and up
  Y += 2; at('won', 160); rig.to(9);
  const from = X, far = cx - from;
  for (let i = 1; i <= far; i++) { // thrown: up and over in an arc, down onto the seat
    X++; const t = i / far, y = Math.round(CARRY + 2 + (F - CARRY - 2) * t - 26 * 4 * t * (1 - t) * 0.62); Y += Math.max(-3, Math.min(3, y - Y));
    if (i === far >> 1) { rig.to(1); all('clap'); }
    at(i > far - 5 ? 'wonHigh' : (['leap', 't3', 't2', 't1'] as const)[Math.floor(i / 4) % 4], 30);
  }
  while (Y !== F) { Y += Math.max(-3, Math.min(3, F - Y)); at('wonHigh', 34); }
  // ---- on with the song, with what there is
  at('low', 160); rig.to(2); at('cready', 300);
  for (let i = 0; i < 6; i++) beat(i % 4 === 0 ? 'ccu' : 'chu', i % 4 === 2 ? 'cuc' : 'cuh', 'cready', 460, i % 4 === 0 ? 1 : i % 4 === 2 ? 2 : 0, true);
  all('up'); sing.to(2); gtr.to(4);
  for (let i = 0; i < 9; i++) { if (i % 3 === 0) wall.to(LED.loud + 1 + i / 3); if (i % 3 === 0) cym.to(8 + (i % 2)); at(i % 2 ? 'cuh' : 'chu', 72); }
  at('cready', 260);
  // ---- and
  const shot = s.now(); [1, 2, 3, 4, 5, 6, 7].forEach((n, i) => paper.to(n, shot + [0, 90, 190, 310, 480, 700, 980][i])); paper.to(0, shot + 1350);
  cym.to(7); rig.to(6); wall.to(LED.end); gtr.to(3); sing.to(5); beams(0);
  at('ccc', 220); cym.to(10); wall.to(LED.end + 1); beams(2); at('ccc', 260); gtr.to(2); cym.to(0); wall.to(LED.end); beams(4); mixed(['up', 'clap']); at('cheer', 300); wall.to(LED.end + 1); at('high', 90, 2); at('high', 130, 3); at('high', 90, 2); wall.to(LED.end); at('low', 120); mixed(['clap', 'up']); at('high', 90, 2); at('high', 130, 3); at('high', 90, 2); wall.to(LED.end + 1); at('cheer', 320);
  // ---- a bow
  wall.to(LED.thanks); rig.to(2); at('still', 200); sing.to(6); gtr.to(5); mixed(['clap', 'up', 'one']); at('bow', 760); mixed(['up', 'clap', 'one']); sing.to(4); gtr.to(0); at('still', 260); mixed(['clap', 'up', 'one']); at('bow', 420); sing.to(5); at('still', 180);
  // ---- the churro has done its work
  rig.to(1); mixed(['down', 'clap']); sing.to(0);
  for (const n of ['eat3', 'eat2', 'eat1', 'eat0'] as const) { at(n, n === 'eat3' ? 380 : 240); at(n === 'eat0' ? 'chew0' : n, 130); }
  // ---- and what goes up
  const fall = s.now() + 260; for (let i = 0; i < 9; i++) fly.push([fall + i * 42, cx + 9 - i, F - 58 + i * 6, 1 + (i % 4)]);
  for (let i = 0; i < 3; i++) { at('chew1', 110); at('chew0', 110); }
  all('down');
  fly.push([fall + 380, cx + 2, F - 15, 2], [fall + 440, cx + 5, F - 18, 3], [fall + 500, cx + 8, F - 17, 4], [fall + 560, cx + 10, F - 13, 1], [fall + 620, cx + 11, F - 8, 2], [fall + 680, cx + 11, F - 3, 3], [fall + 1560, cx, F - 20, 0]);
  gtr.to(4); wall.to(LED.wait + 1); at('ouch', fall + 700 - s.now()); at('ouch', 260); at('still', 160); at('found', 440); at('got', 260); at('ready', 340);

  const crab = s.part(), dur = crab.dur, drawn = band(r);
  const leans: [number, number][] = [[-30, -6], [-20, 4], [-8, 14], [4, 24], [14, 32]];
  const long = leans.map(([a, b]) => upward([[a, CYAN[2]], [b, NEON[1]]]));
  const set = (list: Px[], t: { beats: Beat[] }) => act(list, inOrder(t.beats), dur);
  const c0 = [drums(0, 0), drums(0, 0), drums(0, 0), drums(1, 0), drums(2, 0), drums(2, 0), drums(0, 2), drums(1, 2), drums(0, 0, 1), drums(0, 0, 2), drums(2, 1)];
  return [
    set(long, sky[0]), set(long, sky[1]), set(SHOWS(), wall), set(RIGS(), rig), set(c0, cym), set(drawn.singer, sing), set(drawn.guitar, gtr), act(STICKS(), inOrder(fly), dur), ...fans.map((f, i) => set(fan(r, i), f)), set([0, 1, 2, 3, 4, 5, 6, 7].map((n) => cannon(n, seed + 3)), paper), crab,
  ];
}

/* ------------------------------------------------------------------ the field */
type Lines = (px: Px, front: Px, parts: Part[], late: Part[], r: Dice, x0: number, n: number) => void;
const stand = (front: Px, p: Px, x: number): void => lay(front, p, x, top - 16);
const move = (parts: Part[], r: Dice, type: 'bob' | 'hop' | 'pace' | 'sway', p: Px, x: number, dur: number): void => {
  parts.push({ type, px: p, x, y: top - 16, dur: T(dur + r() * 0.3), delay: T(-r() * dur), ...(type === 'sway' ? { amp: 1 } : {}) });
};

const TACO = [
  '......ggGgg......', '...rgGggrgGgg....', '..gGgrgggGgrgg...', '.ggaaaaaaaaaggg..', '.aabbbbbbbbbaag..', 'aabbbbbbbbbbbbaa.', 'abbbbcbbbbbcbbba.',
  'abbbbbbbbbbbbbbaa', 'abbcbbbbcbbbbcbba', '.aaaaaaaaaaaaaaa.',
];
const CUP = [
  '......ss.', '.....ss..', '.....ss..', '..ttttt..', '.ttttttt.', 'ttttttttt', '.cWccccC.', '.cWccccC.', '.cWccccC.', '.cWccccC.', '..ccccC..',
  '..cckcC..', '..kckck..', '..ckckc..', '...kck...',
];
/** A truck that sells from its side, 82 wide with those who wait. */
const truck: Lines = (px, front, parts, late, r, x0, n) => {
  const taco = n % 2 === 0, [body, shade, lite] = taco ? [CYAN[2], CYAN[1], CYAN[4]] : [CORAL[3], CORAL[2], WHITE], x = x0 + 1, y = top - 33, trim = taco ? CORAL[2] : CYAN[2];
  // the box, the cab in front of it
  px.rect(x, y, 46, 28, body).hline(x + 1, y - 1, 44, lite).rect(x, y + 17, 46, 3, lite).rect(x, y + 20, 46, 8, shade).vline(x + 45, y + 1, 26, shade);
  px.rect(x + 46, y + 7, 12, 21, body).rect(x + 46, y + 20, 12, 8, shade).rect(x + 46, y + 17, 12, 3, lite); for (let i = 0; i < 6; i++) px.hline(x + 46, y + 1 + i, 4 + i, body);
  px.rect(x + 48, y + 7, 8, 9, STEEL[3])
    .rect(x + 49, y + 8, 6, 7, CYAN[4]).line(x + 50, y + 13, x + 53, y + 9, WHITE).rect(x + 56, y + 19, 2, 3, NEON[2])
    .rect(x + 56, y + 25, 3, 2, STEEL[2]);
  px.rect(x - 1, y + 25, 2, 2, STEEL[2]).hline(x + 2, y + 28, 54, STEEL[0]);
  for (const wx of [x + 10, x + 47]) px.disc(wx + 0.5, top - 3.5, 4.8, STEEL[0]).disc(wx + 0.5, top - 3.5, 2.4, STEEL[3]);
  // the hatch: somebody in it, an awning over it, a shelf before it
  px.rect(x + 7, y + 3, 28, 13, PEACH[3]).rect(x + 7, y + 3, 28, 2, PEACH[1]);
  for (let i = 0; i < 4; i++) px.rect(x + 9 + i * 3, y + 6, 2, 3, [NEON[1], CORAL[2], CYAN[3], PEACH[0]][i]); // jars
  const cook = person(student(r, OUTFITS[taco ? 0 : 3]), { head: 'chef', body: 'apron', face: 'laugh', line }), half = new Px(15, 13); for (let j = 0; j < 13; j++) for (let i = 0; i < 15; i++) half.set(i, j, cook.get(i, j));
  parts.push({ type: 'bob', px: half, x: x + 20, y: y + 2, dur: T(1.7 + r() * 0.5) });
  const shelf = new Px(34, 4); shelf.rect(1, 1, 32, 2, STEEL[3]).hline(1, 2, 32, STEEL[1]); parts.push({ type: 'bob', px: shelf, x: x + 4, y: y + 14, dur: 900 }); // before the cook, and still
  for (let i = 0; i < 32; i++) for (let q = 0; q < 6; q++) px.set(x + 5 + i - 0, y - 1 + q - 1, i % 8 < 4 ? (q > 3 ? CORAL[1] : trim) : q > 3 ? PEACH[1] : WHITE);
  for (let i = 0; i < 32; i++) if (i % 4 && i % 4 < 3) px.set(x + 5 + i, y + 4, i % 8 < 4 ? CORAL[1] : PEACH[1]);
  px.rect(x + 38, y + 4, 6, 11, WOOD[2])
    .rect(x + 39, y + 5, 4, 9, PEACH[3]); for (let i = 0; i < 4; i++) px.set(x + 39, y + 6 + i * 2, [CORAL[1], NEON[0], CYAN[1], CORAL[2]][i])
      .hline(x + 41, y + 6 + i * 2, 2, STEEL[2]); // what there is
  // and what it is known for, on the roof
  px.vline(x + 20, y - 5, 4, STEEL[1]).vline(x + 26, y - 5, 4, STEEL[1]);
  if (taco) parts.push({
    type: 'sway',
    px: new Px(19, 12).sprite(TACO, { a: '#C98F2F', b: '#F2C765', c: '#D9A544', g: '#6FAE4E', G: '#9CCB62', r: CORAL[1] }, 1, 1).outline(line),
    x: x + 14, y: y - 16, amp: 1, dur: 3.1,
  });
  else parts.push({
    type: 'sway', px: new Px(11, 17).sprite(CUP, { s: CYAN[2], t: WHITE, c: '#E8B48E', C: '#D49B75', W: PEACH[2], k: '#7A564C' }, 1, 1).outline(line),
    x: x + 18, y: y - 19, amp: 1, dur: 3.1,
  });
  late.push({ type: 'puff', px: one(['.aa.', 'aaaa', '.aa.'], { a: '#FFFFFFcc' }), x: x + 38, y: y - 5, rise: 16, drift: 5, dur: 4.4, delay: T(-r() * 4), at: 0.4 });
  // those who wait, and one who is served
  const food = (p: Px, X: number, Y: number) => {
    if (taco) p.sprite(['gGg', 'bbb', '.a.'], { g: '#6FAE4E', G: CORAL[1], b: '#F2C765', a: '#C98F2F' }, X, Y); else p.sprite(['.s.', 'ttt', 'ccc', 'kck'], { s: CYAN[1], t: WHITE, c: '#E8B48E', k: '#7A564C' }, X, Y);
  };
  stand(front, guest(r, { face: 'laugh', right: 'fore', beside: 2, extra: (p) => food(p, 13, taco ? 9 : 8) }), x + 60);
  move(parts, r, 'sway', guest(r, { face: 'up', left: r() < 0.5 ? 'hip' : 'down' }), x + 18 + Math.floor(r() * 6), 3);
};

/** A kiosk in the shape of a lemon, 44 wide. */
const lemon: Lines = (px, _front, parts, _late, r, x0) => {
  const m = x0 + 16, cy = top - 14;
  px.ellipse(m + 0.5, cy + 0.5, 15.4, 14.6, (x, y) => { const d = (x - m) * 0.6 + (y - cy) * 0.8; return d < -10 ? LEMON[3] : d < 3 ? LEMON[2] : d < 9 ? LEMON[1] : LEMON[0]; })
    .rect(m - 2, cy - 17, 5, 4, LEMON[1]).rect(m - 1, cy - 18, 3, 1, LEMON[0]).rect(m - 11, top - 1, 23, 2, LEMON[0]);
  px.sprite(['..aaa..', '.aAAAa.', 'aAAAAAa', '.aaaaa.'], { a: FROND[1], A: FROND[2] }, m + 3, cy - 20);
  for (const [dx, dy] of [[-9, -5], [-6, -9], [11, -2], [9, 6], [-11, 5]]) px.set(m + dx, cy + dy, LEMON[0]);
  px.rect(m - 8, cy - 5, 17, 11, PEACH[3]).hline(m - 8, cy - 5, 17, PEACH[1]);
  lay(px, (() => {
    const p = guest(r, { face: 'laugh', pal: student(r, OUTFITS[1]), on: 'bucket', tint: [WHITE, '#DED7E6'] }), h = new Px(15, 13);
    for (let j = 0; j < 13; j++) for (let i = 0; i < 15; i++) h.set(i, j, p.get(i, j));
    return h;
  })(), m - 7, cy - 7);
  px.rect(m - 10, cy + 6, 21, 2, WHITE)
    .hline(m - 10, cy + 7, 21, PEACH[1]).rect(m + 4, cy + 1, 4, 5, CYAN[4]).rect(m + 4, cy + 3, 4, 3, LEMON[2]).set(m + 8, cy + 3, CYAN[3])
    .rect(m - 8, cy + 3, 2, 3, LEMON[2]);
  move(parts, r, 'bob', guest(r, { right: 'hold', extra: (p) => p.sprite(['..s', 'aaa', 'yyy', 'yyy'], { s: CORAL[1], a: CYAN[4], y: LEMON[2] }, 8, 9) }), x0 + 29, 2.2);
};

const CAB = ['..aaa..', '.aaaaa.', 'aaaaaaa', '...b...', '.h.b.g.', '.s.b.s.', 'CCCCCCC', 'ccccccc', '.ccccc.', '..ddd..'];
/** The big wheel, 70 wide and 78 high: eight drawings, each a little further round. */
const wheel: Lines = (px, front, parts, _late, r, x0) => {
  const m = x0 + 34, R = 28, cy = top - 41, N = 10, FR = 8;
  for (const s of [-1, 1]) for (let k = 0; k < 2; k++) px.line(m + k, cy, m + s * 16 + k, top, k ? STEEL[1] : STEEL[3]);
  px.hline(m - 10, top - 14, 21, STEEL[2]).rect(m - 19, top - 1, 39, 2, STEEL[2]).hline(m - 19, top - 1, 39, STEEL[3]);
  for (let of = 0; of < FR; of++) {
    const p = new Px(R * 2 + 12, R * 2 + 16), c = R + 5, a0 = (of / FR) * ((Math.PI * 4) / N);
    for (let q = 0; q < N; q++) { const a = a0 + (q / N) * Math.PI * 2; p.line(c, c, c + Math.cos(a) * R, c + Math.sin(a) * R, q % 2 ? STEEL[2] : STEEL[3]); }
    for (const [rad, col] of [[R, CYAN[2]], [R - 3, CYAN[3]], [9, CORAL[2]]] as [number, string][]) for (let q = 0; q < 240; q++) p.set(c + Math.cos((q / 120) * Math.PI) * rad, c + Math.sin((q / 120) * Math.PI) * rad, col);
    p.disc(c + 0.5, c + 0.5, 4.4, CORAL[1]).disc(c + 0.5, c + 0.5, 2.4, NEON[2]);
    for (let q = 0; q < N * 2; q++) { const a = a0 + ((q + 0.5) / (N * 2)) * Math.PI * 2; if ((q + of) % 2) p.set(c + Math.cos(a) * (R - 1.5), c + Math.sin(a) * (R - 1.5), NEON[3]); }
    for (let q = 0; q < N; q++) {
      const a = a0 + (q / N) * Math.PI * 2, X = Math.round(c + Math.cos(a) * R), Y = Math.round(c + Math.sin(a) * R), k = q % 2;
      p.sprite(CAB, k
        ? { a: CORAL[1], b: STEEL[1], h: '#7B5236', g: STEEL[0], s: SKINS[1], d: CORAL[0], c: CORAL[1], C: CORAL[3] }
        : { a: NEON[0], b: STEEL[1], h: STEEL[0], g: '#A0714A', s: SKINS[0], d: NEON[0], c: NEON[1], C: NEON[2] }, X - 3, Y - 2);
    }
    parts.push({ type: 'frame', px: p, x: m - c, y: cy - c, of, n: FR, dur: 6.4 });
  }
  px.rect(m + 19, top - 15, 11, 16, CORAL[3])
    .rect(m + 19, top - 15, 11, 2, CORAL[1]).rect(m + 21, top - 11, 7, 5, PEACH[3]).vline(m + 29, top - 13, 14, CORAL[2])
    .rect(m + 18, top - 17, 13, 2, WHITE); // tickets
  stand(front, guest(r, { face: 'up', left: 'reach' }), x0 + 6);
};

/** Chairs on chains, flying round a pole, 62 wide and 70 high. */
const swing: Lines = (px, _front, parts, _late, r, x0) => {
  const m = x0 + 30, y0 = top - 60, N = 7, FR = 6, riders = Array.from({ length: N }, () => ({
    e: pick(r, ['#5B4030', '#7B5236', '#A0714A', ...DYED]), s: pick(r, SKINS), j: pick(r, [NEON[1], CORAL[1], WHITE, '#8E7CC0']), p: '#6F8FB8',
  }));
  px.rect(m - 2, y0 + 12, 5, 48, WHITE)
    .vline(m + 2, y0 + 12, 48, PEACH[1]); for (let y = 0; y < 44; y++) px.set(m - 2 + (y % 5), y0 + 13 + y, CORAL[2]).set(m - 2 + ((y + 1) % 5), y0 + 13 + y, CORAL[2]);
  px.rect(m - 11, top - 3, 23, 4, STEEL[2]).hline(m - 11, top - 3, 23, STEEL[3]).rect(m - 6, top - 7, 13, 4, CYAN[2]).hline(m - 6, top - 7, 13, CYAN[3]);
  for (let of = 0; of < FR; of++) {
    const p = new Px(64, 52), c = 31, a0 = (of / FR) * ((Math.PI * 2) / N),
      order = Array.from({ length: N }, (_, q) => ({ q, a: a0 + (q / N) * Math.PI * 2 })).sort((s, t) => Math.sin(s.a) - Math.sin(t.a));
    const seat = ({ q, a }: { q: number; a: number }) => {
      const x1 = c + Math.cos(a) * 16, y1 = 13 + Math.sin(a) * 2, x2 = Math.round(c + Math.cos(a) * 25), y2 = Math.round(35 + Math.sin(a) * 6), w = riders[q];
      p.line(x1 - 1, y1, x2 - 2, y2, STEEL[2]).line(x1 + 1, y1, x2 + 2, y2, STEEL[2]);
      const b = new Px(7, 11).sprite(['.eee.', 'eeeee', 'ksksk', '.sss.', 'jjjjj', 'aaaaa', '.p.p.', '.b.b.'], { ...w, a: CORAL[0], k: w.s, b: WHITE }, 1, 1).outline(line);
      lay(p, b, x2 - 3, y2 - 3);
    };
    order.filter((o) => Math.sin(o.a) < 0).forEach(seat);
    const roof = new Px(p.w, p.h);
    for (let y = 0; y < 13; y++) {
      const hw = y < 9 ? Math.round(4 + (y / 9) * 16) : 20;
      for (let x = -hw; x <= hw; x++) {
        const seg = Math.floor((Math.asin(Math.max(-1, Math.min(1, x / (hw + 0.5)))) / Math.PI + 0.5) * 7 + of / 3) % 2;
        roof.set(c + x, 1 + y, y > 10 ? (((x + 40 + of * 2) >> 2) % 3 ? CORAL[1] : NEON[3]) : seg ? (x > hw * 0.5 ? CYAN[1] : CYAN[2]) : x > hw * 0.5 ? PEACH[2] : WHITE);
      }
    }
    lay(p, roof.outline(line), 0, 0); p.rect(c - 1, 0, 3, 1, NEON[1]);
    order.filter((o) => Math.sin(o.a) >= 0).forEach(seat);
    parts.push({ type: 'frame', px: p, x: m - c, y: y0, of, n: FR, dur: 2.1 });
  }
};

/** Everybody dances to something else: headphones, 60 wide, and the one who plays for them. */
const disco: Lines = (px, _front, parts, late, r, x0) => {
  const m = x0 + 14, sets = shuffled(r, [[CORAL[2], CORAL[1]], [CYAN[2], CYAN[1]], [NEON[1], NEON[0]]]);
  // the sign: a pair of headphones as big as a door
  px.vline(m - 12, top - 40, 41, STEEL[2]).vline(m + 12, top - 40, 41, STEEL[2]).hline(m - 12, top - 41, 25, STEEL[3]);
  px.sprite([
    '....aaaaaaa....', '..aaabbbbbaaa..', '.aab.......baa.', '.ab.........ba.', 'aa...........aa', 'ccc.........ccc', 'cCcc.......ccCc',
    'cCCc.......cCCc', 'cCcc.......ccCc', 'ccc.........ccc',
  ], { a: STEEL[1], b: STEEL[2], c: CORAL[1], C: CORAL[3] }, m - 7, top - 39);
  lay(px, guest(r, { face: 'laugh', on: 'phones', tint: sets[0], left: 'hold', right: 'up' }), m - 7, top - 24);
  px.rect(m - 13, top - 12, 27, 13, STEEL[1])
    .hline(m - 13, top - 12, 27, STEEL[3]).rect(m - 11, top - 9, 23, 8, '#8E7CC0'); for (let i = 0; i < 7; i++) px.vline(m - 10 + i * 3, top - 3 - ((i * 5 + 2) % 5), 1 + ((i * 5 + 2) % 5), CYAN[3])
      .set(m - 9 + i * 3, top - 3, NEON[2]);
  for (const s of [-9, 5]) px.hline(m + s, top - 13, 5, INK).hline(m + s + 1, top - 14, 3, STEEL[1]).set(m + s + 2, top - 13, CORAL[2]);
  const looks: Guest[] = [{ left: 'up', right: 'hip', face: 'laugh' }, { left: 'hip', right: 'wave' }, { left: 'out', right: 'up', face: 'up' }];
  shuffled(r, looks).forEach((look, i) => {
    move(parts, r, (['bob', 'hop', 'sway'] as const)[i], guest(r, { ...look, on: 'phones', tint: sets[i] }), x0 + 27 + i * 14 - (i === 2 ? 1 : 0), [0.9, 1.6, 2.3][i]);
    late.push({ type: 'blink', px: one(['.a', 'a.', 'a.', '.a'], { a: sets[i][0] }), x: x0 + 27 + i * 14, y: top - 11, dur: T(0.8 + i * 0.3) });
  });
};

/** A frame to stand in and somebody with a camera, 50 wide. */
const photo: Lines = (px, front, parts, late, r, x0) => {
  const x = x0 + 1, y = top - 28;
  px.rect(x, y, 30, 25, WHITE).rect(x + 3, y + 3, 24, 16, PEACH[1]); // like a print that has just come out
  for (let j = 0; j < 16; j++) for (let i = 0; i < 24; i++) px.set(x + 3 + i, y + 3 + j, j < 5
    ? CYAN[4]
    : j < 8 ? CYAN[3] : Math.hypot(i - 17, j - 13) < 5 ? NEON[2] : j < 12 ? PEACH[2] : CORAL[4]);
  px.rect(x + 11, y + 21, 8, 1, STEEL[3])
    .set(x + 4, y + 21, CORAL[1]).set(x + 25, y + 21, CYAN[1]).vline(x + 3, y + 25, 4, WOOD[1]).vline(x + 26, y + 25, 4, WOOD[1])
    .vline(x + 4, y + 25, 4, WOOD[2]).vline(x + 25, y + 25, 4, WOOD[2]);
  move(parts, r, 'bob', guest(r, { face: 'laugh', on: 'shades', left: 'up', right: 'down' }), x + 1, 1.8);
  move(parts, r, 'sway', guest(r, { face: 'laugh', on: pick(r, ['cowboy', 'halo', 'bucket'] as const), left: 'down', right: 'wave' }), x + 14, 2.4);
  stand(front, guest(r, { face: 'left', left: 'fore', right: 'back', extra: (p) => p.rect(0, 8, 3, 5, STEEL[1]).rect(0, 9, 1, 3, CYAN[3]) }), x0 + 33);
  late.push({ type: 'blink', px: one(['..a..', '..a..', 'aabaa', '..a..', '..a..'], { a: NEON[3], b: WHITE }), x: x0 + 30, y: top - 12, dur: 3.4, delay: T(-r() * 3) });
};

/** A swimming ring in the shape of a flamingo, far from any water, and a ball that never lands. 46 wide. */
const pool: Lines = (_px, front, parts, _late, r, x0) => {
  move(parts, r, 'sway', guest(r, {
    on: 'shades', face: 'laugh', left: 'up', right: 'up', beside: 6, pal: student(r, OUTFITS[3]),
    extra: (p) => p.sprite([
      '............ppp..', '...........pPpkp.', '...........pp.pwk', '...........pp..k.', '............pp...', '..ppp...pppppp...',
      'pppPPPPPPPPpppp..', 'ppppppppppppppp..', '.qqppppppppppq...', '..qqqqqqqqqqq....',
    ], { p: PINK, P: '#FAC3D4', q: '#D96F93', k: INK, w: WHITE }, 1, 6),
  }), x0 + 1, 2.6);
  const ball = new Px(11, 11); ball.disc(5.5, 5.5, 4.6, (x, y) => {
    const k = Math.floor(((Math.atan2(y - 3, x - 3) + Math.PI) / (Math.PI * 2)) * 12) % 3;
    return k === 0 ? CYAN[2] : k === 1 ? WHITE : NEON[1];
  }); ball.outline(line);
  parts.push({ type: 'hop', px: ball, x: x0 + 24, y: top - 34, dur: 1.5, delay: T(-r()) });
  stand(front, guest(r, { left: 'high', right: 'high', face: 'up' }), x0 + 29);
};

/** Shirts dyed in spirals on a line, 56 wide, and whoever dyes them. */
const shirts: Lines = (px, front, parts, _late, r, x0) => {
  for (const x of [x0 + 2, x0 + 50]) px.vline(x, top - 34, 35, WOOD[2]).vline(x + 1, top - 34, 35, WOOD[0]);
  for (let i = 0; i < 48; i++) px.set(x0 + 3 + i, top - 32 + Math.round(2.4 * Math.sin((i / 47) * Math.PI)), WOOD[1]);
  const pairs = shuffled(r, [[CYAN[2], WHITE, NEON[1]], [CORAL[1], PEACH[2], NEON[2]], ['#8E7CC0', CYAN[3], WHITE], [PINK, NEON[2], CORAL[1]]]);
  for (let i = 0; i < 3; i++) {
    const p = new Px(16, 17), [a, b, c] = pairs[i];
    for (let y = 0; y < 14; y++) for (let x = 0; x < 13; x++) {
      if (y < 5 ? false : x < 3 || x > 9) continue; if (y === 0 && x > 4 && x < 8) continue; if (y === 4 && (x === 0 || x === 12)) continue;
      const X = x - 6, Y = y - 7, k = Math.floor((Math.atan2(Y, X) / (Math.PI * 2)) * 3 + Math.hypot(X, Y) / 3.1 + 9) % 3;
      p.set(1 + x, 2 + y, [a, b, c][k]);
    }
    p.outline(line).set(3, 1, NEON[1]).set(11, 1, NEON[1]);
    parts.push({ type: 'sway', px: p, x: x0 + 4 + i * 15 + (i === 2 ? 1 : 0), y: top - 32 + (i === 1 ? 2 : 1), amp: i === 1 ? 2 : 1, dur: T(2.3 + r()), delay: T(-r() * 2) });
  }
  for (const [i, c] of [CYAN[2], CORAL[2], NEON[1]].entries()) px.rect(x0 + 6 + i * 9, top - 4, 7, 5, STEEL[3])
    .hline(x0 + 6 + i * 9, top - 5, 7, c).hline(x0 + 7 + i * 9, top - 4, 5, c); // tubs of dye
  stand(front, guest(r, { left: 'fore', right: 'hip', face: 'smile' }), x0 + 34);
};

/** Slender fan palms with small lights wound round them, 74 wide, a hammock between. */
const palms: Lines = (px, front, parts, _late, r, x0, n) => {
  const xs = [x0 + 15, x0 + 57], talls = [58 + Math.floor(r() * 8), 50 + Math.floor(r() * 9)]; if (n % 2) talls.reverse();
  xs.forEach((x, i) => {
    const tall = talls[i], lean = (i ? 1 : -1) * 2, at = (y: number) => x + Math.round(lean * (y / tall) ** 2);
    for (let y = 0; y < tall; y++) {
      const w = y < 3 ? 5 : y < 20 ? 4 : 3;
      for (let k = 0; k < w; k++) px.set(at(y) - 1 + k - (y < 3 ? 1 : 0), top - y, k === 0 ? WOOD[3] : k === w - 1 ? WOOD[0] : y % 4 === 0 ? WOOD[1] : WOOD[2]);
    }
    for (let of = 0; of < 2; of++) {
      const p = new Px(9, 40);
      for (let y = 8; y < 38; y++) if (y % 6 === 0) { const c = (y / 6 + of) % 2 ? NEON[3] : CYAN[3]; p.set(3 + ((y / 6) % 3), y, c).set(4 + ((y / 6) % 3), y, c); }
      parts.push({ type: 'frame', px: p, x: x - 4, y: top - 41, of, n: 2, dur: 1.8 });
    }
    const crown = new Px(39, 34), c = 19, y0 = 13;
    for (let q = 0; q < 5; q++) crown.vline(c - 2 + q, y0 + 1, 7 - Math.abs(q - 2) * 2 + 2, q % 2 ? WOOD[1] : WOOD[2]); // last year's leaves
    const fans: [number, number, number][] = [[-15, 3, 0], [15, 4, 0], [-13, -5, 1], [13, -4, 1], [-7, -10, 2], [8, -10, 1], [0, -12, 2], [-10, 9, 0], [11, 9, 0]];
    for (const [dx, dy, sh] of fans) {
      crown.line(c, y0, c + dx * 0.6, y0 + dy * 0.6, FROND[0]);
      for (let q = -3; q <= 3; q++) {
        const a = Math.atan2(dy, dx) + q * 0.3, len = 7 - Math.abs(q) * 0.8, sx = c + dx * 0.45, sy = y0 + dy * 0.45;
        crown.line(sx, sy, sx + Math.cos(a) * len, sy + Math.sin(a) * len * 0.95, FROND[Math.min(3, sh + (q < 0 ? 1 : 0))]);
      }
    }
    const piece = cut(crown, at(tall) - c, top - tall - y0 + 1, line)!;
    parts.push({ type: 'sway', px: piece.px, x: piece.x, y: piece.y, amp: 1, dur: T(3 + r()), delay: T(-r() * 3) });
  });
  const a = xs[0] + 3, b = xs[1] - 2, bed = new Px(b - a + 1, 26), sl = student(r);
  for (let i = 0; i <= b - a; i++) {
    const k = i / (b - a), y = Math.round(3 + 12 * 4 * k * (1 - k)), inn = k > 0.16 && k < 0.84;
    bed.set(i, y, inn ? CORAL[1] : PEACH[2]);
    if (inn) for (let q = 1; q < 5; q++) bed.set(i, y + q, i % 6 < 2 ? NEON[2] : i % 6 < 4 ? CORAL[2] : CYAN[3]);
  }
  bed.sprite(['.eee..............', 'eesss.............', 'ekskse.jjjj.......', 'eeccsjjjjjjjppppp.', '.eee.jjjjjjpppppbb'], { ...sl, c: sl.s }, 9, 10);
  parts.push({ type: 'sway', px: bed.outline(line), x: a, y: top - 27, amp: 2, dur: 3.6, delay: T(-r() * 3) });
  px.rect(x0 + 31, top - 1, 6, 2, WHITE).rect(x0 + 40, top - 2, 3, 3, CYAN[2]);
  if (r() < 0.6) stand(front, guest(r), x0 + 39);
};

/** A cloth on the grass and three on it, 52 wide. */
const picnic: Lines = (px, front, parts, _late, r, x0) => {
  const x = x0 + 1, [a, b] = pick(r, [[CYAN[3], WHITE], [CORAL[3], PEACH[3]], [NEON[2], WHITE]]);
  for (let y = 0; y < 4; y++) for (let i = 0; i < 48; i++) px.set(x + i + (y >> 1), top - 2 + y, ((i >> 2) + (y >> 1)) % 2 ? a : b);
  const sit = (o: Guest) => guest(r, { body: 'sit', ...o });
  const p1 = sit({ left: 'back', right: 'fore', face: 'laugh', extra: (p) => p.sprite(['..s', 'aaa', 'aaa', 'aaa'], { s: WHITE, a: CORAL[2] }, 11, 9) }),
    p2 = sit({ left: 'back', right: 'hold' });
  lay(front, p1, x + 1, top - 17);
  const flip = new Px(p2.w, p2.h); for (let j = 0; j < p2.h; j++) for (let i = 0; i < p2.w; i++) flip.set(p2.w - 1 - i, j, p2.get(i, j)); lay(front, flip, x + 32, top - 17);
  front.sprite(['...www...', '..wcccw..', '.wcrcrcw.', '.wccrccw.', '..wwwww..'], { w: PEACH[1], c: '#F2C765', r: CORAL[1] }, x + 19, top - 4)
    .sprite(['bb', 'bB', 'bb'], { b: CYAN[2], B: CYAN[4] }, x + 30, top - 3); // a pizza, a can
  const w = student(r), q = new Px(24, 9).sprite([
    '................pp..', '.eee............pp..', 'eesss...jjj....pp.b.', 'eskskssjjjjjjpppppb.', '.sscss.jjjjjjppppp..',
  ], { ...w, k: '#2B2F3A' }, 2, 2)
    .outline(line); // flat on the front, feet in the air
  if (r() < 0.5) parts.push({ type: 'bob', px: q, x: x + 12, y: top - 11, dur: 1.6 }); else move(parts, r, 'bob', guest(r, {
    left: 'up', right: 'up', face: 'laugh', extra: (p) => { glow(p, 0, 7, 0); glow(p, 14, 7, 0, CYAN[3]); },
  }), x + 14, 1.1);
};

/** Behind the faders, under an awning, 42 wide. */
const mixer: Lines = (px, _front, parts, late, r, x0) => {
  const x = x0 + 2;
  for (const q of [x + 1, x + 33]) px.vline(q, top - 30, 31, STEEL[3]).vline(q + 1, top - 30, 31, STEEL[1]);
  for (let y = 0; y < 8; y++) {
    const hw = 8 + Math.round(11 * (y / 7) ** 0.8);
    for (let i = -hw; i <= hw; i++) px.set(x + 17 + i, top - 38 + y, y > 6 ? CYAN[0] : i > hw * 0.35 ? CYAN[1] : i < -hw * 0.5 ? CYAN[3] : CYAN[2]);
  }
  lay(px, guest(r, { on: 'phones', tint: TINTS[2], left: 'fore', right: 'fore' }), x + 10, top - 25);
  px.rect(x + 3, top - 10, 30, 11, STEEL[1])
    .hline(x + 3, top - 10, 30, STEEL[3]).rect(x + 5, top - 7, 26, 7, STEEL[2]).vline(x + 13, top - 7, 7, STEEL[1])
    .vline(x + 22, top - 7, 7, STEEL[1]);
  for (let of = 0; of < 3; of++) {
    const p = new Px(28, 3);
    for (let i = 0; i < 13; i++) p.set(1 + i * 2, (i * 3 + of * (1 + (i % 2))) % 3, i % 4 === of ? CORAL[1] : i % 3 ? NEON[2] : CYAN[3]);
    parts.push({ type: 'frame', px: p, x: x + 4, y: top - 13, of, n: 3, dur: 1.2 });
  }
  late.push({ type: 'blink', px: one(['aa'], { a: NEON[2] }), x: x + 8, y: top - 5, dur: 0.9 }, { type: 'blink', px: one(['aa'], { a: CORAL[1] }), x: x + 17, y: top - 4, dur: 1.3 });
};

/** A tube man, 36 wide: a fan blows him up and he does what he can. */
const tube: Lines = (px, _front, parts, _late, _r, x0, n) => {
  const m = x0 + 18, [a, b] = [[NEON[1], NEON[0]], [CYAN[2], CYAN[1]], [CORAL[2], CORAL[1]]][n % 3];
  px.rect(m - 5, top - 6, 11, 7, STEEL[1]).hline(m - 5, top - 6, 11, STEEL[3]).rect(m - 3, top - 4, 7, 3, STEEL[0]);
  const sweep: [number, number, number][] = [[0, 0, 0], [5, 2.4, 1], [2, -3, 2], [-5, -2, 1], [-2, 3, 0]];
  sweep.forEach(([lean, wave, arms], of) => {
    const p = new Px(42, 56), foot = 54, tall = 46, X = (y: number) => 20 + lean * (y / tall) ** 1.6 + wave * Math.sin((y / tall) * Math.PI * 1.7);
    for (let y = 0; y < tall; y++) for (let k = -2; k <= 3; k++) p.set(X(y) + k, foot - y, k > 1 ? b : a);
    const y1 = 31, sx = Math.round(X(y1)); for (const s of [-1, 1]) for (let i = 0; i < 13; i++) {
      const up = [i * 0.9, i * 0.25 + 3 * Math.sin(i / 3), 9 * Math.sin(i / 5) - i * 0.35][(arms + (s > 0 ? 1 : 0)) % 3];
      for (let k = 0; k < 3; k++) p.set(sx + s * (3 + i), foot - y1 - up + k, k === 2 ? b : a);
    }
    for (let i = 0; i < 6; i++) p.vline(Math.round(X(tall)) - 2 + i, foot - tall - 2 - ((i * 7 + of * 3) % 4), 4 + ((i * 7 + of * 3) % 4), i % 2 ? b : a); // hair
    p.outline(line);
    const fx = Math.round(X(39)), fy = foot - 40; p.rect(fx - 1, fy, 2, 2, INK).rect(fx + 2, fy, 2, 2, INK).hline(fx - 1, fy + 4, 5, INK).hline(fx, fy + 5, 3, CORAL[0]);
    parts.push({ type: 'frame', px: p, x: m - 20, y: top - 6 - foot, of, n: 5, dur: 1.7 });
  });
};

/** Somebody on somebody's shoulders, and friends, 46 wide. */
const dance: Lines = (_px, _front, parts, _late, r, x0) => {
  const under = guest(r, { on: 'none', left: 'high', right: 'high' }),
    over = guest(r, { left: 'up', right: 'up', face: 'laugh', extra: (p) => { glow(p, 0, 7, 0); glow(p, 14, 7, 0, CYAN[3]); } }), p = new Px(15, 32);
  lay(p, under, 0, 14); for (let y = 0; y < 15; y++) for (let x = 0; x < 15; x++) p.set(x, y + 4, over.get(x, y)); lay(p, one(['pp...pp', 'p.....p', 'p.....p', 'b.....b'], { p: '#6F8FB8', b: '#EFEAF3' }), 4, 18);
  parts.push({ type: 'bob', px: p, x: x0 + 15, y: top - 30, dur: 1.1 });
  move(parts, r, 'hop', guest(r, { left: 'up', right: 'wave', face: 'laugh', extra: (q) => glow(q, 0, 7, 0, CORAL[3]) }), x0, 1.3);
  move(parts, r, 'bob', guest(r, { left: 'wave', right: 'up', face: 'up', extra: (q) => glow(q, 14, 7, 0) }), x0 + 30, 0.9);
};

const TOTEMS: [string[], Record<string, string>][] = [
  [
    ['....a......', '...aba.....', '..abbba....', '.abbcbba...', '.abcCcba...', 'abbcccbba..', 'abbbcbbba..', '.abbbbba...', '..aaaaa....'],
    { a: '#4F8F52', b: '#CFE08A', c: '#9A6440', C: '#C98F63' },
  ], // an avocado
  [
    ['aaaaaaaaaaa', 'bbcbbbbcbbb', '.bbbbcbbbb.', '..bbbbbbb..', '..bcbbbcb..', '...bbbbb...', '...bbcb....', '....bb.....', '....b......'],
    { a: '#C98F2F', b: '#F2C765', c: CORAL[1] },
  ], // a slice
  [['..aaaaaaa..', '.abbbbbbba.', 'abbkbbbkbba', 'abbkbbbkbba', 'abbbbbbbbba', 'abkbbbbbkba', 'abbkkkkkbba', '.abbbbbbba.', '..aaaaaaa..'], { a: NEON[0], b: NEON[2], k: INK }], // a face
  [['...aa......', '..abba.....', '..abba.aa..', 'aaabbaabba.', 'abbabaabba.', 'abbabbbbba.', '.aabbbbaa..', '...abba....', '...abba....'], { a: '#4F9A86', b: '#8CCBB0' }], // a cactus
];
/** Carried high, so that friends find each other. 20 wide. */
const totem: Lines = (_px, _front, parts, _late, r, x0, n) => {
  const [rows, pal] = TOTEMS[n % TOTEMS.length], p = new Px(20, 44), g = guest(r, { right: 'back', left: pick(r, ['wave', 'hip', 'down'] as const), face: 'laugh' });
  p.vline(14, 11, 29, WOOD[2]).sprite(rows, pal, 9, 1).outline(line); lay(p, g, 1, 26); p.set(13, 36, SKINS[1]).set(14, 36, SKINS[1]).set(12, 37, SKINS[1]);
  parts.push({ type: 'sway', px: p, x: x0, y: top - 42, amp: 1, dur: T(2.2 + r()), delay: T(-r() * 2) });
};

/** On four wheels, 34 wide. */
const skate: Lines = (px, _front, parts, _late, r, x0) => {
  const p = new Px(22, 24), g = guest(r, { left: 'out', right: 'out', on: pick(r, ['bucket', 'shades', 'band'] as const) }); lay(p, g, 2, 0);
  p.sprite(['a............a', '.aaaaaaaaaaaa.', '..w........w..'], { a: CORAL[1], w: NEON[0] }, 2, 17);
  parts.push({ type: 'pace', px: p, x: x0 + 3, y: top - 19, dur: T(2.4 + r()), delay: T(-r() * 2) });
  px.sprite(['..a..', '..a..', '.www.', '.aaa.', 'aaaaa'], { a: CORAL[2], w: WHITE }, x0 + 27, top - 4);
};

/** Two tall banners, bellied by the wind off the sea, 30 wide. */
const banners: Lines = (px, _front, parts, _late, r, x0, n) => {
  for (let i = 0; i < 2; i++) {
    const x = x0 + 2 + i * 14, tall = (i ^ (n & 1) ? 46 : 55) + Math.floor(r() * 4),
      [a, b, c] = [[CORAL[1], CORAL[2], CORAL[3]], [CYAN[1], CYAN[2], CYAN[3]], [NEON[0], NEON[1], NEON[2]]][(n + i) % 3], long = tall - 11,
      dur = T(1.2 + r() * 0.4);
    px.vline(x, top - tall + 3, tall - 2, STEEL[2]).rect(x - 2, top - 1, 5, 2, STEEL[1]);
    for (let of = 0; of < 3; of++) {
      const p = new Px(16, tall);
      for (let y = 0; y < long; y++) {
        const wd = Math.round(2 + 7 * Math.sqrt(Math.min(1, y / 11)) - Math.max(0, y - long + 9) * 0.75 + (y > 8 ? 1.1 * Math.sin(y / 5 - (of * Math.PI * 2) / 3) : 0));
        for (let k = 0; k < wd; k++) {
          const q = (y + k * 1.2) % 26;
          p.set(1 + k + (y < 3 ? 2 - y : 0), 1 + y, k === 0 ? a : q > 17 && q < 23 ? PEACH[3] : q > 23 || q < 2 ? c : k > wd - 3 ? a : b);
        }
      }
      parts.push({ type: 'frame', px: p.outline(line), x, y: top - tall, of, n: 3, dur });
    }
  }
};

/* ----------------------------------------------------------------- the place */
type Act = 'truck' | 'lemon' | 'wheel' | 'swing' | 'disco' | 'photo' | 'pool' | 'shirts' | 'palms' | 'picnic' | 'mixer' | 'tube' | 'dance' | 'totem' | 'skate' | 'banners' | 'stroll';
/** How much of the field each takes. */
const ROOM: Record<Act, number> = {
  truck: 80, lemon: 46, wheel: 72, swing: 64, disco: 72, photo: 50, pool: 46, shirts: 56, palms: 74, picnic: 52, mixer: 40, tube: 38, dance: 46,
  totem: 20, skate: 36, banners: 30, stroll: 17,
};
const DRAW: Record<Exclude<Act, 'stroll'>, Lines> = { truck, lemon, wheel, swing, disco, photo, pool, shirts, palms, picnic, mixer, tube, dance, totem, skate, banners };
const SHOWPIECES: Act[] = ['truck', 'wheel', 'disco', 'swing'],
  OTHERS: Act[] = ['dance', 'palms', 'tube', 'lemon', 'photo', 'shirts', 'pool', 'mixer', 'picnic', 'skate', 'totem', 'banners'];
/** What fills a long field, again and again. */
const FILL: Act[] = ['dance', 'truck', 'totem', 'palms', 'picnic', 'tube', 'disco', 'lemon', 'pool', 'banners', 'shirts', 'photo', 'skate', 'mixer', 'wheel', 'totem', 'dance'];
const HIGH: Act[] = ['wheel', 'swing', 'palms', 'tube', 'disco', 'shirts', 'totem', 'banners'];
const SIDE = 50; // left and right of the middle of the stage

/** Where the stage is, which the sky has to know too. */
const stageAt = (w: number, roll: number): number => clampI(w * (0.27 + roll * 0.46), SIDE, Math.max(SIDE, w - SIDE - 1));

function sunGodStrip(w: number, seed: number): Strip {
  const r = rng(seed), back = new Px(w, FIELD_H), mid = new Px(w, FIELD_H), front = new Px(w, FIELD_H);
  const parts: Part[] = [], late: Part[] = [];
  const cx = stageAt(w, r());
  const sides = [{ a: 1, b: cx - SIDE, acts: [] as Act[] }, { a: cx + SIDE, b: w - 1, acts: [] as Act[] }];
  const free = (s: (typeof sides)[number]) => s.b - s.a - s.acts.reduce((n, a) => n + ROOM[a], 0);
  /** Gives an act a place on the emptier side. False when it fits on neither. */
  const settle = (what: Act): boolean => { const [side] = sides.filter((s) => free(s) >= ROOM[what]).sort((p, q) => free(q) - free(p)); side?.acts.push(what); return side !== undefined; };
  [...shuffled(r, SHOWPIECES).slice(0, w < 420 ? 1 : 3), 'dance' as Act, ...shuffled(r, OTHERS.slice(1)), ...shuffled(r, SHOWPIECES)].filter((a, i, l) => l.indexOf(a) === i).forEach(settle);
  while (shuffled(r, FILL).filter(settle).length > 0); // then whatever fits, round after round
  while (settle('stroll'));
  const seen: Partial<Record<Act, number>> = {};
  for (const { a, b, acts } of sides) {
    const near = (l: Act[]) => l.reduce((n, k, i) => n + (k === l[i + 1] ? 3 : 0) + (k === l[i + 2] ? 2 : 0) + (k === l[i + 3] ? 1 : 0)
      + (HIGH.includes(k) && HIGH.includes(l[i + 1]) ? 0.5 : 0), 0);
    const order = Array.from({ length: 24 }, () => shuffled(r, acts)).sort((p, q) => near(p) - near(q))[0], xs = spread(r, order.map((k) => ROOM[k]), a, b, 0.3);
    order.forEach((what, i) => {
      const x = xs[i], n = (seen[what] ??= Math.floor(r() * 3)); seen[what] = n + 1;
      if (what === 'stroll') stand(front, guest(r, { left: pick(r, ['wave', 'hip', 'down'] as const) }), x); else DRAW[what](mid, front, parts, late, r, x, n);
    });
  }
  stage(back, mid, parts, r, cx);

  // ---- the grass, with the evening on it
  const nz = noise2(seed + 21);
  for (let x = 0; x < w; x++) for (let y = 0; y < 9; y++) {
    const v = nz(x / 6, y / 1.7);
    mid.set(x, G + y, y === 0 ? TURF[4] : y === 1 ? (v > 0.55 ? TURF[4] : TURF[3]) : v > 0.7 ? TURF[3] : v < 0.26 ? TURF[0] : v < 0.42 ? TURF[1] : TURF[2]);
  }
  for (let x = Math.max(0, cx - SIDE + 2); x < Math.min(w, cx + SIDE - 2); x++) if (nz(x / 4 + 9, 3.3) > 0.42) mid.set(x, G, CYAN[3]); // the stage's own light on it
  for (let i = 0; i < w / 15; i++) {
    const x = Math.floor(r() * (w - 3)), y = G + 2 + Math.floor(r() * 5), c = pick(r, [CYAN[2], NEON[1], CORAL[4], WHITE, NEON[2]]);
    mid.set(x, y, c);
    if (r() < 0.6) mid.set(x + 1, y + (r() < 0.4 ? 1 : 0), c);
  } // paper trodden into it
  back.outline(line);
  mid.outline(line);
  for (const layer of [mid, front]) for (let i = 0; i < layer.d.length; i++) if (layer.d[i]) back.d[i] = layer.d[i];
  for (let x = 1; x < w - 2; x += 1 + Math.floor(r() * 5)) if (Math.abs(x - cx) > HALF + 1 && !back.get(x, top)) {
    back.vline(x, top - Math.floor(r() * 2), 2, TURF[r() < 0.5 ? 2 : 3]);
    if (r() < 0.4) back.set(x + 1, top, TURF[1]);
  }
  return { px: back, landmark: cx, box: boxOf(w, FIELD_H, cx - HALF - 1, top - 93, cx + HALF + 1, top + 1), parts: [...parts, ...late, ...theSet(cx, seed)] };
}

/* ------------------------------------------------------------- the end of the day */
const PINES = ['...aa.....', '.aaaaa.aa.', 'aaaaaaaaaa', '.b.aaaaab.', '..bbab.b..', '....bbb...', '....b.....', '....b.....'];
function sunGodBack(w: number, seed: number): Px {
  const r = rng(seed * 13 + 9), h = BACKDROP_H, px = new Px(w, h), sea = h - 84, cx = stageAt(w, rng(seed)()), nz = noise2(seed + 5);
  const left = cx > w / 2,
    sx = Math.round(w < 200 ? w * (left ? 0.2 : 0.8) : left ? (cx - SIDE) * (0.36 + r() * 0.3) : cx + SIDE + (w - cx - SIDE) * (0.36 + r() * 0.3)),
    sy = sea - 13, R = 27;
  // the sky in bands, warmer towards the water; the edges are torn into strokes
  const BANDS: [number, string][] = [[14, '#E8F6F833'], [30, '#EAF5F466'], [46, '#FDEFE4aa'], [60, '#FEE6D6'], [74, '#FDDAC6'], [87, '#FCCDB8'], [98, '#FABFAC'], [106, '#F9B6A2']];
  for (let y = 10; y < sea; y++) for (let x = 0; x < w; x++) {
    const Y = y + (nz(x / 34, (y >> 1) * 0.9) - 0.5) * 17;
    let c = '';
    for (const [from, col] of BANDS) if (Y >= from) c = col;
    if (c) px.set(x, y, c);
  }
  // the sun and the ring of air around it
  for (let y = sy - 60; y < sea; y++) for (let x = Math.max(0, sx - 70); x < Math.min(w, sx + 70); x++) {
    const d = Math.hypot(x + 0.5 - sx, (y + 0.5 - sy) * 1.06);
    if (d < R) px.set(x, y, d > R - 2
      ? '#FFE09A'
      : y < sy - 10 ? '#FFF3C4' : y < sy + 4 ? '#FFEBA8' : '#FFDF9A'); else if (d < R + 8 + (y % 3)) px.set(x, y, '#FDE3BC'); else if (d < R + 20 + (y % 4) * 2 && y > 34) px.set(x, y, '#FCDCC0');
  }
  // long clouds, lit from below
  for (let i = 0, n = Math.max(4, Math.round(w / 62)); i < n; i++) {
    const x = Math.floor(((i + r()) / n) * w) - 24, y = 34 + Math.floor(r() * 62), wd = 30 + Math.floor(r() * 62), low = y > 66;
    for (let k = 0; k < 5; k++) {
      const a = x + [16, 6, 0, 10, 24][k] + Math.floor(r() * 7), l = wd - [28, 12, 0, 16, 34][k];
      if (l > 4) px.hline(a, y + k, l, k > 2 ? '#FFEFD2' : low ? ['#F2A99A', '#F4B1A0', '#F6BDA8'][k] : ['#F0C6C4', '#F4CFC8', '#F8DACD'][k]);
    }
  }
  // the ocean: cool, with the sky's colour lying on it and a road of light to the sun
  for (let y = sea; y < h; y++) for (let x = 0; x < w; x++) {
    const d = y - sea, v = nz(x / 16, y / 1.3);
    px.set(x, y, d === 0 ? '#E9A796' : v > 0.66 ? '#F9D3C0' : v < 0.3 ? '#A9DDE3' : v < 0.46 ? '#BCE5E9' : '#CDECEE');
  }
  for (let y = sea + 1; y < h; y++) {
    const d = y - sea, half = 12 + d * 0.42;
    for (let q = 0; q < 3; q++) {
      const l = 4 + Math.floor(r() * (10 + d * 0.16)), x = Math.round(sx + (r() - 0.5) * 2 * half - l / 2);
      px.hline(x, y, l, r() < 0.55 ? '#FFEBB0' : '#FFF6D8');
    }
  }
  // the cliffs, and the pier that goes out from them
  const west = sx > w / 2 ? 0 : 1, long = Math.round(Math.min(150, w * 0.36)), X = (i: number) => (west ? w - 1 - i : i);
  for (let i = 0; i < long; i++) {
    const k = i / long, up = Math.round((30 * (1 - k) ** 0.8 + 5 * nz(i / 7, 1.5)) * (k > 0.9 ? (1 - k) * 10 : 1));
    for (let y = -2; y < up; y++) {
      const v = nz(i / 2.6, (up - y) / 9);
      px.set(X(i), sea - y, y === up - 1 ? '#C9C39A' : y > up - 4 ? '#D8CBA6' : v > 0.6 ? '#F2C9AE' : v < 0.34 ? '#D9A08E' : '#E6B49C');
    }
  }
  for (let i = 4; i < long * 0.6; i += 11 + Math.floor(r() * 17)) {
    const k = i / long, up = Math.round(30 * (1 - k) ** 0.8 + 5 * nz(i / 7, 1.5));
    px.sprite(PINES, { a: r() < 0.5 ? '#9DBBA4' : '#AEC7AC', b: '#C4A08E' }, X(i) - 5, sea - up - 6);
  }
  const p0 = Math.round(long * 0.42), p1 = Math.round(Math.min(w * 0.62, long + 84)), deck = sea + 6;
  for (let i = p0; i < p1; i++) {
    px.set(X(i), deck, '#A97F82').set(X(i), deck + 1, '#BD9593').set(X(i), deck - 2, i % 4 ? null : '#BD9593');
    if ((i - p0) % 9 === 4) px.vline(X(i), deck + 2, 11, '#B98F8F').vline(X(i + 3), deck + 2, 10, '#C9A6A2');
  }
  for (const [i, wd, up] of [[p1 - 12, 9, 6], [p1 - 26, 6, 4]]) for (let q = 0; q < wd; q++) px.vline(X(i + q), deck - up, up, '#D8B3AA').set(X(i + q), deck - up - 1, '#A97F82');
  for (let i = p0; i < p1; i += 4) px.hline(X(i) - 2, deck + 13 + (i % 3), 5, '#93CBD3');
  // wings: one under a sail, and a line of pelicans
  const gx = clampI(sx + (left ? 1 : -1) * (50 + r() * 40), 14, w - 16), gy = 32 + Math.floor(r() * 16);
  px.sprite([
    '....aaaaaa....', '..aabbccbbaa..', '.aabbbccbbbaa.', 'aab..s..s..baa', 'a....s..s....a', '......ss......', '......kk......',
  ], { a: '#F29A86', b: '#FFF1D8', c: '#7FD3DE', s: '#D3B0AA', k: '#A97F82' }, gx - 7, gy);
  if (w > 260) {
    const bx = clampI(w * (0.2 + r() * 0.5), 10, w - 50), by = 56 + Math.floor(r() * 12);
    for (let i = 0; i < 6; i++) px.sprite(i % 2 ? ['a...a', '.a.a.', '..a..'] : ['.....', 'aa.aa', '..a..'], { a: '#B98A8C' }, bx + i * 8, by + Math.round(i * 1.3));
  }
  mist(px, { from: 78, to: 30, seed });
  return px;
}

/* --------------------------------------------------- particles and creature */
const PAPERS = [[CORAL[1], CORAL[3]], [CYAN[1], CYAN[2]], [NEON[0], NEON[1]], ['#E077A0', PINK]];
const particles: ParticleSet = {
  speed: [16, 30],
  items: [
    [
      24,
      (r) => { const [a, b] = pick(r, PAPERS); return one(pick(r, [['a..', '.ab', '..b'], ['aa.', '.bb'], ['a', 'a', 'b', 'b'], ['..a', '.b.', 'a..'], ['aabb']]), { a, b }); },
      'fall',
    ], // strips of paper
    [
      12,
      (r) => {
        const [a, b] = pick(r, PAPERS);
        return one(pick(r, [['..aaa', '..a.a', '..a.a', 'bba.b', 'bb.bb'], ['.aa', '.a.', '.a.', 'bb.', 'bb.'], ['.a..', '.aa.', '.a.a', 'bb..', 'bb..']]), { a, b });
      },
      'fall',
    ], // a note
    [16, () => one(['.a.', 'aba', '.a.'], { a: '#A6E6EE', b: CYAN[2] }), 'twinkle'],
    [10, () => one(['a'], { a: NEON[1] }), 'twinkle'],
    [8, () => one(['..aa..', '.a..b.', 'a....b', 'a....b', '.b..b.', '..bb..'], { a: '#8FDDE7', b: '#F9BBAA' }), 'still'], // a soap bubble
  ],
};
/** A boombox on two legs: two loudspeakers for eyes, a tape for a mouth. */
const BOX = [
  '..............n.', '.............i..', '...iiiiiiii.i...', '..i........i....', '.aaaaaaaaaaaaaa.', 'aALLLyLcLyLLLLAa', 'aaaaaaaaaaaaaaaa', 'abkkkbaaaabkkkba', 'akkwwkaaaakkwwka', 'akkkwkaccakkkwka', 'akkkkkcwwckkkkka', 'abkkkbccccbkkkba', '.AAAAAAAAAAAAAA.', '....b......b....', '....bb.....bb...',
];
const critter: Critter = {
  px: new Px(18, 17).sprite(BOX, { a: CORAL[2], A: CORAL[1], b: CORAL[1], L: PEACH[2], y: NEON[1], c: CYAN[2], w: WHITE, k: '#3E5A6E', i: STEEL[1], n: NEON[1] }, 1, 1).outline(line),
  faces: 1,
};

export const art: SkinArt = { stripH: FIELD_H, strip: sunGodStrip, backdrop: sunGodBack, particles, critter };
