import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { resetAnswersForTests } from '../../lib/gallery/answers';
import { resetSuggestionsForTests } from '../../lib/gallery/suggest';
import { resetTabForTests } from '../../lib/gallery/tab';
import { go as goTo } from '../../lib/gallery/nav';
import { nav } from '../../lib/nav';
import {
  ANA, chosen, click, drag, field, file, json, named, onAPhone, openGallery, Put, said, SAM, settle, startServer, type, upload,
} from '../../test/gallery-uploads';
import { useDesk, type createDesk, type Desk } from './session';

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let desk: Desk;
vi.mock('./GalleryTopbar', async (importOriginal) => {
  const mod = await importOriginal<typeof import('./GalleryTopbar')>();
  const Spy = () => { desk = useDesk(); return null; };
  return { ...mod, GalleryTopbar: (p: Parameters<typeof mod.GalleryTopbar>[0]) => <><mod.GalleryTopbar {...p} /><Spy /></> };
});

/** The desk itself, also once no page shows it any more. */
let whole: ReturnType<typeof createDesk>;
vi.mock('./session', async (importOriginal) => {
  const mod = await importOriginal<typeof import('./session')>();
  return { ...mod, createDesk: () => (whole = mod.createDesk()) };
});

let srv: ReturnType<typeof startServer>;
let container: HTMLDivElement;
let root: Root;
let assign: ReturnType<typeof vi.spyOn>;
let reload: ReturnType<typeof vi.spyOn>;

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(new Date('2026-12-25T12:00:00'));
  Element.prototype.scrollIntoView = vi.fn(); // not in jsdom
  localStorage.clear();
  sessionStorage.clear();
  srv = startServer();
  assign = vi.spyOn(nav, 'assign').mockImplementation(() => {});
  reload = vi.spyOn(nav, 'reload').mockImplementation(() => {});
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

const open = (path = '/gallery/upload') => openGallery(root, path);
const go = () => container.querySelector<HTMLButtonElement>('.gal-form__go')!;
const send = () => click(go().textContent!);
const address = () => window.location.pathname + window.location.search;
const heading = () => container.querySelector('h1')?.textContent;
const problems = () => [...container.querySelectorAll('.field__error')].map((e) => e.textContent);
const dialog = () => document.body.querySelector('[role="dialog"]');
const titles = () => [...container.querySelectorAll<HTMLInputElement>('.gal-picked input')].map((i) => i.value);
const picked = () => [...container.querySelectorAll('.gal-picked li')].map((li) => li.textContent);
/** All but the files. */
async function fill(course = 'MATH 20D') {
  await type(field('Course'), course);
  await type(field('Instructor'), 'Whitfield, Dana');
  await act(async () => container.querySelector<HTMLButtonElement>('.msel')!.click());
  await click('Winter 2027');
}
const PLACE = { course: 'MATH 20D', quarter: 'WI27', instructors: ['Dana Whitfield'] };
const DECKS = [file('lec05.pptx'), file('lec06.pptx', 4_800_000), file('lec07-final.pdf', 2_100_000)];
/** Whether the browser would ask before it closes the page. */
function holdsUp(): boolean {
  const e = new Event('beforeunload', { cancelable: true });
  window.dispatchEvent(e);
  return e.defaultPrevented;
}

