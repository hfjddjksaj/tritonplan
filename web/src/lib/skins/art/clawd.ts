// Clawd, the crab of Claude Code: one in every skin, on the ground strip. In a season it is about its own business there
// (`clawd`); on a holiday it has taken over somebody's job, which that skin's own file writes down (`script`).
// It is the mark as it is known, one flat colour with two tall eyes, two stubs of arms and four thin legs, brought down
// to the size of the animals here.
import { lay, pick, shuffled, type HeightFn } from './kit';
import { Px, rng, type Dice } from './px';
import type { Beat, Part } from './types';

const CLAY = '#D77757', EYE = '#141414', LID = '#9C4A32';
/** Every drawing of it is this large. Its feet are on the last row, the middle of its body is column MID. */
export const CELL = { w: 25, h: 21 }, MID = 10;
const HALF = 4; // the body is nine wide

/* --------------------------------------------------------------- drawings */
type Arm = 'down' | 'up' | 'out' | 'fore' | 'over';
/** Each arm as px from the body: [columns out, rows up from the row the arms are on]; the hand comes last. */
const ARMS: Record<Arm, [out: number, up: number][]> = {
  down: [[1, 0], [2, 0]],
  up: [[1, 0], [1, 1], [2, 1], [2, 2], [2, 3], [2, 4]],
  out: [[1, 0], [1, 1], [2, 1], [2, 2], [3, 2], [3, 3], [4, 3], [4, 4]],
  fore: [[1, 0], [2, 0], [3, 0], [4, 0]], // held out in front of it
  over: [[1, 0], [2, 1], [2, 2], [2, 3], [2, 4], [1, 5], [0, 5], [-1, 5]], // over its own head
};
/** Something to hold up: the picture, and the pixel of it that is in the hand. */
interface Item { px: Px; grip: [x: number, y: number] }
/** legs: 'a' and 'b' are the two halves of a step, 'air' is off the ground. over: what is over its head. */
export interface Pose { look?: -1 | 0 | 1; shut?: boolean; legs?: 'a' | 'b' | 'folded' | 'air'; left?: Arm; right?: Arm; over?: string[]; item?: Item }

export function pose({ look = 0, shut, legs, left = 'down', right = 'down', over, item }: Pose): Px {
  const p = new Px(CELL.w, CELL.h), foot = CELL.h - 1, top = legs === 'folded' ? foot - 4 : foot - 6, x0 = MID - HALF, arms = top + 3;
  if (item) { // behind the hand that holds it
    const [out, up] = ARMS[right].at(-1)!;
    lay(p, item.px, MID + HALF + out - item.grip[0], arms - up - item.grip[1]);
  }
  if (over) p.sprite(over, { a: CLAY, k: EYE }, MID - 2, top - 7);
  p.rect(x0, top, HALF * 2 + 1, 5, CLAY);
  if (legs !== 'folded') [0, 2, 6, 8].forEach((x, i) => {
    const lifted = legs === 'air' || (legs === 'a' && i % 2 === 0) || (legs === 'b' && i % 2 === 1);
    p.vline(x0 + x, foot - 1, lifted ? 1 : 2, CLAY);
    if (legs === 'air') p.set(x0 + x + (i < 2 ? -1 : 1), foot, CLAY); // kicking out
  });
  for (const [side, arm] of [[-1, left], [1, right]] as const) for (const [out, up] of ARMS[arm]) p.set(MID + side * (HALF + out), arms - up, CLAY);
  for (const x of [1, 7]) {
    if (shut) p.set(x0 + x, top + 2, LID);
    else p.vline(x0 + x + look, top + 1, 2, EYE);
  }
  // a pale edge keeps it apart from whoever stands behind it; none around its feet, which are on the ground
  const bare = [...p.d];
  p.outline('#FFFFFFd9');
  for (let i = CELL.w * (CELL.h - 2); i < p.d.length; i++) p.d[i] = bare[i];
  return p;
}

