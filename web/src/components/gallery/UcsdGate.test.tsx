import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, StrictMode } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import type { Me } from '../../lib/cloud/api';
import { resetAnswersForTests } from '../../lib/gallery/answers';
import type { FileView } from '../../lib/gallery/file';
import type { CourseListing } from '../../lib/gallery/listing';
import { go } from '../../lib/gallery/nav';
import { inTab, keepInTab, resetTabForTests } from '../../lib/gallery/tab';
import { loadPendingMigration, savePendingMigration } from '../../lib/migration';
import { nav } from '../../lib/nav';
import { LOCAL_PREFS_KEY, resetLocalAppearanceForTests } from '../../lib/skins/local';
import GalleryApp from './GalleryApp';
import './review/ReviewPage'; // loaded by itself, which takes a while the first time
import { useSession, type Session } from './session';

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let session: Session;
vi.mock('./Scene', async (importOriginal) => ({
  ...(await importOriginal<typeof import('./Scene')>()),
  Scene: () => { session = useSession(); return null; },
}));

const SYLLABUS = '0b0e1a52-7c1f-4d7e-9a55-3f1f6d1c2b3a';
const SLIDES = '1c1f2b63-8d2a-4e8f-8b66-4a2a7e2d3c4b';
const SAM: Me = { email: 'sam.lee@example.com', hasPassword: true, hasGoogle: false };
const ANA: Me = { email: 'ana@ucsd.edu', hasPassword: true, hasGoogle: true };
const FALL = '/gallery/MATH-20D/FA26';
const LISTING: CourseListing = {
  course: 'MATH 20D',
  quarters: [{
    quarter: 'FA26',
    instructors: [{
      name: 'Dana Whitfield',
      syllabi: [{ id: SYLLABUS, title: null, pages: 4, addedOn: '2026-12-01' }],
      slides: [{ id: SLIDES, title: 'Lecture 1', pages: 20, addedOn: '2026-12-01' }],
    }, {
      name: 'Marcus Oyelaran',
      syllabi: [],
      slides: [{ id: SLIDES, title: 'Lecture 1', pages: 20, addedOn: '2026-12-01' }],
    }],
  }],
};
const FILE: FileView = {
  id: SYLLABUS, course: 'MATH 20D', quarter: 'FA26', kind: 'syllabus', title: null, instructors: ['Dana Whitfield'], pages: 4, sizes: [],
  addedOn: '2026-12-01',
};
const json = (status: number, body: unknown) => new Response(JSON.stringify(body), { status });

function startServer() {
  const srv = {
    who: null as Me | null,
    access: false,
    owner: false,
    /** Answers instead of the usual ones, by 'POST /path'. */
    instead: {} as Record<string, () => Response | Promise<Response>>,
    calls: [] as string[],
  };
  vi.stubGlobal('fetch', vi.fn(async (url: string, init?: RequestInit) => {
    const call = `${init?.method ?? 'GET'} ${url}`;
    srv.calls.push(call);
    const instead = srv.instead[call];
    if (instead) return instead();
    if (call === 'POST /api/auth/logout') srv.who = null;
    if (url === '/api/me') return srv.who ? json(200, { ...srv.who, gallery: true }) : json(401, { error: 'unauthorized', gallery: true });
    if (url === '/api/gallery/courses') return json(200, { courses: [{ course: 'MATH 20D', syllabi: 1, slides: 1, quarters: ['FA26'] }] });
    if (url === '/api/gallery/courses/MATH-20D') return json(200, LISTING);
    if (init?.method === 'POST') return json(200, { ok: true });
    if (!srv.who) return json(401, { error: 'unauthorized' });
    if (url === '/api/gallery/access') return json(200, { access: srv.access, owner: srv.owner, questions: 0 });
    if (url === '/api/gallery/owner/queue' && srv.owner) return json(200, { held: [], heldTotal: 0, reports: [], reportsTotal: 0 });
    if (url === `/api/gallery/files/${SYLLABUS}`) return srv.access ? json(200, FILE) : json(403, { error: 'ucsd_only' });
    return json(200, {});
  }));
  return srv;
}

