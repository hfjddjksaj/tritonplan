import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import type { PlanState } from '@triton/shared';
import App from './App';
import { makeTestBoot } from './test/boot';
import { BRIDGE_SOURCE, resetBridgeHubForTests } from './lib/bridge';
import { makeGuestBoot, type CloudBoot } from './lib/cloud/boot';
import { clearRmpCache } from './lib/cloud/api';
import { nav } from './lib/nav';
import { resetLocalAppearanceForTests } from './lib/skins/local';
import { createPrefsStore } from './lib/skins/store';
import { makeCourse, makePlan } from './lib/fixtures';
import { termKey } from './lib/terms';
import type { TermsState } from './lib/terms-state';
import { fakeMapLibreModule } from './test/fake-maplibre';
vi.mock('maplibre-gl', () => fakeMapLibreModule);
import { menuOptions, menuPick, menuSelects, menuShown } from './test/menu-select';

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

describe('App → campus map', () => {
  let container: HTMLDivElement;
  let root: Root;
  let boot: ReturnType<typeof makeTestBoot>;
  beforeEach(() => {
    boot = makeTestBoot();
    localStorage.clear();
    container = document.createElement('div');
    document.body.appendChild(container);
    root = createRoot(container);
  });
  afterEach(() => {
    act(() => root.unmount());
    container.remove();
    boot.engine.dispose();
  });

  it('opens the map on the view the planner is showing', async () => {
    await act(async () => {
      root.render(<App boot={boot} />);
    });
    const finals = [...container.querySelectorAll('.toolbar [role="tab"]')].find((b) =>
      b.textContent?.includes('Finals'),
    ) as HTMLButtonElement;
    await act(async () => finals.click());
    const mapBtn = [...container.querySelectorAll('button')].find((b) => b.textContent?.trim() === 'Map') as HTMLButtonElement;
    await act(async () => mapBtn.click());
    // CampusMap is code-split (React.lazy + Suspense), so the island arrives a few
    // ticks after the click rather than in the same flush — pump until it lands.
    for (let i = 0; i < 400 && !container.querySelector('.campusmap__island'); i++) {
      await act(async () => {
        await new Promise((r) => setTimeout(r, 10));
      });
    }
    const island = container.querySelector('.campusmap__island')!;
    expect(island).not.toBeNull();
    const selected = [...island.querySelectorAll('[role="tab"]')].map((t) => t.getAttribute('aria-selected'));
    expect(selected).toEqual(['false', 'false', 'true']);
  });

  it('installs the unload guard once per boot and removes it on unmount', async () => {
    const add = vi.spyOn(window, 'addEventListener');
    const remove = vi.spyOn(window, 'removeEventListener');
    const count = (spy: typeof add) => spy.mock.calls.filter((c) => c[0] === 'beforeunload').length;
    await act(async () => {
      root.render(<App boot={boot} />);
    });
    expect(count(add)).toBe(1);
    act(() => root.unmount());
    expect(count(remove)).toBe(1);
    root = createRoot(container); // afterEach unmounts this one
    vi.restoreAllMocks();
  });
});

