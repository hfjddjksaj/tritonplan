import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, StrictMode } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import type { Me } from '../../lib/cloud/api';
import { resetAnswersForTests } from '../../lib/gallery/answers';
import type { FileView } from '../../lib/gallery/file';
import type { CourseListing, ListedFile } from '../../lib/gallery/listing';
import { go } from '../../lib/gallery/nav';
import { KEEP_BYTES } from '../../lib/gallery/page-loader';
import { resetTabForTests } from '../../lib/gallery/tab';
import { nav } from '../../lib/nav';
import { resetLocalAppearanceForTests } from '../../lib/skins/local';
import GalleryApp from './GalleryApp';

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const id = (short: string) => `0b0e1a52-7c1f-4d7e-9a55-${short.padStart(12, '0')}`;
const [SYLLABUS, DECK, OLD, NEW] = ['a1', 'b1', 'c1', 'c2'].map(id) as [string, string, string, string];
const SAM: Me = { email: 'sam@ucsd.edu', hasPassword: true, hasGoogle: false };
const ANA: Me = { email: 'ana@ucsd.edu', hasPassword: true, hasGoogle: true };
const json = (status: number, body: unknown) => new Response(JSON.stringify(body), { status });

const view = (of: Partial<FileView> & { id: string }): FileView => ({
  course: 'MATH 20D', quarter: 'WI27', kind: 'syllabus', title: null, instructors: ['Dana Whitfield'], pages: 6,
  sizes: Array.from({ length: of.pages ?? 6 }, (): [number, number] => (of.kind === 'slides' ? [2000, 1125] : [1545, 2000])),
  ...of,
});
const listed = ({ id, title, pages, number }: FileView): ListedFile => ({ id, title, pages, number });

/** The box that scrolls, as large as on a screen of 1440 by 900: the bar over it takes no room here. */
let paper: { width: number; view: number };
let resized: (() => void)[];
/** Unlike jsdom, a browser goes no further down than there is something, and forgets that it was further down. */
let tops: WeakMap<Element, number>;
function endOf(box: Element): number {
  const all = [...box.querySelectorAll<HTMLElement>('.gal-paper')];
  const gap = parseFloat(box.querySelector<HTMLElement>('.gal-pages')?.style.gap ?? '0');
  return all.length ? Math.max(0, 24 + all.reduce((sum, p) => sum + parseFloat(p.style.height) + gap, -gap) + 60 - paper.view) : 0;
}
const topNow = (box: Element, to = tops.get(box) ?? 0) => {
  const top = box.matches('.gal-view, .gal-main') ? Math.min(to, endOf(box)) : to;
  tops.set(box, Math.max(0, top));
  return tops.get(box)!;
};

function startServer() {
  const files = [view({ id: SYLLABUS }), view({ id: DECK, kind: 'slides', title: 'Lecture 1: Models', pages: 34, instructors: ['Dana Whitfield', 'Joon Haneul'] })];
  const srv = {
    who: ANA as Me | null,
    access: true,
    files,
    listing: {
      course: 'MATH 20D',
      quarters: [{ quarter: 'WI27', instructors: [{ name: 'Dana Whitfield', syllabi: [listed(files[0]!)], slides: [listed(files[1]!)] }] }],
    } as CourseListing,
    /** Answers instead of the usual ones, by path under /api/gallery, or by a whole path. */
    instead: {} as Record<string, () => Response | Promise<Response>>,
    /** Of every page: what it is answered with instead of its image. */
    page: null as ((n: number) => Response | Promise<Response> | undefined) | null,
    /** What the image of a page weighs. */
    bytes: 1000,
    calls: [] as string[],
    signals: new Map<string, AbortSignal>(),
  };
  vi.stubGlobal('fetch', vi.fn(async (url: string, init?: RequestInit) => {
    const path = url.replace('/api/gallery', '');
    srv.calls.push(path);
    if (init?.signal) srv.signals.set(path, init.signal);
    const instead = srv.instead[path];
    if (instead) return instead();
    if (url === '/api/me') return srv.who ? json(200, { ...srv.who, gallery: true }) : json(401, { error: 'unauthorized', gallery: true });
    if (path === '/courses') return json(200, { courses: [{ course: 'MATH 20D', syllabi: 1, slides: 1, quarters: ['WI27'] }] });
    if (path === '/courses/MATH-20D') return json(200, srv.listing);
    if (path.startsWith('/courses/')) return json(404, { error: 'not_found' });
    if (!srv.who) return json(401, { error: 'unauthorized' });
    if (path === '/access') return json(200, { access: srv.access, owner: false, questions: 0 });
    const asked = /^\/files\/([^/]+)(?:\/pages\/(\d+))?$/.exec(path);
    if (!asked) return json(200, {});
    if (!srv.access) return json(403, { error: 'ucsd_only' });
    const file = srv.files.find((f) => f.id === asked[1]);
    if (asked[2]) {
      const other = srv.page?.(Number(asked[2]));
      if (other) return other;
    }
    if (!file) return json(404, { error: 'not_found' });
    return asked[2] ? { ok: true, status: 200, blob: async () => ({ size: srv.bytes }) } as unknown as Response : json(200, file);
  }));
  return srv;
}

let srv: ReturnType<typeof startServer>;
let container: HTMLDivElement;
let root: Root;
let made: string[];
let revoked: string[];
const style = document.createElement('style');
style.textContent = '.gal-view, .gal-main, .rail__scroll { overflow-y: auto }';

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'Date'] }); // moved on by `settle`
  Element.prototype.scrollIntoView = vi.fn(); // not in jsdom
  paper = { width: 820, view: 782 };
  resized = [];
  tops = new WeakMap();
  Object.defineProperty(HTMLElement.prototype, 'scrollTop', {
    configurable: true,
    get(this: HTMLElement) { return topNow(this); },
    set(this: HTMLElement, to: number) { topNow(this, to); },
  });
  made = [];
  revoked = [];
  srv = startServer();
  localStorage.clear();
  sessionStorage.clear();
  document.head.append(style);
  vi.stubGlobal('URL', Object.assign(URL, {
    createObjectURL: () => { made.push(`blob:x/${made.length + 1}`); return made.at(-1)!; },
    revokeObjectURL: (url: string) => { revoked.push(url); },
  }));
  vi.stubGlobal('ResizeObserver', class {
    constructor(private report: () => void) {}
    observe() { resized.push(this.report); }
    disconnect() { resized = resized.filter((r) => r !== this.report); }
  });
  vi.spyOn(HTMLElement.prototype, 'clientWidth', 'get').mockImplementation(function (this: HTMLElement) { return this.matches('.gal-pages') ? paper.width : this.matches('.gal-view') ? paper.width + 40 : 0; });
  vi.spyOn(HTMLElement.prototype, 'clientHeight', 'get').mockImplementation(function (this: HTMLElement) { return this.matches('.gal-view') ? paper.view : 0; });
  vi.spyOn(Element.prototype, 'getBoundingClientRect').mockImplementation(function (this: Element) {
    return { top: this.matches('.gal-pages') ? 24 - scroller()!.scrollTop : 0 } as DOMRect;
  });
  container = document.createElement('div');
  document.body.appendChild(container);
  root = createRoot(container);
});
afterEach(() => {
  act(() => root.unmount());
  container.remove();
  style.remove();
  Reflect.deleteProperty(HTMLElement.prototype, 'scrollTop');
  resetAnswersForTests();
  resetTabForTests();
  resetLocalAppearanceForTests();
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  window.history.replaceState(null, '', '/');
});

