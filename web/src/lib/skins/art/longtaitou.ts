// The second of the second month, when the dragon raises its head and everybody has a haircut: a windy morning in a village
// on the loess. The barber has put up a blue awning, and in his chair sits a small blue dragon with a year's worth of mane.
// Clawd is the barber. Round about: children with their hair in their eyes, noodles hung out to dry, beans jumping in a pan,
// the first furrow, kites; far off the terraces.
import { BACKDROP_H } from '../look';
import { Px, noise2, rng, type Dice } from './px';
import { T, boxOf, clampI, cut, heightFn, lay, mist, one, pick, shuffled, smoke, spread } from './kit';
import { BANG, MID, held, pose, script } from './clawd';
import { edge, kid, person, who, type Outfit } from './folk';
import { act, inOrder } from './stage';
import type { Beat, Critter, Part, ParticleSet, SkinArt, Strip } from './types';

const VILLAGE_H = 100;
const G = VILLAGE_H - 9, top = G - 1; // the first row of the ground, and the row that feet stand on

const LOESS = ['#8F7350', '#AC8E64', '#C6AB80', '#DBC6A0', '#EBDDC0', '#F6EEDC'];
const AZURE = ['#1F5D88', '#2F7DB0', '#4F9FCC', '#88C3E3', '#C4E3F3'];
const WILLOW = ['#7F9B38', '#A5BE48', '#C8D968', '#E6EFA2'];
const CREAM = ['#D3BF9A', '#EADBBB', '#FBF3E0', '#FFFCF4'];
const WOOD = ['#5E4735', '#7D6046', '#9F7E5A', '#C2A27A'];
const BRASS = ['#A07C32', '#CFA94C', '#F0D788'];
const IRON = ['#4C5A68', '#6B7C8C', '#9FAEBB'];
const OXEN = ['#C9A878', '#A98759', '#DEC59B', '#8F7350'];
const BEAN = ['#E3BE62', '#E8BE4C', '#F1D98A'];
const ROSE = '#EFA39A', INK = '#2B3440', WHITE = '#FFFFFF';

/** The line around things here: a deeper shade of the thing's own colour, never black. */
function line(c: string): string {
  if (c.length > 7) return ''; // light, steam and thread have no edge
  if (c === AZURE[4] || c === AZURE[3]) return AZURE[1];
  if (AZURE.includes(c)) return '#1C4C70';
  if (CREAM.includes(c) || c === WHITE) return '#A8946F';
  if (LOESS.includes(c)) return '#7E6545';
  if (WOOD.includes(c)) return '#57412F';
  if (WILLOW.includes(c)) return '#64802A';
  if (OXEN.includes(c)) return '#7C6044';
  for (const [e, E] of MOPS) if (c === e || c === E) return E;
  if (BRASS.includes(c) || BEAN.includes(c)) return '#86652A';
  return edge(c);
}

/* --------------------------------------------------------------- the dragon */
const HIDE = {
  a: AZURE[2], A: AZURE[1], l: AZURE[3], L: AZURE[4], d: AZURE[0], c: CREAM[2], C: CREAM[1], h: BRASS[2], H: BRASS[1], k: INK, w: WHITE, p: ROSE,
  n: '#1C4C70', m: CREAM[2], M: CREAM[1], s: CREAM[0], f: CREAM[3],
};
const BODY = [
  '......aaaaaa......',
  '.....laaacccc.....',
  '....laaaaccccc....',
  '...laaaaacCCCC....',
  '...laAaaaccccccaa.',
  '..laaaaaaccccaaaaa',
  '..laaaaaaCCCCaaAwA',
  '.laaaaaAaccccccww.',
  '.laaAaaaaccccccc..',
  '.aaaaaaaaCCCCCCC..',
  '.aaaaaaAaacccccaa.',
  '.AaaAaaaaaaccaaaaa',
  '..AaaaaaaaaaaaaaAw',
  '...AAaaaaaAAAAAww.',
];
/** Down behind the seat and along the floor, the same cream at the end of it. */
const TAIL = [
  '.laaA...............',
  '.laaA...............',
  '..laaA..............',
  '..laaaA.............',
  '...laaaaAAAAAaaaa...',
  '....aaaaaaaaaaaaaa..',
  '......AAAAAAAAAAA...',
];
const TUFT = ['...mm.', '.mmmmm', 'mmMmm.', 'mmmMmm', 'mmmmm.', '.mm...'];
/** The head, looking right, 20 wide; the eye is painted apart. */
const HEAD = [
  '.h..h.....h..h......',
  '.h.hh.....h.hh......',
  '.hhh......hhh.......',
  '..hH.......hH.......',
  '....aaaaaaaa........',
  '..laaaaaaaaaa.......',
  '.laaaaaaaaaaaa..aaa.',
  '.laaaaaaaaaaaaaalaaa',
  '.laaaaaaaaaaalaaaana',
  '.aaaaaaaaaalllaaaaaa',
  '.aaaaaaaaaaalaaaaaaa',
  '.aaapppaaaaccccccca.',
  '.AaaapaaaAcccccccc..',
  '..AAaaaaAACCCCCCC...',
  '...AAAAAAA..........',
];
/** The head raised as high as it goes. */
const HEAD_UP = [
  '...............aaa..',
  '..............alaaa.',
  '.h..h.........aaana.',
  '.hh.h..h.....llaaaa.',
  '..hhh.hh....alaaacc.',
  '..HhH.hhh...alaaacc.',
  '....H.Hh.aaallaaccC.',
  '....aaaaaaaalaaaccC.',
  '...laaaaaaaaaaaacC..',
  '..laaaaaaaaaaaccC...',
  '..laaaaaaaaaaccC....',
  '..aaaaapppaaacC.....',
  '..Aaaaaapaaaa.......',
  '..AAaaaaaaaAA.......',
  '...AAaaaaaA.........',
];
type Eye = 'calm' | 'wide' | 'shine' | 'happy';
const EYES: Record<Eye, string[]> = { calm: ['wwk', 'wkk', 'wkk'], wide: ['www', 'wkw', 'www'], shine: ['kkk', 'kwk', 'kkk'], happy: ['.k.', 'k.k', '...'] };
/** What hangs over the neck and the back, and what hangs into the face. */
const SHAG = [
  '........mmmmm.......',
  '.....mmmmmmmmmm.....',
  '...mmmmmmmmmmmmmm...',
  '..mmmmmmmmmmmmmmmm..',
  '.mmmmmmmmmmmmmmmmm..',
  '..mmmmmmmmmmmmmmmm..',
  '.mmmmmmmmmmmmmmmmm..',
  'mmmmmmmmmmmmmmmmm...',
  '.mmmmmmmmmmmmmmmm...',
  '.mmmmmmmmmmmmmmm....',
  'mmmmmmmmmmmmmmm.....',
  '.mmmmmmmmmmmmm......',
  'mmmmmmmmmmmmm.......',
  '.mmmmmmmmmmm........',
  'mmmmmmmmmm..........',
  '.mm.mmmmmm..........',
  '..m..mmm.m..........',
  '......m.............',
];
const FRINGE = [
  '....mmmmmm...',
  '..mmmmmmmmmm.',
  '.mmmmmmmmmmmm',
  'mmmmmmmmmmmmm',
  'mmmmmmmmmmmmm',
  'mmmmmmmmmmmm.',
  'mmmmmmmmmmmm.',
  '.mm.mmmm.mm..',
  '.m...mm...m..',
];
/** The back of it after the first go: far too short, a tooth of it left standing. */
const HACKED = [
  '.mm.................',
  '..mm................',
  '...m..m.............',
  '..mm..m.............',
  '...mmmm.............',
  '..mmmm..............',
  '...m................',
  '..mm................',
  '...m................',
];
/** The end of the matter: a crest in three waves and a curl in front. */
const CREST = [
  '........mmmm........',
  '......mmmffmm.......',
  '....mmmfffmmM.......',
  '...mmffmmmMM........',
  '..mmfmmMMM..........',
  '..mfmmMM............',
  '.mmmmM..............',
  '.mmfmmm.............',
  '..Mmffmm............',
  '...MmmmM............',
  '..mmfmm.............',
  '..mmmM..............',
  '...MM...............',
];
const CURL = ['..mmmm..', '.mfffmm.', 'mfmmmmfm', 'mm...mMm', '.m....M.'];

/** Hair in strands: every fourth column a shade deeper, leaning back as it falls. */
const combed = (p: Px): Px => {
  for (let y = 0; y < p.h; y++) for (let x = 0; x < p.w; x++) if (p.get(x, y) === CREAM[2] && (x * 3 + y + 300) % 11 < 2 && (y * 2 + x) % 9 > 1) p.set(x, y, CREAM[1]);
  return p;
};
/** What the dragon looks like: how it holds its head, its eye, how far the barber has got. */
interface Mood { up?: boolean; low?: number; eye?: Eye; mane: 'long' | 'hacked' | 'fringed' | 'neat' | 'burst'; side?: number }
const DRAGON = { w: 48, h: 48, x: 12 }; // the size of a drawing, and the column its body starts at
/** The dragon, sitting: the last row is the one under its seat. */
function dragon({ up = false, low = 0, eye = 'calm', mane, side = 0 }: Mood): Px {
  const p = new Px(DRAGON.w, DRAGON.h), bx = DRAGON.x, by = DRAGON.h - 1 - BODY.length, hx = bx + 1 + side, hy = by - (up ? 13 : 11) + low;
  const lay = (rows: string[], x: number, y: number, hair = false) => {
    const q = new Px(p.w, p.h).sprite(rows, HIDE, x, y);
    if (hair) combed(q);
    q.outline(line);
    for (let i = 0; i < p.d.length; i++) if (q.d[i]) p.d[i] = q.d[i];
  };
  const long = mane === 'long' || mane === 'burst';
  if (mane === 'burst') for (let q = 0; q < 14; q++) {
    const a = (q / 14) * Math.PI * 1.5 + Math.PI * 0.75, d = 15 + (q % 3) * 2;
    p.rect(hx + 6 + Math.cos(a) * d, hy + 8 + Math.sin(a) * d * 0.9, 2, 1 + (q % 2), q % 2 ? CREAM[2] : CREAM[1]);
  }
  lay(BODY, bx, by);
  if (long) lay(SHAG, hx - 8, hy + 1, true);
  if (mane === 'hacked' || mane === 'fringed') lay(HACKED, hx - 4, hy + 4, true);
  if (mane === 'neat') lay(CREST, hx - 5, hy + (up ? 5 : 2));
  lay(up ? HEAD_UP : HEAD, hx, hy);
  const [ex, ey] = up ? [hx + 6, hy + 9] : [hx + 5, hy + 7];
  p.sprite(EYES[eye], HIDE, ex, ey);
  if (long || mane === 'hacked') lay(FRINGE, hx - 1, hy + 2, true);
  if (mane === 'neat') lay(CURL, hx + (up ? 4 : 5), hy + (up ? 2 : 1));
  const wx = up ? [hx + 19, hy + 5] : [hx + 18, hy + 11]; // whiskers, light as thread
  (up ? [[0, 0], [1, 1], [2, 2], [2, 3], [1, 4]] : [[0, 0], [1, 1], [1, 2], [2, 3], [3, 3], [4, 2]]).forEach(([x, y]) => p.set(wx[0] + x, wx[1] + y, BRASS[1]));
  return p;
}

