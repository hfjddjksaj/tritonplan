// Christmas: a great fir hung with lights over a market in the snow (huts, a merry-go-round, a rink, carol singers,
// somebody stuck in a chimney), a toy train along the front of it, Santa's sleigh across the sky, a lit village far off.
import { BACKDROP_H } from '../look';
import { Px, rng, type Dice } from './px';
import {
  SNOWFLAKES, T, boxOf, clampI, cloud, contour, cut, fillBelow, hillLine, lay, mist, one, pick, shuffled, smoke, spread,
} from './kit';
import { BANG, held, script } from './clawd';
import type { Beat, Critter, Part, ParticleSet, SkinArt, Strip } from './types';

/** Taller than a season's strip: the great fir with its star, and the cords of lamps that hang from it. */
const SQUARE_H = 100;
const RED = ['#8C2330', '#C2343F', '#DE4B50', '#F07C78'];
const GOLD = ['#B9862E', '#E9B949', '#FBE08A', '#FFF6D2'];
const FIR = ['#1F5647', '#2E7659', '#46946A', '#74BA82', '#A9D99B'];
const FIR_NEAR = ['#4B8C78', '#63A388', '#80BA99', '#A3D0AF', '#CBE6CC']; // behind the huts, a step farther off
const SNOW = ['#FFFFFF', '#EEF4FB', '#CADAEF', '#A8BDDC'];
const WOOD = ['#5A3A27', '#7B5236', '#A0714A', '#C6966A'];
const BLUE = ['#3F86B8', '#5BA3D0'];
const IRON = '#4E5B7A';
const CORD = '#5F7A72';
const SKIN = ['#F9D3B0', '#EDBE94', '#C98F63', '#9A6440'];
const CHEEK = '#F2A08E';
const TAN = '#B5734C';

/** The line around things here: a fir's own dark greens, quiet blue where snow lies, old gold around gold. */
function line(c: string): string {
  const green = FIR.indexOf(c);
  if (green >= 0) return green >= 3 ? '#3E8563' : FIR[0];
  if (FIR_NEAR.includes(c)) return FIR_NEAR[0];
  if (SNOW.includes(c)) return '#8FA8CE';
  if (GOLD.includes(c)) return '#A5732B';
  if (c === SKIN[0] || c === SKIN[1] || c === CHEEK) return TAN;
  return c === CORD ? '' : contour(c); // a cord is a line itself
}
/** A place on the strip where something hangs. */
type Spot = [x: number, y: number];

/* --------------------------------------------------------------------- firs */
const TUFT = ['..lll..', '.lmmmm.', 'lmmmmmd', 'mmmmmdd', '.mm.md.', '.m..d..'];
const TUFT_SMALL = ['.ll..', 'lmmm.', 'mmmmd', '.m.d.'];
/** A fir seen from the front: its height, half its width at the foot, how many tiers of boughs. */
interface FirShape { h: number; half: number; tiers: number }
const GREAT: FirShape = { h: 76, half: 26, tiers: 8 };

/** Where each tier's rim runs, lowest first: [height above the foot, half width]. */
function rims({ h, half, tiers }: FirShape): [number, number][] {
  return Array.from({ length: tiers }, (_, t): [number, number] => {
    const k = t / tiers;
    return [Math.round(7 + (h - 9) * k * (1.06 - 0.06 * k)), Math.max(2, Math.round(half * (1 - k) ** 0.96))];
  });
}
/** A rim hangs lower in the middle than at its ends, the way a round tree is seen from the ground. */
const droop = (ox: number, half: number, deep: number): number => Math.round(deep * (1 - (ox / half) ** 2));

/** A fir with snow on its boughs. `green` is its foliage, dark to light. */
function fir(px: Px, cx: number, base: number, shape: FirShape, seed: number, { snow = 0.4, green = FIR } = {}): void {
  const r = rng(seed), rim = rims(shape);
  px.rect(cx - 3, base - 8, 6, 9, WOOD[1]).vline(cx - 3, base - 8, 9, WOOD[2]).vline(cx + 2, base - 8, 9, WOOD[0]);
  const darker = (x: number, y: number) => {
    const i = green.indexOf(px.get(x, y) ?? '');
    if (i > 0) px.set(x, y, green[i - 1]);
  };
  rim.forEach(([up, half], t) => {
    const [upNext, halfNext] = rim[t + 1] ?? [shape.h - 1, 0];
    const y = base - up, yTop = base - upNext - 1, small = half < 9, deep = small ? 1 : 3;
    // its shadow on the tier below
    for (let x = -half + 2; x <= half - 1; x++) for (let j = 2; j <= (small ? 4 : 6); j++) darker(cx + x, y + droop(x, half, deep) + j);
    for (let Y = yTop; Y <= y; Y++) { // the dark inside the tier, so that no gap shows between the boughs
      const k = (Y - yTop) / Math.max(1, y - yTop), hw = Math.round(halfNext * 0.7 + (half - 1 - halfNext * 0.7) * k);
      for (let x = -hw; x <= hw; x++) px.set(cx + x, Y, x > hw * 0.25 || r() < 0.18 ? green[0] : green[1]);
    }
    for (let q = small ? 1 : 2; q >= 0; q--) { // rows of boughs, the higher ones first, each from its ends inward
      const hw = half - q * (small ? 1 : 3), n = Math.max(1, Math.round(hw / (small ? 4 : 5)));
      const at: number[] = [];
      for (let i = 0; i < n; i++) at.push(-hw + (hw / n) * i, hw - (hw / n) * i);
      at.push(0);
      for (const ox of at) {
        const X = Math.round(cx + ox + (r() - 0.5) * 1.6), Y = y - q * (small ? 3 : 4) + droop(ox, half, deep);
        const side = ox / half + (r() - 0.5) * 0.7; // lit from the left
        const [l, m, d] = side < -0.35 ? [4, 3, 2] : side < 0.25 ? [3, 2, 1] : [2, 1, 0];
        const rows = small ? TUFT_SMALL : TUFT, x0 = X - (rows[0].length >> 1), lit = side < 0.25;
        px.sprite(rows, { l: green[l], m: green[m], d: green[d] }, x0, Y - 3, { flip: ox > 0 });
        if (r() >= snow * (lit ? 1.2 : 0.7)) continue;
        const from = small ? 1 : 1 + Math.floor(r() * 2), len = small ? 2 : 3 + Math.floor(r() * 2); // snow along its top
        for (let i = 0; i < len; i++) px.set(x0 + from + i, Y - 3 + (rows[0][from + i] === '.' ? 1 : 0), SNOW[lit ? 0 : 2]);
        if (!small) for (let i = 1; i < len - 1; i++) px.set(x0 + from + i, Y - 2, SNOW[lit ? 1 : 3]);
      }
    }
  });
}

const STAR = ['.....y.....', '.....y.....', '....yYy....', '....YWY....', 'yyyYWWYYyyy', '.yYWWWYYYo.', '..yYWYYYo..', '..yYYYYYo..', '.yYYYoYYYo.', '.yYoo.ooYo.', '.oo.....oo.'];
const STAR_PAL = { y: GOLD[1], Y: GOLD[2], W: GOLD[3], o: GOLD[0] };
const BAUBLE = ['.hc.', 'hWcc', 'cccd', '.cd.'], BAUBLE_SMALL = ['hc', 'cd'];
/** Light, colour, dark. */
const BAUBLES = [['#F2908A', RED[2], RED[0]], ['#FFF1B8', '#F2C84E', GOLD[0]], ['#BFE3F4', BLUE[1], '#2F6FA0'], ['#FFFFFF', '#E3EAF4', SNOW[3]], ['#F9C9D6', '#E98AA6', '#B2516F']];

