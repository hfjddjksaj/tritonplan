import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, StrictMode, useState } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import type { UserPrefs } from '@triton/shared';
import type { Account, Me } from '../../lib/cloud/api';
import { go } from '../../lib/gallery/nav';
import { resetAnswersForTests, useAnswer } from '../../lib/gallery/answers';
import type { CourseSummary } from '../../lib/gallery/course-search';
import type { FileView } from '../../lib/gallery/file';
import { inTab, keepInTab, resetTabForTests } from '../../lib/gallery/tab';
import { nav } from '../../lib/nav';
import { savePendingMigration, loadPendingMigration, type MigrationPayload } from '../../lib/migration';
import { LOCAL_PREFS_KEY, readLocalPrefs, resetLocalAppearanceForTests, seedOf, SKIN_SEED_KEY } from '../../lib/skins/local';
import { menuPick, menuSelects } from '../../test/menu-select';
import { useSkin, type SkinState } from '../skins/SkinProvider';
import GalleryApp from './GalleryApp';
import './review/ReviewPage'; // loaded by itself, which takes a while the first time
import { useSceneryOf } from './Scene';
import { useSession, type Session } from './session';

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

// The planner stays out of the gallery's own code: what saves plans, and the page it saves them from.
vi.mock('../../lib/cloud/engine', () => { throw new Error('the gallery has loaded the sync engine'); });
vi.mock('../../App', () => { throw new Error('the gallery has loaded the planner'); });

/** Looks at the page from where a page of the gallery stands. */
let session: Session;
let skin: SkinState | null;
let uploads: string;
let courses: string;
/** What somebody has typed into a page and not sent. */
let draft: string;
let setDraft: (text: string) => void;
/** What a page says about the quarter it shows. */
let sayQuarter: (quarter: string | null | undefined) => void;
vi.mock('./GalleryTopbar', async (importOriginal) => {
  const mod = await importOriginal<typeof import('./GalleryTopbar')>();
  function Spy() {
    session = useSession();
    skin = useSkin();
    [draft, setDraft] = useState('');
    const [quarter, setQuarter] = useState<string | null | undefined>(undefined);
    sayQuarter = setQuarter;
    useSceneryOf(quarter);
    const read = (a: { value: { of?: string } | null; failed: { status: number } | null }) => a.value?.of ?? (a.failed ? String(a.failed.status) : '…');
    uploads = read(useAnswer<{ of: string }>('/uploads'));
    courses = read(useAnswer<{ of: string }>('/courses/MATH-20D'));
    return null;
  }
  return { ...mod, GalleryTopbar: (p: Parameters<typeof mod.GalleryTopbar>[0]) => <><mod.GalleryTopbar {...p} /><Spy /></> };
});

const ID = '0b0e1a52-7c1f-4d7e-9a55-3f1f6d1c2b3a';
const SAM: Me = { email: 'sam@ucsd.edu', hasPassword: true, hasGoogle: false };
const ANA: Me = { email: 'ana@ucsd.edu', hasPassword: true, hasGoogle: true };
const json = (status: number, body: unknown) => new Response(JSON.stringify(body), { status });
const FILE: FileView = {
  id: ID, course: 'MATH 20D', quarter: 'WI27', kind: 'syllabus', title: null, instructors: ['Dana Whitfield'], pages: 2, sizes: [],
};
const summary = (course: string): CourseSummary => ({ course, syllabi: 1, slides: 0, quarters: ['FA26'] });

/** Whose cookie the browser has, and what the server knows about them. */
function startServer() {
  const srv = {
    who: null as Me | null,
    gallery: true,
    down: false,
    access: { access: true, owner: false, questions: 0 } as { access: boolean; owner: boolean; questions: number; waiting?: number },
    prefs: {} as UserPrefs,
    courses: [...['CHEM 6A', 'CSE 12', 'MATH 20C'].map(summary), { ...summary('MATH 20D'), quarters: ['FA26', 'SP26'] }],
    /** Answers instead of the usual ones, by 'GET /path'. */
    instead: {} as Record<string, () => Response | Promise<Response>>,
    calls: [] as string[],
    bodies: [] as unknown[],
  };
  vi.stubGlobal('fetch', vi.fn(async (url: string, init?: RequestInit) => {
    const call = `${init?.method ?? 'GET'} ${url}`;
    srv.calls.push(call);
    srv.bodies.push(typeof init?.body === 'string' ? JSON.parse(init.body) : undefined);
    if (srv.down) throw new TypeError('Failed to fetch');
    const instead = srv.instead[call];
    if (instead) return instead();
    const open = srv.gallery ? { gallery: true } : {};
    const who = srv.who;
    if (url === '/api/me') return who ? json(200, { ...who, ...open }) : json(401, { error: 'unauthorized', ...open });
    if (url.startsWith('/api/gallery') && !srv.gallery) return json(404, { error: 'not_found' });
    if (url === '/api/gallery/courses') return json(200, { courses: srv.courses });
    if (url.startsWith('/api/gallery/courses/')) {
      const found = srv.courses.find((c) => url.endsWith(`/${c.course.replace(' ', '-')}`));
      if (!found) return json(404, { error: 'not_found' });
      return json(200, { of: 'everybody', course: found.course, quarters: found.quarters.map((quarter) => ({ quarter, instructors: [] })) });
    }
    if (!who) return json(401, { error: 'unauthorized' });
    if (url === '/api/gallery/access') return json(200, srv.access);
    if (url === '/api/gallery/uploads') return json(200, { of: who.email });
    if (url === `/api/gallery/files/${ID}`) return json(200, FILE);
    if (url === '/api/gallery/owner/queue') return json(200, { held: [], heldTotal: 0, reports: [], reportsTotal: 0 });
    if (call === 'GET /api/prefs') return json(200, srv.prefs);
    return json(200, { ok: true });
  }));
  return srv;
}

let srv: ReturnType<typeof startServer>;
let container: HTMLDivElement;
let root: Root;
let closed: Account[];
let assign: ReturnType<typeof vi.spyOn>;
let reload: ReturnType<typeof vi.spyOn>;

beforeEach(() => {
  Element.prototype.scrollIntoView = vi.fn(); // not in jsdom
  srv = startServer();
  localStorage.clear();
  sessionStorage.clear();
  closed = [];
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
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  window.history.replaceState(null, '', '/');
});

async function settle() {
  for (let i = 0; i < 8; i++) await act(() => new Promise<void>((r) => { setImmediate(r); }));
}
async function mount(path = '/gallery', strict = false) {
  window.history.replaceState(null, '', path);
  const app = <GalleryApp onClosed={(a) => closed.push(a)} />;
  act(() => root.render(strict ? <StrictMode>{app}</StrictMode> : app));
  await settle();
}
const mountAs = (me: Me | null, path?: string) => {
  srv.who = me;
  return mount(path);
};
const text = () => container.textContent;
const asked = (path: string) => srv.calls.filter((c) => c === `GET ${path}`).length;
const el = <E extends HTMLElement>(selector: string) => document.body.querySelector<E>(selector);
const named = (label: string) =>
  [...document.body.querySelectorAll<HTMLElement>('button, a')].find(
    // A tall menu row is found by its name, without the line under it.
    (b) => (b.getAttribute('aria-label') ?? (b.querySelector('.menu__name') ?? b).textContent?.trim()) === label,
  );
