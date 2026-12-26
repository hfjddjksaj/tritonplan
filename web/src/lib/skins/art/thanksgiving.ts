// Thanksgiving: a November evening in a long house with its front taken off, by candlelight. On the table lies a turkey
// larger than anybody who came to eat it. Clawd waits at table and brings the next course under a silver cover, and nobody
// but the cat knows what is in there. All along the house there is too much of everything: the potatoes erupt, a plate has
// become a tower, the oven smokes, a button gives up, and a turkey in a scarf looks in and is glad to be outside.
import { BACKDROP_H } from '../look';
import { Px, mound, noise2, rng, type Dice } from './px';
import { T, boxOf, clampI, cut, flipped, lay, one, pick, shuffled, spread } from './kit';
import { BANG, MID, held, pose, script } from './clawd';
import { act, inOrder } from './stage';
import { GREY, HAIRS, SKINS, edge, kid, person, who, type KidLook, type Look, type Outfit, type Who } from './folk';
import type { Beat, Critter, Part, ParticleSet, SkinArt, Strip } from './types';

const HOUSE_H = 102;
const G = HOUSE_H - 12, top = G - 1; // the first row of the floor, and the row that feet stand on

/* Each from its deepest shade to its palest. */
const CRAN = ['#8F2F4C', '#B34661', '#CF7488', '#E6AEB8', '#F6DEE1'];
const SAGE = ['#6F8069', '#8FA086', '#AFBDA4', '#CDD7C3', '#E5EBDD'];
const CREAM = ['#C2954F', '#E2BE7B', '#F2DAA5', '#FAECC9', '#FFF9EA'];
const WALNUT = ['#74503E', '#96694D', '#B78A67', '#D3B08D', '#E9D5BA'];
const ROAST = ['#8E4B2B', '#B26A34', '#CF8A42', '#E8AF60', '#F8D998'];
const PUMPKIN = ['#B9592A', '#DB8038', '#F0A958', '#F9CD8E'];
const SILVER = ['#878EA0', '#B3BAC8', '#D8DDE6', '#F4F6FA'];
const DUSK = ['#5F6292', '#7B7EAC', '#9FA2C8', '#C6C5DF', '#E6DCE6'];
const FUR = ['#4D4454', '#6A5F70', '#877C8C']; // the cat's, who has dressed for dinner
const HOUND = ['#8A5D42', '#B78258', '#DDBE98', '#FBF1E2'];
const INK = '#3B3540', WHITE = '#FFFFFF';

/** The line around things here: a deeper shade of the thing's own colour, never black. */
function line(c: string): string {
  if (c.length > 7) return ''; // light and steam have no edge
  if (c === WHITE) return '#A79C92';
  if (c === INK) return '#6A6170';
  if (CRAN.includes(c)) return '#7F2A45';
  if (SAGE.includes(c)) return '#5F705A';
  if (CREAM.includes(c)) return '#A97F42';
  if (WALNUT.includes(c)) return '#64432F';
  if (ROAST.includes(c)) return '#75391F';
  if (PUMPKIN.includes(c)) return '#96451F';
  if (SILVER.includes(c)) return '#737A8E';
  if (DUSK.includes(c)) return '#54577F';
  if (FUR.includes(c)) return '#3F3745';
  if (HOUND.includes(c)) return '#74503A';
  if (c === '#4A3A40' || c === '#3B3540' || c === '#2F2B33') return '#40353A';
  return c === GREY ? '#9C99A6' : edge(c);
}

type Rows = string[];
type Pal = Record<string, string>;
/** A small drawing with its line round it; it starts one px up and left of where it is typed. */
const framed = (rows: Rows, pal: Pal, flip = false): Px => new Px(Math.max(...rows.map((s) => s.length)) + 2, rows.length + 2).sprite(rows, pal, 1, 1, { flip }).outline(line);
const put = (on: Px, rows: Rows, pal: Pal, x: number, y: number, flip = false): void => lay(on, framed(rows, pal, flip), x - 1, y - 1);

/* ------------------------------------------------------------ the family */
const GREYS = ['#77727E', '#625D69'];
const OUTFITS: Outfit[] = [ // the good jumpers
  [CRAN[1], CRAN[0], CREAM[3], GREYS[0], GREYS[1]], [SAGE[1], SAGE[0], CREAM[4], WALNUT[1], WALNUT[0]], [CREAM[1], CREAM[0], CRAN[1], '#7F8AA0', '#69748A'],
  ['#F1E4CB', '#DBC7A2', CRAN[1], SAGE[0], '#5D6D58'], ['#8D86AE', '#736C94', CREAM[3], WALNUT[1], WALNUT[0]], ['#C98B5C', '#A96E45', CREAM[4], GREYS[0], GREYS[1]],
];
type Kin = (o: Outfit, more?: Partial<Who>) => Who;
/** The people of one room belong together: faces of one shade, or the next. */
function kinOf(r: Dice): Kin {
  const b = pick(r, [0, 0, 0, 1, 1, 1, 2, 2, 3]), all = [SKINS[b], SKINS[b === 3 ? 2 : b + (r() < 0.5 && b > 0 ? -1 : 1)]];
  return (o, more) => { for (;;) { const p = who(r, o, more); if (all.includes(p.s)) return p; } };
}
const OLD: Partial<Who> = { e: GREY, a: CRAN[1] };
/** What a face does: eyes wide and a small round mouth, a laugh that is red inside, a look to one side. */
type Mood = 'smile' | 'stare' | 'laugh' | 'shut' | 'aside';
/** (x, y): the brow's left end; `gap`: between the eyes; `way`: where it looks. */
function mood(p: Px, pal: Who, m: Mood, x: number, y: number, wide: number, way = -1): void {
  const mid = x + (wide >> 1), eyes = [mid - 1, mid + 1], red = pal.s === SKINS[3] ? '#6E2F38' : '#B4525F';
  for (let i = 1; i < wide - 1; i++) { p.set(x + i, y + 1, pal.s).set(x + i, y + 2, pal.s); if (i > 1 && i < wide - 2) p.set(x + i, y + 3, pal.s); }
  p.set(mid - 2, y + 3, pal.c).set(mid + 2, y + 3, pal.c);
  if (m === 'stare') { for (const X of eyes) p.set(X + way, y + 1, pal.k).set(X + way, y + 2, pal.k); p.set(mid + way, y + 3, red); }
  else if (m === 'laugh') { for (const X of eyes) p.set(X, y + 1, pal.k); p.hline(mid - 1, y + 3, 3, red); }
  else if (m === 'shut') { for (const X of eyes) p.set(X, y + 2, pal.c); p.set(mid, y + 3, red); }
  else for (const X of eyes) p.set(X + (m === 'aside' ? way : 0), y + 2, pal.k);
}
const lips = (p: Px, y: number, pal: Who): Px => { for (let x = 4; x < 11; x++) if (p.get(x, y) === pal.k) p.set(x, y, pal.s === SKINS[3] ? '#6E2F38' : '#B4525F'); return p; };
const grown = (pal: Who, { over, ...look }: Look, m?: Mood, way = -1): Px => person(pal, {
  line, ...look, over: (p) => { if (m) mood(p, pal, m, 3, 6, 9, way); else lips(p, 9, pal); over?.(p); },
});
const child = (pal: Who, { over, ...look }: KidLook, m?: Mood, way = -1): Px => kid(pal, {
  line, ...look, over: (p) => { if (m) mood(p, pal, m, 3, 5, 7, way); else lips(p, 8, pal); over?.(p); },
});
/** The two round glasses of a grandmother, over a face at (x, y). */
const glasses = (p: Px, x: number, y: number): void => { p.set(x + 2, y, CREAM[0]).set(x + 6, y, CREAM[0]).set(x + 4, y, CREAM[0]); };

/** Somebody sitting on a chair, looking to the left (or the right): 19 wide, 18 high; an arm goes from the shoulder over `arm`. */
function beside(pal: Who, hair: 'bare' | 'bun' | 'cap', arm: [number, number][], flip = false, m: 'smile' | 'laugh' = 'smile'): Px {
  const HAIR = {
    bare: ['.........', '.........', '.........', '.........', '..eeeee..'], bun: ['.........', '.....eee.', '.....eee.', '.....a...', '..eeeee..'],
    cap: ['.........', '.........', '..hhhhh..', '.Hhhhhhh.', 'HHHHHHHH.'],
  }[hair];
  const p = new Px(19, 18).sprite(HAIR, pal, 6, 1)
    .sprite(['.eeeeeee.', '.ssssssee', '.skskssee', '..cssse..'], pal, 6, 6)
    .sprite(['..jjjjJ..', '.jjjjjjJ.', '.jjjjjjJ.', '.jjjjjjJ.', 'ppppppPP.', 'pp.......', 'bb.......'], pal, 6, 10);
  if (m === 'laugh') p.hline(8, 9, 2, '#B4525F');
  arm.forEach(([x, y], i) => p.set(8 + x, 12 + y, i === arm.length - 1 ? pal.s : pal.J));
  p.outline(line);
  return flip ? flipped(p) : p;
}

/* --------------------------------------------------------------- the feast */
const FRILL = ['.w.w.w.', 'wwwwwww', 'wuwuwuw', '.wwwww.', '.uwwwu.'];
/** The one everybody came for, breast to the left, legs in the air with their paper frills on: 54 by 46, it lies on row 43. */
function turkey(r: Dice): Px {
  const seed = 11 + Math.floor(r() * 5), p = new Px(54, 46), layer = (lobes: [number, number, number][], more?: (q: Px) => void) => {
    const q = new Px(54, 46);
    mound(q, lobes, ROAST, { seed, noise: 0.13, grain: 3.4, rim: false });
    more?.(q);
    q.outline(line);
    lay(p, q, 0, 0);
  };
  const frill = (q: Px, x: number, y: number) => q.sprite(FRILL, { w: WHITE, u: CRAN[3] }, x, y);
  // the far leg, the body, the near leg over it, a folded wing
  layer([[31, 19, 7], [35, 14, 5], [38, 10, 3.6], [40, 8, 2.6]], (q) => frill(q, 38, 1));
  layer([[15, 27, 13.5], [22, 24, 14], [29, 27, 13.5], [36, 31, 10], [12, 32, 9.5], [24, 33, 10.5]], (q) => {
    for (let i = 0; i < 9; i++) q.set(9 + i, 18 - Math.round(3.4 * Math.sin((i / 11) * Math.PI)), WHITE)
      .set(8 + i, 19 - Math.round(3.4 * Math.sin((i / 11) * Math.PI)), CREAM[3]); // it shines
    for (let i = 0; i < 26; i++) {
      const x = 6 + Math.floor(r() * 36), y = 16 + Math.floor(r() * 24);
      if (q.get(x, y)) q.set(x, y, pick(r, [ROAST[1], ROAST[2], SAGE[0]]));
    } // pepper and sage
  });
  layer([[35, 29, 8.6], [40, 23, 6.4], [43.5, 17.5, 4.4], [45.5, 14, 3]], (q) => { frill(q, 44, 7); q.line(31, 24, 33, 22, CREAM[3]).line(32, 24, 34, 22, ROAST[4]); });
  layer([[17, 32, 6.4], [22, 34, 5.6], [27, 36, 3.8]], (q) => { q.line(14, 34, 21, 38, ROAST[1]).line(18, 32, 26, 37, ROAST[1]).hline(14, 28, 4, ROAST[4]); });
  return p;
}
/** What it lies on, and what lies round it: 58 by 12. */
function dressing(r: Dice): Px {
  const p = new Px(58, 12);
  p.ellipse(29, 8, 27.5, 3.4, SILVER[1]).ellipse(29, 7.2, 27.5, 3, SILVER[2]).hline(8, 10, 42, SILVER[0]);
  let last = -1;
  for (let x = 3; x < 53; x += 3 + Math.floor(r() * 2)) {
    let k = Math.floor(r() * 5); if (k === last) k = (k + 1) % 5; last = k;
    const y = 4 + Math.floor(r() * 2);
    if (k === 0) p.sprite(['.oo.', 'oyyo', 'oyyo', '.oo.'], { o: PUMPKIN[1], y: PUMPKIN[2] }, x, y); // a slice of orange
    else if (k === 1) p.sprite(['cc.', 'cCc', '.cc'], { c: CRAN[1], C: CRAN[2] }, x, y + 1);
    else p.sprite([['.g..g.', 'gLggLg', 'gggLgg', '.gGgg.'], ['g..g..', 'LggLg.', 'gLgggg', '.gGGg.']][k % 2], { g: SAGE[1], G: SAGE[0], L: SAGE[2] }, x - 1, y);
  }
  return p.outline(line);
}
/** A pie with one piece out of it, seen a little from above: 26 by 14, its foot on row 12. */
function pie(): Px {
  const p = new Px(28, 16), cx = 14, cy = 6, top_ = (x: number, y: number) => ((x + 0.5 - cx) / 12) ** 2 + ((y + 0.5 - cy) / 5) ** 2 <= 1,
    gone = (x: number, y: number) => { const a = Math.atan2((y + 0.5 - cy) * 2.3, x + 0.5 - cx); return a > 0.72 && a < 1.72 && y > cy - 1; };
  for (let y = 0; y < 16; y++) for (let x = 0; x < 28; x++) {
    const X = x + 0.5 - cx, rim = (X / 10) ** 2 + ((y + 0.5 - cy) / 3.8) ** 2 > 1, edge = top_(x, y - 1) || top_(x, y - 2) || top_(x, y - 3) || top_(x, y - 4);
    if (top_(x, y) && !gone(x, y)) p.set(x, y, rim ? ((x * 3 + y * 2) % 5 < 2 ? CREAM[1] : CREAM[2]) : X + (y - cy) * 2 < -5 ? PUMPKIN[2] : PUMPKIN[1]);
    else if (top_(x, y) || edge) p.set(x, y, gone(x, y) ? (gone(x, y - 3) || y > cy + 5 ? SILVER[3] : PUMPKIN[0]) : x % 3 === 0 ? CREAM[0] : CREAM[1]);
  }
  p.sprite(['..w..', '.www.', 'wwwwu', '.uuu.'], { w: WHITE, u: CREAM[3] }, 7, 2);
  p.hline(5, 12, 18, SILVER[1]).hline(7, 13, 14, SILVER[0]);
  return p.outline(line);
}
/** Where things are on and around the table, counted from the middle of the turkey. */
const TABLE = { a: -53, b: 37, y: top - 12 }, STEPS: [number, number, number][] = [[-58, -54, 4], [-54, -49, 8]], DISH = -32, STAND = -47, GRAN = -64, NAP = -9, THIEF = 32, CARVER = 31;
/** How high the ground is under Clawd at column x from the middle: the floor, two steps, the table. */
const rung = (x: number): number => (x >= -48 ? TABLE.y : x >= -53 ? top - 8 : x >= -57 ? top - 4 : top);

