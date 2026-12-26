// New Year: the last minutes of the year on a quay. A clock tower with a time ball on its mast; a crowd in paper hats, a
// brass band, carts with popcorn and hot cider, balloons, a mirror ball; fireworks above them all, which Clawd sets off.
// Across the bay a town with its lights on and a long bridge.
import { BACKDROP_H } from '../look';
import { Px, hexToRgb, rgbToHex, rng, type Dice } from './px';
import { T, boxOf, clampI, cut, mist, one, pick, shuffled, smoke, soft, spread } from './kit';
import { BANG, held, script } from './clawd';
import { act, inOrder } from './stage';
import type { Beat, Critter, Part, ParticleSet, SkinArt, Strip } from './types';

/** Taller than a season's strip: the tower with its mast. */
const QUAY_H = 100;
const G = QUAY_H - 9, top = G - 1; // the first row of the planks, and the row that feet stand on

const INDIGO = ['#333E7C', '#4655A3', '#5F70C2', '#8292DB', '#B2BEEF'];
const GOLD = ['#B9862E', '#E9B949', '#FBE08A', '#FFF6D2'];
const PINK = ['#B9507F', '#E2749F', '#F6B0CB'];
const TEAL = ['#2B8A8B', '#45B0AC', '#98D9D2'];
const PLUM = ['#5F4585', '#8462AE', '#B095D6'];
const CREAM = ['#D8C6A8', '#EFE2C8', '#FFF9EA'];
const DECK = ['#6D5B7E', '#8C789A', '#A995B0', '#CBBBCB'];
const WATER = ['#5E7CC4', '#87A3DE', '#B9CCF1'];
const WOOD = ['#6B4A3A', '#8C6248', '#B08560', '#D3AD82'];
const SKIN = ['#F9D3B0', '#EDBE94', '#C98F63', '#9A6440'], CHEEK = '#F2A08E', TAN = '#B5734C';
const LIT = '#FFD970', INK = '#343A5E', IRON = ['#6E7AB2', '#8D99CC'], CORD = '#6B75A6', WHITE = '#FFFFFF';

/** The line around things here: a deeper shade of the thing's own colour, never black. */
function line(c: string): string {
  if (c.length > 7 || c === CORD) return ''; // light has no edge, and a cord is a line itself
  if (IRON.includes(c)) return '#5A659C';
  if (c === INDIGO[3] || c === INDIGO[4]) return INDIGO[1];
  if (INDIGO.includes(c)) return '#2F3970';
  if (GOLD.includes(c) || c === LIT) return '#A5732B';
  if (CREAM.includes(c)) return '#A8977F';
  if (c === SKIN[0] || c === SKIN[1] || c === CHEEK) return TAN;
  return soft(c);
}
/** The same in shadow: some of the night mixed into it. */
const shade = (c: string, k = 0.2): string => { const [r, g, b] = hexToRgb(c); return rgbToHex(r + (46 - r) * k, g + (42 - g) * k, b + (90 - b) * k); };
/** A place on the strip where something hangs. */
type Spot = [x: number, y: number];

/* ---------------------------------------------------------------- the tower */
const DIAL = 9; // the radius of the clock's face
/** The clock tower on (cx, top): stone, a tiled dome, a mast for the time ball. The hands say five to midnight. */
function tower(px: Px, cx: number): void {
  const course = (y0: number, y1: number, half: number, seed = 0) => { // dressed stone, lit from the left
    for (let y = y0; y <= y1; y++) for (let x = -half; x <= half; x++) {
      const row = Math.floor((y - y0) / 4), joint = (y - y0) % 4 === 3 || ((x + half + row * 5 + seed) % 10 === 0 && (y - y0) % 4 < 3);
      const tone = x < -half + 4 ? 3 : x > half - 5 ? 1 : 2;
      px.set(cx + x, y, joint ? INDIGO[Math.max(0, tone - 1)] : INDIGO[tone]);
    }
  };
  const ledge = (y: number, half: number, rows: string[]) => rows.forEach((c, i) => px.hline(cx - half, y + i, half * 2 + 1, c));
  // the shaft, on two steps
  course(top - 33, top - 4, 10);
  for (const s of [-1, 1]) for (let y = top - 33; y <= top - 4; y++) for (let i = 0; i < ((y - top + 33) % 6 < 3 ? 3 : 2); i++) px.set(cx + s * (10 - i), y, s < 0 ? INDIGO[4] : INDIGO[2]);
  ledge(top - 5, 11, [INDIGO[3], INDIGO[0]]);
  ledge(top - 3, 13, ['#E4E8F8', '#BAC4E6']); ledge(top - 1, 15, ['#D5DBF3', '#AEB8DE']);
  // the door, and a window over it
  px.ellipse(cx + 0.5, top - 13.5, 5.5, 5.5, GOLD[1]).rect(cx - 5, top - 13, 11, 10, GOLD[1]);
  px.ellipse(cx + 0.5, top - 13.5, 4.5, 4.5, LIT).rect(cx - 4, top - 13, 9, 10, PLUM[0]);
  px.hline(cx - 4, top - 13, 9, GOLD[1]).vline(cx, top - 18, 5, GOLD[0]).vline(cx, top - 12, 9, '#46326A').set(cx - 1, top - 8, GOLD[2]).set(cx + 1, top - 8, GOLD[2]);
  px.ellipse(cx + 0.5, top - 27.5, 3.5, 3.5, LIT).rect(cx - 3, top - 27, 7, 4, LIT).vline(cx, top - 30, 7, GOLD[0]).hline(cx - 3, top - 26, 7, GOLD[0]);
  px.hline(cx - 4, top - 23, 9, INDIGO[4]);
  // where the clock is
  ledge(top - 36, 12, [GOLD[2], GOLD[1], INDIGO[0]]);
  course(top - 59, top - 37, 12, 3);
  const cy = top - 48;
  px.disc(cx + 0.5, cy + 0.5, DIAL + 2.4, INDIGO[0]).disc(cx + 0.5, cy + 0.5, DIAL + 1.5, GOLD[1]).disc(cx + 0.5, cy + 0.5, DIAL + 0.4, (x, y) => (Math.hypot(x - cx + 3, y - cy + 3) < 9 ? '#FFFBEC' : GOLD[3]));
  for (let h = 0; h < 12; h++) { const a = (h / 12) * Math.PI * 2; px.set(cx + Math.sin(a) * 8, cy - Math.cos(a) * 8, h % 3 ? GOLD[1] : INDIGO[1]); }
  px.vline(cx, cy - 5, 6, INDIGO[0]).set(cx + 1, cy - 1, INDIGO[0]).set(cx + 1, cy, INDIGO[0]);
  px.line(cx, cy, cx - 3, cy - 6, INDIGO[0]).set(cx, cy + 1, PINK[1]).set(cx, cy, PINK[1]);
  // cornice, dome, mast
  ledge(top - 62, 14, [CREAM[2], GOLD[1], INDIGO[0]]);
  for (let x = -13; x <= 13; x += 3) px.set(cx + x, top - 59, GOLD[1]);
  for (let y = 0; y <= 11; y++) {
    const hw = Math.round(11.4 * Math.sqrt(1 - ((11 - y) / 12) ** 2));
    for (let x = -hw; x <= hw; x++) {
      const zig = (y + Math.abs(((x + 40) % 6) - 3)) % 6;
      px.set(cx + x, top - 74 + y, zig === 0 ? GOLD[1] : zig === 1 ? GOLD[2] : x < -hw * 0.4 ? INDIGO[3] : x > hw * 0.4 ? INDIGO[1] : INDIGO[2]);
    }
  }
  px.rect(cx - 2, top - 76, 5, 2, GOLD[1]).hline(cx - 2, top - 76, 5, GOLD[2]);
  px.vline(cx, top - 90, 14, '#8A93B8');
}
/** The ball: three drawings of its facets catching the light, and one with rays all round it. */
const BALL = 15; // the size of a drawing; the ball is in the middle of it
function ball(): Px[] {
  const facets = [GOLD[1], GOLD[2], PINK[1], GOLD[1], TEAL[1], GOLD[2], INDIGO[3]];
  return [0, 1, 2, 3].map((k) => {
    const p = new Px(BALL, BALL), c = 7;
    p.disc(c + 0.5, c + 0.5, 3.6, (x, y) => ((x * 2 + y * 3 + k * 2) % 7 === 0 ? WHITE : facets[(x + y * 2 + k * 3) % facets.length]));
    p.set(c - 1, c - 2, WHITE).set(c - 2, c - 1, WHITE).outline('#A5732B');
    if (k === 3) for (let q = 0; q < 8; q++) for (const d of q % 2 ? [6] : [6, 7]) p.set(c + Math.cos((q * Math.PI) / 4) * d, c + Math.sin((q * Math.PI) / 4) * d, d === 7 ? GOLD[2] : GOLD[1]);
    return p;
  });
}