/** Garlands, baubles and the star. Returns where the lamps go. */
function dress(px: Px, cx: number, base: number, shape: FirShape, seed: number): Spot[] {
  const r = rng(seed * 3 + 1), rim = rims(shape);
  rim.slice(0, -1).forEach(([up, half], t) => { // a string of gold beads on every tier, one end higher than the other
    const y = base - up - 5, tilt = t % 2 ? 0.16 : -0.16, hw = half - 3;
    for (let x = -hw; x <= hw; x++) {
      const Y = Math.round(y + x * tilt + 4 * (1 - (x / (hw || 1)) ** 2));
      if (!px.get(cx + x - 1, Y) || !px.get(cx + x + 1, Y)) continue; // never past the boughs
      px.set(cx + x, Y, x % 3 === 0 ? GOLD[3] : x > hw * 0.35 ? GOLD[1] : GOLD[2]);
      if (x % 3 === 0) px.set(cx + x, Y + 1, GOLD[1]);
    }
  });
  const hung: Spot[] = [], lamps: Spot[] = [];
  for (const [up, half] of rim) {
    for (let i = 0; i < Math.max(1, Math.round(half / 4.6)) * 14 && hung.length < 60; i++) {
      const x = Math.round((r() * 2 - 1) * (half - 2)), y = Math.round(base - up - 1 + droop(x, half, 3) - r() * 5);
      if (hung.some(([a, b]) => Math.hypot(a - x, (b - y) * 1.15) < 7.4) || !px.get(cx + x, y)) continue;
      hung.push([x, y]);
      if (r() >= 0.62) { lamps.push([cx + x, y]); continue; }
      const [h, c, d] = pick(r, BAUBLES);
      px.sprite(half < 7 ? BAUBLE_SMALL : BAUBLE, { h, c, d, W: SNOW[0] }, cx + x - 1, y - 1);
    }
  }
  px.sprite(STAR, STAR_PAL, cx - 5, base - shape.h - 8);
  return lamps;
}

/* ------------------------------------------------------- people and presents */
/** Light, dark, bobble. */
const HATS = [[RED[2], RED[1], SNOW[0]], ['#3C8F6E', FIR[1], SNOW[0]], [BLUE[1], BLUE[0], GOLD[3]], [GOLD[1], '#C9962F', SNOW[0]], ['#E98AA6', '#C96A88', SNOW[0]]];
const COATS = [RED[1], FIR[1], BLUE[0], GOLD[1], '#8E6BB0', '#E07B4A', '#3FA0A0'];
const SCARVES = [GOLD[2], SNOW[0], RED[3], '#A9D6EE', FIR[4]];
/** What one of them wears: a hat, the hair under it, a scarf, a coat, mittens, trousers. */
function dressed(r: Dice, coat?: string): Record<string, string> {
  const [h, H, o] = pick(r, HATS), j = coat ?? pick(r, COATS), s = pick(r, SKIN);
  return {
    h, H, o, w: SNOW[0], v: '#DCE5F1', e: pick(r, ['#4A3428', '#2B2F3A', WOOD[2], WOOD[1]]), s, k: '#2B2F3A',
    c: s === SKIN[3] ? '#7E4C30' : s === SKIN[2] ? TAN : CHEEK, n: pick(r, SCARVES), j, J: contour(j, 0.16),
    m: pick(r, [RED[1], SNOW[0], FIR[1], '#3F6E9E']), p: pick(r, ['#3D4A68', '#4A3F5C', WOOD[0], '#2F5A4C']), b: '#3A2C38',
    y: GOLD[1], B: SNOW[0], R: RED[1],
  };
}
const STAND = ['....o....', '..hhhhH..', '.hhhhhHH.', '.wwwwwvv.', '.essssse.', '.eskskse.', '..csssc..', '.nnnnnnn.', '.jjjnnjJ.', 'jjjjjnjJJ', 'mjjjjjjJm', '..jjjjJ..', '..pp.pp..', '..bb.bb..'];
const WAVE = ['....o....', '..hhhhH.m', '.hhhhhHHj', '.wwwwwvvj', '.esssssej', '.eskskejj', '..csssjj.', '.nnnnnnj.', '.jjjnnjJ.', 'jjjjjnjJ.', 'mjjjjjjJ.', '..jjjjJ..', '..pp.pp..', '..bb.bb..'];
const SING = ['....o....', '..hhhhH..', '.hhhhhHH.', '.wwwwwvv.', '.essssse.', '.eskskse.', '..cskkc..', '.nnnnnnn.', '.jjnnnjJ.', 'jjBBRBBJJ', 'jmBBRBBmJ', '..jBRBJ..', '..pp.pp..', '..bb.bb..'];
/** In Santa's hat, both hands on a present (g, tied with l). */
const CARRY = ['...hhh...', '..hhhhHo.', '.hhhhhHo.', '.wwwwwvv.', '.essssse.', '.eskskse.', '..csssc..', '.nnnnnnn.', 'jjjjjjjJJ', 'jmgglggmJ', '.jgglggJ.', '..gglgg..', '..pp.pp..', '..bb.bb..'];
/** On skates, leaning into it, facing right. */
const SKATE = [
  '....o......', '...hhhH....', '..hhhhHH...', '..wwwwwv...', '..eesssk...', '..eessss...', 'nnnnnnn..m.', '.n.jjjjjj..',
  '..jjjjjJ...', '.mjjjjjJ...', '...jjjJ....', '...pppp....', '..pp..pp...', '.bb....bb..', 'yy.....yyyy',
];
const BUST = STAND.slice(0, 10); // from the waist up

const NUTCRACKER = [
  '..KKKKK..', '.KKKKKKX.', '.KKKyKKX.', '.KKKKKKX.', '.yyyyyyY.', '..sssss..', '..sksks..', '..cssSc..',
  '..WWWWW..', '.WwwkwwW.', '.eWWWWWe.', 'eerRyRree', 'rrrRyRrrR', 'rRrrryrRR', 'rRrrrrrRR', 'WRyyyyyRW',
  '..rrrrR..', '..aa.aA..', '..aa.aA..', '..aa.aA..', '..KK.KX..', '..KK.KX..', '.gggggggG', '.gggggggG',
];
const NUTCRACKER_PAL = {
  K: '#2F3445', X: '#1F2230', y: GOLD[2], Y: GOLD[0], s: SKIN[0], S: SKIN[1], k: '#2B2F3A', c: CHEEK, W: SNOW[0], w: '#E6ECF5',
  e: GOLD[1], r: RED[2], R: RED[1], a: SNOW[0], A: SNOW[2], g: FIR[2], G: FIR[1],
};

/** Paper, its shaded side, ribbon. */
const WRAPS = [
  [RED[2], RED[1], GOLD[2]], [FIR[2], FIR[1], SNOW[0]], [BLUE[1], BLUE[0], SNOW[0]],
  [GOLD[1], GOLD[0], RED[2]], [SNOW[0], '#DCE5F1', RED[2]], ['#B79AD6', '#9677B8', GOLD[2]],
];
/** A present standing on `foot`, with its ribbon and bow. */
function present(px: Px, x: number, foot: number, w: number, h: number, [paper, shade, ribbon]: string[]): void {
  const lid = foot - h + 1, m = x + Math.floor((w - 1) / 2);
  px.rect(x, lid, w, h, paper).vline(x + w - 1, lid, h, shade).hline(x, foot, w, shade);
  px.vline(m, lid, h, ribbon);
  if (w > 6) px.hline(x, foot - Math.floor(h / 2), w, ribbon);
  px.hline(x, lid, w, shade).set(m, lid, ribbon);
  for (const s of [-1, 1]) px.set(m + s, lid - 1, ribbon).set(m + s * 2, lid - 2, ribbon);
  if (w > 5) px.set(m, lid - 1, ribbon);
}
/** Presents side by side from x0 to x1, no two neighbours wrapped alike. */
function presents(px: Px, r: Dice, x0: number, x1: number, foot: number): void {
  let k = Math.floor(r() * WRAPS.length);
  for (let x = x0; x < x1 - 4; k++) {
    const w = 6 + Math.floor(r() * 5), h = 5 + Math.floor(r() * 4);
    present(px, x, foot, Math.min(w, x1 - x), h, WRAPS[k % WRAPS.length]);
    x += w + 1;
  }
}

/** An open box of baubles, waiting to go on the tree. */
function crate(px: Px, x: number, foot: number): void {
  [0, 1, 2, 4].forEach((k, i) => { const [h, c, d] = BAUBLES[k]; px.sprite(BAUBLE_SMALL, { h, c, d }, x + 1 + i * 2, foot - 6 + (i % 2)); });
  px.rect(x, foot - 4, 10, 5, WOOD[2]).hline(x, foot - 4, 10, WOOD[3]).hline(x, foot - 2, 10, WOOD[1]).vline(x + 9, foot - 4, 5, WOOD[1]);
}

