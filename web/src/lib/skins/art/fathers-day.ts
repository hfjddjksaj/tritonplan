// Father's Day: a back garden on a summer evening. Washed denim and cedar wood, and embers. Clawd does the grilling.
import { BACKDROP_H } from '../look';
import { Px, mound, noise2, rng, type Dice } from './px';
import { T, boxOf, clampI, flipped, hillLine, lay, one, pick, shuffled, spread } from './kit';
import { BANG, CELL, MID, held, pose, script } from './clawd';
import { act, inOrder } from './stage';
import { FACES, GREY, HEADS, SKINS, edge, kid, person, who, type KidLook, type Look, type Outfit, type Who } from './folk';
import type { Beat, Critter, Part, ParticleSet, SkinArt, Strip } from './types';

const YARD_H = 102;
const G = YARD_H - 12, top = G - 1; // the first row of the lawn, and the row that feet stand on

/* ---------------------------------------------------------------- colours */
const DENIM = ['#506786', '#7189A6', '#97ADC3', '#BCCCDA', '#E0E8EF'];
const CEDAR = ['#8A5543', '#AD735D', '#C8937C', '#DFB9A6', '#F2DED2'];
const EMBER = ['#CF5A26', '#F08234', '#FBAE57', '#FFDA98'];
const STEEL = ['#66758A', '#8A98A8', '#B5C0CB', '#DDE4EA'];
const CREAM = ['#CDBFAE', '#EDE3D6', '#FBF7F1'];
const LAWN = ['#76918A', '#93ACA1', '#AFC4B6', '#CBDACB'];
const LEAVES = ['#6B8883', '#839E96', '#9DB5A9', '#B9CCBD', '#D4E0D0'];
const MEAT = ['#75463A', '#96604D', '#B47C64'], GREENS = ['#7C9F62', '#A3C084'], TOMATO = '#D9674E';
const INK = '#3A4254', WHITE = '#FFFFFF', NAVY = '#46597A';

/** The line around things here: a deeper shade of the thing's own colour, never black. */
function line(c: string): string {
  if (c.length > 7) return ''; // smoke, foam and light have no edge
  if (c === WHITE || CREAM.includes(c)) return '#A99C8E';
  if (c === INK) return '#6A7080';
  if (DENIM.includes(c) || c === NAVY) return '#4C617F';
  if (STEEL.includes(c)) return '#67768A';
  if (CEDAR.includes(c)) return '#7E4C3B';
  if (EMBER.includes(c)) return '#B85A2C';
  if (LAWN.includes(c) || LEAVES.includes(c)) return '#67827B';
  if (MEAT.includes(c)) return '#623A30';
  if (GREENS.includes(c)) return '#6A8A54';
  if (c === '#E9CFA6' || c === '#CFAF82') return '#A9875C';
  if (c === '#3B3540' || c === '#2F2B33' || c === '#4A3A40') return '#40353A';
  return c === GREY ? '#949AA8' : edge(c);
}

type Rows = string[];
type Pal = Record<string, string>;
/** A small drawing with its line round it; it starts one px up and left of where it is typed. */
const framed = (rows: Rows, pal: Pal, flip = false): Px => new Px(Math.max(...rows.map((s) => s.length)) + 2, rows.length + 2).sprite(rows, pal, 1, 1, { flip }).outline(line);
const put = (on: Px, rows: Rows, pal: Pal, x: number, y: number, flip = false): void => lay(on, framed(rows, pal, flip), x - 1, y - 1);
/** `o` over `u`, `a` of it. */
const mix = (u: string, o: string, a: number): string => '#'
  + [1, 3, 5].map((i) => Math.round(parseInt(o.slice(i, i + 2), 16) * a + parseInt(u.slice(i, i + 2), 16) * (1 - a)).toString(16).padStart(2, '0')).join('');

/* ------------------------------------------------------------ the fathers */
const JEANS: [string, string] = [DENIM[0], NAVY], KHAKI: [string, string] = ['#B7A48F', '#9E8A76'], CLAYS: [string, string] = ['#8F7B72', '#7A675F'];
const OUTFITS: Outfit[] = [
  [DENIM[2], DENIM[1], CREAM[2], ...KHAKI], ['#B9786A', '#9F6355', CREAM[2], ...JEANS], [CREAM[1], CREAM[0], EMBER[1], ...JEANS], [EMBER[2], EMBER[1], WHITE, DENIM[1], DENIM[0]],
  [STEEL[2], STEEL[1], WHITE, ...JEANS], [LAWN[1], LAWN[0], CREAM[2], ...CLAYS], [DENIM[1], DENIM[0], EMBER[3], ...KHAKI],
];
const TEE: Outfit = [STEEL[2], STEEL[1], STEEL[2], ...JEANS];
type Kin = (o?: Outfit, more?: Partial<Who>) => Who;
/** The people of one place belong together: faces of one shade, or the next. */
function kinOf(r: Dice): Kin {
  const b = pick(r, [0, 0, 0, 1, 1, 1, 2, 2, 3]), all = [SKINS[b], SKINS[b === 3 ? 2 : b + (r() < 0.5 && b > 0 ? -1 : 1)]], left = shuffled(r, OUTFITS);
  return (o, more) => { const wears = o ?? left.pop() ?? OUTFITS[0]; for (;;) { const p = who(r, wears, more); if (all.includes(p.s)) return p; } };
}
const OLD: Partial<Who> = { e: GREY };
/** A laughing mouth is red inside, not black: row `y` of the face. */
const lips = (p: Px, y: number, pal: Who): Px => { for (let x = 4; x < 11; x++) if (p.get(x, y) === pal.k) p.set(x, y, pal.s === SKINS[3] ? '#6E2F38' : '#B4525F'); return p; };
/** What grows on a face, the row of its mouth at `y`: 1 a moustache, 2 a full beard, 3 a goatee; and 4, a head that shines. */
type Hair = 0 | 1 | 2 | 3 | 4;
const beard = (p: Px, pal: Who, kind: Hair, x = 5, y = 9): void => {
  if (kind === 1) p.hline(x, y, 5, pal.e); else if (kind === 2) p.set(x, y, pal.e)
    .set(x + 4, y, pal.e).hline(x + 1, y + 1, 3, pal.e).set(x, y + 1, pal.e).set(x + 4, y + 1, pal.e); else if (kind === 3) p.hline(x + 1, y + 1, 3, pal.e); else if (kind === 4) p.hline(x, y - 4, 5, pal.s)
      .hline(x, y - 3, 5, pal.s).set(x + 1, y - 4, WHITE);
};
/** A straw hat is of straw, whatever else he wears. */
const hatted = (pal: Who, head: string): Who => (head === 'straw' ? { ...pal, h: '#E9CFA6', H: '#CFAF82', t: DENIM[1] } : pal);
const grown = (pal: Who, { over, ...look }: Look, hair: Hair = 0): Px => person(hatted(pal, look.head), { line, ...look, over: (p) => { lips(p, 9, pal); beard(p, pal, hair); over?.(p); } });
const child = (pal: Who, { over, ...look }: KidLook): Px => kid(pal, { line, ...look, over: (p) => { lips(p, 8, pal); over?.(p); } });
const glasses = (p: Px, x = 3, y = 8): void => { for (const X of [x + 2, x + 6]) p.set(X, y, STEEL[1]); p.set(x + 4, y, STEEL[1]); };
/** Any father: what he has on his head, what grows on his face. */
const sort = (r: Dice): { head: keyof typeof HEADS; hair: Hair } => pick(r, [
  { head: 'bare', hair: 2 }, { head: 'cap', hair: 0 }, { head: 'bare', hair: 4 }, { head: 'bare', hair: 1 }, { head: 'straw', hair: 3 },
  { head: 'knit', hair: 2 }, { head: 'bun', hair: 2 }, { head: 'bare', hair: 0 },
] as const);

/** Somebody sitting, seen from the front: 15 wide, 18 high, feet on row 16. */
function seated(pal: Who, head: keyof typeof HEADS, face: keyof typeof FACES, hair: Hair = 0, more?: (p: Px) => void): Px {
  const p = new Px(15, 18).sprite(HEADS[head], hatted(pal, head), 3, 1)
    .sprite(FACES[face], pal, 3, 6).sprite(['..jwtwj..', '.jjjtjjJ.', 'jjjjjjjJJ', 'jsppppPsJ', '.pppppPP.', '.pp...PP.', '.bb...bb.'], pal, 3, 10)
    .outline(line);
  lips(p, 9, pal); beard(p, pal, hair); more?.(p);
  return p;
}
/** Somebody sitting, looking to the left (or the right): 19 wide, 18 high; an arm goes from the shoulder over `arm`. */
function beside(pal: Who, head: keyof typeof HEADS, arm: [number, number][], hair: Hair = 0, flip = false): Px {
  const p = new Px(19, 18).sprite(HEADS[head], hatted(pal, head), 6, 1)
    .sprite(['.eeeeeee.', '.ssssssee', '.skskssee', '..cssse..'], pal, 6, 6)
    .sprite(['..jjjjJ..', '.jjjjjjJ.', '.jjjjjjJ.', '.jjjjjjJ.', 'ppppppPP.', 'pp.......', 'bb.......'], pal, 6, 10);
  if (hair === 1) p.hline(8, 9, 3, pal.e); else if (hair === 2) p.hline(8, 10, 5, pal.e).set(11, 9, pal.e).set(12, 9, pal.e); else if (hair === 4) p.hline(8, 5, 4, pal.s).hline(7, 6, 4, pal.s);
  arm.forEach(([x, y], i) => p.set(8 + x, 12 + y, i === arm.length - 1 ? pal.s : pal.J));
  p.outline(line);
  return flip ? flipped(p) : p;
}

/* ------------------------------------------------------- the grill and dad */
/** Where things are, counted from the middle of the grill's garden house. */
const SHELF = top - 12, tt = SHELF - 1; // the plank in front of the grill, and the row that Clawd stands on
const DAD = 35, DOG = -38, START = -14, PLATE = 9;

/** The garden house, the big barrel with its lid up, the lights. */
function cookout({ back, thread, mid, front, parts, late, r, props }: Yard, cx: number): void {
  const L = cx - 32, W = 53;
  // posts and beams, the ends of the rafters over them
  for (const x of [cx - 46, cx + 44]) back.rect(x, top - 64, 4, 65, CEDAR[2]).vline(x, top - 64, 65, CEDAR[3]).vline(x + 3, top - 64, 65, CEDAR[1]).rect(x - 1, top - 1, 6, 2, STEEL[1]);
  for (const [x, d] of [[cx - 42, 1], [cx + 43, -1]]) for (let i = 0; i < 9; i++) back.set(x + d * i, top - 52 - i, CEDAR[1]).set(x + d * i, top - 53 - i, CEDAR[2]);
  back.rect(cx - 49, top - 66, 100, 4, CEDAR[2]).hline(cx - 49, top - 66, 100, CEDAR[3]).hline(cx - 49, top - 63, 100, CEDAR[1]);
  for (let x = -46; x < 48; x += 9) back.rect(cx + x, top - 71, 3, 5, CEDAR[2]).vline(cx + x, top - 71, 5, CEDAR[3]).set(cx + x + 2, top - 67, CEDAR[1]);
  back.rect(cx - 47, top - 73, 96, 2, CEDAR[3]).hline(cx - 47, top - 72, 96, CEDAR[1]);
  // something climbs up one post and along the beam; over the dog it only hangs down
  const left = r() < 0.5, up = left ? cx - 45 : cx + 45, d = left ? 1 : -1, nz = noise2(Math.floor(r() * 1e6) + 3), vine = new Px(back.w, YARD_H);
  const leaf = (x: number, y: number) => vine.set(x, y, LEAVES[clampI(nz(x / 2, y / 2 + 7) * 6 - 0.6, 0, 4)]);
  for (let y = left ? 30 : 0; y < 66; y++) { const wide = 0.6 + nz(3, y / 6) * 4; for (let i = -Math.round(wide); i <= wide; i++) leaf(up + i, top - y); }
  for (let i = -5; i < 34; i++) { const wide = (1 - Math.max(0, i) / 36) * (3 + nz(i / 5, 40) * 7); for (let j = -Math.round(wide * 0.7); j <= wide; j++) leaf(up + d * i, top - 68 + j); }
  for (let i = 0; i < 14; i++) {
    const on = i < 6, x = on ? up - 1 + Math.floor(r() * 3) : up + d * Math.floor(r() * 24), y = on ? top - 34 - Math.floor(r() * 26) : top - 70 + Math.floor(r() * 6);
    if (vine.get(x, y)) vine.sprite(['.a.', 'aba', '.a.'], { a: pick(r, [WHITE, WHITE, DENIM[4]]), b: EMBER[2] }, x - 1, y - 1);
  }
  lay(front, vine.outline((c) => (LEAVES.includes(c) ? '#67827B' : '')), 0, 0);
  // two swags of lights
  for (const [a, b] of [[cx - 42, cx], [cx, cx + 43]]) for (let i = 0; i <= b - a; i++) {
    const y = top - 61 + Math.round(6 * Math.sin((i / (b - a)) * Math.PI)); thread.set(a + i, y, DENIM[0]);
    if (i % 8 === 4) parts.push({
      type: 'blink', px: one(['.d.', 'aba', 'aca', '.a.'], { a: EMBER[2], b: EMBER[3], c: '#FFF3D6', d: DENIM[0] }), x: a + i - 1, y,
      dur: T(2.2 + r() * 1.6), delay: T(-r() * 3),
    });
  }

  // the lid, up: its inside is pale and glows at the bottom
  for (let j = 0; j < 21; j++) {
    const cut = [5, 3, 2, 1, 1][j] ?? 0, y = top - 34 + j;
    for (let x = cut; x < W - cut; x++) {
      const rim = x < cut + 2 || x > W - cut - 3 || j < 2, k = (x * 7 + j * 3) % 23 < 2 && j < 15;
      mid.set(L + x, y, rim ? (j < 1 || x < cut + 1 ? DENIM[2] : DENIM[1]) : j > 16 ? mix(DENIM[4], EMBER[3], (j - 16) * 0.16) : k ? '#CBD7E1' : j < 5 ? '#D3DEE7' : DENIM[4]);
    }
  }
  mid.rect(L + 17, top - 37, 19, 2, CEDAR[2]).hline(L + 17, top - 37, 19, CEDAR[3]).rect(L + 19, top - 35, 2, 1, STEEL[1]).rect(L + 32, top - 35, 2, 1, STEEL[1]);
  // the chimney
  mid.rect(L + 2, top - 47, 6, 14, DENIM[1])
    .vline(L + 3, top - 47, 14, DENIM[2]).vline(L + 7, top - 47, 14, DENIM[0]).rect(L + 1, top - 49, 8, 2, DENIM[1])
    .hline(L + 1, top - 49, 8, DENIM[2]).rect(L + 1, top - 53, 8, 1, STEEL[1]).vline(L + 2, top - 52, 3, STEEL[1])
    .vline(L + 7, top - 52, 3, STEEL[1]);
  // the barrel under it, a vent with the coals behind it, how hot it is
  for (let j = 0; j < 8; j++) { const cut = [0, 0, 0, 0, 1, 2, 4, 7][j]; mid.hline(L + cut, SHELF + 1 + j, W - cut * 2, DENIM[[0, 1, 2, 1, 1, 1, 0, 0][j]]); }
  for (const x of [13, 27, 41]) mid.vline(L + x, SHELF + 2, 5, DENIM[0]);
  mid.disc(L + 6.5, SHELF + 4.5, 3, STEEL[1]).disc(L + 6.5, SHELF + 4.5, 2.2, CREAM[2]).set(L + 6, SHELF + 4, EMBER[0]).set(L + 7, SHELF + 3, EMBER[0]);
  mid.rect(L + 17, SHELF + 4, 7, 3, DENIM[0]); parts.push({ type: 'blink', px: one(['aba.bab', '.......', 'b.abab.'], { a: EMBER[1], b: EMBER[2] }), x: L + 17, y: SHELF + 4, dur: 1.7 });
  // the plank, two wheels and a leg
  const board = new Px(W + 7, 4); board.rect(1, 1, W + 5, 2, CEDAR[3]).hline(1, 2, W + 5, CEDAR[1]); lay(front, board.outline(line), L - 3, SHELF - 1);
  for (const x of [L + 8, L + 45]) mid.disc(x + 0.5, top - 2.5, 3.6, STEEL[0]).disc(x + 0.5, top - 2.5, 2.2, STEEL[2]).set(x, top - 3, INK);
  // what else is on the fire, and the fire
  for (const [x, rows] of [
    [2, ['ggg...', 'yyyyyb', 'yzyzyb', 'yyyyyb']], [11, ['m.g.t.', 'm.g.t.', 'mhghth', 'm.g.t.']],
  ] as [number, Rows][]) put(props, rows, { y: EMBER[3], z: EMBER[2], b: GREENS[1], g: GREENS[1], m: MEAT[1], t: TOMATO, h: CREAM[0] }, L + x + 1, tt - rows.length + 1);
  put(props, ['.mm.....', 'mMmmmmm.', '.mmMmmMm'], { m: TOMATO, M: '#F09A7C' }, L + 42, tt - 2);
  const FLAME = [['..a..', '..a..', '.aba.', '.bcb.'], ['.....', '.a...', '.aa..', 'abcb.'], ['.....', '...a.', '.aba.', '.bcba']];
  [1, 9, 21, 28, 35, 47].forEach((x, i) => FLAME.forEach((rows, k) => parts.push({
    type: 'frame', px: one(rows, { a: EMBER[1], b: EMBER[2], c: EMBER[3] }), x: L + x, y: tt - 3, of: (k + i) % 3, n: 3, dur: 0.6,
  })));
  // dad's box
  mid.rect(cx + DAD - 8, top - 3, 17, 4, CEDAR[3]).hline(cx + DAD - 8, top - 1, 17, CEDAR[1]).hline(cx + DAD - 8, top - 3, 17, CEDAR[4]);
  for (let i = 0; i < 5; i++) {
    const p = new Px(7, 6);
    p.disc(3.5, 3, 1.5 + (i % 3) * 0.6, ['#C3CFDACC', '#D3DCE5CC'][i % 2]);
    late.push({ type: 'puff', px: p, x: L + 2, y: top - 56, rise: 28, drift: r() < 0.5 ? 8 : -6, dur: 6, delay: T(-i * 1.2), at: T((i + 0.4) / 5) });
  }
}

