// The creature on the course cards: a layer over the list of cards with one small picture in it, placed and moved from
// here. What it does next is lib/skins/critter.ts's to say; this file measures the cards for it and plays what comes
// back. The layer takes no press and assistive tech does not hear of it; where it lies is styles/skins.css.
import { memo, useEffect, useRef, useState } from 'react';
import { loadArt } from '../../lib/skins/art';
import type { SkinId } from '../../lib/skins/calendar';
import { STEP, freeAt, nextLeg, spawn, type Body, type Box, type Card, type Frame, type Leg, type Spot } from '../../lib/skins/critter';
import { ART_SCALE, LAYER_OPACITY } from '../../lib/skins/look';
import { SkinBoundary } from './SkinBoundary';
import { Pic, SETTLE_MS, useLoaded, useSettledSize } from './SkinLayer';
import { useSkin } from './SkinProvider';

/** How long it may be out of sight before it turns up on a card that is in view. */
const AWAY_MS = 3000;
/** What a card shows besides its words: controls, pills and icons. */
const SOLID = 'button, a, input, select, textarea, svg, .tag';
/** Standing on no card: critter.ts answers that with a fresh start. */
const NOWHERE: Spot = { card: '', x: 0, y: 0, flip: false };

interface Point { x: number; y: number }
type Place = Point & { flip: boolean };
/** A card as measured: its element, all of its box, and what critter.ts is told of it, which is the part in view. */
interface Seen { el: HTMLElement; at: Box; card: Card }
/** Where it stands, counted from the corner of the card it is on: wherever that card goes, there it is. */
interface Home { el: HTMLElement; dx: number; dy: number; flip: boolean }
/** A leg under way: the cards it starts and ends on, as they lay when it was planned, and what plays it. */
interface Run { leg: Leg; on: Seen[]; moves: Animation[] }

/** The transform that puts it at a place in a pose: the same three functions each time, so one blends into the next. */
const pose = ({ x, y, flip, sx = 1, sy = 1, rot = 0 }: Place & Partial<Pick<Frame, 'sx' | 'sy' | 'rot'>>) =>
  `translate(${x}px, ${y}px) scale(${flip ? -sx : sx}, ${sy}) rotate(${rot}deg)`;

/** Where a leg has got to after `ms`, each stretch taken as straight and even, which the long ones are. */
function whereAt({ frames }: Leg, ms: number): Place {
  let i = 1;
  while (i < frames.length - 1 && frames[i].at <= ms) i++;
  const from = frames[i - 1], to = frames[i];
  const part = Math.min(1, Math.max(0, (ms - from.at) / (to.at - from.at)));
  return {
    x: Math.round(from.x + (to.x - from.x) * part),
    y: Math.round(from.y + (to.y - from.y) * part),
    flip: part < 0.5 ? from.flip : to.flip,
  };
}

/** The picture's own part in a leg: for as long as a stretch is on foot, it goes up and down in steps. */
function bobOf(leg: Leg): Keyframe[] {
  const keys: Keyframe[] = [];
  const key = (ms: number, up: number) => keys.push({ offset: ms / leg.ms, transform: `translateY(${-up}px)`, easing: 'step-end' });
  leg.frames.forEach((to, i) => {
    if (!to.walking) return;
    const from = leg.frames[i - 1].at;
    if (keys.length === 0 && from > 0) key(0, 0);
    for (let ms = from, half = 0; ms < to.at; ms += STEP.ms / 2, half++) key(ms, half % 2 ? STEP.up : 0);
    key(to.at, 0);
  });
  if (keys.length > 0) key(leg.ms, 0);
  return keys;
}

/** The box of every text run and control of a card, in the list's px; `at` is the card's own box there. */
function busyOf(card: HTMLElement, at: Box): Box[] {
  // Counted from the card as it is drawn: a card still gliding to its place has its words gliding with it.
  const drawn = card.getBoundingClientRect();
  const busy: Box[] = [];
  const add = ({ left, top, width: w, height: h }: DOMRect) => {
    if (w > 0 && h > 0) busy.push({ x: at.x + left - drawn.left, y: at.y + top - drawn.top, w, h });
  };
  for (const el of card.querySelectorAll(SOLID)) if (!el.parentElement?.closest(SOLID)) add(el.getBoundingClientRect());
  const range = document.createRange();
  if (typeof range.getClientRects !== 'function') return busy; // nothing lays text out here
  const words = document.createTreeWalker(card, NodeFilter.SHOW_TEXT);
  for (let node = words.nextNode(); node; node = words.nextNode()) {
    if (!node.nodeValue?.trim() || node.parentElement?.closest(SOLID)) continue;
    range.selectNodeContents(node);
    for (const r of range.getClientRects()) add(r);
  }
  return busy;
}