/* ---------------------------------------------------------- the barber's stand */
const CLOTH = ['#C3DCE8', '#D6E8F0', '#E6F1F6']; // the sheet behind the chair
/** A wind-blown pennant, three drawings of it. */
const PENNANT = [
  ['aaa......', 'aaaaaaa..', 'aaaaaaaaa', 'AAAaaaa..', 'AAA......'],
  ['aa...aa..', 'aaaaaaaa.', 'aaaaaaaaa', 'AAAaaA...', '.AA......'],
  ['aaaa.....', 'aaaaaa.aa', 'aaaaaaaaa', 'AAaaaaa..', 'AA..A....'],
];
const SCISSORS_OPEN = ['.b....i', 'b.b.ii.', '.bbi...', 'b.b.ii.', '.b....i'], SCISSORS = ['.b.....', 'b.b....', '.bbiiii', 'b.b....', '.b.....'];
const STAND = 37; // from the middle to either post
/** The stand around (cx, top): posts, awning, a sheet behind, the chair, what a barber needs. */
function stand(back: Px, px: Px, parts: Part[], late: Part[], r: Dice, cx: number): void {
  const eave = top - 46, L = cx - STAND, R = cx + STAND;
  // the sheet, in folds
  for (let x = L + 3; x < R - 1; x++) { const k = (x - L) % 9; back.vline(x, eave, 43 - (k === 4 ? 0 : 1), k === 0 ? CLOTH[0] : k < 3 ? CLOTH[1] : CLOTH[2]); }
  // on it: a round mirror, a towel rail, a strop with a comb
  px.disc(cx + 22.5, eave + 14.5, 6.6, BRASS[1])
    .disc(cx + 22.5, eave + 14.5, 5.2, (x, y) => (x + y < cx + 22 + eave + 11 ? WHITE : (x + y) % 7 < 2 ? '#EAF6FB' : AZURE[4]))
    .vline(cx + 22, eave + 5, 3, BRASS[0]);
  px.hline(L + 6, eave + 9, 19, WOOD[2]).hline(L + 6, eave + 10, 19, WOOD[0]);
  for (const [i, c] of [CREAM[2], AZURE[3], CREAM[2]].entries()) {
    const x = L + 7 + i * 6, h = [12, 9, 11][i];
    px.rect(x, eave + 9, 5, h, c).vline(x + 4, eave + 10, h - 1, c === CREAM[2] ? CREAM[1] : AZURE[2]).hline(x, eave + 9 + h - 3, 5, c === CREAM[2] ? AZURE[2] : CREAM[2]);
  }
  // posts, on stones
  for (const x of [L, R - 1]) px.vline(x, eave - 4, 50, WOOD[3]).vline(x + 1, eave - 4, 50, WOOD[1]).rect(x - 1, top - 1, 4, 2, IRON[2]).hline(x - 1, top - 1, 4, '#C6D0D8');
  // the awning: strips of blue and cream, bellied by the wind, the front edge in scallops
  for (let x = L - 5; x <= R + 4; x++) {
    const k = (x - L + 5) / (STAND * 2 + 9), rise = Math.round(3 * Math.sin(k * Math.PI * 2 + 0.6)),
      y0 = eave - 13 + Math.round(6 * Math.abs(k - 0.5) ** 1.5 * 2) + Math.max(0, rise - 1), seg = Math.floor((x - L + 5) / 7) % 2,
      edgeOf = (x - L + 5) % 7;
    for (let y = y0; y <= eave; y++) {
      const t = (y - y0) / (eave - y0);
      px.set(x, y, seg ? (t < 0.2 ? WHITE : edgeOf === 6 ? CREAM[1] : t > 0.75 ? CREAM[1] : CREAM[2]) : t < 0.2 ? AZURE[3] : edgeOf === 6 || t > 0.75 ? AZURE[1] : AZURE[2]);
    }
  }
  const hem = new Px(STAND * 2 + 12, 9);
  for (let i = 0; i < STAND * 2 + 10; i++) {
    const m = i % 7, seg = Math.floor(i / 7) % 2, long = m === 0 || m === 6 ? 2 : m === 1 || m === 5 ? 4 : 5;
    for (let y = 0; y < long; y++) hem.set(i + 1, y, y === 0 ? (seg ? CREAM[0] : AZURE[0]) : seg ? CREAM[2] : AZURE[2]);
  }
  parts.push({ type: 'sway', ...cut(hem, L - 6, eave + 1, line)!, amp: 1, dur: 2.6, delay: T(-r() * 2) });
  // the sign over it: a pair of scissors on a round board
  px.vline(cx, eave - 17, 5, WOOD[1]).disc(cx + 0.5, eave - 21.5, 7.6, AZURE[1]).disc(cx + 0.5, eave - 21.5, 6.2, CREAM[3]);
  px.sprite(['i.....i', 'ii...ii', '.ii.ii.', '..iii..', '..b.b..', 'bbb.bbb', 'b.b.b.b', 'bbb.bbb'], { i: AZURE[1], b: BRASS[0] }, cx - 3, eave - 25);
  for (const [i, x] of [L, R - 1].entries()) {
    px.vline(x, eave - 15, 12, WOOD[2]).set(x, eave - 16, BRASS[1]);
    PENNANT.forEach((rows, of) => parts.push({
      type: 'frame', px: new Px(11, 7).sprite(rows, { a: WILLOW[1], A: WILLOW[0] }, 1, 1).outline(line), x, y: eave - 16, of, n: 3,
      dur: T(0.9 + i * 0.15),
    }));
  }

  // the barber's chest of drawers he stands on, and a box to get up on it
  const chest = (x: number, w: number, h: number, drawers: number) => {
    px.rect(x, top + 1 - h, w, h, WOOD[2]).hline(x, top + 1 - h, w, WOOD[3]).vline(x + w - 1, top + 2 - h, h - 1, WOOD[1]).hline(x, top, w, WOOD[1]);
    for (let i = 0; i < drawers; i++) {
      const y = top + 3 - h + i * Math.floor((h - 2) / drawers), dh = Math.floor((h - 2) / drawers) - 1;
      px.rect(x + 2, y, w - 4, dh, WOOD[1]).rect(x + 2, y, w - 4, dh - 1, '#8C6D4C').set(x + (w >> 1) - 1, y + (dh >> 1), BRASS[2]).set(x + (w >> 1), y + (dh >> 1), BRASS[1]);
    }
  };
  chest(cx - 33, 14, 15, 3); chest(cx - 19, 8, 7, 1);
  chest(cx + 17, 10, 7, 1);
  // the wash stand: a brass bowl over coals, always hot
  px.rect(cx + 29, top - 17, 9, 1, BRASS[2]).rect(cx + 30, top - 16, 7, 2, BRASS[1]).hline(cx + 31, top - 14, 5, BRASS[0]);
  px.rect(cx + 31, top - 13, 5, 6, IRON[1])
    .vline(cx + 31, top - 13, 6, IRON[2]).set(cx + 32, top - 10, '#F6C35A').set(cx + 34, top - 10, '#F6C35A').set(cx + 33, top - 9, '#E98A3C')
    .hline(cx + 30, top - 7, 7, IRON[0]);
  for (const x of [cx + 30, cx + 36]) px.vline(x, top - 6, 7, IRON[1]);
  px.hline(cx + 31, top - 3, 5, IRON[0]);
  smoke(late, cx + 31, top - 21, { rise: 13, drift: 2, n: 3, dur: 3.8, cols: ['#FFFFFF', '#BBD5E3'] });

  // the chair
  px.rect(cx - 12, top - 32, 3, 33, WOOD[2])
    .vline(cx - 12, top - 32, 33, WOOD[3]).vline(cx - 10, top - 32, 33, WOOD[1]).rect(cx - 13, top - 34, 5, 3, WOOD[1])
    .hline(cx - 13, top - 34, 5, WOOD[3]);
  px.rect(cx - 9, top - 11, 20, 2, AZURE[1]).hline(cx - 9, top - 11, 20, AZURE[3]); // a cushion
  px.rect(cx - 10, top - 9, 22, 2, WOOD[2]).hline(cx - 10, top - 9, 22, WOOD[3]).hline(cx - 10, top - 7, 22, WOOD[0]);
  px.rect(cx + 8, top - 6, 3, 7, WOOD[2]).vline(cx + 10, top - 6, 7, WOOD[1]).rect(cx - 9, top - 3, 18, 1, WOOD[0]);
  px.line(cx + 11, top - 6, cx + 14, top - 2, WOOD[0]).rect(cx + 11, top - 2, 5, 2, WOOD[2]).hline(cx + 11, top - 2, 5, WOOD[3]);
  px.sprite(TAIL, HIDE, cx - 11, top - 6);
  parts.push({ type: 'sway', px: combed(new Px(8, 8).sprite(TUFT, HIDE, 1, 1)).outline(line), x: cx + 5, y: top - 7, amp: 1, dur: 1.7 });
}

