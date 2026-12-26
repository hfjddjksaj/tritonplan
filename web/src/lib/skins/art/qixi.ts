// Qixi, the seventh night of the seventh month: up on the clouds, where the weaving girl and the cowherd meet once a year
// over the river of stars. Light, not dark: lavender cloud, silver water, rose. The bridge is made of magpies, and there
// is a gap in it. Clawd lays the birds like bricks, and in the end it stands in the gap itself.
import { BACKDROP_H } from '../look';
import { Px, noise2, rng, type Dice } from './px';
import { T, boxOf, clampI, flipped, mist, one, pick, shuffled, spread } from './kit';
import { BANG, MID, held as grip, pose, script, type Pose } from './clawd';
import { act, inOrder } from './stage';
import { GREY, SKINS, edge, kid, person, who, type Look, type Outfit, type Who } from './folk';
import type { Beat, Critter, Part, ParticleSet, SkinArt, Strip } from './types';

const SKY_H = 102;
const G = 82, top = G - 1; // the bank of cloud: its first row, and the row that feet stand on there

const CLOUD = ['#BDB4DE', '#D3CBEB', '#E4DEF4', '#F1EDFA', '#FFFFFF'];
const SILVER = ['#8DB1D6', '#B3CEE8', '#D0E2F2', '#E6F0F9', '#FFFFFF'];
const ROSE = ['#B94D72', '#DE7596', '#F0A2B9', '#F9CBD8', '#FDE8EE'];
const SLATE = ['#4C5A7E', '#65749C'], BLUE = ['#6E8FC6', '#9DB9E3', '#C6D8F1'];
const PEARL = ['#CBD1E6', '#E6E9F4', '#FFFFFF'];
const WOOD = ['#8F6F80', '#B08F9C', '#CFB3BA', '#E8D5D6'];
const STAR = ['#E9C987', '#FBE7B0', '#FFF8DF'];
const LILAC = ['#8C7CC0', '#AD9FD8', '#CBC1EA'];
const HIDE = ['#A08CA6', '#B9A5BC', '#D3C3D3', '#EADFE8'];
const INK = '#3A4260', BEAK = '#EBA65E';

/** The line around things here: a deeper shade of the thing's own colour, never black. */
const LINES = new Map<string, string>();
const line = (c: string): string => { let l = LINES.get(c); if (l === undefined) LINES.set(c, (l = around(c))); return l; };
function around(c: string): string {
  if (c.length > 7) return '';
  if (CLOUD.includes(c) || PEARL.includes(c)) return '#A39BCF';
  if (SILVER.includes(c)) return '#7FA3CB';
  if (ROSE.includes(c)) return c === ROSE[3] || c === ROSE[4] ? '#D9849F' : '#A34465';
  if (SLATE.includes(c)) return '#3E4A6C';
  if (BLUE.includes(c)) return '#54719F';
  if (WOOD.includes(c)) return '#85667A';
  if (STAR.includes(c)) return '#CDA45F';
  if (LILAC.includes(c)) return '#7466A8';
  if (c === BEAK) return '#C5853F';
  if (HIDE.includes(c)) return '#806E91';
  return edge(c);
}
type Pal = Record<string, string>;
/** Puts a drawing on another one, its top left corner at (x, y). */
function lay(on: Px, p: Px, x: number, y: number): void { for (let j = 0; j < p.h; j++) for (let i = 0; i < p.w; i++) on.set(x + i, y + j, p.get(i, j)); }
const inked = (rows: string[], pal: Pal): Px => new Px(Math.max(...rows.map((s) => s.length)) + 2, rows.length + 2).sprite(rows, pal, 1, 1).outline(line);

/* ------------------------------------------------------------ cloud and water */
/** One lobe of a cloud, lit from above. `curl`: a line rolls up in it, as clouds are drawn on silk. */
function lobe(px: Px, cx: number, cy: number, rx: number, ry: number, [dark, mid, light, rim]: string[], curl = 0): void {
  const inside = (x: number, y: number) => ((x + 0.5 - cx) / rx) ** 2 + ((y + 0.5 - cy) / ry) ** 2 <= 1;
  for (let y = Math.floor(cy - ry); y <= cy + ry; y++) for (let x = Math.floor(cx - rx); x <= cx + rx; x++) if (inside(x, y)) {
    const v = (y - cy) / ry + ((x - cx) / rx) * 0.3;
    px.set(x, y, !inside(x, y - 1) ? rim : v < -0.25 ? light : v < 0.5 ? mid : dark);
  }
  if (curl) for (let i = 0; i < 26; i++) { const a = i * 0.36, d = (1 - i / 30) * ry * 0.72; px.set(cx + curl * Math.cos(a) * d * 1.15, cy - Math.sin(a) * d * 0.9, dark); }
}
/** The bank everybody stands on: rows of lobes one in front of the other, whole at the top. */
function bank(px: Px, r: Dice, open: (x: number) => boolean): void {
  const { w } = px, nz = noise2(Math.floor(r() * 1e6));
  for (let x = 0; x < w; x++) if (!open(x)) for (let y = G; y < SKY_H; y++) px.set(x, y, y === G ? CLOUD[4] : y < G + 3 ? CLOUD[3] : nz(x / 7, y / 4) > 0.5 ? CLOUD[2] : CLOUD[3]);
  const rows: [number, number, number, string[]][] = [
    [G + 9, 9, 6, [CLOUD[1], CLOUD[2], CLOUD[3], CLOUD[4]]], [G + 15, 12, 7, [CLOUD[1], CLOUD[2], CLOUD[3], CLOUD[4]]],
    [G + 22, 14, 8, [CLOUD[0], CLOUD[1], CLOUD[2], CLOUD[4]]],
  ];
  for (const [y, rx, ry, cols] of rows) for (let x = -Math.floor(r() * 14); x < w + 12; x += rx * (1.15 + r() * 0.8)) {
    const a = rx * (0.8 + r() * 0.5), X = x + a / 2;
    if (!open(Math.round(X - a * 0.75))
      && !open(Math.round(X + a * 0.75))) lobe(px, X, y + r() * 3, a, ry * (0.85 + r() * 0.35), r() < 0.45 ? cols : [cols[0], cols[1], cols[2], cols[2]], r() < 0.26 ? (r() < 0.5 ? -1 : 1) : 0);
  }
}
/** Loose cloud, on its own or behind something: `wd` wide, standing on row `y`. */
function puffs(px: Px, r: Dice, cx: number, y: number, wd: number, tall: number, cols = [CLOUD[1], CLOUD[2], CLOUD[3], CLOUD[4]]): void {
  const n = Math.max(3, Math.round(wd / 9)), own = new Px(px.w, px.h);
  for (const i of shuffled(r, Array.from({ length: n }, (_, k) => k))) {
    const t = i / (n - 1), h = (0.35 + 0.65 * Math.sin(Math.PI * (0.12 + 0.76 * t))) * tall * (0.75 + r() * 0.35), rx = Math.max(4, (wd / n) * (0.85 + r() * 0.3));
    lobe(own, cx - wd / 2 + t * wd, y - h * 0.5, rx, h * 0.56, cols, h > 11 && r() < 0.4 ? (r() < 0.5 ? -1 : 1) : 0);
  }
  for (let j = 0; j <= y && j < px.h; j++) for (let x = 0; x < px.w; x++) px.set(x, j, own.get(x, j));
}

/* ---------------------------------------------------------------- the magpies */
const FEATHERS: Pal = {
  K: SLATE[0], k: SLATE[1], u: BLUE[0], U: BLUE[1], t: SLATE[1], w: PEARL[2], W: PEARL[1], o: PEARL[2], b: BEAK, z: BLUE[2], l: BEAK, h: ROSE[2],
  H: ROSE[1], y: STAR[1], Y: STAR[0],
};
/** Shoulder to shoulder: the birds the bridge is made of. Sixteen wide, eight high, looking right or at you. */
const BRICKS = {
  side: ['..........KKKK..', '.........KKKoKK.', '.........KKKKKbb', 't....uu..KKKKK..', 'ttt.uUUuKKwwKK..', '.ttttuUUuwwwwK..', '...tttuuuwwww...', '......wwwwww....'],
  low: ['................', '..........KKKK..', '.........KKKoKK.', 't...uuu..KKKKbbb', 'ttt.uUUuuKKKKK..', '.ttttuUUuwwwwK..', '..ttttuuuwwww...', '.....wwwwwww....'],
  asleep: ['................', '.........KKKK...', 't.......KKKKKK..', 'tt..uuuKKKzzKbb.', 'ttt.uUUuKKKKK...', '.ttttuUUuwwwK...', '..ttttuuuwwww...', '.....wwwwwww....'],
  front: ['.....KKKKKK.....', '....KKoKKoKK....', '....KKKbbKKK....', 'uu..KKKbbKKK..uu', 'uUUuuKwwwwKuuUUu', '.uUUUwwwwwwUUUu.', '..tuuwwwwwwuut..', '.....wwwwww.....'],
  hat: ['..........hhhh..', '.........hhhhhh.', '........HHHHHHHH', 't....uu..KKKoKbb', 'ttt.uUUuKKwwKK..', '.ttttuUUuwwwwK..', '...tttuuuwwww...', '......wwwwww....'],
  up: [
    '.............b..', '..........KKKb..', '.........KKKoKK.', 't....uu..KKKKKK.', 'ttt.uUUuKKwwKK..', '.ttttuUUuwwwwK..', '...tttuuuwwww...',
    '......wwwwww....',
  ], // looks up at whoever is walking over it
} satisfies Record<string, string[]>;
type Brick = keyof typeof BRICKS;
/** `plain`: without a line around it, as they are packed in the bridge. */
const brick = (kind: Brick, flip = false, plain = false): Px => {
  const p = plain ? new Px(18, 10).sprite(BRICKS[kind], FEATHERS, 1, 1) : inked(BRICKS[kind], FEATHERS);
  return flip ? flipped(p) : p;
};
/** On the wing: up, level, down. Nineteen wide, eleven high, going right. */
const WINGS = [
  [
    '....uu...........', '....uUu..........', '....uUUu...KKKK..', '.....uUUu.KKKoKK.', 't....uUUu.KKKKKbb', 'tttt.KuUuKKKKKK..', '.ttttKKKKwwwKK...',
    '....tKKwwwwww....', '......wwwww......',
  ],
  [
    '.................', '...........KKKK..', '..........KKKoKK.', 'uuu.......KKKKKbb', 'tuUUUuuuKKKKKKK..', 'tttuUUUUuwwwKK...', '..ttttuuwwwww....',
    '......wwwwww.....', '.................',
  ],
  [
    '.................', '...........KKKK..', '..........KKKoKK.', 't.........KKKKKbb', 'tttt.KKKKKKKKKK..', '.ttttuuuuwwwKK...', '...tuUUUuwwww....',
    '....uUUuwwww.....', '....uuu..........',
  ],
];
const flying = (n: number, flip = false): Px => { const p = inked(WINGS[n], FEATHERS); return flip ? flipped(p) : p; };
/** On its feet, a helmet on: sixteen wide, fourteen high. */
const FOREMAN = [
  '........hhhh..', '.......hhHhhh.', '......HHHHHHHH', '.......KKKoKK.', 't......KKKKKbb', 'tt.uuuKKwwKK..', '.ttuUUuwwwwK..', '.tttuUUuwwww..',
  '..tttuuwwww...', '......wwww....', '......l..l....', '.....ll.ll....',
];
const standing = (hat = ROSE, flip = false): Px => { const p = inked(FOREMAN, { ...FEATHERS, h: hat[2] ?? hat[1], H: hat[1] ?? hat[0] }); return flip ? flipped(p) : p; };

