// Halloween: the street has gone crooked, everybody is somebody else, and at the top of the garden stands the house with one
// eye, whose door is a mouth and whose doormat is its tongue. Something different is up behind its windows every time the
// light goes on. Clawd has come as a ghost, under a sheet. There is a real one about, a small one, and it is very taken with
// it. Round about: children in boxes and bandages, a skeleton whose dog likes bones, ghosts on a washing line, a witch on a
// vacuum cleaner. Nothing here is meant to frighten anybody.
import { BACKDROP_H } from '../look';
import { Px, noise2, rng, type Dice } from './px';
import { T, boxOf, clampI, fillBelow, flipped, hillLine, lay, mist, one, pick, shuffled, spread } from './kit';
import { BANG, MID, pose, script } from './clawd';
import { act, inOrder } from './stage';
import { GREY, SKINS, edge, kid, person, who, type KidLook, type Look, type Outfit, type Who } from './folk';
import type { Critter, Part, ParticleSet, SkinArt, Strip } from './types';

const STREET_H = 104, G = STREET_H - 9, top = G - 1; // the first row of the ground, and the row that feet stand on
/* ---------------------------------------------------------------- colours, deepest first */
const PLUM = ['#69497E', '#7F5C98', '#9878B0', '#B298C6', '#D0BEDE', '#EADFF2'], ACID = ['#6E8C22', '#93B530', '#B6D74A', '#D6EC82', '#EFF8C4'],
  PUMP = ['#BC6020', '#DF7E2A', '#F49D42', '#FBC277', '#FEE3B4'];
const SHEET = ['#A996BE', '#D6CAE3', '#EFE8F5', '#FFFEFC'], WOOD = ['#6B5263', '#8B6E7E', '#AD909E', '#D0B9C2'],
  STEEL = ['#7D7792', '#A29DB6', '#CECBDB'], ROSE = ['#B94A76', '#DC7A9E', '#F4B4C8'], FUR = ['#746086', '#8B7698'];
const GRASS = ['#7D9240', '#97AD4B', '#B1C661', '#CBDC86'], CLAY = '#D77757', EYE = '#141414', NIGHT = '#66517F', PANE = ['#7E699B', '#9785B1'], INK = '#3F2F4E', GLOW = '#FFE680';

/** The line round a thing: a deeper shade of itself, never black. */
function line(c: string): string {
  if (c.length > 7 || c === GLOW || c === CLAY || c === EYE) return '';
  for (const ramp of [PLUM, ACID, PUMP, WOOD, STEEL, ROSE, GRASS]) {
    const i = ramp.indexOf(c);
    if (i >= 0) return i > 1
      ? ramp[i - 2]
      : { [PLUM[0]]: '#583A6C', [ACID[0]]: '#556E1A', [PUMP[0]]: '#8E4718', [WOOD[0]]: '#523E4E', [STEEL[0]]: '#625C78', [ROSE[0]]: '#8C3459', [GRASS[0]]: '#64772F' }[ramp[0]]!;
  }
  if (SHEET.includes(c)) return c === SHEET[0] ? '#8A76A2' : SHEET[0];
  if (FUR.includes(c) || c === NIGHT || c === INK) return '#5C4771';
  if (c === '#4A3A40' || c === '#3B3540' || c === '#2F2B33') return '#5B4A62';
  return c === GREY ? '#9C93AC' : edge(c);
}
type Rows = string[];
type Pal = Record<string, string>;
/** A small drawing with its line round it; it starts one px up and left of where it is typed. */
const framed = (rows: Rows, pal: Pal, flip = false): Px => new Px(Math.max(...rows.map((s) => s.length)) + 2, rows.length + 2).sprite(rows, pal, 1, 1, { flip }).outline(line);
const put = (on: Px, rows: Rows, pal: Pal, x: number, y: number, flip = false): void => lay(on, framed(rows, pal, flip), x - 1, y - 1);
/** The same with room over it, for a hat. */
const raised = (p: Px, up: number, left = 0, right = 0): Px => { const q = new Px(p.w + left + right, p.h + up); lay(q, p, left, up); return q; };

/* ------------------------------------------------------------ the people */
const OUTFITS: Outfit[] = [
  [PLUM[3], PLUM[2], ACID[2], '#8C7F92', '#766A7E'], [PUMP[2], PUMP[1], SHEET[3], PLUM[2], PLUM[1]], [ACID[1], ACID[0], SHEET[3], PLUM[3], PLUM[2]],
  [SHEET[2], SHEET[1], PUMP[1], WOOD[1], WOOD[0]], [PLUM[1], PLUM[0], PUMP[2], STEEL[1], STEEL[0]], [ROSE[1], ROSE[0], SHEET[3], PLUM[2], PLUM[1]],
];
const OLD: Partial<Who> = { e: GREY };
/** A laughing mouth is red inside, not black: row `y` of the face. */
const lips = (p: Px, y: number, pal: Who): Px => { for (let x = 4; x < 11; x++) if (p.get(x, y) === pal.k) p.set(x, y, pal.s === SKINS[3] ? '#6E2F38' : '#B4525F'); return p; };
const grown = (pal: Who, { over, ...look }: Look): Px => person(pal, { line, ...look, over: (p) => { lips(p, 9, pal); over?.(p); } });
const child = (pal: Who, { over, ...look }: KidLook): Px => kid(pal, { line, ...look, over: (p) => { lips(p, 8, pal); over?.(p); } });
/** A hat with a point that has had enough of standing up: nine rows, the brim is the last. */
const HAT: Rows = ['.hh.........', '..hhh.......', '...hhh......', '....hhhh....', '....hhhH....', '...hhhhhH...', '...ttattt...', '..hhhhhhHH..', 'HHHHHHHHHHHH'];
const hatted = (p: Px, c = [PLUM[1], PLUM[0], ACID[2]], x = 1, y = 0, flip = false): Px => {
  const q = raised(p, 6);
  put(q, HAT, { h: c[0], H: c[1], t: c[2], a: PUMP[2] }, x, y + 1, flip);
  return q;
};
/** What everybody has with them tonight. */
const PAIL: Rows = ['.s.s.', 's...s', 'poopo', 'okoko', 'oykyo', '.ooo.'], PAILS: Pal = { s: STEEL[0], p: PUMP[1], o: PUMP[2], k: PUMP[0], y: GLOW };

/** Who the children are this evening: 21 wide and 28 high, the middle column 10, the feet on row 26. */
const COSTUMES = ['robot', 'mummy', 'pumpkin', 'wizard', 'dragon', 'bat', 'corn'] as const;
type Costume = (typeof COSTUMES)[number];
function dressed(r: Dice, what: Costume, n = 0): Px {
  const p = new Px(21, 28), pal = who(r, pick(r, OUTFITS)), face: KidLook['face'] = n % 2 ? 'laugh' : 'smile', at = (rows: Rows, own: Pal, x: number, y: number) => put(p, rows, own, x, y);
  if (what === 'robot') { // two boxes and the hose of a dryer
    lay(p, child(pal, { head: 'bare', body: 'tee', face, left: 'back', right: 'back' }), 4, 13);
    at([
      '....r....', '....s....', 'aaaaaaaaa', 'aSSSSSSSd', 'aSssssseSd'.slice(0, 9), 'aSkssskSd', 'aSssssSSd', 'aaaaaaadd',
    ], { r: PUMP[1], s: pal.s, a: STEEL[2], d: STEEL[1], S: pal.e, e: pal.e, k: INK }, 6, 8);
    at(['aaaaaaaaadd', 'aagaoaaaadd', 'aaaaaaakkdd', 'aagggaaaadd', 'aaaaaaaaadd'], { a: STEEL[2], d: STEEL[1], g: ACID[2], o: PUMP[1], k: PLUM[2] }, 5, 19);
    for (const s of [-1, 1]) for (let i = 0; i < 5; i++) p.set(10 + s * (7 + (i > 2 ? 0 : 1)), 19 + i, i % 2 ? STEEL[0] : STEEL[2]); p.set(2, 24, pal.s).set(18, 24, pal.s);
    p.hline(9, 15, 3, n % 2 ? '#B4525F' : pal.c);
  } else if (what === 'mummy') { // coming undone
    const k = kid({
      ...pal, e: SHEET[2], j: SHEET[2], J: SHEET[1], t: SHEET[2], p: SHEET[2], P: SHEET[1], b: SHEET[1], c: pal.s,
    }, { head: 'bare', body: 'jacket', face: 'smile', left: 'fore', right: 'fore', line });
    for (let y = 0; y < k.h; y++) for (let x = 0; x < k.w; x++) {
      const c = k.get(x, y);
      if (!c || c === SHEET[0]) continue;
      const slant = (y * 2 + Math.floor(x / 3)) % 4;
      if (y > 6 && y < 8 && x > 3 && x < 9) continue;
      if (SHEET.includes(c) || c === pal.s) k.set(x, y, slant === 0 ? SHEET[1] : SHEET[3]);
    }
    lay(p, k, 4, 13); at(['ww....', '.www..', '...www', 'w....w', '.wwww.'], { w: SHEET[3] }, 14, 22);
  } else if (what === 'pumpkin') {
    lay(p, child(pal, { head: 'bare', body: 'tee', face, left: 'out', right: 'out' }), 4, 12);
    const q = new Px(21, 28).ellipse(10.5, 21.5, 7.4, 5, (x, y) => (y < 18 && Math.abs(x - 10) < 3
      ? PUMP[3]
      : [2, 1, 2, 2, 1, 2, 3, 2, 1, 2, 2, 1, 1].map((i) => PUMP[i])[(x - 4 + 13) % 13]))
      .outline(line); lay(p, q, 0, 0);
    p.rect(7, 20, 2, 2, GLOW).rect(12, 20, 2, 2, GLOW).hline(7, 23, 7, GLOW).set(9, 24, GLOW).set(11, 24, GLOW); p.vline(8, 26, 1, pal.b).vline(12, 26, 1, pal.b);
    at(['...gg..', '..gg...', '.ooooo.', 'oOoOoOo'], { g: ACID[0], o: PUMP[2], O: PUMP[1] }, 7, 11);
  } else if (what === 'wizard') { // the hat is somebody else's
    const c = pick(r, [[ACID[1], ACID[0], PUMP[2]], [PLUM[2], PLUM[1], ACID[3]]]);
    lay(p, child({ ...pal, j: c[0], J: c[1], t: c[2], w: c[2] }, { head: 'bare', body: 'dress', face: 'up', left: 'down', right: 'fore' }), 4, 13);
    at([
      '.hh...........', 'hhhh..........', 'h..hhh........', '....hhhy......', '.....hhhhh....', '.....hhyhhh...', '.....hhhhhH...', '....hhhhhyhH..',
      '....hyhhhhhH..', '...tttttttttt.', 'HHHHHHHHHHHHHH',
    ], { h: c[0], H: c[1], y: GLOW, t: c[2] }, 3, 7);
    at(['wwwww', '.www.', '..w..'], { w: SHEET[3] }, 8, 20); p.vline(17, 14, 12, WOOD[0]).sprite(['.y.', 'yyy', '.y.'], { y: GLOW }, 16, 12);
  } else if (what === 'dragon') { // one piece, with a tail
    at(['.......gg', '......ggg', '..o..gggo', '.gggggggo', 'gggggggo.', 'ggggggg..'], { g: ACID[1], o: PUMP[2] }, 12, 20);
    lay(p, child({
      ...pal, j: ACID[1], J: ACID[0], t: ACID[3], p: ACID[1], P: ACID[0], b: ACID[0],
    }, { head: 'bare', body: 'jacket', face, left: 'fore', right: 'up', extra: (k) => k.rect(5, 9, 3, 4, ACID[3]) }), 4, 13);
    at(['...o...o...', '..gog.ggo..', '.gggggggggo', '.gkgggkgggg', '.gggggggggo', '.gwgwgwgwg.', '.g.......g.'], { g: ACID[1], o: PUMP[2], k: INK, w: SHEET[3] }, 5, 9);
  } else if (what === 'bat') {
    at([
      'c...............c', 'cc.............cc', 'ccc...........ccc', 'cccc.........cccc', '.cccc.......cccc.', '.ccccc.....ccccc.',
      '.cc.cc.....cc.cc.', '.c..c.......c..c.',
    ], { c: PLUM[1] }, 2, 16);
    lay(p, child({ ...pal, j: PLUM[2], J: PLUM[1], t: PUMP[2], p: PLUM[2], P: PLUM[1] }, { head: 'bare', body: 'jacket', face, left: 'back', right: 'back' }), 4, 13);
    at(['c.....c', 'cc...cc', 'ccccccc', 'c.....c'], { c: PLUM[1] }, 7, 12);
  } else { // a piece of candy corn
    lay(p, child(pal, { head: 'bare', body: 'tee', face, left: 'out', right: 'out' }), 4, 13);
    for (let y = 7; y < 25; y++) {
      const hw = Math.round(1 + (y - 7) * 0.42);
      for (let x = -hw; x <= hw; x++) {
        if (y > 15 && y < 19 && Math.abs(x) < 3) continue;
        p.set(10 + x, y, y < 13 ? SHEET[3] : y < 20 ? (x === hw ? PUMP[1] : PUMP[2]) : x === hw ? '#E9B73E' : '#F8D25C');
      }
    }
    for (let y = 6; y < 25; y++) {
      const hw = Math.round(1 + (y - 7) * 0.42) + 1;
      if (y > 6) for (const s of [-hw, hw]) p.set(10 + s, y, y < 13 ? SHEET[0] : PUMP[0]); else p.hline(9, y, 3, SHEET[0]);
    } p.hline(3, 25, 15, PUMP[0]).hline(8, 19, 5, PUMP[0]).hline(8, 15, 5, pal.e);
  }
  if (what !== 'robot') put(p, PAIL, PAILS, n % 2 ? 0 : 1, what === 'mummy' ? 19 : 20);
  return p;
}

/* ------------------------------------------------------------- the street */
/** A piece of the street on paper of its own, so that it can be turned round: what is behind, thin things without a line, what is in front, who is nearest. */
interface Spot { back: Px; mid: Px; thread: Px; front: Px; parts: Part[]; late: Part[]; r: Dice; look: number }
type Kind = Part['type'];
/** Adds somebody who moves a little. */
const moves = (q: Spot, type: Kind, px: Px, x: number, y: number, dur: number, amp = 1): void => {
  q.parts.push({ type, px, x, y, dur: T(dur + q.r() * 0.8), delay: T(-q.r() * dur), ...(type === 'sway' ? { amp } : {}) });
};
/** One of the children, in what it has come as; the middle of it at x. */
const guest = (q: Spot, what: Costume, x: number, n: number, type: Kind = 'bob'): void => {
  const p = dressed(q.r, what, n);
  moves(q, type, n % 3 === 2 ? flipped(p) : p, x - 10, top - 26, type === 'hop' ? 3.4 : 1.9);
};
/** The costumes in another order for every piece that needs some. */
const rack = (r: Dice): Costume[] => shuffled(r, COSTUMES);
/** Small things that rise and are gone. */
const rises = (q: Spot, px: Px[], x: number, y: number, rise0: number, drift: number, dur: number): void => px.forEach((p, i) => q.late.push({
  type: 'puff', px: p, x: x + (i % 3) * 2 - 2, y, rise: rise0, drift: drift * (i % 2 ? -0.6 : 1), dur, delay: T(-(i / px.length) * dur),
  at: T((i + 0.5) / px.length),
}));
const bubble = (c: string, s: number): Px => new Px(s + 2, s + 2).disc((s + 2) / 2, (s + 2) / 2, s / 2, c).outline(line);

/** What people have cut into pumpkins, some of them with a steady hand. */
const CUTS: Record<string, Rows> = {
  grin: [
    '.y.....y.', 'yyy...yyy', '.........', 'yy.....yy', '.yyyyyyy.', '..y.y.y..',
  ], braces: [
    'yy.....yy', 'yy.....yy', '.........', 'yyyyyyyyy', 'ssasasass', '.yyyyyyy.',
  ], botched: ['yyyyy....', 'yyyyy..y.', '.yyy..yy.', '.......y.', '.yy......', 'yyyyyy...', '...yyyyy.'],
  proud: [
    '.yy...yy.', 'y..y.y..y', '.........', '.y.....y.', '.yy...yy.', '..yyyyy..',
  ], oh: ['.yy...yy.', '.yy...yy.', '.........', '...yyy...', '...yyy...', '...yyy...'], sly: ['yy.....yy', '.yy...yy.', '..y...y..', '.........', '......yy.', '.yyyyyy..'],
  small: ['y...y', 'yy.yy', '.....', 'y.y.y', '.yyy.'], small2: ['yy.yy', 'yy.yy', '.....', '.yyy.'], small3: ['y...y', '.y.y.', '.....', 'yyyyy', '.y.y.'], wink: ['yy...', 'yy.yy', '.....', 'yyyyy', '.yyy.'],
};
function gourd(on: Px, cx: number, base: number, rx: number, ry: number, cut: keyof typeof CUTS | '', tall = false): void {
  const p = new Px(rx * 2 + 5, ry * 2 + 9), mx = rx + 2, my = p.h - ry - 2, rows = cut ? CUTS[cut] : [];
  p.ellipse(mx + 0.5, my + 0.5, rx, ry, (x, y) => {
    const u = (x - mx) / rx, rib = Math.abs(Math.round(Math.asin(clampU(u)) * 2.6)) % 2;
    return y > my + ry * 0.62 ? PUMP[0] : u < -0.3 && y < my ? (rib ? PUMP[2] : PUMP[3]) : u > 0.62 || rib ? PUMP[1] : PUMP[2];
  });
  p.sprite(tall ? ['.gg', '.g.', 'gg.', 'gg.'] : ['.gg', 'gg.'], { g: ACID[0] }, mx - 1, my - ry - (tall ? 3 : 1)); p.outline(line);
  if (cut) p.sprite(rows, { y: GLOW, s: STEEL[2], a: STEEL[0] }, mx - (rows[0].length >> 1), my - (rows.length >> 1) + 1);
  lay(on, p, cx - mx, base - p.h + 2);
}
const clampU = (v: number): number => Math.max(-1, Math.min(1, v));