const APRON: Outfit = [DENIM[2], DENIM[1], CREAM[2], ...JEANS];
/** Dad in every mood, 27 wide and 26 high; his feet are on row 24, his middle is column 13. */
const POP = { w: 27, h: 26, x: 13, feet: 24 };
const CLOTH: Pal = { w: WHITE, W: STEEL[2] };
const HAT = ['..www.ww..', '.wwwwwwww.', 'wwwwwwwwwW', '.wwwWwwWW.', '..wwWwwW..', '..wwwwwW..'];
function dads(r: Dice): Record<string, Px> {
  const pal = who(r, APRON, { e: '#8A6350', s: pick(r, [SKINS[0], SKINS[1], SKINS[2]]), w: WHITE, n: CREAM[2], t: EMBER[1], h: WHITE }), red = '#B4525F';
  const at = (look: Partial<Look>, hat: 'on' | 'flat' | 'tall' | 'off', more?: (p: Px) => void, patty = false): Px => {
    const o = new Px(POP.w, POP.h);
    lay(o, person(pal, { head: hat === 'on' ? 'chef' : 'bare', body: 'apron', line, ...look, extra: (p) => {
      if (hat !== 'on') beard(p, pal, 4);
      if (hat === 'flat') p.sprite(['.wwwwwww.', 'wwwwwwwwW'], CLOTH, 3, 5);
      p.sprite(['.a.', '.a.', 'aba', '.a.'], { a: EMBER[1], b: EMBER[0] }, 6, 11); // the tie is only printed on it
      look.extra?.(p);
    }, over: (p) => { lips(p, 9, pal); p.hline(5, 9, 5, pal.e); if (look.face === 'left') p.set(8, 9, pal.s).set(9, 9, pal.e); more?.(p); } }), 6, 8);
    if (hat === 'tall') lay(o, framed(['..www.w..', '.wwwwwww.', '.wwwwwww.', '..wWwWw..', '..wWwWw..', '..wWwWw..', '..wwwww..', '..wwwww..'], CLOTH), 8, 5);
    if (patty) lay(o, framed(['.mMmmMm.', 'mmmMmmmM', '.nnnnnn.'], { m: MEAT[1], M: MEAT[2], n: MEAT[0] }), 8, 8);
    return o;
  };
  const shut = (p: Px): void => { for (const x of [6, 8]) p.set(x, 7, pal.s).set(x, 8, pal.k); p.hline(5, 8, 5, pal.s).set(5, 8, pal.k).set(6, 8, pal.k).set(8, 8, pal.k).set(9, 8, pal.k); };
  const belly = (n: number) => (p: Px): void => {
    for (let y = 12; y < 16; y++) { const k = y === 12 || y === 15 ? n - 1 : n; p.rect(3 - k + 1, y, 9 + k * 2 - 2, 1, CREAM[2]); }
    p.sprite(['.a.', 'aba', '.a.'], { a: EMBER[1], b: EMBER[0] }, 6, 12);
  };
  const all: Record<string, Px> = {
    left: at({ face: 'left', left: 'hip', right: 'hip' }, 'on'), front: at({ left: 'hip', right: 'hip' }, 'on'), up: at({ face: 'up', left: 'hip', right: 'hip' }, 'on'), thumb: at({ face: 'left', left: 'hip', right: 'wave' }, 'on', (p) => { p.set(13, 7, pal.s); }),
    hit: at({ left: 'out', right: 'out' }, 'flat', shut, true), oh: at({ left: 'down', right: 'down', face: 'up' }, 'flat', undefined, true), well: at({ left: 'down', right: 'down' }, 'flat', undefined, true),
    boing: at({ face: 'laugh', left: 'up', right: 'up' }, 'tall', (p) => { p.set(7, 10, red); }), laugh: at({ face: 'laugh', left: 'hip', right: 'hip' }, 'on', (p) => { p.hline(6, 10, 3, red); }),
    rub0: at({ face: 'left', left: 'hold', right: 'hold' }, 'on'), rub1: at({ face: 'left', left: 'fore', right: 'hold' }, 'on'), alarm: at({ face: 'left', left: 'high', right: 'high' }, 'on', (p) => { p.set(6, 10, red).set(7, 10, red); }),
    want: at({ face: 'left', left: 'fore', right: 'hold' }, 'on'), marvel: at({ face: 'up', left: 'fore', right: 'hold' }, 'on'),
    bald: at({ left: 'hold', right: 'hold' }, 'off'), blink: at({ left: 'hold', right: 'hold' }, 'off', shut),
    gape: at({ left: 'out', right: 'out' }, 'off', (p) => {
      p.rect(4, 5, 7, 6, pal.s).hline(5, 5, 2, pal.k).hline(8, 5, 2, pal.k).hline(4, 6, 7, pal.e).rect(4, 7, 7, 4, '#A5434F').rect(5, 10, 5, 1, '#E58A86').hline(5, 7, 5, WHITE);
    }),
    full: at({ left: 'down', right: 'down' }, 'off', (p) => {
      p.rect(2, 8, 11, 3, pal.s)
        .set(2, 7, null).vline(1, 8, 3, line(pal.s)).vline(13, 8, 3, line(pal.s)).hline(2, 11, 3, line(pal.s)).hline(10, 11, 3, line(pal.s))
        .set(3, 9, pal.c).set(11, 9, pal.c).hline(5, 9, 5, pal.e).set(6, 7, pal.k).set(8, 7, pal.k).set(6, 8, pal.s).set(8, 8, pal.s);
    }),
    round: at({ left: 'down', right: 'down', extra: belly(3) }, 'off', shut), pat: at({ left: 'back', right: 'back', extra: belly(3) }, 'off', (p) => {
      shut(p);
      p.hline(3, 13, 2, pal.s).hline(10, 14, 2, pal.s).hline(6, 10, 3, red);
    }),
    sigh: at({ left: 'down', right: 'down', extra: belly(2) }, 'off'), peer: at({ face: 'left', left: 'hip', right: 'hip' }, 'off'), hatted: at({ face: 'laugh', left: 'high', right: 'high' }, 'on', (p) => { p.hline(6, 10, 3, red); }),
  };
  return all;
}

const HOUND: Pal = { a: CREAM[1], A: CREAM[0], b: CEDAR[1], c: DENIM[1], k: INK, n: INK, r: '#D98A86', w: WHITE };
const SITS = ['.....aaaaa...', 'a...aaaaaa...', '.a.aaaaaaa...', '.aaaaaAaaa...', '..aaaaAaa.a..', '..aaaa.aa.aa.'],
  WAGS = ['.....aaaaa...', '....aaaaaa...', 'aa.aaaaaaa...', '.aaaaaAaaa...', '..aaaaAaa.a..', '..aaaa.aa.aa.'];
const NOSE = ['......aaaa...', '.....bbaaka..', '.....bbaaaann', '.....bbaaaaa.', '......acccc..'],
  SKY = ['........nn...', '......aaaa...', '.....akaaa...', '....bbaaaa...', '....bbacccc..'];
const HOUNDS: Record<string, Rows> = {
  sit: [...NOSE, ...SITS], wag: [...NOSE, ...WAGS], sky: [...SKY, ...SITS], beg: [...SKY, ...WAGS],
  jaws: ['.....nn..aa..', '....aaa.aaa..', '....akarraa..', '....bbaraa...', '....bbacccc..', ...SITS],
  chew0: [
    '......aaaa...', '.....bbaaka..', '.....bbaaaann', '.....bbaaatt.', '......acccctt', ...SITS,
  ], chew1: ['......aaaa...', '.....bbakka..', '.....bbaaaann', '.....bbaaaaa.', '......acccc..', ...WAGS],
  lick: ['......aaaa...', '.....bbaaka..', '.....bbaaaarn', '.....bbaaaaar', '......acccc..', ...WAGS],
};

/* ------------------------------------------------------------- the burger */
/** From the plate up. Each: its rows, and how many of them it is thick; the rest hangs over what is below. */
const PLY: [Rows, number][] = [
  [['wwwwwwwwwww', '.vvvvvvvvv.'], 2], [['.bbbbbbbbb.', '.BBBBBBBBB.'], 2], [['.mMmmmMmmm.', '.nmmnmmmnn.'], 2], [['.ccccccccc.', '...c...cc..'], 1], [['ggGggGgggGg'], 1], [['.mmmMmmmMm.', '.nnmmmnmmn.'], 2], [['.ttttTtttt.'], 1],
  [['.ccccccccc.', '..cc....c..'], 1], [['.mMmmmmMmm.', '.nmmmnmmnn.'], 2], [['.wvwwwwvww.'], 1], [['gGgggGggGgg'], 1], [['.mmMmmmmMm.', '.nnmmnmmmn.'], 2], [['.ccccccccc.', '....c..c...'], 1], [
    ['...bbbbb...', '..bybbbyb..', '.bbbbybbbb.', '.BBBBBBBBB.'], 4,
  ],
];
const PLY_PAL: Pal = {
  w: WHITE, v: STEEL[2], b: '#E2A96F', B: '#C4824E', y: '#FBE9C4', m: MEAT[1], M: MEAT[2], n: MEAT[0], c: EMBER[2], g: GREENS[1], G: GREENS[0],
  t: TOMATO, T: '#F09A7C',
};
const TOWER = { w: 27, h: 46, x: 13, y: 44 };
const HIGH = PLY.reduce((n, [, h]) => n + h, 0);
/** `n` storeys of it, leaning `lean` px at the top; the next storey hangs `above` over it; `flag` on the top; `gone` rows are already eaten. */
function tower(n: number, { lean = 0, above = 0, gone = 0, squash = 0 }: { lean?: number; above?: number; gone?: number; squash?: number } = {}): Px {
  const p = new Px(TOWER.w, TOWER.h); let y = TOWER.y + 1 + gone;
  const ply = (i: number, up: number) => {
    const [rows, thick] = PLY[i], Y = y - thick - up, dx = Math.round(lean * ((TOWER.y - Y) / HIGH) ** 1.6);
    rows.forEach((row, j) => { if (Y + j <= TOWER.y) p.sprite([row], PLY_PAL, TOWER.x - 5 + dx, Y + j); });
    y -= thick;
  };
  for (let i = 0; i < n; i++) ply(i, 0);
  if (n === PLY.length) {
    const x = TOWER.x + Math.round(lean * 1.15), Y = y - 6 + squash;
    for (let j = 0; j < 7; j++) if (Y + j <= TOWER.y) p.set(x, Y + j, CEDAR[1]);
    if (Y + 3 <= TOWER.y) p.sprite(['aaa.', 'abaa', 'aaa.'], { a: DENIM[1], b: EMBER[3] }, x + 1, Y);
  }
  if (above) ply(n, above);
  return p.outline(line);
}
/** One patty on its way up or down, a quarter turn at a time. */
const TURNS: Rows[] = [
  ['.mMmmmMmm.', 'mmmMmmmmMm', '.nnnnnnnn.'], ['...mm...', '.mMmmn..', 'mmmmmMn.', '.nmMmmmn', '..nmmmn.', '...nn...'],
  ['.nm.', 'nmMm', 'nmmm', 'nMmm', 'nmmm', 'nmmM', '.nm.'], ['...mm...', '..nmMmm.', '.nMmmmmm', 'nmmmMmn.', '.nmmmn..', '..nn....'],
];
function foods(): Record<string, Px> {
  const all: Record<string, Px> = { none: new Px(TOWER.w, TOWER.h) };
  TURNS.forEach((rows, i) => { const p = new Px(TOWER.w, TOWER.h); lay(p, framed(rows, PLY_PAL), TOWER.x - (rows[0].length >> 1) - 1, TOWER.y - rows.length); all[`p${i}`] = p; });
  for (let n = 3; n <= PLY.length; n++) { all[`t${n}`] = tower(n); if (n < PLY.length) for (const up of [3, 8]) all[`t${n}+${up}`] = tower(n, { above: up }); }
  for (const k of [-7, -5, -3, -1, 1, 3, 5, 7]) all[`lean${k}`] = tower(PLY.length, { lean: k });
  for (const k of [0, 7, 14, 21]) all[`gone${k}`] = tower(PLY.length, { gone: k });
  all.slap = tower(PLY.length, { squash: 1 });
  return all;
}
/** What else flies about: a sausage (turning under eight busy feet), a hat. */
const BITS = { w: 17, h: 15, x: 8, y: 13 };
function bits(): Record<string, Px> {
  const all: Record<string, Px> = { none: new Px(BITS.w, BITS.h) }, S: Pal = { m: TOMATO, M: '#F09A7C', n: '#B24E3C' };
  const cell = (k: string, rows: Rows, pal: Pal, dy = 0) => {
    const p = new Px(BITS.w, BITS.h), q = framed(rows, pal);
    if (pal === CLOTH) q.d.forEach((c, i) => { if (c === line(WHITE) || c === line(STEEL[2])) q.d[i] = '#8F9DAE'; });
    lay(p, q, BITS.x - (rows[0].length >> 1) - 1, BITS.y - rows.length - dy);
    all[k] = p;
  };
  cell('s0', ['.MMMMMMMMM.', 'mmnmmnmmnmm', '.mmmmmmmmm.'], S); cell('s1', ['.mmnmmnmmn.', 'mMMMMMMMMMm', '.mmmmmmmmm.'], S); cell('s2', ['.mmmmmmmmm.', 'mMMMMMMMMMm', '.mmnmmnmmn.'], S);
  cell('f1', ['mm......', 'mMmm....', '.mMMmm..', '..mmMMm.', '....mmmm', '......mm'], S); cell('f2', ['.mm.', 'mMmm', 'mMmm', 'mMmn', 'mMmm', 'mMmm', 'mMmn', '.mm.'], S);
  cell('hat0', HAT, CLOTH); cell('hat1', ['..wWw....', '.wwwwwW..', 'wwwwwwww.', 'wwwwwWwww', '.wwwwwwww', '...wwwww.', '....www..'], CLOTH); cell('hat2', [...HAT].reverse(), CLOTH);
  return all;
}

