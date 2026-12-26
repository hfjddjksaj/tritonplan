// Children's Day, the first of June: the world as a box of wooden toys. The hills are bricks, the trees are balls on
// sticks, the clouds are cut out and hang on strings, the ground is a foam mat. In the middle a play set: a swing, a tower,
// a slide and a seesaw, one leading to the next, which is how Clawd finds out. Round about: a train on a figure of eight, a
// skipping rope, a puppet booth, a white bear as large as a house, and grown-ups in chairs that are too small for them.
import { BACKDROP_H } from '../look';
import { Px, rng, type Dice } from './px';
import { T, boxOf, clampI, cut, flipped, lay, mist, one, pick, shuffled, spread } from './kit';
import { BANG, CELL, MID, held, pose, script, type Pose } from './clawd';
import { KID_FEET, KID_WAIST, edge, kid, person, who, type KidLook, type Outfit, type Who } from './folk';
import { act, inOrder } from './stage';
import type { Beat, Critter, Part, ParticleSet, SkinArt, Strip } from './types';

const PLAY_H = 100;
const G = PLAY_H - 12, top = G - 1; // the first row of the mat, and the row that feet stand on

/* Three paints, five shades each: the edge, the shade, the face, the light, the pale. */
const RED = ['#A8332C', '#CE4238', '#EA5A4C', '#F58B7E', '#FCD9D2'];
const SUN = ['#C9A61A', '#E8C426', '#F9DC3E', '#FDEC82', '#FFF8CF'];
const SKY = ['#2C6EAE', '#3F8DCF', '#5FADE8', '#9BD0F5', '#D8ECFB'];
const PAPER = ['#8FA9C4', '#D3E0EC', '#F2F6FA', '#FFFFFF', '#FFFFFF'];
const BEECH = ['#B08E62', '#D3B386', '#EAD2AA', '#F6E8CC'];
const INK = '#2B3440', WHITE = '#FFFFFF', ROPE = '#5C7C9E', PINK = '#F2A08E';
const PAINTS = [RED, SUN, SKY];

/** The line around things here: a deeper shade of the thing's own colour, never black. */
function line(c: string): string {
  if (c.length > 7) return '';
  if (RED.includes(c)) return '#A8332C';
  if (SUN.includes(c)) return '#C39F18';
  if (SKY.includes(c)) return '#2C6EAE';
  if (PAPER.includes(c)) return '#8FA9C4';
  if (BEECH.includes(c)) return '#A17F54';
  if (c === ROPE) return '';
  return edge(c);
}

/* ------------------------------------------------------------------- bricks */
/** A brick with its left upper corner at (x, y): light from the upper left. */
function brick(px: Px, x: number, y: number, w: number, h: number, c: string[]): void {
  px.rect(x, y, w, h, c[2]).hline(x, y, w, c[3]).vline(x + w - 1, y + 1, h - 1, c[1]).hline(x + 1, y + h - 1, w - 1, c[1]);
}
/** A brick with a round bite out of the bottom. */
function arch(px: Px, x: number, y: number, w: number, h: number, c: string[]): void {
  const m = x + (w - 1) / 2, rad = w / 2 - 3;
  for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) if ((x + i - m) ** 2 + (j - h + 0.5) ** 2 > rad * rad) px.set(x + i, y + j, j === 0
    ? c[3]
    : i === w - 1 ? c[1] : (x + i - m) ** 2 + (j - h + 0.5) ** 2 < (rad + 1.1) ** 2 ? c[1] : c[2]);
}
/** A roof brick: `w` wide at the foot, whose row is y. */
function gable(px: Px, x: number, y: number, w: number, h: number, c: string[]): void {
  for (let j = 0; j < h; j++) {
    const half = ((j + 1) / h) * (w / 2), a = Math.ceil(x + w / 2 - half), b = Math.floor(x + w / 2 + half) - 1;
    for (let i = a; i <= b; i++) px.set(i, y - h + 1 + j, i === a ? c[3] : i === b || j === h - 1 ? c[1] : c[2]);
  }
}
function ball(px: Px, cx: number, cy: number, rad: number, c: string[]): void {
  rad = Math.floor(rad) + 0.45;
  px.disc(cx + 0.5, cy + 0.5, rad, (x, y) => ((x - cx + rad * 0.35) ** 2 + (y - cy + rad * 0.4) ** 2 > (rad * 1.12) ** 2 ? c[1] : c[2]));
  if (rad > 2) {
    const k = Math.round(rad * 0.45);
    px.set(cx - k, cy - k, c[4]).set(cx - k + 1, cy - k, c[4]).set(cx - k, cy - k + 1, c[4]);
    if (rad > 5) px.set(cx - k - 1, cy - k + 1, c[4]).set(cx - k - 1, cy - k + 2, c[4]).set(cx - k, cy - k + 2, c[3]).set(cx - k + 2, cy - k, c[3]);
  }
}
/** What is carved into a brick. */
const MARKS = [
  ['..a..', 'aaaaa', '.aaa.', '.a.a.'], ['.a.a.', 'aaaaa', '.aaa.', '..a..'], ['.aa..', 'aa...', 'aa...', '.aaa.'], ['.aaa.', 'aaaaa', 'aaaaa', '.aaa.'], ['..a..', '.aaa.', 'aaaaa', '.aaa.'], ['a..a.', 'aaaaa', 'a.aaa', '...a.'],
];
const mark = (px: Px, x: number, y: number, n: number, c: string): void => { px.sprite(MARKS[n % MARKS.length], { a: c }, x, y); };
/** Drawings that follow each other round and round. */
function loop(parts: Part[], list: Px[], x: number, y: number, dur: number): void {
  list.forEach((px, of) => parts.push({ type: 'frame', px, x, y, of, n: list.length, dur }));
}

/* ------------------------------------------------------------------- people */
const CLOTHES: Outfit[] = [
  [RED[2], RED[1], WHITE, SKY[1], SKY[0]], [SUN[2], SUN[1], RED[2], SKY[1], SKY[0]], [SKY[2], SKY[1], WHITE, RED[1], RED[0]], [WHITE, PAPER[1], RED[2], SKY[1], SKY[0]],
  [SKY[3], SKY[2], RED[2], SUN[1], SUN[0]], [RED[3], RED[2], SUN[2], '#7F96B0', '#6A8099'], [SUN[3], SUN[2], SKY[1], RED[1], RED[0]], [WHITE, PAPER[1], SKY[2], RED[1], RED[0]],
];
const dressed = (r: Dice, more?: Partial<Who>): Who => who(r, pick(r, CLOTHES), { b: '#4C5A6C', ...more });
/** A hat goes with something else than the coat. */
const hatted = (r: Dice): Who => { const [a, b] = shuffled(r, PAINTS); return dressed(r, { h: a[2], H: a[1], a: b[2] }); };
/** A child with bare arms: a sleeve is one px long in June. */
const child = (pal: Who, look: KidLook): Px => kid(pal, {
  line, ...look,
  extra: (p) => {
    for (let y = 0; y < p.h; y++) for (let x = 0; x < p.w; x++) if ((x < 3 || (x > 9 && x < 13)) && (p.get(x, y) === pal.j || p.get(x, y) === pal.J)) p.set(x, y, pal.s);
    look.extra?.(p);
  },
});
const KID_TOPS = ['bare', 'buns', 'tuft', 'cap', 'tails', 'tails'] as const;
/** What is on a child's head. Two light brown buns would be a bear's ears. */
const topOf = (r: Dice, pal: Who): KidLook['head'] => { const h = pick(r, KID_TOPS); return h === 'buns' && !['#2F2B33', '#4A3428', '#4A3A40', '#3B3540'].includes(pal.e) ? 'tails' : h; };
/** The same child in several poses. */
function poses(r: Dice, looks: Partial<KidLook>[], more: Partial<Pick<KidLook, 'head' | 'body'>> = {}): Px[] {
  const pal = hatted(r), head = topOf(r, pal), body = pick(r, ['tee', 'dress', 'tee'] as const);
  return looks.map((l) => child(pal, { head, body, ...more, ...l }));
}
const someKid = (r: Dice, look: Partial<KidLook> = {}): Px => poses(r, [look])[0];
/** The upper `rows` of somebody who stands behind something. */
const above = (p: Px, rows: number): Px => { const o = new Px(p.w, rows); lay(o, p, 0, 0); return o; };
const PLACE = { y: top - KID_FEET }; // a child on the mat

/* -------------------------------------------------- the play set and its round */
/* Measured from the ring the swing hangs from (0) and up from the mat. */
const ARM = 26, HANG = 36, SEAT = 29; // ring to the middle of the crab, height of the ring, ring to the seat
const TOWER = { x: 17, w: 17, floor: 24, eave: 45 };
const CHUTE = { x0: 33, x1: 49, foot: 5 };
const BEAM = { x: 61, half: 11, up: 6, tip: 4 }; // the seesaw: where it turns and how far each end goes up and down
const LEFT = 31, RIGHT = 76;
const chuteH = (x: number): number => CHUTE.foot + (TOWER.floor - CHUTE.foot) * Math.max(0, 1 - Math.max(0, x - CHUTE.x0) / (CHUTE.x1 - CHUTE.x0 - 1)) ** 1.45;

