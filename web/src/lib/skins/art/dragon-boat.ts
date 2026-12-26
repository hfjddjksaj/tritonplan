// Dragon Boat Festival: race day on a wide jade river, mid-morning. What the others have for ground is water here: the
// far bank with its kitchens and stalls at the back, the dragon boat in the middle of the stream, lotus and ducks in
// front. The race, the food, the family, and zongzi: one as high as a house rides along in the boat, the bank cooks,
// carries and quarrels over the others. Clawd paddles in the bow, half a beat behind everybody else.
import { BACKDROP_H } from '../look';
import { Px, noise2, rng, type Dice } from './px';
import { T, boxOf, clampI, flipped, mist, one, pick, shuffled, smoke, spread } from './kit';
import { BANG, CELL, MID, pose, script, type Pose } from './clawd';
import { act } from './stage';
import { GREY, edge, kid, person, who, type Outfit, type Who } from './folk';
import type { Beat, Critter, Part, ParticleSet, SkinArt, Strip } from './types';

const RACE_H = 102;
const G = 66, top = G - 1; // the far bank: its first row, and the row that feet stand on there
const LINE = 72; // the river, from here to the bottom
const DECK = 79, KEEL = 89; // where feet stand in the dragon boat, and how deep it lies

const LEAF = ['#3B5424', '#55752F', '#789A42', '#A2BE62', '#CBDB95', '#EAF0CE'];
const JADE = ['#5FA078', '#8CC19B', '#B0D8B8', '#CCE7CF', '#E6F4E6'];
const GOLD = ['#B98420', '#E5AF34', '#F7D257', '#FCE999'];
const REED = ['#77703C', '#A39A56', '#C9BF7C', '#E8E0AC']; // bamboo, thatch
const WOOD = ['#7A5E42', '#96724A', '#BD976A', '#DCC096'];
const RICE = ['#CFCBB8', '#E9E6D6', '#F9F7EC', '#FFFFFF'];
const ROCK = ['#8DA493', '#B4C7B5', '#D2DFD0', '#E7EFE4'];
const CORAL = ['#C4574A', '#E8806B', '#F6B29C'], SKY = ['#4A80AE', '#7FB0D2', '#BBD9EA'];
/** The five colours of the day. */
const FIVE = ['#D9574A', '#F2C53D', '#4B86B8', '#FFFFFF', '#5C8B3E'];
const POT = ['#5E6B57', '#76846D', '#98A68E'];
const RIM = '#8FAF93', DARK = '#33402B';

/** The line around things here: a deeper shade of the thing's own colour, never black. */
const LINES = new Map<string, string>();
const line = (c: string): string => { let l = LINES.get(c); if (l === undefined) LINES.set(c, (l = around(c))); return l; };
function around(c: string): string {
  if (c.length > 7 || c === RIM) return '';
  if (RICE.includes(c)) return RIM;
  if (LEAF.includes(c)) return c === LEAF[5] || c === LEAF[4] ? LEAF[2] : '#445E28';
  if (JADE.includes(c)) return JADE[0];
  if (GOLD.includes(c)) return '#A2741F';
  if (REED.includes(c)) return '#7A7341';
  if (WOOD.includes(c)) return '#73573B';
  if (ROCK.includes(c)) return '#7B9382';
  if (CORAL.includes(c)) return '#9E443A';
  if (SKY.includes(c)) return '#3D6A91';
  if (POT.includes(c)) return '#505C4A';
  return edge(c);
}
/** Puts a drawing on another one, its top left corner at (x, y). */
function lay(on: Px, p: Px, x: number, y: number): void { for (let j = 0; j < p.h; j++) for (let i = 0; i < p.w; i++) on.set(x + i, y + j, p.get(i, j)); }
const inked = (rows: string[], pal: Record<string, string>): Px => new Px(Math.max(...rows.map((s) => s.length)) + 2, rows.length + 2).sprite(rows, pal, 1, 1).outline(line);

/* --------------------------------------------------------------- zongzi */
type Filling = 'date' | 'pork' | 'none';
/** What the big one does with its face; the others have none. */
const LOVES = ['on', 'blink', 'back', 'love', 'gasp', 'glad'] as const;
type Look = (typeof LOVES)[number];
const DATE = ['#8E342B', '#B4483A', '#E08A70'], MEAT = ['#8A5636', '#B27B50', '#E9C9A2'], YOLK = ['#DE8F2C', '#F2AE3E'];
/** The middle column of a zongzi `H` high. */
const zmid = (H: number) => Math.round(H * 0.66) + 2;
/**
 * A zongzi `H` high: four corners, one of them towards us, folded into its leaf and tied with the five colours. With a
 * filling it is unwrapped down to the waist, the ends of the leaf bent away: sticky rice, and on it a red date or pork and
 * the yolk of a salted egg.
 */
function zongzi(H: number, fill: Filling, look?: Look): Px {
  const m = zmid(H), p = new Px(m * 2 + 1, H + 3), big = H > 30, open = fill !== 'none', wide = (open ? 0.54 : 0.64) * H, low = open ? 0.83 : 0.8,
    fx = 0.1 * H, fold = Math.round(H / (big ? 6 : 3.4)), th = big ? 2 : 1;
  const tint = (n: number) => (big ? FIVE : [FIVE[0], RICE[3], FIVE[1]])[n % (big ? 5 : 3)];
  const cloth = new Px(p.w, p.h); // the string and its bow go on last
  for (let y = 0; y < H; y++) {
    const t = (y + 0.5) / H, k = Math.max(0, (t - low) / (1 - low)), hw = open || big ? wide * Math.min(1, t / low) ** 0.78 : wide * Math.min(1, t / low) ** 0.86, mid = fx * t;
    for (let x = Math.ceil(-hw + k * (wide + fx) - 0.5); x <= hw - k * (wide - fx) + 0.5; x++) {
      const lit = x < mid, off = lit ? mid - x : x - mid, X = m + x, Y = 1 + y, neck = open ? 0.57 * H - off * (lit ? 0.5 : 0.62) : -1; // how far down it is open
      if (y < neck) { const g = (x * 3 + y * 5 + (y >> 1) * 4 + 330) % 13; p.set(X, Y, lit ? (g === 0 ? RICE[0] : g === 6 ? RICE[3] : RICE[2]) : g < 2 ? RICE[0] : RICE[1]); continue; }
      const a = Math.floor(y + off * 0.27), band = big || H > 20 ? a % fold : a === Math.round(H * 0.5) && off > 1 && !open ? 1 : 2; // the leaf goes round it and its veins with it
      p.set(X, Y, open && y < neck + th
        ? LEAF[5]
        : big && Math.abs(x - mid) < 0.6 ? LEAF[4] : lit ? (band === 0 ? LEAF[1] : band === 1 ? LEAF[4] : LEAF[3]) : band === 0 ? LEAF[0] : band === 1 ? LEAF[3] : LEAF[2]);
      const w0 = Math.round(H * (open ? 0.78 : 0.62)); for (const [n, at] of (big ? [w0, w0 + th + 2] : [w0]).entries()) if ((a >= at && a < at + th)
        || (!open && Math.abs(x - mid) < 0.7 && y > 2)) cloth.set(X, Y, tint(Math.floor((x + 99) / (big ? 4 : H > 20 ? 3 : 2)) + n * 2));
    }
  }
  /** One end of the leaf, bent over: from (x0, y0) by way of (cx, cy) to its tip, in parts of the height. */
  const flap = (x0: number, y0: number, cx: number, cy: number, x1: number, y1: number, fat: number, [hi, lo, rib]: string[]) => {
    const q = new Px(p.w, p.h), n = H * 2;
    for (let i = 0; i <= n; i++) {
      const k = i / n, x = ((1 - k) ** 2 * x0 + 2 * k * (1 - k) * cx + k * k * x1) * H, y = ((1 - k) ** 2 * y0 + 2 * k * (1 - k) * cy + k * k * y1) * H,
        w = fat * H * Math.sin(Math.PI * Math.min(1, 0.3 + k * 0.7)) ** 0.8;
      for (let j = -w; j <= w; j += 0.5) if (!q.get(m + Math.round(x), Math.round(y + j))
        || Math.abs(j) < 0.6) q.set(m + Math.round(x), Math.round(y + j), Math.abs(j) < 0.6 && H > 20 ? rib : j < 0 ? hi : lo);
    }
    lay(p, q.outline(line), 0, 0);
  };
  if (!open) p.set(m, 0, LEAF[3]).set(m + 1, 0, LEAF[4]);
  p.outline(line);
  if (open) {
    const fat = big ? 0.068 : 0.05;
    flap(-0.24, 0.47, -0.45, 0.16, -0.61, 0.58, fat, [LEAF[4], LEAF[3], LEAF[5]]);
    flap(0.29, 0.45, 0.48, 0.12, 0.64, 0.52, fat, [LEAF[3], LEAF[2], LEAF[4]]);
  }
  // the filling
  const cx = m + Math.round(0.025 * H), at = Math.round(0.23 * H);
  const oval = (x: number, y: number, a: number, b: number, [dark, c, light]: string[]) => {
    for (let j = -b; j <= b; j++) for (let i = -a; i <= a; i++) { const d = (i / (a + 0.4)) ** 2 + (j / (b + 0.4)) ** 2; if (d <= 1) p.set(x + i, y + j, d > 0.55 && i + j > 0 ? dark : c); }
    p.set(x - (a >> 1), y - (b >> 1), light);
    if (big) p.set(x - (a >> 1), y - (b >> 1) + 1, light).set(x + 1, y, dark).set(x + 1, y + 1, dark);
  };
  if (fill === 'date') oval(cx, at, Math.max(1, Math.round(H * 0.075)), Math.max(1, Math.round(H * 0.095)), DATE);
  if (fill === 'pork') {
    const u = Math.max(2, Math.round(H * 0.11));
    p.rect(cx - u - (u >> 2), at, u + 1, u + 1, MEAT[1]).hline(cx - u - (u >> 2), at + (u >> 1), u + 1, MEAT[2]).hline(cx - u - (u >> 2), at + u, u + 1, MEAT[0]);
    oval(cx + (u >> 1) + 1, at + (u >> 1), u >> 1, u >> 1, [YOLK[0], YOLK[1], GOLD[3]]);
  }
  // the face
  if (look) {
    const y = 1 + Math.round(0.41 * H), e = Math.round(0.11 * H), x = cx - 1, blush = '#F3B9A6';
    for (const s of [-1, 1]) {
      const X = x + s * e;
      if (look === 'blink') p.hline(X - 1, y + 1, 3, DARK);
      else if (look === 'glad') p.set(X - 1, y + 1, DARK).set(X, y, DARK).set(X + 1, y + 1, DARK);
      else if (look === 'love') p.sprite(['c.c', 'ccc', '.c.'], { c: CORAL[0] }, X - 1, y);
      else p.rect(X - (look === 'on' ? 1 : 0), y, 2, 3, DARK).set(X - (look === 'on' ? 1 : 0), y, RICE[3]);
      p.rect(X + s * 2 - (s < 0 ? 1 : 0), y + 4, 2, 1, blush);
    }
    if (look === 'love') for (const [dx, dy, rows] of [
      [-0.5, 0.05, ['.c.c.', 'cCcCc', 'ccccc', '.ccc.', '..c..']], [-0.64, 0.24, ['c.c', 'ccc', '.c.']],
    ] as [number, number, string[]][]) p.sprite(rows, { c: CORAL[1], C: CORAL[2] }, m + Math.round(dx * H), Math.round(dy * H));
    if (look === 'gasp') p.rect(x - 1, y + 4, 2, 3, CORAL[0]); else if (look === 'glad' || look === 'love') p.hline(x - 2, y + 4, 4, CORAL[0])
      .hline(x - 1, y + 5, 2, CORAL[0]); else p.set(x - 2, y + 4, DARK).hline(x - 1, y + 5, 2, DARK).set(x + 1, y + 4, DARK);
  }
  if (H > 11) lay(p, cloth, 0, 0);
  if (big) {
    const bx = m + Math.round(fx * 0.85), by = 1 + Math.round(H * 0.82);
    lay(p, inked(['.rr...yy.', 'r.rr.yy.y', 'r..ryy..y', '.rrrkyyy.', '..rrkyy..', '.r.r.y.y.', 'r..r.y..y', '...r.y...'], { r: FIVE[0], y: FIVE[1], k: FIVE[2] }), bx - 5, by - 5);
  }
  return p;
}

/* ------------------------------------------------------------- the dragon */
const HEAD = [
  '.......................a', '..................a....aa', '..................aa...Aa..a', '...................aa..Aa.aa', '...................Aaa.Aaaa', '....................AaaAaa', '.....................Aaaa...m',
  '.........ggggg........Aaa..mm', '.......gglllllgg.....gGaa.mmM.m', '......gllwwwwwllggggggGGgmmmMmm', '......glwwwwwwwlgggggggGgmmmmmM', '..gg..glwwwwwwwlgggGGgggmmmmmmmM.m', '.gllg.glwwwwwwwlggGyyGggmmmmmmmMmm',
  'gllllggllwwwwwllggGyYGggmmmmmmmmmM', 'gGgglllllllllllgggGGyGggmmmmmmmmM', 'glGgllllllllllggggggGgggmmmmmmmMmm', 'glllllllcclllgggggggggggmmmmmmmmmM', '.gggggglcclggGGGGggggggGmmmmmmmmM', '..wyywyygggGGyyyyGgggggGmmmmmmmMm',
  '..rrrrryyyyyyyyyGgggggggmmmmmmmmM', '..rrrrrrryyyyyyGgggggggGmmmmmmmM', '..yyyyyyyyyyyGGggggggggGmmmmmmMm', '...YyyyyyyyGGgggggggggGmmmmmmMm', '....bbbGGGG.yYyggggggggGmmmmmM', '.....b.b...yyYygggggggGmmmmmM', '....b..b...yYYygggggggGmmmmMm',
  '..........yyYygggggggGmmmmM', '..........yYYyggggggGGmmmm', '..........yyYygggggGGmmmM', '...........yYYyggggGGmmm', '...........yyYygggGGGmm', '............yYygggGGGm',
];
const HEAD_AT = 49, SNOUT = 62; // the rows of its horns and of the top of its nose
type Mood = 'ahead' | 'blink' | 'back' | 'wide' | 'glad' | 'ouch';
const MOODS: Mood[] = ['ahead', 'blink', 'back', 'wide', 'glad', 'ouch'];
/** A dragon with a kind face, carved and painted: green, the mane and the throat yellow. Its nose is on the left. */
function head(mood: Mood): Px {
  const p = new Px(37, HEAD.length + 2).sprite(HEAD, {
    g: LEAF[2], G: LEAF[1], l: LEAF[3], y: GOLD[1], Y: GOLD[2], m: GOLD[2], M: GOLD[1], a: REED[3], A: REED[2], w: RICE[3], r: CORAL[1], c: CORAL[2],
    b: GOLD[1],
  }, 1, 1);
  const lid = (y: number, h: number) => { for (let j = 0; j < h; j++) for (let x = 8; x < 16; x++) if (p.get(x, y + j) === RICE[3]) p.set(x, y + j, LEAF[3]); };
  const eye = (x: number, y: number, wd: number, h: number) => p.rect(x, y, wd, h, DARK).set(x, y, RICE[3]);
  if (mood === 'ahead') eye(9, 11, 3, 4);
  else if (mood === 'back') eye(12, 11, 3, 4);
  else if (mood === 'wide') { p.rect(11, 12, 2, 2, DARK); p.rect(3, 20, 5, 4, CORAL[1]).hline(3, 24, 9, GOLD[1]).hline(4, 25, 7, GOLD[1]).hline(3, 21, 5, CORAL[0]); }
  else if (mood === 'blink') { lid(9, 7); p.hline(8, 13, 7, LEAF[0]); }
  else if (mood === 'glad') {
    lid(9, 7);
    p.hline(9, 11, 5, LEAF[0]).set(8, 12, LEAF[0]).set(14, 12, LEAF[0]).set(7, 13, LEAF[0]).set(15, 13, LEAF[0]);
    p.rect(3, 20, 6, 3, CORAL[1]).hline(3, 24, 9, GOLD[1]).hline(3, 23, 9, GOLD[1]);
  }
  else { lid(9, 7); p.line(8, 11, 11, 13, LEAF[0]).line(8, 15, 11, 13, LEAF[0]).hline(12, 13, 3, LEAF[0]); }
  p.outline(line);
  for (let x = 0; x < p.w; x++) p.d[(p.h - 1) * p.w + x] = null; // it grows out of the hull
  return p;
}

