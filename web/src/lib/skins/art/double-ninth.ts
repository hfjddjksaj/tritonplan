// Double Ninth, the ninth of the ninth: everybody goes up the mountain together, and it is grandparents' day, so the old
// are faster than the young. The mountain is one out of a blue-and-green scroll: azurite on the crests, malachite down
// the slopes, gold dust at the foot. Clawd carries a tower of cake up it; a grandmother with a flag laps it, twice. Round
// about: chrysanthemums, cakes with little flags, chess, cranes; far off more of the scroll. And the story of the day, from
// Wu Jun's Xu Qixie Ji: Fei Changfang overhead, Huan Jing's household on its way up, the plague at an empty house; Tao
// Yuanming and the man in white (Xu Jin Yangqiu); Meng Jia, whose hat the wind took (Jin Shu).
import { BACKDROP_H } from '../look';
import { Px, hexToRgb, noise2, rgbToHex, rng, type Dice } from './px';
import { T, boxOf, clampI, flipped, mist, one, pick, shuffled, smoke, spread } from './kit';
import { BANG, CELL, MID, pose, script, type Pose } from './clawd';
import { FEET, GREY, KID_FEET, WAIST, edge, kid, person, who, type Outfit, type Who } from './folk';
import { act, inOrder } from './stage';
import type { Beat, Critter, Part, ParticleSet, SkinArt, Strip } from './types';

const HILL_H = 104;
const G = HILL_H - 8, top = G - 1; // the first row of the ground, and the row that feet stand on

const AZURE = ['#386EAE', '#5089C5', '#7AAEDB', '#A9CCE9', '#D3E6F4'];
const JADE = ['#2F8F78', '#55AE93', '#86CBB1', '#B7E2CF', '#DDF2E7'];
const GOLD = ['#B88A35', '#DDB257', '#F0D48B', '#F9EAC3'];
const SILK = ['#D9C79C', '#EADDBD', '#F6EEDA', '#FFFCF3'];
const MUM = ['#D99A1E', '#F2BE2E', '#FAD85F', '#FEF0AE'];
const WOOD = ['#7A5B45', '#9C7658', '#C09A74', '#DFC4A2'];
const PINE = ['#2C7667', '#3F9280', '#66B09C', '#95CDB9'];
const RED = ['#94323A', '#BC4148', '#DE8280']; // dogwood berries: well away from the colour of the crab
const SLATE = ['#4B637F', '#6C86A3', '#9DB3CA'];
const LILAC = ['#A085BE', '#C6AEDC'];
const CREAM = ['#DFC998', '#F1E0B8', '#FCF2DA'], DOUGH = ['#B98470', '#D2A48D'], DATE = ['#7E2B35', '#AB464C'], NUT = ['#AF8453', '#DDBB88'];
const PLUME = '#FAFCFE', QUILL = '#5A7490', POLE = '#8D6C50'; // a crane's white and its dark, a flagpole: nothing goes round the last two
const INK = '#2B3440', WHITE = '#FFFFFF';

const blend = (a: string, b: string, k: number): string => { const A = hexToRgb(a), B = hexToRgb(b); return rgbToHex(...(A.map((v, i) => v + (B[i] - v) * k) as [number, number, number])); };
/** The line around things here: a deeper shade of the thing's own colour, never black. */
const LINES = new Map<string, string>();
const line = (c: string): string => { let l = LINES.get(c); if (l === undefined) LINES.set(c, (l = around(c))); return l; };
function around(c: string): string {
  if (c.length > 7 || c === QUILL || c === POLE) return '';
  if (c === PLUME) return '#8DA5BD';
  if (CREAM.includes(c) || DOUGH.includes(c)) return '#9A775B';
  if (AZURE.includes(c)) return c === AZURE[4] || c === AZURE[3] ? AZURE[1] : '#28588F';
  if (JADE.includes(c) || PINE.includes(c)) return c === JADE[4] || c === JADE[3] ? JADE[1] : '#2A6F60';
  if (GOLD.includes(c)) return '#A67C30';
  if (MUM.includes(c)) return '#B8821C';
  if (SILK.includes(c) || c === WHITE) return '#A99872';
  if (WOOD.includes(c)) return '#6B503D';
  if (RED.includes(c)) return '#7F2C36';
  if (SLATE.includes(c)) return '#445A73';
  if (LILAC.includes(c)) return '#8468A4';
  return edge(c);
}
/** Puts a drawing on another one, its top left corner at (x, y). */
function lay(on: Px, p: Px, x: number, y: number): void { for (let j = 0; j < p.h; j++) for (let i = 0; i < p.w; i++) on.set(x + i, y + j, p.get(i, j)); }
const inked = (rows: string[], pal: Record<string, string>): Px => new Px(Math.max(...rows.map((s) => s.length)) + 2, rows.length + 2).sprite(rows, pal, 1, 1).outline(line);

/* --------------------------------------------------------------- the rocks */
type Shades = [light: string, mid: string, dark: string];
/** From the crest down: azurite, malachite, and the gold dust it stands in. */
const MINERAL: Shades[] = [
  [AZURE[2], AZURE[1], AZURE[0]], [AZURE[3], AZURE[2], AZURE[1]], [JADE[3], JADE[2], AZURE[2]], [JADE[3], JADE[2], JADE[1]],
  [JADE[4], JADE[3], JADE[2]], [GOLD[3], GOLD[3], GOLD[2]],
];
const STOPS = [0.16, 0.42, 0.53, 0.74, 0.9];
const paler = (k: number, to = '#FFFFFF'): Shades[] => MINERAL.map((s) => s.map((c) => blend(c, to, k)) as Shades);
interface Crag { ramp?: Shades[]; rim?: string; steep?: number; lean?: number; cap?: (x: number) => number; calm?: boolean; sink?: number }
/**
 * One fold of the mountain, its foot on row `base`: steep, a gold line along the crest, ribs running down it. A mountain is
 * a few of them, one before the other; where one ends in gold dust the crest of the next stands dark against it.
 */
function crag(px: Px, r: Dice, cx: number, base: number, hw: number, h: number, { ramp = MINERAL, rim = GOLD[2], steep = 2.1, lean = (r() - 0.5) * 0.5, cap, calm = false, sink = 1 }: Crag = {}): void {
  const nz = noise2(Math.floor(r() * 1e6) + 3), wide = calm ? 2.2 : 1, few = calm ? 0.07 : 0; // calm: broad ribs, and not many
  for (let dx = -hw; dx <= hw; dx++) {
    const t = dx / (hw + 0.5), k = Math.abs(t + lean * (1 - t * t)), X = cx + dx;
    const high = Math.min(cap ? cap(X) : 1e3, Math.round(h * Math.max(0, 1 - k ** steep) ** 0.8 + (nz(dx / 3.4, 1) - 0.5) * 3.4));
    for (let d = 0; d < high; d++) {
      const rel = (h - high + d + (nz(dx / 2.6, d / 11 + 20) - 0.5) * h * 0.26) / h * sink,
        rib = nz(dx / (1.8 * wide) + 50 + t * d * 0.05, d / (13 * wide)), lit = t + (nz(dx / 5, d / 8 + 40) - 0.5) * 0.5;
      const s = ramp[STOPS.filter((v) => rel > v).length];
      px.set(X, base - high + 1 + d, d === 0 ? rim : rib > 0.72 + few || (calm ? t > 0.86 : lit > 0.52) ? s[2] : rib < 0.27 - few || (calm ? t < -0.7 : lit < -0.4) ? s[0] : s[1]);
    }
  }
}
/** A pine as the scroll has them: a bent trunk, and the needles in flat fans one above the other. Returns the end of its lowest bough. */
function pine(px: Px, r: Dice, x: number, foot: number, h: number, lean: number): [number, number] {
  const at = (k: number) => x + Math.round(lean * k ** 1.5 + Math.sin(k * 5 + h) * 1.4), wide = Math.max(2, Math.round(h / 14));
  for (let i = 0; i < h; i++) {
    const k = i / h, w = Math.max(1, Math.round(wide * (1.25 - k * 0.8))) + (i < 2 ? 1 : 0);
    for (let j = 0; j < w; j++) px.set(at(k) - (w >> 1) + j, foot - i, j === 0 ? WOOD[2] : (i * 3 + j) % 7 === 0 ? WOOD[0] : WOOD[1]);
  }
  const side = lean >= 0 ? 1 : -1, fans: [number, number, number][] = [
    [1, 0, 0.3], [0.86, -side * 0.24, 0.3], [0.78, side * 0.3, 0.32], [0.62, -side * 0.22, 0.24], [0.54, side * 0.36, 0.3],
  ];
  let end: [number, number] = [x, foot - h];
  for (const [k, out, half] of fans) {
    const fx = at(k) + Math.round(out * h), fy = foot - Math.round(k * h), hw = Math.max(4, Math.round(half * h * (0.85 + r() * 0.25)));
    px.line(at(k * 0.9), foot - Math.round(k * 0.9 * h), fx, fy + 1, WOOD[1]);
    for (let dx = -hw; dx <= hw; dx++) {
      const t = dx / (hw + 0.5), up = Math.round((1 - t * t) * h * 0.1 + 1.2 + ((dx + 40) % 4 === 0 ? 1 : 0));
      for (let y = 0; y < up; y++) px.set(fx + dx, fy - y, y === up - 1 ? PINE[3] : y > up * 0.45 ? PINE[2] : (dx + y + 40) % 3 === 0 ? PINE[0] : PINE[1]);
    }
    end = [fx, fy];
  }
  return end;
}
const BLOOMS: Shades[] = [[MUM[3], MUM[2], MUM[1]], [WHITE, SILK[2], MUM[2]], [MUM[2], MUM[1], MUM[0]], [LILAC[1], LILAC[1], LILAC[0]], ['#F3B79F', RED[2], RED[1]]];
/** A chrysanthemum: 3, 5 or 7 across, its petals curling in. */
function mum(px: Px, x: number, y: number, size: 3 | 5 | 7, [l, m, d]: Shades): void {
  const rows = size === 3 ? ['.l.', 'lml', '.d.'] : size === 5 ? ['.lml.', 'lmlml', 'mldlm', '.mdm.'] : ['..lml..', '.lmlml.', 'lmlmlml', 'mlmdmlm', '.mdmdm.', '..dmd..'];
  px.sprite(rows, { l, m, d }, x - (size >> 1), y - (size >> 1));
}
/** One with a head to look at, `R` from its middle to its tips: rings of petals with light tips, every ring half a petal on from the last. */
function bloom(px: Px, cx: number, cy: number, R: number, [l, m, d]: Shades): void {
  const c = Math.ceil(R) + 1, p = new Px(c * 2 + 1, c * 2 + 1),
    rings = R > 6 ? [[R, 14, 0], [R * 0.66, 9, 0.5], [R * 0.34, 5, 0]] : [[R, 11, 0], [R * 0.56, 6, 0.5]], deep = blend(d, WOOD[0], 0.18);
  rings.forEach(([far, n, on], k) => {
    for (let y = -c; y <= c; y++) for (let x = -c; x <= c; x++) {
      const out = Math.hypot(x, y), gap = Math.abs((((Math.atan2(y, x) / (Math.PI * 2) + 1) * n + on) % 1) - 0.5) * 2; // 1 between two petals
      if (out > far + 0.35 - (k ? 0.5 : 1.6) * gap ** 2) continue;
      p.set(c + x, c + y, out < 0.8 && k === rings.length - 1 ? deep : gap > 0.62 && out > far * 0.3 ? (k ? deep : d) : out > far - (R > 6 ? 1.9 : 1.5) ? l : m);
    }
  });
  p.outline(line); lay(px, p, cx - c, cy - c);
}
/** A stem, two leaves and a big head on it. */
function stem(px: Px, x: number, foot: number, h: number, R: number, shades: Shades): void {
  px.vline(x, foot - h + 1, h, JADE[0]);
  for (const s of [-1, 1]) {
    const y = foot - Math.round(h * (s < 0 ? 0.3 : 0.45));
    px.sprite(s < 0 ? ['aa..', 'baab', '.bba'] : ['..aa', 'baab', 'abb.'], { a: JADE[1], b: JADE[0] }, s < 0 ? x - 4 : x + 1, y - 1);
  }
  bloom(px, x, foot - h, R, shades);
}
/** A pennant of coloured paper on a stick that leans: from (x, y) up. */
function pennant(px: Px, x: number, y: number, h: number, lean: number, c: string, size = 5): void {
  const X = Math.round(x + lean * h), Y = y - h, to = lean < 0 ? -1 : 1;
  px.line(x, y, X, Y, POLE);
  for (let i = 0; i < size; i++) for (let k = i >> 1; k < size - (i >> 1) - (size % 2 ? 0 : 1); k++) px.set(X + to * (i + 1), Y + k, k > (size >> 1) ? (line(c) || c) : c);
}
/**
 * Chongyang cake: square slabs of steamed rice flour, one on the other like a small pagoda, a corner to the front, seen a
 * little from above. Cream, a brown layer, cream; dates and nuts pressed into every ledge; paper flags. It stands in its
 * bamboo steamer, whose foot is on row `foot`. `slabs`: half the width and the height of each, from the bottom.
 */