/** A cloud as they are drawn on robes: how big it has got, and which way up it rolls. */
const CLOUD = [
  '......aaaaa...........', '....aawwwwwaa..aaa....', '...awwwaaawwaaawwwa...', '..awwwawwwawwawwwwwa..', '..awwwawaawwwawwaawwa.', '.aawwwwaawwwwwwwwawwa.', 'awwwwwwwwwwwwwwaawwwa.',
  'awwaawwwwwaaawwwwwwwwa', 'awwwwawwaawwwaawwwwwwa', '.awwaawwawaawwawwaawa.', '..aaawwwwaawwwwwwaaa..', '.....aaaawwwaaaaa.....', '.........aaa..........',
];
const PUFFS = [
  [[11, 6, 2]], [[8, 7, 3], [13, 6, 3.6]], null, null, [[3, 8, 2], [9, 3, 1.6], [16, 9, 2.4], [19, 4, 1.4]], [[2, 7, 1], [9, 1, 0.9], [18, 9, 1.2]],
] as (([number, number, number][]) | null)[];
const puffs = (): Px[] => [new Px(24, 15), ...PUFFS.map((list, i) => {
  const p = new Px(24, 15), pal = { a: AZURE[3], w: '#F3FAFD' };
  if (list) { for (const [x, y, rad] of list) p.disc(x + 1.5, y + 1.5, rad, pal.w); return p.outline(AZURE[3]); }
  p.sprite(i === 2 ? CLOUD : [...CLOUD].reverse(), pal, 1, 1, { flip: i === 3 });
  return p;
})];

/** Hair on the floor, `pile` deep, and hair on its way there. */
const HAIR = { w: 42, h: 44, x: 26 }; // where the middle of the stand is on it
function clippings(pile: number, falling: number): Px {
  const p = new Px(HAIR.w, HAIR.h), foot = HAIR.h - 2;
  const heaps: [number, number, number][][] = [[], [[-13, 3, 1.4]], [[-14, 4, 2], [-8, 3, 1.6]], [[-15, 4, 2.4], [-9, 5, 3], [-3, 3, 1.6]]];
  for (const [x, rx, ry] of heaps[pile]) for (let i = -rx; i <= rx; i++) {
    const h = Math.max(1, Math.round(ry * Math.sqrt(1 - (i / (rx + 0.5)) ** 2)));
    p.vline(HAIR.x + x + i, foot - h + 1, h, (i + 9) % 3 ? CREAM[2] : CREAM[1]);
  }
  const LOCKS = [['mm.', '.mm'], ['.m', 'mm'], ['mm', 'm.'], ['.mm', 'mm.']];
  if (falling > 0 && falling < 4) for (let q = 0; q < 6; q++) p.sprite(LOCKS[q % 4], { m: q % 2 ? CREAM[2] : CREAM[1] }, HAIR.x - 18 + ((q * 5 + falling) % 15), 12 + falling * 7 + ((q * 7) % 9));
  if (falling >= 4) for (let q = 0; q < 13; q++) { // a whirl of it round the head
    const a = ((q + (falling - 4) * 0.5) / 13) * Math.PI * 2, d = 11 + (q % 3) * 2; p.sprite(LOCKS[(q + falling) % 4], { m: q % 2 ? CREAM[2] : CREAM[1] }, HAIR.x - 1 + Math.cos(a) * d, 19 + Math.sin(a) * d * 0.8);
  }
  return p.outline(line);
}

/** Drawn the other way round, the middle of its body where it was. */
const mirrored = (p: Px): Px => { const o = new Px(p.w, p.h); for (let y = 0; y < p.h; y++) for (let x = 0; x <= MID * 2; x++) o.set(MID * 2 - x, y, p.get(x, y)); return o; };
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
/**
 * The haircut. Clawd cuts away behind until far too little is left, then has the fringe off in one go; the dragon's eyes go
 * wide. It puts everything right in a flurry, runs round and holds up the mirror. The dragon likes what it sees, raises its
 * head as high as it will go and lets out a cloud, which bowls the barber over. By the time Clawd is back on its feet the
 * mane has grown again: which is how the round began.
 */
function haircut(cx: number, foot: number): Part[] {
  const snipOpen = held(SCISSORS_OPEN, { b: BRASS[1], i: IRON[1] }, [1, 2]), snipShut = held(SCISSORS, { b: BRASS[1], i: IRON[1] }, [1, 2]);
  const glass = held(['..bbb..', '.bWWab.', 'bWWaaab', 'bWaaaWb', '.baaWb.', '..bbb..', '...b...', '...b...'], { b: BRASS[1], W: WHITE, a: AZURE[3] }, [3, 7], '#86652A');
  const brush = held(['.www.', 'wWwWw', 'bbbbb', '..b..', '..b..'], { w: CREAM[2], W: CREAM[0], b: WOOD[2] }, [2, 4], WOOD[0]);
  const s = script({
    still: {}, blink: { shut: true }, left: { look: -1 }, right: { look: 1 }, low: { legs: 'folded' }, up: { right: 'up' }, wave: { right: 'out' }, cheer: { left: 'out', right: 'out' }, high: { legs: 'air', left: 'out', right: 'out' },
    open: { look: 1, right: 'up', item: snipOpen }, shut: { look: 1, right: 'up', item: snipShut }, idle: { right: 'up', item: snipOpen }, gulp: {
      look: 1, right: 'up', left: 'up', item: snipOpen, over: BANG,
    },
    brush0: { look: 1, left: 'out', right: 'up', item: brush }, brush1: { look: 1, left: 'up', right: 'out', item: brush },
    l0: { look: -1, legs: 'a' }, l1: { look: -1, legs: 'b' }, r0: { look: 1, legs: 'a' }, r1: { look: 1, legs: 'b' },
    show: mirrored(pose({ look: 1, right: 'up', item: glass })), showHigh: mirrored(pose({ look: 1, right: 'out', item: glass })), leftUp: { look: -1, left: 'up', right: 'up' },
    t0: turned(pose({ left: 'out', right: 'out', legs: 'air' }), 1), t1: turned(pose({ left: 'out', right: 'out', legs: 'air' }), 2), t2: turned(pose({ left: 'out', right: 'out', legs: 'air' }), 3), t3: pose({ left: 'out', right: 'out', legs: 'air' }),
    flat0: turned(pose({ shut: true, legs: 'a' }), 2), flat1: turned(pose({ shut: true, legs: 'b' }), 2),
    dizzy0: { shut: true, over: ['a...a', '..a..', '.....'] }, dizzy1: { shut: true, over: ['..a..', 'a...a', '.....'] }, bang: { look: -1, over: BANG }, sigh: { look: -1, legs: 'folded', shut: true },
  });
  type Name = Parameters<typeof s.put>[0];
  const hold: Beat[] = [], hair: Beat[] = [], cloudAt: Beat[] = [];
  const MOODS = {
    long: { mane: 'long' }, nod: { mane: 'long', low: 1 }, hacked: { mane: 'hacked' }, hackedNod: { mane: 'hacked', low: 1 }, back: { mane: 'hacked', side: -4 }, backNod: { mane: 'hacked', side: -4, low: 1 },
    shock: { mane: 'fringed', side: -4, eye: 'wide' }, shockUp: { mane: 'fringed', side: -1, eye: 'wide' }, fuss0: { mane: 'fringed', side: -1, low: 1, eye: 'happy' }, fuss1: { mane: 'fringed', side: 1, eye: 'happy' },
    neat: { mane: 'neat' }, look: { mane: 'neat', low: 2, eye: 'shine' }, proud: { mane: 'neat', up: true, eye: 'happy' }, proudLow: { mane: 'neat', up: true, eye: 'happy', low: 1 }, shake0: { mane: 'neat', side: -1, eye: 'happy' }, shake1: { mane: 'neat', side: 1, eye: 'happy' }, burst: { mane: 'burst' }, burstLow: { mane: 'burst', low: 1 },
  } satisfies Record<string, Mood>;
  type MoodName = keyof typeof MOODS;
  const names = Object.keys(MOODS) as MoodName[], dx = cx - 8 - DRAGON.x, dy = top - 10 - (DRAGON.h - 2);
  const feels = (n: MoodName, at = s.now()) => hold.push([at, dx, dy, names.indexOf(n)]);
  let pile = 0;
  const FALLS = 6, falls = (phase: number, at = s.now()) => hair.push([at, cx - HAIR.x, top - HAIR.h + 2, pile * FALLS + phase]);
  const drop = (at: number) => { [1, 2, 3].forEach((k, i) => falls(k, at + i * 110)); pile = Math.min(3, pile + 1); falls(0, at + 330); };

  let X = cx - 24, Y = foot - 15;
  const at = (n: Name, ms: number, up = 0) => s.put(n, ms, X, Y - up);
  /** Goes to x, up or down whatever stands in the way: `level` is how high the floor is there. */
  const level = (x: number) => (x >= cx - 33 && x < cx - 19 ? 15 : x >= cx - 19 && x < cx - 11 ? 7 : x >= cx + 17 && x < cx + 27 && climbs ? 7 : 0);
  let climbs = false;
  const walk = (goal: number, ms: number) => {
    const d = Math.sign(goal - X), [a, b]: [Name, Name] = d < 0 ? ['l0', 'l1'] : ['r0', 'r1'];
    for (let i = 0; X !== goal; i++) {
      const next = foot - level(X + d);
      if (next < Y) { at('low', 90); while (Y - 3 > next) { Y -= 3; at('cheer', 45); } Y = next; X += d; at('cheer', 60); at('low', 80); continue; } // up in a hop
      X += d;
      while (Y + 3 < next) { Y += 3; at('cheer', 45); }
      Y = next;
      at((i >> 1) % 2 ? b : a, ms);
    }
  };
  const snip = (n: number, ms: number, hits: number[] = []) => { for (let i = 0; i < n; i++) { at('open', ms); if (hits.includes(i)) drop(s.now()); at('shut', ms); } };

  feels('long'); falls(0); cloudAt.push([0, cx, top - 30, 0]);
  at('idle', 700); at('open', 160); at('shut', 120); at('open', 160); at('shut', 120); at('open', 300); // snap, snap: who is next?
  snip(3, 150, [1]); feels('nod'); at('open', 260); feels('long'); snip(4, 130, [1, 3]); feels('hacked'); at('open', 500);
  at('gulp', 900); at('still', 200); at('left', 420); at('right', 420); at('blink', 130); at('right', 380); // did anybody see that?
  feels('back'); at('idle', 420); snip(2, 170); feels('backNod'); snip(3, 90, [2]); feels('shock'); at('open', 240);
  at('gulp', 1100); feels('shockUp'); at('still', 350); // eye to eye
  for (let i = 0; i < 9; i++) { feels(i % 2 ? 'fuss0' : 'fuss1'); falls(4 + (i % 2)); at(i % 2 ? 'brush0' : 'brush1', 150); }
  falls(0); feels('neat'); at('brush0', 500); at('still', 260);
  climbs = true; at('right', 200); walk(cx + 21, 62);
  at('low', 260); at('show', 260); feels('look'); at('show', 900); at('showHigh', 260); at('show', 260); at('showHigh', 260); at('show', 420);
  feels('neat'); at('low', 240); feels('proudLow'); at('still', 130); feels('proud'); // the dragon raises its head
  at('cheer', 260); for (let i = 0; i < 2; i++) { at('low', 110); at('high', 90, 2); at('high', 130, 3); at('high', 90, 2); at('low', 100); }
  at('cheer', 420); feels('proudLow'); at('still', 220);
  feels('proud'); const blow = s.now(), mouth = [cx + 13, top - 38];
  ([
    [0, 1, 0, 0], [110, 2, 2, 1], [230, 3, 3, 4], [330, 3, 4, 9], [420, 4, 5, 14], [500, 3, 5, 19], [570, 4, 5, 23],
  ] as const).forEach(([t, n, x, y]) => cloudAt.push([blow + t, mouth[0] - 6 + x, mouth[1] - 6 + y, n]));
  at('leftUp', 610); climbs = false;
  for (let i = 0; i < 24; i++) { // head over heels
    X++; Y = Math.min(foot, Y + (i > 3 ? 2 : 0));
    const hop = i > 9 && i < 17 ? [1, 2, 3, 3, 3, 2, 1][i - 10] : 0;
    if (i % 3 === 0) cloudAt.push([s.now(), X - 13, Y - 12, i % 6 ? 3 : 4]);
    at((['t0', 't1', 't2', 't3'] as const)[(i >> 1) % 4], i < 16 ? 42 : 58, hop);
  }
  cloudAt.push([s.now(), X - 12, foot - 13, 5], [s.now() + 200, X - 10, foot - 15, 6], [s.now() + 420, X - 10, foot - 15, 0]);
  feels('neat'); for (let i = 0; i < 5; i++) at(i % 2 ? 'flat0' : 'flat1', 170);
  at('t2', 90); at('low', 160);
  for (let i = 0; i < 4; i++) at(i % 2 ? 'dizzy0' : 'dizzy1', 170);
  at('still', 200); at('left', 260);
  for (let i = 0; i < 5; i++) { feels(i % 2 ? 'shake0' : 'shake1'); at('left', 90); }
  pile = 0; feels('burst'); falls(0); at('bang', 260); feels('burstLow'); at('bang', 220); feels('long'); at('bang', 700); at('sigh', 620); at('left', 240);
  walk(cx - 24, 66);
  at('low', 200); at('idle', 300);

  const crab = s.part(), dur = crab.dur;
  return [
    act([...Array(4).keys()].flatMap((p) => [...Array(FALLS).keys()].map((f) => clippings(p, f))), inOrder(hair), dur),
    act(names.map((n) => dragon(MOODS[n])), inOrder(hold), dur),
    act(puffs(), inOrder(cloudAt), dur), crab,
  ];
}