/* --------------------------------------------------------------- the market */
type Goods = 'cocoa' | 'gingerbread' | 'baubles';
const AWNINGS = [[RED[2], RED[1]], [FIR[2], FIR[1]], [BLUE[1], BLUE[0]]];
const HUT_W = 36, COOKIE_BROWN = '#B5713A';
const MUG = ['ww.', 'wWh', 'wwh'];
const COOKIE = ['.g.', 'ggg', '.g.', 'g.g'], COOKIE_SMALL = ['.g.', 'ggg', 'g.g'];
const CANE = ['.rw', 'w.r', '..w', '..r', '..w'];
/** A wooden hut with snow on its roof, a striped awning and somebody selling. Returns the lamps along the awning. */
function hut(px: Px, r: Dice, x0: number, top: number, goods: Goods, look: number): Spot[] {
  const x1 = x0 + HUT_W, m = x0 + HUT_W / 2;
  px.rect(x0 + 3, top - 23, HUT_W - 6, 14, '#FBE3B0'); // lit from inside
  for (let x = x0 + 3; x < x1 - 3; x += 5) px.vline(x, top - 23, 14, '#F2D08E');
  if (goods === 'baubles') {
    BAUBLES.slice(0, 4).forEach(([h, c, d], i) => {
      const x = x0 + 7 + i * 7, y = top - 18 + (i % 2) * 2;
      if (Math.abs(x - m) < 4) return; // the seller stands there
      px.vline(x, top - 23, y - top + 23, GOLD[0]).sprite(BAUBLE_SMALL, { h, c, d }, x, y);
    });
  } else {
    px.hline(x0 + 5, top - 17, 8, WOOD[1]).hline(x1 - 13, top - 17, 8, WOOD[1]); // shelves
    for (const x of [x0 + 6, x0 + 10, x1 - 12, x1 - 8]) {
      if (goods === 'cocoa') px.rect(x, top - 19, 2, 2, pick(r, [RED[2], SNOW[0], FIR[2]]));
      else px.sprite(COOKIE_SMALL, { g: COOKIE_BROWN }, x - 1, top - 20);
    }
  }
  px.sprite(BUST, dressed(r), Math.round(m - 4.5), top - 19);
  for (let y = 0; y < 10; y++) for (let x = 1; x < HUT_W - 1; x++) { // the counter
    px.set(x0 + x, top - 9 + y, y === 0 ? WOOD[3] : y === 1 || x % 6 === 0 ? WOOD[0] : r() < 0.12 ? WOOD[3] : WOOD[2]);
  }
  for (let x = 0; x < HUT_W - 6; x++) { // a garland along it, a bow at every nail
    const y = top - 6 + Math.round(2 * Math.sin(((x % 10) / 10) * Math.PI));
    px.set(x0 + 3 + x, y, x % 3 ? FIR[1] : FIR[3]);
    if (x % 10 === 0) px.rect(x0 + 3 + x, y, 2, 2, RED[2]);
  }
  const wares = goods === 'cocoa' ? MUG : COOKIE;
  if (goods === 'baubles') for (const x of [x0 + 4, x1 - 11]) present(px, x, top - 10, 7, 5, pick(r, WRAPS));
  else for (const x of [x0 + 4, x0 + 9, x1 - 12, x1 - 7]) px.sprite(wares, { w: SNOW[0], W: RED[3], h: SNOW[2], g: COOKIE_BROWN }, x, top - 9 - wares.length);
  if (goods === 'gingerbread') px.sprite(CANE, { r: RED[2], w: SNOW[0] }, x1 - 5, top - 14);
  for (const x of [x0 + 1, x1 - 3]) px.rect(x, top - 24, 2, 24, WOOD[1]).vline(x, top - 24, 24, WOOD[2]);
  const [colour, shade] = AWNINGS[look % AWNINGS.length];
  for (let x = 0; x <= HUT_W + 1; x++) for (let y = 0; y <= (x % 4 === 1 || x % 4 === 2 ? 6 : 5); y++) { // the awning, scalloped
    px.set(x0 - 1 + x, top - 29 + y, Math.floor(x / 4) % 2 ? (y > 4 ? '#DCE5F1' : SNOW[0]) : y > 4 ? shade : colour);
  }
  for (let y = 0; y < 7; y++) { // snow on the roof, its edge uneven over the planks
    const inset = Math.round((6 - y) * 1.7);
    for (let x = inset - 2; x < HUT_W + 2 - inset; x++) {
      const k = y - (r() < 0.3 ? 1 : 0);
      px.set(x0 + x, top - 36 + y, k < 4 ? SNOW[0] : k < 5 ? SNOW[1] : WOOD[y > 5 ? 0 : 2]);
    }
  }
  px.hline(x0 + 11, top - 37, HUT_W - 22, SNOW[0]);
  return Array.from({ length: 9 }, (_, i): Spot => [x0 + 1 + i * 4, top - 22]);
}

const HORSE = ['........ww..', '.......wwkw.', '......mwwww.', 'm....mww.ww.', 'mwwsssww....', 'mwwSSSwww...', '.wwwSwwww...', '.ww....ww...', '.w.w..w..w..', 'h..h..h...h.'];
/** The near side of the horse again, laid over the rider: only the tail stays behind. */
const HORSE_NEAR = HORSE.slice(0, 7).map((s, j) => (j < 4 ? s : `..${s.slice(2)}`));
/** A merry-go-round, 50 wide. The horses are pieces of their own. Returns the lamps along the rim. */
function carousel(px: Px, parts: Part[], r: Dice, cx: number, top: number): Spot[] {
  const rim = top - 31, apex = top - 49;
  px.rect(cx - 5, rim, 10, 28, '#FFF1D0'); // the drum in the middle, with its mirrors
  for (const x of [-5, -1, 4]) px.vline(cx + x, rim, 28, GOLD[1]);
  for (let y = rim + 5; y < top - 6; y += 6) for (const x of [-4, 0]) px.rect(cx + x, y, 2, 3, '#CFE6F5').set(cx + x + 1, y + 1, SNOW[0]);
  for (let y = apex; y <= rim; y++) { // a striped tent roof, bellied
    const hw = Math.round(1 + 23 * ((y - apex) / (rim - apex)) ** 0.85);
    for (let x = -hw; x <= hw; x++) {
      const stripe = Math.floor((Math.asin(x / (hw + 0.5)) / Math.PI + 0.5) * 9), dark = x > hw * 0.45;
      px.set(cx + x, y, stripe % 2 ? (dark ? '#E6ECF5' : SNOW[0]) : dark ? RED[1] : x < -hw * 0.5 ? RED[3] : RED[2]);
    }
  }
  for (let x = 0; x <= 50; x++) { // the rim, scalloped
    const X = cx - 25 + x, s = x % 6;
    px.vline(X, rim, 3, GOLD[x > 35 ? 1 : 2]);
    if (s > 0 && s < 5) px.set(X, rim + 3, GOLD[1]);
    if (s === 2 || s === 3) px.set(X, rim + 4, GOLD[0]);
  }
  for (let i = 0; i < 16; i++) px.set(cx - 14 + i + Math.floor(r() * 2), apex + 9 - Math.round(i * 0.55) + Math.floor(r() * 2), SNOW[0]);
  px.vline(cx, apex - 6, 6, GOLD[0]).sprite(['ggg.', 'gggg', 'ggg.'], { g: FIR[2] }, cx + 1, apex - 6); // a flag
  for (let x = 0; x <= 48; x++) { // the platform
    const X = cx - 24 + x, red = x % 8 < 4;
    px.set(X, top - 3, GOLD[2]).set(X, top - 2, red ? RED[2] : SNOW[0]).set(X, top - 1, red ? RED[1] : '#DCE5F1');
    if (x > 1 && x < 47) px.set(X, top, GOLD[0]);
  }
  const saddles = [RED[2], BLUE[1], FIR[2], '#B79AD6'];
  [-19, -7, 8].forEach((dx, i) => { // each on a pole of its own, one up while the next is down
    px.vline(cx + dx + 5, rim + 4, 24, GOLD[i % 2 ? 1 : 2]);
    const saddle = saddles[(i + Math.floor(r() * 4)) % 4], p = new Px(16, 24);
    const pal = { w: SNOW[0], m: GOLD[1], k: '#2B2F3A', s: saddle, S: contour(saddle, 0.12), h: SNOW[3] };
    p.sprite(HORSE, pal, 1, 12);
    if (i !== 1) p.sprite(BUST, dressed(r), 1, 5).sprite(HORSE_NEAR, pal, 1, 12);
    p.outline(line);
    parts.push({ type: 'bob', px: p, x: cx + dx - 1, y: top - 27 + (i % 2) * 2, dur: 1.6, delay: T(-i * 0.55) });
  });
  return Array.from({ length: 9 }, (_, i): Spot => [cx - 24 + i * 6, rim + 1]);
}

