// Mother's Day: early sun in a long house with its front taken off. On the breakfast table by the big window stands a vase
// with far too many carnations, and Clawd brings one more. All along the house somebody is a mother, or has one: the cake
// leans, the pancakes burn, a grandmother and a mother have the photographs out, and someone far from home is on a call.
import { BACKDROP_H } from '../look';
import { Px, noise2, rng, type Dice } from './px';
import { T, boxOf, clampI, cut, flipped, lay, one, pick, shuffled, spread, type Piece } from './kit';
import { BANG, MID, pose, script } from './clawd';
import { act, inOrder } from './stage';
import { FACES, GREY, HEADS, SKINS, edge, kid, person, who, type KidLook, type Look, type Outfit, type Who } from './folk';
import type { Beat, Critter, Part, ParticleSet, SkinArt, Strip } from './types';

const HOUSE_H = 102;
const G = HOUSE_H - 12, top = G - 1; // the first row of the floor, and the row that feet stand on

/* Each from its deepest shade to its palest. */
const PINK = ['#C75E74', '#E2808F', '#EFA3AC', '#F8C8CB', '#FDE6E5'];
const MINT = ['#5A9F8A', '#84C0AA', '#ABD8C5', '#CDEADD', '#E6F5EE'];
const BUTTER = ['#C69D55', '#E5C47C', '#F4DEA6', '#FAEECB', '#FFF9E9'];
const BIRCH = ['#97765A', '#B79170', '#D2B08C', '#E6CFB0', '#F3E6D2'];
const LEAF = ['#5B9468', '#7DB583', '#A9D2A2'];
const CHINA = ['#9FB4B6', '#C6D5D5', '#EAF1F0'];
const TOAST = ['#8C6650', '#A97D60', '#C99C72'];
const COAT = ['#938B92', '#B3ABB0', '#D0CACC']; // the cat's
const PANEL = ['#FDEDEB', '#F7D2D4'];
const INK = '#3B3A45', WHITE = '#FFFFFF', MILK = '#C3D8E2';

/** The line around things here: a deeper shade of the thing's own colour, never black. */
function line(c: string): string {
  if (c.length > 7) return ''; // light, steam and flour have no edge
  if (c === WHITE || CHINA.includes(c)) return '#93AAAC';
  if (c === INK) return '#6E6A74';
  if (PINK.includes(c)) return '#B0566B';
  if (MINT.includes(c)) return '#4F8D7A';
  if (ICING.includes(c)) return ICING[0];
  if (BUTTER.includes(c)) return '#AE8745';
  if (BIRCH.includes(c)) return '#85674D';
  if (LEAF.includes(c)) return '#4E8159';
  if (TOAST.includes(c)) return '#775440';
  if (COAT.includes(c)) return '#7C757D';
  if (c === '#54444A' || c === '#4A3A40' || c === '#3B3540' || c === '#2F2B33') return '#40353A';
  return c === GREY ? '#9C99A6' : edge(c);
}

type Rows = string[];
type Pal = Record<string, string>;
/** A small drawing with its line round it; it starts one px up and left of where it is typed. */
const framed = (rows: Rows, pal: Pal, flip = false): Px => new Px(Math.max(...rows.map((s) => s.length)) + 2, rows.length + 2).sprite(rows, pal, 1, 1, { flip }).outline(line);
const put = (on: Px, rows: Rows, pal: Pal, x: number, y: number, flip = false): void => lay(on, framed(rows, pal, flip), x - 1, y - 1);
/** `o` over `u`, `a` of it. */
const mix = (u: string, o: string, a: number): string => '#'
  + [1, 3, 5].map((i) => Math.round(parseInt(o.slice(i, i + 2), 16) * a + parseInt(u.slice(i, i + 2), 16) * (1 - a)).toString(16).padStart(2, '0')).join('');

/* ------------------------------------------------------------ the family */
const OUTFITS: Outfit[] = [ // half of them have not dressed yet
  [PINK[2], PINK[1], BUTTER[3], '#D9A0A6', '#C2868E'], [MINT[1], MINT[0], WHITE, '#8E8A94', '#77737E'], [BUTTER[2], BUTTER[1], PINK[1], '#8FA3B4', '#778B9C'],
  ['#9DB9CC', '#7F9FB5', WHITE, '#A58E7C', '#8D7766'], [WHITE, CHINA[1], PINK[1], MINT[1], MINT[0]], ['#C9AFC0', '#AF93A6', BUTTER[3], '#8E8A94', '#77737E'],
];
type Kin = (o: Outfit, more?: Partial<Who>) => Who;
/** The people of one room belong together: faces of one shade, or the next. */
function kinOf(r: Dice): Kin {
  const b = pick(r, [0, 0, 0, 1, 1, 1, 2, 2, 3]), all = [SKINS[b], SKINS[b === 3 ? 2 : b + (r() < 0.5 && b > 0 ? -1 : 1)]];
  return (o, more) => { for (;;) { const p = who(r, o, more); if (all.includes(p.s)) return p; } };
}
const OLD: Partial<Who> = { e: GREY, a: PINK[1] };
/** A laughing mouth is red inside, not black: row `y` of the face. */
const lips = (p: Px, y: number, pal: Who): Px => { for (let x = 4; x < 11; x++) if (p.get(x, y) === pal.k) p.set(x, y, pal.s === SKINS[3] ? '#6E2F38' : '#B4525F'); return p; };
const grown = (pal: Who, { over, ...look }: Look): Px => person(pal, { line, ...look, over: (p) => { lips(p, 9, pal); over?.(p); } });
const child = (pal: Who, { over, ...look }: KidLook): Px => kid(pal, { line, ...look, over: (p) => { lips(p, 8, pal); over?.(p); } });
/** The two round glasses of a grandmother, over a face at (x, y). */
const glasses = (p: Px, x: number, y: number): void => { for (const X of [x + 2, x + 6]) p.set(X, y, BUTTER[0]); p.set(x + 4, y, BUTTER[0]); };

/** Somebody sitting, seen from the front: 15 wide, 18 high, feet on row 16. */
function seated(pal: Who, head: keyof typeof HEADS, face: keyof typeof FACES, more?: (p: Px) => void): Px {
  const p = new Px(15, 18).sprite(HEADS[head], pal, 3, 1)
    .sprite(FACES[face], pal, 3, 6).sprite(['..jwtwj..', '.jjjtjjJ.', 'jjjjjjjJJ', 'jsppppPsJ', '.pppppPP.', '.pp...PP.', '.bb...bb.'], pal, 3, 10)
    .outline(line);
  lips(p, 9, pal); more?.(p);
  return p;
}
/** Somebody sitting on a stool, looking to the left (or the right): 19 wide, 18 high; an arm goes from the shoulder over `arm`. */
function beside(pal: Who, head: keyof typeof HEADS, arm: [number, number][], flip = false): Px {
  const p = new Px(19, 18).sprite(HEADS[head], pal, 6, 1)
    .sprite(['.eeeeeee.', '.ssssssee', '.skskssee', '..cssse..'], pal, 6, 6)
    .sprite(['..jjjjJ..', '.jjjjjjJ.', '.jjjjjjJ.', '.jjjjjjJ.', 'ppppppPP.', 'pp.......', 'bb.......'], pal, 6, 10);
  arm.forEach(([x, y], i) => p.set(8 + x, 12 + y, i === arm.length - 1 ? pal.s : pal.J));
  p.outline(line);
  return flip ? flipped(p) : p;
}

/* -------------------------------------------------------- the carnations */
const HEAD = ['...h.h.h...', '.hhphphphh.', 'hpppppppPph', 'hppQhhhQpph', '.pQhppphQp.', 'hpphpQphpph', '.ppQhphQpp.', '.QpppQpppQ.', '..QQpppQQ..', '....ggg....', '....gGg....'];
const SMALL = ['.hh.hh.', 'hpphpph', 'hpQhQph', '.pphpp.', '.QppQp.', '..QQQ..'];
type Tone = [Q: string, p: string, P: string, h: string];
const TONES: Tone[] = [
  [PINK[0], PINK[1], PINK[2], PINK[3]], [PINK[1], PINK[2], PINK[3], PINK[4]], [PINK[2], PINK[3], PINK[4], WHITE],
  [BUTTER[1], BUTTER[2], BUTTER[3], WHITE], [PINK[3], PINK[4], WHITE, WHITE],
];
const toned = ([Q, p, P, h]: Tone): Pal => ({ Q, p, P, h, g: LEAF[1], G: LEAF[0] });
/** A flower's own line is only a little deeper than its petals, or a bunch of them turns into scales. */
const petal = (rows: Rows, t: Tone, flip = false): Px => new Px(rows[0].length + 2, rows.length + 2).sprite(rows, toned(t), 1, 1, { flip })
  .outline((c) => (LEAF.includes(c) ? line(c) : t[0] === PINK[0] ? '#B4566B' : t[0] === BUTTER[1] ? '#CDA763' : t[0] === PINK[1] ? '#CB6C7E' : t[0] === PINK[2] ? '#DB8794' : '#E39AA4'));

const VASE = [
  '.nnnnnnnnn.', '..mnnnnnM..', '..mnnnnnM..', '.mnnnnnnmM.', 'mnnwnnnnnmM', 'mnwwnnnnnmM', 'mnwnnnnnnmM', 'mnnnnnnnnmM', 'bbbbbbbbbbB', 'bpbpbbpbpbB', 'bpppbbpppbB', 'bbpbbbbpbbB', 'bbbbbbbbbbB', '.mnnnnnnmM.', '.mmnnnnmmM.', '..mmmmmMM..',
];
/** Where things are on and around the breakfast table, counted from its middle. */
const TABLE = { a: -47, b: 27, y: top - 12 }, BUCKET = -46, JUG = -20, TIN = -6, VASE_X = 3, MUM = 31;
const TIN_H = 8, RIM: [number, number] = [VASE_X + 1, TABLE.y - 16];

/** The big window, the table and all that stands on it. */
function breakfast(px: Px, near: Px, parts: Part[], r: Dice, cx: number): void {
  const tt = TABLE.y, wx = cx - 21, wy = top - 75, ww = 55, wh = 47;
  // a garden with the sun just over the hedge
  const nz = noise2(Math.floor(r() * 1e6) + 3), sun = wx + 9 + Math.floor(r() * 8);
  for (let y = 0; y < wh; y++) for (let x = 0; x < ww; x++) {
    const X = wx + x, d = Math.hypot(X - sun, (y - 13) * 1.05), far = 24 + (nz(x / 7, 1) - 0.5) * 9, bed = 35 + (nz(x / 5, 7) - 0.5) * 7;
    px.set(X, wy + y, y > bed
      ? ((x * 3 + y * 5) % 11 < 2 ? '#F3B9BE' : (x + y * 2) % 5 < 2 ? '#A8CFA0' : '#BADBAF')
      : y > far ? ((x + y) % 4 ? '#D3E8C9' : '#C4DFBA') : d < 5 ? WHITE : d < 8 ? '#FFF3C4' : d < 12 ? '#FBF5DB' : y < 16 ? '#DDF0F5' : '#EAF6F4');
  }
  px.hline(wx - 2, wy - 2, ww + 4, WHITE)
    .hline(wx - 2, wy - 1, ww + 4, CHINA[2]).rect(wx - 2, wy, 2, wh, WHITE).rect(wx + ww, wy, 2, wh, WHITE).rect(wx - 4, wy + wh, ww + 8, 2, WHITE)
    .hline(wx - 4, wy + wh + 2, ww + 8, CHINA[1]);
  for (const x of [18, 36]) px.rect(wx + x, wy, 2, wh, WHITE).vline(wx + x + 1, wy, wh, CHINA[2]);
  px.rect(wx, wy + 17, ww, 2, WHITE).hline(wx, wy + 18, ww, CHINA[2]);
  // gauze on a rail, tied back, stirring
  px.hline(wx - 12, wy - 6, ww + 24, BUTTER[1]).hline(wx - 12, wy - 5, ww + 24, BUTTER[0]).rect(wx - 14, wy - 7, 2, 4, BUTTER[1]).rect(wx + ww + 12, wy - 7, 2, 4, BUTTER[1]);
  for (const side of [-1, 1]) {
    const c = new Px(17, 53), tie = 32;
    for (let y = 0; y < 52; y++) {
      const wide = y < tie ? 13 - Math.round(7 * (y / tie) ** 2) : 6 + Math.round((y - tie) * 0.22);
      for (let x = 0; x < wide; x++) { const k = (x * 2 + (y >> 4)) % 7; c.set(x + 1, y, y === tie || y === tie + 1 ? MINT[1] : k < 2 ? PINK[2] : k < 4 ? PINK[3] : PINK[4]); }
    }
    c.outline((q) => (q === MINT[1] ? MINT[0] : PINK[2]));
    parts.push({ type: 'sway', px: side < 0 ? c : flipped(c), x: side < 0 ? wx - 11 : wx + ww - 6, y: wy - 4, amp: 1, dur: T(3.6 + r()), delay: T(-r() * 3) });
  }
  for (let i = 0; i < 9; i++) { const x = wx - 9 + i * 8; px.sprite(['aaaaaaaa', 'abaabaab', 'aabaabaa', '.abaaba.', '..aaaa..'], { a: PINK[3], b: PINK[2] }, x, wy - 5); } // a gathered top
  px.hline(wx - 9, wy - 5, 72, PINK[2]);

  // the table in its checked cloth
  for (const x of [cx - 43, cx + 21]) px.rect(x, tt + 2, 3, 11, BIRCH[2]).vline(x, tt + 2, 11, BIRCH[3]).vline(x + 2, tt + 2, 11, BIRCH[1]);
  px.hline(cx - 40, top - 3, 61, BIRCH[2]).hline(cx - 40, top - 2, 61, BIRCH[1]);
  px.rect(cx + TABLE.a, tt, TABLE.b - TABLE.a + 1, 2, BIRCH[3]).hline(cx + TABLE.a, tt, TABLE.b - TABLE.a + 1, BIRCH[4]).hline(cx + TABLE.a, tt + 1, TABLE.b - TABLE.a + 1, BIRCH[2]);
  for (let x = TABLE.a + 1; x < TABLE.b; x++) {
    const k = (x - TABLE.a - 1) % 8, h = k === 0 || k === 7 ? 4 : k === 1 || k === 6 ? 5 : 6;
    for (let y = 0; y < h; y++) { const a = ((x + 60) >> 1) % 2, b = (y >> 1) % 2; px.set(cx + x, tt + 1 + y, y === h - 1 ? WHITE : a && b ? PINK[2] : a || b ? PINK[3] : PINK[4]); }
  }
  // the pail the flowers came in, and a cake tin to climb on
  const s = shuffled(r, TONES);
  [[0, 1], [6, 0], [3, 3], [-2, 4]].forEach(([x, y], i) => lay(near, petal(SMALL, s[i]), cx + BUCKET - 2 + x, tt - 15 + y));
  put(near, ['mmmmmmmmm', 'mnnnnnmmM', 'mnwnnnnmM', '.nwnnnmM.', '.nnnnnmM.', '.mnnnnmM.', '..nnnmM..'], { m: MINT[1], n: MINT[2], w: MINT[4], M: MINT[0] }, cx + BUCKET, tt - 7);
  px.rect(cx + TIN, tt - TIN_H, 8, TIN_H, BUTTER[2])
    .hline(cx + TIN, tt - TIN_H, 8, BUTTER[3]).hline(cx + TIN, tt - TIN_H + 2, 8, BUTTER[0])
    .vline(cx + TIN + 7, tt - TIN_H + 1, TIN_H - 1, BUTTER[1]).vline(cx + TIN, tt - TIN_H + 3, TIN_H - 3, BUTTER[3]);
  px.sprite(['p.p', 'ppp', '.p.'], { p: PINK[1] }, cx + TIN + 2, tt - 4);

  // the vase, and more than it can hold
  const mx = cx + VASE_X + 5, my = tt - 27, deck = new Px(px.w, px.h);
  for (const [dx, dy, tx, ty] of [
    [-3, 9, -19, -1], [3, 9, 20, -2], [-2, 9, -14, -11], [2, 9, 15, -12], [0, 9, 1, -17], [-3, 10, -20, 8], [3, 10, 21, 7], [-1, 9, -8, -15],
    [1, 9, 10, -15],
  ]) {
    deck.line(mx + dx, my + dy, mx + tx, my + ty, LEAF[0]);
    for (let i = 3; i < 9; i++) {
      const X = mx + dx + ((tx - dx) * (i + 1)) / 9, Y = my + dy + ((ty - dy) * (i + 1)) / 9;
      deck.set(X + (i % 2 ? 1 : -1), Y - 1, LEAF[1]).set(X + (i % 2 ? 2 : -2), Y - 2, LEAF[2]);
    }
  }
  for (let i = 0; i < 16; i++) {
    const a = r() * Math.PI * 2, d = 17 + r() * 5;
    deck.sprite(['.w.', 'wbw', '.w.'], { w: WHITE, b: BUTTER[2] }, Math.round(mx + Math.cos(a) * d) - 1, Math.round(my - 1 + Math.sin(a) * d * 0.7) - 1);
  } // baby's breath
  deck.outline(line); lay(near, deck, 0, 0);
  lay(near, framed(VASE, { m: MINT[1], n: MINT[2], w: MINT[4], M: MINT[0], b: BUTTER[3], B: BUTTER[1], p: PINK[1] }), cx + VASE_X - 1, tt - 17);
  const heads = [[-13, -7], [13, -7], [-5, -13], [6, -13], [0, -8], [-17, 1], [17, 1], [-8, -3], [9, -3], [0, 0], [-12, 6], [12, 6], [-4, 5], [5, 6]];
  let last = -1;
  heads.forEach(([dx, dy], i) => {
    let t = Math.floor(r() * 5); if (t === last) t = (t + 1) % 5; last = t;
    const p = petal(HEAD.slice(0, 9), TONES[t], r() < 0.5), x = mx + dx - 6 + Math.floor(r() * 3) - 1, y = my + dy - 5 + Math.floor(r() * 3) - 1;
    if (i < 9) lay(near, p, x, y); else parts.push({ type: 'sway', px: p, x, y, amp: 1, dur: T(3.4 + r() * 1.6), delay: T(-r() * 4) });
  });

  // her chair
  const c = cx + MUM;
  px.rect(c + 10, top - 25, 2, 26, BIRCH[2])
    .vline(c + 10, top - 25, 26, BIRCH[3]).vline(c + 11, top - 24, 25, BIRCH[1]).rect(c, top - 8, 10, 2, BIRCH[2]).hline(c, top - 8, 10, BIRCH[3])
    .rect(c + 1, top - 6, 2, 7, BIRCH[2]).vline(c + 2, top - 6, 7, BIRCH[1]).hline(c + 3, top - 3, 7, BIRCH[1]).hline(c + 9, top - 25, 4, BIRCH[3]);
  px.hline(c, top - 9, 10, MINT[2]);
}

