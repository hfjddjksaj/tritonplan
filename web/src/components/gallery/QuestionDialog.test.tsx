import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { resetAnswersForTests } from '../../lib/gallery/answers';
import type { OwnUpload } from '../../lib/gallery/own-uploads';
import { resetSuggestionsForTests } from '../../lib/gallery/suggest';
import { resetTabForTests } from '../../lib/gallery/tab';
import { nav } from '../../lib/nav';
import {
  chosen, click, field, file, json, named, onAPhone, openGallery, said, settle, startServer, type, upload,
} from '../../test/gallery-uploads';
import type { createDesk } from './session';

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let desk: ReturnType<typeof createDesk>;
vi.mock('./session', async (importOriginal) => {
  const mod = await importOriginal<typeof import('./session')>();
  return { ...mod, createDesk: () => (desk = mod.createDesk()) };
});

let srv: ReturnType<typeof startServer>;
let container: HTMLDivElement;
let root: Root;
/** What was posted as an answer. */
let answers: Record<string, unknown>[];
/** What the server says to the next answer; after it, yes. */
let replies: (() => Response | Promise<Response>)[];

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(new Date('2026-12-25T12:00:00'));
  Element.prototype.scrollIntoView = vi.fn(); // not in jsdom
  localStorage.clear();
  sessionStorage.clear();
  srv = startServer();
  answers = [];
  replies = [];
  const server = globalThis.fetch;
  vi.stubGlobal('fetch', vi.fn(async (url: string, init?: RequestInit) => {
    if (!url.endsWith('/answer')) return server(url, init);
    srv.calls.push(`POST ${url.replace('/api/gallery', '')}`);
    answers.push(JSON.parse(init!.body as string));
    return replies.shift()?.() ?? json(200, { status: 'working' });
  }));
  vi.spyOn(nav, 'assign').mockImplementation(() => {});
  vi.spyOn(nav, 'reload').mockImplementation(() => {});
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
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  window.history.replaceState(null, '', '/');
});

const SYLLABUS = upload('q1', 'question', {
  course: 'MATH 20C', kind: 'syllabus', title: null, instructors: ['Jane Doe', 'Dana Whitfield'],
  question: { quarter: { said: 'FA26' }, instructor: { missing: 'Jane Doe' } },
});
const SLIDES = upload('q2', 'question', {
  course: 'CSE 12', title: 'Lecture 2: Loops', instructors: ['Ada Brandt'],
  question: { course: { said: 'CSE 999' } },
});

const open = (path = '/gallery/uploads') => openGallery(root, path);
const dialog = () => document.body.querySelector<HTMLElement>('[role="dialog"]');
const heading = () => dialog()?.querySelector('.mappop__name')?.textContent;
const meta = () => dialog()?.querySelector('.mappop__meta')?.textContent;
const group = (name: string) => dialog()!.querySelector<HTMLElement>(`[role="radiogroup"][aria-label="${name}"]`)!;
const rows = (name: string) => [...group(name).querySelectorAll('label')].map((l) => l.textContent);
const radios = () => [...dialog()!.querySelectorAll<HTMLInputElement>('input[type="radio"]')];
const pick = async (name: string, text: string) => {
  const row = [...group(name).querySelectorAll('label')].find((l) => l.textContent!.startsWith(text))!;
  await act(async () => { row.querySelector('input')!.click(); });
};
/** A field of the dialog's: the page behind it has a form too. */
const own = (name: string): HTMLInputElement =>
  [...dialog()!.querySelectorAll('label')].find((l) => l.textContent!.startsWith(name))?.querySelector('input') ?? null!;
const chips = () => [...dialog()!.querySelectorAll('.gal-who__one')].map((c) => c.textContent);
const save = () => named('Save') as HTMLButtonElement;
const problems = () => [...dialog()!.querySelectorAll('.field__error, .msg--error')].map((e) => e.textContent);
const escape = async () => {
  await act(async () => { window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true })); });
  await settle();
};
const lists = () => srv.calls.filter((c) => c === 'GET /uploads').length;
const listAgain = async () => {
  await act(async () => { await desk.own.refresh(); });
  await settle();
};
const titlesListed = () => [...container.querySelectorAll('.gal-up__title')].map((e) => e.textContent);
const show = (...uploads: OwnUpload[]) => { srv.uploads = uploads; };