/** The recess with the light of the candles in it, the table and the meal. */
function banquet(back: Px, mid: Px, near: Px, parts: Part[], glows: Glow[], r: Dice, cx: number): void {
  const tt = TABLE.y, ax = cx + 1, R = 37, spring_ = top - 38;
  // an arch in the panelling: light in the middle, in rings
  const nz = noise2(Math.floor(r() * 1e6) + 3), ring = ['#FFF8E2', '#FEF1CB', '#FAE8BB', '#EFE3BE', '#DEDDBE', '#CFD6BE'];
  for (let y = spring_ - R; y < top; y++) for (let x = ax - R; x <= ax + R; x++) {
    const d = Math.hypot(x - ax, y < spring_ ? y - spring_ : 0); if (d > R) continue;
    if (d > R - 3) { back.set(x, y, d > R - 1 ? SAGE[2] : d > R - 2 ? CREAM[4] : SAGE[1]); continue; }
    const l = Math.hypot(x - cx, (y - (top - 34)) * 1.05) + (nz(x / 6, y / 5) - 0.5) * 6;
    back.set(x, y, ring[Math.max(0, Math.min(5, Math.floor((l - 15) / 5)))]);
  }
  back.sprite(['.www.', 'wwwww', 'wwwww', 'uwwwu', '.uwu.', '..u..'], { w: CREAM[4], u: SAGE[1] }, ax - 2, spring_ - R - 1);
  // oak leaves and berries over it, thicker to one side
  const lean = r() < 0.5 ? -1 : 1, leaves = new Px(mid.w, mid.h);
  for (let i = 0; i < 24; i++) {
    const a = -Math.PI / 2 + lean * (0.16 + (i / 23) * 1.02) + (r() - 0.5) * 0.14, d = R - 1 + (r() - 0.4) * 6, x = Math.round(ax + Math.cos(a) * d),
      y = Math.round(spring_ + Math.sin(a) * d);
    if (i % 5 === 4) leaves.sprite(['c.', 'Cc', 'cc'], { c: CRAN[1], C: CRAN[2] }, x, y); else leaves.sprite(pick(r, OAK), {
      a: pick(r, [PUMPKIN[1], CREAM[1], CRAN[2], SAGE[1], ROAST[2]]), b: WALNUT[2],
    }, x - 2, y - 2, { flip: r() < 0.5 });
  }
  leaves.outline((c) => (c === WALNUT[2] ? '' : line(c))); lay(near, leaves, 0, 0);
  // candles in brackets on either side
  for (const x of [cx - 29, cx + 31]) {
    const y = top - 45; glows.push([x, y - 5, 12]);
    mid.rect(x - 1, y - 2, 3, 6, CRAN[2])
      .vline(x - 1, y - 2, 6, CRAN[3]).hline(x - 2, y + 4, 5, CREAM[1]).hline(x - 1, y + 5, 3, CREAM[0]).vline(x, y + 6, 4, CREAM[0])
      .set(x, y + 10, CREAM[1]);
    flame(parts, r, x, y - 3);
  }

  // the table: a cream cloth with a cranberry border, lifted a little where the dog lies
  const set = new Px(mid.w, mid.h), a = cx + TABLE.a, w = TABLE.b - TABLE.a + 1;
  for (const x of [a + 4, a + w - 8]) set.rect(x, tt + 2, 4, 11, WALNUT[1]).vline(x, tt + 2, 11, WALNUT[2]);
  set.rect(a + 8, top - 4, w - 16, 5, '#B79A8B').rect(a + 8, top - 4, w - 16, 1, '#A28475');
  for (let x = 0; x < w; x++) {
    const k = (x + 3) % 13, fold = k === 0 || k === 12, dog = Math.abs(x + TABLE.a - NAP) < 10 ? 2 : 0, h = (k < 2 || k > 10 ? 8 : 9) - dog;
    for (let y = 0; y < h; y++) set.set(a + x, tt + y, y === 0 ? WHITE : y === h - 1 ? CRAN[1] : y === h - 3 ? CRAN[2] : fold && y > 1 ? '#E9D9BC' : k > 9 ? '#F5E9D0' : '#FDF5E4');
  }
  // steps to it
  for (const [x0, x1, h] of STEPS) set.rect(cx + x0 + 1, top - h, x1 - x0, h + 1, WALNUT[2])
    .hline(cx + x0 + 1, top - h, x1 - x0, WALNUT[4]).hline(cx + x0 + 1, top - h + 1, x1 - x0, WALNUT[3]).vline(cx + x1, top - h + 1, h, WALNUT[1]);
  set.rect(cx - 55, top - 1, 4, 2, WALNUT[1]);

  set.outline(line); lay(near, set, 0, 0);
  // the turkey, and at its foot whatever there was still room for
  lay(near, turkey(r), cx - 24, tt - 45); lay(near, dressing(r), cx - 26, tt - 9);
  lay(near, pie(), cx + 11, tt - 13);
  for (let i = 0; i < 5; i++) {
    const p = new Px(4, 9).sprite(pick(r, [['..a.', '.aa.', '.a..', 'aa..', 'a...', '.a..', '.aa.'], ['.a..', '.aa.', '..a.', '..aa', '.aa.', '.a..', '..a.']]), { a: '#FFFFFFB0' }, 0, 1);
    parts.push({
      type: 'puff', px: p, x: cx - 16 + i * 6 + Math.floor(r() * 8), y: tt - 42, rise: 22 + i * 2, drift: i % 2 ? -4 : 5, dur: T(4.6 + r()),
      delay: T(-i * 1.1 - r()), at: 0.15 + i * 0.16,
    });
  }
  for (let i = 0; i < 2; i++) parts.push({
    type: 'drop', px: one(pick(r, OAK), { a: pick(r, [PUMPKIN[1], CREAM[1], CRAN[2]]), b: WALNUT[2] }),
    x: ax + lean * (17 + Math.floor(r() * 16)) - 3, y: spring_ - 26 + Math.floor(r() * 10), fall: 62, drift: lean * (r() < 0.5 ? -7 : 6),
    dur: T(9 + r() * 5), delay: T(-r() * 12),
  }); // off the garland
  for (const [x, y] of shuffled(r, [[-14, -29], [2, -34], [12, -20], [-18, -20], [-4, -23], [15, -28]])
    .slice(0, 3)) parts.push({
      type: 'blink', px: one(['..a..', '..a..', 'aabaa', '..a..', '..a..'], { a: '#FFF6D8', b: WHITE }), x: cx + x, y: tt + y,
      dur: T(2.6 + r() * 1.6), delay: T(-r() * 4),
    });
}
const OAK = [['.aa.a.', 'aabaaa', '.abbaa', 'aaabb.', '.a.a.b'], ['.a.a..', 'aaaaa.', '.abba.', 'aaabaa', '..a.b.'], ['..a...', '.aaa..', 'aabaa.', '.aba.a', '..b...']];
type Glow = [x: number, y: number, rad: number];
/** `o` over `u`, `a` of it. */
const mix = (u: string, o: string, a: number): string => '#'
  + [1, 3, 5].map((i) => Math.round(parseInt(o.slice(i, i + 2), 16) * a + parseInt(u.slice(i, i + 2), 16) * (1 - a)).toString(16).padStart(2, '0')).join('');
/** Light round a flame, in rings, on whatever is behind it. */
function shine(px: Px, [x, y, rad]: Glow, floor = Infinity): void {
  for (let j = Math.floor(y - rad); j <= y + rad; j++) for (let i = Math.floor(x - rad); i <= x + rad; i++) {
    const d = Math.hypot(i - x, j - y) / rad; if (d > 1 || !px.in(i, j)) continue;
    const a = (d < 0.34 ? 0.92 : d < 0.62 ? 0.62 : 0.34) * (j >= floor ? 0.35 : 1), u = px.get(i, j);
    if (!u || u.length > 7) px.d[j * px.w + i] = `#FFF1C2${Math.round(a * 255).toString(16).padStart(2, '0')}`; else px.set(i, j, mix(u, '#FFF1C2', a));
  }
}
/** A flame whose foot is at (x, y). */
function flame(parts: Part[], r: Dice, x: number, y: number): void {
  const d = T(0.9 + r() * 0.7);
  [
    ['..a..', '..a..', '.aba.', '.aba.', '..b..'], ['.....', '...a.', '.aba.', '.aba.', '..b..'], ['..a..', '.aa..', '.aba.', '.bba.', '..b..'],
  ].forEach((rows, of) => parts.push({ type: 'frame', px: one(rows, { a: PUMPKIN[2], b: '#FFF4C4' }), x: x - 2, y: y - 4, of, n: 3, dur: d }));
}

/* ------------------------------------------------------- what is under it */
/** The dish on its way: 33 by 29, its foot is (16, 26). */
const TRAY = { w: 33, h: 29, x: 16, y: 26 };
const CAT_PAL: Pal = { c: FUR[1], C: FUR[0], l: FUR[2], w: '#F6F0EC', p: CRAN[2], P: CRAN[0], y: '#F3D36B', k: INK, o: '#F6E7CF' };
const CATS: Record<string, Rows> = {
  nap: ['................', '................', '................', '..c..c..........', '..cccc..cccc....', '..CcCcccccccc...', '..wpwccccccccc..', '.cwwwcccccccccc.', '.ccwwwwccccccCw.'],
  flick: ['................', '................', '..............w.', '..c..c........c.', '..cccc..cccc..c.', '..CcCccccccccc..', '..wpwcccccccc...', '.cwwwccccccccc..', '.ccwwwwcccccccc.'],
  eye: ['................', '................', '................', '..c..c..........', '..cccc..cccc....', '..ycCcccccccc...', '..wpwccccccccc..', '.cwwwcccccccccc.', '.ccwwwwccccccCw.'],
  look: ['................', '..c...c.........', '..cc.cc.........', '..ccccc.........', '..kyckyccccc....', '..cwpwccccccc...', '..cwwwcccccccc..', '..cwwwwcccccccc.', '..wwcwwcccccCCw.'],
  yawn: ['..c...c.........', '..cc.cc.........', '..ccccc.........', '..CcccC.........', '..wpppwccccc....', '..wpPpwcccccc...', '..cwpwcccccccc..', '..cwwwwcccccccc.', '..wwcwwcccccCCw.'],
};
/** Every state the dish is in. `open`: without its cover. */
function dishes(): Record<string, Px> {
  const { w, h, x, y } = TRAY, blank = () => new Px(w, h);
  const plate = (p: Px) => p.sprite(['.ggLg.....gLggg.ggLgg'.slice(0, 19)], { g: SAGE[1], L: SAGE[2] }, x - 9, y - 2).hline(x - 10, y - 1, 21, SILVER[3]).hline(x - 9, y, 19, SILVER[1]);
  const cover = (p: Px, up = 0, dx = 0) => {
    for (let j = 0; j < 12; j++) for (let i = -9; i <= 9; i++) {
      if ((i / 9.6) ** 2 + ((11.5 - j) / 12) ** 2 > 1) continue;
      const lit = i + (11 - j) * 0.35;
      p.set(x + i + dx, y - 13 - up + j, j > 9
        ? (j === 11 ? SILVER[0] : SILVER[3])
        : lit < -4.5 ? SILVER[3] : lit < -2.6 ? WHITE : lit < 3.4 ? SILVER[2] : lit < 6.6 ? SILVER[1] : SILVER[2]);
    }
    p.hline(x - 1 + dx, y - 14 - up, 3, SILVER[1]).sprite(['.aa.', 'abba', '.aa.'], { a: CREAM[1], b: CREAM[3] }, x - 1 + dx, y - 17 - up); // a knob
    p.set(x - 4 + dx, y - 9 - up, WHITE).set(x - 5 + dx, y - 8 - up, WHITE);
    return p;
  };
  const tail = (p: Px, long: number) => {
    const t: [number, number][] = [[10, -3], [11, -3], [12, -4], [13, -5], [13, -6], [13, -7], [12, -8]];
    t.slice(0, long).forEach(([a, b], i) => p.set(x + a, y + b, i === long - 1 && long > 3 ? CAT_PAL.w : FUR[1]).set(x + a, y + b + 1, i < 3 ? FUR[1] : null));
    return p;
  };
  const paw = (p: Px, long: number) => p.rect(x - 10 - long, y - 4, long + 1, 2, FUR[1]).rect(x - 11 - long, y - 4, 2, 2, CAT_PAL.w);
  const eyes = (p: Px) => { p.hline(x - 8, y - 3, 17, FUR[0]).hline(x - 8, y - 4, 17, FUR[0]).rect(x - 4, y - 4, 2, 2, CAT_PAL.y).rect(x + 1, y - 4, 2, 2, CAT_PAL.y); return p; };
  /** Leaning: rows pushed aside, columns up and down, which is as good as turned. */
  const tip = (p: Px, t: number): Px => {
    const a = blank(), b = blank();
    for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) { const c = p.get(i, j); if (c) a.set(i - Math.round((y - j) * t * -1), j, c); }
    for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) { const c = a.get(i, j); if (c) b.set(i, j - Math.round((i - x) * t * -1), c); }
    return b;
  };
  const lined = (p: Px) => p.outline(line);
  const shut = () => cover(plate(blank())), open = (cat: string) => {
    const p = plate(blank());
    p.sprite(CATS[cat], CAT_PAL, x - 9, y - 10);
    p.sprite(['oo...', '.ooo.', '...oo'], { o: CAT_PAL.o }, x + 5, y - 12 + 9).set(x + 9, y - 1, CAT_PAL.o);
    return lined(p);
  };
  const L = -0.16, L2 = -0.34, R = 0.16;
  return {
    none: blank(), level: lined(shut()), tail: lined(tail(shut(), 7)), tip: lined(tail(shut(), 4)), left: lined(tip(shut(), L)), leftTail: lined(tip(tail(shut(), 7), L)), right: lined(tip(shut(), R)), rightTail: lined(tip(tail(shut(), 6), R)),
    far: lined(tip(tail(shut(), 7), L2)), slid: lined(tip(paw(cover(plate(blank()), 1, 3), 2), L2)), paw1: lined(paw(shut(), 1)), paw2: lined(paw(shut(), 4)), peek: lined(eyes(cover(plate(blank()), 3))),
    nap: open('nap'), flick: open('flick'), eye: open('eye'), look: open('look'), yawn: open('yawn'),
    lid: (() => { const p = blank(); cover(p); return lined(p); })(),
  };
}

/* ----------------------------------------------------------------- the dog */
const DOG_PAL: Pal = { b: HOUND[1], B: HOUND[0], w: HOUND[3], t: HOUND[2], k: INK, n: '#54424A', p: CRAN[2], o: '#FFF3DC' };
/** Seen from its left, 24 by 19, feet on the last row but one. What is still under the cloth is not drawn. */
const HOUNDS: Record<string, Rows> = {
  sleep: ['', '', '', '', '', '', '', '', '', '', '', '', '', '....bbbB..............', '..wwbBbBB............b', '.nwwwbbBB.ww.........b', '..wwww.BB.www.......bb'],
  wag: ['', '', '', '', '', '', '', '', '', '', '', '', '', '....bbbB...........b..', '..wwbBbBB...........b.', '.nwwwbbBB.ww........b.', '..wwww.BB.www.......bb'],
  ouch: [
    '', '', '', '', '', '', '', '', '', '', '....bbbb..............', '...bbbbbB.............', '...wkbkbBB............', '.nwwwbbbBB...........b',
    '..wwwwbBBB..........bb', '...ppww.BB.ww.......b.', '....www....www........',
  ],
  sniff0: [
    '', '', '', '', '', '', '', '', '.n....................', '.wwbbb................', '..wwkbbB..............', '...wwbbBB.............',
    '....wwbBBB............', '....wwwwBB..........b.', '....wwww..........bbb.', '....wwww.ww.......b...', '....www..www..........',
  ],
  sniff1: [
    '', '', '', '', '', '', '', '.n....................', '.wwbbb................', '..wwkbbB..............', '...wwbbBB.............',
    '....wwbBBB............', '....wwwwBB............', '....wwwwB...........b.', '....wwww...........bb.', '....wwww.ww.......bb..',
    '....www..www..........',
  ],
  walk0: [
    '', '', '', '', '', '.n....................', '.wwbbb................', '..wwkbbB...........b..', '...wwbbBB.........bb..',
    '....wwbBBttbbbbbbbb...', '....wwwBBbbbbbbbbb....', '.....wwwbbbbbbbbbb....', '.....wwwwbbbbbbtbb....', '.....wwwwwwwwwtttb....',
    '.....ww.ww...tt.tt....', '....ww...ww.tt...tt...', '....ww...ww.ww...ww...',
  ],
  walk1: [
    '', '', '', '', '', '.n................b...', '.wwbbb............bb..', '..wwkbbB...........b..', '...wwbbBB.........bb..',
    '....wwbBBttbbbbbbbb...', '....wwwBBbbbbbbbbb....', '.....wwwbbbbbbbbbb....', '.....wwwwbbbbbbtbb....', '.....wwwwwwwwwtttb....',
    '......wwww....tttt....', '......wwww....tttt....', '......ww.ww...ww.ww...',
  ],
  sit0: [
    '', '.n....................', '.wwbbb................', '..wwkbbB..............', '...wwbbBB.............', '....wwbBBB............',
    '.....wwwBB............', '.....wwwbbb...........', '.....wwwbbbb..........', '.....wwwwbbbb.........', '.....wwwwbbbbb........',
    '.....wwwwwbbbbb.......', '.....ww.wwtbbbb.....b.', '.....ww.wwttbbbb...bb.', '.....ww.wwtttbbbbbbb..', '.....ww.wwttttbbbbb...',
    '.....www.wwwwwww......',
  ],
  sit1: [
    '', '.n....................', '.wwbbb................', '..wwkbbB..............', '...wwbbBB.............', '....wwbBBB............',
    '.....wwwBB............', '.....wwwbbb...........', '.....wwwbbbb..........', '.....wwwwbbbb.........', '.....wwwwbbbbb.....b..',
    '.....wwwwwbbbbb....bb.', '.....ww.wwtbbbb.....b.', '.....ww.wwttbbbb...bb.', '.....ww.wwtttbbbbbbb..', '.....ww.wwttttbbbbb...',
    '.....www.wwwwwww......',
  ],
  huh: [
    '.....bb...............', '....bbbb..............', '.nwwwkbbB.............', '..wwwbbBBB............', '....wwbBBBB...........',
    '.....wwb.BB...........', '.....wwwbb............', '.....wwwbbb...........', '.....wwwbbbb..........', '.....wwwwbbbb.........',
    '.....wwwwbbbbb........', '.....wwwwwbbbbb.......', '.....ww.wwtbbbb.......', '.....ww.wwttbbbb......', '.....ww.wwtttbbbbbbbb.',
    '.....ww.wwttttbbbbb...', '.....www.wwwwwww......',
  ],
  catch: [
    '.oo.oo................', '..ooo.................', '.nwoobb...............', '..wwkbbB..............', '..wwwbbBB.............',
    '....wwbBBB........b...', '.....wwwBB.......bb...', '.....wwwbbbb....bb....', '......wwwbbbbbbbb.....', '......wwwwbbbbbb......',
    '.....wwwwwbbbbbb......', '....ww.ww..ttbbb......', '....w..w....tt.tt.....', '............tt.tt.....', '...........tt.tt......',
    '...........ww.ww......', '',
  ],
  chew0: [
    '', '', '', '', '', '', '', '', '', '', '', '....bbbB..............', '...bbbbBB.............', '.nwwCbbBB............b',
    '..wwwbbBB.ww.........b', 'oowwww.BB.www.......bb', 'ooooooo...............',
  ],
  chew1: ['', '', '', '', '', '', '', '', '', '', '', '', '....bbbB...........b..', '..wwbbbBB...........b.', '.nwwCbbBB...........b.', 'oowwwwbBB.ww........bb', 'ooooooo...www.........'],
};
const hounds = (): Record<string, Px> => {
  const pal = { ...DOG_PAL, C: HOUND[0] }, out: Record<string, Px> = {};
  for (const [k, rows] of Object.entries(HOUNDS)) out[k] = new Px(24, 19).sprite(rows, pal, 1, 1).outline(line);
  const boned = (k: string) => { const p = new Px(24, 19).sprite(HOUNDS[k], pal, 1, 1).sprite(['o....', 'ooooo', 'o....'], pal, 0, 7); return flipped(p.outline(line)); }; // home with it
  out.trot0 = boned('walk0'); out.trot1 = boned('walk1');
  return out;
};