/* ---------------------------------------------------------------- the bridge */
/** Half its length, landings and all; how wide the gap is to each side of the middle; how high it stands there. */
const HALF = 52, GAP = 8, CROWN = 46, THICK = 16;
/** The row feet stand on, so far from the middle of the bridge. */
const deck = (dx: number): number => { const t = Math.min(1, Math.abs(dx) / 50) ** 1.2; return Math.round(CROWN + (G - CROWN) * ((1 - Math.cos(Math.PI * t)) / 2)); };
const FLOOR = CROWN + 8; // of the gap: the birds of the lower course, which hold
const LIP = 92; // where the river goes over the edge of the cloud
/** How far the water reaches to each side of the middle, by row. */
const water = (y: number): number => (y < 66 ? 0 : y <= LIP ? 13 + (y - 66) * 0.65 : 30 - (y - LIP) * 0.35);

function river(px: Px, r: Dice, C: number, parts: Part[]): void {
  const nz = noise2(Math.floor(r() * 1e6));
  for (let y = 66; y < SKY_H; y++) { const h = water(y); for (let x = Math.ceil(-h); x <= h; x++) {
    const v = y < LIP ? nz((x / h) * 9 + 20, y / 2.2) : nz(x / 1.6 + 60, y / 9);
    px.set(C + x, y, y === LIP
      ? SILVER[4]
      : y < LIP ? (v > 0.7 ? SILVER[3] : v > 0.5 ? SILVER[2] : v < 0.2 ? SILVER[0] : SILVER[1]) : v > 0.6 ? SILVER[4] : v > 0.4 ? SILVER[3] : v < 0.2 ? SILVER[1] : SILVER[2]);
  } }
  // the far bank, and the near one on both sides
  for (let i = 0; i < 6; i++) lobe(px, C - 26 + i * 10 + r() * 4, 65 + r() * 2, 6 + r() * 3, 2.6 + r() * 1.2, [CLOUD[1], CLOUD[2], CLOUD[3], CLOUD[4]]);
  for (const s of [-1, 1]) {
    for (let y = 78; y < SKY_H + 6; y += 5) lobe(px, C + s * (water(Math.min(y, SKY_H - 1)) + 5 + r() * 2), y, 7 + r() * 2, 5 + r(), [CLOUD[1], CLOUD[2], CLOUD[3], CLOUD[4]], y > 86 && r() < 0.4 ? s : 0);
  }
  // stars go down with the water
  for (let i = 0; i < 5; i++) parts.push({
    type: 'drop', px: one(i % 2 ? ['.a.', 'aba', '.a.'] : ['a'], { a: STAR[1], b: '#FFFFFF' }), x: C - 18 + Math.floor(r() * 34),
    y: LIP - 5 + Math.floor(r() * 4), fall: 10, drift: Math.floor(r() * 3) - 1, dur: T(3 + r() * 3), delay: T(-r() * 5),
  });
  for (let i = 0; i < 5; i++) {
    const y = 80 + Math.floor(r() * 10), h = water(y) - 6;
    parts.push({
      type: 'blink', px: one([['aaa.', '.aaa'], ['.a.', 'aba', '.a.'], ['aaaa']][i % 3], { a: '#FFFFFF', b: STAR[1] }),
      x: C + Math.round((r() * 2 - 1) * h), y, dur: T(2.4 + r() * 3), delay: T(-r() * 4),
    });
  }
}
/** Two courses of magpies on a bend, the weaving girl's silk laid over them, a gap at the top of the upper one. */
function bridge(px: Px, r: Dice, C: number, parts: Part[]): void {
  const nz = noise2(Math.floor(r() * 1e6)), gap = (dx: number) => Math.abs(dx) <= GAP;
  // what is between the birds: a great deal of wing
  for (let dx = -HALF; dx <= HALF; dx++) for (let y = gap(dx) ? CROWN + 4 : deck(dx) + 1; y < deck(dx) + THICK && y < G + 4; y++) px.set(C + dx, y, gap(dx) && y < FLOOR
    ? '#B4BFE1'
    : nz(dx / 2.2 + 50, y / 1.4) > 0.6 ? '#B7C3E4' : '#CCD5EE');
  const kinds: Brick[] = shuffled(r, ['side', 'low', 'up', 'side', 'hat', 'low', 'side', 'up', 'low', 'front']), nap = Math.floor(r() * 3) + 1;
  let k = 0; const sit = (kind: Brick, dx: number, y: number, left: boolean) => lay(px, brick(kind, left, true), C + dx - (left ? 8 : 9), y);
  sit('front', 0, FLOOR - 1, false);
  // heads to the middle, each over the tail of the one in front
  for (const s of [-1, 1]) for (const [i, dx] of [13, 22, 30].entries()) sit(i % 2 ? 'low' : kinds[k++], s * dx, deck(dx + 2) + 7, s > 0);
  for (const s of [-1, 1]) for (const [i, dx] of [15, 24, 33, 42].entries()) sit(s > 0 && i === nap ? 'asleep' : kinds[k++ % 10], s * dx, deck(dx + 1) + 1, s > 0);
  for (let dx = -HALF; dx <= HALF; dx++) if (!gap(dx)) {
    const y = deck(dx), e = Math.abs(dx) - GAP;
    px.set(C + dx, y, ROSE[3]).set(C + dx, y + 1, dx % 7 === 0 ? STAR[1] : ROSE[2]).set(C + dx, y + 2, Math.abs(deck(dx + 1) - y) > 1 || Math.abs(deck(dx - 1) - y) > 1 ? ROSE[2] : null);
    if (e <= 2) px.vline(C + dx, y + 2, [6, 4, 5][e - 1] ?? 3, e === 2 ? ROSE[1] : ROSE[2]);
  }
  for (const s of [-1, 1]) {
    const dx = s * (s > 0 ? 30 : 24), y = deck(dx) + 8;
    [0, 1, 2].forEach((of) => parts.push({ type: 'frame', px: flying(of, s > 0), x: C + dx - 9, y, of, n: 3, dur: s > 0 ? 0.6 : 0.72 }));
  } // two who cannot keep still
}

/* ---------------------------------------------------------- the two, the child */
const VEGA: Who = { ...who(rng(1), [ROSE[2], ROSE[1], STAR[1], ROSE[3], ROSE[2]]), s: SKINS[0], c: '#F2A08E', e: '#453A55', a: ROSE[1], w: '#FFFFFF' };
const ALTAIR: Who = { ...who(rng(1), [LILAC[1], LILAC[0], ROSE[2], PEARL[0], '#AEB4D4']), s: SKINS[0], c: '#F2A08E', e: '#453A55' };
const CHILD: Who = { ...who(rng(1), [SILVER[1], SILVER[0], ROSE[1], LILAC[1], LILAC[0]]), s: SKINS[0], c: '#F2A08E', e: '#453A55', a: ROSE[1] };
const W2 = 29, H2 = 26, CX = 14, FY = 24; // a drawing of either of them: its size, its middle, the row of its feet
/** The weaving girl; her long scarf floats behind her, `wind` 0 or 1. */
function girl(look: Partial<Look>, wind = 0, low = 0): Px {
  const p = new Px(W2, H2), silk = [SILVER[1], SILVER[2]];
  const y0 = FY - 11 + low;
  for (let i = 0; i < 24; i++) {
    const x = CX + 3 + i * 0.5, y = y0 + 2 - i * 0.34 + Math.sin(i * 0.36 + wind * 1.5) * 2.2;
    p.vline(x, y, 1, silk[0]).vline(x, y + 1, i < 20 ? 2 : 1, silk[1]);
  } // streams off to one side
  for (let i = 0; i < 17; i++) { const x = CX - 4 - i * 0.44 + Math.sin(i * 0.6 + wind * 1.3) * 0.9, y = y0 + 1 + i * 0.6; p.set(x, y, silk[0]).set(x - 1, y, silk[1]); }
  lay(p, person(VEGA, { head: 'tall', body: 'skirt', face: 'smile', left: 'down', right: 'down', line, ...look }), CX - 7, FY - 16 + low);
  return p;
}
/** The cowherd, a straw hat on his back. */
function boy(look: Partial<Look>, low = 0): Px {
  const p = new Px(W2, H2);
  p.ellipse(CX + 0.5, FY - 9 + low, 7.6, 3.2, '#E8D9B4').hline(CX - 5, FY - 9 + low, 11, '#D5C193'); p.outline((c) => (c.startsWith('#E8') || c.startsWith('#D5') ? '#B79F6B' : line(c)));
  lay(p, person(ALTAIR, { head: 'tie', body: 'shirt', face: 'smile', left: 'down', right: 'down', line, ...look }), CX - 7, FY - 16 + low);
  return p;
}
/** Their youngest, in the basket, on its feet, in the air. */
function child(what: 'run0' | 'run1' | 'leap' | 'land' | 'stand' | 'wave'): Px {
  const p = new Px(W2, H2), k = kid(CHILD, {
    head: 'tuft', body: 'tee', face: what === 'stand' || what === 'land' ? 'smile' : 'laugh',
    left: what === 'land' ? 'out' : what === 'leap' || what === 'wave' ? 'up' : what === 'run0' ? 'out' : 'down',
    right: what === 'land' ? 'out' : what === 'leap' ? 'up' : what === 'run1' ? 'out' : 'down', line,
    extra: (q) => { if (what === 'run0') q.set(5, 13, null); if (what === 'run1') q.set(7, 13, null); },
  });
  if (what === 'run0' || what === 'run1') {
    const x = what === 'run0' ? 5 : 7;
    for (let j = 13; j < 15; j++) for (let i = x - 1; i <= x + 1; i++) if (j === 14 || i === x) k.d[j * k.w + i] = null;
  }
  lay(p, k, CX - 6, FY - 13);
  if (what === 'land') { p.d = p.d.map((_, i) => { const y = Math.floor(i / W2), x = i % W2; return y < FY - 10 ? p.get(x, y - 1) : y === FY - 10 ? p.get(x, y) : p.d[i]; }); }
  return p;
}
const HEART = ['.aa.aa.', 'abaaaaa', 'abaaaaa', '.aaaaa.', '..aaa..', '...a...'];
const hearts = (): Px[] => [0, 1, 2, 3, 4].map((n) => {
  const p = new Px(23, 24);
  if (n) {
    const h = [0, 2, 6, 11, 15][n];
    if (n < 4) lay(p, inked(HEART, { a: ROSE[1], b: ROSE[3] }), 7, 15 - h);
    if (n > 1) p.sprite(['a.a', 'aaa', '.a.'], { a: ROSE[2] }, 2 + (n & 1), 18 - h).sprite(['a.a', 'aaa', '.a.'], { a: ROSE[2] }, 17 - (n & 1), 16 - h);
  }
  return p;
});