/** The best of the year. One has had its teeth done, one was cut by somebody in a hurry, one has won. */
function patch(q: Spot): void {
  const { back, mid, thread, front, r, look } = q, big = shuffled(r, ['grin', 'braces', 'botched', 'proud', 'oh', 'sly'] as const),
    small = shuffled(r, ['small', 'small2', 'small3', 'wink'] as const);
  for (const [x, n] of [[4, 17], [28, 22], [53, 15]]) {
    back.vline(x, top - n, n + 1, WOOD[1]).vline(x + 1, top - n, n + 1, WOOD[2]);
  } for (let x = 2; x < 56; x++) { back.set(x, top - 12 - Math.round(2 * Math.sin(x / 9)), WOOD[1]).set(x, top - 6 - Math.round(1.6 * Math.sin(x / 7 + 2)), WOOD[1]); }
  gourd(mid, 13, top - 4, 9, 7, big[0], true); gourd(mid, 43, top - 3, 10, 8, big[1]); gourd(front, 28, top + 1, 9, 7, big[2], true); gourd(front, 6, top + 1, 5, 4, small[0]); gourd(front, 51, top + 1, 5, 4, small[1]); gourd(front, 40, top + 2, 4, 3, look % 2 ? small[2] : '');
  for (const [x, y] of [[17, 0], [35, 1], [45, 0], [21, -6]]) thread.sprite(['.g..g', 'ggg.g', '.gggg', '..g..'], { g: GRASS[0] }, x, top - 3 + y);
  const won = big.indexOf('proud') < 3
    ? [13, 43, 28][big.indexOf('proud')]
    : 28; put(front, ['.aaa.', 'awwwa', 'awwwa', '.aaa.', '.a.a.', 'a...a'], { a: ACID[1], w: ACID[4] }, won + 5, top - 12);
  if (look % 3 === 0) moves(q, 'hop', framed(['..kk...', '.kkkk..', 'okykkk.', '..kkkkk', '..kkk.k', '...o...'], { k: FUR[0], y: GLOW, o: PUMP[1] }), 24, top - 23, 4); // a crow on the fence
}

/** Everybody is waiting to be let in, or has forgotten what for. */
function queue(q: Spot): void {
  const all = rack(q.r).slice(0, 2); [10, 31].forEach((x, i) => guest(q, all[i], x, i + q.look, i ? 'bob' : 'hop')); horse(q, 42);
}
/** Two in one horse. They do not agree. */
function horse(q: Spot, x: number): void {
  const p = new Px(42, 28), { r } = q, a = who(r, pick(r, OUTFITS)), b = who(r, pick(r, OUTFITS));
  p.ellipse(20.5, 15.5, 13.5, 6, (X, Y) => (Y > 18
    ? WOOD[1]
    : (X * 3 + Y * 5) % 17 < 5 && X > 12 ? SHEET[2] : WOOD[2])); for (const [X, w] of [[10, a], [14, a], [25, b], [29, b]] as const) p.rect(X, 20, 3, 5, WOOD[1])
      .rect(X, 25, 3, 1, w.p).rect(X - (X < 20 ? 1 : 0), 26, 4, 1, w.b);
  p.sprite([
    '..a...a...', '..aaaaa...', '.aaaaaam..', 'aawkaaamm.', 'aaaaaaamm.', 'aaaaaaaamm', 'nnnaaaaamm', 'nknaaaaamm', 'nnnaaaaaam', '....aaaaaa',
    '.....aaaaa', '......aaaa',
  ], { a: WOOD[2], n: WOOD[3], k: INK, w: SHEET[3], m: PUMP[1] }, 1, 1); p.line(33, 13, 37, 12, PUMP[1]).line(37, 12, 38, 20, PUMP[1]).line(38, 12, 39, 19, PUMP[1]);
  p.outline(line); for (let k = 0; k < 6; k++) p.set(20, 11 + k, k % 2 ? SHEET[3] : PLUM[2]); // the seam, and who looks out of it
  p.rect(23, 10, 7, 6, b.s)
    .rect(23, 9, 7, 2, b.e).set(25, 12, INK).set(28, 12, INK).hline(25, 14, 3, b.s === SKINS[3] ? '#6E2F38' : '#B4525F').set(24, 13, b.c)
    .set(29, 13, b.c); p.rect(9, 14, 4, 3, NIGHT).set(10, 15, SHEET[3]).set(12, 15, SHEET[3]);
  moves(q, 'pace', p, x, top - 26, 4);
}

const BONES: Rows = [
  '..wwwwwww....', '.wwwwwwwww...', '.wkkwwwkkw...', '.wkkwwwkkw...', '.wwwwkwwww...', '..wwwwwww....', '..wkwkwkw....', '.....w.......',
  '...wwwwwww...', '..w..www..w..', '.w.wwwwww.w..', '.w...ww...w..', 'w..wwwww...w.', '.....w......w', '...wwwww.....', '...w...w.....',
  '...w...w.....', '...w...w.....', '..ww..ww.....',
];
const BONE = ['#FFFBEF', '#E6DCCB', '#8F7A9E'];
/** Walking the dog. It has found a bone it likes, and somebody is still attached to it. */
function bones(q: Spot): void {
  const { late, r } = q, coat = pick(r, [[PUMP[1], PUMP[0], PUMP[3]], [WOOD[1], WOOD[0], WOOD[3]], ['#C9A06E', '#AB8354', '#EBD3AC']]);
  for (const of of [0, 1]) {
    const p = new Px(56, 30), sk = new Px(18, 24); for (let y = 0; y < BONES.length; y++) for (let x = 0; x < 13; x++) {
      const c = BONES[y][x];
      if (c !== '.' && !(x > 9 && y > 8 && y < 14)) sk.set(1 + x - (y < 12 ? of : 0), 2 + y, c === 'w' ? (x > 8 || (y > 6 && x < 4) ? BONE[1] : BONE[0]) : INK);
    } sk.outline(() => BONE[2]);
    lay(p, sk, 3, 8); // a hat, askew, a hand that will not let go, a lead
    put(p, HAT, { h: PLUM[2], H: PLUM[1], t: ACID[2], a: PUMP[2] }, 3 - of, 1);
    const X = 15 - of; const arm = new Px(16, 6).sprite(['...........w.', 'wwwwwwwwwwww.', '...........ww'], { w: BONE[0] }, 1, 1).outline(() => BONE[2]); lay(p, arm, X - 1, 17);
    const d = new Px(26, 16).sprite([
      '....CC..C...........c.', '...cccccCC.........cc.', '..ckcccccC........cc..', '.kccccccccc.ccccccc...', '.cccccccccccccccccc...',
      '..wwwccccccccccccccc..', '....wwccccccccccccccc.', '.....cccwwwwwwwcccccc.', '.....cc.cc......cc.cc.',
      of ? '....cc.cc.......cc..cc' : '....cc..cc......cc.cc.', of ? '....cc.cc......cc..cc.' : '...cc..cc.......cc..cc',
    ], { c: coat[0], C: coat[1], w: coat[2], k: INK }, 1, 2)
      .outline(line);
    for (let x = 0; x < 3; x++) d.set(10, 5 + x, ACID[1]); lay(p, d, 26 + of, 13); p.line(37 + of, 19, 20, 12, ACID[0]).line(20, 12, 7, 19, ACID[0]);
    q.parts.push({ type: 'frame', px: p, x: 0, y: top - 27, of, n: 2, dur: 0.62 });
  }
  late.push({ type: 'blink', px: one(['a.a', '.a.', 'a.a'], { a: PUMP[1] }), x: 24, y: top - 16, dur: 0.9 });
}

/** A tree that has seen better years. All the bats have gone to bed but one, who is the wrong way up and proud of it. */
function batTree(q: Spot): void {
  const { mid, thread, front, r, look } = q, bark = [WOOD[0], WOOD[1], WOOD[2]], limb = (x0: number, y0: number, x1: number, y1: number, w: number) => {
    for (let i = 0; i < w; i++) mid.line(x0 + i, y0, x1 + Math.floor(i / 2), y1, bark[i === 0 ? 2 : i === w - 1 ? 0 : 1]);
  };
  limb(20, top, 22, top - 22, 7); limb(21, top - 18, 26, top - 42, 5); limb(25, top - 40, 20, top - 58, 3); limb(26, top - 40, 34, top - 52, 3); limb(22, top - 24, 8, top - 36, 4); limb(9, top - 35, 3, top - 47, 2); limb(24, top - 30, 40, top - 38, 4); limb(39, top - 37, 44, top - 48, 2); limb(20, top - 56, 13, top - 64, 2); limb(34, top - 51, 32, top - 60, 2); limb(9, top - 34, 2, top - 33, 2);
  mid.line(18, top, 14, top + 1, WOOD[1])
    .line(27, top, 31, top + 1, WOOD[1]); mid.rect(23, top - 14, 4, 5, NIGHT).set(24, top - 12, GLOW).set(26, top - 12, GLOW); // and somebody lives in it
  const asleep: Rows = ['.f...f.', '.ccccc.', 'ccCcCcc', 'cccCccc', 'ccCcCcc', '.ccccc.', '.cFFFc.', '.FkFkF.', '..FrF..', '.cc.cc.', '.c...c.'],
    wake: Rows = ['cc.......cc', 'cCc.c.c.cCc', 'cCCcccccCCc', '.cCkFFkCCc.', '..cFFFFFc..', '..cFkkkFc..', '...cwrwc...', '....f.f....'];
  const pal: Pal = { c: FUR[0], C: PLUM[2], F: FUR[1], f: WOOD[0], k: INK, r: ROSE[1], w: SHEET[3] };
  for (const [x, y] of shuffled(r, [[4, 33], [12, 33], [30, 33], [36, 36], [28, 45]])
    .slice(0, 4)) moves(q, 'sway', framed(asleep, { ...pal, k: pick(r, [WOOD[0], FUR[0]]) }), x - 4, top - y, 3 + r());
  moves(q, 'hop', framed(wake, pal), look % 2 ? 32 : 18, top - (look % 2 ? 60 : 66), 4.2);
  for (const [x, y] of [[17, 1], [30, 0], [36, 1]]) thread.sprite(['.a.', 'aba'], { a: PUMP[1], b: PUMP[2] }, x, top - 1 + y - 1); void front;
}

/** The soup is ready when it stops looking back. */
function cauldron(q: Spot): void {
  const { back, mid, front, thread, r } = q, w = who(r, OUTFITS[0], { ...OLD, j: PLUM[2], J: PLUM[1] });
  for (const [x, d] of [[13, 1], [31, -1]]) mid.line(x, top + 1, x + d * 4, top - 5, WOOD[0]).line(x + 1, top + 1, x + 1 + d * 4, top - 5, WOOD[1]);
  mid.ellipse(22.5, top - 9, 11, 8, (x, y) => (x < 17 && y < top - 7 ? '#8E88A2' : x > 28 || y > top - 5 ? '#68627C' : STEEL[0]))
    .rect(11, top - 17, 23, 3, STEEL[1]).hline(11, top - 15, 23, STEEL[0]); mid.hline(13, top - 17, 19, ACID[2]);
  for (let of = 0; of < 2; of++) {
    const f = new Px(20, 7);
    for (const [x, h] of [[3, 4 + of], [8, 6 - of], [13, 5 + of], [17, 3]]) f.vline(x, 7 - h, h, PUMP[2]).vline(x + 1, 8 - h, h - 1, PUMP[3]).vline(x - 1, 9 - h, h - 2, PUMP[1]);
    q.parts.push({ type: 'frame', px: f, x: 13, y: top - 5, of, n: 2, dur: 0.5 });
  } for (let i = 0; i < 5; i++) front.hline(12 + i * 4, top + (i % 2), 5, WOOD[i % 3]);
  for (const [x, s] of [[15, 4], [21, 5], [27, 4]]) back.disc(x + 0.5, top - 17, s / 2 + 0.8, ACID[2]).set(x - 1, top - 19, ACID[4]);
  put(back, ['.gg.gg...', 'gwkgwkg..', 'ggggggg..', '.grrrg...', 'ggggggg..'], { g: ACID[1], w: SHEET[3], k: INK, r: ROSE[0] }, 23, top - 22); // it says it is lovely in there
  const c = hatted(grown(w, { head: 'bun', body: 'robe', face: q.look % 2 ? 'laugh' : 'up', left: 'fore', beside: 0 })), p = raised(c, 0, 9, 0); p.line(11, 15, 3, 9, WOOD[2]).line(12, 15, 4, 9, WOOD[1]);
  moves(q, 'sway', p, 23, top - 22, 1.4, 2); rises(q, [bubble(ACID[2], 3), bubble(ACID[3], 4), bubble(ACID[2], 2), bubble(ACID[3], 3)], 20, top - 20, 26, 5, 5);
  thread.set(8, top, ACID[2]).set(9, top + 1, ACID[1]);
}

/** A fence nobody has ever got straight, and the one whom it belongs to. */
function catFence(q: Spot): void {
  const { mid, back, r, look } = q; mid.rect(1, top - 10, 36, 2, WOOD[1]).rect(1, top - 4, 36, 2, WOOD[1]);
  for (let i = 0; i < 6; i++) {
    const x = 2 + i * 6 + Math.floor(r() * 2), n = 14 + Math.floor(r() * 5), t = Math.floor(r() * 3) - 1;
    for (let k = 0; k < n; k++) mid.rect(x + Math.round((k / n) * t), top - k, 4, 1, k > n - 2 ? WOOD[3] : i % 2 ? WOOD[2] : '#BFA5B1')
      .set(x + Math.round((k / n) * t) + 3, top - k, WOOD[1]);
    mid.set(x + t + 1, top - n, WOOD[2]).set(x + t + 2, top - n, WOOD[2]);
  }
  const cat: Rows = [
    'c....c.......', 'cc..cc.......', 'cccccc.......', 'cyccyc.....cc', 'cccccc....cc.', '.cppc.....c..', '.ccccccc..cc.', 'ccccccccc..c.',
    'cccccccccc.c.', 'ccccccccccc..', '.cc.cccc.cc..',
  ], pal = { c: FUR[0], y: ACID[2], p: ROSE[2] };
  const p = new Px(16, 21); put(p, cat, pal, 2, 9); put(p, HAT.slice(1), { h: PUMP[1], H: PUMP[0], t: ACID[2], a: GLOW }, 0, 2); moves(q, 'sway', p, 11, top - 34, 3.4);
  if (look % 2) gourd(back, 32, top - 14, 5, 4, 'small'); else moves(q, 'bob', framed([
    '.aaa.aaa.', 'aywaaywaa', 'aakaaakaa', '.aaaoaaa.', '.bbbbbbb.', '..bwbwb..', '..o...o..',
  ], { a: WOOD[2], b: WOOD[3], y: GLOW, w: GLOW, k: INK, o: PUMP[1] }), 27, top - 24, 4);
}

/** A table for two. The host has put on a bow tie; the guest is not sure that this was a good idea. */
function dinner(q: Spot): void {
  const { back, thread, mid, front, r } = q, cx = 23, cy = top - 25;
  for (const x of [2, 43]) {
    back.rect(x, top - 44, 2, 45, WOOD[1]).vline(x, top - 44, 45, WOOD[2]);
  } back.line(3, top - 44, 23, top - 48, WOOD[1]).line(23, top - 48, 44, top - 44, WOOD[1]);
  for (let a = 0; a < 8; a++) thread.line(cx, cy, cx + Math.round(19 * Math.cos((a / 4) * Math.PI)), cy + Math.round(20 * Math.sin((a / 4) * Math.PI)), SHEET[1]);
  for (const s of [6, 11, 16]) for (let a = 0; a < 8; a++) {
    const u = (a / 4) * Math.PI, v = ((a + 1) / 4) * Math.PI, m = (u + v) / 2, k = s * 0.84;
    thread.line(Math.round(cx + s * Math.cos(u)), Math.round(cy + s * Math.sin(u)), Math.round(cx + k * Math.cos(m)), Math.round(cy + k * Math.sin(m)), SHEET[1])
      .line(Math.round(cx + k * Math.cos(m)), Math.round(cy + k * Math.sin(m)), Math.round(cx + s * Math.cos(v)), Math.round(cy + s * Math.sin(v)), SHEET[1]);
  }
  thread.sprite(['.a.a.', 'aaaaa', 'aaaaa', '.aaa.', '..a..'], { a: ROSE[1] }, cx - 2, cy - 14);
  const spider: Rows = [
    '..f..f.....f..f..', '.f.f..fffff..f.f.', 'f..f.fffffff.f..f', 'f...fffwwfwwff..f', '..f.fffwkfwkff...', '.f.fffffffffff.f.', 'f.f.fffrrrfff.f.f',
    'f..f.fffffff.f..f', '..f..aa.a.aa..f..', '..f..aaaaaaa..f..', '..f..aa.a.aa..f..',
  ], fly: Rows = ['..rr..rr...', '.rrRr.rRrr.', '.rrrrfrrrr.', '..rrfffrr..', 's...fkf...s', 'ss..wwwd.ss', 'sss.dddd.ss', '.sssdddds..', '...dddddd..', '..dddddddd.', '....f..f...'];
  moves(q, 'bob', framed(spider, { f: FUR[1], w: SHEET[3], k: INK, r: ROSE[1], a: ACID[2] }), -1, top - 20, 2.6); moves(q, 'sway', framed(fly, {
    r: ROSE[1], R: ROSE[2], f: FUR[0], k: INK, w: SHEET[3], d: ACID[2], s: '#D9E3EC',
  }), 31, top - 16, 0.5);
  mid.rect(17, top - 9, 13, 2, SHEET[3])
    .rect(16, top - 8, 15, 4, SHEET[2]).vline(19, top - 7, 3, SHEET[1]).vline(26, top - 7, 3, SHEET[1]).rect(18, top - 4, 2, 5, WOOD[1])
    .rect(27, top - 4, 2, 5, WOOD[1]); front.rect(23, top - 13, 1, 4, SHEET[3]).outline(line); thread.set(20, top - 10, STEEL[1])
      .hline(19, top - 10, 3, STEEL[2]).hline(26, top - 10, 3, STEEL[2]);
  for (let of = 0; of < 2; of++) q.parts.push({
    type: 'frame', px: one(of ? ['.a.', 'aba', 'aba'] : ['.a', 'ab', 'ab'], { a: PUMP[2], b: GLOW }), x: 22, y: top - 17, of, n: 2, dur: 0.7,
  }); void r;
}

