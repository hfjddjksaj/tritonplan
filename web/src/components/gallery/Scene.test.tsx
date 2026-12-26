/** The scenery behind the gallery's pages: which one stands there, and how one gives way to another. The art is the real one. */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, StrictMode, type ReactNode } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { loadArt } from '../../lib/skins/art';
import type { SkinArt } from '../../lib/skins/art/types';
import type { SkinId } from '../../lib/skins/calendar';
import { createPrefsStore, fixedPrefsStore, type PrefsStore } from '../../lib/skins/store';
import { SkinProvider } from '../skins/SkinProvider';
import { FADE_MS, Scene, SceneStrip } from './Scene';

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

/** Skins whose drawings are still on their way, and how often each scene has been drawn. */
const art = vi.hoisted(() => ({ held: new Set<string>(), lost: false, drawn: [] as string[], letGo: [] as (() => void)[] }));
vi.mock('../../lib/skins/art', async (importOriginal) => {
  const real = await importOriginal<typeof import('../../lib/skins/art')>();
  const load = async (skin: SkinId): Promise<SkinArt | null> => {
    if (art.lost) throw new TypeError('Failed to fetch dynamically imported module');
    const found = (await real.loadArt(skin))!;
    if (art.held.has(skin)) await new Promise<void>((r) => { art.letGo.push(r); });
    return { ...found, strip: (w, seed) => { art.drawn.push(skin); return found.strip(w, seed); } };
  };
  return { ...real, loadArt: vi.fn(load) };
});
function letGo() {
  art.held.clear();
  for (const go of art.letGo.splice(0)) go();
}

const christmas = () => new Date(2027, 11, 25);
const january = () => new Date(2027, 0, 20); // plain winter
const account = (skin?: string): PrefsStore => createPrefsStore({ initial: skin ? { skin } : null, send: async () => true });

let container: HTMLDivElement;
let root: Root;
/** The most scenes there have been at once. */
let most: number;
let census: MutationObserver;