describe("App → the map's term button", () => {
  let container: HTMLDivElement;
  let root: Root;
  let boot: ReturnType<typeof makeTestBoot>;

  /** Fall 2026 with a course, and Winter 2026 (the term after it) with one too. */
  function account(): TermsState {
    const fall = makePlan();
    const winterCourse = makeCourse('CSE-12|2026|3', 'CSE-12');
    const winter: PlanState = {
      version: 1,
      term: { year: '2026', period: '3', label: 'Winter 2026' },
      entries: [{ course: winterCourse, selectedOptionId: winterCourse.options[0]!.id }],
    };
    const ws = (plan: PlanState, id: string) => ({
      term: plan.term,
      plans: { activeId: id, plans: [{ id, name: 'Plan', plan, createdAt: 'c', updatedAt: 'u', browsed: [] }] },
    });
    return { version: 1, activeTermKey: '2026|3', terms: { '2026|2': ws(fall, 'f'), '2026|3': ws(winter, 'w') } };
  }
  const termChip = () => container.querySelector('.topbar__term-label')?.textContent ?? '';

  beforeEach(() => {
    localStorage.clear();
    clearRmpCache();
    // Both terms are live: Fall 2026 archives on Dec 20, so the planner opens on the newest, Winter.
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date('2026-11-06T20:00:00Z'));
    vi.stubGlobal('fetch', vi.fn(async () => new Response(JSON.stringify({ results: [] }), { status: 200 })));
    boot = makeTestBoot({ terms: account() });
    container = document.createElement('div');
    document.body.appendChild(container);
    root = createRoot(container);
  });
  afterEach(() => {
    act(() => root.unmount());
    container.remove();
    boot.engine.dispose();
    vi.unstubAllGlobals();
    vi.useRealTimers();
  });

  it('opens on the planner’s term, offers the account’s others, and switching leaves the planner alone', async () => {
    await act(async () => root.render(<App boot={boot} />));
    expect(termChip()).toContain('Winter 2026');
    const mapBtn = [...container.querySelectorAll('button')].find((b) => b.textContent?.trim() === 'Map')!;
    await act(async () => mapBtn.click());
    const termButton = () =>
      container.querySelector<HTMLButtonElement>('.campusmap__cluster button[aria-haspopup="listbox"]');
    for (let i = 0; i < 400 && !termButton(); i++) {
      await act(async () => {
        await new Promise((r) => setTimeout(r, 10));
      });
    }
    const b = termButton()!;
    expect(menuShown(b)).toBe('Winter 2026');
    expect(menuOptions(b).map((o) => o.label)).toEqual(['Fall 2026', 'Winter 2026']);
    menuPick(b, '2026|2');
    expect(menuShown(termButton()!)).toBe('Fall 2026');
    expect(termChip()).toContain('Winter 2026');
  });
});

describe('App → extension update note', () => {
  const NOTE =
    'After the TritonPlan extension updates, Chrome may switch it off until you allow its new site. ' +
    'If the + TritonPlan button disappears from TSS, open chrome://extensions and turn TritonPlan back on.';
  const KEY = 'triton-planner:ext-update-note:v1';
  let container: HTMLDivElement;
  let root: Root;
  let boot: ReturnType<typeof makeTestBoot>;
  beforeEach(() => {
    boot = makeTestBoot();
    localStorage.clear();
    container = document.createElement('div');
    document.body.appendChild(container);
  });
  afterEach(() => {
    act(() => root.unmount());
    container.remove();
    boot.engine.dispose();
  });
  async function mount() {
    root = createRoot(container);
    await act(async () => root.render(<App boot={boot} />));
  }

  it('shows once per browser until dismissed', async () => {
    await mount();
    expect(container.textContent).toContain(NOTE);
    const dismiss = [...container.querySelectorAll('button')].find((b) => b.textContent?.trim() === 'Dismiss')!;
    await act(async () => dismiss.click());
    expect(container.textContent).not.toContain(NOTE);
    expect(localStorage.getItem(KEY)).not.toBeNull();
    act(() => root.unmount());
    await mount(); // the next sign-in on this browser
    expect(container.textContent).not.toContain(NOTE);
  });

  it('is not shown signed out: a new visitor never had the old extension', async () => {
    root = createRoot(container);
    await act(async () => root.render(<App boot={makeGuestBoot()} onSignIn={() => {}} />));
    expect(container.querySelector('.app')).not.toBeNull();
    expect(container.textContent).not.toContain(NOTE);
  });

  it('is still shown when the browser cannot remember the dismissal', async () => {
    vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
      throw new Error('blocked');
    });
    try {
      await mount();
      expect(container.textContent).toContain(NOTE);
    } finally {
      vi.restoreAllMocks();
    }
  });
});