/** It says to take one. Somebody cannot read, and does not feel well. */
function bowl(q: Spot): void {
  const { mid, front, thread, parts } = q; mid.rect(3, top - 11, 18, 2, SHEET[3])
    .rect(2, top - 10, 20, 6, PLUM[4]).rect(5, top - 4, 2, 5, WOOD[1]).rect(17, top - 4, 2, 5, WOOD[1]); for (let x = 3; x < 22; x += 4) mid.rect(x, top - 5, 2, 2, PLUM[3]);
  put(front, ['.oooooo.', 'oooooooo', 'pppppppp'], { o: PUMP[2], p: PUMP[1] }, 3, top - 14); front.vline(17, top - 20, 9, WOOD[1]); put(front, [
    '...ww....', '...ww....', '...ww....', '.w.wwwww.', '.wwwwwwww', '..wwwwwww', '...wwwww.',
  ], { w: PUMP[4] }, 13, top - 27);
  const coon = new Px(24, 14).sprite([
    '..a....a..............', '.awa..awa.............', '.aaaaaaaa..bbbbb......', 'awwaaaawwabbwwwbbb....', 'akkkaakkkbbwwwwwwbba..',
    'akkkwwkkkbwwwwwwwwba..', '.wwwknwwwbwwwwwwwwbcac', '..wwwwwwabbwwwwwwbba.a', '...aaaa.a.bbbbbbbbaa.c',
  ], { a: STEEL[1], b: STEEL[0], w: SHEET[3], k: FUR[0], n: INK, c: FUR[0] }, 1, 4)
    .outline(line);
  parts.push({ type: 'bob', px: coon, x: 12, y: top - 12, dur: 2.6 }); for (const [x, y, k] of [[4, 0, 0], [9, 1, 2], [27, 1, 1], [33, 0, 0], [12, -14, 2]] as const) thread.sprite(['a.a', '.b.', 'a.a'].slice(k % 2 ? 0 : 1), { a: WRAPS[k].a, b: WRAPS[k].b }, x, top - 1 + y);
}

/** Toffee apples. The first bite takes the longest. */
function toffee(q: Spot): void {
  const { back, mid, front, parts, r } = q; for (const x of [3, 33]) back.rect(x, top - 32, 2, 33, WOOD[2]); for (let y = 0; y < 8; y++) for (let x = 0 - (y >> 2); x < 38 + (y >> 2); x++) if (y < 6 || (x + 20) % 6 < (y < 7 ? 5 : 3)) back.set(x + 1, top - 38 + y, Math.floor((x + 20) / 6) % 2
    ? (y < 1 ? ACID[3] : ACID[1])
    : y > 4 ? SHEET[2] : SHEET[3]);
  mid.rect(1, top - 12, 36, 2, WOOD[3])
    .rect(2, top - 10, 34, 11, WOOD[1]); for (let x = 5; x < 36; x += 6) mid.vline(x, top - 9, 10, WOOD[0]); gourd(front, 10, top - 1, 4, 3, ''); front.rect(17, top - 6, 13, 4, PUMP[3]).outline(line);
  const v = who(r, pick(r, [OUTFITS[2], OUTFITS[5], OUTFITS[3]])); parts.push({
    type: 'bob', px: grown(v, { head: 'scarf', body: 'apron', face: 'smile', left: 'hold', right: 'wave' }), x: 7, y: top - 26, dur: 2.4,
  });
  for (let i = 0; i < 5; i++) {
    const x = 3 + i * 5 + (i > 2 ? 6 : 0), g = (i + q.look) % 3;
    put(front, ['..s..', '..s..', '.rRr.', 'rRrrr', 'rrrrd', '.rdd.'], {
      s: WOOD[3], r: [ACID[1], PUMP[1], ROSE[0]][g], R: [ACID[3], PUMP[3], ROSE[2]][g], d: [ACID[0], PUMP[0], ROSE[0]][g],
    }, x, top - 18);
  }
  const c = who(r, pick(r, OUTFITS)),
    p = child(c, {
      head: pick(r, ['bare', 'buns', 'tails'] as const), body: 'tee', face: 'up', left: 'fore', right: 'fore', beside: 8,
    }); const s = new Px(24, 17); lay(s, p, 0, 2); // both hands, and still no
  put(s, ['.rRr.', 'rRrrr', 'rrrrd', '.rdd.'], { r: ACID[1], R: ACID[3], d: ACID[0] }, 9, 8); s.hline(15, 10, 6, WOOD[3]).set(14, 10, WOOD[3]); parts.push({
    type: 'sway', px: s, x: 36, y: top - 15, amp: 2, dur: 0.6,
  });
}

/** Bobbing for apples. This is not an apple. */
function tub(q: Spot): void {
  const { mid, front, parts, late, r } = q; mid.rect(7, top - 10, 26, 11, WOOD[2]); for (let x = 7; x < 33; x += 4) mid.vline(x, top - 10, 11, WOOD[1]); mid.hline(6, top - 8, 28, STEEL[0])
    .hline(6, top - 3, 28, STEEL[0]).rect(6, top - 11, 28, 2, '#A9C6CE').hline(8, top - 11, 24, '#C9DDE2');
  for (const [x, c] of [[11, ACID[1]], [22, ROSE[1]], [28, ACID[1]]] as const) put(front, ['.s..', 'aAa.', 'aaa.'], { s: WOOD[0], a: c, A: SHEET[3] }, x, top - 13);
  const a = who(r, pick(r, OUTFITS)), up = new Px(17, 22); up.sprite(['.b.....b.', '.b.....b.', '.p.....p.', '.pp...pp.', '..pp.pp..', '..ppppp..', '..jjjjj..', '.jjjjjjj.'], a, 4, 8)
    .outline(line); moves(q, 'sway', up, 10, top - 28, 0.5, 2); // all the way in
  const b = who(r, pick(r, OUTFITS)), p = child(b, { head: 'bare', body: 'tee', face: 'smile', left: 'out', right: 'hip', beside: 1 }), s = new Px(24, 18); lay(s, p, 8, 3); put(s, ['...o..', '..ooo.', 'oooooo', 'okoooo', 'oooooo', '..oo..'], { o: '#F3D256', k: INK }, 5, 8); for (const [x, y] of [[12, 3], [16, 2], [19, 6]]) s.set(x, y, '#A9C6CE'); // a duck
  parts.push({ type: 'hop', px: s, x: 27, y: top - 16, dur: 3.6 }); for (let i = 0; i < 4; i++) late.push({
    type: 'drop', px: one(['a', 'a'], { a: '#A9C6CE' }), x: 13 + i * 3, y: top - 20, fall: 18, drift: i * 4 - 6, dur: T(1.4 + i * 0.3),
    delay: T(-i * 0.5),
  });
}

/** The good ship Garden Fence, all hands on deck. She has been about to sail since the children were small. */
function ship(q: Spot): void {
  const { back, thread, mid, front, parts, r, look } = q, deck = top - 14;
  back.rect(35, top - 62, 2, 50, WOOD[1])
    .vline(35, top - 62, 50, WOOD[2]).rect(29, top - 61, 14, 6, WOOD[2]).hline(28, top - 62, 16, WOOD[3]).rect(20, top - 52, 33, 2, WOOD[1]); for (let x = 30; x < 43; x += 3) back.vline(x, top - 61, 6, WOOD[1]);
  const sail = new Px(36, 34); for (let y = 0; y < 28; y++) {
    const a = Math.round(3 * Math.sin((y / 27) * Math.PI)), hw = 14 + Math.round(y / 9);
    for (let x = -hw - a; x <= hw; x++) if (y < 26 || (x + 40) % 7 > 2) sail.set(18 + x, 1 + y, x > hw - 3 ? SHEET[1] : (x + 40) % 9 === 0 ? SHEET[2] : SHEET[3]);
  }
  sail.sprite([
    '...aaaaaaa...', '..aaaaaaaaa..', '..aa..a..aa..', '..aa..a..aa..', '..aaaaaaaaa..', '...aa.a.aa...', '....aaaaa....', 'pp.........pp',
    '.ppp.....ppp.', '...ppp.ppp...', '.....ppp.....', '...ppp.ppp...', '.ppp.....ppp.', 'pp.........pp',
  ], { a: PLUM[2], p: ROSE[1] }, 9, 6)
    .rect(24, 20, 6, 5, ACID[2]).set(23, 19, ACID[0]).set(30, 25, ACID[0]).outline(line); parts.push({ type: 'sway', px: sail, x: 18, y: top - 51, amp: 1, dur: 3.6 });
  thread.line(30, top - 58, 8, deck, WOOD[1]).line(43, top - 58, 66, deck - 6, WOOD[1]);
  for (let y = 0; y < 15; y++) {
    const a = 5 + Math.round((y * y) / 26), b = 70 - Math.round(y / 2.6);
    mid.hline(a, deck + y, b - a, y === 0 ? WOOD[3] : y % 4 === 3 ? WOOD[0] : Math.floor(y / 4) % 2 ? WOOD[2] : WOOD[1]);
  } mid.rect(56, deck - 8, 14, 9, WOOD[2])
    .hline(55, deck - 9, 16, WOOD[3]).rect(60, deck - 5, 6, 4, GLOW).vline(63, deck - 5, 4, WOOD[1]); mid.line(6, deck, -1, deck - 7, WOOD[2]).line(7, deck, 0, deck - 7, WOOD[1]);
  for (const x of [20, 32, 44]) {
    front.rect(x, deck + 4, 6, 5, NIGHT).rect(x - 1, deck + 3, 8, 1, WOOD[3]);
  } put(front, ['sss.', 'ssss', 'sss.'], { s: STEEL[0] }, 16, deck + 5); put(front, ['g.g', 'ggg', '.o.'], { g: LEAFY, o: ROSE[1] }, 45, deck + 1);
  const cap = who(r, OUTFITS[4], { ...OLD, j: ROSE[0], J: '#94395F', t: GLOW }), p = raised(grown(cap, {
    head: 'bare', body: 'jacket', face: 'smile', left: 'out', right: 'hip',
    extra: (s) => s.rect(8, 7, 2, 2, INK).hline(4, 6, 7, INK).rect(5, 9, 5, 2, GREY),
  }), 5, 5); put(p, ['...pppp...', '.pppwwppp.', 'pppppppppp', 'pp......pp'], { p: PLUM[1], w: SHEET[3] }, 8, 1); p.hline(0, 17, 5, PUMP[1]).hline(0, 18, 4, PUMP[0]); // through a kitchen roll
  parts.push({ type: 'bob', px: p, x: 9, y: deck - 22, dur: 2.8 }); const m = dressed(r, look % 2 ? 'bat' : 'pumpkin', 1); parts.push({ type: 'bob', px: m, x: 40, y: deck - 27, dur: 1.6 }); lay(front, child(who(r, pick(r, OUTFITS)), { head: 'cap', body: 'tee', face: 'laugh', right: 'up' }), 29, top - 70); front.rect(29, top - 61, 14, 6, WOOD[2])
    .hline(28, top - 62, 16, WOOD[3]); for (let x = 30; x < 43; x += 3) front.vline(x, top - 61, 6, WOOD[1]);
  for (let of = 0; of < 2; of++) {
    const s = new Px(76, 6);
    for (let x = 0; x < 76; x++) {
      const h = 3 + Math.round(1.7 * Math.sin((x + of * 6) / 3.6));
      s.vline(x, 6 - h, h, (x + of * 6) % 23 < 12 ? '#9CB7CB' : '#B4CAD9').set(x, 6 - h, '#D8E5EC');
    }
    parts.push({ type: 'frame', px: s, x: 0, y: top - 4, of, n: 2, dur: 1.8 });
  } // the sea is a tarpaulin
}
const LEAFY = '#93B530';

/** Washing day. They like it on the line; it is the tub nobody wants to go into. */
function laundry(q: Spot): void {
  const { mid, thread, front, parts, late, r, look } = q; for (const [x, t] of [[3, -1], [60, 1]]) {
    mid.line(x, top, x + t * 2, top - 40, WOOD[1]).line(x + 1, top, x + 1 + t * 2, top - 40, WOOD[2]).line(x + 2, top, x + 2 + t * 2, top - 40, WOOD[0]);
    mid.hline(x - 3 + t * 2, top - 40, 9, WOOD[1]);
  }
  const rope = (x: number): number => top - 38 + Math.round(4 * Math.sin(((x - 2) / 60) * Math.PI)); for (let x = 1; x < 63; x++) thread.set(x, rope(x), STEEL[0]);
  /** One of the big ones, pegged up by the ears. */
  const hung = (w: number, h: number, face: number, col: string[]): Px => { const p = new Px(w + 4, h + 4);
  for (let y = 0; y < h; y++) {
    const hw = (w >> 1) - (y < 1 ? 2 : y < 3 ? 1 : 0);
    for (let x = -hw; x <= hw; x++) if (y < h - 2 || (x + 20 + (y === h - 1 ? 1 : 0)) % 5 > 1) p.set((w >> 1) + 2 + x, 2 + y, x > hw - 3
      ? col[0]
      : (x + 20) % 5 === 0 && y > h - 9 ? col[0] : col[1]);
  }
  p.outline(line);
  const c = (w >> 1) + 2;
    if (face === 0) p.hline(c - 4, 8, 3, INK)
      .hline(c + 2, 8, 3, INK).set(c, 11, INK); else if (face === 1) p.rect(c - 4, 6, 2, 4, INK)
        .rect(c + 2, 6, 2, 4, INK).rect(c - 1, 12, 3, 2, INK); else p.rect(c - 3, 6, 2, 3, INK).rect(c + 2, 6, 2, 3, INK).hline(c - 2, 11, 5, INK).set(c - 3, 10, INK).set(c + 3, 10, INK);
    p.set(c - 5, 10, ROSE[2]).set(c + 5, 10, ROSE[2]);
    return p; };
  const orange = [PUMP[3], PUMP[4]], white = [SHEET[1], SHEET[3]], order = shuffled(r, [0, 1, 2]); // one went in with an orange sock
  [[6, 15, 24], [25, 13, 20], [42, 15, 23]].forEach(([x, w, h], i) => {
    const y = rope(x + (w >> 1));
    parts.push({ type: 'sway', px: hung(w, h, order[i], i === look % 3 ? orange : white), x: x - 2, y: y - 1, amp: i === 1 ? 2 : 1, dur: T(2.6 + r() * 1.6) });
    for (const X of [x + 2, x + w - 3]) late.push({ type: 'sway', px: one(['a', 'a', 'b'], { a: PUMP[1], b: PUMP[0] }), x: X, y: rope(X) - 1, amp: 0, dur: 4 });
  });
  put(front, ['oo..', 'ww..', 'oo..', 'wwww', 'oooo'], { o: PUMP[1], w: SHEET[3] }, 57, rope(57) + 1);
  front.rect(24, top - 6, 18, 7, STEEL[1])
    .hline(23, top - 7, 20, STEEL[2]).hline(24, top - 2, 18, STEEL[0]).outline(line); const wet = new Px(15, 12); wet.ellipse(7.5, 7, 5, 6, (x) => (x > 9 ? SHEET[1] : SHEET[3]))
      .outline(line); wet.rect(4, 5, 2, 2, INK).rect(8, 5, 2, 2, INK).hline(5, 9, 4, INK); parts.push({ type: 'bob', px: wet, x: 26, y: top - 14, dur: 2 });
  front.rect(24, top - 6, 18, 7, STEEL[1])
    .hline(24, top - 2, 18, STEEL[0]); rises(q, [
      bubble(SHEET[2], 3), bubble('#D9E3EC', 4), bubble(SHEET[2], 2),
    ], 32, top - 12, 18, 6, 4.4); for (const [x, s] of [[25, 2.2], [31, 1.8], [38, 2.4]]) late.push({
      type: 'sway', px: bubble(SHEET[3], Math.round(s * 2)), x: x - 1, y: top - 10, amp: 0, dur: 4,
    });
}

/** It was meant to frighten the crows. It is the other way about, and its hat is gone. */
function scarecrow(q: Spot): void {
  const { mid, thread, parts, r } = q; mid.rect(14, top - 8, 2, 9, WOOD[1])
    .rect(3, top - 20, 25, 2, WOOD[1]); const c = pick(r, [[PLUM[3], PLUM[2]], [ACID[1], ACID[0]], [ROSE[1], ROSE[0]]]);
  const p = new Px(28, 30).sprite([
    '.......yy.yy......', '......bbbbbbb.....', '.....bbbbbbbbb....', '.....sbbkkkbbs....', '.....ssbbbbbss....', '....jjbbbwbbjj....',
    '...jjj.bbbbb.jjj..', '..jjjjyjjjjjyjjjj.', '..jjjjjjJjjJjjjjj.', '...jj.jjjjjjj.jj..', '......jaaajjj.....', '......jaaajjj.....',
    '......JjjjjjJ.....', '......yppypyy.....', '......ppp.ppp.....', '......ppp.ppp.....', '......ppp.ppp.....', '......y.y.y.y.....',
  ], { y: '#E9C860', b: '#E5CDA6', k: INK, w: INK, s: SHEET[3], j: c[0], J: c[1], a: PUMP[2], p: STEEL[0] }, 5, 9)
    .outline(line);
  put(p, [
    '....kk..', '...kkkk.', '.okykkk.', '...kkkkk', '..kkkkkk', '...kkk.k',
  ], { k: FUR[0], o: PUMP[2], y: GLOW }, 9, 4); put(p, ['...ss..', '..ssss.', '.tttttt', 'ssssssss'], { s: '#E9C860', t: PUMP[1] }, 11, 0); parts.push({ type: 'sway', px: p, x: 1, y: top - 28, amp: 1, dur: 0.7 });
  moves(q, 'hop', framed([
    '..kk...', '.kkkk..', 'okykkk.', '..kkkkk', '..kkk.k', '..o.o..',
  ], { k: FUR[0], y: GLOW, o: PUMP[1] }), 1, top - 6, 3); for (const x of [10, 19, 23]) thread.vline(x, top - 1, 2, '#E9C860');
}