async function click(label: string) {
  const target = named(label);
  if (!target) throw new Error(`no "${label}" in: ${document.body.textContent}`);
  await act(async () => target.click());
  await settle();
}
async function pageIs(state: DocumentVisibilityState) {
  const spy = vi.spyOn(document, 'visibilityState', 'get').mockReturnValue(state);
  await act(async () => { document.dispatchEvent(new Event('visibilitychange')); });
  await settle();
  spy.mockRestore();
}
const type = (name: string, value: string) => act(() => {
  const input = el<HTMLInputElement>(`input[name="${name}"]`)!;
  Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!.call(input, value);
  input.dispatchEvent(new Event('input', { bubbles: true }));
});
async function signIn(me = SAM) {
  await click('Sign in');
  type('email', me.email);
  type('password', 'correct horse');
  srv.instead['POST /api/auth/login'] = () => { srv.who = me; return json(200, { ok: true }); };
  await act(async () => el<HTMLButtonElement>('form button[type="submit"]')!.click());
  await settle();
}
/** Only the clock; whatever waits goes on waiting for real. */
function aMinuteLater() {
  const then = Date.now() + 60_000;
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(then);
}
const onAPhone = () => vi.stubGlobal('matchMedia', (media: string) => ({ media, matches: media.includes('760px'), addEventListener() {}, removeEventListener() {} }));
/** The browser's own Back, which takes effect a moment later. */
async function back() {
  await act(async () => {
    const arrived = new Promise((r) => { window.addEventListener('popstate', r, { once: true }); });
    window.history.back();
    await arrived;
  });
  await settle();
}
const accountButton = () => el<HTMLButtonElement>('.acctbtn');
const dialogs = () => [...document.body.querySelectorAll('[role="dialog"]')];
const menuRows = () => [...document.body.querySelectorAll('.acctmenu [role="menuitem"], .acctmenu [role="separator"]')].map((r) => r.textContent || '—');

describe('the start', () => {
  it('asks who this is, what they may do and their look, once each, and nothing else of the account', async () => {
    srv.who = SAM;
    await mount('/gallery', true);
    expect(asked('/api/me')).toBe(1);
    expect(asked('/api/gallery/access')).toBe(1);
    expect(asked('/api/prefs')).toBe(1);
    expect(srv.calls.filter((c) => /state|sync|calendar/.test(c))).toEqual([]);
    expect(accountButton()!.textContent).toBe('S');
    expect(session).toMatchObject({ me: SAM, access: true, owner: false, questions: 0, waiting: 0 });
    expect(closed).toEqual([]);
  });

  it('signed out everybody may look around', async () => {
    await mountAs(null);
    expect(accountButton()).toBeNull();
    expect(named('Sign in')).toBeDefined();
    expect(session).toMatchObject({ me: null, access: false, owner: false, questions: 0, waiting: 0 });
    expect(skin!.canEdit).toBe(false);
  });

  it.each([[SAM], [null]])('no gallery: hands back the account it has read, and shows and moves nothing (%o)', async (me) => {
    srv.gallery = false;
    await mountAs(me, '/gallery/math-20d');
    expect(closed).toEqual([{ me, gallery: false }]);
    expect(asked('/api/me')).toBe(1);
    expect(container.querySelector('.topbar')).toBeNull();
    expect(window.location.pathname).toBe('/gallery/math-20d');
    expect(assign).not.toHaveBeenCalled();
  });

  it("closed between two answers is closed too", async () => {
    srv.instead['GET /api/gallery/access'] = () => json(404, { error: 'not_found' });
    await mountAs(SAM);
    expect(closed).toEqual([{ me: SAM, gallery: false }]);
  });

  it.each<[string, () => void, string]>([
    ['no answer', () => { srv.down = true; }, "Can't reach the gallery right now."],
    ['/api/me fails', () => { srv.instead['GET /api/me'] = () => json(502, ''); }, "Can't reach the gallery right now."],
    ['/access has no answer', () => { srv.instead['GET /api/gallery/access'] = () => { throw new TypeError('x'); }; }, "Can't reach the gallery right now."],
    ['/access is asked too often', () => { srv.instead['GET /api/gallery/access'] = () => json(429, { error: 'rate_limited', retryAfter: 700 }); },
      'Too many requests from this network. Try again in 12 minutes.'],
  ])('%s: says so, and Try again works once it does', async (_, breakIt, heading) => {
    breakIt();
    await mountAs(SAM);
    expect(container.querySelector('h1')!.textContent).toBe(heading);
    await click('Try again');
    expect(container.querySelector('h1')!.textContent).toBe(heading);
    srv.down = false;
    srv.instead = {};
    await click('Try again');
    expect(accountButton()).not.toBeNull();
    expect(container.querySelector('h1')!.textContent).toBe('See a course before you pick it');
  });

  it('coming back to the tab tries again too', async () => {
    srv.down = true;
    await mountAs(SAM);
    srv.down = false;
    await pageIs('visible');
    expect(accountButton()).not.toBeNull();
  });
});

describe('the look', () => {
  it("is the account's, and this browser remembers it for when nobody is signed in", async () => {
    srv.prefs = { skin: 'winter' };
    await mountAs(SAM);
    expect(skin).toMatchObject({ skin: 'winter', canEdit: true, seed: seedOf(SAM.email) });
    expect(readLocalPrefs()).toEqual({ skin: 'winter' });
    expect(localStorage.getItem(SKIN_SEED_KEY)).toBe(String(seedOf(SAM.email)));
  });

  it('could not be had: what this browser remembers, which stays as it was', async () => {
    localStorage.setItem(LOCAL_PREFS_KEY, '{"skin":"spring"}');
    srv.instead['GET /api/prefs'] = () => json(500, {});
    await mountAs(SAM);
    expect(skin).toMatchObject({ skin: 'spring', canEdit: true });
    expect(localStorage.getItem(LOCAL_PREFS_KEY)).toBe('{"skin":"spring"}');
  });

  it('signed out: what this browser remembers, and nobody changes it', async () => {
    localStorage.setItem(LOCAL_PREFS_KEY, '{"skin":"spring"}');
    await mountAs(null);
    expect(skin).toMatchObject({ skin: 'spring', canEdit: false });
  });

  const saved = () => srv.calls.flatMap((c, i) => (c === 'PUT /api/prefs' ? [srv.bodies[i]] : []));

  it('a change still unsaved goes out as the page is hidden, and before the switch leads to the planner', async () => {
    await mountAs(SAM);
    act(() => skin!.setPrefs({ skin: 'spring' }));
    expect(saved()).toEqual([]);
    await pageIs('hidden');
    expect(saved()).toEqual([{ skin: 'spring' }]);

    act(() => skin!.setPrefs({ skin: 'off' }));
    let answer!: () => void;
    srv.instead['PUT /api/prefs'] = () => new Promise((r) => { answer = () => r(json(200, {})); });
    await click('TritonPlan Syllabus Gallery: switch between Planner and Syllabus Gallery');
    await click('Planner');
    expect(saved()).toHaveLength(2);
    expect(assign).not.toHaveBeenCalled();
    await act(async () => answer());
    await settle();
    expect(assign.mock.calls).toEqual([['/']]);
  });

  it('one that could not be saved is said, without a tick', async () => {
    srv.instead['PUT /api/prefs'] = () => json(500, {});
    await mountAs(SAM);
    act(() => skin!.setPrefs({ skin: 'spring' }));
    await pageIs('hidden');
    expect(el('.toast')!.textContent).toBe(" Couldn't save your appearance settings. Try again.");
    expect(el('.toast__check')).toBeNull();
  });
});

