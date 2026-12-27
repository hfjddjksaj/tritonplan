import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, StrictMode } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { forget, renew, resetAnswersForTests } from '../../lib/gallery/answers';
import type { CourseListing, InstructorFiles } from '../../lib/gallery/listing';
import { go, useRoute } from '../../lib/gallery/nav';
import { resetTabForTests } from '../../lib/gallery/tab';
import { CoursePage } from './CoursePage';
import { SceneryContext } from './Scene';

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const json = (status: number, body: unknown) => new Response(JSON.stringify(body), { status });
/** 'a1' as a file's id. */
const id = (short: string) => `0b0e1a52-7c1f-4d7e-9a55-${short.padStart(12, '0')}`;
const file = (short: string, title: string | null = null, number?: number) => ({ id: id(short), title, pages: 5, ...(number && { number }) });
const DANA: InstructorFiles = {
  name: 'Dana Whitfield',
  syllabi: [file('a1')],
  slides: [file('b1', 'Lecture 1: Models'), file('b2', 'Lecture 2: Systems'), file('b3', 'Lecture 10: Review')],
};
const listing = (course: string, quarters: string[], instructors = [DANA]): CourseListing =>
  ({ course, quarters: quarters.map((quarter) => ({ quarter, instructors })) });
const MATH18 = ['WI27', 'FA26', 'S226', 'SP26', 'FA25'];

let answers: Record<string, () => Response | Promise<Response>>;
let calls: string[];
let told: (string | null | undefined)[];
let container: HTMLDivElement;
let root: Root;

beforeEach(() => {
  answers = {
    '/courses': () => json(200, { courses: [{ course: 'MATH 18', syllabi: 1, slides: 0, quarters: MATH18 }] }),
    '/courses/MATH-18': () => json(200, listing('MATH 18', MATH18)),
    '/courses/MATH-20D': () => json(200, listing('MATH 20D', ['FA26'])),
  };
  calls = [];
  told = [];
  vi.stubGlobal('fetch', vi.fn(async (url: string) => {
    const path = url.replace('/api/gallery', '');
    calls.push(path);
    return (answers[path] ?? (() => json(404, { error: 'not_found' })))();
  }));
  container = document.createElement('div');
  document.body.appendChild(container);
  root = createRoot(container);
});
afterEach(() => {
  act(() => root.unmount());
  container.remove();
  resetAnswersForTests();
  resetTabForTests();
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  window.history.replaceState(null, '', '/');
});

const scenery = { season: null, tell: (quarter: string | null | undefined) => { told.push(quarter); } };
function Gallery({ phone }: { phone: boolean }) {
  const route = useRoute();
  return (
    <SceneryContext.Provider value={scenery}>
      <button type="button" id="elsewhere">Elsewhere</button>
      <main>{route.page === 'course' ? <CoursePage route={route} phone={phone} /> : <p>{route.page}</p>}</main>
    </SceneryContext.Provider>
  );
}
async function settle() {
  for (let i = 0; i < 8; i++) await act(() => new Promise<void>((r) => { setImmediate(r); }));
}
async function mount(path: string, phone = false) {
  window.history.replaceState(null, '', path);
  act(() => root.render(<StrictMode><Gallery phone={phone} /></StrictMode>));
  await settle();
}
/** All that has been answered has grown old. */
function pass() {
  const then = Date.now() + 61_000;
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(then);
}
/** Somebody comes back to the tab after that. */
async function aMinuteLater() {
  pass();
  act(() => renew());
  await settle();
}
const main = () => container.querySelector('main')!;
const heading = () => container.querySelector('h1');
const opener = () => container.querySelector<HTMLButtonElement>('h1 button');
const album = () => container.querySelector<HTMLElement>('[role="dialog"]');
const cards = () => [...container.querySelectorAll('li')];
const quarter = (label: string) => album()!.querySelector<HTMLElement>(`[aria-label="${label}"]`)!;
const address = () => window.location.pathname;
const focused = () => document.activeElement!.getAttribute('aria-label') ?? document.activeElement!.tagName;
const open = () => act(() => { opener()!.focus(); opener()!.click(); });
const press = (key: string) => act(() => { document.activeElement!.dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true })); });
const travel = async (by: number) => {
  await act(async () => {
    const arrived = new Promise((r) => { window.addEventListener('popstate', r, { once: true }); });
    window.history.go(by);
    await arrived;
  });
  await settle();
};

