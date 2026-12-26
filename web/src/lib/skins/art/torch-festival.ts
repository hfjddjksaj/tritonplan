// Torch Festival, the summer night of the Yi and the Bai in the mountains of Yunnan and Sichuan: everybody dances hand
// in hand round one huge bonfire on a stone floor. Moon lutes and flutes, yellow oil-paper umbrellas, torches winding
// down the terraces, earth-walled houses hung with corn, a long table in black, red and yellow. Clawd has a torch longer
// than itself, and its flame would rather play.
import { BACKDROP_H } from '../look';
import { Px, hexToRgb, noise2, rgbToHex, rng, type Dice } from './px';
import { T, boxOf, clampI, fillBelow, hillLine, mist, mountains, one, pick, shuffled, smoke, spread } from './kit';
import { BANG, CELL, MID, pose, script, type Pose } from './clawd';
import { act, inOrder } from './stage';
import { SKINS, WAIST, edge, kid, person, who, type KidLook, type Look, type Outfit, type Who } from './folk';
import type { Beat, Critter, Part, ParticleSet, SkinArt, Strip } from './types';

const PLACE_H = 104;
const G = PLACE_H - 9, top = G - 1; // the first row of the ground, and the row that feet stand on

const COAL = ['#463A47', '#5A4D5A', '#766774', '#998995', '#BFB0BA', '#E6DCE1'];
const WINE = ['#66323F', '#844257', '#97505F', '#BE7C89', '#DEB2BA'];
const RED = ['#8C2B31', '#B43C3C', '#D2665C'];
const YELLOW = ['#B47A17', '#DFA323', '#F5C647', '#FFE592'];
const FIRE = ['#D5601F', '#EF8C28', '#FBBB3B', '#FFE27C', '#FFF7D2'];
const EARTH = ['#8A6047', '#AE8062', '#C79C7A', '#DDB998'];
const WOOD = ['#4E3634', '#6F4E46', '#93705E', '#B79480'];
const FELT = ['#B3A294', '#D6C8B9', '#EFE6DB'];
const STONE = ['#4A495A', '#605F72', '#7B7A8D', '#9E9DAE', '#C3C2CE'];
const FIELD = ['#67624F', '#868068', '#A9A286'];
const NEEDLE = ['#7C7466', '#968D7C'];
const BLOOM = ['#D99AA8', '#F3CDD3', '#FFF3F1'];
const LUTE = ['#A86B34', '#D29A54', '#EBC384'];
const FLESH = ['#C98A5E', '#9C5B36', '#E2B07E']; // what is on the spit
const COLD = ['#6E80AE', '#8398C6', '#A9BBDF', '#CFDBF1', '#F1F5FC']; // a flame that is nearly out
const SNOW = ['#FFFFFF', '#FBF1EC'];
const INK = '#3A2A30', HAIR = ['#4A3A40', '#3B3540', '#2F2B33'];

const mix = (a: string, b: string, k: number): string => {
  const p = hexToRgb(a), q = hexToRgb(b);
  return rgbToHex(p[0] + (q[0] - p[0]) * k, p[1] + (q[1] - p[1]) * k, p[2] + (q[2] - p[2]) * k);
};
/** The line around things here: a deeper shade of the thing's own colour, never black. */
function line(c: string): string {
  if (c.length > 7 || FIRE.includes(c) || COLD.includes(c)) return ''; // light has no edge
  if (COAL.includes(c)) return c === COAL[5] || c === COAL[4] ? COAL[3] : '#403547';
  if (WINE.includes(c)) return c === WINE[4] ? WINE[3] : '#5A2C3A';
  if (RED.includes(c)) return '#6E2430';
  if (YELLOW.includes(c)) return '#93611B';
  if (EARTH.includes(c)) return '#6F4A3A';
  if (WOOD.includes(c)) return '#43302F';
  if (FELT.includes(c) || c === SNOW[0] || c === SNOW[1]) return '#A08D85';
  if (STONE.includes(c)) return '#3F3E4E';
  if (FIELD.includes(c)) return '#5F5A47';
  if (NEEDLE.includes(c)) return '#6E675B';
  if (BLOOM.includes(c)) return '#B9788A';
  if (LUTE.includes(c)) return '#7A4A26';
  if (FLESH.includes(c)) return '#74412A';
  if (HAIR.includes(c)) return '#5B5063';
  return edge(c);
}
function lay(on: Px, p: Px, x: number, y: number): void { for (let j = 0; j < p.h; j++) for (let i = 0; i < p.w; i++) on.set(x + i, y + j, p.get(i, j)); }
/** The same drawing seen in a mirror that stands at column `axis`. */
const mirrored = (p: Px, axis: number): Px => { const q = new Px(p.w, p.h); for (let y = 0; y < p.h; y++) for (let x = 0; x < p.w; x++) q.set(2 * axis - x, y, p.get(x, y)); return q; };
/** The light of the fire on whatever faces it: `side` is where the fire is, -1 to the left. */
function lit(p: Px, side: -1 | 1, k = 0.55): Px {
  for (let y = 0; y < p.h; y++) {
    const xs = Array.from({ length: p.w }, (_, i) => (side < 0 ? i : p.w - 1 - i)), x = xs.find((i) => p.get(i, y));
    if (x === undefined) continue;
    [k, k * 0.45].forEach((v, i) => { const c = p.get(x - side * i, y); if (c && c.length === 7) p.set(x - side * i, y, mix(c, '#FFB24A', v)); });
  }
  return p;
}

/* -------------------------------------------------------------------- fire */
interface Tongue { x: number; w: number; h: number; f: number; /** the hottest shade in it */ hot?: number; /** px it starts over the others */ up?: number }
/** A living flame on the row `base`: tongues that lean and climb, one in front of the other, `ph` (0..1) is how far round they are. */
function blaze(p: Px, cx: number, base: number, tongues: Tongue[], ph: number, lean = 2.4, cols = FIRE): void {
  for (const { x, w, h, f, hot = 4, up = 0 } of tongues) {
    const H = h * (1 + 0.1 * Math.sin(2 * Math.PI * (ph + f)));
    for (let i = 0; i < H; i++) {
      const t = i / H, mid = cx + x * (1 - t * 0.3) + lean * t * Math.sin(2 * Math.PI * (t * 1.1 - ph + f)) + lean * 0.45 * t * Math.sin(2 * Math.PI * (t * 2.3 - ph * 2 + f * 3));
      const hw = w * (t < 0.26 ? 0.52 + 0.48 * Math.sin((t / 0.26) * Math.PI * 0.5) : ((1 - t) / 0.74) ** 1.25);
      if (hw < 0.45) continue;
      for (let X = Math.floor(mid - hw); X <= Math.ceil(mid + hw); X++) {
        const d = 1 - Math.abs(X - mid) / hw; if (d < 0) continue;
        const v = Math.min(d, 0.95) * (1.1 - t * 0.85) + (w < 4 ? 0.12 : 0);
        p.set(X, base - up - i, cols[Math.min(hot, v > 0.8 ? 4 : v > 0.56 ? 3 : v > 0.3 ? 2 : v > 0.12 ? 1 : 0)]);
      }
    }
  }
}
/** The bonfire's own flame. Drawings 0 to 5 go round; 6 to 8 are the moment something falls into it. */
const PYRE = { w: 57, h: 82, x: 28, y: 79 }, LOGS = 27;
const TONGUES: Tongue[] = [
  { x: -4, w: 10, h: 47, f: 0.1, hot: 1 }, { x: 8, w: 9, h: 41, f: 0.62, hot: 1 }, { x: 1, w: 12, h: 44, f: 0.3, hot: 2 }, { x: -11, w: 7, h: 31, f: 0.8, hot: 2 }, { x: 12, w: 7, h: 29, f: 0.45, hot: 2 },
  { x: -7, w: 8, h: 30, f: 0.55, hot: 3 }, { x: 7, w: 8, h: 32, f: 0.15, hot: 3 }, { x: -1, w: 7.5, h: 24, f: 0.75 }, { x: -11, w: 5, h: 16, f: 0.3, hot: 3 }, { x: 11, w: 5, h: 17, f: 0.9, hot: 3 }, { x: 6, w: 4.5, h: 14, f: 0.05 },
];
function pyre(): Px[] {
  return Array.from({ length: 9 }, (_, n) => {
    const p = new Px(PYRE.w, PYRE.h), ph = (n % 6) / 6, up = n > 5 ? [1.08, 1.16, 1.1][n - 6] : 1, foot = PYRE.y - LOGS + 3;
    blaze(p, PYRE.x, foot, TONGUES.map((t) => ({ ...t, h: t.h * up, w: t.w * (n > 5 ? 1.08 : 1) })), ph, 3.2);
    [[-10, 3], [7, 0], [-2, 5], [14, 2], [-17, 4]].forEach(([x, q], i) => { // bits that let go of it
      const t = ((n + q) % 6) / 6, y = 27 - i * 2 - Math.round(t * 22) + (i > 2 ? 14 : 0), X = PYRE.x + x + Math.round(2 * Math.sin(t * 6 + i));
      if (t < 0.4) p.rect(X, y, 2, 2, FIRE[2]).set(X, y + 1, FIRE[1]); else p.set(X, y, t < 0.7 ? FIRE[1] : FIRE[0]);
    });
    // short ones out between the logs, and up the sides of them
    for (const [x, y, f, h] of [
      [-15, 4, 0.1, 10], [16, 8, 0.6, 12], [-16, 13, 0.85, 11], [4, 5, 0.8, 7], [-5, 13, 0.4, 7],
    ]) blaze(p, PYRE.x + x, PYRE.y - y, [{ x: 0, w: 3, h: h + 2 * Math.sin(2 * Math.PI * (ph + f)), f }], ph, 1.2);
    return p;
  });
}
/** The logs it stands in, crosswise in layers, the glow between them. The lowest is on the row `foot`. */
function stack(px: Px, cx: number, foot: number): void {
  const half = [20, 18, 17, 16, 15, 14, 13];
  px.ellipse(cx + 0.5, foot + 0.5, 26, 3.4, FIRE[1]).ellipse(cx + 0.5, foot + 0.5, 22, 2.4, FIRE[2]);
  for (const [x, tall, dir] of [[-15, 40, 1], [15, 37, -1], [-9, 44, 1], [10, 42, -1]]) for (let i = 0; i < tall; i++) px.rect(cx + x + Math.round(dir * i * 0.22), foot - 5 - i, 2, 1, i % 9 < 2 ? WOOD[2] : WOOD[1]); // poles that lean together in the middle of it
  half.forEach((hw, i) => {
    const y = foot - 4 - i * 4;
    if (i % 2 === 0) { // long logs across, their cut ends pale
      px.rect(cx - hw, y, hw * 2 + 1, 4, WOOD[1]).hline(cx - hw, y, hw * 2 + 1, WOOD[2]).hline(cx - hw, y + 3, hw * 2 + 1, WOOD[0]);
      for (let x = -hw + 4; x < hw - 3; x += 5 + ((x + 40 + i) % 3)) px.hline(cx + x, y + 1 + ((x + 40) % 2), 3, WOOD[0]);
      for (const s of [-1, 1]) px.rect(cx + s * hw - (s > 0 ? 1 : 0), y, 2, 4, WOOD[3]).set(cx + s * hw, y + 2, WOOD[2]);
      px.hline(cx - 8 + i, y + 3, 5, FIRE[0]).hline(cx + 5 - i, y + 3, 4, FIRE[1]); // burning from below
    } else { // the ends of those that lie the other way
      px.rect(cx - hw, y, hw * 2 + 1, 4, FIRE[1]).hline(cx - hw + 3, y + 1, hw * 2 - 5, FIRE[2]).hline(cx - hw + 3, y + 2, hw * 2 - 5, FIRE[2]).hline(cx - hw, y + 3, hw * 2 + 1, FIRE[0]);
      for (let k = 0; k < 4; k++) {
        const x = Math.round(cx - hw + k * ((hw * 2 - 3) / 3));
        px.rect(x, y, 4, 4, WOOD[2]).rect(x + 1, y + 1, 2, 2, WOOD[3]).set(x + 3, y + 3, WOOD[0]).set(x, y + 3, WOOD[1]).set(x + 3, y, WOOD[1]);
      }
    }
  });
}
/** A small flame that burns by itself, three drawings, its foot at (x, y). */
function flicker(late: Part[], x: number, y: number, h: number, w: number, dur = 0.5): void {
  for (let of = 0; of < 3; of++) {
    const p = new Px(13, 18);
    blaze(p, 6, 16, [{ x: 0, w, h, f: 0 }, { x: w * 0.4, w: w * 0.6, h: h * 0.7, f: 0.5 }], of / 3, 1.3);
    late.push({ type: 'frame', px: p, x: x - 6, y: y - 16, of, n: 3, dur });
  }
}