/* --------------------------------------------------------------- the crowd */
/** A paper hat: its colour, its stripe, the tuft on it. */
const PAPER = [[GOLD[1], PINK[1], WHITE], [PINK[1], GOLD[2], GOLD[1]], [TEAL[1], GOLD[2], PINK[1]], [PLUM[1], GOLD[2], TEAL[2]], [INDIGO[2], GOLD[2], PINK[2]]];
const COATS = [INDIGO[1], PLUM[1], TEAL[0], PINK[0], '#D19A34', '#5B6288', '#E6DFF2'];
/** What one of them wears: a hat, the hair under it, a coat over a shirt, trousers. */
function dressed(r: Dice, coat?: string): Record<string, string> {
  const [h, i, o] = pick(r, PAPER), j = coat ?? pick(r, COATS), s = pick(r, SKIN);
  return {
    h, H: shade(h), i, o, K: '#4A4F78', X: INK, g: GOLD[1], y: GOLD[2], e: pick(r, ['#4A3428', '#2F3350', '#7B5236', '#A0714A', '#C98B4E']),
    s, k: '#2B2F3A', c: s === SKIN[3] ? '#7E4C30' : s === SKIN[2] ? TAN : CHEEK, j, J: shade(j), w: WHITE, t: pick(r, [PINK[1], GOLD[1], TEAL[1], INDIGO[2]]),
    q: GOLD[2], p: pick(r, ['#3D4470', '#4A3F6C', '#33506E']), b: '#33304A',
  };
}
const HATS = {
  cone: ['....o....', '....h....', '...hhH...', '...iii...', '..hhhhH..'],
  topper: ['.........', '..KKKKX..', '..KKKKX..', '..ggggg..', '.KKKKKXX.'],
  crown: ['.........', '.........', '.g..g..g.', '.gy.y.yg.', '.gyygyyg.'],
};
type Hat = keyof typeof HATS;
const FACE = ['.eeeeeee.', '.essssse.', '.eskskse.', '..csssc..'], AWE = ['.eeeeeee.', '.eskskse.', '.essssse.', '..cskkc..']; // looking up
const SUIT = ['..jwtwj..', '.jjwtwjJ.', 'jjjjtjjJJ', 'sjjjjjjJs', '..jjjjJ..', '..pp.pp..', '..bb.bb..'];
/** Both arms in the air; these are two wider on either side. */
const SUIT_UP = ['s...........s', 'j...........J', 'j...........J', 'jj.........JJ', '.j.........J.', '.jj.......JJ.', '..j.......J..', '..jj.....JJ..', '...jjwtwjJ...', '....jwtwJ....', '....jjtjJ....', '....jjjjJ....', '....jjjjJ....', '....pp.pp....', '....bb.bb....'];
const GOWN = ['..jsssj..', '.sjjjjJs.', '.s.jqJ.s.', 's.jjjjJ.s', '.jqjjjqJ.', '.jjjqjjJ.', '..b...b..'];
const GOWN_UP = ['s...........s', 's...........s', 's...........s', 'ss.........ss', '.s.........s.', '.ss.......ss.', '..s.......s..', '..ss.....ss..', '....jsssJ....', '....jjjjJ....', '.....jqJ.....', '....jjjjJ....', '...jqjjjqJ...', '...jjjqjjJ...', '....b...b....'];
/** One arm up, the hand over the shoulder. */
const RAISED = ['........s', '........J', '........J', '........J', '.......JJ', '..jwtwjJ.', '.jjwtwjJ.', 'jjjjtjjJ.', 'sjjjjjjJ.', '..jjjjJ..', '..pp.pp..', '..bb.bb..'];
/** Both hands on something in front. */
const HOLDING = ['..jwtwj..', '.jjwtwjJ.', 'jjsuuusJJ', '.jjuvuJJ.', '..juvuJ..', '..pp.pp..', '..bb.bb..'];
/** One of the crowd, 16 high, with a line around it. The middle of it is column WAIST; there is room for its arms, and `beside` it for what it blows or holds. */
const WAIST = 7;
function guest(who: Record<string, string>, hat: Hat, face: string[], body: string[], { extra, beside = 0 }: { extra?: (p: Px) => void; beside?: number } = {}): Px {
  const p = new Px(15 + beside, 18).sprite(HATS[hat], who, 3, 1).sprite(face, who, 3, 6).sprite(body, who, WAIST - (body[0].length >> 1), 17 - body.length);
  extra?.(p);
  return p.outline(line);
}
/** Somebody with a child on the shoulders: the child's hands in the hair, or up in the air. */
const ASTRIDE = ['.....o.....', '.....h.....', '....hhH....', '....iii....', '...eeeee...', '...essse...', '...sksks...', '....sss....', '...uuuuu...', '..uuuuuuu..', '..s.uuU.s..', '..vEEEEEv..', '..vEsssEv..', '..vsksksv..', '..aasssaa..'];
const ASTRIDE_UP = ['s....o....s', 'u....h....u', 'u...hhH...u', 'uu..iii..uu', '.u.eeeee.u.', '.uuessseuu.', '..usksksu..', '..uuskkuu..', '...uuuuu...', '...uuuuu...', '....uuU....', '..vEEEEEv..', '..vEsssEv..', '..vsksksv..', '..aasssaa..'];
const UNDER = ['..jjwtwjj..', '.jjjwtwjjJ.', '.jjsjtjsJJ.', '..jjjjjjJ..', '...jjjjJ...', '...pp.pp...', '...bb.bb...'];

/* --------------------------------------------------------------- fireworks */
/** A shell: how far it throws, how many arms, the colours of an arm from the middle out, those of the ring inside it. */
interface Shell { reach: number; arms: number; cols: string[]; ring?: string[]; droop?: number }
/** How it opens, hangs and goes out: how far out the arms are, how much of each shows, how far it has sunk, what is left of it. */
const OPENING: [out: number, long: number, sunk: number, left: number][] = [
  [0.2, 0.2, 0, 1], [0.5, 0.42, 0, 1], [0.8, 0.6, 0.02, 1], [1, 0.66, 0.05, 1], [1.05, 0.42, 0.13, 1], [1.1, 0.24, 0.24, 0.8], [1.13, 0.12, 0.37, 0.55], [1.15, 0.05, 0.5, 0.35],
];
/** The drawings of a shell, all of one size, the middle of it at (mid, mid). */
function shell({ reach, arms, cols, ring, droop = 1 }: Shell, seed: number): { list: Px[]; mid: number } {
  const mid = Math.ceil(reach * 1.16) + 3, w = mid * 2 + 1, h = w + Math.ceil(reach * 0.5 * droop);
  const list = OPENING.map(([out, long, sunk, left], f) => {
    const p = new Px(w, h), r = rng(seed);
    if (f < 2) p.disc(mid + 0.5, mid + 0.5, reach * 0.45, '#FFE9A833').disc(mid + 0.5, mid + 0.5, reach * 0.3, '#FFF1C466');
    const burst = (n: number, far: number, turn: number, colours: string[], inner: boolean) => {
      for (let q = 0; q < n; q++) {
        const a = ((q + turn) / n) * Math.PI * 2, keep = r() < left, R = far * (q % 2 && !inner ? 0.88 : 1);
        if (!keep || Math.cos(a) < -1e-6) continue; // the left half is the right one mirrored
        const from = Math.max(inner ? 0 : 0.12, out - long) * R, to = out * R;
        for (let d = Math.ceil(from); d <= to; d++) {
          const k = d / to, tip = to - d < 2;
          if (!tip && (d + q) % 2 && k < 0.8) continue; // dotted, whole at the end
          const c = colours[Math.min(colours.length - 1, Math.floor(k * colours.length))];
          const x = Math.round(Math.cos(a) * d), y = Math.round(Math.sin(a) * d + sunk * reach * droop * k * k);
          p.set(mid + x, mid + y, c).set(mid - x, mid + y, c);
        }
      }
    };
    burst(arms, reach, 0.5, cols, false);
    if (ring && f < 6) burst(arms / 2, reach * 0.52, 0.25 * 2, ring, true);
    if (f < 4) p.disc(mid + 0.5, mid + 0.5, f < 2 ? 2.2 : 1.2, f < 2 ? GOLD[3] : GOLD[2]);
    return p;
  });
  return { list: [new Px(w, h), ...list], mid };
}
const SHELLS: Shell[] = [
  { reach: 27, arms: 24, cols: ['#F4BE4F', '#E98AAF', '#DB5F93', '#C9447E'], ring: ['#F4BE4F', '#EFA93A'] },
  { reach: 29, arms: 28, cols: ['#E9A93A', '#EDB23F', '#F0B93F', '#DE9524'], ring: ['#4FB6B2', '#2E9C9A'], droop: 1.5 },
];
const FAR_SHELLS: Shell[] = [
  { reach: 14, arms: 16, cols: ['#8FD3CE', '#3FAFAA', '#2B9391'] }, { reach: 17, arms: 16, cols: ['#C6AEE6', '#9A78CC', '#7D58B4'], ring: ['#F0B93F', '#E9A93A'] },
  { reach: 15, arms: 16, cols: ['#F4C463', '#EDB23F', '#DE9524'] }, { reach: 16, arms: 16, cols: ['#A8B7F0', '#6F83DC', '#5266C8'], ring: ['#E98AAF', '#DB5F93'] }, { reach: 13, arms: 16, cols: ['#F2A6C2', '#E2749F', '#CB4C84'] },
];
/** Opens at `at` ms and is gone 1.9 s later. Written so that it may run past the end of the round, into its beginning. */
const OPENS_IN = [0, 55, 125, 215, 760, 960, 1180, 1440, 1700], TO_BLOOM = OPENS_IN[3];
function openAt(beats: Beat[], at: number, x: number, y: number, round: number): void {
  OPENS_IN.forEach((t, i) => beats.push([(at + t) % round, x, y, i < 8 ? i + 1 : 0]));
}

const ROCKET = ['..h..', '.hhH.', '.hhH.', 'hhhHH', '.wwv.', '.iiI.', '.wwv.', '.iiI.', '.wwv.', 'H.z.H', '..z..', '..z..', '..z..', '..z..'];
/** Body, stripe. */
const PAINT = [[PINK[1], PINK[0], TEAL[1], TEAL[0]], [GOLD[1], GOLD[0], INDIGO[2], INDIGO[1]], [TEAL[1], TEAL[0], GOLD[1], GOLD[0]], [PLUM[1], PLUM[0], GOLD[1], GOLD[0]]];
const rocketPal = (k: number) => { const [h, H, i, I] = PAINT[k % PAINT.length]; return { h, H, i, I, w: WHITE, v: '#DCD9EA', z: WOOD[1] }; };
const TUBE = ['.IiiiJ.', '.IiiiJ.', '.IiiiJ.', '.IiiiJ.', 'wwwwwWW', 'wwwwwWW'];
/** What Clawd has to work with, from S on: a crate of rockets, room to run, the tube they go up from. Returned: where. */
const STAGE = 62;
function stage(back: Px, front: Px, S: number): { crate: number; hide: number; pad: number } {
  const crate = S + 8, pad = S + 53;
  [2, 5, 8, 11].forEach((dx, i) => { // rockets, heads up
    const k = [1, 0, 3, 2][i], [h, H] = PAINT[k];
    back.set(crate - 7 + dx, top - 11 + (i % 2), h).hline(crate - 8 + dx, top - 10 + (i % 2), 3, h).hline(crate - 8 + dx, top - 9 + (i % 2), 3, h).set(crate - 6 + dx, top - 9 + (i % 2), H).vline(crate - 7 + dx, top - 8 + (i % 2), 3, WHITE);
  });
  back.rect(crate - 8, top - 6, 15, 7, WOOD[2]).hline(crate - 8, top - 6, 15, WOOD[3]).hline(crate - 8, top - 3, 15, WOOD[1]).vline(crate + 6, top - 6, 7, WOOD[1]);
  for (const x of [-7, 5]) back.set(crate + x, top - 5, WOOD[0]).set(crate + x, top - 1, WOOD[0]);
  front.sprite(TUBE, { i: INDIGO[2], I: INDIGO[3], J: INDIGO[1], w: WOOD[2], W: WOOD[1] }, pad - 3, top - 5);
  return { crate: S + 13, hide: S + 25, pad };
}