/**
 * What the creature is made of on the page: the list of cards, the layer over it, the element in that layer which
 * the creature is placed and moved by, and its picture inside that.
 */
interface Stage { list: HTMLElement; layer: HTMLElement; mover: HTMLElement; picture: Element }

/**
 * Puts the creature on the cards of the list and keeps it going; returns what ends it. Whatever goes wrong once this
 * has returned ends it too, and `fail` hears of it.
 */
function roam({ list, layer, mover, picture }: Stage, body: Body, fail: (error: unknown) => void): () => void {
  const scroller = list.closest<HTMLElement>('.rail__scroll');
  const calm = typeof window.matchMedia === 'function' ? window.matchMedia('(prefers-reduced-motion: reduce)') : null;
  /** It keeps still: the student asked for less motion, or this browser cannot play a move. */
  const still = () => calm?.matches === true || typeof mover.animate !== 'function';
  /** Nothing is looked at or begun in a tab nobody sees, or while a card is in the hand; the end of either looks again. */
  const asleep = () => document.visibilityState === 'hidden' || 'dragging' in list.dataset;

  let seen: Seen[] = []; // the cards in view, as last measured
  let home: Home | null = null; // where it stands when it is not on its way; null: it is not there at all
  let run: Run | null = null;
  let settling: ReturnType<typeof setTimeout> | undefined;
  let away: ReturnType<typeof setTimeout> | undefined;
  let over = false;

  function quit() {
    over = true;
    clearTimeout(settling);
    clearTimeout(away);
    for (const move of run?.moves ?? []) move.cancel();
    run = null;
    sizes?.disconnect();
    changes.disconnect();
    scroller?.removeEventListener('scroll', onScroll);
    document.removeEventListener('visibilitychange', onVisibility);
    calm?.removeEventListener('change', onCalm);
  }
  /** What a callback throws ends the creature and goes to `fail`: none of it may reach the planner. */
  const guard = <A extends unknown[]>(callback: (...args: A) => void) => (...args: A) => {
    if (over) return;
    try {
      callback(...args);
    } catch (error) {
      quit();
      fail(error);
    }
  };

  /** Top and bottom of what the rail shows of the list, in the list's px. */
  function shown(): [top: number, bottom: number] {
    if (!scroller) return [-Infinity, Infinity];
    const frame = layer.getBoundingClientRect(), port = scroller.getBoundingClientRect();
    // On a phone the tab bar lies over the scroller's foot; its scroll padding says by how much.
    const covered = parseFloat(getComputedStyle(scroller).scrollPaddingBottom) || 0;
    return [port.top - frame.top, port.bottom - covered - frame.top];
  }
  const inSight = (p: Point) => {
    const [top, bottom] = shown();
    return p.y >= top && p.y + body.h <= bottom;
  };

  /** The cards in view, top to bottom. A card half out of view is, for the creature, the half that shows. */
  function measure(): Seen[] {
    const frame = layer.getBoundingClientRect();
    if (frame.width <= 0 || frame.height <= 0) return []; // the rail is not on screen
    const [top, bottom] = shown();
    const cards: Seen[] = [];
    for (const el of list.children) {
      if (!(el instanceof HTMLElement) || !el.classList.contains('course-card')) continue;
      // Where the layout puts it, not where it is drawn: a card may still be gliding there.
      const at = { x: el.offsetLeft, y: el.offsetTop, w: el.offsetWidth, h: el.offsetHeight };
      const y0 = Math.max(at.y, top), y1 = Math.min(at.y + at.h, bottom);
      if (y1 <= y0) continue;
      cards.push({ el, at, card: { id: String(cards.length), box: { ...at, y: y0, h: y1 - y0 }, busy: busyOf(el, at) } });
    }
    return cards;
  }
  /** Of some cards, the one its middle is on, or nearest to. */
  function under(cards: Seen[], p: Point): Seen | undefined {
    const middle = p.y + body.h / 2;
    const off = ({ at }: Seen) => Math.max(at.y - middle, middle - (at.y + at.h), 0);
    return cards.reduce<Seen | undefined>((best, card) => (best && off(best) <= off(card) ? best : card), undefined);
  }
  const homeOn = (card: Seen | undefined, p: Place): Home | null =>
    card ? { el: card.el, dx: p.x - card.at.x, dy: p.y - card.at.y, flip: p.flip } : null;
  const standing = ({ el, dx, dy, flip }: Home): Place => ({ x: el.offsetLeft + dx, y: el.offsetTop + dy, flip });
  const clock = ({ moves: [path] }: Run) => (typeof path.currentTime === 'number' ? path.currentTime : 0);
  /** Where it is at this moment. */
  const now = (): Place | null => (run ? whereAt(run.leg, clock(run)) : home && standing(home));
  /** Whether what it stands on, or is on its way to, has changed since it was measured; standing, there is no telling. */
  const moved = () => !run || !run.on.every(({ el, at }) =>
    el.parentNode === list && el.offsetLeft === at.x && el.offsetTop === at.y && el.offsetWidth === at.w && el.offsetHeight === at.h);

  function play(leg: Leg) {
    const first = leg.frames[0], last = leg.frames[leg.frames.length - 1];
    const ends = [under(seen, first), seen.find((s) => s.card.id === leg.card)];
    const mine: Run = { leg, on: ends.filter((s): s is Seen => !!s), moves: [] };
    // Under the move it already stands where the move ends: that shows the moment the move is over.
    mover.style.transform = pose(last);
    // A keyframe carries the easing of the stretch that leaves it; a frame, of the one that reaches it.
    const keys = leg.frames.map((f, i) => (
      { offset: f.at / leg.ms, transform: pose(f), opacity: f.opacity, easing: leg.frames[i + 1]?.ease ?? 'linear' }
    ));
    const path = mover.animate(keys, leg.ms);
    mine.moves.push(path);
    const bob = bobOf(leg);
    if (bob.length > 0) mine.moves.push(picture.animate(bob, leg.ms));
    run = mine;
    path.onfinish = guard(() => {
      if (run !== mine) return;
      run = null;
      home = homeOn(mine.on[mine.on.length - 1], last);
      step();
    });
  }

  /** Whatever it was doing, it stops where it has got to, on the card that is under. */
  function halt() {
    if (!run) return;
    const { leg, on, moves } = run;
    const at = whereAt(leg, clock(run));
    run = null;
    home = homeOn(under(on, at), at);
    for (const move of moves) move.cancel();
  }
  /** Its card is still in the list, and still under all of it. */
  const holds = ({ el, dx, dy }: Home) =>
    el.parentNode === list && dx >= 0 && dy >= 0 && dx + body.w <= el.offsetWidth && dy + body.h <= el.offsetHeight;
  /**
   * It stands on its card wherever that now lies, and says whether it does. While its card is not under all of it,
   * it is out of the picture but keeps its place there: a card that is dragged folds away to nothing and opens
   * again. Whether the place is still one is step's to say, once things are quiet.
   */
  function ride(): boolean {
    if (!home || !holds(home)) {
      mover.hidden = true;
      return false;
    }
    mover.style.transform = pose(standing(home));
    return true;
  }
  /** Something has changed under it: it stops, stays with its card, and looks again once things have been quiet. */
  function stop(hide = false) {
    halt();
    if (hide) mover.hidden = true;
    ride();
    later();
  }
  function later() {
    clearTimeout(settling);
    settling = setTimeout(guard(step), SETTLE_MS);
  }

  /** Looks at the cards as they now are, and goes on from where it stands, or is born where there is room. */
  function step() {
    clearTimeout(settling);
    settling = undefined;
    if (run || asleep()) return;
    seen = measure();
    const cards = seen.map((s) => s.card);
    // Things are quiet: a card that is gone, or is not under all of it now, is no place of its any more.
    if (home && !holds(home)) home = null;
    const card = home?.el;
    const host = seen.find((s) => s.el === card);
    const from: Spot | null = home && { card: host?.card.id ?? '', ...standing(home) };

    if (still()) {
      // It keeps its place for as long as that is a free one, and on a card out of sight nothing is asked of it.
      if (!from || (host && !freeAt(from.x, from.y, body, { ...host.card, box: host.at }))) {
        const spot = spawn(cards, body, Math.random);
        home = spot && homeOn(seen.find((s) => s.card.id === spot.card), spot);
      }
      mover.hidden = !ride();
      return;
    }
    if (from && !inSight(from)) {
      watch(); // out of sight it waits: to be scrolled back to, or to have been away long enough
      return;
    }
    const leg = nextLeg(from ?? NOWHERE, cards, body, Math.random);
    if (!leg) {
      home = null;
      mover.hidden = true;
      return;
    }
    // Starting elsewhere than it stood, it has been born again, and shows up the way it first did.
    const [first] = leg.frames;
    if (!mover.hidden && (!from || first.x !== from.x || first.y !== from.y)) {
      mover.hidden = true;
      void mover.offsetWidth; // a picture that has not been out of the page does not fade in again
    }
    mover.hidden = false;
    play(leg);
  }

  /** Out of sight for AWAY_MS, it turns up on a card that is in view; scrolled back to sooner, it goes on. */
  function watch() {
    if (still() || asleep()) return;
    const at = now();
    if (!at) return;
    if (inSight(at)) {
      clearTimeout(away);
      away = undefined;
      if (!run && settling === undefined) later();
      return;
    }
    away ??= setTimeout(guard(() => {
      away = undefined;
      const at = now();
      if (still() || asleep() || !at) return;
      if (inSight(at)) return watch(); // it is back in sight with no scroll to say so: it goes on
      halt();
      home = null;
      mover.hidden = true;
      step();
    }), AWAY_MS);
  }

  const sizes = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(guard(() => {
    if (!asleep() && moved()) stop();
  }));
  /** The layer is as large as the list, and has no box where the rail does not show; the cards are what it walks on. */
  function watchSizes() {
    sizes?.disconnect();
    sizes?.observe(layer);
    for (const el of list.children) if (el.classList.contains('course-card')) sizes?.observe(el);
  }
  // A card in the hand, and cards that came, went or changed places: the list folds, springs and settles for a
  // while, and the creature is out of the picture until that is over.
  const changes = new MutationObserver(guard((records: MutationRecord[]) => {
    const cards = records.some((r) => r.type === 'childList');
    if (cards) watchSizes();
    if ('dragging' in list.dataset) stop(true); // nothing begins before the card is let go
    else if (!cards) later(); // it has been let go
    else if (!asleep() && moved()) stop(true);
  }));
  const onScroll = guard(() => {
    if (run || home) watch();
    else later(); // it had nowhere to be: perhaps there is somewhere now
  });
  const onVisibility = guard(() => {
    if (document.visibilityState === 'hidden') {
      for (const move of run?.moves ?? []) move.pause();
      clearTimeout(away);
      away = undefined;
      return;
    }
    for (const move of run?.moves ?? []) move.play();
    if (!asleep() && moved()) stop();
    watch();
  });
  const onCalm = guard(() => stop());

  changes.observe(list, { childList: true, attributes: true, attributeFilter: ['data-dragging'] });
  watchSizes();
  scroller?.addEventListener('scroll', onScroll, { passive: true });
  document.addEventListener('visibilitychange', onVisibility);
  calm?.addEventListener('change', onCalm);
  guard(step)();
  return quit;
}

