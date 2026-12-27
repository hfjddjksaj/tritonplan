import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, StrictMode } from 'react';
import { createRoot, type Root as ReactRoot } from 'react-dom/client';
import type { ApptTimes, PlanState, SyncOp, SyncVersions, Term } from '@triton/shared';
import Root from './Root';
import { usePlan } from './hooks/usePlan';
import { useApptTimes } from './hooks/useApptTimes';
import { nav } from './lib/nav';
import { PENDING_HASH_KEY, PENDING_SHARE_KEY, stashPendingShare, type CloudBoot } from './lib/cloud/boot';
import { ACCOUNT_CHANGED_KEY, saveSharedToAccount } from './lib/shared-save';
import type { TermMeta, WebSnapshot } from './lib/cloud/records';
import { BRIDGE_SOURCE, DEFERRED_ADDS_KEY, installBridgeHub, resetBridgeHubForTests } from './lib/bridge';
import { makeClashPlan, makeCourse, makePlan } from './lib/fixtures';
import type { NamedPlan } from './lib/plans';
import { encodePlan, planToMirrorHash } from './lib/share';
import { OLD_SITE_ORIGIN } from './lib/site';
import { TSS_HOME_URL } from './lib/tss';
import { loadPendingMigration, savePendingMigration, type MigrationPayload } from './lib/migration';
import { LOCAL_PREFS_KEY, readLocalPrefs, SKIN_SEED_KEY } from './lib/skins/local';
import type { TermsState } from './lib/terms-state';
import { makeTestBoot, snapshotOf, TEST_ME } from './test/boot';
import { hushCaughtErrors } from './test/boundary';

// Every boot Root makes, so tests can see how many engines exist and which were disposed.
const { boots } = vi.hoisted(() => ({ boots: [] as CloudBoot[] }));
vi.mock('./lib/cloud/boot', async (importOriginal) => {
  const mod = await importOriginal<typeof import('./lib/cloud/boot')>();
  return {
    ...mod,
    makeBoot: (...args: Parameters<typeof mod.makeBoot>) => {
      const boot = mod.makeBoot(...args);
      boots.push(boot);
      return boot;
    },
  };
});

/** A stopped engine takes edits but never has anything to send. */
function engineStopped(boot: CloudBoot): boolean {
  boot.engine.setPool([...boot.pool, makeCourse('PROBE|2026|2')]);
  return !boot.engine.hasPending();
}

/** The page has left the account: its prefs store takes no change any more either. (A remount hands the store on.) */
function disposed(boot: CloudBoot): boolean {
  const prefs = boot.prefs.get();
  boot.prefs.set({ glassBlur: (prefs.glassBlur ?? 0) + 1 });
  return engineStopped(boot) && boot.prefs.get() === prefs;
}

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const FA: Term = { year: '2026', period: '2', label: 'Fall 2026' };
const LINK_EXPIRED = 'That link has expired or was already used. Sign in, or request a new one.';
const OLD_LINK = 'That link is from an older version of TritonPlan and no longer opens.';

function mine(name = 'Mine', plan: PlanState = makePlan()): TermsState {
  const p: NamedPlan = { id: 'plan-1', name, plan, createdAt: 'c', updatedAt: 'u', browsed: [] };
  return { version: 1, activeTermKey: '2026|2', terms: { '2026|2': { term: FA, plans: { activeId: 'plan-1', plans: [p] } } } };
}

function planWith(code: string): PlanState {
  const course = makeCourse(`${code}|2026|2`, code);
  return { ...makePlan(), entries: [{ course, selectedOptionId: course.options[0]!.id, color: '120' }] };
}

const otherPlan = () => planWith('MATH-18');

/** A share link from before shared plans lived on the server: the whole plan in the address bar. */
const oldLink = (plan: PlanState) => `#p=${encodePlan(plan)}`;

/** An old #m= mirror still in the address bar (nothing writes one any more): a tab from before the upgrade. */
function leaveStaleMirror(plan: PlanState = makePlan()) {
  window.history.replaceState(null, '', `/#${planToMirrorHash(plan)}`);
}

const json = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });

/** An in-memory TritonPlan server behind a mocked fetch: sessions, GET /api/state, POST /api/sync, and canned auth answers. */
function startServer() {
  const srv = {
    me: 'out' as 'in' | 'out' | 'down',
    /** Whose session the cookie carries while `me` is 'in'. */
    who: TEST_ME as typeof TEST_ME,
    state: snapshotOf() as WebSnapshot,
    auth: {} as Record<string, (body: unknown) => Response | Promise<Response>>,
    calls: [] as { method: string; url: string; body: unknown }[],
    counter: 500,
    /** While set, GET /api/state answers with what the server held when the request arrived, once this settles. */
    holdState: null as Promise<void> | null,
    /** GET /api/me and /api/state never answer; only the request's own timeout ends them. */
    hang: false,
    /** POST /api/sync fails as a network error, so edits stay unsaved. */
    syncDown: false,
    /** GET /api/me says that the gallery is open, signed in or not. */
    gallery: false,
    /** While set, POST /api/sync answers once this settles. */
    holdSync: null as Promise<void> | null,
  };
  const sync = (ops: SyncOp[]): Response => {
    const versions: SyncVersions = { terms: {}, plans: {} };
    const s = srv.state;
    for (const op of ops) {
      switch (op.op) {
        case 'putTerm': s.terms[op.termKey] = { version: versions.terms[op.termKey] = ++srv.counter, data: op.data as TermMeta }; break;
        case 'putPlan': s.plans[op.planId] = { version: versions.plans[op.planId] = ++srv.counter, termKey: op.termKey, data: op.data as NamedPlan }; break;
        case 'deleteTerm': delete s.terms[op.termKey]; break;
        case 'deletePlan': delete s.plans[op.planId]; break;
        case 'putCourses': s.pool = [...s.pool.filter((c) => !op.courses.some((n) => n.id === c.id)), ...op.courses]; break;
        case 'deleteCourses': s.pool = s.pool.filter((c) => !op.ids.includes(c.id)); break;
        case 'putAppt': s.appt = op.data; break;
      }
    }
    return json(200, { ok: true, versions });
  };
  const fetchMock = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = String(input);
    const method = init?.method ?? 'GET';
    const body: unknown = typeof init?.body === 'string' ? JSON.parse(init.body) : undefined;
    srv.calls.push({ method, url, body });
    const route = `${method} ${url}`;
    if (route === 'GET /api/me' || route === 'GET /api/state') {
      if (srv.hang) {
        return new Promise<Response>((_, reject) => {
          const signal = init?.signal;
          signal?.addEventListener('abort', () => reject(signal.reason));
        });
      }
      if (srv.me === 'down') throw new TypeError('Failed to fetch');
      const open = srv.gallery && route === 'GET /api/me' ? { gallery: true } : {};
      if (srv.me === 'out') return json(401, { error: 'unauthorized', ...open });
      if (route === 'GET /api/me') return json(200, { ...srv.who, ...open });
      const answer = json(200, srv.state);
      if (srv.holdState) await srv.holdState;
      return answer;
    }
    if (route === 'POST /api/sync') {
      if (srv.syncDown) throw new TypeError('Failed to fetch');
      if (srv.holdSync) await srv.holdSync;
      return sync((body as { ops: SyncOp[] }).ops);
    }
    const answer = srv.auth[route];
    return answer ? answer(body) : json(404, { error: 'not_found' });
  });
  vi.stubGlobal('fetch', fetchMock);
  return srv;
}

let container: HTMLDivElement;
let root: ReactRoot | null = null;
let srv: ReturnType<typeof startServer>;
let navSpy: ReturnType<typeof vi.spyOn>;

/** Let fetches, JSON bodies and the renders they trigger finish (timers stay fake). */
async function settle() {
  for (let i = 0; i < 6; i++) {
    await act(async () => {
      await new Promise((r) => setImmediate(r));
    });
  }
}

async function mount(path: string) {
  window.history.replaceState(null, '', path);
  container = document.createElement('div');
  document.body.appendChild(container);
  root = createRoot(container);
  await act(async () => root!.render(<Root />));
  await settle();
}

function unmount() {
  act(() => root?.unmount());
  root = null;
  container.remove();
}

/** What a full page load does: the old document's hub and listeners are gone. */
function reload() {
  unmount();
  resetBridgeHubForTests();
}

const text = () => container.textContent ?? '';
/** The account's planner. Signed out the planner shows too, with a Sign in button where the account menu goes. */
const accountPlanner = () => container.querySelector('.app .acctbtn');
const dialog = () => container.querySelector('[role="dialog"]');
const input = (type: 'email' | 'password') => container.querySelector<HTMLInputElement>(`input[type="${type}"]`);
const confirmInput = () => container.querySelector<HTMLInputElement>('input[name="confirm"]');
function type(el: HTMLInputElement | null, value: string) {
  if (!el) throw new Error('no such input');
  act(() => {
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!.call(el, value);
    el.dispatchEvent(new Event('input', { bubbles: true }));
  });
}
async function click(label: string) {
  const el = [...container.querySelectorAll('button')].find((b) => b.textContent?.trim() === label);
  if (!el) throw new Error(`no button "${label}" in: ${text()}`);
  await act(async () => el.click());
  await settle();
}
const buttons = () => [...container.querySelectorAll('button')].map((b) => b.textContent?.trim());
const callsTo = (method: string, url: string) => srv.calls.filter((c) => c.method === method && c.url === url);
const googleHref = () =>
  [...container.querySelectorAll('a')].find((a) => a.textContent?.includes('Continue with Google'))?.getAttribute('href');

/** Every plan the fake server holds: name → course ids. */
function savedPlans(): Record<string, string[]> {
  return Object.fromEntries(
    Object.values(srv.state.plans).map((p) => {
      const named = p.data as NamedPlan;
      return [named.name, named.plan.entries.map((e) => e.course.id)];
    }),
  );
}

/** Plans the old site handed over, waiting for the import screen: "Old plan" (MATH-18). */
const migrationPayload = (): MigrationPayload => ({
  kind: 'tritonplan-migration', version: 1, exportedAt: '2026-10-01T00:00:00.000Z',
  terms: mine('Old plan', otherPlan()), plans: null, plan: null, pool: [], appt: null, received: null, hashPlan: null,
});

const CODE = 'Ab3dE9xQ2k';
/** What GET /api/s/<code> answers for a live link made yesterday: MATH-18, named "Fall draft". */
function serveShare(code = CODE, plan: PlanState = otherPlan(), name = 'Fall draft') {
  const expiresAt = new Date(Date.now() + 6 * 86_400_000 - 3_600_000).toISOString();
  srv.auth[`GET /api/s/${code}`] = () => json(200, { name, plan, version: 1, expiresAt });
}