/**
 * Three patties turned, each higher than the last, and the third one does not come back; until it does, on dad's hat. The
 * hat springs up again and the patty is on Clawd's plate, where the rest follows, storey by storey, till the burger is four
 * Clawds high. Then there is a sausage on the plank. It runs on it as on a log in a river, the tower swaying, and the dog
 * gets the sausage. Dad has the whole thing in one go. It takes the hat off his head, and that comes down over Clawd, all
 * of it but the feet. The way back is long when you cannot see; then the hat goes home the way it came.
 */
function grilling(cx: number, r: Dice): Part[] {
  const spat = held(['sss', 'sts', 'sss', '.h.', '.h.', '.h.', '.h.'], { s: STEEL[2], t: STEEL[0], h: CEDAR[1] }, [1, 6], '#6F7D8E'),
    flat = held(['hssss'], { h: CEDAR[1], s: STEEL[1] }, [0, 0]);
  const slant = held(['..ss', '.sss', '.ss.', 'h...', 'h...'], { s: STEEL[2], h: CEDAR[1] }, [0, 4], '#6F7D8E'),
    dish = held(['.bbbbbbb.', '.BBBBBBB.', 'wwwwwwwww', '.vvvvvvv.'], PLY_PAL, [5, 3], '#B08355');
  /** Eyes to the sky. */
  const gaze = (p: Px): Px => {
    for (let x = MID - 4; x <= MID + 4; x++) for (const y of [14, 15]) if (p.get(x, y) === '#141414' && p.get(x, y - 1) === '#D77757') p.set(x, y - 1, '#141414').set(x, y + 1, '#D77757');
    return p;
  };
  /** Under a cook's hat: nothing left of it but the feet, or the hat held up. */
  const under = (up: number, legs?: 'a' | 'b' | 'folded', look?: -1 | 1): Px => {
    const p = pose({ legs, look, ...(up ? { left: 'up', right: 'up' } : {}) }), h = new Px(17, 11).sprite([
      '...wwww.wwww...', '.wwwwwwwwwwwww.', 'wwwwwwwwwwwwwwW', 'wwwwwwwwwwwwwWW', '.wwwwWwwwWwwWW.', '..wwwWwwwWwwW..', '..wwwwwwwwwwW..',
      '..wwwwwwwwwwW..', '..sssssssssss..',
    ], { w: WHITE, W: STEEL[2], s: STEEL[3] }, 1, 1)
      .outline('#8F9DAE');
    if (!up) for (const x of [2, 3, 4, 16, 17, 18]) for (let y = 14; y < 19; y++) p.set(x, y, null);
    if (!up) {
      const clean = new Px(CELL.w, CELL.h);
      for (let y = 18; y < CELL.h; y++) for (let x = 0; x < CELL.w; x++) clean.set(x, y, p.get(x, y));
      lay(clean, h, 2, legs === 'folded' ? 10 : 9);
      return clean;
    }
    lay(p, h, 2, 13 - 9 - up); return p;
  };
  const s = script({
    idle: { right: 'up', item: spat }, blink: { shut: true, right: 'up', item: spat }, ready: { look: 1, right: 'fore', item: flat }, low: { look: 1, right: 'fore', item: flat, legs: 'folded' }, flick: { look: 1, right: 'out', item: slant }, fling: {
      look: 1, left: 'out', right: 'out', item: slant, legs: 'air',
    },
    gaze: gaze(pose({ right: 'up', item: spat })), gazeBig: gaze(pose({ left: 'out', right: 'out', item: slant, legs: 'air' })), look: { look: 1, right: 'up', item: spat }, away: { look: -1, right: 'up', item: spat }, bang: { look: 1, right: 'up', item: spat, over: BANG }, sheepish: { shut: true, right: 'over' },
    dish: gaze(pose({ left: 'up', right: 'fore', item: dish })), dishLow: pose({ look: 1, left: 'up', right: 'fore', item: dish, legs: 'folded' }),
    cheer: { left: 'out', right: 'out' }, high: { legs: 'air', left: 'out', right: 'out' }, still: {}, right: { look: 1 }, left: { look: -1 }, crouch: { legs: 'folded', look: 1 }, lift: { look: 1, legs: 'folded', left: 'up', right: 'out' },
    c0: { look: 1, legs: 'a', left: 'up', right: 'up' }, c1: { look: 1, legs: 'b', left: 'up', right: 'up' }, wob0: { look: -1, legs: 'a', left: 'up', right: 'up' }, wob1: { look: 1, legs: 'b', left: 'up', right: 'up' }, phew: { shut: true, legs: 'folded', left: 'up', right: 'up' }, bangUp: { look: -1, legs: 'air', left: 'up', right: 'up' }, give: { look: 1, left: 'up', right: 'fore' },
    b0: { look: 1, legs: 'a' }, b1: { look: 1, legs: 'b' }, stare: gaze(pose({ look: 1 })), stun: { look: 1, over: BANG },
    hat: under(0), hatLow: under(0, 'folded'), h0: under(0, 'a'), h1: under(0, 'b'), peek: under(1), peekL: under(1, undefined, -1), peekR: under(1, undefined, 1), p0: under(1, 'a', -1), p1: under(1, 'b', -1),
    toss: { look: 1, left: 'up', right: 'out', legs: 'folded' }, bow: { shut: true, legs: 'folded', left: 'out', right: 'out' },
  });
  type Name = Parameters<typeof s.put>[0];
  /** One of these drawings after another: only those that are shown get on the sheet. */
  const reel = (draw: Record<string, Px>) => {
    const used: string[] = [], beats: Beat[] = [];
    return {
      put(k: string, x: number, y: number, at: number) { if (!used.includes(k)) used.push(k); beats.push([at, x, y, used.indexOf(k)]); },
      part: (dur: number) => act(used.map((k) => draw[k]), inOrder(beats), dur),
    };
  };
  const food = reel(foods()), pop = reel(dads(r)), bit = reel(bits()),
    hound = reel(Object.fromEntries(Object.entries(HOUNDS).map(([k, rows]) => [k, framed(rows, { ...HOUND, t: TOMATO })])));
  const dish0 = (k: string, x: number, y: number, at = s.now()) => food.put(k, x - TOWER.x, y - TOWER.y, at);
  const dad = (k: string, at = s.now()) => pop.put(k, cx + DAD - POP.x, top - 4 - POP.feet, at);
  const flies = (k: string, x: number, y: number, at = s.now()) => bit.put(k, x - BITS.x, y - BITS.y, at);
  const dog = (k: string, at = s.now()) => hound.put(k, cx + DOG - 6, top - 11, at);

  let X = cx + START, Y = tt;
  const at = (n: Name, ms: number, up = 0) => s.put(n, ms, X, Y - up);
  const K = X + PLATE, LOG = cx + 9;
  const walk = (goal: number, ms: number, [a, b]: [Name, Name], then?: (i: number) => void) => {
    for (let i = 0; X !== goal; i++) { X += Math.sign(goal - X); then?.(i); at((i >> 1) % 2 ? b : a, ms); }
  };

  // ---- one, two
  dish0('p0', K, tt); flies('s0', LOG, tt); dad('left'); dog('sit');
  at('idle', 420); at('blink', 130); at('look', 260);
  dish0('p0', K, tt - 3); at('ready', 260); dish0('p0', K, tt - 1); at('low', 150);
  for (const [k, up, n] of [['p0', 9, 'flick'], ['p1', 14, 'flick'], ['p2', 16, 'gaze'], ['p3', 14, 'gaze'], ['p0', 9, 'ready']] as const) { dish0(k, K, tt - up); at(n, 75); }
  dish0('p0', K, tt - 3); at('ready', 90); dish0('p0', K, tt - 1); at('low', 120); dish0('p0', K, tt - 3); at('ready', 200); dad('thumb'); dog('wag'); at('ready', 260);
  dish0('p0', K, tt - 1); at('low', 190); dad('left');
  for (const [k, up, n] of [
    ['p0', 10, 'flick'], ['p1', 19, 'flick'], ['p2', 26, 'gaze'], ['p3', 31, 'gaze'], ['p0', 33, 'gaze'], ['p1', 31, 'gaze'], ['p2', 26, 'gaze'],
    ['p3', 19, 'gaze'], ['p0', 10, 'ready'],
  ] as const) { dish0(k, K, tt - up); if (up === 26) dad('up'); at(n, 70); }
  dish0('p0', K, tt - 3); dad('laugh'); dog('sit'); at('ready', 90); dish0('p0', K, tt - 1); at('low', 130); dish0('p0', K, tt - 3); at('ready', 420); dad('left');
  // ---- and three
  dish0('p0', K, tt - 1); at('low', 220); dish0('p0', K, tt - 2); at('ready', 90); dish0('p0', K, tt - 1); at('low', 260);
  dish0('p0', K, tt - 12); at('fling', 55, 3); dish0('p1', K, tt - 24); at('fling', 55, 5); dish0('p2', K, tt - 37); dad('up'); dog('sky'); at('gazeBig', 55, 6); dish0('p3', K, tt - 50); at('gazeBig', 55, 5); dish0('p0', K, tt - 62); at('gazeBig', 55, 3); dish0('p1', K, tt - 74); at('gaze', 70); dish0('none', K, tt);
  at('gaze', 900); at('blink', 120); at('gaze', 700); dad('left'); at('look', 520); dad('up'); at('gaze', 420); dad('front'); at('away', 380); at('look', 260);
  for (const [k, up] of [['p2', 74], ['p3', 60], ['p0', 45], ['p1', 31]] as const) { dish0(k, cx + DAD, tt - up); at('look', 45); }
  dish0('none', K, tt); dad('hit'); dog('sit'); at('bang', 330); dad('oh'); at('bang', 420); dad('well'); at('bang', 260); at('sheepish', 620); dad('oh'); at('sheepish', 240);
  // ---- a hat is a spring
  at('dish', 260); dad('well'); at('dish', 240); dad('hit'); at('dish', 170); dad('boing');
  ([
    [-2, 27, 'p1'], [-7, 36, 'p2'], [-13, 42, 'p3'], [-20, 44, 'p0'], [-26, 42, 'p1'], [-32, 36, 'p2'], [-37, 27, 'p3'], [-40, 16, 'p0'],
  ] as const).forEach(([dx, up, k], i) => { dish0(k, cx + DAD + dx, tt - up); if (i === 5) dad('laugh'); at('dish', 62); });
  dish0('none', K, tt); at('dishLow', 60); dish0('t3', K, tt); at('low', 200);
  // ---- storey by storey, quicker and quicker
  dad('rub0'); dog('wag');
  for (let n = 3; n < PLY.length; n++) {
    const last = n === PLY.length - 1, ms = Math.round(150 - n * 8);
    if (last) { // it takes a leap to put the lid on
      dad('up'); at('crouch', 300); dish0(`t${n}+8`, K, tt); at('high', 60, 3); at('high', 60, 6); at('high', 80, 8); dish0(`t${n}+3`, K, tt); at('high', 60, 6); dish0('slap', K, tt); at('high', 60, 3); dish0(`t${n + 1}`, K, tt); at('crouch', 170); continue;
    }
    at('low', ms); dish0(`t${n}+8`, K, tt); dad(n % 2 ? 'rub1' : 'rub0'); at('flick', ms - 20); dish0(`t${n}+3`, K, tt); at('flick', 50); dish0(`t${n + 1}`, K, tt); at('ready', ms - 10);
  }
  at('cheer', 460); at('right', 220); dad('rub1');
  // ---- over its head with it
  at('crouch', 240); dish0('lean3', X + 7, tt - 2); at('lift', 110); dish0('lean5', X + 4, tt - 6); at('lift', 90); dish0('lean-3', X, tt - 8); at('phew', 110); dish0('lean-1', X, tt - 8); at('c0', 220);
  const LEAN = ['lean1', 'lean3', 'lean1', 'lean-1', 'lean-3', 'lean-1'];
  walk(LOG - 5, 85, ['c0', 'c1'], (i) => dish0(LEAN[(i >> 1) % 6], X, tt - 8));
  // ---- there is a sausage
  dad('want'); X++; Y = tt - 1; dish0('lean-3', X, Y - 8); at('c0', 60); X++; Y = tt - 3; dish0('lean-5', X, Y - 8); at('c1', 70);
  X++; dish0('lean-7', X, Y - 8); dad('alarm'); dog('beg'); at('bangUp', 170);
  const ROLL = [1, 1, 1, 0, 0, -1, -1, 0, 1, 1, 0, -1, -1, 0, 1, 1, 0, 0], TIP = [-7, -5, -1, 3, 7, 5, 1, -3, -7, -5, -1, 5, 7, 5, 1, -5, -7, -3];
  ROLL.forEach((d, i) => {
    X += d;
    flies(`s${i % 3}`, LOG + (i % 2), tt);
    dish0(`lean${TIP[i]}`, X, Y - 8);
    if (i === 8) dad('want');
    if (i === 10) dad('alarm');
    at(i % 2 ? 'wob0' : 'wob1', 88 - (i > 5 ? 14 : 0));
  });
  // ---- out from under it, and down the plank, and off the end
  const out = s.now(); [0, 1, 2, 3, 4, 5].forEach((i) => flies(i % 2 ? 's1' : 's2', LOG - 6 - i * 6, tt, out + i * 42));
  flies('f1', cx - 34, tt - 1, out + 252); flies('f2', cx - 37, tt + 1, out + 300); dog('jaws', out + 150); flies('none', cx, tt, out + 350);
  for (let i = 0; i < 8; i++) dog(i % 2 ? 'chew1' : 'chew0', out + 350 + i * 230); dog('lick', out + 2190); dog('sit', out + 3000);
  dish0('lean-3', X, Y - 11); at('bangUp', 90); Y = tt; dish0('lean3', X, Y - 10); at('phew', 90); dish0('lean1', X, Y - 6); at('phew', 120); dish0('lean-1', X, Y - 7); at('phew', 430); dad('want'); dish0('lean1', X, Y - 8); at('c0', 200);
  walk(cx + 18, 95, ['c0', 'c1'], (i) => dish0(LEAN[i % 6], X, tt - 8));
  // ---- for dad
  dad('marvel'); at('c0', 180); dish0('lean3', X + 4, tt - 6); at('give', 110); dish0('lean1', cx + DAD - 8, top - 10); at('give', 160); dish0('t14', cx + DAD - 8, top - 10); at('right', 360); dad('want'); at('cheer', 260);
  walk(cx + 15, 90, ['b0', 'b1']); dad('marvel'); at('stare', 420);
  dad('gape'); const hatUp = s.now(); // the head goes back, the hat goes up
  dish0('gone0', cx + DAD, top - 15); at('stare', 230); flies('hat0', cx + DAD - 3, top - 24, hatUp);
  ([
    [-7, 34, 0], [-10, 43, 1], [-12, 50, 2], [-14, 54, 1], [-16, 56, 0], [-18, 55, 1], [-19, 51, 2],
  ] as const).forEach(([dx, up, k], i) => flies(`hat${k}`, cx + DAD + dx, top - up, hatUp + 60 + i * 95));
  dish0('gone7', cx + DAD, top - 15); at('stun', 130); dish0('gone14', cx + DAD, top - 15); at('stun', 130); dish0('gone21', cx + DAD, top - 15); at('stun', 130); dish0('none', K, tt); dad('full'); at('stun', 140);
  flies('hat2', cx + DAD - 20, top - 42); at('stun', 50); flies('hat0', cx + DAD - 20, top - 32); at('stun', 50); flies('none', cx, tt); at('hatLow', 200); at('hat', 380);
  dad('blink'); at('hat', 160); dad('round'); at('hat', 340); dad('pat'); at('hat', 200);
  at('peek', 170); dad('round'); at('peekR', 420); dad('pat'); at('peekR', 420); dad('round'); at('peek', 260); dad('sigh'); at('hatLow', 120);
  // ---- the way back is long when you cannot see
  walk(cx + 2, 80, ['h0', 'h1']); at('hatLow', 90); at('hat', 260); dad('bald'); at('peekL', 340); at('hat', 130);
  walk(cx + START, 80, ['h0', 'h1']); dad('peer'); at('hatLow', 110); at('peekR', 380); dad('bald'); at('peek', 260);
  // ---- and home it goes
  at('peekR', 160); at('hatLow', 150); flies('hat0', X + 4, tt - 10);
  ([
    [9, 20, 1], [15, 30, 2], [21, 37, 1], [27, 41, 0], [33, 42, 1], [39, 38, 2], [45, 31, 1], [48, 22, 0],
  ] as const).forEach(([dx, up, k], i) => { at(i < 1 ? 'toss' : 'cheer', 66); flies(`hat${k}`, X + dx, tt - up + 2); });
  at('cheer', 70); flies('none', cx, tt); dad('hatted'); at('cheer', 420); dad('laugh'); at('bow', 420); dad('left');
  // the next two are waiting: a patty, and one sausage more
  dish0('p0', K, tt - 3); at('ready', 240); dish0('p0', K, tt); at('low', 130); flies('s0', LOG, tt); at('ready', 200); at('idle', 260);

  const crab = s.part(), { dur } = crab;
  return [...[hound, pop, bit, food].map((q) => q.part(dur)), crab];
}
/* ------------------------------------------------------------- the garden */
/** The layers it is drawn on: what stands furthest off, thread and rope (they get no line), what is in front of that, small things that
 *  have their line already, what is nearest (the same). */
