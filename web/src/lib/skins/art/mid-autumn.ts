// Mid-Autumn, the fifteenth of the eighth month: the full moon hangs low over a hill, and one can see who lives there. The
// Palace of Far Cold with its lamps lit; the osmanthus that no axe can fell; Chang'e, who took the elixir and rose to the
// moon (Huainanzi), on the edge of the terrace, looking down; the jade rabbit at the mortar; Wu Gang, whose cut heals behind
// every stroke (Youyang Zazu). Below, those who look up: Hou Yi, his bow on his back, holds out what she liked to eat.
// The moon is honey, everything on the earth is cool jade. Clawd helps the rabbit, and carries a cake down to a child.
import { BACKDROP_H } from '../look';
import { Px, hexToRgb, mound, noise2, rgbToHex, rng, type Dice } from './px';
import { T, boxOf, clampI, fillBelow, flipped, hillLine, mist, one, pick, shuffled, spread } from './kit';
import { MID, held as grip, pose, script, type Pose } from './clawd';
import { act, inOrder } from './stage';
import { ARMS, GREY, SKINS, edge, kid, person, who, type Arm, type KidLook, type Outfit, type Who } from './folk';
import type { Beat, Critter, Part, ParticleSet, SkinArt, Strip } from './types';

const H = 130;
const G = 118, top = 125; // the hill under the moon: its first row, and the row that feet stand on there

const JADE = ['#A9CBC4', '#CBE1DB', '#E4F1ED', '#F4FAF7', '#FFFFFF'];
const LAWN = ['#6E9A87', '#8DB49F', '#A9CAB5', '#C5DEC8', '#E3EFD6'];
const LEAF = ['#5E9474', '#7AAC87', '#9AC59B', '#C0DDB0'];
const DEEP = ['#3F7F78', '#5B9E93', '#83BCAF', '#B0D6CB'];
const MOON = ['#F0B240', '#F9C852', '#FFD66A', '#FFE48E', '#FFF1BF'];
const GOLD = ['#C58A28', '#E8B03C', '#F6CE68', '#FCE8AD', '#FFF8DF'];
const CRUST = ['#8F5829', '#B4783A', '#D49C55', '#EBC384'], PASTE = ['#6E4329', '#935E37'], YOLK = ['#EE9A33', '#FFC862'], HONEY = ['#A4622A', '#CB8737', '#E6AC54', '#F4CC80', '#FCE7B2'];
const WOOD = ['#896B53', '#A58466', '#C3A582', '#DFC8A6'];
const STONE = ['#839D90', '#A3BAAC', '#C2D4C7', '#DEE9DF'];
const PEEL = ['#97A545', '#B9C361', '#D6DA88', '#F0F0C4'];
const CREAM = ['#D8CCAB', '#EFE6CC', '#FFFCF0'];
const BARK = ['#7C7765', '#98927E', '#B5AF9B', '#CFCAB8'];
const INK = '#2E3C37';

/** The line around things here: a deeper shade of the thing's own colour, never black. */
const LINES = new Map<string, string>();
const line = (c: string): string => { let l = LINES.get(c); if (l === undefined) LINES.set(c, (l = around(c))); return l; };
function around(c: string): string {
  if (c.length > 7) return '';
  if (JADE.includes(c) || STONE.includes(c) || c === '#FFFFFF') return STONE.indexOf(c) === 0 ? '#6A8478' : '#8BA597';
  if (LAWN.includes(c)) return '#7B9680';
  if (LEAF.includes(c)) return '#587A65';
  if (DEEP.includes(c)) return c === DEEP[0] || c === DEEP[1] ? '#436259' : '#668C80';
  if (GOLD.includes(c)) return c === GOLD[0] ? '#96661D' : '#BC8630';
  if (CRUST.includes(c) || YOLK.includes(c)) return '#7F4C22';
  if (PASTE.includes(c)) return '#54321F';
  if (WOOD.includes(c)) return '#765A47';
  if (PEEL.includes(c)) return '#7F8C3A';
  if (CREAM.includes(c)) return '#B3A37D';
  if (BARK.includes(c)) return '#69644F';
  if (c === GREY) return '#949B9C';
  if (c === '#F1CDB8') return '#9AA893'; // a rabbit's cheek
  if (HONEY.includes(c)) return '#87501F';
  return hexToRgb(c).every((v) => v < 0x60) ? '#66585E' : edge(c); // dark hair, softer than elsewhere: the words over it must stay easy to read
}
type Pal = Record<string, string>;
/** Puts a drawing on another one, its top left corner at (x, y). */
function lay(on: Px, p: Px, x: number, y: number): void { for (let j = 0; j < p.h; j++) for (let i = 0; i < p.w; i++) on.set(x + i, y + j, p.get(i, j)); }
const inked = (rows: string[], pal: Pal): Px => new Px(Math.max(...rows.map((s) => s.length)) + 2, rows.length + 2).sprite(rows, pal, 1, 1).outline(line);
/** Something for a hand or a table, with its line. */
const thing = (on: Px, rows: string[], pal: Pal, x: number, y: number): void => lay(on, inked(rows, pal), x - 1, y - 1);
/** Only the rows above `n`: whoever stands behind a table. */
const above = (p: Px, n: number): Px => { p.d.fill(null, n * p.w); return p; };
const turned = (p: Px, f: boolean) => (f ? flipped(p) : p);

const SPRIG = [['.g.', 'gGg', '.g.'], ['g.g', '.G.', 'g.g']];
/* ------------------------------------------------------------- the moon itself */
const R = 52, MOON_Y = 55;
/** Where it hangs: the backdrop asks too, for its light. */
const HALF = 55;
function place(w: number, seed: number): number {
  const r = rng(seed * 13 + 3), side = r() < 0.5 ? 0 : 1;
  const at = w < 260 ? (side ? w - HALF - 1 - r() * 6 : HALF + r() * 6) : w * (0.22 + r() * 0.56);
  return clampI(at, HALF, w - HALF - 1);
}
/** How wide it is `y` rows from the top of the strip, counted from the middle. */
const chord = (y: number): number => Math.sqrt(Math.max(0, R * R - (y - MOON_Y) ** 2));
const BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5].map((v) => (v + 0.5) / 16);
/** Its seas: [dx, dy, rx, ry], in parts of the radius. */
const SEAS: [number, number, number, number][] = [
  [-0.44, -0.6, 0.26, 0.16], [-0.02, -0.74, 0.2, 0.12], [0.02, -0.3, 0.13, 0.2], [-0.84, -0.12, 0.1, 0.2], [0.34, 0.1, 0.14, 0.09],
  [-0.2, 0.84, 0.3, 0.07], [0.3, 0.8, 0.2, 0.08],
];
function moon(px: Px, cx: number, cy: number): void {
  const nz = noise2(815);
  for (let y = -R - 9; y <= R + 9; y++) for (let x = -R - 9; x <= R + 9; x++) { // its light, thinner and thinner
    const d = Math.hypot(x, y), k = (d - R) / 9; if (k < 0 || k > 1) continue;
    if (BAYER[(x & 3) + (y & 3) * 4] > k * 1.05) px.set(cx + x, cy + y, `${MOON[k < 0.34 ? 2 : 3]}${k < 0.34 ? 'b8' : '90'}`);
  }
  for (let y = -R; y <= R; y++) for (let x = -R; x <= R; x++) {
    const d = Math.hypot(x, y); if (d > R + 0.3) continue;
    const u = x / R, v = y / R, grit = BAYER[(x & 3) + (y & 3) * 4] - 0.5,
      sea = Math.max(...SEAS.map(([a, b, c, e]) => 1 - Math.hypot((u - a) / c, (v - b) / e))) + (nz(x / 6 + 60, y / 6 + 60) - 0.5) * 0.5;
    const lit = -(u * 0.5 + v * 0.6) + grit * 0.22; // from the upper left, like everything
    let k = lit > 0.42 ? 4 : lit > -0.02 ? 3 : 2; if (sea > 0.12) k = Math.max(1, k - 1);
    px.set(cx + x, cy + y, d > R - 0.8 ? '#DB9A2E' : d > R - 1.9 ? (u + v < 0.2 ? '#FFF9E2' : MOON[1]) : MOON[k]);
  }
}

