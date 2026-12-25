// The creature that lives on the course cards: where it may stand, and what it does next. It walks anywhere on its
// card but rests only where it covers no text and no control, and now and then it goes to the card next door: runs at
// the divider, knocks on it twice, squeezes through, lands and shakes itself. Plain arithmetic over boxes, with the
// dice handed in: components/skins/SkinCritter.tsx measures the cards and plays what comes back. Every duration,
// distance and squash is the approved board's (the mockup generator's critter.mjs).

/** Px inside the cards' container. */
export interface Box { x: number; y: number; w: number; h: number }
/** A course card: its own box, and the box of every text run and control in it. Cards come top to bottom. */
export interface Card { id: string; box: Box; busy: Box[] }
/** The creature as it shows, two screen px to an art px. `faces`: the way its drawing looks (1 right, -1 left). */
export interface Body { w: number; h: number; faces: 1 | -1 }
/**
 * Where it has got to `at` ms into a leg, and how it came there from the frame before. Its top left corner is at
 * (x, y); it is mirrored when `flip`, squashed to (sx, sy) of itself and tilted `rot` degrees about its middle, and
 * as solid as `opacity`. `ease` shapes the stretch that ends here, and `walking` says that stretch was covered on foot.
 */
export interface Frame {
  at: number;
  x: number;
  y: number;
  flip: boolean;
  sx: number;
  sy: number;
  rot: number;
  opacity: number;
  ease: 'linear' | 'ease-in' | 'ease-out';
  walking: boolean;
}
/** One move. `card`: where it ends. The first frame is where it starts, at 0; the last ends a rest, `ms` in. */
export interface Leg { kind: 'wander' | 'cross'; card: string; ms: number; frames: Frame[] }
/** Standing somewhere: its top left corner, the card that is on, and whether it is mirrored. */
export interface Spot { card: string; x: number; y: number; flip: boolean }

type Dice = () => number;
interface Point { x: number; y: number }
interface Span { least: number; most: number }
/** What a move changes of the frame before it. */
type Change = Partial<Pick<Frame, 'x' | 'y' | 'sx' | 'sy' | 'rot' | 'opacity'>>;

/** On foot: px a second, and the ms no walk is over sooner than. */
const SPEED = 24, QUICKEST = 250;
/**
 * The bob of a walk, for whoever plays one: every `ms` on foot is a step, and for the second half of a step the
 * picture is `up` px higher.
 */
export const STEP = { ms: 440, up: 2 } as const;
/** One walk covers more than `over` px and less than `under`, where the card has a place to rest that far off. */
const STRIDE = { over: 60, under: 190 };
/** A turn is a paper cut-out flipped over: thin in `ms`, and as long again to its full width the other way round. */
const TURN = { ms: 90, thin: 0.06 };
/** A walk that goes sideways by no more than this is straight up or down: it keeps looking the way it did. */
const SHEER = 3;
/** Px it keeps from the edges of its card, a divider included: up against one, it is this far from it. */
const KEEP = { x: 8, y: 6 };
/** A place is free when the creature, grown by this many px, touches no text and no control. */
const PAD = 3;
/** Px between the places it considers for a rest. */
const GRID = 4;
/** Ms: a rest after a walk, a look at the divider before the run, a rest once through. */
const REST: Span = { least: 400, most: 1300 }, PAUSE: Span = { least: 200, most: 500 }, LANDED: Span = { least: 500, most: 1100 };
/**
 * Px from a divider: where it takes its run from, which is also where the second knock throws it back to; how far
 * the first knock throws it; and how far past the divider it comes down.
 */
const STANDOFF = 14, BOUNCE = 9, LANDING = 10;
/** On its way to a divider it drifts up to half of this many px to either side. */
const SIDESTEP = 130;
/** Rested and with a card next door to go to, how often it goes: about one crossing every twenty seconds. */
const CROSS_ODDS = 0.6;
/** Once through it shakes itself: ms and degrees, one after another. */
const SHAKES = [[70, -12], [70, 11], [70, -9], [70, 7], [60, -4], [60, 0]];

const roll = (r: Dice, { least, most }: Span) => least + r() * (most - least);
const pick = <T>(from: T[], r: Dice): T => from[Math.min(from.length - 1, Math.floor(r() * from.length))];
const clamp = (v: number, min: number, max: number) => Math.max(min, Math.min(max, v));

function within(x: number, y: number, body: Body, box: Box): boolean {
  return x >= box.x && y >= box.y && x + body.w <= box.x + box.w && y + body.h <= box.y + box.h;
}