describe('App → appearance settings', () => {
  let container: HTMLDivElement;
  let root: Root;
  beforeEach(() => {
    localStorage.clear();
    vi.stubGlobal('fetch', vi.fn(async () => new Response('{}', { status: 200 })));
    container = document.createElement('div');
    document.body.appendChild(container);
    root = createRoot(container);
  });
  afterEach(() => {
    act(() => root.unmount());
    container.remove();
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
    resetLocalAppearanceForTests(); // one of these signs out
  });
  const toast = () => container.querySelector('.toast');

  it('says so when they could not be saved, without the tick a finished action gets', async () => {
    const boot = { ...makeTestBoot(), prefs: createPrefsStore({ initial: null, send: async () => false }) };
    await act(async () => root.render(<App boot={boot} />));
    expect(toast()).toBeNull();
    boot.prefs.set({ skin: 'off' });
    await act(() => boot.prefs.flush());
    expect(toast()?.textContent?.trim()).toBe("Couldn't save your appearance settings. Try again.");
    expect(toast()?.querySelector('.toast__check')).toBeNull();
    boot.engine.dispose();
  });

  it('hiding the page sends a setting still waiting to go out; showing it does not, nor does a page that is gone', async () => {
    const visibility = vi.spyOn(document, 'visibilityState', 'get');
    const pageIs = (state: DocumentVisibilityState) => act(async () => {
      visibility.mockReturnValue(state);
      document.dispatchEvent(new Event('visibilitychange'));
    });
    const boot = makeTestBoot({ prefs: { skin: 'winter' } });
    await act(async () => root.render(<App boot={boot} />));
    act(() => boot.prefs.set({ skin: 'spring' }));
    await pageIs('visible');
    expect(boot.sentPrefs).toEqual([]);
    await pageIs('hidden'); // a reload, a closed tab, a phone put away: often the last a page hears
    expect(boot.sentPrefs).toEqual([{ skin: 'spring' }]);
    expect(boot.prefs.hasPending()).toBe(false);

    act(() => root.unmount());
    root = createRoot(container);
    boot.prefs.set({ skin: 'off' });
    await pageIs('hidden');
    expect(boot.sentPrefs).toHaveLength(1);
    boot.prefs.dispose();
    boot.engine.dispose();
  });

  it('signing out saves a setting still waiting to go out, along with the plans', async () => {
    const assign = vi.spyOn(nav, 'assign').mockImplementation(() => {});
    const boot = makeTestBoot({ prefs: { skin: 'winter' } });
    await act(async () => root.render(<App boot={boot} />));
    await act(async () => container.querySelector<HTMLButtonElement>('.acctbtn')!.click());
    const flushPlans = vi.spyOn(boot.engine, 'flush');
    boot.prefs.set({ glassBlur: 9 });
    const signOut = [...container.querySelectorAll('button')].find((b) => b.textContent?.trim() === 'Sign out')!;
    await act(async () => {
      signOut.click();
      for (let i = 0; i < 40 && assign.mock.calls.length === 0; i++) await new Promise((r) => setTimeout(r, 5));
    });
    expect(assign).toHaveBeenCalledWith('/');
    expect(boot.sentPrefs).toEqual([{ glassBlur: 9 }]);
    expect(flushPlans).toHaveBeenCalledTimes(1);
    boot.engine.dispose();
  });
});