/* ------------------------------------------------- the Palace of Far Cold, its terrace, the clouds */
const TILE = ['#3C8C86', '#52A69D', '#79C2B5', '#AEDFD3'];
/** A roof seen from the front: a ridge, tiles running down, eaves that fly up at the corners. */
function roof(p: Px, cx: number, y0: number, y1: number, half0: number, half1: number): void {
  for (let y = y0; y <= y1; y++) {
    const t = (y - y0) / (y1 - y0), half = Math.round(half0 + (half1 - half0) * t ** 1.7);
    for (let x = -half; x <= half; x++) p.set(cx + x, y, y === y1 ? TILE[0] : Math.abs(x) % 3 === 1 ? TILE[x < 0 ? 3 : 2] : Math.abs(x) === half ? TILE[0] : TILE[1]);
  }
  for (const s of [-1, 1]) {
    [[1, -1], [2, -1], [2, -2], [3, -2], [3, -3], [4, -4]].forEach(([x, y], i) => p.set(cx + s * (half1 + x), y1 + y, i > 4 ? GOLD[1] : TILE[i % 2]));
    p.set(cx + s * half1, y1 - 1, TILE[0]);
  }
  p.rect(cx - half0 - 1, y0 - 2, half0 * 2 + 3, 2, GOLD[1]).hline(cx - half0 - 1, y0 - 2, half0 * 2 + 3, GOLD[2]); // the ridge, a fish's tail at each end
  for (const s of [-1, 1]) p.set(cx + s * (half0 + 1), y0 - 3, GOLD[1])
    .set(cx + s * (half0 + 2), y0 - 3, GOLD[2]).set(cx + s * (half0 + 2), y0 - 4, GOLD[1]).set(cx + s * (half0 + 1), y0 - 5, GOLD[2])
    .set(cx + s * (half0 + 2), y0 - 2, GOLD[1]);
}
/** Under the eaves: brackets, white walls, lamps in the lattice windows. `door`: how wide it stands open. */
function storey(p: Px, cx: number, y0: number, y1: number, half: number, door: number): void {
  p.rect(cx - half, y0, half * 2 + 1, y1 - y0 + 1, JADE[3]).hline(cx - half - 1, y0, half * 2 + 3, DEEP[0]);
  for (let x = -half; x <= half; x++) p.set(cx + x, y0 + 1, x % 3 ? DEEP[2] : GOLD[1]);
  const bay = 8, y = y0 + 3, tall = y1 - y; // a bay is a pillar and a window
  for (let i = 0; ; i++) {
    const at = door + 1 + i * bay;
    if (at > half) break;
    for (const s of [-1, 1]) {
      p.vline(cx + s * at, y0 + 1, y1 - y0, DEEP[1]);
      if (at + bay - 1 <= half + 1) for (let k = 2; k < bay - 1; k++) for (let j = 0; j < tall - 1; j++) p.set(cx + s * (at + k), y + j, (k + j) % 2 ? '#FFC255' : '#FFE9AC');
    }
  }
  if (door) for (let x = -door; x <= door; x++) for (let j = y0 + 2; j <= y1; j++) p.set(cx + x, j, Math.abs(x) === door ? GOLD[0] : j < y0 + 4 ? '#FFCF6B' : '#FFF0BE');
  for (const s of [-1, 1]) p.vline(cx + s * half, y0 + 1, y1 - y0, DEEP[1]);
}
function palace(px: Px, cx: number, base: number): void {
  const p = new Px(px.w, px.h);
  p.rect(cx - 25, base - 3, 51, 4, JADE[2]).hline(cx - 25, base - 3, 51, JADE[4]).hline(cx - 25, base, 51, JADE[0]); for (let x = -22; x <= 22; x += 4) p.set(cx + x, base - 1, JADE[0]);
  storey(p, cx, base - 17, base - 4, 20, 4);
  roof(p, cx, base - 27, base - 18, 13, 22);
  storey(p, cx, base - 36, base - 29, 11, 2);
  roof(p, cx, base - 48, base - 37, 6, 14);
  p.sprite(['.y.', 'yYy', 'yYy', '.y.'], { y: GOLD[1], Y: GOLD[4] }, cx - 1, base - 53); // a pearl on the ridge
  p.rect(cx - 4, base - 22, 9, 4, GOLD[1]).rect(cx - 3, base - 21, 7, 2, DEEP[0]).set(cx, base - 21, GOLD[3]).set(cx - 1, base - 20, GOLD[3]); // the board over the door
  p.outline((c) => (TILE.includes(c) ? '#26655F' : GOLD.includes(c) ? '#B27A1C' : JADE.includes(c) ? '#8BAFA7' : line(c))); lay(px, p, 0, 0);
}
/** A rail of white jade, `n` bays of six. */
function rail(px: Px, x: number, y: number, n: number): void {
  const p = new Px(px.w, px.h); for (let i = 0; i < n; i++) p.hline(x + i * 6, y - 5, 6, JADE[4])
    .hline(x + i * 6, y - 2, 6, JADE[3]).set(x + i * 6 + 3, y - 4, JADE[3]).set(x + i * 6 + 3, y - 3, JADE[3]);
  for (let i = 0; i <= n; i++) p.rect(x + i * 6, y - 7, 2, 8, JADE[4]).vline(x + i * 6 + 1, y - 5, 6, JADE[1]).rect(x + i * 6, y - 8, 2, 1, GOLD[2]);
  p.outline((c) => (GOLD.includes(c) ? '' : '#93B8B0')); lay(px, p, 0, 0);
}
const FLOOR = 78, EDGE = 88; // the terrace: its far side, and where it breaks off
function terrace(px: Px, C: number): void {
  for (let y = FLOOR; y <= EDGE + 5; y++) for (let x = -R; x <= R; x++) { if (Math.abs(x) > chord(y) - 1.4) continue;
    const slab = (x + 200 - Math.round((y - FLOOR) * x * 0.012)) % 13, c = y < EDGE
      ? (y === FLOOR ? JADE[1] : slab === 0 || y === FLOOR + 5 ? JADE[2] : JADE[3])
      : y === EDGE ? JADE[4] : y === EDGE + 1 ? GOLD[2] : y === EDGE + 5 ? DEEP[2] : (x + 200) % 8 < 1 ? JADE[0] : (x + 200) % 8 === 4 && y === EDGE + 3 ? DEEP[3] : JADE[1];
    px.set(C + x, y, c); }
}
/** Clouds as they are carved: round heads with a curl in each. [dx, dy, r, turn] from (x, y). */
function curls(px: Px, x: number, y: number, heads: [number, number, number, number][], flat: number): void {
  const p = new Px(px.w, px.h), q = new Px(px.w, px.h);
  for (const [a, b, k] of heads) p.disc(x + a + 0.5, y + b + 0.5, k, (_, Y) => (Y > y + flat ? null : Y > y + flat - 2 ? DEEP[3] : Y > y + b + k * 0.35 ? JADE[2] : JADE[4]));
  p.outline(DEEP[2]);
  for (const [a, b, k, s] of heads) for (let i = 0; i <= 60; i++) {
    const t = i / 60, ang = -Math.PI * 0.9 + t * Math.PI * 2.6, rad = (k - 2.2) * (1 - t * 0.86);
    if (rad > 0.4) { const X = x + a + 0.5 + s * Math.cos(ang) * rad, Y = y + b + 0.5 + Math.sin(ang) * rad; if (Y <= y + flat - 1) q.set(Math.floor(X), Math.floor(Y), DEEP[2]); }
  }
  lay(px, p, 0, 0); lay(px, q, 0, 0);
}
/** The osmanthus, five thousand feet high they say: its head is over the moon's edge, and leans as a piece of its own. */
function osmanthus(px: Px, parts: Part[], r: Dice, C: number): void {
  const p = new Px(px.w, px.h), j = () => (r() - 0.5) * 2.4, stem = (pts: [number, number][], thick: number): void => {
    for (let i = 1; i < pts.length; i++) for (let k = 0; k < thick; k++) p.line(C + pts[i - 1][0] + k, pts[i - 1][1], C + pts[i][0] + k, pts[i][1], BARK[k === 0 ? 3 : k === thick - 1 ? 0 : k === 1 ? 2 : 1]);
  };
  stem([[31, 44], [22, 36]], 2); stem([[36, 46], [45, 36]], 2); stem([[29, 82], [29, 70], [32, 58], [34, 44], [36, 32]], 5); p.rect(C + 27, 82, 9, 1, BARK[1])
    .rect(C + 26, 83, 11, 1, BARK[0]);
  p.outline(line); lay(px, p, 0, 0);
  const lobes: [number, number, number][] = [
    [35, 21, 13], [24 + j(), 27 + j(), 9], [45, 25 + j(), 8], [29 + j(), 13 + j(), 8.4], [40 + j(), 12.5, 8.4], [21 + j(), 35 + j(), 6],
    [46, 34 + j(), 6.6], [34 + j(), 34 + j(), 8],
  ];
  const c = new Px(48, 46), x0 = C + 9, seed = Math.floor(r() * 1e6); mound(c, lobes.map(([x, y, k]): [number, number, number] => [x + C - x0, y, k]), LEAF, { seed, noise: 0.24, grain: 2.2, rim: false });
  for (let i = 0; i < 62; i++) {
    const x = Math.floor(r() * c.w), y = Math.floor(r() * c.h);
    if (!c.get(x, y) || !c.get(x + 1, y + 1) || !c.get(x - 1, y) || !c.get(x, y - 1)) continue;
    const k = r();
    if (k < 0.45) c.set(x, y, GOLD[2]).set(x + 1, y, GOLD[1]).set(x, y + 1, GOLD[1]); else c.sprite(SPRIG[i % 2], { g: GOLD[2], G: GOLD[4] }, x - 1, y - 1);
  }
  c.outline(line);
  parts.push({ type: 'sway', px: c, x: x0, y: 0, amp: 1, dur: T(4.2 + r()), delay: T(-r() * 4) });
  // blossoms: some stay on the moon, some go all the way
  for (let i = 0; i < 5; i++) {
    const x = Math.round(C + 18 + r() * 30), y = Math.round(34 + r() * 6), far = i > 2, dur = T(far ? 15 + r() * 5 : 8 + r() * 5);
    parts.push({
      type: 'drop', px: one(pick(r, [['.a.', 'aba', '.a.'], ['ab', 'ba']]), { a: GOLD[1], b: GOLD[3] }), x, y, fall: (far ? top - 1 : FLOOR + 5) - y,
      drift: 4 + Math.floor(r() * 8), dur, delay: T(-r() * dur),
    });
  }
}

/* ---------------------------------------------------------- clothes, cakes */
const COATS: Outfit[] = [
  ['#90B9A3', '#719C88', GOLD[3], WOOD[0], '#765A47'], [GOLD[2], '#D9A644', CREAM[2], DEEP[1], DEEP[0]], [CREAM[1], CREAM[0], GOLD[0], WOOD[1], WOOD[0]], [DEEP[1], DEEP[0], GOLD[2], CREAM[0], '#BBAC86'],
  [WOOD[2], WOOD[1], CREAM[2], DEEP[1], DEEP[0]], ['#BFD0A6', '#9FB586', CREAM[2], WOOD[1], WOOD[0]], [STONE[2], STONE[1], GOLD[1], DEEP[0], '#46675E'],
];
const wear = (r: Dice, more: Partial<Who> = {}): Who => who(r, pick(r, COATS), more);
const CAKE: Pal = { s: CRUST[3], T: CRUST[1], c: CRUST[2], C: CRUST[1], b: CRUST[0] };
const CUT: Pal = { ...CAKE, P: PASTE[1], y: YOLK[0], Y: YOLK[1] };
/* ---------------------------------------------------------------- Chang'e */
/** H h hair and its light · g G gold · s S skin · k l the eye and its light · b brow · c cheek · m lips, the flower on her brow · w W the white robe · j J e the jade dress, its shade, its light · r R coral silk · o O the osmanthus in her hair */
const SILK: Pal = {
  H: '#4A3E62', h: '#786A98', g: '#F2B632', G: '#FFE391', s: '#FFE4D2', S: '#F6C2A6', k: '#2E2536', l: '#7F6FA0', b: '#C39A9A', c: '#FDB2A6',
  m: '#D3505A', w: '#FFFFFF', W: '#D3E2E6', j: '#86D2B6', J: '#55AE93', e: '#C8F0E0', r: '#FF8D78', R: '#E0604F', o: '#FFC94A', O: '#FFF0B8',
};
/** The line around her; hair has none, or its loops would close. */
const SEAMS: Pal = Object.fromEntries(Object.entries({
  H: '', h: '', k: '', l: '', g: '#A96F12', G: '#A96F12', s: '#C98B70', S: '#C98B70', b: '#C98B70', c: '#C98B70', m: '#C98B70', w: '#8AA5AE',
  W: '#8AA5AE', j: '#3F8D77', J: '#3F8D77', e: '#5DA892', r: '#B94A3C', R: '#B94A3C', o: '#C98A1E', O: '#C98A1E',
})
  .map(([k, v]) => [SILK[k], v]));
const seam = (c: string): string => SEAMS[c] ?? line(c);
/** Two loops of hair with a pin between them, a sprig of osmanthus: 19 by 16, the brow at the end. */
const HAIR = ['.hHHHH.......HHHHh.', 'hHhhhHH.....HHhhhHh', 'HHh..HHH...HHH..hHH', 'HH....HH...HH....HH', 'HH....HH.g.HH....HH', 'HHH...HHgGgHH...HHH', '.HHH.HHHHgHHHH.HHH.', '..HHHHHHHHHHHHHHH..',
  '....HHHHhhhHHHH....', '...HHhhhhhhhhhHH...', '..HHhhHHHHHHHhhHoo.', '..HHHHHHHHHHHHHoOo.', '.HHHHHHHsssHHHHHoH.', '.HHHHHssmsmssHHHHH.', '.HHHHssssmssssHHHH.', '.HHHsssssssssssHHH.'];
type Eyes = 'open' | 'down' | 'shut' | 'glad' | 'wide';
type Mouth = 'smile' | 'laugh' | 'oh' | 'small';
const EYES: Record<Eyes, string[]> = {
  open: [
    'ssbbsssssbbss', 'skkkssssskkks', 'sswkssssswkss', 'sskkssssskkss',
  ], down: ['bbsssssssbbss', 'sssssssssssss', 'kkkssssskkkss', 'slkssssslksss'], shut: ['sbbsssssssbbs', 'sssssssssssss', 'sssssssssssss', 'skkkssssskkks'],
  glad: ['sssssssssssss', 'sskkssssskkss', 'sksskssskssks', 'sssssssssssss'], wide: ['bbbsssssssbbb', 'skkkssssskkks', 'skwkssssskwks', 'skkkssssskkks'],
};
const MOUTHS: Record<Mouth, string[]> = { smile: ['sssmsssmsss', 'sssmmmsss'], laugh: ['ssssmmmssss', 'ssssmssss'], oh: ['sssssmsssss', 'ssssmssss'], small: ['sssssssssss', 'ssssmssss'] };
/** On the edge of the terrace, her knees to the left, a foot over it: 29 by 19. */
const SITS = [
  '..........HHwwrSrwwHH........', '.........HHwwwwrwwwwHH.......', '.........wwwwwwrwwwwww.......', '........wwwwwWjjjWwwwww......', '.......wwwwwWjjejjWwwwww.....', '......wwwwwWwrrrrrwWwwwww....', '......wwwwWjjjrRrjJWwwwww....',
  '.....jwwwWjjejrjrjJJWwwww....', '....ejjwssjejjjrjrjJJWwwj....', '...ejjjjjjejjjjrjRjjJJjjj....', '..ejjjjejjjjjjjjjjjjJJJ......', '.ejjjjejjjjjjjjjjjJJJJ.......', '.ejjjejjjjjjJJJJJJJJ.........', 'ejjjejjjJJJ..................',
  'ejjjejjJJ....................', 'wjjjjjjJw....................', '.wwwwwwww....................', '...ss.ss.....................', '..rrr.rr.....................'];
