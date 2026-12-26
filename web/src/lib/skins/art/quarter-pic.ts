// A quarter as a small picture, for the gallery's album: a whole scene of its season, put together from pieces of the
// skins and a little different every year. A function of the quarter alone, so everybody sees the same one. Only the
// gallery has a use for it, and it brings all four seasons along: load it with import(), never from the planner.
import { fence, pumpkin, MUSHROOM, MUSH_PAL } from './autumn';
import {
  MAPLE, SAKURA, bole, contour, crown, fillBelow, flipped, grassBlades, heightFn, hillLine, lay, mountains, one, soft, terrain, vegOf,
} from './kit';
import { Px, rng } from './px';
import { BUNNY, BUNNY_PAL, BUSH, DAISY, TULIP, TULIP_COLS } from './spring';
import { BOAT, BOAT_PAL, CRAB, CRAB_PAL, palm, sandcastle, umbrella } from './summer';
import type { Part } from './types';
import { SNOW, SNOWMAN, SNOWMAN_PAL, VEG_WINTER, cabin, pineInto } from './winter';

const W = 56, H = 40; // art px
/** In the order of the year: where a term stands in it is part of its pictures' seed. */
const TERMS = ['WI', 'SP', 'S1', 'S2', 'FA'];

const EARTH = ['#7A5238', '#9A6B4A', '#B58560'];
const LOOK = {
  winter: { sky: '#DCE8F6', top: SNOW, body: ['#B4C9E6', '#C9D9EE', '#DDE7F5'] },
  spring: { sky: '#E4F1F6', top: ['#9BD873', '#63B552', '#3E8A45'], body: EARTH },
  summer: { sky: '#CDEAF6', top: ['#FBE9B7', '#F2D896', '#E3C27A'], body: ['#D4B26C', '#E8CC8A', '#F5E2AC'] },
  autumn: { sky: '#F8EFDF', top: ['#E2CF62', '#BFA94C', '#8E7C3A'], body: EARTH },
};
const SAND = new Set([...LOOK.summer.top, ...LOOK.summer.body]);
/** The umbrella and its towel in other colours: what stands on this beach is too much alike to tell two years by. */
const LEMON: Record<string, string> = { '#E8504A': '#F2A93B', '#F58A7A': '#FFD34E', '#5BB7D8': '#F0876B', '#7FD0E8': '#F9B48E', '#E9F6FB': '#FFF3E4' };
const SUN = ['..aaa..', '.aabbb.', 'aabbbbb', 'aabbbbb', 'aabbbbb', '.aabbb.', '..aaa..'];

const GREENERY = new Set([...vegOf(SAKURA, MAPLE), ...BUSH]);
const FUR = new Set(Object.values(BUNNY_PAL));
const isPale = (c: string) => FUR.has(c) || [1, 3, 5].every((i) => parseInt(c.slice(i, i + 2), 16) > 196);
/** The line around a piece. White things (snow, a rabbit, a sail) get a quiet grey-blue: the skins' own is too bright here. */
const lined = (living: ReadonlySet<string>) => (c: string) => (isPale(c) ? '#93A6C8' : living.has(c) ? soft(c) : contour(c));

/** What leans in the wind of a skin, standing straight. What falls from it is left out. */
const settle = (px: Px, parts: Part[]) => { for (const p of parts) if (p.type === 'sway') lay(px, p.px, p.x, p.y); };