/** What happens in a round, by the clock of it: when a rocket leaves, and when it opens. */
interface Show { parts: Part[]; dur: number; leaves: number[]; opens: number[]; bursts: Spot[] }
/**
 * Clawd sets off the fireworks. The round begins with the big one open above and Clawd beside itself with joy. It fetches a
 * rocket, lights it, runs and ducks: up it goes. The next one only fizzles; Clawd goes back to see what is wrong with it,
 * and then it goes off after all: which is the big one the round began with. Crab, fuse, rocket, smoke and shells are
 * pieces that keep time with each other.
 */
function fireworks(spots: { crate: number; hide: number; pad: number }, first: Spot, big: Spot, seed: number): Show {
  const { crate, hide, pad } = spots, foot = top + 1;
  const item = (k: number) => held(ROCKET, rocketPal(k), [2, 12], undefined);
  const inked = (k: number) => { const it = item(k); it.px.outline((c) => (c === WOOD[1] ? '' : line(c))); return it; };
  const [one1, two] = [0, 1].map(inked), match = held(['..f', 'ssF', '..f'], { s: WOOD[1], f: '#F39A2E', F: '#FFF1B8' }, [0, 1]);
  const s = script({
    still: {}, blink: { shut: true }, left: { look: -1 }, right: { look: 1 }, up: { right: 'up' }, out: { right: 'out' },
    cheer: { left: 'out', right: 'out' }, high: { legs: 'air', left: 'out', right: 'out' }, low: { legs: 'folded' },
    l0: { look: -1, legs: 'a' }, l1: { look: -1, legs: 'b' }, r0: { look: 1, legs: 'a' }, r1: { look: 1, legs: 'b' },
    a: { look: 1, right: 'up', item: one1 }, a0: { look: 1, legs: 'a', right: 'up', item: one1 }, a1: { look: 1, legs: 'b', right: 'up', item: one1 }, aIn: { look: 1, right: 'fore', item: one1 },
    b: { look: 1, right: 'up', item: two }, b0: { look: 1, legs: 'a', right: 'up', item: two }, b1: { look: 1, legs: 'b', right: 'up', item: two }, bIn: { look: 1, right: 'fore', item: two },
    strike: { right: 'up', item: match }, light: { look: 1, right: 'fore', item: match },
    run0: { look: -1, legs: 'a', left: 'over', right: 'over' }, run1: { look: -1, legs: 'b', left: 'over', right: 'over' },
    duck: { legs: 'folded', shut: true, left: 'over', right: 'over' }, peek: { look: 1, legs: 'folded', left: 'over', right: 'over' },
    what: { look: 1, left: 'up', right: 'up' }, lean: { look: 1, legs: 'folded' }, bang: { look: 1, over: BANG }, blown: { shut: true, legs: 'air', left: 'out', right: 'out' },
  });
  type Name = Parameters<typeof s.put>[0];
  // the pieces that are not Clawd, each at its beats
  const fly: Beat[] = [], fuse: Beat[] = [], puffs: Beat[] = [], leaves: number[] = [], opens: number[] = [];
  const nose: Spot = [pad, top - 5 - 9], TRAIL = 16; // where the tip of a rocket in the tube is
  const rocketAt = (at: number, x: number, y: number, n: number) => fly.push([at, Math.round(x) - 3, Math.round(y) - 1, n]);
  /** It burns from `at` on, for `ms`: sparks along the last bit of fuse. */
  const burn = (at: number, ms: number) => { for (let t = 0, i = 0; t < ms; t += 90, i++) fuse.push([at + t, pad - 7 + Math.floor((t / ms) * 3), top - 7, 1 + (i % 3)]); fuse.push([at + ms, pad - 7, top - 7, 0]); };
  const puffAt = (at: number, small = false) => (small ? [1, 2, 5] : [1, 2, 3, 4, 5]).forEach((n, i, all) => { puffs.push([at + i * 130, pad - 9, top - 13, n]); if (i === all.length - 1) puffs.push([at + (i + 1) * 170, pad - 9, top - 13, 0]); });
  /** Up it goes, slowly at first. Says when it opens. */
  const lift = (at: number, [x, y]: Spot, k: number): number => {
    leaves.push(at);
    const n = 17;
    for (let i = 0; i < n; i++) { const t = ((i + 1) / n) ** 1.45; rocketAt(at + i * 48, nose[0] + (x - nose[0]) * t, nose[1] + (y - nose[1]) * t, 2 + k * 3 + (i % 2)); }
    const open = at + n * 48;
    rocketAt(open, nose[0], nose[1], 0);
    opens.push(open);
    puffAt(at);
    return open;
  };

  let X = pad - 19;
  const at = (n: Name, ms: number, up = 0) => s.put(n, ms, X, foot - up);
  const pause = (ms: number, n: Name = 'still') => { at(n, ms * 0.6); at('blink', 130); at(n, ms * 0.4); };
  const walk = (goal: number, ms: number, a: Name, b: Name) => { for (let i = 0; X !== goal; i++) { X += Math.sign(goal - X); at((i >> 1) % 2 ? b : a, ms); } };
  const hops = (n: number) => { for (let i = 0; i < n; i++) { at('low', 120); at('high', 90, 2); at('high', 150, 4); at('high', 90, 2); at('low', 110); } };
  /** A rocket out of the crate and into the tube, a match to it, and off. Says when the fuse caught. */
  const ready = (k: 0 | 1): number => {
    const [hold, h0, h1, put] = k ? (['b', 'b0', 'b1', 'bIn'] as const) : (['a', 'a0', 'a1', 'aIn'] as const);
    at('left', 240); walk(crate, 85, 'l0', 'l1');
    at('low', 280); at(hold, 560);
    walk(pad - 8, 75, h0, h1);
    at(put, 260); rocketAt(s.now(), nose[0], nose[1], 1 + k * 3);
    at('right', 200); walk(pad - 15, 80, 'r0', 'r1');
    at('strike', 440); at('light', 520);
    const lit = s.now();
    at('light', 260); walk(hide, 52, 'run0', 'run1');
    return lit;
  };
  at('cheer', 380); hops(3); at('cheer', 420);
  pause(350); at('up', 150); for (let i = 0; i < 3; i++) { at('out', 190); at('up', 190); } // to the crowd: did you see?
  pause(400);
  let lit = ready(0);
  burn(lit, 2000);
  at('duck', lit + 2000 - s.now());
  const open = lift(s.now(), first, 0);
  at('duck', 420); at('peek', open - s.now());
  at('low', 110); at('cheer', 200); hops(2); at('cheer', 380); pause(600);

  lit = ready(1);
  burn(lit, 1900); puffAt(lit + 1900, true);
  at('duck', lit + 1900 - s.now() + 700); // it waits for the bang
  at('peek', 900); at('still', 240); at('right', 620); at('blink', 130); at('what', 720); // no bang
  walk(pad - 8, 125, 'r0', 'r1');
  at('right', 380); at('lean', 760); at('right', 220);
  burn(s.now(), 420); at('bang', 420);
  const boom = s.now(), end = lift(boom, big, 1);
  for (let i = 0; i < 11; i++) { X--; at('blown', 34, Math.round(4 * Math.sin(((i + 1) / 12) * Math.PI) * 1.2)); } // it is blown off its feet
  at('duck', 260); at('peek', end + TO_BLOOM - s.now());
  const crab = s.part(), dur = crab.dur, round = dur * 1000;

  // ---- drawings of the rest
  const none = new Px(7, 16 + TRAIL), up = [0, 1].flatMap((k) => [0, 1, 2].map((f) => {
    const p = new Px(7, 16 + TRAIL).sprite(ROCKET.slice(0, f ? 10 : 9), rocketPal(k), 1, 1).outline((c) => (c === WOOD[1] ? '' : line(c)));
    if (f) for (let y = 0; y < TRAIL; y++) for (let x = -1; x <= 1; x++) if ((y < 5 && Math.abs(x) <= (y < 3 ? 1 : 0)) || (y >= 5 && (y * 2 + x * 3 + f) % 5 === 0)) p.set(3 + x, (y < 5 ? 11 : 12) + y, y < 2 ? '#FFF1B8' : y < 5 ? '#F7B23B' : y < 10 ? '#F08A2C' : '#F3B66A');
    return p;
  }));
  const spark = [[], ['.f.', 'fFf', '.f.'], ['f.f', '.F.', 'f.f'], ['..f..', '.fF.f', 'f.f..']].map((rows) => { const p = new Px(5, 5); if (rows.length) p.sprite(rows, { f: '#F39A2E', F: '#FFF1B8' }, rows.length === 3 && rows[0].length === 3 ? 1 : 0, 1); return p; });
  const smokes = [0, 1, 2, 3, 4, 5].map((n) => {
    const p = new Px(19, 15), grey = ['#C9CDDF', '#DADDEA', '#E8EAF3'];
    const puffsOf: [number, number, number, number][][] = [[], [[9, 11, 2.4, 0], [11, 12, 1.8, 1]], [[8, 10, 3.2, 0], [12, 11, 2.6, 1], [5, 12, 1.8, 1]], [[7, 9, 3.6, 1], [12, 9, 3.2, 1], [3, 11, 2, 2], [15, 12, 2, 2]], [[6, 7, 3, 2], [12, 6, 2.6, 2], [3, 10, 1.6, 2]], [[8, 4, 1.8, 2], [13, 3, 1.2, 2]]];
    for (const [x, y, rad, c] of puffsOf[n]) p.disc(x, y, rad, grey[c]);
    return p;
  });
  const sky = ([x, y]: Spot, k: number, when: number, seedOf: number): Part => {
    const { list, mid } = shell(SHELLS[k], seedOf), beats: Beat[] = [];
    openAt(beats, when, x - mid, y - mid, round);
    return act(list, inOrder(beats), dur);
  };
  const parts = [
    sky(first, 0, opens[0], seed + 5), sky(big, 1, opens[1], seed + 9),
    act(smokes, inOrder([[0, pad - 9, top - 13, 0], ...puffs]), dur), act([none, ...up], inOrder([[0, nose[0] - 3, nose[1] - 1, 0], ...fly]), dur),
    act(spark, inOrder([[0, pad - 7, top - 7, 0], ...fuse]), dur), crab,
  ];
  return { parts, dur, leaves, opens, bursts: [first, big] };
}