interface Yard { back: Px; thread: Px; mid: Px; props: Px; front: Px; parts: Part[]; late: Part[]; r: Dice }
const NOTE = [['.aa.', '.a.a', '.a..', 'aa..', 'aa..'], ['.aaaa', '.a..a', '.a..a', 'aa.aa', 'aa.aa']], ZED = ['aaa', '..a', '.a.', 'a..', 'aaa'];
/** Small things that rise and are gone. */
const rises = (to: Part[], r: Dice, px: Px[], x: number, y: number, rise: number, drift: number, dur: number): void => px.forEach((p, i) => to.push({
  type: 'puff', px: p, x, y, rise, drift: drift + (i % 2) * 3, dur, delay: T(-(i / px.length) * dur - r()), at: T((i + 0.5) / px.length),
}));
/** On its feet at x: a drawing 18 high, or a child's of 15. */
const stands = (on: Px, p: Px, x: number, up = 0): void => lay(on, p, x, top - (p.h === 15 ? 13 : 16) - up);
const bucket = (on: Px, x: number, c = DENIM, full: string = STEEL[3]): void => put(on, ['ffffff', 'cccccd', 'cccccd', '.cccd.', '.cccd.'], { f: full, c: c[2], d: c[1] }, x, top - 4);
const plank = (on: Px, x: number, y: number, w: number, h = 2): void => { on.rect(x, y, w, h, CEDAR[3]).hline(x, y + h - 1, w, CEDAR[1]); };
/** A tree with a round crown of dusty leaves. */
function tree({ back, r }: Yard, cx: number, high: number, s: number): void {
  for (let i = 0; i < high; i++) {
    const wd = 6 + (i < 2 ? 3 - i : 0);
    back.rect(cx - (wd >> 1), top - i, wd, 1, CEDAR[1]).set(cx - (wd >> 1), top - i, CEDAR[2]).set(cx - (wd >> 1) + 1, top - i, CEDAR[2]).set(cx + (wd >> 1) - 1, top - i, CEDAR[0]);
  }
  back.line(cx - 1, top - high + 6, cx - 12 * s, top - high - 6, CEDAR[1]).line(cx + 1, top - high + 4, cx + 12 * s, top - high - 8, CEDAR[0]);
  mound(back, ([
    [-15, -8, 9], [-7, -17, 11], [6, -19, 12], [15, -9, 10], [0, -8, 11],
  ] as const).map(([x, y, q]): [number, number, number] => [
    cx + (x + r() * 3 - 1.5) * s, top - high + (y + r() * 3 - 1.5) * s, q * s,
  ]), LEAVES, { seed: Math.floor(r() * 1e6), noise: 0.26, grain: 2.3, rim: false });
}

/** A house in a tree. The plan was straight. 58 wide. */
function treehouse(y: Yard, x0: number, look: number): void {
  const { thread, mid, props, front, parts, r } = y, kin = kinOf(r), cx = x0 + 32, fy = top - 32;
  tree(y, cx, 47, 1.16);
  // the platform on two struts, the ladder with one rung that is a different one
  plank(mid, cx - 17, fy, 37, 3); for (const d of [-1, 1]) for (let i = 0; i < 11; i++) mid.set(cx + d * (15 - i), fy + 3 + i, CEDAR[1]).set(cx + d * (15 - i), fy + 4 + i, CEDAR[0]);
  // walls that lean, boards of whatever there was
  for (let j = 0; j < 17; j++) {
    const k = Math.round(j * 0.2);
    for (let x = 0; x < 25; x++) {
      const b = Math.floor(x / 5), c = [CEDAR[3], CEDAR[2], CEDAR[3], DENIM[3], CEDAR[2]][(b + look) % 5];
      mid.set(cx - 11 + x + k, fy - 1 - j, x % 5 === 4 ? CEDAR[1] : c);
    }
  }
  for (let j = 0; j < 9; j++) mid.hline(cx - 13 + j * 2 + 3 + (j >> 1), fy - 18 - j, 31 - j * 4 + (j & 1), j % 3 === 2 ? DENIM[0] : j % 3 ? DENIM[2] : DENIM[1]); // the roof
  mid.rect(cx - 5, fy - 13, 11, 9, '#5E5C6E').hline(cx - 7, fy - 4, 15, CEDAR[4]);
  const boy = child(kin(), { head: pick(r, ['cap', 'tuft', 'tails'] as const), body: 'tee', face: 'laugh', right: 'wave' }), bust = new Px(13, 10); for (let j = 0; j < 10; j++) for (let i = 0; i < 13; i++) bust.set(i, j, boy.get(i, j + 1));
  parts.push({ type: 'bob', px: bust, x: cx - 6, y: fy - 14, dur: 1.8 });
  parts.push({ type: 'sway', px: framed(['aaaaaaaaaaa', 'bbbbbbbbbbb'], { a: CEDAR[3], b: CEDAR[1] }), x: cx + 13, y: fy - 9, amp: 1, dur: 3.1 }); // the board that will not stay up
  put(props, ['p....', 'ppp..', 'ppppp', 'ppp..', 'p....'], { p: EMBER[1] }, cx + 9, fy - 32); thread.vline(cx + 8, fy - 33, 9, CEDAR[0]);
  for (const x of [x0 + 7, x0 + 15]) mid.line(x + 3, fy + 2, x, top, CEDAR[2]); for (let j = 4; j < 31; j += 5) j === 14
    ? mid.line(x0 + 8, fy + j + 2, x0 + 17, fy + j - 1, EMBER[1])
    : mid.hline(x0 + 9 - (j >> 4), fy + j, 9, CEDAR[1]);
  // he is on it, a nail between his teeth
  const man = kin(), h = sort(r), p = grown(man, {
    head: h.head === 'straw' ? 'cap' : h.head, body: 'shirt', face: 'up', left: 'out', right: 'high', beside: 2,
    extra: (q) => q.rect(10, 1, 5, 2, STEEL[1]).vline(12, 3, 2, CEDAR[1]),
  }, h.hair);
  parts.push({ type: 'sway', px: p, x: x0 + 5, y: top - 32, amp: 1, dur: 1.2 });
  put(front, ['..h......', '.hhh.....', 'sssssssss', 'sssssssss'], { h: STEEL[1], s: EMBER[1] }, x0 + 42, top - 3); // the toolbox
  mid.line(x0 + 53, top, x0 + 56, top - 14, CEDAR[2]).line(x0 + 54, top, x0 + 57, top - 14, CEDAR[1]);
}

/** Two asleep in one hammock, 60 wide. */
function hammock(y: Yard, x0: number): void {
  const { mid, thread, front, parts, late, r } = y, kin = kinOf(r), man = kin(undefined, {}), h = sort(r);
  for (const x of [x0 + 1, x0 + 55]) mid.rect(x, top - 32, 4, 33, CEDAR[2]).vline(x, top - 32, 33, CEDAR[3]).vline(x + 3, top - 32, 33, CEDAR[1]).rect(x - 1, top - 34, 6, 2, CEDAR[3]);
  const p = new Px(52, 30), sag = (x: number) => Math.round(16 * Math.sin(((x + 1) / 50) * Math.PI) ** 0.8);
  // the cloth, striped, its fringe
  for (let x = 5; x < 46; x++) {
    const s = 8 + sag(x), c = (x >> 1) % 4;
    for (let j = 0; j < 5; j++) p.set(x, s + j - 1, j === 4 ? DENIM[0] : c === 0 ? CREAM[2] : c === 2 ? EMBER[2] : DENIM[2]);
    if (x % 3 === 0) p.set(x, s + 4, CREAM[1]);
  }
  // he lies in it: the hat over his eyes, feet up at the other end; on him a small one
  const shirt = man.j, sh = man.J;
  p.ellipse(14.5, 17, 4.2, 4, man.s).rect(11, 19, 7, 2, man.s); if (h.hair) p.hline(11, 20, 6, man.e).hline(12, 21, 4, man.e);
  p.sprite(['..hhh...', '.hhhhh..', 'tttttttt'], { h: CREAM[1], t: EMBER[1] }, 9, 12);
  p.ellipse(25, 19.5, 8, 4.6, (_x, yy) => (yy < 17 ? shirt : yy > 21 ? sh : shirt))
    .rect(31, 18, 7, 4, man.p).rect(37, 15, 3, 6, man.p).rect(40, 13, 2, 5, man.P).sprite(['bb.', 'bb.', 'bbb'], { b: man.b }, 41, 9);
  p.outline(line);
  const baby = new Px(17, 11).sprite([
    '..eee........', '.essse.......', '.sksksjjjj...', '.csssjjjjjjp.', '..sssjjjjjppb', '......jjjjj..',
  ], { ...kin([EMBER[2], EMBER[1], WHITE, CREAM[1], CREAM[0]], { e: man.e }), k: '#8A5E52' }, 1, 1)
    .outline(line);
  lay(p, baby, 18, 8);
  p.vline(20, 22, 6, man.s).set(20, 28, man.s).vline(19, 22, 6, line(man.s)).vline(21, 22, 6, line(man.s)); // one arm hangs out
  for (let i = 0; i < 6; i++) p.set(i, 5 + Math.round(i * 0.9), CREAM[0]).set(51 - i, 5 + Math.round(i * 0.9), CREAM[0]);
  parts.push({ type: 'sway', px: p, x: x0 + 4, y: top - 32, amp: 2, dur: 4.6 });
  rises(late, r, [one(ZED, { a: DENIM[1] }), one(['aa', '.a', 'a.', 'aa'], { a: DENIM[2] })], x0 + 14, top - 26, 18, -5, 6);
  put(front, ['..oo.', 'gggg.', 'gyyg.', 'gyygg', 'gyyg.', '.gg..'], { g: STEEL[2], y: EMBER[2], o: EMBER[1] }, x0 + 33, top - 5); // his lemonade, and the paper he was going to read
  put(front, ['.wwwwwwww', 'wkwkkwkww', 'wwwwwwww.'], { w: CREAM[2], k: STEEL[2] }, x0 + 17, top - 2);
  thread.hline(x0 + 14, top + 2, 26, LAWN[0]);
}

const DUCK = ['.yy...', 'okyy..', '.yyyyy', '.yyyy.'];
/** Grandfather teaches fishing, where there have never been any fish: 52 wide. */
function pool({ mid, thread, front, parts, r }: Yard, x0: number, flip: boolean): void {
  const kin = kinOf(r), X = (x: number, wd = 1) => (flip ? x0 + 51 - x - wd : x0 + x), px = X(16, 32);
  mid.ellipse(px + 16, top - 6.5, 16, 3.2, DENIM[1])
    .rect(px, top - 7, 32, 7, DENIM[2]).ellipse(px + 16, top - 0.5, 16, 2.2, DENIM[1]); for (let x = 0; x < 32; x += 6) mid.rect(px + x + 1, top - 6, 3, 7, x > 28 ? null : CREAM[2]); mid.hline(px, top - 4, 32, EMBER[2])
      .hline(px, top - 3, 32, EMBER[1]);
  mid.ellipse(px + 16, top - 7, 14.6, 2.3, '#CFE3EC').hline(px + 6, top - 8, 9, WHITE).hline(px + 18, top - 6, 7, '#B3CEDC');
  parts.push({
    type: 'bob', px: framed(DUCK, { y: EMBER[2], o: EMBER[0], k: INK }, flip), x: X(21, 8), y: top - 13, dur: 2.2,
  }, { type: 'bob', px: framed(DUCK, { y: EMBER[2], o: EMBER[0], k: INK }, !flip), x: X(34, 8), y: top - 11, dur: 2.7, delay: -1 });
  const old = kin(undefined, OLD), sits = beside(old, pick(r, ['straw', 'cap', 'bare'] as const), [[0, -1], [-1, -1], [-2, -2]], 2, !flip); glasses(sits, 5);
  mid.rect(X(3, 9), top - 5, 9, 2, CEDAR[2]).rect(X(4, 2), top - 3, 2, 4, CEDAR[1]).rect(X(9, 2), top - 3, 2, 4, CEDAR[1]);
  stands(front, sits, X(-2, 19));
  stands(front, child(kin(), { head: pick(r, ['cap', 'buns', 'tails', 'tuft'] as const), body: 'tee', face: 'up', left: flip ? 'fore' : 'down', right: flip ? 'down' : 'fore' }), X(43, 13));
  // the rod, and what is on the hook
  const a = X(12), b = X(28), d = flip ? -1 : 1; for (let i = 0; i <= 16; i++) thread.set(a + d * i, top - 13 - Math.round(12 * Math.sin((i / 16) * 1.35)), CEDAR[1]);
  thread.vline(b, top - 24, 8, STEEL[1]);
  parts.push({ type: 'sway', px: framed(['bb..', 'bb..', 'bbb.', 'bbbb', 'BBBB'], { b: CLAYS[0], B: INK }), x: b - 2, y: top - 17, amp: 1, dur: 2.6 });
  parts.push({ type: 'drop', px: one(['a'], { a: '#9CC3D6' }), x: b, y: top - 11, fall: 4, drift: 0, dur: 1.9 });
}