/** The sign-in card's own button: signed out, the planner's top bar has a Sign in button of its own. */
async function submit() {
  const form = input('email')?.form;
  if (!form) throw new Error(`no sign-in form in: ${text()}`);
  await act(async () => form.querySelector<HTMLButtonElement>('button[type="submit"]')!.click());
  await settle();
}

async function becomeVisible() {
  Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => 'visible' });
  await act(async () => {
    document.dispatchEvent(new Event('visibilitychange'));
  });
  await settle();
}

async function advance(ms: number) {
  await act(async () => {
    await vi.advanceTimersByTimeAsync(ms);
  });
  await settle();
}

/** Run the engine's debounce so the planner's first save reaches the fake server. */
const letSyncRun = () => advance(1000);

/** Past the 30 s a refocus refresh waits after the last boot or refresh. */
const waitOutThrottle = () => advance(31_000);

const courseCodes = () => [...container.querySelectorAll('.course-card__code')].map((e) => e.textContent);

/** Another device adds MATH-18 to plan-1 (the server bumps its version). */
function addCourseElsewhere() {
  const doc = srv.state.plans['plan-1']!;
  const named = doc.data as NamedPlan;
  const course = makeCourse('MATH-18|2026|2', 'MATH-18');
  const entry = { course, selectedOptionId: course.options[0]!.id, color: '120' };
  srv.state.plans['plan-1'] = {
    ...doc,
    version: doc.version + 100,
    data: { ...named, plan: { ...named.plan, entries: [...named.plan.entries, entry] } },
  };
}

beforeEach(() => {
  localStorage.clear();
  sessionStorage.clear();
  resetBridgeHubForTests();
  boots.length = 0;
  vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'setInterval', 'clearInterval', 'Date'] });
  // Before enrollment for the next term opens, so the term-open bar does not share `.received` with these scenarios.
  vi.setSystemTime(new Date('2026-10-01T19:00:00Z'));
  // Every request timeout on the fake clock (the GETs' own timer already is; this covers postSync's).
  vi.spyOn(AbortSignal, 'timeout').mockImplementation((ms: number) => {
    const c = new AbortController();
    setTimeout(() => c.abort(new DOMException('The operation timed out.', 'TimeoutError')), ms);
    return c.signal;
  });
  srv = startServer();
  navSpy = vi.spyOn(nav, 'assign').mockImplementation(() => {});
});

afterEach(() => {
  if (root) unmount();
  resetBridgeHubForTests();
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  delete (document as unknown as { visibilityState?: string }).visibilityState;
  window.history.replaceState(null, '', '/');
});

