// The Laba Festival: a cold morning in a northern courtyard, and one pot of porridge big enough for the village. It
// stands on a brick stove with a staging of planks over it, where Clawd is the cook. Beans are washed and sorted at a low
// table, garlic is put up in vinegar until it turns jade green, dates and corn hang to dry, everybody has a bowl.
import { BACKDROP_H } from '../look';
import { Px, hexToRgb, noise2, rgbToHex, rng, type Dice } from './px';
import { T, boxOf, clampI, fillBelow, hillLine, lay, mist, one, pick, shuffled, smoke, spread } from './kit';
import { BANG, CELL, MID, held, pose, script } from './clawd';
import { FEET, GREY, KID_FEET, KID_WAIST, SKINS, WAIST, edge, kid as child0, person as person0, who, type KidLook, type Look, type Outfit, type Who } from './folk';
import { act, inOrder } from './stage';
import type { Beat, Critter, Part, ParticleSet, SkinArt, Strip } from './types';

const YARD_H = 100;
const G = YARD_H - 9, top = G - 1; // the first row of the paving, and the row that feet stand on

const PLUM = ['#54303F', '#743F55', '#955C72', '#B98397', '#DDB9C4']; // jujube, dark to light
const CLAY = ['#62424F', '#7A5564', '#936C7B', '#B4909B', '#DCC3C9']; // the big pot
const BRICK = ['#8E6C72', '#AD8B8D', '#C8ABA7', '#E0CBC2'];
const MILLET = ['#B98F4C', '#DDB565', '#F0D595', '#FBEDC8'];
const CREAM = ['#CDB899', '#E8D8BC', '#F8EDD8', '#FFF9EC'];
const JADE = ['#2F7F67', '#4FA886', '#8FD3AE', '#D3F0D8'];
const WOOD = ['#694640', '#8B6257', '#AF8874', '#D3B196'];
const PAVE = ['#8F747C', '#B39AA0', '#C9B4B6', '#DDCCCB', '#EADDD9'];
const PORRIDGE = ['#8E5468', '#B57F92', '#CFA2AF', '#EACBD0'];
const PERSIMMON = ['#B8623A', '#DE8A4C', '#F2B27A'], CORD = '#A08A84', EMBER = ['#C7523C', '#F0994A', '#FBD07A', '#FFF1C6'];
const STEAM = ['#E9DBE1', '#DAC6D0', '#F1E7EA'];
/** What goes into it: red beans, mung beans, millet, lotus seeds, black rice, peanuts, dates, white beans. */
const GRAINS = [
  ['#A2485A', '#C46E7C'], ['#7D9E5C', '#A5C17F'], ['#E3B24C', '#F4D382'], ['#EADBB8', '#FFF7E0'], ['#5B4356', '#7E6379'], ['#C98B72', '#E3B19A'],
  ['#8A3144', '#B05468'], ['#F1E4D0', '#FFFBF0'],
];

/** The line around things here: a deeper shade of the thing's own colour. */
function line(c: string): string {
  if (c.length > 7 || c === CORD) return '';
  if (CREAM.includes(c)) return '#A98F7C';
  if (MILLET.includes(c)) return '#9C7434';
  if (JADE.includes(c)) return '#2A6F5B';
  if (CLAY.includes(c)) return '#4C303D';
  if (EMBER.includes(c)) return '';
  if (SKINS.includes(c) || c === '#F2A08E') return edge(c);
  const [R, Gr, B] = hexToRgb(c), l = (R * 0.3 + Gr * 0.59 + B * 0.11) / 255, k = l > 0.6 ? 0.56 : l > 0.35 ? 0.62 : 0.74;
  return rgbToHex(R * k + 14, Gr * k, B * k + 8);
}
type Spot = [x: number, y: number];
const person = (pal: Who, look: Look): Px => person0(pal, { line, ...look }), kid = (pal: Who, look: KidLook): Px => child0(pal, { line, ...look });
/** Puts a drawing on another one. */

/* ------------------------------------------------------ the pot, the stove, the staging */
const RIM = 48; // the middle of its mouth; the porridge stands three rows lower at the front
const PLANK = 42; // the first row of the plank over it
const SACKS = -46, LADDER = -33, END = 26; // from the middle of the pot: the sacks, the ladder, the end where bowls are let down
/** How wide the belly is at each row under the rim. */
const belly = (y: number): number => { const k = (y - RIM) / 25; return Math.round(19 + 6.4 * Math.sin(Math.min(1, k * 1.12) * Math.PI) ** 0.75 - 1.2 * k); };
function pot(px: Px, cx: number): void {
  // the stove: courses of brick, a slab on top, an arch with the fire in it
  const x0 = cx - 26, y0 = top - 17;
  for (let y = y0; y <= top; y++) for (let x = 0; x < 53; x++) {
    const row = Math.floor((y - y0) / 4), joint = (y - y0) % 4 === 3 || ((x + (row % 2 ? 4 : 0)) % 8 === 7 && (y - y0) % 4 < 3);
    px.set(x0 + x, y, joint ? BRICK[3] : (x * 3 + row * 7) % 11 === 0 ? BRICK[2] : x > 44 ? BRICK[0] : BRICK[1]);
  }
  px.rect(cx - 28, y0 - 2, 57, 3, CREAM[1]).hline(cx - 28, y0 - 2, 57, CREAM[3]).hline(cx - 28, y0, 57, CREAM[0]);
  px.ellipse(cx + 0.5, top - 4.5, 10.5, 10.5, BRICK[3]).rect(cx - 10, top - 4, 21, 5, BRICK[3]);
  for (let a = 0; a <= 8; a++) { const t = (a / 8) * Math.PI; px.line(cx + Math.cos(t) * 8, top - 4 - Math.sin(t) * 8, cx + Math.cos(t) * 10, top - 4 - Math.sin(t) * 10, BRICK[0]); }
  px.ellipse(cx + 0.5, top - 4.5, 8.5, 8.5, '#71464E').rect(cx - 8, top - 4, 17, 5, '#71464E');
  px.ellipse(cx + 0.5, top - 3.5, 7, 6, '#9E5148').rect(cx - 6, top - 3, 13, 4, '#9E5148');
  for (const [a, b] of [[-7, 4], [-3, 7], [-6, 6]]) px.line(cx + a, top - 1, cx + b, top - 2 + (a % 2), WOOD[1]); // logs
  px.hline(cx - 7, top, 15, WOOD[0]);
  // a stack of bowls on either end of the slab
  for (const [x, n] of [[cx - 27, 3], [cx + 23, 2]]) for (let i = 0; i < n; i++) px.hline(x, y0 - 3 - i * 2, 5, i % 2 ? PLUM[3] : CREAM[2])
    .hline(x + 1, y0 - 3 - i * 2 + 1, 3, i % 2 ? PLUM[2] : CREAM[1]).hline(x, y0 - 4 - i * 2, 5, CREAM[3]);
  // the pot: glaze lit from the left, a band of slip with dates on it, lugs
  for (let y = RIM; y <= y0; y++) {
    const hw = belly(y);
    for (let x = -hw; x <= hw; x++) {
      const k = x / hw, tone = k < -0.84 ? 2 : k < -0.5 ? 3 : k < 0.1 ? 2 : k < 0.66 ? 1 : 0;
      px.set(cx + x, y, CLAY[tone]);
    }
  }
  for (let y = RIM + 8; y <= RIM + 15; y++) { // the band
    const hw = belly(y), e = y === RIM + 8 || y === RIM + 15;
    for (let x = -hw; x <= hw; x++) {
      const k = x / hw, m = ((x + 60) % 10) - 5, d = Math.abs(m) + Math.abs(y - RIM - 11.5) * 1.3;
      const c = e
        ? MILLET[k > 0.6 ? 0 : 1]
        : d < 3.4 ? (d < 1.4 ? PLUM[3] : PLUM[1]) : Math.abs(m) === 5 && Math.abs(y - RIM - 11.5) < 1 ? JADE[1] : k > 0.62 ? MILLET[1] : k < -0.45 ? MILLET[3] : MILLET[2];
      px.set(cx + x, y, c);
    }
  }
  for (let y = RIM + 6; y < RIM + 21; y++) if (y < RIM + 8 || y > RIM + 15) px.set(cx - Math.round(belly(y) * 0.68), y, CLAY[4]).set(cx - Math.round(belly(y) * 0.68) + 1, y, CLAY[4]);
  px.hline(cx - 14, y0 - 1, 29, CLAY[0]).hline(cx - 17, y0 - 2, 35, CLAY[1]);
  for (const s of [-1, 1]) for (let i = 0; i < 7; i++) {
    const x = cx + s * (22 + [1, 3, 4, 4, 4, 3, 1][i]);
    px.set(x, RIM + 2 + i, s < 0 ? CLAY[3] : CLAY[1]).set(x - s, RIM + 2 + i, i === 0 || i === 6 ? CLAY[1] : s < 0 ? CLAY[2] : CLAY[0]);
  }
  // its mouth: a lip, the porridge in it with what is in the porridge
  px.ellipse(cx + 0.5, RIM + 0.5, 21.4, 5.4, CLAY[1]).ellipse(cx + 0.5, RIM + 0.2, 21, 4.8, (x) => (x < cx - 6 ? CLAY[4] : x < cx + 9 ? CLAY[3] : CLAY[2]));
  px.ellipse(cx + 0.5, RIM + 0.8, 18.6, 3.7, PORRIDGE[0])
    .ellipse(cx + 0.5, RIM + 1.4, 18, 3.2, (x, y) => ((x * 5 + y * 11) % 13 === 0 ? PORRIDGE[2] : (x * 3 + y * 5) % 17 === 0 ? PORRIDGE[3] : PORRIDGE[1]));
  [
    [-13, 1], [-8, 3], [-3, 0], [2, 3], [7, 1], [12, 2], [-6, 1], [10, 0], [-11, 2], [4, 1],
  ].forEach(([dx, dy], i) => { const [a, b] = GRAINS[[6, 3, 2, 6, 1, 3, 0, 2, 5, 3][i]]; px.set(cx + dx, RIM + dy, a).set(cx + dx + 1, RIM + dy, b); });
}
/** A plank across the back of the pot's mouth, a ladder up to it on the left, a post on the right. */
function staging(px: Px, cx: number): void {
  px.rect(cx + 30, PLANK + 2, 2, top - PLANK - 1, WOOD[2]).vline(cx + 31, PLANK + 2, top - PLANK - 1, WOOD[1]);
  px.line(cx + 24, PLANK + 2, cx + 30, PLANK + 9, WOOD[1]);
  for (const x of [LADDER - 4, LADDER + 3]) px.rect(cx + x, PLANK - 5, 2, top - PLANK + 6, WOOD[2])
    .vline(cx + x + 1, PLANK - 5, top - PLANK + 6, WOOD[1]).hline(cx + x, PLANK - 5, 2, WOOD[3]);
  for (let y = PLANK + 4; y < top; y += 4) px.hline(cx + LADDER - 2, y, 5, WOOD[3]).hline(cx + LADDER - 2, y + 1, 5, WOOD[1]);
  px.hline(cx + LADDER - 5, PLANK, END - LADDER + 13, WOOD[3]).hline(cx + LADDER - 5, PLANK + 1, END - LADDER + 13, WOOD[1]);
  for (let x = LADDER - 1; x < END + 6; x += 9) px.set(cx + x, PLANK, WOOD[2]);
}