const CARS = [[DENIM[1], DENIM[2], DENIM[3]], [EMBER[1], EMBER[2], EMBER[3]], ['#9F6355', '#BC7F70', '#D9AA9A']];
/** The old station wagon, 46 by 21, its nose to the right. */
function wagon([d, m, l]: string[], wheel: boolean): Px {
  const p = new Px(48, 23);
  p.rect(1, 11, 46, 7, m).hline(2, 10, 44, l).hline(1, 17, 46, d).rect(1, 14, 38, 2, CEDAR[2]).hline(1, 14, 38, CEDAR[3]);
  for (let j = 0; j < 8; j++) p.hline(6 - (j >> 2), 3 + j, 27 + j, j === 0 ? l : m); p.hline(7, 2, 24, l);
  for (const [x, wd] of [[8, 9], [19, 8]]) p.rect(x, 5, wd, 5, '#D5E5EC').line(x + 1, 9, x + 4, 5, WHITE); for (let j = 0; j < 5; j++) p.hline(29, 5 + j, 2 + j, '#D5E5EC');
  p.rect(44, 11, 3, 3, EMBER[3]).rect(1, 11, 2, 3, EMBER[0]).rect(0, 16, 4, 2, STEEL[1]).rect(44, 16, 4, 2, STEEL[1]).hline(20, 12, 3, d);
  for (const x of wheel ? [10, 37] : [10]) p.disc(x + 0.5, 18.5, 4.2, INK)
    .disc(x + 0.5, 18.5, 4.2, '#5A6274').disc(x + 0.5, 18.5, 2, STEEL[3]); if (!wheel) p.disc(37.5, 18.5, 4.4, d).disc(37.5, 18.5, 1.4, STEEL[1]);
  return p.outline(line);
}
/** What is wrong with the car: two will know in a minute, 62 wide. */
function under({ mid, front, parts, r, props }: Yard, x0: number, look: number): void {
  const car = wagon(CARS[look % 3], false), up = new Px(48, 30); for (let x = 0; x < 48; x++) for (let y = 0; y < 23; y++) up.set(x, y + 6 - Math.round(x * 0.13), car.get(x, y)); // its nose is in the air
  lay(props, up, x0 + 8, top - 28);
  mid.rect(x0 + 42, top - 8, 3, 9, STEEL[1]).rect(x0 + 39, top, 9, 1, STEEL[0]).rect(x0 + 40, top - 9, 7, 1, STEEL[0]);
  const legs = ([c, d]: [string, string], big: boolean): Px => { // soles to the left, the rest of him is under there
    const rows = big ? ['BB..........', 'bBB.cccccccc', 'bBBcccccccdd', '.BBddddddddd'] : ['BB.....', 'bBcccdd', '.Bddddd'],
      o = new Px(rows[0].length + 5, rows.length + (big ? 5 : 4)), pal = { b: STEEL[2], B: CLAYS[1], c, d };
    lay(o, framed(rows, pal), 0, 0); lay(o, framed(rows, pal), 3, big ? 3 : 2); return o;
  };
  parts.push({ type: 'hop', px: legs(JEANS, true), x: x0, y: top - 6, dur: 3.4 });
  parts.push({ type: 'hop', px: flipped(legs([EMBER[1], EMBER[0]], false)), x: x0 + 51, y: top - 3, dur: 2.6 });
  put(front, ['.www.', 'wiiiw', 'wissi', 'wiiiw', '.www.'], { w: '#5A6274', i: STEEL[3], s: STEEL[1] }, x0 + 24, top - 4);
  put(front, ['ss..', '.s..', '.sss'], { s: STEEL[1] }, x0 + 34, top - 1);
  const p = new Px(9, 5); p.ellipse(4.5, 2.5, 4, 1.8, '#4A5568AA'); lay(props, p, x0 + 28, top);
  if (r() < 0.6) parts.push({ type: 'blink', px: one(['.a.', 'aba', '.a.'], { a: EMBER[2], b: WHITE }), x: x0 + 45, y: top - 27, dur: 1.9 });
}
/** The car and the dog get washed, the dog did not ask for it: 62 wide. */
function wash({ mid, front, parts, late, r, props }: Yard, x0: number, look: number): void {
  const kin = kinOf(r), h = sort(r); lay(props, wagon(CARS[(look + 1) % 3], true), x0 + 10, top - 22);
  const foam = (on: Px, x: number, y: number, n: number, wd: number) => { for (let i = 0; i < n; i++) on.disc(x + r() * wd, y + r() * 4, 1.4 + r() * 1.5, i % 3 ? WHITE : '#DCE8EE'); };
  foam(front, x0 + 18, top - 20, 8, 12); foam(front, x0 + 40, top - 13, 6, 10);
  stands(front, grown(kin(), { head: h.head, body: 'tee', left: 'hip', right: 'out', face: 'laugh' }, h.hair), x0 - 1);
  for (let i = 0; i < 6; i++) late.push({
    type: 'puff', px: one(i % 2 ? ['.a', 'a.'] : ['a.', 'ab'], { a: '#8FB6CCdd', b: WHITE }), x: x0 + 14, y: top - 7, rise: 10 + (i % 3) * 3,
    drift: 10 + i * 2, dur: 1.5, delay: T(-i * 0.25), at: T((i + 0.5) / 6),
  });
  const kid2 = kin(); mid.rect(x0 + 51, top - 5, 9, 6, STEEL[2]).hline(x0 + 51, top - 5, 9, STEEL[3]);
  parts.push({
    type: 'pace', px: child(kid2, { head: pick(r, ['tails', 'tuft', 'cap'] as const), body: 'tee', left: 'reach', right: 'down', face: 'smile' }),
    x: x0 + 48, y: top - 18, dur: 1.6,
  });
  // up to its ears
  const d = framed(HOUNDS.sit, { ...HOUND }), o = new Px(17, 16); lay(o, d, 1, 2); for (const [x, y, q] of [[6, 11, 3], [10, 12, 2.6], [4, 13, 2.4], [8, 2.5, 2.4], [11, 9.5, 2]]) o.disc(x, y, q, (_X, Y) => (Y > y + q * 0.4 ? '#D5E2EA' : WHITE));
  parts.push({ type: 'sway', px: o, x: x0 + 27, y: top - 12, amp: 1, dur: 0.9 });
  bucket(front, x0 + 43, EMBER, WHITE);
  rises(late, r, [
    one(['.a.', 'a.a', '.a.'], { a: '#A9C7D8' }), one(['.aa.', 'a..a', 'a..a', '.aa.'], { a: '#B9D2DF' }),
    one(['.a.', 'a.a', '.a.'], { a: '#A9C7D8' }),
  ], x0 + 34, top - 14, 26, 5, 5);
}

/** She stands on his shoes and he does the steps, 36 wide with the radio. */
function dance({ mid, parts, late, r, props }: Yard, x0: number, flip: boolean): void {
  const kin = kinOf(r), h = sort(r), p = new Px(26, 18);
  lay(p, grown(kin(), { head: h.head, body: 'shirt', face: 'laugh', left: 'wave', right: 'fore' }, h.hair), 0, 0);
  lay(p, child(kin(), { head: pick(r, ['tails', 'buns', 'bare'] as const), body: 'dress', face: 'laugh', left: 'fore', right: 'wave' }), 10, 2);
  parts.push({ type: 'sway', px: flip ? flipped(p) : p, x: flip ? x0 + 9 : x0, y: top - 16, amp: 2, dur: 1.6 });
  const rx = flip ? x0 : x0 + 26; mid.rect(rx + 1, top - 4, 7, 5, CEDAR[2]).hline(rx + 1, top - 4, 7, CEDAR[3]);
  put(props, ['.......a', 'dddddddd', 'dvvdsssd', 'dvvdsesd', 'dddddddd'], { d: EMBER[1], v: STEEL[3], s: CREAM[1], e: EMBER[0], a: STEEL[1] }, rx, top - 9);
  rises(late, r, NOTE.map((n) => one(n, { a: DENIM[1] })), rx + 2, top - 16, 20, flip ? -4 : 5, 4.4);
}

/** Three with a beard of foam, one of whom has nothing to shave: 46 wide. */
function shave({ mid, front, parts, r }: Yard, x0: number): void {
  const kin = kinOf(r), foamy = (p: Px, y: number, x: number, wd: number): Px => {
    p.rect(x, y, wd, 3, WHITE).hline(x + 1, y + 3, wd - 2, WHITE).set(x - 1, y, WHITE).set(x + wd, y, WHITE);
    for (let i = 0; i < wd; i += 2) p.set(x + i, y + 2, '#DCE6EC');
    p.set(x + (wd >> 1), y, '#B4525F');
    return p;
  };
  // the glass hangs on the fence over a shelf with a bowl
  mid.rect(x0 + 7, top - 38, 31, 14, CEDAR[2])
    .rect(x0 + 9, top - 36, 27, 10, '#DCE9EF'); for (const x of [13, 25]) mid.line(x0 + x, top - 27, x0 + x + 7, top - 36, WHITE); plank(mid, x0 + 5, top - 23, 35); for (const x of [10, 34]) mid.rect(x0 + x, top - 21, 2, 22, CEDAR[2]);
  const old = grown(kin(undefined, OLD), {
    head: 'bare', body: 'tee', left: 'down', right: 'wave', extra: (p) => p.sprite(['ss', 's.', 'h.'], { s: STEEL[1], h: EMBER[1] }, 13, 5),
  }, 4), man = grown(kin(), {
    head: 'bare', body: 'tee', face: 'up', left: 'wave', right: 'hip',
    extra: (p) => p.sprite(['.ss', '..s', '..h'], { s: STEEL[1], h: EMBER[1] }, 0, 5),
  }), boy = child(kin(), { head: 'tuft', body: 'tee', face: 'laugh', right: 'wave' });
  glasses(old); foamy(old, 9, 4, 7); foamy(man, 9, 4, 7); foamy(boy, 8, 4, 5);
  stands(front, old, x0); stands(front, man, x0 + 30); mid.rect(x0 + 17, top - 5, 11, 6, STEEL[2]).hline(x0 + 17, top - 5, 11, STEEL[3]);
  parts.push({ type: 'bob', px: boy, x: x0 + 16, y: top - 18, dur: 2 });
  put(front, ['.www.', 'wwwww', 'bbbbb', '.bbb.'], { w: WHITE, b: DENIM[1] }, x0 + 20, top - 27); put(front, ['r', 'r', 'h'], { r: CREAM[1], h: CEDAR[1] }, x0 + 29, top - 26);
}

const MOWER = ['hh....kk....', '..h..aaaaa..', '...haaaaaaa.', '..ssAAAAAAAA', '..wkw...wkw.', '..kwk...kwk.'];
/** He mows, and somebody behind him does as well: 54 wide. */
function mow({ thread, parts, late, r }: Yard, x0: number, flip: boolean): void {
  const kin = kinOf(r), h = sort(r), p = new Px(52, 19), pal: Pal = { a: EMBER[1], A: EMBER[0], h: STEEL[1], k: '#5A6274', w: STEEL[3], s: STEEL[2] };
  lay(p, grown(kin(), { head: h.head, body: 'shirt', left: 'fore', right: 'fore' }, h.hair), 18, 1); lay(p, framed(MOWER, pal), 32, 11);
  lay(p, child(kin(), {
    head: pick(r, ['cap', 'tuft', 'tails'] as const), body: 'tee', face: 'laugh', right: 'fore',
  }), 0, 4); lay(p, framed(['h.....', '.h....', '..hbb.', '..bbbb', '..k..k'], { h: CEDAR[1], b: DENIM[2], k: INK }), 10, 12);
  const X = (x: number, wd: number) => (flip ? x0 + 53 - x - wd : x0 + x);
  parts.push({ type: 'pace', px: flip ? flipped(p) : p, x: X(0, 52), y: top - 17, dur: 5 });
  for (let i = 0; i < 5; i++) late.push({
    type: 'puff', px: one([['ab'], ['a', 'b'], ['a.', '.b']][i % 3], { a: LAWN[0], b: LAWN[1] }), x: X(36, 2), y: top - 4, rise: 9 + (i % 3) * 4,
    drift: (flip ? 1 : -1) * (3 + i * 2), dur: 1.6, delay: T(-i * 0.35), at: T((i + 0.4) / 5),
  });
  for (let x = 0; x < 54; x++) thread.rect(x0 + x, top + 5 + Math.round(1.4 * Math.sin(x / 4.2 + (flip ? 2 : 0))), 1, 2, LAWN[3]); // the stripe
}

/** Some assembly required, 44 wide. */
function flatpack({ front, parts, late, r, props }: Yard, x0: number): void {
  const kin = kinOf(r), h = sort(r), man = kin();
  // the chair: every leg is where a leg can go
  const c = new Px(20, 27); c.rect(3, 2, 3, 16, CEDAR[2])
    .rect(12, 4, 3, 13, CEDAR[2]).rect(3, 4, 12, 3, CEDAR[3]).rect(3, 9, 12, 2, CEDAR[3]).rect(2, 15, 15, 3, CEDAR[3]).hline(2, 17, 15, CEDAR[1])
    .rect(3, 18, 3, 7, CEDAR[2]).rect(14, 18, 3, 4, CEDAR[2]).rect(9, 11, 2, 4, CEDAR[1]).rect(16, 8, 3, 7, CEDAR[2]).rect(6, 0, 3, 4, EMBER[2]);
  parts.push({ type: 'sway', px: c.outline(line), x: x0 + 1, y: top - 24, amp: 1, dur: 2.2 }); put(props, ['bbb', 'ccc', 'bbb'], { b: DENIM[2], c: CREAM[1] }, x0 + 14, top - 2);
  stands(front, seated(man, h.head, 'up', h.hair, (p) => { p.set(12, 8, man.s).set(12, 9, man.s).set(13, 10, man.j); }), x0 + 25);
  // the plan; what is left over
  put(front, ['wwwwwwwww', 'wkkkkwwkw', 'wwwwwwwkw', 'wkkwkwkkw', 'wwwwwwwww'], { w: CREAM[2], k: DENIM[1] }, x0 + 21, top - 3);
  for (let i = 0; i < 7; i++) front.set(x0 + 20 + Math.floor(r() * 22), top + 1 + Math.floor(r() * 3), STEEL[0]);
  late.push({ type: 'blink', px: one(['.aa.', 'a..a', '...a', '..a.', '....', '..a.'], { a: DENIM[0] }), x: x0 + 31, y: top - 27, dur: 3 });
}