/* ------------------------------------------------------------------ people */
const JACKETS: Outfit[] = [
  [COAL[1], COAL[0], YELLOW[2], COAL[2], COAL[1]], [WINE[1], WINE[0], YELLOW[2], COAL[2], COAL[1]], [RED[1], RED[0], YELLOW[2], COAL[2], COAL[1]],
  [COAL[1], COAL[0], RED[1], WINE[1], WINE[0]],
];
/** A pleated skirt in bands, from the waist down. */
const BANDS = [[RED[1], YELLOW[2], COAL[1]], [COAL[1], RED[1], YELLOW[2]], [YELLOW[2], COAL[1], RED[1]], [RED[1], COAL[1], YELLOW[1]], [WINE[1], YELLOW[2], RED[1]]];
type Tile = 'girl' | 'mother' | 'lotus' | 'bai';
const pleats = (p: Px, bands: string[], swing: number): void => bands.forEach((c, i) => {
  const hw = 3 + i;
  for (let x = -hw; x <= hw; x++) p.set(WAIST + x + (i === 2 ? swing : 0), 13 + i, (x + i) % 2 ? mix(c, '#33222C', 0.24) : c);
});
const tile = (p: Px, kind: Tile): void => {
  if (kind === 'lotus') { p.hline(5, 1, 5, COAL[2]).hline(3, 2, 9, COAL[2]).hline(1, 3, 13, COAL[1]).hline(1, 4, 13, COAL[0]); for (const x of [3, 7, 11]) p.set(x, 4, RED[1]); return; }
  if (kind === 'bai') {
    p.hline(4, 2, 7, SNOW[0]).hline(3, 3, 9, SNOW[1]);
    for (let x = 3; x <= 11; x++) p.set(x, 4, x % 3 === 0 ? YELLOW[2] : x % 3 === 1 ? RED[1] : BLOOM[0]);
    p.vline(2, 4, 7, SNOW[0]).set(1, 9, SNOW[1]).set(1, 10, SNOW[1]).set(2, 11, BLOOM[1]);
    return;
  }
  p.hline(3, 1, 9, COAL[2]).hline(2, 2, 11, COAL[1]).hline(2, 3, 11, COAL[1]); // folded flat and square, worked along the front
  for (let x = 2; x <= 12; x++) p.set(x, 4, kind === 'girl' ? [RED[1], YELLOW[2], COAL[0]][x % 3] : COAL[0]);
  if (kind === 'girl') p.hline(4, 2, 7, RED[1]); else p.hline(3, 5, 9, RED[0]).set(4, 5, RED[1]).set(8, 5, RED[1]);
  p.set(2, 5, RED[1]).set(12, 5, RED[1]).set(2, 6, YELLOW[2]).set(12, 6, YELLOW[2]); // a cord with a tassel on either side
};
interface Wears { as: Who; kind: Tile; bands: string[] }
const woman = (r: Dice, kind = pick(r, ['girl', 'girl', 'mother', 'lotus', 'girl'] as Tile[])): Wears => ({ as: who(r, pick(r, JACKETS)), kind, bands: pick(r, BANDS) });
/** One of the Bai: white sleeves, a crimson waistcoat, a white tassel down from the headband. */
const bai = (r: Dice): Wears => ({ as: who(r, [FELT[2], FELT[1], RED[1], RED[1], RED[0]]), kind: 'bai', bands: [RED[1], FELT[2], BLOOM[1]] });
const herself = ({ as, kind, bands }: Wears, look: Partial<Look> & { swing?: number } = {}): Px => person(as, {
  head: 'bare', body: 'skirt', ...look, line,
  extra: (p) => { if (kind === 'bai') p.rect(5, 11, 5, 2, RED[1]).vline(7, 11, 2, YELLOW[2]); pleats(p, bands, look.swing ?? 0); tile(p, kind); look.extra?.(p); },
});
interface Cloaked { as: Who; cloth: string[]; wrap: string[] }
const man = (r: Dice): Cloaked => ({
  as: who(r, pick(r, [JACKETS[0], JACKETS[3], JACKETS[1]])),
  cloth: pick(r, [[FELT[2], FELT[1], FELT[0]], [COAL[3], COAL[2], COAL[1]], [WINE[2], WINE[1], WINE[0]], [FELT[1], FELT[1], FELT[0]]]),
  wrap: pick(r, [[COAL[2], COAL[1]], [COAL[2], COAL[1]], [WINE[2], WINE[1]]]),
});
/** A turban wound high with a horn of cloth at the brow, a felt cloak down to the knees with a fringe. */
const himself = ({ as, cloth, wrap }: Cloaked, look: Partial<Look> = {}): Px => person(as, { head: 'bare', body: 'jacket', ...look, line, extra: (p) => {
  const under = (x: number, y: number, c: string) => { if (!p.get(x, y)) p.set(x, y, c); };
  for (let i = 0; i < 5; i++) { const hw = [4, 5, 5, 6, 6][i]; for (let x = -hw; x <= hw; x++) under(WAIST + x, 11 + i, x < -hw + 2 ? cloth[0] : x > hw - 2 ? cloth[2] : cloth[1]); }
  for (const x of [1, 3, 11, 13]) under(x, 16, cloth[2]);
  p.hline(4, 10, 7, cloth[1]).set(WAIST, 10, YELLOW[2]).set(WAIST, 11, RED[1]);
  p.hline(4, 2, 7, wrap[0]).hline(3, 3, 9, wrap[1]).hline(3, 4, 9, wrap[0]).hline(3, 5, 9, wrap[1]).set(5, 3, wrap[0]).set(6, 4, wrap[1]).set(9, 3, wrap[0]).set(8, 5, wrap[0]);
  p.set(4, 1, wrap[0]).set(3, 1, wrap[1]).set(3, 0, wrap[0]).set(2, 0, wrap[1]);
  look.extra?.(p);
} });
const TOPS: Outfit[] = [
  [RED[1], RED[0], YELLOW[2], COAL[2], COAL[1]], [COAL[2], COAL[1], YELLOW[2], WINE[1], WINE[0]], [YELLOW[1], YELLOW[0], RED[1], COAL[2], COAL[1]],
  [WINE[2], WINE[1], YELLOW[2], COAL[2], COAL[1]],
];
const child = (r: Dice, look: Partial<KidLook> = {}): Px => kid(who(r, pick(r, TOPS), { a: RED[1] }), {
  head: pick(r, ['buns', 'tuft', 'tails', 'bare'] as const), body: pick(r, ['jacket', 'jacket', 'dress'] as const), ...look, line,
});
/** A stick with a flame at the end of it: from the hand at (x, y) up. Whoever holds it is drawn already. */
const brand = (p: Px, x: number, y: number, len: number): void => { p.vline(x, y - len, len + 2, WOOD[2]).hline(x - 1, y - len, 3, WOOD[1]).hline(x - 1, y - len + 1, 3, YELLOW[1]); };

/* ------------------------------------------------------- the ring of dancers */
/** Hand in hand: [standing, arms up, a foot swung out, everybody cheers, one laughs]. */
function dancer(r: Dice, look: 'she' | 'he' | 'bai', side: -1 | 1, n: number): Px[] {
  const w = look === 'he'
    ? null
    : look === 'bai'
      ? bai(r)
      : {
        as: who(r, JACKETS[n % 4]), kind: (['girl', 'lotus', 'mother'] as const)[n % 3], bands: BANDS[n % 5],
      }, m = look === 'he' ? man(r) : null; // no two women beside each other dressed alike
  const draw = (o: Partial<Look>, swing: number): Px => lit(w
    ? herself(w, { ...o, swing })
    : himself(m!, { ...o, extra: (p) => { if (swing) p.hline(swing > 0 ? 9 : 3, 15, 3, m!.as.p).set(swing > 0 ? 12 : 2, 15, m!.as.b); } }), side);
  return [
    draw({ left: 'out', right: 'out' }, 0), draw({ left: 'wave', right: 'wave' }, 0), draw({ left: 'wave', right: 'wave', face: 'laugh' }, 1),
    draw({ left: 'high', right: 'high', face: 'laugh' }, 0), draw({ left: 'out', right: 'out', face: 'laugh' }, 0),
  ];
}