describe('the top bar', () => {
  const badge = (label: string) => named(label)?.querySelector('.tab__badge')?.textContent ?? null;

  it('leads to the planner and says where one is', async () => {
    await mountAs(null);
    expect(el('.topbar .brandsw > button')!.textContent).toBe('TritonPlan · Syllabus Gallery');
    await click('TritonPlan Syllabus Gallery: switch between Planner and Syllabus Gallery');
    expect(named('Planner')!.getAttribute('href')).toBe('/');
    expect(named('Syllabus Gallery')!.getAttribute('aria-current')).toBe('page');
  });

  it('Upload says how many questions wait for an answer', async () => {
    srv.access.questions = 2;
    await mountAs(SAM);
    expect(badge('Upload, 2 questions for you')).toBe('2');
    srv.access.questions = 1;
    await act(() => session.refresh());
    expect(badge('Upload, 1 question for you')).toBe('1');
    srv.access.questions = 0;
    await act(() => session.refresh());
    expect(named('Upload')!.querySelector('.tab__badge')).toBeNull();
  });

  it('that is the newer of the two counts there are: of the list of uploads, or of what the account says', async () => {
    const question = { course: 'MATH 20D', quarter: 'FA26', kind: 'syllabus', title: null, instructors: ['Dana Whitfield'], format: 'pdf', status: 'question' };
    const listed = (n: number) => { srv.instead['GET /api/gallery/uploads'] = () => json(200, { uploads: Array.from({ length: n }, (_, i) => ({ ...question, id: `q${i}` })) }); };
    srv.access.questions = 1;
    listed(2);
    await mountAs(SAM, '/gallery/uploads');
    expect(badge('Upload, 2 questions for you')).toBe('2');
    // Answered in another tab. The list cannot be had now.
    srv.instead['GET /api/gallery/uploads'] = () => json(502, null);
    await act(() => session.refresh());
    expect(badge('Upload, 1 question for you')).toBe('1');
    listed(3);
    await act(async () => go({ page: 'upload', course: null }));
    await act(async () => go({ page: 'home' }));
    await act(async () => go({ page: 'uploads' }));
    await settle();
    expect(badge('Upload, 3 questions for you')).toBe('3');
  });

  it('only the owner has Review, with how much waits', async () => {
    srv.access = { access: true, owner: true, questions: 0, waiting: 5 };
    await mountAs(SAM);
    expect(named('Review, 5 waiting')!.getAttribute('href')).toBe('/gallery/review');
    expect(badge('Review, 5 waiting')).toBe('5');
    srv.access.waiting = 0;
    await act(() => session.refresh());
    expect(named('Review')!.querySelector('.tab__badge')).toBeNull();
    srv.access = { access: true, owner: false, questions: 0 };
    await act(() => session.refresh());
    expect(text()).not.toContain('Review');
  });

  it.each([
    ['/gallery', '/gallery/upload'],
    ['/gallery/MATH-20D/FA26', '/gallery/upload?course=MATH-20D'],
    [`/gallery/f/${ID}`, '/gallery/upload?course=MATH-20D'],
    ['/gallery/upload?course=MATH-18', '/gallery/upload?course=MATH-18'],
    ['/gallery/uploads', '/gallery/upload'],
  ])('on %s, Upload leads to %s', async (path, href) => {
    await mountAs(SAM, path);
    expect(named('Upload')!.getAttribute('href')).toBe(href);
  });

  it('is gold except where one has come to do something, and says where one is', async () => {
    srv.access = { access: true, owner: true, questions: 0, waiting: 0 };
    await mountAs(SAM, '/gallery/MATH-20D/FA26');
    const state = () => ['Upload', 'Review'].map((l) => [named(l)!.classList.contains('btn--primary'), named(l)!.getAttribute('aria-current')]);
    expect(state()).toEqual([[true, null], [false, null]]);
    act(() => go({ page: 'upload', course: null }));
    expect(state()).toEqual([[false, 'page'], [false, null]]);
    act(() => go({ page: 'review', tab: 'files', id: null }));
    expect(state()).toEqual([[false, null], [false, 'page']]);
    act(() => go({ page: 'uploads' }));
    expect(state()).toEqual([[false, null], [false, null]]);
  });
});