/* ---------------------------------------------------------------- the village */
const BLUE = [AZURE[2], AZURE[1], CREAM[2], '#4B5B6B', '#3A4754'], OUTFITS: Outfit[] = [
  BLUE as Outfit, ['#3E6C94', '#2D5376', AZURE[3], '#5B5346', '#484137'], ['#B69B6E', '#977D53', AZURE[1], '#44566A', '#35444F'], [WILLOW[1], WILLOW[0], CREAM[2], '#5E5646', '#4B4438'],
  [CREAM[2], CREAM[0], AZURE[1], '#3E6C94', '#2D5376'], ['#8FB4C9', '#6C94AB', CREAM[2], '#6B5B48', '#54473A'], ['#B98A78', '#98695A', CREAM[2], '#4B5B6B', '#3A4754'],
];
type Spot = [x: number, y: number];

/** A dwelling cut into the loess, 78 wide: a bluff, an arched front, corn hung up beside the door. */
function cave(px: Px, r: Dice, x0: number, look: number): void {
  const w = 78, nz = noise2(Math.floor(r() * 1e6) + 5), shape = heightFn([
    [0, 1], [4, 12], [12, 15], [16, 33], [25, 42], [40, 47], [56, 42], [61, 29], [69, 25], [74, 9], [77, 1],
  ], 1), hgt = (x: number) => { const X = look % 2 ? w - 1 - x : x; return Math.max(1, shape(X) + (shape(X) > 20 ? Math.round((nz(x / 5, 2.2) - 0.5) * 5) : 0)); };
  for (let x = 0; x < w; x++) { // the bluff, weathered into ribs
    const h = hgt(x);
    for (let y = 0; y < h; y++) {
      const v = nz(x / 3.2, (y - h) / 26), d = y;
      px.set(x0 + x, top - h + 1 + y, d === 0 ? LOESS[5] : d < 3 ? LOESS[4] : v > 0.66 ? LOESS[4] : v < 0.24 ? LOESS[1] : v < 0.36 ? LOESS[2] : LOESS[3]);
    }
    if (r() < 0.42 && h > 10) px.vline(x0 + x, top - h, 1, WILLOW[1]).set(x0 + x, top - h - 1, r() < 0.5 ? WILLOW[2] : null);
  }
  const arch = (m: number, half: number, tall: number, door: boolean) => {
    const cy = top - tall + half;
    const within = (x: number, y: number, b: number) => (y < cy ? Math.hypot(x, (y - cy) * 1.05) <= half + b : Math.abs(x) <= half + b);
    for (let y = cy - half - 3; y <= top; y++) for (let x = -half - 3; x <= half + 3; x++) if (within(x, y, 2.4)) px.set(m + x, y, within(x, y, 0.4)
      ? WOOD[1]
      : x + (y - cy) < -half ? CREAM[3] : CREAM[2]); // plaster round it
    for (let y = cy - half; y < cy + 1; y++) for (let x = -half; x <= half; x++) if (within(x, y, -0.6)) px.set(m + x, y, (x + 40) % 3 === 0 || (y - cy + 40) % 4 === 0
      ? WOOD[0]
      : '#FBF1D6'); // paper windows behind a lattice
    px.hline(m - half, cy + 1, half * 2 + 1, WOOD[2]);
    if (door) {
      px.rect(m - 3, cy + 2, 8, top - cy - 1, AZURE[1]).vline(m - 4, cy + 2, top - cy - 1, WOOD[3]).vline(m + 5, cy + 2, top - cy - 1, WOOD[0]); // a printed cloth for a door
      for (let y = cy + 4; y < top; y += 3) for (let x = -2; x < 5; x += 3) px.set(m + x + (y % 2), y, AZURE[4]);
      px.hline(m - 3, top - 1, 8, CREAM[2]);
      px.rect(m - half + 1, cy + 3, half - 5, 6, '#FBF1D6'); for (let x = m - half + 1; x < m - 4; x += 2) px.vline(x, cy + 3, 6, WOOD[0]); px.hline(m - half + 1, cy + 5, half - 5, WOOD[0])
        .rect(m - half + 1, cy + 9, half - 5, top - cy - 8, LOESS[2]);
      px.rect(m + 6, cy + 3, half - 6, 6, '#FBF1D6'); for (let x = m + 7; x < m + half; x += 2) px.vline(x, cy + 3, 6, WOOD[0]); px.rect(m + 6, cy + 9, half - 6, top - cy - 8, LOESS[2]);
    } else {
      px.rect(m - half, cy + 2, half * 2 + 1, 8, '#FBF1D6');
      for (let x = -half; x <= half; x += 3) px.vline(m + x, cy + 2, 8, WOOD[0]);
      px.hline(m - half, cy + 6, half * 2 + 1, WOOD[0]).rect(m - half, cy + 10, half * 2 + 1, top - cy - 9, LOESS[2]).hline(m - half, cy + 10, half * 2 + 1, CREAM[2]);
    }
  };
  const flip = look % 2 === 1;
  arch(x0 + (flip ? 49 : 28), 10, 29, true); arch(x0 + (flip ? 23 : 54), 8, 23, false);
  const cx = x0 + (flip ? 34 : 41); // two strings of corn
  for (const [i, h] of [15, 12].entries()) {
    px.vline(cx + i * 3, top - 31, 3, WOOD[0]);
    for (let y = 0; y < h; y++) px.rect(cx - 1 + i * 3 + (y % 2), top - 28 + y, 2, 1, y % 3 === 2 ? BRASS[0] : (y + i) % 2 ? BRASS[2] : BEAN[1]);
  }
}