function playset(back: Px, px: Px, parts: Part[], r: Dice, cx: number): void {
  const at = (x: number) => cx + x, up = (h: number) => G - h;
  // bricks behind the swing: a step up to it, and higher ones
  brick(back, at(-31), up(7), 10, 7, SKY.map((_, i) => ['#7FB6E0', '#A9D2F0', '#C6E2F7', '#E2F1FC', WHITE][i])); brick(back, at(-21), up(7), 11, 7, ['', '#F3DE7E', '#FCEFA8', '#FFF8D4', '']);
  brick(back, at(-28), up(14), 13, 7, ['', '#F2B9AF', '#F9D3CC', '#FDEAE6', '']); mark(back, at(-24), up(12), 1, WHITE);
  gable(back, at(-28), up(15), 13, 6, ['', '#A9D2F0', '#C6E2F7', '#E2F1FC', '']);
  brick(back, at(12), up(9), 6, 9, ['', '#A9D2F0', '#C6E2F7', '#E2F1FC', '']);
  // the soft mat under it
  px.rect(at(-13), up(3), 28, 3, SKY[2]).hline(at(-13), up(3), 28, SKY[3]).hline(at(-13), up(1), 28, SKY[1]);

  // the tower: two posts of bricks, a white wall between, a floor, a roof
  const { x: tx, w: tw, floor, eave } = TOWER;
  for (let h = 1; h <= eave; h++) for (let i = 3; i < tw - 3; i++) back.set(at(tx + i), up(h), h > floor
    ? ((h - floor) % 7 === 0 || (i + (Math.floor((h - floor) / 7) % 2) * 4) % 8 === 7 ? PAPER[1] : PAPER[2])
    : PAPER[2]);
  {
    const m = at(tx) + (tw - 1) / 2;
    for (let h = 1; h <= 15; h++) for (let i = 3; i < tw - 3; i++) {
      const dx = at(tx + i) - m, dy = Math.max(0, h - 10);
      if (dx * dx + dy * dy < 21) back.set(at(tx + i), up(h), dx * dx + dy * dy > 13 ? SKY[3] : SKY[4]);
    }
  } // the way in
  for (const [i, x] of [tx, tx + tw - 3].entries()) for (let k = 0; k < 6; k++) {
    const h0 = Math.round((k * eave) / 6), h1 = Math.round(((k + 1) * eave) / 6);
    brick(back, at(x), up(h1), 3, h1 - h0, PAINTS[(k + i) % 3]);
  }
  brick(back, at(tx - 2), up(floor), tw + 3, 3, RED);
  brick(back, at(tx - 1), up(eave + 2), tw + 2, 3, SUN);
  gable(back, at(tx - 3), up(eave + 3), tw + 6, 12, RED); mark(back, at(tx + 6), up(eave + 8), 1, WHITE); ball(back, at(tx + 8), up(eave + 17), 2.6, SKY);

  // the slide, one long bend
  for (let x = CHUTE.x0; x <= CHUTE.x1; x++) {
    const h = Math.round(chuteH(x)), next = Math.round(chuteH(x + 1));
    px.vline(at(x), up(h), Math.max(3, h - next + 3), SUN[2]).vline(at(x), up(h), Math.max(1, h - next), SUN[3]).set(at(x), up(h) + Math.max(3, h - next + 3) - 1, SUN[1]);
  }
  for (const [x, c] of [[CHUTE.x0 + 6, SKY], [CHUTE.x1 - 2, RED]] as const) {
    const h = Math.round(chuteH(x)) - 4;
    if (h > 0) px.rect(at(x), up(h), 2, h, c[2]).vline(at(x) + 1, up(h), h, c[1]);
  }

  // the frame the swing hangs on
  for (const s of [-1, 1]) for (let i = 0; i <= HANG; i++) {
    const x = at(s * (1 + Math.round((i / HANG) * 13)));
    px.set(x, up(HANG - i), SKY[2]).set(x + s, up(HANG - i), s < 0 ? SKY[3] : SKY[1]);
  }
  for (const s of [-1, 1]) brick(px, at(s * 15) - 2, up(3), 5, 3, RED);
  brick(px, at(-6), up(27), 13, 2, SKY);
  ball(px, cx, up(HANG + 2), 3.6, SUN);

  // pale bricks behind the seesaw, the stand it turns on
  brick(back, at(51), up(8), 12, 8, ['', '#F2B9AF', '#F9D3CC', '#FDEAE6', '']); brick(back, at(63), up(8), 12, 8, ['', '#A9D2F0', '#C6E2F7', '#E2F1FC', '']); mark(back, at(66), up(6), 0, WHITE);
  gable(px, at(BEAM.x - 5), top, 11, 6, SKY);
  // a line of pennants from the ball up to the tower
  const flags = new Px(16, 14);
  for (let x = 0; x < 14; x++) {
    const y = Math.round(9 - (x / 13) * 9 + 2.4 * Math.sin((x / 13) * Math.PI));
    flags.set(x, y, ROPE);
    const k = x % 4, c = [RED, SUN, SKY, RED][x >> 2];
    if (k < 3) flags.vline(x, y + 1, k === 1 ? 3 : 1, c[2]);
  }
  parts.push({ type: 'sway', ...cut(flags, at(2), up(47), line)!, amp: 1, dur: T(2.2 + r() * 0.8) });
}

const CONE = ['.ss.', 'sWsS', 'ssSS', 'tTtT', '.Tt.'], CONE_PAL = { s: SKY[3], S: SKY[2], W: WHITE, t: '#F6DDA0', T: '#DDB870' };
const cone = held(['..ss..', '.sWss.', 'sWsssS', 'ssssSS', 'tTtTtT', '.tTtT.', '..Tt..'], CONE_PAL, [2, 7], '#B08E62');
/** The crab tipped over by `deg` (to the right side of its body up), its middle where it always is. */
function tipped(deg: number, { kick = false, arms = 'hold', shut = false }: { kick?: boolean; arms?: 'hold' | 'out'; shut?: boolean } = {}): Px {
  const CLAY = '#D77757', p = new Px(CELL.w, CELL.h), cy = CELL.h - 5, a = (deg * Math.PI) / 180;
  const v = [Math.cos(a), -Math.sin(a)], w = [Math.sin(a), Math.cos(a)]; // to its left hand's side; down through its feet
  const put = (x: number, y: number, c: string) => p.set(MID + v[0] * x + w[0] * y, cy + v[1] * x + w[1] * y, c);
  for (let y = 0; y < p.h; y++) for (let x = 0; x < p.w; x++) {
    const dx = x - MID, dy = y - cy;
    if (Math.abs(dx * v[0] + dy * v[1]) <= 4.5 && Math.abs(dx * w[0] + dy * w[1]) <= 2.5) p.set(x, y, CLAY);
  }
  for (const s of [-1, 1]) {
    for (const x of [2, 4]) for (let y = 3; y <= 4; y += 0.5) put(s * (x + (kick ? (y - 2.5) * 0.7 : 0)), y, CLAY);
    if (arms === 'hold') for (let t = 0; t <= 1; t += 0.12) put(s * (5 + Math.min(1, t * 1.6)), 1 - t * 4, CLAY); else for (let t = 0; t <= 1; t += 0.12) put(s * (5 + t * 3), 1 - t * 4, CLAY);
    if (shut) put(s * 3, 0, '#9C4A32'); else { put(s * 3, 0, '#141414'); put(s * 3, -1, '#141414'); }
  }
  p.outline('#FFFFFFd9');
  for (let x = 0; x < p.w; x++) { const i = p.w * (p.h - 1) + x; if (p.d[i] === '#FFFFFFd9') p.d[i] = null; }
  return p;
}
/** With an ice cream upside down on its head. */
const capped = (look: Pose): Px => {
  const p = pose(look), y = CELL.h - (look.legs === 'folded' ? 5 : 7);
  return p.sprite(['....o....', '...oto...', '...tTt...', '..otTto..', '..tTtTt..', '.ssssssS.', 'ssWssssSS'], { ...CONE_PAL, o: '#B08E62' }, MID - 4, y - 6)
    .set(MID - 4, y + 1, SKY[3]).set(MID + 1, y + 1, SKY[3]).set(MID + 1, y + 2, SKY[2]).set(MID + 4, y + 1, SKY[2]);
};

const DEG = 4, FIRST_DEG = -52, LAST_DEG = 80, TILTS = [-64, -48, -32, -16, 0, 16, 32, 48, 64, 78];
/** The seat on its ropes at every angle it hangs at; the ring is at (29, 2) of each drawing. */
function swingSheet(): Px[] {
  return Array.from({ length: (LAST_DEG - FIRST_DEG) / DEG + 1 }, (_, i) => {
    const p = new Px(62, 40), a = ((FIRST_DEG + i * DEG) * Math.PI) / 180, v = [Math.cos(a), -Math.sin(a)], w = [Math.sin(a), Math.cos(a)];
    const at = (x: number, y: number): [number, number] => [29 + v[0] * x + w[0] * y, 2 + v[1] * x + w[1] * y];
    for (const s of [-1, 1]) p.line(...at(0, 0), ...at(s * 7, SEAT), ROPE);
    for (let x = -7; x <= 7; x += 0.5) { p.set(...at(x, SEAT), RED[2]); p.set(...at(x, SEAT + 1), RED[1]); }
    return p;
  });
}
const angle = (deg: number): number => clampI((deg - FIRST_DEG) / DEG, 0, (LAST_DEG - FIRST_DEG) / DEG);

/**
 * The round. A girl gives Clawd a push, and another, and a big one; it goes nearly over the top and off, lands in the tower,
 * goes down the slide and onto the end of the seesaw, which sends the boy on the other end into the air, and his ice cream
 * higher still. Boy down, crab up; ice cream down, on its head. It gives back what is left, tries the slide the wrong way
 * up, walks round, and somebody is on the swing. It waits its turn.
 */