describe('signing in', () => {
  it('opens over the page; Google comes back to the present address', async () => {
    await mountAs(null, '/gallery/math-20d/fa26');
    await click('Sign in');
    expect(dialogs()).toHaveLength(1);
    expect(dialogs()[0]!.querySelector('h2')!.textContent).toBe('Sign in to TritonPlan');
    expect(el('.authdlg--delayed')).toBeNull();
    expect(el<HTMLAnchorElement>('.auth__google')!.getAttribute('href'))
      .toBe(`/api/auth/google?returnTo=${encodeURIComponent('/gallery/MATH-20D/FA26')}`);
    act(() => { window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' })); });
    expect(dialogs()).toEqual([]);
  });

  it('with a password the page stays, and everything about the account follows', async () => {
    srv.prefs = { skin: 'winter' };
    srv.access.questions = 2;
    await mountAs(null, '/gallery/MATH-20D/FA26');
    expect(uploads).toBe('401');
    expect(courses).toBe('everybody');
    const heading = container.querySelector('h1');
    const listed = asked('/api/gallery/courses/MATH-20D');
    await signIn();
    expect(dialogs()).toEqual([]);
    expect(assign).not.toHaveBeenCalled();
    expect(reload).not.toHaveBeenCalled();
    expect(accountButton()!.textContent).toBe('S');
    expect(named('Upload, 2 questions for you')).toBeDefined();
    expect(skin).toMatchObject({ skin: 'winter', canEdit: true, seed: seedOf(SAM.email) });
    expect(uploads).toBe(SAM.email);
    // What one was looking at is still the same thing, and was not asked for again.
    expect(container.querySelector('h1')).toBe(heading);
    expect(asked('/api/gallery/courses/MATH-20D')).toBe(listed);
  });

  it('signed in, but the server does not say who: the page is loaded again', async () => {
    await mountAs(null, '/gallery/MATH-20D/FA26');
    srv.instead['GET /api/gallery/access'] = () => json(500, {});
    await signIn();
    expect(assign.mock.calls).toEqual([['/gallery/MATH-20D/FA26']]);
  });

  it("leaves the planner's own business for the planner", async () => {
    const payload: MigrationPayload = {
      kind: 'tritonplan-migration', version: 1, exportedAt: '2026-10-01T00:00:00.000Z',
      terms: null, plans: null, plan: null, pool: [], appt: null, received: null, hashPlan: null,
    };
    savePendingMigration(payload);
    const waiting = loadPendingMigration();
    await mountAs(null);
    await signIn();
    expect(accountButton()).not.toBeNull();
    expect(loadPendingMigration()).toEqual(waiting);
    expect(srv.calls.filter((c) => /state|sync/.test(c))).toEqual([]);
  });

  it('signed in from another tab meanwhile: the dialog has nothing left to ask', async () => {
    await mountAs(null);
    await click('Sign in');
    srv.who = SAM;
    await pageIs('visible');
    expect(dialogs()).toEqual([]);
    srv.who = null;
    await pageIs('visible');
    expect(named('Sign in')).toBeDefined();
    expect(dialogs()).toEqual([]);
  });
});

describe('the account menu', () => {
  const open = () => act(() => accountButton()!.click());

  it('has what is of use here, and then what every account has', async () => {
    await mountAs(SAM);
    open();
    expect(menuRows()).toEqual([
      '—', 'Your uploads', 'Appearance', '—', 'Report a bug', '—', 'Change password', 'Sign out', 'Delete account…',
    ]);
    expect(named('Your uploads')!.getAttribute('href')).toBe('/gallery/uploads');
    await click('Your uploads');
    expect(window.location.pathname).toBe('/gallery/uploads');
    expect(el('.acctmenu')).toBeNull();
  });

  it('has no uploads for whoever may not open files', async () => {
    srv.access.access = false;
    await mountAs(SAM);
    open();
    expect(menuRows()).toEqual(['—', 'Appearance', '—', 'Report a bug', '—', 'Change password', 'Sign out', 'Delete account…']);
  });

  it('a click that means a new tab is left to the browser', async () => {
    await mountAs(SAM);
    open();
    const e = new MouseEvent('click', { bubbles: true, cancelable: true, ctrlKey: true });
    let leftToTheBrowser = false;
    window.addEventListener('click', (ev) => { leftToTheBrowser = !ev.defaultPrevented; ev.preventDefault(); }, { once: true });
    act(() => { named('Your uploads')!.dispatchEvent(e); });
    expect(leftToTheBrowser).toBe(true);
    expect(window.location.pathname).toBe('/gallery');
  });

  it('Appearance is one of its dialogs: never two at once, and what is picked is saved', async () => {
    await mountAs(SAM);
    open();
    await click('Change password');
    open();
    await click('Appearance');
    expect(dialogs().map((d) => d.getAttribute('aria-label'))).toEqual(['Appearance']);
    menuPick(menuSelects(dialogs()[0])[0]!, 'winter');
    expect(skin!.skin).toBe('winter');
    open();
    await click('Delete account…');
    expect(dialogs().map((d) => d.getAttribute('aria-label'))).toEqual(['Delete account']);
    expect(dialogs()[0]!.textContent).toContain('Files you added to the gallery stay there');
    // Now, and not in the middle of a later test.
    await pageIs('hidden');
    expect(srv.calls.at(-1)).toBe('PUT /api/prefs');
  });

  it.each([
    ['/gallery', '/gallery'],
    ['/gallery/MATH-20D/FA26', '/gallery/MATH-20D/FA26'],
    [`/gallery/f/${ID}`, '/gallery'],
    ['/gallery/upload?course=MATH-20D', '/gallery'],
    ['/gallery/uploads', '/gallery'],
    ['/gallery/review/reports', '/gallery'],
  ])('signing out on %s leads to %s', async (path, to) => {
    await mountAs(SAM, path);
    open();
    await click('Sign out');
    expect(srv.calls.at(-1)).toBe('POST /api/auth/logout');
    expect(assign.mock.calls).toEqual([[to]]);
  });
});

it.each([
  ['signs out', async () => { await click('Sign out'); }],
  ['has deleted the account', async () => {
    await click('Delete account…');
    type('confirmEmail', SAM.email);
    await act(async () => el<HTMLButtonElement>('[role="dialog"] button[type="submit"]')!.click());
    await settle();
  }],
])('what one searched for and saw is gone once one %s', async (_, leaves) => {
  await mountAs(SAM);
  act(() => keepInTab({ search: 'cse 130', left: [['home', 300]] }));
  act(() => accountButton()!.click());
  await leaves();
  expect(assign).toHaveBeenCalledTimes(1);
  expect(inTab()).toEqual({ left: [], search: '' });
  expect(sessionStorage).toHaveLength(0);
});

describe('coming back to the tab', () => {
  it("signed out elsewhere: the name goes, and with it what was theirs; the page stays", async () => {
    srv.prefs = { skin: 'winter' };
    await mountAs(SAM, '/gallery/MATH-20D/FA26');
    expect(uploads).toBe(SAM.email);
    act(() => accountButton()!.click());
    const heading = container.querySelector('h1');
    localStorage.clear(); // as signing out does
    srv.who = null;
    await pageIs('visible');
    expect(accountButton()).toBeNull();
    expect(document.body.textContent).not.toContain(SAM.email);
    expect(session).toMatchObject({ me: null, access: false });
    expect(uploads).toBe('401');
    expect(skin!.canEdit).toBe(false);
    expect(container.querySelector('h1')).toBe(heading);
    expect(reload).not.toHaveBeenCalled();
    expect(readLocalPrefs()).toBeNull();
  });

  it('the same account: its details, its rights, its counts and its look are up to date', async () => {
    await mountAs(SAM);
    expect(uploads).toBe(SAM.email);
    const before = asked('/api/gallery/uploads');
    srv.who = { ...SAM, hasGoogle: true };
    srv.access = { access: true, owner: false, questions: 3 };
    srv.prefs = { skin: 'spring' };
    await pageIs('visible');
    act(() => accountButton()!.click());
    expect(menuRows()).toContain('Disconnect Google');
    expect(session.questions).toBe(3);
    expect(skin!.skin).toBe('spring');
    expect(asked('/api/gallery/uploads')).toBe(before);
  });

  it('may now open files, checked in another tab: what was refused is asked for again', async () => {
    srv.access.access = false;
    srv.instead['GET /api/gallery/uploads'] = () => json(403, { error: 'ucsd_only' });
    await mountAs(SAM);
    expect(uploads).toBe('403');
    srv.instead = {};
    srv.access.access = true;
    await pageIs('visible');
    expect(session.access).toBe(true);
    expect(uploads).toBe(SAM.email);
  });

  describe('or to its window, which was in sight all the time', () => {
    const windowIs = async (what: 'blur' | 'focus') => {
      await act(async () => { window.dispatchEvent(new Event(what)); });
      await settle();
    };

    it('somebody else has signed in in the one beside it: the page is loaded again', async () => {
      await mountAs(SAM);
      await windowIs('blur');
      srv.who = ANA;
      expect(reload).not.toHaveBeenCalled();
      await windowIs('focus');
      expect(reload).toHaveBeenCalledTimes(1);
    });

    it('with the tab it is one look at the account, not two', async () => {
      await mountAs(SAM);
      const before = asked('/api/me');
      const sight = vi.spyOn(document, 'visibilityState', 'get');
      // As browsers do it: the window goes first, and comes last.
      await windowIs('blur');
      sight.mockReturnValue('hidden');
      await act(async () => { document.dispatchEvent(new Event('visibilitychange')); });
      sight.mockReturnValue('visible');
      await act(async () => { document.dispatchEvent(new Event('visibilitychange')); });
      await settle();
      await windowIs('focus');
      expect(asked('/api/me')).toBe(before + 1);
      // Or the other way round.
      sight.mockReturnValue('hidden');
      await act(async () => { document.dispatchEvent(new Event('visibilitychange')); });
      await windowIs('blur');
      sight.mockReturnValue('visible');
      await act(async () => { document.dispatchEvent(new Event('visibilitychange')); });
      await windowIs('focus');
      expect(asked('/api/me')).toBe(before + 2);
    });
  });

  it('a look changed here while the answer is on its way is newer than the answer', async () => {
    srv.prefs = { skin: 'winter' };
    await mountAs(SAM);
    let answer!: () => void;
    srv.instead['GET /api/prefs'] = () => new Promise((r) => { answer = () => r(json(200, { skin: 'winter' })); });
    await pageIs('visible');
    act(() => skin!.setPrefs({ skin: 'spring' }));
    await pageIs('hidden'); // saved
    await act(async () => answer());
    await settle();
    expect(skin!.skin).toBe('spring');
  });

  it('so is one whose save was still out when the question was asked', async () => {
    srv.prefs = { skin: 'winter' };
    await mountAs(SAM);
    let saved!: () => void;
    let answer!: () => void;
    srv.instead['PUT /api/prefs'] = () => new Promise((r) => { saved = () => r(json(200, { ok: true })); });
    srv.instead['GET /api/prefs'] = () => new Promise((r) => { answer = () => r(json(200, { skin: 'winter' })); });
    act(() => skin!.setPrefs({ skin: 'spring' }));
    await pageIs('hidden');
    await pageIs('visible');
    await act(async () => saved());
    await settle();
    await act(async () => answer());
    await settle();
    expect(skin!.skin).toBe('spring');
    expect(readLocalPrefs()).toEqual({ skin: 'spring' });
  });

  it('answers on screen that have grown old are asked for again, each once; new ones are not', async () => {
    await mountAs(SAM);
    const askedNow = () => [asked('/api/gallery/uploads'), asked('/api/gallery/courses/MATH-20D')];
    expect(askedNow()).toEqual([1, 1]);
    await pageIs('visible');
    expect(askedNow()).toEqual([1, 1]);
    aMinuteLater();
    await pageIs('hidden');
    expect(askedNow()).toEqual([1, 1]);
    srv.instead['GET /api/gallery/uploads'] = () => json(200, { of: 'a later list' });
    await pageIs('visible');
    expect(askedNow()).toEqual([2, 2]);
    expect(uploads).toBe('a later list');
    await pageIs('visible');
    expect(askedNow()).toEqual([2, 2]);
  });

  it('old answers stay as they are while the server cannot say who this is', async () => {
    await mountAs(SAM);
    aMinuteLater();
    srv.down = true;
    await pageIs('visible');
    expect(asked('/api/gallery/uploads')).toBe(1);
    srv.down = false;
    await pageIs('visible');
    expect(asked('/api/gallery/uploads')).toBe(2);
  });

  it('a server that does not answer changes nothing', async () => {
    srv.access.questions = 2;
    await mountAs(SAM, '/gallery/MATH-20D/FA26');
    srv.down = true;
    await pageIs('visible');
    expect(accountButton()).not.toBeNull();
    expect(session.questions).toBe(2);
  });

  it('the gallery has been closed meanwhile: to the planner', async () => {
    await mountAs(SAM);
    srv.gallery = false;
    await pageIs('visible');
    expect(assign.mock.calls).toEqual([['/']]);
    expect(closed).toEqual([]);
  });
});

describe('another account', () => {
  /** What Sam has left open is gone from the screen, and with it from the page: it is loaded again, at the same address. */
  const loadedAgain = () => {
    expect(container.querySelector('.topbar')).toBeNull();
    expect(document.body.textContent).toBe('');
    expect(reload).toHaveBeenCalledTimes(1);
    expect(assign).not.toHaveBeenCalled();
    // Nor does the page that is loaded then find what this one kept for itself.
    expect(inTab()).toEqual({ left: [], search: '' });
    expect(sessionStorage).toHaveLength(0);
  };
  async function samLeavesADraft() {
    await mountAs(SAM, '/gallery/MATH-20D/FA26');
    act(() => setDraft("sam's draft"));
    act(() => keepInTab({ search: 'cse 130' }));
    expect(draft).toBe("sam's draft");
  }

  it('straight after the first', async () => {
    await samLeavesADraft();
    srv.who = ANA;
    await pageIs('visible');
    loadedAgain();
  });

  it.each<[string, () => Promise<void>]>([
    ['in another tab', async () => { srv.who = ANA; await pageIs('visible'); }],
    ['in the dialog', () => signIn(ANA)],
    ['in another tab, found out by a refused request', async () => { srv.who = ANA; await act(() => session.expired()); }],
  ])("after the first one's session has ended, %s", async (_, anaSignsIn) => {
    await samLeavesADraft();
    srv.who = null;
    await act(() => session.expired());
    await pageIs('visible');
    expect(session.me).toBeNull();
    expect(reload).not.toHaveBeenCalled();
    await anaSignsIn();
    await settle();
    loadedAgain();
  });

  it.each<[string, () => Response | Promise<Response>]>([
    ['429', () => json(429, { error: 'rate_limited', retryAfter: 60 })],
    ['502', () => json(502, '')],
    ['no answer', () => { throw new TypeError('x'); }],
    ['still waiting for one', () => new Promise(() => {})],
  ])('is noticed also when what they may do cannot be read: %s', async (_, access) => {
    await samLeavesADraft();
    srv.who = ANA;
    srv.instead['GET /api/gallery/access'] = access;
    await pageIs('visible');
    loadedAgain();
  });

  it.each<[string, () => Promise<void>]>([
    ['in another tab', async () => { srv.who = SAM; await pageIs('visible'); }],
    ['in the dialog', () => signIn(SAM)],
  ])('the same person once more, %s, finds the page as they left it', async (_, samSignsIn) => {
    await samLeavesADraft();
    const heading = container.querySelector('h1');
    srv.who = null;
    await act(() => session.expired());
    await samSignsIn();
    expect(session.me).toEqual(SAM);
    expect(uploads).toBe(SAM.email);
    expect(draft).toBe("sam's draft");
    expect(container.querySelector('h1')).toBe(heading);
    expect(reload).not.toHaveBeenCalled();
    expect(assign).not.toHaveBeenCalled();
  });

  it('what a guest has begun is still there once they have signed in', async () => {
    await mountAs(null);
    act(() => setDraft('begun'));
    await signIn(ANA);
    expect(session.me).toEqual(ANA);
    expect(draft).toBe('begun');
    expect(reload).not.toHaveBeenCalled();
  });
});

describe('the session', () => {
  it('refresh asks for the counts and nothing else; a failure keeps the old ones', async () => {
    await mountAs(SAM);
    srv.calls = [];
    srv.access.questions = 4;
    await act(() => session.refresh());
    expect(srv.calls).toEqual(['GET /api/gallery/access']);
    expect(session.questions).toBe(4);
    srv.instead['GET /api/gallery/access'] = () => json(500, {});
    await act(() => session.refresh());
    expect(session.questions).toBe(4);
    expect(accountButton()).not.toBeNull();
  });

  it('refresh finds the session over, or the gallery closed', async () => {
    await mountAs(SAM);
    srv.who = null;
    await act(() => session.refresh());
    expect(session.me).toBeNull();
    srv.who = SAM;
    await act(() => session.expired());
    srv.gallery = false;
    await act(() => session.refresh());
    expect(assign.mock.calls).toEqual([['/']]);
  });

  it('signed out there is nothing to refresh', async () => {
    await mountAs(null);
    srv.calls = [];
    await act(() => session.refresh());
    expect(srv.calls).toEqual([]);
  });

  it('expired asks who this is and what they may do; four pages refused at once ask twice at most', async () => {
    await mountAs(SAM);
    srv.who = null;
    srv.calls = [];
    await act(async () => { await Promise.all([1, 2, 3, 4].map(() => session.expired())); });
    expect(srv.calls.filter((c) => c !== 'GET /api/gallery/uploads').sort()).toEqual(['GET /api/gallery/access', 'GET /api/me']);
    expect(session.me).toBeNull();
    expect(accountButton()).toBeNull();
  });

  it('an account that comes back that way has its look', async () => {
    await mountAs(null);
    srv.who = SAM;
    srv.prefs = { skin: 'spring' };
    await act(() => session.expired());
    expect(session.me).toEqual(SAM);
    expect(skin).toMatchObject({ skin: 'spring', canEdit: true });
  });

  it('one answer at a time: a slow one never lands on top of a newer one', async () => {
    await mountAs(SAM);
    let first!: () => void;
    srv.instead['GET /api/gallery/access'] = () => {
      srv.instead = {};
      return new Promise((r) => { first = () => r(json(200, { access: true, owner: false, questions: 1 })); });
    };
    srv.access.questions = 7;
    let both!: Promise<unknown>;
    act(() => { both = Promise.all([session.refresh(), session.refresh()]); });
    await settle();
    await act(async () => { first(); await both; });
    expect(session.questions).toBe(7);
  });

  it('say shows a line for 2.6 s, with a tick if it is told to; the same line again starts over', async () => {
    await mountAs(null);
    vi.useFakeTimers();
    act(() => session.say('Report sent', true));
    expect(el('.toast')!.textContent).toBe(' Report sent');
    expect(el('.toast__check')).not.toBeNull();
    act(() => { vi.advanceTimersByTime(2_000); });
    act(() => session.say('Report sent'));
    expect(el('.toast__check')).toBeNull();
    act(() => { vi.advanceTimersByTime(2_000); });
    expect(el('.toast')).not.toBeNull();
    act(() => { vi.advanceTimersByTime(600); });
    expect(el('.toast')).toBeNull();
  });

  it('what it says is read out: by a box that was there before the words, and by that one alone', async () => {
    await mountAs(null);
    const heard = () => [...document.body.querySelectorAll('[role="status"]')].filter((box) => !box.closest('[aria-hidden="true"]'));
    const box = el('.gal-said')!;
    expect([heard().includes(box), box.textContent]).toEqual([true, '']);
    act(() => session.say('Report closed.', true));
    expect(heard().filter((b) => b.textContent!.includes('Report closed.'))).toEqual([box]);
    const [line] = box.children;
    act(() => session.say('Report closed.', true));
    expect([box.textContent, box.children[0] === line]).toEqual(['Report closed.', false]); // the same words once more are new ones
  });
});

describe('the scenery', () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date(2027, 11, 25));
  });
  const scene = () => el('.gal-body > .gal-scene');
  /** The skins of the whole scenes at the bottom of the window, and the skin of the strip in the page. */
  const seen = () => [
    [...document.body.querySelectorAll<HTMLElement>('.gal-scene .skinlayer')].map((l) => l.dataset.skin),
    el('.gal-intro .skinlayer')?.dataset.skin,
  ];

  it.each([
    // the address | on a desktop | on a phone
    ['/gallery', [['christmas'], undefined], [[], 'christmas']],
    ['/gallery/upload', [['christmas'], undefined], [['christmas'], undefined]],
    ['/gallery/uploads', [['christmas'], undefined], [[], undefined]],
    ['/gallery/MATH-20D/SP26', [['spring'], undefined], [['spring'], undefined]],
    [`/gallery/f/${ID}`, [['winter'], undefined], [[], undefined]],
    ['/gallery/review', [[], undefined], [[], undefined]],
  ])('%s', async (path, desktop, phone) => {
    srv.access = { access: true, owner: true, questions: 0, waiting: 0 };
    await mountAs(SAM, path);
    expect(seen()).toEqual(desktop);
    act(() => root.unmount());
    root = createRoot(container);
    onAPhone();
    await mountAs(SAM, path);
    expect(seen()).toEqual(phone);
    expect(container.querySelector('.skinlayer:not([data-still])')).toBeNull();
  });

  it('a file has the season of its quarter once it has said which that is', async () => {
    let come!: () => void;
    srv.instead[`GET /api/gallery/files/${ID}`] = () => new Promise((r) => { come = () => r(json(200, FILE)); });
    await mountAs(SAM, `/gallery/f/${ID}`);
    expect(seen()[0]).toEqual([]);
    await act(async () => come());
    await settle();
    expect(seen()[0]).toEqual(['winter']);
    const next = ID.replace('0b', '1b');
    srv.instead[`GET /api/gallery/files/${next}`] = () => new Promise(() => {});
    await act(async () => go({ page: 'file', id: next }));
    await settle();
    expect(seen()[0]).toEqual(['winter']);
  });

  it('stays while the pages change, and is left alone by everything else', async () => {
    await mountAs(SAM);
    const [node, layer] = [scene(), el('.gal-scene .skinlayer')];
    const changes: MutationRecord[] = [];
    const watcher = new MutationObserver((records) => changes.push(...records));
    watcher.observe(node!, { childList: true, subtree: true, attributes: true });
    await act(async () => go({ page: 'uploads' }));
    await act(async () => go({ page: 'upload', course: null }));
    act(() => setDraft('half a sentence'));
    act(() => session.say('Uploaded.'));
    await click('Account');
    await click('Appearance');
    expect([scene(), el('.gal-scene .skinlayer')]).toEqual([node, layer]);
    expect(changes).toEqual([]);
    watcher.disconnect();
  });

  it('Appearance is about what one sees there: the quarter’s season, or today’s skin', async () => {
    const preview = () => el('.skinpreview .skinlayer')?.dataset.skin;
    const note = () => el('.skindlg .field__note')?.textContent;
    await mountAs(SAM, '/gallery/MATH-20D/SP26');
    await click('Account');
    await click('Appearance');
    expect([preview(), note()]).toEqual(['spring', undefined]);
    expect(el('.skindlg .mappop__meta')!.textContent).toBe(
      "A light seasonal backdrop. Automatic follows the seasons and switches for holidays; on a course's page it follows the quarter you're looking at.",
    );
    expect(el('.skindlg input[type="range"], .skindlg .block')).toBeNull();
    await act(async () => go({ page: 'home' }));
    expect([preview(), note()]).toEqual(['christmas', 'Now showing: Christmas']);
  });
});