/** Dragon-beard noodles hung out to dry, 50 wide: sheets of thread between two sticks, stirring in the wind. */
function noodles(px: Px, front: Px, parts: Part[], r: Dice, x0: number): void {
  const at = (x: number, y0: number, wide: number) => {
    px.vline(x, y0, top - y0 + 1, WOOD[2])
      .vline(x + 1, y0, top - y0 + 1, WOOD[1]).vline(x + wide, y0, top - y0 + 1, WOOD[2]).vline(x + wide + 1, y0, top - y0 + 1, WOOD[1])
      .hline(x - 2, y0 + 1, wide + 6, WOOD[3]).hline(x - 2, y0 + 2, wide + 6, WOOD[1]);
  };
  at(x0 + 2, top - 45, 38);
  for (let i = 0; i < 3; i++) {
    const long = 27 + ((i * 7 + 3) % 10), p = new Px(11, long + 5);
    p.hline(0, 0, 11, WOOD[2]).hline(0, 1, 11, WOOD[1]);
    for (let x = 0; x < 11; x += 2) { // every thread hangs in a loop: down the front, up behind
      for (let y = 2; y < long; y++) p.set(x, y, (y + x * 5) % 13 < 2 ? CREAM[2] : x % 4 ? CREAM[0] : '#DCCDAE');
      if (x < 9) p.vline(x + 1, 2, long - 9 - ((x * 3) % 5), CREAM[2]);
    }
    p.hline(0, long, 11, WOOD[2]).hline(0, long + 1, 11, WOOD[0]);
    parts.push({ type: 'sway', px: p, x: x0 + 5 + i * 12, y: top - 42, amp: i === 1 ? 2 : 1, dur: T(2.6 + r() * 0.8), delay: T(-i * 0.7) });
  }
  const c = who(r, OUTFITS[pick(r, [0, 1, 3])], { h: AZURE[3], H: AZURE[2], t: CREAM[2] }); // and the one who pulls them, a skein between the hands
  lay(front, person(c, {
    head: 'scarf', body: 'jacket', left: 'wave', right: 'wave', line,
    extra: (p) => { for (let i = 0; i < 3; i++) for (let k = 0; k <= 12; k++) p.set(1 + k, 8 + i * 2 + Math.round((2.4 + i * 0.3) * Math.sin((k / 12) * Math.PI)), CREAM[3]); },
  }), x0 + 43, top - 16);
}

/** A clay stove with beans popping in the pan, 44 wide. */
function beans(px: Px, front: Px, parts: Part[], late: Part[], r: Dice, x0: number): void {
  const m = x0 + 24;
  px.rect(m - 10, top - 12, 21, 13, LOESS[2]).hline(m - 10, top - 12, 21, LOESS[4]).vline(m - 10, top - 11, 12, LOESS[3]).vline(m + 10, top - 11, 12, LOESS[1]);
  for (let y = 0; y < 3; y++) for (let x = 0; x < 21; x++) if ((x + (y % 2) * 3) % 6 === 0 || y === 2) px.set(m - 10 + x, top - 3 + y - 1, LOESS[1]);
  px.ellipse(m + 0.5, top - 3.5, 4.4, 4.4, '#6A4A38').rect(m - 4, top - 3, 9, 4, '#6A4A38');
  const flames = [['..y..', '.yYy.', 'oYWYo', 'oyWyo'], ['.y...', '.yYy.', 'oYWyo', 'oYWYo'], ['...y.', '.yYy.', 'oyWYo', 'oYWyo']];
  flames.forEach((rows, of) => parts.push({ type: 'frame', px: one(rows, { y: '#F3BE55', Y: '#F8DA8C', o: '#DE9A4A', W: '#FFF6D8' }), x: m - 2, y: top - 3, of, n: 3, dur: 0.7 }));
  for (let y = 0; y < 5; y++) { const hw = [14, 13, 12, 9, 6][y]; px.hline(m - hw, top - 17 + y, hw * 2 + 1, y === 0 ? IRON[2] : y < 3 ? IRON[1] : IRON[0]); } // the pan
  px.rect(m - 18, top - 17, 4, 2, WOOD[1]);
  for (let x = -11; x <= 11; x++) for (let y = 0; y < (Math.abs(x) < 8 ? 2 : 1); y++) px.set(m + x, top - 18 - y, (x * 3 + y * 5 + 60) % 4 === 0
    ? BRASS[0]
    : (x + y + 60) % 3 ? BEAN[0] : BRASS[2]);
  [[-8, 5], [-4, 10], [0, 15], [4, 9], [8, 6], [-1, 6], [6, 13], [-6, 14]].forEach(([dx, up], i) => {
    if (i % 2) px.sprite(['ab', 'bB'], { a: BRASS[2], b: BEAN[0], B: BRASS[0] }, m + dx, top - 18 - up);
    else parts.push({
      type: 'hop', px: new Px(4, 4).sprite(['ab', 'bB'], { a: BRASS[2], b: BEAN[0], B: BRASS[0] }, 1, 1).outline(BRASS[0]), x: m + dx - 1,
      y: top - 19 - up, dur: T(0.9 + r() * 0.6), delay: T(-i * 0.3),
    });
  });
  smoke(late, m + 13, top - 16, { rise: 20, drift: 5, n: 3, dur: 5, cols: ['#E4EAEE', '#D4DDE3'] });
  const cook = who(r, pick(r, OUTFITS), { h: CREAM[2], H: CREAM[1], t: AZURE[1] });
  lay(front, person(cook, { head: 'scarf', body: 'apron', right: 'reach', beside: 6, line, extra: (p) => p.line(14, 9, 20, 13, WOOD[1]).rect(18, 12, 3, 2, IRON[2]) }), x0 - 3, top - 16);
  const c = who(r, pick(r, OUTFITS));
  parts.push({
    type: 'hop', px: kid(c, { head: pick(r, ['buns', 'tuft', 'knit'] as const), body: 'jacket', face: 'laugh', left: 'wave', right: 'wave', line }),
    x: x0 + 35, y: top - 13, dur: T(1.8 + r()), delay: T(-r() * 2),
  });
}

/** Thin pancakes off the griddle and what goes into them, 58 wide. */
function pancakes(px: Px, under: Px, late: Part[], parts: Part[], r: Dice, x0: number): void {
  lay(under, person(who(r, pick(r, OUTFITS), { h: '#8FB4C9', H: '#6C94AB', t: CREAM[2] }), {
    head: 'scarf', body: 'apron', left: 'fore', right: 'fore', line,
  }), x0 + 12, top - 25); // behind the table
  const t0 = x0 + 1, tw = 32;
  px.rect(t0, top - 12, tw, 2, WOOD[3]).hline(t0, top - 10, tw, WOOD[1]);
  for (let x = 1; x < tw - 1; x++) px.vline(t0 + x, top - 10, x % 6 === 0 || x % 6 === 5 ? 6 : 7, x % 6 < 3 ? AZURE[1] : '#3A87B8'); // blue printed cloth
  for (let x = 4; x < tw - 2; x += 6) px.sprite(['.w.', 'w.w', '.w.'], { w: AZURE[4] }, t0 + x - 1, top - 9);
  for (const x of [t0 + 2, t0 + tw - 4]) px.rect(x, top - 4, 2, 5, WOOD[1]);
  for (let i = 0; i < 5; i++) px.hline(t0 + 2 + (i % 2), top - 13 - i, 10, i % 2 ? CREAM[1] : CREAM[3]); // a stack of them
  px.set(t0 + 5, top - 17, BRASS[1]).set(t0 + 8, top - 17, BRASS[1]).set(t0 + 7, top - 17, BRASS[2]);
  px.hline(t0 + 14, top - 14, 9, WOOD[3]).hline(t0 + 14, top - 13, 9, WOOD[1]).set(t0 + 13, top - 13, WOOD[0]).set(t0 + 23, top - 13, WOOD[0]); // the rolling pin
  px.hline(t0 + 25, top - 13, 6, AZURE[3]).hline(t0 + 26, top - 14, 4, WILLOW[1]).set(t0 + 27, top - 15, WILLOW[2]).set(t0 + 29, top - 15, WILLOW[0]); // chives
  // the griddle, on three legs over a fire
  const g = x0 + 50;
  px.hline(g - 7, top - 10, 15, IRON[2])
    .hline(g - 7, top - 9, 15, IRON[0]).vline(g - 6, top - 8, 9, IRON[1]).vline(g + 6, top - 8, 9, IRON[1]).hline(g - 5, top - 11, 11, CREAM[3])
    .hline(g - 4, top - 12, 8, CREAM[2]).set(g - 2, top - 12, BRASS[1]).set(g + 2, top - 12, BRASS[1]);
  [
    ['.y..y', 'yYy.Y', 'oYWyo'], ['y..y.', 'Y.yYy', 'oyWYo'], ['..y.y', 'yYYyy', 'oYWYo'],
  ].forEach((rows, of) => parts.push({ type: 'frame', px: one(rows, { y: '#F3BE55', Y: '#F8DA8C', o: '#DE9A4A', W: '#FFF6D8' }), x: g - 2, y: top - 4, of, n: 3, dur: 0.8 }));
  px.hline(g - 4, top - 1, 9, WOOD[1]).hline(g - 3, top, 8, WOOD[0]);
  smoke(late, g + 2, top - 15, { rise: 14, drift: 4, n: 3, dur: 4.4, cols: ['#EEF2F4', '#DCE4E8'] });
  const c = who(r, pick(r, OUTFITS)); // one is being eaten already
  parts.push({
    type: 'bob',
    px: kid(c, {
      head: pick(r, ['bare', 'buns', 'cap'] as const), body: 'jacket', right: 'hold', left: 'hold', line,
      over: (p) => p.sprite(['mm', 'gm', 'mm', 'mm'], { m: CREAM[2], g: WILLOW[1] }, 7, 7),
    }),
    x: g - 20, y: top - 13, dur: 1.4,
  });
}