const SACK = ['...ss...', '..sSSs..', '.kkkkkk.', '..sSSs..', '.sSSSSs.', 'sSSSSSSd', 'sSSqqSSd', 'sSSqqSSd', 'sSSSSSSd', '.sSSSSd.'];
const sackPal = (q: string) => ({ s: CREAM[1], S: CREAM[2], d: CREAM[0], k: PLUM[2], q });
const OPEN_SACK = ['...gGg...', '..gGgGGg.', '.gGgGgGgG', 'rRRRRRRRr', 'RrRrRrRrR', '.sSSSSSd.', 'sSSSSSSSd', 'sSSSSSSSd', 'sSSSSSSSd', '.sSSSSSd.'];
const BOWL = ['.qqq.', 'wwwww', 'pwpwp', '.www.'], BOWL_PAL = { q: PORRIDGE[1], w: CREAM[3], p: PLUM[2] };

/* ---------------------------------------------------------------- the cook */
const LADLE = ['#D9B48C', '#B98E6A', '#8A6148'];
/** Something of it at each step of a sweep: the hand is at (12, 12), the porridge takes what is under row 21. */
function ladles(): Px[] {
  const draw = (d: number) => {
    const p = new Px(26, 25);
    p.line(12 - d, 2, 12 + d, 20, LADLE[0]).line(13 - d, 2, 13 + d, 20, LADLE[1]);
    p.set(12 - d, 1, LADLE[0]).set(13 - d, 1, LADLE[1]);
    p.outline(LADLE[2]);
    for (let y = 21; y < 25; y++) for (let x = 0; x < 26; x++) p.d[y * 26 + x] = null;
    p.hline(10 + d, 21, 6, PORRIDGE[3]).hline(8 + d, 20, 2, PORRIDGE[3]).hline(16 + d, 20, 2, PORRIDGE[3]).hline(9 + d, 22, 7, PORRIDGE[0]);
    return p;
  };
  return [new Px(26, 25), ...[-6, -4, -2, 0, 2, 4, 6].map(draw)];
}
/** A bubble that swells out of the porridge and bursts. Its foot is on row 17, its middle at column 12. */
function bubbles(): Px[] {
  const ball = (rad: number) => {
    const p = new Px(26, 20), cy = Math.round(17 - rad * 0.8) + 0.5;
    p.disc(12.5, cy, rad, (x, y) => (x + 0.5 - 12.5 < -rad * 0.2 && y + 0.5 - cy < -rad * 0.1 ? PORRIDGE[2] : PORRIDGE[1]));
    p.outline(PORRIDGE[0]);
    if (rad > 2) p.set(12 - rad * 0.45, cy - rad * 0.5, '#FFF4F1').set(12 - rad * 0.45 - 1, cy - rad * 0.5 + 1, '#FFF4F1');
    if (rad > 4) p.set(12 - rad * 0.45 + 1, cy - rad * 0.5, '#FFF4F1').set(12 + rad * 0.5, cy + rad * 0.4, PORRIDGE[3]);
    for (let y = 18; y < 20; y++) for (let x = 0; x < 26; x++) p.d[y * 26 + x] = null;
    return p;
  };
  const burst = (d: number) => {
    const p = new Px(26, 20);
    for (let q = 0; q < 9; q++) {
      const a = Math.PI * (q / 8), x = 12 + Math.cos(a) * d * 1.1, y = 10 - Math.sin(a) * d * 0.8 + d * 0.35;
      p.rect(x, y, 2, q % 2 ? 1 : 2, q % 3 ? PORRIDGE[1] : PORRIDGE[2]);
    }
    return p;
  };
  return [new Px(26, 20), ...[1.6, 2.6, 3.8, 5, 6.2, 7.2].map(ball), burst(5), burst(9), burst(11)];
}
/** Beans on their way from a sack into the pot. */
function pour(): Px[] {
  const draw = (f: number) => {
    const p = new Px(12, 21);
    for (let i = 0; i < 9; i++) {
      const t = (i + f / 3) / 9, x = 2 + t * 5, y = 1 + 18 * t * t + t;
      const [a, b] = GRAINS[[0, 2, 1, 6, 2, 0, 5, 1, 2][i]];
      p.set(x, y, a).set(x + 1, y, b).set(x + (i % 2 ? 2 : -1), y + 1, a);
    }
    return p;
  };
  return [new Px(12, 21), draw(0), draw(1), draw(2)];
}
/** The basket on its string: how far down it is, with a bowl in it and without. */
const DROP = 10;
function baskets(): Px[] {
  const draw = (k: number, full: boolean) => {
    const p = new Px(12, 48), y = 3 + k * 3;
    p.sprite(['.c...c.', 'c.....c', 'wWwWwWw', 'WwWwWwW', '.wWwWw.'], { c: WOOD[1], w: MILLET[1], W: MILLET[0] }, 2, y);
    if (full) p.sprite(['.qqq.', 'wwwww'], BOWL_PAL, 3, y);
    p.outline(line).vline(5, 0, y, CORD);
    return p;
  };
  return [new Px(12, 48), ...Array.from({ length: DROP + 1 }, (_, k) => draw(k, true)), ...Array.from({ length: DROP + 1 }, (_, k) => draw(k, false))];
}

/**
 * Clawd cooks. It stirs, tastes, burns itself, decides that beans are what is missing, fetches a sack up the ladder and
 * tips it in; the pot answers with a bubble that bursts in its face. It licks that off: now it is right. The first bowl
 * goes down on a string to the child who has been waiting. Ladle, beans, bubble, basket and child keep time with it.
 */