/** Until everything has been answered, and the view has rested long enough for its pages to be asked for. */
const settle = async () => {
  for (let i = 0; i < 3; i++) {
    await act(async () => { await vi.advanceTimersByTimeAsync(100); });
    for (let j = 0; j < 5; j++) await act(() => new Promise<void>((r) => { setImmediate(r); }));
    container.querySelectorAll('.gal-view, .gal-main').forEach((box) => topNow(box)); // what each layout does
  }
};
async function open(path: string) {
  window.history.replaceState(null, '', path);
  act(() => root.render(<StrictMode><GalleryApp onClosed={() => {}} /></StrictMode>));
  await settle();
}
const openFile = (file = SYLLABUS) => open(`/gallery/f/${file}`);
async function reload() {
  act(() => root.unmount());
  resetAnswersForTests();
  root = createRoot(container);
  act(() => root.render(<StrictMode><GalleryApp onClosed={() => {}} /></StrictMode>));
  await settle();
}
const onAPhone = () => {
  paper = { width: 390, view: 784 };
  vi.stubGlobal('matchMedia', (media: string) => ({ media, matches: media.includes('760px'), addEventListener() {}, removeEventListener() {} }));
};
const el = <E extends HTMLElement>(selector: string) => document.body.querySelector<E>(selector);
const scroller = () => el('.gal-view');
const heading = () => container.querySelector('main h1')?.textContent;
const address = () => window.location.pathname;
const sheets = () => [...container.querySelectorAll<HTMLElement>('.gal-paper')];
/** The pages that have an image, and those that say something else. */
const shown = () => sheets().flatMap((s, i) => (s.querySelector('img') ? [i + 1] : []));
const said = (n: number) => sheets()[n - 1]!.textContent;
const pagesAsked = (file = SYLLABUS) => srv.calls.flatMap((c) => (c.startsWith(`/files/${file}/pages/`) ? [Number(c.split('/').at(-1))] : []));
const timesAsked = (path: string) => srv.calls.filter((c) => c === path).length;
const number = () => el<HTMLInputElement>('input[aria-label="Page number"]')!;
const dialogs = () => [...document.body.querySelectorAll<HTMLElement>('[role="dialog"]')].map((d) => d.getAttribute('aria-label'));
const named = (label: string) => {
  const found = [...document.body.querySelectorAll<HTMLElement>('button, a')].find((b) => (b.getAttribute('aria-label') ?? b.textContent?.trim()) === label);
  if (!found) throw new Error(`no "${label}" in: ${document.body.textContent}`);
  return found;
};
async function click(target: string | HTMLElement) {
  await act(async () => {
    const button = typeof target === 'string' ? named(target) : target;
    button.focus();
    button.click();
  });
  await settle();
}
const type = (input: HTMLInputElement, value: string) => act(() => {
  Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!.call(input, value);
  input.dispatchEvent(new Event('input', { bubbles: true }));
});
const enter = (input: HTMLInputElement) => act(async () => { input.form!.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true })); });
/** The pages scrolled to `top`; `at` a page: that one at the top of the view. */
const scrollTo = async (top: number, rest = true) => {
  act(() => {
    scroller()!.scrollTop = top;
    scroller()!.dispatchEvent(new Event('scroll'));
  });
  if (rest) await settle();
};
const topOf = (page: number, height = 1061, gap = 18) => 24 + (page - 1) * (height + gap);
async function travel(by: number) {
  act(() => window.history.go(by)); // which jsdom does a moment later
  await settle();
}
async function backToTheTab() {
  const spy = vi.spyOn(document, 'visibilityState', 'get').mockReturnValue('visible');
  await act(async () => { document.dispatchEvent(new Event('visibilitychange')); });
  await settle();
  spy.mockRestore();
}
async function openAnother(file: string) {
  act(() => go({ page: 'file', id: file }));
  await settle();
}
const aMinuteLater = () => vi.setSystemTime(Date.now() + 61_000);

