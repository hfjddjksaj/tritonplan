/**
 * `SkinCritter` under jsdom, which lays nothing out and plays no animation: the rail's boxes are the ones `rail`
 * describes (cards stacked 12 px apart, each with a title along its top and a button across its foot), sizes are
 * reported by hand the way a browser's observer would, and `Element.animate`, where a test installs it, hands back an
 * animation the test finishes itself. The dice are `Math.random`, seeded here. The art is the real winter art.
 */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, StrictMode } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { sharedController } from '../../hooks/sharedController';
import { makeClashPlan } from '../../lib/fixtures';
import { loadArt } from '../../lib/skins/art';
import { rng } from '../../lib/skins/art/px';
import { art as spring } from '../../lib/skins/art/spring';
import { art as winter } from '../../lib/skins/art/winter';
import { freeAt, type Body, type Box, type Card } from '../../lib/skins/critter';
import { LAYER_OPACITY } from '../../lib/skins/look';
import { createPrefsStore, fixedPrefsStore, type PrefsStore } from '../../lib/skins/store';
import { CoursePanel } from '../CoursePanel';
import { SkinCritter } from './SkinCritter';
import { SkinProvider } from './SkinProvider';

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

// The registry as it is, with one switch: the chunk cannot be fetched.
const chunk = vi.hoisted(() => ({ lost: false }));
vi.mock('../../lib/skins/art', async (importOriginal) => {
  const real = await importOriginal<typeof import('../../lib/skins/art')>();
  const load: typeof real.loadArt = async (skin) => {
    if (chunk.lost) throw new TypeError('Failed to fetch dynamically imported module');
    return real.loadArt(skin);
  };
  return { ...real, loadArt: vi.fn(load) };
});

/** The snowman, at twice its art size. */
const BODY: Body = { w: 24, h: 32, faces: 1 };
const GAP = 12, WIDE = 300, TALL = 150;

/**
 * The rail as a browser would lay it out. The list of cards is `WIDE` across and starts at (16, `top` - `scroll`) of
 * the window; the scroller's box starts 12 px above the unscrolled list and is `window` high, less what `covered`
 * says lies over its foot. A card in `gliding` is drawn that many px below where the layout has put it, as one is
 * while it slides to a new place.
 */
const rail = {
  shown: true, top: 100, scroll: 0, window: 600, covered: 0,
  heights: new Map<string, number>(), gliding: new Map<string, number>(),
};
const rect = (left: number, top: number, width: number, height: number): DOMRect =>
  ({ x: left, y: top, left, top, width, height, right: left + width, bottom: top + height, toJSON: () => ({}) }) as DOMRect;
const NONE = rect(0, 0, 0, 0);
const cardsOf = (list: Element) => [...list.children].filter((el): el is HTMLElement => el.classList.contains('course-card'));
const tall = (card: Element) => rail.heights.get((card as HTMLElement).dataset.courseId!) ?? TALL;
/** A card's box in the list's own px: wherever the cards before it leave it. */
function boxOf(card: Element): Box {
  let y = 0;
  for (const before of cardsOf(card.parentElement!)) {
    if (before === card) break;
    y += tall(before) + GAP;
  }
  return { x: 0, y, w: WIDE, h: tall(card) };
}
const listTall = (list: Element) => cardsOf(list).reduce((sum, c) => sum + tall(c) + GAP, 0);
/** The words and the button of a card, in the list's own px. */
const titleOf = (card: Element): Box => ({ x: 14, y: boxOf(card).y + 12, w: 120, h: 18 });
const buttonOf = (card: Element): Box => ({ x: 0, y: boxOf(card).y + tall(card) - 40, w: WIDE, h: 30 });
const inWindow = (b: Box) => rect(16 + b.x, rail.top - rail.scroll + b.y, b.w, b.h);
/** A part of a card, where it is drawn in the window. */
const drawn = (card: Element, part: Box) =>
  inWindow({ ...part, y: part.y + (rail.gliding.get((card as HTMLElement).dataset.courseId!) ?? 0) });

function rectOf(el: Element): DOMRect {
  if (!rail.shown) return NONE;
  if (el.classList.contains('rail__scroll')) return rect(0, rail.top - 12, 332, rail.window);
  if (el.classList.contains('skincritter')) return inWindow({ x: 0, y: 0, w: WIDE, h: listTall(el.parentElement!) });
  if (el.classList.contains('course-card')) return drawn(el, boxOf(el));
  const card = el.closest('.course-card');
  if (card && el.tagName === 'BUTTON') return drawn(card, buttonOf(card));
  return NONE;
}
function textRects(this: Range): DOMRect[] {
  const card = this.startContainer.parentElement?.closest('.course-card');
  return card && rail.shown ? [drawn(card, titleOf(card))] : [];
}

/** A card as critter.ts is to see it, for asking where it is free. */
function seenAs(card: Element): Card {
  return { id: (card as HTMLElement).dataset.courseId!, box: boxOf(card), busy: [titleOf(card), buttonOf(card)] };
}

const watchers = new Set<FakeResizeObserver>();
class FakeResizeObserver {
  private targets = new Set<Element>();
  constructor(private cb: ResizeObserverCallback) {
    watchers.add(this);
  }
  report(only?: Element) {
    const entries = [...this.targets].filter((t) => !only || t === only)
      .map((target) => ({ target, contentRect: rectOf(target) }) as unknown as ResizeObserverEntry);
    if (entries.length) this.cb(entries, this as unknown as ResizeObserver);
  }
  observe(target: Element) {
    this.targets.add(target);
    if (rectOf(target).height > 0) this.report(target); // a browser reports the first size itself, unless the box is empty
  }
  unobserve(target: Element) {
    this.targets.delete(target);
  }
  disconnect() {
    this.targets.clear();
  }
  /** Still watching something; and something that is no longer in the page. */
  get busy() { return this.targets.size > 0; }
  get stale() { return [...this.targets].some((target) => !target.isConnected); }
}
/** What a browser's observers say once the layout has changed. */
const resized = () => act(() => watchers.forEach((w) => w.report()));

interface Played { offset: number; transform: string; opacity?: number; easing: string }
class FakeAnimation {
  currentTime: number | null = 0;
  playState: 'running' | 'paused' | 'finished' | 'idle' = 'running';
  onfinish: (() => void) | null = null;
  constructor(readonly target: Element, readonly keyframes: Played[], readonly ms: number) {}
  pause() { this.playState = 'paused'; }
  play() { this.playState = 'running'; }
  cancel() { this.playState = 'idle'; this.currentTime = null; }
  /** The move runs out, as it would by itself, and with it whatever else was started for as long at the same moment. */
  finish() {
    const i = played.indexOf(this);
    const together = played.filter((a, j) => a.playState === 'running' && a.ms === this.ms && Math.abs(j - i) <= 1);
    for (const a of together) Object.assign(a, { currentTime: a.ms, playState: 'finished' });
    act(() => together.forEach((a) => a.onfinish?.()));
  }
}
let played: FakeAnimation[] = [];
/** Gives every element an `animate` that plays nothing and remembers what it was asked for. */
function canAnimate() {
  Object.defineProperty(Element.prototype, 'animate', {
    configurable: true,
    value(this: Element, keyframes: Played[], ms: number) {
      const animation = new FakeAnimation(this, keyframes, ms);
      played.push(animation);
      return animation;
    },
  });
}