let srv: ReturnType<typeof startServer>;
let container: HTMLDivElement;
let root: Root;
let assign: ReturnType<typeof vi.spyOn>;
let reload: ReturnType<typeof vi.spyOn>;

beforeEach(() => {
  Element.prototype.scrollIntoView = vi.fn(); // not in jsdom
  srv = startServer();
  localStorage.clear();
  sessionStorage.clear();
  assign = vi.spyOn(nav, 'assign').mockImplementation(() => {});
  reload = vi.spyOn(nav, 'reload').mockImplementation(() => {});
  container = document.createElement('div');
  document.body.appendChild(container);
  root = createRoot(container);
});
afterEach(() => {
  act(() => root.unmount());
  container.remove();
  resetAnswersForTests();
  resetTabForTests();
  resetLocalAppearanceForTests();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  window.history.replaceState(null, '', '/');
});

async function settle() {
  for (let i = 0; i < 8; i++) await act(() => new Promise<void>((r) => { setImmediate(r); }));
}
/** The page as the browser loads it. */
async function load() {
  act(() => root.unmount());
  resetAnswersForTests();
  root = createRoot(container);
  act(() => root.render(<StrictMode><GalleryApp onClosed={() => {}} /></StrictMode>));
  await settle();
}
async function visit(path: string, me: Me | null, access = false) {
  srv.who = me;
  srv.access = access;
  window.history.replaceState(null, '', path);
  await load();
}
const address = () => window.location.pathname + window.location.search;
const heading = () => container.querySelector('h1')?.textContent;
const dialog = () => {
  const all = [...document.body.querySelectorAll<HTMLElement>('[role="dialog"]')];
  expect(all.length).toBeLessThan(2);
  return all[0] ?? null;
};
/** All a dialog says, without its ×. */
const says = () => [...(dialog()?.children ?? [])].slice(1).map((el) => el.textContent);
const named = (label: string) => {
  const found = [...document.body.querySelectorAll<HTMLElement>('button, a')].find((b) => (b.getAttribute('aria-label') ?? b.textContent?.trim()) === label);
  if (!found) throw new Error(`no "${label}" in: ${document.body.textContent}`);
  return found;
};
/** As with a mouse or a finger, which also moves the focus. */
async function click(label: string) {
  await act(async () => { named(label).focus(); named(label).click(); });
  await settle();
}
const escape = () => act(async () => { document.activeElement!.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true })); });
async function travel(by: number) {
  await act(async () => {
    const arrived = new Promise((r) => { window.addEventListener('popstate', r, { once: true }); });
    window.history.go(by);
    await arrived;
  });
  await settle();
}
async function backToTheTab() {
  const spy = vi.spyOn(document, 'visibilityState', 'get').mockReturnValue('visible');
  await act(async () => { document.dispatchEvent(new Event('visibilitychange')); });
  await settle();
  spy.mockRestore();
}
async function signInAs(me: Me, access: boolean) {
  for (const [name, value] of [['email', me.email], ['password', 'correct horse']]) {
    act(() => {
      const input = document.body.querySelector<HTMLInputElement>(`input[name="${name}"]`)!;
      Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!.call(input, value);
      input.dispatchEvent(new Event('input', { bubbles: true }));
    });
  }
  srv.instead['POST /api/auth/login'] = () => { srv.who = me; srv.access = access; return json(200, { ok: true }); };
  await act(async () => dialog()!.querySelector<HTMLButtonElement>('button[type="submit"]')!.click());
  await settle();
}
/** To Google with the one button. jsdom cannot go there. */
async function press() {
  window.addEventListener('click', (e) => e.preventDefault(), { capture: true, once: true });
  await click(BUTTON);
}
const google = (returnTo: string) => `/api/auth/google?for=ucsd&returnTo=${encodeURIComponent(returnTo)}`;
const GATE = 'UCSD account needed';
const FILES = 'Anyone can look through the list. The files are only for people at UCSD.';
const ADDING = 'Anyone can look through the list. Adding files is only for people at UCSD.';
const BUTTON = 'Continue with UCSD Google';
const BACK_TO_FILE = "You'll come straight back to this file.";
const SIGN_IN = 'Already use TritonPlan with another email? Sign in';
const REPORT = 'Something wrong with this file? Report it. No account needed.';
/** Nobody has asked the server for a file. */
const noFileAskedFor = () => expect(srv.calls.filter((c) => c.includes('/files/'))).toEqual([]);