/* ------------------------------------------------------- Clawd and the flame */
const WALL = 10, FLOOR = top - WALL - 1; // the stone floor: how high its wall is, and the row that those on it stand on
/** Pieces that keep time with Clawd's round: what each shows from when on, its anchor at (x, y). A state with several drawings runs through them. */
const TICK = 130;
function track<S extends string>(states: Record<S, Px[]>, ax: number, ay: number) {
  const names = Object.keys(states) as S[], first: Record<string, number> = {}, list: Px[] = [], said: [number, S, number, number][] = [];
  for (const n of names) { first[n] = list.length; list.push(...states[n]); }
  return {
    at(t: number, n: S, x: number, y: number) { said.push([Math.round(t), n, Math.round(x) - ax, Math.round(y) - ay]); },
    part(dur: number): Part {
      const end = Math.round(dur * 1000), all = said.map((v, i) => ({ v, i }))
        .filter(({ v }) => v[0] < end).sort((p, q) => p.v[0] - q.v[0] || p.i - q.i).map(({ v }) => v).filter((v, i, l) => l[i + 1]?.[0] !== v[0]), beats: Beat[] = [];
      all.forEach(([t, n, x, y], i) => {
        const to = all[i + 1]?.[0] ?? end, many = states[n].length, show = (ms: number) => beats.push([ms, x, y, first[n] + (many > 1 ? Math.floor(ms / TICK) % many : 0)]);
        show(t);
        if (many > 1) for (let ms = (Math.floor(t / TICK) + 1) * TICK; ms < to; ms += TICK) show(ms);
      });
      return act(list, inOrder(beats).filter((b, i, l) => !i || b.slice(1).some((v, k) => v !== l[i - 1][k + 1])), dur);
    },
  };
}
type Eyes = 'open' | 'in' | 'out' | 'happy' | 'wide' | 'sad' | 'asleep';
/** The flame when it is somebody: `h` high and `2w` wide, on two short legs. */
function sprite(p: Px, x: number, foot: number, h: number, w: number, ph: number, eyes: Eyes, { legs = true, cols = FIRE, lean = 1.6 } = {}): void {
  const base = legs ? foot - 2 : foot, e = Math.max(1, Math.round(w * 0.42)), y = base - Math.max(2, Math.round(w * 0.8)), look = eyes === 'in' ? -1 : eyes === 'out' ? 1 : 0;
  if (legs) for (const s of [-1, 1]) p.vline(x + s * e, foot - 1, 2, cols[0]);
  blaze(p, x, base, [{ x: -w * 0.45, w: w * 0.6, h: h * 0.66, f: 0.5, hot: 2 }, { x: w * 0.5, w: w * 0.55, h: h * 0.58, f: 0.2, hot: 2 }, { x: 0, w, h, f: 0 }], ph, lean, cols);
  const dark = cols === COLD ? '#46557F' : INK, tall = w > 3 ? 2 : 1;
  for (const s of [-1, 1]) {
    const X = x + s * e + look;
    if (eyes === 'happy') p.set(X + s - 1, y, dark).set(X + s, y - 1, dark).set(X + s + 1, y, dark);
    else if (eyes === 'asleep') p.hline(X - (s < 0 ? 1 : 0), y, 2, dark);
    else if (eyes === 'wide') p.rect(X - (s < 0 ? 1 : 0), y - 2, 2, 3, dark).set(X - (s < 0 ? 1 : 0), y - 2, cols[4]);
    else p.vline(X, y - tall + 1, tall, dark);
    if (w > 4 && eyes !== 'wide' && eyes !== 'happy') p.set(x + s * (e + 2), y + 1, '#F0875A');
  }
  if (eyes === 'happy') p.hline(x - 1, y + 1, 3, '#C2472F').set(x, y + 2, '#C2472F'); else if (eyes === 'wide') p.rect(x - 1, y + 2, 3, 2, dark)
    .hline(x - 1, y + 3, 3, '#C2472F'); else if (eyes === 'sad') p.set(x, y + 1, dark);
}
const TORCH = { w: 37, h: 42, x: 18, y: 31 };
type Lean = 'flat' | 'up' | 'in' | 'far' | 'out';
/** Clawd's torch, longer than itself: dry pine splints with three ties. Held at (TORCH.x, TORCH.y). Returns where it burns. */
function torch(p: Px, lean: Lean, burnt = false): [number, number] {
  const { x: X, y: Y } = TORCH, n = 21, at = (i: number): [number, number] => lean === 'flat'
    ? [X + 10 - i, Y]
    : lean === 'up'
      ? [X, Y + 7 - i]
      : lean === 'far' ? [X + 4 - Math.round(i * 0.74), Y + 4 - Math.round(i * 0.74)] : [X + (lean === 'in' ? -1 : 1) * (Math.round(i * 0.42) - 3), Y + 6 - Math.round(i * 0.92)];
  for (let i = 0; i <= n; i++) {
    const [x, y] = at(i), head = i > n - 7, wide = head ? 2 : 1, tie = i === n - 7 || i === n - 2 || i === 4;
    for (let k = -wide; k <= wide; k++) {
      if (i === n && k % 2 === 0) continue; // splints of all lengths
      const c = tie
        ? (k > 0 ? RED[0] : RED[1])
        : burnt && i > n - 4 ? (k % 2 ? COAL[0] : COAL[1]) : k === -wide ? YELLOW[3] : k === wide ? LUTE[0] : (i + k * 2 + 8) % 4 === 0 ? LUTE[1] : head ? LUTE[2] : LUTE[1];
      if (lean === 'flat') p.set(x, y + k, c); else p.set(x + k, y, c);
    }
  }
  p.outline(line);
  const [x, y] = at(n);
  return [x, y];
}
const TORCHES = (() => {
  const draw = (lean: Lean, after?: (p: Px, x: number, y: number) => void, burnt = false) => {
    const p = new Px(TORCH.w, TORCH.h), [x, y] = torch(p, lean, burnt);
    after?.(p, x, y);
    return p;
  };
  const round = (n: number, f: (ph: number, i: number) => Px) => Array.from({ length: n }, (_, i) => f(i / n, i));
  const flame = (lean: Lean, h: number, w: number) => round(3, (ph) => draw(lean, (p, x, y) => blaze(p, x, y + 3, [
    { x: -w * 0.3, w: w * 0.7, h: h * 0.7, f: 0.5, hot: 2 }, { x: 0, w, h, f: 0 },
  ], ph, 1.6), true));
  const face = (lean: Lean, h: number, w: number, eyes: Eyes) => round(3, (ph) => draw(lean, (p, x, y) => sprite(p, x, y + 3, h, w, ph, eyes, { legs: false }), true));
  const wisps = round(4, (_, i) => draw('up', (p, x, y) => {
    for (const [q, dx] of [[0, 0], [2, -1]]) {
      const k = (i + q) % 4, Y = y - 2 - k * 3, X = x + dx + [0, 1, 0, -1][k];
      if (k < 3) p.rect(X, Y, k === 1 ? 3 : 2, 2, COAL[k === 0 ? 3 : 4]); else p.set(X, Y, COAL[4]);
    }
  }, true));
  return {
    flat: [draw('flat')], up: [draw('up')], far: [draw('far')], bare: [draw('up', undefined, true)], bareIn: [draw('in', undefined, true)],
    caught: flame('far', 9, 3.4), whoosh: flame('far', 15, 5), burns: flame('up', 13, 4.6), smokes: wisps,
    asleep: face('up', 13, 5, 'asleep'), wakes: face('up', 13, 5, 'in'), peeks: face('up', 13, 5, 'out'), glad: face('up', 15, 5.6, 'happy'), gladIn: face('in', 15, 5.6, 'happy'),
  };
})();
const FLAME = { w: 29, h: 36, x: 14, y: 33 };
const FLAMES = (() => {
  const draw = (n: number, h: number, w: number, eyes: Eyes, o: { cols?: string[]; lean?: number; legs?: boolean } = {}) => Array.from({ length: n }, (_, i) => {
    const p = new Px(FLAME.w, FLAME.h);
    sprite(p, FLAME.x, FLAME.y, h, w, i / n, eyes, o);
    return p;
  });
  return {
    gone: [new Px(FLAME.w, FLAME.h)],
    still: draw(3, 12, 5, 'open'), looksIn: draw(3, 12, 5, 'in'), looksOut: draw(3, 12, 5, 'out'), laughs: draw(3, 13, 5, 'happy'),
    leaps: draw(2, 17, 4, 'happy', { lean: 2.4 }), lands: draw(1, 8, 6, 'happy'), falls: draw(2, 11, 4.4, 'wide', { lean: 3 }),
    tiny: draw(3, 8, 3.6, 'sad', { cols: COLD, lean: 1 }), small: draw(3, 9, 3.8, 'sad', { cols: [FIRE[0], FIRE[1], FIRE[1], FIRE[2], FIRE[3]] }), more: draw(3, 11, 4.4, 'open'),
    grows: draw(3, 18, 7, 'open'), huge: draw(3, 27, 10, 'wide', { lean: 2.6 }), oops: draw(3, 13, 5, 'sad'),
  };
})();
/** A fan cut from a leaf, in its left hand: held up, and brought down. */
const LEAF = [['...a...', '..aba..', '.aabaa.', 'aababaa', 'abababa', 'aababaa', '.aabaa.', '..aba..', '...s...'], ['.aaaa..', 'aabbaa.', 'abaabaa', 'aabbaaa', '.aaaas.', '..aa..s']];
const LEAVES = { a: '#8FA552', b: '#C6D486', s: '#6B7A3C' };
const CLAY = '#D77757';
/** Its eyes go up to what is over its head. */
const upward = (o: Pose, look = 0): Px => {
  const p = pose({ ...o, look: look as 0 as unknown as 1 }), y = CELL.h - 1 - (o.legs === 'folded' ? 4 : 6);
  for (const x of [MID - 3 + look, MID + 3 + look]) p.set(x, y + 2, CLAY).set(x, y, '#141414');
  return p;
};
/** Black with soot: `k` is how much of it is still on. */
const sooty = (o: Pose, k: number): Px => {
  const p = pose(o);
  for (let i = 0; i < p.d.length; i++) { if (p.d[i] === CLAY) p.d[i] = (i * 7 + (i >> 4)) % 10 < k * 10 ? '#43363D' : CLAY; else if (p.d[i] === '#141414' && k > 0.5) p.d[i] = '#FFFFFF'; }
  if (k > 0.5) p.set(MID - 2, 12, COAL[3]).set(MID - 1, 10, COAL[4]).set(MID + 3, 11, COAL[3]).set(MID + 2, 9, COAL[4]);
  return p;
};
const POSES = (dir: -1 | 1) => {
  const over = (o: Pose, f: (p: Px) => void): Px => { const p = pose(o); f(p); return p; }, foot = CELL.h - 1;
  const all = {
    haul0: { look: -1, legs: 'a', left: 'up', right: 'up' }, haul1: { look: -1, legs: 'b', left: 'up', right: 'up' }, haul: { look: -1, left: 'up', right: 'up' },
    holds: { left: 'up' }, holdsBlink: { left: 'up', shut: true }, holdsIn: { left: 'up', look: -1 }, holdsUp: upward({ left: 'up' }), holdsUpIn: upward({ left: 'up' }, -1),
    reach: { left: 'up', right: 'fore', look: -1 }, reachB: { left: 'up', right: 'fore', look: -1, legs: 'b' }, wow: { left: 'up', right: 'out', look: -1, legs: 'air' }, hooray: { left: 'up', right: 'out', legs: 'air' },
    march0: { left: 'up', right: 'down', look: 1, legs: 'a' }, march1: { left: 'up', right: 'down', look: 1, legs: 'b' }, proud: { left: 'up', right: 'down', shut: true }, what: { left: 'up', right: 'out', over: BANG },
    seeksOut: { left: 'up', look: 1 }, seeksIn: { left: 'up', look: -1 }, after0: { left: 'up', right: 'out', look: -1, legs: 'a' }, after1: { left: 'up', right: 'out', look: -1, legs: 'b' }, back0: { left: 'up', right: 'fore', look: 1, legs: 'a' }, back1: { left: 'up', right: 'fore', look: 1, legs: 'b' },
    hot0: over({ left: 'up', right: 'out' }, (p) => p.set(MID - 7, foot - 9, '#8FB4E0')
      .set(MID + 8, foot - 10, '#8FB4E0').set(MID + 6, foot - 9, '#8FB4E0')), hot1: over({ left: 'up', right: 'fore' }, (p) => p.set(MID - 8, foot - 5, '#8FB4E0')
        .set(MID + 9, foot - 7, '#8FB4E0').set(MID + 7, foot - 10, '#8FB4E0')),
    plants: { right: 'up', look: -1 }, plantsUp: upward({ right: 'up' }), creep0: { look: -1, legs: 'a', right: 'up' }, creep1: { look: -1, legs: 'b', right: 'up' }, sorry: { look: -1, legs: 'folded', left: 'fore' }, oh: { look: -1, left: 'out', right: 'out', over: BANG },
    fan0: over({ left: 'up', look: -1 }, (p) => p.sprite(LEAF[0], LEAVES, MID - 9, foot - 16)), fan1: over({ left: 'fore', look: -1 }, (p) => p.sprite(LEAF[1], LEAVES, MID - 10, foot - 9)),
    soot: sooty({ left: 'out', right: 'out' }, 1), sootStill: sooty({}, 1), sootBlink: sooty({ shut: true }, 1), shake0: sooty({ look: -1, legs: 'a', left: 'fore' }, 0.62), shake1: sooty({ look: 1, legs: 'b', right: 'fore' }, 0.4), shake2: sooty({ look: -1, legs: 'a', left: 'fore' }, 0.2), shake3: sooty({ look: 1, legs: 'b', right: 'fore' }, 0),
    laughs: { left: 'out', right: 'out', shut: true }, still: {}, step0: { look: -1, legs: 'a' }, step1: { look: -1, legs: 'b' },
    offers: { right: 'up', look: -1 }, bears: { right: 'up' }, bearsUp: upward({ right: 'up' }, 1), bends: { right: 'up', legs: 'folded' }, springs: { right: 'up', legs: 'air', look: 1 }, bearsOut: { right: 'up', look: 1 }, bearsIn: { right: 'up', look: -1 },
    dances0: { right: 'up', left: 'out', legs: 'a' }, dances1: { right: 'up', left: 'down', legs: 'b' }, kicks: { right: 'up', left: 'out', legs: 'air' }, bumped: { right: 'up', left: 'over', legs: 'a', shut: true }, watches: upward({ right: 'up', look: -1 }, -1),
    waves0: { right: 'up', left: 'up', look: -1 }, waves1: { right: 'up', left: 'out', look: -1 }, off0: { right: 'up', look: 1, legs: 'a' }, off1: { right: 'up', look: 1, legs: 'b' },
  } satisfies Record<string, Pose | Px>;
  return Object.fromEntries(Object.entries(all)
    .map(([k, v]) => { const p = v instanceof Px ? v : pose(v as Pose); return [k, dir > 0 ? p : mirrored(p, MID)]; })) as Record<keyof typeof all, Px>;
};
const faced = <S extends string>(states: Record<S, Px[]>, dir: -1 | 1, axis: number): Record<S, Px[]> => (dir > 0
  ? states
  : (Object.fromEntries(Object.entries<Px[]>(states).map(([k, l]) => [k, l.map((p) => mirrored(p, axis))])) as Record<S, Px[]>));
const BEAT = 280; // one step of the dance
/**
 * It brings a torch longer than itself and lights it at the bonfire. The flame wakes up, looks round and hops off; Clawd
 * marches on with a stick that smokes. It hunts the flame, which ends up on its head, falls off and nearly goes out. A
 * leaf fan brings it back, and more than back. Then the two of them climb the steps, fill the gap in the ring, get every
 * step wrong, get it right, and at last the flame goes home. Written for `dir` 1, the fire on the left; -1 is a mirror.
 */