describe('the form', () => {
  it('pressed empty, says under each field what is missing, goes to the first and sends nothing', async () => {
    await open();
    expect(heading()).toBe('Upload a syllabus or slides');
    expect(problems()).toEqual([]);
    await send();
    expect(problems()).toEqual([
      'Enter a course code, like MATH 20D.', 'Choose a quarter.', "Enter the instructor's first and last name.", 'Choose a file.',
    ]);
    expect(document.activeElement).toBe(field('Course'));
    await type(field('Course'), 'MATH 20D');
    expect(problems()).toHaveLength(3); // it is right now
    await send();
    expect(document.activeElement).toBe(container.querySelector('.msel'));
    expect(srv.sent).toEqual([]);
    expect(srv.calls.filter((c) => c.startsWith('POST'))).toEqual([]);
  });

  it('the last thing missing is a file, or a title', async () => {
    await open();
    await fill();
    await click('Slides');
    await send();
    expect(problems()).toEqual(['Choose a file.']);
    expect(document.activeElement!.textContent).toBe('choose files');
    expect(said(document.activeElement)).toContain('Choose a file.');
    await chosen(file('lec05.pdf'), file('.pdf'), file('week 2.pdf'));
    expect(problems()).toEqual(['Give each file a title, like Lecture 3.']);
    await type(field('Title of file 3'), 'x'.repeat(81));
    await send();
    expect(problems()).toEqual(['Give each file a title, like Lecture 3.', 'Titles can be up to 80 characters.']);
    expect(document.activeElement).toBe(field('Title of file 2'));
    expect(said(field('Title of file 2'))).toBe('Give each file a title, like Lecture 3.');
    expect(said(field('Title of file 3'))).toBe('Titles can be up to 80 characters.');
    await type(field('Title of file 2'), ' \u200b ');
    expect(problems()).toHaveLength(2); // nothing to see in it
    await type(field('Title of file 2'), 'x'.repeat(80));
    await type(field('Title of file 3'), 'Week\u00072');
    await send();
    expect(srv.sent.map((s) => s.title)).toEqual(['Lecture 5', 'x'.repeat(80), 'Week 2']);
  });

  it('the button says what it will do', async () => {
    await open();
    expect(go().textContent).toBe('Upload the syllabus');
    await click('Slides');
    expect(go().textContent).toBe('Upload slides');
    await chosen(DECKS[0]!);
    expect(go().textContent).toBe('Upload 1 file');
    await chosen(DECKS[1]!, DECKS[2]!);
    expect(go().textContent).toBe('Upload 3 files');
  });

  it('a syllabus is one file, and another takes its place', async () => {
    await open();
    expect(document.querySelector<HTMLInputElement>('input[type="file"]')).toMatchObject({ multiple: false, accept: '.pdf,.ppt,.pptx,.doc,.docx' });
    await chosen(file('syllabus.pdf', 340_000));
    expect(picked()).toEqual(['syllabus.pdf, 340 KB']);
    await chosen(file('syllabus-new.docx', 210_000));
    expect(picked()).toEqual(['syllabus-new.docx, 210 KB']);
    await click('Remove syllabus-new.docx');
    expect(picked()).toEqual([]);
    expect(document.activeElement!.textContent).toBe('choose a file');
  });

  it('slides are many, each with a title from its name, and none of them twice', async () => {
    await open();
    await click('Slides');
    expect(document.querySelector<HTMLInputElement>('input[type="file"]')!.multiple).toBe(true);
    await chosen(DECKS[0]!, DECKS[1]!);
    await type(field('Title of file 1'), 'Lecture 5: Exact equations');
    await chosen(DECKS[2]!, file('lec05.pptx'));
    expect(container.textContent).toContain('Titles people will see');
    expect(titles()).toEqual(['Lecture 5: Exact equations', 'Lecture 6', 'Lecture 7 final']);
    expect(picked()).toEqual(['lec05.pptx, 6.2 MB', 'lec06.pptx, 4.8 MB', 'lec07-final.pdf, 2.1 MB']);
    await click('Remove lec06.pptx');
    expect(document.activeElement).toBe(named('Remove lec07-final.pdf'));
    await click('Remove lec07-final.pdf');
    expect(document.activeElement).toBe(named('Remove lec05.pptx'));
    expect(titles()).toEqual(['Lecture 5: Exact equations']);
  });

  it('a wrong file is not added, and why stands beside, until others are chosen', async () => {
    await open();
    await click('Slides');
    await chosen(file('notes.txt'), DECKS[0]!, file('big.pdf', 500_000_001), file('none.pdf', 0));
    expect(titles()).toEqual(['Lecture 5']);
    expect(container.querySelector('[role="alert"]')!.textContent).toBe(
      "notes.txt: This isn't a PDF, PowerPoint or Word file." + 'big.pdf: This file is over 500 MB.' + 'none.pdf: This file is empty.',
    );
    await chosen(...Array.from({ length: 12 }, (_, i) => file(`${i}.txt`)));
    expect([...container.querySelectorAll('[role="alert"] *')].map((e) => e.textContent)).toEqual([
      ...[0, 1, 2].map((i) => `${i}.txt: This isn't a PDF, PowerPoint or Word file.`), 'And 9 more files.',
    ]);
    await chosen(DECKS[1]!);
    expect(container.querySelector('[role="alert"]')).toBeNull();
  });

  it('what was filled in on one tab is there after a look at the other, and only what is on screen is sent', async () => {
    await open();
    await fill();
    await chosen(file('syllabus.pdf'));
    await click('Slides');
    expect(picked()).toEqual([]);
    await chosen(...DECKS);
    await click('Syllabus');
    expect(picked()).toEqual(['syllabus.pdf, 6.2 MB']);
    await click('Slides');
    expect(titles()).toHaveLength(3);
    await send();
    expect(srv.sent.map((s) => s.kind)).toEqual(['slides', 'slides', 'slides']);
    await click('Syllabus');
    expect(picked()).toEqual(['syllabus.pdf, 6.2 MB']);
    expect(desk.halfDone).toBe(true);
  });

  it('the arrow keys lead from one tab to the other', async () => {
    await open();
    const press = (key: string) => act(async () => { document.activeElement!.dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true })); });
    act(() => named('Syllabus')!.focus());
    await press('ArrowRight');
    expect(document.activeElement).toBe(named('Slides'));
    expect(named('Slides')!.tabIndex).toBe(0);
    expect(named('Slides')!.getAttribute('aria-selected')).toBe('true');
    expect(named('Syllabus')!.tabIndex).toBe(-1);
    await press('ArrowRight');
    expect(document.activeElement).toBe(named('Syllabus'));
  });

  it('Enter in a title does not send everything', async () => {
    await open();
    await click('Slides');
    await chosen(DECKS[0]!);
    const e = new KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true });
    act(() => { field('Title of file 1').dispatchEvent(e); });
    expect(e.defaultPrevented).toBe(true);
  });

  it('says what to know before, and where the rest of it stands', async () => {
    await open();
    expect([...container.querySelectorAll('.gal-notes li')].map((li) => li.textContent)).toEqual([
      'No exams, quizzes, homework or answers.',
      "Every file is checked before anyone else sees it, normally by Claude. For that it goes to Anthropic. We don't tell them who sent it.",
      "Names on the pages stay visible. Leave out files with students' grades or ID numbers.",
      'The gallery never shows who uploaded something.',
    ]);
    const more = named('How we handle files') as HTMLAnchorElement;
    expect([more.getAttribute('href'), more.target, more.rel]).toEqual(['/privacy.html#gallery', '_blank', 'noopener noreferrer']);
  });
});