/** Next door: smaller, just as crooked, and somebody at home who likes company. */
function cottage(q: Spot): void {
  const { back, thread, front, parts, late, r, look } = q, W = new Px(74, STREET_H), R = new Px(74, STREET_H), t = look % 2 ? 1 : -1;
  const [wa, wb, ra, rb, trim] = [
    [PUMP[4], '#FBD49E', ACID[1], ACID[0], WOOD[1]], [PLUM[5], PLUM[4], PUMP[2], PUMP[1], PLUM[2]], [ACID[4], '#DFEBA6', PLUM[3], PLUM[2], WOOD[1]],
  ][look % 3], cx = 31, tilt = (y: number): number => Math.round(((top - y) / 11) * t);
  for (let y = top - 26; y <= top; y++) for (let x = -16; x <= 16; x++) W.set(cx + x, y, Math.abs(x) === 16 || y === top - 13 || (x === -6 && y < top - 13)
    || (y > top - 13 && Math.abs(x) - 5 === top - y)
    ? trim
    : (x * 5 + y * 3) % 13 === 0 ? wb : wa);
  for (let k = 0; k < 26; k++) {
    const hw = Math.round(21 * (1 - k / 26) ** 1.12);
    for (let x = -hw; x <= hw; x++) R.set(cx + x, top - 27 - k, k === 0 || (k % 4 === 3 && (x + 60) % 5 < 4) || x === hw
      ? rb
      : (x + 60 + (Math.floor(k / 4) % 2) * 2) % 5 === 0 && k % 4 < 3 ? rb : ra);
  } R.rect(cx + 8, top - 50, 5, 12, WOOD[2]).rect(cx + 7, top - 51, 7, 2, WOOD[1]);
  W.rect(cx - 12, top - 24, 8, 8, trim)
    .rect(cx - 11, top - 23, 6, 6, GLOW).vline(cx - 8, top - 23, 6, trim).hline(cx - 11, top - 20, 6, trim).rect(cx + 1, top - 17, 12, 18, trim)
    .rect(cx + 2, top - 16, 10, 17, '#FBD98A'); R.disc(cx + 0.5, top - 37, 4, trim)
      .disc(cx + 0.5, top - 37, 3, GLOW).vline(cx, top - 40, 6, trim); if (look % 2) R.rect(cx - 1, top - 38, 3, 2, INK).set(cx - 1, top - 39, INK).set(cx + 1, top - 39, INK);
  W.outline(line); R.outline(line); for (const p of [W, R]) for (let y = 0; y < STREET_H; y++) for (let x = 0; x < 74; x++) thread.set(x + tilt(y), y, p.get(x, y));
  // whoever is at home, and what there is
  const old = who(r, pick(r, OUTFITS), r() < 0.6 ? OLD : {}), g = grown(old, {
    head: pick(r, ['bun', 'bare'] as const), body: pick(r, ['apron', 'shirt'] as const), face: 'laugh', left: 'hold', right: 'fore',
    over: (p) => p.sprite(['.o.a.r.', 'ooaarro', 'sssssss', '.sssss.'], { o: PUMP[1], a: ACID[1], r: ROSE[1], s: STEEL[2] }, 7, 12),
  }); parts.push({ type: 'bob', px: g, x: cx + t, y: top - 16, dur: 2.2 });
  guest(q, rack(r)[0], 52, look); if (look % 3 !== 1) guest(q, rack(r)[1], 5, look + 1, 'hop'); else { gourd(front, 6, top + 1, 6, 5, 'small3'); gourd(front, 12, top + 2, 4, 3, 'small2'); }
  // up on the roof
  if (look % 3 === 0) {
    const s: Rows = [
      '...f.........f...', '..f.f.......f.f..', '.f..f..fff..f..f.', 'f...f.fffff.f...f', 'f..f.fwwfwwf.f..f', 'f.f.ffwkfkwff.f.f',
      '..f.fffffffff.f..', '.f.f.fffffff.f.f.', 'f..f..fffff..f..f', 'f..f.........f..f', '...f.........f...',
    ];
    parts.push({ type: 'bob', px: framed(s, { f: FUR[1], w: SHEET[3], k: INK }), x: cx - 14 + tilt(top - 46) - 2, y: top - 56, dur: 3.4 });
  }
  else if (look % 3 === 1) {
    put(thread, ['.cc......', 'cccc...cc', 'cyccccc.c', '.cccccc.c', '.cccccccc', '.cc..cc..'], { c: FUR[0], y: ACID[2] }, cx - 14 + tilt(top - 42), top - 47);
  } else for (let i = 0; i < 3; i++) back.set(0, 0, '');
  for (let i = 0; i < 3; i++) late.push({
    type: 'puff', px: new Px(5, 5).disc(2.5, 2.5, 1.6 + (i % 2) * 0.6, [PLUM[4], SHEET[1]][i % 2]), x: cx + 8 + tilt(top - 52), y: top - 56, rise: 20,
    drift: 6, dur: 5.4, delay: T(-i * 1.8), at: T((i + 0.6) / 3),
  });
}
/** The street lamp has been changed for the night. */
function lamp(q: Spot): void {
  const { mid, thread, front, late, r, look } = q; for (let k = 0; k < 40; k++) mid.rect(6 + Math.round(1.6 * Math.sin(k / 9)), top - k, 2, 1, k % 9 === 0 ? PLUM[2] : PLUM[1]); mid.rect(4, top - 1, 6, 2, PLUM[1])
    .rect(5, top - 4, 4, 3, PLUM[2]); const x = 6 + Math.round(1.6 * Math.sin(40 / 9)); mid.hline(x - 2, top - 40, 6, PLUM[1]);
  thread.disc(x + 1, top - 46, 7.4, '#FFE68038'); gourd(front, x + 1, top - 40, 5, 4, (['small', 'small2', 'small3', 'wink'] as const)[look % 4]); for (let i = 0; i < 2; i++) late.push({
    type: 'blink', px: one(['a.a', '.a.'], { a: PLUM[3] }), x: x - 6 + i * 11, y: top - 52 + i * 7, dur: T(1 + r()), delay: T(-r()),
  });
}
/** One on the way from door to door. */
const stroll = (q: Spot): void => guest(q, rack(q.r)[0], 10, q.look, q.look % 2 ? 'hop' : 'bob');

type Act = 'cottage' | 'ship' | 'laundry' | 'batTree' | 'patch' | 'queue' | 'bones' | 'cauldron' | 'catFence' | 'dinner' | 'bowl' | 'toffee' | 'tub' | 'scarecrow' | 'lamp' | 'stroll';
const PLACES: Record<Act, [width: number, draw: (q: Spot) => void]> = {
  cottage: [64, cottage], ship: [76, ship], laundry: [66, laundry], batTree: [48, batTree], patch: [60, patch], queue: [86, queue],
  bones: [54, bones], cauldron: [44, cauldron], catFence: [40, catFence], dinner: [48, dinner], bowl: [38, bowl], toffee: [60, toffee],
  tub: [50, tub], scarecrow: [32, scarecrow], lamp: [14, lamp], stroll: [22, stroll],
};
const TALL: Act[] = ['cottage', 'ship', 'laundry', 'batTree'], LOW: Act[] = ['patch', 'bones', 'cauldron', 'dinner', 'toffee', 'tub', 'catFence', 'bowl', 'scarecrow', 'queue'];

/* -------------------------------------------------------------- the house */
/** Everything about it is told from the middle of its front, `u` px towards the garden path; the floor it stands on is row SILL. */
const HILL = 12, SILL = top - HILL, HALF = 35, BACK = 45, PATH = 73, DOOR = 8;
/** How high the garden is, u px along. */
const rise = (u: number): number => (u < -36 ? Math.round(HILL * Math.max(0, 1 - ((-36 - u) / 9) ** 1.5)) : u <= 28 ? HILL : u >= 46 ? 0 : Math.round((HILL * (46 - u)) / 18));
/** It leans one way, and its tower the other. */
const lean = (y: number): number => Math.round(Math.max(0, SILL - y - 18) * 0.13), slump = (y: number): number => -Math.round(Math.max(0, SILL - y - 14) * 0.07);
const EYE_AT = [DOOR, SILL - 39] as const;
const PANES = { left: [-7, SILL - 17, 7, 9], right: [20, SILL - 18, 6, 9], tower: [-24, SILL - 42, 9, 11], stairs: [-23, SILL - 20, 7, 8] } as const;
type Pane = keyof typeof PANES;
/** The house as it stands, 90 wide, its middle at column 45. */
function house(r: Dice): Px {
  const M = 45, w = 90, wall = new Px(w, STREET_H), roof = new Px(w, STREET_H), tower = new Px(w, STREET_H), all = new Px(w, STREET_H), nz = noise2(Math.floor(r() * 999));
  const bend = (p: Px, f: (y: number) => number): void => { for (let y = 0; y < p.h; y++) for (let x = 0; x < w; x++) all.set(x + f(y), y, p.get(x, y)); };
  // ---- boards, no two of them quite the same, and one that has been put back the wrong way
  for (let y = SILL - 28; y <= SILL; y++) for (let u = -13; u <= 27; u++) {
    const b = Math.floor((u + 14) / 4), seam = (u + 14) % 4 === 3, n = nz(b * 3.7, y / 9);
    wall.set(M + u, y, y > SILL - 2 ? PLUM[1] : seam ? '#8A6AA3' : n > 0.66 ? '#A586BB' : n < 0.3 ? '#987AB0' : '#9F80B6');
  }
  for (const u of [-13, 27]) wall.rect(M + u, SILL - 28, 1, 29, PLUM[3]); wall.rect(M - 12, SILL - 8, 5, 2, PLUM[4])
    .set(M - 12, SILL - 8, PLUM[2]).set(M - 8, SILL - 7, PLUM[2]).rect(M + 22, SILL - 26, 5, 2, PLUM[4]).set(M + 23, SILL - 26, PLUM[2]);
  // ---- the chimney, which will not last another winter
  const pot = new Px(w, STREET_H); for (let k = 0; k < 24; k++) for (let i = 0; i < 6; i++) pot.set(M + 20 + i + (k > 15 ? 1 : 0) + (k > 20 ? 1 : 0), SILL - 40 - k, (k % 3 === 0 || (i + (k % 6 < 3 ? 0 : 2)) % 4 === 0)
    ? WOOD[2]
    : WOOD[3]); pot.rect(M + 20, SILL - 65, 9, 2, WOOD[2]); bend(pot.outline(() => WOOD[1]), () => 0);
  // ---- the gable: fish scales under a roof that curls up at the eaves
  const slope = (j: number): number => 25 * (1 - j / 34) ** 1.22 + (j < 2 ? 1 : 0);
  for (let j = 0; j < 34; j++) {
    const y = SILL - 28 - j, hw = Math.round(slope(j));
    for (let x = -hw; x <= hw; x++) {
      const rim = hw - Math.abs(x);
      roof.set(M + DOOR + x, y, rim < 1
        ? PLUM[0]
        : rim < 5
          ? ((j + (x < 0 ? 0 : 1)) % 3 === 0 || rim === 4 ? PLUM[1] : PLUM[2])
          : rim < 6 ? PLUM[4] : (y % 3 === 0 ? (x + (y % 6 ? 2 : 0) + 60) % 4 !== 0 : (x + (y % 6 < 3 ? 2 : 0) + 60) % 4 === 0) ? '#9072A9' : '#AD92C1');
    }
  }
  for (const s of [-1, 1]) roof.set(M + DOOR + s * 27, SILL - 31, PLUM[0])
    .set(M + DOOR + s * 27, SILL - 30, PLUM[1]).set(M + DOOR + s * 26, SILL - 30, PLUM[0]); roof.vline(M + DOOR, SILL - 65, 4, PLUM[0]).set(M + DOOR, SILL - 66, PUMP[1]);
  for (let x = -21; x <= 21; x += 3) roof.set(M + DOOR + x, SILL - 27, PLUM[4])
    .set(M + DOOR + x + 1, SILL - 27, PLUM[4]).set(M + DOOR + x, SILL - 26, PLUM[4]); // gingerbread along the eaves
  // ---- the socket of the eye, a board nailed over it for a brow
  roof.disc(M + EYE_AT[0] + 0.5, EYE_AT[1] + 0.5, 9, PLUM[0]).disc(M + EYE_AT[0] + 0.5, EYE_AT[1] + 0.5, 8.1, PLUM[4]);
  // ---- the tower: round, of stone, and wearing its hat
  for (let y = SILL - 49; y <= SILL; y++) for (let u = -27; u <= -12; u++) {
    const row = Math.floor((SILL - y) / 4), joint = (SILL - y) % 4 === 0 || (u + 40 + (row % 2) * 3) % 6 === 0, side = u + 27;
    tower.set(M + u, y, joint
      ? (side > 11 ? PLUM[1] : PLUM[2])
      : side < 3 ? PLUM[4] : side > 11 ? '#A283B9' : nz(Math.floor((u + 40 + (row % 2) * 3) / 6) * 2.3, row * 3.1) > 0.6 ? '#C0A8D1' : PLUM[3]);
  }
  tower.rect(M - 28, SILL - 51, 18, 3, PLUM[2]).hline(M - 28, SILL - 51, 18, PLUM[4]); for (let u = -28; u < -10; u += 3) tower.set(M + u, SILL - 47, PLUM[2]);
  tower.outline(line);
  const hat = new Px(w, STREET_H), hc = M - 19; for (let u = -13; u <= 13; u++) hat.set(hc + u, SILL - 53 - (Math.abs(u) > 10 ? 1 : 0), PLUM[0])
    .set(hc + u, SILL - 54 - (Math.abs(u) > 11 ? 1 : 0), u < -4 ? PLUM[2] : PLUM[1]);
  const tip = (k: number): number => (k < 11 ? 0 : -Math.round((k - 11) ** 1.55 / 6.5)); // it has given way in the middle
  for (let k = 0; k < 25; k++) {
    const hw = 9.6 * (1 - k / 25) ** 0.92 + 0.5, m = hc + tip(k), y = SILL - 55 - k + (k > 21 ? k - 21 : 0);
    for (let u = -Math.round(hw); u <= Math.round(hw); u++) hat.set(m + u, y, k > 0 && k < 5
      ? (k === 1 || u > hw * 0.4 ? ACID[0] : ACID[1])
      : u > hw * 0.35 || (k === 11 && u > -2) || (k === 12 && u > 1) ? PLUM[1] : u < -hw * 0.45 ? PLUM[3] : PLUM[2]);
  }
  hat.rect(hc - 3, SILL - 60, 6, 5, PUMP[2]).rect(hc - 1, SILL - 58, 2, 2, ACID[0]); hat.outline(line); lay(tower, hat, 0, 0);
  wall.outline(line); roof.outline(line); bend(wall, lean); bend(roof, lean); bend(tower, slump);
  // ---- frames of the windows, a sill of drips, a shutter that hangs by one nail
  for (const k of ['left', 'right', 'tower', 'stairs'] as Pane[]) {
    const [u, y, pw, ph] = PANES[k], x = M + u + (k === 'tower' || k === 'stairs' ? slump(y + 4) : lean(y + 4));
    all.rect(x - 1, y - 1, pw + 2, ph + 2, PLUM[0])
      .hline(x - 2, y + ph, pw + 4, PLUM[4]).hline(x - 2, y + ph + 1, pw + 4, PLUM[0]).hline(x, y - 2, pw, PLUM[0]).rect(x, y, pw, ph, PANE[0])
      .rect(x + 1, y + 2, 2, 1, PANE[1]).rect(x + 2, y + 1, 2, 1, PANE[1]);
  }
  const [lu, ly] = PANES.left, lx = M + lu; all.sprite([
    'aaa.', 'aba.', 'aaaa', '.aba', '.aaa', '.aba', '.aaaa', '..aba', '..aaa',
  ], { a: ACID[1], b: ACID[0] }, lx + 9, ly + 1); all.sprite(['aaa', 'aba', 'aaa', 'aba', 'aaa', 'aba', 'aaa', 'aba', 'aaa'], { a: ACID[1], b: ACID[0] }, lx - 4, ly);
  // ---- the lips
  const dx = M + DOOR; for (let y = SILL - 21; y <= SILL; y++) {
    const k = SILL - y, hw = k > 16 ? Math.round(Math.sqrt(Math.max(0, 1 - ((k - 15) / 7) ** 2)) * 10) : 10;
    if (hw > 1) all.rect(dx - hw, y, hw * 2 + 1, 1, k > 19 ? PLUM[4] : PLUM[4]).set(dx - hw, y, PLUM[0]).set(dx + hw, y, PLUM[0]);
  }
  all.hline(dx - 5, SILL - 22, 11, PLUM[0]).hline(dx - 11, SILL + 1, 23, PLUM[0]).hline(dx - 11, SILL, 23, PLUM[4]);
  return all;
}

/** The garden: the hill, the tongue that somebody has put out as a doormat, stepping stones, the letterbox. Drawn as if the path went to the right. */
function garden(r: Dice, on: Px, X: (u: number) => number): void {
  const nz = noise2(Math.floor(r() * 999)), M = 100, p = new Px(200, STREET_H);
  for (let u = -46; u <= 46; u++) {
    const n = rise(u);
    for (let k = 0; k < n; k++) {
      const y = top - n + 1 + k, v = nz(u / 5, y / 2.4);
      p.set(M + u, y, k === 0 ? GRASS[3] : k === 1 && v > 0.4 ? GRASS[2] : v > 0.64 ? GRASS[2] : v < 0.27 ? GRASS[0] : GRASS[1]);
    }
    if (n > 0 && (u * 7 + 300) % 11 < 3 && (u > 20 || u < -34)) p.vline(M + u, top - n - ((u + 60) % 3 ? 0 : 1), 2, GRASS[(u + 60) % 2 ? 1 : 2]);
  }
  // the tongue comes down over the edge
  for (let k = 0; k < 13; k++) {
    const y = SILL + 1 + k, hw = k < 2 ? 6 : k < 9 ? 5 : k < 11 ? 4 : 2, m = M + DOOR + Math.round(k * 0.35);
    for (let i = -hw; i <= hw; i++) p.set(m + i, y, i === -hw || i === hw ? ROSE[0] : i === 0 && k < 9 ? '#C9608A' : i < -hw + 3 ? ROSE[2] : ROSE[1]);
    if (k === 12) p.hline(m - hw, y + 1, hw * 2 + 1, ROSE[0]);
  }
  for (const [u, s] of [[32, 4], [39, 4], [46, 5], [54, 5], [61, 4]]) { const y = top + 1 - rise(u); p.hline(M + u - 2, y, s, PLUM[4]).hline(M + u - 2, y + 1, s, PLUM[3]); }
  // the letterbox, which has a flag, and a slot to look out of
  p.rect(M + 66, top - 8, 2, 9, WOOD[1])
    .vline(M + 67, top - 8, 9, WOOD[0]); const box = framed([
      '.pppppp..', 'pPPPPPPp.', 'pppppppp.', 'pkkkkkkp.', 'pppppppp.', 'pppppppp.',
    ], { p: PUMP[1], P: PUMP[3], k: INK }); lay(p, box, M + 61, top - 15); p.vline(M + 70, top - 17, 5, WOOD[0]).rect(M + 71, top - 17, 2, 2, ACID[1]);
  for (let y = 0; y < p.h; y++) for (let i = 0; i < p.w; i++) on.set(X(i - M), y, p.get(i, y));
}