function gao(px: Px, cx: number, foot: number, slabs: [number, number][], flags: number, dish = 5): void {
  const a0 = slabs[0][0], rx = a0 + (dish > 3 ? 3 : 2), ry = Math.round(a0 / 3) + 1, W = rx * 2 + 21, m = W >> 1, H = foot + 1, p = new Px(W, H);
  let y = foot - ry - dish;
  for (let x = -rx; x <= rx; x++) { // the steamer
    const e = Math.round(ry * Math.sqrt(1 - (x / (rx + 0.5)) ** 2));
    for (let k = -e; k <= e; k++) p.set(m + x, y + k, k < 1 - e || k > e - 1 || Math.abs(x) > rx - 1 ? GOLD[3] : GOLD[0]);
    for (let k = 1; k <= dish; k++) p.set(m + x, y + e + k, k === 1 ? GOLD[2] : k === dish ? GOLD[0] : (x + 60) % 4 === 0 ? GOLD[0] : (x + k + 60) % 4 === 1 ? GOLD[2] : GOLD[1]);
  }
  const tops: [number, number][] = [];
  for (const [a, h] of slabs) {
    const up = y - h, small = a < 8;
    for (let x = -a; x <= a; x++) {
      const e = Math.round((a - Math.abs(x)) / 3);
      for (let k = -e; k <= e; k++) p.set(m + x, up + k, CREAM[2]);
      for (let k = 1; k <= h; k++) {
        const layer = k <= Math.round(h * 0.34) ? 0 : k <= Math.round(h * 0.72) ? 1 : 0;
        p.set(m + x, up + e + k, layer ? DOUGH[x < 0 ? 1 : 0] : CREAM[x < 0 ? 1 : 0]);
      }
    }
    for (const s of [-1, 1]) for (const [i, t] of (a > 14 ? [0.1, 0.36, 0.62, 0.86] : small ? [0.3] : [0.12, 0.45, 0.8]).entries()) { // along the two edges at the front
      const X = m + s * Math.round(t * a * 0.84), Y = up + Math.round(((1 - t) * a * 0.84) / 3) - 1;
      if ((i + (s > 0 ? 1 : 0)) % 2 === 0) p.rect(X - 1, Y, small ? 2 : 3, 2, DATE[0])
        .set(X - 1, Y, DATE[1]).set(X, Y, DATE[1]); else p.set(X, Y, NUT[1]).set(X + 1, Y, NUT[0]).set(X, Y + 1, NUT[0]);
      if (t < 0.7 && !small) p.set(X + 3 * s, Y - 1, JADE[1]).set(X + 4 * s, Y - 1, JADE[1]);
    }
    tops.push([a, up]); y = up;
  }
  p.outline(line);
  const [last, high] = tops.at(-1)!, tall = dish > 3 ? 12 : 7, size = dish > 3 ? 7 : 5;
  p.rect(m - 1, high - 1, 3, 2, DATE[0]).set(m - 1, high - 1, DATE[1]).set(m - 3, high, NUT[0]).set(m + 3, high, NUT[0]);
  const spots0: [number, number, number, number, string][] = [
    [0, high - 1, tall, 0.08, RED[1]], [-tops.at(-2)![0] * 0.72, tops.at(-2)![1], tall - 2, -0.34, MUM[1]],
    [tops.at(-2)![0] * 0.74, tops.at(-2)![1], tall - 2, 0.4, AZURE[1]], [-a0 * 0.8, tops[0][1], tall - 2, -0.45, JADE[1]],
    [a0 * 0.8, tops[0][1], tall - 1, 0.3, LILAC[0]], [last * 0.7, high, tall - 4, 0.55, MUM[1]],
  ];
  spots0.slice(0, flags).forEach(([x, at, h, lean, c]) => pennant(p, m + Math.round(x), at, h, lean, c, size));
  lay(px, p, cx - m, 0);
}
/** A clump of them out of the ground, `w` wide. */
function clump(px: Px, r: Dice, x0: number, foot: number, w: number, kinds: Shades[]): void {
  for (let x = 0; x < w; x += 1) { const h = 2 + Math.floor(3 * Math.sin((Math.PI * (x + 0.5)) / w) + r() * 2); px.vline(x0 + x, foot - h + 1, h, (x + h) % 3 ? JADE[1] : JADE[0]); }
  for (let x = 1; x < w; x += 3 + Math.floor(r() * 2)) mum(px, x0 + x, foot - 4 - Math.floor(r() * 5 * Math.sin((Math.PI * (x + 0.5)) / w)), r() < 0.35 ? 5 : 3, pick(r, kinds));
}

/* ------------------------------------------------------------ the way up it */
// In the mountain's own px: x from its middle, `up` above the ground. From its foot on one side to the landing on the
// other, and from there back up to the summit; the grandmother goes down again in the basket.
const FOOT = 34, TURN = -36, CREST = 6, EDGE = 21, EXIT = 35, SUMMIT = 50, LANDING = 28, RIDE = { x0: 43, x1: 47 };
const lower = (x: number) => clampI(Math.floor(((FOOT + 2 - x) * LANDING) / (FOOT + 2 - TURN)), 0, LANDING),
  upper = (x: number) => clampI(LANDING + Math.floor((x - TURN) * 0.53 + 0.2), LANDING, SUMMIT);
type Leg = 1 | 2;
const upAt = (leg: Leg, x: number) => (leg === 1 ? lower(x) : upper(x));
const LEFT = -54, RIGHT = 54;

const TIER = { t: GOLD[1], T: GOLD[2], b: GOLD[0], c: CREAM[2], C: CREAM[1], r: DOUGH[1], R: DOUGH[0], d: DATE[1], n: NUT[0], f: RED[1], h: MUM[1], j: AZURE[1], s: POLE };
const FLAG = ['sf..', 'sff.', 'sfff', 's...'];
interface Load { a?: boolean; b?: boolean; tray?: boolean; cake?: boolean; lean?: number; gap?: number }
/** What it carries on its back, from the tray up; `seat` is the row the tray is on. The higher, the further it leans. */
function stack(p: Px, seat: number, { a, b, tray = true, cake = true, lean = 0, gap = 0 }: Load): void {
  const o = new Px(p.w, p.h), off = (i: number) => Math.round((lean * i) / 3);
  let y = seat;
  const put = (rows: string[], i: number) => { y -= rows.length - 1; o.sprite(rows, TIER, MID - (rows.at(-1)!.length >> 1) + off(i), y); y--; };
  if (tray) put(['TtTtTtTtTtTtT', '.bbbbbbbbbbb.'], 0);
  y -= gap;
  if (a) put(['cdccnccdccn', 'rrrrrrRRRRR', 'CCCCCCCCCCC'], 1);
  if (b) put(['cnccdccnc', 'rrrrrRRRR', 'CCCCCCCCC'], 2);
  if (cake) { put(['cdcdc', 'rrrRR'], 3); o.sprite(FLAG, TIER, MID + off(3.6), y - 3); }
  const soft = new Px(p.w, p.h); lay(soft, o, 0, 0); soft.outline(line);
  lay(p, soft, 0, 0);
}
const CLAY = '#D77757';
/** The same crab after so much cake: 11 across, or 13 and two higher. `row`: where its back is. */
function stout(p: Px, by: number, row: number): Px {
  for (const [y, half] of by > 1
    ? [[-2, 4], [-1, 5], [0, 6], [1, 6], [2, 6], [3, 6], [4, 5]]
    : [[0, 4], [1, 5], [2, 5], [3, 5], [4, 5]]) for (const s of [-1, 1]) for (let x = 0; x <= half; x++) if (x > 4 || y < 0) p.set(MID + s * x, row + y, CLAY);
  for (const s of [-1, 1]) p.set(MID + s * (6 + by), row + 3, CLAY).set(MID + s * (5 + by), row + 3, CLAY);
  const was = [...p.d]; p.outline('#FFFFFFd9'); for (let i = p.w * (p.h - 2); i < p.d.length; i++) p.d[i] = was[i];
  return p;
}
/** A piece of cake in its claws, less of it every time, on its right. */
function bite(p: Px, wide: number, row: number, pal: 'a' | 'b'): Px {
  const o = new Px(p.w, p.h), rows = pal === 'a' ? ['cdccnccd', 'rrrrrrrr', 'CCCCCCCC'] : ['cnccdccn', 'rrrrrrrr', 'CCCCCCCC'];
  o.sprite(rows.map((s, i) => s.slice(0, Math.max(0, wide - (i === 0 ? 1 : 0)))), TIER, MID + 5, row).outline(line);
  lay(p, o, 0, 0);
  return p;
}
/** Rolled up and on its way down: an eighth of a turn further with every `k`. */
function wheel(k: number): Px {
  const p = new Px(CELL.w, CELL.h), cy = CELL.h - 7, q = (k * Math.PI) / 4, at = (x: number, y: number): [number, number] => [
    Math.round(MID + x * Math.cos(q) - y * Math.sin(q)), Math.round(cy + x * Math.sin(q) + y * Math.cos(q)),
  ];
  for (const x of [-4.5, -1.6, 1.6, 4.5]) { const y = Math.sqrt(58 - x * x); p.set(...at(x, y), CLAY).set(...at(x * 0.9, y - 1), CLAY); }
  for (const s of [-1, 1]) p.set(...at(7.4 * s, 0), CLAY).set(...at(6.6 * s, 0), CLAY);
  for (let y = -6; y <= 6; y++) for (let x = -6; x <= 6; x++) if (x * x + y * y <= 38) p.set(MID + x, cy + y, CLAY);
  for (const s of [-1, 1]) for (const y of [-1, -2.2]) p.set(...at(3 * s, y), '#141414');
  return p.outline('#FFFFFFd9');
}
const mirrored = (p: Px): Px => { const o = new Px(p.w, p.h); for (let y = 0; y < p.h; y++) for (let x = 0; x <= MID * 2; x++) o.set(MID * 2 - x, y, p.get(x, y)); return o; };

/** The grandmother: a yellow jacket, a cap, a flag so that nobody loses her. `step`: the halves of a stride. */
const LADY: Outfit = [MUM[1], MUM[0], SILK[3], AZURE[1], AZURE[0]];
type Act1 = 'a' | 'b' | 'stand' | 'wave' | 'chew' | 'chew2' | 'give' | 'none';
const GRAN = { w: 21, h: 23, mid: 8 };
function gran(pal: Who, doing: Act1): Px {
  const o = new Px(GRAN.w, GRAN.h);
  if (doing === 'none') return o;
  const step = doing === 'a' || doing === 'b', eats = doing === 'chew' || doing === 'chew2', gives = doing === 'give';
  const p = person(pal, {
    head: 'cap', body: 'jacket', face: doing === 'wave' || gives || doing === 'chew2'
      ? 'laugh'
      : 'smile', left: step ? (doing === 'a' ? 'fore' : 'down') : eats ? 'hold' : gives ? 'down' : doing === 'wave' ? 'wave' : 'hip', right: eats ? 'hold' : gives ? 'reach' : 'up', line,
    extra: (q) => {
      if (step) {
        for (const y of [15, 16]) for (let x = 1; x < 14; x++) q.d[y * q.w + x] = null;
        if (doing === 'a') q.rect(4, 15, 2, 1, pal.p).rect(9, 15, 2, 1, pal.P).rect(3, 16, 2, 1, pal.b).rect(10, 16, 2, 1, pal.b); else q.rect(6, 15, 3, 1, pal.p).rect(6, 16, 3, 1, pal.b);
      }
      if (eats) q.rect(6, 12, 4, 1, DOUGH[1]).rect(6, 11, doing === 'chew' ? 4 : 2, 1, CREAM[2]);
    },
  });
  lay(o, p, GRAN.mid - WAIST, GRAN.h - 18);
  if (!eats && !gives) {
    const f = new Px(GRAN.w, GRAN.h);
    f.vline(GRAN.mid + 6, 1, 11, POLE).sprite(doing === 'b' ? ['rrr..', 'rrrr.', '.rrrr', '..rr.'] : ['rrrr.', 'rrrrr', 'rrrr.', 'r....'], { r: RED[1] }, GRAN.mid + 7, 1);
    f.outline(line);
    lay(o, f, 0, 0);
    lay(o, p, GRAN.mid - WAIST, GRAN.h - 18);
  }
  return o;
}
/** The basket on its rope, and who is in it. */
const CAR = { w: 19, h: 25, mid: 9 };
function basket(pal: Who, rider: 'none' | 'wave' | 'wave2' | 'cakes'): Px {
  const p = new Px(CAR.w, CAR.h), rim = CAR.h - 9;
  p.line(CAR.mid, 2, 2, rim, WOOD[1]).line(CAR.mid, 2, CAR.w - 3, rim, WOOD[1]).rect(CAR.mid - 1, 0, 3, 3, SLATE[1]).set(CAR.mid, 1, WHITE);
  if (rider !== 'none') lay(p, person(pal, {
    head: 'cap', body: 'jacket', face: 'laugh', left: rider === 'cakes' ? 'fore' : rider === 'wave' ? 'wave' : 'up', right: 'down', line,
  }), CAR.mid - WAIST, rim - 11);
  if (rider === 'cakes') { const c = new Px(9, 9).sprite(['..sf...', '..sfff.', '..s....', '.cdcnc.', '.rrrRR.', 'cncdcnc', 'rrrrRRR'], TIER, 1, 1).outline(line); lay(p, c, 9, rim - 8); }
  for (let y = 0; y < 8; y++) for (let x = 0; x < 15 - (y > 5 ? 2 : 0); x++) p.set(2 + x + (y > 5 ? 1 : 0), rim + y, y === 0
    ? GOLD[2]
    : (x + (y >> 1) * 2) % 4 < 2 ? GOLD[1] : y % 2 ? WOOD[2] : GOLD[2]);
  return p.outline((c) => (WOOD.includes(c) || c === SLATE[1] ? '' : line(c)));
}