const LEGS = ['KKK......', '.KKK..KK.', '.KKK..KKK', '.www..KKK', '..rr..www', '..rRr.rr.', '...rRrrR.', '...rrrrR.', '..rrrrRR.', '.wwwwwww.'];
const WREATH = ['.gGg.', 'gr.gg', 'G...G', 'gg.rg', '.grg.', '.rRr.'];
/** A half-timbered house, 48 wide; in one of them somebody is head first down the chimney. Returns the lamps under the eaves. */
function house(px: Px, parts: Part[], r: Dice, x0: number, top: number, stuck: boolean): Spot[] {
  const wd = 40, wallH = 19, eave = top - wallH, rise = 24, m = x0 + wd / 2, beam = WOOD[1], pane = '#FFE08A';
  const flue = x0 + wd - 11, kick = T(-r()); // the chimney stands behind the roof
  for (let y = 0; y < 17; y++) for (let x = 0; x < 9; x++) px.set(flue + x, eave - 25 + y, y % 3 === 2 || (x + (Math.floor(y / 3) % 2) * 2) % 4 === 3 ? '#D9A79A' : '#C4705F');
  px.rect(flue - 1, eave - 26, 11, 2, SNOW[0]).hline(flue - 1, eave - 24, 11, SNOW[2]);
  if (stuck) parts.push({ type: 'sway', ...cut(one(LEGS, { K: '#3A3550', w: SNOW[0], r: RED[2], R: RED[1] }), flue, eave - 35, line)!, amp: 1, dur: 0.9, delay: kick });
  for (let y = 0; y <= wallH; y++) for (let x = 0; x < wd; x++) px.set(x0 + x, eave + y, y > wallH - 3 ? '#D9C3A5' : (x + y * 3) % 11 === 0 ? '#F3E2C6' : '#FFF4E0');
  for (const x of [0, 12, wd - 14, wd - 2]) px.rect(x0 + x, eave, 2, wallH + 1, beam);
  px.rect(x0, eave, wd, 2, beam).hline(x0, top - 7, 13, beam).hline(x0 + wd - 13, top - 7, 13, beam);
  for (let i = 0; i < 5; i++) px.set(x0 + 3 + i * 2, top - 1 - i, beam).set(x0 + wd - 4 - i * 2, top - 1 - i, beam);
  for (const x of [x0 + 4, x0 + wd - 11]) { // lit windows, snow and a sprig on the sill
    px.rect(x, eave + 4, 7, 7, pane).vline(x + 3, eave + 4, 7, WOOD[2]).hline(x, eave + 7, 7, WOOD[2]).hline(x - 1, eave + 11, 9, SNOW[0]);
    for (const s of [1, 5]) px.set(x + s, eave + 5, GOLD[3]).set(x + s, eave + 10, FIR[2]);
  }
  px.rect(m - 5, top - 14, 10, 15, FIR[1]).rect(m - 4, top - 13, 8, 14, FIR[2]).vline(m, top - 13, 14, FIR[1]).set(m + 2, top - 6, GOLD[2]); // the door
  px.sprite(WREATH, { g: FIR[3], G: FIR[4], r: RED[2], R: RED[1] }, m - 3, top - 12);
  for (let y = 0; y <= rise; y++) { // the gable: plaster, tiles, and a thick quilt of snow over them
    const hw = Math.round((wd / 2 + 4) * (y / rise));
    for (let x = -hw; x <= hw; x++) {
      const edge = hw - Math.abs(x);
      const c = edge > (y > 18 ? 6 : 5) ? '#FFF4E0' : edge < 4 - (r() < 0.25 ? 1 : 0) ? SNOW[x > 0 && edge > 1 ? 2 : edge > 2 ? 1 : 0] : edge === 5 ? WOOD[0] : '#B5574E';
      px.set(m + x, eave - rise + y + 1, c);
    }
  }
  px.rect(m - 14, eave - 1, 29, 2, beam).vline(m, eave - 12, 11, beam).vline(m - 8, eave - 5, 4, beam).vline(m + 8, eave - 5, 4, beam);
  px.disc(m + 0.5, eave - 9.5, 3.6, beam).disc(m + 0.5, eave - 9.5, 2.6, pane).vline(m, eave - 12, 5, WOOD[2]).hline(m - 2, eave - 10, 5, WOOD[2]);
  return [1, 2, 3, 4, 5].flatMap((i) => [-1, 1].map((s): Spot => [Math.round(m + s * (wd / 2 + 3) * (i / 5.2)), Math.round(eave - rise + 2 + rise * (i / 5.2)) + 4]));
}

const LAMP_POST = [
  '...k...', '..kkk..', '.kyyyk.', '.kyWyk.', '.kyWyk.', '.kyyyk.', '..kkk..', '...k...', '...k...', '.gGGg..', 'gG.k.Gg', 'g..k..g',
  'gG.k.Gg', '.grRr..', '..rkr..', '.r.k.r.', '...k...', '...k...', '...k...', '...k...', '...k...', '...k...', '..kkk..', '.kkkkk.',
];
const LAMP_POST_PAL = { k: IRON, y: '#FFD970', W: GOLD[3], g: FIR[2], G: FIR[3], r: RED[2], R: RED[1] };

/* ---------------------------------- what comes through: the toy train, Santa */
const ENGINE = [
  '........KK.......', 'rrrrr..KKKK......', 'rwwwr..KKKK......', 'rwwwr...RR.......', 'rwwwr...RR...gg..', 'rrrrrrrrrrr.gggg.', 'rrrrrrrrrrrrrrrrr',
  'RRRRRRRRyRRRRRRyR', 'kkkkkkkkkkkkkkkkk', '.kkkkk..kkk.kkk..', 'kkgggkk.kWk.kWk..', 'kkgWgkk.kkk.kkk..', '.kkkkk...........',
];
const WAGON = ['ccccccccccc', 'cyyyyyyyyyc', 'CCCCCCCCCCC', 'kkkkkkkkkkk', '.kkk...kkk.', '.kWk...kWk.', '.kkk...kkk.'];
const TREELET = ['.....g.....', '....gGg....', '....gGg....', '...gGrGg...', '...gGGGg...', '..gGyGGGg..', '..gGGGrGg..', '.....b.....'];
/** The toy train on its way right, its smoke and its load of presents with it. */
function train(r: Dice, wagons: number): Px {
  const p = new Px(24 + wagons * 14, 32), foot = 30, front = 5 + wagons * 14;
  p.sprite(ENGINE, { K: '#3D4A68', r: RED[2], R: RED[1], w: '#CFE6F5', g: GOLD[1], W: SNOW[0], y: GOLD[2], k: IRON }, front, foot - ENGINE.length + 1);
  for (let i = 0; i < wagons; i++) {
    const x = 2 + i * 14, [c, C] = [[FIR[2], FIR[1]], [BLUE[1], BLUE[0]], [GOLD[1], GOLD[0]]][i % 3];
    if (i === 1) p.sprite(TREELET, { g: FIR[2], G: FIR[3], r: RED[2], y: GOLD[2], b: WOOD[1] }, x, foot - 14);
    else { present(p, x + 1, foot - 7, 5, 5, pick(r, WRAPS)); present(p, x + 6, foot - 7, 5, 4, pick(r, WRAPS)); }
    p.sprite(WAGON, { c, C, y: GOLD[2], k: IRON, W: SNOW[0] }, x, foot - 6).hline(x + 11, foot - 3, 3, IRON);
  }
  p.outline(line);
  // smoke, higher the longer it has been left behind
  for (const [dx, up, rad] of [[8.5, 15.5, 1.6], [4, 19, 2.3], [-2.5, 23.5, 3]]) p.disc(front + dx, foot - up, rad, (_x, y) => (y > foot - up + rad * 0.3 ? '#C3CFDF' : '#DCE4EE'));
  return p;
}