/* ----------------------------------------------------- one more carnation */
/** The flower and what becomes of it: 37 by 32, held at (18, 26). */
const BLOOM = { w: 37, h: 32, x: 18, y: 26 };
const CAKE = ['....r....', '...rwr...', '...ppp...', '..wwwwb..', '.pwwwwpp.', '.wwbbwww.', 'ppwwwwwpp', 'wwwwbbwww', '.bwwwwwb.', '...ggg...'];
/** Icing as blue as no flower is: it has to be told from the others at a glance. */
const ICING = ['#5E9CBD', '#8FC3DD', '#BFE0EE', '#EFF9FC'], CAKE_PAL: Pal = { r: PINK[0], p: ICING[1], w: ICING[2], b: ICING[3], g: LEAF[1] };
const FRESH = toned([PINK[0], PINK[1], PINK[2], PINK[4]]);
/** Rows pushed aside, more the further they are from the hand. */
const leaning = (p: Px, k: number): Px => {
  const o = new Px(p.w, p.h);
  for (let y = 0; y < p.h; y++) for (let x = 0; x < p.w; x++) o.set(x + Math.round((BLOOM.y - y) * k), y, p.get(x, y));
  return o;
};
/** Turned `n` quarters about the hand. */
const spun = (p: Px, n: number): Px => {
  const o = new Px(p.w, p.h);
  for (let y = 0; y < p.h; y++) for (let x = 0; x < p.w; x++) {
    const c = p.get(x, y);
    if (!c) continue;
    let dx = x - BLOOM.x, dy = y - 18;
    for (let k = 0; k < n; k++) [dx, dy] = [-dy, dx];
    o.set(BLOOM.x + dx, 18 + dy, c);
  }
  return o;
};
function blooms(): Record<string, Px> {
  const { x, y, w, h } = BLOOM, blank = () => new Px(w, h);
  const stem = (p: Px, up: number) => p.vline(x, y - up, up + 5, LEAF[0])
    .vline(x + 1, y - up, up + 4, LEAF[1]).sprite(['ll...', '.ll..', '..ll.'], { l: LEAF[1] }, x - 4, y - 4)
    .sprite(['..ll', '.ll.', 'll..'], { l: LEAF[0] }, x + 2, y - 6);
  const whole = () => stem(blank().sprite(HEAD, FRESH, x - 5, y - 18).outline(line), 7);
  const bare = (rows: Rows) => stem(blank().sprite(rows, FRESH, x - 2, y - 11).outline(line), 7);
  const iced = (rows: number) => stem(blank().sprite(CAKE.slice(-rows), CAKE_PAL, x - 4, y - 6 - rows).outline(line), 6);
  const petals = (list: [number, number][]) => {
    const p = blank();
    list.forEach(([dx, dy], i) => p.sprite([['ab', 'ba'], ['a.', 'ab'], ['ab'], ['.a', 'ab']][i % 4], { a: PINK[1 + (i % 2)], b: PINK[2 + (i % 2)] }, x + dx, y - 12 + dy));
    return p;
  };
  /** In the vase, on a stem that bends the further the longer it stands there. */
  const vased = (bend: number) => { // degrees, all along it
    const p = blank(); let X = x, Y = y + 1;
    const path: [number, number][] = []; for (let i = 0; i < 15; i++) {
      path.push([X, Y]);
      const a = ((-98 - bend * (i / 14) ** 0.8) * Math.PI) / 180;
      X += Math.cos(a) * 0.95;
      Y += Math.sin(a) * 0.95;
    }
    const down = bend > 90;
    p.sprite(down ? [...CAKE.slice(0, 9)].reverse() : CAKE.slice(0, 9), CAKE_PAL, Math.round(X) - 4 - (bend > 40 && !down ? 2 : 0), Math.round(Y) - (down ? 1 : 7));
    p.outline(line);
    path.forEach(([X, Y], i) => { if (i < 12) p.set(X, Y, LEAF[0]).set(X + (bend > 60 && i > 6 ? 0 : 1), Y + (bend > 60 && i > 6 ? -1 : 0), LEAF[1]); });
    return p;
  };
  return {
    none: blank(), up: whole(), left: leaning(whole(), -0.34), right: leaning(whole(), 0.34), over: leaning(whole(), 0.75), fly0: spun(whole(), 1), fly1: spun(whole(), 2),
    burst0: petals([
      [0, 0], [3, -2], [-3, -1], [1, 3], [-2, 3], [4, 1], [-1, -4], [2, -4],
    ]), burst1: petals([
      [-7, -4], [6, -6], [-10, 1], [9, 0], [-3, -9], [3, -10], [-6, 5], [6, 6], [0, -2], [12, -3],
    ]), burst2: petals([
      [-10, 1], [8, -1], [-13, 7], [12, 6], [-4, -3], [5, -4], [-7, 11], [8, 11], [0, 5], [15, 2],
    ]), burst3: petals([[-12, 11], [10, 9], [-5, 7], [6, 6], [13, 14], [1, 13]]),
    bare: bare(['p.p..', '.Qp.p', '.ggg.', '..g..']), sorry: bare(['.....', '.Q...', '.ggg.', '..g..']), ice0: iced(4), ice1: iced(6), ice2: iced(8), ice: iced(10), iceLeft: leaning(iced(10), -0.3), iceRight: leaning(iced(10), 0.3),
    in0: vased(-15), in1: vased(35), in2: vased(80), in3: vased(125), in4: vased(150),
  };
}

/** The jug, a cupcake, the icing bag on the tin, the milk and where it goes: 38 by 31, the top of the table is row 14. */
const SPILL = { w: 38, h: 31, x: -34, y: 14 }; // the column it starts at, from the middle of the stage
const JUG_ROWS = ['.mmmm..', '.mwwmmm', '.mmmm.m', 'mwmmm.m', 'mwmmmmm', 'mmmmmM.', 'mmmmMM.', '.MMMM..'], JUG_PAL: Pal = { m: CHINA[2], w: WHITE, M: CHINA[1] };
function spills(): Record<string, Px> {
  const { w, h, y: tt } = SPILL, j = JUG - SPILL.x, out: Record<string, Px> = {};
  const base = (bag: boolean) => {
    const p = new Px(w, h);
    put(p, ['...r...', '..www..', '.wwbbw.', 'wwwwwww', '.pPpPp.', '.pPpPp.', '..PpP..'], { r: PINK[0], w: BUTTER[4], b: BUTTER[2], p: PINK[1], P: PINK[3] }, j + 7, tt - 7);
    if (bag) put(p, ['.pp.....', 'wwwpp...', 'wwwwwpbb', '.wwpp...'], { p: PINK[2], w: ICING[2], b: BUTTER[0] }, TIN - SPILL.x, tt - TIN_H - 4);
    return p;
  };
  const jug = (n: 0 | 1 | 2) => (p: Px): Px => { // upright, tipping, on its side with its mouth to the left
    if (n === 0) put(p, JUG_ROWS, JUG_PAL, j - 1, tt - 8);
    else if (n === 1) put(p, ['...mm...', '.mwwmm..', 'mmwwmmm.', '.mmmmm.m', '..mmMM.m', '...MMmm.'], JUG_PAL, j - 2, tt - 7);
    else put(p, ['....mmm..', '....m..m.', '.mwwmmmm.', 'cMwmmmmmm', 'cMmmmmmMM', '.mMMMMMM.'], { ...JUG_PAL, c: CHINA[0] }, j - 3, tt - 6);
    return p;
  };
  const milk = (a: number, b: number, run: number, drop: number) => (p: Px): Px => { // from column a to b on the table, `run` down the cloth
    const q = new Px(w, h);
    for (let x = a; x <= b; x++) q.set(x, tt, WHITE).set(x, tt - 1, x > a + 1 && x < b ? WHITE : null);
    if (run) q.vline(a + 1, tt + 1, run, WHITE).vline(a + 4, tt + 1, Math.min(run, 2), WHITE).vline(a + 5, tt + 1, Math.min(run, 3), WHITE);
    if (drop) q.rect(a + 1, tt + run + drop, 1, 2, WHITE);
    q.outline(MILK); lay(p, q, 0, 0);
    return jug(2)(p);
  };
  for (const [k, draw] of Object.entries({
    set: jug(0), tip: jug(1), pour0: milk(10, 12, 0, 0), pour1: milk(6, 12, 3, 0), drip0: milk(4, 12, 6, 1), drip1: milk(4, 12, 6, 3),
    low0: milk(4, 9, 4, 2), low1: milk(4, 8, 4, 0), empty: jug(2),
  })) { out[k] = draw(base(false)); out[`${k}+`] = draw(base(true)); }
  return out;
}

const CAT: Pal = { c: COAT[2], C: COAT[1], d: COAT[0], w: WHITE, k: INK, p: PINK[2], P: PINK[3] };
const CATS: Record<string, Rows> = {
  nap: [
    '...............', '...............', '...............', '...............', '...............', '..c...c........', '..ccccc..cccc..',
    '..cdcdccccCcCcc', '..wpwcccCccCcCc', '.ccccccccccccCc', '.CCccwwcccccCC.',
  ],
  ears: [
    '...............', '...............', '...............', '..c...c........', '..cc.cc........', '..ccccc..cccc..', '..kwckw.ccCcCcc',
    '..cwpwcccCccCcc', '..ccccccccccCCc', '.cccccccccccCCc', '.CCccwwcccccCC.',
  ],
  gape: [
    '....c..........', '.wcccc..c......', 'wkccccc........', 'ppwcccc........', 'wPccCcc........', '.wwcccccc......', '..wwccccCc.....',
    '..wwcccccCc..c.', '..wwcccccCc..cc', '..wwccccccCc.cC', '..wwwccwwcccCC.',
  ],
  gulp: [
    '....c..........', '.wcccc..c......', 'wcccccc........', 'pwddccc........', 'wwccCcc........', '.wwcccccc......', '..wwccccCc.....',
    '..wwcccccCc..c.', '..wwcccccCc.cc.', '..wwccccccCccC.', '..wwwccwwcccCC.',
  ],
  lick: [
    '...............', '..c...c........', '..cc.cc........', '..ccccc........', '..ddcdd........', '..wwpww........', '..wPPwccc......',
    '..wwcccccCc..c.', '..wwcccccCc..cc', '..wwccccccCc.cC', '..wwwccwwcccCC.',
  ],
};