/** Everything that keeps time on the mountain, whose middle is at column cx: `dir` -1 is the mirror image of it. */
function ascent(cx: number, dir: 1 | -1, w: number, r: Dice): Part[] {
  const face = (p: Px) => (dir > 0 ? p : mirrored(p)), V = (x: number) => cx + dir * x;
  const STAND = CELL.h - 8, LOW = CELL.h - 6; // the row of the tray, on its feet and sitting
  type Extra = { load?: Load; fat?: number; eat?: ['a' | 'b', number]; sweat?: boolean; crumbs?: number };
  const look = (p: Pose, { load, fat = 0, eat, sweat, crumbs }: Extra = {}): Px => {
    const q = pose(p), seat = p.legs === 'folded' ? LOW : STAND;
    if (fat) stout(q, fat, seat + 1);
    if (load) stack(q, seat - (fat > 1 ? 2 : 0), load);
    if (eat) bite(q, eat[1], seat + 2, eat[0]);
    if (sweat) q.sprite(['.a', 'ab', 'bb'], { a: AZURE[3], b: AZURE[1] }, MID - 9, seat - 1);
    if (crumbs) q.set(MID + 8, CELL.h - 1, TIER.c).set(MID + 6 + crumbs, CELL.h - 2, TIER.r).set(MID + 9 - crumbs, CELL.h - 1, TIER.d);
    return face(q);
  };
  const full = (lean = 0): Load => ({ a: true, b: true, lean }), half = (lean = 0): Load => ({ b: true, lean }), last: Load = {};
  const s = script({
    still: look({ look: -1 }, { load: full() }), blink: look({ shut: true }, { load: full() }), sag: look({ legs: 'folded', shut: true }, { load: full(1) }),
    l0: look({ look: -1, legs: 'a' }, { load: full(1) }), l1: look({ look: -1, legs: 'b' }, { load: full(-1) }), r0: look({ look: 1, legs: 'a' }, { load: full(-1) }), r1: look({ look: 1, legs: 'b' }, { load: full(1) }),
    tipL: look({ look: 1, left: 'out', right: 'up' }, { load: full(-4) }), tipR: look({ look: -1, left: 'up', right: 'out' }, { load: full(4) }), tipR2: look({ look: 1, legs: 'a', left: 'up', right: 'out' }, { load: full(6) }),
    slide0: look({ look: 1, legs: 'air', left: 'out', right: 'out' }, { load: full(5), sweat: true }), slide1: look({ look: -1, legs: 'air', left: 'up', right: 'out' }, { load: full(3), sweat: true }),
    puff0: look({ legs: 'folded', shut: true }, { load: full(), sweat: true }), puff1: look({ legs: 'folded', look: 1 }, { load: full(1) }), watch: look({ look: 1 }, { load: full() }), watch2: look({ look: 1, left: 'up' }, { load: full(-1) }), glare: look({ look: 1, legs: 'folded' }, { load: full() }),
    peek: look({ legs: 'folded', look: 1, right: 'fore' }, { load: full(2) }), yank: look({ legs: 'folded', look: 1, right: 'fore' }, { load: { b: true, gap: 3 }, eat: ['a', 8] }), thump: look({ legs: 'folded', shut: true, right: 'fore' }, { load: half(), eat: ['a', 8] }),
    a1: look({ legs: 'folded', shut: true, right: 'fore' }, { load: half(1), eat: ['a', 6], crumbs: 1 }), a2: look({ legs: 'folded', look: 1, right: 'fore' }, { load: half(), eat: ['a', 4], fat: 1, crumbs: 2 }), a3: look({ legs: 'folded', shut: true, right: 'fore' }, { load: half(-1), eat: ['a', 2], fat: 1, crumbs: 3 }),
    yum: look({ legs: 'folded', shut: true }, { load: half(), fat: 1, crumbs: 3 }), think: look({ legs: 'folded', look: 1 }, { load: half(), fat: 1 }), yank2: look({ legs: 'folded', look: 1, right: 'fore' }, { load: { gap: 3 }, eat: ['b', 8], fat: 1 }),
    b1: look({ legs: 'folded', shut: true, right: 'fore' }, { load: last, eat: ['b', 5], fat: 1, crumbs: 1 }), b2: look({ legs: 'folded', look: 1, right: 'fore' }, { load: last, eat: ['b', 3], fat: 2, crumbs: 2 }), fed: look({ legs: 'folded', shut: true }, { load: last, fat: 2, crumbs: 3 }),
    f0: look({ look: 1, legs: 'a', right: 'out' }, { load: last, fat: 2 }), f1: look({ look: 1, legs: 'b', left: 'out' }, { load: last, fat: 2 }), top0: look({ left: 'out', right: 'out' }, { load: last, fat: 2 }), top1: look({ legs: 'air', left: 'out', right: 'out' }, { load: last, fat: 2 }),
    set: look({ legs: 'folded', look: 1, right: 'fore' }, { fat: 2 }), proud: look({ left: 'out', right: 'out' }, { fat: 2 }), view: look({ look: 1 }, { fat: 2 }), viewShut: look({ shut: true }, { fat: 2 }), point: look({ look: 1, right: 'out' }, { fat: 2 }),
    gone: look({ look: -1, over: BANG }, { fat: 2 }), reel0: look({ legs: 'a', left: 'out', right: 'up' }, { fat: 2 }), reel1: look({ legs: 'b', left: 'up', right: 'out' }, { fat: 2 }),
    w0: face(wheel(0)), w1: face(wheel(1)), w2: face(wheel(2)), w3: face(wheel(3)), w4: face(wheel(4)), w5: face(wheel(5)), w6: face(wheel(6)), w7: face(wheel(7)),
    dizzy0: look({
      legs: 'folded', shut: true, over: ['a...a', '..a..', '.....'],
    }), dizzy1: look({ legs: 'folded', shut: true, over: ['..a..', 'a...a', '.....'] }), up: look({ look: 1, legs: 'folded' }), no: look({ look: 1, legs: 'folded', over: BANG }),
    drop: look({ legs: 'folded', shut: true }, { load: full() }),
  });
  type Name = Parameters<typeof s.put>[0];
  const old = who(rng(3), LADY, { e: GREY, h: RED[1], H: RED[0] }), GRANS: Act1[] = ['none', 'a', 'b', 'stand', 'wave', 'chew', 'chew2', 'give'];
  const granAt: Beat[] = [], car: Beat[] = [], goal: Beat[] = [];
  /** She looks to the right in her drawings: `to` is which way she goes, on the mountain. */
  const lady = GRANS.flatMap((d) => { const p = gran(old, d); return [p, flipped(p)]; });
  const she = (t: number, d: Act1, to: 1 | -1, x: number, leg: Leg) => {
    const back = to * dir < 0;
    granAt.push([t, V(x) - (back ? GRAN.w - 1 - GRAN.mid : GRAN.mid), G - upAt(leg, x) - GRAN.h + 2, GRANS.indexOf(d) * 2 + (back ? 1 : 0)]);
  };
  const rides = ['none', 'wave', 'wave2', 'cakes'] as const, cars = rides.map((k) => { const p = basket(old, k); return dir > 0 ? p : flipped(p); });
  const carAt = (t: number, k: number, who0: (typeof rides)[number]) => car.push([
    t, V(RIDE.x0 + Math.round((RIDE.x1 - RIDE.x0) * k)) - CAR.mid, G - SUMMIT + 1 + Math.round((SUMMIT - 1) * k) - CAR.h + 1, rides.indexOf(who0),
  ]);
  const STRIDE = 66, WAY = (FOOT + 10 - TURN) + (EXIT - TURN), HOIST = 24; // px of the whole climb, and beats of the ride
  /** From the foot of the mountain to so many px along the way, two at a time. */
  const climb = (t0: number, until = WAY): number => {
    const first = FOOT + 10 - TURN;
    let t = t0;
    for (let d = 0, i = 0; d <= until; d += 2, i++, t += STRIDE) {
      const leg: Leg = d < first ? 1 : 2;
      she(t, i % 4 < 2 ? 'a' : 'b', leg === 1 ? -1 : 1, leg === 1 ? FOOT + 10 - d : TURN + d - first, leg);
    }
    return t;
  };
  const hoist = (t0: number, down: boolean, rider: (typeof rides)[number], ms = 76): number => {
    for (let i = 0; i <= HOIST; i++) carAt(t0 + i * ms, down ? i / HOIST : 1 - i / HOIST, rider === 'wave' && i % 6 > 2 ? 'wave2' : rider);
    return t0 + (HOIST + 1) * ms;
  };
  const along = (leg: Leg, x: number) => (leg === 1 ? FOOT + 10 - x : FOOT + 10 - TURN + x - TURN);

  let x = FOOT, leg: Leg = 1;
  const at = (n: Name, ms: number, lift = 0) => s.put(n, ms, V(x), G + 1 - upAt(leg, x) - lift);
  const go = (goalX: number, ms: number, [a, b]: [Name, Name]) => { const d = Math.sign(goalX - x); for (let i = 0; x !== goalX; i++) { x += d; at((i >> 1) % 2 ? b : a, ms); } };
  // ---- up a few steps, and down again
  at('still', 520); at('blink', 130); at('still', 420);
  go(9, 76, ['l0', 'l1']);
  const pass1 = s.now() + 120, start1 = Math.max(700, pass1 - (along(1, x) / 2) * STRIDE); // she comes by, and the draught of it
  at('watch', 260); at('tipL', 240); at('tipR', 260); at('tipL', 200); at('tipR2', 260);
  for (let i = 0; i < 17; i++) { x++; at(i % 4 < 2 ? 'slide0' : 'slide1', 44 + i * 2); }
  at('sag', 260); at('puff0', 380); at('puff1', 220); at('puff0', 300);
  go(-8, 70, ['l0', 'l1']);
  // ---- she is on her way down for the next round
  const top1 = climb(start1), down1 = hoist(top1 + 260, true, 'wave');
  she(top1, 'wave', 1, EXIT, 2); she(top1 + 200, 'none', 1, EXIT, 2); she(down1, 'stand', -1, FOOT + 10, 1);
  carAt(0, 1, 'none'); hoist(start1 + 500, false, 'none'); carAt(down1, 1, 'none');
  const until = (t: number, a: Name, b: Name, ms: number) => { for (let i = 0; s.now() < t; i++) at(i % 2 ? b : a, ms); };
  until(top1 + 300, 'puff0', 'puff1', 260); at('watch', 700); at('watch2', 520); at('watch', 420); at('sag', 420);
  go(TURN, 68, ['l0', 'l1']);
  at('watch', 260); leg = 2; go(-3, 78, ['r0', 'r1']);
  // ---- and there she comes again
  const pass2 = Math.max(s.now() + 200, down1 + 500 + (along(2, x) / 2) * STRIDE), start2 = pass2 - (along(2, x) / 2) * STRIDE;
  until(pass2 - 80, 'puff0', 'puff1', 240); at('tipR', 200); at('tipL', 220); at('tipR', 180); at('watch', 260); at('glare', 640);
  const AWAY = 15, HOME = 2, top2 = climb(start2, along(2, AWAY)); she(top2, 'wave', -1, AWAY, 2); she(top2 + 900, 'stand', -1, AWAY, 2);
  hoist(start2 + 700, false, 'none');
  // ---- something has to go
  at('peek', 320); at('glare', 260); at('peek', 260); at('yank', 170); at('thump', 340);
  for (const n of ['a1', 'a2', 'a3'] as const) { at(n, 210); at('yum', 130); }
  at('yum', 420); at('think', 480); at('yum', 130); at('think', 240); at('yank2', 200);
  at('b1', 210); at('fed', 120); at('b2', 210); at('fed', 520);
  for (let i = 0; i < 4; i++) she(s.now() + 200 + i * 80, i % 2 ? 'a' : 'b', -1, AWAY - 3 - i * 3, 2); // makes room for it
  she(s.now() + 520, 'stand', 1, HOME, 2);
  go(EDGE, 56, ['f0', 'f1']);
  // ---- the summit: one small cake, and its flag
  at('top0', 160); for (let i = 0; i < 2; i++) { at('top1', 80, 2); at('top1', 120, 3); at('top1', 80, 2); at('top0', 120); }
  at('top0', 260); const flag = (n: number, t = s.now()) => goal.push([t, V(EDGE + 10) - 5, G - SUMMIT - 11, n]);
  flag(0, 0);
  const planted = s.now(); flag(1); at('set', 420); at('proud', 520); at('view', 900);
  const sneaks = s.now(); at('viewShut', 940); at('point', 620); at('view', 560); at('viewShut', 140); at('view', 340); // it shuts its eyes for a moment, so beautiful is it
  for (let i = 0; i <= 5; i++) she(sneaks + 40 + i * 70, i % 2 ? 'b' : 'a', 1, HOME + i * 3, 2);
  flag(2, sneaks + 420); for (let i = 0; i <= 5; i++) she(sneaks + 520 + i * 70, i % 2 ? 'b' : 'a', -1, HOME + (5 - i) * 3, 2);
  for (let i = 0; i < 9; i++) she(sneaks + 940 + i * 250, i % 2 ? 'chew2' : 'chew', 1, HOME, 2);
  // ---- where is the cake?
  at('gone', 760); at('reel0', 130); at('reel1', 130); at('reel0', 130); at('reel1', 110); at('reel0', 100);
  const falls = s.now();
  let turn = 0, hit = 0;
  const roll = (goalX: number, ms: (i: number) => number, hops: number) => {
    const d = Math.sign(goalX - x);
    for (let i = 0; x !== goalX; i++) {
      x += d;
      turn += d;
      if (leg === 1 && x === FOOT - 2) hit = s.now();
      const k = i % hops, lift = k > hops - 7 ? [1, 2, 2, 2, 1, 0][k - hops + 6] : 0;
      at(`w${(((Math.round(turn / 2.6) % 8) + 8) % 8) as 0}` as Name, ms(i), lift);
    }
  };
  roll(TURN - 3, (i) => Math.max(24, 60 - i * 2), 19);
  leg = 1; for (const h of [2, 3, 2]) { x++; turn++; at(`w${(((Math.round(turn / 2.6) % 8) + 8) % 8) as 0}` as Name, 46, h); }
  roll(FOOT, (i) => (i > 56 ? 24 + (i - 56) * 5 : 24), 23);
  for (const k of [1, 2, 3, 4]) at(`w${k as 0}` as Name, 90 + k * 20);
  // she takes the flag along, and a new tower
  const LATER = hit + 1300 - 1260 - (HOIST - 7) * 80; // there is somebody in the way down there until then
  she(falls + 200, 'wave', 1, HOME, 2); for (let i = 0; i < 7; i++) she(LATER + 700 + i * 70, i % 4 < 2 ? 'a' : 'b', 1, HOME + 4 + i * 4, 2);
  flag(0, LATER + 1140); she(LATER + 1260, 'none', 1, EXIT, 2);
  const down2 = hoist(LATER + 1260, true, 'cakes', 80); carAt(down2, 1, 'none');
  for (let i = 0; s.now() < down2 - 100 || i < 6; i++) at(i % 2 ? 'dizzy1' : 'dizzy0', 170);
  she(Math.max(down2, s.now() - 40), 'give', -1, FOOT + 10, 1);
  at('up', 420); at('no', 620); she(s.now(), 'wave', -1, FOOT + 10, 1); at('drop', 420); at('sag', 260); at('blink', 160); at('still', 520); she(s.now() - 300, 'stand', -1, FOOT + 10, 1);
  she(0, 'stand', -1, FOOT + 10, 1);

  const crab = s.part(), dur = crab.dur;
  return [
    overhead(clampI(V(-66 + Math.floor(r() * 7) - 3) - (SAGE.w >> 1), 0, w - SAGE.w), 1 + Math.floor(r() * 4), dir, dur, [[planted - 100, 1500], [hit, 1100]]),
    act(GOALS.map((g) => { const p = new Px(11, 13); if (g) p.sprite(g, TIER, 1, 13 - g.length).outline(line); return p; }), inOrder(goal), dur),
    act(cars, inOrder(car), dur), act(lady, inOrder(granAt), dur), nobodyHome(V, dir, start2 + 1700, hit, dur), crab,
  ];
}
/** Where it wanted to get to: nothing yet, the flag and the cake, the flag alone. */
const GOALS: (string[] | null)[] = [
  null, ['...sf....', '...sfff..', '...sfffff', '...sfff..', '...sf....', '...s.....', '...s.....', '.cdsdc...', '.rrrRR...'],
  ['...sf....', '...sfff..', '...sfffff', '...sfff..', '...sf....', '...s.....', '...s.....', '...s.....', '..rsd....'],
];