const DEER = ['..........bb...', '..........bbk..', '.t.......bbbbn.', '.bbbbbbrbbb....', '..bbbbbrbb.....', '..bbbbbrbb.....', '..bb....bb.....'];
const ANTLERS = ['.........a..a.a', '..........a.aa.', '..........aaa..'];
const LEGS_OF_DEER = ['.bb......bb....', '.b.b......bbb..', 'h...h........h.'];
const SLEIGH = [
  '...........ww.......', '..........rrrw......', '....ss...rrrrr......', '...sSSs..wwwww......', '..sSSSSs.fkfk.......',
  '..sSyySSswwwww......', '..sSSSSsrrwwwr......', '..sSSSSrrrrwrrrw....', 'yyyyyyyyyyyyyyyy...y', 'RrrrrrrrrrrrrrrRy.yy',
  '.RrryrryrryrryrRyyy.', '..RrrrrrrrrrrrR.....', '...yy.....yy......y.', 'yyyyyyyyyyyyyyyyyyy.',
];
/** Santa's sleigh and `n` reindeer, flying right and up a little; the one in front has the red nose. */
function sleigh(n: number): Px {
  const p = new Px(24 + n * 14, 25);
  const team = Array.from({ length: n }, (_, i) => ({ x: 22 + i * 14, y: 10 - Math.round(i * 1.6), coat: i % 2 ? '#B98455' : '#A87146', lead: i === n - 1 }));
  for (const { x, y, coat, lead } of team) p.sprite(DEER, { b: coat, k: '#2B2F3A', n: lead ? '#F0382F' : '#4A3428', r: RED[2], t: '#F3E2C6' }, x, y + 2);
  p.sprite(SLEIGH, { w: SNOW[0], r: RED[2], R: RED[1], s: '#B5895A', S: '#D0A877', y: GOLD[1], f: SKIN[0], k: '#2B2F3A' }, 1, 10);
  p.outline(line);
  team.forEach(({ x, y, coat, lead }, i) => { // antlers, legs and reins have no outline: they are lines themselves
    p.sprite(ANTLERS, { a: WOOD[1] }, x, y - 1).sprite(LEGS_OF_DEER, { b: contour(coat, 0.12), h: WOOD[0] }, x, y + 9);
    p.line(i ? x - 6 : 17, i ? y + 7 : 18, x + 8, y + 5, GOLD[0]);
    if (lead) p.set(x + 14, y + 4, '#FF6A5E');
  });
  return p;
}

/* --------------------------------------------------------------- the lights */
/** A bulb's colour, lit and out. */
const BULBS = [['#F2483F', '#F7A29C'], ['#F6B92E', '#FADB94'], ['#2FA36B', '#95CFB1'], ['#2F8FD6', '#95C5EA'], ['#EE6FA0', '#F5B4CD']];
/** Lamps that take turns: three drawings of the same lamps, a third of them lit in each. `glow` is how far a lit one shines. */
function lamps(at: Spot[], r: Dice, dur: number, glow = 2.6): Part[] {
  if (!at.length) return []; // a tree whose dice hung nothing but baubles
  const xs = at.map(([x]) => x), ys = at.map(([, y]) => y), pad = 4;
  const x0 = Math.min(...xs) - pad, y0 = Math.min(...ys) - pad;
  const w = Math.max(...xs) + 2 + pad - x0, h = Math.max(...ys) + 2 + pad - y0;
  const first = Math.floor(r() * BULBS.length), bulb = (i: number) => BULBS[(i + first) % BULBS.length];
  return [0, 1, 2].map((of): Part => {
    const px = new Px(w, h);
    at.forEach(([X, Y], i) => { // every glow before any bulb, so that none covers a neighbour
      if (i % 3 !== of) return;
      for (let y = -4; y <= 4; y++) for (let x = -4; x <= 4; x++) {
        const d = Math.hypot(x + 0.5, y + 0.5);
        if (d <= glow + 0.6) px.set(X - x0 + 1 + x, Y - y0 + 1 + y, bulb(i)[0] + (d < glow - 0.6 ? '66' : '30'));
      }
    });
    at.forEach(([X, Y], i) => {
      const lit = i % 3 === of;
      px.rect(X - x0, Y - y0, 2, 2, bulb(i)[lit ? 0 : 1]);
      if (lit) px.set(X - x0, Y - y0, GOLD[3]);
    });
    return { type: 'frame', px, x: x0, y: y0, of, n: 3, dur };
  });
}
/** A cord hung from one point to another. Returns where its bulbs hang. */
function cord(px: Px, [x0, y0]: Spot, [x1, y1]: Spot, sag: number, every = 6): Spot[] {
  const n = Math.abs(x1 - x0), dir = Math.sign(x1 - x0), out: Spot[] = [];
  for (let i = 0; i <= n; i++) {
    const k = i / n, x = x0 + i * dir, y = Math.round(y0 + (y1 - y0) * k + sag * 4 * k * (1 - k));
    px.set(x, y, CORD);
    if (i % every === every - 2 && i < n - 1) { px.set(x, y + 1, CORD); out.push([x, y + 2]); }
  }
  return out;
}

/* --------------------------------------------------------------- the square */
const G = SQUARE_H - 9, top = G - 1; // the first row of the ground, and the row that feet stand on
type Act = Goods | 'carousel' | 'house' | 'rink' | 'choir' | 'firs';
/** How much of the square each takes. */
const ROOM: Record<Act, number> = { carousel: 54, house: 54, cocoa: 44, gingerbread: 44, baubles: 44, rink: 74, choir: 40, firs: 26 };
const SHOWPIECES: Act[] = ['carousel', 'house', 'gingerbread'], OTHERS: Act[] = ['rink', 'cocoa', 'choir', 'baubles'];
/** What fills a wide square, again and again. */
const FILL: Act[] = ['firs', 'cocoa', 'choir', 'gingerbread', 'house', 'firs', 'baubles', 'rink'];
const NOTES = [['..nnn', '..n.n', '..n.n', 'nnn.n', 'nn.nn', '...nn'], ['.nn', '.n.', '.n.', 'nn.', 'nn.']];
const ICE = ['#A9CFE6', '#CBE6F5', '#E6F4FB'];

/** How high Clawd stands on its ladder, and how a bauble bounces once it is down: [across, up]. */
const CLIMB = 28, ROLL = [[0, 0], [1, 3], [2, 5], [3, 5], [4, 3], [5, 0], [6, 2], [7, 0]];
/**
 * Clawd sees to the great fir. Its round begins at the top of the ladder at x, which goes on `px`, with a bauble being
 * hung; it climbs down and is pleased with itself; and then the bauble drops off, and has to be fetched and hung again.
 * That happens twice. Two pieces that keep time with each other: the bauble while nobody is holding it, and the crab.
 */