describe('a click by somebody who may not open files', () => {
  it('on a syllabus: the check comes over the page, and the address stays', async () => {
    await visit(FALL, SAM);
    const steps = window.history.length;
    await click('Syllabus');
    expect(dialog()!.getAttribute('aria-label')).toBe(GATE);
    expect(says()).toEqual([GATE, FILES, BUTTON, BACK_TO_FILE, REPORT]);
    expect(named(BUTTON).getAttribute('href')).toBe(google(`${FALL}?open=${SYLLABUS}`));
    expect(dialog()!.querySelectorAll('.btn')).toHaveLength(1);
    expect(address()).toBe(FALL);
    expect(heading()).toBe('MATH 20D Fall 2026');
    expect(document.activeElement).toBe(dialog());
    await escape();
    expect(dialog()).toBeNull();
    expect(address()).toBe(FALL);
    expect(window.history.length).toBe(steps);
    expect(document.activeElement).toBe(named('Syllabus'));
    noFileAskedFor();
  });

  it('on Upload: with its own two sentences, back to the upload for that course', async () => {
    await visit(FALL, SAM);
    await click('Upload');
    expect(says()).toEqual([GATE, ADDING, BUTTON, "You'll come straight back to the upload page."]);
    expect(named(BUTTON).getAttribute('href')).toBe(google('/gallery/upload?course=MATH-20D'));
    expect(address()).toBe(FALL);
  });

  it('that means a new tab is left to the browser', async () => {
    await visit(FALL, SAM);
    const link = named('Syllabus');
    expect(link.getAttribute('href')).toBe(`/gallery/f/${SYLLABUS}`);
    const e = new MouseEvent('click', { bubbles: true, cancelable: true, ctrlKey: true });
    let left = false;
    container.addEventListener('click', (ev) => { left = !ev.defaultPrevented; ev.preventDefault(); }, { once: true });
    await act(async () => { link.dispatchEvent(e); });
    await settle();
    expect(left).toBe(true);
    expect(dialog()).toBeNull();
  });

  it('nothing of it for somebody who may', async () => {
    await visit(FALL, ANA, true);
    await click('Syllabus');
    expect(dialog()).toBeNull();
    expect(address()).toBe(`/gallery/f/${SYLLABUS}`);
  });

  describe('before it is known again what they may do', () => {
    let answer: () => void;
    let fail: (status: number) => void;
    beforeEach(async () => {
      await visit(FALL, SAM);
      srv.instead['GET /api/gallery/access'] = () => new Promise((r) => {
        answer = () => { srv.instead = {}; r(json(200, { access: srv.access, owner: false, questions: 0 })); };
        fail = (status) => r(json(status, { error: 'x' }));
      });
      await backToTheTab();
      await click('Syllabus');
      expect(dialog()).toBeNull();
      expect(address()).toBe(FALL);
    });
    const comes = async () => { await act(async () => answer()); await settle(); };

    it('waits for that: they may, and the file is open', async () => {
      srv.access = true;
      await comes();
      expect(dialog()).toBeNull();
      expect(address()).toBe(`/gallery/f/${SYLLABUS}`);
    });

    it('waits for that: they may not', async () => {
      await comes();
      expect(says()[0]).toBe(GATE);
      expect(address()).toBe(FALL);
    });

    it('a second click is the one that counts', async () => {
      await click('Upload');
      await comes();
      expect(says()).toEqual([GATE, ADDING, BUTTON, "You'll come straight back to the upload page."]);
      await escape();
      expect(dialog()).toBeNull();
    });

    it('a second click, and they may: one page is open, and Back is where they were', async () => {
      await click('Upload');
      srv.access = true;
      await comes();
      expect([address(), heading(), dialog()]).toEqual(['/gallery/upload?course=MATH-20D', 'Upload a syllabus or slides', null]);
      await travel(-1);
      expect(address()).toBe(FALL);
    });

    it.each([500, 429])('no answer to it (%i) opens nothing: the check says what is needed', async (status) => {
      srv.access = true;
      srv.instead['GET /api/gallery/access'] = () => json(status, { error: 'x' });
      await act(async () => fail(status));
      await settle();
      expect(says()[0]).toBe(GATE);
      expect(address()).toBe(FALL);
    });

    it.each([false, true])('comes to nothing once another dialog is open (they may: %s)', async (may) => {
      await click('Account');
      await click('Appearance');
      srv.access = may;
      await comes();
      expect(dialog()!.getAttribute('aria-label')).toBe('Appearance');
      expect(address()).toBe(FALL);
      await escape();
      expect(dialog()).toBeNull();
      expect(address()).toBe(FALL);
    });

    it('is forgotten by whoever has gone elsewhere meanwhile', async () => {
      act(() => go({ page: 'home' }));
      srv.access = true;
      await comes();
      expect(dialog()).toBeNull();
      expect(address()).toBe('/gallery');
    });
  });

  it('confirmed in another tab: the file is open when they are back', async () => {
    await visit(FALL, SAM);
    await click('Syllabus');
    srv.access = true;
    await backToTheTab();
    expect(dialog()).toBeNull();
    expect(address()).toBe(`/gallery/f/${SYLLABUS}`);
    await travel(-1);
    expect(address()).toBe(FALL);
    expect(dialog()).toBeNull();
  });

  it('Back instead of an answer: the check goes with its page, and the focus is on the other one', async () => {
    await visit('/gallery', SAM);
    await click('MATH 20D');
    await click('Upload');
    expect(says()[0]).toBe(GATE);
    await travel(-1);
    expect(address()).toBe('/gallery');
    expect(dialog()).toBeNull();
    expect(document.activeElement).toBe(container.querySelector('h1'));
    await travel(1);
    expect(dialog()).toBeNull();
  });
});