function theRound(cx: number, dir: -1 | 1): { parts: (dancers: { put: Px[]; d: number; lift: number }[]) => Part[]; dur: number } {
  const s = script(POSES(dir)), stick = track(faced(TORCHES, dir, TORCH.x), TORCH.x, TORCH.y), imp = track(faced(FLAMES, dir, FLAME.x), FLAME.x, FLAME.y);
  const list = pyre(), fire = track({ burns: list.slice(0, 6), flares: list.slice(6) }, PYRE.x, PYRE.y);
  type Name = Parameters<typeof s.put>[0]; type Stick = keyof typeof TORCHES; type Imp = keyof typeof FLAMES;
  const X = (d: number) => cx + dir * d;
  let d = 43, y = top, held: { n: Stick; dx: number; dy: number } | null = null, rider: Imp | null = null;
  const at = (n: Name, ms: number, lift = 0) => {
    if (held) stick.at(s.now(), held.n, X(d + held.dx), y + held.dy - lift);
    if (rider) imp.at(s.now(), rider, X(d + 2), y - 7 - lift);
    s.put(n, ms, X(d), y - lift);
  };
  const IN: [number, number] = [-6, -7], OUT: [number, number] = [6, -7];
  const holds = (n: Stick, [dx, dy]: [number, number]) => { held = { n, dx, dy }; };
  const walk = (to: number, ms: number, a: Name, b: Name, each?: (d: number) => void) => {
    for (let i = 0; d !== to; i++) { d += Math.sign(to - d); each?.(d); at((i >> 1) % 2 ? b : a, ms); }
  };
  /** The flame through the air, from t0 on for `ms`, `h` px higher in the middle than on a straight line. */
  const flies = (t0: number, ms: number, [d0, y0]: [number, number], [d1, y1]: [number, number], h: number, n: Imp, then?: Imp) => {
    const steps = Math.round(ms / 45);
    for (let i = 0; i < steps; i++) { const t = i / steps; imp.at(t0 + i * 45, n, X(d0 + (d1 - d0) * t), y0 + (y1 - y0) * t - 4 * h * t * (1 - t)); }
    if (then) imp.at(t0 + steps * 45, then, X(d1), y1);
    return t0 + steps * 45;
  };
  const sits = (t: number, n: Imp, D: number, Y = top) => imp.at(t, n, X(D), Y);
  const flares = (t: number, ms: number) => { fire.at(t, 'flares', cx, FLOOR - 1); fire.at(t + ms, 'burns', cx, FLOOR - 1); };
  imp.at(0, 'gone', cx, top); fire.at(0, 'burns', cx, FLOOR - 1);

  // ---- a torch longer than itself
  holds('flat', [0, -9]); at('haul', 420); walk(33, 120, 'haul0', 'haul1'); at('haul', 220);
  holds('up', IN); at('holds', 320); at('holdsBlink', 130); at('holdsUpIn', 760); // how high it burns
  holds('far', IN); at('reach', 260); walk(31, 180, 'reach', 'reachB');
  for (let i = 0; i < 4; i++) at(i % 2 ? 'reach' : 'reachB', 110);
  holds('caught', IN); at('reach', 420);
  flares(s.now(), 620); holds('whoosh', IN); at('wow', 70, 2); at('wow', 80, 4); at('wow', 70, 2); at('reach', 260);
  holds('burns', IN); for (let i = 0; i < 2; i++) { at('hooray', 80, 2); at('hooray', 110, 4); at('hooray', 80, 2); at('holds', 110); }
  at('proud', 420);
  // ---- off it goes, and does not see who has woken up
  walk(43, 135, 'march0', 'march1', (D) => {
    if (D === 34) holds('asleep', IN);
    if (D === 36) holds('wakes', IN);
    if (D === 38) holds('peeks', IN);
    if (D === 40) {
      holds('smokes', IN);
      const t = s.now(), end = flies(t, 540, [D - 6, top - 19], [20, top], 12, 'leaps', 'lands');
      sits(end + 130, 'laughs', 20);
      sits(end + 900, 'looksOut', 20);
    }
  });
  at('proud', 620); at('holds', 260); at('holdsUp', 620); at('what', 560); at('seeksOut', 420); at('seeksIn', 420);
  // ---- after it, over the head and back again
  walk(35, 75, 'after0', 'after1', (D) => { if (D === 37) { const end = flies(s.now(), 675, [20, top], [47, top], 34, 'leaps', 'lands'); sits(end + 130, 'laughs', 47); } });
  at('seeksIn', 380); at('seeksOut', 360);
  walk(41, 75, 'back0', 'back1', (D) => { if (D === 39) flies(s.now(), 405, [47, top], [43, top - 7], 17, 'leaps'); });
  at('back0', 255); rider = 'lands'; at('holds', 130); rider = 'looksIn'; at('seeksOut', 520); rider = 'looksOut'; at('seeksIn', 520); rider = 'looksIn'; at('seeksOut', 420); rider = 'laughs'; at('holds', 260); // where is it?
  for (let i = 0; i < 4; i++) at(i % 2 ? 'hot1' : 'hot0', 190);
  rider = 'looksIn'; at('holdsUp', 620);
  rider = null; { const t = s.now(), end = flies(t, 495, [43, top - 9], [27, top], 15, 'falls'); sits(end, 'small', 27); sits(end + 260, 'tiny', 27); }
  at('what', 60, 2); at('what', 80, 4); at('what', 60, 2); at('what', 420);
  // ---- it is nearly out
  holds('bare', OUT); walk(42, 130, 'off0', 'off1'); at('plants', 240); held = null; walk(37, 150, 'step0', 'step1');
  at('sorry', 760); at('step0', 260);
  const fans = (n: number, ms: number, then: Imp, D = 27) => { for (let i = 0; i < n; i++) { at('fan0', ms); at('fan1', ms); } sits(s.now(), then, D); };
  fans(2, 190, 'small'); fans(3, 150, 'more'); fans(4, 95, 'grows'); fans(4, 75, 'huge', 25);
  const puffed = s.now(); flares(puffed, 500);
  walk(42, 50, 'soot', 'soot'); at('soot', 380); at('sootStill', 420); at('sootBlink', 130); at('sootStill', 200); at('sootBlink', 130); at('sootStill', 260);
  sits(s.now() - 420, 'grows', 27); sits(s.now() - 260, 'oops', 27);
  at('shake0', 90); at('shake1', 90); at('shake0', 90); at('shake1', 90); at('shake2', 90); at('shake3', 90); at('shake2', 90); at('shake3', 90); at('still', 160);
  sits(s.now(), 'laughs', 27); at('laughs', 100, 1); at('laughs', 160); at('laughs', 100, 1); at('laughs', 300);
  // ---- back onto the torch, of its own accord
  holds('bareIn', OUT); at('offers', 420);
  flies(s.now(), 495, [27, top], [41, top - 17], 18, 'leaps', 'gone'); at('offers', 495);
  holds('gladIn', OUT); at('offers', 240); holds('glad', OUT); at('bearsUp', 520);
  // ---- up the steps and into the gap
  walk(41, 120, 'creep0', 'creep1');
  for (const step of [3, 3, 3, 2]) { at('bends', 70); y -= step; at('springs', 100); at('bearsOut', 60); }
  at('bearsIn', 200);
  const start = s.now(), bar = (n: Name[], ds: number[], torches: Stick[] = ['glad']) => n.forEach((name, i) => {
    holds(torches[i % torches.length], OUT);
    while (d !== 41 + ds[i]) { d += Math.sign(41 + ds[i] - d); at(name, 40); }
    const left = start + bars * BEAT + (i + 1) * BEAT - s.now();
    at(name, left, name === 'kicks' ? 2 : 0);
    if (i === n.length - 1) bars += n.length;
  });
  let bars = 0;
  bar(['dances0', 'bumped', 'bumped', 'bears', 'watches', 'watches', 'bears', 'watches'], [2, 1, 3, 3, 3, 2, 2, 1]); // everybody goes the other way
  bar(['watches', 'dances0', 'dances1', 'kicks', 'bearsIn', 'dances0', 'dances1', 'kicks'], [0, -1, -2, -2, -2, 0, 2, 2]); // the right way, one step late
  bar(['dances0', 'dances1', 'kicks', 'bears', 'dances0', 'dances1', 'kicks', 'bears'], [0, -2, -2, -2, 0, 2, 2, 1], ['glad', 'gladIn']);
  const cheer = s.now(); flares(cheer, 1500); d = 42;
  for (let i = 0; i < 5; i++) { holds(i % 2 ? 'gladIn' : 'glad', OUT); at('kicks', 70, 2); at('kicks', 90, 4); at('kicks', 70, 2); at('dances0', 70); }
  // ---- good night
  { const t = s.now(); holds('smokes', OUT); const end = flies(t, 630, [48, y - 19], [8, FLOOR - 34], 14, 'leaps', 'gone'); flares(end, 520); }
  at('waves0', 420); for (let i = 0; i < 3; i++) { at('waves1', 170); at('waves0', 170); }
  walk(41, 110, 'off0', 'off1'); holds('bare', OUT);
  for (const step of [2, 3, 3, 3]) { at('bends', 60); y += step; at('springs', 90, 0); at('bearsOut', 50); }
  walk(43, 120, 'off0', 'off1'); at('bears', 260);
  const crab = s.part(), { dur } = crab, end = Math.round(dur * 1000);
  return {
    dur,
    parts: (dancers) => {
      const SHIFT = [0, -2, -2, -2, 0, 2, 2, 2], LOOK = [0, 1, 2, 0, 0, 1, 2, 0], out: Part[] = [fire.part(dur)];
      for (const { put, d: D, lift } of dancers) {
        const beats: Beat[] = [], x0 = X(D) - WAIST, y0 = FLOOR - lift - 16, from = start - Math.floor(start / (BEAT * 8)) * BEAT * 8;
        beats.push([0, x0, y0, 0]);
        for (let t = from, i = 0; t < cheer; t += BEAT, i = (i + 1) % 8) {
          const first = t >= start && t < start + BEAT * 4 && D > 0 && D < 41;
          beats.push([t, x0 + dir * SHIFT[i], y0 - (i % 4 === 1 ? 1 : 0), first && i ? 4 : LOOK[i]]);
        }
        for (let i = 0; i < 5; i++) beats.push([cheer + i * 300, x0, y0 - 1, 3], [cheer + i * 300 + 80, x0, y0 - 3, 3], [cheer + i * 300 + 200, x0, y0, 3]);
        for (let t = cheer + 1500, i = 0; t < end - BEAT; t += BEAT, i = (i + 1) % 8) beats.push([t, x0 + (t > end - BEAT * 2 ? 0 : dir * SHIFT[i]), y0, t > end - BEAT * 2 ? 0 : LOOK[i]]);
        out.push(act(put, inOrder(beats).filter((b, i, l) => !i || b.slice(1).some((v, k) => v !== l[i - 1][k + 1])), dur));
      }
      return [...out, stick.part(dur), crab, imp.part(dur)];
    },
  };
}

/* --------------------------------------------------------- round about the fire */
interface Ctx { back: Px; mid: Px; front: Px; parts: Part[]; late: Part[]; r: Dice; side: -1 | 1; dur: number }
type Stand = (c: Ctx, x0: number, n: number) => void;
/** Puts somebody down whose left edge is at x, feet on the ground (or `up` higher), with the fire's light on them. */
const stand = (c: Ctx, p: Px, x: number, up = 0, on: Px = c.front): void => lay(on, lit(p, c.side, 0.4), x, top - (p.h - 2) - up);
const move = (c: Ctx, type: 'bob' | 'hop' | 'pace' | 'sway', p: Px, x: number, dur: number, up = 0): void => {
  c.parts.push({ type, px: lit(p, c.side, 0.4), x, y: top - (p.h - 2) - up, dur: T(dur), delay: T(-c.r() * dur), ...(type === 'sway' ? { amp: 1 } : {}) });
};
const somebody = (r: Dice, o: Partial<Look> = {}): Px => { const k = r(); return k < 0.42 ? herself(woman(r), o) : k < 0.8 ? himself(man(r), o) : herself(bai(r), o); };
const CORN = ['gYg', 'YyY', 'YyY', 'yYy', '.Y.'], CHILLI = ['.g.', 'rgr', 'rRr', 'RrR', 'rRr', '.r.'];
const HUNG = { g: FIELD[1], Y: YELLOW[2], y: YELLOW[1], r: RED[1], R: RED[2] };

/** A house of beaten earth, 66 wide: corn and chillies under the eaves, horns of wood at the beams, light in the door. */
const house: Stand = (c, x0, n) => {
  const { mid: px, r } = c, x = x0 + 8, w = 50, h = 27, y0 = top - h, nz = noise2(n * 7 + 3), left = n % 2 === 0;
  for (let y = 0; y < h; y++) for (let i = 0; i < w; i++) {
    const v = nz(i / 5, y / 1.6);
    px.set(x + i, y0 + y, y > h - 4
      ? ((i + (y % 2) * 3) % 6 === 0 ? STONE[1] : STONE[3])
      : y % 6 === 5 && v > 0.34 ? EARTH[0] : i > w - 5 ? EARTH[1] : v > 0.68 ? EARTH[3] : v < 0.3 ? EARTH[1] : EARTH[2]);
  }
  px.rect(x, top - 3, w, 4, STONE[2]); for (let i = 0; i < w; i++) {
    px.set(x + i, top - 3, STONE[3]);
    if ((i + n) % 7 === 0) px.vline(x + i, top - 3, 2, STONE[1]);
    if ((i + n) % 7 === 3) px.vline(x + i, top - 1, 2, STONE[1]);
  }
  const door = left ? x + 7 : x + w - 20, win = left ? x + w - 18 : x + 6;
  px.rect(door - 2, y0 + 6, 17, h - 5, WOOD[1]).rect(door, y0 + 9, 13, h - 8, FIRE[2]).rect(door + 2, y0 + 11, 9, h - 10, FIRE[3]);
  for (let i = 0; i < 17; i++) px.set(door - 2 + i, y0 + 6, [RED[1], YELLOW[2], COAL[1], YELLOW[2]][i % 4]).set(door - 2 + i, y0 + 7, COAL[1]); // the lintel, worked in three colours
  px.rect(win - 1, y0 + 9, 13, 9, WOOD[1]).rect(win, y0 + 10, 11, 7, FIRE[3]); for (const i of [2, 5, 8]) px.vline(win + i, y0 + 10, 7, WOOD[2]); px.hline(win, y0 + 13, 11, WOOD[2]);
  if (n % 3 === 1) stand(c, child(r, { left: 'up', face: 'laugh' }), door, 0, px); else stand(c, n % 3
    ? himself(man(r), { right: 'hip' })
    : herself(woman(r, 'mother'), { face: 'laugh', right: 'hip', left: 'down' }), door - 1, 0, px); // somebody in the door
  for (let y = 0; y < 14; y++) { // shingles, the ridge turned up at both ends
    const hw = 25 + y * 0.6 + (y > 10 ? 2 : 0); for (let i = Math.floor(-hw); i <= hw; i++) px.set(x + w / 2 + i, y0 - 13 + y, y === 13
      ? COAL[1]
      : y % 4 === 3 ? COAL[1] : (i + (y >> 2) * 3 + 90) % 6 === 0 ? COAL[1] : y % 4 === 0 ? COAL[3] : COAL[2]);
  }
  px.hline(x + w / 2 - 26, y0 - 14, 53, COAL[3])
    .hline(x + w / 2 - 25, y0 - 15, 51, COAL[1]); for (const s of [-1, 1]) px.rect(x + w / 2 + s * 27 - 1, y0 - 16, 3, 2, COAL[1]).set(x + w / 2 + s * 29, y0 - 17, COAL[1]);
  for (let i = -28; i <= 28; i += 8) px.rect(x + w / 2 + i, y0 + 1, 3, 2, WOOD[2]).set(x + w / 2 + i + 1, y0 + 3, YELLOW[1]); // the ends of the beams, curled like horns
  for (const i of shuffled(r, [2, 7, 12, 17, 23, 28, 34, 39, 44]).slice(0, 7)) {
    const X = x + i;
    if (Math.abs(X + 1 - door - 6) < 9) { px.sprite(r() < 0.5 ? CHILLI.slice(0, 4) : CORN.slice(0, 4), HUNG, X, y0 + 1); continue; }
    px.sprite(r() < 0.55 ? CORN : CHILLI, HUNG, X, y0 + 2 + Math.floor(r() * 2));
  }
  if (n % 2) px.sprite([
    '....g....', '..bagab..', '.babababa', '.bababAbA', '..bAbAbA.',
  ], { g: FIELD[0], a: YELLOW[2], b: YELLOW[1], A: YELLOW[0] }, x + 9, y0 - 12); else px.sprite([
    'a...a....', 'aaaaa....', 'aeaea....', '.aaaaaaaa', '..aaaaaaa', '..a.a.a.a',
  ], { a: COAL[3], e: YELLOW[2] }, x + 33, y0 - 21); // a pumpkin left up there, or the cat
  smoke(c.parts, x + (left ? w - 9 : 9), y0 - 17, { rise: 20, drift: 7, n: 3, dur: 6.4, cols: [COAL[5], COAL[4]] });
};