describe('the address of a course', () => {
  it.each(['/gallery/MATH-18', '/gallery/MATH-18/WI19'])('%s becomes that of its newest quarter, and adds no step to go back to', async (path) => {
    const entries = window.history.length;
    await mount(path);
    expect(address()).toBe('/gallery/MATH-18/WI27');
    expect(window.history.length).toBe(entries);
    expect(heading()!.textContent).toBe('MATH 18 Winter 2027');
    expect(document.title).toBe('MATH 18 Winter 2027 · Syllabus Gallery');
  });

  it('a quarter whose last file goes while one looks at it gives way to the newest', async () => {
    await mount('/gallery/MATH-18/SP26');
    answers['/courses/MATH-18'] = () => json(200, listing('MATH 18', ['FA26', 'FA25']));
    await aMinuteLater();
    expect([address(), heading()!.textContent]).toEqual(['/gallery/MATH-18/FA26', 'MATH 18 Fall 2026']);
  });

  describe('with a listing kept from before', () => {
    /** Every address there has been, and what the page said under it. */
    let seen: string[];
    const note = () => {
      const now = `${address()}: ${heading()?.textContent ?? ''} ${cards().length}`;
      if (seen.at(-1) !== now) seen.push(now);
    };
    const visit = async (quarter: string | null) => {
      act(() => go({ page: 'course', course: 'MATH 18', quarter }));
      note();
      await settle();
      note();
    };
    const asked = () => calls.filter((c) => c === '/courses/MATH-18').length;
    let arrive: (r: Response) => Promise<void>;
    const onItsWay = () => {
      answers['/courses/MATH-18'] = () => new Promise((r) => { arrive = async (a) => { await act(async () => r(a)); await settle(); note(); }; });
    };

    beforeEach(async () => {
      seen = [];
      answers['/courses'] = () => json(200, { courses: [] });
      answers['/courses/MATH-18'] = () => json(200, listing('MATH 18', ['FA26', 'FA25']));
      await mount('/gallery/MATH-18/FA26');
      await act(async () => go({ page: 'home' }));
    });

    it.each([['that has grown old', pass], ['that a change of ours has made old', () => act(() => forget('/courses'))]])(
      '%s: a quarter that has come since is shown, and nothing else before it',
      async (_, age) => {
        age();
        onItsWay();
        await visit('WI27');
        await arrive(json(200, listing('MATH 18', ['WI27', 'FA26', 'FA25'])));
        expect(seen).toEqual(['/gallery/MATH-18/WI27:  0', '/gallery/MATH-18/WI27: MATH 18 Winter 2027 1']);
        expect(asked()).toBe(2);
      },
    );

    it('and the quarter is not there either: only the new answer says so', async () => {
      pass();
      onItsWay();
      await visit('WI27');
      expect(address()).toBe('/gallery/MATH-18/WI27');
      await arrive(json(200, listing('MATH 18', ['SP26', 'FA25'])));
      expect(seen).toEqual(['/gallery/MATH-18/WI27:  0', '/gallery/MATH-18/SP26: MATH 18 Spring 2026 1']);
    });

    it('a new answer that cannot be had: the address stays, it says why, and Try again asks', async () => {
      pass();
      answers['/courses/MATH-18'] = () => json(500, { error: 'server' });
      await visit('WI27');
      expect([address(), cards().length]).toEqual(['/gallery/MATH-18/WI27', 0]);
      expect(main().querySelector('[role="alert"]')).not.toBeNull();
      onItsWay();
      act(() => [...main().querySelectorAll('button')].find((b) => b.textContent === 'Try again')!.click());
      await settle();
      expect(main().textContent).toBe('');
      await arrive(json(200, listing('MATH 18', ['WI27', 'FA26'])));
      expect(seen.at(-1)).toBe('/gallery/MATH-18/WI27: MATH 18 Winter 2027 1');
    });

    it('a new answer that cannot be had: the quarters it does have are still there, and one it has not waits anew', async () => {
      pass();
      answers['/courses/MATH-18'] = () => json(500, { error: 'server' });
      await visit('WI27');
      expect(main().querySelector('[role="alert"]')).not.toBeNull();
      seen = [];
      onItsWay();
      await visit('FA25');
      expect(main().querySelector('[role="alert"]')).toBeNull();
      const alerts: Element[] = [];
      const watch = new MutationObserver(() => alerts.push(...main().querySelectorAll('[role="alert"]')));
      watch.observe(main(), { childList: true, subtree: true });
      await visit('WI27');
      expect(seen).toEqual(['/gallery/MATH-18/FA25: MATH 18 Fall 2025 1', '/gallery/MATH-18/WI27:  0']);
      await arrive(json(200, listing('MATH 18', ['WI27', 'FA26'])));
      watch.disconnect();
      expect(alerts).toEqual([]);
      expect(seen.at(-1)).toBe('/gallery/MATH-18/WI27: MATH 18 Winter 2027 1');
    });

    it('the course alone leads to the newest there is now, not to the newest there was', async () => {
      pass();
      onItsWay();
      await visit(null);
      await arrive(json(200, listing('MATH 18', ['WI27', 'FA26', 'FA25'])));
      expect(seen).toEqual(['/gallery/MATH-18:  0', '/gallery/MATH-18/WI27: MATH 18 Winter 2027 1']);
    });

    it.each([null, 'WI19'])('that is still new, it leads on at once, and nobody is asked: %s', async (quarter) => {
      await visit(quarter);
      expect(seen).toEqual(['/gallery/MATH-18/FA26: MATH 18 Fall 2026 1']);
      expect(asked()).toBe(1);
    });

    it('that has the quarter, it is shown at once, however old', async () => {
      pass();
      onItsWay();
      await visit('FA25');
      expect(seen).toEqual(['/gallery/MATH-18/FA25: MATH 18 Fall 2025 1']);
      expect(asked()).toBe(2);
    });

    it('while one looks at the course: a quarter it does not know is asked for as well', async () => {
      await visit('FA26');
      pass();
      answers['/courses/MATH-18'] = () => json(200, listing('MATH 18', ['WI27', 'FA26']));
      await visit('WI27');
      expect(seen).toEqual(['/gallery/MATH-18/FA26: MATH 18 Fall 2026 1', '/gallery/MATH-18/WI27:  0', '/gallery/MATH-18/WI27: MATH 18 Winter 2027 1']);
    });

    it('a course that had lost its files and has one again never says that there is nothing', async () => {
      const lost = answers['/courses/MATH-18']!;
      delete answers['/courses/MATH-18'];
      await visit('FA26');
      await aMinuteLater();
      expect(heading()!.textContent).toBe('Nothing for MATH 18 yet');
      await act(async () => go({ page: 'home' }));
      pass();
      seen = [];
      answers['/courses/MATH-18'] = lost;
      await visit('FA26');
      expect(seen.at(-1)).toBe('/gallery/MATH-18/FA26: MATH 18 Fall 2026 1');
      expect(document.activeElement).toBe(heading());
    });
  });
});