describe('signed out', () => {
  // The first "Sign in" on the page is the top bar's.
  const signInInstead = () => act(async () => [...dialog()!.querySelectorAll('button')].find((b) => b.textContent === 'Sign in')!.click());

  it('one can sign in with another address: the dialog for it takes the place of the check', async () => {
    await visit(FALL, null);
    await click('Syllabus');
    expect(says()).toEqual([GATE, FILES, BUTTON, BACK_TO_FILE, SIGN_IN + REPORT]);
    await signInInstead();
    expect(dialog()!.querySelector('h2')!.textContent).toBe('Sign in to TritonPlan');
    expect(dialog()!.querySelector('.auth__google')!.getAttribute('href'))
      .toBe(`/api/auth/google?returnTo=${encodeURIComponent(`${FALL}?open=${SYLLABUS}`)}`);
    await escape();
    expect(dialog()).toBeNull();
    expect(address()).toBe(FALL);
    expect(document.activeElement).toBe(named('Syllabus'));
  });

  it('with a password, as somebody who may: the file is open, on the same page', async () => {
    await visit(FALL, null);
    await click('Syllabus');
    await signInInstead();
    await signInAs(ANA, true);
    expect(dialog()).toBeNull();
    expect(address()).toBe(`/gallery/f/${SYLLABUS}`);
    expect(document.activeElement).toBe(container.querySelector('h1'));
    expect([assign, reload].map((f) => f.mock.calls.length)).toEqual([0, 0]);
  });

  it('with a password, as somebody who may not: the check again, and nobody is asked to sign in', async () => {
    await visit(FALL, null);
    await click('Syllabus');
    await press();
    await visit(`${FALL}?open=${SYLLABUS}&ucsd=not-ucsd`, null);
    expect(says()).toHaveLength(6);
    await signInInstead();
    await signInAs(SAM, false);
    expect(says()).toEqual([GATE, FILES, BUTTON, BACK_TO_FILE, REPORT]);
    expect(address()).toBe(FALL);
  });

  it('as somebody else than was signed in on this page before: it is loaded again, on the way to the file', async () => {
    await visit(FALL, SAM);
    srv.who = null;
    await act(() => session.expired());
    await click('Syllabus');
    await signInInstead();
    await signInAs(ANA, true);
    expect(assign.mock.calls).toEqual([[`${FALL}?open=${SYLLABUS}`]]);
    expect(reload).not.toHaveBeenCalled();
  });
});