function cook(cx: number, r: Dice): Part[] {
  const up = PLANK, down = top + 1;
  const plain = (p: Px, rows: string[], pal: Record<string, string>, x: number, y: number) => {
    const q = new Px(CELL.w, CELL.h).sprite(rows, pal, x, y).outline(line);
    lay(p, q, 0, 0);
    return p;
  };
  const beans = ['..kkk....', '.sSSSs...', 'sSSqSSSs.', 'sSqqqSSd.', '.sSSSSd..'], bag = sackPal(GRAINS[0][0]);
  const carry = (more: object) => plain(pose({ left: 'over', right: 'over', ...more }), beans, bag, MID - 4, 6);
  const tip = (more: object) => plain(pose({ look: 1, left: 'over', right: 'out', ...more }), ['.sss....', 'sSSSsk..', 'sSqSSkk.', 'sSSSsSk.', '.sss..k.'], bag, MID - 2, 7);
  const taste = (more: object, hot = false) => {
    const p = pose({ look: 1, right: 'up', ...more });
    plain(p, ['......l', '.....lL', '....lL.', '...lL..', 'lqqL...', 'lllL...'], { l: LADLE[0], L: LADLE[1], q: PORRIDGE[1] }, MID + 5, 10);
    if (hot) p.sprite(['s..s', '.s..', 's..s'], { s: STEAM[1] }, MID + 6, 5);
    return p;
  };
  /** Porridge over its head and running down its face, claws and feet still red; `n` is how much is left. */
  const messy = (n: number, more: object) => {
    const p = pose(more), y0 = CELL.h - 7,
      rows = ['0010100000', '0110110100', '0110110110', '0111110110', '0011010110', '0010000100'].map((x) => x.slice(0, 9)); // 0 goes on first and comes off last
    rows.forEach((row, y) => [...row].forEach((k, x) => {
      if (p.get(MID - 4 + x, y0 + y) === '#D77757' && y < 5
        && ((n > 2 && (y < 2 || (y < 4 && x % 3 !== 1)))
          || (n === 2 ? k === '1' || y === 0 : y < 2 && x % 4 === 1))) p.set(MID - 4 + x, y0 + y, (y === 0 && x > 0 && x < 5) || (x === 1 && y === 1)
            ? PORRIDGE[2]
            : y === 4 && x % 3 === 2 ? PORRIDGE[0] : PORRIDGE[1]);
    }));
    if (n > 1) p.hline(MID - 3, y0 - 1, 3, PORRIDGE[1])
      .set(MID - 2, y0 - 2, PORRIDGE[2]).hline(MID + 1, y0 - 1, 3, PORRIDGE[1]).set(MID + 5, y0 + 2, PORRIDGE[1]).set(MID - 5, y0 + 4, PORRIDGE[1]);
    if (n > 2) p.set(MID + 2, y0 + 5, PORRIDGE[1]).set(MID - 1, y0 + 5, PORRIDGE[2]).set(MID + 6, y0 - 2, PORRIDGE[1]).set(MID - 6, y0 - 1, PORRIDGE[1]);
    return p;
  };
  const hot = (rows: string[], more: object) => { const p = pose(more); p.sprite(rows, { a: STEAM[1], b: STEAM[0] }, MID - 5, 3); return p; };
  const PUFFS = [['.a.......a.', 'aba.....aba', '.a.......a.', '..a.....a..'], ['a.........a', '.a.......a.', 'aba.....aba', '.a.......a.']];
  const bowl = held(BOWL, BOWL_PAL, [1, 2]); bowl.px.outline(line);
  const s = script({
    still: {}, blink: { shut: true }, left: { look: -1 }, right: { look: 1 }, up: { right: 'up' }, out: { right: 'out' },
    cheer: { left: 'out', right: 'out' }, high: { legs: 'air', left: 'out', right: 'out' }, low: { legs: 'folded' },
    l0: { look: -1, legs: 'a' }, l1: { look: -1, legs: 'b' }, r0: { look: 1, legs: 'a' }, r1: { look: 1, legs: 'b' },
    stir: { look: 1, right: 'fore' }, stir0: { look: 1, right: 'fore', legs: 'a' }, stir1: { look: 1, right: 'fore', legs: 'b' }, stirBlink: { shut: true, right: 'fore' },
    sip: taste({}, true), sipped: taste({ shut: true }), ouch: { look: 1, over: BANG, left: 'up', right: 'up' }, hot0: hot(PUFFS[0], { shut: true, legs: 'air', left: 'out', right: 'out' }), hot1: hot(PUFFS[1], { legs: 'air', left: 'up', right: 'up' }),
    c0: { legs: 'a', left: 'up', right: 'down' }, c1: { legs: 'b', left: 'down', right: 'up' }, // on the ladder
    sack: carry({}), sackL0: carry({ look: -1, legs: 'a' }), sack0: carry({ look: 1, legs: 'a' }), sack1: carry({ look: 1, legs: 'b' }), sackLow: carry({ legs: 'folded' }),
    tip0: tip({}), tip1: tip({ legs: 'a' }), over: { look: 1, legs: 'folded' }, stare: { look: 1, left: 'up' },
    splat: messy(3, { shut: true, left: 'out', right: 'out' }), mess: messy(3, { shut: true }), messy: messy(3, {}), messL: messy(2, { look: -1 }), messR: messy(2, { look: 1 }), lick: messy(1, { shut: true, right: 'up' }), yum: messy(1, { over: ['a.a.a', '.aaa.', 'aaaaa', '.aaa.', 'a.a.a'] }), yum1: messy(1, { over: ['.....', '..a..', '.aaa.', '..a..', '.....'] }),
    serve: { look: 1, right: 'fore', item: bowl }, serve0: { look: 1, legs: 'a', right: 'fore', item: bowl }, serve1: { look: 1, legs: 'b', right: 'fore', item: bowl }, let: { look: 1, right: 'fore' }, let1: { look: 1, right: 'fore', legs: 'a' },
  });
  type Name = Parameters<typeof s.put>[0];
  const spoon: Beat[] = [], stream: Beat[] = [], bubble: Beat[] = [], line0: Beat[] = [];
  let X = cx - 14, Y = up;
  const at = (n: Name, ms: number, lift = 0) => s.put(n, ms, X, Y - lift);
  const walk = (goal: number, ms: number, a: Name, b: Name) => { for (let i = 0; X !== goal; i++) { X += Math.sign(goal - X); at((i >> 1) % 2 ? b : a, ms); } };
  const climb = (goal: number, ms: number, a: Name, b: Name) => { for (let i = 0; Y !== goal; i++) { Y += Math.sign(goal - Y); at((i >> 2) % 2 ? b : a, ms); } };
  const hops = (n: number, name: Name = 'high') => { for (let i = 0; i < n; i++) { at('low', 110); at(name, 90, 2); at(name, 150, 4); at(name, 90, 2); at('low', 100); } };
  const ladleAt = (n: number) => spoon.push([s.now(), X + 8 - 12, Y - 3 - 12, n]);
  /** Round and round, one sweep to a turn, going a little to one side with it. */
  const stir = (turns: number, dir: number) => {
    const sweep = [1, 2, 3, 4, 5, 6, 7, 6, 5, 4, 3, 2];
    for (let i = 0; i < turns * 12; i++) { if (i % 3 === 2) X += dir; ladleAt(sweep[i % 12]); at(i % 24 === 17 ? 'stirBlink' : i % 6 < 3 ? 'stir0' : 'stir1', 105); }
  };
  stir(3, 1); stir(1, -1);
  ladleAt(0); at('sip', 620); at('sipped', 520); at('sip', 260);
  at('ouch', 420); // it is hot
  for (let i = 0; i < 3; i++) { at('hot0', 100, 2); at('hot0', 120, 4); at('hot1', 120, 3); at('hot1', 100, 0); }
  at('still', 420); at('blink', 130); at('stare', 700); at('left', 500); // something is missing
  walk(cx + LADDER, 52, 'l0', 'l1'); climb(down, 34, 'c0', 'c1');
  walk(cx + SACKS + 5, 85, 'l0', 'l1'); at('low', 340); at('sackLow', 260); at('sack', 380);
  walk(cx + LADDER, 80, 'sack0', 'sack1'); climb(up, 46, 'sack0', 'sack1');
  walk(cx - 12, 66, 'sack0', 'sack1'); at('sack', 300);
  for (let i = 0; i < 9; i++) { stream.push([s.now(), X + 6, PLANK - 12, 1 + (i % 3)]); at(i % 4 < 2 ? 'tip0' : 'tip1', 130); }
  stream.push([s.now(), X + 6, PLANK - 12, 0]); at('tip0', 240);
  at('right', 360); at('stare', 520); // and now?
  const BX = X + 13, puff = (n: number, ms: number, look: Name) => { bubble.push([s.now(), BX - 12, RIM - 15, n]); at(look, ms); };
  puff(1, 260, 'right'); puff(2, 260, 'right'); puff(1, 220, 'over'); puff(2, 220, 'over'); puff(3, 300, 'over'); puff(4, 320, 'over'); puff(5, 340, 'stare'); puff(6, 220, 'stare'); puff(5, 160, 'stare'); puff(6, 420, 'stare');
  puff(7, 80, 'splat'); puff(8, 90, 'splat'); puff(9, 120, 'splat'); puff(0, 260, 'splat');
  at('mess', 700); at('messy', 640); at('mess', 130); at('messy', 480);
  for (let i = 0; i < 6; i++) at(i % 2 ? 'messL' : 'messR', 90); // shakes itself
  at('lick', 620); at('messR', 200); at('lick', 420);
  at('yum1', 180); at('yum', 520); at('yum1', 180); at('yum', 420); hops(3); at('cheer', 320); // that is it
  ladleAt(4); at('stir', 200); ladleAt(3); at('stir', 200); ladleAt(4); at('stir', 200); ladleAt(0);
  at('serve', 420); walk(cx + END, 58, 'serve0', 'serve1'); at('serve', 260);
  const hang = (n: number, ms: number, look: Name = 'let') => { line0.push([s.now(), X + 8 - 5, Y - 2, n]); at(look, ms); };
  for (let k = 0; k <= DROP; k++) hang(1 + k, 85, k % 4 < 2 ? 'let' : 'let1');
  const arrived = s.now();
  hang(1 + DROP, 420); hang(2 + DROP * 2, 380);
  const taken = s.now() - 380;
  for (let k = DROP - 1; k >= 0; k--) hang(2 + DROP + k, 55, k % 4 < 2 ? 'let' : 'let1');
  line0.push([s.now(), X + 3, Y - 2, 0]);
  at('right', 260); at('up', 150); for (let i = 0; i < 3; i++) { at('out', 180); at('up', 180); } at('still', 420); at('blink', 130); at('still', 300);
  walk(cx - 14, 58, 'l0', 'l1'); at('right', 320);
  const crab = s.part(), dur = crab.dur, round = dur * 1000;

  // the child under the end of the plank: looks up, stretches, takes the bowl, eats, and is hungry again
  const pal = who(r, pick(r, OUTFITS)), full = (p: Px) => p.sprite(BOWL.slice(0, 3), BOWL_PAL, 4, 10), head = pick(r, ['buns', 'tuft', 'knit', 'tiger'] as const);
  const looks = [
    kid(pal, { head, body: 'jacket', face: 'up' }), kid(pal, {
      head, body: 'jacket', face: 'up', left: 'up', right: 'up',
    }), kid(pal, { head, body: 'jacket', face: 'laugh', left: 'hold', right: 'hold', extra: full }),
    kid(pal, { head, body: 'jacket', left: 'hold', right: 'hold', extra: (p) => p.sprite(BOWL.slice(1, 3), BOWL_PAL, 4, 8) }), kid(pal, { head, body: 'jacket', right: 'wave' }),
  ];
  const kx = cx + END + 9 - KID_WAIST, ky = top - KID_FEET, k: Beat[] = [[0, kx, ky, 2]];
  const does = (t: number, n: number, lift = 0) => k.push([(t + round) % round, kx, ky - lift, n]);
  for (let t = 900, i = 0; t < 6200; t += 640, i++) does(t, i % 2 ? 2 : 3); // eats up what it has from the round before
  does(6400, 4); does(8200, 0);
  for (let t = 11000; t < arrived - 1500; t += 4300) { does(t, 4); does(t + 900, 0); }
  does(arrived - 1100, 1); does(taken, 2);
  for (let i = 0; i < 4; i++) { does(taken + 500 + i * 330, 2, 2); does(taken + 640 + i * 330, 2); }
  const timed = (list: Px[], beats: Beat[]) => act(list, inOrder(beats), dur);
  return [timed(looks, k), timed(bubbles(), bubble), timed(pour(), stream), timed(ladles(), spoon), timed(baskets(), line0), crab];
}