describe('App → the Appearance dialog', () => {
  let container: HTMLDivElement;
  let root: Root;
  let boot: ReturnType<typeof makeTestBoot>;
  beforeEach(() => {
    localStorage.clear();
    vi.stubGlobal('fetch', vi.fn(async () => new Response('{}', { status: 200 })));
    // jsdom lays nothing out: every box is this large, so that there is room for a scene.
    vi.stubGlobal('ResizeObserver', class {
      constructor(private report: ResizeObserverCallback) {}
      observe() { this.report([{ contentRect: { width: 1002, height: 729 } } as ResizeObserverEntry], this as unknown as ResizeObserver); }
      unobserve() {}
      disconnect() {}
    });
    boot = makeTestBoot({ prefs: { skin: 'winter' } });
    container = document.createElement('div');
    document.body.appendChild(container);
    root = createRoot(container);
  });
  afterEach(() => {
    act(() => root.unmount());
    container.remove();
    boot.prefs.dispose();
    boot.engine.dispose();
    vi.unstubAllGlobals();
  });

  const landmark = () => container.querySelector<HTMLButtonElement>('.skinlayer__mark');
  /** The scene's art arrives when it does. */
  async function drawn() {
    for (let i = 0; i < 400 && !landmark(); i++) await act(() => new Promise<void>((r) => { setTimeout(r, 5); }));
    expect(landmark()).not.toBeNull();
  }
  const dialogs = () => [...document.body.querySelectorAll<HTMLElement>('[role="dialog"]')];
  const escape = () => act(() => { window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' })); });
  const pick = (skin: string) => menuPick(menuSelects(dialogs()[0])[0]!, skin);

  it('opens from the account menu and from the landmark, and is the same one', async () => {
    await act(async () => root.render(<App boot={boot} />));
    await drawn();
    expect(dialogs()).toEqual([]);

    await act(async () => container.querySelector<HTMLButtonElement>('.acctbtn')!.click());
    await act(async () => [...container.querySelectorAll('button')].find((b) => b.textContent?.trim() === 'Appearance')!.click());
    expect(dialogs().map((d) => d.getAttribute('aria-label'))).toEqual(['Appearance']);
    const fromMenu = dialogs()[0]!.textContent;
    escape();
    expect(dialogs()).toEqual([]);

    act(() => landmark()!.click());
    expect(dialogs().map((d) => d.getAttribute('aria-label'))).toEqual(['Appearance']);
    expect(dialogs()[0]!.textContent).toBe(fromMenu);
    act(() => landmark()!.click()); // it has the focus: Enter presses it again
    expect(dialogs()).toHaveLength(1);
    act(() => dialogs()[0]!.querySelector<HTMLButtonElement>('[aria-label="Close"]')!.click());
    expect(dialogs()).toEqual([]);
  });

  it('stays open while the skins behind it come and go, the landmark it was opened from included', async () => {
    await act(async () => root.render(<App boot={boot} />));
    await drawn();
    const pressed = landmark()!;
    act(() => pressed.click());
    pick('spring');
    expect(pressed.isConnected).toBe(false);
    expect(dialogs()).toHaveLength(1);
    pick('off');
    expect(container.querySelector('.skinlayer')).toBeNull();
    expect(dialogs()).toHaveLength(1);
    pick('winter');
    await drawn();
    expect(dialogs()).toHaveLength(1);
    escape();
    expect(dialogs()).toEqual([]);
    expect(boot.prefs.get()).toEqual({ skin: 'winter' });
  });
});

describe('App → what is new', () => {
  let container: HTMLDivElement;
  let root: Root;
  beforeEach(() => {
    localStorage.clear();
    sessionStorage.clear();
    resetBridgeHubForTests();
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date(2026, 11, 28, 12));
    vi.stubGlobal('fetch', vi.fn(async () => new Response('{}', { status: 200 })));
    container = document.createElement('div');
    document.body.appendChild(container);
    root = createRoot(container);
  });
  afterEach(() => {
    act(() => root.unmount());
    container.remove();
    vi.unstubAllGlobals();
    vi.useRealTimers();
  });

  const dialogs = () => [...document.body.querySelectorAll<HTMLElement>('[role="dialog"]')].map((d) => d.getAttribute('aria-label'));
  const press = (label: string) =>
    act(async () => [...document.body.querySelectorAll('button')].find((b) => b.textContent?.trim() === label)!.click());
  let mounts = 0;
  const mount = (boot: CloudBoot, gallery = false) =>
    act(async () => root.render(<App key={++mounts} boot={boot} gallery={gallery} />)); // never the App before it
  const how = () => document.body.querySelector('.news__how')?.textContent;
  const button = (name: string) =>
    [...document.body.querySelectorAll<HTMLButtonElement>('[role="dialog"] button')].find((b) => (b.getAttribute('aria-label') ?? b.textContent) === name);
  const key = (init: KeyboardEventInit) => act(() => { window.dispatchEvent(new KeyboardEvent('keydown', init)); });
  const SKINS = 'Skins are here';
  const GALLERY = 'The Syllabus Gallery is open';
  const leave = (boot: CloudBoot) => { boot.prefs.dispose(); boot.engine.dispose(); };

  it('shows on signing in, and never again to an account that has closed it', async () => {
    const boot = makeTestBoot();
    await mount(boot);
    expect(dialogs()).toEqual(['Skins are here']);
    expect(button('Next')).toBeUndefined(); // without a gallery it is the only page
    expect(how())
      .toBe('To pick another skin or turn it off, click your account S at the top right, then  Appearance.');
    await press('Got it');
    expect(dialogs()).toEqual([]);
    await boot.prefs.flush();
    expect(boot.sentPrefs).toEqual([{ news: 'skins' }]);
    leave(boot);

    const elsewhere = makeTestBoot({ prefs: boot.prefs.get() }); // another device, the same account
    await mount(elsewhere);
    expect(dialogs()).toEqual([]);
    leave(elsewhere);
  });

  it('with a gallery it has a second page, by the arrows on it and by those of the keyboard', async () => {
    const boot = makeTestBoot();
    await mount(boot, true);
    expect(dialogs()).toEqual([SKINS]);
    expect(button('Previous')!.getAttribute('aria-disabled')).toBe('true');
    act(() => button('Previous')!.click());
    expect(dialogs()).toEqual([SKINS]);
    act(() => button(`Next: ${GALLERY}`)!.click());
    expect(dialogs()).toEqual([GALLERY]);
    expect(how()).toBe('To open it, click  TritonPlan at the top left, then  Syllabus Gallery.');
    expect(button('Open Appearance')).toBeUndefined();
    expect(button('Next')!.getAttribute('aria-disabled')).toBe('true');
    key({ key: 'ArrowRight' });
    expect(dialogs()).toEqual([GALLERY]);
    key({ key: 'ArrowLeft', altKey: true }); // the browser's Back
    expect(dialogs()).toEqual([GALLERY]);
    key({ key: 'ArrowLeft' });
    expect(dialogs()).toEqual([SKINS]);
    expect(boot.prefs.get()).toEqual({});
    leave(boot);
  });

  it('closed on either page it does not come back, on this device or another', async () => {
    const boot = makeTestBoot();
    await mount(boot, true);
    await press('Got it');
    expect(dialogs()).toEqual([]);
    expect(boot.prefs.get()).toEqual({ news: 'gallery' });
    leave(boot);
    for (const gallery of [true, false]) {
      const elsewhere = makeTestBoot({ prefs: { news: 'gallery' } });
      await mount(elsewhere, gallery);
      expect(dialogs()).toEqual([]);
      leave(elsewhere);
    }
  });

  it('who has closed the skins’ hears of the gallery, and can leaf back', async () => {
    const boot = makeTestBoot({ prefs: { news: 'skins' } });
    await mount(boot, true);
    expect(dialogs()).toEqual([GALLERY]);
    act(() => button(`Previous: ${SKINS}`)!.click());
    expect(dialogs()).toEqual([SKINS]);
    leave(boot);
  });

  it('Open the gallery saves that it was seen, and goes there', async () => {
    const assign = vi.spyOn(nav, 'assign').mockImplementation(() => {});
    const boot = makeTestBoot({ prefs: { news: 'skins' } });
    await mount(boot, true);
    await press('Open the gallery');
    expect(dialogs()).toEqual([]);
    expect(boot.sentPrefs).toEqual([{ news: 'gallery' }]);
    expect(assign.mock.calls).toEqual([['/gallery']]);
    assign.mockRestore();
    leave(boot);
  });

  it('Open Appearance closes it and opens the settings', async () => {
    const boot = makeTestBoot();
    await mount(boot);
    await press('Open Appearance');
    expect(dialogs()).toEqual(['Appearance']);
    expect(boot.prefs.get()).toEqual({ news: 'skins' });
    act(() => { window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' })); });
    expect(dialogs()).toEqual([]);
    leave(boot);
  });

  it('stays closed when that could not be saved, and does not call it a lost setting', async () => {
    const boot = { ...makeTestBoot(), prefs: createPrefsStore({ initial: null, send: async () => false }) };
    await mount(boot);
    await press('Got it');
    await act(() => boot.prefs.flush());
    expect(dialogs()).toEqual([]);
    expect(container.querySelector('.toast')).toBeNull();
    leave(boot);
  });

  it('is not shown signed out, nor from February on', async () => {
    await mount(makeGuestBoot());
    expect(dialogs()).toEqual([]);
    vi.setSystemTime(new Date(2027, 1, 1, 9));
    const boot = makeTestBoot();
    await mount(boot);
    expect(dialogs()).toEqual([]);
    leave(boot);
  });

  it('waits while a course from TSS asks which plan it goes to', async () => {
    const plan = makePlan();
    const term = plan.term;
    const at = '2026-12-28T12:00:00.000Z';
    const saved = (id: string) => ({ id, name: id, plan, createdAt: at, updatedAt: at, browsed: [] });
    const key = termKey(term);
    const terms: TermsState = {
      version: 1, activeTermKey: key, terms: { [key]: { term, plans: { activeId: 'a', plans: [saved('a'), saved('b')] } } },
    };
    vi.setSystemTime(new Date(2026, 10, 28, 12)); // the fixtures are Fall 2026, which December archives
    const boot = makeTestBoot({ terms });
    await mount(boot);
    expect(dialogs()).toEqual(['Skins are here']);
    await act(async () => {
      window.dispatchEvent(new MessageEvent('message', {
        source: window, origin: window.location.origin,
        data: { source: BRIDGE_SOURCE, type: 'plan-add', version: 1, payload: { course: makeCourse('MATH-31'), selectedOptionId: 'MATH-31-opt' } },
      }));
    });
    expect(dialogs()).toHaveLength(1);
    expect(dialogs()).not.toContain('Skins are here');
    act(() => { window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' })); });
    expect(dialogs()).toEqual(['Skins are here']);
    leave(boot);
  });
});

describe('App → a teacher on the calendar', () => {
  let container: HTMLDivElement;
  let root: Root;
  let boot: ReturnType<typeof makeTestBoot>;

  /** One course, section P-002 chosen, its lecture on Mondays taught by Leo Porter. */
  function account(): TermsState {
    const course = makeCourse('CSE-8A|2026|2', 'CSE-8A');
    const lecture = (id: string, who: string) => ({
      id, type: 'LE', typeText: 'Lecture', sectionCode: 'A00', instructors: [who], unscheduled: false, rawSched: '',
      meetings: [{ days: ['Mon' as const], start: '11:00', end: '11:50', modality: 'In Person', building: 'Center Hall', room: '109' }],
    });
    course.options = [
      { id: 'o1', code: 'P-001', enrollCode: 'o1', components: [lecture('E1', 'Ada Lovelace')] },
      { id: 'o2', code: 'P-002', enrollCode: 'o2', components: [lecture('E2', 'Leo Porter')] },
    ];
    const plan: PlanState = { version: 1, term: course.term, entries: [{ course, selectedOptionId: 'o2' }] };
    return {
      version: 1,
      activeTermKey: '2026|2',
      terms: { '2026|2': { term: course.term, plans: { activeId: 'p', plans: [{ id: 'p', name: 'Plan', plan, createdAt: 'c', updatedAt: 'u', browsed: [] }] } } },
    };
  }

  beforeEach(() => {
    localStorage.clear();
    clearRmpCache();
    // Fall 2026 is still open (it archives on Dec 20), so the planner opens on it.
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date('2026-11-06T20:00:00Z'));
    vi.stubGlobal('fetch', vi.fn(async () => new Response(JSON.stringify({ results: [] }), { status: 200 })));
    boot = makeTestBoot({ terms: account() });
    container = document.createElement('div');
    document.body.appendChild(container);
    root = createRoot(container);
  });
  afterEach(() => {
    act(() => root.unmount());
    container.remove();
    boot.engine.dispose();
    vi.unstubAllGlobals();
    vi.useRealTimers();
  });

  it("opens the course's ratings dialog, the plan's section marked", async () => {
    await act(async () => root.render(<App boot={boot} />));
    const link = container.querySelector<HTMLButtonElement>('.cal-canvas button.block__instr--link')!;
    expect(link.textContent).toBe('Leo Porter');
    await act(async () => link.click());
    const dialog = document.body.querySelector('[role="dialog"][aria-label="Rate My Professors — CSE-8A"]')!;
    expect(dialog).not.toBeNull();
    expect(dialog.textContent).toContain('Your section, P-002, is taught by Leo Porter.');
    expect([...dialog.querySelectorAll('.rmp__link')].map((n) => n.textContent)).toEqual(['Ada Lovelace', 'Leo Porter']);
    await act(async () => dialog.querySelector<HTMLButtonElement>('.mappop__close')!.click());
    expect(document.body.querySelector('.rmp')).toBeNull();
  });
});

describe("App → the next term's enrollment bar", () => {
  const OPEN = 'Winter 2026 enrollment is open';
  let container: HTMLDivElement;
  let root: Root;
  let boot: ReturnType<typeof makeTestBoot> | null;

  /** Fall 2026 with a planned course, and no Winter yet. */
  function fallAccount(): TermsState {
    const plan = makePlan();
    return {
      version: 1,
      activeTermKey: '2026|2',
      terms: { '2026|2': { term: plan.term, plans: { activeId: 'p', plans: [{ id: 'p', name: 'Plan', plan, createdAt: 'c', updatedAt: 'u', browsed: [] }] } } },
    };
  }
  const bar = () => [...container.querySelectorAll('.received--active')].find((n) => n.textContent?.includes(OPEN)) ?? null;
  const termChip = () => container.querySelector('.topbar__term-label')?.textContent ?? '';

  beforeEach(() => {
    localStorage.clear();
    sessionStorage.clear();
    clearRmpCache();
    // Winter 2026 enrollment opened on Nov 5; Fall 2026 is not over until Dec 20.
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date('2026-11-06T20:00:00Z'));
    vi.stubGlobal('fetch', vi.fn(async () => new Response(JSON.stringify({ results: [] }), { status: 200 })));
    boot = null;
    container = document.createElement('div');
    document.body.appendChild(container);
    root = createRoot(container);
  });
  afterEach(() => {
    act(() => root.unmount());
    container.remove();
    boot?.engine.dispose();
    sessionStorage.clear();
    vi.unstubAllGlobals();
    vi.useRealTimers();
  });

  it('shows on a Fall-with-courses account; its button creates Winter, opens it and the bar goes', async () => {
    boot = makeTestBoot({ terms: fallAccount() });
    await act(async () => root.render(<App boot={boot!} />));
    expect(termChip()).toContain('Fall 2026');
    const shown = bar();
    expect(shown).not.toBeNull();
    const create = [...shown!.querySelectorAll('button')].find((b) => b.textContent?.trim() === 'Create Winter 2026')!;
    await act(async () => create.click());
    expect(bar()).toBeNull();
    expect(termChip()).toContain('Winter 2026');
  });

  it('is not shown signed out: the guest bar is', async () => {
    // Even with a Fall plan on screen and no Winter, which would show it to a signed-in student.
    await act(async () => root.render(<App boot={{ ...makeGuestBoot(), terms: fallAccount() }} onSignIn={() => {}} />));
    expect(termChip()).toContain('Fall 2026');
    expect(bar()).toBeNull();
    expect(container.textContent).toContain('You’re not signed in');
  });
});