describe('coming back from Google', () => {
  it.each(['&ucsd=ok', ''])('passed (%s): the file is open, and Back is the course', async (ucsd) => {
    await visit(`${FALL}?open=${SYLLABUS}${ucsd}`, ANA, true);
    expect(address()).toBe(`/gallery/f/${SYLLABUS}`);
    expect(dialog()).toBeNull();
    await travel(-1);
    expect(address()).toBe(FALL);
    expect(heading()).toBe('MATH 20D Fall 2026');
    expect(dialog()).toBeNull();
    await travel(1);
    expect(address()).toBe(`/gallery/f/${SYLLABUS}`);
    await travel(-1);
    await load();
    expect(address()).toBe(FALL);
    expect(dialog()).toBeNull();
  });

  it.each([
    ['not-ucsd', "That Google account isn't from UCSD. Choose the one that ends in @ucsd.edu.", BACK_TO_FILE],
    ['failed', "Google didn't finish. Please try again.", BACK_TO_FILE],
    ['taken', 'That UCSD account has already confirmed another TritonPlan account.',
      'Continuing signs you out of sam.lee@example.com and in with your UCSD account.'],
  ])('%s: the check on the course’s page says why', async (ucsd, why, hint) => {
    await visit(FALL, SAM);
    await click('Syllabus');
    await press();
    await visit(`${FALL}?open=${SYLLABUS}&ucsd=${ucsd}`, SAM);
    expect(address()).toBe(FALL);
    expect(heading()).toBe('MATH 20D Fall 2026');
    expect(says().slice(0, 5)).toEqual([GATE, FILES, why, BUTTON, hint]);
    expect(dialog()!.querySelector('[role="alert"]')!.textContent).toBe(why);
    noFileAskedFor();
    // Once: another click is another try.
    await escape();
    await click('Slides');
    expect(says()).toEqual([GATE, FILES, BUTTON, BACK_TO_FILE, REPORT]);
    expect(named(BUTTON).getAttribute('href')).toBe(google(`${FALL}?open=${SLIDES}`));
    // Nor again after the page is loaded again, also with the same address once more.
    await load();
    expect(dialog()).toBeNull();
    await visit(`${FALL}?open=${SYLLABUS}&ucsd=${ucsd}`, SAM);
    expect(says()).toEqual([GATE, FILES, BUTTON, BACK_TO_FILE, REPORT]);
  });

  it.each(['not-ucsd', 'failed', 'taken'])('%s, but for another file than the check was for: nothing is said of it', async (ucsd) => {
    await visit(FALL, SAM);
    await click('Syllabus');
    await press();
    await visit(`${FALL}?open=${SLIDES}&ucsd=${ucsd}`, SAM);
    expect(says()).toEqual([GATE, FILES, BUTTON, BACK_TO_FILE, REPORT]);
    expect(named(BUTTON).tagName).toBe('A');
    await visit(`${FALL}?open=${SYLLABUS}&ucsd=${ucsd}`, SAM); // and that was the one time
    expect(says()).toEqual([GATE, FILES, BUTTON, BACK_TO_FILE, REPORT]);
  });

  it('signed in with a personal address: the check again, without a reason and without Sign in', async () => {
    await visit(`${FALL}?open=${SYLLABUS}`, SAM);
    expect(address()).toBe(FALL);
    expect(says()).toEqual([GATE, FILES, BUTTON, BACK_TO_FILE, REPORT]);
  });

  it('to the upload: open, or the check over the front page', async () => {
    await visit('/gallery/upload?course=MATH-20D&ucsd=ok', ANA, true);
    expect([address(), heading(), dialog()]).toEqual(['/gallery/upload?course=MATH-20D', 'Upload a syllabus or slides', null]);
    await visit('/gallery/upload?course=MATH-20D', SAM);
    await press();
    await visit('/gallery/upload?course=MATH-20D&ucsd=failed', SAM);
    expect(says()).toEqual([GATE, ADDING, "Google didn't finish. Please try again.", BUTTON, "You'll come straight back to the upload page."]);
    expect(named(BUTTON).getAttribute('href')).toBe(google('/gallery/upload?course=MATH-20D'));
  });

  describe('what somebody has written into the address', () => {
    it.each([
      [`${FALL}?ucsd=ok`, SAM],
      [`${FALL}?ucsd=taken`, SAM],
      [`${FALL}?ucsd=failed`, null],
      [`${FALL}?open=lecture&ucsd=certainly`, SAM],
      [`${FALL}?open=${SYLLABUS}0`, ANA],
    ])('%s opens nothing and says nothing', async (path, me) => {
      await visit(path, me, me === ANA);
      expect(address()).toBe(FALL);
      expect(dialog()).toBeNull();
    });

    it('that they have passed: whether they have is for the server to say', async () => {
      await visit(`${FALL}?open=${SYLLABUS}&ucsd=ok`, SAM);
      expect(says()).toEqual([GATE, FILES, BUTTON, BACK_TO_FILE, REPORT]);
      expect(address()).toBe(FALL);
      noFileAskedFor();
    });

    it.each(['not-ucsd', 'failed', 'taken'])('that they have not (%s): no check was made here, so none has gone wrong', async (ucsd) => {
      for (const me of [SAM, null]) {
        await visit(`${FALL}?open=${SYLLABUS}&ucsd=${ucsd}`, me);
        expect(address()).toBe(FALL);
        expect(says()).toEqual([GATE, FILES, BUTTON, BACK_TO_FILE, me ? REPORT : SIGN_IN + REPORT]);
        expect(named(BUTTON).tagName).toBe('A'); // it signs nobody out
      }
    });

    it('that they have not: nothing for somebody who may', async () => {
      await visit(`/gallery/f/${SYLLABUS}?ucsd=taken`, ANA, true);
      expect(address()).toBe(`/gallery/f/${SYLLABUS}`);
      expect(dialog()).toBeNull();
    });

    it('nobody is signed in any more who could have been refused for it', async () => {
      await visit(FALL, SAM);
      await click('Syllabus');
      await press();
      await visit(`${FALL}?open=${SYLLABUS}&ucsd=taken`, null);
      expect(says()).toEqual([GATE, FILES, BUTTON, BACK_TO_FILE, SIGN_IN + REPORT]);
    });

    it('a file on a page that has none', async () => {
      await visit(`/gallery?open=${SYLLABUS}`, ANA, true);
      expect(address()).toBe('/gallery');
    });
  });
});