describe('files that are dragged', () => {
  const zone = () => container.querySelector('.gal-drop')!;

  it('can be dropped onto the field, which shows it', async () => {
    await open();
    await click('Slides');
    const over = await drag('dragover', zone(), []);
    expect(over.defaultPrevented).toBe(true);
    expect(over.dataTransfer.dropEffect).toBe('copy');
    expect(zone().hasAttribute('data-over')).toBe(true);
    await drag('dragleave', zone(), []);
    expect(zone().hasAttribute('data-over')).toBe(false);
    await drag('dragover', zone(), []);
    const drop = await drag('drop', zone(), [DECKS[0]!, DECKS[1]!, file('a.txt')]);
    expect(drop.defaultPrevented).toBe(true);
    expect(titles()).toEqual(['Lecture 5', 'Lecture 6']);
    expect(zone().hasAttribute('data-over')).toBe(false);
    expect(container.querySelector('[role="alert"]')!.textContent).toContain('a.txt');
  });

  it('several at once are no syllabus', async () => {
    await open();
    await drag('drop', zone(), DECKS);
    expect(picked()).toEqual([]);
    expect(container.querySelector('[role="alert"]')!.textContent).toBe('A syllabus is one file. Slides go under Slides, above.');
    await drag('drop', zone(), [file('syllabus.pdf')]);
    expect(picked()).toHaveLength(1);
    expect(container.querySelector('[role="alert"]')).toBeNull();
  });

  it('dropped beside it, they do not take the page away, for as long as it is open', async () => {
    await open();
    for (const type of ['dragover', 'drop'] as const) {
      const e = await drag(type, field('Course'), DECKS);
      expect(e.defaultPrevented).toBe(true);
      expect(e.dataTransfer.dropEffect).toBe('none');
    }
    expect(picked()).toEqual([]);
    act(() => { window.history.pushState(null, '', '/gallery'); window.dispatchEvent(new PopStateEvent('popstate')); });
    await settle();
    expect((await drag('drop', document.body, DECKS)).defaultPrevented).toBe(false);
  });
});

describe('links and words that are dragged', () => {
  it.each([['a link', ['text/uri-list', 'text/plain']], ['words', ['text/plain']]])('%s: for a text box, and beside one they do not take the page away', async (_what, types) => {
    await open();
    for (const type of ['dragover', 'drop'] as const) {
      expect((await drag(type, field('Course'), [], types)).defaultPrevented).toBe(false);
      for (const beside of [container.querySelector('.gal-drop')!, container.querySelector('h1')!, go()]) {
        const e = await drag(type, beside, [], types);
        expect(e.defaultPrevented).toBe(true);
        expect(e.dataTransfer.dropEffect).toBe('none');
      }
    }
    expect(container.querySelector('.gal-drop')!.hasAttribute('data-over')).toBe(false);
  });
});