function playtime(r: Dice, cx: number): { parts: Part[]; dur: number } {
  const tilts = Object.fromEntries(TILTS.flatMap((d) => [[`in${d}`, tipped(d)], [`out${d}`, tipped(d, { kick: true })]])) as Record<string, Px>;
  const s = script<string>({
    sit: tipped(0), sitShut: tipped(0, { shut: true }), ...tilts,
    still: {}, blink: { shut: true }, left: { look: -1 }, right: { look: 1 }, low: { legs: 'folded' }, cheer: { left: 'out', right: 'out' }, air: { left: 'out', right: 'out', legs: 'air' }, gasp: { left: 'up', right: 'up', legs: 'air', over: BANG },
    pedal0: { left: 'out', right: 'up', legs: 'a' }, pedal1: { left: 'up', right: 'out', legs: 'b' },
    l0: { look: -1, legs: 'a' }, l1: { look: -1, legs: 'b' }, r0: { look: 1, legs: 'a' }, r1: { look: 1, legs: 'b' },
    whee: tipped(-48, { arms: 'out' }), whee2: tipped(-32, { arms: 'out' }), whee3: tipped(-16, { arms: 'out' }), whee1: tipped(-64, { arms: 'out' }), climb0: tipped(-32), climb1: tipped(-32, { kick: true }), slip: tipped(-32, { arms: 'out', shut: true }),
    hat: capped({}), hatShut: capped({ shut: true }), hatLow: capped({ legs: 'folded', shut: true }), hatLeft: capped({ look: -1 }), hatRight: capped({ look: 1 }), hatUp: capped({ left: 'up', right: 'up' }),
    show: { look: 1, right: 'up', item: cone }, c0: { look: 1, right: 'up', item: cone, legs: 'a' }, c1: { look: 1, right: 'up', item: cone, legs: 'b' }, give: { look: 1, right: 'fore' },
    bang: { look: -1, over: BANG }, sigh: { look: -1, legs: 'folded' }, reach: { left: 'up', right: 'up' }, wave: { right: 'out' },
  });
  const seat: Beat[] = [], girl: Beat[] = [], boy: Beat[] = [], plank: Beat[] = [], treat: Beat[] = [];
  const Y = (h: number) => G - Math.round(h);

  /* who else is there */
  const she = who(r, [SUN[2], SUN[1], RED[2], SUN[1], SUN[0]], { a: RED[2], b: RED[1] }), he = who(r, [SKY[2], SKY[1], WHITE, RED[1], RED[0]], { h: RED[2], H: RED[1], b: '#4C5A6C' });
  const G1 = {
    wait: { face: 'smile' }, push0: { left: 'fore', right: 'fore' }, push1: { left: 'up', right: 'up', face: 'up' }, up: { face: 'up' },
    joy: { left: 'high', right: 'high', face: 'laugh' }, oh: { left: 'hold', right: 'hold', face: 'up' }, tip: { left: 'out', right: 'out' },
    ride: { left: 'high', right: 'high', face: 'laugh' }, bow: { left: 'out', right: 'out', face: 'smile' },
  } satisfies Record<string, Partial<KidLook>>;
  const B1 = {
    lick: { left: 'hold', right: 'hold', over: (p: Px) => p.sprite(CONE, CONE_PAL, 5, 7) },
    hold: { left: 'hold', right: 'hold', over: (p: Px) => p.sprite(CONE, CONE_PAL, 5, 9) }, fly: { left: 'high', right: 'high', face: 'up' },
    look: { face: 'up' }, laugh: { left: 'out', right: 'out', face: 'laugh' }, laugh1: { left: 'up', right: 'up', face: 'laugh' },
    reach: { left: 'fore', right: 'hold' },
  } satisfies Record<string, Partial<KidLook>>;
  const gName = Object.keys(G1) as (keyof typeof G1)[], bName = Object.keys(B1) as (keyof typeof B1)[];
  const girls = gName.map((n) => child(she, { head: 'tails', body: 'dress', ...(G1[n] as Partial<KidLook>) })),
    boys = bName.map((n) => child(he, { head: 'cap', body: 'tee', ...(B1[n] as Partial<KidLook>) }));
  const girlAt = (n: keyof typeof G1, x: number, h = 0, t = s.now()) => girl.push([t, cx + Math.round(x) - KID_WAIST, top - KID_FEET - Math.round(h), gName.indexOf(n)]);
  let boyH = 0;
  const boyAt = (n: keyof typeof B1, h = boyH, t = s.now()) => { boyH = h; boy.push([t, cx + 69 - KID_WAIST, top - KID_FEET - Math.round(h), bName.indexOf(n)]); };
  const PLANKS = [-1, -0.5, 0, 0.5, 1], plankAt = (n: number, t = s.now()) => plank.push([t, cx + BEAM.x - BEAM.half - 1, G - 14, n]); // 0: the near end is down, 4: the far end is
  const seatAt = (deg: number, t: number) => { const n = angle(deg); if (seat.at(-1)?.[3] !== n) seat.push([Math.round(t), cx - 29, Y(HANG) - 2, n]); };

  /* moving about: a step whenever it has gone a whole pixel */
  let X = 0, H = HANG - ARM - 4, name = 'sit', since = 0;
  const flush = () => { const t = clock; if (t > since) { s.put(name, t - since, cx + X, Y(H)); since = t; } };
  let clock = 0;
  const to = (n: string, x: number, h: number) => { x = Math.round(x); h = Math.round(h); if (n !== name || x !== X || h !== H) { flush(); name = n; X = x; H = h; } };
  const wait = (n: string, ms: number) => { to(n, X, H); clock += ms; flush(); };
  /** Half a swing, from one end to the other. `then` hears the angle at every moment. */
  const swing = (from: number, goal: number, ms: number, on?: (deg: number, t: number) => void) => {
    for (let t = 0; t < ms; t += 4) {
      const deg = from + (goal - from) * (0.5 - 0.5 * Math.cos((t / ms) * Math.PI)), a = (deg * Math.PI) / 180;
      const tilt = TILTS.reduce((b, d) => (Math.abs(d - deg) < Math.abs(b - deg) ? d : b), 0), amp = Math.max(Math.abs(from), Math.abs(goal));
      to(amp < 14 ? 'sit' : `${goal > from === deg > 0 ? 'out' : 'in'}${tilt}`, Math.sin(a) * ARM, HANG - Math.cos(a) * ARM - 4);
      seatAt(deg, clock); on?.(deg, clock); clock += 4;
    }
    flush();
  };
  /** A flight from here to (x, h), `rise` over the straight line. */
  const fly = (n: string | ((k: number) => string), x: number, h: number, rise: number, ms: number) => {
    const x0 = X, h0 = H;
    for (let t = 0; t < ms; t += 5) { const k = t / ms; to(typeof n === 'string' ? n : n(k), x0 + (x - x0) * k, h0 + (h - h0) * k + 4 * rise * k * (1 - k)); clock += 5; }
    to(name, x, h);
  };
  const walk = (goal: number, ms: number, level: (x: number) => number = () => H, [a, b] = goal < X ? ['l0', 'l1'] : ['r0', 'r1']) => {
    const d = Math.sign(goal - X);
    for (let i = 0; X !== goal; i++) { to((i >> 1) % 2 ? b : a, X + d, level(X + d)); clock += ms; }
    flush();
  };

  /* 1. higher, and higher */
  boyAt('hold', 1, 0); plankAt(4, 0); treat.push([0, cx + 66, top - 20, 0]);
  girlAt('wait', -17); seatAt(0, 0); wait('sit', 300); wait('sitShut', 130); wait('sit', 250);
  girlAt('push0', -16); swing(0, -8, 420);
  const ENDS = [-8, 20, -26, 36, -40, 52, -50];
  for (let i = 0; i + 1 < ENDS.length; i++) {
    const right = ENDS[i + 1] > ENDS[i], x = [-17, -22, -25][i >> 1];
    if (right) {
      girlAt('push1', x);
      girlAt('up', x, 0, clock + 380);
      if (i === 2) boyAt('lick', 1, clock);
      if (i === 4) boyAt('look', 1, clock);
    } else girlAt('push0', [-22, -25, -25][i >> 1], 0, clock + 300);
    swing(ENDS[i], ENDS[i + 1], [640, 700, 740, 780, 820, 860][i]);
  }
  girlAt('joy', -25, 2); girlAt('joy', -25, 4, clock + 90); girlAt('joy', -25, 2, clock + 220); girlAt('joy', -25, 0, clock + 300); // with all her might
  boyAt('hold', 1);
  swing(-50, 78, 860);
  /* 2. and off */
  const off = clock;
  fly((k) => (k < 0.3 ? 'out78' : k < 0.5 ? 'out48' : k < 0.75 ? 'out16' : 'air'), 28, 32, 1, 240);
  for (let i = 0; i < 4; i++) wait(i % 2 ? 'pedal1' : 'pedal0', 90);
  wait('gasp', 420);
  fly('air', 29, TOWER.floor, 0, 190);
  wait('low', 240); wait('blink', 160); wait('left', 420); wait('cheer', 700); wait('still', 200); wait('right', 500);
  // the empty swing settles down
  {
    let t = off, from = 78;
    for (const goal of [-42, 34, -26, 18, -10, 0]) {
      const ms = 640;
      for (let q = 0; q < ms; q += 16) seatAt(from + (goal - from) * (0.5 - 0.5 * Math.cos((q / ms) * Math.PI)), t + q);
      t += ms;
      from = goal;
    }
  }
  girlAt('oh', -25, 0, off + 200); girlAt('joy', -25, 0, off + 1250);
  /* 3. down the slide */
  wait('low', 130); walk(32, 60, () => TOWER.floor);
  for (let t = 0, x = 32, v = 6; x < CHUTE.x1; t += 5) {
    x = Math.min(CHUTE.x1, x + (v * 5) / 1000);
    v += 0.55;
    const slope = chuteH(x) - chuteH(x + 1), lean = Math.sin(Math.atan(slope)) * 3;
    to(slope > 1.45 ? 'whee1' : slope > 0.85 ? 'whee' : slope > 0.4 ? 'whee2' : 'whee3', x + lean * 0.6, chuteH(x) + 1);
    clock += 5;
  }
  fly('air', 54, 10, 3, 230);
  /* 4. onto the seesaw: up goes the boy, and what he is holding */
  const hit = clock;
  fly('low', 54, 3, 0, 60); plankAt(2, hit); plankAt(0, hit + 50);
  for (let q = 0; q <= 760; q += 30) { const k = q / 760; boyAt(q < 380 ? 'fly' : 'look', 9 + 4 * 13 * k * (1 - k), hit + 20 + q); }
  const toss = 1580, spin = (k: number) => 1 + (Math.floor(k * 14) % 4);
  for (let q = 0; q < toss; q += 28) {
    const k = q / toss;
    treat.push([Math.round(hit + 20 + q), cx + Math.round(65 - 15 * k), G - 22 - Math.round(4 * 42 * k * (1 - k)), k > 0.9 ? 3 : spin(k)]);
  }
  treat.push([hit + 20 + toss, cx + 50, G - 20, 0]);
  wait('low', 180); wait('blink', 130); wait('still', 160); wait('cheer', 260);
  const down = hit + 800; if (clock < down) wait('cheer', down - clock); // look at me
  boyAt('look', 1, down); plankAt(2, down - 20); plankAt(4, down + 40);
  fly('air', 54, 11, 1, 190); to('low', 54, 9); wait('low', 110); wait('still', 160); wait('right', 180);
  if (clock < hit + 20 + toss) wait('right', hit + 20 + toss - clock);
  boyAt('laugh'); wait('hatLow', 170); wait('hatShut', 420); wait('hat', 480); wait('hatShut', 130); wait('hat', 300); wait('hatLeft', 340); wait('hatRight', 420);
  for (let i = 1; i < 7; i++) boyAt(i % 2 ? 'laugh1' : 'laugh', 1 + (i % 2), hit + 20 + toss + i * 210);
  /* 5. here you are */
  wait('hatUp', 240); wait('show', 420); boyAt('laugh', 1);
  const onPlank = (x: number) => BEAM.up - ((x - BEAM.x) / BEAM.half) * BEAM.tip;
  walk(57, 130, onPlank, ['c0', 'c1']); wait('show', 200); boyAt('reach', 1); wait('show', 160); boyAt('hold', 1); wait('give', 260); wait('right', 420); boyAt('lick', 1); wait('wave', 160); wait('cheer', 220); wait('wave', 160); wait('right', 240); boyAt('hold', 1);
  /* 6. back up the slide */
  walk(53, 85, onPlank); wait('low', 110);
  fly('air', 47, Math.round(chuteH(47)) + 1, 2, 230); wait('left', 240);
  for (let i = 0; i < 26; i++) { const x = 47 - Math.min(7, i * 0.42); to(i % 2 ? 'climb0' : 'climb1', x, chuteH(x) + 1.6); clock += 55; } // running on the spot
  wait('bang', 260);
  for (let q = 0; q < 330; q += 10) { const k = q / 330, xx = 40 + 7 * k * k; to('slip', xx, chuteH(xx) + 1.4); clock += 10; }
  wait('low', 260); wait('blink', 200); wait('still', 160);
  fly('cheer', 43, 4, 1, 170); fly('cheer', 42, 0, 0, 90); wait('low', 120);
  /* 7. meanwhile */
  const sneak = off + 5200; for (let i = 0; i <= 10; i++) girlAt('tip', -25 + i * 2.5, i % 2, sneak + i * 150);
  let ride = sneak + 1800;
  { const go = [0, -14, 24, -26, 26, -26, 26, -26, 26, -26, 26, -26, 26, -20], ms = 700; let from = 0;
    girlAt('ride', 0, HANG - SEAT, ride - 200);
    walk(23, 74);
    const seen = clock; // it has come round the tower
    for (let i = 1; ; i++) { const goal = go[Math.min(i, go.length - 2 + (i % 2))] ?? 0, end = ride >= seen + 2300 && from < 0;
      const target = end ? 0 : i % 2 ? -Math.abs(goal || 26) : Math.abs(goal || 26), len = end ? 500 : ms;
      for (let q = 0; q < len; q += 40) {
        const deg = from + (target - from) * (0.5 - 0.5 * Math.cos((q / len) * Math.PI)), a = (deg * Math.PI) / 180;
        seatAt(deg, ride + q);
        girlAt('ride', Math.sin(a) * SEAT, HANG - Math.cos(a) * SEAT + 0.4, ride + q);
      }
      ride += len; from = target; if (end) break; }
    wait('bang', 620); wait('left', 300);
    for (let i = 0; i < 6; i++) wait(i % 2 ? 'l0' : 'left', 130); // tapping its foot
    wait('sigh', 520); wait('left', 200); for (let i = 0; i < 4; i++) wait(i % 2 ? 'l0' : 'left', 130);
    if (clock < ride + 100) wait('left', ride + 100 - clock);
  }
  for (let i = 0; i <= 7; i++) girlAt(i < 7 ? 'tip' : 'bow', -i * 2.43, [6, 5, 2, 0, 1, 0, 1, 0][i], ride + i * 95);
  seatAt(3, ride + 60); seatAt(-3, ride + 240); seatAt(0, ride + 420);
  wait('still', 160); wait('cheer', 320);
  const ledge = (x: number) => (x <= 14 ? 3 : 0);
  walk(16, 70); fly('low', 13, 3, 1, 130); walk(7, 70, ledge); wait('low', 120); fly('reach', 0, 6, 3, 260); wait('reach', 200); wait('sitShut', 200);
  girlAt('wait', -17, 0, Math.max(clock, ride + 700)); wait('sit', 380);

  const once = (list: Beat[]) => inOrder(list).filter((b, i, l) => !i || b.slice(1).join() !== l[i - 1].slice(1).join());
  const crab = s.part(), dur = crab.dur;
  const planks = PLANKS.map((k) => {
    const p = new Px(BEAM.half * 2 + 4, 14);
    for (let i = -BEAM.half; i <= BEAM.half; i++) {
      const y = 14 - BEAM.up + Math.round((i / BEAM.half) * BEAM.tip * k);
      p.set(BEAM.half + 1 + i, y, i % 11 === 0 && i ? SUN[2] : RED[3]).set(BEAM.half + 1 + i, y + 1, RED[2]);
    }
    return p.outline(line);
  });
  const cones = [
    new Px(8, 8),
    ...[0, 1, 2, 3].map((n) => {
      const p = new Px(8, 8), o = new Px(6, 6).sprite(CONE, CONE_PAL, 1, 0);
      for (let y = 0; y < 6; y++) for (let x = 0; x < 6; x++) { let [a, b] = [x, y]; for (let k = 0; k < n; k++) [a, b] = [5 - b, a]; p.set(a + 1, b + 1, o.get(x, y)); }
      return p.outline(line);
    }),
  ];
  return { dur, parts: [
    act(planks, once(plank), dur), act(boys, once(boy), dur), act(swingSheet(), once(seat), dur), act(girls, once(girl), dur), act(cones, once(treat), dur), crab,
  ] };
}

