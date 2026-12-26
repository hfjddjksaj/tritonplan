// Lantern Festival: a teal night on a canal, and everything in it is about tangyuan. A porcelain bowl as big as a hut,
// full of them, asleep in the steam; a shop, a kneading table, a millstone, people with bowls on their knees; paper
// rabbits and lotus flowers with a light inside, lotus lights on the water. Clawd shakes the bamboo sieve in which
// fillings roll in rice flour until they are yuanxiao, and one of them gets out of hand.
import { BACKDROP_H } from '../look';
import { Px, hexToRgb, rgbToHex, rng, type Dice } from './px';
import { T, bole, boxOf, clampI, crown, cut, flipped, mist, one, pick, shuffled, smoke, spread, type TreeKit } from './kit';
import { BANG, CELL, MID, pose, script, type Pose } from './clawd';
import { act, inOrder } from './stage';
import { edge, kid, person, who, type Outfit } from './folk';
import type { Beat, Critter, Part, ParticleSet, SkinArt, Strip } from './types';

const MARKET_H = 100;
const G = MARKET_H - 13, top = G - 1; // the first row of the quay, and the row that feet stand on

const TEAL = ['#17474D', '#20656A', '#2F8486', '#5FABA8', '#A5D3CD', '#D8EDE8'];
const RICE = ['#C9C4B6', '#E6E0D2', '#F7F3E9', '#FFFFFF'];
const APRICOT = ['#C26F2C', '#EB9C4C', '#FAC67C', '#FFE6BC', '#FFF5E0'];
const PINK = ['#C9727C', '#ECA3A6', '#F9D2CE'];
const BAMBOO = ['#6A5B3E', '#93804F', '#BCA76E', '#DCCB98'];
const POST = ['#274F54', '#3C6E72', '#5C9092'];
const STONE = ['#4C7C80', '#7DA9AA', '#9FC3C1', '#C3DCD8'];
const WATER = ['#2E777B', '#479796', '#6FB5B1', '#A9D6D0'];
const SESAME = ['#2A2B30', '#514D52'];
const RIM = '#7FA6A3'; // the line around what is white

/** The line around things here: a deeper shade of the thing's own colour, never black. */
function line(c: string): string {
  if (c.length > 7 || c === RIM) return ''; // light has no edge, and a line none of its own
  if (RICE.includes(c) || c === TEAL[5]) return RIM;
  if (c === TEAL[4] || c === TEAL[3]) return TEAL[2];
  if (TEAL.includes(c) || POST.includes(c)) return '#143C42';
  if (STONE.includes(c)) return '#3E6A6E';
  if (APRICOT.includes(c)) return '#A9622B';
  if (BAMBOO.includes(c)) return '#5B4D33';
  if (PINK.includes(c)) return '#A85E68';
  if (SESAME.includes(c)) return '#1F2024';
  return edge(c);
}
const shade = (c: string, k = 0.2): string => { const [r, g, b] = hexToRgb(c); return rgbToHex(r + (26 - r) * k, g + (74 - g) * k, b + (82 - b) * k); };
/** Puts a drawing on another one, its top left corner at (x, y). */
function lay(on: Px, p: Px, x: number, y: number): void { for (let j = 0; j < p.h; j++) for (let i = 0; i < p.w; i++) on.set(x + i, y + j, p.get(i, j)); }
const inked = (rows: string[], pal: Record<string, string>): Px => new Px(rows[0].length + 2, rows.length + 2).sprite(rows, pal, 1, 1).outline(line);

/* ---------------------------------------------------------------- the bowl */
/** The great bowl: half as wide as this, on a lit stand. */
const HALF = 23, LIP = top - 38; // the row its rim is on
type Mood = 'asleep' | 'start' | 'awake' | 'blink';
/** One of them, `rad` across the middle: light from the upper left, a face on the front of it. */
function dumpling(p: Px, cx: number, cy: number, rad: number, mood: Mood, pink: boolean, look = 0): void {
  const [dark, mid, light] = pink ? [PINK[1], '#F6C2BE', PINK[2]] : [RICE[0], RICE[1], RICE[2]];
  p.disc(cx + 0.5, cy + 0.5, rad + 1.1, pink ? '#C98A90' : RIM);
  p.disc(cx + 0.5, cy + 0.5, rad, (x, y) => {
    const d = Math.hypot(x - cx + rad * 0.35, y - cy + rad * 0.4);
    return d < rad * 0.42 ? RICE[3] : d < rad * 1.02 ? light : d < rad * 1.24 ? mid : dark;
  });
  const e = Math.round(rad * 0.42), y = cy + 1;
  for (const s of [-1, 1]) {
    const x = cx + s * e;
    if (mood === 'asleep' || mood === 'blink') p.set(x - 1, y, SESAME[1]).set(x, y + 1, SESAME[1]).set(x + 1, y, SESAME[1]);
    else p.vline(x + look, y - (mood === 'start' ? 2 : 1), mood === 'start' ? 3 : 2, SESAME[0]).set(x + look, y - (mood === 'start' ? 2 : 1), mood === 'start' ? '#6B7E80' : SESAME[0]);
    p.set(cx + s * (e + 2), y + 2, pink ? '#E58A92' : PINK[1]);
  }
  if (mood === 'start') p.rect(cx, y + 2, 1, 2, SESAME[1]); else if (mood !== 'asleep') p.set(cx, y + 2, PINK[0]);
}
/** What is in the bowl: sweet soup, five of them, a spoon on the side `m`. The middle of the rim is at (cx, y); `up`: how far they are thrown. */
function filling(p: Px, cx: number, y: number, mood: Mood, m: number, up = 0, look = 0): void {
  p.ellipse(cx + 0.5, y + 0.5, HALF - 1, 5, APRICOT[3]);
  for (const [dx, dy, wd] of [[-19, 1, 5], [15, 2, 5], [-2, 4, 6]]) p.hline(cx + dx, y + dy, wd, APRICOT[2]);
  dumpling(p, cx - 13 * m, y - 4 - up, 6.5, mood, false, look);
  for (let i = 0; i <= 22; i++) { // the spoon's handle, from the soup up over the edge
    const x = cx + m * (12 + Math.round(i * 0.42)) - (m < 0 ? 1 : 0), Y = y - i;
    p.hline(x - 1, Y, 4, i % 22 > 17 ? TEAL[4] : RICE[2]).set(x + 2, Y, RICE[0]).set(x - 2, Y, RIM).set(x + 3, Y, RIM);
    if (i === 22) p.hline(x - 1, Y - 1, 4, RIM);
  }
  dumpling(p, cx + 14 * m, y - 3 - up, 6, mood, true, look);
  dumpling(p, cx + m, y - 8 - up, 7, mood, false, look);
  dumpling(p, cx - 6 * m, y + 1 - up, 7, mood, false, look);
  dumpling(p, cx + 8 * m, y + 2 - up, 6.5, mood, false, look);
}
const lipAt = (dx: number) => Math.round(5 * Math.sqrt(Math.max(0, 1 - (dx / (HALF + 0.5)) ** 2)));
/** All of it, on (cx, top), its spoon on the side `m`: the one Yuanxiao is not on. */
function bowl(px: Px, cx: number, m: number): void {
  // the stand: two steps and a drum of lit paper
  px.rect(cx - HALF, top - 2, HALF * 2 + 1, 3, STONE[2]).hline(cx - HALF, top - 2, HALF * 2 + 1, STONE[3]).hline(cx - HALF, top, HALF * 2 + 1, STONE[1]);
  px.rect(cx - 20, top - 4, 41, 2, TEAL[1]).hline(cx - 20, top - 4, 41, TEAL[3]);
  for (let x = -18; x <= 18; x++) {
    const k = (((x + 4) % 9) + 9) % 9, far = Math.abs(x) > 14;
    for (let y = 0; y < 9; y++) px.set(cx + x, top - 13 + y, k === 8
      ? TEAL[1]
      : y === 0 || y === 8 ? TEAL[2] : far ? APRICOT[2] : Math.abs(k - 3.5) < 3 && y > 1 && y < 7 ? APRICOT[3] : APRICOT[2]);
  }
  for (const k of [-9, 0, 9]) {
    px.disc(cx + k + 0.5, top - 8.5, 2.6, RICE[3]).set(cx + k + 1, top - 8, RICE[1]).set(cx + k, top - 7, RICE[1]).set(cx + k, top - 9, k ? PINK[1] : SESAME[1]);
  } // on every pane one of them
  px.rect(cx - 21, top - 15, 43, 2, TEAL[2]).hline(cx - 21, top - 15, 43, TEAL[4]);
  px.rect(cx - 9, top - 18, 19, 3, TEAL[1]).hline(cx - 9, top - 17, 19, TEAL[4]);
  // the inside, then the wall of it in front
  px.ellipse(cx + 0.5, LIP + 0.5, HALF + 0.5, 5.6, TEAL[5]);
  filling(px, cx, LIP, 'asleep', m);
  const deep = 19;
  for (let y = 0; y <= deep; y++) {
    const t = y / deep, hw = Math.round(9 + (HALF - 9) * (1 - t * t) ** 0.62);
    for (let x = -hw; x <= hw; x++) {
      const Y = LIP + y + (y < 6 ? 0 : 0), over = LIP + lipAt(x);
      if (Y < over) continue;
      const v = x / (hw + 0.5), tone = v < -0.72 ? 2 : v < -0.42 ? 3 : v > 0.62 ? 1 : 2;
      px.set(cx + x, Y, TEAL[tone]);
    }
  }
  const glaze = (x: number, y: number, c: string) => {
    const u = px.get(cx + x, y);
    if (u === TEAL[1] || u === TEAL[2] || u === TEAL[3]) px.set(cx + x, y, u === TEAL[1] ? shade(c, 0.22) : c);
  };
  for (let x = -HALF; x <= HALF; x++) { // the lip, a line under it, clouds, and petals round the foot
    const y = LIP + lipAt(x);
    px.set(cx + x, y, RICE[3]).set(cx + x, y + 1, x > 13 ? RICE[1] : RICE[2]);
    glaze(x, y + 3, TEAL[4]);
  }
  for (const k of [-14, 0, 14]) for (const [dx, dy] of [
    [-4, 2], [-3, 1], [-2, 1], [-1, 0], [0, 0], [1, 0], [2, 1], [3, 1], [4, 2], [-3, 3], [-2, 3], [-1, 2], [0, 3], [1, 2], [2, 3], [3, 3],
  ]) glaze(k + dx, LIP + lipAt(k) + 5 + dy, TEAL[5]);
  for (let x = -HALF; x <= HALF; x++) {
    const k = Math.abs((((x + 4) % 8) + 8) % 8 - 4), y0 = LIP + deep - 6 + (k > 2 ? (k - 2) * 2 : k > 1 ? 1 : 0);
    glaze(x, y0, TEAL[5]);
    if (k === 0) glaze(x, y0 + 2, TEAL[4]);
    if (k === 4) for (let y = y0; y <= LIP + deep; y++) glaze(x, y, TEAL[4]);
  }
}
/** The same five when something runs into the stand: nothing, thrown up, wide awake, a blink. Laid over the bowl. */
const WAKE = { w: HALF * 2 + 3, h: 34, up: 27 };
function wakes(dir: number): Px[] {
  const c = HALF + 1;
  return ([null, ['start', 2], ['start', 0], ['awake', 0], ['blink', 0]] as ([Mood, number] | null)[]).map((m) => {
    const p = new Px(WAKE.w, WAKE.h);
    if (!m) return p;
    filling(p, c, WAKE.up, m[0], dir, m[1], -dir);
    for (let x = 0; x < p.w; x++) for (let y = WAKE.up + lipAt(x - c); y < p.h; y++) p.d[y * p.w + x] = null; // behind the lip
    return p;
  });
}

/* ------------------------------------------------------------- the story */
// Yuanxiao, a maid of the palace who made the best of these, had not seen her people for years. Dongfang Shuo put it
// about that the god of fire would burn the city down on the fifteenth, unless every street hung out so many lights that
// it looked as if it were burning already; everybody came to see them, and there in the crowd were her parents and her
// sister. They are figures of a tale, and a head taller than the people of the quay.
type Pal = Record<string, string>;
const FACE: Pal = { s: '#FBDCC2', S: '#EDBFA0', k: '#2B2F3A', l: '#96604A', c: '#F2A99B', m: '#C4545A' };
/** H h hair · g gold · A a L the jacket · R r P the skirt · t T the sash · w W undersleeve and hem */
const SILK: Pal = {
  ...FACE, H: '#3E4650', h: '#6C7780', g: APRICOT[2], f: '#E5777F', w: RICE[3], W: RICE[1], A: '#F4B26E', a: '#DE9050', L: '#FCD9A8', R: '#EDA0A1',
  r: '#D27C82', P: '#F9CECA', t: TEAL[3], T: TEAL[2],
};
/** The line around them; hair has none, or its loops would close. */
const SEAMS: Pal = {
  [SILK.H]: '', [SILK.h]: '', '#FBDCC2': '#C08A6A', '#EDBFA0': '#C08A6A', '#2B2F3A': '', '#96604A': '', '#F2A99B': '#C08A6A', '#C4545A': '',
  [SILK.A]: '#B5713B', [SILK.a]: '#A9622B', [SILK.L]: '#B5713B', [SILK.R]: '#B5646C', [SILK.r]: '#A85E68', [SILK.P]: '#B5646C', [SILK.f]: '',
  '#7D6A45': '',
};
const seam = (c: string): string => SEAMS[c] ?? line(c);
const turned = (p: Px, flip: boolean): Px => (flip ? flipped(p) : p);