/* -------------------------------------------------------------- Clawd's round */
const FLOWER = grip(['.rr.rr.', 'rrRrRrr', '.rRyRr.', 'rrRrRrr', '.rrgrr.', '...g...', '.g.g...', '..gg...', '...g...'], { r: ROSE[2], R: ROSE[1], y: STAR[1], g: '#7FAE8E' }, [3, 8]);
/** A pose with something painted on it. */
const withOn = (p: Pose, draw: (q: Px) => void): Px => { const q = pose(p); draw(q); return q; };
const sweat = (q: Px, n: number) => { q.set(MID - 8, 11 + n, SILVER[0]).set(MID - 9, 10 + n, SILVER[1]).set(MID + 8, 9 + n, SILVER[0]).set(MID + 9, 8 + n, SILVER[1]); };
const PUFF = [
  '.....aaaa......', '...aabbbbaa....', '..abbbbbbbbaaa.', '.abbbbbbbbbbbba', '.abbcbbbbbbbcba', 'abbbbbbbbbbbbba', 'abbbbbcbbbcbbca',
  'accbbbbccbbbcc.', '.cccbbcccccccc.', '..cccccc.cccc..',
];
function puff(n: number): Px { // in the claws, in the gap, sat on, coming apart
  const p = new Px(21, 16), pal = { a: CLOUD[4], b: CLOUD[3], c: CLOUD[2] };
  if (n === 1 || n === 2) lay(p, inked(n === 2 ? PUFF : PUFF.map((s, i) => (i < 8 ? s : s)), pal), 2, n === 2 ? 3 : 2);
  if (n === 3) lay(p, inked([
    'aa.............aa', 'abbaa.......aabba', 'abbbbbaaaaabbbbba', 'bbcbbbbbbbbbbbcbb', 'bbbbbbcbbbcbbbbbb', 'cbbbbbbbbbbbbbbbc', 'cccbbbcccbbbbcccc',
    '.ccccccccccccccc.',
  ], pal), 1, 6);
  if (n > 3) {
    const r = rng(n * 7);
    for (let i = 0; i < [8, 6, 4][n - 4]; i++) p.disc(2 + r() * 17, 12 - (n - 4) * 3 - r() * 6, [2.4, 1.7, 0.9][n - 4], i % 2 ? CLOUD[3] : CLOUD[4]);
    p.outline(line);
  }
  return p;
}
const shooter = (n: number): Px => { // coming down, in the claws, on the bounce, gone with a splash
  const p = new Px(29, 21), s = n === 4
    ? ['....a....', '...aba...', 'aaabbbaaa', '.abbkbkb.', '..abbba..', '.aba.aba.', '.a.....a.']
    : ['....a....', '...aba...', 'aaabbbaaa', '.abkbkba.', '..abbba..', '.aba.aba.', '.a.....a.'];
  if (!n) return p;
  if (n < 5) {
    if (n === 1) for (let i = 0; i < 16; i++) {
      p.set(15 + i * 0.8, 10 - i * 0.62, i < 7 ? STAR[1] : i < 12 ? STAR[2] : SILVER[2]);
      if (i < 12) p.set(14 + i * 0.8, 9 - i * 0.62, STAR[2]).set(16 + i * 0.8, 12 - i * 0.62, i % 2 ? STAR[1] : null);
    }
    lay(p, inked(n === 3 ? s.map((l) => [...l].reverse().join('')) : s, { a: STAR[1], b: STAR[1], k: INK }), 9, 7);
  }
  else {
    const k = n - 5;
    for (const s2 of [-1, 1]) for (let i = 0; i < 4; i++) p.set(14 + s2 * (2 + k * 2 + i), 18 - [2, 4, 3, 1][i] - k, i % 2 ? STAR[1] : '#FFFFFF')
      .set(14 + s2 * (1 + i), 17 - k * 3 + (i >> 1), SILVER[3]);
  }
  return p;
};
/** The basket the child came in: with it, without it, and its brother or sister who stays in. */
const baskets = (r: Dice): Px[] => { const k = who(r, [ROSE[3], ROSE[2], ROSE[1], LILAC[1], LILAC[0]], { s: SKINS[0], c: '#F2A08E', e: '#453A55', a: ROSE[1] });
return [0, 1, 2, 3].map((n) => {
  const p = new Px(25, 28), y = n % 2 ? 1 : 0;
  if (n < 2) lay(p, kid(CHILD, { head: 'tuft', body: 'tee', face: 'laugh', left: 'up', line }), 1, 5 + y);
  lay(p, kid(k, { head: 'buns', body: 'tee', face: n === 3 ? 'laugh' : 'smile', right: n > 1 && y ? 'up' : 'down', line }), 11, 5 + (n < 2 ? 1 - y : y));
  lay(p, inked([
    'wwwwwwwwwwwwwwwwww', 'yxyxyxyxyxyxyxyxyx', 'xyxyxyxyxyxyxyxyxy', '.xyxyxyxyxyxyxyxy.', '.yxyxyxyxyxyxyxyx.', '..wwwwwwwwwwwwww..',
  ], { w: '#D9C296', x: '#E8D9B4', y: '#CBB285' }), 2, 18);
  return p;
}); };

/**
 * The round. `C` is the middle of the bridge. A magpie laid like a brick wakes and leaves; a falling star will not lie
 * still; a piece of cloud gives way, and there it is, in the gap, up to its eyes. So it puts its claws up. They come from
 * both sides and meet on top of it, and the child finds out what else a crab is good for.
 */