/* ------------------------------------------------------------ the playground */
interface Spot { back: Px; mid: Px; flat: Px; front: Px; parts: Part[]; r: Dice; dur: number }
/** A grown-up. */
const adult = (r: Dice, look: Partial<Parameters<typeof person>[1]> = {}): Px => person(dressed(r), { head: pick(r, ['bare', 'bun', 'bare', 'cap'] as const), body: 'shirt', line, ...look });
const CROWN = ['y.y.y', 'yyyyy', 'ryyyr'], CROWN_PAL = { y: SUN[2], r: RED[2] };

/** A wooden train on a figure of eight, laid on the mat, and somebody who cannot take their eyes off it. */
function train({ mid, flat, parts, r, dur }: Spot, x0: number): void {
  const cx = x0 + 28, cy = G + 5, at = (t: number): [number, number] => [cx + 24 * Math.sin(t), cy + 3.4 * Math.sin(2 * t)];
  const way: [number, number][] = [];
  for (let i = 0, d = 0, [px0, py0] = at(0); i < 4000; i++) {
    const [x, y] = at((i / 4000) * Math.PI * 2);
    d += Math.hypot(x - px0, y - py0);
    [px0, py0] = [x, y];
    if (d >= way.length) way.push([x, y]);
  }
  for (const [i, [x, y]] of way.entries()) if (i % 3 === 0) flat.vline(Math.round(x), Math.round(y) - 1, 3, BEECH[1]);
  for (const [x, y] of way) flat.set(x, y, BEECH[3]).set(x, y + 1, BEECH[1]);
  const ENGINE = ['.b...yy', '.b...yy', 'rrrrryw', 'rrrrryw', 'rrrrrrr', '.o...o.'], CAR = ['.xxx.', '.xxx.', 'ccccc', 'ccccc', '.o.o.'];
  const pal = { r: RED[2], b: SKY[1], y: SUN[2], w: SKY[4], o: '#4C5A6C' };
  const cars = [[SUN, SKY], [SKY, RED], [RED, SUN]].slice(0, 2 + Math.floor(r() * 2)), rounds = 2 * (r() < 0.5 ? 1 : -1), off = r();
  const right = (rows: string[], p: Record<string, string>) => { const o = new Px(9, 8).sprite(rows, p, 1, 7 - rows.length).outline(line); return [o, flipped(o)]; };
  const n = way.length, steps = Math.round((Math.abs(rounds) * n) / 2);
  [...cars.map(([c, x]) => right(CAR, { c: c[2], x: x[2], o: pal.o })), right(ENGINE, { ...pal, w: SKY[4] })].forEach((list, k, all) => {
    const lag = (all.length - 1 - k) * 8 * Math.sign(rounds), beats: Beat[] = [];
    let last = '';
    for (let q = 0; q < steps; q++) {
      const s = ((((off + (rounds * q) / steps) * n - lag) % n) + n) % n, [x, y] = way[Math.floor(s)], [x2] = way[(Math.floor(s) + 2) % n],
        b: Beat = [(q / steps) * dur * 1000, Math.round(x) - 4, Math.round(y) - 6, (x2 >= x) === (rounds > 0) ? 1 : 0], key = b.slice(1).join();
      if (key !== last) beats.push(b);
      last = key;
    }
    parts.push(act(list, inOrder(beats), dur));
  });
  arch(mid, x0 + 1, top - 10, 15, 11, pick(r, [SKY, RED])); gable(mid, x0 + 1, top - 11, 15, 6, SUN);
  parts.push({ type: 'hop', px: someKid(r, { left: 'hold', right: 'hold', face: 'smile' }), x: x0 + 26, ...PLACE, dur: 7, delay: T(-r() * 7) });
}

/** One brick on the next, with a child on somebody's shoulders for the last ones. Then it all comes down. */
function stack({ parts, r, dur }: Spot, x0: number): void {
  const three = shuffled(r, PAINTS), paints = [0, 1, 2, 0, 1, 2].map((i) => three[i]), W = [13, 11, 12, 9, 10, 8], shifts = W.map(() => Math.round(r() * 2 - 1));
  const pile = (n: number, lean = 0, roof = false) => {
    const p = new Px(36, 46);
    for (let i = 0; i < n; i++) brick(p, 12 - (W[i] >> 1) + shifts[i] + Math.round(lean * i * i * 0.09), 40 - i * 5, W[i], 5, paints[i]);
    if (roof) gable(p, 12 - 4 + shifts[4] + Math.round(lean * 2), 19, 9, 6, paints[5]);
    return p.outline(line);
  };
  const fall = (k: number) => {
    const p = new Px(36, 46);
    for (let i = 0; i < 6; i++) {
      const y = Math.min(40, 40 - i * 5 + (k ? 30 : 9) * (i / 5) * (i > 0 ? 1 : 0)), x = 12 - (W[i] >> 1) + Math.round((i * i * (k ? 0.75 : 0.5)));
      brick(p, Math.min(24, i % 2 ? x : k && i ? 13 - x / 2 : x), Math.round(k && i ? 41 - (i % 3 === 0 ? 5 : 0) : y), Math.min(W[i], 9), 4 + (k ? 0 : 1), paints[i]);
    }
    return p.outline(line);
  };
  const sheet = [new Px(36, 46), ...[1, 2, 3, 4, 5].map((n) => pile(n)), pile(5, 0, true), pile(5, 1, true), pile(5, -1, true), fall(0), fall(1)];
  const all = (dur * 1000) / 29, b: Beat[] = [], x = x0 - 1, y = top - 45, hold: Beat[] = [];
  const say = (t: number, n: number, h: number) => { const at = ((t + 13) % 29) * all; b.push([at, x, y, n]); hold.push([at, x0 + 17, top - 31, h]); }; // the round begins with it half built
  say(0, 10, 3); say(1.4, 10, 0); say(2, 1, 0); [2, 3, 4, 5].forEach((n, i) => { say(3.6 + i * 3.4, n - 1, 1); say(5 + i * 3.4, n, 2); say(5.7 + i * 3.4, n, 0); });
  say(17.6, 5, 1); say(19.4, 6, 2); [7, 6, 8, 6, 7, 6, 8].forEach((n, i) => say(21.4 + i * 0.36, n, i < 2 ? 2 : 4)); say(24, 7, 4); say(24.7, 9, 4); say(24.95, 10, 3); say(27, 10, 3);
  const dad = dressed(r), brat = hatted(r), head = pick(r, KID_TOPS), hair = pick(r, ['bare', 'cap'] as const), next = paints[4];
  const both = ([a, d]: [Partial<KidLook>, Partial<Parameters<typeof person>[1]>]) => {
    const p = new Px(17, 33);
    lay(p, person(dad, { head: hair, body: 'shirt', left: 'up', right: 'up', line, ...d }), 1, 15);
    lay(p, above(child(brat, { head, body: 'tee', ...a }), 13), 2, 4);
    return p;
  };
  parts.push(act(sheet, inOrder(b), dur));
  parts.push(act(([
    [{ face: 'smile' }, {}], [{ left: 'fore', extra: (p) => p.rect(0, 5, 3, 4, next[2]) }, {}], [{ left: 'out', right: 'out', face: 'laugh' }, {}],
    [{ left: 'high', right: 'high', face: 'laugh' }, { face: 'laugh' }], [{ left: 'hold', right: 'hold', face: 'up' }, { face: 'up' }],
  ] as [Partial<KidLook>, Partial<Parameters<typeof person>[1]>][]).map(both), inOrder(hold), dur));
}

const HORSE = [
  '..............mm....', '.............mmww...', '.............mwkww..', 'm............mwwwww.', 'mm..........mwwwwww.', '.mm.wwwsssswwwww....', '..mwwwwsssswwwww....', '...wwwwwssswwww.....', '...wwwwwwwwwww......', '...www.....www......', '...ww.......ww......', '..www.......www.....',
];
/** A rocking horse at the gallop. */
function rocker({ parts, r }: Spot, x0: number, flip: boolean): void {
  const [c, sole] = shuffled(r, PAINTS), base = new Px(27, 34), pal = { w: PAPER[2], m: c[2], s: sole[2], k: INK };
  base.sprite(HORSE, pal, 3, 17);
  for (let x = 0; x < 24; x++) { const y = Math.round(31 - ((x - 11.5) / 11.5) ** 2 * 4); base.set(x + 1, y, sole[2]).set(x + 1, y + 1, sole[1]); }
  base.outline(line);
  const ride = child(hatted(r), { head: pick(r, KID_TOPS), body: 'tee', face: 'laugh', left: 'high', right: 'fore' });
  const lean = (k: number) => {
    const o = new Px(27, 34), all = new Px(27, 34);
    lay(all, base, 0, 0);
    lay(all, ride, 6, 10);
    for (let y = 0; y < 34; y++) for (let x = 0; x < 27; x++) { const v = all.get(x, y); if (v) o.set(x, y + Math.round(((x - 13) * k) / 7), v); }
    return flip ? flipped(o) : o;
  };
  loop(parts, [lean(0), lean(0.7), lean(0), lean(-0.7)], x0, top - 31, T(1.2 + r() * 0.3));
}