describe('an open file', () => {
  it('says what it is and whose, how far one is, and lets everybody report it', async () => {
    await openFile();
    expect(heading()).toBe('Syllabus');
    expect(el('.gal-bar__meta')!.textContent).toBe('MATH 20D, 2027 Winter, Dana Whitfield');
    expect([number().value, number().closest('label')!.textContent]).toEqual(['1', 'Page  of 6']);
    expect(document.title).toBe('MATH 20D syllabus · Syllabus Gallery');
    await click('Report this file');
    expect(dialogs()).toEqual(['Report this file']);
    expect(el('[role="dialog"] .mappop__meta')!.textContent).toBe('MATH 20D syllabus, 2027 Winter, Dana Whitfield');
    expect(container.querySelector('a[download]')).toBeNull();
  });

  it('one of several syllabi has the same name everywhere, also before it has been answered', async () => {
    const first = view({ id: OLD, number: 1 });
    srv.files[0]!.number = 2;
    srv.files.push(first);
    srv.listing.quarters[0]!.instructors[0]!.syllabi = [listed(first), listed(srv.files[0]!)];
    await openFile(OLD);
    let answered!: () => void;
    srv.instead[`/files/${SYLLABUS}`] = () => new Promise((r) => { answered = () => r(json(200, srv.files[0])); });
    const names = () => [heading(), el('.gal-file[aria-current] .gal-file__name')!.textContent, document.title];
    expect(names()).toEqual(['Syllabus 1', 'Syllabus 1', 'Syllabus 1, MATH 20D · Syllabus Gallery']);
    await openAnother(SYLLABUS);
    expect(names()).toEqual(['Syllabus 2', 'Syllabus 2', 'Syllabus 2, MATH 20D · Syllabus Gallery']);
    await act(async () => answered());
    await settle();
    expect(names()).toEqual(['Syllabus 2', 'Syllabus 2', 'Syllabus 2, MATH 20D · Syllabus Gallery']);
    await click('Report this file');
    expect(el('[role="dialog"] .mappop__meta')!.textContent).toBe('MATH 20D syllabus, 2027 Winter, Dana Whitfield, Syllabus 2');
  });

  it('a deck goes by its title, with everybody who taught it', async () => {
    await openFile(DECK);
    expect([heading(), el('.gal-bar__meta')!.textContent, document.title]).toEqual([
      'Lecture 1: Models', 'MATH 20D, 2027 Winter, Dana Whitfield, Joon Haneul', 'Lecture 1: Models, MATH 20D · Syllabus Gallery',
    ]);
  });

  it('every page has its place at its own height before it has come', async () => {
    srv.files[0]!.sizes[2] = [2000, 1125];
    srv.page = () => new Promise(() => {});
    await openFile();
    expect(sheets().map((s) => s.style.height)).toEqual(['1061px', '1061px', '461px', '1061px', '1061px', '1061px']);
    expect(shown()).toEqual([]);
  });

  it('only the pages in view, and two on either side, have an image and are asked for', async () => {
    await openFile(DECK);
    expect(shown()).toEqual([1, 2, 3, 4]); // two of them in view
    expect(pagesAsked(DECK)).toEqual([1, 2, 3, 4]);
    await scrollTo(topOf(20, 461));
    expect(shown()).toEqual([18, 19, 20, 21, 22, 23]);
    expect(pagesAsked(DECK).slice(4).sort((a, b) => a - b)).toEqual([18, 19, 20, 21, 22, 23]);
    const image = sheets()[19]!.querySelector('img')!;
    expect([image.alt, image.draggable]).toEqual(['Page 20 of 34', false]);
  });

  it('what one scrolls back to is there at once and not asked for again', async () => {
    await openFile(DECK);
    await scrollTo(topOf(20, 461));
    const asked = srv.calls.length;
    await scrollTo(0, false);
    expect(shown()).toEqual([1, 2, 3, 4]);
    await settle();
    expect(srv.calls).toHaveLength(asked);
    expect(revoked).toEqual([]);
  });

  it('nothing is asked for while the pages fly by', async () => {
    srv.files.push(view({ id: NEW, kind: 'slides', title: 'The whole course', pages: 400 }));
    await openFile(NEW);
    const asked = srv.calls.length;
    for (let n = 2; n <= 390; n += 3) {
      await scrollTo(topOf(n, 461), false);
      await act(async () => { await vi.advanceTimersByTimeAsync(16); }); // a frame
    }
    expect(srv.calls).toHaveLength(asked);
    await settle();
    expect(pagesAsked(NEW).slice(4).sort((a, b) => a - b)).toEqual([387, 388, 389, 390, 391, 392]);
  });

  it('a page in view does not draw the other 399 again', async () => {
    await openFile(DECK);
    const drawn = sheets();
    const changed = new Set<Node>();
    const watcher = new MutationObserver((all) => all.forEach((m) => changed.add(m.target)));
    drawn.forEach((s) => watcher.observe(s, { childList: true, attributes: true, subtree: true }));
    await scrollTo(topOf(2, 461));
    expect(sheets()).toEqual(drawn);
    expect([...new Set([...changed].map((s) => drawn.indexOf((s as HTMLElement).closest<HTMLElement>('.gal-paper')!) + 1))]).toEqual([5]);
    watcher.disconnect();
  });

  it('that may have explicit images asks for none by itself: only its owner is told that it may', async () => {
    srv.files = [view({ id: DECK, kind: 'slides', title: 'Unit 5', state: 'hidden', reason: 'explicit' })];
    await open(`/gallery/f/${DECK}`);
    await backToTheTab();
    expect(container.querySelectorAll('.gal-paper')).toHaveLength(6);
    expect(srv.calls.filter((c) => c.includes('/pages/'))).toEqual([]);
  });

  it.each<[string, boolean]>([['explicit', false], ['exam', true]])(
    'opened again by the owner: no page is asked for on what was known of it before, but by the new answer (%s: %s)', async (reason, comes) => {
      const deck = (why: string) => view({ id: DECK, kind: 'slides', title: 'Unit 5', pages: 34, state: 'held', reason: why });
      srv.files = [srv.files[0]!, deck('unavailable')];
      await openFile(DECK);
      expect(pagesAsked(DECK)).toEqual([1, 2, 3, 4]);
      await openAnother(SYLLABUS);
      let answer!: () => void;
      srv.instead[`/files/${DECK}`] = () => new Promise((resolve) => { answer = () => resolve(json(200, deck(reason))); });
      await travel(-1);
      expect([address(), sheets().length, pagesAsked(DECK).length]).toEqual([`/gallery/f/${DECK}`, 34, 4]);
      expect(el('.gal-blur')).toBeNull(); // they are on their way, as far as anybody knows
      answer();
      await settle();
      expect([pagesAsked(DECK).length > 4, el('.gal-blur') === null]).toEqual([comes, comes]);
    },
  );

  it('opened again by anybody else: what was known of it is enough', async () => {
    await openFile(DECK);
    await openAnother(SYLLABUS);
    await travel(-1);
    expect([timesAsked(`/files/${DECK}`), pagesAsked(DECK).length]).toEqual([1, 8]);
  });

  it('is not made to be taken along: no menu on a page, no dragging it', async () => {
    await openFile();
    for (const kind of ['contextmenu', 'dragstart']) {
      const e = new Event(kind, { bubbles: true, cancelable: true });
      sheets()[0]!.querySelector('img')!.dispatchEvent(e);
      expect(e.defaultPrevented, kind).toBe(true);
    }
  });

  it('that is so heavy that not all of it can stay keeps what is in view, however soon after a jump', async () => {
    srv.bytes = KEEP_BYTES / 4;
    await openFile(DECK);
    const first = [...made];
    const come: (() => void)[] = [];
    srv.page = () => new Promise((r) => {
      come.push(() => r({ ok: true, status: 200, blob: async () => ({ size: srv.bytes }) } as unknown as Response));
    });
    await scrollTo(topOf(20, 461));
    await scrollTo(0, false);
    const asked = srv.calls.length;
    await act(async () => come.forEach((fn) => fn()));
    for (let i = 0; i < 5; i++) await act(() => new Promise<void>((r) => { setImmediate(r); }));
    expect(revoked.filter((url) => first.includes(url))).toEqual([]);
    expect(shown()).toEqual([1, 2, 3, 4]);
    await settle();
    expect(srv.calls).toHaveLength(asked); // nor is what has gone asked for in a circle
  });

  it('lets go of its images when one leaves', async () => {
    await openFile();
    expect(made).toHaveLength(3);
    act(() => go({ page: 'home' }));
    await settle();
    expect(revoked).toEqual(made);
  });
});

it('the bar stands over the box that scrolls and not in it, so that the scrollbar is as long as the pages are in sight', async () => {
  await openFile();
  expect(scroller()!.contains(el('.gal-pages'))).toBe(true);
  expect(scroller()!.contains(el('.gal-bar'))).toBe(false);
  expect(el('.gal-bar')!.nextElementSibling).toBe(scroller());
});