function meeting(C: number, r: Dice): Part[] {
  const s = script({
    still: {}, blink: { shut: true }, left: { look: -1 }, right: { look: 1 }, l0: { look: -1, legs: 'a' }, l1: { look: -1, legs: 'b' }, r0: { look: 1, legs: 'a' }, r1: { look: 1, legs: 'b' },
    lift: { left: 'up', right: 'up' }, c0: { look: -1, legs: 'a', left: 'up', right: 'up' }, c1: { look: -1, legs: 'b', left: 'up', right: 'up' }, lay: { look: -1, left: 'fore', legs: 'folded' }, pat: { look: -1, left: 'fore' }, proud: { shut: true, left: 'out', right: 'out' },
    bang: { look: -1, over: BANG }, gaze: withOn({ look: 1 }, (q) => { for (const x of [7, 13]) q.set(x, 14, '#141414'); }), bonk: { shut: true, legs: 'folded', left: 'out', right: 'out' }, shove: { look: -1, left: 'fore', legs: 'a' }, boing0: { legs: 'air', left: 'out', right: 'out' }, boing1: { legs: 'folded', left: 'out', right: 'out' },
    hug0: { look: -1, legs: 'a', left: 'up', right: 'up' }, sink: { left: 'out', right: 'out' }, sunk: { shut: true, left: 'out', right: 'out' }, think0: { over: ['.....', '..a..', '.aaa.', '..a..', '.....'] }, think1: { over: ['a.a.a', '.aaa.', 'aaaaa', '.aaa.', 'a.a.a'] }, idea: { over: BANG },
    hold: { left: 'up', right: 'up' }, holdL: { look: -1, left: 'up', right: 'up' }, holdR: { look: 1, left: 'up', right: 'up' }, holdA: withOn({ left: 'up', right: 'up', legs: 'a' }, (q) => sweat(q, 0)), holdB: withOn({ left: 'up', right: 'up', legs: 'b' }, (q) => sweat(q, 1)), squash: withOn({ shut: true, legs: 'folded', left: 'up', right: 'up' }, (q) => sweat(q, 1)), glad: { shut: true, left: 'up', right: 'up' },
    take: { look: 1, right: 'up', item: FLOWER }, sniff: { shut: true, right: 'up', item: FLOWER }, f0: { look: 1, legs: 'a', right: 'up', item: FLOWER }, f1: { look: 1, legs: 'b', right: 'up', item: FLOWER }, munch0: withOn({ shut: true }, (q) => {
      q.set(9, 18, ROSE[1]).set(11, 18, ROSE[2]).set(10, 17, ROSE[1]);
    }), munch1: withOn({ shut: true, legs: 'folded' }, (q) => { q.set(10, 19, ROSE[2]); }),
  });
  type Name = Parameters<typeof s.put>[0];
  const now = s.now, beatsOf = () => [] as Beat[];
  let x = 34; const foot = (dx: number) => deck(dx);
  const put = (n: Name, ms: number, y = foot(x)) => s.put(n, ms, C + x, y);
  const bird = beatsOf(), star = beatsOf(), fluff = beatsOf(), her = beatsOf(), him = beatsOf(), little = beatsOf(), basket = beatsOf(), love = beatsOf();
  /** A piece, by the middle of its feet or its lower edge. */
  const at = (list: Beat[], [w, h]: [number, number], t: number, dx: number, y: number, n: number) => list.push([t, C + Math.round(dx) - (w >> 1), Math.round(y) - h + 1, n]);
  const B: [number, number] = [19, 11], S: [number, number] = [29, 21], P: [number, number] = [21, 16], M: [number, number] = [W2, H2 - 1];
  const walk = (to: number, ms: number, a: Name, b: Name, along?: (t: number, dx: number, y: number) => void) => {
    while (x !== to) { x += Math.sign(to - x); along?.(now(), x, foot(x)); put(x & 2 ? a : b, ms); }
  };

  /* the two and the child, as they wait: a wave, a sigh */
  const HER = 24, HIM = -17;
  type Hers = 'wait' | 'wave' | 'sigh' | 'look' | 'step0' | 'step1' | 'hug' | 'swing0' | 'swing1' | 'give' | 'joy';
  const HERS: Hers[] = [
    'wait', 'wave', 'sigh', 'look', 'step0', 'step1', 'hug', 'swing0', 'swing1', 'give', 'joy',
  ], herLooks: Record<Hers, Partial<Look>> = {
    wait: { left: 'fore' }, wave: { left: 'up' }, sigh: { left: 'hold', right: 'hold', face: 'smile' }, look: { face: 'left', left: 'reach' },
    step0: { face: 'left', left: 'out' }, step1: { face: 'left', left: 'reach' }, hug: { face: 'laugh', left: 'out', right: 'fore' },
    swing0: { face: 'laugh', left: 'out' }, swing1: { face: 'laugh', left: 'up' }, give: { face: 'left', left: 'fore' },
    joy: { face: 'laugh', left: 'up', right: 'up' },
  };
  const herPx = HERS.flatMap((k) => [girl(herLooks[k], 0), girl(herLooks[k], 1)]);
  type His = 'wait' | 'wave' | 'sigh' | 'step0' | 'step1' | 'hug' | 'swing0' | 'swing1' | 'joy';
  const HISS: His[] = ['wait', 'wave', 'sigh', 'step0', 'step1', 'hug', 'swing0', 'swing1', 'joy'], right = (l: Partial<Look>): Px => flipped(boy(l));
  const hisPx: Record<His, Px> = {
    wait: boy({ right: 'fore' }), wave: boy({ right: 'up', face: 'laugh' }), sigh: boy({ left: 'hip', right: 'hold' }),
    step0: right({ face: 'left', left: 'out' }), step1: right({ face: 'left', left: 'reach' }),
    hug: boy({ face: 'laugh', right: 'out', left: 'fore' }), swing0: boy({ face: 'laugh', right: 'out' }),
    swing1: boy({ face: 'laugh', right: 'up' }), joy: boy({ face: 'laugh', right: 'up', left: 'up' }),
  };
  const she = (t: number, k: Hers, dx = HER, y = deck(dx), wind = 0) => at(her, M, t, dx, y, HERS.indexOf(k) * 2 + wind),
    he = (t: number, k: His, dx = HIM, y = deck(dx)) => at(him, M, t, dx, y, HISS.indexOf(k));
  /** She does this from `a` to `b`, her scarf in the wind. */
  const shows = (a: number, b: number, k: Hers, dx = HER, y = deck(dx)) => { for (let t = a, n = 0; t < b - 60; t += 420, n++) she(t, k, dx, y, n % 2); };

  // ---- a magpie, like a brick
  const hold = (t: number, dx: number, y: number) => at(bird, B, t, dx, y - 7, 1);
  hold(0, x, foot(x)); put('lift', 260); walk(11, 88, 'c0', 'c1', hold); hold(now(), x, foot(x)); put('lift', 200);
  [[9, 40], [6, 42], [3, 48], [0, 53]].forEach(([dx, y], i) => at(bird, B, now() + i * 50, dx, y, 1)); put('lay', 420); at(bird, B, now(), 0, 54, 1);
  for (let i = 0; i < 3; i++) { put('pat', 130); put('lay', 110); } put('still', 220); put('proud', 620);
  const wake = now(); at(bird, B, wake, 0, 54, 2); put('proud', 300);
  for (let i = 0; i <= 22; i++) { const k = i / 22; at(bird, B, now() + i * 75, -k * 6 + k * k * 52, 53 - k * 62, 3 + (i % 3)); } at(bird, B, now() + 23 * 75, 40, 0, 0);
  put('bang', 520); put('left', 380); put('gaze', 420);
  // ---- a star that was passing
  for (let i = 0; i <= 7; i++) at(star, S, now() - 360 + i * 48, x + (7 - i) * 6, foot(x) - 5 - (7 - i) * 4.6, 1);
  at(star, S, now(), x, foot(x) - 2, 2); put('bonk', 520); at(star, S, now(), x + 1, foot(x) - 6, 2); put('lift', 520); put('hug0', 200);
  [[7, 42], [4, 47], [0, 54]].forEach(([dx, y], i) => at(star, S, now() + i * 60, dx, y, 2)); put('shove', 380); put('lay', 260);
  for (let i = 0; i < 3; i++) { // stand on it, will you
    at(star, S, now(), 0, 54 - i, 4); put('shove', 150); at(star, S, now(), 0, 51 - i * 3, 3); put('boing0', 90, foot(x) - 2); put('boing0', 90, foot(x) - 3); at(star, S, now(), 0, 54, 2); put('boing1', 140); }
  for (let i = 0; i <= 13; i++) {
    const k = i / 13;
    at(star, S, now() + i * 62, -k * 16, 50 - Math.sin(k * Math.PI * 0.72) * 34 + k * k * 66, 2 + (i % 2));
  } at(star, S, now() + 14 * 62, -16, 91, 5); at(star, S, now() + 14 * 62 + 130, -16, 91, 6); at(star, S, now() + 14 * 62 + 260, -16, 91, 0);
  put('bang', 460); put('left', 420); put('blink', 140);
  // ---- a piece of the cloud, there is enough of that
  walk(31, 72, 'r0', 'r1'); put('lay', 260); at(fluff, P, now(), x, foot(x) - 5, 1); put('lift', 240);
  walk(11, 74, 'c0', 'c1', (t, dx, y) => at(fluff, P, t, dx, y - 5, 1)); at(fluff, P, now(), 5, 48, 1); at(fluff, P, now() + 70, 0, 54, 2); put('lay', 260); put('pat', 130); put('lay', 110); put('still', 260);
  for (const dx of [10, 9, 8, 7, 6, 5, 4, 3, 2, 1, 0]) { x = dx; put(dx & 2 ? 'l0' : 'l1', 82, dx > 7 ? foot(dx) : 47); }
  put('still', 300, 47); put('proud', 340, 47);
  for (let y = 48; y <= FLOOR; y++) { if (y === 50) at(fluff, P, now(), 0, 55, 3); put(y < 52 ? 'sink' : 'sunk', 130, y); }
  put('sunk', 300, FLOOR); [4, 5, 6, 0].forEach((n, i) => at(fluff, P, now() + i * 150, 0, 54, n)); put('sink', 420, FLOOR);
  const inIt = (n: Name, ms: number) => put(n, ms, FLOOR), sad = now();
  inIt('left', 420); inIt('right', 420); inIt('blink', 140);
  for (let i = 0; i < 3; i++) { inIt('think0', 190); inIt('think1', 190); } inIt('idea', 420);
  // ---- so it puts its claws up
  inIt('hold', 380); inIt('holdL', 320); inIt('holdR', 320);
  const go = now(), each = 95, level = CROWN - 1, onto = (dx: number) => (Math.abs(dx) > GAP ? deck(dx) : level);
  for (let i = 0, dx = HER; dx > 5; dx--, i++) she(go + i * each, i & 2 ? 'step0' : 'step1', dx, onto(dx), (i >> 2) % 2);
  for (let i = 0, dx = HIM - 1; dx < -5; dx++, i++) he(go + 500 + i * each, i & 2 ? 'step0' : 'step1', dx + 1, onto(dx + 1));
  inIt('hold', 900); inIt('holdL', 500); inIt('holdR', 420);
  // the first foot, the second
  const met = Math.max(go + 19 * each, go + 500 + 12 * each); inIt('squash', 180); while (now() < met + 200) { inIt('holdA', 150); inIt('holdB', 150); }
  const hug = met + 40; shows(hug, hug + 2300, 'hug', 5, level); he(hug, 'hug', -5, level);
  [1, 2, 3, 4, 0].forEach((n, i) => at(love, [23, 24], hug + 420 + i * 230, 0, 26, n)); [1, 2, 3, 4, 0].forEach((n, i) => at(love, [23, 24], hug + 1500 + i * 230, 1, 26, n));
  while (now() < hug + 2300) { inIt('holdA', 210); inIt('holdB', 210); if (now() < hug + 900) inIt('glad', 420); }
  // ---- and the child: one, two, three
  const part = now(); for (let i = 0; i < 8; i++) {
    she(part + i * 70, i & 2 ? 'step0' : 'step1', 6 + i, onto(6 + i), 0);
    he(part + i * 70, i & 2 ? 'step0' : 'step1', -6 - i, onto(-6 - i));
  }
  const run = part - 900; at(basket, [25, 28], run, -34, deck(-34) + 1, 2); for (let i = 0; i <= 34; i++) at(little, M, run + i * 52, -34 + i, onto(-34 + i) - ([0, 1, 2, 1][i % 4]), i & 2 ? 1 : 2);
  const there = run + 35 * 52; while (now() < there - 40) { inIt('hold', 110); inIt('holdA', 110); }
  at(little, M, there, 0, level, 5);
  shows(part + 560, part + 700, 'swing0', 13, onto(13)); he(part + 560, 'swing0', -13, onto(-13)); inIt('squash', 200);
  for (let n = 0; n < 4; n++) {
    const t = now(), high = [9, 12, 15, 19][n], air = [440, 500, 560, 640][n];
    she(t, 'swing1', 13, onto(13), n % 2); he(t, 'swing1', -13, onto(-13));
    for (let i = 0; i <= 8; i++) at(little, M, t + (i * air) / 9, 0, level + 2 - Math.sin((i / 8) * Math.PI) * high, 3);
    inIt('hold', 120); inIt(n > 1 ? 'holdA' : 'holdR', air - 240); inIt('hold', 120);
    at(little, M, now(), 0, level + 2, 4); she(now(), 'swing0', 13, onto(13), 1 - (n % 2)); he(now(), 'swing0', -13, onto(-13)); inIt('squash', n === 3 ? 420 : 210);
  }
  at(little, M, now(), 0, level, 6); inIt('holdA', 260); inIt('holdB', 260);
  const off = now(); for (let i = 0; i <= 33; i++) at(little, M, off + i * 50, -i, onto(-i) - ([0, 1, 2, 1][i % 4]), i & 2 ? 1 : 2); at(little, M, off + 34 * 50, -34, deck(-34), 0); at(basket, [25, 28], off + 34 * 50, -34, deck(-34) + 1, 0);
  he(off, 'joy', -13, onto(-13)); inIt('holdL', 460); inIt('hold', 200); inIt('squash', 260); inIt('left', 260); inIt('right', 240);
  // ---- with thanks
  const thanks = now(); shows(off, thanks, 'joy', 13, onto(13)); for (let i = 0; i < 4; i++) he(thanks + i * 90, i & 1 ? 'step0' : 'step1', -14 - i, onto(-14 - i)); he(thanks + 400, 'wave');
  shows(thanks, thanks + 1000, 'give', 13, onto(13)); inIt('right', 420); inIt('take', 520); inIt('sniff', 700);
  [1, 2, 3, 4, 0].forEach((n, i) => at(love, [23, 24], now() - 500 + i * 200, 0, 44, n));
  const back = now(); for (let i = 0; i < 11; i++) she(back + i * 80, i & 2 ? 'step0' : 'step1', 14 + i, deck(14 + i), 0); shows(back + 900, back + 2600, 'wave');
  for (let dx = 1; dx <= 8; dx++) { x = dx; put(dx & 2 ? 'f0' : 'f1', 90, Math.max(foot(dx), FLOOR - Math.max(0, dx - 3) * 2)); }
  walk(26, 84, 'f0', 'f1'); put('take', 260); put('sniff', 380); put('munch0', 170); for (let i = 0; i < 4; i++) { put('munch1', 150); put('munch0', 150); } put('still', 300);
  walk(34, 88, 'r0', 'r1');
  // the next magpie comes down into its claws
  const down = now(); for (let i = 0; i <= 12; i++) {
    const k = i / 12;
    at(bird, B, down - 500 + i * 72, 34 + (1 - k) * 30, foot(34) - 7 - (1 - k) * 46, 6 + (i % 3));
  } at(bird, B, down + 440, 34, foot(34) - 7, 1);
  put('gaze', 420); put('lift', 260);

  const crab = s.part(), dur = crab.dur, end = dur * 1000;
  // what everybody does who is only waiting
  for (let t = 0, n = 0; t < go; t += 460, n++) {
    const calm = t < wake ? 'wave' : t > sad ? 'look' : n % 8 < 3 ? 'wave' : n % 8 < 6 ? 'sigh' : 'wait';
    if (n % 2 === 0 || calm !== 'wait') she(t, calm as Hers, HER, deck(HER), n % 2);
  }
  for (let t = 0, n = 0; t < go; t += 700, n++) he(t, t > sad ? 'step0' : n % 5 < 2 ? 'wave' : n % 5 < 4 ? 'sigh' : 'wait');
  for (let t = thanks + 1200, n = 0; t < end; t += 900, n++) he(t, n % 2 ? 'wait' : 'wave'); for (let t = back + 2600, n = 0; t < end; t += 460, n++) she(t, 'wait', HER, deck(HER), n % 2);
  for (let t = 0, n = 0; t < end; t += 640, n++) at(basket, [25, 28], t + 3, -34, deck(-34) + 1, (t > run && t < off + 1700 ? 2 : 0) + (n % 2));
  const cut0 = (l: Beat[]) => inOrder(l.filter((b) => b[0] < end));
  for (const [l, dx, y] of [[star, -16, 91], [fluff, 0, 54], [little, -34, deck(-34)], [love, 0, 26]] as const) at(l, [20, 20], 0, dx, y, 0);
  return [
    act(baskets(r), cut0(basket), dur), act(HISS.map((k) => hisPx[k]), cut0(him), dur), act(herPx, cut0(her), dur),
    act([new Px(W2, H2), child('run1'), child('run0'), child('leap'), child('land'), child('stand'), child('wave')], cut0(little), dur),
    act([new Px(19, 11), bigBrick('side'), bigBrick('up'), ...[0, 1, 2].map((n) => flying(n)), ...[0, 1, 2].map((n) => flying(n, true))], cut0(bird), dur),
    act([0, 1, 2, 3, 4, 5, 6].map(shooter), cut0(star), dur),
    crab, act([new Px(21, 16), ...[1, 2, 3, 4, 5, 6].map(puff)], cut0(fluff), dur), act(hearts(), cut0(love), dur),
  ];
}
/** The one in its claws, on the size of a bird on the wing. */
const bigBrick = (k: Brick): Px => { const p = new Px(19, 11); lay(p, brick(k, true), 0, 1); return p; };

/* ------------------------------------------------------- on the cloud around it */
interface Layers { back: Px; mid: Px; front: Px; near: Px }
interface Scene { l: Layers; parts: Part[]; r: Dice; pools: [number, number][] }
const COATS: Outfit[] = [
  [ROSE[2], ROSE[1], PEARL[2], LILAC[1], LILAC[0]], [SILVER[1], SILVER[0], ROSE[2], LILAC[2], LILAC[1]], [LILAC[2], LILAC[1], ROSE[3], SILVER[1], SILVER[0]], [STAR[1], STAR[0], ROSE[1], WOOD[2], WOOD[1]],
  [PEARL[1], PEARL[0], ROSE[1], ROSE[2], ROSE[1]], [ROSE[3], ROSE[2], LILAC[1], SILVER[1], SILVER[0]], [LILAC[1], LILAC[0], STAR[1], PEARL[0], '#AEB4D4'],
];
const wear = (r: Dice, more: Partial<Who> = {}): Who => who(r, pick(r, COATS), { a: ROSE[1], ...more });
const flip2 = (p: Px, f: boolean) => (f ? flipped(p) : p);
const moves = (s: Scene, type: 'bob' | 'hop' | 'sway' | 'pace', px: Px, x: number, y: number, dur: number, amp?: number): void => {
  s.parts.push({ type, px, x: Math.round(x), y: Math.round(y), dur: T(dur + s.r() * dur * 0.4), delay: T(-s.r() * 4), ...(amp ? { amp } : {}) });
};
/** Something for a hand or a table, with its line. */
const thing = (on: Px, rows: string[], pal: Pal, x: number, y: number): void => lay(on, inked(rows, pal), x - 1, y - 1);
/** Any two people, of any age, who belong together. */
const PAIRS = ['bun', 'bare', 'cap', 'buns', 'flower', 'scholar', 'tie', 'knit'] as const;
function pairOf(r: Dice, old = r() < 0.3): [Who, Who, (typeof PAIRS)[number], (typeof PAIRS)[number]] {
  const [a, b] = shuffled(r, old ? (['bun', 'bare', 'cap', 'bun', 'knit'] as const) : PAIRS), hair = old ? { e: GREY } : {}; return [wear(r, hair), wear(r, hair), a, b];
}