/** Terraces on a spur of the hill, 96 wide: buckwheat in flower, green and ripe fields, and people with torches coming down between them. */
const MARCH = [['.f.', 'fFf', '.F.', '.w.', 'KKw', 'ssw', 'jj.', 'pp.'], ['.f.', '.Ff', '.F.', '.w.', 'KKw', 'ssw', 'jj.', 'p.p']];
const CROPS = [
  ['#8E5A5F', '#A9767A', '#744750'], [BLOOM[1], BLOOM[2], FIELD[1]], ['#BE9A62', '#D3B47E', '#9C7A4E'], [FIELD[1], FIELD[2], FIELD[0]],
]; // red earth, buckwheat, what is ripe, what is not
const terraces: Stand = (c, x0, n) => {
  const { mid: px, r } = c, w = 96, tall = 46 + (n % 3) * 3, nz = noise2(n * 11 + 40), skew = n % 2 ? 0.8 : 1.28, first = Math.floor(r() * 4), DEEP = 9;
  const hill = Array.from({ length: w }, (_, i) => Math.round(tall * Math.sin(Math.PI * ((i + 1) / (w + 1)) ** skew) ** 0.72 + (nz(i / 7, 2) - 0.5) * 3)),
    wave = (i: number) => Math.round((nz(i / 19, 7) - 0.5) * 9 + (i - w / 2) * (n % 2 ? 0.035 : -0.035));
  for (let i = 0; i < w; i++) for (let y = 0; y <= hill[i]; y++) {
    const q = y + wave(i) + 90, k = q % DEEP, field = CROPS[(Math.floor(q / DEEP) + first) % 4], v = nz(i / 2, y / 1.3);
    px.set(x0 + 1 + i, top - y, y === hill[i]
      ? FIELD[2]
      : k < 2 ? (k ? '#7D5552' : '#61404A') : k === 2 ? field[2] : k === DEEP - 1 ? '#D9BCA2' : v > 0.6 ? field[1] : v < 0.26 ? field[2] : field[0]);
  }
  for (const [i, h] of [[0.36, 9], [0.42, 12], [0.6, 10], [0.66, 7]]) {
    const X = Math.round(w * (n % 2 ? 1 - i : i)), y0 = top - hill[X];
    for (let y = 0; y < h; y++) { const hw = Math.floor(((y % 4) + 1 + y * 0.28)); px.hline(x0 + 1 + X - (hw >> 1), y0 - h + y, hw | 1, y % 4 === 3 ? NEEDLE[0] : NEEDLE[1]); }
    px.vline(x0 + 1 + X, y0, 2, WOOD[0]);
  } // firs along the top
  // the way down: along the edge of a field, down between two of them, along the next
  const way: [number, number][] = [], level = (b: number, i: number) => b * DEEP + 8 - wave(i);
  for (let b = 4, right = n % 2 === 0; b >= 0; b--, right = !right) {
    const xs = Array.from({ length: w }, (_, i) => i).filter((i) => level(b, i) <= hill[i] - 3 && level(b, i) > 0); if (xs.length < 14) { right = !right; continue; }
    const lo = xs[0] + 3, hi = xs.at(-1)! - 3, from = way.length ? way.at(-1)![0] : right ? lo : hi, to = right ? hi : lo;
    if (way.length) { const y1 = level(b, from); for (let y = way.at(-1)![1] - 1; y > y1; y--) way.push([from, y]); }
    for (let i = from; i !== to; i += Math.sign(to - from)) way.push([i, level(b, i)]);
  }
  way.forEach(([i, y]) => { px.set(x0 + 1 + i, top - y, FELT[1]); });
  const gap = 16, turns = 8, W = 98, h = 66, oy = top - h + 2, pal = { f: FIRE[1], F: FIRE[3], w: WOOD[1], K: COAL[0], s: SKINS[1], j: RED[1], p: COAL[1] };
  const list = Array.from({ length: turns }, (_, k) => {
    const p = new Px(W, h); for (let q = Math.floor((k * gap) / turns); q < way.length - 1; q += gap) { const [i, y] = way[q]; p.sprite(MARCH[k % 2], pal, i, h - 2 - y - 8); }
    return p;
  });
  const beats: Beat[] = []; for (let t = 0, k = 0; t < c.dur * 1000 - 90; t += 260, k = (k + 1) % turns) beats.push([Math.round(t), x0, oy, k]);
  c.parts.push(act(list, beats, c.dur));
};

/** Three with umbrellas of yellow oiled paper, 54 wide: a step to the left together, a step to the right. */
const umbrella = (p: Px, x: number, y: number): void => { // the tip at (x, y)
  p.vline(x, y - 1, 24, WOOD[1]).rect(x, y - 1, 1, 2, RED[1]);
  for (let i = 0; i < 8; i++) {
    const hw = [1, 3, 5, 6, 7, 8, 9, 9][i];
    for (let k = -hw; k <= hw; k++) p.set(x + k, y + 1 + i, i === 7
      ? (k % 3 === 0 ? RED[1] : YELLOW[0])
      : (k + 90) % 4 === 1 ? YELLOW[1] : k > hw * 0.45 ? YELLOW[1] : k < -hw * 0.35 ? YELLOW[3] : YELLOW[2]);
  }
  for (const s of [-9, 9]) p.set(x + s, y + 9, RED[1]).set(x + s, y + 10, YELLOW[1]);
};
const umbrellas: Stand = (c, x0) => {
  const bands = pick(c.r, BANDS), as = c.r, wears = [0, 1, 2].map(() => ({ ...woman(as, 'girl'), bands }));
  for (let i = 0; i < 3; i++) { // drawn as one, so that they keep step
    const p = new Px(24, 34), g = herself(wears[i], { right: 'up', left: 'hip', swing: i % 2 ? 1 : 0 }); umbrella(p, 14, 1); lay(p, g, 1, 16); p.vline(14, 10, 15, WOOD[1]).set(13, 24, wears[i].as.s).set(14, 24, wears[i].as.s);
    c.parts.push({ type: 'pace', px: lit(outlined(p), c.side, 0.35), x: x0 + 1 + i * 16, y: top - 32, dur: 3.2 });
  }
};
const outlined = (p: Px): Px => { const before = [...p.d]; p.outline((k) => (YELLOW.includes(k) ? line(k) : '')); before.forEach((k, i) => { if (k) p.d[i] = k; }); return p; };

/** Moon lute and flute, 52 wide, and a child who claps. */
const music: Stand = (c, x0) => {
  const { r, mid: px } = c, m = man(r), x = x0 + 2;
  px.rect(x + 3, top - 5, 13, 3, WOOD[2]).hline(x + 3, top - 5, 13, WOOD[3]).rect(x + 4, top - 2, 2, 3, WOOD[1]).rect(x + 13, top - 2, 2, 3, WOOD[1]);
  for (let of = 0; of < 3; of++) { // the lute is round as the moon
    const p = new Px(24, 21), g = himself(m, { body: 'sit', left: 'back', right: 'back', face: of === 1 ? 'laugh' : 'smile' }); lay(p, g, 1, 2);
    p.line(9, 15, 18, 6, WOOD[1]).line(9, 14, 17, 6, WOOD[2]).rect(17, 4, 3, 2, WOOD[1]).set(20, 4, YELLOW[2]).set(17, 3, YELLOW[2]);
    p.disc(8.5, 15.5, 4.9, line(LUTE[1])).disc(8.5, 15.5, 4, LUTE[1]).disc(8, 15, 2.6, LUTE[2]).set(8, 15, RED[1]).set(9, 15, RED[1]).set(8, 16, RED[1]).set(9, 16, RED[1]);
    p.set([10, 11, 9][of], [17, 15, 13][of], m.as.s)
      .set([11, 12, 10][of], [17, 15, 13][of], m.as.s).set([12, 13, 11][of], [16, 14, 14][of], m.as.J).set([15, 14, 15][of], [9, 10, 9][of], m.as.s);
    c.parts.push({ type: 'frame', px: lit(p, c.side, 0.35), x, y: top - 22, of, n: 3, dur: 0.9 });
  }
  const player = man(r), w = himself(player, {
    left: 'back', right: 'back', beside: 3,
    over: (p) => {
      p.hline(5, 9, 12, LUTE[2]).hline(5, 10, 12, LUTE[0]).set(9, 9, LUTE[0]).set(12, 9, LUTE[0]).set(16, 9, RED[1]).set(16, 10, RED[1]);
      for (const [x1, y1] of [[8, 11], [12, 11]]) p.set(x1, y1, player.as.s).set(x1 - 1, y1 + 1, player.as.j).set(x1, y1 + 1, player.as.J);
    },
  }); // a flute held across
  move(c, 'sway', w, x + 19, 1.8);
  move(c, 'hop', child(r, { left: 'up', right: 'up', face: 'laugh' }), x + 37, 1.7);
  [[x + 12, 0], [x + 26, 1.6]].forEach(([X, d], i) => c.late.push({
    type: 'puff', px: one(i ? ['.aa', '.a.', 'aa.', 'aa.'] : ['.aaa', '.a.a', 'aa.a', 'aaaa', '..aa'], { a: i ? WINE[2] : COAL[2] }), x: X,
    y: top - 24, rise: 16, drift: i ? 7 : -6, dur: 3.4, delay: -d, at: 0.5,
  }));
};

/** A long low table lacquered black, red and yellow, 52 wide: tall cups, bowls, buckwheat cakes, honey. */
const table: Stand = (c, x0) => {
  const { r, mid: px, front } = c, x = x0 + 2;
  stand(c, herself(woman(r), { left: 'fore', right: 'out', face: 'laugh' }), x + 5, 6, px); stand(c, somebody(r, { left: 'hip', right: 'fore' }), x + 28, 6, px);
  front.rect(x, top - 8, 48, 2, COAL[1]).hline(x, top - 9, 48, COAL[2]).hline(x, top - 7, 48, RED[1]);
  for (let i = 0; i < 48; i++) for (let y = 0; y < 4; y++) front.set(x + i, top - 6 + y, y === 0 || y === 3
    ? COAL[1]
    : [YELLOW[2], RED[1], RED[1], YELLOW[1], COAL[1], COAL[1]][(i + (y === 2 ? 1 : 0)) % 6]);
  for (const i of [1, 23, 44]) front.rect(x + i, top - 2, 3, 3, COAL[1]).vline(x + i, top - 2, 3, RED[1]);
  const cup = ['aaaaa', 'bybyb', '.aaa.', '..b..', '..a..', '.aaa.'], bowl = ['yaaaaay', '.bybyb.', '..aaa..'], pal = { a: COAL[1], b: RED[1], y: YELLOW[2] };
  front.sprite(cup, pal, x + 1, top - 15).sprite(bowl, pal, x + 9, top - 12).sprite(['.a...a.', 'aaaaaaa', 'bybybyb', 'ababbab', '.aaaaa.', '..aaa..'], pal, x + 41, top - 15);
  front.sprite(['...ccc...', '..cCcCc..', '.ccccccc.', 'cCcccCccc', 'wwwwwwwww', '.wvwvwvw.'], { c: LUTE[1], C: LUTE[2], w: LUTE[0], v: WOOD[2] }, x + 19, top - 15)
    .sprite(bowl, pal, x + 31, top - 12);
  move(c, 'bob', child(r, { right: 'up', face: 'up' }), x - 1, 1.7);
};