/* --------------------------------------------------------------- the mountain */
interface Layers { back: Px; mid: Px; front: Px }
interface Scene { l: Layers; parts: Part[]; late: Part[]; r: Dice }
/** The path, a tread every few px, along `up` from x0 to x1: pale stone, and a shadow under it. */
function stairs(px: Px, V: (x: number) => number, up: (x: number) => number, x0: number, x1: number): void {
  for (let x = x0; x <= x1; x++) {
    const y = G - up(x), step = up(x) !== up(x + 1) || (up(x) === up(x + 1) && x % 4 === 0 && up(x) === up(x - 1));
    [SILK[3], SILK[3], step ? SILK[0] : SILK[2], step ? GOLD[0] : SILK[1], GOLD[1], AZURE[0]].forEach((c, i) => px.set(V(x), y + i, c));
  }
}
/** The pavilion on the summit, 26 wide and 27 high: a gold roof with its corners turned up, red posts, a table with a pot of tea. */
function pavilion(px: Px, cx: number, foot: number): void {
  const eave = foot - 15;
  px.rect(cx - 9, eave, 19, 15, SILK[3]).rect(cx - 9, eave, 19, 4, SILK[2]); // open to the light: whoever stands there is seen
  for (const x of [-10, 10]) px.vline(cx + x, eave, 15, x < 0 ? RED[1] : RED[0]);
  px.hline(cx - 10, eave + 1, 21, RED[2]).hline(cx - 10, eave + 2, 21, JADE[1]).set(cx - 8, eave + 3, JADE[1]).set(cx + 8, eave + 3, JADE[1]);
  px.hline(cx - 9, foot - 4, 19, SILK[1]); for (let x = -7; x <= 7; x += 2) px.vline(cx + x, foot - 3, 2, SILK[1]); // a pale railing
  px.hline(cx - 13, foot - 1, 27, SILK[2]).hline(cx - 14, foot, 29, SILK[1]);
  for (let y = 0; y < 9; y++) {
    const hw = Math.round(2 + 11 * (y / 8) ** 1.5);
    for (let x = -hw; x <= hw; x++) px.set(cx + x, eave - 8 + y, y === 8 ? MUM[0] : x < -hw * 0.3 ? (x % 2 ? MUM[2] : MUM[3]) : x % 2 ? MUM[1] : MUM[2]);
  }
  px.set(cx - 14, eave - 1, MUM[1]).set(cx + 14, eave - 1, MUM[0]).set(cx - 13, eave, MUM[1]).set(cx + 13, eave, MUM[0]).set(cx - 14, eave - 2, MUM[2]).set(cx + 14, eave - 2, MUM[1]);
  px.rect(cx - 1, eave - 11, 3, 3, MUM[1]).set(cx, eave - 12, MUM[2]).set(cx, eave - 13, MUM[1]);
}
/**
 * The mountain everybody is on, LEFT to RIGHT about column cx. What does not move of it, and little enough: one face of
 * rock, the path, the pavilion, the hoist. `aside`: there is room for the cake next to it; if not it stands at its foot.
 */
function mountain(s: Scene, cx: number, dir: 1 | -1, aside: boolean): void {
  const { l: { back, mid, front }, late, r } = s, V = (x: number) => cx + dir * x, own = (f: (X: number) => number) => (x: number) => f((x - cx) * dir);
  crag(back, r, V(-21), G - 26, 20, 62, { ramp: paler(0.34), rim: GOLD[3], steep: 1.7, lean: 0.1 * dir, calm: true }); // the peak, in the haze: nobody goes up there
  crag(back, r, V(-41), G - 14, 13, 46, { ramp: paler(0.34), rim: GOLD[3], steep: 1.8, lean: -0.1 * dir, calm: true });
  crag(mid, r, V(-2), top, 48, 62, { cap: own((X) => (X < TURN ? LANDING - 2 : X <= CREST ? upper(X) + 2 : X <= EXIT + 2 ? SUMMIT : 60)), steep: 7, lean: 0, calm: true, sink: 0.7 });
  crag(mid, r, V(-45), top, 9, 36, { cap: own((X) => (X < TURN ? LANDING : upper(X))), steep: 5, lean: 0, calm: true, sink: 0.7 });
  stairs(mid, V, upper, TURN - 15, EXIT); // the landing, the second flight, the summit
  crag(mid, r, V(-16), top, 24, 20, { cap: own((X) => (X < TURN ? 18 : lower(X) - 6)), rim: JADE[3], calm: true });
  stairs(mid, V, lower, TURN, FOOT + 3);
  pavilion(front, V(6), G - SUMMIT - 1);
  const gold = pick(r, [[0, 2, 1], [2, 1, 0], [0, 1, 3], [0, 3, 2]].map((l) => l.map((k) => BLOOMS[k]))); // chrysanthemums, in full flower
  const bed = (x: number, foot: number, big: number) => {
    for (let k = -10; k <= 10; k++) for (let y = 0; y < 5 - Math.abs(k) / 3; y++) front.set(V(x) + k, foot - y, (k + y * 2 + 20) % 3 ? JADE[1] : JADE[0]);
    stem(front, V(x) - 9, foot, 6, 5.4, gold[1]); stem(front, V(x) + 9, foot, 7, 5.4, gold[2]); stem(front, V(x), foot, 12, big, gold[0]);
  };
  if (aside) {
    bed(-34, top, 7.6);
    gao(front, V(LEFT - 21), top, [[18, 7], [12, 7], [6, 6]], 6);
    smoke(late, V(LEFT - 21) - 5, top - 35, { rise: 18, drift: -4, n: 3, dur: 5.2, cols: ['#EDF1F2', '#DAE4E8'] });
  }
  else { gao(front, V(-40), top, [[12, 5], [8, 4], [4, 3]], 3, 2); bed(17, G - 19, 6.8); }
  // the hoist: a post and an arm at the top, a post at the bottom, the rope between
  const [a, b] = [V(RIDE.x0), V(RIDE.x1)], ya = G - SUMMIT - 24, yb = G - 24;
  front.vline(V(EXIT + 1), ya - 1, 25, WOOD[2])
    .vline(V(EXIT + 2), ya - 1, 25, WOOD[1]); for (let x = EXIT; x <= RIDE.x0 + 1; x++) front.set(V(x), ya - 2, WOOD[3]).set(V(x), ya - 1, WOOD[2]);
  front.vline(V(RIGHT - 1), yb - 2, 26, WOOD[2]).vline(V(RIGHT), yb - 2, 26, WOOD[1]); for (let x = RIDE.x1 - 1; x <= RIGHT; x++) front.set(V(x), yb - 2, WOOD[3]);
  front.line(a, ya, b, yb, POLE);
  front.vline(V(50), yb - 1, 3, RED[0])
    .sprite(['g.r.g', '.gyg.', 'rrrrr', 'rrRrr', 'rrrrr', '.rrr.'], DOGWOOD, V(50) - 2, yb + 1); // whoever goes up takes some; whatever comes after them sneezes
}

/* --------------------------------------------------------- round about it */
const COATS: Outfit[] = [
  [AZURE[1], AZURE[0], SILK[3], SLATE[1], SLATE[0]], [JADE[1], JADE[0], MUM[2], WOOD[1], WOOD[0]], [MUM[2], MUM[1], AZURE[1], SLATE[1], SLATE[0]],
  [SILK[2], SILK[0], AZURE[1], SLATE[2], SLATE[1]], [RED[2], RED[1], SILK[3], SLATE[1], SLATE[0]], [AZURE[3], AZURE[2], RED[1], WOOD[2], WOOD[1]],
  [LILAC[1], LILAC[0], SILK[3], SLATE[1], SLATE[0]],
];
const wear = (r: Dice, more: Partial<Who> = {}): Who => who(r, pick(r, COATS), more);
/** Somebody's grandparent. */
const elder = (r: Dice, more: Partial<Who> = {}): Who => who(r, pick(r, COATS), { e: pick(r, [GREY, '#DDE0E8', '#B4B8C4']), ...more });
const beard = (p: Px) => p.sprite(['wwwww', '.www.', '.www.', '..w..'], { w: WHITE }, 5, 9);
const stand = (on: Px, p: Px, x: number, foot = top) => lay(on, p, x, foot - (p.h === 15 ? KID_FEET : FEET));
const add = (s: Scene, type: 'sway' | 'bob' | 'hop' | 'pace', px: Px, x: number, y: number, dur: number, amp?: number) => s.parts.push({
  type, px, x: Math.round(x), y: Math.round(y), dur: T(dur + s.r() * 1.2), delay: T(-s.r() * dur), ...(amp ? { amp } : {}),
});

/** Beds of chrysanthemums, one above the other between rocks, and the one who looks after them. 58 wide. */
function terraces(s: Scene, x0: number, flip: boolean): void {
  const { l: { back, mid, front }, r } = s, X = (x: number, w = 1) => (flip ? x0 + 57 - x - w + 1 : x0 + x),
    kinds = [pick(r, BLOOMS.slice(3)), pick(r, [BLOOMS[1], BLOOMS[2]]), BLOOMS[0], BLOOMS[2], BLOOMS[1]];
  crag(back, r, X(44), top, 14, 48); crag(back, r, X(29), top, 13, 34);
  ([[26, 30, 25], [14, 40, 15], [2, 48, 4]] as const).forEach(([x, w, up], i) => {
    const on = i === 0 ? back : i === 1 ? mid : front;
    for (let k = 0; k < w; k++) for (let y = 0; y < up; y++) on.set(X(x + k), top - y, y === up - 1 ? GOLD[3] : (k + ((y / 3) | 0) * 3) % 7 === 0 || y % 3 === 0 ? SILK[0] : SILK[1]);
    for (let k = 1; k < w - 1; k++) { const h = 2 + ((k * 7 + i) % 3); on.vline(X(x + k), top - up - h + 1, h, k % 3 ? JADE[1] : JADE[0]); }
    if (i === 2) for (let k = 6, n = 0; k < w - 4; k += 9, n++) stem(on, X(x + k), top - up, 4 + (n % 2) * 3, 5.4, kinds[n % 3 === 1 ? 3 : 2]);
    else for (let k = 2; k < w - 1; k += 4) { mum(on, X(x + k), top - up - 3 - Math.floor(r() * 3), 5, kinds[i]); if (k + 2 < w - 2) mum(on, X(x + k + 2), top - up - 1, 3, kinds[i]); }
  });
  const p = person(elder(r, { h: SILK[1], H: SILK[0], t: JADE[1] }), {
    head: 'straw', body: 'apron', right: 'fore', beside: 9, line,
    extra: (q) => q.rect(14, 11, 5, 4, AZURE[2]).hline(14, 11, 5, AZURE[3]).line(19, 12, 21, 10, AZURE[1]).line(13, 9, 17, 9, AZURE[1]).set(13, 10, AZURE[1]),
  });
  stand(front, flip ? flipped(p) : p, flip ? X(0) - 21 : X(0) - 2);
  s.parts.push(...[0, 1, 2].map((of): Part => {
    const w = new Px(5, 9);
    [[0, 0], [1, 2], [3, 3], [2, 5], [4, 6], [3, 8]].forEach(([x, y], i) => { if (i % 3 === of || (i + 1) % 3 === of) w.set(x, y, AZURE[2]); });
    return { type: 'frame', px: flip ? flipped(w) : w, x: flip ? X(0) - 25 : X(0) + 20, y: top - 6, of, n: 3, dur: 0.8 };
  }));
}

const CAKES = [
  ['..sf..', '..sfff', '..s...', '.cdcn.', '.rrRR.', 'cnccdc', 'rrrRRR', 'CCCCCC'],
  ['..sj..', '..sjjj', '..s...', '.cncd.', '.rrRR.', 'cdccnc', 'rrrRRR', 'CCCCCC'],
  ['..sh..', '..shhh', '..s...', '.cdcd.', '.rrRR.', 'cncdcc', 'rrrRRR', 'CCCCCC'],
];
const APE = { m: '#A98B6A', M: '#8C7054', f: '#F3D6B4', k: INK, w: SILK[3], y: MUM[2] };
/** Chongyang cakes, steamed, stacked and flagged; two monkeys from the mountain help themselves. 60 wide. */
function bakery(s: Scene, x0: number): void {
  const { l: { back, mid, front }, parts, late, r } = s, m = x0 + 29, roof = top - 41;
  for (const x of [m - 21, m + 21]) back.vline(x, roof + 3, 39, WOOD[2]).vline(x + 1, roof + 3, 39, WOOD[0]);
  for (let y = 0; y < 9; y++) for (let x = -20 - y / 2; x <= 22 + y / 2; x++) back.set(m + x, roof + y, Math.floor((x + 60) / 6) % 2
    ? (y === 0 ? AZURE[3] : AZURE[2])
    : y === 0 ? WHITE : SILK[2]);
  for (let x = -24; x <= 26; x++) if ((x + 60) % 6 < 5) back.vline(m + x, roof + 9, (x + 60) % 6 > 0 && (x + 60) % 6 < 4 ? 3 : 2, Math.floor((x + 60) / 6) % 2 ? AZURE[1] : SILK[1]);
  stand(back, person(wear(r, { h: WHITE, H: SILK[1], t: AZURE[1] }), { head: 'scarf', body: 'apron', face: 'laugh', left: 'reach', right: 'fore', line }), m - 1, top - 11);
  mid.rect(m - 19, top - 11, 40, 2, WOOD[3])
    .hline(m - 19, top - 9, 40, WOOD[1]); for (let x = -18; x < 20; x++) mid.vline(m + x, top - 9, 9, x % 5 === 0 ? JADE[1] : JADE[2]); for (let x = -16; x < 19; x += 5) mum(mid, m + x, top - 5, 3, BLOOMS[0]);
  const [c0, c1] = shuffled(r, CAKES); front.sprite(c0, TIER, m - 21, top - 19).sprite(c1, TIER, m + 5, top - 19);
  gao(front, m - 5, top - 11, [[8, 4], [5, 4]], 3, 2);
  for (let i = 0; i < 4; i++) front.rect(m + 10, top - 14 - i * 3, 11, 3, i % 2 ? GOLD[2] : GOLD[1])
    .hline(m + 10, top - 12 - i * 3, 11, GOLD[0]).set(m + 13, top - 14 - i * 3, GOLD[3]).set(m + 17, top - 14 - i * 3, GOLD[3]);
  smoke(late, m + 14, top - 26, { rise: 18, drift: 5, n: 3, dur: 5, cols: ['#EEF3F2', '#DCE7EA'] });
  const sat = inked(['..mmmm..', '.mmmmmm.', 'mmfkfkmm', '.mffffm.', '..mffm..', '.mmwwmm.', 'mmmyywmm', '.mmmmmm.', 'ffm..mff'], APE),
    hung = inked(['...m..', '..m...', '..m...', '...m..', '.mmmm.', '.mmMmm', '.mmmmm', 'mm.mmm', 'mfkfkm', 'mffffm', 'm.ff.m', 'f....f'], APE);
  add(s, 'bob', sat, m - 14 + Math.floor(r() * 10), roof - 9, 1.4); add(s, 'sway', hung, m - 23, roof + 8, 2.6, 2);
  const k = kid(wear(r), { head: pick(r, ['buns', 'tuft', 'tails'] as const), body: 'jacket', face: 'up', left: 'wave', right: 'down', line });
  parts.push({ type: 'hop', px: k, x: m + 20, y: top - KID_FEET, dur: T(2.6 + r()), delay: T(-r() * 2) });
}