/* ---------------------------------------------------------- what is on the quay */
/** A bulb's colour, lit and out. */
const BULB = ['#FFC23A', '#F4DDA6'], TINTS = [BULB, BULB, ['#F0679C', '#F3C3D6'], BULB, BULB, ['#2FB0AB', '#A9DAD6']];
/** Bulbs that take turns: three drawings of the same bulbs, a third of them lit in each. */
function bulbs(at: Spot[], r: Dice, dur: number, { glow = 2.8, small = false } = {}): Part[] {
  if (!at.length) return [];
  const xs = at.map(([x]) => x), ys = at.map(([, y]) => y), pad = 4, x0 = Math.min(...xs) - pad, y0 = Math.min(...ys) - pad;
  const w = Math.max(...xs) + 3 + pad - x0, h = Math.max(...ys) + 3 + pad - y0, first = Math.floor(r() * TINTS.length);
  return [0, 1, 2].map((of): Part => {
    const p = new Px(w, h);
    at.forEach(([X, Y], i) => { // every glow before any bulb, so that none covers a neighbour
      if (i % 3 !== of) return;
      const mid = small ? 1 : 1.5;
      for (let y = -4; y <= 5; y++) for (let x = -4; x <= 5; x++) {
        const d = Math.hypot(x + 0.5 - mid, y + 0.5 - mid);
        if (d <= glow + 0.6) p.set(X - x0 + x, Y - y0 + y, TINTS[(i + first) % TINTS.length][0] + (d < glow - 0.7 ? '66' : '2c'));
      }
    });
    at.forEach(([X, Y], i) => {
      const lit = i % 3 === of, c = TINTS[(i + first) % TINTS.length][lit ? 0 : 1], x = X - x0, y = Y - y0;
      if (small) p.rect(x, y, 2, 2, c);
      else p.rect(x, y, 3, 2, c).set(x + 1, y + 2, c);
      if (lit) p.set(x + (small ? 0 : 1), y, GOLD[3]);
    });
    return { type: 'frame', px: p, x: x0, y: y0, of, n: 3, dur };
  });
}
/** A cord hung from one point to another. Returns where its bulbs hang. */
function cord(px: Px, [x0, y0]: Spot, [x1, y1]: Spot, sag: number, every = 8): Spot[] {
  const n = Math.abs(x1 - x0), dir = Math.sign(x1 - x0), out: Spot[] = [];
  for (let i = 0; i <= n; i++) {
    const k = i / n, x = x0 + i * dir, y = Math.round(y0 + (y1 - y0) * k + sag * 4 * k * (1 - k));
    px.set(x, y, CORD);
    if (i % every === every >> 1 && i < n - 2) { px.set(x, y + 1, CORD); out.push([x - 1, y + 2]); }
  }
  return out;
}

/** The band. */
const TRUMPET = [
  '....KKK........', '....KKK........', '....ggg........', '...KKKKK.......', '...eesss.....G.', '...eesks....GG.', '...eesssyyyyyG.', '....sss.syGyyG.',
  '....jjjss.yyGG.', '...jjyjj.....G.', '..jjjyjj.......', '..jjjyjj.......', '...jjjjj.......', '...pp.pp.......', '...pp.pp.......', '...bb.bb.......',
];
const SOUSA = [
  '....GGGGGGG....', '..GGyyyyyyyGG..', '..GyyqqqqqyyG..', '.GyyqqdddqqyyG.', '.GyqqdddddqqyG.', '.GyqdddddddqyG.', '.GyqdddddddqyG.', '.GyqqdddddqqyG.', '.GyyqqdddqqyyG.', '..GyyqqqqqyyG..', '..GGyyyyyyyGG..', '....GGGGGGG....',
  '.....KKKKX.....', '.....ggggg.....', '....KKKKKXX....', '....eeeeeee....', '....essssse....', '....eskskse....', '..GGGcssscGGG..', '.GyyyGjjjGyyyG.', '.GyjGyyGyyGjyG.',
  '.GyyyGyyyGyyyG.', '..GGGjjjjjGGG..', '.....jjjjj.....', '.....pp.pp.....', '.....bb.bb.....',
];
const DRUM = [
  '....KKKKX....', '....ggggg....', '...KKKKKXX...', '...eeeeeee...', '..messsssem..', '..meskskseem.', '....csssc....', '..rrrrrrrrr..', '.rCCCCCCCCCr.', 'rCCCCCtCCCCCr',
  'rCCCCtttCCCCr', 'rCtttttttttCr', 'rCCtttttttCCr', 'rCCCtttttCCCr', 'rCCCttCttCCCr', 'rCCttCCCttCCr', '.rCCCCCCCCCr.', '..rrrrrrrrr..', '...bb...bb...',
];
const NOTES = [['..nnn', '..n.n', '..n.n', 'nnn.n', 'nn.nn', '...nn'], ['.nn', '.n.', '.n.', 'nn.', 'nn.']];
/** A bandstand, 62 wide, with three of the band in it. `look`: a second one is not painted like the first. Returns the bulbs along its front. */
function bandstand(px: Px, parts: Part[], late: Part[], r: Dice, x0: number, look: number): Spot[] {
  const [tent, tentShade] = look % 2 ? [TEAL[1], TEAL[0]] : [PLUM[1], PLUM[0]];
  const m = x0 + 31, floor = top - 6, eave = top - 40;
  px.rect(x0 + 5, eave, 53, 34, '#E9E2F6'); // a curtain in folds, stars on it
  for (let x = 0; x < 53; x++) if (x % 6 === 4 || x % 6 === 5) px.vline(x0 + 5 + x, eave, 34, x % 6 === 5 ? '#CFC3E6' : '#DCD2EF');
  for (const [dx, dy] of [[-20, 8], [-8, 5], [6, 9], [19, 6], [-14, 16], [14, 17]]) px.set(m + dx, eave + dy, GOLD[1]).set(m + dx - 1, eave + dy + 1, GOLD[1]).set(m + dx + 1, eave + dy + 1, GOLD[1]).set(m + dx, eave + dy + 1, GOLD[2]).set(m + dx, eave + dy + 2, GOLD[1]);
  for (const x of [x0 + 3, x0 + 57]) px.rect(x, eave, 2, 34, CREAM[2]).vline(x + 1, eave, 34, CREAM[0]);
  for (let y = 0; y <= 12; y++) { // the roof, in segments
    const hw = Math.round(31 * Math.sqrt(1 - ((12 - y) / 13) ** 2));
    for (let x = -hw; x <= hw; x++) {
      const seg = Math.floor((Math.asin(x / (hw + 0.5)) / Math.PI + 0.5) * 9), dark = x > hw * 0.45;
      px.set(m + x, eave - 12 + y, seg % 2 ? (dark ? shade(GOLD[2], 0.12) : GOLD[2]) : dark ? tentShade : tent);
    }
  }
  for (let x = -31; x <= 31; x++) { const s = ((x + 31) % 7) - 3; px.set(m + x, eave + 1, GOLD[1]).vline(m + x, eave + 2, Math.abs(s) < 3 ? 2 : 1, tent); if (Math.abs(s) < 2) px.set(m + x, eave + 4, tent); }
  px.rect(m - 1, eave - 16, 3, 4, GOLD[1]).set(m, eave - 17, GOLD[2]);
  px.rect(x0, floor, 63, 7, INDIGO[1]).hline(x0, floor, 63, GOLD[1]).hline(x0, floor + 6, 63, INDIGO[0]); // the platform
  for (let x = 4; x < 60; x += 9) px.set(x0 + x, floor + 3, GOLD[1]).set(x0 + x + 1, floor + 2, GOLD[1]).set(x0 + x + 1, floor + 4, GOLD[1]).set(x0 + x + 2, floor + 3, GOLD[1]);
  const uniform = () => ({ ...dressed(r, INDIGO[1]), K: '#4A4F78', X: INK, g: GOLD[1], y: GOLD[2], q: GOLD[1], G: GOLD[1], d: '#8A5E1E', r: PINK[1], C: CREAM[2], t: TEAL[1], m: CREAM[1] });
  ([[TRUMPET, 6], [SOUSA, 23], [DRUM, 43]] as [string[], number][]).forEach(([rows, dx], i) => {
    const p = new Px(rows[0].length + 2, rows.length + 2).sprite(rows, uniform(), 1, 1).outline(line);
    parts.push({ type: 'bob', px: p, x: x0 + dx - 1, y: floor - rows.length - 1, dur: 1.2, delay: T(-i * 0.35) });
  });
  [PINK[1], TEAL[1], GOLD[0], INDIGO[2]].forEach((n, i) => late.push({
    type: 'puff', px: one(NOTES[i % 2], { n }), x: x0 + 14 + i * 12, y: eave - 10, rise: 18 + i * 3, drift: i % 2 ? -6 : 6, dur: 5.6, delay: T(-i * 1.4), at: 0.2 + i * 0.2,
  }));
  return Array.from({ length: 11 }, (_, i): Spot => [x0 + 1 + i * 6, floor - 1]);
}