/** The sand pit: a castle, a spade, a bucket. */
function sand({ back, mid, parts, r }: Spot, x0: number): void {
  const m = x0 + 20 + Math.round(r() * 4 - 2), y = top - 4;
  for (let x = 0; x < 38; x++) { const h = Math.round(3 + 3 * Math.sin((x / 37) * Math.PI)); back.vline(x0 + 2 + x, y - h, h, SUN[3]).set(x0 + 2 + x, y - h, SUN[4]); }
  for (const [x, w, h] of [[-9, 6, 9], [4, 6, 11], [-4, 9, 13]] as const) {
    back.rect(m + x, y - 3 - h, w, h + 2, SUN[3]).vline(m + x + w - 1, y - 3 - h, h + 2, SUN[2]).vline(m + x, y - 3 - h, h, SUN[4]);
    for (let i = 0; i < w; i += 2) back.set(m + x + i, y - 4 - h, SUN[3]);
  }
  back.rect(m - 1, y - 9, 3, 6, SUN[1]).set(m - 1, y - 9, SUN[3]).set(m + 1, y - 9, SUN[3]).set(m - 7, y - 9, SUN[1]).set(m + 7, y - 10, SUN[1]).vline(m, y - 23, 7, BEECH[1]);
  parts.push({ type: 'sway', px: new Px(7, 5).sprite(['rrr..', 'rrrrr', 'rrr..'], { r: RED[2] }, 1, 1).outline(line), x: m, y: y - 24, amp: 1, dur: 1.3 });
  const [a, b, c] = shuffled(r, PAINTS); for (let i = 0; i < 3; i++) brick(mid, x0 + i * 14, y, 14, 5, [a, b, c][i]);
  const spade = (n: number) => (p: Px) => { p.line(1, 6 + n * 3, 1, 10 + n, BEECH[1]).rect(0, 11 + n - n * 2, 3, 2, RED[2]); };
  loop(parts, poses(r, [{ left: 'up', right: 'hold', extra: spade(0), face: 'laugh' }, { left: 'fore', right: 'hold', extra: spade(1) }])
    .map((p) => above(p, 11)), x0 + 1, y - 11, T(0.8 + r() * 0.3));
  const pail = poses(r, [
    { left: 'hold', right: 'up', extra: (p) => p.rect(9, 2, 4, 4, RED[2]).hline(9, 2, 4, RED[3]) },
    { left: 'hold', right: 'fore', extra: (p) => p.rect(9, 8, 4, 3, RED[2]).hline(9, 10, 4, RED[1]) },
  ])
    .map((p) => above(p, 11));
  loop(parts, [pail[0], pail[0], pail[1], pail[1], pail[1]], x0 + 28, y - 11, T(3 + r()));
}

/** A soap bubble. */
function bubble(rad: number): Px {
  const s = rad * 2 + 1, p = new Px(s, s);
  for (let y = 0; y < s; y++) for (let x = 0; x < s; x++) {
    const d = Math.hypot(x - rad, y - rad);
    if (d <= rad + 0.35) p.set(x, y, d > rad - 0.75 ? (x + y < rad * 1.4 ? SKY[4] : x > y ? '#8CC8F2' : '#F3A99F') : '#FFFFFF77');
  }
  if (rad > 1) p.set(rad - 1, rad - 1, WHITE); if (rad > 3) p.set(rad - 2, rad - 1, WHITE).set(rad - 1, rad - 2, WHITE);
  return p;
}
function bubbles({ parts, r }: Spot, x0: number, flip: boolean): void {
  const pal = hatted(r), head = pick(r, KID_TOPS), turn = (p: Px) => (flip ? flipped(p) : p);
  const blow = (n: number) => {
    const p = child(pal, { head, body: 'tee', right: 'fore', left: 'hip', beside: 10, face: n ? 'up' : 'smile' });
    p.line(11, 10, 13, 8, RED[1]);
    p.sprite(['.a.', 'a.a', '.a.'], { a: RED[2] }, 13, 5);
    if (n) lay(p, bubble(n), 15 - (n > 1 ? 0 : 1), 6 - n);
    return turn(p);
  };
  loop(parts, [0, 1, 2, 3, 0].map(blow), x0, PLACE.y, 3.4);
  for (let i = 0; i < 5; i++) {
    const b = bubble([3, 1, 2, 4, 1][i]);
    parts.push({
      type: 'puff', px: b, x: flip ? x0 + 3 : x0 + 15, y: top - 9 - b.h, rise: 34 + Math.floor(r() * 22),
      drift: (flip ? -1 : 1) * -Math.floor(r() * 16 - 3), dur: T(6 + r() * 4), delay: T(-(i * 1.7 + r())), at: 0.15 + i * 0.17,
    });
  }
}

/** Squares on the mat, and somebody hopping there and back. */
function hopscotch({ flat, parts, r, dur }: Spot, x0: number): void {
  const paints = shuffled(r, PAINTS);
  [0, 1, 2, 3, 4].forEach((i) => {
    const x = x0 + 1 + i * 8, two = i % 2;
    for (const [k, y] of (two ? [G + 1, G + 6] : [G + 3]).entries()) flat.rect(x, y, 9, two ? 6 : 6, WHITE).rect(x + 1, y + 1, 7, 4, paints[(i + k) % 3][3]);
  });
  const goes = Math.max(3, Math.round(dur / 6)), one1 = (dur * 1000) / goes, b: Beat[] = [];
  const p = poses(r, [{ face: 'smile' }, { left: 'out', right: 'out', face: 'laugh', extra: (q) => q.rect(3, 13, 3, 1, null) }, { left: 'up', right: 'up', face: 'laugh' }]);
  for (let g = 0; g < goes; g++) for (let k = 0; k < 10; k++) {
    const from = k < 5 ? k : 9 - k, t0 = (g + (k + (k > 4 ? 0.6 : 0)) / 11.2) * one1, len = one1 / 11.2, dir = k === 4 || k === 9 ? 0 : k < 5 ? 1 : -1, y = G + 6 - KID_FEET;
    b.push([t0, x0 - 1 + from * 8, y, 0]); for (let q = 1; q <= 4; q++) b.push([
      t0 + len * (0.35 + q * 0.13), x0 - 1 + from * 8 + Math.round((dir * 8 * q) / 5), y - [3, 5, 5, 3][q - 1], dir ? 1 : 2,
    ]);
  }
  parts.push(act(p, inOrder(b), dur));
}

/** Two to turn the rope and one in the middle. */
function skipping({ parts, r }: Spot, x0: number): void {
  const AMP = [3, 0, -11, -19, -13, -3], d = T(0.86 + r() * 0.16);
  const rope = (a: number) => {
    const p = new Px(28, 26);
    for (let i = 0; i <= 26; i++) {
      const u = i / 26, y = Math.round(20 + a * 4 * u * (1 - u));
      p.set(i, y, ROPE);
      const y2 = Math.round(20 + a * 4 * ((i + 1) / 26) * (1 - (i + 1) / 26));
      if (i < 26) for (let k = Math.min(y, y2) + 1; k < Math.max(y, y2); k++) p.set(i, k, ROPE);
    }
    return p;
  };
  const arms = [0, 0, 1, 1, 1, 0], [a0, a1] = poses(r, [{ right: 'fore' }, { right: 'up', face: 'laugh' }]), [b0, b1] = poses(r, [{ left: 'fore' }, { left: 'up', face: 'laugh' }]);
  loop(parts, arms.map((k) => [a0, a1][k]), x0, PLACE.y, d); loop(parts, arms.map((k) => [b0, b1][k]), x0 + 35, PLACE.y, d);
  const [up, on] = poses(r, [{ left: 'out', right: 'out', face: 'laugh' }, { face: 'smile' }]), LIFT = [5, 4, 1, 0, 0, 2];
  const ropes = AMP.map(rope), behind = [2, 3, 4], put = (of: number) => parts.push({ type: 'frame', px: ropes[of], x: x0 + 11, y: top - 23, of, n: 6, dur: d });
  behind.forEach(put);
  LIFT.forEach((h, of) => parts.push({ type: 'frame', px: h > 1 ? up : on, x: x0 + 18, y: PLACE.y - h, of, n: 6, dur: d }));
  [0, 1, 5].forEach(put);
}

/** Two tins and a string. Whatever goes down it, it is very funny at the other end. */
function tins({ front, parts, r }: Spot, x0: number): void {
  const can = (x: number, y: number) => (p: Px) => { p.rect(x, y, 3, 3, SKY[2]).vline(x + (x > 6 ? 2 : 0), y, 3, PAPER[1]); };
  const [say0, say1] = poses(r, [{ right: 'fore', face: 'smile', over: can(9, 7) }, { right: 'fore', face: 'laugh', over: can(9, 7) }]),
    [hear0, hear1] = poses(r, [{ left: 'fore', face: 'up', over: can(1, 6) }, { left: 'fore', right: 'hold', face: 'laugh', over: can(1, 6) }]);
  const y = (i: number) => top - 5 + Math.round(3 * Math.sin((i / 28) * Math.PI)) - (i > 14 ? 1 : 0);
  for (let i = 0; i <= 28; i++) front.set(x0 + 12 + i, y(i), ROPE);
  loop(parts, [say0, say1, say0, say1, say0, say0, say0, say0], x0, PLACE.y, 2.4); loop(parts, [hear0, hear0, hear0, hear0, hear0, hear1, hear1, hear1], x0 + 39, PLACE.y, 2.4);
  for (let of = 1; of < 6; of++) {
    const i = 1 + of * 4;
    parts.push({ type: 'frame', px: new Px(5, 5).sprite(['a.a', 'aaa', '.a.'], { a: RED[2] }, 1, 1), x: x0 + 12 + i - 2, y: y(i) - 5, of, n: 8, dur: 2.4 });
  }
}

/** A child from behind, sitting on the mat. */
const seated = (r: Dice): Px => {
  const w = { ...hatted(r), e: pick(r, ['#7B5236', '#A0714A', '#6A4A38']) }, p = new Px(11, 12);
  p.rect(2, 1, 7, 5, w.e).hline(3, 0, 5, w.e).set(2, 1, null).rect(2, 6, 7, 1, w.s).rect(1, 7, 9, 4, w.j).vline(9, 8, 3, w.J).hline(2, 6, 7, w.j).rect(4, 6, 3, 1, w.s);
  if (r() < 0.6) p.rect(2, 1, 7, 3, w.h).hline(3, 0, 5, w.h).vline(8, 1, 3, w.H).hline(2, 4, 7, w.H).set(5, 0, w.a); else p.set(1, 3, RED[2]).set(9, 3, RED[2]).set(1, 4, w.e).set(9, 4, w.e);
  const o = new Px(13, 13);
  lay(o, p, 1, 1);
  return o.outline(line);
};
/** The booth: a king, a whale and an old quarrel. */
function puppets({ back, parts, r }: Spot, x0: number): void {
  const x = x0 + 2, c = pick(r, [SKY, RED]), d = c === SKY ? RED : SKY, y0 = top - 36;
  back.rect(x, y0 + 5, 30, 32, c[2]).vline(x + 29, y0 + 5, 32, c[1]).vline(x, y0 + 5, 32, c[3]);
  back.rect(x + 4, y0 + 8, 22, 12, SUN[4]); for (const s of [0, 1]) for (let i = 0; i < 4; i++) back.vline(s ? x + 25 - i : x + 4 + i, y0 + 8, [12, 11, 8, 4][i], i % 2 ? d[2] : d[3]);
  back.rect(x + 3, y0 + 24, 24, 11, PAPER[2]).hline(x + 3, y0 + 24, 24, PAPER[1]);
  brick(back, x + 2, y0 + 20, 26, 3, SUN);
  for (let i = 0; i < 34; i++) {
    const seg = Math.floor(i / 5) % 2, h = 5 + ([2, 3, 3, 2, 1][i % 5] ?? 0);
    back.vline(x - 2 + i, y0, h, seg ? WHITE : d[2]).set(x - 2 + i, y0, seg ? WHITE : d[3]);
  }
  gable(back, x + 7, y0 - 1, 16, 7, d); ball(back, x + 14, y0 - 9, 2, SUN);
  [5, 13, 20].forEach((q, i) => mark(back, x + q, y0 + 26, Math.floor(r() * 6), [d, SUN, c][i][2]));
  const KING = ['y.y.y', 'yyyyy', 'sssss', 'sksks', 'sssss', 'rrwrr', 'rrwrr', 'rrrrr'],
    WHALE = ['.bbbb..b', 'bkbbbb.b', 'bbbbbbbb', 'wwwbbbb.', '.wwbbb..', '..bbb...', '..bbb...', '..bbb...'];
  const scene = ([kx, ky, wx, wy, hit]: number[]) => {
    const p = new Px(22, 13), q = new Px(22, 13);
    q.sprite(KING, { y: SUN[1], s: '#F9D3B0', k: INK, r: RED[2], w: WHITE }, 3 + kx, 4 + ky).sprite(WHALE, { b: SKY[2], k: INK, w: SKY[4] }, 11 + wx, 4 + wy);
    q.outline(line);
    for (let y = 0; y < 12; y++) for (let X = 1; X < 21; X++) p.set(X, y, q.get(X, y));
    if (hit) p.sprite(['a.a', '.a.', 'a.a'], { a: SUN[1] }, 8, 1);
    return p;
  };
  loop(parts, [
    [0, 0, 0, 1, 0], [0, 1, 0, 0, 0], [0, 0, 0, 1, 0], [1, 1, -2, 0, 1], [0, 3, 0, 0, 0], [0, 4, 0, 1, 0], [0, 2, 1, 0, 0], [2, 0, 1, 3, 1],
    [0, 1, 1, 5, 0],
  ].map(scene), x + 4, y0 + 8, 5.4);
  for (const X of pick(r, [[2, 21], [4, 17], [9, 23]])) parts.push({ type: 'hop', px: seated(r), x: x0 + X, y: G - 5, dur: T(4 + r() * 4), delay: T(-r() * 8) });
}