interface Query { matches: boolean; heard: Set<() => void> }
let reduced: Query;
/** The student turns "reduce motion" on or off while the page is open. */
function reduceMotion(on: boolean) {
  reduced.matches = on;
  act(() => reduced.heard.forEach((hear) => hear()));
}

/**
 * From here on, counts what watches, listens and waits, for a test to see that nothing is left behind: observers
 * with something still to watch, listeners for the events a creature hears of, timers not yet run (faked ones).
 */
function tally() {
  const heard = new Map<string, Set<unknown>>();
  const add = EventTarget.prototype.addEventListener, remove = EventTarget.prototype.removeEventListener;
  vi.spyOn(EventTarget.prototype, 'addEventListener').mockImplementation(function (this: EventTarget, ...args) {
    heard.set(args[0], (heard.get(args[0]) ?? new Set()).add(args[1]));
    return add.apply(this, args);
  });
  vi.spyOn(EventTarget.prototype, 'removeEventListener').mockImplementation(function (this: EventTarget, ...args) {
    heard.get(args[0])?.delete(args[1]);
    return remove.apply(this, args);
  });
  const mutations = new Set<MutationObserver>();
  const observe = MutationObserver.prototype.observe, disconnect = MutationObserver.prototype.disconnect;
  vi.spyOn(MutationObserver.prototype, 'observe').mockImplementation(function (this: MutationObserver, ...args) {
    mutations.add(this);
    return observe.apply(this, args);
  });
  vi.spyOn(MutationObserver.prototype, 'disconnect').mockImplementation(function (this: MutationObserver) {
    mutations.delete(this);
    return disconnect.call(this);
  });
  return () => ({
    sizes: [...watchers].filter((w) => w.busy).length,
    stale: [...watchers].some((w) => w.stale),
    mutations: mutations.size,
    visibility: heard.get('visibilitychange')?.size ?? 0,
    scroll: heard.get('scroll')?.size ?? 0,
    motion: reduced.heard.size,
    timers: vi.isFakeTimers() ? vi.getTimerCount() : 0,
  });
}

const painted = new WeakMap<HTMLCanvasElement, { data: Uint8ClampedArray; width: number; height: number }>();
class FakeImageData {
  constructor(readonly data: Uint8ClampedArray, readonly width: number, readonly height: number) {}
}

