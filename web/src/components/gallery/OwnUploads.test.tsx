import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { resetAnswersForTests } from '../../lib/gallery/answers';
import { resetSuggestionsForTests } from '../../lib/gallery/suggest';
import { resetTabForTests } from '../../lib/gallery/tab';
import {
  chosen, click, controls, file, json, named, onAPhone, openGallery, Put, SAM, settle, startServer, upload,
} from '../../test/gallery-uploads';
import { useDesk, type Desk } from './session';

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let desk: Desk;
vi.mock('./GalleryTopbar', async (importOriginal) => {
  const mod = await importOriginal<typeof import('./GalleryTopbar')>();
  const Spy = () => { desk = useDesk(); return null; };
  return { ...mod, GalleryTopbar: (p: Parameters<typeof mod.GalleryTopbar>[0]) => <><mod.GalleryTopbar {...p} /><Spy /></> };
});

let srv: ReturnType<typeof startServer>;
let container: HTMLDivElement;
let root: Root;

beforeEach(() => {
  Element.prototype.scrollIntoView = vi.fn(); // not in jsdom
  localStorage.clear();
  sessionStorage.clear();
  srv = startServer();
  container = document.createElement('div');
  document.body.appendChild(container);
  root = createRoot(container);
});
afterEach(() => {
  act(() => {
    desk.queue.close();
    root.unmount();
  });
  container.remove();
  resetAnswersForTests();
  resetSuggestionsForTests();
  resetTabForTests();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  window.history.replaceState(null, '', '/');
});

const open = (path = '/gallery/uploads') => openGallery(root, path);
const rows = () => [...container.querySelectorAll('.gal-up')];
/** Title | course and quarter | what became of it | what one can do about it. */
const lines = () => rows().map((row) => [
  row.querySelector('.gal-up__title')!.textContent,
  row.querySelector('.gal-up__meta')!.textContent,
  row.querySelector('.gal-up__status > span:not(.gal-progress)')!.textContent,
  controls(row).map((c) => c.textContent).join(', '),
].join(' | '));
const address = () => window.location.pathname + window.location.search;
const asked = (path: string) => srv.calls.filter((c) => c === `GET ${path}`).length;
/** Files put into the queue as the form does. */
const add = (...titles: string[]) => act(async () => {
  desk.queue.add(titles.map((title) => ({
    placement: { course: 'MATH 20D', quarter: 'WI27', kind: 'slides', instructors: ['Dana Whitfield'], title }, newCourse: false, file: file(`${title}.pdf`, 1000),
  })));
});