/** Her head from the front, turned a little to the right: two loops of hair, a flower at the brow. 15 wide. */
const LOOPS = [
  '..HHH.....HHH..', '.HHhHH...HHhHH.', '.HH.HH...HH.HH.', '.HH.HHH.HHH.HH.', '..HHgHHHHHgHH..', '...HHHhhHHHH...', '..HHHHHHHHHHH..',
  '..HHHssfssHHH..', '..HHsssssssHH..', '..HHsskssskss..', '..HHsskssskss..', '..HHscssssscs..', '...HHssmmsss...', '....HHsssss....',
];
/** What her face does, from the eighth row down. */
const LOOKS = {
  calm: [], shut: ['', '', '..HHsssssssss..', '..HHsllsssllS..'], oh: ['', '..HHsskssskss..', '', '', '..HHscsmmsscs..', '...HHssmmsss...'],
  laugh: ['', '..HHsssssssss..', '..HHsllsssllS..', '..HHsssssssss..', '..HHscmmmmscs..', '...HHssmmsss...'], low: ['', '', '..HHsssssssss..', '..HHsskssskss..'],
} satisfies Record<string, string[]>;
/** From the neck to the hem: a short jacket, a sash high up, a long skirt. */
const GOWN = [
  '......sSs......', '....AwwSwwA....', '...AAwwwwwAa...', '...AAAwwwAAa...', '....AAAwAAa....', '....tttttttT...', '....RRRtRRRr...', '....RPRtRPRr...', '...RRPRtTPRRr..', '...RPRRtTRPRr..', '...RPRRtRRPRr..', '..RRPRRRRRPRRr.', '..RPRRRRRRRPRr.', '..WwwwwwwwwwwW.',
];
/** A wide sleeve along these points, and the hand at the end of it. */
function arm(p: Px, pts: [number, number][], pal: Pal, [cloth, shade]: [string, string], hang = 2): void {
  pts.slice(1)
    .forEach(([x, y], i) => { const [a, b] = pts[i]; for (let k = hang; k >= 0; k--) p.line(a, b + k, x, y + Math.min(k, i === pts.length - 2 ? hang : 2), k === hang ? shade : cloth); });
  const [x, y] = pts.at(-1)!, [a] = pts.at(-2)!, d = Math.sign(x - a) || 1;
  p.vline(x, y - 1, hang + 2, pal.w ?? RICE[3]).rect(d > 0 ? x + 1 : x - 2, y - 1, 2, 2, pal.s);
}
/** A long ladle, the middle of its rim at (x, y), its handle by way of (hx, hy); `wide` enough for a yuanxiao with legs. */
const SPOON = 34, cane = (c: string): string => (c.length > 7 || c === RIM ? '' : BAMBOO.includes(c) || c === '#EBDDB2' ? '#7D6A45' : line(c));
function ladle(p: Px, x: number, y: number, hx: number, hy: number): void {
  const x0 = x + (hx > x ? 8 : -8), d = Math.hypot(hx - x0, hy - y) || 1, x1 = x0 + ((hx - x0) / d) * SPOON, y1 = y + ((hy - y) / d) * SPOON;
  p.line(x0, y, x1, y1, BAMBOO[2]);
  for (let j = 0; j <= 6; j++) {
    const w = Math.round(8 * Math.sqrt(1 - (j / 6.6) ** 2));
    for (let i = -w; i <= w; i++) p.set(x + i, y + j, j === 0 ? BAMBOO[3] : i > w - 3 || j > 4 ? BAMBOO[1] : i < 2 - w ? '#EBDDB2' : BAMBOO[2]);
  }
}
const DECK = 28, LIFTS = 10; // how high she stands beside the bowl; how often three px she lifts what is in the ladle
/** The ladle when it goes down to the ground: a drawing's size, and the column of the post in it. */
const SCOOP = { w: 74, h: 74, at: 26 };
/** All of her with what she holds: 58 by 52, the first column and row of her head at (HX, HY), her feet on row HY + 27. */
const HX = 16, HY = 18;
const MAID = ['stir0', 'stir1', 'stir2', 'show', 'blow', 'see', 'wave0', 'wave1', 'oh', 'over', 'reach', 'hold', 'holdOh', 'holdShut', 'holdLaugh', 'hug0', 'hug1', 'give'] as const;
type Maid = (typeof MAID)[number];
function maid(k: Maid, sis: Px | null): Px {
  const p = new Px(58, 52), back = new Px(58, 52), front = new Px(58, 52), J: [string, string] = [SILK.A, SILK.a], X = HX, Y = HY;
  const away = ['see', 'wave0', 'wave1', 'oh', 'over', 'reach', 'hold', 'holdOh', 'holdShut', 'holdLaugh', 'hug0', 'hug1', 'give'].includes(k), hugs = k === 'hug0' || k === 'hug1';
  const look: keyof typeof LOOKS = k === 'see' || k === 'show'
    ? 'calm'
    : k === 'wave0' || k === 'wave1' || k === 'holdLaugh' || k === 'give'
      ? 'laugh'
      : k === 'oh' || k === 'over' || k === 'holdOh' ? 'oh' : k === 'blow' || k === 'holdShut' || hugs ? 'shut' : 'low';
  const lean = hugs ? -1 : k === 'reach' || k === 'give' ? -1 : 0, drop = hugs || k === 'reach' ? 2 : k === 'give' ? 1 : 0;
  const tool = (x: number, y: number, hx: number, hy: number, on = false) => {
    const q = new Px(58, 52);
    if (on) { q.disc(x + 0.5, y - 2.5, 6.4, RIM); dumpling(q, x, y - 3, 5.5, 'asleep', false); }
    const own = new Px(58, 52);
    ladle(own, x, y, hx, hy);
    lay(q, own.outline(cane), 0, 0);
    return q;
  };
  const [L, R]: [number, number][] = [[X + 3, Y + 16 + drop], [X + 11, Y + 16 + drop]];
  const stir = { stir0: 0, stir1: 1, stir2: 2 }[k as 'stir0'];
  if (stir !== undefined) { // the spoon of it is in the soup
    const t = new Px(58, 52), sx = X + 21 + stir, sy = Y + 19; t.line(sx, sy, sx - 3 - stir * 2, sy - 27, BAMBOO[2]);
    lay(back, t.outline(cane), 0, 0); const y1 = Y + 15, xAt = (y: number) => sx - ((3 + stir * 2) * (sy - y)) / 27;
    arm(front, [L, [X + 10, Y + 19], [Math.round(xAt(y1)) - 2, y1 + 1]], SILK, J); arm(front, [R, [X + 14, Y + 13], [Math.round(xAt(Y + 9)) - 2, Y + 9]], SILK, J);
  } else if (k === 'show' || k === 'blow') {
    lay(front, tool(X + 26, Y + 6, X + 9, Y + 15, true), 0, 0); arm(front, [L, [X + 3, Y + 20], [X + 5, Y + 19]], SILK, J, 1); arm(front, [R, [X + 12, Y + 19], [X + 13, Y + 14]], SILK, J, 1);
  } else if (k === 'wave0' || k === 'wave1' || k === 'see' || k === 'oh') { // it stands in the bowl by itself
    lay(back, new Px(58, 52).line(X + 21, Y + 19, X + 20, Y - 8, BAMBOO[2]).outline(cane), 0, 0);
    arm(k === 'oh' ? front : back, k === 'oh' ? [R, [X + 12, Y + 19], [X + 9, Y + 14]] : [R, [X + 14, Y + 19], [X + 18, Y + 17]], SILK, J);
    if (k === 'oh') arm(front, [L, [X + 2, Y + 19], [X + 5, Y + 14]], SILK, J); else if (k === 'see') arm(front, [L, [X + 1, Y + 20], [X + 6, Y + 20]], SILK, J);
    else arm(front, [L, [X - 1, Y + 14], k === 'wave0' ? [X - 3, Y + 6] : [X - 6, Y + 8]], SILK, J, 3);
  } else if (k === 'over') {
    lay(front, tool(X - 7, Y + 5, X + 8, Y + 15), 0, 0);
    arm(front, [R, [X + 12, Y + 20], [X + 10, Y + 17]], SILK, J, 1);
    arm(front, [L, [X + 2, Y + 18], [X + 3, Y + 13]], SILK, J, 1);
  }
  else if (k === 'reach') { arm(front, [R, [X + 9, Y + 22], [X + 4, Y + 21]], SILK, J); arm(front, [L, [X + 1, Y + 20], [X - 1, Y + 18]], SILK, J); }
  else if (k.startsWith('hold')) { arm(front, [R, [X + 12, Y + 21], [X + 9, Y + 22]], SILK, J, 1); arm(front, [L, [X + 2, Y + 20], [X + 2, Y + 21]], SILK, J, 1); }
  else if (k === 'give') { arm(front, [R, [X + 9, Y + 20], [X + 3, Y + 20]], SILK, J); arm(front, [L, [X + 1, Y + 19], [X - 1, Y + 19]], SILK, J); }
  const own = new Px(58, 52), head = new Px(15, 14).sprite(LOOPS, SILK, 0, 0).sprite(LOOKS[look], SILK, 0, 7);
  own.sprite(GOWN.slice(0, 5), SILK, X + lean, Y + 13 + drop).sprite(GOWN.slice(5), SILK, X, Y + 18); lay(own, turned(head, away), X + lean + (k === 'hug1' ? -1 : 0), Y + drop);
  lay(p, back.outline(seam), 0, 0); lay(p, own.outline(seam), 0, 0);
  if (hugs && sis) lay(p, sis, X - 8 + (k === 'hug1' ? -1 : 0), Y + 28 - 14);
  if (hugs) arm(front, [R, [X + 8, Y + 24], [X - 2 - (k === 'hug1' ? 1 : 0), Y + 25]], SILK, J, 1);
  const lines = stir !== undefined || k === 'over' || k === 'show' || k === 'blow' ? new Px(58, 52) : null;
  if (lines) { lay(lines, front, 0, 0); front.outline((c) => (c.length > 7 ? '' : seam(c))); lay(p, front, 0, 0); } else lay(p, front.outline(seam), 0, 0);
  return p;
}
/** Where she stands: a bamboo frame as high as the bowl's foot, 22 wide, with rungs to climb. `x0` is its left post. */
function frame(p: Px, x0: number, x1: number): void {
  const [a, b] = x0 < x1 ? [x0, x1] : [x1, x0];
  for (const y of [8, 17]) p.hline(a, top - y, b - a + 1, BAMBOO[2]).hline(a, top - y + 1, b - a + 1, BAMBOO[1]);
  for (const x of [x0, x1]) {
    const up = x === x0 ? DECK + 4 : DECK;
    p.vline(x, top - up, up + 1, BAMBOO[2]).vline(x + 1, top - up, up + 1, BAMBOO[1]);
    for (const y of [4, 13, 22]) p.hline(x, top - y, 2, BAMBOO[0]);
  }
  p.hline(a - 2, top - DECK, b - a + 6, BAMBOO[3]).hline(a - 2, top - DECK + 1, b - a + 6, BAMBOO[2]).hline(a - 2, top - DECK + 2, b - a + 6, BAMBOO[1]);
}

/** Her people. */
const KIN: Partial<Record<string, string>> = { s: '#F9D3B0', c: '#F2A08E' };
const father = (r: Dice) => ({
  ...who(r, [TEAL[3], TEAL[2], RICE[2], '#5B7376', '#4B6265'], { h: BAMBOO[3], H: BAMBOO[1], t: BAMBOO[2], e: '#C9CCD6' }), ...KIN,
}), mother = (r: Dice) => ({ ...who(r, ['#D9CBA8', '#BBA97E', PINK[0], TEAL[2], TEAL[1]], { a: PINK[1], e: '#6E5A52' }), ...KIN });
const sister = (r: Dice) => ({ ...who(r, [PINK[1], PINK[0], APRICOT[2], TEAL[3], TEAL[2]], { a: APRICOT[2], e: '#3E4650' }), ...KIN });
const HULL = ['#3F6C70', '#5B8A8C', '#86B1AF'];
/** Their boat, `long` px of it, the two of them in it; room for one more on the right. Its keel is on row 25; out on the canal there is water round it. */
function kin(r: Dice, long: number, out: boolean): Px[] {
  const pa = father(r), ma = mother(r), half = long / 2 - 0.5, [dark, wood, light] = out ? ['#5C8789', '#7BA6A6', '#A3C6C3'] : HULL;
  return ([
    ['smile', 'hip', 'smile', 'down'], ['laugh', 'high', 'laugh', 'wave'], ['laugh', 'up', 'laugh', 'high'], ['laugh', 'hip', 'laugh', 'hold'],
    ['laugh', 'hip', 'laugh', 'down'],
  ] as const).map(([f1, a1, f2, a2], i) => {
    const p = new Px(48, 30), sit = (q: Px, x: number, y: number) => { for (let j = 0; j < 17; j++) for (let k = 0; k < q.w; k++) p.set(x + k, y + j, q.get(k, j)); };
    const oar = new Px(48, 28).line(6, 1, 3, 22, BAMBOO[2]).outline(line); lay(p, oar, 0, 0);
    sit(person(pa, {
      head: 'straw', body: 'robe', face: f1, left: 'fore', right: a1, line,
    }), 4, 3); sit(person(ma, {
      head: 'bun', body: 'skirt', face: f2, left: i === 3 ? 'hold' : 'down', right: a2, over: i === 3 ? (q) => cupped(q, 5, 11) : undefined, line,
    }), long > 40 ? 17 : 14, 3);
    const h = new Px(48, 28); for (let x = 0; x < long; x++) {
      const k = Math.abs(x - half) / (half + 0.5), y = 19 - Math.round(4 * k ** 3);
      h.vline(1 + x, y, 25 - y - (Math.min(x, long - 1 - x) < 2 ? 2 : Math.min(x, long - 1 - x) < 4 ? 1 : 0), wood).set(1 + x, y, light).set(1 + x, y + 1, dark);
    }
    lay(p, h.outline(line), 0, 0);
    if (out) for (const [x, y, w, c] of [
      [0, 24, 5, 0], [long - 3, 24, 5, 0], [3, 25, long - 4, 0], [6, 26, 9, 1], [18, 26, 15, 1], [2, 27, 12, 2], [21, 27, 17, 2], [9, 29, 18, 2],
    ] as const) p.hline(x + (i === 1 && y > 25 ? 1 : 0), y, w, ['#8FC1BC', '#A8CFCB', '#C6E1DD'][c]); // the water carries it, and shows it once more
    return p;
  });
}
/** Her sister, in the boat and out of it: 15 by 15. */
const SIS = ['calm', 'wave0', 'wave1', 'climb0', 'climb1', 'stand', 'carry', 'away'] as const;
function girl(r: Dice): Px[] {
  const pal = sister(r), of = (k: (typeof SIS)[number]): Px => {
    const p = new Px(15, 15); if (k === 'away') return p;
    const q = kid(pal, {
      head: 'buns', body: 'robe', face: k === 'calm' ? 'smile' : k === 'climb0' || k === 'climb1' ? 'up' : 'laugh',
      left: k === 'wave1' || k === 'climb0' ? 'high' : k === 'carry' ? 'hold' : 'down',
      right: k === 'wave0' || k === 'wave1' || k === 'climb1' || k === 'stand' ? 'high' : k === 'carry' ? 'hold' : k === 'climb0' ? 'wave' : 'down',
      over: k === 'carry' ? (o) => cupped(o, 4, 11) : undefined, line,
    });
    for (let y = 0; y < (['calm', 'wave0', 'wave1'].includes(k) ? 12 : 15); y++) for (let x = 0; x < q.w; x++) p.set(x + 1, y, q.get(x, y)); // in the boat no more of her shows
    return p;
  };
  return SIS.map(of);
}
/** Dongfang Shuo: a Han hat as tall as his face, a thin moustache, always up to something. He looks to the right; 24 by 36, his feet on row 34. */
const ROBE: Pal = {
  ...FACE, K: '#5A6A72', L: '#8494A0', H: '#46525A', g: APRICOT[1], G: APRICOT[2], j: TEAL[4], J: TEAL[3], e: TEAL[5], q: TEAL[1], Q: TEAL[0],
  w: RICE[3], b: '#46525A', M: '#3E4650',
};
const HAT = ['.......KK..', '.....KKLKK.', '...KKLKLKK.', '..KLKLKLKK.', '..KLKLKLKK.', '..KLKLKLK..', '..KLKLKLK..', '..GGGGGGGg.'];
const SHUO = {
  sly: ['.HHHsssss..', '.HHssMsMMs.', '.HHssksskss', '.HHssssssss', '..HcsMMsMM.', '..sssMsmsM.', '...ssssMs..'],
  tell: ['.HHHsssss..', '.HHsMMsMMs.', '.HHsslsslss', '.HHssssssss', '..HcsMMMMM.', '..sssMmmsM.', '...ssssMs..'],
  up: ['.HHHsMsMM..', '.HHssksskss', '.HHssssssss', '..HcsMMsMM.', '..sssMsmsM.', '...ssssMs..', '....sss....'],
} satisfies Record<string, string[]>;
const CLOAK = [
  '......wsw.......', '....jjwwqjj.....', '...jjjjwqjjJ....', '...jejjqjjjJ....', '...jejjqjjJJ....', '....ggGgggg.....', '....jjjqjjJ.....',
  '....jejqjjJ.....', '...jjejqjjJJ....', '...jjejjqjJJ....', '...jjejjqjjJ....', '..jjjejjqjjJJ...', '..jjjejjjqjJJ...', '..qqqqqqqqqqq...',
  '....bbb..bbb....',
];
type Plot = 'whisper' | 'mutter' | 'glance' | 'hush' | 'pole' | 'wink';
function schemer(k: Plot): Px {
  const p = new Px(26, 37), back = new Px(26, 37), front = new Px(26, 37), cloth: [string, string] = [ROBE.J, ROBE.q], X = 4, tips = k === 'whisper' || k === 'mutter';
  // bamboo slips behind his back: whatever is written there, he has made it up
  if (k !== 'pole' && k !== 'wink') { back.sprite(['BBbBBbB', 'BBbBBbB', 'aaaaaaa', 'BBbBBbB', 'BBbBBbB', 'aaaaaaa', 'BBbBBbB'], { B: BAMBOO[3], b: BAMBOO[1], a: APRICOT[0] }, 1, 23); }
  lay(p, back.outline(line), 0, 0);
  const own = new Px(26, 37).sprite(CLOAK, ROBE, X - 1, 20)
    .sprite(HAT, ROBE, X + (tips ? 2 : 0), 5)
    .sprite(SHUO[k === 'pole' ? 'up' : k === 'whisper' || k === 'hush' ? 'tell' : 'sly'], ROBE, X + (tips ? 2 : 0), 13);
  lay(p, own.outline(seam), 0, 0);
  if (k === 'pole' || k === 'wink') { arm(front, [[X + 3, 23], [X + 8, 27], [X + 13, 25]], ROBE, cloth); arm(front, [[X + 8, 22], [X + 11, 23], [X + 14, 19]], ROBE, cloth); }
  else {
    arm(front, [[X + 2, 23], [X, 26], [X - 1, 27]], ROBE, cloth, 1);
    arm(front, tips
      ? [[X + 9, 23], [X + 13, 22], [X + 12, 18]]
      : k === 'hush' ? [[X + 9, 23], [X + 11, 24], [X + 9, 19]] : [[X + 9, 23], [X + 10, 27], [X + 6, 28]], ROBE, cloth, tips ? 3 : 2);
  }
  lay(p, front.outline(seam), 0, 0);
  return p;
}
/** He tells somebody, who can hardly believe it, and looks round to see how far it has got; 36 wide. */
function rumour(r: Dice, x: number, dur: number, flip: boolean): Part {
  const one = wear(r), head = pick(r, ['bun', 'bare', 'knit'] as const), told = (face: 'smile' | 'laugh' | 'up', left: 'down' | 'hip' | 'hold') => person(one, {
    head, body: 'jacket', face, left, right: left === 'hold' ? 'hold' : 'down', line,
  });
  const list = ([
    ['glance', 'smile', 'down', 0], ['whisper', 'smile', 'down', 0], ['mutter', 'smile', 'down', 0], ['whisper', 'laugh', 'hold', 0],
    ['hush', 'laugh', 'hold', 1], ['glance', 'up', 'hip', 0],
  ] as const).map(([k, face, left, hop]) => { const p = new Px(36, 37); lay(p, told(face, left), 20, 18 - hop); lay(p, schemer(k), 0, 0); return turned(p, flip); });
  const beats: Beat[] = [], ms = dur * 1000, y = top - 34; let t = 0;
  const show = (n: number, d: number) => { beats.push([Math.round(t), x, y, n]); t += d; };
  for (let k = 0; k < 2; k++) {
    show(0, ms * 0.09);
    for (let i = 0; i < 5; i++) { show(1, 260); show(2, 240); }
    show(3, 1300);
    show(4, 1500);
    show(3, 700);
    show(5, ms * 0.1);
    show(0, 900);
    t = Math.max(t, (ms / 2) * (k + 1));
  }
  return act(list, inOrder(beats.filter(([at]) => at < ms)), dur);
}
/** The god of fire: small, round, easily pleased. He sits on a roof with a bowl of them and takes the lights for the fire he was to make. 28 by 30; row 29 is the ridge. */
const EMBER: Pal = {
  f: '#E98A4A', F: '#F6B45E', Y: '#FDE0A0', s: '#F6C08E', S: '#E09A68', k: '#4A3230', c: '#E98A6A', m: '#A8483E', j: '#F0B95A', J: '#D3943F',
  g: '#CC6A4A', w: RICE[2], b: '#8A5A48',
};
const glowing = (c: string): string => (c === EMBER.f || c === EMBER.F || c === EMBER.Y || c === EMBER.k || c === EMBER.m
  ? ''
  : c === EMBER.w ? RIM : c === EMBER.g ? '#9A4A36' : c === EMBER.j || c === EMBER.J ? '#A9722E' : c === EMBER.b ? '#5E3D34' : '#B06A42');