/** What there is to see behind the windows: lit from behind, seven by nine. */
const SHADES: Record<string, Rows> = {
  none: [], cat: ['.......', '.c...c.', '.cc.cc.', '.ccccc.', '.cGcGc.', '.ccccc.', '..ccc.c', '.cccccc', '.ccccc.'],
  dance0: [
    '..www..', '..wkw..', 'w.www.w', '.w.w.w.', '..www..', '...w...', '..www..', '.w...w.', '.w....w',
  ], dance1: ['.......', '..www..', '..wkw..', '..www..', 'wwwwwww', '...w...', '..www..', '..w..w.', '.w...w.'],
  brush0: [
    '.f...f.', '.fffff.', 'fwkwkwf', 'fffffff', 'ffwwwsa', 'fffffff', '.fffff.', '.fffff.', '.fffff.',
  ], brush1: ['.f...f.', '.fffff.', 'fwkwkwf', 'fffffff', 'fsawwff', 'fffffff', '.fffff.', '.fffff.', '.fffff.'],
  count: [
    '.kkkkk.', 'kk.k.kk', 'k.....k', '..k.k..', '.......', '.wkkkw.', 'kk.r.kk', 'kkkrkkk', 'kkkkkkk',
  ], plant0: [
    '..ggg..', '.gwwwg.', '.g...g.', '.gwwwg.', '..ggg..', '...g...', '..gg...', '.ooooo.', '..ooo..',
  ], plant1: ['.......', '..ggg..', '.gwwwg.', '.gwwwg.', '..ggg..', '...g...', '...gg..', '.ooooo.', '..ooo..'],
  hand: [
    '.......', '.......', '.......', '......f', 'f.f.fff', 'fffffff', '.ffffff', '...ffff', '....fff',
  ], knit0: [
    '...h...', '..hhh..', 'hhhhhhh', '..sss..', '..sks..', '.ccccc.', 'cc.a.cc', '.caaac.', '.ccccc.',
  ], knit1: ['...h...', '..hhh..', 'hhhhhhh', '..sss..', '..sks..', '.ccccc.', 'ccaaacc', '.caaac.', '.ccccc.'],
};
const SHADE: Pal = { c: INK, G: ACID[2], w: SHEET[3], k: INK, f: PLUM[2], s: '#EDBE94', a: PUMP[1], r: ROSE[1], g: '#5F8A2E', o: PUMP[0], h: PLUM[0] };
/** One window through the evening: dark, two eyes in the dark, a light, whoever is up. */
function pane(k: Pane, shows: string[], start: number, dur: number): { list: Px[]; beats: [number, string][]; names: string[] } {
  const [, , w, h] = PANES[k], names = ['dark', 'eyes', 'shut', ...shows.flatMap((s) => (SHADES[s] ? [s] : [`${s}0`, `${s}1`])), 'none'].filter((n, i, l) => l.indexOf(n) === i);
  const list = names.map((n) => {
    const p = new Px(w, h).rect(0, 0, w, h, PANE[0]).rect(1, 2, 2, 1, PANE[1]).rect(2, 1, 2, 1, PANE[1]);
    if (n === 'dark' || n === 'shut') return p;
    if (n === 'eyes') return p.rect((w >> 1) - 2, 3, 2, 2, GLOW).rect((w >> 1) + 1, 3, 2, 2, GLOW).set((w >> 1) - 1, 4, INK).set((w >> 1) + 2, 4, INK);
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) p.set(x, y, y < 2 ? ACID[2] : (x + y) % 7 === 0 ? '#F3F9B4' : ACID[3]);
    p.sprite(SHADES[n], SHADE, (w - 7) >> 1, h - 9);
    return p;
  });
  const beats: [number, string][] = [[0, 'dark']]; let t = start;
  for (const s of shows) {
    beats.push([t, 'eyes'], [t + 700, 'dark'], [t + 820, 'eyes'], [t + 1500, 'dark'], [t + 1900, 'none']);
    if (SHADES[s]) beats.push([t + 2300, s]); else for (let i = 0; i < 10; i++) beats.push([t + 2300 + i * 330, `${s}${i % 2}`]);
    beats.push([t + 5600, 'none'], [t + 6000, 'dark']);
    t += 6000 + Math.round((dur * 1000 - 6200 * shows.length - 400) / shows.length);
  }
  return { list, names, beats: beats.filter(([at]) => at < dur * 1000 - 60) };
}

/* ------------------------------------------------------------ the evening */
const SWEET: Rows = ['a.bbb.a', 'aabcbaa', 'a.bbb.a'],
  WRAPS: Pal[] = [{ a: PUMP[3], b: PUMP[2], c: SHEET[3] }, { a: ACID[2], b: ACID[1], c: SHEET[3] }, { a: ROSE[2], b: ROSE[1], c: SHEET[3] }];
/** The mouth of the house: how far it is open (0 to 1), and who looks out. 21 wide, 21 high; its middle and the sill at (10, 20). */
function jaws(o: number, inside: '' | 'eyes' | 'peeks' | 'shy' | 'waves' = ''): Px {
  const p = new Px(21, 21), mid = 11, up = mid - Math.round(o * 8), low = mid + Math.round(o * 8);
  for (let x = -8; x <= 8; x++) p.vline(10 + x, Math.abs(x) > 7 ? 4 : Math.abs(x) > 5 ? 2 : 1, 20 - (Math.abs(x) > 7 ? 4 : Math.abs(x) > 5 ? 2 : 1), NIGHT);
  const inn = (x: number, y: number, c: string): void => { if (p.get(x, y) === NIGHT || p.get(x, y) === FUR[0]) p.set(x, y, c); };
  if (inside === 'eyes') for (const x of [6, 12]) for (let j = 0; j < 3; j++) for (let i = 0; i < 3; i++) inn(x + i, 10 + j, j === 1 && i === 2 ? INK : GLOW);
  else if (inside) { // large, green, and not used to visitors
    const shy = inside === 'shy'; for (let y = 6; y < 20; y++) {
      const hw = [4, 6, 7, 7, 8, 8, 8, 8, 8, 8, 8, 8, 8, 8][y - 6] - ((y * 7) % 3 === 0 ? 1 : 0);
      for (let x = -hw; x <= hw; x++) inn(10 + x, y, Math.abs(x) > hw - 1 ? ACID[0] : (x * 5 + y * 3 + 40) % 7 === 0 ? ACID[2] : ACID[1]);
    }
    for (const x of [5, 12]) {
      if (shy) for (let i = 0; i < 4; i++) p.set(x + i, i === 0 || i === 3 ? 11 : 12, INK); else p.rect(x, 9, 4, 4, SHEET[3]).rect(x + 2, 10, 2, 2, INK);
    } p.rect(4, 14, 3, 1, ROSE[1]).rect(14, 14, 3, 1, ROSE[1]).hline(9, 15, 4, INK); if (!shy) p.set(9, 16, SHEET[3]).set(12, 16, SHEET[3]);
    for (const s of [-1, 1]) inn(10 + s * 4, 5, PUMP[2]), inn(10 + s * 4, 4, PUMP[3]);
  }
  // two halves that come together, with teeth
  for (let x = -8; x <= 8; x++) {
    const X = 10 + x, t = [1, 3, 1, 0][(x + 16) % 4], b = [1, 0, 1, 3][(x + 16) % 4];
    for (let y = 1; y <= up; y++) if (p.get(X, y)) p.set(X, y, y === up ? PLUM[0] : (x + 16) % 4 === 0 ? PLUM[0] : PLUM[1]);
    for (let y = low + 1; y < 20; y++) if (p.get(X, y)) p.set(X, y, y === low + 1 ? PLUM[0] : (x + 16) % 4 === 0 ? PLUM[0] : PLUM[1]);
    for (let y = 0; y < b; y++) if (p.get(X, low - y) && o > 0.1) p.set(X, low - y, SHEET[2]);
    for (let y = 1; y <= t; y++) if (p.get(X, up + y)) p.set(X, up + y, SHEET[3]);
  }
  if (o < 0.1) for (let x = -8; x <= 8; x++) {
    const X = 10 + x, t = [2, 1, 0, 1][(x + 8) % 4];
    for (let y = -1; y < 4; y++) p.set(X, mid + y, y === t ? PLUM[2] : SHEET[3]);
    p.set(X, mid - 2, PLUM[0]).set(X, mid + 4, PLUM[0]);
  }
  return p;
}
/** Its arm, from the middle of the door at (4, 24) to a hand at (u, v) from there. */
function arm(u: number, v: number, hand: 'sweet' | 'open' | 'wave' | 'none', wrap = 0): Px {
  const p = new Px(48, 34); if (hand === 'none') return p;
  const x0 = 4, y0 = 24, cx = u * 0.35, cy = v * 1.25; let n = 0;
  for (let i = 0; i <= 60; i++) {
    const t = i / 60, x = 2 * t * (1 - t) * cx + t * t * u, y = 2 * t * (1 - t) * cy + t * t * v;
    p.rect(Math.round(x0 + x) - 1, Math.round(y0 + y) - 1, 3, 3, ACID[1]);
  }
  for (let i = 4; i <= 60; i += 3) {
    const t = i / 60, x = Math.round(x0 + 2 * t * (1 - t) * cx + t * t * u), y = Math.round(y0 + 2 * t * (1 - t) * cy + t * t * v);
    p.set(x, y - (n % 2), ACID[2]).set(x + (n % 3) - 1, y + 2, ACID[0]).set(x - (n % 2), y - 2, n % 2 ? ACID[1] : null);
    n++;
  }
  const X = x0 + u, Y = y0 + v;
  if (hand === 'wave') { p.sprite(['o.o.o', 'g.g.g', 'ggggg', '.ggg.'], { g: ACID[1], o: PUMP[2] }, X - 2, Y - 4); return p.outline(line); }
  p.sprite(['.ggg.', 'ggGgg', 'g.g.g', 'o.o.o'], { g: ACID[1], G: ACID[2], o: PUMP[2] }, X - 2, Y - 1); p.outline(line); if (hand === 'sweet') put(p, SWEET, WRAPS[wrap], X - 3, Y + 3);
  return p;
}

/** The small ghost, the real one: 19 wide, 22 high, it floats with the end of it over (9, 20). */
interface Spook { look?: -1 | 0 | 1; eyes?: 'wide' | 'shut' | 'down' | 'heart'; mouth?: 'o' | 'scream' | 'smile' | 'full'; arms?: 'up' | 'ask' | 'down' | 'high'; wag?: 0 | 1; belly?: boolean; tint?: number; over?: (p: Px) => void; only?: boolean }
function spook({ look = -1, eyes, mouth = 'smile', arms = 'down', wag = 0, belly = false, tint = 0, over, only = false }: Spook): Px {
  const p = new Px(19, 22), [pale, shade, rim] = [['#F9FDECe8', '#DDEEB4e8', '#86A436'], ['#FFF1D8f0', '#FBCB8Bf0', '#C8701F'], ['#FDE4ECf0', '#F2A9C2f0', '#B94A76']][tint], c = 9, y0 = 7;
  if (!only) {
    for (let k = 0; k < 13; k++) {
      const hw = [2, 3, 4, 4, 5, 5, 5, 5, 5, 5, 5, 5, 5][k];
      for (let x = -hw; x <= hw; x++) {
        if (k === 12 && (x + 6 + wag * 2) % 4 === 0) continue;
        if (k === 11 && (x + 6 + wag * 2) % 4 === 0 && Math.abs(x) > 4) continue;
        p.set(c + x, y0 + k, x > 2 || (k > 9 && (x + 6 + wag * 2) % 4 === 3) ? shade : pale);
      }
    }
    for (const s of [-1, 1]) {
      const a = arms === 'up' ? [[6, 6], [7, 5], [7, 4]] : arms === 'high' ? [[5, 3], [6, 2], [6, 1]] : arms === 'ask' ? (s === look ? [[6, 7], [7, 7], [8, 6]] : []) : [[6, 8], [6, 9]];
      for (const [x, k] of a) p.set(c + s * x, y0 + k, s > 0 ? shade : pale);
    }
    p.outline(() => rim);
    for (const x of [-4, 4]) p.set(c + x + (look > 0 ? 0 : 0), y0 + 7, ROSE[2]);
  }
  for (const x of [-2, 2]) {
    const X = c + x + look;
    if (eyes === 'shut') p.hline(X - 1, y0 + 5, 2, INK)
      .set(X - 1 + (x < 0 ? -1 : 2), y0 + 4, INK); else if (eyes === 'down') p.rect(X - (x < 0 ? 1 : 0), y0 + 6, 2, 2, INK); else if (eyes === 'heart') p.set(X - 1, y0 + 4, ROSE[1])
        .set(X + 1, y0 + 4, ROSE[1]).hline(X - 1, y0 + 5, 3, ROSE[1]).set(X, y0 + 6, ROSE[1]); else p.rect(X - (x < 0 ? 1 : 0), y0 + (eyes === 'wide' ? 2 : 4), 2, eyes === 'wide' ? 4 : 3, INK)
          .set(X - (x < 0 ? 1 : 0), y0 + (eyes === 'wide' ? 2 : 4), SHEET[3]);
  }
  if (!only) {
    const X = c + look;
    if (mouth === 'o') p.rect(X, y0 + 8, 1, 2, INK); else if (mouth === 'scream') p.rect(X - 1, y0 + 7, 3, 4, INK)
      .rect(X - 1, y0 + 10, 3, 1, ROSE[1]); else if (mouth === 'full') p.hline(X - 2, y0 + 8, 5, INK)
        .set(X - 3, y0 + 7, ROSE[2]).set(X + 3, y0 + 7, ROSE[2]); else p.hline(X - 1, y0 + 8, 2, INK);
  }
  if (belly) p.sprite(SWEET, WRAPS[0], c - 3, y0 + 10);
  over?.(p); return p;
}

/** The bed sheet by itself: 34 wide, 26 high. What is caught in the door is caught at (3, 22). */
const LINEN: Pal = { w: SHEET[3], s: SHEET[2], d: SHEET[1], k: PLUM[2] };
const linen = (draw: (p: Px) => void): Px => { const p = new Px(34, 26); draw(p); return p.outline(line); };
/** Somebody small has got into it, and looks out: `x` is their middle, `y` the hem. */
function haunted(p: Px, x: number, y: number, h: number, tilt: number, eyes: boolean): void {
  for (let k = 0; k < h; k++) {
    const hw = k > h - 2 ? 2 : k > h - 3 ? 4 : k > h - 6 ? 5 : 6 + (k < 3 ? 1 : 0), m = x + Math.round((k / h) * tilt);
    for (let i = -hw; i <= hw; i++) if (k > 0 || (i + 20) % 4) p.set(m + i, y - k, i > hw - 2 || ((i + 20) % 5 === 0 && k < 4) ? SHEET[1] : i > 1 ? SHEET[2] : SHEET[3]);
  }
  const m = x + Math.round(tilt * 0.6); for (const X of [m - 4, m + 2]) p.rect(X, y - h + 5, 3, 3, eyes ? ACID[4] : PLUM[1]); if (eyes) for (const X of [m - 4, m + 2]) p.rect(X, y - h + 6, 2, 2, INK);
}