/* --------------------------------------------------------------- the boat */
/** How it is manned: so many paddlers, a drummer or none, somebody at the steering oar; and how high the zongzi amidships is. 0: there is no room for it, it stands on the bank. */
interface Crew { n: number; drum: boolean; steers: boolean; big: number }
/** Places in the boat, counted from the tip of the dragon's nose towards the stern. */
const BOW = 36, BASKET = 52, CARGO = 63, SEAT = 11;
/** What the zongzi takes of the boat; then come the drummer, the drum and the first of the paddlers. */
const hold = (c: Crew) => (c.big ? Math.round(c.big * 1.08) + 4 : 0), drummerAt = (c: Crew) => 64 + hold(c), drumAt = (c: Crew) => 75 + hold(c);
const firstOf = (c: Crew) => (c.drum ? 89 : 64) + hold(c), longOf = (c: Crew) => firstOf(c) + (c.n - 1) * SEAT + 16 + (c.steers ? 14 : 0);
const SHIP = { y: 44, h: 51, wake: 12 };
const STROKE = ['reach', 'dip', 'pull', 'lift'] as const;
type Doing = (typeof STROKE)[number] | 'rest' | 'laugh' | 'cheer' | 'cheers';
const LOOKS: [Doing, boolean][] = [
  ...STROKE.map((s): [Doing, boolean] => [s, false]), ...STROKE.map((s): [Doing, boolean] => [s, true]), ['rest', false], ['laugh', false],
  ['cheer', false], ['cheers', false],
];
/** Upper body, bent forward or back, from the row of the gunwale up. */
function seated(on: Px, p: Px, x: number, y: number, lean: number): void {
  for (let j = 0; j < 14; j++) for (let i = 0; i < p.w; i++) on.set(x + i + (j < 10 ? lean : Math.sign(lean) * (Math.abs(lean) >> 1)), y + j, p.get(i, j));
}
/** What of the boat stays as it is: the tail behind the crew, the hull in front of them. */
function timber(c: Crew): { tail: Px; hull: Px } {
  const L = longOf(c), w = L + SHIP.wake, oy = SHIP.y, tail = new Px(w, SHIP.h), hull = new Px(w, SHIP.h);
  // up from the stern, a tuft of leaves at the end of it
  for (let i = 0; i <= 26; i++) {
    const k = i / 26, x = L - 17 + Math.sin(k * 2.5) * 11, y = DECK + 2 - i - oy, wd = Math.round(8 - k * 5);
    tail.hline(x, y, wd, LEAF[2]).set(x, y, LEAF[3]).set(x + wd - 1, y, i % 4 < 2 ? GOLD[1] : LEAF[1]);
  }
  [[-9, -3], [-10, 1], [-7, -7], [-2, -9], [3, -6]].forEach(([dx, dy], i) => tail.line(L - 8, DECK - 24 - oy, L - 8 + dx, DECK - 24 - oy + dy, i % 2 ? GOLD[1] : GOLD[2])
    .line(L - 8, DECK - 25 - oy, L - 8 + dx, DECK - 25 - oy + dy, i % 2 ? GOLD[2] : GOLD[1]));
  // the hull: a yellow gunwale, green scales, a yellow band above the water
  for (let u = 11; u < L - 4; u++) {
    const f = Math.max(0, (24 - u) / 13), b = Math.max(0, (u - (L - 26)) / 22), y0 = DECK + 1 - Math.round(5 * f ** 1.8 + 6 * b ** 1.7), y1 = KEEL - Math.round(9 * f ** 1.7 + 11 * b ** 1.9);
    for (let y = y0; y <= y1; y++) {
      const d = y - y0, s = Math.floor((d - 2) / 3), t = (d - 2) % 3, k = (((u + s * 3) % 6) + 6) % 6;
      hull.set(u, y - oy, d === 0
        ? GOLD[2]
        : d === 1
          ? GOLD[1]
          : y >= y1 - 1 ? (y === y1 ? GOLD[0] : GOLD[1]) : t === 0 ? (k === 0 ? LEAF[1] : LEAF[3]) : t === 1 ? (k === 0 ? LEAF[1] : LEAF[2]) : k > 1 && k < 5 ? LEAF[2] : LEAF[1]);
    }
  }
  return { tail: tail.outline(line), hull: hull.outline(line) };
}
/** All of it but the head, the bow to the left. `fast`: thrown back, white water all along it. */
function ship(c: Crew, { tail, hull }: { tail: Px; hull: Px }, team: Who[], drummer: Who, helm: Who, [doing, fast]: [Doing, boolean]): Px {
  const L = longOf(c), first = firstOf(c), w = L + SHIP.wake, oy = SHIP.y, p = new Px(w, SHIP.h), oars = new Px(w, SHIP.h);
  const step = STROKE.indexOf(doing as 'dip'), up = doing === 'cheer' || doing === 'cheers';
  p.d = [...tail.d];
  // whoever sits in it
  const lean = fast ? [0, 1, 3, 2][step] : [-2, -1, 1, 0][step] ?? 0;
  team.slice(0, c.n).forEach((pal, i) => {
    const x = first + i * SEAT, face = doing === 'laugh' ? 'laugh' : up ? 'laugh' : 'left';
    seated(p, person(pal, {
      head: 'tie', body: 'tee', face, left: up ? 'high' : doing === 'laugh' ? 'hip' : 'back',
      right: doing === 'laugh' || doing === 'rest' ? 'down' : 'back', line,
    }), x - 7, DECK - 13 - oy, lean);
    const shaft = (x0: number, y0: number, x1: number, y1: number) => { // a paddle, its blade at the second end
      const n = Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0));
      for (let j = 0; j <= n; j++) {
        const X = Math.round(x0 + ((x1 - x0) * j) / n), Y = Math.round(y0 + ((y1 - y0) * j) / n) - oy;
        if (n - j < 6) oars.hline(X - 1, Y, 3, n - j < 2 ? RICE[2] : WOOD[2]).set(X + 1, Y, WOOD[1]); else oars.set(X, Y, j === 0 ? WOOD[0] : WOOD[1]);
      }
    };
    const skin = pal.s, hand = (dx: number, y: number) => p.rect(x + dx, y - oy, 2, 2, skin);
    if (step === 0) { shaft(x - 3, 74, x - 10, 86); hand(-5, 76); } else if (step === 1) { shaft(x - 3, 74, x - 7, 91); hand(-5, 77); }
    else if (step === 2) { shaft(x - 1, 74, x + 2, 91); hand(-2, 76); } else if (step === 3) { shaft(x - 1, 75, x + 6, 88); hand(-1, 77); }
    else if (doing === 'cheer') shaft(x + 5, 74, x + 5, 57); else if (doing === 'cheers') shaft(x + 4, 75, x + 6, 59);
    else { shaft(x + 5, 73, x - 3, 85); }
    if (step === 1 || step === 2) oars.set(x + (step === 1 ? -9 : 0), 90 - oy, RICE[3]).set(x + (step === 1 ? -4 : 5), 89 - oy, RICE[3]);
  });
  if (c.drum) {
    const hit = step === 1 || step === 2, y = DECK - 19 - oy;
    lay(p, person(drummer, {
      head: 'tie', body: 'tee', face: doing === 'rest' ? 'smile' : 'laugh', left: up ? 'high' : hit ? 'hip' : 'up',
      right: up ? 'high' : doing === 'rest' || doing === 'laugh' ? 'hip' : hit ? 'fore' : 'up', line,
      extra: (q) => { if (up || (!hit && step >= 0)) q.line(13, 7, 14, 3, WOOD[2]); else if (hit) q.hline(13, 12, 2, WOOD[2]); },
    }), drummerAt(c) - 7, y);
    p.rect(drummerAt(c) - 4, DECK - 1 - oy, 9, 3, WOOD[1]).hline(drummerAt(c) - 4, DECK - 2 - oy, 9, WOOD[3]);
    const d = new Px(13, 11), Y = 1;
    for (let j = 0; j < 9; j++) {
      const hw = j === 0 || j === 8 ? 4 : 5;
      for (let x = -hw; x <= hw; x++) d.set(6 + x, Y + j, j < 2 ? RICE[j ? 1 : 2] : j === 2 || j === 7 ? GOLD[1] : x < -2 ? LEAF[3] : x > 2 ? LEAF[1] : LEAF[2]);
    }
    d.set(5, Y + 4, GOLD[2]).set(7, Y + 4, GOLD[2]).set(6, Y + 5, GOLD[2]).set(6, Y + 3, GOLD[2]);
    lay(p, d.outline(line), drumAt(c) - 6, DECK - 9 - oy);
  }
  if (c.steers) { // the steering oar goes over the stern
    const x = first + c.n * SEAT + 5;
    lay(p, person(helm, {
      head: 'straw', body: 'shirt', face: up || doing === 'laugh' ? 'laugh' : 'left', left: up ? 'high' : 'hip', right: up ? 'high' : 'fore', line,
    }), x - 7, DECK - 16 - oy);
    for (let i = 0; i <= 26; i++) { const X = x + 3 + Math.round(i * 0.75), Y = 71 + i * 0.8 - oy; if (i > 19) oars.hline(X - 1, Y, 3, WOOD[2]); else oars.set(X, Y, WOOD[1]); }
  }
  lay(p, hull, 0, 0); lay(p, oars.outline(line), 0, 0);
  // what it does to the water
  const q = Math.max(0, step), W = RICE[3], wl = KEEL - oy, still = step < 0;
  for (let u = 14; u < L - 10; u++) {
    const k = (u * 5 + q * 7) % 23;
    if (k < (fast ? 15 : still ? 5 : 9)) p.set(u, wl + 1, W);
    if (((u * 3 + q * 11) % 29) < (fast ? 14 : still ? 3 : 6)) p.set(u + 2, wl + 2, k % 2 ? JADE[4] : W);
    if (fast && (u * 7 + q * 5) % 31 < 8) p.set(u, wl + 3, W);
  }
  if (!still) for (let i = 0; i < (fast ? 9 : 5); i++) {
    p.hline(13 + i, wl - (fast ? 5 : 2) + ((i * i) >> (fast ? 3 : 4)) + (q % 2), 2, W);
    if (fast) p.set(12 + i + (q % 2), wl - 7 + i, i % 2 ? JADE[4] : W);
  }
  for (let i = 0; i < (fast ? 3 : 2); i++) p.hline(L - 14 + ((q * 3 + i * 5) % 7), wl + i, still ? 4 : fast ? 16 : 9, i % 2 ? JADE[4] : W);
  return p;
}

/* ------------------------------------------------------------- Qu Yuan */
const SILK = ['#83779F', '#A89CC2', '#CBC2DD', '#E9E4F2'], MIST = ['#ABA6B8', '#D3CFDB', '#F6F4F9'], CAP = ['#564E6E', '#766C92', '#A096B8'],
  BLOOM = ['#7C4FA3', '#B07FD0', '#E0C6EE'], SLIP = ['#A98B4C', '#D9BE7C', '#F3E4B8'], CUFF = '#FFFDF6';
/** His own lines: what is grey and lilac on him. */
const FOLDS: [string[], string[]][] = [
  [SILK, ['#5F5479', '#73678F', '#857A9F', '#857A9F']], [MIST, ['#837D93', '#938DA3', '#9A94AA']], [CAP, ['#413A55', '#4B4363', '#5C5376']],
  [BLOOM, ['#5E3A80', '#7C4FA3', '#9A6BBB']], [SLIP, ['#7F6632', '#8F743B', '#9C8146']],
];
const HIS: Record<string, string> = {
  h: CAP[1], H: CAP[0], i: CAP[2], y: GOLD[1], Y: GOLD[2], e: MIST[1], E: MIST[0], w: MIST[2], W: MIST[1], s: '#F6D0AE', S: '#E5B48E', c: '#F0A493',
  k: '#2B2F3A', K: '#8A8398', r: '#B4584E', R: '#E48B7E', T: '#8FC5E3',
};
const FACES = {
  reads: ['..EeeeeeeE.....', '.esssssseeE....', '.EEsssEEseeE...', '.sskssskssee...', 'sssksssksseE...', 'scsssssccsS....', '.swwwwwwwsS....', '.wwwrrwwwwW....', '..wwwwwwwwW....'],
  shut: ['..EeeeeeeE.....', '.esssssseeE....', '.EEsssEEseeE...', '.sssssssssee...', 'sskkskkssseE...', 'scsssssccsS....', '.swwwwwwwsS....', '.wwwrrwwwwW....', '..wwwwwwwwW....'],
  sings: [
    '..EeeeeeeE.....', '.esEEssEEeE....', '.sssssssssee...', '.sskkskkssee...', 'ssssssssss E...'.replace(' ', 'e'), 'scsssssccsS....',
    '.swwwwwwwsS....', '.wwrRRrwwwW....', '..wwrrwwwwW....',
  ],
  weeps: ['..EeeeeeeE.....', '.eEsssssEeE....', '.sEEsEEssesE...', '.sssssssssee...', 'sskkskkssseE...', 'sTssssTscsS....', '.TwwwwTwwsS....', 'TwwwrrwTwwW....', '.Twwwwwwww.....'],
  wide: ['..EeeeeeeE.....', '.EEEsEEEeeE....', '.ssssssssee....', '.wwkswwkssee...', 'swwkswwksseE...', 'scsssssccsS....', '.swwwwwwwsS....', '.wwrrrwwwwW....', '..wrrrwwwwW....'],
  bites: [
    '..EeeeeeeE.....', '.eEEssEEeeE....', '.sssssssssee...', '.sskkskkssee...', 'ssssssssss.E...'.replace('.', 'e'), 'scsssssccsS....',
    '.swwwwwwwsS....', '.wrrrrrwwwW....', '..wrrrwwwwW....',
  ],
  chews: [
    '..EeeeeeeE.....', '.eEEssEEeeE....', '.sssssssssee...', '.skskskskssee..', 'ssssssssss.E...'.replace('.', 'e'), 'cccssssccccS...',
    'csswwwwwsccS...', '.wwwrrwwwwW....', '..wwwwwwwwW....',
  ],
  glad: [
    '..EeeeeeeE.....', '.eEEssEEeeE....', '.sskssskssee...', '.skskskskse....', 'ssssssssss.E...'.replace('.', 'e'), 'cccssssccsS....',
    '.swwwwwwwsS....', '.wrRRRrwwwW....', '..wrrrwwwwW....',
  ],
} satisfies Record<string, string[]>;
type Face = keyof typeof FACES;
/** A cap that cuts through the clouds, he calls it: no brim, black lacquer in ridges, leaning back; and a beard to go with it. */
const TALL = [
  '......HHH.HHH..', '.....ihhhHhhhH.', '.....ihHhhHhhH.', '.....ihHhhHhH..', '.....ihHhhHhH..', '.....ihHhHhH...', '....ihHhhHhH...',
  '....ihHhhHH....', '....ihHhHhH....', '....ihHhHH.....', '...ihhHhHH.....', '...ihhHhHhH....', '...iiiiiiiH....',
];
const BEARD = [
  '..wwwwwwwwW....', '..wwwwwwwW.....', '..wwwwwwwW.....', '..wwwwwwW......', '...wwwwwW......', '...wwWwwW......', '...wwwwW.......',
  '....wwwW.......', '....wwW........', '....wW.........', '.....W.........',
];
const ORCHID = ['o...o', 'Oo.oO', '.OqO.', '.oqo.', '..o..'], ORCHIDS = { o: BLOOM[1], O: BLOOM[2], q: BLOOM[0] };
/** The line around him and what he holds. */
const his = (c: string): string => {
  for (const [cols, lines] of FOLDS) { const i = cols.indexOf(c); if (i >= 0) return lines[i]; }
  return c === HIS.s || c === HIS.S || c === HIS.c ? '#B0785A' : c === HIS.T ? '' : c === CUFF ? MIST[0] : line(c);
};
/** 46 wide, 46 high; he sits on a chest with his legs crossed, the middle of him is column HE, his shoulders are on row 25. */
const POET = { w: 56, h: 54, x: 31, y: 29 };
/** Where a hand is, from the middle of his shoulders. */
type At = [x: number, y: number];
interface Way { face: Face; left: At; right: At; tilt?: number; hat?: number; hold?: (p: Px) => void; top?: (p: Px) => void }
function poet({ face, left, right, tilt = 0, hat = 0, hold, top: last }: Way): Px {
  const p = new Px(POET.w, POET.h), { x: X, y: Y } = POET, layer = (f: (q: Px) => void) => { const q = new Px(p.w, p.h); f(q); lay(p, q.outline(his), 0, 0); };
  layer((q) => {
    q.rect(X - 11, Y + 14, 23, 11, WOOD[2]).hline(X - 11, Y + 14, 23, WOOD[3]).hline(X - 11, Y + 18, 23, WOOD[1]).rect(X - 12, Y + 12, 25, 2, REED[2]).hline(X - 12, Y + 12, 25, REED[3]);
  }); // what he sits on
  layer((q) => {
    q.line(X + 6, Y + 4, X + 12, Y - 7, CAP[0])
      .line(X + 7, Y + 4, X + 13, Y - 7, CAP[1]).line(X + 7, Y - 3, X + 13, Y, GOLD[2]).line(X + 7, Y - 2, X + 12, Y + 1, GOLD[1])
      .rect(X + 12, Y - 9, 3, 3, GOLD[2]).set(X + 14, Y - 7, GOLD[1]);
  }); // the hilt of his long sword
  layer((q) => { // the robe, over his knees
    for (let y = 0; y < 13; y++) {
      const hw = [4, 5, 6, 6, 6, 6, 6, 7, 9, 11, 12, 12, 11][y];
      for (let x = -hw; x <= hw; x++) q.set(X + x + (y < 7 ? 1 : 0), Y + y, x < -hw + 3 ? SILK[3] : x > hw - 3 ? SILK[1] : SILK[2]);
    }
    q.line(X - 7, Y + 9, X + 1, Y + 11, SILK[0]).line(X + 8, Y + 9, X + 1, Y + 11, SILK[0]); // his legs, crossed
    for (let i = 0; i < 6; i++) q.set(X - 3 + i * 0.6, Y + i, CUFF).set(X + 5 - i * 0.6, Y + i, CUFF).set(X - 2 + i * 0.6, Y + i, SILK[1]);
    q.rect(X - 5, Y + 6, 13, 2, LEAF[2]).hline(X - 5, Y + 6, 13, LEAF[3]);
    // orchids, threaded, over his shoulder
    q.line(X + 7, Y, X + 2, Y + 7, LEAF[2]).line(X + 8, Y + 2, X + 4, Y + 8, LEAF[3]).line(X + 3, Y + 7, X + 4, Y + 12, LEAF[2]);
    for (const [dx, dy] of [[4, -1], [3, 5]]) q.sprite(ORCHID, ORCHIDS, X + dx, Y + dy);
  });
  const sleeve = ([hx, hy]: At, side: -1 | 1) => layer((q) => {
    const x0 = X + side * 5 + (side < 0 ? 1 : 0), y0 = Y + 2, x1 = X + hx, y1 = Y + hy, n = Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0), 1);
    for (let i = 0; i <= n; i++) {
      const k = i / n, x = Math.round(x0 + (x1 - x0) * k), y = Math.round(y0 + (y1 - y0) * k), low = y + 2 + Math.round(5 * k ** 1.4), wd = 2;
      for (let j = y - 1; j <= low; j++) q.rect(x - (side < 0 ? 1 : 0), j, wd, 1, k > 0.88 ? CUFF : j === y - 1 ? SILK[3] : j > low - 2 ? SILK[1] : SILK[2]);
    }
  });
  const hand = ([hx, hy]: At, side: -1 | 1) => layer((q) => q.rect(X + hx + (side < 0 ? -3 : 2), Y + hy - 1, 2, 3, HIS.s));
  sleeve(right, 1); hand(right, 1);
  // his head
  const hx = X - 7 + tilt, hy = Y - 9;
  const off = hat > 1 ? hat + 2 : hat; // when it flies up, one sees the knot his hair is in, and the pin
  if (off > 1) layer((q) => q.sprite(['.eee.', 'eeeeE', 'eeeeE', '.eeE.'], HIS, hx + 4, hy - 4));
  layer((q) => q.sprite(FACES[face], HIS, hx, hy));
  layer((q) => q.line(hx + 1, hy - 1, hx + 11, hy - 4, GOLD[1]).set(hx + 1, hy - 1, GOLD[2]).rect(hx + 11, hy - 5, 1, 2, GOLD[2]));
  if (off > 1) layer((q) => q.sprite(['.eeE.', 'eeeeE'], HIS, hx + 4, hy - 4));
  { const q = new Px(p.w, p.h).sprite(TALL, HIS, hx + (off > 1 ? 1 : 0), hy - TALL.length - off).outline(his, { only: (c) => c !== CAP[2] || off > 1 }); lay(p, q, 0, 0); }
  layer((q) => q.sprite(BEARD, HIS, hx, Y));
  const tie = (x0: number, y0: number, x1: number, y1: number) => p.line(hx + x0, hy + y0, hx + x1, hy + y1, CAP[0]); // two ribbons, tied under his chin
  tie(9, -off, 9, 7); tie(9, 7, 7, 9); p.rect(hx + 6, hy + 9, 2, 2, CAP[1]); tie(8, 10, 10, 13); tie(10, 14, 10, 17); tie(5, 10, 2, 12); tie(1, 13, 1, 17);
  sleeve(left, -1);
  if (hold) layer(hold);
  hand(left, -1);
  if (last) last(p);
  return p;
}
/** What he holds in the hand in front of him: strips of bamboo on two cords, `n` of them open, one end lower by `drop`. */
const slips = (n: number, x0: number, y0: number, drop: number) => (q: Px) => {
  for (let i = 0; i < n * 3; i++) {
    const x = POET.x + x0 + i, y = POET.y + y0 + Math.round((drop * i) / (n * 3)), k = i % 3;
    q.vline(x, y, 11, k === 2 ? SLIP[0] : SLIP[2]).set(x, y + 2, SLIP[1]).set(x, y + 8, SLIP[1]);
    if (k === 1) q.set(x, y + 4, '#6B5B4A').set(x, y + 6, i % 2 ? '#6B5B4A' : null);
  }
  q.rect(POET.x + x0 - 3, POET.y + y0 - 1, 4, 13, SLIP[1])
    .vline(POET.x + x0 - 2, POET.y + y0 - 1, 13, SLIP[2]).rect(POET.x + x0 - 3, POET.y + y0 + 2, 4, 1, FIVE[0])
    .rect(POET.x + x0 - 3, POET.y + y0 + 8, 4, 1, FIVE[0]); // the end that is still rolled up
};
/** A zongzi on his hand; with a bite out of it once he has begun. */
const treat = (H: number, fill: Filling, x: number, y: number, gone = 0) => (q: Px) => {
  const p = new Px(q.w, q.h);
  stand(p, H, POET.x + x, POET.y + y, fill);
  for (let j = 0; j < p.h; j++) for (let i = 0; i < p.w; i++) if (Math.hypot(i - POET.x - x - 2, j - POET.y - y + H + 1) < gone) p.d[j * p.w + i] = null;
  lay(q, p, 0, 0);
};
/** The five colours, from (x0, y0) to (x1, y1), hanging through. */
const silk = (q: Px, x0: number, y0: number, x1: number, y1: number, sag: number): void => {
  const n = Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0)) + sag;
  for (let i = 0; i <= n; i++) { const k = i / n; q.rect(POET.x + x0 + (x1 - x0) * k, POET.y + y0 + (y1 - y0) * k + Math.sin(k * Math.PI) * sag, 2, 1, FIVE[Math.floor(i / 2.5) % 5]); }
};
const brush = (q: Px, x: number, y: number): void => {
  q.line(POET.x + x, POET.y + y, POET.x + x + 5, POET.y + y - 7, WOOD[0])
    .line(POET.x + x + 1, POET.y + y, POET.x + x + 6, POET.y + y - 7, WOOD[2]).rect(POET.x + x - 1, POET.y + y, 2, 3, '#3A3644');
};
const spark = (q: Px, at: At[], c = GOLD[1]): void => at.forEach(([x, y]) => q.set(POET.x + x, POET.y + y - 1, c).hline(POET.x + x - 1, POET.y + y, 3, c).set(POET.x + x, POET.y + y + 1, c));
/** All that he does: a poem and the tears it moves him to, a zongzi, a line about the zongzi. */
const deeds = () => {
  const poem = slips(5, -24, -8, 1), low = slips(5, -23, -3, 1), whole = treat(14, 'none', -18, 3), open = treat(14, 'date', -18, 3),
    eaten = treat(14, 'date', -18, 3, 5), less = treat(14, 'date', -18, 3, 8), free: At = [-15, 3], rest: At = [3, 7];
  return {
    read0: poet({ face: 'reads', left: free, right: rest, hold: poem }), read1: poet({ face: 'shut', left: free, right: rest, hold: poem }),
    sing0: poet({ face: 'sings', left: free, right: [11, -3], hold: poem }), sing1: poet({ face: 'sings', left: free, right: [12, -7], tilt: 1, hold: poem }),
    weep0: poet({ face: 'weeps', left: [-14, 7], right: [8, 0], hold: low }), weep1: poet({ face: 'weeps', left: [-14, 7], right: [6, -4], tilt: -1, hold: low }),
    start: poet({ face: 'wide', left: [-11, -3], right: [11, -3], hat: 3 }), stare: poet({ face: 'wide', left: [-10, 3], right: [9, 5], hat: 1 }),
    got: poet({ face: 'wide', left: free, right: rest, hold: whole }), likes: poet({ face: 'reads', left: free, right: rest, hold: whole }),
    pull0: poet({
      face: 'reads', left: free, right: [4, 1], hold: whole, top: (p) => silk(p, -17, -4, 4, 0, 5),
    }), pull1: poet({ face: 'glad', left: free, right: [11, -5], hold: open, top: (p) => silk(p, -12, 0, 12, -6, 7) }),
    bite: poet({ face: 'bites', left: [-10, 2], right: rest, tilt: -1, hold: treat(14, 'date', -13, 2) }),
    chew0: poet({ face: 'chews', left: free, right: rest, hold: eaten }), chew1: poet({ face: 'chews', left: free, right: rest, tilt: -1, hold: eaten }),
    bliss0: poet({
      face: 'glad', left: free, right: [7, -4], tilt: -1, hold: eaten, top: (p) => spark(p, [[-14, -17], [12, -15]]),
    }), bliss1: poet({ face: 'glad', left: free, right: [7, -4], tilt: 1, hold: eaten, top: (p) => spark(p, [[-12, -21], [14, -11]]) }),
    more: poet({ face: 'chews', left: free, right: rest, hold: less }),
    there: poet({ face: 'wide', left: [-13, 6], right: [9, 6], tilt: -1 }), laugh0: poet({ face: 'glad', left: [-6, 6], right: [5, 6] }), laugh1: poet({
      face: 'glad', left: [-6, 6], right: [5, 6], tilt: 1, hat: 1,
    }),
    write0: poet({
      face: 'reads', left: [-14, 7], right: [-4, 2], tilt: -1, hold: low, top: (p) => brush(p, -13, 0),
    }), write1: poet({ face: 'reads', left: [-14, 7], right: [-3, 5], tilt: -1, hold: low, top: (p) => brush(p, -11, 4) }),
    think: poet({
      face: 'shut', left: [-14, 7], right: [7, -4], tilt: 1, hold: low,
    }), shows: poet({
      face: 'glad', left: [-15, -3], right: rest, hold: slips(5, -24, -14, 0),
    }), gives: poet({ face: 'glad', left: [-13, 8], right: rest, tilt: -1, hold: treat(11, 'date', -16, 8) }),
    joy0: poet({ face: 'glad', left: [-10, -6], right: [11, -6] }), joy1: poet({ face: 'glad', left: [-11, -10], right: [12, -10], hat: 2 }),
  };
};