/** Two old men over a chessboard since this morning, and those who know better. 56 wide. */
function chess(s: Scene, x0: number): void {
  const { l: { back, mid, front }, r } = s, m = x0 + 28;
  pine(back, r, x0 + 6, top, 46, 13);
  stand(back, person(elder(r), { head: 'bare', body: 'jacket', face: 'laugh', left: 'hip', right: 'fore', line, extra: beard }), m - 13, top - 4);
  stand(back, person(elder(r), { head: 'bun', body: 'jacket', face: 'smile', left: 'hold', right: 'out', line }), m + 1, top - 4);
  mid.rect(m - 7, top - 8, 15, 2, SLATE[2]).hline(m - 7, top - 8, 15, '#C6D3DF').rect(m - 3, top - 6, 7, 6, SLATE[2]).vline(m + 3, top - 6, 6, SLATE[1]).rect(m - 5, top, 11, 1, SLATE[1]);
  mid.hline(m - 5, top - 9, 11, GOLD[2]); for (const x of [-4, -1, 2, 4]) mid.set(m + x, top - 10, x % 2 ? RED[1] : AZURE[0]);
  for (const x of [m - 20, m + 12]) mid.rect(x, top - 4, 9, 5, SLATE[2]).hline(x, top - 4, 9, '#C6D3DF').hline(x, top - 1, 9, SLATE[1]);
  const seat = (left: 'down' | 'hold', face: 'smile' | 'up') => person(elder(r), { head: 'bare', body: 'sit', face, left, right: 'fore', line, extra: beard });
  lay(front, seat('hold', 'smile'), m - 23, top - 18); add(s, 'bob', flipped(seat('down', 'up')), m + 9, top - 18, 2.6);
  clump(front, r, x0 + 1, top, 9, BLOOMS.slice(0, 3));
}

const BIRD = { w: PLUME, W: '#D3DFEA', k: QUILL, r: RED[1], b: GOLD[1], l: QUILL };
const CRANE = [
  [
    '..........rr....', '.........kwwbbb.', '.........kww....', '.........kk.....', '..........kk....', '..........kk....', '.........kw.....',
    '....wwwwwww.....', '..wwwwwwwww.....', '.wwwWwwwwww.....', 'kkwwwWWwww......', 'kkkwwwwww.......', '.kk...l..l......', '......l..l......',
    '......l..l......', '......l..l......', '......l..l......', '.....ll.ll......',
  ],
  [
    '................', '................', '................', '................', '....wwwwww......', '..wwwwwwwwwkk...', '.wwwWwwwwwwwkk..',
    'kkwwwWWwwww..kk.', 'kkkwwwwww....kw.', '.kk...l..l..kwww', '......l..l..rrwb', '......l..l.....b', '......l..l......', '......l..l......',
    '......l..l......', '......l..l......', '......l..l......', '.....ll.ll......',
  ],
];
const DANCER = [
  'kk....kk............', 'kwww..kwww..........', '.wWww..wWww....rr...', '..wWww.wWwww..kwwbb.', '...wwwwwwwww..kww...', '....wwwwwwwww.kk....',
  '......wwwwwwwkk.....', '.kkwwwwwwwwwww......', 'kkkwwwwwwwwww.......', '.kk..wwwwwww........', '........l.l.........', '........l..ll.......',
  '........l....l......', '........l..ll.......', '........l...........', '........l...........', '.......ll...........',
];
/** A grandmother takes the picture of her life; the best of the cranes is behind her. 76 wide. */
function cranes(s: Scene, x0: number, flip: boolean): void {
  const { l: { back, mid, front }, r } = s,
    put = (on: Px, p: Px, x: number, y: number) => lay(on, flip ? flipped(p) : p, flip ? x0 + 76 - x - p.w : x0 + x, y),
    X = (x: number) => (flip ? x0 + 75 - x : x0 + x);
  crag(back, r, X(63), top, 13, 27); crag(back, r, X(49), top, 10, 13);
  const pool = new Px(42, 4); pool.ellipse(21, 2, 20.5, 2, AZURE[3]).ellipse(19, 1.6, 13, 1.1, AZURE[4]); put(front, pool, 34, top - 1);
  put(front, inked(CRANE[1], BIRD), 39, top - 17);
  const d = inked(DANCER, BIRD); add(s, 'hop', flip ? flipped(d) : d, flip ? x0 + 76 - 54 - d.w : x0 + 54, top - 17, 3.4);
  const cam = person(elder(r, { h: SILK[2], H: SILK[1] }), {
    head: 'straw', body: 'jacket', left: 'down', right: 'fore', beside: 10, line,
    over: (q) => q.line(17, 10, 14, 16, POLE)
      .line(17, 10, 20, 16, POLE).vline(17, 10, 7, POLE).rect(14, 6, 6, 4, QUILL).rect(20, 7, 2, 2, SLATE[2]).rect(15, 5, 2, 1, QUILL)
      .set(15, 7, WHITE),
  });
  put(mid, cam, 12, top - FEET);
  add(s, 'bob', flip ? flipped(inked(CRANE[0], BIRD)) : inked(CRANE[0], BIRD), flip ? x0 + 76 - 18 : x0, top - 17, 2.2);
}

/** A pine that leans over far enough for a swing. Grandfather's turn. 60 wide. */
function swing(s: Scene, x0: number, dur: number, flip: boolean): void {
  const { l: { back, front }, parts, r } = s, X = (x: number, w = 1) => (flip ? x0 + 59 - x - w + 1 : x0 + x);
  crag(back, r, X(8), top, 10, 17);
  pine(back, r, X(8), top - 6, 50, flip ? -22 : 22);
  back.line(X(22), top - 45, X(53), top - 41, WOOD[1]).line(X(22), top - 44, X(53), top - 40, WOOD[0]);
  const old = elder(r), rope = 27, P = { x: 26, y: 1 }, list = [-2, -1, 0, 1, 2].map((k) => {
    const p = new Px(52, 45), a = k * 0.27, sx = P.x + Math.sin(a) * rope, sy = P.y + Math.cos(a) * rope;
    p.line(P.x - 4, P.y, sx - 4, sy, WOOD[2]).line(P.x + 4, P.y, sx + 4, sy, WOOD[2]);
    const man = person(old, { head: 'bare', body: 'sit', face: Math.abs(k) === 2 ? 'laugh' : 'smile', left: 'up', right: 'up', line, extra: beard });
    lay(p, man, Math.round(sx) - WAIST, Math.round(sy) - 14); p.hline(sx - 5, sy + 1, 11, WOOD[1]);
    return p;
  });
  const beats: Beat[] = [], bx = X(42) - P.x, by = top - 42; let t = 0;
  for (let i = 0; t < dur * 1000 - 400; i++) { const k = [0, 1, 2, 3, 4, 3, 2, 1][i % 8]; beats.push([Math.round(t), bx, by, k]); t += k === 0 || k === 4 ? 460 : 250; }
  parts.push(act(list, beats, dur));
  const c = kid(wear(r), {
    head: pick(r, ['cap', 'tuft', 'tails'] as const), body: 'jacket', face: 'laugh', right: 'fore', left: 'down', line,
  }); stand(front, flip ? flipped(c) : c, X(16, 13));
}

/** Water coming down between two rocks, and a bridge made of steps. 60 wide. */
function fall(s: Scene, x0: number): void {
  const { l: { back, mid, front }, parts, late, r } = s, m = x0 + 30;
  crag(back, r, m - 13, top, 16, 60, { steep: 3 }); crag(back, r, m + 15, top, 14, 48, { steep: 3 });
  const y0 = top - 42, wide = (y: number) => 3 + Math.floor((y - y0) / 14);
  for (let y = y0; y <= top - 3; y++) for (let x = -wide(y); x <= wide(y); x++) mid.set(m + x, y, (x * 5 + 40) % 7 < 2 ? AZURE[3] : (x + 20) % 3 === 0 ? AZURE[4] : WHITE);
  crag(mid, r, m - 17, top, 11, 20); crag(mid, r, m + 19, top, 12, 14);
  for (let y = 0; y < 5; y++) front.hline(m - 24 + y, top - 3 + y, 49 - y * 2, y === 0 ? WHITE : y % 2 ? AZURE[4] : AZURE[3]);
  for (let of = 0; of < 3; of++) {
    const p = new Px(13, 40);
    for (let i = 0; i < 9; i++) { const x = (i * 5 + 2) % 11, y = (i * 13 + of * 7) % 34; if (Math.abs(x - 6) <= wide(y0 + y)) p.vline(x, y, 5, i % 3 ? WHITE : AZURE[2]); }
    parts.push({ type: 'frame', px: p, x: m - 6, y: y0 + 1, of, n: 3, dur: 0.6 });
  }
  smoke(late, m - 5, top - 5, { rise: 10, drift: 5, n: 3, dur: 3.6, cols: [WHITE, AZURE[4]] }); smoke(late, m + 6, top - 5, { rise: 9, drift: -5, n: 3, dur: 4.1, cols: [WHITE, AZURE[4]] });
  const arch = (x: number) => 6 + Math.round(5 * Math.sqrt(Math.max(0, 1 - ((x - m) / 24) ** 2)) * 1); // up one side and down the other
  for (let x = m - 23; x <= m + 23; x++) {
    const y = top - arch(x) + 4;
    front.set(x, y, SILK[3]).set(x, y + 1, SILK[1]).set(x, y + 2, (x - m + 40) % 5 === 0 ? WOOD[0] : SILK[0]);
    if ((x - m + 24) % 11 === 0) front.vline(x, y - 5, 5, RED[1]);
  }
  add(s, 'pace', person(wear(r), {
    head: pick(r, ['cap', 'knit', 'flower'] as const), body: 'jacket', face: 'laugh', left: 'wave', right: 'down', line,
  }), m - 9 + Math.floor(r() * 6), top - 7 - FEET, 4);
}

/** Forty years married, one song. 38 wide. */
function bench(s: Scene, x0: number): void {
  const { l: { mid, back }, parts, late, r } = s, m = x0 + 19;
  clump(back, r, x0 + 1, top, 36, shuffled(r, BLOOMS).slice(0, 2));
  mid.rect(m - 15, top - 13, 31, 2, WOOD[2])
    .rect(m - 15, top - 9, 31, 2, WOOD[2]).rect(m - 16, top - 5, 33, 2, WOOD[3]).hline(m - 16, top - 3, 33, WOOD[1]); for (const x of [m - 14, m + 13]) mid.vline(x, top - 14, 15, WOOD[1])
      .vline(x + 1, top - 14, 15, WOOD[0]);
  const p = new Px(32, 18), sit = (o: Who, bun: boolean, x: number, turn: boolean) => {
    const q = person(o, { head: bun ? 'bun' : 'cap', body: 'sit', face: 'laugh', left: turn ? 'down' : 'hold', right: 'down', line });
    lay(p, turn ? flipped(q) : q, x, 0);
  };
  sit(elder(r), true, 2, false); sit(elder(r, { h: SLATE[2], H: SLATE[1] }), false, 14, true);
  p.rect(12, 7, 2, 3, RED[1]).rect(17, 7, 2, 3, RED[1]).vline(13, 10, 3, INK).vline(17, 10, 3, INK).hline(14, 13, 3, INK).rect(14, 14, 3, 3, AZURE[2]); // one ear each
  parts.push({ type: 'bob', px: p, x: m - 16, y: top - 18, dur: 1.2 });
  [0, 1].forEach((i) => late.push({
    type: 'puff', px: one([['.aaa', '.a.a', 'aa.a', '..aa'], ['.aa', '.a.', 'aa.', 'aa.']][i], { a: AZURE[1] }), x: m - 2 + i * 5, y: top - 19,
    rise: 15, drift: i ? -6 : 6, dur: 5, delay: -2.5 * i, at: 0.3 + i * 0.3,
  }));
}

/** Dogwood berries, a sprig for everybody. 46 wide. */
function dogwood(s: Scene, x0: number): void {
  const { l: { back, front }, r } = s, cx = x0 + 11;
  for (const [dx, up] of [[-7, 22], [-2, 29], [4, 26], [9, 19]] as const) {
    back.line(cx, top, cx + dx, top - up, WOOD[1]);
    back.set(cx + 1, top - 2, WOOD[0]);
    for (let i = 0; i < 9; i++) {
      const k = 0.35 + (i / 9) * 0.7, x = cx + dx * k + (i % 2 ? -3 : 3), y = top - up * k;
      back.sprite(i % 2 ? ['.ab', 'ab.'] : ['ba.', '.ba'], { a: JADE[1], b: JADE[2] }, Math.round(x) - 1, Math.round(y));
      if (i % 3 === 1 || i > 6) back.rect(Math.round(x) + (i % 2 ? 1 : -1), Math.round(y) - 1, 2, 2, RED[1]).set(Math.round(x) + (i % 2 ? 1 : -1), Math.round(y) - 1, RED[2]);
    }
  }
  const sprig = (p: Px, x: number, y: number) => p.sprite(['.r.r', 'rgr.', '.g..'], { r: RED[1], g: JADE[1] }, x, y);
  stand(front, person(elder(r), { head: 'bun', body: 'skirt', face: 'laugh', right: 'reach', left: 'down', beside: 4, line, extra: (p) => sprig(p, 13, 5) }), x0 + 15);
  const k = who(r, pick(r, COATS)); stand(front, kid(k, { head: 'buns', body: 'jacket', face: 'up', left: 'hold', right: 'hold', line, extra: (p) => sprig(p, 5, 1) }), x0 + 32);
}