/** Clawd with the sheet over it. Rows are counted up from its feet; its claws come out at the sides, and it looks out in red. */
interface Under { look?: -1 | 0 | 1; legs?: 'a' | 'b' | 'air'; left?: Claws; right?: Claws; shut?: boolean; low?: number; wide?: number; crooked?: boolean; pail?: 'hang' | 'up' | 'none'; over?: Rows; lean?: number }
type Claws = 'down' | 'up' | 'boo' | 'fore';
const MINE: Rows = ['.s...s.', 'ppppppp', 'oyyoyyo', 'ooopooo', 'oykykyo', '.ooooo.']; // its own pail is a size larger
const CLAWS: Record<Claws, [number, number][]> = {
  down: [[7, 5], [8, 5], [8, 4], [9, 4]], fore: [[7, 6], [8, 6], [9, 6], [9, 7]], up: [[6, 7], [7, 8], [8, 9], [8, 10]],
  boo: [[6, 8], [7, 9], [8, 10], [8, 11], [7, 12], [9, 12]],
};
function under({ look = 0, legs, left = 'down', right = 'down', shut = false, low = 0, wide = 0, crooked = false, pail = 'hang', over, lean: tip = 0 }: Under): Px {
  const p = new Px(25, 21), foot = 20, cloth = new Px(25, 21);
  [0, 2, 6, 8].forEach((x, i) => {
    p.vline(MID - 4 + x, foot - 2, legs === 'air' || (legs === 'a' && i % 2 === 0) || (legs === 'b' && i % 2 === 1) ? 2 : 3, CLAY);
    if (legs === 'air') p.set(MID - 4 + x + (i < 2 ? -1 : 1), foot, CLAY);
  });
  const w = [7, 7, 7, 6, 6, 6, 5, 5, 5, 4, 3, 2], h = w.length - low;
  for (let k = 0; k < h; k++) {
    const hw = w[k + (k > 5 ? low : 0)] + (k < 3 ? wide : 0), m = MID + Math.round((k / h) * tip), up = crooked ? (k === 0 ? 0 : 0) : 0;
    for (let i = -hw; i <= hw; i++) {
      const hem = crooked ? Math.round((i + 7) / 5) : 0;
      if (k === 0 && (i + 40) % 4 === 0) continue;
      if (k < hem) continue;
      cloth.set(m + i, foot - 2 - k + up, i > hw - 2 ? SHEET[1] : (i + 40) % 5 === 0 && k < 4 ? SHEET[1] : i > 1 ? SHEET[2] : SHEET[3]);
    }
  }
  cloth.outline(line); lay(p, cloth, 0, 0);
  if (crooked) { // one eye finds a hole; a claw has found the other
    p.rect(MID - 5, foot - 9, 3, 3, CLAY)
      .vline(MID - 4 + (look > 0 ? 1 : 0), foot - 9, 2, EYE); p.rect(MID + 3, foot - 11, 3, 3, PLUM[1]); for (const [x, y] of [[4, 10], [5, 11], [6, 12], [6, 13], [7, 14], [5, 14]]) p.set(MID + x, foot - y, CLAY);
  } else for (const x of [-4, 2]) {
    p.rect(MID + x, foot - 9 + low, 3, 3, CLAY);
    if (shut) p.hline(MID + x, foot - 8 + low, 3, '#9C4A32'); else p.vline(MID + x + 1 + look, foot - 9 + low, 2, EYE);
  }
  for (const [side, claws] of [[-1, left], [1, right]] as const) {
    if (crooked && side > 0) continue;
    for (const [x, k] of CLAWS[claws]) p.set(MID + side * x, foot - k + (claws === 'down' ? 0 : low), CLAY);
  }
  if (pail !== 'none') {
    const hand = CLAWS[left].at(-1)!, X = MID - hand[0], Y = foot - hand[1] + (left === 'down' ? 0 : low);
    if (pail === 'hang') put(p, MINE, PAILS, Math.max(1, X - 3), Math.min(foot - 5, Y + 1)); else put(p, MINE, PAILS, Math.max(1, X - 3), Y - 6);
  }
  if (over) p.sprite(over, { k: EYE }, MID - 2, 0);
  return p;
}
/** A quarter turn, or more, about the middle of its body: for going downhill. */
const rolled = (q: number): Px => {
  const src = pose({ legs: 'air', shut: true }), p = new Px(25, 21);
  for (let y = 13; y < 21; y++) for (let x = 3; x < 18; x++) {
    const c = src.get(x, y);
    if (!c) continue;
    const [i, j] = [x - MID, y - 17], [X, Y] = q === 1 ? [-j, i] : q === 2 ? [-i, -j] : q === 3 ? [j, -i] : [i, j];
    p.set(MID + X, 13 + Y, c);
  }
  return p;
};

/**
 * Trick or treat. Clawd practises, and somebody in the letterbox is impressed. All the way up the garden there is one
 * ghost too many, but never when it looks. The house gives it a sweet, and the small one too, whose sweet falls through it.
 * One more would be nice: the door shuts, on the sheet. And there they are, the one a crab, the other a ghost, and nobody has
 * ever been so frightened. It takes a while, and a sweet. What a ghost has eaten one can see. Then it helps Clawd on
 * with the sheet, nearly right.
 */
function visit(cx: number, dir: 1 | -1, r: Dice): Part[] {
  const X = (u: number) => cx + dir * u, FY = (u: number) => top - rise(u);
  type Shot = [at: number, name: string, u: number, y: number];
  /** A piece told by names: (ax, ay) is the px of each drawing that stands at (u, y). */
  const cast = (draws: Record<string, Px>, ax: number, ay: number, shots: Shot[], dur: number): Part => {
    const used = [...new Set(shots.map((s) => s[1]))], list = used.map((n) => (dir > 0 ? draws[n] : flipped(draws[n]))), w = list[0].w,
      left = dir > 0 ? ax : w - 1 - ax,
      all = inOrder(shots.map(([t, n, u, y]) => [Math.round(t), X(Math.round(u)) - left, Math.round(y) - ay, used.indexOf(n)]));
    return act(list, all.filter((b, i) => i === 0 || b.slice(1).some((v, k) => v !== all[i - 1][k + 1])), dur);
  };
  const D: Record<string, Px> = {}, steps: [string, number, number, number][] = [], ghost: Shot[] = [], door: Shot[] = [], hand: Shot[] = [],
    sheet: Shot[] = [], eye: Shot[] = [], drop: Shot[] = [], spill: Shot[] = [];
  let now = 0, u = 56, gu = 66, gy = top - 14;
  const at = (k: string, ms: number, up = 0): void => { steps.push([k, ms, u, FY(u) - up]); now += ms; };
  const go = (to: number, ms: number, [a, b]: [string, string], each?: (i: number) => void): void => {
    for (let i = 0; u !== to; i++) { u += Math.sign(to - u); each?.(i); at((i >> 1) % 2 ? b : a, ms); }
  };
  const g = (n: string, when = now, to?: [number, number]): void => { if (to) [gu, gy] = to; ghost.push([when, n, gu, gy]); };
  const fly = (to: [number, number], ms: number, [a, b]: [string, string], when = now, arc = 0): void => {
    const [x, y] = [gu, gy], n = Math.max(2, Math.round(ms / 75));
    for (let i = 1; i <= n; i++) {
      const t = i / n, e = t * t * (3 - 2 * t);
      g((i >> 1) % 2 ? b : a, when + (i * ms) / n, [x + (to[0] - x) * e, y + (to[1] - y) * e - arc * Math.sin(Math.PI * t)]);
    }
  };
  /** It hangs in the air for a while, a little up, a little down. */
  const hangs = (ms: number, [a, b]: [string, string], when = now, beat = 280): void => {
    const y = gy;
    for (let i = 0; i * beat < ms - 60; i++) ghost.push([when + i * beat, i % 2 ? b : a, gu, y - (i % 4 === 1 || i % 4 === 2 ? 1 : 0)]);
  };
  const jaw = (n: string, when = now) => door.push([when, n, DOOR, SILL]), reach = (n: string, when = now) => hand.push([when, n, DOOR, SILL - 8]),
    looks = (n: string, when = now) => eye.push([when, n, EYE_AT[0], EYE_AT[1]]),
    cloth = (n: string, x = 17, y = SILL, when = now) => sheet.push([when, n, x, y]);

  // ---- the drawings of Clawd: under the sheet (s), without it, and with the sheet on again somehow (k)
  Object.assign(D, {
    s: under({}), sBlink: under({ shut: true }), sL: under({ look: -1 }), sR: under({ look: 1 }), s0: under({ look: -1, legs: 'a', lean: -1 }),
    s1: under({ look: -1, legs: 'b', lean: 1 }), boo0: under({ left: 'up', right: 'up', pail: 'hang' }),
    boo1: under({ left: 'boo', right: 'boo', pail: 'none', wide: 1 }),
    booAir: under({ left: 'boo', right: 'boo', legs: 'air', pail: 'none', wide: 1 }), sLow: under({ low: 2, wide: 1 }),
    sTurn: under({ look: 1, lean: 1 }), sAsk: under({ look: -1, left: 'up', pail: 'up' }), sAsk1: under({ look: -1, left: 'fore', pail: 'up' }),
    sGlad: under({ left: 'up', right: 'up', pail: 'up', legs: 'air' }), sLean: under({ look: -1, left: 'up', pail: 'up', lean: -2 }),
    sBang: under({ look: -1, over: BANG }), tug0: under({ look: 1, legs: 'a', lean: 2, right: 'fore', left: 'fore', pail: 'hang' }),
    tug1: under({ look: 1, legs: 'b', lean: 3, right: 'fore', left: 'fore', shut: true }),
  });
  const pail = (p: Px, x: number, y: number): Px => { put(p, MINE, PAILS, x, y); return p; }, sweet = (p: Px, x: number, y: number, k = 0): Px => p.sprite(SWEET, WRAPS[k], x, y);
  /** Under the pail: bigger than the pail is, but nobody sees that in the dark. */
  const hides = (dy: number, eyes = false): Px => {
    const p = pose({ legs: 'folded', left: 'over', right: 'over', shut: !eyes });
    put(p, ['..ooooo..', '.oOoOoOo.', 'oyyoooyyo', 'oOoOoOoOo', 'oyoyoyoyo', 'ppppppppp'], { ...PAILS, O: PUMP[1] }, MID - 4, 11 - dy);
    return p;
  };
  Object.assign(D, {
    roll0: rolled(0), roll1: rolled(1), roll2: rolled(2), roll3: rolled(3),
    dizzy0: pail(pose({ legs: 'folded', shut: true, over: ['.....', 'y...y', '..y..', '.....'].map((s) => s.replace(/y/g, 'k')) }), 1, 15),
    dizzy1: pail(pose({ legs: 'folded', shut: true, over: ['..k..', '.....', 'k...k', '.....'] }), 1, 15), sit: pail(pose({ legs: 'folded' }), 1, 15),
    sitR: pail(pose({ legs: 'folded', look: 1 }), 1, 15), upR: pail(pose({ look: 1 }), 1, 15), wave: pail(pose({ look: 1, right: 'up' }), 1, 15),
    wave2: pail(pose({ look: 1, right: 'out' }), 1, 15), bang: pail(pose({ look: 1, over: BANG }), 1, 15),
    eek: pose({ legs: 'air', left: 'out', right: 'out' }), eekLow: pose({ legs: 'folded', left: 'out', right: 'out' }), hide: hides(0),
    hideUp: hides(1), hideEye: hides(4, true), stands: pose({ look: -1 }), blink: pose({ look: -1, shut: true }),
    thinks: pose({ look: -1, right: 'over' }),
  });
  Object.assign(D, {
    t0: sweet(pose({ look: -1, legs: 'a', left: 'up' }), 1, 11), t1: sweet(pose({ look: -1, legs: 'b', left: 'up' }), 1, 11),
    tUp: sweet(pose({ look: -1, left: 'up' }), 1, 11), offer: sweet(pose({ look: -1, left: 'fore', legs: 'folded' }), 0, 16),
    given: pose({ look: -1, left: 'fore', legs: 'folded' }), cheer: pose({ left: 'out', right: 'out' }),
    cheerAir: pose({ left: 'out', right: 'out', legs: 'air' }), cheerLow: pose({ left: 'out', right: 'out', legs: 'folded' }),
    looksUp: pose({ look: -1, left: 'up' }), munch0: sweet(pose({ left: 'fore', right: 'fore', shut: true }), 7, 17, 1),
    munch1: pose({ left: 'fore', right: 'fore', shut: true, legs: 'folded' }), still: pose({}),
  });
  Object.assign(D, {
    k: under({ crooked: true, pail: 'none' }), kLow: under({ crooked: true, pail: 'none', low: 2, wide: 1 }),
    kR: under({ crooked: true, look: 1, pail: 'none' }), kPail: under({ crooked: true, look: 1 }),
    k0: under({ crooked: true, look: 1, legs: 'a', lean: 1 }), k1: under({ crooked: true, look: 1, legs: 'b', lean: -1 }),
    kUp: under({ crooked: true, look: 1, left: 'up', pail: 'none' }), fix0: under({ lean: -3, shut: true, wide: 1, pail: 'none' }),
    fix1: under({ lean: 3, shut: true, wide: 1, pail: 'none' }),
  });
  // ---- the small one
  const S: Record<string, Px> = {
    none: new Px(19, 22), slot: (() => {
      const p = new Px(19, 22);
      p.rect(7, 14, 2, 2, GLOW).rect(11, 14, 2, 2, GLOW);
      return p;
    })(), thin0: new Px(19, 22).rect(8, 12, 3, 8, '#EFF8C4e8')
      .rect(8, 13, 1, 2, INK).rect(10, 13, 1, 2, INK), thin1: new Px(19, 22).rect(7, 8, 5, 12, '#F9FDECe8').rect(8, 10, 1, 3, INK).rect(10, 10, 1, 3, INK),
    a: spook({}), b: spook({ wag: 1 }), love0: spook({ eyes: 'heart', arms: 'up' }), love1: spook({ eyes: 'heart', arms: 'up', wag: 1 }), copy0: spook({ arms: 'up', mouth: 'o' }), copy1: spook({ arms: 'high', wag: 1, mouth: 'o' }), only: spook({ only: true, eyes: 'wide' }), onlyShut: spook({ only: true, eyes: 'shut' }),
    ask0: spook({ arms: 'high', eyes: 'wide' }), ask1: spook({ arms: 'up', eyes: 'wide', wag: 1 }), down0: spook({ eyes: 'down', mouth: 'o' }), down1: spook({ eyes: 'down', mouth: 'o', wag: 1, arms: 'ask' }), sad: spook({ eyes: 'shut', mouth: 'o' }), oh0: spook({ eyes: 'wide', mouth: 'o' }), oh1: spook({ eyes: 'wide', mouth: 'o', wag: 1 }), eek0: spook({ eyes: 'wide', mouth: 'scream', arms: 'high' }), eek1: spook({ eyes: 'wide', mouth: 'scream', arms: 'up', wag: 1 }),
    sniff: spook({ look: 1, mouth: 'o' }), bite: spook({ look: 1, mouth: 'scream', eyes: 'shut' }), full0: spook({ look: 1, mouth: 'full', belly: true }), full1: spook({
      look: 1, mouth: 'full', belly: true, wag: 1, eyes: 'shut',
    }), warm0: spook({ look: 1, tint: 1, belly: true, arms: 'up' }), warm1: spook({ look: -1, tint: 1, belly: true, arms: 'high', wag: 1 }), rose0: spook({ look: -1, tint: 2, belly: true, arms: 'up' }), rose1: spook({ look: 1, tint: 2, belly: true, arms: 'high', wag: 1 }),
    r0: spook({ look: 1, belly: true }), r1: spook({ look: 1, belly: true, wag: 1 }), lift0: spook({ look: 1, belly: true, eyes: 'down' }), lift1: spook({ look: 1, belly: true, eyes: 'down', wag: 1 }), bye0: spook({ look: -1, belly: true, arms: 'up' }), bye1: spook({ look: -1, belly: true, arms: 'high', wag: 1 }), kiss: spook({ look: -1, eyes: 'heart', belly: true }),
  };
  // ---- what becomes of the sheet
  const C: Record<string, Px> = { none: new Px(34, 26) };
  for (const n of [1, 2, 3, 4]) C[`taut${n}`] = linen((p) => {
    for (let i = 0; i < n * 2; i++) { const hw = 1 + Math.round((i / 8) * 4); p.vline(3 + i, 21 - hw, hw * 2, i % 3 ? SHEET[3] : SHEET[1]); }
  });
  for (const n of [0, 1]) {
    C[`flag${n}`] = linen((p) => {
      for (let i = 0; i < 22; i++) {
        const y = 15 - Math.round(i * 0.35) + Math.round(1.6 * Math.sin(i / 3 + n * 3)), hw = Math.min(6, 2 + i / 2);
        for (let k = -hw; k <= hw; k++) p.set(3 + i, y + k, (i + n * 2) % 6 === 0 ? SHEET[1] : k > 2 ? SHEET[2] : SHEET[3]);
      }
      p.rect(12, 9 + n, 3, 3, PLUM[1]).rect(18, 7 + n, 3, 3, PLUM[1]);
    });
  }
  C.falls = linen((p) => {
    for (let i = 0; i < 18; i++) { const y = 16 + Math.round(1.4 * Math.sin(i / 2.2)); p.vline(3 + i, y - 4, 24 - y + 2, i % 5 === 0 ? SHEET[1] : i > 11 ? SHEET[2] : SHEET[3]); }
    p.rect(9, 14, 3, 2, PLUM[1]).rect(15, 14, 3, 2, PLUM[1]);
  });
  const heap: Rows = ['......wwww.......', '..wwwwwwwwss.....', '.wwwwwdwwwwsss...', 'wwkkwwdwwkkwssss.', 'wwkkwdwwwkkwwsssd', 'wdwwwdwwwwwwdwssd'];
  C.heap = linen((p) => p.sprite(heap, LINEN, 1, 17)); C.lump0 = linen((p) => { haunted(p, 10, 22, 8, 0, false); }); C.lump1 = linen((p) => { haunted(p, 10, 22, 9, 2, false); }); C.lookOut = linen((p) => haunted(p, 10, 22, 10, 0, true)); C.shiver0 = linen((p) => haunted(p, 10, 22, 10, 1, true)); C.shiver1 = linen((p) => haunted(p, 10, 22, 10, -1, true)); C.tall0 = linen((p) => haunted(p, 10, 22, 13, 2, true)); C.tall1 = linen((p) => haunted(p, 10, 22, 13, 3, true));
  C.rucked = linen((p) => {
    for (let k = 0; k < 6; k++) { const hw = 6 - (k > 3 ? k - 3 : 0); p.hline(9 - hw - 2, 12 - k, hw * 2 + 1, k === 0 ? SHEET[1] : SHEET[3]); }
    p.sprite(['www.', 'swwd', '.wwd', '.swd', '..wd', '..ws', '..ws', '..dw'], LINEN, 1, 12);
  });
  for (const n of [0, 1]) C[`carried${n}`] = linen((p) => {
    for (let i = -7; i <= 7; i++) {
      const sag = Math.round(3 - (i * i) / 18), y = 8 + sag;
      p.vline(10 + i, y, 11 + ((i + 20 + n * 2) % 4 ? 1 : 0) - Math.abs(i) / 7, (i + 21 + n) % 5 === 0 ? SHEET[1] : i > 2 ? SHEET[2] : SHEET[3]);
    }
    p.rect(6, 14, 3, 3, PLUM[1]).rect(12, 14, 3, 3, PLUM[1]);
  });

  // ==== practice
  jaw('shut'); reach('none'); cloth('none'); looks('far'); drop.push([0, 'none', 42, SILL]); spill.push([0, 'none', 50, top]);
  g('none', 0, [65, top - 5]); at('s', 420); g('slot'); at('sBlink', 130); at('s', 240); looks('shut', now - 100); looks('far');
  at('boo0', 130); at('boo1', 300); at('boo0', 110); at('boo1', 260); g('thin0', now, [65, top - 14]); at('sLow', 130); g('thin1'); at('booAir', 60, 2); at('booAir', 140, 3); at('booAir', 60, 1); g('a', now, [66, top - 13]); at('sLow', 130); g('love0'); at('s', 260); g('love1'); at('sBlink', 130); g('love0'); at('sL', 200);
  // ==== up the garden, the two of them
  fly([59, top - 2], 420, ['a', 'b'], now, 3);
  const after = (i: number) => { const x = Math.max(u + 15, gu - 2); g((i >> 2) % 2 ? 'copy1' : 'copy0', now + 40, [x, FY(x) - 2 - ((i >> 1) % 2)]); };
  go(46, 88, ['s0', 's1'], (i) => { if (i > 4) after(i); });
  at('sL', 90); g('only', now + 60); at('sR', 620); g('onlyShut', now - 300); g('only', now - 170); g('a', now + 40); at('sL', 260); g('only', now + 50); at('sTurn', 420); at('sBlink', 120); at('sTurn', 160); g('b', now + 80); at('sL', 260);
  looks('near'); go(27, 80, ['s0', 's1'], after); gy = SILL - 2; g('a', now + 60, [42, SILL - 2]);
  // ==== one for you
  at('sL', 200); at('sAsk', 260); at('sAsk1', 130); at('sAsk', 200); looks('down'); jaw('ajar'); at('sAsk', 110); jaw('open'); at('sAsk', 110); jaw('eyes'); at('sAsk', 420); jaw('peeks'); hangs(900, ['a', 'b']);
  reach('a1'); at('sAsk', 130); reach('a2'); at('sAsk', 130); reach('a3'); at('sAsk', 420); reach('a3open'); at('sAsk1', 130); at('sGlad', 70, 2); at('sGlad', 100, 3); at('sGlad', 60, 1); at('sAsk', 160);
  // ==== and one for you
  reach('b1'); at('sR', 130); reach('b2'); g('ask0'); at('sR', 130); reach('b3'); g('ask1'); at('sR', 200); g('ask0'); at('sR', 260); reach('b3open'); const let0 = now;
  for (let i = 0; i < 9; i++) drop.push([let0 + i * 50, 'c', 42, SILL - 17 + Math.round(i * i * 0.36)]); g('down0', let0 + 260); // straight through
  for (let i = 0; i <= 9; i++) drop.push([
    let0 + 470 + i * 55, i % 2 ? 'c' : 'c2', 42 + i, FY(42 + i),
  ]); at('sR', 700); g('down1'); at('sBlink', 120); at('sR', 240); g('sad'); reach('b2open'); at('sR', 160); reach('w0'); at('sL', 150); jaw('shy'); reach('w1'); at('sL', 220); reach('w0'); at('sL', 200); reach('w1'); at('sL', 220); g('a'); reach('a1open'); at('sL', 120); reach('none');
  // ==== and one more for me
  go(24, 70, ['s0', 's1']); at('sLean', 520); looks('wide', now - 260); jaw('ajar'); at('sLean', 60); jaw('shut'); g('oh0'); cloth('taut1'); at('sBang', 420); looks('near');
  let k = 0; for (const to of [26, 25, 27, 26, 28]) {
    while (u !== to) { u += Math.sign(to - u); cloth(`taut${clampI(u - 24, 1, 4)}`); at(k++ % 2 ? 'tug1' : 'tug0', 85); }
    at(k % 2 ? 'tug1' : 'tug0', 130);
    g(k % 2 ? 'oh1' : 'oh0');
  }
  // ==== pop
  cloth('flag0'); cloth('flag1', 17, SILL, now + 110); cloth('flag0', 17, SILL, now + 220); cloth('falls', 17, SILL, now + 340); cloth('heap', 17, SILL, now + 470); looks('wide');
  fly([54, SILL - 14], 560, ['oh0', 'oh1'], now + 60, 6); for (let q = 0; u < 47; q++) { u++; at(`roll${(q >> 1) % 4}`, 40, q % 4 < 2 ? 0 : 1); }
  spill.push([now - 60, 'both', 57, top]);
  at('dizzy0', 200); at('dizzy1', 200); at('dizzy0', 200); looks('near'); at('dizzy1', 200); fly([64, top - 4], 420, ['a', 'b'], now - 200); at('dizzy0', 180); at('sit', 300); at('sitR', 220); at('upR', 260); at('wave', 180); at('wave2', 160); at('wave', 180);
  // ==== oh
  g('oh0'); at('upR', 480); g('oh1', now - 200); at('bang', 340); g('eek0'); at('eek', 60, 2); g('eek1'); at('eek', 170, 3); g('eek0'); at('eek', 60, 1); g('eek1'); at('eekLow', 100); g('eek0'); at('eek', 60, 2); at('eek', 110, 3); at('eek', 60, 1);
  fly([22, SILL - 1], 780, ['eek0', 'eek1'], now, 14); go(44, 60, ['stands', 'stands']); at('eekLow', 90); at('hide', 460); g('none', now + 120); cloth('lump1', 17, SILL, now + 60); at('hideUp', 90); cloth('lump0'); at('hide', 260);
  // ==== it is very quiet
  for (let i = 0; i < 4; i++) {
    cloth(i % 2 ? 'shiver1' : 'shiver0');
    at(i % 2 ? 'hide' : 'hideUp', 110);
  } cloth('lookOut'); at('hide', 520); at('hideUp', 120); at('hideEye', 620); cloth('shiver0'); cloth('shiver1', 17, SILL, now + 90); cloth('lookOut', 17, SILL, now + 190); at('hideEye', 360); at('blink', 130); at('stands', 260); at('thinks', 420);
  at('tUp', 240); looks('down'); go(35, 95, ['t0', 't1']); at('tUp', 200); at('offer', 260); cloth('tall0'); at('offer', 260); cloth('tall1', 18); at('offer', 220); cloth('tall0', 19); at('offer', 200); cloth('rucked', 19); g('sniff', now, [23, SILL - 1]); at('offer', 420); g('sniff', now, [24, SILL - 1]); at('offer', 260); g('bite', now, [25, SILL]); at('given', 150); g('full0', now, [24, SILL - 1]); cloth('falls', 17); cloth('heap', 17, SILL, now + 120); at('given', 300); g('full1'); at('stands', 260); g('full0'); at('stands', 200);
  // ==== what it is like to have eaten
  g('warm0'); at('looksUp', 160); g('warm1'); at('looksUp', 120); {
    const n = 16, t0 = now, [ox, oy] = [36, SILL - 14];
    for (let i = 0; i <= n; i++) {
      const a = Math.PI + (i / n) * Math.PI * 2;
      g(i < 9 ? (i % 2 ? 'warm1' : 'warm0') : i % 2 ? 'rose1' : 'rose0', t0 + i * 85, [ox + 13 * Math.cos(a), oy + 13 + 11 * Math.sin(a)]);
    }
  }
  for (let i = 0; i < 3; i++) {
    at('cheerLow', 110);
    at('cheerAir', 60, 1);
    at('cheerAir', 130, 3);
    at('cheerAir', 60, 1);
    at('cheer', 110);
  } at('munch0', 200); g('r0', now, [23, SILL - 2]); at('munch1', 170);
  // ==== let me
  g('r1'); at('munch1', 130); fly([26, SILL - 6], 160, ['lift0', 'lift1']); at('blink', 160); cloth('carried0', 19, SILL + 4); g('lift0', now, [19 + 7, SILL - 6]); at('stands', 180);
  for (let i = 0; i <= 8; i++) {
    const t = i / 8, x = 26 + 9 * t, y = SILL - 6 - 12 * Math.sin(t * Math.PI * 0.62);
    g(i % 2 ? 'lift1' : 'lift0', now + i * 80, [x, y]);
    cloth(i % 2 ? 'carried1' : 'carried0', x - 7, y + 10, now + i * 80);
  } at('looksUp', 420); at('stands', 240); cloth('carried0', 28, SILL + 5); g('lift0', now, [35, SILL - 7]); at('blink', 80); cloth('none', 28); g('r0', now, [35, SILL - 9]); at('kLow', 140); at('k', 260); at('kLow', 90); at('k', 340); g('r1'); at('kR', 420); g('r0'); at('kUp', 360);
  // ==== home
  gy = FY(35) - 12; g('r1', now, [35, FY(35) - 12]); at('kPail', 200); looks('near');
  go(56, 74, ['k0', 'k1'], (i) => {
    g((i >> 2) % 2 ? 'r1' : 'r0', now + 10, [u, FY(u) - 13 - ((i >> 1) % 2)]);
    if (u === 49) drop.push([now, 'none', 51, top]);
    if (u === 54) spill.push([now, 'one', 57, top]);
    if (u === 44) {
      looks('far');
      jaw('ajar');
      jaw('open', now + 100);
      jaw('peeks', now + 200);
      reach('w0', now + 200);
      for (let j = 1; j < 6; j++) reach(`w${j % 2}`, now + 200 + j * 190);
      reach('none', now + 1400);
      jaw('ajar', now + 1480);
      jaw('shut', now + 1560);
    }
  });
  spill.push([now, 'none', 57, top]); at('kPail', 180); fly([66, top - 13], 420, ['r0', 'r1'], now, 4); at('kR', 460); g('bye0'); at('kUp', 220); g('bye1'); at('kUp', 220); g('kiss'); at('kUp', 260); g('bye0'); at('kR', 180); g('thin1', now, [66, top - 14]); at('kR', 130); g('thin0'); at('k', 130); g('slot', now, [65, top - 5]); at('k', 420); g('none');
  for (const n of ['fix0', 'fix1', 'fix0', 'fix1', 'fix0']) at(n, 90); at('sBlink', 160); at('s', 200);

  const names = [...new Set(steps.map((s) => s[0]))], clawd = script(Object.fromEntries(names.map((n) => {
    const p = D[n], q = new Px(25, 21);
    if (dir > 0) lay(q, p, 0, 0); else for (let y = 0; y < 21; y++) for (let x = 0; x < 25; x++) q.set(2 * MID - x, y, p.get(x, y));
    return [n, q];
  }))); for (const [n, ms, x, y] of steps) clawd.put(n, ms, X(x), y);
  const me = clawd.part(), { dur } = me;
  const mouth: Record<string, Px> = { shut: jaws(0), ajar: jaws(0.4), open: jaws(1), eyes: jaws(1, 'eyes'), peeks: jaws(1, 'peeks'), shy: jaws(1, 'shy') };
  const arms: Record<string, Px> = {
    none: arm(0, 0, 'none'), a1: arm(5, -9, 'sweet'), a1open: arm(5, -8, 'open'), a2: arm(9, -12, 'sweet'), a3: arm(11, -15, 'sweet'),
    a3open: arm(11, -14, 'open'), b1: arm(16, -17, 'sweet', 1), b2: arm(25, -17, 'sweet', 1), b2open: arm(24, -17, 'open'),
    b3: arm(34, -14, 'sweet', 1), b3open: arm(34, -15, 'open'), w0: arm(9, -13, 'wave'), w1: arm(12, -12, 'wave'),
  };
  const ball = (dx: number, dy: number, how: 0 | 1 | 2 = 0): Px => {
    const p = new Px(17, 17);
    if (how === 1) return p.hline(2, 8, 13, PLUM[0]).hline(4, 9, 9, PLUM[0]);
    p.disc(8.5, 8.5, 7.2, (x, y) => (x + y > 20 ? ACID[3] : SHEET[3]));
    p.disc(8.5 + dx, 8.5 + dy, 3.8, PUMP[1]).disc(8.5 + dx, 8.5 + dy, 2.9, PUMP[2]).disc(8.5 + dx, 8.5 + dy, how === 2 ? 1 : 1.9, INK).set(8 + dx - 1, 8 + dy - 1, SHEET[3]);
    if (how !== 2) for (let x = 0; x < 17; x++) for (let y = 0; y < 4; y++) if (p.get(x, y)) p.set(x, y, y === 3 ? PLUM[0] : PLUM[3]);
    return p;
  };
  const eyes = { far: ball(2.5, 1.5), near: ball(2, 2.4), down: ball(0.5, 2.8), wide: ball(1.5, 1.5, 2), shut: ball(0, 0, 1) };
  for (let t = 4200; t < dur * 1000 - 900; t += 5200) if (!eye.some((e) => Math.abs(e[0] - t) < 500)) {
    const last = eye.filter((e) => e[0] < t).at(-1)!;
    eye.push([t, 'shut', ...EYE_AT], [t + 130, last[1], ...EYE_AT]);
    eye.sort((a, b) => a[0] - b[0]);
  }
  const bits: Record<string, Px> = {
    none: new Px(9, 5), c: framed(SWEET, WRAPS[1]), c2: framed(['.a.a.', '.bbb.', '.bcb.'], WRAPS[1]),
  }; bits.c2 = (() => { const p = new Px(9, 5); lay(p, framed(['.a.a.', '.bbb.', '.bcb.'], WRAPS[1]), 1, 0); return p; })();
  const lots: Record<string, Px> = {
    none: new Px(15, 6), one: (() => { const p = new Px(15, 6); lay(p, framed(SWEET, WRAPS[2]), 6, 1); return p; })(),
    both: (() => { const p = new Px(15, 6); lay(p, framed(SWEET, WRAPS[0]), 0, 1); lay(p, framed(SWEET, WRAPS[2]), 6, 0); return p; })(),
  };

  const panes = (Object.keys(PANES) as Pane[]).map((n, i): Part => {
    const all = shuffled(r, [['cat', 'dance', 'hand'], ['brush', 'knit', 'plant'], ['count', 'dance', 'cat'], ['knit', 'hand', 'brush']][i]),
      { list, beats, names: own } = pane(n, i % 2 ? all.slice(0, 2) : all, 900 + i * 2600 + Math.floor(r() * 1500), dur), [x, y, w] = PANES[n],
      px = x + (n === 'tower' || n === 'stairs' ? slump(y + 4) : lean(y + 4));
    return act(dir > 0 ? list : list.map(flipped), inOrder(beats.map(([t, k2]) => [t, dir > 0 ? X(px) : X(px + w - 1), y, own.indexOf(k2)])), dur);
  });
  const tall = lean(EYE_AT[1]);
  return [
    ...panes, cast(eyes, 8 - tall, 8, eye, dur), cast(mouth, 10, 20, door, dur), cast(lots, 7, 4, spill, dur), cast(bits, 4, 4, drop, dur),
    cast(C, 3, 22, sheet, dur), cast(arms, 4, 24, hand, dur), cast(S, 9, 20, ghost, dur), me,
  ];
}