describe('the pages', () => {
  it.each([
    ['/gallery', 'See a course before you pick it', 'Syllabus Gallery · TritonPlan'],
    ['/gallery/MATH-20D/FA26', 'MATH 20D 2026 Fall', 'MATH 20D 2026 Fall · Syllabus Gallery'],
    ['/gallery/upload', 'Upload a syllabus or slides', 'Upload · Syllabus Gallery'],
    ['/gallery/uploads', 'Your uploads', 'Your uploads · Syllabus Gallery'],
    ['/gallery/review', 'Nothing is waiting.', 'Review · Syllabus Gallery'],
  ])('%s has a heading and a name in the tab', async (path, heading, title) => {
    srv.access.owner = true;
    await mountAs(SAM, path);
    expect([...container.querySelectorAll('h1')].map((h) => h.textContent)).toEqual([heading]);
    expect(document.title).toBe(title);
    expect(document.activeElement).toBe(document.body);
  });

  it('going to another moves the focus to its heading', async () => {
    await mountAs(SAM);
    named('Upload')!.focus();
    await click('Upload');
    expect(document.activeElement).toBe(container.querySelector('h1'));
    expect(document.activeElement!.textContent).toBe('Upload a syllabus or slides');
  });
});

describe('the list of courses', () => {
  const rail = () => el('.gal-rail')!;
  const rows = () => [...rail().querySelectorAll('.gal-row')].map((a) => a.textContent);
  const search = (value: string) => act(() => {
    const input = el<HTMLInputElement>('input[type="search"]')!;
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!.call(input, value);
    input.dispatchEvent(new Event('input', { bubbles: true }));
  });

  it('stands beside the front page and a course, is one and the same there, and waits behind the files of an open one', async () => {
    await mountAs(SAM);
    const node = rail();
    expect([node.getAttribute('role'), node.getAttribute('aria-label')]).toEqual(['navigation', 'Courses']);
    expect(node.nextElementSibling!.className).toBe('gal-scene');
    search('math');
    await click('MATH 20D');
    expect(window.location.pathname).toBe('/gallery/MATH-20D/FA26');
    expect([...node.querySelectorAll('[aria-current]')].map((a) => a.textContent)).toEqual(['MATH 20D']);
    await act(async () => go({ page: 'file', id: ID }));
    await settle();
    expect([...container.querySelectorAll('.gal-rail:not(.rail--hidden)')].map((r) => r.getAttribute('aria-label'))).toEqual(['Files of MATH 20D']);
    expect(node.isConnected).toBe(true);
    expect(node.querySelector('[aria-current]')).toBeNull();
    await act(async () => go({ page: 'home' }));
    expect([rail(), node.classList.contains('rail--hidden')]).toEqual([node, false]);
    expect(rows()).toEqual(['MATH 20C', 'MATH 20D']);
    expect(asked('/api/gallery/courses')).toBe(1);
  });

  it('is asked for again on going to another page once it is a minute old, and not before', async () => {
    await mountAs(SAM);
    await click('MATH 20D');
    expect(asked('/api/gallery/courses')).toBe(1);
    aMinuteLater();
    await settle();
    expect(asked('/api/gallery/courses')).toBe(1);
    srv.courses = [...srv.courses, summary('CSE 130')];
    await click('CSE 12');
    expect(asked('/api/gallery/courses')).toBe(2);
    expect(rows()).toContain('CSE 130');
    await click('CHEM 6A');
    expect(asked('/api/gallery/courses')).toBe(2);
  });

  it.each(['/gallery/upload', '/gallery/uploads', '/gallery/review'])('is not at %s, nor asked for there', async (path) => {
    srv.access.owner = true;
    await mountAs(SAM, path);
    expect(el('[aria-label="Courses"]')).toBeNull();
    expect(asked('/api/gallery/courses')).toBe(0);
  });

  it('is the first page of a phone, and waits out of sight behind the others', async () => {
    onAPhone();
    await mountAs(SAM);
    const node = rail();
    expect(node.getAttribute('role')).toBe('main');
    expect(container.querySelectorAll('main, [role="main"]')).toHaveLength(1);
    expect([...container.querySelectorAll('h1')].map((h) => h.textContent)).toEqual(['Syllabus Gallery']);
    expect(document.title).toBe('Syllabus Gallery · TritonPlan');
    await click('MATH 20D');
    expect(rail()).toBe(node);
    expect(node.classList).toContain('rail--hidden');
    expect(node.querySelector('h1, .gal-strip')).toBeNull();
    await click('Account');
    await click('Appearance'); // and what is over the page does not move it
    await act(async () => go({ page: 'file', id: ID }));
    await settle();
    expect([rail(), rail().classList.contains('rail--hidden')]).toEqual([node, true]);
    await act(async () => go({ page: 'home' }));
    expect(rail()).toBe(node);
    expect(node.classList).not.toContain('rail--hidden');
  });

  describe('on a phone Back finds it', () => {
    const style = document.createElement('style');
    style.textContent = '.gal-rail, .gal-main { overflow-y: auto }';
    beforeEach(() => {
      document.head.append(style);
      onAPhone();
      srv.courses = [...srv.courses, ...Array.from({ length: 40 }, (_, i) => summary(`PHYS ${i + 1}`))];
    });
    afterEach(() => style.remove());

    it('where it was, and folded as it was', async () => {
      await mountAs(null);
      await click('CHEM');
      await click('MATH');
      rail().scrollTop = 400;
      await click('MATH 20D');
      rail().scrollTop = 0; // out of sight a browser may forget it
      await back();
      expect(rail().scrollTop).toBe(400);
      expect(rows()).toEqual(['CHEM 6A', 'MATH 20C', 'MATH 20D']);
      expect(document.activeElement).toBe(el('h1'));
      await click('MATH 20C');
      await click('All courses');
      expect(rail().scrollTop).toBe(400);
    });

    it('so also after the course was loaded again in between, and once the list is there', async () => {
      await mountAs(null);
      await click('MATH');
      search('math');
      rail().scrollTop = 400;
      await click('MATH 20D');

      act(() => root.unmount());
      root = createRoot(container);
      resetAnswersForTests();
      resetTabForTests();
      vi.spyOn(performance, 'getEntriesByType').mockReturnValue([{ type: 'reload' } as unknown as PerformanceEntry]);
      let arrive!: () => void;
      srv.instead['GET /api/gallery/courses'] = () => new Promise((r) => { arrive = () => r(json(200, { courses: srv.courses })); });
      await mount('/gallery/MATH-20D/FA26');
      await back();
      expect([el('h1')!.textContent, rail().scrollTop]).toEqual(['Syllabus Gallery', 0]);
      await act(async () => arrive());
      await settle();
      expect(rail().scrollTop).toBe(400);
      expect(el<HTMLInputElement>('input[type="search"]')!.value).toBe('math');
      search('');
      expect(rows()).toEqual(['MATH 20C', 'MATH 20D']);
    });
  });

  it('cannot be had: says why, and asks again when told to; the page beside it says what it can', async () => {
    srv.instead['GET /api/gallery/courses'] = () => json(429, { error: 'rate_limited', retryAfter: 120 });
    await mountAs(null);
    expect(rail().textContent).toBe('Too many requests from this network. Try again in 2 minutes.Try again');
    expect(rail().querySelector('[role="alert"]')).not.toBeNull();
    const card = el('.gal-hello')!;
    expect(card.textContent).toContain('See a course before you pick it');
    let arrive!: () => void;
    srv.instead['GET /api/gallery/courses'] = () => new Promise((r) => { arrive = () => r(json(200, { courses: srv.courses })); });
    await click('Try again');
    expect(rail().textContent).toBe('');
    expect(el('.gal-hello')).toBe(card); // which has nothing to do with it
    await act(async () => arrive());
    await settle();
    expect(rows()).toHaveLength(4);
    expect(rail().querySelector('[role="alert"]')).toBeNull();
  });

  it('what is there stays when it cannot be had again', async () => {
    await mountAs(null);
    search('math');
    aMinuteLater();
    srv.instead['GET /api/gallery/courses'] = () => { throw new TypeError('Failed to fetch'); };
    await pageIs('visible');
    expect(asked('/api/gallery/courses')).toBe(2);
    expect(rail().querySelector('.rail__scroll')!.textContent).toBe('MATHMATH 20CMATH 20D');
  });

  it('on its way: nothing is said that may turn out otherwise', async () => {
    srv.instead['GET /api/gallery/courses'] = srv.instead['GET /api/gallery/courses/CSE-130'] = () => new Promise(() => {});
    for (const path of ['/gallery', '/gallery/CSE-130']) {
      await mountAs(null, path);
      expect([rail().textContent, el('.gal-main')!.textContent]).toEqual(['', '']);
    }
  });
});