/** His hair, three drawings of it: 24 by 16. */
const blaze = (n: number): Px => {
  const p = new Px(24, 16), tall = [
    [2, 5, 3, 7, 9, 6, 11, 13, 9, 12, 8, 10, 5, 6, 3, 2], [3, 3, 6, 8, 6, 10, 12, 10, 13, 9, 11, 7, 8, 4, 5, 2],
    [2, 4, 7, 5, 8, 11, 9, 12, 11, 13, 7, 9, 6, 7, 3, 3],
  ][n];
  tall.forEach((h, i) => {
    const x = 4 + i, low = 15 - Math.round(3 - ((i - 7.5) / 8) ** 2 * 3);
    for (let y = 0; y < h + 2; y++) p.set(x, low - y + 2, y > h * 0.72 ? EMBER.f : y > h * 0.4 ? EMBER.F : EMBER.Y);
  });
  return p;
};
type Taste = 'gaze' | 'bite' | 'chew0' | 'chew1' | 'glad';
function imp(k: Taste): Px {
  const p = new Px(28, 30), q = new Px(28, 30), chews = k === 'chew0' || k === 'chew1';
  q.ellipse(13.5, 22, 8.4, 6.4, (x, y) => (x > 18 || y > 26 ? EMBER.J : EMBER.j)); // a round one, in a robe with a gold hem
  for (const x of [8, 16]) q.rect(x, 26, 4, 3, EMBER.b).hline(x - 1, 28, 5, EMBER.b);
  q.hline(6, 24, 15, EMBER.g).vline(13, 17, 7, EMBER.g);
  q.ellipse(13.5, 12.5, 7.4, 5.8, (x, y) => (x > 18 || y > 16 ? EMBER.S : EMBER.s));
  for (const s of [-1, 1]) {
    const x = 13 + s * 4; if (k === 'gaze' || chews) q.set(x - 1, 12, EMBER.k)
      .set(x, 11, EMBER.k).set(x + 1, 12, EMBER.k); else q.vline(x, 11, k === 'glad' ? 3 : 2, EMBER.k).set(x, 11, k === 'glad' ? '#8A5A4A' : EMBER.k);
    q.rect(x + s - (s > 0 ? 0 : 1), 14, 2, 1, EMBER.c).hline(x - 1, 9, 3, EMBER.f);
  }
  if (k === 'bite') q.rect(12, 14, 3, 3, EMBER.m); else if (k === 'glad') q.hline(11, 15, 5, EMBER.m).hline(12, 16, 3, EMBER.m); else if (k === 'chew0') q.hline(13, 15, 2, EMBER.m).rect(17, 13, 3, 3, EMBER.s); else if (k === 'chew1') q.hline(12, 15, 2, EMBER.m).rect(8, 13, 2, 3, EMBER.s); else q.set(11, 15, EMBER.m)
    .hline(12, 16, 3, EMBER.m).set(15, 15, EMBER.m);
  lay(p, q.outline(glowing), 0, 0);
  const h = new Px(28, 30), spoon = k === 'bite' ? 15 : k === 'glad' ? 19 : 20; // his bowl on his knees, a spoon on its way
  h.hline(4, 20, 9, RICE[3])
    .hline(4, 21, 9, TEAL[3]).hline(5, 22, 7, TEAL[2]).hline(6, 23, 5, TEAL[1]).rect(5, 18, 3, 2, RICE[2]).rect(9, 18, 3, 2, RICE[2])
    .rect(3, 21, 2, 2, EMBER.s).rect(12, 22, 2, 2, EMBER.s);
  if (k === 'bite') h.line(21, 21, 18, 18, EMBER.j)
    .line(21, 22, 18, 19, EMBER.J).rect(16, 17, 2, 2, EMBER.s); else if (k === 'glad') h.line(20, 21, 23, 16, EMBER.j)
      .line(21, 21, 24, 16, EMBER.J).rect(23, 13, 2, 3, EMBER.s); else h.line(20, 21, 21, 23, EMBER.j).rect(19, 23, 2, 2, EMBER.s);
  if (k === 'gaze' || k === 'bite') {
    const [x, y] = k === 'bite' ? [13, 17] : [spoon, 21];
    h.hline(x, y, 4, TEAL[4]).set(x + 3, y + 1, TEAL[4]);
    if (k === 'gaze') h.rect(x, y - 3, 3, 3, RICE[3]).set(x + 2, y - 1, RICE[0]);
  }
  lay(p, h.outline((c) => (c === EMBER.w || RICE.includes(c) ? RIM : TEAL.includes(c) ? TEAL[1] : glowing(c))), 0, 0);
  return p;
}
/** Something afloat: what it shows from each moment on, a pixel down and up again every so often. */
function afloat(shows: [at: number, n: number][], x: number, y: number, ms: number, every = 1800): Beat[] {
  const at = [...new Set([...shows.map(([t]) => Math.floor(t)), ...Array.from({ length: Math.ceil(ms / every) }, (_, i) => i * every)])].sort((a, b) => a - b);
  return at.map((t): Beat => [t, x, y + (Math.floor(t / every) % 2), (shows.filter(([u]) => Math.floor(u) <= t).at(-1) ?? shows.at(-1)!)[1]]);
}

/* ------------------------------------------------------ Clawd and the sieve */
const SIEVE = 16, HOME = 33; // from the start of its corner: the middle of the sieve, where Clawd stands to shake it
/** How long its corner is, when there is this much room: the basket, the sieve, a run, the frame Yuanxiao stands on, and the stand of the bowl at the end of it. */
const cornerOf = (room: number) => (room > 190 ? 96 : room > 108 ? 74 : 61);
/** In that corner: the post of her frame that is further from the bowl, where the ladle comes down. */
const postOf = (long: number) => long - 22;
const FLOUR = ['#F6F1E6', '#E9E3D5', '#D5D3C8'];
/** Fillings to yuanxiao in eight looks, each level and tipped to either side. 23 wide, the middle of the rim at (11, 14). */
function sieves(): Px[] {
  const at = [[-6, 0], [-1, -1], [4, 0], [-3, 2], [7, 1], [2, 2], [-8, 1]];
  const small = (p: Px, x: number, y: number, look: number) => {
    if (look === 0) p.rect(x, y, 2, 2, SESAME[0]).set(x, y, SESAME[1]);
    else if (look === 1) p.rect(x, y - 1, 3, 3, FLOUR[2]).set(x + 1, y, SESAME[1]).set(x, y - 1, FLOUR[0]);
    else if (look === 2) p.rect(x, y - 1, 3, 3, FLOUR[0]).set(x + 2, y + 1, RICE[0]).set(x + 2, y, FLOUR[1]).set(x + 1, y + 1, FLOUR[1]);
    else p.rect(x, y - 2, 4, 4, FLOUR[0]).set(x, y - 2, null).rect(x + 1, y - 2, 2, 1, RICE[3]).vline(x + 3, y - 1, 2, RICE[0]).hline(x + 1, y + 1, 2, RICE[0]);
  };
  return Array.from({ length: 24 }, (_, i) => {
    const look = Math.floor(i / 3), tilt = [0, 1, -1][i % 3], p = new Px(23, 21), c = 11, y0 = 14;
    const dy = (x: number) => Math.round((x / 10) * tilt);
    for (let x = -10; x <= 10; x++) { // the rim and the wall of it in front, woven
      const h = Math.round(3.4 * Math.sqrt(1 - (x / 10.6) ** 2)), y = y0 + dy(x);
      for (let j = -h; j <= h; j++) p.set(c + x, y + j, (x * 5 + j * 3 + 60) % 11 < 3 ? FLOUR[1] : (x + j) % 2 ? '#CDBB86' : '#DDCDA0'); p.set(c + x, y - h, BAMBOO[1]);
      p.set(c + x, y + h, BAMBOO[3]).set(c + x, y + h + 1, x % 2 ? BAMBOO[1] : BAMBOO[2]).set(c + x, y + h + 2, x % 2 ? BAMBOO[2] : BAMBOO[1]);
    }
    p.set(c - 10, y0 + dy(-10) + 1, BAMBOO[1]).set(c + 10, y0 + dy(10) + 1, BAMBOO[1]);
    if (look < 7) {
      const few = look > 3 ? [0, 3, 6, 4] : [0, 1, 2, 3, 4, 5, 6].slice(0, look === 3 ? 6 : 7);
      few.forEach((k) => {
        const [x, y] = at[k], sx = clampI(x + tilt * 2 + (look === 0 ? (k % 2) - tilt : 0), -8, 6);
        small(p, c + sx, y0 + y - 1 + dy(sx) - (tilt && k % 3 === 0 ? 2 : 0), Math.min(look, 3));
      });
      if (look === 4 || look === 5) {
        const rad = look === 4 ? 3.2 : 4.4, y = y0 - rad + (look === 4 ? 1 : 0) - (tilt > 0 ? 1 : 0);
        p.disc(c + 1.5, y + 0.5, rad + 1, RIM).disc(c + 1.5, y + 0.5, rad, (X, Y) => (Math.hypot(X - c + 0.5, Y - y + 1.5) < rad * 0.6 ? RICE[3] : X - c + Y - y > rad ? RICE[1] : RICE[2]));
      }
    }
    return p.outline(line);
  });
}
/** The one that got away, three sizes of it, each at four turns. The middle of a drawing is the middle of the ball. */
const BIG = 17;
function balls(): Px[] {
  return [new Px(BIG, BIG), ...[4.4, 5.6, 6.8].flatMap((rad) => [0, 1, 2, 3].map((q) => {
    const p = new Px(BIG, BIG), c = 8;
    p.disc(c + 0.5, c + 0.5, rad + 1, RIM)
      .disc(c + 0.5, c + 0.5, rad, (x, y) => {
        const d = Math.hypot(x - c + rad * 0.35, y - c + rad * 0.4);
        return d < rad * 0.45 ? RICE[3] : d < rad * 1.05 ? RICE[2] : d < rad * 1.25 ? RICE[1] : RICE[0];
      });
    for (const [a, d] of [[0.3, 0.55], [2.5, 0.65], [4.3, 0.4]]) {
      const t = a + (q * Math.PI) / 2;
      p.set(c + Math.cos(t) * d * rad, c + Math.sin(t) * d * rad, a > 4 ? SESAME[1] : RICE[0]);
    }
    return p;
  }))];
}
/** Clawd in there: a yuanxiao with legs. `turn`: rolling, so many quarters round; without it, it stands. */
function dough({ turn, legs = [2, 2, 2, 2], eyes = 'open', look = 0, arms = 0 }: { turn?: number; legs?: number[]; eyes?: 'open' | 'shut' | 'wide'; look?: number; arms?: number }): Px {
  const p = new Px(CELL.w, CELL.h), CLAY = '#D77757', c = MID, cy = turn === undefined ? 11 : 12, rad = 7;
  const bit = (a: number, from: number, to: number, side = 0) => {
    for (let d = from; d <= to; d++) p.set(c + Math.cos(a) * d - Math.sin(a) * side, cy + Math.sin(a) * d + Math.cos(a) * side, CLAY);
  };
  if (turn === undefined) {
    [-4, -2, 2, 4].forEach((x, i) => p.vline(c + x, CELL.h - 3, legs[i] + 1, CLAY));
    for (const s of [-1, 1]) p.set(c + s * 8, cy + 2 - arms, CLAY).set(c + s * 9, cy + 1 - arms, CLAY).set(c + s * 9, cy + 2 - arms, CLAY);
  } else for (const [a, side] of [[0, -2], [0, 2], [Math.PI, 0]]) bit(a + (turn * Math.PI) / 2 + 0.35, 6, 9, side);
  p.disc(c + 0.5, cy + 0.5, rad + 0.9, RIM)
    .disc(c + 0.5, cy + 0.5, rad, (x, y) => { const d = Math.hypot(x - c + 2.4, y - cy + 2.8); return d < 3 ? RICE[3] : d < 7.2 ? RICE[2] : d < 8.6 ? RICE[1] : RICE[0]; });
  if (turn === undefined) {
    for (const x of [-3, 3]) if (eyes === 'shut') p.hline(c + x - 1, cy + 1, 3, SESAME[1]); else p.vline(c + x + look, cy - (eyes === 'wide' ? 1 : 0), eyes === 'wide' ? 3 : 2, '#141414');
    p.set(c - 5, cy + 3, PINK[1]).set(c + 5, cy + 3, PINK[1]).set(c + 2, cy - 5, SESAME[1]).set(c - 4, cy - 3, RICE[0]);
  } else {
    const t = (turn * Math.PI) / 2 + 0.9;
    for (const k of [0, 1]) for (const [dx, dy] of [[0, 0], [1, 1], [1, 0], [0, 1]]) p.set(c + Math.cos(t + k * 1.1) * 3.6 + dx, cy + Math.sin(t + k * 1.1) * 3.6 + dy, k ? CLAY : '#141414');
  }
  return p;
}
/** The same pose under a coat of flour. */
const floured = (p: Px): Px => {
  const o = new Px(p.w, p.h);
  p.d.forEach((c, i) => { o.d[i] = c === '#D77757' ? (i % 7 === 3 ? '#E9C9B6' : FLOUR[0]) : c?.length === 9 ? RIM : c; });
  return o;
};