describe('sending', () => {
  it('puts the files in the list and keeps course, quarter and instructor for the next ones', async () => {
    await open();
    await fill('math-20d');
    await click('Slides');
    await chosen(...DECKS, file('notes.txt'));
    expect(container.querySelector('[role="alert"]')).not.toBeNull();
    await send();
    expect(container.querySelector('[role="alert"]')).toBeNull();
    expect(srv.sent).toEqual([
      { ...PLACE, kind: 'slides', title: 'Lecture 5', fileName: 'lec05.pptx', bytes: 6_200_000 },
      { ...PLACE, kind: 'slides', title: 'Lecture 6', fileName: 'lec06.pptx', bytes: 4_800_000 },
      { ...PLACE, kind: 'slides', title: 'Lecture 7 final', fileName: 'lec07-final.pdf', bytes: 2_100_000 },
    ]);
    expect([...container.querySelectorAll('.gal-up__title')].map((t) => t.textContent)).toEqual(['Lecture 5', 'Lecture 6', 'Lecture 7 final']);
    expect(address()).toBe('/gallery/upload');
    expect(titles()).toEqual([]);
    expect(problems()).toEqual([]);
    expect(field('Course').value).toBe('MATH 20D');
    expect(field('Instructor').value).toBe('');
    expect(desk.form).toEqual({ kind: 'slides', placement: { ...PLACE, typing: '' }, syllabus: null, slides: [] });
    expect(named('Remove Dana Whitfield')).toBeDefined();
    expect(desk.halfDone).toBe(false);
  });

  it('a syllabus has no title', async () => {
    await open();
    await fill();
    await chosen(file('syllabus.pdf', 340_000));
    await send();
    expect(srv.sent).toEqual([{ ...PLACE, kind: 'syllabus', title: null, fileName: 'syllabus.pdf', bytes: 340_000 }]);
    expect(picked()).toEqual([]);
  });

  it('on a phone opens the list, and the way back is a new upload', async () => {
    onAPhone();
    await open();
    expect(container.querySelector('.gal-up')).toBeNull();
    await fill();
    expect(named('Choose a file')).toBeDefined();
    await chosen(file('syllabus.pdf'));
    await send();
    expect(address()).toBe('/gallery/uploads');
    expect(heading()).toBe('Your uploads');
    expect(document.activeElement).toBe(container.querySelector('h1'));
    expect(container.querySelectorAll('.gal-up')).toHaveLength(1);
    expect(container.querySelector('.gal-form')).toBeNull();
    await click('New upload');
    expect(address()).toBe('/gallery/upload');
    expect(field('Course').value).toBe('MATH 20D');
  });

  describe('a course nobody has had', () => {
    beforeEach(async () => {
      await open();
      await fill('CSE 999');
      await chosen(file('syllabus.pdf'));
      await send();
    });

    it('is asked about before anything is sent', async () => {
      expect(dialog()!.textContent).toBe("Is CSE 999 right?We haven't seen this course before. Files go under exactly this code.Yes, uploadChange it");
      expect(srv.sent).toEqual([]);
      await click('Change it');
      expect(dialog()).toBeNull();
      expect(document.activeElement).toBe(field('Course'));
      expect(srv.sent).toEqual([]);
      expect(picked()).toHaveLength(1);
    });

    it('goes with a yes, which is not asked for twice', async () => {
      await click('Yes, upload');
      expect(dialog()).toBeNull();
      expect(srv.sent).toMatchObject([{ course: 'CSE 999', newCourse: true }]);
      expect(picked()).toEqual([]);
      await chosen(file('syllabus.pdf'));
      await send();
      expect(dialog()).toBeNull();
      expect(srv.sent).toMatchObject([{ newCourse: true }, { course: 'CSE 999', newCourse: true }]);
    });

    it('nor when one has been elsewhere since, as on a phone after every upload', async () => {
      await click('Yes, upload');
      await act(async () => goTo({ page: 'home' }));
      await act(async () => goTo({ page: 'upload', course: null }));
      await chosen(file('syllabus.pdf'));
      await send();
      expect(dialog()).toBeNull();
      expect(srv.sent).toMatchObject([{ newCourse: true }, { course: 'CSE 999', newCourse: true }]);
    });
  });

  it('whether a course was ever seen is asked first where that is not known yet; without an answer nothing is sent', async () => {
    let answer!: (r: Response) => void;
    srv.instead['GET /suggest?course=CSE-12'] = () => new Promise((r) => { answer = r; });
    await open();
    await fill('CSE 12');
    await chosen(file('syllabus.pdf'));
    await send();
    await send();
    expect(srv.calls.filter((c) => c === 'GET /suggest?course=CSE-12')).toHaveLength(1);
    expect(go().getAttribute('aria-busy')).toBe('true');
    expect(srv.sent).toEqual([]);
    await act(async () => answer(json(500, { error: 'server' })));
    await settle();
    expect(go().hasAttribute('aria-busy')).toBe(false);
    expect(container.querySelector('.msg--error')!.textContent).toBe('Something went wrong. Please try again.');
    expect(srv.sent).toEqual([]);
    expect(picked()).toHaveLength(1);
    delete srv.instead['GET /suggest?course=CSE-12'];
    await send();
    expect(container.querySelector('.msg--error')).toBeNull();
    expect(srv.sent).toHaveLength(1);
    expect(srv.sent[0]).not.toHaveProperty('newCourse');
  });

  describe('what goes up is what stood there when it was pressed', () => {
    let answer!: (known: boolean) => Promise<void>;
    beforeEach(async () => {
      let resolve!: (r: Response) => void;
      srv.instead['GET /suggest?course=CSE-12'] = () => new Promise((r) => { resolve = r; });
      answer = async (known) => {
        await act(async () => resolve(json(200, { known, instructors: [] })));
        await settle();
      };
      await open();
      await fill('CSE 12');
    });
    const gone = () => srv.sent.map((s) => [s.course, s.kind, s.title ?? s.fileName]);

    it('also when another course and more files are filled in before the answer; those are for the next time', async () => {
      await click('Slides');
      await chosen(DECKS[0]!);
      await send();
      await chosen(DECKS[1]!);
      await type(field('Course'), 'MATH 20D');
      await answer(true);
      expect(gone()).toEqual([['CSE 12', 'slides', 'Lecture 5']]);
      expect(titles()).toEqual(['Lecture 6']);
      expect(desk.form.placement).toEqual({ ...PLACE, typing: '' });
      expect(desk.halfDone).toBe(true);
      expect(problems()).toEqual([]);
      await send();
      expect(gone().slice(1)).toEqual([['MATH 20D', 'slides', 'Lecture 6']]);
      expect(desk.halfDone).toBe(false);
    });

    it('also when the other tab is opened before the answer', async () => {
      await click('Slides');
      await chosen(...DECKS);
      await click('Syllabus');
      await chosen(file('syllabus.pdf'));
      await send();
      await click('Slides');
      await answer(true);
      expect(gone()).toEqual([['CSE 12', 'syllabus', 'syllabus.pdf']]);
      expect(titles()).toEqual(['Lecture 5', 'Lecture 6', 'Lecture 7 final']);
      expect(desk.form.syllabus).toBeNull();
    });

    it('also when a file is taken away, a title is written or another syllabus is chosen before the answer', async () => {
      await click('Slides');
      await chosen(DECKS[0]!, DECKS[1]!);
      await send();
      await click('Remove lec06.pptx');
      await type(field('Title of file 1'), 'Lecture 5: Trees');
      await chosen(DECKS[2]!);
      await click('Syllabus');
      await chosen(file('syllabus.pdf'));
      await answer(true);
      expect(gone()).toEqual([['CSE 12', 'slides', 'Lecture 5'], ['CSE 12', 'slides', 'Lecture 6']]);
      expect(picked()).toHaveLength(1);
      await click('Slides');
      expect(titles()).toEqual(['Lecture 7 final']);
    });

    it('a new syllabus in the place of the one that goes stays', async () => {
      await chosen(file('old.pdf'));
      await send();
      await chosen(file('new.pdf'));
      await answer(true);
      expect(gone()).toEqual([['CSE 12', 'syllabus', 'old.pdf']]);
      expect(picked()).toEqual(['new.pdf, 6.2 MB']);
    });

    it('names that are entered before the answer are for the next time too', async () => {
      await chosen(file('syllabus.pdf'));
      await send();
      await type(field('Instructor'), 'Leo Porter');
      await answer(true);
      expect(srv.sent).toMatchObject([{ instructors: ['Dana Whitfield'] }]);
      expect(desk.form.placement).toEqual({ course: 'CSE 12', quarter: 'WI27', instructors: [], typing: 'Leo Porter' });
      expect(desk.halfDone).toBe(true);
    });

    it('once, however often it is pressed', async () => {
      await chosen(file('syllabus.pdf'));
      await send();
      await chosen(file('other.pdf'));
      await send();
      await send();
      await answer(true);
      expect(gone()).toEqual([['CSE 12', 'syllabus', 'syllabus.pdf']]);
      expect(picked()).toEqual(['other.pdf, 6.2 MB']);
      expect(go().hasAttribute('aria-busy')).toBe(false);
    });

    it('and a double click is one press', async () => {
      await chosen(file('syllabus.pdf'));
      await answerNow();
      for (const detail of [1, 2]) {
        await act(async () => { go().dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true, detail })); });
        await settle();
      }
      expect(srv.sent).toHaveLength(1);
      expect(problems()).toEqual([]);
    });
    const answerNow = async () => { srv.instead['GET /suggest?course=CSE-12'] = () => json(200, { known: true, instructors: [] }); };

    it('the question is about that course, and its Yes sends that', async () => {
      await chosen(file('syllabus.pdf'));
      await send();
      await type(field('Course'), 'MATH 20D');
      await click('Slides');
      await chosen(DECKS[0]!);
      await answer(false);
      expect(dialog()!.textContent).toContain('Is CSE 12 right?');
      await click('Yes, upload');
      expect(srv.sent).toMatchObject([{ course: 'CSE 12', kind: 'syllabus', newCourse: true }]);
      expect(srv.sent).toHaveLength(1);
      expect(field('Course').value).toBe('MATH 20D');
      expect(titles()).toEqual(['Lecture 5']);
    });

    it('Change it gives nothing up', async () => {
      await chosen(file('syllabus.pdf'));
      await send();
      await type(field('Course'), 'CSE 120');
      await answer(false);
      await click('Change it');
      expect(srv.sent).toEqual([]);
      expect(document.activeElement).toBe(field('Course'));
      expect(desk.form).toMatchObject({ placement: { course: 'CSE 120', quarter: 'WI27', typing: 'Whitfield, Dana' }, syllabus: { name: 'syllabus.pdf' } });
    });

    it('the question comes over no other dialog: the press is given up then', async () => {
      await chosen(file('syllabus.pdf'));
      await send();
      await click('Account');
      await click('Change password');
      await answer(false);
      expect([...document.body.querySelectorAll('[role="dialog"]')].map((d) => d.getAttribute('aria-label'))).toEqual(['Change password']);
      await click('Close');
      expect(dialog()).toBeNull();
      expect(go().hasAttribute('aria-busy')).toBe(false);
      expect(srv.sent).toEqual([]);
      expect(picked()).toHaveLength(1);
      await send();
      await answer(false); // asked anew: somebody may have had it by now
      expect(dialog()!.getAttribute('aria-label')).toBe('Is CSE 12 right?');
    });

    it('nor over the quarters', async () => {
      await chosen(file('syllabus.pdf'));
      await send();
      await act(async () => container.querySelector<HTMLButtonElement>('.msel')!.click());
      await answer(false);
      expect([...document.body.querySelectorAll('[role="dialog"]')].map((d) => d.getAttribute('aria-label'))).toEqual(['Quarter']);
    });

    it('the focus is not lost with the title one was at', async () => {
      await click('Slides');
      await chosen(DECKS[0]!);
      await send();
      act(() => field('Title of file 1').focus());
      await answer(true);
      expect(titles()).toEqual([]);
      expect(document.activeElement).toBe(go());
    });
  });

  it('gone from the page before the answer, nothing is sent behind one’s back', async () => {
    let answer!: (r: Response) => void;
    srv.instead['GET /suggest?course=CSE-12'] = () => new Promise((r) => { answer = r; });
    await open();
    await fill('CSE 12');
    await chosen(file('syllabus.pdf'));
    await send();
    await click('Slides');
    act(() => { window.history.pushState(null, '', '/gallery'); window.dispatchEvent(new PopStateEvent('popstate')); });
    await act(async () => answer(json(200, { known: true, instructors: [] })));
    await settle();
    expect(srv.sent).toEqual([]);
    expect(desk.form.syllabus).not.toBeNull();
  });

  it('once the session is over, the sign-in comes, and the form waits as it is', async () => {
    await open();
    await fill();
    await chosen(file('syllabus.pdf'));
    srv.who = null;
    srv.instead['GET /suggest?course=MATH-20D'] = () => json(401, { error: 'unauthorized' });
    await send();
    expect(dialog()).not.toBeNull();
    expect(srv.sent).toEqual([]);
    expect(desk.form.syllabus!.name).toBe('syllabus.pdf');
  });
});

