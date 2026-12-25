import { describe, expect, it } from 'vitest';
import { rng } from './art/px';
import { freeAt, nextLeg, spawn, type Body, type Card, type Frame, type Leg, type Spot } from './critter';

/** The snowman, at twice its art size. */
const BODY: Body = { w: 24, h: 32, faces: 1 };
const W = 340, H = 160, GAP = 12, LEFT = 16, TOP = 12;
/** How near a card's edge it comes, and how far past a divider it comes down. */
const KEEP = { x: 8, y: 6 }, LANDING = 10, STANDOFF = 14;

/** Card `i` of a stack: a title along its top and a button across its foot. */
function card(i: number): Card {
  const y = TOP + i * (H + GAP);
  return {
    id: `c${i}`,
    box: { x: LEFT, y, w: W, h: H },
    busy: [{ x: LEFT + 14, y: y + 12, w: 190, h: 18 }, { x: LEFT, y: y + H - 42, w: W, h: 32 }],
  };
}
const stack = (n = 3): Card[] => Array.from({ length: n }, (_, i) => card(i));

/** A course card as the rail lays one out (measured on the planner, 303 × 213), `i` down the list. */
function courseCard(i: number): Card {
  const y = i * 225;
  const at = (x: number, top: number, w: number, h: number) => ({ x, y: y + top, w, h });
  return {
    id: `c${i}`,
    box: { x: 0, y, w: 303, h: 213 },
    busy: [
      at(16, 13.5, 86.7, 17), at(16, 34.1, 174.1, 14), // code, title
      at(16, 55, 58.4, 18), at(264, 12.5, 26, 26), // units, remove
      at(16, 81, 91.6, 18), at(16, 104, 82.7, 18), at(104.7, 104, 120.7, 18), at(16, 127, 85.7, 18), // the four links
      at(16, 167, 274, 33), // the section picker
    ],
  };
}
const rail = (n = 3): Card[] => Array.from({ length: n }, (_, i) => courseCard(i));
/**
 * A card as it is handed over when the view cuts it: only `shows` px of it, from its top where the foot of the view
 * cuts it, up to its foot where the top of the view does. What is on it stays where it is.
 */
function cut(card: Card, shows: number, by: 'foot' | 'top'): Card {
  const y = by === 'foot' ? card.box.y : card.box.y + card.box.h - shows;
  return { ...card, box: { ...card.box, y, h: shows } };
}
/** The four sizes the five creatures come in: snowman, bunny and squirrel, crab, lion cub. */
const BODIES: Body[] = [BODY, { w: 26, h: 22, faces: -1 }, { w: 22, h: 18, faces: 1 }, { w: 30, h: 22, faces: 1 }];

const last = (leg: Leg): Frame => leg.frames[leg.frames.length - 1];
const spotAfter = (leg: Leg): Spot => ({ card: leg.card, x: last(leg).x, y: last(leg).y, flip: last(leg).flip });
const byId = (cards: Card[], id: string): Card => cards.find((c) => c.id === id)!;
const inside = (f: { x: number; y: number }, c: Card, body = BODY) =>
  f.x >= c.box.x && f.y >= c.box.y && f.x + body.w <= c.box.x + c.box.w && f.y + body.h <= c.box.y + c.box.h;

interface Step { from: Spot; leg: Leg }
/** Born by the dice of `seed`, then `legs` moves one after another. */
function journey(seed: number, legs: number, cards = stack(), body = BODY): Step[] {
  const r = rng(seed);
  let from = spawn(cards, body, r)!;
  const steps: Step[] = [];
  for (let i = 0; i < legs; i++) {
    const leg = nextLeg(from, cards, body, r)!;
    steps.push({ from, leg });
    from = spotAfter(leg);
  }
  return steps;
}
/** Every stop of a leg: a frame it reached without moving, and how long that took. */
function stops(leg: Leg): { frame: Frame; ms: number }[] {
  return leg.frames.flatMap((frame, i) => {
    const before = leg.frames[i - 1];
    return before && before.x === frame.x && before.y === frame.y ? [{ frame, ms: frame.at - before.at }] : [];
  });
}
const STILL = { sx: 1, sy: 1, rot: 0, opacity: 1 };
const pose = ({ sx, sy, rot, opacity }: Frame) => ({ sx, sy, rot, opacity });