/* ------------------------------------------------------------ the courtyard */
const OUTFITS: Outfit[] = [
  ['#8C4F67', '#6E3B50', '#F3DDA6', '#5F4A57', '#4A3844'], ['#C98DA0', '#A96E84', '#FFF1D2', '#6F5560', '#58434D'], ['#DDB565', '#B98F4C', '#7A3E52', '#6D5449', '#564139'],
  ['#6CAE8E', '#4E8D71', '#F7E4B4', '#5C5560', '#47414B'], ['#A98E97', '#8A717B', '#F0D595', '#5B4751', '#46363F'], ['#EBD9BA', '#CFB992', '#8C4F67', '#7B5B63', '#61464F'],
];
type Draw = (r: Dice) => Px;
const HEADGEAR = ['fur', 'knit', 'scarf', 'cap', 'bare', 'bun'] as const;
/** A bowl in both hands, at the chest or at the mouth. */
const withBowl = (y: number) => (p: Px) => { p.sprite(BOWL, BOWL_PAL, WAIST - 2, y); };
const eater: Draw = (r) => person(who(r, pick(r, OUTFITS)), {
  head: pick(r, HEADGEAR), body: 'jacket', face: pick(r, ['smile', 'laugh'] as const), left: 'hold', right: 'hold', extra: withBowl(11),
});
const elder = (r: Dice, more: 'bun' | 'cap' | 'bare', bowl = true) => person(who(r, pick(r, OUTFITS), { e: GREY }), {
  head: more, body: 'jacket', left: 'hold', right: 'hold', extra: bowl ? withBowl(11) : undefined,
});
const child = (r: Dice, bowl = true) => kid(who(r, pick(r, OUTFITS)), {
  head: pick(r, ['buns', 'tuft', 'knit', 'tails'] as const), body: 'jacket', face: pick(r, ['smile', 'laugh'] as const), left: bowl ? 'hold' : 'down',
  right: bowl ? 'hold' : 'wave', extra: bowl ? (p) => p.sprite(BOWL.slice(0, 3), BOWL_PAL, 4, 10) : undefined,
});

const CORN = [
  '.....c...', '....c.c..', '.hh...hh.', 'hHHh.hHHh', 'hYyh.hYyh', 'YyYy.YyYy', 'yYyY.yYyY', 'YyYy.YyYy', 'yYyY.yYyY', '.Yy..YyYy', '......yY.',
], CORN_PAL = { c: CORD, h: '#E3E2B4', H: '#BFC08A', Y: MILLET[1], y: '#F7E08F' };
const DATES = ['.c.', 'dDd', 'dDd', 'ddd', '.c.', 'dDd', 'dDd', 'ddd', '.c.', 'dDd', 'dDd', 'ddd', '.c.', 'dDd', 'ddd'], DATE_PAL = { c: '#7F4A54', d: '#8E3E52', D: '#B9677A' };
const GARLIC = ['..cc..', '..cc..', '.wwcww', 'wwvwwv', '.vccv.', '.wwcww', 'wwvwwv', '.vccv.', '.wwcww', 'wwvwwv', '.v..v.'], GARLIC_PAL = { c: '#B9AE86', w: '#FFFAF6', v: '#D3B4C6' };
const DRIED = ['..c..', '.oOo.', 'oOooo', '.ooq.', '..c..', '.oOo.', 'oOooo', '.ooq.', '..c..', '.oOo.', 'oOooo', '.ooq.'],
  DRIED_PAL = { c: '#A8623E', o: PERSIMMON[1], O: PERSIMMON[2], q: PERSIMMON[0] };
const HANGING: [string[], Record<string, string>][] = [[CORN, CORN_PAL], [DATES, DATE_PAL], [DRIED, DRIED_PAL], [GARLIC, GARLIC_PAL]];

/** A string of something, from (x, y) down, with its own line round it. */
const hang = (px: Px, rows: string[], pal: Record<string, string>, x: number, y: number): void => {
  const p = new Px(rows[0].length + 2, rows.length + 2).sprite(rows, pal, 1, 1).outline(line);
  lay(px, p, x - (p.w >> 1), y);
};
const ROOF = ['#5F4354', '#7E5D6F', '#9F7F90', '#C2A8B4'];
/** A farmhouse, 62 wide: earth walls, a tiled roof, paper windows, a quilt for a door; what dries hangs under the eave. */
function farmhouse(px: Px, parts: Part[], r: Dice, x0: number, look: number): void {
  const wall = top - 33, m = x0 + 31, wide = 54, a = x0 + 4;
  for (let y = wall; y <= top; y++) for (let x = 0; x < wide; x++) px.set(a + x, y, y > top - 6
    ? ((x + (y % 3) * 3) % 7 === 0 ? BRICK[3] : BRICK[2])
    : (x * 7 + y * 5) % 31 === 0 ? CREAM[0] : (x * 3 + y * 11) % 23 === 0 ? CREAM[3] : y < wall + 5 ? CREAM[1] : CREAM[2]);
  for (const x of [0, wide - 2]) px.rect(a + x, wall, 2, 34, WOOD[1]);
  for (const s of [-1, 1]) { // a window either side
    const wx = s < 0 ? a + 5 : a + wide - 18;
    px.rect(wx, wall + 11, 13, 13, WOOD[0]).rect(wx + 1, wall + 12, 11, 11, '#FFF0C9');
    for (let i = 0; i < 11; i++) for (let j = 0; j < 11; j++) if ((i % 5 === 0 && i) || j === 3 || j === 7) px.set(wx + 1 + i, wall + 12 + j, WOOD[2]);
    px.sprite(['.p.', 'pPp', '.p.'], { p: PLUM[2], P: PLUM[3] }, wx + 5, wall + 16);
    px.hline(wx - 1, wall + 24, 15, WOOD[2]);
  }
  px.rect(m - 7, wall + 7, 14, 27, WOOD[0]).rect(m - 6, wall + 8, 12, 26, WOOD[1]); // the door: a quilt of patches
  const patch = shuffled(r, [PLUM[2], MILLET[2], JADE[1], PLUM[3], CREAM[2], '#A98E97', MILLET[1], PLUM[1]]);
  for (let y = 0; y < 23; y++) for (let x = 0; x < 12; x++) {
    const q = Math.floor(x / 4) + Math.floor(y / 5) * 3;
    px.set(m - 6 + x, wall + 9 + y, x % 4 === 3 && y % 2 ? CREAM[3] : patch[(q * 3 + look) % 8]);
  }
  px.hline(m - 7, wall + 8, 14, WOOD[2]);
  for (let y = 0; y < 13; y++) { // tiles, course over course
    const l = x0 + Math.max(0, 8 - y), e = x0 + 62 - Math.max(0, 8 - y);
    for (let x = l; x < e; x++) {
      const c = (x - x0) % 4;
      px.set(x, wall - 12 + y, y === 12 ? (c === 1 ? ROOF[0] : ROOF[1]) : c === 0 ? ROOF[0] : c === 1 ? (y % 3 ? ROOF[2] : ROOF[3]) : y % 3 === 2 ? ROOF[1] : ROOF[2]);
    }
  }
  px.rect(x0 + 9, wall - 15, 44, 3, ROOF[1]).hline(x0 + 9, wall - 15, 44, ROOF[3]).rect(x0 + 7, wall - 17, 3, 5, ROOF[1]).rect(x0 + 52, wall - 17, 3, 5, ROOF[1]);
  const chimney = r() < 0.5 ? x0 + 15 : x0 + 42;
  px.rect(chimney, wall - 22, 6, 9, BRICK[1]).vline(chimney + 5, wall - 22, 9, BRICK[0]).hline(chimney - 1, wall - 23, 8, BRICK[3]);
  smoke(parts, chimney + 1, wall - 26, { rise: 22, drift: 8, n: 3, dur: 6.4, cols: STEAM });
  shuffled(r, [0, 1, 2, 3, 0])
    .forEach((k, i) => { const [rows, pal] = HANGING[k], X = [a + 2, a + 19, a + 33, a + 49, a][i]; if (i < 4) hang(px, rows, pal, X + (rows[0].length >> 1), wall + 1); });
}

/** Somebody behind a table: `front` is the table with what is on it. They are painted behind it once, still, and once as a
 *  piece that moves, without the px that something stands in front of (now or 1 px lower). */