describe('the questions', () => {
  it('asks all of them in one dialog, none chosen, and Save waits for every one', async () => {
    show(SYLLABUS);
    await open();
    expect(heading()).toBe('Is this right?');
    expect(meta()).toBe('Your MATH 20C syllabus says something different from what you entered.');
    expect(rows('Quarter')).toEqual(['Winter 2027you entered this', 'Fall 2026the document says this']);
    expect(rows('Instructor')).toEqual(['The name is right', 'Change the name']);
    expect(said(group('Instructor'))).toBe("We couldn't find Jane Doe in the document.");
    expect(dialog()!.querySelector('[aria-label="Course"]')).toBeNull();
    expect(radios().filter((r) => r.checked)).toEqual([]);
    expect(save().disabled).toBe(true);
    await pick('Quarter', 'Fall 2026');
    expect(save().disabled).toBe(true);
    await pick('Instructor', 'The name is right');
    expect(save().disabled).toBe(false);
    show({ ...SYLLABUS, status: 'working', question: undefined });
    const before = lists();
    await click('Save');
    expect(answers).toEqual([{
      course: 'MATH 20C', quarter: 'FA26', kind: 'syllabus', instructors: ['Jane Doe', 'Dana Whitfield'], title: null, newCourse: true,
    }]);
    expect(srv.calls).toContain('POST /uploads/q1/answer');
    expect(dialog()).toBeNull();
    expect(lists()).toBe(before + 1);
    expect(container.querySelector('.gal-up__status')!.textContent).toBe("We're getting it ready");
    expect(document.activeElement).toBe(container.querySelector('h1'));
    expect(document.activeElement!.textContent).toBe('Your uploads');
  });

  it('says which slides it is about, and sends their title with the course the document names', async () => {
    show(SLIDES);
    srv.known['CSE-999'] = [];
    await open();
    expect(meta()).toBe('Your CSE 12 slides, Lecture 2: Loops, say something different from what you entered.');
    expect(rows('Course')).toEqual(['CSE 12you entered this', 'CSE 999the document says this']);
    await pick('Course', 'CSE 999');
    await click('Save');
    // Another course than the one that was said to be right: the server is to say whether it is known.
    expect(answers).toEqual([{ course: 'CSE 999', quarter: 'WI27', kind: 'slides', instructors: ['Ada Brandt'], title: 'Lecture 2: Loops' }]);
  });

  it('a name that is changed takes the place of that one', async () => {
    show(SYLLABUS);
    await open();
    await pick('Quarter', 'Winter 2027');
    await pick('Instructor', 'Change the name');
    await click('Save');
    expect(problems()).toEqual(["Enter the instructor's first and last name."]);
    expect(answers).toEqual([]);
    await type(field("Instructor's name"), 'Doe, Janet');
    expect(problems()).toEqual([]);
    await click('Save');
    expect(answers[0]!.instructors).toEqual(['Janet Doe', 'Dana Whitfield']);
    expect(answers[0]!.quarter).toBe('WI27');
  });

  it('asks about a course nobody has had, in the same dialog, and Yes sends it again', async () => {
    show(SLIDES);
    replies.push(() => json(409, { error: 'unknown_course' }));
    await open();
    await pick('Course', 'CSE 999');
    await click('Save');
    expect(document.body.querySelectorAll('[role="dialog"]')).toHaveLength(1);
    expect(heading()).toBe('Is CSE 999 right?');
    expect(meta()).toBe("We haven't seen this course before. Files go under exactly this code.");
    await click('Yes, save');
    expect(answers[1]).toEqual({ ...answers[0], newCourse: true });
    expect(dialog()).toBeNull();
  });

  it('Change it leads to the whole form, with the course to be typed', async () => {
    show(SLIDES);
    replies.push(() => json(409, { error: 'unknown_course' }));
    await open();
    await pick('Course', 'CSE 999');
    await click('Save');
    await click('Change it');
    expect(heading()).toBe('Is this right?');
    expect(own('Course').value).toBe('CSE 999');
    expect(document.activeElement).toBe(own('Course'));
    expect(answers).toHaveLength(1);
  });

  it('keeps what was chosen, and says what is wrong, when the server will not take it', async () => {
    show(SYLLABUS);
    replies.push(
      () => json(400, { error: 'bad_course' }),
      () => json(400, { error: 'bad_quarter' }),
      () => json(400, { error: 'bad_instructor' }),
      () => json(400, { error: 'title_required' }),
      () => json(429, { error: 'rate_limited', retryAfter: 120 }),
      () => Promise.reject(new TypeError('offline')),
      () => json(403, { error: 'uploads_off' }),
      () => new Response('<html>', { status: 502 }),
    );
    await open();
    await pick('Quarter', 'Fall 2026');
    await pick('Instructor', 'Change the name');
    await type(field("Instructor's name"), 'Janet Doe');
    for (const line of [
      'Enter a course code, like MATH 20D.',
      'Choose a quarter.',
      "Enter the instructor's first and last name.",
      'Give each file a title, like Lecture 3.',
      'Too many requests from this network. Try again in 2 minutes.',
      "Can't reach the gallery right now.",
      'Uploading is turned off for this account.',
      'Something went wrong. Please try again.',
    ]) {
      await click('Save');
      expect(problems()).toEqual([line]);
      expect(radios().filter((r) => r.checked)).toHaveLength(2);
      expect(field("Instructor's name").value).toBe('Janet Doe');
    }
  });

  it('a quarter from before the gallery takes files is not sent', async () => {
    show({ ...SYLLABUS, question: { quarter: { said: 'FA10' } } });
    await open();
    await pick('Quarter', 'Fall 2010');
    await click('Save');
    expect(problems()).toEqual(['Choose a quarter.']);
    expect(answers).toEqual([]);
  });

  it('pressed twice, sends once', async () => {
    show(SYLLABUS);
    let answer!: (r: Response) => void;
    replies.push(() => new Promise<Response>((r) => { answer = r; }));
    await open();
    await pick('Quarter', 'Fall 2026');
    await pick('Instructor', 'The name is right');
    await act(async () => {
      save().click();
      save().click();
    });
    await click('Save');
    expect(answers).toHaveLength(1);
    await act(async () => answer(json(200, { status: 'working' })));
    await settle();
    expect(dialog()).toBeNull();
  });

  const held = () => {
    let answer!: (r: Response) => void;
    const reply = new Promise<Response>((r) => { answer = r; });
    return { reply: () => reply, answer: async (r: Response) => { await act(async () => answer(r)); await settle(); } };
  };
  const off = (el: Element | undefined | null) => el!.matches(':disabled');

  it('while the answer is out, says so, and nothing that would be dropped can be pressed', async () => {
    show(SYLLABUS);
    const out = held();
    replies.push(out.reply);
    await open();
    await pick('Quarter', 'Fall 2026');
    await pick('Instructor', 'Change the name');
    await type(field("Instructor's name"), 'Janet Doe');
    await click('Save');
    expect(dialog()!.getAttribute('aria-busy')).toBe('true');
    expect(save().getAttribute('aria-busy')).toBe('true');
    expect(off(save())).toBe(false); // it has the focus
    expect(document.activeElement).toBe(save());
    expect(radios().every(off)).toBe(true);
    expect(off(own("Instructor's name"))).toBe(true);
    expect(off(named('Something else is wrong'))).toBe(true);
    await out.answer(json(500, { error: 'server' }));
    expect(dialog()!.hasAttribute('aria-busy')).toBe(false);
    expect(radios().some(off)).toBe(false);
    expect(off(named('Something else is wrong'))).toBe(false);
    expect(document.activeElement).toBe(save());
  });

  it('sent with Enter from a field of the whole form, the focus goes to Save before the field goes off', async () => {
    show(SLIDES);
    const out = held();
    replies.push(out.reply);
    await open();
    await click('Something else is wrong');
    await act(async () => {
      own('Course').focus();
      dialog()!.querySelector('form')!.requestSubmit();
    });
    expect(document.activeElement).toBe(save());
    expect([own('Course'), own('Title'), dialog()!.querySelector('.msel'), named('Remove Ada Brandt')].map(off)).toEqual([true, true, true, true]);
    expect([named('Back to the questions'), named("Don't add this file")].map(off)).toEqual([true, true]);
    await out.answer(json(200, { status: 'working' }));
    expect(dialog()).toBeNull();
  });

  it('while the file is being deleted, the same', async () => {
    show(SLIDES);
    const out = held();
    srv.instead['DELETE /uploads/q2'] = out.reply;
    await open();
    await click('Something else is wrong');
    await click("Don't add this file");
    const gone = named("Don't add this file") as HTMLButtonElement;
    expect(gone.getAttribute('aria-busy')).toBe('true');
    expect(document.activeElement).toBe(gone);
    expect([save(), own('Course'), named('Back to the questions')].map(off)).toEqual([true, true, true]);
    await out.answer(json(500, { error: 'server' }));
    expect([save(), own('Course')].map(off)).toEqual([false, false]);
  });

  it('while Yes is out, Change it cannot be pressed', async () => {
    show(SLIDES);
    const out = held();
    replies.push(() => json(409, { error: 'unknown_course' }), out.reply);
    await open();
    await pick('Course', 'CSE 999');
    await click('Save');
    await click('Yes, save');
    expect(named('Yes, save')!.getAttribute('aria-busy')).toBe('true');
    expect(off(named('Change it'))).toBe(true);
    await out.answer(json(200, { status: 'working' }));
    expect(dialog()).toBeNull();
  });

  it('answered meanwhile in another tab, asks for the list and closes', async () => {
    show(SYLLABUS);
    replies.push(() => json(409, { error: 'not_asking' }));
    await open();
    await pick('Quarter', 'Fall 2026');
    await pick('Instructor', 'The name is right');
    show({ ...SYLLABUS, status: 'done', question: undefined });
    const before = lists();
    await click('Save');
    expect(dialog()).toBeNull();
    expect(lists()).toBe(before + 1);
    expect(named('Answer the question about Syllabus, MATH 20C')).toBeUndefined();
  });

  it('closes when the account is not signed in any more', async () => {
    show(SYLLABUS);
    replies.push(() => json(401, { error: 'unauthorized' }));
    await open();
    await pick('Quarter', 'Fall 2026');
    await pick('Instructor', 'The name is right');
    // The account still takes itself to be signed in: the page hides nothing, so only the dialog can close itself.
    await click('Save');
    expect(dialog()).toBeNull();
  });

  it('a kind of question this page does not know opens the whole form', async () => {
    show({ ...SYLLABUS, question: { pages: { said: 3 } } } as unknown as OwnUpload);
    await open();
    expect(heading()).toBe('Is this right?');
    expect(meta()).toBe('Change whatever is wrong, then save.');
    expect(own('Course').value).toBe('MATH 20C');
    expect(named('Back to the questions')).toBeUndefined();
    await click('Save');
    expect(answers[0]).toMatchObject({ course: 'MATH 20C', quarter: 'WI27' });
  });

  it('a name changed to one that is listed stands there once', async () => {
    const errors = vi.spyOn(console, 'error');
    show(SYLLABUS);
    await open();
    await pick('Quarter', 'Winter 2027');
    await pick('Instructor', 'Change the name');
    await type(field("Instructor's name"), 'Dana Whitfield');
    await click('Something else is wrong');
    expect(chips()).toEqual(['Dana Whitfield']);
    await click('Save');
    expect(answers[0]!.instructors).toEqual(['Dana Whitfield']);
    expect(errors).not.toHaveBeenCalled();
  });

  it('an empty name gets the focus with its sentence', async () => {
    show(SYLLABUS);
    await open();
    await pick('Quarter', 'Winter 2027');
    await pick('Instructor', 'Change the name');
    await click('Save');
    expect(document.activeElement).toBe(own("Instructor's name"));
  });
});