/* ------------------------------------------------------------- the thief */
const TEAL = ['#23707F', '#3D97A6', '#74C2C6', '#B5E2DE'], PALE = ['#C9E3C6', '#EDF7E2'], FIN = ['#D9674F', '#F2937A'];
const LINED = (c: string): string => (TEAL.includes(c) || PALE.includes(c) ? '#1F6170' : FIN.includes(c) ? '#A94B39' : c === RICE[3] ? '#7FB0B4' : line(c));
type Mug = 'looks' | 'drools' | 'nips' | 'winces' | 'sneezes' | 'tied' | 'sulks' | 'fed';
/** The flood dragon that takes the rice: 24 wide, 18 high, looking to the left. */
const MUG: Record<'shut' | 'open', string[]> = {
  shut: [
    '...............hh.......', '.....lll.......hH..f....', '...llwwwll....hH..ff....', '..llwwwwwll...hH.fF.....', '..lwwwwwwwlttttttfFf....',
    '..lwwwwwwwltttttttF.....', '..lwwwwwwwlttttttttff...', '.tllwwwwwlltttttttttF...', 'tnttllllltttttttttttt...', 'ttttttttttttttcctttttf..',
    'tttttttttttttcccctttTF..', '.pppppppppppttcctttTT...', '..pppppppppppptttttTT...', '....ppppppppptttttTT....',
  ],
  open: [
    '...............hh.......', '.....lll.......hH..f....', '...llwwwll....hH..ff....', '..llwwwwwll...hH.fF.....', '..lwwwwwwwlttttttfFf....',
    'n.lwwwwwwwltttttttF.....', 'tttlwwwwwwlttttttttff...', 'tttllwwwlltttttttttttF..', 'ttttttttttttttcctttttf..', '.wrrrrrrrttttccccttttF..',
    '..rrrRRrrrttttcctttTT...', '..rRRRRRrrrttttttttTT...', '..prrrrrrppttttttttTT...', '..pppppppppptttttTTT....',
  ],
};
/** 60 wide, 46 high; the river is on row 40. `down`: how far it has sunk; `n`: which way the water goes round it. */
const THIEF = { w: 64, h: 46, x: 6, sea: 40 };
function thief(mug: Mug | 'none', down = 0, n = 0, bow = false): Px {
  const p = new Px(THIEF.w, THIEF.h); if (mug === 'none') return p;
  const wide = mug === 'drools' || mug === 'sneezes', back = mug === 'winces' ? 3 : mug === 'sneezes' ? -1 : 0, hx = THIEF.x + back, hy = 8 + down - (mug === 'winces' ? 1 : 0), pal = {
    t: TEAL[1], T: TEAL[0], l: TEAL[2], n: TEAL[0], w: RICE[3], h: GOLD[2], H: GOLD[1], f: FIN[1], F: FIN[0], p: PALE[1], c: '#F2A79A', r: CORAL[0],
    R: CORAL[2],
  };
  const q = new Px(p.w, p.h);
  for (let y = hy + 11; y < THIEF.sea; y++) { // the neck, up out of the water
    const k = (y - hy - 11) / 20, x = Math.round(hx + 11 + Math.sin(k * 2.6) * 5 + k * 3), hw = 5; for (let i = -hw; i <= hw; i++) q.set(x + i, y, i < -1 ? PALE[(y - hy) % 3 ? 1 : 0] : i > 3 ? TEAL[0] : (y + i) % 4 === 0 && i > 0 ? TEAL[2] : TEAL[1]); if ((y - hy) % 4 < 2) q.set(x + hw + 1, y, FIN[1]).set(x + hw + 2, y, (y - hy) % 4 ? FIN[0] : null);
  }
  q.sprite(MUG[wide ? 'open' : 'shut'], pal, hx, hy);
  const eye = (rows: string[], x: number, y: number) => {
    for (let j = 3; j < 7; j++) for (let i = 3; i < 10; i++) if (rows[0] === 'lid' && q.get(hx + i, hy + j) === RICE[3]) q.set(hx + i, hy + j, TEAL[2]);
    (rows[0] === 'lid' ? rows.slice(1) : rows).forEach((row, j) => [...row].forEach((c, i) => c !== '.'
      && q.set(hx + x + i, hy + y + j, c === 'k' ? '#1E3A44' : c === 'w' ? RICE[3] : c === 'T' ? HIS.T : TEAL[0])));
  };
  if (mug === 'looks') eye(['wkk', 'kkk', 'kkk', 'kkk'], 3, 3);
  else if (mug === 'drools') eye(['wkkk', 'kkwk', 'kkkk', 'kkkk'], 3, 3);
  else if (mug === 'nips' || mug === 'tied') eye(['kk', 'kk', 'kk'], 3, 5);
  else if (mug === 'winces' || mug === 'sneezes') eye(['lid', 'kk....', '..kkk.', 'kk....'], 4, 3);
  else if (mug === 'sulks') eye(['lid', 'kkkkkk', '.kk...', '.kk...'], 3, 4);
  else eye(['lid', '..kk..', '.k..k.', 'k....k'], 3, 3);
  p.d = [...q.outline(LINED).d];
  if (mug === 'drools') p.rect(hx + 2, hy + 13, 1, 4, HIS.T).set(hx + 3, hy + 16, HIS.T);
  if (mug === 'sulks') p.rect(hx + 3, hy + 8, 2, 3, HIS.T).rect(hx + 8, hy + 8, 1, 2, HIS.T);
  if (mug === 'fed') { const z = new Px(p.w, p.h); stand(z, 11, hx + 1, hy + 19, 'date'); lay(p, z, 0, 0); }
  if (bow) {
    for (let y = 0; y < 6; y++) p.set(hx + 5, hy + 8 + y, FIVE[y % 5]).set(hx + 6, hy + 8 + y, FIVE[(y + 1) % 5]);
    lay(p, inked(['rr...yy', 'r.r.y.y', 'rrrkyyy', '..bkg..', '.b...g.', 'bb...gg'], { r: FIVE[0], y: FIVE[1], k: RICE[3], b: FIVE[2], g: FIVE[4] }), hx - 3, hy + 7);
  }
  // the end of its tail, a good way behind
  const up = Math.max(0, 12 - down), t = new Px(p.w, p.h);
  if (up) {
    for (let i = 0; i <= up; i++) {
      const x = hx + 42 + Math.round(Math.sin(i / 3.4 + n * 0.5) * 2.4), y = THIEF.sea - i, wd = Math.max(1, Math.round(5 - i * 0.32));
      t.hline(x, y, wd, TEAL[1]).set(x, y, TEAL[2]);
      if (i === up) t.sprite(['f...f', 'Ff.fF', '.fff.'], { f: FIN[1], F: FIN[0] }, x - 2, y - 3);
    }
    lay(p, t.outline(LINED), 0, 0);
  }
  // nothing of it shows below the river, and the river goes round it
  for (let y = THIEF.sea; y < p.h; y++) for (let x = 0; x < p.w; x++) p.d[y * p.w + x] = null;
  const mid = hx + (down > 14 ? 9 : 14); p.hline(mid - 11 - n, THIEF.sea, 9, RICE[3])
    .hline(mid + 3 + n, THIEF.sea, 8, RICE[3]).hline(mid - 7 + n, THIEF.sea + 1, 15, JADE[4]).hline(mid - 4, THIEF.sea + 2, 7 + n * 2, RICE[3]); if (up) p.hline(hx + 38 + n, THIEF.sea, 11, RICE[3]);
  if (mug === 'sneezes') {
    const puff = new Px(p.w, p.h);
    [[-2, 10, 3], [-5, 13, 3], [0, 15, 2]].forEach(([x, y, rad]) => puff.disc(hx + x + n, hy + y, rad, RICE[3]));
    lay(p, puff.outline('#A9D2D0'), 0, 0);
    [[-6, 7], [2, 19], [-7, 17], [-3, 5]].forEach(([x, y]) => p.set(hx + x - n, hy + y, '#8CC8D8'));
  }
  return p;
}
const pranks = () => ({
  none: thief('none'), eyes0: thief('looks', 24, 0), eyes1: thief('looks', 24, 1), half: thief('looks', 13, 1), up0: thief('looks', 0, 0), up1: thief('looks', 1, 1), hungry0: thief('drools', 0, 0), hungry1: thief('drools', 1, 1), nips: thief('nips', 1, 0), winces0: thief('winces', 0, 1), winces1: thief('winces', -2, 0),
  achoo0: thief('sneezes', 1, 0), achoo1: thief('sneezes', 1, 2), tied0: thief('tied', 0, 0, true), tied1: thief('tied', 1, 1, true), sulks0: thief('sulks', 1, 0, true), sulks1: thief('sulks', 2, 1, true), sinks: thief('sulks', 13, 1, true), gone: thief('sulks', 24, 0, true), begs0: thief('looks', 13, 0, true), begs1: thief('looks', 14, 1, true), fed0: thief('fed', 2, 0), fed1: thief('fed', 0, 1), fedLow: thief('fed', 14, 0),
});
let CAST: { poet: ReturnType<typeof deeds>; thief: ReturnType<typeof pranks> } | undefined;
/** Both of them are the same on every strip, so they are drawn once. */
const cast = () => (CAST ??= { poet: deeds(), thief: pranks() });
type Deed = keyof ReturnType<typeof deeds>;
type Prank = keyof ReturnType<typeof pranks>;

/* ------------------------------------------------------------------ Clawd */
const CLAY = '#D77757', LID = '#9C4A32', EYE = '#141414';
/** Clawd in a zongzi leaf, tied up with a thread of five colours: eyes, claws and feet look out. `legs`: a step. */
function wrapped({ shut = false, look = 0, legs, arms = 0, squash = 0 }: { shut?: boolean; look?: number; legs?: 'a' | 'b'; arms?: number; squash?: number }): Px {
  const p = new Px(CELL.w, CELL.h), c = MID, foot = CELL.h - 1, base = foot - 2, h = 15 - squash;
  for (let i = 0; i < h; i++) { // a leaf folded into a pyramid, the end of it sticking out at the top
    const y = base - i, hw = Math.min(8, Math.round((h - i) * 0.66) + (squash ? 1 : 0));
    for (let x = -hw; x <= hw; x++) p.set(c + x, y, x < 3 - i * 0.5 ? ((x * 2 + i + 40) % 7 === 0 ? LEAF[2] : LEAF[3]) : (x - i * 2 + 40) % 7 === 0 ? LEAF[1] : LEAF[2]);
  }
  p.hline(c + 1, base - h, 3, LEAF[3]).set(c + 4, base - h - 1, LEAF[2]);
  for (let x = -4; x <= 4; x++) for (let y = 3; y <= 7; y++) if (Math.abs(x) < 4 || (y > 3 && y < 7)) p.set(c + x, base - y, CLAY); // the face
  for (const x of [-3, 3]) shut ? p.set(c + x, base - 5, LID) : p.vline(c + x + look, base - 6, 2, EYE);
  const bind = (x: number, y: number, i: number) => {
    if (p.get(c + x, y) && p.get(c + x, y) !== CLAY) p.set(c + x, y, [FIVE[0], FIVE[1], FIVE[3], FIVE[2]][(i >> 2) % 4]);
  }; // the thread, once along and once across
  for (let x = -8; x <= 8; x++) bind(x, base - 1 - ((x + 8) >> 3), x + 8);
  for (let x = -5; x <= 5; x++) bind(x, base - 9 - ((x + 5) >> 2), x + 10);
  [-4, -2, 2, 4].forEach((x, i) => p.vline(c + x, foot - 1, (legs === 'a' && i % 2 === 0) || (legs === 'b' && i % 2) ? 1 : 2, CLAY));
  for (const s of [-1, 1]) p.set(c + s * 8, base - 3 - arms, CLAY).set(c + s * 9, base - 4 - arms, CLAY).set(c + s * 9, base - 3 - arms, CLAY);
  const was = [...p.d]; p.outline((k) => (LEAF.includes(k) ? LEAF[1] : k === CLAY ? '#FFFFFFd9' : ''));
  for (let i = CELL.w * (CELL.h - 2); i < p.d.length; i++) p.d[i] = was[i];
  return p;
}
/** Head over heels: Clawd a quarter turned, `q` times. */
function tumble(q: number): Px {
  const from = pose({ legs: 'air', shut: true, left: 'out', right: 'out' }), p = new Px(CELL.w, CELL.h), cy = 13;
  for (let y = 0; y < CELL.h; y++) for (let x = 0; x < CELL.w; x++) {
    const c = from.get(x, y);
    if (!c) continue;
    let dx = x - MID, dy = y - 16;
    for (let i = 0; i < q; i++) [dx, dy] = [-dy, dx];
    p.set(MID + dx, cy + dy, c);
  }
  return p;
}
/** What shows of it over the rim of the basket: four legs, kicking. */
function kicking(k: number): Px {
  const p = new Px(CELL.w, CELL.h), foot = CELL.h - 1;
  p.rect(MID - 4, foot - 2, 9, 3, CLAY);
  [-4, -2, 2, 4].forEach((x, i) => {
    const far = (i + k) % 2, out = x < 0 ? -1 : 1;
    p.vline(MID + x, foot - 5, 3, CLAY).set(MID + x + (far ? out : 0), foot - 6, CLAY);
    if (far) p.set(MID + x + out, foot - 7, CLAY); else p.set(MID + x, foot - 7, CLAY);
  });
  const all = [...p.d]; p.outline('#FFFFFFd9'); // no pale edge between the legs, or they run into one
  for (let y = foot - 7; y < foot - 2; y++) for (let x = MID - 3; x <= MID + 3; x++) p.d[y * p.w + x] = all[y * p.w + x];
  return p;
}
/** The pennant: yellow with a coral hem and a zongzi on it, its tail blowing up or down; the stick is painted by whoever holds it. */
const PENNANTS = [
  ['rrr......', 'yyyrrr...', 'yyyyyyrr.', 'yygyyyyyr', 'yglgyyyr.', 'glgGyyr..', 'yyyyrr...', 'rrrr.....'],
  ['rrrr.....', 'yyyyrr...', 'yygyyyr..', 'yglgyyyr.', 'glgGyyyyr', 'yyyyyyrr.', 'yyyrrr...', 'rrr......'],
];
const COLOURS = { r: CORAL[1], y: GOLD[2], g: LEAF[2], l: LEAF[3], G: LEAF[1], s: REED[0] };
/** Clawd with it, in the hand that is towards the dragon's nose, the cloth over its head. */
const victor = (p: Pose, wave: number): Px => {
  const d = pose({ ...p, left: 'up' }), f = inked([...PENNANTS[wave].map((l) => `s${l}`), 's', 's'], COLOURS);
  lay(d, f, MID - 7, 2);
  return d;
};

