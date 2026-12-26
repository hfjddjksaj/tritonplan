// Teachers' Day (September 10): a school with its wall taken off, on a clear morning. Slate-green blackboard, chalk, kraft
// paper and sunflowers. What is drawn on the long blackboard is alive: fish swim there, a rocket starts and goes straight
// through the sun, which has to be drawn again. Clawd draws a flower. There is somebody under the flower. (No letters and
// no figures anywhere, not on the board either.)
import { BACKDROP_H } from '../look';
import { Px, noise2, rng, type Dice } from './px';
import { T, boxOf, clampI, flipped, lay, one, pick, shuffled, spread } from './kit';
import { BANG, MID, held, pose, script, type Pose } from './clawd';
import { act, inOrder } from './stage';
import { FACES, GREY, HEADS, SKINS, edge, kid, person, who, type KidLook, type Look, type Outfit, type Who } from './folk';
import type { Critter, Part, ParticleSet, SkinArt, Strip } from './types';

const SCHOOL_H = 102, G = SCHOOL_H - 12, top = G - 1;
/* ---------------------------------------------------------------- colours, deepest first */
const SLATE = ['#58776B', '#688A7C', '#7A9B8D', '#A9C0B4', '#CBDAD0', '#E2EBE4'], KRAFT = ['#8A6A4A', '#A88460', '#C6A57C', '#DCC39C', '#EBDCBF', '#F6EEDF'];
const SUN = ['#C08420', '#E6AC34', '#F6CC58', '#FCE6A0'], SEED = ['#5F3F2C', '#7C5538'], LEAF = ['#5F8A66', '#7FA97F', '#A6C8A0'],
  BLUE = ['#5F7885', '#7E97A4', '#AFC3CC', '#DAE6EA'], BRICK = ['#A85A48', '#CB7A62', '#E3A58E'];
const WHITE = '#FFFFFF', INK = '#46434C', STEEL = '#8E9AA0';
/** Chalk: white, and the two that every box has besides. */
const CHALK = '#F7FAF3', DUST = '#D3DFD6', YELLOW = '#FBE38A', ROSE = '#F6BFB4';