describe('the heading', () => {
  it('has the quarter in the colour of its season, and opens the album', async () => {
    await mount('/gallery/MATH-18/FA26');
    expect(heading()!.textContent).toBe('MATH 18 Fall 2026');
    expect([opener()!.getAttribute('aria-haspopup'), opener()!.getAttribute('aria-expanded')]).toEqual(['dialog', 'false']);
    expect(heading()!.querySelector('svg')).not.toBeNull();
    const colour = () => heading()!.querySelector<HTMLElement>('[style]')!.style.color;
    expect(colour()).toBe('var(--season-autumn)');
    await act(async () => go({ page: 'course', course: 'MATH 18', quarter: 'S226' }));
    expect(colour()).toBe('var(--season-summer)');
    open();
    expect(opener()!.getAttribute('aria-expanded')).toBe('true');
    expect(album()!.getAttribute('aria-label')).toBe('Quarters of MATH 18');
    act(() => opener()!.click());
    expect(album()).toBeNull();
  });

  it('with a single quarter it has the arrow too, and opens the album with that one', async () => {
    await mount('/gallery/MATH-20D/FA26');
    expect(heading()!.textContent).toBe('MATH 20D Fall 2026');
    expect(heading()!.querySelector('button svg')).not.toBeNull();
    open();
    expect([...album()!.querySelectorAll('a')].map((a) => [a.getAttribute('href'), a.getAttribute('aria-current')])).toEqual([
      ['/gallery/MATH-20D/FA26', 'true'],
    ]);
    press('Escape');
    expect(album()).toBeNull();
    expect(document.activeElement).toBe(opener());
  });
});