describe('something else is wrong', () => {
  const DELETE = 'DELETE /uploads/q2';

  const chosenRows = () => radios().filter((r) => r.checked).map((r) => r.closest('label')!.textContent);
  const quarterInForm = async (name: string) => {
    await act(async () => dialog()!.querySelector<HTMLButtonElement>('.msel')!.click());
    await click(name);
  };

  it('is the whole form with everything filled in, what was chosen kept, and a way back', async () => {
    show(SLIDES);
    srv.known['CSE-999'] = [];
    await open();
    await pick('Course', 'CSE 999');
    await click('Something else is wrong');
    expect(own('Course').value).toBe('CSE 999');
    expect(dialog()!.querySelector('.msel__text')!.textContent).toBe('Winter 2027');
    expect(chips()).toEqual(['Ada Brandt']);
    expect(own('Title').value).toBe('Lecture 2: Loops');
    await click('Back to the questions');
    expect(chosenRows()).toEqual(['CSE 999the document says this']);
    await click('Something else is wrong');
    await click('Save');
    expect(answers).toEqual([{ course: 'CSE 999', quarter: 'WI27', kind: 'slides', instructors: ['Ada Brandt'], title: 'Lecture 2: Loops' }]);
  });

  it.each([
    ['Fall 2026', 'FA26'],
    ['Winter 2027', 'WI27'],
  ])('a quarter changed there takes the pick with it, and choosing %s again takes the change', async (text, code) => {
    show(SYLLABUS);
    await open();
    await pick('Quarter', 'Fall 2026');
    await pick('Instructor', 'The name is right');
    await click('Something else is wrong');
    await quarterInForm('Spring 2026');
    await click('Back to the questions');
    expect(chosenRows()).toEqual(['The name is right']);
    expect(save().disabled).toBe(true);
    await pick('Quarter', text);
    await click('Something else is wrong');
    expect(dialog()!.querySelector('.msel__text')!.textContent).toBe(text);
    await click('Save');
    expect(answers.map((a) => a.quarter)).toEqual([code]);
  });

  it('the same holds for the course and for the names, and a change taken back gives the pick back', async () => {
    show({ ...SYLLABUS, question: { ...SYLLABUS.question, course: { said: 'MATH 20D' } } });
    await open();
    await pick('Quarter', 'Fall 2026');
    await pick('Course', 'MATH 20D');
    await pick('Instructor', 'Change the name');
    await type(field("Instructor's name"), 'Janet Doe');
    await click('Something else is wrong');
    await type(own('Course'), 'MATH 20E');
    await click('Remove Janet Doe');
    await click('Back to the questions');
    expect(chosenRows()).toEqual(['Fall 2026the document says this']);
    expect(own("Instructor's name")).toBeNull();
    await click('Something else is wrong');
    await type(own('Course'), 'MATH 20D');
    await click('Back to the questions');
    expect(chosenRows()).toEqual(['Fall 2026the document says this', 'MATH 20Dthe document says this']);
    await pick('Instructor', 'Change the name');
    expect(own("Instructor's name").value).toBe('Janet Doe');
    await click('Save');
    expect(answers[0]).toMatchObject({ course: 'MATH 20D', instructors: ['Janet Doe', 'Dana Whitfield'] });
  });

  it('once something the questions cannot show is changed, there is no way back to them', async () => {
    show(SLIDES);
    await open();
    await pick('Course', 'CSE 12');
    await click('Something else is wrong');
    await type(own('Title'), 'Lecture 3: Loops');
    expect(named('Back to the questions')).toBeUndefined();
    await type(own('Title'), 'Lecture 2: Loops');
    expect(named('Back to the questions')).toBeDefined();
    await type(dialog()!.querySelector<HTMLInputElement>('[role="combobox"]')!, 'Grace Hopper');
    expect(named('Back to the questions')).toBeUndefined();
    await type(dialog()!.querySelector<HTMLInputElement>('[role="combobox"]')!, '');
    await quarterInForm('Spring 2026');
    expect(named('Back to the questions')).toBeUndefined();
    await click('Save');
    expect(answers[0]).toMatchObject({ quarter: 'SP26', title: 'Lecture 2: Loops', instructors: ['Ada Brandt'] });
  });

  it('nor once another name than the one asked about is changed, as an answer would undo that without a word', async () => {
    show(SYLLABUS);
    await open();
    await pick('Quarter', 'Fall 2026');
    await click('Something else is wrong');
    const box = () => dialog()!.querySelector<HTMLInputElement>('[role="combobox"]')!;
    const back = () => named('Back to the questions') !== undefined;
    const enter = async (name: string) => {
      await type(box(), name);
      await act(async () => { box().dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true })); });
    };
    await type(box(), 'Grace Hopper'); // one more
    expect(back()).toBe(false);
    await enter('Grace Hopper');
    expect([chips(), back()]).toEqual([['Jane Doe', 'Dana Whitfield', 'Grace Hopper'], false]);
    await click('Remove Jane Doe'); // so it is in her place
    expect(back()).toBe(true);
    await enter('Alan Turing');
    expect(back()).toBe(false);
    await click('Remove Alan Turing');
    expect(back()).toBe(true);
    await click('Remove Dana Whitfield');
    expect(back()).toBe(false);
    await enter('dana whitfield');
    expect(back()).toBe(true);
    await enter('Alan Turing');
    await click('Save');
    expect(answers[0]).toMatchObject({ quarter: 'FA26', instructors: ['Grace Hopper', 'dana whitfield', 'Alan Turing'] });
  });

  it('a syllabus has no title, and each field says what is missing in it', async () => {
    show(SYLLABUS);
    await open();
    await click('Something else is wrong');
    expect(own('Title')).toBeNull();
    await type(own('Course'), 'math');
    await click('Save');
    expect(problems()).toEqual(['Enter a course code, like MATH 20D.']);
    expect(answers).toEqual([]);
    await type(own('Course'), 'math 20c');
    expect(problems()).toEqual([]);
    await click('Save');
    expect(answers[0]).toMatchObject({ course: 'MATH 20C', quarter: 'WI27', title: null });
  });

  it('slides are not saved without a title', async () => {
    show(SLIDES);
    await open();
    await click('Something else is wrong');
    await type(own('Title'), '  ');
    await click('Save');
    expect(problems()).toEqual(['Give each file a title, like Lecture 3.']);
    expect(answers).toEqual([]);
  });

  it('beside the form the focus goes to the heading of the list as well', async () => {
    show(SLIDES);
    await open('/gallery/upload');
    show();
    await click('Something else is wrong');
    await click("Don't add this file");
    expect([document.activeElement!.tagName, document.activeElement!.textContent]).toEqual(['H2', 'Your uploads']);
    expect(window.location.pathname).toBe('/gallery/upload');
  });

  it('on a phone, where the form has no list beside it, the way is to the list, which shows what has become of the answer', async () => {
    onAPhone();
    show(SLIDES);
    await open('/gallery/upload');
    await pick('Course', 'CSE 12');
    show({ ...SLIDES, status: 'working', question: undefined });
    await click('Save');
    expect(window.location.pathname).toBe('/gallery/uploads');
    expect([document.activeElement!.tagName, document.activeElement!.textContent]).toEqual(['H1', 'Your uploads']);
    expect(container.querySelector('.gal-up__status')!.textContent).toBe("We're getting it ready");
  });

  it("Don't add this file deletes it without asking again, and the row is gone", async () => {
    show(SLIDES);
    await open();
    await click('Something else is wrong');
    show();
    const before = lists();
    await click("Don't add this file");
    expect(srv.calls.filter((c) => c === DELETE)).toHaveLength(1);
    expect(dialog()).toBeNull();
    expect(lists()).toBe(before + 1);
    expect(titlesListed()).toEqual([]);
  });

  it.each([[409, 'already_uploaded'], [404, 'not_found']])('one that is no longer asked about (%i) closes too', async (status, error) => {
    show(SLIDES);
    srv.instead[DELETE] = () => json(status, { error });
    await open();
    await click('Something else is wrong');
    show({ ...SLIDES, status: 'done', question: undefined });
    await click("Don't add this file");
    expect(dialog()).toBeNull();
    expect(named('Answer the question about Lecture 2: Loops, CSE 12')).toBeUndefined();
  });

  it('says so when it could not be deleted', async () => {
    show(SLIDES);
    srv.instead[DELETE] = () => json(500, { error: 'server' });
    await open();
    await click('Something else is wrong');
    await click("Don't add this file");
    expect(problems()).toEqual(['Something went wrong. Please try again.']);
  });
});

