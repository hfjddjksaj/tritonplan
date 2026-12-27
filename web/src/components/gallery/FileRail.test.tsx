import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, StrictMode } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { resetAnswersForTests } from '../../lib/gallery/answers';
import type { CourseListing, InstructorFiles, ListedFile } from '../../lib/gallery/listing';
import { FileRail } from './FileRail';

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const file = (id: string, title: string | null = null, pages = 5, number?: number): ListedFile => ({ id, title, pages, number });
const decks = (of: string, n: number) => Array.from({ length: n }, (_, i) => file(`${of}${i + 1}`, `Lecture ${i + 1}`, 30));
const person = (name: string, syllabi: ListedFile[], slides: ListedFile[] = []): InstructorFiles => ({ name, syllabi, slides });
const quarters = (...codes: string[]) => codes.map((quarter) => ({
  quarter, instructors: [person('Dana Whitfield', [file(`${quarter}-s`)], decks(`${quarter}-d`, 14))],
}));

let listing: CourseListing;
let status: number;
let container: HTMLDivElement;
let root: Root;
let scrolled: Element[];
/** How high the list may be. */
let room: number;
let resized: (() => void)[];

beforeEach(() => {
  scrolled = [];
  Element.prototype.scrollIntoView = function (this: Element) { scrolled.push(this); };
  room = 0;
  resized = [];
  vi.spyOn(HTMLElement.prototype, 'clientHeight', 'get').mockImplementation(() => room);
  vi.stubGlobal('ResizeObserver', class {
    constructor(private report: () => void) {}
    observe() { resized.push(this.report); }
    disconnect() { resized = resized.filter((r) => r !== this.report); }
  });
  status = 200;
  listing = { course: 'MATH 20D', quarters: quarters('WI27', 'FA26', 'SP26') };
  vi.stubGlobal('fetch', vi.fn(async () => new Response(JSON.stringify(status === 200 ? listing : { error: 'x' }), { status })));
  container = document.createElement('div');
  document.body.appendChild(container);
  root = createRoot(container);
});
afterEach(() => {
  act(() => root.unmount());
  container.remove();
  resetAnswersForTests();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});
const resize = (to: number) => act(() => { room = to; resized.forEach((r) => r()); });
async function show(id: string, quarter: string | null, course: string | null = 'MATH 20D') {
  act(() => root.render(<StrictMode><FileRail course={course} id={id} quarter={quarter} /></StrictMode>));
  for (let i = 0; i < 8; i++) await act(() => new Promise<void>((r) => { setImmediate(r); }));
}
const folds = () => [...container.querySelectorAll('.gal-fold__head')].map((h) => `${h.textContent} ${h.getAttribute('aria-expanded')}`);
const fold = (name: string) => act(() => [...container.querySelectorAll<HTMLElement>('.gal-fold__head')].find((h) => h.textContent === name)!.click());
const rows = (among: Element = container) => [...among.querySelectorAll('.gal-file')].map((a) => [...a.children].slice(1).map((c) => c.textContent).join(' | '));
const current = () => [...container.querySelectorAll('[aria-current="page"]')].map((a) => a.getAttribute('href')!.split('/').at(-1));
const more = () => [...container.querySelectorAll<HTMLButtonElement>('.gal-more')];

it('names the course, with the way to all of them, and the files of each instructor', async () => {
  listing.quarters = [{ quarter: 'WI27', instructors: [
    person('Dana Whitfield', [file('a', null, 6)], [file('b', 'Lecture 1: Models', 34), file('c', 'Lecture 2: Systems', 1)]),
    person('Marcus Oyelaran', [file('d')]),
  ] }];
  await show('a', 'WI27');
  const rail = container.querySelector('[role="navigation"]')!;
  expect(rail.getAttribute('aria-label')).toBe('Files of MATH 20D');
  expect(rail.querySelector('a')!.outerHTML).toContain('href="/gallery"');
  expect([...rail.querySelectorAll('h2, h3')].map((h) => h.textContent)).toEqual(['MATH 20D', 'Dana Whitfield', 'Marcus Oyelaran']);
  expect(rows()).toEqual(['Syllabus | 6 pages', 'Lecture 1: Models | 34 pages', 'Lecture 2: Systems | 1 page', 'Syllabus | 5 pages']);
  expect(container.querySelectorAll('.gal-file')[1]!.getAttribute('href')).toBe('/gallery/f/b');
  expect(current()).toEqual(['a']);
});

it('before the course is known there is only the way to all of them', async () => {
  await show('a', null, null);
  expect(container.textContent).toBe(' All courses');
  expect(fetch).not.toHaveBeenCalled();
});