/** The same without the sleeve on the right: it is in the air. */
const FREE: Record<number, string> = {
  3: '........wwwwwWjjjWww.........', 4: '.......wwwwwWjjejjWw.........', 5: '......wwwwwWwrrrrrwJ.........', 6: '......wwwwWjjjrRrjJJ.........',
  7: '.....jwwwWjjejrjrjJJJ........', 8: '....ejjwssjejjjrjrjJJJ.......', 9: '...ejjjjjjejjjjrjRjjJJJ......',
};
const AIR = [
  ['......ss..', '.....sss..', '....jjs...', '...wwwjj..', '..wwwwwwj.', '.wwwwwwwW.', 'wwwwwwwwW.', 'wwwwwwWW..', '.wwwWWW...', '..WWW.....'],
  ['........ss', '.......sss', '......jjs.', '....wwwjj.', '..wwwwwwj.', '.wwwwwwwW.', 'wwwwwwwWW.', 'wwwwwwWW..', '.wwwWWW...', '..WWW.....'],
];
/** A sleeve before her mouth. */
const COY = ['....wwww..', '..wwwwwww.', '.wwwwwwwww', 'jwwwwwwwwW', 'jjwwwwwWWW', '.jjwwWWW..', '...WWW....'];
type Mien = 'watch' | 'blink' | 'down' | 'downBlink' | 'oh' | 'laugh' | 'glad' | 'wave' | 'wave2' | 'coy' | 'coy2';
const MIENS: Record<Mien, [Eyes, Mouth, (0 | 1 | 2 | 3 | 4)?]> = {
  watch: ['open', 'smile'], blink: ['shut', 'smile'], down: ['down', 'smile'], downBlink: ['shut', 'small'], oh: ['wide', 'oh'],
  laugh: ['open', 'laugh'], glad: ['glad', 'laugh'], wave: ['glad', 'laugh', 1], wave2: ['glad', 'laugh', 2], coy: ['glad', 'laugh', 3],
  coy2: ['glad', 'laugh', 4],
};
const LADIES = Object.keys(MIENS) as Mien[];
/** All of her: 40 by 46. The middle of her head is column 18; she sits on row 38. */
const LADY = { w: 40, h: 46, mid: 18, seat: 38 };
function lady(k: Mien): Px {
  const [eyes, mouth, arm = 0] = MIENS[k], p = new Px(LADY.w, LADY.h),
    put = (rows: string[], x: number, y: number) => lay(p, new Px(LADY.w, LADY.h).sprite(rows, SILK, x, y).outline(seam), 0, 0);
  if (arm === 1 || arm === 2) put(AIR[arm - 1], 23, 21);
  put(SITS.map((q, i) => (arm === 1 || arm === 2 ? FREE[i] ?? q : q)), 3, 25);
  put([
    ...HAIR, ...EYES[eyes].map((q) => `.HH${q}HH.`), '.HHscccssssscccsHH.', `.HHH${MOUTHS[mouth][0]}HHH.`, `..HHH${MOUTHS[mouth][1]}HHH..`,
    '...HHHsssssssHHH...', '....HH..SSS..HH....',
  ], 9, 1);
  if (arm > 2) put(COY, 12, 22 + arm - 3);
  return p;
}
/** Silk along a curve; it turns as it goes and shows its other side. */
function silk(p: Px, n: number, turn: number, at: (t: number) => [number, number]): void {
  for (let i = 0; i <= n; i++) {
    const t = i / n, [x, y] = at(t), [X, Y] = at(t + 0.02), long = Math.hypot(X - x, Y - y) || 1, nx = (y - Y) / long, ny = (X - x) / long,
      face = Math.cos(t * 10 - turn), half = (0.4 + 0.8 * Math.abs(face)) * (t > 0.92 ? 0.5 : 1);
    for (let k = -half; k <= half; k += 0.4) p.set(Math.round(x + nx * k), Math.round(y + ny * k), face < 0 ? '#FFD2C6' : k > half - 0.8 ? SILK.R : SILK.r);
  }
}
/** Her sash, in the wind of nowhere: six drawings of 76 by 66; the middle of her head is column 38, the terrace breaks off at row 48. */
const SASHES = 6;
function sash(n: number): Px {
  const p = new Px(76, 66), ph = (n / SASHES) * Math.PI * 2;
  silk(p, 230, ph, (t) => { const a = Math.PI * (1.16 - t * 1.3), k = Math.sin(t * 11 - ph) * 1.2; return [38 + Math.cos(a) * (20 + k), 32 - Math.sin(a) * (26 + k)]; });
  silk(p, 120, ph + 2, (t) => [31 - Math.sin(t * 2.4) * 11 + Math.sin(t * 6 - ph) * 1.6 * t, 40 + t * 23]);
  silk(p, 120, ph, (t) => [48 + Math.sin(t * 2.6) * 8 + t * 4 + Math.sin(t * 6 - ph) * 1.8 * t, 40 + t * 20]);
  return p.outline('#D9685A');
}

/* ----------------------------------------------------------- the jade rabbit, the man at the tree */
const EARS = {
  up: [
    '.ww...ww.', '.wpw.wpw.', '.wpw.wpw.', '.wpw.wpw.', '..ww.ww..',
  ], flop: ['.........', '.ww......', '.wpw.www.', '.wpwwwpww', '..ww.w.ww'], high: ['ww.....ww', 'wpw...wpw', '.wpw.wpw.', '.wpw.wpw.', '..ww.ww..'],
} satisfies Record<string, string[]>;
const MUGS = {
  smile: [
    '..wwwww..', '.wwwwwww.', '.wkwwwkw.', '.wkwnwkw.', '.cwwwwwc.', '..wwwww..',
  ], shut: ['..wwwww..', '.wwwwwww.', '.wwwwwww.', '.LLwnwLL.', '.cwwwwwc.', '..wwwww..'], down: ['..wwwww..', '.wwwwwww.', '.wwwwwww.', '.kwwwkww.', '.kwnwkwc.', '..wwwww..'],
  shock: ['..wwwww..', '.wkwwwkw.', '.wkwwwkw.', '.wkwnwkw.', '.wwwkwww.', '..wwkww..'], laugh: ['..wwwww..', '.wwkwkww.', '.wkwwwkw.', '.wwwnwww.', '.cwkkkwc.', '..wwkww..'],
} satisfies Record<string, string[]>;
const FUR: Pal = { w: '#FFFFFF', W: '#D9E7E1', p: '#F6C3BA', n: '#D9857E', k: '#2E2536', L: '#8CA69D', c: '#FBC4BA', j: DEEP[1], J: DEEP[0], y: GOLD[1] };
/** White and round, a bell at its neck: 19 by 20; the middle is column 9 and the feet are on row 18. */
interface Hare { ears?: keyof typeof EARS; face?: keyof typeof MUGS; left?: Arm; right?: Arm; over?: (p: Px) => void }
function hare({ ears = 'up', face = 'smile', left = 'down', right = 'down', over }: Hare): Px {
  const p = new Px(19, 20).sprite(['...jjyjj...', '..wwwwwww..', '.wwwwwwwWW.', '.wwwwwwwWW.', '.wwwwwwwWW.', '..wwwwwWW..', '..www.wWW..'], FUR, 4, 12)
    .sprite(MUGS[face], FUR, 5, 6).sprite(EARS[ears], FUR, 5, 1);
  for (const [side, arm] of [[-1, left], [1, right]] as const) (ARMS[arm] as number[][]).forEach(([out, down]) => p.set(9 + side * out, 13 + down, side < 0 ? FUR.w : FUR.W));
  p.outline((c) => (c === DEEP[1] || c === GOLD[1] ? '' : '#7FA096')); over?.(p);
  return p;
}
/** Whoever cuts this tree sees the cut close. 26 by 21, his feet are on row 19; the tree is on his left. */
const CHOPS = ['up', 'hit', 'rest', 'look', 'shrug'] as const;
function feller(k: (typeof CHOPS)[number]): Px {
  const p = new Px(26, 21), his: Who = {
    e: '#4A3428', h: DEEP[1], H: DEEP[0], a: GOLD[1], s: SKINS[1], k: INK, c: '#F2A08E', j: CREAM[1], J: CREAM[0], t: GOLD[0], w: CREAM[2],
    p: DEEP[2], P: DEEP[1], b: WOOD[0], n: CREAM[2],
  };
  const axe = new Px(26, 21), steel: Pal = { a: '#F4F8F6', b: '#A9BFC0', h: WOOD[1] };
  if (k === 'up') axe.line(13, 7, 20, 2, WOOD[1])
    .sprite(['.bb', 'bba', 'bba', '.b.'], steel, 19, 0); else if (k === 'hit') axe.line(12, 13, 4, 13, WOOD[1])
      .sprite(['bbb', 'bbb', 'aaa'], steel, 2, 13); else axe.vline(6, 9, 11, WOOD[1]).sprite(['.bb.', 'abbb', 'abb.'], steel, 4, 8);
  if (k !== 'hit') lay(p, axe.outline(line), 0, 0);
  lay(p, person(his, {
    head: 'tie', body: 'robe', face: k === 'look' || k === 'shrug' ? 'smile' : 'left',
    left: k === 'up' ? 'up' : k === 'hit' ? 'fore' : k === 'shrug' ? 'wave' : 'fore',
    right: k === 'up' ? 'high' : k === 'shrug' ? 'wave' : k === 'hit' ? 'hold' : 'hip', line,
  }), 7, 3);
  if (k === 'hit') lay(p, axe.outline(line), 0, 0);
  return p;
}
/** The cut, deeper at every stroke, and closing. 9 by 9, the bark's edge is column 6. */
const cuts = (): Px[] => [0, 1, 2, 3, 4, 5].map((n) => {
  const p = new Px(9, 9), deep = [0, 2, 3, 4, 2, 0][n]; for (let y = -1; y <= 1; y++) for (let x = 0; x < deep - Math.abs(y); x++) p.set(6 - x, 4 + y, y < 0 ? '#E9D5A4' : '#FFF3CF');
  if (n > 0 && n < 4) p.set(8, 2 - (n % 2), '#E9D5A4').set(7, 7 - (n % 2), '#FFF3CF'); if (n > 3) p.sprite(SPRIG[n % 2], { g: GOLD[1], G: GOLD[4] }, n === 4 ? 4 : 3, 3);
  return p;
});
function woodcutter(C: number, dur: number): Part[] {
  const his: Beat[] = [], cut: Beat[] = [], end = dur * 1000, times = 4, y = FLOOR + 8;
  for (let i = 0; i < times; i++) {
    let t = (end / times) * i; const go = (k: (typeof CHOPS)[number], ms: number) => { his.push([t, C + 31, y - 19, CHOPS.indexOf(k)]); t += ms; },
      bark = (n: number, at = t) => cut.push([at, C + 27, y - 10, n]);
    for (let n = 1; n < 4; n++) { go('up', 620); bark(n); go('hit', 380); }
    go('rest', 700); bark(4); bark(5, t + 300); bark(0, t + 700); go('look', 1100); go('shrug', 700); go('rest', 500);
  }
  return [act(cuts(), inOrder(cut), dur), act(CHOPS.map(feller), inOrder(his), dur)];
}