describe('the front page', () => {
  const FREE = 'Anyone can look through the list. Opening a file takes a UCSD account.';

  it('says what this is, and what a file takes only to those who may not open one', async () => {
    await mountAs(null);
    expect(el('.gal-hello')!.textContent).toBe(
      `See a course before you pick itSyllabi and lecture slides from past quarters, shared by students. See how a course is graded and what its lectures look like, then decide.${FREE}`,
    );
    await signIn();
    expect(session.access).toBe(true);
    expect(text()).not.toContain(FREE);
    srv.access.access = false;
    await act(() => session.refresh());
    expect(text()).toContain(FREE);
  });

  it('on the first day asks for the first file', async () => {
    srv.courses = [];
    await mountAs(null);
    expect(el('.gal-rail')!.textContent).toBe('No courses yet.');
    expect(el('.gal-hello')!.textContent).toBe(
      "See a course before you pick itSoon this page will show syllabi and lecture slides from past quarters. It's brand new, so the first one could be yours. Upload a syllabus or slides",
    );
    expect(el('.gal-hello a')!.getAttribute('href')).toBe('/gallery/upload');
  });

  it('so does a phone, where the list is the whole page', async () => {
    srv.courses = [];
    onAPhone();
    await mountAs(null);
    expect(el('.gal-hello')).toBeNull();
    expect(el('.gal-rail .rail__scroll')!.textContent).toBe(
      "No courses yetSoon this page will show syllabi and lecture slides from past quarters. It's brand new, so the first one could be yours. Upload a syllabus or slides",
    );
  });
});