describe('freeAt', () => {
  const c = card(0);
  const title = c.busy[0];
  it('is true where the creature covers nothing, with room to spare', () => {
    expect(freeAt(LEFT + 100, TOP + 60, BODY, c)).toBe(true);
  });
  it('is false on text or a control, and within 3 px of one', () => {
    expect(freeAt(title.x + 20, title.y - 10, BODY, c)).toBe(false);
    const under = title.y + title.h; // the title's lower edge
    expect(freeAt(LEFT + 100, under + 2, BODY, c)).toBe(false);
    expect(freeAt(LEFT + 100, under + 3, BODY, c)).toBe(true);
    const beside = title.x + title.w; // and its right one
    expect(freeAt(beside + 2, TOP + 8, BODY, c)).toBe(false);
    expect(freeAt(beside + 3, TOP + 8, BODY, c)).toBe(true);
  });
  it('takes another margin', () => {
    const under = title.y + title.h;
    expect(freeAt(LEFT + 100, under, BODY, c, 0)).toBe(true);
    expect(freeAt(LEFT + 100, under + 9, BODY, c, 10)).toBe(false);
  });
  it('is false where any of it is off the card', () => {
    expect(freeAt(LEFT - 1, TOP + 60, BODY, c)).toBe(false);
    expect(freeAt(LEFT, TOP + 60, BODY, c)).toBe(true);
    expect(freeAt(LEFT + W - BODY.w + 1, TOP + 60, BODY, c)).toBe(false);
    expect(freeAt(LEFT + 250, TOP - 1, BODY, c)).toBe(false);
    expect(freeAt(LEFT + 250, TOP + H - BODY.h + 1, BODY, { ...c, busy: [] })).toBe(false);
  });
});

describe('spawn', () => {
  it('is a free spot, on any of the cards', () => {
    const cards = stack();
    const born = Array.from({ length: 200 }, (_, seed) => spawn(cards, BODY, rng(seed))!);
    for (const s of born) expect(freeAt(s.x, s.y, BODY, byId(cards, s.card))).toBe(true);
    expect(new Set(born.map((s) => s.card))).toEqual(new Set(['c0', 'c1', 'c2']));
    expect(new Set(born.map((s) => s.flip))).toEqual(new Set([false])); // as it is drawn
    expect(new Set(born.map((s) => `${s.x},${s.y}`)).size).toBeGreaterThan(100);
  });
  it('passes over a card with nowhere free, and is null when no card has anywhere', () => {
    const full = (c: Card): Card => ({ ...c, busy: [c.box] });
    const [a, b, c] = stack();
    for (let seed = 0; seed < 50; seed++) expect(spawn([full(a), b, full(c)], BODY, rng(seed))!.card).toBe('c1');
    expect(spawn([full(a), full(b)], BODY, rng(1))).toBeNull();
    const tiny: Card = { id: 'tiny', box: { x: 0, y: 0, w: BODY.w + 4, h: BODY.h + 4 }, busy: [] }; // no room inside its edges
    expect(spawn([tiny], BODY, rng(1))).toBeNull();
  });

  it('is not born on a strip too low to leave while another card will do; it is where that strip is all there is', () => {
    const [a, b, c] = rail();
    const born = (cards: Card[], body: Body) =>
      new Set(Array.from({ length: 200 }, (_, seed) => spawn(cards, body, rng(seed))!.card));
    for (const body of BODIES) {
      const least = body.h + 2 * KEEP.y + STANDOFF; // what a card must show for the run that takes it out again
      const thin = cut(c, least - 1, 'foot'), deep = cut(c, least, 'foot');
      expect(born([a, b, thin], body)).toEqual(new Set(['c0', 'c1']));
      expect(born([a, b, deep], body)).toEqual(new Set(['c0', 'c1', 'c2']));
      expect(born([thin], body)).toEqual(new Set(['c2'])); // a free place is a free place
    }
  });
});