/** Mum, looking to the left, down to where she sits: 28 by 24; the front of her is column 13. */
const MOTHER = { w: 28, h: 24, x: 13 };
function mothers(kin: Who): Record<string, Px> {
  const pal: Pal = { ...kin, o: PINK[0], m: MINT[1], n: MINT[3], u: '#B9626F' };
  const draw = (eyes: string, mouth: string, arm: [number, number][], more?: (p: Px) => void, low = 0) => {
    const p = new Px(MOTHER.w, MOTHER.h), x = MOTHER.x, y = 3 + low;
    p.sprite(['....eeeee..', '..eeeeeeee.', '.eeeeeeeeoo', '.essssseeoo', eyes, '.esssssseee', mouth, '...sss.ee..'], pal, x - 1, y - 1);
    p.sprite(['..jwwjjee.', '.jjwjjjje.', '.jjwjjjjJ.', '.jjjjjjjJ.', '.tttttttJ.', '.jjjjjjjJ.', 'jjjjjjjjJ.'], pal, x - 1, 10);
    arm.forEach(([dx, dy], i) => p.set(x + 1 - dx, 12 - dy, i > arm.length / 2 - 1 ? pal.s : pal.j));
    p.outline(line); more?.(p);
    return p;
  };
  const open = '.esksksseee', shut = '.esususseee', smile = '..csssceee.', wide = '..cuusceee.', X = MOTHER.x;
  const cup = (dx: number, dy: number) => (p: Px) => { put(p, ['mnnm', 'mnnm', '.mm.'], pal, X - dx, 12 - dy); };
  const rest: [number, number][] = [[1, -1], [2, -2], [3, -2]], near: [number, number][] = [[1, 0], [2, 1], [2, 2]];
  return {
    cup: draw(open, smile, rest, cup(6, 0)), sip: draw(shut, smile, near, cup(4, 5)), look: draw(open, smile, rest),
    glad: draw(open, wide, [[1, 1], [2, 2], [2, 3], [1, 4]]), pat0: draw(shut, smile, [
      [1, 0], [2, 1], [3, 2], [4, 2], [5, 3], [6, 3], [7, 3], [8, 2], [9, 1],
    ]), pat1: draw(shut, smile, [[1, 0], [2, 0], [3, 1], [4, 1], [5, 1], [6, 1], [7, 0], [8, -1], [9, -2]], undefined, 1),
    laugh0: draw(shut, wide, [[1, 1], [2, 2], [2, 3]]), laugh1: draw(shut, wide, [[1, 1], [2, 2], [2, 3]], undefined, 1),
  };
}

/** The little one behind the table, as much of him as is over the edge: 17 by 20. */
function snackers(pal: Who): Record<string, Px> {
  const draw = (rise: number, look: 'smile' | 'laugh' | 'up', more?: (p: Px) => void) => {
    const p = child(pal, { head: 'bare', body: 'tee', face: look, over: more }), o = new Px(17, 24); // he stands on something
    for (let y = 0; y < rise; y++) for (let x = 0; x < p.w; x++) o.set(x + 2, o.h - rise + y, p.get(x, Math.min(y, 11)));
    return o;
  };
  const M = 6, full = 18, stick = (p: Px) => { p.vline(M + 3, 5, 3, LEAF[0]).set(M + 2, 8, LEAF[0]).set(M + 4, 4, LEAF[1]); };
  return {
    none: new Px(17, 24), brow: draw(9, 'up'), eyes: draw(13, 'smile'), up: draw(full, 'up'), gape: draw(full + 1, 'up', (p) => p.rect(M - 1, 7, 3, 2, '#A9505E').set(M, 8, PINK[1])),
    chew0: draw(full, 'smile', (p) => {
      stick(p);
      p.hline(M - 1, 8, 2, ICING[1]).set(M - 3, 8, PINK[1]).set(M + 3, 8, PINK[1]);
    }), chew1: draw(full - 1, 'smile', (p) => {
      stick(p);
      p.rect(M - 1, 8, 3, 1, '#B9626F').set(M - 3, 8, PINK[1]).set(M + 3, 8, PINK[1]);
    }), away: draw(11, 'smile', (p) => p.vline(M + 3, 5, 3, LEAF[0]).set(M + 4, 4, LEAF[1])),
  };
}

/** Turned a quarter `n` times about the middle of its body. */
const turned = (p: Px, n: number): Px => {
  const o = new Px(p.w, p.h), cy = p.h - 5;
  for (let y = 0; y < p.h; y++) for (let x = 0; x < p.w; x++) {
    const c = p.get(x, y);
    if (!c) continue;
    let dx = x - MID, dy = y - cy;
    for (let k = 0; k < n; k++) [dx, dy] = [-dy, dx];
    o.set(MID + dx, cy + dy + (n === 2 ? 1 : 0), c);
  }
  return o;
};
const HEART = ['a.a', 'aaa', '.a.'];
/**
 * One more carnation. Clawd pulls it from the pail; it is bigger than Clawd and sees to it that the milk jug is not seen.
 * Head over heels, and the petals are off. It thinks, takes an icing bag and puts a flower of cream and sugar on the stem,
 * climbs on the cake tin and has it in the vase. Mum pats it, and it goes pink. Behind its back the stem gives under all
 * that sugar, straight into a small mouth. So another one has to be fetched, which is how the round began.
 */
function bring(cx: number, r: Dice): Part[] {
  const kin = kinOf(r), tt = TABLE.y;
  const kissed = (p: Px, hearts = 0): Px => {
    const y = p.get(MID, 14) ? 14 : 16;
    for (const x of [MID - 4, MID - 3, MID + 3, MID + 4]) p.set(x, y + 3, '#F7A9A4');
    if (hearts) p.sprite(HEART, { a: PINK[1] }, hearts > 1 ? 1 : 2, hearts > 1 ? 4 : 8);
    if (hearts > 1) p.sprite(HEART, { a: PINK[2] }, 5, 9);
    return p;
  };
  /** The bag over its head, its tip where the end of the stem is. */
  const icing = (q: number): Px => {
    const p = pose({ look: 1, legs: q ? 'folded' : 'a', left: 'over', right: 'fore' });
    return p.sprite(q
      ? ['.ppp......', 'pwwwpp....', 'pwwwwwppb.', 'pwwwpp..bb', '.ppp......']
      : ['..ppp.....', '.pwwwpp...', '.pwwwwwpb.', '.pwwwpp.bb', '..ppp.....'], { p: PINK[2], w: ICING[2], b: BUTTER[0] }, 7, q ? 8 : 7);
  };
  const s = script({
    still: {}, blink: { shut: true }, left: { look: -1 }, right: { look: 1 }, low: { legs: 'folded' }, cheer: { left: 'out', right: 'out' }, high: { legs: 'air', left: 'out', right: 'out' },
    tug0: { look: -1, left: 'up' }, tug1: { look: -1, left: 'up', legs: 'folded' }, sat: { legs: 'folded', left: 'out', right: 'up' }, up: { right: 'up' }, upLow: { right: 'up', legs: 'folded' },
    cr0: { look: 1, legs: 'a', right: 'up', left: 'out' }, cr1: { look: 1, legs: 'b', right: 'up', left: 'out' }, cl0: { look: -1, legs: 'a', right: 'up', left: 'out' }, cl1: { look: -1, legs: 'b', right: 'up', left: 'out' },
    t0: turned(pose({ left: 'out', right: 'out', legs: 'air' }), 1), t1: turned(pose({ left: 'out', right: 'out', legs: 'air' }), 2), t2: turned(pose({ left: 'out', right: 'out', legs: 'air' }), 3), t3: { left: 'out', right: 'out', legs: 'air' },
    flat0: turned(pose({ shut: true, legs: 'a' }), 2), flat1: turned(pose({ shut: true, legs: 'b' }), 2), dizzy0: { shut: true, over: ['a...a', '..a..', '.....'] }, dizzy1: { shut: true, over: ['..a..', 'a...a', '.....'] },
    gulp: { right: 'up', look: 1, over: BANG }, peek: { right: 'up', look: 1 }, sigh: { right: 'up', shut: true },
    star0: {
      right: 'up', over: ['.....', '.....', '..a..', '.....', '.....'],
    }, star1: { right: 'up', over: ['.....', '..a..', '.aaa.', '..a..', '.....'] }, star2: { right: 'up', over: ['a.a.a', '.aaa.', 'aaaaa', '.aaa.', 'a.a.a'] },
    pipe0: icing(0), pipe1: icing(1), reach: { look: 1, right: 'out' }, reachHigh: { look: 1, right: 'out', legs: 'air' }, r0: { look: 1, legs: 'a' }, r1: { look: 1, legs: 'b' }, l0: { look: -1, legs: 'a' }, l1: { look: -1, legs: 'b' },
    pat0: kissed(pose({ shut: true })), pat1: kissed(pose({ shut: true, legs: 'folded' })), pink0: kissed(pose({ shut: true }), 1), pink1: kissed(pose({ shut: true, legs: 'folded' }), 2), bang: { look: -1, over: BANG }, shrug: { shut: true, left: 'out', right: 'out' }, push: { look: -1, left: 'fore' }, salute: { right: 'over' },
  });
  type Name = Parameters<typeof s.put>[0];
  const hair = (p: Who): Who => ({ ...p, e: p.s === SKINS[3] || p.s === SKINS[2] ? '#54444A' : '#86655A' });
  /** One of these drawings after another: only those that are shown get on the sheet. */
  const reel = (draw: Record<string, Px>) => {
    const used: string[] = [], beats: Beat[] = [];
    return {
      put(k: string, x: number, y: number, at: number) { if (!used.includes(k)) used.push(k); beats.push([at, x, y, used.indexOf(k)]); },
      part: (dur: number) => act(used.map((k) => draw[k]), inOrder(beats), dur),
    };
  };
  const flower = reel(blooms()), jug = reel(spills()), cat = reel(Object.fromEntries(Object.entries(CATS).map(([k, rows]) => [k, framed(rows, CAT)])));
  const mum = reel(mothers(hair(kin([PINK[2], PINK[1], MINT[1], BUTTER[2], BUTTER[1]], { w: WHITE })))), little = reel(snackers(hair(kin([MINT[1], MINT[0], WHITE, PINK[1], PINK[0]]))));
  let bag = '+';
  const bloom = (k: string, x: number, y: number, at = s.now()) => flower.put(k, x - BLOOM.x, y - BLOOM.y, at);
  const spill = (k: string, at = s.now()) => jug.put(k + bag, cx + SPILL.x, tt - SPILL.y, at);
  const feels = (k: string, at = s.now()) => mum.put(k, cx + MUM - MOTHER.x, top - 9 - MOTHER.h + 1, at);
  const peeps = (k: string, at = s.now()) => little.put(k, cx - 21, tt - 24, at);
  const puss = (k: string, at = s.now()) => cat.put(k, cx - 31, top - 11, at);

  let X = cx - 31, Y = tt, load = '';
  /** It is drawing `n` for `ms`, and what it carries is where its hand is. */
  const at = (n: Name, ms: number, up = 0, how = load) => { if (how) bloom(how, X + 6, Y - 7 - up); s.put(n, ms, X, Y - up); };
  const on = (x: number) => (climbs && x >= cx + TIN - 1 && x <= cx + TIN + 8 ? tt - TIN_H : tt);
  let climbs = false;
  const walk = (goal: number, ms: number, [a, b]: [Name, Name], sway?: [string, string, string, string]) => {
    for (let i = 0; X !== goal; i++) {
      const d = Math.sign(goal - X), next = on(X + d);
      if (next < Y) {
        at(load ? 'upLow' : 'low', 100);
        while (Y - 3 > next) { Y -= 3; at(load ? 'up' : 'cheer', 50); }
        Y = next;
        X += d;
        at(load ? 'up' : 'cheer', 70);
        at(load ? 'upLow' : 'low', 90);
        continue;
      }
      X += d; while (Y + 3 < next) { Y += 3; at('cheer', 50); }
      Y = next; at((i >> 1) % 2 ? b : a, ms, 0, sway ? sway[(i >> 1) % 4] : load);
    }
  };
  const RIGHT: [Name, Name] = ['cr0', 'cr1'], LEFT: [Name, Name] = ['cl0', 'cl1'], REEL: [string, string, string, string] = ['up', 'right', 'up', 'left'];

  // ---- out of the pail
  bloom('none', X, Y); spill('set'); feels('cup'); peeps('none'); puss('nap');
  at('still', 420); at('blink', 130); at('left', 380);
  const pail: [number, number] = [cx + BUCKET + 4, tt - 6];
  for (const [n, ms, k] of [['tug0', 240, 0], ['tug1', 200, 0], ['tug0', 160, 1], ['tug1', 260, 1], ['tug0', 120, 3]] as const) { bloom('up', pail[0], pail[1] - k); at(n, ms); }
  bloom('left', pail[0] + 6, pail[1] - 9); at('cheer', 90, 2); load = 'left'; at('sat', 160); load = 'right'; at('sat', 130); load = 'up'; at('sat', 260); at('up', 420);
  // ---- off with it, and it cannot see a thing
  feels('sip');
  walk(cx - 27, 150, RIGHT, REEL); at('up', 200, 0, 'left'); walk(cx - 32, 105, LEFT, ['left', 'left', 'up', 'left']); at('up', 220, 0, 'right'); feels('cup'); walk(cx - 24, 120, RIGHT, ['right', 'over', 'right', 'up']);
  // ---- the jug
  load = ''; spill('tip'); const trip = s.now();
  for (const [n, up, how] of [
    ['t3', 2, 'right'], ['t0', 4, 'over'], ['t0', 6, 'over'], ['t1', 8, 'fly0'], ['t1', 9, 'fly0'], ['t1', 10, 'fly0'], ['t2', 10, 'fly1'],
    ['t2', 10, 'fly1'], ['t3', 9, 'fly1'], ['t3', 8, 'fly1'], ['t0', 6, 'burst0'], ['t0', 4, 'burst0'], ['t1', 2, 'burst1'],
  ] as const) {
    X++; bloom(how, how.startsWith('b') ? cx - 4 : X + 7, how.startsWith('b') ? tt - 5 : tt - 9 - up); at(n, 52, up);
  }
  spill('pour0', trip + 130); spill('pour1', trip + 420); puss('ears', trip + 300);
  bloom('burst1', cx - 4, tt - 5); at('flat0', 110, 1); at('flat1', 130); bloom('burst2', cx - 4, tt - 4); at('flat0', 170); bloom('burst3', cx - 4, tt - 3); at('flat1', 200); bloom('none', X, Y); at('flat0', 200); at('flat1', 260);
  for (let i = 0; i < 9; i++) { spill(i % 2 ? 'drip1' : 'drip0', trip + 760 + i * 420); puss(i % 2 ? 'gulp' : 'gape', trip + 900 + i * 420); }
  spill('low0', trip + 4540);
  puss('gape', trip + 4680); puss('gulp', trip + 5100); puss('gape', trip + 5600); puss('gulp', trip + 6050); puss('gape', trip + 6700); puss('lick', trip + 7900); puss('ears', trip + 9400); puss('nap', trip + 12600);
  at('t2', 90); at('low', 170); for (let i = 0; i < 4; i++) at(i % 2 ? 'dizzy0' : 'dizzy1', 160);
  // ---- oh
  load = 'bare'; at('up', 460); at('gulp', 850); load = 'sorry'; at('peek', 520); feels('sip'); at('sigh', 420);
  for (const n of ['star0', 'star1', 'star2', 'star1', 'star0', 'star1', 'star2'] as const) at(n, n === 'star2' ? 300 : 170); // and then
  load = ''; bloom('sorry', X + 6, Y - 10); at('high', 90, 2); at('high', 130, 3); at('high', 90, 2);
  // ---- cream and sugar
  bag = ''; spill('low1'); spill('empty', s.now() + 700);
  const grow = ['sorry', 'ice0', 'ice0', 'ice1', 'ice1', 'ice2', 'ice2', 'ice'];
  grow.forEach((k, i) => { bloom(k, X + 8, Y - (i % 2 ? 3 : 4)); at(i % 2 ? 'pipe1' : 'pipe0', i ? 230 : 380); });
  feels('cup'); load = 'ice'; at('up', 340); load = 'iceLeft'; at('up', 240); load = 'iceRight'; at('up', 240); load = 'ice'; at('up', 520);
  // ---- up on the tin and in with it
  climbs = true; walk(cx + TIN + 4, 130, RIGHT, ['ice', 'iceRight', 'ice', 'iceLeft']);
  load = ''; const rim: [number, number] = [cx + RIM[0], RIM[1]];
  bloom('ice', X + 8, Y - 9); at('reach', 320); at('low', 130); bloom('ice', X + 8, Y - 12); at('reachHigh', 90, 2); bloom('in0', ...rim); at('reachHigh', 140, 3); at('reachHigh', 90, 2); at('low', 130);
  feels('glad'); at('cheer', 420); at('low', 110); at('high', 90, 2); at('high', 130, 3); at('high', 90, 2); at('low', 120); at('right', 240);
  climbs = false; walk(cx + 22, 72, ['r0', 'r1']);
  // ---- mum
  at('still', 260); feels('look'); at('right', 300); bloom('in1', ...rim);
  for (let i = 0; i < 3; i++) { feels('pat0'); at('pat0', 260); feels('pat1'); at('pat1', 240); }
  const meanwhile = s.now();
  bloom('in2', rim[0], rim[1], meanwhile + 200); peeps('brow', meanwhile + 100); peeps('eyes', meanwhile + 420); peeps('up', meanwhile + 1050); bloom('in3', rim[0], rim[1], meanwhile + 1000); bloom('in4', rim[0], rim[1], meanwhile + 1500); peeps('gape', meanwhile + 1650);
  bloom('none', rim[0], rim[1], meanwhile + 2050); for (let i = 0; i < 9; i++) peeps(i % 2 ? 'chew1' : 'chew0', meanwhile + 2050 + i * 220);
  for (let i = 0; i < 7; i++) { feels(i % 2 ? 'pat1' : 'pat0'); at(i % 2 ? 'pink1' : 'pink0', 320); }
  feels('look'); at('pat0', 300);
  // ---- and gone again
  at('left', 260); feels('laugh0'); at('bang', 700); peeps('away'); feels('laugh1'); at('bang', 200); peeps('none'); feels('laugh0'); at('shrug', 380); feels('laugh1'); at('shrug', 300); feels('laugh0'); at('salute', 420); feels('look');
  walk(cx + JUG + 8, 58, ['l0', 'l1']);
  at('push', 150); spill('tip'); at('push', 130); bag = '+'; spill('set'); at('push', 200); feels('cup');
  walk(cx - 31, 62, ['l0', 'l1']);
  at('low', 260); at('still', 300);

  const crab = s.part(), { dur } = crab;
  return [...[little, cat, mum, jug, flower].map((q) => q.part(dur)), crab];
}
/* ------------------------------------------------------------- the rooms */
/** The layers a room is drawn on: what hangs on the wall, thread and crayon (they get no line), what is in front of that, what is nearest. */
interface Room { back: Px; thread: Px; mid: Px; front: Px; parts: Part[]; late: Part[]; r: Dice }
const NOTE = [['.aa.', '.a.a', '.a..', 'aa..', 'aa..'], ['.aaaa', '.a..a', '.a..a', 'aa.aa', 'aa.aa']], LOVE = ['a.a', 'aaa', '.a.'];
const FURNITURE = [[MINT[0], MINT[1], MINT[2], MINT[3]], [BUTTER[0], BUTTER[1], BUTTER[2], BUTTER[3]], [PINK[0], PINK[2], PINK[3], PINK[4]]];
/** Small things that rise and are gone: hearts, notes, steam. */
const rises = (to: Part[], r: Dice, px: Px[], x: number, y: number, rise: number, drift: number, dur: number): void => px.forEach((p, i) => to.push({
  type: 'puff', px: p, x, y, rise, drift: drift + (i % 2) * 3, dur, delay: T(-(i / px.length) * dur - r()), at: T((i + 0.5) / px.length),
}));
const wisp = (c: string): Px[] => [one(['.a', 'a.', '.a', 'a.'], { a: c }), one(['a.', '.a', '.a', 'a.'], { a: c }), one(['.a.', 'a..', '.a.', '..a'], { a: c })];