/** What it needs, on the ground: the basket for the finished ones, the block the sieve rocks on. */
function corner(mid: Px, front: Px, at: (x: number) => number, long: number): void {
  frame(mid, at(postOf(long)), at(long - 4));
  const b = at(3);
  [[-2, -7], [1, -7], [-1, -9], [2, -5], [-3, -5]].forEach(([dx, dy]) => mid.rect(b + dx - 1, top + dy, 3, 3, RICE[2])
    .set(b + dx + 1, top + dy + 2, RICE[0]).set(b + dx - 1, top + dy, RICE[3]));
  for (let y = 0; y < 5; y++) for (let x = -3; x <= 3; x++) if (Math.abs(x) < 3 || y < 4) front.set(b + x, top - 4 + y, y === 0 ? BAMBOO[3] : (x + y) % 2 ? BAMBOO[1] : BAMBOO[2]);
  const s = at(SIEVE);
  mid.rect(s - 6, top - 1, 13, 2, BAMBOO[1]).hline(s - 6, top - 1, 13, BAMBOO[2]).rect(s - 3, top - 3, 7, 2, BAMBOO[0]);
}
/**
 * Its round. It shakes the sieve; four times more flour, and the fillings are white and round. One does not stop growing:
 * it hops over Clawd's head and rolls away. Clawd after it, a dive, and it is in the ball itself, until they run into
 * the stand of the great bowl, where five sleepers sit up. There it stands, a yuanxiao with legs, and wants to tiptoe
 * off; but Yuanxiao has seen it, and down comes the ladle for the one that fell out. Eye to eye with her it shakes, it
 * sneezes, it is a crab again; she sets it down, and back to the sieve, the good ones into the basket, new fillings in.
 * She has a round of her own meanwhile: stirs, tries one, looks up, and there in a boat are her parents and her sister.
 */
function sieving(S: number, long: number, dir: 1 | -1, cx: number, seed: number): Part[] {
  const at = (x: number) => (dir > 0 ? S + x : S + long - 1 - x), foot = G, r = rng(seed * 11 + 7);
  const as = (p: Pose | Px, paint?: (p: Px) => void): Px => { // drawn with the sieve on its left; the other way round it is the mirror image
    const d = p instanceof Px ? p : pose(p); paint?.(d);
    if (dir > 0) return d;
    const o = new Px(CELL.w, CELL.h); for (let y = 0; y < CELL.h; y++) for (let x = 0; x <= MID * 2; x++) o.set(MID * 2 - x, y, d.get(x, y));
    return o;
  };
  const scoop = (cols: string[]) => (p: Px) => { p.hline(1, 11, 4, BAMBOO[1]).hline(1, 10, 4, cols[0]).hline(2, 9, 2, cols[1]).set(4, 12, BAMBOO[1]); };
  const s = script({
    still: as({}), blink: as({ shut: true }), left: as({ look: -1 }), right: as({ look: 1 }), cheer: as({ left: 'out', right: 'out' }), low: as({ legs: 'folded' }), high: as({ legs: 'air', left: 'out', right: 'out' }),
    push0: as({ look: -1, left: 'out', legs: 'a' }), push1: as({ look: -1, left: 'out', legs: 'b' }), hold: as({ look: -1, left: 'out' }), proud: as({ shut: true, left: 'up', right: 'up' }),
    flour: as({ look: -1, left: 'up' }, scoop([FLOUR[0], RICE[3]])), fling: as({ look: -1, left: 'out' }), nuts: as({ look: -1, left: 'up' }, scoop([SESAME[0], SESAME[1]])),
    gasp: as({ look: -1, left: 'up', right: 'up' }), upward: as({ left: 'up', right: 'up' }), bang: as({ look: 1, over: BANG }),
    l0: as({ look: -1, legs: 'a' }), l1: as({ look: -1, legs: 'b' }), r0: as({ look: 1, legs: 'a', right: 'fore' }), r1: as({ look: 1, legs: 'b', right: 'fore' }), dive: as({ look: 1, legs: 'air', left: 'out', right: 'fore' }),
    t0: dough({ turn: 0 }), t1: dough({ turn: dir > 0 ? 1 : 3 }), t2: dough({ turn: 2 }), t3: dough({ turn: dir > 0 ? 3 : 1 }),
    ball: dough({}), ballBlink: dough({ eyes: 'shut' }), ballWide: dough({ eyes: 'wide', arms: 1 }), ballTo: dough({ look: dir }), ballOff: dough({ look: -dir }), b0: dough({ legs: [1, 2, 1, 2], look: -dir }), b1: dough({ legs: [2, 1, 2, 1], look: -dir }), ballUp: dough({ legs: [1, 1, 1, 1], eyes: 'wide', arms: 2 }),
    white: floured(as({})), whiteBlink: floured(as({ shut: true })), whiteUp: floured(as({ shut: true, left: 'up', right: 'up' })), sneeze: as({ shut: true, legs: 'folded', left: 'out', right: 'out' }),
  });
  type Name = Parameters<typeof s.put>[0];
  const wide = long > 80, POST = postOf(long), hers: [at: number, k: Maid][] = [], scoops: [at: number, n: number][] = [], theirs: [at: number, n: number][] = [], sis: Beat[] = [];
  const tray: Beat[] = [], ball: Beat[] = [], puffs: Beat[] = [], bits: Beat[] = [], wake: Beat[] = [];
  let X = HOME;
  const put = (n: Name, ms: number, up = 0) => s.put(n, ms, at(X), foot - up);
  const sieve = (look: number, tilt = 0, dx = 0, t = s.now()) => tray.push([t, at(SIEVE) - 11 + dx * dir, top - 21, look * 3 + (dir > 0 ? tilt : [0, 2, 1][tilt])]);
  const walk = (goal: number, ms: number, a: Name, b: Name) => { for (let i = 0; X !== goal; i++) { X += Math.sign(goal - X); put((i >> 1) % 2 ? b : a, ms); } };
  /** A cloud of flour, its middle at (x, y): small, or as big as it gets. */
  const puff = (x: number, y: number, small = false, t = s.now()) => {
    (small ? [1, 2, 4] : [1, 2, 3, 4]).forEach((n, i) => puffs.push([t + i * 120, at(x) - 12, y - 10, n]));
    puffs.push([t + (small ? 3 : 4) * 120 + 40, at(x) - 12, y - 10, 0]);
  };
  const roll = (t: number, x: number, y: number, size: number, turn: number) => ball.push([
    t, at(Math.round(x)) - 8, Math.round(y) - 8, 1 + size * 4 + (((dir > 0 ? turn : -turn) % 4) + 4) % 4,
  ]);
  const shake = (look: number, n: number) => {
    for (let i = 0; i < n; i++) { const dx = [0, 1, 0, -1][i % 4]; X = HOME + dx; sieve(look, [0, 1, 0, 2][i % 4], dx); put(i % 2 ? 'push1' : 'push0', 130); }
    X = HOME;
    sieve(look);
  };

  // ---- from fillings to yuanxiao
  shake(0, 12);
  for (const look of [1, 2, 3]) {
    put('hold', 160); put('flour', 420); put('fling', 90); puff(SIEVE, top - 11, true); put('fling', 300); sieve(look);
    shake(look, 12);
  }
  put('proud', 620); put('still', 260);
  // ---- one of them goes on growing
  for (let i = 0; i < 4; i++) { sieve(4, 1 + (i % 2)); put('left', 170); }
  X = HOME; for (let i = 0; i < 3; i++) { X++; sieve(i < 1 ? 4 : 5, 1 + (i % 2)); put(i % 2 ? 'l1' : 'l0', 130); }
  for (let i = 0; i < 4; i++) { sieve(5, 1 + (i % 2)); put('gasp', 120); }
  // ---- over its head
  const land = X + 11, E = long - 9, caught = E - (long > 70 ? (long > 80 ? 22 : 14) : 5), hop = 15, from = s.now();
  sieve(6);
  for (let i = 0; i <= hop; i++) { const k = i / hop; roll(from + i * 45, SIEVE + 1 + (land - SIEVE - 1) * k, top - 12 + 7 * k - 25 * 4 * k * (1 - k) * 0.9, i < 8 ? 0 : 1, i >> 2); }
  put('gasp', 200); put('upward', 300); put('right', hop * 45 - 500);
  puff(land, top - 3, true);
  const bounce = [2, 4, 5, 4, 2, 0]; bounce.forEach((up, i) => roll(s.now() + i * 45, land + Math.min(1, i >> 1), top - 5 - up, 1, 1 + (i >> 1)));
  put('bang', 460);
  // ---- after it, and in
  const start = s.now(), run = caught - 9 - X, t = run * 62;
  for (let i = 1; i <= caught - land; i++) roll(start + (i / (caught - land)) * t - 20, land + i, top - 6, i > (caught - land) / 2 ? 2 : 1, 2 + (i >> 2));
  walk(caught - 9, 62, 'r0', 'r1');
  [1, 2, 3, 4, 4, 4, 3, 2, 0].forEach((up) => { X++; put('dive', 32, up); });
  ball.push([s.now(), at(caught) - 8, top - 14, 0]);
  puff(X, top - 7);
  for (let i = 0; X < E; i++) { X++; put((['t0', 't1', 't2', 't3'] as const)[(i >> 2) % 4], 58); }
  // ---- the bowl
  const hit = s.now(), wx = cx - HALF - 1, wy = LIP - WAKE.up, stir = (ms: number, n: number) => wake.push([ms, wx, wy, n]);
  puff(E + 4, top - 8);
  for (const [ms, n] of [[0, 1], [130, 2], [900, 3], [2500, 4], [2640, 3]]) stir(hit + ms, n);
  for (const up of [2, 4, 3, 1]) { X--; put('ballUp', 65, up); }
  hers.push([hit + 160, 'oh'], [hit + 1500, 'over']); theirs.push([hit + 200, 4]);
  put('ballWide', 760); put('ballBlink', 140); put('ball', 260); put('ballTo', 420); put('ballOff', 240);
  // ---- away on tiptoe, and into the ladle
  const seen = s.now(); [0, 90, 180].forEach((t, i) => scoops.push([seen + t, 1 + i])); hers.push([seen, 'reach']);
  for (let i = 0; X > POST; i++) { X--; if (X - POST < 3) scoops.push([s.now(), 6 - (X - POST)]); put((i >> 1) % 2 ? 'b1' : 'b0', 95); }
  put('ballWide', 420); hers.push([s.now(), 'hold']);
  for (let i = 1; i <= LIFTS; i++) { scoops.push([s.now(), 6 + i]); put('ballUp', 75, i * 3); }
  const high = LIFTS * 3; hers.push([s.now(), 'holdOh']); put('ballWide', 640, high); put('ballBlink', 140, high); hers.push([s.now(), 'holdShut'], [s.now() + 150, 'holdOh']); put('ballWide', 460, high); put('ballBlink', 200, high);
  // ---- out of it
  for (let i = 0; i < 10; i++) {
    X += i % 2 ? 1 : -1;
    if (i === 2) puff(X, top - 8 - high);
    if (i === 7) puff(X, top - 7 - high);
    put(i < 6 ? (i % 2 ? 'b0' : 'b1') : 'whiteBlink', 75, high);
  }
  put('white', 520, high); put('whiteBlink', 130, high); put('white', 240, high); put('whiteUp', 480, high);
  hers.push([s.now(), 'holdShut'], [s.now() + 620, 'holdLaugh']);
  puff(X, top - 6 - high); stir(s.now(), 2); stir(s.now() + 700, 3); stir(s.now() + 2100, 4); stir(s.now() + 2500, 0);
  put('sneeze', 420, high); put('blink', 200, high); put('still', 420, high); put('cheer', 300, high); put('still', 200, high); put('cheer', 300, high); put('still', 260, high);
  for (let i = LIFTS - 1; i >= 0; i--) { scoops.push([s.now(), 6 + i]); put('left', 62, i * 3); }
  put('left', 200); const off = s.now(); walk(HOME, wide ? 56 : 74, 'l0', 'l1');
  scoops.push([off + 640, 10], [off + 720, 13], [off + 800, 0]); hers.push([off + 800, 'over'], [off + 1080, 'stir0']); theirs.push([off + 900, 0]);
  // ---- the good ones into the basket, new fillings in
  put('hold', 260); sieve(6, 2); put('hold', 120);
  [1, 2, 3].forEach((n, i) => bits.push([s.now() + i * 110, at(SIEVE - 6) - 14, top - 22, n])); bits.push([s.now() + 330, at(SIEVE - 6) - 14, top - 22, 0]);
  sieve(7, 2); put('hold', 360); sieve(7); put('blink', 130); put('nuts', 480); put('fling', 60);
  [4, 5, 6].forEach((n, i) => bits.push([s.now() + i * 90, at(SIEVE + 4) - 14, top - 22, n])); bits.push([s.now() + 270, at(SIEVE + 4) - 14, top - 22, 0]);
  put('fling', 270); sieve(0); put('hold', 300 + Math.round(r() * 200));
  const crab = s.part(), dur = crab.dur, ms = dur * 1000;

  // ---- hers, and her people's
  const stirs = (from: number, to: number) => { for (let t = from, i = 0; t < to; t += 340, i++) hers.push([t, (['stir0', 'stir1', 'stir2', 'stir1'] as const)[i % 4]]); };
  const waves = (from: number, n: number, list: [at: number, n: number][], a: number, b: number) => { for (let i = 0; i < n; i++) list.push([from + i * 300, i % 2 ? b : a]); };
  const SEEN = 2300, tries = wide ? 10900 : 7000; hers.push([0, 'stir0'], [SEEN, 'see']);
  stirs(340, SEEN - 200); waves(SEEN - 900, 14, theirs, 1, 2); theirs.push([SEEN + 3300, 0]);
  for (let i = 0; i < (wide ? 4 : 9); i++) hers.push([SEEN + 500 + i * 300, i % 2 ? 'wave1' : 'wave0']);
  const boatX = wide ? POST - 47 : -3, boatY = wide ? top - 26 : top - 65, place = (x: number, w: number) => (dir > 0 ? S + x : S + long - x - w),
    put1 = (n: (typeof SIS)[number], t: number, x: number, up: number) => sis.push([t, place(x, 15), top + 2 - 15 - up, SIS.indexOf(n)]);
  const aboard = (from: number, to: number, list: [number, number][]) => {
    for (const b of afloat(list, place(boatX + (wide ? 31 : 25), 15), boatY + 6, ms)) if (b[0] >= from && b[0] < to) sis.push(b);
  };
  const greet: [number, number][] = [[0, 0]]; waves(SEEN - 900, 14, greet, 1, 2); greet.push([SEEN + 3300, 0]);
  if (wide) { // up the frame, into her sister's arms, and down again with a bowl for the two in the boat
    const up = SEEN + 1700, held = up + 1150, down = held + 3300, gone = down + 900, home = gone + 1200;
    aboard(0, up, greet);
    for (let i = 0; i < 10; i++) put1(i % 2 ? 'climb1' : 'climb0', up + i * 100, POST - 13 + Math.min(i, 6), 6 + Math.min(i, 8) * 3);
    put1('stand', up + 1000, POST - 4, DECK); put1('away', held, POST - 4, DECK);
    for (let i = 0; i < 6; i++) hers.push([held + i * 480, i % 2 ? 'hug1' : 'hug0']); hers.push([held + 2880, 'give']); put1('stand', held + 2880, POST - 6, DECK); put1('carry', down, POST - 6, DECK);
    for (let i = 0; i < 8; i++) put1(i % 2 ? 'carry' : 'carry', gone + i * 120, POST - 7 - Math.min(i, 6), DECK - i * 3);
    aboard(home, ms, [[0, 0], [hit + 200, 1], [hit + 1100, 0]]); theirs.push([home, 3], [home + 4200, 0]); hers.push([gone, 'see']); stirs(gone + 500, tries);
  } else { aboard(0, ms, [...greet, [hit + 200, 2], [off + 900, 0]]); stirs(SEEN + 3400, tries); }
  hers.push([tries, 'show'], [tries + 700, 'blow'], [tries + 1700, 'show']); stirs(tries + 2300, hit); stirs(off + 1420, ms);
  const sis0 = kid(sister(r), {
    head: 'buns', body: 'robe', face: 'laugh', right: 'fore', line,
  }), boats = kin(r, wide ? 46 : 40, !wide), ladles: Px[] = [new Px(SCOOP.w, SCOOP.h), ...[
    [-9, 26], [-9, 13], [-9, 0], [-6, 0], [-3, 0], [0, 0], ...Array.from({ length: LIFTS }, (_, i) => [0, Math.max(0, i * 3 - 2)]),
  ].map(([dx, up]) => {
    const p = new Px(SCOOP.w, SCOOP.h), k = up / (LIFTS * 3 - 5), c = SCOOP.at + dx; ladle(p, c, SCOOP.h - 9 - up, SCOOP.at + (dx ? 2 : 2 + 14 * k), SCOOP.h - 43 + Math.round(5 * k)); return p.outline(cane);
  })];
  const face = (list: Px[]) => list.map((p) => turned(p, dir < 0)),
    mark = (list: [at: number, n: number][], x: number, y: number): Beat[] => inOrder(list.map(([t, n]): Beat => [t, x, y, n]));
  const hx = place(long - 18 - HX, 58), hy = top - DECK - 28 - HY, sx = place(POST - SCOOP.at, SCOOP.w), sy = top - SCOOP.h + 5;

  // ---- the drawings of the rest
  const clouds = [0, 1, 2, 3, 4].map((n) => {
    const p = new Px(25, 21), blobs: [number, number, number, number][][] = [
      [], [[12, 13, 3.4, 0], [9, 14, 2.4, 1]], [[12, 11, 4.4, 0], [6, 13, 3.4, 1], [18, 13, 3.4, 1], [12, 15, 3, 0]],
      [[11, 9, 4, 0], [4, 11, 3, 1], [19, 11, 3.2, 0], [15, 14, 2.4, 1], [7, 15, 2, 1]],
      [[9, 6, 2.2, 1], [2.5, 9, 1.8, 2], [21, 8, 2, 1], [15, 11, 1.4, 2]],
    ];
    for (const [x, y, rad, c] of blobs[n]) p.disc(x, y, rad, [FLOUR[0], FLOUR[1], FLOUR[2]][c]);
    if (n === 2 || n === 3) for (const [x, y] of [[1, 5], [23, 6], [6, 3], [17, 3]]) p.set(x, y, FLOUR[1]);
    return p.outline((c) => (n < 4 ? '#B9CFCB' : c === FLOUR[2] ? '' : '#CADAD6'));
  });
  const thrown = [0, 1, 2, 3, 4, 5, 6].map((n) => {
    const p = new Px(29, 22), to = n < 4 ? -1 : -1, k = n < 4 ? (n - 1) / 2 : (n - 4) / 2;
    if (n) for (let i = 0; i < 4; i++) {
      const u = Math.min(1, k * 0.8 + i * 0.09), x = 22 + to * u * (n < 4 ? 19 : 13), y = (n < 4 ? 12 : 9) - Math.sin(u * Math.PI) * 6 + u * (n < 4 ? 4 : 6) + (i % 2);
      if (n < 4) p.rect(x, y, 3, 3, RICE[2]).set(x + 2, y + 2, RICE[0]); else p.rect(x, y, 2, 2, SESAME[0]);
    }
    return (dir > 0 ? p : flipped(p)).outline(line);
  });
  const none = (list: Beat[], x: number, y: number) => inOrder([[0, x, y, 0], ...list]);
  return [
    act(face(boats), afloat(theirs.sort((p, q) => p[0] - q[0]), place(boatX, 48), boatY, ms), dur), act(face(girl(r)), inOrder(sis), dur),
    act(wakes(dir), none(wake, wx, wy), dur), act(face(MAID.map((k) => maid(k, sis0))), mark(hers.map(([t, k]) => [t, MAID.indexOf(k)]), hx, hy), dur), act(sieves(), inOrder(tray), dur), act(thrown, none(bits, at(SIEVE - 6) - 14, top - 22), dur),
    act(balls(), none(ball, at(SIEVE) - 8, top - 20), dur), crab, act(face(ladles), mark([[0, 0], ...scoops], sx, sy), dur), act(clouds, none(puffs, at(SIEVE) - 12, top - 20), dur),
  ];
}