const KITE = [
  '............aa............', '...........abba...........', 'c....w.....abba.....w....c', 'cc.wwwww...awwa...wwwww.cc',
  '.cwwbwwwwwwwwwwwwwwwwbwwc.', '..wwbbwwwwbwwwwbwwwwbbww..', '...cwwbbwwbbwwbbwwbbwwc...', '....ccwwwwwbwwbwwwwwcc....',
  '......cccwwwwwwwwccc......', '.........cwwwwwwc.........', '..........wwbbww..........', '.........dd.bb.dd.........',
  '........dd..bb..dd........', '.......dd...bb...dd.......',
];
/** An old man will not hand over the kite. 28 wide on the ground, the kite above it; `low`: how far up there is room. */
function kite(s: Scene, x0: number, w: number): void {
  const { l: { front }, parts, r } = s, hand = [x0 + 14, top - 9], kx = clampI(x0 + 4 + r() * 14, 1, Math.max(1, w - 30)), ky = -6 - Math.floor(r() * 20), left = Math.min(kx, hand[0]) - 1;
  const p = new Px(Math.max(kx + 28, hand[0] + 2) - left, hand[1] - ky + 2), tie = [kx + 14 - left, 12];
  for (let i = 0; i <= 70; i++) { const t = i / 70; p.set(tie[0] + (hand[0] - left - tie[0]) * t, tie[1] + (hand[1] - ky - tie[1]) * t + 14 * t * (1 - t), '#8AA0B8b0'); }
  lay(p, inked(KITE, { a: RED[1], b: AZURE[2], w: PLUME, c: QUILL, d: MUM[1] }), kx - left, 0);
  parts.push({ type: 'sway', px: p, x: left, y: ky, amp: 2, dur: T(3.4 + r() * 1.4), delay: T(-r() * 4) });
  stand(front, person(elder(r), { head: 'cap', body: 'jacket', face: 'up', left: 'down', right: 'wave', line }), x0);
  add(s, 'hop', kid(wear(r), { head: pick(r, ['buns', 'tuft', 'knit'] as const), body: 'jacket', face: 'laugh', left: 'up', right: 'up', line }), x0 + 14, top - KID_FEET, 2.2);
}

const GOAT = [
  '..........h.h..', '.........h.h...', '.........www...', '.t.....wwwkww..', '.wwwwwwwwwwwww.', '.wwwwwwwwww.b..', '.wWwwwwwwww.b..',
  '..wwwwwwww.....', '..ww....ww.....', '..w.w...w.w....', '..w.w...w.w....', '..k.k...k.k....',
];
/** A goat where no goat should be able to stand. 30 wide. */
function goat(s: Scene, x0: number): void {
  const { l: { back, mid }, r } = s, h = 24 + Math.floor(r() * 10), m = x0 + 15;
  crag(back, r, m, top, 12, h, { steep: 1.6, lean: 0 }); crag(mid, r, m + (r() < 0.5 ? -7 : 7), top, 9, 13);
  mid.rect(m - 6, top - h + 3, 13, 2, GOLD[3]).hline(m - 5, top - h + 5, 11, AZURE[2]);
  const g = inked(GOAT, { w: SILK[3], W: SILK[1], h: SLATE[1], k: SLATE[0], t: SILK[1], b: SILK[1] }); add(s, 'hop', r() < 0.5 ? g : flipped(g), m - 8, top - h - 10, 5);
}

/** A grandfather who carries nothing but his grandson. 22 wide. */
function shoulders(s: Scene, x0: number, flip: boolean): void {
  const { r } = s, both = new Px(17, 30), child = kid(wear(r), { head: 'tuft', body: 'jacket', face: 'laugh', left: 'wave', right: 'wave', line });
  lay(both, person(elder(r), { head: 'bare', body: 'jacket', face: 'laugh', left: 'up', right: 'up', line, extra: (p) => p.sprite(['.www.', '.www.'], { w: WHITE }, 5, 10) }), 1, 12);
  for (let y = 0; y < 13; y++) for (let x = 0; x < 13; x++) both.set(2 + x, 2 + y, child.get(x, y));
  add(s, 'pace', flip ? flipped(both) : both, x0 + 2, top - 28, 3);
}
/** A student with everything in the backpack, who has not even started yet. 26 wide. */
function packed(s: Scene, x0: number, flip: boolean): void {
  const p = new Px(21, 23);
  p.rect(1, 4, 10, 17, AZURE[2])
    .rect(1, 4, 2, 17, AZURE[3]).rect(9, 5, 2, 16, AZURE[1]).rect(2, 13, 7, 6, AZURE[1]).hline(2, 13, 7, MUM[2]).hline(1, 9, 10, AZURE[1])
    .set(5, 10, MUM[2]).set(5, 9, MUM[2]); // the pack
  p.rect(0, 1, 12, 3, MUM[1]).hline(0, 1, 12, MUM[2]).rect(0, 2, 2, 1, MUM[0]).rect(10, 2, 2, 1, MUM[0]).rect(0, 18, 2, 3, SLATE[2]).outline(line); // a mat on top, a cup at the side
  lay(p, person(who(s.r, [JADE[1], JADE[0], SILK[2], SLATE[1], SLATE[0]]), { head: 'bare', body: 'sit', face: 'laugh', left: 'down', right: 'fore', line }), 5, 5);
  p.sprite(['a.', 'ab'], { a: AZURE[3], b: AZURE[1] }, 18, 9).sprite(['a', 'b'], { a: AZURE[3], b: AZURE[1] }, 17, 5);
  add(s, 'bob', flip ? flipped(p) : p, x0 + 2, top - 21, 2.2);
}

/* ------------------------------------------------------------ the old story */
// Huan Jing's teacher Fei Changfang, who lives in a gourd, told him: on the ninth of the ninth something bad comes to your
// house. Sew dogwood into pouches, tie them on, go up a hill, all of you. This time the animals come too, and the plague,
// which is small and catches colds, finds nobody at home.
const IMP = ['#6F668C', '#9389AC', '#B4ABC7'], PUFF = ['#B9B0CBb0', '#D5CFE0a0'];
const DOGWOOD = { r: RED[1], R: RED[0], g: JADE[1], y: MUM[1] };
/** Dogwood in a pouch, as it is tied to an arm. */
const badge = (p: Px, x: number, y: number) => p.sprite(['g.g', 'ryr', 'rrr', 'RrR'], DOGWOOD, x, y);
const GOURD = ['...r...', '..mlm..', '..mmd..', '...m...', '..rrr..', '.mlmmd.', 'mllmmmd', 'mlkkmmd', 'mmkkmmd', 'mmkkmmd', '.mmmdd.'];
const FLIER = [
  '..........................rr.....', '.........................kwwbbb..', '........................kkw......', '.......................kkk.......',
  '......wwwwwwwwwwwww...kkk........', 'kk..wwwwwwwwwwwwwwwwwkkk.........', '.kkkwwwwwwwwwwwwwwwwwkk..........', '..kkkwwwwwwwwwwwwwww.............',
  '.lll..wWWWWWWWWWww...............', 'lll....lWWWWWW...................',
];
const WINGS = {
  up: ['k.............', 'kk............', 'kkww..........', '.kkwww........', '.kkwwwww......', '..kkwwwwww....', '...kwwWwwwww..', '....wwwWwwwww.', '.....wwwWWwwww', '........wwwwww'],
  level: ['kkk...........', '.kkkwwwwwwwww.', '..kkwwwwwwwwww', '....kkWWWwwwww', '........kWWWww'],
  down: ['wwwwwwwwww', 'wwwWwwwwww', '.wwwWwwww.', '.kwwwWwww.', '..kkwwww..', '...kkkw...', '....kk....'],
};
const SAGE = { w: 38, h: 44 };
/** Fei Changfang on his crane, the gourd under it, on the way to the right. `arm`: he points up the hill, or shakes his whisk. */
function sage(wing: keyof typeof WINGS, arm: 'point' | 'shake0' | 'shake1'): Px {
  const o = new Px(SAGE.w, SAGE.h), sheet = (f: (p: Px) => void) => { const p = new Px(o.w, o.h); f(p); p.outline(line); lay(o, p, 0, 0); };
  sheet((p) => { if (wing === 'up') p.sprite(WINGS.up, BIRD, 1, 17); });
  sheet((p) => p.vline(26, 29, 4, WOOD[1]).sprite(GOURD, { l: MUM[3], m: MUM[2], d: MUM[1], r: RED[1], k: WOOD[0] }, 23, 32));
  sheet((p) => p.sprite(FLIER, BIRD, 4, 24));
  const he = who(() => 0.3, [LILAC[0], '#8A6EAC', GOLD[2], LILAC[1], LILAC[0]], { e: '#E3E8EF' });
  lay(o, person(he, {
    head: 'bare', body: 'sit', face: arm === 'point' ? 'smile' : 'laugh', left: arm === 'point' ? 'hip' : 'wave',
    right: arm === 'point' ? 'reach' : 'fore', line,
    extra: (p) => p.sprite(['wwwww', 'wwwww', '.www.', '.www.', '..w..', '..w..'], { w: WHITE }, 5, 9),
  }), 9, 14);
  sheet((p) => p.sprite([
    '..hhhH..', '.hhghhH.', '.hhghhH.', '.hhghhH.', '..hghH..', '..hghH..', 'yyhghHyy', '..hhhH..',
  ], { h: JADE[1], H: JADE[0], g: MUM[2], y: MUM[1] }, 13, 11)); // as tall as they come, a pin through it
  const hair = { w: '#D8E2EC', W: SLATE[2], k: SLATE[1] }; // the whisk, over his shoulder or through the air: a tail of white horsehair
  if (arm === 'point') o.line(12, 25, 8, 17, WOOD[0]).sprite(['..kkW.', '.kWwW.', 'WwwW..', 'WwWw..', 'WwWw..', '.WwW..', '.WwW..', '..W...'], hair, 4, 15);
  else if (arm === 'shake0') o.line(10, 21, 8, 13, WOOD[0]).sprite(['WW.....', 'wwWWk..', 'WWwwWkk', '..WWwWk', '....WW.'], hair, 1, 10);
  else o.line(10, 21, 9, 12, WOOD[0]).sprite(['....WWW', '.kWWwww', 'kkwwWWW', 'kWWW...', '.W.....'], hair, 9, 8);
  sheet((p) => { if (wing !== 'up') p.sprite(WINGS[wing], BIRD, wing === 'down' ? 9 : 1, wing === 'down' ? 30 : 27); });
  if (arm !== 'point') for (const [x, y] of arm === 'shake0' ? [[3, 7], [14, 5], [24, 9]] : [[8, 4], [20, 5], [28, 13]]) o.sprite(['.a.', 'aba', '.a.'], { a: MUM[1], b: MUM[3] }, x, y);
  return o;
}
/** He is there all the time, and has his say at `moments`. (x, y): the corner of the drawing. */
function overhead(x: number, y: number, dir: 1 | -1, dur: number, moments: [from: number, ms: number][]): Part {
  const wings = ['up', 'level', 'down'] as const, arms = ['point', 'shake0', 'shake1'] as const,
    list = arms.flatMap((a) => wings.map((k) => { const p = sage(k, a); return dir > 0 ? p : flipped(p); }));
  const beats: Beat[] = [], stroke = [[0, -1], [1, 0], [2, 1], [1, 0]], glide = [0, 1, 2, 1];
  for (let t = 0, i = 0; t < dur * 1000 - 130;) {
    const next = moments.find(([a]) => a > t)?.[0] ?? dur * 1000, busy = moments.some(([a, ms]) => t >= a && t < a + ms), k = i % 12,
      flap = busy || k < 8, [wing, dy] = flap ? stroke[i % 4] : [1, glide[k - 8]];
    beats.push([Math.round(t), x, y + dy, (busy ? 1 + (i % 2) : 0) * 3 + wing]);
    t = Math.min(t + (flap ? 165 : 950), next > t + 60 ? next : 1e9); i++;
  }
  return act(list, beats, dur);
}