/** Three generations on a sofa with the photographs of all the others, 60 wide. */
function sofa({ back, mid, front, parts, r }: Room, x0: number, look: number): void {
  const [, c, l, L] = FURNITURE[look % 3], kin = kinOf(r);
  // on the wall behind them, those who were mothers before
  [[8, 0, 0], [24, -5, 1], [41, 1, 2]].forEach(([dx, dy, i]) => {
    const x = x0 + dx, y = top - 57 + dy, w = 11, h = 14, dress = [PINK[2], MINT[2], '#C9AFC0'][(i + look) % 3], hair = [GREY, '#A08A84', '#8F7A74'][i];
    back.vline(x + 5, y - 3, 3, BIRCH[1])
      .rect(x, y, w, h, i === 1 ? BUTTER[1] : BIRCH[2]).rect(x + 1, y + 1, w - 2, h - 2, BUTTER[4]).ellipse(x + 5.5, y + 6, 3.4, 3.4, hair)
      .rect(x + 4, y + 5, 3, 3, SKINS[1]).rect(x + 2, y + 9, 7, 4, dress).hline(x + 4, y + 9, 3, WHITE);
    if (i === 0) back.rect(x + 4, y + 1, 3, 2, hair); if (i === 2) back.vline(x + 2, y + 5, 4, hair).vline(x + 8, y + 5, 4, hair);
  });
  // the sofa: a round back, arms, feet
  mid.ellipse(x0 + 29.5, top - 17, 25, 9, c).rect(x0 + 5, top - 18, 49, 16, c).ellipse(x0 + 29.5, top - 17.5, 23.5, 7.6, l);
  mid.rect(x0 + 6, top - 17, 47, 9, l); for (let x = 10; x < 50; x += 7) for (let y = 0; y < 3; y++) mid.set(x0 + x + (y % 2) * 3, top - 21 + y * 3, c);
  mid.rect(x0 + 7, top - 8, 45, 4, L).hline(x0 + 7, top - 5, 45, l).rect(x0 + 7, top - 4, 45, 3, c);
  for (const x of [x0 + 1, x0 + 50]) mid.rect(x, top - 14, 8, 13, l).ellipse(x + 4, top - 13.5, 4, 3, L).vline(x + 7, top - 11, 10, c).hline(x, top - 1, 8, c);
  for (const x of [x0 + 4, x0 + 53]) mid.rect(x, top, 2, 1, BIRCH[0]);
  const gran = { ...kin([PINK[2], PINK[1], WHITE, '#A893A3', '#93808F'], OLD) }, mum = kin(pick(r, OUTFITS.slice(1, 4))), girl = kin(pick(r, [OUTFITS[0], OUTFITS[2], OUTFITS[5]]));
  const three = [
    seated(gran, 'bun', 'smile', (p) => glasses(p, 3, 8)), seated(mum, 'bare', 'up'),
    child(girl, { head: pick(r, ['tails', 'buns', 'bare'] as const), body: 'dress', face: 'laugh', left: 'hold' }),
  ];
  const order = pick(r, [[0, 1, 2], [2, 0, 1], [0, 2, 1]]);
  order.forEach((k, i) => {
    const p = three[k], x = x0 + 9 + i * 13;
    if (k === 2) parts.push({
      type: 'bob', px: p, x: x + 1, y: top - 19, dur: T(1.6 + r() * 0.6),
    }); else if (k === 0) parts.push({ type: 'sway', px: p, x, y: top - 21, amp: 1, dur: 3.2 }); else lay(front, p, x, top - 21);
  });
  // the album over their knees, a photograph that has slipped out of it
  const a = new Px(21, 9).sprite([
    '..wwwwwwwwwwwwwww..', '.wabwcdwwwwefwghww.', '.wbbwddwwwweewhhww.', 'wwwwwwwwwwwwwwwwwww', 'wcewwbawwwwgcwdfwww', 'wccwwbbwwwwggwddwww',
    'ppppppppPpppppppppp',
  ], { w: BUTTER[4], a: PINK[1], b: PINK[3], c: MINT[1], d: MINT[3], e: '#C9AFC0', f: '#8FA3B4', g: BUTTER[1], h: BUTTER[2], p: PINK[1], P: PINK[0] }, 1, 1)
    .outline(line);
  parts.push({ type: 'sway', px: a, x: x0 + 18, y: top - 10, amp: 0, dur: 4 });
  mid.sprite(['wwww', 'wabw', 'wbbw', 'wwww'], { w: WHITE, a: PINK[1], b: MINT[2] }, x0 + 46, top - 2);
}

/** Away from home and on a call, 48 wide: grandmother holds the telephone too close again. */
function call({ back, thread, mid, front, parts, late, r }: Room, x0: number, flip: boolean): void {
  const kin = kinOf(r), X = (x: number, wd = 1) => (flip ? x0 + 47 - x - wd : x0 + x);
  // the desk of a small room
  mid.rect(X(17, 30), top - 13, 30, 2, BIRCH[3])
    .hline(X(17, 30), top - 11, 30, BIRCH[1]).rect(X(35, 11), top - 10, 11, 11, BIRCH[3]).rect(X(36, 9), top - 9, 9, 4, BIRCH[2])
    .rect(X(36, 9), top - 4, 9, 4, BIRCH[2]).rect(X(40, 2), top - 7, 2, 1, BUTTER[1]).rect(X(40, 2), top - 2, 2, 1, BUTTER[1])
    .rect(X(19, 2), top - 10, 2, 11, BIRCH[2]);
  // the screen, and who is on it
  const sx = X(21, 24), sy = top - 33, gran = kin([PINK[2], PINK[1], WHITE, PINK[1], PINK[0]], OLD);
  mid.rect(sx, sy, 24, 18, WHITE).rect(sx, sy + 17, 24, 1, CHINA[1]).rect(sx + 10, sy + 18, 4, 2, CHINA[1]).rect(sx + 6, sy + 19, 12, 1, CHINA[0]);
  const shot = (n: number): Px => {
    const p = new Px(20, 14); for (let y = 0; y < 14; y++) for (let x = 0; x < 20; x++) p.set(x, y, x > 13 && y > 2 && y < 9 ? '#DDF0F5' : (x >> 1) % 2 ? '#F7E3C0' : '#FBEBCD');
    if (n < 2) {
      const q = grown(gran, { head: 'bun', body: 'jacket', face: n ? 'laugh' : 'smile', right: n ? 'wave' : 'up' });
      glasses(q, 3, 8);
      for (let y = 0; y < 12; y++) for (let x = 0; x < 15; x++) p.set(x + 2, y + 2, q.get(x, y));
    }
    else { // one eye, a great deal of forehead
      p.rect(0, 0, 20, 14, gran.s)
        .rect(0, 0, 20, 4, GREY).rect(0, 0, 3, 7, GREY).hline(3, 4, 9, GREY); for (const x of [4, 13]) p.disc(x + 1.5, 9, 3.6, BUTTER[1])
          .disc(x + 1.5, 9, 2.6, WHITE).rect(x + (n > 2 ? 1 : 0), 8, 2, 2, INK); p.hline(9, 9, 2, BUTTER[1]).set(1, 13, gran.c).set(18, 13, gran.c);
    }
    return p;
  };
  [0, 1, 0, 1, 0, 1, 2, 3, 2, 1].forEach((n, of) => parts.push({ type: 'frame', px: shot(n), x: sx + 2, y: sy + 2, of, n: 10, dur: 7 }));
  put(front, ['mmm.', 'mnmm', 'mnm.'], { m: PINK[1], n: PINK[3] }, X(42, 4), top - 16, flip);
  // the one who waves back
  const c = kin(pick(r, OUTFITS.slice(1, 4)));
  mid.rect(X(4, 10), top - 6, 10, 2, MINT[1]).hline(X(4, 10), top - 6, 10, MINT[2]).rect(X(8, 2), top - 4, 2, 4, BIRCH[1]).rect(X(5, 8), top, 8, 1, BIRCH[1]);
  const p = beside(c, pick(r, ['bare', 'bun', 'cap'] as const), [[-1, -1], [-2, -2], [-3, -3], [-3, -4], [-4, -5]], !flip);
  parts.push({ type: 'bob', px: p, x: X(-1, 19), y: top - 20, dur: 1.4 });
  rises(late, r, [one(LOVE, { a: PINK[1] }), one(LOVE, { a: PINK[2] })], X(20, 3), top - 36, 16, flip ? 4 : -4, 5);
  // his own wall: a string of small lights and pictures from home
  const wy = top - 52; for (let i = 0; i <= 40; i++) {
    const y = wy + Math.round(4 * Math.sin((i / 40) * Math.PI));
    thread.set(x0 + 4 + i, y, BIRCH[1]);
    if (i % 8 === 4) parts.push({ type: 'blink', px: one(['aa', 'aa', '.b'], { a: BUTTER[2], b: BUTTER[1] }), x: x0 + 4 + i, y: y + 1, dur: T(1.8 + r()), delay: T(-r() * 2) });
  }
  [[4, 9, MINT[2], PINK[1]], [13, 12, PINK[3], MINT[0]]].forEach(([dx, dy, a, b], i) => {
    if (i === 0 || !flip) back.rect(X(+dx, 7), wy + +dy, 7, 8, WHITE).rect(X(+dx, 7) + 1, wy + +dy + 1, 5, 5, a as string).rect(X(+dx, 7) + 2, wy + +dy + 3, 2, 3, b as string);
  });
}

