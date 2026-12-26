/**
 * `SkinLayer` under jsdom, which has no layout, no ResizeObserver, no 2D canvas and no ImageData: the layer's box
 * is whatever `box` says and is reported by hand, the way a browser's observer would; canvases remember what they
 * were painted with. The art is the real winter (and spring) art unless a test alters what arrives.
 */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, type ReactNode } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { loadArt } from '../../lib/skins/art';
import { Px } from '../../lib/skins/art/px';
import type { Part, SkinArt } from '../../lib/skins/art/types';
import { art as winter } from '../../lib/skins/art/winter';
import { particleCount, scatter } from '../../lib/skins/field';
import { LAYER_OPACITY } from '../../lib/skins/look';
import { createPrefsStore, fixedPrefsStore, type PrefsStore } from '../../lib/skins/store';
import { hushCaughtErrors } from '../../test/boundary';
import { TIP_DELAY, TooltipLayer } from '../Tooltip';
import { SkinLayer } from './SkinLayer';
import { SkinProvider } from './SkinProvider';

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

// The registry as it is, but for one skin that goes without drawings, with two switches: the chunk cannot be fetched, or
// the art that arrives is altered.
const chunk = vi.hoisted(() => ({ lost: false, alter: (art: SkinArt): SkinArt => art }));
vi.mock('../../lib/skins/art', async (importOriginal) => {
  const real = await importOriginal<typeof import('../../lib/skins/art')>();
  const load: typeof real.loadArt = async (skin) => {
    if (chunk.lost) throw new TypeError('Failed to fetch dynamically imported module');
    const art = await real.loadArt(skin);
    return art && chunk.alter(art);
  };
  return { ...real, AVAILABLE: new Set([...real.AVAILABLE].filter((id) => id !== 'halloween')), loadArt: vi.fn(load) };
});

let box = { width: 0, height: 0 };
const watchers = new Set<() => void>();
class FakeResizeObserver {
  private report: () => void;
  constructor(cb: ResizeObserverCallback) {
    this.report = () => cb([{ contentRect: { ...box } } as ResizeObserverEntry], this as unknown as ResizeObserver);
  }
  observe() {
    watchers.add(this.report);
    if (box.width > 0 && box.height > 0) this.report(); // a browser reports the first size itself, unless the box is empty
  }
  unobserve() {}
  disconnect() {
    watchers.delete(this.report);
  }
}
function resize(width: number, height = box.height) {
  box = { width, height };
  act(() => watchers.forEach((report) => report()));
}
/** The window's own height, which a calendar that scrolls does not follow. */
function windowHeight(px: number) {
  vi.stubGlobal('innerHeight', px);
  act(() => { window.dispatchEvent(new Event('resize')); });
}

interface Painted { data: Uint8ClampedArray; width: number; height: number }
const painted = new WeakMap<HTMLCanvasElement, Painted>();
class FakeImageData implements Painted {
  constructor(readonly data: Uint8ClampedArray, readonly width: number, readonly height: number) {}
}
let brush: (canvas: HTMLCanvasElement, image: Painted) => void;

const jan20 = () => new Date(2027, 0, 20);
const SIZE = { width: 1002, height: 729 }; // the calendar surface the boards were drawn for
const TALL = 900; // a window high enough for the scene at its full size

let container: HTMLDivElement;
let root: Root;