const OX = [
  '....................h......h....', '....................hh....hh....', '.....................hhaahh.....', '.........aaaaa......aaaaaaaa....', '..aaaaaaaaaaaaaaa..aaalaaaaaa...', '.aaaaallllaaaaaaaaaaaalaaakaaa..', 'aaaallllllllaaaaaaaaaaaaaaaaaac.',
  'aAaaaallllaaaaaaaaaaaaaaaaaacccc', 'aAaaaaaaaaaaaaaaaaaaaaaAa.aacncn', 'aAaaaaaaaaaaaaaaaaaaaaaA...ccccc', 'aAaaaaaaaaaaaaaaaaaaaaA.........', 'a.aaaaaaaaaaaaaaaaaaaAA.........', 'b.AaaaaaaaaaaaaaaaaaAA..........', 'b.aaaAAAcccccccAAaaaD...........',
  '..aaaDDD.......DDaaaD...........', '..aaA.DD.......DDaaA............', '..aaA.DD........Daa.............', '..bbb.BB.......BBbbb............',
];
/** The first furrow: an ox, a plough, the farmer behind it. 68 wide; `flip`: to the left. */
function plough(px: Px, parts: Part[], r: Dice, x0: number, flip: boolean): void {
  for (let x = 0; x < 66; x++) if (x % 5 < 4) { const h = x % 5 === 1 || x % 5 === 2 ? 2 : 1; px.vline(x0 + 1 + x, top - h + 1, h, h === 2 ? LOESS[1] : LOESS[2]); } // turned earth
  const p = new Px(66, 28), foot = 26;
  p.sprite(OX, { a: '#C9A878', A: '#A98759', l: '#DEC59B', h: CREAM[2], k: INK, c: CREAM[2], n: '#8C6A58', b: '#6C5340', D: '#8F7350', B: '#57412F' }, 33, foot - 17);
  p.sprite(['w.w.', '.wWw', '..w.'], { w: WILLOW[1], W: WILLOW[2] }, 55, foot - 17); // a sprig of willow behind the horn
  p.line(52, foot - 14, 51, foot - 8, WOOD[0]).line(51, foot - 9, 28, foot - 3, WOOD[0]); // the beam
  p.line(16, foot - 10, 24, foot - 1, WOOD[2])
    .line(17, foot - 10, 25, foot - 1, WOOD[1]).line(20, foot - 5, 30, foot - 4, WOOD[1]).rect(24, foot - 2, 4, 2, IRON[2])
    .set(28, foot - 1, IRON[1]).set(27, foot, IRON[1]);
  p.outline(line);
  lay(p, person(who(r, OUTFITS[pick(r, [0, 1, 4])], { h: CREAM[1], H: CREAM[0], t: AZURE[1] }), { head: 'straw', body: 'jacket', right: 'fore', left: 'down', line }), 2, foot - 16);
  const c = cut(p, 0, 0)!, out = new Px(c.px.w, c.px.h); for (let y = 0; y < out.h; y++) for (let x = 0; x < out.w; x++) out.set(flip ? out.w - 1 - x : x, y, c.px.get(x, y));
  parts.push({ type: 'pace', px: out, x: x0 + 1, y: top - foot + c.y, dur: T(3.4 + r()), delay: T(-r() * 3) });
}

/** Hair that has not been cut since last year, and its colours: so much of it that the darkest would be a hole in the picture. */
const MOPS = [['#7D5A42', '#69493A'], ['#99704C', '#7F5B3E'], ['#6F6874', '#5B5561'], ['#B48A5C', '#97713F'], ['#8A6656', '#735346']];
const OVERGROWN = ['..eeeee..', '.eEeeeEe.', 'eeEeEeeEe', 'eEeeEeEee', 'eEeEeeEeE', 'eEessseEe', 'ee.csc.eE', 'e.......e'];
/** A bench, and three who wait their turn on it, 46 wide. */
function bench(px: Px, parts: Part[], r: Dice, x0: number): void {
  px.rect(x0 + 1, top - 6, 44, 2, WOOD[2]).hline(x0 + 1, top - 6, 44, WOOD[3]).hline(x0 + 1, top - 4, 44, WOOD[0]);
  for (const x of [x0 + 4, x0 + 39]) px.line(x, top - 4, x - 1, top, WOOD[1]).line(x + 1, top - 4, x + 2, top, WOOD[0]);
  const cloths = shuffled(r, OUTFITS), mops = shuffled(r, MOPS);
  [7, 22, 37].forEach((dx, i) => {
    const all = { ...who(r, cloths[i]), e: mops[i][0], E: mops[i][1] }, p = new Px(15, 21);
    p.sprite(['.jjtjJ.', 'sjjtjjs', '.jjjjJ.', '.pp.pp.', '.pp.pp.', '.bb.bb.'], all, 4, 11).sprite(OVERGROWN, all, 3, 3 + (i === 1 ? 1 : 0)).outline(line);
    parts.push({ type: i === 1 ? 'sway' : 'bob', amp: 1, px: p, x: x0 + dx - 7, y: top - 18, dur: T([1.7, 2.4, 2.1][i] + r() * 0.5), delay: T(-r() * 2) });
  });
}

/** Just out of the chair, very pleased with it, 34 wide. */
function fresh(parts: Part[], front: Px, r: Dice, x0: number): void {
  const cloths = shuffled(r, OUTFITS), look = { b: BRASS[1], a: AZURE[3], W: WHITE };
  const one0 = kid(who(r, cloths[0]), { head: 'bare', body: 'jacket', face: 'laugh', right: 'up', beside: 4, line, extra: (p) => p.sprite(['.bb.', 'bWab', 'baab', '.bb.'], look, 11, 2) });
  parts.push({ type: 'bob', px: one0, x: x0 + 1, y: top - 13, dur: 1.5, delay: T(-r()) });
  lay(front, kid(who(r, cloths[1]), { head: 'bare', body: 'jacket', left: 'wave', right: 'wave', line }), x0 + 19, top - 13); // look, all gone
}

const KITES: { rows: string[]; pal: Record<string, string>; tail: Spot[] }[] = [
  { rows: [ // a swallow, as they are painted in the north
    '..........aaa..........', '.........aaaaa.........', '.........wkakw.........', 'AA.......aaaaa.......AA', 'AAAAA....aaaaa....AAAAA', 'AwwAAAAAAaaaaaAAAAAAwwA', '.AbbwwAAAAcccAAAAwwbbA.', '.AAwwbbwwAcccAwwbbwwAA.', '..AAAwwwwAcccAwwwwAAA..',
    '....AAAAAAcccAAAAAA....', '..........ccc..........', '.........acaca.........', '.........aaaaa.........', '........aaa.aaa........', '.......aaa...aaa.......', '......aaa.....aaa......', '.....aww.......wwa.....', '.....aa.........aa.....'],
    pal: { a: AZURE[1], A: AZURE[2], w: CREAM[2], b: WILLOW[1], c: CREAM[3], k: INK }, tail: [] },
  {
    rows: ['.....aa.....', '....aabb....', '...aaabbb...', '..aaaabbbb..', '.aaaaabbbbb.', 'cccccccccccc', '.bbbbbaaaaa.', '..bbbbaaaa..', '...bbbaaa...', '....bbaa....', '.....ba.....'],
    pal: { a: WILLOW[1], b: CREAM[2], c: AZURE[1] }, tail: [[5, 12], [4, 15], [6, 18], [5, 21], [3, 24]],
  },
  {
    rows: [
      '..bb.........bb..', '.bccb.......bccb.', 'bcddcb..a..bcddcb', 'bcddccb.a.bccddcb', '.bcccccbabcccccb.', '..bbbbbbabbbbbb..',
      '....bccbabccb....', '...bcdcbabcdcb...', '...bcccb.bcccb...', '....bbb...bbb....',
    ],
    pal: { a: AZURE[0], b: AZURE[2], c: '#F0E3C7', d: WILLOW[1] }, tail: [[6, 11], [10, 11], [5, 14], [11, 14], [6, 17], [10, 17]],
  },
];
/** A child and a kite far up, 26 wide on the ground. `k`: which kite; over `keep` it flies higher. Returned: from where to where the kite is. */
function kite(front: Px, parts: Part[], r: Dice, x: number, w: number, k: number, keep: Spot): Spot {
  const { rows, pal, tail } = KITES[k % KITES.length], kw = rows[0].length, hand: Spot = [x + 12, top - 6];
  const kx = clampI(x + 16 + r() * 22, 2, Math.max(2, w - kw - 3)), low = 2 + Math.floor(r() * 14) - (k % 2) * 6, ky = kx + kw > keep[0] && kx < keep[1] ? low - 24 : low;
  const x0 = Math.min(kx, hand[0]) - 2, p = new Px(Math.max(kx + kw, hand[0]) - x0 + 4, hand[1] - ky + 6), tie: Spot = [kx + (kw >> 1) - x0, rows.length - 3];
  for (let i = 0; i <= 60; i++) {
    const t = i / 60;
    p.set(tie[0] + (hand[0] - x0 - tie[0]) * t, 2 + tie[1] + (hand[1] - ky - tie[1]) * t + 9 * t * (1 - t), '#A99A7CCC');
  } // the string, slack in the wind
  tail.forEach(([dx, dy], i) => p.set(kx - x0 + dx, dy + 1, AZURE[2]).sprite(['ab', 'ba'], { a: i % 2 ? AZURE[2] : WILLOW[1], b: CREAM[2] }, kx - x0 + dx, dy + 2));
  const body = new Px(p.w, p.h).sprite(rows, pal, kx - x0, 2).outline(line);
  lay(p, body, 0, 0);
  parts.push({ type: 'sway', px: p, x: x0, y: ky - 2, amp: 2, dur: T(3 + r() * 1.4), delay: T(-r() * 4) });
  lay(front, kid(who(r, pick(r, OUTFITS)), { head: pick(r, ['buns', 'tuft', 'knit', 'tails'] as const), body: 'jacket', face: 'up', right: 'wave', line }), x + 1, top - 13);
  return [kx, kx + kw];
}