/** Late, and in the slow lane: she has had to borrow something. The plug comes along behind. */
function witch(): Px {
  const p = new Px(62, 36), w: Who = { ...who(rng(5), OUTFITS[0]), s: '#C5D58A', c: ACID[1], e: PUMP[2], j: PLUM[3], J: PLUM[2], t: ACID[2], p: PLUM[2], P: PLUM[2] };
  for (let x = 0; x < 21; x++) p.set(x + 2, 27 + Math.round(2.2 * Math.sin(x / 2.6)), WOOD[1]); put(p, ['s..', 'ppp', 'ppp', 's..'], { s: STEEL[2], p: PUMP[2] }, 1, 26); // the lead
  p.line(26, 28, 52, 24, STEEL[2])
    .line(26, 29, 52, 25, STEEL[1]); put(p, [
      '...gggggg..', '.gggggggggg', 'gGGgggggggg', 'gGggggggkkg', 'gggggggkkkg', '.gggggggkkg', '..kk...kk..',
    ], { g: ACID[2], G: ACID[4], k: STEEL[1] }, 20, 24); put(p, ['..ss.', '.ssss', 'sssss', 'kkkkk'], { s: PUMP[2], k: PUMP[1] }, 50, 23);
  const s = raised(grown(w, {
    head: 'bare', body: 'sit', face: 'smile', left: 'down', right: 'fore', extra: (q) => q.rect(1, 8, 2, 5, w.e).rect(2, 7, 1, 7, w.e),
  }), 7); put(s, HAT, { h: PLUM[3], H: PLUM[2], t: ACID[3], a: PUMP[2] }, 1, 1); lay(p, s, 28, 1);
  put(p, ['c.c..', 'ccc..', 'ycy.c', 'ccccc'], { c: FUR[1], y: GLOW }, 23, 18); p.rect(56, 24, 5, 1, '#FFF3B060').rect(57, 25, 5, 1, '#FFF3B060');
  return p;
}
/** The pumpkin of the house, which is what the day is about: there on every street, at the foot of the tower, as large as there is room for. */
const LARGE: Rows = [
  '...yy.........yy...', '..yyyy.......yyyy..', '.yywwyy.....yywwyy.', '.ywwwwy.....ywwwwy.', '.yyyyyy..y..yyyyyy.', '........yyy........',
  'y.................y', 'yyy..yyy...yyy..yyy', '.ywyyywwyyywwyyywy.', '..ywwwwwwwwwwwwwy..', '...yywww...wwwyy...', '.....yyy...yyy.....',
];
const SMALL: Rows = ['..y.....y..', '.yyy...yyy.', '.ywy...ywy.', '...........', 'yy.yy.yy.yy', '.ywwwwwwwy.', '..yyy.yyy..'];
const BURNS: [string, string][] = [[GLOW, '#FFF9DC'], ['#FFD25E', '#FFEFA6'], ['#FFEB98', '#FFFFF0'], ['#FBC04E', '#FFE07A']]; // the candle in it, slowly
const roomAt = (w: number): number => clampI(w - 1 - PATH, HALF, 56);
/** How wide it is, and how far from the house. */
const jackAt = (w: number): [rx: number, u: number] => { const room = roomAt(w), rx = clampI(8 + (room - HALF) / 4, 8, 13); return [rx, Math.min(41, room - rx - 1)]; };
function jack(on: Px, late: Part[], x: number, rx: number): void {
  const ry = Math.round(rx * 0.8), rows = rx > 11 ? LARGE : SMALL, fw = rows[0].length, X = x - (fw >> 1), Y = top + 1 - ry - Math.ceil(rows.length / 2);
  gourd(on, x, top + 2, rx, ry, '', true); const cut = new Px(fw + 2, rows.length + 2).sprite(rows, { y: '#FFD25E', w: '#FFEFA6' }, 1, 1)
    .outline(() => '#A9531C'); lay(on, cut, X - 1, Y - 1);
  BURNS.forEach(([y, c], of) => late.push({ type: 'frame', px: one(rows, { y, w: c }), x: X, y: Y, of, n: BURNS.length, dur: 5.2 }));
}
function halloweenStrip(w: number, seed: number): Strip {
  const r = rng(seed), [cx, dir] = hillAt(w, r), px = new Px(w, STREET_H), parts: Part[] = [], late: Part[] = [], layers = [0, 1, 2, 3].map(() => new Px(w, STREET_H));
  /** Draws a piece on its own paper, lays it down at `x`, turned round or not. */
  const place = (x: number, wide: number, draw: (q: Spot) => void, look: number, turn: boolean): void => {
    const paper = () => new Px(wide, STREET_H), q: Spot = { back: paper(), mid: paper(), thread: paper(), front: paper(), parts: [], late: [], r, look };
    draw(q); q.back.outline(line); q.mid.outline(line); [q.back, q.mid, q.thread, q.front].forEach((p, i) => lay(layers[i], turn ? flipped(p) : p, x, 0));
    for (const [from, to] of [[q.parts, parts], [q.late, late]] as const) for (const p of from) to.push(turn
      ? { ...p, px: flipped(p.px), x: x + wide - p.x - p.px.w, ...(p.drift === undefined ? {} : { drift: -p.drift }) }
      : { ...p, x: x + p.x });
  };
  // ---- who has which garden: something tall, something low, on the emptier side
  const [rx, far] = jackAt(w), back = Math.max(BACK, far + rx + 2), l = cx - (dir > 0 ? back : PATH), m = cx + (dir > 0 ? PATH : back),
    sides = [{ a: 0, b: l, acts: [] as Act[] }, { a: m, b: w, acts: [] as Act[] }],
    free = (s: (typeof sides)[number]) => s.b - s.a - s.acts.reduce((n, a) => n + PLACES[a][0], 0);
  const settle = (what: Act): boolean => {
    const [side] = sides.filter((s) => free(s) >= PLACES[what][0]).sort((p, q) => free(q) - free(p));
    side?.acts.push(what);
    return side !== undefined;
  };
  const [tall, low] = [shuffled(r, TALL), shuffled(r, LOW)]; for (let i = 0; i < 5; i++) { if (i < 4 && (i < 2 || w > 480)) settle(tall[i]); settle(low[i * 2]); settle(low[i * 2 + 1]); }
  for (let going = w > 620; going; ) going = [...shuffled(r, TALL), ...shuffled(r, LOW)].filter(settle).length > 0; tall.forEach(settle);
  for (let i = 0; i < Math.max(2, w / 150); i++) if (!settle(i % 2 ? 'lamp' : 'stroll')) settle('lamp');
  const near = (o: Act[]) => o.reduce((n, k, i) => n + (k === o[i + 1] ? 6 : 0) + (k === o[i + 2] ? 4 : 0) + (k === o[i + 3] || k === o[i + 4] ? 2 : 0)
    + (TALL.includes(k) && TALL.includes(o[i + 1]) ? 1 : 0), 0), seen: Partial<Record<Act, number>> = {};
  for (const { a, b, acts } of sides) {
    const order = Array.from({ length: 60 }, () => shuffled(r, acts)).sort((p, q) => near(p) - near(q))[0], xs = spread(r, order.map((k) => PLACES[k][0]), a, b, 0.4);
    order.forEach((what, i) => { const n = (seen[what] = (seen[what] ?? Math.floor(r() * 6)) + 1); place(xs[i], PLACES[what][0], PLACES[what][1], n, r() < 0.5); });
  }
  // ---- the hill and the house
  const u = (x: number) => cx + dir * x, h = house(r); garden(r, layers[1], u); lay(layers[1], dir > 0 ? h : flipped(h), dir > 0 ? cx - 45 : cx - 44, 0);
  jack(layers[3], late, u(-far), rx);
  for (let i = 0; i < 5; i++) late.push({
    type: 'puff', px: new Px(7, 7).disc(3.5, 3.5, 1.7 + (i % 3) * 0.6, [ACID[2], ACID[3]][i % 2]).outline(() => ACID[1]), x: u(23) - 3, y: SILL - 71,
    rise: 18, drift: -dir * (8 + (i % 2) * 5), dur: 6, delay: T(-i * 1.2 - r()), at: T((i + 0.5) / 5),
  }); // what is that they are cooking
  // ---- the pavement: slabs that have moved, leaves, a sweet somebody will be sorry about
  const nz = noise2(seed + 21), o = Math.floor(r() * 13);
  for (let x = 0; x < w; x++) for (let y = G; y < STREET_H; y++) {
    const d = y - G, n = nz(x / 5, y / 2), row = d < 6 ? 0 : 1, slab = (x + o + row * 6 + Math.floor(d / 2)) % 13;
    px.set(x, y, d === 0 ? (n > 0.45 ? GRASS[3] : GRASS[2]) : d === 1 ? GRASS[n > 0.5 ? 2 : 1] : d === 2 ? GRASS[0] : d === 6 || slab === 0 ? '#9C86B0' : n > 0.66 ? '#C2AFD0' : '#B29DC3');
  }
  for (let i = 0; i < w / 13; i++) {
    const x = Math.floor(r() * w), y = G + 2 + Math.floor(r() * 6);
    px.sprite(pick(r, [['.a.', 'aba'], ['ab', 'ba'], ['ab.', '.ab']]), pick(r, [
      { a: PUMP[1], b: PUMP[2] }, { a: PUMP[2], b: PUMP[3] }, { a: ROSE[1], b: ROSE[2] }, { a: ACID[1], b: ACID[2] },
    ]), x, y);
  }
  const all = new Px(w, STREET_H); for (const k of layers) lay(all, k, 0, 0);
  for (let i = 0; i < w / 7; i++) {
    const x = Math.floor(r() * w);
    if (!all.get(x, top) && !all.get(x + 1, top)
      && Math.abs(x - u(56)) > 14) all.sprite(pick(r, [['g.g', '.g.'], ['.g..g', 'g.gg.'], ['g', 'g']]), { g: GRASS[r() < 0.5 ? 1 : 2] }, x, G - (r() < 0.7 ? 2 : 1));
  }
  lay(px, all, 0, 0);
  const fly = Math.max(1, Math.round(w / 640));
  for (let i = 0; i < fly; i++) {
    const p = witch(), back = r() < 0.5, any = clampI(((i + 0.08 + r() * 0.72) * w) / fly, 0, w - 62),
      beside = cx > w / 2 ? cx - 116 - Math.floor(r() * 40) : cx + 54 + Math.floor(r() * 40); // where she is when nothing moves: not before the house
    late.push({
      type: 'cross', px: back ? flipped(p) : p, x: clampI(any > cx - 112 && any < cx + 50 ? beside : any, 0, w - 62), y: 1 + Math.floor(r() * 4),
      from: back ? 300 : -110, to: back ? -110 : 300, rise: 5, dur: T(26 + r() * 9), delay: T(-r() * 24),
    });
  }
  return { px, landmark: cx, box: boxOf(w, STREET_H, cx - HALF, 0, cx + HALF, SILL + 1), parts: [...parts, ...late, ...visit(cx, dir, r)] };
}
/** Where the hill is, and to which side its garden goes. What is behind it has to know. */
function hillAt(w: number, r: Dice): [number, 1 | -1] {
  const dir = r() < 0.5 ? 1 : -1, a = dir > 0 ? roomAt(w) : PATH, b = w - 1 - (dir > 0 ? PATH : roomAt(w));
  return [clampI(w * (0.24 + r() * 0.52), a, Math.max(a, b)), dir];
}