/* ----------------------------------------------------------- a course */
/** A leg of it as long as Clawd is wide, with less and less on it. */
const LEGS: Rows[] = [
  ['..mmmm..', '.mhhmmm.', 'mhhmmmmM', 'mhmmmmmM', 'mmmmmmMM', 'mmmmmmMM', '.mmmmMM.', '..mmMM..', '...oo...', '...oo...', '..oooo..', '..o..o..'],
  ['..mm....', '.mhhm...', 'mhhmmo..', 'mhmmoo..', 'mmmmmo.M', 'mmmmmmMM', '.mmmmMM.', '..mmMM..', '...oo...', '...oo...', '..oooo..', '..o..o..'],
  ['...oo...', '...oo...', '..moo...', '.hmmo...', '.mmmoo..', '.mmmmmM.', '.mmmmMM.', '..mmMM..', '...oo...', '...oo...', '..oooo..', '..o..o..'],
  ['..o..o..', '..oooo..', '...oo...', '...oo...', '...oo...', '...oom..', '..mmmM..', '..mmMM..', '...oo...', '...oo...', '..oooo..', '..o..o..'],
  ['..o..o..', '..oooo..', '...oo...', '...oo...', '...oo...', '...oo...', '...oo...', '...oo...', '...oo...', '...oo...', '..oooo..', '..o..o..'],
];
const LEG_PAL: Pal = { m: ROAST[2], h: ROAST[4], M: ROAST[1], o: '#FFF3DC' };
/** About the middle of its body, the other way round. */
const about = (p: Px): Px => { const o = new Px(p.w, p.h); for (let y = 0; y < p.h; y++) for (let x = 0; x < p.w; x++) o.set(2 * MID - x, y, p.get(x, y)); return o; };
const CLAY = '#D77757', LID = '#9C4A32';
/** Clawd after a leg of that turkey: as broad as it is long. `n`: how full; `out`: breathing out. */
function full(n: 1 | 2, out: boolean, eyes: 'open' | 'shut', more?: (p: Px) => void): Px {
  const p = new Px(25, 21), foot = 20, rx = n > 1 ? 7.4 - (out ? 0.7 : 0) : 5.8, ry = n > 1 ? 5.4 - (out ? 0.6 : 0) : 4.2, cy = foot - ry + 0.3;
  p.ellipse(MID + 0.5, cy, rx, ry, CLAY).rect(MID - 4, Math.round(cy - ry), 9, 5, CLAY);
  const y = Math.round(cy - ry);
  for (const x of [MID - 3, MID + 3]) eyes === 'shut' ? p.set(x, y + 2, LID) : p.vline(x, y + 1, 2, '#141414');
  for (const s of [-1, 1]) p.set(MID + s * Math.round(rx + 0.6), cy, CLAY).set(MID + s * Math.round(rx + 1.4), cy + (n > 1 ? 0 : 1), CLAY);
  for (const x of [-4, -2, 2, 4]) p.set(MID + x, foot, CLAY);
  const was = [...p.d]; p.outline('#FFFFFFd9'); for (let i = 25 * 20; i < p.d.length; i++) p.d[i] = was[i];
  if (n > 1) p.sprite(['.a.a.', '..a..'], { a: '#C2613F' }, MID - 2, y + 5); // a button of its own
  more?.(p);
  return p;
}
const BIB = ['wwwwwww', '.wcwcw.', '..www..', '...w...'];

/**
 * The next course. Clawd has the dish on its head, as wide as two of it, and does not see the tail that hangs out behind.
 * It treads on a paw under the tablecloth: everything slides, and is held with one claw. The dog has a smell in its nose
 * and comes along. Up the steps, on the table, a bow, and the cover comes off: the cat has eaten it all and is asleep in the
 * parsley. Everybody looks at it but Clawd, who is still being proud. The cover goes back on very quickly. Grandmother has
 * kept a leg for the waiter. It eats all of it, is as round as a ball, sleeps, and takes the dish back to the kitchen as
 * it is, to bring the next one, which is how the round began.
 */
function serve(cx: number, r: Dice, near: Px): Part[] {
  const kin = kinOf(r), tt = TABLE.y;
  const legs = LEGS.map((rows) => held(rows, LEG_PAL, [3, 11], line(ROAST[2])));
  const bibbed = (p: Px, y = 15): Px => { p.sprite(BIB, { w: WHITE, c: CRAN[2] }, MID - 3, y); return p; };
  /** The leg in its left claw: held up, or at its mouth. */
  const eats = (i: number, bite: boolean): Px => about(bibbed(pose({
    look: 1, shut: bite, right: bite ? 'down' : 'up', left: bite ? 'down' : 'out', legs: bite ? 'folded' : undefined, item: legs[i],
  }), bite ? 18 : 16));
  const bubble = (n: number) => (p: Px): void => { const R = [1, 1.8, 2.8][n]; p.disc(MID + 6 + R, 8 - R, R, '#DCEBF4').set(MID + 6 + R, 7 - R * 1.5, WHITE); };
  const s = script({
    still: {}, left: { look: -1 }, right: { look: 1 }, blink: { shut: true }, low: { legs: 'folded' }, cheer: { left: 'out', right: 'out' }, high: { legs: 'air', left: 'out', right: 'out' },
    c0: { look: -1, legs: 'a', left: 'up', right: 'up' }, c1: { look: -1, legs: 'b', left: 'up', right: 'up' }, d0: { look: 1, legs: 'a', left: 'up', right: 'up' }, d1: { look: 1, legs: 'b', left: 'up', right: 'up' },
    carry: { left: 'up', right: 'up' }, sag: { left: 'up', right: 'up', legs: 'folded', shut: true }, strain: { left: 'up', right: 'up', shut: true },
    trip: { look: -1, legs: 'air', left: 'out', right: 'up' }, save0: { look: -1, left: 'up', right: 'out', legs: 'air' }, save1: { look: -1, left: 'up', right: 'out', legs: 'a' }, phew: { left: 'up', right: 'up', shut: true, legs: 'a' },
    down: { look: 1, right: 'fore', left: 'fore' }, reach: { look: 1, right: 'out' }, tada: { left: 'up', right: 'up', shut: true }, proud: { left: 'up', right: 'up', shut: true, legs: 'folded' }, glance: { look: 1, left: 'up', right: 'up' },
    oh: { look: 1, left: 'up', right: 'up', legs: 'air' }, bang: { look: 1, over: BANG }, hush: { look: -1, left: 'over' }, hum0: { look: -1, legs: 'a' }, hum1: { look: -1, legs: 'b' }, take: { look: -1, left: 'up' },
    e0: eats(0, false), b0: eats(0, true), e1: eats(1, false), b1: eats(1, true), e2: eats(2, false), b2: eats(2, true), e3: eats(3, false), b3: eats(3, true), e4: eats(4, false),
    f1: full(1, false, 'open', (p) => bibbed(p, 16)), f1s: full(1, false, 'shut'), f2: full(2, false, 'open'), z0: full(2, false, 'shut', bubble(0)), z1: full(2, true, 'shut', bubble(1)), z2: full(2, false, 'shut', bubble(2)), z3: full(2, true, 'shut', bubble(0)), f2s: full(2, false, 'shut'),
    throw: { look: 1, left: 'out', right: 'out', legs: 'air' },
  });
  type Name = Parameters<typeof s.put>[0];
  /** One of these drawings after another: only those that are shown get on the sheet. */
  const reel = (draw: Record<string, Px>) => {
    const used: string[] = [], beats: Beat[] = []; let last = '';
    return {
      put(k: string, x: number, y: number, at: number) {
        if (`${k} ${x} ${y}` === last) return;
        last = `${k} ${x} ${y}`;
        if (!used.includes(k)) used.push(k);
        beats.push([at, x, y, used.indexOf(k)]);
      },
      part: (dur: number) => act(used.map((k) => draw[k]), inOrder(beats), dur),
    };
  };
  const tray = reel(dishes()), hound = reel(hounds());

  // ---- who is at table
  const gran = kin([CRAN[1], CRAN[0], CREAM[3], '#9A8794', '#837180'], OLD), GX = cx + GRAN;
  const nan = (m: Mood, over?: (p: Px) => void, right: 'down' | 'up' | 'high' | 'hold' = 'down', left: 'down' | 'hold' | 'hip' = 'hold') => {
    const p = new Px(27, 28);
    lay(p, grown(gran, { head: 'bun', body: 'apron', left, right }, m, 1), 1, 10);
    if (m !== 'laugh') glasses(p, 4, 18);
    over?.(p);
    return p;
  };
  const leg = (p: Px) => lay(p, legs[0].px, 10, 0);
  const nans = reel({
    smile: nan('smile'), stare: nan('stare'), laugh0: nan('laugh', undefined, 'hold'), laugh1: nan('laugh', undefined, 'up'),
    leg: nan('smile', leg, 'high'), wave: nan('laugh', undefined, 'up'),
  });
  const boy = kin(pick(r, [OUTFITS[1], OUTFITS[2]]), { a: CREAM[1] }), hat = pick(r, ['bare', 'tuft', 'tails'] as const);
  /** Standing before the table with an arm up to the pie. */
  const thief = (m: Mood, how: 'reach' | 'lick' | 'still', way = -1) => child(boy, {
    head: hat, body: 'tee', left: how === 'reach' ? 'high' : 'down', right: how === 'lick' ? 'hold' : 'down',
    over: (p) => { if (how === 'lick') p.set(7, 9, WHITE).set(6, 9, WHITE).set(5, 8, WHITE); },
  }, m, way);
  const boys = reel({ look: thief('aside', 'still'), reach: thief('smile', 'reach'), lick: thief('shut', 'lick'), stare: thief('stare', 'still'), laugh: thief('laugh', 'still') });
  const dad = kin(pick(r, [OUTFITS[4], OUTFITS[5]]), { e: pick(r, HAIRS) }), behind = near.get.bind(near);
  /** Behind the pie, with the big fork and the knife: only what can be seen of them. */
  const carver = (m: Mood, up: number) => {
    const p = new Px(23, 24), X = cx + CARVER - 11, Y = tt - 31;
    lay(p, grown(dad, { head: 'bare', body: 'jacket', left: 'back', right: 'up' }, m, -1), 4, 3); p.sprite(['.a', 'ab', 'ab', 'ab', 'ab', 'cc', 'c.'], { a: SILVER[3], b: SILVER[1], c: WALNUT[0] }, 16, 5 - up);
    const o = new Px(p.w, p.h); for (let y = 0; y < p.h; y++) for (let x = 0; x < p.w; x++) if (!behind(X + x, Y + y)) o.set(x, y, p.get(x, y));
    return o;
  };
  const dads = reel({ awe: carver('aside', 0), awe1: carver('aside', 2), stare: carver('stare', 0), laugh0: carver('laugh', 0), laugh1: carver('laugh', 2) });
  const granny = (k: string, at = s.now()) => nans.put(k, GX - 8, top - 26, at);
  const small = (k: string, at = s.now()) => boys.put(k, cx + THIEF - 6, top - 13, at);
  const man = (k: string, at = s.now()) => dads.put(k, cx + CARVER - 11, tt - 31, at);
  const all = (k: 'stare' | 'laugh' | 'calm', at = s.now()) => {
    if (k === 'stare') {
      granny('stare', at + 160);
      small('stare', at + 60);
      man('stare', at + 260);
    } else if (k === 'laugh') for (let i = 0; i < 6; i++) {
      granny(`laugh${i % 2}`, at + i * 230);
      man(`laugh${(i + 1) % 2}`, at + 90 + i * 230);
      small('laugh', at + 140);
    } else { granny('smile', at); small('look', at); man('awe', at); }
  };

  let X = cx + 14, Y = top, load = '';
  const dish = (k: string, x: number, y: number, at = s.now()) => tray.put(k, x - TRAY.x, y - TRAY.y, at);
  const dog = (k: string, x: number, at = s.now()) => hound.put(k, x, top - 17, at);
  /** It is drawing `n` for `ms`, with the dish on its head if it carries one. */
  const at = (n: Name, ms: number, up = 0, how = load, dx = 0, dy = 0) => { if (how) dish(how, X + dx, Y - 8 - up + dy + (n === 'sag' ? 2 : 0)); s.put(n, ms, X, Y - up); };
  let climbs = false;
  /** Along the floor, or up the steps to the table and down again. */
  const walk = (goal: number, ms: number, states: string[], each?: (i: number) => void) => {
    for (let i = 0; X !== goal; i++) {
      const d = Math.sign(goal - X), to = climbs ? rung(X + d - cx) : top;
      const [a, b]: [Name, Name] = d < 0 ? ['c0', 'c1'] : ['d0', 'd1'];
      load = states[(i >> 1) % states.length]; each?.(i);
      if (to < Y) { at('sag', 90); while (Y - 3 > to) { Y -= 3; at('carry', 60); } Y = to; X += d; at('carry', 90); continue; }
      X += d; while (Y + 3 < to) { Y += 3; at('carry', 60); }
      Y = to; at((i >> 1) % 2 ? b : a, ms);
    }
  };

  // ---- out of the kitchen
  all('calm'); dog('sleep', cx + NAP - 6);
  load = 'level'; at('carry', 420); load = 'right'; at('strain', 200); load = 'rightTail'; at('sag', 300); load = 'tail'; at('carry', 260); at('strain', 160);
  walk(cx + 6, 108, ['leftTail', 'level', 'rightTail', 'tail']); at('carry', 160, 0, 'right'); dog('wag', cx + NAP - 6);
  walk(cx + 9, 90, ['rightTail', 'right']); at('carry', 200, 0, 'left'); dog('sleep', cx + NAP - 6); small('reach'); man('awe1');
  walk(cx - 5, 104, ['left', 'tail', 'level', 'rightTail']);
  // ---- a paw
  dog('ouch', cx + NAP - 6); small('stare'); man('awe');
  for (const [n, dx, dy, k] of [
    ['trip', -1, 0, 'left'], ['trip', -3, 0, 'left'], ['trip', -4, 1, 'far'], ['save1', -6, 2, 'far'], ['save0', -7, 3, 'slid'],
    ['save1', -7, 4, 'slid'], ['save0', -7, 3, 'slid'],
  ] as const) { X--; at(n, 62, n === 'trip' ? 1 : 0, k, dx, dy); }
  granny('stare');
  for (const [n, dy, ms, k] of [
    ['save0', 4, 200, 'slid'], ['save1', 3, 160, 'slid'], ['save0', 4, 180, 'slid'], ['save1', 5, 240, 'slid'], ['save0', 4, 300, 'slid'],
  ] as const) at(n, ms, 0, k, -7, dy);
  dog('sniff0', cx + NAP - 9);
  for (const [dx, dy, k] of [[-5, 2, 'far'], [-4, 1, 'left'], [-2, 0, 'left'], [0, 0, 'level']] as const) at('save1', 90, 0, k, dx, dy);
  at('phew', 520, 0, 'level'); granny('smile'); small('reach');
  // ---- on, with company
  let nose = cx + NAP - 9;
  const trail = (i: number) => { if (i < 5) dog(i % 2 ? 'sniff1' : 'sniff0', nose); else if (i % 2 === 0 && nose > cx - 43) { nose -= 2; dog((i >> 1) % 2 ? 'walk1' : 'walk0', nose); } };
  walk(cx - 60, 80, ['tail', 'level', 'leftTail', 'level', 'tip', 'right'], trail);
  dog('sit0', nose); small('lick');
  at('carry', 200, 0, 'level'); at('strain', 180, 0, 'right');
  climbs = true; walk(cx + STAND, 86, ['level', 'rightTail']);
  // ---- there
  load = ''; dog('sit1', nose);
  for (const [x, y, n] of [[-46, -9, 'carry'], [-42, -9, 'reach'], [-37, -7, 'down'], [-33, -4, 'down']] as const) { dish('level', cx + x, tt + y); s.put(n, 75, X, Y); }
  dish('level', cx + DISH, tt); at('down', 260); granny('smile'); small('look'); man('awe1'); at('still', 260); at('cheer', 220); at('low', 240); at('cheer', 200); dog('sit0', nose); at('left', 320); at('right', 240); man('awe');
  // ---- and
  const cover = reel(dishes()), lid = (k: string, x: number, y: number, at = s.now()) => cover.put(k, x - TRAY.x, y - TRAY.y, at);
  lid('none', cx + DISH, tt, 0); at('reach', 260);
  dish('nap', cx + DISH, tt); all('stare'); dog('huh', nose);
  for (const [x, y, n] of [[-33, -3, 'reach'], [-35, -6, 'reach'], [-39, -9, 'reach'], [-43, -9, 'tada'], [-47, -8, 'tada']] as const) { lid('lid', cx + x, tt + y); s.put(n, 70, X, Y); }
  at('tada', 520); lid('lid', X, Y - 6); at('proud', 240); lid('lid', X, Y - 8); dish('flick', cx + DISH, tt); at('tada', 420); dish('nap', cx + DISH, tt); at('carry', 520); // why is nobody saying anything
  dish('eye', cx + DISH, tt); at('glance', 620); dish('look', cx + DISH, tt);
  for (const up of [2, 3, 2]) { lid('lid', X, Y - 8 - up - 1); at('oh', 70, up); } lid('lid', X, Y - 8); at('glance', 380); dish('yawn', cx + DISH, tt); at('glance', 520); dish('nap', cx + DISH, tt); at('glance', 260);
  for (const [x, y] of [[-43, -10], [-38, -9], [-34, -6]] as const) { lid('lid', cx + x, tt + y); s.put('reach', 55, X, Y); }
  lid('none', cx + DISH, tt); dish('level', cx + DISH, tt); at('down', 260); dog('sit0', nose); all('laugh'); at('hush', 380); for (let i = 0; i < 4; i++) at(i % 2 ? 'hum1' : 'hum0', 200); at('left', 220);
  // ---- for the waiter
  granny('leg'); man('awe'); small('look'); dish('tail', cx + DISH, tt); at('left', 420); at('take', 380); granny('wave'); at('e0', 520); dog('sit1', nose);
  at('b0', 190); at('e0', 150); at('b0', 190); granny('smile'); at('e1', 330); at('b1', 190); at('e1', 150); at('b1', 190); small('reach'); at('e2', 330); dish('paw1', cx + DISH, tt); at('b2', 190); dog('sit0', nose); at('e2', 150); at('b2', 190); dish('level', cx + DISH, tt); at('e3', 330); at('b3', 190); at('e3', 150); at('b3', 190); small('lick'); at('e4', 420);
  const bone = reel({
    none: new Px(12, 12), up: framed(['.o.o.', '.ooo.', '..o..', '..o..', '..o..', '.ooo.', '.o.o.'], LEG_PAL),
    side: framed(['oo...oo', '.ooooo.', 'oo...oo'], LEG_PAL),
  }), over = s.now();
  bone.put('none', cx - 53, tt - 12, 0);
  [
    ['up', -52, -13], ['side', -48, -17], ['up', -45, -19], ['side', -44, -17], ['up', -44, -12], ['side', -46, -6],
  ].forEach(([k, x, y], i) => bone.put(k as string, cx + (x as number), tt + (y as number), over + i * 70)); bone.put('none', cx - 53, tt - 12, over + 420);
  dog('catch', nose + 1, over + 390); at('throw', 90, 2); at('throw', 130, 3); at('throw', 90, 1); at('f1', 420);
  {
    let t = over + 640, x = nose;
    for (let i = 0; x < cx + NAP - 6; i++) { x += 3; dog(i % 2 ? 'trot1' : 'trot0', Math.min(x, cx + NAP - 6), t); t += 105; }
    for (let i = 0; i < 12; i++) dog(i % 2 ? 'chew1' : 'chew0', cx + NAP - 6, t + i * 300);
    dog('sleep', cx + NAP - 6, t + 3600);
  }
  at('f1s', 200); at('f1', 260); at('f2', 520); man('laugh0'); at('f2s', 420); at('f2', 300); man('laugh1'); at('f2s', 380); man('awe');
  for (let i = 0; i < 3; i++) {
    if (i === 1) { dish('peek', cx + DISH, tt); granny('laugh0'); }
    if (i === 2) { dish('tip', cx + DISH, tt); granny('smile'); small('look'); }
    at('z0', 260);
    at('z1', 330);
    at('z2', 420);
    at('z3', 260);
  }
  // ---- and back with that
  at('f2', 200); at('f1s', 150); at('f1', 260); at('blink', 160); at('low', 180); dish('level', cx + DISH, tt); at('right', 300); at('down', 200);
  for (const [x, y, n] of [[-33, -3, 'down'], [-36, -6, 'down'], [-41, -8, 'reach'], [-45, -8, 'carry']] as const) { dish(x < -40 ? 'left' : 'right', cx + x, tt + y); s.put(n, 80, X, Y); }
  load = 'level'; at('sag', 260); at('carry', 180);
  walk(cx - 60, 80, ['level', 'tail']); at('carry', 180); climbs = false;
  walk(cx - 12, 52, ['level', 'right', 'tail', 'right']);
  for (const up of [2, 3, 3, 2]) { X++; at('carry', 60, up, 'tail'); } // not again
  walk(cx + 14, 52, ['right', 'level', 'tail', 'level']);
  at('carry', 240, 0, 'level');

  const crab = s.part(), { dur } = crab;
  return [...[dads, nans, boys, hound, tray].map((q) => q.part(dur)), crab, cover.part(dur), bone.part(dur)];
}