describe('what is filled in', () => {
  it('the course of the address, and nothing else; it is nothing of theirs to lose', async () => {
    await open('/gallery/upload?course=math-020d');
    expect(field('Course').value).toBe('MATH 20D');
    expect(desk.form.placement).toEqual({ course: 'MATH 20D', quarter: null, instructors: [], typing: '' });
    expect(desk.halfDone).toBe(false);
    await type(field('Course'), '');
    expect(field('Course').value).toBe(''); // it does not come back by itself
    expect(desk.halfDone).toBe(true);
  });

  it('is still there after a look around, and an address does not change it', async () => {
    await open();
    await fill('CSE 12');
    await click('Slides');
    await chosen(...DECKS);
    await type(field('Title of file 2'), 'Lecture 6: Trees');
    act(() => { window.history.pushState(null, '', '/gallery/MATH-20D/FA26'); window.dispatchEvent(new PopStateEvent('popstate')); });
    await settle();
    expect(container.querySelector('.gal-form')).toBeNull();
    await click('Upload');
    expect(address()).toBe('/gallery/upload?course=MATH-20D');
    expect(field('Course').value).toBe('CSE 12');
    expect(field('Instructor').value).toBe('Whitfield, Dana');
    expect(titles()).toEqual(['Lecture 5', 'Lecture 6: Trees', 'Lecture 7 final']);
    expect(problems()).toEqual([]);
  });

  describe('the course of the page one comes from', () => {
    /** To the page of a course, and from there to the upload. */
    const from = async (course: string) => {
      act(() => { window.history.pushState(null, '', `/gallery/${course}/FA26`); window.dispatchEvent(new PopStateEvent('popstate')); });
      await settle();
      await click('Upload');
    };
    const sendOne = async () => {
      await open();
      await fill();
      await chosen(file('syllabus.pdf'));
      await send();
    };

    it('takes the place of one that only stayed from the last upload; its instructors go, the quarter stays', async () => {
      await sendOne();
      await from('CSE-12');
      expect(desk.form.placement).toEqual({ course: 'CSE 12', quarter: 'WI27', instructors: [], typing: '' });
      expect(desk.halfDone).toBe(false);
      await from('BILD-3'); // and of one that only came from such a page
      expect(desk.form.placement).toEqual({ course: 'BILD 3', quarter: 'WI27', instructors: [], typing: '' });
    });

    it('changes nothing where it is the same one', async () => {
      await sendOne();
      await from('MATH-20D');
      expect(desk.form.placement).toEqual({ ...PLACE, typing: '' });
    });

    it('leaves what somebody has begun: a file, a name, or a course of their own', async () => {
      await sendOne();
      await chosen(file('next.pdf'));
      await from('CSE-12');
      expect(field('Course').value).toBe('MATH 20D');
      await click('Remove next.pdf');
      await type(field('Instructor'), 'L');
      await from('CSE-12');
      expect(field('Course').value).toBe('MATH 20D');
      await type(field('Instructor'), '');
      await type(field('Course'), 'PHYS 2A');
      await from('CSE-12');
      expect(field('Course').value).toBe('PHYS 2A');
      expect(desk.form.placement.instructors).toEqual(['Dana Whitfield']);
    });

    it('a course that was taken out is nothing begun', async () => {
      await sendOne();
      await type(field('Course'), '');
      await from('CSE-12');
      expect(desk.form.placement).toEqual({ course: 'CSE 12', quarter: 'WI27', instructors: [], typing: '' });
    });
  });

  it('that a fifth name is too many is no problem of the other four, and is not said any more after the upload', async () => {
    srv.known['CSE-12'] = ['Dana Whitfield', 'Leo Porter', 'Ines Caldera', 'Theo Lindqvist', 'Lea Brandt'];
    await open();
    await fill('CSE 12');
    await type(field('Instructor'), '');
    await act(async () => { await new Promise((r) => { setTimeout(r, 450); }); });
    for (const name of srv.known['CSE-12']!) await click(name);
    expect(said(field('Instructor'))).toBe('Up to 4 instructors.');
    await send();
    expect(document.activeElement!.textContent).toBe('choose a file'); // that is what is missing
    await chosen(file('syllabus.pdf'));
    await send();
    expect(srv.sent).toMatchObject([{ instructors: ['Dana Whitfield', 'Leo Porter', 'Ines Caldera', 'Theo Lindqvist'] }]);
    expect(said(field('Instructor'))).toBe('');
  });

  it('counts as half done from the first letter or file, and holds nobody up', async () => {
    await open();
    expect(desk.halfDone).toBe(false);
    await click('Slides');
    expect(desk.halfDone).toBe(false);
    await chosen(DECKS[0]!);
    expect(desk.halfDone).toBe(true);
    expect(holdsUp()).toBe(false);
    await click('Remove lec05.pptx');
    expect(desk.halfDone).toBe(false);
    await type(field('Instructor'), 'D');
    expect(desk.halfDone).toBe(true);
    await type(field('Instructor'), '');
    expect(desk.halfDone).toBe(false);
  });
});