beforeEach(() => {
  chunk.lost = false;
  chunk.alter = (art) => art;
  vi.mocked(loadArt).mockClear();
  openAppearance.mockClear();
  box = { width: 0, height: 0 };
  watchers.clear();
  brush = (canvas, image) => painted.set(canvas, image);
  vi.stubGlobal('innerHeight', TALL);
  vi.stubGlobal('ResizeObserver', FakeResizeObserver);
  vi.stubGlobal('ImageData', FakeImageData);
  const context = function (this: HTMLCanvasElement) {
    return { putImageData: (image: Painted) => brush(this, image) };
  };
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockImplementation(context as unknown as HTMLCanvasElement['getContext']);
  container = document.createElement('div');
  document.body.appendChild(container);
  root = createRoot(container);
});
afterEach(() => {
  act(() => root.unmount());
  container.remove();
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

const openAppearance = vi.fn();
function show(ui: ReactNode = <SkinLayer />, store: PrefsStore = fixedPrefsStore({ skin: 'winter' }), now = jan20) {
  act(() => root.render(
    <SkinProvider store={store} seed={7} now={now} openAppearance={openAppearance}>{ui}</SkinProvider>,
  ));
}
/** One turn of the event loop, with whatever React has to do in it. */
const turn = () => act(async () => { await new Promise((r) => setTimeout(r, 5)); });
/** Waits for what a dynamic import brings: how many turns that takes is not ours to know. */
async function until(arrived: () => unknown) {
  for (let i = 0; i < 400 && !arrived(); i++) await turn();
}
/** Long enough for a request that was going to be made, or answered, to have been. */
async function aWhile() {
  for (let i = 0; i < 4; i++) await turn();
}

const one = <T extends Element = HTMLElement>(selector: string) => container.querySelector<T>(selector);
const all = <T extends Element = HTMLElement>(selector: string) => [...container.querySelectorAll<T>(selector)];
const layer = () => one('.skinlayer');
const scene = () => one('.skinlayer__scene');
const stripCanvas = () => one<HTMLCanvasElement>('.skinlayer__strip > canvas:not([data-part])');
const calls = () => vi.mocked(loadArt).mock.calls.map(([skin]) => skin);
const css = (el: Element, name: string) => (el as HTMLElement).style.getPropertyValue(name);
/** The stylesheet as written: jsdom applies none, and Vitest hands an imported one over empty. */
const sheet = readFileSync(join(import.meta.dirname, '../../styles/skins.css'), 'utf8');
/** What it declares for a selector. */
const declared = (selector: string) =>
  new RegExp(`(?:^|[}/])\\s*${selector.replace(/[.[\]>*+~()]/g, '\\$&')}\\s*\\{([^}]*)\\}`).exec(sheet)?.[1] ?? '';

describe('SkinLayer', () => {
  it('draws nothing without a provider, or with the skin off', async () => {
    box = SIZE;
    act(() => root.render(<SkinLayer />));
    expect(container.innerHTML).toBe('');
    show(<SkinLayer />, fixedPrefsStore({ skin: 'off' }));
    await aWhile();
    expect(container.innerHTML).toBe('');
    expect(loadArt).not.toHaveBeenCalled();
  });

  it('composes the scene at half the host width', async () => {
    box = SIZE;
    show();
    await until(scene);
    const strip = winter.strip(501, 7);
    expect(layer()!.dataset.skin).toBe('winter');
    expect(scene()!.style.width).toBe('1002px');
    expect(scene()!.style.height).toBe('152px');
    expect(scene()!.style.transform).toBe('');

    const ground = stripCanvas()!;
    expect([ground.width, ground.height]).toEqual([501, 76]);
    expect([ground.style.width, ground.style.height]).toEqual(['1002px', '152px']);
    expect(painted.get(ground)).toEqual({ data: strip.px.rgba(), width: 501, height: 76 });

    const back = one<HTMLCanvasElement>('canvas.skinlayer__back')!;
    expect([back.width, back.height]).toEqual([501, 196]);
    expect([back.style.width, back.style.height]).toEqual(['1002px', '392px']);
    expect(painted.get(back)!.data).toEqual(winter.backdrop(501, 7).rgba());

    expect(all('[data-part]').length).toBe(strip.parts.length);
    expect(all('.skinlayer__strip > [data-part]').map((el) => el.dataset.part)).toEqual(strip.parts.map((p) => p.type));
    expect(all('.skinlayer__field > [data-mode]').length).toBe(particleCount(SIZE.width, SIZE.height));

    // each group is faded as a whole
    expect(back.style.opacity).toBe(String(LAYER_OPACITY.backdrop));
    expect(one('.skinlayer__strip')!.style.opacity).toBe(String(LAYER_OPACITY.strip));
    expect(one('.skinlayer__field')!.style.opacity).toBe(String(LAYER_OPACITY.particles));
  });

  it('scatters the particles over the whole layer, each with its own fall', async () => {
    box = SIZE;
    show();
    await until(scene);
    const specks = scatter(winter.particles, 7, SIZE.width, SIZE.height);
    const els = all('.skinlayer__field > [data-mode]');
    expect(els.map((el) => el.dataset.mode)).toEqual(specks.map((s) => s.mode));
    expect(css(one('.skinlayer__field')!, '--skin-field-h')).toBe('729px');
    const [first] = specks; // winter's are all snow: they fall
    expect(first.mode).toBe('fall');
    expect([els[0].style.left, els[0].style.top, els[0].style.opacity]).toEqual([`${first.x}%`, `${first.y}%`, String(first.o)]);
    expect(css(els[0], '--skin-y')).toBe(String(first.y));
    expect([css(els[0], '--skin-dur'), css(els[0], '--skin-delay')]).toEqual([`${first.dur}s`, `${first.delay}s`]);
    expect([css(els[0], '--skin-sway'), css(els[0], '--skin-sway-delay')]).toEqual([`${first.sway}s`, `${first.swayDelay}s`]);
    // the fall is the outer element's, the drift its canvas's
    const flake = els[0].querySelector('canvas')!;
    expect(els[0].children.length).toBe(1);
    expect([flake.width, flake.style.width]).toEqual([first.px.w, `${first.px.w * 2}px`]);
    expect(painted.get(flake)!.data).toEqual(first.px.rgba());
  });

  it('gives each moving piece its place, its timing and the distance it travels', async () => {
    const dot = new Px(3, 2);
    const parts: Part[] = [
      { type: 'sway', px: dot, x: 10, y: 20, amp: 2, dur: 3.2, delay: -1.5 },
      { type: 'drop', px: dot, x: 40, y: 30, fall: 12, drift: 9, dur: 14, delay: -3 },
      { type: 'puff', px: dot, x: 100, y: 40, rise: 24, drift: 10, dur: 5.6, delay: -1.4, at: 0.4 },
      { type: 'cross', px: dot, x: 30, y: -8, from: -35, to: 480, rise: 12, dur: 20, delay: -6 },
      { type: 'frame', px: dot, x: 60, y: 10, of: 0, n: 3, dur: 0.9 },
      { type: 'frame', px: dot, x: 60, y: 10, of: 1, n: 3, dur: 0.9 },
      { type: 'frame', px: dot, x: 60, y: 10, of: 2, n: 3, dur: 0.9 },
      { type: 'bob', px: dot, x: 5, y: 6, dur: 0.6, delay: 0 },
    ];
    chunk.alter = (art) => ({ ...art, strip: (w) => ({ px: new Px(w, art.stripH), landmark: 0, box: [0, 0, 1, 1], parts }) });
    box = SIZE;
    show();
    await until(scene);
    const [sway, drop, puff, cross, f0, f1, f2, bob] = all<HTMLCanvasElement>('.skinlayer__strip > [data-part]');
    const timing = (el: Element) => [css(el, '--skin-dur'), css(el, '--skin-delay')];
    const span = (el: Element) => [css(el, '--skin-span-x'), css(el, '--skin-span-y')];

    // every piece: a canvas of its own at twice its art size, where the art put it
    expect([sway.width, sway.height, sway.style.width, sway.style.height]).toEqual([3, 2, '6px', '4px']);
    expect([sway.style.left, sway.style.top]).toEqual(['20px', '40px']);
    expect([sway.dataset.part, sway.dataset.amp]).toEqual(['sway', '2']);
    expect(timing(sway)).toEqual(['3.2s', '-1.5s']);
    expect([bob.style.left, bob.style.top, ...timing(bob)]).toEqual(['10px', '12px', '0.6s', '0s']);

    // a drop hangs at its (x, y); what it falls through is `drift` wide and `fall` high
    expect([drop.style.left, drop.style.top]).toEqual(['80px', '60px']);
    expect(span(drop)).toEqual(['18px', '24px']);
    expect(timing(drop)).toEqual(['14s', '-3s']);

    // a puff leaves its (x, y) for the far corner of a box `drift` wide and `rise` high; still, it sits `at` of the way
    expect([puff.style.left, puff.style.top]).toEqual(['180px', '32px']);
    expect(span(puff)).toEqual(['20px', '48px']);
    expect(css(puff, '--skin-rest')).toBe('0.6');

    // a crossing piece is placed where it stands when still; its way is counted from there
    expect([cross.style.left, cross.style.top]).toEqual(['60px', '-16px']);
    expect([css(cross, '--skin-from'), ...span(cross)]).toEqual(['-70px', '1030px', '24px']);
    expect(timing(cross)).toEqual(['20s', '-6s']);

    // a loop of three drawings: one shows at a time, the others wait their turn
    expect([f0, f1, f2].map((el) => el.dataset.frames)).toEqual(['3', '3', '3']);
    expect([f0, f1, f2].map((el) => el.style.opacity)).toEqual(['1', '0', '0']);
    expect([f0, f1, f2].map((el) => css(el, '--skin-delay'))).toEqual(['0s', '-0.6s', '-0.3s']);
  });

  describe('a piece with a round of its own', () => {
    /** Four drawings, each three art px wide. Its round: 0.6 s, begun in the last of them. */
    const drawings = new Px(12, 4).set(4, 1, '#D77757');
    const actor: Part = { type: 'act', px: drawings, cell: 3, x: 20, y: 10, dur: 0.6, beats: [[0, 20, 10, 3], [300, 21, 10, 0], [450, 21, 7, 1]] };
    /** What `Element.animate` was asked for, and whether it is still going. */
    interface Move { on: Element; keys: Keyframe[]; timing: KeyframeAnimationOptions; startTime?: number | null; over: boolean; cancel(): void }
    let moves: Move[] = [];
    /** When the browser began the animation the stylesheet gives the piece: null while it is about to, or it has none. */
    let begun: number | null = 0, styled = true;
    const el = () => one('.skinlayer__strip > [data-part="act"]')!;
    /** What a browser tells the piece: its animation has started, or is over because the stylesheet has taken it away. */
    const says = (what: 'animationstart' | 'animationcancel', target: Element = el()) => act(() => { target.dispatchEvent(new Event(what)); });
    const going = () => moves.filter((m) => !m.over);

    beforeEach(() => {
      moves = [];
      begun = 0;
      styled = true;
      Object.assign(Element.prototype, {
        animate(this: Element, keys: Keyframe[], timing: KeyframeAnimationOptions) {
          const move: Move = { on: this, keys, timing, over: false, cancel: () => { move.over = true; } };
          moves.push(move);
          return move;
        },
        getAnimations: () => (styled ? [{ startTime: begun }] : []),
      });
      chunk.alter = (art) => ({ ...art, strip: (w) => ({ px: new Px(w, art.stripH), landmark: 0, box: [0, 0, 1, 1], parts: [actor] }) });
      box = SIZE;
    });
    afterEach(() => {
      const added = Element.prototype as { animate?: unknown; getAnimations?: unknown };
      delete added.animate;
      delete added.getAnimations;
    });

    it('is a window on its sheet, at the place and the drawing its round begins with, and stands still until told', async () => {
      show();
      await until(scene);
      expect([el().style.left, el().style.top, el().style.width, el().style.height]).toEqual(['40px', '20px', '6px', '8px']);
      expect(css(el(), '--skin-dur')).toBe('0.6s');
      const picture = el().firstElementChild as HTMLCanvasElement;
      expect([el().children.length, picture.style.width, picture.style.transform]).toEqual([1, '24px', 'translateX(-18px)']);
      expect(painted.get(picture)!.data).toEqual(drawings.rgba());
      const rule = declared(".skinlayer__strip > [data-part='act']");
      expect(rule).toMatch(/overflow: clip;/);
      // its cue: an animation like the other pieces', over the same time, that leaves it as it is
      expect(rule).toMatch(/animation: skin-act var\(--skin-dur\) var\(--skin-delay\) infinite;/);
      expect(/@keyframes skin-act\s*\{([^}]*\})/.exec(sheet)?.[1].replace(/\s+/g, ' ')).toBe(' from { opacity: 1; }');
      expect(moves).toEqual([]);
    });

    it('plays its round, beat by beat and over and over, from the moment the pieces around it began to move', async () => {
      show();
      await until(scene);
      begun = 1234;
      says('animationstart');
      const [way, look] = moves, steps = (m: Move) => m.keys.map((k) => [k.offset, k.transform]);
      expect(moves.map((m) => m.on)).toEqual([el(), el().firstElementChild]);
      expect(steps(way)).toEqual([[0, 'translate(0px, 0px)'], [0.5, 'translate(2px, 0px)'], [0.75, 'translate(2px, -6px)'], [1, 'translate(0px, 0px)']]);
      expect(steps(look)).toEqual([[0, 'translateX(-18px)'], [0.5, 'translateX(0px)'], [0.75, 'translateX(-6px)'], [1, 'translateX(-18px)']]);
      for (const m of moves) {
        expect(new Set(m.keys.map((k) => k.easing))).toEqual(new Set(['step-end'])); // from one to the next, nothing in between
        expect([m.timing, m.startTime]).toEqual([{ duration: 600, iterations: Infinity }, 1234]);
      }
    });

    it('rests whenever the pieces do (reduced motion, a scene out of the picture), and starts over with them', async () => {
      show();
      await until(scene);
      says('animationstart');
      says('animationcancel');
      expect(going()).toEqual([]);
      begun = 5000;
      says('animationstart');
      expect(going().map((m) => m.startTime)).toEqual([5000, 5000]);
      says('animationstart'); // told twice, it is still one round
      expect(going().length).toBe(2);
    });

    it('is not held up by a beginning the browser has yet to set, nor started by one that is over again', async () => {
      show();
      await until(scene);
      begun = null;
      says('animationstart');
      expect(going().map((m) => 'startTime' in m)).toEqual([false, false]); // setting it to null would stop them
      styled = false;
      says('animationstart');
      expect(going()).toEqual([]);
    });

    it('leaves nothing going when its scene is drawn anew, or gone', async () => {
      show();
      await until(scene);
      says('animationstart');
      const before = el();
      vi.useFakeTimers();
      resize(800, SIZE.height);
      act(() => { vi.advanceTimersByTime(1000); });
      expect(el()).not.toBe(before);
      expect(going()).toEqual([]);
      says('animationstart', before);
      expect(going()).toEqual([]);
      says('animationstart');
      expect(going().length).toBe(2);
      act(() => root.render(null));
      expect(going()).toEqual([]);
    });
  });

  it('hides the pictures from assistive tech and takes no pointer events', async () => {
    box = SIZE;
    show();
    await until(scene);
    expect(one('.skinlayer__pics')!.getAttribute('aria-hidden')).toBe('true');
    expect(one('.skinlayer__field')!.getAttribute('aria-hidden')).toBe('true');
    expect(all('.skinlayer canvas').length).toBe(all('[aria-hidden="true"] canvas').length);
    // the layer and the scene stay visible to it: the one control a scene can have sits there, outside the pictures
    expect(layer()!.hasAttribute('aria-hidden')).toBe(false);
    expect(scene()!.hasAttribute('aria-hidden')).toBe(false);
    expect(declared('.skinlayer')).toMatch(/pointer-events:\s*none/);
    expect(declared('.skinlayer')).toMatch(/overflow:\s*clip/);
  });

  it('composes nothing at width 0, then composes once it has a width', async () => {
    show();
    resize(0, 0);
    resize(219, 400); // narrower than any scene is drawn
    await aWhile();
    expect(layer()!.childElementCount).toBe(0);
    expect(loadArt).not.toHaveBeenCalled(); // and fetches nothing it could not show
    resize(SIZE.width, SIZE.height);
    await until(scene);
    expect(stripCanvas()!.width).toBe(501);

    vi.useFakeTimers(); // squeezed too narrow again, it gives the scene up once the width has settled there
    resize(219);
    act(() => { vi.advanceTimersByTime(200); });
    expect(layer()!.childElementCount).toBe(0);
  });

  it('recomposes once after a burst of resizes', async () => {
    const strip = vi.fn(winter.strip);
    chunk.alter = (art) => ({ ...art, strip });
    box = SIZE;
    show();
    await until(scene);
    expect(strip.mock.calls).toEqual([[501, 7]]);

    vi.useFakeTimers();
    for (const width of [960, 930, 900, 880, 872]) {
      resize(width);
      act(() => { vi.advanceTimersByTime(20); });
    }
    // 100 ms of dragging: the scene composed for the old width is still the one on screen
    expect(strip).toHaveBeenCalledTimes(1);
    expect(scene()!.style.width).toBe('1002px');
    act(() => { vi.advanceTimersByTime(200); });
    expect(strip.mock.calls).toEqual([[501, 7], [436, 7]]);
    expect(scene()!.style.width).toBe('872px');
    expect(stripCanvas()!.width).toBe(436);
    expect(all('.skinlayer__field > [data-mode]').length).toBe(particleCount(872, SIZE.height));
  });

  it('shows the scene smaller as a whole in a low window, and as much more of it as fits', async () => {
    windowHeight(640); // what a browser leaves of a 1366 x 768 screen
    box = SIZE;
    const account = createPrefsStore({ initial: { skin: 'winter' }, send: async () => true });
    show(<SkinLayer landmark />, account);
    await until(scene);
    // five eighths of the size: 1.25 CSS px per art px, so 801 of them across 1002
    expect(scene()!.style.transform).toBe('scale(0.625)');
    expect([scene()!.style.width, scene()!.style.height]).toEqual(['1602px', '152px']);
    expect([stripCanvas()!.width, one<HTMLCanvasElement>('canvas.skinlayer__back')!.width]).toEqual([801, 801]);
    expect(painted.get(stripCanvas()!)!.data).toEqual(winter.strip(801, 7).px.rgba());
    // the scenery, the ground, every moving piece and the landmark's button are inside what is scaled...
    for (const inside of ['.skinlayer__back', '.skinlayer__strip', '.skinlayer__mark']) expect(one(inside)!.closest('.skinlayer__scene')).toBe(scene());
    // ...into the corner the scene stands in, or it would come off the ground
    expect(declared('.skinlayer__scene')).toMatch(/transform-origin:\s*right bottom/);
    // the particles are as they were: they fill the calendar, whatever its height
    const specks = scatter(winter.particles, 7, SIZE.width, SIZE.height);
    expect(one('.skinlayer__field')!.closest('.skinlayer__scene')).toBeNull();
    expect(all<HTMLCanvasElement>('.skinlayer__field canvas').map((el) => el.style.width)).toEqual(specks.map((s) => `${s.px.w * 2}px`));
    account.dispose();
  });

  it('follows the height of the window alone, once it has settled', async () => {
    const strip = vi.fn(winter.strip);
    chunk.alter = (art) => ({ ...art, strip });
    box = SIZE;
    show();
    await until(scene);
    expect(strip.mock.calls).toEqual([[501, 7]]);

    vi.useFakeTimers();
    for (const height of [860, 800, 740, 700]) {
      windowHeight(height);
      act(() => { vi.advanceTimersByTime(20); });
    }
    expect(strip).toHaveBeenCalledTimes(1); // still being dragged
    act(() => { vi.advanceTimersByTime(200); });
    expect(strip.mock.calls).toEqual([[501, 7], [801, 7]]);
    expect(scene()!.style.transform).toBe('scale(0.625)');

    windowHeight(690); // a little lower, and the same size
    act(() => { vi.advanceTimersByTime(200); });
    expect(strip).toHaveBeenCalledTimes(2);

    windowHeight(TALL);
    act(() => { vi.advanceTimersByTime(200); });
    expect(strip.mock.calls.slice(2)).toEqual([[501, 7]]);
    expect(scene()!.style.transform).toBe('');

    act(() => root.render(null)); // and hears of the window no more once it is gone
    windowHeight(640);
    act(() => { vi.advanceTimersByTime(200); });
    expect(strip).toHaveBeenCalledTimes(3);
  });

  it('a host that renders again leaves the scene alone', async () => {
    let read = 0; // how often a piece has been looked at to place it
    const piece: Part = { type: 'bob', px: new Px(3, 2), x: 5, y: 6, dur: 0.6, delay: 0 };
    const parts = [Object.defineProperty({ ...piece }, 'type', { get: () => { read++; return 'bob'; } })];
    chunk.alter = (art) => ({ ...art, strip: (w) => ({ px: new Px(w, art.stripH), landmark: 0, box: [0, 0, 1, 1], parts }) });
    box = SIZE;
    const store = fixedPrefsStore({ skin: 'winter' });
    show(<><p>10:01</p><SkinLayer /></>, store);
    await until(scene);
    const before = read;
    expect(before).toBeGreaterThan(0);
    show(<><p>10:02</p><SkinLayer /></>, store); // the week calendar, every minute, for its now-line
    expect(one('p')!.textContent).toBe('10:02');
    expect(read).toBe(before);
  });

  it('a skin chunk that fails to load leaves the planner alone and is tried again', async () => {
    const unhandled = vi.fn();
    process.on('unhandledRejection', unhandled);
    const store = createPrefsStore({ initial: { skin: 'winter' }, send: async () => true });
    const visibility = vi.spyOn(document, 'visibilityState', 'get').mockReturnValue('visible');
    const pageIs = (state: DocumentVisibilityState) => {
      visibility.mockReturnValue(state);
      act(() => { document.dispatchEvent(new Event('visibilitychange')); });
    };
    try {
      chunk.lost = true;
      box = SIZE;
      show(<><p>the plan</p><SkinLayer /></>, store);
      await until(() => calls().length > 0);
      await aWhile();
      expect(calls()).toEqual(['winter']);
      expect(scene()).toBeNull();
      expect(one('p')!.textContent).toBe('the plan');

      act(() => store.set({ skin: 'spring' })); // the next skin change asks again
      await until(() => calls().length > 1);
      await aWhile();
      expect(calls()).toEqual(['winter', 'spring']);
      expect(scene()).toBeNull();

      pageIs('hidden'); // leaving the page asks for nothing
      await aWhile();
      expect(calls()).toEqual(['winter', 'spring']);

      chunk.lost = false; // coming back to it asks again, and this time the network is there
      pageIs('visible');
      await until(scene);
      expect(calls()).toEqual(['winter', 'spring', 'spring']);
      expect(layer()!.dataset.skin).toBe('spring');

      pageIs('hidden'); // with the scene drawn there is nothing left to ask for
      pageIs('visible');
      await aWhile();
      expect(calls()).toEqual(['winter', 'spring', 'spring']);
      expect(unhandled).not.toHaveBeenCalled();
    } finally {
      process.off('unhandledRejection', unhandled);
      store.dispose();
    }
  });

  it.each([
    ['composing', (fail: () => never) => { chunk.alter = (art) => ({ ...art, strip: fail }); }],
    ['drawing', (fail: () => never) => { brush = fail; }],
  ])('an error while %s renders nothing instead of throwing', async (_stage, breakWith) => {
    await hushCaughtErrors(async () => {
      const fail = vi.fn((): never => { throw new Error('a bad roll of the dice'); });
      breakWith(fail);
      box = SIZE;
      show(<><p>the plan</p><SkinLayer /></>);
      await until(() => fail.mock.calls.length > 0 && !layer());
      expect(fail).toHaveBeenCalled();
      expect(container.innerHTML).toBe('<p>the plan</p>');
    });
  });
});

describe('the landmark', () => {
  let account: PrefsStore;
  beforeEach(() => {
    account = createPrefsStore({ initial: null, send: async () => true });
    box = SIZE;
  });
  afterEach(() => account.dispose());

  const mark = () => one<HTMLButtonElement>('.skinlayer button');

  it('a signed-in student gets a button over the landmark', async () => {
    show(<><SkinLayer landmark /><TooltipLayer /></>, account);
    await until(scene);
    expect(all('button')).toEqual([mark()]);
    expect(mark()!.className).toBe('skinlayer__mark');
    expect(mark()!.type).toBe('button');
    expect(mark()!.getAttribute('aria-label')).toBe('Appearance');
    expect(mark()!.getAttribute('aria-haspopup')).toBe('dialog');
    expect(mark()!.tabIndex).toBe(-1);

    // over the cabin: the art says where it stands on the strip, and the scene's own box is the strip's
    const [x, y, w, h] = winter.strip(501, 7).box;
    const { left, top, width, height } = mark()!.style;
    expect([left, top, width, height]).toEqual([x, y, w, h].map((art) => `${art * 2}px`));
    expect(mark()!.parentElement).toBe(scene());
    expect(mark()!.closest('[aria-hidden]')).toBeNull();
    // in a layer that takes no press, it does
    expect(declared('.skinlayer__mark')).toMatch(/position:\s*absolute/);
    expect(declared('.skinlayer__mark')).toMatch(/pointer-events:\s*auto/);

    vi.useFakeTimers();
    act(() => { mark()!.dispatchEvent(new MouseEvent('pointerover', { bubbles: true })); });
    act(() => { vi.advanceTimersByTime(TIP_DELAY); });
    expect(document.body.querySelector('[role="tooltip"]')!.textContent).toBe('Change skin');
    act(() => { mark()!.dispatchEvent(new MouseEvent('pointerdown', { bubbles: true })); });
    expect(document.body.querySelector('[role="tooltip"]')).toBeNull();
  });

  it('a press on it opens the Appearance dialog, and nothing of its own', async () => {
    show(<SkinLayer landmark />, account);
    await until(mark);
    expect(openAppearance).not.toHaveBeenCalled();
    act(() => mark()!.click());
    expect(openAppearance).toHaveBeenCalledTimes(1);
    expect(document.body.querySelector('[role="listbox"], [role="dialog"]')).toBeNull(); // the page's to show
    expect(account.get()).toEqual({});
  });

  it('a scene drawn anew takes its landmark along', async () => {
    show(<SkinLayer landmark />, account);
    await until(mark);
    vi.useFakeTimers();
    resize(400);
    act(() => { vi.advanceTimersByTime(200); });
    expect(mark()!.style.left).toBe(`${winter.strip(200, 7).box[0] * 2}px`);
    act(() => mark()!.click());
    expect(openAppearance).toHaveBeenCalledTimes(1);
    vi.useRealTimers();
    act(() => account.set({ skin: 'spring' }));
    await until(() => mark() && layer()!.dataset.skin === 'spring'); // that scene has one of its own, the tree
    act(() => mark()!.click());
    expect(openAppearance).toHaveBeenCalledTimes(2);
  });

  it('no button for a visitor, or in a host that does not ask for one', async () => {
    show(<SkinLayer landmark />); // signed out: nothing to save a choice to
    await until(scene);
    expect(mark()).toBeNull();

    show(<SkinLayer />, account); // whoever is looking
    await until(() => layer() && scene());
    expect(mark()).toBeNull();
  });

  it('is within reach through the empty parts of the day columns, and a course block in front of it keeps its own press', () => {
    const takes = (selector: string) => /pointer-events:\s*(\w+)/.exec(declared(selector))?.[1];
    expect(takes('.skinlayer + .cal-cols--blocks')).toBe('none');
    expect(takes('.skinlayer + .cal-cols--blocks .block')).toBe('auto');
  });
});

describe('a scene that stands still', () => {
  beforeEach(() => { box = SIZE; });

  it('is the same picture without anything in the air, and with nothing to press', async () => {
    const account = createPrefsStore({ initial: { skin: 'winter' }, send: async () => true });
    show(<SkinLayer still landmark />, account);
    await until(scene);
    const strip = winter.strip(501, 7);
    expect(painted.get(stripCanvas()!)!.data).toEqual(strip.px.rgba());
    expect(painted.get(one<HTMLCanvasElement>('canvas.skinlayer__back')!)!.data).toEqual(winter.backdrop(501, 7).rgba());
    // every piece is there, the crab too, where it is when it rests
    expect(all('.skinlayer__strip > [data-part]').map((el) => el.dataset.part)).toEqual(strip.parts.map((p) => p.type));
    expect(one('.skinlayer__field')).toBeNull();
    expect(container.querySelector('button')).toBeNull();
    account.dispose();
  });

  it('has the stylesheet stop every loop there is, as reduced motion does', () => {
    show(<SkinLayer still />);
    expect(layer()!.matches('[data-still]')).toBe(true);
    show(<SkinLayer />);
    expect(layer()!.matches('[data-still]')).toBe(false);
    show(<SkinLayer still={false} />);
    expect(layer()!.matches('[data-still]')).toBe(false);
    // the particles are not there; what is left of the reduced rule's loops is on the strip
    expect(declared('[data-still] .skinlayer__strip *')).toMatch(/^\s*animation: none !important;\s*$/);
  });

  it('the ground alone is small, whatever the window’s height', async () => {
    const backdrop = vi.fn(winter.backdrop);
    chunk.alter = (art) => ({ ...art, backdrop });
    box = { width: 390, height: 187 };
    show(<SkinLayer still ground />);
    await until(scene);
    // 1.25 CSS px per art px
    expect([stripCanvas()!.width, scene()!.style.transform]).toEqual([312, 'scale(0.625)']);
    expect(one('.skinlayer__back')).toBeNull();
    expect(backdrop).not.toHaveBeenCalled();
    windowHeight(500);
    await act(() => new Promise<void>((r) => { setTimeout(r, 200); }));
    expect([stripCanvas()!.width, scene()!.style.transform]).toEqual([312, 'scale(0.625)']);
  });
});

describe('a season that was asked for', () => {
  const christmas = () => new Date(2027, 11, 25);
  const skinWith = (skin: string | undefined, season: 'spring' | null | undefined, now: () => Date) => {
    act(() => root.render(null));
    show(<SkinLayer season={season} />, fixedPrefsStore(skin === undefined ? null : { skin }), now);
    return layer()?.dataset.skin;
  };

  it.each([undefined, 'auto', 'seasons', 'all'])('is what Automatic shows, on any day (%s)', (skin) => {
    expect(skinWith(skin, 'spring', christmas)).toBe('spring');
    expect(skinWith(skin, 'spring', jan20)).toBe('spring');
    // nobody has asked for one: today's
    const todays = skin === 'seasons' ? 'winter' : 'christmas';
    expect([skinWith(skin, null, christmas), skinWith(skin, undefined, christmas)]).toEqual([todays, todays]);
  });

  it('leaves a skin that was chosen alone', () => {
    expect(skinWith('christmas', 'spring', jan20)).toBe('christmas');
    expect(skinWith('winter', 'spring', christmas)).toBe('winter');
  });

  it('is shown for a chosen skin that has no drawings here, which counts as Automatic', () => {
    expect(skinWith('halloween', 'spring', christmas)).toBe('spring');
  });

  it('draws nothing with the skin off', () => {
    expect(skinWith('off', 'spring', christmas)).toBeUndefined();
    expect(container.innerHTML).toBe('');
  });
});

describe('skins.css', () => {
  /** What the block opened by `opening` hides: the selectors of a rule in it that says `display: none`. */
  const hiddenIn = (opening: string) => {
    const [, rules = ''] = new RegExp(`${opening.replace(/[()]/g, '\\$&')}\\s*\\{((?:[^{}]*\\{[^{}]*\\})*)[^{}]*\\}`).exec(sheet) ?? [];
    const [, selectors = ''] = /([^{}]*)\{\s*display:\s*none;?\s*\}/.exec(rules) ?? [];
    return selectors.split(',').map((s) => s.trim());
  };

  it('draws no scene in a forced palette, on paper, or where the layer could not be clipped to its host', () => {
    expect(hiddenIn('@media (forced-colors: active)')).toEqual(['.skinlayer', '.skinpreview', '.skincritter']);
    expect(hiddenIn('@media print')).toEqual(['.skinlayer', '.skincritter']);
    expect(hiddenIn('@supports not (overflow: clip)')).toEqual(['.skinlayer']);
    // each outdoes `display: flex` by coming after it
    for (const opening of ['@media (forced-colors: active)', '@media print', '@supports not (overflow: clip)']) {
      expect(sheet.indexOf(opening)).toBeGreaterThan(sheet.indexOf('.skinlayer {'));
    }
  });

  it('a piece that travels has a place of its own to stand still in: a drop where it lands, a puff part of the way up', () => {
    const drop = declared(".skinlayer__strip > [data-part='drop']");
    expect(drop).toMatch(/^\s*transform: translate\(calc\(var\(--skin-span-x\) \* 0\.4\), var\(--skin-span-y\)\);/);
    const puff = declared(".skinlayer__strip > [data-part='puff']");
    expect(puff).toMatch(
      /^\s*transform: translate\(calc\(var\(--skin-span-x\) \* var\(--skin-rest\)\), calc\(var\(--skin-span-y\) \* var\(--skin-rest\)\)\);/,
    );
    expect(puff).toMatch(/opacity: calc\(0\.2 \+ var\(--skin-rest\) \* 0\.6\);/);
  });

  it('a crossing piece has nothing but its motion to move it, and spends the end of its time on the far side', () => {
    const rule = declared(".skinlayer__strip > [data-part='cross']");
    expect(rule.trim()).toBe('animation: skin-cross var(--skin-dur) linear var(--skin-delay) infinite;');
    const steps = /@keyframes skin-cross\s*\{((?:[^{}]*\{[^{}]*\})*)/.exec(sheet)![1];
    const at = (stop: string) => new RegExp(`(?:^|\\s)${stop}\\s*\\{\\s*transform: ([^;]*);`).exec(steps)?.[1];
    expect(at('0%')).toBe('translate(var(--skin-from), 0)');
    expect(at('70%')).toBe('translate(calc(var(--skin-from) + var(--skin-span-x)), 0)');
    expect(at('100%')).toBe(at('70%'));
  });

  it('moves only transform and opacity, and stops everything under reduced motion', () => {
    const keyframes = [...sheet.matchAll(/@keyframes\s+([\w-]+)\s*\{((?:[^{}]*\{[^{}]*\})*)[^{}]*\}/g)];
    // the three the boards moved by `top` and `left` are among them
    expect(keyframes.map(([, name]) => name)).toEqual(expect.arrayContaining(['skin-fall', 'skin-drop', 'skin-puff']));
    for (const [, name, body] of keyframes) {
      const moved = new Set([...body.matchAll(/([a-z-]+)\s*:/g)].map((m) => m[1]));
      expect([...moved].filter((p) => p !== 'transform' && p !== 'opacity'), name).toEqual([]);
    }
    const reduced = /@media \(prefers-reduced-motion: reduce\)\s*\{([^{}]*)\{([^{}]*)\}/.exec(sheet)!;
    expect(reduced[2]).toMatch(/animation:\s*none/);
    for (const moving of ['.skinlayer__pics', '.skinlayer__field', '.skinlayer__field *', '.skinlayer__strip *']) {
      expect(reduced[1].split(',').map((s) => s.trim())).toContain(moving);
    }
  });
});