/* ------------------------------------------------------------- the people */
const COATS: Outfit[] = [
  [TEAL[2], TEAL[1], RICE[2], '#3A4B4F', '#2C3A3E'], ['#E3DAC6', '#C6BA9F', TEAL[2], '#4B696B', '#395456'], [APRICOT[1], '#C97F38', RICE[2], '#4A4642', '#383532'],
  [PINK[1], PINK[0], RICE[2], TEAL[1], TEAL[0]], ['#4B5B5F', '#364549', APRICOT[2], '#2F3C40', '#232D31'], ['#8DC3BB', '#69A39C', PINK[1], '#3A4B4F', '#2C3A3E'], ['#B9A26B', '#927D4C', RICE[2], '#4B5450', '#394140'],
];
const HEAD = ['bare', 'bun', 'buns', 'knit', 'fur', 'bare', 'flower'] as const, SMALL = ['buns', 'tuft', 'knit', 'tiger', 'tails', 'cap'] as const;
const body = (r: Dice) => pick(r, ['jacket', 'jacket', 'robe', 'skirt', 'shirt'] as const);
const wear = (r: Dice) => who(r, pick(r, COATS), { a: APRICOT[1], H: pick(r, [PINK[1], RICE[2]]) });
/** A bowl to eat from, held in front. */
const cupped = (p: Px, x: number, y: number): void => {
  p.hline(x, y, 5, RICE[2]).hline(x, y + 1, 5, TEAL[2]).hline(x + 1, y + 2, 3, TEAL[1]).set(x + 1, y - 1, RICE[3]).set(x + 3, y - 1, RICE[3]);
};

/* --------------------------------------------------------- lights to carry */
const GLOW = {
  y: APRICOT[2], Y: APRICOT[3], W: RICE[3], w: RICE[2], v: RICE[1], a: APRICOT[1], A: APRICOT[2], p: PINK[1], P: PINK[2], g: TEAL[3], G: TEAL[1],
  k: SESAME[0], t: APRICOT[1], b: BAMBOO[1], B: BAMBOO[3],
};
const RABBIT = [
  '...........ww..ww.', '...........wp..wp.', '...........wp..wp.', '...........ww..ww.', '...........wwwwww.', '..........wwwkwwkw', '..vwvwvww.wwwwwwpw', '.wwyyyyywwpwwwwwwp', 'wwyyYYYyywwwwwwww.',
  'wwyYWWWYyywwwwww..', 'wwyYWWWYyyww......', 'wwyyYYYyyyww......', '.wwyyyyyywww......', '..vwvwvwvwv.......', '.GGgggggggGG......', '.GBG......GBG.....', '..G........G......',
];
const HARE = [
  '.......ww.ww..', '.......wp.wp..', '.......wp.wp..', '.......wwwww..', '..www.wwkwkww.', '.wyyywwwwwwpw.', 'wyYYYywwwwww..', 'wyYWYywwww....',
  '.wyyyywww.....', '..wwwwww......', '....t..t......', '....t..t......',
];
const FISH = ['.....aa......', '...aAAAaa...a', '..aYAyAyAa.aa', '.akaYYyYyAaAa', '.aaYYYYyAaAA.', '..aAyAyAa.aAa', '...aaAaa...aa', '.....t.......', '.....t.......'];
const LOTUS_BUD = ['...P...', '..PpP..', '..PpP..', '.GPpPG.', '..gGg..'];
const LOTUS = ['.....P.....', '..P.PpP.P..', '.PpPpYpPpP.', 'PpPpYWYpPpP', '.pPpYYYpPp.', '..gGggGgg..', '...ggggg...'];
const MOONLET = ['..ggg..', '.wwYww.', 'wwYWYww', 'wYWWWYw', 'wwYWYww', '.wwYww.', '..ggg..', '...t...', '...t...', '...t...'];
/** Something hung by its middle from (x, y), which leans in the breeze; a soft light round it. */
function hang(parts: Part[], r: Dice, rows: string[], x: number, y: number, amp: 1 | 2 = 1): void {
  const w = rows[0].length, p = new Px(w + 10, rows.length + 13), mid = (w >> 1) + 5, cy = 7 + (rows.length >> 1);
  const lit = Math.min(8, 3 + (w >> 1));
  for (let j = 0; j < p.h; j++) for (let i = 0; i < p.w; i++) { const d = Math.hypot((i - mid) * 0.9, j - cy + 1); if (d < lit) p.set(i, j, d < lit - 2 ? '#FAC67C38' : '#FAC67C1c'); }
  const lamp = inked(rows, GLOW);
  p.vline(mid, 0, 7, BAMBOO[1]); lay(p, lamp, 4, 4);
  parts.push({ type: 'sway', px: p, x: x - mid, y, amp, dur: T(2.8 + r() * 1.8), delay: T(-r() * 5) });
}