/** What it rows with, laid over it: the middle of its feet is at (OAR.cx, OAR.foot) of a drawing. */
const OAR = { w: 41, h: 40, cx: 21, foot: 24 };
const TOOLS = ['none', 'oar0', 'oar1', 'oar2', 'oar3', 'blur0', 'blur1', 'stub', 'sticks0', 'sticks1', 'leaf0', 'leaf1', 'leaf2', 'leaf3', 'leaf4'] as const;
type Tool = (typeof TOOLS)[number];
/** The four stations of a stroke: from the upper hand to the end of the blade, from the middle of the feet. */
const SWING = [[-6, -12, -14, 8], [-6, -12, -9, 13], [-6, -12, -4, 13], [-7, -11, 4, 10], [-6, -1, -9, -22]];
function tool(name: Tool): Px {
  const p = new Px(OAR.w, OAR.h), { cx, foot } = OAR;
  const along = ([x0, y0, x1, y1]: number[], each: (x: number, y: number, k: number, left: number) => void) => {
    const n = Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0));
    for (let j = 0; j <= n; j++) each(cx + Math.round(x0 + ((x1 - x0) * j) / n), foot + Math.round(y0 + ((y1 - y0) * j) / n), j / n, n - j);
  };
  const oar = (s: number[]) => along(s, (x, y, _k, left) => {
    if (left < 7) p.hline(x - 1, y, 3, left < 2 ? RICE[2] : WOOD[2]).set(x + 1, y, WOOD[1]).set(x - 1, y, left < 2 ? RICE[3] : WOOD[3]); else p.set(x, y, WOOD[1]);
  });
  const at = +name.slice(-1);
  if (name.startsWith('oar')) oar(SWING[at]);
  else if (name.startsWith('blur')) {
    for (const s of at ? [SWING[1], SWING[3]] : [SWING[0], SWING[2]]) along(s, (x, y, k) => (y + at) % 2 ? null : p.set(x, y, k > 0.6 ? WOOD[3] : WOOD[2]));
    oar(SWING[at ? 2 : 1]);
  }
  else if (name === 'stub') along([-7, -11, -8, -1], (x, y, k) => { p.set(x, y, WOOD[1]); if (k > 0.9) p.set(x + 1, y + 1, WOOD[3]).set(x - 1, y, WOOD[3]); });
  else if (name.startsWith('sticks')) {
    for (const dx of [0, 4]) along(at
      ? [-9 + dx, -10, -11 + dx * 0.5, 12]
      : [-10 + dx, -12, -15 + dx * 0.5, 6], (x, y, k) => p.set(x, y, k < 0.28 ? CORAL[0] : WOOD[2]).set(x + 1, y, k < 0.28 ? CORAL[1] : WOOD[0]));
    return p;
  }
  else if (name.startsWith('leaf')) along(SWING[at], (x, y, k) => {
    const hw = k < 0.16 ? 0 : Math.round(3.6 * Math.sin(Math.PI * Math.min(1, (k - 0.12) / 0.9)) ** 0.7);
    for (let i = -hw; i <= hw; i++) p.set(x + i, y, i === 0 ? LEAF[4] : i < 0 ? LEAF[3] : LEAF[2]);
    if (hw > 2 && y % 3 === 0) p.set(x + 2, y, LEAF[1]).set(x - 2, y, LEAF[4]);
  });
  return p.outline(line);
}
/** The water it throws over its shoulder, from nothing (0) to a bucketful (4), each in two looks. Out of the river at (8, 27). */
const WET = { w: 44, h: 32 };
function splash(size: number, look: number): Px {
  const p = new Px(WET.w, WET.h), r = rng(size * 10 + look + 3);
  if (!size) return p;
  for (let i = 0; i < 3 + size * 5; i++) {
    const k = r(), far = 4 + size * 7, high = 2 + size * 5, x = 8 + k * far * (0.5 + r() * 0.5),
      y = 27 - Math.sin(Math.min(1, k * 1.1 + 0.12) * Math.PI) * high * (0.55 + r() * 0.45), big = r() < 0.25 + size * 0.08;
    p.rect(x, y, big ? 2 : 1, big ? 2 : 1, RICE[3]).set(x + (big ? 1 : 0), y + (big ? 2 : 1), JADE[1]);
  }
  for (let i = 0; i < 2 + size * 2; i++) p.hline(4 + r() * (4 + size * 3), 27 + (i % 3), 2 + size, i % 2 ? RICE[3] : JADE[4]);
  return p;
}
const ZONG = ['...w...', '..www..', '..wrw..', '.lwwwG.', '.llgGG.', 'lllggGG'], ZPAL = { l: LEAF[3], g: LEAF[2], G: LEAF[1], r: FIVE[0], w: RICE[2] };
/** The basket amidships: 0 heaped, then as it is after somebody has fallen in, leaning to either side. 19 wide, the rim on row 9. */
function baskets(): Px[] {
  return [0, 1, 2, 3].map((n) => {
    const p = new Px(21, 20), dx = [0, 0, -1, 1][n];
    const z = one(ZONG, ZPAL); if (n === 0) { lay(p, z, 3, 4); lay(p, z, 11, 4); lay(p, z, 7, 1); } else { lay(p, z, 3 + dx, 6); lay(p, z, 11 + dx, 6); }
    for (let y = 0; y < 9; y++) {
      const hw = 7 - (y > 6 ? 1 : 0), s = y < 4 ? dx : 0;
      for (let x = -hw; x <= hw; x++) p.set(10 + x + s, 10 + y, y === 0 ? REED[3] : y === 4 ? LEAF[2] : (x + (y >> 1)) % 2 ? REED[2] : REED[1]);
    }
    return p.outline(line);
  });
}
/** Zongzi on their way out of it. */
const thrown = (): Px[] => [0, 1, 2, 3, 4].map((n) => {
  const p = new Px(41, 26);
  if (n) [[-1, 1], [1, 0.7], [0.35, 1.25]].forEach(([dx, up], i) => {
    const k = n / 4.4, x = 17 + dx * k * 17, y = 17 - Math.sin(k * Math.PI * 0.95) * 15 * up + (i === 1 ? 1 : 0);
    lay(p, one(n % 2 ? ZONG : [...ZONG].reverse(), ZPAL), Math.round(x), Math.round(y));
  });
  return p.outline(line);
});
/** The blade that has come off, at its four turns. */
const blades = (): Px[] => [
  new Px(11, 11),
  ...[[0, 1], [1, 1], [1, 0], [1, -1]].map(([dx, dy]) => {
    const p = new Px(11, 11);
    for (let i = -3; i <= 3; i++) for (const s of [-1, 0, 1]) p.set(5 + dx * i + (dy ? s : 0), 5 + dy * i + (dy ? 0 : s), i > 1 ? RICE[2] : s > 0 ? WOOD[1] : WOOD[2]);
    return p.outline(line);
  }),
];
/** The mark at the finish: a buoy with a pole, the pennant on it in two looks, bare, and a new one going up. */
function marks(): Px[] {
  return [0, 1, 2, 3].map((n) => {
    const p = new Px(15, 40);
    p.vline(4, 1, 32, REED[2]).vline(5, 6, 27, REED[1]).set(4, 0, GOLD[2]);
    if (n !== 2) p.sprite(PENNANTS[n % 2].map((l) => l.slice(0, 7)), COLOURS, 5, n === 3 ? 14 : 2);
    for (let y = 0; y < 7; y++) {
      const hw = [2, 3, 4, 4, 4, 3, 2][y];
      for (let x = -hw; x <= hw; x++) p.set(5 + x, 30 + y, y === 3 || y === 4 ? RICE[x > 1 ? 1 : 3] : x < -1 ? GOLD[3] : x > 2 ? GOLD[1] : GOLD[2]);
    }
    p.outline(line); p.hline(0, 37, 3, RICE[3]).hline(6, 38, 5, RICE[3]);
    return p;
  });
}
/** Threads of five colours, thrown into the air at the finish. */
const threads = (): Px[] => [0, 1, 2, 3, 4, 5].map((n) => {
  const p = new Px(51, 40), r = rng(77); if (!n) return p;
  for (let i = 0; i < 15; i++) {
    const a = -Math.PI * (0.06 + 0.88 * r()), v = 9 + r() * 13, k = n / 5, x = 25 + Math.cos(a) * v * k * 1.35,
      y = 27 + Math.sin(a) * v * k * 1.5 + k * k * 9, c = FIVE[i % 5 === 3 ? 1 : i % 5];
    for (let j = 0; j < (n > 4 ? 3 : 4); j++) p.set(x + j * (i % 2 ? 1 : 0.4), y + (i % 2 ? [0, 1, 0, -1][(j + n) % 4] : j), c);
  }
  return p;
});

/** How far ahead of the flag's end the boat starts, and what lies ahead of the dragon's nose at the finish. */
const AHEAD = 13;
/**
 * The race. `S`: where its stretch of the river begins, `span` how long it is; the boat runs `travel` px to the flag, to
 * the left (dir 1) or to the right. Half a beat behind the others; then faster than all of them, until the paddle breaks
 * and it goes over backwards into the zongzi. It comes out wrapped and tied, rows on with a pair of chopsticks, then with
 * the leaf it was wrapped in, and now the crew keeps time with it. The boat stops a hand's breadth short: up over the
 * dragon's face and out to the tip of its nose, and the pennant is theirs. The big zongzi has been watching: when somebody
 * small in a leaf climbs out of the basket it takes it for its own, until the leaf comes off. `ashore`: how high it is when
 * it stands on the bank of a strip `w` wide, `shelf`: on which row.
 *
 * Behind the basket sits Qu Yuan, the poet they once rowed out for, and is moved to tears by himself, until a zongzi lands in
 * his hand. He told people to wrap the rice in leaves and tie it with five colours, because a flood dragon was stealing it
 * (Wu Jun, Xu Qixie ji): here it is again, takes Clawd in its leaf for one more, gets the thread up its nose and sneezes
 * Clawd out of the leaf. In the end it is given one, without the thread.
 */