describe('the list', () => {
  it('says of each file what became of it, and what one can do about it', async () => {
    srv.uploads = [
      upload('1', 'working'),
      upload('2', 'question', { kind: 'syllabus', title: null, course: 'MATH 20C' }),
      upload('3', 'done', { quarter: 'FA26' }),
      upload('4', 'review'),
      upload('5', 'failed', { reason: 'locked' }),
      upload('6', 'failed', { reason: 'too_heavy', format: 'ppt' }),
      upload('7', 'refused', { reason: 'exam' }),
      upload('8', 'removed', { kind: 'syllabus', title: null }),
      upload('9', 'dormant' as 'working', { reason: 'who knows' }),
    ];
    await open();
    expect(lines()).toEqual([
      "Lecture 1 | MATH 20D, Winter 2027 | We're getting it ready | ",
      'Syllabus | MATH 20C, Winter 2027 | We have a question about this one | Answer',
      'Lecture 3 | MATH 20D, Fall 2026 | In the gallery | View',
      "Lecture 4 | MATH 20D, Winter 2027 | We're taking a closer look at this one | ",
      'Lecture 5 | MATH 20D, Winter 2027 | This file needs a password. Upload a copy without one. | ',
      'Lecture 6 | MATH 20D, Winter 2027 | This file was too big to convert. Save it as PPTX or PDF and try again. | ',
      "Lecture 7 | MATH 20D, Winter 2027 | Not added. Exams, quizzes, homework and answers can't go in the gallery. | ",
      'Syllabus | MATH 20D, Winter 2027 | No longer in the gallery | ',
      "Lecture 9 | MATH 20D, Winter 2027 | We're getting it ready | ",
    ]);
    expect(container.querySelector('.gal-ups')!.textContent).not.toMatch(/already|duplicate|before|somebody|someone/i);
    expect(named('View Lecture 3 in the gallery')!.getAttribute('href')).toBe('/gallery/MATH-20D/FA26');
    expect(named('Answer the question about Syllabus, MATH 20C')).toBeDefined();
  });

  it('View leads to the course at that quarter, and its files are asked for again', async () => {
    srv.uploads = [upload('1', 'done')];
    await open('/gallery/MATH-20D/FA26');
    const before = asked('/courses/MATH-20D');
    act(() => { window.history.pushState(null, '', '/gallery/uploads'); window.dispatchEvent(new PopStateEvent('popstate')); });
    await settle();
    await click('View Lecture 1 in the gallery');
    expect(address()).toBe('/gallery/MATH-20D/WI27');
    expect(asked('/courses/MATH-20D')).toBe(before + 1);
  });

  it('with nothing in it says what it is for', async () => {
    await open();
    expect(rows()).toEqual([]);
    expect(container.querySelector('.gal-none')!.textContent).toBe('What you upload shows up here.');
  });

  it('says why it cannot be shown, and tries again', async () => {
    srv.instead['GET /uploads'] = () => json(500, { error: 'server' });
    await open();
    expect(container.querySelector('.gal-none')).toBeNull();
    expect(container.querySelector('.msg--error')!.textContent).toBe('Something went wrong. Please try again.');
    delete srv.instead['GET /uploads'];
    srv.uploads = [upload('1', 'done')];
    await click('Try again');
    expect(container.querySelector('.msg--error')).toBeNull();
    expect(rows()).toHaveLength(1);
  });

  it('thanks for a file that got in while one was there', async () => {
    srv.uploads = [upload('1', 'working')];
    await open();
    expect(container.querySelector('.msg--notice')).toBeNull();
    srv.uploads = [upload('1', 'done')];
    await act(() => desk.own.refresh());
    expect(container.querySelector('.msg--notice')!.textContent).toBe('Thanks! The MATH 20D slides for Winter 2027 are in the gallery.');
  });

  it('is asked for when one comes to the page, and by nobody else', async () => {
    await open('/gallery');
    expect(asked('/uploads')).toBe(0);
    await click('Upload');
    expect(asked('/uploads')).toBe(1);
  });
});

describe('what is still on its way', () => {
  it('comes first, with how far it has got', async () => {
    srv.uploads = [upload('9', 'done')];
    await open();
    await add('A', 'B', 'C', 'D');
    await settle();
    await Put.all[0]!.progress(647);
    expect(lines()).toEqual([
      'A | MATH 20D, Winter 2027 | 64% | Cancel',
      'B | MATH 20D, Winter 2027 | 0% | Cancel',
      'C | MATH 20D, Winter 2027 | 0% | Cancel',
      'D | MATH 20D, Winter 2027 | Waiting to upload | Cancel',
      'Lecture 9 | MATH 20D, Winter 2027 | In the gallery | View',
    ]);
    const bar = rows()[0]!.querySelector<HTMLElement>('[role="progressbar"]')!;
    expect([bar.getAttribute('aria-label'), bar.getAttribute('aria-valuenow')]).toEqual(['Uploading A', '64']);
    expect((bar.firstElementChild as HTMLElement).style.width).toBe('64%');
  });

  it('can be cancelled, and once it has stopped be tried again from the start', async () => {
    await open();
    await add('A', 'B');
    await settle();
    await click('Cancel B');
    expect(lines()).toEqual(['A | MATH 20D, Winter 2027 | 0% | Cancel']);
    expect(srv.calls).toContain('DELETE /uploads/up-2');

    await Put.all[0]!.answer(507, { error: 'full' });
    expect(lines()).toEqual(["A | MATH 20D, Winter 2027 | The gallery can't take more files right now. Try again later. | Try again, Cancel"]);
    await click('Try again to upload A');
    expect(lines()[0]).toContain('Cancel');
    expect(rows()[0]!.textContent).not.toContain('Try again');
    await click('Cancel A');
    expect(rows()).toEqual([]);
  });

  it('the focus stays in the list when the button it was on goes, and is on its heading once there is none left', async () => {
    await open();
    await add('A', 'B', 'C');
    await settle();
    await click('Cancel B');
    expect(document.activeElement).toBe(named('Cancel C'));
    await click('Cancel C');
    expect(document.activeElement).toBe(named('Cancel A'));
    await Put.all[0]!.answer(507, { error: 'full' });
    await click('Try again to upload A');
    expect(document.activeElement).toBe(named('Cancel A'));
    await click('Cancel A');
    expect([document.activeElement!.tagName, document.activeElement!.textContent]).toEqual(['H1', 'Your uploads']);
  });

  it('one that will not do is only to be taken away', async () => {
    srv.instead['POST /uploads'] = () => json(429, { error: 'daily_limit' });
    await open();
    await add('A');
    await settle();
    expect(lines()).toEqual(["A | MATH 20D, Winter 2027 | That's as much as one account can add in a day. Try again tomorrow. | Cancel"]);
  });

  it('stays in its place when it has arrived, until the list has it', async () => {
    await open();
    await add('A');
    await settle();
    let answer!: (r: Response) => void;
    srv.instead['GET /uploads'] = () => new Promise((r) => { answer = r; });
    await Put.all[0]!.answer(200);
    expect(lines()).toEqual(["A | MATH 20D, Winter 2027 | We're getting it ready | "]);
    await act(async () => answer(json(200, { uploads: [upload('up-1', 'working', { title: 'A' })] })));
    await settle();
    expect(lines()).toEqual(["A | MATH 20D, Winter 2027 | We're getting it ready | "]);
  });
});