/** A white bear too big for any house. */
function teddy({ mid, parts, r }: Spot, x0: number): void {
  const x = x0 + 16, W = PAPER[2], S = PAPER[1], c = pick(r, [RED, SKY]), y = top;
  const fur = (a: number, b: number) => (X: number, Y: number) => (X + Y > a + b ? S : W);
  for (const s of [-1, 1]) mid.disc(x + s * 8 + 0.5, y - 32.5, 3.6, W).disc(x + s * 8 + 0.5, y - 32.5, 1.9, c[4]);
  mid.ellipse(x + 0.5, y - 9.5, 11, 10.5, fur(x + 9, y - 6)); mid.ellipse(x + 0.5, y - 24.5, 11.4, 9.8, fur(x + 9, y - 20));
  for (const s of [-1, 1]) {
    mid.ellipse(x + s * 10.5 + 0.5, y - 11.5, 3.6, 6.4, s < 0 ? W : S);
    mid.disc(x + s * 8.5 + 0.5, y - 3.6, 5.2, W).disc(x + s * 8.5 + 0.5, y - 3.2, 3.2, c[3]).disc(x + s * 8.5 + 0.5, y - 3.2, 1.6, c[4]);
    for (let i = -4; i <= 4; i++) mid.set(x + s * 8.5 + i, y - 8 + (Math.abs(i) > 2 ? 1 : 0), S);
  }
  mid.ellipse(x + 0.5, y - 20.5, 4.8, 3.6, WHITE)
    .rect(x - 1, y - 23, 3, 2, INK).set(x, y - 20, PAPER[0]).set(x - 1, y - 19, PAPER[0]).set(x + 1, y - 19, PAPER[0])
    .rect(x - 6, y - 26, 2, 3, INK).rect(x + 5, y - 26, 2, 3, INK).set(x - 6, y - 26, WHITE).set(x + 5, y - 26, WHITE)
    .hline(x - 8, y - 21, 2, PINK).hline(x + 7, y - 21, 2, PINK);
  mid.sprite(['cc...cc', 'cccdccc', 'ccdddcc', 'cc...cc'], { c: c[2], d: c[1] }, x - 3, y - 16);
  const s = r() < 0.5;
  if (r() < 0.55) parts.push({ type: 'bob', px: above(someKid(r, { left: 'high', right: 'high', face: 'laugh', head: 'tails' }), 13), x: x - 6, y: y - 46, dur: 1.4 }); // king of the castle
  else parts.push({ type: 'sway', px: someKid(r, { left: s ? 'out' : 'hold', right: s ? 'hold' : 'out', face: 'laugh', head: 'bare' }), x: x + (s ? 8 : -20), ...PLACE, amp: 1, dur: 3 });
}

/** Tea is served. The chairs were not made for the guests. */
function tea({ mid, parts, r }: Spot, x0: number): void {
  const cx = x0 + 23, [a, b, pot] = shuffled(r, PAINTS);
  for (const s of [-1, 1]) {
    const x = cx + s * 14;
    mid.rect(x - 4, top - 1, 9, 2, a[2]).vline(x + s * 5, top - 8, 10, a[1]).vline(x + s * 6, top - 8, 10, a[2]).hline(Math.min(x + s * 5, x + s * 6), top - 9, 2, a[3]);
  }
  const guest = (flip: boolean, crowned: boolean) => {
    const p = person(dressed(r), {
      head: crowned ? 'bare' : pick(r, ['bun', 'cap', 'bare'] as const), body: 'sit', right: 'fore', left: 'hold', line,
      face: pick(r, ['smile', 'laugh', 'up'] as const), over: (q) => { if (crowned) q.sprite(CROWN, CROWN_PAL, 5, 2); q.rect(13, 8, 2, 2, WHITE); },
    });
    return flip ? flipped(p) : p;
  };
  parts.push({ type: 'bob', px: guest(false, true), x: cx - 21, y: top - 17, dur: T(3 + r()) }, { type: 'bob', px: guest(true, r() < 0.4), x: cx + 7, y: top - 17, dur: T(3.4 + r()) });
  const pal = hatted(r), pour = [0, 1].map((k) => above(child(pal, {
    head: 'tails', body: 'dress', right: 'fore', left: 'hip', beside: 4, face: k ? 'laugh' : 'smile',
    extra: (p) => p.sprite(k ? ['.rr..', 'rrrr.', '.rrrw', '....w'] : ['.rr..', 'rrrrr', '.rrr.', '.....'], { r: pot[2], w: '#8CC8F2' }, 10, 7),
  }), 12));
  loop(parts, [pour[0], pour[0], pour[1], pour[1], pour[0]], cx - 8, top - 16, 4.5);
  const t = new Px(17, 7); brick(t, 1, 1, 15, 2, b); t.vline(3, 3, 4, b[1]).vline(13, 3, 4, b[1]).outline(line);
  parts.push({ type: 'sway', px: t, x: cx - 8, y: top - 5, amp: 0, dur: 9 });
}

/** A very small car with somebody large in it. */
function car({ parts, r }: Spot, x0: number, flip: boolean): void {
  const p = new Px(42, 24), c = pick(r, PAINTS), d = c === SKY ? RED : SKY;
  lay(p, above(adult(r, { left: 'hold', right: 'fore', face: pick(r, ['smile', 'laugh'] as const) }), 14), 18, 1);
  const o = new Px(42, 24); o.rect(16, 14, 22, 6, c[2])
    .hline(16, 14, 22, c[3]).hline(16, 19, 22, c[1]).rect(37, 15, 3, 4, c[2]).set(39, 16, SUN[2]).rect(15, 15, 1, 4, c[2])
    .rect(30, 10, 2, 4, d[2]);
  o.disc(21.5, 20.5, 2.8, '#5C6E84').disc(33.5, 20.5, 2.8, '#5C6E84').set(21, 20, WHITE).set(33, 20, WHITE).rect(24, 11, 2, 3, d[1]).rect(28, 11, 2, 3, d[1]); // knees
  o.outline(line); lay(p, o, 0, 0);
  lay(p, someKid(r, { right: 'fore', left: 'down', face: 'laugh' }), 2, 24 - 15);
  parts.push({ type: 'pace', px: flip ? flipped(p) : p, x: x0, y: top - 22, dur: T(5 + r() * 2), delay: T(-r() * 5) });
}

/** Round and round and round. */
function hoop({ parts, r }: Spot, x0: number): void {
  const c = pick(r, [RED, SUN]), body = poses(r, [{ left: 'out', right: 'out', face: 'laugh' }, { left: 'up', right: 'up', face: 'laugh' }]);
  const turn = (k: number, i: number) => {
    const p = new Px(21, 17), half = (from: number) => {
      const o = new Px(21, 17);
      for (let a = from; a < from + Math.PI; a += 0.05) o.set(10 + k + 7.6 * Math.cos(a), 11.5 + 2.6 * Math.sin(a) + k * 0.8 * Math.cos(a), Math.floor(((a + i * 0.8) / Math.PI) * 4) % 4 ? c[2] : WHITE);
      lay(p, o.outline(line), 0, 0);
    };
    half(Math.PI); lay(p, body[i >> 1], 4 - k, 1); half(0);
    return p;
  };
  loop(parts, [turn(-1, 0), turn(0, 1), turn(1, 2), turn(0, 3)], x0, top - 14, T(0.8 + r() * 0.2));
}

const PLANE = ['.......ww', '.....wwsw', '...wwwsw.', '.wwwwsww.', 'wwwwssw..', '...ssww..', '...s.w...'];
const plane = (): Px => new Px(11, 9).sprite(PLANE, { w: WHITE, s: SKY[3] }, 1, 1).outline('#7FB0D8');
/** Off it goes. */
function thrower({ parts, r }: Spot, x0: number, w: number): void {
  const flip = x0 > w / 2, [a, b] = poses(r, [{ left: 'up', right: 'hip', face: 'laugh' }, { left: 'hip', right: 'high', face: 'up' }]);
  loop(parts, (flip ? [b, b, a, a, a] : [a, a, b, b, b]), x0, PLACE.y, 6);
  parts.push({
    type: 'cross', px: flip ? flipped(plane()) : plane(), x: x0 + (flip ? -30 : 34), y: top - 34, from: flip ? 28 : -28, to: flip ? -90 : 90,
    rise: 12, dur: 12, delay: T(-r() * 12),
  });
}

/** One balloon too many. */
function balloons({ parts, r, dur }: Spot, x0: number): void {
  const p = new Px(27, 47), pal = hatted(r), hold: [number, number] = [13, 27];
  const spots = shuffled(r, [[6, 8], [13, 4], [20, 7], [9, 14], [17, 13], [13, 10]] as [number, number][]).slice(0, 5), all = new Px(27, 47);
  spots.forEach(([x, y]) => all.line(x, y + 4, ...hold, ROPE));
  spots.forEach(([x, y], i) => {
    const c = [...PAINTS, [PAPER[0], PAPER[1], PAPER[2], WHITE, WHITE]][i % 4], b = new Px(11, 12);
    b.ellipse(5.5, 5.5, 4.2, 4.8, (X, Y) => (X + Y > 13 ? c[1] : c[2])).set(4, 3, c[4]).set(3, 4, c[4]).set(5, 10, c[1]).outline(line);
    lay(all, b, x - 5, y - 5 + 1);
  });
  lay(p, all, 0, 0); lay(p, child(pal, { head: pick(r, ['tails', 'buns', 'bare'] as const), body: 'dress', left: 'down', right: 'high', face: 'up' }), 3, 24);
  const parent = adult(r, { left: 'high', face: 'up' }), LIFT = [0, 1, 2, 3, 4, 5, 5, 4, 3, 2, 1, 0], n = Math.round(dur / 4.5), b: Beat[] = [];
  for (let k = 0; k < n; k++) LIFT.forEach((h, i) => b.push([((k + i / 12) * dur * 1000) / n, x0, top - 41 - h, 0]));
  parts.push({ type: 'bob', px: parent, x: x0 + 14, y: top - 16, dur: 2.2 }, act([p], inOrder(b), dur));
}