function racing(c: Crew, S: number, span: number, dir: 1 | -1, travel: number, seed: number, w: number, ashore: number, shelf: number): Part[] {
  const r = rng(seed * 7 + 3), foot = DECK + 1;
  const as = (p: Pose | Px): Px => {
    const d = p instanceof Px ? p : pose(p);
    if (dir > 0) return d;
    const o = new Px(CELL.w, CELL.h);
    for (let y = 0; y < CELL.h; y++) for (let x = 0; x <= MID * 2; x++) o.set(MID * 2 - x, y, d.get(x, y));
    return o;
  };
  const s = script({
    still: as({}), blink: as({ shut: true }), ahead: as({ look: -1 }), glance: as({ look: 1, left: 'up' }), glance2: as({ look: 1, left: 'up', shut: true }),
    row0: as({ look: -1, left: 'out' }), row1: as({ look: -1, left: 'fore', legs: 'a' }), row2: as({ look: -1, left: 'up' }), row3: as({ look: -1, left: 'up', legs: 'b' }), pull0: as({ shut: true, left: 'out', legs: 'a' }), pull1: as({ shut: true, left: 'up', legs: 'b' }),
    snap: as({ look: -1, left: 'up', right: 'out' }), t0: as(tumble(0)), t1: as(tumble(1)), t2: as(tumble(2)), t3: as(tumble(3)), kick0: as(kicking(0)), kick1: as(kicking(1)),
    leaf: as(wrapped({})), leafShut: as(wrapped({ shut: true })), leafBack: as(wrapped({ look: 1 })), leafOn: as(wrapped({ look: -1 })), leafUp: as(wrapped({ arms: 3 })), leafA: as(wrapped({ look: -1, legs: 'a' })), leafB: as(wrapped({ look: -1, legs: 'b' })), leafLow: as(wrapped({ shut: true, squash: 4 })),
    free: as({ left: 'out', right: 'out', legs: 'air' }), proud: as({ shut: true, left: 'up', right: 'up' }), bang: as({ look: -1, over: BANG }), low: as({ look: -1, legs: 'folded' }),
    run0: as({ look: -1, legs: 'a' }), run1: as({ look: -1, legs: 'b' }), stretch0: as({ look: -1, left: 'fore', legs: 'a' }), stretch1: as({ look: -1, left: 'fore' }), stretch2: as({ shut: true, left: 'fore', legs: 'b' }),
won0: as(victor({ right: 'down' }, 0)), won1: as(victor({ right: 'out' }, 1)), wonShut: as(victor({ right: 'up', shut: true }, 0)), back0: as(victor({ look: 1, legs: 'a' }, 0)), back1: as(victor({ look: 1, legs: 'b' }, 1)),
  });
  type Name = Parameters<typeof s.put>[0];
  type Show = [at: number, n: number];
  const way: Show[] = [[0, 0]], crew: Show[] = [], heads: Show[] = [], tools: Show[] = [], wet: Show[] = [], basket: Show[] = [[0, 0]],
    pops: Show[] = [[0, 0]], flag: Show[] = [], joy: Show[] = [[0, 0]], fond: Show[] = [], poem: Show[] = [], theft: Show[] = [], blade: Beat[] = [];
  const { poet: he, thief: it } = cast(), deed = Object.keys(he) as Deed[], prank = Object.keys(it) as Prank[];
  let u = BOW, up = 0, done = 0;
  const put = (n: Name, ms: number) => s.put(n, ms, u, foot - 1 - up);
  const take = (t: Tool, at = s.now()) => tools.push([at, TOOLS.indexOf(t)]), mood = (m: Mood, at = s.now()) => heads.push([at, MOODS.indexOf(m)]),
    sees = (l: Look, at = s.now()) => fond.push([at, LOVES.indexOf(l)]),
    look = (d: Doing, fast = false, at = s.now()) => crew.push([at, LOOKS.findIndex(([a, b]) => a === d && b === fast)]);
  const wash = (size: number, at = s.now(), ms = 260) => { wet.push([at, size ? size * 2 - 1 : 0], [at + (ms >> 1), size ? size * 2 : 0], [at + ms, 0]); };
  /** So many px onward (or back), one every `each` ms from `at` on. */
  const go = (px: number, at: number, each: number) => { for (let i = 0; i < Math.abs(px); i++) { done += Math.sign(px); way.push([at + 7 + i * each, done]); } };
  /** Everybody else, one stroke of `ms` after another between two moments. */
  const beat = (from: number, to: number, ms: number, fast = false, back = false) => {
    for (let t = from; t < to - 20; t += ms) [0, 0.25, 0.47, 0.78].forEach((k, i) => { if (t + k * ms < to - 20) look(STROKE[back ? 3 - i : i], fast, t + k * ms); });
  };
  const stroke = (what: 'oar' | 'leaf', ms: number, size: number) => ([0.25, 0.2, 0.3, 0.25] as const).forEach((k, i) => {
    take(`${what}${i as 0 | 1 | 2 | 3}`);
    if (i === 2) wash(size, s.now(), Math.min(260, ms * 0.5));
    put(`row${i as 0 | 1 | 2 | 3}`, ms * k);
  });
  /** What the old poet does from `at` on, one thing after another, instead of what he was going to do; the thief likewise. */
  const story = (list: Show[], names: readonly string[]) => (at: number, then: [string, number][]): void => {
    const i = list.findIndex(([t]) => t >= at);
    if (i >= 0) list.splice(i);
    for (const [n, ms] of then) { list.push([at, names.indexOf(n)]); at += ms; }
  };
  const does = story(poem, deed) as (at: number, then: [Deed, number][]) => void, steals = story(theft, prank) as (at: number, then: [Prank, number][]) => void;
  const loops = <N extends Deed | Prank>(n: number, list: [N, number][]): [N, number][] => Array.from({ length: n }, () => list).flat();
  mood('ahead'); sees('on');

  // ---- half a beat behind
  take('oar2'); put('row2', 190); take('oar3'); put('row3', 160);
  stroke('oar', 640, 1); stroke('oar', 640, 1);
  take('oar3'); put('glance', 420); put('glance2', 120); put('glance', 330); stroke('oar', 300, 2);
  stroke('oar', 640, 1); take('oar3'); put('glance', 460); put('glance2', 120);
  const push = s.now(); beat(0, push, 640); go(Math.round(travel * 0.25), 900, 900);
  // ---- faster than all of them
  [460, 370, 300, 240, 200].forEach((ms, i) => stroke('oar', ms, 1 + (i >> 1)));
  mood('back');
  for (let i = 0; i < 15; i++) { take(i % 2 ? 'blur1' : 'blur0'); if (i % 3 === 0) wash(i < 4 ? 3 : 4, s.now(), 210); put(i % 2 ? 'pull1' : 'pull0', 78); }
  does(0, [['read0', 1200], ['read1', 140], ['read0', 420], ...loops(3, [['sing0', 330], ['sing1', 330]]), ['read0', 520], ...loops(6, [['weep0', 420], ['weep1', 420]])]);
  const crack = s.now(); beat(push, crack, 520, true); go(Math.round(travel * 0.2), push + 600, 420);
  // ---- the paddle, and over backwards
  take('stub'); mood('wide'); look('reach', false, crack); look('rest', false, crack + 420);
  for (let i = 0; i <= 17; i++) {
    const k = i / 17;
    blade.push([crack + i * 62, AHEAD + travel - done + BOW - 9 - k * 26, 74 - Math.sin(k * Math.PI * 0.93) * 40 + k * 13, 1 + (i % 4)]);
  } blade.push([crack + 18 * 62, 0, 90, 0]);
  put('snap', 420); take('none');
  [2, 4, 6, 8, 10, 11, 12, 12, 12, 12, 12, 12, 11, 11, 10, 9].forEach((h, i) => { u = BOW + 1 + i; up = h; put((['t0', 't1', 't2', 't3'] as const)[(1 + (i >> 1)) % 4], 46); });
  // over his knees it goes, and out of the basket comes something for him
  does(crack + 380, [
    ['start', 760], ['stare', 480], ['got', 620], ['likes', 640], ['pull0', 460], ['pull1', 760], ['bite', 380],
    ...loops(4, [['chew0', 170], ['chew1', 170]]), ...loops(3, [['bliss0', 280], ['bliss1', 280]]),
  ]);
  basket.push([s.now(), 2]); [1, 2, 3, 4, 0].forEach((n, i) => pops.push([s.now() + i * 95, n]));
  sees('gasp');
  for (let i = 0; i < 9; i++) { basket.push([s.now(), 2 + (i % 2)]); if (i === 3) mood('back'); put(i % 2 ? 'kick1' : 'kick0', i > 5 ? 210 : 130); }
  look('laugh', false, s.now() - 500); mood('blink'); mood('back', s.now() + 160);
  for (let i = 0; i < 8; i++) { basket.push([s.now(), 2 + (i % 2)]); if (i === 4) [1, 2, 3, 4, 0].forEach((n, k) => pops.push([s.now() + k * 90, n])); put(i % 2 ? 'kick0' : 'kick1', 55); }
  // ---- out again, wrapped and tied
  sees('blink', s.now() + 260); sees('back', s.now() + 420); sees('love', s.now() + 900);
  [11, 12, 12, 11, 9, 7, 5, 3, 1, 0, 0].forEach((h, i) => { u--; up = h; if (i === 1) basket.push([s.now(), 1]); put('leafUp', 46); });
  while (u > BOW) { u--; put(u % 2 ? 'leafA' : 'leafB', 90); }
  put('leaf', 720); put('leafShut', 130); put('leaf', 260); put('leafBack', 560); put('leafOn', 380); for (let i = 0; i < 3; i++) { put('leafUp', 130); put('leaf', 130); }
  look('rest');
  // ---- chopsticks
  const dips = s.now(); steals(dips - 1500, [
    ...loops(2, [['eyes0', 330], ['eyes1', 330]]), ['half', 180], ...loops(2, [['up0', 300], ['up1', 300]]),
    ...loops(4, [['hungry0', 220], ['hungry1', 220]]),
  ]);
  for (let i = 0; i < 4; i++) { take('sticks0'); put('leafA', 250); take('sticks1'); if (i < 3) wash(1, s.now() + 60, 160); put('leafB', 250); }
  // the thief is as fond of rice as ever, takes Clawd for some, and gets the five colours up its nose
  take('sticks0'); put('leaf', 420); take('none'); sees('gasp'); const caught = s.now(); put('leafBack', 460);
  steals(caught, [['hungry0', 300], ['nips', 460], ['winces0', 300], ['winces1', 480]]); put('leafShut', 300); put('leafBack', 480); put('leafUp', 300);
  does(caught - 200, [
    ['there', 1740], ['start', 420], ...loops(5, [['laugh0', 190], ['laugh1', 190]]), ['think', 640],
    ...loops(3, [['write0', 230], ['write1', 230], ['write0', 230], ['write1', 230], ['think', 460]]),
  ]);
  steals(s.now(), [['achoo0', 150], ['achoo1', 330], ['tied0', 420], ['tied1', 420], ...loops(2, [['sulks0', 330], ['sulks1', 330]]), ['sinks', 240], ['gone', 700], ['none', 0]]);
  // ---- the leaf, and now the others keep time with it
  mood('ahead'); put('leafLow', 150); sees('gasp'); sees('blink', s.now() + 1500); sees('on', s.now() + 1640); put('free', 150); take('leaf4'); put('proud', 480);
  const rest = travel - done, times = [460, 400, 360, 330, 310, 300, 300, 300],
    share = times.map((_, i) => Math.round((rest * (i + 1)) / times.length) - Math.round((rest * i) / times.length));
  times.forEach((ms, i) => { const t = s.now(); beat(t, t + ms + 20, ms, i > 0); go(share[i], t + ms * 0.45, 45); stroke('leaf', ms, Math.min(4, 2 + (i >> 1))); });
  // ---- a hand's breadth short; and the old man is not one to bear a grudge
  const here = s.now(); does(here, [['shows', 800], ['there', 420], ['pull1', 560], ['gives', 1300], ['laugh0', 200]]);
  steals(here + 700, [['gone', 400], ...loops(3, [['begs0', 260], ['begs1', 260]]), ...loops(8, [['fed0', 280], ['fed1', 280]]), ['fedLow', 260], ['none', 0]]);
  look('rest'); take('leaf4'); mood('wide'); put('proud', 420); put('row2', 380); take('none'); put('bang', 460); put('low', 140);
  const over = (x: number) => (x >= 31 ? 0 : x >= 24 ? Math.round((31 - x) * 2.45) : DECK - SNOUT);
  while (u > 7) { u--; up = over(u); if (u === 20) mood('ouch'); if (u === 9) mood('back'); put((u >> 1) % 2 ? 'run0' : 'run1', u > 22 ? 66 : 54); }
  put('stretch1', 340); put('stretch2', 170); put('stretch0', 240); put('stretch1', 110); u--; put('stretch2', 280); put('stretch0', 190); u--; put('stretch2', 240); put('stretch1', 160); u--; put('stretch0', 170);
  // ---- theirs
  const won = s.now(); does(won, [
    ...loops(6, [['joy0', 240], ['joy1', 240]]), ...loops(3, [['laugh0', 200], ['laugh1', 200]]), ['shows', 1200], ['read0', 0],
  ]); flag.push([won, 2]); mood('glad'); sees('glad');
  for (let i = 0; i < 9; i++) look(i % 2 ? 'cheers' : 'cheer', false, won + 120 + i * 280);
  for (const t of [60, 1080]) [1, 2, 3, 4, 5, 0].forEach((n, i) => joy.push([won + t + i * 115, n]));
  for (let i = 0; i < 3; i++) { put('won0', 260); put('won1', 260); } put('wonShut', 420); put('won0', 240);
  mood('blink', s.now()); mood('ouch', s.now() + 380); mood('ahead', s.now() + 1100);
  while (u < BOW) { u++; up = over(u); put((u >> 1) % 2 ? 'back0' : 'back1', u > 22 ? 62 : 52); }
  // ---- back to the start, the pennant for whoever is next
  sees('on');
  const home = s.now(), long = Math.max(1700, travel * 95); beat(home, home + long, 640, false, true); go(-done, home + 200, Math.floor((long - 300) / travel));
  for (let t = 0; t < 3; t++) { put('won0', 220); put('won1', 220); } put('won0', 200);
  flag.push([s.now() - 60, 3], [s.now() + 160, 0]); take('oar3'); put('proud', Math.max(60, home + long - s.now()));
  const crab = s.part(), dur = crab.dur, end = dur * 1000, bare = flag[0][0], again = flag.at(-1)![0];
  for (let t = 0, n = 0; t < end; t += 330, n++) if (t < bare || t > again) flag.push([t, n % 2]);

  for (let t = 1500; t < end; t += 2300 + Math.floor(r() * 1900)) {
    const [at, n] = fond.filter((f) => f[0] <= t).sort((p, q) => q[0] - p[0])[0];
    if (n < 3 && !fond.some((f) => f[0] > at && f[0] < t + 300)) fond.push([t, 1], [t + 140, n]);
  } // it blinks

  /* ---- where all that is, and when */
  const flip = (list: Px[]) => (dir > 0 ? list : list.map(flipped)), left = (v: number, w: number) => Math.round(dir > 0 ? S + v : S + span - v - w);
  const tidy = (l: Show[]) => {
    const o = l.map(([t, n]): Show => [Math.floor(t), n]).sort((p, q) => p[0] - q[0]).filter((b, i, a) => b[0] < end && a[i + 1]?.[0] !== b[0]);
    if (!o.length || o[0][0] > 0) o.unshift([0, o.at(-1)?.[1] ?? 0]);
    return o.filter((b, i) => !i || b[1] !== o[i - 1][1]);
  };
  const path = tidy(way), during = (l: readonly { 0: number }[], t: number) => { let k = 0; while (k + 1 < l.length && l[k + 1][0] <= t) k++; return k; };
  /** Something that goes with the boat: its left edge `from` px behind the dragon's nose. */
  const aboard = (list: Px[], from: number, y: number, shows: Show[]): Part => {
    const own = tidy(shows), at = [...new Set([...own, ...path].map((b) => b[0]))].sort((p, q) => p - q);
    return act(flip(list), at.map((t): Beat => [t, left(AHEAD + travel - path[during(path, t)][1] + from, list[0].w), y, own[during(own, t)][1]]), dur);
  };
  const team = Array.from({ length: 9 }, () => who(r, TEAM, { t: LEAF[2] })),
    drummer = who(r, [GOLD[1], GOLD[0], RICE[2], LEAF[1], LEAF[0]], { t: CORAL[1] }), helm = who(r, TEAM, { h: REED[3], H: REED[2], t: LEAF[2] });
  const frame = timber(c), local = crab.beats!, at = [...new Set([...local, ...path].map((b) => b[0]))].sort((p, q) => p - q);
  const mine = at.map((t): Beat => {
    const b = local[during(local, t)], v = AHEAD + travel - path[during(path, t)][1] + b[1] + MID;
    return [t, (dir > 0 ? S + v : S + span - 1 - v) - MID, b[2], b[3]];
  });
  const flown: Beat[] = [[0, left(20, 11), 84, 0], ...blade.map(([t, v, y, n]): Beat => [Math.floor(t), left(v - 5, 11), Math.round(y) - 5, n])];
  const H = c.big || ashore, big = LOVES.map((l) => zongzi(H, 'date', l)), at0 = CARGO + Math.round(H * 0.54) - zmid(H);
  return [
    c.big ? aboard(big, at0, DECK + 4 - H, fond) : act(flip(big), tidy(fond).map(([t, n]): Beat => [t, clampI(left(AHEAD + at0, big[0].w), 0, w - big[0].w), shelf - H, n]), dur),
    aboard(Object.values(he), 55 - POET.x, 28, poem),
    act(flip(marks()), tidy(flag).map(([t, n]): Beat => [t, left(-1, 15), 56, n]), dur),
    aboard(LOOKS.map((l) => ship(c, frame, team, drummer, helm, l)), 0, SHIP.y, crew),
    aboard(baskets(), BASKET - 10, 61, basket), aboard(MOODS.map(head), -1, HEAD_AT - 1, heads), aboard(thrown(), BASKET - 20, 52, pops),
    act(flip(blades()), flown, dur), aboard(threads(), 3 - 20, 26, joy),
    aboard(Object.values(it), 48 - THIEF.x, 94 - THIEF.sea, theft),
    { ...crab, x: mine[0][1], y: mine[0][2], beats: mine },
    aboard(TOOLS.map(tool), BOW - OAR.cx, DECK - OAR.foot, tools), aboard([splash(0, 0), ...[1, 2, 3, 4].flatMap((k) => [splash(k, 0), splash(k, 1)])], BOW - 12, KEEL - 25, wet),
  ];
}
const TEAM: Outfit = [RICE[2], RICE[1], LEAF[2], LEAF[1], LEAF[0]];

/* ------------------------------------------------------- on the far bank */
interface Layers { back: Px; mid: Px; front: Px; near: Px }
/** What a stretch of the bank is: grass, planks on stilts, or nothing, and the river goes on to the hills. */
type Shore = 'grass' | 'planks' | 'open';
interface Scene { l: Layers; parts: Part[]; late: Part[]; r: Dice; shore: Shore[] }
const COATS: Outfit[] = [
  [RICE[2], RICE[1], LEAF[2], '#97A06F', '#7B8456'], [GOLD[1], GOLD[0], RICE[2], LEAF[2], LEAF[1]], [LEAF[3], LEAF[2], RICE[2], REED[1], REED[0]], [JADE[1], JADE[0], RICE[2], REED[2], REED[1]],
  [SKY[1], SKY[0], RICE[2], REED[2], REED[1]], [CORAL[2], CORAL[1], RICE[2], LEAF[2], LEAF[1]], [REED[2], REED[1], LEAF[1], WOOD[1], WOOD[0]],
];
const SMALL = ['buns', 'tuft', 'tails', 'bare', 'cap'] as const;
const dress = (r: Dice): 'shirt' | 'tee' | 'dress' | 'skirt' => pick(r, ['shirt', 'tee', 'tee', 'dress', 'skirt'] as const);
const wear = (r: Dice, more: Partial<Who> = {}): Who => who(r, pick(r, COATS), { a: CORAL[1], h: REED[3], H: REED[2], ...more });
const planks = (s: Scene, from: number, to: number, what: Shore = 'planks') => { for (let x = Math.max(0, from); x < Math.min(s.shore.length, to); x++) s.shore[x] = what; };
/** Upright in the bank, of bamboo. */
const post = (p: Px, x: number, y0: number, y1: number) => {
  for (let y = y0; y <= y1; y++) p.set(x, y, (y - y0) % 9 === 8 ? REED[0] : REED[3]).set(x + 1, y, (y - y0) % 9 === 8 ? REED[0] : REED[2]);
};
const rod = (p: Px, x: number, y: number, long: number) => { for (let i = 0; i < long; i++) p.set(x + i, y, i % 11 === 10 ? REED[0] : REED[2]).set(x + i, y + 1, REED[1]); };
/** Somebody half hidden behind something: the first `rows` rows of them. */
const upTo = (p: Px, rows: number): Px => { const o = new Px(p.w, rows); lay(o, p, 0, 0); return o; };
/** Zongzi are made once for each size. */
const MADE = new Map<string, Px>();
const made = (H: number, fill: Filling = 'none'): Px => { const k = fill + H; let p = MADE.get(k); if (!p) MADE.set(k, (p = zongzi(H, fill))); return p; };
/** Puts one on row `y`, its middle at `x`. It has its line already: only for `near` or a drawing that is finished. */
const stand = (on: Px, H: number, x: number, y: number, fill?: Filling): void => lay(on, made(H, fill), x - zmid(H), y - H);
const COOKED: Record<string, string> = { [LEAF[0]]: '#85874A', [LEAF[1]]: '#85874A', [LEAF[2]]: '#A3A457', [LEAF[3]]: '#C3C27A', [LEAF[4]]: '#DAD9A0', '#445E28': '#6C6D36' };
/** Zongzi hung up by their strings to drain, point down, olive from the pot. 36 wide, the knot at (17, 1). */
function bunch(r: Dice, n: number): Px {
  const p = new Px(36, 42), o = new Px(36, 42), t = pick(r, [FIVE[0], FIVE[2], FIVE[0]]), H = 12, q = made(H),
    at = shuffled(r, [[17, 10], [8, 14], [27, 15], [16, 22], [6, 26], [26, 27]] as const).slice(0, n).sort((a, b) => a[1] - b[1]);
  for (const [x, y] of at) {
    o.line(17, 2, x, y, REED[1]);
    for (let j = 0; j < q.h; j++) for (let i = 0; i < q.w; i++) { const c = q.get(i, q.h - 1 - j); if (c) p.set(x - zmid(H) + i, y + j, COOKED[c] ?? c); }
  }
  o.rect(16, 1, 3, 2, t); lay(o, p, 0, 0);
  return o;
}
const swing = (s: Scene, px: Px, x: number, y: number, amp = 1) => s.parts.push({ type: 'sway', px, x: Math.round(x - px.w / 2), y, amp, dur: T(2.8 + s.r() * 1.8), delay: T(-s.r() * 5) });
/** A thatched roof over [x0, x1], its ragged eave on row `y`. */
function thatch(p: Px, r: Dice, x0: number, x1: number, y: number, h: number, cols = REED): void {
  const m = (x0 + x1) / 2, half = (x1 - x0) / 2, top0 = half * 0.55, nz = noise2(Math.floor(r() * 1e5));
  for (let i = 0; i < h; i++) {
    const hw = Math.round(top0 + (half - top0) * ((i + 1) / h) ** 0.9);
    for (let x = Math.round(m - hw); x <= m + hw; x++) {
      const v = nz(x / 1.7, i / 5);
      p.set(x, y - h + i, i % 5 === 4 ? cols[v < 0.5 ? 0 : 1] : v < 0.3 ? cols[1] : v > 0.74 ? cols[3] : cols[2]);
    }
  }
  for (let x = Math.round(x0); x <= x1; x++) { const k = Math.floor(nz(x / 1.3, 9) * 4); p.vline(x, y, k, cols[k > 2 ? 1 : 2]); }
  p.rect(Math.round(m - top0) - 1, y - h - 2, Math.round(top0 * 2) + 3, 2, cols[1]).hline(Math.round(m - top0) - 1, y - h - 2, Math.round(top0 * 2) + 3, cols[3]);
}
const flames = (s: Scene, x: number, y: number) => [0, 1, 2].forEach((of) => s.late.push({
  type: 'frame',
  px: one([['..a..a.', '.aA.aA.', 'aAYaAYa'], ['...a...', '.a.Aa.a', 'aAaYAaA'], ['.a...a.', '.Aa.aA.', 'aYAaAYa']][of], { a: CORAL[1], A: GOLD[1], Y: GOLD[3] }),
  x, y, of, n: 3, dur: 0.75,
}));

/** The kitchen, 58 wide, on a landing stage: a pot as big as a bath, heaped with zongzi, and the cook with her tongs. */
function kitchen(s: Scene, x0: number): void {
  const { l, r } = s, eave = top - 41, stove = top - 9, cx = x0 + 22;
  planks(s, x0 - 3, x0 + 61);
  for (const x of [x0 + 1, x0 + 54]) post(l.mid, x, eave, top);
  thatch(l.front, r, x0 - 1, x0 + 58, eave, 11);
  for (let y = 0; y < 10; y++) for (let x = -15; x <= 15; x++) l.front.set(cx + x, stove + y, y % 4 === 3 || (x + 15 + (y >> 2) * 4) % 8 === 0 ? ROCK[1] : r() < 0.12 ? ROCK[3] : ROCK[2]);
  l.front.rect(cx - 5, stove + 4, 11, 6, '#5B6654').hline(cx - 4, stove + 3, 9, '#5B6654');
  for (let y = 0; y < 9; y++) {
    const hw = [18, 18, 17, 17, 17, 16, 15, 13, 11][y];
    for (let x = -hw; x <= hw; x++) l.front.set(cx + x, stove - 8 + y, y === 0 ? POT[2] : x < -hw + 4 ? POT[2] : x > hw - 6 ? POT[0] : POT[1]);
  }
  const heap = new Px(48, 40); // what is in it, as far as it looks over the rim
  for (const [x, y, H, fill] of [
    [-9, 24, 12], [10, 25, 12], [1, 22, 17, 'date'], [-12, 33, 13], [12, 33, 13], [0, 34, 13],
  ] as [number, number, number, Filling?][]) stand(heap, H, 24 + x, y, fill);
  lay(l.near, upTo(heap, 29), cx - 24, stove - 8 - 29);
  flames(s, cx - 3, stove + 4); for (const [dx, drift] of [[-9, -5], [9, 6]]) smoke(s.late, cx + dx, stove - 22, { rise: 32, drift, n: 4, dur: 5 + dx / 12, cols: ['#EAF3E8', '#D8E8D8'] });
  s.parts.push({
    type: 'bob',
    px: flipped(person(wear(r, { n: RICE[2] }), {
      head: 'straw', body: 'apron', face: 'laugh', left: 'hip', right: 'reach', beside: 6, line,
      extra: (p) => { p.line(14, 9, 19, 7, WOOD[1]).line(14, 10, 19, 10, WOOD[2]); },
    })),
    x: x0 + 35, y: top - 17, dur: T(1.7 + r() * 0.8), delay: T(-r() * 2),
  });
}
/** What a seller has to say: a red date, or the yolk of an egg. The tail of the balloon points to the left. */
const says = (fill: Filling): Px => new Px(15, 14).sprite([
  '...wwwwwww...', '..wwwwwwwww..', '.wwwwwwwwwww.', '.wwwwwwwwwww.', '.wwwwwwwwwww.', '.wwwwwwwwwww.', '..wwwwwwwww..', '..wwwwwwww...',
  '.www.........', '.w...........',
], { w: RICE[3] }, 1, 1)
  .outline('#A9BFA4')
  .sprite(fill === 'date'
    ? ['.dd.', 'dhdd', 'dddd', 'dddd', '.dd.']
    : ['.yyy.', 'yhyyy', 'yyyyy', 'yyyyo', '.yyo.'], { d: DATE[1], h: fill === 'date' ? DATE[2] : GOLD[3], y: YOLK[1], o: YOLK[0] }, fill === 'date' ? 6 : 5, 2);