/** The loom: what comes off it goes up as the clouds of the dawn, 62 wide. */
function loom(s: Scene, x0: number, flip: boolean): void {
  const { l, r } = s, W = 62, own = new Px(W, 84), sky = new Px(W, 84), y = 80;
  const dawn = [ROSE[1], ROSE[2], ROSE[3], '#FBDCCB', STAR[2], '#FBDCCB', ROSE[3], ROSE[2]];
  for (let i = 0; i < 60; i++) {
    const cx = 45 + i * 0.17 + Math.sin(i * 0.17) * 3, cy = y - 24 - i * 0.78, h = 4 + i * 0.05;
    for (let k = 0; k < 8; k++) sky.rect(cx + (k - 4) * (h / 4), cy + Math.sin(i * 0.3 + k * 0.5) * 0.8, 2, 2, dawn[k]);
  }
  for (const [cx, cy, rx, ry] of [
    [46, 22, 10, 6], [56, 16, 8, 6], [38, 15, 8, 5], [48, 11, 9, 6],
  ] as const) lobe(sky, cx, cy, rx * (0.9 + r() * 0.2), ry, [ROSE[2], ROSE[3], ROSE[4], '#FFFFFF'], rx > 8 ? 1 : 0);
  // the weaver on a bench, the warp rising from her lap to the far beam, two combs on cords from a bow overhead
  const warp = (i: number) => y - 11 - Math.round(i * 0.42);
  own.rect(20, y - 34, 2, 35, WOOD[2])
    .vline(22, y - 34, 35, WOOD[1]).rect(43, y - 25, 2, 26, WOOD[2]).vline(45, y - 25, 26, WOOD[1]).rect(18, y - 4, 29, 2, WOOD[2])
    .hline(18, y - 2, 29, WOOD[1]).rect(17, y - 36, 19, 2, WOOD[3]).hline(17, y - 34, 19, WOOD[1]);
  own.rect(2, y - 7, 10, 2, WOOD[3]).rect(3, y - 5, 2, 6, WOOD[1]).rect(9, y - 5, 2, 6, WOOD[1]).outline(line);
  const web = new Px(W, 84); for (let i = 0; i < 31; i++) for (let k = 0; k < 5; k++) web.set(14 + i, warp(i) + k, k === 4
    ? ROSE[1]
    : i < 10 ? (k % 2 ? ROSE[2] : ROSE[3]) : (i + k) % 2 ? '#FFFFFF' : ROSE[3]);
  web.outline(line); lay(own, web, 0, 0);
  for (const X of [27, 32]) own.vline(X, y - 33, 12, SILVER[1]).rect(X - 1, warp(X - 14) - 4, 3, 11, WOOD[3]).vline(X + 1, warp(X - 14) - 4, 11, WOOD[1]);
  own.disc(45, warp(31) + 3, 3.6, ROSE[2]).disc(45, warp(31) + 3, 1.6, ROSE[1]);
  lay(own, person(who(r, pick(r, COATS), { e: GREY, a: ROSE[1] }), { head: 'bun', body: 'sit', face: 'smile', left: 'back', right: 'fore', line }), 0, y - 21);
  lay(l.back, flip2(sky, flip), x0, top - y); lay(l.front, flip2(own, flip), x0, top - y);
  const sh = inked(['.aaaa.', 'aabbaa', '.aaaa.'], { a: WOOD[3], b: ROSE[1] }); s.parts.push({ type: 'pace', px: sh, x: x0 + (flip ? W - 31 : 23), y: top - 19, dur: 1.6, delay: T(-r()) });
}

/** The ox, dressed up for the occasion, somebody's child asleep or piping on its back, 44 wide. */
function ox(s: Scene, x0: number, flip: boolean): void {
  const { l, r } = s, p = new Px(44, 44), C0 = HIDE, f = 42;
  p.ellipse(27, f - 13, 13.5, 7.5, (_, y) => (y < f - 17 ? C0[2] : y > f - 9 ? C0[0] : C0[1])).ellipse(18, f - 15, 6, 6.5, C0[2]);
  for (const [x, c] of [[17, 1], [22, 0], [33, 0], [37, 1]] as const) p.rect(x, f - 8, 3, 8, C0[c]).rect(x, f - 1, 3, 2, C0[0]);
  p.outline(line);
  const h = new Px(24, 24).ellipse(11, 11, 6.5, 5.5, C0[2]).ellipse(8.5, 15, 5, 3.6, C0[3]).set(6, 15, C0[0]).set(10, 15, C0[0]).rect(17, 9, 4, 2, C0[1]).rect(1, 9, 4, 2, C0[1]);
  h.sprite(['.y.......y.', 'yy.......yy', 'yy.......yy', '.yyy...yyy.'], { y: STAR[2] }, 5, 2).outline(line);
  for (const x of [5, 11]) h.sprite(['.kkkk.', 'kwwwwk', 'kwKKwk', 'kwwwwk', '.kkkk.'], { k: LILAC[0], w: '#FFFFFF', K: INK }, x, 8); // its reading glasses
  lay(p, h, 2, f - 31);
  for (let i = 0; i < 9; i++) {
    const a = 0.3 + i * 0.33, X = 16 + Math.cos(a) * 7.5, Y = f - 14 + Math.sin(a) * 5;
    p.sprite(['.a.', 'aba', '.a.'], { a: i % 2 ? ROSE[1] : PEARL[2], b: STAR[0] }, Math.round(X) - 1, Math.round(Y) - 1);
  }
  lay(l.front, flip2(p, flip), x0, top - f);
  const tail = inked(['aa...', '.aa..', '..a..', '..a..', '..bb.', '..bbb'], { a: C0[1], b: C0[0] }); moves(s, 'sway', flip2(tail, flip), flip ? x0 - 2 : x0 + 38, top - 19, 2.4, 2);
  const k = kid(wear(r), {
    head: pick(r, ['tuft', 'buns', 'tails'] as const), body: 'tee', face: 'laugh', left: 'fore', right: 'fore', line,
    over: (q) => q.hline(3, 9, 9, WOOD[1]).hline(3, 8, 9, WOOD[3]),
  }); moves(s, 'bob', flip2(k, flip), flip ? x0 + 5 : x0 + 25, top - 32, 2.2);
}

/** Magpies with a shift to start: 50 wide. The last one has brought a brick, a plank, or the wrong bridge. */
function shift(s: Scene, x0: number, flip: boolean): void {
  const { l, r } = s, hats = shuffled(r, [ROSE, STAR, LILAC, SILVER, ROSE]);
  for (let i = 0; i < 4; i++) {
    const p = new Px(20, 24); lay(p, standing(hats[i], true), 4, 10);
    if (i === 0) {
      p.rect(1, 8, 12, 8, SILVER[2]).rect(2, 9, 10, 6, BLUE[0]);
      for (let k = 0; k < 9; k++) p.set(2 + k + 1, 14 - Math.round(3.6 * Math.sin((k / 8) * Math.PI)), '#FFFFFF');
      p.hline(0, 8, 2, SILVER[4]).hline(0, 15, 2, SILVER[4]);
    } // the plan
    if (i === 3) thing(p, ['aaaaaaaaaaaaaaa', 'bbbbbbbbbbbbbbb'], { a: WOOD[3], b: WOOD[2] }, 2, 6);
    if (i === 2) thing(p, ['aaaaaa', 'abbbba', 'aaaaaa'], { a: ROSE[2], b: ROSE[1] }, 6, 6);
    moves(s, i % 2 ? 'hop' : 'bob', flip2(p, flip), flip ? x0 + 30 - i * 11 : x0 + i * 11, top - 21, 1.8 + r());
  }
  const X = flip ? x0 + 47 : x0 + 1; l.mid.vline(X, top - 27, 28, WOOD[2])
    .rect(X - 6, top - 33, 13, 8, PEARL[2]); for (let k = 0; k < 9; k++) l.front.set(X - 4 + k, top - 27 - Math.round(3 * Math.sin((k / 8) * Math.PI)), k > 2 && k < 6 ? ROSE[1] : BLUE[0]); // this way
}

/** Who threads it first by the light of half a moon: 46 wide. */
function needles(s: Scene, x0: number): void {
  const { l, r } = s, y = top;
  l.mid.rect(x0 + 13, y - 9, 20, 2, WOOD[3]).hline(x0 + 13, y - 8, 20, WOOD[2]).rect(x0 + 15, y - 7, 2, 8, WOOD[1]).rect(x0 + 29, y - 7, 2, 8, WOOD[1]).hline(x0 + 15, y - 4, 16, WOOD[2]);
  thing(l.front, ['wwwwwwwww', '.sssasss.', '.wwwwwww.', '..ppppp..'], { w: PEARL[2], s: SILVER[1], a: '#FFFFFF', p: SILVER[0] }, x0 + 18, y - 13); // a needle that floats on the water
  thing(l.front, ['aa', 'bb', 'aa'], { a: WOOD[3], b: ROSE[1] }, x0 + 14, y - 12); thing(l.front, ['aa', 'bb', 'aa'], { a: WOOD[3], b: LILAC[0] }, x0 + 30, y - 12);
  for (const i of [0, 1]) {
    const p = person(wear(r), {
      head: pick(r, ['flower', 'buns', 'tall', 'bun'] as const), body: pick(r, ['skirt', 'robe'] as const), face: i ? 'smile' : 'up', left: 'hold',
      right: 'up', beside: 4, line,
      over: (q) => {
        q.vline(13, 1, 5, SILVER[0]).set(13, 1, '#FFFFFF');
        [[12, 7], [11, 8], [11, 9], [10, 10], [11, 11], [12, 12], [13, 13], [13, 14], [12, 15]].forEach(([a, b]) => q.set(a, b, i ? LILAC[0] : ROSE[1]));
      },
    });
    if (r() < 0.5 && !i) moves(s, 'bob', p, x0 - 1, y - 16, 2.6); else lay(l.front, flip2(p, i > 0), x0 + (i ? 28 : -1), y - 16);
  }
}

/** Fried twists, melons cut into flowers, and one hand too many: 42 wide. */
function sweets(s: Scene, x0: number): void {
  const { l, r } = s, y = top - 11;
  l.mid.rect(x0 + 2, y, 36, 3, ROSE[3])
    .hline(x0 + 2, y, 36, ROSE[4]).rect(x0 + 4, y + 3, 2, 9, WOOD[1]).rect(x0 + 34, y + 3, 2, 9, WOOD[1]); for (let i = 0; i < 36; i++) l.mid.set(x0 + 2 + i, y + 3 + [0, 1, 1, 0][i % 4], ROSE[2]);
  const list = shuffled(r, [0, 1, 2]);
  list.forEach((k, i) => { const x = x0 + 3 + i * 12;
    if (k === 0) { thing(l.front, ['...tT...', '..tTtT..', '.TtTtTt.', 'tTtTtTtT', 'wwwwwwww', '.wwwwww.'], { t: '#F0CF9C', T: '#D9AB70', w: PEARL[2] }, x, y - 6); }
    else if (k === 1) thing(l.front, [
      '..g..g...', '.gGggGg..', 'gGrrrrGg.', 'GrRrrRrG.', 'GrrwwrrG.', '.GrrrrG..', '..GGGG...',
    ], { g: '#A8CDB4', G: '#83B296', r: ROSE[2], R: ROSE[1], w: STAR[1] }, x, y - 7);
    else thing(l.front, [
      '.r.p.r.', 'rRrPrRr', '.rgprg.', '..ggg..', '..sss..', '.sssss.', '.sSSSs.', '..sss..',
    ], { r: ROSE[3], R: ROSE[1], p: LILAC[2], P: LILAC[0], g: '#8FB59A', s: SILVER[2], S: SILVER[0] }, x + 1, y - 8); });
  const k = kid(wear(r), { head: pick(r, ['bare', 'tuft', 'cap'] as const), body: 'tee', face: 'up', left: 'up', right: 'down', line }); moves(s, 'hop', k, x0 + 30, top - 13, 3);
}