/** Standing at (x, y) it is wholly inside the card and clear of every busy box grown by `pad`. */
export function freeAt(x: number, y: number, body: Body, card: Card, pad = PAD): boolean {
  if (!within(x, y, body, card.box)) return false;
  const right = x + body.w + pad, foot = y + body.h + pad;
  for (const b of card.busy) if (x - pad < b.x + b.w && right > b.x && y - pad < b.y + b.h && foot > b.y) return false;
  return true;
}

interface Room { x0: number; x1: number; y0: number; y1: number }
/** Where its top left corner may be on a card, KEEP away from the edges; null on a card too small to stand on. */
function room(card: Card, body: Body): Room | null {
  const { x, y, w, h } = card.box;
  const at = { x0: x + KEEP.x, x1: x + w - KEEP.x - body.w, y0: y + KEEP.y, y1: y + h - KEEP.y - body.h };
  return at.x1 >= at.x0 && at.y1 >= at.y0 ? at : null;
}
/**
 * Deep enough to take a run in, at a divider: without that there is no way out of a card. A whole course card is;
 * the strip that shows of a card the view cuts may not be.
 */
const runway = (at: Room | null): at is Room => !!at && at.y1 - at.y0 >= STANDOFF;

/** The places of a card where it may rest, GRID apart; `one`: the first is enough. */
function restingPlaces(card: Card, body: Body, one = false): Point[] {
  const at = room(card, body);
  const places: Point[] = [];
  if (!at) return places;
  for (let y = Math.ceil(at.y0); y <= at.y1; y += GRID) {
    for (let x = Math.ceil(at.x0); x <= at.x1; x += GRID) {
      if (!freeAt(x, y, body, card)) continue;
      places.push({ x, y });
      if (one) return places;
    }
  }
  return places;
}
const restful = (card: Card, body: Body) => restingPlaces(card, body, true).length > 0;

/**
 * A free spot on one of the cards, any of them as likely as another; null when there is nowhere free to stand. On a
 * card it could never leave it is born only when no other has a free place.
 */
export function spawn(cards: Card[], body: Body, r: Dice): Spot | null {
  const homes = cards.map((card) => ({ card, places: restingPlaces(card, body) })).filter((home) => home.places.length > 0);
  const open = homes.filter((home) => runway(room(home.card, body)));
  const choice = open.length > 0 ? open : homes;
  if (choice.length === 0) return null;
  const { card, places } = pick(choice, r);
  return { card: card.id, ...pick(places, r), flip: false };
}

/** The moves of one leg, written down one after another from where it stands. */
function trail(start: Spot, body: Body) {
  let { x, y, flip } = start, at = 0;
  const frames: Frame[] = [];
  /** `ms` later it is as `to` says: where that names no place it has not moved, and what it leaves out is at rest. */
  const put = (ms: number, to: Change = {}, ease: Frame['ease'] = 'linear', walking = false) => {
    at += Math.round(ms);
    x = to.x ?? x;
    y = to.y ?? y;
    frames.push({ at, x, y, flip, sx: to.sx ?? 1, sy: to.sy ?? 1, rot: to.rot ?? 0, opacity: to.opacity ?? 1, ease, walking });
  };
  put(0);
  return {
    put,
    where: (): Point => ({ x, y }),
    /** On foot to (nx, ny), turning first to look that way. */
    walk(nx: number, ny: number) {
      const mirrored = Math.abs(nx - x) > SHEER ? Math.sign(nx - x) !== body.faces : flip;
      if (mirrored !== flip) {
        put(TURN.ms, { sx: TURN.thin });
        flip = mirrored;
        put(TURN.ms);
      }
      put(Math.max(QUICKEST, (Math.hypot(nx - x, ny - y) / SPEED) * 1000), { x: nx, y: ny }, 'linear', true);
    },
    leg: (kind: Leg['kind'], card: Card): Leg => ({ kind, card: card.id, ms: at, frames }),
  };
}
type Trail = ReturnType<typeof trail>;

/** One or two walks about the card, each to a place it may rest at, and a rest there. */
function wander(path: Trail, card: Card, places: Point[], r: Dice): Leg {
  const walks = places.length > 0 ? 1 + Math.floor(r() * 2) : 0;
  for (let n = 0; n < walks; n++) {
    const { x, y } = path.where();
    const far = (p: Point) => Math.hypot(p.x - x, p.y - y);
    const stride = places.filter((p) => far(p) > STRIDE.over && far(p) < STRIDE.under);
    const others = stride.length > 0 ? stride : places.filter((p) => far(p) > 0);
    if (others.length > 0) {
      const to = pick(others, r);
      path.walk(to.x, to.y);
    }
    path.put(roll(r, REST));
  }
  if (walks === 0) path.put(roll(r, REST)); // nowhere to go: it stays where it is
  return path.leg('wander', card);
}