/** Something to hold, typed like any sprite, with a line around it if `line` is given; `grip` is where the hand is. */
export function held(rows: string[], pal: Record<string, string>, grip: [x: number, y: number], line?: string): Item {
  const px = new Px(rows[0].length + 2, rows.length + 2).sprite(rows, pal, 1, 1);
  return { px: line ? px.outline(line) : px, grip: [grip[0] + 1, grip[1] + 1] };
}
/** What it has to show for itself when it is at large, by the time of year. */
export const ITEMS = {
  snowball: held(['.ww.', 'wwwb', 'wwbb', '.bb.'], { w: '#FBFDFF', b: '#C6D6EC' }, [1, 4], '#8FA8CE'),
  tulip: held(['r.r.r', 'rRrRr', 'rRRRr', '.rrr.', '..g..', 'g.g..', '.gg..', '..g..'], { r: '#D9433F', R: '#F58A7A', g: '#3E8A45' }, [2, 8]),
  cone: held(['..pp..', '.pPpp.', 'pPpppq', 'ppppqq', 'tTtTtT', '.tTtT.', '..Tt..'], { p: '#F7A8BE', P: '#FFF1F6', q: '#E986A3', t: '#D9A867', T: '#B07F46' }, [2, 7]),
  leaf: held(['...a...', '.a.a.a.', '.aaaaa.', 'aababaa', '.aabaa.', '..aba..', '...s...'], { a: '#E5702F', b: '#B8441F', s: '#8E3423' }, [3, 7]),
  packet: held(['rrrrr', 'rrrrr', 'RRyRR', 'ryyyr', 'rryrr', 'rrrrr', 'rrrrr'], { r: '#DB3B32', R: '#A92A26', y: '#F8CF4A' }, [2, 7]),
};

/** Over its head: something has happened. */
export const BANG = ['..k..', '..k..', '..k..', '.....', '..k..'];
/** The little star that turns there while Claude thinks. */
const STARS = [['.....', '.....', '..a..', '.....', '.....'], ['.....', '..a..', '.aaa.', '..a..', '.....'], ['a.a.a', '.aaa.', 'aaaaa', '.aaa.', 'a.a.a']];

/* ---------------------------------------------------------------- a round */
/**
 * What it does, written down beat by beat in the poses it takes for it, as one piece of the strip. What a pose cannot
 * say is painted on it: hand over the drawing, `pose({ … })` with the rest on top.
 */
export function script<N extends string>(poses: Record<N, Pose | Px>) {
  const names = Object.keys(poses) as N[], beats: Beat[] = [];
  let at = 0;
  return {
    /** For `ms` it is in pose `n`, the middle of its feet at (x, y). */
    put(n: N, ms: number, x: number, y: number): void {
      beats.push([Math.round(at), x - MID, y - CELL.h + 1, names.indexOf(n)]);
      at += ms;
    },
    /** How far into the round it is by now, in ms. */
    now: () => Math.round(at),
    part(): Part {
      const px = new Px(CELL.w * names.length, CELL.h), [[, x, y]] = beats;
      names.forEach((n, i) => {
        const drawn: Pose | Px = poses[n];
        lay(px, drawn instanceof Px ? drawn : pose(drawn), i * CELL.w, 0);
      });
      return { type: 'act', px, cell: CELL.w, x, y, dur: Math.round(at) / 1000, beats };
    },
  };
}

/* --------------------------------------------------------------- at large */
const STEP_MS = 110; // one art px on foot; its legs change every second one
const between = (r: Dice, a: number, b: number) => a + r() * (b - a);