// The first import of a chunk takes as long as it takes; from then on it is there in a turn.
beforeAll(async () => {
  await Promise.all([import('../../lib/skins/field'), ...(['christmas', 'halloween', 'winter', 'spring', 'summer', 'autumn'] as const).map(loadArt)]);
});
beforeEach(() => {
  vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
  art.lost = false;
  art.held.clear();
  art.letGo.length = 0;
  art.drawn.length = 0;
  vi.mocked(loadArt).mockClear();
  vi.stubGlobal('ResizeObserver', class {
    constructor(private report: ResizeObserverCallback) {}
    observe() { this.report([{ contentRect: { width: 1104, height: 840 } } as ResizeObserverEntry], this as unknown as ResizeObserver); }
    disconnect() {}
  });
  container = document.createElement('div');
  document.body.appendChild(container);
  most = 0;
  census = new MutationObserver(() => { most = Math.max(most, layers().length); });
  census.observe(container, { childList: true, subtree: true });
  root = createRoot(container);
});
afterEach(() => {
  act(() => root.unmount());
  census.disconnect();
  container.remove();
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

/** Lets what has arrived be drawn. No time passes for the fade. */
async function settle() {
  for (let i = 0; i < 12; i++) await act(() => new Promise<void>((r) => { setImmediate(r); }));
}
const pass = (ms: number) => act(() => { vi.advanceTimersByTime(ms); });
function show(quarter: string | null | undefined, { store = account(), now = christmas, beside }: { store?: PrefsStore; now?: () => Date; beside?: ReactNode } = {}) {
  act(() => root.render(<SkinProvider store={store} seed={7} now={now}>{beside}<Scene quarter={quarter} /></SkinProvider>));
}
const layers = () => [...container.querySelectorAll<HTMLElement>('.gal-scene > *')];
const skinOf = (layer: Element) => layer.querySelector<HTMLElement>('.skinlayer')?.dataset.skin;
/** What stands there, from the back: its skin, and whether it is on its way out. */
const seen = () => layers().map((l) => `${skinOf(l)}${l.hasAttribute('data-leaving') ? ' leaving' : ''}`);
const isDrawn = (layer: Element) => layer.querySelector('.skinlayer__scene') !== null;

describe('what stands there', () => {
  it('today’s skin where no quarter is on screen, still, with nothing in the air and nothing to press', async () => {
    show(null);
    await settle();
    expect(seen()).toEqual(['christmas']);
    expect(isDrawn(layers()[0])).toBe(true);
    expect(container.querySelector('.skinlayer[data-still]')).not.toBeNull();
    expect(container.querySelector('.skinlayer__field, button, a')).toBeNull();
    expect(container.querySelector('.gal-scene')!.getAttribute('aria-hidden')).toBe('true');
  });

  it.each([['WI27', 'winter'], ['SP26', 'spring'], ['S126', 'summer'], ['S226', 'summer'], ['FA26', 'autumn']])('%s: its season, whatever day it is', async (quarter, skin) => {
    show(quarter);
    await settle();
    expect(seen()).toEqual([skin]);
    expect(isDrawn(layers()[0])).toBe(true);
  });

  it('a skin that was chosen, whatever the quarter; and nothing with the skin off', async () => {
    show('SP26', { store: fixedPrefsStore({ skin: 'halloween' }) });
    await settle();
    expect(seen()).toEqual(['halloween']);
    act(() => root.render(null));
    show('SP26', { store: fixedPrefsStore({ skin: 'off' }) });
    await settle();
    expect(container.querySelector('.skinlayer')).toBeNull();
  });

  it('nothing before anybody knows the quarter, and what stood there while the next one is looked up', async () => {
    const store = account();
    show(undefined, { store });
    await settle();
    expect(seen()).toEqual([]);
    show('FA25', { store });
    await settle();
    expect(seen()).toEqual(['autumn']);
    const [tree] = layers();
    show(undefined, { store });
    await settle();
    pass(1000);
    expect(layers()).toEqual([tree]);
    expect(seen()).toEqual(['autumn']);
  });
});

describe('from one quarter to another', () => {
  let store: PrefsStore;
  beforeEach(async () => {
    store = account();
    show('FA26', { store });
    await settle();
    most = 0;
  });

  it('waits until the next scene is drawn, then takes 0.3 s: two, and then one', async () => {
    const [autumn] = layers();
    art.held.add('winter');
    show('WI27', { store });
    await settle();
    pass(5000); // a slow connection: what was there stands
    expect(seen()).toEqual(['autumn', 'winter']);
    expect(layers().map(isDrawn)).toEqual([true, false]);

    letGo();
    await settle();
    expect(seen()).toEqual(['autumn leaving', 'winter']);
    expect(layers()[0]).toBe(autumn);
    const [, winter] = layers();
    expect(isDrawn(winter)).toBe(true);
    pass(FADE_MS - 1);
    expect(seen()).toEqual(['autumn leaving', 'winter']);
    pass(1);
    expect(seen()).toEqual(['winter']);
    expect(layers()[0]).toBe(winter); // the one that was drawn, not another
    expect(art.drawn).toEqual(['autumn', 'winter']);
  });

  it('gallery.css fades for as long, the old one out and the new one in', () => {
    const css = readFileSync(join(import.meta.dirname, '../../styles/gallery.css'), 'utf8');
    expect(FADE_MS).toBe(300);
    expect(/\.gal-scene__layer\[data-leaving\]\s*\{([^}]*)\}/.exec(css)![1]).toMatch(/animation: gal-leave 0\.3s ease forwards;/);
    expect(/\.gal-scene \.skinlayer__pics\s*\{([^}]*)\}/.exec(css)![1]).toMatch(/animation-duration: 0\.3s;/);
  });

  it('another quarter of the same season leaves everything as it is', async () => {
    const [autumn] = layers();
    show('FA22', { store });
    await settle();
    pass(1000);
    expect(layers()).toEqual([autumn]);
    expect([art.drawn, most]).toEqual([['autumn'], 0]);
  });

  it('three changes within 0.2 s end with the last one alone, and never show more than two', async () => {
    for (const quarter of ['WI27', 'SP26', 'S126']) {
      show(quarter, { store });
      await settle(); // each has the time to be drawn
      pass(60);
    }
    for (let i = 0; i < 3; i++) { pass(FADE_MS); await settle(); }
    expect(seen()).toEqual(['summer']);
    expect(most).toBe(2);
    expect(art.drawn).not.toContain('spring'); // passed over: it was over before its turn came
  });

  it('nor do they when nothing has been drawn yet in between', async () => {
    art.held = new Set(['winter', 'spring', 'summer']);
    for (const quarter of ['WI27', 'SP26', 'S126']) {
      show(quarter, { store });
      await settle();
      pass(60);
    }
    expect(seen()).toEqual(['autumn', 'summer']);
    letGo();
    await settle();
    pass(FADE_MS);
    expect(seen()).toEqual(['summer']);
    expect(most).toBe(2);
    expect(art.drawn).toEqual(['autumn', 'summer']);
  });

  it('there and back again before the other is drawn: the first has never moved', async () => {
    const [autumn] = layers();
    art.held.add('winter');
    show('WI27', { store });
    await settle();
    show('FA25', { store });
    await settle();
    letGo();
    await settle();
    pass(1000);
    expect(layers()).toEqual([autumn]);
    expect(seen()).toEqual(['autumn']);
  });

  it('a scene that cannot be had does not take the old one along', async () => {
    art.lost = true;
    show('WI27', { store });
    await settle();
    pass(1000);
    expect(seen()[0]).toBe('autumn');
    art.lost = false;
    show('SP26', { store });
    await settle();
    pass(FADE_MS);
    expect(seen()).toEqual(['spring']);
  });

  it('under reduced motion there is only ever one', async () => {
    vi.stubGlobal('matchMedia', (media: string) => ({ media, matches: media.includes('reduced-motion'), addEventListener() {}, removeEventListener() {} }));
    for (const [quarter, skin] of [['WI27', 'winter'], ['SP26', 'spring'], ['FA26', 'autumn']]) {
      show(quarter, { store });
      expect(layers().length).toBe(1);
      await settle();
      expect(seen()).toEqual([skin]);
    }
    expect(most).toBe(1);
  });

  it('works twice over in StrictMode', async () => {
    const strict = (quarter: string) => act(() => root.render(<StrictMode><SkinProvider store={store} seed={7} now={christmas}><Scene quarter={quarter} /></SkinProvider></StrictMode>));
    strict('FA26');
    await settle();
    strict('SP26');
    await settle();
    expect(seen()).toEqual(['autumn leaving', 'spring']);
    pass(FADE_MS);
    expect(seen()).toEqual(['spring']);
  });
});