describe('when it opens', () => {
  const ANSWER = 'Answer the question about Syllabus, MATH 20C';

  it('by itself once in a visit: not again, and not the next one', async () => {
    show(SYLLABUS, SLIDES);
    await open();
    expect(meta()).toContain('MATH 20C');
    await escape();
    expect(dialog()).toBeNull();
    await listAgain();
    expect(dialog()).toBeNull();
    await click(ANSWER);
    expect(heading()).toBe('Is this right?');
  });

  it('after one is answered the next waits for the next visit', async () => {
    show(SYLLABUS, SLIDES);
    await open('/gallery/upload');
    await pick('Quarter', 'Fall 2026');
    await pick('Instructor', 'The name is right');
    show(SLIDES);
    await click('Save');
    await listAgain();
    expect(dialog()).toBeNull();
    for (const path of ['/gallery', '/gallery/upload']) { // away and back
      await act(async () => {
        window.history.pushState(null, '', path);
        window.dispatchEvent(new PopStateEvent('popstate'));
      });
      await settle();
    }
    expect(meta()).toContain('Lecture 2: Loops');
  });

  it.each(['/gallery/upload', '/gallery/uploads'])('on a phone at %s as well', async (path) => {
    onAPhone();
    show(SYLLABUS);
    await open(path);
    expect(heading()).toBe('Is this right?');
  });

  it('not while something is filled in, and not when it is taken out again', async () => {
    await open('/gallery/upload');
    await type(field('Course'), 'CSE 12');
    show(SYLLABUS);
    await listAgain();
    expect(dialog()).toBeNull();
    await type(field('Course'), '');
    expect(dialog()).toBeNull();
    await listAgain();
    expect(heading()).toBe('Is this right?');
  });

  it('not while a file is chosen', async () => {
    await open('/gallery/upload');
    await chosen(file('syllabus.pdf'));
    show(SYLLABUS);
    await listAgain();
    expect(dialog()).toBeNull();
  });

  it('what the last upload left in the form is not something filled in', async () => {
    await open('/gallery/upload');
    await act(async () => desk.setForm(
      { ...desk.now().form, placement: { course: 'MATH 20D', quarter: 'WI27', instructors: ['Dana Whitfield'], typing: '' } },
      { course: 'MATH 20D', quarter: 'WI27', instructors: ['Dana Whitfield'], typing: '' },
    ));
    show(SYLLABUS);
    await listAgain();
    expect(heading()).toBe('Is this right?');
  });

  it('not over the quarters, or another dialog', async () => {
    await open('/gallery/upload');
    await act(async () => container.querySelector<HTMLButtonElement>('.msel')!.click());
    show(SYLLABUS);
    await listAgain();
    expect(document.body.textContent).not.toContain('Is this right?');
  });

  it('left behind with Back while Save was out, takes the focus nowhere', async () => {
    show(SYLLABUS);
    let answer!: (r: Response) => void;
    replies.push(() => new Promise<Response>((r) => { answer = r; }));
    await open('/gallery/upload');
    await pick('Quarter', 'Fall 2026');
    await pick('Instructor', 'The name is right');
    await click('Save');
    await act(async () => {
      window.history.pushState(null, '', '/gallery');
      window.dispatchEvent(new PopStateEvent('popstate'));
    });
    await settle();
    (document.activeElement as HTMLElement).blur(); // wherever one is by now
    const before = lists();
    await act(async () => answer(json(200, { status: 'working' })));
    await settle();
    expect(document.activeElement).toBe(document.body);
    expect(lists()).toBe(before + 1);
  });

  it('not on another page', async () => {
    show(SYLLABUS);
    await open('/gallery');
    expect(dialog()).toBeNull();
  });
});