describe('the album', () => {
  it('has the focus on the current quarter; what the course has leads to it, what it has not cannot be pressed', async () => {
    await mount('/gallery/MATH-18/SP26');
    open();
    expect(focused()).toBe('Spring 2026');
    expect(quarter('Spring 2026').getAttribute('aria-current')).toBe('true');
    expect([...album()!.querySelectorAll('a')].map((a) => a.getAttribute('href'))).toEqual(
      ['FA26', 'WI27', 'FA25', 'SP26', 'S226'].map((q) => `/gallery/MATH-18/${q}`),
    );
    expect([...album()!.querySelectorAll('.gal-years__none')].map((s) => s.textContent)).toEqual(['Spring', 'Winter']);
    press('ArrowLeft');
    expect(focused()).toBe('Fall 2025');
  });

  it('picking a quarter is one step, closes it and gives the focus back to the heading; Back is the quarter before', async () => {
    await mount('/gallery/MATH-18/SP26');
    const entries = window.history.length;
    open();
    act(() => quarter('Fall 2025').click());
    await settle();
    expect(window.history.length).toBe(entries + 1);
    expect([address(), heading()!.textContent, album()]).toEqual(['/gallery/MATH-18/FA25', 'MATH 18 Fall 2025', null]);
    expect(document.activeElement).toBe(opener());
    open();
    await travel(-1);
    expect([address(), heading()!.textContent, album()]).toEqual(['/gallery/MATH-18/SP26', 'MATH 18 Spring 2026', null]);
    expect(heading()!.contains(document.activeElement)).toBe(true);
    expect(calls.filter((c) => c === '/courses/MATH-18')).toHaveLength(1);
  });

  it('the current one again: it closes, and nothing else happens', async () => {
    await mount('/gallery/MATH-18/SP26');
    const entries = window.history.length;
    open();
    act(() => quarter('Spring 2026').click());
    expect([address(), album(), window.history.length]).toEqual(['/gallery/MATH-18/SP26', null, entries]);
    expect(document.activeElement).toBe(opener());
  });

  it('Escape closes it and gives the focus back', async () => {
    await mount('/gallery/MATH-18/SP26');
    open();
    press('Escape');
    expect(album()).toBeNull();
    expect(document.activeElement).toBe(opener());
  });

  it('a press elsewhere closes it, and so does Tab once it leads out of it; the focus stays where one has gone', async () => {
    await mount('/gallery/MATH-18/SP26');
    const elsewhere = container.querySelector<HTMLElement>('#elsewhere')!;
    open();
    act(() => { album()!.dispatchEvent(new MouseEvent('mousedown', { bubbles: true })); });
    expect(album()).not.toBeNull();
    act(() => { elsewhere.dispatchEvent(new MouseEvent('mousedown', { bubbles: true })); elsewhere.focus(); });
    expect(album()).toBeNull();
    open();
    act(() => elsewhere.focus());
    await settle();
    expect(album()).toBeNull();
    expect(document.activeElement).toBe(elsewhere);
  });

  it('beside the heading, on its own line, is elsewhere too; and after a press on nothing the focus is back at the heading', async () => {
    await mount('/gallery/MATH-18/SP26');
    for (const spot of [heading()!, heading()!.parentElement!, main()]) {
      open();
      act(() => {
        spot.dispatchEvent(new MouseEvent('mousedown', { bubbles: true }));
        (document.activeElement as HTMLElement).blur(); // as the browser does, there being nothing to give it to
      });
      expect(album()).toBeNull();
      await act(() => new Promise<void>((r) => { setTimeout(r); }));
      expect(document.activeElement).toBe(opener());
    }
  });

  it('the same listing once more leaves it as it is', async () => {
    await mount('/gallery/MATH-18/SP26');
    open();
    press('ArrowLeft');
    const [box, at] = [album(), document.activeElement];
    await aMinuteLater();
    expect(calls.filter((c) => c === '/courses/MATH-18')).toHaveLength(2);
    expect([album(), document.activeElement]).toEqual([box, at]);
  });

  describe('a listing that comes with less, while it is open', () => {
    const now = async (...quarters: string[]) => {
      answers['/courses/MATH-18'] = () => json(200, listing('MATH 18', quarters));
      await aMinuteLater();
    };
    beforeEach(async () => {
      await mount('/gallery/MATH-18/SP26');
      open();
    });

    it('without the quarter that has the focus: the current one takes it', async () => {
      press('ArrowLeft');
      expect(focused()).toBe('Fall 2025');
      await now('WI27', 'SP26');
      expect(album()).not.toBeNull();
      expect(focused()).toBe('Spring 2026');
    });

    it('with a single one: it stays open, and has that one', async () => {
      await now('SP26');
      expect([...album()!.querySelectorAll('a')].map((a) => a.getAttribute('href'))).toEqual(['/gallery/MATH-18/SP26']);
      expect(focused()).toBe('Spring 2026');
      expect(opener()!.getAttribute('aria-expanded')).toBe('true');
    });

    it('without the one on screen: the newest is, it closes, and the heading has the focus', async () => {
      await now('WI27', 'FA26');
      expect([address(), album(), heading()!.textContent]).toEqual(['/gallery/MATH-18/WI27', null, 'MATH 18 Winter 2027']);
      expect(document.activeElement).toBe(opener());
    });

    it('without any: what says so has the focus', async () => {
      delete answers['/courses/MATH-18'];
      await aMinuteLater();
      expect(document.activeElement!.textContent).toBe('Nothing for MATH 18 yet');
    });
  });
});