type Sitter = { px: Px; x: number; y: number; type: 'bob' | 'hop'; dur: number; delay: number };
/** Sorting and washing: a low table with a basin and bowls of eight kinds, three people behind it. 50 wide. */
function sorting(px: Px, seated: Sitter[], late: Part[], r: Dice, x0: number): void {
  const table = top - 9, kinds = shuffled(r, GRAINS);
  [[x0 + 9, 'scarf'], [x0 + 41, 'bun']].forEach(([x, head], i) => {
    const p = person(who(r, pick(r, OUTFITS), i ? { e: GREY } : {}), { head: head as 'bun', body: 'apron', left: 'fore', right: 'fore' });
    seated.push({ type: 'bob', px: p, x: (x as number) - WAIST, y: top - FEET - 10, dur: T(1.4 + r()), delay: T(-r()) });
  });
  const tosser = person(who(r, pick(r, OUTFITS)), {
    head: 'knit', body: 'jacket', face: 'up', left: 'fore', right: 'fore',
    extra: (p) => p.sprite(['wWwWwWwWwWw', '.WwWwWwWwW.'], { w: MILLET[1], W: MILLET[0] }, WAIST - 5, 12).hline(WAIST - 3, 11, 7, GRAINS[2][1]),
  });
  seated.push({ type: 'bob', px: tosser, x: x0 + 25 - WAIST, y: top - FEET - 11, dur: 1.1, delay: 0 });
  [0, 1, 2].forEach((of) => { // what flies up from the winnowing basket
    const p = new Px(15, 14); for (let i = 0; i < 7; i++) {
      const [a, b] = GRAINS[[2, 0, 2, 1, 2, 3, 2][i]], h = [3, 9, 6][(of + i) % 3];
      p.set(1 + i * 2, 12 - h - (i % 2), a).set(2 + i * 2, 12 - h - (i % 2), b);
    }
    late.push({ type: 'frame', px: p, x: x0 + 18, y: top - FEET - 15, of, n: 3, dur: 1.1 });
  });
  for (const x of [x0 + 3, x0 + 45]) px.rect(x, table + 2, 2, 8, WOOD[1]);
  px.rect(x0, table, 50, 3, WOOD[2]).hline(x0, table, 50, WOOD[3]).hline(x0, table + 2, 50, WOOD[1]);
  for (let i = 0; i < 7; i++) { // bowls, heaped
    const x = x0 + 1 + i * 7, [a, b] = kinds[i];
    px.hline(x + 1, table - 5, 3, b).hline(x, table - 4, 5, a).set(x + 1, table - 4, b).set(x + 3, table - 4, b);
    px.hline(x, table - 3, 5, CREAM[3]).hline(x, table - 2, 5, i % 2 ? PLUM[3] : JADE[2]).hline(x + 1, table - 1, 3, CREAM[2]);
  }
  px.rect(x0 + 16, top - 4, 18, 5, CLAY[2]).hline(x0 + 15, top - 5, 20, CLAY[4]).hline(x0 + 17, top - 4, 16, '#CFE3DE').hline(x0 + 17, top, 16, CLAY[1]); // the basin under it, beans soaking
  for (let i = 0; i < 6; i++) px.set(x0 + 18 + i * 3, top - 4, GRAINS[i][0]);
}

/** A long table and two benches, everybody eating. 54 wide. */
function breakfast(px: Px, seated: Sitter[], late: Part[], r: Dice, x0: number): void {
  const table = top - 10, seat: [Px, number][] = [[elder(r, 'bun'), 7], [child(r), 18], [eater(r), 37], [elder(r, 'cap'), 48]];
  seat.forEach(([p, dx], i) => {
    const kidly = p.h === 15;
    seated.push({ type: 'bob', px: p, x: x0 + dx - (kidly ? KID_WAIST : WAIST), y: top - (kidly ? 12 : 10) - (kidly ? KID_FEET : FEET), dur: T(1.8 + r() * 1.4), delay: T(-r() * 2) });
  });
  // in front of them: the table with a cloth of patches, dishes, a pot with a ladle
  px.rect(x0, table, 54, 2, WOOD[3]).hline(x0, table + 2, 54, WOOD[1]);
  for (let x = 0; x < 50; x++) px.vline(x0 + 2 + x, table + 2, x % 8 === 7 ? 4 : 5, Math.floor(x / 8) % 2 ? PLUM[3] : MILLET[2]).set(x0 + 2 + x, table + 2, PLUM[2]);
  for (const x of [x0 + 4, x0 + 48]) px.rect(x, table + 6, 2, 5, WOOD[1]);
  px.rect(x0 + 23, table - 6, 8, 6, CLAY[2]).hline(x0 + 22, table - 7, 10, CLAY[4]).hline(x0 + 23, table - 4, 8, MILLET[2]).line(x0 + 29, table - 8, x0 + 33, table - 12, LADLE[1]);
  [4, 14, 38, 48].forEach((dx, i) => px.sprite(['.qqq.', 'wwwww', '.www.'], { ...BOWL_PAL, q: i % 2 ? JADE[1] : PORRIDGE[1] }, x0 + dx - 1, table - 3));
  smoke(late, x0 + 25, table - 11, { rise: 16, drift: 3, n: 3, dur: 4.6, cols: STEAM });
  px.rect(x0 + 5, top - 3, 18, 2, WOOD[2]).rect(x0 + 31, top - 3, 18, 2, WOOD[2]); // benches
  for (const x of [x0 + 7, x0 + 20, x0 + 33, x0 + 46]) px.rect(x, top - 1, 2, 2, WOOD[0]);
}

const CLOVE = ['.W.', 'WJJ', 'JJG', '.G.'];
/** A glass jar with cloves in vinegar, 13 by 14; `ripe`: they have turned. */
function jar(px: Px, x: number, y: number, [, M, m]: string[], ripe: boolean): void {
  px.rect(x + 1, y + 4, 11, 9, ripe ? '#DDF0DC' : '#F3EAD6')
    .hline(x + 2, y + 3, 9, ripe ? '#C9E6CF' : '#E8DCC2').hline(x + 2, y + 13, 9, ripe ? '#B4DABF' : '#DDCDB0')
    .rect(x, y + 5, 13, 7, ripe ? '#DDF0DC' : '#F3EAD6');
  for (const [dx, dy] of [[1, 8], [5, 9], [9, 8], [3, 4], [7, 5], [10, 4], [0, 4]]) for (let j = 0; j < 4; j++) for (let i = 0; i < 3; i++) {
    const c = CLOVE[j][i];
    if (c !== '.' && dx + i < 12 && dx + i > 0) px.set(x + dx + i, y + dy + j, ripe ? { W: JADE[2], J: JADE[1], G: JADE[0] }[c] : { W: '#FFFDF6', J: '#EFE3CF', G: '#CDB899' }[c]);
  }
  px.vline(x + 1, y + 5, 5, '#FFFFFF');
  px.rect(x + 2, y, 9, 2, m).hline(x + 1, y + 1, 11, m).hline(x + 2, y + 2, 9, CORD).set(x + 4, y, M).set(x + 8, y + 1, M).set(x + 6, y, M);
}
/** Laba garlic: a rack of jars turning green, somebody peeling more. 46 wide. */
function garlic(px: Px, parts: Part[], r: Dice, x0: number): void {
  const y0 = top - 36;
  for (const x of [x0, x0 + 30]) px.rect(x, y0 - 3, 2, 40, WOOD[1]).vline(x, y0 - 3, 40, WOOD[2]);
  px.rect(x0 - 2, y0 - 5, 36, 2, WOOD[2]).hline(x0 - 2, y0 - 5, 36, WOOD[3]);
  const fresh = Math.floor(r() * 4); // one that has only just been put up
  [0, 1].forEach((row) => {
    const y = y0 + 13 + row * 15;
    px.rect(x0, y, 32, 2, WOOD[2]).hline(x0, y, 32, WOOD[3]);
    [0, 1].forEach((i) => jar(px, x0 + 3 + i * 14, y - 14, pick(r, [PLUM, MILLET, PLUM]), row * 2 + i !== fresh));
  });
  px.sprite(['.w.w.w.w.w.', 'wvwvwvwvwvw', 'bBbBbBbBbBb', 'BbBbBbBbBbB', '.bBbBbBbBb.'], { w: '#FFF9F6', v: '#D9BFD0', b: MILLET[1], B: MILLET[0] }, x0 + 10, top - 4);
  const p = person(who(r, pick(r, OUTFITS), { e: GREY }), {
    head: 'bun', body: 'apron', left: 'fore', right: 'fore', extra: (q) => q.sprite(['.w.', 'wvw'], { w: '#FFF9F6', v: '#D9BFD0' }, WAIST + 4, 9),
  });
  parts.push({ type: 'bob', px: p, x: x0 + 40 - WAIST, y: top - FEET, dur: 1.3, delay: T(-r()) });
  for (let i = 0; i < 7; i++) px.set(x0 + 35 + Math.floor(r() * 11), top, i % 2 ? '#D9BFD0' : '#FFF9F6'); // peel
}