function decorator(px: Px, x: number, foot: number): Part[] {
  const rails = CLIMB + 9;
  px.vline(x - 3, foot - rails + 1, rails, WOOD[3]).vline(x + 3, foot - rails + 1, rails, WOOD[2]);
  for (let y = foot - 4; y > foot - rails + 2; y -= 4) px.hline(x - 2, y, 5, WOOD[3]).hline(x - 2, y + 1, 5, WOOD[0]);

  const [hi, c, d] = BAUBLES[1]; // gold: it shows on the tree, and on the snow
  const item = held(['..y..', '.hhc.', 'hWccc', 'hcccd', 'ccccd', '.cdd.'], { y: GOLD[0], h: hi, c, d, W: SNOW[0] }, [2, 6], contour(d));
  const s = script({
    reach: { right: 'out', item }, let: { right: 'out' }, still: {}, blink: { shut: true }, left: { look: -1 }, right: { look: 1 },
    up: { right: 'up' }, out: { right: 'out' }, cheer: { legs: 'air', left: 'out', right: 'out' }, low: { legs: 'folded' }, nap: { legs: 'folded', shut: true },
    bang: { look: 1, over: BANG }, r0: { look: 1, legs: 'a' }, r1: { look: 1, legs: 'b' },
    hold: { right: 'up', item }, l0: { look: -1, legs: 'a', right: 'up', item }, l1: { look: -1, legs: 'b', right: 'up', item },
    c0: { legs: 'a', left: 'up' }, c1: { legs: 'b', right: 'up' }, u0: { legs: 'a', left: 'up', right: 'up', item }, u1: { legs: 'b', right: 'up', item },
  });

  // the bauble by itself: where it hangs (at the end of an arm held out), how it falls, where it comes to rest
  const { w, h } = item.px, cell = w + 1, sheet = new Px(cell * 2, h), ball: Beat[] = []; // its second drawing is an empty one
  lay(sheet, item.px, 0, 0);
  const hx = x + 8 - item.grip[0], hy = foot - CLIMB - 7 - item.grip[1], floor = foot - h + 1;
  const see = (ms: number, X: number, Y: number) => { ball.push([ms, X, Y, 0]); };
  const taken = () => { ball.push([s.now(), hx, hy, 1]); };
  /** It lets go at `ms`; says when it lies still, as far to the right as ROLL takes it. */
  const fall = (ms: number): number => {
    for (let y = 1, v = 2; hy + y < floor; y += v, v += 1, ms += 45) see(ms, hx, hy + y);
    for (const [dx, up] of ROLL) { see(ms, hx + dx, floor - up); ms += 60; }
    return ms;
  };

  let X = x;
  const at = (n: Parameters<typeof s.put>[0], ms: number, up = 0) => s.put(n, ms, X, foot - up);
  const pause = (ms: number, up = 0) => { at('still', ms * 0.6, up); at('blink', 130, up); at('still', ms * 0.4, up); };
  /** Hangs it, climbs down, fetches it, climbs back up. `idle` is what it does in between, and says when the bauble goes. */
  const hang = (idle: () => number) => {
    taken();
    at('reach', 900, CLIMB); see(s.now(), hx, hy);
    at('let', 350, CLIMB); at('right', 900, CLIMB); pause(400, CLIMB);
    at('up', 150, CLIMB); for (let i = 0; i < 3; i++) { at('out', 190, CLIMB); at('up', 190, CLIMB); } // see?
    pause(500, CLIMB);
    for (let i = 0; i < CLIMB; i++) at(`c${(i >> 1) % 2 as 0 | 1}`, 85, CLIMB - 1 - i);
    const down = fall(idle());
    at('still', Math.max(120, down - s.now()));
    at('bang', 900);
    const goal = x + ROLL.at(-1)![0]; // its hand beside the bauble
    while (X !== goal) { X++; at(`r${(X >> 1) % 2 as 0 | 1}`, 100); }
    at('low', 260); taken(); at('hold', 600);
    while (X !== x) { X--; at(`l${(X >> 1) % 2 as 0 | 1}`, 100); }
    for (let i = 1; i <= CLIMB; i++) at(`u${(i >> 1) % 2 as 0 | 1}`, 95, i);
  };
  hang(() => { // pleased with itself, and then a nap: it does not see the bauble go
    pause(500); for (let i = 0; i < 2; i++) { at('low', 130); at('cheer', 90, 2); at('cheer', 150, 4); at('cheer', 90, 2); at('low', 110); }
    pause(900); at('low', 500); at('nap', 2600); const gone = s.now(); at('nap', 1700); return gone;
  });
  hang(() => { // hello, and in the middle of it
    pause(700); at('up', 150); for (let i = 0; i < 3; i++) { at('out', 190); at('up', 190); } const gone = s.now(); at('out', 190); at('up', 190); return gone;
  });
  const crab = s.part();
  return [{ type: 'act', px: sheet, cell, x: hx, y: hy, dur: crab.dur, beats: ball }, crab];
}