/** A willow with its first leaves, about 38 wide and 62 high. */
function willow(px: Px, parts: Part[], r: Dice, cx: number, seed: number): void {
  const dice = rng(seed), tall = 38 + Math.floor(dice() * 6);
  for (let i = 0; i < tall; i++) {
    const x = cx + Math.round(1.6 * Math.sin(i / 11 + seed)), wd = i < 2 ? 7 : i < 8 ? 5 : 4;
    for (let k = 0; k < wd; k++) px.set(x - (wd >> 1) + k, top - i, k === 0 ? WOOD[3] : k >= wd - 1 ? WOOD[0] : (i * 3 + k * 5) % 7 < 2 ? WOOD[1] : WOOD[2]);
  }
  const head = top - tall + 2, bough: Spot[] = [];
  for (const [dx, up] of [[-14, 13], [-7, 18], [0, 21], [8, 18], [15, 12]] as const) {
    px.line(cx, head + 3, cx + dx, head - up + 8, WOOD[1]);
    if (Math.abs(dx) < 10) px.line(cx + 1, head + 3, cx + dx + 1, head - up + 8, WOOD[2]);
    bough.push([cx + dx, head - up + 8]);
  }
  // long strands from an arch over them; three sets, each with a lean of its own
  for (let set = 0; set < 3; set++) {
    const p = new Px(52, 72), ox = cx - 26, oy = head - 18;
    for (let i = set; i < 27; i += 3) {
      const k = (i - 13) / 13, x = 26 + Math.round(k * 21),
        y0 = Math.round(18 - 15 * Math.sqrt(1 - (k * 0.96) ** 2)) + (Math.abs(k) > 0.3 && dice() < 0.5 ? 2 + Math.floor(dice() * 8) : 0),
        long = 17 + Math.floor(dice() * 21) + Math.round(6 * (1 - Math.abs(k)));
      for (let y = 0; y < long; y++) {
        const X = x + Math.round(2.4 * (y / long) ** 2), c = y < 4 ? WILLOW[0] : y > long - 7 ? WILLOW[2] : WILLOW[1];
        p.set(X, y0 + y, c);
        if (y > 2 && (y + i) % 3 !== 0) p.set(X + ((y >> 1) % 2 ? 1 : -1), y0 + y, y % 4 === 0 ? WILLOW[2] : (y + i) % 5 === 0 ? WILLOW[3] : WILLOW[1]);
      }
      if (Math.abs(k) < 0.8) p.line(x, y0, 26 + Math.round(k * 12), 20, WILLOW[0]);
    }
    const c = cut(p, ox, oy)!;
    parts.push({ type: 'sway', px: c.px, x: c.x, y: c.y, amp: set === 1 ? 1 : 2, dur: T(2.8 + set * 0.5 + r() * 0.5), delay: T(-r() * 3) });
  }
  for (let i = 0; i < 2; i++) {
    const x = Math.round(cx - 14 + r() * 28), y = top - 28 - Math.round(r() * 12);
    parts.push({
      type: 'drop', px: one([['ab'], ['a', 'b']][i], { a: WILLOW[2], b: WILLOW[1] }), x, y, fall: top - y, drift: 10 + Math.floor(r() * 8),
      dur: T(9 + r() * 7), delay: T(-r() * 12),
    });
  }
}

/** A long streamer in the wind, three drawings of it, from the top of a pole. */
function streamer(px: Px, parts: Part[], x: number, y0: number, colour: number, dur: number): void {
  px.vline(x, y0, top - y0 + 1, WOOD[3]).vline(x + 1, y0 + 2, top - y0 - 1, WOOD[1]).rect(x - 1, top - 1, 4, 2, IRON[2]).set(x, y0 - 1, BRASS[1]).set(x, y0 - 2, BRASS[2]);
  const [a, A, b] = colour ? [WILLOW[1], WILLOW[0], CREAM[2]] : [AZURE[2], AZURE[1], CREAM[2]];
  for (let of = 0; of < 3; of++) {
    const p = new Px(32, 18);
    for (let i = 0; i < 28; i++) {
      const k = i / 27, y = Math.round(3 + 5 * k + 2.6 * k * Math.sin(i / 3.6 - (of * Math.PI * 2) / 3)), t = i > 23 ? 27 - i : 4;
      for (let j = 0; j <= t; j++) p.set(2 + i, y + j, j === 2 && t === 4 ? b : j > 2 ? A : a);
      if (i === 24 || i === 25) p.d[(y + 2) * p.w + 2 + i] = null;
    }
    parts.push({ type: 'frame', px: p.outline(line), x: x - 1, y: y0 - 2, of, n: 3, dur });
  }
}

/** A well with a windlass, 36 wide, and somebody at the crank. */
function well(px: Px, front: Px, parts: Part[], r: Dice, x0: number): void {
  const m = x0 + 13;
  for (const x of [m - 9, m + 8]) px.rect(x, top - 30, 2, 24, WOOD[2]).vline(x + 1, top - 30, 24, WOOD[0]);
  for (let y = 0; y < 5; y++) px.hline(m - 13 + (4 - y), top - 35 + y, 27 - (4 - y) * 2, y === 4 ? WOOD[0] : y % 2 ? LOESS[2] : LOESS[3]); // a thatch
  px.hline(m - 8, top - 22, 17, WOOD[3]).hline(m - 8, top - 21, 17, WOOD[2]).hline(m - 8, top - 20, 17, WOOD[0]); // the roller, rope round it
  for (let x = -4; x < 5; x += 2) px.vline(m + x, top - 22, 3, CREAM[1]);
  px.line(m + 10, top - 21, m + 14, top - 21, IRON[1]).line(m + 14, top - 21, m + 14, top - 16, IRON[1]);
  px.vline(m, top - 19, 3, CREAM[0]);
  parts.push({
    type: 'bob',
    px: new Px(9, 11).vline(4, 0, 3, CREAM[0])
      .sprite(['.iiii.', 'wWWWwb', 'wWwWwb', 'iiiiii', '.wWwb.'], { i: IRON[1], w: WOOD[2], W: WOOD[3], b: WOOD[1] }, 1, 3)
      .outline((c) => (c === CREAM[0] ? '' : line(c))),
    x: m - 4, y: top - 17, dur: 2.2,
  });
  for (let y = 0; y < 8; y++) for (let x = -11; x <= 11; x++) {
    const row = y >> 1, joint = (x + 40 + (row % 2) * 3) % 6 === 0 && y % 2;
    px.set(m + x, top - 7 + y, y === 0 ? '#D5DDE2' : joint || (y % 2 === 0 && y > 0 && (x + row) % 9 === 0) ? IRON[1] : x < -5 ? '#B9C5CD' : x > 6 ? '#8B9AA6' : IRON[2]);
  } // dressed stone
  px.rect(x0 + 1, top - 3, 5, 4, WOOD[2]).hline(x0 + 1, top - 3, 5, IRON[1]).hline(x0 + 2, top - 4, 3, AZURE[3]);
  lay(front, person(who(r, pick(r, OUTFITS), { h: CREAM[2], H: CREAM[1], t: AZURE[1] }), {
    head: pick(r, ['scarf', 'cap', 'knit'] as const), body: 'jacket', left: 'reach', right: 'down', line,
  }), x0 + 25, top - 16);
}

const HEN = ['..r......', '.ww....w.', 'ywkw..www', '.wwwwwww.', '..wwWWww.', '..wwwww..', '...y.y...'], CHICK = ['.yy.', 'oyky', '.yy.', '.o..'];
/** A hen and what follows her, 24 wide. */
function hens(parts: Part[], r: Dice, x0: number, flip: boolean): void {
  const put = (rows: string[], pal: Record<string, string>, x: number, type: 'bob' | 'hop', dur: number) => {
    const w = rows[0].length, p = new Px(w + 2, rows.length + 2).sprite(rows, pal, 1, 1, { flip }).outline(line);
    parts.push({ type, px: p, x: flip ? x0 + 22 - x - w : x0 + x, y: top - rows.length, dur, delay: T(-r() * dur) });
  };
  put(HEN, { w: CREAM[2], W: CREAM[0], r: '#C9776A', y: BRASS[1], k: INK }, 1, 'bob', 1.6);
  put(CHICK, { y: BEAN[2], o: BRASS[1], k: INK }, 12, 'hop', 1.3); put(CHICK, { y: BEAN[2], o: BRASS[1], k: INK }, 18, 'hop', 1.9);
}

const SWALLOW = [
  '....a.........', '....aa........', '.....aa.......', '......aaa.....', '.......aaaa...', 'a...aaaaaaaac.', '.aaaaaaaaaaaab', 'a...aaaaaaaac.',
  '.......aaaa...', '......aaa.....', '.....aa.......', '....aa........', '....a.........',
];

/* ----------------------------------------------------------------- the place */
type Act = 'cave' | 'noodles' | 'beans' | 'pancakes' | 'plough' | 'bench' | 'fresh' | 'kite' | 'willow' | 'well' | 'hens' | 'stroll';
/** How much of the village each takes. */
const ROOM: Record<Act, number> = { cave: 80, noodles: 60, beans: 52, pancakes: 60, plough: 70, bench: 48, fresh: 34, kite: 26, willow: 40, well: 43, hens: 24, stroll: 16 };
const SHOWPIECES: Act[] = ['noodles', 'beans', 'plough', 'cave'], OTHERS: Act[] = ['kite', 'willow', 'bench', 'pancakes', 'fresh', 'well', 'hens'];
/** What fills a long village, again and again. */
const FILL: Act[] = ['willow', 'cave', 'kite', 'bench', 'noodles', 'hens', 'beans', 'willow', 'plough', 'pancakes', 'fresh', 'well', 'kite'];
/** Left and right of the middle of the stand: room for posts and awning, and for a barber going head over heels. */
const STAGE: Spot = [44, 57];