/** Something big on a spit over the embers, 50 wide: he turns it, she waits with a bowl, the dog waits too. */
const roast: Stand = (c, x0) => {
  const { r, mid: px } = c, x = x0 + 14, y = top - 13;
  for (const [i, s] of [[0, 1], [24, -1]]) px.vline(x + i, y - 2, 16, WOOD[1])
    .set(x + i - 1, y - 3, WOOD[1]).set(x + i + 1, y - 3, WOOD[1]).line(x + i, top - 5, x + i - s * 3, top, WOOD[1]);
  px.hline(x - 5, y, 34, WOOD[2]).vline(x - 5, y, 4, WOOD[2]).hline(x - 7, y + 4, 3, WOOD[2]);
  px.rect(x + 3, top - 1, 19, 2, WOOD[0]); for (let i = 0; i < 19; i++) px.set(x + 3 + i, top - 2 + (i % 2), [FIRE[0], FIRE[2], RED[1]][i % 3]);
  for (let of = 0; of < 3; of++) {
    const p = new Px(20, 13); p.ellipse(9.5, 6, 8, 4.6, FLESH[0])
      .ellipse(8.5, 4.6, 6, 2.4, FLESH[2]); for (let X = 2; X < 18; X++) for (let Y = 9; Y < 12; Y++) if (p.get(X, Y)) p.set(X, Y, FLESH[1]);
    for (let i = 0; i < 4; i++) {
      const Y = (i * 5 + of * 3) % 9 + 2;
      if (p.get(3 + i * 4, Y)) p.set(3 + i * 4, Y, FLESH[1]).set(4 + i * 4, Y, FLESH[1]).set(5 + i * 4, (Y + 4) % 9 + 2, FIELD[1]);
    } // cuts and herbs going round
    c.parts.push({ type: 'frame', px: p.outline(line), x: x + 2, y: y - 6, of, n: 3, dur: 1.5 });
  }
  flicker(c.late, x + 8, top - 1, 7, 2.6, 0.5); flicker(c.late, x + 16, top - 1, 6, 2.4, 0.4);
  stand(c, himself(man(r), { right: 'fore', left: 'hip', face: 'laugh' }), x - 15, 0, px);
  const dog = new Px(15, 14).sprite([
    '.aa......', 'aaaa.....', 'akaaa....', 'aaaaa....', '.aaaaa...', '..aaaaa..', '..aaaaaa.', '..aaaaaa.', '..a.aaaaa', '..a.aaaaa', '.aa.aaaaa',
  ], { a: LUTE[1], k: INK }, 1, 1)
    .set(4, 2, LUTE[0]).set(10, 9, LUTE[0]).outline(line);
  c.late.push({ type: 'sway', px: lit(dog, c.side, 0.3), x: x + 24, y: top - 11, dur: 1.4, amp: 1 });
  smoke(c.late, x + 11, y - 9, { rise: 16, drift: 5, n: 3, dur: 4.6, cols: [COAL[5], FELT[1]] });
};

/** A black goat that has eaten half of somebody's garland, 40 wide. */
const GOAT = [
  '...h...h.............', '...hh.hh.............', '.eKKKKKe.............', '..kKKKkK.............', '..KKKKKKK............', '..mKKKmKK..........K.', '...KKKKfKgKKKKKKKKKK.', '....t.fFfKKKKKKKKKKK.', '....t..gKgfKKKKKKKKK.', '.......KfFfgKKKKKKKK.', '.......KKfKfFKKKKKKK.', '........KKKKfKKKKKKK.', '........KK.KK..KK.KK.', '........KK.KK..KK.KK.', '........KK.KK..KK.KK.', '........hh.hh..hh.hh.',
];
const goat: Stand = (c, x0) => {
  const { r } = c, flower = BLOOM[1], x = x0 + 16;
  [0, 1, 2].forEach((of) => {
    const g = new Px(23, 18).sprite(GOAT, { K: COAL[1], e: COAL[2], k: YELLOW[3], h: FELT[1], m: COAL[2], t: COAL[2], f: flower, F: YELLOW[2], g: FIELD[1] }, 1, 1).outline(line);
    if (of === 1) g.set(3, 7, flower).set(2, 7, FIELD[2]).set(4, 7, COAL[1]);
    if (of === 2) g.set(2, 6, flower).set(4, 7, FIELD[2]);
    for (let i = 0; i < 6; i++) g.set(12 + i, 8 + (i % 2), COAL[2]);
    for (const [X, Y, k] of [[8, 9, 0], [11, 11, 1], [13, 8, 0]]) {
      g.rect(X, Y - 1, 1, 3, k ? YELLOW[2] : flower).rect(X - 1, Y, 3, 1, k ? YELLOW[2] : flower).set(X, Y, k ? RED[1] : YELLOW[1]);
    } /* what is left of it */
    c.parts.push({ type: 'frame', px: lit(g, c.side, 0.35), x, y: top - 16, of, n: 3, dur: 1.1 });
  });
  const w = woman(r, 'girl'); stand(c, herself(w, { left: 'hip', right: 'fore', face: 'up', extra: (p) => p.set(13, 12, FIELD[1]).set(14, 13, FIELD[1]) }), x0, 0);
  c.mid.set(x0 + 14, top - 2, flower).set(x0 + 15, top, flower).set(x0 + 17, top, BLOOM[0]).set(x0 + 20, top, YELLOW[2]).set(x0 + 12, top, FIELD[1]);
};

/** Children with torches of their own size, and a sparkler. 46 wide. */
const children: Stand = (c, x0) => {
  const { r } = c;
  const little = (o: Partial<KidLook>, len: number) => child(r, { beside: 2, right: 'up', face: 'laugh', ...o, over: (p) => { brand(p, 11, 9, len); } });
  for (const [x, len, dur, type] of [[x0 + 1, 6, 1.9, 'hop'], [x0 + 16, 5, 2.4, 'pace']] as const) {
    const p = new Px(15, 24), k = little({ left: type === 'hop' ? 'up' : 'wave' }, len);
    lay(p, k, 0, 9);
    blaze(p, 11, 13, [{ x: 0, w: 3, h: 8, f: 0.2 }], 0.3, 1);
    c.parts.push({ type, px: lit(p, c.side, 0.3), x, y: top - 22, dur, delay: T(-r() * 2) });
  }
  const x = x0 + 31; stand(c, child(r, { right: 'wave', face: 'up' }), x);
  [
    ['..f..', '.fFf.', 'fFWFf', '.fFf.', '..f..'], ['f...f', '.fFf.', '.FWF.', '.fFf.', 'f...f'], ['.f.f.', 'f.F.f', '.FWF.', 'f.F.f', '.f.f.'],
  ].forEach((rows, of) => c.late.push({ type: 'frame', px: one(rows, { f: FIRE[1], F: FIRE[3], W: FIRE[4] }), x: x + 9, y: top - 11, of, n: 3, dur: 0.5 }));
};

/** A horse with bells and tassels, and the man who is proud of it. 50 wide. */
const HORSE = [
  '....a.a......................', '...maaa......................', '..maaaaa.....................', '.aakaaamm....................', 'raaaraaamm...................', 'aaarraaaamm..................', '.waa.raaaamm.................', '......raaaamm................', '......aaaaaamm...............', '......aaaaaaamRRRRRRR........', '......yayayaaaYKYKYKYaaaaa...', '......ayayaaaaRRRRRRRaaaaaam.', '.......aaaaaaaKYKYKYKaaaaaamm', '.......aaaaaaaRRRRRRRaaaaaAmm', '.......Aaaaaaa.r.r.r.aaaaaAmm', '........Aaaaaaaaaaaaaaaaa.Amm', '........aaaAAAAAAAAAAaaaaA.m.', '........aaA.A.......AAaaaA.m.', '........aa..A.......A..aaA...', '........aa..A.......A...aA...', '........aa..A.......A...aA...', '........aa..A.......A...aA...', '........kk..k.......k...kk...',
];
const horse: Stand = (c, x0, n) => {
  const { r } = c, coat = [
    [LUTE[2], LUTE[1], WOOD[1]], [EARTH[1], EARTH[0], WOOD[0]], [FELT[2], FELT[1], COAL[3]],
  ][n % 3], h = new Px(31, 26).sprite(HORSE, { a: coat[0], A: coat[1], m: coat[2], k: INK, w: FELT[1], r: RED[1], R: RED[1], Y: YELLOW[2], K: COAL[1], y: YELLOW[2] }, 1, 1)
    .outline((k) => (coat.includes(k) ? mix(k, '#4A2C28', 0.5) : line(k)));
  c.parts.push({ type: 'bob', px: lit(h, c.side, 0.35), x: x0 + 17, y: top - 23, dur: 2.6, delay: T(-r() * 2) });
  const m = himself(man(r), { right: 'fore', left: 'hip', face: 'laugh' }); stand(c, m, x0 + 1); c.front.line(x0 + 14, top - 5, x0 + 19, top - 17, RED[0]);
  for (const [X, Y, d] of [[24, 14, 0], [28, 12, 0.5]]) c.late.push({
    type: 'blink', px: one(['.a.', 'aba', '.a.'], { a: YELLOW[2], b: '#FFFFFF' }), x: x0 + X, y: top - Y, dur: 1.6, delay: -d,
  });
};

/** A dog that does not care for sparks, in a basket that lies on its side. 32 wide. */
const DOG = ['.bb...bb.', 'bbaaaaabb', 'baaaaaaab', '.akaaaka.', '.aaanaaa.', '..awwwa..'];
const dog: Stand = (c, x0) => {
  const x = x0 + 5;
  [0, 1, 2].forEach((of) => {
    const p = new Px(28, 18), in0 = [0, 3, 0][of];
    for (let i = 0; i < 18; i++) {
      const hw = i < 12 ? 7 : [7, 6, 6, 5, 4, 2][i - 12];
      for (let y = -hw; y <= hw; y++) p.set(9 + i, 9 + y, i > 15 ? LUTE[0] : (i % 4 === 3) ? LUTE[0] : (y + (i >> 2) * 2 + 40) % 4 < 2 ? LUTE[2] : LUTE[1]);
    }
    p.ellipse(9.5, 9.5, 4, 7.4, LUTE[0]).ellipse(9.2, 9.5, 3, 6.2, WOOD[0]);
    if (of < 2) p.sprite(DOG, { a: LUTE[2], b: WOOD[2], w: FELT[2], k: INK, n: INK }, 2 + in0, 6 + (in0 ? 1 : 0))
      .sprite(['.ww.ww.', 'www.www'], { w: FELT[2] }, 2 + in0, 14); else p.rect(8, 9, 1, 2, YELLOW[3]).rect(11, 9, 1, 2, YELLOW[3]);
    c.parts.push({ type: 'frame', px: lit(p.outline(line), c.side, 0.3), x, y: top - 16, of, n: 3, dur: 3.3 });
  });
  for (const [X, Y, d] of [[x0 + 2, 5, 0], [x0 + 6, 17, 0.7], [x0, 12, 1.5]]) c.late.push({
    type: 'blink', px: one(['.a.', 'aba', '.a.'], { a: FIRE[1], b: FIRE[3] }), x: X, y: top - Y, dur: 1.3, delay: -d,
  });
};

/** Poles with the harvest on them, baskets under it, a hen asleep. 38 wide. */
const rack: Stand = (c, x0, n) => {
  const { mid: px, r } = c, x = x0 + 2, w = 34;
  for (const i of [2, w - 4]) px.rect(x + i, top - 32, 2, 33, WOOD[1]).vline(x + i, top - 32, 33, WOOD[2]);
  for (const y of [31, 20]) {
    px.rect(x, top - y, w, 2, WOOD[2]).hline(x, top - y + 1, w, WOOD[1]);
    for (let i = 5; i < w - 7; i += 4) if (r() < 0.86) px.sprite((i >> 2) % 3 === n % 3 ? CHILLI : CORN, HUNG, x + i, top - y + 2);
  }
  px.sprite(['.pPpPp.', 'wwwwwww', 'wvwvwvw', '.wvwvw.', '.wwwww.'], { p: BLOOM[0], P: LUTE[2], w: LUTE[1], v: LUTE[0] }, x + 6, top - 4)
    .sprite(['.yYy.', 'wwwww', 'vwvwv', '.www.'], { y: YELLOW[1], Y: YELLOW[2], w: LUTE[1], v: LUTE[0] }, x + 15, top - 3);
  px.sprite(['.r.......', 'KKK....K.', 'yKKKKKKK.', '.KKKKKKK.', '..KKKKK..'], { r: RED[1], K: COAL[1], y: YELLOW[1] }, x + 22, top - 4);
};

