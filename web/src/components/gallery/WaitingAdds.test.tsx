import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import {
  BRIDGE_SOURCE, DEFERRED_ADDS_KEY, installBridgeHub, PENDING_ADDS_KEY, resetBridgeHubForTests, subscribeBridge,
} from '../../lib/bridge';
import type { Account } from '../../lib/cloud/api';
import { makeCourse } from '../../lib/fixtures';
import { resetAnswersForTests } from '../../lib/gallery/answers';
import { resetSuggestionsForTests } from '../../lib/gallery/suggest';
import { resetTabForTests } from '../../lib/gallery/tab';
import { nav } from '../../lib/nav';
import { chosen, click, field, file, json, named, openGallery, Put, SAM, settle, startServer, type } from '../../test/gallery-uploads';
import type { createDesk } from './session';

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let desk: ReturnType<typeof createDesk>;
vi.mock('./session', async (importOriginal) => {
  const mod = await importOriginal<typeof import('./session')>();
  return { ...mod, createDesk: () => (desk = mod.createDesk()) };
});

const add = (code: string, term = '2026|2') => ({
  source: BRIDGE_SOURCE, type: 'plan-add', version: 1, payload: { course: makeCourse(`${code}|${term}`, code), selectedOptionId: 'o' },
});
/** As the extension posts what somebody has added at TSS. */
const post = (...adds: object[]) => act(async () => {
  for (const data of adds) window.dispatchEvent(new MessageEvent('message', { data, source: window, origin: window.location.origin }));
});
const idsIn = (raw: string | null) => (JSON.parse(raw ?? '[]') as ReturnType<typeof add>[]).map((m) => m.payload.course.courseCode);
/** What waits for the next planner that opens in this browser. */
const parked = () => idsIn(localStorage.getItem(DEFERRED_ADDS_KEY));
/** What the planner of this page is given. */
function taken(): string[] {
  const codes: string[] = [];
  subscribeBridge(['plan-add'], (m) => codes.push((m as ReturnType<typeof add>).payload.course.courseCode))();
  return codes;
}
/** A page is loaded there. */
function load(path = '/gallery') {
  resetBridgeHubForTests();
  window.history.replaceState(null, '', path);
  installBridgeHub();
}

let srv: ReturnType<typeof startServer>;
let container: HTMLDivElement;
let root: Root;
/** Where the page has led, and what was stored by then. */
let left: [string, string[]][];
let closed: Account[];

beforeEach(() => {
  Element.prototype.scrollIntoView = vi.fn(); // not in jsdom
  localStorage.clear();
  sessionStorage.clear();
  srv = startServer();
  left = [];
  closed = [];
  vi.spyOn(nav, 'assign').mockImplementation((url) => { left.push([url, parked()]); });
  vi.spyOn(nav, 'reload').mockImplementation(() => {});
  load();
  mount();
});
afterEach(() => {
  leave();
  resetBridgeHubForTests();
  resetSuggestionsForTests();
  resetTabForTests();
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  localStorage.clear();
  sessionStorage.clear();
  window.history.replaceState(null, '', '/');
});
function mount() {
  container = document.createElement('div');
  document.body.appendChild(container);
  root = createRoot(container);
}
function leave() {
  act(() => {
    desk?.queue.close();
    root.unmount();
  });
  container.remove();
  resetAnswersForTests();
}

const open = (path = '/gallery') => openGallery(root, path, (account) => closed.push(account));
const strip = () => container.querySelector('.received');
const says = () => strip()?.querySelector('.received__text')?.textContent;
const link = () => named('Open planner') as HTMLAnchorElement;
/** Whether the browser would ask before it leaves the page. */
function holdsUp(): boolean {
  const e = new Event('beforeunload', { cancelable: true });
  window.dispatchEvent(e);
  return e.defaultPrevented;
}
async function uploading() {
  await open('/gallery/upload');
  await type(field('Course'), 'MATH 20D');
  await type(field('Instructor'), 'Dana Whitfield');
  await act(async () => container.querySelector<HTMLButtonElement>('.msel')!.click());
  await act(async () => document.body.querySelector<HTMLButtonElement>('.gal-quarters .gal-years__cell')!.click());
  await chosen(file('syllabus.pdf'));
  await click('Upload the syllabus');
  expect(Put.all).toHaveLength(1);
  expect(desk.queue.busy()).toBe(true);
}
const noStorage = () => vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => { throw new Error('blocked'); });