describe('the instructors', () => {
  it('have a card each, with the first of their syllabi and of their decks, and no link for what they have not', async () => {
    const shared = file('c1', 'Lecture 1: Sets');
    answers['/courses/MATH-20D'] = () => json(200, listing('MATH 20D', ['FA26'], [
      DANA,
      { name: 'Joon Haneul', syllabi: [], slides: [shared] },
      { name: 'Priyanka Venkataraman', syllabi: [file('d2', null, 1), file('d1', null, 2)], slides: [shared] },
      { name: 'Zoë Åkesson-Núñez', syllabi: [file('e1')], slides: [] },
    ]));
    await mount('/gallery/MATH-20D/FA26');
    expect(cards().map((c) => [c.querySelector('h2')!.textContent, ...[...c.querySelectorAll('a')].map((a) => `${a.textContent} ${a.getAttribute('href')}`)])).toEqual([
      ['Dana Whitfield', `Syllabus /gallery/f/${id('a1')}`, `Slides, 3 decks /gallery/f/${id('b1')}`],
      ['Joon Haneul', `Slides /gallery/f/${id('c1')}`],
      ['Priyanka Venkataraman', `Syllabus 1, one of 2 /gallery/f/${id('d2')}`, `Slides /gallery/f/${id('c1')}`],
      ['Zoë Åkesson-Núñez', `Syllabus /gallery/f/${id('e1')}`],
    ]);
    expect([...container.querySelectorAll('[data-pile]')].map((a) => a.getAttribute('href'))).toEqual([id('b1'), id('d2')].map((i) => `/gallery/f/${i}`));
  });

  it('are those of the quarter on screen', async () => {
    answers['/courses/MATH-18'] = () => json(200, {
      course: 'MATH 18',
      quarters: [{ quarter: 'WI27', instructors: [DANA] }, { quarter: 'FA26', instructors: [{ ...DANA, name: 'Ines Caldera' }] }],
    });
    await mount('/gallery/MATH-18/WI27');
    expect(cards().map((c) => c.querySelector('h2')!.textContent)).toEqual(['Dana Whitfield']);
    await act(async () => go({ page: 'course', course: 'MATH 18', quarter: 'FA26' }));
    expect(cards().map((c) => c.querySelector('h2')!.textContent)).toEqual(['Ines Caldera']);
  });
});

