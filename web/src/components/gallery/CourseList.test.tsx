/** The list of courses by itself. How it stands beside the pages, or is one, is in GalleryApp.test.tsx. */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { SEARCH_MAX, type CourseSummary } from '../../lib/gallery/course-search';
import { resetTabForTests } from '../../lib/gallery/tab';
import { CourseList, OPEN_ALL_UP_TO } from './CourseList';

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const FOLDS_KEY = 'triton-planner:gallery-folds:v1';
const summary = (course: string): CourseSummary => ({ course, syllabi: 3, slides: 7, quarters: ['FA26', 'SP26'] });
const FEW = ['CHEM 6A', 'CSE 8A', 'CSE 12', 'CSE 120', 'MATH 20C', 'MATH 20D'].map(summary);
/** One more than is shown all open. */
const MANY = [...FEW, ...Array.from({ length: OPEN_ALL_UP_TO + 1 - FEW.length }, (_, i) => summary(`PHYS ${i + 1}`))];

let container: HTMLDivElement;
let root: Root;
/** What has been scrolled into sight; jsdom does not scroll. */
let revealed: string[];

beforeEach(() => {
  localStorage.clear();
  revealed = [];
  Element.prototype.scrollIntoView = vi.fn(function (this: Element) { revealed.push(this.textContent ?? ''); });
  container = document.createElement('div');
  document.body.appendChild(container);
  root = createRoot(container);
});
afterEach(() => {
  act(() => root.unmount());
  container.remove();
  resetTabForTests();
  vi.restoreAllMocks();
});

const show = (courses: CourseSummary[], current: string | null = null) => act(() => root.render(<CourseList courses={courses} current={current} />));
/** The next visit: the same browser, and nothing left of the page. */
function again(courses: CourseSummary[], current: string | null = null) {
  act(() => root.unmount());
  resetTabForTests();
  root = createRoot(container);
  show(courses, current);
}
const heads = () => [...container.querySelectorAll<HTMLButtonElement>('button[aria-expanded]')];
const subjects = () => heads().map((h) => h.textContent);
const open = () => heads().filter((h) => h.getAttribute('aria-expanded') === 'true').map((h) => h.textContent);
const rows = () => [...container.querySelectorAll('.gal-row')].map((a) => a.textContent);
/** All that the list says. */
const listed = () => container.querySelector('.rail__scroll')!.textContent;
const press = (subject: string) => act(() => heads().find((h) => h.textContent === subject)!.click());
const field = () => container.querySelector<HTMLInputElement>('input[type="search"]')!;
const type = (value: string) => act(() => {
  Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!.call(field(), value);
  field().dispatchEvent(new Event('input', { bubbles: true }));
});

describe('subjects', () => {
  it('up to 30 courses all are open', () => {
    show(MANY.slice(0, 30));
    expect(subjects()).toEqual(['CHEM', 'CSE', 'MATH', 'PHYS']);
    expect(open()).toEqual(subjects());
    expect(rows()).toHaveLength(30);
  });

  it('with more only the one of the course on screen is, and without one none', () => {
    show(MANY);
    expect(subjects()).toEqual(['CHEM', 'CSE', 'MATH', 'PHYS']);
    expect(open()).toEqual([]);
    expect(rows()).toEqual([]);
    show(MANY, 'MATH 20D');
    expect(open()).toEqual(['MATH']);
    show(MANY, 'CSE 12');
    expect(open()).toEqual(['CSE']);
  });

  it('say their name and nothing else: how much there is, is nowhere', () => {
    show(FEW, 'CSE 12');
    expect(listed()).toBe('CHEMCHEM 6ACSECSE 8ACSE 12CSE 120MATHMATH 20CMATH 20D');
    const said = [...container.querySelectorAll('*')].flatMap((e) => [...e.attributes]).filter((a) => /^(aria-|title|data-)/.test(a.name));
    expect(said.map((a) => a.value).filter((v) => /\d/.test(v))).toEqual([]);
  });

  it('under the list, and not in it, stand the thanks for the idea, unless there is no list', () => {
    const under = () => container.querySelector('.rail__scroll')!.nextElementSibling;
    show(FEW);
    expect(under()!.textContent).toBe('Thanks to AZ for the idea behind this gallery');
    show([]);
    expect(under()).toBeNull();
  });

  it('a course is a link to its newest quarter, and the one on screen says so', () => {
    show(FEW, 'MATH 20D');
    expect([...container.querySelectorAll('.gal-row[aria-current]')].map((a) => a.outerHTML)).toEqual([
      '<a class="gal-row" aria-current="page" href="/gallery/MATH-20D/FA26">MATH 20D</a>',
    ]);
  });
});

describe('what somebody folds', () => {
  it('stays folded on the next visit, and so does what they have unfolded', () => {
    show(MANY, 'MATH 20D');
    press('CHEM');
    press('MATH');
    expect(open()).toEqual(['CHEM']);
    again(MANY);
    expect(open()).toEqual(['CHEM']);
    again(MANY, 'MATH 20D');
    expect(open()).toEqual(['CHEM']);
    again(MANY.slice(0, 30));
    expect(open()).toEqual(['CHEM', 'CSE', 'PHYS']);
  });

  it('is little: one word for each subject there is', () => {
    localStorage.setItem(FOLDS_KEY, JSON.stringify({ GONE: true, CSE: true }));
    show(MANY);
    expect(open()).toEqual(['CSE']);
    press('CSE');
    press('MATH');
    press('MATH');
    expect(JSON.parse(localStorage.getItem(FOLDS_KEY)!)).toEqual({ CSE: false, MATH: false });
  });

  it.each(['{', 'null', '7', '[]', '["CSE"]', '{"CSE":"yes"}', '{"CSE":null}'])('a broken note of it counts as none: %s', (raw) => {
    localStorage.setItem(FOLDS_KEY, raw);
    show(MANY, 'MATH 20D');
    expect(open()).toEqual(['MATH']);
    press('CSE');
    again(MANY);
    expect(open()).toEqual(['CSE']);
  });

  it('works without a place to keep it', () => {
    vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => { throw new Error('blocked'); });
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => { throw new Error('blocked'); });
    show(MANY);
    press('CSE');
    expect(open()).toEqual(['CSE']);
  });

  it('a long subject closed from the middle of it leaves its name in sight; opening moves nothing', () => {
    show(MANY);
    press('CSE');
    expect(revealed).toEqual([]);
    press('CSE');
    expect(revealed).toEqual(['CSE']);
  });
});