/* ------------------------------------------------------------- Clawd's round */
const CLAY = '#D77757', LID = '#9C4A32', EYE = '#141414';
const withOn = (p: Pose, draw: (q: Px) => void): Px => { const q = pose(p); draw(q); return q; };
const sweat = (q: Px, n: number) => { q.set(MID - 8, 11 + n, DEEP[2]).set(MID - 9, 10 + n, DEEP[3]).set(MID + 7, 7 + n, DEEP[2]); };
/** As the mould leaves it: a round cake with a flower on it, and eyes. */
function cake(look: -1 | 0 | 1, how: 'open' | 'shut' | 'wide' | 'bitten' = 'open', legs = true): Px {
  const p = new Px(25, 21), cx = MID + 0.5, cy = 11.5;
  for (let k = 0; k < 12; k++) { const a = ((k + 0.5) / 12) * Math.PI * 2; p.disc(cx + Math.cos(a) * 6, cy + Math.sin(a) * 6, 1.8, CLAY); }
  p.disc(cx, cy, 6.8, CLAY);
  for (const [x, y] of [
    [-2, -5], [-1, -5], [0, -5], [1, -5], [2, -5], [-3, -4], [3, -4], [-4, -3], [4, -3], [-5, -2], [-5, -1], [-5, 0], [-5, 1], [-5, 2],
  ]) p.set(MID + x, 11 + y, '#F0B49B'); // the ring, lit on one side
  for (const [x, y] of [[-2, 5], [-1, 5], [0, 5], [1, 5], [2, 5], [-3, 4], [3, 4], [-4, 3], [4, 3], [5, -2], [5, -1], [5, 0], [5, 1], [5, 2]]) p.set(MID + x, 11 + y, '#B2573B');
  for (const [x, y] of [[0, -3], [-1, -2], [1, -2], [0, 3], [-1, 2], [1, 2], [-3, 2], [3, 2]]) p.set(MID + x, 11 + y, '#B2573B'); p.set(MID, 9, '#F0B49B').set(MID, 13, '#F0B49B');
  for (const x of [-3, 3]) { if (how === 'shut') p.set(MID + x, 11, LID).set(MID + x - 1, 11, LID); else p.vline(MID + x + look, how === 'wide' ? 9 : 10, how === 'wide' ? 4 : 2, EYE); }
  if (how === 'wide') for (const x of [-3, 3]) p.vline(MID + x + look + 1, 9, 4, EYE).set(MID + x + look + 1, 9, '#FFFFFF');
  if (how === 'bitten') for (const [x, y, k] of [[17.5, 8.5, 2.6], [17.5, 12, 2.4]]) for (let j = 0; j < 21; j++) for (let i = 0; i < 25; i++) if (Math.hypot(i + 0.5 - x, j + 0.5 - y) < k) p.d[j * 25 + i] = null;
  if (legs) for (const x of [-4, -2, 2, 4]) p.vline(MID + x, 18, 3, CLAY);
  const was = [...p.d]; p.outline('#FFFFFFd9'); for (let i = 25 * 19; i < p.d.length; i++) p.d[i] = was[i];
  return p;
}
/** Out of shape, on the way back to a crab. */
function blob(rx: number, ry: number): Px {
  const p = new Px(25, 21);
  p.ellipse(MID + 0.5, 21 - ry, rx, ry, CLAY);
  for (const x of [-3, 3]) p.vline(MID + x, Math.round(20 - ry), 2, EYE);
  p.outline('#FFFFFFd9');
  return p;
}
/** The pestle, thick at both ends: standing, and turning in the air. Its middle is (9, 9) of 19 by 19. */
const pestle = (turn: number): Px => {
  const p = new Px(19, 19), a = (turn * Math.PI) / 4, [c, s] = [Math.cos(a), Math.sin(a)];
  for (let y = 0; y < 19; y++) for (let x = 0; x < 19; x++) {
    const u = (y - 9) * c - (x - 9) * s, v = (x - 9) * c + (y - 9) * s, far = Math.abs(u);
    if (far < 7.6 && Math.abs(v) < (far > 7 ? 1.4 : far > 2.8 ? 2.3 : 1.2)) p.set(x, y, far > 2.8 && far < 3.8 ? WOOD[1] : v < -0.5 ? WOOD[3] : v > 1 ? WOOD[1] : WOOD[2]);
  }
  return p.outline(line);
};
const crumbs = (n: number): Px => {
  const p = new Px(27, 22), r = rng(5);
  if (n) for (let i = 0; i < 11; i++) {
    const a = r() * Math.PI, d = (3 + r() * 5) * n * 0.62;
    p.rect(13 + Math.cos(a) * d * 1.3, 14 - Math.sin(a) * d + n * n * 0.8, n < 3 && i % 3 === 0 ? 2 : 1, 1, pick(r, [CRUST[1], CRUST[2], CRUST[3]]));
  }
  return p;
};
/** Of green jade: its rim is on the row `RIM`. */
function mortar(px: Px, cx: number): void {
  const p = new Px(px.w, px.h).sprite([
    'aabbbbbbbbbbbbccd', 'abbbbbbbbbbbbbccd', '.abbbbbbbbbbbccd.', '..abbbbbbbbbccd..', '...abbbbbbbccd...', '....abbbbbccd....', '....abbbbbccd....',
    '...abbbbbbbccd...', '..aabbbbbbbbccd..',
  ], { a: DEEP[3], b: DEEP[2], c: '#6C9187', d: DEEP[1] }, cx - 8, RIM); p.hline(cx - 8, RIM, 17, DEEP[3]); lay(px, p.outline(line), 0, 0);
}
/** What sticks out from under the pestle. */
const caught = (n: number): Px => {
  const p = new Px(25, 21);
  for (const s of [-1, 1]) p.set(MID + s * 8, 19 - n, CLAY).set(MID + s * 9, 18 - n, CLAY).set(MID + s * 9, 17 - n, CLAY);
  return p.outline('#FFFFFFd9');
};
/** The dough over the rim: at rest, hit on one side or the other, plump. 19 by 9, the rim is on its last row. */
const lumps = (): Px[] => [0, 1, 2, 3].map((n) => {
  const p = new Px(19, 11), c = (x: number, y: number) => (y < 6 && x < 10 ? CREAM[2] : y > 8 ? CREAM[0] : CREAM[1]);
  if (n === 1 || n === 2) { const s = n === 1 ? -1 : 1; p.ellipse(9.5 + s * 3, 8, 4.6, 5, c).ellipse(9.5 - s * 3, 9.6, 5.4, 2.4, c); } else p.ellipse(9.5, 9, 7.6, n === 3 ? 5.4 : 4.2, c);
  p.outline(line); for (let x = 0; x < 19; x++) p.d[10 * 19 + x] = null;
  return p;
});
/** The little cloud that goes between there and here: 27 by 11, whoever rides it stands on row 2. */
function ferry(n: number): Px {
  const p = new Px(27, 11); if (n === 2) return p;
  curls(p, 13, 6, n ? [[-7, 1, 3.4, -1], [0, -1, 4.6, 1], [7, 0, 4, -1]] : [[-7, 0, 4, -1], [0, -1, 4.6, 1], [7, 1, 3.4, -1]], 3); return p;
}
const WHOLE = ['..sTsTs..', '.TssTsTs.', 'cCcCcCcCc', 'bcCcCcCcb', '.bbbbbbb.'], HALF_CAKE = ['.sTsTs.', 'TssTsTs', 'cPyyPPc', 'cPyYyPc', '.bPyPb.'];
const WHOLE_ITEM = grip(WHOLE, CAKE, [4, 4], line(CRUST[2])), HALF_ITEM = grip(HALF_CAKE, CUT, [3, 4], line(CRUST[2]));

/** The child: 17 by 20, the middle is column 8, the feet are on row 18. */
type Child = 'up' | 'point' | 'wave' | 'wave2' | 'jump' | 'hold' | 'munch' | 'gaze';
const CHILD: Child[] = ['up', 'point', 'wave', 'wave2', 'jump', 'hold', 'munch', 'gaze'];
function child(pal: Who, head: KidLook['head'], k: Child): Px {
  const p = new Px(17, 20), looks: Record<Child, Partial<KidLook>> = {
    up: { face: 'up' }, point: { face: 'up', right: 'high' }, wave: { face: 'laugh', right: 'wave' }, wave2: { face: 'laugh', right: 'up' },
    jump: { face: 'laugh', left: 'up', right: 'up' }, hold: { face: 'laugh', left: 'hold', right: 'hold' },
    munch: { face: 'smile', left: 'hold', right: 'hold' }, gaze: { face: 'up', left: 'hold', right: 'hold' },
  };
  lay(p, kid(pal, { head, body: 'robe', line, ...looks[k] }), 2, 5);
  if (k === 'hold' || k === 'gaze') p.sprite(HALF_CAKE.slice(1), CUT, 5, 14); if (k === 'munch') p.sprite(['.sTs.', 'cPyPc', '.bPb.'], CUT, 6, 12);
  return p;
}

/** How long the round is, when those who can only wave do so, which side of the hill the child is on. */
interface Clock { dur: number; hello: number[]; parts: Part[]; front: Part[] }
/**
 * The round, in dx from the middle of the moon. In turn with the jade rabbit, faster and faster; a look at the dough, from
 * too near, while the rabbit has its eyes shut. The next cake is a real one, and goes down on a cloud to the child who has
 * been pointing. They share it. Those above and those below wave.
 */