/** The playhouse is for up to fours. */
function stuck({ mid, parts, r }: Spot, x0: number): void {
  const c = pick(r, PAINTS), d = c === SUN ? RED : SUN, x = x0 + 11;
  brick(mid, x, top - 17, 22, 18, c); mid.rect(x - 2, top - 19, 26, 3, d[2]).hline(x - 2, top - 19, 26, d[3]).hline(x - 2, top - 17, 26, d[1]);
  mid.rect(x + 3, top - 13, 5, 5, SKY[4]).vline(x + 5, top - 13, 5, WHITE).hline(x + 3, top - 11, 5, WHITE); // a window
  mid.rect(x + 11, top - 10, 8, 11, c[0] === SKY[0] ? SKY[4] : PAPER[1]); // the door, and what is in it
  const pal = dressed(r), stand = [0, 1].map((k) => above(person(pal, {
    head: pick(rng(5), ['bare'] as const), body: 'shirt', left: k ? 'up' : 'out', right: k ? 'out' : 'up', face: k ? 'up' : 'smile', line,
  }), 13));
  loop(parts, stand, x + 4, top - 31, T(1.5 + r() * 0.4));
  const legs = (k: number) => {
    const p = new Px(10, 8);
    p.rect(2, 1, 2, 4 - k, pal.p).rect(6, 1, 2, 3 + k, pal.P).rect(1, 5 - k, 3, 2, pal.b).rect(6, 4 + k, 3, 2, pal.b);
    return p.outline(line);
  };
  loop(parts, [legs(0), legs(1)], x + 10, top - 6, 0.7);
  parts.push({
    type: 'hop', px: someKid(r, { left: 'hold', right: 'out', face: 'laugh' }), x: x0 - 1, ...PLACE, dur: 4.6, delay: T(-r() * 4),
  }, { type: 'bob', px: someKid(r, { left: 'up', right: 'up', face: 'laugh' }), x: x0 + 35, ...PLACE, dur: 1.1 });
}

const TOP = ['.....s.....', '.....s.....', '...aaaaa...', '.aaaaaaaaa.', 'bbbbbbbbbbb', 'bbbbbbbbbbb', '.ccccccccc.', '...ccccc...', '.....c.....', '.....s.....'];
function tops({ parts, r }: Spot, x0: number): void {
  for (const [i, x] of [x0 + 12, x0 + 23].entries()) {
    const [a, b, c] = shuffled(r, PAINTS);
    loop(parts, [0, 1, 2, 3].map((k) => { // the light runs round it, and it leans as it goes
      const flatOne = new Px(11, 10).sprite(TOP, { a: a[2], b: b[2], c: c[2], s: BEECH[1] }, 0, 0), g = 1 + k * 2;
      flatOne.set(g, 3, a[4]).set(g + 1, 3, a[4]).set(g, 4, WHITE).set(g, 5, b[4]).set(g + 1, 6, c[4]);
      const p = new Px(15, 13); for (let y = 0; y < 10; y++) for (let X = 0; X < 11; X++) p.set(2 + X + Math.round(([0, 1, 0, -1][k] * (9 - y)) / 6), 1 + y, flatOne.get(X, y));
      return p.outline(line);
    }), x - 2, G + (i ? -9 : -6), T(0.44 + i * 0.12));
  }
  loop(parts, poses(r, [{ right: 'fore', left: 'hip' }, { right: 'up', left: 'up', face: 'laugh' }]), x0, PLACE.y, 2.8);
}

/** Out for a walk, with a duck on wheels. */
function pull({ parts, r }: Spot, x0: number, flip: boolean): void {
  const p = new Px(34, 17); lay(p, someKid(r, { left: 'fore', right: 'hip', face: 'smile' }), 19, 1);
  p.line(13, 13, 20, 11, ROPE).sprite(['..yy....', 'ryky...y', '.yyyyyyy', '.yyYYyy.', '.yyyyyy.', '.o...o..'], { y: SUN[2], Y: SUN[1], k: INK, r: RED[2], o: SKY[1] }, 4, 9);
  const o = new Px(34, 17); lay(o, p, 0, 0); o.outline(line, { only: (c) => SUN.includes(c) || c === RED[2] });
  parts.push({ type: 'pace', px: flip ? o : flipped(o), x: x0, y: top - 14, dur: T(4 + r() * 2), delay: T(-r() * 5) });
}

/* --------------------------------------------------------- trees and bricks */
/** A tree out of the box: a stick with something round on it. */
function tree(px: Px, r: Dice, cx: number, kind: number, s: number): void {
  const c = pick(r, PAINTS), foot = pick(r, PAINTS.filter((p) => p !== c)), h = Math.round(20 * s);
  px.rect(cx - 1, top - h - 4, 3, h + 4, BEECH[2]).vline(cx + 1, top - h - 4, h + 4, BEECH[1]); brick(px, cx - 4, top - 2, 9, 3, foot);
  if (kind === 0) ball(px, cx, top - h - Math.round(9 * s), 10 * s, c);
  else if (kind === 1) { ball(px, cx, top - h - Math.round(5 * s), 8 * s, c); ball(px, cx, top - h - Math.round(17 * s), 5.6 * s, c); }
  else { // one ball of each paint, on a branch of its own
    const y = top - h, d = Math.round(9 * s), [a, b, e] = shuffled(r, PAINTS);
    px.hline(cx - d, y - 2, d * 2 + 1, BEECH[2])
      .hline(cx - d, y - 1, d * 2 + 1, BEECH[1]).vline(cx - d, y - 5, 4, BEECH[2]).vline(cx + d, y - 5, 4, BEECH[2])
      .rect(cx - 1, y - 12, 3, 9, BEECH[2]).vline(cx + 1, y - 12, 9, BEECH[1]);
    ball(px, cx - d, y - 9, 5.4 * s, a); ball(px, cx + d, y - 9, 5.4 * s, b); ball(px, cx, y - 12 - Math.round(6 * s), 6.4 * s, e);
  }
}
/** Whatever was left standing after yesterday. */
function heap(px: Px, r: Dice, x0: number, kind: number): void {
  const [a, b, c] = shuffled(r, PAINTS), m = Math.floor(r() * 6);
  if (kind === 0) { arch(px, x0, top - 9, 17, 10, a); brick(px, x0 + 4, top - 17, 9, 8, b); mark(px, x0 + 6, top - 15, m, WHITE); gable(px, x0 + 4, top - 18, 9, 6, c); }
  else if (kind === 1) {
    brick(px, x0, top - 8, 9, 9, a);
    mark(px, x0 + 2, top - 6, m, WHITE);
    brick(px, x0 + 10, top - 6, 8, 7, b);
    gable(px, x0 + 10, top - 7, 8, 5, c);
    ball(px, x0 + 4, top - 12, 3.4, c);
  }
  else {
    brick(px, x0 + 1, top - 5, 17, 6, a);
    brick(px, x0 + 3, top - 13, 9, 8, b);
    mark(px, x0 + 5, top - 11, m, WHITE);
    brick(px, x0 + 5, top - 19, 6, 6, c);
    ball(px, x0 + 14, top - 8, 2.6, c);
  }
}

/* --------------------------------------------------------------- the strip */
const ROOM = {
  train: 58, stack: 35, rocker: 28, sand: 43, bubbles: 28, hopscotch: 44, skipping: 49, tins: 53, puppets: 36, teddy: 37, tea: 47, car: 46, hoop: 22,
  thrower: 14, balloons: 30, stuck: 50, tops: 37, pull: 37, heap: 20, stroll: 13,
};
type Act = keyof typeof ROOM;
const SHOWS: Act[] = ['train', 'stack', 'skipping', 'puppets', 'teddy', 'tea', 'stuck', 'car', 'sand', 'hopscotch', 'balloons', 'tins', 'rocker'];
const SMALL: Act[] = ['bubbles', 'hoop', 'thrower', 'tops', 'pull', 'heap', 'rocker', 'balloons', 'stroll'];
/** Too tall to have a tree behind them. */
const TALL: Act[] = ['stack', 'puppets', 'teddy', 'balloons', 'heap', 'stuck', 'rocker'];
const TILES = [['#FBD0C9', '#F7B9B0', '#EFA095'], ['#FDF2AE', '#FAE88A', '#EBD368'], ['#C4E3F8', '#A8D5F4', '#86BFE6']];

function playStrip(w: number, seed: number): Strip {
  const r = rng(seed), back = new Px(w, PLAY_H), mid = new Px(w, PLAY_H), flat = new Px(w, PLAY_H), front = new Px(w, PLAY_H), mat = new Px(w, PLAY_H);
  const sky: Part[] = [], set: Part[] = [], parts: Part[] = [];
  const cx = clampI(w * (0.2 + r() * 0.46), LEFT, w - RIGHT - 1), play = playtime(r, cx);
  const s: Spot = { back, mid, flat, front, parts, r, dur: play.dur };
  const sides = [{ a: 1, b: cx - LEFT - 2, acts: [] as Act[] }, { a: cx + RIGHT + 2, b: w - 1, acts: [] as Act[] }];
  const free = (d: (typeof sides)[number]) => d.b - d.a - d.acts.reduce((n, a) => n + ROOM[a] + 1, 0);
  /** Gives an act a place on the emptier side. False when it fits on neither. */
  const settle = (what: Act): boolean => { const [side] = sides.filter((d) => free(d) >= ROOM[what]).sort((p, q) => free(q) - free(p)); side?.acts.push(what); return side !== undefined; };
  const shows = shuffled(r, SHOWS), small = shuffled(r, SMALL);
  shows.slice(0, w < 420 ? 1 : 3).forEach(settle); // something to look at, something small, and so on
  for (let i = 0; i < 40; i++) { const l = i % 3 === 2 ? shows : small, k = i % 3 === 2 ? 3 + Math.floor(i / 3) : i - Math.floor(i / 3); settle(l[k % l.length]); }
  while (shuffled(r, SMALL).filter(settle).length > 0);
  const seen: Partial<Record<Act, number>> = {}, open: number[] = [];
  for (const { a, b, acts } of sides) {
    const near = (l: Act[]) => l.reduce((n, k, i) => n + (k === l[i + 1] ? 9 : 0) + (k === l[i + 2] ? 5 : 0) + (k === l[i + 3] ? 2 : 0)
      + (TALL.includes(k) && TALL.includes(l[i + 1]) ? 1 : 0), 0);
    const order = Array.from({ length: 30 }, () => shuffled(r, acts)).sort((p, q) => near(p) - near(q))[0], xs = spread(r, order.map((k) => ROOM[k]), a, b, 0.35);
    order.forEach((what, i) => {
      const x = xs[i], n = (seen[what] = (seen[what] ?? -1) + 1), flip = r() < 0.5;
      if (!TALL.includes(what) && ROOM[what] > 20) open.push(x + Math.round(ROOM[what] * (0.3 + r() * 0.4)));
      if (what === 'train') train(s, x);
      else if (what === 'stack') stack(s, x);
      else if (what === 'rocker') rocker(s, x, flip);
      else if (what === 'sand') sand(s, x);
      else if (what === 'bubbles') bubbles(s, x, flip);
      else if (what === 'hopscotch') hopscotch(s, x + 1);
      else if (what === 'skipping') skipping(s, x);
      else if (what === 'tins') tins(s, x);
      else if (what === 'puppets') puppets(s, x);
      else if (what === 'teddy') teddy(s, x + 1);
      else if (what === 'tea') tea(s, x);
      else if (what === 'car') car(s, x + 2, flip);
      else if (what === 'hoop') hoop(s, x);
      else if (what === 'thrower') thrower(s, x, w);
      else if (what === 'balloons') balloons(s, x);
      else if (what === 'stuck') stuck(s, x + 1);
      else if (what === 'tops') tops(s, x);
      else if (what === 'pull') pull(s, x + 2, flip);
      else if (what === 'heap') heap(mid, r, x + 1, (n + seed) % 3);
      else parts.push({ type: 'hop', px: someKid(r, { left: pick(r, ['wave', 'hip', 'up'] as const), face: 'laugh' }), x, ...PLACE, dur: T(4 + r() * 3), delay: T(-r() * 6) });
    });
  }
  const grown: number[] = [];
  for (const x of shuffled(r, open)) if (x > 12 && x < w - 12 && (x < cx - LEFT - 12 || x > cx + RIGHT + 12)
    && !grown.some((o) => Math.abs(o - x) < 46)) { tree(back, r, x, [0, 2, 1, 0, 1][(grown.length + seed) % 5], 0.8 + r() * 0.45); grown.push(x); }
  playset(back, mid, set, r, cx);

  // ---- the mat: tiles that lock into each other
  let tile = Math.floor(r() * 3), next = tile, x0 = -Math.floor(r() * 25);
  for (; x0 < w; x0 += 25, tile = next) {
    next = (tile + 1 + Math.floor(r() * 2)) % 3;
    const [li, fa, sh] = TILES[tile];
    mat.rect(x0, G, 25, 12, fa).hline(x0, G, 25, li).rect(x0, G + 10, 25, 2, sh).vline(x0 + 24, G + 1, 11, sh);
    if (x0 > -25 && x0 + 25 < w) mat.rect(x0 + 24, G + 3, 4, 4, fa).set(x0 + 28, G + 4, sh).set(x0 + 28, G + 5, sh).hline(x0 + 25, G + 7, 3, sh);
  }
  back.outline(line); mid.outline(line); flat.outline((c) => (c === WHITE ? '' : line(c)));
  for (const p of [mat, back, flat, mid, front]) lay(p === mat ? p : mat, p, 0, 0);
  const flights = Math.max(1, Math.round(w / 420));
  for (let i = 0; i < flights; i++) {
    const flip = r() < 0.5, x = Math.floor(w * (0.12 + r() * 0.66));
    sky.push({
      type: 'cross', px: flip ? flipped(plane()) : plane(), x, y: -46 + Math.floor(r() * 26), from: flip ? w : -w, to: flip ? -w : w, rise: 16,
      dur: T(24 + r() * 14), delay: T(-r() * 24),
    });
  }
  return { px: mat, landmark: cx, box: boxOf(w, PLAY_H, cx - LEFT, top - 66, cx + RIGHT, top + 1), parts: [...sky, ...parts, ...set, ...play.parts] };
}