/* ------------------------------------------------------------- the rooms */
/** The layers a room is drawn on: what hangs on the wall, thread and light (they get no line), what is in front of that, what is nearest. */
interface Room { back: Px; thread: Px; mid: Px; front: Px; parts: Part[]; late: Part[]; glows: Glow[]; r: Dice }
/** Small things that rise and are gone: steam, smoke, bubbles. */
const rises = (to: Part[], r: Dice, px: Px[], x: number, y: number, rise: number, drift: number, dur: number): void => px.forEach((p, i) => to.push({
  type: 'puff', px: p, x, y, rise, drift: drift + (i % 2) * 3, dur, delay: T(-(i / px.length) * dur - r()), at: T((i + 0.5) / px.length),
}));
const wisp = (c: string): Px[] => [one(['.a', 'a.', '.a', 'a.'], { a: c }), one(['a.', '.a', '.a', 'a.'], { a: c }), one(['.a.', 'a..', '.a.', '..a'], { a: c })];
/** A loop of whole drawings. */
const loop = (to: Part[], list: Px[], x: number, y: number, dur: number): void => list.forEach((px, of) => to.push({ type: 'frame', px, x, y, of, n: list.length, dur: T(dur) }));
/** Everything a field has to give. */
const FRUIT: Record<string, Rows> = {
  pumpkin: ['.....g.....', '....gg.....', '.ooOooOoo..', 'ohoOohoOoo.', 'ohoOohoOooO', 'ohoOohoOooO', 'oooOoooOooO', '.ooOoooOoO.', '..OOOOOOO..'],
  small: ['...g...', '.oOoOo.', 'ohOhoOo', 'ohOhoOO', 'ooOooOO', '.OOOOO.'],
  gourd: ['..g..', '.ww..', '.wwW.', '.wwW.', 'wwwwW', 'whwwW', 'whwwW', '.wWW.'],
  acorn: ['..g...', '.sSsS.', 'ssSsSs', 'stSsSs', 'ssSsSS', '.SsSS.', '..SS..'],
  corn: ['.y.', 'yYy', 'yyY', 'yYy', 'yyY', 'eye', 'Eee', '.e.'],
  apple: ['..g.', 'cccc', 'cCcc', 'cccc', '.cc.'],
};
const FIELD: Pal = {
  g: SAGE[0], o: PUMPKIN[1], O: PUMPKIN[0], h: PUMPKIN[2], w: CREAM[2], W: CREAM[1], s: SAGE[0], S: SAGE[1], t: SAGE[2], y: CREAM[1], Y: CREAM[2],
  e: SAGE[2], E: SAGE[1], c: CRAN[1], C: CRAN[2],
};
/** A chair with a cranberry seat, 13 wide, its back to the left (or the right). */
function chair(on: Px, x: number, flip = false): void {
  const X = (dx: number, wd = 1) => (flip ? x + 12 - dx - wd + 1 : x + dx);
  on.rect(X(0, 2), top - 21, 2, 22, WALNUT[1])
    .vline(X(0, 1), top - 21, 22, WALNUT[2]).rect(X(2, 10), top - 8, 10, 2, WALNUT[1]).rect(X(2, 10), top - 9, 10, 2, CRAN[2])
    .rect(X(9, 2), top - 6, 2, 7, WALNUT[1]).hline(X(2, 7), top - 3, 7, WALNUT[0]).hline(X(0, 4), top - 21, 4, WALNUT[2]);
}

/** There is one more thing in the oven, or there was, 62 wide. */
function kitchen({ back, thread, mid, front, parts, late, glows, r }: Room, x0: number): void {
  const s0 = x0 + 29, kin = kinOf(r);
  // copper on a rail
  back.rect(x0 + 24, top - 52, 36, 2, WALNUT[2]).hline(x0 + 24, top - 51, 36, WALNUT[1]);
  [[27, 3, 5], [37, 2, 4], [45, 3, 3], [54, 4, 4]].forEach(([dx, long, rad]) => {
    back.vline(x0 + dx, top - 50, long + 2, WALNUT[1]).disc(x0 + dx + 0.5, top - 47 + long + rad, rad, ROAST[3]).disc(x0 + dx - 0.5, top - 48 + long + rad, rad * 0.55, ROAST[4]);
  });
  // the stove
  mid.rect(s0, top - 22, 28, 22, CREAM[3])
    .hline(s0, top - 22, 28, WHITE).hline(s0, top - 18, 28, CREAM[2]).vline(s0 + 27, top - 21, 21, CREAM[2]).rect(s0 + 1, top, 4, 1, WALNUT[0])
    .rect(s0 + 23, top, 4, 1, WALNUT[0]).rect(s0 + 3, top - 15, 17, 12, CREAM[1]).hline(s0 + 3, top - 17, 17, SILVER[1]);
  for (let i = 0; i < 4; i++) mid.rect(s0 + 3 + i * 5, top - 21, 2, 2, CRAN[1]); mid.rect(s0 + 22, top - 15, 4, 12, CREAM[2]);
  const heat = (n: number): Px => {
    const p = new Px(13, 8);
    for (let y = 0; y < 8; y++) for (let x = 0; x < 13; x++) p.set(x, y, y > 5 - ((x * 5 + n * 3) % 4) ? PUMPKIN[2] : y > 2 + ((x + n) % 2) ? PUMPKIN[1] : PUMPKIN[0]);
    p.sprite(['..kk.kk.', '.kkkkkk.', '.kkkkkkk'], { k: WALNUT[0] }, 2, 4);
    return p;
  }; // it had been a loaf
  loop(parts, [heat(0), heat(1), heat(2)], s0 + 5, top - 13, 0.7); glows.push([s0 + 11, top - 9, 15]);
  for (let i = 0; i < 5; i++) {
    const p = one(i % 2 ? ['..aa..', '.aaaab', 'aaaabb', '.aabb.', '..b...'] : ['.aa.....', 'aaaa.aa.', 'aaaaaaab', '.aabaabb', '..bb.bb.'], { a: '#B4A9B2D0', b: '#988D99D0' });
    late.push({ type: 'puff', px: p, x: s0 + 5 + i * 2, y: top - 21, rise: 34 + i * 4, drift: 5 - i * 2, dur: 4.6, delay: T(-i * 0.92 - r() * 0.2), at: 0.1 + i * 0.17 });
  }
  // cranberries that will not stay in the pot
  put(front, ['..mmmmmmm..', 'MmMmmmmmmMM', '.MwmmmmmmM.', '.MwmmmmmmM.', '.MmmmmmmmM.', '..MMMMMMM..'], { m: SAGE[1], M: SAGE[0], w: SAGE[2] }, s0 + 16, top - 28);
  const pops = [
    [[2, 9], [6, 6], [9, 10]], [[1, 6], [6, 3], [9, 8]], [[1, 3], [5, 1], [10, 5]], [[0, 5], [5, 4], [11, 2]], [[-1, 8], [4, 8], [11, 5]],
  ].map((l) => { const p = new Px(16, 13); for (const [x, y] of l) p.sprite(['ab', 'aa'], { a: CRAN[1], b: CRAN[3] }, x + 2, y); return p; });
  loop(late, pops, s0 + 13, top - 40, 0.9);
  // the uncle who has a towel for this
  const u = kin(OUTFITS[1], { n: CREAM[4], t: CREAM[2] }), p = grown(u, {
    head: 'bare', body: 'apron', face: 'up', left: 'hip', right: 'fore', beside: 9,
    over: (q) => put(q, ['cwcwcwcwc', 'wcwcwcwcw', 'cwcwcwcwc', 'wcwcwcwcw', 'cwcwcwcwc', 'wcwcwcwcw', 'cwcwcwcwc', '.cwcwcwc.', '..cwcwc..'], { c: CRAN[2], w: CREAM[4] }, 13, 7),
  }, 'stare', 1);
  parts.push({ type: 'pace', px: p, x: x0 + 3, y: top - 16, dur: 1.1 });
  for (let i = 0; i < 3; i++) thread.set(x0 + 8 + i * 5, top - 21 - (i % 2) * 2, '#9DB9CC').set(x0 + 8 + i * 5, top - 20 - (i % 2) * 2, '#C7D8E4');
}

/** The children's table is a long way from the other one, 58 wide. */
function children({ thread, mid, front, parts, late, r }: Room, x0: number): void {
  const kin = kinOf(r), tt = top - 9, cx = x0 + 29, o = shuffled(r, OUTFITS), heads = shuffled(r, ['bare', 'tails', 'tuft', 'cap', 'bare'] as const);
  const back = child(kin(o[0]), { head: heads[0], body: 'tee', left: 'high', right: 'down' }, 'laugh');
  for (let y = 11; y < 15; y++) for (let x = 0; x < 13; x++) back.d[y * 13 + x] = null;
  parts.push({ type: 'bob', px: back, x: cx - 17, y: tt - 14, dur: 0.9 });
  // paper, plates, and a mountain of mashed potato with a lake in it
  mid.rect(cx - 13, tt + 2, 2, 8, WALNUT[1]).rect(cx + 12, tt + 2, 2, 8, WALNUT[1]);
  for (let x = -16; x < 17; x++) for (let y = 0; y < 5 + (Math.abs(x) % 6 < 3 ? 1 : 0); y++) mid.set(cx + x, tt + y, y < 1 ? CREAM[4] : (x * 7 + y * 3) % 19 === 0 ? CREAM[2] : CREAM[3]);
  for (let i = 0; i < 6; i++) mid.sprite(pick(r, [
    ['a.a', '.a.'], ['aaa', 'a..'], ['.aa', 'aa.'], ['a', 'a', 'a'], ['a.a.a', '.a.a.'],
  ]), { a: pick(r, [CRAN[1], SAGE[0], PUMPKIN[1], '#8D86AE']) }, cx - 15 + i * 5 + Math.floor(r() * 2), tt + 1 + Math.floor(r() * 2)); // paper, to draw on
  const mash = new Px(25, 15);
  for (let y = 0; y < 13; y++) {
    const wd = [3, 4, 5, 5, 6, 7, 7, 8, 9, 9, 10, 11, 11][y];
    for (let x = -wd; x <= wd; x++) mash.set(12 + x, 1 + y, x > wd * 0.45 ? CREAM[2] : (x * 3 + y * 5) % 11 === 0 ? CREAM[3] : WHITE);
  }
  for (const [x, long] of [[-3, 5], [0, 9], [2, 4], [4, 7]]) mash.vline(12 + x, 1, long, ROAST[1])
    .vline(13 + x, 1, long - 2, ROAST[2]); mash.hline(9, 1, 7, ROAST[1]).hline(5, 13, 6, ROAST[1]);
  for (const x of [1, 4, 19, 22]) mash.set(x, 13, SAGE[1]).set(x + 1, 13, SAGE[0]);
  lay(front, mash.outline((c) => (c === WHITE || CREAM.includes(c) ? CREAM[0] : line(c))), cx - 11, tt - 14);
  const G1 = ROAST[1], G2 = ROAST[3], burst = [
    [[0, 11, 2]], [[0, 7, 3], [-2, 10, 2]], [[-3, 4, 2], [2, 2, 3], [0, 8, 3]], [[-6, 3, 2], [5, 1, 2], [1, 4, 3], [0, 9, 2]],
    [[-9, 6, 2], [8, 4, 2], [3, 6, 2], [-3, 8, 2]], [[-11, 11, 2], [10, 9, 2], [0, 11, 1]],
  ].map((l) => { const p = new Px(27, 14); for (const [x, y, s] of l) p.rect(13 + x - (s >> 1), y, s, s, G1).set(13 + x - (s >> 1), y, G2); return p; });
  loop(late, burst, cx - 12, tt - 27, 1.7);
  // left and right of it
  lay(front, child(kin(o[1]), { head: heads[1], body: 'tee', left: 'wave', right: 'fore' }, 'laugh'), x0 + 1, top - 13);
  const spoon = child(kin(o[2]), { head: heads[2], body: 'tee', left: 'reach', right: 'down', beside: 0, over: (q) => q.vline(0, 6, 3, SILVER[1]).rect(0, 4, 2, 2, SILVER[2]) }, 'smile');
  parts.push({ type: 'hop', px: spoon, x: x0 + 45, y: top - 13, dur: 2.6 });
  parts.push({ type: 'drop', px: one(['ss', 'sS'], { s: SAGE[1], S: SAGE[0] }), x: x0 + 45, y: tt - 14, fall: 21, drift: -30, dur: 6, delay: T(-r() * 5) });
  for (let i = 0; i < 9; i++) thread.sprite(pick(r, [['aa', '.a'], ['a'], ['.a.', 'aaa', '.a.']]), { a: pick(r, [ROAST[2], SAGE[1], CRAN[2], CREAM[1]]) }, x0 + 4 + Math.floor(r() * 50), top - 38 + Math.floor(r() * 14)); // on the wall
}

const LEAFY = [PUMPKIN[1], CREAM[1], CRAN[2], SAGE[1], ROAST[2], CRAN[1]];
/** Leaves, berries and ears of corn on a string from (x0, y0), `w` long, thick here and thin there. */
function garland(on: Px, r: Dice, x0: number, w: number, y0: number, deep: number): void {
  const p = new Px(w + 12, deep + 16), sag = (i: number) => Math.round(deep * Math.sin((i / w) * Math.PI)), thick = Math.floor(r() * w * 0.6);
  for (let i = 0; i <= w; i++) p.set(6 + i, 4 + sag(i), WALNUT[2]);
  for (let i = 1; i < w; i += i > thick && i < thick + w * 0.4 ? 3 : 6 + Math.floor(r() * 5)) {
    const y = 4 + sag(i), k = r();
    if (k < 0.2) p.sprite(['c.', 'Cc', 'cc'], { c: CRAN[1], C: CRAN[3] }, 5 + i, y); else if (k < 0.28) p.sprite(FRUIT.corn, FIELD, 5 + i, y); else p.sprite(pick(r, OAK), { a: pick(r, LEAFY), b: WALNUT[2] }, 3 + i, y - 1, { flip: r() < 0.5 });
  }
  p.outline((c) => (c === WALNUT[2] ? '' : line(c))); lay(on, p, x0 - 6, y0 - 4);
}
/** A candle on something, its foot at (x, y). */
function candle({ mid, late, glows, r }: Pick<Room, 'mid' | 'late' | 'glows' | 'r'>, x: number, y: number, tall: number): void {
  mid.rect(x - 1, y - tall, 3, tall, CRAN[2]).vline(x - 1, y - tall, tall, CRAN[3]).hline(x - 2, y, 5, CREAM[1]);
  flame(late, r, x, y - tall - 1); glows.push([x, y - tall - 3, 9]);
}