const LADY_X = 15, HARE_X = -37, WELL = -24, CRAB_X = -10, FEET = EDGE - 1, RIM = 78;
function round(C: number, r: Dice, sd: 1 | -1): Clock {
  const see = (q: Px) => { for (const x of [7, 13]) q.set(x, 16, CLAY).set(x, 14, EYE); }, under = (q: Px) => { for (const x of [7, 13]) q.set(x, 15, CLAY).set(x, 17, EYE); };
  const s = script({
    still: {}, blink: { shut: true }, left: { look: -1 }, right: { look: 1 }, l0: { look: -1, legs: 'a' }, l1: { look: -1, legs: 'b' }, r0: { look: 1, legs: 'a' }, r1: { look: 1, legs: 'b' },
    lift: { look: -1, left: 'up', right: 'up' }, hit: { look: -1, left: 'fore', right: 'fore' }, liftS: withOn({ look: -1, left: 'up', right: 'up' }, (q) => sweat(q, 0)), hitS: withOn({ look: -1, left: 'fore', right: 'fore' }, (q) => sweat(q, 1)),
    peer: withOn({ left: 'fore' }, under), peer2: withOn({ legs: 'folded', left: 'fore' }, () => {}), hop: { legs: 'air', left: 'out', right: 'out' },
    under: caught(0), under2: caught(1), flat: blob(8, 2.6), cake0: cake(0, 'shut', false), cakeO: cake(0), cakeB: cake(0, 'shut'), cakeL: cake(-1), cakeR: cake(1), cakeW: cake(1, 'wide'), wide: blob(7.4, 3.4), tall: blob(4.4, 7.4), glad: { shut: true, left: 'out', right: 'out' }, pat: { look: -1, right: 'over' },
    reach: { look: -1, left: 'up', right: 'up' }, have: { right: 'up', item: WHOLE_ITEM }, haveS: { shut: true, right: 'up', item: WHOLE_ITEM }, haveL: { look: -1, right: 'up', item: WHOLE_ITEM }, haveD: withOn({ right: 'up', item: WHOLE_ITEM }, under), haveU: withOn({ left: 'out', right: 'up', item: WHOLE_ITEM }, see), haveW: withOn({ left: 'up', right: 'up', item: WHOLE_ITEM }, see), haveJ: { legs: 'air', right: 'up', item: WHOLE_ITEM },
    half: { right: 'up', item: HALF_ITEM }, moon: withOn({ right: 'up', item: HALF_ITEM }, see), munch0: withOn({ shut: true }, (q) => { q.sprite(['sTsT', 'cPyc'], CUT, 8, 18); }), munch1: withOn({ shut: true, legs: 'folded' }, (q) => { q.sprite(['TsT'], CUT, 9, 19); }),
    wave: withOn({ right: 'up' }, see), wave2: withOn({ right: 'out' }, see), bye: withOn({ left: 'up' }, under), bye2: withOn({ left: 'out' }, under), up: withOn({}, see), low: { legs: 'folded' },
  });
  type Name = Parameters<typeof s.put>[0];
  let x = CRAB_X, y = FEET; const now = s.now, put = (n: Name, ms: number) => s.put(n, ms, C + x, y), beats = () => [] as Beat[];
  const hers = beats(), mine = beats(), his = beats(), well = beats(), gift = beats(), boat = beats(), kidB = beats(), bits = beats();
  const at = (list: Beat[], w: number, foot: number, t: number, dx: number, row: number, n: number) => list.push([t, C + Math.round(dx) - (w >> 1), Math.round(row) - foot, n]);

  /* the jade rabbit */
  type Hers = 'lift' | 'hit' | 'liftS' | 'hitS' | 'wipe' | 'rest' | 'shock' | 'laugh' | 'laugh2' | 'serve' | 'throw' | 'gaze' | 'blink' | 'wave' | 'wave2' | 'knead' | 'knead2';
  const LOOKS: Record<Hers, Hare> = {
    lift: { right: 'high', left: 'hold' }, hit: { right: 'fore', left: 'hold' }, liftS: { right: 'high', left: 'hold', face: 'shut' }, hitS: { right: 'fore', left: 'hold', face: 'shut', ears: 'flop' }, wipe: { left: 'up', face: 'shut' }, rest: {}, shock: { ears: 'high', face: 'shock', left: 'out', right: 'out' }, laugh: { face: 'laugh', left: 'up', right: 'up' }, laugh2: { face: 'laugh', left: 'hold', right: 'hold', ears: 'flop' },
    serve: {
      left: 'high', right: 'high', over: (q) => q.sprite(WHOLE, CAKE, 5, 0),
    }, throw: { left: 'up', right: 'reach' }, gaze: { face: 'down' }, blink: { face: 'shut' }, wave: { face: 'laugh', left: 'wave' }, wave2: { face: 'laugh', left: 'up', ears: 'flop' }, knead: { face: 'down', right: 'fore' }, knead2: { face: 'down', right: 'reach', ears: 'flop' },
  };
  const NAMES = Object.keys(LOOKS) as Hers[], she = (t: number, k: Hers, low = 0) => at(hers, 19, 18, t, HARE_X, FEET + low, NAMES.indexOf(k));
  const rod = (list: Beat[], t: number, dx: number, mid: number, turn = 0) => at(list, 19, 9, t, dx, mid, turn),
    dough = (t: number, n: number) => at(well, 19, 10, t, WELL, RIM, n),
    burst = (t: number, dx: number, row: number) => [1, 2, 3, 4, 0].forEach((n, i) => at(bits, 27, 14, t + i * 80, dx, row, n));
  const MY = WELL + 5, HER = WELL - 6, shows = (t: number, k: Child, up = 0) => at(kidB, 17, 18, t, sd * 3, top - up, CHILD.indexOf(k)),
    sails = (t: number, dx: number, row: number, n = 0) => at(boat, 27, 2, t, dx, row, n);
  const strike = (mineDown: boolean, t: number, hot: boolean) => {
    rod(mine, t, MY, mineDown ? 70 : 64);
    rod(his, t, HER, mineDown ? 64 : 70);
    dough(t, mineDown ? 2 : 1);
    she(t, mineDown ? (hot ? 'liftS' : 'lift') : hot ? 'hitS' : 'hit', mineDown ? 0 : 1);
  };

  // ---- in turn, faster, too fast
  at(gift, 11, 6, 0, HARE_X, FEET - 20, 0); at(bits, 27, 14, 0, 0, 60, 0); shows(0, 'up');
  for (const [n, ms, hot] of [[3, 290, 0], [3, 200, 0], [5, 120, 1]] as const) for (let i = 0; i < n; i++) {
    strike(true, now(), hot > 0);
    put(hot ? 'hitS' : 'hit', ms);
    strike(false, now(), hot > 0);
    put(hot ? 'liftS' : 'lift', ms);
  }
  // ---- is it done? The rabbit has its eyes shut
  let hum = now(); const hums = (till: number) => {
    for (; hum + 500 <= till; hum += 560) { rod(his, hum, HER, 64); she(hum, 'liftS'); rod(his, hum + 300, HER, 70); she(hum + 300, 'hitS', 1); dough(hum + 300, 1); dough(hum + 420, 3); }
  };
  rod(mine, now(), -8, 70); dough(now(), 3); put('still', 220); put('left', 420);
  for (; x > -14;) { x--; put(x % 2 ? 'l0' : 'l1', 90); } put('low', 160);
  for (const [dx, row] of [
    [-15, 84], [-16, 81], [-17, 78], [-18, 76], [-19, 75], [-20, 75], [-21, 76], [-22, 77],
  ]) { x = dx; y = row; put('hop', 44); } x = -23; y = RIM - 1; put('low', 150); put('peer', 520); put('peer2', 160); put('peer', 300); hums(now() - 200);
  const bonk = now(); she(hum, 'liftS'); rod(his, hum, HER, 62); rod(his, bonk - 110, WELL - 3, 58); rod(his, bonk - 50, WELL, 62); rod(his, bonk, WELL, 68); she(bonk - 110, 'liftS', -1); she(bonk, 'hitS', 2); dough(bonk, 0); burst(bonk, WELL, 72); put('under', 420);
  she(now(), 'shock'); put('under2', 240); put('under', 240); rod(his, now(), WELL - 1, 62); rod(his, now() + 90, WELL - 4, 58); rod(his, now() + 200, -45, 78); put('flat', 460); burst(now(), WELL, 74); dough(now(), 0);
  for (const k of [2, 4, 5, 5, 4, 2, 0]) { y = RIM - 1 - k; put('cake0', 50); } put('cake0', 340); put('cakeO', 520); put('cakeB', 130); put('cakeL', 480); const pretty = now(); for (let i = 0; i < 6; i++) she(pretty - 260 + i * 240, i % 2 ? 'laugh2' : 'laugh', i % 2); put('cakeO', 260); put('cakeR', 420); put('cakeB', 130); put('cakeO', 200);
  put('wide', 100); put('tall', 90);
  for (const [dx, row] of [
    [-22, 74], [-21, 71], [-20, 69], [-19, 68], [-18, 68], [-17, 69], [-16, 71], [-15, 74], [-14, 77], [-13, 80], [-12, 83], [-11, 86],
  ]) { x = dx; y = row; put('hop', 44); } x = CRAB_X; y = FEET; const popped = now(); put('low', 150); put('pat', 300); put('left', 160); put('pat', 260); put('glad', 260); put('left', 200);
  // ---- here is a real one, and somebody down there has been pointing all evening
  she(popped + 380, 'rest'); she(popped + 700, 'serve'); put('left', Math.max(60, popped + 1250 - now())); she(now(), 'throw');
  for (let i = 0; i <= 11; i++) {
    const q = i / 11;
    at(gift, 11, 6, now(), HARE_X + (CRAB_X + 5 - HARE_X) * q, FEET - 18 - Math.sin(q * Math.PI) * 9 + q * 4, i < 11 ? 1 : 0);
    put('reach', 46);
  }
  she(now() + 200, 'rest'); shows(now() - 600, 'point'); put('have', 340); put('haveS', 240); put('haveD', 560);
  // ---- down
  const LAND = -sd * 13, HOME = -sd * 5, wait0 = now(); sails(0, HOME, 101); [98, 95, 93, 91, 89, 88, 87].forEach((row, i) => sails(wait0 - 420 + i * 60, HOME + ((CRAB_X - HOME) * (i + 1)) / 7, row, i % 2)); for (const k of [2, 4, 4, 2]) { y = FEET - k; put('haveJ', 46); } y = FEET; put('have', 200); const down = now(), N = top - FEET, X0 = x;
  for (let i = 1; i <= N; i++) {
    x = Math.round(X0 + ((LAND - X0) * i) / N);
    y = FEET + i;
    sails(now(), x, y, Math.floor(i / 5) % 2);
    const k = i % 38;
    put(k > 7 && k < 19 ? (k % 4 < 2 ? 'haveU' : 'haveW') : 'haveD', i < 4 || i > N - 4 ? 130 : 92);
  }
  const land = now(); for (let i = 0; i < 5; i++) {
    shows(land - 1900 + i * 300, 'jump', i % 2 ? 3 : 0);
    shows(land - 1900 + i * 300 + 150, i % 2 ? 'wave' : 'jump');
  } shows(land - 300, 'wave');
  [[1, 121], [3, 117], [5, 113], [7, 110], [9, 107], [10, 105]].forEach(([d, row], i) => sails(land + 260 + i * 90, LAND + sd * d, row, i % 2));
  put('have', 420); put(sd > 0 ? 'have' : 'haveL', 360);
  burst(now(), (LAND + sd * 3) / 2 + sd * 2, top - 12); shows(now(), 'hold'); put('half', 520); shows(now() - 100, 'munch'); put('munch0', 170); for (let i = 0; i < 4; i++) {
    shows(now(), 'munch', 0);
    put('munch1', 140);
    put('munch0', 150);
  }
  // ---- how far it is, and how near
  const up = now(); shows(up - 120, 'gaze'); put('moon', 1700); shows(up + 1500, 'munch'); put('munch0', 160); for (let i = 0; i < 2; i++) { put('munch1', 140); put('munch0', 140); } put('up', 380);
  const waves = now(); for (let i = 0; i < 4; i++) { shows(now(), 'wave'); put('wave', 230); shows(now(), 'wave2'); put('wave2', 230); } shows(now(), 'up'); put('up', 500);
  // ---- and home
  const lift0 = now(); [[8, 107], [6, 111], [4, 116], [2, 121], [0, 125]].forEach(([d, row], i) => sails(lift0 - 420 + i * 84, LAND + sd * d, row, i % 2)); put('low', 140); for (const k of [2, 4, 4, 2]) { y = top - k; put('hop', 46); } y = top; put('still', 160); const rise = now();
  shows(rise, 'wave'); shows(rise + 260, 'wave2'); shows(rise + 520, 'wave'); shows(rise + 780, 'wave2'); shows(rise + 1040, 'wave'); shows(rise + 1300, 'up');
  for (let i = 1; i <= N; i++) {
    x = Math.round(LAND + ((CRAB_X - LAND) * i) / N);
    y = top - i;
    sails(now(), x, y, Math.floor(i / 5) % 2);
    put(i < 16 ? (i % 6 < 3 ? 'bye' : 'bye2') : i % 13 === 0 ? 'blink' : 'up', i < 4 || i > N - 4 ? 110 : 78);
  }
  const back = now(); for (const k of [2, 3, 2]) { y = FEET - k; put('hop', 46); } y = FEET; [88, 90, 92, 95, 98, 101].forEach((row, i) => sails(back + 120 + i * 90, CRAB_X + ((HOME - CRAB_X) * (i + 1)) / 6, row, i % 2));
  put('still', 260); put('left', 260); rod(mine, now(), MY + 4, 72); put('reach', 180); rod(mine, now(), MY, 64); she(now(), 'lift'); rod(his, now(), HER, 64); put('lift', 420);
  // the rabbit in between: it kneads, it wipes its brow, it looks where they have gone
  for (let t = down + 500, i = 0; t < land + 200; t += 360, i++) she(t, i % 2 ? 'knead2' : 'knead', i % 2); she(land + 300, 'wipe'); she(land + 700, 'wipe', 1); she(land + 1000, 'gaze'); she(land + 2400, 'blink'); she(land + 2530, 'gaze'); for (let i = 0; i < 6; i++) she(waves + 300 + i * 230, i % 2 ? 'wave2' : 'wave', 0); she(waves + 1800, 'gaze'); for (let t = rise + 400, i = 0; t < back - 300; t += 380, i++) she(t, i % 2 ? 'knead2' : 'knead', i % 2); she(back - 200, 'rest');

  const crab = s.part(), dur = crab.dur, end = dur * 1000, keep = (l: Beat[]) => inOrder(l.filter((b) => b[0] >= 0 && b[0] < end));
  // ---- Chang'e
  const says: [number, Mien][] = [
    [0, 'watch'], [bonk + 80, 'oh'], [pretty - 200, 'coy'], [popped + 300, 'laugh'], [popped + 1200, 'watch'], [wait0, 'down'], [land + 900, 'watch'],
    [up + 300, 'down'], [waves - 200, 'laugh'], [waves + 400 + 8 * 230, 'glad'], [rise + 700, 'down'], [back - 300, 'laugh'], [back + 700, 'watch'],
  ];
  for (let i = 0; i < 5; i++) says.push([pretty + i * 200, i % 2 ? 'coy' : 'coy2']); for (let i = 0; i < 8; i++) says.push([waves + 400 + i * 230, i % 2 ? 'wave2' : 'wave']); for (let i = 0; i < 6; i++) says.push([down + 900 + i * 230, i % 2 ? 'wave2' : 'wave']); says.push([down + 900 + 6 * 230, 'down']);
  for (const b of [
    1300, 3900, popped + 1700, land + 1500, up + 1200, back + 1300, down + 3000, rise + 2200,
  ]) {
    const was = says.filter((q) => q[0] <= b).sort((p, q) => q[0] - p[0])[0][1];
    if (was === 'watch') says.push([b, 'blink'], [b + 130, 'watch']); else if (was === 'down') says.push([b, 'downBlink'], [b + 130, 'down']);
  }
  const kidPal = wear(r), head = pick(r, ['buns', 'tuft', 'tails'] as const);
  return { dur, hello: [down + 1100, waves], parts: [
    act(LADIES.map(lady), keep(says.map(([t, k]): Beat => [t, C + LADY_X - LADY.mid, EDGE - LADY.seat, LADIES.indexOf(k)])), dur),
    act(NAMES.map((k) => hare(LOOKS[k])), keep(hers), dur), act([pestle(0)], keep(his), dur), act([pestle(0)], keep(mine), dur), act(lumps(), keep(well), dur),
  ], front: [
    act(CHILD.map((k) => child(kidPal, head, k)), keep(kidB), dur), crab, act([0, 1].map(ferry), keep(boat), dur),
    act([new Px(11, 7), inked(WHOLE, CAKE)], keep(gift), dur), act([0, 1, 2, 3, 4].map(crumbs), keep(bits), dur),
  ] };
}
/** What the day tastes of: one cake stands on its edge, a flower pressed into it, half of another lies before it with the yolk like a second moon. 32 by 28. */
function greatCake(flip: boolean): Px {
  const p = new Px(32, 28), cx = 17, cy = 12, R0 = 10;
  const flower = (u: number, v: number): string => {
    const d = Math.hypot(u, v), sector = Math.PI / 3, phi = Math.abs(((Math.atan2(v, u) + Math.PI * 2 + sector / 2) % sector) - sector / 2),
      petal = d > 0.2 && d < 0.7 ? 0.44 * Math.sin((Math.PI * (d - 0.2)) / 0.5) ** 0.7 : 0;
    return Math.abs(d - 0.84) < 0.06
      ? HONEY[u + v < -0.1 ? 1 : 0]
      : d > 0.78 ? HONEY[u + v < 0 ? 4 : 2] : d < 0.14 ? HONEY[4] : petal && phi < petal - 0.1 ? HONEY[4] : petal && phi < petal + 0.1 ? HONEY[1] : HONEY[2];
  };
  for (let k = 3; k >= 0; k--) for (let y = -12; y <= 12; y++) for (let x = -12; x <= 12; x++) {
    const rib = Math.abs(Math.cos(Math.atan2(y, x) * 6)), e = R0 + 1.1 * rib, d = Math.hypot(x, y);
    if (d <= e) p.set(cx + x + k, cy + y + (k >> 1), k ? HONEY[rib < 0.35 ? 0 : 1] : d > e - 1.1 ? HONEY[x + y < 0 ? 4 : 1] : flower(x / R0, y / R0));
  }
  const all = turned(p.outline(line), flip), half = new Px(32, 28), x0 = flip ? 14 : 1; // it is lit from the same side whichever way it stands
  for (let y = 0; y < 10; y++) for (let x = 0; x < 17; x++) {
    if (y < 2 && Math.abs(x - 8) > 6 + y) continue;
    half.set(x0 + x, 17 + y, y < 2 ? HONEY[4 - y] : y === 2 ? HONEY[1] : y > 7 || x < 2 || x > 14 ? HONEY[y > 8 ? 0 : 1] : PASTE[(x * 5 + y * 3) % 11 ? 1 : 0]);
  }
  half.disc(x0 + 8.5, 22.5, 3.2, '#D97F1F').disc(x0 + 8.5, 22.5, 2.7, '#F79A2B').disc(x0 + 8, 22, 1.6, '#FFC862').set(x0 + 7, 21, '#FFF0C4'); lay(all, half.outline(line), 0, 0);
  return all;
}
/* --------------------------------------------------------- the hill, and those who look up */
interface Layers { back: Px; front: Px; near: Px }
interface Scene { l: Layers; parts: Part[]; r: Dice; clock: Clock }
const moves = (s: Pick<Scene, 'parts' | 'r'>, type: 'bob' | 'hop' | 'sway' | 'pace', px: Px, x: number, y: number, dur: number, amp?: number): void => {
  s.parts.push({ type, px, x: Math.round(x), y: Math.round(y), dur: T(dur + s.r() * dur * 0.4), delay: T(-s.r() * 4), ...(amp ? { amp } : {}) });
};
/** `one drawing`, put into a scene that may be seen from the other side. */
const mirror = (x0: number, wide: number, flip: boolean) => (p: Px, dx: number): [Px, number] => [turned(p, flip), flip ? x0 + wide - dx - p.w : x0 + dx];
/** Three drawings: the first most of the time, the other two in turn whenever those above and below wave. */
const greets = (s: Scene, list: Px[], x: number, y: number): void => {
  const beats: Beat[] = [[0, x, y, 0]]; for (const at of s.clock.hello) { for (let i = 0; i < 7; i++) beats.push([at + i * 230, x, y, 1 + (i % 2)]); beats.push([at + 7 * 230, x, y, 0]); }
  s.parts.push(act(list, inOrder(beats), s.clock.dur));
};
function hill(px: Px, r: Dice, C: number): void {
  const nz = noise2(Math.floor(r() * 1e6));
  for (let x = 0; x < px.w; x++) for (let y = G; y < H; y++) { // grass by moonlight: honey under the moon, jade away from it
    const d = Math.hypot((x - C) / 70, (y - G) / 13), grit = BAYER[(x & 3) + (y & 3) * 4] - 0.5, fold = (y - G) / 4.4 + (nz(x / 34, 2) - 0.5) * 1.6 + grit * 0.6;
    px.set(x, y, d + grit * 0.3 < 0.96 && fold < 1.9 ? (y === G ? '#FFF6D2' : '#F3EDC2') : y === G ? LAWN[4] : LAWN[clampI(3.7 - fold, 1, 4)]);
  }
  for (let x = r() * 4; x < px.w; x += 3 + r() * 6) {
    const y = G + 2 + Math.floor(r() * 9), c = px.get(Math.round(x), y);
    if (!c) continue;
    const k = LAWN.indexOf(c), dark = k < 0 ? LAWN[3] : LAWN[Math.max(0, k - 1)];
    px.set(x, y, dark).set(x + 1, y - 1, dark).set(x - 1, y - 1, dark);
  }
  for (let x = 0; x < px.w; x++) if (r() < 0.26) px.vline(x, G - 1 - Math.floor(r() * 1.6), 2, LAWN[r() < 0.5 ? 2 : 3]);
}