/* --------------------------------------------------------- what is on the quay */
/** The layers of the picture, back to front. What is in `folk` and `near` has its line already. */
interface Layers { back: Px; mid: Px; folk: Px; front: Px; near: Px }
const PANES = '#FFF0D2';
/** The tangyuan shop, 58 wide: a tiled roof, a lit room behind a counter, the big pan on its stove. */
function shop(l: Layers, parts: Part[], late: Part[], r: Dice, x0: number, look: number, taken = 0): void {
  const m = x0 + 29, eave = top - 44, floor = top - 10;
  l.back.rect(x0 + 6, eave, 47, 44, PANES);
  for (let y = 0; y < 34; y++) for (let x = 0; x < 47; x++) if (y < 7 || (y < 10 && (x + y) % 2)) l.back.set(x0 + 6 + x, eave + y, APRICOT[3]); // the light is under the roof
  for (const y of [top - 27, top - 19]) { // shelves, with bowls and jars
    l.back.hline(x0 + 8, y, 43, BAMBOO[2]).hline(x0 + 8, y + 1, 43, BAMBOO[1]);
    for (let x = 10; x < 48; x += 6) {
      const X = x0 + x, k = Math.floor(r() * 4);
      if (k < 2) l.back.hline(X, y - 3, 5, k ? TEAL[4] : RICE[3]).hline(X, y - 2, 5, k ? TEAL[2] : TEAL[3]).hline(X + 1, y - 1, 3, k ? TEAL[1] : TEAL[2]);
      else if (k === 2) l.back.rect(X + 1, y - 5, 3, 1, BAMBOO[1]).rect(X, y - 4, 5, 4, TEAL[1]).vline(X + 1, y - 4, 4, TEAL[3]);
      else l.back.rect(X, y - 3, 4, 3, APRICOT[1]).hline(X, y - 3, 4, APRICOT[2]).set(X + 1, y - 4, BAMBOO[0]);
    }
  }
  for (const x of [x0 + 3, x0 + 53]) l.mid.rect(x, eave, 3, 45, POST[1]).vline(x, eave, 45, POST[2]).vline(x + 2, eave, 45, POST[0]).rect(x - 1, top - 2, 5, 3, STONE[1]);
  for (let y = 0; y < 12; y++) { // the roof: tiles in rows, corners that turn up
    const hw = 19 + Math.round((y / 11) ** 1.7 * 12);
    for (let x = -hw; x <= hw; x++) {
      const k = (x + 60) % 4, up = Math.abs(x) > 26 ? Math.abs(x) - 26 : 0;
      l.mid.set(m + x, eave - 12 + y - (up >> 1), k === 0 ? TEAL[0] : k === 1 ? TEAL[3] : y % 4 === 3 ? TEAL[1] : TEAL[2]);
    }
  }
  for (let x = -31; x <= 31; x++) {
    const up = Math.abs(x) > 26 ? (Math.abs(x) - 26) >> 1 : 0;
    l.mid.set(m + x, eave - up, (x + 60) % 4 < 2 ? TEAL[4] : TEAL[1]).set(m + x, eave + 1 - up, TEAL[0]);
  }
  l.mid.rect(m - 20, eave - 14, 41, 2, TEAL[3])
    .hline(m - 20, eave - 14, 41, TEAL[4]).rect(m - 22, eave - 16, 3, 3, TEAL[3]).rect(m + 20, eave - 16, 3, 3, TEAL[3])
    .set(m - 22, eave - 17, TEAL[4]).set(m + 22, eave - 17, TEAL[4]);
  if (!taken) l.mid.disc(m + 0.5, eave - 15.5, 3, RICE[2]).set(m, eave - 17, RICE[3]).set(m - 1, eave - 16, SESAME[1]).set(m + 1, eave - 16, SESAME[1]); // one of them on the ridge
  for (let k = 0; k < 4; k++) { // the short curtain, one on every cloth
    const x = x0 + 7 + k * 11, c = look % 2 ? [PINK[1], PINK[0]] : [TEAL[2], TEAL[1]];
    l.mid.rect(x, eave + 2, 10, 8, c[0])
      .vline(x + 9, eave + 2, 8, c[1]).hline(x, eave + 9, 10, c[1]).disc(x + 4.5, eave + 5.5, 2.6, RICE[2]).set(x + 5, eave + 6, RICE[0])
      .set(x + 3, eave + 4, RICE[3]);
  }
  // the cook, somebody who serves, and the counter in front of them
  const hand = (x: number, flip: boolean, cooks: boolean) => {
    const p = person(who(r, cooks
      ? [RICE[2], RICE[1], TEAL[2], TEAL[1], TEAL[0]]
      : pick(r, COATS), { h: cooks ? TEAL[2] : TEAL[1], H: TEAL[0], t: TEAL[2] }), {
        head: cooks ? 'scarf' : 'bun', body: 'apron', face: 'smile', left: 'hip', right: 'fore', beside: 3,
        extra: cooks ? (q) => q.line(13, 11, 16, 16, BAMBOO[1]) : undefined, line,
      });
    const o = new Px(p.w, 14); lay(o, p, 0, 0);
    parts.push({ type: 'bob', px: flip ? flipped(o) : o, x, y: floor - 13, dur: T(1.6 + r() * 0.8), delay: T(-r() * 2) });
  };
  l.front.rect(x0 + 4, floor, 50, 11, STONE[1]);
  for (let y = 0; y < 11; y++) for (let x = 0; x < 24; x++) l.front.set(x0 + 4 + x, floor + y, y % 3 === 2 || (x + (Math.floor(y / 3) % 2) * 3) % 6 === 0
    ? STONE[0]
    : STONE[2]); // the stove, of brick
  l.front.rect(x0 + 28, floor, 26, 11, TEAL[1]).hline(x0 + 27, floor, 28, BAMBOO[3]).hline(x0 + 27, floor + 1, 28, BAMBOO[1]);
  for (const x of [33, 41, 49]) l.front.disc(x0 + x + 0.5, floor + 6.5, 2.6, RICE[2]).set(x0 + x - 1, floor + 5, RICE[3]).set(x0 + x + 1, floor + 7, RICE[0]);
  l.front.ellipse(x0 + 16, floor + 7.5, 4.5, 3.6, '#24434A').rect(x0 + 12, floor + 8, 9, 3, '#24434A');
  l.front.ellipse(x0 + 16, floor, 12, 3.4, SESAME[1]).ellipse(x0 + 16, floor - 0.5, 11, 2.6, '#BFE0DA').hline(x0 + 3, floor, 2, SESAME[0]).hline(x0 + 27, floor, 2, SESAME[0]);
  hand(x0 + 9, false, true); hand(x0 + 32, r() < 0.5, false);
  [0, 1, 2].forEach((of) => late.push({
    type: 'frame',
    px: one([['..a...a.', '.aA.aAa.', 'aAYaAYAa'], ['...a..a.', 'a.aA.Aa.', 'aAYAaYAa'], ['.a..a...', '.Aa.Aa.a', 'aYAaAYAa']][of], { a: APRICOT[1], A: APRICOT[2], Y: RICE[3] }),
    x: x0 + 12, y: floor + 8, of, n: 3, dur: 0.7,
  }));
  [[8, 0], [13, 1], [18, 0], [22, 1], [15, -1]].forEach(([dx, dy], i) => late.push({
    type: 'bob', px: one(['.oo.', 'owWo', 'owwo'], { o: RIM, w: RICE[2], W: RICE[3] }), x: x0 + dx - 2, y: floor - 3 + dy,
    dur: T(1.4 + (i % 3) * 0.5), delay: T(-i * 0.4),
  }));
  smoke(late, x0 + 14, floor - 6, { rise: 26, drift: 5, n: 4, dur: 5, cols: ['#DCECE8', '#C9E0DB'] });
  for (const x of [47, 40]) for (let k = 0; k < (x === 47 ? 4 : 2); k++) l.near.hline(x0 + x, floor - 2 - k * 2, 6, k % 2 ? RICE[2] : TEAL[4])
    .hline(x0 + x + 1, floor - 1 - k * 2, 4, k % 2 ? TEAL[3] : TEAL[2]); // bowls in piles
  for (const x of [-1, 59]) if (x < 0 ? taken >= 0 : taken <= 0) hang(late, r, MOONLET, x0 + x, eave - 1);
}
/** The same with the god of fire on its roof, and Dongfang Shuo beside it, who holds a light up to him; 96 wide. */
function ruse(l: Layers, parts: Part[], late: Part[], r: Dice, x: number, dur: number, flip: boolean): void {
  const x0 = flip ? x + 32 : x + 6, m = x0 + 29, god = top - 80, dir = flip ? 1 : -1, him = flip ? x + 4 : x0 + 62, hx = him + (flip ? 19 : 6), end = m - dir * 23, tip = top - 76;
  shop(l, parts, late, r, x0, 0, -dir);
  [0, 1, 2].forEach((of) => late.push({ type: 'frame', px: blaze(of), x: m - 12, y: god - 5, of, n: 3, dur: 0.75 }));
  const eats: Beat[] = [], tastes: Taste[] = ['gaze', 'bite', 'chew0', 'chew1', 'glad'], ms = dur * 1000; let t = 0;
  const show = (k: Taste, d: number) => { eats.push([Math.round(t), m - 14, god, tastes.indexOf(k)]); t += d; };
  for (let k = 0; k < 4; k++) {
    show('gaze', 1500 + r() * 900);
    show('bite', 520);
    for (let i = 0; i < 5; i++) { show('chew0', 240); show('chew1', 240); }
    show('gaze', 900);
    show(k % 2 ? 'glad' : 'gaze', 1300);
    t = Math.max(t, (ms / 4) * (k + 1));
  }
  late.push(act(tastes.map(imp), inOrder(eats.filter(([at]) => at < ms)), dur));
  const cane = new Px(l.mid.w, MARKET_H); cane.line(hx - dir * 3, top - 5, hx, top - 15, BAMBOO[2]).line(hx, top - 15, end, tip, BAMBOO[2]); lay(l.near, cane.outline(line), 0, 0);
  hang(late, r, pick(r, [HARE, FISH, LOTUS]), end, tip);
  const plots: Beat[] = []; for (let i = 0, at = 0; at < ms; i++) { plots.push([Math.round(at), him, top - 34, i % 2]); at += i % 2 ? 1700 : 4200; }
  late.push(act((['pole', 'wink'] as const).map((k) => turned(schemer(k), !flip)), plots, dur));
}

/** A table where they are made, 50 wide: dough, black sesame, pink beans, white ones in rows. */
function kneading(l: Layers, parts: Part[], r: Dice, x0: number): void {
  const m = x0 + 25, y = top - 9;
  const folk = [[2, 'hold'], [17, 'fore'], [32, 'hold']] as const;
  folk.forEach(([dx, arm], i) => {
    const p = person(who(r, COATS[(i * 2 + Math.floor(r() * 3)) % COATS.length], { a: APRICOT[1] }), {
      head: pick(r, ['bun', 'scarf', 'bare', 'buns'] as const), body: i === 1 ? 'apron' : 'jacket', left: arm, right: 'hold', line,
    }), o = new Px(p.w, 15);
    lay(o, p, 0, 0);
    if (i === 1) parts.push({ type: 'bob', px: o, x: x0 + dx, y: y - 13, dur: 0.9, delay: T(-r()) }); else lay(l.folk, o, x0 + dx, y - 13);
  });
  const t = l.front;
  t.ellipse(m + 0.5, y + 1.5, 24, 3.6, BAMBOO[1]).ellipse(m + 0.5, y + 0.5, 24, 3.2, BAMBOO[3]).ellipse(m + 0.5, y + 0.5, 21, 2.2, '#EADFB8');
  for (const x of [m - 17, m + 16]) t.rect(x, y + 4, 2, 6, BAMBOO[1]).vline(x, y + 4, 6, BAMBOO[2]);
  t.rect(m - 9, y + 5, 19, 1, BAMBOO[1]);
  for (let x = -14; x <= 14; x++) t.vline(m + x, y + 4, 2 + (Math.abs(((x + 28) % 7) - 3) < 2 ? 2 : 1), Math.floor((x + 28) / 7) % 2 ? TEAL[2] : RICE[2]); // the cloth
  const n = l.near;
  const dish = (x: number, heap: string, light: string) => n.hline(x, y, 7, TEAL[4])
    .hline(x + 1, y + 1, 5, TEAL[2]).hline(x + 1, y - 1, 5, heap).hline(x + 2, y - 2, 3, heap).set(x + 2, y - 2, light);
  dish(m - 21, SESAME[0], '#7A7478'); dish(m + 14, PINK[0], PINK[2]);
  n.ellipse(m + 0.5, y, 5, 2.2, RICE[2]).hline(m - 2, y - 2, 4, RICE[3]).hline(m - 3, y + 1, 8, RICE[0]); // the dough
  for (const X of [m - 13, m + 6]) {
    n.rect(X, y - 1, 8, 4, TEAL[3]).hline(X, y + 2, 8, TEAL[2]);
    for (const [dx, dy] of [[0, -1], [3, -1], [6, -1], [0, 1], [3, 1], [6, 1]]) n.rect(X + dx, y + dy, 2, 2, RICE[3]).set(X + dx + 1, y + dy + 1, RICE[0]);
  } // the finished ones, on trays
}

/** A millstone turning rice into flour, 42 wide; somebody walks with the bar. */
function mill(l: Layers, parts: Part[], r: Dice, x0: number): void {
  const c = x0 + 15, p = l.front;
  p.rect(c - 9, top - 7, 3, 8, BAMBOO[1])
    .rect(c + 7, top - 7, 3, 8, BAMBOO[1]).vline(c - 9, top - 7, 8, BAMBOO[2]).vline(c + 7, top - 7, 8, BAMBOO[2])
    .rect(c - 11, top - 9, 23, 2, BAMBOO[2]).hline(c - 11, top - 9, 23, BAMBOO[3]);
  p.ellipse(c + 0.5, top - 11, 12, 3, STONE[1]).ellipse(c + 0.5, top - 12, 12, 2.6, STONE[3]).ellipse(c + 0.5, top - 12, 10, 1.7, RICE[2]);
  for (let y = 0; y < 7; y++) for (let x = -7; x <= 7; x++) p.set(c + x, top - 19 + y, x < -4 ? STONE[2] : x > 3 ? STONE[0] : STONE[1]);
  p.ellipse(c + 0.5, top - 19, 7.5, 2.2, STONE[3]).ellipse(c + 0.5, top - 19, 3, 1, RICE[3]).ellipse(c + 0.5, top - 12.5, 7.5, 1.4, STONE[0]);
  p.rect(c - 1, top - 23, 4, 4, RICE[2]).hline(c, top - 24, 2, RICE[3]).set(c + 2, top - 20, RICE[0]); // rice to go in
  p.rect(c - 15, top - 11, 4, 2, STONE[2]).rect(c - 15, top - 9, 2, 3, RICE[3]); // the spout, and a pail under it
  p.rect(c - 18, top - 5, 8, 6, BAMBOO[1]).hline(c - 18, top - 5, 8, RICE[3]).hline(c - 18, top - 3, 8, BAMBOO[3]).hline(c - 18, top, 8, BAMBOO[0]);
  [0, 1, 2].forEach((of) => {
    const g = new Px(15, 5);
    for (let x = -7; x <= 7; x++) if ((x + 30 + of * 2) % 6 === 0) g.vline(x + 7, 0, 5, x > 3 ? '#35626A' : STONE[0]);
    parts.push({ type: 'frame', px: g, x: c - 7, y: top - 17, of, n: 3, dur: 1.5 });
  });
  const body0 = flipped(person(wear(r), { head: 'scarf', body: 'jacket', left: 'down', right: 'fore', line })), o = new Px(40, 18);
  lay(o, body0, 18, 0); for (let x = 2; x <= 19; x++) o.set(x, 7 + Math.round((x - 2) / 5), BAMBOO[1]).set(x, 8 + Math.round((x - 2) / 5), BAMBOO[0]);
  parts.push({ type: 'pace', px: o, x: c + 1, y: top - 16, dur: 3.4, delay: T(-r() * 3) });
}