describe('the number', () => {
  it('follows the scrolling, and is the last one at the very bottom', async () => {
    await openFile();
    await scrollTo(topOf(3) - 300);
    expect(number().value).toBe('3');
    await scrollTo(topOf(7) - 18 + 60 - 782);
    expect(number().value).toBe('6');
  });

  it.each([['5', '5', topOf(5) - 18], ['999', '6', topOf(6) - 18], [' 2 ', '2', topOf(2) - 18], ['0', '1', 0]])(
    '%j and Enter goes to page %s, from where the keys go on', async (typed, page, top) => {
      await openFile();
      await scrollTo(topOf(3));
      number().focus();
      type(number(), typed);
      expect(number().value).toBe(typed);
      await enter(number());
      expect([number().value, scroller()!.scrollTop]).toEqual([page, top]);
      const there = document.activeElement!;
      expect(there).toBe(sheets()[Number(page) - 1]);
      expect([there.getAttribute('role'), there.getAttribute('aria-label')]).toEqual(['group', `Page ${page} of 6`]);
      await settle();
      expect(shown()).toContain(Number(page));
    },
  );

  it.each(['abc', '', '-2', '2.5'])('%j puts the old one back', async (typed) => {
    await openFile();
    await scrollTo(topOf(3));
    type(number(), typed);
    await enter(number());
    expect([number().value, scroller()!.scrollTop]).toEqual(['3', topOf(3)]);
  });

  it('typed and left is as if it had not been', async () => {
    await openFile();
    act(() => number().focus());
    type(number(), '4');
    act(() => number().blur());
    expect([number().value, scroller()!.scrollTop]).toEqual(['1', 0]);
  });

  it('is the one asked for, also where the file ends before that page is at the top', async () => {
    paper.view = 1400;
    await openFile(DECK);
    const end = topOf(35, 461) - 18 + 60 - 1400;
    type(number(), '33');
    await enter(number());
    await scrollTo(end);
    expect(number().value).toBe('33');
    await scrollTo(end - 1); // on from there, it is by what is in view again
    await scrollTo(end);
    expect(number().value).toBe('34');
  });
});

describe('when there is another width', () => {
  /** As the browser says it. */
  const width = async (to: number, height = paper.view) => {
    paper = { width: to, view: height };
    act(() => resized.forEach((report) => report()));
    await settle();
  };

  it('the page one was at stays in view, as far down as it was', async () => {
    await openFile();
    await scrollTo(topOf(4) + 530);
    await width(410);
    expect(sheets()[0]!.style.height).toBe('531px');
    expect(scroller()!.scrollTop).toBeCloseTo(topOf(4, 531) + 265.2, 0);
    expect(number().value).toBe('4');
    await width(820);
    expect(scroller()!.scrollTop).toBeCloseTo(topOf(4) + 530, 0);
  });

  it('also when its top is in view: a phone that is turned', async () => {
    await openFile(DECK);
    await scrollTo(topOf(9, 461) - 200);
    expect(number().value).toBe('9');
    await width(504, 272);
    expect(number().value).toBe('9');
    expect(shown()).toContain(9);
    await width(820, 782);
    expect(scroller()!.scrollTop).toBeCloseTo(topOf(9, 461) - 200, 0);
  });

  it('only another height moves nothing', async () => {
    await openFile();
    await scrollTo(topOf(3));
    await width(820, 400);
    expect([scroller()!.scrollTop, number().value]).toEqual([topOf(3), '3']);
  });
});

describe('the keyboard', () => {
  /** Presses it on what has the focus. The browser scrolls the box around whatever has it then. */
  const press = (key: string, more: KeyboardEventInit = {}) =>
    act(() => { document.activeElement!.dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true, ...more })); });

  it('has the heading from the first load on, and goes to the pages with the first key that scrolls', async () => {
    const h1 = () => container.querySelector('h1')!;
    await openFile();
    expect(document.activeElement).toBe(h1());
    for (const key of ['PageDown', 'PageUp', 'ArrowDown', 'ArrowUp', 'Home', 'End', ' ']) {
      h1().focus();
      press(key);
      expect([key, document.activeElement]).toEqual([key, scroller()]);
    }
    for (const [key, more] of [['Tab'], ['a'], ['ArrowUp', { altKey: true }], ['Home', { ctrlKey: true }]] as [string, KeyboardEventInit?][]) {
      h1().focus();
      press(key, more);
      expect([key, document.activeElement]).toEqual([key, h1()]);
    }
  });

  it('goes to the pages from a button in the bar too, but not with what the button, the menu or the field have a use for', async () => {
    await openFile();
    const zoomIn = container.querySelector<HTMLElement>('[aria-label="Zoom in"]')!;
    const menu = container.querySelector<HTMLElement>('.gal-zoom .msel')!;
    zoomIn.focus();
    press(' ');
    expect(document.activeElement).toBe(zoomIn);
    press('PageDown');
    expect(document.activeElement).toBe(scroller());
    number().focus();
    press('Home');
    expect(document.activeElement).toBe(number());
    menu.focus();
    press('ArrowDown'); // opens it
    expect(document.activeElement).not.toBe(scroller());
    press('PageDown'); // in the list, which is not in the bar
    expect(document.activeElement).not.toBe(scroller());
  });

  it('is left alone where somebody has begun elsewhere', async () => {
    const other = document.createElement('input');
    document.body.append(other);
    other.focus();
    await openFile();
    expect(document.activeElement).toBe(other);
    other.remove();
  });
});