type Mood = { eyes?: 'left' | 'right' | 'up' | 'shut' | 'wide' | 'half'; mouth?: 'sulk' | 'o' | 'yell' | 'flat'; arms?: 'down' | 'up' | 'cross' | 'out'; legs?: 'stand' | 'a' | 'b' | 'sit' | 'air'; more?: (p: Px) => void };
const ILL = { w: 21, h: 23, mid: 10, feet: 21 }, LID = '#544B70';
/** The plague: a small purple-grey ball with two horns, cross rather than wicked. It looks to the left. */
function plague({ eyes = 'left', mouth = 'sulk', arms = 'down', legs = 'stand', more }: Mood = {}): Px {
  const p = new Px(ILL.w, ILL.h), m = ILL.mid, cy = legs === 'sit' ? 17 : 15, [d, b, l] = IMP;
  for (const s of [-1, 1]) p.set(m + s * 3, cy - 5, l).set(m + s * 4, cy - 5, d).set(m + s * 4, cy - 6, d);
  for (const [x, w, h] of {
    stand: [[-3, 2, 2], [2, 2, 2]], a: [[-4, 2, 2], [2, 2, 1]], b: [[-2, 2, 1], [3, 2, 2]], air: [[-4, 2, 1], [3, 2, 1]],
    sit: [[-5, 3, 1], [3, 3, 1]],
  }[legs]) p.rect(m + x, legs === 'sit' ? 21 : 20, w, h, d);
  for (let y = -4; y <= 4; y++) for (let x = -5; x <= 5; x++) if ((x / 5.5) ** 2 + (y / 4.6) ** 2 <= 1) p.set(m + x, cy + y, x + y < -4 ? l : x + y > 3 ? d : b);
  for (const s of [-1, 1]) for (const [x, y] of { down: [[6, 1], [6, 2]], up: [[6, -1], [7, -2], [7, -3]], out: [[6, 0], [7, 0]], cross: [] }[arms]) p.set(m + s * x, cy + y, d);
  p.outline((c) => (c === d ? LID : '#6A6088'));
  for (const s of [-1, 1]) { // brows that meet, and the eyes under them
    const x = s < 0 ? m - 4 : m + 1, look = eyes === 'left' || eyes === 'half' ? 0 : 1;
    if (eyes === 'shut') p.hline(x, cy, 2, INK); else p.rect(x, cy - (eyes === 'half' ? 0 : 1), 2, eyes === 'half' ? 1 : 2, WHITE)
      .set(x + (eyes === 'wide' ? (s < 0 ? 1 : 0) : look), cy - (eyes === 'up' ? 1 : 0), INK);
    if (eyes === 'left' || eyes === 'right' || eyes === 'half') p.set(x + (s < 0 ? 0 : 1), cy - 2, LID).set(x + (s < 0 ? 1 : 0), cy - 1, LID);
  }
  if (mouth === 'sulk') p.hline(m - 2, cy + 2, 3, LID)
    .set(m - 3, cy + 3, LID).set(m + 1, cy + 3, LID); else if (mouth === 'o') p.rect(m - 2, cy + 2, 2, 2, LID); else if (mouth === 'yell') p.rect(m - 3, cy + 1, 4, 3, LID)
      .hline(m - 2, cy + 3, 2, RED[2]); else p.hline(m - 2, cy + 2, 3, LID);
  if (arms === 'cross') p.hline(m - 4, cy + 4, 7, d).set(m - 5, cy + 3, d).set(m + 3, cy + 3, d);
  more?.(p);
  return p;
}
const cloudlet = (R: number): Px => {
  const p = new Px(ILL.w, ILL.h);
  for (const [x, y, k] of [[-5, 1, 0.7], [0, -2, 1], [5, 0, 0.75], [1, 3, 0.8]]) for (let j = -8; j <= 8; j++) for (let i = -8; i <= 8; i++) if (i * i + j * j <= (R * k) ** 2) {
    const X = ILL.mid + Math.round((x * R) / 5) + i, Y = 14 + Math.round((y * R) / 5) + j;
    if (X > 0 && X < ILL.w - 1 && Y > 0 && Y < ILL.h - 1) p.set(X, Y, i + j < 0 ? PUFF[1] : PUFF[0]);
  }
  return p;
};
const quarter = (p: Px, k: number): Px => {
  const o = new Px(p.w, p.h), c = ILL.mid, cy = 14;
  for (let y = 0; y < p.h; y++) for (let x = 0; x < p.w; x++) {
    let [X, Y] = [x - c, y - cy];
    for (let i = 0; i < k; i++) [X, Y] = [Y, -X];
    const v = X + c > 0 && X + c < p.w - 1 && Y + cy > 0 && Y + cy < p.h ? p.get(X + c, Y + cy) : null;
    if (v) o.set(x, y, v);
  }
  return o;
};
/** It turns up at `from` where everybody has just left, and stays until `hit`, when something comes rolling down the hill. */
function nobodyHome(V: (x: number) => number, dir: 1 | -1, from: number, hit: number, dur: number): Part {
  const spit = (p: Px) => { for (const [x, y] of [[1, 17], [2, 14], [3, 19], [4, 16], [1, 20]]) p.set(x, y, AZURE[2]); };
  const looks = {
    none: new Px(ILL.w, ILL.h), puff0: cloudlet(3), puff1: cloudlet(5), here: plague(), left: plague({ arms: 'out' }), right: plague({ eyes: 'right', arms: 'out', mouth: 'flat' }), blink: plague({ eyes: 'shut' }), a: plague({ legs: 'a', arms: 'out' }), b: plague({ legs: 'b' }), ra: flipped(plague({ legs: 'a', arms: 'out' })), rb: flipped(plague({ legs: 'b' })),
    fist0: plague({ eyes: 'up', mouth: 'yell', arms: 'up' }), fist1: plague({ eyes: 'up', mouth: 'yell', arms: 'out' }), sniff: plague({ eyes: 'up', mouth: 'flat' }), ah: plague({ eyes: 'shut', mouth: 'o', arms: 'out' }), choo: plague({
      eyes: 'shut', mouth: 'yell', legs: 'air', arms: 'up', more: spit,
    }),
    sulk: plague({ eyes: 'half', arms: 'cross', legs: 'sit' }), sulk2: plague({ eyes: 'shut', arms: 'cross', legs: 'sit' }), side: plague({ eyes: 'right', arms: 'cross', legs: 'sit' }), eh: plague({
      eyes: 'wide', mouth: 'o', arms: 'up', more: (p) => p.sprite(['k', 'k', 'k', '.', 'k'], { k: INK }, ILL.mid, 3),
    }),
    t1: quarter(plague({ eyes: 'wide', mouth: 'yell', arms: 'out', legs: 'air' }), 1), t2: quarter(plague({ eyes: 'wide', mouth: 'yell', arms: 'out', legs: 'air' }), 2), t3: quarter(plague({ eyes: 'wide', mouth: 'yell', arms: 'out', legs: 'air' }), 3), flat: quarter(plague({ eyes: 'shut', mouth: 'flat', arms: 'out', legs: 'air' }), 2),
  };
  const names = Object.keys(looks) as (keyof typeof looks)[], list = names.map((n) => { const p = looks[n]; return dir > 0 ? p : flipped(p); }), beats: Beat[] = [];
  let t = 0, x = 45;
  const at = (n: keyof typeof looks, ms: number, lift = 0) => { beats.push([Math.round(t), V(x) - ILL.mid, top - ILL.feet - lift, names.indexOf(n)]); t += ms; };
  const sneeze = () => {
    at('sniff', 420);
    at('ah', 260);
    at('sniff', 200);
    at('ah', 380, 1);
    at('choo', 70, 1);
    x++;
    at('choo', 70, 3);
    x++;
    at('choo', 70, 3);
    at('choo', 90, 1);
    at('blink', 300);
    x -= 2;
  };
  at('none', from);
  at('puff0', 110); at('puff1', 160); at('here', 520); at('left', 520); at('right', 620); at('blink', 130); at('left', 480);
  for (let i = 0; i < 4; i++) { x--; at(i % 2 ? 'b' : 'a', 130); }
  for (let i = 0; i < 3; i++) { at('fist0', 170, 1); at('fist1', 170); }
  for (let i = 0; i < 6; i++) { x++; at(i % 2 ? 'rb' : 'ra', 130); }
  sneeze(); x--; at('right', 420); sneeze(); x--;
  for (let i = 0; t < hit - 1500; i++) if (i % 7 === 6 && hit - t > 4200) sneeze(); else at((['sulk', 'sulk2', 'sulk', 'side', 'sulk2', 'side'] as const)[i % 6], [1200, 130, 900, 800, 130, 500][i % 6]);
  if (hit - t > 560) at('side', hit - t - 520);
  at('eh', Math.max(60, hit - t), 2);
  t = hit;
  ([['t1', 1, 4], ['t2', 1, 7], ['t3', 1, 9], ['t1', 1, 7], ['t2', 0, 3], ['flat', 0, -1]] as const).forEach(([n, dx, lift]) => { x += dx; at(n, n === 'flat' ? 420 : 70, lift); });
  at('puff1', 130); at('puff0', 120); at('none', 100);
  return act(list, beats, dur);
}

const OX = [
  '................c..c.', '................cccc.', '..bbbbbbbbbbbbbbbbbb.', '.bbbbbbbbbbbbbbbbbkb.', 'tbbbbbbbbbbbbbbbbbbbs',
  't.bbbbbbbbbbbbbb.bsss', 't.bbbbbbbbbbbbbb..sn.', 't.dbbbbbbbbbbbbd.....', '..dbbd....dbbd.......', '..bb.d....bb.d.......',
  '..bb.d....bb.d.......', '..kk.k....kk.k.......',
];
const SHEEP = ['..wwwww......', '.wwWwwWww.ff.', 'wwwwWwwwwffkf', 'wWwwwwWwwwfff', 'wwWwWwwwwww..', '.wwwwwWww....', '..f.f..f.f...', '..f.f..f.f...', '..f.f..f.f...'];
const DOG = ['........o.o', 'o.......ooo', '.o.....okoo', '.ooooooooon', '..oooooow..', '..ooooow...', '..o.o.o.o..', '..o.o.o.o..'],
  HEN = ['.....r..', 'w...wwo.', 'ww.wwwr.', 'wwwwww..', '.wwwww..', '..www...', '..o.o...'];
const FARM = { b: WOOD[2], d: WOOD[1], c: SILK[0], k: INK, t: WOOD[0], s: WOOD[3], n: WOOD[0], w: SILK[3], W: SILK[1], f: WOOD[1], o: '#E0A95E', r: RED[1] };
/** Huan Jing takes everybody up the hill: his wife, the child, the ox, the sheep, the hens and the dog, each with its dogwood. 78 wide. */
function household(s: Scene, x0: number, flip: boolean): void {
  const { l: { mid }, r } = s, X = (x: number) => (flip ? x0 + 77 - x : x0 + x), steps = [[0, 3], [13, 7], [28, 11], [50, 15], [63, 19]];
  const up = (x: number) => {
    const i = Math.max(0, steps.filter(([a]) => x >= a).length - 1), [a, h] = steps[i];
    return Math.min(h, (i > 0 ? steps[i - 1][1] : 0) + Math.max(0, x - a + 1) * 2);
  };
  crag(mid, r, X(39), top, 38, 30, { cap: (x) => up(flip ? x0 + 77 - x : x - x0) - 2, steep: 9, lean: 0, calm: true });
  stairs(mid, X, up, 1, 76);
  const put = (type: 'bob' | 'hop' | 'pace', p: Px, x: number, feet: number, dur: number) => add(s, type, flip ? flipped(p) : p, flip ? x0 + 78 - x - p.w : x0 + x, G - up(x + (p.w >> 1)) - feet, dur);
  const dog = inked(DOG, FARM); badge(dog, 8, 5); put('hop', dog, 0, 8, 2.2);
  const flock = new Px(15, 18); lay(flock, inked(HEN, { ...FARM, w: '#D9A566' }), 1, 0); lay(flock, inked(SHEEP, FARM), 0, 7); badge(flock, 9, 11); put('bob', flock, 13, 16, 2.4);
  const cart = new Px(23, 27); lay(cart, kid(who(r, [MUM[2], MUM[1], RED[1], AZURE[1], AZURE[0]]), {
    head: 'tuft', body: 'jacket', face: 'laugh', left: 'wave', right: 'fore', line, over: (p) => badge(p, 7, 10),
  }), 4, 0); lay(cart, inked(OX, FARM), 0, 12); badge(cart, 14, 17); put('bob', cart, 27, 24, 1.8);
  const wife = person(who(r, [RED[2], RED[1], SILK[3], JADE[1], JADE[0]]), {
    head: 'tall', body: 'skirt', face: 'laugh', left: 'down', right: 'hold', line, beside: 3,
  }); lay(wife, inked(HEN, { ...FARM, w: WHITE }), 8, 9); badge(wife, 2, 11); put('bob', wife, 49, FEET, 2);
  put('pace', person(who(r, [AZURE[1], AZURE[0], SILK[3], SILK[1], SILK[0]], { a: RED[1] }), {
    head: 'bun', body: 'robe', face: 'laugh', left: 'down', right: 'up', beside: 4, line,
    extra: (p) => p.line(13, 7, 15, 1, WOOD[1]).sprite(['.gr.r', 'gr.g.', '.grgr', '..g..'], DOGWOOD, 12, 1), over: (p) => badge(p, 2, 11),
  }), 62, FEET, 3.4);
}
/** Tao Yuanming under his east hedge, the flowers out and nothing to drink; here comes a man in white with a jar. 62 wide. */
function poet(s: Scene, x0: number, flip: boolean): void {
  const { l: { back, mid, front }, r } = s, X = (x: number, w = 1) => (flip ? x0 + 62 - x - w : x0 + x),
    put = (on: Px, p: Px, x: number, y: number) => lay(on, flip ? flipped(p) : p, X(x, p.w), y);
  clump(back, r, X(0, 38), top - 6, 38, [BLOOMS[1], BLOOMS[0]]);
  for (let x = 0; x < 38; x += 4) back.vline(X(x), top - 13, 14, GOLD[1]).vline(X(x + 1), top - 12, 13, GOLD[0]).set(X(x), top - 6, GOLD[3]);
  back.hline(X(0, 38), top - 10, 38, GOLD[2]).hline(X(0, 38), top - 4, 38, GOLD[2]);
  stem(front, X(3), top, 9, 5.4, BLOOMS[2]); stem(front, X(11), top, 5, 5.4, BLOOMS[0]);
  mid.ellipse(X(24), top - 1, 8, 4.4, SLATE[2]).hline(X(19, 9), top - 5, 9, '#C6D3DF');
  const old = person(who(r, [JADE[2], JADE[1], SILK[3], SILK[2], SILK[0]], { e: GREY, h: SILK[2], H: SILK[0], t: SILK[0] }), {
    head: 'scarf', body: 'sit', face: 'laugh', left: 'hold', right: 'reach', line, extra: beard,
    over: (p) => p.sprite(['.y.y', 'yYyY', '.gg.'], { y: MUM[2], Y: MUM[1], g: JADE[0] }, 1, 10),
  });
  s.parts.push({ type: 'bob', px: flip ? flipped(old) : old, x: X(17, old.w), y: top - 19, dur: 2.6, delay: -1 });
  put(front, inked(['.aaaa..', 'aAaaaad', 'aaaaaad', '.aaaa..'], { a: WOOD[2], A: WOOD[3], d: WOOD[0] }), 30, top - 4); // the old jar, on its side
  const pale = '#DCE6EF', man = person(who(r, [WHITE, pale, pale, WHITE, pale], { b: SLATE[1] }), {
    head: 'scarf', body: 'robe', face: 'laugh', left: 'down', right: 'hold', beside: 6, line,
  });
  lay(man, inked(['..rrr..', '..rrr..', '.aaaaa.', 'aAaaaad', 'aAmmaad', 'aammaad', 'aaaaadd', '.aaadd.'], { r: RED[1], a: AZURE[1], A: AZURE[3], d: AZURE[0], m: MUM[2] }), 9, 7);
  add(s, 'pace', flip ? man : flipped(man), X(40, man.w), top - FEET, 3.2);
}
/** Meng Jia at the general's picnic: the wind has his hat, and he has not noticed. 32 wide. */
function hatless(s: Scene, x0: number, flip: boolean): void {
  const { l: { front }, r } = s, X = (x: number, w = 1) => (flip ? x0 + 32 - x - w : x0 + x);
  const man = person(who(r, [MUM[2], MUM[1], AZURE[1], SILK[1], SILK[0]]), {
    head: 'bun', body: 'robe', face: 'laugh', left: 'hip', right: 'reach', beside: 2, line,
    extra: (p) => p.sprite(['aaaa', '.aa.', '.aa.'], { a: AZURE[2] }, 12, 6),
  });
  add(s, 'bob', flip ? flipped(man) : man, X(0, man.w), top - FEET, 2.4);
  const hat = new Px(20, 13); hat.sprite([
    '....hhhh........', '..hhhhhhh.......', '..hHhhHhhh......', '...hHhhHhh......', '...gggggggr.....', '....hhhhh.rrr.rr', '...........r.rr.',
  ], { h: SLATE[0], H: SLATE[2], g: MUM[1], r: AZURE[1] }, 1, 1)
    .outline(line).sprite(['.aaaa......', '.....a.aaa.', '..aaa.....a'], { a: AZURE[2] }, 1, 9);
  add(s, 'sway', flip ? flipped(hat) : hat, X(11, 20), top - 31, 2.2, 2);
  mum(front, X(20), top - 3, 5, BLOOMS[0]); mum(front, X(25), top - 5, 5, BLOOMS[1]); front.vline(X(20), top - 1, 2, JADE[0]).vline(X(25), top - 2, 3, JADE[0]);
}