/** A torch as tall as a house, bound with bands and flowers, alight at the top. 24 wide. */
const beacon: Stand = (c, x0, n) => {
  const { mid: px, late } = c, x = x0 + 12, tall = 33 + (n % 3) * 5;
  for (let y = 0; y <= tall; y++) {
    const hw = y > tall - 6 ? 4 : 2 + Math.round((y / tall) * 1.4), tie = y % 9 > 6;
    for (let k = -hw; k <= hw; k++) px.set(x + k, top - y, y > tall - 3
      ? (k % 2 ? WOOD[0] : FIRE[0])
      : tie ? [RED[1], YELLOW[2], COAL[1]][Math.floor(y / 9) % 3] : k === -hw ? LUTE[2] : k > hw - 1 ? WOOD[2] : (k + y) % 5 === 0 ? WOOD[2] : LUTE[1]);
  }
  for (const s of [-1, 1]) px.line(x + s * 9, top, x + s * 2, top - 12, WOOD[1]).line(x + s * 9 + 1, top, x + s * 2 + 1, top - 12, WOOD[2]);
  for (let i = 0; i < 4; i++) {
    const y = top - 11 - i * 6, s = i % 2 ? 1 : -1;
    px.rect(x + s * 4 - 1, y, 3, 3, i % 3 ? BLOOM[1] : YELLOW[2]).set(x + s * 4, y + 1, i % 3 ? RED[1] : FIRE[0]);
  }
  for (let of = 0; of < 3; of++) {
    const p = new Px(23, 27);
    blaze(p, 11, 26, [{ x: -3, w: 4, h: 15, f: 0.5, hot: 2 }, { x: 3, w: 4, h: 14, f: 0.1, hot: 2 }, { x: 0, w: 6, h: 21, f: 0 }], of / 3, 2.2);
    late.push({ type: 'frame', px: p, x: x - 11, y: top - tall - 24, of, n: 3, dur: 0.6 });
  }
};

/** A beam that turns and tips on a post, somebody at either end. 58 wide. */
const seesaw: Stand = (c, x0) => {
  const { r, mid: px, dur } = c, x = x0 + 29, a = child(r, { left: 'up', right: 'fore', face: 'laugh' }), b = child(r, { left: 'fore', right: 'up', face: 'laugh' });
  px.rect(x - 1, top - 14, 3, 15, WOOD[1])
    .vline(x - 1, top - 14, 15, WOOD[2]).rect(x - 5, top - 1, 11, 2, WOOD[1]).line(x - 6, top, x - 1, top - 7, WOOD[1])
    .line(x + 6, top, x + 1, top - 7, WOOD[1]);
  const list = [-9, -6, 0, 6, 9].map((tip) => {
    const p = new Px(58, 44), y = (i: number) => 29 + Math.round((i / 23) * tip);
    lay(p, a, 0, y(-22) - 13);
    lay(p, b, 44, y(22) - 13);
    for (let i = -25; i <= 25; i++) p.set(29 + i, y(i), WOOD[3]).set(29 + i, y(i) + 1, WOOD[2]).set(29 + i, y(i) + 2, line(WOOD[2]));
    p.rect(28, 28, 3, 3, RED[1]);
    return lit(p, c.side, 0.3);
  });
  const beats: Beat[] = [], n = Math.round((dur * 1000) / 2600), one0 = (dur * 1000) / n; for (let i = 0; i < n; i++) [[0, 0], [0.16, 1], [0.21, 2], [0.26, 3], [0.33, 4], [0.66, 3], [0.71, 2], [0.76, 1], [0.83, 0]].forEach(([k, q]) => beats.push([Math.round((i + k) * one0), x - 29, top - 43, q]));
  c.parts.push(act(list, inOrder(beats), dur));
};

/** An old one in a cloak by a small fire of their own, 46 wide, and two who want the story to go on. */
const story: Stand = (c, x0) => {
  const { r, mid: px } = c, m = man(r); m.as = { ...m.as, e: '#D9D3D6' };
  px.rect(x0 + 3, top - 4, 9, 5, WOOD[1]).hline(x0 + 3, top - 4, 9, WOOD[3]);
  move(c, 'sway', himself(m, { body: 'sit', right: 'wave', left: 'down', face: 'laugh', extra: (p) => p.hline(5, 9, 5, '#D9D3D6').hline(6, 10, 3, '#D9D3D6') }), x0, 2.8, 2);
  px.hline(x0 + 17, top, 9, WOOD[1]).hline(x0 + 18, top - 1, 7, WOOD[0]); flicker(c.late, x0 + 21, top, 11, 4, 0.55);
  stand(c, child(r, { face: 'up', left: 'fore' }), x0 + 26); move(c, 'bob', child(r, { face: 'up', left: 'up' }), x0 + 37, 1.9);
};

type Act = 'house' | 'terraces' | 'umbrellas' | 'music' | 'table' | 'roast' | 'goat' | 'children' | 'horse' | 'dog' | 'rack' | 'beacon' | 'seesaw' | 'story' | 'stroll';
/** How much of the ground each takes. */
const ROOM: Record<Act, number> = {
  house: 67, terraces: 98, umbrellas: 58, music: 53, table: 52, roast: 50, goat: 40, children: 46, horse: 50, dog: 34, rack: 38, beacon: 24,
  seesaw: 58, story: 52, stroll: 17,
};
const DRAW: Record<Exclude<Act, 'stroll'>, Stand> = { house, terraces, umbrellas, music, table, roast, goat, children, horse, dog, rack, beacon, seesaw, story };
const SHOWPIECES: Act[] = ['terraces', 'umbrellas', 'house', 'seesaw'], OTHERS: Act[] = ['music', 'goat', 'table', 'children', 'horse', 'roast', 'dog', 'beacon', 'story', 'rack'];
/** What fills a long village green, again and again. */
const FILL: Act[] = ['music', 'house', 'children', 'umbrellas', 'roast', 'goat', 'story', 'table', 'rack', 'horse', 'beacon', 'dog', 'seesaw', 'terraces'];
const HIGH: Act[] = ['house', 'terraces', 'umbrellas', 'rack', 'beacon'];

/** How far the stone floor reaches from the middle of the fire, and where that is, which the sky has to know too. */
const floorOf = (w: number): number => (w < 190 ? 50 : w < 260 ? 66 : 79);
const fireAt = (w: number, roll: number): number => { const s = floorOf(w) + 5; return clampI(w * (0.27 + roll * 0.46), s, Math.max(s, w - s - 1)); };

/** The stone floor and the steps up to it, on the side Clawd comes from. */
function floor(px: Px, cx: number, dir: -1 | 1, P: number, seed: number): void {
  const nz = noise2(seed + 91), y0 = G - WALL;
  for (let x = -P; x <= P; x++) for (let y = 0; y < WALL + 1; y++) { // the wall: rough stones, cool and dark
    const row0 = y >> 2, off = row0 % 2 ? 4 : 0, joint = (x + off + 400) % 9 === 0 || y % 4 === 3,
      v = nz((Math.floor((x + off + 400) / 9)) * 3.1, row0 * 5.7), warm = Math.max(0, 1 - Math.abs(x) / 26) * 0.35;
    const c = joint ? STONE[0] : v > 0.62 ? STONE[2] : STONE[1]; if (Math.abs(x) === P && (y < 1 || y > WALL - 1)) continue; px.set(cx + x, y0 + y, mix(c, FIRE[1], warm));
  }
  for (let y = 0; y < 8; y++) { // what is danced on, the glow of the fire lying on it
    const inset = y < 1 ? 7 : y < 2 ? 4 : y < 3 ? 2 : y < 5 ? 1 : 0; for (let x = -P + inset; x <= P - inset; x++) {
      const d = Math.hypot(x, (y - 5) * 3) + (nz(x / 3, y) - 0.5) * 9;
      px.set(cx + x, y0 - 8 + y, d < 24 ? FIRE[1] : d < 30 ? '#B87A52' : d < 38 ? '#8F6E66' : y === 0 ? STONE[3] : (x * 3 + y * 11 + 500) % 23 === 0 ? STONE[1] : STONE[2]);
    }
  }
  px.hline(cx - P, y0, P * 2 + 1, STONE[3]); for (let x = -26; x <= 26; x++) if (nz(x / 2, 9) > 0.3) px.set(cx + x, y0, '#D9A070');
  for (let i = 0; i < 3; i++) {
    const hw = 8 + (2 - i), y = top - (i + 1) * 3, m = cx + dir * 41;
    px.rect(m - hw, y, hw * 2 + 1, 3 + i * 3, STONE[1]).hline(m - hw, y, hw * 2 + 1, STONE[4]).hline(m - hw, y + 1, hw * 2 + 1, STONE[2]);
  }
  for (let i = 2; i >= 0; i--) {
    const hw = 8 + (2 - i), y = top - (i + 1) * 3 + 1, m = cx + dir * 41;
    px.hline(m - hw, y, hw * 2 + 1, STONE[3]).rect(m - hw, y + 1, hw * 2 + 1, 2, i % 2 ? STONE[1] : STONE[0]).vline(m - hw, y, 3, STONE[3]).vline(m + hw, y, 3, STONE[0]);
  }
}

/** What people have put down in front of the floor: a jar, firewood, cakes, torches for whoever wants one, a drum, the harvest, a cat. */
const LEFT: [string[], Record<string, string>][] = [
  [
    ['...l.l....', '...ll.....', '..rrrrr...', '..kKkKk...', '.jjjjjjj..', 'jJjjjjjjg.', 'jyryryryg.', 'jrkrkrkrg.', 'jjjjjjjjg.', '.jjjjjjg..', '..jjjjj...'],
    { l: LUTE[2], r: RED[1], k: COAL[1], K: YELLOW[2], j: EARTH[1], J: EARTH[3], g: EARTH[0], y: YELLOW[2] },
  ],
  [['....www.....', '...wccew....', '...wcewd....', '....ddd.....', '.www...www..', 'wccew.wccew.', 'wcewd.wcewd.', '.ddd...ddd..'], { w: WOOD[2], c: WOOD[3], e: LUTE[2], d: WOOD[1] }],
  [['...cCc......', '..cCccccC...', '.cccCcccccc.', 'wwwwwwwwwwww', 'wvwwvwwvwwvw', '.wvwwvwwvww.', '.vwwvwwvwwv.', '..wwwwwwww..'], { c: LUTE[1], C: LUTE[2], w: LUTE[0], v: WOOD[2] }],
  [['b.b....b..', 'bab.b.bab.', '.aabab.a..', '.a.aa.aa..', '.ra.aaar..', '..rrarr...', '..a.aa.a..', '.a..aa..a.', '.a.a..a.a.', 'a..a...a.a'], { a: LUTE[1], b: LUTE[2], r: RED[1] }],
  [['.yyyyyyyyy.', 'yYYYYYYYYYy', 'krkrkrkrkrk', 'rryrryrryrr', 'rkrrkrrkrrk', 'krkrkrkrkrk', '.bbbbbbbbb.', '..b.....b..'], { y: FELT[1], Y: FELT[2], k: COAL[1], r: RED[1], b: WOOD[1] }],
  [
    ['......g......', '..ggbabg.....', '.bababab.Yy..', 'bababababYYy.', 'bababababgYYy', 'bababababYgYy', '.babababYYYg.'],
    { g: FIELD[1], a: YELLOW[2], b: YELLOW[1], Y: YELLOW[3], y: YELLOW[0] },
  ],
  [['.a.a.........', '.aaa..aaaa...', 'aeaeaaaaaaa..', 'aaaaaaaaaaaa.', '.aaaaaaaaaaaa', '..aa.aaaaa..a', '.........aaa.'], { a: COAL[3], e: COAL[0] }],
];