/** The picture of a quarter by its code ('FA26'), W × H art px and nowhere see-through. */
export function quarterPic(code: string): Px {
  const term = code.slice(0, 2), year = Number(code.slice(2));
  const season = term === 'WI' ? 'winter' : term === 'SP' ? 'spring' : term === 'FA' ? 'autumn' : 'summer';
  const { sky, top, body } = LOOK[season];
  // As in the skins, the order of the rolls is the picture: one more or fewer changes all that comes after it.
  const r = rng(year * 7919 + 13 + TERMS.indexOf(term) * 104729);
  const back = new Px(W, H).rect(0, 0, W, H, sky), px = new Px(W, H), parts: Part[] = [];
  const mirrored = r() < 0.5; // which side the tree stands on changes from year to year
  const hf = heightFn([[0, 6 + Math.floor(r() * 2)], [W / 2, 6], [W, 6 + Math.floor(r() * 2)]], 1);
  const gy = (x: number) => H - hf(Math.max(0, Math.min(W - 1, Math.round(x)))) - 1;
  const ground = () => terrain(px, hf, { top, body, seed: year + 9, topDepth: 2 });
  const treeX = Math.round(W * (0.64 + r() * 0.08));
  const odd = year % 2 === 1;

  if (season === 'winter') {
    mountains(back, r, { n: 2, minH: 17, maxH: 26, floor: 8, roll: 3, lit: '#C9D9EE', shade: '#BACCE6', cap: '#F4F8FD', capShade: '#E3ECF8', capDepth: 7, jag: 1 });
    if (odd) {
      const x = Math.round(W * 0.34 + r() * 6);
      pineInto(px, x - 8, gy(x - 8), { tiers: 4, tierH: 6, baseHalf: 6, trunkH: 2, shrink: 1.4 });
      cabin(px, x, gy(x + 14));
    } else {
      pineInto(px, treeX, gy(treeX), { tiers: 4, tierH: 8, baseHalf: 8, trunkH: 3, shrink: 1.6 });
      pineInto(px, treeX + 12, gy(treeX + 12), { tiers: 3, tierH: 6, baseHalf: 5, trunkH: 2, shrink: 1.4 });
      px.sprite(SNOWMAN, SNOWMAN_PAL, 10 + Math.floor(r() * 6), gy(15) - 13);
    }
    ground();
    px.outline(lined(VEG_WINTER));
    for (let i = 0; i < 9; i++) back.set(Math.floor(r() * W), Math.floor(r() * (H - 10)), '#FFFFFF');
  } else if (season === 'summer') {
    const sea = H - 13, sunX = Math.round(9 + r() * 5);
    back.sprite(SUN, { a: '#FFC53A', b: '#FFE07A' }, sunX - 3, 7);
    back.rect(0, sea, W, 7, '#8FD3EC');
    for (let x = 0; x < W; x += 7) back.hline(x + Math.floor(r() * 3), sea + 2 + (x % 3), 3, '#C6ECF8');
    const crab = () => px.sprite(CRAB, CRAB_PAL, 10 + Math.floor(r() * 8), gy(16) - 6);
    if (term === 'S2') {
      if (!odd) lay(back, one(BOAT, BOAT_PAL), 8 + Math.floor(r() * 8), sea - 6);
      umbrella(px, treeX - 6, gy(treeX));
      if (odd) {
        px.d = px.d.map((c) => (c && LEMON[c]) ?? c);
        crab();
      }
    } else {
      if (odd) sandcastle(px, 5, gy(16));
      else crab();
      const palmX = odd ? W - 9 : treeX;
      palm(px, parts, r, palmX, gy(palmX), 1, 21);
    }
    ground();
    const line = lined(new Set());
    px.outline((c) => (SAND.has(c) ? '#B48B4E' : line(c)));
    settle(px, parts);
  } else {
    const spring = season === 'spring', kit = spring ? SAKURA : MAPLE;
    fillBelow(back, hillLine(W, r, { base: 13, amp: 4, wave: 30 }), spring ? '#CFE8C6' : '#F3DCB4');
    fillBelow(back, hillLine(W, r, { base: 9, amp: 3, wave: 22 }), spring ? '#BBDDB0' : '#ECC993');
    const size = 0.5 + r() * 0.03;
    bole(px, treeX, gy(treeX), size, year + 3, kit);
    if (spring) {
      ground();
      grassBlades(px, hf, ['#9BD873', '#63B552'], year + 8, { density: 0.3, to: W });
      const rabbit = year % 3 === 0;
      for (const [i, from] of [6, 13, 20, 27].entries()) {
        const x = from + Math.floor(r() * 4), [a, A] = TULIP_COLS[(year + i) % 4];
        if (rabbit && i < 2) continue; // it sits there
        if (r() < 0.55) px.sprite(TULIP, { a, A, g: '#3E8A45' }, x - 1, gy(x) - 6);
        else px.sprite(DAISY, { w: '#FFFFFF', y: '#F6C945', g: '#3E8A45' }, x - 1, gy(x) - 4);
      }
      if (rabbit) px.sprite(BUNNY, BUNNY_PAL, 5 + Math.floor(r() * 4), gy(9) - 8);
    } else {
      if (odd) fence(px, 1, 16, gy);
      const x = odd ? 24 : 9;
      pumpkin(px, x, gy(x), 5, 4);
      pumpkin(px, x + 10, gy(x + 10), 4, 3);
      if (!odd) px.sprite(MUSHROOM, MUSH_PAL, treeX + 9, gy(treeX + 9) - 6);
      ground();
      grassBlades(px, hf, ['#E2CF62', '#BFA94C'], year + 14, { density: 0.25, to: W });
    }
    px.outline(lined(GREENERY));
    crown(parts, treeX, gy(treeX), size, year + 7, gy, kit);
    settle(px, parts);
  }

  lay(back, px, 0, 0);
  return mirrored ? flipped(back) : back;
}