/** The line round a thing: a deeper shade of itself, never black. */
function line(c: string): string {
  if (c.length > 7 || c === '#B67C20' || c === '#4E3425' || c === '#A79C88') return ''; // light, dust and steam have no edge, and an edge has none
  if (c === WHITE || c === KRAFT[5]) return '#A79C88';
  if (c === SUN[1] || c === SUN[2] || c === SUN[3]) return '#B67C20';
  for (const ramp of [SLATE, KRAFT, SUN, LEAF, BLUE, BRICK]) {
    const i = ramp.indexOf(c);
    if (i >= 0) return i < 2
      ? { [SLATE[0]]: '#4A655B', [KRAFT[0]]: '#6E5239', [SUN[0]]: '#9A6718', [LEAF[0]]: '#4B7053', [BLUE[0]]: '#4D636E', [BRICK[0]]: '#8A4638' }[ramp[0]]!
      : ramp[Math.max(0, i - 2)];
  }
  if (SEED.includes(c)) return '#4E3425';
  if (c === INK || c === '#54444A' || c === '#4A3A40' || c === '#3B3540' || c === '#2F2B33') return '#584B50';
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

/* ------------------------------------------------------------ sunflowers */
const HEAD9 = ['...y.y...', '.y.yYy.y.', '..yYYYy..', 'yyYbbbYyy', '.YYbBbYY.', 'yyYbbbYyy', '..yYYYy..', '.y.yYy.y.', '...y.y...'],
  HEAD7 = ['..y.y..', '.yYYYy.', 'yYbbbYy', '.YbBbY.', 'yYbbbYy', '.yYYYy.', '..y.y..'], HEAD5 = ['.YyY.', 'YybyY', 'ybBby', 'YybyY', '.YyY.'];
const BLOOM: Pal = { y: SUN[1], Y: SUN[2], b: SEED[1], B: SEED[0], g: LEAF[1], G: LEAF[0] };
function bloom(on: Px, rows: Rows, cx: number, cy: number): void {
  put(on, rows, BLOOM, cx - (rows[0].length >> 1), cy - (rows.length >> 1));
  if (rows === HEAD5) for (const [x, y, c] of [
    [0, 3, 2], [3, 0, 2], [0, -3, 2], [-3, 0, 2], [2, 2, 1], [-2, 2, 1], [2, -2, 1], [-2, -2, 1],
  ]) on.set(cx + x, cy + y, SUN[c]); // the tips of its petals, over the line
}

/* ------------------------------------------------------------ the people */
const OUTFITS: Outfit[] = [
  [BLUE[1], BLUE[0], KRAFT[5], '#8C7F70', '#766A5C'], [KRAFT[5], KRAFT[4], SUN[1], SLATE[2], SLATE[1]], [SUN[2], SUN[1], WHITE, '#8A8F94', '#73787E'],
  [BRICK[1], BRICK[0], KRAFT[5], '#8C7F70', '#766A5C'], ['#96B2A2', SLATE[2], WHITE, KRAFT[1], KRAFT[0]], [KRAFT[2], KRAFT[1], WHITE, BLUE[1], BLUE[0]],
];
const OLD: Partial<Who> = { e: GREY };
/** A laughing mouth is red inside, not black: row `y` of the face. */
const lips = (p: Px, y: number, pal: Who): Px => { for (let x = 4; x < 11; x++) if (p.get(x, y) === pal.k) p.set(x, y, pal.s === SKINS[3] ? '#6E2F38' : '#B4525F'); return p; };
const grown = (pal: Who, { over, ...look }: Look): Px => person(pal, { line, ...look, over: (p) => { lips(p, 9, pal); over?.(p); } });
const child = (pal: Who, { over, ...look }: KidLook): Px => kid(pal, { line, ...look, over: (p) => { lips(p, 8, pal); over?.(p); } });
/** Two round glasses over a face at (x, y). */
const glasses = (p: Px, x: number, y: number, c = KRAFT[0]): void => { for (const X of [x + 2, x + 6]) p.set(X, y, c); p.set(x + 4, y, c); };
/** A book that is being read, from outside. */
const COVER: Rows = ['bbbBbbb', 'bwbBbbb', 'bbbBbbb', 'bbbBbbb'];
/** Somebody sitting, seen from the front: 15 wide, 18 high, feet on row 16. */
function seated(pal: Who, head: keyof typeof HEADS, face: keyof typeof FACES, more?: (p: Px) => void): Px {
  const p = new Px(15, 18).sprite(HEADS[head], pal, 3, 1)
    .sprite(FACES[face], pal, 3, 6).sprite(['..jwtwj..', '.jjjtjjJ.', 'jjjjjjjJJ', 'jsppppPsJ', '.pppppPP.', '.pp...PP.', '.bb...bb.'], pal, 3, 10)
    .outline(line);
  lips(p, 9, pal); more?.(p);
  return p;
}
/** Somebody sitting on a stool and looking to the left: 19 wide, 18 high; an arm goes from the shoulder over `arm`. */
function beside(pal: Who, head: keyof typeof HEADS, arm: [number, number][]): Px {
  const p = new Px(19, 18).sprite(HEADS[head], pal, 6, 1)
    .sprite(['.eeeeeee.', '.ssssssee', '.skskssee', '..cssse..'], pal, 6, 6)
    .sprite(['..jjjjJ..', '.jjjjjjJ.', '.jjjjjjJ.', '.jjjjjjJ.', 'ppppppPP.', 'pp.......', 'bb.......'], pal, 6, 10);
  arm.forEach(([x, y], i) => p.set(8 + x, 12 + y, i === arm.length - 1 ? pal.s : pal.J));
  return p.outline(line);
}
const KIDS = ['bare', 'buns', 'cap', 'tails', 'tuft', 'bare'] as const, TOPS = ['tee', 'jacket', 'dress'] as const;
const anyKid = (r: Dice, more: Partial<KidLook> = {}): Px => child(who(r, pick(r, OUTFITS)), {
  head: pick(r, KIDS), body: pick(r, TOPS), face: pick(r, ['smile', 'up', 'laugh'] as const), ...more,
});
const HEADS_OF = ['bun', 'bare', 'bare', 'tie'] as const;

/* ------------------------------------------------------------- the rooms */
/**
 * One piece of the school, drawn on paper of its own so that it can be turned round: the wall, what hangs on it, thin
 * things that get no line, what stands in front, who is nearest.
 */
interface Room { w: number; wall: Px; back: Px; thread: Px; mid: Px; front: Px; parts: Part[]; late: Part[]; r: Dice; look: number }
type Roof = 'gable' | 'flat' | 'saw' | 'barrel';
const PLASTER = ['#FCF9F0', '#F8F1E1', '#F3F5EE'];
const TILES = [[KRAFT[1], KRAFT[2], KRAFT[3]], [SLATE[1], SLATE[2], '#93AFA2']];
/** The shell of a room, sawn open: `h` high inside, from x to x + w. The lower half of the wall is painted green, as it is in every old school. */
function shell({ wall, back, parts, r, look }: Room, x: number, w: number, h: number, roof: Roof, taken = -99): void {
  const y = top - h, [d, m, l] = TILES[(look + (roof === 'gable' ? 0 : 1)) % 3 ? 1 : 0];
  wall.rect(x + 2, y, w - 4, h + 1, PLASTER[look % 3])
    .rect(x + 2, top - 15, w - 4, 14, SLATE[4]).hline(x + 2, top - 16, w - 4, SLATE[3]).hline(x + 2, top - 17, w - 4, WHITE)
    .rect(x + 2, top - 1, w - 4, 2, KRAFT[3]);
  for (const X of [x, x + w - 2]) wall.rect(X, y - 1, 2, h + 2, KRAFT[2]).vline(X, y - 1, h + 2, KRAFT[1]);
  wall.rect(x - 1, y - 3, w + 2, 3, KRAFT[3]).hline(x - 1, y - 3, w + 2, KRAFT[4]).hline(x - 1, y - 1, w + 2, KRAFT[1]);
  if (roof === 'gable') { // tiles, and a ridge
    for (let k = 0; k < 11; k++) for (let X = x - 2 + Math.round(k * 1.5); X < x + w + 2 - Math.round(k * 1.5); X++) wall.set(X, y - 4 - k, k % 3 === 0
      ? d
      : (X + (k > 5 ? 3 : 0) + (k > 8 ? 2 : 0)) % 6 === 0 ? m : l);
    wall.hline(x + 14, y - 15, w - 28, d);
  } else if (roof === 'barrel') {
    const c = x + (w - 1) / 2; for (let X = x - 1; X < x + w + 1; X++) {
      const n = Math.round(13 * Math.sqrt(Math.max(0, 1 - ((X - c) / (w / 2 + 1)) ** 2)));
      for (let k = 0; k < n; k++) wall.set(X, y - 4 - k, k === n - 1 ? d : (X - x) % 8 === 0 ? m : l);
    }
  } else if (roof === 'saw') { // glass to the north
    const n = Math.round(w / 19), t = w / n; for (let i = 0; i < n; i++) for (let k = 0; k < 11; k++) {
      const a = Math.round(x + i * t), b = Math.round(x + (i + 1) * t);
      for (let X = a; X < b - Math.round((k / 11) * (b - a - 3)); X++) wall.set(X, y - 4 - k, X < a + 3 ? (X === a || k === 5 ? WHITE : BLUE[3]) : k % 3 === 0 ? d : l);
    }
  } else { // a flat one with a rail, and whatever lives up there
    for (let X = x; X < x + w; X += 5) wall.vline(X, y - 7, 4, KRAFT[2]); wall.hline(x, y - 8, w, KRAFT[1]);
    let p = 0; do p = x + 6 + Math.floor(r() * (w - 28)); while (Math.abs(p + 8 - taken) < 20);
    if (look % 3 === 0) for (const [dx, n] of [[0, 9], [8, 13], [16, 7]]) {
      if (p + dx > x + w - 6) continue;
      wall.rect(p + dx - 2, y - 6, 5, 3, BRICK[1]).vline(p + dx, y - 5 - n, n, LEAF[0]);
      bloom(back, HEAD5, p + dx, y - 6 - n);
    }
    else if (look % 3 === 1) parts.push({
      type: 'sway', px: framed(['.cc.......', 'cccccc..cc', 'cwccccccwc', '.c.cc.c.cc'], { c: KRAFT[2], w: WHITE }), x: p, y: y - 8, amp: 1, dur: 4,
    }); // the cat of the house
    else { back.rect(p, y - 13, 11, 7, BLUE[2]).hline(p, y - 14, 11, BLUE[1]).rect(p + 1, y - 6, 1, 3, KRAFT[1]).rect(p + 9, y - 6, 1, 3, KRAFT[1]); } // the water tank
  }
}
/** A window in the wall of a room, and the morning it lets in. */
function pane({ wall }: Room, x: number, y: number, w: number, h: number): void {
  wall.rect(x - 1, y - 1, w + 2, h + 2, WHITE).rect(x, y, w, h, '#E6F0F0');
  for (let X = 0; X < w; X++) { const t = Math.round(h * 0.55 + 2 * Math.sin((X + x) / 3)); wall.vline(x + X, y + t, h - t, (X + x) % 5 ? '#CBDCCB' : '#BCD1BE'); }
  wall.vline(x + (w >> 1), y, h, WHITE).hline(x, y + (h >> 1), w, WHITE).hline(x - 2, y + h + 1, w + 4, KRAFT[2]);
  for (let Y = y + h + 3; Y < top - 1; Y++) for (let i = 0; i < w; i++) {
    const X = x + i + Math.round((Y - y - h) * 0.4), u = wall.get(X, Y);
    if (u && u !== KRAFT[2] && u !== KRAFT[1] && i !== w >> 1) wall.set(X, Y, mix(u, '#FFEFB4', 0.45));
  }
}
/** A lamp on its cord, from the ceiling at `y`. */
const lamp = ({ back, thread }: Room, x: number, y: number, n: number, c = SLATE[1]): void => {
  thread.vline(x, y, n, KRAFT[1]);
  back.sprite(['.a.', 'aaa', 'aaaaa'].map((s) => s.padStart(4, '.')), { a: c }, x - 2, y + n).hline(x - 1, y + n + 3, 3, SUN[2]);
};
/** Small things that rise and are gone. */
const rises = (to: Part[], r: Dice, px: Px[], x: number, y: number, rise: number, drift: number, dur: number): void => px.forEach((p, i) => to.push({
  type: 'puff', px: p, x, y, rise, drift: drift + (i % 2) * 3, dur, delay: T(-(i / px.length) * dur - r()), at: T((i + 0.5) / px.length),
}));
const NOTE = [['.aa.', '.a.a', '.a..', 'aa..', 'aa..'], ['.aaaa', '.a..a', '.a..a', 'aa.aa', 'aa.aa']];
const wisp = (c: string): Px[] => [one(['.a', 'a.', '.a', 'a.'], { a: c }), one(['a.', '.a', '.a', 'a.'], { a: c }), one(['.a.', 'a..', '.a.', '..a'], { a: c })];

/** A desk that cannot be seen for flowers, and what still has to be marked. */
function office(q: Room): void {
  const { back, mid, front, parts, late, r } = q; shell(q, 3, 54, 46, 'gable'); pane(q, 9, top - 40, 13, 16); lamp(q, 37, top - 46, 4);
  // the exercise books, in a tower that leans a little
  const pile = new Px(18, 40); for (let i = 0; i < 12; i++) {
    const x = 3 + [0, 1, 0, 2, 1, 1, 3, 2, 3, 2, 4, 3][i], c = [SLATE[3], KRAFT[3], BLUE[2], SUN[3], BRICK[2], KRAFT[4]][(i * 5 + q.look) % 6];
    pile.rect(x, 36 - i * 3, 11, 2, c).hline(x + 1, 38 - i * 3, 10, WHITE);
  }
  parts.push({ type: 'sway', px: pile.outline(line), x: 36, y: top - 38, amp: 1, dur: 3.4 });
  parts.push({ type: 'sway', px: framed(['ww....', '.wwww.', '..wwww', '...ww.'], { w: WHITE }), x: 42, y: top - 43, amp: 1, dur: 3.4 });
  // the one who has to do it
  const t = who(r, pick(r, OUTFITS.slice(0, 2)), q.look % 2 ? OLD : {}),
    p = grown(t, { head: pick(r, ['bun', 'bare'] as const), body: 'shirt', face: 'up', right: 'up', extra: (s) => s.vline(13, 5, 3, BRICK[1]) }); glasses(p, 3, 7);
  parts.push({ type: 'bob', px: p, x: 16, y: top - 21, dur: 2.6 });
  mid.rect(6, top - 12, 45, 2, KRAFT[3])
    .hline(6, top - 10, 45, KRAFT[1]).rect(8, top - 9, 13, 10, KRAFT[2]).rect(9, top - 8, 11, 4, KRAFT[3]).rect(9, top - 3, 11, 3, KRAFT[3])
    .rect(14, top - 6, 2, 1, SUN[1]).rect(14, top - 2, 2, 1, SUN[1]).rect(46, top - 9, 2, 10, KRAFT[2]);
  // flowers in everything that holds water
  for (const [x, n, c] of [[9, 7, BLUE[1]], [31, 8, WHITE]] as const) {
    front.rect(x, top - 17, 6, 5, c).outline(line);
    for (const [dx, dy] of [[-3, 0], [8, 1], [2, -4], [3, 2]]) back.line(x + 3, top - 17, x + dx, top - 17 - n + dy, LEAF[1]);
  }
  for (const [x, y, h] of [[7, -23, HEAD7], [14, -25, HEAD9], [11, -18, HEAD5], [30, -24, HEAD7], [36, -28, HEAD7], [35, -19, HEAD5]] as const) bloom(front, h, x, top + y);
  put(front, ['aaaa', 'aaaa', '.aa.'], { a: BRICK[1] }, 25, top - 15); rises(late, r, wisp('#C9C3B8'), 26, top - 22, 12, 2, 4);
  for (const [x, h] of [[27, HEAD7], [34, HEAD5]] as const) { front.vline(x, top - 4, 5, LEAF[0]); bloom(front, h, x, top - 6); } // and on the floor
}

const BONES: Rows = [
  '..www..', '.wwwww.', '.wkwkw.', '.wwwww.', '..w.w..', 'yyyyyyy', '..wwwy.', '.w.w.yw', 'w.www.w', 'w..w..w', 'w.www.w', 'w..w..w', '..www..',
  '.w...w.', '.w...w.', '.w...w.', '.w...w.', '.ww..ww',
];
/** Something has gone over in the laboratory. The skeleton has dressed for the day. */
function lab(q: Room): void {
  const { back, thread, mid, front, parts, late, r } = q; shell(q, 2, 58, 45, 'flat'); lamp(q, 40, top - 45, 4, BLUE[1]);
  back.rect(10, top - 32, 24, 1, KRAFT[1]); [
    [11, SUN[1]], [16, BRICK[1]], [21, SLATE[2]], [27, BLUE[1]],
  ].forEach(([x, c], i) => back.rect(+x, top - 36 + (i % 2), 3, 4 - (i % 2), c as string).set(+x + 1, top - 37 + (i % 2), BLUE[2]));
  mid.rect(5, top - 13, 36, 2, WHITE)
    .hline(5, top - 11, 36, BLUE[2]).rect(7, top - 10, 32, 11, SLATE[2]); for (const x of [8, 19, 30]) mid.rect(x, top - 9, 8, 8, SLATE[3]).set(x + 6, top - 5, SUN[1]);
  // a flask with more in it than it holds
  const cx = 26, foam = (x: number, y: number, s: number, c = WHITE) => thread.disc(x, y, s, c);
  put(front, ['..b..', '..b..', '.bbb.', 'bssbb', 'sssss'], { b: BLUE[3], s: SUN[2] }, cx - 2, top - 18);
  for (const [x, y, s] of [
    [0, -20, 4], [-4, -17, 3.4], [5, -18, 3.6], [8, -14, 3.6], [11, -10, 3], [12, -5, 3.4], [15, -1, 3], [9, -1, 2.6], [-6, -13, 2.8],
  ]) foam(cx + x, top + y, s + 0.8, KRAFT[4]);
  for (const [x, y, s] of [[0, -20, 4], [-4, -17, 3.4], [5, -18, 3.6], [8, -14, 3.6], [11, -10, 3], [12, -5, 3.4], [15, -1, 3], [9, -1, 2.6], [-6, -13, 2.8]]) foam(cx + x, top + y, s);
  for (const [x, y, c] of [[-2, -21, ROSE], [4, -19, YELLOW], [9, -13, SLATE[4]], [12, -6, ROSE], [13, 0, YELLOW], [-5, -16, SLATE[4]]] as const) thread.rect(cx + x, top + y, 2, 2, c);
  [ROSE, YELLOW, SLATE[4], WHITE].forEach((c, i) => late.push({
    type: 'puff', px: new Px(5 + (i % 2) * 2, 5 + (i % 2) * 2).disc(2.5 + (i % 2), 2.5 + (i % 2), 1.6 + (i % 2), c).outline(() => '#B9C7C0'),
    x: cx - 5 + i * 3, y: top - 27, rise: 16 + i * 3, drift: i * 4 - 5, dur: T(3.6 + i * 0.6), delay: T(-i * 1.2), at: 0.15 + i * 0.22,
  }));
  // whose hair was combed this morning
  const c = who(r, [WHITE, BLUE[3], BLUE[1], BLUE[1], BLUE[0]], { e: pick(r, ['#5B4030', GREY, '#7B5236']) });
  const p = new Px(19, 21); lay(p, person(c, {
    head: 'bare', body: 'jacket', face: 'up', left: 'wave', right: 'wave', line: () => '',
  }), 2, 3); p.sprite(['e..e..e..e', '.e.ee.e.e.', '.eeeeeeee.'], c, 4, 5).outline(line);
  for (const x of [6, 10]) p.rect(x + 1, 11, 3, 2, BLUE[3]).set(x + 2, 11, INK); p.set(6, 14, '#8C7F78').set(12, 13, '#8C7F78').set(7, 10, '#8C7F78');
  parts.push({ type: 'hop', px: p, x: 4, y: top - 22, dur: 3 }); front.rect(8, top - 13, 12, 2, WHITE).rect(8, top - 11, 12, 6, SLATE[3]).hline(8, top - 11, 12, BLUE[2]);
  const bones = new Px(17, 23).sprite(BONES, { w: KRAFT[5], k: INK, y: SUN[1] }, 3, 2)
    .outline(line); bloom(bones, HEAD5, 11, 11); bones.vline(11, 14, 2, LEAF[0]); bones.sprite(['.g.', 'yby', 'ggg'], BLOOM, 12, 14);
  parts.push({ type: 'sway', px: bones, x: 42, y: top - 21, amp: 1, dur: 3.2 }); back.vline(48, top - 24, 25, STEEL).hline(46, top + 1 - 1, 6, STEEL);
}

/** The sea on the big globe is real, and so is what lives in it. */
function globe(q: Room): void {
  const { back, thread, mid, front, parts, late, r } = q; shell(q, 3, 46, 48, 'gable');
  const cx = 24, cy = top - 20, nz = noise2(Math.floor(r() * 999));
  // a chart of nowhere in particular
  back.rect(6, top - 45, 21, 12, KRAFT[4])
    .hline(5, top - 46, 23, KRAFT[0]).hline(5, top - 33, 23, KRAFT[0]); for (let y = 1; y < 11; y++) for (let x = 1; x < 20; x++) if (nz(x / 4 + 30, y / 3) > 0.56) back.set(6 + x, top - 45 + y, (x + y) % 5 ? KRAFT[2] : SLATE[2]);
  mid.rect(cx - 1, cy + 12, 3, 7, KRAFT[1]).rect(cx - 7, top - 1, 15, 2, KRAFT[1]).rect(cx - 4, top - 3, 9, 2, KRAFT[2]);
  mid.disc(cx + 0.5, cy + 0.5, 12, SLATE[3]); for (let y = -12; y <= 12; y++) for (let x = -12; x <= 12; x++) if (Math.hypot(x, y) < 11.6) {
    const n = nz((cx + x) / 7, (cy + y) / 6);
    if (n > 0.57) mid.set(cx + x, cy + y, n > 0.68 ? KRAFT[2] : KRAFT[3]); else if (x * 0.7 + y > 9) mid.set(cx + x, cy + y, SLATE[2]); else if ((x + y * 3) % 11 === 0) mid.set(cx + x, cy + y, SLATE[4]);
  }
  for (let a = -100; a < 95; a += 3) { const u = (a / 180) * Math.PI; thread.set(Math.round(cx + 14 * Math.cos(u)), Math.round(cy + 14 * Math.sin(u)), SUN[0]); }
  // the whale: comes up, looks round, spouts
  parts.push({
    type: 'bob', px: framed(['...bbb...b.b', '.bbbbbbb..b.', 'bkbbbbbbbbb.', 'bwwbbbbbbb..', '.wwwwwbb....'], { b: BLUE[1], k: INK, w: WHITE }),
    x: cx - 7, y: cy - 16, dur: 3.2,
  });
  for (let i = 0; i < 3; i++) {
    const s = new Px(11, 10);
    if (i) s.vline(5, i === 1 ? 5 : 3, i === 1 ? 5 : 7, BLUE[2]);
    if (i === 2) s.sprite(['.bb...bb.', 'b..b.b..b', '...b.b...'], { b: BLUE[2] }, 1, 1);
    parts.push({ type: 'frame', px: s, x: cx - 8, y: cy - 25, of: i, n: 3, dur: 2.4 });
  }
  for (let i = 0; i < 3; i++) late.push({
    type: 'drop', px: one(['a', 'a'], { a: BLUE[1] }), x: cx - 9 + i * 6, y: cy - 16, fall: top - cy + 14, drift: i * 3 - 3, dur: T(2.4 + i * 0.7),
    delay: T(-r() * 3),
  });
  const cap = who(r, OUTFITS[5], { h: KRAFT[3], H: KRAFT[2], t: KRAFT[1] }), man = grown(cap, {
    head: 'straw', body: 'shirt', face: 'up', left: 'high', beside: 1,
    extra: (p) => p.sprite(['bbbbb', '.bbb.', '..k..'], { b: BRICK[1], k: KRAFT[0] }, 0, 1),
  }); // under an umbrella too small
  parts.push({ type: 'bob', px: man, x: 34, y: top - 16, dur: 2.2 });
  lay(front, anyKid(r, { face: 'laugh', right: 'reach', left: 'reach' }), 3, top - 13);
}

/** Everybody sings, and one waits for the only note there is for the triangle. */
function music(q: Room): void {
  const { back, mid, parts, late, r } = q; shell(q, 3, 58, 42, 'barrel'); pane(q, 45, top - 36, 11, 15);
  mid.rect(7, top - 24, 14, 25, KRAFT[1])
    .rect(7, top - 25, 15, 2, KRAFT[2]).rect(9, top - 21, 9, 8, KRAFT[2]).rect(20, top - 12, 6, 3, KRAFT[2]).hline(20, top - 12, 6, WHITE)
    .set(21, top - 12, INK).set(23, top - 12, INK).rect(22, top - 9, 2, 9, KRAFT[1]).rect(18, top - 19, 5, 4, WHITE);
  put(back, ['.cc....', 'ccccc.c', 'cwcccc.'], { c: STEEL, w: WHITE }, 9, top - 29); // it is warm up there
  const t = who(r, pick(r, [OUTFITS[0], OUTFITS[3], OUTFITS[1]]), r() < 0.4 ? OLD : {});
  mid.rect(28, top - 5, 9, 2, BRICK[1]).vline(29, top - 3, 4, KRAFT[0]).vline(35, top - 3, 4, KRAFT[0]);
  parts.push({ type: 'bob', px: beside(t, pick(r, ['bun', 'bare'] as const), [[-1, -1], [-2, -1], [-3, -2], [-4, -2]]), x: 22, y: top - 20, dur: 0.9 });
  const first = r() < 0.5; [0, 1].forEach((i) => parts.push({
    type: 'bob', px: anyKid(r, { face: i === (first ? 0 : 1) ? 'laugh' : 'up', left: 'hold', right: 'hold' }), x: 38 + i * 9, y: top - 13 - i,
    dur: T(1.1 + i * 0.3), delay: -0.3 * i,
  }));
  const tri = child(who(r, pick(r, OUTFITS)), { head: 'cap', body: 'tee', face: 'smile', left: 'up', right: 'fore', over: (p) => p.set(0, 4, KRAFT[0]) });
  const w = new Px(18, 22); lay(w, tri, 5, 7); w.line(4, 6, 1, 12, STEEL).line(4, 6, 7, 12, STEEL).hline(1, 12, 6, STEEL).vline(4, 4, 2, KRAFT[1]).vline(17, 14, 5, STEEL);
  parts.push({ type: 'hop', px: w, x: 24, y: top - 20, dur: 5.6 }); // now?
  rises(late, r, [one(NOTE[0], { a: SLATE[1] }), one(NOTE[1], { a: SUN[0] }), one(NOTE[0], { a: BRICK[1] })], 22, top - 27, 24, 6, 6);
}

/** One teacher, three opinions. */
function easels(q: Room): void {
  const { back, thread, mid, front, parts, r } = q; shell(q, 2, 62, 48, 'saw');
  const t = who(r, pick(r, [OUTFITS[3], OUTFITS[0], OUTFITS[2]]), { e: pick(r, ['#5B4030', '#A0714A', GREY]) }),
    sit = seated(t, 'bun', 'smile', (p) => { glasses(p, 3, 8); bloom(p, HEAD5, 7, 13); });
  mid.rect(5, top - 5, 13, 3, KRAFT[2]).vline(6, top - 2, 3, KRAFT[1]).vline(16, top - 2, 3, KRAFT[1]); parts.push({ type: 'sway', px: sit, x: 4, y: top - 21, amp: 1, dur: 5 });
  const canvas = (x: number, y: number, k: number) => {
    mid.line(x + 6, y - 3, x + 1, top, KRAFT[1]).line(x + 6, y - 3, x + 11, top, KRAFT[1]).rect(x - 1, y + 14, 15, 1, KRAFT[1]); front.rect(x, y, 13, 14, WHITE);
    if (k === 0) front.disc(x + 6.5, y + 6, 4, SUN[3])
      .disc(x + 6.5, y + 2, 2, t.e).rect(x + 4, y + 5, 2, 2, INK).rect(x + 8, y + 5, 2, 2, INK).hline(x + 4, y + 8, 5, BRICK[1])
      .set(x + 3, y + 7, BRICK[1]).set(x + 9, y + 7, BRICK[1]).vline(x + 6, y + 10, 4, t.j).hline(x + 3, y + 11, 7, t.j); // aged five
    else if (k === 1) front.rect(x + 2, y + 2, 5, 9, SUN[2])
      .rect(x + 7, y + 3, 4, 8, BLUE[2]).rect(x + 6, y + 1, 4, 3, BRICK[1]).rect(x + 3, y + 4, 2, 2, INK).rect(x + 8, y + 7, 2, 2, INK)
      .line(x + 6, y + 4, x + 4, y + 9, SLATE[0]).rect(x + 5, y + 10, 5, 2, SLATE[2]); // has been to a museum
    else {
      for (const X of [x + 1, x + 7]) front.disc(X + 2.5, y + 6.5, 3, KRAFT[0]).disc(X + 2.5, y + 6.5, 2, BLUE[3]).set(X + 2, y + 6, INK);
      front.hline(x + 5, y + 6, 3, KRAFT[0]).rect(x + 5, y + 1, 4, 2, t.e).hline(x + 4, y + 12, 5, BRICK[1]);
    } // it is mostly the glasses
  };
  const order = shuffled(r, [0, 1, 2]); [[20, 0], [35, -3], [50, 1]].forEach(([x, dy], i) => { canvas(x - 1, top - 30 + dy, order[i]); });
  front.outline(line);
  for (const [i, x] of [[0, 23], [1, 47]]) {
    const smock = who(r, [WHITE, KRAFT[4], BRICK[1], BLUE[1], BLUE[0]], { t: [SUN[1], BRICK[1]][i] }), p = child(smock, {
      head: i ? 'tails' : 'bare', body: 'dress', face: 'up', right: 'up',
      over: (s) => { s.set(4, 11, BRICK[1]).set(7, 12, SLATE[2]).set(6, 11, SUN[1]); },
    });
    p.vline(11, 4, 3, KRAFT[0]).set(11, 3, [BRICK[1], SLATE[1]][i]); parts.push({ type: 'bob', px: i ? p : flipped(p), x, y: top - 13, dur: T(1.8 + i * 0.7) });
  }
  for (const [x, c] of [[19, BRICK[1]], [21, SUN[1]], [40, SLATE[2]], [44, BRICK[1]], [43, SUN[1]], [58, BLUE[1]]] as const) thread.hline(x, top + (x % 2), 2, c);
  back.rect(4, top - 42, 9, 9, KRAFT[4]).sprite(['..a..', '.aba.', '..a..', '..g..', '.gg..'], { a: SUN[1], b: SEED[1], g: LEAF[1] }, 6, top - 40);
}

/** The big lecture theatre: folding seats up to the ceiling, a slide that was not meant for the lecture. */
function lecture(q: Room): void {
  const { back, thread, mid, front, parts, late, r } = q; shell(q, 3, 74, 62, 'flat'); lamp(q, 34, top - 62, 5); lamp(q, 58, top - 62, 5);
  // the screen, and the cat of the professor on it
  back.rect(7, top - 50, 25, 19, WHITE).hline(6, top - 51, 27, STEEL).rect(8, top - 49, 23, 17, BLUE[3]).rect(8, top - 38, 23, 6, KRAFT[4]);
  thread.sprite([
    '.c.....c......', '.cc...cc......', '.ccccccc......', '.ckccckc....cc', '.cccpccc.....c', '..ccccccccc..c', '..cwwcccccccc.', '..cwwccccccc..',
    '..cc.cc.cc.cc.',
  ], { c: [STEEL, SUN[1], KRAFT[1]][q.look % 3], k: INK, p: BRICK[2], w: WHITE }, 12, top - 45);
  for (let y = 0; y < 16; y++) for (let x = 32 + y; x < 47; x++) if (y > 2 && (x + y) % 2 && x - 32 > y * 1.4) thread.set(x, top - 50 + y, '#FFF3C466');
  const prof = who(r, pick(r, [OUTFITS[0], OUTFITS[5], OUTFITS[4]]), r() < 0.5 ? OLD : {}),
    p = grown(prof, {
      head: pick(r, HEADS_OF), body: 'shirt', face: 'smile', left: 'up', right: 'hip', extra: (s) => s.line(1, 6, 0, 1, KRAFT[0]),
    }); glasses(p, 3, 8); parts.push({ type: 'pace', px: p, x: 14, y: top - 16, dur: 6 });
  mid.rect(8, top - 10, 7, 11, KRAFT[2]).rect(6, top - 11, 11, 2, KRAFT[3]).rect(9, top - 7, 5, 5, KRAFT[1]); put(front, HEAD5, BLOOM, 9, top - 17); front.vline(11, top - 13, 2, LEAF[0]);
  // the steps, each with its row of seats
  for (let i = 0; i < 4; i++) {
    const x = 32 + i * 11, y = top - 5 - i * 8; mid.rect(x, y + 1, 75 - x, i ? 8 : 5, i % 2 ? KRAFT[3] : KRAFT[4]).hline(x, y + 1, 75 - x, KRAFT[2]).set(x + 1, y + 4, SUN[1]);
    if (r() < 0.8 || i === 3) { // somebody sits there
      const k = who(r, pick(r, OUTFITS)), s = seated(k, pick(r, ['bare', 'bun', 'cap', 'bare', 'knit'] as const), pick(r, ['smile', 'up', 'smile'] as const));
      if (i === (q.look % 3) + 1) { const z = s.get(5, 8) ? 8 : 7; for (const X of [5, 9]) s.set(X, z - 1, k.s).set(X, z, '#8A5C48'); } // was up late
      front.rect(x + 1, y - 8, 9, 8, SLATE[1]).rect(x + 2, y - 7, 7, 6, SLATE[2]); parts.push({ type: i % 2 ? 'bob' : 'sway', px: s, x: x - 2, y: y - 17, amp: 1, dur: T(3 + r() * 3) });
      if (i === 2) late.push({
        type: 'sway', px: framed(['wwwwww', 'wbbbbw', 'wbbbbw', 'wwwwww', '.wwww.'], { w: STEEL, b: BLUE[3] }), x: x + 1, y: y - 7, amp: 0, dur: 4,
      }); // taking notes, or so it looks
    } else { front.rect(x + 1, y - 8, 9, 5, SLATE[1]).rect(x + 2, y - 7, 7, 3, SLATE[2]).rect(x + 1, y - 3, 9, 2, SLATE[2]).rect(x + 2, y - 1, 1, 2, STEEL).rect(x + 8, y - 1, 1, 2, STEEL); }
  }
  front.outline(line);
}

/** The vaulting horse is soft, the morning was long. */
function gym(q: Room): void {
  const { back, thread, mid, front, parts, late, r } = q; shell(q, 3, 54, 46, 'barrel');
  for (let y = top - 38; y < top - 4; y += 5) back.hline(7, y, 13, KRAFT[2]); back.vline(6, top - 41, 42, KRAFT[1]).vline(20, top - 41, 42, KRAFT[1]);
  back.rect(43, top - 42, 11, 8, WHITE)
    .rect(46, top - 39, 5, 3, BRICK[2]); thread.hline(45, top - 33, 7, BRICK[1]); for (let y = 0; y < 5; y++) for (let x = 0; x < 6 - (y >> 1); x++) if ((x + y) % 2 === 0) thread.set(46 + x, top - 32 + y, '#C9BFAE'); // a hoop
  mid.rect(24, top - 17, 25, 6, KRAFT[2])
    .hline(24, top - 17, 25, KRAFT[3]).hline(26, top - 11, 21, KRAFT[1]); for (const x of [27, 44]) mid.line(x, top - 10, x + (x < 35 ? -3 : 3), top, KRAFT[1]);
  // asleep on it, whistle in the mouth
  const c = who(r, [SLATE[2], SLATE[1], WHITE, SLATE[1], SLATE[0]], { h: BRICK[1], H: BRICK[0], a: WHITE }), z = new Px(30, 12);
  z.sprite([
    '..eeee....................', '.eeesse...................', 'eeeskss.jjjjjjjjjj........', 'eeesssssjjwjjjjjjJppppppp.',
    'eeesscsjjjwjjjjjJJpppppppb', '..essss.JJJJJJJJJJPPPPPPPb',
  ], { ...c, k: '#8A5C48' }, 1, 4)
    .outline(line); z.rect(7, 6, 2, 2, SUN[2]).set(9, 6, SUN[0]);
  parts.push({ type: 'sway', px: z, x: 22, y: top - 27, amp: 1, dur: 3.4 }); mid.vline(36, top - 17, 9, c.j).set(36, top - 8, c.s);
  rises(late, r, [one(NOTE[0], { a: SUN[0] }), one(['.aaa.', 'a...a', 'a...a', 'a...a', '.aaa.'], { a: '#A9BDB4' })], 26, top - 31, 13, -3, 4.4);
  // on tiptoe
  const hush = anyKid(r, { face: 'up', left: 'hold' }), other = anyKid(r, { face: 'laugh', right: 'high' }); parts.push({ type: 'pace', px: hush, x: 7, y: top - 13, dur: 4.4 }, { type: 'sway', px: other, x: 46, y: top - 13, amp: 1, dur: 2.2 });
  for (const [x, y, k] of [[27, -2, SUN[1]], [33, -2, BRICK[1]], [30, -6, BLUE[1]]] as const) front.disc(x + 0.5, top + y + 0.5, 2.6, k)
    .line(x - 1, top + y, x + 2, top + y + 1, KRAFT[5]); front.outline(line);
}

/** The door of the cage is open. */
function pets(q: Room): void {
  const { back, thread, mid, front, parts, r } = q; shell(q, 3, 46, 38, 'gable'); pane(q, 8, top - 34, 13, 12);
  mid.rect(26, top - 14, 20, 15, KRAFT[3])
    .rect(25, top - 15, 22, 2, KRAFT[2]).vline(35, top - 12, 12, KRAFT[1]).rect(28, top - 11, 6, 5, SLATE[3]).rect(37, top - 11, 6, 5, SUN[3])
    .rect(28, top - 5, 6, 5, BRICK[2]).rect(37, top - 5, 6, 5, KRAFT[4]);
  back.rect(29, top - 26, 15, 11, KRAFT[5]); for (let x = 29; x < 44; x += 2) thread.vline(x, top - 26, 11, STEEL); thread.hline(29, top - 26, 15, STEEL)
    .hline(29, top - 16, 15, STEEL).disc(39.5, top - 20, 3, SUN[1]).disc(39.5, top - 20, 2, KRAFT[5]).rect(26, top - 24, 4, 8, KRAFT[5])
    .vline(26, top - 24, 8, STEEL).hline(26, top - 24, 3, STEEL).hline(26, top - 17, 3, STEEL);
  // there it goes, and there go the others
  const ham = new Px(11, 8).sprite(['.a....a..', '.oooooop.', 'owoookowp', 'owwoooow.', '.p.p.p.p.'], { o: SUN[1], a: BRICK[2], w: WHITE, k: INK, p: BRICK[2] }, 1, 1).outline(line);
  parts.push({ type: 'cross', px: ham, x: 20, y: top - 6, from: -16, to: 20, rise: 0, dur: 7, delay: T(-r() * 6) });
  const run = child(who(r, pick(r, OUTFITS)), {
    head: 'cap', body: 'tee', face: 'laugh', right: 'fore', beside: 9,
    extra: (p) => p.line(12, 11, 16, 7, KRAFT[1]).line(17, 3, 20, 7, WHITE).line(17, 3, 15, 8, WHITE).line(15, 8, 20, 7, KRAFT[1]),
  });
  parts.push({ type: 'pace', px: run, x: 5, y: top - 13, dur: 2.2 }); lay(front, anyKid(r, { face: 'up', left: 'high', right: 'high' }), 36, top - 13);
}

/** Who has come to visit was once this high. */
function gate(q: Room): void {
  const { back, thread, mid, front, parts, r } = q;
  for (const x of [5, 43]) {
    mid.rect(x - 1, top - 30, 7, 31, KRAFT[3]).rect(x - 2, top - 32, 9, 3, KRAFT[2]);
    for (let y = 0; y < 28; y += 4) mid.hline(x - 1, top - 27 + y, 7, KRAFT[2]).set(x + ((y >> 2) % 2 ? 1 : 4), top - 25 + y, KRAFT[2]);
    bloom(front, HEAD9, x + 2, top - 37);
  }
  for (let i = 0; i <= 32; i++) { const y = top - 34 - Math.round(7 * Math.sin((i / 32) * Math.PI)); back.vline(8 + i, y, 2, SLATE[1]); if (i % 4 === 2) back.set(8 + i, y - 1, SLATE[1]); }
  bloom(front, HEAD7, 24, top - 42); for (const x of [18, 30]) front.sprite(['.g', 'gg', 'g.'], BLOOM, x, top - 41);
  const old = who(r, pick(r, [OUTFITS[1], OUTFITS[5], OUTFITS[0]]), OLD),
    t = grown(old, { head: pick(r, ['bun', 'bare'] as const), body: 'shirt', face: 'laugh', left: 'out', right: 'down' }); glasses(t, 3, 7);
  parts.push({ type: 'bob', px: t, x: 27, y: top - 16, dur: 2.4 });
  // with a baby in front, who has got hold of the flower
  const big = who(r, pick(r, OUTFITS.slice(2, 5))), p = grown(big, {
    head: pick(r, ['bare', 'cap', 'bun'] as const), body: 'tee', face: 'laugh', left: 'wave', right: 'hold',
    over: (s) => { s.rect(6, 11, 5, 4, WHITE).rect(6, 10, 5, 3, big.s).hline(6, 10, 5, big.e).set(7, 11, INK).set(9, 11, INK); },
  });
  parts.push({ type: 'sway', px: p, x: 10, y: top - 16, amp: 1, dur: 2.8 });
  // what the teacher sees: the same one, twenty years ago, tooth missing
  back.ellipse(23.5, top - 25, 8, 6.5, WHITE); for (const [x, y, s] of [[30, -18, 1.4], [32, -16, 0.9]]) back.disc(x, top + y, s, WHITE);
  thread.sprite(['.eeeee.', 'eeeeeee', 'esssses', '.sksks.', '.csssc.', '..wrw..', '.jjjjj.'], { ...big, r: '#B4525F' }, 20, top - 29);
}

/** Reading under the plane tree. Everything that was thrown this year is up in it. */
function tree(q: Room): void {
  const { mid, front, parts, late, r } = q, cx = 24;
  for (let y = 0; y < 44; y++) mid.hline(cx - 3 - (y > 38 ? y - 38 : 0), top - 43 + y, 6 + (y > 38 ? 2 * (y - 38) : 0), KRAFT[2])
    .vline(cx + 2, top - 43 + y, 1, KRAFT[1]); for (let y = 0; y < 40; y += 5) mid.rect(cx - 2 + ((y * 3) % 4), top - 40 + y, 2, 3, KRAFT[4]);
  const nz = noise2(Math.floor(r() * 999)), leaf = (x: number, y: number) => { const n = nz(x / 3.4, y / 3); return n > 0.6 ? SLATE[3] : n > 0.38 ? '#93AFA2' : SLATE[2]; };
  const blobs = [
    [0, -62, 13], [-13, -53, 10], [12, -54, 10.5], [-3, -48, 11], [18, -46, 6], [-19, -46, 5.5],
  ].map(([x, y, s]) => [
    cx + x + Math.floor(r() * 3) - 1, top + y + Math.floor(r() * 3) - 1, s,
  ]); for (const [x, y, s] of blobs) front.ellipse(x, y, s, s * 0.82, leaf); front.outline(() => SLATE[1]);
  for (const [x, y, f] of [[-14, -58, 0], [9, -64, 1], [15, -50, 0]] as const) lay(front, framed(['ww....', '.wwww.', '..wwww', '...ww.'], { w: WHITE }, Boolean(f)), cx + x, top + y);
  put(front, ['.yyy.', 'yyyyy', 'yyyyy', '.yyy.'], { y: SUN[1] }, cx - 6, top - 67);
  const t = who(r, pick(r, OUTFITS.slice(0, 4)), r() < 0.35 ? OLD : {}); mid.rect(29, top - 5, 17, 2, KRAFT[2]).vline(31, top - 3, 4, KRAFT[1]).vline(43, top - 3, 4, KRAFT[1]);
  const p = seated(t, pick(r, HEADS_OF), 'smile'); p.sprite(COVER, { w: WHITE, b: BRICK[1], B: BRICK[0] }, 4, 12); glasses(p, 3, 8); parts.push({ type: 'sway', px: p, x: 30, y: top - 21, amp: 1, dur: 4 });
  // one listens, one is on the way up
  const l = anyKid(r, { left: 'hold', right: 'hold', face: 'up' }), c = anyKid(r, { left: 'high', right: 'high', face: 'up', body: 'tee' }); lay(front, l, 6, top - 13); parts.push({ type: 'bob', px: c, x: cx - 8, y: top - 34, dur: 1.8 });
  for (let i = 0; i < 2; i++) late.push({
    type: 'drop', px: one(['.a', 'ab'], { a: SLATE[2], b: SLATE[3] }), x: cx - 14 + i * 24, y: top - 42, fall: 40, drift: i ? 7 : -6,
    dur: T(6 + r() * 3), delay: T(-r() * 6),
  });
}

const DOG = { c: KRAFT[2], C: KRAFT[1], k: INK, w: WHITE, r: BRICK[1] };
/** This time it is true. */
function dog(q: Room): void {
  const { mid, thread, parts, r } = q;
  mid.rect(3, top - 11, 14, 12, BRICK[1]).rect(7, top - 7, 6, 8, SEED[0]); for (let k = 0; k < 7; k++) mid.hline(1 + k, top - 12 - k, 18 - 2 * k, k % 2 ? SLATE[2] : SLATE[1]);
  const d = new Px(20, 13).sprite([
    '...CC..C..........', '..cccccCC.......cc', '.ckccccCC......cc.', 'kccccccCcccccccc..', '.wwwcccccccccccc..', 'wwwwwcccccccccccc.',
    '.ww..ccwwwwwccccc.', 'w....cc.cc..cc.cc.', '.....cc.cc..cc.cc.',
  ], DOG, 1, 2)
    .outline(line); d.set(1, 9, BLUE[2]).set(4, 7, BLUE[2]);
  parts.push({ type: 'sway', px: d, x: 11, y: top - 10, amp: 1, dur: 1.2 });
  for (const [x, w] of [[2, 3], [7, 2], [10, 2], [14, 3], [29, 2]]) thread.hline(x, top + (x % 3), w, WHITE).set(x, top + 1 + (x % 3), '#C9BFAE');
  const c = child(who(r, pick(r, OUTFITS)), { head: pick(r, KIDS), body: 'tee', face: 'up', left: 'out', right: 'wave' }); parts.push({ type: 'hop', px: c, x: 26, y: top - 13, dur: 3.2 });
}

/** They were seeds in spring. One has turned to look who is coming. */
function garden(q: Room): void {
  const { back, mid, front, parts, late, r } = q, tall = shuffled(r, [44, 35, 50, 28]);
  mid.rect(12, top - 3, 23, 4, KRAFT[1]).hline(12, top - 3, 23, KRAFT[2]);
  tall.slice(0, 3)
    .forEach((n, i) => {
      const x = 15 + i * 8, head = new Px(13, 13);
      back.vline(x, top - n, n - 2, LEAF[0]).vline(x + 1, top - n, n - 2, LEAF[1]);
      for (let y = 8; y < n - 8; y += 9) back.sprite(['.gg', 'ggg', 'gg.'], { g: (y + i) % 2 ? LEAF[1] : LEAF[2] }, x + 2, top - y - 3)
        .sprite(['gg.', 'ggg', '.gg'], { g: LEAF[1] }, x - 3, top - y + 1);
      bloom(head, HEAD9, 6, 6);
      if (i === 1) head.set(5, 5, WHITE).set(7, 5, WHITE).set(6, 7, SUN[2]);
      parts.push({ type: 'sway', px: head, x: x - 6, y: top - n - 6, amp: i === 1 ? 2 : 1, dur: T(3 + r() * 2) });
    });
  const g = who(r, [BLUE[1], BLUE[0], WHITE, KRAFT[1], KRAFT[0]], {
    h: KRAFT[4], H: KRAFT[3], t: BRICK[1], ...(r() < 0.6 ? OLD : {}),
  }), p = grown(g, {
    head: 'straw', body: 'apron', face: 'up', right: 'fore', left: 'hip', beside: 7,
    extra: (s) => s.sprite(['.a.....', 'aaaa.aa', 'aaaaa..', 'aaaa...'], { a: STEEL }, 14, 9),
  });
  lay(front, p, 0, top - 16); for (let i = 0; i < 3; i++) late.push({
    type: 'drop', px: one(['a', 'a'], { a: BLUE[2] }), x: 20 + i, y: top - 8, fall: 6, drift: 1 + i, dur: 1.2, delay: T(-i * 0.4),
  });
}

/** On the way home, or trying to see the way home. */
function bicycle(q: Room): void {
  const { parts, r } = q, p = new Px(34, 34), t = who(r, pick(r, [OUTFITS[3], OUTFITS[0], OUTFITS[1]]), r() < 0.4 ? OLD : {});
  for (const x of [8, 25]) for (let j = -5; j <= 5; j++) for (let i = -5; i <= 5; i++) if (Math.abs(Math.hypot(i, j) - 4.6) < 0.7) p.set(x + i, 27 + j, SLATE[0]);
  for (const x of [8, 25]) p.set(x - 1, 27, STEEL).set(x, 27, STEEL).line(x - 3, 25, x + 2, 30, KRAFT[3]).line(x + 2, 25, x - 3, 30, KRAFT[3]);
  p.line(8, 27, 13, 21, BRICK[1])
    .line(13, 21, 22, 21, BRICK[1]).line(13, 21, 17, 27, BRICK[1]).line(17, 27, 22, 21, BRICK[1]).line(8, 27, 17, 27, BRICK[1])
    .line(25, 27, 22, 18, BRICK[1]).hline(20, 17, 4, KRAFT[0]);
  lay(p, person(t, { head: 'bare', body: 'sit', face: 'smile', right: 'fore', line }), 8, 7); p.rect(1, 20, 8, 4, KRAFT[2]);
  for (const [x, y, h] of [[4, 14, HEAD7], [9, 9, HEAD5], [2, 9, HEAD5], [6, 18, HEAD5], [26, 13, HEAD7], [22, 10, HEAD5], [29, 18, HEAD5]] as const) bloom(p, h, x, y);
  parts.push({ type: 'pace', px: p, x: 0, y: top - 32, dur: 3.4 });
}
/** What stands in a yard: a bench and a satchel, sunflowers, a board with drawings on it, a hedge with a bird. */
function bench({ mid, front, parts, look, r }: Room): void {
  if (look % 4 === 1) for (const [x, n, h] of [[5, 22, HEAD9], [12, 14, HEAD7]] as const) {
    mid.vline(x, top - n, n + 1, LEAF[0]).sprite(['gg.', '.gg'], { g: LEAF[1] }, x - 3, top - 7).sprite(['.gg', 'gg.'], { g: LEAF[1] }, x + 1, top - 10);
    bloom(front, h, x, top - n - 2 + Math.floor(r() * 3));
  }
  else if (look % 4 === 2) {
    mid.vline(3, top - 20, 21, KRAFT[1]).vline(14, top - 20, 21, KRAFT[1]).rect(1, top - 23, 16, 14, KRAFT[3]).rect(0, top - 25, 18, 2, SLATE[1]);
    front.rect(3, top - 21, 5, 6, WHITE)
      .rect(4, top - 20, 3, 3, SUN[2]).rect(10, top - 20, 5, 5, WHITE).rect(11, top - 19, 3, 2, BLUE[1]).rect(5, top - 14, 6, 4, WHITE)
      .rect(6, top - 13, 2, 2, BRICK[1]).set(9, top - 12, LEAF[1]);
  }
  else if (look % 4 === 3) {
    const nz = noise2(look + 5), leaf = (x: number, y: number) => (y > top ? null : nz(x / 2.6, y / 2.2) > 0.55 ? SLATE[3] : nz(x / 3 + 9, y / 3) > 0.6 ? '#93AFA2' : SLATE[2]);
    mid.ellipse(5.5, top - 5, 5, 6, leaf).ellipse(12.5, top - 4, 4.8, 5.4, leaf).ellipse(9, top - 2, 7.6, 4, leaf);
    parts.push({ type: 'hop', px: framed(['.bb..', 'bkbb.', 'ybbbb', '.ww..'], { b: BLUE[1], k: INK, y: SUN[1], w: WHITE }, r() < 0.5), x: 3, y: top - 16, dur: T(3 + r() * 2) });
  }
  else {
    mid.rect(1, top - 6, 16, 2, KRAFT[2]).rect(1, top - 11, 16, 2, KRAFT[2]).vline(3, top - 11, 12, KRAFT[1]).vline(14, top - 11, 12, KRAFT[1]);
    put(front, ['.ss.', 'aaaa', 'abba', 'aaaa'], { s: KRAFT[0], a: BRICK[1], b: SUN[2] }, 5, top - 10);
  }
}
type Act = 'office' | 'lab' | 'globe' | 'music' | 'easels' | 'lecture' | 'gym' | 'pets' | 'gate' | 'tree' | 'dog' | 'garden' | 'bicycle' | 'bench';
const PLACES: Record<Act, [width: number, draw: (q: Room) => void]> = {
  office: [60, office], lab: [62, lab], globe: [52, globe], music: [64, music], easels: [66, easels], lecture: [80, lecture], gym: [60, gym],
  pets: [52, pets], gate: [51, gate], tree: [50, tree], dog: [40, dog], garden: [38, garden], bicycle: [36, bicycle], bench: [19, bench],
};
const INSIDE: Act[] = ['office', 'lab', 'globe', 'music', 'easels', 'lecture', 'gym', 'pets'], OUTSIDE: Act[] = ['gate', 'tree', 'dog', 'garden', 'bicycle'];

/* ---------------------------------------------------------- the blackboard */
/** Half of the big classroom; the blackboard inside its frame, and the ledge the chalk lies on. */
const HALF = 52, BOARD = { x: -44, y: 27, w: 88, h: 38 }, LEDGE = BOARD.y + BOARD.h, SEA = 26, WATER = 65, PAD = 27;
/** Where the big classroom stands. What is behind it has to know. */
const middle = (w: number, r: Dice): number => clampI(w * (0.26 + r() * 0.46), HALF, Math.max(HALF, w - HALF));
/** Chalk does not take everywhere. */
const grain = (p: Px): Px => { for (let y = 0; y < p.h; y++) for (let x = 0; x < p.w; x++) if (p.get(x, y) === CHALK && (x * 7 + y * 13) % 9 === 0) p.set(x, y, DUST); return p; };
const HOLE = '#3F5A50'; // where the board looks through
const C: Pal = { w: CHALK, y: YELLOW, r: ROSE, d: '#F7FAF380', k: HOLE };

/** The things somebody has drawn at the left, and nobody has rubbed out: every class has its own two. */
const DOODLES: Rows[] = [
  ['....ww......', '...w..w.....', '..w....w....', '.w......w...', 'wwwwwwwwww..', '.w.ww...w...', '.w.ww.r.w.w.', '.w....r.wwyw', '.wwwwwwww.w.'], // home
  ['w...........', 'w.......yy..', 'w......y..y.', 'w.....y....y', 'w.y..y......', 'wy.yy.......', 'w...........', 'wwwwwwwwwwww'], // it goes up in the end
  ['.....w......', '....w.w.....', '...w...w....', '..w..r..w...', '.w..r.r..w..', 'w..r...r..w.', 'wwwwwwwwwwww'], // one in the other
  ['..yy....rr..', '.y..y..r..r.', '.y..y..r..r.', '..yy....rr..', '.wwww..wwww.', '..ww....ww..', '..wwwwwww...', '..w.w..w.w..'], // two who are friends
  ['....yyy.....', '..yy...yy...', '.y..www..y..', '.y.w.y.w.y..', '.y..www..y..', '..yy...yy...', '....yyy.....'], // round and round
];
const CLOUD: Rows = ['...www.....', '..w...ww...', '.w......ww.', 'w.........w', '.wwwwwwwww.'],
  BOAT: Rows = ['.....r.....', '....rrr....', '...rrrrr...', 'rr.rrrrr.rr', '.rrrrrrrrr.', '..rrrrrrr..'];
const DUCK: Rows = ['..yyy....', '.yykyy...', 'rryyyy..y', '..yyyyyyy', '..yyyyyyy', '...yyyyy.'];
/** The classroom, its long blackboard and what stands still on it; `x` is the middle. */
function classroom(q: Room): void {
  const { back, thread, mid, front, parts, r, look } = q, x = HALF, bx = x + BOARD.x, by = BOARD.y, nz = noise2(Math.floor(r() * 999));
  const t = x + (look % 2 ? 30 : -31); shell(q, 2, 100, top - 21, 'flat', t);
  // the bell, in a little house of its own
  back.rect(t - 7, 8, 2, 10, KRAFT[2])
    .rect(t + 6, 8, 2, 10, KRAFT[2]).rect(t - 8, 16, 17, 2, KRAFT[2]); for (let k = 0; k < 7; k++) back.hline(t - 10 + k, 7 - k, 21 - 2 * k, k % 3 === 0 ? SLATE[1] : SLATE[2]);
  parts.push({
    type: 'sway', px: framed(['...s...', '..yyy..', '.yYYyy.', '.yYyyy.', '.yYyyy.', 'yyyyyyy', '...s...'], { s: KRAFT[0], y: SUN[1], Y: SUN[3] }),
    x: t - 4, y: 7, amp: 2, dur: 1.6,
  });
  // the board
  mid.rect(bx - 2, by - 2, BOARD.w + 4, BOARD.h + 2, KRAFT[2])
    .hline(bx - 2, by - 2, BOARD.w + 4, KRAFT[3]).rect(bx - 4, LEDGE, BOARD.w + 8, 2, KRAFT[3]).hline(bx - 4, LEDGE + 1, BOARD.w + 8, KRAFT[1]);
  for (let j = 0; j < BOARD.h; j++) for (let i = 0; i < BOARD.w; i++) {
    const n = nz((i + j * 1.6) / 15, (j - i * 0.2) / 7);
    mid.set(bx + i, by + j, j === 0 || i === 0 ? SLATE[0] : n > 0.62 ? '#6E9082' : n > 0.34 ? '#658779' : '#5E8072');
  }
  const on = (rows: Rows, i: number, j: number) => lay(thread, grain(new Px(16, 14).sprite(rows, C, 0, 0)), bx + i, by + j);
  on(pick(r, DOODLES), 3 + Math.floor(r() * 3), 3 + Math.floor(r() * 3)); on(CLOUD, 38 + Math.floor(r() * 12), 2 + Math.floor(r() * 3));
  for (let i = 0; i < 13; i++) thread.set(bx + PAD - 6 + i, by + 16 - Math.round(3 * Math.sin((i / 12) * Math.PI)), CHALK); // the hill the rocket starts from
  // stubs of chalk, a sponge
  for (const [i, c] of [[70, WHITE], [75, YELLOW], [79, ROSE]] as const) front.rect(bx + i, LEDGE - 1, 3, 1, c); front.rect(bx + 84, LEDGE - 3, 5, 3, SUN[2]).outline(line);
}

/** A sea for the lower right of the board: waves, fish that go about in it, a boat or something that is no boat. */
function sea(cx: number, r: Dice, look: number, dur: number, chase: [number, number]): Part[] {
  const X = cx + BOARD.x, Y = BOARD.y + SEA, out: Part[] = [];
  for (let k = 0; k < 3; k++) {
    const n = BOARD.w - WATER, p = new Px(n, 3);
    for (let i = 0; i < n; i++) { const q = (i + k * 2) % 6; p.set(i, q === 0 ? 0 : q === 1 || q === 5 ? 1 : 2, CHALK); }
    out.push({ type: 'frame', px: grain(p), x: X + WATER, y: Y - 1, of: k, n: 3, dur: 1.5 });
  }
  out.push({ type: 'bob', px: grain(new Px(14, 6).sprite(look % 2 ? DUCK : BOAT, C, 0, 0)), x: X + 68 + Math.floor(r() * 5), y: Y - 5, dur: 2.6 });
  const KIND: Rows[] = [['..www...w', '.wdddw.ww', 'wkdddddww', '.wdddw.ww', '..www...w'], ['.yy..y', 'ykyyyy', '.yy..y'], ['.rrr.r', 'rkrrrr', '.rrr.r']];
  [0, 1 + Math.floor(r() * 2)].forEach((k, i) => {
    const rows = KIND[k], w = rows[0].length, h = rows.length, make = (flip: boolean, wag: boolean) => {
      const p = new Px(w + 1, h).sprite(rows, C, 0, 0, { flip });
      if (wag) { const c = flip ? 0 : w - 1; for (let j = 0; j < h; j++) p.d[j * p.w + c] = null; }
      return grain(p);
    };
    const a = X + WATER + 1, b = X + BOARD.w - 2 - w, y = Y + 2 + i * 6, beats: [number, number, number, number][] = [];
    let x = a + Math.floor(r() * (b - a)), d = r() < 0.5 ? -1 : 1, at = 0, up = 0; const x0 = x;
    for (let n = 0; at < dur * 1000 - 700; n++) {
      const scared = at > chase[0] + i * 260 && at < chase[1]; if (x <= a) d = 1; else if (x >= b) d = -1; else if (n % 37 === 30 && !scared) d = -d;
      if (dur * 1000 - at < Math.abs(x - x0) * 210 + 900) d = Math.sign(x0 - x) || d; if (dur * 1000 - at < 9000 && x === x0) break; // back to where it was, for the next time round
      beats.push([Math.round(at), x, y - up, (d > 0 ? 2 : 0) + (n % 2)]); x += d; up = scared ? (n % 3 === 0 ? 1 : 0) : 0; at += scared ? 70 : 210 + (n % 5) * 14;
    }
    out.push(act([make(false, false), make(false, true), make(true, false), make(true, true)], inOrder(beats), dur));
  });
  return out;
}

/* ---- the flower, and who was under it */
const MATE = { w: 27, h: 24, x: 13, y: 23 };
const BIG: Rows = [
  '....y.y....', '..y.yyy.y..', '..yy...yy..', '.yy.....yy.', '..y.w.w.y..', '.yy.....yy.', '..y.....y..', '.yy.....yy.', '..yy...yy..',
  '..y.yyy.y..', '....y.y....',
], SEEDS = '#D9B878', TINY: Rows = ['.y.y.', 'yy.yy', '.w.w.', 'yy.yy', '.y.y.'];
const mate = (draw: (p: Px) => void): Px => { const p = new Px(MATE.w, MATE.h); draw(p); return grain(p); };
/** The flower in the making: step 1 to 6. In the last ones the middle of it has eyes. */
function flower(p: Px, step: number, eyes = false, low = 0): void {
  const y = MATE.y - low, n = [0, 5, 9, 11, 11, 11, 11][step], cy = y - 15;
  p.vline(13, y - n, n + 1, CHALK); if (step > 1) p.sprite(['.ww', 'w.w', 'ww.'], C, 14, y - 7); if (step > 2) p.sprite(['ww.', 'w.w', '.ww'], C, 10, y - 5);
  if (step > 3) for (let j = 0; j < 11; j++) for (let i = 0; i < 11; i++) {
    const c = BIG[j][i];
    if (c === '.' || (c === 'w' && !eyes)) continue;
    const ring = Math.abs(i - 5) + Math.abs(j - 5) < 6;
    if (ring || step > 5 || (step === 5 && i > 4)) p.set(8 + i, cy - 5 + j, C[c]);
  }
  if (step > 5) seeds(p, cy, eyes);
}
const seeds = (p: Px, cy: number, eyes: boolean): void => {
  for (let j = -2; j <= 2; j++) for (let i = -2; i <= 2; i++) if ((i + j) % 2 === 0 && Math.abs(i) + Math.abs(j) < 4 && !(eyes && j < 1)) p.set(13 + i, cy + j, SEEDS);
};
/** Clawd in chalk: only the outline. `hat`: the flower it grew. */
function crab(p: Px, how: Pose, { hat = false, down = 0, extra }: { hat?: boolean; down?: number; extra?: (p: Px, head: number) => void } = {}): void {
  const q = pose(how), head = how.legs === 'folded' ? 16 : 14, dx = MATE.x - MID, dy = MATE.y - 20 + down;
  for (let y = 0; y < q.h; y++) for (let x = 0; x < q.w; x++) {
    const c = q.get(x, y); if (!c || c.length > 7 || y + dy > MATE.y) continue;
    const inside = x > 6 && x < 14 && y > head && y < head + 4, eye = c !== '#D77757';
    p.set(x + dx, y + dy, eye ? HOLE : inside ? '#F7FAF380' : CHALK);
  }
  if (hat) {
    p.vline(13, head + dy - 2, 2, CHALK);
    for (let j = 0; j < 11; j++) for (let i = 0; i < 11; i++) { const c = BIG[j][i]; if (c !== '.' && c !== 'w') p.set(8 + i, head + dy - 13 + j, C[c]); }
    seeds(p, head + dy - 8, false);
  }
  extra?.(p, head + dy);
}
const dusty = (p: Px, list: [number, number, number][]): void => {
  for (const [x, y, s] of list) for (let j = -4; j <= 4; j++) for (let i = -4; i <= 4; i++) if (Math.hypot(i, j) <= s && x + i < MATE.w - 1 && x + i >= 0 && y + j >= 0
    && y + j <= MATE.y) p.set(x + i, y + j, (i + j) % 2 ? '#F7FAF3B0' : '#E4ECE5D0');
};
const mates = (): Record<string, Px> => {
  const o: Record<string, Px> = { none: mate(() => {}) }, add = (k: string, draw: (p: Px) => void) => { o[k] = mate(draw); }, hat = true;
  for (let i = 1; i < 7; i++) add(`f${i}`, (p) => flower(p, i)); add('eyes', (p) => flower(p, 6, true));
  const stick = (p: Px, x: number, y: number) => p.line(x, y, x - 2, y - 2, CHALK).line(x + 1, y, x - 1, y - 2, CHALK);
  add('rise0', (p) => { flower(p, 6, true); crab(p, {}, { down: 4 }); }); add('rise1', (p) => {
    flower(p, 4, true);
    for (let j = 0; j < 11; j++) for (let i = 0; i < 11; i++) if (BIG[j][i] === 'y') p.set(8 + i, 3 + j, YELLOW);
    crab(p, { left: 'out', right: 'out' }, { down: 2 });
    for (let y = 15; y < 20; y++) p.d[y * MATE.w + 13] = null;
  });
  add('still', (p) => crab(p, { look: -1 }, { hat })); add('ahead', (p) => crab(p, {}, { hat })); add('away', (p) => crab(p, { look: 1 }, { hat }));
  add('left', (p) => crab(p, { look: -1, left: 'up' }, { hat })); add('right', (p) => crab(p, { look: -1, right: 'up' }, { hat })); add('both', (p) => crab(p, { look: -1, left: 'out', right: 'out' }, { hat })); add('low', (p) => crab(p, { look: -1, legs: 'folded' }, { hat })); add('high', (p) => crab(p, { legs: 'air', left: 'out', right: 'out' }, { hat }));
  add('tongue', (p) => crab(p, { look: -1, left: 'up', right: 'up' }, { hat, extra: (s, h) => { s.rect(10, h + 3, 3, 1, CHALK).rect(10, h + 4, 2, 3, ROSE); } }));
  add('grab', (p) => crab(p, { look: -1, left: 'fore' }, { hat })); for (const i of [0, 1]) add(`draw${i}`, (p) => crab(p, { look: -1, left: i ? 'out' : 'fore' }, {
    hat, extra: (s, h) => stick(s, i ? 5 : 5, i ? h - 1 : h + 3),
  }));
  for (const i of [0, 1]) add(`ha${i}`, (p) => crab(p, { legs: i ? 'folded' : undefined, left: 'over', shut: true }, { hat, extra: (s, h) => { s.rect(12, h + 3, 3, 1, ROSE); } }));
  for (const i of [0, 1]) add(`run${i}`, (p) => crab(p, { look: 1, legs: i ? 'a' : 'b', left: 'up', right: 'up' }, { hat }));
  add('sham', (p) => { flower(p, 6); p.hline(9, MATE.y, 3, CHALK).hline(15, MATE.y, 3, CHALK); }); add('peep', (p) => flower(p, 6, true));
  add('rub0', (p) => { flower(p, 6, true); for (let y = 0; y < MATE.h; y++) for (let x = 0; x < 10; x++) p.d[y * MATE.w + x] = null; dusty(p, [[6, 18, 3], [8, 12, 2.6]]); });
  add('rub1', (p) => {
    flower(p, 6, true);
    for (let y = 11; y < MATE.h; y++) for (let x = 0; x < MATE.w; x++) if (x < 15 || y > 14) p.d[y * MATE.w + x] = null;
    for (let y = 0; y < 11; y++) for (let x = 0; x < 11; x++) p.d[y * MATE.w + x] = null;
    dusty(p, [[9, 19, 3.4], [15, 14, 3], [6, 12, 2]]);
  });
  add('rub2', (p) => {
    p.set(11, 7, CHALK).set(15, 7, CHALK).set(11, 8, CHALK).set(15, 8, CHALK);
    dusty(p, [[13, 18, 3.6], [18, 13, 3], [8, 14, 2.6], [17, 5, 2]]);
  }); add('rub3', (p) => dusty(p, [[13, 20, 2.6], [20, 16, 2], [6, 17, 1.6]]));
  // what is left of it
  const petals = (p: Px) => p.set(8, MATE.y, YELLOW)
    .set(9, MATE.y - 1, YELLOW).set(12, MATE.y, YELLOW).set(17, MATE.y - 1, YELLOW).set(18, MATE.y, YELLOW); add('petals', (p) => { petals(p); });
  // and again, in a hurry
  add('g1', (p) => {
    petals(p);
    p.hline(9, 17, 9, CHALK).vline(9, 17, 5, CHALK);
  }); add('g2', (p) => { petals(p); p.hline(9, 17, 9, CHALK).vline(9, 17, 5, CHALK).vline(17, 17, 5, CHALK).hline(9, 21, 9, CHALK); });
  add('g3', (p) => {
    p.hline(9, 17, 9, CHALK).vline(9, 17, 5, CHALK).vline(17, 17, 5, CHALK).hline(9, 21, 9, CHALK);
    for (const x of [9, 11, 15, 17]) p.vline(x, 22, 2, CHALK);
  }); add('blink', (p) => crab(p, { shut: true }));
  add('g', (p) => crab(p, {})); add('sulk', (p) => crab(p, { look: 1 }, { extra: (s, h) => {
    s.line(10, h - 2, 12, h - 1, CHALK).line(16, h - 2, 14, h - 1, CHALK);
  } })); add('sulkLow', (p) => crab(p, { look: 1, legs: 'folded' }, { extra: (s, h) => { s.line(10, h - 2, 12, h - 1, CHALK).line(16, h - 2, 14, h - 1, CHALK); } }));
  const gift = (k: string, how: Pose, dx: number, dy: number) => add(k, (p) => crab(p, how, { extra: (s) => { s.sprite(TINY, C, dx, dy).vline(dx + 2, dy + 5, 2, CHALK); } }));
  gift('hold', { right: 'up' }, 17, 9); gift('hug', { right: 'up', legs: 'folded' }, 17, 11); gift('give', { left: 'out', look: -1 }, 3, 9);
  add('glad', (p) => crab(p, { left: 'out', right: 'out' })); add('gladLow', (p) => crab(p, { left: 'out', right: 'out', legs: 'folded' })); add('gladHigh', (p) => crab(p, { left: 'out', right: 'out', legs: 'air' })); add('bye', (p) => crab(p, { left: 'up', look: -1 })); for (const i of [1, 2]) add(`sink${i}`, (p) => crab(p, { left: 'up', look: -1 }, { down: i * 3 }));
  return o;
};

/** A child from behind, 18 wide and 21 high, the feet on row 19: what is behind the back everybody can see but one. */
function pupil(pal: Who, head: 'bare' | 'buns' | 'cap' | 'tails', how: 0 | 1 | 2 | 3): Px {
  const p = new Px(18, 21), at = (rows: Rows, x: number, y: number) => p.sprite(rows, pal, x, y);
  at(head === 'cap' ? ['..hhh..', '.hhhhH.', 'hhhhhHH'] : head === 'buns' ? ['ee...ee', 'ee...ee', '..eee..'] : ['.......', '.......', '..eee..'], 5, 8)
    .sprite(['.eEEEe.', 'eEeeeee', 'seeeees', '.eeeee.'], { ...pal, E: mix(pal.e, WHITE, 0.2) }, 5, 11)
    .sprite(['..jjj..', '.jjjjJ.', '.jjjjJ.', '..p.p..', '..b.b..'], pal, 5, 15);
  if (head === 'tails') p.set(4, 13, pal.t).set(12, 13, pal.t).vline(3, 13, 4, pal.e).vline(13, 13, 4, pal.e);
  if (how < 2) p.set(5, 17, pal.s).set(11, 17, pal.s).set(5, 16, pal.j).set(11, 16, pal.J); else p.line(12, 15, 13, 11, pal.J).set(13, 10, pal.s).set(5, 17, pal.s).set(5, 16, pal.j);
  p.outline(line); if (how < 2) { p.vline(8, 17, 3, LEAF[0]); bloom(p, HEAD5, 8 + how, 16); } else { p.vline(13, 7, 5, LEAF[0]); bloom(p, HEAD5, 13, 5 - (how - 2)); }
  return p;
}

/**
 * The lesson. Clawd has the chalk and draws a sunflower; it is a good one. It opens its eyes: there is somebody under it,
 * in outline, and what Clawd does it does. It takes the chalk and gives Clawd a moustache. Clawd takes the duster. The
 * other runs through the sea and is a flower again when Clawd gets there. That does not help. And then it is quiet. So
 * Clawd draws it once more, and a flower for it to hold, and that one is for the teacher.
 */
function lesson(cx: number, r: Dice, look: number): Part[] {
  const P: Record<string, Pose | Px> = {}, FY = LEDGE - 1, START = cx - 30, HOME = cx - 15, FAR = cx + 14, DUSTER = cx - 43;
  const chalk = held(['..w', '.w.', 'w..'], { w: WHITE }, [0, 2], '#B9AF9B'),
    wood = held(['kkkkkk', 'KKKKKK', 'gggggg', 'gggggg'], { k: KRAFT[3], K: KRAFT[2], g: STEEL }, [2, 2], '#7A6650'),
    sun = held([...HEAD5, '..g..', '..g..'], BLOOM, [2, 7], '#9A6718');
  /** A drawing of Clawd: how it stands, what is in its right hand, whether it has been drawn on. */
  const is = (how: Pose, item?: 'c' | 'd' | 's', face = 0, more?: (p: Px, head: number) => void): Px => {
    const p = pose({ ...how, item: item === 'c' ? chalk : item === 'd' ? wood : item === 's' ? sun : undefined }), h = how.legs === 'folded' ? 16 : 14;
    if (face) { p.hline(7, h + 3, 3, WHITE); if (face > 1) p.hline(11, h + 3, 3, WHITE).set(6, h + 2, WHITE).set(14, h + 2, WHITE); }
    more?.(p, h); return p;
  };
  const both = (k: string, how: Pose, item?: 'c' | 'd' | 's') => { P[k] = is(how, item); P[k + 'M'] = is(how, item, 2); };
  P.c = is({ right: 'up' }, 'c'); P.cBlink = is({ right: 'up', shut: true }, 'c'); P.cUp = is({ look: 1, right: 'out' }, 'c'); P.cLow = is({ look: 1, right: 'fore' }, 'c'); P.cFold = is({ look: 1, legs: 'folded', right: 'out' }, 'c'); P.cAir = is({ look: 1, legs: 'air', right: 'out' }, 'c');
  P.cBack0 = is({ look: 1, legs: 'a', right: 'up' }, 'c'); P.cBack1 = is({ look: 1, legs: 'b', right: 'up' }, 'c'); P.cYes = is({ left: 'out', right: 'out' }, 'c'); P.cBang = is({ look: 1, right: 'up', over: BANG }, 'c');
  P.cWave = is({ look: 1, left: 'up', right: 'down' }); P.cBoth = is({ look: 1, left: 'out', right: 'out' }, 'c'); P.cSit = is({ look: 1, legs: 'folded', right: 'up' }, 'c'); P.cHop = is({ legs: 'air', left: 'out', right: 'out' }, 'c'); P.cAway = is({ look: -1, right: 'up' }, 'c'); P.cSly = is({ look: 1, right: 'up' }, 'c');
  P.empty = is({ look: 1, right: 'up' }); P.half = is({ look: 1, right: 'up' }, undefined, 1);
  both('still', {}); both('blink', { shut: true }); both('left', { look: -1 }); both('right', { look: 1 }); both('fold', { legs: 'folded' }); both('nap', { legs: 'folded', shut: true }); both('cheer', { left: 'out', right: 'out' }); both('air', { legs: 'air', left: 'out', right: 'out' }); both('wave', { look: 1, right: 'up' }); both('wave2', { look: 1, right: 'out' });
  both('l0', { look: -1, legs: 'a' }); both('l1', { look: -1, legs: 'b' }); both('r0', { look: 1, legs: 'a' }); both('r1', { look: 1, legs: 'b' }); both('bang', { look: 1, over: BANG });
  both('dl0', { look: -1, legs: 'a', right: 'up' }, 'd'); both('dl1', { look: -1, legs: 'b', right: 'up' }, 'd'); both('dr0', { look: 1, legs: 'a', left: 'up', right: 'fore' }, 'd'); both('dr1', { look: 1, legs: 'b', left: 'up', right: 'fore' }, 'd'); both('dUp', { look: 1, right: 'out' }, 'd'); both('dLow', { look: 1, legs: 'folded', right: 'fore' }, 'd'); both('dHold', { right: 'up' }, 'd'); both('dSquint', { right: 'up', shut: true }, 'd'); both('dLeft', { look: -1, right: 'up' }, 'd'); both('dRight', { look: 1, right: 'up' }, 'd');
  both('cm', { look: 1, right: 'up' }, 'c'); both('cmUp', { look: 1, right: 'out' }, 'c'); both('cmLow', { look: 1, legs: 'folded', right: 'fore' }, 'c'); both('sorry', { look: 1, legs: 'folded', left: 'over', right: 'over' }); both('s', { right: 'up' }, 's'); both('sLook', { look: 1, right: 'up' }, 's'); both('sLow', { look: 1, legs: 'folded', right: 'fore' }, 's');
  P.puff0 = is({ shut: true, right: 'over' }, undefined, 0, (p, h) => {
    for (const [x, y, s] of [[6, h + 2, 3], [14, h + 3, 2.6], [10, h + 1, 2.4]]) p.disc(x, y, s, '#FFFFFFE0');
  }); P.puff1 = is({ shut: true, legs: 'folded' }, undefined, 0, (p, h) => { for (const [x, y, s] of [[3, h, 2], [16, h - 1, 2.2]]) p.disc(x, y, s, '#FFFFFFB0'); });

  const steps: [k: string, ms: number, x: number, y: number][] = [], tale: [at: number, k: string, x: number, up: number][] = []; let now = 0, X = START, m = false, MX = HOME;
  const at = (k: string, ms: number, up = 0) => { const n = m && P[k + 'M'] ? k + 'M' : k; steps.push([n, ms, X, FY - up]); now += ms; };
  const say = (k: string, up = 0, when = now) => tale.push([when, k, MX, up]);
  const go = (to: number, ms: number, [a, b]: [string, string], each?: () => void) => { for (let i = 0; X !== to; i++) { X += Math.sign(to - X); each?.(); at((i >> 1) % 2 ? b : a, ms); } };
  const moment: Record<string, number> = {};

  // ---- a flower
  say('none'); at('c', 420); at('cBlink', 120); at('cSly', 240);
  for (const k of ['f1', 'f2', 'f3']) { at('cLow', 170); say(k); at('cUp', 170); at('cFold', 130); }
  for (const k of ['f4', 'f5', 'f6']) { at('cFold', 90); at('cAir', 70, 3); at('cAir', 60, 6); say(k); at('cAir', 110, 7); at('cAir', 60, 4); at('cAir', 50, 1); }
  at('cSly', 200); go(START - 4, 90, ['cBack0', 'cBack1']); at('cYes', 420); at('cSly', 200);
  // ---- that is looking at it
  say('eyes'); at('cSly', 460); for (const d of [1, -1, 1, 0]) { MX = HOME + d; say('eyes'); at('cBang', 100); } say('rise0'); at('cBang', 190); say('rise1'); at('cBang', 190); say('ahead'); at('cBang', 260); say('still'); at('cSly', 380);
  // ---- whatever you do
  const twin = (k: string, o: string, ms: number, lag = 110) => { say(o, 0, now + lag); at(k, ms); };
  twin('cWave', 'right', 420); twin('cSly', 'still', 220); twin('cWave', 'right', 300); twin('cBoth', 'both', 420); twin('cSit', 'low', 380); twin('cBoth', 'both', 260); twin('cSit', 'low', 130);
  say('high', 3, now + 100); at('cHop', 70, 3); say('high', 5, now + 100); at('cHop', 120, 5); say('high', 2, now + 90); at('cHop', 70, 2); say('low', 0, now + 60); at('cSit', 160); twin('cSly', 'still', 300);
  twin('cAway', 'away', 640); say('tongue', 0, now + 120); at('cAway', 760); say('still', 0, now + 90); at('cSly', 420); // not whatever you do
  twin('cAway', 'away', 300); say('tongue', 0, now + 60); at('cAway', 260); at('cBang', 620);
  // ---- it can write, too
  for (let i = 0; i < 4; i++) { MX--; say(i % 2 ? 'grab' : 'still'); at('cSly', 70); } say('grab'); at('cSly', 120); say('draw0'); at('empty', 420);
  for (let i = 0; i < 6; i++) { say(`draw${i % 2}`); at(i < 2 ? 'empty' : i < 4 ? 'half' : 'rightM', 150); } m = true;
  for (let i = 0; i < 5; i++) { say(`ha${i % 2}`); at(i < 2 ? 'right' : i < 3 ? 'left' : 'still', 200); } at('blink', 140); say('ha0'); at('bang', 420); say('still');
  // ---- where is the duster
  moment.duster = now; go(DUSTER + 9, 62, ['l0', 'l1']); at('fold', 150); moment.taken = now; at('dHold', 260); say('ahead'); at('dRight', 240);
  const chase = now; let k = 0; const flee = () => { if (MX < FAR) { if (k % 5 !== 4) MX++; say(`run${(k >> 1) % 2}`); } else if (!moment.hid) { moment.hid = now; say('sham'); } k++; };
  go(FAR - 14, 46, ['dr0', 'dr1'], flee); if (!moment.hid) { while (MX < FAR) { MX++; say('run0'); at('dRight', 46); } moment.hid = now; say('sham'); }
  // ---- nobody here but a flower
  at('dRight', 380); say('peep', 0, now + 120); at('dLeft', 460); say('sham'); at('dRight', 300); say('peep', 0, now + 60); at('dSquint', 380); at('dRight', 260);
  for (const [i, o] of ['rub0', 'rub0', 'rub1', 'rub1', 'rub2', 'rub3'].entries()) { say(o); at(i % 2 ? 'dLow' : 'dUp', 140); } say('petals'); moment.gone = now; at('dHold', 200);
  at('cheer', 320); at('air', 80, 3); at('air', 120, 5); at('air', 80, 2); at('fold', 120); at('cheer', 260);
  // ---- it is quiet
  at('right', 420); at('wave', 380); at('wave2', 180); at('wave', 340); at('right', 520); at('left', 380); at('fold', 520); at('nap', 900); at('fold', 200);
  // ---- once more, with a flower
  at('bang', 380); moment.chalk = now; for (const o of ['g1', 'g2', 'g3']) { at('cmLow', 110); say(o); at('cmUp', 170); } say('blink'); at('cm', 260); say('g'); at('cm', 340); say('sulk'); at('cm', 420); at('sorry', 420); say('sulkLow'); at('sorry', 360);
  at('cmLow', 110); at('cmUp', 130); at('cmLow', 110); say('hold'); at('cmUp', 240); say('hug'); at('cm', 260); say('hold'); at('cheer', 300); say('hug'); at('cheer', 240); say('hold'); at('right', 220);
  // ---- for the teacher
  say('give'); at('wave2', 380); say('g'); at('sLook', 360); say('glad'); at('s', 320); at('sLow', 160); moment.drop = now; at('fold', 200); moment.caught = now + 260;
  for (let i = 0; i < 3; i++) {
    say('gladHigh', 3);
    at('air', 80, 3);
    say('gladHigh', 4);
    at('air', 110, 5);
    say('gladHigh', 2);
    at('air', 80, 2);
    say('gladLow');
    at('fold', 150);
    say('glad');
    at('cheer', 220);
  }
  // ---- see you tomorrow
  say('bye'); at('wave', 420); at('wave2', 160); at('wave', 260); say('sink1'); at('wave2', 150); say('sink2'); at('wave', 150); say('none'); at('right', 260); at('puff0', 260); m = false; at('puff1', 200);
  moment.back = now; go(DUSTER + 9, 44, ['dl0', 'dl1']); at('dLeft', 120); at('fold', 160); moment.put = now; go(START, 58, ['r0', 'r1']); at('fold', 130);
  const names = [...new Set(steps.map((s) => s[0]))], s = script(Object.fromEntries(names.map((n) => [n, P[n]]))); for (const q of steps) s.put(...q);
  const clawd = s.part(), { dur } = clawd;

  const all = mates(), used = [...new Set(tale.map((t) => t[1]))],
    other = act(used.map((n) => all[n]), inOrder(tale.map(([t, n, x, up]) => [Math.round(t), x - MATE.x, FY - 1 - MATE.y - up, used.indexOf(n)])), dur);
  // the duster on the ledge, while nobody needs it
  const lying = new Px(10, 6); lay(lying, framed(['kkkkkk', 'KKKKKK', 'gggggg'], { k: KRAFT[3], K: KRAFT[2], g: STEEL }), 0, 0);
  const duster = act([lying, new Px(10, 6)], inOrder([
    [0, DUSTER, LEDGE - 4, 0], [moment.taken, DUSTER, LEDGE - 4, 1], [moment.gone + 200, FAR - 27, LEDGE - 4, 0],
    [moment.back, FAR - 27, LEDGE - 4, 1], [moment.put, DUSTER, LEDGE - 4, 0],
  ]), dur);
  return [...sea(cx, r, look, dur, [chase + 500, moment.hid + 400]), ...sky(cx, dur, chase), other, duster, ...people(cx, r, dur, moment), clawd];
}

/** The rocket goes up through the sun, stays a while as a star, and comes home by parachute. The sun has to be drawn again. */
function sky(cx: number, dur: number, chase: number): Part[] {
  const X = cx + BOARD.x, Y = BOARD.y, up: Rows = ['..w..', '.w.w.', '.w.w.', '.wrw.', '.w.w.', 'w.w.w', 'w...w'],
    slant: Rows = ['....ww', '..ww.w', '.w..w.', 'ww.rw.', 'w..w..', '.ww...'], fire = [['.y.', 'yry', '.y.'], ['yry', '.r.', '.y.']];
  const f = (draw: (p: Px) => void) => { const p = new Px(16, 18); draw(p); return grain(p); };
  const ship = [
    f((p) => p.sprite(up, C, 5, 7)), ...fire.map((o) => f((p) => p.sprite(up, C, 5, 7).sprite(o, C, 6, 14))),
    ...[0, 1].map((k) => f((p) => p.sprite(slant, C, 6, 4).sprite(k ? ['..y', '.r.', 'y..'] : ['.yy', 'yr.', 'y..'], C, 4, 9))),
    f((p) => p.sprite(['.w.', 'www', '.w.'], C, 6, 8)), f((p) => p.set(7, 9, CHALK)),
    f((p) => p.sprite(['.yyyyyy.', 'y..yy..y', 'y..yy..y', 'w......w', '.w....w.', '..w..w..'], C, 3, 1).sprite(up, C, 5, 7)),
    ...fire.map((_, k) => f((p) => p.sprite(['ww.....', '..wwwww', 'ww.r...w', '..wwwww', 'ww.....'], C, 5, 8).sprite(k ? ['y', 'r', 'y'] : ['.y', 'yr', '.y'], C, 3 + k, 9))),
  ];
  const go: [number, number, number, number][] = [], pad: [number, number] = [X + PAD - 7, Y - 1], t0 = 7300, hit = t0 + 900 + 44 * 46; // what is drawn sits seven px down in its box
  let [x, y] = pad; const put = (at: number, n: number) => go.push([Math.round(at), x, y, n]);
  put(0, 0); for (let i = 0; i < 6; i++) put(t0 + i * 90, 1 + (i % 2)); for (let i = 0; i < 5; i++) { y--; put(t0 + 540 + i * 70, 1 + (i % 2)); }
  for (let i = 0; i < 50; i++) { x++; y = Y - 6 + Math.round(5 * Math.sin((Math.min(i, 40) / 40) * Math.PI)); put(t0 + 900 + i * 46, (i > 5 && i < 24 ? 8 : 3) + (i % 2)); }
  x = X + 76; y = Y - 6; put(t0 + 900 + 50 * 46, 5); for (let i = 0; i < 9; i++) put(t0 + 3800 + i * 1500, i % 2 ? 5 : 6);
  const home = dur * 1000 - 8400; for (let i = 0; i <= 26; i++) { x = X + PAD - 7 + 26 - i; y = Y - 1; put(home + i * 190 + (i % 2) * 40, 7); } [x, y] = pad; put(home + 5700, 0);
  const box = (draw: (p: Px) => void) => { const p = new Px(20, 17); draw(p); return grain(p); }, ring = (p: Px, a: number, b: number) => {
    for (let j = -5; j <= 5; j++) for (let i = -5; i <= 5; i++) {
      const turn = (Math.atan2(j, i) / (2 * Math.PI) + 1) % 1;
      if (Math.abs(Math.hypot(i, j) - 4.6) < 0.55 && turn >= a && turn < b) p.set(8 + i, 8 + j, YELLOW);
    }
  };
  const rays = (p: Px, n: number) => [[8, 0, 0, 1], [14, 2, -1, 1], [15, 8, 0, 0], [14, 14, -1, -1], [8, 15, 0, 1], [2, 14, 1, -1], [0, 8, 1, 0], [2, 2, 1, 1]].slice(0, n)
    .forEach(([i, j, a, b]) => p.set(i, j, YELLOW).set(i + a, j + b, YELLOW)), eyes = (p: Px) => p.vline(6, 6, 2, CHALK).vline(10, 6, 2, CHALK);
  const streak = (p: Px, a: string) => {
    for (const [i, j] of [[5, 10], [7, 9], [8, 7], [10, 7], [11, 6], [13, 5], [14, 4], [16, 3], [10, 9], [12, 8], [15, 6]]) p.rect(i, j, 3, 1, YELLOW + a);
  };
  const suns = [box((p) => {
    ring(p, 0, 1);
    rays(p, 8);
    eyes(p);
    p.hline(7, 10, 3, ROSE).set(6, 9, ROSE).set(10, 9, ROSE);
  }), box((p) => {
    ring(p, 0, 1);
    rays(p, 8);
    eyes(p);
    p.rect(7, 9, 3, 3, ROSE);
  }), box((p) => { ring(p, 0.1, 0.62); streak(p, 'B0'); p.vline(6, 7, 2, CHALK); }), box((p) => streak(p, '70')),
    box((p) => ring(p, 0.5, 0.8)), box((p) => ring(p, 0.3, 1)), box((p) => ring(p, 0, 1)), box((p) => { ring(p, 0, 1); rays(p, 3); }), box((p) => { ring(p, 0, 1); rays(p, 6); }), box((p) => { ring(p, 0, 1); rays(p, 8); eyes(p); }), box((p) => {
      ring(p, 0, 1);
      rays(p, 8);
      p.hline(5, 7, 3, CHALK).hline(9, 7, 3, CHALK).hline(7, 10, 3, ROSE);
    })];
  const s0 = X + 67, sy = Y, again = chase + 1500, sun: [number, number, number, number][] = [
    [0, s0, sy, 0], [2600, s0, sy, 10], [2760, s0, sy, 0], [t0 + 500, s0, sy, 1], [hit + 80, s0, sy, 2], [hit + 800, s0, sy, 3],
    ...[4, 5, 6, 7, 8, 9, 0].map((n, i): [number, number, number, number] => [Math.round(again + i * 620), s0, sy, n]), [again + 6400, s0, sy, 10],
    [again + 6560, s0, sy, 0],
  ];
  return [act(suns, inOrder(sun.map(([a, b, c, d]) => [Math.round(a), b, c, d])), dur), act(ship, inOrder(go), dur)];
}

/** Four from behind and a teacher who has not noticed anything. */
function people(cx: number, r: Dice, dur: number, moment: Record<string, number>): Part[] {
  const out: Part[] = [], TX = cx + 6, y0 = top - 19,
    t = who(r, pick(r, [OUTFITS[0], OUTFITS[3], OUTFITS[5], OUTFITS[1]]), r() < 0.35 ? OLD : { e: pick(r, ['#5B4030', '#7B5236', '#A0714A']) }),
    head = pick(r, ['bun', 'bare', 'bun', 'tie'] as const), body = pick(r, ['skirt', 'shirt', 'shirt'] as const);
  const caught = moment.caught, end = dur * 1000;
  [...shuffled(r, ['bare', 'buns', 'cap', 'tails'] as const), 'bare' as const].forEach((h, i) => {
    const x = cx + [-49, -34, -19, 18, 33][i] + Math.floor(r() * 3) - (i === 4 ? 1 : 0);
    const own = who(r, OUTFITS[(i * 2 + Math.floor(r() * 2)) % 6]), pale = (c: string) => mix(c, WHITE, 0.2),
      pal: Who = { ...own, j: pale(own.j), J: pale(own.J), h: pale(own.h), H: pale(own.H), p: pale(own.p), P: pale(own.P) },
      draws = [0, 1, 2, 3].map((n) => pupil(pal, h, n as 0)), b: [number, number, number, number][] = [[0, x, y0, 0]],
      w = Math.round(caught + 160 + ((i * 7) % 4) * 210);
    for (let a = 1500 + i * 700; a < caught - 700; a += 3100 + i * 370) b.push([a, x, y0, 1], [a + 260, x, y0, 0], [a + 480, x, y0, 1], [a + 760, x, y0, 0]); // it is hard to keep still
    for (let k = 0; k < 6; k++) b.push([w + k * 260, x, y0 - (k % 2), 2 + (k % 2)]); b.push([w + 1700, x, y0, 2], [Math.min(end - 900 - i * 200, w + 2900 + i * 230), x, y0, 0]);
    out.push(act(draws, inOrder(b), dur));
  });
  const book = (p: Px, turn = false) => p.sprite(turn ? ['bbbBwww', 'bwbBbbw', ...COVER.slice(2)] : COVER, t.j === BRICK[1]
    ? { w: WHITE, b: SLATE[2], B: SLATE[0] }
    : { w: WHITE, b: BRICK[1], B: BRICK[0] }, 4, 11), specs = (p: Px, y = 8) => glasses(p, 3, y), look = { head, body };
  const T0 = [
    grown(t, { ...look, left: 'hold', right: 'hold', over: (p) => { specs(p); book(p); } }),
    grown(t, { ...look, left: 'hold', right: 'hold', over: (p) => { specs(p); book(p, true); } }),
    grown(t, { ...look, face: 'up', left: 'high', right: 'high', over: (p) => specs(p, 7) }),
    grown(t, { ...look, face: 'laugh', left: 'hold', right: 'hold', over: (p) => { specs(p, 7); p.vline(7, 14, 2, LEAF[0]); bloom(p, HEAD5, 7, 13); } }),
    grown(t, {
      ...look, face: 'laugh', left: 'hold', right: 'up',
      over: (p) => { specs(p, 7); p.set(11, 8, BLUE[2]).set(11, 9, BLUE[2]); p.vline(7, 14, 2, LEAF[0]); bloom(p, HEAD5, 7, 13); },
    }),
    grown(t, { ...look, face: 'up', left: 'hold', right: 'hold', over: (p) => { specs(p, 7); book(p); } }),
  ].map((p) => { const q = new Px(16, 18); lay(q, p, 0, 0); return q; });
  const tx = TX - 7, ty = top - 16, b: [number, number, number, number][] = [[0, tx, ty, 0]]; for (let a = 2300; a < moment.gone; a += 4100) b.push([a, tx, ty, 1], [a + 320, tx, ty, 0]);
  b.push([moment.drop - 900, tx, ty, 5], [moment.drop - 100, tx, ty, 2], [caught, tx, ty, 3], [caught + 900, tx, ty - 1, 3], [caught + 1100, tx, ty, 3], [caught + 1700, tx, ty, 4], [caught + 3300, tx, ty, 3], [end - 1300, tx, ty, 5], [end - 700, tx, ty, 0]); out.push(act(T0, inOrder(b), dur));
  // and the flower on its way down
  const real = new Px(8, 11); real.vline(3, 5, 4, LEAF[0]); bloom(real, HEAD5, 3, 3); const fall: [number, number, number, number][] = [[0, TX - 3, LEDGE - 8, 1]]; for (let i = 0; i < 7; i++) fall.push([
    moment.drop + i * 45, TX + 1 - Math.round(i / 2), LEDGE - 6 + Math.round((i * i) / 5) + i, 0,
  ]); fall.push([caught, TX - 3, LEDGE - 8, 1]);
  out.push(act([real, new Px(8, 11)], inOrder(fall), dur));
  return out;
}

/* ------------------------------------------------------------ the school */
/** A flight of paper aeroplanes, in good order. */
const flight = (): Px => {
  const p = new Px(47, 19);
  [[36, 7], [26, 2], [25, 12], [14, 5], [3, 1]].forEach(([x, y]) => put(p, ['ww......', '.wwwww..', '..bwwwww', '..ww....'], { w: WHITE, b: BLUE[2] }, x, y));
  return p;
};
function teachersDayStrip(w: number, seed: number): Strip {
  const r = rng(seed), cx = middle(w, r), px = new Px(w, SCHOOL_H), parts: Part[] = [], late: Part[] = [];
  const layers = [0, 1, 2, 3, 4].map(() => new Px(w, SCHOOL_H)), PAPER = SCHOOL_H;
  /** Draws a piece on its own paper, lays it down at `x`, turned round or not. */
  const place = (x: number, wide: number, draw: (q: Room) => void, look: number, turn: boolean): void => {
    const paper = () => new Px(wide, PAPER), q: Room = { w: wide, wall: paper(), back: paper(), thread: paper(), mid: paper(), front: paper(), parts: [], late: [], r, look };
    draw(q); q.back.outline(line); q.mid.outline(line);
    [q.wall, q.back, q.mid, q.thread, q.front].forEach((p, i) => lay(layers[i], turn ? flipped(p) : p, x, 0));
    for (const [from, to] of [[q.parts, parts], [q.late, late]] as const) for (const p of from) to.push(turn
      ? {
        ...p, px: flipped(p.px), x: x + wide - p.x - p.px.w, ...(p.drift === undefined ? {} : { drift: -p.drift }),
        ...(p.from === undefined ? {} : { from: -p.from }), ...(p.to === undefined ? {} : { to: -p.to }),
      }
      : { ...p, x: x + p.x });
  };
  // ---- who gets a place: classrooms and yard by turns, on the emptier side
  const sides = [{ a: 0, b: cx - HALF, acts: [] as Act[] }, { a: cx + HALF, b: w, acts: [] as Act[] }],
    free = (s: (typeof sides)[number]) => s.b - s.a - s.acts.reduce((n, a) => n + PLACES[a][0], 0);
  const settle = (what: Act): boolean => {
    const [side] = sides.filter((s) => free(s) >= PLACES[what][0]).sort((p, q) => free(q) - free(p));
    side?.acts.push(what);
    return side !== undefined;
  };
  const seats = [shuffled(r, INSIDE), shuffled(r, OUTSIDE)]; for (let i = 0; i < 8; i++) { settle(seats[0][i]); if (i < 5) settle(seats[1][i]); }
  for (let going = w > 700; going; ) going = [...shuffled(r, INSIDE), ...shuffled(r, OUTSIDE)].filter(settle).length > 0;
  while (settle('bench'));
  const near = (l: Act[]) => l.reduce((n, k, i) => n + (k === l[i + 1] ? 6 : 0) + (k === l[i + 2] ? 4 : 0) + (k === l[i + 3] || k === l[i + 4] ? 2 : 0)
    + (INSIDE.includes(k) === INSIDE.includes(l[i + 1]) && l[i + 1] ? 1 : 0), 0), seen: Partial<Record<Act, number>> = {};
  for (const { a, b, acts } of sides) {
    const order = Array.from({ length: 60 }, () => shuffled(r, acts)).sort((p, q) => near(p) - near(q))[0], xs = spread(r, order.map((k) => PLACES[k][0]), a, b, 0.3);
    order.forEach((what, i) => { const n = (seen[what] = (seen[what] ?? Math.floor(r() * 4)) + 1); place(xs[i], PLACES[what][0], PLACES[what][1], n, r() < 0.5); });
  }
  place(cx - HALF, 2 * HALF, classroom, Math.floor(r() * 6), false);
  // ---- the yard: paper-coloured slabs, tufts between them
  const o = Math.floor(r() * 11);
  for (let x = 0; x < w; x++) for (let y = G; y < SCHOOL_H; y++) {
    const d = y - G, row = d < 3 ? 0 : d < 7 ? 1 : 2, joint = (x + o + row * 5) % (9 + row * 2) === 0;
    px.set(x, y, d === 0
      ? KRAFT[1]
      : d === 1 ? KRAFT[3] : d === 3 || d === 7 || joint ? KRAFT[3] : [KRAFT[5], KRAFT[4], SLATE[5], KRAFT[4], KRAFT[4]][(Math.floor((x + o + row * 5) / (9 + row * 2)) * 7 + row * 3) % 5]);
  }
  for (let i = 0; i < w / 16; i++) {
    const x = Math.floor(r() * w), y = G + 2 + Math.floor(r() * 9);
    px.set(x, y, SUN[2]).set(x + 1, y, r() < 0.5 ? SUN[1] : SUN[3]);
  } // petals, trodden about
  const all = new Px(w, SCHOOL_H); for (const l of layers) lay(all, l, 0, 0);
  for (let i = 0; i < w / 9; i++) {
    const x = Math.floor(r() * w);
    if (!all.get(x, top) && !all.get(x, top - 6)) all.sprite(pick(r, [['g.g', '.g.'], ['.g..g', 'g.gg.'], ['y.', 'g.', 'gg']]), { g: LEAF[1], y: SUN[2] }, x, G - (r() < 0.5 ? 2 : 3));
  }
  lay(px, all, 0, 0);
  for (let i = 0; i < Math.max(1, Math.round(w / 520)); i++) late.push({
    type: 'cross', px: flight(), x: clampI((i + 0.2 + r() * 0.5) * 520, 0, Math.max(0, w - 48)), y: 4 + Math.floor(r() * 5), from: -90, to: 260,
    rise: 6, dur: T(24 + r() * 8), delay: T(-r() * 20),
  });
  return { px, landmark: cx, box: boxOf(w, SCHOOL_H, cx - 51, 0, cx + 50, top + 1), parts: [...parts, ...late, ...lesson(cx, r, seed % 2)] };
}

/* ---------------------------------------------------------- the far side */
/** The other wings of the school with their long open corridors, trees in the yard, the first sun, a great deal of sky. */
function teachersDayBack(w: number, seed: number): Px {
  const h = BACKDROP_H, px = new Px(w, h), cx = middle(w, rng(seed)), r = rng(seed * 17 + 3), nz = noise2(seed + 11), base = h - 60;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) px.set(x, y, y < 70 ? '#FDFCF7' : y < 104 ? '#FCF8EC' : '#FAF4E3');
  const sx = clampI(cx + (r() < 0.5 ? -1 : 1) * (70 + r() * 60), 20, w - 20); px.disc(sx, 66, 21, '#FCF2CF').disc(sx, 66, 15, '#FBE9AE').disc(sx, 66, 10.5, '#F9DC86');
  for (let x = 0; x < w; x++) {
    const t = Math.round(base - 34 - 22 * nz(x / 70, 3) - 5 * nz(x / 17, 9));
    for (let y = t; y < base; y++) px.set(x, y, (x * 5 + y * 3) % 23 > 1 ? '#EAF0E8' : '#E1E9E0');
    const u = Math.round(base - 14 - 22 * nz(x / 46 + 40, 3));
    for (let y = u; y < base; y++) px.set(x, y, (x * 7 + y * 4) % 19 > 1 ? '#DEE7DD' : '#D3DFD4');
  }
  for (let i = 0; i < w / 110; i++) {
    const x = Math.floor(r() * w), y = 30 + Math.floor(r() * 34), s = 5 + r() * 5;
    for (const [dx, dy, k] of [[0, 0, 1], [-s, 2, 0.7], [s * 1.1, 1, 0.8], [s * 2, 3, 0.5]]) px.ellipse(x + dx, y + dy, s * k * 1.3, s * k * 0.75, '#FFFFFF');
    px.hline(Math.round(x - s * 1.8), Math.round(y + s * 0.7), Math.round(s * 4.4), '#EEF1EA');
  }
  // a paper aeroplane, and where it has been
  for (let i = 0; i < Math.max(1, w / 380); i++) {
    const x = Math.floor(20 + r() * Math.max(1, w - 90)), y = 44 + Math.floor(r() * 26), d = r() < 0.5 ? -1 : 1;
    for (let k = 0; k < 34; k++) {
      const a = k / 34, X = Math.round(x + d * (a * 52 - 13 * Math.sin(a * Math.PI * 2))), Y = Math.round(y + 9 * Math.cos(a * Math.PI * 2) - a * 12);
      if (k % 3 !== 2) px.set(X, Y, '#CFDAD5');
    }
    px.sprite(['aa....', '.aaaa.', '..aaaa', '...aa.'], { a: '#B9CACB' }, x + d * 52 - (d < 0 ? 6 : 0), y - 5, { flip: d < 0 });
  }
  const crown = (x: number, y: number, s: number) => {
    px.vline(x, y, base - y, '#D8C8AC').vline(x + 1, y, base - y, '#CDBB9B');
    for (const [dx, dy, k] of [
      [0, 0, 1], [-0.7, 0.35, 0.7], [0.75, 0.3, 0.72], [0.1, 0.55, 0.8],
    ]) px.ellipse(x + dx * s, y + dy * s, s * k, s * k * 0.82, (X, Y) => { const n = nz(X / 3, Y / 3); return n > 0.6 ? '#D6E2D3' : n > 0.36 ? '#C4D4C4' : '#B5C8B7'; });
  };
  // ---- the wings: rows of doors and windows behind a balustrade, somebody running late
  const wing = (x: number, ww: number, floors: number, tone: number) => {
    const y0 = base - floors * 15, roof = [['#CDB08A', '#DBC29F'], ['#A9BDB1', '#BCCDC2']][tone % 2]; px.rect(x, y0, ww, base - y0, '#FBF5E6');
    for (let f = 0; f < floors; f++) {
      const y = y0 + f * 15;
      px.rect(x + 1, y + 2, ww - 2, 9, '#EFE3CB').hline(x + 1, y + 2, ww - 2, '#E0D0B0');
      for (let X = x + 3, k = 0; X < x + ww - 7; X += 8, k++) {
        if ((k + f) % 3 === 0) px.rect(X, y + 4, 4, 7, tone % 2 ? '#B9CABF' : '#CFB48E'); else px.rect(X, y + 4, 6, 4, '#CFDEDC').vline(X + 3, y + 4, 4, '#FBF5E6');
      }
      if (r() < 0.6) { const X = x + 6 + Math.floor(r() * (ww - 14)); px.rect(X, y + 6, 3, 2, '#A08C78').rect(X, y + 8, 3, 3, pick(r, ['#E9B9A6', '#F2D488', '#A9BDC4'])); }
      px.rect(x, y + 11, ww, 4, '#FFFDF6').hline(x, y + 14, ww, '#E6D9BE');
      for (let X = x + 2; X < x + ww; X += 3) px.vline(X, y + 12, 2, '#E9DEC6');
    }
    for (let k = 0; k < 5; k++) px.hline(x - 3 + k * 2, y0 - 1 - k, ww + 6 - k * 4, k % 2 ? roof[1] : roof[0]);
  };
  const tower = (x: number) => {
    const y0 = base - 74;
    px.rect(x, y0, 17, 74, '#FBF5E6')
      .vline(x + 16, y0, 74, '#E6D9BE').rect(x - 1, y0, 19, 2, '#DBC29F').disc(x + 8.5, y0 + 11, 6.2, '#CDB08A')
      .disc(x + 8.5, y0 + 11, 5, '#FFFFFF').line(x + 8, y0 + 11, x + 8, y0 + 7, '#8FA59A').line(x + 8, y0 + 11, x + 11, y0 + 12, '#8FA59A');
    for (let k = 0; k < 9; k++) px.hline(x - 1 + k, y0 - 1 - k, 19 - 2 * k, k % 2 ? '#BCCDC2' : '#A9BDB1');
    for (let y = y0 + 24; y < base - 6; y += 13) px.rect(x + 5, y, 7, 7, '#CFDEDC').vline(x + 8, y, 7, '#FBF5E6');
  };
  let last = -999; for (let x = -20 + Math.floor(r() * 50), n = Math.floor(r() * 2); x < w; n++) {
    const ww = 58 + Math.floor(r() * 74); if (r() < 0.78) { wing(x, ww, 2 + Math.floor(r() * 3), n); if (x - last > 560 && r() < 0.6) { tower(x + ww + 3); last = x; x += 24; } }
    x += ww + 4; for (let k = 0; k < 1 + Math.floor(r() * 3); k++) {
      const s = 7 + r() * 6;
      crown(Math.round(x + s), Math.round(base - 14 - s - r() * 8), s);
      x += Math.round(s * 1.7) + Math.floor(r() * 9);
    }
  }
  // the yard, a hedge, the lanes of the running track, sunflowers along the fence
  for (let x = 0; x < w; x++) {
    const t = base - 3 - Math.round(3 * nz(x / 5, 60));
    for (let y = t; y < base + 3; y++) px.set(x, y, (x + y) % 4 ? '#C4D4C4' : '#B5C8B7');
    for (let y = base + 3; y < h; y++) { const d = y - base; px.set(x, y, d === 12 || d === 22 || d === 34 ? '#FFFDF6' : d > 5 && d < 40 ? '#F0DFC2' : '#F5EAD3'); }
  }
  for (let i = 0; i < w / 13; i++) {
    const x = Math.floor(r() * w), n = 6 + Math.floor(r() * 7);
    px.vline(x, base + 2 - n, n, '#B5C8B7').sprite(['.y.', 'yby', '.y.'], { y: '#F3D37A', b: '#BFA07E' }, x - 1, base - n);
  }
  // gone before the top, and only a breath of it behind the classrooms
  const rag = noise2(seed + 77), steps = 6; for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const i = y * w + x, c = px.d[i];
    if (!c) continue;
    const wob = (rag(x / 26, y / 8) - 0.5) * 12, a = Math.min(1, (y + wob - 14) / 34, Math.max(0.34, 1 - (y + wob - (h - 72)) / 40));
    if (a <= 0) { px.d[i] = null; continue; }
    const v = Math.round((Math.ceil(a * steps) / steps) * 255);
    px.d[i] = v >= 255 ? c : c + v.toString(16).padStart(2, '0');
  }
  return px;
}