/** Catch, 58 wide. */
function catchball({ front, parts, r, props }: Yard, x0: number, flip: boolean): void {
  const kin = kinOf(r), h = sort(r), glove = (p: Px, x: number, y: number) => p.sprite(['mmm', 'mmmm', '.mm.'], { m: '#A9684A' }, x, y);
  const man = grown(kin(), { head: h.head, body: 'tee', left: 'down', right: 'up', face: 'smile', beside: 2, extra: (p) => glove(p, 12, 6) }, h.hair),
    boy = child(kin(), { head: 'cap', body: 'tee', left: 'up', right: 'down', face: 'laugh', beside: 1, extra: (p) => glove(p, 0, 5) });
  if (flip) {
    stands(front, flipped(man), x0 + 41);
    parts.push({ type: 'hop', px: flipped(boy), x: x0, y: top - 13, dur: 2.4 });
  } else { stands(front, man, x0); parts.push({ type: 'hop', px: boy, x: x0 + 44, y: top - 13, dur: 2.4 }); }
  const ball = one(['.w.', 'wrw', '.w.'], { w: WHITE, r: EMBER[1] }).outline('#A99C8E'), b = new Px(5, 5); lay(b, ball, 1, 1); b.sprite(['.w.', 'wrw', '.w.'], { w: WHITE, r: EMBER[1] }, 1, 1).outline('#A99C8E');
  for (let i = 0; i < 10; i++) {
    const u = i < 5 ? i / 4 : (9 - i) / 4, x = x0 + 14 + Math.round(u * 26);
    parts.push({ type: 'frame', px: b, x, y: top - 13 - Math.round(24 * u * (1 - u) * 2.2), of: i, n: 10, dur: 3 });
  }
  put(props, ['cccc', 'cmmc', 'cccc'], { c: CREAM[1], m: DENIM[2] }, x0 + 27, top - 1);
}

/** Without the little wheels, for the first time: 48 wide. */
function bicycle({ parts, late, front, r }: Yard, x0: number, flip: boolean): void {
  const kin = kinOf(r), h = sort(r), p = new Px(44, 24), rider = kin();
  lay(p, grown(kin(), { head: h.head, body: 'shirt', left: 'out', right: 'reach', face: 'laugh' }, h.hair), 0, 5); p.set(9, 21, null);
  const w = new Px(30, 14); for (const x of [6.5, 21.5]) { w.disc(x, 7.5, 5, '#5A6274').disc(x, 7.5, 3.8, STEEL[3]).disc(x, 7.5, 1, STEEL[0]); w.vline(x - 0.5, 4, 7, STEEL[2]); }
  w.line(6, 7, 12, 2, EMBER[1])
    .line(12, 2, 14, 7, EMBER[1]).line(14, 7, 6, 7, EMBER[1]).line(14, 7, 19, 1, EMBER[1]).line(12, 2, 19, 1, EMBER[1])
    .line(19, 0, 21, 7, EMBER[1]).hline(17, 0, 4, STEEL[0]);
  lay(p, w, 14, 10);
  const c = child(rider, { head: 'knit', body: 'tee', face: 'laugh', right: 'fore', left: 'down' }); lay(p, c, 20, 0); p.rect(25, 13, 2, 4, rider.p).rect(27, 15, 3, 2, rider.b);
  const X = (x: number, wd: number) => (flip ? x0 + 47 - x - wd : x0 + x);
  parts.push({ type: 'pace', px: flip ? flipped(p) : p, x: X(1, 44), y: top - 21, dur: 2.8 });
  for (let i = 0; i < 3; i++) {
    const d = new Px(5, 5);
    d.disc(2.5, 2.5, 1.4 + i * 0.4, '#C9D5CCcc');
    late.push({ type: 'puff', px: d, x: X(4, 5), y: top - 3, rise: 5 + i, drift: flip ? 9 : -9, dur: 1.4, delay: T(-i * 0.45), at: T((i + 0.4) / 3) });
  }
  put(front, ['.k..k.', 'kssksk', '.k..k.'], { k: '#5A6274', s: STEEL[2] }, X(3, 6), top - 1);
}

const TIE = ['.aaa.', '.aba.', '..a..', '.aaa.', '.bbb.', '.aaa.', 'aaaaa', 'bbbbb', 'aaaaa', '.aaa.', '..a..'],
  TIE2 = ['aaa', '.a.', 'aba', 'aaa', 'aba', 'aaa', 'aba', '.a.'],
  TIE3 = ['.aaa.', '.aaa.', '..a..', '.aba.', '.aaa.', 'aabaa', 'aaaaa', 'abaaa', 'aaaba', 'aaaaa', '.aaa.', '..a..'];
const SHIRT = ['.aa...aa.', 'aaabbbaaa', 'aaaaaaaaa', 'a.aaaaa.a', '..aaaaa..', '..aaaaa..', '..aaaaa..', '..bbbbb..'];
/** All of his ties, or all of his T-shirts: 58 wide. */
function clothes({ mid, thread, front, parts, r }: Yard, x0: number, shirts: boolean): void {
  const kin = kinOf(r), h = sort(r), wd = 55, y0 = top - 33, sag = (i: number) => Math.round(4 * Math.sin((i / wd) * Math.PI));
  for (const x of [x0, x0 + wd]) mid.rect(x, top - 37, 3, 38, CEDAR[2]).vline(x, top - 37, 38, CEDAR[3]).rect(x - 2, top - 36, 7, 2, CEDAR[2]);
  for (let i = 0; i <= wd - 2; i++) thread.set(x0 + 2 + i, y0 + sag(i), STEEL[1]);
  const cols = shuffled(r, [
    [DENIM[1], CREAM[2]], [EMBER[1], CREAM[1]], ['#B9786A', EMBER[3]], [LAWN[1], CREAM[2]], [EMBER[2], EMBER[0]], [STEEL[2], DENIM[1]],
    [NAVY, EMBER[2]], [CREAM[1], '#B9786A'],
  ]);
  if (shirts) for (let i = 0; i < 5; i++) {
    const x = 4 + i * 10;
    parts.push({ type: 'sway', px: framed(SHIRT, { a: STEEL[2], b: STEEL[1] }), x: x0 + x - 1, y: y0 + sag(x + 4), amp: 1, dur: 3, delay: T(-i * 0.3) });
  }
  else for (let i = 0; i < 7; i++) {
    const rows = [TIE, TIE2, TIE3][Math.floor(r() * 3)], [a, b] = cols[i], x = 5 + i * 7;
    parts.push({ type: 'sway', px: framed(rows, { a, b }), x: x0 + x - 1, y: y0 + sag(x + 2), amp: 1, dur: T(2.4 + r()), delay: T(-r() * 2) });
  }
  const p = grown(kin(shirts ? TEE : undefined), { head: h.head, body: shirts ? 'tee' : 'shirt', face: 'up', left: 'high', right: shirts ? 'high' : 'hip' }, h.hair);
  stands(front, p, x0 + (shirts ? 17 : 12)); put(front, ['.wwwwwww.', 'bbbbbbbbb', 'bcbcbcbcb', '.bbbbbbb.'], {
    w: shirts ? STEEL[2] : CREAM[2], b: CEDAR[3], c: CEDAR[2],
  }, x0 + (shirts ? 30 : 33), top - 3);
  if (!shirts) {
    const k = kin();
    parts.push({
      type: 'hop',
      px: child(k, { head: 'bare', body: 'tee', face: 'laugh', left: 'wave', right: 'wave', over: (q) => { q.hline(4, 4, 5, EMBER[1]).set(9, 5, EMBER[1]).set(10, 6, EMBER[0]); } }),
      x: x0 + 42, y: top - 13, dur: 2.5,
    });
  }
  else {
    const k = kin(TEE);
    parts.push({
      type: 'hop', px: child(k, { head: pick(r, ['tuft', 'tails', 'bare'] as const), body: 'dress', face: 'laugh', left: 'out', right: 'out' }),
      x: x0 + 42, y: top - 13, dur: 2.7,
    });
  } // his fits everybody
}

/** The first star, 36 wide. */
function scope({ mid, front, late, r, props }: Yard, x0: number, flip: boolean): void {
  const kin = kinOf(r), h = sort(r), X = (x: number, wd = 1) => (flip ? x0 + 35 - x - wd : x0 + x), ox = X(22);
  for (const d of [-5, 0, 5]) mid.line(ox, top - 14, ox + d, top, CEDAR[1]);
  const t = new Px(18, 14); for (let i = 0; i < 15; i++) t.rect(1 + i, 10 - Math.round(i * 0.55), 1, i > 10 ? 4 : 3, i > 10 ? DENIM[1] : i % 5 === 2 ? EMBER[2] : DENIM[2]); lay(props, (flip ? flipped(t) : t).outline(line), X(14, 18), top - 24);
  mid.rect(X(5, 11), top - 5, 11, 6, CEDAR[3]).hline(X(5, 11), top - 2, 11, CEDAR[2]);
  stands(front, child(kin(), { head: pick(r, ['tails', 'cap', 'tuft'] as const), body: 'tee', face: 'up', left: flip ? 'wave' : 'down', right: flip ? 'down' : 'wave' }), X(4, 13), 5);
  stands(front, grown(kin(), { head: h.head, body: 'jacket', face: 'up', left: flip ? 'high' : 'hip', right: flip ? 'hip' : 'high' }, h.hair), X(-3, 15));
  for (const [x, y, q] of [[30, 48, 1], [22, 56, 0], [34, 60, 0]]) late.push({
    type: 'blink', px: one(q ? ['..a..', '..a..', 'aabaa', '..a..', '..a..'] : ['.a.', 'aba', '.a.'], { a: EMBER[2], b: '#FFF6E0' }), x: X(x, 3),
    y: top - y, dur: T(2 + r() * 2),
  });
}

/** The shed is his: every tool has its outline on the wall, and one is always out. 52 wide. */
function workshop({ back, mid, front, parts, late, r, props }: Yard, x0: number, look: number): void {
  const kin = kinOf(r), h = sort(r);
  // a shed with its door folded away
  for (let j = 0; j < 12; j++) back.hline(x0 + 11 - j, top - 53 + j, 28 + j * 2, j % 4 === 3 ? DENIM[0] : j % 4 === 0 ? DENIM[2] : DENIM[1]);
  back.rect(x0 + 2, top - 41, 46, 42, CEDAR[2]); for (let x = 0; x < 46; x += 5) back.vline(x0 + 2 + x, top - 41, 42, CEDAR[1]);
  back.rect(x0 + 6, top - 37, 38, 38, '#F3E7DB')
    .hline(x0 + 6, top - 37, 38, CREAM[0]); for (let y = 0; y < 18; y += 4) for (let x = (y >> 2) % 2 ? 2 : 0; x < 37; x += 4) back.set(x0 + 7 + x, top - 35 + y, '#DCCDBD');
  const TOOLS: [Rows, string][] = [
    [['mmmm.', 'mmmmm', '.h...', '.h...', '.h...', '.h...'], CEDAR[1]], [['h.....', 'hhmmmm', 'h.mmmm', '..mmmm'], EMBER[1]],
    [['m..m', 'm..m', '.mm.', '.mm.', 'h..h', 'h..h'], EMBER[0]], [['.mm.', 'm..m', '.mm.', '.mm.', '.mm.', 'm..m'], STEEL[1]],
  ], out = look % 4;
  TOOLS.forEach(([rows, c], i) => {
    const x = x0 + 9 + i * 9;
    if (i === out) back.sprite(rows, { m: '#D8C6B4', h: '#D8C6B4' }, x, top - 34); else put(props, rows, { m: STEEL[1], h: c }, x, top - 34);
  });
  // the bench, the vice, a house for birds, and sawdust
  plank(mid, x0 + 15, top - 13, 30); mid.rect(x0 + 17, top - 11, 3, 12, CEDAR[2]).rect(x0 + 40, top - 11, 3, 12, CEDAR[2]).hline(x0 + 20, top - 5, 20, CEDAR[2]);
  put(props, [
    '...d...', '..ddd..', '.ddddd.', 'ddddddd', '.wwkww.', '.wwwww.', '.wwhww.',
  ], { d: [DENIM[1], EMBER[1], LAWN[0]][look % 3], w: CREAM[2], k: INK, h: CEDAR[1] }, x0 + 35, top - 20);
  put(props, ['bbbbbbbbbbbb', 'cccccccccccc'], { b: CEDAR[4], c: CEDAR[2] }, x0 + 16, top - 16);
  parts.push({
    type: 'pace',
    px: grown(kin(), {
      head: h.head, body: 'apron', left: 'down', right: 'fore', beside: 9,
      extra: (p) => p.sprite(['hh........', 'hhssssssss', '..sssssss.', '....ssss..'], { h: EMBER[1], s: STEEL[2] }, 13, 9),
    }, h.hair),
    x: x0 + 1, y: top - 16, dur: 1.1,
  });
  for (let i = 0; i < 4; i++) late.push({
    type: 'drop', px: one([['a'], ['ab']][i % 2], { a: CEDAR[3], b: CEDAR[4] }), x: x0 + 18 + i * 2, y: top - 12, fall: 11, drift: i * 2 - 3,
    dur: T(1.8 + i * 0.4), delay: T(-i * 0.7),
  });
  front.sprite(['...aa....', '.aaabaa..', 'aabaaaaba'], { a: CEDAR[4], b: CEDAR[3] }, x0 + 17, top - 2);
  parts.push({ type: 'blink', px: one(['.ddd.', 'ddddd', '.bcb.', '..b..'], { d: DENIM[1], b: EMBER[3], c: WHITE }), x: x0 + 24, y: top - 37, dur: 4 });
}

/** The fence gets a coat of blue; so does his back. 34 wide, the part that is done behind them. */
function painting({ mid, front, parts, r }: Yard, x0: number): void {
  const kin = kinOf(r), h = sort(r), man = kin([CREAM[2], CREAM[0], CREAM[1], ...KHAKI]), roll = new Px(19, 20);
  lay(roll, grown(man, {
    head: h.head === 'straw' ? 'cap' : h.head, body: 'shirt', left: 'reach', right: 'down', face: 'left',
  }, h.hair === 1 ? 0 : h.hair), 4, 2); roll.sprite(['bbb', 'bbb', '.h.'], { b: DENIM[1], h: STEEL[0] }, 2, 8);
  parts.push({ type: 'bob', px: roll.outline((c) => (c === DENIM[1] ? DENIM[0] : '')), x: x0 + 5, y: top - 18, dur: 1.5 });
  const k = child(kin(), {
    head: pick(r, ['tuft', 'buns', 'cap'] as const), body: 'tee', face: 'laugh', left: 'wave', right: 'down',
    extra: (p) => p.set(2, 6, DENIM[1]).set(1, 7, DENIM[1]), over: (p) => { p.set(8, 7, DENIM[2]).set(5, 10, DENIM[1]); },
  }); stands(front, k, x0 + 21);
  bucket(front, x0 + 1, STEEL, DENIM[1]); front.set(x0 + 8, top - 2, DENIM[1]).hline(x0 + 7, top + 1, 5, DENIM[2]); mid.hline(x0 + 13, top + 2, 6, DENIM[3]);
}

/** On tiptoe: a notch for every birthday, 26 wide. */
function measure({ mid, front, parts, r }: Yard, x0: number, flip: boolean): void {
  const kin = kinOf(r), h = sort(r), X = (x: number, wd = 1) => (flip ? x0 + 25 - x - wd : x0 + x);
  mid.rect(X(8, 6), top - 27, 6, 28, CEDAR[3]).vline(X(8), top - 27, 28, CEDAR[flip ? 1 : 4]).vline(X(13), top - 27, 28, CEDAR[flip ? 4 : 1]).rect(X(7, 8), top - 29, 8, 2, CEDAR[2]);
  for (const [y, n] of [[16, 3], [18, 2], [21, 3], [24, 2]]) mid.hline(X(8, n), top - y, n, n > 2 ? EMBER[0] : DENIM[0]);
  parts.push({ type: 'bob', px: child(kin(), { head: pick(r, ['tuft', 'tails', 'bare'] as const), body: 'tee', face: 'up' }), x: X(3, 13), y: top - 14, dur: 1.9 });
  stands(front, grown(kin(), {
    head: h.head, body: 'shirt', left: flip ? 'down' : 'wave', right: flip ? 'wave' : 'down', extra: (p) => p.hline(flip ? 13 : 0, 6, 2, EMBER[2]),
  }, h.hair), X(14, 15));
}