/** A star of paper on a pole, its light a soft round: 16 wide. */
function lantern(s: Scene, x0: number, tall = 40): void {
  const { l, r } = s, cx = x0 + 8; l.mid.vline(cx + 5, top - tall, tall + 1, WOOD[2]).hline(cx - 1, top - tall, 7, WOOD[2]);
  l.back.disc(cx + 0.5, top - tall + 12.5, 11, `${STAR[1]}40`).disc(cx + 0.5, top - tall + 12.5, 8, `${STAR[1]}50`);
  const c = pick(r, [ROSE, LILAC, SILVER]);
  moves(s, 'sway', inked([
    '......s......', '......a......', '.....aBa.....', '.....aBa.....', 'aaaaaabaaaaaa', '.aBBbbybbBBa.', '...aabyyba...', '...abbbbba...',
    '..aBba.abBa..', '..aaa...aaa..', '......t......', '.....ttt.....', '......t......', '......t......',
  ], { s: WOOD[1], a: c[2] ?? c[1], b: c[3] ?? c[2], B: c[4] ?? PEARL[2], y: STAR[2], t: ROSE[1] }), cx - 7, top - tall + 1, 2.8, 1);
}

/** Two on a swing that is the moon: 42 wide. Its ropes go up into a small cloud. */
function swing(s: Scene, x0: number, flip: boolean): void {
  const { l, r } = s, p = new Px(42, 74), cx = 21, cy = 48; const [a, b, h1, h2] = pairOf(r);
  p.vline(2, 6, 36, SILVER[0]).vline(39, 6, 36, SILVER[0]);
  const moon = new Px(42, 74); for (let y = 0; y < 74; y++) for (let x = 0; x < 42; x++) {
    const d = Math.hypot(x + 0.5 - cx, y + 0.5 - cy), e = Math.hypot(x + 0.5 - cx, y + 0.5 - cy + 9);
    if (d < 19.5 && e > 18.6) moon.set(x, y, d > 17.6 ? STAR[0] : e < 20 ? '#FFFFFF' : (x * 7 + y * 5) % 23 < 2 ? STAR[1] : STAR[2]);
  }
  moon.outline(line); lay(p, moon, 0, 0);
  lay(p, person(a, {
    head: h1, body: 'sit', face: 'laugh', left: 'back', right: 'back', line,
  }), 7, 41); lay(p, person(b, { head: h2, body: 'sit', face: 'smile', left: 'back', right: 'back', line }), 18, 41);
  p.sprite(['.aa.aa.', 'aaaaaaa', 'aaaaaaa', '.aaaaa.', '..aaa..', '...a...'], { a: ROSE[2] }, 17, 32);
  s.parts.push({ type: 'sway', px: flip2(p, flip), x: x0, y: 6, amp: 2, dur: T(4 + r()), delay: T(-r() * 4) });
  const c = new Px(px0(l).w, SKY_H); puffs(c, r, x0 + 21, 17, 46, 13); lay(l.near, c, 0, 0);
}
const px0 = (l: Layers): Px => l.back;

/** The post goes by wing: 34 wide. */
function post(s: Scene, x0: number, flip: boolean): void {
  const { l, r } = s, x = flip ? x0 + 19 : x0 + 2;
  l.mid.rect(x, top - 20, 12, 21, ROSE[2])
    .rect(x, top - 20, 2, 21, ROSE[3]).rect(x + 10, top - 20, 2, 21, ROSE[1]).hline(x - 1, top - 21, 14, ROSE[1]).hline(x, top - 22, 12, ROSE[2])
    .hline(x + 2, top - 23, 8, ROSE[2]);
  l.front.rect(x + 3, top - 17, 6, 2, '#8C3554').rect(x + 3, top - 11, 6, 6, PEARL[2]).sprite(['a.a', 'aaa', '.a.'], { a: ROSE[1] }, x + 5, top - 10);
  const p = person(wear(r), {
    head: pick(r, ['knit', 'bare', 'bun', 'cap', 'scarf'] as const), body: pick(r, ['shirt', 'dress', 'jacket'] as const), face: 'laugh',
    left: 'reach', right: 'hold', line, over: (q) => q.sprite(['wwwww', 'wrwrw', 'wwrww'], { w: '#FFFFFF', r: ROSE[1] }, 7, 11),
  });
  moves(s, 'bob', flip2(p, flip), flip ? x0 + 2 : x0 + 17, top - 16, 2.4);
  const fly = inked([
    'uu...........uu', 'uuu.........uuu', '.uuuwwwwwwwuuu.', '..uuWwwwwwWuu..', '...uwWwwwWwu...', '....wwWrWww....', '....wwrrrww....',
    '....wwwrwww....', '....wwwwwww....',
  ], { w: '#FFFFFF', u: SILVER[2], W: LILAC[1], r: ROSE[1] });
  for (let i = 0; i < 3; i++) s.parts.push({
    type: 'puff', px: fly, x: x + (i - 1) * 3, y: top - 28 + i, rise: 38 + i * 5, drift: (flip ? -1 : 1) * (8 + i * 6), dur: T(8 + r() * 2),
    delay: T(-i * 3), at: 0.25 + i * 0.3,
  });
}

/** To find each other, one looks up and one points: 36 wide. */
function scope(s: Scene, x0: number, flip: boolean): void {
  const { l, r } = s, p = new Px(40, 44), y = 42;
  p.line(24, y - 19, 18, y, WOOD[1]).line(24, y - 19, 30, y, WOOD[1]).line(24, y - 19, 24, y - 2, WOOD[2]);
  for (let i = 0; i < 22; i++) {
    const x = 15 + i, Y = y - 15 - Math.round(i * 0.72);
    p.vline(x, Y - (i > 13 ? 1 : 0), i > 13 ? 6 : 4, i % 9 === 4 || i === 14 ? STAR[0] : LILAC[1]).set(x, Y - (i > 13 ? 1 : 0), i % 9 === 4 ? STAR[1] : LILAC[2]);
  }
  p.vline(37, y - 33, 7, SILVER[3]).outline(line);
  lay(p, person(wear(r), { head: pick(r, ['scholar', 'cap', 'bun', 'bare'] as const), body: pick(r, ['shirt', 'robe'] as const), face: 'up', left: 'hip', right: 'fore', line }), 1, y - 16);
  lay(l.front, flip2(p, flip), x0, top - y);
  const k = kid(wear(r), {
    head: pick(r, ['buns', 'tuft', 'tails', 'knit'] as const), body: 'dress', face: 'up', right: 'up', line,
  }); moves(s, 'hop', flip2(k, flip), flip ? x0 - 3 : x0 + 30, top - 13, 2.8);
}

/** Two who have sat like that for fifty years: 36 wide, on a cloud of their own. */
function fifty(s: Scene, x0: number, high: number, flip: boolean): void {
  const { r } = s, p = new Px(38, 57), [a, b, h1, h2] = pairOf(r, true), tones = [CLOUD[0], CLOUD[1], CLOUD[3], CLOUD[4]];
  for (const [cx, cy, rx, ry] of [
    [7, 46, 7, 5], [31, 46, 7, 5], [14, 49, 9, 6], [25, 49.5, 9, 6], [19, 45, 11, 6], [10, 43, 6, 4], [28, 43, 6, 4],
  ] as const) lobe(p, cx + r() * 2 - 1, cy, rx, ry, tones, rx === 11 ? 1 : 0);
  lay(p, person(a, {
    head: h1, body: 'sit', face: 'smile', left: 'back', right: 'fore', line,
  }), 6, 25); lay(p, person(b, { head: h2, body: 'sit', face: 'laugh', left: 'back', right: 'back', line }), 15, 25);
  p.vline(19, 8, 27, WOOD[1]);
  const u = new Px(38, 16), hue = pick(r, [ROSE, LILAC, SILVER]); for (let x = -15; x <= 15; x++) { const t = Math.round(11 * Math.sqrt(1 - (x / 15.6) ** 2)), low = 12 - Math.abs(((x + 15) % 6) - 3 ? 0 : 1); for (let y = 12 - t; y <= low; y++) u.set(19 + x, y + 1, y === 12 - t ? hue[3] ?? PEARL[2] : Math.abs(x) % 10 < 5 ? hue[2] ?? hue[1] : hue[1]); } u.vline(19, 0, 3, WOOD[1]).outline(line); lay(p, u, 0, 4);
  moves(s, 'bob', flip2(p, flip), x0, top - 55 - high, 5);
}

/** Star fishers: a net, a jar that is nearly full, 44 wide. */
function fishers(s: Scene, x0: number, flip: boolean): void {
  const { l, r } = s, p = new Px(46, 44), y = 42;
  p.line(13, y - 9, 28, y - 30, WOOD[1]).ellipse(32, y - 32, 5.5, 5, (x, Y) => ((x + Y) % 2 ? SILVER[3] : SILVER[1])).outline(line);
  lay(p, inked(['...a...', '..aba..', 'aabbbaa', '.abkbk.', '..bbb..', '.aa.aa.'], { a: STAR[1], b: STAR[2], k: INK }), 28, y - 38);
  lay(p, kid(wear(r), { head: pick(r, ['cap', 'tuft', 'bare'] as const), body: 'tee', face: 'laugh', left: 'fore', right: 'up', line }), 3, y - 13);
  lay(l.front, flip2(p, flip), x0, top - y);
  const jar = inked([
    '..www..', '.sssss.', 's.y...s', 'sy.Yy.s', 's.yY.ys', 'syYyYys', 'syyYyys', '.sssss.',
  ], { w: WOOD[2], s: SILVER[1], y: STAR[1], Y: STAR[2] }), X = flip ? x0 + 14 : x0 + 21; for (let j = 2; j < 8; j++) l.mid.hline(X + 1, top - 9 + j, 7, SILVER[4]); lay(l.front, jar, X, top - 8);
  l.back.disc(X + 4.5, top - 3.5, 8, `${STAR[1]}55`);
  const k = kid(wear(r), {
    head: pick(r, ['buns', 'tails', 'knit'] as const), body: 'dress', face: 'up', left: 'hold', right: 'wave', line,
  }); moves(s, 'bob', flip2(k, flip), flip ? x0 + 1 : x0 + 31, top - 13, 2.4);
}

/** The ferry over a side arm of the river, a rabbit at the oar: 62 wide. */
function ferry(s: Scene, x0: number, flip: boolean): void {
  const { r } = s, p = new Px(56, 40), y = 34, [a, b, h1, h2] = pairOf(r); s.pools.push([x0 + 1, x0 + 61]);
  lay(p, person(a, {
    head: h1, body: 'sit', face: 'smile', left: 'back', right: 'hold', line,
  }), 11, y - 21); lay(p, person(b, { head: h2, body: 'shirt', face: 'laugh', left: 'back', right: 'wave', line }), 24, y - 20);
  const hull = new Px(56, 40); for (let x = 0; x < 50; x++) {
    const t = (x - 24.5) / 25, d = Math.round(7 * (1 - t * t) ** 0.6), rim = y - 8 - Math.round(5 * Math.abs(t) ** 3);
    for (let k = 0; k <= d + (y - 8 - rim); k++) hull.set(3 + x, rim + k, k === 0 ? WOOD[3] : k < 3 ? WOOD[2] : x % 9 === 0 ? WOOD[1] : k > d ? WOOD[1] : WOOD[2]);
  } hull.outline(line); lay(p, hull, 0, 0);
  p.line(50, y - 22, 41, y + 4, WOOD[1]); thing(p, [
    '..e..e..', '..e..e..', '..eieie.', '..wwwww.', '.wwkwkww', '.wwwpwww', '..wwwww.', '.rrrrrrr', '.wwwwwww', '.wwwwwww', '.wwwwwww',
  ], { e: PEARL[2], i: ROSE[3], w: PEARL[2], k: INK, p: ROSE[1], r: ROSE[1] }, 39, y - 21);
  p.vline(4, y - 24, 12, WOOD[1]); lay(p, inked(['.ttt.', 'tyyyt', 'tyYyt', '.ttt.', '..r..'], { t: ROSE[2], y: STAR[1], Y: STAR[2], r: ROSE[1] }), 1, y - 26);
  s.parts.push({ type: 'pace', px: flip2(p, flip), x: x0 + 3, y: 90 - y, dur: T(5 + r() * 2), delay: T(-r() * 4) });
}