function torchStrip(w: number, seed: number): Strip {
  const r = rng(seed), back = new Px(w, PLACE_H), mid = new Px(w, PLACE_H), front = new Px(w, PLACE_H), parts: Part[] = [], late: Part[] = [];
  const cx = fireAt(w, r()), P = floorOf(w), dir: -1 | 1 = w < 150 ? (r() < 0.5 ? -1 : 1) : r() < 0.5 ? -1 : 1;
  const round = theRound(cx, dir), { dur } = round;
  const sides = [{ a: 1, b: cx - P - 2, acts: [] as Act[] }, { a: cx + P + 3, b: w - 1, acts: [] as Act[] }];
  const free = (s: (typeof sides)[number]) => s.b - s.a - s.acts.reduce((n, a) => n + ROOM[a], 0);
  /** Gives an act a place on the emptier side. False when it fits on neither, and for one tall torch too many. */
  const settle = (what: Act): boolean => {
    if (what === 'beacon' && sides.reduce((n, s) => n + s.acts.filter((a) => a === what).length, 0) > w / 420) return false;
    const [side] = sides.filter((s) => free(s) >= ROOM[what]).sort((p, q) => free(q) - free(p));
    side?.acts.push(what);
    return side !== undefined;
  };
  [...shuffled(r, SHOWPIECES).slice(0, w < 420 ? 1 : 3), ...shuffled(r, OTHERS), ...shuffled(r, SHOWPIECES)].filter((a, i, l) => l.indexOf(a) === i).forEach(settle);
  while (shuffled(r, FILL).filter(settle).length > 0); // then whatever fits, round after round
  while (settle('stroll'));
  const seen: Partial<Record<Act, number>> = {};
  sides.forEach(({ a, b, acts }, which) => {
    const c: Ctx = { back, mid, front, parts, late, r, side: which ? -1 : 1, dur };
    const near = (l: Act[]) => l.reduce((n, k, i) => n + (k === l[i + 1] ? 3 : 0) + (k === l[i + 2] ? 2 : 0) + (k === l[i + 3] ? 1 : 0)
      + (HIGH.includes(k) && HIGH.includes(l[i + 1]) ? 0.5 : 0), 0);
    const order = Array.from({ length: 24 }, () => shuffled(r, acts)).sort((p, q) => near(p) - near(q))[0], xs = spread(r, order.map((k) => ROOM[k]), a, b, 0.3);
    order.forEach((what, i) => {
      const x = xs[i], n = (seen[what] ??= Math.floor(r() * 3)); seen[what] = n + 1;
      if (what === 'stroll') stand(c, somebody(r, { left: pick(r, ['wave', 'hip', 'down'] as const), face: pick(r, ['smile', 'laugh', 'up'] as const) }), x); else DRAW[what](c, x, n);
    });
  });
  floor(back, cx, dir, P, seed);

  mid.outline(line);
  const at = [-31 + Math.floor(r() * 3), -44 + Math.floor(r() * 2), ...(P > 60 ? [-59 + Math.floor(r() * 3)] : [])]; // on the side Clawd leaves alone
  shuffled(r, LEFT)
    .slice(0, at.length)
    .forEach(([rows, pal], i) => {
      const p = new Px(rows[0].length + 2, rows.length + 2).sprite(rows, pal, 1, 1).outline(line);
      lay(mid, lit(p, dir, 0.35), cx + dir * at[i] - (p.w >> 1), top - p.h + 2);
    });
  // ---- trodden earth, the light of the fire going out over it
  const nz = noise2(seed + 21);
  for (let x = 0; x < w; x++) for (let y = 0; y < 9; y++) {
    const v = nz(x / 6, y / 1.7), warm = Math.max(0, 1 - Math.abs(x - cx) / 90) * 0.4,
      c = y === 0 ? EARTH[2] : y === 1 && v > 0.5 ? EARTH[2] : v > 0.7 ? '#9A7A6C' : v < 0.28 ? '#6D5557' : v < 0.45 ? '#7A6060' : '#876B66';
    mid.set(x, G + y, mix(c, FIRE[2], warm));
  }
  for (let i = 0; i < w / 17; i++) {
    const x = Math.floor(r() * (w - 3)), y = G + 2 + Math.floor(r() * 5);
    mid.set(x, y, pick(r, [FIRE[1], FIRE[2], COAL[4], BLOOM[1], RED[2]]));
    if (r() < 0.4) mid.set(x + 1, y, COAL[3]);
  } // embers and petals
  stack(back, cx, FLOOR - 1);
  for (const layer of [mid, front]) for (let i = 0; i < layer.d.length; i++) if (layer.d[i]) back.d[i] = layer.d[i];
  for (let x = 1; x < w - 2; x += 2 + Math.floor(r() * 6)) if (Math.abs(x - cx) > P + 1 && !back.get(x, top)) {
    back.vline(x, top - Math.floor(r() * 2), 2, FIELD[r() < 0.5 ? 0 : 1]);
    if (r() < 0.4) back.set(x + 1, top, FIELD[1]);
  }

  // ---- the ring, a place left open in it
  const places = [27, 57, 70, -27, -40, -53, -67].filter((d) => Math.abs(d) + 8 <= P), kinds = shuffled(r, ['he', 'she', 'bai', 'she', 'he', 'she', 'he'] as const);
  const first = Math.floor(r() * 60), dancers = places.map((d, i) => ({
    d, lift: Math.abs(d) < 30 ? 2 : Math.abs(d) < 45 ? 1 : 0, put: dancer(r, kinds[i], d * dir > 0 ? -1 : 1, i + first),
  }));
  for (let i = 0, n = 3 + Math.floor(r() * 3); i < n; i++) late.push({
    type: 'blink', px: one(pick(r, [['a'], ['a', 'b'], ['.a.', 'aba', '.a.']]), { a: FIRE[1], b: FIRE[2] }),
    x: cx + (r() < 0.5 ? -1 : 1) * (15 + Math.floor(r() * 16)), y: 4 + Math.floor(r() * 40), dur: T(0.9 + r() * 1.4), delay: T(-r() * 2),
  }); // sparks over the fire
  const box = boxOf(w, PLACE_H, cx - 24, 4, cx + 24, FLOOR + 1);
  return { px: back, landmark: cx, box, parts: [...parts, ...late, ...round.parts(dancers)] };
}
/* ------------------------------------------------------------- the mountains */
const FIRES = ['#E9821F', '#FBC05A', '#FBDCA6'];
/** A line of torches on its way up a mountain: to and fro, each turn shorter than the last. `tops`: how high the mountain is. */
function trail(px: Px, r: Dice, tops: number[], x: number, from: number, dots: string[], wide: number): void {
  let X = Math.round(x), up = from, dir = r() < 0.5 ? -1 : 1, n = 0;
  for (let turn = 0, span = wide; turn < 12 && span > 4; turn++, span *= 0.86, dir = -dir) {
    const rise = 0.2 + r() * 0.12;
    for (let i = 0; i < span; i++) {
      if (X + dir < 2 || X + dir >= px.w - 2 || up + rise > tops[X + dir] - 3) break; // the edge of the mountain: back the other way
      X += dir; up += rise;
      if (n++ % 3 === 0) {
        const y = px.h - Math.round(up);
        px.set(X, y, dots[0]).set(X, y - 1, dots[1]);
        if (r() < 0.3) px.set(X, y - 2, dots[2]); else if (r() < 0.4) px.set(X + dir, y, dots[2]);
      }
    }
    up += 1.2; if (up > tops[X] - 3) return;
  }
}
function torchBack(w: number, seed: number): Px {
  const r = rng(seed * 23 + 11), h = BACKDROP_H, px = new Px(w, h), cx = fireAt(w, rng(seed)()), nz = noise2(seed + 63);
  // a warm night: next to nothing at the top, wine towards the mountains, and the light of the fire on the smoke
  const BANDS: [number, string][] = [[20, '#E9E0E340'], [38, '#E5DADE80'], [54, '#E1D3D8c0'], [68, '#DDCCD1'], [82, '#D9C5C9']];
  for (let y = 10; y < h; y++) for (let x = 0; x < w; x++) {
    const Y = y + (nz(x / 30, (y >> 1) * 0.8) - 0.5) * 18;
    let c = '';
    for (const [from, col] of BANDS) if (Y >= from) c = col;
    const d = Math.hypot((x - cx) * 0.8, y - (h - 72)) + (nz(x / 7, y / 3) - 0.5) * 12;
    if (d < 66 && y > 34) c = d < 40 ? '#FBDDB6' : '#EFD3C2';
    if (c) px.set(x, y, c);
  }
  // the moon of the twenty-fourth: a thin one, late; stars wherever there is room
  const mx = clampI(cx + (cx > w / 2 ? -1 : 1) * (w * 0.24 + r() * w * 0.16), 12, w - 13), my = 30 + Math.floor(r() * 12);
  px.disc(mx + 0.5, my + 0.5, 11, '#F9EBD466'); for (let y = -8; y <= 8; y++) for (let x = -8; x <= 8; x++) if (Math.hypot(x, y) <= 7.6 && Math.hypot(x - 4, y - 1.5) > 7) px.set(mx + x, my + y, Math.hypot(x, y) > 6.6 ? '#F1CE84' : '#F8E2A9');
  for (let i = 0; i < Math.max(6, w / 17); i++) {
    const x = 2 + Math.floor(r() * (w - 5)), y = 4 + Math.floor(r() ** 1.3 * 70);
    if (Math.hypot(x - mx, y - my) < 15) continue;
    if (r() < 0.2) px.sprite(['..a..', '..a..', 'aabaa', '..a..', '..a..'], { a: '#F3DCA4', b: '#E3B354' }, x - 2, y - 2); else px.set(x, y, r() < 0.6 ? '#E3B354' : '#B79FB4');
  }
  // three ranges, one behind the other, torches climbing every one of them
  const far = mountains(px, r, {
    n: Math.max(2, Math.round(w / 88)), minH: 104, maxH: 128, floor: 88, roll: 9, lit: '#CDBBC1', shade: '#BDA8B0', rim: '#AC949F',
    slope: [0.5, 0.95], jag: 3,
  });
  for (let x = 14 + r() * 40; x < w - 8; x += 74 + r() * 60) trail(px, r, far, x, 92, ['#F2A448', FIRES[2], FIRES[2]], 20 + r() * 12);
  const mid = mountains(px, r, {
    n: Math.max(2, Math.round(w / 74)), minH: 82, maxH: 104, floor: 66, roll: 9, lit: '#B7A1A9', shade: '#A48B95', rim: '#927785',
    slope: [0.45, 0.85], jag: 3,
  });
  for (let x = 6 + r() * 34; x < w - 8; x += 52 + r() * 46) trail(px, r, mid, x, 66, FIRES, 24 + r() * 16);
  const near = hillLine(w, r, { base: 62, amp: 13, wave: 58, rough: 2 });
  fillBelow(px, near, (x, y, d) => (d === 0
    ? '#826673'
    : (y + Math.round((nz(x / 24, 5) - 0.5) * 12)) % 7 === 0 ? '#927883' : nz(x / 5, y / 2) > 0.64 ? '#A98F99' : '#9F858F')); // fields in steps, too dark to tell what grows there
  for (let i = 0; i < w / 58; i++) { // hamlets, a light in every one
    const x = 4 + Math.floor(r() * (w - 26)), up = near[x + 8] - 4 - Math.floor(r() * 9);
    for (let k = 0; k < 2 + Math.floor(r() * 2); k++) {
      const X = x + k * 8, y = h - up - (k % 2) * 3;
      px.rect(X, y - 3, 6, 4, '#C6A798').hline(X - 1, y - 4, 8, '#6F5561').hline(X, y - 5, 6, '#826673').rect(X + 2, y - 2, 2, 2, FIRES[1]);
    }
  }
  for (let x = 10 + r() * 30; x < w - 8; x += 44 + r() * 50) trail(px, r, near, x, 40, FIRES, 26 + r() * 12);
  mist(px, { from: 74, to: 34, seed });
  return px;
}

/* --------------------------------------------------- particles and creature */
const particles: ParticleSet = {
  speed: [18, 32],
  items: [
    [22, (r) => one(pick(r, [['ab'], ['a', 'b'], ['ab', 'b.'], ['a']]), pick(r, [{ a: FIRE[2], b: FIRE[0] }, { a: FIRE[1], b: FIRE[0] }])), 'fall'], // an ember
    [14, () => one(['.a.a.', 'abbba', '.bcb.', 'abbba', '.a.a.'], { a: BLOOM[1], b: BLOOM[2], c: BLOOM[0] }), 'fall'], // buckwheat
    [9, (r) => one(pick(r, [['ab'], ['a', 'b'], ['a.', '.b']]), { a: BLOOM[1], b: BLOOM[0] }), 'fall'],
    [15, () => one(['..a..', '..a..', 'aabaa', '..a..', '..a..'], { a: '#F6CB74', b: FIRE[1] }), 'twinkle'], // a spark
    [13, () => one(['.a.', 'aba', '.a.'], { a: '#F6CB74', b: FIRE[1] }), 'twinkle'],
    [9, () => one(['a'], { a: FIRE[0] }), 'twinkle'],
  ],
};
/** A flame on two legs, out for a walk. */
const LITTLE = [
  '.......a.........', '......aa.........', '......aba........', '..a...abba....a..', '..a..aabbba...a..', '..aa.abbbbba.aa..', '..abaabbccbbaba..', '.aabbbbccccbbbaa.', '.abbbbccccccbbba.', '.abbcccckcckccba.', '.abbccddkddkdcba.', '.abpcddddddddpba.', '..abcddddrrddba..', '..aabcdddddcbaa..', '....aabbbbbaa....', '.....o.....o.....', '.....oo....oo....',
];
const critter: Critter = { px: new Px(17, 17).sprite(LITTLE, { a: FIRE[0], b: FIRE[1], c: FIRE[2], d: FIRE[3], k: INK, r: '#C2472F', p: '#F0875A', o: '#A84A1C' }, 0, 0), faces: 1 };

export const art: SkinArt = { stripH: PLACE_H, strip: torchStrip, backdrop: torchBack, particles, critter };