const CORN = [CREAM[2], '#FFEFB8', '#F8D978'];
/** Popcorn on wheels, 32 wide. Returns the bulbs along its awning. */
function popcorn(px: Px, parts: Part[], r: Dice, x0: number, look: number): Spot[] {
  const m = x0 + 16, stripe = look % 2 ? TEAL[1] : PINK[1], [cloth, clothShade] = look % 2 ? [PLUM[1], PLUM[0]] : [INDIGO[2], INDIGO[1]];
  for (const x of [x0 + 7, x0 + 24]) { // wheels
    px.disc(x + 0.5, top - 3.5, 4.4, GOLD[0]).disc(x + 0.5, top - 3.5, 3.2, CREAM[1]).vline(x, top - 7, 7, GOLD[1]).hline(x - 3, top - 4, 7, GOLD[1]).rect(x, top - 4, 1, 1, PINK[0]);
  }
  for (let x = 0; x < 28; x++) px.vline(x0 + 2 + x, top - 15, 9, Math.floor(x / 4) % 2 ? CREAM[2] : stripe);
  px.hline(x0 + 1, top - 16, 30, GOLD[1]).hline(x0 + 1, top - 7, 30, GOLD[0]);
  px.rect(x0 + 4, top - 31, 24, 15, '#FFF0C9').rect(x0 + 4, top - 31, 1, 15, GOLD[1]).rect(x0 + 27, top - 31, 1, 15, GOLD[1]); // the glass, lit
  px.rect(m - 4, top - 31, 8, 4, '#A9B2CC').hline(m - 4, top - 31, 8, '#8A94B4').hline(m - 3, top - 27, 6, '#8A94B4'); // the kettle
  for (let x = 5; x < 27; x++) { // and a heap of it
    const h = Math.round(4 + 3.4 * Math.sin((x / 31) * Math.PI) + r() * 1.6);
    for (let y = 0; y < h; y++) px.set(x0 + x, top - 17 - y, r() < 0.42 ? CORN[0] : pick(r, CORN));
  }
  for (let x = -1; x <= 32; x++) for (let y = 0; y < (x % 5 === 2 ? 7 : x % 5 === 1 || x % 5 === 3 ? 6 : 5); y++) { // the awning
    const seg = Math.floor((x + 1) / 5) % 2; px.set(x0 + x, top - 37 + y, seg ? (y > 4 ? CREAM[1] : CREAM[2]) : y > 4 ? clothShade : cloth);
  }
  px.hline(x0 + 1, top - 38, 30, look % 2 ? PLUM[2] : INDIGO[3]);
  for (let x = 0; x < 9; x++) px.vline(m - 4 + x, top - 45 + (x === 0 || x === 8 ? 1 : 0), 7 - (x === 0 || x === 8 ? 1 : 0), x % 2 ? CREAM[2] : stripe); // what it sells, on top
  for (const [dx, dy] of [[-3, -46], [-1, -47], [1, -47], [3, -46], [0, -46], [-2, -46], [2, -46], [0, -48], [-4, -45], [4, -45]]) px.set(m + dx, top + dy, r() < 0.5 ? CORN[0] : CORN[1]);
  [-7, 0, 6].forEach((dx, i) => parts.push({ type: 'hop', px: one(['.a.', 'aba', '.ab'], { a: CORN[0], b: '#EFC45E' }), x: m + dx - 1, y: top - 27, dur: T(1 + r() * 0.7), delay: T(-i * 0.5) }));
  return Array.from({ length: 6 }, (_, i): Spot => [x0 + 1 + i * 6, top - 30]);
}

const MUG = ['ww.', 'wWh', 'wwh'];
/** Hot cider under a parasol, 42 wide: a barrel, a pot, mugs, apples. */
function cider(px: Px, late: Part[], r: Dice, x0: number, look: number): void {
  const m = x0 + 21, [cloth, clothShade] = look % 2 ? [PINK[1], PINK[0]] : [TEAL[1], TEAL[0]];
  px.vline(m, top - 37, 37, WOOD[2]).vline(m + 1, top - 37, 37, WOOD[1]);
  for (let y = 0; y <= 10; y++) { // the parasol
    const hw = Math.round(23 * Math.sqrt(1 - ((10 - y) / 11) ** 2));
    for (let x = -hw; x <= hw; x++) {
      const seg = Math.floor((Math.asin(x / (hw + 0.5)) / Math.PI + 0.5) * 7), dark = x > hw * 0.4;
      px.set(m + x, top - 47 + y, seg % 2 ? (dark ? CREAM[1] : CREAM[2]) : dark ? clothShade : cloth);
    }
  }
  for (let x = -23; x <= 23; x++) { const k = (x + 23) % 7; if (k > 0 && k < 6) px.set(m + x, top - 36, Math.floor((x + 23) / 7) % 2 ? CREAM[1] : clothShade); }
  px.vline(m, top - 50, 3, GOLD[1]);
  px.sprite([...HATS.topper, ...FACE, ...SUIT], dressed(r), m - 9, top - 23); // whose stand it is
  px.rect(x0 + 1, top - 12, 40, 3, WOOD[2]).hline(x0 + 1, top - 12, 40, WOOD[3]); // the table, a cloth over it
  for (let x = 0; x < 38; x++) px.vline(x0 + 2 + x, top - 10, x % 6 === 0 || x % 6 === 5 ? 8 : 9, x % 12 < 6 ? cloth : clothShade);
  for (let x = 0; x < 38; x += 3) px.set(x0 + 2 + x, top - 9, GOLD[2]);
  px.vline(x0 + 3, top - 1, 2, WOOD[0]).vline(x0 + 38, top - 1, 2, WOOD[0]);
  for (let y = 0; y < 11; y++) { // the barrel, on its side
    const bulge = Math.round(1.6 * Math.sin((y / 10) * Math.PI));
    for (let x = -bulge; x < 15 + bulge; x++) px.set(m + 3 + x, top - 23 + y, x === 2 || x === 12 ? '#8A94B4' : y < 2 ? WOOD[3] : y > 8 ? WOOD[0] : (y % 3 === 2 ? WOOD[1] : WOOD[2]));
  }
  px.rect(m + 19, top - 17, 3, 1, GOLD[1]).set(m + 20, top - 18, GOLD[1]).set(m + 21, top - 16, GOLD[0]);
  px.rect(x0 + 3, top - 17, 7, 5, '#8A94B4').hline(x0 + 2, top - 18, 9, '#A9B2CC').set(x0 + 9, top - 20, WOOD[1]).set(x0 + 8, top - 19, WOOD[1]); // the pot
  px.disc(m + 0.5, top - 4.5, 4.4, CREAM[2]).sprite(['...l.', '..n..', 'aa.aa', 'aWaaa', 'aaaaA', '.aaA.'], { l: '#7DB46C', n: WOOD[0], a: '#DB5B6B', A: '#B9445C', W: '#F9C0BC' }, m - 2, top - 8); // apples, says the cloth
  px.sprite(MUG, { w: CREAM[2], W: PINK[1], h: CREAM[0] }, m + 19, top - 15);
  smoke(late, x0 + 8, top - 19, { rise: 14, drift: 4, n: 3, dur: 4, cols: ['#E3E6F2', '#D3D8EA'] });
}

const BALLOON = ['..bbb..', '.bWbbb.', 'bWbbbbB', 'bbbbbbB', 'bbbbbbB', '.bbbBB.', '..bBB..', '...b...'], STAR = ['....g....', '....g....', '...gyg...', 'gggyyyggg', '.gyWyyyg.', '..gyyyg..', '..gyyyg..', '.ggg.ggg.', '.g.....g.'];
/** Balloons for sale, 24 wide: the whole bunch leans in the breeze. */
function balloons(front: Px, parts: Part[], r: Dice, x: number): void {
  const who = dressed(r), hand: Spot = [x + 16, top - 13], cols = shuffled(r, [PINK, TEAL, PLUM, INDIGO.slice(1), GOLD, PINK, TEAL]);
  front.sprite([...HATS.cone, ...FACE.slice(0, 1), ...FACE.slice(1)], who, x + 8, top - 15).sprite(RAISED, who, x + 8, top - 11);
  const p = new Px(34, 46), ox = x - 1, oy = top - 58, at: Spot[] = [[4, 20], [21, 18], [12, 23], [1, 9], [24, 8], [8, 3], [17, 1]];
  at.forEach(([X, Y]) => p.line(X + 3, Y + 8, hand[0] - ox, hand[1] - oy, '#9AA3C8'));
  at.forEach(([X, Y], i) => p.sprite(BALLOON, { b: cols[i][1], W: cols[i][2], B: shade(cols[i][1]) }, X, Y));
  p.sprite(STAR, { g: GOLD[1], y: GOLD[2], W: GOLD[3] }, 12, 11);
  parts.push({ type: 'sway', ...cut(p, ox, oy, (c) => (c === '#9AA3C8' ? '' : line(c)))!, amp: 2, dur: T(3.4 + r()), delay: T(-r() * 3) });
}