describe('leaving the account', () => {
  it('an answer about the course that comes after the desk was cleared opens nothing', async () => {
    let answer!: (r: Response) => void;
    srv.instead['GET /suggest?course=CSE-12'] = () => new Promise((r) => { answer = r; });
    await open();
    await fill('CSE 12');
    await chosen(file('syllabus.pdf'));
    await send();
    act(() => whole.clear());
    await act(async () => answer(json(200, { known: false, instructors: [] })));
    await settle();
    expect(dialog()).toBeNull();
    expect(srv.sent).toEqual([]);
  });

  async function sending() {
    await open();
    await fill();
    await chosen(file('syllabus.pdf'));
    await send();
    expect(holdsUp()).toBe(true);
    await type(field('Course'), 'CSE 12');
  }
  const nothingLeft = () => {
    expect(holdsUp()).toBe(false);
    expect(Put.all.every((p) => p.aborted)).toBe(true);
    expect(whole.queue.items()).toEqual([]);
    expect(whole.own.rows()).toBeNull();
    expect(whole.now().form).toEqual({ kind: 'syllabus', placement: { course: '', quarter: null, instructors: [], typing: '' }, syllabus: null, slides: [] });
  };

  it('for another one who has signed in, the page loads again at once, with nothing of the last one', async () => {
    await sending();
    let held: boolean | null = null;
    reload.mockImplementation(() => { held = holdsUp(); });
    srv.who = ANA;
    await act(async () => { document.dispatchEvent(new Event('visibilitychange')); });
    await settle();
    expect(reload).toHaveBeenCalledTimes(1);
    expect(held).toBe(false);
    nothingLeft();
  });

  it('signing out asks first while files are on their way, and can be thought better of', async () => {
    await sending();
    await click('Account');
    await click('Sign out');
    expect(dialog()!.textContent).toBe(
      "Sign out now?1 file isn't uploaded yet. If you sign out, it won't be added.Sign outKeep uploading",
    );
    expect(srv.calls).not.toContain('POST /api/auth/logout');
    await click('Keep uploading');
    expect(dialog()).toBeNull();
    expect(holdsUp()).toBe(true);

    await click('Account');
    await click('Sign out');
    let held: boolean | null = null;
    assign.mockImplementation(() => { held = holdsUp(); });
    await click('Sign out');
    expect(srv.calls.at(-1)).toBe('POST /api/auth/logout');
    expect(assign.mock.calls).toEqual([['/gallery']]);
    expect(held).toBe(false);
    nothingLeft();
  });

  it('deleting it leaves nothing of it either, and is not held up', async () => {
    await sending();
    await click('Account');
    await click('Delete account…');
    await type(document.body.querySelector<HTMLInputElement>('input[name="confirmEmail"]')!, SAM.email);
    let held: boolean | null = null;
    assign.mockImplementation(() => { held = holdsUp(); });
    srv.instead['DELETE /api/account'] = () => json(500, { error: 'server' });
    await click('Delete account');
    expect(holdsUp()).toBe(true); // it is still there, and so is all that is theirs
    expect(whole.queue.items()).toHaveLength(1);
    delete srv.instead['DELETE /api/account'];
    await click('Delete account');
    expect(assign.mock.calls).toEqual([['/']]);
    expect(held).toBe(false);
    nothingLeft();
  });

  it('the last one may arrive while it asks', async () => {
    await sending();
    await click('Account');
    await click('Sign out');
    await Put.all.at(-1)!.answer(200);
    await settle();
    expect(dialog()!.textContent).toBe('Sign out now?Everything is uploaded now.Sign outStay signed in');
  });

  it('counts only what can still get there', async () => {
    await open();
    await fill();
    await click('Slides');
    await chosen(...DECKS);
    srv.instead['POST /uploads'] = () => json(429, { error: 'daily_limit' });
    await send();
    expect(holdsUp()).toBe(false);
    delete srv.instead['POST /uploads'];
    await chosen(DECKS[0]!, DECKS[1]!);
    await send();
    await click('Account');
    await click('Sign out');
    expect(dialog()!.textContent).toContain("2 files aren't uploaded yet. If you sign out, they won't be added.");
  });

  it('without any, signing out does not ask, and leaves nothing of the form either', async () => {
    await open();
    await fill();
    await chosen(file('syllabus.pdf'));
    await click('Account');
    await click('Sign out');
    expect(dialog()).toBeNull();
    expect(assign.mock.calls).toEqual([['/gallery']]);
    nothingLeft();
  });

  it('the same one signing in again finds everything as it was', async () => {
    srv.uploads = [upload('9', 'question')];
    await open();
    await fill();
    await chosen(file('syllabus.pdf'));
    srv.who = null;
    await act(async () => { document.dispatchEvent(new Event('visibilitychange')); });
    await settle();
    srv.who = SAM;
    await act(async () => { document.dispatchEvent(new Event('visibilitychange')); });
    await settle();
    expect(reload).not.toHaveBeenCalled();
    expect(picked()).toEqual(['syllabus.pdf, 6.2 MB']);
    expect(container.querySelectorAll('.gal-up')).toHaveLength(1);
  });
});