/** Hou Yi, who shot down nine suns and has had to look up ever since: the bow stays on his back, the plate is for her. 24 by 26, his feet are on row 24, he looks to the left. */
const YI: Pal = {
  ...SILK, H: '#6B5449', h: '#8A7163', s: '#F3C79F', S: '#D9A277', c: '#EBA285', j: DEEP[2], J: DEEP[1], w: CREAM[2], F: CRUST[3], f: CRUST[2],
  p: CREAM[1], b: WOOD[0], g: GOLD[1], G: GOLD[2],
};
const ARCHER = [
  '.....HHH........', '....HHHHg.......', '.....GHH........', '...HHHHHHH......', '..HHHHHHHHH.....', '..HssssHHHH.....', '..kssksHHHH.....',
  '..kssksHHH......', '.ssssssSHH......', '..scssSSH.......', '...HHHSS........', '...HFwwSF.......', '..FFFjwjFFJ.....', '.jfFFFjwjFFJ....',
  '.jjfFFjjwjfJ....', '.jj.fjjjjwjJ....', '.jj.gggGggg.....', '....jjjjjjjJ....', '...jjjjjJjjJJ...', '...jjjjjJjjJJ...', '....ppp.ppp.....',
  '....ppp.ppp.....', '....bbb.bbb.....', '...bbbb.bbb.....',
];
/** The arm that holds up the plate with a cake on it, and the one he waves with. */
function archer(s: Scene, x: number, sd: 1 | -1): void {
  const list = [0, 1, 2].map((n) => {
    const q = new Px(28, 30), put = (rows: string[], pal: Pal, X: number, Y: number) => lay(q, new Px(28, 30).sprite(rows, pal, X, Y).outline(seam), 0, 0);
    const bow = new Px(28, 30); for (let i = 0; i <= 22; i++) {
      const X = 18.4 + Math.sin((i / 22) * Math.PI) * 6;
      bow.set(X, 4 + i, i > 8 && i < 14 ? GOLD[1] : WOOD[1]).set(X + 1, 4 + i, i > 8 && i < 14 ? GOLD[2] : WOOD[2]);
    } lay(q, bow.outline(line).line(18, 4, 18, 26, CREAM[1]), 0, 0); // on his back, where it stays
    if (n) put(n === 1
      ? ['....ss', '...sss', '...jj.', '..jjj.', '.jjJ..', 'jjJ...', 'jJ....']
      : ['..ss..', '..ss..', '..jjj.', '..jjj.', '.jjJ..', 'jjJ...', 'jJ....'], YI, 17, 10); else put(['JJ', 'JJ', 'JJ', 'ss'], YI, 18, 18);
    put(ARCHER.map((t) => t.replace(/^\.j(?=[jf])/, '..')), YI, 6, 5);
    put(['...jj', '..jjj', 'sjjjJ', 'ssJJ.'], YI, 6, 18); put(['..sTsTs..', '.cCcCcCc.', '.bcCcCcb.', 'wwwwwwwww'], { ...CAKE, w: JADE[4] }, 1, 16);
    return turned(q, sd < 0);
  });
  greets(s, list, x - 14, top - 28);
}
/** One on somebody's shoulders, who can nearly touch it. 24 by 34, the feet are on row 32. */
function shoulders(s: Scene, x: number, sd: 1 | -1): void {
  const { r } = s, dad = wear(r), mine = wear(r, { e: dad.e, s: dad.s, c: dad.c }), head = pick(r, ['buns', 'tuft', 'tails'] as const);
  const list = [0, 1, 2].map((n) => {
    const q = new Px(24, 34), little = kid(mine, { head, body: 'tee', face: n ? 'laugh' : 'up', left: n === 2 ? 'high' : n ? 'wave' : 'reach', right: n ? 'up' : 'fore', line });
    lay(q, person(dad, { head: 'bare', body: 'shirt', face: n ? 'laugh' : 'left', left: 'up', right: 'up', line }), 4, 16); lay(q, little, 5, 7 - (n === 2 ? 1 : 0));
    for (const X of [7, 15]) q.rect(X, 19, 1, 4, mine.p).set(X, 23, mine.b); // knees on either side of a head
    return turned(q, sd < 0);
  });
  greets(s, list, x - 12, top - 32);
}
/** A person, by the left edge and the row of the feet. */
const adult = (on: Px, w: Who, look: Omit<Parameters<typeof person>[1], 'line'>, x: number, y: number) => lay(on, person(w, { ...look, line }), x, y - 16);
const TEENS = ['bare', 'bun', 'cap', 'knit', 'buns'] as const;
const old = (r: Dice) => wear(r, { e: GREY });
/** The table on the hill, and the stool that is always kept for somebody: 62 wide. */
function family(s: Scene, x0: number, flip: boolean): void {
  const { l, r } = s, W = 62, y = 30, p = new Px(W, 32), put = mirror(x0, W, flip), gran = old(r), son = wear(r);
  const g = [0, 1, 2].map((n) => turned(above(person(gran, {
    head: 'bun', body: 'robe', face: n ? 'laugh' : 'up', left: 'back', right: n === 2 ? 'up' : n ? 'wave' : 'back', line,
  }), 13), flip)), [, gx] = put(g[0], 4); greets(s, g, gx, top - 25);
  const [b, bx] = put(above(person(son, {
    head: pick(r, ['cap', 'bare', 'scarf'] as const), body: 'shirt', face: 'up', left: 'back', right: 'back', line,
  }), 13), 21); moves(s, 'bob', b, bx, top - 24, 3);
  p.rect(1, y - 10, 40, 3, WOOD[3]).hline(1, y - 8, 40, WOOD[2]).rect(4, y - 7, 3, 8, WOOD[1]).rect(35, y - 7, 3, 8, WOOD[1]).hline(7, y - 4, 28, WOOD[1]).outline(line);
  thing(p, ['..sTsTs..', '.bcCcCcb.', 'sTsTsTsTs', 'bcCcCcCcb'], CAKE, 5, y - 14); thing(p, ['..a...', '.gGg..', 'gGGggg', 'gGgggg', '.gggg.'], { a: LEAF[0], g: PEEL[1], G: PEEL[2] }, 18, y - 15); thing(p, ['.jj..', '.jjj.', 'jJjjj', 'jJjjj', '.jjj.'], { j: DEEP[2], J: '#FFFFFF' }, 28, y - 15); thing(p, ['jj', 'jJ'], { j: JADE[4], J: JADE[2] }, 36, y - 12);
  const stool = new Px(W, 32).rect(48, y - 6, 10, 2, WOOD[3]).hline(48, y - 5, 10, WOOD[2]).rect(49, y - 4, 2, 5, WOOD[1]).rect(55, y - 4, 2, 5, WOOD[1]).outline(line); lay(p, stool, 0, 0);
  const [d, at] = put(p, 0); lay(l.near, d, at, top - y);
}
/** To see her better: 40 wide. */
function telescope(s: Scene, x0: number, flip: boolean): void {
  const { l, r } = s, W = 40, y = 32, p = new Px(W, 34), put = mirror(x0, W, flip), c = wear(r);
  p.line(20, y - 13, 14, y, WOOD[1]).line(20, y - 13, 20, y, WOOD[0]).line(20, y - 13, 26, y, WOOD[1]).line(21, y - 13, 27, y, WOOD[0]);
  for (let i = -9; i <= 9; i++) {
    const X = 20 + i, Y = y - 14 - Math.round(i * 0.7), k = i > 5 ? 3 : i > -3 ? 2 : 1;
    p.rect(X, Y - k, 1, k * 2, i === 6 || i === -3 ? GOLD[1] : DEEP[1]).set(X, Y - k, i === 6 ? GOLD[2] : DEEP[3]).set(X, Y + k - 1, DEEP[0]);
  } p.outline(line);
  const [d, at] = put(p, 0); lay(l.front, d, at, top - y);
  const [q, qx] = put(flipped(kid(c, {
    head: pick(r, ['cap', 'bare', 'tails'] as const), body: 'tee', face: 'up', left: 'up', right: 'down', line,
  })), 1); moves(s, 'bob', q, qx, top - 13, 2.6);
}
/** Two in a boat, who have rowed out to where the moon lies in the water: 60 wide. */
function pond(s: Scene, x0: number, flip: boolean): void {
  const { l, r } = s, W = 60, put = mirror(x0, W, flip), b = new Px(44, 34), y = 27;
  adult(b, wear(r), {
    head: pick(r, TEENS), body: 'sit', face: 'up', left: 'back', right: 'hold',
  }, 4, y - 7); lay(b, flipped(person(wear(r), { head: pick(r, TEENS), body: 'sit', face: 'up', left: 'back', right: 'wave', line })), 19, y - 23);
  for (let x = 0; x < 38; x++) {
    const t = (x - 18.5) / 19, d = Math.round(6 * (1 - t * t) ** 0.5), rim = y - 6 - Math.round(4 * Math.abs(t) ** 3);
    for (let k = 0; k <= d + (y - 6 - rim); k++) b.set(1 + x, rim + k, k === 0 ? WOOD[3] : k < 3 ? WOOD[2] : x % 8 === 0 ? WOOD[0] : WOOD[1]);
  } b.outline(line);
  const [d, at] = put(b, 2); s.parts.push({ type: 'bob', px: d, x: at, y: top + 2 - y, dur: T(4 + r()), delay: T(-r() * 4) });
  const [, mx] = put(new Px(17, 7), 41), rows = [[4, 8], [1, 14], [3, 11]]; // it breaks and mends
  for (let of = 0; of < 3; of++) {
    const q = new Px(18, 6);
    rows.forEach(([x, n], i) => {
      const a = Math.round(Math.sin(of * 2.1 + i * 1.7) * 2);
      q.hline(x + a, i * 2, n - (of === i ? 5 : 0), MOON[i === 1 ? 4 : 3]).hline(x + a + 2, i * 2 + (of % 2), Math.max(3, n - 7), MOON[2]);
    });
    s.parts.push({ type: 'frame', px: q, x: mx, y: G + 2, dur: 2.4, of, n: 3 });
  }
  for (const X of [0, W - 5]) for (let i = 0; i < 4; i++) {
    const h = 7 + Math.floor(r() * 7);
    l.near.line(x0 + X + i * 2, G + 6, x0 + X + i * 2 + Math.round((r() - 0.5) * 5), G + 6 - h, LAWN[i % 2]).rect(x0 + X + i * 2, G + 5 - h, 1, 3, GOLD[0]);
  }
}
/** Where the hill has a pond in it. */
function water(px: Px, r: Dice, a: number, b: number): void {
  const nz = noise2(Math.floor(r() * 1e6)), L = ['#9CC3BE', '#B5D5CF', '#CFE5E0', '#E8F3F0'];
  for (let x = a; x <= b; x++) {
    const e = Math.min(x - a, b - x), low = Math.round(H - 2 - (e < 8 ? 8 - Math.sqrt(64 - (8 - e) ** 2) : 0) + (nz(x / 5, 40) - 0.5) * 2);
    for (let y = G; y <= low; y++) { const v = nz(x / 7, y / 1.6); px.set(x, y, y === G ? L[0] : y === low ? LAWN[0] : v > 0.7 ? L[3] : v > 0.46 ? L[2] : v < 0.2 ? L[0] : L[1]); }
  }
}
/** Two who have known each other since school, and a kettle: 50 wide. */
function tea(s: Scene, x0: number, flip: boolean): void {
  const { l, r } = s, W = 50, y = 24, p = new Px(W, 26), put = mirror(x0, W, flip);
  for (const X of [4, 37]) p.rect(X, y - 5, 9, 2, WOOD[2]).rect(X + 1, y - 3, 2, 4, WOOD[1]).rect(X + 6, y - 3, 2, 4, WOOD[1]);
  p.rect(18, y - 8, 14, 2, WOOD[3]).hline(18, y - 7, 14, WOOD[2]).rect(20, y - 6, 2, 7, WOOD[1]).rect(28, y - 6, 2, 7, WOOD[1]).outline(line);
  thing(p, ['.kk..', 'jJjj.', 'jJjjj', '.jjj.'], { k: DEEP[0], j: DEEP[1], J: DEEP[3] }, 19, y - 12); thing(p, ['sTsT', 'cCcC', 'wwww'], { ...CAKE, w: JADE[3] }, 26, y - 11);
  const [d, at] = put(p, 0); lay(l.front, d, at, top - y);
  const [q1, x1] = put(person(old(r), {
    head: pick(r, ['bun', 'cap', 'bare'] as const), body: 'sit', face: 'up', left: 'back', right: 'wave', line,
  }), 1), [q2, x2] = put(flipped(person(old(r), {
    head: pick(r, ['bun', 'knit', 'scholar'] as const), body: 'sit', face: 'smile', left: 'back', right: 'fore', line,
    over: (q) => q.rect(13, 9, 2, 2, JADE[4]),
  })), 34);
  moves(s, 'bob', q1, x1, top - 21, 2.6); lay(l.near, q2, x2, top - 21);
}
/** Silver grass, as tall as a child, its plumes all to one side. */
function grass(s: Scene, x0: number, wide = 18): void {
  const { l, parts, r } = s, n = Math.max(2, Math.round(wide / 6)), lean = r() < 0.5 ? -1 : 1;
  for (let i = 0; i < n; i++) { const x = Math.round(x0 + 3 + ((i + r() * 0.5) * (wide - 6)) / Math.max(1, n - 1)), h = 11 + Math.floor(r() * 13);
    for (let k = 0; k < 2; k++) l.back.line(x, top, x + (r() - 0.5) * 8, top - 4 - r() * 6, LAWN[Math.floor(r() * 2)]);
    const p = new Px(13, h + 2), cx = 6, plume = Math.min(h - 3, 9 + Math.floor(r() * 4)); p.line(cx, h + 1, cx, plume, LAWN[1]); // a stalk, and a feather that gives way to the wind
    for (let k = 0; k <= plume; k++) {
      const at = lean * Math.round((k / plume) ** 1.7 * 4), y = plume - k + 1, half = k < 2 || k > plume - 2 ? 0 : 1;
      p.set(cx + at, y, k % 3 === 1 ? '#FFFFFF' : JADE[1]);
      if (half) p.set(cx + at - lean, y + 1, k % 2 ? '#FFFFFF' : JADE[2]).set(cx + at + lean, y, k % 3 ? JADE[1] : '#FFFFFF');
      if (k % 3 === 2 && k > 2) p.set(cx + at + lean * 2, y + 1, JADE[2]);
    }
    p.outline((c) => (LAWN.includes(c) ? '' : '#93AD9C'));
    parts.push({ type: 'sway', px: p, x: x - cx, y: top - h, amp: 1, dur: T(2.8 + r() * 1.6), delay: T(-r() * 4) }); }
}
/** A paper lantern with a light in it, let go on the hill; the further up, the smaller. It leans towards the moon. */
function lantern(s: Scene, x: number, C: number, from: number): void {
  const { dur } = s.clock, end = dur * 1000, up = 96, sizes = [
    ['.ggggg.', 'gYyyyyg', 'gYYyyyg', 'gYYyyyg', '.gYyyg.', '.gyyyg.', '..WwW..'], ['.ggg.', 'gYyyg', 'gYyyg', '.gyg.', '.WwW.'],
    ['.g.', 'gyg', '.w.'], ['y'],
  ];
  const list = [
    ...sizes.map((q, i) => {
      const p = new Px(9, 9);
      return p.sprite(q, { g: '#EFA24A', y: '#FFD58A', Y: '#FFF0C4', W: '#FFF8E0', w: '#F07F3C' }, 1 + [0, 1, 2, 3][i], 1 + [0, 1, 3, 4][i]).outline(i < 2 ? '#C9762B' : '');
    }),
    new Px(9, 9),
  ];
  const beats: Beat[] = [], lean = Math.sign(C - x) * (6 + s.r() * 10), step = end / (up + 8); for (let i = 0; i < up + 8; i++) { const k = Math.min(1, i / up); beats.push([(from + i * step) % end, Math.round(x + lean * k + Math.sin(i / 9) * 1.6) - 4, Math.round(top - 14 - up * k), i >= up ? 4 : k < 0.42 ? 0 : k < 0.72 ? 1 : k < 0.92 ? 2 : 3]); }
  s.parts.push(act(list, inOrder(beats), dur));
}