describe('the UCSD account has confirmed another account', () => {
  beforeEach(async () => {
    savePendingMigration({
      kind: 'tritonplan-migration', version: 1, exportedAt: '2026-10-01T00:00:00.000Z',
      terms: null, plans: null, plan: null, pool: [], appt: null, received: null, hashPlan: null,
    });
    await visit(FALL, SAM);
    await click('Syllabus');
    await press();
    await visit(`${FALL}?open=${SYLLABUS}&ucsd=taken`, SAM);
    localStorage.setItem(LOCAL_PREFS_KEY, '{"skin":"winter"}');
    act(() => keepInTab({ search: 'cse 130' }));
    srv.calls = [];
  });
  const posts = () => srv.calls.filter((c) => c.startsWith('POST'));
  /** As the account menu's Sign out leaves the browser. */
  const signedOut = () => {
    expect(posts()).toEqual(['POST /api/auth/logout']);
    expect(loadPendingMigration()).toBeNull();
    expect(localStorage.getItem(LOCAL_PREFS_KEY)).toBeNull();
    expect(inTab().search).toBe('');
  };

  it('the button signs out of this one, and only then leaves for Google', async () => {
    expect(says().at(-1)).toBe(`Rather use that other account? Sign in${REPORT}`);
    let done!: () => void;
    srv.instead['POST /api/auth/logout'] = () => new Promise((r) => { done = () => r(json(200, {})); });
    await click(BUTTON);
    await click(BUTTON);
    expect(assign).not.toHaveBeenCalled();
    await act(async () => done());
    await settle();
    signedOut();
    expect(assign.mock.calls).toEqual([[google(`${FALL}?open=${SYLLABUS}`)]]);
  });

  it('so does "Sign in", which then opens the dialog for it', async () => {
    await click('Sign in');
    signedOut();
    expect(dialog()!.querySelector('h2')!.textContent).toBe('Sign in to TritonPlan');
    expect(session.me).toBeNull();
    expect(document.body.textContent).not.toContain(SAM.email);
    await signInAs(ANA, true);
    expect(assign.mock.calls).toEqual([[`${FALL}?open=${SYLLABUS}`]]);
  });
});