/**
 * Sweet or salty? The quarrel of every such day, 122 wide: two stalls, each with its own zongzi for a sign, those who are
 * sure on either side, and somebody in the middle who is not.
 */
function quarrel(s: Scene, x0: number, first: 'date' | 'pork'): void {
  const { l, r } = s, eave = top - 25, loop = 4.4;
  ([first, first === 'date' ? 'pork' : 'date'] as const).forEach((fill, i) => {
    const [, c1, c2] = fill === 'date' ? CORAL : GOLD, x1 = x0 + (i ? 71 : 19), side = (p: Px) => (i ? p : flipped(p));
    for (const x of [2, 28]) post(l.mid, x1 + x, eave, top);
    for (let y = 0; y < 9; y++) for (let x = y < 3 ? 2 - y : 0; x < (y < 3 ? 30 + y : 32); x++) if (y < 7
      || (x % 8 > (y === 8 ? 1 : 0) && x % 8 < (y === 8 ? 6 : 7))) l.front.set(x1 + x, eave - 5 + y, (x >> 3) % 2 ? RICE[y > 6 ? 1 : 2] : y < 2 ? c2 : c1);
    stand(l.near, 27, x1 + 16, eave - 4, fill);
    l.front.rect(x1 - 1, top - 8, 34, 2, WOOD[2]).hline(x1 - 1, top - 8, 34, WOOD[3]).rect(x1, top - 6, 32, 7, RICE[2]).hline(x1, top - 6, 32, c1).hline(x1, top - 1, 32, c2);
    stand(l.near, 13, x1 + (i ? 24 : 8), top - 8, fill);
    s.parts.push({
      type: 'hop',
      px: side(upTo(person(wear(r, { n: RICE[3], t: c1 }), { head: 'scarf', body: 'apron', face: 'left', left: 'reach', right: 'hip', beside: 0, line }), 12)),
      x: x1 + (i ? 1 : 16), y: top - 20, dur: T(2.1 + r() * 0.5), delay: T(-r() * 2),
    });
    s.late.push({ type: 'frame', px: i ? flipped(says(fill)) : says(fill), x: x0 + (i ? 57 : 50), y: top - 35 + i * 2, of: i, n: 2, dur: loop }); // now one has the word, now the other
    const fan = person(wear(r), {
      head: pick(r, ['bare', 'bun', 'buns', 'straw'] as const), body: dress(r), face: 'left', left: pick(r, ['high', 'up'] as const), line,
    }), small = kid(wear(r), { head: pick(r, SMALL), body: 'tee', face: 'laugh', left: 'up', right: 'up', line });
    if (r() < 0.6) s.parts.push({
      type: 'hop', px: side(fan), x: x0 + (i ? 105 : 2), y: top - 16, dur: T(2.6 + r() * 2), delay: T(-r() * 3),
    }); else s.parts.push({ type: 'hop', px: small, x: x0 + (i ? 106 : 4), y: top - 13, dur: T(2.6 + r() * 2), delay: T(-r() * 3) });
  });
  const torn = person(wear(r), { head: pick(r, ['bare', 'bun'] as const), body: dress(r), face: 'left', left: 'hold', right: 'hip', line });
  for (const of of [0, 1]) s.late.push({ type: 'frame', px: of ? flipped(torn) : torn, x: x0 + 53, y: top - 16, of, n: 2, dur: loop });
}
/** One that takes two to carry, 42 wide. */
function carried(s: Scene, x0: number): void {
  const { r } = s, p = new Px(44, 44), bearer = (left: 'up' | 'hip') => person(wear(r), { head: pick(r, ['straw', 'tie'] as const), body: 'tee', face: 'left', left, right: 'fore', line });
  lay(p, bearer('hip'), 1, 26); lay(p, bearer('up'), 28, 26);
  const poles = new Px(44, 44); poles.hline(2, 37, 40, WOOD[3]).hline(2, 38, 40, WOOD[1]).rect(12, 35, 20, 2, REED[2]).hline(12, 35, 20, REED[3]); lay(p, poles.outline(line), 0, 0);
  stand(p, 28, 22, 35, r() < 0.5 ? 'date' : 'pork');
  s.parts.push({ type: 'pace', px: r() < 0.5 ? flipped(p) : p, x: x0, y: top - 42, dur: T(7 + r() * 3), delay: T(-r() * 6) });
}
/** A child with one bigger than its head, 24 wide. */
function proud(s: Scene, x0: number): void {
  const { r } = s, p = new Px(27, 34);
  lay(p, kid(wear(r), {
    head: pick(r, ['bare', 'cap'] as const), body: pick(r, ['tee', 'dress'] as const), face: 'laugh', left: 'up', right: 'up', line,
  }), 7, 19); stand(p, 17, 13, 20, 'date');
  s.parts.push({ type: 'sway', px: p, x: x0, y: top - 32, amp: 2, dur: T(1.8 + r()), delay: T(-r() * 2) });
}
/** A bamboo leaning over, a bunch of them at the end of it, 34 wide. */
function pole(s: Scene, x0: number, flip: boolean): void {
  const { l, r } = s, tall = 46 + Math.floor(r() * 8), at = (x: number) => (flip ? x0 + 33 - x : x0 + x), bend = (k: number) => 4 + 13 * k ** 2;
  for (let i = 0; i <= tall; i++) { const x = at(Math.round(bend(i / tall))); l.mid.set(x, top - i, i % 10 === 9 ? REED[0] : REED[3]).set(x + 1, top - i, i % 10 === 9 ? REED[0] : REED[2]); }
  swing(s, bunch(r, 3 + Math.floor(r() * 3)), at(17) + 1, top - tall);
}
/** At the table where they are wrapped, 50 wide: grandmother, mother and child, leaves in a basin, rice in a tub, and a heap of those that are done. */
function wrapping(s: Scene, x0: number, flip: boolean): void {
  const { l, r } = s, at = (x: number, wd = 1) => (flip ? x0 + 49 - x - (wd - 1) : x0 + x);
  l.mid.rect(at(37, 13), top - 1, 13, 2, REED[1]).hline(at(37, 13), top - 1, 13, REED[3]);
  for (const [x, H, fill] of [[46, 10, 'none'], [40, 14, r() < 0.5 ? 'date' : 'pork']] as [number, number, Filling][]) stand(l.near, H, at(x), top - 1, fill);
  for (const [x, wd] of [[3, 8], [27, 8]]) l.mid.rect(at(x, wd), top - 3, wd, 2, REED[2])
    .hline(at(x, wd), top - 3, wd, REED[3]).set(at(x + 1), top, REED[1]).set(at(x + wd - 2), top, REED[1]).set(at(x + 1), top - 1, REED[1])
    .set(at(x + wd - 2), top - 1, REED[1]);
  const old = person(wear(r, { e: GREY, a: LEAF[2] }), {
    head: 'bun', body: 'sit', face: 'smile', left: 'hold', right: 'fore', beside: 2, line, extra: (p) => { p.sprite(['.g.', 'lgG'], ZPAL, 13, 10); },
  }), mum = person(wear(r), {
    head: 'scarf', body: 'sit', face: 'laugh', left: 'hold', right: 'fore', beside: 2, line,
    extra: (p) => { p.line(13, 11, 16, 7, LEAF[3]).line(13, 12, 16, 8, LEAF[2]); },
  });
  s.parts.push({
    type: 'bob', px: flip ? flipped(old) : old, x: at(0, old.w), y: top - 18, dur: T(1.9 + r()), delay: T(-r() * 2),
  }, { type: 'bob', px: flip ? mum : flipped(mum), x: at(22, mum.w), y: top - 18, dur: T(1.7 + r()), delay: T(-r() * 2) });
  s.parts.push({
    type: 'hop', px: upTo(kid(wear(r), { head: pick(r, SMALL), body: 'tee', face: 'laugh', left: 'up', line }), 11), x: at(13, 13), y: top - 17,
    dur: T(4 + r() * 3), delay: T(-r() * 4),
  });
  l.front.rect(at(12, 15), top - 6, 15, 2, WOOD[2]).hline(at(12, 15), top - 6, 15, WOOD[3]).rect(at(13, 2), top - 4, 2, 5, WOOD[1]).rect(at(24, 2), top - 4, 2, 5, WOOD[1]);
  const tub = at(13, 6), wash = at(20, 6); // white rice; leaves in water
  l.near.rect(tub, top - 9, 6, 3, WOOD[2])
    .hline(tub, top - 8, 6, WOOD[1]).hline(tub, top - 10, 6, RICE[3]).hline(tub + 1, top - 11, 4, RICE[3]).set(tub + 4, top - 10, RICE[1])
    .set(tub + 2, top - 11, CORAL[1]);
  l.near.rect(wash, top - 8, 6, 2, SKY[1])
    .hline(wash, top - 8, 6, SKY[2]).line(wash + 1, top - 9, wash - 1, top - 13, LEAF[3]).line(wash + 3, top - 9, wash + 3, top - 14, LEAF[2])
    .line(wash + 4, top - 9, wash + 7, top - 13, LEAF[3]);
}

const HERBS = ['..ccc..', '..ccc..', '.lgclg.', '.lglGg.', 'lg.lgGg', 'l.glg.g', 'l.lgG.g', '..l.G..', '..l.G..', '..l....'], HPAL = { c: CORAL[1], l: LEAF[4], g: LEAF[3], G: LEAF[2] };
/** A bamboo house on stilts, 46 wide, sweet flag and mugwort at the door: one bundle is just going up. */
function house(s: Scene, x0: number): void {
  const { l, r } = s, eave = top - 31, floor = top - 8;
  planks(s, x0 - 1, x0 + 48);
  for (const x of [3, 13, 31, 41]) l.back.rect(x0 + x, floor, 2, 9, WOOD[1]);
  for (let y = eave; y < floor; y++) for (let x = 0; x < 38; x++) l.back.set(x0 + 4 + x, y, x % 9 === 0 ? REED[1] : ((x >> 1) + (y >> 1)) % 2 ? REED[3] : '#D9CF95');
  l.mid.rect(x0 + 17, floor - 17, 12, 17, '#7B6B48').rect(x0 + 18, floor - 16, 10, 16, '#A9986A').rect(x0 + 18, floor - 16, 10, 3, '#8B7B52'); // the door, open
  l.mid.rect(x0 + 1, floor, 44, 2, WOOD[2]).hline(x0 + 1, floor, 44, WOOD[3]);
  thatch(l.front, r, x0 - 1, x0 + 47, eave, 14, [LEAF[1], LEAF[2], LEAF[3], LEAF[4]]);
  for (const x of [6, 36]) l.mid.rect(x0 + x, floor - 14, 5, 6, '#7B6B48').rect(x0 + x + 1, floor - 13, 3, 4, JADE[3]);
  const herbs = inked(HERBS, HPAL); lay(l.near, herbs, x0 + 9 + 1, eave + 3);
  for (let i = 0; i < 4; i++) l.front.hline(x0 + 19 - (i >> 1), floor + 2 + i * 2, 8 + (i >> 1) * 2, i % 2 ? WOOD[1] : WOOD[3]); // the steps
  s.parts.push({
    type: 'bob',
    px: person(wear(r), { head: pick(r, ['bun', 'bare', 'scarf'] as const), body: dress(r), face: 'smile', left: 'up', right: 'down', line }),
    x: x0 + 28, y: floor - 17, dur: T(2 + r()), delay: T(-r() * 2),
  });
  swing(s, herbs, x0 + 31.5, eave + 2);
  if (r() < 0.6) s.parts.push({
    type: 'hop', px: kid(wear(r), { head: pick(r, SMALL), body: 'tee', face: 'laugh', left: 'up', line }), x: x0 + 3, y: top - 13,
    dur: T(4 + r() * 3), delay: T(-r() * 4),
  });
}

const SACHETS = [
  [
    '...s...', '...s...', '.cc.cc.', 'cCcccCc', 'cccyccc', '.ccccc.', '..ccc..', '...c...', '...t...', '..t.t..', '..t.t..',
  ], ['...s...', '...s...', '...c...', '..cCc..', '..cyc..', '.cCccc.', '.ccccc.', 'ccccccc', '...t...', '..t.t..', '..t.t..'],
  [
    '...s...', '...s...', '..ccc..', '..cCc..', '...y...', '..ccc..', '.cCccc.', '.ccccc.', '..ccc..', '..t.t..', '..t.t..',
  ], ['...s...', '...s...', '.c...c.', '.ccccc.', 'cCkckcc', 'ccccccc', 'ccyyycc', '.ccccc.', '...t...', '..t.t..', '..t.t..'],
];
/** Scent sachets for the children, 42 wide: hearts, zongzi, gourds and tigers on two rods. */
function sachets(s: Scene, x0: number): void {
  const { l, r } = s, high = top - 38, tint: [string, string, string][] = [
    [CORAL[1], CORAL[2], GOLD[1]], [GOLD[1], GOLD[2], CORAL[1]], [SKY[1], SKY[2], GOLD[1]], [LEAF[2], LEAF[3], CORAL[1]], [RICE[1], RICE[3], SKY[0]],
  ];
  for (const x of [2, 38]) post(l.mid, x0 + x, high, top);
  rod(l.mid, x0, high + 1, 42); rod(l.mid, x0 + 2, high + 16, 38);
  let k = Math.floor(r() * 5), f = Math.floor(r() * 4);
  for (const [y, xs] of [[high + 2, [8, 17, 26, 34]], [high + 17, [12, 21, 30]]] as const) for (const x of xs) {
    const [c, C, t] = tint[k++ % 5];
    swing(s, inked(SACHETS[f++ % 4], { c, C, t, y: GOLD[2], k: DARK, s: REED[1] }), x0 + x + 0.5, y);
  }
  s.parts.push({
    type: 'bob',
    px: upTo(person(wear(r), { head: pick(r, ['bun', 'buns', 'straw'] as const), body: 'shirt', face: 'smile', left: 'hip', right: 'fore', line }), 14),
    x: x0 + 14 + Math.floor(r() * 6), y: top - 20, dur: T(1.9 + r()), delay: T(-r() * 2),
  });
  l.front.rect(x0 + 4, top - 7, 34, 8, LEAF[3]);
  for (let x = 0; x < 34; x++) l.front.vline(x0 + 4 + x, top - 7, 8, (x >> 2) % 2 ? RICE[2] : LEAF[3])
    .set(x0 + 4 + x, top - 7, WOOD[3]).set(x0 + 4 + x, top - 6, WOOD[1])
    .set(x0 + 4 + x, top + 1 - ((x % 4) % 3 ? 0 : 1), (x >> 2) % 2 ? RICE[1] : LEAF[2]);
  for (const x of [7, 14, 21, 28]) l.near.rect(x0 + x, top - 9, 5, 2, pick(r, [FIVE[0], FIVE[1], FIVE[2], LEAF[3]])).set(x0 + x + 2, top - 10, RICE[3]);
}

/** Five colours of thread round a child's wrist, 34 wide. */
function threading(s: Scene, x0: number, flip: boolean): void {
  const { l, r } = s, at = (x: number, wd = 1) => (flip ? x0 + 33 - x - (wd - 1) : x0 + x);
  l.mid.rect(at(2, 9), top - 3, 9, 2, REED[2]).hline(at(2, 9), top - 3, 9, REED[3]).rect(at(3, 1), top - 1, 1, 2, REED[1]).rect(at(9, 1), top - 1, 1, 2, REED[1]);
  const old = person(wear(r, { e: GREY, a: CORAL[1] }), {
    head: pick(r, ['bun', 'bare'] as const), body: 'sit', face: 'smile', left: 'hold', right: 'fore', beside: 6, line,
    over: (p) => { FIVE.forEach((c, i) => p.set(14 + i, 10 + (i % 2), c)); p.set(15, 12, FIVE[0]).set(16, 13, FIVE[1]).set(15, 14, FIVE[2]); },
  });
  s.parts.push({ type: 'bob', px: flip ? flipped(old) : old, x: at(0, old.w), y: top - 18, dur: T(2 + r()), delay: T(-r() * 2) });
  const k = kid(wear(r), {
    head: pick(r, SMALL), body: pick(r, ['tee', 'dress'] as const), face: pick(r, ['smile', 'laugh'] as const), left: 'fore', right: 'down', line,
  }); lay(l.near, flip ? flipped(k) : k, at(18, 13), top - 13);
  const spools = new Px(8, 6);
  [[0, FIVE[0]], [3, FIVE[1]], [1.5, FIVE[2]]].forEach(([dx, c], i) => spools.rect(2 + Math.round(+dx), i === 2 ? 1 : 3, 2, 2, c as string)); lay(l.near, spools.outline(line), at(27, 8), top - 4);
}