describe('nextLeg', () => {
  it('never rests on text or a control while wandering', () => {
    let wanders = 0, crosses = 0;
    const cub: Body = { w: 30, h: 22, faces: 1 }; // the widest of the five creatures
    for (const [cards, body, seeds] of [[stack(), BODY, 300], [rail(), BODY, 100], [rail(), cub, 100]] as const) {
      for (let seed = 0; seed < seeds; seed++) {
        for (const { leg } of journey(seed, 40, cards, body)) {
          if (leg.kind === 'cross') { crosses++; continue; }
          wanders++;
          const on = byId(cards, leg.card);
          expect(freeAt(last(leg).x, last(leg).y, body, on)).toBe(true);
          // and the rest between two walks of one leg
          for (const stop of stops(leg)) if (stop.ms >= 400) expect(freeAt(stop.frame.x, stop.frame.y, body, on)).toBe(true);
        }
      }
    }
    expect(wanders).toBeGreaterThan(8000);
    expect(crosses).toBeGreaterThan(4000);
  });

  it('stays inside the cards', () => {
    for (const cards of [stack(), rail()]) {
      // the cards, each grown by the creature's size: squeezing through, it is between two of them
      const grown = cards.map(({ box }) => ({ x: box.x - BODY.w, y: box.y - BODY.h, w: box.w + 2 * BODY.w, h: box.h + 2 * BODY.h }));
      for (let seed = 0; seed < 100; seed++) {
        for (const { from, leg } of journey(seed, 40, cards)) {
          const within = (f: Frame) =>
            grown.some((g) => f.x >= g.x && f.y >= g.y && f.x + BODY.w <= g.x + g.w && f.y + BODY.h <= g.y + g.h);
          expect(leg.frames.filter((f) => !within(f))).toEqual([]);
          // a leg starts where the creature stands and ends standing on the card it names
          expect(leg.frames[0]).toMatchObject({ at: 0, x: from.x, y: from.y, flip: from.flip, ...STILL });
          expect(inside(last(leg), byId(cards, leg.card))).toBe(true);
        }
      }
    }
  });

  it('counts time forward and ends every leg in a rest', () => {
    for (const { leg } of journey(11, 60)) {
      const { frames } = leg;
      expect(frames[0].at).toBe(0);
      for (let i = 1; i < frames.length; i++) expect(frames[i].at).toBeGreaterThan(frames[i - 1].at);
      expect(leg.ms).toBe(last(leg).at);
      const before = frames[frames.length - 2];
      expect([last(leg).x, last(leg).y, last(leg).flip]).toEqual([before.x, before.y, before.flip]);
      expect(pose(last(leg))).toEqual(STILL);
      expect(pose(before)).toEqual(STILL);
      expect(last(leg).walking).toBe(false);
    }
  });

  it('wanders in one or two walks of 60 to 190 px at 24 px a second, resting 0.4 to 1.3 s after each', () => {
    const walksPerLeg = new Set<number>();
    for (let seed = 0; seed < 60; seed++) {
      for (const { leg } of journey(seed, 30)) {
        if (leg.kind !== 'wander') continue;
        const { frames } = leg;
        let walks = 0;
        frames.forEach((f, i) => {
          if (!f.walking) return;
          walks++;
          const from = frames[i - 1], rest = frames[i + 1];
          const far = Math.hypot(f.x - from.x, f.y - from.y);
          expect(far).toBeGreaterThan(60);
          expect(far).toBeLessThan(190);
          expect(f.at - from.at).toBe(Math.round((far / 24) * 1000));
          expect(f.ease).toBe('linear');
          expect([rest.x, rest.y, rest.walking]).toEqual([f.x, f.y, false]);
          expect(rest.at - f.at).toBeGreaterThanOrEqual(400);
          expect(rest.at - f.at).toBeLessThanOrEqual(1300);
        });
        walksPerLeg.add(walks);
      }
    }
    expect(walksPerLeg).toEqual(new Set([1, 2]));
  });

  const drawn: [string, 1 | -1][] = [['right', 1], ['left', -1]];
  it.each(drawn)('turns like a paper cut-out to face where it walks (drawn looking %s)', (_way, faces) => {
    const body: Body = { ...BODY, faces };
    let turns = 0;
    for (let seed = 0; seed < 40; seed++) {
      for (const { leg } of journey(seed, 30, stack(), body)) {
        leg.frames.forEach((f, i) => {
          const from = leg.frames[i - 1];
          if (f.walking) {
            const dx = f.x - from.x;
            // it looks the way it goes, unless it goes all but straight up or down
            if (Math.abs(dx) > 3) expect(f.flip).toBe(Math.sign(dx) !== faces);
            expect(f.flip).toBe(from.flip); // and never turns on the move
          } else if (from && f.flip !== from.flip) {
            turns++;
            const before = leg.frames[i - 2];
            expect([from.sx, from.sy, from.at - before.at, f.at - from.at]).toEqual([0.06, 1, 90, 90]); // thin, then round again
            expect(pose(f)).toEqual(STILL);
            expect([before.x, before.y, from.x, from.y]).toEqual([f.x, f.y, f.x, f.y]); // on the spot
            expect(leg.frames[i + 1].walking).toBe(true); // and only to set off
          }
        });
      }
    }
    expect(turns).toBeGreaterThan(100);
  });

  /** The first crossing of a journey that goes `way` (1 down, -1 up), with the cards it is between. */
  function crossing(way: 1 | -1, cards = stack()) {
    for (let seed = 0; seed < 50; seed++) {
      for (const { from, leg } of journey(seed, 40, cards)) {
        const a = byId(cards, from.card), b = byId(cards, leg.card);
        if (leg.kind === 'cross' && Math.sign(b.box.y - a.box.y) === way) return { from, leg, a, b };
      }
    }
    throw new Error('no such crossing');
  }

  it('crosses in the approved order', () => {
    for (const way of [1, -1] as const) {
      const { from, leg, a, b } = crossing(way);
      const { frames } = leg;
      const squash = frames.map((f) => `${f.sx} x ${f.sy}`);
      const knock = squash.indexOf('1.2 x 0.72'), harder = squash.indexOf('1.28 x 0.64'), runUp = squash.indexOf('0.76 x 1.32');
      expect(knock).toBeGreaterThan(0);
      expect(harder).toBeGreaterThan(knock);
      expect(runUp).toBeGreaterThan(harder);
      // three thin steps through, flickering
      const thin = frames.flatMap((f, i) => (f.opacity < 1 ? [i] : []));
      expect(thin).toEqual([runUp + 1, runUp + 2, runUp + 3]);
      expect(thin.map((i) => frames[i].opacity)).toEqual([0.2, 0.75, 0.2]);
      expect(frames[thin[2]].at - frames[runUp].at).toBe(170);
      // it shakes itself, then rests
      expect(frames.slice(-7).map((f) => f.rot)).toEqual([-12, 11, -9, 7, -4, 0, 0]);
      expect(frames.slice(0, -7).every((f) => f.rot === 0)).toBe(true);
      // on the card next door, 10 px past the edge it came through
      const cards = stack();
      expect(Math.abs(cards.indexOf(byId(cards, b.id)) - cards.indexOf(byId(cards, a.id)))).toBe(1);
      expect(leg.card).toBe(b.id);
      expect(leg.card).not.toBe(from.card);
      const landed = way > 0 ? b.box.y + KEEP.y + LANDING : b.box.y + b.box.h - KEEP.y - LANDING - BODY.h;
      expect(last(leg).y).toBe(landed);
      expect(inside(last(leg), b)).toBe(true);
      const rest = last(leg).at - frames[frames.length - 2].at;
      expect(rest).toBeGreaterThanOrEqual(500);
      expect(rest).toBeLessThanOrEqual(1100);
    }
  });

  it('keeps every step of the crossing as it was approved, down and up', () => {
    for (const way of [1, -1] as const) {
      const { leg, a, b } = crossing(way);
      const s = way;
      const top = (c: Card) => c.box.y + KEEP.y, foot = (c: Card) => c.box.y + c.box.h - KEEP.y - BODY.h;
      const edge = s > 0 ? foot(a) : top(a); // where it stands when it touches the divider
      const far = s > 0 ? top(b) : foot(b); // the same, on the other card
      const mid = (edge + far) / 2;
      const plant = (sy: number) => edge + (s * (1 - sy) * BODY.h) / 2; // squashed, and still touching
      const tail = leg.frames.slice(-22);
      const [stand, ...moves] = tail.slice(0, -1);

      // it has walked up to 14 px from the divider and eyed it for 0.2 to 0.5 s
      const walked = leg.frames[leg.frames.length - 23];
      expect(walked.walking).toBe(true);
      expect([walked.x, walked.y]).toEqual([stand.x, edge - s * STANDOFF]);
      expect(stand.y).toBe(edge - s * STANDOFF);
      expect(stand.at - walked.at).toBeGreaterThanOrEqual(200);
      expect(stand.at - walked.at).toBeLessThanOrEqual(500);
      expect(Math.abs(walked.x - leg.frames[0].x)).toBeLessThanOrEqual(65); // a little to one side of where it was

      const still = { sx: 1, sy: 1 };
      const approved: [ms: number, y: number, squash: { sx: number; sy: number }, more?: Partial<Frame>][] = [
        [220, edge, still, { ease: 'ease-in' }], // runs at it
        [70, plant(0.72), { sx: 1.2, sy: 0.72 }], // knocks
        [170, edge - s * 9, { sx: 0.97, sy: 1.04 }, { ease: 'ease-out' }], // thrown back
        [170, edge, still, { ease: 'ease-in' }],
        [70, plant(0.64), { sx: 1.28, sy: 0.64 }], // knocks harder
        [220, edge - s * 14, { sx: 0.95, sy: 1.06 }, { ease: 'ease-out' }],
        [220, edge - s * 14, still], // a breath
        [130, edge + s * 2, { sx: 0.76, sy: 1.32 }, { ease: 'ease-in' }], // the run-up
        [60, (edge + mid) / 2, { sx: 0.5, sy: 1.5 }, { opacity: 0.2 }], // through: thin, flickering
        [50, mid, { sx: 0.4, sy: 1.62 }, { opacity: 0.75 }],
        [60, (mid + far) / 2, { sx: 0.5, sy: 1.5 }, { opacity: 0.2 }],
        [110, far + s * LANDING, { sx: 0.8, sy: 1.28 }, { ease: 'ease-out' }], // out the other side
        [80, far + s * LANDING, { sx: 1.2, sy: 0.82 }], // lands
        [100, far + s * LANDING, still],
        [70, far + s * LANDING, still, { rot: -12 }], // shakes itself
        [70, far + s * LANDING, still, { rot: 11 }],
        [70, far + s * LANDING, still, { rot: -9 }],
        [70, far + s * LANDING, still, { rot: 7 }],
        [60, far + s * LANDING, still, { rot: -4 }],
        [60, far + s * LANDING, still, { rot: 0 }],
      ];
      expect(moves).toHaveLength(approved.length);
      let at = stand.at;
      const want = approved.map(([ms, y, squash, more]) => ({
        at: (at += ms), x: stand.x, y, flip: stand.flip, ...squash, rot: 0, opacity: 1, ease: 'linear', walking: false, ...more,
      }));
      expect(moves).toEqual(want);
      // the squeeze takes it from one card to the other
      expect(Math.sign(far - edge)).toBe(s);
      expect(Math.abs(far - edge)).toBe(BODY.h + 2 * KEEP.y + GAP);
    }
  });

  it('one card: only wanders; no cards: spawn and nextLeg are null', () => {
    for (let seed = 0; seed < 40; seed++) {
      for (const { leg } of journey(seed, 40, stack(1))) expect([leg.kind, leg.card]).toEqual(['wander', 'c0']);
    }
    expect(spawn([], BODY, rng(1))).toBeNull();
    expect(nextLeg({ card: 'c0', x: LEFT + 100, y: TOP + 60, flip: false }, [], BODY, rng(1))).toBeNull();
  });

  it('a card with nowhere free gives a crossing instead, or a rest where it stands when it is the only card', () => {
    const full = (c: Card): Card => ({ ...c, busy: [c.box] });
    const [a, b] = stack(2);
    const here: Spot = { card: 'c0', x: LEFT + 100, y: TOP + 60, flip: true };
    for (let seed = 0; seed < 40; seed++) {
      const out = nextLeg(here, [full(a), b], BODY, rng(seed))!;
      expect([out.kind, out.card]).toEqual(['cross', 'c1']);

      const stay = nextLeg(here, [full(a)], BODY, rng(seed))!;
      expect([stay.kind, stay.card, stay.frames.length]).toEqual(['wander', 'c0', 2]);
      const stood = [here.x, here.y, true, false];
      expect(stay.frames.map((f) => [f.x, f.y, f.flip, f.walking])).toEqual([stood, stood]);
      expect(stay.ms).toBeGreaterThanOrEqual(400);
      expect(stay.ms).toBeLessThanOrEqual(1300);
    }
  });

  it('goes through to a card it can rest on, and to no card it could not stand on', () => {
    const full = (c: Card): Card => ({ ...c, busy: [c.box] });
    const [a, b, c] = stack();
    const cards = [full(a), b, c]; // from the middle card the way up leads nowhere good
    const sliver: Card = { id: 'sliver', box: { ...c.box, h: 20 }, busy: [] }; // what shows of a card at the edge of the view
    for (let seed = 0; seed < 60; seed++) {
      const r = rng(seed);
      let from: Spot = { card: 'c1', x: LEFT + 100, y: TOP + H + GAP + 60, flip: false };
      for (let i = 0; i < 20; i++) {
        const leg = nextLeg(from, cards, BODY, r)!;
        expect(leg.card).not.toBe('c0');
        from = spotAfter(leg);
      }
      for (const { leg } of journey(seed, 20, [a, b, sliver])) expect(leg.card).not.toBe('sliver');
    }
  });

  it('goes through only where there is room for a run on both sides: on this one to go, on that one to come back', () => {
    const [a, b] = stack(2);
    /** A bare card just tall enough for its top left corner to have `room` px of play, top to bottom. */
    const low = (card: Card, room: number): Card => ({ ...card, box: { ...card.box, h: BODY.h + 2 * KEEP.y + room }, busy: [] });
    const beside: Card = { ...b, box: { ...b.box, x: a.box.x + a.box.w + 40 }, busy: [] }; // next in the list, not underneath
    let into = 0, outOf = 0;
    for (let seed = 0; seed < 40; seed++) {
      // one px short of the run: there is no way out of the low card, and so none into it either
      for (const { leg } of journey(seed, 30, [a, low(b, STANDOFF - 1)])) expect(leg.kind).toBe('wander');
      for (const { leg } of journey(seed, 30, [low(a, STANDOFF - 1), b])) expect(leg.kind).toBe('wander');
      // just room enough: in, and out again
      const cards = [low(a, STANDOFF), b];
      for (const { leg } of journey(seed, 30, cards)) {
        if (leg.kind === 'cross') leg.card === 'c0' ? into++ : outOf++;
        expect(inside(last(leg), byId(cards, leg.card))).toBe(true);
      }
      for (const { leg } of journey(seed, 30, [a, beside])) expect(leg.kind).toBe('wander');
    }
    expect(into).toBeGreaterThan(10);
    expect(outOf).toBeGreaterThan(10);
  });

  describe('a card cut by the edge of the view', () => {
    /** How it comes to be on the cut card of three, over a few journeys, and how often it leaves it. */
    function visits(whole: Card[], shows: number, by: 'foot' | 'top', body: Body) {
      const [a, b, c] = whole;
      const cards = by === 'foot' ? [a, b, cut(c, shows, by)] : [cut(a, shows, by), b, c];
      const strip = by === 'foot' ? 'c2' : 'c0';
      let entered = 0, left = 0, bornThere = 0;
      for (let seed = 0; seed < 3; seed++) {
        const steps = journey(seed, 50, cards, body);
        if (steps[0].from.card === strip) bornThere++;
        for (const { from, leg } of steps) {
          if (leg.card === strip && from.card !== strip) entered++;
          if (leg.card !== strip && from.card === strip) left++;
        }
      }
      return { entered, left, bornThere, trapped: entered + bornThere > 0 && left === 0 };
    }

    it('on a rail of course cards it is never on the strip without a way off it', () => {
      for (const body of BODIES) {
        // what shows of a card at the foot of the view is its top, with the title; at the top of the view, its foot
        const least = body.h + 2 * KEEP.y;
        for (let shows = least; shows <= least + 24; shows += 4) {
          expect({ body, by: 'foot', shows, ...visits(rail(), shows, 'foot', body) }).toMatchObject({ trapped: false });
        }
        for (let shows = 68; shows <= 96; shows += 4) {
          expect({ body, by: 'top', shows, ...visits(rail(), shows, 'top', body) }).toMatchObject({ trapped: false });
        }
      }
    });

    it('goes onto the strip, and is born on it, only where the strip leaves room for the run back out', () => {
      /** A bare card, narrow and so quick to search, with a free place beside its words at every height. */
      const bare = (i: number): Card => {
        const y = i * 172;
        return { id: `c${i}`, box: { x: 0, y, w: 140, h: 160 }, busy: [{ x: 8, y: y + 8, w: 50, h: 16 }, { x: 8, y: y + 126, w: 50, h: 26 }] };
      };
      for (const body of BODIES) {
        for (const by of ['foot', 'top'] as const) {
          for (let room = -4; room <= 26; room += 2) {
            const seen = visits([bare(0), bare(1), bare(2)], body.h + 2 * KEEP.y + room, by, body);
            const where = { body, by, room };
            expect({ ...where, trapped: seen.trapped }).toEqual({ ...where, trapped: false });
            if (room < STANDOFF) expect({ ...where, on: seen.entered + seen.bornThere }).toEqual({ ...where, on: 0 });
            else expect({ ...where, in: seen.entered > 0, out: seen.left > 0 }).toEqual({ ...where, in: true, out: true });
          }
        }
      }
    });
  });

  it('wanders off before it turns back to a divider it has just come through', () => {
    let seen = 0;
    for (const cards of [stack(), rail()]) {
      for (let seed = 0; seed < 100; seed++) {
        const steps = journey(seed, 40, cards);
        steps.forEach(({ leg }, i) => {
          if (leg.kind !== 'cross' || !steps[i + 1]) return;
          seen++;
          expect(steps[i + 1].leg.kind).toBe('wander');
        });
      }
    }
    expect(seen).toBeGreaterThan(500);
  });

  it('crosses now and then: about every twenty seconds on a rail of course cards', () => {
    let ms = 0, crosses = 0;
    for (let seed = 0; seed < 200; seed++) {
      for (const { leg } of journey(seed, 60, rail())) {
        ms += leg.ms;
        if (leg.kind === 'cross') crosses++;
      }
    }
    const every = ms / crosses / 1000;
    expect(every).toBeGreaterThan(16);
    expect(every).toBeLessThan(24);
  });

  it('a card that vanished or moved gives a fresh start, not an error', () => {
    const cards = stack();
    const born = (leg: Leg) => cards.some((c) => freeAt(leg.frames[0].x, leg.frames[0].y, BODY, c));
    for (let seed = 0; seed < 60; seed++) {
      // its card is gone from the list
      const gone = nextLeg({ card: 'removed', x: LEFT + 100, y: TOP + 60, flip: false }, cards, BODY, rng(seed))!;
      expect(born(gone)).toBe(true);
      expect(gone.frames[0]).toMatchObject({ at: 0, ...STILL });
      // its card is elsewhere now: where it stood is the gap under the second card
      const stale: Spot = { card: 'c0', x: LEFT + 100, y: TOP + 2 * H + GAP - 10, flip: true };
      const moved = nextLeg(stale, cards, BODY, rng(seed))!;
      expect(born(moved)).toBe(true);
      expect([moved.frames[0].x, moved.frames[0].y]).not.toEqual([stale.x, stale.y]);
      // half off its card is off its card
      const off = nextLeg({ card: 'c1', x: LEFT - 4, y: TOP + H + GAP + 60, flip: false }, cards, BODY, rng(seed))!;
      expect(born(off)).toBe(true);
      // the same dice give the same start as being born
      const fresh = spawn(cards, BODY, rng(seed))!;
      expect([gone.frames[0].x, gone.frames[0].y, gone.frames[0].flip]).toEqual([fresh.x, fresh.y, fresh.flip]);
    }
    expect(nextLeg({ card: 'c0', x: LEFT + 100, y: TOP + 60, flip: false }, [], BODY, rng(3))).toBeNull();
    // nowhere free to be born: nothing, rather than a creature on the text
    const full = cards.map((c) => ({ ...c, busy: [c.box] }));
    expect(nextLeg({ card: 'removed', x: 0, y: 0, flip: false }, full, BODY, rng(3))).toBeNull();
  });

  it('is a function of its dice', () => {
    const legs = (seed: number) => journey(seed, 30).map((s) => s.leg);
    expect(legs(7)).toEqual(legs(7));
    expect(legs(7)).not.toEqual(legs(8));
  });
});