type Act = 'family' | 'telescope' | 'pond' | 'tea' | 'grass';
/** How much of the hill each takes; there is more of the hill than of them. */
const ROOM: Record<Act, number> = { family: 64, telescope: 42, pond: 60, tea: 52, grass: 20 };
const FILL: Act[] = ['family', 'telescope', 'pond', 'tea'];

function moonStrip(w: number, seed: number): Strip {
  const r = rng(seed), C = place(w, seed), layer = () => new Px(w, H), px = layer(), sd = r() < 0.5 ? 1 : -1, clock = round(C, r, sd);
  const s: Scene = { l: { back: layer(), front: layer(), near: layer() }, parts: [], r, clock }, { l } = s;
  // ---- the moon and what is on it
  moon(px, C, MOON_Y); rail(px, C + 7, FLOOR + 1, 7); palace(px, C - 20, FLOOR); terrace(px, C); mortar(px, C + WELL);
  curls(px, C - 40, 99, [
    [-6, 2, 5, -1], [2, -2, 7, 1], [11, 2, 5.6, -1], [18, 4, 4, 1],
  ], 6); curls(px, C + 36, 98, [[-14, 5, 4.4, -1], [-6, 1, 6, 1], [4, -2, 7.4, -1], [12, 3, 5, 1]], 7); curls(px, C - 4, 107, [[-6, 1, 4, -1], [1, -1, 5.4, 1], [9, 1, 4, -1]], 4);
  px.hline(C - 15, 113, 32, `${JADE[2]}c0`).hline(C - 21, 115, 34, `${JADE[2]}a0`).hline(C - 6, 117, 28, `${JADE[2]}80`); // mist between there and here
  const above0: Part[] = []; osmanthus(px, above0, r, C); above0.push(...woodcutter(C, clock.dur));
  Array.from({ length: SASHES }, (_, n) => sash(n)).forEach((q, of) => above0.push({ type: 'frame', px: q, x: C + LADY_X - 38, y: EDGE - 48, dur: 2.4, of, n: SASHES }));
  // ---- the hill: those who are always there, and on either side whoever else has come out
  hill(px, r, C); lay(l.near, greatCake(sd > 0), C - sd * 38 - 16, top - 25);
  archer(s, C + sd * 21, sd); shoulders(s, C + sd * 41, sd);
  const pools: [number, number][] = [], sides = [{ a: 1, b: C - HALF - 1, acts: [] as Act[] }, { a: C + HALF + 1, b: w - 1, acts: [] as Act[] }],
    free = (k: (typeof sides)[number]) => k.b - k.a - k.acts.reduce((n, a) => n + ROOM[a] + 20, 0);
  const settle = (what: Act): boolean => { const [side] = sides.filter((k) => free(k) >= ROOM[what]).sort((p, q) => free(q) - free(p)); side?.acts.push(what); return side !== undefined; };
  settle('family'); for (let more = true; more;) {
    const used = (k: Act) => sides.reduce((n, q) => n + q.acts.filter((v) => v === k).length, 0);
    more = shuffled(r, FILL).sort((p, q) => used(p) - used(q)).some(settle);
  }
  for (const { a, b, acts } of sides) {
    const near = (o: Act[]) => o.reduce((q, k, i) => q + (k === o[i + 1] ? 6 : 0) + (k === o[i + 2] ? 3 : 0) + (k === o[i + 3] ? 1 : 0), 0),
      order = Array.from({ length: 30 }, () => shuffled(r, acts)).sort((p, q) => near(p) - near(q))[0],
      xs = spread(r, order.map((k) => ROOM[k]), a, b, 8);
    let from = a; order.forEach((what, i) => {
      const x = xs[i] + 1, flip = r() < 0.5;
      if (what === 'family') family(s, x, flip); else if (what === 'telescope') telescope(s, x, x > C); else if (what === 'tea') tea(s, x, flip); else if (what === 'pond') { pond(s, x, flip); pools.push([x + 2, x + 57]); }
      if (x - from > 22 && r() < 0.8) grass(s, from + 2, Math.min(x - from - 6, 20)); from = x + ROOM[what];
    });
    if (b - from > 18) grass(s, from + 1 + r() * (b - from - 18), 16);
  }
  for (const [a, b] of pools) water(px, r, a, b);
  for (const p of [l.back, l.front, l.near]) { if (p === l.back) p.outline(line); lay(px, p, 0, 0); }
  // ---- lights let go, few and far apart
  const lights: Part[] = [], many = Math.floor(w / 190), sky = { ...s, parts: lights }; for (let i = 0; i < many; i++) { const x = ((i + 0.25 + r() * 0.5) / many) * w; if (Math.abs(x - C) > HALF + 16 && x > 8 && x < w - 8) lantern(sky, x, C, r() * clock.dur * 1000); }
  return { px, landmark: C, box: boxOf(w, H, C - 53, 2, C + 53, 107), parts: [...lights, ...above0, ...clock.parts, ...s.parts, ...clock.front] };
}