describe('the address of a course without files', () => {
  it('says so, and leads to the upload for it', async () => {
    await mountAs(SAM);
    await act(async () => go({ page: 'course', course: 'CSE 130', quarter: null }));
    expect(el('.gal-main')!.textContent).toBe("Nothing for CSE 130 yetIf you've taken it, its syllabus would help the next person. Upload for CSE 130");
    expect(document.activeElement).toBe(el('.gal-main h1'));
    expect(document.title).toBe('CSE 130 · Syllabus Gallery');
    expect(el('.gal-scene .skinlayer')).not.toBeNull();
    await click('Upload for CSE 130');
    expect(window.location.pathname + window.location.search).toBe('/gallery/upload?course=CSE-130');
  });

  it('is no quarter’s, even if it names one: neither in the tab nor in the scenery', async () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date(2027, 11, 25));
    const skins = () => [...document.body.querySelectorAll<HTMLElement>('.gal-scene .skinlayer')].map((l) => l.dataset.skin);
    await mountAs(SAM, '/gallery/CSE-130/SP26');
    expect(el('.gal-main h1')!.textContent).toBe('Nothing for CSE 130 yet');
    expect(document.title).toBe('CSE 130 · Syllabus Gallery');
    expect(skins().at(-1)).toBe('christmas');
    await act(async () => go({ page: 'course', course: 'MATH 20D', quarter: 'SP26' }));
    await settle();
    expect(skins().at(-1)).toBe('spring');
  });

  it('on a phone there is a way to the list', async () => {
    onAPhone();
    await mountAs(null, '/gallery/cse-130');
    expect(el('.gal-main')!.textContent).toContain('Nothing for CSE 130 yet');
    await click('All courses');
    expect(window.location.pathname).toBe('/gallery');
  });
});