/** A fire, and over it a family from long ago that is still not done eating, 56 wide. */
function hearth(room: Room, x0: number): void {
  const { back, thread, mid, front, parts, late, glows, r } = room, x = x0 + 5, kin = kinOf(r), STONE = ['#C9B9A6', '#DCCFBE', '#EBE2D4'];
  for (let j = 0; j < 38; j++) for (let i = 0; i < 46; i++) {
    const row = j >> 2, k = (i + (row % 2) * 4) % 9;
    mid.set(x + i, top - 37 + j, j % 4 === 3 || k === 0 ? STONE[0] : (Math.floor((i + (row % 2) * 4) / 9) + row) % 3 ? STONE[1] : STONE[2]);
  }
  for (let j = 0; j < 22; j++) for (let i = 0; i < 26; i++) if (j > 4 || Math.abs(i - 12.5) < 8 + j) mid.set(x + 10 + i, top - 21 + j, j < 6 ? '#86625A' : '#A67A66');
  mid.rect(x - 4, top - 40, 54, 3, WALNUT[2])
    .hline(x - 4, top - 40, 54, WALNUT[3]).hline(x - 4, top - 38, 54, WALNUT[1]).rect(x + 14, top - 2, 18, 3, WALNUT[1])
    .hline(x + 14, top - 2, 18, WALNUT[2]).set(x + 13, top - 1, WALNUT[3]).set(x + 32, top - 1, WALNUT[3]);
  const fires = [0, 1, 2, 3].map((n) => {
    const p = new Px(20, 17);
    for (let i = 0; i < 20; i++) {
      const tall = [3, 6, 5, 9, 12, 8, 11, 15, 12, 9, 14, 10, 13, 8, 10, 6, 7, 4, 5, 2][(i + n * 7) % 20] * (0.5 + 0.5 * Math.sin(((i + 0.5) / 20) * Math.PI));
      for (let j = 0; j < tall; j++) p.set(i, 16 - j, j < tall * 0.34 ? '#FFF0B4' : j < tall * 0.66 ? PUMPKIN[2] : PUMPKIN[1]);
    }
    return p;
  });
  loop(parts, fires, x + 13, top - 18, 0.8); glows.push([x + 23, top - 8, 27]);
  garland(front, r, x - 3, 51, top - 38, 6);
  candle(room, x + 1, top - 41, 6); candle(room, x + 45, top - 41, 9); put(front, FRUIT.small, FIELD, x + 5, top - 46); put(front, FRUIT.acorn, FIELD, x + 35, top - 47);
  // the picture
  const px = x + 8, py = top - 71; back.rect(px - 2, py - 2, 32, 25, CREAM[1]).rect(px - 1, py - 1, 30, 23, CREAM[0]).vline(px + 13, py - 6, 4, WALNUT[1]);
  const [a, b, c] = [kin(OUTFITS[0]), kin(OUTFITS[1], OLD), kin(OUTFITS[3])];
  const scene = (n: number): Px => {
    const p = new Px(28, 21).rect(0, 0, 28, 21, '#A9997F')
      .rect(0, 0, 28, 5, '#9C8C74'), head = (w: Who, X: number, Y: number, bite: boolean) => {
        p.rect(X, Y, 5, 6, w.s).rect(X, Y - 1, 5, 2, w.e).set(X + 1, Y + 3, w.k).set(X + 3, Y + 3, w.k).rect(X - 1, Y + 6, 7, 6, w.j);
        if (bite) p.hline(X + 1, Y + 5, 3, '#8E3F4C')
          .set(X + 5, Y + 5, SILVER[2]).set(X + 6, Y + 6, w.s); else p.set(X + 2, Y + 5, '#B4525F').set(X + 6, Y + 9, SILVER[3]).set(X + 6, Y + 10, w.s);
      };
    head(a, 3, 4 + (n === 2 ? 1 : 0), n === 1); head(b, 11, 3, n === 2 || n === 3); head(c, 19, 5, n % 2 === 0);
    p.rect(0, 15, 28, 6, CREAM[3]).hline(0, 15, 28, WHITE); p.sprite([
      ['..mmm.f', '.mhmmm.', 'mhmmmmm'], ['..mm..f', '.mhmm..', 'mhmmmm.'], ['......f', '.mm.oo.', 'mhmmoo.'], ['......f', '..o.oo.', '.oooooo'],
    ][n], { m: ROAST[2], h: ROAST[4], f: WHITE, o: '#FFF3DC' }, 10, 14);
    return p;
  };
  loop(parts, [0, 1, 0, 1, 2, 1, 2, 3, 2, 3].map(scene), px, py, 9);
  thread.rect(x + 8, top + 1, 30, 1, '#F7CF8E90'); rises(late, r, [one(['a'], { a: PUMPKIN[2] }), one(['a'], { a: PUMPKIN[1] }), one(['aa'], { a: CREAM[1] })], x + 20, top - 17, 12, 3, 2.8);
}

/** Grandfather is only reading, 36 wide. */
function nap({ mid, front, parts, r }: Room, x0: number, flip: boolean): void {
  const kin = kinOf(r), p = new Px(38, 34), C = pick(r, [CRAN, SAGE]);
  p.ellipse(11, 12, 9.5, 9, C[1])
    .rect(2, 12, 18, 18, C[1]).ellipse(11, 12.5, 7.6, 7, C[2]).rect(4, 13, 15, 11, C[2]).rect(1, 17, 5, 13, C[2]).ellipse(3.5, 17.5, 3, 2.6, C[3])
    .rect(4, 23, 17, 5, C[3]).hline(4, 27, 17, C[2]).rect(2, 30, 2, 2, WALNUT[0]).rect(18, 30, 2, 2, WALNUT[0]);
  p.rect(25, 25, 10, 4, C[2]).hline(25, 25, 10, C[3]).rect(26, 29, 2, 3, WALNUT[0]).rect(32, 29, 2, 3, WALNUT[0]);
  p.outline(line);
  const g = kin(OUTFITS[3], { e: GREY }), body = new Px(38, 34);
  body.ellipse(14.5, 9.5, 5, 4.6, GREY).rect(12, 11, 8, 6, g.s).set(9, 11, g.s).set(9, 12, g.s);
  body.sprite([
    '..jjjjJ........', '.jjjjjjJ.......', '.jjjjjjJ.......', '.jjjjjsspppppp.', '.jjjjjpppppppPp', '.........PPPPPp', '.............bb',
    '.............bb', '.............b.',
  ], { ...g, b: CRAN[1] }, 13, 17)
    .outline(line); lay(p, body, 0, 0);
  const page = new Px(17, 14).sprite([
    '...wwwww.......', '..wwwwwwwwww...', '.wuuwwwuuuuww..', '.wwwwwwwwwwwww.', 'wwuuuwwuuwuuww.', 'wwwwwwwwwwwwwww', 'wwuuwwwuuuuwwww',
    '.wwwwwwwwwwwwww', '..wwuuwwwuuuww.', '....wwwwwww....',
  ], { w: '#FBF7EE', u: '#CFC8C2' }, 1, 2)
    .outline(line);
  lay(front, flip ? flipped(p) : p, x0, top - 31);
  parts.push({ type: 'bob', px: flip ? flipped(page) : page, x: flip ? x0 + 38 - 11 - 17 : x0 + 11, y: top - 25, dur: 3.4 });
  mid.rect(flip ? x0 + 1 : x0 + 23, top, 12, 1, WALNUT[1]);
}

const HORN: Rows = [
  '.aa.....................', 'aaba....................', 'a.abb...................', '..aabbb.................', '...abaabbb..............',
  '...aabbaabbbb...........', '....abaabbaabbbb........', '....aabbaabbaabbbdd.....', '.....abaabbaabbaabddd...', '......abbaabbaabbadkkd..',
  '.......aabbaabbaabdkkkd.', '.........aabbaabbadkkkd.', '............aabbaabdkkd.', '...............aabbbddd.',
];
/** A horn of plenty, and it is not stopping, 52 wide. */
function plenty({ mid, front, parts, r }: Room, x0: number, flip: boolean): void {
  const X = (x: number, wd = 1) => (flip ? x0 + 50 - x - wd : x0 + x), S = pick(r, [WALNUT, SAGE]), t = top - 15;
  mid.rect(x0 + 1, t, 48, 13, S[2]).hline(x0, t, 50, S[3]).hline(x0, t + 1, 50, S[1]).rect(x0 + 3, top - 2, 3, 3, S[0]).rect(x0 + 44, top - 2, 3, 3, S[0]);
  for (const x of [3, 19, 35]) mid.rect(x0 + x, t + 3, 12, 8, S[3]).rect(x0 + x + 1, t + 4, 10, 6, S[2]).rect(x0 + x + 5, t + 6, 2, 1, CREAM[1]);
  for (let i = 0; i < 26; i++) for (let j = 0; j < 4 + (i % 5 < 3 ? 1 : 0); j++) mid.set(x0 + 12 + i, t + j, j === 0 ? CREAM[4] : j === 3 ? CREAM[3] : (i + j) % 3 ? CRAN[2] : CRAN[1]);
  const heap: [string, number, number, boolean?][] = [
    ['pumpkin', 24, 9], ['gourd', 21, 7], ['corn', 34, 8], ['acorn', 34, 13, true], ['apple', 30, 13], ['small', 39, 15], ['apple', 22, 16],
    ['corn', 28, 16],
  ];
  const p = new Px(52, 26); lay(p, framed(HORN, { a: WALNUT[2], b: WALNUT[3], d: WALNUT[1], k: WALNUT[0] }), 1, 8); for (const [k, x, y] of heap) lay(p, framed(FRUIT[k], FIELD), x, y); for (let i = 0; i < 9; i++) p.sprite(['c'], { c: i % 3 ? CRAN[1] : CRAN[2] }, 26 + Math.floor(r() * 22), 21 + Math.floor(r() * 2));
  lay(front, flip ? flipped(p) : p, x0 - 1, t - 22);
  parts.push({ type: 'pace', px: framed(FRUIT.small, FIELD), x: X(43, 9), y: top - 6, dur: 2.6 });
  for (let i = 0; i < 2; i++) parts.push({
    type: 'drop', px: one(['cC', 'cc'], { c: CRAN[1], C: CRAN[3] }), x: X(47, 2), y: t - 3, fall: 17, drift: flip ? -7 - i * 3 : 7 + i * 3,
    dur: T(5 + i * 2.2), delay: T(-r() * 5),
  });
}

/** The good plates, and two pies that are cooling where nobody looks, 38 wide. */
function dresser({ mid, front, parts, r }: Room, x0: number): void {
  const C = pick(r, [SAGE, WALNUT, SAGE]), h = 58, y0 = top - h, tints = [CRAN[2], CREAM[1], SAGE[2], '#8D86AE', PUMPKIN[2]];
  mid.rect(x0 + 1, y0, 34, h, C[1])
    .rect(x0 + 3, y0 + 3, 30, 33, C[3]).rect(x0, top - 22, 36, 22, C[2]).hline(x0, top - 22, 36, C[3]).hline(x0, top - 21, 36, C[0])
    .rect(x0 - 1, y0 - 2, 38, 3, C[2]).hline(x0 - 1, y0 - 2, 38, C[3]);
  for (const x of [2, 19]) mid.rect(x0 + x, top - 18, 15, 15, C[1])
    .rect(x0 + x + 1, top - 17, 13, 13, C[2]).rect(x0 + (x === 2 ? 14 : 20), top - 11, 1, 2, CREAM[1]); mid.rect(x0 + 1, top, 4, 1, C[0]).rect(x0 + 31, top, 4, 1, C[0]);
  for (const [s, y] of [y0 + 14, y0 + 26].entries()) {
    mid.rect(x0 + 3, y, 30, 2, C[2]).hline(x0 + 3, y, 30, C[4 - (C === WALNUT ? 1 : 0)]);
    let x = x0 + 5; const n = 2 + Math.floor(r() * 2);
    for (let i = 0; i < n; i++) { const c = pick(r, tints); mid.disc(x + 3.5, y - 4, 4, c).disc(x + 3.5, y - 4, 2.8, WHITE); if (r() < 0.5) mid.disc(x + 3.5, y - 4, 1, c); x += 9; }
    while (x < x0 + 30) {
      const c = pick(r, tints);
      if (r() < 0.5) mid.rect(x, y - 4, 4, 4, c).set(x + 4, y - 3, c).hline(x, y - 4, 4, CREAM[4]); else mid.rect(x, y - 7, 3, 7, c).hline(x, y - 7, 3, CREAM[3]);
      x += 6 + s;
    }
  }
  for (const x of [2, 20]) put(front, ['..oooooooo..', '.cocoocooccc', 'ccccccccccCC', '.CcCcCcCcC..'], { o: r() < 0.5 ? CRAN[1] : PUMPKIN[1], c: CREAM[2], C: CREAM[0] }, x0 + x, top - 26);
  rises(parts, r, wisp('#FFFFFFC0'), x0 + 8, top - 30, 8, 2, 4.4);
  put(front, FRUIT.pumpkin, FIELD, x0 + 3 + Math.floor(r() * 5), y0 - 11); put(front, FRUIT.gourd, FIELD, x0 + 19, y0 - 10); put(front, FRUIT.acorn, FIELD, x0 + 26, y0 - 9);
}

/** Two cousins and a wishbone, 42 wide. */
function wishbone({ parts, r }: Room, x0: number): void {
  const kin = kinOf(r), o = shuffled(r, OUTFITS), a = kin(o[0]), b = kin(o[1]), ha = pick(r, ['bare', 'cap', 'tuft'] as const),
    hb = pick(r, ['tails', 'bare', 'buns'] as const), BONE = '#FFF3DC';
  /** Rows pushed aside above the feet. */
  const lean = (p: Px, k: number): Px => {
    const q = new Px(p.w + 8, p.h);
    for (let y = 0; y < p.h; y++) for (let x = 0; x < p.w; x++) q.set(x + 4 + Math.round((13 - y) * k), y, p.get(x, y));
    return q;
  };
  const draw = (k: number, m: Mood, snap = 0): Px => {
    const p = new Px(42, 21), low = snap ? 4 : 0;
    const A = child(a, { head: ha, body: 'tee', left: 'back', right: snap ? 'high' : 'fore' }, snap ? 'laugh' : m, 1),
      B = child(b, { head: hb, body: 'tee', left: snap ? 'down' : 'fore', right: 'back' }, snap ? 'stare' : m, -1);
    for (const q of [A, B]) if (snap) for (let y = 13; y < 15; y++) for (let x = 0; x < 13; x++) q.d[y * 13 + x] = null;
    lay(p, lean(A, snap ? 0 : -0.2 + k), 1, 5 + low - (snap === 1 ? 1 : 0)); lay(p, lean(B, snap ? 0 : 0.2 + k), 20, 5 + low);
    const m0 = 21 + Math.round(k * 9);
    const bone = new Px(p.w, p.h);
    if (!snap) {
      bone.line(m0 - 5, 17, m0, 11, BONE).line(m0 + 5, 17, m0, 11, BONE).line(m0 - 4, 17, m0, 12, BONE).line(m0 + 4, 17, m0, 12, BONE).rect(m0 - 1, 9, 3, 3, BONE);
    } else {
      bone.line(16, 8, 18, 2, BONE).line(17, 8, 19, 2, BONE).rect(18, 0, 3, 3, BONE).line(24, 16, 26, 18, BONE);
      if (snap === 1) bone.sprite(['a...a', '.a.a.', '.....', '.a.a.', 'a...a'], { a: CREAM[1] }, 20, 7);
    }
    lay(p, bone.outline((c) => (c === BONE ? CREAM[0] : '')), 0, 0);
    return p;
  };
  const l = draw(-0.12, 'smile'), m = draw(0, 'shut'), n = draw(0.14, 'smile'), w1 = draw(0, 'laugh', 1), w2 = draw(0, 'laugh', 2);
  loop(parts, [m, l, l, m, n, n, m, l, m, n, m, w1, w2, w1, w2, w2, w2, w2], x0, top - 18, 7.2);
}

/** Home for the holiday with a term's washing, 52 wide. */
function arrival({ back, mid, front, parts, late, r }: Room, x0: number, flip: boolean): void {
  const kin = kinOf(r), X = (x: number, wd = 1) => (flip ? x0 + 51 - x - wd : x0 + x), h = 56;
  // the evening is standing in the door
  back.rect(X(0, 27), top - h, 27, h + 1, CREAM[4]).hline(X(0, 27), top - h, 27, CREAM[2]);
  for (let y = 0; y < h - 3; y++) for (let x = 0; x < 21; x++) back.set(X(3 + x), top - h + 4 + y, y > 44
    ? ((x * 5 + y * 3) % 17 < 2 ? '#C6B5AE' : '#B8A8A6')
    : y > 33 ? DUSK[2] : y > 17 ? DUSK[1] : DUSK[1]);
  back.rect(X(9, 9), top - 26, 9, 11, DUSK[0])
    .sprite(['....a....', '...aaa...', '..aaaaa..', '.aaaaaaa.'], { a: DUSK[0] }, X(9, 9), top - 30).rect(X(11, 2), top - 22, 2, 3, CREAM[2])
    .rect(X(15, 2), top - 22, 2, 3, CREAM[2]).set(X(6), top - 46, CREAM[3]).set(X(18), top - 42, CREAM[3]).set(X(13), top - 49, CREAM[3]);
  mid.rect(X(1, 25), G, 25, 1, WALNUT[2])
    .rect(X(20, 7), top - h + 2, 7, h - 1, SAGE[1]).vline(X(20, 1), top - h + 2, h - 1, SAGE[3]).vline(X(26, 1), top - h + 2, h - 1, SAGE[0])
    .rect(X(22, 3), top - h + 8, 3, 17, SAGE[2]).rect(X(22, 3), top - 26, 3, 20, SAGE[2]).rect(X(21, 1), top - 24, 1, 2, CREAM[1]); // ajar
  put(front, ['.e.e.', 'yeyey', 'yYyYy', 'YyYyY', 'yYyYy', '.y.y.'], FIELD, X(21, 5), top - h + 12); // corn on the door
  for (let i = 0; i < 2; i++) late.push({
    type: 'drop', px: one(OAK[i], { a: [PUMPKIN[1], CRAN[2]][i], b: WALNUT[2] }), x: X(5 + i * 8, 6), y: top - 40 + i * 6, fall: 36 - i * 6,
    drift: (flip ? -1 : 1) * (12 + i * 9), dur: T(6 + i * 2.4), delay: T(-r() * 6),
  });
  // more bag than student
  const s = kin(pick(r, [OUTFITS[4], OUTFITS[5], OUTFITS[2]])), p = new Px(36, 36), bag = new Px(26, 27);
  for (let y = 0; y < 24; y++) for (let x = 0; x < 24; x++) {
    const d = Math.hypot((x - 11.5) / 11.5, (y - 12.5) / (y < 12 ? 12 : 10.5));
    if (d < 1) bag.set(x + 1, y + 2, x < 7 && y < 14 && d < 0.8 ? '#FBF4E6' : (x * 2 + y) % 13 === 0 || d > 0.88 ? '#D9C8AC' : '#EFE3CC');
  }
  bag.sprite(['.ss.', 'ssss', '.cc.'], { s: '#EFE3CC', c: CRAN[1] }, 9, 0)
    .sprite(['aaab', '...b', '...b'], { a: CRAN[2], b: CRAN[1] }, 13, 3).sprite(['ssss', 'SsSs', 'ssss', '.ss.'], { s: SAGE[1], S: CREAM[3] }, 3, 18)
    .outline(line);
  lay(p, bag, 0, 0); lay(p, grown(s, { head: pick(r, ['bare', 'cap', 'buns'] as const), body: 'tee', left: 'high', right: 'high' }, 'laugh'), 15, 17);
  parts.push({ type: 'bob', px: flip ? flipped(p) : p, x: X(3, 36), y: top - 33, dur: 1.6 });
  const m = grown(kin(OUTFITS[0]), { head: 'buns', body: 'apron', left: 'reach', right: 'up' }, 'laugh');
  lay(front, flip ? flipped(m) : m, X(37, 15), top - 16);
}