describe('another file', () => {
  const deck = () => container.querySelector<HTMLElement>('.gal-rail:not(.rail--hidden) .gal-file--slides')!;

  it('from the rail is a step of its own, starts at its top, and the first one is let go', async () => {
    await openFile();
    const steps = window.history.length;
    await scrollTo(topOf(4));
    srv.page = (n) => (n > 2 ? new Promise(() => {}) : undefined);
    srv.calls.length = 0;
    const rail = container.querySelector('.gal-rail:not(.rail--hidden)');
    await click(deck());
    expect([address(), heading(), scroller()!.scrollTop, number().value]).toEqual([`/gallery/f/${DECK}`, 'Lecture 1: Models', 0, '1']);
    expect(window.history.length).toBe(steps + 1);
    expect(document.activeElement).toBe(container.querySelector('h1'));
    expect(container.querySelector('.gal-rail:not(.rail--hidden)')).toBe(rail);
    expect(revoked).toHaveLength(6);
    expect(pagesAsked(DECK)).toEqual([1, 2, 3, 4]);
    expect([3, 4].map((n) => srv.signals.get(`/files/${DECK}/pages/${n}`)!.aborted)).toEqual([false, false]);
    srv.page = null;
    await travel(-1);
    expect([address(), heading()]).toEqual([`/gallery/f/${SYLLABUS}`, 'Syllabus']);
    expect([3, 4].map((n) => srv.signals.get(`/files/${DECK}/pages/${n}`)!.aborted)).toEqual([true, true]);
    expect([scroller()!.scrollTop, number().value]).toEqual([topOf(4), '4']);
    expect(shown()).toContain(4);
  });

  it.each<[string, () => Response | Promise<Response>]>([
    ['has come', () => json(200, srv.files[1])],
    ['is still on its way', () => new Promise(() => {})],
    ['is gone', () => json(404, { error: 'not_found' })],
    ['cannot be had', () => json(502, '')],
  ])('Back from one that %s finds the page one was reading, and does so again after Forward', async (_, answer) => {
    await openFile();
    await scrollTo(topOf(4) + 300);
    srv.instead[`/files/${DECK}`] = answer;
    await click(deck());
    for (let i = 0; i < 2; i++) {
      await travel(-1);
      expect([address(), scroller()!.scrollTop, number().value, shown()]).toEqual([`/gallery/f/${SYLLABUS}`, topOf(4) + 300, '4', [2, 3, 4, 5, 6]]);
      expect(document.activeElement).toBe(container.querySelector('h1'));
      await travel(1);
      expect(address()).toBe(`/gallery/f/${DECK}`);
    }
  });

  it('Back to one that cannot be had at first: Try again finds the page as well', async () => {
    await openFile();
    await scrollTo(topOf(4) + 300);
    await click(deck());
    await reload();
    srv.instead[`/files/${SYLLABUS}`] = () => json(502, '');
    await travel(-1);
    expect(heading()).toBe('Something went wrong. Please try again.');
    expect(document.activeElement).toBe(container.querySelector('h1'));
    srv.instead = {};
    await click('Try again');
    expect([heading(), scroller()!.scrollTop, number().value]).toEqual(['Syllabus', topOf(4) + 300, '4']);
  });

  it('shows no image of the one before, not for a moment', async () => {
    await openFile();
    await click(deck());
    await scrollTo(topOf(20, 461));
    const came: string[] = [];
    const watcher = new MutationObserver((all) => all.forEach((m) => m.addedNodes.forEach((n) => {
      for (const image of n instanceof HTMLImageElement ? [n] : n instanceof Element ? n.querySelectorAll('img') : []) came.push(image.src);
    })));
    watcher.observe(container, { childList: true, subtree: true });
    const before = [...made];
    await travel(-1);
    watcher.disconnect();
    expect(came).toHaveLength(3);
    expect(came.filter((src) => before.includes(src))).toEqual([]);
  });

  it('that is on its way: the rail stays, the bar says which one it is, and no page of the last one is left', async () => {
    await openFile();
    let come!: () => void;
    srv.instead[`/files/${DECK}`] = () => new Promise((r) => { come = () => r(json(200, srv.files[1])); });
    await click(deck());
    expect([heading(), sheets().length, deck().getAttribute('aria-current')]).toEqual(['Lecture 1: Models', 0, 'page']);
    await act(async () => come());
    await settle();
    expect(shown()).toEqual([1, 2, 3, 4]);
  });

  it('stands in the place of the one that was asked for: the address is replaced, once', async () => {
    srv.instead[`/files/${OLD}`] = () => json(200, srv.files[0]);
    await open('/gallery/MATH-20D/WI27');
    const steps = window.history.length;
    act(() => go({ page: 'file', id: OLD }));
    await settle();
    expect([address(), heading(), shown()]).toEqual([`/gallery/f/${SYLLABUS}`, 'Syllabus', [1, 2, 3]]);
    expect(window.history.length).toBe(steps + 1);
    expect(pagesAsked()).toEqual([1, 2, 3]);
    expect(pagesAsked(OLD)).toEqual([]);
  });
});

describe('from a course', () => {
  it('the bar and the rail are there before the file has been answered', async () => {
    await open('/gallery/MATH-20D/WI27');
    srv.instead[`/files/${SYLLABUS}`] = () => new Promise(() => {});
    await click('Syllabus');
    expect([heading(), el('.gal-bar__meta')!.textContent]).toEqual(['Syllabus', 'MATH 20D, 2027 Winter, Dana Whitfield']);
    expect(container.querySelector('.gal-rail:not(.rail--hidden)')!.textContent).toContain('Lecture 1: Models');
  });

  it('Upload is for the course of the file', async () => {
    await openFile();
    expect(named('Upload').getAttribute('href')).toBe('/gallery/upload?course=MATH-20D');
  });

  it('the season of its quarter stands beside it', async () => {
    await openFile();
    expect(el('.gal-scene .skinlayer')!.dataset.skin).toBe('winter');
  });
});