describe('a course added at TSS while the gallery is open', () => {
  it('is stored, and then the page leads to the planner, which has it once', async () => {
    await open('/gallery/MATH-20D/FA26');
    await post(add('MATH-20D'));
    expect(left).toEqual([['/', ['MATH-20D']]]);
    expect(holdsUp()).toBe(false);
    expect(strip()).toBeNull();
    load('/');
    expect(taken()).toEqual(['MATH-20D']);
    load('/');
    expect(taken()).toEqual([]);
  });

  it('several at once lead away once, and one that comes when the page still stands later does again', async () => {
    await open();
    vi.useFakeTimers({ toFake: ['setTimeout'] });
    await post(add('MATH-20D'), add('CSE-12'));
    expect(left).toEqual([['/', ['MATH-20D']]]);
    expect(parked()).toEqual(['MATH-20D', 'CSE-12']);
    vi.advanceTimersByTime(5000);
    await post(add('CHEM-6A'));
    expect(left).toHaveLength(2);
  });

  it('so does one that came before the gallery was there', async () => {
    await post(add('MATH-20D'));
    await open();
    expect(left).toEqual([['/', ['MATH-20D']]]);
  });

  it.each<[string, () => void]>([
    ['it is not known yet who this is', () => { srv.instead['GET /api/me'] = () => new Promise(() => {}); }],
    ['the gallery cannot be reached', () => { srv.instead['GET /access'] = () => json(502, {}); }],
    ['nobody is signed in', () => { srv.who = null; }],
  ])('and one that comes while %s', async (_, but) => {
    but();
    await open();
    await post(add('MATH-20D'));
    expect(left).toEqual([['/', ['MATH-20D']]]);
  });

  it.each([[null], [SAM]])('one that an earlier page left waits on, and carries nobody away (%o)', async (who) => {
    sessionStorage.setItem(PENDING_ADDS_KEY, JSON.stringify([add('CSE-12')])); // Back from a planner that was signed out
    localStorage.setItem(DEFERRED_ADDS_KEY, JSON.stringify([add('MATH-20D')]));
    load();
    srv.who = who;
    await open();
    leave();
    load(); // back from signing in
    srv.who = SAM;
    mount();
    await open();
    expect(left).toEqual([]);
    expect(strip()).toBeNull();
    expect(parked().sort()).toEqual(['CSE-12', 'MATH-20D']);
    load('/');
    expect(taken().sort()).toEqual(['CSE-12', 'MATH-20D']);
  });
});

describe('while something would be interrupted', () => {
  it('a file on its way up: a line says where the course is, and nothing leads away, not even later', async () => {
    await uploading();
    const status = container.querySelector('.topbar + [role="status"]')!;
    expect(status.textContent).toBe('');
    await post(add('MATH-20D'));
    expect(parked()).toEqual(['MATH-20D']);
    expect(status.contains(strip())).toBe(true);
    expect(says()).toBe('MATH 20D is waiting in your planner.');
    expect([link().getAttribute('href'), link().target]).toEqual(['/', '_blank']);
    expect(holdsUp()).toBe(true);
    await post(add('MATH-20D')); // another section of it
    expect(says()).toBe('MATH 20D is waiting in your planner.');
    await post(add('CSE-12'));
    expect(says()).toBe('2 courses are waiting in your planner.');
    expect(Put.all[0]!.aborted).toBe(false);

    await Put.all[0]!.answer(200);
    expect(desk.queue.busy()).toBe(false);
    expect(says()).toBe('2 courses are waiting in your planner.');
    expect(left).toEqual([]);
    await act(async () => link().click());
    expect(strip()).toBeNull();
    expect(document.activeElement).toBe(container.querySelector('h1'));
    expect(left).toEqual([]);
  });

  it.each([['CSE-008A', 'CSE 8A'], ['MATH-20D', 'MATH 20D'], ['CAT-DOC-1', 'CAT-DOC-1']])('%s is written as the gallery writes it: %s', async (code, written) => {
    await uploading();
    await post(add(code));
    expect(says()).toBe(`${written} is waiting in your planner.`);
  });

  it('once its link was pressed, the line is about what came after', async () => {
    await uploading();
    await post(add('MATH-20D'));
    await act(async () => link().dispatchEvent(new MouseEvent('auxclick', { bubbles: true, button: 2 }))); // the browser's menu
    expect(says()).toBeDefined();
    await act(async () => link().dispatchEvent(new MouseEvent('auxclick', { bubbles: true, button: 1 })));
    expect(strip()).toBeNull();
    await post(add('CSE-12'));
    expect(says()).toBe('CSE 12 is waiting in your planner.');
  });

  it('a click at TSS after that is a new one, and leads to all of them', async () => {
    await uploading();
    await post(add('MATH-20D'));
    await Put.all[0]!.answer(200);
    await post(add('CSE-12'));
    expect(left).toEqual([['/', ['MATH-20D', 'CSE-12']]]);
  });

  it('a form that is begun stays as it is', async () => {
    await open('/gallery/upload');
    await type(field('Course'), 'CSE 1');
    await post(add('MATH-20D'));
    expect(left).toEqual([]);
    expect(says()).toBe('MATH 20D is waiting in your planner.');
    expect(field('Course').value).toBe('CSE 1');
    expect(document.activeElement).toBe(field('Course'));
  });

  it('one that only has its course from the address is not begun', async () => {
    await open('/gallery/upload?course=CSE-12');
    expect(field('Course').value).toBe('CSE 12');
    await post(add('MATH-20D'));
    expect(left).toHaveLength(1);
  });

  it('nor does it take anybody out of a dialog', async () => {
    srv.who = null;
    await open();
    await click('Sign in');
    const email = () => document.body.querySelector<HTMLInputElement>('input[name="email"]')!;
    await type(email(), 'sam@');
    await post(add('MATH-20D'));
    expect(left).toEqual([]);
    expect(email().value).toBe('sam@');
    await click('Close');
    expect(left).toEqual([]);
    expect(says()).toBe('MATH 20D is waiting in your planner.');
  });
});