/** A floor to dance on, 48 wide, a mirror ball over it. */
function dancing(px: Px, parts: Part[], r: Dice, x0: number): void {
  const m = x0 + 24, y0 = top - 46;
  for (const x of [x0 + 1, x0 + 46]) { px.rect(x, y0 + 4, 2, 43, PLUM[1]).vline(x + 1, y0 + 4, 43, PLUM[0]); px.sprite(['.g.', 'gyg', '.g.'], { g: GOLD[1], y: GOLD[3] }, x - 1, y0 + 1); }
  for (let i = 0; i <= 44; i++) { const y = y0 + 6 + Math.round(4 * Math.sin((i / 44) * Math.PI)); px.set(x0 + 2 + i, y, CORD); if (i % 6 === 3) { const c = [PINK[1], GOLD[1], TEAL[1], PLUM[1]][((i - 3) / 6) % 4]; px.hline(x0 + 1 + i, y + 1, 3, c).set(x0 + 2 + i, y + 2, c); } } // pennants
  px.vline(m, y0 + 10, 4, '#8A93B8');
  for (let x = 0; x < 48; x++) for (let y = 0; y < 5; y++) px.set(x0 + x, G + y, (Math.floor((x + y) / 5) + Math.floor(y / 2)) % 2 ? '#B7A3DA' : '#EDE6FA'); // the floor
  const tints = [['#EEF1FB', '#C9D1EE'], ['#F6B0CB', '#E3E8F8'], ['#98D9D2', '#EEF1FB'], ['#FBE08A', '#C9D1EE']];
  [0, 1, 2].forEach((of) => {
    const p = new Px(56, 50), c = 28;
    p.disc(c + 0.5, 8.5, 5.4, (x, y) => ((x + of) % 3 === 0 || y % 3 === 0 ? '#9FA9D2' : tints[(x + y + of) % 4][(x * y + of) % 2])).set(c - 2, 5, WHITE).set(c - 3, 6, WHITE).set(c - 2, 6, WHITE);
    p.outline('#6F79AE');
    for (let i = 0; i < 9; i++) { const a = ((i * 3 + of) / 27) * Math.PI, d = 14 + ((i * 7 + of * 5) % 17); const x = Math.round(c + Math.cos(a) * d * 1.25), y = Math.round(9 + Math.sin(a) * d); p.rect(x, y, 2, 1, [GOLD[2], PINK[2], TEAL[2]][i % 3] + 'cc'); } // flecks of light
    parts.push({ type: 'frame', px: p, x: m - c, y: y0 + 11, of, n: 3, dur: 1.8 });
  });
  const pair = [guest(dressed(r), pick(r, ['cone', 'crown'] as Hat[]), FACE, GOWN_UP), guest(dressed(r), 'topper', FACE, SUIT_UP), guest(dressed(r), 'cone', FACE, r() < 0.5 ? SUIT_UP : GOWN_UP)];
  pair.forEach((p, i) => parts.push({ type: i === 1 ? 'hop' : 'pace', px: p, x: x0 + 2 + i * 13, y: top - 16, dur: T([2.2, 1.3, 2.6][i] + r() * 0.5), delay: T(-r() * 2) }));
}

const LION = [
  '...........o......', '...........h......', '..........hhH.....', '..........iii.....', '.........bbbbb....', '.........bbkbbk...', '.........bbbbnn...', '.........bbbwww...',
  '........bbbbww....', '.......bbbbbB.....', '.....bbbbbbbB.....', 't...bbbbbbbbB.....', 'tt.bbbbbbbbbB.....', '.ttbbbbbbbbBBff...', '..tbbbbbbbBB.fff..',
];
/** A sea lion on the end of the jetty, come up to see what the noise is about. */
function seaLion(px: Px, parts: Part[], r: Dice, x0: number): void {
  for (let x = 0; x < 22; x++) px.vline(x0 + x, top - 5, 6, x % 7 === 6 ? WOOD[0] : WOOD[2]);
  px.hline(x0, top - 5, 22, WOOD[3]).hline(x0, top - 1, 22, WOOD[1]);
  const [h, i, o] = pick(r, PAPER), p = new Px(20, 17).sprite(LION, { o, h, H: shade(h), i, b: '#9A7A6E', B: '#7D5F58', t: '#7D5F58', f: '#7D5F58', k: '#2B2F3A', n: '#54403F', w: '#C9AE9F' }, 1, 1).outline(line);
  parts.push({ type: 'bob', px: p, x: x0 + 1, y: top - 21, dur: 1.9, delay: T(-r() * 2) });
}

/** A lamp on an iron post; the cords hang from these. Its head is at y0. */
function post(px: Px, x: number, y0: number): void {
  px.vline(x, y0 + 5, top - y0 - 4, IRON[1]).vline(x + 1, y0 + 5, top - y0 - 4, IRON[0]).rect(x - 1, top - 3, 4, 4, IRON[0]).hline(x - 1, top - 3, 4, IRON[1]);
  px.sprite(['..gg..', '.yYYy.', 'yYWYYy', 'yYYYYy', '.yYYy.', '.iiii.'], { g: GOLD[1], y: '#FFDF8E', Y: '#FFEDB5', W: WHITE, i: IRON[0] }, x - 2, y0 - 1);
}

/* ----------------------------------------------------------------- the quay */
type Act = 'band' | 'popcorn' | 'cider' | 'balloons' | 'dancing' | 'lion' | 'friends' | 'astride' | 'family';
/** How much of the quay each takes. */
const ROOM: Record<Act, number> = { band: 68, popcorn: 46, cider: 56, balloons: 32, dancing: 54, lion: 26, friends: 38, astride: 18, family: 36 };
const SHOWPIECES: Act[] = ['band', 'dancing', 'popcorn'], OTHERS: Act[] = ['cider', 'friends', 'balloons', 'lion', 'family', 'astride'];
/** What fills a wide quay, again and again. */
const FILL: Act[] = ['friends', 'popcorn', 'family', 'balloons', 'band', 'astride', 'cider', 'friends', 'dancing', 'family'];