/** A clump of bamboo with its feathers hanging over, `h` high. */
function bamboo(s: Scene, x: number, h: number): void {
  const { l, r } = s, p = new Px(64, h + 12), stems = 6;
  for (let i = 0; i < stems; i++) {
    const lean = (i - (stems - 1) / 2) / (stems / 2), tall = h * (0.72 + r() * 0.28), far = lean * (13 + r() * 6) + (r() - 0.5) * 4;
    for (let y = 0; y <= tall; y++) {
      const k = y / tall, X = 32 + (i - 2.5) * 1.3 + far * k ** 2.4, Y = h + 8 - y + Math.round(6 * Math.max(0, k - 0.8) ** 1.2 * 5);
      if (y < tall * 0.62) l.back.set(x - 32 + X, top - tall + tall - y, y % 8 === 7 ? LEAF[1] : i % 2 ? LEAF[3] : LEAF[2]);
      if (k > 0.34 && y % 2 === 0) for (const side of [-1, 1]) if (r() < 0.86) {
        const len = 3 + Math.floor(r() * 4), c = pick(r, k > 0.75 ? [LEAF[3], LEAF[4], LEAF[3]] : [LEAF[2], LEAF[3], LEAF[1], LEAF[4]]);
        for (let j = 0; j < len; j++) p.set(X + side * (j + 1), Y + Math.round(j * 0.7) + (r() < 0.2 ? 1 : 0), c);
      }
    }
  }
  const b = p.bbox(), o = new Px(b.x1 - b.x0 + 3, b.y1 - b.y0 + 3); lay(o, p, 1 - b.x0, 1 - b.y0); o.outline((c) => (c === LEAF[1] ? LEAF[1] : c === LEAF[4] ? LEAF[3] : LEAF[2]));
  s.parts.push({ type: 'sway', px: o, x: x - 32 + b.x0 - 1, y: top - h - 8 + b.y0 - 1, amp: 2, dur: T(4 + r() * 2), delay: T(-r() * 5) });
}
/** What the old poet's songs are full of: orchids in their long leaves, and mugwort beside them. 34 wide. */
function orchids(s: Scene, x0: number): void {
  const { r } = s, p = new Px(40, 34), herb = new Px(40, 34), at = r() < 0.5 ? 14 : 25, side = at < 20 ? 1 : -1;
  for (const [dx, tall, lean] of [
    [-1, 15, -1.5], [2, 13, 1.7], [-3, 11, -2.6], [3, 9, 2.9], [0, 17, 0.5], [1, 12, -0.8],
  ]) for (let i = 0; i <= tall * 1.25; i++) {
    const k = i / (tall * 1.25), x = at + dx * 0.6 + lean * 5 * k ** 1.7, y = 32 - tall * Math.sin(k * 2.1);
    p.set(x, y, k > 0.75 ? LEAF[4] : LEAF[3]).set(x + 1, y, LEAF[2]);
  }
  for (const [x1, y1, bent] of [[-9, 9, -1], [1, 5, 1], [9, 11, 1]]) {
    p.line(at, 28, at + x1 * 0.7, y1 + 8, REED[2]).line(at + x1 * 0.7, y1 + 8, at + x1, y1 + 3, REED[2]);
    p.sprite(ORCHID, ORCHIDS, at + x1 - 2, y1).sprite(['.o.', 'oqO', '.o.'], ORCHIDS, at + Math.round(x1 * 0.75) + bent * 2 - 1, y1 + 7);
  }
  for (let n = 0; n < 3; n++) {
    const x = at + side * (13 + n * 3) - 1, tall = 15 + ((n * 7 + Math.floor(r() * 4)) % 9);
    for (let i = 0; i < tall; i++) {
      const y = 32 - i, X = x + Math.round(side * (i / 9) ** 2 * 0.6);
      herb.set(X, y, '#7F9A62');
      if (i > 3 && i % 3 === 0) { const wd = i > tall - 5 ? 1 : 2; for (let k = 1; k <= wd; k++) herb.set(X - k, y - k + 1, '#A9BF8C').set(X + k, y - k + 1, '#C3D3AC'); }
    }
  }
  lay(p, herb.outline('#6E8755'), 0, 0);
  const o = new Px(40, 34); lay(o, p, 0, 0); o.outline(his);
  s.parts.push({ type: 'sway', px: o, x: x0, y: top - 32, amp: 1, dur: T(3.6 + r() * 2), delay: T(-r() * 4) });
}

/* ------------------------------------------------------------ on the river */
const BIRD = ['.oo.....', 'ookk....', '..kk....', '.kKk....', '.kkKkk..', '.kkkKkk.', '..kkkkk.', '..o.o...'],
  WINGS = ['k..oo..k', 'kkookkkk', '.kkkkkk.', '..kKkk..', '..kkkk..', '..kkkk..', '...kk...', '..o.o...'];
/** The old fisherman, who stops his raft and hears the poet out, his cormorants with him. He looks to the left; 48 wide, the raft is on row 28 of it. */
function raft(r: Dice): Px {
  const p = new Px(54, 40), k = { o: GOLD[1], k: '#5A665C', K: '#7E8B7F' };
  for (let x = 0; x < 48; x++) {
    const up = x < 9 ? Math.round(((9 - x) / 9) ** 1.6 * 5) : 0;
    p.vline(3 + x, 29 - up, 3, x % 12 === 11 ? REED[0] : REED[2]).set(3 + x, 29 - up, x % 12 === 11 ? REED[1] : REED[3]).set(3 + x, 31 - up, REED[1]);
  }
  p.sprite(r() < 0.5 ? BIRD : WINGS, k, 9, 20).sprite(BIRD, k, 40, 21, { flip: true });
  p.rect(18, 23, 7, 6, REED[1]).hline(18, 23, 7, REED[3]).hline(18, 26, 7, REED[2]).hline(19, 22, 5, SKY[2]); // the creel
  for (let i = 0; i < 31; i++) p.set(38 - Math.round(i * 0.12), 4 + i, i % 8 === 7 ? REED[0] : REED[2]);
  p.outline(line);
  lay(p, person(wear(r, { e: MIST[1] }), {
    head: 'straw', body: 'robe', face: 'left', left: 'hold', right: 'fore',
    extra: (q) => q.sprite(['wwwwww', 'wwwwW.', '.wwwW.', '.wwW..', '..w...'], { w: MIST[2], W: MIST[1] }, 3, 9),
    line: (c) => (MIST.includes(c) ? his(c) : line(c)),
  }), 24, 12);
  p.hline(1, 32, 9, RICE[3]).hline(14, 33, 12, JADE[4]).hline(33, 32, 16, RICE[3]);
  return p;
}
/** A sampan with nothing but zongzi in it, 44 wide, the water on row 33; and he who throws them to the poet, as it is done to this day. */
function laden(r: Dice): Px {
  const p = new Px(48, 38), h = new Px(48, 38);
  lay(p, person(wear(r), { head: 'straw', body: 'shirt', face: 'laugh', left: 'high', right: 'fore', line }), 30, 13);
  for (let i = 0; i < 30; i++) p.set(43 - Math.round(i * 0.1), 5 + i, i % 8 === 7 ? REED[0] : REED[2]);
  for (const [x, y, H, fill] of [[9, 28, 15], [28, 28, 15], [18, 29, 22, r() < 0.5 ? 'date' : 'pork']] as [number, number, number, Filling?][]) stand(p, H, x, y, fill);
  for (let x = 0; x < 44; x++) {
    const k = Math.abs(x - 21.5) / 22, y = 26 - Math.round(5 * k ** 3), b = 33 - Math.round(4 * k ** 5);
    for (let Y = y; Y <= b; Y++) h.set(2 + x, Y, Y === y ? WOOD[3] : Y === b ? WOOD[0] : (Y - y) % 3 === 0 ? WOOD[1] : WOOD[2]);
  }
  lay(p, h.outline(line), 0, 0);
  p.hline(3, 34, 12, RICE[3]).hline(12, 35, 18, JADE[4]).hline(30, 34, 13, RICE[3]);
  return p;
}
/** One on its way from his hand into the river, from the corner of the sampan's drawing. */
function throwing(s: Scene, x: number, y: number, turn: boolean): Part[] {
  const dur = T(3.4 + s.r() * 1.2), small = made(10), ring = one(['.w..w..w.', 'w.w.w.w.w', '.wwwwwww.'], { w: RICE[3] }), wide = one(['www....www', '...wwww...'], { w: RICE[3] });
  return ([
    [small, 28, 4], [small, 28, 4], [small, 17, -5], [small, 6, -5], [small, -3, 3], [small, -7, 17], [ring, -8, 30], [wide, -9, 33],
  ] as [Px, number, number][]).map(([px, dx, dy], of): Part => ({ type: 'frame', px: turn ? flipped(px) : px, x: turn ? x + 48 - dx - px.w : x + dx, y: y + dy, of, n: 10, dur }));
}
const FLOWER = ['...P...', '.P.p.P.', '.PpPpP.', 'PpPyPpP', '.PpppP.', '...g...'], FROG = ['.gg..gg.', '.kg..kg.', 'gggggggg', 'glllllgg', '.gllllg.', 'gg.gg.gg'];
/** Lotus in the shallows: leaves on stalks, a flower or a bud between them, now and then a frog. About 32 wide, the water on row 24. */
function lotus(s: Scene, x0: number, y: number): void {
  const { r, parts, late } = s, p = new Px(36, 32), stalks = new Px(36, 32), n = 3 + Math.floor(r() * 2);
  const xs = shuffled(r, [5, 13, 21, 29]).slice(0, n).sort((a, b) => a - b); let seat: [number, number] | undefined;
  xs.forEach((x, i) => {
    const tall = 6 + Math.floor(r() * 12), hw = 4 + Math.floor(r() * 3), Y = 25 - tall;
    stalks.line(x, Y + 2, x + (i % 2 ? 1 : -1), 27, LEAF[2]);
    if (i === 1) {
      const bud = r() < 0.4;
      p.sprite(bud ? ['.P.', 'PpP', 'PpP', '.g.'] : FLOWER, { P: '#F7C9CB', p: '#EFA5AC', y: GOLD[2], g: LEAF[2] }, x - (bud ? 1 : 3), Y - (bud ? 3 : 4));
      return;
    }
    const tip = i % 2 ? 1 : -1;
    for (let X = -hw; X <= hw; X++) {
      const d = Math.round(2.6 * Math.sqrt(1 - (X / (hw + 0.5)) ** 2)), m = Y + Math.round((X * tip) / 5);
      p.vline(x + X, m - d, d * 2 + 1, X * tip < -1 ? LEAF[3] : LEAF[4]).set(x + X, m + d, LEAF[2]);
      if (X && Math.abs(X) % 3 === 0) p.set(x + X, m, LEAF[3]);
    }
    p.set(x, Y, LEAF[2]);
    seat ??= [x, Y - 2];
  });
  p.outline((k) => (LEAF.includes(k) ? LEAF[1] : line(k))); for (let i = 0; i < p.d.length; i++) p.d[i] ??= stalks.d[i];
  p.hline(2, 27, 9, RICE[3]).hline(18, 28, 11, JADE[4]);
  parts.push({ type: 'sway', px: p, x: x0, y: y - 26, amp: 1, dur: T(3.4 + r() * 2), delay: T(-r() * 4) });
  if (seat && r() < 0.65) late.push({
    type: 'hop', px: inked(FROG, { g: LEAF[2], l: LEAF[4], k: DARK }), x: x0 + seat[0] - 5, y: y - 26 + seat[1] - 6, dur: T(3.2 + r() * 3),
    delay: T(-r() * 3),
  });
}
const DUCK = ['......www..', '.....wwkwoo', '......www..', 'v.v...ww...', 'vwwv.wwww..', '.vwwwwwww..', '..wwwwwww..', '...wwwww...'],
  CHICK = ['...yy..', '..yykoo', 'y.yyy..', 'yyyyy..', '.yyyy..'];
/** Ducks in a great hurry, wings out: they have got hold of one, on its leaf, and a small one rides along. 62 wide. */
function ducks(r: Dice): Px {
  const p = new Px(66, 26), k = { w: RICE[2], v: RICE[0], k: DARK, o: GOLD[1], y: GOLD[2] }, d = new Px(66, 26);
  d.sprite(CHICK, k, 27, 17).sprite(DUCK, k, 38, 14).sprite(DUCK, k, 52, 15).outline(line);
  for (let x = -12; x <= 12; x++) {
    const h = Math.round(2.4 * Math.sqrt(1 - (x / 12.5) ** 2));
    p.vline(13 + x, 21 - (h >> 1), h + 1, x % 4 ? LEAF[3] : LEAF[4]).set(13 + x, 21 + h - (h >> 1), LEAF[2]);
  }
  p.line(24, 19, 40, 21, CORAL[1]); stand(p, 17, 13, 21, r() < 0.5 ? 'date' : 'pork'); lay(p, d, 0, 0);
  for (const [x, y, wd] of [[1, 23, 9], [14, 24, 10], [27, 22, 6], [38, 23, 11], [51, 24, 12]]) p.hline(x, y, wd, RICE[3]);
  return p;
}

/* --------------------------------------------------------------- the strip */
type Act = 'quarrel' | 'kitchen' | 'wrapping' | 'carried' | 'proud' | 'pole' | 'house' | 'sachets' | 'threads' | 'bamboo' | 'orchids';
/** How much of the bank each takes. */
const ROOM: Record<Act, number> = { quarrel: 128, kitchen: 64, wrapping: 56, carried: 50, proud: 32, pole: 38, house: 52, sachets: 48, threads: 40, bamboo: 34, orchids: 40 };
/** The zongzi first, then the rest of the day; and what fills a long bank, again and again. */
const FIRST: Act[] = ['quarrel', 'kitchen'], THEN: Act[] = ['carried', 'proud', 'pole', 'wrapping'],
  ELSE: Act[] = ['bamboo', 'sachets', 'house', 'orchids', 'threads'],
  AGAIN: Act[] = ['bamboo', 'pole', 'house', 'orchids', 'kitchen', 'carried', 'proud', 'wrapping', 'sachets', 'threads', 'bamboo'];
type Float = 'raft' | 'laden' | 'lotus';
const WIDE: Record<Float, number> = { raft: 60, laden: 62, lotus: 42 };
/** From the longest boat to the shortest: the widest that fits is taken. */
const CREWS: Crew[] = [
  { n: 4, drum: true, steers: true, big: 56 }, { n: 3, drum: true, steers: true, big: 56 }, { n: 3, drum: true, steers: false, big: 54 }, { n: 2, drum: true, steers: false, big: 50 }, { n: 3, drum: false, steers: false, big: 50 }, { n: 2, drum: false, steers: false, big: 48 }, { n: 2, drum: false, steers: false, big: 42 },
  { n: 2, drum: true, steers: false, big: 0 }, { n: 3, drum: false, steers: false, big: 0 }, { n: 2, drum: false, steers: false, big: 0 },
];
function raceStrip(w: number, seed: number): Strip {
  const r = rng(seed), layer = () => new Px(w, RACE_H),
    s: Scene = { l: { back: layer(), mid: layer(), front: layer(), near: layer() }, parts: [], late: [], r, shore: new Array<Shore>(w).fill('grass') },
    { l, parts, late, shore } = s;
  // ---- the boat and its stretch of the river: as many aboard as there is room for
  const travel = w < 130 ? 5 : w < 190 ? 8 : 14, most = w < 260 ? w - 1 : Math.min(w * 0.42 + 84, 242),
    c = CREWS.find((k) => AHEAD + travel + longOf(k) <= most) ?? CREWS.at(-1)!, span = AHEAD + travel + longOf(c);
  const dir = r() < 0.5 ? 1 : -1, S = clampI((w - span) * (0.5 + (r() - 0.5) * 0.9), 0, w - span), v = (x: number) => (dir > 0 ? S + x : S + span - 1 - x);
  // behind the bow and behind the big zongzi nothing is going on: that is where the race is won
  const tight = w < 130, ashore = tight ? 42 : 48, shelf = tight ? 49 : G + 5, calm = [v(0), v(AHEAD + travel + CARGO + 4 + Math.round((c.big || ashore) * 1.08))].sort((p, q) => p - q);

  // ---- who is where on the bank, in a different order each time
  const sides = [{ a: 0, b: calm[0] + 6, acts: [] as Act[] }, { a: calm[1] - 4, b: w, acts: [] as Act[] }];
  const free = (k: (typeof sides)[number]) => k.b - k.a - k.acts.reduce((n, a) => n + ROOM[a], 0);
  const settle = (what: Act): boolean => {
    const [side] = sides.filter((k) => free(k) >= ROOM[what] * 1.12).sort((p, q) => free(q) - free(p));
    side?.acts.push(what);
    return side !== undefined;
  };
  if (w < 230) settle(pick(r, ['bamboo', 'orchids']));
  else { const then = shuffled(r, THEN), rest = shuffled(r, ELSE); [...FIRST, then[0], rest[0], then[1], rest[1], rest[2], then[2], rest[3], then[3], rest[4]].forEach(settle); }
  while (w >= 230 && shuffled(r, AGAIN).filter(settle).length > 0);
  for (const { a, b, acts } of sides) {
    const twins = (list: Act[]) => list.filter((k, i) => k === list[i + 1] || k === list[i + 2]).length;
    const order = Array.from({ length: 12 }, () => shuffled(r, acts)).sort((p, q) => twins(p) - twins(q))[0], xs = spread(r, order.map((k) => ROOM[k]), a, b, 0.3);
    order.forEach((what, i) => {
      const x = xs[i];
      if (what === 'quarrel') quarrel(s, x + 3, r() < 0.5 ? 'date' : 'pork');
      else if (what === 'kitchen') kitchen(s, x + 3);
      else if (what === 'carried') carried(s, x + 4);
      else if (what === 'proud') proud(s, x + 3);
      else if (what === 'pole') pole(s, x + 2, r() < 0.5);
      else if (what === 'wrapping') wrapping(s, x + 2, r() < 0.5);
      else if (what === 'house') house(s, x + 2);
      else if (what === 'sachets') sachets(s, x + 2);
      else if (what === 'threads') threading(s, x + 2, r() < 0.5);
      else if (what === 'bamboo') bamboo(s, x + 16, 50 + Math.floor(r() * 12));
      else orchids(s, x);
    });
  }

  if (!c.big && tight) { // no room for it beside the poet, so it stands over him, on a scaffold
    const m = clampI(v(AHEAD + CARGO + Math.round(ashore * 0.54)), zmid(ashore), w - zmid(ashore));
    for (const x of [-24, -9, 7, 22]) post(l.mid, m + x, shelf, top); l.back.line(m - 22, shelf + 3, m - 8, top - 1, REED[2])
      .line(m + 8, shelf + 3, m + 22, top - 1, REED[2]); rod(l.front, m - 28, shelf - 2, 57);
  }

  // ---- the river, and the bank along the back of it
  const px = layer(), nz = noise2(seed * 31 + 9);
  for (let x = 0; x < w; x++) for (let y = LINE - 6; y < RACE_H; y++) {
    if (y < LINE - 2 && nz(x / 9, y * 1.7) * 9 > (y - LINE + 8) * 1.1) continue; // where there is no bank it thins out into the haze
    const deep = (y - LINE) / (RACE_H - LINE), v0 = nz(x / (10 + deep * 14), y * 0.9 + 20);
    px.set(x, y, v0 > 0.72 ? JADE[4] : v0 > 0.58 ? JADE[3] : v0 < 0.24 - deep * 0.04 ? JADE[1] : deep < 0.25 ? JADE[3] : JADE[2]);
  }
  for (let x = 0; x < w; x++) {
    const low = LINE - 2 + Math.round(nz(x / 13, 70) * 3);
    if (shore[x] === 'grass') {
      for (let y = G; y <= low; y++) px.set(x, y, y === G ? LEAF[3] : y < G + 2 ? LEAF[4] : y === low ? ROCK[1] : y > low - 3 ? (nz(x / 3, y) > 0.55 ? ROCK[3] : ROCK[2]) : LEAF[5]);
      if (r() < 0.2) l.near.vline(x, top - Math.floor(r() * 2), 2, r() < 0.5 ? LEAF[3] : LEAF[2]);
      px.set(x, low + 1, JADE[1]);
    }
    else if (shore[x] === 'planks') {
      px.set(x, G, WOOD[3]).set(x, G + 1, x % 8 === 0 ? WOOD[1] : WOOD[2]).set(x, G + 2, WOOD[1]);
      for (let y = G + 3; y < LINE + 2; y++) if ((x * 5 + y * 3) % 7 < 4) px.set(x, y, JADE[1]);
      if (x % 13 < 2) for (let y = G + 3; y < LINE + 5; y++) px.set(x, y, x % 13 ? WOOD[0] : WOOD[1]);
    }
  }
  for (const p of [l.back, l.mid, l.front]) p.outline(line);
  for (const p of [l.back, l.mid, l.front, l.near]) lay(px, p, 0, 0);

  // ---- on the water beside the race
  const river: Part[] = [], beside = [{ a: 1, b: S - 4, on: [] as Float[] }, { a: S + span + 4, b: w - 1, on: [] as Float[] }];
  const cargo = beside[beside[0].b - beside[0].a > beside[1].b - beside[1].a ? 0 : 1]; // one boat with zongzi, on the longer side
  for (const side of beside) {
    let room = side.b - side.a - 6;
    for (const k of [
      ...(side === cargo ? ['laden' as Float] : []), ...shuffled(r, ['raft', 'lotus', 'lotus'] as Float[]),
      ...shuffled(r, ['lotus', 'raft', 'lotus', 'lotus'] as Float[]), ...shuffled(r, ['raft', 'lotus', 'laden', 'lotus'] as Float[]),
    ]) if (room >= WIDE[k] * 1.15) { side.on.push(k); room -= WIDE[k] * 1.15; }
    const xs = spread(r, side.on.map((k) => WIDE[k]), side.a, side.b, 0.3);
    side.on.forEach((k, i) => {
      const y = 84 + Math.floor(r() * 7), turn = k === 'raft' ? side === beside[0] : r() < 0.5, x = xs[i] + (k === 'laden' && !turn ? 10 : 3);
      if (k === 'lotus') { lotus(s, x, y + 3); return; }
      const [p, wl] = k === 'raft' ? [raft(r), 31] : [laden(r), 33];
      river.push({ type: 'bob', px: turn ? flipped(p) : p, x, y: y - wl, dur: T(3.6 + r() * 2.4), delay: T(-r() * 3) });
      if (k === 'laden') river.push(...throwing(s, x, y - wl, turn));
    });
  }
  // ---- in front of all of it: leaves flat on the water, a flower here and there, glints, and where it is wide enough ducks that have had enough
  for (let i = 0, n = Math.max(2, Math.round(w / 64)); i < n; i++) {
    let x = clampI(((i + r() * 0.8) * w) / n, 2, w - 14);
    for (let k = 0, all = 1 + Math.floor(r() * 3); k < all && x < w - 13; k++) {
      const wd = 7 + Math.floor(r() * 5), y = 95 + Math.floor(r() * 5);
      px.hline(x + 1, y - 1, wd - 2, LEAF[4]).hline(x, y, wd, LEAF[3]).hline(x + 1, y + 1, wd - 2, LEAF[2]).set(x + (wd >> 1), y + 1, JADE[2]).set(x + (wd >> 1) + 1, y, JADE[2]);
      if (r() < 0.14) river.push({
        type: 'bob', px: inked(['.P.P.', 'PpypP', '.ppp.'], { P: '#F7C9CB', p: '#EFA5AC', y: GOLD[2] }), x: x + 1, y: y - 5, dur: T(2.6 + r() * 2),
        delay: T(-r() * 3),
      });
      x += wd + 2 + Math.floor(r() * 5);
    }
  }
  for (let i = 0; i < clampI(w / 60, 3, 22); i++) late.push({
    type: 'blink', px: one([['aaaa..', '..aaaa'], ['aaaaa'], ['aaa...', '....aa']][i % 3], { a: RICE[3] }), x: Math.floor(r() * (w - 8)),
    y: LINE + 4 + Math.floor(r() * 26), dur: T(2.4 + r() * 3), delay: T(-r() * 4),
  });
  const flock: Part[] = [];
  if (w >= 420) for (let i = 0; i < Math.max(1, Math.round(w / 800)); i++) {
    const p = ducks(r), x = clampI(w * (0.1 + r() * 0.7), 0, Math.max(0, w - 68));
    flock.push({
      type: 'cross', px: dir > 0 ? flipped(p) : p, x, y: RACE_H - 26, from: dir > 0 ? w - x + 4 : -x - 70, to: dir > 0 ? -x - 70 : w - x + 4, rise: 0,
      dur: Math.round(24 + w / 30), delay: T(-r() * 20),
    });
  }

  const high = c.big || ashore, spot = v(AHEAD + (travel >> 1) + CARGO + Math.round(high * 0.54)),
    warm = c.big ? spot : clampI(spot, zmid(high), w - zmid(high)), foot = c.big ? DECK + 4 : shelf; // it has just come out of the pot
  for (const [dx, drift, dur] of [[-5, -7, 5.6], [4, 8, 6.4]]) smoke(late, warm + dx, foot - Math.round(high * 0.8), {
    rise: Math.round(high * 0.62), drift, n: 4, dur, cols: ['#DDECE0', '#CFE4D5'],
  });

  const race = racing(c, S, span, dir, travel, seed, w, ashore, shelf), nose = AHEAD + (travel >> 1) - 2,
    box = boxOf(w, RACE_H, Math.min(v(nose), v(nose + 83)), HEAD_AT - 16, Math.max(v(nose), v(nose + 83)), KEEL + 2);
  return { px, landmark: box[0] + 42, box, parts: [...parts, ...late, ...river, ...race, ...flock] };
}