/** The cake: nobody has said anything about the angle, 56 wide. */
function bake({ thread, mid, front, parts, late, r }: Room, x0: number, look: number): void {
  const kin = kinOf(r), [, c, l, L] = FURNITURE[look % 2], cx = x0 + 28;
  mid.rect(x0 + 9, top - 13, 39, 2, WHITE).hline(x0 + 9, top - 11, 39, CHINA[1]).rect(x0 + 11, top - 10, 35, 10, l).hline(x0 + 11, top, 35, c);
  for (const x of [13, 24, 35]) mid.rect(x0 + x, top - 9, 9, 8, L).rect(x0 + x + 1, top - 8, 7, 6, l).set(x0 + x + 4, top - 6, BUTTER[0]);
  const cake = new Px(24, 30), tier = (x: number, y: number, w: number, h: number, sugar: string, drip: string) => {
    cake.rect(x, y, w, h, BUTTER[2]).rect(x, y, w, 3, sugar).hline(x, y + h - 2, w, drip);
    for (let i = 0; i < w; i += 3) cake.set(x + i, y + 3, sugar).set(x + i, y + 4, i % 2 ? sugar : null);
  };
  tier(2, 21, 19, 7, PINK[2], PINK[1]); tier(6, 14, 14, 7, WHITE, MINT[1]); tier(11, 8, 9, 6, PINK[3], PINK[1]);
  cake.sprite(['..a..', '.aba.', '.aaa.', '..g..'], { a: PINK[0], b: PINK[2], g: LEAF[1] }, 14, 4); for (const [x, y] of [[4, 25], [10, 25], [16, 25], [9, 18], [15, 18]]) cake.sprite(['p.p', 'ppp', '.p.'], { p: y > 20 ? WHITE : PINK[1] }, x, y - 1);
  parts.push({ type: 'sway', px: cake.outline(line), x: cx - 8, y: top - 41, amp: 1, dur: 2.8 });
  mid.rect(cx - 10, top - 14, 26, 1, CHINA[1]);
  // a bowl, eggs, a bag of flour that has fallen over
  put(front, ['mmmmmmm', 'mnnnnnm', '.mnnnm.', '..mmm..'], { m: PINK[1], n: PINK[3] }, x0 + 11, top - 17); mid.line(x0 + 15, top - 18, x0 + 19, top - 23, BIRCH[1]);
  put(front, ['.ww.', 'wwww', 'wwww'], { w: BUTTER[4] }, x0 + 44, top - 16);
  const cook = kin([MINT[1], MINT[0], WHITE, PINK[1], PINK[0]]),
    white = { ...kin(OUTFITS[3]), e: '#E9E4DC', s: '#FBF1E4', c: PINK[3], j: '#E3EBEE', J: '#CFDBE0', p: '#D9E2E4', P: '#C6D2D6' };
  lay(front, child(cook, {
    head: pick(r, ['buns', 'tails', 'bare'] as const), body: 'tee', face: 'up', right: 'up', beside: 3,
    extra: (p) => p.vline(12, 1, 4, BIRCH[1]).rect(11, 0, 3, 2, PINK[2]),
  }), x0 - 1, top - 18); mid.rect(x0 + 1, top - 4, 10, 5, BIRCH[3]).hline(x0 + 1, top - 4, 10, BIRCH[4]).vline(x0 + 5, top - 3, 4, BIRCH[2]);
  parts.push({ type: 'hop', px: child(white, { head: 'bare', body: 'jacket', face: 'laugh', left: 'wave', right: 'wave' }), x: x0 + 45, y: top - 13, dur: 2.4 });
  for (let i = 0; i < 26; i++) { const a = r() * 2 - 1, X = Math.round(cx + 18 + a * 20); thread.hline(X, top + 1 + Math.floor(r() * 5), 1 + Math.floor(r() * 4), WHITE); }
  for (let i = 0; i < 4; i++) {
    const p = new Px(7, 6);
    p.disc(3.5, 3, 2.6, '#FFFFFFD8').set(5, 1, '#DCE6E4');
    late.push({ type: 'puff', px: p, x: x0 + 42 + i * 3, y: top - 16, rise: 13 + i * 3, drift: -8 + i * 5, dur: T(3.4 + i * 0.5), delay: T(-i * 1.1), at: 0.2 + i * 0.2 });
  }
}

const PANCAKE = [
  ['..aaaaa..', '.abbbbba.', '..ccccc..'], ['....a....', '...ab....', '..abb....', '.abb.....', '.cb......'], ['.bbbbbbb.', '.accccca.'],
  ['....a....', '....ba...', '....bba..', '.....bba.', '......bc.'],
];
/** Father at the stove, 54 wide; the first dozen are for practice. */
function pancakes({ back, mid, front, parts, late, r }: Room, x0: number, look: number): void {
  const kin = kinOf(r), [, c, l, L] = FURNITURE[(look + 1) % 2], s0 = x0 + 25;
  mid.rect(s0, top - 14, 20, 14, l)
    .hline(s0, top - 14, 20, L).hline(s0, top - 13, 20, WHITE).vline(s0 + 19, top - 12, 12, c).rect(s0 + 3, top - 8, 13, 6, c)
    .rect(s0 + 4, top - 7, 11, 4, BUTTER[3]).rect(s0 + 2, top, 3, 1, BIRCH[1]).rect(s0 + 15, top, 3, 1, BIRCH[1])
    .hline(s0 + 4, top - 10, 11, WHITE);
  for (let i = 0; i < 4; i++) mid.set(s0 + 3 + i * 4, top - 12, PINK[1]);
  back.rect(x0 + 18, top - 41, 32, 2, BIRCH[3])
    .hline(x0 + 18, top - 40, 32, BIRCH[1]).rect(x0 + 21, top - 39, 2, 3, BIRCH[2]).rect(x0 + 45, top - 39, 2, 3, BIRCH[2]); // a shelf of plates, ladles under it
  [
    [20, WHITE, PINK[2]], [28, MINT[3], MINT[1]], [36, WHITE, BUTTER[1]],
  ].forEach(([dx, a, b]) => back.disc(x0 + +dx + 3, top - 45, 3.6, b as string).disc(x0 + +dx + 3, top - 45, 2.4, a as string));
  back.rect(x0 + 44, top - 47, 4, 6, PINK[1]).hline(x0 + 44, top - 45, 4, WHITE).hline(x0 + 44, top - 48, 4, BIRCH[2]);
  for (const [dx, c] of [[27, PINK[1]], [32, BUTTER[1]], [38, MINT[1]]] as const) back.vline(x0 + dx, top - 39, 6, BIRCH[1]).rect(x0 + dx - 1, top - 33, 3, 3, c);
  mid.rect(s0 + 11, top - 19, 8, 5, MINT[1])
    .hline(s0 + 11, top - 19, 8, MINT[2]).hline(s0 + 13, top - 21, 4, MINT[0]).set(s0 + 14, top - 22, BUTTER[0]).set(s0 + 19, top - 18, MINT[1])
    .set(s0 + 20, top - 19, MINT[1]); // a kettle
  const dad = kin([WHITE, CHINA[1], PINK[1], '#8FA3B4', '#778B9C'], { n: MINT[3], t: MINT[1], j: '#9DB9CC', J: '#7F9FB5' });
  const p = grown(dad, {
    head: 'bare', body: 'apron', face: 'up', left: 'hip', right: 'fore', beside: 8,
    extra: (q) => q.hline(14, 11, 3, BIRCH[1]).hline(16, 12, 6, '#8E969C').hline(16, 11, 1, '#8E969C').hline(21, 11, 1, '#8E969C'),
  });
  lay(front, p, x0 + 6, top - 16);
  const air = [[0, 0], [1, 10], [3, 17], [0, 21], [1, 21], [2, 17], [3, 10], [0, 0]]; // over and over
  air.forEach(([n, up], of) => {
    const q = new Px(11, 7);
    q.sprite(PANCAKE[n], { a: TOAST[2], b: BUTTER[1], c: TOAST[1] }, 1, 1).outline(line);
    parts.push({ type: 'frame', px: q, x: x0 + 20, y: top - 9 - up, of, n: 8, dur: 1.6 });
  });
  back.sprite(['..aaaaaaa.', '.abbbbbbba', 'abb.....bb', 'ab......ab', 'a........a'], { a: TOAST[2], b: BUTTER[1] }, x0 + 15, top - 43); // one of them never came down
  // the pile of those that did not turn out, and the one who counts them
  mid.rect(x0 + 45, top - 5, 11, 1, WHITE)
    .rect(x0 + 47, top - 4, 7, 5, BIRCH[2]).vline(x0 + 50, top - 4, 5, BIRCH[1]); for (let i = 0; i < 5; i++) mid.hline(x0 + 46 + (i % 2), top - 6 - i, 8, [TOAST[0], TOAST[1]][i % 2]);
  rises(late, r, wisp('#B9B2B4'), x0 + 49, top - 15, 15, 3, 4.2);
  const hat = child(kin(pick(r, OUTFITS)), {
    head: 'bare', body: 'tee', face: 'smile', left: 'hold', right: 'hold',
    over: (q) => q.sprite(['.aaaaaaa.', 'abbbbbbba', 'a.aaaa..a'], { a: TOAST[2], b: BUTTER[1] }, 2, 1),
  });
  parts.push({ type: 'bob', px: hat, x: x0 - 4, y: top - 13, dur: 2 });
}

/** Two who dance to the gramophone, 54 wide. */
function dance({ mid, parts, late, r }: Room, x0: number, look: number): void {
  const kin = kinOf(r), [, c, l, L] = FURNITURE[look % 2], f = x0 + 2;
  mid.rect(f, top - 13, 22, 12, l)
    .hline(f, top - 13, 22, L).rect(f + 2, top - 10, 8, 8, L).rect(f + 12, top - 10, 8, 8, L).vline(f + 21, top - 12, 11, c)
    .rect(f + 1, top - 1, 2, 2, BIRCH[1]).rect(f + 19, top - 1, 2, 2, BIRCH[1]);
  for (let i = 0; i < 4; i++) mid.vline(f + 3 + i * 2, top - 9, 6, [PINK[2], MINT[1], BUTTER[1], '#C9AFC0'][i]); // records
  mid.rect(f + 3, top - 18, 14, 5, BIRCH[2]).hline(f + 3, top - 18, 14, BIRCH[3]).hline(f + 4, top - 19, 12, '#7C757D').hline(f + 8, top - 19, 3, PINK[1]);
  const horn = new Px(24, 22).sprite([
    '......pppp..........', '....pppPPPpp........', '...ppPPPhhPPpp......', '..pPPhhhhhhPPpp.....', '..pPhhhQQhhhPpp.....', '.ppPhhQqqQhhPPp.....',
    '.pPPhhQqqQQhhPp.....', '.ppPhhhQQQQhPPp.....', '..pPPhhhhQQhPp......', '..ppPPhhhhQPPp......', '...ppPPPPPpQp.......', '.....ppppp..bb......',
    '.............bb.....', '.............bb.....', '............bb......',
  ], { p: PINK[1], P: PINK[2], h: PINK[4], Q: PINK[2], q: PINK[0], b: BUTTER[1] }, 1, 1)
    .outline(line);
  parts.push({ type: 'sway', px: horn, x: f - 1, y: top - 35, amp: 1, dur: 1.4 });
  rises(late, r, [one(NOTE[0], { a: MINT[0] }), one(NOTE[1], { a: PINK[1] }), one(NOTE[0], { a: BUTTER[0] })], f + 9, top - 38, 20, -7, 6);
  const gran = kin(OUTFITS[0], OLD), other = kin(pick(r, [OUTFITS[1], OUTFITS[3], OUTFITS[2]])), y = 16;
  const pair = new Px(33, 20), a = grown(gran, { head: 'bun', body: 'dress', face: 'laugh', right: 'out', left: 'hip' }),
    b = grown(other, { head: pick(r, ['bare', 'bun', 'cap'] as const), body: pick(r, ['tee', 'dress'] as const), left: 'out', right: 'up' });
  glasses(a, 3, 8); lay(pair, a, 1, 1); lay(pair, b, 14, 1);
  parts.push({ type: 'pace', px: pair, x: x0 + 24, y: top - y - 1, dur: 3 });
}

/** The sewing corner, 46 wide: a dress for a birthday, and somebody inside the cloth. */
function sewing({ back, mid, front, parts, r }: Room, x0: number): void {
  const kin = kinOf(r);
  mid.rect(x0 + 13, top - 13, 21, 2, BIRCH[3])
    .hline(x0 + 13, top - 11, 21, BIRCH[1]).line(x0 + 15, top - 10, x0 + 18, top, MINT[0]).line(x0 + 31, top - 10, x0 + 28, top, MINT[0])
    .hline(x0 + 17, top - 4, 13, MINT[0]);
  put(front, [
    '..mmmmmmmmm.', '.mnnnnnnnnmm', 'bmnwnnnpnnmm', 'bbmmmmmmmnm.', 'b..i....mnm.', '...i....mnm.', '.mmmmmmmmmm.', '.nnnnnnnnnn.',
  ], { m: MINT[1], n: MINT[2], w: MINT[4], p: PINK[1], b: BUTTER[1], i: '#8E969C' }, x0 + 17, top - 21);
  const cloth = new Px(12, 15); for (let y = 0; y < 13; y++) for (let x = 0; x < 9; x++) cloth.set(x + 1, y + 1, (x + y) % 5 === 0 ? WHITE : x % 4 === 3 ? PINK[2] : PINK[3]);
  parts.push({ type: 'bob', px: cloth.outline(line), x: x0 + 11, y: top - 14, dur: 0.8 });
  lay(front, beside(kin(OUTFITS[1]), 'bun', [[-1, 0], [-2, 0], [-3, -1]]), x0 + 30, top - 20);
  mid.rect(x0 + 33, top - 6, 10, 2, PINK[1]).rect(x0 + 34, top - 4, 2, 5, BIRCH[1]).rect(x0 + 40, top - 4, 2, 5, BIRCH[1]);
  // the dress on its stand
  put(front, [
    '...bb...', '...ii...', '..pppp..', '.ppPPpp.', '.pPPPPp.', '..pPPp..', '..mmmm..', '.pPPPPp.', 'pPPhPPPp', 'pPhPPPPp', 'pPPPPhPPp', 'pPPhPPPPp',
    'pPPPPPPhp', 'wwwwwwwww',
  ], { b: BIRCH[1], i: BIRCH[3], p: PINK[1], P: PINK[2], h: PINK[4], m: MINT[1], w: WHITE }, x0 + 2, top - 24); mid.vline(x0 + 6, top - 9, 9, BIRCH[1]).hline(x0 + 3, top, 7, BIRCH[1]);
  // a kitten and a ball of wool
  const wool = new Px(8, 8).disc(4, 4, 3, PINK[1]).line(2, 3, 5, 5, PINK[3]).line(3, 2, 6, 4, PINK[2]).outline(line);
  parts.push({ type: 'pace', px: wool, x: x0 + 20, y: top - 6, dur: 2.2 });
  back.rect(x0 + 18, top - 44, 18, 1, BIRCH[2]); [PINK[1], MINT[1], BUTTER[1], '#C9AFC0', MINT[2], PINK[3]].forEach((c, i) => back.rect(x0 + 18 + i * 3, top - 48, 2, 4, c)
    .hline(x0 + 18 + i * 3, top - 48, 2, BIRCH[3])); // reels on a shelf
}