const DONKEY = [
  '................a..a..', '................aa.aa.', '................abbba.', '...............mbbkbb.', '..............mbbbbbww', '.............mbbbbbwwn', '............mbbbbb.ww.', '..bbbbppppppbbbbbb....', '.bbbbbpqpqppbbbbb.....',
  't.bbbbppppppbbbbb.....', 't.bbbbbqpqpbbbbb......', 'T..bbbbbbbbbbbbb......', '...BBb......bBB.......', '...B.b......b.B.......', '...B.b......b.B.......', '...h.h......h.h.......',
];
/** A donkey and the cart it has brought: sacks of everything. 56 wide. */
function cart(px: Px, parts: Part[], r: Dice, x0: number): void {
  const bed = top - 9;
  px.line(x0 + 28, bed + 1, x0 + 40, bed - 1, WOOD[1]).line(x0 + 28, bed + 2, x0 + 40, bed, WOOD[2]);
  const kinds = shuffled(r, GRAINS);
  px.sprite(SACK, sackPal(kinds[0][0]), x0 + 2, bed - 10)
    .sprite(SACK, sackPal(kinds[1][0]), x0 + 19, bed - 10).sprite(SACK, sackPal(kinds[2][0]), x0 + 10, bed - 15)
    .sprite(OPEN_SACK, { ...sackPal(''), q: '', g: kinds[3][0], G: kinds[3][1], r: CREAM[0], R: CREAM[3] }, x0 + 11, bed - 10);
  px.rect(x0, bed, 30, 3, WOOD[2]).hline(x0, bed, 30, WOOD[3]).hline(x0, bed + 2, 30, WOOD[1]);
  px.disc(x0 + 15.5, top - 5.5, 6.4, WOOD[1]).disc(x0 + 15.5, top - 5.5, 4.8, '#EADDD9');
  for (let q = 0; q < 4; q++) {
    const a = (q / 4) * Math.PI + 0.3;
    px.line(x0 + 15 - Math.cos(a) * 5, top - 6 - Math.sin(a) * 5, x0 + 15 + Math.cos(a) * 5, top - 6 + Math.sin(a) * 5, WOOD[2]);
  }
  px.rect(x0 + 14, top - 7, 3, 3, WOOD[0]);
  const p = new Px(24, 18).sprite(DONKEY, {
    a: '#8C7480', b: '#A8939C', B: '#8C7480', k: '#3A2A33', m: '#6E5562', w: '#F1E5DC', n: '#8C7480', p: PLUM[2], q: MILLET[2], t: '#8C7480',
    T: '#6E5562', h: '#5B4550',
  }, 1, 1)
    .outline(line);
  parts.push({ type: 'bob', px: p, x: x0 + 33, y: top - 16, dur: T(2.6 + r()), delay: T(-r() * 2) });
}

/** A persimmon tree, bare but for the last of the fruit, birds at it. 34 wide. */
function persimmons(px: Px, parts: Part[], r: Dice, x0: number): void {
  const m = x0 + 17, fruit: Spot[] = [], bark = ['#6B5260', '#8A6F7C', '#AB929C'];
  const limb = (x: number, y: number, a: number, len: number, wd: number): void => {
    const x1 = x + Math.cos(a) * len, y1 = y - Math.sin(a) * len;
    for (let i = 0; i < wd; i++) px.line(x + i - (wd >> 1), y, x1 + (wd > 2 ? i - (wd >> 1) : i > 0 ? 1 : 0), y1, i === 0 && wd > 1 ? bark[2] : i === wd - 1 ? bark[0] : bark[1]);
    if (len < 6) { if (r() < 0.75 && y1 > top - 62) fruit.push([Math.round(x1), Math.round(y1)]); return; }
    const n = wd > 2 ? 3 : 2;
    for (let i = 0; i < n; i++) limb(x1, y1, clampAngle(a + (n === 3 ? [0.75, 0.05, -0.75][i] : [0.42, -0.5][i])
      + (r() - 0.5) * 0.3), len * (0.62 + r() * 0.1), Math.max(1, wd - 1 - (wd > 3 ? 1 : 0)));
  };
  const clampAngle = (a: number) => Math.max(0.12, Math.min(Math.PI - 0.12, a));
  limb(m, top, Math.PI / 2 + (r() - 0.5) * 0.1, 21, 4);
  px.hline(m - 4, top, 9, bark[0]).hline(m - 3, top - 1, 7, bark[1]);
  fruit.filter((_, i) => i % 2 === 0).forEach(([x, y]) => px.sprite(['.g.', 'oOo', 'ooq'], { g: '#8E9A5E', o: PERSIMMON[1], O: PERSIMMON[2], q: PERSIMMON[0] }, x - 1, y));
  const nest = fruit.filter((_, i) => i % 2 === 1).slice(0, 2);
  nest.forEach(([x, y], i) => parts.push({
    type: 'hop',
    px: new Px(8, 7).sprite(['..bb..', '.bkbb.', 'nbbbbt', '.wwb.t', '..l...'].map((s) => (i ? [...s].reverse().join('') : s)), {
      b: PLUM[2], k: '#3A2A33', n: MILLET[1], w: CREAM[2], t: PLUM[1], l: WOOD[1],
    }, 1, 1)
      .outline(line),
    x: x - 3, y: y - 5, dur: T(3 + r() * 2), delay: T(-r() * 3),
  }));
}

const HEN = ['......rr..', '......cck.', 't....cccy.', 'tT..cccr..', 'tTcccccc..', '.cCCccccc.', '.ccCCccc..', '..ccccc...', '...y.y....'], CHICK = ['.yy.', 'yyko', 'yyy.', '.o..'];
/** A hen and what follows it, 26 wide. */
function hens(parts: Part[], r: Dice, x0: number): void {
  const flip = r() < 0.5, turn = (rows: string[]) => (flip ? rows.map((s) => [...s].reverse().join('')) : rows), white = r() < 0.5;
  const hen = new Px(12, 11).sprite(turn(HEN), white
    ? { r: '#B4485A', c: CREAM[3], C: CREAM[1], k: '#3A2A33', y: MILLET[0], t: PLUM[1], T: PLUM[2] }
    : { r: '#B4485A', c: '#B98A72', C: '#96685A', k: '#3A2A33', y: MILLET[0], t: JADE[0], T: '#5B4356' }, 1, 1)
    .outline(line);
  parts.push({ type: 'pace', px: hen, x: x0 + (flip ? 1 : 12), y: top - 9, dur: T(4 + r() * 2), delay: T(-r() * 3) });
  [0, 1, 2].forEach((i) => parts.push({
    type: 'hop', px: new Px(6, 6).sprite(turn(CHICK), { y: MILLET[2], k: '#3A2A33', o: PERSIMMON[1] }, 1, 1).outline(line),
    x: x0 + (flip ? 14 : 0) + i * 4, y: top - 4, dur: T(1.6 + r() * 1.6), delay: T(-r() * 2),
  }));
}

/** Split logs, a cat asleep on top. 26 wide. */
function woodpile(px: Px, parts: Part[], r: Dice, x0: number): void {
  for (let row = 0; row < 3; row++) for (let i = 0; i < 5 - row; i++) px.sprite(['.oooo.', 'oiIiio', 'oIiIio', 'oiIiio', '.oooo.'], { o: WOOD[1], i: WOOD[3], I: WOOD[2] }, x0 + i * 5 + Math.floor(row * 2.5), top - 4 - row * 4);
  const cat = new Px(17, 10).sprite([
    '...........e.e.', '...........cCc.', '....cccc..cCCCc', '..ccCcCcccckCkc', '.cccCcCcccccpcc', '.cccccccccccccc', 'tccccccccccccc.',
    'ttttttcc..cc...',
  ], { e: '#C78F6A', c: '#EFC79E', C: '#C78F6A', k: '#6B4038', p: '#D9707E', t: '#C78F6A' }, 1, 1)
    .outline(line);
  parts.push({ type: 'bob', px: cat, x: x0 + 5, y: top - 21, dur: T(3 + r()), delay: T(-r()) });
}

/** A stone mill and who turns it. 40 wide. */
function mill(px: Px, parts: Part[], r: Dice, x0: number): void {
  const m = x0 + 16, STONE = ['#9A8790', '#B7A6AD', '#D2C5C9', '#EBE2E3'];
  px.rect(m - 9, top - 9, 19, 10, STONE[1]).rect(m + 5, top - 9, 5, 10, STONE[0]);
  for (let y = top - 7; y < top; y += 4) px.hline(m - 9, y, 19, STONE[0]);
  px.ellipse(m + 0.5, top - 11.5, 15, 3.6, STONE[0]).ellipse(m + 0.5, top - 12.5, 15, 3.4, STONE[3]).ellipse(m + 0.5, top - 12.5, 13, 2.6, MILLET[2]);
  px.rect(m - 9, top - 20, 19, 7, STONE[1])
    .rect(m + 5, top - 20, 5, 7, STONE[0]).ellipse(m + 0.5, top - 13.5, 9.5, 2, STONE[1]).ellipse(m + 0.5, top - 20.5, 9.5, 2.6, STONE[3])
    .ellipse(m + 1, top - 20.5, 3, 1.2, '#7A6670');
  for (let i = -7; i < 9; i += 4) px.vline(m + i, top - 18, 4, STONE[0]);
  px.sprite(['GgG', 'gGg'], { g: MILLET[1], G: MILLET[2] }, m, top - 23);
  px.line(m + 8, top - 17, m + 22, top - 15, WOOD[1]).line(m + 8, top - 18, m + 22, top - 16, WOOD[3]);
  parts.push({
    type: 'pace', px: person(who(r, pick(r, OUTFITS)), { head: 'scarf', body: 'jacket', left: 'fore', right: 'hold' }), x: x0 + 36 - WAIST,
    y: top - FEET, dur: 2.4, delay: T(-r()),
  });
  for (let i = 0; i < 9; i++) px.set(m - 12 + Math.floor(r() * 25), top - (i % 2), GRAINS[2][i % 2]);
}