/** Two with their bowls at a low table, 42 wide. */
function supper(l: Layers, parts: Part[], late: Part[], r: Dice, x0: number): void {
  const m = x0 + 21;
  for (const side of [-1, 1]) {
    const small = side > 0 && r() < 0.5, x = side < 0 ? x0 + 1 : x0 + 27;
    l.front.rect(side < 0 ? x0 + 5 : x0 + 31, top - 5, 7, 2, BAMBOO[3])
      .rect(side < 0 ? x0 + 6 : x0 + 32, top - 3, 1, 4, BAMBOO[1]).rect(side < 0 ? x0 + 10 : x0 + 36, top - 3, 1, 4, BAMBOO[1]);
    const p = small
      ? kid(wear(r), { head: pick(r, SMALL), body: 'jacket', left: 'hold', right: 'hold', over: (q) => cupped(q, 4, 11), line })
      : person(wear(r), { head: pick(r, HEAD), body: 'sit', face: pick(r, ['smile', 'laugh'] as const), left: 'hold', right: 'hold', over: (q) => cupped(q, 6, 11), line });
    parts.push({ type: 'bob', px: side > 0 ? flipped(p) : p, x: small ? x + 1 : x, y: small ? top - 17 : top - 18, dur: T(1.8 + r()), delay: T(-r() * 2) });
  }
  const t = l.front;
  t.rect(m - 7, top - 7, 15, 2, BAMBOO[2]).hline(m - 7, top - 7, 15, BAMBOO[3]).rect(m - 6, top - 5, 2, 6, BAMBOO[1]).rect(m + 5, top - 5, 2, 6, BAMBOO[1]);
  t.hline(m - 5, top - 10, 10, RICE[3]).hline(m - 5, top - 9, 10, TEAL[3]).hline(m - 4, top - 8, 8, TEAL[2]);
  for (const x of [-4, -1, 2]) t.rect(m + x, top - 12, 3, 2, RICE[2]).set(m + x, top - 12, RICE[3]);
  smoke(late, m - 1, top - 15, { rise: 18, drift: 4, n: 3, dur: 4.4, cols: ['#DCECE8', '#C9E0DB'] });
}

/** A child with a paper rabbit on wheels, 40 wide. */
function pulling(parts: Part[], r: Dice, x0: number): void {
  const p = new Px(37, 20);
  for (let y = 0; y < 20; y++) for (let x = 0; x < 24; x++) { const d = Math.hypot(x - 7, y - 11); if (d < 8) p.set(x, y, d < 6 ? '#FAC67C38' : '#FAC67C1c'); }
  lay(p, inked(RABBIT, GLOW), 0, 1);
  p.line(15, 16, 25, 17, BAMBOO[1]);
  lay(p, kid(wear(r), { head: pick(r, SMALL), body: 'jacket', face: 'laugh', left: 'down', right: r() < 0.5 ? 'up' : 'down', line }), 23, 5);
  parts.push({ type: 'pace', px: r() < 0.5 ? p : flipped(p), x: x0, y: top - 18, dur: T(5 + r() * 2), delay: T(-r() * 4) });
}

const SLIPS = [RICE[2], APRICOT[2], TEAL[4], PINK[2], RICE[2], TEAL[5]];
/** Riddles on strips of paper, 42 wide, and who is stuck on one. */
function riddles(l: Layers, parts: Part[], r: Dice, x0: number): void {
  const p = l.mid;
  for (const x of [x0 + 2, x0 + 37]) {
    p.rect(x, top - 41, 2, 42, BAMBOO[2]).vline(x + 1, top - 41, 42, BAMBOO[1]);
    for (const y of [36, 24, 12]) p.hline(x, top - y, 2, BAMBOO[0]);
    p.rect(x - 1, top - 1, 4, 2, STONE[1]);
  }
  for (const y of [top - 39, top - 24]) p.hline(x0 - 1, y, 44, BAMBOO[3]).hline(x0 - 1, y + 1, 44, BAMBOO[1]);
  p.rect(x0 + 16, top - 45, 8, 1, TEAL[2])
    .hline(x0 + 12, top - 44, 16, TEAL[3]).hline(x0 + 7, top - 43, 26, TEAL[2]).hline(x0 + 1, top - 42, 38, TEAL[1])
    .hline(x0 - 1, top - 41, 42, TEAL[3]);
  for (const [row, y] of [top - 37, top - 22].entries()) for (let g = 0; g < 2; g++) {
    const s = new Px(17, 13);
    for (let i = 0; i < 3; i++) {
      const h = 7 + ((i * 2 + g + row * 3) % 4), c = SLIPS[(i + g * 3 + row * 2 + Math.floor(r() * 2)) % SLIPS.length];
      s.vline(1 + i * 5 + 2, 0, 2, BAMBOO[1]).rect(1 + i * 5, 2, 4, h, c).vline(1 + i * 5 + 3, 2, h, shade(c, 0.16)).hline(1 + i * 5, 2, 4, TEAL[2]);
    }
    parts.push({ type: 'sway', ...cut(s, x0 + 5 + g * 16, y - 1, line)!, amp: 1, dur: T(2.6 + r() * 1.6), delay: T(-r() * 4) });
  }
  const a = person(wear(r), {
    head: pick(r, HEAD), body: body(r), face: 'up', left: 'down', right: 'high', line,
  }), b = r() < 0.5
    ? kid(wear(r), { head: pick(r, SMALL), body: 'jacket', face: 'up', right: 'wave', line })
    : person(wear(r), { head: pick(r, HEAD), body: body(r), face: 'up', left: 'hip', right: 'hip', line });
  parts.push({ type: 'hop', px: a, x: x0 + 6, y: top - 16, dur: T(5 + r() * 3), delay: T(-r() * 4) }); lay(l.near, b, x0 + 23, top + 2 - b.h);
}

/** Lights for sale, 46 wide. */
function lights(l: Layers, _parts: Part[], late: Part[], r: Dice, x0: number, look: number): void {
  const p = l.mid, y0 = top - 47;
  for (const x of [x0 + 2, x0 + 41]) p.rect(x, y0, 2, 48, BAMBOO[2]).vline(x + 1, y0, 48, BAMBOO[1]).rect(x - 1, top - 1, 4, 2, STONE[1]);
  for (let x = -2; x <= 47; x++) {
    const k = Math.floor((x + 2) / 5) % 2;
    for (let y = 0; y < 5; y++) p.set(x0 + x, y0 - 5 + y + (Math.abs(x - 22) > 20 ? 1 : 0), k ? RICE[2] : look % 2 ? APRICOT[2] : TEAL[3]);
    if ((x + 2) % 5 > 0 && (x + 2) % 5 < 4) p.set(x0 + x, y0 + (Math.abs(x - 22) > 20 ? 1 : 0), k ? RICE[1] : look % 2 ? APRICOT[1] : TEAL[2]);
  }
  p.hline(x0, y0 + 21, 46, BAMBOO[3]).hline(x0, y0 + 22, 46, BAMBOO[1]);
  const upper = shuffled(r, [HARE, FISH, LOTUS]), lower = shuffled(r, [MOONLET, LOTUS, MOONLET]);
  upper.slice(0, 2).forEach((rows, i) => hang(late, r, rows, x0 + 13 + i * 19, y0 + 2));
  lower.slice(0, 2).forEach((rows, i) => hang(late, r, rows, x0 + 10 + i * 25, y0 + 23));
  const q = person(wear(r), { head: 'knit', body: 'jacket', face: 'laugh', left: 'hold', right: 'wave', line }), o = new Px(q.w, 14); lay(o, q, 0, 0); lay(l.folk, o, x0 + 15, top - 18);
  l.front.rect(x0 + 6, top - 6, 33, 7, TEAL[2]).hline(x0 + 5, top - 6, 35, BAMBOO[3]).hline(x0 + 6, top - 5, 33, TEAL[1]);
  for (let x = 0; x < 33; x++) if (x % 6 < 4) l.front.set(x0 + 6 + x, top - 3 + (x % 6 === 0 || x % 6 === 3 ? 0 : 1), RICE[2]);
}

const PLUM: TreeKit = {
  bark: ['#3B4C4C', '#586A68', '#80918B'], pal: ['#8DB3AE', '#BCD5CE', '#DFEAE3', '#F6F6EE', '#FFFFFF'], hi: '#F9D9D3', lo: '#A9C6BF',
  leaf: (r) => one(pick(r, [['a'], ['ab'], ['a', 'b']]), { a: '#E7EFEA', b: '#BFD6D0' }),
};
/** A white plum in flower with two lights in it, 44 wide. */
function plum(l: Layers, parts: Part[], late: Part[], r: Dice, x: number, s: number): void {
  const seed = Math.floor(r() * 1000);
  bole(l.back, x, top + 1, s, seed, PLUM);
  crown(parts, x, top + 1, s, seed, () => top + 1, PLUM);
  hang(late, r, pick(r, [HARE, FISH]), x - Math.round(12 * s), Math.round(top - 31 * s), 1); hang(late, r, MOONLET, x + Math.round(13 * s), Math.round(top - 32 * s), 1);
}
/** A bamboo pole that bends under its light. */
function pole(l: Layers, late: Part[], r: Dice, x: number, dir: number, rows: string[]): void {
  const h = 44 + Math.floor(r() * 7);
  for (let i = 0; i <= h; i++) {
    const lean = Math.round(12 * (i / h) ** 3.2), c = i % 9 === 8 ? BAMBOO[0] : BAMBOO[2];
    l.mid.set(x + lean * dir, top - i, c);
    if (i < h * 0.6) l.mid.set(x + 1 + lean * dir, top - i, BAMBOO[1]);
  }
  l.mid.rect(x - 1, top - 1, 4, 2, STONE[1]);
  hang(late, r, rows, x + 12 * dir, top - h, 2);
}

/** A mother duck and three behind her, on the water. */
const DUCKLING = ['.yy..', 'yykya', '.yyy.', 'yyyyy', '.yyy.'];
function ducks(): Px {
  const p = new Px(40, 9);
  [0, 1, 2].forEach((i) => p.sprite(DUCKLING, { y: '#F6D78E', k: SESAME[0], a: APRICOT[0] }, 1 + i * 8, 3 + (i % 2)));
  return p.sprite(['....www...', '....wkwaa.', '....www...', 'w...www...', 'wwwwwwwww.', '.wwvvvwww.', '..wwwwww..'], { w: RICE[2], v: RICE[0], k: SESAME[0], a: APRICOT[1] }, 27, 1)
    .outline(line);
}

/* ---------------------------------------------------------------- the quay */
type Act = 'ruse' | 'rumour' | 'shop' | 'kneading' | 'mill' | 'supper' | 'rabbit' | 'riddles' | 'lights' | 'plum';
/** How much of the quay each takes. */
const ROOM: Record<Act, number> = { ruse: 96, rumour: 42, shop: 68, kneading: 54, mill: 56, supper: 46, rabbit: 44, riddles: 48, lights: 54, plum: 46 };
const SHOWPIECES: Act[] = ['shop', 'kneading', 'lights'], OTHERS: Act[] = ['rabbit', 'riddles', 'mill', 'supper', 'plum'];
/** What fills a wide quay, again and again. */
const FILL: Act[] = ['supper', 'rabbit', 'plum', 'shop', 'riddles', 'mill', 'lights', 'kneading', 'rabbit'];

function lanternStrip(w: number, seed: number): Strip {
  const r = rng(seed), layer = () => new Px(w, MARKET_H), l: Layers = { back: layer(), mid: layer(), folk: layer(), front: layer(), near: layer() };
  const parts: Part[] = [], late: Part[] = [];
  // ---- the bowl, and beside it, on the side with more room, where Clawd works: both whole on the narrowest strip
  let cx = clampI(w * (0.32 + r() * 0.36), HALF + 1, w - HALF - 2);
  const least = cornerOf(0) + HALF + 1;
  if (Math.max(cx, w - cx) < least) cx = cx < w / 2 ? w - least : least;
  const left = cx > w - cx || (cx === w - cx && r() < 0.5), long = cornerOf((left ? cx : w - cx) - HALF - 1 > 190 && w < 260 ? 120 : (left ? cx : w - cx) - HALF - 1);
  const S = left ? cx - HALF - long : cx + HALF + 1, at = (x: number) => (left ? S + x : S + long - 1 - x);
  bowl(l.mid, cx, left ? 1 : -1); corner(l.mid, l.front, at, long);
  const crab = sieving(S, long, left ? 1 : -1, cx, seed), dur = crab[0].dur;
  for (const [dx, dy, n] of [[-11, -8, 3], [3, -12, 4], [13, -7, 3]]) smoke(late, cx + dx, LIP + dy, { rise: 26, drift: dx < 0 ? 4 : 7, n, dur: 6.4, cols: ['#E3F0EC', '#CFE4DF'] });

  // ---- who stands where: every act has a stretch of the quay to itself, in a different order each time
  const sides = [{ a: 2, b: left ? S - 2 : cx - HALF - 3, acts: [] as Act[] }, { a: left ? cx + HALF + 4 : S + long + 2, b: w - 2, acts: [] as Act[] }];
  const free = (s: (typeof sides)[number]) => s.b - s.a - s.acts.reduce((n, a) => n + ROOM[a], 0);
  const settle = (what: Act): boolean => { const [side] = sides.filter((s) => free(s) >= ROOM[what]).sort((p, q) => free(q) - free(p)); side?.acts.push(what); return side !== undefined; };
  // the tale first: the god on the roof of the shop and who fools him, or at least the rumour
  const fooled = settle('ruse'); if (!fooled) settle('rumour');
  [...shuffled(r, SHOWPIECES.filter((k) => !fooled || k !== 'shop')), ...shuffled(r, OTHERS)].forEach(settle);
  while (shuffled(r, FILL).filter(settle).length > 0); // then whatever fits, round after round
  const placed: [Act, number][] = [], gaps: { x: number; wide: number; lean: number }[] = [], LOW: (Act | undefined)[] = ['kneading', 'mill', 'supper', 'rabbit'];
  for (const { a, b, acts } of sides) {
    const twins = (list: Act[]) => list.filter((k, i) => k === list[i + 1] || k === list[i + 2]).length;
    const order = Array.from({ length: 12 }, () => shuffled(r, acts)).sort((p, q) => twins(p) - twins(q))[0], xs = spread(r, order.map((k) => ROOM[k]), a, b, 0.3);
    let end = a;
    order.forEach((k, i) => {
      placed.push([k, xs[i]]);
      gaps.push({ x: (end + xs[i]) >> 1, wide: xs[i] - end, lean: LOW.includes(k) ? 1 : LOW.includes(order[i - 1]) ? -1 : 0 });
      end = xs[i] + ROOM[k];
    });
    gaps.push({ x: (end + b) >> 1, wide: b - end, lean: LOW.includes(order.at(-1)) ? -1 : 0 });
  }
  const seen: Partial<Record<Act, number>> = {};
  for (const [what, x] of placed) {
    const look = (seen[what] = (seen[what] ?? -1) + 1);
    if (what === 'shop') shop(l, parts, late, r, x + 5, look);
    else if (what === 'ruse') ruse(l, parts, late, r, x, dur, r() < 0.5);
    else if (what === 'rumour') parts.push(rumour(r, x + 3, dur, r() < 0.5));
    else if (what === 'kneading') kneading(l, parts, r, x + 2);
    else if (what === 'mill') mill(l, parts, r, x + 4);
    else if (what === 'supper') supper(l, parts, late, r, x + 2);
    else if (what === 'rabbit') { pulling(parts, r, x + 2); }
    else if (what === 'riddles') riddles(l, parts, r, x + 3);
    else if (what === 'lights') lights(l, parts, late, r, x + 4, look);
    else plum(l, parts, late, r, x + 23, 0.78);
  }
  // one light on a pole wherever two acts leave room for it, no two of them alike side by side
  const kinds = shuffled(r, [HARE, FISH, LOTUS]); let lamps = 0;
  for (const { x, wide, lean } of gaps) {
    const to = lean || (wide >= 22 ? (r() < 0.5 ? -1 : 1) : 0);
    const lamp = x + to * 12;
    if (to && wide >= 3 && x + to * 20 > 0 && x + to * 20 < w && Math.abs(x - cx) > HALF + 6 && Math.abs(lamp - cx) > HALF + 12
      && (lamp < S - 12 || lamp > S + long + 12)) pole(l, late, r, x, to, kinds[lamps++ % 3]);
  }

  // ---- the paving, the edge of it, the canal and the lights on that
  for (let x = 0; x < w; x++) {
    for (let y = 0; y < 5; y++) l.mid.set(x, G + y, y === 0 ? STONE[3] : y === 3 || (x + (y > 3 ? 9 : 0)) % 19 === 0 ? STONE[1] : r() < 0.09 ? STONE[3] : STONE[2]);
    l.mid.set(x, G + 5, STONE[0]);
    for (let y = 6; y < 13; y++) l.mid.set(x, G + y, y === 6 ? WATER[0] : (x * 3 + y * 11) % 29 < 6 && y % 2 ? WATER[2] : (x * 5 + y * 7) % 41 < 5 ? WATER[3] : WATER[1]);
  }
  for (const p of [l.back, l.mid, l.front]) p.outline(line);
  const px = l.back; for (const p of [l.mid, l.folk, l.front, l.near]) lay(px, p, 0, 0);
  /** A lotus leaf flat on the water, `k` wide, with its notch. */
  const leaf = (x: number, k: number) => {
    px.hline(x + 1, G + 8, k - 2, TEAL[3]).hline(x, G + 9, k, TEAL[2]).hline(x + 1, G + 10, k - 2, TEAL[1]).set(x + (k >> 1), G + 10, WATER[1]).set(x + (k >> 1) + 1, G + 9, WATER[1]);
  };
  // Lotus lights here and there on the water, a bud or a few pads between them: never two of a kind at the same distance.
  const lotus = inked(LOTUS, GLOW), bud = inked(LOTUS_BUD, GLOW), n = clampI(w / 78, 2, 24), gap = w / n;
  for (let i = 0; i < n; i++) {
    const x = clampI((i + 0.1 + r() * 0.62) * gap, 1, w - 14), what = i % 3 === 1 ? r() : 1;
    const pads = (at: number, k: number) => { if (at > 1 && at + k < w - 1) leaf(at, k); };
    if (what < 0.55) parts.push({ type: 'bob', px: bud, x: x + 3, y: G + 4, dur: T(2.8 + r() * 1.6), delay: T(-r() * 3) });
    else {
      for (const [dy, dx, wd] of [[7, 1, 11], [9, 2, 8], [11, 4, 5]]) px.hline(x + dx, G + dy + 1, wd, dy > 7 ? APRICOT[2] : APRICOT[3]);
      parts.push({ type: 'bob', px: lotus, x, y: G + 4, dur: T(2.4 + r() * 1.6), delay: T(-r() * 3) });
    }
    if (r() < 0.6) { pads(x + 15 + Math.floor(r() * 3), 7); if (r() < 0.6) pads(x + 23 + Math.floor(r() * 4), 5); }
  }
  for (let i = 0; i < Math.max(1, Math.round(w / 700)); i++) {
    const p = ducks(), x = clampI(w * (0.15 + r() * 0.7), 0, w - 40);
    late.push({ type: 'cross', px: p, x, y: G + 5, from: -x - 44, to: w - x + 4, rise: 0, dur: Math.round(46 + w / 12), delay: T(-r() * 40) });
  }

  const box = boxOf(w, MARKET_H, cx - HALF - 1, LIP - 24, cx + HALF + 1, top + 1);
  return { px, landmark: cx, box, parts: [...parts, ...late, ...crab] };
}