/** One trip. He said one trip. 24 wide. */
function shopping({ parts, r }: Yard, x0: number, flip: boolean): void {
  const kin = kinOf(r), h = sort(r), p = new Px(23, 21), BAG = ['.a.a.', 'bbbbb', 'bbcbb', 'bbbbb', 'bbbbb'];
  lay(p, grown(kin(), { head: h.head, body: 'jacket', left: 'out', right: 'out', face: 'smile' }, h.hair), 4, 2);
  [
    [0, 11, 0], [16, 11, 1], [2, 8, 2], [14, 8, 3], [1, 14, 4], [15, 14, 0], [4, 12, 1],
  ].forEach(([x, y, k]) => { lay(p, framed(BAG, { a: STEEL[1], b: [CREAM[1], EMBER[2], DENIM[2], CEDAR[3], LAWN[2]][k], c: WHITE }), x, y - 1); });
  p.sprite(['gg.', '.gg', '.bb', '.bb'], { g: GREENS[0], b: '#E2B583' }, 18, 5);
  parts.push({ type: 'pace', px: flip ? flipped(p) : p, x: x0, y: top - 18, dur: 3.6 });
}

/** Three generations and one cob each: 58 wide. */
function picnic({ back, parts, late, r, props }: Yard, x0: number, look: number): void {
  const kin = kinOf(r), cx = x0 + 29, [d, m] = [[DENIM[1], CREAM[2]], [EMBER[1], CREAM[2]], [DENIM[2], EMBER[2]]][look % 3];
  // a sunshade with a scalloped edge
  back.rect(cx - 1, top - 50, 2, 51, CEDAR[2]).vline(cx, top - 50, 51, CEDAR[1]).rect(cx - 1, top - 53, 2, 3, EMBER[1]);
  for (let j = 0; j < 12; j++) {
    const w = Math.round(26 * Math.sin(((j + 1) / 12) * 1.5));
    for (let x = -w; x <= w; x++) { const s = Math.floor((x / (w + 1) + 1) * 3.5); back.set(cx + x, top - 50 + j, s % 2 ? m : d); }
  }
  for (let x = -26; x <= 26; x++) {
    const s = Math.floor((x / 27 + 1) * 3.5), k = (x + 26) % 7;
    if (k > 0 && k < 6) back.set(cx + x, top - 38, s % 2 ? m : d);
    if (k > 1 && k < 5) back.set(cx + x, top - 37, s % 2 ? m : d);
  }
  const men = [
    grown(kin(undefined, OLD), { head: pick(r, ['bare', 'straw'] as const), body: 'shirt', face: 'smile', left: 'hold', right: 'hold' }, 2),
    grown(kin(), { head: pick(r, ['cap', 'bare', 'bun'] as const), body: 'tee', face: 'laugh', left: 'hold', right: 'hold' }, pick(r, [0, 1, 2] as const)),
    child(kin(), { head: pick(r, ['tails', 'tuft', 'buns'] as const), body: 'tee', face: 'laugh', left: 'hold', right: 'hold' }),
  ];
  glasses(men[0]);
  shuffled(r, [0, 1, 2])
    .forEach((k, i) => {
      const p = men[k], small = k === 2, x = x0 + 5 + i * 17, y = top - (small ? 21 : 23);
      if (i === 1) parts.push({ type: 'bob', px: p, x: x + (small ? 1 : 0), y, dur: 1.7 }); else lay(props, p, x + (small ? 1 : 0), y);
      parts.push({ type: 'sway', px: framed(['yzyzy', 'zyzyz'], { y: EMBER[3], z: EMBER[2] }), x: x + (small ? 3 : 4), y: y + (small ? 10 : 11), amp: 1, dur: T(0.8 + i * 0.2) });
    });
  // the table and its bench, a jug, half a melon
  const t = new Px(58, 12); t.rect(1, 1, 56, 2, CEDAR[3]).hline(1, 2, 56, CEDAR[1]); for (const x of [8, 45]) t.line(x + 3, 3, x, 10, CEDAR[2])
    .line(x + 4, 3, x + 1, 10, CEDAR[1]).line(x, 3, x + 3, 10, CEDAR[2]).line(x + 1, 3, x + 4, 10, CEDAR[1]); t.rect(4, 7, 50, 1, CEDAR[2]);
  parts.push({ type: 'sway', px: t.outline(line), x: x0, y: top - 9, amp: 0, dur: 5 });
  late.push({
    type: 'sway', px: framed(['jjj.', 'joojj', 'jooj.j', 'jooj.j', 'joojj', 'jjjj'], { j: STEEL[3], o: EMBER[2] }), x: x0 + 18, y: top - 15, amp: 0,
    dur: 5,
  }, { type: 'sway', px: framed(['rrkrkrr', '.rkrrr.', 'wwwwwww', '.ggggg.'], { r: '#E58A7C', k: INK, w: CREAM[2], g: GREENS[0] }), x: x0 + 35, y: top - 13, amp: 0, dur: 5 });
}

const RECLINED = [
  '..f.........................', '..fee.......................', '..feesss....................', '...feesss...................', '...fcessss..................', '....fdssjjj.................', '....fcdjjjjjj...............', '.....fdcjjjjjjj.............', '.....fcdjjjjjjjj....ppp.....', '......fdcjjjJjjjppppppppp...',
  '......fcdcjjJjjjppppppppp...', '.......fdcdjJjjpppppp.PPP...', '........fcdcsdcdcdcdcfPPP...', '.........fffffffffffffPPP...', '..........ff.....ff...PPP...', '........ff.........ff.PPP...', '.......ff...........ffPPP...', '......ff..............fbbb..', '.....ff................bbbb.',
];
/** Grandfather reads the paper, with his eyes shut: 30 wide. */
function snooze({ props, front, parts, late, r }: Yard, x0: number, flip: boolean): void {
  const man = kinOf(r)(undefined, OLD), [c, d] = pick(r, [[DENIM[2], CREAM[2]], [EMBER[2], CREAM[2]]]);
  put(props, RECLINED, { ...man, f: CEDAR[1], c, d }, x0 + 1, top - 18, flip);
  const paper = framed(['...ww...', '..wkww..', '.wkwwkw.', 'wkwwkwww'], { w: CREAM[2], k: STEEL[2] }); parts.push({
    type: 'bob', px: paper, x: flip ? x0 + 18 : x0 + 2, y: top - 21, dur: 3.4,
  });
  rises(late, r, [one(ZED, { a: DENIM[1] }), one(['aa', '.a', 'a.', 'aa'], { a: DENIM[2] })], flip ? x0 + 20 : x0 + 7, top - 25, 16, 4, 5.5);
  put(front, ['ccc.', 'cocc', 'ccc.'], { c: EMBER[1], o: EMBER[2] }, flip ? x0 + 14 : x0 + 11, top - 2, flip);
}

const POTS = [EMBER, DENIM, STEEL];
/** A corner of the garden: a tub, a gnome with his rod, a lamp. 16 wide. */
function corner({ mid, front, thread, parts, r, props }: Yard, x0: number, kind: number): void {
  const pot = POTS[kind % 3];
  if (kind % 3 === 0) { // hydrangeas, blue, in a tub
    mid.rect(x0 + 3, top - 7, 10, 8, pot[1]).rect(x0 + 2, top - 8, 12, 2, pot[2]).vline(x0 + 5, top - 5, 5, pot[2]);
    const n = noise2(x0 + 3); for (let y = 0; y < 13; y++) for (let x = -8; x < 9; x++) if ((x / 8.4) ** 2 + ((y - 6) / 6.6) ** 2 < 0.72 + n(x / 2, y / 2) * 0.5) mid.set(x0 + 8 + x, top - 9 - y, LEAVES[clampI(n(x / 2 + 4, y / 2) * 5, 0, 4)]);
    for (const [x, y] of shuffled(r, [[1, 16], [7, 14], [5, 21], [11, 19], [0, 21]])
      .slice(0, 4)) lay(props, new Px(8, 7).sprite(['.aba.', 'abaca', 'bacab', 'cabac', '.cac.'], { a: DENIM[3], b: DENIM[4], c: DENIM[2] }, 1, 1)
        .outline((q) => (q === DENIM[2] ? DENIM[1] : DENIM[2])), x0 + x, top - y - 1);
  } else if (kind % 3 === 1) { // the gnome fishes too
    put(front, [
      '....h....', '...hhh...', '...hhh...', '..hhhhh..', '..sksks..', '.wwwwwww.', '.jwwwwwj.', 'jjjwwwjjj', '.jjjwjjj.', '..pp.pp..', '..bb.bb..',
    ], { h: EMBER[1], s: SKINS[0], k: INK, w: WHITE, j: DENIM[1], p: CLAYS[0], b: INK }, x0 + 1, top - 10);
    thread.line(x0 + 10, top - 4, x0 + 15, top - 11, CEDAR[1]).vline(x0 + 15, top - 11, 9, STEEL[2]);
  } else { // a lamp on a post
    mid.rect(x0 + 6, top - 25, 2, 26, STEEL[0])
      .rect(x0 + 5, top, 4, 1, STEEL[0]); put(props, ['..s..', '.sss.', 'sffws', 'sfwfs', 'sffws', '.sss.'], { s: STEEL[0], f: EMBER[3], w: '#FFF3D6' }, x0 + 4, top - 31);
    parts.push({ type: 'blink', px: one(['.aaaaa.', 'aaaaaaa', 'aaaaaaa', 'aaaaaaa', '.aaaaa.'], { a: '#FFDA9850' }), x: x0 + 3, y: top - 31, dur: 3.6 });
  }
}

type Act = 'treehouse' | 'hammock' | 'pool' | 'under' | 'wash' | 'dance' | 'shave' | 'mow' | 'flatpack' | 'catchball' | 'bicycle' | 'ties' | 'shirts' | 'scope' | 'workshop' | 'painting' | 'measure' | 'shopping' | 'picnic' | 'snooze' | 'corner';
/** How much of the garden each takes. */
const ROOM: Record<Act, number> = {
  treehouse: 66, hammock: 62, pool: 58, under: 66, wash: 66, dance: 38, shave: 48, mow: 56, flatpack: 44, catchball: 60, bicycle: 50, ties: 60,
  shirts: 60, scope: 38, workshop: 53, painting: 37, measure: 31, shopping: 25, picnic: 60, snooze: 33, corner: 18,
};
const BIG: Act[] = ['treehouse', 'hammock', 'picnic', 'workshop', 'pool'], OTHERS: Act[] = [
  'under', 'wash', 'dance', 'shave', 'mow', 'flatpack', 'catchball', 'bicycle', 'ties', 'shirts', 'scope', 'painting', 'measure', 'shopping',
  'snooze',
];
/** What fills a long garden, again and again. */
const FILL: Act[] = [...BIG, ...OTHERS, 'corner', 'corner'];
/** What reaches higher than a grown-up: nothing is strung over it. */
const HIGHS: Act[] = ['treehouse', 'hammock', 'picnic', 'workshop', 'ties', 'shirts', 'shave', 'scope'];
/** Left and right of the middle of the garden house. */
const STAGE: [number, number] = [50, 51];
/** Where it stands. */
const middle = (w: number, r: Dice): number => clampI(w * (0.28 + r() * 0.4), 50, Math.max(50, w - 52));