/** Memoised: its host renders every minute, and nothing in here depends on that. */
const Critter = memo(function Critter({ skin }: { skin: SkinId }) {
  const layer = useRef<HTMLDivElement>(null);
  const mover = useRef<HTMLDivElement>(null);
  const size = useSettledSize(layer);
  // Nothing is fetched for a rail that does not show: a pane behind another tab, a forced palette, a list with no cards.
  const critter = useLoaded(loadArt, skin, !!size && size.w > 0 && size.h > 0)?.critter;
  const [, crash] = useState(null);
  useEffect(() => {
    const list = layer.current?.parentElement, picture = mover.current?.firstElementChild;
    if (!critter || !layer.current || !mover.current || !list || !picture) return;
    const body: Body = { w: critter.px.w * ART_SCALE, h: critter.px.h * ART_SCALE, faces: critter.faces };
    // What goes wrong in a timer or an observer is thrown again in a render, where the boundary can catch it.
    return roam({ list, layer: layer.current, mover: mover.current, picture }, body, (error) => crash(() => { throw error; }));
  }, [critter]);

  return (
    <div ref={layer} className="skincritter" aria-hidden="true" style={{ opacity: LAYER_OPACITY.critter }}>
      {/* Hidden until it has somewhere to stand: showing and hiding it from then on is roam's. */}
      {critter && <div ref={mover} className="skincritter__body" hidden><Pic px={critter.px} /></div>}
    </div>
  );
});

/**
 * The skin's creature, on the course cards of the list this is the last child of; nothing at all without a
 * SkinProvider or with the skin off.
 */
export function SkinCritter(): JSX.Element | null {
  const state = useSkin();
  if (!state?.skin) return null;
  // Keyed by skin: another skin, another creature, whatever became of the last.
  return (
    <SkinBoundary key={state.skin}>
      <Critter skin={state.skin} />
    </SkinBoundary>
  );
}