describe('the quarters', () => {
  it('are all open with everything in them where that fits, however many there are', async () => {
    listing.quarters = quarters('WI27', 'FA26', 'SP26', 'WI26');
    room = 2600;
    await show('FA26-s', 'FA26');
    expect(folds()).toEqual(['2027 Winter true', '2026 Fall true', '2026 Spring true', '2026 Winter true']);
    expect([rows().length, more()]).toEqual([4 * 15, []]);
    fold('2027 Winter');
    expect(folds()).toEqual(['2027 Winter false', '2026 Fall true', '2026 Spring true', '2026 Winter true']);
  });

  it('a higher window opens more, a lower one folds nothing up, and what was closed by hand stays closed', async () => {
    room = 700;
    await show('FA26-s', 'FA26');
    expect(folds()).toEqual(['2027 Winter false', '2026 Fall true', '2026 Spring false']);
    fold('2027 Winter');
    fold('2027 Winter');
    resize(2600);
    expect(folds()).toEqual(['2027 Winter false', '2026 Fall true', '2026 Spring true']);
    resize(300);
    expect(folds()).toEqual(['2027 Winter false', '2026 Fall true', '2026 Spring true']);
  });

  it("where nothing fits only this file's is", async () => {
    listing.quarters = quarters('WI27', 'FA26', 'SP26', 'WI26');
    await show('SP26-s', 'SP26');
    expect(folds()).toEqual(['2027 Winter false', '2026 Fall false', '2026 Spring true', '2026 Winter false']);
  });

  it('one that is open stays so when a file of another is opened, and that one opens', async () => {
    listing.quarters = quarters('WI27', 'FA26', 'SP26', 'WI26');
    await show('SP26-s', 'SP26');
    fold('2027 Winter');
    await show('WI27-s', 'WI27');
    expect(folds()).toEqual(['2027 Winter true', '2026 Fall false', '2026 Spring true', '2026 Winter false']);
    fold('2027 Winter');
    fold('2026 Spring');
    expect(folds()).toEqual(['2027 Winter false', '2026 Fall false', '2026 Spring false', '2026 Winter false']);
    await show('SP26-s', 'SP26'); // Back
    expect(folds()).toEqual(['2027 Winter false', '2026 Fall false', '2026 Spring true', '2026 Winter false']);
  });

  it('that of a file that is not listed is not there, and the others are', async () => {
    room = 2600;
    await show('held', 'S126');
    expect(folds()).toEqual(['2027 Winter true', '2026 Fall true', '2026 Spring true']);
    expect(current()).toEqual([]);
  });
});

describe('the slides of one instructor', () => {
  const lectures = (from: number, to: number) => Array.from({ length: to - from + 1 }, (_, i) => `Lecture ${from + i} | 30 pages`);
  beforeEach(() => { listing.quarters = quarters('WI27'); });

  it('are all there where they fit', async () => {
    room = 800;
    await show('WI27-s', 'WI27');
    expect(rows()).toEqual(['Syllabus | 5 pages', ...lectures(1, 14)]);
    expect(more()).toEqual([]);
  });

  it('are five where they do not, and all of them when asked for: the focus goes on to the sixth', async () => {
    await show('WI27-s', 'WI27');
    expect(rows()).toEqual(['Syllabus | 5 pages', ...lectures(1, 5)]);
    expect(more().map((b) => b.textContent)).toEqual(['Show all 14 slide decks']);
    act(() => { more()[0]!.focus(); more()[0]!.click(); });
    expect(rows()).toEqual(['Syllabus | 5 pages', ...lectures(1, 14)]);
    expect(more()).toEqual([]);
    expect(document.activeElement!.textContent).toContain('Lecture 6');
  });

  it('five are simply five', async () => {
    listing.quarters[0]!.instructors[0]!.slides = decks('d', 5);
    await show('WI27-s', 'WI27');
    expect(more()).toEqual([]);
  });

  it('are all there when the open one is further down, and stay when one goes on to another', async () => {
    listing.quarters[0]!.instructors.push(person('Ines Caldera', [], decks('i', 6)));
    await show('WI27-d9', 'WI27');
    expect(rows().filter((r) => r.startsWith('Lecture'))).toEqual([...lectures(1, 14), ...lectures(1, 5)]);
    expect(current()).toEqual(['WI27-d9']);
    expect(scrolled.at(-1)!.getAttribute('aria-current')).toBe('page');
    await show('WI27-d2', 'WI27');
    expect(rows()).toHaveLength(1 + 14 + 5);
    expect(current()).toEqual(['WI27-d2']);
  });

  it('a deck of two instructors is with both, and open at both', async () => {
    listing.quarters[0]!.instructors.push(person('Joon Haneul', [], [file('WI27-d1', 'Lecture 1', 30)]));
    await show('WI27-d1', 'WI27');
    expect(current()).toEqual(['WI27-d1', 'WI27-d1']);
  });
});

it('several syllabi of one instructor in one quarter have numbers, one with a title of its own after it', async () => {
  listing.quarters = [{ quarter: 'WI27', instructors: [
    person('Ada Brandt', [file('n', null, 5, 1), file('o', 'Outline', 5, 2)]),
    person('Marcus Oyelaran', [file('m')]),
  ] }];
  await show('n', 'WI27');
  expect(rows()).toEqual(['Syllabus 1 | 5 pages', 'Outline 2 | 5 pages', 'Syllabus | 5 pages']);
});

describe('its list', () => {
  it('cannot be had: says why, and Try again asks', async () => {
    status = 502;
    await show('WI27-s', 'WI27');
    expect(container.textContent).toBe(' All coursesMATH 20DSomething went wrong. Please try again.Try again');
    status = 200;
    await act(async () => container.querySelector<HTMLElement>('.gal-again')!.click());
    await show('WI27-s', 'WI27');
    expect(folds()).toHaveLength(3);
  });

  it('is empty: a held file of a course with nothing else, for the owner', async () => {
    status = 404;
    await show('held', 'WI27');
    expect(container.textContent).toBe(' All coursesMATH 20D');
  });
});