function christmasStrip(w: number, seed: number): Strip {
  const r = rng(seed), back = new Px(w, SQUARE_H), mid = new Px(w, SQUARE_H), front = new Px(w, SQUARE_H);
  const sky: Part[] = [], parts: Part[] = [], late: Part[] = [], light: Spot[][] = [];
  const cx = clampI(w * (0.3 + r() * 0.4), 30, Math.max(30, w - 30)); // even a phone's narrow strip shows the whole tree
  const guarded = w >= 260, flank = guarded ? 40 : 29; // room for a nutcracker on either side of it

  // ---- who stands where: every act has a stretch of the square to itself, in a different order each time
  const sides = [{ a: 3, b: cx - flank, acts: [] as Act[] }, { a: cx + flank, b: w - 3, acts: [] as Act[] }];
  const free = (s: (typeof sides)[number]) => s.b - s.a - s.acts.reduce((n, act) => n + ROOM[act], 0);
  /** Gives an act a place on the emptier side. False when it fits on neither. */
  const settle = (act: Act): boolean => {
    const [side] = sides.filter((s) => free(s) >= ROOM[act]).sort((p, q) => free(q) - free(p));
    side?.acts.push(act);
    return side !== undefined;
  };
  [...shuffled(r, SHOWPIECES), ...OTHERS].forEach(settle);
  while (shuffled(r, FILL).filter(settle).length > 0); // then whatever fits, round after round
  const placed: [Act, number][] = [], gaps: number[] = [];
  for (const { a, b, acts } of sides) {
    const order = shuffled(r, acts), at = spread(r, order.map((act) => ROOM[act]), a, b, 0.3);
    order.forEach((act, i) => {
      placed.push([act, at[i]]);
      if (i) { const end = at[i - 1] + ROOM[order[i - 1]]; gaps.push(end + ((at[i] - end) >> 1)); }
    });
  }

  // ---- behind it all: firs, then cords of lamps from post to post, tied off under the star
  for (const [act, x] of placed) {
    if (act === 'firs' || r() >= 0.75) continue;
    fir(back, x + (r() < 0.5 ? 1 : ROOM[act] - 2), top - 1, { h: 34 + Math.floor(r() * 12), half: 11 + Math.floor(r() * 3), tiers: 5 }, seed + x, { snow: 0.5, green: FIR_NEAR });
  }
  const posts: Spot[] = [];
  for (const x of [4, ...gaps, w - 5].sort((p, q) => p - q)) {
    if (Math.abs(x - cx) > 46 && (!posts.length || x - posts.at(-1)![0] > 58)) posts.push([x, top - 69 - (x % 4)]);
  }
  for (const side of [posts.filter(([x]) => x < cx).reverse(), posts.filter(([x]) => x > cx)]) {
    let from: Spot = [cx, top - GREAT.h + 3];
    for (const to of side) { light.push(cord(back, from, to, Math.min(10, 2 + Math.abs(to[0] - from[0]) / 11))); from = to; }
  }
  for (const [x, y0] of posts) { // striped like a candy cane
    for (let y = y0; y <= top; y++) for (const i of [0, 1]) mid.set(x + i, y, Math.floor((y + i) / 3) % 2 ? RED[2] : SNOW[0]);
    mid.sprite(['.yy.', 'yYYy', 'yYYy', '.yy.'], { y: GOLD[1], Y: GOLD[2] }, x - 1, y0 - 4);
  }

  // ---- the great fir
  fir(mid, cx, top, GREAT, seed + 1);
  const treeLamps = dress(mid, cx, top, GREAT, seed);
  presents(new Px(w, SQUARE_H), r, cx - 21, cx - 4, top + 1); // the ladder stands here now (the dice stay as they were)
  crate(front, cx - 27, top + 1);
  presents(front, r, cx + 5, cx + 21, top + 1);
  const person = (rows: string[], x: number, { flip = false, coat }: { flip?: boolean; coat?: string } = {}) => {
    front.sprite(rows, dressed(r, coat), x, top - rows.length + 1, { flip });
  };
  const mover = (type: 'hop' | 'pace', rows: string[], x: number, dur: number, { flip = false, holding = {}, foot = top } = {}) => {
    const p = new Px(rows[0].length + 2, rows.length + 2).sprite(rows, { ...dressed(r), ...holding }, 1, 1, { flip }).outline(line);
    parts.push({ type, px: p, x: x - 1, y: foot - rows.length, dur, delay: T(-r() * dur) });
  };
  if (guarded) {
    for (const flip of [false, true]) front.sprite(NUTCRACKER, NUTCRACKER_PAL, cx + (flip ? 28 : -37), top - NUTCRACKER.length + 1, { flip });
    r(); r(); dressed(r); r(); // somebody stood here with a hand up to the tree; Clawd has the job now (the dice stay as they were)
  }

  // ---- the acts
  let huts = 0, houses = 0;
  for (const [act, x] of placed) {
    if (act === 'house') {
      light.push(house(mid, parts, r, x + 7, top, houses++ === 0));
      person(r() < 0.5 ? WAVE : STAND, x + (r() < 0.5 ? -1 : 45), { flip: r() < 0.5 });
    } else if (act === 'carousel') {
      light.push(carousel(mid, parts, r, x + 27, top));
      person(STAND, x + (r() < 0.5 ? -3 : 48), { flip: r() < 0.5 });
    } else if (act === 'rink') {
      for (let i = 0; i < 72; i++) for (let y = 0; y < Math.round(6 * Math.sqrt(1 - ((i - 35.5) / 36) ** 2)); y++) {
        mid.set(x + 1 + i, G + y, y === 0 ? ICE[0] : (i + y * 9) % 17 < 5 ? ICE[2] : ICE[1]);
      }
      for (let i = 2; i <= 70; i += 17) mid.rect(x + i, top - 10, 2, 11, WOOD[2]).hline(x + i, top - 11, 2, SNOW[0]); // the fence behind it
      mid.hline(x + 2, top - 8, 70, WOOD[3]).hline(x + 2, top - 4, 70, WOOD[2]);
      for (let i = 4; i < 70; i += 17) light.push(cord(mid, [x + i, top - 8], [x + i + 15, top - 8], 3, 5));
      [6, 30, 52].forEach((dx, i) => mover('pace', SKATE, x + dx, T(3 + r() * 2), { flip: i === 1, foot: G + 2 }));
    } else if (act === 'choir') {
      mid.sprite(LAMP_POST, LAMP_POST_PAL, x + 31, top - LAMP_POST.length + 1);
      [RED[1], FIR[1], RED[1]].forEach((coat, i) => person(SING, x + 1 + i * 10, { coat }));
      [RED[2], FIR[2], GOLD[0]].forEach((n, i) => late.push({
        type: 'puff', px: one(NOTES[i % 2], { n }), x: x + 6 + i * 11, y: top - 18,
        rise: 20 + i * 3, drift: i % 2 ? -5 : 5, dur: 5.4, delay: T(-i * 1.8), at: 0.25 + i * 0.25,
      }));
    } else if (act === 'firs') {
      fir(mid, x + 13, top, { h: 40, half: 13, tiers: 5 }, seed + x, { snow: 0.6, green: FIR_NEAR });
      if (r() < 0.5) present(front, x + 4, top, 7, 6, pick(r, WRAPS));
    } else {
      light.push(hut(mid, r, x + 4, top, act, huts++));
      if (act === 'cocoa') smoke(late, x + 14, top - 14, { rise: 15, drift: 4, n: 2, dur: 4.2, cols: ['#E3E8F0', '#D3DCE8'] });
      const left = r() < 0.5;
      person(left ? STAND : WAVE, x + (left ? -1 : 35), { flip: r() < 0.5 });
      if (r() < 0.6) {
        const [g, , l] = pick(r, WRAPS);
        mover('hop', CARRY, x + (left ? 33 : 0), T(3 + r() * 2), { holding: { g, l } });
      }
    }
  }

  // ---- snow over the square, and the little railway along the front of it
  for (let x = 0; x < w; x++) for (let y = G; y < SQUARE_H; y++) {
    if (ICE.includes(mid.get(x, y) ?? '')) continue;
    mid.set(x, y, y === G ? SNOW[0] : y === G + 1 ? SNOW[1] : r() < 0.13 ? SNOW[0] : r() < 0.2 ? '#B9CBE4' : '#D3E0F0');
  }
  for (let x = 0; x < w; x++) mid.set(x, SQUARE_H - 1, x % 5 < 3 ? WOOD[2] : null).set(x, SQUARE_H - 2, '#8A98B5');
  for (let i = 0; i < w / 8; i++) mid.set(2 + Math.floor(r() * (w - 4)), top, SNOW[0]);
  for (const layer of [back, mid, front]) layer.outline(line);
  for (const [layer, rows] of [[mid, SQUARE_H], [front, top + 2]] as const) { // no line under whoever stands in the snow
    for (let y = 0; y < rows; y++) for (let x = 0; x < w; x++) back.set(x, y, layer.get(x, y));
  }
  for (const group of light) parts.push(...lamps(group, r, T(2.4 + r() * 1.2)));
  const ladder = cx - 12;
  parts.push(...lamps(treeLamps.filter(([x, y]) => Math.abs(x - ladder) > 5 || y < top - CLIMB - 9), r, 3, 3)); // none in front of the ladder
  parts.push(...decorator(back, ladder, top + 1));

  // ---- what comes through now and then: the train in front of everybody, Santa across the sky
  /** `rest` is where it stands when nothing moves; `start` how far into its round it is when the scene appears. */
  const crossing = (px: Px, y: number, { speed, rise, start, rest }: Record<'speed' | 'rise' | 'start' | 'rest', number>): Part => {
    const x = clampI(w * rest - px.w / 2, 2, Math.max(2, w - px.w - 2));
    const dur = Math.round((w + px.w) / speed / 0.7); // on its way for seven tenths of its round
    return { type: 'cross', px, x, y, from: -x - px.w - 2, to: w - x + 2, rise, dur, delay: T(-dur * start) };
  };
  const loco = train(r, w < 200 ? 1 : 3);
  sky.push(crossing(sleigh(w < 200 ? 2 : 4), -58, { speed: 24, rise: 12, start: 0.16, rest: 0.24 }));
  late.push(crossing(loco, SQUARE_H - loco.h, { speed: 17, rise: 0, start: 0.3, rest: 0.7 }));
  const box = boxOf(w, SQUARE_H, cx - GREAT.half - 1, top - GREAT.h - 9, cx + GREAT.half + 1, top + 1);
  return { px: back, landmark: cx, box, parts: [...sky, ...parts, ...late] };
}

/* ------------------------------------------------------- the village far off */
const COTTAGES = [
  ['....c........', '....cc.......', '...ssssss....', '..ssssssssS..', '.ssssssssssS.', 'sssssssssssSS', '.wwwwwwwwwwv.', '.wllwwddwllv.', '.wllwwddwllv.', '.wwwwwddwwwv.'],
  ['.........c...', '.....ss..c...', '....sssS.c...', '...sssssSc...', '..ssssssssS..', '.sswwwwwwsSS.', 'sswwwllwwwsSS', '..wwwllwwwv..', '..wwwwwwwwv..', '..wllwddwwv..', '..wllwddwwv..'],
  ['.....c.....', '..sssc.....', '.sssssssS..', 'ssssssssSS.', '.wwwwwwwv..', '.wlwddwlv..', '.wlwddwlv..'],
];
const CHURCH = [
  '.........y..........', '........yYy.........', '.........y..........', '........bB..........', '........bB..........', '.......bbB..........',
  '.......bbBB.........', '......sbbBB.........', '......bbbBB.........', '.....sbbbBBB........', '.....bbbbBBB........', '....ssbbbBBBB.......',
  '....sssssssSS.......', '.....wwwwwvv........', '.....wwllwvv........', '.....wwllwvv........', '.....wwllwvv........', '.....wwwwwvv........',
  '....sssssssSS.......', '.....wwwwwvv........', '.....wllwwvv...s....', '.....wllwwvv..sss...', '.....wwwwwvv.sssss..', '.....wwwwwvvssssssS.',
  '.....wwwwwvsssssssSS', '.....wwwwwvvwwwwwwv.', '.....wwwwwvvwlwlwlv.', '.....wwwwwvvwlwlwlv.', '.....wwddwvvwlwlwlv.', '.....wwddwvvwwwwwwv.',
  '.....wwddwvvwwwwwwv.',
];
const FAR_PAL = { s: SNOW[0], S: '#D3DEEF', l: '#FFCF5E', d: '#C79C78' }, CHIMNEY = '#C9A79C';
const CHURCH_PAL = { ...FAR_PAL, Y: '#FBE3A0', y: '#EFC65A', b: '#A9BBD8', B: '#93A7CA', w: '#FAF1E2', v: '#E4D5BE' };
/** A cottage's walls, lit and in shade. */
const PLASTER = [['#F9E7D2', '#EBD3BA'], ['#F5D6CB', '#E8C1B5'], ['#F6EAC6', '#E9D8A8'], ['#E3E9F5', '#CDD7EA']];
const FAR_STAR = ['..a..', '..a..', 'aabaa', '..a..', '..a..'];
type Stretch = [from: number, to: number];