/** After the third helping, 24 wide. */
function belt({ mid, front, parts, late, r }: Room, x0: number): void {
  const m = kinOf(r)(pick(r, [OUTFITS[1], OUTFITS[3], OUTFITS[2]]), { p: GREYS[0], P: GREYS[1] }), p = new Px(23, 25);
  mid.rect(x0 + 5, top - 24, 2, 25, WALNUT[1])
    .rect(x0 + 17, top - 24, 2, 25, WALNUT[1]).rect(x0 + 5, top - 24, 14, 3, WALNUT[2]).rect(x0 + 5, top - 18, 14, 2, WALNUT[2])
    .rect(x0 + 4, top - 7, 16, 2, CRAN[2]);
  p.rect(5, 19, 5, 4, m.p).rect(13, 19, 5, 4, m.P).rect(4, 23, 5, 1, m.b).rect(14, 23, 5, 1, m.b);
  lay(p, person(m, {
    head: 'bare', body: 'shirt', left: 'back', right: 'back', line, over: (q) => mood(q, m, 'shut', 3, 6, 9),
  }), 4, -1); for (let y = 17; y < 19; y++) p.rect(9, y, 5, 1, m.p);
  p.ellipse(11.5, 16.4, 7.2, 5.4, (x) => (x > 14 ? m.J : m.j)).vline(11, 12, 6, m.t).set(12, 13, CREAM[0]).set(12, 16, CREAM[0]);
  p.sprite(['.jj', 'jj.', 'jj.', '.jj', '..s'], m, 2, 13).sprite(['JJ.', '.JJ', '.JJ', 'JJ.', 's..'], m, 18, 13);
  p.outline(line); p.hline(5, 20, 4, WALNUT[0])
    .hline(14, 20, 4, WALNUT[0]).set(8, 21, CREAM[1]).set(9, 22, CREAM[1]).ellipse(11.5, 20.2, 2.6, 1.7, m.s).set(11, 20, m.c); // the shirt gives as well
  parts.push({ type: 'bob', px: p, x: x0, y: top - 22, dur: 2.8 });
  late.push({ type: 'cross', px: one(['.w.', 'wcw', '.w.'], { w: CREAM[4], c: CREAM[0] }), x: x0 + 12, y: top - 7, from: 0, to: 26, rise: 18, dur: 6, delay: T(-r() * 6) });
  put(front, ['.wwwwwww.', 'wuwwwwwuw', '.uuuuuuu.'], { w: WHITE, u: SILVER[1] }, x0 + 14, top - 2); front.sprite(['oo..o', '.ooo.', 'o..oo'], { o: '#FFF3DC' }, x0 + 16, top - 4);
}

/** A plate that is empty for a moment gets seen to, 46 wide. */
function helping({ mid, front, parts, late, r }: Room, x0: number, flip: boolean): void {
  const kin = kinOf(r), X = (x: number, wd = 1) => (flip ? x0 + 45 - x - wd : x0 + x), tt = top - 11, tx = X(16, 14);
  chair(mid, X(1, 13), flip);
  mid.rect(tx - 2, tt, 18, 2, CREAM[4]).rect(tx - 2, tt + 2, 18, 3, CREAM[3]).hline(tx - 2, tt + 4, 18, CRAN[2]).rect(tx + 6, tt + 5, 2, 6, WALNUT[1]).hline(tx + 2, top, 10, WALNUT[1]);
  lay(front, beside(kin(pick(r, [OUTFITS[2], OUTFITS[4], OUTFITS[5]])), pick(r, ['bare', 'cap'] as const), [[-1, 1], [-2, 1], [-3, 2]], !flip), X(-1, 19), top - 20);
  // everything there is, in the order it came
  const p = new Px(16, 38), put_ = (rows: Rows, pal: Pal, x: number, y: number) => p.sprite(rows, pal, x, y);
  put_(['wwwwwwwwwwwwww', '.uuuuuuuuuuuu.'], { w: WHITE, u: SILVER[1] }, 1, 35); put_(['..wwwwwwwww..', '.wwwwwwwwwww.', 'wwwwwwwwwwwww'], { w: '#FBF4E6' }, 1, 32);
  put_(['mhmmmmmmmmM', '.mmmmmmmmM.'], { m: ROAST[2], M: ROAST[1], h: ROAST[4] }, 2, 30); put_(['.ssSssSss.', 'sSssSssSss'], { s: SAGE[1], S: SAGE[2] }, 3, 28); put_(['cCccccCccc', '.cccccccc.'], { c: CRAN[1], C: CRAN[3] }, 3, 26);
  put_(['.bBbbBbb.', 'bbBbbbBbb', 'bbbbBbbbb'], { b: CREAM[1], B: WALNUT[2] }, 3, 23); put_(['oOoooOoo', '.ooOooo.'], { o: PUMPKIN[1], O: PUMPKIN[2] }, 4, 21); put_(['.mmmmm.', 'mhmmmmM', '.mmmmM.'], { m: ROAST[2], M: ROAST[1], h: ROAST[4] }, 4, 18); put_(['..www..', '.wwwww.', 'wwwwwww'], { w: '#FBF4E6' }, 4, 15); put_(['.yYy.', 'yYyYy'], { y: CREAM[1], Y: CREAM[2] }, 5, 13); put_(['ccc', 'cCc'], { c: CRAN[1], C: CRAN[3] }, 6, 11);
  const c = cut(p, tx, tt - 37, line)!;
  parts.push({ type: 'sway', px: c.px, x: c.x, y: c.y + 1, amp: 2, dur: 2.4, delay: T(-r() * 2) });
  // she stands on a stool for it
  const g = kin([SAGE[1], SAGE[0], CREAM[3], '#9A8794', '#837180'], OLD),
    n = grown(g, { head: 'bun', body: 'apron', left: 'reach', right: 'hip', over: (q) => { q.hline(0, 8, 2, WALNUT[1]).set(0, 7, ROAST[2]); } }, 'smile'); glasses(n, 3, 8);
  mid.rect(X(31, 13), top - 8, 13, 2, WALNUT[2])
    .hline(X(31, 13), top - 8, 13, WALNUT[3]).rect(X(32, 2), top - 6, 2, 7, WALNUT[1]).rect(X(41, 2), top - 6, 2, 7, WALNUT[1])
    .hline(X(33, 9), top - 3, 9, WALNUT[1]);
  parts.push({ type: 'hop', px: flip ? flipped(n) : n, x: X(30, 15), y: top - 25, dur: 3.2 });
  late.push({ type: 'drop', px: one(['cC', 'cc'], { c: CRAN[1], C: CRAN[3] }), x: X(24, 2), y: tt - 25, fall: 35, drift: flip ? -5 : 5, dur: 5.4, delay: T(-r() * 5) });
}

/** For later, 22 wide. */
function leftovers({ parts, r }: Room, x0: number): void {
  const k = kinOf(r)(pick(r, OUTFITS)), p = new Px(22, 44), lids = shuffled(r, [CRAN[1], SAGE[1], CREAM[1], PUMPKIN[1], '#8D86AE', CRAN[2]]);
  lay(p, child(k, { head: pick(r, ['bare', 'tuft', 'cap'] as const), body: 'tee', left: 'high', right: 'high' }, 'smile'), 5, 28);
  let y = 28; for (let i = 0; i < 5; i++) {
    const w = 15 - i - Math.floor(r() * 2), h = 4 + Math.floor(r() * 2), x = 11 - (w >> 1) + Math.floor(r() * 3) - 1;
    y -= h;
    p.rect(x, y, w, h, i % 2 ? '#F3EADB' : '#E5EBF0').rect(x, y, w, 1, lids[i]).hline(x - 1, y, w + 2, lids[i]).hline(x + 2, y + 2, w - 6, i % 2 ? ROAST[3] : SAGE[2]);
  }
  parts.push({ type: 'sway', px: p.outline(line), x: x0, y: top - 41, amp: 1, dur: T(1.4 + r() * 0.5) });
}

/** Evening through a window: sky, a tree without leaves, the neighbours at table. */
function evening(px: Px, r: Dice, x0: number, y0: number, w: number, h: number, cols: string[]): void {
  const nz = noise2(Math.floor(r() * 1e6) + 3), hx = x0 + Math.floor(r() * Math.max(1, w - 20)), tx = x0 + Math.floor(w * (0.15 + r() * 0.7)),
    inn = (x: number, y: number) => x >= x0 && x < x0 + w && y >= y0 && y < y0 + h,
    set = (x: number, y: number, c: string) => { if (inn(x, y)) px.set(x, y, c); };
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const f = y / h + (nz(x / 9, y / 4) - 0.5) * 0.12;
    set(x0 + x, y0 + y, f < 0.3 ? cols[1] : f < 0.62 ? cols[2] : f < 0.84 ? cols[3] : cols[4]);
  }
  for (let i = 0; i < (w * h) / 170; i++) set(x0 + Math.floor(r() * w), y0 + Math.floor(r() * h * 0.45), '#FFF3CF');
  const b = y0 + h; for (let y = 0; y < 11; y++) for (let x = 0; x < 15; x++) set(hx + x, b - 11 + y, cols[1]); for (let i = 0; i < 6; i++) for (let x = i; x < 17 - i; x++) set(hx - 1 + x, b - 12 - i, cols[0]); for (const x of [3, 9]) for (let j = 0; j < 4; j++) for (let i = 0; i < 3; i++) set(hx + x + i, b - 8 + j, '#FFE2A0');
  const bough = (x: number, y: number, a: number, long: number) => {
    for (let i = 0; i < long; i++) set(Math.round(x + Math.cos(a) * i), Math.round(y + Math.sin(a) * i), cols[0]);
    if (long > 4) for (const d of [-0.55, 0.5]) bough(x + Math.cos(a) * long * 0.8, y + Math.sin(a) * long * 0.8, a + d + (r() - 0.5) * 0.3, long * 0.62);
  };
  bough(tx, b - 1, -Math.PI / 2, h * 0.42); for (let i = 0; i < h * 0.36; i++) set(tx + 1, b - 1 - i, cols[0]);
}
/** A window frame with a sill, and curtains drawn back, round a pane of w by h at (x, y). */
function sash(mid: Px, x: number, y: number, w: number, h: number, bars: number[]): void {
  mid.rect(x - 3, y - 3, w + 6, 3, CREAM[4]).rect(x - 3, y, 3, h, CREAM[4]).rect(x + w, y, 3, h, CREAM[3]).rect(x - 5, y + h, w + 10, 3, CREAM[4]).hline(x - 5, y + h + 2, w + 10, CREAM[2]);
  for (const b of bars) mid.rect(x + b, y, 2, h, CREAM[4]).vline(x + b + 1, y, h, CREAM[3]);
}
/** Somebody who is glad to be out there, 38 wide. */
function gobbler(room: Room, x0: number): void {
  const { back, mid, front, parts, r } = room, x = x0 + 7, y = top - 60, w = 24, h = 32;
  evening(back, r, x, y, w, h, DUSK);
  const bird = (n: number): Px => { // 0 looks in · 1 the other way · 2 sees what is on the table · 3 wipes its brow · 4 not today
    const p = new Px(24, 26), up = n === 2 ? 0 : n === 3 ? 2 : 1, cx = 12, cy = 17 + up, F = [CRAN[1], PUMPKIN[1], CREAM[1], WALNUT[1]];
    for (let j = 0; j < 26; j++) for (let i = 0; i < 24; i++) {
      const a = Math.atan2(j - cy, i + 0.5 - cx), d = Math.hypot(i + 0.5 - cx, j - cy);
      if (a > 0.2 && a < Math.PI - 0.2) continue;
      const k = Math.floor(((a + Math.PI) / Math.PI) * 9), rad = n === 2 ? 11.8 : 10.4 + (k % 2) * 0.8;
      if (d < rad) p.set(i, j, d > rad - 1.8 ? CREAM[3] : d > rad - 3.4 ? F[2] : F[k % 2]);
    }
    p.ellipse(cx, cy + 4, 6.4, 6.4, WALNUT[1]).ellipse(cx - 1, cy + 3, 4, 4, WALNUT[2]);
    p.rect(cx - 3, cy - 7, 6, 8, '#C4CEDC').rect(cx - 2, cy - 8, 4, 1, '#C4CEDC').vline(cx + 2, cy - 7, 8, '#A9B6C9');
    const look = n === 1 ? 1 : n === 0 ? -1 : 0; for (const s of [-2, 1]) p.rect(cx + s, cy - 6, 2, n === 2 ? 3 : 2, WHITE); if (n < 3) for (const s of [-2, 1]) p.set(cx + s + (look > 0 ? 1 : 0), cy - (n === 2 ? 4 : 5), INK); else for (const s of [-2, 1]) p.rect(cx + s, cy - 6, 2, 2, '#C4CEDC')
      .hline(cx + s, cy - 5, 2, '#6E7C94');
    p.sprite(n === 2 ? ['yy', 'yy'] : ['yy', 'cy'], { y: CREAM[1], c: CREAM[0] }, cx - 1, cy - 3).vline(cx + 1, cy - 2, n === 2 ? 5 : 3, CRAN[1]);
    p.rect(cx - 4, cy + 1, 8, 2, SAGE[1]).hline(cx - 4, cy + 1, 8, SAGE[2]).rect(cx + 2, cy + 3, 2, 4, SAGE[1]); // a scarf, for it is cold
    if (n === 3) p.sprite(['wwww..', '.wwww.', '..wwww', '...www'], { w: WALNUT[2] }, cx + 1, cy - 9).set(cx - 5, cy - 8, '#BFE0F0').set(cx - 6, cy - 6, '#BFE0F0');
    p.outline(line); for (let j = 24; j < 26; j++) for (let i = 0; i < 24; i++) p.d[j * 24 + i] = p.get(i, j);
    return p;
  };
  const f = [0, 1, 2, 3, 4].map(bird); loop(parts, [f[0], f[0], f[1], f[0], f[2], f[2], f[2], f[3], f[3], f[4], f[4], f[1]], x, y + h - 26, 9);
  sash(mid, x, y, w, h, []);
  for (const s of [0, 1]) for (let j = -7; j < h + 8; j++) {
    const wd = j < 20 ? 6 - Math.round(3 * (Math.max(0, j) / 20) ** 2) : 3 + Math.round((j - 20) * 0.14);
    for (let i = 0; i < wd; i++) mid.set(s ? x + w + 4 - i : x - 5 + i, y + j, j === 20 || j === 21 ? CREAM[1] : [CRAN[2], CRAN[1], CRAN[2], CRAN[3]][i % 4]);
  }
  mid.hline(x - 8, y - 8, w + 16, WALNUT[2]).hline(x - 8, y - 7, w + 16, WALNUT[1]);
  // a bench under it, and what is cooling there
  mid.rect(x0 + 4, top - 9, 30, 2, WALNUT[2])
    .hline(x0 + 4, top - 9, 30, WALNUT[3]).rect(x0 + 6, top - 7, 2, 8, WALNUT[1]).rect(x0 + 30, top - 7, 2, 8, WALNUT[1]); if (r() < 0.5) {
      put(front, FRUIT[pick(r, ['gourd', 'acorn'])], FIELD, x0 + 7, top - 17);
      put(front, FRUIT.pumpkin, FIELD, x0 + 19, top - 18);
    } else {
      put(front, ['....www....', '.cooooooC..', 'cCcCcCcCcCc', '.CCCCCCCCC.'], { w: WHITE, o: PUMPKIN[1], c: CREAM[2], C: CREAM[0] }, x0 + 6, top - 13);
      put(front, FRUIT.small, FIELD, x0 + 23, top - 15);
    }
}