/* ------------------------------------------------- the town on the other bank */
const SHORE = 92; // how high the water reaches, from the bottom
const FAR = {
  sky: '#D9EDEA', walls: [['#D9EAE6', '#C3DCD8'], ['#CDE3DF', '#B7D4D0'], ['#E3EDE8', '#CCDFDA']],
  roof: [['#8FBDBB', '#76ABAA'], ['#A3CAC7', '#8ABAB7']], lit: ['#F7D08C', '#FBE3B4'], stone: ['#C4DAD6', '#A9C9C5', '#8FB7B4'],
};
/** A house on the far bank, one or two floors, the ends of its roof turned up. */
function house(px: Px, r: Dice, x0: number, base: number, wd: number, h: number, pale: boolean): void {
  const [wall, side] = pick(r, FAR.walls), [roof, dark] = FAR.roof[pale ? 1 : 0], floors = h > 17 ? 2 : 1;
  px.rect(x0, base - h, wd, h, wall).rect(x0 + wd - 3, base - h, 3, h, side);
  const tiles = (y: number, over: number, deep: number) => {
    for (let i = 0; i < deep; i++) { const out = Math.round(over * (i / (deep - 1)) ** 1.6); px.hline(x0 - out, y - deep + 1 + i, wd + out * 2, i % 2 ? dark : roof); }
    px.set(x0 - over - 1, y - 1, dark).set(x0 + wd + over, y - 1, dark).hline(x0 - over, y + 1, wd + over * 2, side);
  };
  if (floors === 2) tiles(base - (h >> 1), 2, 3);
  tiles(base - h, 3, 6);
  px.hline(x0 + 1, base - h - 6, wd - 2, dark).set(x0, base - h - 7, dark).set(x0 + wd - 1, base - h - 7, dark);
  for (let f = 0; f < floors; f++) for (let x = 3; x < wd - 5; x += 6) if (r() < 0.8) {
    const y = base - (h >> 1) * f - Math.min(8, (h / floors) | 0) + 1;
    px.rect(x0 + x, y, 3, 4, pick(r, FAR.lit)).set(x0 + x + 1, y + 1, '#E9B870');
  }
}
function lanternBack(w: number, seed: number): Px {
  const r = rng(seed * 19 + 5), h = BACKDROP_H, px = new Px(w, h), sea = h - SHORE;
  // the evening behind it, gone towards the top
  for (let y = 0; y < sea; y++) {
    const a = Math.round(Math.min(1, Math.ceil(((y - 4) / 74) * 7) / 7) * 215);
    if (a > 0) for (let x = 0; x < w; x++) px.set(x, y, FAR.sky + a.toString(16).padStart(2, '0'));
  }
  // where the canal goes under the bridge; the town on both sides of it
  const span = clampI(w * 0.2, 46, 74), bx = clampI(w * (0.3 + r() * 0.4), span * 0.6, w - span * 0.6), rad = span / 2 - 6;
  const moonX = clampI(bx + (r() < 0.5 ? -1 : 1) * (span * 0.55 + 10 + r() * 16), 14, w - 14), moonY = sea - 46;
  px.disc(moonX + 0.5, moonY + 0.5, 13, '#F1F1DF66')
    .disc(moonX + 0.5, moonY + 0.5, 9, '#FBF3DA').disc(moonX - 3, moonY - 1, 2, '#F2E6C4').disc(moonX + 3, moonY + 3, 1.6, '#F2E6C4')
    .disc(moonX + 2, moonY - 4, 1.2, '#F2E6C4');
  for (let i = 0; i < w / 40; i++) { const x = Math.floor(r() * w), y = 14 + Math.floor(r() * 34); if (Math.hypot(x - moonX, y - moonY) > 20) px.set(x, y, '#F4DDA6'); }
  for (let i = 0; i < w / 55; i++) {
    const x = 4 + Math.floor(r() * (w - 12)), y = 18 + Math.floor(r() * 40);
    if (Math.hypot(x - moonX, y - moonY) > 24) px.rect(x, y, 3, 3, '#F9D9A0').hline(x, y + 3, 3, '#EDB872').set(x + 1, y + 1, '#FFF3D6');
  } // lights let go into the sky
  for (let x = -8; x < w; ) { const wd = 15 + Math.floor(r() * 12); house(px, r, x, sea, wd, 24 + Math.floor(r() * 12), true); x += wd + 2 + Math.floor(r() * 7); }
  const tower = clampI(bx + (moonX > bx ? -1 : 1) * (span * 0.62 + 8 + r() * 14), 12, w - 12); // one that is taller
  for (let k = 0; k < 4; k++) {
    const hw = 9 - k * 1.6, y = sea - 22 - k * 10;
    px.rect(tower - hw + 2, y - 8, (hw - 2) * 2 + 1, 9, FAR.walls[1][0]);
    px.rect(tower - 1, y - 6, 3, 5, FAR.lit[k % 2]);
    for (let i = 0; i < 3; i++) px.hline(tower - hw - i, y - 10 + i, (hw + i) * 2 + 1, i % 2 ? '#76ABAA' : '#8FBDBB');
    px.set(tower - hw - 3, y - 9, '#76ABAA').set(tower + hw + 3, y - 9, '#76ABAA');
  }
  px.vline(tower, sea - 70, 8, '#76ABAA').rect(tower - 1, sea - 65, 3, 2, '#8FBDBB');
  px.rect(tower - 10, sea - 22, 21, 22, FAR.walls[1][0]);
  for (let x = -4; x < w; ) {
    const wd = 17 + Math.floor(r() * 14);
    if (x + wd < bx - span / 2 + 3 || x > bx + span / 2 - 5) house(px, r, x, sea, wd, 11 + Math.floor(r() * 10), false);
    x += wd + 1 + Math.floor(r() * 6);
  }
  // the bridge, steps up and steps down
  for (let x = -Math.ceil(span / 2) - 6; x <= span / 2 + 6; x++) {
    const k = Math.abs(x) / (span / 2 + 6), y = sea - Math.round((rad + 7) * Math.cos((k * Math.PI) / 2) ** 0.85) - 1;
    for (let Y = y; Y <= sea; Y++) if (Math.hypot(x, Y - sea) > rad) px.set(bx + x, Y, Y === y
      ? FAR.stone[2]
      : Math.hypot(x, Y - sea) < rad + 2 ? FAR.stone[2] : (x + Y * 3) % 9 === 0 ? FAR.stone[1] : FAR.stone[0]); else px.d[Y * w + clampI(bx + x, 0, w - 1)] = '#E6F3F0';
    if (x % 5 === 0) px.vline(bx + x, y - 4, 4, FAR.stone[1]); px.set(bx + x, y - 4, FAR.stone[2]);
  }
  for (const dx of [-rad * 0.7, 0, rad * 0.7]) {
    const y = sea - Math.round((rad + 7) * Math.cos((Math.abs(dx) / (span / 2 + 6)) * (Math.PI / 2)) ** 0.85) - 9;
    px.rect(bx + dx - 1, y, 3, 3, FAR.lit[0]).set(bx + dx, y + 1, '#FFF6DF');
  }

  // the canal: the town upside down in it, a trail under every light
  const over = [...px.d];
  for (let y = sea; y < h; y++) for (let x = 0; x < w; x++) {
    const d = y - sea, lean = [0, 0, 1, 1, 0, 0, -1, -1][d % 8], c = over[clampI(sea - 1 - d, 0, sea - 1) * w + clampI(x + lean, 0, w - 1)];
    const ring = Math.hypot(x - bx, d) <= rad, arch = Math.hypot(x - bx, d) < rad + 7 && !ring;
    px.set(x, y, d === 0 ? '#93BFBC' : d < 46 && ring ? '#E6F3F0' : d < 40 && arch ? '#B9D6D2' : c && c.length === 7 && d < 44 ? (FAR.lit.includes(c) ? '#F6DDAE' : '#C6DFDB') : '#D3E8E4');
  }
  for (let y = sea + 3; y < h; y += 2) for (let x = Math.floor(r() * 24); x < w; x += 14 + Math.floor(r() * 32)) px.hline(x, y, 5 + Math.floor(r() * 12), r() < 0.55 ? '#E9F5F2' : '#BBD9D5');
  for (let i = 0; i < 9; i++) px.hline(moonX - 4 + Math.floor(r() * 5), sea + 5 + i * 4, 4 + Math.floor(r() * 5), '#F8EFD3');
  for (let i = 0; i < w / 30; i++) {
    const x = Math.floor(r() * w), y = sea + 12 + Math.floor(r() * 34);
    px.hline(x - 1, y, 4, '#F2C98A').hline(x, y - 1, 2, '#FBE7BF').hline(x - 1, y + 2, 4, '#F8E3BC').hline(x, y + 4, 2, '#F8E3BC');
  } // lotus lights, a long way off
  mist(px, { from: 80, to: 38, seed });
  return px;
}

/* --------------------------------------------------- particles and creature */
const particles: ParticleSet = {
  speed: [20, 34],
  items: [
    [14, () => one(['.ooo.', 'oWwwo', 'owwvo', 'owvvo', '.ooo.'], { o: '#9DBFBA', W: '#FFFFFF', w: '#FAF7EF', v: '#E4DFD2' }), 'fall'], // a small one
    [8, () => one(['.ooo.', 'oWwko', 'owwvo', 'owvvo', '.ooo.'], { o: '#9DBFBA', W: '#FFFFFF', w: '#FAF7EF', v: '#E4DFD2', k: '#3A3B40' }), 'fall'],
    [26, (r) => one(pick(r, [['.a.', 'aba', '.a.'], ['a.a', '.b.', 'a.a'], ['.a', 'ab']]), { a: '#F4B45F', b: '#D98B35' }), 'fall'], // osmanthus
    [14, (r) => one(pick(r, [['ab'], ['a', 'b'], ['a.', '.b']]), { a: '#F0B8B6', b: '#E3979A' }), 'fall'],
    [18, () => one(['..a..', '.aba.', 'abcba', '.aba.', '..a..'], { a: '#FBE3B88c', b: '#F8CE8A', c: '#FFF6E2' }), 'twinkle'], // a light somewhere
    [14, () => one(['.a.', 'aba', '.a.'], { a: '#A5D3CD', b: '#5FABA8' }), 'twinkle'],
  ],
};
/** A yuanxiao on its way, bitten into: black sesame runs out of it. */
const BALL = [
  '....wwwwww.....', '..WWwwwwwwkk...', '.WWWwwwwwkKkk..', '.WWwwwwwwwkkkv.', 'WWwwwwwwwwwkkvv', 'wwwkwwwwkwwwkvv', 'wwwkwwwwkwwwkvv', 'wwpwwkkwwpwwvvv', 'wwwwwwwwwwwwvvv', '.wwwwwwwwwwvvv.', '.vwwwwwwwwvvvv.', '..vvvvvvvvvvv..', '....vvvvvvv....', '...tt....tt....', '...ttt...ttt...',
];
const critter: Critter = {
  px: new Px(17, 17).sprite(BALL, { W: '#FFFFFF', w: '#FAF6EC', v: '#DDD7C8', k: '#2A2B30', K: '#5D5A60', p: '#F0A6A8', t: TEAL[2] }, 1, 1)
    .outline((c) => (c === TEAL[2] ? TEAL[0] : '#6F9793')),
  faces: 1,
};

export const art: SkinArt = { stripH: MARKET_H, strip: lanternStrip, backdrop: lanternBack, particles, critter };