function newYearStrip(w: number, seed: number): Strip {
  const r = rng(seed), back = new Px(w, QUAY_H), mid = new Px(w, QUAY_H), front = new Px(w, QUAY_H);
  const sky: Part[] = [], parts: Part[] = [], late: Part[] = [], light: Spot[][] = [];
  // ---- the tower, and beside it, on the side with more room, where Clawd works: both whole on the narrowest strip
  let cx = clampI(w * (0.3 + r() * 0.4), 18, w - 18);
  const need = STAGE + 21;
  if (Math.max(cx, w - cx) < need) cx = cx < w / 2 ? w - need : need;
  const right = w - cx >= cx, S = right ? cx + 19 : cx - 19 - STAGE;
  const spots = stage(mid, front, S), at = (x: number) => clampI(x, 34, Math.max(34, w - 35));
  const show = fireworks(spots, [at(spots.pad - 10 - r() * 16), -42 - Math.round(r() * 6)], [at(spots.pad + 4 + r() * 14), -44 - Math.round(r() * 6)], seed);

  // ---- who stands where: every act has a stretch of the quay to itself, in a different order each time
  const [x0, x1] = right ? [cx - 18, S + STAGE] : [S, cx + 18];
  const sides = [{ a: 2, b: x0, acts: [] as Act[] }, { a: x1, b: w - 2, acts: [] as Act[] }];
  const free = (s: (typeof sides)[number]) => s.b - s.a - s.acts.reduce((n, a) => n + ROOM[a], 0);
  /** Gives an act a place on the emptier side. False when it fits on neither. */
  const settle = (what: Act): boolean => {
    const [side] = sides.filter((s) => free(s) >= ROOM[what]).sort((p, q) => free(q) - free(p));
    side?.acts.push(what);
    return side !== undefined;
  };
  [...shuffled(r, SHOWPIECES), ...OTHERS].forEach(settle);
  while (shuffled(r, FILL).filter(settle).length > 0); // then whatever fits, round after round
  const placed: [Act, number][] = [], gaps: number[] = [];
  for (const { a, b, acts } of sides) {
    const twins = (l: Act[]) => l.filter((k, i) => k === l[i + 1] || (k === l[i + 2] && k === 'band')).length;
    const order = Array.from({ length: 12 }, () => shuffled(r, acts)).sort((p, q) => twins(p) - twins(q))[0], xs = spread(r, order.map((k) => ROOM[k]), a, b, 0.3);
    order.forEach((k, i) => { placed.push([k, xs[i]]); if (i) { const end = xs[i - 1] + ROOM[order[i - 1]]; gaps.push(end + ((xs[i] - end) >> 1)); } });
  }

  // ---- behind it all: the railing, the lamps, cords of bulbs tied off under the tower's cornice
  const rail = new Px(w, QUAY_H).hline(0, top - 12, w, IRON[1]).hline(0, top - 11, w, '#C3CBE8').hline(0, top - 7, w, '#C3CBE8').hline(0, top - 3, w, '#C3CBE8');
  for (let x = 5; x < w; x += 15) rail.rect(x, top - 13, 2, 14, IRON[1]).vline(x + 1, top - 13, 14, IRON[0]).hline(x, top - 14, 2, GOLD[1]);
  const posts: Spot[] = [];
  for (const x of [4, ...gaps, w - 6].sort((p, q) => p - q)) if (Math.abs(x - cx) > 44 && (x < S + 8 || x > S + STAGE - 4) && (!posts.length || x - posts.at(-1)![0] > 56)) posts.push([x, top - 68 - (x % 4)]);
  for (const side of [posts.filter(([x]) => x < cx).reverse(), posts.filter(([x]) => x > cx)]) {
    let from: Spot = [side[0]?.[0] < cx ? cx - 13 : cx + 13, top - 58];
    for (const [x, y] of side) { const to: Spot = [x, y + 4]; light.push(cord(back, from, to, Math.min(11, 3 + Math.abs(to[0] - from[0]) / 10))); from = to; }
  }
  for (const [x, y0] of posts) post(mid, x, y0);
  tower(mid, cx);

  // ---- the crowd: up on their toes when a rocket climbs, arms in the air when it opens
  const round = show.dur * 1000;
  const watcher = (looks: Px[], x: number, foot = top): Part => { // drawings: standing, looking up, cheering
    const y = foot - looks[0].h + 2, beats: Beat[] = [], late0 = r() * 240;
    show.opens.forEach((open, i) => {
      const t = open + late0, on = (ms: number, up: number, n: number) => beats.push([(t + ms) % round, x, y - up, n]);
      beats.push([show.leaves[i] + 160 + late0, x, y, 1]);
      [0, 420, 840].slice(0, 2 + Math.floor(r() * 2)).forEach((k) => { on(k, 0, 2); on(k + 90, 2, 2); on(k + 180, 3, 2); on(k + 270, 1, 2); on(k + 350, 0, 2); });
      on(1500 + r() * 700, 0, 0);
    });
    return act(looks, inOrder(beats), show.dur);
  };
  const looks = (hat: Hat, gown: boolean, coat?: string) => { const who = dressed(r, coat), low = gown ? GOWN : SUIT, high = gown ? GOWN_UP : SUIT_UP; return [guest(who, hat, FACE, low), guest(who, hat, AWE, low), guest(who, hat, FACE, high)]; };
  const anyHat = () => pick(r, ['cone', 'cone', 'topper', 'crown'] as Hat[]);
  const one0 = (x: number) => parts.push(watcher(looks(anyHat(), r() < 0.45), x - WAIST)); // x: the middle of them
  /** Somebody with a sparkler in the hand. */
  const sparkler = (x: number) => {
    const p = guest(dressed(r), anyHat(), FACE, RAISED, { extra: (q) => q.line(12, 5, 14, 1, '#8A94B4'), beside: 2 });
    const y = top - 16; for (let j = 0; j < p.h; j++) for (let i = 0; i < p.w; i++) front.set(x - WAIST + i, y + j, p.get(i, j));
    [['..f..', '.fFf.', 'fFWFf', '.fFf.', '..f..'], ['f...f', '.fFf.', '.FWF.', '.fFf.', 'f...f'], ['.f.f.', 'f.F.f', '.FWF.', 'f.F.f', '.f.f.']].forEach((rows, of) => late.push({ type: 'frame', px: one(rows, { f: '#F2A93B', F: '#FFD970', W: WHITE }), x: x - WAIST + 12, y: y - 2, of, n: 3, dur: 0.5 }));
  };
  /** Somebody with a paper horn, blown now and then and when a shell opens. */
  const blower = (x: number) => {
    const who = dressed(r), hat = anyHat(), pal = { i: PINK[1], q: GOLD[2], o: PINK[0] };
    const curled = (q: Px) => q.sprite(['.io', 'iqi'], pal, 9, 9), out = (q: Px) => q.sprite(['.........', 'iqiqiqiqo'], pal, 9, 9);
    const list = [guest(who, hat, FACE, SUIT, { extra: curled, beside: 5 }), guest(who, hat, FACE, SUIT, { extra: out, beside: 5 }), guest(who, hat, FACE, SUIT_UP, { beside: 5 })];
    const beats: Beat[] = [], y = top - 16, X = x - WAIST, toot = (t: number) => { for (const [ms, n] of [[0, 1], [330, 0], [450, 1], [1000, 0]]) beats.push([(t + ms) % round, X, y, n]); };
    show.opens.forEach((open) => { toot(open + 1300 + r() * 300); beats.push([(open + 80) % round, X, y, 2]); });
    for (let t = 4200 + r() * 1500; t < round - 3000; t += 4200 + r() * 2600) if (show.opens.every((o) => Math.abs(o - t) > 3200)) toot(t);
    parts.push(act(list, inOrder(beats), show.dur));
  };
  const alone: number[] = [];
  const astride = (x: number) => {
    const who = { ...dressed(r), u: pick(r, [TEAL[1], PINK[1], GOLD[1], PLUM[1]]), v: '#4A4F78', a: PINK[0], E: pick(r, ['#4A3428', '#7B5236', '#2F3350']) }, all = { ...who, U: shade(who.u) };
    const draw = (rows: string[]) => new Px(13, 25).sprite([...rows, ...UNDER], all, 1, 1).outline(line), up = draw(ASTRIDE_UP);
    parts.push(watcher([draw(ASTRIDE), draw(ASTRIDE), up], x - 6));
  };

  for (const { a, b } of sides) { // whoever is on their own, wherever two acts leave room for them
    const taken = placed.filter(([, x]) => x >= a && x < b).sort((p, q) => p[1] - q[1]).map(([k, x]): [number, number] => [x, x + ROOM[k]]);
    [[a, a] as [number, number], ...taken].forEach(([, from], i) => {
      const to = taken[i]?.[0] ?? b, n = Math.floor((to - from) / 15);
      for (let k = 0; k < n; k++) alone.push(Math.round(from + ((k + 0.5) / n) * (to - from) + (r() - 0.5) * 3));
    });
  }
  const seen: Partial<Record<Act, number>> = {};
  alone.forEach((x) => (r() < 0.24 ? sparkler : one0)(clampI(x, 8, w - 9)));
  for (const [what, x] of placed) {
    const look = (seen[what] = (seen[what] ?? -1) + 1);
    if (what === 'band') light.push(bandstand(mid, parts, late, r, x + 3, look));
    else if (what === 'dancing') dancing(mid, parts, r, x + 3);
    else if (what === 'popcorn') {
      const flip = r() < 0.5, X = flip ? x + 13 : x + 1;
      light.push(popcorn(mid, parts, r, X, look));
      front.sprite([...HATS.topper, ...FACE, ...HOLDING], { ...dressed(r), u: PINK[1], v: CREAM[2] }, flip ? x + 1 : x + 36, top - 15);
    } else if (what === 'cider') { cider(mid, late, r, x + 7, look); one0(r() < 0.5 ? x + 5 : x + 51); } else if (what === 'balloons') balloons(front, parts, r, x + 2);
    else if (what === 'lion') seaLion(mid, parts, r, x + 2);
    else if (what === 'friends') { one0(x + 7); (r() < 0.5 ? sparkler : one0)(x + 18); one0(x + 30); } else if (what === 'astride') astride(x + 9);
    else { blower(x + 7); (r() < 0.5 ? astride : one0)(x + 26); }
  }

  // ---- the planks, their edge, the water under them; and what has come down on it all evening
  for (let x = 0; x < w; x++) {
    for (let y = 0; y < 5; y++) if (!['#B7A3DA', '#EDE6FA'].includes(mid.get(x, G + y) ?? '')) mid.set(x, G + y, y === 0 ? DECK[3] : (x + y * 2) % 13 === 0 ? DECK[1] : r() < 0.1 ? DECK[3] : DECK[2]);
    mid.set(x, G + 5, DECK[1]).set(x, G + 6, DECK[0]);
    for (const y of [7, 8]) mid.set(x, G + y, x % 22 < 3 ? DECK[y === 7 ? 0 : 1] : (x * 5 + y * 9) % 17 < 4 ? WATER[2] : (x * 3 + y * 7) % 23 < 3 ? GOLD[2] : WATER[1]);
  }
  back.outline(line);
  for (const layer of [mid, front]) layer.outline(line);
  for (const layer of [back, mid, front]) for (let y = 0; y < QUAY_H; y++) for (let x = 0; x < w; x++) rail.set(x, y, layer.get(x, y));
  for (let i = 0; i < w / 6; i++) rail.set(2 + Math.floor(r() * (w - 4)), G + Math.floor(r() * 5), pick(r, [GOLD[1], PINK[1], TEAL[1], PLUM[1], GOLD[2]]));
  for (const group of light) parts.push(...bulbs(group, r, T(2.4 + r() * 1.2)));

  // ---- shells of others, farther off, in answer to Clawd's
  const [open0, open1] = show.opens, n = w < 150 ? 0 : clampI((w - 40) / 95, 1, 12);
  const kinds = shuffled(r, FAR_SHELLS);
  const stretch = (w - 44) / Math.max(1, n), order = shuffled(r, Array.from({ length: n }, (_, i) => i));
  for (const [i, place] of order.entries()) {
    const kind = kinds[i % kinds.length], { list, mid: c } = shell(kind, seed + 31 * i), beats: Beat[] = [];
    const x = clampI(22 + stretch * (place + 0.2 + r() * 0.6), c, w - c - 1);
    const y = -26 - Math.round(r() * 36), clear = show.bursts.map(([bx]) => Math.abs(bx - x) > 46); // never into one of Clawd's
    if (clear[1]) openAt(beats, open1 + [-170, 330, -60, 760, 1150, 1500, 1900, 2250][i % 8], x - c, y - c, round);
    if (clear[0]) openAt(beats, open0 + 500 + ((i * 3) % Math.max(n, 1)) * 330 + r() * 160, x - c, y - c, round);
    if (!beats.length) continue;
    sky.push(act(list, inOrder(beats), show.dur));
  }

  // ---- the ball on the mast comes down as the last rocket goes up, and climbs back when nobody is looking
  const drawings = ball(), bx = cx - 7, low = top - 86, down: Beat[] = [];
  for (let i = 0; i < 8; i++) down.push([0 + i * 260, bx, low, 3 - (i % 2) * 3]);
  for (let i = 0; i < 9; i++) down.push([2400 + i * 170, bx, low - 1 - i, i % 3]);
  for (let t = 4200, i = 0; t < round - 5200; t += 620, i++) down.push([t, bx, low - 9, i % 3]);
  for (let i = 0; i < 9; i++) down.push([round - 5000 + i * 520, bx, low - 8 + i, i % 3]);
  parts.push(act(drawings, inOrder(down), show.dur));

  const box = boxOf(w, QUAY_H, cx - 16, 0, cx + 16, top + 1);
  return { px: rail, landmark: cx, box, parts: [...sky, ...parts, ...late, ...show.parts] };
}