describe('Root: signed out', () => {
  it('signed out shows the planner with the sign-in card over it: email form and a Google link carrying returnTo', async () => {
    await mount('/');
    expect(container.querySelector('.app')).not.toBeNull();
    expect(accountPlanner()).toBeNull();
    expect(container.querySelector('.received--active')?.textContent).toContain('Sign in');
    expect(dialog()?.querySelector('h2')?.textContent).toBe('Sign in to TritonPlan');
    expect(input('email')).not.toBeNull();
    expect(input('password')).not.toBeNull();
    expect(text()).toContain('TritonPlan saves your plans to your account, so they follow you to any device.');
    expect(googleHref()).toBe('/api/auth/google?returnTo=%2F');
    await advance(5000);
    expect(callsTo('GET', '/api/state')).toHaveLength(0);
    expect(callsTo('POST', '/api/sync')).toHaveLength(0);
  });

  it('what the extension brought shows on the planner; an edit asks for sign-in, and signing in keeps every click', async () => {
    installBridgeHub();
    await mount('/');
    const cse = makeCourse('CSE-100|2026|2', 'CSE-100');
    const math = makeCourse('MATH-18|2026|2', 'MATH-18');
    await act(async () => {
      for (const data of [
        { source: BRIDGE_SOURCE, type: 'courses', version: 1, payload: [cse, math] },
        { source: BRIDGE_SOURCE, type: 'plan-add', version: 1, payload: { course: cse, selectedOptionId: cse.options[0]!.id } },
      ]) {
        window.dispatchEvent(new MessageEvent('message', { data, source: window, origin: window.location.origin }));
      }
    });
    expect(courseCodes()).toEqual(['CSE-100']);
    // (The dev build's sample courses are browsed too.)
    const browsed = () => [...container.querySelectorAll('.browse-row')];
    const codeOf = (row: Element) => row.querySelector('.browse-row__code')?.textContent;
    expect(browsed().map(codeOf)).toContain('MATH-18');
    expect(browsed().map(codeOf)).not.toContain('CSE-100');
    // The extension has spoken: the rail offers what only it can do.
    expect(text()).toContain('Check bookings');

    // Closed, the card comes back for an edit, and the edit is not made.
    await act(async () => dialog()!.querySelector<HTMLButtonElement>('button[aria-label="Close"]')!.click());
    expect(dialog()).toBeNull();
    await act(async () => (browsed().find((r) => codeOf(r) === 'MATH-18') as HTMLButtonElement).click());
    expect(dialog()).not.toBeNull();
    expect(courseCodes()).toEqual(['CSE-100']);
    await letSyncRun();
    expect(callsTo('POST', '/api/sync')).toHaveLength(0);

    // Signed in from another tab (the verify link); coming back to this one enters the planner with the click.
    srv.me = 'in';
    srv.state = snapshotOf(mine());
    await becomeVisible();
    expect(accountPlanner()).not.toBeNull();
    await letSyncRun();
    expect(savedPlans()).toEqual({ Mine: ['CSE-8A|2026|2', 'CSE-100|2026|2'] });
  });

  it('the card closes (×, Escape) to the planner, and the banner’s Sign in button opens it again', async () => {
    await mount('/');
    expect(dialog()!.parentElement!.className).toContain('authdlg--delayed'); // first, the page
    await act(async () => dialog()!.querySelector<HTMLButtonElement>('button[aria-label="Close"]')!.click());
    expect(dialog()).toBeNull();
    expect(container.querySelector('.app')).not.toBeNull();
    await click('Sign in');
    expect(dialog()).not.toBeNull();
    expect(dialog()!.parentElement!.className).not.toContain('authdlg--delayed'); // asked for: no waiting
    await act(async () => window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' })));
    expect(dialog()).toBeNull();
  });

  it('a banner says they are not signed in, and its button opens the card', async () => {
    await mount('/');
    await act(async () => dialog()!.querySelector<HTMLButtonElement>('button[aria-label="Close"]')!.click());
    const banner = container.querySelector('.received--active');
    expect(banner?.textContent).toContain('You’re not signed in');
    expect(banner?.textContent).toContain('Nothing here is saved.');
    await act(async () => banner!.querySelector<HTMLButtonElement>('button')!.click());
    expect(dialog()).not.toBeNull();
  });

  it.each([
    ['link-expired', LINK_EXPIRED],
    ['google-failed', "Google sign-in didn't finish. Please try again."],
    ['google-unverified', "Your Google account's email isn't verified, so it can't be used to sign in."],
    ['google-unsupported', "Google can't confirm this email address for us. Sign in with your email and password instead."],
  ])('?auth=%s shows the notice and is removed from the URL', async (code, notice) => {
    await mount(`/?auth=${code}&keep=1`);
    expect(text()).toContain(notice);
    expect(window.location.search).toBe('?keep=1');
  });

  it("can't reach the server → says so, and Try again signs in once it is back", async () => {
    srv.me = 'down';
    await mount('/');
    expect(text()).toContain("Can't reach TritonPlan right now.");
    srv.me = 'in';
    srv.state = snapshotOf(mine());
    await click('Try again');
    expect(accountPlanner()).not.toBeNull();
  });

  it('a server that never answers is given up on after 15 s, with Try again', async () => {
    srv.hang = true;
    await mount('/');
    expect(text()).not.toContain("Can't reach TritonPlan right now.");
    await advance(15_000);
    expect(text()).toContain("Can't reach TritonPlan right now.");
    srv.hang = false;
    srv.me = 'in';
    srv.state = snapshotOf(mine());
    await click('Try again');
    expect(accountPlanner()).not.toBeNull();
  });

  it('a hostile path never becomes the sign-in returnTo', async () => {
    await mount(`${window.location.origin}//evil.com/x`); // https://tritonplan.cn//evil.com/x
    expect(window.location.pathname).toBe('//evil.com/x');
    const google = [...container.querySelectorAll('a')].find((a) => a.textContent?.includes('Continue with Google'));
    expect(google?.getAttribute('href')).toBe('/api/auth/google?returnTo=%2F');
  });
});

describe('Root: signed in', () => {
  it('under StrictMode the account loads once and one engine is made', async () => {
    srv.me = 'in';
    srv.state = snapshotOf(mine());
    window.history.replaceState(null, '', '/');
    container = document.createElement('div');
    document.body.appendChild(container);
    root = createRoot(container);
    await act(async () =>
      root!.render(
        <StrictMode>
          <Root />
        </StrictMode>,
      ),
    );
    await settle();
    expect(accountPlanner()).not.toBeNull();
    expect(callsTo('GET', '/api/me')).toHaveLength(1);
    expect(boots).toHaveLength(1);
    await letSyncRun();
    expect(callsTo('POST', '/api/sync').length).toBeGreaterThan(0); // StrictMode's effect replay did not stop it
  });

  it('signed in loads /api/state and renders the planner', async () => {
    srv.me = 'in';
    srv.state = snapshotOf(mine('Fall schedule'));
    await mount('/');
    expect(container.querySelector('.topbar .brand')?.textContent).toContain('TritonPlan');
    expect(container.querySelector('.planswitch__name')?.textContent).toBe('Fall schedule');
    expect(callsTo('GET', '/api/state')).toHaveLength(1);
  });

  it('an old #p= link opens the own planner, as it was, with a note that the link no longer opens', async () => {
    srv.me = 'in';
    srv.state = snapshotOf(mine());
    await mount(`/${oldLink(otherPlan())}`);
    expect(text()).toContain(OLD_LINK);
    expect(window.location.hash).toBe('');
    expect(container.querySelector('.planswitch__name')?.textContent).toBe('Mine');
    expect(courseCodes()).not.toContain('MATH-18');
    expect(localStorage.getItem('triton-planner:received:v1')).toBeNull();
    await letSyncRun();
    expect(savedPlans()).toEqual({ Mine: ['CSE-8A|2026|2'] });
  });

  it('what an older version kept in this browser is dropped on load, and nothing of it is adopted', async () => {
    const at = new Date().toISOString();
    localStorage.setItem('triton-planner:received:v1', JSON.stringify({ plan: otherPlan(), source: 'link', receivedAt: at }));
    localStorage.setItem('triton-planner:saved-shares:v1', JSON.stringify({ [CODE]: at }));
    sessionStorage.setItem('triton-planner:viewing:v1', 'received');
    sessionStorage.setItem(
      'triton-planner:pending-save:v1',
      JSON.stringify([{ code: CODE, at }, { hash: oldLink(planWith('CSE-11')), at }]),
    );
    sessionStorage.setItem('triton-planner:synced-hash:v1', encodePlan(planWith('CSE-11')));
    serveShare();
    srv.me = 'in';
    srv.state = snapshotOf(mine());
    await mount('/');
    expect(accountPlanner()).not.toBeNull();
    expect(localStorage.getItem('triton-planner:received:v1')).toBeNull();
    expect(localStorage.getItem('triton-planner:saved-shares:v1')).toBeNull();
    expect(sessionStorage.getItem('triton-planner:viewing:v1')).toBeNull();
    expect(sessionStorage.getItem('triton-planner:pending-save:v1')).toBeNull();
    expect(sessionStorage.getItem('triton-planner:synced-hash:v1')).toBeNull();
    expect(navSpy).not.toHaveBeenCalled();
    expect(callsTo('GET', `/api/s/${CODE}`)).toHaveLength(0);
    expect(container.querySelector('.planswitch__name')?.textContent).toBe('Mine');
    expect(courseCodes()).toEqual(['CSE-8A']);
    await letSyncRun();
    expect(savedPlans()).toEqual({ Mine: ['CSE-8A|2026|2'] });
  });

  it('with nothing browsed, the extension that has spoken gets "Go to TSS", not the store link', async () => {
    srv.me = 'in';
    srv.state = snapshotOf(mine());
    await mount('/');
    const cta = () => container.querySelector<HTMLAnchorElement>('.browse-empty__cta');
    expect(cta()?.textContent).toBe('Get the extension');

    // A freshly installed extension: an empty pool and no bookings captured yet.
    await act(async () => {
      for (const data of [
        { source: BRIDGE_SOURCE, type: 'courses', version: 1, payload: [] },
        { source: BRIDGE_SOURCE, type: 'booked', version: 1, payload: [], captured: false },
      ]) {
        window.dispatchEvent(new MessageEvent('message', { data, source: window, origin: window.location.origin }));
      }
    });
    expect(cta()?.textContent).toBe('Go to TSS');
    expect(cta()?.getAttribute('href')).toBe(TSS_HOME_URL);
    expect(cta()?.getAttribute('target')).toBe('_blank');
    expect(text()).not.toContain('Get the extension');
  });

  it('a "+ TritonPlan" click queued before sign-in lands in the plan after it', async () => {
    installBridgeHub();
    await mount('/');
    const course = makeCourse('CSE-100|2026|2', 'CSE-100');
    window.dispatchEvent(
      new MessageEvent('message', {
        data: { source: BRIDGE_SOURCE, type: 'plan-add', version: 1, payload: { course, selectedOptionId: course.options[0]!.id } },
        source: window,
        origin: window.location.origin,
      }),
    );
    // Signed in from another tab (the verify link); coming back to this one enters the planner.
    srv.me = 'in';
    srv.state = snapshotOf(mine());
    await becomeVisible();
    expect(accountPlanner()).not.toBeNull();
    await letSyncRun();
    const saved = Object.values(srv.state.plans).map((p) => p.data as NamedPlan);
    expect(saved.flatMap((p) => p.plan.entries.map((e) => e.course.id))).toContain('CSE-100|2026|2');
  });
});

describe('Root: a shared plan link', () => {
  it.each([
    ['signed out', 'out'],
    ['signed in', 'in'],
  ] as const)('%s, /s/<code> opens the shared plan page without asking who this is', async (_, me) => {
    serveShare();
    srv.me = me;
    srv.state = snapshotOf(mine());
    await mount(`/s/${CODE}`);
    const bar = container.querySelector('.topbar--shared');
    expect(bar?.textContent).toContain('Shared plan');
    expect(bar?.textContent).toContain('expires in 6 days');
    expect([...bar!.querySelectorAll('button')].map((b) => b.textContent?.trim())).toEqual(['Map', 'Copy link', 'Save to my plans']);
    expect(courseCodes()).toEqual(['MATH-18']);
    // None of the own planner's top bar (plans, terms, account, Clear, calendar Share), and no sign-in wall.
    expect(container.querySelectorAll('.topbar')).toHaveLength(1);
    expect(container.querySelector('.planswitch')).toBeNull();
    expect(container.querySelector('.termsw')).toBeNull();
    expect(accountPlanner()).toBeNull();
    expect(container.querySelector('[aria-haspopup="dialog"]')).toBeNull();
    expect(buttons()).not.toContain('Clear');
    expect(input('email')).toBeNull();
    expect(callsTo('GET', '/api/me')).toHaveLength(0);
    expect(callsTo('GET', '/api/state')).toHaveLength(0);
    expect(window.location.pathname).toBe(`/s/${CODE}`); // a reload shows it again
  });

  it('Copy link copies the link to this page', async () => {
    const write = vi.fn(async () => {});
    const original = Object.getOwnPropertyDescriptor(navigator, 'clipboard');
    Object.defineProperty(navigator, 'clipboard', { value: { writeText: write }, configurable: true });
    try {
      serveShare();
      await mount(`/s/${CODE}`);
      await click('Copy link');
      expect(write).toHaveBeenCalledWith(`${window.location.origin}/s/${CODE}`);
      expect(text()).toContain('Link copied');
    } finally {
      if (original) Object.defineProperty(navigator, 'clipboard', original);
      else delete (navigator as unknown as { clipboard?: unknown }).clipboard;
    }
  });

  it('the rail has no remove button, and switching a section posts it to the shared plan', async () => {
    serveShare(CODE, makeClashPlan());
    srv.auth[`POST /api/s/${CODE}/select`] = () => json(200, { version: 2 });
    await mount(`/s/${CODE}`);
    expect(container.querySelector('.course-card__remove')).toBeNull();
    const cse = [...container.querySelectorAll('.course-card')].find((c) => c.textContent?.includes('CSE-8A'))!;
    await act(async () => cse.querySelector<HTMLButtonElement>('.picker__toggle')!.click());
    const p002 = [...cse.querySelectorAll<HTMLButtonElement>('[role="radio"]')].find((b) => b.textContent?.includes('P-002'))!;
    await act(async () => p002.click());
    await settle();
    expect(callsTo('POST', `/api/s/${CODE}/select`).map((c) => c.body)).toEqual([{ courseId: 'CSE-8A|2026|2', optionId: 'o2' }]);
  });

  it('an expired or unknown code says the shared plan has expired', async () => {
    await mount(`/s/${CODE}`); // the fake server answers 404 for any code it does not hold
    expect(text()).toContain('This shared plan has expired.');
    expect(text()).toContain('Shared plans last 7 days.');
    const home = [...container.querySelectorAll('a')].find((a) => a.textContent === 'Go to TritonPlan');
    expect(home?.getAttribute('href')).toBe('/');
    expect(input('email')).toBeNull();
    expect(callsTo('GET', '/api/me')).toHaveLength(0);
  });

  it('a link the server cannot answer shows the offline screen, and Try again opens it', async () => {
    srv.auth[`GET /api/s/${CODE}`] = () => json(503, { error: 'unavailable' });
    await mount(`/s/${CODE}`);
    expect(text()).toContain("Can't reach TritonPlan right now.");
    serveShare();
    await click('Try again');
    expect(container.querySelector('.topbar--shared')).not.toBeNull();
  });

  it.each([
    ['the plan', () => serveShare(), 'expires in 6 days'],
    ['a link that has expired', () => {}, 'This shared plan has expired.'],
    ['a server that cannot answer', () => { srv.auth[`GET /api/s/${CODE}`] = () => json(503, {}); }, "Can't reach TritonPlan right now."],
    ['a plan that cannot be drawn', () => serveShare(CODE, { ...otherPlan(), entries: [{}] } as unknown as PlanState), 'Something went wrong.'],
  ])('%s: no skin there, whatever the visitor has on their own', async (_, serve, says) => {
    await hushCaughtErrors(async () => {
      localStorage.setItem(LOCAL_PREFS_KEY, '{"skin":"spring"}');
      serve();
      await mount(`/s/${CODE}`);
      expect(text()).toContain(says);
      expect(container.querySelector('.skinlayer, .skincritter, .glass')).toBeNull();
      expect(localStorage.getItem(SKIN_SEED_KEY)).toBeNull(); // nor is a picture settled on for later

      reload();
      await mount('/'); // the visitor's own planner, still signed out
      expect(container.querySelector<HTMLElement>('.skinlayer')!.dataset.skin).toBe('spring');
    });
  });

  it('a "+ TritonPlan" click drained into a shared plan lands in the own plan on its next load', async () => {
    installBridgeHub();
    serveShare();
    await mount(`/s/${CODE}`);
    const course = makeCourse('CSE-100|2026|2', 'CSE-100');
    window.dispatchEvent(
      new MessageEvent('message', {
        data: { source: BRIDGE_SOURCE, type: 'plan-add', version: 1, payload: { course, selectedOptionId: course.options[0]!.id } },
        source: window,
        origin: window.location.origin,
      }),
    );
    await settle();
    expect(courseCodes()).toEqual(['MATH-18']);
    expect(localStorage.getItem(DEFERRED_ADDS_KEY)).not.toBeNull();

    reload();
    installBridgeHub();
    srv.me = 'in';
    srv.state = snapshotOf(mine());
    await mount('/');
    expect(localStorage.getItem(DEFERRED_ADDS_KEY)).toBeNull();
    expect(courseCodes()).toContain('CSE-100');
    await letSyncRun();
    const saved = Object.values(srv.state.plans).map((p) => p.data as NamedPlan);
    expect(saved.flatMap((p) => p.plan.entries.map((e) => e.course.id))).toContain('CSE-100|2026|2');
  });

  it('signed out, an old #p= link opens the guest planner without it, and is not kept for after sign-in', async () => {
    await mount(`/${oldLink(otherPlan())}`);
    expect(container.querySelector('.app')).not.toBeNull();
    expect(window.location.hash).toBe('');
    expect(text()).toContain(OLD_LINK);
    expect(container.querySelector('.toast .toast__check')).toBeNull();
    expect(courseCodes()).not.toContain('MATH-18');
    expect(sessionStorage.getItem(PENDING_HASH_KEY)).toBeNull();

    reload();
    srv.me = 'in';
    srv.state = snapshotOf(mine());
    await mount('/');
    expect(container.querySelector('.planswitch__name')?.textContent).toBe('Mine');
    expect(courseCodes()).not.toContain('MATH-18');
    expect(text()).not.toContain(OLD_LINK);
  });

  it('signed out, a #m= bookmark of an own plan is kept for after sign-in and opens on that plan', async () => {
    const terms = mine();
    terms.terms['2026|2']!.plans.plans.push({
      id: 'plan-2', name: 'Second', plan: otherPlan(), createdAt: 'c', updatedAt: 'u', browsed: [],
    });
    leaveStaleMirror(otherPlan());
    await mount(window.location.pathname + window.location.hash);
    expect(sessionStorage.getItem(PENDING_HASH_KEY)).toBe(window.location.hash);

    reload(); // a Google sign-in comes back to "/" without the hash
    srv.me = 'in';
    srv.state = snapshotOf(terms);
    await mount('/');
    expect(container.querySelector('.planswitch__name')?.textContent).toBe('Second');
    expect(window.location.hash).toBe('');
    expect(sessionStorage.getItem(PENDING_HASH_KEY)).toBeNull();
    expect(text()).not.toContain(OLD_LINK);
  });
});

describe("Root: a shared plan's Save clicked before signing in", () => {
  /** What GET /api/s/<code> serves, saved into the account from its own page: the dialog, then its Save. */
  async function saveFromSharedPage() {
    const dlg = () => document.body.querySelector<HTMLElement>('.savedlg');
    expect(dlg()?.textContent).toContain('Save as a new plan');
    const save = [...dlg()!.querySelectorAll('button')].find((b) => b.textContent?.trim() === 'Save')!;
    await act(async () => save.click());
    await settle();
    expect(dlg()).toBeNull();
  }

  it('the confirm mail’s tab goes to the shared plan with the dialog open, adopting nothing on the way', async () => {
    serveShare();
    stashPendingShare(CODE);

    // The confirm mail opens a new tab (its own sessionStorage), and /verify sends it to "/", not to the link.
    sessionStorage.clear();
    srv.auth['POST /api/auth/verify'] = () => json(200, { ok: true });
    await mount('/verify#token=tok');
    type(input('password'), 'correct horse');
    await click('Confirm and sign in');
    expect(navSpy).toHaveBeenCalledWith('/');

    reload();
    srv.me = 'in';
    srv.state = snapshotOf(mine());
    await mount('/');
    expect(navSpy).toHaveBeenLastCalledWith(`/s/${CODE}?save=1`);
    expect(localStorage.getItem(PENDING_SHARE_KEY)).toBeNull(); // one redirect, not one per load
    expect(accountPlanner()).toBeNull();
    expect(boots).toHaveLength(0);
    expect(callsTo('GET', `/api/s/${CODE}`)).toHaveLength(0);
    await letSyncRun();
    expect(callsTo('POST', '/api/sync')).toHaveLength(0);

    reload();
    await mount(`/s/${CODE}?save=1`);
    expect(window.location.pathname).toBe(`/s/${CODE}`);
    await saveFromSharedPage();
    expect(text()).toContain('Saved to your plans as "Fall draft"');
    expect(savedPlans()).toEqual({ Mine: ['CSE-8A|2026|2'], 'Fall draft': ['MATH-18|2026|2'] });
    expect(window.location.pathname).toBe(`/s/${CODE}`);
  });

  it("signing in from the shared page's own card comes straight back to it with the dialog open", async () => {
    serveShare();
    await mount(`/s/${CODE}`);
    await click('Save to my plans');
    expect(googleHref()).toBe(`/api/auth/google?returnTo=${encodeURIComponent(`/s/${CODE}?save=1`)}`);
    srv.auth['POST /api/auth/login'] = () => json(200, { ok: true });
    type(input('email'), 'student@ucsd.edu');
    type(input('password'), 'correct horse');
    await submit();
    expect(navSpy).toHaveBeenLastCalledWith(`/s/${CODE}?save=1`);

    reload();
    srv.me = 'in';
    srv.state = snapshotOf(mine());
    await mount(`/s/${CODE}?save=1`);
    await saveFromSharedPage();
    expect(savedPlans()).toEqual({ Mine: ['CSE-8A|2026|2'], 'Fall draft': ['MATH-18|2026|2'] });
    expect(localStorage.getItem(PENDING_SHARE_KEY)).toBeNull(); // no second trip from the next "/" load
  });

  it('signed out, the stashed link waits for the sign-in', async () => {
    stashPendingShare(CODE);
    await mount('/');
    expect(input('email')).not.toBeNull();
    expect(navSpy).not.toHaveBeenCalled();
    expect(JSON.parse(localStorage.getItem(PENDING_SHARE_KEY)!)).toMatchObject({ code: CODE });
  });

  it('is ignored after 24 h', async () => {
    serveShare();
    stashPendingShare(CODE);
    vi.setSystemTime(Date.now() + 24 * 3_600_000 + 60_000);
    srv.me = 'in';
    srv.state = snapshotOf(mine());
    await mount('/');
    expect(accountPlanner()).not.toBeNull();
    expect(navSpy).not.toHaveBeenCalled();
    expect(callsTo('GET', `/api/s/${CODE}`)).toHaveLength(0);
    expect(localStorage.getItem(PENDING_SHARE_KEY)).toBeNull();
  });

  it.each([
    ['is open', 200, 'Shared plan'],
    ['has expired', 404, 'This shared plan has expired.'],
    ['cannot be reached', 503, "Can't reach TritonPlan right now."],
  ])('waits while another shared plan that %s is on show, and the next planner load goes to it', async (_, status, screen) => {
    serveShare(CODE, planWith('CSE-11'), 'Older save');
    stashPendingShare(CODE);
    if (status === 200) serveShare('ZyXwVuTs98', otherPlan(), 'Just looking');
    else srv.auth['GET /api/s/ZyXwVuTs98'] = () => json(status, { error: 'x' });
    srv.me = 'in';
    srv.state = snapshotOf(mine());
    await mount('/s/ZyXwVuTs98');
    expect(text()).toContain(screen);
    expect(callsTo('GET', `/api/s/${CODE}`)).toHaveLength(0);
    expect(JSON.parse(localStorage.getItem(PENDING_SHARE_KEY)!)).toMatchObject({ code: CODE });

    // "Go to TritonPlan" (or any later visit), signed in.
    reload();
    await mount('/');
    expect(navSpy).toHaveBeenLastCalledWith(`/s/${CODE}?save=1`);
    expect(boots).toHaveLength(0);
    expect(savedPlans()).toEqual({ Mine: ['CSE-8A|2026|2'] });
  });

  it('goes before the old-site import screen, which is still there on the next load', async () => {
    stashPendingShare(CODE);
    savePendingMigration(migrationPayload());
    srv.me = 'in';
    srv.state = snapshotOf(mine());
    await mount('/');
    expect(navSpy).toHaveBeenLastCalledWith(`/s/${CODE}?save=1`);
    expect(text()).not.toContain('Move your plans');
    expect(loadPendingMigration()).not.toBeNull();

    reload();
    await mount('/');
    expect(text()).toContain('Move your plans');
  });
});

describe('Root: a save from a shared plan in another tab', () => {
  async function accountChanged(key = ACCOUNT_CHANGED_KEY) {
    await act(async () => {
      window.dispatchEvent(new StorageEvent('storage', { key, newValue: String(Date.now()) }));
    });
    await settle();
  }
  /** Another tab saves "Fall draft" (MATH-18) into this account the way a shared page does. */
  async function saveElsewhere() {
    await act(async () => {
      const r = await saveSharedToAccount({ plan: otherPlan(), mode: { kind: 'new', name: 'Fall draft' } });
      expect(r.ok).toBe(true);
    });
  }
  const planNames = (boot: CloudBoot) => boot.terms?.terms['2026|2']!.plans.plans.map((p) => p.name);

  it('shows at once: the planner remounts on the fresh state, inside the 30 s a refocus waits', async () => {
    srv.me = 'in';
    srv.state = snapshotOf(mine());
    await mount('/');
    await letSyncRun();
    const app = container.querySelector('.app');
    await saveElsewhere();
    await accountChanged();
    expect(boots).toHaveLength(2);
    expect(engineStopped(boots[0]!)).toBe(true);
    expect(container.querySelector('.app')).not.toBe(app);
    expect(planNames(boots[1]!)).toEqual(['Mine', 'Fall draft']);
    expect(container.querySelector('.planswitch__name')?.textContent).toBe('Mine');
  });

  it('any other key changing is not this', async () => {
    srv.me = 'in';
    srv.state = snapshotOf(mine());
    await mount('/');
    await letSyncRun();
    const gets = callsTo('GET', '/api/state').length;
    await accountChanged('triton-planner:something-else');
    expect(callsTo('GET', '/api/state')).toHaveLength(gets);
    expect(boots).toHaveLength(1);
  });

  it('unsaved edits still skip it', async () => {
    srv.me = 'in'; // an empty account: the planner's first "My plan" is waiting to be saved
    srv.syncDown = true; // ...and cannot be, so it stays unsaved
    await mount('/');
    const gets = callsTo('GET', '/api/state').length;
    await accountChanged();
    expect(callsTo('GET', '/api/state')).toHaveLength(gets);
    expect(boots).toHaveLength(1);
  });
});

describe('Root: coming back to the tab', () => {
  it('a 401 on refresh shows the sign-in screen; signing back in does not misread the old mirror', async () => {
    srv.me = 'in';
    srv.state = snapshotOf(mine());
    await mount('/');
    await letSyncRun();
    leaveStaleMirror();
    await waitOutThrottle();
    srv.me = 'out';
    await becomeVisible();
    expect(accountPlanner()).toBeNull();
    expect(input('email')).not.toBeNull();
    const google = [...container.querySelectorAll('a')].find((a) => a.textContent?.includes('Continue with Google'));
    expect(google?.getAttribute('href')).toBe('/api/auth/google?returnTo=%2F');
    expect(boots).toHaveLength(1);
    expect(disposed(boots[0]!)).toBe(true);
    expect(window.location.hash).toBe('');

    // Meanwhile another device added a course; the student signs in again in another tab.
    addCourseElsewhere();
    srv.me = 'in';
    await becomeVisible();
    expect(accountPlanner()).not.toBeNull();
    expect(text()).not.toContain(OLD_LINK);
    expect(courseCodes()).toContain('MATH-18');
  });

  it('a network error or a 500 on refresh keeps the planner as it is', async () => {
    srv.me = 'in';
    srv.state = snapshotOf(mine());
    await mount('/');
    await letSyncRun();
    const app = container.querySelector('.app');
    await waitOutThrottle();
    srv.me = 'down';
    await becomeVisible();
    expect(container.querySelector('.app')).toBe(app);
    expect(boots).toHaveLength(1);
  });

  it('a refresh that never answers times out and frees the next one', async () => {
    srv.me = 'in';
    srv.state = snapshotOf(mine());
    await mount('/');
    await letSyncRun();
    const app = container.querySelector('.app');
    await waitOutThrottle();
    srv.hang = true;
    await becomeVisible();
    const gets = callsTo('GET', '/api/state').length;
    await advance(15_000);
    expect(container.querySelector('.app')).toBe(app);
    srv.hang = false;
    await becomeVisible();
    expect(callsTo('GET', '/api/state')).toHaveLength(gets + 1);
  });

  it('refreshes at most once per 30 s', async () => {
    srv.me = 'in';
    srv.state = snapshotOf(mine());
    await mount('/');
    await letSyncRun();
    const gets = callsTo('GET', '/api/state').length;
    await becomeVisible(); // seconds after the boot
    expect(callsTo('GET', '/api/state')).toHaveLength(gets);
    await waitOutThrottle();
    await becomeVisible();
    expect(callsTo('GET', '/api/state')).toHaveLength(gets + 1);
    await becomeVisible(); // right after that refresh
    expect(callsTo('GET', '/api/state')).toHaveLength(gets + 1);
  });

  it('nothing changed elsewhere → the planner stays mounted', async () => {
    srv.me = 'in';
    srv.state = snapshotOf(mine());
    await mount('/');
    await letSyncRun();
    const app = container.querySelector('.app');
    await waitOutThrottle();
    const gets = callsTo('GET', '/api/state').length;
    await becomeVisible();
    expect(callsTo('GET', '/api/state')).toHaveLength(gets + 1);
    expect(container.querySelector('.app')).toBe(app);
    expect(boots).toHaveLength(1);
  });

  it('a refocus that finds only new prefs adopts them without remounting', async () => {
    srv.me = 'in';
    srv.state = snapshotOf(mine());
    await mount('/');
    await letSyncRun();
    const app = container.querySelector('.app');
    expect(boots[0]!.prefs.get()).toEqual({});
    srv.state = { ...srv.state, prefs: { skin: 'off' } };
    await waitOutThrottle();
    await becomeVisible();
    expect(boots[0]!.prefs.get().skin).toBe('off');
    expect(boots).toHaveLength(1);
    expect(container.querySelector('.app')).toBe(app);
    expect(callsTo('PUT', '/api/prefs')).toHaveLength(0);
  });

  it('a setting changed and saved while the refresh is out is not undone by the older answer', async () => {
    srv.auth['PUT /api/prefs'] = () => json(200, { ok: true });
    srv.me = 'in';
    srv.state = { ...snapshotOf(mine()), prefs: { skin: 'winter' } };
    await mount('/');
    await letSyncRun();
    await waitOutThrottle();
    let release!: () => void;
    srv.holdState = new Promise<void>((r) => {
      release = r;
    });
    await becomeVisible(); // the GET is out, holding the prefs from before the change below
    boots[0]!.prefs.set({ skin: 'off' });
    await advance(400);
    expect(callsTo('PUT', '/api/prefs').map((c) => c.body)).toEqual([{ skin: 'off' }]);
    srv.holdState = null;
    release();
    await settle();
    expect(boots[0]!.prefs.get()).toEqual({ skin: 'off' });
  });

  it('another device changed a plan → the planner remounts on the latest state', async () => {
    srv.me = 'in';
    srv.state = snapshotOf(mine('Mine'));
    await mount('/');
    await letSyncRun();
    const app = container.querySelector('.app');
    const doc = srv.state.plans['plan-1']!;
    srv.state.plans['plan-1'] = { ...doc, version: doc.version + 100, data: { ...(doc.data as NamedPlan), name: 'Renamed on phone' } };
    srv.state.prefs = { skin: 'spring' };
    await waitOutThrottle();
    await becomeVisible();
    expect(container.querySelector('.app')).not.toBe(app);
    expect(boots[1]!.prefs.get()).toEqual({ skin: 'spring' });
    expect(container.querySelector('.planswitch__name')?.textContent).toBe('Renamed on phone');
    // One live engine: the new App's. The old one can no longer save over the newer state.
    expect(boots).toHaveLength(2);
    expect(engineStopped(boots[0]!)).toBe(true);
    expect(boots[1]!.prefs).toBe(boots[0]!.prefs); // one store per account on this page, so one save at a time
    await letSyncRun();
    expect(srv.state.plans['plan-1']!.data).toMatchObject({ name: 'Renamed on phone' });
  });

  describe('a setting changed while the refresh is out, and a plan changed on another device', () => {
    /** The refresh is out: its answer has the renamed plan, and the prefs from before any change made here. */
    async function refreshOut(): Promise<() => Promise<void>> {
      srv.me = 'in';
      srv.state = { ...snapshotOf(mine('Mine')), prefs: { skin: 'winter' } };
      await mount('/');
      await letSyncRun();
      const doc = srv.state.plans['plan-1']!;
      srv.state.plans['plan-1'] = { ...doc, version: doc.version + 100, data: { ...(doc.data as NamedPlan), name: 'Renamed on phone' } };
      await waitOutThrottle();
      let release!: () => void;
      srv.holdState = new Promise<void>((r) => {
        release = r;
      });
      await becomeVisible();
      return async () => {
        srv.holdState = null;
        release();
        await settle();
      };
    }
    const puts = () => callsTo('PUT', '/api/prefs').map((c) => c.body);
    /** PUT /api/prefs waits until the test answers it. */
    function holdPuts(): (status: number) => Promise<void> {
      let reply!: (r: Response) => void;
      srv.auth['PUT /api/prefs'] = () => new Promise<Response>((r) => {
        reply = r;
      });
      return async (status) => {
        reply(json(status, status === 200 ? { ok: true } : { error: 'server' }));
        await settle();
      };
    }
    function expectRemounted() {
      expect(boots).toHaveLength(2);
      expect(container.querySelector('.planswitch__name')?.textContent).toBe('Renamed on phone');
      expect(engineStopped(boots[0]!)).toBe(true);
    }

    it('the new planner has the setting, and it is saved once', async () => {
      srv.auth['PUT /api/prefs'] = () => json(200, { ok: true });
      const answer = await refreshOut();
      boots[0]!.prefs.set({ skin: 'off' }); // still inside the 400 ms when the planner is replaced
      await answer();
      expectRemounted();
      expect(boots[1]!.prefs.get()).toEqual({ skin: 'off' });
      expect(readLocalPrefs()).toEqual({ skin: 'off' }); // not the refresh's older value
      await advance(1000);
      expect(puts()).toEqual([{ skin: 'off' }]);
    });

    it('a later pick in the new planner waits its turn, so an older one never lands after it', async () => {
      const reply = holdPuts();
      const answer = await refreshOut();
      boots[0]!.prefs.set({ glassBlur: 5 });
      await advance(400); // out, and not answered yet
      boots[0]!.prefs.set({ glassBlur: 9 });
      await answer();
      expectRemounted();
      boots[1]!.prefs.set({ glassBlur: 12 });
      await advance(1000);
      expect(puts()).toEqual([{ glassBlur: 5 }]);
      await reply(200);
      expect(puts()).toEqual([{ glassBlur: 5 }, { glassBlur: 12 }]);
      await reply(200);
      expect(boots[1]!.prefs.get()).toEqual({ skin: 'winter', glassBlur: 12 });
      expect(boots[1]!.prefs.hasPending()).toBe(false);
      await advance(1000);
      expect(puts()).toHaveLength(2);
    });

    it('a save that fails after the remount says so in the new planner, and trying again works', async () => {
      const reply = holdPuts();
      const answer = await refreshOut();
      boots[0]!.prefs.set({ glassBlur: 12 });
      await advance(400);
      await answer();
      expectRemounted();
      await reply(500);
      expect(container.querySelector('.toast')?.textContent).toContain("Couldn't save your appearance settings. Try again.");
      expect(boots[1]!.prefs.get()).toEqual({ skin: 'winter' });
      expect(readLocalPrefs()).toEqual({ skin: 'winter' });
      boots[1]!.prefs.set({ glassBlur: 12 });
      await advance(400);
      await reply(200);
      expect(puts()).toEqual([{ glassBlur: 12 }, { glassBlur: 12 }]);
      expect(boots[1]!.prefs.get()).toEqual({ skin: 'winter', glassBlur: 12 });
      expect(readLocalPrefs()).toEqual({ skin: 'winter', glassBlur: 12 });
    });
  });

  it('a remount keeps what the extension already said: "Go to TSS" stays', async () => {
    installBridgeHub();
    srv.me = 'in';
    srv.state = snapshotOf(mine('Mine'));
    await mount('/');
    await letSyncRun();
    // The extension speaks once per page load (and again only when TSS captures something new).
    await act(async () => {
      for (const data of [
        { source: BRIDGE_SOURCE, type: 'courses', version: 1, payload: [] },
        { source: BRIDGE_SOURCE, type: 'booked', version: 1, payload: [], captured: false },
      ]) {
        window.dispatchEvent(new MessageEvent('message', { data, source: window, origin: window.location.origin }));
      }
    });
    const cta = () => container.querySelector<HTMLAnchorElement>('.browse-empty__cta');
    expect(cta()?.textContent).toBe('Go to TSS');
    const doc = srv.state.plans['plan-1']!;
    srv.state.plans['plan-1'] = { ...doc, version: doc.version + 100, data: { ...(doc.data as NamedPlan), name: 'Renamed on phone' } };
    await waitOutThrottle();
    await becomeVisible();
    expect(boots).toHaveLength(2);
    expect(container.querySelector('.planswitch__name')?.textContent).toBe('Renamed on phone');
    expect(cta()?.textContent).toBe('Go to TSS');
  });

  it('signed in as someone else in another tab → the page reloads, never showing their plans under this name', async () => {
    const reloadSpy = vi.spyOn(nav, 'reload').mockImplementation(() => {});
    srv.me = 'in';
    srv.state = snapshotOf(mine('Mine'));
    await mount('/');
    await letSyncRun();
    srv.who = { ...TEST_ME, email: 'someone.else@ucsd.edu' };
    srv.state = snapshotOf(mine('Theirs'));
    await waitOutThrottle();
    await becomeVisible();
    expect(reloadSpy).toHaveBeenCalledTimes(1);
    expect(boots).toHaveLength(1);
    expect(disposed(boots[0]!)).toBe(true); // this tab's leftovers must not save into their account
    expect(container.querySelector('.planswitch__name')?.textContent).toBe('Mine');
  });

  it('the same account with a password set elsewhere remounts with the fresh account details', async () => {
    srv.me = 'in';
    srv.who = { ...TEST_ME, hasPassword: false, hasGoogle: true };
    srv.state = snapshotOf(mine('Mine'));
    await mount('/');
    await letSyncRun();
    srv.who = { ...TEST_ME, hasPassword: true, hasGoogle: true };
    addCourseElsewhere();
    await waitOutThrottle();
    await becomeVisible();
    expect(boots).toHaveLength(2);
    expect(boots[1]!.me).toEqual({ ...TEST_ME, hasPassword: true, hasGoogle: true });
  });

  it('a save that lands while the refresh is out does not remount on the older answer', async () => {
    srv.me = 'in';
    srv.state = snapshotOf(mine());
    await mount('/');
    await letSyncRun();
    const app = container.querySelector('.app');
    await waitOutThrottle();
    let release!: () => void;
    srv.holdState = new Promise<void>((r) => {
      release = r;
    });
    await becomeVisible(); // the GET is out, holding the state from before the push below
    const course = makeCourse('CSE-100|2026|2', 'CSE-100');
    await act(async () => {
      window.dispatchEvent(
        new MessageEvent('message', {
          data: { source: BRIDGE_SOURCE, type: 'courses', version: 1, payload: [course] },
          source: window,
          origin: window.location.origin,
        }),
      );
    });
    await letSyncRun();
    expect(srv.state.pool.map((c) => c.id)).toContain('CSE-100|2026|2');
    srv.holdState = null;
    release();
    await settle();
    expect(container.querySelector('.app')).toBe(app);
  });

  it('unsaved edits skip the refresh', async () => {
    srv.me = 'in'; // an empty account: the planner's first "My plan" is waiting to be saved
    srv.syncDown = true; // ...and cannot be, so it stays unsaved
    await mount('/');
    await waitOutThrottle();
    const gets = callsTo('GET', '/api/state').length;
    await becomeVisible();
    expect(callsTo('GET', '/api/state')).toHaveLength(gets);
  });

  it('an unsaved appearance change skips the refresh too; the next visit compares', async () => {
    let accept!: () => void;
    srv.auth['PUT /api/prefs'] = () => new Promise<Response>((r) => {
      accept = () => r(json(200, { ok: true }));
    });
    srv.me = 'in';
    srv.state = snapshotOf(mine());
    await mount('/');
    await letSyncRun();
    addCourseElsewhere(); // a refresh would remount
    await waitOutThrottle();
    const gets = callsTo('GET', '/api/state').length;
    boots[0]!.prefs.set({ skin: 'off' });
    await becomeVisible(); // still inside its 400 ms
    await advance(400);
    await becomeVisible(); // the save is out
    expect(callsTo('PUT', '/api/prefs')).toHaveLength(1);
    expect(callsTo('GET', '/api/state')).toHaveLength(gets);
    expect(boots).toHaveLength(1);
    expect(boots[0]!.prefs.get()).toEqual({ skin: 'off' });

    accept();
    await settle();
    srv.state.prefs = { skin: 'off' };
    await becomeVisible();
    expect(callsTo('GET', '/api/state')).toHaveLength(gets + 1);
    expect(boots).toHaveLength(2);
    expect(boots[1]!.prefs.get()).toEqual({ skin: 'off' });
  });

  it('another device added a course → it shows, and our old #m= mirror is not taken for an old link', async () => {
    srv.me = 'in';
    srv.state = snapshotOf(mine());
    await mount('/');
    await letSyncRun();
    leaveStaleMirror();
    addCourseElsewhere();
    await waitOutThrottle();
    await becomeVisible();
    expect(boots).toHaveLength(2);
    expect(courseCodes()).toContain('MATH-18');
    expect(text()).not.toContain(OLD_LINK);
    expect(window.location.hash).toBe('');
  });

  it('another device switching its active plan is not switched back by this tab', async () => {
    const terms = mine();
    terms.terms['2026|2']!.plans.plans.push({
      id: 'plan-2', name: 'Second', plan: otherPlan(), createdAt: 'c', updatedAt: 'u', browsed: [],
    });
    srv.me = 'in';
    srv.state = snapshotOf(terms);
    await mount('/');
    await letSyncRun();
    leaveStaleMirror(); // plan-1, the one this tab had active
    const t = srv.state.terms['2026|2']!;
    srv.state.terms['2026|2'] = { ...t, version: t.version + 100, data: { ...t.data, activeId: 'plan-2' } };
    const syncs = callsTo('POST', '/api/sync').length;
    await waitOutThrottle();
    await becomeVisible();
    await letSyncRun();
    expect(boots).toHaveLength(2);
    expect(container.querySelector('.planswitch__name')?.textContent).toBe('Second');
    expect(callsTo('POST', '/api/sync')).toHaveLength(syncs);
    expect(srv.state.terms['2026|2']!.data.activeId).toBe('plan-2');
  });
});

describe('Root: the gallery', () => {
  /** The brand as it was before there was a gallery, letter for letter. */
  const PLAIN_BRAND =
    '<div class="brand"><svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" ' +
    'stroke-linecap="round" stroke-linejoin="round" class="brand__mark"><path d="M12 3v18"></path>' +
    '<path d="M5 4v3a7 7 0 0 0 14 0V4"></path><path d="M5 4l-1.5 2M19 4l1.5 2"></path><path d="M9 21h6"></path></svg>' +
    '<span>TritonPlan <span class="brand__sub">· UCSD</span></span></div>';
  const first = () => container.querySelector('.topbar')!.firstElementChild!;
  const requests = () => srv.calls.map((c) => `${c.method} ${c.url}`);
  const START = ['GET /api/me', 'GET /api/state', 'GET /api/calendar'];

  describe('is closed', () => {
    it('signed in: the plain brand, and the requests of a start, a refocus and a sign-out are what they were', async () => {
      srv.me = 'in';
      srv.state = snapshotOf(mine());
      await mount('/');
      expect(first().outerHTML).toBe(PLAIN_BRAND);
      await letSyncRun();
      const saves = requests().slice(START.length);
      expect(requests().slice(0, START.length)).toEqual(START);
      expect(saves).toEqual(['POST /api/sync']);

      srv.calls = [];
      await waitOutThrottle();
      await becomeVisible();
      expect(requests()).toEqual(['GET /api/state', 'GET /api/me']);
      expect(boots).toHaveLength(1);
      expect(first().outerHTML).toBe(PLAIN_BRAND);

      srv.calls = [];
      await act(async () => container.querySelector<HTMLButtonElement>('.acctbtn')!.click());
      await click('Sign out');
      expect(requests()).toEqual(['GET /api/calendar', 'POST /api/auth/logout']);
      expect(navSpy.mock.calls).toEqual([['/']]);
    });

    it('signed out: the plain brand and one request, and one more on coming back', async () => {
      await mount('/');
      expect(first().outerHTML).toBe(PLAIN_BRAND);
      await advance(5000);
      expect(requests()).toEqual(['GET /api/me']);
      await becomeVisible();
      expect(requests()).toEqual(['GET /api/me', 'GET /api/me']);
      expect(first().outerHTML).toBe(PLAIN_BRAND);
    });

    it('signing in from another tab and the import of old plans end in the plain brand too', async () => {
      savePendingMigration(migrationPayload());
      await mount('/');
      expect(requests()).toEqual(['GET /api/me']);
      srv.me = 'in';
      srv.calls = [];
      await becomeVisible();
      expect(requests()).toEqual(['GET /api/me', 'GET /api/state']);
      srv.calls = [];
      await click('Add to my account');
      expect(requests()).toEqual(['GET /api/state', 'POST /api/sync', 'GET /api/state', 'GET /api/calendar']);
      expect(first().outerHTML).toBe(PLAIN_BRAND);
    });
  });

  describe('is open', () => {
    const switchButton = () => container.querySelector<HTMLButtonElement>('.topbar .brandsw > button');
    async function pressGallery() {
      await act(async () => switchButton()!.click());
      await act(async () => container.querySelector<HTMLAnchorElement>('.brandsw a[href="/gallery"]')!.click());
      await settle();
    }
    /** The page's markup and requests after a start. React numbers its ids over the whole run. */
    async function startWith(gallery: boolean, path = '/') {
      srv.gallery = gallery;
      srv.calls = [];
      await mount(path);
      await letSyncRun();
      const page = container.innerHTML.replace(/:r\w+:/g, ':r:');
      const got = { page, requests: requests(), brand: container.querySelector('.topbar')!.firstElementChild!.outerHTML };
      reload();
      return got;
    }

    it.each([['signed in', 'in'], ['signed out', 'out']] as const)(
      '%s: the brand is the switch, and nothing else on the page or on the wire is different', async (_, me) => {
        const as = () => {
          localStorage.clear();
          sessionStorage.clear();
          srv.me = me;
          srv.state = snapshotOf(mine());
        };
        as();
        const closed = await startWith(false);
        as();
        const opened = await startWith(true);
        expect(closed.brand).toBe(PLAIN_BRAND);
        expect(opened.brand).toMatch(/^<div class="[^"]*brandsw"><button /);
        expect(opened.page.replace(opened.brand, PLAIN_BRAND)).toBe(closed.page);
        expect(opened.requests).toEqual(closed.requests);
      });

    it('a shared plan has no switch, open or closed', async () => {
      serveShare();
      srv.me = 'in';
      const closed = await startWith(false, `/s/${CODE}`);
      const opened = await startWith(true, `/s/${CODE}`);
      expect(opened).toEqual(closed);
      expect(opened.page).not.toContain('brandsw');
      expect(opened.page).not.toContain('/gallery');
      expect(opened.requests).toEqual([`GET /api/s/${CODE}`]);
    });

    it('opened or closed while the planner is up: the next refocus shows it, without a remount', async () => {
      srv.me = 'in';
      srv.state = snapshotOf(mine());
      await mount('/');
      await letSyncRun();
      expect(switchButton()).toBeNull();
      for (const gallery of [true, false]) {
        srv.gallery = gallery;
        await waitOutThrottle();
        await becomeVisible();
        expect(switchButton() !== null).toBe(gallery);
      }
      expect(first().outerHTML).toBe(PLAIN_BRAND);
      expect(boots).toHaveLength(1);
    });

    it('an unreachable server says nothing about the gallery: the switch stays', async () => {
      srv.me = 'in';
      srv.gallery = true;
      await mount('/');
      await letSyncRun();
      await waitOutThrottle();
      srv.me = 'down';
      await becomeVisible();
      expect(switchButton()).not.toBeNull();
    });

    it('leaving sends the unsaved edits first', async () => {
      srv.me = 'in';
      srv.gallery = true;
      srv.state = snapshotOf(mine());
      let answer!: () => void;
      srv.holdSync = new Promise((r) => { answer = r; });
      await mount('/');
      expect(boots[0]!.engine.hasPending()).toBe(true);
      expect(callsTo('POST', '/api/sync')).toHaveLength(0); // still inside the save's own delay
      await pressGallery();
      expect(callsTo('POST', '/api/sync')).toHaveLength(1);
      expect(navSpy).not.toHaveBeenCalled();
      await act(async () => answer());
      await settle();
      expect(boots[0]!.engine.hasPending()).toBe(false);
      expect(navSpy.mock.calls).toEqual([['/gallery']]);
    });

    it('signed out there is nothing to save, and it leaves at once', async () => {
      srv.gallery = true;
      await mount('/');
      await pressGallery();
      expect(navSpy.mock.calls).toEqual([['/gallery']]);
      expect(requests()).toEqual(['GET /api/me']);
    });

    it('a save without an answer holds it for 3 s', async () => {
      srv.me = 'in';
      srv.gallery = true;
      srv.state = snapshotOf(mine());
      srv.holdSync = new Promise(() => {});
      await mount('/');
      await pressGallery();
      await advance(2_900);
      expect(navSpy).not.toHaveBeenCalled();
      await advance(200);
      expect(navSpy.mock.calls).toEqual([['/gallery']]);
    });
  });
});

describe("Root: the gallery's addresses", () => {
  const requests = () => srv.calls.map((c) => `${c.method} ${c.url}`);
  /** The gallery's code arrives when it does. */
  async function mountAndLoad(path: string) {
    await mount(path);
    await act(async () => { await import('./components/gallery/GalleryApp'); });
    await settle();
  }
  beforeEach(() => {
    srv.auth['GET /api/prefs'] = () => json(200, {});
    srv.auth['GET /api/gallery/access'] = () => json(200, { access: true, owner: false, questions: 0 });
    srv.auth['GET /api/gallery/courses'] = () => json(200, { courses: [] });
    srv.auth['GET /api/gallery/courses/MATH-20D'] = () => json(404, { error: 'not_found' });
  });
  afterEach(() => { document.title = ''; });

  it('/gallery/MATH-20D asks who this is, for their look, for the courses and for this one, and never for the plans', async () => {
    srv.me = 'in';
    srv.gallery = true;
    await mountAndLoad('/gallery/MATH-20D');
    await advance(5000);
    expect(requests().sort()).toEqual([
      'GET /api/gallery/access', 'GET /api/gallery/courses', 'GET /api/gallery/courses/MATH-20D', 'GET /api/me', 'GET /api/prefs',
    ]);
    expect(container.querySelector('.topbar .brand')!.textContent).toBe('TritonPlan · Syllabus Gallery');
    expect(accountPlanner()).not.toBeNull();
    expect(boots).toHaveLength(0);
    expect(window.location.pathname).toBe('/gallery/MATH-20D');
  });

  it.each(['/', '/galleryx', '/x/gallery'])('%s is the planner', async (path) => {
    srv.me = 'in';
    srv.gallery = true;
    await mountAndLoad(path);
    expect(boots).toHaveLength(1);
    expect(callsTo('GET', '/api/state')).toHaveLength(1);
    expect(callsTo('GET', '/api/gallery/access')).toHaveLength(0);
    expect(window.location.pathname).toBe(path);
  });

  it('no gallery: the address becomes / and the planner starts with the account that was read, asked for once', async () => {
    srv.me = 'in';
    srv.state = snapshotOf(mine('Fall schedule'));
    const entries = window.history.length;
    await mountAndLoad('/gallery/MATH-20D?open=1#x');
    expect(window.location.href).toBe(`${window.location.origin}/`);
    expect(window.history.length).toBe(entries);
    expect(container.querySelector('.planswitch__name')?.textContent).toBe('Fall schedule');
    expect(container.querySelector('.brandsw')).toBeNull();
    expect(callsTo('GET', '/api/me')).toHaveLength(1);
    expect(callsTo('GET', '/api/state')).toHaveLength(1);
    // From then on it asks for itself.
    await waitOutThrottle();
    await becomeVisible();
    expect(callsTo('GET', '/api/me')).toHaveLength(2);
  });

  it('no gallery and nobody signed in: the planner under its sign-in card, which leads back to /', async () => {
    await mountAndLoad('/gallery');
    expect(window.location.pathname).toBe('/');
    expect(accountPlanner()).toBeNull();
    expect(dialog()?.querySelector('h2')?.textContent).toBe('Sign in to TritonPlan');
    expect(googleHref()).toBe('/api/auth/google?returnTo=%2F');
    expect(callsTo('GET', '/api/me')).toHaveLength(1);
    expect(callsTo('GET', '/api/state')).toHaveLength(0);
    // Signed in from another tab since.
    srv.me = 'in';
    await becomeVisible();
    expect(accountPlanner()).not.toBeNull();
  });

  it('the server cannot be reached: says so, and Try again opens the page once it is back', async () => {
    srv.me = 'down';
    srv.gallery = true;
    await mountAndLoad('/gallery/MATH-20D');
    expect(text()).toContain("Can't reach the gallery right now.");
    await click('Try again');
    expect(text()).toContain("Can't reach the gallery right now.");
    srv.me = 'in';
    await click('Try again');
    expect(accountPlanner()).not.toBeNull();
    expect(window.location.pathname).toBe('/gallery/MATH-20D');
  });

  describe('a course added at TSS while one is there', () => {
    const course = makeCourse('CSE-100|2026|2', 'CSE-100');
    async function addAtTss() {
      window.dispatchEvent(new MessageEvent('message', {
        data: { source: BRIDGE_SOURCE, type: 'plan-add', version: 1, payload: { course, selectedOptionId: course.options[0]!.id } },
        source: window, origin: window.location.origin,
      }));
      await settle();
    }
    /** The browser goes there. */
    async function visit(path: string) {
      reload();
      window.history.replaceState(null, '', path);
      installBridgeHub();
      await mountAndLoad(path);
    }
    const savedCourses = () => Object.values(srv.state.plans).flatMap((p) => (p.data as NamedPlan).plan.entries.map((e) => e.course.courseCode));
    beforeEach(() => {
      window.history.replaceState(null, '', '/gallery');
      installBridgeHub();
      srv.me = 'in';
      srv.gallery = true;
      srv.state = snapshotOf(mine());
    });

    it('is in the planner that the page leads to, once and for good', async () => {
      await mountAndLoad('/gallery/MATH-20D');
      await addAtTss();
      expect(navSpy.mock.calls).toEqual([['/']]);
      await visit('/');
      await letSyncRun();
      expect(courseCodes()).toEqual(['CSE-8A', 'CSE-100']);
      expect(savedCourses()).toEqual(['CSE-8A', 'CSE-100']);
      // Back, and there again.
      await visit('/gallery/MATH-20D');
      expect(navSpy.mock.calls).toEqual([['/']]);
      await visit('/');
      expect(courseCodes()).toEqual(['CSE-8A', 'CSE-100']);
    });

    it('signed out, the planner shows it; Back does not lead there again, and it is in the plan after signing in', async () => {
      srv.me = 'out';
      await mountAndLoad('/gallery/MATH-20D');
      await addAtTss();
      await visit('/');
      expect(courseCodes()).toEqual(['CSE-100']);
      await visit('/gallery/MATH-20D');
      expect(navSpy.mock.calls).toEqual([['/']]);
      expect(container.querySelector('.received')).toBeNull();
      srv.me = 'in';
      await visit('/');
      await letSyncRun();
      expect(savedCourses()).toEqual(['CSE-8A', 'CSE-100']);
    });

    it('no gallery: one that waited since an earlier page is in the planner that opens here', async () => {
      await mount(`/s/${CODE}`);
      await addAtTss();
      expect(localStorage.getItem(DEFERRED_ADDS_KEY)).not.toBeNull();
      srv.gallery = false;
      await visit('/gallery/MATH-20D');
      expect(courseCodes()).toEqual(['CSE-8A', 'CSE-100']);
      expect(callsTo('GET', '/api/me')).toHaveLength(1);
      expect(navSpy).not.toHaveBeenCalled();
    });

    it('a browser that stores nothing: the planner opens in this page and has it', async () => {
      vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => { throw new Error('blocked'); });
      await mountAndLoad('/gallery/MATH-20D');
      await addAtTss();
      expect(navSpy).not.toHaveBeenCalled();
      await act(async () => container.querySelector<HTMLAnchorElement>('.received a')!.click());
      await settle();
      expect(window.location.pathname).toBe('/');
      expect(courseCodes()).toEqual(['CSE-8A', 'CSE-100']);
      expect(container.querySelector('.brandsw')).not.toBeNull();
    });
  });
});