type Act = 'house' | 'sorting' | 'breakfast' | 'garlic' | 'cart' | 'tree' | 'hens' | 'wood' | 'queue' | 'mill' | 'pair';
/** How much of the yard each takes. */
const ROOM: Record<Act, number> = { house: 66, sorting: 56, breakfast: 60, garlic: 54, cart: 62, tree: 38, hens: 30, wood: 30, queue: 50, mill: 48, pair: 30 };
const FIRST: Act[] = ['house', 'breakfast', 'sorting', 'garlic'], THEN: Act[] = ['cart', 'tree', 'queue', 'hens', 'wood', 'pair', 'mill'];
const FILL: Act[] = ['queue', 'tree', 'sorting', 'house', 'pair', 'garlic', 'hens', 'breakfast', 'cart', 'wood', 'mill', 'pair'];

function labaStrip(w: number, seed: number): Strip {
  const r = rng(seed), far = new Px(w, YARD_H), mid = new Px(w, YARD_H), table = new Px(w, YARD_H), seated: Sitter[] = [], parts: Part[] = [], late: Part[] = [];
  // ---- the pot, with room for what its cook needs on either side: all of it on the narrowest strip
  const L = -54, R = 46;
  const cx = clampI(w * (0.36 + r() * 0.28), -L + 1, w - R);
  pot(mid, cx);
  staging(mid, cx);
  mid.sprite(SACK, sackPal(GRAINS[1][0]), cx + SACKS - 7, top - 9)
    .sprite(OPEN_SACK, { s: CREAM[1], S: CREAM[2], d: CREAM[0], g: GRAINS[0][0], G: GRAINS[0][1], r: CREAM[0], R: CREAM[3] }, cx + SACKS + 1, top - 9);

  // ---- who is where: every act has a stretch of the yard to itself, in a different order each time
  const sides = [{ a: 1, b: cx + L, acts: [] as Act[] }, { a: cx + R, b: w - 1, acts: [] as Act[] }];
  const free = (s: (typeof sides)[number]) => s.b - s.a - s.acts.reduce((n, a) => n + ROOM[a], 0);
  const settle = (what: Act): boolean => {
    const [side] = sides.filter((s) => free(s) >= ROOM[what]).sort((p, q) => free(q) - free(p));
    side?.acts.push(what);
    return side !== undefined;
  };
  [...shuffled(r, FIRST), ...shuffled(r, THEN)].forEach(settle);
  while (shuffled(r, FILL).filter(settle).length > 0);
  const placed: [Act, number][] = [];
  for (const { a, b, acts } of sides) {
    const twins = (l: Act[]) => l.filter((k, i) => k === l[i + 1] || k === l[i + 2]).length;
    const order = Array.from({ length: 12 }, () => shuffled(r, acts)).sort((p, q) => twins(p) - twins(q))[0];
    spread(r, order.map((k) => ROOM[k]), a, b, 0.3).forEach((x, i) => placed.push([order[i], x]));
  }

  // ---- the wall of the yard: earth, with a course of tiles on it
  for (let x = 0; x < w; x++) {
    for (let y = top - 16; y <= top; y++) far.set(x, y, y > top - 4 ? ((x + (y % 2) * 3) % 6 === 0 ? '#E3D3CC' : '#D6C2BD') : (x * 7 + y * 13) % 29 === 0 ? '#E6D6C2' : '#F2E7D8');
    far.set(x, top - 19, x % 4 === 1 ? '#C9B2BC' : '#B49AA6').set(x, top - 18, x % 4 === 0 ? '#9E8391' : '#BBA2AE').set(x, top - 17, x % 4 === 3 ? '#9E8391' : '#B49AA6');
  }

  placed.sort(([p], [q]) => Number(q === 'tree') - Number(p === 'tree')); // a tree's boughs go behind the roof next to it
  let look = 0;
  const seat = (p: Px, x: number, feet = FEET, waist = WAIST, type: 'bob' | 'hop' | 'pace' | 'sway' = 'bob') => parts.push({
    type, px: p, x: x - waist, y: top - feet, dur: T(1.8 + r() * 1.6), delay: T(-r() * 2), ...(type === 'sway' ? { amp: 1 } : {}),
  });
  for (const [what, x] of placed) {
    if (what === 'house') farmhouse(mid, parts, r, x + 2, look++);
    else if (what === 'sorting') sorting(table, seated, late, r, x + 3);
    else if (what === 'breakfast') breakfast(table, seated, late, r, x + 3);
    else if (what === 'garlic') garlic(mid, parts, r, x + 3);
    else if (what === 'cart') cart(mid, parts, r, x + 2);
    else if (what === 'tree') persimmons(mid, parts, r, x + 2);
    else if (what === 'hens') hens(parts, r, x + 2);
    else if (what === 'wood') woodpile(mid, parts, r, x + 2);
    else if (what === 'mill') mill(mid, parts, r, x + 3);
    else if (what === 'queue') { // on the way to the pot, bowls at the ready
      [8, 23, 40].forEach((dx, i) => (i === 1 ? seat(child(r, false), x + dx, KID_FEET, KID_WAIST, 'hop') : seat(eater(r), x + dx, FEET, WAIST, i ? 'sway' : 'bob')));
    } else {
      seat(elder(r, r() < 0.5 ? 'bun' : 'cap'), x + 9);
      seat(child(r), x + 22, KID_FEET, KID_WAIST, 'hop');
      smoke(late, x + 9, top - 8, { rise: 10, drift: 2, n: 2, dur: 3.6, cols: STEAM });
    }
  }

  for (const { a, b } of sides) {
    const taken = placed.filter(([, x]) => x >= a && x < b).sort((p, q) => p[1] - q[1]).map(([k, x]): Spot => [x, x + ROOM[k]]);
    [[a, a] as Spot, ...taken].forEach(([, from], i) => {
      const to = taken[i]?.[0] ?? b, n = Math.floor((to - from) / 16);
      for (let k = 0; k < n; k++) {
        const x = clampI(from + ((k + 0.5) / n) * (to - from) + (r() - 0.5) * 2, 8, w - 9);
        if (r() < 0.36) seat(child(r, r() < 0.6), x, KID_FEET, KID_WAIST, 'hop'); else seat(eater(r), x);
      }
    });
  }

  // ---- poles, and on the lines between them whatever is hung out to dry
  const back = new Px(w, YARD_H), poles: Spot[] = [], ends = placed.map(([k, x]) => x + ROOM[k]).concat([cx + L + 2, cx + R - 2, 4, w - 5]).sort((p, q) => p - q);
  for (const x of ends) if ((x <= cx + L + 2 || x >= cx + R - 2) && x < w - 3 && poles.every(([q]) => Math.abs(q - x) > (w < 300 ? 38 : 58))) poles.push([x, top - 74 - (x % 3)]);
  poles.sort((p, q) => p[0] - q[0]).forEach(([x, y], i) => {
    const next = poles[i + 1], before = poles[i - 1], linked = (q?: Spot) => q !== undefined && x < cx === q[0] < cx;
    if (!linked(next) && !linked(before)) return; // a pole with no line on it is no use
    if (linked(next)) {
      const [x1, y1] = next, long = x1 - x, sag = Math.min(9, 3 + long / 14), kinds = shuffled(r, HANGING);
      for (let d = 0; d <= long; d++) back.set(x + d, Math.round(y + 3 + (y1 - y) * (d / long) + sag * 4 * (d / long) * (1 - d / long)), CORD);
      const n = Math.floor((long - 8) / 15);
      for (let q = 0; q < n; q++) {
        const d = Math.round(((q + 0.5) / n) * (long - 6)) + 3, [rows, pal] = kinds[q % 4];
        const Y = Math.round(y + 3 + (y1 - y) * (d / long) + sag * 4 * (d / long) * (1 - d / long));
        let free0 = true;
        for (let j = 0; j < rows.length + 4; j++) for (let k = -5; k <= 5; k++) if (mid.get(x + d + k, Y + j)) free0 = false;
        if (free0) hang(back, rows, pal, x + d, Y - 1);
      }
    }
    back.rect(x - 1, y, 3, top - y + 1, WOOD[2]).vline(x + 1, y, top - y + 1, WOOD[1]).vline(x - 1, y, top - y + 1, WOOD[3]).hline(x - 2, y - 1, 5, WOOD[1]).set(x, y - 2, WOOD[2]);
  });

  // ---- the paving; straw and spilled beans on it
  for (let x = 0; x < w; x++) for (let y = 0; y < 9; y++) {
    const row = Math.floor(y / 3), joint = y % 3 === 2 || (x + row * 5) % 11 === 0;
    mid.set(x, G + y, y === 0 ? PAVE[4] : joint ? PAVE[1] : (x * 3 + row * 17) % 23 < 6 ? PAVE[3] : PAVE[2]);
  }
  mid.outline(line); table.outline(line);
  const px = far;
  back.outline(line);
  lay(px, back, 0, 0); lay(px, mid, 0, 0);
  for (const { px: p, x, y, ...how } of seated) {
    lay(px, p, x, y);
    const seen = new Px(p.w, p.h);
    for (let j = 0; j < p.h; j++) for (let i = 0; i < p.w; i++) if (!table.get(x + i, y + j) && !table.get(x + i, y + j + 1) && y + j < top - 3) seen.set(i, j, p.get(i, j));
    parts.push({ px: seen, x, y, ...how });
  }
  lay(px, table, 0, 0);
  for (let i = 0; i < w / 9; i++) {
    const x = 2 + Math.floor(r() * (w - 6)), y = G + Math.floor(r() * 6);
    if (r() < 0.4) px.hline(x, y, 3, MILLET[1]); else px.set(x, y, pick(r, GRAINS)[0]);
  }

  // ---- fire, bubbles, steam
  [
    ['...a...', '..aba..', '.abba..', '.abcba.', 'abccba.', 'abcccba'], ['.a..a..', '.ab.ba.', 'abb.bb.', 'abcbcba', 'abcccba', 'bbcccbb'],
    ['....a..', '.a.aba.', 'ab.bba.', 'abbcba.', 'abccbba', 'bbcccba'],
  ].forEach((rows, of) => parts.push({ type: 'frame', px: one(rows, { a: EMBER[1], b: EMBER[2], c: EMBER[3] }), x: cx - 3, y: top - 8, of, n: 3, dur: 0.7 }));
  [0, 1, 2].forEach((of) => {
    const p = new Px(33, 6);
    [[3, 2], [9, 4], [15, 1], [21, 3], [27, 2], [30, 1], [6, 1]].forEach(([x, y], i) => {
      if (i % 3 === of) p.hline(x, y - 1, 2, PORRIDGE[3]).set(x - 1, y, PORRIDGE[3]).set(x + 2, y, PORRIDGE[0]).hline(x, y, 2, PORRIDGE[2]);
    });
    parts.push({ type: 'frame', px: p, x: cx - 16, y: RIM - 1, of, n: 3, dur: 1.5 });
  });
  const steam: Part[] = [];
  for (let i = 0; i < 9; i++) {
    const rad = [3, 4.5, 3.6, 5.2, 2.6, 4][i % 6], s = Math.ceil(rad * 2) + 1, p = new Px(s, s);
    p.disc(s / 2, s / 2 + 0.6, rad - 0.6, STEAM[0])
      .disc(s / 2 - rad * 0.5, s / 2 + rad * 0.3, rad * 0.6, STEAM[0]).disc(s / 2 + rad * 0.3, s / 2 + rad * 0.45, rad * 0.45, STEAM[1])
      .disc(s / 2 - 0.4, s / 2 - rad * 0.3, rad * 0.55, STEAM[2]);
    steam.push({ type: 'puff', px: p, x: cx - 17 + ((i * 11) % 31), y: PLANK - 6, rise: 27 + (i % 3) * 3, drift: i % 2 ? 7 : 13, dur: 6.8, delay: T(-(i / 9) * 6.8), at: T((i + 0.6) / 9) });
  }
  const box = boxOf(w, YARD_H, cx - 28, PLANK - 6, cx + 28, top + 1);
  return { px, landmark: cx, box, parts: [...steam, ...parts, ...late, ...cook(cx, r)] };
}