/* ---------------------------------------------------------------- the strip */
type Doing = 'terraces' | 'bakery' | 'chess' | 'cranes' | 'household' | 'poet' | 'hat' | 'swing' | 'fall' | 'bench' | 'dogwood' | 'kite' | 'goat' | 'shoulders' | 'packed' | 'pine' | 'mums' | 'rocks';
const ROOM: Record<Doing, number> = {
  terraces: 62, bakery: 62, chess: 60, cranes: 80, household: 82, poet: 66, hat: 36, swing: 62, fall: 62, bench: 42, dogwood: 50, kite: 32, goat: 32,
  shoulders: 22, packed: 26, pine: 26, mums: 21, rocks: 24,
};
const STORY: Doing[] = ['household', 'poet', 'hat'], SHOW: Doing[] = ['terraces', 'bakery', 'chess', 'cranes', 'swing', 'fall'],
  MORE: Doing[] = ['bench', 'dogwood', 'kite', 'goat', 'shoulders', 'packed', 'pine'], FILL: Doing[] = ['pine', 'mums', 'rocks', 'goat'];

function hillStrip(w: number, seed: number): Strip {
  const r = rng(seed), layer = () => new Px(w, HILL_H), s: Scene = { l: { back: layer(), mid: layer(), front: layer() }, parts: [], late: [], r }, { l, parts, late } = s;
  const dir = r() < 0.5 ? 1 : -1, aside = w >= 156, foot = -LEFT + (aside ? 46 : 0), ends = dir > 0 ? [foot, RIGHT] : [RIGHT, foot],
    cx = clampI(w * (0.5 + (r() - 0.5) * (w < 260 ? 1.3 : 0.62)), ends[0], w - 1 - ends[1]);
  mountain(s, cx, dir, aside);
  const climbers = ascent(cx, dir, w, r), dur = climbers.at(-1)!.dur;

  // ---- who is where, in a different order each time: everything once before anything twice
  const sides = [{ a: 0, b: cx - ends[0] - 2, on: [] as Doing[] }, { a: cx + ends[1] + 3, b: w, on: [] as Doing[] }],
    free = (k: (typeof sides)[number]) => k.b - k.a - k.on.reduce((n, d) => n + ROOM[d], 0);
  const settle = (what: Doing): boolean => { const [side] = sides.filter((k) => free(k) >= ROOM[what]).sort((p, q) => free(q) - free(p)); side?.on.push(what); return side !== undefined; };
  const showy = shuffled(r, SHOW), more = shuffled(r, MORE);
  STORY.forEach(settle); showy.slice(0, 3).forEach(settle); more.slice(0, 2).forEach(settle); showy.slice(3).forEach(settle); more.slice(2).forEach(settle);
  while (shuffled(r, w > 900 ? [...STORY, ...SHOW, ...MORE, ...FILL] : FILL).filter(settle).length > 0);
  for (const { a, b, on } of sides) {
    const twins = (list: Doing[]) => list.filter((k, i) => k === list[i + 1] || k === list[i + 2] || k === list[i + 3]).length;
    const order = Array.from({ length: 12 }, () => shuffled(r, on)).sort((p, q) => twins(p) - twins(q))[0], xs = spread(r, order.map((k) => ROOM[k]), a, b, 0.3);
    order.forEach((what, i) => {
      const x = xs[i] + 2, flip = r() < 0.5;
      if (what === 'terraces') terraces(s, x, flip);
      else if (what === 'bakery') bakery(s, x);
      else if (what === 'chess') chess(s, x);
      else if (what === 'cranes') cranes(s, x, flip);
      else if (what === 'household') household(s, x, flip);
      else if (what === 'poet') poet(s, x, flip);
      else if (what === 'hat') hatless(s, x, flip);
      else if (what === 'swing') swing(s, x, dur, flip);
      else if (what === 'fall') fall(s, x);
      else if (what === 'bench') bench(s, x);
      else if (what === 'dogwood') dogwood(s, x);
      else if (what === 'kite') kite(s, x, w);
      else if (what === 'goat') goat(s, x);
      else if (what === 'shoulders') shoulders(s, x, flip);
      else if (what === 'packed') packed(s, x, flip);
      else if (what === 'pine') { crag(l.back, r, x + 12 + (flip ? 5 : -5), top, 8, 9 + Math.floor(r() * 8)); pine(l.mid, r, x + 11, top, 26 + Math.floor(r() * 20), flip ? -5 : 5); }
      else if (what === 'mums') {
        const [a, b] = shuffled(r, BLOOMS.slice(0, 3));
        clump(l.mid, r, x, top, 14, [a]);
        stem(l.front, x + 3, top, 9 + Math.floor(r() * 3), 5.4, b);
        stem(l.front, x + 11, top, 13 + Math.floor(r() * 4), 6.8, a);
      }
      else { crag(l.back, r, x + 7, top, 8, 14 + Math.floor(r() * 12)); crag(l.mid, r, x + 14, top, 7, 8 + Math.floor(r() * 5)); clump(l.front, r, x + 1, top, 7, BLOOMS.slice(0, 2)); }
    });
  }

  // ---- the ground: malachite, thinning out into gold dust
  const px = layer(), nz = noise2(seed * 17 + 5);
  for (const p of [l.back, l.mid, l.front]) { p.outline(line); lay(px, p, 0, 0); }
  for (let x = 0; x < w; x++) for (let y = G; y < HILL_H; y++) {
    const v = nz(x / 7, y * 0.8), d = y - G;
    px.set(x, y, d === 0
      ? JADE[2]
      : d === 1
        ? (v > 0.55 ? JADE[2] : JADE[3])
        : d < 5 ? (v > 0.66 ? JADE[3] : v < 0.16 + d * 0.05 ? AZURE[4] : JADE[4]) : v > 0.7 ? AZURE[4] : v < 0.3 ? GOLD[3] : d === 5 ? JADE[4] : SILK[2]);
  }
  for (let x = 2; x < w; x += 2 + Math.floor(r() * 9)) if (!px.get(x, top)) px.vline(x, top - Math.floor(r() * 2), 2, r() < 0.6 ? JADE[1] : JADE[2]);

  // ---- overhead: geese on their way south
  const FLOCK = [[24, 6], [19, 3], [18, 9], [13, 1], [12, 12], [7, 0], [5, 14], [0, 17]], geese: Part[] = [];
  for (let i = 0; w > 300 && i < Math.max(1, Math.round(w / 700)); i++) {
    const p = new Px(30, 20), x = clampI(w * (0.1 + r() * 0.7), 0, Math.max(0, w - 30));
    FLOCK.forEach(([gx, gy], k) => p.sprite(k % 2 ? ['a...a', '.a.a.', '..a..'] : ['.a.a.', 'a.a.a'], { a: SLATE[1] }, gx, gy));
    geese.push({ type: 'cross', px: p, x, y: Math.floor(r() * 6), from: -x - 32, to: w - x + 6, rise: 8, dur: Math.round(26 + w / 30), delay: T(-r() * 22) });
  }
  const box = boxOf(w, HILL_H, cx + LEFT, G - 88, cx + RIGHT, top);
  return { px, landmark: cx, box, parts: [...parts, ...late, ...climbers, ...geese] };
}

/* ------------------------------------------------------------- the scroll, far off */
const SHORE = 74; // from the bottom: where the furthest peaks stand
/** Peaks behind peaks, each row paler, mist between the rows, pagodas where nobody will ever go. */
function hillBack(w: number, seed: number): Px {
  const r = rng(seed * 29 + 7), h = BACKDROP_H, px = new Px(w, h), sea = h - SHORE, SKY = '#F5F8F8', MIST = '#FBF8EE';
  const sun = clampI(w * (0.14 + r() * 0.72), 14, w - 14), sy = 30 + Math.floor(r() * 16);
  px.disc(sun + 0.5, sy + 0.5, 11, '#FBE7B455').disc(sun + 0.5, sy + 0.5, 8, '#FBE3A6');
  const row = (k: number, gap: [number, number], wide: [number, number], high: [number, number], base: number) => {
    const ramp = paler(k, SKY), list: [number, number, number][] = [];
    for (let x = -Math.floor(r() * gap[1]); x < w + wide[0]; x += gap[0] + Math.floor(r() * (gap[1] - gap[0]))) list.push([
      x, wide[0] + Math.floor(r() * (wide[1] - wide[0])), high[0] + Math.floor(r() ** 1.7 * (high[1] - high[0])),
    ]);
    for (const [x, hw, tall] of shuffled(r, list)) crag(px, r, x, base, hw, tall, { ramp, rim: blend(GOLD[2], SKY, k * 0.8), steep: 1.5 + r() * 0.6 });
    return list;
  };
  /** A band of mist: long flat tongues of it, their edges scalloped. */
  const haze = (y0: number, y1: number, k: number) => {
    const nz = noise2(Math.floor(r() * 1e6));
    for (let y = y0 - 7; y < y1 + 7; y++) for (let x = 0; x < w; x++) {
      const Y = y + (nz(x / 15, 90) - 0.5) * 13 + Math.abs(Math.sin(x * 0.3)) * 1.6, over = nz(x / 40, Y / 5) - 1 + k * Math.sin(Math.PI * Math.max(0, Math.min(1, (Y - y0) / (y1 - y0))));
      if (px.get(x, y) && over > 0) px.set(x, y, over < 0.035 ? '#F0E9D0' : MIST);
    }
  };
  row(0.7, [26, 62], [12, 21], [40, 96], sea - 4); haze(sea - 34, sea - 14, 0.72);
  const mid = row(0.55, [38, 96], [12, 22], [24, 66], sea + 8); haze(sea - 16, sea + 4, 0.7);
  for (const [x, , tall] of mid.filter(([, , t]) => t > 38)
    .slice(0, 1 + Math.floor(w / 700))) px.sprite([
      '..a..', '..a..', '.bbb.', '..w..', 'bbbbb', '.w.w.', 'bbbbb', '.w.w.',
    ], { a: blend(GOLD[1], SKY, 0.3), b: blend(GOLD[1], SKY, 0.25), w: blend(RED[2], SKY, 0.4) }, x - 2, sea + 9 - tall - 6);
  row(0.42, [48, 124], [13, 24], [18, 46], sea + 24); haze(sea + 4, sea + 26, 0.7);
  row(0.36, [30, 80], [14, 24], [14, 34], h - 24);
  // cranes in the air over it
  const n = clampI(2 + w / 220, 2, 9), at = r() * w;
  for (let i = 0; i < n; i++) {
    const x = Math.round(at + i * (17 + r() * 16) + (i > 3 ? i * 60 : 0)) % w, y = 24 + Math.floor(r() * 40);
    px.sprite(i % 2
      ? ['...a......', '...aw.....', 'bb.waw..ww', '.bwwwwwwb.', '....wa....', '.....a....']
      : ['..........', 'bb.w...ww.', '.bwwwwww.b', '..awwwa...', '..a...a...', '..........'], { a: '#A9BCCF', w: '#DCE6EC', b: '#B9C9D8' }, x, y);
  }
  mist(px, { from: 84, to: 44, seed });
  return px;
}

/* --------------------------------------------------- particles and creature */
const particles: ParticleSet = {
  speed: [20, 34],
  items: [
    [
      34,
      (r) => {
        const [l, m] = pick(r, [BLOOMS[0], BLOOMS[0], BLOOMS[2], BLOOMS[1]]);
        return one(pick(r, [['.ll', 'lm.', 'm..'], ['l..', 'lm.', '.mm'], ['lmm', 'm..'], ['l', 'm', 'm']]), { l: l === WHITE ? '#F3E3B4' : l, m });
      },
      'fall',
    ],
    [12, () => { const p = new Px(7, 6); mum(p, 3, 2, 5, BLOOMS[0]); return p; }, 'still'],
    [16, (r) => one(pick(r, [['a...', '.a.b', '..ab', '...a'], ['b..a', 'ba.a', '.aa.', '..a.'], ['aab...', '..aaa.', 'bb...a']]), { a: PINE[1], b: PINE[2] }), 'fall'],
    [10, (r) => one(pick(r, [['..ww', '.wbw', 'wbw.', 'b...'], ['ww..', 'wbw.', '.wbb']]), { w: '#D3E0EA', b: '#9FB5C9' }), 'fall'],
    [10, () => one(['..a..', '..b..', 'abcba', '..b..', '..a..'], { a: '#F9E9AE8c', b: MUM[2], c: '#FFFBE8' }), 'twinkle'],
  ],
};
/** A small crane, dressed for the day: a chrysanthemum pinned behind the ear, if it has one. */
const DRESSED = [
  '.........Y.Y.....', '........YyYyY....', '.........yoy.....', '........YyYyY....', '..........wrrw...', '..........wwkwbbb', '..........kwww...', '..........kk.....', '...........kk....', '...wwwww...kk....', '..wwwwwwwwkkw....', '.wwWWwwwwwwww....',
  'kkwwwWWwwwww.....', 'kkkkwwwwwww......', '.kk...l..l.......', '......l..l.......', '......l..l.......', '.....ll.ll.......',
];
const critter: Critter = {
  px: new Px(19, 20).sprite(DRESSED, { w: PLUME, W: '#D3DFEA', k: QUILL, b: GOLD[1], l: QUILL, r: RED[1], y: MUM[1], Y: MUM[2], o: MUM[0] }, 1, 1).outline(line),
  faces: 1,
};

export const art: SkinArt = { stripH: HILL_H, strip: hillStrip, backdrop: hillBack, particles, critter };