describe('a page that does not come', () => {
  it('says so in its own place, and Try again asks for it alone', async () => {
    let broken = true;
    srv.page = (n) => (n === 2 && broken ? json(502, '') : undefined);
    await openFile();
    expect(shown()).toEqual([1, 3]);
    expect(said(2)).toBe("This page didn't load.Try again");
    broken = false;
    srv.calls.length = 0;
    await click('Try again');
    expect(srv.calls).toEqual([`/files/${SYLLABUS}/pages/2`]);
    expect(shown()).toEqual([1, 2, 3]);
    expect(document.activeElement).toBe(sheets()[1]); // not lost with the button
  });

  it('404, and the file is gone too: it says so, with a way to all courses', async () => {
    await openFile();
    srv.files.shift();
    srv.calls.length = 0;
    await scrollTo(topOf(4));
    expect(heading()).toBe('This file is no longer in the gallery.');
    expect(named('All courses').getAttribute('href')).toBe('/gallery');
    expect(srv.calls.filter((c) => c === `/files/${SYLLABUS}`)).toHaveLength(1);
    expect(revoked).toEqual(made);
    expect(document.activeElement).toBe(container.querySelector('h1'));
    const asked = srv.calls.length;
    await settle();
    expect(srv.calls).toHaveLength(asked);
  });

  it('404 and gone, or replaced: its course is asked for again, and lists it no longer', async () => {
    const rows = () => [...container.querySelectorAll('.gal-rail:not(.rail--hidden) .gal-file')].map((a) => [a.getAttribute('href')!.slice(-2), a.getAttribute('aria-current')]);
    await openFile();
    expect(rows()).toEqual([['a1', 'page'], ['b1', null]]);
    const better = view({ id: NEW });
    srv.files = [better, srv.files[1]!];
    srv.instead[`/files/${SYLLABUS}`] = () => json(200, better);
    srv.listing.quarters[0]!.instructors[0]!.syllabi = [listed(better)];
    await scrollTo(topOf(4));
    expect(rows()).toEqual([['c2', 'page'], ['b1', null]]);
    srv.files.shift();
    srv.listing.quarters[0]!.instructors[0]!.syllabi = [];
    srv.page = () => json(404, { error: 'not_found' });
    await scrollTo(0);
    expect(heading()).toBe('This file is no longer in the gallery.');
    expect(rows()).toEqual([['b1', null]]);
  });

  it('404, and another file has taken its place: that one is there, on the same page', async () => {
    await openFile();
    await scrollTo(topOf(2));
    const better = view({ id: NEW });
    srv.files = [better, srv.files[1]!];
    srv.instead[`/files/${SYLLABUS}`] = () => json(200, better);
    const steps = window.history.length;
    await scrollTo(topOf(4));
    expect([address(), heading(), number().value, window.history.length]).toEqual([`/gallery/f/${NEW}`, 'Syllabus', '4', steps]);
    expect(shown()).toEqual([2, 3, 4, 5, 6]);
    expect(pagesAsked(NEW).sort()).toEqual([2, 3, 4, 5, 6]);
  });

  it('404 and replaced while somebody writes a report: it stays, with all they have typed, and goes to the one they meant', async () => {
    await openFile();
    let answer!: () => void;
    srv.page = () => new Promise((r) => { answer = () => r(json(404, { error: 'not_found' })); });
    await scrollTo(topOf(4));
    await click('Report this file');
    await click(el('[role="dialog"] input[type="radio"]')!);
    const text = el<HTMLInputElement>('[role="dialog"] textarea')!;
    act(() => {
      Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, 'value')!.set!.call(text, 'The dates are of last year.');
      text.dispatchEvent(new Event('input', { bubbles: true }));
    });
    srv.instead[`/files/${SYLLABUS}`] = () => json(200, view({ id: NEW }));
    await act(async () => answer());
    await settle();
    expect(address()).toBe(`/gallery/f/${NEW}`);
    expect(dialogs()).toEqual(['Report this file']);
    expect(el<HTMLTextAreaElement>('[role="dialog"] textarea')!.value).toBe('The dates are of last year.');
    await click('Send report');
    expect(dialogs()).toEqual(['Report sent']);
    expect(srv.calls.filter((c) => c.endsWith('/report'))).toEqual([`/files/${SYLLABUS}/report`]);
    act(() => go({ page: 'home' }));
    await settle();
    expect(dialogs()).toEqual([]);
  });

  it('404, and the file is there as before: that page alone has failed, and nothing is asked for in a circle', async () => {
    let answer!: () => void;
    await openFile();
    srv.page = (n) => (n === 4 ? json(404, { error: 'not_found' }) : undefined);
    srv.instead[`/files/${SYLLABUS}`] = () => new Promise((r) => { answer = () => r(json(200, srv.files[0])); });
    srv.calls.length = 0;
    await scrollTo(topOf(3));
    expect(shown().slice(0, 3)).toEqual([1, 2, 3]); // they stay meanwhile
    expect(heading()).toBe('Syllabus');
    await act(async () => answer());
    await settle();
    expect(shown()).toEqual([1, 2, 3, 5]);
    expect(said(4)).toContain("This page didn't load.");
    expect(timesAsked(`/files/${SYLLABUS}`)).toBe(1);
    expect(pagesAsked().filter((n) => n === 4)).toHaveLength(1);
    const asked = srv.calls.length;
    await settle();
    expect(srv.calls).toHaveLength(asked);
  });

  it('too many in an hour: said once over the pages, nothing more is asked for, and Try again goes on', async () => {
    await openFile();
    srv.page = () => json(429, { error: 'rate_limited', retryAfter: 1500 });
    await scrollTo(topOf(4));
    const words = "You've opened a lot of pages this hour. Try again in 25 minutes.";
    expect(container.textContent!.split(words)).toHaveLength(2);
    expect(shown()).toEqual([2, 3]);
    const asked = srv.calls.length;
    await scrollTo(topOf(6));
    await scrollTo(topOf(1));
    expect(srv.calls).toHaveLength(asked);
    expect(shown()).toEqual([1, 2, 3]);
    srv.page = null;
    await scrollTo(topOf(4));
    await click('Try again');
    expect(container.textContent).not.toContain(words);
    expect(shown()).toEqual([2, 3, 4, 5, 6]);
    expect(document.activeElement).toBe(sheets()[3]); // the keys go on from there
  });
});

describe('the session ends while one reads', () => {
  const GATE = 'UCSD account needed';

  it('the pages that are there stay under the check, and closing it leads to the course', async () => {
    await openFile();
    srv.who = null;
    await scrollTo(topOf(3));
    expect(dialogs()).toEqual([GATE]);
    expect([heading(), shown(), address()]).toEqual(['Syllabus', [1, 2, 3], `/gallery/f/${SYLLABUS}`]);
    expect(revoked).toEqual([]);
    const asked = srv.calls.length;
    await settle();
    expect(srv.calls).toHaveLength(asked);
    const steps = window.history.length;
    await click('Close');
    expect(dialogs()).toEqual([]);
    expect([address(), heading()]).toEqual(['/gallery/MATH-20D/WI27', 'MATH 20D 2027 Winter']);
    expect(window.history.length).toBe(steps);
    expect(revoked).toEqual(made);
    expect(document.activeElement).toBe(container.querySelector('h1'));
  });

  it('so also when their right to files ends', async () => {
    await openFile();
    srv.access = false;
    await scrollTo(topOf(3));
    expect(dialogs()).toEqual([GATE]);
    expect(shown()).toEqual([1, 2, 3]);
  });

  it('the same person signs in again: it goes on where it was', async () => {
    await openFile();
    srv.who = null;
    await scrollTo(topOf(4));
    expect(dialogs()).toEqual([GATE]);
    srv.who = ANA;
    await backToTheTab();
    expect(dialogs()).toEqual([]);
    expect([scroller()!.scrollTop, number().value, shown()]).toEqual([topOf(4), '4', [2, 3, 4, 5, 6]]);
  });

  it('somebody else signs in: nothing of it is left, and the page is loaded again', async () => {
    const reload = vi.spyOn(nav, 'reload').mockImplementation(() => {});
    await openFile();
    srv.who = null;
    await scrollTo(topOf(4));
    srv.who = SAM;
    await backToTheTab();
    expect(reload).toHaveBeenCalledTimes(1);
    expect(sheets()).toEqual([]);
    expect(revoked).toEqual(made);
  });

  it('refused, and yet they may: it is not asked who they are for ever', async () => {
    await openFile();
    srv.page = (n) => (n > 3 ? json(401, { error: 'unauthorized' }) : undefined);
    srv.calls.length = 0;
    await scrollTo(topOf(4));
    await settle();
    expect(dialogs()).toEqual([]);
    expect([4, 5, 6].map(said)).toEqual(Array(3).fill("This page didn't load.Try again"));
    expect(timesAsked('/api/me')).toBe(1);
    const asked = srv.calls.length;
    await settle();
    expect(srv.calls).toHaveLength(asked);
  });

  it('refused, and the file cannot be asked for either, as already before: the pages say that they have not come', async () => {
    await openFile();
    srv.instead[`/files/${SYLLABUS}`] = () => json(502, '');
    aMinuteLater();
    await backToTheTab();
    srv.page = () => json(401, { error: 'unauthorized' });
    await scrollTo(topOf(4));
    await settle();
    expect(dialogs()).toEqual([]);
    expect([4, 5, 6].map(said)).toEqual(Array(3).fill("This page didn't load.Try again"));
  });

  it('a report that is being written comes first, and the check after it', async () => {
    await openFile();
    let refuse!: () => void;
    srv.page = () => new Promise((r) => { refuse = () => r(json(401, { error: 'unauthorized' })); });
    await scrollTo(topOf(5));
    await click('Report this file');
    srv.who = null;
    await act(async () => refuse());
    await settle();
    expect(dialogs()).toEqual(['Report this file']);
    await click('Close');
    expect(dialogs()).toEqual([GATE]);
  });

  it('the check lets one report it all the same, over its course', async () => {
    await openFile();
    srv.who = null;
    await scrollTo(topOf(3));
    await click('Report it');
    expect(dialogs()).toEqual(['Report this file']);
    expect(el('[role="dialog"] .mappop__meta')!.textContent).toBe('MATH 20D syllabus, 2027 Winter, Dana Whitfield');
    expect(address()).toBe('/gallery/MATH-20D/WI27');
  });

  it('another file opened after it has ended: the check, and closing it leads to the course of that one', async () => {
    await openFile();
    srv.who = null;
    await click(container.querySelector<HTMLElement>('.gal-file--slides')!);
    expect(dialogs()).toEqual([GATE]);
    expect(heading()).toBe('Lecture 1: Models');
    await click('Close');
    expect(address()).toBe('/gallery/MATH-20D/WI27');
  });
});