interface FarFirOptions { gap: [number, number]; size: [number, number]; open: Stretch[]; cols: [lit: string, shade: string, dust: string] }
/** Small firs along a hill, none in the stretches that are `open`. */
function farFirs(px: Px, tops: number[], r: Dice, { gap, size, open, cols: [lit, shade, dust] }: FarFirOptions): void {
  for (let x = Math.floor(r() * gap[1]); x < px.w; x += gap[0] + Math.floor(r() * (gap[1] - gap[0] + 1))) {
    if (open.some(([a, b]) => x > a && x < b)) continue;
    const h = size[0] + Math.floor(r() * (size[1] - size[0] + 1)), base = px.h - tops[x] + 1;
    for (let y = 0; y < h; y++) {
      const t = y % 5, hw = Math.min(Math.round((y / h) * h * 0.3), 1 + Math.floor(y / 5) + Math.floor(t * 0.7));
      for (let X = -hw; X <= hw; X++) px.set(x + X, base - h + y, X < 0 && t < 2 ? dust : X > hw * 0.3 ? shade : lit);
    }
    px.set(x, base, '#C7B4A4');
  }
}

function christmasBack(w: number, seed: number): Px {
  const r = rng(seed * 11 + 5), px = new Px(w, BACKDROP_H);
  // the moon and the church share the sky between them
  const east = r() < 0.5, moonX = Math.round(w * (east ? 0.72 + r() * 0.12 : 0.14 + r() * 0.12)), moonY = 40;
  const church = Math.round(w * (east ? 0.24 + r() * 0.16 : 0.58 + r() * 0.16));
  for (let i = 0; i < Math.max(4, w / 34); i++) {
    const x = 3 + Math.floor(r() * (w - 6)), y = 6 + Math.floor(r() * 74);
    if (Math.hypot(x - moonX, y - moonY) < 26) continue;
    if (r() < 0.45) px.sprite(FAR_STAR, { a: '#F6E2A6', b: '#EFC65A' }, x - 2, y - 2);
    else px.set(x, y, '#EFC65A');
  }
  px.disc(moonX, moonY, 21, '#FFF3CD59').disc(moonX, moonY, 18, '#FFEFBE8c');
  px.disc(moonX, moonY, 15, (x, y) => (Math.hypot(x - moonX + 4, y - moonY + 4) < 13 ? '#FFF1C4' : '#FBE3A0'));
  for (const [dx, dy, rad] of [[-5, -4, 3], [4, 3, 2.4], [-2, 7, 1.8], [6, -6, 1.6]]) px.disc(moonX + dx, moonY + dy, rad, '#FBE3A0');
  const clouds = Math.max(2, Math.round(w / 190));
  for (let i = 0; i < clouds; i++) cloud(px, Math.round(((i + 0.2 + r() * 0.6) / clouds) * w), 62 + Math.round(r() * 26), 34 + r() * 26, ['#F4F7FC', '#E9EFF8', '#D7E1F0'], r);

  const far = hillLine(w, r, { base: 108, amp: 15, wave: 84, rough: 1 });
  fillBelow(px, far, (x, y, d) => (d === 0 ? '#C4D4EA' : d < 3 ? '#F7FAFE' : (x * 7 + y * 13) % 23 === 0 ? '#DBE6F3' : '#EAF1F9'));
  const clearings = Array.from({ length: Math.ceil(w / 120) }, (_, i): Stretch => { const a = (i + r() * 0.6) * 120; return [a, a + 26 + r() * 30]; });
  farFirs(px, far, r, { gap: [5, 11], size: [9, 17], open: clearings, cols: ['#BAD5CF', '#A8C7C3', '#DDEBE8'] });

  const near = hillLine(w, r, { base: 88, amp: 8, wave: 60 }).map((up, x) => up + Math.round(9 * Math.exp(-(((x - church) / 34) ** 2)))); // the church stands on a rise
  fillBelow(px, near, (x, y, d) => (d === 0 ? '#B5C8E3' : d < 4 ? SNOW[0] : (x * 5 + y * 11) % 19 === 0 ? '#D5E1F0' : '#E6EEF8'));
  const homes: { x: number; foot: number; px: Px }[] = [];
  for (let x = 4 + Math.floor(r() * 14); x < w - 14; x += 15 + Math.floor(r() * 16)) { // cottages, closer together near the church
    if (x + 13 > church - 14 && x < church + 16) continue;
    if (Math.abs(x - church) > 90 && r() < 0.5) continue;
    const rows = pick(r, COTTAGES), [wall, shade] = pick(r, PLASTER), home = one(rows, { ...FAR_PAL, c: CHIMNEY, w: wall, v: shade });
    homes.push({ x, foot: BACKDROP_H - near[x + (home.w >> 1)] + 2, px: home });
  }
  const built: Stretch[] = [[church - 14, church + 16], ...homes.map((h): Stretch => [h.x - 3, h.x + h.px.w + 2])];
  farFirs(px, near, r, { gap: [7, 15], size: [12, 21], open: built, cols: ['#9CC4B4', '#86B2A4', '#D6EADF'] });
  px.sprite(CHURCH, CHURCH_PAL, church - 9, BACKDROP_H - near[church] + 3 - CHURCH.length);
  for (const { x, foot, px: home } of homes) {
    const y0 = foot - home.h + 1, flue = home.d.lastIndexOf(CHIMNEY, home.w - 1);
    if (r() < 0.6) for (let i = 0; i < 9; i++) px.set(x + flue + Math.round(Math.sin(i * 0.8) * 1.2 + i * 0.3), y0 - 1 - i, i < 5 ? '#C9D5E6' : '#DDE5F0'); // smoke
    for (let y = 0; y < home.h; y++) for (let X = 0; X < home.w; X++) px.set(x + X, y0 + y, home.get(X, y));
  }
  for (const { x, foot, px: home } of homes) for (let i = 2; i < home.w - 3; i++) if ((i * 3) % 5 < 3) px.set(x + i, foot + 1, '#FBE9B4'); // window light on the snow
  mist(px, { from: 86, to: 34, seed });
  return px;
}

/* --------------------------------------------------- particles and creature */
const particles: ParticleSet = {
  speed: [26, 44],
  items: [
    [34, SNOWFLAKES[0], 'fall'],
    [20, SNOWFLAKES[1], 'fall'],
    [10, SNOWFLAKES[2], 'fall'],
    [14, () => one(FAR_STAR, { a: '#F0CE74', b: '#E3A92F' }), 'twinkle'],
    [9, (r) => { const [a, b] = pick(r, BULBS); return one(['.a.', 'aab', '.b.'], { a, b }); }, 'twinkle'],
    [7, () => one(['gg..gg', 'GgggGg', '.grrg.', '..rr..'], { g: FIR[3], G: FIR[2], r: RED[2] }), 'fall'], // holly
    [6, () => one(['.rw.', 'w..r', 'r..w', '...r', '...w', '...r'], { r: RED[2], w: '#F7C9C6' }), 'fall'], // a candy cane
  ],
};
const GINGERBREAD = [
  '....ggggg....', '..ggggggggG..', '..ggkgggkgG..', '..ggkgggkgG..', '..gpigggipG..', '..gggiiiggG..', '...ggggggG...',
  '.iggrrgrrGgi.', 'gigggrrrgGgig', 'ggG.ggggG.GgG', '....ggyggG...', '...gggyggG...', '..iiigggiiiG.', '..gggG.gggG..',
];
const GINGERBREAD_PAL = { g: '#D08E4F', G: '#AD6B32', k: '#3A2418', p: CHEEK, i: '#FFF3DD', r: RED[2], y: GOLD[2] };
const critter: Critter = {
  px: new Px(15, 16).sprite(GINGERBREAD, GINGERBREAD_PAL, 1, 1).outline('#6E3F1D'), // baked: one brown line, the icing's too
  faces: 1,
};

export const art: SkinArt = { stripH: SQUARE_H, strip: christmasStrip, backdrop: christmasBack, particles, critter };