/** One round of it at large: a wave, then everything it knows, each in another of these places, and back to the first. */
function stroll(r: Dice, places: number[], gy: HeightFn, item: Item): Part {
  const s = script({
    still: {}, blink: { shut: true }, left: { look: -1 }, right: { look: 1 },
    left0: { look: -1, legs: 'a' }, left1: { look: -1, legs: 'b' }, right0: { look: 1, legs: 'a' }, right1: { look: 1, legs: 'b' },
    up: { right: 'up' }, out: { right: 'out' }, cheer: { left: 'out', right: 'out' }, crouch: { legs: 'folded' }, nap: { legs: 'folded', shut: true },
    show: { right: 'up', item }, showOut: { right: 'out', item },
    star0: { over: STARS[0] }, star1: { over: STARS[1] }, star2: { over: STARS[2] },
  });
  const home = pick(r, places);
  let x = home;
  const put = (n: Parameters<typeof s.put>[0], ms: number, lift = 0) => s.put(n, ms, x, gy(x) + 1 - lift);
  const does = {
    wave() { put('up', 150); for (let i = 0; i < 4; i++) { put('out', 190); put('up', 190); } },
    show() { put('up', 140); put('show', 700); for (let i = 0; i < 3; i++) { put('showOut', 320); put('show', 320); } put('show', 700); put('up', 140); },
    hop() { for (let i = 0; i < 2; i++) { put('crouch', 130); put('cheer', 90, 2); put('cheer', 150, 4); put('cheer', 90, 2); put('crouch', 110); } },
    look() { put('left', 900); put('still', 180); put('right', 900); },
    think() { for (let i = 0; i < 4; i++) { put('star0', 200); put('star1', 200); put('star2', 320); put('star1', 200); } },
    nap() { put('crouch', 600); put('nap', between(r, 4200, 6000)); put('crouch', 350); },
  };
  const act = (what: keyof typeof does) => {
    put('still', 450);
    does[what]();
    const ms = between(r, 900, 1900), open = ms * between(r, 0.4, 0.7); // stands about for a moment, and blinks
    put('still', open); put('blink', 130); put('still', ms - open);
  };
  const walk = (goal: number) => {
    const dir = Math.sign(goal - x), way = dir < 0 ? 'left' : 'right';
    put(way, 260); // looks where it is going first
    for (let i = 0; x !== goal; i++) { x += dir; put(`${way}${(i >> 1) % 2 as 0 | 1}`, STEP_MS); }
  };

  put('still', 600);
  act('wave'); // says hello before it goes anywhere
  for (const what of shuffled(r, ['wave', 'show', 'hop', 'look', 'think', 'nap', 'show'] as const)) {
    const off = (goal: number) => Math.abs(goal - x);
    const goals = [places.filter((g) => off(g) >= 16 && off(g) <= 64), places.filter((g) => off(g) >= 16), places.filter((g) => off(g) > 0)].find((l) => l.length);
    if (goals) walk(pick(r, goals));
    act(what);
  }
  if (x !== home) walk(home);
  return s.part();
}

/** How much of the picture is behind it when it has a hand up, for every x it could stand at. */
function crowdOf(px: Px, parts: Part[], gy: HeightFn): (x: number) => number {
  const stays = new Set<Part['type']>(['sway', 'hop', 'bob', 'pace', 'frame']), all = new Px(px.w, px.h);
  lay(all, px, 0, 0);
  for (const p of parts) if (stays.has(p.type)) lay(all, p.px, p.x, p.y);
  const cols = Array.from({ length: px.w }, (_, x) => { let n = 0; for (let y = gy(x) - 15; y < gy(x) - 1; y++) if (all.get(x, y)) n++; return n; });
  return (x) => { let n = 0; for (let X = x - 6; X <= x + 10; X++) n += cols[X] ?? 14; return n; };
}

/**
 * Clawd at large on a strip whose still picture is `px`: a stretch of the ground from `from` to `to` is its own, another one
 * for every seed. It passes in front of whatever is there, and stops where the least of it would be behind its hand.
 */
export function clawd(px: Px, parts: Part[], seed: number, { gy, item, from = 0, to = px.w }: { gy: HeightFn; item: Item; from?: number; to?: number }): void {
  const r = rng(seed * 13 + 101); // dice of its own: nothing else in the scene moves for it
  const a = from + HALF + 5, b = to - HALF - 8, reach = Math.min(b - a, Math.round(between(r, 90, 150)));
  const crowd = crowdOf(px, parts, gy);
  /** Of every 24 px of a stretch, the places with the least behind them. */
  const stops = (x0: number) => Array.from({ length: Math.ceil(reach / 24) }, (_, i) => {
    const xs = Array.from({ length: Math.min(24, reach - i * 24) }, (_, k) => x0 + i * 24 + k), least = Math.min(...xs.map(crowd));
    return { least, xs: xs.filter((x) => crowd(x) <= least + 6) };
  });
  const cost = (x0: number) => stops(x0).reduce((n, s) => n + s.least, 0);
  const x0 = Array.from({ length: 6 }, () => Math.round(between(r, a, b - reach))).sort((p, q) => cost(p) - cost(q))[0];
  const zones = stops(x0), xs = (list: typeof zones) => list.flatMap((z) => z.xs), quiet = xs(zones.filter((z) => z.least < 60));
  // the quiet places alone, if they leave it somewhere to walk to
  parts.push(stroll(r, quiet.length && quiet.at(-1)! - quiet[0] >= 48 ? quiet : xs(zones), gy, item));
}