describe('Root: email links', () => {
  it('/reset#token=abc posts the token and new password to /api/auth/reset', async () => {
    srv.auth['POST /api/auth/reset'] = () => json(200, { ok: true });
    await mount('/reset#token=abc');
    expect(window.location.hash).toBe('');
    expect(window.location.pathname).toBe('/reset');
    expect(text()).toContain('Choose a new password');
    expect(input('password')?.getAttribute('minlength')).toBe('8');
    type(input('password'), 'new password 1');
    type(confirmInput(), 'new password 1');
    await click('Save password');
    expect(callsTo('POST', '/api/auth/reset')[0]?.body).toEqual({ token: 'abc', password: 'new password 1' });
    expect(navSpy).toHaveBeenCalledWith('/');
    expect(callsTo('GET', '/api/me')).toHaveLength(0);
  });

  it('a new password typed differently twice is caught before the reset is sent', async () => {
    srv.auth['POST /api/auth/reset'] = () => json(200, { ok: true });
    await mount('/reset#token=abc');
    type(input('password'), 'new password 1');
    type(confirmInput(), 'new password 2');
    await click('Save password');
    expect(text()).toContain("The passwords don't match.");
    expect(callsTo('POST', '/api/auth/reset')).toHaveLength(0);
    expect(navSpy).not.toHaveBeenCalled();
  });

  it.each([
    [{ error: 'link_expired' }, LINK_EXPIRED],
    [{ error: 'weak_password' }, 'Use at least 8 characters.'],
  ])('a reset answered 400 %j says so', async (answer, copy) => {
    srv.auth['POST /api/auth/reset'] = () => json(400, answer);
    await mount('/reset#token=abc');
    type(input('password'), 'short');
    type(confirmInput(), 'short');
    await click('Save password');
    expect(text()).toContain(copy);
    expect(navSpy).not.toHaveBeenCalled();
  });

  it('/verify#token=… confirms with the password and signs in', async () => {
    srv.auth['POST /api/auth/verify'] = () => json(200, { ok: true });
    await mount('/verify#token=tok');
    expect(window.location.hash).toBe('');
    expect(text()).toContain('Confirm your email');
    expect(text()).toContain('Enter the password you chose when you signed up.');
    expect(input('password')?.getAttribute('minlength')).toBeNull(); // an existing password: no new rule
    expect(confirmInput()).toBeNull(); // nor a second box
    type(input('password'), 'correct horse');
    await click('Confirm and sign in');
    expect(callsTo('POST', '/api/auth/verify')[0]?.body).toEqual({ token: 'tok', password: 'correct horse' });
    expect(navSpy).toHaveBeenCalledWith('/');
    expect(callsTo('GET', '/api/me')).toHaveLength(0);
  });

  it.each([
    [401, { error: 'invalid_credentials' }, "That password doesn't match this sign-up. If you didn't sign up for TritonPlan, you can ignore the email."],
    [400, { error: 'link_expired' }, LINK_EXPIRED],
    [429, { error: 'rate_limited', retryAfter: 600 }, 'Too many attempts. Try again in 10 minutes.'],
  ])('a verify answered %i says so', async (status, answer, copy) => {
    srv.auth['POST /api/auth/verify'] = () => json(status, answer);
    await mount('/verify#token=tok');
    type(input('password'), 'wrong password');
    await click('Confirm and sign in');
    expect(text()).toContain(copy);
    expect(navSpy).not.toHaveBeenCalled();
  });
});