const SOCK = ['aaa..', 'bbb..', 'bbb..', 'bbbb.', 'bbbbb', '.bbbb'], SUIT = ['a.bb.a', 'bbbbbb', 'bbbbbb', '.bbbb.', '.bcbb.', '.bbbb.', '.b..b.'],
  BIB = ['a..a', 'bbbb', 'bcbb', 'bbbb', '.bb.'];
/** Washing day: a line of socks no longer than a thumb, 46 wide. */
function washing({ thread, mid, parts, r }: Room, x0: number): void {
  const y0 = top - 40, kin = kinOf(r);
  for (const x of [x0 + 1, x0 + 43]) mid.rect(x, y0 - 2, 2, 43, BIRCH[2]).vline(x, y0 - 2, 43, BIRCH[3]).hline(x - 2, top, 6, BIRCH[1]).set(x, y0 - 3, PINK[1]);
  const sag = (i: number) => Math.round(4 * Math.sin((i / 41) * Math.PI)); for (let i = 0; i <= 41; i++) thread.set(x0 + 2 + i, y0 + sag(i), BIRCH[1]);
  const TINT = shuffled(r, [[PINK[1], PINK[3]], [MINT[0], MINT[2]], [BUTTER[1], BUTTER[3]], ['#8FA9BD', '#C3D5E1'], [WHITE, PINK[2]], [PINK[0], WHITE], [MINT[1], WHITE]]);
  shuffled(r, [SOCK, SOCK, SUIT, SOCK, SOCK, BIB])
    .forEach((rows, i) => {
      const x = 3 + i * 6 + (i > 2 ? 2 : 0), p = framed(rows, { a: TINT[i][0], b: TINT[i][1], c: PINK[1] }, i % 2 === 1);
      p.set(3, 0, BIRCH[1]);
      parts.push({ type: 'sway', px: p, x: x0 + x, y: y0 + sag(x + 2) + 1, amp: 1, dur: T(2 + r() * 1.6), delay: T(-r() * 3) });
    });
  // the basket, and the last thing out of it
  const p = new Px(24, 17), baby = kin([MINT[2], MINT[1], WHITE, MINT[2], MINT[1]]);
  p.sprite(['...ss..', '.sssss.', '.sksks.', '.csssc.', '..sss..', '.jjjjJ.', 'sjjjjJs'], { ...baby, a: baby.e }, 8, 1).set(12, 0, baby.e).set(11, 1, baby.e); p.outline(line);
  put(p, [
    'aaaaaaaaaaaaaaaaaa', 'bcbcbcbcbcbcbcbcbc', 'cbcbcbcbcbcbcbcbcb', 'bcbcbcbcbcbcbcbcbc', 'cbcbcbcbcbcbcbcbcb', '.cbcbcbcbcbcbcbcb.',
    '.aaaaaaaaaaaaaaaa.',
  ], { a: BIRCH[1], b: BIRCH[2], c: BIRCH[3] }, 3, 9); p.rect(3, 8, 5, 2, PINK[3]).rect(16, 8, 4, 2, MINT[2]).hline(5, 7, 3, WHITE);
  parts.push({ type: 'bob', px: p, x: x0 + 10, y: top - 15, dur: 1.8 });
}

/** A door, how tall everybody was, and how tall somebody would like to be: 48 wide. */
function door({ back, mid, front, parts, r }: Room, x0: number, flip: boolean): void {
  const kin = kinOf(r), X = (x: number, wd = 1) => (flip ? x0 + 47 - x - wd : x0 + x), h = 52;
  back.rect(X(0, 24), top - h, 24, h + 1, WHITE)
    .rect(X(3, 18), top - h + 3, 18, h - 2, BUTTER[3]).rect(X(3, 18), top - 10, 18, 11, BUTTER[2]).vline(X(3, 1), top - h + 3, h - 2, CHINA[1])
    .hline(X(0, 24), top - h, 24, CHINA[2]);
  back.rect(X(8, 8), top - 34, 8, 10, WHITE).rect(X(9, 6), top - 33, 6, 8, MINT[2]).disc(X(12), top - 29, 1.8, PINK[1]); // the passage: a picture, a rug
  back.rect(X(5, 14), top - 1, 14, 2, PINK[2]).hline(X(5, 14), top - 1, 14, PINK[3]);
  mid.rect(X(3, 6), top - h + 3, 6, h - 3, MINT[2])
    .vline(X(8, 1), top - h + 3, h - 3, MINT[1]).rect(X(4, 3), top - h + 7, 3, 15, MINT[3]).rect(X(4, 3), top - 25, 3, 19, MINT[3])
    .set(X(7), top - 21, BUTTER[0]).set(X(7), top - 20, BUTTER[1]); // ajar
  for (let i = 0; i < 9; i++) back.hline(X(21 + (i % 2), 3 - (i % 2)), top - 9 - i * 3 - (i > 4 ? 1 : 0), 3 - (i % 2), i % 2 ? MINT[0] : PINK[0]); // every birthday has its line
  const mark = kin(pick(r, OUTFITS)), tall = kin(pick(r, OUTFITS));
  const p = child(mark, { head: 'bare', body: 'tee', face: 'up', over: (q) => q.sprite(['aaaaaaaaa', 'bbbbbbbbb'], { a: PINK[1], b: WHITE }, 2, 2) }); // a book on his head
  parts.push({ type: 'bob', px: p, x: X(21, 13), y: top - 16, dur: 1.2 }); mid.rect(X(23, 9), top - 2, 9, 3, PINK[2])
    .hline(X(23, 9), top - 2, 9, PINK[3]).hline(X(23, 9), top - 1, 9, WHITE); // on a cushion; it does not count
  const m = grown(tall, { head: pick(r, ['bun', 'bare'] as const), body: 'skirt', face: 'smile', left: 'reach', right: 'hip' });
  lay(front, flip ? flipped(m) : m, X(33, 15), top - 16);
}

/** An artist and her mother as she sees her, 32 wide. */
function mural({ thread, mid, parts, r }: Room, x0: number): void {
  const kin = kinOf(r), a = PINK[1], b = MINT[0], d = BUTTER[0];
  const draw = [
    '....a.aa.aa........', '...aa.aaa.aa.......', '..a.aaaaaaa.a....d.', '..aa.......aa..d.d.', '..a..b...b..a...dd.', '..a.........a..dddd',
    '..a..b...b..a...dd.', '..aa..bbb..aa..d.d.', '....a.....a......d.', '.....aaaaa.........', 'b......b.....bb....', '.bb...bbb..bb......',
    '...bbbbbbbb........', '.....bbbbb.........', '.....bbbbbb........', '....bbbbbbb........', '....bbbbbbbb.......', '...bbbbbbbbb.......',
    '.....a..a..........', '.....a..a..........', '....aa..aa.........',
  ];
  thread.sprite(draw, { a, b, d }, x0 + 3, top - 31);
  const c = kin(pick(r, [OUTFITS[0], OUTFITS[2]])), p = child(c, {
    head: pick(r, ['tails', 'buns'] as const), body: 'dress', face: 'laugh', left: 'reach', beside: 0, extra: (q) => q.vline(0, 5, 3, a),
  });
  parts.push({ type: 'pace', px: p, x: x0 + 17, y: top - 13, dur: 2 });
  for (const [x, col] of [[3, PINK[1]], [8, MINT[0]], [27, BUTTER[0]]] as const) mid.rect(x0 + x, top, 4, 1, col).set(x0 + x + 4, top, WHITE);
}

const POTS = [[PINK[1], PINK[2], PINK[3]], [BUTTER[0], BUTTER[1], BUTTER[3]], [CHINA[0], WHITE, WHITE], [MINT[0], MINT[1], MINT[2]]];
/** A plant in a pot, 24 wide; four kinds. */
function plant({ mid, parts, r }: Room, x0: number, kind: number): void {
  const cx = x0 + 12, [P, p, q] = pick(r, POTS), leaf = new Px(34, 50), ox = 17, oy = 46;
  mid.rect(cx - 5, top - 9, 11, 3, p).hline(cx - 5, top - 9, 11, q).rect(cx - 4, top - 6, 9, 6, p).vline(cx - 4, top - 6, 6, q).vline(cx + 4, top - 6, 7, P).hline(cx - 3, top, 7, P);
  if (kind % 4 === 0) { // broad leaves with holes in them
    for (const [dx, dy, f] of [
      [-9, -12, 0], [2, -16, 1], [-6, -24, 0], [5, -27, 1], [-2, -33, 0],
    ] as const) {
      leaf.line(ox, oy - 1, ox + dx + 3, oy + dy + 5, LEAF[0]);
      leaf.sprite(['..aaaa..', '.aaabaa.', 'aababaaa', 'ababaaba', '.aaabaa.', '..aaaa..', '...aa...'], { a: LEAF[1], b: LEAF[2] }, ox + dx - 3, oy + dy, { flip: f === 1 });
    }
  } else if (kind % 4 === 1) for (const [i, up] of [[-14, 11], [14, 12], [-11, 20], [11, 21], [-5, 26], [6, 25], [0, 17]] as const) { // a fern: fronds that bend over
    for (let k = 0; k <= 24; k++) {
      const t = k / 24, X = Math.round(ox + i * t), Y = Math.round(oy - up * 1.18 * Math.sin(t * 2.25));
      leaf.set(X, Y, LEAF[0]);
      if (k > 4 && k % 3 === 0) leaf.set(X - 1, Y + 1, LEAF[1]).set(X + 1, Y + 1, LEAF[1]).set(X + (i < 0 ? -1 : 1), Y + 2, LEAF[2]).set(X, Y - 1, LEAF[2]);
    }
  } else if (kind % 4 === 2) for (const [i, long] of [22, 28, 18, 32, 25, 20].entries()) { // swords, edged in yellow
    const lean = (i - 2.5) * 0.16; for (let k = 0; k < long; k++) {
      const X = ox - 5 + i * 2 + Math.round(k * lean);
      leaf.set(X, oy - k, k % 5 < 2 ? LEAF[0] : LEAF[1]).set(X + 1, oy - k, k % 7 < 3 ? LEAF[1] : LEAF[2]);
      if (k < long - 3) leaf.set(X + (lean < 0 ? -1 : 2), oy - k, BUTTER[2]);
    }
  } else { // carnations, still growing
    for (const [dx, up, t] of [[-7, 13, 1], [0, 19, 0], [7, 14, 2], [-3, 9, 3], [4, 8, 1]] as const) {
      leaf.line(ox + (dx >> 2), oy, ox + dx, oy - up, LEAF[0]);
      const f = petal(SMALL, TONES[t]);
      lay(leaf, f, ox + dx - 4, oy - up - 6);
      leaf.set(ox + (dx >> 1) + 1, oy - (up >> 1), LEAF[1]).set(ox + (dx >> 1) + 2, oy - (up >> 1) - 1, LEAF[1]);
    }
  }
  const c = cut(leaf, cx - ox, top - 10 - oy, line) as Piece;
  parts.push({ type: 'sway', px: c.px, x: c.x, y: c.y + 1, amp: 1, dur: T(3.4 + r() * 1.6), delay: T(-r() * 4) });
}

/** A mother too, 24 wide. */
function kittens({ front, parts, r }: Room, x0: number): void {
  const p = new Px(25, 18), hue = pick(r, [[BUTTER[2], BUTTER[1], WHITE], [COAT[2], COAT[1], WHITE], [WHITE, CHINA[1], PINK[3]]]),
    pal = { c: hue[0], C: hue[1], w: hue[2], k: INK, p: PINK[1] };
  p.sprite(['..c...c..............', '..cc.cc....CcCc......', '..ccccc..CccCccCc....', '..ckckc.cccCccCccc...', '..cwpwccccccccccccc..', '.cccwccccccccccccccC.'], pal, 2, 2).outline(line);
  put(p, ['c.c', 'ccc', 'kck', 'ccc'], pal, 11, 6); put(p, ['c.c', 'ccc', 'kck', 'ccc'], { ...pal, c: hue[1] }, 17, 6);
  put(p, [
    'aaaaaaaaaaaaaaaaaaaaa', 'bcbcbcbcbcbcbcbcbcbcb', 'cbcbcbcbcbcbcbcbcbcbc', '.bcbcbcbcbcbcbcbcbcb.', '.cbcbcbcbcbcbcbcbcbc.',
    '..aaaaaaaaaaaaaaaaa..',
  ], { a: BIRCH[1], b: BIRCH[2], c: BIRCH[3] }, 2, 10);
  lay(front, p, x0, top - 15);
  parts.push({ type: 'hop', px: framed(['c.c..', 'ccc..', 'kckcc', '.cccc', '.c..c'], { ...pal, c: hue[1] }), x: x0 + 18, y: top - 5, dur: T(2.2 + r()), delay: T(-r() * 2) });
}

const DOG = [
  '...............aa...', '..............aaaAA.', 'a............aakaAAA', 'a............aaaaaAA', '.a..........naaaaA..', '..aaaaaaaaaaaaaa.ss.',
  '..aaaaaaaaaaaaawssss', '..aaaaaaaaaaaaww.ss.', '..aaaaaaaaaaaaw.....', '..aAAwwwwwAAaa......', '..aA.aA...aA.aA.....', '..aA.aA...aA.aA.....',
  '..ww.ww...ww.ww.....',
];
/** He has brought a slipper, 28 wide. Nobody asked for a slipper. */
function dog({ parts, r }: Room, x0: number, flip: boolean): void {
  const [a, A] = pick(r, [[BIRCH[3], BIRCH[1]], [BUTTER[2], BUTTER[0]], [WHITE, COAT[1]]]);
  parts.push({ type: 'pace', px: framed(DOG, { a, A, k: INK, n: INK, w: WHITE, s: PINK[1] }, flip), x: x0 + 2, y: top - 13, dur: T(2.4 + r()), delay: T(-r() * 2) });
}