describe('for those who do not see it', () => {
  const region = () => container.querySelector('.sr-only[role="status"]')!;
  const told = () => [...region().querySelectorAll('p')].map((p) => p.textContent);
  const now = (...uploads: typeof srv.uploads) => {
    srv.uploads = uploads;
    return act(() => desk.own.refresh());
  };

  it('one line says what has become of a file, and not what was so before or how far one has got', async () => {
    srv.uploads = [upload('1', 'working'), upload('2', 'question'), upload('3', 'done'), upload('4', 'failed', { reason: 'locked' })];
    await open('/gallery/upload');
    const line = region();
    expect(told()).toEqual([]);
    await now(upload('5', 'working'), ...srv.uploads);
    await add('A');
    await settle();
    await Put.all[0]!.progress(500);
    expect(told()).toEqual([]);
    await now(upload('5', 'dormant' as 'working'), upload('1', 'question', { course: 'MATH 20C' }), ...srv.uploads.slice(2));
    expect(told()).toEqual(['Lecture 1, MATH 20C: We have a question about this one']);
    const said = region().firstElementChild;
    await now(...srv.uploads);
    await Put.all[0]!.progress(700);
    expect(region().firstElementChild).toBe(said); // nothing new: nothing is read out again
    await now(upload('5', 'refused', { reason: 'exam' }), upload('1', 'working'), ...srv.uploads.slice(2));
    expect(told()).toEqual(["Lecture 5, MATH 20D: Not added. Exams, quizzes, homework and answers can't go in the gallery."]);
    expect(region()).toBe(line); // or it would not be read out
  });

  it('a file that got in is said once: the thanks are for the eye', async () => {
    srv.uploads = [upload('1', 'working')];
    await open();
    await now(upload('1', 'done'));
    expect(told()).toEqual(['Lecture 1, MATH 20D: In the gallery']);
    expect(container.querySelector('.msg--notice')!.closest('[role]')).toBeNull();
  });

  it('an upload that stops is said each time it does, but not that one goes on with it', async () => {
    await open();
    await add('A');
    await settle();
    await Put.all[0]!.answer(507, { error: 'full' });
    const line = ["A, MATH 20D: The gallery can't take more files right now. Try again later."];
    expect(told()).toEqual(line);
    const first = region().firstElementChild;
    await click('Try again to upload A');
    expect(region().firstElementChild).toBe(first);
    await Put.all[1]!.answer(507, { error: 'full' });
    expect(told()).toEqual(line);
    expect(region().firstElementChild).not.toBe(first);
  });

  it('what becomes of a file at once after it has arrived is said too', async () => {
    await open();
    await add('A');
    await settle();
    srv.uploads = [upload('up-1', 'failed', { title: 'A', reason: 'locked' })];
    await Put.all[0]!.answer(200);
    expect(told()).toEqual(['A, MATH 20D: This file needs a password. Upload a copy without one.']);
  });

  it('many at once are not all read out', async () => {
    const many = (n: number, status: 'working' | 'done') => Array.from({ length: n }, (_, i) => upload(`${i}`, status));
    srv.uploads = many(50, 'working');
    await open();
    await now(...many(50, 'done'));
    expect(told()).toEqual([
      'Lecture 0, MATH 20D: In the gallery', 'Lecture 1, MATH 20D: In the gallery', 'Lecture 2, MATH 20D: In the gallery', 'And 47 more files.',
    ]);
  });
});