describe('usePlan on a cloud boot', () => {
  it('usePlan writes edits through the engine, not localStorage', async () => {
    const boot = makeTestBoot({ terms: mine() });
    let api!: ReturnType<typeof usePlan>;
    function Probe() {
      api = usePlan(boot);
      return null;
    }
    container = document.createElement('div');
    document.body.appendChild(container);
    root = createRoot(container);
    await act(async () => root!.render(<Probe />));
    act(() => api.addCourse(makeCourse('CSE-100|2026|2', 'CSE-100')));
    await act(() => boot.engine.flush());
    const puts = boot.sent.flat().filter((o): o is Extract<SyncOp, { op: 'putPlan' }> => o.op === 'putPlan');
    expect(puts.some((o) => (o.data as NamedPlan).plan.entries.some((e) => e.course.id === 'CSE-100|2026|2'))).toBe(true);
    expect(localStorage.getItem('triton-planner:terms:v1')).toBeNull();
    expect(localStorage.getItem('triton-planner:pool:v1')).toBeNull();
    boot.engine.dispose();
  });

  describe('extension course pushes', () => {
    const C = { ...makeCourse('CSE-100|2026|2', 'CSE-100'), capturedAt: '2026-10-01T00:00:00.000Z' };
    const D = { ...makeCourse('MATH-18|2026|2', 'MATH-18'), capturedAt: '2026-10-01T00:00:00.000Z' };
    const entry = (c: typeof C) => ({ course: c, selectedOptionId: c.options[0]!.id, color: '120' });
    const terms = (): TermsState => ({
      version: 1,
      activeTermKey: '2026|2',
      terms: {
        '2026|2': {
          term: FA,
          plans: {
            activeId: 'plan-1',
            plans: [
              { id: 'plan-1', name: 'One', plan: { ...makePlan(), entries: [entry(C)] }, createdAt: 'c', updatedAt: 'u', browsed: [C.id, D.id] },
              { id: 'plan-2', name: 'Two', plan: { ...makePlan(), entries: [entry(D)] }, createdAt: 'c', updatedAt: 'u', browsed: [D.id] },
            ],
          },
        },
      },
    });
    const push = (payload: unknown[]) =>
      act(async () => {
        window.dispatchEvent(new MessageEvent('message', {
          data: { source: BRIDGE_SOURCE, type: 'courses', version: 1, payload },
          source: window,
          origin: window.location.origin,
        }));
      });

    async function start() {
      const boot = makeTestBoot({ terms: terms(), pool: [C, D] });
      let api!: ReturnType<typeof usePlan>;
      function Probe() {
        api = usePlan(boot);
        return null;
      }
      container = document.createElement('div');
      document.body.appendChild(container);
      root = createRoot(container);
      await act(async () => root!.render(<Probe />));
      await act(() => boot.engine.flush()); // whatever the first render had to save (the dev sample pool)
      const setTerms = vi.spyOn(boot.engine, 'setTerms');
      return { boot, setTerms, api: () => api, sentBefore: boot.sent.length };
    }

    it('an identical push (every planner load re-sends the capture) changes no state and sends nothing', async () => {
      const t = await start();
      const plansBefore = t.api().plans;
      await push([structuredClone(C), structuredClone(D)]);
      await act(() => t.boot.engine.flush());
      expect(t.setTerms).not.toHaveBeenCalled(); // the terms state kept its reference
      expect(t.api().plans).toBe(plansBefore);
      expect(t.boot.sent.length).toBe(t.sentBefore);
      t.boot.engine.dispose();
    });

    it('a real seat change updates exactly the plan holding that course', async () => {
      const t = await start();
      const fresh = { ...structuredClone(C), options: C.options.map((o) => ({ ...o, seatsAvailable: 5, limit: 100 })) };
      await push([fresh, structuredClone(D)]);
      await act(() => t.boot.engine.flush());
      const ops = t.boot.sent.slice(t.sentBefore).flat();
      const puts = ops.filter((o): o is Extract<SyncOp, { op: 'putPlan' }> => o.op === 'putPlan');
      expect(puts.map((o) => o.planId)).toEqual(['plan-1']);
      expect((puts[0]!.data as NamedPlan).plan.entries[0]!.course.options[0]!.seatsAvailable).toBe(5);
      expect(ops.some((o) => o.op === 'putCourses' && o.courses.length === 1 && o.courses[0]!.id === C.id)).toBe(true);
      t.boot.engine.dispose();
    });
  });

  it('appointment times pushed by the extension save through the engine', async () => {
    const boot = makeTestBoot({ terms: mine() });
    let appt: ApptTimes[] = [];
    function Probe() {
      appt = useApptTimes(boot);
      return null;
    }
    container = document.createElement('div');
    document.body.appendChild(container);
    root = createRoot(container);
    await act(async () => root!.render(<Probe />));
    const incoming = [{
      academicYear: '2026', academicSession: '2', yearText: '2026/2027', sessionText: 'Fall Quarter',
      capturedAt: '2026-10-01T00:00:00Z', windows: [],
    }];
    await act(async () => {
      window.dispatchEvent(new MessageEvent('message', {
        data: { source: BRIDGE_SOURCE, type: 'appt-times', version: 1, payload: incoming },
        source: window,
        origin: window.location.origin,
      }));
    });
    expect(appt).toEqual(incoming);
    await act(() => boot.engine.flush());
    expect(boot.sent.flat()).toContainEqual({ op: 'putAppt', data: incoming });
    expect(localStorage.getItem('triton-planner:appt:v1')).toBeNull();
    boot.engine.dispose();
  });
});