describe('a browser that stores nothing', () => {
  it('the course is in this page alone, so nothing leads away, and the planner opens in this page', async () => {
    noStorage();
    await open();
    await post(add('MATH-20D'));
    expect(left).toEqual([]);
    expect(says()).toBe('MATH 20D is waiting in your planner.');
    vi.mocked(Storage.prototype.setItem).mockRestore();
    await post(add('CSE-12')); // stored, but leaving for it would lose the first
    expect(left).toEqual([]);
    expect(link().target).toBe('');
    // A new tab is the browser's, and would not have it: the page stays, and so does the line.
    const opens = (init?: MouseEventInit) => act(async () => link().dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true, ...init })));
    window.addEventListener('click', (e) => { expect(e.defaultPrevented).toBe(false); e.preventDefault(); }, { once: true }); // jsdom cannot go anywhere
    await opens({ ctrlKey: true });
    expect(closed).toEqual([]);
    expect(says()).toBe('2 courses are waiting in your planner.');
    await opens();
    expect(closed).toEqual([{ me: SAM, gallery: true }]);
    expect(document.title).toBe('TritonPlan');
    expect(taken()).toEqual(['CSE-12', 'MATH-20D']);
    expect(left).toEqual([]);
  });

  it('came before the gallery was there: the same', async () => {
    noStorage();
    await post(add('MATH-20D'));
    await open();
    expect(left).toEqual([]);
    expect(says()).toBe('MATH 20D is waiting in your planner.');
  });
});

it('no gallery: the planner of this page load gets what waited, and what comes next', async () => {
  localStorage.setItem(DEFERRED_ADDS_KEY, JSON.stringify([add('MATH-20D')]));
  load();
  srv.instead['GET /access'] = () => json(404, { error: 'not_found' });
  await open();
  expect(closed).toEqual([{ me: SAM, gallery: false }]);
  await post(add('CSE-12'));
  expect(left).toEqual([]);
  expect(parked()).toEqual([]);
  expect(taken()).toEqual(['MATH-20D', 'CSE-12']);
  await settle();
});

it('no gallery, but the page is on its way to the planner already: it does not open here too, unless the page stays', async () => {
  let answer!: (r: Response) => void;
  srv.instead['GET /access'] = () => new Promise((resolve) => { answer = resolve; });
  await open();
  vi.useFakeTimers({ toFake: ['setTimeout'] });
  await post(add('MATH-20D'));
  expect(left).toEqual([['/', ['MATH-20D']]]);
  await act(async () => answer(json(404, { error: 'not_found' })));
  await settle();
  expect(closed).toEqual([]);
  expect(parked()).toEqual(['MATH-20D']); // for the planner it leads to
  // Somebody has stopped the browser: nothing else would ever come up here.
  act(() => { vi.advanceTimersByTime(5000); });
  expect(closed).toEqual([{ me: SAM, gallery: false }]);
  expect(taken()).toEqual(['MATH-20D']);
  expect(left).toHaveLength(1);
});