/**
 * Whether there is a way from one card through to the other: room to take a run on this side, and on that side too,
 * so that it can come back. A card may be no more than the strip of it that the view shows; into one too low to
 * leave again it does not go.
 */
function passable(from: Card, to: Card, body: Body): boolean {
  const a = room(from, body), b = room(to, body);
  return runway(a) && runway(b) && Math.max(a.x0, b.x0) <= Math.min(a.x1, b.x1);
}

/** To the card next door, through the divider between them. Nothing here asks whether a place is free. */
function cross(path: Trail, from: Card, to: Card, body: Body, r: Dice): Leg {
  const a = room(from, body)!, b = room(to, body)!;
  const s = to.box.y > from.box.y ? 1 : -1;
  const edge = s > 0 ? a.y1 : a.y0; // where it stands when it touches the divider
  const far = s > 0 ? b.y0 : b.y1; // the same, on the other card
  const mid = (edge + far) / 2;
  const plant = (sy: number) => edge + (s * (1 - sy) * body.h) / 2; // squashed, and still touching
  const over = far + s * LANDING;

  const aside = Math.round(path.where().x + (r() - 0.5) * SIDESTEP);
  path.walk(clamp(aside, Math.max(a.x0, b.x0), Math.min(a.x1, b.x1)), edge - s * STANDOFF);
  path.put(roll(r, PAUSE));
  path.put(220, { y: edge }, 'ease-in'); // runs at it
  path.put(70, { y: plant(0.72), sx: 1.2, sy: 0.72 }); // knocks
  path.put(170, { y: edge - s * BOUNCE, sx: 0.97, sy: 1.04 }, 'ease-out'); // thrown back
  path.put(170, { y: edge }, 'ease-in');
  path.put(70, { y: plant(0.64), sx: 1.28, sy: 0.64 }); // knocks harder
  path.put(220, { y: edge - s * STANDOFF, sx: 0.95, sy: 1.06 }, 'ease-out');
  path.put(220); // a breath
  path.put(130, { y: edge + s * 2, sx: 0.76, sy: 1.32 }, 'ease-in'); // the run-up
  path.put(60, { y: (edge + mid) / 2, sx: 0.5, sy: 1.5, opacity: 0.2 }); // through: thin, flickering
  path.put(50, { y: mid, sx: 0.4, sy: 1.62, opacity: 0.75 });
  path.put(60, { y: (mid + far) / 2, sx: 0.5, sy: 1.5, opacity: 0.2 });
  path.put(110, { y: over, sx: 0.8, sy: 1.28 }, 'ease-out'); // out the other side
  path.put(80, { sx: 1.2, sy: 0.82 }); // lands
  path.put(100);
  for (const [ms, rot] of SHAKES) path.put(ms, { rot });
  path.put(roll(r, LANDED));
  return path.leg('cross', to);
}

/**
 * What it does next from where it stands: a wander about its card, or a crossing to a card next door. A creature
 * whose card is no longer among `cards`, or that is no longer inside it, starts afresh from where `spawn` puts it;
 * null when that is nowhere.
 */
export function nextLeg(from: Spot, cards: Card[], body: Body, r: Dice): Leg | null {
  const held = cards.find((c) => c.id === from.card);
  const start = held && within(from.x, from.y, body, held.box) ? from : spawn(cards, body, r);
  if (!start) return null;
  const i = cards.findIndex((c) => c.id === start.card);
  const card = cards[i];
  const places = restingPlaces(card, body);
  const path = trail(start, body);

  const doors = [cards[i - 1], cards[i + 1]].filter((next): next is Card => !!next && passable(card, next, body));
  const better = doors.filter((next) => restful(next, body));
  // With nowhere to rest here it goes next door, whatever is there. Otherwise only to a card it can rest on, and not
  // from where a crossing has just set it down, LANDING past either edge to the px: there it wanders off first.
  if (places.length === 0) {
    if (doors.length === 0) return wander(path, card, places, r);
    return cross(path, card, pick(better.length > 0 ? better : doors, r), body, r);
  }
  const at = room(card, body);
  const justThrough = !!at && (Math.abs(start.y - at.y0 - LANDING) < 1 || Math.abs(at.y1 - start.y - LANDING) < 1);
  if (better.length > 0 && !justThrough && r() < CROSS_ODDS) return cross(path, card, pick(better, r), body, r);
  return wander(path, card, places, r);
}