describe('a file that cannot be shown', () => {
  it('is not there: a line, the list of courses, and nothing of a file', async () => {
    await openFile(OLD);
    expect(heading()).toBe('This file is no longer in the gallery.');
    expect(container.querySelectorAll('.gal-rail:not(.rail--hidden)')).toHaveLength(1);
    expect(container.querySelector('.gal-rail:not(.rail--hidden)')!.getAttribute('aria-label')).toBe('Courses');
    expect(timesAsked(`/files/${OLD}`)).toBe(1);
    expect(document.title).toBe('Syllabus Gallery · TritonPlan');
    await click(container.querySelector<HTMLElement>('main a')!);
    expect(address()).toBe('/gallery');
  });

  it.each<[string, () => Response, string]>([
    ['no answer', () => { throw new TypeError('x'); }, "Can't reach the gallery right now."],
    ['too often', () => json(429, { error: 'rate_limited', retryAfter: 120 }), 'Too many requests from this network. Try again in 2 minutes.'],
    ['a 502', () => json(502, ''), 'Something went wrong. Please try again.'],
  ])('%s: why, and Try again', async (_, answer, why) => {
    srv.instead[`/files/${SYLLABUS}`] = answer;
    await openFile();
    expect(heading()).toBe(why);
    srv.instead = {};
    await click('Try again');
    expect([heading(), shown()]).toEqual(['Syllabus', [1, 2, 3]]);
  });

  it('coming back to the tab blanks neither the pages nor the rail, whatever the answer', async () => {
    await openFile();
    const [rail, drawn] = [container.querySelector('.gal-rail:not(.rail--hidden)')!, sheets()];
    const before = rail.textContent;
    const lost: string[] = [];
    const watcher = new MutationObserver((all) => all.forEach((m) => m.removedNodes.forEach((n) => lost.push(n.textContent ?? ''))));
    watcher.observe(container, { childList: true, subtree: true });
    for (const answer of [undefined, () => json(502, '')]) {
      aMinuteLater();
      if (answer) Object.assign(srv.instead, { [`/files/${SYLLABUS}`]: answer, '/courses/MATH-20D': answer });
      srv.calls.length = 0;
      await backToTheTab();
      expect([timesAsked(`/files/${SYLLABUS}`), timesAsked('/courses/MATH-20D'), pagesAsked()]).toEqual([1, 1, []]);
    }
    expect([rail.textContent, sheets(), lost]).toEqual([before, drawn, []]);
    watcher.disconnect();
  });

  it('taken away while one was in another tab: said when one is back', async () => {
    await openFile();
    srv.files = [];
    aMinuteLater();
    await backToTheTab();
    expect(heading()).toBe('This file is no longer in the gallery.');
    expect(container.querySelector('.gal-rail:not(.rail--hidden)')!.textContent).toContain('MATH 20D'); // its other files are still at hand
    srv.who = null; // and it does not come back under the check
    aMinuteLater();
    await backToTheTab();
    expect(dialogs()).toEqual(['UCSD account needed']);
    expect(sheets()).toEqual([]);
  });
});

describe('how large the pages are', () => {
  const pages = () => el('.gal-pages')!;
  const zoom = () => el<HTMLButtonElement>('.gal-zoom .msel')!;
  async function pick(label: string) {
    await click(zoom());
    await click([...document.body.querySelectorAll<HTMLElement>('.msel__list [role="option"]')].find((o) => o.textContent === label)!);
  }
  const wheel = async (deltaY: number, more: WheelEventInit = { ctrlKey: true }) => {
    const e = new WheelEvent('wheel', { deltaY, clientX: 300, clientY: 400, bubbles: true, cancelable: true, ...more });
    act(() => { scroller()!.dispatchEvent(e); });
    await settle();
    return e.defaultPrevented;
  };
  /** A window that has more room than a page needs at 100%. */
  beforeEach(() => { paper = { width: 1500, view: 1000 }; });

  it('by itself a slide is there whole, and a sheet of paper no smaller than at 100%', async () => {
    srv.files[1]!.sizes = Array.from({ length: 34 }, (): [number, number] => [2000, 1500]);
    await openFile(DECK);
    expect([pages().style.width, sheets()[0]!.style.height, zoom().textContent]).toEqual(['1285px', '964px', '157%']);
    await openAnother(SYLLABUS);
    expect([pages().style.width, zoom().textContent]).toEqual(['820px', '100%']);
  });

  it('goes up and down by a level, and stays at the page one is at', async () => {
    await openFile();
    await scrollTo(topOf(4));
    await click('Zoom in');
    expect([zoom().textContent, sheets()[0]!.style.height, number().value]).toEqual(['125%', '1327px', '4']);
    expect(scroller()!.scrollTop).toBe(topOf(4, 1327));
    await click('Zoom out');
    await click('Zoom out');
    expect([zoom().textContent, number().value, scroller()!.scrollTop]).toEqual(['75%', '4', topOf(4, 796)]);
    await pick('300%');
    expect(named('Zoom in')).toHaveProperty('disabled', true);
    await pick('Full width');
    expect([zoom().textContent, pages().style.width, number().value]).toEqual(['183%', '1500px', '4']);
  });

  it('is kept in this browser, for slides and for syllabi apart', async () => {
    await openFile();
    await pick('150%');
    await reload();
    expect(zoom().textContent).toBe('150%');
    await openAnother(DECK);
    expect(zoom().textContent).toBe('183%'); // by itself
    await pick('50%');
    await openAnother(SYLLABUS);
    expect(zoom().textContent).toBe('150%');
    localStorage.setItem('triton-planner:gallery-zoom:v1', '{"syllabus":"huge"}');
    await reload();
    expect(zoom().textContent).toBe('100%');
  });

  it('Ctrl and the wheel change it by a level a notch, and the browser does not enlarge the window; the wheel alone scrolls', async () => {
    await openFile();
    expect(await wheel(-100)).toBe(true);
    expect(zoom().textContent).toBe('125%');
    expect(await wheel(-100, {})).toBe(false);
    expect(zoom().textContent).toBe('125%');
    for (let i = 0; i < 4; i++) await wheel(20); // a pinch comes in small steps
    expect(zoom().textContent).toBe('100%');
  });

  it('another window has another size by itself, and the same one where one has been chosen', async () => {
    await openFile(DECK);
    expect(zoom().textContent).toBe('183%');
    paper = { width: 700, view: 1000 };
    act(() => resized.forEach((r) => r()));
    expect([zoom().textContent, pages().style.width]).toEqual(['85%', '700px']);
    await pick('200%');
    paper = { width: 1500, view: 1000 };
    act(() => resized.forEach((r) => r()));
    expect([zoom().textContent, pages().style.width]).toEqual(['200%', '1640px']);
  });

  it('while pages fly by, the one that is there is said beside the scrollbar, and not when they go one by one', async () => {
    await openFile(DECK);
    const flying = () => el('.gal-count--flying')?.textContent ?? null;
    const height = parseFloat(sheets()[0]!.style.height);
    await act(async () => { await vi.advanceTimersByTimeAsync(1000); });
    await scrollTo(topOf(2, height));
    await scrollTo(topOf(3, height));
    expect(flying()).toBeNull();
    for (const n of [8, 14, 20]) await scrollTo(topOf(n, height), false);
    expect(flying()).toBe('20 of 34');
    await act(async () => { await vi.advanceTimersByTimeAsync(1000); });
    expect(flying()).toBeNull();
  });
});