describe('until there is an answer, and without one', () => {
  it('the heading is there as soon as the list of courses knows the quarter', async () => {
    let arrive!: () => void;
    answers['/courses/MATH-18'] = () => new Promise((r) => { arrive = () => r(json(200, listing('MATH 18', MATH18))); });
    await mount('/gallery/MATH-18/FA26');
    expect([heading()!.textContent, cards().length]).toEqual(['MATH 18 Fall 2026', 0]);
    const node = heading();
    open();
    await act(async () => arrive());
    await settle();
    expect([heading(), cards().length]).toEqual([node, 1]);
    expect(album()).not.toBeNull();
  });

  it.each([
    ['there is nothing after all', () => json(404, { error: 'not_found' }), 'Nothing for MATH 18 yet'],
    ['that quarter is gone', () => json(200, listing('MATH 18', ['WI27', 'SP26'])), 'MATH 18 Winter 2027'],
  ])('the heading had it from the list, and %s: the focus is on what it says then', async (_, answer, says) => {
    await mount('/gallery/MATH-20D/FA26');
    let arrive!: () => void;
    answers['/courses/MATH-18'] = () => new Promise((r) => { arrive = () => r(answer()); });
    await act(async () => go({ page: 'course', course: 'MATH 18', quarter: 'FA26' }));
    expect(document.activeElement!.textContent).toBe('MATH 18 Fall 2026');
    await act(async () => arrive());
    await settle();
    expect([heading()!.textContent, document.activeElement]).toEqual([says, heading()]);
  });

  it('nothing is said that may turn out otherwise', async () => {
    answers['/courses/MATH-18'] = answers['/courses/CSE-130'] = () => new Promise(() => {});
    for (const path of ['/gallery/MATH-18', '/gallery/MATH-18/WI19', '/gallery/CSE-130', '/gallery/CSE-130/FA26']) {
      await mount(path);
      expect([main().textContent, address()]).toEqual(['', path]);
      expect(told.at(-1)).toBeUndefined();
    }
    await mount('/gallery/CSE-130', true);
    expect(main().textContent).toBe(' All courses');
  });

  it.each(['/gallery/CSE-130', '/gallery/CSE-130/FA26'])('%s, a course without files: says so, in the tab as well, and shows the front page’s scenery', async (path) => {
    await mount(path);
    expect(heading()!.textContent).toBe('Nothing for CSE 130 yet');
    expect(main().querySelector('a')!.getAttribute('href')).toBe('/gallery/upload?course=CSE-130');
    expect(document.title).toBe('CSE 130 · Syllabus Gallery');
    expect(told.at(-1)).toBeNull();
    expect(address()).toBe(path);
    await act(async () => go({ page: 'course', course: 'MATH 18', quarter: 'FA26' }));
    await settle();
    expect(told.at(-1)).toBeUndefined();
  });

  it('a course that has lost its last file says that there is nothing', async () => {
    await mount('/gallery/MATH-20D/FA26');
    delete answers['/courses/MATH-20D'];
    await aMinuteLater();
    expect(heading()!.textContent).toBe('Nothing for MATH 20D yet');
  });

  it('says why there is none, under the heading, and Try again asks again', async () => {
    answers['/courses/MATH-18'] = () => json(429, { error: 'rate_limited', retryAfter: 100 });
    await mount('/gallery/MATH-18/FA26');
    expect(main().textContent).toBe('MATH 18 Fall 2026Too many requests from this network. Try again in 2 minutes.Try again');
    expect(main().querySelector('[role="alert"]')).not.toBeNull();
    answers['/courses/MATH-18'] = () => json(200, listing('MATH 18', MATH18));
    act(() => [...main().querySelectorAll('button')].find((b) => b.textContent === 'Try again')!.click());
    await settle();
    expect([heading()!.textContent, cards().length]).toEqual(['MATH 18 Fall 2026', 1]);
    expect(main().querySelector('[role="alert"]')).toBeNull();
  });

  it('without the list either, the heading is the course alone', async () => {
    answers = {};
    vi.mocked(fetch).mockRejectedValue(new TypeError('Failed to fetch'));
    await mount('/gallery/MATH-18/FA26');
    expect(main().textContent).toBe("MATH 18Can't reach the gallery right now.Try again");
    expect(document.title).toBe('MATH 18 · Syllabus Gallery');
  });

  it('what is there stays when it cannot be had again', async () => {
    await mount('/gallery/MATH-18/FA26');
    const before = main().innerHTML;
    vi.mocked(fetch).mockRejectedValue(new TypeError('Failed to fetch'));
    await aMinuteLater();
    expect(main().innerHTML).toBe(before);
  });
});

it('on a phone there is a way to the list, whatever the page says', async () => {
  for (const path of ['/gallery/MATH-18/FA26', '/gallery/CSE-130']) {
    await mount(path, true);
    expect(main().querySelector('a')!.outerHTML).toContain('href="/gallery"');
  }
});