/** The parade goes past upstairs, and the largest thing in it, 64 wide. */
function parade({ back, mid, front, parts, r }: Room, x0: number): void {
  const x = x0 + 7, y = top - 66, w = 50, h = 36;
  evening(back, r, x, y, w, h, DUSK);
  const pig = new Px(34, 26), C = [CRAN[2], CRAN[3], CRAN[4]];
  pig.ellipse(17, 12, 12, 8.4, (X, Y) => (Y > 15 ? C[0] : Y < 8 && X < 17 ? C[2] : C[1]))
    .ellipse(7.5, 10, 6.4, 6, (X, Y) => (Y > 13 ? C[0] : C[1])).rect(0, 9, 4, 5, C[0]).set(1, 11, CRAN[0]).set(1, 12, CRAN[0]).set(6, 8, INK)
    .set(6, 9, INK).sprite(['a..', 'aa.', 'aab'], { a: C[1], b: C[0] }, 7, 2).sprite(['..a', '.aa', 'baa'], { a: C[1], b: C[0] }, 11, 2);
  for (const X of [9, 14, 21, 26]) pig.rect(X, 18, 3, 4, C[0]); pig.sprite(['.a.', 'a.a', '.a.', 'a..'], { a: C[0] }, 29, 8)
    .sprite(['..ww.w', '.wwwww', 'wwwww.', '.www..'], { w: WHITE }, 15, 5); // it flies
  pig.outline(line);
  const N = 14, shot = (n: number): Px => {
    const p = new Px(w, h), X = w + 4 - Math.round((n / N) * (w + 46)), Y = 3 + (n % 4 === 1 ? 1 : n % 4 === 3 ? -1 : 0);
    for (const [a, b] of [[8, -2], [15, 1], [22, 5], [28, 9]]) p.line(X + a, Y + 21, X + a + b, h - 5, '#F2E6D0');
    lay(p, pig, X, Y);
    for (let i = 0; i < 6; i++) {
      const X0 = X + 2 + i * 7, up = (i + n) % 2;
      p.rect(X0, h - 4 - up, 3, 4 + up, i % 3 === 0 ? CRAN[1] : i % 3 === 1 ? SAGE[1] : CREAM[1]).rect(X0, h - 6 - up, 3, 2, i % 2 ? SKINS[1] : SKINS[3]);
    }
    return p;
  };
  loop(parts, Array.from({ length: N }, (_, n) => shot(n)), x, y, 15);
  const bars = new Px(w, h); for (const b of [16, 32]) bars.rect(b, 0, 2, h, CREAM[4]).vline(b + 1, 0, h, CREAM[3]); parts.push({ type: 'sway', px: bars, x, y, amp: 0, dur: 4 });
  sash(mid, x, y, w, h, []);
  for (let i = -6; i < w + 6; i++) {
    const long = 7 + Math.round(3 * Math.abs(Math.sin(((i + 6) / (w + 12)) * Math.PI * 3)));
    for (let j = -6; j < long - 6; j++) mid.set(x + i, y + j, j === long - 7 ? CREAM[1] : [CRAN[1], CRAN[2], CRAN[3], CRAN[2], CRAN[2]][(i + 10) % 5]);
  } // swags
  // a bench, and two who have been kneeling on it for an hour, seen from behind
  mid.rect(x0 + 6, top - 10, 52, 3, SAGE[2])
    .hline(x0 + 6, top - 10, 52, CRAN[2]).hline(x0 + 6, top - 9, 52, CRAN[1]).rect(x0 + 8, top - 7, 48, 7, SAGE[2]).hline(x0 + 8, top, 48, SAGE[0]); for (const X of [10, 26, 42]) mid.rect(x0 + X, top - 5, 13, 4, SAGE[3]);
  const kin = kinOf(r), kids = Array.from({ length: 3 }, (_, i) => { const k = kin(pick(r, OUTFITS)), up = i === 1, p = new Px(15, 19), hair = { e: mix(k.e, '#D9C8C4', 0.22), l: mix(k.e, '#E9DAD0', 0.42) };
    p.sprite(up ? ['.......', '..ele..', '.ellle.', '.eeeee.', '.eeeee.', '..eee..'] : ['el...el', 'eelllee', '.elele.', '.eeeee.', '.eeeee.', '..eee..'], hair, 4, 1)
      .sprite(['..jjJ..', '.jjjjJ.', '.jjjjJ.', '..jjJ..', '.ppppP.', '.ppppP.', '.bb.bb.'], k, 4, 7);
    if (i !== 2) p.sprite(['s', 'j', 'j'], k, 3, 5);
    if (i !== 0) p.sprite(['s', 'J', 'J'], k, 11, 5);
    return p.outline(line); });
  const at = shuffled(r, [10, 25, 40]); parts.push({
    type: 'bob', px: kids[0], x: x0 + at[0], y: top - 24, dur: 1.3,
  }); lay(front, kids[1], x0 + at[1], top - 24); if (r() < 0.5) lay(front, kids[2], x0 + at[2], top - 24); else put(front, FRUIT.pumpkin, FIELD, x0 + at[2] + 2, top - 19);
}

/** The youngest has finished, 20 wide. */
function baby({ mid, front, parts, late, r }: Room, x0: number): void {
  const k = kinOf(r)([CREAM[1], CREAM[0], CRAN[1], CREAM[1], CREAM[0]]);
  mid.line(x0 + 5, top - 13, x0 + 3, top, WALNUT[1])
    .line(x0 + 14, top - 13, x0 + 16, top, WALNUT[1]).line(x0 + 6, top - 13, x0 + 4, top, WALNUT[2])
    .line(x0 + 15, top - 13, x0 + 17, top, WALNUT[2]).hline(x0 + 4, top - 5, 13, WALNUT[2]).rect(x0 + 4, top - 26, 13, 13, WALNUT[2])
    .rect(x0 + 6, top - 24, 9, 10, CRAN[3]);
  const p = child(k, {
    head: 'bare', body: 'tee', left: 'wave', right: 'wave',
    over: (q) => {
      q.sprite(['..ccccc..', '.cwwwwwc.', '.wwwwwww.'], { c: SAGE[1], w: SAGE[2] }, 2, 1).sprite(['m', 'm', 'm'], { m: ROAST[1] }, 3, 4).set(9, 5, SAGE[0]).set(9, 6, '#FBF4E6');
    },
  }, 'laugh');
  for (let y = 11; y < 15; y++) for (let x = 0; x < 13; x++) p.d[y * 13 + x] = null;
  parts.push({ type: 'bob', px: p, x: x0 + 4, y: top - 27, dur: 0.8 });
  put(front, ['wwwwwwwwwwwwwwwww', '.uuuuuuuuuuuuuuu.'], { w: CREAM[4], u: CREAM[2] }, x0 + 2, top - 15); front.sprite(['.ss..c..', 'oosscco.'], { s: SAGE[1], c: CRAN[1], o: PUMPKIN[1] }, x0 + 6, top - 17);
  for (let i = 0; i < 2; i++) late.push({
    type: 'drop', px: one(['ab', 'aa'], { a: [SAGE[0], PUMPKIN[1]][i], b: [SAGE[1], PUMPKIN[2]][i] }), x: x0 + 4 + i * 10, y: top - 27, fall: 26,
    drift: i ? 11 : -10, dur: T(4 + i * 1.7), delay: T(-r() * 4),
  });
}

/** Somebody has to, 42 wide. */
function dishes_({ mid, front, parts, late, r }: Room, x0: number, flip: boolean): void {
  const kin = kinOf(r), X = (x: number, wd = 1) => (flip ? x0 + 41 - x - wd : x0 + x), t = top - 13;
  mid.rect(X(12, 29), t, 29, 3, CREAM[4])
    .hline(X(12, 29), t + 2, 29, CREAM[2]).rect(X(13, 27), t + 3, 27, 11, SAGE[2]).rect(X(15, 10), t + 5, 10, 7, SAGE[3])
    .rect(X(28, 10), t + 5, 10, 7, SAGE[3]).rect(X(23, 1), t + 7, 1, 2, CREAM[1]).rect(X(29, 1), t + 7, 1, 2, CREAM[1]);
  mid.rect(X(22, 2), t - 10, 2, 10, SILVER[1]).rect(X(18, 6), t - 11, 6, 2, SILVER[1]).rect(X(18, 2), t - 10, 2, 3, SILVER[1]); // the tap
  for (const [dx, rad] of [[15, 2.4], [18, 3], [21, 2.2]]) front.disc(X(dx) + 0.5, t - 1, rad, WHITE); for (let i = 0; i < 6; i++) front.set(X(14 + i * 1.5), t - 1 - (i % 3), '#CFE0EC');
  const p = new Px(20, 34); let y = 33; for (let i = 0; i < 11; i++) {
    const c = pick(r, [WHITE, CREAM[4], CRAN[3], SAGE[3], CREAM[2]]), wd = 13 - (i >> 1) + Math.floor(r() * 3), x = 9 - (wd >> 1) + Math.floor(r() * 3);
    if (i === 5 || i === 9) { y -= 4; p.rect(x + 2, y, wd - 5, 4, c).set(x + wd - 3, y + 1, c); } else { y -= 2; p.hline(x, y, wd, c).hline(x + 2, y + 1, wd - 4, SILVER[1]); }
  }
  p.outline(line); parts.push({ type: 'sway', px: p, x: X(24, 18), y: t - 33, amp: 1, dur: 2.2 });
  const d = grown(kin(pick(r, [OUTFITS[2], OUTFITS[4]]), { n: CRAN[3], t: CRAN[1] }), { head: 'bare', body: 'apron', left: 'hip', right: 'fore' }, 'shut');
  lay(front, flip ? flipped(d) : d, X(0, 15), top - 16);
  const bub = (rad: number) => {
    const q = new Px(6, 6).disc(3, 3, rad, '#DCEAF2C0');
    q.set(2, 2, WHITE);
    return q;
  }; rises(late, r, [bub(1.6), bub(2.4), bub(1.2), bub(2)], X(16, 6), t - 6, 26, flip ? 3 : -6, 6);
}

/** From the garden, 22 wide. */
function harvest({ front, mid, r }: Room, x0: number): void {
  if (r() < 0.5) { // a sheaf, tied, and what leans on it
    const p = new Px(20, 34); for (let i = 0; i < 9; i++) {
      const lean = (i - 4) * 0.42;
      for (let j = 0; j < 30; j++) {
        const k = Math.abs(j - 11) / 18, x = Math.round(9 + lean * (j < 11 ? k * 5 : k * 6));
        p.set(x, 32 - j, j > 21 ? (j % 2 ? CREAM[1] : CREAM[2]) : i % 2 ? CREAM[1] : CREAM[0]);
        if (j > 21 && j < 29) p.set(x + (j % 2 ? 1 : -1), 32 - j, CREAM[2]);
      }
    } p.rect(5, 20, 9, 3, CRAN[1]).hline(5, 20, 9, CRAN[2]); p.outline(line);
    lay(mid, p, x0 + 1, top - 32); put(front, FRUIT.pumpkin, FIELD, x0 + 9, top - 8); put(front, FRUIT.gourd, FIELD, x0 + 4, top - 7);
  } else {
    put(front, FRUIT.pumpkin, FIELD, x0 + 6, top - 16);
    put(front, FRUIT.pumpkin, FIELD, x0 + 1, top - 8);
    put(front, FRUIT.acorn, FIELD, x0 + 14, top - 6);
    put(front, FRUIT.corn, FIELD, x0 + 12, top - 7);
    front.sprite(['c.c', '.c.'], { c: CRAN[1] }, x0 + 18, top - 1);
  }
}
/** Five candles on one foot, 16 wide. */
function candles(room: Room, x0: number): void {
  const { mid } = room, x = x0 + 8, y = top - 34;
  mid.vline(x, y, 34, CREAM[0]).vline(x + 1, y, 34, CREAM[1]).rect(x - 3, top - 1, 8, 2, CREAM[0]).hline(x - 2, top - 2, 6, CREAM[1]).rect(x - 1, y + 12, 4, 2, CREAM[1]);
  mid.hline(x - 6, y + 4, 14, CREAM[1]).vline(x - 6, y, 4, CREAM[1]).vline(x + 7, y, 4, CREAM[1]);
  candle(room, x - 6, y - 1, 6); candle(room, x + 7, y - 1, 6); candle(room, x, y - 3, 8);
}
/** Somebody with something to bring, 18 wide. */
function stroll({ parts, r }: Room, x0: number, what: number): void {
  const c = kinOf(r)(pick(r, OUTFITS)), head = pick(r, ['bare', 'tails', 'tuft', 'cap', 'bare'] as const), p = new Px(18, 26);
  lay(p, child(c, { head, body: 'tee', left: 'high', right: 'high' }, what % 3 === 1 ? 'shut' : 'smile'), 2, 11);
  if (what % 3 === 0) put(p, ['...bb.bb...', '..bBbbBbb..', '.bbbBbbbBb.', 'aAaAaAaAaAa', '.aAaAaAaAa.'], { b: CREAM[1], B: CREAM[2], a: WALNUT[1], A: WALNUT[3] }, 3, 4); // rolls
  else if (what % 3 === 1) put(p, ['...cC.cc...', '..cccccccc.', 'wwwwwwwwwww', '.wuuuuuuuw.', '..wwwwwww..'], { c: CRAN[1], C: CRAN[3], w: WHITE, u: SILVER[2] }, 3, 4); // cranberries
  else { put(p, ['....www....', '.cooooooC..', 'cCcCcCcCcCc', '.CCCCCCCCC.'], { w: WHITE, o: PUMPKIN[1], c: CREAM[2], C: CREAM[0] }, 3, 5); } // another pie
  parts.push({ type: 'pace', px: r() < 0.5 ? flipped(p) : p, x: x0, y: top - 24, dur: T(2.2 + r() * 1.4), delay: T(-r() * 2) });
}

type Act = 'kitchen' | 'children' | 'hearth' | 'nap' | 'plenty' | 'dresser' | 'wishbone' | 'arrival' | 'belt' | 'helping' | 'leftovers' | 'gobbler' | 'parade' | 'baby' | 'dishes' | 'harvest' | 'candles' | 'stroll';
/** How much of the house each takes. */
const ROOM: Record<Act, number> = {
  kitchen: 61, children: 60, hearth: 57, nap: 39, plenty: 53, dresser: 40, wishbone: 43, arrival: 53, belt: 26, helping: 48, leftovers: 23,
  gobbler: 38, parade: 64, baby: 22, dishes: 43, harvest: 22, candles: 17, stroll: 18,
};
const BIG: Act[] = ['kitchen', 'children', 'hearth', 'parade', 'helping'],
  OTHERS: Act[] = ['gobbler', 'nap', 'plenty', 'dresser', 'wishbone', 'arrival', 'belt', 'leftovers', 'baby', 'dishes', 'harvest', 'candles'];
/** What stands up against the wall higher than the panelling; between those there is something on the shelf that runs round it. */
const HIGH: Act[] = ['kitchen', 'hearth', 'dresser', 'arrival', 'gobbler', 'parade', 'leftovers', 'dishes', 'candles'];
/** Left and right of the middle of the turkey. */
const STAGE: [number, number] = [73, 39];
/** Where the table stands. The wall behind has to know, for its own windows. */
const middle = (w: number, r: Dice): number => clampI(w * (0.3 + r() * 0.42), 71, Math.max(71, w - 38));

/** What a family puts on a shelf because there is no other place for it. */
function shelf({ mid, front }: Room, r: Dice, x0: number, x1: number): void {
  const y = top - 41;
  for (let x = x0 + 2 + Math.floor(r() * 7); x < x1 - 9;) {
    const k = Math.floor(r() * 7), c = pick(r, [CRAN[2], CREAM[1], SAGE[2], '#A9A3C6', PUMPKIN[2]]);
    if (k < 2) { mid.disc(x + 4.5, y - 5, 5, c).disc(x + 4.5, y - 5, 3.6, WHITE).disc(x + 4.5, y - 5, 1.3, c); x += 11; }
    else if (k === 2) { mid.rect(x, y - 7, 5, 7, c).hline(x + 1, y - 8, 3, WALNUT[2]).vline(x + 1, y - 6, 5, WHITE); x += 7; }
    else if (k === 3) { put(front, FRUIT[pick(r, ['small', 'acorn', 'gourd'])], FIELD, x, y - 7); x += 9; }
    else if (k === 4) {
      for (let i = 0; i < 3 + Math.floor(r() * 3); i++) { const h = 5 + Math.floor(r() * 4); mid.rect(x, y - h, 2, h, pick(r, [CRAN[1], SAGE[1], CREAM[0], '#8D86AE', WALNUT[1]])); x += 2; }
      x += 2;
    }
    else if (k === 5) {
      mid.rect(x, y - 9, 8, 9, CREAM[1])
        .rect(x + 1, y - 8, 6, 7, CREAM[4]).rect(x + 2, y - 7, 4, 2, pick(r, [...HAIRS, GREY])).rect(x + 2, y - 5, 4, 2, pick(r, SKINS))
        .set(x + 2, y - 5, '#6A5A5A').set(x + 4, y - 5, '#6A5A5A').rect(x + 1, y - 3, 6, 2, c);
      x += 10;
    }
    else { mid.rect(x + 1, y - 5, 6, 5, c).set(x, y - 4, c).set(x + 7, y - 4, c).set(x + 7, y - 3, c).hline(x + 1, y - 6, 6, CREAM[4]).set(x + 4, y - 7, c); x += 10; }
    x += Math.floor(r() * r() * 26);
  }
}