/* ------------------------------------------------------- the town across the bay */
const SHORE = 96; // how high the water reaches, from the bottom
/** A wall in the light, one in the shade, a dark window. */
const WALLS = [['#D5DBF2', '#BFC8E8', '#AEB9E0'], ['#DDD6EF', '#C8BEE3', '#B8ACD9'], ['#CCDAF0', '#B5C7E6', '#A5B9DE'], ['#E3DBEB', '#CFC3DD', '#BFB1D1']];
const GLOW = ['#F6CF78', '#F9DD9C'];
type Top = 'flat' | 'step' | 'spire' | 'crown' | 'slope';
/** A tall building on the shore, `h` high; its windows, some of them lit. Returns where its lights are. */
function block(px: Px, r: Dice, x0: number, wd: number, h: number, [lit, shadeOf, dark]: string[], roof: Top): void {
  const y1 = px.h - SHORE, y0 = y1 - h, side = Math.max(2, Math.round(wd * 0.3));
  for (let y = y0; y <= y1; y++) for (let x = 0; x < wd; x++) px.set(x0 + x, y, x >= wd - side ? shadeOf : lit);
  for (let y = y0 + 3; y < y1 - 1; y += 3) for (let x = 1; x < wd - 1; x += 2) if (x !== wd - side - 1) px.set(x0 + x, y, r() < 0.42 ? pick(r, GLOW) : dark);
  const m = x0 + (wd >> 1);
  if (roof === 'step') px.rect(x0 + 2, y0 - 3, wd - 4, 3, lit).rect(x0 + wd - side, y0 - 3, side - 2, 3, shadeOf).rect(m - 1, y0 - 6, 3, 3, shadeOf);
  if (roof === 'spire') { for (let i = 0; i < 12; i++) { const hw = Math.floor(((11 - i) / 12) * (wd / 2)); for (let x = -hw; x <= hw; x++) px.set(m + x, y0 - 1 - i, x > hw * 0.2 ? shadeOf : lit); } px.vline(m, y0 - 18, 7, dark).set(m, y0 - 19, '#F08FB0'); }
  if (roof === 'crown') { px.hline(x0, y0 - 1, wd, '#8ED2CC').hline(x0 + 1, y0 - 3, wd - 2, '#8ED2CC').rect(x0 + 1, y0 - 2, wd - 2, 1, lit).vline(m, y0 - 8, 5, dark); }
  if (roof === 'slope') for (let i = 0; i < 6; i++) for (let x = i; x < wd; x++) px.set(x0 + x, y0 - 1 - i, x >= wd - side ? shadeOf : lit);
}
const PALM = ['.gg.gg.', 'g.ggg.g', '..gtg..', '...t...', '...t...', '...t...', '...t...', '...t...', '...t...'];
/** A tall ship at its moorings, dressed with lights. */
const SHIP = [
  '........m.............', '........m.......m.....', '..m.....m.......m.....', '..m...sssss.....m.....', '..m...sssss...ssss....', '.sss..sssss...ssss....', '.sss....m.....ssss..b.', '.sss..ssssss....m..b..', '..m...ssssss..sssss...',
  '.ssss.ssssss..sssss...', '.ssss.ssssss..sssss...', '..m.....m.......m.....', 'hhhhhhhhhhhhhhhhhhhhh.', '.hhlhlhlhlhlhlhlhhhh..', '..hhhhhhhhhhhhhhhhh...',
];
function newYearBack(w: number, seed: number): Px {
  const r = rng(seed * 17 + 3), h = BACKDROP_H, px = new Px(w, h), sea = h - SHORE; // the first row of the water
  for (let i = 0; i < Math.max(4, w / 36); i++) { // stars
    const x = 3 + Math.floor(r() * (w - 6)), y = 5 + Math.floor(r() * 46);
    if (r() < 0.35) px.sprite(['..a..', '..a..', 'aabaa', '..a..', '..a..'], { a: '#F6E2A6', b: '#EFC65A' }, x - 2, y - 2); else px.set(x, y, '#EFC65A');
  }
  // the town on one side, the bridge from there to the other
  const west = r() < 0.5, span = clampI(w * 0.42, 70, 230), t0 = west ? clampI(w * (0.03 + r() * 0.05), 2, w) : w - span - clampI(w * (0.03 + r() * 0.05), 2, w);
  const foot = west ? t0 + span - 6 : t0 + 6, far = west ? w + 8 : -8, long = Math.abs(far - foot), dir = west ? 1 : -1;
  const deck = (k: number) => Math.round(sea - 5 - 27 * Math.sin(Math.min(1, k * 1.04) * Math.PI) ** 0.8 - 3 * k);
  for (let i = 0; i <= long; i++) { // piers first, then the roadway they carry
    const k = i / long, x = foot + dir * i, y = deck(k);
    if (i % 13 === 6 && y < sea - 5) px.rect(x, y, 2, sea - y + 1, '#C3CDEB').vline(x + 1, y, sea - y + 1, '#AFBCE2').hline(x - 1, y + 3, 4, '#AFBCE2');
  }
  for (let i = 0; i <= long; i++) { const x = foot + dir * i, y = deck(i / long); px.set(x, y, '#93A4DA').set(x, y + 1, '#A9B7E4').set(x, y + 2, '#BCC7EA'); if (i % 8 === 2) px.set(x, y - 2, GLOW[0]).set(x, y - 1, '#A9B7E4'); }
  // low houses and palms all along the shore
  for (let x = 0; x < w; x += 5 + Math.floor(r() * 6)) {
    if (r() < 0.25) continue;
    const wd = 5 + Math.floor(r() * 7), up = 2 + Math.floor(r() * 5), [lit, sh] = pick(r, WALLS);
    px.rect(x, sea - up, wd, up + 1, lit).rect(x + wd - 2, sea - up, 2, up + 1, sh); for (let i = 1; i < wd - 1; i += 2) if (r() < 0.6) px.set(x + i, sea - up + 1 + Math.floor(r() * (up - 1)), pick(r, GLOW));
  }
  // the tall ones: tallest in the middle
  const roofs = shuffled(r, ['spire', 'crown', 'step', 'slope', 'flat', 'crown', 'step', 'flat'] as Top[]);
  const towers: { x: number; wd: number; h: number; wall: string[]; roof: Top }[] = [];
  for (let x = t0 + 4, i = 0; x < t0 + span - 12; i++) {
    const wd = 9 + Math.floor(r() * 7), k = (x + wd / 2 - t0) / span, tall = 13 + 27 * Math.sin(k * Math.PI) ** 1.3 * (0.62 + r() * 0.42);
    towers.push({ x, wd: wd | 1, h: Math.round(tall), wall: pick(r, WALLS), roof: roofs[i % roofs.length] });
    x += wd - (r() < 0.35 ? 2 : -1 - Math.floor(r() * 3));
  }
  for (const t of [...towers].sort((p, q) => q.h - p.h)) block(px, r, t.x, t.wd, t.h, t.wall, t.roof);
  for (let i = 0, x = t0 + span * (west ? 0.62 : 0.12); i < 5; i++) for (let y = 0; y < 5; y++) for (let X = -y; X <= y; X++) px.set(x + i * 7 + X, sea - 5 + y, X > 0 ? '#DDE3F4' : '#F6F8FE'); // white sails over the hall by the water
  for (let i = 0; i < w / 26; i++) { const x = Math.floor(r() * (w - 8)); if (Math.abs(x - t0 - span / 2) > span * 0.2) px.sprite(PALM, { g: '#A9CFC6', t: '#C9BBB4' }, x, sea - 8 - Math.floor(r() * 2)); }
  const berth = west ? clampI(foot + long * 0.32, 0, w - 24) : clampI(foot - long * 0.32 - 22, 2, w - 24);
  px.sprite(SHIP, { m: '#A08C96', s: '#FBFBFF', b: '#A08C96', h: '#A58A96', l: GLOW[0] }, berth, sea - 14);

  // the bay: long quiet strokes, the town upside down in it, and under every light a broken trail
  const over = [...px.d], bright = new Set([...GLOW, '#8ED2CC', '#F08FB0']);
  for (let y = sea; y < h; y++) for (let x = 0; x < w; x++) {
    const d = y - sea, lean = [0, 1, 0, -1][(d >> 1) % 4], c = over[(sea - 1 - Math.round(d * 1.1)) * w + clampI(x + lean, 0, w - 1)];
    px.set(x, y, d === 0 ? '#BCCBED' : c && d < 34 ? '#D0DBF3' : '#DEE8F9');
  }
  for (let y = sea + 2; y < h; y += 2) for (let x = Math.floor(r() * 20); x < w; x += 16 + Math.floor(r() * 34)) px.hline(x, y, 5 + Math.floor(r() * 12), r() < 0.55 ? '#EDF3FD' : '#C9D7F3');
  for (let x = 0; x < w; x++) {
    let n = 0; // how many lights stand over this column
    for (let y = sea - 50; y < sea; y++) if (bright.has(over[y * w + x] ?? '')) n++;
    if (n < 2) continue;
    for (let d = 3 + Math.floor(r() * 4); d < 14 + n * 3; d += 3 + Math.floor(r() * 4)) px.hline(x - 1, sea + d, 2 + Math.floor(r() * 2), r() < 0.6 ? '#F7DB97' : '#F9E8BE');
  }
  mist(px, { from: 82, to: 40, seed });
  return px;
}

/* --------------------------------------------------- particles and creature */
const PAPERS = [['#E9A93A', '#F5C968'], ['#E2749F', '#F29CBC'], ['#3FB0AB', '#7FCFC8'], ['#8A6BC0', '#AE96DA'], ['#5F70C2', '#8C9BDF']];
const particles: ParticleSet = {
  speed: [18, 32],
  items: [
    [30, (r) => { const [a, b] = pick(r, PAPERS); return one(pick(r, [['ab'], ['a', 'b'], ['a.', '.b'], ['.a', 'b.']]), { a, b }); }, 'fall'], // confetti
    [16, (r) => { const [a, b] = pick(r, PAPERS); return one(pick(r, [['aa', 'bb'], ['aa.', '.bb'], ['.aa', 'bb.']]), { a, b }); }, 'fall'],
    [8, (r) => { const [a, b] = pick(r, PAPERS); return one(pick(r, [['.a.', 'a..', 'a..', '.b.', '..b', '..b', '.a.', 'a..', 'a..', '.b.'], ['.aa....bb.', 'a..b..a..b', '....bb....'], ['aa........', '..b...aa..', '...bbb..b.', '.........b']]), { a, b }); }, 'fall'], // a streamer
    [18, () => one(['..a..', '..a..', 'aabaa', '..a..', '..a..'], { a: '#F0CE74', b: '#E3A92F' }), 'twinkle'],
    [12, () => one(['.a.', 'aba', '.a.'], { a: '#F3D486', b: '#E3A92F' }), 'twinkle'],
  ],
};
/** An alarm clock on two legs: when it shakes, it rings. */
const CLOCK = [
  '..bB...o...Bb..', '.bbBB..o..BBbb.', '.bBB.ooooo.BBb.', '..B.rrrrrrr.B..', '...rrwwwwwrR...', '..rrwwwkwwwrR..', '..rwwkwkwwwwR..', '..rwwwkkwwwwR..', '..rwkwwkwwkwR..', '..rwkwwwwwkwR..', '..rwpwkwkwpwR..', '...rwwwkwwwR...', '....rRRRRRR....', '...rR.....rR...', '...kk.....kk...',
];
const critter: Critter = { px: new Px(17, 17).sprite(CLOCK, { b: GOLD[1], B: GOLD[0], o: '#8A93B8', r: TEAL[1], R: TEAL[0], w: '#FFFBEC', k: '#2B2F4A', p: PINK[2] }, 1, 1).outline((c) => (c === GOLD[0] || c === GOLD[1] ? '#8A5E1E' : '#1F5C66')), faces: 1 };

export const art: SkinArt = { stripH: QUAY_H, strip: newYearStrip, backdrop: newYearBack, particles, critter };