/* ---------------------------------------------------------------- far off */
const FAR = { hills: [['#BFDAD5', '#CFE4E0'], ['#B0D1CB', '#C3DDD7'], ['#A2C9C1', '#B8D6CF']], sky: ['#B9D9D5', '#C8E1DE', '#D7EAE7', '#E5F2F0'], glow: '#FFEDB8' };
/** A quiet night: jade haze that takes the moon's light, three rows of hills, a few stars. Behind the moon there is a second one of the same size, so that it is the one thing one cannot see through. */
function moonBack(w: number, seed: number): Px {
  const r = rng(seed * 23 + 9), h = BACKDROP_H, px = new Px(w, h), C = place(w, seed), cy = h - H + MOON_Y, n1 = noise2(seed + 5);
  const lit = FAR.sky.map((c) => Array.from({ length: 6 }, (_, k) => {
    const [a, b] = [hexToRgb(FAR.glow), hexToRgb(c)], at = (i: number) => a[i] + ((b[i] - a[i]) * k) / 5;
    return rgbToHex(at(0), at(1), at(2));
  }));
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const d = Math.hypot(x - C, y - cy), grit = BAYER[(x & 3) + (y & 3) * 4] - 0.5, up = y + grit * 12 + (n1(x / 44, 3) - 0.5) * 18;
    px.set(x, y, lit[up > 128 ? 0 : up > 98 ? 1 : up > 66 ? 2 : 3][clampI((d - R - 6) / 7 + grit, 0, 5)]);
  }
  for (let i = 0; i < 3 + w / 90; i++) {
    const cx = r() * (w + 60) - 30, y0 = 20 + Math.floor(r() * 80), wd = 30 + r() * 70;
    for (let j = 0; j < 3; j++) {
      const off = (r() - 0.5) * wd * 0.4, len = wd * (0.4 + r() * 0.6);
      for (let x = Math.round(cx + off - len / 2); x < cx + off + len / 2; x++) if (n1(x / 9, y0 + j) > Math.abs((x - cx - off) / (len / 2)) * 0.72) px.set(x, y0 + j * 2, '#F3FAF8')
        .set(x, y0 + j * 2 + 1, '#DDEDEA');
    }
  } // thin clouds, long as brush strokes
  for (let i = 0; i < 4 + w / 30; i++) {
    const x = Math.floor(r() * w), y = 12 + Math.floor(r() * 84), k = r();
    if (Math.hypot(x - C, y - cy) < R + 22) continue;
    px.set(x, y, '#FFFFFF');
    if (k > 0.6) px.set(x - 1, y, '#FFFFFF').set(x + 1, y, '#FFFFFF').set(x, y - 1, '#FFFFFF').set(x, y + 1, '#FFFFFF');
  }
  for (const [i, [base, amp, wave]] of [[88, 22, 86], [66, 16, 64], [48, 10, 50]].entries()) fillBelow(px, hillLine(w, r, { base, amp, wave }), (x, y, depth) => FAR.hills[i][depth < 2 || BAYER[(x & 3) + (y & 3) * 4] < (depth - 6) / 26
    ? 1
    : 0]);
  const edge = noise2(seed + 77); for (let y = 0; y < 72; y++) for (let x = 0; x < w; x++) {
    const i = y * w + x, a = Math.ceil(((y + (edge(x / 26, y / 8) - 0.5) * 14 - 5) / 56 + (BAYER[(x & 3) + (y & 3) * 4] - 0.5) * 0.12) * 7) / 7;
    if (a <= 0) px.d[i] = null; else if (a < 1 && px.d[i]) px.d[i] = px.d[i]!.slice(0, 7) + Math.round(a * 255).toString(16).padStart(2, '0');
  } // it thins out towards the top, in steps
  mist(px, { from: 66, to: 28, seed });
  px.disc(C + 0.5, cy + 0.5, R - 0.6, MOON[2]);
  return px;
}

/* --------------------------------------------------- particles and creature */
const particles: ParticleSet = {
  speed: [18, 30],
  items: [
    [
      34,
      (r) => one(pick(r, [['.a.', 'aba', '.a.'], ['a.a', '.b.', 'a.a'], ['.aa.', 'abba', 'abba', '.aa.'], ['ab', 'ba']]), { a: pick(r, [GOLD[1], GOLD[2]]), b: GOLD[3] }),
      'fall',
    ], // osmanthus
    [20, (r) => one(pick(r, [['a'], ['.a.', 'aba', '.a.'], ['..a..', '..a..', 'aabaa', '..a..', '..a..']]), { a: pick(r, [GOLD[2], JADE[0], GOLD[2]]), b: GOLD[4] }), 'twinkle'],
    [
      7,
      (r) => one(pick(r, [['...aaa......', '.aabbaaaa...', 'aabbbbbbbaaa', '..cccccccc..'], ['....aaaa..', 'aaabbbbaa.', '.ccccccccc']]), { a: JADE[2], b: '#F5F9F4', c: JADE[1] }),
      'still',
    ],
  ],
};
/** A rabbit on the way to dinner, its present on its back. */
const PORTER = [
  '...........ww.....', '...........wpw.ww.', '...........wpw.wpw', '....bBbBb..wpwwwpw', '...BcCcCcB.wwwwww.', '..bcCsssCcbwwwwwww',
  '..BCsCsCsCBwwwkwkw', '..bcssYsscbwwwkwkw', '..BCsCsCsCBwwwwnww', '..bcCsssCcbwwqwwwq', '...BcCcCcBwwwwwww.', '.w..bBbBbwwwwwww..',
  'twwwwwwwwwwwwwww..', 'ttwwwwwWWwwwwww...', '..wwwwW..wwwww....', '..www.....www.....',
];
const critter: Critter = {
  px: new Px(20, 18).sprite(PORTER, {
    w: '#FFFFFF', W: JADE[2], p: '#EFC9B6', k: INK, n: '#CB8A74', c: HONEY[2], C: HONEY[1], s: HONEY[4], b: HONEY[1], B: HONEY[0], Y: '#FBB040',
    t: JADE[3], q: '#F1CDB8',
  }, 1, 1)
    .outline(line),
  faces: 1,
};

export const art: SkinArt = { stripH: H, strip: moonStrip, backdrop: moonBack, particles, critter };