describe('Root: moving plans from the old site', () => {
  const pending = migrationPayload;

  it('a signed-out visit to /migrate with a pending payload asks to sign in and returns to /', async () => {
    savePendingMigration(pending());
    await mount('/migrate');
    expect(text()).toContain('Sign in to finish moving your plans');
    // Not /migrate: if the payload is gone by then (imported in another tab), /migrate would wait for the
    // old site forever. Any path picks up a payload that is still pending.
    const google = [...container.querySelectorAll('a')].find((a) => a.textContent?.includes('Continue with Google'));
    expect(google?.getAttribute('href')).toBe('/api/auth/google?returnTo=%2F');
    expect(accountPlanner()).toBeNull();
    expect(loadPendingMigration()).not.toBeNull();
  });

  it('/migrate without a pending payload waits for the old site, even signed out', async () => {
    await mount('/migrate');
    expect(text()).toContain('Moving your plans from the old TritonPlan…');
    expect(input('email')).toBeNull();
  });

  it('signed in with a pending payload: confirm first, then the planner with a flash and a clean URL', async () => {
    srv.me = 'in';
    srv.state = snapshotOf();
    savePendingMigration(pending());
    await mount('/migrate');
    expect(text()).toContain('We found 1 plan in 1 term from the old TritonPlan.');
    expect(accountPlanner()).toBeNull();
    await click('Add to my account');
    expect(accountPlanner()).not.toBeNull();
    expect(text()).toContain('Moved 1 plan to your account.');
    expect(loadPendingMigration()).toBeNull();
    expect(window.location.pathname).toBe('/');
    expect(Object.keys(srv.state.plans)).toEqual(['plan-1']);
  });

  it('Not now enters the planner and keeps the payload for the next load', async () => {
    srv.me = 'in';
    srv.state = snapshotOf();
    savePendingMigration(pending());
    await mount('/');
    await click('Not now');
    expect(accountPlanner()).not.toBeNull();
    expect(loadPendingMigration()).not.toBeNull();
  });

  it('after a successful import no confirm button is clickable while the fresh state loads', async () => {
    srv.me = 'in';
    srv.state = snapshotOf();
    savePendingMigration(pending());
    await mount('/migrate');
    const realFetch = globalThis.fetch;
    let gets = 0;
    let release!: () => void;
    const held = new Promise<void>((r) => { release = r; });
    vi.stubGlobal('fetch', vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      // Counted from here: #1 is the import's own refresh, #2 is the planner's boot (held).
      if (String(input) === '/api/state' && ++gets === 2) await held;
      return realFetch(input, init);
    }));
    await click('Add to my account');
    expect(gets).toBe(2);
    expect(container.querySelectorAll('button')).toHaveLength(0);
    await act(async () => release());
    await settle();
    expect(accountPlanner()).not.toBeNull();
  });

  it('Not now after a half-applied import boots from the server state, first batch included', async () => {
    srv.me = 'in';
    srv.state = snapshotOf();
    savePendingMigration(pending());
    await mount('/migrate');
    const realFetch = globalThis.fetch;
    let failed = false;
    vi.stubGlobal('fetch', vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const r = await realFetch(input, init);
      // The server commits, but the answer is lost: the student sees a failure.
      if (String(input) === '/api/sync' && !failed) { failed = true; return json(500, { error: 'boom' }); }
      return r;
    }));
    await click('Add to my account');
    expect(text()).toContain("Couldn't add your plans. Please try again.");
    await click('Not now');
    expect(accountPlanner()).not.toBeNull();
    expect(text()).toContain('Old plan');
    expect(loadPendingMigration()).not.toBeNull();
  });

  it('a sign-in notice survives while a migration is pending', async () => {
    savePendingMigration(pending());
    await mount('/?auth=google-failed');
    expect(text()).toContain('Sign in to finish moving your plans');
    expect(text()).toContain("Google sign-in didn't finish. Please try again.");
  });

  it('?handoff=1 with an opener replaces a stale pending payload and is stripped from the URL', async () => {
    savePendingMigration(pending());
    const frame = document.body.appendChild(document.createElement('iframe'));
    const opener = frame.contentWindow!;
    (opener as unknown as { postMessage: unknown }).postMessage = vi.fn();
    Object.defineProperty(window, 'opener', { configurable: true, value: opener });
    try {
      await mount('/migrate?handoff=1');
      expect(text()).toContain('Moving your plans from the old TritonPlan…');
      expect(window.location.search).toBe('');
      const fresh: MigrationPayload = { ...pending(), exportedAt: '2026-11-01T00:00:00.000Z' };
      await act(async () => {
        window.dispatchEvent(new MessageEvent('message', { data: { type: 'tp-migrate-payload', payload: fresh }, origin: OLD_SITE_ORIGIN, source: opener }));
      });
      await settle();
      expect(loadPendingMigration()?.exportedAt).toBe('2026-11-01T00:00:00.000Z');
      expect(text()).toContain('Sign in to finish moving your plans');
    } finally {
      Object.defineProperty(window, 'opener', { configurable: true, value: null });
      frame.remove();
    }
  });
});