/** Shelves of what a family keeps, 28 wide. */
function shelves({ front, mid, parts, r }: Room, x0: number): void {
  const h = 46, w = 26, y0 = top - h, tints = [PINK[1], PINK[2], MINT[1], MINT[2], BUTTER[1], BUTTER[2], '#9DB9CC', '#C9AFC0'];
  mid.rect(x0, y0, w, h + 1, BIRCH[3]).rect(x0 + 2, y0 + 2, w - 4, h - 3, BIRCH[4]).vline(x0 + w - 1, y0 + 1, h, BIRCH[2]);
  for (let s = 0; s < 3; s++) {
    const floor = y0 + 14 + s * 15; mid.rect(x0 + 1, floor, w - 2, 2, BIRCH[3]).hline(x0 + 1, floor + 1, w - 2, BIRCH[2]);
    let x = x0 + 3; const end = x0 + w - 4, gap = Math.floor(r() * 2);
    if (gap === 0) {
      mid.rect(x, floor - 8, 7, 8, WHITE).rect(x + 1, floor - 7, 5, 6, pick(r, [MINT[2], PINK[3], BUTTER[2]])).rect(x + 2, floor - 5, 1, 3, PINK[0]).rect(x + 4, floor - 4, 1, 2, MINT[0]);
      x += 9;
    }
    while (x < end - 1) {
      const bw = 1 + Math.floor(r() * 2), bh = 7 + Math.floor(r() * 5), c = pick(r, tints);
      mid.rect(x, floor - bh, bw + 1, bh, c).hline(x, floor - bh + 2, bw + 1, BUTTER[4]);
      x += bw + 1;
      if (r() < 0.14) x += 2;
    }
  }
  const vine = new Px(20, 24); for (const [i, long] of [9, 17, 12, 6].entries()) for (let k = 0; k < long; k++) vine.set(4 + i * 3 + (k >> 2) % 2, 5 + k, LEAF[1])
    .set(5 + i * 3 - (k % 2) * 2, 5 + k, k % 3 ? null : LEAF[2]); vine.rect(4, 0, 9, 5, PINK[2]).hline(4, 0, 9, PINK[3]);
  const c = cut(vine, x0 + 13, y0 - 5, line) as Piece; parts.push({ type: 'sway', px: c.px, x: c.x, y: c.y, amp: 1, dur: 4.4 });
  put(front, ['.bbb.', 'bwwwb', 'bwkwb', 'bwwkb', 'bwwwb', '.bbb.', '.b.b.'], { b: PINK[1], w: WHITE, k: INK }, x0 + 3, y0 - 7);
}

/** A chair that rocks, a mother and a very small child, 32 wide. */
function rocker({ parts, r }: Room, x0: number, flip: boolean): void {
  const kin = kinOf(r), p = new Px(32, 34), y = 31;
  p.line(5, 5, 9, 22, BIRCH[2]).line(6, 5, 10, 22, BIRCH[3]); for (let k = 0; k < 4; k++) p.set(5 + k, 8 + k * 4, BIRCH[1]); p.rect(9, 22, 15, 2, BIRCH[2])
    .hline(9, 22, 15, BIRCH[3]).line(11, 24, 10, 29, BIRCH[1]).line(21, 24, 22, 29, BIRCH[1]).hline(12, 17, 12, BIRCH[2])
    .vline(23, 17, 5, BIRCH[1]);
  for (let i = 0; i < 27; i++) p.set(3 + i, y - Math.round(((i - 13) / 13) ** 2 * 3), BIRCH[1]);
  p.outline(line);
  const m = kin(pick(r, [OUTFITS[0], OUTFITS[1], OUTFITS[5]])), q = grown(m, { head: pick(r, ['bun', 'bare'] as const), body: 'sit', face: 'smile', left: 'back', right: 'back' });
  lay(p, q, 6, 8);
  p.sprite(['.www....', 'wsssw...', 'wkskwmm.', 'wssswmmm', '.wwmmmmm', '...mmmm.'], { w: WHITE, s: m.s, k: INK, m: MINT[2] }, 12, 18)
    .hline(13, 24, 6, m.J).set(19, 24, m.s).set(20, 23, m.s);
  parts.push({ type: 'sway', px: flip ? flipped(p) : p, x: x0, y: top - 31, amp: 2, dur: 3.2, delay: T(-r() * 3) });
  rises(parts, r, [one(NOTE[0], { a: MINT[1] })], x0 + 18, top - 26, 13, 5, 5);
}

/** The refrigerator is where the best pictures hang, 24 wide. */
function fridge({ mid, front, r }: Room, x0: number, look: number): void {
  const [, c, l, L] = FURNITURE[look % 3], x = x0 + 1, y = top - 45;
  mid.rect(x, y + 2, 22, 43, l)
    .hline(x + 2, y, 18, l).hline(x + 1, y + 1, 20, L).vline(x, y + 3, 41, L).vline(x + 1, y + 3, 40, L).vline(x + 21, y + 3, 42, c)
    .hline(x, y + 15, 22, c).hline(x, y + 16, 22, L).rect(x + 3, y + 7, 2, 6, WHITE).rect(x + 3, y + 19, 2, 9, WHITE)
    .rect(x + 2, top, 3, 1, BIRCH[0]).rect(x + 17, top, 3, 1, BIRCH[0]);
  const sheet = (X: number, Y: number, rows: Rows, pal: Pal) => { mid.rect(X, Y, 9, 9, WHITE).hline(X, Y + 8, 9, CHINA[1]).sprite(rows, pal, X + 1, Y + 1).set(X + 4, Y, PINK[0]); };
  sheet(x + 9, y + 18, ['.a...a.', '.aaaaa.', '.akaka.', '..aaa..', '.b.b.b.', '..bbb..'], { a: r() < 0.5 ? PINK[1] : BUTTER[1], b: MINT[0], k: INK });
  sheet(x + 8, y + 30, ['..a.a..', '.aaaaa.', '.aaaaa.', '..aaa..', '...a...', '.b...b.'], { a: PINK[1], b: MINT[1] });
  mid.set(x + 9, y + 5, PINK[1]).set(x + 13, y + 8, BUTTER[0]).set(x + 16, y + 4, '#8FA9BD').rect(x + 10, y + 9, 1, 2, MINT[0]);
  put(front, ['..aaaa..', '.awwwwa.', 'awbbbbwa', 'awpppppa', 'cccccccc'], { a: CHINA[1], w: '#F6FBFB', b: PINK[3], p: PINK[1], c: BIRCH[2] }, x + 7, y - 5);
}

/** A standing lamp, 14 wide. */
function lamp({ back }: Room, x0: number): void {
  back.vline(x0 + 7, top - 38, 38, BUTTER[1]).hline(x0 + 3, top, 9, BUTTER[0]).hline(x0 + 4, top - 1, 7, BUTTER[1]);
  back.sprite([
    '...ppppp...', '..pPhPPPp..', '..pPhPPPp..', '.pPhPPPPPp.', '.pPhPPPPPp.', 'pPhPPPPPPPp', 'w.w.w.w.w.w',
  ], { p: PINK[2], P: PINK[3], h: PINK[4], w: BUTTER[1] }, x0 + 2, top - 45);
}

const CARD = ['ppppppppp', 'pwwwwwwwp', 'pwa.a.wwp', 'pwaaaaawp', 'pwwaaawwp', 'pwwwawwwp', 'ppppppppp'];
/** Somebody small with something large, 17 wide. */
function stroll({ parts, r }: Room, x0: number, what: number): void {
  const c = kinOf(r)(pick(r, OUTFITS)), head = pick(r, ['bare', 'buns', 'tails', 'cap', 'bare'] as const), way = r() < 0.5;
  let p: Px;
  if (what % 3 === 0) p = child(c, {
    head, body: 'tee', face: 'smile', left: 'hold', right: 'hold', beside: 1,
    over: (q) => put(q, CARD.map((s) => s.replaceAll('.', 'w')), { p: PINK[1], w: WHITE, a: PINK[0] }, 2, 7),
  }); // a card
  else if (what % 3 === 1) {
    p = new Px(18, 24);
    lay(p, child(c, { head, body: 'tee', face: 'up', left: 'high', right: 'high' }), 2, 9);
    put(p, ['..n.......e.', '.nnn.bbb.ee.', '.nnn.bbb.ee.', 'wwwwwwwwwwww'], { n: MINT[1], b: BUTTER[2], e: PINK[1], w: BIRCH[2] }, 3, 3);
  } // breakfast in bed
  else p = child(c, {
    head, body: 'dress', face: 'laugh', left: 'back', right: 'wave', beside: 3,
    over: (q) => { lay(q, petal(SMALL, TONES[1]), 9, 0); q.vline(13, 7, 3, LEAF[0]); },
  }); // one flower
  parts.push({ type: what % 3 === 1 ? 'pace' : 'bob', px: way ? flipped(p) : p, x: x0 + 1, y: top + 2 - p.h, dur: T(1.8 + r() * 1.4), delay: T(-r() * 2) });
}

/** Paper hearts and flags across a stretch of wall. */
function garland({ thread, parts, r }: Room, x0: number, w: number, y0: number, look: number): void {
  const sag = (i: number) => Math.round(7 * Math.sin((i / w) * Math.PI)), cols = [PINK[1], MINT[1], BUTTER[2], PINK[3], MINT[2]];
  for (let i = 0; i <= w; i++) thread.set(x0 + i, y0 + sag(i), BIRCH[1]);
  for (const x of [x0, x0 + w]) thread.rect(x - 1, y0 - 1, 2, 2, BUTTER[0]);
  for (let i = 5, k = Math.floor(r() * 5); i < w - 6; i += 9, k++) parts.push({
    type: 'sway', px: framed(look % 2 ? ['aaaaa', 'aaaaa', '.aaa.', '..a..'] : ['.a.a.', 'aaaaa', 'aaaaa', '.aaa.', '..a..'], { a: cols[k % 5] }),
    x: x0 + i - 3, y: y0 + sag(i), amp: 1, dur: T(2.4 + r()), delay: T(-r() * 2),
  });
}

type Act = 'sofa' | 'call' | 'bake' | 'pancakes' | 'dance' | 'sewing' | 'washing' | 'door' | 'mural' | 'plant' | 'kittens' | 'dog' | 'shelves' | 'rocker' | 'fridge' | 'lamp' | 'stroll';
/** How much of the house each takes. */
const ROOM: Record<Act, number> = {
  sofa: 61, call: 50, bake: 62, pancakes: 62, dance: 60, sewing: 52, washing: 48, door: 52, mural: 34, plant: 25, kittens: 28, dog: 26, shelves: 29,
  rocker: 34, fridge: 26, lamp: 15, stroll: 18,
};
const BIG: Act[] = ['sofa', 'bake', 'pancakes', 'dance'], OTHERS: Act[] = ['washing', 'sewing', 'door', 'mural', 'rocker', 'shelves', 'kittens', 'fridge', 'dog', 'plant'];
/** What fills a long house, again and again. */
const FILL: Act[] = ['sofa', 'plant', 'bake', 'door', 'shelves', 'call', 'washing', 'dog', 'pancakes', 'plant', 'dance', 'mural', 'sewing', 'fridge', 'kittens', 'rocker', 'lamp'];
/** Left and right of the middle of the breakfast table. */
const STAGE: [number, number] = [50, 47];
/** Where the breakfast table stands. The wall behind has to know, for its own windows. */
const middle = (w: number, r: Dice): number => clampI(w * (0.28 + r() * 0.4), 48, Math.max(48, w - 47));

function mothersDayStrip(w: number, seed: number): Strip {
  const r = rng(seed), cx = middle(w, r), wall = new Px(w, HOUSE_H), [back, thread, mid, front] = [0, 1, 2, 3].map(() => new Px(w, HOUSE_H)),
    parts: Part[] = [], late: Part[] = [], table: Part[] = [];
  const sides = [{ a: 1, b: cx - STAGE[0], acts: [] as Act[] }, { a: cx + STAGE[1], b: w - 1, acts: [] as Act[] }];
  const free = (s: (typeof sides)[number]) => s.b - s.a - s.acts.reduce((n, a) => n + ROOM[a], 0);
  /** Gives an act a place on the emptier side. False when it fits on neither. */
  const settle = (what: Act): boolean => { const [side] = sides.filter((s) => free(s) >= ROOM[what]).sort((p, q) => free(q) - free(p)); side?.acts.push(what); return side !== undefined; };
  settle('call'); // whoever is away from home comes first
  [...shuffled(r, BIG).slice(0, w < 420 ? 1 : 3), ...shuffled(r, OTHERS), ...shuffled(r, BIG)].filter((a, i, l) => l.indexOf(a) === i).forEach(settle);
  while (shuffled(r, FILL).filter(settle).length > 0); // then whatever fits, round after round
  while (settle('stroll'));
  const seen: Partial<Record<Act, number>> = {}, room: Room = { back, thread, mid, front, parts, late, r }, low: [number, number][] = [];
  for (const { a, b, acts } of sides) {
    const near = (l: Act[]) => l.reduce((n, k, i) => n + (k === l[i + 1] ? 3 : 0) + (k === l[i + 2] ? 2 : 0) + (k === l[i + 3] || k === l[i + 4] ? 1 : 0), 0);
    const order = Array.from({ length: 60 }, () => shuffled(r, acts)).sort((p, q) => near(p) - near(q))[0], xs = spread(r, order.map((k) => ROOM[k]), a, b, 0.3);
    order.forEach((what, i) => {
      const x = xs[i], n = (seen[what] = (seen[what] ?? -1) + 1) + (seed % 3), flip = r() < 0.5;
      if (['bake', 'dog', 'kittens', 'plant', 'stroll', 'washing'].includes(what)) low.push([x, x + ROOM[what]]);
      if (what === 'sofa') sofa(room, x, n); else if (what === 'call') call(room, x + 1, flip); else if (what === 'bake') bake(room, x + 2, n); else if (what === 'pancakes') pancakes(room, x + 4, n);
      else if (what === 'dance') dance(room, x, n); else if (what === 'sewing') sewing(room, x + 1); else if (what === 'washing') washing(room, x + 1); else if (what === 'door') door(room, x + 2, flip); else if (what === 'mural') mural(room, x + 1);
      else if (what === 'plant') plant(room, x, n + Math.floor(r() * 2) * 2); else if (what === 'kittens') kittens(room, x + 1); else if (what === 'dog') dog(room, x, flip); else if (what === 'shelves') shelves(room, x + 1); else if (what === 'rocker') rocker(room, x + 1, flip);
      else if (what === 'fridge') fridge(room, x + 1, n); else if (what === 'lamp') lamp(room, x); else stroll(room, x, n);
    });
  }
  // ---- what hangs over the low things
  const runs = low.sort((p, q) => p[0] - q[0]).reduce((l, [a, b]) => { const e = l.at(-1); if (e && a - e[1] < 14) e[1] = b; else l.push([a, b]); return l; }, [] as [number, number][]);
  runs.forEach(([a, b], i) => {
    const wd = Math.min(62, b - a - 6);
    if (wd > 38) garland(room, a + 3 + Math.floor(r() * (b - a - 6 - wd + 1)), wd, top - 62 + Math.floor(r() * 6), i + (seed & 1));
  });
  breakfast(mid, front, table, r, cx);

  // ---- a panelled wall as high as a child, a skirting board, a floor of tiles, and the sun on all of it
  const p0 = Math.floor(r() * 19);
  for (let x = 0; x < w; x++) {
    const k = (x + p0) % 19;
    for (let y = top - 26; y <= top; y++) {
      const d = y - top + 26;
      wall.set(x, y, d < 2
        ? WHITE
        : d === 2
          ? PINK[2]
          : d > 23
            ? (d === 24 ? PANEL[1] : WHITE)
            : k === 0 || k === 18 ? (k ? WHITE : PANEL[1]) : d === 5 || d === 21 ? (k > 2 && k < 16 ? PANEL[1] : PANEL[0]) : (k === 3 || k === 15) && d > 5 && d < 21 ? PANEL[1] : PANEL[0]);
    }
  }
  let y = G; for (const [i, h] of [1, 2, 2, 3, 4].entries()) {
    for (let j = 0; j < h; j++, y++) for (let x = 0; x < w; x++) wall.set(x, y, i === 0
      ? '#CFE3D6'
      : (Math.floor((x + p0 + i * 4) / 9) + i) % 2 ? (j === h - 1 ? '#CCE6DA' : '#D9EFE5') : j === h - 1 ? '#F9EFD3' : BUTTER[4]);
  }
  const beams = [cx - 24, ...Array.from({ length: Math.round(w / 190) }, () => Math.floor(r() * w))];
  for (const b of beams) for (let i = 0; i < 2; i++) for (let y = top - 24; y < HOUSE_H; y++) for (let x = 0; x < 15; x++) {
    const X = b + i * 18 + x + Math.round((y - top + 24) * 0.55), u = wall.get(X, y);
    if (u && (y - top + 24) % 17 > 1) wall.set(X, y, mix(u, '#FFF0B8', 0.6));
  }
  back.outline(line); mid.outline(line);
  for (const layer of [back, thread, mid, front]) for (let i = 0; i < layer.d.length; i++) if (layer.d[i]) wall.d[i] = layer.d[i];
  return { px: wall, landmark: cx, box: boxOf(w, HOUSE_H, cx - 34, top - 82, cx + 45, top + 1), parts: [...parts, ...late, ...table, ...bring(cx, r)] };
}