interface Place { what: Act; x: number; flip: boolean; n: number }
/** Who gets which room: the first thing that is dealt, so that the wall behind comes to the same answer. */
function plan(w: number, seed: number, r: Dice): { cx: number; rooms: Place[] } {
  const cx = middle(w, r), sides = [{ a: 1, b: cx - STAGE[0], acts: [] as Act[] }, { a: cx + STAGE[1], b: w - 1, acts: [] as Act[] }];
  const free = (s: (typeof sides)[number]) => s.b - s.a - s.acts.reduce((n, a) => n + ROOM[a], 0);
  /** Gives an act a place on the emptier side. False when it fits on neither. */
  const settle = (what: Act): boolean => { const [side] = sides.filter((s) => free(s) >= ROOM[what]).sort((p, q) => free(q) - free(p)); side?.acts.push(what); return side !== undefined; };
  [...shuffled(r, BIG).slice(0, w < 420 ? 1 : w < 700 ? 3 : 5), ...shuffled(r, OTHERS), ...shuffled(r, BIG)].filter((a, i, l) => l.indexOf(a) === i).forEach(settle);
  while (shuffled(r, [...BIG, ...OTHERS, 'stroll' as Act]).filter(settle).length > 0); // then whatever fits, round after round
  const seen: Partial<Record<Act, number>> = {}, rooms: Place[] = [], panes = (k?: Act) => k === 'gobbler' || k === 'parade' || k === 'arrival';
  for (const { a, b, acts } of sides) {
    const near = (l: Act[]) => l.reduce((n, k, i) => n + (k === l[i + 1] ? 3 : 0) + (k === l[i + 2] ? 2 : 0) + (k === l[i + 3] || k === l[i + 4] ? 1 : 0)
      + (panes(k) && panes(l[i + 1]) ? 1 : 0), 0);
    const order = Array.from({ length: 60 }, () => shuffled(r, acts)).sort((p, q) => near(p) - near(q))[0];
    spread(r, order.map((k) => ROOM[k]), a, b, 0.3)
      .forEach((x, i) => rooms.push({ what: order[i], x: x + 1, flip: r() < 0.5, n: (seen[order[i]] = (seen[order[i]] ?? -1) + 1) + (seed % 3) }));
  }
  return { cx, rooms };
}

function thanksgivingStrip(w: number, seed: number): Strip {
  const r = rng(seed), { cx, rooms } = plan(w, seed, r), wall = new Px(w, HOUSE_H),
    [back, thread, mid, front, near] = [0, 1, 2, 3, 4].map(() => new Px(w, HOUSE_H)), parts: Part[] = [], late: Part[] = [], table: Part[] = [],
    glows: Glow[] = [];
  const room: Room = { back, thread, mid, front, parts, late, glows, r }, high: [number, number][] = [[cx - 38, cx + 40]];
  for (const { what, x, flip, n } of rooms) {
    if (HIGH.includes(what)) high.push([x - 3, x + ROOM[what] + 1]);
    if (what === 'kitchen') kitchen(room, x); else if (what === 'children') children(room, x); else if (what === 'hearth') hearth(room, x); else if (what === 'nap') nap(room, x, flip); else if (what === 'plenty') plenty(room, x, flip); else if (what === 'dresser') dresser(room, x);
    else if (what === 'wishbone') wishbone(room, x); else if (what === 'arrival') arrival(room, x, flip); else if (what === 'belt') belt(room, x); else if (what === 'helping') helping(room, x, flip); else if (what === 'leftovers') leftovers(room, x); else if (what === 'gobbler') gobbler(room, x);
    else if (what === 'parade') parade(room, x); else if (what === 'baby') baby(room, x); else if (what === 'dishes') dishes_(room, x, flip); else if (what === 'harvest') harvest(room, x); else if (what === 'candles') candles(room, x); else stroll(room, x, n);
  }
  // ---- on the shelf, where nothing stands before it, and a garland here and there
  high.sort((p, q) => p[0] - q[0]);
  let from = 0; for (const [a, b] of [...high, [w, w]]) {
    if (a - from > 16) {
      shelf(room, r, from, a);
      if (a - from > 44 && r() < 0.6) {
        const wd = Math.min(a - from - 10, 40 + Math.floor(r() * 26));
        garland(front, r, from + 4 + Math.floor(r() * (a - from - 8 - wd)), wd, top - 66 + Math.floor(r() * 6), 5 + Math.floor(r() * 3));
      }
    }
    from = Math.max(from, b);
  }
  banquet(back, mid, near, table, glows, r, cx);

  // ---- boards painted sage as high as a door handle and more, a shelf along them, a wooden floor and a long red carpet
  const nz = noise2(seed + 21); let seam = Math.floor(r() * 5);
  for (let x = 0; x < w; x++) {
    const joint = x === seam; if (joint) seam += 5 + Math.floor(r() * 3);
    for (let y = top - 38; y <= top; y++) {
      const d = y - top + 38;
      wall.set(x, y, d < 1 ? SAGE[1] : d > 34 ? (d === 35 ? SAGE[4] : SAGE[3]) : joint ? SAGE[2] : nz(x / 5, y / 21) > 0.63 ? '#C5D0BA' : '#D3DCC9');
    }
    wall.set(x, top - 41, CREAM[4]).set(x, top - 40, CREAM[3]).set(x, top - 39, CREAM[2]);
    for (let y = G; y < HOUSE_H; y++) {
      const row = Math.floor((y - G) / 3), k = (x + row * 37 + seed * 5) % 61;
      wall.set(x, y, y === G ? WALNUT[2] : (y - G) % 3 === 0 || k === 0 ? '#D2B391' : nz(x / 9, y) > 0.6 ? '#E0C6A5' : WALNUT[4]);
    }
  }
  for (let x = 0; x < w; x++) for (let y = 3; y < 11; y++) wall.set(x, G + y, y === 3 || y === 10
    ? CRAN[1]
    : y === 4 || y === 9 ? CREAM[2] : (x * 7 + y * 5) % 13 === 0 ? '#C56579' : CRAN[2]); // the carpet
  for (let x = Math.floor(r() * 9); x < w; x += 4 + Math.floor(r() * r() * 34)) wall.sprite(pick(r, [
    ['.a.', 'aba', '.a.'], ['.a.a', 'aaba', '.a..'], ['a..', '.b.', '..a'], ['aa'],
  ]), { a: '#DD93A0', b: CREAM[2] }, x, G + 5 + Math.floor(r() * 2)); // woven into it
  back.outline(line); mid.outline(line);
  const over = (layer: Px) => { for (let i = 0; i < layer.d.length; i++) if (layer.d[i]) wall.d[i] = layer.d[i]; };
  over(back); for (const g of glows) shine(wall, g, G); for (const layer of [thread, mid, front, near]) over(layer);
  return { px: wall, landmark: cx, box: boxOf(w, HOUSE_H, cx - 58, top - 76, cx + 38, top + 1), parts: [...parts, ...late, ...table, ...serve(cx, r, near)] };
}

/* ------------------------------------------------- the wall and the evening */
/** Somebody's great-aunt, cut out of paper. */
const CAMEO = [
  ['..aaa..', '.aaaaaa', '.aaaaaa', 'aaaaa..', '.aaaa..', '..aa...', '.aaaa..', 'aaaaaa.'],
  ['..aaaa.', '.aaaaa.', '..aaaa.', '..aaaaa', '...aaa.', '...aa..', '..aaaa.', '.aaaaaa'],
];
/**
 * A wall by candlelight: butter round every flame, sage and grey where no light gets to. Chandeliers hang down out of the
 * dark on long chains, one of them over the table, wherever that is; between them are windows of many small panes with a
 * candle on the sill for whoever is still on the way, and the evening behind them. Light below, gone above.
 */
function thanksgivingBack(w: number, seed: number): Px {
  const h = BACKDROP_H, on = new Px(w, h), px = new Px(w, h), { cx, rooms } = plan(w, seed, rng(seed)), r = rng(seed * 13 + 9),
    SKY = ['#8284B3', '#9698C3', '#ADAED0', '#CBC6DC', '#E6D6DB'], BRASS = ['#CFA867', '#E3C58C', '#F1DDB0'];
  const lights: Glow[] = [], over: [number, number][] = [], under: [number, number][] = [
    [cx - 44, cx + 46],
    ...rooms.filter((q) => ['gobbler', 'parade', 'arrival', 'hearth', 'kitchen', 'dresser'].includes(q.what)).map((q): [number, number] => [q.x, q.x + ROOM[q.what]]),
  ];
  const clear = (list: [number, number][], a: number, b: number, gap: number) => a >= 0 && b < w && list.every(([p, q]) => b < p - gap || a > q + gap);
  const lit = (x: number, y: number) => on.sprite(['.a.', '.a.', 'aba', 'aba', '.b.'], { a: '#F5B768', b: '#FFF6D2' }, x - 1, y - 4); // a flame, its foot at (x, y)
  const chandelier = (x: number, y: number): void => {
    for (let j = 0; j < y - 13; j++) on.set(x + (j % 4 < 2 ? 0 : j % 4 === 2 ? 1 : 0), j, BRASS[0]); // its chain
    on.vline(x, y - 14, 20, BRASS[0])
      .vline(x + 1, y - 14, 20, BRASS[1]).disc(x + 1, y - 13, 1.6, BRASS[0]).disc(x + 1, y + 7, 2.2, BRASS[0]).set(x, y + 10, BRASS[0])
      .set(x + 1, y + 10, BRASS[0]);
    for (const s of [-1, 1]) for (const [far, up] of [[22, 0], [12, 2]]) for (let i = 1; i <= far; i++) {
      const d = Math.round(5 * Math.sin((i / far) * Math.PI)) - Math.round((up * i) / far);
      on.set(x + (s > 0 ? 1 : 0) + s * i, y + 3 + d - (i > far - 3 ? 1 : 0), BRASS[i % 5 === 0 ? 2 : 1]).set(x + (s > 0 ? 1 : 0) + s * i, y + 4 + d - (i > far - 3 ? 1 : 0), BRASS[0]);
    }
    for (const [dx, up] of [[-22, 0], [-12, 2], [12, 2], [22, 0]]) {
      const X = x + dx + (dx > 0 ? 1 : 0), Y = y + 1 - up;
      on.hline(X - 2, Y + 1, 5, BRASS[1]).rect(X - 1, Y - 6, 3, 7, '#E2A0AD').vline(X - 1, Y - 6, 7, '#F0C5CC');
      lit(X, Y - 7);
    }
    for (let i = 0; i < 5; i++) {
      const X = x - 18 + Math.floor(r() * 36);
      on.sprite(pick(r, OAK), { a: pick(r, ['#E8AE74', '#E6C77F', '#DC98A5', '#B5C3AA']), b: '#CFA98A' }, X, y + 3 + Math.floor(r() * 5), { flip: r() < 0.5 });
    }
    lights.push([x, y - 6, 62]); over.push([x - 27, x + 28]);
  };
  chandelier(clampI(cx - 9 + r() * 22, 28, w - 30), 70 + Math.floor(r() * 12));
  // the windows
  for (let t = 0, x = 6 + Math.floor(r() * Math.min(50, w * 0.04)); x < w - 26 && t < 900; t++) {
    const [cols, rows] = w < 260 ? [2, 5] : pick(r, [[3, 5], [3, 5], [4, 5], [2, 5]]), ww = cols * 9 - 1, wh = rows * 11 - 1, y0 = 72 + Math.floor(r() * 7), gap = w < 260 ? 1 : 6;
    if (!clear([...under, ...over], x - 9, x + ww + 9, gap)) { x += w < 260 ? 1 : 5; continue; }
    on.rect(x - 2, y0 - 2, ww + 4, wh + 4, '#FFFDF4')
      .rect(x - 11, y0 - 5, ww + 22, 3, '#FFFDF4').hline(x - 11, y0 - 2, ww + 22, '#E4D3AE').rect(x - 10, y0 + wh + 2, ww + 20, 2, '#FFFDF4')
      .hline(x - 10, y0 + wh + 4, ww + 20, '#E4D3AE');
    evening(on, r, x, y0, ww, wh, SKY);
    for (let c = 1; c < cols; c++) on.vline(x + c * 9 - 1, y0, wh, '#FFFDF4'); for (let j = 1; j < rows; j++) on.hline(x, y0 + j * 11 - 1, ww, '#FFFDF4')
      .hline(x, y0 + j * 11, j === 2 ? ww : 0, '#FFFDF4');
    for (const X of [x - 9, x + ww + 2]) {
      on.rect(X, y0 - 1, 7, wh + 3, '#C3CFB8').vline(X + 6, y0 - 1, wh + 3, '#AEBDA3');
      for (let j = 1; j < wh; j += 2) if (Math.abs(j - wh / 2) > 2) on.hline(X + 1, y0 + j, 5, '#D7DFCD');
    } // shutters
    const X = x + 3 + Math.floor(r() * (ww - 6)); on.rect(X - 1, y0 + wh - 6, 3, 8, '#E2A0AD')
      .vline(X - 1, y0 + wh - 6, 8, '#F0C5CC').hline(X - 2, y0 + wh + 2, 5, BRASS[1]); lit(X, y0 + wh - 7); lights.push([X, y0 + wh - 9, 26]);
    under.push([x - 10, x + ww + 10]); x += ww + (r() < 0.3 ? 34 : 60 + Math.floor(r() * 100));
  }
  for (let t = 0, last = cx; t < 60; t++) {
    const x = 28 + Math.floor(r() * (w - 58));
    if (Math.abs(x - last) > 60 && clear([...over, ...under.slice(1)], x - 27, x + 28, 14) && clear(over, x - 27, x + 28, 40)) { chandelier(x, 58 + Math.floor(r() * 26)); last = x; }
  } // and more of them where there is wall
  for (let t = 0, n = 0; t < w && n < w / 60; t++) { // a candle on a bracket, a few plates, a great-aunt
    const x = 1 + Math.floor(r() * w), k = Math.floor(r() * 3), y = 96 + Math.floor(r() * 16), wd = [12, 22, 13][k];
    if (!clear(under, x, x + wd, 3) || over.some(([a, b]) => x < b && x + wd > a && y < 104)) continue;
    if (k === 0) {
      const m = x + 6;
      on.rect(m - 1, y + 1, 3, 7, '#E2A0AD').vline(m - 1, y + 1, 7, '#F0C5CC').hline(m - 3, y + 8, 7, BRASS[1]).vline(m, y + 9, 5, BRASS[0]);
      lit(m, y);
      lights.push([m, y - 2, 34]);
    }
    else if (k === 1) for (const [dx, dy, q] of [[4, 5, 4.4], [14, 1, 3.6], [15, 11, 4.8]]) {
      const c = pick(r, ['#E8AEB8', '#C8D2BC', '#EBD39B']);
      on.disc(x + dx, y + dy, q, c).disc(x + dx, y + dy, q - 1.3, '#FFFDF4').disc(x + dx, y + dy, 1, c);
    }
    else on.ellipse(x + 6.5, y + 8, 6.4, 8, BRASS[0]).ellipse(x + 6.5, y + 8, 5.2, 6.8, '#FFFBEE').sprite(pick(r, CAMEO), { a: pick(r, ['#C98A98', '#9DAE93', '#A9A2C4']) }, x + 3, y + 4);
    under.push([x - 2, x + wd + 2]); n++;
  }
  // how far the light gets, and it is gone before it gets to the top; only a breath of it is left behind the furniture
  lights.push([cx, 142, 74]);
  const wob = noise2(seed + 5), edge = noise2(seed + 77), steps = 6, WALL = ['#EEEADF', '#F4EDD8', '#FBF1D8', '#FFF6DE', '#FFFAE9'];
  for (let x = 0; x < w; x++) {
    const near = lights.filter((l) => Math.abs(l[0] - x) < l[2]);
    for (let y = 0; y < h; y++) {
      const e = (edge(x / 26, y / 8) - 0.5) * 12, high = (y + e - 26) / 40, down = 1 - (y + e - (h - 70)) / 44, a = Math.min(1, high, Math.max(0.4, down));
      if (a <= 0) continue;
      let c = on.d[y * w + x];
      if (!c) {
        let v = 0;
        for (const [lx, ly, rad] of near) v = Math.max(v, 1 - Math.hypot(x - lx, y - ly) / rad);
        v += (wob(x / 13, y / 11) - 0.5) * 0.1;
        c = WALL[v > 0.76 ? 4 : v > 0.52 ? 3 : v > 0.28 ? 2 : v > 0.06 ? 1 : 0];
      }
      const o = Math.round((Math.ceil(a * steps) / steps) * 255); px.d[y * w + x] = o >= 255 ? c.slice(0, 7) : c.slice(0, 7) + o.toString(16).padStart(2, '0');
    }
  }
  return px;
}

/* --------------------------------------------------- particles and creature */
const particles: ParticleSet = {
  speed: [18, 32],
  items: [
    [24, (r) => one(pick(r, OAK), { a: pick(r, [PUMPKIN[2], CREAM[1], CRAN[3], SAGE[2]]), b: WALNUT[3] }), 'fall'],
    [26, (r) => one(pick(r, [['a'], ['ab'], ['a', 'b'], ['ab', '.a']]), { a: CREAM[1], b: WALNUT[3] }), 'fall'], // crumbs
    [18, () => one(['.a.', 'aba', 'aaa'], { a: CRAN[2], b: CRAN[4] }), 'still'],
    [22, () => one(['.a.', 'aba', '.a.'], { a: '#F6CF86', b: WHITE }), 'twinkle'], // off the candles
  ],
};
/** The slice that was missing. */
const SLICE = [
  '........ww........', '.......wwww.......', '......wwwwwu......', '.lcC..wwwwuu..lcC.', 'lcccClccuulccClcCC', 'cccCcccCcccCcccCcC',
  '.CChooooooooooOCC.', '..hoookooookoooO..', '..hoookooookoooO..', '...horookkoorOO...', '....hooooooooO....', '.....hooooooO.....',
  '......hooooO......', '......bhooOb......', '......b.oO.b......', '.....bb...bb......',
];
const critter: Critter = {
  px: new Px(20, 18).sprite(SLICE, { w: WHITE, u: CREAM[3], h: PUMPKIN[2], o: PUMPKIN[1], O: '#CB6E30', l: CREAM[3], c: CREAM[2], C: CREAM[1], k: INK, r: '#F2A08E', b: WALNUT[0] }, 1, 1)
    .outline((c) => (c === WHITE ? CREAM[1] : line(c))),
  faces: -1,
};

export const art: SkinArt = { stripH: HOUSE_H, strip: thanksgivingStrip, backdrop: thanksgivingBack, particles, critter };