function longtaitouStrip(w: number, seed: number): Strip {
  const r = rng(seed), back = new Px(w, VILLAGE_H), under = new Px(w, VILLAGE_H), mid = new Px(w, VILLAGE_H), front = new Px(w, VILLAGE_H);
  const sky: Part[] = [], far: Part[] = [], parts: Part[] = [], late: Part[] = [];
  const cx = clampI(w * (0.28 + r() * 0.4), STAGE[0], Math.max(STAGE[0], w - STAGE[1] - 1));
  const sides = [{ a: 1, b: cx - STAGE[0], acts: [] as Act[] }, { a: cx + STAGE[1], b: w - 1, acts: [] as Act[] }];
  const free = (s: (typeof sides)[number]) => s.b - s.a - s.acts.reduce((n, a) => n + ROOM[a], 0);
  /** Gives an act a place on the emptier side. False when it fits on neither. */
  const settle = (what: Act): boolean => { const [side] = sides.filter((s) => free(s) >= ROOM[what]).sort((p, q) => free(q) - free(p)); side?.acts.push(what); return side !== undefined; };
  [...shuffled(r, SHOWPIECES).slice(0, w < 420 ? 1 : 3), 'kite' as Act, 'willow' as Act, ...shuffled(r, OTHERS.slice(2)), ...shuffled(r, SHOWPIECES)].filter((a, i, l) => l.indexOf(a) === i)
    .forEach(settle);
  while (shuffled(r, FILL).filter(settle).length > 0); // then whatever fits, round after round
  while (settle('stroll'));
  const seen: Partial<Record<Act, number>> = {}, gaps: number[] = [], kites: Spot[] = [];
  for (const { a, b, acts } of sides) {
    const near = (l: Act[]) => l.reduce((n, k, i) => n + (k === l[i + 1] ? 3 : 0) + (k === l[i + 2] ? 2 : 0) + (k === l[i + 3] ? 1 : 0), 0);
    const order = Array.from({ length: 24 }, () => shuffled(r, acts)).sort((p, q) => near(p) - near(q))[0], xs = spread(r, order.map((k) => ROOM[k]), a, b, 0.3);
    order.forEach((what, i) => {
      const x = xs[i], n = (seen[what] = (seen[what] ?? -1) + 1), high = ['willow', 'kite', 'cave', 'noodles'];
      if (i && !high.includes(what) && !high.includes(order[i - 1])) gaps.push(x - 1);
      if (what === 'cave') cave(back, r, x + 1, n + (seed & 1));
      else if (what === 'noodles') noodles(mid, front, parts, r, x);
      else if (what === 'beans') beans(mid, front, parts, late, r, x + 3);
      else if (what === 'pancakes') pancakes(mid, under, late, parts, r, x + 1);
      else if (what === 'plough') plough(mid, parts, r, x + 1, r() < 0.5);
      else if (what === 'bench') bench(mid, parts, r, x + 1);
      else if (what === 'fresh') fresh(parts, front, r, x);
      else if (what === 'kite') kites.push(kite(front, sky, r, x + 4, w, n + (seed % 3), [cx - STAND - 8, cx + STAND + 12]));
      else if (what === 'willow') willow(mid, far, r, x + 19, seed + x * 7);
      else if (what === 'well') well(mid, front, parts, r, x + 4);
      else if (what === 'hens') hens(parts, r, x, r() < 0.5);
      else lay(front, person(who(r, pick(r, OUTFITS)), {
        head: pick(r, ['bun', 'cap', 'knit', 'bare', 'scarf'] as const), body: 'jacket', right: pick(r, ['wave', 'hip', 'down'] as const), line,
      }), x, top - 16);
    });
  }
  stand(back, mid, parts, late, r, cx);
  const poles: number[] = [];
  for (const x of gaps) if (x > 4 && x < w - 32 && !poles.some((o) => Math.abs(o - x) < 70)
    && !kites.some(([p, q]) => x < q + 4 && x + 34 > p)) { streamer(back, far, x, top - 62 - (x % 7), poles.length % 2, T(1.1 + r() * 0.3)); poles.push(x); }

  // ---- the ground: trodden loess, stones in it, and the first green
  const nz = noise2(seed + 21);
  for (let x = 0; x < w; x++) for (let y = 0; y < 9; y++) {
    const v = nz(x / 5, y / 2.2);
    mid.set(x, G + y, y === 0 ? LOESS[4] : y === 1 ? (v > 0.6 ? LOESS[4] : LOESS[3]) : v > 0.7 ? LOESS[3] : v < 0.27 ? LOESS[1] : LOESS[2]);
  }
  for (let i = 0; i < w / 17; i++) { const x = Math.floor(r() * (w - 4)), y = G + 3 + Math.floor(r() * 4); mid.hline(x, y, 3, LOESS[4]).hline(x, y + 1, 3, LOESS[0]); }
  back.outline(line);
  mid.outline(line);
  for (const layer of [under, mid, front]) for (let i = 0; i < layer.d.length; i++) if (layer.d[i]) back.d[i] = layer.d[i];
  for (let x = 1; x < w - 2; x += 2 + Math.floor(r() * 9)) if (Math.abs(x - cx) > STAND + 3 && r() < 0.6
    && !back.get(x, top)) { back.vline(x, top - Math.floor(r() * 2), 3, WILLOW[1]); if (r() < 0.6) back.set(x + 1, top, WILLOW[0]).set(x - 1, top, WILLOW[2]); }
  const birds = Math.max(1, Math.round(w / 420));
  for (let i = 0; i < birds; i++) {
    const y = -52 + Math.floor(r() * 18), p = one(SWALLOW, { a: '#3F6A8C', c: CREAM[0], b: BRASS[0] });
    sky.push({ type: 'cross', px: p, x: Math.floor(w * (0.15 + r() * 0.6)), y, from: -Math.floor(w), to: Math.floor(w), rise: 14, dur: T(26 + r() * 14), delay: T(-r() * 26) });
  }
  return { px: back, landmark: cx, box: boxOf(w, VILLAGE_H, cx - STAND - 6, top - 76, cx + STAND + 5, top + 1), parts: [...sky, ...far, ...parts, ...late, ...haircut(cx, top + 1)] };
}

/* ------------------------------------------------------------- the terraces */
const FIELDS = [['#EFE6D3', '#E8DCC2', '#DCCBA9'], ['#EBDDC0', '#E2D0AC', '#D2BB90'], ['#E7D5B2', '#DCC69B', '#C9AE7F']];
function longtaitouBack(w: number, seed: number): Px {
  const r = rng(seed * 13 + 9), h = BACKDROP_H, px = new Px(w, h);
  // wind in the sky: long flat clouds, all blown the same way
  for (let i = 0; i < Math.max(3, w / 70); i++) {
    const x = Math.floor(r() * w), y = 8 + Math.floor(r() * 44), wd = 26 + Math.floor(r() * 46);
    for (let k = 0; k < 4; k++) px.hline(x + k * 7 - (k % 2) * 9, y + k, Math.max(8, wd - Math.abs(k - 1) * 12), ['#D5E8F2', '#C6DFED', '#CFE4F0', '#E1EFF6'][k]);
  }
  const ridge = (base: number, amp: number, wave: number) => {
    const nz = noise2(Math.floor(r() * 1e6) + 7);
    return Array.from({ length: w }, (_, x) => Math.round(base + (nz(x / wave, 0.4) - 0.5) * 2 * amp));
  };
  const blue = ridge(116, 13, 46); // hills so far off that they are blue
  for (let x = 0; x < w; x++) for (let y = h - blue[x]; y < h; y++) px.set(x, y, y - h + blue[x] < 2 ? '#BFD8E7' : '#D3E5EF');
  FIELDS.forEach(([lit, body, rim], n) => {
    const tops = ridge([105, 87, 66][n], [12, 13, 11][n], [58, 72, 90][n]), nz = noise2(seed + n * 9 + 3), step = [6, 8, 10][n];
    for (let x = 0; x < w; x++) for (let y = h - tops[x]; y < h; y++) { // cut into steps: a bright field, a bank under it
      const d = y - h + tops[x] + Math.round(nz(x / 40, n) * 6), k = d % step;
      px.set(x, y, y === h - tops[x]
        ? rim
        : k === step - 1 ? rim : k === step - 2 ? body : (Math.floor(d / step) + n) % 3 === 0 && k < step - 2 && nz(x / 30 + 5, Math.floor(d / step) * 3.7) > 0.62 ? '#DDE3AE' : lit);
    }
    if (!n) return;
    for (let x = 8 + Math.floor(r() * 30); x < w - 14; x += 34 + Math.floor(r() * 60)) { // doors in the bank, two or three together
      for (let q = 0, m = 2 + Math.floor(r() * 2); q < m; q++) {
        const X = x + q * 9, y = h - tops[clampI(X, 0, w - 1)] + step + 5;
        px.sprite(['..ooo..', '.owwwo.', 'owdddwo', 'owdddwo', 'owdddwo'], { o: rim, w: '#F7EEDB', d: '#C2A584' }, X, y);
      }
    }
    for (let x = Math.floor(r() * 24); x < w; x += 20 + Math.floor(r() * 46)) for (let q = 0, m = 2 + Math.floor(r() * 4); q < m; q++) { // poplars in rows, hardly green yet
      const X = x + q * 5, y = h - tops[clampI(X, 0, w - 1)], tall = 9 + n * 3 + Math.floor(r() * 5);
      px.vline(X, y - 3, 4, '#C8B695'); for (let i = 0; i < tall; i++) {
        const half = i < 1 || i > tall * 0.62 ? 0 : 1;
        for (let k = -half; k <= half; k++) px.set(X + k, y - 3 - i, k < 0 ? '#E3E8B4' : k > 0 ? '#C5CF8C' : '#D5DC9F');
      }
    }
  });
  mist(px, { from: 82, to: 34, seed });
  return px;
}

/* --------------------------------------------------- particles and creature */
const particles: ParticleSet = {
  speed: [16, 30],
  items: [
    [26, (r) => one(pick(r, [['.a.', 'aba', '.a.'], ['.aa.', 'abba', '.aa.'], ['a.a', '.b.', 'a.a']]), { a: '#CBD8A6', b: '#F4F8DF' }), 'fall'], // catkin down
    [26, (r) => one(pick(r, [['a..', '.ab', '..b'], ['aab'], ['..a', '.a.', 'b..'], ['ab', '.b']]), { a: WILLOW[1], b: WILLOW[2] }), 'fall'],
    [14, (r) => one(pick(r, [['ab', 'bc'], ['.ab', 'abc', 'bc.']]), { a: BRASS[2], b: '#DDB65C', c: BRASS[0] }), 'still'], // a bean that got away
    [8, () => one(['a...a', '.a.a.', '..a..'], { a: '#6FA9C9' }), 'still'], // a swallow, far up
  ],
};
const PUP = [
  '.....g.g...g.g..', '.....gh....gh...', '......h.....h...', '......maaaaaa...', '.....mmaawkaaaa.', '....mmmaakkalana', 'm....mmaaaaallaa', 'mm..mmaappacccc.', 'mma..mmaaaacccc.', '.laa.maaaaaAA...', '..laaaaaaccc....', '...Aaaaaaccc....', '....aaAAaaaA....', '....aa...aa.....', '....ww...ww.....',
];
const critter: Critter = { px: new Px(18, 17).sprite(PUP, { ...HIDE, g: '#C79A3E', h: '#A07C32' }, 1, 1).outline((c) => (c === '#C79A3E' || c === '#A07C32' ? '' : line(c))), faces: 1 };

export const art: SkinArt = { stripH: VILLAGE_H, strip: longtaitouStrip, backdrop: longtaitouBack, particles, critter };