describe('between a quarter and today’s skin', () => {
  it('fades like any other change', async () => {
    const store = account();
    show(null, { store });
    await settle();
    show('WI27', { store });
    await settle();
    expect(seen()).toEqual(['christmas leaving', 'winter']);
    pass(FADE_MS);
    show(null, { store });
    await settle();
    expect(seen()).toEqual(['winter leaving', 'christmas']);
    pass(FADE_MS);
    expect(seen()).toEqual(['christmas']);
  });

  it('is no change at all where today’s is that season’s, or where a skin was chosen', async () => {
    for (const [store, now] of [[account(), january], [account('halloween'), christmas]] as const) {
      act(() => root.render(null));
      art.drawn.length = 0;
      show(null, { store, now });
      await settle();
      const [before] = layers(), scene = before.querySelector('.skinlayer__scene');
      show('WI27', { store, now });
      await settle();
      show(null, { store, now });
      await settle();
      expect(layers()).toEqual([before]);
      expect(before.querySelector('.skinlayer__scene')).toBe(scene);
      expect(art.drawn.length).toBe(1);
    }
  });
});

it('another choice in Appearance shows at once, and the quarter’s season is back with Automatic', async () => {
  const store = account();
  show('SP26', { store });
  await settle();
  act(() => store.set({ skin: 'halloween' }));
  await settle();
  expect(seen()).toEqual(['halloween']);
  act(() => store.set({ skin: 'off' }));
  await settle();
  expect(container.querySelector('.skinlayer')).toBeNull();
  act(() => store.set({ skin: 'all' }));
  await settle();
  expect(seen()).toEqual(['spring']);
  expect(isDrawn(layers()[0])).toBe(true);
});

it('whatever else happens on the page, the scene is neither drawn nor put together again', async () => {
  const store = account();
  show('SP26', { store, beside: <p>a</p> });
  await settle();
  const nodes = [...container.querySelectorAll('.gal-scene *')];
  const changes: MutationRecord[] = [];
  const watcher = new MutationObserver((records) => changes.push(...records));
  watcher.observe(container.querySelector('.gal-scene')!, { childList: true, subtree: true, attributes: true });
  for (const typed of ['ab', 'abc', 'abcd']) show('SP26', { store, beside: <p>{typed}</p> });
  await settle();
  expect(container.querySelector('p')!.textContent).toBe('abcd');
  expect([...container.querySelectorAll('.gal-scene *')]).toEqual(nodes);
  expect(changes).toEqual([]);
  expect(art.drawn).toEqual(['spring']);
  watcher.disconnect();
});

describe('the strip at the foot of a phone’s heading', () => {
  const strip = (skin: string, now = christmas) => {
    act(() => root.render(<SkinProvider store={fixedPrefsStore({ skin })} seed={7} now={now}><SceneStrip /></SkinProvider>));
    return container.querySelector<HTMLElement>('.gal-strip')!;
  };

  it('is today’s ground alone, for the eye only', async () => {
    const el = strip('all');
    await settle();
    expect(skinOf(el)).toBe('christmas');
    expect(isDrawn(el)).toBe(true);
    expect(el.querySelector('.skinlayer__back, .skinlayer__field, button')).toBeNull();
    expect(el.getAttribute('aria-hidden')).toBe('true');
  });

  it('has more room for a holiday’s, which stands higher, and none with the skin off', () => {
    expect(strip('all').hasAttribute('data-tall')).toBe(true);
    expect(strip('seasons').hasAttribute('data-tall')).toBe(false);
    expect(strip('off').childNodes.length).toBe(0); // gallery.css: empty, it is only the space between the words and the list
  });
});