describe('the search', () => {
  it('opens the subjects with hits and leaves out the others; cleared, all is as it was', () => {
    show(MANY, 'MATH 20D');
    press('CHEM');
    type('cse 12');
    expect(open()).toEqual(['CSE']);
    expect(subjects()).toEqual(['CSE']);
    expect(rows()).toEqual(['CSE 12', 'CSE 120']);
    type('20');
    expect(subjects()).toEqual(['MATH', 'PHYS']);
    expect(rows()).toEqual(['MATH 20C', 'MATH 20D', 'PHYS 20']);
    type('');
    expect(subjects()).toEqual(['CHEM', 'CSE', 'MATH', 'PHYS']);
    expect(open()).toEqual(['CHEM', 'MATH']);
  });

  it('opens also what was folded by hand; what is folded among the hits is for this search alone', () => {
    show(FEW);
    press('MATH');
    const kept = localStorage.getItem(FOLDS_KEY);
    type('m');
    expect(open()).toEqual(['MATH']);
    press('MATH');
    expect(open()).toEqual([]);
    expect(subjects()).toEqual(['MATH']);
    type('ma');
    expect(open()).toEqual(['MATH']);
    type('  ');
    expect(open()).toEqual(['CHEM', 'CSE']);
    expect(localStorage.getItem(FOLDS_KEY)).toBe(kept);
  });

  it('a course without files: says so, and leads to the upload for it', () => {
    show(FEW);
    type('cse130');
    expect(subjects()).toEqual([]);
    expect(listed()).toBe("Nothing for CSE 130 yetIf you've taken it, its syllabus would help the next person. Upload for CSE 130");
    expect(container.querySelector('a.btn')!.getAttribute('href')).toBe('/gallery/upload?course=CSE-130');
  });

  it('that there is nothing is read out: the words come into a place that was there before', () => {
    show(FEW);
    const place = container.querySelector('[role="status"]')!;
    expect(place.textContent).toBe('');
    type('cse130');
    expect(place.textContent).toBe('Nothing for CSE 130 yet');
    type('whitfield');
    expect(place.textContent).toBe('No course matches "whitfield". Search by course code, like MATH 20D.');
    type('cse');
    expect(place.textContent).toBe('');
    expect([...container.querySelectorAll('[role="status"]')]).toEqual([place]);
  });

  it('words that are no course: says how to search, and shows them as text', () => {
    show(FEW);
    type(' whitfield ');
    expect(listed()).toBe('No course matches "whitfield". Search by course code, like MATH 20D.');
    expect(container.querySelector('a')).toBeNull();
    type('<b>x</b>');
    expect(container.querySelector('b')).toBeNull();
    expect(container.textContent).toContain('"<b>x</b>"');
  });

  it('is still there when the list comes back to the page, and gone on the next visit', () => {
    show(FEW);
    type('cse');
    act(() => root.unmount());
    root = createRoot(container);
    show(FEW);
    expect(field().value).toBe('cse');
    expect(subjects()).toEqual(['CSE']);
    again(FEW);
    expect(field().value).toBe('');
  });

  it.each([
    // where the list begins in the window | how high that is | whether it comes up to the search
    [308, 844, false], // under a phone's heading, which stays while there is room
    [308, 420, true], // with the keyboard up
    [-900, 844, true], // from far down the list
  ])('the hits are in sight from the first one on: %i of %i', (listTop, height, moved) => {
    show(MANY);
    const list = container.querySelector('.rail__scroll')!;
    vi.stubGlobal('innerHeight', height);
    vi.spyOn(Element.prototype, 'getBoundingClientRect').mockImplementation(function (this: Element) {
      return DOMRect.fromRect({ y: this === list ? listTop : Math.max(listTop, 122) });
    });
    list.scrollTop = 500;
    type('math');
    expect(list.scrollTop).toBe(0);
    expect(vi.mocked(list.scrollIntoView).mock.contexts).toEqual(moved ? [list] : []);
    vi.unstubAllGlobals();
  });

  it('takes no more than a course could need', () => {
    show(FEW);
    expect(field().maxLength).toBe(SEARCH_MAX);
  });

  it('has a name', () => {
    show(FEW);
    expect([field().placeholder, field().getAttribute('aria-label')]).toEqual(['Search courses', 'Search courses']);
  });
});

it('no courses yet', () => {
  show([]);
  expect(container.textContent).toBe('No courses yet.');
  type('cse 130');
  expect(container.textContent).toContain('Nothing for CSE 130 yet');
});

it('the course on screen is in sight, also after Back to another, and not while one searches', () => {
  show(MANY, 'MATH 20D');
  expect(revealed).toEqual(['MATH 20D']);
  show(MANY, 'CSE 12');
  expect(revealed).toEqual(['MATH 20D', 'CSE 12']);
  revealed = [];
  type('cse');
  expect(revealed).toEqual([]);
  type('');
  expect(revealed).toEqual(['CSE 12']);
});