const jan20 = () => new Date(2027, 0, 20);
/** The stylesheet as written: jsdom applies none, and Vitest hands an imported one over empty. */
const sheet = readFileSync(join(import.meta.dirname, '../../styles/skins.css'), 'utf8');
/** What it declares for a selector, wherever that stands in a rule's list of them. */
function declared(selector: string): string {
  return [...sheet.replace(/\/\*[\s\S]*?\*\//g, '').matchAll(/([^{}]+)\{([^{}]*)\}/g)]
    .filter(([, selectors]) => selectors.split(',').some((one) => one.trim() === selector))
    .map(([, , rule]) => rule)
    .join('\n');
}

let container: HTMLDivElement;
let root: Root;

beforeEach(() => {
  chunk.lost = false;
  vi.mocked(loadArt).mockClear();
  Object.assign(rail, { shown: true, top: 100, scroll: 0, window: 600, covered: 0 });
  rail.heights.clear();
  rail.gliding.clear();
  watchers.clear();
  played = [];
  reduced = { matches: false, heard: new Set() };
  vi.stubGlobal('ResizeObserver', FakeResizeObserver);
  vi.stubGlobal('ImageData', FakeImageData);
  vi.stubGlobal('matchMedia', (media: string) => {
    const asks = media === '(prefers-reduced-motion: reduce)';
    return {
      media,
      get matches() { return asks && reduced.matches; },
      addEventListener: (_: string, hear: () => void) => { if (asks) reduced.heard.add(hear); },
      removeEventListener: (_: string, hear: () => void) => { reduced.heard.delete(hear); },
    };
  });
  const context = function (this: HTMLCanvasElement) {
    return { putImageData: (image: FakeImageData) => painted.set(this, image) };
  };
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockImplementation(context as unknown as HTMLCanvasElement['getContext']);
  vi.spyOn(Element.prototype, 'getBoundingClientRect').mockImplementation(function (this: Element) { return rectOf(this); });
  Object.defineProperty(Range.prototype, 'getClientRects', { configurable: true, value: textRects });
  const laidOut = (side: keyof Box) => function (this: HTMLElement) {
    return rail.shown && this.classList.contains('course-card') ? boxOf(this)[side] : 0;
  };
  vi.spyOn(HTMLElement.prototype, 'offsetLeft', 'get').mockImplementation(laidOut('x'));
  vi.spyOn(HTMLElement.prototype, 'offsetTop', 'get').mockImplementation(laidOut('y'));
  vi.spyOn(HTMLElement.prototype, 'offsetWidth', 'get').mockImplementation(laidOut('w'));
  vi.spyOn(HTMLElement.prototype, 'offsetHeight', 'get').mockImplementation(laidOut('h'));
  vi.spyOn(Math, 'random').mockImplementation(rng(5));
  const computed = window.getComputedStyle.bind(window);
  const scrollerStyle = () => ({ scrollPaddingBottom: rail.covered ? `${rail.covered}px` : 'auto' }) as CSSStyleDeclaration;
  vi.spyOn(window, 'getComputedStyle')
    .mockImplementation((el: Element) => (el.classList.contains('rail__scroll') ? scrollerStyle() : computed(el)));
  container = document.createElement('div');
  document.body.appendChild(container);
  root = createRoot(container);
});
afterEach(() => {
  act(() => root.unmount());
  container.remove();
  delete (Element.prototype as { animate?: unknown }).animate;
  delete (Range.prototype as { getClientRects?: unknown }).getClientRects;
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

function Rail({ ids }: { ids: string[] }) {
  return (
    <aside className="rail">
      <div className="rail__scroll">
        <div className="rail__cards">
          {ids.map((id) => (
            <section key={id} className="course-card" data-course-id={id}>
              <span className="course-card__code">{id}</span>
              <button type="button">Section</button>
            </section>
          ))}
          <SkinCritter />
        </div>
      </div>
    </aside>
  );
}
function show(ids: string[], store: PrefsStore = fixedPrefsStore({ skin: 'winter' })) {
  act(() => root.render(<SkinProvider store={store} seed={7} now={jan20}><Rail ids={ids} /></SkinProvider>));
}
/** One turn of the event loop, with whatever React and the page's observers have to do in it. */
const turn = () => act(async () => { await new Promise((r) => setTimeout(r, 5)); });
/** Waits for what a dynamic import brings: how many turns that takes is not ours to know. */
async function until(arrived: () => unknown) {
  for (let i = 0; i < 400 && !arrived(); i++) await turn();
}
/** Long enough for a request that was going to be made, or answered, to have been. */
async function aWhile() {
  for (let i = 0; i < 4; i++) await turn();
}
/** What the page's mutation observers have queued, delivered. */
const noticed = () => act(async () => {});
const wait = (ms: number) => act(() => { vi.advanceTimersByTime(ms); });

const list = () => container.querySelector<HTMLElement>('.rail__cards')!;
const layer = () => container.querySelector<HTMLElement>('.skincritter');
const body = () => container.querySelector<HTMLElement>('.skincritter__body');
const cardEl = (id: string) => container.querySelector<HTMLElement>(`[data-course-id="${id}"]`)!;
const out = () => !!body() && !body()!.hidden;

interface Pose { x: number; y: number; sx: number; sy: number; rot: number }
function read(transform: string): Pose {
  const m = /^translate\((-?[\d.]+)px, (-?[\d.]+)px\) scale\((-?[\d.]+), (-?[\d.]+)\) rotate\((-?[\d.]+)deg\)$/.exec(transform);
  if (!m) throw new Error(`not a pose: "${transform}"`);
  const [x, y, sx, sy, rot] = m.slice(1).map(Number);
  return { x, y, sx, sy, rot };
}
/** Where it stands, by its own element. */
const where = () => read(body()!.style.transform);
const underWay = (a: FakeAnimation) => a.playState === 'running' || a.playState === 'paused';
/** The move under way: the creature's, and its picture's part in it. */
const path = () => played.find((a) => a.target === body() && underWay(a));
const bob = () => played.find((a) => a.target === body()!.firstElementChild && underWay(a));
const frames = (a: FakeAnimation) =>
  a.keyframes.map((k) => ({ ...read(k.transform), at: Math.round(k.offset * a.ms), opacity: k.opacity, easing: k.easing }));
const crossing = (a: FakeAnimation) => a.keyframes.some((k) => k.opacity === 0.75);
/** The card a spot is wholly on, if any. */
const cardUnder = (p: { x: number; y: number }) => cardsOf(list()).find((c) => {
  const b = boxOf(c);
  return p.x >= b.x && p.y >= b.y && p.x + BODY.w <= b.x + b.w && p.y + BODY.h <= b.y + b.h;
});
const free = (p: { x: number; y: number }) => {
  const on = cardUnder(p);
  return !!on && freeAt(p.x, p.y, BODY, seenAs(on));
};
/** Lets moves run out until one is a crossing; fails after a hundred. */
function untilCrossing(): FakeAnimation {
  for (let i = 0; i < 100; i++) {
    const move = path()!;
    if (crossing(move)) return move;
    move.finish();
  }
  throw new Error('it never set off for the card next door');
}
/** Stops the clock of the move under way at its frame `i`. */
function stopAt(move: FakeAnimation, i: number) {
  move.currentTime = frames(move)[i].at;
  return frames(move)[i];
}

async function born(ids = ['A', 'B', 'C']) {
  show(ids);
  await until(out);
  vi.useFakeTimers();
}

/**
 * What lib/card-reorder.ts does to the list for a drag of `card`: it marks the list, folds the slot the card left
 * until it is shut, and after the drop (the mark gone, the cards in the order `dropped`, or as they were for null)
 * lets the slot spring open again over a few frames. `held` runs while the card is in the hand.
 */
async function drag(card: HTMLElement, dropped: string[] | null, held: () => void = () => {}) {
  const id = card.dataset.courseId!, full = tall(card);
  const slot = (open: number) => {
    rail.heights.set(id, full * open);
    resized();
    wait(16);
  };
  list().dataset.dragging = '';
  await noticed();
  [0.6, 0.2, 0].forEach(slot);
  held();
  delete list().dataset.dragging;
  if (dropped) show(dropped);
  await noticed();
  [0.1, 0.4, 0.8, 1].forEach(slot);
}

describe('SkinCritter', () => {
  it('renders nothing without a skin or without cards, and never throws when cards unmount mid-leg', async () => {
    canAnimate();
    act(() => root.render(<Rail ids={['A', 'B']} />)); // nobody provides a skin
    expect(layer()).toBeNull();
    show(['A', 'B'], fixedPrefsStore({ skin: 'off' }));
    await aWhile();
    expect(layer()).toBeNull();

    show([]); // a skin, and a list with nothing in it: no box, so nothing is fetched and nothing drawn
    await aWhile();
    expect(layer()!.innerHTML).toBe('');
    expect(loadArt).not.toHaveBeenCalled();

    show(['A', 'B']);
    resized();
    await until(out);
    expect(path()).toBeDefined();
    vi.useFakeTimers();

    show([]); // every card goes while it walks
    await noticed();
    expect(out()).toBe(false);
    expect(played.every((a) => a.playState === 'idle')).toBe(true);
    wait(60_000);
    expect(out()).toBe(false);
    expect(layer()).not.toBeNull(); // nothing went wrong: it is only waiting for somewhere to be

    show(['A', 'B']); // cards again, and it is born again
    resized();
    await noticed();
    wait(200);
    expect(out()).toBe(true);
    const move = path()!;
    expect(free(frames(move)[0])).toBe(true);
    act(() => root.unmount()); // the rail itself goes mid-leg
    expect(move.playState).toBe('idle');
    wait(60_000);
    root = createRoot(container);
  });

  /** Leaves the creature waiting on two timers: for the list to come to rest, and to turn up where it can be seen. */
  async function busyWaiting(show: () => void) {
    show(); // a course is put in front of the others: its card moves
    await noticed();
    rail.scroll = 900; // and the rail is scrolled past all of them
    act(() => { container.querySelector('.rail__scroll')!.dispatchEvent(new Event('scroll')); });
  }

  it('when the rail goes, nothing of the creature is left watching, listening or waiting', async () => {
    canAnimate();
    const left = tally();
    await born();
    expect(left()).toMatchObject({ sizes: 2, stale: false, mutations: 1, scroll: 1, motion: 1, timers: 0 });
    await busyWaiting(() => show(['Z', 'A', 'B', 'C']));
    expect(left().timers).toBe(2);
    act(() => root.unmount());
    expect(left()).toEqual({ sizes: 0, stale: false, mutations: 0, visibility: 0, scroll: 0, motion: 0, timers: 0 });
    expect(played.every((a) => a.playState === 'idle')).toBe(true);
    root = createRoot(container);
  });

  it('when the skin changes, the creature goes with all it had started and the new skin\'s is born', async () => {
    canAnimate();
    const left = tally();
    const store = createPrefsStore({ initial: { skin: 'winter' }, send: async () => true });
    try {
      show(['A', 'B', 'C'], store);
      await until(out);
      vi.useFakeTimers();
      const snowman = { body: body()!, alive: left() };
      expect(snowman.alive).toMatchObject({ sizes: 2, mutations: 1, visibility: 2, scroll: 1, motion: 1 });
      await busyWaiting(() => show(['Z', 'A', 'B', 'C'], store));
      expect(left().timers).toBe(2);

      act(() => store.set({ skin: 'spring' }));
      expect(snowman.body.isConnected).toBe(false);
      expect(played.every((a) => a.playState === 'idle')).toBe(true);
      // What is left is the new layer waiting for its picture (it watches its size, and the page for a lost chunk)
      // and the store's save: no observer, listener or timer of the snowman's.
      expect(left()).toEqual({ sizes: 1, stale: false, mutations: 0, visibility: 2, scroll: 0, motion: 0, timers: 1 });
      wait(60_000);
      expect(played.every((a) => a.playState === 'idle')).toBe(true);

      vi.useRealTimers();
      rail.scroll = 0;
      await until(out);
      const picture = body()!.querySelector('canvas')!;
      expect(body()).not.toBe(snowman.body);
      expect([picture.width, picture.height, picture.style.width, picture.style.height]).toEqual([13, 11, '26px', '22px']);
      expect(painted.get(picture)).toEqual({ data: spring.critter.px.rgba(), width: 13, height: 11 });
      expect(path()!.target).toBe(body());
      const bunny: Body = { w: 26, h: 22, faces: -1 }, start = frames(path()!)[0];
      expect(cardsOf(list()).some((card) => freeAt(start.x, start.y, bunny, seenAs(card)))).toBe(true);
      const { timers: _then, ...then } = snowman.alive;
      expect(left()).toMatchObject(then); // one creature's worth again, not two
    } finally {
      store.dispose();
    }
  });

  it('is aria-hidden and takes no pointer events', async () => {
    canAnimate();
    show(['A', 'B']);
    await until(out);
    expect(layer()!.getAttribute('aria-hidden')).toBe('true');
    expect(layer()!.querySelector('button, a, input, [tabindex], [role]')).toBeNull();
    expect(declared('.skincritter')).toMatch(/pointer-events:\s*none/);
    // one layer over the cards, laid on them as the last thing in their list
    expect(list().lastElementChild).toBe(layer());
    expect(declared('.skincritter')).toMatch(/position:\s*absolute/);
    expect(declared('.skincritter')).toMatch(/inset:\s*0/);
    // one picture in it: twice its art size, hard-edged, faded as a group
    const pictures = [...layer()!.querySelectorAll('canvas')];
    expect(pictures).toHaveLength(1);
    const [picture] = pictures;
    expect(picture.parentElement).toBe(body());
    expect([picture.width, picture.height, picture.style.width, picture.style.height]).toEqual([12, 16, '24px', '32px']);
    expect(painted.get(picture)).toEqual({ data: winter.critter.px.rgba(), width: 12, height: 16 });
    expect(layer()!.style.opacity).toBe(String(LAYER_OPACITY.critter));
    expect(declared('.skincritter canvas')).toMatch(/image-rendering:\s*pixelated/);
  });

  it('stands still where Element.animate is missing', async () => {
    show(['A', 'B']);
    await until(out);
    const spot = where();
    expect(free(spot)).toBe(true);
    expect([spot.sx, spot.sy, spot.rot]).toEqual([1, 1, 0]);
    vi.useFakeTimers();
    wait(60_000);
    expect(where()).toEqual(spot);
    expect(out()).toBe(true);
  });

  it('is born on a free spot of a card in view, and plays one leg after another', async () => {
    canAnimate();
    rail.window = 340; // room for two cards of the six, and a sliver of the third
    await born(['A', 'B', 'C', 'D', 'E', 'F']);
    let move = path()!;
    const first = frames(move);
    expect(free(first[0])).toBe(true);
    expect(['A', 'B']).toContain(cardUnder(first[0])!.dataset.courseId);
    expect(first[0]).toMatchObject({ at: 0, sx: 1, sy: 1, rot: 0, opacity: 1 });

    for (let i = 0; i < 60; i++) {
      const was = frames(move);
      const end = was[was.length - 1];
      expect(where()).toMatchObject({ x: end.x, y: end.y }); // under the move, it already stands where the move ends
      expect(['A', 'B']).toContain(cardUnder(end)!.dataset.courseId); // never on a card out of view, or one all but out of it
      if (!crossing(move)) expect(free(end)).toBe(true);
      move.finish();
      const next = path()!;
      expect(next).not.toBe(move);
      expect(frames(next)[0]).toMatchObject({ at: 0, x: end.x, y: end.y, rot: 0, opacity: 1 }); // and goes on from there
      move = next;
    }
    expect(played.some(crossing)).toBe(true);
  });

  it('plays a leg with transforms and opacity alone, and bobs its picture for as long as it walks', async () => {
    canAnimate();
    await born();
    for (let i = 0; i < 30; i++) {
      const move = path()!;
      expect(move.ms).toBeGreaterThanOrEqual(400);
      for (const k of move.keyframes) expect(Object.keys(k).sort()).toEqual(['easing', 'offset', 'opacity', 'transform']);
      expect(move.keyframes[0].offset).toBe(0);
      expect(move.keyframes[move.keyframes.length - 1].offset).toBe(1);
      const steps = frames(move);
      // a walk is a stretch that changes place at walking pace: 24 px a second, or less over a few px
      const walks = steps.flatMap((to, j) => {
        const from = steps[j - 1];
        if (!from || (to.x === from.x && to.y === from.y)) return [];
        const pace = (Math.hypot(to.x - from.x, to.y - from.y) / (to.at - from.at)) * 1000;
        if (pace >= 24.5) return [];
        // the snowman is drawn looking right: mirrored, it looks the way it walks to the left
        if (Math.abs(to.x - from.x) > 3) expect([from.sx, to.sx]).toEqual([Math.sign(to.x - from.x), Math.sign(to.x - from.x)]);
        return [[from.at, to.at]];
      });
      const picture = bob();
      if (walks.length === 0) {
        expect(picture).toBeUndefined();
      } else {
        expect(picture!.ms).toBe(move.ms);
        const ups = picture!.keyframes.map((k) => ({ at: Math.round(k.offset * picture!.ms), up: k.transform, easing: k.easing }));
        for (const k of ups) expect(k.easing).toBe('step-end');
        for (const k of picture!.keyframes) expect(Object.keys(k).sort()).toEqual(['easing', 'offset', 'transform']);
        // down, up 2 px at half of each 440 ms step, and down again where a walk ends
        const down = 'translateY(0px)', up = 'translateY(-2px)';
        const want = [{ at: 0, up: down }];
        for (const [from, to] of walks) {
          for (let t = from, half = 0; t < to; t += 220, half++) want.push({ at: t, up: half % 2 ? up : down });
          want.push({ at: to, up: down });
        }
        want.push({ at: move.ms, up: down });
        const once = want.filter((k, j) => j === 0 || k.at !== want[j - 1].at || k.up !== want[j - 1].up); // a walk from the start
        expect(ups.map(({ at, up }) => ({ at, up }))).toEqual(once);
      }
      move.finish();
    }
  });

  it('hands every stretch of a crossing its pose and its easing', async () => {
    canAnimate();
    await born();
    const move = untilCrossing();
    const tail = frames(move).slice(-22); // from the look at the divider to the rest on the far side
    const squash = tail.map((k) => [Math.abs(k.sx), k.sy]);
    expect(squash).toEqual([
      [1, 1], [1, 1], [1.2, 0.72], [0.97, 1.04], [1, 1], [1.28, 0.64], [0.95, 1.06], [1, 1], [0.76, 1.32],
      [0.5, 1.5], [0.4, 1.62], [0.5, 1.5], [0.8, 1.28], [1.2, 0.82], [1, 1], [1, 1], [1, 1], [1, 1], [1, 1], [1, 1], [1, 1], [1, 1],
    ]);
    expect(tail.map((k) => k.opacity)).toEqual([1, 1, 1, 1, 1, 1, 1, 1, 1, 0.2, 0.75, 0.2, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1]);
    expect(tail.map((k) => k.rot)).toEqual([0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, -12, 11, -9, 7, -4, 0, 0]);
    // a keyframe carries the easing of the stretch that leaves it
    const easeIn = 'ease-in', easeOut = 'ease-out', even = 'linear';
    expect(tail.map((k) => k.easing)).toEqual([
      easeIn, even, easeOut, easeIn, even, easeOut, even, easeIn, even, even, even, easeOut,
      even, even, even, even, even, even, even, even, even, even,
    ]);
    expect(new Set(tail.map((k) => Math.sign(k.sx))).size).toBe(1); // it does not turn on its way through
  });

  it('under StrictMode, which runs every effect twice, one creature is on its way', async () => {
    canAnimate();
    act(() => root.render(
      <StrictMode>
        <SkinProvider store={fixedPrefsStore({ skin: 'winter' })} seed={7} now={jan20}><Rail ids={['A', 'B']} /></SkinProvider>
      </StrictMode>,
    ));
    await until(out);
    const moving = played.filter((a) => a.target === body() && a.playState === 'running');
    expect(moving).toHaveLength(1);
    expect(free(frames(moving[0])[0])).toBe(true);
    moving[0].finish();
    expect(played.filter((a) => a.target === body() && a.playState === 'running')).toHaveLength(1);
  });

  it('goes by where the layout has put a card, while the card is still drawn sliding there', async () => {
    canAnimate();
    rail.gliding.set('B', 70).set('C', -45); // a moment after a reorder
    await born();
    for (let i = 0; i < 60; i++) {
      const move = path()!;
      const steps = frames(move);
      const end = steps[steps.length - 1];
      expect(cardUnder(steps[0])).toBeDefined();
      expect(cardUnder(end)).toBeDefined();
      if (!crossing(move)) expect(free(end)).toBe(true); // by the boxes the cards are coming to rest in
      move.finish();
    }
    const visited = played.filter((a) => a.target === body()).map((a) => cardUnder(frames(a)[0])!.dataset.courseId);
    expect(new Set(visited)).toEqual(new Set(['A', 'B', 'C']));
  });

  it('measures again before each leg', async () => {
    canAnimate();
    await born(['A']);
    const text = vi.spyOn(Range.prototype, 'getClientRects');
    path()!.finish();
    expect(text).toHaveBeenCalled();
    // The card has since grown a block of text over the left half of where the creature rested.
    const block: Box = { x: 0, y: 32, w: 150, h: 70 };
    const withBlock = function (this: Range) { return [...textRects.call(this), inWindow(block)]; };
    text.mockImplementation(withBlock as unknown as Range['getClientRects']);
    const card = (): Card => ({ ...seenAs(cardEl('A')), busy: [...seenAs(cardEl('A')).busy, block] });
    path()!.finish(); // the leg under way was planned before that; the ones after it know
    for (let i = 0; i < 30; i++) {
      const steps = frames(path()!);
      const end = steps[steps.length - 1];
      expect(freeAt(end.x, end.y, BODY, card())).toBe(true);
      path()!.finish();
    }
  });

  it('pauses while the tab is hidden', async () => {
    canAnimate();
    await born();
    const visibility = vi.spyOn(document, 'visibilityState', 'get').mockReturnValue('visible');
    const pageIs = (state: DocumentVisibilityState) => {
      visibility.mockReturnValue(state);
      act(() => { document.dispatchEvent(new Event('visibilitychange')); });
    };
    while (!bob()) path()!.finish(); // a leg with a walk in it: there are two animations to hold
    const move = path()!, picture = bob()!;
    pageIs('hidden');
    expect([move.playState, picture.playState]).toEqual(['paused', 'paused']);
    wait(60_000);
    expect(path()).toBe(move); // nothing new was started
    pageIs('visible');
    expect([move.playState, picture.playState]).toEqual(['running', 'running']);
    wait(1000);
    expect(path()).toBe(move); // it goes on with the move it was in the middle of

    // Cards that change while nobody looks are looked at when somebody does.
    const at = stopAt(move, 0);
    const on = cardUnder(at)!;
    const before = boxOf(on).y;
    pageIs('hidden');
    show(['Z', 'A', 'B', 'C']); // a sync from another device puts a course in front
    await noticed();
    resized();
    wait(1000);
    expect(move.playState).toBe('paused');
    pageIs('visible');
    expect(move.playState).toBe('idle');
    expect(where()).toMatchObject({ x: at.x, y: at.y + boxOf(on).y - before });
    wait(200);
    expect(frames(path()!)[0]).toMatchObject({ x: at.x, y: at.y + boxOf(on).y - before });
  });

  it('is born when a tab that was hidden from the start is shown', async () => {
    canAnimate();
    const visibility = vi.spyOn(document, 'visibilityState', 'get').mockReturnValue('hidden');
    show(['A', 'B']);
    await until(body);
    await aWhile();
    expect(out()).toBe(false);
    expect(played).toEqual([]);
    vi.useFakeTimers();
    visibility.mockReturnValue('visible');
    act(() => { document.dispatchEvent(new Event('visibilitychange')); });
    wait(200);
    expect(out()).toBe(true);
    expect(free(frames(path()!)[0])).toBe(true);
  });

  it('stands still under reduced motion, also when the setting changes while the page is open', async () => {
    canAnimate();
    reduced.matches = true;
    await born();
    expect(played).toEqual([]);
    const spot = where();
    expect(free(spot)).toBe(true);
    wait(60_000);
    expect(where()).toEqual(spot);

    reduceMotion(false); // off: it sets off from where it stood
    wait(200);
    const move = path()!;
    expect(frames(move)[0]).toMatchObject({ x: spot.x, y: spot.y });

    stopAt(move, 1);
    reduceMotion(true); // on again, mid-leg: it stops at once and takes a free place to stand on
    expect(played.every((a) => a.playState === 'idle')).toBe(true);
    wait(200);
    expect(path()).toBeUndefined();
    expect(out()).toBe(true);
    expect(free(where())).toBe(true);
    const stood = where();
    wait(60_000);
    expect(where()).toEqual(stood);
  });

  it('still, it keeps to its card, takes another place when its own is taken, and does not go looking for the student', async () => {
    canAnimate();
    reduced.matches = true;
    rail.window = 340;
    rail.heights.set('A', 40); // too low a card to stand on: it is born on one further down
    await born(['A', 'B', 'C', 'D', 'E', 'F']);
    const spot = where();
    const on = cardUnder(spot)!;
    expect(on).not.toBe(cardEl('A'));

    rail.heights.set('A', 80); // the first card grows: the ones under it move down
    resized();
    expect(where()).toEqual({ ...spot, y: spot.y + 40 }); // with its card, at once
    wait(200);
    expect(where()).toEqual({ ...spot, y: spot.y + 40 });
    expect(cardUnder(where())).toBe(on);

    // Words now run where it stands: it turns up on a free place instead.
    const here = where();
    const block: Box = { x: here.x - 10, y: here.y - 10, w: 50, h: 50 };
    const text = vi.spyOn(Range.prototype, 'getClientRects');
    const withBlock = function (this: Range) { return [...textRects.call(this), inWindow(block)]; };
    text.mockImplementation(withBlock as unknown as Range['getClientRects']);
    resized();
    wait(200);
    const next = where();
    expect([next.x, next.y]).not.toEqual([here.x, here.y]);
    const card = cardUnder(next)!;
    expect(freeAt(next.x, next.y, BODY, { ...seenAs(card), busy: [...seenAs(card).busy, block] })).toBe(true);
    expect(out()).toBe(true);

    // A scroll is nothing to it: with it still in sight the cards are not even looked at,
    const scrollTo = (y: number) => {
      rail.scroll = y;
      act(() => { container.querySelector('.rail__scroll')!.dispatchEvent(new Event('scroll')); });
    };
    text.mockClear();
    scrollTo(5);
    wait(1000);
    expect(text).not.toHaveBeenCalled();
    // and scrolled out of sight it stays where it is, however long.
    scrollTo(700);
    wait(60_000);
    expect(where()).toEqual(next);
    resized(); // nor does a look at the cards move it: a card out of sight is not asked anything
    wait(200);
    expect(where()).toEqual(next);
    expect(played).toEqual([]);
  });

  /** Which card is dragged, and the order the cards are dropped in (null: as they were). */
  type Drag = (own: string, ids: string[]) => { card: string; dropped: string[] | null };
  const last = (id: string, ids: string[]) => [...ids.filter((other) => other !== id), id];
  const drags: [string, Drag][] = [
    ['its own card, dropped in another place', (own, ids) => ({ card: own, dropped: last(own, ids) })],
    ['its own card, put back where it was', (own) => ({ card: own, dropped: null })],
    ['another card, dropped past its own', (own, ids) => {
      const other = ids.find((id) => id !== own)!;
      return { card: other, dropped: last(other, ids) };
    }],
  ];
  it.each(drags)('is out of the picture while a card is dragged, and then back at its place on its own card: %s', async (_what, plan) => {
    canAnimate();
    await born();
    expect(declared('.rail__cards[data-dragging] > .skincritter')).toMatch(/visibility:\s*hidden/);
    const move = path()!;
    const at = stopAt(move, frames(move).length - 1); // resting at the end of its leg
    const on = cardUnder(at)!;
    const dx = at.x - boxOf(on).x, dy = at.y - boxOf(on).y;
    const { card, dropped } = plan(on.dataset.courseId!, cardsOf(list()).map((c) => c.dataset.courseId!));

    await drag(cardEl(card), dropped, () => {
      expect(move.playState).toBe('idle');
      expect(out()).toBe(false);
      wait(60_000);
      expect(path()).toBeUndefined(); // nothing plays, and nothing is looked at, for as long as the card is in the hand
    });
    expect(out()).toBe(false); // nor before the list has come to rest
    wait(200);
    expect(out()).toBe(true);
    const start = frames(path()!)[0];
    expect(cardUnder(start)).toBe(on);
    expect(start).toMatchObject({ x: boxOf(on).x + dx, y: boxOf(on).y + dy }); // where it was on its card, wherever that is now
  });

  it('still, it is back at its place on its own card after that card has been dragged', async () => {
    canAnimate();
    reduced.matches = true;
    await born();
    const spot = where();
    const on = cardUnder(spot)!;
    const dx = spot.x - boxOf(on).x, dy = spot.y - boxOf(on).y;
    const id = on.dataset.courseId!;
    await drag(on, last(id, cardsOf(list()).map((c) => c.dataset.courseId!)), () => expect(out()).toBe(false));
    expect(out()).toBe(false);
    wait(200);
    expect(out()).toBe(true);
    expect(cardUnder(where())).toBe(on);
    expect(where()).toEqual({ ...spot, x: boxOf(on).x + dx, y: boxOf(on).y + dy });
    expect(played).toEqual([]);
  });

  it('turns up on a card in view once its own has been out of sight for 3 s', async () => {
    canAnimate();
    rail.window = 340;
    await born(['A', 'B', 'C', 'D', 'E', 'F']);
    const scroller = container.querySelector('.rail__scroll')!;
    const scrollTo = (y: number) => {
      rail.scroll = y;
      act(() => { scroller.dispatchEvent(new Event('scroll')); });
    };
    const move = path()!;
    stopAt(move, 0);

    scrollTo(700); // cards E and F are in view now
    wait(2900);
    expect(path()).toBe(move); // not yet
    scrollTo(0); // and back before the 3 s are up: nothing happened
    wait(5000);
    expect(path()).toBe(move);

    scrollTo(700);
    wait(2900);
    expect(path()).toBe(move);
    wait(200);
    const next = path()!;
    expect(next).not.toBe(move);
    expect(move.playState).toBe('idle');
    const start = frames(next)[0];
    expect(['E', 'F']).toContain(cardUnder(start)!.dataset.courseId);
    expect(free(start)).toBe(true);
    expect(out()).toBe(true);
  });

  it('out of sight when a leg ends, it waits there; scrolled back to, it goes on from there', async () => {
    canAnimate();
    rail.window = 340;
    await born(['A', 'B', 'C', 'D', 'E', 'F']);
    const scroller = container.querySelector('.rail__scroll')!;
    const scrollTo = (y: number) => {
      rail.scroll = y;
      act(() => { scroller.dispatchEvent(new Event('scroll')); });
    };
    const move = path()!;
    const end = frames(move)[frames(move).length - 1];
    scrollTo(700);
    move.finish();
    expect(path()).toBeUndefined(); // no next leg for nobody to see
    expect(where()).toMatchObject({ x: end.x, y: end.y });
    wait(1000);
    scrollTo(0);
    wait(200);
    expect(frames(path()!)[0]).toMatchObject({ x: end.x, y: end.y });
    wait(10_000);
    expect(cardUnder(frames(path()!)[0])!.dataset.courseId).toMatch(/A|B/); // and the 3 s no longer count

    // Back in sight with no scroll to say so (the window grew): it goes on once the 3 s are up, from where it stood.
    const next = path()!;
    const stood = frames(next)[frames(next).length - 1];
    scrollTo(700);
    next.finish();
    expect(path()).toBeUndefined();
    rail.scroll = 0;
    wait(2900);
    expect(path()).toBeUndefined();
    wait(400);
    expect(frames(path()!)[0]).toMatchObject({ x: stood.x, y: stood.y });
  });

  it('with no card in view there is none, and one that comes into view brings it', async () => {
    canAnimate();
    rail.covered = 600; // nothing of the list shows
    show(['A', 'B']);
    await until(body);
    await aWhile();
    expect(out()).toBe(false);
    expect(played).toEqual([]);
    vi.useFakeTimers();
    rail.covered = 0;
    act(() => { container.querySelector('.rail__scroll')!.dispatchEvent(new Event('scroll')); });
    expect(out()).toBe(false); // not on every scroll event: once the scrolling has paused
    wait(200);
    expect(out()).toBe(true);
    expect(free(frames(path()!)[0])).toBe(true);
  });

  it('counts what lies over the foot of the rail as out of view', async () => {
    canAnimate();
    rail.window = 340;
    rail.covered = 170; // a phone's tab bar: only the first card shows whole
    await born(['A', 'B', 'C']);
    for (let i = 0; i < 40; i++) {
      const steps = frames(path()!);
      for (const k of steps) expect(cardUnder(k)?.dataset.courseId).toBe('A');
      expect(crossing(path()!)).toBe(false);
      path()!.finish();
    }
  });

  it('has nothing to stand on while its pane is hidden, and is born when the pane shows', async () => {
    canAnimate();
    rail.shown = false; // a phone on its Calendar tab: the rail is mounted and has no box
    show(['A', 'B']);
    await aWhile();
    expect(layer()!.innerHTML).toBe('');
    expect(loadArt).not.toHaveBeenCalled();
    rail.shown = true; // the Courses tab
    resized();
    await until(out);
    expect(free(frames(path()!)[0])).toBe(true);
    vi.useFakeTimers();

    rail.shown = false; // and away again, mid-leg
    resized();
    expect(played.every((a) => a.playState === 'idle')).toBe(true);
    expect(out()).toBe(false);
    wait(60_000);
    expect(path()).toBeUndefined();
    rail.shown = true;
    resized();
    wait(200);
    expect(out()).toBe(true);
    expect(free(frames(path()!)[0])).toBe(true);
  });

  it('a creature chunk that fails to load leaves the rail alone and is asked for again', async () => {
    const unhandled = vi.fn();
    process.on('unhandledRejection', unhandled);
    const visibility = vi.spyOn(document, 'visibilityState', 'get').mockReturnValue('visible');
    try {
      chunk.lost = true;
      show(['A', 'B']);
      await until(() => vi.mocked(loadArt).mock.calls.length > 0);
      await aWhile();
      expect(layer()!.innerHTML).toBe('');
      expect(container.querySelectorAll('.course-card')).toHaveLength(2);
      chunk.lost = false; // the page is shown again, and this time the network is there
      act(() => { document.dispatchEvent(new Event('visibilitychange')); });
      await until(out);
      expect(vi.mocked(loadArt).mock.calls.map(([skin]) => skin)).toEqual(['winter', 'winter']);
      expect(unhandled).not.toHaveBeenCalled();
    } finally {
      visibility.mockRestore();
      process.off('unhandledRejection', unhandled);
    }
  });

  it.each(['at birth', 'before a later leg'])('an error while measuring %s takes the creature away and no more', async (when) => {
    // React reports every error a boundary catches, and throws it once more for the debugger, which jsdom prints.
    vi.spyOn(console, 'error').mockImplementation(() => {});
    const hush = (e: Event) => e.preventDefault();
    window.addEventListener('error', hush);
    try {
      canAnimate();
      let broken = when === 'at birth';
      const fail = vi.fn(function (this: Range) {
        if (broken) throw new Error('no layout today');
        return textRects.call(this);
      });
      Object.defineProperty(Range.prototype, 'getClientRects', { configurable: true, value: fail });
      show(['A', 'B']);
      if (!broken) {
        await until(out);
        broken = true;
        path()!.finish();
      }
      await until(() => !layer());
      expect(fail).toHaveBeenCalled();
      expect(layer()).toBeNull();
      expect(container.querySelectorAll('.course-card')).toHaveLength(2);
      expect(played.every((a) => a.playState !== 'running')).toBe(true);
    } finally {
      window.removeEventListener('error', hush);
    }
  });
});

describe('the plan is edited while it is on its way', () => {
  beforeEach(() => canAnimate());

  /** The frames of a crossing by what they are, counted from its end: see critter.ts. */
  const STEP = { eyeing: -22, firstKnock: -20, midSqueeze: -12, landed: -9, shaking: -5 };
  const nth = (move: FakeAnimation, i: number) => stopAt(move, frames(move).length + i);
  /** The cards a crossing leaves and reaches. */
  function ends(move: FakeAnimation) {
    const steps = frames(move);
    return { from: cardUnder(steps[0])!, to: cardUnder(steps[steps.length - 1])! };
  }
  const restsOnACard = (move: FakeAnimation) => {
    const steps = frames(move);
    return !!cardUnder(steps[0]) && !!cardUnder(steps[steps.length - 1]);
  };
  const without = (id: string) => cardsOf(list()).map((c) => c.dataset.courseId!).filter((other) => other !== id);

  it('follows its card when the cards above it change, and goes on from where it stood', async () => {
    await born(['A', 'B', 'C']);
    let move = path()!;
    while (cardUnder(frames(move)[0])!.dataset.courseId === 'A' || crossing(move)) { move.finish(); move = path()!; }
    const steps = frames(move);
    const walked = steps.findIndex((k, i) => i > 0 && (k.x !== steps[i - 1].x || k.y !== steps[i - 1].y));
    const at = stopAt(move, walked); // at the end of its first walk
    const on = cardUnder(at)!;

    rail.heights.set('A', TALL + 90); // the first card opens its sections
    resized();
    expect(move.playState).toBe('idle'); // it stops,
    expect(out()).toBe(true);
    // and is carried along with its card, there and then, looking the way it did
    expect(where()).toEqual({ x: at.x, y: at.y + 90, sx: at.sx, sy: 1, rot: 0 });
    expect(cardUnder(where())).toBe(on);
    wait(100);
    expect(path()).toBeUndefined(); // it waits for the list to come to rest
    wait(100);
    expect(frames(path()!)[0]).toMatchObject({ x: at.x, y: at.y + 90 });
    expect(restsOnACard(path()!)).toBe(true);
  });

  it('is not put off by a change to cards it is not on', async () => {
    await born(['A', 'B', 'C']);
    let move = path()!;
    while (cardUnder(frames(move)[0])!.dataset.courseId !== 'A' || crossing(move)) { move.finish(); move = path()!; }
    rail.heights.set('C', TALL + 90);
    resized();
    show(['A', 'B', 'C', 'D']); // and a course is added at the end
    await noticed();
    resized();
    wait(1000);
    expect(path()).toBe(move);
    expect(move.playState).toBe('running');
  });

  it('mid-crossing, the card above the one it is leaving grows: it is carried along and takes up from there', async () => {
    await born(['A', 'B', 'C']);
    let move = untilCrossing();
    while (ends(move).from === cardEl('A')) { move.finish(); move = untilCrossing(); } // one that sets off from under a card
    const { from } = ends(move);
    const at = nth(move, STEP.firstKnock); // flat against the divider
    expect([Math.abs(at.sx), at.sy]).toEqual([1.2, 0.72]);

    rail.heights.set('A', TALL + 60); // the first card opens its sections
    resized();
    expect(move.playState).toBe('idle');
    expect(out()).toBe(true);
    const stood = where();
    // on its feet again, on its card
    expect(stood).toEqual({ x: at.x, y: Math.round(at.y) + 60, sx: at.sx < 0 ? -1 : 1, sy: 1, rot: 0 });
    expect(cardUnder(stood)).toBe(from);
    wait(200);
    expect(frames(path()!)[0]).toMatchObject({ x: stood.x, y: stood.y });
    expect(restsOnACard(path()!)).toBe(true);
  });

  it('mid-crossing, the card it left collapses under it: it is born again on a card', async () => {
    rail.heights.set('A', 300).set('B', 300).set('C', 300);
    await born(['A', 'B', 'C']);
    let move = untilCrossing();
    while (boxOf(ends(move).to).y < boxOf(ends(move).from).y) { move.finish(); move = untilCrossing(); } // one that goes down
    const { from } = ends(move);
    nth(move, STEP.eyeing); // at the foot of its card, about to run at the divider
    rail.heights.set(from.dataset.courseId!, TALL); // the card closes its sections: where it stood is no longer card
    resized();
    expect(move.playState).toBe('idle');
    expect(out()).toBe(false); // gone at once, not left standing on whatever is there now
    wait(200);
    expect(out()).toBe(true);
    const start = frames(path()!)[0];
    expect(free(start)).toBe(true);
    expect(restsOnACard(path()!)).toBe(true);
  });

  it.each(['from', 'to'] as const)('mid-squeeze, the card it goes %s is removed: it is born again on a card', async (gone) => {
    await born(['A', 'B', 'C']);
    const move = untilCrossing();
    const cards = ends(move);
    const at = nth(move, STEP.midSqueeze);
    expect(at.opacity).toBe(0.75);
    expect(cardUnder(at)).toBeUndefined(); // on neither card
    show(without(cards[gone].dataset.courseId!));
    await noticed();
    expect(move.playState).toBe('idle');
    expect(out()).toBe(false); // gone at once, not left standing across a divider
    wait(200);
    expect(out()).toBe(true);
    expect(free(frames(path()!)[0])).toBe(true);
    expect(restsOnACard(path()!)).toBe(true);
  });

  it('through and shaking itself, the card it came from goes: it stays on the card it reached', async () => {
    await born(['A', 'B', 'C']);
    const move = untilCrossing();
    const { from, to } = ends(move);
    const at = nth(move, STEP.shaking);
    expect(at.rot).not.toBe(0);
    const dx = at.x - boxOf(to).x, dy = at.y - boxOf(to).y;
    show(without(from.dataset.courseId!));
    await noticed();
    expect(move.playState).toBe('idle');
    wait(200);
    expect(out()).toBe(true);
    const start = frames(path()!)[0];
    expect(cardUnder(start)).toBe(to);
    expect(start).toMatchObject({ x: boxOf(to).x + dx, y: boxOf(to).y + dy, rot: 0 }); // the same place on it, wherever it lies now
    expect(restsOnACard(path()!)).toBe(true);
  });

  it('its card changes places without a drag: out of the picture while the list springs, then on its card', async () => {
    await born(['A', 'B', 'C']);
    const move = path()!;
    const at = stopAt(move, frames(move).length - 1);
    const on = cardUnder(at)!;
    const dx = at.x - boxOf(on).x, dy = at.y - boxOf(on).y;
    const id = on.dataset.courseId!;
    show([...without(id), id]); // Alt+Arrow, or a sync from another device: its card is the last one now
    await noticed();
    expect(move.playState).toBe('idle');
    expect(out()).toBe(false);
    wait(200);
    expect(out()).toBe(true);
    expect(cardUnder(frames(path()!)[0])).toBe(on);
    expect(frames(path()!)[0]).toMatchObject({ x: boxOf(on).x + dx, y: boxOf(on).y + dy });
  });

  it('whatever is done to the cards and whenever, it never throws and never ends a leg off a card', async () => {
    const dice = rng(99);
    const all = ['A', 'B', 'C', 'D'];
    await born(all);
    for (let i = 0; i < 300; i++) {
      const move = path();
      if (move) {
        move.currentTime = Math.floor(dice() * move.ms);
        expect(restsOnACard(move)).toBe(true);
      }
      const roll = dice();
      if (roll < 0.25) {
        const kept = all.filter(() => dice() < 0.7);
        show(dice() < 0.5 ? kept : kept.reverse());
        await noticed();
      } else if (roll < 0.5) {
        // some open their sections, some close them, and now and then one is folded away to nothing, as a dragged card is
        for (const id of all) rail.heights.set(id, dice() < 0.5 ? TALL : dice() < 0.2 ? 0 : 60 + Math.floor(dice() * 300));
        resized();
      } else if (roll < 0.6) {
        if ('dragging' in list().dataset) delete list().dataset.dragging;
        else list().dataset.dragging = '';
        await noticed();
      } else if (move) {
        move.finish();
      }
      if (dice() < 0.5) wait(200);
      if (out()) expect(cardUnder(where())).toBeDefined(); // wherever it shows, it is on a card
    }
    expect(layer()).not.toBeNull(); // and the boundary never had to step in
  });
});

describe('CoursePanel', () => {
  const ctl = () => sharedController(makeClashPlan(), vi.fn());

  it('carries the creature as the last thing in its list of cards while a skin is on', () => {
    act(() => root.render(
      <SkinProvider store={fixedPrefsStore({ skin: 'winter' })} seed={7} now={jan20}><CoursePanel ctl={ctl()} /></SkinProvider>,
    ));
    const cards = container.querySelector('.rail__cards')!;
    const kinds = [...cards.children].map((el) => el.className.split(' ')[0]);
    expect(kinds).toEqual(['course-card', 'course-card', 'skincritter']);
    expect(cards.closest('.rail__scroll')).not.toBeNull();
  });

  it('carries none with the skin off, or where nobody provides one', () => {
    act(() => root.render(
      <SkinProvider store={fixedPrefsStore({ skin: 'off' })} seed={7} now={jan20}><CoursePanel ctl={ctl()} /></SkinProvider>,
    ));
    expect(container.querySelector('.skincritter')).toBeNull();
    act(() => root.render(<CoursePanel ctl={ctl()} />));
    expect(container.querySelector('.skincritter')).toBeNull();
    expect(container.querySelectorAll('.rail__cards > *')).toHaveLength(2);
  });
});

describe('skins.css, for the creature', () => {
  it('draws none in a forced palette, and runs no animation of its own under reduced motion', () => {
    const forced = [...sheet.matchAll(/@media \(forced-colors: active\)\s*\{((?:[^{}]*\{[^{}]*\})*)[^{}]*\}/g)];
    const off = forced.find(([, rules]) => /\.skincritter\b[^{]*\{\s*display:\s*none/.test(rules));
    expect(off).toBeDefined();
    const reducedRule = /@media \(prefers-reduced-motion: reduce\)\s*\{([^{}]*)\{([^{}]*)\}/.exec(sheet)!;
    expect(reducedRule[1].split(',').map((s) => s.trim())).toContain('.skincritter canvas');
    expect(reducedRule[2]).toMatch(/animation:\s*none/);
  });
});