describe('an address that is not for everybody, opened directly', () => {
  it.each([
    [`/gallery/f/${SYLLABUS}`, FILES, BACK_TO_FILE],
    ['/gallery/upload', ADDING, "You'll come straight back to the upload page."],
    ['/gallery/uploads', ADDING, "You'll come straight back to the upload page."],
  ])('%s: the check over the front page', async (path, meta, hint) => {
    for (const me of [SAM, null]) {
      await visit(path, me);
      expect(says().slice(0, 4)).toEqual([GATE, meta, BUTTON, hint]);
      expect(named(BUTTON).getAttribute('href')).toBe(google(path));
      expect(address()).toBe(path);
      expect(heading()).toBe('See a course before you pick it');
      expect(document.title).toBe('Syllabus Gallery · TritonPlan');
      expect(named('Upload').getAttribute('aria-current')).toBeNull();
      const steps = window.history.length;
      await click('Close');
      expect(dialog()).toBeNull();
      expect(address()).toBe('/gallery');
      expect(window.history.length).toBe(steps);
      noFileAskedFor();
    }
  });

  it('confirmed in another tab: the page itself', async () => {
    await visit('/gallery/uploads', SAM);
    srv.access = true;
    await backToTheTab();
    expect([address(), heading(), dialog()]).toEqual(['/gallery/uploads', 'Your uploads', null]);
  });

  it('on a phone the list is behind it', async () => {
    vi.stubGlobal('matchMedia', (media: string) => ({ media, matches: media.includes('760px'), addEventListener() {}, removeEventListener() {} }));
    await visit(`/gallery/f/${SYLLABUS}`, null);
    expect(says()[0]).toBe(GATE);
    expect(container.querySelector('[role="main"] h1')!.textContent).toBe('Syllabus Gallery');
  });
});

describe('a session that ends under an open page', () => {
  beforeEach(async () => {
    await visit('/gallery/upload?course=MATH-20D', ANA, true);
    srv.who = null;
  });

  it('leaves the page as it is, under the check; signed in again one goes on', async () => {
    const page = container.querySelector('main h1');
    expect(page!.textContent).toBe('Upload a syllabus or slides');
    await act(() => session.expired());
    expect(says()).toEqual([GATE, ADDING, BUTTON, "You'll come straight back to the upload page.", SIGN_IN]);
    expect(container.querySelector('main h1')).toBe(page);
    await act(async () => [...dialog()!.querySelectorAll('button')].at(-1)!.click());
    await signInAs(ANA, true);
    expect(dialog()).toBeNull();
    expect(container.querySelector('main h1')).toBe(page);
    expect([address(), assign.mock.calls.length, reload.mock.calls.length]).toEqual(['/gallery/upload?course=MATH-20D', 0, 0]);
  });

  it('closing the check costs nothing of the page; what is refused next brings it back', async () => {
    const page = container.querySelector('main h1');
    await act(() => session.expired());
    await escape();
    expect(dialog()).toBeNull();
    expect(container.querySelector('main h1')).toBe(page);
    expect(address()).toBe('/gallery/upload?course=MATH-20D');
    await act(() => session.expired());
    expect(says()[0]).toBe(GATE);
  });
});