/* ------------------------------------------------------ the village behind it */
function labaBack(w: number, seed: number): Px {
  const r = rng(seed * 17 + 3), h = BACKDROP_H, px = new Px(w, h);
  const sx = Math.round(w * (0.2 + r() * 0.6)), sy = 34 + Math.round(r() * 10); // a pale sun
  px.disc(sx, sy, 17, '#FBF0D6').disc(sx, sy, 13, '#F8E4B4').disc(sx, sy, 10, '#F5D998');
  const nz = noise2(seed + 5), streak = (y: number, c: string) => { for (let x = 0; x < w; x++) if (nz(x / 34, y) > 0.55) px.set(x, y, c); };
  for (let y = 26; y < 62; y += 5) streak(y, y % 2 ? '#EFE0E3' : '#F6ECDF');
  const layers: [number, number, string, string][] = [[128, 9, '#EBDCE2', '#F3E8EA'], [112, 8, '#DFCAD3', '#E9D8DE'], [96, 6, '#EADFCB', '#F4EBD8']];
  layers.forEach(([base, amp, rim, body], k) => {
    const line0 = hillLine(w, r, { base, amp, wave: 60 + k * 14, rough: k ? 1 : 2 });
    fillBelow(px, line0, (x, y, d) => (d < 2 ? rim : (x * 3 + y * 7) % 37 === 0 ? rim : body));
    if (k === 0) return;
    const roofs = k === 1 ? ['#C5A9B6', '#B798A7'] : ['#B594A4', '#A58394'], walls = k === 1 ? ['#F6EAD6', '#E9D9C4'] : ['#F8ECD2', '#E9D6B8'];
    for (let x = Math.floor(r() * 14); x < w; x += 15 + Math.floor(r() * (k === 1 ? 26 : 34))) { // roofs, smoke, bare trees
      const y = h - line0[clampI(x + 6, 0, w - 1)] + 2, wd = 12 + Math.floor(r() * 9), hi = 5 + k;
      if (r() < 0.24) { bareTree(px, x + 5, y, 11 + Math.floor(r() * 6), '#C7AEB6', r); continue; }
      px.rect(x + 1, y - hi, wd - 2, hi + 3, walls[0]).rect(x + wd - 5, y - hi, 4, hi + 3, walls[1]);
      for (let i = 0; i < 5; i++) px.hline(x - 1 + (4 - i), y - hi - 5 + i, wd + 2 - (4 - i) * 2, i === 0 ? roofs[1] : i === 4 ? roofs[1] : roofs[0]);
      px.rect(x + 4, y - hi + 2, 2, 2, r() < 0.6 ? '#EDBB62' : '#C7AEB6').rect(x + wd - 9, y - hi + 2, 2, 4, '#C7A79B');
      if (r() < 0.62) { // a chimney at work
        const X = x + 3 + Math.floor(r() * (wd - 6)); px.rect(X, y - hi - 8, 2, 5, roofs[1]);
        for (let i = 0; i < 26; i++) px.hline(X + Math.round(Math.sin(i / 4.5 + x) * (1 + i / 9) + i * 0.22), y - hi - 9 - i, 1 + Math.floor(i / 7), i % 2 ? '#EDE1E6' : '#E5D5DD');
      }
    }
  });
  for (let y = h - 88; y < h; y += 7) for (let x = Math.floor(r() * 30); x < w; x += 24 + Math.floor(r() * 40)) px.hline(x, y + Math.floor(r() * 3), 9 + Math.floor(r() * 16), r() < 0.5 ? '#EADCC0' : '#F0E2D8');
  mist(px, { from: 92, to: 44, seed });
  return px;
}
function bareTree(px: Px, x: number, y: number, tall: number, c: string, r: Dice): void {
  px.vline(x, y - tall, tall + 1, c).vline(x + 1, y - (tall >> 1), (tall >> 1) + 1, c);
  for (let i = 0; i < 6; i++) {
    const y0 = y - Math.round(tall * (0.4 + i * 0.1)), s = i % 2 ? 1 : -1, len = 3 + Math.floor(r() * 4) - (i >> 1);
    px.line(x, y0, x + s * len, y0 - len - 1, c);
  }
}

/* --------------------------------------------------- particles and creature */
const particles: ParticleSet = {
  speed: [20, 34],
  items: [
    [16, () => one(['.rr', 'rRr', 'rr.'], { r: '#A2485A', R: '#D08A96' }), 'fall'], // red beans
    [12, () => one(['gG', 'gg'], { g: '#7D9E5C', G: '#B4CD91' }), 'fall'],
    [14, () => one(['.wW', 'wwW', 'wv.'], { w: '#EAD3A2', W: '#F8E9C6', v: '#CFAF78' }), 'fall'], // lotus seeds
    [10, () => one(['.pp..', 'pPpp.', '.ppPp', '..pp.'], { p: '#C98B72', P: '#E5B9A2' }), 'fall'], // a peanut
    [8, () => one(['.d.', 'dDd', 'ddd', 'ddd', '.d.'], { d: '#8A3144', D: '#C06A7A' }), 'fall'], // a date
    [14, (r) => one(pick(r, [['y.y', '.y.'], ['.y', 'y.', '.y'], ['y..', '..y', 'y..']]), { y: '#E3B24C' }), 'fall'], // millet
    [12, () => one(['.ss.', 's...', '.s..', '..s.', '...s', '..s.', 'ss..'], { s: '#D8C3CD' }), 'twinkle'], // a curl of steam
  ],
};
/** A head of Laba garlic, green right through, out for a walk. */
const HEAD = [
  '.......s.......', '......sS.......', '.......sS......', '......jSj......', '.....jjJjj.....', '...jjJjjjJjj...', '..jJJjjjjjJjjD.', '.jJjjjjjjjjJjD.', '.jJjkjjjjkjjjDD', '.jjjkjjjjkjjjDD', '.jpppjkkjpppjDD', '.wjjjjjjjjjjwD.', '..wwjwwjjwwjD..', '...wwwwwwwww...', '....rr...rr....', '....b.....b....',
];
const critter: Critter = {
  px: new Px(17, 18).sprite(HEAD.map((s) => s.slice(0, 15)), {
    s: JADE[1], S: JADE[0], j: '#74C6A2', J: '#B5E8CC', D: '#4CA182', k: '#2C3B3A', p: '#F0B3AE', w: '#F2F8E0', r: '#D9C79A', b: '#7B5B63',
  }, 1, 1)
    .outline((c) => (c === '#F2F8E0' ? '#8FAE86' : c === '#7B5B63' || c === '#D9C79A' ? '#6B4F55' : '#2F7F67')),
  faces: 1,
};

export const art: SkinArt = { stripH: YARD_H, strip: labaStrip, backdrop: labaBack, particles, critter };