/* --------------------------------------------------- particles and creature */
const particles: ParticleSet = {
  speed: [18, 32],
  items: [
    [34, (r) => one(pick(r, [['.ab', 'abb', 'bb.'], ['ab', 'ba', 'a.'], ['.a.', 'aba', '.b.'], ['aab', '.bb']]), { a: SUN[1], b: SUN[2] }), 'fall'], // petals
    [12, (r) => { const p = one(['ww....', '.wwwb.', '..bwww', '..ww..'], { w: '#D5DFDF', b: '#AFC1C6' }); return r() < 0.5 ? flipped(p) : p; }, 'fall'],
    [16, () => one(['.a.', 'aba', '.a.'], { a: '#BFD0C6', b: '#DCE6DF' }), 'twinkle'], // chalk in the light
    [
      11, (r) => one(pick(r, [['..a..', 'aaaaa', '.aaa.', 'aa.aa'], ['.a.a.', 'a.a.a', '.a.a.']]), { a: pick(r, ['#A9C0B4', '#E6C376', '#E3A58E']) }),
      'still',
    ], // small things in coloured chalk
  ],
};
/** The apple from the teacher's desk, which reads. */
const APPLE: Rows = [
  '.......b.LL.....', '......b.LLLl....', '...rr.b.LLl.....', '..rrrrbrrrrr....', '.rRRrrrrrrrrr...', 'rRRrrrrrrrrrrd..', 'rRgggggrgggggd..',
  'rrgwkwgggwkwgd..', 'rrgwkwgrgwkwgd..', 'rrrgggrrrgggrd..', 'rrrrrkrrrkrrdd..', '.rrrrrkkkrrrd...', '.rrrrrrrrrrdd...', '..drrrrrrrdd....',
  '...dddd.ddd.....', '....b.....b.....', '...bb....bb.....',
];
const critter: Critter = {
  px: new Px(18, 19).sprite(APPLE, { r: '#D9604C', R: '#F2A08C', d: '#BC4838', g: SUN[0], w: WHITE, k: INK, b: SEED[0], L: LEAF[1], l: LEAF[0] }, 1, 1)
    .outline((c) => (c === LEAF[0] || c === LEAF[1] ? '#4B7053' : c === SEED[0] ? '#4E3425' : '#8E3A2E')),
  faces: 1,
};

export const art: SkinArt = { stripH: SCHOOL_H, strip: teachersDayStrip, backdrop: teachersDayBack, particles, critter };