/* ---------------------------------------------------------- the far side */
/** The last light, a moon that has come to see, and the rest of the town, where nobody has a level either. */
function halloweenBack(w: number, seed: number): Px {
  const h = BACKDROP_H, px = new Px(w, h), [cx] = hillAt(w, rng(seed)), r = rng(seed * 19 + 5), nz = noise2(seed + 31);
  const SKY: [number, string][] = [[16, '#F1E9F740'], [34, '#EDE2F590'], [50, '#E9DCF2d0'], [66, '#E6D7F0'], [82, '#EBD7EA'], [94, '#F5DADB'], [104, '#FCE0C8']];
  for (let y = 8; y < h; y++) for (let x = 0; x < w; x++) {
    const Y = y + (nz(x / 34, (y >> 1) * 0.7) - 0.5) * 15;
    let c = '';
    for (const [from, col] of SKY) if (Y >= from) c = col;
    if (c) px.set(x, y, c);
  }
  const mx = clampI(cx + (cx > w / 2 ? -1 : 1) * (62 + r() * 46), 26, w - 27), my = 52 + Math.floor(r() * 8);
  px.disc(mx, my, 27, '#F6F0D8')
    .disc(mx, my, 21, (x, y) => {
      const n = nz(x / 5 + 7, y / 5);
      return n > 0.7 ? '#EDEBB4' : n > 0.62 ? '#F3F1C2' : '#FAF8D6';
    }); for (const [x, y, s] of [[-7, -5, 4], [6, 6, 5], [8, -9, 2.4], [-9, 8, 2.2]]) px.disc(mx + x, my + y, s, '#EDEBB4').disc(mx + x + 0.7, my + y + 0.7, s - 1, '#F5F3C8');
  for (let i = 0; i < w / 60; i++) {
    const x = Math.floor(r() * w), y = 42 + Math.floor(r() * 46), n = 16 + Math.floor(r() * 34);
    px.hline(x, y, n, '#DCCBE9').hline(x + 4, y - 1, n - 9, '#E3D5EE').hline(x + 6, y + 1, n - 14, '#D6C3E4');
  }
  const bat = (x: number, y: number, k: number, c: string) => px.sprite(k
    ? ['a.......a', 'aaa.a.aaa', '.aaaaaaa.', '...aaa...', '....a....']
    : ['a...a', 'aa.aa', '.aaa.', '..a..'], { a: c }, x, y); for (let i = 0; i < 4 + w / 90; i++) {
      const a = r() * 6.28, d = 8 + r() * 40;
      bat(i < 4 ? clampI(mx + d * Math.cos(a), 2, w - 12) : Math.floor(r() * w), i < 4 ? Math.round(my + d * 0.5 * Math.sin(a)) : 24 + Math.floor(r() * 60), r() < 0.45 ? 1 : 0, '#A98FC0');
    }
  /** A house in the distance: a lean, a roof with a kink in it, lights on. */
  const far = (x: number, base: number, wd: number, ht: number, c: [string, string, string], lights: string[]) => {
    const t = (r() - 0.5) * 0.34, bend = (k: number) => Math.round(k * t), top0 = ht + Math.round(wd * 0.95);
    for (let k = 0; k < ht; k++) px.hline(x + bend(k), base - k, wd, c[0])
      .set(x + bend(k) + wd - 1, base - k, c[1]); for (let k = 0; k < top0 - ht; k++) {
        const hw = (wd / 2 + 2) * (1 - k / (top0 - ht)) ** 1.25;
        px.hline(Math.round(x + wd / 2 - hw) + bend(ht + k) + (k > (top0 - ht) * 0.7 ? Math.sign(t) : 0), base - ht - k, Math.max(1, Math.round(hw * 2)), k % 4 === 3 ? c[2] : c[1]);
      }
    if (r() < 0.55) px.rect(x + wd - 4 + bend(ht + 6), base - ht - 9, 3, 8, c[1]);
    for (let k = 6; k < ht - 3; k += 9) for (let i = 2; i < wd - 4; i += 6) if (r() < 0.62) px.rect(x + i + bend(k), base - k - 4, 3, 4, pick(r, lights))
      .set(x + i + 1 + bend(k), base - k - 3, r() < 0.3 ? c[1] : null);
  };
  // ---- the old town, up on its rise
  const back = hillLine(w, r, { base: 84, amp: 9, wave: 90 }); for (let x = -6 + Math.floor(r() * 10); x < w; ) {
    const wd = 9 + Math.floor(r() * 9), tower = r() < 0.22;
    far(x, h - back[clampI(x + 4, 0, w - 1)] + 2, tower ? 8 : wd, tower ? 26 + Math.floor(r() * 12) : 9 + Math.floor(r() * 12), ['#D9C8E6', '#CBB6DB', '#BFA8D2'], ['#FBE7B4', '#F9D9A0', '#EAF3B8']);
    x += wd + 1 + Math.floor(r() * (r() < 0.2 ? 22 : 5));
  }
  fillBelow(px, back, (x, y, d) => (d < 1 ? '#C3D08F' : nz(x / 9, y / 3) > 0.62 ? '#DAE5AF' : '#D0DDA0'));
  // ---- fields with what is left of the pumpkins
  const mid = hillLine(w, r, { base: 66, amp: 8, wave: 64 }); for (let i = 0; i < w / 5; i++) {
    const x = Math.floor(r() * w), y = h - back[x] + 4 + Math.floor(r() * 15);
    if (y < h - mid[x] - 1) px.rect(x, y, y > h - 74 ? 3 : 2, 2, r() < 0.6 ? '#F2B06B' : '#E99A55').set(x + 1, y - 1, '#A9BC68');
  }
  fillBelow(px, mid, (x, y, d) => (d < 1 ? '#B2C276' : nz(x / 7 + 40, y / 3) > 0.6 ? '#CAD893' : '#BFCF84'));
  // ---- bare trees and the next street
  const tree = (x: number, base: number, s: number) => {
    const c = '#AE94C4', arm = (X: number, Y: number, a: number, n: number, k: number): void => {
      const x1 = X + Math.cos(a) * n, y1 = Y - Math.sin(a) * n;
      px.line(X, Y, x1, y1, c);
      if (k > 2) px.line(X + 1, Y, x1 + 1, y1, c);
      if (k > 0) { arm(x1, y1, a + 0.35 + r() * 0.5, n * 0.72, k - 1); arm(x1, y1, a - 0.35 - r() * 0.5, n * 0.72, k - 1); }
    };
    arm(x, base, Math.PI / 2 + (r() - 0.5) * 0.4, s, 4);
  };
  for (let x = 4 + Math.floor(r() * 24); x < w - 6; ) {
    const base = h - mid[clampI(x, 0, w - 1)] + 2;
    if (r() < 0.55) {
      const wd = 13 + Math.floor(r() * 10);
      far(x, base, wd, 14 + Math.floor(r() * 13), pick(r, [
        ['#C4AFD6', '#B39ACA', '#A58ABF'], ['#CDB9DC', '#B9A1CD', '#AA90C2'],
      ]) as [string, string, string], ['#FAD07F', '#F6B765', '#DDEB8E']);
      x += wd + 10 + Math.floor(r() * 26);
    } else { tree(x + 8, base, 9 + r() * 5); x += 26 + Math.floor(r() * 24); }
  }
  for (let x = 0; x < w; x++) if (nz(x / 40, 8) > 0.42) { const y = h - mid[x]; if (x % 5 < 2) px.vline(x, y - 5 - (x % 10 < 5 ? 1 : 0), 6, '#B9A2CD'); px.set(x, y - 3, '#B9A2CD'); }
  mist(px, { from: 66, to: 26, seed });
  // ---- a pale mist about the hill, so that the house stands out against it, violet and not grey
  for (let y = 70; y < h; y++) for (let x = Math.max(0, cx - 80); x < Math.min(w, cx + 80); x++) {
    const c = px.get(x, y), d = Math.hypot((x - cx) / 60, (y - (h - 52)) / 47) + (nz(x / 17 + 9, (y >> 1) / 5) - 0.5) * 0.5; if (!c || d >= 1.06) continue;
    const a = Math.round((c.length > 7 ? parseInt(c.slice(7), 16) : 255) * (d < 0.8 ? 0.3 : d < 0.93 ? 0.52 : 0.76)); px.set(x, y, c.slice(0, 7) + a.toString(16).padStart(2, '0'));
  }
  return px;
}

/* --------------------------------------------------- particles and creature */
const particles: ParticleSet = {
  speed: [18, 32],
  items: [
    [17, (r) => one(pick(r, [['a...a', 'aa.aa', 'aaaaa', '..a..'], ['.a.a.', 'aaaaa', 'a.a.a']]), { a: pick(r, [PLUM[2], PLUM[1]]) }), 'fall'], // a bat, as large as a leaf
    [
      15,
      (r) => one(pick(r, [['.ab', 'abb', 'b..'], ['ab', 'ba'], ['a.a', '.b.', 'aba']]), pick(r, [{ a: PUMP[1], b: PUMP[2] }, { a: PUMP[2], b: PUMP[3] }, { a: PLUM[3], b: PLUM[4] }])),
      'fall',
    ],
    [11, (r) => one(SWEET, pick(r, WRAPS)), 'fall'],
    [13, () => one(['.a.', 'aba', '.a.'], { a: ACID[2], b: ACID[3] }), 'twinkle'],
    [8, () => one(['a'], { a: PUMP[2] }), 'twinkle'],
    [7, (r) => one(['aa.aa', '.....', '..a..'].slice(0, r() < 0.5 ? 1 : 3), { a: PLUM[3] }), 'still'], // somebody is looking
  ],
};
/** Somebody's pumpkin, which has found the legs for it, and a hat. */
const JACK: Rows = [
  '.....hh...........', '....hhhh..........', '......hhh.........', '......hhhh........', '.....ttattt.......', '..HHHHHHHHHHHH....', '...oOoooOoooOoo...', '..OoOoooOoooOood..', '.Oooooykkooykkood.', '.Oooookkkookkkood.', '.Ooorokkkookkkord.', '.Oooookooooookood.', '.Ooooookykkykoood.', '..Ooooookkkkoooo..', '...dooooooooood...', '.....g......g.....', '.....g......g.....', '....bbb....bbb....',
];
const critter: Critter = {
  px: new Px(20, 20).sprite(JACK, { h: PLUM[1], H: PLUM[0], t: ACID[2], a: PUMP[3], r: '#F4907A', o: PUMP[2], O: PUMP[3], d: PUMP[1], k: '#5A2F3E', y: GLOW, g: ACID[0], b: PLUM[1] }, 1, 1)
    .outline((c) => (c === PLUM[1] || c === PLUM[0] ? '#583A6C' : c === ACID[0] ? '#556E1A' : '#9A5019')),
  faces: 1,
};

export const art: SkinArt = { stripH: STREET_H, strip: halloweenStrip, backdrop: halloweenBack, particles, critter };