/* ----------------------------------------------------- a country of bricks */
const PALE = [['#FDE3DE', '#FAD3CC', '#F3BEB5'], ['#FFF7D2', '#FDF0B4', '#F1DF92'], ['#E3F2FC', '#CFE7F9', '#B3D5F0'], ['#FFFFFF', '#F1F6FB', '#D6E3F0']];
/** The string something hangs on: it begins as nothing at all. */
const string = (px: Px, x: number, to: number): void => {
  for (let y = 0; y < to; y++) { const a = Math.min(1, (y + 1) / 34); px.set(x, y, a < 1 ? `#C7D9E8${Math.round(a * 255).toString(16).padStart(2, '0')}` : '#C7D9E8'); }
};
const cutout = (px: Px, rows: string[], x: number, y: number, fill: string, rim: string) => {
  const o = new Px(rows[0].length + 2, rows.length + 2).sprite(rows, { a: fill }, 1, 1).outline(rim);
  string(px, x, y - (rows.length >> 1));
  lay(px, o, x - (rows[0].length >> 1) - 1, y - (rows.length >> 1) - 1);
};
const STAR = ['.....a.....', '.....a.....', '....aaa....', '....aaa....', 'aaaaaaaaaaa', '.aaaaaaaaa.', '..aaaaaaa..', '..aaaaaaa..', '..aaa.aaa..', '.aaa...aaa.', '.a.......a.'];
const MOON = ['...aaaa..', '.aaaa....', '.aaa.....', 'aaaa.....', 'aaaa.....', 'aaaaa....', '.aaaaa..a', '.aaaaaaaa', '...aaaaa.'];
function playBack(w: number, seed: number): Px {
  const r = rng(seed * 11 + 3), h = BACKDROP_H, px = new Px(w, h);
  // everything in the sky is cut out of card and hangs on a string
  const things = shuffled(r, ['cloud', 'star', 'cloud', 'moon', 'cloud'] as const), noon = w < 130 ? 0 : 1 + Math.floor(r() * Math.min(5, w / 90)); // one sun
  for (let x = 14 + Math.floor(r() * 26), i = 0; x < w - 14; x += 38 + Math.floor(r() * 34), i++) {
    const what = i === noon ? 'sun' : things[i % things.length], y = 18 + Math.floor(r() * 42);
    if (what === 'cloud') {
      const wd = 22 + Math.floor(r() * 14), c = new Px(wd + 4, 18), a = 2 + wd * (0.28 + r() * 0.1), b = 2 + wd * (0.62 + r() * 0.1);
      c.disc(a, 9, 4.6, '#FFFFFF').disc(b, 7.6, 6, '#FFFFFF').disc(5.5, 11.5, 3.6, '#FFFFFF').disc(wd - 1.5, 11.5, 3.6, '#FFFFFF').rect(5, 10, wd - 6, 5, '#FFFFFF');
      for (let X = 0; X < c.w; X++) for (let Y = 13; Y < 15; Y++) if (c.get(X, Y)) c.set(X, Y, '#DDEDF9');
      for (let X = 6; X < c.w - 6; X++) { let Y = 0; while (Y < 12 && !c.get(X, Y)) Y++; for (; Y < 12; Y++) if (!c.get(X, Y)) c.set(X, Y, '#FFFFFF'); }
      c.outline('#B9D8EF'); string(px, x, y - 3); lay(px, c, x - (wd >> 1) - 2, y - 7);
    } else if (what === 'sun') {
      string(px, x, y - 6);
      for (let k = 0; k < 8; k++) {
        const a = (k / 8) * Math.PI * 2;
        for (let d = 9; d < 14; d++) {
          const half = d < 11 ? 1.4 : 0.4;
          for (let q = -half; q <= half; q += 0.4) px.set(x + Math.cos(a) * d - Math.sin(a) * q, y + Math.sin(a) * d + Math.cos(a) * q, '#F3DB6C');
        }
      }
      px.disc(x + 0.5, y + 0.5, 7.4, '#EBCF55')
        .disc(x + 0.5, y + 0.5, 6.4, '#FCEB8C').set(x - 2, y - 1, '#D9B93C').set(x + 2, y - 1, '#D9B93C').hline(x - 1, y + 2, 3, '#D9B93C')
        .set(x - 2, y + 1, '#D9B93C').set(x + 2, y + 1, '#D9B93C');
    } else if (what === 'star') cutout(px, STAR, x, y, '#FBD3CC', '#EFAEA4'); else cutout(px, MOON, x, y, '#FFF3BC', '#EBD27A');
  }
  // hills: bricks on bricks, three rows of them
  [
    { bw: 13, bh: 9, base: 100, amp: 22, wave: 60 }, { bw: 17, bh: 11, base: 80, amp: 20, wave: 78 }, { bw: 22, bh: 14, base: 56, amp: 17, wave: 96 },
  ].forEach(({ bw, bh, base, amp, wave }, n) => {
    const p0 = r() * 7, p1 = r() * 7, off = Math.floor(r() * bw);
    let paint = Math.floor(r() * 3), run = 0, step = 0;
    for (let i = 0, x = -off; x < w; i++, x += bw) {
      if (run-- <= 0) { paint = (paint + 1 + Math.floor(r() * 2)) % 3; run = Math.floor(r() * 3); step = (r() - 0.4) * 2.4; } // a house of one paint, two or three bricks wide
      const high = Math.max(2, Math.round((base + amp * (0.7 * Math.sin(x / wave + p0) + 0.5 * Math.sin((x / wave) * 2.3 + p1))) / bh + step));
      for (let k = 0; k < high; k++) {
        const odd = r(), c = odd < 0.12 ? 3 : odd < 0.2 ? (paint + 1) % 3 : paint;
        const [li, fa, ed] = PALE[c], y = h - (k + 1) * bh, [L, F, E] = n === 2 ? [li, fa, ed] : n === 1 ? [li, li, fa] : ['#FFFFFF', c === 3 ? '#F7FAFD' : li, fa];
        px.rect(x, y, bw, bh, F).hline(x, y, bw, L).vline(x + bw - 1, y, bh, E).hline(x, y + bh - 1, bw, E);
        if (k === high - 2 && r() < 0.16) mark(px, x + (bw >> 1) - 2, y + (bh >> 1) - 2, Math.floor(r() * 6), n === 2 ? '#FFFFFF' : E);
      }
      const y = h - high * bh, roll = r(), c = PALE[(paint + 1 + Math.floor(r() * 2)) % 3], [li, fa, ed] = n ? c : [c[0], c[0], c[1]];
      if (roll < 0.2) gable(px, x, y - 1, bw, Math.round(bw * 0.5), ['', ed, fa, li, '']);
      else if (roll < 0.34) { // a tree
        const m = x + (bw >> 1), tall = 6 + n * 3 + Math.floor(r() * 5), rad = 4 + n * 1.3 + r() * 1.5;
        px.rect(m, y - tall, n ? 2 : 1, tall, '#EBDDC2'); px.disc(m + 0.5, y - tall - rad + 1, rad, (X, Y) => (X - m + Y - y + tall + rad > rad * 0.7 ? ed : fa))
          .set(m - 2, Math.round(y - tall - rad - 1), li);
      } else if (roll < 0.42) {
        const m = x + bw / 2;
        for (let j = 0; j < bw / 2; j++) for (let q = 0; q < bw; q++) if ((x + q + 0.5 - m) ** 2 + (j + 0.5) ** 2 <= (bw / 2) ** 2) px.set(x + q, y - 1 - j, (x + q + 0.5 - m) ** 2 + (j + 0.5) ** 2 > (bw / 2 - 1.2) ** 2
          ? ed
          : fa);
      } // half a barrel
    }
  });
  mist(px, { from: 70, to: 26, seed });
  return px;
}

/* --------------------------------------------------- particles and creature */
const particles: ParticleSet = {
  speed: [14, 28],
  items: [
    [34, (r) => bubble(1 + Math.floor(r() * 3)), 'fall'],
    [6, () => new Px(11, 9).sprite(PLANE, { w: '#F4FAFE', s: '#B9DCF4' }, 1, 1).outline('#8FBFE2'), 'fall'],
    [22, (r) => { const c = pick(r, PAINTS); return one(pick(r, [['aab', 'aab', 'bbb'], ['.a.', 'aab'], ['.ab', 'aab', 'abb'], ['aa', 'ab']]), { a: c[2], b: c[1] }); }, 'fall'],
    [8, (r) => one(['.a.', 'aaa', '.a.'], { a: pick(r, PAINTS)[3] }), 'twinkle'],
  ],
};
/** A duck to be wound up. */
const DUCK = [
  '.......yyyy.....', '......yyyyyy....', 'ss...ssyyykyrr..', 'sss.sssyyykyrrr.', 'ss.S.ssyyyyyrr..', '...S...yyyyy....', 'y..S...yyyyy....', 'yyyyyyyyyyyyy...', 'yyyyyLLLyyyyyy..', '.yyyLLLLLyyyyy..', '.yyyYLLLYyyyyy..', '..yyyYYYyyyyY...', '...YYYYYYYYY....', '.....r....r.....', '....rrr..rrr....',
];
const critter: Critter = { px: new Px(18, 17).sprite(DUCK, { y: SUN[2], Y: SUN[1], L: SUN[3], k: INK, r: RED[2], s: SKY[2], S: SKY[1] }, 1, 1).outline(line), faces: 1 };

export const art: SkinArt = { stripH: PLAY_H, strip: playStrip, backdrop: playBack, particles, critter };