describe('where it stands', () => {
  it('beside the form, whichever of the two addresses it is', async () => {
    srv.uploads = [upload('1', 'done')];
    await open('/gallery/upload');
    expect(container.querySelector('h1')!.textContent).toBe('Upload a syllabus or slides');
    expect(rows()).toHaveLength(1);
    await click('Slides');
    await chosen(file('lec05.pptx'));
    const form = container.querySelector('.gal-form');
    await click('Account');
    await click('Your uploads');
    expect(address()).toBe('/gallery/uploads');
    expect(container.querySelector('h1')!.textContent).toBe('Your uploads');
    expect(document.activeElement).toBe(container.querySelector('h1'));
    expect(container.querySelector('.gal-form')).toBe(form);
    expect(container.querySelectorAll('.gal-picked li')).toHaveLength(1);
    expect(asked('/uploads')).toBe(1);
  });

  it('on a phone behind a link, which says how many questions there are', async () => {
    onAPhone();
    srv.uploads = [upload('1', 'question')];
    await open('/gallery/upload');
    expect(rows()).toEqual([]);
    const link = container.querySelector<HTMLAnchorElement>('.gal-own')!;
    expect([link.getAttribute('href'), link.textContent]).toEqual(['/gallery/uploads', 'Your uploads1 question']);
    srv.uploads = [];
    await act(() => desk.own.refresh());
    expect(link.textContent).toBe('Your uploads');
  });
});

describe('on a phone', () => {
  it('the list is asked for anew each time it is opened, and thanks for what got in meanwhile', async () => {
    onAPhone();
    srv.uploads = [upload('1', 'question')];
    await open('/gallery/upload');
    srv.uploads = [upload('1', 'working')];
    await act(() => desk.own.refresh());
    const before = asked('/uploads');
    srv.uploads = [upload('1', 'done')];
    await act(async () => container.querySelector<HTMLElement>('.gal-own')!.click());
    await settle();
    expect(asked('/uploads')).toBe(before + 1);
    expect(container.querySelector('.msg--notice')!.textContent).toBe('Thanks! The MATH 20D slides for Winter 2027 are in the gallery.');
  });
});

describe('the number on Upload', () => {
  const badge = () => container.querySelector('.topbar .tab__badge')?.textContent;

  it('is what the server says of the account, and the questions in the list once that is there', async () => {
    srv.access.questions = 3;
    srv.uploads = [upload('1', 'question'), upload('2', 'done'), upload('3', 'question')];
    await open('/gallery');
    expect(badge()).toBe('3');
    await click('Upload, 3 questions for you');
    expect(badge()).toBe('2');
    expect(named('Upload, 2 questions for you')).toBeDefined();
    srv.uploads = [];
    await act(() => desk.own.refresh());
    expect(badge()).toBeUndefined();
  });

  it('is nobody’s once they have signed out', async () => {
    srv.uploads = [upload('1', 'question')];
    await open();
    expect(badge()).toBe('1');
    srv.who = null;
    await act(async () => { document.dispatchEvent(new Event('visibilitychange')); });
    await settle();
    expect(badge()).toBeUndefined();
    srv.who = SAM;
    await act(async () => { document.dispatchEvent(new Event('visibilitychange')); });
    await settle();
    expect(badge()).toBe('1');
  });
});