/** Two tins and a string, for those who live on different clouds: 52 wide. */
function tins(s: Scene, x0: number): void {
  const { l, r } = s; for (let i = 0; i <= 28; i++) l.near.set(x0 + 12 + i, top - 10 + Math.round(3 * Math.sin((i / 28) * Math.PI)), ROSE[1]);
  const tin = (q: Px) => q.rect(11, 6, 3, 4, SILVER[1]).vline(11, 6, 4, SILVER[3]), age = r() < 0.5;
  for (const i of [0, 1]) {
    const p = age && i
      ? kid(wear(r), { head: pick(r, SMALL), body: 'dress', face: 'laugh', right: 'up', beside: 2, line, over: tin })
      : person(wear(r, age ? { e: GREY } : {}), {
        head: age ? 'bun' : pick(r, ['bare', 'knit', 'cap', 'bun'] as const), body: pick(r, ['shirt', 'dress', 'jacket'] as const),
        face: i ? 'smile' : 'laugh', right: 'up', beside: 1, line, over: tin,
      });
    moves(s, 'bob', flip2(p, i > 0), i ? x0 + 51 - p.w : x0, top - (age && i ? 13 : 16), 2.6);
  }
  moves(s, 'pace', one(['a.a', 'aaa', '.a.'], { a: ROSE[1] }), x0 + 24, top - 13, 3);
}
const SMALL = ['buns', 'tuft', 'tails', 'bare', 'cap'] as const;

/** Asleep on a skein of silk, 20 wide. */
function cat({ l, parts, r }: Scene, x0: number, flip: boolean): void {
  const [a, b] = pick(r, [[PEARL[2], PEARL[0]], [STAR[1], STAR[0]], [LILAC[2], LILAC[1]]]);
  lay(l.front, flip2(inked([
    '...aa..aa.......', '...aaaaaa.aaaa..', '...akaaka.aaaaa.', '...aapaaaaaaaaaa', '....aaaabbaabbaa', 'rRraaaaaaaaaaab.', 'RrRrRraaaaabbb..',
    'rRrRrRrRrRrRrRr.', '.rRrRrRrRrRrRr..',
  ], { a, b, k: INK, p: ROSE[1], r: ROSE[2], R: ROSE[3] }), flip), x0 + 1, top - 9);
  parts.push({ type: 'puff', px: one(['aaa', '..a', '.a.', 'aaa'], { a: LILAC[1] }), x: x0 + (flip ? 12 : 6), y: top - 14, rise: 12, drift: 5, dur: 4, delay: T(-r() * 4), at: 0.4 });
}
/** Stars that have taken root, 16 wide. */
function flowers({ l, parts, r }: Scene, x0: number): void {
  for (const [i, dx] of [3, 8, 13].entries()) {
    const h = 7 + Math.floor(r() * 9), lean = Math.floor(r() * 3) - 1;
    l.front.line(x0 + dx, top, x0 + dx + lean, top - h, '#9CC3AA').set(x0 + dx + 1, top - 3, '#B9D8C2').set(x0 + dx - 1, top - 5, '#B9D8C2');
    const p = inked(['..a..', '.aba.', 'abbba', '.aba.', '.a.a.'], { a: i % 2 ? ROSE[2] : STAR[1], b: i % 2 ? ROSE[4] : STAR[2] });
    parts.push({ type: 'sway', px: p, x: x0 + dx + lean - 3, y: top - h - 5, amp: 1, dur: T(2.6 + r() * 1.6), delay: T(-r() * 3) });
  }
}
/** Stars on threads out of a small cloud, for the air over what is low. */
function mobile(s: Scene, cx: number, y: number, wd: number): void {
  const { l, r } = s, c = new Px(l.back.w, SKY_H); puffs(c, r, cx, y, wd, 12); lay(l.near, c, 0, 0);
  const n = Math.max(2, Math.round(wd / 12)); for (let i = 0; i < n; i++) {
    const long = 5 + Math.floor(r() * 15), p = new Px(9, long + 8), k = pick(r, [0, 0, 1, 2]);
    p.vline(4, 0, long, SILVER[1]);
    lay(p, k === 1
      ? inked(['.aa.', 'ab..', 'ab..', '.aa.'], { a: STAR[1], b: STAR[2] })
      : k === 2 ? inked(['a.a', 'aaa', '.a.'], { a: ROSE[2] }) : inked(['..a..', '.aba.', 'abbba', '.aba.', '.a.a.'], { a: STAR[1], b: STAR[2] }), k === 2 ? 2 : k === 1 ? 1 : 1, long);
    moves(s, 'sway', p, cx - wd / 2 + 4 + ((i + 0.5) * (wd - 8)) / n - 4, y - 1, 3, 1);
  }
}

type Act = 'loom' | 'ox' | 'shift' | 'needles' | 'sweets' | 'lantern' | 'swing' | 'post' | 'scope' | 'fifty' | 'fishers' | 'ferry' | 'tins' | 'cat' | 'flowers';
/** How much of the cloud each takes. */
const ROOM: Record<Act, number> = {
  loom: 63, ox: 47, shift: 52, needles: 47, sweets: 44, lantern: 17, swing: 43, post: 36, scope: 44, fifty: 37, fishers: 46, ferry: 63, tins: 52,
  cat: 20, flowers: 17,
};
const SHOW: Act[] = ['loom', 'swing', 'ferry', 'ox'], OTHERS: Act[] = ['needles', 'fishers', 'post', 'shift', 'fifty', 'sweets', 'scope', 'tins'];
/** What fills a long bank, again and again. */
const FILL: Act[] = ['flowers', 'needles', 'swing', 'cat', 'post', 'fishers', 'lantern', 'fifty', 'ox', 'sweets', 'ferry', 'scope', 'flowers', 'shift', 'loom', 'tins', 'lantern'];
const LOW: Act[] = ['ox', 'shift', 'needles', 'sweets', 'tins', 'cat', 'flowers', 'ferry'];

function qixiStrip(w: number, seed: number): Strip {
  const r = rng(seed), C = clampI(w * (0.24 + r() * 0.52), HALF + 2, w - HALF - 3), layer = () => new Px(w, SKY_H), px = layer(), falls: Part[] = [];
  const s: Scene = { l: { back: layer(), mid: layer(), front: layer(), near: layer() }, parts: [], r, pools: [] }, { l } = s;
  // ---- who is where, in a different order each time
  const sides = [{ a: 1, b: C - HALF + 5, acts: [] as Act[] }, { a: C + HALF - 4, b: w - 1, acts: [] as Act[] }];
  const free = (k: (typeof sides)[number]) => k.b - k.a - k.acts.reduce((n, a) => n + ROOM[a], 0);
  const settle = (what: Act): boolean => { const [side] = sides.filter((k) => free(k) >= ROOM[what]).sort((p, q) => free(q) - free(p)); side?.acts.push(what); return side !== undefined; };
  const show = shuffled(r, SHOW); [...show.slice(0, 2), ...shuffled(r, [...show.slice(2), ...OTHERS]), 'lantern' as Act, 'cat' as Act].forEach(settle);
  while (shuffled(r, FILL).filter(settle).length > 0);
  for (const { a, b, acts } of sides) {
    const near = (o: Act[]) => o.reduce((n, k, i) => n + (k === o[i + 1] ? 5 : 0) + (k === o[i + 2] ? 3 : 0) + (k === o[i + 3] || k === o[i + 4] ? 1 : 0)
      + (['loom', 'swing', 'fifty'].includes(k) && ['loom', 'swing', 'fifty'].includes(o[i + 1]) ? 1 : 0), 0);
    const order = Array.from({ length: 40 }, () => shuffled(r, acts)).sort((p, q) => near(p) - near(q))[0], xs = spread(r, order.map((k) => ROOM[k]), a, b, 0.3);
    let run: [number, number] | null = null; const runs: [number, number][] = [];
    order.forEach((what, i) => {
      const x = xs[i], flip = r() < 0.5;
      if (LOW.includes(what)) { if (run && x - run[1] < 12) run[1] = x + ROOM[what]; else runs.push((run = [x, x + ROOM[what]])); } else run = null;
      if (what === 'loom') loom(s, x, flip); else if (what === 'ox') ox(s, x + 2, flip); else if (what === 'shift') shift(s, x + 1, flip); else if (what === 'needles') needles(s, x + 1); else if (what === 'sweets') sweets(s, x);
      else if (what === 'lantern') lantern(s, x, 36 + Math.floor(r() * 14)); else if (what === 'swing') swing(s, x, flip); else if (what === 'post') post(s, x, flip); else if (what === 'scope') scope(s, x + (flip ? 4 : 0), flip);
      else if (what === 'fifty') fifty(s, x, 4 + Math.floor(r() * 16), flip); else if (what === 'fishers') fishers(s, x, flip); else if (what === 'ferry') ferry(s, x, flip); else if (what === 'tins') tins(s, x); else if (what === 'cat') cat(s, x, flip); else flowers(s, x);
    });
    // stars on threads over the low ones, not over all of them
    for (const [p, q] of runs) for (let x = p + 14 + r() * 24; x < q - 12; x += 58 + r() * 60) {
      const wd = 24 + Math.floor(r() * 16);
      mobile(s, clampI(x, wd / 2 + 2, w - wd / 2 - 3), 13 + Math.floor(r() * 14), wd);
    }
  }
  // ---- cloud that stands behind them, the bank, the water
  const far = layer(); for (let x = r() * 30; x < w; x += 34 + r() * 60) if (Math.abs(x - C) > HALF + 4) puffs(far, r, x, G + 6, 34 + r() * 34, 16 + r() * 22, ['#DAD3EF', '#E7E2F5', '#F0ECF9', '#F8F6FC']);
  lay(px, far, 0, 0); bank(px, r, (x) => Math.abs(x - C) < 28 || s.pools.some(([a, b]) => x > a && x < b));
  river(px, r, C, falls);
  for (const [a, b] of s.pools) pool(px, r, a, b, falls);
  for (const p of [l.back, l.mid, l.front]) { if (p === l.mid) p.outline(line); lay(px, p, 0, 0); }
  bridge(px, r, C, falls);
  // tufts in front of everybody's feet
  for (let x = r() * 20; x < w; x += 12 + r() * 34) if (Math.abs(x - C) > HALF + 6
    && !s.pools.some(([a, b]) => x > a - 6 && x < b + 6)) lobe(l.near, x, G + 3, 5 + r() * 5, 3 + r() * 1.4, [CLOUD[2], CLOUD[3], CLOUD[3], CLOUD[4]]);
  lay(px, l.near, 0, 0);
  const box = boxOf(w, SKY_H, C - HALF + 1, CROWN - 22, C + HALF - 1, SKY_H - 1);
  return { px, landmark: C, box, parts: [...s.parts, ...falls, ...meeting(C, r)] };
}
/** A side arm of the river, between two banks of cloud. */
function pool(px: Px, r: Dice, a: number, b: number, parts: Part[]): void {
  const nz = noise2(Math.floor(r() * 1e6));
  for (let x = a; x <= b; x++) for (let y = G; y < SKY_H; y++) {
    const v = nz(x / 6, y / 1.8);
    px.set(x, y, y === G ? SILVER[0] : v > 0.68 ? SILVER[3] : v > 0.46 ? SILVER[2] : v < 0.2 ? SILVER[0] : SILVER[1]);
  }
  for (let x = a - 2; x < b + 6; x += 9 + r() * 5) lobe(px, x, G - 1 + r(), 7 + r() * 3, 2.4 + r(), [CLOUD[1], CLOUD[2], CLOUD[3], CLOUD[4]]);
  for (let x = a - 4; x < b + 8; x += 10 + r() * 6) lobe(px, x, SKY_H - 1 + r() * 2, 9 + r() * 4, 6 + r() * 2, [CLOUD[0], CLOUD[1], CLOUD[2], CLOUD[4]], r() < 0.3 ? 1 : 0);
  for (const [x, s] of [[a, -1], [b, 1]]) for (const y of [G + 6, G + 13]) lobe(px, x + s * 2, y, 6 + r() * 2, 5, [CLOUD[1], CLOUD[2], CLOUD[3], CLOUD[4]]);
  for (let i = 0; i < 3; i++) parts.push({
    type: 'blink', px: one(['.a.', 'aba', '.a.'], { a: STAR[1], b: '#FFFFFF' }), x: Math.round(a + 8 + r() * (b - a - 18)),
    y: G + 4 + Math.floor(r() * 9), dur: T(2.4 + r() * 2), delay: T(-r() * 3),
  });
}