function fathersDayStrip(w: number, seed: number): Strip {
  const r = rng(seed), cx = middle(w, r), lawn = new Px(w, YARD_H), [back, thread, mid, props, front] = [0, 1, 2, 3, 4].map(() => new Px(w, YARD_H)),
    parts: Part[] = [], late: Part[] = [], house: Part[] = [], near: Part[] = [];
  const sides = [{ a: 1, b: cx - STAGE[0], acts: [] as Act[] }, { a: cx + STAGE[1], b: w - 1, acts: [] as Act[] }];
  const free = (s: (typeof sides)[number]) => s.b - s.a - s.acts.reduce((n, a) => n + ROOM[a], 0);
  /** Gives an act a place on the emptier side. False when it fits on neither. */
  const settle = (what: Act): boolean => { const [side] = sides.filter((s) => free(s) >= ROOM[what]).sort((p, q) => free(q) - free(p)); side?.acts.push(what); return side !== undefined; };
  [...shuffled(r, BIG).slice(0, w < 420 ? 1 : 3), ...shuffled(r, OTHERS), ...shuffled(r, BIG)].filter((a, i, l) => l.indexOf(a) === i).forEach(settle);
  while (shuffled(r, FILL).filter(settle).length > 0); // then whatever fits, round after round
  const seen: Partial<Record<Act, number>> = {}, yard: Yard = { back, thread, mid, props, front, parts, late, r }, highs: [number, number][] = [], posts: number[] = [], coats: number[] = [];
  for (const { a, b, acts } of sides) {
    const alike = (l: Act[]) => l.reduce((n, k, i) => n + (k === l[i + 1] ? 3 : 0) + (k === l[i + 2] ? 2 : 0) + (k === l[i + 3] || k === l[i + 4] ? 1 : 0)
      + (HIGHS.includes(k) && HIGHS.includes(l[i + 1]) ? 0.6 : 0)
      + (`${k}${l[i + 1]}`.match(/^(underwash|washunder|tiesshirts|shirtsties)$/) ? 2 : 0), 0);
    const order = Array.from({ length: 60 }, () => shuffled(r, acts)).sort((p, q) => alike(p) - alike(q))[0], xs = spread(r, order.map((k) => ROOM[k]), a, b, 0.3);
    order.forEach((what, i) => {
      const x = xs[i], n = (seen[what] = (seen[what] ?? -1) + 1) + (seed % 3), flip = r() < 0.5;
      if (HIGHS.includes(what)) highs.push([x, x + ROOM[what]]);
      if (i) posts.push(x - 1);
      if (what === 'treehouse') treehouse(yard, x, n); else if (what === 'hammock') hammock(yard, x + 1); else if (what === 'pool') pool(yard, x + 2, flip); else if (what === 'under') under(yard, x + 1, n); else if (what === 'wash') wash(yard, x + 1, n);
      else if (what === 'dance') dance(yard, x + 1, flip); else if (what === 'shave') shave(yard, x + 1); else if (what === 'mow') mow(yard, x + 1, flip); else if (what === 'flatpack') flatpack(yard, x + 1); else if (what === 'catchball') catchball(yard, x + 1, flip);
      else if (what === 'bicycle') bicycle(yard, x + 1, flip); else if (what === 'ties' || what === 'shirts') clothes(yard, x + 1, what === 'shirts'); else if (what === 'scope') scope(yard, x + 1, flip); else if (what === 'workshop') workshop(yard, x + 1, n);
      else if (what === 'painting') { painting(yard, x + 1); coats.push(x + 8); } else if (what === 'measure') measure(yard, x + 3, flip); else if (what === 'shopping') shopping(yard, x + 1, flip); else if (what === 'picnic') picnic(yard, x + 1, n); else if (what === 'snooze') snooze(yard, x + 1, flip); else corner(yard, x + 1, n);
    });
  }
  // ---- lights from one gap to another, over the low places
  for (let i = 0; i < posts.length - 1; i++) {
    const to = posts.slice(i + 1).find((x) => x - posts[i] > 44); if (to === undefined || to - posts[i] > 92 || highs.some(([p, q]) => q > posts[i] && p < to) || r() < 0.25) continue;
    const x0 = posts[i], wd = to - x0, y0 = top - 42 - Math.floor(r() * 6);
    for (const x of [x0, to]) thread.vline(x, y0 - 1, top - y0 + 2, CEDAR[1]).vline(x + 1, y0 - 1, top - y0 + 2, CEDAR[2]).set(x, y0 - 2, EMBER[1]).set(x + 1, y0 - 2, EMBER[1]);
    for (let k = 1; k < wd; k++) {
      const y = y0 + Math.round(8 * Math.sin((k / wd) * Math.PI));
      thread.set(x0 + k, y, DENIM[1]);
      if (k % 10 === 5) parts.push({
        type: 'blink', px: one(['.d.', 'aba', 'aca', '.a.'], { a: EMBER[2], b: EMBER[3], c: '#FFF3D6', d: DENIM[0] }), x: x0 + k - 1, y,
        dur: T(2.2 + r() * 1.6), delay: T(-r() * 3),
      });
    }
    i = posts.indexOf(to);
  }
  cookout({ ...yard, parts: house, late: near }, cx);

  // ---- the fence: boards that have been there for years, some of them blue by now
  const turns = [...coats]; for (let x = -Math.floor(r() * 90); x < w; x += 60 + Math.floor(r() * 130)) if (coats.every((c) => Math.abs(c - x) > 45)) turns.push(x);
  turns.sort((p, q) => p - q); let blue = r() < 0.5; const TONES = [['#F3E6DD', '#EBDACE', '#D8C0B1', '#E2CDC0'], ['#DEE7EF', '#D0DCE7', '#B3C4D5', '#C3D1DF']], p0 = Math.floor(r() * 6);
  const first = coats[0]; if (first !== undefined && turns.indexOf(first) % 2 === (blue ? 0 : 1)) blue = !blue; // to the right of the painter it is done
  for (let x = 0; x < w; x++) {
    let on = blue; for (const t of turns) if (t <= x) on = !on;
    const b = Math.floor((x + p0) / 6), k = (x + p0) % 6, t = TONES[on ? 1 : 0], tall = 21 + ((b * 7919 + seed) % 5 === 0 ? 2 : (b * 104729 + seed) % 7 === 0 ? -2 : 0);
    for (let y = 0; y < tall; y++) {
      if (k === 5 || (y === tall - 1 && (k === 0 || k === 4))) continue;
      lawn.set(x, top - y, y === tall - 1 ? t[3] : y === 4 || y === 16 ? t[2] : (b * 31 + y * 7 + k) % 41 === 0 ? t[2] : k === 4 ? t[3] : k === 0 ? t[0] : t[1]);
    }
    if (k === 5) lawn.set(x, top - 4, t[2]).set(x, top - 5, t[3]).set(x, top - 16, t[2]).set(x, top - 17, t[3]);
  }
  // ---- grass in stripes, as he likes it, and a floor of planks under the garden house
  const nz = noise2(seed + 21), q0 = Math.floor(r() * 30);
  for (let x = 0; x < w; x++) for (let y = 0; y < 13; y++) {
    const s = Math.floor((x + q0 + y * 1.6) / 17) % 2, v = nz(x / 2.6, y / 1.3);
    lawn.set(x, top + y, y === 0 ? (v > 0.55 ? LAWN[1] : null) : y === 1 ? LAWN[s ? 1 : 2] : s ? (v < 0.2 ? LAWN[1] : LAWN[2]) : v > 0.8 ? LAWN[2] : LAWN[3]);
  }
  for (let x = cx - 48; x < cx + 50; x++) for (let y = 0; y < 5; y++) lawn.set(x, G + y, y === 0
    ? CEDAR[4]
    : y === 4 ? CEDAR[1] : (x - cx + 480 + (y >> 1) * 11) % 19 === 0 ? CEDAR[2] : y === 2 ? '#D3AA95' : CEDAR[3]);
  for (let i = 0; i < w / 26; i++) {
    const x = Math.floor(r() * (w - 4)), y = G + 4 + Math.floor(r() * 5);
    if (x < cx - 52 || x > cx + 50) lawn.sprite(pick(r, [['.a.', 'aba', '.a.'], ['a', 'c'], ['a.a', '.c.']]), { a: pick(r, [WHITE, WHITE, EMBER[3]]), b: EMBER[2], c: LAWN[0] }, x, y);
  }
  back.outline(line); mid.outline(line);
  for (const layer of [back, thread, mid, props, front]) for (let i = 0; i < layer.d.length; i++) if (layer.d[i]) lawn.d[i] = layer.d[i];
  return { px: lawn, landmark: cx, box: boxOf(w, YARD_H, cx - 49, top - 74, cx + 50, top + 1), parts: [...parts, ...late, ...house, ...near, ...grilling(cx, r)] };
}

/* ------------------------------------------------------- the other gardens */
/** Down the hill everybody else is at it too: roofs, a water tower, thin smoke, and the day going out behind them. */
function fathersDayBack(w: number, seed: number): Px {
  const h = BACKDROP_H, px = new Px(w, h), r = rng(seed * 13 + 9), nz = noise2(seed + 5);
  const SKY = ['#DFE7F0', '#E3E8EF', '#E9E9ED', '#F1EAE8', '#F8E9E0', '#FCE6D3', '#FDE1C4'];
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const v = (y - 30) / 11 + (nz(x / 34, y / 5) - 0.5) * 1.6; px.set(x, y, SKY[clampI(v, 0, 6)]); }
  const sun = Math.floor(w * (0.12 + r() * 0.76)), sy = 93; px.disc(sun, sy, 17, '#FEEBD3').disc(sun, sy, 13, '#FFF3E1');
  for (let i = 0; i < Math.max(3, w / 75); i++) {
    const x = Math.floor(r() * w) - 12, y = 26 + Math.floor(r() * 56), wd = 22 + Math.floor(r() * 48), c = y > 62 ? ['#F9D6BE', '#F4CDB9'] : ['#D2DDE8', '#C8D5E2'];
    for (let k = 0; k < 3; k++) px.hline(x + k * 8 - (k % 2) * 11, y + k, Math.max(8, wd - Math.abs(k - 1) * 14), c[k % 2]);
  }
  // three rows of hills
  const HILLS = [
    ['#CBD8E4', '#BFCEDC'], ['#BCCCDB', '#B0C1D2'], ['#CFDBD6', '#C0CFC9'],
  ], rows = [hillLine(w, r, { base: 98, amp: 13, wave: 84 }), hillLine(w, r, { base: 84, amp: 10, wave: 60 }), hillLine(w, r, { base: 66, amp: 8, wave: 74 })];
  const trees = (tops: number[], every: number, size: [number, number], cols: string[]) => {
    for (let x = Math.floor(r() * every); x < w; x += 5 + Math.floor(r() * every)) {
      const q = size[0] + r() * (size[1] - size[0]), y = h - tops[clampI(x, 0, w - 1)];
      px.vline(x, y - 2, 4, '#C2ADA2').disc(x + 0.5, y - q - 1, q, (X, Y) => cols[(X * 3 + Y * 5) % 7 === 0 ? 2 : X - x + Y - y + q < -q * 0.4 ? 0 : 1]);
    }
  };
  rows.forEach((tops, n) => {
    for (let x = 0; x < w; x++) for (let y = h - tops[x]; y < h; y++) px.set(x, y, y - h + tops[x] < 2 ? HILLS[n][1] : n === 2 && (x + y * 2) % 23 < 2 ? '#C6D4CE' : HILLS[n][0]);
    if (n === 0) trees(tops, 34, [2, 3.4], ['#C6D3DF', '#BBCADA', '#B1C2D3']);
    if (n === 1) { // water towers and roofs
      for (let x = Math.floor(w * (0.1 + r() * 0.3)); x < w - 12; x += 190 + Math.floor(r() * 190)) {
        const y = h - tops[clampI(x, 0, w - 1)] + 3, c = '#9FB2C6', d = '#8EA3B9';
        for (const k of [-6, -2, 3, 7]) px.line(x + k, y, x + Math.round(k * 0.7), y - 22, d);
        px.line(x - 6, y - 8, x + 6, y - 15, d)
          .line(x + 6, y - 8, x - 6, y - 15, d).rect(x - 7, y - 35, 15, 13, c).ellipse(x + 0.5, y - 22, 7.5, 3, c)
          .vline(x - 5, y - 34, 11, '#BACADA').vline(x + 6, y - 34, 12, d).rect(x - 8, y - 29, 17, 1, d);
        for (let j = 0; j < 5; j++) px.hline(x - 7 + j * 2, y - 36 - j, 15 - j * 4, d);
        px.vline(x, y - 43, 3, d);
      }
      for (let x = Math.floor(r() * 40); x < w - 22; x += 26 + Math.floor(r() * 44)) house(x, h - tops[clampI(x + 8, 0, w - 1)] + 5, 0);
      trees(tops, 26, [3, 5], ['#C9D8D3', '#BCCDC9', '#AFC2BE']);
    }
  });
  function house(x: number, y: number, near: number): void {
    const wd = 14 + Math.floor(r() * 9) + near * 5, wall = pick(r, ['#EEF1F4', '#F5EBE2', '#E2E9EF']),
      roof = pick(r, ['#D3AE9F', '#C39C8D', '#A9BACC', '#B7C6D5']), high = 9 + near * 3, up = (wd >> 1) - 1;
    px.rect(x, y - high, wd, high + 4, wall); for (let j = 0; j < up; j++) px.hline(x - 2 + j, y - high - j, wd + 4 - j * 2, j === 0 || (j + near) % 3 === 0
      ? mix(roof, '#FFFFFF', 0.18)
      : roof);
    px.rect(x + wd - 5, y - high - up + 1, 3, 5, roof); for (const k of [3, wd - 6]) px.rect(x + k, y - high + 3, 3, 4, r() < 0.7 ? '#FCD9A0' : '#C9D7E3')
      .vline(x + k + 1, y - high + 3, 4, '#F3E3CC');
  }
  for (let x = 6 + Math.floor(r() * 50); x < w - 30; x += 52 + Math.floor(r() * 66)) house(x, h - rows[2][clampI(x + 10, 0, w - 1)] + 5, 1);
  trees(rows[2], 34, [4, 7], ['#D3E0D8', '#C2D3CA', '#B2C6BD']);
  // some of them have a fire going: thin smoke that leans, never two in one place
  const fires: number[] = []; for (let t = 0; t < 40 && fires.length < Math.max(2, w / 130); t++) {
    const x = 8 + Math.floor(r() * (w - 16));
    if (fires.every((o) => Math.abs(o - x) > 38)) fires.push(x);
  }
  for (const x of fires) {
    const y = h - rows[2][clampI(x, 0, w - 1)], c = noise2(Math.floor(r() * 1e5));
    for (let j = 0; j < 46; j++) {
      const wd = 1 + (j >> 4);
      if (j % 9 < 8 - (j >> 4)) px.hline(Math.round(x + (c(j / 11, 0) - 0.5) * 6 + j * 0.2), y - j, wd, j < 24 ? '#E9EDF1' : '#F1EFEF');
    }
  }
  // their fences, and lights from one pole to the next
  for (let x = 0; x < w; x++) {
    const y = h - rows[2][x] + 15 + Math.round((nz(x / 60, 3) - 0.5) * 8), k = x % 5;
    if (Math.floor(nz(x / 47, 9) * 9) % 3) for (let j = 0; j < 12; j++) px.set(x, y + j, k === 4 ? '#D6C2B7' : j === 3 || j === 9 ? '#DDCABF' : '#EBDCD2');
  }
  for (let x = Math.floor(r() * 60); x < w; x += 80 + Math.floor(r() * 90)) {
    const wd = 40 + Math.floor(r() * 20), y = h - 84 - Math.floor(r() * 8);
    for (const q of [x, x + wd]) px.vline(q, y, 26, '#B79F93');
    for (let i = 0; i <= wd; i++) { const Y = y + Math.round(6 * Math.sin((i / wd) * Math.PI)); px.set(x + i, Y, '#A8B7C7'); if (i % 6 === 3) px.rect(x + i, Y + 1, 2, 2, '#FBCF8E'); }
  }
  // it is gone before it gets to the top, and only a breath of it is left behind the garden
  const wobble = noise2(seed + 77), steps = 7;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const i = y * w + x, c = px.d[i]; if (!c) continue;
    const wob = (wobble(x / 26, y / 8) - 0.5) * 13, high = (y + wob - 14) / 62, down = 1 - (y + wob - (h - 88)) / 46, a = Math.min(1, high, Math.max(0.3, down));
    if (a <= 0) { px.d[i] = null; continue; }
    const v = Math.round((Math.ceil(a * steps) / steps) * 255); px.d[i] = v >= 255 ? c : c + v.toString(16).padStart(2, '0');
  }
  return px;
}

/* --------------------------------------------------- particles and creature */
const particles: ParticleSet = {
  speed: [16, 30],
  items: [
    [24, (r) => one(pick(r, [['a'], ['ab'], ['a', 'b'], ['.a', 'b.']]), { a: EMBER[1], b: EMBER[2] }), 'twinkle'], // sparks
    [20, (r) => one(pick(r, [['..a', '.a.', 'b..'], ['a.', 'ab', '.b'], ['aab'], ['a', 'a', 'b']]), { a: LAWN[1], b: LAWN[2] }), 'fall'], // cut grass
    [
      7,
      (r) => {
        const [a, b] = pick(r, [[DENIM[2], DENIM[3]], ['#D3A08E', CEDAR[3]], [EMBER[2], EMBER[3]]]);
        return one(['.aaa.', '.aaa.', '..a..', '.aab.', '.aba.', '.baa.', '.aab.', 'aaaba', 'aabaa', 'abaaa', '.aaa.', '..a..'], { a, b });
      },
      'fall',
    ], // a tie nobody will wear
    [12, () => one(['.a.', 'aba', '.a.'], { a: '#F6DDA8', b: WHITE }), 'twinkle'], // the first stars, or fireflies
  ],
};
/** His mug, with his moustache on it. */
const MUG = [
  '.uuuuuuuuuu.....', 'ueeeeeeeeeeu....', 'duuuuuuuuuud....', 'dlmmmmmmmmmdddd.', 'dlmmkmmmkmmd..dd', 'dlmmkmmmkmmd...d', 'dlmcmmmmmcmd...d',
  'dlmhhhmhhhmd..dd', 'dlhhhhhhhhhdddd.', 'dlhmmhhhmmhd....', 'dlmmmmmmmmmd....', 'ddmmmmmmmmdd....', '.dddddddddd.....', '...dd..dd.......',
  '...bb..bbb......',
];
const critter: Critter = {
  px: new Px(18, 17).sprite(MUG, { u: DENIM[4], e: '#8A5A44', d: DENIM[1], l: DENIM[3], m: DENIM[2], k: INK, c: '#E3A58F', h: '#6B4334', b: EMBER[1] }, 1, 1)
    .outline((c) => (c === EMBER[1] ? line(c) : '#4C617F')),
  faces: 1,
};

export const art: SkinArt = { stripH: YARD_H, strip: fathersDayStrip, backdrop: fathersDayBack, particles, critter };