/* ------------------------------------------------------------- the hills */
const SHORE = 100; // how high the far river reaches, from the bottom
const FAR = {
  away: ['#E4F0E2', '#D8E9D7', '#CFE3CF'], mid: ['#D2E6D0', '#BFDABF', '#B1D0B3'], near: ['#BBD9B6', '#A5CAA3', '#94BC94'], cliff: '#EEF4E8',
  river: '#D9EDDC', deep: '#C3DFC8', light: '#EDF7EC', reeds: ['#B4D08E', '#9FC078', '#8BAE68'],
};
/** A hill of limestone as they stand along the river there: steep on all sides, round on top, bare rock where nothing holds on. */
function karst(px: Px, r: Dice, cx: number, base: number, hw: number, h: number, [light, mid, dark]: string[]): void {
  const nz = noise2(Math.floor(r() * 1e6)), e = 1.9 + r() * 1.1, off = (r() - 0.5) * 0.5;
  for (let x = -hw; x <= hw; x++) {
    const t = x / (hw + 0.5), k = Math.abs(t + off * (1 - t * t)), y0 = Math.round(h * Math.max(0, 1 - k ** e) ** 0.72 + (nz(x / 4, 1) - 0.5) * 4);
    for (let y = 0; y < y0; y++) { // y from the water up
      const v = nz(x / 2.6 + 40, y / 7), side = t + (nz(x / 6, y / 9 + 30) - 0.5) * 0.7;
      px.set(cx + x, base - 1 - y, y === y0 - 1
        ? (t < 0.1 ? light : mid)
        : v > 0.79 && y > h * 0.2 && side < 0.3 ? FAR.cliff : side < -0.12 ? (v < 0.24 ? mid : light) : side < 0.38 ? (v < 0.2 ? dark : mid) : v > 0.7 ? mid : dark);
    }
  }
}
/** The other boat, a long way behind. 38 wide, on the water at row 13. */
const RIVAL = [
  '.yy.............................g.....', 'yggy...........................gg.....', 'kgggy..........................g......',
  'ggggy...h..h..h..h..h..h..h...gg......', '..ggy...s..s..s..s..s..s..s...g.......', '..gggyyywyywyywyywyywyywyyyyyyg.......',
  '...ggggggggggggggggggggggggggg........', '....yyyyyyyyyyyyyyyyyyyyyyyyy.........',
];
function raceBack(w: number, seed: number): Px {
  const r = rng(seed * 23 + 11), h = BACKDROP_H, px = new Px(w, h), sea = h - SHORE;
  // where the river comes out between the hills, and the sun over it
  const mouth = clampI(w * (0.25 + r() * 0.5), 26, w - 26), half = clampI(w * 0.09, 14, 40), sun = clampI(mouth + (r() - 0.5) * half, 14, w - 14), sy = sea - 40 - Math.floor(r() * 16);
  px.disc(sun + 0.5, sy + 0.5, 15, '#FBF3CF55').disc(sun + 0.5, sy + 0.5, 11, '#FAEFC099').disc(sun + 0.5, sy + 0.5, 8, '#FCEFB8');
  const row = (pal: string[], gap: [number, number], wide: [number, number], high: [number, number], clear: number) => {
    const list: [number, number, number][] = [];
    for (let x = -wide[0] + Math.floor(r() * gap[1]); x < w + wide[0]; x += gap[0] + Math.floor(r() * (gap[1] - gap[0]))) {
      const hw = wide[0] + Math.floor(r() * (wide[1] - wide[0]));
      if (Math.abs(x - mouth) > clear + hw) list.push([x, hw, high[0] + Math.floor(r() ** 1.3 * (high[1] - high[0]))]);
    }
    for (const [x, hw, tall] of shuffled(r, list)) karst(px, r, x, sea, hw, tall, pal);
  };
  /** A band of haze lying across what is there so far. */
  const haze = (y0: number, y1: number, k: number) => {
    const nz = noise2(Math.floor(r() * 1e6));
    for (let y = y0; y < y1; y++) for (let x = 0; x < w; x++) if (nz(x / 26, y / 2.2) > 1 - k * Math.sin((Math.PI * (y - y0 + 0.5)) / (y1 - y0)) && px.get(x, y)) px.set(x, y, '#F1F8EF');
  };
  row(FAR.away, [15, 34], [11, 20], [34, 70], 0); haze(sea - 26, sea - 8, 0.66);
  row(FAR.mid, [22, 52], [12, 22], [24, 56], half * 0.35); haze(sea - 15, sea - 2, 0.55);
  // the hill like an elephant with its trunk in the river
  const side = mouth < w / 2 ? 1 : -1, ex = clampI(mouth + side * (half + 46 + r() * 20), 34, w - 34), alone = w > 150;
  row(FAR.near, [34, 86], [11, 19], [13, 34], half);
  if (alone) {
    const nz = noise2(seed + 5), high = (x: number) => (x < -24
      ? 0
      : x < 10 ? 25 + 9 * Math.cos(((x + 6) / 20) * 1.35) : x < 20 ? 27 - (x - 10) * 0.5 : x < 30 ? 22 - (x - 20) ** 1.7 * 0.32 : 0); // back, head, trunk
    for (let x = -24; x < 31; x++) for (let y = 0; y < high(x) + (nz(x / 4, 3) - 0.5) * 3 - (x < -18 ? (-18 - x) * 3 : 0); y++) {
      const X = ex + (side > 0 ? -x : x), Y = sea - 1 - y, v = nz(x / 2.6, y / 6), lit = side > 0 ? -x : x;
      if (Math.hypot((x - 17.5) / 5.5, y / 14) < 1) px.set(X, Y, y < 2 ? FAR.light : '#EDF6EB'); // the moon in the water, they call it
      else px.set(X, Y, v > 0.78 ? FAR.cliff : lit < -6 + v * 8 ? FAR.near[0] : lit > 8 + v * 8 ? FAR.near[2] : FAR.near[1]);
    }
    px.sprite(['..a..', '.aaa.', '..a..', '.aaa.', 'aaaaa', '.aaa.', 'aaaaa', '.a.a.'], { a: FAR.near[2] }, ex - 2 + side * 4, sea - 41);
  }
  // bamboo and roofs at the water's edge
  for (let x = Math.floor(r() * 12); x < w; x += 5 + Math.floor(r() * 24)) {
    if (Math.abs(x - mouth) < half * 0.7 || (alone && Math.abs(x + 4 - ex) < 38)) continue;
    if (r() < 0.24) {
      const wd = 9 + Math.floor(r() * 6);
      px.rect(x, sea - 6, wd, 6, '#EEF3E6')
        .hline(x - 1, sea - 7, wd + 2, '#A9BFA4').hline(x, sea - 8, wd, '#B7CBB0').hline(x + 1, sea - 9, wd - 2, '#A9BFA4')
        .rect(x + 2, sea - 4, 2, 2, '#C2D3BC');
      x += wd;
    }
    else {
      const tall = 6 + Math.floor(r() * 9), c = FAR.reeds;
      for (let i = 0; i < 4; i++) for (let y = 0; y < tall; y++) {
        const X = x + i * 2 + Math.round((i - 1.5) * (y / tall) ** 2 * 3);
        px.set(X, sea - 1 - y, c[(i + y) % 3]);
        if (y > tall * 0.4 && (y + i) % 2) px.set(X + (i < 2 ? -1 : 1), sea - 1 - y, c[0]).set(X + (i < 2 ? -2 : 2), sea - y, c[1]);
      }
    }
  }

  // the river: the hills upside down in it
  const over = [...px.d];
  for (let y = sea; y < h; y++) for (let x = 0; x < w; x++) {
    const d = y - sea, lean = [0, 0, 1, 1, 0, -1, -1, 0][d % 8], c = over[clampI(sea - 1 - Math.round(d * 1.15), 0, sea - 1) * w + clampI(x + lean, 0, w - 1)];
    px.set(x, y, d === 0
      ? '#A9CDAC'
      : c && c.length === 7 && d < 52 && (d + (x >> 3)) % 7
        ? (FAR.near.includes(c) || FAR.reeds.includes(c) ? '#C0DDC1' : FAR.mid.includes(c) ? '#CDE5CF' : c === '#FCEFB8' ? '#F6EFCB' : '#D6EAD8')
        : FAR.river);
  }
  for (let y = sea + 2; y < h; y += 2) for (let x = Math.floor(r() * 26); x < w; x += 12 + Math.floor(r() * 34)) px.hline(x, y, 5 + Math.floor(r() * 14), r() < 0.6 ? FAR.light : FAR.deep);
  for (let i = 0; i < 8; i++) px.hline(sun - 5 + Math.floor(r() * 5), sea + 4 + i * 4, 5 + Math.floor(r() * 7), '#F8F2CC');
  // who is out there: the other boat, rafts, egrets
  const pal = { y: '#EFCB62', g: '#83AE62', k: '#5F7D4C', h: '#8D8069', s: '#EBCDA6', w: '#FFFFFF' },
    bx = clampI(w * (0.12 + r() * 0.6), 4, Math.max(4, w - 44)), by = sea + 15 + Math.floor(r() * 7), turned = r() < 0.5;
  px.sprite(RIVAL, pal, bx, by - 8, { flip: turned }); for (let i = 0; i < 7; i++) px.vline(bx + (turned ? 37 - 9 - i * 3 : 9 + i * 3), by - 2, 4, '#C9A877');
  px.hline(bx - 2, by + 1, 40, '#FFFFFF').hline(bx + 4, by + 3, 28, FAR.light);
  for (let i = 0; i < clampI(w / 200, 1, 7); i++) {
    const x = clampI(((i + 0.15 + r() * 0.7) * w) / clampI(w / 200, 1, 7), 4, w - 18), y = sea + 6 + Math.floor(r() * 26);
    if (Math.abs(x - bx - 18) < 34) continue;
    px.hline(x, y, 13, '#CDBE86')
      .set(x - 1, y - 1, '#CDBE86').rect(x + 5, y - 4, 2, 4, '#9DB58B').hline(x + 4, y - 5, 4, '#D9CC98')
      .line(x + 9, y - 8, x + 8, y + 1, '#C2B57F').hline(x - 2, y + 1, 17, '#FFFFFF');
  }
  const fly = Math.floor(r() * w), high = 22 + Math.floor(r() * 18);
  for (let i = 0; i < 4 + Math.floor(w / 260); i++) {
    const x = (fly + i * 11 + Math.floor(r() * 6) + (i > 4 ? i * 47 : 0)) % w, y = high + (i % 3) * 5 + Math.floor(r() * 4), up = i % 2;
    px.sprite(up ? ['a.....a', '.aa.aa.', '..aaa..', '...bb..'] : ['..aaa..', '.a.b.a.', 'a.....a'], { a: '#BCD2BE', b: '#DDE8DC' }, x, y);
  }
  mist(px, { from: 90, to: 50, seed });
  return px;
}

/* --------------------------------------------------- particles and creature */
const particles: ParticleSet = {
  speed: [20, 32],
  items: [
    [
      24,
      (r) => one(pick(r, [['..a....', '.abb.a.', 'abcbbb.', '.abb.ab', '..a..b.'], ['.a..', 'abb.', '.cbb', '..b.'], ['a.b', '.c.', 'b.a']]), { a: '#B9CF86', b: '#8FB05A', c: '#6B8C3F' }),
      'fall',
    ], // mugwort
    [18, (r) => one(pick(r, [['.a.', 'aba', 'abb', '.b.'], ['a', 'b'], ['.a', 'ab', 'bb']]), { a: '#D9F0E0', b: '#9CCDAF' }), 'fall'], // off the paddles
    [
      20,
      (r) => {
        const c = pick(r, [FIVE[0], '#E9B93A', FIVE[2], FIVE[4]]);
        return one(pick(r, [['a...a', '.a.a.', '..a..'], ['aa...', '..aa.', '....a'], ['.aa', 'a..', '.a.', '..a'], ['a..', '.a.', '.a.', 'a..']]), { a: c });
      },
      'fall',
    ], // a thread
    [14, () => one(['..a..', '..b..', 'abcba', '..b..', '..a..'], { a: '#F9E9AE8c', b: '#F6D978', c: '#FFFBE8' }), 'twinkle'], // the sun on the river
    [10, () => one(['.a.', 'aba', '.a.'], { a: '#B0D8B8', b: '#8CC19B' }), 'twinkle'],
  ],
};
/** A zongzi on its way, half out of its leaf, a date in the rice, tied with a thread of five colours. */
const WRAP = [
  '.......ww........', '......wWww.......', '.....wWwjjv......', '.....wWwjjwv.....', '....wwwwwwwv.....', '....wkkwwkkwv....', '...wwkkwwkkwv....', '...wpwwkkwwpwv...', '..lwwwwwwwwwwvG..', '..llwwwwwwwwvGG..', '.lvlllwwwwwgGgGG.', '.llvlllwwwgGGgGG.',
  'rrrryyyylgbbbbwww', '.lllvllllgGGGgGG.', '..lllvlllgGGgGG..', '...ooo.....ooo...', '...ooo.....ooo...',
];
const critter: Critter = {
  px: new Px(19, 19).sprite(WRAP, {
    l: LEAF[3], v: LEAF[2], g: LEAF[2], G: LEAF[1], w: RICE[2], W: RICE[3], j: '#A8483A', k: '#26321E', p: CORAL[2], r: FIVE[0], y: FIVE[1],
    b: FIVE[2], o: GOLD[1],
  }, 1, 1)
    .outline(line),
  faces: 1,
};

export const art: SkinArt = { stripH: RACE_H, strip: raceStrip, backdrop: raceBack, particles, critter };