describe('on a phone', () => {
  beforeEach(onAPhone);

  it('they are as wide as the screen, with nothing to change that', async () => {
    localStorage.setItem('triton-planner:gallery-zoom:v1', '{"slides":300}');
    await openFile(DECK);
    expect([el('.gal-zoom'), el('.gal-pages')!.style.width, sheets()[0]!.style.height]).toEqual([null, '', '219px']);
  });

  const counter = () => el<HTMLButtonElement>('.gal-count')!;

  it('its bar takes the place of the top bar, with the way back to the course; there is no rail and no scenery', async () => {
    await openFile(DECK);
    expect(el('.topbar')).toBeNull();
    expect(heading()).toBe('Lecture 1: Models');
    expect(named('Back to the course').getAttribute('href')).toBe('/gallery/MATH-20D/WI27');
    expect(container.querySelector('.gal-rail:not(.rail--hidden), .gal-scene')).toBeNull();
    expect(number()).toBeNull();
    expect(sheets()[0]!.style.height).toBe('219px');
    await click('Back to the course');
    expect(el('.topbar')).not.toBeNull();
  });

  it('it is there from the start, not the top bar first; the way back is to the course one came from, or to all of them', async () => {
    const bars: string[] = [];
    const watcher = new MutationObserver(() => {
      const now = el('.topbar') ? 'top' : el('.gal-bar') ? el('.gal-bar .gal-bar__back')!.getAttribute('href')! : 'none';
      if (bars.at(-1) !== now) bars.push(now);
    });
    watcher.observe(document.body, { childList: true, subtree: true, attributes: true });
    await openFile(DECK);
    expect(bars.filter((b) => b !== 'none')).toEqual(['/gallery', '/gallery/MATH-20D/WI27']);

    await click('Back to the course');
    bars.length = 0;
    resetAnswersForTests(); // so that not even its list says anything about the next one
    await openAnother(SYLLABUS);
    watcher.disconnect();
    expect(bars.filter((b) => b !== 'none').at(-1)).toBe('/gallery/MATH-20D/WI27');
    expect(bars).not.toContain('/gallery');
    expect(bars.slice(bars.indexOf('/gallery/MATH-20D'))).not.toContain('top');
  });

  it('a file that has gone while it was open: the top bar is back', async () => {
    await openFile(DECK);
    srv.files = [];
    aMinuteLater();
    await backToTheTab();
    expect(heading()).toBe('This file is no longer in the gallery.');
    expect(el('.topbar')).not.toBeNull();
  });

  it('nor does it stay away when the file cannot be had', async () => {
    srv.instead[`/files/${DECK}`] = () => json(502, null);
    await openFile(DECK);
    expect(el('.topbar')).not.toBeNull();
    delete srv.instead[`/files/${DECK}`];
    await click('Try again');
    expect([el('.topbar'), heading()]).toEqual([null, 'Lecture 1: Models']);
  });

  it('the number floats over the pages, and opens a dialog to type another', async () => {
    await openFile(DECK);
    await scrollTo(topOf(2, 219, 8));
    expect([counter().textContent, counter().getAttribute('aria-label')]).toEqual(['2 of 34', 'Page 2 of 34. Go to a page']);
    await click(counter());
    expect(dialogs()).toEqual(['Go to a page']);
    const field = el<HTMLInputElement>('[role="dialog"] input')!;
    expect(document.activeElement).toBe(field);
    type(field, 'abc');
    await enter(field);
    expect(dialogs()).toEqual(['Go to a page']);
    expect(el('.field__error')!.textContent).toBe('Enter a number from 1 to 34.');
    type(field, '12');
    expect(el('.field__error')).toBeNull();
    await enter(field);
    await settle();
    expect(dialogs()).toEqual([]);
    expect([counter().textContent, scroller()!.scrollTop]).toEqual(['12 of 34', topOf(12, 219, 8) - 8]);
    expect(document.activeElement).toBe(sheets()[11]);
  });

  it('the dialog gives way to the check: never two at once', async () => {
    await openFile(DECK);
    let refuse!: () => void;
    srv.page = () => new Promise((r) => { refuse = () => r(json(401, { error: 'unauthorized' })); });
    await scrollTo(topOf(20, 219, 8));
    await click(counter());
    srv.who = null;
    await act(async () => refuse());
    await settle();
    expect(dialogs()).toEqual(['UCSD account needed']);
    srv.who = ANA;
    srv.page = null;
    await backToTheTab();
    expect(dialogs()).toEqual([]); // nor does it come back by itself
  });

  it('the dialog goes with its file', async () => {
    await openFile(DECK);
    act(() => go({ page: 'file', id: SYLLABUS }));
    await settle();
    await click(counter());
    await travel(-1);
    expect([heading(), dialogs()]).toEqual(['Lecture 1: Models', []]);
  });

  it('a file that is not there: the top bar stays', async () => {
    await openFile(OLD);
    expect(heading()).toBe('This file is no longer in the gallery.');
    expect(el('.topbar')).not.toBeNull();
    expect(named('All courses').getAttribute('href')).toBe('/gallery');
  });
});