/* ------------------------------------------------- the wall and the garden */
/** The paper on the wall, windows with the morning in them, the family in frames. It is lightest where the light comes in. */
function mothersDayBack(w: number, seed: number): Px {
  const h = BACKDROP_H, px = new Px(w, h), cx = middle(w, rng(seed)), r = rng(seed * 13 + 9), nz = noise2(seed + 5);
  const off = Math.floor(r() * 24);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const k = (x + off) % 12; px.set(x, y, k < 1 || k === 6 ? '#DDF0E6' : k < 6 ? '#EAF6F0' : '#F3FAF6'); }
  const SPRIGS = [['.pp.p.', 'pPPpp.', '.pPp..', '..g.g.', '.gg...'], ['...p..', '..pPp.', 'g..p..', '.gg...'], ['p.p', 'pPp', '.p.'], ['.gg.', 'g..g', '...g', '..g.']];
  for (let i = 0; i < (w * h) / 520; i++) {
    const x = Math.floor(r() * w), y = Math.floor(r() * h), k = Math.floor(r() * 4), flip = r() < 0.5;
    if (y < h - 96 || x < cx - 34 || x > cx + 45) px.sprite(SPRIGS[k], { p: '#F7D8DA', P: '#F2C2C7', g: '#C3E0D0' }, x, y, { flip }); // none where the big window lets the garden in
  }
  const taken: [number, number][] = [[cx - 38, cx + 50]], clear = (a: number, b: number) => a > 1 && b < w - 1 && taken.every(([p, q]) => b < p - 7 || a > q + 7);
  const garden = (px: Px, x0: number, y0: number, ww: number, wh: number) => {
    const s = r() * 50, tree = x0 + Math.floor(ww * (0.2 + r() * 0.6));
    for (let y = 0; y < wh; y++) for (let x = 0; x < ww; x++) {
      const X = x0 + x, far = wh * 0.5 + (nz((X + s) / 9, 1) - 0.5) * 12, near = wh * 0.74 + (nz((X + s) / 6, 5) - 0.5) * 8;
      px.set(X, y0 + y, y > near
        ? ((x * 5 + y * 3) % 13 < 2 ? '#F4C9CD' : (x + y) % 5 < 2 ? '#C5E1BC' : '#D2E9CA')
        : y > far ? ((x + y) % 4 ? '#DEEFD8' : '#D3E9CD') : y < wh * 0.3 ? '#DCEFF5' : '#EAF5F7');
    }
    px.vline(tree, y0 + Math.floor(wh * 0.5), Math.floor(wh * 0.3), '#D9C6B2'); for (const [dx, dy, q] of [[0, 0, 6], [-5, 3, 4], [5, 2, 4.5]]) px.ellipse(tree + dx, y0 + wh * 0.42 + dy, q, q * 0.85, (x, y) => (x < x0 || x >= x0 + ww
      ? null
      : (x * 3 + y * 5) % 7 < 2 ? '#FBE6E7' : (x + y) % 3 ? '#F6CDD2' : '#F2BEC5'));
  };
  const frame = (x: number, y: number, fw: number, fh: number) => {
    const c = pick(r, ['#E5CBA6', '#F0DBA4', '#F3C3C8', '#BFDFD0']); px.rect(x, y, fw, fh, c).rect(x + 1, y + 1, fw - 2, fh - 2, '#FFFDF6');
    const m = x + (fw >> 1), b = y + fh - 2, n = fw > 12 ? 2 : 1; for (let i = 0; i < n; i++) {
      const X = m + (n > 1 ? i * 6 - 3 : 0), small = i ? 1 : 0;
      px.disc(X + 0.5, b - 6 + small, 2.2, pick(r, ['#CDB9A8', '#D8D3D3', '#BFA99E']))
        .rect(X - 1, b - 6 + small, 3, 2, '#F6DDC6').rect(X - 2, b - 3 + small, 5, 4 - small, pick(r, ['#F3C3C8', '#BFDFD0', '#CFDDE6']));
    }
  };
  const CURTAINS = [['#F9DADD', '#FCEBEB', '#F4C9CE'], ['#FBF0CF', '#FDF8E6', '#F3DFAC'], ['#D5EDE2', '#EAF6F0', '#BFE0D1']];
  const kinds = shuffled(r, [0, 1, 2, 0, 3, 1, 0, 2, 3]);
  for (let t = 0, n = 0, x = 4 + Math.floor(r() * 60); x < w - 20 && t < 200; t++) { // no two windows the same, nor as far apart
    const kind = kinds[n % 9], ww = [pick(r, [30, 38, 46]), 26, 62, 21][kind], wh = [50 + Math.floor(r() * 3) * 5, 46, 40, 21][kind], y0 = [46, 52, 58, 62][kind] + Math.floor(r() * 9);
    if (!clear(x, x + ww)) { x += 7; continue; }
    const m = x + (ww >> 1), inside = (X: number, Y: number, b: number) => (kind === 3
      ? Math.hypot(X - m, Y - y0 - 10) <= 10.4 + b
      : Y > y0 + 12 ? Math.abs(X - m) <= 13 + b : Math.hypot(X - m, Y - y0 - 13) <= 13.4 + b); // a round one, or an arch
    if (kind === 1 || kind === 3) {
      const g = new Px(w, h); garden(g, x, y0, ww + 1, wh);
      for (let Y = y0 - 4; Y < y0 + wh + (kind === 3 ? 4 : 0); Y++) for (let X = x - 4; X < x + ww + 5; X++) if (inside(X, Y, 3)) px.set(X, Y, inside(X, Y, 0)
        ? (X === m || Y === y0 + (kind === 3 ? 10 : 14) ? '#FFFFFF' : g.get(X, Y))
        : inside(X, Y, 2) ? '#FFFFFF' : '#CFE5DA');
      if (kind === 1) {
        px.rect(x - 5, y0 + wh, ww + 11, 2, '#FFFFFF').hline(x - 5, y0 + wh + 2, ww + 11, '#D5E6DE');
        for (const [dx, c] of [[1, '#F3C3C8'], [9, '#F0DBA4'], [19, '#BFDFD0']] as const) px.rect(x + dx, y0 + wh - 5, 6, 5, c)
          .sprite(['.g.g.g', 'g.gpg.', '.pg.gp'], { g: '#B4D6AC', p: '#F2B9C0' }, x + dx, y0 + wh - 9);
      } // pots on the sill
    } else {
      px.rect(x - 2, y0 - 2, ww + 4, wh + 4, '#FFFFFF').hline(x - 2, y0 + wh + 2, ww + 4, '#D5E6DE').hline(x - 3, y0 - 3, ww + 6, '#CFE5DA'); garden(px, x, y0, ww, wh);
      for (const f of kind ? [0.33, 0.67] : [0.5]) px.rect(x + Math.floor(ww * f) - 1, y0, 2, wh, '#FFFFFF');
      px.rect(x, y0 + Math.floor(wh * 0.42), ww, 2, '#FFFFFF');
      const c = pick(r, CURTAINS);
      if (kind === 0) for (const side of [0, 1]) for (let y = -4; y < wh + 5; y++) {
        const wide = 7 + Math.round(3 * Math.abs(Math.sin(((y + 4) / wh) * 2.6 + 0.6)));
        for (let i = 0; i < wide; i++) px.set(side ? x + ww + 2 - i : x - 3 + i, y0 + y, c[i % 4 === 0 ? 2 : i % 4 === 2 ? 1 : 0]);
      }
      else for (let i = -4; i < ww + 4; i++) {
        const long = 9 + [3, 2, 1, 0, 0, 1, 2, 3][(i + 8) % 8];
        for (let y = -4; y < long; y++) px.set(x + i, y0 + y, y > long - 3 ? c[2] : c[(i + 8) % 4 === 0 ? 2 : (i + 8) % 4 === 2 ? 1 : 0]);
      } // a short one, in scallops
      px.hline(x - 6, y0 - 6, ww + 12, '#EBD39B').hline(x - 6, y0 - 5, ww + 12, '#DCC084');
    }
    taken.push([x - 8, x + ww + 8]); n++; x += ww + (r() < 0.3 ? 22 : 56 + Math.floor(r() * 120));
  }
  for (let t = 0, n = 0; t < w && n < w / 38; t++) { // frames in between, by ones and threes
    const x = Math.floor(r() * w), k = Math.floor(r() * 3), y = 58 + Math.floor(r() * 26);
    if (!clear(x, x + [11, 26, 24][k])) continue;
    if (k === 0) frame(x, y, 11, 14); else if (k === 1) {
      frame(x, y, 15, 13);
      frame(x + 17, y - 3, 9, 12);
      frame(x + 16, y + 11, 11, 10);
    } else {
      px.disc(x + 9, y + 6, 8, '#F0DBA4')
        .disc(x + 9, y + 6, 6.6, '#FFFDF6').line(x + 9, y + 6, x + 9, y + 2, '#B9A98C').line(x + 9, y + 6, x + 12, y + 7, '#B9A98C')
        .set(x + 9, y + 1, '#E9A6AE').set(x + 14, y + 6, '#E9A6AE').set(x + 9, y + 11, '#E9A6AE').set(x + 4, y + 6, '#E9A6AE');
    }
    taken.push([x - 2, x + [13, 28, 20][k]]); n++;
  }
  // it is gone before it gets to the top, and only a breath of it is left behind the furniture
  const edge = noise2(seed + 77), steps = 6;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const i = y * w + x, c = px.d[i]; if (!c) continue;
    const wob = (edge(x / 26, y / 8) - 0.5) * 12, high = (y + wob - 16) / 34, down = 1 - (y + wob - (h - 84)) / 44, a = Math.min(1, high, Math.max(0.34, down));
    if (a <= 0) { px.d[i] = null; continue; }
    const v = Math.round((Math.ceil(a * steps) / steps) * 255); px.d[i] = v >= 255 ? c : c + v.toString(16).padStart(2, '0');
  }
  return px;
}

/* --------------------------------------------------- particles and creature */
const particles: ParticleSet = {
  speed: [18, 32],
  items: [
    [38, (r) => one(pick(r, [['.ab', 'abb', '.b.'], ['ab', 'ba'], ['a..', 'bab', '.b.'], ['ab.', '.ba']]), { a: PINK[2], b: PINK[3] }), 'fall'], // petals, frilled
    [15, (r) => one(pick(r, [['a.a', 'aaa', '.a.'], ['.a.a.', 'aaaaa', '.aaa.', '..a..']]), { a: pick(r, [PINK[1], PINK[2], '#E9C46F']) }), 'still'],
    [11, () => one(['.a..', '..a.', '.a..', 'a...', '.a..'], { a: '#BCD3CC' }), 'still'], // steam off a cup
    [16, () => one(['.a.', 'aba', '.a.'], { a: '#F2D99A', b: WHITE }), 'twinkle'], // dust in the sun
  ],
};
/** A carnation that would not wait to be brought. */
const BUD = [
  '....h.h.h.h.....', '..hhphphphphh...', '.hpppppppppPph..', '.hppQhhhhhQpph..', 'hpphpppppppQphh.', '.hpQpkpppkpQph..', '.pppQkpppkQppp..',
  '.hpprppkkpprph..', '..ppppppppppp...', '...QQpppppQQ....', '....ggGGGgg.....', '.....ggggg......', '..LL..ggg..LL...', '.LLLL.gGg.LLLL..',
  '...LLLgGgLLL....', '......g.g.......', '.....gg.gg......',
];
const critter: Critter = {
  px: new Px(18, 19).sprite(BUD, { ...toned([PINK[1], PINK[2], PINK[3], PINK[4]]), k: INK, r: PINK[1], L: LEAF[1] }, 1, 1).outline((c) => (LEAF.includes(c) ? line(c) : '#CB6C7E')),
  faces: 1,
};

export const art: SkinArt = { stripH: HOUSE_H, strip: mothersDayStrip, backdrop: mothersDayBack, particles, critter };