/* ---------------------------------------------------------------- the sky */
const FAR = {
  tower: ['#D9D1EF', '#E4DEF4', '#EFEBF9', '#FBFAFE'], near: ['#CDC3EA', '#DAD2F0', '#E8E2F6', '#F8F6FD'],
  dust: ['#EDE8F9', '#E2DCF5', '#DCE9F6', '#FBE8F0'], gold: '#F6DD9C', pale: '#FDF3D2',
};
/** The river of stars, broad and soft; half a moon; the two stars that give the two their names; towers of cloud. */
function qixiBack(w: number, seed: number): Px {
  const r = rng(seed * 19 + 5), h = BACKDROP_H, px = new Px(w, h), n1 = noise2(seed + 3), n2 = noise2(seed + 41);
  const lean = (r() < 0.5 ? -1 : 1) * (0.1 + r() * 0.1), phase = r() * 6, mid = (x: number) => 72
    + lean * ((((x - w / 2) % 700) + 700) % 700 > 350 ? 350 - ((((x - w / 2) % 700) + 700) % 700) + 175 : ((((x - w / 2) % 700) + 700) % 700) - 175)
    + Math.sin(x / 90 + phase) * 9;
  for (let x = 0; x < w; x++) { const m = mid(x); for (let y = 0; y < h; y++) {
    const d = Math.abs(y - m) / 40, v = n1(x / 34, y / 11) * 0.62 + n1(x / 11 + 80, y / 4) * 0.38,
      k = v - d * 0.62 + (((x & 1) * 2 + ((x ^ y) & 1)) / 4 - 0.375) * 0.09; if (k <= 0.02) continue;
    const lane = Math.abs(y - m - 5 + (n2(x / 18, 4) - 0.5) * 16) < 3.5 + n2(x / 12, 9) * 3; // the dark lane down the middle, paler here
    px.set(x, y, lane && k < 0.42 ? FAR.dust[0] : k > 0.42 ? FAR.dust[2] : k > 0.3 ? (n2(x / 14, y / 8) > 0.6 ? FAR.dust[3] : FAR.dust[1]) : k > 0.16 ? FAR.dust[0] : `${FAR.dust[0]}99`);
  } }
  for (let i = 0; i < w / 3; i++) {
    const x = Math.floor(r() * w), y = Math.round(mid(x) + (r() + r() + r() - 1.5) * 44);
    px.set(x, y, pick(r, ['#C5B8E8', '#A9C6E6', FAR.gold, '#F0B9CC']));
  } // dust
  const star = (x: number, y: number, k: number, c = FAR.gold) => {
    if (k > 1) px.disc(x + 0.5, y + 0.5, k * 2 + 3, `${FAR.pale}80`);
    for (let i = -k; i <= k; i++) px.set(x + i, y, c).set(x, y + i, c);
    if (k > 1) px.rect(x - 1, y - 1, 3, 3, c);
    px.set(x, y, '#FFFFFF');
  };
  for (let i = 0; i < Math.max(4, w / 46); i++) {
    const x = 4 + Math.floor(r() * (w - 8)), y = 14 + Math.floor(r() * 92);
    star(x, y, r() < 0.25 ? 3 : r() < 0.6 ? 2 : 1, pick(r, [FAR.gold, FAR.gold, '#BBD3EE', '#D3C6F0', '#F3C2D3']));
  }
  // big round ones, as a child paints them
  for (let i = 0; i < Math.max(2, w / 130); i++) {
    const x = 8 + Math.floor(r() * (w - 16)), y = 20 + Math.floor(r() * 80), k = 2.8 + r() * 2;
    px.disc(x + 0.5, y + 0.5, k + 2.6, `${FAR.pale}90`).disc(x + 0.5, y + 0.5, k, pick(r, [FAR.pale, '#E4EEF9', '#FBE4EC']));
    px.set(x - 1, y - 1, '#FFFFFF');
  }
  // she has a lyre beside her star, he has a child on either side of his
  const apart = clampI(w * 0.16, 26, 90), vx = clampI(w * (0.2 + r() * 0.6), apart / 2 + 16, w - apart / 2 - 16), L = vx - (apart >> 1),
    R = vx + (apart >> 1), ly = clampI(mid(L) - 34, 16, 90), ry = clampI(mid(R) + 30, 24, 108);
  for (const [a, b, c, d] of [
    [0, 0, 4, 9], [4, 9, 10, 11], [10, 11, 13, 21], [13, 21, 7, 19], [7, 19, 4, 9],
  ]) px.line(L + a, ly + b, L + c, ly + d, '#DCD2F2'); for (const [a, b] of [[4, 9], [10, 11], [13, 21], [7, 19]]) star(L + a, ly + b, 1, '#C9BAEC'); star(L, ly, 4);
  px.line(R - 7, ry - 6, R + 7, ry + 6, '#DCD2F2'); star(R - 7, ry - 6, 1, '#C9BAEC'); star(R + 7, ry + 6, 1, '#C9BAEC'); star(R, ry, 4);
  if (w > 150) { // the moon is half full on the seventh, always
    let mx = clampI(w * (r() < 0.5 ? 0.08 + r() * 0.2 : 0.72 + r() * 0.2), 22, w - 22); if (Math.abs(mx - vx) < apart / 2 + 40) mx = clampI(vx + (vx < w / 2 ? 1 : -1) * (apart / 2 + 52), 22, w - 22); const my = 34 + Math.floor(r() * 18);
    px.disc(mx + 0.5, my + 0.5, 19, `${FAR.pale}48`); for (let y = -14; y <= 14; y++) for (let x = -14; x <= 14; x++) if (Math.hypot(x, y) <= 14.2) px.set(mx + x, my + y, x > 1 + y * 0.12
      ? (Math.hypot(x - 7, y + 4) < 2.6 || Math.hypot(x - 5, y - 6) < 1.9 || Math.hypot(x - 10, y - 2) < 1.4 ? '#F3E2B4' : FAR.pale)
      : '#EEEAF9');
  }
  // towers of cloud, two rows deep
  const soft = ([d, m, l, e]: string[]): string[] => [d, m, l, r() < 0.34 ? e : l];
  const tower = (cx: number, wide: number, tall: number, cols: string[]) => {
    const n = Math.round(tall / 13);
    for (let i = n; i >= 0; i--) {
      const t = n ? i / n : 0, half = wide * (1 - t ** 1.7 * 0.8) * (0.8 + r() * 0.4), y = h - 60 - t * tall;
      for (const k of shuffled(r, [-1, 0, 1])) lobe(px, cx + k * half * 0.72 + (r() - 0.5) * 9, y + Math.abs(k) * 6 + r() * 5, 10 + (1 - t) * 8 + r() * 6, 8 + (1 - t) * 4 + r() * 4, i === n && !k ? cols : soft(cols), r() < 0.16 ? (r() < 0.5 ? -1 : 1) : 0);
    }
  };
  for (let x = -10 + r() * 50; x < w + 20; x += 70 + r() * 120) tower(x, 18 + r() * 18, 26 + r() * 48, FAR.tower);
  for (let x = r() * 60; x < w + 20; x += 60 + r() * 90) tower(x, 16 + r() * 14, 6 + r() * 22, FAR.near);
  px.rect(0, h - 58, w, 58, FAR.near[1]); for (let y = h - 58; y < h; y += 9) for (let x = -4 + r() * 16; x < w + 8; x += 16 + r() * 18) lobe(px, x, y + r() * 5, 13 + r() * 9, 7 + r() * 3, soft(FAR.near));
  // whoever is late for the bridge
  for (let g = 0; g < clampI(w / 260, 1, 6); g++) {
    const gx = Math.floor(r() * w), gy = 40 + Math.floor(r() * 50), left = r() < 0.5;
    for (let i = 0; i < 5 + r() * 5; i++) px.sprite(i % 2
      ? ['a.....', '.aa.aa', '..bbc.']
      : ['..aa..', '.a.aa.', 'a.bbc.'], { a: '#A9B8DA', b: '#FFFFFF', c: '#8E9DC4' }, gx + i * 9 + Math.floor(r() * 4), gy - i * 2 + Math.floor(r() * 7), { flip: left });
  }
  // it thins out towards the top, in steps
  const edge = noise2(seed + 77); for (let y = 0; y < 60; y++) for (let x = 0; x < w; x++) {
    const i = y * w + x, c = px.d[i];
    if (!c) continue;
    const a = (y + (edge(x / 26, y / 8) - 0.5) * 12 - 4) / 46;
    if (a >= 1) continue;
    if (a <= 0) { px.d[i] = null; continue; }
    px.d[i] = c.slice(0, 7) + Math.round((Math.ceil(a * 6) / 6) * (c.length > 7 ? parseInt(c.slice(7), 16) : 255)).toString(16).padStart(2, '0');
  }
  mist(px, { from: 74, to: 34, seed });
  return px;
}

/* --------------------------------------------------- particles and creature */
const particles: ParticleSet = {
  speed: [18, 30],
  items: [
    [26, (r) => one(pick(r, [['.a.', 'aba', '.a.'], ['..a..', '.aba.', 'abbba', '.aba.', '..a..'], ['a']]), { a: pick(r, [STAR[0], STAR[0], SILVER[0], ROSE[2]]), b: STAR[2] }), 'twinkle'],
    [
      20,
      (r) => one(pick(r, [['....aa', '..aaab', '.aaab.', 'aabb..', 'cb....'], ['.aa.', 'aaab', 'aab.', 'c...']]), { a: pick(r, [BLUE[1], BLUE[2], SILVER[2]]), b: BLUE[0], c: SLATE[1] }),
      'fall',
    ], // a feather
    [
      16,
      (r) => one(pick(r, [['a....a', '.a..a.', '..aa..'], ['aa...', '..aa.', '....a', '...a.'], ['.aa', 'a..', '.a.', '..a', '.a.']]), { a: pick(r, [ROSE[2], ROSE[1], LILAC[1]]) }),
      'fall',
    ], // a thread
    [8, (r) => one(['a.a', 'aaa', '.a.'], { a: pick(r, [ROSE[2], ROSE[3]]) }), 'still'],
  ],
};
/** A magpie chick, all head, the end of the silk round its neck. */
const CHICK = [
  '...........K.K....', '..........KKKKK...', '.........KKKKKKK..', '.........KKKKoeKK.', '.........KKKKeeKbb', 't........KKKcKKKb.',
  'tt.......KKKKKKK..', '.tt.....rrrrrrrr..', '.ttt..uurRRRRRr...', '..ttuuUUuwwwRRr...', '..tttuUUUuwwwRr...', '...ttuUUUuwwwww...',
  '....ttuuuwwwwww...', '......wwwwwwww....', '........b...b.....', '.......bbb.bbb....',
];
const critter: Critter = {
  px: new Px(20, 18).sprite(CHICK, { K: SLATE[0], o: '#FFFFFF', e: '#1F263B', c: ROSE[2], b: BEAK, r: ROSE[2], R: ROSE[1], u: BLUE[0], U: BLUE[1], w: '#FFFFFF', t: SLATE[1] }, 1, 1)
    .outline(line),
  faces: 1,
};

export const art: SkinArt = { stripH: SKY_H, strip: qixiStrip, backdrop: qixiBack, particles, critter };