describe('the owner’s page', () => {
  it('signed out: the sign-in dialog, over the front page', async () => {
    await visit('/gallery/review/reports', null);
    expect(dialog()!.querySelector('h2')!.textContent).toBe('Sign in to TritonPlan');
    expect(dialog()!.querySelector('.auth__google')!.getAttribute('href')).toBe(`/api/auth/google?returnTo=${encodeURIComponent('/gallery/review/reports')}`);
    expect(heading()).toBe('See a course before you pick it');
    srv.owner = true;
    await signInAs(ANA, true);
    expect([address(), heading(), dialog()]).toEqual(['/gallery/review/reports', 'No open reports.', null]);
  });

  it('closing that leaves the front page', async () => {
    await visit('/gallery/review', null);
    await escape();
    expect([address(), dialog()]).toEqual(['/gallery', null]);
  });

  it.each([[ANA, true], [SAM, false]])('signed in as anybody else: the front page, and no step back to it', async (me, access) => {
    window.history.replaceState(null, '', '/gallery');
    const steps = window.history.length;
    await visit('/gallery/review', me, access);
    expect([address(), heading(), dialog()]).toEqual(['/gallery', 'See a course before you pick it', null]);
    expect(window.history.length).toBe(steps);
  });
});

describe('a report instead', () => {
  it('takes the place of the check, says which file it is about, and leaves the page behind', async () => {
    await visit(FALL, null);
    await click('Slides');
    await click('Report it');
    expect(dialog()!.getAttribute('aria-label')).toBe('Report this file');
    expect(dialog()!.querySelector('.mappop__meta')!.textContent).toBe('MATH 20D slides, Fall 2026, Dana Whitfield, Marcus Oyelaran, Lecture 1');
    expect(document.activeElement).toBe(dialog());
    await escape();
    expect(dialog()).toBeNull();
    expect([address(), heading()]).toEqual([FALL, 'MATH 20D Fall 2026']);
    expect(document.activeElement).toBe(named('Slides'));
    noFileAskedFor();
  });

  it('is not interrupted by the right to open the file', async () => {
    await visit(FALL, SAM);
    await click('Syllabus');
    await click('Report it');
    srv.access = true;
    await backToTheTab();
    expect(dialog()!.getAttribute('aria-label')).toBe('Report this file');
    expect(address()).toBe(FALL);
  });

  it('behind a link opened directly it cannot say which file, and is sent all the same', async () => {
    await visit(`/gallery/f/${SYLLABUS}`, null);
    await click('Report it');
    expect(says()[0]).toBe('Report this file');
    expect(dialog()!.querySelector('.mappop__meta')).toBeNull();
    expect(address()).toBe('/gallery');
    act(() => dialog()!.querySelector<HTMLInputElement>('input[value="other"]')!.click());
    act(() => {
      const box = dialog()!.querySelector('textarea')!;
      Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, 'value')!.set!.call(box, 'It is mine.');
      box.dispatchEvent(new Event('input', { bubbles: true }));
    });
    await click('Send report');
    expect(srv.calls.filter((c) => c.includes('/files/'))).toEqual([`POST /api/gallery/files/${SYLLABUS}/report`]);
    expect(says()[0]).toBe('Report sent');
    await click('Done');
    expect([address(), dialog()]).toEqual(['/gallery', null]);
  });

  it('a file its course no longer has is not said to be of that course', async () => {
    await visit(`${FALL}?open=${SYLLABUS.replace('0', '9')}`, SAM);
    await click('Report it');
    expect(dialog()!.querySelector('.mappop__meta')).toBeNull();
  });

  it('goes with the page it was begun on', async () => {
    await visit('/gallery', null);
    await click('MATH 20D');
    await click('Syllabus');
    await click('Report it');
    await travel(-1);
    expect(dialog()).toBeNull();
    expect(address()).toBe('/gallery');
    await travel(1);
    expect(dialog()).toBeNull();
  });

  it('there is none about an upload', async () => {
    await visit('/gallery/upload', null);
    expect(dialog()!.textContent).not.toContain('Report');
  });
});
